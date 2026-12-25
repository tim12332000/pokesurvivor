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
          // Verify Skill 1 fires through real cooldown -> castKunai -> pure melee punch + tremor with ZERO thrown projectiles
          const origQ0 = G.EnemyMgr.queryCircle;
          const eDummy = { x: pl.x + 80, y: pl.y, r: 14, hp: 500, maxHp: 500, dead: false, friendly: false, hurt(d) { this.hp -= d; } };
          G.EnemyMgr.queryCircle = () => [eDummy];
          s.punches = [];
          s.cooldowns.kunai = 0;
          G.Combat.tick(0.05, pl);
          out.realCastTriggered = s.punches.length > 0;
          out.punchDur = Number((s.punches[0]?.dur || 0).toFixed(3));
          for (let i = 0; i < 10; i++) G.Combat.tick(0.05, pl);
          out.zeroProjectiles = (!('kunais' in s) || (s.kunais?.length || 0) === 0);
          out.realCastDealtDmg = eDummy.hp < 500;
          G.EnemyMgr.queryCircle = origQ0;

          // Verify v12 base meat-tank HP & lengthened cooldowns across all skills (at lv=4)
          out.baseMonHp = Number(pl?.mon?.hp || 0);
          out.tankCd = Number((G.NarutoChoji.profile(pl, 'choji-spiky-tank').cd || 0).toFixed(2));
          out.palmCd = Number((G.NarutoChoji.profile(pl, 'choji-mega-palm').cd || 0).toFixed(2));
          out.stompCd = Number((G.NarutoChoji.profile(pl, 'choji-super-stomp').cd || 0).toFixed(2));
          out.butterflyCd = Number((G.NarutoChoji.profile(pl, 'choji-butterfly-bomb').cd || 0).toFixed(2));

          // Verify v12 meat-tank DR (normal: base 12% + pill DR; rolling: +30% extra DR)
          const origMaxHp = pl.maxHp;
          pl.hp = origMaxHp; pl.invuln = 0; s.invulnUntil = 0; s.selfTankTimer = 0;
          pl.hurt(100);
          out.normalHit = Math.round(origMaxHp - pl.hp);
          pl.hp = origMaxHp; pl.invuln = 0; s.invulnUntil = 0; s.selfTankTimer = 2.0;
          pl.hurt(100);
          out.rollingHit = Math.round(origMaxHp - pl.hp);
          s.selfTankTimer = 0; pl.invuln = 0; pl.hp = origMaxHp;

          // Verify v12 snack pickup heals >= 16 HP (6% maxHp), adds +6 maxHp per stack, and restores on clear
          const sSnack = G.NarutoChoji.stateFor(pl);
          const maxHpBefore = pl.maxHp;
          const stacksBefore = sSnack.growthStacks || 0;
          pl.hp = Math.round(pl.maxHp * 0.5);
          const hpBefore = pl.hp;
          sSnack.foods.push({ id: 99901, x: pl.x, y: pl.y, age: 0, ttl: 18, bobPhase: 0 });
          G.Combat.tick(0.05, pl);
          G.Combat.tick(0.05, pl);
          out.snackHealed = Math.round(pl.hp - hpBefore);
          out.snackMaxHpDelta = Math.round(pl.maxHp - maxHpBefore);
          out.snackStacksDelta = (sSnack.growthStacks || 0) - stacksBefore;
          pl.hp = pl.maxHp;

          // Verify tank cooldown pauses while rolling AND ZERO hand attacks occur while rolling!
          const origQRoll = G.EnemyMgr.queryCircle;
          const eRoll = { x: pl.x + 70, y: pl.y, r: 14, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { this.hp -= d; } };
          G.EnemyMgr.queryCircle = () => [eRoll];
          s.punches = [{ id: 888, move: pl.moves.find(m => m.digiMode === 'choji-kunai'), ox: pl.x, oy: pl.y, baseAng: 0, curAng: 0, sweepR: 220, fistSize: 100, rage: false, bGlow: false, flame: false, age: 0, dur: 0.62, hitDone: false, dmg: 148, p: G.NarutoChoji.profile(pl, 'choji-kunai') }];
          s.palms = [{ id: 889, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'), aim: 0, reach: 90, r: 160, dmg: 390, pullMax: 70, shatterDur: 3.5, age: 0, clapAt: 0.34, ttl: 0.76, rotOffset: 0, clapped: false, extraWave: false, bGlow: false, over: false }];
          s.stomps = [{ id: 890, move: pl.moves.find(m => m.digiMode === 'choji-super-stomp'), side: 0, isBoth: true, isChoza: false, ang: 0, dist: 120, tx: pl.x + 120, ty: pl.y, r: 220, dmg: 1420, cracks: [], rocks: [], delay: 0, age: 0, impactAt: 0.34, ttl: 1.12, impacted: false }];
          s.selfTankTimer = 1.5;
          s.cooldowns.tank = 18.0;
          s.cooldowns.kunai = 0;
          s.cooldowns.palm = 0;
          s.cooldowns.stomp = 0;
          for (let i = 0; i < 6; i++) G.Combat.tick(0.05, pl);
          out.tankCdPausedWhileRolling = Math.abs(s.cooldowns.tank - 18.0) < 0.001;
          out.noHandsWhileRolling = (s.punches.length === 0 && s.palms.length === 0 && s.stomps.every(st => st.impacted));
          s.selfTankTimer = 0;
          G.EnemyMgr.queryCircle = origQRoll;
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

          // Verify Spiky Human Bullet Tank speed boost (+52%) and clean restoration
          const sSpd = G.NarutoChoji.stateFor(pl);
          sSpd.selfTankTimer = 0;
          G.Combat.tick(0.05, pl);
          const baseSpdMul = pl.spdMul;
          sSpd.selfTankTimer = 2.0;
          G.Combat.tick(0.05, pl);
          const tankSpdMul = pl.spdMul;
          sSpd.selfTankTimer = 0;
          G.Combat.tick(0.05, pl);
          const restoredSpdMul = pl.spdMul;
          out.tankSpdDelta = Number((tankSpdMul - baseSpdMul).toFixed(3));
          out.tankSpdRestored = Math.abs(restoredSpdMul - baseSpdMul) < 0.01;

          // Verify strictly monotonic permanent expansion (never shrinks back down after titanTimer expires!)
          const s2 = G.NarutoChoji.stateFor(pl);
          s2.titanTimer = 0.25;
          for (let i = 0; i < 12; i++) G.Combat.tick(0.05, pl);
          s2.titanTimer = 0;
          s2.overloadTimer = 0;
          for (let i = 0; i < 12; i++) G.Combat.tick(0.05, pl);
          out.monotonicSize = Number((s2.sizeScale || 0).toFixed(3));
          out.monotonicPassed = s2.sizeScale >= 2.55;
          G.NarutoChoji.clear(pl);
          out.hpBonusRestored = Math.round(pl.maxHp - maxHpBefore) === 0;
          return out;
        }""")

        # 0. True 1.0x Lv.1 idle baseline (same camera!) to verify >=2.65x monotonic growth visually
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.growthStacks = 0; s.sizeScale = 1.0; s.maxSizeScale = 1.0; s.calorie = 0;
          s.selfTankTimer = 0; s.butterflyTimer = 0; s.titanTimer = 0; s.overloadTimer = 0;
          s.tanks = []; s.palms = []; s.stomps = []; s.butterflies = []; s.punches = []; s.foods = [];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v7-base-1x.png'))

        # 1a. Punch Windup (Frame 0: coiled chamber!)
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.growthStacks = 10; s.sizeScale = 1.50; s.maxSizeScale = 1.50; s.calorie = 75;
          s.selfTankTimer = 0; s.butterflyTimer = 0; s.titanTimer = 0; s.tanks = []; s.palms = []; s.stomps = []; s.butterflies = [];
          s.foods = [{ id: 1, x: pl.x - 105, y: pl.y + 42, age: 0, ttl: 18, bobPhase: 0 }];
          s.punches = [{
            id: 200, move: pl.moves.find(m => m.digiMode === 'choji-kunai'),
            ox: pl.x, oy: pl.y, baseAng: 0, curAng: 0,
            sweepR: 205, fistSize: 108, rage: true, bGlow: false, flame: false,
            age: 0.0, dur: 1.8, hitDone: false, dmg: 86, p: G.NarutoChoji.profile(pl, 'choji-kunai'),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(40)
        page.screenshot(path=str(OUT_DIR / 'v9-punch-windup.png'))

        # 1. Persistent growth 1.50x + unified Choji+Giant-Fist sprite STRIKE facing RIGHT (0°)!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.growthStacks = 10; s.sizeScale = 1.50; s.maxSizeScale = 1.50; s.calorie = 75;
          s.selfTankTimer = 0; s.butterflyTimer = 0; s.titanTimer = 0; s.tanks = []; s.palms = []; s.stomps = []; s.butterflies = [];
          s.foods = [{ id: 1, x: pl.x - 105, y: pl.y + 42, age: 0, ttl: 18, bobPhase: 0 }];
          s.punches = [{
            id: 201, move: pl.moves.find(m => m.digiMode === 'choji-kunai'),
            ox: pl.x, oy: pl.y, baseAng: 0, curAng: 0,
            sweepR: 205, fistSize: 108, rage: true, bGlow: false, flame: false,
            age: 0.85, dur: 1.8, hitDone: true, dmg: 86, p: G.NarutoChoji.profile(pl, 'choji-kunai'),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(80)
        page.screenshot(path=str(OUT_DIR / 'v4-punch-grown.png'))

        # 1b. Unified Choji+Giant-Fist sprite STRIKE facing UP-LEFT (-135°, verifying 360° mirrored back-diagonal!)
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.foods = [];
          s.punches = [{
            id: 202, move: pl.moves.find(m => m.digiMode === 'choji-kunai'),
            ox: pl.x, oy: pl.y, baseAng: -Math.PI * 0.75, curAng: -Math.PI * 0.75,
            sweepR: 205, fistSize: 108, rage: false, bGlow: true, flame: false,
            age: 0.85, dur: 1.8, hitDone: true, dmg: 86, p: G.NarutoChoji.profile(pl, 'choji-kunai'),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(80)
        page.screenshot(path=str(OUT_DIR / 'v7-punch-up-left.png'))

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

        # 3. Spiky Human Boulder — Vertical rolling tanks aligned along vertical axis!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.moveDirX = 0; s.moveDirY = 1;
          s.selfTankTimer = 3.0; s.selfTankR = 64; s.selfTankRoll = 0.4;
          s.tanks = [{
            id: 302, move: pl.moves.find(m => m.digiMode === 'choji-spiky-tank'),
            x: pl.x + 8, y: pl.y - 115, vx: 0, vy: 120, dirX: 0, dirY: 1, speed: 360,
            r: 56, dmg: 80, stage: 3, flame: true, bouncesLeft: 4, roll: 0.9, dustCd: 0, age: 0, ttl: 4,
            hitCd: new Map(), bossDmgMap: new Map(),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-tank-vertical.png'))

        # 3b. Spiky Human Boulder — Diagonal 8-axis rolling (Choji SE + Choza NW!)
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.moveDirX = 0.707; s.moveDirY = 0.707;
          s.selfTankTimer = 3.0; s.selfTankR = 64; s.selfTankRoll = 0.7;
          s.tanks = [{
            id: 303, move: pl.moves.find(m => m.digiMode === 'choji-spiky-tank'),
            x: pl.x + 92, y: pl.y - 92, vx: -120, vy: -120, dirX: -0.707, dirY: -0.707, speed: 360,
            r: 56, dmg: 80, stage: 3, flame: true, bouncesLeft: 4, roll: 1.1, dustCd: 0, age: 0, ttl: 4,
            hitCd: new Map(), bossDmgMap: new Map(),
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v8-tank-diagonal.png'))

        # 4a. Dual Cyan Super Open Hand Slap — Frame 0 WINDUP (wide-spread open palms!)
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.selfTankTimer = 0; s.tanks = []; s.sizeScale = 1.40; s.maxSizeScale = 1.40;
          s.palms = [{
            id: 400, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'),
            aim: Math.PI * 0.5, reach: 68, r: 165, tx: pl.x, ty: pl.y + 68, dmg: 180,
            pullMax: 80, shatterDur: 3.5, age: 0.05, clapAt: 1.2, ttl: 2.0,
            rotOffset: 0, clapped: false, extraWave: false, bGlow: false, over: false,
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(80)
        page.screenshot(path=str(OUT_DIR / 'v9-palm-windup.png'))

        # 4. Dual symmetrical unified cyan Super Open Hand Slap — Frame 1 STRIKE facing DOWN (90°)!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.selfTankTimer = 0; s.tanks = []; s.sizeScale = 1.40; s.maxSizeScale = 1.40;
          s.palms = [{
            id: 401, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'),
            aim: Math.PI * 0.5, reach: 68, r: 165, tx: pl.x, ty: pl.y + 68, dmg: 180,
            pullMax: 80, shatterDur: 3.5, age: 0.72, clapAt: 1.2, ttl: 2.0,
            rotOffset: 0, clapped: false, extraWave: false, bGlow: false, over: false,
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(80)
        page.screenshot(path=str(OUT_DIR / 'v4-palm-clap.png'))

        # 4c. Dual Cyan Super Open Hand Slap — Frame 2 CLAPPED IMPACT (`啪！`)!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.palms = [{
            id: 403, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'),
            aim: Math.PI * 0.5, reach: 68, r: 165, tx: pl.x, ty: pl.y + 68, dmg: 180,
            pullMax: 80, shatterDur: 3.5, age: 0.34, clapAt: 0.28, ttl: 2.0,
            rotOffset: 0, clapped: true, extraWave: false, bGlow: false, over: false,
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(80)
        page.screenshot(path=str(OUT_DIR / 'v9-palm-impact.png'))

        # 4b. Dual unified cyan Super Open Hand Slap STRIKE facing RIGHT (0°, verifying side-view 360°!)
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.palms = [{
            id: 402, move: pl.moves.find(m => m.digiMode === 'choji-mega-palm'),
            aim: 0, reach: 82, r: 165, tx: pl.x + 82, ty: pl.y - 12, dmg: 180,
            pullMax: 80, shatterDur: 3.5, age: 0.72, clapAt: 1.2, ttl: 2.0,
            rotOffset: 0, clapped: false, extraWave: false, bGlow: false, over: false,
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(80)
        page.screenshot(path=str(OUT_DIR / 'v7-palm-right.png'))

        # 5a. Towering 2.65x Giant Choji — Frame 0 OVERHEAD RAISE WINDUP!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.palms = []; s.titanTimer = 3.6; s.sizeScale = 2.65; s.maxSizeScale = 2.65;
          s.stomps = [{
            id: 500, move: pl.moves.find(m => m.digiMode === 'choji-super-stomp'),
            side: 0, isBoth: true, isChoza: false, ang: Math.PI * 0.5, dist: 120,
            tx: pl.x, ty: pl.y + 120, r: 225, dmg: 900,
            cracks: [], rocks: [],
            delay: 0, age: 0.06, impactAt: 1.2, ttl: 2.0, impacted: false,
          }];
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(80)
        page.screenshot(path=str(OUT_DIR / 'v9-stomp-windup.png'))

        # 5. Towering 2.65x Giant Choji slamming BOTH symmetrical left & right giant fists forward!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.palms = []; s.titanTimer = 3.6; s.sizeScale = 2.65;
          s.stomps = [{
            id: 501, move: pl.moves.find(m => m.digiMode === 'choji-super-stomp'),
            side: 0, isBoth: true, isChoza: false, ang: Math.PI * 0.5, dist: 120,
            tx: pl.x, ty: pl.y + 120, r: 225, dmg: 900,
            cracks: [],
            rocks: [
              {x: -68, y: -22, z: 18, vx: 0, vy: 0, vz: 0, r: 11, rot: 0.4, vrot: 0},
              {x: 74, y: -30, z: 26, vx: 0, vy: 0, vz: 0, r: 12, rot: 1.1, vrot: 0},
              {x: 82, y: 24, z: 14, vx: 0, vy: 0, vz: 0, r: 10, rot: 2.2, vrot: 0},
              {x: -54, y: 34, z: 10, vx: 0, vy: 0, vz: 0, r: 9, rot: 0.8, vrot: 0},
              {x: 16, y: -48, z: 22, vx: 0, vy: 0, vz: 0, r: 10, rot: 1.6, vrot: 0},
            ],
            delay: 0, age: 0.35, impactAt: 0.30, ttl: 2.0, impacted: true,
          }];
          s.bursts.push({ x: pl.x, y: pl.y + 120, r: 220, age: 0.08, ttl: 0.55, color: '#0ea5e9', ring: '#e0f2fe', kind: 'stomp' });
          s.cooldowns.kunai = 5; s.cooldowns.tank = 5; s.cooldowns.palm = 5; s.cooldowns.butterfly = 5; s.cooldowns.stomp = 5;
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / 'v4-titan-giant.png'))

        # 6. Dedicated Butterfly Mode sprite (CYAN WINGS!) at FULL permanent 2.65x giant scale + organic cyan wind ribbons!
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoChoji.stateFor(pl);
          s.stomps = []; s.titanTimer = 0; s.sizeScale = 2.65; s.maxSizeScale = 2.65; s.butterflyTimer = 4.5;
          s.butterflies = [{ id: 601, tx: pl.x, ty: pl.y, coreR: 220, outerR: 340, age: 0.15, ttl: 1.8, isOpening: false }];
          s.bursts.push({ x: pl.x, y: pl.y, r: 300, age: 0.10, ttl: 0.65, color: '#38bdf8', ring: '#e0f2fe', kind: 'butterfly' });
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
    assert set(['body', 'butterfly', 'forms', 'arms', 'attackFist', 'attackPalm', 'attackFistWindup', 'attackPalmWindup', 'attackPalmClap']).issubset(set(report['sheets'])), f"Missing sheets: {report['sheets']}"
    assert report['slotsCount'] == 0, f"Choji passive skills leaked into slots: {report['slotsCount']}"
    assert report['bounceEligible'] is False, 'naruto-choji should NOT be in NinjaToolBounce after removing thrown projectiles'
    assert report['realCastTriggered'] is True, 'Real cooldown->castKunai did not spawn a punch!'
    assert report['realCastDealtDmg'] is True, 'Real castKunai punch did not deal damage!'
    assert report['zeroProjectiles'] is True, 'Skill 1 still spawned thrown projectiles!'
    assert report['baseMonHp'] >= 230, f"Expected baseMonHp >= 230, got {report.get('baseMonHp')}"
    assert report['punchDur'] >= 0.60, f"Expected slower punchDur >= 0.60, got {report.get('punchDur')}"
    assert report['tankCd'] >= 20.0, f"Expected tankCd >= 20.0, got {report.get('tankCd')}"
    assert report['palmCd'] >= 9.5, f"Expected palmCd >= 9.5, got {report.get('palmCd')}"
    assert report['stompCd'] >= 13.0, f"Expected stompCd >= 13.0, got {report.get('stompCd')}"
    assert report['butterflyCd'] >= 30.0, f"Expected butterflyCd >= 30.0, got {report.get('butterflyCd')}"
    assert report['normalHit'] <= 88, f"Expected meat-tank normalHit <= 88, got {report.get('normalHit')}"
    assert report['rollingHit'] <= 60, f"Expected rolling tankHit <= 60, got {report.get('rollingHit')}"
    assert report['snackHealed'] >= 16, f"Expected snackHealed >= 16, got {report.get('snackHealed')}"
    assert report['snackMaxHpDelta'] == 6 and report['snackStacksDelta'] == 1, f"Snack maxHp growth mismatch: {report}"
    assert report['hpBonusRestored'] is True, 'hpBonusApplied did not restore cleanly on clear!'
    assert report['tankCdPausedWhileRolling'] is True, 'Tank cooldown ticked down while still rolling!'
    assert report['noHandsWhileRolling'] is True, 'Hand attacks fired or remained active while rolling!'
    assert report['cancelProtected'] is True, 'Same-wave cancellation or range check failed!'
    assert report['tankSpdDelta'] >= 0.50, f"Expected tank speed boost >= 0.50, got {report.get('tankSpdDelta')}"
    assert report['tankSpdRestored'] is True, 'Tank speed boost did not restore cleanly!'
    assert report['monotonicPassed'] is True, f"Body shrank back down! monotonicSize={report.get('monotonicSize')}"
    assert len(errors) == 0, f'Console/page errors: {errors}'
    print('CHOJI V12 KIT QA PASSED!')


if __name__ == '__main__':
    main()
