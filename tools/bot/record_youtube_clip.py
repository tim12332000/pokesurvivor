"""Record a clean, 60 FPS, audio-enabled YouTube clip using either FreeCamRecord CLI
(on interactive Windows desktop) or Chromium-native MediaRecorder (--backend browser,
works inside headless/sandboxed environments with zero external dependencies).

Pacing for high YouTube retention:
  - 0:00 -> start_rec (default 30s): warms up at 4x speed so skills are active on frame 1
  - start_rec -> climax (default 128s): switches to 2x speed, starts 60 FPS recording
  - climax -> death (around ~150s / 2:30): switches bot into reckless crowd-rush so the hero
    naturally gets overwhelmed and dies right around 2:30 for dramatic YouTube suspense,
    holds 2.5s after death, then stops and saves the video + telemetry log.

Usage:
  # Browser-native 60 FPS + Web Audio (works anywhere, incl. sandbox/headless)
  python tools/bot/record_youtube_clip.py --backend browser --hero 30017 --start-rec 30 --die-around 150

  # FreeCamRecord CLI 60 FPS + System Audio MP4 (run from interactive Windows PowerShell)
  python tools/bot/record_youtube_clip.py --backend freecam --hero 30017 --start-rec 30 --die-around 150
"""
from __future__ import annotations

import argparse
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
from threading import Thread
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_animation_complete import CHROME
from bot.serve_live import save_run_log

ROOT = Path(__file__).resolve().parents[2]
BOT_JS = ROOT / 'tools' / 'bot' / 'utility_bt_bot.js'
FREECAM_EXE = Path(r'C:\Git\FreeCamRecord\bin\cli-ready\freecam.exe')
OUT_DIR = ROOT / 'output' / 'youtube-clips'

# Injected before any game script runs so every Web Audio node connected to ctx.destination
# is also mirrored into a MediaStreamAudioDestinationNode for recording.
AUDIO_TAP_INIT_JS = r"""() => {
  const taps = new WeakMap();
  window.__psAudioStreams = [];
  function ensureTap(ctx) {
    if (!ctx || typeof ctx.createMediaStreamDestination !== 'function') return null;
    let dest = taps.get(ctx);
    if (!dest) {
      dest = ctx.createMediaStreamDestination();
      taps.set(ctx, dest);
      window.__psAudioStreams.push(dest.stream);
    }
    return dest;
  }
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(target, ...rest) {
    const res = origConnect.call(this, target, ...rest);
    try {
      if (target && this.context && target === this.context.destination) {
        const tap = ensureTap(this.context);
        if (tap && this !== tap) {
          origConnect.call(this, tap);
        }
      }
    } catch (_) {}
    return res;
  };
}"""

BROWSER_RECORDER_JS = r"""() => {
  if (window.__psBrowserRec) return;
  let mr = null, chunks = [], chosenMime = '';

  function pickMime() {
    const candidates = [
      'video/mp4;codecs=avc1.640032,mp4a.40.2',
      'video/mp4;codecs=avc1.64002A,mp4a.40.2',
      'video/mp4;codecs=avc1.4D002A,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm'
    ];
    for (const m of candidates) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  window.__psBrowserRec = {
    async start(fps = 60, targetW = 1080, targetH = 1920) {
      let vStream = null;
      let sourceKind = 'tab';
      try {
        // Full-tab compositor capture at explicit HD/Full-HD resolution so Chromium never downscales to blurry CSS pixels.
        vStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: targetW },
            height: { ideal: targetH },
            frameRate: { ideal: fps, max: fps }
          },
          audio: false,
          preferCurrentTab: true
        });
      } catch (err) {
        sourceKind = 'canvas-fallback';
        const cv = document.getElementById('game');
        if (!cv || !cv.captureStream) throw new Error('Tab & canvas capture both unavailable: ' + err);
        vStream = cv.captureStream(fps);
      }
      const vTrack = vStream.getVideoTracks()[0];
      if (vTrack && typeof vTrack.applyConstraints === 'function') {
        try {
          await vTrack.applyConstraints({
            width: { ideal: targetW },
            height: { ideal: targetH },
            frameRate: { ideal: fps, max: fps }
          });
        } catch (_) {}
      }
      const vSettings = vTrack && typeof vTrack.getSettings === 'function' ? vTrack.getSettings() : {};
      const tracks = [...vStream.getVideoTracks()];
      for (const aStream of (window.__psAudioStreams || [])) {
        for (const at of aStream.getAudioTracks()) tracks.push(at);
      }
      const combined = new MediaStream(tracks);
      chosenMime = pickMime();
      chunks = [];
      const opts = { videoBitsPerSecond: 16_000_000 };
      if (chosenMime) opts.mimeType = chosenMime;
      mr = new MediaRecorder(combined, opts);
      mr.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      mr.start(500);
      return {
        ok: true,
        sourceKind,
        mime: chosenMime || mr.mimeType,
        width: vSettings.width || 0,
        height: vSettings.height || 0,
        fps: vSettings.frameRate || 0,
        audioTracks: tracks.length - vStream.getVideoTracks().length
      };
    },
    stopAndUpload(uploadUrl) {
      return new Promise((resolve, reject) => {
        if (!mr) return resolve({ ok: false, error: 'not started' });
        mr.onstop = async () => {
          try {
            const mime = chosenMime || mr.mimeType || 'video/webm';
            const blob = new Blob(chunks, { type: mime });
            const resp = await fetch(uploadUrl, {
              method: 'POST',
              headers: { 'Content-Type': mime },
              body: blob
            });
            const j = await resp.json();
            resolve({ ok: true, mime, bytes: blob.size, ...j });
          } catch (err) {
            reject(err);
          }
        };
        mr.stop();
      });
    }
  };
}"""

RECKLESS_RUSH_JS = r"""() => {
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
    const si = document.getElementById('scr-item');
    if (si && !si.classList.contains('hidden')) {
      sync([]);
      const c = document.querySelector('#item-cards .card');
      if (c) c.click();
      return;
    }
    const sb = document.getElementById('scr-bond');
    if (sb && !sb.classList.contains('hidden')) {
      sync([]);
      const c = document.querySelector('#bond-cards .card');
      if (c) c.click();
      return;
    }
    if (G.Game.state !== 'playing') { sync([]); return; }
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


def make_upload_handler(upload_target: dict):
    class ClipHandler(SimpleHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'

        def log_message(self, format, *args):
            pass

        def do_GET(self):
            try:
                super().do_GET()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

        def do_POST(self):
            if self.path != '/upload-clip':
                self.send_error(404)
                return
            length = int(self.headers.get('Content-Length', '0'))
            ctype = (self.headers.get('Content-Type') or '').lower()
            data = self.rfile.read(length)
            ext = '.mp4' if 'mp4' in ctype else '.webm'
            dest = upload_target['base_path'].with_suffix(ext)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            upload_target['saved_path'] = dest
            body = json.dumps({'saved': str(dest), 'ext': ext, 'size': len(data)}).encode('utf8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    return ClipHandler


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


def main():
    ap = argparse.ArgumentParser(description='Record YouTube clip with FreeCamRecord CLI or browser MediaRecorder.')
    ap.add_argument('--backend', default='browser', choices=['browser', 'freecam'], help='Capture backend (default: browser)')
    ap.add_argument('--hero', type=int, default=30017, help='Hero dex ID (default: 30017 Shikamaru)')
    ap.add_argument('--start-rec', type=float, default=30.0, help='Game second to start recording (default: 30)')
    ap.add_argument('--climax-at', type=float, default=128.0, help='Game second to start reckless climax push (default: 128)')
    ap.add_argument('--die-around', type=float, default=150.0, help='Target game second for dramatic death (default: 150 / 2:30)')
    ap.add_argument('--speed', type=float, default=2.0, help='Recording playback speed (default: 2.0)')
    ap.add_argument('--fps', type=int, default=60, help='Capture FPS (default: 60)')
    ap.add_argument('--card-pause-ms', type=int, default=550, help='Milliseconds to preview cards before highlight (default: 550)')
    ap.add_argument('--card-highlight-ms', type=int, default=380, help='Milliseconds for golden pick highlight + ripple animation (default: 380)')
    ap.add_argument('--audio', default='system', choices=['system', 'none'], help='Audio capture mode for freecam (default: system)')
    ap.add_argument('--portrait', action='store_true', help='Record in 9:16 mobile portrait layout for YouTube Shorts')
    ap.add_argument('--out', default='', help='Custom output path (without/with extension)')
    args = ap.parse_args()

    if args.backend == 'freecam' and not FREECAM_EXE.is_file():
        raise SystemExit(f'FreeCamRecord CLI not found at {FREECAM_EXE}')

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    slug = {30017: 'shikamaru', 30022: 'deidara'}.get(args.hero, f'dex{args.hero}')
    base_out = Path(args.out) if args.out else (OUT_DIR / f'{slug}_yt_{stamp}.mp4')
    session_id = f'yt_{slug}_{stamp}'
    title_token = f'PSYT_{stamp}'
    upload_target = {'base_path': base_out, 'saved_path': None}

    handler_cls = make_upload_handler(upload_target)
    server = QuietServer(('127.0.0.1', 0), partial(handler_cls, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    layout_q = '' if args.portrait else '&layout=wide'
    url = f'http://127.0.0.1:{server.server_port}/.omx/digimon.html?lang=zh-TW{layout_q}&hero={args.hero}'
    upload_url = f'http://127.0.0.1:{server.server_port}/upload-clip'
    win_w, win_h = (540, 960) if args.portrait else (1280, 720)
    dpr = 2 if args.portrait else 1
    rec_w, rec_h = win_w * dpr, win_h * dpr
    bot_source = BOT_JS.read_text(encoding='utf8')
    recording = False
    hwnd = None

    try:
        with sync_playwright() as pw:
            use_headless = (args.backend == 'browser')
            launch_args = [
                '--autoplay-policy=no-user-gesture-required',
                '--enable-usermedia-screen-capturing',
                f'--auto-select-tab-capture-source-by-title={title_token}',
                '--allow-http-screen-capture',
                f'--force-device-scale-factor={dpr}',
            ]
            if not use_headless:
                launch_args += [f'--window-size={win_w},{win_h + 72}', '--window-position=80,60']
            browser = pw.chromium.launch(executable_path=CHROME, headless=use_headless, args=launch_args)
            ctx_opts = {'viewport': {'width': win_w, 'height': win_h}, 'service_workers': 'block'}
            if args.portrait:
                ctx_opts.update(is_mobile=True, has_touch=True, device_scale_factor=dpr)
            context = browser.new_context(**ctx_opts)
            if args.backend == 'browser':
                context.add_init_script(f'({AUDIO_TAP_INIT_JS})();')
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

            if args.backend == 'freecam':
                hwnd = find_window_hwnd(title_token)
                if not hwnd:
                    raise RuntimeError(f'Could not find browser window matching "{title_token}"')
                print(f'[YouTubeClip] Locked window HWND={hwnd} ({win_w}x{win_h})', flush=True)
            else:
                page.evaluate(BROWSER_RECORDER_JS)

            page.evaluate(bot_source)
            page.evaluate('window.PSBot.setOverlay(false); window.PSBot.setCardPauseMs(200); window.PSBot.startLiveLoop(4, "human");')
            page.locator('#scr-menu [data-go="play"]').click()
            page.wait_for_function(f'G.Game.player?.dex === {args.hero} && G.Game.state === "playing"', timeout=25000)
            page.evaluate('window.PSBot.setSpeed(4);')
            print(f'[YouTubeClip] ({args.backend}) Warming up 0s -> {args.start_rec:.0f}s at 4x...', flush=True)

            climax_started = False
            wall0 = time.monotonic()
            max_wall = max(240.0, (args.die_around / max(1.0, args.speed)) * 2.5 + 120.0)

            while time.monotonic() - wall0 < max_wall:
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
                    page.evaluate(f'window.PSBot.setSpeed({args.speed}); window.PSBot.setCardPauseMs({args.card_pause_ms}); window.PSBot.setCardHighlightMs({args.card_highlight_ms});')
                    if args.backend == 'freecam':
                        res = freecam_cmd(
                            'start', '--session', session_id, '--hwnd', str(hwnd),
                            '--client-area', '--bring-to-front', '--fps', str(args.fps),
                            '--audio', args.audio, '-o', str(base_out), '--overwrite'
                        )
                        if not res.get('ok'):
                            raise RuntimeError(f'freecam start failed: {res}')
                    else:
                        res = page.evaluate(f'window.__psBrowserRec.start({args.fps}, {rec_w}, {rec_h})')
                        print(f'[YouTubeClip] Browser MediaRecorder: {res}', flush=True)
                    recording = True
                    print(f'[YouTubeClip] REC STARTED at t={t:.1f}s (Lv{st["lv"]}, {args.speed:g}x)', flush=True)

                if recording and not climax_started and t >= args.climax_at:
                    climax_started = True
                    page.evaluate(RECKLESS_RUSH_JS)
                    print(f'[YouTubeClip] Climax crowd-rush started at t={t:.1f}s (HP {st["hp"]}/{st["maxHp"]})', flush=True)

                if recording and climax_started and t >= args.die_around + 2.0 and not st['dead']:
                    page.evaluate('''() => {
                      const p = G.Game.player;
                      if (p && !p.dead) {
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
                    time.sleep(2.5)
                    break

                time.sleep(0.25)

            final_file = None
            if recording:
                if args.backend == 'freecam':
                    stop_res = freecam_cmd('stop', '--session', session_id)
                    print(f'[YouTubeClip] REC STOPPED: {json.dumps(stop_res, ensure_ascii=False)}', flush=True)
                    final_file = base_out
                else:
                    up_res = page.evaluate('u => window.__psBrowserRec.stopAndUpload(u)', upload_url)
                    print(f'[YouTubeClip] REC UPLOADED: {json.dumps(up_res, ensure_ascii=False)}', flush=True)
                    final_file = upload_target['saved_path']
                recording = False

            log_payload = page.evaluate('window.PSBot.exportLog(true, "youtube-clip")')
            saved = save_run_log(log_payload)
            print(f'[YouTubeClip] Saved telemetry log -> {saved["file"]}', flush=True)

            context.close()
            browser.close()
    finally:
        if recording and args.backend == 'freecam':
            freecam_cmd('stop', '--session', session_id)
        server.shutdown()
        server.server_close()

    if final_file and Path(final_file).is_file():
        mb = Path(final_file).stat().st_size / (1024 * 1024)
        print(f'\n=== DONE ===\nVIDEO: {final_file} ({mb:.2f} MB)', flush=True)
    else:
        raise RuntimeError(f'Expected video file not created: {final_file}')


if __name__ == '__main__':
    main()
