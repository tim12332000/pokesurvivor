"""End-to-end browser verification for version badge, update detection, and refresh."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from test_animation_complete import CHROME

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist-digimon'


class VersionedSiteHandler(SimpleHTTPRequestHandler):
    served_version = None
    manifest_version = None

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def log_message(self, *_args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/version.json':
            body = json.dumps({'v': self.manifest_version, 'at': '2026-12-13T01:00:00Z'}).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == '/.omx/digimon.html':
            html = (DIST / '.omx/digimon.html').read_text(encoding='utf-8')
            html = re.sub(
                r'(<meta\b[^>]*\bname="ps-version"[^>]*\bcontent=")[^"]*(")',
                rf'\g<1>{self.served_version}\2',
                html,
            )
            body = html.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'public, max-age=3600')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


def verify_flow(page, base, label):
    v1 = 'v2026.12.13-old11111'
    v2 = 'v2026.12.13-new22222'
    VersionedSiteHandler.served_version = v1
    VersionedSiteHandler.manifest_version = v1

    page.goto(f'{base}/.omx/portrait.html?lang=zh-TW', wait_until='domcontentloaded')
    frame = page.frame_locator('#portrait-game')
    frame.locator('#ps-version-badge').wait_for(state='visible', timeout=20000)
    assert frame.locator('#ps-version-badge').inner_text().strip() == v1, f'{label}: badge did not show {v1}'
    assert frame.locator('#ps-update-banner').count() == 0 or not frame.locator('#ps-update-banner').is_visible(), (
        f'{label}: banner should stay hidden when up to date'
    )

    # Simulate a new release going live on the server while player opens or returns to the game.
    VersionedSiteHandler.served_version = v2
    VersionedSiteHandler.manifest_version = v2

    # Trigger immediate check (same path as opening with cached v1 HTML or clicking version badge / returning to tab).
    frame.locator('#ps-version-badge').click()
    frame.locator('#ps-update-banner').wait_for(state='visible', timeout=10000)
    banner_text = frame.locator('#ps-update-banner').inner_text()
    assert v2 in banner_text and v1 in banner_text, f'{label}: banner missing versions: {banner_text}'

    # Click the refresh button and verify top page reloads cleanly into v2.
    with page.expect_navigation(wait_until='domcontentloaded', timeout=20000):
        frame.locator('#ps-update-btn').click()

    frame = page.frame_locator('#portrait-game')
    frame.locator('#ps-version-badge').wait_for(state='visible', timeout=20000)
    assert frame.locator('#ps-version-badge').inner_text().strip() == v2, f'{label}: did not refresh to {v2}'
    assert frame.locator('#ps-update-banner').count() == 0 or not frame.locator('#ps-update-banner').is_visible(), (
        f'{label}: banner should be hidden after updating to {v2}'
    )
    assert '_v=' not in page.url, f'{label}: _v reload param was not cleaned from URL: {page.url}'


    # Also verify opening the game with stale cached HTML immediately shows the refresh banner without any click.
    VersionedSiteHandler.served_version = v1
    VersionedSiteHandler.manifest_version = v2
    page.goto(f'{base}/.omx/portrait.html?lang=zh-TW', wait_until='domcontentloaded')
    frame = page.frame_locator('#portrait-game')
    frame.locator('#ps-update-banner').wait_for(state='visible', timeout=15000)
    VersionedSiteHandler.served_version = v2
    with page.expect_navigation(wait_until='domcontentloaded', timeout=20000):
        frame.locator('#ps-update-btn').click()
    frame = page.frame_locator('#portrait-game')
    frame.locator('#ps-version-badge').wait_for(state='visible', timeout=20000)
    assert frame.locator('#ps-version-badge').inner_text().strip() == v2, f'{label}: auto-prompt refresh did not land on {v2}'


def main():
    assert (DIST / 'version.json').is_file(), 'Run tools/build_digimon_site.py first'
    built_ver = json.loads((DIST / 'version.json').read_text(encoding='utf-8'))['v']
    built_html = (DIST / '.omx/digimon.html').read_text(encoding='utf-8')
    assert f'<meta name="ps-version" content="{built_ver}">' in built_html, 'Built HTML and version.json mismatch'

    with ThreadingHTTPServer(('127.0.0.1', 0), VersionedSiteHandler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}'
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=CHROME, headless=True)
            for label, viewport in [('desktop', {'width': 1280, 'height': 844}), ('mobile390', {'width': 390, 'height': 844})]:
                context = browser.new_context(viewport=viewport)
                page = context.new_page()
                verify_flow(page, base, label)
                context.close()
            browser.close()
        server.shutdown()
    print(f'Verified version detection and refresh flow on desktop & mobile390 (built version: {built_ver}).')


if __name__ == '__main__':
    main()
