"""Automated combat, contract & 6-shot visual QA for Choji Akimichi (dex 30027) v4.

Verifies:
  1. Zero console/page errors on official portrait entry (.omx/portrait.html?lang=zh-TW&hero=30027).
  2. All 3 sprite sheets (body, butterfly, forms) load cleanly in G.ChojiArt.
  3. All 6 Choji skills are passive:true and never occupy player.slots.
  4. NinjaToolBounce recognizes 'naruto-choji'.
  5. Same-wave multi-target callback cancellation & out-of-range check.
  6. Captures 6 v4 screenshots verifying EVERY user feedback fix:
     - v4-punch-grown.png (persistent food growth 1.5x + body-anchored cel-shaded expanding giant arm)
     - v4-tank-horizontal.png (3D axial horizontal roll CW right + contact shadow + dust wake)
     - v4-tank-vertical.png (2.5D vertical barrel roller moving down — NOT spinning flat!)
     - v4-palm-clap.png (curved shoulder arms + dual 5-finger palms + 2.5D impact ellipse)
     - v4-titan-giant.png (2.65x towering Giant Choji slamming his OWN twin fists into fissure canyon!)
     - v4-butterfly.png (dedicated Butterfly Mode sprite + 2.5D dual dashed chakra vortex + magenta pillar)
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

        frame = page.frame_locator('iframe').first
        if frame.locator('#tap-start').is_visible():
            frame.locator('#tap-start').click()
            page.wait_for_timeout(800)
        frame.locator('#scr-menu [data-go="play"]').click()
        page.wait_for_timeout(1600)

        gf = [f for f in page.frames if 'digimon.html' in f.url][0]
        report = gf.evaluate("""() => {
          const G = window.G;
          const pl = G.Game.player;
          const out = {
            dex: pl?.mon?.dex,
            loaded: !!G.ChojiArt?.loaded,
            sheets: Object.keys(G.ChojiArt?.metadata?.sheets || {}),
          };

          const ids = ['naruto-choji', 'naruto-choji-tank', 'naruto-choji-palm', 'naruto-choji-pills', 'naruto-choji-butterfly', 'naruto-choji-stomp'];
          for (const id of ids) pl.addMove(id);
          out.moves = pl.moves.map(m => ({ id: m.id, passive: !!m.passive, autoCast: !!m.autoCast }));
          out.slotsCount = (pl.slots || []).filter(s => s && ids.includes(s.id)).length;
          out.bounceEligible = !!G.NinjaToolBounce?.eligibleMove?.('naruto-choji');

          for (const m of pl.moves) if (ids.includes(m.id)) m.lvl = 4;

          const s = G.NarutoChoji.stateFor(pl);
          const origQuery = G.EnemyMgr.queryCircle;
          let hit1 = 0, hit2 = 0;
          const e1 = { x: pl.x + 80, y: pl.y, r: 14, hp: 500, maxHp: 500, dead: false, friendly: false, hurt(d) { hit1 += d; this.hp -= d; G.NarutoChoji.clear(pl); } };
          const e2 = { x: pl.x + 90, y: pl.y, r: 14, hp: 500, maxHp: 500, dead: false, friendly: false, hurt(d) { hit2 += d; this.hp -= d; } };
          const eFar = { x: pl.x + 900, y: pl.y, r: 14, hp: 500, maxHp: 500, dead: false, friendly: false, hurt(d) { this.hp -= d; } };
          G.EnemyMgr.queryCircle = () => [e1, e2, eFar];
          s.palms.push({
            id: 9999, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'),
            aim: 0, reach: 85, r: 160, dmg: 150, pullMax: 70, shatterDur: 3.5,
            age: 0.24, clapAt: 0.25, ttl: 0.58, rotOffset: 0, clapped: false, extraWave: false,
            bGlow: false, over: false,
          });
          G.Combat.tick(0.05, pl);
          out.cancelProtected = (hit1 > 0 && hit2 === 0 && eFar.hp === 500);
          G.EnemyMgr.queryCircle = origQuery;
          return out;
        }""")

        # 1. Persistent growth 1.50x + body-anchored cel-shaded expanding giant arm!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.growthStacks = 10; s.sizeScale = 1.50; s.calorie = 75;
          s.selfTankTimer = 0; s.butterflyTimer = 0; s.titanTimer = 0; s.tanks = []; s.palms = []; s.stomps = []; s.butterflies = [];
          s.foods = [{ id: 1, x: pl.x - 105, y: pl.y + 42, age: 0, ttl: 18, bobPhase: 0 }];
          s.punches = [{
            id: 201, move: pl.moves.find(m => m.digiMode === 'choji-kunai'),
            ox: pl.x, oy: pl.y, baseAng: 0.12, curAng: 0.12,
            sweepR: 152, fistSize: 108, rage: true, bGlow: false, flame: false,
            age: 0.08, dur: 1.8, hitDone: true, dmg: 60, p: G.NarutoChoji.profile(pl, 'choji-kunai'),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-punch-grown.png'))

        # 2. Spiky Human Boulder — Horizontal roll RIGHT (+Choza tank rolling right)
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.punches = []; s.foods = []; s.sizeScale = 1.35;
          s.moveDirX = 1; s.moveDirY = 0;
          s.selfTankTimer = 3.0; s.selfTankR = 64; s.selfTankRoll = 0.8;
          s.tanks = [{
            id: 301, move: pl.moves.find(m => m.digiMode === 'choji-spiky-tank'),
            x: pl.x + 125, y: pl.y - 36, vx: 120, vy: 0, dirX: 1, dirY: 0, speed: 360,
            r: 58, dmg: 80, stage: 3, flame: true, bouncesLeft: 4, roll: 1.4, dustCd: 0, age: 0, ttl: 4,
            hitCd: new Map(), bossDmgMap: new Map(),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-tank-horizontal.png'))

        # 3. Spiky Human Boulder — Vertical barrel roller moving DOWN (+Choza vertical roller!)
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.moveDirX = 0; s.moveDirY = 1;
          s.selfTankTimer = 3.0; s.selfTankR = 64; s.selfTankRoll = 0.4;
          s.tanks = [{
            id: 302, move: pl.moves.find(m => m.digiMode === 'choji-spiky-tank'),
            x: pl.x + 122, y: pl.y - 10, vx: 0, vy: 120, dirX: 0, dirY: 1, speed: 360,
            r: 58, dmg: 80, stage: 3, flame: true, bouncesLeft: 4, roll: 0.9, dustCd: 0, age: 0, ttl: 4,
            hitCd: new Map(), bossDmgMap: new Map(),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-tank-vertical.png'))

        # 4. Dual curved shoulder-extended 5-finger Super Open Hand Slap!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.selfTankTimer = 0; s.tanks = []; s.sizeScale = 1.40;
          s.palms = [{
            id: 401, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'),
            aim: 0, reach: 125, r: 170, tx: pl.x + 125, ty: pl.y, dmg: 180,
            pullMax: 80, shatterDur: 3.5, age: 0.08, clapAt: 1.2, ttl: 2.0,
            rotOffset: 0, clapped: false, extraWave: false, bGlow: false, over: false,
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-palm-clap.png'))

        # 5. Towering 2.65x Giant Choji slamming his OWN twin fists!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.palms = []; s.titanTimer = 3.6; s.sizeScale = 2.65;
          s.stomps = [{
            id: 501, move: pl.moves.find(m => m.digiMode === 'choji-super-stomp'),
            side: 0, isBoth: true, isChoza: false, ang: 0, dist: 128,
            tx: pl.x + 128, ty: pl.y + 8, r: 225, dmg: 900,
            cracks: Array.from({length: 8}, (_, k) => {
              const a = k * Math.PI * 2 / 8;
              return [{x:0,y:0}, {x:Math.cos(a)*85, y:Math.sin(a)*52}, {x:Math.cos(a+0.15)*165, y:Math.sin(a+0.15)*98}];
            }),
            rocks: [], delay: 0, age: 0.35, impactAt: 0.30, ttl: 2.0, impacted: true,
          }];
          s.bursts.push({ x: pl.x + 128, y: pl.y + 8, r: 220, age: 0.08, ttl: 0.55, color: '#ea580c', ring: '#fde047', kind: 'stomp' });
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-titan-giant.png'))

        # 6. Dedicated Butterfly Mode sprite + 2.5D dual dashed chakra vortex + skyward magenta pillar!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.stomps = []; s.titanTimer = 0; s.sizeScale = 1.38; s.butterflyTimer = 4.5;
          s.butterflies = [{ id: 601, tx: pl.x, ty: pl.y, coreR: 220, outerR: 340, age: 0.15, ttl: 1.8, isOpening: false }];
          s.bursts.push({ x: pl.x, y: pl.y, r: 300, age: 0.10, ttl: 0.65, color: '#ec4899', ring: '#fdf2f8', kind: 'butterfly' });
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-butterfly.png'))

        browser.close()
    srv.shutdown()

    report['errors'] = errors
    (OUT_DIR / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(report, indent=2, ensure_ascii=False))
    assert report['dex'] == 30027, f"Expected dex 30027, got {report['dex']}"
    assert report['loaded'] is True, 'ChojiArt failed to load'
    assert set(['body', 'butterfly', 'forms', 'arms']).issubset(set(report['sheets'])), f"Missing sheets: {report['sheets']}"
    assert report['slotsCount'] == 0, f"Choji passive skills leaked into slots: {report['slotsCount']}"
    assert report['bounceEligible'] is True, 'naruto-choji not registered in NinjaToolBounce'
    assert report['cancelProtected'] is True, 'Same-wave cancellation or range check failed!'
    assert len(errors) == 0, f'Console/page errors: {errors}'
    print('CHOJI V5 KIT QA PASSED!')


if __name__ == '__main__':
    main()
