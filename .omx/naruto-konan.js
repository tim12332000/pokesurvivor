/* Konan (dex 30024) — Authentic Shippuden "Angel of Amegakure" Paper Ninjutsu & 600 Billion Paper Bombs Combat System.
 *
 * 7-Skill Canon Kit (6 active Quantity +1 consumers + permanent Paper Angel Awakening):
 *   Lv.1 naruto-konan             (konan-shuriken)    : Origami Paper Shuriken Barrage — sticks glowing explosive tags (3 stacks -> Paper Flower Chain Detonation!)
 *   Lv.2 naruto-konan-butterflies (konan-butterflies) : Shikigami Paper Butterflies — graceful homing origami butterflies that ignite on contact!
 *   Lv.3 naruto-konan-clone       (konan-clone)       : Paper Clone Decoy — taunts & pulls nearby enemies into a whirling paper vortex, then erupts in a huge tag explosion!
 *   Lv.4 naruto-konan-angel       (konan-angel)       : Paper Angel Awakening — permanent flapping white paper wings hover, protective paper vortex aura, +crit/speed/dmg, Lv.3 Paper Scatter lethal save!
 *   Lv.5 naruto-konan-spears      (konan-spears)      : Shikigami Paper Spears — massive piercing origami lances that detonate every explosive tag along their path!
 *   Lv.6 naruto-konan-rain        (konan-rain)        : Angel's Paper Rain — rains vertical hardened paper spears & explosive tags from above across the densest horde!
 *   Lv.7 naruto-konan-600b        (konan-600b)        : Paper Person of God (600 Billion Paper Bombs!) — splits open a flat 2.5D Paper Sea Abyss, igniting a 36/64-hit MapleStory-style rising crimson-gold detonation tower culminating in a colossal 600-Billion Blast!
 */
(() => {
  'use strict';
  if (!window.G || !G.Combat || G.NarutoKonan) return;

  const DEX = 30024;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'konan-paper-shield',
    'konan-thunder-shield',
    'konan-ice-paper',
    'konan-shuriken',
    'konan-butterflies',
    'konan-clone',
    'konan-angel',
    'konan-600b',
    'konan-spears',
  ]);

  const states = new Map();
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

  function removeAngelBuffs(s) {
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

  function clear() {
    for (const s of states.values()) removeAngelBuffs(s);
    states.clear();
  }

  function stateFor(owner) {
    if (!valid(owner)) return null;
    let s = states.get(owner);
    if (s && (s.world !== G.World || s.epoch !== epoch())) {
      removeAngelBuffs(s);
      states.delete(owner);
      s = null;
    }
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, moving: false,
        cooldowns: { shuriken: 2.2, icePaper: 1.8, butterflies: 4.5, clone: 6.5, spears: 8.5, sea600b: 9.0 },
        pose: null,
        shots: [],        // Paper shurikens & piercing paper spears
        iceSheets: [],    // Zero-damage frost-slow origami ice papers
        butterflies: [],  // Homing origami paper butterflies
        clones: [],       // Taunting explosive paper clones
        rains: [],        // Falling vertical paper rain spears
        sea: null,        // Active 600-Billion Paper Bombs Abyss domain
        bursts: [],       // Paper explosion & vortex bursts
        pillars: [],      // 8-direction fiery tag blast pillars
        paperGuards: [],  // Gaara-inspired independent floating origami paper sheets (block bullets, absorb damage, & swoop to slash enemies!)
        ultSwarm: [],     // 600B Finisher & clone dissolution swirling origami paper swarm!
        lightningArcs: [],// Active jagged electric arcs for Thunder Paper Shield VFX!
        comboNums: [],    // MapleStory-style rising stacked crimson-gold detonation towers
        particles: [],    // Drifting white origami paper sheets & fiery embers
        tags: new Map(),  // enemy -> { stacks, until }
        frostMarks: new Map(), // enemy -> until (visual frost marker from Ice Paper)
        angel: { active: false, lastLvl: 0, dmgMul: 1, auraT: 0.4, saveUsed: false },
        spdApplied: 0,
        critApplied: 0,
        invulnUntil: 0,
        paperDrUntil: 0,
        shieldFlash: 0,
        shieldBroken: false,
        lastHealAt: -99,
        lastChainAt: -99,
        lastCounterAt: -99,
        darkSky: null,
        lastSfxAt: new Map(),
      };
      states.set(owner, s);
    }
    return s;
  }

  function playSfxThrottled(s, name, minGap = 0.20) {
    const last = s.lastSfxAt.get(name) ?? -99;
    if (s.clock - last < minGap) return;
    s.lastSfxAt.set(name, s.clock);
    if (G.SFX?.[name]) G.SFX[name]();
  }

  function thunderProfile(a) {
    const m = moveByMode(a, 'konan-thunder-shield');
    if (!m) return { active: false, L: 0, bonusSheets: 0, bonusShield: 0, boltDmg: 0, chains: 0, chainR: 0, counterDmg: 0, moveId: 'naruto-konan-thunder-shield' };
    const L = rank(m);
    const atk = a?.atk ?? 1;
    return {
      active: true, L, moveId: m.id,
      bonusSheets: [1, 2, 2, 3, 4][L - 1],
      bonusShield: 0,
      boltDmg: [14, 19, 25, 33, 43][L - 1] * atk,
      chains: [1, 1, 2, 2, 3][L - 1],
      chainR: [125, 136, 148, 160, 175][L - 1],
      counterDmg: [55, 75, 100, 130, 165][L - 1] * atk,
    };
  }

  function pushLightningArc(s, x1, y1, x2, y2, opts = {}) {
    const cap = isSelfClone(s.owner) ? 6 : 20;
    if (s.lightningArcs.length >= cap) s.lightningArcs.shift();
    s.lightningArcs.push({
      x1, y1, x2, y2,
      age: 0,
      life: opts.life || 0.22,
      color: opts.color || '#38bdf8',
      core: opts.core || '#ffffff',
      width: opts.width || 2.8,
      seed: Math.random() * 1000,
    });
  }

  function profile(a, m) {
    const L = rank(m);
    const Q = Math.max(0, Math.min(20, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const atk = a?.atk ?? 1;
    const cdMul = a?.cdMul ?? 1;
    const mode = typeof m === 'string' ? m : (m?.digiMode || 'konan-paper-shield');

    if (mode === 'konan-paper-shield') {
      // Primary Core Output + Consumable Paper Shield Swarm (Gaara-style real shield absorption + Quantity +3/pick up to 88!)
      const angelLvl = moveByMode(a, 'konan-angel')?.lvl || 0;
      const tp = thunderProfile(a);
      const rawCount = Math.min(88, [8, 11, 14, 18, 22][L - 1] + angelLvl * 2 + tp.bonusSheets + Q * 3);
      const count = isSelfClone(a) ? Math.min(12, Math.max(4, Math.round(rawCount * 0.35))) : rawCount;
      const perSheetShield = Math.round(6 + (L - 1) * 1.8 + Math.max(1, a?.level || 1) * 0.45);
      return {
        kind: 'paperShield', L, Q, count,
        perSheetShield,
        thunder: tp,
        cd: 0,
        dmg: [24, 32, 41, 52, 66][L - 1] * atk,
        popDmg: [145, 190, 246, 315, 405][L - 1] * atk,
        atkCd: Math.max(0.46, 0.72 - (L - 1) * 0.05),
        hitsPerSheet: 2,
        rechargeAttack: Math.max(1.80, (3.4 - (L - 1) * 0.22) * cdMul),
        rechargeShield: Math.max(3.80, (7.6 - (L - 1) * 0.45) * cdMul),
        range: 315,
      };
    }
    if (mode === 'konan-thunder-shield') {
      const tp = thunderProfile(a);
      return { kind: 'thunderShield', L, Q, ...tp, cd: 0 };
    }
    if (mode === 'konan-ice-paper') {
      const count = Math.min(22, [6, 8, 10, 12, 14][L - 1] + Q * 2);
      return {
        kind: 'icePaper', L, Q, count,
        cd: Math.max(2.4, [5.6, 5.1, 4.6, 4.1, 3.6][L - 1] * cdMul),
        slowMob: [0.45, 0.52, 0.58, 0.64, 0.70][L - 1],
        slowBoss: [0.20, 0.24, 0.28, 0.32, 0.36][L - 1],
        durMob: [2.6, 3.0, 3.4, 3.8, 4.2][L - 1],
        durBoss: [1.8, 2.1, 2.4, 2.7, 3.0][L - 1],
        range: 360,
      };
    }
    if (mode === 'konan-shuriken') {
      const count = Math.min(12, 1 + Q);
      return {
        kind: 'plane', L, Q, count,
        pierce: L, // Lv.1..5 -> 1..5 pierces (+1 pierce per upgrade)
        cd: Math.max(2.6, (5.2 - (L - 1) * 0.30) * cdMul),
        dmg: [125, 160, 205, 260, 330][L - 1] * atk,
        range: 420,
      };
    }
    if (mode === 'konan-butterflies') {
      const count = Math.min(14, [4, 5, 6, 7, 8][L - 1] + Q);
      return {
        kind: 'butterflies', L, Q, count,
        cd: Math.max(8.5, (15.0 - (L - 1) * 0.75) * cdMul),
        dmg: [125, 162, 208, 265, 340][L - 1] * atk,
        blastR: [76, 86, 96, 106, 118][L - 1],
        range: 430,
      };
    }
    if (mode === 'konan-clone') {
      const count = Math.min(4, (L >= 4 ? 2 : 1) + Q);
      return {
        kind: 'clone', L, Q, count,
        cd: Math.max(13.5, (23.0 - (L - 1) * 1.00) * cdMul),
        dmg: [680, 880, 1140, 1460, 1880][L - 1] * atk,
        radius: [205, 222, 240, 260, 282][L - 1],
        dur: 1.40,
        range: 350,
      };
    }
    if (mode === 'konan-angel') {
      return {
        kind: 'angel', L, Q,
        cd: 0,
        dmgMul: [1.18, 1.28, 1.38, 1.50, 1.64][L - 1],
        critBonus: [0.18, 0.23, 0.28, 0.33, 0.38][L - 1],
        speedBonus: [0.14, 0.17, 0.20, 0.23, 0.26][L - 1],
        auraDmg: [26, 35, 46, 60, 76][L - 1] * atk,
        auraR: [112, 124, 136, 148, 162][L - 1],
        unlocksSave: L >= 3,
      };
    }
    if (mode === 'konan-spears') {
      // Combined occasional grand skill: Piercing Origami Spears + Vertical Angel's Paper Rain!
      const count = Math.min(8, [2, 2, 3, 3, 4][L - 1] + Q);
      const rainCount = Math.min(18, [6, 8, 10, 12, 14][L - 1] + Q * 2);
      return {
        kind: 'spears', L, Q, count, rainCount,
        cd: Math.max(13.0, (22.5 - (L - 1) * 1.05) * cdMul),
        dmg: [240, 310, 395, 505, 640][L - 1] * atk,
        rainDmg: [140, 182, 234, 298, 380][L - 1] * atk,
        radius: [170, 188, 205, 224, 245][L - 1],
        range: 460,
      };
    }
    // Lv.8 Finisher: Paper Person of God (Pure Swirling Paper Swarm Mass-Strike!)
    const rawSwarm = Math.min(72, [28, 34, 40, 48, 56][L - 1] + Q * 3);
    const swarmCount = isSelfClone(a) ? Math.min(12, Math.max(6, Math.round(rawSwarm * 0.25))) : rawSwarm;
    return {
      kind: 'sea600b', L, Q,
      isMax: L >= 5,
      swarmCount,
      swarmSearchR: 620,
      cd: Math.max(24.0, (36.0 - (L - 1) * 1.30) * cdMul),
      radius: [405, 440, 475, 515, 560][L - 1],
      barrageDmg: [300, 390, 500, 640, 820][L - 1] * atk,
      finisherDmg: [3800, 4900, 6300, 8100, 10400][L - 1] * atk,
      range: 450,
    };
  }

  function enemiesIn(x, y, r) {
    return [...new Set(G.EnemyMgr.queryCircle(x, y, r))]
      .filter(e => targetable(e) && dist(x, y, e.x, e.y) <= r + (e.r || 12));
  }

  function densestCluster(owner, range, clusterR = 145) {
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
    const cap = isSelfClone(s.owner) ? 24 : ((G.Settings?.fx ?? 1) <= 0 ? 60 : 140);
    if (s.particles.length >= cap) s.particles.shift();
    s.particles.push(p);
  }

  function spawnPaperFlakes(s, x, y, n = 6, fiery = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, spd = 40 + Math.random() * 95;
      pushParticle(s, {
        x: x + (Math.random() - 0.5) * 18,
        y: y - 12 + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 10,
        w: 5 + Math.random() * 3.5,
        h: 3.5 + Math.random() * 2.5,
        age: 0, life: 0.42 + Math.random() * 0.28,
        color: fiery ? (Math.random() < 0.55 ? '#fb923c' : '#fef08a') : '#f8fafc',
        border: fiery ? '#9a3412' : '#94a3b8',
      });
    }
  }

  function setPose(s, kind, duration, aim) {
    s.pose = { kind, age: 0, duration, aim };
  }

  function magnetGems(s, cx, cy, r) {
    const gems = G.Drops?.all?.() || G.Game?.drops || G.Game?.gems || [];
    for (const g of gems) {
      if (!g || g.collected) continue;
      if (dist(cx, cy, g.x, g.y) <= r) {
        g.magnet = true;
        if (typeof g.pull === 'number') g.pull = Math.max(g.pull, 1);
      }
    }
  }

  function deal(s, enemy, rawDmg, type = 'fire', knock = 55, srcX = s.owner.x, srcY = s.owner.y, moveId = 'naruto-konan', color = '#fb923c') {
    if (!targetable(enemy)) return 0;
    const owner = s.owner;
    const boss = isBossEnemy(enemy);
    const strong = isStrongEnemy(enemy);
    // Overall kit power tuning (calibrated using First Boss TTK ~15s as benchmark; bossScale kept unchanged)
    const KIT_POWER = 0.52;
    const bossScale = boss
      ? (moveId === 'naruto-konan-600b' ? 0.085 : 0.095)
      : (enemy.elite ? 0.84 : 1);
    const angelMul = s.angel.active ? s.angel.dmgMul : 1;
    const typeK = G.Types?.mult ? G.Types.mult(type, enemy.types || ['normal']) : 1;
    const weatherK = G.Weather?.mult ? G.Weather.mult(type) : 1;
    const crit = owner.critChance > 0 && Math.random() < owner.critChance;
    const dmg = rawDmg * KIT_POWER * bossScale * angelMul * typeK * weatherK * (crit ? 1.5 : 1);
    const dx = enemy.x - srcX, dy = enemy.y - srcY;
    const k = strong ? Math.min(20, knock * 0.25) : knock;
    enemy.hurt(dmg, color, dx, dy, k, crit ? 'crit' : G.Types?.label?.(typeK), owner, moveId);
    owner.onDealt?.(dmg);
    owner.dmgDealt = (owner.dmgDealt || 0) + dmg;
    G.DamageSplash?.hit?.(owner, enemy, dmg, color, moveId);
    return dmg;
  }

  // Core Konan Mechanic: Stick Explosive Paper Tags -> 3 stacks detonate in a Paper Flower Blast with chain reaction!
  function addPaperTag(s, enemy, stacks = 1, moveId = 'naruto-konan', allowChain = true) {
    if (!targetable(enemy)) return;
    const cur = s.tags.get(enemy) || { stacks: 0, until: 0 };
    const nextStacks = (cur.until > s.clock ? cur.stacks : 0) + stacks;
    if (nextStacks >= 3) {
      s.tags.delete(enemy);
      const mBase = moveByMode(s.owner, 'konan-paper-shield');
      const popDmg = mBase ? profile(s.owner, mBase).popDmg : 135 * (s.owner.atk || 1);
      s.bursts.push({ x: enemy.x, y: enemy.y - 8, size: 92, age: 0, life: 0.34, key: 'paperExplosion' });
      const around = enemiesIn(enemy.x, enemy.y, 98);
      for (const e of around) {
        deal(s, e, popDmg, 'fire', 80, enemy.x, enemy.y, moveId, '#fb923c');
        if (allowChain && e !== enemy && targetable(e)) {
          addPaperTag(s, e, 1, moveId, false);
        }
      }
      spawnPaperFlakes(s, enemy.x, enemy.y, 6, true);
      playSfxThrottled(s, 'boom', 0.16);
    } else {
      s.tags.set(enemy, { stacks: nextStacks, until: s.clock + 6.5 });
    }
  }

  // --- Skill 1: Piercing Origami Paper Plane (1 base + Quantity, +1 pierce per level, Ninja Tool Bounce) ---
  function castShuriken(s, m) {
    const p = profile(s.owner, m);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range)
      .filter(e => clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e))
      .sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    if (!list.length) return false;
    const baseAim = Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x);
    setPose(s, 'shuriken', 0.30, baseAim);
    const n = p.count;
    const spread = Math.min(0.85, (n - 1) * 0.16);
    const bounces = G.NinjaToolBounce?.count?.(s.owner) || 0;
    const maxHits = 1 + (p.pierce || 1); // 1 initial hit + pierce count (Lv.1=1 pierce -> 2 hits, +1 per level)
    for (let i = 0; i < n; i++) {
      const a = baseAim + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
      s.shots.push({
        kind: 'plane', m, dmg: p.dmg,
        x: s.owner.x + Math.cos(a) * 18, y: s.owner.y - 16 + Math.sin(a) * 12,
        vx: Math.cos(a) * 275, vy: Math.sin(a) * 275,
        angle: a, spin: 0, age: 0, maxAge: 2.25, radius: 34, size: 54,
        pierce: maxHits, pierceLeft: maxHits, knock: 55,
        tagAdd: 1, bounces, hitSet: new Set(),
      });
    }
    spawnPaperFlakes(s, s.owner.x, s.owner.y, 3, false);
    playSfxThrottled(s, 'shoot', 0.16);
    return true;
  }

  // --- Skill 2: Shikigami Paper Butterflies (Homing Explosive Origami!) ---
  function castButterflies(s, m) {
    const p = profile(s.owner, m);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range);
    if (!list.length) return false;
    const baseAim = Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x);
    setPose(s, 'butterfly', 0.34, baseAim);
    for (let i = 0; i < p.count; i++) {
      const launchA = baseAim + ((i - (p.count - 1) * 0.5) * 0.42);
      s.butterflies.push({
        m, p, x: s.owner.x + Math.cos(launchA) * 16, y: s.owner.y - 20 + Math.sin(launchA) * 12,
        vx: Math.cos(launchA) * 240, vy: Math.sin(launchA) * 240,
        angle: launchA, age: 0, maxAge: 2.3, phase: Math.random() * TAU,
      });
    }
    spawnPaperFlakes(s, s.owner.x, s.owner.y, 5, false);
    playSfxThrottled(s, 'shoot', 0.22);
    return true;
  }

  // --- Skill 3: Paper Clone Decoy (Taunts & Pulls Horde -> Massive Tag Explosion!) ---
  function castClone(s, m) {
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 140);
    if (!tgt) return false;
    const aim = Math.atan2(tgt.y - s.owner.y, tgt.x - s.owner.x);
    setPose(s, 'clone', 0.36, aim);
    s.paperDrUntil = Math.max(s.paperDrUntil, s.clock + p.dur);
    for (let i = 0; i < p.count; i++) {
      const ang = aim + (i * TAU) / Math.max(1, p.count);
      const cx = i === 0 ? (s.owner.x + tgt.x) * 0.5 : tgt.x + Math.cos(ang) * 75;
      const cy = i === 0 ? (s.owner.y + tgt.y) * 0.5 : tgt.y + Math.sin(ang) * 52;
      s.clones.push({ m, p, x: cx, y: cy, age: 0, ttl: p.dur, radius: p.radius });
      spawnPaperFlakes(s, cx, cy, 8, false);
    }
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 64, '式紙分身！', '#f8fafc');
    playSfxThrottled(s, 'level', 0.25);
    return true;
  }

  // --- Skill 4: Paper Angel Awakening (Permanent Flapping Paper Wings + Vortex Aura + Lv.3 Lethal Save!) ---
  function syncAngel(s, m) {
    const p = profile(s.owner, m);
    const firstLearn = s.angel.lastLvl === 0;
    s.angel.active = true;
    s.angel.lastLvl = p.L;
    s.angel.dmgMul = p.dmgMul;
    if (s.spdApplied !== p.speedBonus || s.critApplied !== p.critBonus) {
      removeAngelBuffs(s);
      if (Number.isFinite(s.owner.spdMul)) { s.owner.spdMul += p.speedBonus; s.spdApplied = p.speedBonus; }
      if (Number.isFinite(s.owner.critChance)) { s.owner.critChance += p.critBonus; s.critApplied = p.critBonus; }
    }
    if (firstLearn) {
      setPose(s, 'angel', 0.55, 0);
      spawnPaperFlakes(s, s.owner.x, s.owner.y, 16, false);
      if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 74, '式紙之舞・天使降臨！！', '#f8fafc');
      playSfxThrottled(s, 'level', 0.35);
    }
  }

  // --- Skill 5: Shikigami Paper Spears (Massive Piercing Origami Lances!) ---
  function castSpears(s, m) {
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 150);
    if (!tgt) return false;
    const baseAim = Math.atan2(tgt.y - s.owner.y, tgt.x - s.owner.x);
    setPose(s, 'spear', 0.38, baseAim);
    const n = p.count;
    const arc = Math.min(0.85, (n - 1) * 0.22);
    const bounces = G.NinjaToolBounce?.count?.(s.owner) || 0;
    for (let i = 0; i < n; i++) {
      const a = baseAim + (n === 1 ? 0 : (i / (n - 1) - 0.5) * arc);
      s.shots.push({
        kind: 'spear', m, dmg: p.dmg,
        x: s.owner.x + Math.cos(a) * 20, y: s.owner.y - 18 + Math.sin(a) * 14,
        vx: Math.cos(a) * 440, vy: Math.sin(a) * 440,
        angle: a, spin: 0, age: 0, maxAge: 1.15, radius: 34, size: 96, pierce: 14, knock: 155,
        tagAdd: 3, bounces, hitSet: new Set(),
      });
    }
    // Also rain vertical paper spears onto the densest horde for a grand occasional combo!
    for (let i = 0; i < p.rainCount; i++) {
      const ang = Math.random() * TAU;
      const rr = Math.sqrt(Math.random()) * p.radius;
      s.rains.push({
        m, p: { dmg: p.rainDmg },
        x: tgt.x + Math.cos(ang) * rr,
        y: tgt.y + Math.sin(ang) * rr * 0.65,
        delay: 0.14 + i * 0.065,
        maxDelay: 0.14 + i * 0.065,
        fallAge: 0, fallDur: 0.46,
        stickAge: 0, stickDur: 0.65,
        hit: false,
      });
    }
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 64, '式紙・紙矛暴雨！', '#f8fafc');
    playSfxThrottled(s, 'shoot', 0.20);
    return true;
  }

  // --- Skill 6: Angel's Paper Rain (Vertical Paper Lance & Explosive Tag Barrage!) ---
  function castRain(s, m) {
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 160);
    if (!tgt) return false;
    setPose(s, 'rain', 0.55, 0);
    for (let i = 0; i < p.count; i++) {
      const ang = Math.random() * TAU;
      const rr = Math.sqrt(Math.random()) * p.radius;
      s.rains.push({
        m, p,
        x: tgt.x + Math.cos(ang) * rr,
        y: tgt.y + Math.sin(ang) * rr * 0.65,
        delay: i * 0.055,
        fallAge: 0, fallDur: 0.24, hit: false,
      });
    }
    if (G.FX?.dmgText) G.FX.dmgText(tgt.x, tgt.y - 72, '雨隱・紙矛暴雨！', '#e2e8f0');
    playSfxThrottled(s, 'shoot', 0.22);
    return true;
  }

  function spawnFirePillars(s, cx, cy, radius, gold = false) {
    // Minimal clean paper scatter instead of visual clutter
    spawnPaperFlakes(s, cx, cy, gold ? 12 : 6, gold);
  }

  // --- Skill 7: Ultimate — Paper Person of God (Pure Swirling Wide-Range Synchronized Paper Swarm Mass-Strike!) ---
  function cast600Billion(s, m) {
    if (s.ultSwarm.some(u => !u.fromClone)) return false;
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.swarmSearchR || 620, 220);
    if (!tgt) return false;
    const ox = s.owner.x;
    const oy = s.owner.y;
    const swarmN = p.swarmCount || 36;
    const totalBudget = (p.barrageDmg || 0) + (p.finisherDmg || 3800);
    const perSheetDmg = Math.max(180, totalBudget / Math.max(4, Math.min(11, swarmN * 0.17)));

    for (let k = 0; k < swarmN; k++) {
      const ring = k % 3;
      const baseAng = (k / swarmN) * TAU + ring * 0.65;
      const targetRad = 110 + ring * 82 + (k % 5) * 14;
      s.ultSwarm.push({
        x: ox + Math.cos(baseAng) * 26,
        y: oy + Math.sin(baseAng) * 18,
        originX: ox,
        originY: oy,
        vx: 0, vy: 0,
        ang: baseAng,
        orbitAng: baseAng,
        orbitSpd: (ring === 1 ? -1 : 1) * (4.8 - ring * 0.55),
        rad: 26,
        targetRad,
        phase: 'swirl',
        age: 0,
        swirlDur: 0.85 + (k % 4) * 0.025,
        maxStrikeAge: 0.68,
        tgt: null,
        goalX: ox + Math.cos(baseAng) * 340,
        goalY: oy + Math.sin(baseAng) * 250,
        dmg: perSheetDmg,
        moveId: m.id,
        searchR: p.swarmSearchR || 620,
        fiery: k % 2 === 0,
        flutterPhase: Math.random() * TAU,
        trail: [],
      });
    }
    s.sea = null;
    spawnPaperFlakes(s, ox, oy, 18, false);
    magnetGems(s, ox, oy, 420);
    setPose(s, '600b', 1.15, 0);
    playSfxThrottled(s, 'level', 0.3);
    return true;
  }

  function castIcePaper(s, m) {
    const p = profile(s.owner, m);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range + 90);
    if (!list.length) return false;
    const baseAim = Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x);
    const count = isSelfClone(s.owner) ? Math.min(6, p.count) : p.count;
    const spread = Math.min(TAU, count >= 10 ? TAU : Math.PI * 1.35);
    for (let i = 0; i < count; i++) {
      const ang = spread >= TAU - 0.01
        ? baseAim + (i / count) * TAU
        : baseAim + (count > 1 ? ((i / (count - 1)) - 0.5) * spread : 0);
      const spd = 270 + (i % 3) * 26;
      s.iceSheets.push({
        x: s.owner.x + Math.cos(ang) * 14,
        y: s.owner.y - 8 + Math.sin(ang) * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        angle: ang,
        phase: Math.random() * TAU,
        slowMob: p.slowMob,
        slowBoss: p.slowBoss,
        durMob: p.durMob,
        durBoss: p.durBoss,
        age: 0,
        life: 1.35,
        hit: new Set(),
      });
    }
    setPose(s, 'shuriken', 0.22, baseAim);
    playSfxThrottled(s, 'hit', 0.16);
    return true;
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
      if (s.darkSky.flash > 0) s.darkSky.flash = Math.max(0, s.darkSky.flash - dt * 4.5);
      if (s.darkSky.age >= s.darkSky.life) s.darkSky = null;
    }

    // Prune expired explosive paper tags & ice-paper frost marks
    for (const [e, mk] of s.tags.entries()) {
      if (!targetable(e) || mk.until <= s.clock) s.tags.delete(e);
    }
    for (const [e, until] of s.frostMarks.entries()) {
      if (!targetable(e) || until <= s.clock) s.frostMarks.delete(e);
    }

    for (const k of Object.keys(s.cooldowns)) {
      if (s.cooldowns[k] > 0) s.cooldowns[k] = Math.max(0, s.cooldowns[k] - dt);
    }

    // Auto-cast Lv.1 -> Lv.7 skills
    const mShur = moveByMode(owner, 'konan-shuriken');
    if (mShur && s.cooldowns.shuriken <= 0) {
      const p = profile(owner, mShur);
      if (castShuriken(s, mShur)) { s.cooldowns.shuriken = p.cd; mShur.t = p.cd; }
      else s.cooldowns.shuriken = 0.25;
    }

    const mIce = moveByMode(owner, 'konan-ice-paper');
    if (mIce && s.cooldowns.icePaper <= 0) {
      const p = profile(owner, mIce);
      if (castIcePaper(s, mIce)) { s.cooldowns.icePaper = p.cd; mIce.t = p.cd; }
      else s.cooldowns.icePaper = 0.30;
    }

    const mBut = moveByMode(owner, 'konan-butterflies');
    if (mBut && s.cooldowns.butterflies <= 0) {
      const p = profile(owner, mBut);
      if (castButterflies(s, mBut)) { s.cooldowns.butterflies = p.cd; mBut.t = p.cd; }
      else s.cooldowns.butterflies = 0.35;
    }

    const mClone = moveByMode(owner, 'konan-clone');
    if (mClone && s.cooldowns.clone <= 0) {
      const p = profile(owner, mClone);
      if (castClone(s, mClone)) { s.cooldowns.clone = p.cd; mClone.t = p.cd; }
      else s.cooldowns.clone = 0.45;
    }

    const mAngel = moveByMode(owner, 'konan-angel');
    if (mAngel) {
      syncAngel(s, mAngel);
      mAngel.t = 0;
      const p = profile(owner, mAngel);
      s.angel.auraT -= dt;
      if (s.angel.auraT <= 0) {
        s.angel.auraT = 0.55;
        const near = enemiesIn(owner.x, owner.y, p.auraR);
        for (const e of near) {
          if (clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
            deal(s, e, p.auraDmg, 'flying', 75, owner.x, owner.y, mAngel.id, '#f8fafc');
            addPaperTag(s, e, 1, mAngel.id);
          }
        }
        if (Math.random() < 0.65) spawnPaperFlakes(s, owner.x, owner.y, 2, false);
      }
    }

    const mSpear = moveByMode(owner, 'konan-spears');
    if (mSpear && s.cooldowns.spears <= 0) {
      const p = profile(owner, mSpear);
      if (castSpears(s, mSpear)) { s.cooldowns.spears = p.cd; mSpear.t = p.cd; }
      else s.cooldowns.spears = 0.45;
    }

    const m600 = moveByMode(owner, 'konan-600b');
    if (m600 && s.cooldowns.sea600b <= 0) {
      const p = profile(owner, m600);
      if (cast600Billion(s, m600)) { s.cooldowns.sea600b = p.cd; m600.t = p.cd; }
      else s.cooldowns.sea600b = 0.60;
    }

    // Update Paper Shurikens & Piercing Paper Spears
    for (let i = s.shots.length - 1; i >= 0; i--) {
      const sh = s.shots[i];
      sh.age += dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.spin += dt * 16;
      for (const e of enemiesIn(sh.x, sh.y, sh.radius)) {
        if (sh.hitSet.has(e)) continue;
        sh.hitSet.add(e);
        deal(s, e, sh.dmg, sh.kind === 'spear' || sh.kind === 'plane' ? 'flying' : 'fire', sh.knock, sh.x, sh.y, sh.m.id, sh.kind === 'spear' || sh.kind === 'plane' ? '#f8fafc' : '#fb923c');
        addPaperTag(s, e, sh.tagAdd, sh.m.id);
        spawnPaperFlakes(s, e.x, e.y, 3, false);
        if (sh.pierceLeft != null) sh.pierceLeft--;
        const exhaustedPierce = sh.pierceLeft != null ? sh.pierceLeft <= 0 : sh.hitSet.size >= sh.pierce;
        // Broad Ninja Tool Ricochet: bounce paper planes / spears to next unhit enemy!
        if (sh.bounces > 0 && (sh.kind !== 'plane' || exhaustedPierce)) {
          const nextE = G.NinjaToolBounce?.nearest?.(e, sh.hitSet, 215);
          if (nextE) {
            sh.bounces--;
            if (sh.pierceLeft != null) sh.pierceLeft = 1;
            const spd = Math.hypot(sh.vx, sh.vy) || 420;
            const ang = Math.atan2(nextE.y - e.y, nextE.x - e.x);
            sh.x = e.x; sh.y = e.y;
            sh.vx = Math.cos(ang) * spd; sh.vy = Math.sin(ang) * spd;
            sh.angle = ang; sh.age = Math.max(0, sh.age - 0.42);
            break;
          }
        }
        if (exhaustedPierce) { sh.age = sh.maxAge; break; }
      }
      if (sh.age >= sh.maxAge || G.World?.projectileBlock?.(sh.x, sh.y, 4)) {
        if (sh.kind === 'spear') {
          s.bursts.push({ x: sh.x, y: sh.y, size: 78, age: 0, life: 0.28, key: 'paperExplosion' });
          spawnPaperFlakes(s, sh.x, sh.y, 5, true);
        }
        s.shots.splice(i, 1);
      }
    }

    // Update Homing Origami Paper Butterflies
    for (let i = s.butterflies.length - 1; i >= 0; i--) {
      const bf = s.butterflies[i];
      bf.age += dt;
      const near = enemiesIn(bf.x, bf.y, 340).sort((a, b) => dist(bf.x, bf.y, a.x, a.y) - dist(bf.x, bf.y, b.x, b.y));
      if (near.length) {
        const tgt = near[0];
        const desA = Math.atan2(tgt.y - bf.y, tgt.x - bf.x);
        const curA = Math.atan2(bf.vy, bf.vx);
        const diff = Math.atan2(Math.sin(desA - curA), Math.cos(desA - curA));
        const nextA = curA + clamp(diff, -5.2 * dt, 5.2 * dt) + Math.sin(bf.age * 11 + bf.phase) * 0.08;
        const spd = 290;
        bf.vx = Math.cos(nextA) * spd;
        bf.vy = Math.sin(nextA) * spd;
        bf.angle = nextA;
      }
      bf.x += bf.vx * dt;
      bf.y += bf.vy * dt;
      const hitE = enemiesIn(bf.x, bf.y, 28)[0];
      if (hitE || bf.age >= bf.maxAge) {
        if (hitE) {
          for (const e of enemiesIn(bf.x, bf.y, bf.p.blastR)) {
            deal(s, e, bf.p.dmg, 'fire', 95, bf.x, bf.y, bf.m.id, '#fb923c');
            addPaperTag(s, e, 2, bf.m.id);
          }
          s.bursts.push({ x: bf.x, y: bf.y, size: bf.p.blastR * 1.35, age: 0, life: 0.32, key: 'paperExplosion' });
          spawnPaperFlakes(s, bf.x, bf.y, 6, true);
          playSfxThrottled(s, 'boom', 0.16);
        }
        s.butterflies.splice(i, 1);
      }
    }

    // Update Taunting Explosive Paper Clones
    for (let i = s.clones.length - 1; i >= 0; i--) {
      const cl = s.clones[i];
      cl.age += dt;
      // Gently pull & slow nearby non-boss enemies toward the decoy paper clone!
      for (const e of enemiesIn(cl.x, cl.y, cl.radius * 1.15)) {
        if (isStrongEnemy(e)) continue;
        if (e.applySlow) e.applySlow(0.55, 0.25);
        const d = dist(cl.x, cl.y, e.x, e.y);
        if (d > 24) {
          const pull = 145 * dt;
          const px = e.x + ((cl.x - e.x) / d) * pull;
          const py = e.y + ((cl.y - e.y) / d) * pull;
          if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
        }
      }
      if (cl.age >= cl.ttl) {
        // Pure canon Paper Clone Dissolution: NO ugly explosion! Clone dissolves directly into a cloud of white origami sheets that fly to nearby enemies!
        const cloneCap = isSelfClone(s.owner) ? 8 : 28;
        const cloneSheets = Math.min(cloneCap, 10 + cl.p.L * 2 + (cl.p.Q || 0) * 2);
        const sheetDmg = Math.max(115, cl.p.dmg * 0.42);
        const maxSwarmTotal = isSelfClone(s.owner) ? 24 : 90;
        for (let k = 0; k < cloneSheets; k++) {
          if (s.ultSwarm.length >= maxSwarmTotal) break;
          const baseAng = (k / cloneSheets) * TAU + Math.random() * 0.25;
          const targetRad = 48 + (k % 3) * 22 + Math.random() * 14;
          s.ultSwarm.push({
            fromClone: true,
            x: cl.x + (Math.random() - 0.5) * 24,
            y: cl.y - 18 + (Math.random() - 0.5) * 32,
            originX: cl.x,
            originY: cl.y,
            vx: 0, vy: 0,
            ang: baseAng,
            orbitAng: baseAng,
            orbitSpd: (k % 2 === 0 ? 1 : -1) * 4.8,
            rad: 14,
            targetRad,
            phase: 'swirl',
            age: 0,
            swirlDur: 0.28 + (k % 3) * 0.04,
            maxStrikeAge: 0.65,
            tgt: null,
            goalX: cl.x + Math.cos(baseAng) * 220,
            goalY: cl.y + Math.sin(baseAng) * 160,
            dmg: sheetDmg,
            moveId: cl.m.id,
            searchR: 420,
            splashR: 54,
            fiery: false,
            flutterPhase: Math.random() * TAU,
            trail: [],
          });
        }
        spawnPaperFlakes(s, cl.x, cl.y - 16, 16, false);
        playSfxThrottled(s, 'hit', 0.14);
        s.clones.splice(i, 1);
      }
    }

    // Update Falling Paper Rain Spears (fall -> impact -> stick into ground as a spear forest -> dissolve!)
    for (let i = s.rains.length - 1; i >= 0; i--) {
      const rn = s.rains[i];
      if (rn.delay > 0) { rn.delay -= dt; continue; }
      if (!rn.hit) {
        rn.fallAge += dt;
        if (rn.fallAge >= rn.fallDur) {
          rn.hit = true;
          for (const e of enemiesIn(rn.x, rn.y, 76)) {
            deal(s, e, rn.p.dmg, 'fire', 65, rn.x, rn.y, rn.m.id, '#fb923c');
            addPaperTag(s, e, 2, rn.m.id);
            if (e.applySlow) e.applySlow(isStrongEnemy(e) ? 0.20 : 0.65, 1.2);
          }
          s.bursts.push({ x: rn.x, y: rn.y, size: 84, age: 0, life: 0.30, key: 'paperExplosion' });
          spawnPaperFlakes(s, rn.x, rn.y, 5, false);
          playSfxThrottled(s, 'hit', 0.10);
        }
      } else {
        rn.stickAge = (rn.stickAge || 0) + dt;
        if (rn.stickAge >= (rn.stickDur || 0.65)) {
          spawnPaperFlakes(s, rn.x, rn.y - 18, 3, false);
          s.rains.splice(i, 1);
        }
      }
    }

    // Update Active 600 Billion Paper Bombs (Clean Minimalist Rift + Rising Detonation Towers!)
    if (s.sea) {
      const sea = s.sea;
      sea.age += dt;
      if (sea.banner) sea.banner.age += dt;
      if (sea.pulseRing > 0) sea.pulseRing = Math.max(0, sea.pulseRing - dt * 2.4);
      if (sea.climax) sea.climax.age += dt;

      // Animate 18 crisp explosive tags gliding into the rift (then bursting outward on climax)
      const postClimax = !!sea.climax;
      for (const tg of sea.tagStream) {
        tg.rot += tg.vRot * dt;
        if (postClimax) {
          tg.xOff += Math.cos(tg.blastAng) * tg.blastSpd * dt;
          tg.yOff += Math.sin(tg.blastAng) * tg.blastSpd * 0.7 * dt;
          tg.z += 70 * dt;
        } else {
          tg.xOff += tg.vx * dt;
          tg.z -= tg.vz * dt;
          if (tg.z < 0 || Math.abs(tg.xOff) < 10) {
            tg.xOff = tg.side * (65 + Math.random() * 80);
            tg.yOff = (Math.random() - 0.5) * 165;
            tg.z = 55 + Math.random() * 55;
          }
        }
      }

      // Pull & trap non-boss enemies into the splitting paper abyss!
      for (const e of enemiesIn(sea.x, sea.y, sea.radius)) {
        if (isStrongEnemy(e)) continue;
        if (e.applySlow) e.applySlow(0.86, 0.35);
        const d = dist(sea.x, sea.y, e.x, e.y);
        if (d > 38) {
          const pull = 190 * dt;
          const px = e.x + ((sea.x - e.x) / d) * pull;
          const py = e.y + ((sea.y - e.y) / d) * pull;
          if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
        }
      }

      // Advance phase callouts (100億 -> 1,000億 -> 3,000億 -> 六千億起爆符！！)
      while (sea.phaseIdx < sea.phases.length && sea.age >= sea.phases[sea.phaseIdx].at) {
        const ph = sea.phases[sea.phaseIdx];
        sea.phaseIdx++;
        sea.pulseRing = 1;
        sea.banner = { text: ph.text, sub: ph.sub || '', age: 0, isLast: !!ph.isLast, step: sea.phaseIdx, total: sea.phases.length };
      }

      // Execute rapid chain detonations (36 / 64 hits) with MapleStory rising damage towers!
      while (sea.subHits.length && sea.age >= sea.subHits[0].at) {
        const sh = sea.subHits.shift();
        sea.hitCount = Math.min(sea.targetHits, sea.hitCount + 1);
        const targets = enemiesIn(sea.x, sea.y, sea.radius).filter(e => clearPath(sea.x, sea.y, e.x, e.y, 1, e));
        if (sh.isFinal) {
          // Climax opening shockwave (35% instant finisher dmg inside rift) + summon massive swirling paper swarm for wide-area synchronized mass-strike!
          for (const e of targets) {
            const dVal = deal(s, e, sea.p.finisherDmg * 0.35, 'fire', 220, sea.x, sea.y, sea.m.id, '#fde047');
            const lv = sea.stackMap.get(e) || 0;
            const topRow = Math.min(16, lv % 18);
            if (s.comboNums.length >= 180) s.comboNums.shift();
            s.comboNums.push({
              x: e.x, y: e.y - 34 - topRow * 14, vx: 0, vy: -34,
              text: String(Math.max(1, Math.round(dVal))), age: 0, life: 1.05,
              gold: true, huge: false, crit: true, seed: Math.random() * 100,
            });
          }
          // Summon huge swirling paper swarm (28..72 sheets) that orbits across the arena then locks onto all wide-range targets & strikes in unison!
          const swarmN = sea.p.swarmCount || 36;
          const perSheetDmg = Math.max(120, (sea.p.finisherDmg * 0.65) / Math.max(3, Math.min(10, swarmN * 0.16)));
          for (let k = 0; k < swarmN; k++) {
            const ring = k % 3;
            const baseAng = (k / swarmN) * TAU + ring * 0.65;
            const targetRad = 115 + ring * 78 + (k % 5) * 14;
            s.ultSwarm.push({
              x: sea.x + Math.cos(baseAng) * 26,
              y: sea.y + Math.sin(baseAng) * 18,
              originX: sea.x,
              originY: sea.y,
              vx: 0, vy: 0,
              ang: baseAng,
              orbitAng: baseAng,
              orbitSpd: (ring === 1 ? -1 : 1) * (4.6 - ring * 0.55),
              rad: 26,
              targetRad,
              phase: 'swirl',
              age: 0,
              swirlDur: 0.78 + (k % 4) * 0.025,
              maxStrikeAge: 0.65,
              tgt: null,
              goalX: sea.x + Math.cos(baseAng) * 320,
              goalY: sea.y + Math.sin(baseAng) * 240,
              dmg: perSheetDmg,
              moveId: sea.m.id,
              searchR: sea.p.swarmSearchR || 620,
              fiery: k % 2 === 0,
              flutterPhase: Math.random() * TAU,
              trail: [],
            });
          }
          // Single punchy 2D cel-shaded climax explosion + paper swarm release!
          sea.climax = { age: 0, life: 0.78 };
          if (s.darkSky) s.darkSky.flash = 1;
          spawnFirePillars(s, sea.x, sea.y, sea.radius, true);
          magnetGems(s, sea.x, sea.y, sea.radius * 1.65);
          if (G.FX?.shake) G.FX.shake(7, 0.28);
          playSfxThrottled(s, 'boom', 0.10);
        } else {
          const visualLimit = Math.min(3, targets.length);
          const ordered = targets.slice().sort((a, b) => (isStrongEnemy(b) ? 1 : 0) - (isStrongEnemy(a) ? 1 : 0));
          for (let idx = 0; idx < ordered.length; idx++) {
            const e = ordered[idx];
            const raw = Math.max(8, sh.perHitDmg);
            const applied = isStrongEnemy(e) ? raw : Math.min(raw, Math.max(0, e.hp - 1));
            if (applied > 0.5) {
              e.hp = Math.max(isStrongEnemy(e) ? 0 : 1, e.hp - applied);
              owner.dmgDealt = (owner.dmgDealt || 0) + applied;
              owner.onDealt?.(applied);
              if (e.flash !== undefined) e.flash = 0.06;
            }
            const showOnThis = idx < visualLimit || (idx === (sea.hitCount % Math.max(1, ordered.length)));
            if (showOnThis) {
              const lv = sea.stackMap.get(e) || 0;
              sea.stackMap.set(e, lv + 1);
              const row = lv % 18;
              const col = Math.floor(lv / 18);
              const colX = col === 0 ? 0 : (col % 2 === 1 ? 1 : -1) * Math.ceil(col / 2) * 34;
              const zig = (row % 2 === 0 ? -7 : 7) + (Math.random() - 0.5) * 5;
              const isCritHit = sea.hitCount > sea.targetHits * 0.55 || (lv % 3 === 2);
              if (s.comboNums.length >= 180) s.comboNums.shift();
              s.comboNums.push({
                x: e.x + colX + zig,
                y: e.y - 22 - row * 14 + (Math.random() - 0.5) * 3,
                vx: 0, vy: -32,
                text: String(Math.max(1, Math.round(raw * (s.angel.active ? s.angel.dmgMul : 1)))),
                age: 0, life: 0.90, gold: sea.hitCount > sea.targetHits * 0.65, huge: false, crit: isCritHit, seed: Math.random() * 100,
              });
            }
          }
          // No messy mid-sequence explosions — build tension cleanly until the single final 600B blast!
          if (sea.hitCount % 8 === 0) {
            playSfxThrottled(s, 'hit', 0.14);
          }
        }
      }
      if (sea.age >= sea.life) s.sea = null;
    }

    // Update 600B Climax Swirling Paper Swarm (Space-wide orbit -> lock wide-area targets -> synchronized one-shot mass strike!)
    if (s.ultSwarm.length) {
      let cachedWideTargets = null;
      const getWideTargets = (ox, oy, sr) => {
        if (cachedWideTargets) return cachedWideTargets;
        const found = enemiesIn(ox, oy, sr).sort((a, b) => (isStrongEnemy(b) ? 1 : 0) - (isStrongEnemy(a) ? 1 : 0) || dist(ox, oy, a.x, a.y) - dist(ox, oy, b.x, b.y));
        cachedWideTargets = found;
        return found;
      };
      let struckThisFrame = 0;
      for (let ui = s.ultSwarm.length - 1; ui >= 0; ui--) {
        const up = s.ultSwarm[ui];
        up.age += dt;
        up.trail.push({ x: up.x, y: up.y });
        if (up.trail.length > 4) up.trail.shift();

        if (up.phase === 'swirl') {
          const prog = clamp(up.age / up.swirlDur, 0, 1);
          const easeOut = 1 - Math.pow(1 - prog, 2.5);
          up.rad = 26 + (up.targetRad - 26) * easeOut;
          up.orbitAng += up.orbitSpd * (1 + prog * 0.75) * dt;
          const nx = up.originX + Math.cos(up.orbitAng) * up.rad;
          const ny = up.originY + Math.sin(up.orbitAng) * up.rad * 0.66 - Math.sin(prog * Math.PI) * 24;
          up.ang = Math.atan2(ny - up.y, nx - up.x);
          up.x = nx;
          up.y = ny;

          if (up.age >= up.swirlDur) {
            // Transition to synchronized mass-strike: lock onto targets near origin (clone) or player (ult)!
            const sx = up.fromClone ? up.originX : owner.x;
            const sy = up.fromClone ? up.originY : owner.y;
            const pool = up.fromClone
              ? enemiesIn(sx, sy, up.searchR).sort((a, b) => dist(sx, sy, a.x, a.y) - dist(sx, sy, b.x, b.y))
              : getWideTargets(sx, sy, up.searchR);
            if (pool.length) {
              const tgt = pool[ui % pool.length];
              up.tgt = tgt;
              up.goalX = tgt.x;
              up.goalY = tgt.y;
            } else {
              up.tgt = null;
              up.goalX = sx + Math.cos(up.orbitAng) * (up.fromClone ? 220 : 320);
              up.goalY = sy + Math.sin(up.orbitAng) * (up.fromClone ? 160 : 230);
            }
            up.phase = 'strike';
            up.strikeAge = 0;
            up.ang = Math.atan2(up.goalY - up.y, up.goalX - up.x);
            playSfxThrottled(s, 'hit', 0.14);
          }
        } else {
          up.strikeAge += dt;
          if (up.tgt && targetable(up.tgt)) {
            up.goalX = up.tgt.x;
            up.goalY = up.tgt.y;
          }
          const dx = up.goalX - up.x, dy = up.goalY - up.y;
          const d = Math.hypot(dx, dy) || 1;
          const spd = up.fromClone ? 780 : 960;
          const step = Math.min(d, spd * dt);
          up.x += (dx / d) * step;
          up.y += (dy / d) * step;
          up.ang = Math.atan2(dy, dx);

          if (d <= 28 || up.strikeAge >= up.maxStrikeAge) {
            // One-shot synchronized detonation on impact!
            const hitList = enemiesIn(up.x, up.y, up.splashR || 95);
            let mainDmg = 0;
            for (const e of hitList) {
              const dVal = deal(s, e, up.dmg, 'fire', up.fromClone ? 110 : 180, up.x, up.y, up.moveId, '#fde047');
              addPaperTag(s, e, up.fromClone ? 1 : 2, up.moveId);
              if (dVal > mainDmg) mainDmg = dVal;
            }
            if (!up.fromClone && mainDmg > 0 && struckThisFrame < 8) {
              struckThisFrame++;
              if (s.comboNums.length >= 180) s.comboNums.shift();
              s.comboNums.push({
                x: up.x + (Math.random() - 0.5) * 16,
                y: up.y - 26 - (struckThisFrame % 4) * 14,
                vx: 0, vy: -36,
                text: String(Math.max(1, Math.round(mainDmg))),
                age: 0, life: 1.05, gold: true, huge: struckThisFrame <= 2, crit: true, seed: Math.random() * 100,
              });
            }
            if (up.fromClone) {
              spawnPaperFlakes(s, up.x, up.y, 4, false);
              playSfxThrottled(s, 'hit', 0.08);
            } else if (struckThisFrame <= 6) {
              s.bursts.push({ x: up.x, y: up.y, size: 96, age: 0, life: 0.28, key: 'paperExplosion' });
              spawnPaperFlakes(s, up.x, up.y, 3, true);
              playSfxThrottled(s, 'boom', 0.08);
            }
            if (!up.fromClone && struckThisFrame === 1 && G.FX?.shake) G.FX.shake(6, 0.20);
            s.ultSwarm.splice(ui, 1);
          }
        }
      }
    }

    // Update Lightning Arcs (Thunder Paper Shield)
    for (let li = s.lightningArcs.length - 1; li >= 0; li--) {
      s.lightningArcs[li].age += dt;
      if (s.lightningArcs[li].age >= s.lightningArcs[li].life) s.lightningArcs.splice(li, 1);
    }

    // Update Primary Core Skill: Consumable Paper Shield Swarm (8..88 fluttering white origami sheets — real Gaara-style consumption & Quantity scaling!)
    if (s.shieldFlash > 0) s.shieldFlash = Math.max(0, s.shieldFlash - dt);
    const mShield = moveByMode(owner, 'konan-paper-shield');
    const tp = thunderProfile(owner);
    const shieldP = mShield ? profile(owner, mShield) : {
      count: 8 + tp.bonusSheets, perSheetShield: 16 + tp.bonusShield, thunder: tp,
      dmg: 24 * (owner.atk || 1), atkCd: 0.56,
      hitsPerSheet: 2, rechargeAttack: 2.4, rechargeShield: 5.4, range: 315,
    };
    const wantGuards = shieldP.count;
    while (s.paperGuards.length < wantGuards) {
      const idx = s.paperGuards.length;
      const ang = idx * 2.399963229728653;
      const rad = 42 + (idx % 4) * 14;
      s.paperGuards.push({
        x: owner.x + Math.cos(ang) * rad, y: owner.y - 12 + Math.sin(ang) * rad * 0.68,
        vx: 0, vy: 0, angle: ang, phase: Math.random() * TAU,
        ready: true, recharge: 0, maxRecharge: shieldP.rechargeShield,
        charges: shieldP.hitsPerSheet, atkCd: Math.random() * 0.30,
        spawnPop: 0.30, fiery: idx % 3 === 0,
      });
    }
    if (s.paperGuards.length > wantGuards) s.paperGuards.length = wantGuards;

    // Collect blockable hostile projectiles from G.Projectiles.all() (exact Gaara NarutoSandGuard criteria!)
    const hostileProjs = [];
    const projAll = G.Projectiles?.all?.();
    if (projAll) {
      for (const b of projAll) {
        if (b && b.friendly === false && !b.unblockable && !b.guardUnblockable && !b.uninterceptable &&
            !b.hazard && !b.laser && !b.beam && !b.ground && !b.orb &&
            Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy) &&
            dist(owner.x, owner.y, b.x, b.y) <= 360) {
          hostileProjs.push(b);
        }
      }
    }
    const guardTargets = enemiesIn(owner.x, owner.y, shieldP.range).filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e));
    const guardDmg = shieldP.dmg;
    const guardMoveId = mShield ? mShield.id : 'naruto-konan';

    // Pair each hostile projectile with the nearest available ready paper sheet (like Gaara's sand guard!)
    const projAssign = new Map();
    const assignedSheets = new Set();
    for (const b of hostileProjs) {
      let bestG = null, bestD = Infinity;
      for (const g of s.paperGuards) {
        if (!g.ready || assignedSheets.has(g)) continue;
        const dd = dist(g.x, g.y, b.x, b.y);
        if (dd < bestD) { bestD = dd; bestG = g; }
      }
      if (bestG) {
        projAssign.set(bestG, b);
        assignedSheets.add(bestG);
      }
    }

    let readyCountNow = 0;
    for (let gi = 0; gi < s.paperGuards.length; gi++) {
      const g = s.paperGuards[gi];
      if (g.spawnPop > 0) g.spawnPop = Math.max(0, g.spawnPop - dt);
      if (!g.ready) {
        g.recharge -= dt;
        if (g.recharge <= 0) {
          const oa = s.clock * 2.8 + gi * (TAU / Math.max(1, s.paperGuards.length));
          g.x = owner.x + Math.cos(oa) * 32;
          g.y = owner.y - 14 + Math.sin(oa) * 20;
          g.vx = 0; g.vy = 0; g.angle = oa;
          g.ready = true;
          g.recharge = 0;
          g.charges = shieldP.hitsPerSheet;
          g.atkCd = 0;
          g.spawnPop = 0.28;
          readyCountNow++;
        }
        continue;
      }
      readyCountNow++;
      if (g.atkCd > 0) g.atkCd = Math.max(0, g.atkCd - dt);

      // Priority 1: Intercept assigned incoming hostile projectile!
      let goalX = null, goalY = null;
      const interceptBullet = projAssign.get(g) || null;
      if (interceptBullet) {
        // Lead the projectile slightly for crisp mid-air interception
        const lead = Math.min(0.14, dist(g.x, g.y, interceptBullet.x, interceptBullet.y) / Math.max(200, (owner.spd || 130) + 380));
        goalX = interceptBullet.x + (interceptBullet.vx || 0) * lead;
        goalY = interceptBullet.y + (interceptBullet.vy || 0) * lead;
      }
      // Priority 2: Swoop in graceful streams to slash nearby enemies & stick paper tags!
      let attackTgt = null;
      if (!interceptBullet && guardTargets.length) {
        attackTgt = guardTargets[gi % guardTargets.length];
        const swirlA = s.clock * 4.5 + gi * 1.1;
        goalX = attackTgt.x + Math.cos(swirlA) * 14;
        goalY = attackTgt.y - 10 + Math.sin(swirlA) * 10;
      }
      // Priority 3: Gorgeous multi-ring swirling white origami swarm around Konan!
      if (goalX === null) {
        const ring = gi % 3;
        const oa = s.clock * (2.6 - ring * 0.45) * (ring === 1 ? -1 : 1) + gi * (TAU / Math.max(1, s.paperGuards.length));
        const rad = 46 + ring * 22 + Math.sin(s.clock * 3 + g.phase) * 8;
        goalX = owner.x + Math.cos(oa) * rad;
        goalY = owner.y - 18 + Math.sin(oa) * rad * 0.64;
      }

      const spd = (owner.spd || 130) + (interceptBullet ? 380 : 225);
      const dx = goalX - g.x, dy = goalY - g.y;
      const d = Math.hypot(dx, dy) || 1;
      const desiredVx = (dx / d) * spd;
      const desiredVy = (dy / d) * spd;
      const accel = interceptBullet ? 18 : 8.5;
      g.vx += (desiredVx - g.vx) * Math.min(1, dt * accel);
      g.vy += (desiredVy - g.vy) * Math.min(1, dt * accel);
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.angle = Math.atan2(g.vy, g.vx);

      const hitR = interceptBullet ? (26 + Math.max(0, interceptBullet.r || 6)) : 0;
      if (interceptBullet && dist(g.x, g.y, interceptBullet.x, interceptBullet.y) <= hitR) {
        G.Projectiles?.remove?.(interceptBullet);
        g.ready = false;
        g.recharge = shieldP.rechargeShield;
        g.maxRecharge = shieldP.rechargeShield;
        s.shieldFlash = 0.22;
        spawnPaperFlakes(s, interceptBullet.x, interceptBullet.y, 7, false);
        if (tp.active) {
          pushLightningArc(s, owner.x, owner.y - 16, interceptBullet.x, interceptBullet.y, { color: '#38bdf8', core: '#ffffff', width: 2.4, life: 0.18 });
        }
        if (G.FX?.dmgText && !isSelfClone(owner)) {
          G.FX.dmgText(interceptBullet.x, interceptBullet.y - 14, tp.active ? '雷紙攔截！' : '紙盾攔截！', tp.active ? '#7dd3fc' : '#e2e8f0');
        }
        playSfxThrottled(s, 'hit', 0.14);
      } else if (attackTgt && g.atkCd <= 0 && dist(g.x, g.y, attackTgt.x, attackTgt.y) <= 28) {
        g.atkCd = shieldP.atkCd;
        deal(s, attackTgt, guardDmg, tp.active ? 'electric' : 'flying', 26, g.x, g.y, guardMoveId, tp.active ? '#7dd3fc' : (g.fiery ? '#fb923c' : '#f8fafc'));
        addPaperTag(s, attackTgt, 1, guardMoveId);
        // Thunder Paper Shield: bonus electric shock + throttled chain lightning reusing guardTargets (mobile-friendly 60fps!)
        if (tp.active) {
          deal(s, attackTgt, tp.boltDmg, 'electric', 18, g.x, g.y, tp.moveId, '#38bdf8');
          if (attackTgt.applySlow) attackTgt.applySlow(isStrongEnemy(attackTgt) ? 0.22 : 0.55, 0.45);
          if (s.clock - s.lastChainAt >= 0.06) {
            s.lastChainAt = s.clock;
            pushLightningArc(s, g.x, g.y, attackTgt.x, attackTgt.y - 12, { color: '#38bdf8', width: 2.8, life: 0.22 });
            if (tp.chains > 0 && guardTargets.length > 1) {
              let prev = attackTgt;
              const visited = new Set([attackTgt]);
              const chainR2 = tp.chainR * tp.chainR;
              for (let ci = 0; ci < tp.chains; ci++) {
                let next = null, bestD2 = chainR2;
                for (const cand of guardTargets) {
                  if (visited.has(cand) || !targetable(cand)) continue;
                  const dx = cand.x - prev.x, dy = cand.y - prev.y;
                  const d2 = dx * dx + dy * dy;
                  if (d2 <= bestD2) { bestD2 = d2; next = cand; }
                }
                if (!next) break;
                visited.add(next);
                deal(s, next, tp.boltDmg * 0.78, 'electric', 14, prev.x, prev.y, tp.moveId, '#fde047');
                if (next.applySlow) next.applySlow(isStrongEnemy(next) ? 0.18 : 0.48, 0.40);
                pushLightningArc(s, prev.x, prev.y - 12, next.x, next.y - 12, { color: '#a78bfa', core: '#fef08a', width: 2.6, life: 0.24 });
                prev = next;
              }
            }
            playSfxThrottled(s, 'hit', 0.12);
          }
        }
        g.charges = (g.charges ?? shieldP.hitsPerSheet) - 1;
        if (g.charges <= 0) {
          // Consume this paper sheet on attack completion -> bursts into paper flakes & enters regeneration!
          g.ready = false;
          g.recharge = shieldP.rechargeAttack;
          g.maxRecharge = shieldP.rechargeAttack;
          spawnPaperFlakes(s, attackTgt.x, attackTgt.y, 3, g.fiery);
        } else if (Math.random() < 0.35) {
          spawnPaperFlakes(s, attackTgt.x, attackTgt.y, 1, g.fiery);
        }
      }
    }
    if (readyCountNow > 0) s.shieldBroken = false;

    // Update Ice Paper (pure zero-damage frost-slow sheets!)
    for (let i = s.iceSheets.length - 1; i >= 0; i--) {
      const sh = s.iceSheets[i];
      sh.age += dt;
      if (sh.age >= sh.life) { s.iceSheets.splice(i, 1); continue; }
      const nx = sh.x + sh.vx * dt;
      const ny = sh.y + sh.vy * dt;
      if (!clearPath(sh.x, sh.y, nx, ny, 2)) {
        s.iceSheets.splice(i, 1);
        continue;
      }
      sh.x = nx; sh.y = ny;
      // Gently decelerate into fluttering frost drift near end of flight
      sh.vx *= Math.pow(0.84, dt * 6);
      sh.vy *= Math.pow(0.84, dt * 6);
      for (const e of enemiesIn(sh.x, sh.y, 26)) {
        if (sh.hit.has(e)) continue;
        sh.hit.add(e);
        const strong = isStrongEnemy(e);
        const factor = strong ? sh.slowBoss : sh.slowMob;
        const dur = strong ? sh.durBoss : sh.durMob;
        if (e.applySlow) e.applySlow(factor, dur);
        s.frostMarks.set(e, Math.max(s.frostMarks.get(e) || 0, s.clock + dur));
      }
    }

    // Update transient VFX pools
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].life) s.bursts.splice(i, 1);
    }
    for (let i = s.pillars.length - 1; i >= 0; i--) {
      s.pillars[i].age += dt;
      if (s.pillars[i].age >= s.pillars[i].life) s.pillars.splice(i, 1);
    }
    for (let i = s.comboNums.length - 1; i >= 0; i--) {
      const cn = s.comboNums[i];
      cn.age += dt;
      const ease = Math.max(0.28, 1 - (cn.age / cn.life) * 0.72);
      cn.x += cn.vx * dt;
      cn.y += cn.vy * ease * dt;
      if (cn.age >= cn.life) s.comboNums.splice(i, 1);
    }
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const pt = s.particles[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      if (pt.age >= pt.life) s.particles.splice(i, 1);
    }
  }

  // --- Drawing (Clean Minimalist 2D Anime Paper Rift + MapleStory Damage Towers!) ---
  function drawGround(ctx, s) {
    if (s.darkSky) {
      const p = clamp(s.darkSky.age / s.darkSky.life, 0, 1);
      const env = Math.sin(p * Math.PI);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const cw = ctx.canvas.width, ch = ctx.canvas.height;
      // Subtle atmospheric dim — keeps the battlefield crisp and uncluttered
      ctx.fillStyle = '#09111f';
      ctx.globalAlpha = env * 0.24;
      ctx.fillRect(0, 0, cw, ch);
      if (s.darkSky.flash > 0) {
        ctx.globalAlpha = s.darkSky.flash * 0.30;
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.restore();
    }

    // Permanent Paper Angel protective origami-sheet drift aura (crisp fluttering rectangular paper sheets, matching pixel-art Konan)
    if (s.angel.active) {
      const mAngel = moveByMode(s.owner, 'konan-angel');
      const r = mAngel ? profile(s.owner, mAngel).auraR : 115;
      const rx = r * 0.78;
      const ry = rx * 0.56;
      const ox = s.owner.x;
      const oy = s.owner.y + 4;
      ctx.save();
      // Subtle airy ground halo hairline so aura range stays readable without blurry vortex mud
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(1, 0.56);
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.26)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -s.clock * 28;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // Crisp orbiting white origami paper sheets fluttering smoothly around Konan
      const sheetCount = isSelfClone(s.owner) ? 6 : 12;
      for (let i = 0; i < sheetCount; i++) {
        const ring = i % 2 === 0 ? 1.0 : 0.62;
        const speed = i % 2 === 0 ? 1.35 : -1.85;
        const ang = (i / sheetCount) * TAU + s.clock * speed;
        const lift = Math.sin(s.clock * 3.4 + i * 1.7) * 5.5 - 4;
        const px = ox + Math.cos(ang) * rx * ring;
        const py = oy + Math.sin(ang) * ry * ring + lift;
        const flutter = 0.45 + Math.abs(Math.sin(s.clock * 6.5 + i * 1.3)) * 0.55;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang + Math.sin(s.clock * 4 + i) * 0.5);
        ctx.scale(1, flutter);
        ctx.globalAlpha = 0.72 + 0.22 * Math.sin(ang);
        ctx.fillStyle = i % 3 === 0 ? '#e0f2fe' : '#f8fafc';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 0.9;
        ctx.fillRect(-4.5, -3.2, 9, 6.4);
        ctx.strokeRect(-4.5, -3.2, 9, 6.4);
        ctx.restore();
      }
      ctx.restore();
    }

    // Faithful Ep.253 (10s + 38s/41s) Parted Small-Tile Paper-Sea Rift (NO black hole — small interlocking paper tiles parting straight open, igniting, then one final blast!)
    if (s.sea) {
      const sea = s.sea;
      const p = clamp(sea.age / sea.life, 0, 1);
      const open = 1 - Math.pow(1 - clamp(sea.age / 0.40, 0, 1), 3);
      const fade = p < 0.06 ? p / 0.06 : (p > 0.84 ? (1 - p) / 0.16 : 1);
      const heat = clamp((sea.age - 0.55) / 1.55, 0, 1);
      const blastT = sea.climax ? clamp(sea.climax.age / sea.climax.life, 0, 1) : 0;

      const halfL = Math.min(245, sea.radius * 0.48) * (0.50 + 0.50 * open);
      const gapHalfW = Math.min(26, sea.radius * 0.06) * open;

      ctx.save();
      ctx.translate(sea.x, sea.y);
      ctx.rotate(-0.14);
      ctx.globalAlpha = fade;

      // 1. Clean narrow straight parted seam down the middle (soft slate-gray paper depth — NO black hole!)
      if (!sea.climax || blastT < 0.45) {
        const seamFade = sea.climax ? (1 - blastT / 0.45) : 1;
        const seamGrad = ctx.createLinearGradient(-gapHalfW, 0, gapHalfW, 0);
        if (heat > 0.15) {
          seamGrad.addColorStop(0, '#cbd5e1');
          seamGrad.addColorStop(0.5, heat > 0.55 ? '#fb923c' : '#94a3b8');
          seamGrad.addColorStop(1, '#cbd5e1');
        } else {
          seamGrad.addColorStop(0, '#cbd5e1');
          seamGrad.addColorStop(0.5, '#64748b');
          seamGrad.addColorStop(1, '#cbd5e1');
        }
        ctx.save();
        ctx.globalAlpha = fade * seamFade * 0.92;
        ctx.fillStyle = seamGrad;
        ctx.beginPath();
        ctx.moveTo(0, -halfL * 1.02);
        ctx.lineTo(gapHalfW, -halfL * 0.85);
        ctx.lineTo(gapHalfW, halfL * 0.85);
        ctx.lineTo(0, halfL * 1.02);
        ctx.lineTo(-gapHalfW, halfL * 0.85);
        ctx.lineTo(-gapHalfW, -halfL * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 2. Interlocking small rectangular paper tiles ("一小格一小格的紙") parting cleanly to left & right!
      const tileFade = sea.climax ? Math.max(0, 1 - blastT * 1.25) : 1;
      if (tileFade > 0.02) {
        ctx.globalAlpha = fade * tileFade;
        for (const tl of sea.paperTiles) {
          const baseX = tl.side * (gapHalfW + 8 + tl.col * 15) + tl.xJitter;
          const baseY = tl.yNorm * halfL * 0.92 + tl.yJitter;
          // On final 600B climax, tiles scatter outward cleanly with the blast!
          const bx = baseX + (sea.climax ? tl.blastVx * blastT : 0);
          const by = baseY + (sea.climax ? tl.blastVy * blastT : 0);
          const rot = tl.rot + (sea.climax ? tl.blastVrot * blastT : 0);
          const ignited = tl.isTag && (sea.age >= tl.igniteAt || !!sea.climax);

          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(rot);
          ctx.fillStyle = ignited ? (heat > 0.65 ? '#fef08a' : '#fed7aa') : tl.shade;
          ctx.strokeStyle = ignited ? '#dc2626' : '#475569';
          ctx.lineWidth = ignited ? 1.15 : 0.9;
          ctx.fillRect(-tl.w * 0.5, -tl.h * 0.5, tl.w, tl.h);
          ctx.strokeRect(-tl.w * 0.5, -tl.h * 0.5, tl.w, tl.h);
          if (ignited) {
            // Simple crimson seal center mark matching the anime explosive tag
            ctx.fillStyle = '#b91c1c';
            ctx.fillRect(-2.2, -3.2, 4.4, 6.4);
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  function drawAir(ctx, s) {
    // 1. Visible Glowing Explosive Paper Tags stuck on marked enemies!
    for (const [e, mk] of s.tags.entries()) {
      if (!targetable(e)) continue;
      for (let k = 0; k < mk.stacks; k++) {
        const ox = (k - (mk.stacks - 1) * 0.5) * 14;
        G.KonanArt?.drawProp(ctx, 'paperTag', e.x + ox, e.y - 26, {
          size: 26,
          rotation: Math.sin(s.clock * 8 + k) * 0.22,
          alpha: 0.95,
          smooth: true,
        });
      }
    }

    // 2. Active Paper Clone Decoys (Gracefully dissolves into white origami sheets — NO ugly explosion!)
    for (const cl of s.clones) {
      const p = clamp(cl.age / cl.ttl, 0, 1);
      const dissolving = p > 0.70;
      const dissolveT = dissolving ? clamp((p - 0.70) / 0.30, 0, 1) : 0;
      G.KonanArt?.drawProp(ctx, 'paperVortex', cl.x, cl.y + 4, {
        size: cl.radius * (0.72 + p * 0.32),
        tiltY: 0.58,
        rotation: cl.age * (dissolving ? 9 : 4.5),
        alpha: 0.65 * (1 - dissolveT * 0.75),
        smooth: true,
      });
      G.KonanArt?.draw(ctx, s.owner, {
        x: cl.x, y: cl.y, height: 62, state: 'idle', time: cl.age,
        alpha: 0.86 * (1 - dissolveT * 0.92),
      });
      // Rising white rectangular paper sheets peeling directly off the dissolving clone body!
      if (dissolving) {
        ctx.save();
        for (let k = 0; k < 8; k++) {
          const ang = k * (TAU / 8) + dissolveT * 2.4;
          const r = 8 + dissolveT * 36;
          const px = cl.x + Math.cos(ang) * r;
          const py = cl.y - 22 - dissolveT * 24 + Math.sin(ang) * r * 0.55;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang + dissolveT * 4);
          ctx.globalAlpha = 0.95 * (1 - dissolveT * 0.25);
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.1;
          ctx.fillRect(-7, -4.5, 14, 9);
          ctx.strokeRect(-7, -4.5, 14, 9);
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // 3. Clean Minimalist Airborne VFX: 18 Crisp Explosive Tags + Single Iconic 2D Climax Starburst!
    if (s.sea) {
      const sea = s.sea;
      const pSea = clamp(sea.age / sea.life, 0, 1);
      const fade = pSea < 0.06 ? pSea / 0.06 : (pSea > 0.85 ? (1 - pSea) / 0.15 : 1);

      // (a) 18 crisp native-scale explosive paper tags gliding cleanly into the rift
      for (const tg of sea.tagStream) {
        const tx = sea.x + tg.xOff;
        const ty = sea.y + tg.yOff - tg.z;
        const tAlpha = clamp((1 - tg.z / 135) * 1.1, 0.25, 0.95) * fade;
        if (sea.age >= tg.igniteAt || sea.climax) {
          G.KonanArt?.drawProp(ctx, 'paperTag', tx, ty, {
            size: 22,
            rotation: tg.rot,
            alpha: tAlpha,
            smooth: true,
          });
        } else {
          ctx.save();
          ctx.translate(tx, ty);
          ctx.rotate(tg.rot);
          ctx.globalAlpha = tAlpha;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1.1;
          ctx.fillRect(-5, -8, 10, 16);
          ctx.strokeRect(-5, -8, 10, 16);
          ctx.restore();
        }
      }

      // (b) Single clean punchy 2D cel-shaded climax explosion on 600-Billion detonation
      if (sea.climax) {
        const cl = sea.climax;
        const bp = clamp(cl.age / cl.life, 0, 1);
        const expand = 0.45 + 0.65 * (1 - Math.pow(1 - bp, 2.6));
        const ba = bp < 0.14 ? bp / 0.14 : Math.pow(1 - (bp - 0.14) / 0.86, 1.35);
        G.KonanArt?.drawUlt(ctx, 'climax', sea.x, sea.y - 8, {
          size: Math.min(430, sea.radius * 0.92) * expand,
          rotation: bp * 0.12,
          alpha: ba * 0.95 * fade,
        });
      }
    }

    // 4. Flying Origami Paper Planes & Massive Piercing Paper Spears
    for (const sh of s.shots) {
      if (sh.kind === 'plane') {
        const bank = 1 - Math.abs(Math.sin(sh.age * 6.5)) * 0.12;
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.angle);
        // Soft 2.5D ground shadow underneath
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.beginPath();
        ctx.ellipse(-2, 13, 20, 7, 0, 0, TAU);
        ctx.fill();
        // Clean twin wingtip wind slipstream ribbons
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-48, -9 * bank); ctx.lineTo(-16, -9 * bank);
        ctx.moveTo(-48, 9 * bank); ctx.lineTo(-16, 9 * bank);
        ctx.stroke();
        ctx.restore();
        // High-res cel-shaded folded white origami paper airplane sprite!
        G.KonanArt?.drawProp(ctx, 'paperPlane', sh.x, sh.y, {
          size: 62,
          rotation: sh.angle,
          tiltY: 1,
          smooth: true,
        });
        continue;
      }
      const len = sh.kind === 'spear' ? 54 : 26;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = sh.kind === 'spear' ? '#f8fafc' : '#bae6fd';
      ctx.lineWidth = sh.kind === 'spear' ? 7 : 3.5;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(sh.x - Math.cos(sh.angle) * len, sh.y - Math.sin(sh.angle) * len);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();
      ctx.restore();
      G.KonanArt?.drawProp(ctx, sh.kind === 'spear' ? 'paperSpear' : 'paperShuriken', sh.x, sh.y, {
        size: sh.size,
        rotation: sh.kind === 'spear' ? sh.angle : sh.spin,
        smooth: true,
      });
    }

    // 5. Homing Origami Paper Butterflies
    for (const bf of s.butterflies) {
      const flap = 0.85 + Math.sin(bf.age * 24 + bf.phase) * 0.18;
      G.KonanArt?.drawProp(ctx, 'paperButterfly', bf.x, bf.y, {
        size: 42 * flap,
        rotation: bf.angle + Math.PI * 0.5,
        smooth: true,
      });
    }

    // 5b. Zero-damage Ice Paper frost-slow origami sheets & chilled enemy frost rings
    for (const [e, until] of s.frostMarks.entries()) {
      if (!targetable(e) || until <= s.clock) continue;
      const rem = clamp((until - s.clock) / 0.5, 0, 1);
      ctx.save();
      ctx.translate(e.x, e.y + 4);
      ctx.scale(1, 0.52);
      ctx.globalAlpha = 0.52 * rem;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(15, (e.r || 14) + 5), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    for (const sh of s.iceSheets) {
      const fade = sh.age > sh.life * 0.72 ? (1 - (sh.age - sh.life * 0.72) / (sh.life * 0.28)) : 1;
      const flutter = 0.45 + Math.abs(Math.sin(s.clock * 11 + sh.phase)) * 0.55;
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.angle);
      ctx.globalAlpha = 0.90 * clamp(fade, 0, 1);
      // Icy frost tail
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-4, 0);
      ctx.stroke();
      // Crisp translucent ice-blue origami diamond sheet
      ctx.scale(1, flutter);
      ctx.fillStyle = '#cffafe';
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(9.5, 0);
      ctx.lineTo(0, -5.8);
      ctx.lineTo(-9.5, 0);
      ctx.lineTo(0, 5.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-5.5, 0);
      ctx.lineTo(5.5, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 6. High-Visibility Slanted Paper Spear Rain + Grounded Spear Forest!
    const rainAng = Math.PI * 0.44; // dramatic slanted rainstorm angle (~79 deg)
    const rainCos = Math.cos(rainAng), rainSin = Math.sin(rainAng);
    for (const rn of s.rains) {
      if (rn.delay > 0) {
        // Early telegraph ring on ground before spear drops
        const dp = 1 - clamp(rn.delay / Math.max(0.14, rn.maxDelay || 0.4), 0, 1);
        ctx.save();
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.30 + dp * 0.45})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(rn.x, rn.y, 26 - dp * 8, (26 - dp * 8) * 0.54, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (!rn.hit) {
        const p = clamp(rn.fallAge / rn.fallDur, 0, 1);
        const ease = p * p; // accelerates as it plunges down!
        const distBack = (1 - ease) * 380;
        const sx = rn.x - rainCos * distBack;
        const sy = rn.y - rainSin * distBack;
        // Ground target ring + inner shadow
        ctx.save();
        ctx.fillStyle = `rgba(15, 23, 42, ${0.15 + ease * 0.28})`;
        ctx.beginPath();
        ctx.ellipse(rn.x, rn.y, 14 + ease * 8, (14 + ease * 8) * 0.54, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(rn.x, rn.y, 22 - ease * 8, (22 - ease * 8) * 0.54, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
        // Bright 140px sky-piercing white/cyan wind streak behind each plunging spear!
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(sx - rainCos * 140, sy - rainSin * 140);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(sx - rainCos * 115, sy - rainSin * 115);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.restore();
        G.KonanArt?.drawProp(ctx, 'paperSpear', sx, sy, {
          size: 92,
          rotation: rainAng,
          smooth: true,
        });
      } else {
        // Spear stuck firmly in the ground, vibrating slightly before dissolving into paper flakes!
        const sp = clamp((rn.stickAge || 0) / (rn.stickDur || 0.65), 0, 1);
        const alpha = sp > 0.68 ? (1 - sp) / 0.32 : 1;
        const vib = sp < 0.18 ? Math.sin(sp * 90) * 0.06 * (1 - sp / 0.18) : 0;
        ctx.save();
        ctx.globalAlpha = alpha;
        // Ground impact shock ring
        if (sp < 0.32) {
          const rp = sp / 0.32;
          ctx.strokeStyle = `rgba(248, 250, 252, ${0.85 * (1 - rp)})`;
          ctx.lineWidth = 2.6 * (1 - rp * 0.5);
          ctx.beginPath();
          ctx.ellipse(rn.x, rn.y, 12 + rp * 34, (12 + rp * 34) * 0.52, 0, 0, TAU);
          ctx.stroke();
        }
        // Dark ground crack / shadow at spear base
        ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
        ctx.beginPath();
        ctx.ellipse(rn.x, rn.y, 14, 7, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
        // Draw spear embedded tip-down into (rn.x, rn.y)
        G.KonanArt?.drawProp(ctx, 'paperSpear', rn.x - rainCos * 26, rn.y - rainSin * 26, {
          size: 88,
          rotation: rainAng + vib,
          alpha,
          smooth: true,
        });
      }
    }

    // 7. Paper Explosion & Detonation Shockwaves
    for (const b of s.bursts) {
      const p = clamp(b.age / b.life, 0, 1);
      G.KonanArt?.drawProp(ctx, b.key, b.x, b.y, {
        size: b.size * (0.62 + p * 0.58),
        tiltY: b.size > 200 ? 0.64 : 1,
        rotation: b.age * 2.5,
        alpha: (1 - p) * 0.95,
        smooth: true,
      });
    }

    // 8. Fluttering Origami Paper Flakes & Fiery Embers
    for (const pt of s.particles) {
      const p = clamp(pt.age / pt.life, 0, 1);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = pt.border;
      ctx.lineWidth = 0.8;
      ctx.fillRect(-pt.w * 0.5, -pt.h * 0.5, pt.w, pt.h);
      ctx.strokeRect(-pt.w * 0.5, -pt.h * 0.5, pt.w, pt.h);
      ctx.restore();
    }

    function drawJaggedBolt(x1, y1, x2, y2, seed, colorOuter, colorCore, width, alpha = 1) {
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 4) return;
      const segs = Math.max(3, Math.min(8, Math.round(len / 26)));
      const nx = -dy / len, ny = dx / len;
      const pts = [{ x: x1, y: y1 }];
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const j = Math.sin(seed * 1.7 + i * 9.3 + s.clock * 42) * Math.min(13, len * 0.14);
        pts.push({ x: x1 + dx * t + nx * j, y: y1 + dy * t + ny * j });
      }
      pts.push({ x: x2, y: y2 });
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = colorOuter;
      ctx.lineWidth = width * 2.2;
      ctx.stroke();
      ctx.strokeStyle = colorCore;
      ctx.lineWidth = Math.max(1.1, width * 0.78);
      ctx.stroke();
      ctx.restore();
    }

    // 8b. Gaara-Inspired Consumable Origami Paper Shield Guardians (with live Thunder Paper Shield electric web!)
    const thunderOn = !!moveByMode(s.owner, 'konan-thunder-shield');
    const totalGuards = s.paperGuards.length;
    const readyList = [];
    for (const g of s.paperGuards) {
      if (!g.ready) continue;
      readyList.push(g);
      const flutter = 0.55 + Math.abs(Math.sin(s.clock * 9 + g.phase)) * 0.45;
      const popScale = g.spawnPop > 0 ? (1 + (g.spawnPop / 0.28) * 0.45) : 1;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      ctx.scale(popScale, flutter * popScale);
      ctx.globalAlpha = 0.96;
      // Subtle luminous ribbon trail (electric cyan/yellow when Thunder Paper Shield is learned!)
      ctx.strokeStyle = thunderOn
        ? (g.fiery ? 'rgba(253, 224, 71, 0.85)' : 'rgba(56, 189, 248, 0.85)')
        : (g.fiery ? 'rgba(251, 146, 60, 0.55)' : 'rgba(224, 242, 254, 0.65)');
      ctx.lineWidth = thunderOn ? 2.9 : 2.4;
      ctx.beginPath();
      ctx.moveTo(thunderOn ? -20 : -16, 0);
      if (thunderOn) {
        ctx.lineTo(-13, Math.sin(s.clock * 38 + g.phase) * 3.5);
      }
      ctx.lineTo(-5, 0);
      ctx.stroke();
      ctx.fillStyle = g.spawnPop > 0 ? '#fef9c3' : (thunderOn ? '#f0f9ff' : '#ffffff');
      ctx.strokeStyle = thunderOn ? (g.fiery ? '#facc15' : '#0284c7') : (g.fiery ? '#ea580c' : '#475569');
      ctx.lineWidth = thunderOn ? 1.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(0, -5.5);
      ctx.lineTo(-9, 0);
      ctx.lineTo(0, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = thunderOn ? '#38bdf8' : (g.fiery && g.ready ? '#fdba74' : '#94a3b8');
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.restore();
    }
    const readyGuardsCount = readyList.length;

    // Live crackling electric arcs linking adjacent Thunder Paper Shield sheets (main player only; capped to 6 links for mobile 60fps!)
    const ownerIsClone = isSelfClone(s.owner);
    if (thunderOn && !ownerIsClone && readyList.length >= 2) {
      const step = Math.max(1, Math.ceil(readyList.length / 6));
      for (let i = 0; i < readyList.length; i += step) {
        const a = readyList[i];
        const b = readyList[(i + 1) % readyList.length];
        if (dist(a.x, a.y, b.x, b.y) <= 135) {
          drawJaggedBolt(a.x, a.y, b.x, b.y, i * 17.3 + Math.floor(s.clock * 14), 'rgba(56, 189, 248, 0.72)', 'rgba(255, 255, 255, 0.90)', 1.6, 0.82);
        }
      }
    }

    // 8c. Gaara-style Paper Shield Reserve Arc & Impact Ripple around Konan (electrified when Thunder Shield is active!)
    if (totalGuards > 0) {
      const ratio = clamp(readyGuardsCount / totalGuards, 0, 1);
      ctx.save();
      ctx.translate(s.owner.x, s.owner.y + 8);
      ctx.scale(1, 0.42);
      // Faint track ring
      ctx.strokeStyle = thunderOn ? 'rgba(56, 189, 248, 0.30)' : 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, TAU);
      ctx.stroke();
      // Active shield arc proportional to ready sheets
      if (ratio > 0) {
        ctx.strokeStyle = s.shieldFlash > 0
          ? '#fef08a'
          : (thunderOn ? 'rgba(56, 189, 248, 0.95)' : 'rgba(248, 250, 252, 0.85)');
        ctx.lineWidth = s.shieldFlash > 0 ? 5.2 : (thunderOn ? 4.0 : 3.4);
        ctx.beginPath();
        ctx.arc(0, 0, 34, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * ratio);
        ctx.stroke();
      }
      // Impact burst ring when paper shield absorbs damage or breaks
      if (s.shieldFlash > 0) {
        const fp = 1 - s.shieldFlash / 0.28;
        ctx.strokeStyle = s.shieldBroken
          ? `rgba(252, 165, 165, ${1 - fp})`
          : (thunderOn ? `rgba(56, 189, 248, ${1 - fp})` : `rgba(255, 255, 255, ${1 - fp})`);
        ctx.lineWidth = 4.2 * (1 - fp * 0.6);
        ctx.beginPath();
        ctx.arc(0, 0, 34 + fp * 28, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      // Orbiting jagged lightning sparks around Konan's Thunder Paper Shield (main player only for clone perf!)
      if (thunderOn && !ownerIsClone && readyGuardsCount > 0) {
        for (let k = 0; k < 3; k++) {
          const a1 = s.clock * 4.2 + k * (TAU / 3);
          const a2 = a1 + 0.72;
          const x1 = s.owner.x + Math.cos(a1) * 38;
          const y1 = s.owner.y - 6 + Math.sin(a1) * 18;
          const x2 = s.owner.x + Math.cos(a2) * 38;
          const y2 = s.owner.y - 6 + Math.sin(a2) * 18;
          drawJaggedBolt(x1, y1, x2, y2, k * 31 + Math.floor(s.clock * 16), '#38bdf8', '#fef9c3', 1.8, 0.92);
        }
      }
    }

    // 8c-2. Active High-Contrast Thunder Paper Shield Lightning Arcs (hits, chain bolts, counter-shocks!)
    if (s.lightningArcs.length) {
      for (const arc of s.lightningArcs) {
        const alpha = 1 - clamp(arc.age / arc.life, 0, 1);
        drawJaggedBolt(arc.x1, arc.y1, arc.x2, arc.y2, arc.seed, arc.color, arc.core, arc.width, alpha);
        // Electric impact spark cross at target point
        ctx.save();
        ctx.translate(arc.x2, arc.y2);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.0;
        const r = 6 + (1 - alpha) * 9;
        ctx.beginPath();
        ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
        ctx.moveTo(0, -r); ctx.lineTo(0, r);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 8d. 600B Climax Swirling Paper Swarm Mass-Strike (large rectangular fluttering origami sheets + luminous trails!)
    if (s.ultSwarm.length) {
      for (const up of s.ultSwarm) {
        const isStrike = up.phase === 'strike';
        const chargeGlow = isStrike ? 1 : clamp((up.age / up.swirlDur - 0.45) / 0.55, 0, 1);
        // Luminous ribbon trail
        if (up.trail.length >= 2) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(up.trail[0].x, up.trail[0].y);
          for (let ti = 1; ti < up.trail.length; ti++) ctx.lineTo(up.trail[ti].x, up.trail[ti].y);
          ctx.strokeStyle = up.fromClone
            ? (isStrike ? 'rgba(224, 242, 254, 0.85)' : 'rgba(248, 250, 252, 0.55)')
            : isStrike
              ? (up.fiery ? 'rgba(251, 146, 60, 0.85)' : 'rgba(254, 240, 138, 0.85)')
              : `rgba(248, 250, 252, ${0.35 + chargeGlow * 0.45})`;
          ctx.lineWidth = isStrike ? (up.fromClone ? 3.2 : 4.2) : 2.6;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
        // Rectangular origami paper sheet rotating in 3D space!
        const flutter = 0.50 + Math.abs(Math.sin(s.clock * 14 + up.flutterPhase)) * 0.50;
        ctx.save();
        ctx.translate(up.x, up.y);
        ctx.rotate(up.ang);
        ctx.scale(isStrike ? 1.20 : 1.05, flutter * (isStrike ? 1.05 : 0.96));
        ctx.fillStyle = (!up.fromClone && isStrike && up.fiery) ? '#fef08a' : '#ffffff';
        ctx.strokeStyle = (!up.fromClone && (isStrike || chargeGlow > 0.3)) ? '#ea580c' : '#475569';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-10, -6.5, 20, 13);
        ctx.strokeRect(-10, -6.5, 20, 13);
        // Glowing crimson explosive tag seal center (only for 600B ult sheets)
        if (!up.fromClone && (up.fiery || isStrike || chargeGlow > 0.4)) {
          ctx.fillStyle = isStrike ? '#ef4444' : `rgba(239, 68, 68, ${0.45 + chargeGlow * 0.55})`;
          ctx.fillRect(-3.5, -3.5, 7, 7);
        }
        ctx.restore();
      }
    }

    // 9. Authentic MapleStory-Style Rising Stacked Crimson-Gold Damage Towers!
    if (s.comboNums.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const cn of s.comboNums) {
        const p = clamp(cn.age / cn.life, 0, 1);
        const a = p > 0.70 ? (1 - p) / 0.30 : 1;
        let sc = 1.0;
        if (cn.age < 0.06) sc = 1.45 - 0.51 * (cn.age / 0.06);
        else if (cn.age < 0.12) sc = 0.94 + 0.06 * ((cn.age - 0.06) / 0.06);
        let sx = 0, sy = 0;
        if (cn.crit && cn.age < 0.14) {
          const mag = (cn.huge ? 6.5 : 4.0) * (1 - cn.age / 0.14);
          sx = Math.sin(cn.age * 190 + cn.seed) * mag;
          sy = Math.cos(cn.age * 230 + cn.seed * 1.7) * mag * 0.7;
        }
        const fSize = cn.huge ? 23 : cn.gold ? 15 : 13;
        const stepX = fSize * 0.62;
        const chars = cn.text;
        const startX = -((chars.length - 1) * stepX) * 0.5;

        ctx.save();
        ctx.translate(cn.x + sx, cn.y + sy);
        ctx.scale(sc, sc);
        ctx.globalAlpha = a;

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

        ctx.font = `900 ${fSize}px "Arial Black", "Microsoft JhengHei", sans-serif`;
        ctx.lineWidth = cn.huge ? 5 : cn.gold ? 3.8 : 3.2;
        ctx.strokeStyle = cn.huge ? '#450a0a' : cn.crit ? '#7c2d12' : '#431407';
        const fillCol = cn.huge ? '#fde047' : cn.crit ? '#fb923c' : cn.gold ? '#fef08a' : '#fed7aa';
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

    // 10. Crystal-Clear 600 Billion Paper Bombs Callout Banner + Rolling Blast Counter!
    if (s.sea && s.sea.banner) {
      const sea = s.sea;
      const bn = sea.banner;
      const pSea = clamp(sea.age / sea.life, 0, 1);
      const fade = pSea > 0.86 ? (1 - pSea) / 0.14 : 1;
      const pop = bn.age < 0.12 ? (1.28 - 0.28 * (bn.age / 0.12)) : 1.0;
      const bx = sea.x;
      const by = sea.y - Math.min(118, sea.radius * 0.56) - 20;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(pop, pop);
      ctx.globalAlpha = fade;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Sleek crimson-obsidian tapered ribbon backdrop with gold trim lines
      const ribW = bn.isLast ? 260 : 210;
      const ribH = bn.isLast ? 40 : 32;
      const ribGrad = ctx.createLinearGradient(-ribW * 0.5, 0, ribW * 0.5, 0);
      ribGrad.addColorStop(0, 'rgba(24, 6, 10, 0)');
      ribGrad.addColorStop(0.20, 'rgba(38, 8, 12, 0.72)');
      ribGrad.addColorStop(0.50, bn.isLast ? 'rgba(127, 29, 29, 0.82)' : 'rgba(69, 10, 10, 0.76)');
      ribGrad.addColorStop(0.80, 'rgba(38, 8, 12, 0.72)');
      ribGrad.addColorStop(1, 'rgba(24, 6, 10, 0)');
      ctx.fillStyle = ribGrad;
      ctx.fillRect(-ribW * 0.5, -ribH * 0.5, ribW, ribH);

      const lineGrad = ctx.createLinearGradient(-ribW * 0.45, 0, ribW * 0.45, 0);
      lineGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
      lineGrad.addColorStop(0.5, bn.isLast ? 'rgba(253, 224, 71, 0.92)' : 'rgba(251, 146, 60, 0.78)');
      lineGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = lineGrad;
      ctx.fillRect(-ribW * 0.45, -ribH * 0.5, ribW * 0.90, 1.5);
      ctx.fillRect(-ribW * 0.45, ribH * 0.5 - 1.5, ribW * 0.90, 1.5);

      if (sea.hitCount > 0) {
        const hitStr = sea.hitCount >= sea.targetHits ? `${sea.hitCount} 連爆!!` : `${sea.hitCount} 連爆`;
        ctx.font = sea.hitCount >= sea.targetHits
          ? '900 22px "Arial Black", "Microsoft JhengHei", sans-serif'
          : '900 17px "Arial Black", "Microsoft JhengHei", sans-serif';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#3b0707';
        ctx.strokeText(hitStr, 0, -28);
        ctx.fillStyle = sea.hitCount >= sea.targetHits ? '#fde047' : '#fed7aa';
        ctx.fillText(hitStr, 0, -28);
      }

      ctx.font = bn.isLast
        ? '900 26px "Microsoft JhengHei", "PingFang TC", sans-serif'
        : '900 20px "Microsoft JhengHei", "PingFang TC", sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = bn.isLast ? 6.5 : 5;
      ctx.strokeStyle = '#2d0606';
      ctx.strokeText(bn.text, 0, 0);
      ctx.fillStyle = bn.isLast ? '#fef08a' : '#fff7ed';
      ctx.fillText(bn.text, 0, 0);

      // Sleek 5-segment explosive tag phase gauge beneath the ribbon
      const total = bn.total || 5;
      const segW = 20, segH = 4, gap = 5;
      const totalW = total * segW + (total - 1) * gap;
      const startX = -totalW * 0.5;
      for (let i = 0; i < total; i++) {
        const lit = i < bn.step;
        ctx.fillStyle = lit ? (i === total - 1 ? '#fde047' : '#f97316') : 'rgba(254, 215, 170, 0.25)';
        ctx.fillRect(startX + i * (segW + gap), ribH * 0.5 + 5, segW, segH);
        if (lit) {
          ctx.strokeStyle = '#450a0a';
          ctx.lineWidth = 1;
          ctx.strokeRect(startX + i * (segW + gap), ribH * 0.5 + 5, segW, segH);
        }
      }
      ctx.restore();
    }
  }

  // Pre-resolve projectile sweep so fast hostile bullets crossing any ready Paper Shield guardian are intercepted BEFORE hitting Konan!
  function preResolveIntercept(owner) {
    if (!valid(owner) || G.Game?.state !== 'playing' || owner.frozen) return;
    const s = stateFor(owner);
    if (!s || !s.paperGuards.length) return;
    const projAll = G.Projectiles?.all?.();
    if (!projAll) return;
    const mShield = moveByMode(owner, 'konan-paper-shield');
    const sp = mShield ? profile(owner, mShield) : { rechargeShield: 7.6 };
    const tp = thunderProfile(owner);
    for (const b of [...projAll]) {
      if (!b || b.friendly !== false || b.unblockable || b.guardUnblockable || b.uninterceptable ||
          b.hazard || b.laser || b.beam || b.ground || b.orb) continue;
      const hitR = 26 + Math.max(0, b.r || 6);
      for (const g of s.paperGuards) {
        if (!g.ready) continue;
        if (dist(g.x, g.y, b.x, b.y) <= hitR) {
          G.Projectiles.remove(b);
          g.ready = false;
          g.recharge = sp.rechargeShield;
          g.maxRecharge = sp.rechargeShield;
          s.shieldFlash = 0.22;
          spawnPaperFlakes(s, b.x, b.y, 7, false);
          if (tp.active) {
            pushLightningArc(s, owner.x, owner.y - 16, b.x, b.y, { color: '#38bdf8', core: '#ffffff', width: 2.4, life: 0.18 });
          }
          if (G.FX?.dmgText && !isSelfClone(owner)) {
            G.FX.dmgText(b.x, b.y - 14, tp.active ? '雷紙攔截！' : '紙盾攔截！', tp.active ? '#7dd3fc' : '#e2e8f0');
          }
          playSfxThrottled(s, 'hit', 0.14);
          break;
        }
      }
    }
  }

  // Hook G.Combat lifecycle (forwarding ALL arguments!)
  const C = G.Combat;
  const prevTick = C.tick, prevResolve = C.resolve, prevClear = C.clearFields;
  const prevDrawGround = C.drawGroundFields, prevDrawAir = C.drawAirFields;

  C.clearFields = function (...args) {
    clear();
    return prevClear.apply(this, args);
  };
  C.resolve = function (dt, pl, ...rest) {
    const p = pl || G.Game?.player;
    if (valid(p)) preResolveIntercept(p);
    if (p === G.Game?.player) {
      for (const cl of G.SelfClones?.actors?.() || []) if (valid(cl)) preResolveIntercept(cl);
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

  // Register Quantity +1 consumers for Konan skills (Paper Shield Swarm gets +3 sheets/pick up to 80!)
  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('konan-paper-shield', (player, move) => ({ 舞紙盾紙片數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('konan-shuriken', (player, move) => ({ 紙飛機齊飛數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('konan-butterflies', (player, move) => ({ 追蹤紙蝶數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('konan-clone', (player, move) => ({ 紙分身誘餌數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('konan-spears', (player, move) => ({ 紙矛齊射數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('konan-600b', (player, move) => ({ 終結紙群數: profile(player, move).swarmCount }));
  }

  // Paper Decoy 45% DR + Thunder Shield counter-shock (2.5s CD) + Lv.3 Paper Angel "Paper Scatter" lethal-save!
  // (Paper Shield guardians intercept hostile projectiles in mid-air like Gaara's sand guards; direct body hits deal normal damage!)
  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        if (s.clock < s.paperDrUntil) dmg = dmg * 0.55;
        if (dmg > 0 && !(this.invuln > 0)) {
          const tpHurt = thunderProfile(this);
          if (tpHurt.active && s.clock - s.lastCounterAt >= 2.5) {
            s.lastCounterAt = s.clock;
            s.shieldFlash = 0.24;
            const shockTargets = enemiesIn(this.x, this.y, 175).slice(0, 3);
            for (const se of shockTargets) {
              deal(s, se, tpHurt.counterDmg, 'electric', 130, this.x, this.y, tpHurt.moveId, '#38bdf8');
              if (se.applySlow) se.applySlow(isStrongEnemy(se) ? 0.20 : 0.50, 0.50);
              pushLightningArc(s, this.x, this.y - 18, se.x, se.y - 12, { color: '#38bdf8', core: '#fef08a', width: 3.2, life: 0.26 });
            }
          }
        }
        const mAngel = moveByMode(this, 'konan-angel');
        if (mAngel && !s.angel.saveUsed && rank(mAngel) >= 3 && this.hp - dmg <= 0) {
          s.angel.saveUsed = true;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.42));
          s.invulnUntil = s.clock + 2.2;
          spawnPaperFlakes(s, this.x, this.y, 24, false);
          s.bursts.push({ x: this.x, y: this.y, size: 190, age: 0, life: 0.45, key: 'paperExplosion' });
          for (const e of enemiesIn(this.x, this.y, 195)) {
            deal(s, e, 420 * (this.atk || 1), 'fire', 260, this.x, this.y, mAngel.id, '#fef08a');
          }
          if (G.FX?.dmgText) G.FX.dmgText(this.x, this.y - 74, '式紙散化・天使重生！！', '#f8fafc');
          playSfxThrottled(s, 'boom', 0.2);
          return;
        }
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoKonan = {
    dex: DEX,
    MODES,
    supports,
    profile,
    stateFor,
    clear,
    activeFor: owner => stateFor(owner)?.pose || null,
    isAngel: owner => !!stateFor(owner)?.angel?.active,
    statusFor: (owner, move) => {
      const s = stateFor(owner);
      if (!s) return null;
      const mode = move?.digiMode;
      if (mode === 'konan-paper-shield') {
        const total = s.paperGuards.length || 1;
        const ready = s.paperGuards.reduce((n, g) => n + (g.ready ? 1 : 0), 0);
        const hasThunder = !!moveByMode(owner, 'konan-thunder-shield');
        return { label: `${hasThunder ? '雷紙' : '紙片'} ${ready}/${total}`, fraction: 1 - ready / total, ready, total, thunder: hasThunder };
      }
      if (mode === 'konan-thunder-shield') {
        return { label: '雷電啟動', fraction: 0 };
      }
      if (mode === 'konan-600b') {
        if (s.ultSwarm.some(u => !u.fromClone)) return { label: '紙群齊攻', fraction: 0 };
        const rem = Math.max(0, s.cooldowns.sea600b || 0);
        const cd = profile(owner, move).cd || 25.5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      if (mode === 'konan-angel') {
        return { label: s.angel.active ? '天使翼開' : '覺醒中', fraction: 0 };
      }
      const cdMap = {
        'konan-shuriken': 'shuriken',
        'konan-ice-paper': 'icePaper',
        'konan-butterflies': 'butterflies',
        'konan-clone': 'clone',
        'konan-spears': 'spears',
      };
      const cdKey = cdMap[mode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 6;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '式紙', fraction: 0 };
    },
  };
})();
