"""Zero-token, multi-process high-speed batch bot runner & balance evaluator.

Runs any subset (or all) playable custom heroes in parallel at up to 10x speed using
frame-rate-independent 20Hz game-time Utility BT + Context Steering, saves full per-run
telemetry logs to output/bot-logs/ (plus index.jsonl), and generates a side-by-side
Markdown balance & difficulty comparison report.

Examples:
  # Run ALL 17+ custom heroes, 1 run each, 180 game seconds at 10x across 4 workers
  python tools/batch_eval.py --heroes all --seconds 180 --runs 1 --speed 10 --workers 4

  # Compare 3 specific heroes with 3 runs each for statistical stability
  python tools/batch_eval.py --heroes 30017,30016,30001 --seconds 240 --runs 3 --speed 10 --workers 4

  # List all discovered heroes and their dex IDs
  python tools/batch_eval.py --list-heroes
"""
from __future__ import annotations

import argparse
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
import time

from playwright.sync_api import sync_playwright
from test_animation_complete import CHROME
from bot.serve_live import LOG_DIR, save_run_log
from bot.build_html_report import build_report as build_html_report

ROOT = Path(__file__).resolve().parents[1]
BOT_JS = ROOT / 'tools' / 'bot' / 'utility_bt_bot.js'


class QuietHandler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, format, *args):
        pass

    def do_GET(self):
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass


class QuietServer(ThreadingHTTPServer):
    request_queue_size = 256


def discover_heroes(base_url: str) -> list[dict]:
    """Read all custom quick-pick heroes directly from the live game menu."""
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, headless=True)
        context = browser.new_context(viewport={'width': 1100, 'height': 800}, service_workers='block')
        page = context.new_page()
        page.goto(base_url, wait_until='domcontentloaded')
        page.wait_for_function(
            'window.PS_REDRAWN_READY && window.G?.Game && document.getElementById("boot").classList.contains("hidden")',
            timeout=30000
        )
        heroes = page.evaluate('''() => {
          const out = [];
          for (const btn of document.querySelectorAll('[data-quick-naruto]')) {
            const dex = +btn.dataset.quickNaruto;
            const mon = G.DEX_BY && G.DEX_BY[dex];
            const label = (btn.querySelector('.naruto-name')?.textContent || mon?.name || String(dex)).trim();
            out.push({ dex, name: label, slug: (mon?.slug || String(dex)).toLowerCase() });
          }
          return out;
        }''')
        context.close()
        browser.close()
    return heroes


def run_single_job(job: dict) -> dict:
    """Worker entrypoint executed in a separate OS process for true parallel speedup."""
    base_url = job['baseUrl']
    dex = job['dex']
    hero_name = job['name']
    run_idx = job['runIdx']
    seconds = job['seconds']
    speed = max(1.0, min(10.0, float(job['speed'])))
    persona = job.get('persona', 'human')
    bot_source = BOT_JS.read_text(encoding='utf8')
    errors: list[str] = []
    wall_start = time.monotonic()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, headless=True)
        context = browser.new_context(viewport={'width': 1024, 'height': 768}, service_workers='block')
        page = context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))

        page.goto(f'{base_url}&hero={dex}', wait_until='domcontentloaded')
        page.wait_for_function(
            'window.PS_REDRAWN_READY && window.G?.Game && document.getElementById("boot").classList.contains("hidden")',
            timeout=30000
        )
        if page.locator('#tap-start').is_visible():
            page.locator('#tap-start').click()

        quick = page.locator(f'[data-quick-naruto="{dex}"]')
        if quick.count() > 0:
            quick.first.click()
            # Wait briefly if lazy assets need to finish downloading
            page.wait_for_function(
                f'!(window.G?.NarutoAssets?.loading?.({dex}))',
                timeout=20000
            )
        else:
            page.evaluate(f'G.DB.save.partner = {dex}; G.MenuUI.refresh?.();')

        page.evaluate(bot_source)
        page.evaluate(f'window.PSBot.setOverlay(false); window.PSBot.startLiveLoop({speed}, {json.dumps(persona)});')

        page.locator('#scr-menu [data-go="play"]').click()
        page.wait_for_function(f'G.Game.player?.dex === {dex} && G.Game.state === "playing"', timeout=25000)
        page.evaluate(f'window.PSBot.setSpeed({speed});')

        # Lightweight polling: all 20Hz game-time decisions & modal picks run natively in-page
        max_wall = max(90.0, (seconds / max(1.0, speed)) * 6.0 + 45.0)
        while time.monotonic() - wall_start < max_wall:
            status = page.evaluate('''() => ({
              state: G.Game.state,
              t: G.Game.st ? G.Game.st.time : 0,
              dead: !!(G.Game.player && G.Game.player.dead)
            })''')
            if status['dead'] or status['state'] == 'over' or status['t'] >= seconds:
                break
            page.wait_for_timeout(350)

        payload = page.evaluate('window.PSBot.exportLog(true, "batch-eval")')
        page.evaluate('window.PSBot.stopLiveLoop()')
        context.close()
        browser.close()

    wall_s = round(time.monotonic() - wall_start, 2)
    payload.setdefault('meta', {})['batchRunIndex'] = run_idx
    payload['meta']['wallSeconds'] = wall_s
    payload['meta']['errors'] = errors
    payload['meta']['heroLabel'] = hero_name

    # Make runId unique across parallel workers
    base_id = payload['meta'].get('runId') or f'dex{dex}'
    payload['meta']['runId'] = f'{base_id}_r{run_idx}'
    saved = save_run_log(payload)
    return {
        'dex': dex,
        'name': hero_name,
        'runIdx': run_idx,
        'wallSeconds': wall_s,
        'errors': len(errors),
        'logFile': saved['file'],
        'summary': payload['summary'],
        'btStats': payload['btStats'],
        'skills': payload['skills']
    }


def build_markdown_report(results: list[dict], args: argparse.Namespace, total_wall: float) -> str:
    by_hero: dict[int, list[dict]] = defaultdict(list)
    for r in results:
        by_hero[r['dex']].append(r)

    lines = [
        f'# 批次角色平衡與難度評估報表',
        '',
        f'- 產生時間：`{datetime.now().strftime("%Y-%m-%d %H:%M:%S")}`',
        f'- 測試條件：目標 `{args.seconds:.0f}s` / 倍速 `{args.speed:g}x` / 每角色 `{args.runs}` 局 / 平行 `{args.workers}` workers',
        f'- 總對局數：`{len(results)}` 局 | 總耗時：**`{total_wall:.1f}s`**（0 Token）',
        '',
        '## 角色綜合表現對照',
        '',
        '| 角色 | Dex | 存活率 | 平均存活(s) | 平均等級 | 平均擊殺 | 平均 DPS | 最低血量均線 | 平均承傷(次) | 緊急閃避% | 平均FPS | 主要輸出技能 Top 2 |',
        '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |',
    ]

    rows = []
    for dex, group in by_hero.items():
        n = len(group)
        name = group[0]['name']
        survive_pct = sum(1 for g in group if not g['summary']['dead']) / n * 100
        avg_t = sum(g['summary']['time'] for g in group) / n
        avg_lv = sum(g['summary']['level'] for g in group) / n
        avg_kills = sum(g['summary']['kills'] for g in group) / n
        avg_dps = sum(g['summary']['avgDps'] for g in group) / n
        avg_min_hp = sum(g['summary']['minHpRatio'] for g in group) / n * 100
        avg_taken = sum(g['summary']['damageTakenTotal'] for g in group) / n
        avg_hits_taken = sum(g['summary']['damageTakenCount'] for g in group) / n
        avg_evade = sum(g['btStats']['branchSharesPct'].get('EmergencyEvade', 0) for g in group) / n
        avg_fps = sum(g['summary'].get('avgFps', 0) for g in group) / n

        skill_totals = defaultdict(float)
        for g in group:
            for sid, sk in (g['skills'] or {}).items():
                skill_totals[sid] += sk.get('damage', 0)
        tot_s = sum(skill_totals.values()) or 1.0
        top2 = sorted(skill_totals.items(), key=lambda kv: kv[1], reverse=True)[:2]
        top2_str = ', '.join(f'`{k}` {v / tot_s * 100:.0f}%' for k, v in top2) if top2 else '-'

        rows.append((avg_dps, f'| {name} | `{dex}` | {survive_pct:.0f}% | {avg_t:.1f} | {avg_lv:.1f} | {avg_kills:.0f} | **{avg_dps:.1f}** | {avg_min_hp:.0f}% | {avg_taken:.0f} ({avg_hits_taken:.1f}) | {avg_evade:.1f}% | {avg_fps:.0f} | {top2_str} |'))

    rows.sort(key=lambda x: x[0], reverse=True)
    for _, line in rows:
        lines.append(line)

    lines.extend([
        '',
        '## 原始復盤 LOG 檔案',
        '',
        '- 總索引：`output/bot-logs/index.jsonl`',
    ])
    for r in sorted(results, key=lambda x: (x['dex'], x['runIdx'])):
        s = r['summary']
        lines.append(
            f"- {r['name']} (#{r['runIdx']}): `{r['logFile']}` "
            f"(t={s['time']}s, Lv{s['level']}, Kills={s['kills']}, DPS={s['avgDps']}, Dead={s['dead']}, wall={r['wallSeconds']}s)"
        )
    return '\n'.join(lines) + '\n'


def main():
    ap = argparse.ArgumentParser(description='Fast parallel zero-token batch evaluator for PokéSurvivor.')
    ap.add_argument('--heroes', default='all', help='"all" or comma-separated dex IDs / names / slugs (e.g. 30017,30016)')
    ap.add_argument('--runs', type=int, default=1, help='Runs per hero (default: 1)')
    ap.add_argument('--seconds', type=float, default=180.0, help='Target game seconds per run (default: 180)')
    ap.add_argument('--speed', type=float, default=10.0, help='Speed multiplier 1..10 (default: 10)')
    ap.add_argument('--persona', default='human', choices=['human', 'novice', 'greedy', 'cautious', 'pro'],
                    help='Player persona (default: human ~240ms reaction)')
    ap.add_argument('--workers', type=int, default=4, help='Parallel browser processes (default: 4)')
    ap.add_argument('--list-heroes', action='store_true', help='Print all discovered custom heroes and exit')
    args = ap.parse_args()

    server = QuietServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base_url = f'http://127.0.0.1:{server.server_port}/.omx/digimon.html?lang=zh-TW&layout=wide'

    try:
        discovered = discover_heroes(base_url)
        if args.list_heroes:
            for h in discovered:
                print(f"{h['dex']}\t{h['name']}\t({h['slug']})")
            return

        if args.heroes.strip().lower() == 'all':
            selected = discovered
        else:
            tokens = [tok.strip().lower() for tok in args.heroes.split(',') if tok.strip()]
            selected = []
            for tok in tokens:
                match = next((h for h in discovered if tok in (str(h['dex']), h['name'].lower(), h['slug'])), None)
                if match:
                    selected.append(match)
                elif tok.isdigit():
                    selected.append({'dex': int(tok), 'name': f'dex{tok}', 'slug': tok})
                else:
                    print(f'[Warn] Hero "{tok}" not found in roster, skipping.')

        if not selected:
            raise SystemExit('No heroes selected.')

        jobs = []
        for h in selected:
            for r in range(1, args.runs + 1):
                jobs.append({
                    'baseUrl': base_url,
                    'dex': h['dex'],
                    'name': h['name'],
                    'runIdx': r,
                    'seconds': args.seconds,
                    'speed': args.speed,
                    'persona': args.persona
                })

        print(
            f'[BatchEval] {len(selected)} heroes × {args.runs} runs = {len(jobs)} jobs | '
            f'{args.seconds:.0f}s @ {args.speed:g}x | persona={args.persona} | workers={args.workers}',
            flush=True
        )
        t0 = time.monotonic()
        results: list[dict] = []

        with ProcessPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futs = [pool.submit(run_single_job, j) for j in jobs]
            for fut in as_completed(futs):
                res = fut.result()
                results.append(res)
                s = res['summary']
                print(
                    f"  [Done {len(results):2d}/{len(jobs)}] {res['name']} (#{res['runIdx']}) | "
                    f"t={s['time']:5.1f}s Lv{s['level']:2d} Kills={s['kills']:3d} DPS={s['avgDps']:5.1f} "
                    f"Dead={str(s['dead']):5s} FPS={s.get('avgFps', 0):4.0f} ({res['wallSeconds']:.1f}s wall)",
                    flush=True
                )

        total_wall = time.monotonic() - t0
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        md_path = LOG_DIR / f'batch_{stamp}_summary.md'
        md_text = build_markdown_report(results, args, total_wall)
        md_path.write_text(md_text, encoding='utf8')
        html_path = build_html_report()

        print('\n' + md_text)
        print(f'[BatchEval] Saved summary report -> {md_path}', flush=True)
        print(f'[BatchEval] Updated HTML dashboard -> {html_path}', flush=True)
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
