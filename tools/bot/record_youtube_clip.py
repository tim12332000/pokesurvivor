"""Record a clean, 60 FPS, system-audio YouTube MP4 clip using FreeCamRecord CLI + v3 Bot.

Pacing for high YouTube retention:
  - 0:00 -> start_rec (default 30s): warms up at 4x speed so skills are already active on frame 1
  - start_rec -> climax (default 132s): switches to 2x speed, starts FreeCamRecord MP4 capture
    (clean game client area, no bot overlay, 60 FPS + system audio)
  - climax -> death (around ~150s / 2:30): switches bot into reckless crowd-rush so the hero
    naturally gets overwhelmed and dies right around 2:30 for dramatic YouTube suspense,
    captures 2.5s of the game-over screen, then stops and saves the MP4.

Usage:
  python tools/bot/record_youtube_clip.py --hero 30017 --start-rec 30 --die-around 150
  python tools/bot/record_youtube_clip.py --hero 30017 --portrait --start-rec 30 --die-around 150
"""
from __future__ import annotations

import argparse
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
from threading import Thread
import time

from playwright.sync_api import sync_playwright

import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_animation_complete import CHROME
from bot.serve_live import save_run_log

ROOT = Path(__file__).resolve().parents[2]
BOT_JS = ROOT / 'tools' / 'bot' / 'utility_bt_bot.js'
FREECAM_EXE = Path(r'C:\Git\FreeCamRecord\bin\cli-ready\freecam.exe')
OUT_DIR = ROOT / 'output' / 'youtube-clips'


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


def freecam_cmd(*args: str) -> dict:
    proc = subprocess.run(
        [str(FREECAM_EXE), *args, '--json'],
        capture_output=True,
        text=True,
        encoding='utf-8',
        errors='replace',
        timeout=20
    )
    out = (proc.stdout or '').strip()
    for line in reversed(out.splitlines()):
        line = line.strip()
        if line.startswith('{') and line.endswith('}'):
            return json.loads(line)
    return {'ok': proc.returncode == 0, 'stdout': out, 'stderr': (proc.stderr or '').strip()}


def find_window_hwnd(title_token: str, retries: int = 12) -> str | None:
    for _ in range(retries):
        res = freecam_cmd('windows', '--filter', title_token)
        wins = res.get('windows') or []
        if wins:
            return str(wins[0]['hwnd'])
        time.sleep(0.35)
    return None


RECKLESS_RUSH_JS = r"""() => {
  // Dramatic climax mode: stop dodging and rush straight into the densest enemy pack / hazard
  // so the hero naturally gets overwhelmed around 2:30 for YouTube suspense.
  if (window.__psReckless) return;
  window.__psReckless = true;
  window.PSBot.stopLiveLoop();
  const held = new Set();
  function sync(keys) {
    const want = new Set(keys);
    for (const k of [...held]) if (!want.has(k)) {
      window.dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k.replace('Key','').toLowerCase(), bubbles: true }));
      held.delete(k);
    }
    for (const k of want) if (!held.has(k)) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: k, key: k.replace('Key','').toLowerCase(), bubbles: true }));
      held.add(k);
    }
  }
  window.__psRecklessTimer = setInterval(() => {
    const p = G.Game.player;
    if (!p || p.dead || G.Game.state === 'over') {
      sync([]);
      clearInterval(window.__psRecklessTimer);
      return;
    }
    // Keep auto-picking cards if a levelup triggers during climax
    const lu = document.getElementById('scr-levelup');
    if (G.Game.state === 'levelup' && lu && !lu.classList.contains('hidden')) {
      sync([]);
      const c = document.querySelector('#cards .card');
      if (c) c.click();
      return;
    }
    const cc = document.getElementById('council-choice');
    if (cc && !cc.classList.contains('hidden')) {
      sync([]);
      const b = cc.querySelector('button');
      if (b) b.click();
      return;
    }
    if (G.Game.state !== 'playing') { sync([]); return; }
    // Run toward nearest non-held enemy (or boss) so player naturally gets surrounded
    const enemies = (G.EnemyMgr ? G.EnemyMgr.queryCircle(p.x, p.y, 650) : []).filter(e => e && !e.dead);
    enemies.sort((a, b) => {
      const ah = !!(G.NarutoShikamaru && G.NarutoShikamaru.held && G.NarutoShikamaru.held(a)) && !a.boss;
      const bh = !!(G.NarutoShikamaru && G.NarutoShikamaru.held && G.NarutoShikamaru.held(b)) && !b.boss;
      if (ah !== bh) return ah ? 1 : -1;
      return Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y);
    });
    const target = enemies[0];
    if (!target) { sync([]); return; }
    const dx = target.x - p.x, dy = target.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const keys = [];
    if (dx / d < -0.25) keys.push('KeyA');
    else if (dx / d > 0.25) keys.push('KeyD');
    if (dy / d < -0.25) keys.push('KeyW');
    else if (dy / d > 0.25) keys.push('KeyS');
    sync(keys);
  }, 80);
}"""


def main():
    ap = argparse.ArgumentParser(description='Record YouTube MP4 clip with FreeCamRecord CLI + v3 Bot.')
    ap.add_argument('--hero', type=int, default=30017, help='Hero dex ID (default: 30017 Shikamaru)')
    ap.add_argument('--start-rec', type=float, default=30.0, help='Game second to start recording (default: 30)')
    ap.add_argument('--climax-at', type=float, default=128.0, help='Game second to start reckless climax push (default: 128)')
    ap.add_argument('--die-around', type=float, default=150.0, help='Target game second for dramatic death (default: 150 / 2:30)')
    ap.add_argument('--speed', type=float, default=2.0, help='Recording playback speed (default: 2.0)')
    ap.add_argument('--fps', type=int, default=60, help='FreeCamRecord FPS (default: 60)')
    ap.add_argument('--audio', default='system', choices=['system', 'none'], help='Audio capture mode (default: system)')
    ap.add_argument('--portrait', action='store_true', help='Record in 9:16 mobile portrait layout for YouTube Shorts')
    ap.add_argument('--out', default='', help='Custom output .mp4 path')
    args = ap.parse_args()

    if not FREECAM_EXE.is_file():
        raise SystemExit(f'FreeCamRecord CLI not found at {FREECAM_EXE}')

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    slug = 'shikamaru' if args.hero == 30017 else f'dex{args.hero}'
    out_mp4 = Path(args.out) if args.out else (OUT_DIR / f'{slug}_yt_{stamp}.mp4')
    session_id = f'yt_{slug}_{stamp}'
    title_token = f'PSYT_{stamp}'

    server = QuietServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    layout_q = '' if args.portrait else '&layout=wide'
    url = f'http://127.0.0.1:{server.server_port}/.omx/digimon.html?lang=zh-TW{layout_q}&hero={args.hero}'
    win_w, win_h = (430, 860) if args.portrait else (1280, 760)
    bot_source = BOT_JS.read_text(encoding='utf8')
    recording = False

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=CHROME,
                headless=False,
                args=[
                    f'--window-size={win_w},{win_h}',
                    '--window-position=80,60',
                    '--autoplay-policy=no-user-gesture-required',
                ]
            )
            context = browser.new_context(viewport={'width': win_w - 16, 'height': win_h - 88}, service_workers='block')
            page = context.new_page()
            page.goto(url, wait_until='domcontentloaded')
            page.wait_for_function(
                'window.PS_REDRAWN_READY && window.G?.Game && document.getElementById("boot").classList.contains("hidden")',
                timeout=30000
            )
            page.evaluate(f'document.title = "{title_token} - PokeSurvivor";')
            if page.locator('#tap-start').is_visible():
                page.locator('#tap-start').click()

            quick = page.locator(f'[data-quick-naruto="{args.hero}"]')
            if quick.count() > 0:
                quick.first.click()
                page.wait_for_function(f'!(window.G?.NarutoAssets?.loading?.({args.hero}))', timeout=20000)

            hwnd = find_window_hwnd(title_token)
            if not hwnd:
                raise RuntimeError(f'Could not find browser window matching "{title_token}" via freecam windows')
            print(f'[YouTubeClip] Locked window HWND={hwnd} ({win_w}x{win_h})', flush=True)

            # Inject v3 bot with clean screen (no overlay) and warm up fast to start_rec
            page.evaluate(bot_source)
            page.evaluate('window.PSBot.setOverlay(false); window.PSBot.startLiveLoop(4, "human");')
            page.locator('#scr-menu [data-go="play"]').click()
            page.wait_for_function(f'G.Game.player?.dex === {args.hero} && G.Game.state === "playing"', timeout=25000)
            page.evaluate('window.PSBot.setSpeed(4);')
            print(f'[YouTubeClip] Warming up 0s -> {args.start_rec:.0f}s at 4x...', flush=True)

            climax_started = False
            wall0 = time.monotonic()

            while time.monotonic() - wall0 < 240:
                st = page.evaluate('''() => ({
                  state: G.Game.state,
                  t: G.Game.st ? G.Game.st.time : 0,
                  dead: !!(G.Game.player && G.Game.player.dead),
                  hp: G.Game.player ? Math.round(G.Game.player.hp) : 0,
                  maxHp: G.Game.player ? Math.round(G.Game.player.maxHp) : 0,
                  lv: G.Game.player ? G.Game.player.level : 0,
                  kills: G.Game.player ? G.Game.player.kills : 0
                })''')
                t = st['t']

                if not recording and t >= args.start_rec:
                    page.evaluate(f'window.PSBot.setSpeed({args.speed});')
                    res = freecam_cmd(
                        'start',
                        '--session', session_id,
                        '--hwnd', str(hwnd),
                        '--client-area',
                        '--bring-to-front',
                        '--fps', str(args.fps),
                        '--audio', args.audio,
                        '-o', str(out_mp4),
                        '--overwrite'
                    )
                    if not res.get('ok'):
                        raise RuntimeError(f'freecam start failed: {res}')
                    recording = True
                    print(f'[YouTubeClip] REC STARTED at t={t:.1f}s (Lv{st["lv"]}, {args.speed:g}x) -> {out_mp4}', flush=True)

                if recording and not climax_started and t >= args.climax_at:
                    climax_started = True
                    page.evaluate(RECKLESS_RUSH_JS)
                    print(f'[YouTubeClip] Climax crowd-rush started at t={t:.1f}s (HP {st["hp"]}/{st["maxHp"]})', flush=True)

                # If still alive past target death window (e.g. high HP at 2:30), keep rushing and allow natural lethal wave
                if recording and climax_started and t >= args.die_around + 2.0 and not st['dead']:
                    page.evaluate('''() => {
                      const p = G.Game.player;
                      if (p && !p.dead) {
                        // Spawn a dense sudden ambush ring right around the hero so they get dramatically overwhelmed
                        for (let i = 0; i < 10; i++) {
                          const a = (i / 10) * Math.PI * 2;
                          const e = new G.Enemy({ dex: 19, hp: 350, spd: 135, dmg: 38, xp: 0, behavior: 'chase' },
                            p.x + Math.cos(a) * 58, p.y + Math.sin(a) * 58, { hp: 2, spd: 1.3, dmg: 2.2 });
                          e.types = ['dark'];
                          G.EnemyMgr.add(e);
                        }
                      }
                    }''')

                if st['dead'] or st['state'] == 'over' or t >= args.die_around + 15.0:
                    print(f'[YouTubeClip] Run ended at t={t:.1f}s (dead={st["dead"]}, Lv{st["lv"]}, Kills={st["kills"]})', flush=True)
                    time.sleep(2.5) # hold game-over screen for 2.5s
                    break

                time.sleep(0.25)

            if recording:
                stop_res = freecam_cmd('stop', '--session', session_id)
                recording = False
                print(f'[YouTubeClip] REC STOPPED: {json.dumps(stop_res, ensure_ascii=False)}', flush=True)

            log_payload = page.evaluate('window.PSBot.exportLog(true, "youtube-clip")')
            saved = save_run_log(log_payload)
            print(f'[YouTubeClip] Saved telemetry log -> {saved["file"]}', flush=True)

            context.close()
            browser.close()
    finally:
        if recording:
            freecam_cmd('stop', '--session', session_id)
        server.shutdown()
        server.server_close()

    if out_mp4.is_file():
        mb = out_mp4.stat().st_size / (1024 * 1024)
        print(f'\n=== DONE ===\nMP4: {out_mp4} ({mb:.2f} MB)', flush=True)
    else:
        raise RuntimeError(f'Expected MP4 not created: {out_mp4}')


if __name__ == '__main__':
    main()
