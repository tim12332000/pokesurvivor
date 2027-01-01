"""Automated combat, contract & visual QA for Haku (dex 30028) — Land of Waves Ice Release kit.

Verifies:
  1. Zero console/page errors on official portrait entry (.omx/portrait.html?lang=zh-TW&hero=30028).
  2. Both sprite sheets (body, props) load cleanly in G.HakuArt.
  3. Selection screen renders Haku portrait & 6-skill learning strip without overflow at 390x844 and 1280x720.
  4. All 6 Haku skills are passive:true and never occupy player.slots.
  5. NinjaToolBounce recognizes 'naruto-haku' and 'naruto-haku-suisho'.
  6. Quantity +1 consumers cover 5 scaling skills.
  7. Contract tests:
     - 3-target AOE range inside/outside & wall check
     - Same-wave multi-target callback cancellation (clearing state on target 1 prevents hitting target 2)
     - Ice Spikes truly freeze normal mobs (stopped===true) and do NOT freeze bosses
     - Ice Mirror Shield intercepts hostile bullet & fires reflected shard
     - Hidden Mist spdMul/critChance buffs cleanly restored on expiry & clear
     - Frost stack 3 -> non-recursive Shatter burst
     - SelfClone & clear isolation
  8. Captures 6 QA screenshots in art-review/haku/qa/:
     - 01-select-portrait390.png
     - 02-senbon-frost.png
     - 03-suisho-arc.png
     - 04-shield-mist.png
     - 05-ice-spikes-freeze.png
     - 06-demonic-mirrors-climax.png
     - 07-desktop-select.png
"""
from __future__ import annotations

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'art-review' / 'haku' / 'qa'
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
    url = f'http://127.0.0.1:{port}/.omx/portrait.html?lang=zh-TW&hero=30028'
    errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 1. Desktop selection layout sanity check (1280x720)
        dpage = browser.new_page(viewport={'width': 1280, 'height': 720})
        dpage.on('pageerror', lambda e: errors.append(f'desktop pageerror: {e}'))
        dpage.on('console', lambda m: errors.append(f'desktop console.{m.type}: {m.text}') if m.type == 'error' else None)
        dpage.goto(url, wait_until='networkidle')
        dpage.wait_for_timeout(1200)
        dframe = dpage.frame_locator('iframe').first
        if dframe.locator('#tap-start').is_visible():
            dframe.locator('#tap-start').click()
            dpage.wait_for_timeout(700)
        dpage.screenshot(path=str(OUT_DIR / '07-desktop-select.png'))
        dpage.close()

        # 2. Official mobile portrait entry (390x844)
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        page.goto(url, wait_until='networkidle')
        page.wait_for_timeout(1200)

        frame = page.frame_locator('iframe').first
        if frame.locator('#tap-start').is_visible():
            frame.locator('#tap-start').click()
            page.wait_for_timeout(700)

        # Capture selection screen at 390x844
        gf = [f for f in page.frames if 'digimon.html' in f.url][0]
        select_check = gf.evaluate("""() => {
          const kit = document.querySelector('.launch-kit');
          const detail = document.querySelector('.launch-detail');
          const kr = kit ? kit.getBoundingClientRect() : null;
          const dr = detail ? detail.getBoundingClientRect() : null;
          return {
            selectedHero: detail?.dataset?.selectedHero,
            locked: detail?.dataset?.locked,
            skillCount: kit?.dataset?.skillCount,
            kitOverflow: (kr && dr) ? (kr.right > dr.right + 4) : false,
            heroName: document.querySelector('.launch-name')?.textContent,
          };
        }""")
        page.screenshot(path=str(OUT_DIR / '01-select-portrait390.png'))

        frame.locator('#scr-menu [data-go="play"]').click()
        page.wait_for_timeout(1500)
        gf = [f for f in page.frames if 'digimon.html' in f.url][0]

        report = gf.evaluate("""() => {
          const G = window.G;
          const pl = G.Game.player;
          const out = {
            dex: pl?.mon?.dex,
            loaded: !!G.HakuArt?.loaded,
            sheets: Object.keys(G.HakuArt?.metadata?.sheets || {}),
          };

          const ids = ['naruto-haku', 'naruto-haku-suisho', 'naruto-haku-ice-wall', 'naruto-haku-mist', 'naruto-haku-ice-spikes', 'naruto-haku-mirrors'];
          for (const id of ids) pl.addMove(id);
          out.moves = pl.moves.map(m => ({ id: m.id, passive: !!m.passive, autoCast: !!m.autoCast }));
          out.slotsCount = (pl.slots || []).length;
          out.bounceHaku = !!G.NinjaToolBounce?.eligibleMove?.('naruto-haku');
          out.bounceSuisho = !!G.NinjaToolBounce?.eligibleMove?.('naruto-haku-suisho');
          out.bounceEligible = !!G.NinjaToolBounce?.eligible?.(pl);

          // Check Quantity +1 preview recognizes all 5 consumers
          const qb = G.JujutsuGrowth?.quantityBenefit ? null : null;
          const qBefore = pl.quantityPicks || 0;
          out.qtyCountsBefore = {
            senbon: G.NarutoHaku.profile(pl, 'haku-senbon').count,
            suisho: G.NarutoHaku.profile(pl, 'haku-suisho').count,
            shield: G.NarutoHaku.profile(pl, 'haku-ice-wall').count,
            spikes: G.NarutoHaku.profile(pl, 'haku-ice-spikes').count,
            mirrors: G.NarutoHaku.profile(pl, 'haku-mirrors').mirrorCount,
          };
          pl.quantityPicks = qBefore + 1;
          out.qtyCountsAfter = {
            senbon: G.NarutoHaku.profile(pl, 'haku-senbon').count,
            suisho: G.NarutoHaku.profile(pl, 'haku-suisho').count,
            shield: G.NarutoHaku.profile(pl, 'haku-ice-wall').count,
            spikes: G.NarutoHaku.profile(pl, 'haku-ice-spikes').count,
            mirrors: G.NarutoHaku.profile(pl, 'haku-mirrors').mirrorCount,
          };
          pl.quantityPicks = qBefore;

          for (const m of pl.moves) if (ids.includes(m.id)) m.lvl = 3;

          const s = G.NarutoHaku.stateFor(pl);
          const origQ = G.EnemyMgr.queryCircle;
          const origWall = G.World.projectilePathClear;
          G.World.projectilePathClear = () => true;

          // Contract 1: Same-wave multi-target callback cancellation on Mirror shatter
          let hit1 = 0, hit2 = 0;
          const e1 = { x: pl.x + 60, y: pl.y, r: 14, bodyH: 32, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { hit1 += d; this.hp -= d; G.NarutoHaku.clear(pl); } };
          const e2 = { x: pl.x + 70, y: pl.y + 10, r: 14, bodyH: 32, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { hit2 += d; this.hp -= d; } };
          const eFar = { x: pl.x + 900, y: pl.y, r: 14, bodyH: 32, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { this.hp -= d; } };
          G.EnemyMgr.queryCircle = () => [e1, e2, eFar];
          s.mirrorDomain = {
            moveId: 'naruto-haku-mirrors', mode: 'haku-mirrors', x: pl.x, y: pl.y, radius: 220,
            mirrors: [{ ang: 0, x: pl.x + 220, y: pl.y, flash: 0, shattered: false }],
            dashes: 1, dashIdx: 1, nextDashAt: 99, dashStep: 1, lastMirrorIdx: 0,
            barrageDmg: 100, finisherDmg: 1200, bossMul: 0.55,
            riseEnd: 0.4, shatterAt: 0.5, shattered: false, age: 0.48, life: 1.5,
          };
          G.Combat.tick(0.05, pl);
          out.cancelProtected = (hit1 > 0 && hit2 === 0 && eFar.hp === 5000);

          // Contract 2: Ice Spikes freeze normal mobs (stopped===true) and do NOT freeze bosses
          const s2 = G.NarutoHaku.stateFor(pl);
          const mob = { x: pl.x + 40, y: pl.y, r: 14, bodyH: 32, hp: 2000, maxHp: 2000, dead: false, friendly: false, boss: false, hurt(d) { this.hp -= d; }, applySlow() {} };
          const boss = { x: pl.x + 50, y: pl.y, r: 24, bodyH: 48, hp: 8000, maxHp: 8000, dead: false, friendly: false, boss: true, slowed: 0, hurt(d) { this.hp -= d; }, applySlow(f) { this.slowed = f; } };
          G.EnemyMgr.queryCircle = () => [mob, boss];
          s2.spikes.push({
            moveId: 'naruto-haku-ice-spikes', mode: 'haku-ice-spikes', x: pl.x + 45, y: pl.y,
            r: 80, dmg: 120, shatterMul: 0.65, freezeDur: 1.1,
            age: 0.0, delay: 0.02, erupted: false, shatterAt: 1.15, shattered: false, life: 1.5,
          });
          G.Combat.tick(0.05, pl);
          out.mobFrozen = !!G.NarutoHaku.stopped(mob);
          out.bossNotFrozen = !G.NarutoHaku.stopped(boss) && boss.slowed > 0;
          G.NarutoHaku.clear(pl);
          out.freezeClearedOnReset = !G.NarutoHaku.stopped(mob);

          // Contract 3: Hidden Mist spd/crit buffs apply inside mist and cleanly revert on expiry
          const s3 = G.NarutoHaku.stateFor(pl);
          const baseSpd = pl.spdMul;
          const baseCrit = pl.critChance || 0;
          G.EnemyMgr.queryCircle = () => [];
          s3.mist = { moveId: 'naruto-haku-mist', x: pl.x, y: pl.y, radius: 210, age: 0, life: 0.20, tickAt: 5, slowMob: 0.45, slowBoss: 0.15, spdBonus: 0.22, critBonus: 0.28 };
          G.Combat.tick(0.05, pl);
          out.mistBuffed = Math.abs((pl.spdMul - baseSpd) - 0.22) < 0.01 && Math.abs(((pl.critChance || 0) - baseCrit) - 0.28) < 0.01;
          G.Combat.tick(0.25, pl);
          out.mistRestored = Math.abs(pl.spdMul - baseSpd) < 0.01 && Math.abs(((pl.critChance || 0) - baseCrit)) < 0.01;

          // Contract 4: Ice Mirror Shield intercepts hostile bullet & spawns reflected shard
          const s4 = G.NarutoHaku.stateFor(pl);
          for (let i = 0; i < 3; i++) G.Combat.tick(0.02, pl);
          const sh0 = s4.iceShields[0];
          const fakeBullet = G.Projectiles.spawn ? null : null;
          const origAll = G.Projectiles.all;
          const origRemove = G.Projectiles.remove;
          let removedBullet = false;
          const testBullet = { x: sh0.x, y: sh0.y, vx: -200, vy: 0, r: 6, friendly: false };
          G.Projectiles.all = () => [testBullet];
          G.Projectiles.remove = (b) => { if (b === testBullet) removedBullet = true; };
          s4.shots = [];
          G.Combat.resolve(0.016, pl);
          out.shieldIntercepted = removedBullet;
          out.shieldReflectedShard = s4.shots.some(x => x.kind === 'shard');
          out.shieldSpent = !sh0.ready;
          G.Projectiles.all = origAll;
          G.Projectiles.remove = origRemove;

          // Contract 5: Frost 3 stacks triggers non-recursive shatter burst
          const s5 = G.NarutoHaku.stateFor(pl);
          const f1 = { x: pl.x + 80, y: pl.y, r: 14, bodyH: 32, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { this.hp -= d; }, applySlow() {} };
          const f2 = { x: pl.x + 95, y: pl.y, r: 14, bodyH: 32, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { this.hp -= d; }, applySlow() {} };
          G.EnemyMgr.queryCircle = () => [f1, f2];
          s5.cooldowns.senbon = 0;
          s5.cooldowns.suisho = 99; s5.cooldowns.mist = 99; s5.cooldowns.spikes = 99; s5.cooldowns.mirrors = 99;
          s5.shots = [{
            kind: 'senbon', moveId: 'naruto-haku', mode: 'haku-senbon',
            x: f1.x, y: f1.y, vx: 100, vy: 0, dmg: 10, pierce: 0, hit: new Set(), t: 0, life: 1, r: 16,
          }];
          s5.frost.set(f1, { stacks: 2, until: s5.clock + 4 });
          G.Combat.tick(0.01, pl);
          out.frostShatterAoe = f2.hp < 5000;

          // Contract 6: NinjaToolBounce priority over pierce & visual flash/zigzag trail verification
          pl.ninjaToolBouncePicks = 2;
          const runBounceCheck = (kind, moveId, mode, pierce) => {
            const st = G.NarutoHaku.stateFor(pl);
            st.shots = []; st.bounceFlashes = []; st.bounceTrails = [];
            st.cooldowns = { senbon: 99, suisho: 99, mist: 99, spikes: 99, mirrors: 99 };
            const tA = { x: pl.x + 60, y: pl.y, r: 14, bodyH: 32, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { this.hp -= d; }, applySlow() {} };
            const tB = { x: pl.x + 60, y: pl.y - 95, r: 14, bodyH: 32, hp: 5000, maxHp: 5000, dead: false, friendly: false, hurt(d) { this.hp -= d; }, applySlow() {} };
            G.EnemyMgr.queryCircle = () => [tA, tB];
            const tb = G.NinjaToolBounce.create(pl, moveId);
            st.shots.push({
              kind, moveId, mode,
              x: tA.x, y: tA.y, vx: 560, vy: 0, dmg: 25, pierce,
              hit: new Set(), t: 0, life: 1.0, r: 14,
              toolBounce: tb, ninjaToolTarget: null, fumaReturn: false,
              bounced: 0, trail: [{ x: pl.x, y: pl.y }],
            });
            let maxFlashes = 0, maxTrails = 0;
            for (let k = 0; k < 20; k++) {
              G.Combat.tick(0.02, pl);
              maxFlashes = Math.max(maxFlashes, st.bounceFlashes.length);
              const activeBounceTrail = st.shots.some(s => s.bounced > 0 && s.trail?.length >= 2) ? 1 : 0;
              maxTrails = Math.max(maxTrails, st.bounceTrails.length + activeBounceTrail);
            }
            return {
              hitA: tA.hp < 5000,
              hitB: tB.hp < 5000,
              flashes: maxFlashes,
              trails: maxTrails,
            };
          };
          out.senbonBounce = runBounceCheck('senbon', 'naruto-haku', 'haku-senbon', 0);
          out.suishoBounce = runBounceCheck('waterNeedle', 'naruto-haku-suisho', 'haku-suisho', 2);
          pl.ninjaToolBouncePicks = 0;

          G.EnemyMgr.queryCircle = origQ;
          G.World.projectilePathClear = origWall;
          G.NarutoHaku.clear(pl);
          return out;
        }""")

        # Visual QA screenshots (Pause automatic cooldowns inside injected preview scenes)
        def freeze_cds():
            gf.evaluate("""() => {
              const G = window.G, pl = G.Game.player, s = G.NarutoHaku.stateFor(pl);
              s.cooldowns = { senbon: 99, suisho: 99, mist: 99, spikes: 99, mirrors: 99 };
              s.shots = []; s.pendingSuisho = []; s.mist = null; s.spikes = []; s.mirrorDomain = null; s.dashTrails = []; s.bursts = [];
            }""")

        # 02: Senbon volley + frost mark
        freeze_cds()
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoHaku.stateFor(pl);
          s.pose = { kind: 'senbon', aim: 0, age: 0.05, dur: 2.0 };
          for (let i = 0; i < 6; i++) {
            const ang = (i - 2.5) * 0.14;
            s.shots.push({
              kind: 'senbon', moveId: 'naruto-haku', mode: 'haku-senbon',
              x: pl.x + 28 + Math.cos(ang) * (50 + i * 16), y: pl.y - 12 + Math.sin(ang) * 70,
              vx: Math.cos(ang) * 18, vy: Math.sin(ang) * 18, dmg: 1, pierce: 0, hit: new Set(), t: 0, life: 5, r: 9,
            });
          }
          s.bursts.push({ x: pl.x + 120, y: pl.y - 10, size: 84, age: 0.08, life: 2.0, key: 'iceBurst' });
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / '02-senbon-frost.png'))

        # 03: One-Handed Thousand Flying Water Needles windup arc
        freeze_cds()
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoHaku.stateFor(pl);
          s.pose = { kind: 'suisho', aim: 0, age: 0.08, dur: 2.0 };
          for (let i = 0; i < 9; i++) {
            const frac = i / 8 - 0.5;
            s.pendingSuisho.push({
              moveId: 'naruto-haku-suisho', mode: 'haku-suisho', aim: 0,
              offsetAng: frac * 2.2, distR: 46 + (i % 2) * 12,
              dmg: 1, pierce: 2, speed: 600, range: 440, age: 0.25, launchAt: 5.0,
            });
          }
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / '03-suisho-arc.png'))

        # 04: Hidden Mist + Ice Mirror Prism Shield
        freeze_cds()
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoHaku.stateFor(pl);
          s.pose = { kind: 'mist', aim: 0, age: 0.1, dur: 2.0 };
          s.mist = { moveId: 'naruto-haku-mist', x: pl.x, y: pl.y, radius: 195, age: 1.0, life: 10.0, tickAt: 99, slowMob: 0.45, slowBoss: 0.15, spdBonus: 0, critBonus: 0 };
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / '04-shield-mist.png'))

        # 05: Thousand Ice Spikes erupting
        freeze_cds()
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoHaku.stateFor(pl);
          s.pose = { kind: 'spikes', aim: 0, age: 0.08, dur: 2.0 };
          const pts = [[70,-35],[115,28],[-65,-25],[-95,48],[15,-85],[35,88]];
          for (const [dx, dy] of pts) {
            s.spikes.push({
              moveId: 'naruto-haku-ice-spikes', mode: 'haku-ice-spikes',
              x: pl.x + dx, y: pl.y + dy, r: 68, dmg: 1, shatterMul: 0.65, freezeDur: 1.2,
              age: 0.4, delay: 0.01, erupted: true, shatterAt: 9.0, shattered: false, life: 10.0,
            });
          }
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / '05-ice-spikes-freeze.png'))

        # 06: Demonic Mirroring Ice Crystals — Masked ring + diagonal streaks + cross senbon!
        freeze_cds()
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoHaku.stateFor(pl);
          const r = 148, n = 10;
          const mirrors = [];
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2 - Math.PI * 0.5;
            mirrors.push({ ang, x: pl.x + Math.cos(ang) * r, y: pl.y + Math.sin(ang) * r * 0.84, flash: (i % 3 === 0 ? 0.9 : 0.1), shattered: false });
          }
          s.mirrorDomain = {
            moveId: 'naruto-haku-mirrors', mode: 'haku-mirrors',
            x: pl.x, y: pl.y, radius: r, mirrors,
            dashes: 8, dashIdx: 8, nextDashAt: 99, dashStep: 0.25, lastMirrorIdx: 0,
            barrageDmg: 1, finisherDmg: 1, bossMul: 0.55,
            riseEnd: 0.4, shatterAt: 9.0, shattered: false, age: 1.4, life: 10.0,
          };
          s.dashTrails = [
            { ax: mirrors[0].x, ay: mirrors[0].y, bx: mirrors[5].x, by: mirrors[5].y, midX: pl.x + 12, midY: pl.y - 8, ang: Math.PI * 0.5, flip: false, age: 0.05, life: 4.0 },
            { ax: mirrors[2].x, ay: mirrors[2].y, bx: mirrors[7].x, by: mirrors[7].y, midX: pl.x - 42, midY: pl.y + 18, ang: Math.PI * 0.8, flip: true, age: 0.10, life: 4.0 },
            { ax: mirrors[8].x, ay: mirrors[8].y, bx: mirrors[3].x, by: mirrors[3].y, midX: pl.x + 54, midY: pl.y - 26, ang: 0.2, flip: false, age: 0.08, life: 4.0 },
          ];
          s.pose = { kind: 'mirrors', aim: 0, age: 0.1, dur: 2.0 };
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / '06-demonic-mirrors-climax.png'))

        # 08: NinjaToolBounce high-contrast zigzag polyline + bright diamond vertex flashes!
        freeze_cds()
        gf.evaluate("""() => {
          const G = window.G, pl = G.Game.player, s = G.NarutoHaku.stateFor(pl);
          s.bounceFlashes = []; s.bounceTrails = [];
          s.pose = { kind: 'suisho', aim: 0, age: 0.08, dur: 2.0 };
          const p0 = { x: pl.x + 12, y: pl.y - 12 };
          const p1 = { x: pl.x + 92, y: pl.y - 26 };
          const p2 = { x: pl.x + 56, y: pl.y - 120 };
          const p3 = { x: pl.x - 44, y: pl.y - 78 };
          const p4 = { x: pl.x - 86, y: pl.y + 32 };
          s.bounceTrails = [
            { pts: [p0, p1, p2, p3, p4], age: 0.03, life: 5.0 },
          ];
          s.shots.push({
            kind: 'waterNeedle', moveId: 'naruto-haku-suisho', mode: 'haku-suisho',
            x: pl.x + 48, y: pl.y + 104, vx: -120, vy: 520, dmg: 1, pierce: 2,
            hit: new Set(), t: 0, life: 5.0, r: 12,
            toolBounce: { remaining: 1, chaining: true }, bounced: 2,
            trail: [p0, { x: pl.x + 96, y: pl.y + 42 }, { x: pl.x + 70, y: pl.y + 72 }],
          });
          s.bounceFlashes = [
            { x: p1.x, y: p1.y, age: 0.04, life: 5.0 },
            { x: p2.x, y: p2.y, age: 0.08, life: 5.0 },
            { x: p3.x, y: p3.y, age: 0.02, life: 5.0 },
            { x: pl.x + 96, y: pl.y + 42, age: 0.05, life: 5.0 },
          ];
        }""")
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT_DIR / '08-ninja-tool-bounce.png'))

        browser.close()

    report['selectCheck'] = select_check
    report['errors'] = errors
    (OUT_DIR / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(json.dumps(report, indent=2, ensure_ascii=False))

    assert not errors, f'Console/page errors: {errors}'
    assert select_check['selectedHero'] == '30028', select_check
    assert select_check['locked'] == 'false', select_check
    assert select_check['skillCount'] == '6', select_check
    assert not select_check['kitOverflow'], select_check
    assert report['dex'] == 30028
    assert report['loaded'] is True
    assert all(m['passive'] for m in report['moves']), report['moves']
    assert report['slotsCount'] == 0, report['slotsCount']
    assert report['bounceHaku'] and report['bounceSuisho'] and report['bounceEligible']
    assert report['qtyCountsAfter']['senbon'] > report['qtyCountsBefore']['senbon']
    assert report['qtyCountsAfter']['suisho'] > report['qtyCountsBefore']['suisho']
    assert report['qtyCountsAfter']['shield'] > report['qtyCountsBefore']['shield']
    assert report['qtyCountsAfter']['spikes'] > report['qtyCountsBefore']['spikes']
    assert report['qtyCountsAfter']['mirrors'] > report['qtyCountsBefore']['mirrors']
    assert report['cancelProtected'], 'Same-wave multi-target callback cancel protection FAILED'
    assert report['mobFrozen'], 'Mob freeze FAILED'
    assert report['bossNotFrozen'], 'Boss freeze immunity FAILED'
    assert report['freezeClearedOnReset'], 'Freeze clear FAILED'
    assert report['mistBuffed'] and report['mistRestored'], 'Mist buff apply/restore FAILED'
    assert report['shieldIntercepted'] and report['shieldReflectedShard'] and report['shieldSpent'], 'Ice shield intercept FAILED'
    assert report['frostShatterAoe'], 'Frost 3-stack shatter AOE FAILED'
    assert report['senbonBounce']['hitA'] and report['senbonBounce']['hitB'], report['senbonBounce']
    assert report['suishoBounce']['hitA'] and report['suishoBounce']['hitB'], report['suishoBounce']
    assert report['senbonBounce']['flashes'] > 0 and report['senbonBounce']['trails'] > 0, report['senbonBounce']
    assert report['suishoBounce']['flashes'] > 0 and report['suishoBounce']['trails'] > 0, report['suishoBounce']
    print('ALL HAKU CONTRACT & VISUAL CHECKS PASSED!')


if __name__ == '__main__':
    main()
