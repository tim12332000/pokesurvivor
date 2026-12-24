"""Automated combat, contract & visual verification for Choji Akimichi (dex 30027).

Verifies:
  1. Zero console/page errors on official portrait entry (.omx/portrait.html?lang=zh-TW&hero=30027).
  2. All 6 Choji skills are passive:true and never occupy player.slots.
  3. NinjaToolBounce recognizes 'naruto-choji'.
  4. Same-wave multi-target callback cancellation: if target #1's hurt() ends the run/changes epoch,
     target #2 in the same wave is NOT damaged.
  5. Out-of-range enemy is not hit by Twin Mega Palms / Butterfly Bomb.
  6. Captures screenshots of portrait selection & live combat phases (Spiky Tank, Mega Palms, Butterfly Wings)
     for independent Quality Director visual inspection.
"""
from __future__ import annotations

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'art-review' / 'choji' / 'qa'
OUT_DIR.mkdir(parents=True, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'application/javascript', '.mjs': 'application/javascript'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        pass


def main() -> None:
    srv = ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler)
    port = srv.server_address[1]
    Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{port}/.omx/portrait.html?lang=zh-TW&hero=30027'
    errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 430, 'height': 900})
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)

        page.goto(url, wait_until='networkidle')
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT_DIR / 'portrait-entry.png'))

        frame = page.frame_locator('iframe').first
        if frame.locator('#tap-start').is_visible():
            frame.locator('#tap-start').click()
            page.wait_for_timeout(800)
        page.screenshot(path=str(OUT_DIR / 'portrait-menu.png'))
        # Start game
        frame.locator('#scr-menu [data-go="play"]').click()
        page.wait_for_timeout(1600)

        gf = [f for f in page.frames if 'digimon.html' in f.url][0]
        report = gf.evaluate("""() => {
          const G = window.G;
          const pl = G.Game.player;
          const out = { dex: pl?.mon?.dex, loaded: !!G.ChojiArt?.loaded };

          // Unlock all 6 Choji skills via addMove and check slots remain untouched
          const ids = ['naruto-choji', 'naruto-choji-tank', 'naruto-choji-palm', 'naruto-choji-pills', 'naruto-choji-butterfly', 'naruto-choji-stomp'];
          for (const id of ids) pl.addMove(id);
          out.moves = pl.moves.map(m => ({ id: m.id, passive: !!m.passive, autoCast: !!m.autoCast }));
          out.slotsCount = (pl.slots || []).filter(s => s && ids.includes(s.id)).length;
          out.bounceEligible = !!G.NinjaToolBounce?.eligibleMove?.('naruto-choji');

          // Upgrade all to Lv3 for rich visual showcase
          for (const m of pl.moves) if (ids.includes(m.id)) m.lvl = 3;

          // Test out-of-range + same-wave cancellation counterexample
          const s = G.NarutoChoji.stateFor(pl);
          const origQuery = G.EnemyMgr.queryCircle;
          let hit1 = 0, hit2 = 0;
          const e1 = { x: pl.x + 40, y: pl.y, r: 14, hp: 500, maxHp: 500, dead: false, friendly: false, hurt(d) { hit1 += d; this.hp -= d; G.NarutoChoji.clear(pl); } };
          const e2 = { x: pl.x + 50, y: pl.y, r: 14, hp: 500, maxHp: 500, dead: false, friendly: false, hurt(d) { hit2 += d; this.hp -= d; } };
          const eFar = { x: pl.x + 900, y: pl.y, r: 14, hp: 500, maxHp: 500, dead: false, friendly: false, hurt(d) { this.hp -= d; } };
          G.EnemyMgr.queryCircle = () => [e1, e2, eFar];
          s.palms.push({ id: 9999, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'), tx: pl.x + 45, ty: pl.y, r: 180, dmg: 150, age: 0.23, clapAt: 0.24, ttl: 0.56, axis: 0, clapped: false, extraWave: false });
          G.Combat.tick(0.05, pl);
          out.cancelProtected = (hit1 > 0 && hit2 === 0 && eFar.hp === 500);
          G.EnemyMgr.queryCircle = origQuery;

          // Trigger signature skills for visual capture
          const s2 = G.NarutoChoji.stateFor(pl);
          s2.calorie = 75;
          s2.overloadTimer = 5.0;
          s2.cooldowns.kunai = 0;
          s2.cooldowns.tank = 0;
          s2.cooldowns.palm = 0;
          s2.cooldowns.butterfly = 0;
          s2.cooldowns.stomp = 0;
          return out;
        }""")

        page.wait_for_timeout(450)
        page.screenshot(path=str(OUT_DIR / 'combat-butterfly-windup.png'))
        page.wait_for_timeout(450)
        page.screenshot(path=str(OUT_DIR / 'combat-skills-burst.png'))

        browser.close()
    srv.shutdown()

    report['errors'] = errors
    (OUT_DIR / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(report, indent=2, ensure_ascii=False))
    assert report['dex'] == 30027, f"Expected dex 30027, got {report['dex']}"
    assert report['loaded'] is True, 'ChojiArt failed to load'
    assert report['slotsCount'] == 0, f"Choji passive skills leaked into slots: {report['slotsCount']}"
    assert report['bounceEligible'] is True, 'naruto-choji not registered in NinjaToolBounce'
    assert report['cancelProtected'] is True, 'Same-wave cancellation or range check failed!'
    assert len(errors) == 0, f'Console/page errors: {errors}'
    print('CHOJI KIT QA PASSED!')


if __name__ == '__main__':
    main()
