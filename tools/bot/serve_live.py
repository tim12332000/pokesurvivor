"""Local dev server that auto-injects tools/bot/utility_bt_bot.js when ?bot=1 is present,
and persists structured game telemetry logs to output/bot-logs/ for post-run balance
and difficulty review.

Open:
  http://127.0.0.1:8765/.omx/digimon.html?lang=zh-TW&layout=wide&bot=1
"""
from __future__ import annotations

from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import time
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
LOG_DIR = ROOT / 'output' / 'bot-logs'
INDEX_PATH = LOG_DIR / 'index.jsonl'

SAFE_ID_RE = re.compile(r'[^a-zA-Z0-9._-]+')


def build_inject_snippet(mode: str = 'bot') -> str:
    ts = int(time.time())
    if mode == 'record':
        return (
            f'\n<script src="/tools/bot/human_recorder.js?t={ts}"></script>\n'
            '<script>(function(){const iv=setInterval(function(){'
            'if(window.PSHumanRec&&window.G&&window.G.Game){clearInterval(iv);window.PSHumanRec.start();}'
            '},120);})();</script>\n'
        )
    return (
        f'\n<script src="/tools/bot/utility_bt_bot.js?t={ts}"></script>\n'
        '<script>(function(){const iv=setInterval(function(){'
        'if(window.PSBot&&window.G&&window.G.Game){clearInterval(iv);window.PSBot.startLiveLoop();}'
        '},120);})();</script>\n'
    )


def save_run_log(payload: dict) -> dict:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    meta = payload.get('meta') or {}
    raw_id = str(meta.get('runId') or datetime.now().strftime('%Y%m%d_%H%M%S_run'))
    run_id = SAFE_ID_RE.sub('_', raw_id).strip('_') or 'run'
    log_file = LOG_DIR / f'{run_id}.json'
    payload['savedAt'] = datetime.now().isoformat(timespec='seconds')
    log_file.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf8')

    # Update index.jsonl (replace existing line for same runId or append)
    summary = payload.get('summary') or {}
    index_entry = {
        'runId': run_id,
        'savedAt': payload['savedAt'],
        'final': bool(payload.get('isFinal')),
        'mode': meta.get('mode', 'live-browser'),
        'persona': meta.get('persona', 'pro'),
        'heroDex': meta.get('heroDex'),
        'heroName': meta.get('heroName'),
        'time': summary.get('time', 0),
        'playbackSpeed': summary.get('playbackSpeed', 2),
        'avgFps': summary.get('avgFps', 60),
        'dead': summary.get('dead', False),
        'level': summary.get('level', 0),
        'kills': summary.get('kills', 0),
        'dmgDealt': summary.get('dmgDealt', 0),
        'avgDps': summary.get('avgDps', 0),
        'minHpRatio': summary.get('minHpRatio', 1),
        'damageTakenTotal': summary.get('damageTakenTotal', 0),
        'damageTakenCount': summary.get('damageTakenCount', 0),
        'file': str(log_file.relative_to(ROOT)).replace('\\', '/')
    }
    lines: list[dict] = []
    if INDEX_PATH.exists():
        for raw in INDEX_PATH.read_text(encoding='utf8').splitlines():
            if not raw.strip():
                continue
            try:
                obj = json.loads(raw)
                if obj.get('runId') != run_id:
                    lines.append(obj)
            except Exception:
                pass
    lines.append(index_entry)
    INDEX_PATH.write_text(
        '\n'.join(json.dumps(x, ensure_ascii=False) for x in lines) + '\n',
        encoding='utf8'
    )
    return {'ok': True, 'runId': run_id, 'file': index_entry['file']}


class BotInjectHandler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        pass

    def do_GET(self):
        parts = urlsplit(self.path)
        qs = parse_qs(parts.query)
        if parts.path.endswith('.html') and (qs.get('bot') == ['1'] or qs.get('record') == ['1']):
            fs_path = (ROOT / parts.path.lstrip('/')).resolve()
            if fs_path.is_file() and str(fs_path).startswith(str(ROOT)):
                html = fs_path.read_text(encoding='utf8')
                snippet = build_inject_snippet('record' if qs.get('record') == ['1'] else 'bot')
                if '</body>' in html:
                    html = html.replace('</body>', snippet + '</body>', 1)
                else:
                    html += snippet
                data = html.encode('utf8')
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(data)))
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                self.wfile.write(data)
                return
        if parts.path == '/api/bot-logs':
            items = []
            if INDEX_PATH.exists():
                for raw in INDEX_PATH.read_text(encoding='utf8').splitlines():
                    if raw.strip():
                        try:
                            items.append(json.loads(raw))
                        except Exception:
                            pass
            body = json.dumps({'ok': True, 'runs': items}, ensure_ascii=False).encode('utf8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        parts = urlsplit(self.path)
        if parts.path != '/api/bot-log':
            self.send_error(404)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode('utf8'))
            result = save_run_log(payload)
            body = json.dumps(result, ensure_ascii=False).encode('utf8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            s = payload.get('summary') or {}
            tag = 'FINAL' if payload.get('isFinal') else 'CKPT'
            print(
                f"[BotLog {tag}] {result['runId']} | t={s.get('time', 0)}s Lv{s.get('level', 0)} "
                f"HP={s.get('hp', 0)}/{s.get('maxHp', 0)} Kills={s.get('kills', 0)} -> {result['file']}",
                flush=True
            )
        except Exception as exc:
            err = json.dumps({'ok': False, 'error': str(exc)}).encode('utf8')
            self.send_response(400)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(err)))
            self.end_headers()
            self.wfile.write(err)


def main():
    server = ThreadingHTTPServer(('0.0.0.0', 8765), BotInjectHandler)
    print('Bot live server ready on 0.0.0.0:8765', flush=True)
    print('  Desktop: http://127.0.0.1:8765/.omx/digimon.html?lang=zh-TW&layout=wide&record=1', flush=True)
    print(f'Logs directory: {LOG_DIR}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
