"""Contract & visual QA test for Momochi Zabuza (dex 30029) — 6-skill canon + 2.5D perspective."""
from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'output' / 'zabuza-qa'
OUT_DIR.mkdir(parents=True, exist_ok=True)
URL = 'http://127.0.0.1:8765/.omx/portrait.html?lang=zh-TW&hero=30029'


def find_game_frame(page):
    for _ in range(120):
        for fr in page.frames:
            try:
                if fr.evaluate("typeof G==='object' && !!G.Game && !!G.NarutoZabuza && !!G.ZabuzaArt"):
                    return fr
            except Exception:
                pass
        page.wait_for_timeout(150)
    raise AssertionError('Zabuza game frame did not load')


def start_playing(page):
    fr = find_game_frame(page)
    for _ in range(90):
        try:
            if fr.evaluate('G.Game.state') == 'playing':
                return fr
            if fr.locator('#tap-start').is_visible():
                fr.locator('#tap-start').click()
            elif fr.locator('#scr-menu [data-go="play"]').is_visible():
                fr.locator('#scr-menu [data-go="play"]').click()
        except Exception:
            pass
        page.wait_for_timeout(200)
    raise AssertionError('Did not reach playing state for Zabuza')


def wait_art_ready(fr):
    for _ in range(60):
        if fr.evaluate('!!G.ZabuzaArt.ready'):
            return
        fr.page.wait_for_timeout(100)
    raise AssertionError('ZabuzaArt did not load')


def main():
    report = {'ok': False}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)

        # Mobile portrait 412x915 (default normal entry)
        ctx = browser.new_context(viewport={'width': 412, 'height': 915}, is_mobile=True, has_touch=True, service_workers='block')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        page.goto(URL)
        fr = start_playing(page)
        wait_art_ready(fr)
        errors.clear()

        # 1. Verify 6 passive canon skills, NOT in slots, NOT in NinjaToolBounce
        setup = fr.evaluate("""() => {
            const p = G.Game.player;
            p.invuln = 999;
            G.Spawner.update = () => {};
            const ids = [
                'naruto-zabuza',
                'naruto-zabuza-mist',
                'naruto-zabuza-prison',
                'naruto-zabuza-dragon',
                'naruto-zabuza-waterfall',
                'naruto-zabuza-demon',
                'naruto-zabuza-triple',
            ];
            for (const id of ids) p.addMove(id);
            const allPassive = ids.every(id => !!G.Moves.BY_ID[id]?.passive);
            const noneInSlots = p.slots.flat().every(m => !ids.includes(m.id));
            const noneInBounce = ids.every(id => !G.NinjaToolBounce?.eligibleMove?.(id));
            const qtyBefore = {
                arcs: G.NarutoZabuza.profile(p, p.moves.find(m => m.id === 'naruto-zabuza')).arcs,
                dragons: G.NarutoZabuza.profile(p, p.moves.find(m => m.id === 'naruto-zabuza-dragon')).count,
                waves: G.NarutoZabuza.profile(p, p.moves.find(m => m.id === 'naruto-zabuza-waterfall')).waves,
            };
            p.quantityPicks = 1;
            const qtyAfter = {
                arcs: G.NarutoZabuza.profile(p, p.moves.find(m => m.id === 'naruto-zabuza')).arcs,
                dragons: G.NarutoZabuza.profile(p, p.moves.find(m => m.id === 'naruto-zabuza-dragon')).count,
                waves: G.NarutoZabuza.profile(p, p.moves.find(m => m.id === 'naruto-zabuza-waterfall')).waves,
            };
            p.quantityPicks = 0;
            return {
                dex: p.dex, artReady: G.ZabuzaArt.ready, allPassive, noneInSlots, noneInBounce,
                moveCount: p.moves.length, slotCount: p.slots.length, qtyBefore, qtyAfter
            };
        }""")
        assert setup['dex'] == 30029 and setup['artReady'], setup
        assert setup['allPassive'] and setup['noneInSlots'] and setup['noneInBounce'], setup
        assert setup['qtyBefore']['arcs'] == 1 and setup['qtyAfter']['arcs'] == 2, setup
        assert setup['qtyBefore']['dragons'] == 1 and setup['qtyAfter']['dragons'] == 2, setup
        assert setup['qtyBefore']['waves'] == 1 and setup['qtyAfter']['waves'] == 2, setup
        report['setup'] = setup

        # 2. Test cleave arc hit/miss + 30kg blade projectile parry + bleed displacement clamp + callback cancellation
        combat_check = fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            G.Projectiles.clear();
            const spawn = (dx, dy, hp = 500, boss = false) => {
                const e = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp, spd: 1, dmg: 1, xp: 0 }, p.x + dx, p.y + dy, { hp: 1, dmg: 1, spd: 1 });
                e.hp = e.maxHp = hp; e.boss = boss; e.r = 12; e.xp = 0;
                G.EnemyMgr.add(e);
                return e;
            };
            const inArc = spawn(85, 0, 500);
            const outArc = spawn(-190, 0, 500);
            // Spawn 3 interceptable + 1 non-interceptable Boss hostile projectile inside cleave arc
            G.Projectiles.spawn({ x: p.x + 65, y: p.y - 10, vx: -120, vy: 0, dmg: 15, r: 6, life: 3, friendly: false, color: '#ff3366' });
            G.Projectiles.spawn({ x: p.x + 80, y: p.y + 18, vx: -120, vy: 0, dmg: 15, r: 6, life: 3, friendly: false, color: '#ff3366' });
            G.Projectiles.spawn({ x: p.x + 55, y: p.y + 6, vx: -120, vy: 0, dmg: 15, r: 6, life: 3, friendly: false, color: '#ff3366' });
            G.Projectiles.spawn({ x: p.x + 72, y: p.y - 4, vx: -120, vy: 0, dmg: 30, r: 8, life: 3, friendly: false, interceptable: false, color: '#ff00ff' });
            const hostileBefore = G.Projectiles.all().filter(pr => !pr.friendly).length;
            G.EnemyMgr.update(0.001, [p]);
            const startSpd = p.spdMul;
            G.Combat.tick(0.20, p, 1);
            const hostileAfter = G.Projectiles.all().filter(pr => !pr.friendly).length;
            const bossShotSurvived = G.Projectiles.all().some(pr => !pr.friendly && pr.interceptable === false);
            const s = G.NarutoZabuza.stateFor(p);
            const parriedShots = s.telemetry.parriedShots;
            const bloodAfterParry = s.bloodIron;
            const hitIn = inArc.hp < 500;
            const missOut = outArc.hp === 500;
            const hasBleed = s.bleeds.has(inArc);
            // Simulate 400px teleport on bleeding mob — MUST NOT deal giant rend damage!
            const hpBeforeTp = inArc.hp;
            inArc.x += 400;
            G.Combat.tick(0.10, p, 1.1);
            const tpDmg = hpBeforeTp - inArc.hp;
            // Move normally 50px — bounded rend damage!
            const hpBeforeWalk = inArc.hp;
            inArc.x += 50;
            G.Combat.tick(0.10, p, 1.2);
            const walkDmg = hpBeforeWalk - inArc.hp;

            // Callback cancellation
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            const e1 = spawn(70, -10, 500);
            const e2 = spawn(70, 10, 500);
            G.EnemyMgr.update(0.001, [p]);
            const origHurt1 = e1.hurt;
            e1.hurt = function(...a) { const r = origHurt1.apply(this, a); G.Combat.clearFields(p); return r; };
            G.Combat.tick(0.20, p, 2);
            const cancelStoppedSecond = (e1.hp < 500) && (e2.hp === 500);
            const spdAfterClear = p.spdMul;
            return {
                hitIn, missOut, hasBleed, hostileBefore, hostileAfter, bossShotSurvived, parriedShots, bloodAfterParry,
                tpDmg, walkDmg, cancelStoppedSecond, spdRestored: Math.abs(spdAfterClear - startSpd) < 1e-4
            };
        }""")
        assert combat_check['hitIn'] and combat_check['missOut'], combat_check
        assert combat_check['hostileBefore'] == 4 and combat_check['hostileAfter'] == 1 and combat_check['bossShotSurvived'] and combat_check['parriedShots'] == 3, combat_check
        assert combat_check['bloodAfterParry'] >= 18, combat_check
        assert combat_check['hasBleed'], combat_check
        assert combat_check['tpDmg'] < 5, f'Teleport leaked bleed dmg: {combat_check}'
        assert combat_check['walkDmg'] >= 2, f'Normal movement did not deal rend dmg: {combat_check}'
        assert combat_check['cancelStoppedSecond'], combat_check
        assert combat_check['spdRestored'], combat_check
        report['combat'] = combat_check

        # 3. Test Water Clone + Water Prison stopped() + Manual Shatter (+45 Blood-Iron + clone splash)
        prison_check = fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            const spawn = (dx, dy, hp = 900, boss = false) => {
                const e = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp, spd: 1, dmg: 20, xp: 0 }, p.x + dx, p.y + dy, { hp: 1, dmg: 1, spd: 1 });
                e.hp = e.maxHp = hp; e.boss = boss; e.r = 12; e.xp = 0;
                G.EnemyMgr.add(e);
                return e;
            };
            const mob = spawn(65, 0, 900, false);
            const boss = spawn(70, 20, 4000, true);
            const nearClone = spawn(10, 8, 900, false);
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(2.8, p, 3);
            const s = G.NarutoZabuza.stateFor(p);
            const hasClonePos = s.prisons.length > 0 && Number.isFinite(s.prisons[0].cloneX);
            const mobStopped = G.NarutoZabuza.stopped(mob);
            const bossNotStopped = !G.NarutoZabuza.stopped(boss);
            for (const pr of s.prisons) pr.age = 0.6;
            s.cds.cleave = 0;
            const bloodBefore = s.bloodIron;
            const nearCloneHpBefore = nearClone.hp;
            G.Combat.tick(0.05, p, 3.05);
            return {
                hasClonePos, mobStopped, bossNotStopped,
                manualShatters: s.telemetry.manualPrisonShatters,
                cloneSplashHits: s.telemetry.cloneSplashHits,
                bloodGain: s.bloodIron - bloodBefore,
                nearCloneDamaged: nearClone.hp < nearCloneHpBefore,
                prisonCountAfter: s.prisons.length
            };
        }""")
        assert prison_check['hasClonePos'] and prison_check['mobStopped'] and prison_check['bossNotStopped'], prison_check
        assert prison_check['manualShatters'] >= 1, prison_check
        assert prison_check['bloodGain'] >= 40, prison_check
        assert prison_check['cloneSplashHits'] >= 1, prison_check
        report['prison'] = prison_check

        # 4. Test 2.5D Water Dragon & Great Waterfall push + damage
        water_check = fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            const spawn = (dx, dy, hp = 1500) => {
                const e = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp, spd: 0, dmg: 1, xp: 0 }, p.x + dx, p.y + dy, { hp: 1, dmg: 1, spd: 1 });
                e.hp = e.maxHp = hp; e.r = 12; e.xp = 0;
                G.EnemyMgr.add(e);
                return e;
            };
            const target = spawn(120, 0, 1500);
            const startX = target.x;
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.05, p, 4.0);
            const s = G.NarutoZabuza.stateFor(p);
            s.cds.cleave = 99; s.cds.mist = 99; s.cds.prison = 99;
            s.cds.dragon = 0; s.cds.waterfall = 0;
            for (let i = 0; i < 18; i++) G.Combat.tick(0.05, p, 4.05 + i * 0.05);
            return {
                dragonCasts: s.telemetry.dragonCasts,
                dragonHits: s.telemetry.dragonHits,
                waterfallCasts: s.telemetry.waterfallCasts,
                waterfallPushes: s.telemetry.waterfallPushes,
                pushedDist: target.x - startX,
                hpLost: 1500 - target.hp,
                projectileCount: s.telemetry.projectileCount
            };
        }""")
        assert water_check['dragonCasts'] >= 1 and water_check['dragonHits'] >= 1, water_check
        assert water_check['waterfallCasts'] >= 1 and water_check['waterfallPushes'] >= 1, water_check
        assert water_check['pushedDist'] > 12, water_check
        assert water_check['projectileCount'] == 0, water_check
        report['water'] = water_check

        # Screenshot #1 (peak swing): 2.5D Mist + Water Clone holding Water Prison + giant Kubikiribōchō with blade shadow
        fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            for (let i = 0; i < 9; i++) {
                const a = (i / 9) * Math.PI * 2;
                const d = 62 + (i % 2) * 34;
                const e = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp: 1200, spd: 0, dmg: 1, xp: 0 }, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, { hp: 1, dmg: 1, spd: 1 });
                e.hp = e.maxHp = 1200; e.xp = 0;
                G.EnemyMgr.add(e);
            }
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.02, p, 5.0);
            const s = G.NarutoZabuza.stateFor(p);
            s.bloodIron = 68; s.bloodTier = 2;
            s.cds.mist = 0; s.cds.prison = 0; s.cds.cleave = 0;
            s.cds.dragon = 99; s.cds.waterfall = 99;
            G.Combat.tick(0.03, p, 5.03);
            for (const pr of s.prisons) pr.age = 0.5;
            // Force peak visual swing right before render
            s.slashes.push({ x: p.x, y: p.y, aim: -0.25, radius: 190, arcRad: 3.1, age: 0.08, life: 0.30, demon: false, tier: 2, primary: true });
            s.pose = { kind: 'cleaveSwing', aim: -0.25, left: 0.25, age: 0.08 };
        }""")
        page.wait_for_timeout(45)
        page.screenshot(path=str(OUT_DIR / '01-mobile-cleave-mist-prison.png'))

        # Screenshot #2: 2.5D Leaping Multi-Segment Water Dragon + Tall Curling Great Waterfall Tsunami Wall
        fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            for (let i = 0; i < 8; i++) {
                const e = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp: 1200, spd: 0, dmg: 1, xp: 0 }, p.x - 95 + i * 28, p.y - 120 + (i % 3) * 32, { hp: 1, dmg: 1, spd: 1 });
                e.hp = e.maxHp = 1200; e.xp = 0;
                G.EnemyMgr.add(e);
            }
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.02, p, 6.0);
            const s = G.NarutoZabuza.stateFor(p);
            s.cds.cleave = 99; s.cds.mist = 99; s.cds.prison = 99;
            s.cds.dragon = 0; s.cds.waterfall = 0;
            G.Combat.tick(0.02, p, 6.02);
            // Advance slightly so dragon is soaring high with ground shadow & waterfall wall is mid-sweep!
            for (let k = 0; k < 6; k++) G.Combat.tick(0.04, p, 6.06 + k * 0.04);
        }""")
        page.wait_for_timeout(45)
        page.screenshot(path=str(OUT_DIR / '02-mobile-water-dragon-waterfall.png'))

        # Verify zero forced player teleport during Mist Silent Backstab AND Demon Form cleave
        no_tp_check = fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            const mob = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp: 1200, spd: 0, dmg: 1, xp: 0 }, p.x + 150, p.y, { hp: 1, dmg: 1, spd: 1 });
            mob.hp = mob.maxHp = 1200; mob.r = 12; mob.xp = 0;
            G.EnemyMgr.add(mob);
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.02, p, 6.0);
            const s = G.NarutoZabuza.stateFor(p);
            s.mists.push({ x: p.x, y: p.y, r: 280, age: 0, life: 6, slowMul: 0.68 });
            s.fogWalkDist = 260;
            s.lastBackstabAt = -99;
            s.cds.cleave = 99; s.cds.mist = 99; s.cds.prison = 99; s.cds.dragon = 99; s.cds.waterfall = 99;
            const x0 = p.x, y0 = p.y;
            const hpBeforeBack = mob.hp;
            G.Combat.tick(0.02, p, 6.02);
            const afterBackDist = Math.hypot(p.x - x0, p.y - y0);
            const backstabs = s.telemetry.backstabs;
            const backHit = mob.hp < hpBeforeBack;
            // Now test Demon Form cleave lunge removal!
            s.bloodIron = 100; s.bloodTier = 3; s.lastDemonEnd = -99;
            G.Combat.tick(0.02, p, 6.04);
            s.cds.cleave = 0;
            G.Combat.tick(0.02, p, 6.06);
            const afterDemonDist = Math.hypot(p.x - x0, p.y - y0);
            return { backstabs, backHit, afterBackDist, afterDemonDist };
        }""")
        assert no_tp_check['backstabs'] >= 1 and no_tp_check['backHit'], no_tp_check
        assert no_tp_check['afterBackDist'] == 0 and no_tp_check['afterDemonDist'] == 0, no_tp_check
        report['noForcedMove'] = no_tp_check

        # Verify new upgrade card: 忍刀連擊 (ninjaBladeDouble) — 2nd reverse cleave, no CD reset, no infinite chain
        double_check = fr.evaluate("""() => {
            const p = G.Game.player;
            const card = G.LevelUp.STATS.find(x => x.id === 'ninjaBladeDouble');
            const hasIcon = !!G.Icons?.UI?.ninjaBladeDouble;
            const eligSelf = !!card?.eligible?.(p);
            const eligOther = !!card?.eligible?.({ dex: 30001, mon: { dex: 30001 }, moves: [] });
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            const mob = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp: 1200, spd: 0, dmg: 1, xp: 0 }, p.x + 85, p.y, { hp: 1, dmg: 1, spd: 1 });
            mob.hp = mob.maxHp = 1200; mob.r = 12; mob.xp = 0;
            G.EnemyMgr.add(mob);
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.02, p, 6.2);
            const s = G.NarutoZabuza.stateFor(p);
            p.ninjaBladeDoublePicks = 1;
            G.NarutoZabuza.setForceDoubleCleave(true);
            s.cds.cleave = 0; s.cds.mist = 99; s.cds.prison = 99; s.cds.dragon = 99; s.cds.waterfall = 99;
            G.Combat.tick(0.02, p, 6.22);
            const hpAfter1 = mob.hp;
            const cdAfter1 = s.cds.cleave;
            const queuedAfter1 = s.pendingDoubleCleaves.length;
            // Advance 0.32s so the 0.26s follow-up reverse cleave fires cleanly
            for (let k = 0; k < 8; k++) G.Combat.tick(0.04, p, 6.26 + k * 0.04);
            const hpAfter2 = mob.hp;
            const cdAfter2 = s.cds.cleave;
            const hasReverseSlash = s.slashes.some(sl => sl.reverse && sl.comboHit === 2);
            const res = {
                hasCard: !!card,
                hasIcon,
                eligSelf,
                eligOther,
                queuedAfter1,
                pendingAfter2: s.pendingDoubleCleaves.length,
                doubleCleaves: s.telemetry.doubleCleaves,
                cleaveCasts: s.telemetry.cleaveCasts,
                hpAfter1,
                hpAfter2,
                cdAfter1,
                cdAfter2,
                hasReverseSlash,
            };
            G.NarutoZabuza.setForceDoubleCleave(null);
            p.ninjaBladeDoublePicks = 0;
            return res;
        }""")
        assert double_check['hasCard'] and double_check['hasIcon'] and double_check['eligSelf'] and not double_check['eligOther'], double_check
        assert double_check['queuedAfter1'] == 1 and double_check['pendingAfter2'] == 0, double_check
        assert double_check['doubleCleaves'] == 1 and double_check['cleaveCasts'] == 2, double_check
        assert double_check['hasReverseSlash'] and double_check['hpAfter2'] < double_check['hpAfter1'] < 1200, double_check
        assert double_check['cdAfter2'] < double_check['cdAfter1'], double_check
        report['doubleCleave'] = double_check

        # Verify occasional Hidden Mist confusion (mobs lose target & show '?'; bosses unaffected)
        mist_check = fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            const mob = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp: 1200, spd: 40, dmg: 1, xp: 0 }, p.x + 80, p.y, { hp: 1, dmg: 1, spd: 1 });
            mob.hp = mob.maxHp = 1200; mob.r = 12; mob.xp = 0;
            const boss = new G.Enemy({ dex: 19, name: 'Boss', behavior: 'chase', hp: 2000, spd: 40, dmg: 1, xp: 0 }, p.x + 90, p.y + 10, { hp: 1, dmg: 1, spd: 1 });
            boss.hp = boss.maxHp = 2000; boss.boss = true; boss.r = 18; boss.xp = 0;
            G.EnemyMgr.add(mob);
            G.EnemyMgr.add(boss);
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.02, p, 6.7);
            const s = G.NarutoZabuza.stateFor(p);
            s.cds.cleave = 99; s.cds.prison = 99; s.cds.dragon = 99; s.cds.waterfall = 99;
            s.cds.mist = 0;
            G.Combat.tick(0.02, p, 6.72);
            const mobTarget = G.NarutoZabuza.targetForEnemies(mob, p);
            const bossTarget = G.NarutoZabuza.targetForEnemies(boss, p);
            return {
                mistCount: s.mists.length,
                mistCdAfterCast: s.cds.mist,
                mobPhantom: !!mobTarget?.mistPhantom,
                mobConfused: !!G.NarutoZabuza.isConfused(mob),
                bossUnaffected: bossTarget === p,
                bossNotConfused: !G.NarutoZabuza.isConfused(boss),
            };
        }""")
        assert mist_check['mistCount'] == 1 and mist_check['mistCdAfterCast'] >= 13, mist_check
        assert mist_check['mobPhantom'] and mist_check['mobConfused'], mist_check
        assert mist_check['bossUnaffected'] and mist_check['bossNotConfused'], mist_check
        report['mistConfusion'] = mist_check

        # Verify new passive skill: 斬首大刀・三連斬 (10/8/6/4/2 main cleaves trigger 1-2-3 combo)
        triple_check = fr.evaluate("""() => {
            const p = G.Game.player;
            const tripleMove = p.moves.find(m => m.id === 'naruto-zabuza-triple');
            const thresholds = [1, 2, 3, 4, 5].map(lvl => G.NarutoZabuza.profile(p, { digiMode: 'zabuza-triple', lvl }).everyN);
            const origLvl = tripleMove.lvl;
            tripleMove.lvl = 5; // everyN = 2
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            const mob = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp: 2000, spd: 0, dmg: 1, xp: 0 }, p.x + 85, p.y, { hp: 1, dmg: 1, spd: 1 });
            mob.hp = mob.maxHp = 2000; mob.r = 12; mob.xp = 0;
            G.EnemyMgr.add(mob);
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.02, p, 6.76);
            const s = G.NarutoZabuza.stateFor(p);
            s.cds.mist = 99; s.cds.prison = 99; s.cds.dragon = 99; s.cds.waterfall = 99;
            p.ninjaBladeDoublePicks = 0;
            // Swing #1 -> tripleCount = 1
            s.cds.cleave = 0;
            G.Combat.tick(0.02, p, 6.78);
            const countAfter1 = s.tripleCount;
            const hpAfterMain1 = mob.hp;
            // Swing #2 -> triggers triple (queues hit 2 at +0.22s & hit 3 at +0.44s)
            s.cds.cleave = 0;
            G.Combat.tick(0.02, p, 6.80);
            const hpAfterMain2 = mob.hp;
            const cdAfterMain2 = s.cds.cleave;
            const queuedAfterMain2 = s.pendingTripleCleaves.length;
            for (let k = 0; k < 14; k++) G.Combat.tick(0.04, p, 6.84 + k * 0.04);
            const hpAfterTriple = mob.hp;
            const cdAfterTriple = s.cds.cleave;
            const hasCombo3Slash = s.slashes.some(sl => sl.comboHit === 3 && sl.spinFull);
            const res = {
                thresholds,
                countAfter1,
                queuedAfterMain2,
                pendingAfterTriple: s.pendingTripleCleaves.length,
                tripleTriggers: s.telemetry.tripleTriggers,
                tripleFinisherCasts: s.telemetry.tripleFinisherCasts,
                hpAfterMain1,
                hpAfterMain2,
                hpAfterTriple,
                cdAfterMain2,
                cdAfterTriple,
                hasCombo3Slash,
            };
            tripleMove.lvl = origLvl;
            return res;
        }""")
        assert triple_check['thresholds'] == [10, 8, 6, 4, 2], triple_check
        assert triple_check['countAfter1'] == 1 and triple_check['queuedAfterMain2'] == 2, triple_check
        assert triple_check['pendingAfterTriple'] == 0 and triple_check['tripleTriggers'] == 1 and triple_check['tripleFinisherCasts'] == 1, triple_check
        assert triple_check['hasCombo3Slash'] and triple_check['hpAfterTriple'] < triple_check['hpAfterMain2'] < triple_check['hpAfterMain1'] < 2000, triple_check
        assert triple_check['cdAfterTriple'] < triple_check['cdAfterMain2'], triple_check
        report['tripleSlash'] = triple_check

        # Screenshot #5: Drifting organic 2.5D Hidden Mist with confused mobs showing '?'
        fr.evaluate("""() => {
            const p = G.Game.player;
            G.Combat.clearFields(p);
            G.EnemyMgr.clear();
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + 0.35;
                const d = 78 + (i % 2) * 34;
                const e = new G.Enemy({ dex: 19, name: 'Mob', behavior: 'chase', hp: 1200, spd: 20, dmg: 1, xp: 0 }, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.65, { hp: 1, dmg: 1, spd: 1 });
                e.hp = e.maxHp = 1200; e.r = 12; e.xp = 0;
                G.EnemyMgr.add(e);
            }
            G.EnemyMgr.update(0.001, [p]);
            G.Combat.tick(0.02, p, 6.80);
            const s = G.NarutoZabuza.stateFor(p);
            s.cds.cleave = 99; s.cds.prison = 99; s.cds.dragon = 99; s.cds.waterfall = 99;
            s.cds.mist = 0;
            G.Combat.tick(0.02, p, 6.82);
            for (let k = 0; k < 13; k++) {
                G.Combat.tick(0.05, p, 6.87 + k * 0.05);
                for (const e of G.EnemyMgr.all()) G.NarutoZabuza.targetForEnemies(e, p);
            }
        }""")
        page.wait_for_timeout(55)
        page.screenshot(path=str(OUT_DIR / '05-mobile-drifting-mist.png'))

        # Screenshot #3: Demon of the Hidden Mist Awakening + 2.5D Crimson Execute Line
        demon_check = fr.evaluate("""() => {
            const p = G.Game.player;
            const s = G.NarutoZabuza.stateFor(p);
            s.bloodIron = 100; s.bloodTier = 3; s.lastDemonEnd = -99;
            G.Combat.tick(0.02, p, 7.0);
            const demonOn = G.NarutoZabuza.isDemonActive(p);
            s.cds.cleave = 0;
            G.Combat.tick(0.02, p, 7.02);
            s.execLines.push({ x: p.x, y: p.y, aim: -0.18, halfW: 190, bandH: 58, age: 0.04, life: 0.48 });
            return { demonOn, demonActivations: s.telemetry.demonActivations, tel: G.NarutoZabuza.telemetryFor(p) };
        }""")
        assert demon_check['demonOn'] and demon_check['demonActivations'] >= 1, demon_check
        page.wait_for_timeout(45)
        page.screenshot(path=str(OUT_DIR / '03-mobile-demon-form.png'))

        # Verify clean Demon expiry & finisher + zero projectiles
        fin_check = fr.evaluate("""() => {
            const p = G.Game.player;
            const s = G.NarutoZabuza.stateFor(p);
            s.demon.left = 0.02;
            G.Combat.tick(0.05, p, 8.0);
            return { demonAfter: G.NarutoZabuza.isDemonActive(p), execLines: s.execLines.length, projectileCount: s.telemetry.projectileCount };
        }""")
        assert not fin_check['demonAfter'] and fin_check['execLines'] >= 1 and fin_check['projectileCount'] == 0, fin_check
        report['demon'] = {**demon_check, **fin_check}
        report['mobileErrors'] = errors
        assert not errors, errors
        ctx.close()

        # Desktop 1280x720 wide check
        ctx2 = browser.new_context(viewport={'width': 1280, 'height': 720}, service_workers='block')
        p2 = ctx2.new_page()
        errs2 = []
        p2.on('pageerror', lambda e: errs2.append(f'pageerror: {e}'))
        p2.on('console', lambda m: errs2.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        p2.goto(URL + '&layout=wide')
        fr2 = start_playing(p2)
        wait_art_ready(fr2)
        errs2.clear()
        p2.wait_for_timeout(450)
        p2.screenshot(path=str(OUT_DIR / '04-desktop-entry.png'))
        assert not errs2, errs2
        report['desktopErrors'] = errs2
        ctx2.close()

        browser.close()

    report['ok'] = True
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print('ALL ZABUZA 6-SKILL 2.5D CHECKS PASSED!')


if __name__ == '__main__':
    main()
