/* Neji Hyuga (dex 30023) v2 — Authentic Shippuden Hyuga Gentle Fist & Eight Trigrams Combat System.
 *
 * Designed from canon Naruto Shippuden + Ultimate Ninja Storm / Naruto Mobile reference:
 *   Lv.1 naruto-neji             (neji-gentle-fist)  : Close-range Gentle Fist (Shotei) rapid palm thrusts injecting chakra into tenketsu -> 3 stacks trigger Tenketsu Seal Burst!
 *   Lv.2 naruto-neji-air-palm    (neji-air-palm)     : Eight Trigrams Air Palm (Hakke Kusho) pure compressed air-pressure cannon (top-down 2.5D, long piercing line) + 2 tenketsu stacks!
 *   Lv.3 naruto-neji-rotation    (neji-rotation)     : Eight Trigrams Palm Rotation (Hakkeshō Kaiten) 3D hemispherical spinning dome — 65% DR, REFLECTS enemy projectiles back at enemies, magnetizes XP!
 *   Lv.4 naruto-neji-byakugan    (neji-byakugan)     : Pure Canon Byakugan (NO fake sky spears!) — 360-degree vision ring, crit +18%..+42%, bonus vulnerability on sealed enemies, auto-seals nearby threats, Lv.3 lethal-save Extreme Rotation!
 *   Lv.5 naruto-neji-vacuum-wall (neji-vacuum-wall)  : Eight Trigrams Hazan Strike (Hakke Hasangeki) — massive heavy chakra-palm shockwave blasting hordes & detonating all sealed tenketsu!
 *   Lv.6 naruto-neji-64palms     (neji-64palms)      : Eight Trigrams 64 Palms (Lv.5 -> 128 Palms) — flat 2.5D ground Bagua seal, Neji high-speed afterimage dash strikes ("2! 4! 8! 16! 32! 64!"), colossal climax shockwave!
 */
(() => {
  'use strict';
  if (!window.G || !G.Combat || G.NarutoNeji) return;

  const DEX = 30023;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'neji-gentle-fist',
    'neji-air-palm',
    'neji-rotation',
    'neji-byakugan',
    'neji-vacuum-wall',
    'neji-64palms',
    'neji-air-wall',
    'neji-fire-rotation',
    'neji-thunder-rotation',
    'neji-kaiten-expand',
    'neji-kaiten-extend',
    'neji-auto-kaiten',
  ]);

  const states = new Map();
  let serial = 0;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const alive = a => !!a && !a.dead && a.hp > 0;
  const valid = a => alive(a) && (a === G.Game.player || !!G.SelfClones?.isActor?.(a)) && (a.mon?.dex ?? a.dex) === DEX;
  const isSelfClone = a => !!G.SelfClones?.isActor?.(a);
  const rank = m => clamp(Math.floor(m?.lvl || 1), 1, 5);
  const isBossEnemy = e => !!(e && (e.boss || e.legend || e.judge));
  const isStrongEnemy = e => !!(e && (e.boss || e.legend || e.judge || e.elite));
  const targetable = e => alive(e) && !e.friendly && e.behavior !== 'thief';
  const moveByMode = (a, mode) => a?.moves?.find(m => m.digiMode === mode) || null;
  const supports = m => MODES.has(typeof m === 'string' ? m : m?.digiMode);
  const epoch = () => G.CombatPulse?.epoch;

  function clearPath(ax, ay, bx, by, r = 1, target = null) {
    if (G.World?.projectilePathClear) {
      return G.World.projectilePathClear(ax, ay, bx, by, target, { radius: r, spacing: 6, includeStart: false });
    }
    return !G.World?.isWall?.(bx, by);
  }

  function stateLegal(s) {
    const gs = G.Game?.state;
    return !!s && states.get(s.owner) === s && valid(s.owner) &&
      s.world === G.World && s.epoch === epoch() && gs !== 'over' && gs !== 'ui';
  }

  function removeByakuganBuffs(s) {
    if (!s) return;
    if (s.spdApplied && s.owner && Number.isFinite(s.owner.spdMul)) {
      s.owner.spdMul = Math.max(0.2, s.owner.spdMul - s.spdApplied);
      s.spdApplied = 0;
    }
    if (s.critApplied && s.owner && Number.isFinite(s.owner.critChance)) {
      s.owner.critChance = Math.max(0, s.owner.critChance - s.critApplied);
      s.critApplied = 0;
    }
  }

  function clear(owner) {
    if (owner) {
      const s = states.get(owner);
      if (s) removeByakuganBuffs(s);
      states.delete(owner);
      return;
    }
    for (const s of states.values()) removeByakuganBuffs(s);
    states.clear();
  }

  function stateFor(owner) {
    if (!valid(owner)) return null;
    let s = states.get(owner);
    if (s && (s.world !== G.World || s.epoch !== epoch())) {
      removeByakuganBuffs(s);
      states.delete(owner);
      s = null;
    }
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, moving: false,
        cooldowns: { gentle: 0.30, airPalm: 1.0, rotation: 2.2, fireRotation: 2.8, thunderRotation: 3.4, vacuum: 3.6, palms64: 5.0, airWall: 4.5 },
        kaitenGap: 0, autoKaitenGap: 0,
        pose: null,
        gentleQueue: [],  // Rapid close-range Gentle Fist palm combo beats!
        airPalmQueue: [], // Close-range 3-hit Air Palm combo beats (usable while moving, no long-range projectile!)
        shots: [],        // Air Palm, Hazan Strike, Fire/Thunder Rotation shots + reflected bullets
        bursts: [],       // Tenketsu Seal Burst & 64-Palm Finisher ground-plane shockwaves
        afterimages: [],  // High-speed Neji white-kimono dash afterimages during 64/128 Palms!
        dashLines: [],    // High-speed chakra dash trails connecting Neji's 64-Palm strikes!
        airWalls: [],     // Lv.9 Eight Trigrams Vacuum Wall Palm (symmetrical crushing chakra walls!)
        fireRings: [],    // Fire Release: Kaiten lingering ground Bagua flame rings!
        burns: new Map(), // enemy -> { dps, until, nextTick, moveId }
        paralyses: new Map(), // enemy -> { until, bossImmUntil }
        lightningBolts: [], // Thunder Release: Kaiten chain lightning bolts & sky thunder strikes!
        scanRings: [],    // Byakugan 360-degree emerald/lavender sonar scan rings
        chainArcs: [],    // Byakugan Tenketsu chain rupture arcs between sealed enemies
        pillars: [],      // 8-direction trigram light pillars during 64/128 Palms deploy & climax
        execFx: [],       // Instant Gentle Fist Execution slash/flash effects
        palmArcs: [],     // Crisp close-range melee Gentle Fist palm-slash arcs in front of Neji!
        comboNums: [],    // Lightweight high-FPS rapid 64/128-hit damage number cascade!
        execCd: 1.5,
        lastHealAt: -99,
        marks: new Map(), // enemy -> { stacks, until }
        rotation: null,   // Active 3D Kaiten hemispherical dome
        domain: null,     // Active 64/128 Palms flat 2.5D Bagua domain
        byakugan: { active: false, lastLvl: 0, dmgMul: 1, sealedBonus: 0, scanT: 1.4, saveUsed: false },
        kaitenExpand: { active: false, lastLvl: 0, sizeMul: 1, growBonus: 0, chargeStep: 0.042, chargeCap: 12, durBonus: 0 },
        kaitenExtend: { active: false, lastLvl: 0, durAdd: 0, extraTicks: 0, ringAdd: 0 },
        autoKaiten: { active: false, lastLvl: 0, charges: 0, maxCharges: 0, regenT: 0, regenSec: 10 },
        spdApplied: 0,
        critApplied: 0,
        invulnUntil: 0,
        darkSky: null,
        particles: [],
        lastSfxAt: new Map(),
      };
      states.set(owner, s);
    }
    return s;
  }

  function playSfxThrottled(s, name, minGap = 0.22) {
    const last = s.lastSfxAt.get(name) ?? -99;
    if (s.clock - last < minGap) return;
    s.lastSfxAt.set(name, s.clock);
    if (G.SFX?.[name]) G.SFX[name]();
  }

  function kaitenExpandStats(a) {
    const mExp = moveByMode(a, 'neji-kaiten-expand');
    if (!mExp) {
      return { active: false, L: 0, Q: 0, sizeMul: 1, growBonus: 0, chargeStep: 0.042, chargeCap: 12, durBonus: 0 };
    }
    const L = rank(mExp);
    const Q = Math.max(0, Math.min(20, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const baseMul = [1.20, 1.35, 1.50, 1.65, 1.85][L - 1];
    const qBonus = Math.min(0.35, Q * 0.07);
    return {
      active: true, L, Q,
      sizeMul: baseMul + qBonus,
      growBonus: [0.08, 0.11, 0.14, 0.17, 0.20][L - 1],
      chargeStep: 0.032 + L * 0.005,
      chargeCap: 8 + L * 2,
      durBonus: 0,
    };
  }

  function kaitenExtendStats(a) {
    const mExt = moveByMode(a, 'neji-kaiten-extend');
    if (!mExt) {
      return { active: false, L: 0, Q: 0, durAdd: 0, extraTicks: 0, ringAdd: 0 };
    }
    const L = rank(mExt);
    const Q = Math.max(0, Math.min(20, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const baseAdd = [0.35, 0.60, 0.85, 1.10, 1.40][L - 1];
    const qAdd = Math.min(0.60, Q * 0.10);
    const durAdd = Number((baseAdd + qAdd).toFixed(2));
    return {
      active: true, L, Q,
      durAdd,
      extraTicks: Math.max(1, Math.round(durAdd / 0.42)),
      ringAdd: Number((durAdd * 0.55).toFixed(2)),
    };
  }

  function autoKaitenStats(a) {
    const mAuto = moveByMode(a, 'neji-auto-kaiten');
    if (!mAuto) {
      return { active: false, L: 0, Q: 0, maxCharges: 0, regenSec: 10, duration: 1.0 };
    }
    const L = rank(mAuto);
    const Q = Math.max(0, Math.min(20, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const cdMul = a?.cdMul ?? 1;
    const maxCharges = Math.min(5, L + Q);
    const regenSec = Math.max(7.5, Number(((10.0 - (L - 1) * 0.4) * cdMul).toFixed(2)));
    const ext = kaitenExtendStats(a);
    const duration = Math.min(1.25, Number((0.85 + ext.durAdd * 0.15).toFixed(2)));
    return { active: true, L, Q, maxCharges, regenSec, duration };
  }

  function hasIncomingProjectileThreat(owner) {
    const projAll = G.Projectiles?.all?.();
    if (!projAll || !projAll.length) return false;
    const or = owner.r || 12;
    for (const b of projAll) {
      if (!b || b.friendly !== false || b.unblockable || b.guardUnblockable || b.uninterceptable ||
          b.hazard || b.laser || b.beam || b.ground || b.orb) continue;
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
      const br = Math.max(0, b.r || 6);
      const d = dist(owner.x, owner.y, b.x, b.y);
      if (d <= or + br + 24) return true;
      if (d > 155) continue;
      const vx = b.vx || 0, vy = b.vy || 0;
      const v2 = vx * vx + vy * vy;
      if (v2 > 1) {
        const rx = owner.x - b.x, ry = owner.y - b.y;
        const dot = rx * vx + ry * vy;
        if (dot > 0) {
          const tClosest = clamp(dot / v2, 0, 0.30);
          const cx = b.x + vx * tClosest, cy = b.y + vy * tClosest;
          if (dist(cx, cy, owner.x, owner.y) <= or + br + 22) return true;
        }
      }
    }
    return false;
  }

  function syncAutoKaiten(s, mAuto, dt) {
    if (!mAuto) return;
    const ak = autoKaitenStats(s.owner);
    const stateAK = s.autoKaiten;
    const prevLvl = stateAK.lastLvl;
    stateAK.active = ak.active;
    stateAK.maxCharges = ak.maxCharges;
    stateAK.regenSec = ak.regenSec;
    mAuto.t = 0;
    if (prevLvl === 0 && ak.L > 0) {
      stateAK.lastLvl = ak.L;
      stateAK.charges = ak.maxCharges;
      stateAK.regenT = 0;
      if (G.FX?.dmgText && !isSelfClone(s.owner)) {
        G.FX.dmgText(s.owner.x, s.owner.y - 76, `自動回天系統就緒！（${stateAK.charges}/${stateAK.maxCharges}）`, '#38bdf8');
      }
      playSfxThrottled(s, 'level', 0.3);
      return;
    }
    if (ak.L > prevLvl) {
      stateAK.lastLvl = ak.L;
      stateAK.charges = Math.min(ak.maxCharges, stateAK.charges + (ak.L - prevLvl));
      if (G.FX?.dmgText && !isSelfClone(s.owner)) {
        G.FX.dmgText(s.owner.x, s.owner.y - 76, `自動回天上限 ${stateAK.maxCharges} 張！`, '#38bdf8');
      }
      playSfxThrottled(s, 'level', 0.3);
    }
    if (stateAK.charges > ak.maxCharges) stateAK.charges = ak.maxCharges;
    if (stateAK.charges < ak.maxCharges) {
      if (dt > 0) {
        stateAK.regenT += dt;
        while (stateAK.regenT >= ak.regenSec && stateAK.charges < ak.maxCharges) {
          stateAK.regenT -= ak.regenSec;
          stateAK.charges++;
          spawnSpark(s, s.owner.x, s.owner.y - 16, '#7dd3fc', 6);
          if (G.FX?.dmgText && !isSelfClone(s.owner)) {
            G.FX.dmgText(s.owner.x, s.owner.y - 64, `回天卡 +1（${stateAK.charges}/${ak.maxCharges}）`, '#7dd3fc');
          }
        }
      }
    } else {
      stateAK.regenT = 0;
    }
  }

  function castAutoKaiten(s, mAuto) {
    if (s.rotation || s.autoKaitenGap > 0 || s.autoKaiten.charges < 1) return false;
    const ak = autoKaitenStats(s.owner);
    s.autoKaiten.charges = Math.max(0, s.autoKaiten.charges - 1);
    const rotMove = moveByMode(s.owner, 'neji-rotation');
    const baseP = profile(s.owner, rotMove || 'neji-rotation');
    const dur = ak.duration;
    const autoR = Math.min(155, baseP.radius);
    const ticks = Math.max(3, Math.round(dur / 0.34));
    s.rotation = {
      m: rotMove || mAuto,
      p: { ...baseP, duration: dur, ticks, radius: autoR, dr: 0.35 },
      age: 0, ttl: dur, baseRadius: autoR, radius: autoR, charge: 0,
      tickInterval: dur / Math.max(3, ticks), nextTick: 0.05,
      isSave: false, isFire: false, isThunder: false, isAuto: true,
      captured: [], lastCaptureTxtAt: -99,
    };
    setPose(s, 'rotation', dur, 0);
    if (G.FX?.dmgText && !isSelfClone(s.owner)) {
      G.FX.dmgText(s.owner.x, s.owner.y - 68, `自動回天！（剩 ${s.autoKaiten.charges}/${s.autoKaiten.maxCharges}）`, '#38bdf8');
    }
    spawnSpark(s, s.owner.x, s.owner.y, '#7dd3fc', 8);
    playSfxThrottled(s, 'boom', 0.16);
    return true;
  }

  function computeRotationRadius(rot) {
    const growFrac = clamp(rot.age / Math.max(0.1, rot.ttl), 0, 1);
    const dynamicGrow = 1 + growFrac * (rot.p.growBonus || 0);
    const chargeStep = rot.p.chargeStep || 0.042;
    const cap = rot.isAuto ? 175 : 260;
    return Math.min(cap, rot.baseRadius * dynamicGrow * (1 + rot.charge * chargeStep));
  }

  function profile(a, m) {
    const L = rank(m);
    const Q = Math.max(0, Math.min(20, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const atk = a?.atk ?? 1;
    const cdMul = a?.cdMul ?? 1;
    const mode = typeof m === 'string' ? m : (m?.digiMode || 'neji-gentle-fist');

    if (mode === 'neji-gentle-fist') {
      const count = Math.min(12, 1 + L + Q); // Lv.1..5 => 2..6 rapid close-range palms (+Q +1 up to 12)
      return {
        kind: 'gentle', L, Q, count,
        cd: Math.max(1.15, (2.25 - (L - 1) * 0.12) * cdMul),
        dmg: [25, 35, 48, 65, 88][L - 1] * atk,
        popDmg: [54, 78, 112, 155, 210][L - 1] * atk,
        range: 165, // Authentic close-range Gentle Fist!
      };
    }
    if (mode === 'neji-air-palm') {
      const count = Math.min(8, 3 + Q); // Close-range 3-hit combo (+Q direct +1 hit up to 8)
      return {
        kind: 'airPalm', L, Q, count,
        cd: Math.max(2.6, (4.6 - (L - 1) * 0.24) * cdMul),
        dmg: [56, 72, 92, 118, 150][L - 1] * atk,
        range: 170, // Strictly close-range!
      };
    }
    if (mode === 'neji-kaiten-expand') {
      const exp = kaitenExpandStats(a);
      return {
        kind: 'kaitenExpand', cd: 0,
        ...exp,
        L: rank(m),
        Q,
      };
    }
    if (mode === 'neji-kaiten-extend') {
      const ext = kaitenExtendStats(a);
      return {
        kind: 'kaitenExtend', cd: 0,
        ...ext,
        L: rank(m),
        Q,
      };
    }
    if (mode === 'neji-auto-kaiten') {
      const ak = autoKaitenStats(a);
      return {
        kind: 'autoKaiten', cd: 0,
        ...ak,
        L: rank(m),
        Q,
      };
    }
    if (mode === 'neji-rotation') {
      const exp = kaitenExpandStats(a);
      const ext = kaitenExtendStats(a);
      const ticks = Math.min(16, [4, 5, 5, 6, 7][L - 1] + Q + ext.extraTicks);
      return {
        kind: 'rotation', L, Q, ticks,
        cd: Math.max(12.0, (23.0 - (L - 1) * 0.90) * cdMul),
        duration: Math.min(3.6, [1.35, 1.50, 1.65, 1.80, 1.95][L - 1] + ext.durAdd),
        radius: Math.min(220, Math.round([78, 86, 94, 102, 112][L - 1] * exp.sizeMul)),
        tickDmg: [26, 33, 42, 52, 66][L - 1] * atk,
        dr: 0.45,
        expandMul: exp.sizeMul, growBonus: exp.growBonus, chargeStep: exp.chargeStep, chargeCap: exp.chargeCap,
      };
    }
    if (mode === 'neji-fire-rotation') {
      const exp = kaitenExpandStats(a);
      const ext = kaitenExtendStats(a);
      const ticks = Math.min(16, [4, 5, 5, 6, 7][L - 1] + Q + ext.extraTicks);
      return {
        kind: 'fireRotation', L, Q, ticks,
        cd: Math.max(14.4, (24.4 - (L - 1) * 0.90) * cdMul),
        duration: Math.min(3.6, [1.40, 1.55, 1.70, 1.85, 2.00][L - 1] + ext.durAdd),
        radius: Math.min(220, Math.round([88, 98, 108, 118, 128][L - 1] * exp.sizeMul)),
        tickDmg: [6, 7, 9, 12, 15][L - 1] * atk,
        burnDps: [14, 19, 24, 31, 40][L - 1] * atk,
        burnDur: 5.0,
        ringLife: [2.8, 3.1, 3.4, 3.7, 4.0][L - 1] + ext.ringAdd,
        dr: 0,
        expandMul: exp.sizeMul, growBonus: exp.growBonus, chargeStep: exp.chargeStep, chargeCap: exp.chargeCap,
      };
    }
    if (mode === 'neji-thunder-rotation') {
      const exp = kaitenExpandStats(a);
      const ext = kaitenExtendStats(a);
      const ticks = Math.min(16, [4, 5, 5, 6, 7][L - 1] + Q + ext.extraTicks);
      return {
        kind: 'thunderRotation', L, Q, ticks,
        cd: Math.max(15.2, (26.0 - (L - 1) * 0.96) * cdMul),
        duration: Math.min(3.6, [1.40, 1.55, 1.70, 1.85, 2.00][L - 1] + ext.durAdd),
        radius: Math.min(220, Math.round([92, 102, 112, 122, 134][L - 1] * exp.sizeMul)),
        tickDmg: [4, 5, 6, 8, 10][L - 1] * atk,
        paralyzeDur: 3.0,
        dr: 0,
        expandMul: exp.sizeMul, growBonus: exp.growBonus, chargeStep: exp.chargeStep, chargeCap: exp.chargeCap,
      };
    }
    if (mode === 'neji-byakugan') {
      const targets = Math.min(10, [3, 4, 5, 6, 7][L - 1] + Q);
      return {
        kind: 'byakugan', L, Q, targets,
        cd: 0,
        dmgMul: [1.08, 1.14, 1.20, 1.27, 1.35][L - 1],
        sealedBonus: [0.18, 0.24, 0.30, 0.36, 0.42][L - 1], // Extra damage vs Tenketsu-marked enemies!
        critBonus: [0.18, 0.24, 0.30, 0.36, 0.42][L - 1],
        speedBonus: [0.10, 0.13, 0.16, 0.19, 0.22][L - 1],
        scanCd: Math.max(2.4, 4.0 - (L - 1) * 0.25),
        unlocksSave: L >= 3,
      };
    }
    if (mode === 'neji-vacuum-wall') {
      // Eight Trigrams Hazan Strike (八卦破山擊)
      const count = Math.min(5, [1, 1, 2, 2, 2][L - 1] + Q);
      return {
        kind: 'vacuum', L, Q, count,
        cd: Math.max(5.2, (9.4 - (L - 1) * 0.40) * cdMul),
        dmg: [195, 250, 320, 400, 500][L - 1] * atk,
        width: [128, 144, 160, 178, 196][L - 1],
        range: 420,
      };
    }
    if (mode === 'neji-air-wall') {
      // Lv.7 Eight Trigrams Vacuum Wall Palm (八卦・空壁掌 — Symmetrical Dual/Quad Crushing Chakra Walls!)
      const pairs = Math.min(3, (L >= 3 ? 2 : 1) + Q);
      return {
        kind: 'airWall', L, Q, pairs,
        cd: Math.max(7.2, (12.8 - (L - 1) * 0.60) * cdMul),
        wallDmg: [105, 135, 172, 218, 275][L - 1] * atk,
        crushDmg: [260, 335, 425, 535, 670][L - 1] * atk,
        radius: [155, 168, 182, 195, 210][L - 1],
        range: 430,
      };
    }
    // Lv.6 Finisher: Eight Trigrams 64 Palms -> Lv.5 128 Palms!
    return {
      kind: 'palms64', L, Q,
      is128: L >= 5,
      cd: Math.max(14.5, (21.5 - (L - 1) * 0.75) * cdMul),
      radius: [266, 290, 315, 343, 374][L - 1],
      beatDmg: [13, 18, 23, 30, 38][L - 1] * atk,
      finisherDmg: [1120, 1450, 1860, 2350, 2940][L - 1] * atk,
      range: 310,
    };
  }

  function enemiesIn(x, y, r) {
    return [...new Set(G.EnemyMgr.queryCircle(x, y, r))]
      .filter(e => targetable(e) && dist(x, y, e.x, e.y) <= r + (e.r || 12));
  }

  function densestCluster(owner, range, clusterR = 135) {
    const list = enemiesIn(owner.x, owner.y, range).filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e));
    if (!list.length) return null;
    let best = list[0], bestScore = -1;
    for (const e of list) {
      let sc = isStrongEnemy(e) ? 3 : 1;
      for (const o of list) if (dist(e.x, e.y, o.x, o.y) <= clusterR) sc += 1;
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return best;
  }

  function pushParticle(s, p) {
    const cap = (G.Settings?.fx ?? 1) <= 0 ? 80 : 220;
    if (s.particles.length >= cap) s.particles.shift();
    s.particles.push(p);
  }

  function spawnSpark(s, x, y, col = '#7dd3fc', n = 5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, spd = 55 + Math.random() * 95;
      pushParticle(s, {
        x, y: y - 14, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        r: 2.4 + Math.random() * 2, age: 0, life: 0.24 + Math.random() * 0.14, color: col,
      });
    }
  }

  function setPose(s, kind, duration, aim) {
    s.pose = { kind, age: 0, duration, aim };
  }

  function magnetGems(s, cx, cy, r) {
    const gems = G.Drops?.all?.() || G.Game?.drops || G.Game?.gems || [];
    for (const g of gems) {
      if (!g || g.dead) continue;
      if (dist(cx, cy, g.x, g.y) <= r) { g.magnet = true; g.target = s.owner; }
    }
  }

  function deal(s, enemy, rawDmg, type, knock, srcX, srcY, moveId, color = '#7dd3fc') {
    if (!stateLegal(s) || !targetable(enemy)) return 0;
    const owner = s.owner;
    const boss = isBossEnemy(enemy);
    const strong = isStrongEnemy(enemy);
    const byaMul = s.byakugan.active ? s.byakugan.dmgMul : 1;
    const mk = s.marks.get(enemy);
    const sealedMul = (s.byakugan.active && mk && mk.until > s.clock) ? (1 + s.byakugan.sealedBonus * (boss ? 0.35 : 1)) : 1;
    // Standard 10s-20s first-boss TTK scaling while keeping 100% full horde-clearing dopamine!
    const bossScale = boss
      ? (moveId === 'naruto-neji-64palms' ? 0.31 : (moveId === 'naruto-neji-fire-rotation' || moveId === 'naruto-neji-thunder-rotation') ? 0.34 : (moveId === 'naruto-neji-vacuum-wall' || moveId === 'naruto-neji-air-palm') ? 0.38 : 0.42)
      : (strong ? 0.72 : 1);
    const typeK = G.Types?.mult ? G.Types.mult(type, enemy.types) : 1;
    const weatherK = G.Weather?.mult ? G.Weather.mult(type) : 1;
    // Martial-Arts Close-Combat Mastery: +15% bonus damage when striking enemies within melee range (<=165px)!
    const meleeMul = dist(owner.x, owner.y, enemy.x, enemy.y) <= 165 ? 1.15 : 1;
    const crit = owner.critChance > 0 && Math.random() < owner.critChance;
    const dmg = rawDmg * bossScale * byaMul * sealedMul * meleeMul * typeK * weatherK * (crit ? 1.5 : 1);
    if (!Number.isFinite(dmg) || dmg <= 0) return 0;
    const dx = enemy.x - srcX, dy = enemy.y - srcY;
    const k = strong ? Math.min(22, knock * 0.25) : knock;
    enemy.hurt(dmg, color, dx, dy, k, crit ? 'crit' : G.Types?.label?.(typeK), owner, moveId);
    owner.onDealt?.(dmg);
    owner.dmgDealt = (owner.dmgDealt || 0) + dmg;
    G.DamageSplash?.hit?.(owner, enemy, dmg, color, moveId);
    return dmg;
  }

  // Tenketsu Resonance: 3 stacks -> Tenketsu Seal Burst (internal chakra rupture + Byakugan meridian chain!)
  function addTenketsu(s, enemy, stacks = 1, moveId = 'naruto-neji', allowChain = true) {
    if (!targetable(enemy)) return;
    const cur = s.marks.get(enemy) || { stacks: 0, until: 0 };
    const nextStacks = (cur.until > s.clock ? cur.stacks : 0) + stacks;
    if (nextStacks >= 3) {
      s.marks.delete(enemy);
      const mGentle = moveByMode(s.owner, 'neji-gentle-fist');
      const popDmg = mGentle ? profile(s.owner, mGentle).popDmg : 100 * (s.owner.atk || 1);
      s.bursts.push({ x: enemy.x, y: enemy.y, size: 84, age: 0, life: 0.30, key: 'finalBurst' });
      const around = enemiesIn(enemy.x, enemy.y, 92);
      for (const e of around) {
        deal(s, e, popDmg, 'fighting', 65, enemy.x, enemy.y, moveId, '#38bdf8');
        if (e.applySlow) e.applySlow(isStrongEnemy(e) ? 0.30 : 0.85, 1.0);
      }
      // Balanced combat tension: Tenketsu burst no longer grants free full-run sustain (Kaiten 65% DR & Lv.3 Byakugan save handle defense!)
      // Byakugan Meridian Chain: rupture arcs to nearest neighbor within 155px!
      if (allowChain && s.byakugan.active) {
        const nextTgt = enemiesIn(enemy.x, enemy.y, 155)
          .filter(e => e !== enemy && targetable(e))
          .sort((a, b) => dist(enemy.x, enemy.y, a.x, a.y) - dist(enemy.x, enemy.y, b.x, b.y))[0];
        if (nextTgt) {
          s.chainArcs.push({ x1: enemy.x, y1: enemy.y - 12, x2: nextTgt.x, y2: nextTgt.y - 12, age: 0, life: 0.34 });
          deal(s, nextTgt, popDmg * 0.58, 'psychic', 45, enemy.x, enemy.y, moveId, '#c4b5fd');
          addTenketsu(s, nextTgt, 2, moveId, false);
        }
      }
      spawnSpark(s, enemy.x, enemy.y, '#e0f2fe', 7);
      playSfxThrottled(s, 'hit', 0.14);
    } else {
      s.marks.set(enemy, { stacks: nextStacks, until: s.clock + 6.5 });
    }
  }

  // --- Skill 1: Authentic Close-Range Gentle Fist Rapid Palm Strikes (Shotei) ---
  function castGentle(s, m) {
    const p = profile(s.owner, m);
    const near = enemiesIn(s.owner.x, s.owner.y, p.range + 45)
      .filter(e => clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e))
      .sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    if (!near.length) return false;
    const baseAim = Math.atan2(near[0].y - s.owner.y, near[0].x - s.owner.x);
    setPose(s, 'gentle', Math.min(0.65, 0.18 + p.count * 0.05), baseAim);
    for (let i = 0; i < p.count; i++) {
      s.gentleQueue.push({ m, p, delay: i * 0.065, idx: i });
    }
    playSfxThrottled(s, 'hit', 0.18);
    return true;
  }

  // --- Skill 2: Eight Trigrams Air Palm (Close-Range 3-Hit Combo usable while moving, NO long-range projectile!) ---
  function castAirPalm(s, m) {
    const p = profile(s.owner, m);
    const near = enemiesIn(s.owner.x, s.owner.y, p.range)
      .filter(e => clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e))
      .sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    if (!near.length) return false;
    const baseAim = Math.atan2(near[0].y - s.owner.y, near[0].x - s.owner.x);
    setPose(s, 'airPalm', Math.min(0.55, 0.16 + p.count * 0.11), baseAim);
    for (let i = 0; i < p.count; i++) {
      s.airPalmQueue.push({ m, p, delay: i * 0.115, idx: i, total: p.count, aim: baseAim });
    }
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 60, '八卦空掌・三連！', '#bae6fd');
    playSfxThrottled(s, 'hit', 0.16);
    return true;
  }

  function applyBurn(s, enemy, dps, duration = 5.0, moveId = 'naruto-neji-fire-rotation') {
    if (!targetable(enemy) || dps <= 0) return;
    const prev = s.burns.get(enemy);
    s.burns.set(enemy, {
      dps: Math.max(prev?.dps || 0, dps),
      until: Math.max(prev?.until || 0, s.clock + duration),
      nextTick: prev ? Math.min(prev.nextTick, 0.40) : 0.40,
      moveId,
    });
  }

  function applyParalyze(s, enemy, duration = 3.0) {
    if (!targetable(enemy) || duration <= 0) return;
    const prev = s.paralyses.get(enemy);
    if (isBossEnemy(enemy)) {
      enemy.applySlow?.(0.50, duration);
      if (!prev || !prev.bossImmUntil || prev.bossImmUntil <= s.clock) {
        const bossDur = Math.min(1.5, duration * 0.5);
        s.paralyses.set(enemy, { until: s.clock + bossDur, bossImmUntil: s.clock + bossDur + 2.5 });
        enemy.kx = 0; enemy.ky = 0;
      }
      return;
    }
    s.paralyses.set(enemy, { until: Math.max(prev?.until || 0, s.clock + duration), bossImmUntil: 0 });
    enemy.kx = 0; enemy.ky = 0;
    enemy.applySlow?.(0.85, duration);
  }

  function stopped(e) {
    if (!targetable(e)) return false;
    for (const s of states.values()) {
      if (!stateLegal(s) || s.owner.frozen) continue;
      const pr = s.paralyses.get(e);
      if (pr && pr.until > s.clock) return true;
    }
    return false;
  }

  // --- Skill 3: Eight Trigrams Palm Rotation (Charged 3D Dome: Captures Projectiles -> Releases All Outward at End!) ---
  function castRotation(s, m, isSave = false) {
    if (s.rotation && !isSave) return false;
    if (s.rotation && isSave && s.rotation.captured?.length) {
      releaseCapturedBullets(s, s.rotation);
    }
    const p = (isSave && m?.digiMode !== 'neji-rotation')
      ? profile(s.owner, 'neji-rotation')
      : profile(s.owner, m);
    if (!isSave && !enemiesIn(s.owner.x, s.owner.y, p.radius + 75).length) return false;
    const dur = isSave ? Math.min(4.2, p.duration * 1.25) : p.duration;
    const baseR = isSave ? Math.min(240, p.radius * 1.15) : p.radius;
    s.rotation = {
      m, p, age: 0, ttl: dur, baseRadius: baseR, radius: baseR, charge: isSave ? 6 : 0,
      tickInterval: dur / Math.max(3, p.ticks), nextTick: 0.05, isSave, isFire: false,
      captured: [], lastCaptureTxtAt: -99,
    };
    setPose(s, 'rotation', dur, 0);
    if (isSave) s.invulnUntil = Math.max(s.invulnUntil, s.clock + 1.4);
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 66, isSave ? '極限・八卦掌回天！！' : '八卦掌・回天！', '#7dd3fc');
    playSfxThrottled(s, 'boom', 0.25);
    return true;
  }

  // --- Skill 3b: Fire Release: Palm Rotation (火遁・回天 — Blazing 3D Flame Dome + Capture & Burst + Lingering Flame Ring!) ---
  function castFireRotation(s, m) {
    if (s.rotation) return false;
    const p = profile(s.owner, m);
    if (!enemiesIn(s.owner.x, s.owner.y, p.radius + 95).length) return false;
    // Blazing overdrive cost: burns 8% max HP when above 35% HP (never lethal) in exchange for overwhelming flame output!
    if (s.owner.maxHp > 0 && s.owner.hp > s.owner.maxHp * 0.35) {
      s.owner.hp = Math.max(Math.ceil(s.owner.maxHp * 0.30), s.owner.hp - s.owner.maxHp * 0.08);
    }
    s.rotation = {
      m, p, age: 0, ttl: p.duration, baseRadius: p.radius, radius: p.radius, charge: 0,
      tickInterval: p.duration / Math.max(3, p.ticks), nextTick: 0.05, isSave: false, isFire: true,
      captured: [], lastCaptureTxtAt: -99,
    };
    setPose(s, 'rotation', p.duration, 0);
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 68, '火遁・回天！！', '#fb923c');
    spawnSpark(s, s.owner.x, s.owner.y, '#f97316', 14);
    playSfxThrottled(s, 'boom', 0.22);
    return true;
  }

  // --- Skill 3c: Lightning Release: Palm Rotation (雷遁・回天 — High-Voltage 3D Plasma Dome + Capture & Thunder Burst!) ---
  function castThunderRotation(s, m) {
    if (s.rotation) return false;
    const p = profile(s.owner, m);
    if (!enemiesIn(s.owner.x, s.owner.y, p.radius + 145).length) return false;
    if (s.owner.maxHp > 0 && s.owner.hp > s.owner.maxHp * 0.35) {
      s.owner.hp = Math.max(Math.ceil(s.owner.maxHp * 0.30), s.owner.hp - s.owner.maxHp * 0.06);
    }
    s.rotation = {
      m, p, age: 0, ttl: p.duration, baseRadius: p.radius, radius: p.radius, charge: 0,
      tickInterval: p.duration / Math.max(3, p.ticks), nextTick: 0.05, isSave: false, isFire: false, isThunder: true,
      captured: [], lastCaptureTxtAt: -99,
    };
    setPose(s, 'rotation', p.duration, 0);
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 68, '雷遁・回天！！', '#a78bfa');
    spawnSpark(s, s.owner.x, s.owner.y, '#60a5fa', 12);
    spawnSpark(s, s.owner.x, s.owner.y, '#c084fc', 8);
    playSfxThrottled(s, 'boom', 0.22);
    return true;
  }

  function pushLightningBolt(s, x1, y1, x2, y2, sky = false) {
    const segs = sky ? 7 : 5;
    const pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const jit = sky ? 16 : 12;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * jit * 2,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * jit * 1.4,
      });
    }
    pts.push({ x: x2, y: y2 });
    s.lightningBolts.push({ pts, age: 0, life: sky ? 0.36 : 0.24, sky });
  }

  // --- Skill 4: Pure Canon Byakugan (360-degree Tenketsu Vision + Weakness Sealing, NO fake sky spears!) ---
  function syncByakugan(s, m) {
    const p = profile(s.owner, m);
    const firstLearn = s.byakugan.lastLvl === 0;
    s.byakugan.active = true;
    s.byakugan.lastLvl = p.L;
    s.byakugan.dmgMul = p.dmgMul;
    s.byakugan.sealedBonus = p.sealedBonus;
    if (s.spdApplied !== p.speedBonus || s.critApplied !== p.critBonus) {
      removeByakuganBuffs(s);
      if (Number.isFinite(s.owner.spdMul)) { s.owner.spdMul += p.speedBonus; s.spdApplied = p.speedBonus; }
      if (Number.isFinite(s.owner.critChance)) { s.owner.critChance += p.critBonus; s.critApplied = p.critBonus; }
    }
    if (firstLearn) {
      setPose(s, 'byakugan', 0.45, 0);
      if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 72, '白眼・開！！', '#e0f2fe');
      spawnSpark(s, s.owner.x, s.owner.y, '#e0f2fe', 12);
      playSfxThrottled(s, 'level', 0.35);
    }
  }

  // --- Skill 5: Martial-Arts Dash Combo — Eight Trigrams Hazan Rush (柔拳・破山突進 — High-Speed Melee Dash + Point-Blank Palm Slam!) ---
  function castHazanStrike(s, m) {
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 160);
    if (!tgt) return false;
    const n = p.count;
    let curX = s.owner.x, curY = s.owner.y;
    const pool = enemiesIn(s.owner.x, s.owner.y, p.range).filter(e => clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e));
    const slamTargets = [tgt];
    for (let k = 1; k < n && pool.length > 1; k++) {
      const next = pool.find(e => !slamTargets.includes(e) && dist(slamTargets[slamTargets.length - 1].x, slamTargets[slamTargets.length - 1].y, e.x, e.y) > 70);
      if (next) slamTargets.push(next);
    }
    const baseAim = Math.atan2(tgt.y - curY, tgt.x - curX);
    setPose(s, 'vacuum', 0.44, baseAim);
    for (let i = 0; i < slamTargets.length; i++) {
      const st = slamTargets[i];
      const ang = Math.atan2(st.y - curY, st.x - curX);
      const d = Math.max(40, dist(curX, curY, st.x, st.y));
      // Leave 3 crisp high-speed white-kimono dash afterimages along the melee rush path!
      for (let step = 1; step <= 3; step++) {
        const f = step / 3;
        s.afterimages.push({
          x: curX + (st.x - curX) * f,
          y: curY + (st.y - curY) * f,
          aim: ang, age: 0, life: 0.32 + step * 0.08,
        });
      }
      s.dashLines.push({ x1: curX, y1: curY - 14, x2: st.x, y2: st.y - 14, age: 0, life: 0.44, gold: false });
      // Damage & seal enemies along the rush corridor + point-blank heavy Hazan Palm Slam at destination!
      for (const e of enemiesIn(st.x, st.y, p.width * 0.85)) {
        if (clearPath(st.x, st.y, e.x, e.y, 1, e)) {
          deal(s, e, p.dmg, 'fighting', 225, curX, curY, m.id, '#38bdf8');
          addTenketsu(s, e, 3, m.id);
        }
      }
      s.palmArcs.push({ x: st.x, y: st.y - 12, angle: ang, radius: p.width * 0.78, side: i % 2 === 0 ? 1 : -1, age: 0, life: 0.28, heavy: true });
      s.bursts.push({ x: st.x, y: st.y, size: p.width * 1.15, age: 0, life: 0.36, key: 'vacuumWall', rot: ang });
      spawnSpark(s, st.x, st.y, '#bae6fd', 10);
      curX = st.x; curY = st.y;
    }
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 66, '柔拳・破山突進！', '#38bdf8');
    if (G.FX?.shake) G.FX.shake(4.5, 0.18);
    playSfxThrottled(s, 'boom', 0.22);
    return true;
  }

  // --- Skill 7: Eight Trigrams Vacuum Wall Palm (八卦・空壁掌 — Symmetrical Dual/Quad Crushing Chakra Walls!) ---
  function castAirWall(s, m) {
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 160);
    if (!tgt) return false;
    const baseAim = Math.atan2(tgt.y - s.owner.y, tgt.x - s.owner.x);
    setPose(s, 'vacuum', 0.42, baseAim);
    for (let k = 0; k < p.pairs; k++) {
      const axis = baseAim + (k * Math.PI) / p.pairs;
      s.airWalls.push({
        m, p, cx: tgt.x, cy: tgt.y, axis, radius: p.radius,
        age: 0, clashAt: 0.52, life: 0.88, clashed: false,
        sweepHit: new Set(),
      });
    }
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 68, '八卦・空壁掌！', '#bae6fd');
    playSfxThrottled(s, 'shoot', 0.2);
    return true;
  }

  function spawnBaguaPillars(s, cx, cy, radius, gold = false) {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * TAU;
      s.pillars.push({
        x: cx + Math.cos(ang) * radius * 0.88,
        y: cy + Math.sin(ang) * radius * 0.88 * 0.62,
        age: 0, life: gold ? 0.62 : 0.48, gold,
      });
    }
  }

  // --- Skill 6: Finisher — Eight Trigrams 64 Palms / 128 Palms (Clear Anime Pacing: Deploy -> Accelerating Strikes -> Charge Pause -> Finisher!) ---
  function cast64Palms(s, m) {
    if (s.domain) return false;
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 180);
    if (!tgt) return false;
    // Anchor the Bagua domain around Neji (shifted 30% toward the horde) so Neji stands clearly inside his own seal!
    const cx = s.owner.x + (tgt.x - s.owner.x) * 0.30;
    const cy = s.owner.y + (tgt.y - s.owner.y) * 0.30;
    const beats = p.is128
      ? ['二掌！', '四掌！', '八掌！', '十六掌！', '三十二掌！', '六十四掌！', '一百二十八掌！！']
      : ['二掌！', '四掌！', '八掌！', '十六掌！', '三十二掌！', '六十四掌！！'];
    // Exact canon palm hit counts summing to 64 (or 128 at Lv.5): 2+2+4+8+16+32 = 64!
    const beatHits = p.is128
      ? [2, 2, 4, 8, 16, 32, 64]
      : [2, 2, 4, 8, 16, 32];
    // Authentic anime pacing: clear seal deploy -> slow start -> accelerating rush -> dramatic charge pause -> 32/64 rapid flurry -> colossal final palm!
    const beatTimes = p.is128
      ? [0.44, 0.80, 1.12, 1.40, 1.66, 1.94, 2.48]
      : [0.46, 0.86, 1.22, 1.52, 1.80, 2.34];
    const finalAt = beatTimes[beatTimes.length - 1];
    s.domain = {
      m, p, x: cx, y: cy, radius: p.radius, age: 0,
      beatIdx: 0, beats, beatHits, beatTimes, finalAt,
      chargeStart: beatTimes[beatTimes.length - 2] + 0.22,
      life: finalAt + 1.05,
      hitCount: 0,
      targetHits: p.is128 ? 128 : 64,
      subHits: [],
      stackMap: new Map(), // MapleStory-style stacked rising damage tower per enemy!
      lastDashX: s.owner.x, lastDashY: s.owner.y,
      banner: { text: p.is128 ? '八卦・一百二十八掌' : '八卦・六十四掌', age: 0, isLast: false, step: 0, total: beats.length },
      pulseRing: 0,
    };
    spawnBaguaPillars(s, cx, cy, p.radius, false);
    if (!isSelfClone(s.owner)) s.darkSky = { age: 0, life: s.domain.life * 0.90 };
    setPose(s, 'palms64', s.domain.life * 0.88, 0);
    playSfxThrottled(s, 'level', 0.3);
    return true;
  }

  // Release all projectiles captured on the Kaiten dome simultaneously outward when rotation ends!
  function releaseCapturedBullets(s, rot) {
    const list = rot?.captured;
    if (!list || !list.length) return 0;
    const owner = s.owner;
    const isFire = !!rot.isFire;
    const isThunder = !!rot.isThunder;
    const col = isFire ? '#fb923c' : isThunder ? '#c084fc' : '#fde047';
    const enemies = enemiesIn(owner.x, owner.y, 440);
    const n = list.length;

    for (const cp of list) {
      const sx = owner.x + Math.cos(cp.ang) * rot.radius * 0.92;
      const sy = owner.y + Math.sin(cp.ang) * rot.radius * 0.56 - 10;
      const outAng = cp.ang;
      let aimAng = outAng;
      let bestDist = Infinity;
      for (const e of enemies) {
        const ea = Math.atan2(e.y - sy, e.x - sx);
        const diff = Math.abs(Math.atan2(Math.sin(ea - outAng), Math.cos(ea - outAng)));
        if (diff <= 0.95) {
          const d = dist(sx, sy, e.x, e.y);
          if (d < bestDist) {
            bestDist = d;
            aimAng = ea;
          }
        }
      }
      const spd = Math.max(isThunder ? 480 : 410, (cp.origSpd || 0) * 1.65);
      s.shots.push({
        kind: isFire ? 'fireReflected' : isThunder ? 'thunderReflected' : 'reflected',
        m: rot.m, dmg: (isFire ? 10 : isThunder ? 7 : 56) * (owner.atk || 1),
        x: sx, y: sy, vx: Math.cos(aimAng) * spd, vy: Math.sin(aimAng) * spd,
        angle: aimAng, age: 0, maxAge: 1.15,
        radius: isFire || isThunder ? 30 : 26, size: isFire || isThunder ? 50 : 46,
        pierce: isFire || isThunder ? 3 : 2, knock: isThunder ? 0 : isFire ? 85 : 115,
        tenketsuAdd: 1, isFire, isThunder,
        burnDps: isFire ? (rot?.p?.burnDps || 14 * (owner.atk || 1)) : 0,
        burnDur: isFire ? (rot?.p?.burnDur || 5.0) : 0,
        paralyzeDur: isThunder ? (rot?.p?.paralyzeDur || 3.0) : 0,
        origVis: cp.vis || null, origR: cp.r || 7, origColor: cp.color || '#ff7a9e',
        hitSet: new Set(),
      });
      spawnSpark(s, sx, sy, col, 4);
    }

    s.scanRings.push({ x: owner.x, y: owner.y, maxR: rot.radius * 1.35, age: 0, life: 0.42 });
    s.bursts.push({ x: owner.x, y: owner.y, size: rot.radius * 1.25, age: 0, life: 0.34, key: 'finalBurst' });
    if (G.FX?.dmgText && !isSelfClone(owner)) {
      G.FX.dmgText(
        owner.x, owner.y - 68,
        isFire ? `火遁全彈反彈！×${n}` : isThunder ? `雷遁全彈反彈！×${n}` : `回天全彈反彈！×${n}`,
        col
      );
    }
    if (G.FX?.shake) G.FX.shake(Math.min(6, 2.2 + n * 0.35), 0.20);
    playSfxThrottled(s, 'boom', 0.10);
    list.length = 0;
    return n;
  }

  // True Anime Kaiten & Air Wall: Captures REAL hostile G.Projectiles.all() onto the spinning dome (or crushes them with Air Wall)!
  function reflectEnemyBulletsIn(s, cx, cy, r, mRot, destroyOnly = false, variant = 'normal', captureRot = null) {
    const projAll = G.Projectiles?.all?.();
    if (!projAll) return 0;
    const isFire = variant === 'fire' || variant === true;
    const isThunder = variant === 'thunder';
    let capturedCount = 0;
    for (const b of [...projAll]) {
      if (!b || b.friendly !== false || b.unblockable || b.guardUnblockable || b.uninterceptable ||
          b.hazard || b.laser || b.beam || b.ground || b.orb) continue;
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
      const hitR = r + Math.max(0, b.r || 6);
      if (dist(cx, cy, b.x, b.y) <= hitR) {
        if (!destroyOnly) {
          if (captureRot && Array.isArray(captureRot.captured)) {
            if (captureRot.captured.length < 48) {
              const hitAng = Math.atan2(b.y - cy, b.x - cx);
              const idx = captureRot.captured.length;
              captureRot.captured.push({
                ang: hitAng,
                hFrac: clamp(0.16 + ((idx * 0.23) % 0.62), 0.16, 0.78),
                r: Math.max(5, Math.min(16, b.r || 7)),
                origSpd: Math.hypot(b.vx || 0, b.vy || 0),
                color: b.color || '#ff7a9e',
                vis: b.vis || null,
                mtype: b.mtype || 'normal',
                spinOffset: (idx % 2 === 0 ? 1 : -1) * 0.35,
              });
            }
          } else {
            // Fallback immediate reflection when no rotation dome is provided
            const retarget = enemiesIn(b.x, b.y, 380).sort((a, e2) => dist(b.x, b.y, a.x, a.y) - dist(b.x, b.y, e2.x, e2.y))[0];
            const ang = retarget ? Math.atan2(retarget.y - b.y, retarget.x - b.x) : Math.atan2(b.y - cy, b.x - cx);
            const spd = Math.max(isThunder ? 460 : 380, Math.hypot(b.vx || 0, b.vy || 0) * 1.55);
            s.shots.push({
              kind: isFire ? 'fireReflected' : isThunder ? 'thunderReflected' : 'reflected',
              m: mRot, dmg: (isFire ? 10 : isThunder ? 7 : 56) * (s.owner.atk || 1),
              x: b.x, y: b.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
              angle: ang, age: 0, maxAge: 1.10, radius: isFire || isThunder ? 30 : 26, size: isFire || isThunder ? 50 : 46,
              pierce: isFire || isThunder ? 3 : 2, knock: isThunder ? 0 : isFire ? 85 : 115,
              tenketsuAdd: 1, isFire, isThunder,
              burnDps: isFire ? (captureRot?.p?.burnDps || 14 * (s.owner.atk || 1)) : 0,
              burnDur: isFire ? (captureRot?.p?.burnDur || 5.0) : 0,
              paralyzeDur: isThunder ? (captureRot?.p?.paralyzeDur || 3.0) : 0,
              origVis: b.vis || null, origR: b.r || 7, origColor: b.color || '#ff7a9e',
              hitSet: new Set(),
            });
          }
          capturedCount++;
        }
        spawnSpark(s, b.x, b.y, destroyOnly ? '#bae6fd' : isFire ? '#fb923c' : isThunder ? '#a78bfa' : '#fde047', 6);
        G.Projectiles.remove(b);
      }
    }
    if (capturedCount > 0 && G.FX?.dmgText && !isSelfClone(s.owner)) {
      if (captureRot && Array.isArray(captureRot.captured)) {
        if (s.clock - (captureRot.lastCaptureTxtAt ?? -99) >= 0.32) {
          captureRot.lastCaptureTxtAt = s.clock;
          G.FX.dmgText(
            cx, cy - 58,
            `回天捲入 ×${captureRot.captured.length}！`,
            isFire ? '#fb923c' : isThunder ? '#c084fc' : '#fde047'
          );
        }
      } else {
        G.FX.dmgText(cx, cy - 58, isFire ? '火遁回天彈反！' : isThunder ? '雷遁回天彈反！' : '回天彈反！', isFire ? '#fb923c' : isThunder ? '#c084fc' : '#fde047');
      }
    }
    return capturedCount;
  }

  // Intuitive Instant Execution check: low-HP marked/elite/boss targets show a glowing "破!" reticle & get flash-executed!
  function isExecutable(s, e) {
    if (!targetable(e) || !e.maxHp) return false;
    const frac = e.hp / e.maxHp;
    if (isBossEnemy(e)) return frac <= 0.14;
    if (e.elite) return frac <= 0.28;
    return frac <= 0.32 && s.marks.has(e);
  }

  function tickActor(owner, dt) {
    const s = stateFor(owner);
    if (!s || !stateLegal(s)) return;
    s.clock += dt;

    const moved = dist(owner.x, owner.y, s.prevX, s.prevY);
    s.moving = moved > 0.35;
    s.prevX = owner.x; s.prevY = owner.y;

    if (s.pose) {
      s.pose.age += dt;
      if (s.pose.age >= s.pose.duration) s.pose = null;
    }
    if (s.darkSky) {
      s.darkSky.age += dt;
      if (s.darkSky.age >= s.darkSky.life) s.darkSky = null;
    }

    // Prune expired Tenketsu marks
    for (const [e, mk] of s.marks.entries()) {
      if (!targetable(e) || mk.until <= s.clock) s.marks.delete(e);
    }

    for (const k of Object.keys(s.cooldowns)) {
      if (s.rotation && (k === 'rotation' || k === 'fireRotation' || k === 'thunderRotation')) continue;
      if (s.cooldowns[k] > 0) s.cooldowns[k] = Math.max(0, s.cooldowns[k] - dt);
    }
    if (!s.rotation) {
      if (s.kaitenGap > 0) s.kaitenGap = Math.max(0, s.kaitenGap - dt);
      if (s.autoKaitenGap > 0) s.autoKaitenGap = Math.max(0, s.autoKaitenGap - dt);
    }

    // Auto-cast Lv.1 -> Lv.6 skills
    const mGentle = moveByMode(owner, 'neji-gentle-fist');
    if (mGentle && s.cooldowns.gentle <= 0) {
      const p = profile(owner, mGentle);
      if (castGentle(s, mGentle)) { s.cooldowns.gentle = p.cd; mGentle.t = p.cd; }
      else s.cooldowns.gentle = 0.25;
    }

    const mAir = moveByMode(owner, 'neji-air-palm');
    if (mAir && s.cooldowns.airPalm <= 0) {
      const p = profile(owner, mAir);
      if (castAirPalm(s, mAir)) { s.cooldowns.airPalm = p.cd; mAir.t = p.cd; }
      else s.cooldowns.airPalm = 0.35;
    }

    const mRot = moveByMode(owner, 'neji-rotation');
    if (mRot && s.kaitenGap <= 0 && s.cooldowns.rotation <= 0) {
      const p = profile(owner, mRot);
      if (castRotation(s, mRot, false)) { s.cooldowns.rotation = p.cd; mRot.t = p.cd; }
      else s.cooldowns.rotation = 0.45;
    }

    const mFireRot = moveByMode(owner, 'neji-fire-rotation');
    if (mFireRot && s.kaitenGap <= 0 && s.cooldowns.fireRotation <= 0) {
      const p = profile(owner, mFireRot);
      if (castFireRotation(s, mFireRot)) { s.cooldowns.fireRotation = p.cd; mFireRot.t = p.cd; }
      else s.cooldowns.fireRotation = 0.35;
    }

    const mThunderRot = moveByMode(owner, 'neji-thunder-rotation');
    if (mThunderRot && s.kaitenGap <= 0 && s.cooldowns.thunderRotation <= 0) {
      const p = profile(owner, mThunderRot);
      if (castThunderRotation(s, mThunderRot)) { s.cooldowns.thunderRotation = p.cd; mThunderRot.t = p.cd; }
      else s.cooldowns.thunderRotation = 0.35;
    }

    const mExpand = moveByMode(owner, 'neji-kaiten-expand');
    if (mExpand) {
      const exp = kaitenExpandStats(owner);
      const prevLvl = s.kaitenExpand.lastLvl;
      s.kaitenExpand.active = exp.active;
      s.kaitenExpand.sizeMul = exp.sizeMul;
      s.kaitenExpand.growBonus = exp.growBonus;
      s.kaitenExpand.chargeStep = exp.chargeStep;
      s.kaitenExpand.chargeCap = exp.chargeCap;
      s.kaitenExpand.durBonus = exp.durBonus;
      mExpand.t = 0;
      if (exp.L !== prevLvl) {
        s.kaitenExpand.lastLvl = exp.L;
        if (s.rotation) {
          s.rotation.p = (s.rotation.isSave && s.rotation.m?.digiMode !== 'neji-rotation')
            ? profile(owner, 'neji-rotation')
            : profile(owner, s.rotation.m);
          s.rotation.baseRadius = s.rotation.isSave
            ? Math.min(240, s.rotation.p.radius * 1.15)
            : s.rotation.isAuto
              ? Math.min(155, s.rotation.p.radius)
              : s.rotation.p.radius;
          s.rotation.radius = computeRotationRadius(s.rotation);
        }
        s.scanRings.push({ x: owner.x, y: owner.y, maxR: 220 + exp.L * 35, age: 0, life: 0.52 });
        spawnSpark(s, owner.x, owner.y, '#7dd3fc', 10);
        if (G.FX?.dmgText) G.FX.dmgText(owner.x, owner.y - 70, `回天膨脹 ×${exp.sizeMul.toFixed(2)}！`, '#7dd3fc');
        playSfxThrottled(s, 'level', 0.3);
      }
    }

    const mExtend = moveByMode(owner, 'neji-kaiten-extend');
    if (mExtend) {
      const ext = kaitenExtendStats(owner);
      const prevLvl = s.kaitenExtend.lastLvl;
      s.kaitenExtend.active = ext.active;
      s.kaitenExtend.durAdd = ext.durAdd;
      s.kaitenExtend.extraTicks = ext.extraTicks;
      s.kaitenExtend.ringAdd = ext.ringAdd;
      mExtend.t = 0;
      if (ext.L !== prevLvl) {
        s.kaitenExtend.lastLvl = ext.L;
        if (s.rotation) {
          s.rotation.p = (s.rotation.isSave && s.rotation.m?.digiMode !== 'neji-rotation')
            ? profile(owner, 'neji-rotation')
            : profile(owner, s.rotation.m);
          const nextTtl = s.rotation.isSave
            ? Math.min(4.2, s.rotation.p.duration * 1.25)
            : s.rotation.p.duration;
          s.rotation.ttl = Math.max(s.rotation.ttl, nextTtl);
          s.rotation.tickInterval = s.rotation.ttl / Math.max(3, s.rotation.p.ticks);
        }
        s.scanRings.push({ x: owner.x, y: owner.y, maxR: 200 + ext.L * 28, age: 0, life: 0.50 });
        spawnSpark(s, owner.x, owner.y, '#a7f3d0', 10);
        if (G.FX?.dmgText) G.FX.dmgText(owner.x, owner.y - 74, `回天延續 +${ext.durAdd.toFixed(2)}s！`, '#a7f3d0');
        playSfxThrottled(s, 'level', 0.3);
      }
    }

    const mAutoKaiten = moveByMode(owner, 'neji-auto-kaiten');
    if (mAutoKaiten) syncAutoKaiten(s, mAutoKaiten, dt);

    const mBya = moveByMode(owner, 'neji-byakugan');
    if (mBya) {
      syncByakugan(s, mBya);
      mBya.t = 0;
      const p = profile(owner, mBya);
      s.byakugan.scanT -= dt;
      if (s.byakugan.scanT <= 0) {
        // Pure Canon Byakugan: 360-degree Tenketsu Weakness Lock (marks nearby threats for crit & vulnerability!)
        const tgts = enemiesIn(owner.x, owner.y, 340)
          .filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e))
          .sort((a, b) => dist(owner.x, owner.y, a.x, a.y) - dist(owner.x, owner.y, b.x, b.y))
          .slice(0, p.targets);
        if (tgts.length) {
          s.byakugan.scanT = p.scanCd;
          // Emit visible 360-degree Byakugan sonar scan ring!
          s.scanRings.push({ x: owner.x, y: owner.y, maxR: 320, age: 0, life: 0.58 });
          for (const e of tgts) {
            const cur = s.marks.get(e) || { stacks: 0, until: 0 };
            s.marks.set(e, { stacks: Math.min(2, (cur.until > s.clock ? cur.stacks : 0) + 1), until: s.clock + 6.5 });
            if (e.applySlow) e.applySlow(isStrongEnemy(e) ? 0.15 : 0.45, 1.4);
          }
          playSfxThrottled(s, 'hit', 0.35);
        } else {
          s.byakugan.scanT = 0.4;
        }
      }
    }

    const mVac = moveByMode(owner, 'neji-vacuum-wall');
    if (mVac && s.cooldowns.vacuum <= 0) {
      const p = profile(owner, mVac);
      if (castHazanStrike(s, mVac)) { s.cooldowns.vacuum = p.cd; mVac.t = p.cd; }
      else s.cooldowns.vacuum = 0.45;
    }

    const m64 = moveByMode(owner, 'neji-64palms');
    if (m64 && s.cooldowns.palms64 <= 0) {
      const p = profile(owner, m64);
      if (cast64Palms(s, m64)) { s.cooldowns.palms64 = p.cd; m64.t = p.cd; }
      else s.cooldowns.palms64 = 0.55;
    }

    const mWall = moveByMode(owner, 'neji-air-wall');
    if (mWall && s.cooldowns.airWall <= 0) {
      const p = profile(owner, mWall);
      if (castAirWall(s, mWall)) { s.cooldowns.airWall = p.cd; mWall.t = p.cd; }
      else s.cooldowns.airWall = 0.55;
    }

    // Process Close-Range Gentle Fist Combo Strikes (True Martial-Arts Left/Right Palm Arc Cleaves + Short-Range Force!)
    for (let i = s.gentleQueue.length - 1; i >= 0; i--) {
      const gq = s.gentleQueue[i];
      gq.delay -= dt;
      if (gq.delay <= 0) {
        s.gentleQueue.splice(i, 1);
        const list = enemiesIn(owner.x, owner.y, gq.p.range + 40)
          .filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e))
          .sort((a, b) => dist(owner.x, owner.y, a.x, a.y) - dist(owner.x, owner.y, b.x, b.y));
        if (list.length) {
          const tgt = list[gq.idx % Math.min(3, list.length)];
          const a = Math.atan2(tgt.y - owner.y, tgt.x - owner.x);
          // Crisp melee martial-arts left/right palm cleave arc directly in front of Neji!
          s.palmArcs.push({
            x: owner.x, y: owner.y - 16, angle: a, radius: 118,
            side: gq.idx % 2 === 0 ? 1 : -1, age: 0, life: 0.22, heavy: false,
          });
          // Instant point-blank melee cleave hit for enemies right in Neji's fighting reach (<= 125px)
          for (const e of enemiesIn(owner.x, owner.y, 125)) {
            const ea = Math.atan2(e.y - owner.y, e.x - owner.x);
            const diff = Math.abs(Math.atan2(Math.sin(ea - a), Math.cos(ea - a)));
            if (diff <= 1.05 && clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
              deal(s, e, gq.p.dmg * 0.65, 'fighting', 35, owner.x, owner.y, gq.m.id, '#e0f2fe');
              addTenketsu(s, e, 1, gq.m.id);
            }
          }
          const ox = owner.x + Math.cos(a) * 24;
          const oy = owner.y - 18 + Math.sin(a) * 16;
          // Short-range melee palm thrust wave extending out to ~115px
          s.shots.push({
            kind: 'gentle', m: gq.m, dmg: gq.p.dmg * 0.65, x: ox, y: oy,
            vx: Math.cos(a) * 380, vy: Math.sin(a) * 380,
            angle: a, age: 0, maxAge: 0.26, radius: 30, size: 54, pierce: 3, knock: 42,
            tenketsuAdd: 1, hitSet: new Set(),
          });
        }
      }
    }

    // Process Close-Range Air Palm 3-Hit Combo Beats (completely non-blocking while moving, no ranged projectiles!)
    for (let i = s.airPalmQueue.length - 1; i >= 0; i--) {
      const aq = s.airPalmQueue[i];
      aq.delay -= dt;
      if (aq.delay <= 0) {
        s.airPalmQueue.splice(i, 1);
        const near = enemiesIn(owner.x, owner.y, aq.p.range + 25)
          .filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e))
          .sort((a, b) => dist(owner.x, owner.y, a.x, a.y) - dist(owner.x, owner.y, b.x, b.y));
        const a = near.length ? Math.atan2(near[0].y - owner.y, near[0].x - owner.x) : aq.aim;
        const isLast = aq.idx === aq.total - 1;
        const hitR = isLast ? 175 : 155;
        const hitDmg = isLast ? aq.p.dmg * 1.35 : aq.p.dmg;
        const hitKnock = isLast ? 145 : 75;
        const tenketsu = isLast ? 2 : 1;
        // Close-range compressed air palm visual burst directly in front of moving Neji
        const fxX = owner.x + Math.cos(a) * (isLast ? 74 : 58);
        const fxY = owner.y - 12 + Math.sin(a) * (isLast ? 54 : 42);
        s.palmArcs.push({
          x: owner.x, y: owner.y - 14, angle: a, radius: isLast ? 142 : 122,
          side: aq.idx % 2 === 0 ? 1 : -1, age: 0, life: isLast ? 0.28 : 0.22, heavy: isLast,
        });
        s.bursts.push({
          x: fxX, y: fxY, size: isLast ? 116 : 86, age: 0, life: isLast ? 0.30 : 0.22,
          key: 'airPalm', rot: a,
        });
        for (const e of enemiesIn(owner.x, owner.y, hitR)) {
          const ea = Math.atan2(e.y - owner.y, e.x - owner.x);
          const diff = Math.abs(Math.atan2(Math.sin(ea - a), Math.cos(ea - a)));
          if (diff <= 1.15 && clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
            deal(s, e, hitDmg, 'fighting', hitKnock, owner.x, owner.y, aq.m.id, isLast ? '#e0f2fe' : '#7dd3fc');
            addTenketsu(s, e, tenketsu, aq.m.id);
          }
        }
        spawnSpark(s, fxX, fxY, '#bae6fd', isLast ? 9 : 5);
        playSfxThrottled(s, isLast ? 'boom' : 'hit', 0.08);
      }
    }

    // Update Active 3D Kaiten Rotation Dome (Regular, Fire Release, or Lightning Release!)
    if (s.rotation) {
      const rot = s.rotation;
      rot.age += dt;
      const isFire = !!rot.isFire;
      const isThunder = !!rot.isThunder;
      const variant = isFire ? 'fire' : isThunder ? 'thunder' : 'normal';
      const refCount = reflectEnemyBulletsIn(s, owner.x, owner.y, rot.radius, rot.m, false, variant, rot);
      const chargeCap = rot.p.chargeCap || 12;
      if (refCount > 0) rot.charge = Math.min(chargeCap, rot.charge + refCount * 2);
      rot.radius = computeRotationRadius(rot);
      // Spin all captured hostile projectiles pinned onto the 3D Kaiten dome surface!
      if (rot.captured?.length) {
        const spinRate = (isThunder ? 10.5 : isFire ? 9.5 : 8.5) + rot.charge * 0.25;
        for (const cp of rot.captured) {
          cp.ang += (spinRate + cp.spinOffset) * dt;
        }
      }
      magnetGems(s, owner.x, owner.y, rot.radius * 1.35);
      rot.nextTick -= dt;
      if (rot.nextTick <= 0) {
        rot.nextTick = rot.tickInterval;
        let hitCount = 0;
        for (const e of enemiesIn(owner.x, owner.y, rot.radius)) {
          if (clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
            const elem = isFire ? 'fire' : isThunder ? 'electric' : 'fighting';
            const col = isFire ? '#fb923c' : isThunder ? '#a78bfa' : '#7dd3fc';
            deal(s, e, rot.p.tickDmg, elem, isThunder ? 0 : isFire ? 60 : 135, owner.x, owner.y, rot.m.id, col);
            addTenketsu(s, e, 1, rot.m.id);
            if (isFire) applyBurn(s, e, rot.p.burnDps, rot.p.burnDur || 5.0, rot.m.id);
            if (isThunder) applyParalyze(s, e, rot.p.paralyzeDur || 3.0);
            hitCount++;
          }
        }
        if (hitCount > 0) rot.charge = Math.min(chargeCap, rot.charge + Math.min(3, hitCount));
        rot.radius = computeRotationRadius(rot);
        if (isFire) {
          spawnSpark(s, owner.x, owner.y, '#fb923c', 9);
          spawnSpark(s, owner.x, owner.y, '#fef08a', 5);
        } else if (isThunder) {
          // Local crackling arcs only to enemies already inside the Kaiten dome (no outward firing!)
          for (const e of enemiesIn(owner.x, owner.y, rot.radius)) {
            if (clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
              pushLightningBolt(s, owner.x, owner.y - 14, e.x, e.y - 10, false);
            }
          }
          spawnSpark(s, owner.x, owner.y, '#60a5fa', 9);
          spawnSpark(s, owner.x, owner.y, '#e9d5ff', 6);
        } else {
          spawnSpark(s, owner.x, owner.y, rot.charge >= 6 ? '#fde047' : '#e0f2fe', 7);
        }
        playSfxThrottled(s, 'hit', 0.16);
      }
      if (rot.age >= rot.ttl) {
        // Release ALL captured hostile projectiles outward in one dramatic burst at the moment Kaiten ends!
        releaseCapturedBullets(s, rot);
        if (isFire) {
          s.fireRings.push({
            m: rot.m, x: owner.x, y: owner.y, radius: rot.radius * 1.12,
            age: 0, life: rot.p.ringLife || 3.0, nextTick: 0.25,
            tickDmg: rot.p.tickDmg * 0.45, burnDps: rot.p.burnDps, burnDur: rot.p.burnDur || 5.0,
          });
          spawnSpark(s, owner.x, owner.y, '#f97316', 12);
        } else if (isThunder) {
          spawnSpark(s, owner.x, owner.y, '#c084fc', 12);
        } else {
          spawnSpark(s, owner.x, owner.y, '#bae6fd', 10);
        }
        if (!rot.isAuto) s.kaitenGap = Math.max(s.kaitenGap, 4.0);
        s.autoKaitenGap = Math.max(s.autoKaitenGap, 2.5);
        s.rotation = null;
      }
    }

    // Intuitive Instant Gentle Fist Execution: flash-dash to low-HP marked/elite/boss target for a crisp palm finisher!
    if (s.execCd > 0) s.execCd = Math.max(0, s.execCd - dt);
    if (s.execCd <= 0 && !s.domain) {
      const execTgt = enemiesIn(owner.x, owner.y, 260)
        .filter(e => isExecutable(s, e) && clearPath(owner.x, owner.y, e.x, e.y, 1, e))
        .sort((a, b) => (isStrongEnemy(b) ? 1 : 0) - (isStrongEnemy(a) ? 1 : 0) || dist(owner.x, owner.y, a.x, a.y) - dist(owner.x, owner.y, b.x, b.y))[0];
      if (execTgt) {
        s.execCd = 3.2;
        const ang = Math.atan2(execTgt.y - owner.y, execTgt.x - owner.x);
        const ax = execTgt.x - Math.cos(ang) * 28;
        const ay = execTgt.y - Math.sin(ang) * 18;
        s.dashLines.push({ x1: owner.x, y1: owner.y - 14, x2: ax, y2: ay - 14, age: 0, life: 0.42, gold: true });
        s.afterimages.push({ x: ax, y: ay, aim: ang, age: 0, life: 0.46 });
        s.execFx.push({ x: execTgt.x, y: execTgt.y - 14, age: 0, life: 0.48 });
        const execDmg = Math.max(execTgt.hp * 1.15, 210 * (owner.atk || 1));
        deal(s, execTgt, execDmg, 'fighting', 220, ax, ay, 'naruto-neji', '#fde047');
        for (const e of enemiesIn(execTgt.x, execTgt.y, 96)) {
          if (e !== execTgt) deal(s, e, 115 * (owner.atk || 1), 'fighting', 130, execTgt.x, execTgt.y, 'naruto-neji', '#86efac');
        }
        s.bursts.push({ x: execTgt.x, y: execTgt.y, size: 120, age: 0, life: 0.36, key: 'finalBurst' });
        magnetGems(s, execTgt.x, execTgt.y, 280);
        spawnSpark(s, execTgt.x, execTgt.y, '#fde047', 16);
        if (G.FX?.dmgText) G.FX.dmgText(execTgt.x, execTgt.y - 62, '破穴處決！！', '#fde047');
        if (G.FX?.shake) G.FX.shake(5.5, 0.22);
        playSfxThrottled(s, 'boom', 0.14);
      }
    }

    // Update Active 64 / 128 Palms Bagua Domain (Clear Accelerating Choreography + Dash Trails + Charge Pause!)
    if (s.domain) {
      const dom = s.domain;
      dom.age += dt;
      if (dom.banner) dom.banner.age += dt;
      if (dom.pulseRing > 0) dom.pulseRing = Math.max(0, dom.pulseRing - dt * 3.2);
      // Seal & slow enemies inside the flat 2.5D Bagua seal
      for (const e of enemiesIn(dom.x, dom.y, dom.radius)) {
        if (isStrongEnemy(e)) continue;
        if (e.applySlow) e.applySlow(0.88, 0.35);
        const d = dist(dom.x, dom.y, e.x, e.y);
        if (d > 34) {
          const pull = 205 * dt;
          const px = e.x + ((dom.x - e.x) / d) * pull;
          const py = e.y + ((dom.y - e.y) / d) * pull;
          if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
        }
      }
      // Schedule exact canon rapid palm sub-hits (2->4->8->16->32->64 / 128) when each beat arrives!
      if (dom.beatIdx < dom.beats.length && dom.age >= dom.beatTimes[dom.beatIdx]) {
        const label = dom.beats[dom.beatIdx];
        const isLast = dom.beatIdx === dom.beats.length - 1;
        const hitsInBeat = dom.beatHits[dom.beatIdx];
        const curStep = dom.beatIdx + 1;
        dom.beatIdx++;
        dom.pulseRing = 1;
        dom.banner = { text: label, age: 0, isLast, step: curStep, total: dom.beats.length };
        const span = isLast ? 0.34 : Math.min(0.24, Math.max(0.14, hitsInBeat * 0.016));
        for (let h = 0; h < hitsInBeat; h++) {
          const isFinalPalm = isLast && h === hitsInBeat - 1;
          const tAt = dom.age + (hitsInBeat === 1 ? 0 : (h / Math.max(1, hitsInBeat - 1)) * span);
          dom.subHits.push({ at: tAt, isFinalPalm, isLastPhase: isLast, perHitDmg: dom.p.beatDmg / Math.max(1, hitsInBeat) });
        }
        const targets = enemiesIn(dom.x, dom.y, dom.radius);
        if (!isLast) {
          // Escalating high-speed Neji dash strikes with connected chakra dash trails so the eye tracks every palm!
          const dashCount = Math.min(curStep <= 2 ? 2 : 3, Math.max(1, targets.length || 2));
          for (let k = 0; k < dashCount; k++) {
            const sampleE = targets[(curStep * 2 + k) % Math.max(1, targets.length)];
            const ang = (curStep * 1.75 + k * (TAU / dashCount));
            const tx = sampleE ? sampleE.x : dom.x + Math.cos(ang) * (dom.radius * 0.52);
            const ty = sampleE ? sampleE.y : dom.y + Math.sin(ang) * (dom.radius * 0.34);
            const ax = tx - Math.cos(ang) * 30;
            const ay = ty - Math.sin(ang) * 20;
            s.dashLines.push({ x1: dom.lastDashX, y1: dom.lastDashY - 14, x2: ax, y2: ay - 14, age: 0, life: 0.44, gold: false });
            dom.lastDashX = ax;
            dom.lastDashY = ay;
            s.afterimages.push({ x: ax, y: ay, aim: Math.atan2(ty - ay, tx - ax), age: 0, life: 0.50 });
            s.bursts.push({ x: tx, y: ty - 10, size: 64 + curStep * 8, age: 0, life: 0.30, key: 'gentlePalm', rot: Math.atan2(ty - ay, tx - ax) });
            spawnSpark(s, tx, ty - 8, '#86efac', 5);
          }
          playSfxThrottled(s, 'hit', 0.10);
        }
      }

      // Execute every individual palm strike in the 64 / 128-hit cascade!
      while (dom.subHits.length && dom.age >= dom.subHits[0].at) {
        const sh = dom.subHits.shift();
        dom.hitCount = Math.min(dom.targetHits, dom.hitCount + 1);
        const targets = enemiesIn(dom.x, dom.y, dom.radius).filter(e => clearPath(dom.x, dom.y, e.x, e.y, 1, e));
        if (sh.isFinalPalm) {
          // THE 64TH (OR 128TH) FINAL PALM: Colossal finisher shockwave, crowning MapleStory crit burst at the top of the tower!
          for (const e of targets) {
            const dVal = deal(s, e, dom.p.finisherDmg, 'fighting', 330, dom.x, dom.y, dom.m.id, '#fde047');
            addTenketsu(s, e, 3, dom.m.id);
            const lv = dom.stackMap.get(e) || 0;
            const topRow = Math.min(16, lv % 18);
            if (s.comboNums.length >= 180) s.comboNums.shift();
            s.comboNums.push({
              x: e.x, y: e.y - 34 - topRow * 14, vx: 0, vy: -34,
              text: String(Math.max(1, Math.round(dVal))), age: 0, life: 1.12,
              gold: true, huge: true, crit: true, seed: Math.random() * 100,
            });
          }
          s.bursts.push({ x: dom.x, y: dom.y, size: dom.radius * 1.82, age: 0, life: 0.75, key: 'finalBurst' });
          spawnBaguaPillars(s, dom.x, dom.y, dom.radius, true);
          for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * TAU + 0.2;
            s.dashLines.push({
              x1: dom.x, y1: dom.y,
              x2: dom.x + Math.cos(ang) * dom.radius * 0.92,
              y2: dom.y + Math.sin(ang) * dom.radius * 0.58,
              age: 0, life: 0.44, gold: true,
            });
          }
          magnetGems(s, dom.x, dom.y, dom.radius * 1.45);
          spawnSpark(s, dom.x, dom.y, '#fef08a', 24);
          if (G.FX?.shake) G.FX.shake(7.5, 0.30);
          playSfxThrottled(s, 'boom', 0.10);
        } else {
          // Rapid individual palm strike (1..63 / 1..127): pops rapid damage cascade on mobs while keeping non-bosses alive for the final 64th palm!
          const visualLimit = Math.min(3, targets.length);
          const ordered = targets.slice().sort((a, b) => (isStrongEnemy(b) ? 1 : 0) - (isStrongEnemy(a) ? 1 : 0));
          for (let idx = 0; idx < ordered.length; idx++) {
            const e = ordered[idx];
            const raw = Math.max(4, sh.perHitDmg);
            const applied = isStrongEnemy(e) ? raw : Math.min(raw, Math.max(0, e.hp - 1));
            if (applied > 0.5) {
              if (isStrongEnemy(e) && e.hp - applied <= 0) {
                e.hurt(applied, '#fde047', e.x - dom.x, e.y - dom.y, 0, null, owner, dom.m.id);
                owner.dmgDealt = (owner.dmgDealt || 0) + applied;
                owner.onDealt?.(applied);
              } else {
                e.hp = Math.max(1, e.hp - applied);
                owner.dmgDealt = (owner.dmgDealt || 0) + applied;
                owner.onDealt?.(applied);
                if (e.flash !== undefined) e.flash = 0.06;
              }
            }
            s.marks.set(e, { stacks: Math.min(2, (s.marks.get(e)?.stacks || 0) + 1), until: s.clock + 4.5 });
            // Authentic MapleStory-style damage tower: vertical step + alternating zigzag + crit shake + per-digit wave!
            const showOnThis = idx < visualLimit || (idx === (dom.hitCount % Math.max(1, ordered.length)));
            if (showOnThis) {
              const lv = dom.stackMap.get(e) || 0;
              dom.stackMap.set(e, lv + 1);
              const row = lv % 18;
              const col = Math.floor(lv / 18);
              const colX = col === 0 ? 0 : (col % 2 === 1 ? 1 : -1) * Math.ceil(col / 2) * 34;
              const zig = (row % 2 === 0 ? -7 : 7) + (Math.random() - 0.5) * 5;
              const isCritHit = sh.isLastPhase || (s.byakugan.active && (lv % 3 === 2));
              if (s.comboNums.length >= 180) s.comboNums.shift();
              s.comboNums.push({
                x: e.x + colX + zig,
                y: e.y - 22 - row * 14 + (Math.random() - 0.5) * 3,
                vx: 0,
                vy: -32,
                text: String(Math.max(1, Math.round(raw * (s.byakugan.active ? s.byakugan.dmgMul : 1)))),
                age: 0, life: 0.90, gold: sh.isLastPhase, huge: false, crit: isCritHit, seed: Math.random() * 100,
              });
            }
          }
          if (ordered.length && dom.hitCount % 3 === 0) {
            const fe = ordered[dom.hitCount % ordered.length];
            spawnSpark(s, fe.x, fe.y - 10, sh.isLastPhase ? '#fde047' : '#86efac', 2);
            playSfxThrottled(s, 'hit', 0.055);
          }
        }
      }
      if (dom.age >= dom.life) s.domain = null;
    }

    // Update Projectiles (Close Gentle Fist thrusts, Air Palms, Hazan Strikes, Fire Spirals, Reflected Bullets)
    for (let i = s.shots.length - 1; i >= 0; i--) {
      const sh = s.shots[i];
      sh.age += dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      for (const e of enemiesIn(sh.x, sh.y, sh.radius)) {
        if (sh.hitSet.has(e)) continue;
        sh.hitSet.add(e);
        const elem = sh.isFire ? 'fire' : sh.isThunder ? 'electric' : 'fighting';
        const col = sh.isFire ? '#fb923c' : sh.isThunder ? '#a78bfa' : '#7dd3fc';
        deal(s, e, sh.dmg, elem, sh.knock, sh.x, sh.y, sh.m.id, col);
        addTenketsu(s, e, sh.tenketsuAdd, sh.m.id);
        if (sh.isFire && sh.burnDps > 0) applyBurn(s, e, sh.burnDps, sh.burnDur || 5.0, sh.m.id);
        if (sh.isThunder) {
          applyParalyze(s, e, sh.paralyzeDur || 3.0);
          const hop = enemiesIn(e.x, e.y, 145).find(o => o !== e && targetable(o));
          if (hop) {
            pushLightningBolt(s, e.x, e.y - 12, hop.x, hop.y - 12, false);
            deal(s, hop, sh.dmg * 0.55, 'electric', 0, e.x, e.y, sh.m.id, '#60a5fa');
            applyParalyze(s, hop, sh.paralyzeDur || 3.0);
          }
        }
        spawnSpark(s, e.x, e.y, sh.isFire ? '#f97316' : sh.isThunder ? '#c084fc' : '#bae6fd', (sh.isFire || sh.isThunder) ? 6 : 4);
        if (sh.hitSet.size >= sh.pierce) { sh.age = sh.maxAge; break; }
      }
      if (sh.age >= sh.maxAge || G.World?.projectileBlock?.(sh.x, sh.y, 4)) s.shots.splice(i, 1);
    }

    // Update Fire Release: Kaiten lingering ground Bagua flame rings
    for (let i = s.fireRings.length - 1; i >= 0; i--) {
      const fr = s.fireRings[i];
      fr.age += dt;
      fr.nextTick -= dt;
      if (fr.nextTick <= 0) {
        fr.nextTick = 0.40;
        for (const e of enemiesIn(fr.x, fr.y, fr.radius)) {
          deal(s, e, fr.tickDmg, 'fire', 28, fr.x, fr.y, fr.m.id, '#fb923c');
          applyBurn(s, e, fr.burnDps, fr.burnDur || 5.0, fr.m.id);
        }
        spawnSpark(s, fr.x + (Math.random() - 0.5) * fr.radius, fr.y + (Math.random() - 0.5) * fr.radius * 0.6, '#f97316', 3);
      }
      if (fr.age >= fr.life) s.fireRings.splice(i, 1);
    }

    // Update Fire Release Burn DoT ticks
    for (const [e, b] of s.burns.entries()) {
      if (!targetable(e) || b.until <= s.clock) { s.burns.delete(e); continue; }
      b.nextTick -= dt;
      if (b.nextTick <= 0) {
        b.nextTick = 0.40;
        deal(s, e, b.dps * 0.40, 'fire', 0, e.x, e.y, b.moveId, '#fb923c');
        spawnSpark(s, e.x, e.y - 6, '#f97316', 2);
      }
    }

    // Update Thunder Release Paralysis root timers & sparks
    for (const [e, pr] of s.paralyses.entries()) {
      if (!targetable(e) || (pr.until <= s.clock && (!pr.bossImmUntil || pr.bossImmUntil <= s.clock))) {
        s.paralyses.delete(e);
        continue;
      }
      if (pr.until > s.clock) {
        e.kx = 0; e.ky = 0;
        if (Math.random() < dt * 5) spawnSpark(s, e.x, e.y - 10, '#fde047', 1);
      }
    }

    // Update Lv.7 Eight Trigrams Vacuum Wall Palm (symmetrical walls rushing inward to crush enemies & bullets!)
    for (let i = s.airWalls.length - 1; i >= 0; i--) {
      const w = s.airWalls[i];
      w.age += dt;
      if (!w.clashed) {
        const prog = clamp(w.age / w.clashAt, 0, 1);
        const curDist = w.radius * (1 - prog * 0.92);
        const nx = Math.cos(w.axis), ny = Math.sin(w.axis);
        for (const side of [-1, 1]) {
          const wx = w.cx + nx * curDist * side;
          const wy = w.cy + ny * curDist * side;
          reflectEnemyBulletsIn(s, wx, wy, 56, w.m, true);
          for (const e of enemiesIn(wx, wy, 64)) {
            if (!isStrongEnemy(e)) {
              const px = e.x - nx * side * 260 * dt;
              const py = e.y - ny * side * 260 * dt;
              if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
            }
            if (!w.sweepHit.has(e)) {
              w.sweepHit.add(e);
              deal(s, e, w.p.wallDmg, 'fighting', 40, wx, wy, w.m.id, '#7dd3fc');
              addTenketsu(s, e, 1, w.m.id);
            }
          }
        }
        if (w.age >= w.clashAt) {
          w.clashed = true;
          reflectEnemyBulletsIn(s, w.cx, w.cy, w.radius * 0.85, w.m, true);
          for (const e of enemiesIn(w.cx, w.cy, w.radius * 0.78)) {
            if (clearPath(w.cx, w.cy, e.x, e.y, 1, e)) {
              deal(s, e, w.p.crushDmg, 'fighting', 180, w.cx, w.cy, w.m.id, '#e0f2fe');
              addTenketsu(s, e, 3, w.m.id);
            }
          }
          s.bursts.push({ x: w.cx, y: w.cy, size: w.radius * 1.25, age: 0, life: 0.42, key: 'finalBurst' });
          spawnSpark(s, w.cx, w.cy, '#bae6fd', 14);
          if (G.FX?.shake) G.FX.shake(5, 0.20);
          playSfxThrottled(s, 'boom', 0.16);
        }
      }
      if (w.age >= w.life) s.airWalls.splice(i, 1);
    }

    for (let i = s.afterimages.length - 1; i >= 0; i--) {
      s.afterimages[i].age += dt;
      if (s.afterimages[i].age >= s.afterimages[i].life) s.afterimages.splice(i, 1);
    }
    for (let i = s.dashLines.length - 1; i >= 0; i--) {
      s.dashLines[i].age += dt;
      if (s.dashLines[i].age >= s.dashLines[i].life) s.dashLines.splice(i, 1);
    }
    for (let i = s.scanRings.length - 1; i >= 0; i--) {
      s.scanRings[i].age += dt;
      if (s.scanRings[i].age >= s.scanRings[i].life) s.scanRings.splice(i, 1);
    }
    for (let i = s.chainArcs.length - 1; i >= 0; i--) {
      s.chainArcs[i].age += dt;
      if (s.chainArcs[i].age >= s.chainArcs[i].life) s.chainArcs.splice(i, 1);
    }
    for (let i = s.lightningBolts.length - 1; i >= 0; i--) {
      s.lightningBolts[i].age += dt;
      if (s.lightningBolts[i].age >= s.lightningBolts[i].life) s.lightningBolts.splice(i, 1);
    }
    for (let i = s.pillars.length - 1; i >= 0; i--) {
      s.pillars[i].age += dt;
      if (s.pillars[i].age >= s.pillars[i].life) s.pillars.splice(i, 1);
    }
    for (let i = s.execFx.length - 1; i >= 0; i--) {
      s.execFx[i].age += dt;
      if (s.execFx[i].age >= s.execFx[i].life) s.execFx.splice(i, 1);
    }
    for (let i = s.palmArcs.length - 1; i >= 0; i--) {
      s.palmArcs[i].age += dt;
      if (s.palmArcs[i].age >= s.palmArcs[i].life) s.palmArcs.splice(i, 1);
    }
    for (let i = s.comboNums.length - 1; i >= 0; i--) {
      const cn = s.comboNums[i];
      cn.age += dt;
      // Ease-out upward float (fast initial lift, smooth slow drift — never falls down!)
      const ease = Math.max(0.28, 1 - (cn.age / cn.life) * 0.72);
      cn.x += cn.vx * dt;
      cn.y += cn.vy * ease * dt;
      if (cn.age >= cn.life) s.comboNums.splice(i, 1);
    }
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].life) s.bursts.splice(i, 1);
    }
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const pt = s.particles[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.age >= pt.life) s.particles.splice(i, 1);
    }
  }

  // --- Drawing (100% Top-Down 2.5D Authored Pixel Props + Afterimages) ---
  function drawGround(ctx, s) {
    // Subtle dark-sky contrast ONLY during 64/128 Palms Bagua Domain
    if (s.darkSky) {
      const p = clamp(s.darkSky.age / s.darkSky.life, 0, 1);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#061022';
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.30;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
    // Subtle permanent Byakugan 360-degree vision ring + active sonar scan rings (flat 2.5D ground plane)
    if (s.byakugan.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(196, 181, 253, 0.30)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 10]);
      ctx.lineDashOffset = -s.clock * 32;
      ctx.beginPath();
      ctx.ellipse(s.owner.x, s.owner.y, 134, 83, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    for (const sr of s.scanRings) {
      const p = clamp(sr.age / sr.life, 0, 1);
      const r = 24 + p * sr.maxR;
      ctx.save();
      ctx.strokeStyle = p < 0.45 ? '#e0f2fe' : '#c4b5fd';
      ctx.lineWidth = 3.2 * (1 - p) + 0.8;
      ctx.globalAlpha = (1 - p) * 0.72;
      ctx.beginPath();
      ctx.ellipse(sr.x, sr.y, r, r * 0.62, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // Fire Release: Kaiten lingering ground Bagua flame rings (2.5D burning ground zone!)
    for (const fr of s.fireRings) {
      const p = clamp(fr.age / fr.life, 0, 1);
      const fade = p < 0.10 ? p / 0.10 : (p > 0.78 ? (1 - p) / 0.22 : 1);
      const rx = fr.radius;
      const ry = fr.radius * 0.58;
      ctx.save();
      ctx.globalAlpha = fade * 0.46;
      const gr = ctx.createRadialGradient(fr.x, fr.y, rx * 0.15, fr.x, fr.y, rx * 1.04);
      gr.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
      gr.addColorStop(0.58, 'rgba(249, 115, 22, 0.45)');
      gr.addColorStop(0.88, 'rgba(239, 68, 68, 0.75)');
      gr.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(fr.x, fr.y, rx, ry, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = fade * 0.85;
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([12, 6]);
      ctx.lineDashOffset = -fr.age * 46;
      ctx.beginPath();
      ctx.ellipse(fr.x, fr.y, rx * 0.94, ry * 0.94, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      // 8 dancing flame tongues around the Bagua perimeter
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * TAU + fr.age * 1.6;
        const fx = fr.x + Math.cos(ang) * rx * 0.88;
        const fy = fr.y + Math.sin(ang) * ry * 0.88;
        const fh = 14 + Math.sin(fr.age * 18 + k * 2.1) * 5;
        ctx.fillStyle = k % 2 === 0 ? '#f97316' : '#ef4444';
        ctx.beginPath();
        ctx.moveTo(fx - 6, fy);
        ctx.quadraticCurveTo(fx, fy - fh * 1.35, fx + 6, fy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(fx - 2.6, fy);
        ctx.quadraticCurveTo(fx, fy - fh * 0.78, fx + 2.6, fy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    // Flat 2.5D Emerald-Green Ground Bagua Tai Chi Seal (authentic anime green, crisp deploy & charge pause!)
    if (s.domain) {
      const dom = s.domain;
      const p = clamp(dom.age / dom.life, 0, 1);
      const deploy = clamp(dom.age / 0.34, 0, 1);
      const easeOut = 1 - Math.pow(1 - deploy, 3);
      const fade = p < 0.08 ? p / 0.08 : (p > 0.84 ? (1 - p) / 0.16 : 1);
      // Soft emerald ground glow halo beneath the flat Bagua seal
      ctx.save();
      ctx.globalAlpha = fade * 0.28;
      const gr = ctx.createRadialGradient(dom.x, dom.y, dom.radius * 0.12, dom.x, dom.y, dom.radius * 1.05 * easeOut);
      gr.addColorStop(0, '#4ade80');
      gr.addColorStop(0.65, '#10b981');
      gr.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(dom.x, dom.y, dom.radius * 1.05 * easeOut, dom.radius * 1.05 * easeOut * 0.62, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      G.NejiArt?.drawProp(ctx, 'baguaField', dom.x, dom.y, {
        size: dom.radius * 1.98 * (0.42 + 0.58 * easeOut),
        tiltY: 0.62,
        rotation: dom.age * 0.42,
        alpha: fade * 0.94,
        smooth: true,
      });

      // Beat impact emerald shock ring
      if (dom.pulseRing > 0) {
        ctx.save();
        ctx.strokeStyle = dom.beatIdx >= dom.beats.length ? '#fde047' : '#86efac';
        ctx.lineWidth = dom.beatIdx >= dom.beats.length ? 4.5 : 2.8;
        ctx.globalAlpha = dom.pulseRing * 0.78;
        const rr = dom.radius * (0.35 + (1 - dom.pulseRing) * 0.72);
        ctx.beginPath();
        ctx.ellipse(dom.x, dom.y, rr, rr * 0.62, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // Dramatic charge-up contracting ring right before the final 64/128-Palm finisher!
      if (dom.age >= dom.chargeStart && dom.age < dom.finalAt) {
        const cp = clamp((dom.age - dom.chargeStart) / Math.max(0.05, dom.finalAt - dom.chargeStart), 0, 1);
        const cr = dom.radius * (1.02 - cp * 0.84);
        ctx.save();
        ctx.strokeStyle = '#a7f3d0';
        ctx.lineWidth = 3.5 + cp * 3.5;
        ctx.globalAlpha = 0.45 + cp * 0.50;
        ctx.beginPath();
        ctx.ellipse(dom.x, dom.y, cr, cr * 0.62, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawAir(ctx, s) {
    // 1. Tenketsu Marks + Visible Glowing Chest Chakra Points on marked enemies (Byakugan Meridian Sight!)
    for (const [e, mk] of s.marks.entries()) {
      if (!targetable(e)) continue;
      G.NejiArt?.drawProp(ctx, 'tenketsuMark', e.x, e.y, {
        size: 32 + mk.stacks * 6,
        tiltY: 0.62,
        rotation: s.clock * 3.0,
        alpha: 0.82,
        smooth: true,
      });
      if (s.byakugan.active) {
        const pulse = 0.75 + Math.sin(s.clock * 14) * 0.25;
        ctx.save();
        ctx.fillStyle = mk.stacks >= 2 ? '#fde047' : '#e0f2fe';
        ctx.globalAlpha = 0.85 * pulse;
        ctx.beginPath();
        ctx.arc(e.x, e.y - 16, 2.8 + mk.stacks * 0.9, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(e.x - 6, e.y - 16);
        ctx.lineTo(e.x + 6, e.y - 16);
        ctx.moveTo(e.x, e.y - 22);
        ctx.lineTo(e.x, e.y - 10);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 1b. Byakugan Meridian Chain Rupture Arcs
    for (const arc of s.chainArcs) {
      const p = clamp(arc.age / arc.life, 0, 1);
      const mx = (arc.x1 + arc.x2) * 0.5 + (arc.y2 - arc.y1) * 0.14;
      const my = (arc.y1 + arc.y2) * 0.5 - (arc.x2 - arc.x1) * 0.14;
      ctx.save();
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 5 * (1 - p) + 1;
      ctx.globalAlpha = (1 - p) * 0.75;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.quadraticCurveTo(mx, my, arc.x2, arc.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * (1 - p) + 0.5;
      ctx.globalAlpha = (1 - p) * 0.95;
      ctx.stroke();
      ctx.restore();
    }

    // 1c. 8-Direction Emerald/Gold Trigram Light Pillars during 64/128 Palms!
    for (const pl of s.pillars) {
      const p = clamp(pl.age / pl.life, 0, 1);
      const a = Math.sin(p * Math.PI);
      const h = (pl.gold ? 165 : 120) * (0.45 + 0.55 * a);
      const w = (pl.gold ? 16 : 11) * (1 - p * 0.35);
      ctx.save();
      const grad = ctx.createLinearGradient(pl.x, pl.y, pl.x, pl.y - h);
      grad.addColorStop(0, pl.gold ? 'rgba(253, 224, 71, 0.85)' : 'rgba(74, 222, 128, 0.82)');
      grad.addColorStop(0.5, pl.gold ? 'rgba(134, 239, 172, 0.55)' : 'rgba(167, 243, 208, 0.45)');
      grad.addColorStop(1, 'rgba(236, 253, 245, 0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = a * 0.9;
      ctx.fillRect(pl.x - w * 0.5, pl.y - h, w, h);
      ctx.restore();
    }

    // 2a. Connected Emerald Chakra Dash Trails showing Neji's exact 64-Palm movement path!
    for (const dl of s.dashLines) {
      const p = clamp(dl.age / dl.life, 0, 1);
      const a = 1 - p;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = dl.gold ? '#fde047' : '#34d399';
      ctx.lineWidth = (dl.gold ? 9 : 6) * a + 1.5;
      ctx.globalAlpha = a * 0.62;
      ctx.beginPath();
      ctx.moveTo(dl.x1, dl.y1);
      ctx.lineTo(dl.x2, dl.y2);
      ctx.stroke();
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = (dl.gold ? 3.5 : 2.2) * a + 0.8;
      ctx.globalAlpha = a * 0.90;
      ctx.beginPath();
      ctx.moveTo(dl.x1, dl.y1);
      ctx.lineTo(dl.x2, dl.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 2b. High-Speed Neji Afterimages dashing inside the 64/128-Palm Bagua seal!
    for (const af of s.afterimages) {
      const p = clamp(af.age / af.life, 0, 1);
      G.NejiArt?.draw(ctx, s.owner, {
        x: af.x, y: af.y, height: 64, state: 'cast', time: 0.1,
        pose: { kind: 'gentle', aim: af.aim }, alpha: (1 - p) * 0.78,
      });
    }

    // 3. Active 3D Hemispherical Kaiten Rotation Dome + Dual Spinning Spiral Wind Ribbons around Neji!
    if (s.rotation) {
      const rot = s.rotation;
      const p = clamp(rot.age / rot.ttl, 0, 1);
      const fade = p > 0.82 ? (1 - p) / 0.18 : 1;
      const pulse = 1 + Math.sin(rot.age * 28) * 0.04;
      // True 2.5D Semi-Transparent Hemispherical Kaiten Dome resting on an elliptical ground base!
      const cx = s.owner.x;
      const baseY = s.owner.y + 6;
      const rx = rot.radius * 0.98 * pulse;
      const ryBase = rx * 0.52;      // Ground ellipse vertical radius (2.5D perspective foreshortening)
      const domeH = rx * 0.92;       // Hemisphere height rising above ground base
      const isFire = !!rot.isFire;
      const isThunder = !!rot.isThunder;
      const charged = rot.charge >= 4;

      if (!isFire && !isThunder) {
        // 1. Ground-plane rotating chakra wind ring + subtle prop aura
        G.NejiArt?.drawProp(ctx, 'tenketsuMark', cx, baseY, {
          size: rot.radius * 1.92,
          tiltY: 0.52,
          rotation: rot.age * 11,
          alpha: 0.52 * fade,
          smooth: true,
        });

        // 2. Soft translucent prop vortex compressed into 2.5D dome proportion (keeps center Neji clearly visible!)
        G.NejiArt?.drawProp(ctx, 'kaitenDome', cx, baseY - domeH * 0.42, {
          size: rot.radius * 1.72 * pulse,
          tiltY: 0.78,
          flipX: Math.floor(rot.age * 18) % 2 === 1,
          alpha: 0.28 * fade,
          smooth: true,
        });
      } else if (isFire) {
        // Fire Release: Kaiten molten ground ring under the blazing dome
        ctx.save();
        ctx.globalAlpha = 0.65 * fade;
        const fg = ctx.createRadialGradient(cx, baseY, rx * 0.25, cx, baseY, rx * 1.15);
        fg.addColorStop(0, 'rgba(254, 240, 138, 0.12)');
        fg.addColorStop(0.65, 'rgba(249, 115, 22, 0.36)');
        fg.addColorStop(0.92, 'rgba(220, 38, 38, 0.62)');
        fg.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(cx, baseY, rx * 1.15, ryBase * 1.15, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else {
        // Lightning Release: Kaiten high-voltage electric ground field
        ctx.save();
        ctx.globalAlpha = 0.68 * fade;
        const tg = ctx.createRadialGradient(cx, baseY, rx * 0.22, cx, baseY, rx * 1.18);
        tg.addColorStop(0, 'rgba(233, 213, 255, 0.10)');
        tg.addColorStop(0.62, 'rgba(96, 165, 250, 0.34)');
        tg.addColorStop(0.90, 'rgba(168, 85, 247, 0.62)');
        tg.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.ellipse(cx, baseY, rx * 1.18, ryBase * 1.18, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      // 3. True 2.5D hemispherical glass/flame/plasma shell path: upper dome arch + front elliptical ground curve
      const traceDome = () => {
        ctx.beginPath();
        ctx.ellipse(cx, baseY, rx, domeH, 0, 0, Math.PI, true);
        ctx.ellipse(cx, baseY, rx, ryBase, 0, Math.PI, 0, true);
        ctx.closePath();
      };

      const domeG = ctx.createRadialGradient(
        cx, baseY - domeH * 0.48, rx * 0.14,
        cx, baseY - domeH * 0.22, rx * 1.04
      );
      if (isFire) {
        domeG.addColorStop(0, 'rgba(255, 251, 235, 0.06)');
        domeG.addColorStop(0.52, 'rgba(249, 115, 22, 0.20)');
        domeG.addColorStop(0.84, 'rgba(239, 68, 68, 0.42)');
        domeG.addColorStop(1, 'rgba(254, 240, 138, 0.68)');
      } else if (isThunder) {
        domeG.addColorStop(0, 'rgba(245, 243, 255, 0.05)');
        domeG.addColorStop(0.52, 'rgba(96, 165, 250, 0.20)');
        domeG.addColorStop(0.84, 'rgba(168, 85, 247, 0.44)');
        domeG.addColorStop(1, 'rgba(233, 213, 255, 0.72)');
      } else {
        domeG.addColorStop(0, 'rgba(240, 249, 255, 0.04)');
        domeG.addColorStop(0.58, charged ? 'rgba(253, 224, 71, 0.12)' : 'rgba(56, 189, 248, 0.14)');
        domeG.addColorStop(0.86, charged ? 'rgba(251, 191, 36, 0.30)' : 'rgba(125, 211, 252, 0.32)');
        domeG.addColorStop(1, charged ? 'rgba(254, 240, 138, 0.56)' : 'rgba(224, 242, 254, 0.58)');
      }

      ctx.globalAlpha = fade;
      traceDome();
      ctx.fillStyle = domeG;
      ctx.fill();

      // Crisp luminous 2.5D dome rim highlight
      ctx.strokeStyle = isFire ? 'rgba(254, 215, 170, 0.92)' : isThunder ? 'rgba(233, 213, 255, 0.94)' : charged ? 'rgba(254, 240, 138, 0.85)' : 'rgba(224, 242, 254, 0.80)';
      ctx.lineWidth = (isFire || isThunder) ? 3.2 : 2.8;
      ctx.stroke();

      // 4. Elliptical ground-contact dust & pressure ring
      ctx.globalAlpha = 0.78 * fade;
      ctx.strokeStyle = isFire ? 'rgba(251, 146, 60, 0.85)' : isThunder ? 'rgba(167, 139, 250, 0.88)' : charged ? 'rgba(253, 224, 71, 0.65)' : 'rgba(186, 230, 253, 0.62)';
      ctx.lineWidth = (isFire || isThunder) ? 3.8 : 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, baseY, rx * 1.06, ryBase * 1.06, 0, 0, TAU);
      ctx.stroke();

      // 5. Stacked 2.5D latitude chakra/flame/lightning swirl ribbons wrapping around the hemisphere from base to crown!
      const isExpanded = (rot.p.expandMul || 1) > 1.01;
      const wScale = isExpanded ? clamp(rot.radius / 150, 1, 1.55) : 1;
      ctx.lineCap = 'round';
      const levels = isFire ? [
        { hFrac: 0.06, rFrac: 1.00, spd: 16.5, w: 5.4, col: '#fef08a' },
        { hFrac: 0.34, rFrac: 0.92, spd: -14.5, w: 5.0, col: '#f97316' },
        { hFrac: 0.64, rFrac: 0.72, spd: 18.0, w: 4.2, col: '#ef4444' },
        { hFrac: 0.88, rFrac: 0.40, spd: -20.0, w: 3.2, col: '#fffbeb' },
      ] : isThunder ? [
        { hFrac: 0.08, rFrac: 1.00, spd: 18.0, w: 4.6, col: '#fde047' },
        { hFrac: 0.36, rFrac: 0.92, spd: -16.0, w: 4.4, col: '#60a5fa' },
        { hFrac: 0.66, rFrac: 0.72, spd: 19.5, w: 3.8, col: '#c084fc' },
        { hFrac: 0.88, rFrac: 0.40, spd: -22.0, w: 2.8, col: '#ffffff' },
      ] : [
        { hFrac: 0.06, rFrac: 0.99, spd: 14.5, w: 4.4, col: charged ? '#fef08a' : '#ffffff' },
        { hFrac: 0.36, rFrac: 0.91, spd: -12.5, w: 4.0, col: charged ? '#38bdf8' : '#38bdf8' },
        { hFrac: 0.66, rFrac: 0.70, spd: 16.0, w: 3.4, col: charged ? '#f59e0b' : '#bae6fd' },
        { hFrac: 0.88, rFrac: 0.38, spd: -18.0, w: 2.6, col: '#ffffff' },
      ];
      for (let k = 0; k < levels.length; k++) {
        const lv = levels[k];
        const ly = baseY - domeH * lv.hFrac;
        const lrx = rx * lv.rFrac;
        const lry = ryBase * lv.rFrac;
        const a0 = rot.age * (lv.spd + (lv.spd > 0 ? 1 : -1) * rot.charge * 0.6) + k * 1.7;
        ctx.globalAlpha = 0.88 * fade;
        ctx.strokeStyle = lv.col;
        ctx.lineWidth = (charged ? lv.w + 0.8 : lv.w) * wScale;
        if (isThunder) {
          // Jagged crackling lightning arcs wrapping around the dome latitude!
          const steps = 9;
          ctx.beginPath();
          for (let j = 0; j <= steps; j++) {
            const ang = a0 + (j / steps) * 2.95;
            const jit = (j === 0 || j === steps) ? 0 : Math.sin(rot.age * 55 + k * 7 + j * 4.3) * 7;
            const px = cx + Math.cos(ang) * lrx;
            const py = ly + Math.sin(ang) * lry + jit;
            if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.ellipse(cx, ly, lrx, lry, 0, a0, a0 + (isFire ? 2.85 : 2.45));
          ctx.stroke();
        }
      }
      // 6. Periodic outward 2.5D elliptical expansion pressure wave when Kaiten Expand is active!
      if (isExpanded) {
        const waveP = (rot.age * 1.8) % 1;
        const wrScale = 0.95 + waveP * 0.29;
        ctx.globalAlpha = (1 - waveP) * 0.65 * fade;
        ctx.strokeStyle = isFire ? '#fb923c' : isThunder ? '#c084fc' : '#7dd3fc';
        ctx.lineWidth = (4.2 * (1 - waveP) + 1.2) * wScale;
        ctx.beginPath();
        ctx.ellipse(cx, baseY, rx * wrScale, ryBase * wrScale, 0, 0, TAU);
        ctx.stroke();
      }
      // 7. Captured hostile projectiles pinned onto the 3D spinning Kaiten dome!
      if (rot.captured?.length) {
        const ringCol = isFire ? '#fb923c' : isThunder ? '#c084fc' : '#fde047';
        const trailCol = isFire ? '#fef08a' : isThunder ? '#60a5fa' : '#7dd3fc';
        const frameIdx = Math.floor(rot.age * 12);
        for (const cp of rot.captured) {
          const ringFrac = Math.sqrt(Math.max(0.18, 1 - cp.hFrac * cp.hFrac * 0.85));
          const px = cx + Math.cos(cp.ang) * rx * ringFrac;
          const py = baseY - domeH * cp.hFrac + Math.sin(cp.ang) * ryBase * ringFrac;
          const isBack = Math.sin(cp.ang) < 0;
          const alpha = (isBack ? 0.62 : 0.98) * fade;
          const rr = Math.max(8, cp.r * 1.35);

          // Short orbital chakra trail behind the pinned projectile
          ctx.save();
          ctx.globalAlpha = alpha * 0.7;
          ctx.strokeStyle = trailCol;
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.ellipse(cx, baseY - domeH * cp.hFrac, rx * ringFrac, ryBase * ringFrac, 0, cp.ang - 0.36, cp.ang);
          ctx.stroke();
          ctx.restore();

          // Chakra lock ring holding the projectile on the dome surface
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ringCol;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(px, py, rr, 0, TAU);
          ctx.stroke();
          if (cp.vis && G.VFX?.draw && cp.vis.proj) {
            ctx.restore();
            G.VFX.draw(ctx, cp.vis.proj, cp.vis.pal, px, py, {
              angle: cp.ang + Math.PI * 0.5,
              alpha,
              scale: cp.vis.projScale || (cp.r >= 8 ? 1.45 : 1.05),
              frame: frameIdx,
            });
          } else {
            ctx.fillStyle = cp.color || '#ff7a9e';
            ctx.beginPath();
            ctx.arc(px, py, Math.max(4.5, cp.r * 0.85), 0, TAU);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px - 1.5, py - 1.5, Math.max(2, cp.r * 0.32), 0, TAU);
            ctx.fill();
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // 3a. Auto-Kaiten Charge Card pips above Neji's head when Auto-Kaiten system is active!
    if (s.autoKaiten.active && s.autoKaiten.maxCharges > 0) {
      const ak = s.autoKaiten;
      const total = ak.maxCharges;
      const spacing = 10;
      const startX = s.owner.x - ((total - 1) * spacing) * 0.5;
      const scale = s.owner.anim?.scale || 1;
      const py = s.owner.y - Math.max(80, Math.round(64 * scale) + 16);
      ctx.save();
      for (let i = 0; i < total; i++) {
        const px = startX + i * spacing;
        const filled = i < ak.charges;
        const recharging = i === ak.charges && ak.regenSec > 0;
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, TAU);
        ctx.fillStyle = filled ? '#38bdf8' : 'rgba(15, 23, 42, 0.55)';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = filled ? '#e0f2fe' : 'rgba(125, 211, 252, 0.42)';
        ctx.stroke();
        if (filled) {
          ctx.beginPath();
          ctx.arc(px - 0.8, py - 0.8, 1.3, 0, TAU);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        } else if (recharging && ak.regenT > 0) {
          const frac = clamp(ak.regenT / ak.regenSec, 0, 1);
          ctx.beginPath();
          ctx.arc(px, py, 4.4, -Math.PI * 0.5, -Math.PI * 0.5 + frac * TAU);
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3a. Instant Execution "破!" Reticle on low-HP executable targets + Flash Execution Impact!
    for (const e of enemiesIn(s.owner.x, s.owner.y, 260)) {
      if (!isExecutable(s, e)) continue;
      const pulse = 1 + Math.sin(s.clock * 18) * 0.14;
      ctx.save();
      ctx.translate(e.x, e.y - 34);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 13px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('破', 0, 1);
      ctx.restore();
    }
    for (const fx of s.execFx) {
      const p = clamp(fx.age / fx.life, 0, 1);
      const a = 1 - p;
      const len = 42 + p * 64;
      ctx.save();
      ctx.globalAlpha = a;
      // Expanding emerald-gold meridian rupture ring
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 4 * a + 1;
      ctx.beginPath();
      ctx.ellipse(fx.x, fx.y + 8, 22 + p * 68, (22 + p * 68) * 0.58, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 7 * a + 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx.x - len, fx.y - len * 0.65);
      ctx.lineTo(fx.x + len, fx.y + len * 0.65);
      ctx.moveTo(fx.x + len, fx.y - len * 0.65);
      ctx.lineTo(fx.x - len, fx.y + len * 0.65);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * a + 0.8;
      ctx.stroke();
      ctx.restore();
    }

    // 3a-2. Crisp Martial-Arts Close-Range Palm Cleave Arcs (left/right alternating Gentle Fist sweeps!)
    for (const pa of s.palmArcs) {
      const p = clamp(pa.age / pa.life, 0, 1);
      const a = 1 - p;
      const sweep = pa.heavy ? 1.55 : 1.15;
      const startA = pa.angle - sweep * 0.5 * pa.side;
      const endA = pa.angle + sweep * 0.5 * pa.side;
      const r = pa.radius * (0.72 + p * 0.38);
      ctx.save();
      ctx.translate(pa.x, pa.y);
      ctx.lineCap = 'round';
      ctx.strokeStyle = pa.heavy ? '#38bdf8' : '#7dd3fc';
      ctx.lineWidth = (pa.heavy ? 14 : 9) * a + 2;
      ctx.globalAlpha = a * 0.72;
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.min(startA, endA), Math.max(startA, endA));
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (pa.heavy ? 5.5 : 3.5) * a + 1;
      ctx.globalAlpha = a * 0.95;
      ctx.stroke();
      ctx.restore();
    }

    // 3b. Lv.7 Eight Trigrams Vacuum Wall Palm (Symmetrical Crushing Chakra Walls!)
    for (const w of s.airWalls) {
      const prog = clamp(w.age / w.clashAt, 0, 1);
      const curDist = w.radius * (1 - prog * 0.92);
      const fade = w.clashed ? clamp(1 - (w.age - w.clashAt) / Math.max(0.05, w.life - w.clashAt), 0, 1) : 1;
      const nx = Math.cos(w.axis), ny = Math.sin(w.axis);
      // Subtle clash target line on ground
      if (!w.clashed) {
        ctx.save();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(w.cx - nx * curDist, w.cy - ny * curDist);
        ctx.lineTo(w.cx + nx * curDist, w.cy + ny * curDist);
        ctx.stroke();
        ctx.restore();
      }
      for (const side of [-1, 1]) {
        const wx = w.cx + nx * curDist * side;
        const wy = w.cy + ny * curDist * side;
        const faceAng = Math.atan2(-ny * side, -nx * side);
        // Translucent glowing cyan-white compressed air barrier wall
        ctx.save();
        ctx.translate(wx, wy - 10);
        ctx.rotate(faceAng);
        ctx.globalAlpha = 0.68 * fade;
        const wallH = 128 + prog * 36;
        const grad = ctx.createLinearGradient(-22, 0, 18, 0);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
        grad.addColorStop(0.55, 'rgba(125, 211, 252, 0.72)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.96)');
        ctx.fillStyle = grad;
        ctx.fillRect(-22, -wallH * 0.5, 40, wallH);
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(16, -wallH * 0.52);
        ctx.lineTo(16, wallH * 0.52);
        ctx.stroke();
        ctx.restore();
        G.NejiArt?.drawProp(ctx, 'vacuumWall', wx, wy - 10, {
          size: 124 + prog * 30,
          rotation: faceAng,
          alpha: 0.94 * fade,
          smooth: true,
        });
      }
      if (w.clashed) {
        const cp = clamp((w.age - w.clashAt) / Math.max(0.05, w.life - w.clashAt), 0, 1);
        ctx.save();
        ctx.globalAlpha = (1 - cp) * 0.85;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 6 * (1 - cp) + 1.5;
        ctx.beginPath();
        ctx.ellipse(w.cx, w.cy, w.radius * (0.35 + cp * 0.75), w.radius * (0.22 + cp * 0.45), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Flying Pure 2.5D Air Palms, Hazan Strikes, Fire Spirals/Waves, Close Gentle Fist Thrusts & Reflected Bullets
    for (const sh of s.shots) {
      if (sh.isFire) {
        const len = sh.kind === 'fireWave' ? 44 : 32;
        const coreR = sh.kind === 'fireWave' ? 14 : 10;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = sh.kind === 'fireWave' ? 14 : 10;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(sh.x - Math.cos(sh.angle) * len, sh.y - Math.sin(sh.angle) * len);
        ctx.lineTo(sh.x, sh.y);
        ctx.stroke();
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = sh.kind === 'fireWave' ? 8 : 5.5;
        ctx.globalAlpha = 0.82;
        ctx.stroke();
        const fg = ctx.createRadialGradient(sh.x, sh.y, 1, sh.x, sh.y, coreR * 1.5);
        fg.addColorStop(0, '#fffbeb');
        fg.addColorStop(0.45, '#fde047');
        fg.addColorStop(0.78, '#f97316');
        fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.globalAlpha = 0.96;
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, coreR * 1.5, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (sh.origVis && G.VFX?.draw && sh.origVis.proj) {
          G.VFX.draw(ctx, sh.origVis.proj, sh.origVis.pal, sh.x, sh.y, {
            angle: sh.angle, alpha: 0.96, scale: sh.origVis.projScale || ((sh.origR || 7) >= 8 ? 1.4 : 1.05),
            frame: Math.floor(sh.age * 14),
          });
        }
        continue;
      }
      if (sh.isThunder) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 10;
        ctx.globalAlpha = 0.60;
        ctx.beginPath();
        ctx.moveTo(sh.x - Math.cos(sh.angle) * 34, sh.y - Math.sin(sh.angle) * 34);
        ctx.lineTo(sh.x, sh.y);
        ctx.stroke();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.95;
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, 7, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (sh.origVis && G.VFX?.draw && sh.origVis.proj) {
          G.VFX.draw(ctx, sh.origVis.proj, sh.origVis.pal, sh.x, sh.y, {
            angle: sh.angle, alpha: 0.96, scale: sh.origVis.projScale || ((sh.origR || 7) >= 8 ? 1.4 : 1.05),
            frame: Math.floor(sh.age * 14),
          });
        }
        continue;
      }
      const len = sh.kind === 'gentle' ? 24 : sh.kind === 'airPalm' ? 42 : sh.kind === 'reflected' ? 26 : 50;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = sh.kind === 'reflected' ? '#fde047' : '#7dd3fc';
      ctx.lineWidth = sh.kind === 'vacuum' ? 8 : sh.kind === 'airPalm' ? 5.5 : 3.5;
      ctx.globalAlpha = 0.58;
      ctx.beginPath();
      ctx.moveTo(sh.x - Math.cos(sh.angle) * len, sh.y - Math.sin(sh.angle) * len);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();
      ctx.restore();

      const key = (sh.kind === 'gentle' || sh.kind === 'reflected') ? 'gentlePalm' : sh.kind === 'airPalm' ? 'airPalm' : 'vacuumWall';
      G.NejiArt?.drawProp(ctx, key, sh.x, sh.y, { size: sh.size, rotation: sh.angle, smooth: true });
      if (sh.kind === 'reflected' && sh.origVis && G.VFX?.draw && sh.origVis.proj) {
        G.VFX.draw(ctx, sh.origVis.proj, sh.origVis.pal, sh.x, sh.y, {
          angle: sh.angle, alpha: 0.95, scale: sh.origVis.projScale || ((sh.origR || 7) >= 8 ? 1.4 : 1.05),
          frame: Math.floor(sh.age * 14),
        });
      }
    }

    // 4b. Flickering flame indicator on enemies afflicted with Fire Release Burn!
    for (const e of s.burns.keys()) {
      if (!targetable(e)) continue;
      const fh = 10 + Math.sin(s.clock * 22 + e.x * 0.1) * 3;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(e.x - 5, e.y - 10);
      ctx.quadraticCurveTo(e.x, e.y - 10 - fh * 1.35, e.x + 5, e.y - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(e.x - 2.4, e.y - 10);
      ctx.quadraticCurveTo(e.x, e.y - 10 - fh * 0.8, e.x + 2.4, e.y - 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4b-2. Electric paralysis lock visual on enemies held in place by Thunder Kaiten!
    for (const [e, pr] of s.paralyses.entries()) {
      if (!targetable(e) || pr.until <= s.clock) continue;
      const pulse = 0.85 + Math.sin(s.clock * 28 + e.x) * 0.15;
      ctx.save();
      ctx.globalAlpha = 0.88 * pulse;
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, (e.r || 12) * 1.25, (e.r || 12) * 0.72, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, (e.r || 12) * 1.05, (e.r || 12) * 0.60, 0, 0, TAU);
      ctx.stroke();
      for (let k = 0; k < 2; k++) {
        const sgn = k === 0 ? 1 : -1;
        const j1 = Math.sin(s.clock * 60 + k * 5 + e.y) * 5;
        const j2 = Math.cos(s.clock * 54 + k * 3 + e.x) * 5;
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(e.x - 10 * sgn, e.y - 24);
        ctx.lineTo(e.x + j1, e.y - 14);
        ctx.lineTo(e.x - j2, e.y - 7);
        ctx.lineTo(e.x + 10 * sgn, e.y - 2);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4c. Thunder Release: Kaiten Chain Lightning Bolts & Sky Thunder Pillars!
    for (const lb of s.lightningBolts) {
      const p = clamp(lb.age / lb.life, 0, 1);
      const a = 1 - p;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = lb.sky ? '#a855f7' : '#60a5fa';
      ctx.lineWidth = (lb.sky ? 13 : 7) * a + 2;
      ctx.globalAlpha = a * 0.65;
      ctx.beginPath();
      lb.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
      ctx.stroke();
      ctx.strokeStyle = lb.sky ? '#fde047' : '#e0f2fe';
      ctx.lineWidth = (lb.sky ? 5 : 2.8) * a + 1;
      ctx.globalAlpha = a * 0.98;
      ctx.stroke();
      if (lb.sky) {
        const last = lb.pts[lb.pts.length - 1];
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3.5 * a + 1;
        ctx.globalAlpha = a * 0.85;
        ctx.beginPath();
        ctx.ellipse(last.x, last.y, 26 + p * 54, (26 + p * 54) * 0.58, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Tenketsu Seal Bursts & 64-Palm Finisher Shockwaves (flat 2.5D ground plane!)
    for (const b of s.bursts) {
      const p = clamp(b.age / b.life, 0, 1);
      G.NejiArt?.drawProp(ctx, b.key, b.x, b.y, {
        size: b.size * (0.65 + p * 0.55),
        tiltY: b.key === 'finalBurst' ? 0.64 : 1,
        rotation: b.rot ?? (b.age * 4),
        alpha: (1 - p) * 0.95,
        smooth: true,
      });
    }

    // 6. Crisp Chakra Sparks
    for (const pt of s.particles) {
      const p = clamp(pt.age / pt.life, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (1 - p * 0.4), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 6b. Authentic MapleStory Damage Number Engine:
    // Stacked vertical tower + alternating zigzag + per-digit alternating Y wave & micro-tilt + overshoot bounce + crit shake & starburst!
    if (s.comboNums.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const cn of s.comboNums) {
        const p = clamp(cn.age / cn.life, 0, 1);
        const a = p > 0.70 ? (1 - p) / 0.30 : 1;
        // Overshoot punch-scale bounce: 1.45 -> 0.94 -> 1.00
        let sc = 1.0;
        if (cn.age < 0.06) sc = 1.45 - 0.51 * (cn.age / 0.06);
        else if (cn.age < 0.12) sc = 0.94 + 0.06 * ((cn.age - 0.06) / 0.06);
        // Critical hit trauma shake during first 0.14s
        let sx = 0, sy = 0;
        if (cn.crit && cn.age < 0.14) {
          const mag = (cn.huge ? 6.5 : 4.0) * (1 - cn.age / 0.14);
          sx = Math.sin(cn.age * 190 + cn.seed) * mag;
          sy = Math.cos(cn.age * 230 + cn.seed * 1.7) * mag * 0.7;
        }
        const fSize = cn.huge ? 22 : cn.gold ? 15 : 13;
        const stepX = fSize * 0.62;
        const chars = cn.text;
        const startX = -((chars.length - 1) * stepX) * 0.5;

        ctx.save();
        ctx.translate(cn.x + sx, cn.y + sy);
        ctx.scale(sc, sc);
        ctx.globalAlpha = a;

        // MapleStory Crit Starburst Icon tucked at top-left of crit numbers!
        if (cn.crit) {
          const starX = startX - fSize * 0.55;
          const starY = -fSize * 0.22;
          const sr = cn.huge ? 9.5 : 5.5;
          ctx.fillStyle = cn.huge ? '#ef4444' : '#f97316';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const r = k % 2 === 0 ? sr : sr * 0.42;
            const ang = (k / 8) * TAU - 0.3;
            const px = starX + Math.cos(ang) * r;
            const py = starY + Math.sin(ang) * r;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Render each digit with MapleStory's iconic alternating vertical wave & slight playful tilt!
        ctx.font = `900 ${fSize}px "Arial Black", "Microsoft JhengHei", sans-serif`;
        ctx.lineWidth = cn.huge ? 5 : cn.gold ? 3.8 : 3.2;
        ctx.strokeStyle = cn.huge ? '#451a03' : cn.crit ? '#7c2d12' : '#052e16';
        const fillCol = cn.huge ? '#fde047' : cn.crit ? '#fb923c' : cn.gold ? '#fef08a' : '#86efac';
        for (let di = 0; di < chars.length; di++) {
          const dx = startX + di * stepX;
          const dy = (di % 2 === 0 ? -1.6 : 1.6);
          const rot = (di % 2 === 0 ? -0.065 : 0.065);
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(rot);
          ctx.strokeText(chars[di], 0, 0);
          ctx.fillStyle = fillCol;
          ctx.fillText(chars[di], 0, 0);
          ctx.restore();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 7. Crystal-Clear 64/128-Palm Choreography Callout Banner + Live Rolling HIT Counter + Step Dots!
    if (s.domain && s.domain.banner) {
      const dom = s.domain;
      const bn = dom.banner;
      const pDom = clamp(dom.age / dom.life, 0, 1);
      const fade = pDom > 0.86 ? (1 - pDom) / 0.14 : 1;
      const pop = bn.age < 0.12 ? (1.35 - 0.35 * (bn.age / 0.12)) : 1.0;
      const bx = dom.x;
      const by = dom.y - Math.min(108, dom.radius * 0.62) - 18;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(pop, pop);
      ctx.globalAlpha = fade;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (dom.hitCount > 0) {
        const hitStr = dom.hitCount >= dom.targetHits ? `${dom.hitCount} HIT!!` : `${dom.hitCount} HIT`;
        ctx.font = dom.hitCount >= dom.targetHits
          ? '900 22px "Arial Black", "Microsoft JhengHei", sans-serif'
          : '900 18px "Arial Black", "Microsoft JhengHei", sans-serif';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#052e16';
        ctx.strokeText(hitStr, 0, -24);
        ctx.fillStyle = dom.hitCount >= dom.targetHits ? '#fde047' : '#ecfdf5';
        ctx.fillText(hitStr, 0, -24);
      }
      ctx.font = bn.isLast
        ? '900 28px "Microsoft JhengHei", "PingFang TC", sans-serif'
        : '900 21px "Microsoft JhengHei", "PingFang TC", sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = bn.isLast ? 7 : 5.5;
      ctx.strokeStyle = '#052e16';
      ctx.strokeText(bn.text, 0, 0);
      ctx.fillStyle = bn.isLast ? '#fef08a' : '#86efac';
      ctx.fillText(bn.text, 0, 0);

      // Step progress pips (2 -> 4 -> 8 -> 16 -> 32 -> 64 / 128) so player reads the combo escalation instantly!
      const total = bn.total || 6;
      const spacing = 12;
      const startX = -((total - 1) * spacing) * 0.5;
      for (let i = 0; i < total; i++) {
        const lit = i < bn.step;
        ctx.beginPath();
        ctx.arc(startX + i * spacing, 20, lit ? 4 : 2.6, 0, TAU);
        ctx.fillStyle = lit ? (i === total - 1 ? '#fde047' : '#4ade80') : 'rgba(220, 252, 231, 0.32)';
        ctx.fill();
        if (lit) {
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = '#052e16';
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // Hook G.Combat lifecycle (forwarding all arguments!)
  const C = G.Combat;
  const prevTick = C.tick, prevClear = C.clearFields;
  const prevDrawGround = C.drawGroundFields, prevDrawAir = C.drawAirFields;

  // Pre-resolve bullet reflection/crushing so hostile projectiles hitting active Kaiten or Air Wall are deflected BEFORE hurting Neji!
  function preResolveReflect(owner) {
    if (!valid(owner) || G.Game?.state !== 'playing' || owner.frozen) return;
    const s = stateFor(owner);
    if (!s) return;
    if (!s.rotation) {
      const mAuto = moveByMode(owner, 'neji-auto-kaiten');
      if (mAuto) {
        syncAutoKaiten(s, mAuto, 0);
        if (s.autoKaitenGap <= 0 && s.autoKaiten.charges >= 1 && hasIncomingProjectileThreat(owner)) {
          castAutoKaiten(s, mAuto);
        }
      }
    }
    if (s.rotation) {
      const variant = s.rotation.isFire ? 'fire' : s.rotation.isThunder ? 'thunder' : 'normal';
      const ref = reflectEnemyBulletsIn(s, owner.x, owner.y, s.rotation.radius, s.rotation.m, false, variant, s.rotation);
      if (ref > 0) {
        const chargeCap = s.rotation.p.chargeCap || 12;
        s.rotation.charge = Math.min(chargeCap, s.rotation.charge + ref * 2);
        s.rotation.radius = computeRotationRadius(s.rotation);
      }
    }
    for (const w of s.airWalls) {
      if (w.clashed) continue;
      const prog = clamp(w.age / w.clashAt, 0, 1);
      const curDist = w.radius * (1 - prog * 0.92);
      const nx = Math.cos(w.axis), ny = Math.sin(w.axis);
      for (const side of [-1, 1]) {
        reflectEnemyBulletsIn(s, w.cx + nx * curDist * side, w.cy + ny * curDist * side, 62, w.m, true);
      }
    }
  }

  const prevResolve = C.resolve;
  C.clearFields = function (...args) {
    clear();
    return prevClear.apply(this, args);
  };
  C.resolve = function (dt, pl, ...rest) {
    const p = pl || G.Game?.player;
    if (valid(p)) preResolveReflect(p);
    if (p === G.Game?.player) {
      for (const cl of G.SelfClones?.actors?.() || []) if (valid(cl)) preResolveReflect(cl);
    }
    return prevResolve.call(this, dt, pl, ...rest);
  };
  C.tick = function (dt, pl, ...rest) {
    const res = prevTick.call(this, dt, pl, ...rest);
    const p = pl || G.Game?.player;
    if (valid(p)) tickActor(p, dt);
    if (p === G.Game?.player) {
      for (const cl of G.SelfClones?.actors?.() || []) if (valid(cl)) tickActor(cl, dt);
    }
    return res;
  };
  C.drawGroundFields = function (ctx, ...rest) {
    const res = prevDrawGround.call(this, ctx, ...rest);
    for (const s of states.values()) if (stateLegal(s)) drawGround(ctx, s);
    return res;
  };
  C.drawAirFields = function (ctx, ...rest) {
    const res = prevDrawAir.call(this, ctx, ...rest);
    for (const s of states.values()) if (stateLegal(s)) drawAir(ctx, s);
    return res;
  };

  // Register Quantity +1 consumers per digiMode
  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('neji-gentle-fist', (player, move) => ({ 柔拳連掌數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-air-palm', (player, move) => ({ 八卦空掌連擊數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-rotation', (player, move) => ({ 回天斬擊波次: profile(player, move).ticks }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-fire-rotation', (player, move) => ({ 火遁回天斬擊波次: profile(player, move).ticks }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-thunder-rotation', (player, move) => ({ 雷遁回天斬擊波次: profile(player, move).ticks }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-kaiten-expand', (player, move) => ({ 回天半徑倍率: Number(profile(player, move).sizeMul.toFixed(2)) }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-kaiten-extend', (player, move) => ({ 回天延長秒數: Number(profile(player, move).durAdd.toFixed(2)) }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-auto-kaiten', (player, move) => ({ 自動回天卡上限: profile(player, move).maxCharges }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-byakugan', (player, move) => ({ 白眼鎖定目標: profile(player, move).targets }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-vacuum-wall', (player, move) => ({ 破山擊波數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-air-wall', (player, move) => ({ 空壁掌合圍組數: profile(player, move).pairs }));
  }

  // Kaiten 65% DR + Lv.3 Byakugan lethal-save Extreme Rotation!
  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        // Close-combat Gentle Fist deflection: -10% damage taken while fighting enemies up close!
        if (enemiesIn(this.x, this.y, 165).length) dmg = dmg * 0.90;
        if (s.rotation) dmg = dmg * (1 - s.rotation.p.dr);
        const mBya = moveByMode(this, 'neji-byakugan');
        if (mBya && !s.byakugan.saveUsed && rank(mBya) >= 3 && this.hp - dmg <= 0) {
          s.byakugan.saveUsed = true;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.38));
          const mRot = moveByMode(this, 'neji-rotation') || mBya;
          castRotation(s, mRot, true);
          return;
        }
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoNeji = {
    dex: DEX,
    MODES,
    supports,
    profile,
    stateFor,
    clear,
    stopped,
    activeFor: owner => stateFor(owner)?.pose || null,
    statusFor: (owner, move) => {
      const s = stateFor(owner);
      if (!s) return null;
      const mode = move?.digiMode;
      if (mode === 'neji-rotation' && s.rotation && !s.rotation.isFire && !s.rotation.isThunder) {
        const capN = s.rotation.captured?.length || 0;
        return { label: `回天 ${capN > 0 ? '捲' + capN : (s.rotation.charge > 0 ? '+' + s.rotation.charge : '彈反')}`, fraction: 1 - s.rotation.age / s.rotation.ttl };
      }
      if (mode === 'neji-fire-rotation' && s.rotation && s.rotation.isFire) {
        const capN = s.rotation.captured?.length || 0;
        return { label: `火回天 ${capN > 0 ? '捲' + capN : (s.rotation.charge > 0 ? '+' + s.rotation.charge : '烈焰')}`, fraction: 1 - s.rotation.age / s.rotation.ttl };
      }
      if (mode === 'neji-thunder-rotation' && s.rotation && s.rotation.isThunder) {
        const capN = s.rotation.captured?.length || 0;
        return { label: `雷回天 ${capN > 0 ? '捲' + capN : (s.rotation.charge > 0 ? '+' + s.rotation.charge : '雷電')}`, fraction: 1 - s.rotation.age / s.rotation.ttl };
      }
      if (mode === 'neji-64palms' && s.domain) {
        return { label: `${s.domain.hitCount}掌`, fraction: 1 - s.domain.age / s.domain.life };
      }
      if (mode === 'neji-kaiten-expand') {
        return { label: `半徑 ×${profile(owner, move).sizeMul.toFixed(2)}`, fraction: 0 };
      }
      if (mode === 'neji-kaiten-extend') {
        return { label: `延時 +${profile(owner, move).durAdd.toFixed(1)}s`, fraction: 0 };
      }
      if (mode === 'neji-auto-kaiten') {
        const ak = s.autoKaiten;
        if (!ak.active) return { label: '待機', fraction: 0 };
        if (ak.charges >= ak.maxCharges) return { label: `卡 ${ak.charges}/${ak.maxCharges}`, fraction: 0 };
        const rem = Math.max(0, ak.regenSec - ak.regenT);
        return { label: `卡 ${ak.charges}/${ak.maxCharges} ${rem.toFixed(0)}s`, fraction: clamp(1 - ak.regenT / Math.max(0.1, ak.regenSec), 0, 1) };
      }
      if (mode === 'neji-byakugan') {
        return { label: s.byakugan.active ? '白眼開' : '待機', fraction: 0 };
      }
      const cdMap = {
        'neji-gentle-fist': 'gentle',
        'neji-air-palm': 'airPalm',
        'neji-rotation': 'rotation',
        'neji-fire-rotation': 'fireRotation',
        'neji-thunder-rotation': 'thunderRotation',
        'neji-vacuum-wall': 'vacuum',
        'neji-64palms': 'palms64',
        'neji-air-wall': 'airWall',
      };
      const cdKey = cdMap[mode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: s.byakugan.active ? '白眼開' : '柔拳', fraction: 0 };
    },
  };
})();
