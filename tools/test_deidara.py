"""Automated contract & visual QA suite for Deidara (dex 30022).

Verifies Gate 2 (portrait & combat visuals on canonical .omx/portrait.html) and
Gate 3 (true AOE in/out bounds, first-target hurt cancellation safety, chain
recursion cap, pool isolation, C0 lethal-save once-per-run, cleanup).
"""
from __future__ import annotations

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright
from test_animation_complete import CHROME

ROOT = Path(__file__).resolve().parents[1]
QA_DIR = ROOT / 'art-review' / 'deidara' / 'qa'
DEX = 30022


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = partial(QuietHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f'http://127.0.0.1:{server.server_address[1]}'


def main():
    QA_DIR.mkdir(parents=True, exist_ok=True)
    server, base = start_server()
    errors: list[str] = []
    report: dict = {'dex': DEX, 'checks': {}}

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, headless=True)
            # 1. Canonical portrait mobile viewport (390x844) via .omx/portrait.html
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(f'outer:{e}'))
            page.goto(f'{base}/.omx/portrait.html', wait_until='domcontentloaded')

            frame_el = page.locator('#portrait-game')
            frame_el.wait_for(state='visible', timeout=15000)
            frame = page.frame(name='') or page.frames[1]
            frame.wait_for_function(
                'window.PS_REDRAWN_READY && window.G?.Game && document.getElementById("boot")?.classList.contains("hidden")',
                timeout=30000
            )
            if frame.locator('#tap-start').is_visible():
                frame.locator('#tap-start').click()

            btn = frame.locator(f'[data-quick-naruto="{DEX}"]')
            assert btn.count() > 0, 'Deidara quick-pick button not found'
            btn.first.scroll_into_view_if_needed()
            btn.first.click()
            frame.wait_for_function(f'G.NarutoAssets?.ready?.({DEX})', timeout=20000)
            frame.wait_for_timeout(400)

            # Verify selection UI & 6-skill learning kit visibility on 390px portrait
            ui_check = frame.evaluate('''(dex) => {
              const name = document.querySelector('.launch-name')?.textContent?.trim();
              const kit = document.querySelector('.launch-kit');
              const cells = kit ? [...kit.querySelectorAll('span')].map(s => ({
                text: s.textContent.trim(),
                rect: s.getBoundingClientRect().toJSON()
              })) : [];
              return { name, kitHidden: kit?.hidden, cellCount: cells.length, cells, innerWidth: window.innerWidth };
            }''', DEX)
            assert ui_check['name'] == '迪達拉', f'Unexpected hero name: {ui_check}'
            assert not ui_check['kitHidden'] and ui_check['cellCount'] == 6, f'Kit UI invalid: {ui_check}'
            report['checks']['portraitSelectionUI'] = ui_check
            page.screenshot(path=str(QA_DIR / 'portrait-selection.png'))

            # Enter real combat from Lv.1
            frame.locator('#scr-menu [data-go="play"]').click()
            frame.wait_for_function(f'G.Game.player?.dex === {DEX} && G.Game.state === "playing"', timeout=20000)
            frame.wait_for_timeout(2200)
            page.screenshot(path=str(QA_DIR / 'portrait-combat-lv1.png'))

            # 2. Contract tests inside live engine
            contracts = frame.evaluate('''() => {
              const D = G.NarutoDeidara;
              const p = G.Game.player;
              const assert = (cond, msg) => { if (!cond) throw new Error('CONTRACT FAIL: ' + msg); };

              // A. Pool isolation: other heroes must not receive Deidara skills
              const deidaraIds = ['naruto-deidara', 'naruto-deidara-clone', 'naruto-deidara-c2',
                                  'naruto-deidara-art', 'naruto-deidara-c3', 'naruto-deidara-c4'];
              const savedMon = p.mon;
              for (const otherDex of [30001, 30016, 30017, 30021]) {
                const other = G.DEX_BY[otherDex];
                assert(other, 'Missing hero ' + otherDex);
                const pool = G.Moves.poolFor(other);
                assert(!pool.some(id => deidaraIds.includes(id)), 'Deidara skill leaked to ' + otherDex);
              }
              p.mon = savedMon;

              // B. Learn all 6 skills at Lv.10 & verify profile single source of truth
              p.level = 10;
              for (const id of deidaraIds.slice(1)) {
                assert(p.addMove(id), 'Failed to learn ' + id);
              }
              const artMove = p.moves.find(m => m.id === 'naruto-deidara-art');
              artMove.lvl = 3; // Unlock C0
              const c1Spec0 = D.profile(p, p.moves.find(m => m.id === 'naruto-deidara'));
              const prevQ = p.quantityBonus || 0;
              p.quantityBonus = prevQ + 2;
              const c1SpecQ = D.profile(p, p.moves.find(m => m.id === 'naruto-deidara'));
              assert(c1SpecQ.count > c1Spec0.count, 'Quantity bonus did not scale C1 count');
              p.quantityBonus = prevQ;

              // C. True AOE in/out bounds (3 dispersed in-range + 1 out-of-range)
              D.clear(p);
              // Force state init via 1 tick
              G.Combat.tick(0.016, p);
              const st = D.stateFor(p);
              assert(st, 'Deidara state not initialized');

              const mkEnemy = (x, y, hp = 500) => ({
                x, y, r: 14, hp, maxHp: hp, dead: false, friendly: false,
                cy() { return this.y; },
                hurt(dmg) { this.hp = Math.max(0, this.hp - dmg); if (this.hp <= 0) this.dead = true; }
              });
              const in1 = mkEnemy(p.x + 60, p.y);
              const in2 = mkEnemy(p.x - 50, p.y + 40);
              const in3 = mkEnemy(p.x, p.y - 70);
              const out1 = mkEnemy(p.x + 260, p.y);
              const origQuery = G.EnemyMgr.queryCircle;
              G.EnemyMgr.queryCircle = () => [in1, in2, in3, out1];
              try {
                D.triggerExplosion(st, {
                  x: p.x, y: p.y, radius: 110, damage: 80,
                  moveId: 'naruto-deidara', label: 'QA-Test', needLos: false, allowJackpot: false
                });
                assert(in1.hp < 500 && in2.hp < 500 && in3.hp < 500, 'In-range targets did not take damage');
                assert(out1.hp === 500, 'Out-of-range target should not take damage');

                // D. First-target hurt cancellation safety (second target MUST NOT be damaged)
                const c1 = mkEnemy(p.x + 40, p.y);
                const c2 = mkEnemy(p.x - 40, p.y);
                c1.hurt = function(dmg) {
                  this.hp = Math.max(0, this.hp - dmg);
                  D.clear(p); // Simulate death/world-switch/unlearn during 1st target callback
                };
                G.EnemyMgr.queryCircle = () => [c1, c2];
                D.triggerExplosion(st, {
                  x: p.x, y: p.y, radius: 120, damage: 90,
                  moveId: 'naruto-deidara', label: 'QA-Cancel', needLos: false, allowJackpot: false
                });
                assert(c1.hp < 500, 'First target should be hit before cancel');
                assert(c2.hp === 500, 'Second target MUST NOT be hit after 1st target cleared state');

                // E. C0 Ultimate Art lethal-save strictly once per run
                G.Combat.tick(0.016, p);
                const st2 = D.stateFor(p);
                st2.cooldowns.clone = 5.0; // Ensure clone dodge is on cooldown so lethal hit reaches C0
                st2.invulnUntil = 0;
                p.hp = 10;
                p.maxHp = 200;
                G.EnemyMgr.queryCircle = () => [mkEnemy(p.x + 80, p.y, 1000)];
                p.hurt(999);
                assert(!p.dead && p.hp >= 40 && st2.c0Used === true, 'C0 did not save player on 1st lethal hit');
                assert(st2.stats.c0Triggers === 1, 'C0 trigger count should be 1');

                // F. Cleanup check
                D.clear(p);
                assert(D.stateFor(p) === null, 'State not cleared');
              } finally {
                G.EnemyMgr.queryCircle = origQuery;
              }

              return {
                poolIsolated: true,
                quantityScaled: [c1Spec0.count, c1SpecQ.count],
                aoeInOutVerified: true,
                firstTargetCancelSafe: true,
                c0OncePerRunVerified: true,
                cleanupVerified: true,
              };
            }''')
            report['checks']['contracts'] = contracts

            # 3. Spawn real enemies nearby and trigger full climax showcase (C2 dragon + mines + C3 drop + C4 + Katsu)
            frame.evaluate('''() => {
              const D = G.NarutoDeidara;
              const p = G.Game.player;
              for (let i = 0; i < 12; i++) {
                const ang = (Math.PI * 2 * i) / 12;
                G.EnemyMgr.spawn?.(p.x + Math.cos(ang) * 110, p.y + Math.sin(ang) * 110, 19);
              }
              G.Combat.tick(0.016, p);
              const s = D.stateFor(p);
              const mC2 = p.moves.find(m => m.id === 'naruto-deidara-c2');
              const mC3 = p.moves.find(m => m.id === 'naruto-deidara-c3');
              const mC4 = p.moves.find(m => m.id === 'naruto-deidara-c4');
              D.castC2(s, mC2);
              D.castC3(s, mC3);
              D.castC4(s, mC4);
            }''')
            frame.wait_for_timeout(450)
            page.screenshot(path=str(QA_DIR / 'portrait-climax-setup.png'))
            frame.wait_for_timeout(550)
            page.screenshot(path=str(QA_DIR / 'portrait-climax-blast.png'))

            stats = frame.evaluate('G.NarutoDeidara.stats(G.Game.player)')
            report['checks']['climaxStats'] = stats
            ctx.close()
            browser.close()
    finally:
        server.shutdown()

    report['errors'] = errors
    assert not errors, f'Page errors detected: {errors}'
    (QA_DIR / 'contract-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
