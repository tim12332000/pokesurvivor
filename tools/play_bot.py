"""Utility Behavior Tree + Context Steering live bot runner for PokéSurvivor.

Starts a local HTTP server, opens the normal game entry in Chromium via Playwright,
selects the target hero (default: Shikamaru / 30017), injects tools/bot/utility_bt_bot.js,
and plays using real keyboard/UI inputs while recording video, keyframe screenshots,
and a structured battle report.

Usage examples:
  python tools/play_bot.py --hero shikamaru --seconds 90 --record
  python tools/play_bot.py --hero shikamaru --seconds 120 --headed
"""
from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
import time

from playwright.sync_api import sync_playwright
from test_animation_complete import CHROME
from bot.serve_live import save_run_log

ROOT = Path(__file__).resolve().parents[1]
BOT_JS = ROOT / 'tools' / 'bot' / 'utility_bt_bot.js'
DEFAULT_OUT = ROOT / 'output' / 'bot-runs'

HERO_DEX = {
    'shikamaru': 30017,
    'deidara': 30022,
    'haku': 30028,
}

OBSERVE_JS = r"""() => {
  const R = window.PSBotRun = {
    offers: [],
    ledger: [],
    hits: {},
    damageBySkill: {},
    casts: {},
    currentOffer: null
  };
  R.snapshot = () => {
    const p = G.Game.player;
    if (!p) return null;
    return {
      time: +(G.Game.st.time || 0).toFixed(2),
      level: p.level,
      hp: Math.round(p.hp),
      maxHp: Math.round(p.maxHp),
      dead: !!p.dead,
      x: Math.round(p.x),
      y: Math.round(p.y),
      kills: p.kills || 0,
      dmgDealt: Math.round(p.dmgDealt || 0),
      moves: p.moves.map(m => ({ id: m.id, rank: m.lvl, passive: !!m.passive }))
    };
  };
  const origHurt = G.Enemy.prototype.hurt;
  G.Enemy.prototype.hurt = function(...args) {
    const hpBefore = this.hp;
    const res = origHurt.apply(this, args);
    if (args[6] === G.Game.player) {
      const loss = Math.max(0, hpBefore - this.hp);
      const id = args[7] || 'other';
      R.hits[id] = (R.hits[id] || 0) + 1;
      R.damageBySkill[id] = (R.damageBySkill[id] || 0) + loss;
    }
    return res;
  };
  const origCast = G.Player.prototype.cast;
  G.Player.prototype.cast = function(m, ...args) {
    if (this === G.Game.player && m) {
      R.casts[m.id] = (R.casts[m.id] || 0) + 1;
    }
    return origCast.call(this, m, ...args);
  };
  const origShow = G.RunUI.showLevelUp;
  G.RunUI.showLevelUp = function(level, list, cb, ...args) {
    const offer = {
      serial: R.offers.length,
      time: +(G.Game.st.time || 0).toFixed(2),
      level,
      options: list.map(c => ({ key: c.key, type: c.type, title: c.title, desc: c.desc }))
    };
    R.offers.push(offer);
    R.currentOffer = offer;
    return origShow.call(this, level, list, card => {
      cb(card);
      R.ledger.push({
        pick: R.ledger.length + 1,
        time: +(G.Game.st.time || 0).toFixed(2),
        level,
        key: card.key,
        title: card.title,
        type: card.type
      });
      R.currentOffer = null;
    }, ...args);
  };
}"""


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
    request_queue_size = 128


def resolve_dex(hero: str) -> int:
    key = hero.strip().lower()
    if key in HERO_DEX:
        return HERO_DEX[key]
    return int(key)


def sync_keys(page, held: set[str], target_keys: list[str]) -> set[str]:
    desired = set(target_keys)
    for k in list(held - desired):
        page.keyboard.up(k)
        held.remove(k)
    for k in list(desired - held):
        page.keyboard.down(k)
        held.add(k)
    return held


def run_bot(hero: str, seconds: float, speed: float, headed: bool, record: bool, out_dir: Path, no_overlay: bool) -> dict:
    dex = resolve_dex(hero)
    speed = max(1.0, min(10.0, float(speed)))
    out_dir.mkdir(parents=True, exist_ok=True)
    raw_video_dir = out_dir / 'raw-video'
    if record:
        raw_video_dir.mkdir(parents=True, exist_ok=True)

    server = QuietServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/.omx/digimon.html?lang=zh-TW&layout=wide'

    bot_source = BOT_JS.read_text(encoding='utf8')
    errors: list[str] = []
    screenshots: list[dict] = []
    held_keys: set[str] = set()
    handled_offer = -1

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, headless=not headed)
            ctx_kwargs = {
                'viewport': {'width': 1200, 'height': 800},
                'service_workers': 'block',
            }
            if record:
                ctx_kwargs['record_video_dir'] = str(raw_video_dir)
                ctx_kwargs['record_video_size'] = {'width': 1200, 'height': 800}
            context = browser.new_context(**ctx_kwargs)
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))

            page.goto(url, wait_until='domcontentloaded')
            page.wait_for_function(
                'window.PS_REDRAWN_READY && window.G?.Game && document.getElementById("boot").classList.contains("hidden")',
                timeout=30000
            )
            if page.locator('#tap-start').is_visible():
                page.locator('#tap-start').click()

            # Select hero via quick-select tile if present, otherwise via DB partner
            quick = page.locator(f'[data-quick-naruto="{dex}"]')
            if quick.count() > 0:
                quick.first.click()
            else:
                page.evaluate(f'G.DB.save.partner = {dex}; G.MenuUI.refresh?.();')

            page.evaluate(OBSERVE_JS)
            page.evaluate(bot_source)
            page.evaluate(f'window.PSBot.setSpeed({speed}); window.PSBot.enableSimDrive(true);')
            if no_overlay:
                page.evaluate('window.PSBot.setOverlay(false)')

            page.locator('#scr-menu [data-go="play"]').click()
            page.wait_for_function(f'G.Game.player?.dex === {dex} && G.Game.state === "playing"', timeout=20000)
            page.evaluate(f'window.PSBot.setSpeed({speed});')

            start_wall = time.monotonic()
            shot_marks = [3, 20, 45, 70, 95, 120, 150, 180]
            next_shot_idx = 0
            next_log_t = 10
            card_shots = 0

            print(f'[Bot] Started {hero} (dex={dex}) for up to {seconds:.0f}s at {speed:g}x (headed={headed})', flush=True)

            while time.monotonic() - start_wall < max(120.0, seconds * 2.5):
                step = page.evaluate('window.PSBot.step()')
                state = step['state']
                game_t = step['time']

                if step['dead'] or state == 'over' or game_t >= seconds:
                    break

                # Always handle council-choice / item / bond modals regardless of state
                if page.locator('#council-choice').is_visible() and page.locator('#council-choice button').count() > 0:
                    held_keys = sync_keys(page, held_keys, [])
                    btns = page.locator('#council-choice button')
                    best_i, best_s = 0, -999
                    for bi in range(btns.count()):
                        txt = btns.nth(bi).inner_text()
                        s = 40
                        if any(k in txt for k in ('暫存', '稍後', '取消')): s = -50
                        elif any(k in txt for k in ('影', '奈良', '起爆', '穿刺', '輪次', '數量')): s = 115
                        elif any(k in txt for k in ('吸血', '暴擊', '冷卻', '攻擊', '傷害')): s = 92
                        elif any(k in txt for k in ('軍糧丸', '回復', '體力')): s = 22
                        if s > best_s: best_s, best_i = s, bi
                    btns.nth(best_i).click(timeout=2000)
                    print(f'  [Council t={game_t:5.1f}s] Picked choice #{best_i + 1}', flush=True)
                    page.wait_for_timeout(120)
                    continue
                if page.locator('#scr-item').is_visible() and page.locator('#item-cards .card').count() > 0:
                    held_keys = sync_keys(page, held_keys, [])
                    page.locator('#item-cards .card').first.click(timeout=2000)
                    print(f'  [Item t={game_t:5.1f}s] Picked item card', flush=True)
                    page.wait_for_timeout(80)
                    continue
                if page.locator('#scr-bond').is_visible() and page.locator('#bond-cards .card').count() > 0:
                    held_keys = sync_keys(page, held_keys, [])
                    page.locator('#bond-cards .card').first.click(timeout=2000)
                    print(f'  [Bond t={game_t:5.1f}s] Picked bond card', flush=True)
                    page.wait_for_timeout(80)
                    continue

                if state == 'levelup':
                    held_keys = sync_keys(page, held_keys, [])
                    offer = page.evaluate('window.PSBotRun.currentOffer')
                    cards_loc = page.locator('#cards .card')
                    if offer and offer['serial'] != handled_offer and page.locator('#scr-levelup').is_visible() and cards_loc.count() > 0:
                        scored = page.evaluate('opts => window.PSBot.scoreUpgradeCards(opts)', offer['options'])
                        best = scored[0]
                        if card_shots < 2:
                            p = out_dir / f'card-pick-{offer["serial"] + 1}.png'
                            page.screenshot(path=str(p))
                            screenshots.append({'label': f'選卡 #{offer["serial"] + 1}: {best["title"]} (分數 {best["score"]})', 'path': str(p), 'time': game_t})
                            card_shots += 1
                        idx = min(best['idx'], cards_loc.count() - 1)
                        try:
                            cards_loc.nth(idx).click(timeout=2000)
                        except Exception:
                            page.keyboard.press(f'Digit{idx + 1}')
                        handled_offer = offer['serial']
                        print(f'  [LvUp t={game_t:5.1f}s] Picked #{idx + 1} {best["title"]} ({best["key"]}, score={best["score"]})', flush=True)
                    elif page.locator('#scr-levelup').is_visible() and cards_loc.count() > 0:
                        # Fallback if levelup screen stayed open for a queued offer
                        try:
                            cards_loc.first.click(timeout=1500)
                        except Exception:
                            page.keyboard.press('Digit1')
                elif state == 'playing':
                    # Handle skippable Judgment cutscene if active
                    if page.evaluate('!!(G.Judgment && G.Judgment.active)'):
                        page.keyboard.press('Space')
                    held_keys = sync_keys(page, held_keys, step['keys'])

                    if next_shot_idx < len(shot_marks) and game_t >= shot_marks[next_shot_idx]:
                        mark = shot_marks[next_shot_idx]
                        p = out_dir / f'play-{mark:03d}s.png'
                        page.screenshot(path=str(p))
                        screenshots.append({
                            'label': f'{mark}s · Lv{step["level"]} · {step["activeBranch"]} ({step["intent"]})',
                            'path': str(p),
                            'time': game_t,
                            'branch': step['activeBranch'],
                            'level': step['level'],
                            'kills': step['kills'],
                            'hp': f'{step["hp"]}/{step["maxHp"]}'
                        })
                        next_shot_idx += 1

                    if game_t >= next_log_t:
                        scores_txt = ' | '.join(f'{s["name"]}:{s["total"]}' for s in step['utilityScores'])
                        print(
                            f'  [t={game_t:5.1f}s] Lv{step["level"]:2d} HP {step["hp"]:3d}/{step["maxHp"]:3d} '
                            f'Kills {step["kills"]:3d} | {step["activeBranch"]:14s} ({scores_txt})',
                            flush=True
                        )
                        next_log_t += 15
                elif state == 'paused':
                    held_keys = sync_keys(page, held_keys, [])
                    if page.locator('#btn-resume').is_visible():
                        page.locator('#btn-resume').click()

                page.wait_for_timeout(50)

            held_keys = sync_keys(page, held_keys, [])

            final_shot = out_dir / 'final.png'
            page.screenshot(path=str(final_shot))
            screenshots.append({'label': '結束畫面', 'path': str(final_shot)})

            summary = page.evaluate('''() => ({
              final: window.PSBotRun.snapshot(),
              state: G.Game.state,
              ledger: window.PSBotRun.ledger,
              hits: window.PSBotRun.hits,
              damageBySkill: window.PSBotRun.damageBySkill,
              casts: window.PSBotRun.casts,
              botStats: window.PSBot.stats(),
              telemetryLog: window.PSBot.exportLog ? window.PSBot.exportLog(true, 'playwright') : null
            })''')

            saved_log = None
            if summary.get('telemetryLog'):
                tlog = summary.pop('telemetryLog')
                saved_log = save_run_log(tlog)

            video_path = None
            video = page.video if record else None
            context.close()
            if video is not None:
                dest = out_dir / f'{hero}-bot-play.webm'
                video.save_as(str(dest))
                video.delete()
                video_path = str(dest)
            browser.close()

        report = {
            'hero': hero,
            'dex': dex,
            'targetSeconds': seconds,
            'wallSeconds': round(time.monotonic() - start_wall, 2),
            'errors': errors,
            'video': video_path,
            'logFile': saved_log['file'] if saved_log else None,
            'screenshots': screenshots,
            **summary
        }
        (out_dir / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
        return report
    finally:
        server.shutdown()
        server.server_close()


def main():
    ap = argparse.ArgumentParser(description='Run Utility Behavior Tree bot on PokéSurvivor.')
    ap.add_argument('--hero', default='shikamaru', help='Hero slug or dex number (default: shikamaru / 30017)')
    ap.add_argument('--seconds', type=float, default=90.0, help='Target game seconds to play (default: 90)')
    ap.add_argument('--speed', type=float, default=2.0, help='Playback speed multiplier 1..10 (default: 2)')
    ap.add_argument('--headed', action='store_true', help='Open a visible browser window to watch live')
    ap.add_argument('--record', action='store_true', help='Record a .webm video of the run')
    ap.add_argument('--no-overlay', action='store_true', help='Hide the Utility BT HUD overlay')
    ap.add_argument('--out', default=str(DEFAULT_OUT / 'shikamaru'), help='Output directory for video/screenshots/report')
    args = ap.parse_args()

    report = run_bot(
        hero=args.hero,
        seconds=args.seconds,
        speed=args.speed,
        headed=args.headed,
        record=args.record,
        out_dir=Path(args.out),
        no_overlay=args.no_overlay
    )
    f = report['final']
    print('\n=== Bot Run Summary ===')
    print(f'Hero: {args.hero} (dex={report["dex"]}) | Time: {f["time"]}s | Dead: {f["dead"]} | Lv: {f["level"]} | HP: {f["hp"]}/{f["maxHp"]} | Kills: {f["kills"]}')
    print(f'Moves: {[(m["id"], m["rank"]) for m in f["moves"]]}')
    print(f'BT Branch Shares (%): {report["botStats"]["branchSharesPct"]}')
    print(f'Errors: {len(report["errors"])}')
    if report['video']:
        print(f'Video: {report["video"]}')
    print(f'Report: {Path(args.out) / "report.json"}')


if __name__ == '__main__':
    main()
