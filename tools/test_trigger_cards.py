"""Fast deterministic QA & integration verifier for the 4 trigger cards + ninja-tool bounce.

Runs against a single local ThreadingHTTPServer and a single headless Chromium
portrait viewport (412x915) at `.omx/portrait.html?lang=zh-TW&hero=30028&testCards=1`.
Completes in ~10-15s and emits screenshots to `output/trigger-cards-qa/`.
"""
from __future__ import annotations

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'output' / 'trigger-cards-qa'
OUT.mkdir(parents=True, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'application/javascript', '.mjs': 'application/javascript'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        pass


def main():
    t0 = time.perf_counter()
    server = ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler)
    port = server.server_address[1]
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()

    url = f'http://127.0.0.1:{port}/.omx/portrait.html?lang=zh-TW&hero=30028&testCards=1'
    errors: list[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=1)
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
            page.on('console', lambda m: errors.append(f'console.error: {m.text}') if m.type == 'error' else None)

            page.goto(url, wait_until='domcontentloaded', timeout=25000)
            iframe_loc = page.frame_locator('iframe').first
            page.wait_for_timeout(900)
            if iframe_loc.locator('#tap-start').is_visible():
                iframe_loc.locator('#tap-start').click()
                page.wait_for_timeout(500)
            if iframe_loc.locator('#scr-menu [data-go="play"]').is_visible():
                iframe_loc.locator('#scr-menu [data-go="play"]').click()
            # Wait until game frame inside portrait iframe is playing
            frame = None
            for _ in range(100):
                for f in page.frames:
                    if 'digimon.html' in f.url:
                        try:
                            ready = f.evaluate('() => !!(window.G && G.Game && G.Game.state === "playing" && G.Game.player && G.TriggerCards && G.NinjaToolBounce && G.Icons)')
                            if ready:
                                frame = f
                                break
                        except Exception:
                            pass
                if frame:
                    break
                page.wait_for_timeout(120)
            assert frame is not None, 'Game iframe failed to start playing with G.TriggerCards'
            page.wait_for_timeout(200)

            report = frame.evaluate('''() => {
                const pl = G.Game.player;
                const TC = G.TriggerCards;
                const NTB = G.NinjaToolBounce;
                const out = {};

                // 1. Registration, icons, growth preview, RunAttributes, EN translations, ?testCards=1
                const cardIds = ['substitutionJutsu', 'anbuExecute', 'lightningResonance', 'shadowMulticast'];
                const iconIds = ['substitution', 'anbuExecute', 'lightningResonance', 'shadowMulticast'];
                out.testPack = {
                    sub: pl.substitutionPicks,
                    exec: pl.anbuExecutePicks,
                    ltg: pl.lightningResonancePicks,
                    mc: pl.shadowMulticastPicks,
                    ntb: pl.ninjaToolBouncePicks,
                    statsTaken: { ...pl.statsTaken },
                };
                out.registered = cardIds.every(id => G.LevelUp.STATS.some(s => s.id === id));
                out.iconsOk = iconIds.every(id => {
                    const ic = G.Icons.UI[id];
                    const u = G.Icons.url(id);
                    return ic && ic.rows.length === 12 && ic.rows.every(r => r.length === 12) &&
                        (u.startsWith('data:image/svg+xml') || u.startsWith('data:image/png'));
                });
                const growProbe = { substitutionPicks: 0, anbuExecutePicks: 0, lightningResonancePicks: 0, shadowMulticastPicks: 0 };
                out.growthEligibleBase = cardIds.every(id => {
                    const s = G.LevelUp.STATS.find(x => x.id === id);
                    return !!s && (s.max > 0);
                });
                // Check maxed player returns eligible: false via actual level-up stat pool filtering
                const savedPicks = {
                    sub: pl.substitutionPicks, exec: pl.anbuExecutePicks,
                    ltg: pl.lightningResonancePicks, mc: pl.shadowMulticastPicks,
                    taken: { ...pl.statsTaken }
                };
                pl.substitutionPicks = 4; pl.anbuExecutePicks = 4; pl.lightningResonancePicks = 5; pl.shadowMulticastPicks = 4;
                pl.statsTaken.substitutionJutsu = 4; pl.statsTaken.anbuExecute = 4;
                pl.statsTaken.lightningResonance = 5; pl.statsTaken.shadowMulticast = 4;
                const maxPool = G.LevelUp.offer(pl, 50).map(c => c.key);
                out.maxFilteredOut = cardIds.every(id => !maxPool.includes('stat:' + id));
                pl.substitutionPicks = savedPicks.sub; pl.anbuExecutePicks = savedPicks.exec;
                pl.lightningResonancePicks = savedPicks.ltg; pl.shadowMulticastPicks = savedPicks.mc;
                pl.statsTaken = savedPicks.taken;

                const attrIds = G.RunAttributes.rows(pl).map(r => r.id);
                out.attrRowsOk = cardIds.every(id => attrIds.includes(id));
                out.enOk = ['替身術', '暗部斬殺', '雷遁感應', '影連印'].every(k => !!G.NarutoEnglish?.[k]);

                // Helper to spawn deterministic test enemy near player
                const mkEnemy = (dx, dy, hp, boss = false) => {
                    const baseDef = (G.ENEMIES && G.ENEMIES[0]) || (G.EnemyData && G.EnemyData[0]) || { dex: 19, name: 'TestMob', hp, spd: 0, dmg: 10, xp: 10, behavior: 'chase' };
                    const inst = new G.Enemy(baseDef, pl.x + dx, pl.y + dy, { hp: 1, spd: 0, dmg: 10 }, boss);
                    inst.maxHp = hp; inst.hp = hp; inst.spd = 0; inst.boss = boss; inst.shield = 0;
                    G.EnemyMgr.all().push(inst);
                    G.EnemyMgr.rebuildGrid();
                    return inst;
                };
                G.EnemyMgr.clear();
                G.Pickups.clear();
                TC.clear();
                TC.resetCooldowns(pl);
                NTB.clearVfx();

                // 2. 替身術 + Focus Sash preservation
                const savedEquip = pl.item;
                pl.equip('focussash');
                pl.sashT = -999999;
                const sashBefore = pl.sashT;
                const subX = pl.x, subY = pl.y;
                pl.hp = 20; pl.dead = false; pl.invuln = 0;
                const eSub = mkEnemy(28, 0, 500, false);
                pl.hurt(9999, 'normal', true, { cause: 'contact' });
                const subTriggered = !pl.dead && pl.hp === 20 && pl.invuln >= 1.0 &&
                    pl.sashT === sashBefore &&
                    Math.hypot(pl.x - subX, pl.y - subY) > 20 &&
                    G.World.isFree(pl.x, pl.y, pl.r, true) &&
                    TC.debugEffects().logs.length === 1;
                const hpBeforeLogBlast = eSub.hp;
                G.Combat.updateFields(0.4);
                const logStillShownAt04 = TC.debugEffects().logs.length === 1 && !TC.debugEffects().logs[0].detonated;
                G.Combat.updateFields(0.85);
                const logDamaged = eSub.hp < hpBeforeLogBlast && TC.debugEffects().logs.length === 1 && TC.debugEffects().logs[0].detonated;
                // Cooldown prevents immediate second trigger
                pl.invuln = 0;
                pl.hp = 80;
                pl.hurt(5, 'normal', true, { cause: 'contact' });
                const subRespectsCd = pl.hp < 80;
                pl.equip(savedEquip || null);
                pl.hp = pl.maxHp; pl.invuln = 0;
                out.substitution = { subTriggered, logStillShownAt04, logDamaged, subRespectsCd, hpAfterBlast: eSub.hp, hpBeforeLogBlast };

                // 3. 暗部斬殺 (mob 10% -> exec; boss 8% -> no exec; boss 4% -> exec)
                G.EnemyMgr.clear();
                G.Pickups.clear();
                TC.clear();
                TC.setForceMulticast(false);
                pl.lightningResonancePicks = 0;
                const mob = mkEnemy(60, 0, 100, false);
                mob.hp = 14; // hit 4 -> 10 HP = 10% <= 14%
                const xpBefore = G.Pickups.all ? G.Pickups.all().length : 0;
                mob.hurt(4, '#fff', 1, 0, 0, null, pl, 'naruto-haku');
                const mobExecuted = mob.dead && TC.debugEffects().slashes.length >= 1;
                const xpAfter = G.Pickups.all ? G.Pickups.all().length : xpBefore;
                const boss = mkEnemy(70, 0, 1000, true);
                boss.hp = 90; // hit 10 -> 80 HP = 8% > 5%
                boss.hurt(10, '#fff', 1, 0, 0, null, pl, 'naruto-haku');
                const bossSafeAt8Pct = !boss.dead && boss.hp > 50;
                boss.hp = 45; // hit 5 -> 40 HP = 4% <= 5%
                boss.hurt(5, '#fff', 1, 0, 0, null, pl, 'naruto-haku');
                const bossExecutedAt4Pct = boss.dead;
                out.execute = { mobExecuted, bonusXpDropped: xpAfter > xpBefore, bossSafeAt8Pct, bossExecutedAt4Pct };

                // 4. 雷遁感應 (6 normal hits -> chain 3+ targets; 3 crits -> chain)
                G.EnemyMgr.clear();
                TC.clear();
                pl.lightningResonancePicks = 1;
                pl.anbuExecutePicks = 0;
                TC.setForceMulticast(false);
                const l1 = mkEnemy(55, 0, 800, false);
                const l2 = mkEnemy(115, 0, 800, false);
                const l3 = mkEnemy(175, 0, 800, false);
                const l4 = mkEnemy(235, 0, 800, false);
                for (let i = 0; i < 6; i++) l1.hurt(5, '#fff', 1, 0, 0, null, pl, 'naruto-haku');
                const hitTargets = [l1, l2, l3, l4].filter(e => e.hp < 800);
                const ltgTriggered = hitTargets.length >= 3 && l2.slow > 0 && TC.debugEffects().bolts.length >= 1 && l1.hp > 0;
                TC.resetCooldowns(pl);
                for (let i = 0; i < 3; i++) l1.hurt(5, '#fff', 1, 0, 0, 'crit', pl, 'naruto-haku');
                const critTriggered = TC.debugEffects().bolts.length >= 2;
                out.lightning = { ltgTriggered, hitCount: hitTargets.length, critTriggered, boltCount: TC.debugEffects().bolts.length };

                // 5. 影連印 (forced echo -> immediate silhouette + 0.2s follow-up damage, no infinite chain)
                G.EnemyMgr.clear();
                TC.clear();
                pl.lightningResonancePicks = 0;
                TC.setForceMulticast(true);
                const m1 = mkEnemy(75, 0, 1200, false);
                const m2 = mkEnemy(110, 20, 1200, false);
                m1.hurt(40, '#fff', 1, 0, 0, null, pl, 'naruto-haku');
                const pendingNow = TC.debugEffects().pendingEchoes.length;
                const echoNow = TC.debugEffects().echoes.length;
                const hpBeforeEcho = m1.hp;
                const hp2BeforeEcho = m2.hp;
                G.Combat.updateFields(0.2);
                const echoFired = m1.hp < hpBeforeEcho && m2.hp < hp2BeforeEcho && TC.debugEffects().pendingEchoes.length === 0;
                out.multicast = { pendingNow, echoNow, echoFired, dmg1: hpBeforeEcho - m1.hp, dmg2: hp2BeforeEcho - m2.hp };

                // 6. All 20 Ninja-Tool Integration & Cross-Synergy (Bounce -> Lightning)
                const expectedTools = [
                    'naruto-pain','naruto-kunai','naruto-shuriken','naruto-fuma-shuriken','naruto-rasenshuriken',
                    'naruto-tenten','naruto-tenten-fuma','naruto-tenten-twin','naruto-tenten-tags',
                    'naruto-kimimaro-bullets','naruto-kimimaro-boomerang',
                    'naruto-konan','naruto-konan-shuriken','naruto-konan-spears',
                    'naruto-newton','naruto-einstein',
                    'naruto-haku','naruto-haku-suisho','naruto-haku-ice-wall',
                    'naruto-shikamaru'
                ];
                const missingTools = expectedTools.filter(id => !NTB.eligibleMove(id));
                NTB.clearVfx();
                G.EnemyMgr.clear();
                TC.clear();
                pl.lightningResonancePicks = 1;
                pl.ninjaToolBouncePicks = 2;
                TC.setForceMulticast(false);
                const b1 = mkEnemy(60, -10, 600, false);
                const b2 = mkEnemy(140, 20, 600, false);
                const b3 = mkEnemy(210, -15, 600, false);
                const tb = NTB.create(pl, 'naruto-konan', 2);
                const proj = { x: b1.x, y: b1.y, px: pl.x, py: pl.y, vx: 300, vy: 0, t: 0, life: 1, owner: pl, color: '#f8fafc', toolBounce: tb };
                const redirected = NTB.redirectProjectile(proj, b1);
                const vfx = NTB.debugVfx();
                // Simulate bounce hits feeding Lightning Resonance (2 bounces x 3 = 6 stacks)
                for (let i = 0; i < 6; i++) [b1, b2, b3][i % 3].hurt(10, '#a7ffeb', 1, 0, 0, null, pl, 'naruto-konan');
                const synergyBolt = TC.debugEffects().bolts.length >= 1;
                out.ninjaTools = {
                    count: expectedTools.length,
                    missingTools,
                    redirected,
                    trails: vfx.trails.length,
                    flashes: vfx.flashes.length,
                    synergyBolt,
                };

                // 7. Stage a vivid multi-VFX frame for screenshot 01
                G.EnemyMgr.clear();
                TC.clear();
                NTB.clearVfx();
                pl.substitutionPicks = 1; pl.anbuExecutePicks = 1; pl.lightningResonancePicks = 1; pl.shadowMulticastPicks = 1;
                TC.setForceMulticast(true);
                const v1 = mkEnemy(65, -20, 600, false);
                const v2 = mkEnemy(120, 15, 600, false);
                const v3 = mkEnemy(170, -10, 600, false);
                const v4 = mkEnemy(-55, 25, 100, false); v4.hp = 12;
                pl.hp = 100; pl.invuln = 0;
                pl.hurt(10, 'normal', true, { cause: 'contact' });
                for (let i = 0; i < 6; i++) v1.hurt(10, '#4ef2ff', 1, 0, 0, null, pl, 'naruto-haku');
                v4.hurt(4, '#ff3b5c', 1, 0, 0, null, pl, 'naruto-haku');
                NTB.recordBounce(v1.x, v1.y, v2.x, v2.y, '#a7ffeb');
                NTB.recordBounce(v2.x, v2.y, v3.x, v3.y, '#67e8f9');
                G.Camera.x = pl.x; G.Camera.y = pl.y;
                G.Combat.updateFields(0.18);
                TC.setForceMulticast(null);
                // Hide transient banners so QA screenshot shows combat VFX cleanly
                document.querySelectorAll('.toast, .ach-pop, #toast, .banner').forEach(el => el.style.display = 'none');
                return out;
            }''')

            page.wait_for_timeout(120)
            page.screenshot(path=str(OUT / '01-combat-vfx.png'))

            # Screenshot 2: level-up cards showing all 4 custom pixel icons
            frame.evaluate('''() => {
                const pl = G.Game.player;
                const cards = ['substitutionJutsu', 'anbuExecute', 'lightningResonance', 'shadowMulticast']
                    .map(id => G.LevelUp.STATS.find(s => s.id === id))
                    .filter(Boolean)
                    .map(s => ({
                        type: 'stat', key: 'stat:' + s.id, icon: s.icon, color: '#8fa3c4',
                        tag: '觸發連鎖', title: s.title, desc: s.desc, apply: () => {}
                    }));
                document.querySelectorAll('.toast, .ach-pop, #toast, .banner').forEach(el => el.style.display = 'none');
                G.RunUI.showLevelUp(9, cards, () => {});
            }''')
            page.wait_for_timeout(200)
            page.screenshot(path=str(OUT / '02-levelup-icons.png'))

            browser.close()
    finally:
        server.shutdown()

    elapsed = time.perf_counter() - t0
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print(f'Elapsed: {elapsed:.2f}s | Errors: {len(errors)}')
    for e in errors:
        print('  ERR:', e)

    assert len(errors) == 0, f'Console/page errors detected: {errors}'
    assert report['registered'] and report['iconsOk'] and report['maxFilteredOut'] and report['attrRowsOk'] and report['enOk']
    assert report['testPack']['sub'] >= 1 and report['testPack']['exec'] >= 1 and report['testPack']['ltg'] >= 1 and report['testPack']['mc'] >= 1 and report['testPack']['ntb'] >= 1
    assert all(report['substitution'].values()), f'Substitution failed: {report["substitution"]}'
    assert all(report['execute'].values()), f'Execute failed: {report["execute"]}'
    assert report['lightning']['ltgTriggered'] and report['lightning']['critTriggered'], f'Lightning failed: {report["lightning"]}'
    assert report['multicast']['pendingNow'] >= 1 and report['multicast']['echoNow'] >= 1 and report['multicast']['echoFired'], f'Multicast failed: {report["multicast"]}'
    nt = report['ninjaTools']
    assert not nt['missingTools'] and nt['redirected'] and nt['trails'] >= 1 and nt['flashes'] >= 1 and nt['synergyBolt'], f'Ninja tool integration failed: {nt}'
    print('ALL TRIGGER CARD & NINJA TOOL INTEGRATION CHECKS PASSED!')


if __name__ == '__main__':
    main()
