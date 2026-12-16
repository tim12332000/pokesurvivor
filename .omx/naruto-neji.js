/* Neji Hyuga (dex 30023) — Shippuden Byakugan & Eight Trigrams Gentle Fist Combat System.
 *
 * Lv.1 -> Lv.6 Progressive Tenketsu Resonance Kit (100% Authored Pixel Props + Standard Boss TTK):
 *   Lv.1 naruto-neji             (neji-gentle-fist)  : Gentle Fist palm bolts (+Q direct +1), stacks Tenketsu marks -> auto 3-stack Tenketsu Burst!
 *   Lv.2 naruto-neji-air-palm    (neji-air-palm)     : Eight Trigrams Air Palm piercing shockwave (+Q direct +1), +2 Tenketsu stacks & heavy knockback!
 *   Lv.3 naruto-neji-rotation    (neji-rotation)     : Eight Trigrams Palm Rotation (Kaiten) spinning dome — 75% DR, destroys enemy bullets, magnetizes XP!
 *   Lv.4 naruto-neji-byakugan    (neji-byakugan)     : Permanent Byakugan — crit/speed/chakra boost + periodic Tenketsu Needles (+Q +1) + Lv.3 lethal-save Kaiten!
 *   Lv.5 naruto-neji-vacuum-wall (neji-vacuum-wall)  : Eight Trigrams Vacuum Wall Palm — wide double air-pressure wave pushing horde & popping Tenketsu marks!
 *   Lv.6 naruto-neji-64palms     (neji-64palms)      : Eight Trigrams 64 Palms (Lv.5 -> 128 Palms) — ground Bagua seal, anime beat-by-beat crescendo, colossal finisher!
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
  ]);

  const states = new Map();
  let serial = 0;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const alive = a => !!a && !a.dead && a.hp > 0;
  const valid = a => alive(a) && (a === G.Game.player || !!G.SelfClones?.isActor?.(a)) && (a.mon?.dex ?? a.dex) === DEX;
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
        cooldowns: { gentle: 0.35, airPalm: 1.0, rotation: 2.2, vacuum: 3.4, palms64: 5.0 },
        pose: null,
        shots: [],       // Gentle Fist bolts, Air Palms, Vacuum Walls
        needles: [],     // Byakugan vertical Tenketsu needles
        bursts: [],      // Tenketsu Pop & 64-Palm Finisher bursts
        marks: new Map(), // enemy -> { stacks, until }
        rotation: null,  // Active Kaiten spinning dome
        domain: null,    // Active 64/128 Palms Bagua domain
        byakugan: { active: false, lastLvl: 0, dmgMul: 1, needleT: 1.2, saveUsed: false },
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

  function profile(a, m) {
    const L = rank(m);
    const Q = Math.max(0, Math.min(20, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const atk = a?.atk ?? 1;
    const cdMul = a?.cdMul ?? 1;
    const mode = typeof m === 'string' ? m : (m?.digiMode || 'neji-gentle-fist');

    if (mode === 'neji-gentle-fist') {
      const count = Math.min(12, 1 + L + Q); // Lv.1..5 => 2..6 (+Q direct +1 up to 12)
      return {
        kind: 'gentle', L, Q, count,
        cd: Math.max(1.45, (2.85 - (L - 1) * 0.14) * cdMul),
        dmg: [28, 36, 46, 58, 72][L - 1] * atk,
        popDmg: [85, 110, 145, 185, 240][L - 1] * atk,
        range: 270,
      };
    }
    if (mode === 'neji-air-palm') {
      const count = Math.min(8, [1, 2, 2, 3, 3][L - 1] + Q); // +Q direct +1 up to 8
      return {
        kind: 'airPalm', L, Q, count,
        cd: Math.max(3.0, (5.6 - (L - 1) * 0.25) * cdMul),
        dmg: [125, 162, 208, 265, 335][L - 1] * atk,
        range: 430,
      };
    }
    if (mode === 'neji-rotation') {
      const ticks = Math.min(10, [4, 5, 5, 6, 7][L - 1] + Q);
      return {
        kind: 'rotation', L, Q, ticks,
        cd: Math.max(6.2, (11.8 - (L - 1) * 0.45) * cdMul),
        duration: [1.5, 1.7, 1.9, 2.05, 2.25][L - 1],
        radius: [110, 122, 134, 146, 160][L - 1],
        tickDmg: [56, 72, 92, 116, 145][L - 1] * atk,
        dr: 0.55,
      };
    }
    if (mode === 'neji-byakugan') {
      const targets = Math.min(10, [2, 3, 3, 4, 5][L - 1] + Q);
      return {
        kind: 'byakugan', L, Q, targets,
        cd: 0,
        dmgMul: [1.14, 1.22, 1.32, 1.42, 1.54][L - 1],
        critBonus: [0.15, 0.20, 0.25, 0.30, 0.35][L - 1],
        speedBonus: [0.10, 0.13, 0.16, 0.19, 0.22][L - 1],
        needleDmg: [135, 172, 218, 274, 345][L - 1] * atk,
        needleCd: Math.max(2.2, 3.8 - (L - 1) * 0.24),
        unlocksSave: L >= 3,
      };
    }
    if (mode === 'neji-vacuum-wall') {
      const count = Math.min(5, [1, 1, 2, 2, 2][L - 1] + Q);
      return {
        kind: 'vacuum', L, Q, count,
        cd: Math.max(5.5, (9.8 - (L - 1) * 0.40) * cdMul),
        dmg: [260, 335, 425, 535, 670][L - 1] * atk,
        width: [130, 145, 162, 180, 200][L - 1],
        range: 430,
      };
    }
    // Lv.6 Finisher: Eight Trigrams 64 Palms -> Lv.5 128 Palms!
    return {
      kind: 'palms64', L, Q,
      is128: L >= 5,
      cd: Math.max(14.5, (21.0 - (L - 1) * 0.75) * cdMul),
      radius: [390, 425, 460, 500, 545][L - 1],
      beatDmg: [14, 18, 24, 30, 38][L - 1] * atk,
      finisherDmg: [1900, 2480, 3200, 4100, 5300][L - 1] * atk,
      range: 450,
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
    // Standard 10s-20s first-boss TTK scaling while keeping 100% full horde-clearing dopamine!
    const bossScale = boss
      ? (moveId === 'naruto-neji-64palms' ? 0.18 : (moveId === 'naruto-neji-vacuum-wall' || moveId === 'naruto-neji-air-palm') ? 0.34 : 0.38)
      : (strong ? 0.70 : 1);
    const typeK = G.Types?.mult ? G.Types.mult(type, enemy.types) : 1;
    const weatherK = G.Weather?.mult ? G.Weather.mult(type) : 1;
    const crit = owner.critChance > 0 && Math.random() < owner.critChance;
    const dmg = rawDmg * bossScale * byaMul * typeK * weatherK * (crit ? 1.5 : 1);
    const dx = enemy.x - srcX, dy = enemy.y - srcY;
    const k = strong ? Math.min(22, knock * 0.25) : knock;
    enemy.hurt(dmg, color, dx, dy, k, crit ? 'crit' : G.Types?.label?.(typeK), owner, moveId);
    owner.onDealt?.(dmg);
    owner.dmgDealt = (owner.dmgDealt || 0) + dmg;
    G.DamageSplash?.hit?.(owner, enemy, dmg, color, moveId);
    return dmg;
  }

  // Tenketsu Resonance: 3 stacks -> instant AoE chakra pop & brief paralysis!
  function addTenketsu(s, enemy, stacks = 1, moveId = 'naruto-neji') {
    if (!targetable(enemy)) return;
    const cur = s.marks.get(enemy) || { stacks: 0, until: 0 };
    const nextStacks = (cur.until > s.clock ? cur.stacks : 0) + stacks;
    if (nextStacks >= 3) {
      s.marks.delete(enemy);
      const mGentle = moveByMode(s.owner, 'neji-gentle-fist');
      const popDmg = mGentle ? profile(s.owner, mGentle).popDmg : 110 * (s.owner.atk || 1);
      s.bursts.push({ x: enemy.x, y: enemy.y - 12, size: 78, age: 0, life: 0.30, key: 'finalBurst' });
      for (const e of enemiesIn(enemy.x, enemy.y, 92)) {
        deal(s, e, popDmg, 'fighting', 75, enemy.x, enemy.y, moveId, '#38bdf8');
        if (e.applySlow) e.applySlow(isStrongEnemy(e) ? 0.25 : 0.72, 0.85);
      }
      spawnSpark(s, enemy.x, enemy.y, '#e0f2fe', 7);
      playSfxThrottled(s, 'hit', 0.14);
    } else {
      s.marks.set(enemy, { stacks: nextStacks, until: s.clock + 6.0 });
    }
  }

  // --- Skill 1: Gentle Fist Tenketsu Bolts ---
  function castGentle(s, m) {
    const p = profile(s.owner, m);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range)
      .filter(e => clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e))
      .sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    if (!list.length) return false;
    const baseAim = Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x);
    setPose(s, 'gentle', 0.28, baseAim);
    for (let i = 0; i < p.count; i++) {
      const tgt = list[i % list.length];
      const a = Math.atan2(tgt.y - s.owner.y, tgt.x - s.owner.x) + (i >= list.length ? (i - list.length + 1) * 0.12 * (i % 2 ? 1 : -1) : 0);
      s.shots.push({
        kind: 'gentle', m, dmg: p.dmg, x: s.owner.x, y: s.owner.y - 22,
        vx: Math.cos(a) * 350, vy: Math.sin(a) * 350,
        angle: a, age: 0, maxAge: 0.88, radius: 26, size: 50, pierce: 2, knock: 42,
        tenketsuAdd: 1, hitSet: new Set(),
      });
    }
    playSfxThrottled(s, 'shoot', 0.22);
    return true;
  }

  // --- Skill 2: Eight Trigrams Air Palm ---
  function castAirPalm(s, m) {
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 140);
    if (!tgt) return false;
    const baseAim = Math.atan2(tgt.y - s.owner.y, tgt.x - s.owner.x);
    setPose(s, 'airPalm', 0.34, baseAim);
    const n = p.count;
    const arc = Math.min(1.15, (n - 1) * 0.22);
    for (let i = 0; i < n; i++) {
      const a = baseAim + (n === 1 ? 0 : (i / (n - 1) - 0.5) * arc);
      s.shots.push({
        kind: 'airPalm', m, dmg: p.dmg, x: s.owner.x, y: s.owner.y - 22,
        vx: Math.cos(a) * 305, vy: Math.sin(a) * 305,
        angle: a, age: 0, maxAge: 1.35, radius: 38, size: 78, pierce: 5, knock: 95,
        tenketsuAdd: 2, hitSet: new Set(),
      });
    }
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 60, '八卦空掌！', '#bae6fd');
    playSfxThrottled(s, 'shoot', 0.2);
    return true;
  }

  // --- Skill 3: Eight Trigrams Palm Rotation (Kaiten) ---
  function castRotation(s, m, isSave = false) {
    if (s.rotation && !isSave) return false;
    const p = profile(s.owner, m);
    if (!isSave && !enemiesIn(s.owner.x, s.owner.y, p.radius + 70).length) return false;
    const dur = isSave ? p.duration * 1.35 : p.duration;
    s.rotation = {
      m, p, age: 0, ttl: dur, radius: isSave ? p.radius * 1.25 : p.radius,
      tickInterval: dur / Math.max(3, p.ticks), nextTick: 0.05, isSave,
    };
    setPose(s, 'rotation', dur, 0);
    if (isSave) s.invulnUntil = Math.max(s.invulnUntil, s.clock + 2.2);
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 66, isSave ? '極限・八卦掌回天！！' : '八卦掌・回天！', '#7dd3fc');
    playSfxThrottled(s, 'boom', 0.25);
    return true;
  }

  // --- Skill 4: Permanent Byakugan ---
  function syncByakugan(s, m) {
    const p = profile(s.owner, m);
    const firstLearn = s.byakugan.lastLvl === 0;
    s.byakugan.active = true;
    s.byakugan.lastLvl = p.L;
    s.byakugan.dmgMul = p.dmgMul;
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

  // --- Skill 5: Eight Trigrams Vacuum Wall Palm ---
  function castVacuumWall(s, m) {
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 160);
    if (!tgt) return false;
    const baseAim = Math.atan2(tgt.y - s.owner.y, tgt.x - s.owner.x);
    setPose(s, 'vacuum', 0.40, baseAim);
    const n = p.count;
    const arc = Math.min(1.2, (n - 1) * 0.35);
    for (let i = 0; i < n; i++) {
      const a = baseAim + (n === 1 ? 0 : (i / (n - 1) - 0.5) * arc);
      s.shots.push({
        kind: 'vacuum', m, dmg: p.dmg, x: s.owner.x, y: s.owner.y - 22,
        vx: Math.cos(a) * 245, vy: Math.sin(a) * 245,
        angle: a, age: 0, maxAge: 1.55, radius: p.width * 0.48, size: p.width, pierce: 18, knock: 220,
        tenketsuAdd: 3, hitSet: new Set(),
      });
    }
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 66, '八卦空壁掌！', '#38bdf8');
    playSfxThrottled(s, 'boom', 0.25);
    return true;
  }

  // --- Skill 6: Finisher — Eight Trigrams 64 Palms (Lv.5 -> 128 Palms!) ---
  function cast64Palms(s, m) {
    if (s.domain) return false;
    const p = profile(s.owner, m);
    const tgt = densestCluster(s.owner, p.range, 180);
    if (!tgt) return false;
    const cx = (s.owner.x + tgt.x) * 0.5;
    const cy = (s.owner.y + tgt.y) * 0.5;
    const beats = p.is128
      ? ['二掌！', '四掌！', '八掌！', '十六掌！', '三十二掌！', '六十四掌！', '一百二十八掌！！']
      : ['二掌！', '四掌！', '八掌！', '十六掌！', '三十二掌！', '六十四掌！！'];
    s.domain = {
      m, p, x: cx, y: cy, radius: p.radius, age: 0,
      beatIdx: 0, beats, nextBeatAt: 0.22, beatStep: 0.20,
      finished: false, life: 0.22 + beats.length * 0.20 + 0.55,
    };
    s.darkSky = { age: 0, life: s.domain.life * 0.85 };
    setPose(s, 'palms64', s.domain.life * 0.8, 0);
    if (G.FX?.dmgText) G.FX.dmgText(cx, cy - 76, p.is128 ? '八卦・一百二十八掌！' : '八卦・六十四掌！', '#e0f2fe');
    playSfxThrottled(s, 'level', 0.3);
    return true;
  }

  function destroyEnemyBulletsIn(cx, cy, r) {
    const pools = [G.Combat?.projs, G.Combat?.enemyProjs, G.EnemyMgr?.projs];
    for (const arr of pools) {
      if (!Array.isArray(arr)) continue;
      for (let i = arr.length - 1; i >= 0; i--) {
        const b = arr[i];
        if (!b || b.friendly || b.owner === G.Game.player) continue;
        if (b.enemy || b.fromEnemy || b.hostile) {
          if (dist(cx, cy, b.x, b.y) <= r) arr.splice(i, 1);
        }
      }
    }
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
      if (s.cooldowns[k] > 0) s.cooldowns[k] = Math.max(0, s.cooldowns[k] - dt);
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
    if (mRot && s.cooldowns.rotation <= 0) {
      const p = profile(owner, mRot);
      if (castRotation(s, mRot, false)) { s.cooldowns.rotation = p.cd; mRot.t = p.cd; }
      else s.cooldowns.rotation = 0.45;
    }

    const mBya = moveByMode(owner, 'neji-byakugan');
    if (mBya) {
      syncByakugan(s, mBya);
      mBya.t = 0;
      const p = profile(owner, mBya);
      s.byakugan.needleT -= dt;
      if (s.byakugan.needleT <= 0) {
        const tgts = enemiesIn(owner.x, owner.y, 400)
          .filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e))
          .slice(0, p.targets);
        if (tgts.length) {
          s.byakugan.needleT = p.needleCd;
          for (const e of tgts) {
            s.needles.push({ x: e.x, y: e.y, target: e, dmg: p.needleDmg, m: mBya, age: 0, life: 0.34, hit: false });
          }
          playSfxThrottled(s, 'shoot', 0.22);
        } else {
          s.byakugan.needleT = 0.35;
        }
      }
    }

    const mVac = moveByMode(owner, 'neji-vacuum-wall');
    if (mVac && s.cooldowns.vacuum <= 0) {
      const p = profile(owner, mVac);
      if (castVacuumWall(s, mVac)) { s.cooldowns.vacuum = p.cd; mVac.t = p.cd; }
      else s.cooldowns.vacuum = 0.45;
    }

    const m64 = moveByMode(owner, 'neji-64palms');
    if (m64 && s.cooldowns.palms64 <= 0) {
      const p = profile(owner, m64);
      if (cast64Palms(s, m64)) { s.cooldowns.palms64 = p.cd; m64.t = p.cd; }
      else s.cooldowns.palms64 = 0.55;
    }

    // Update Active Kaiten Rotation Dome (Destroys Enemy Projectiles + Multi-Hit Slashes + Magnet!)
    if (s.rotation) {
      const rot = s.rotation;
      rot.age += dt;
      destroyEnemyBulletsIn(owner.x, owner.y, rot.radius);
      magnetGems(s, owner.x, owner.y, rot.radius * 1.25);
      rot.nextTick -= dt;
      if (rot.nextTick <= 0) {
        rot.nextTick = rot.tickInterval;
        for (const e of enemiesIn(owner.x, owner.y, rot.radius)) {
          if (clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
            deal(s, e, rot.p.tickDmg, 'fighting', 135, owner.x, owner.y, rot.m.id, '#7dd3fc');
            addTenketsu(s, e, 1, rot.m.id);
          }
        }
        spawnSpark(s, owner.x, owner.y, '#e0f2fe', 6);
        playSfxThrottled(s, 'hit', 0.16);
      }
      if (rot.age >= rot.ttl) s.rotation = null;
    }

    // Update Active 64 / 128 Palms Bagua Domain!
    if (s.domain) {
      const dom = s.domain;
      dom.age += dt;
      // Slow & gently pull normal enemies inside Bagua seal
      for (const e of enemiesIn(dom.x, dom.y, dom.radius)) {
        if (isStrongEnemy(e)) continue;
        if (e.applySlow) e.applySlow(0.78, 0.3);
        const d = dist(dom.x, dom.y, e.x, e.y);
        if (d > 36) {
          const pull = 195 * dt;
          const px = e.x + ((dom.x - e.x) / d) * pull;
          const py = e.y + ((dom.y - e.y) / d) * pull;
          if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
        }
      }
      if (dom.beatIdx < dom.beats.length && dom.age >= dom.nextBeatAt) {
        const label = dom.beats[dom.beatIdx];
        const isLast = dom.beatIdx === dom.beats.length - 1;
        dom.beatIdx++;
        dom.nextBeatAt += dom.beatStep;
        const targets = enemiesIn(dom.x, dom.y, dom.radius);
        for (const e of targets) {
          if (!clearPath(dom.x, dom.y, e.x, e.y, 1, e)) continue;
          if (isLast) {
            deal(s, e, dom.p.finisherDmg, 'fighting', 290, dom.x, dom.y, dom.m.id, '#e0f2fe');
            addTenketsu(s, e, 3, dom.m.id);
          } else {
            // Prelude beats seal Tenketsu points without pre-killing mobs before the 64/128-Palm climax!
            deal(s, e, dom.p.beatDmg, 'fighting', 18, dom.x, dom.y, dom.m.id, '#7dd3fc');
            s.marks.set(e, { stacks: Math.min(2, (s.marks.get(e)?.stacks || 0) + 1), until: s.clock + 4.0 });
          }
        }
        if (isLast) {
          s.bursts.push({ x: dom.x, y: dom.y, size: dom.radius * 1.55, age: 0, life: 0.55, key: 'finalBurst' });
          magnetGems(s, dom.x, dom.y, dom.radius * 1.4);
          spawnSpark(s, dom.x, dom.y, '#ffffff', 16);
          playSfxThrottled(s, 'boom', 0.12);
        } else {
          // Visual palm impact flash inside the Bagua seal
          const sampleE = targets[dom.beatIdx % Math.max(1, targets.length)];
          const fx = sampleE ? sampleE.x : dom.x + (Math.random() - 0.5) * 120;
          const fy = sampleE ? sampleE.y : dom.y + (Math.random() - 0.5) * 90;
          s.bursts.push({ x: fx, y: fy - 14, size: 74 + dom.beatIdx * 10, age: 0, life: 0.24, key: 'gentlePalm' });
          playSfxThrottled(s, 'hit', 0.12);
        }
        if (G.FX?.dmgText) G.FX.dmgText(dom.x, dom.y - 46 - dom.beatIdx * 5, label, isLast ? '#fde047' : '#bae6fd');
      }
      if (dom.age >= dom.life) s.domain = null;
    }

    // Update Projectiles (Gentle Fist bolts, Air Palms, Vacuum Walls)
    for (let i = s.shots.length - 1; i >= 0; i--) {
      const sh = s.shots[i];
      sh.age += dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      for (const e of enemiesIn(sh.x, sh.y, sh.radius)) {
        if (sh.hitSet.has(e)) continue;
        sh.hitSet.add(e);
        deal(s, e, sh.dmg, 'fighting', sh.knock, sh.x, sh.y, sh.m.id, '#7dd3fc');
        addTenketsu(s, e, sh.tenketsuAdd, sh.m.id);
        spawnSpark(s, e.x, e.y, '#bae6fd', 4);
        if (sh.hitSet.size >= sh.pierce) { sh.age = sh.maxAge; break; }
      }
      if (sh.age >= sh.maxAge || G.World?.projectileBlock?.(sh.x, sh.y, 4)) s.shots.splice(i, 1);
    }

    // Update Byakugan Vertical Tenketsu Needles
    for (let i = s.needles.length - 1; i >= 0; i--) {
      const nd = s.needles[i];
      nd.age += dt;
      if (targetable(nd.target)) { nd.x = nd.target.x; nd.y = nd.target.y; }
      if (!nd.hit && nd.age >= 0.10) {
        nd.hit = true;
        if (targetable(nd.target)) {
          deal(s, nd.target, nd.dmg, 'psychic', 45, nd.x, nd.y, nd.m.id, '#e0f2fe');
          addTenketsu(s, nd.target, 2, nd.m.id);
          spawnSpark(s, nd.x, nd.y, '#e0f2fe', 6);
        }
      }
      if (nd.age >= nd.life) s.needles.splice(i, 1);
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

  // --- Drawing (100% Authored Pixel Props + Crisp Subtle Accents) ---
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
    // Subtle permanent Byakugan 360-degree vision ring
    if (s.byakugan.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 12]);
      ctx.lineDashOffset = -s.clock * 28;
      ctx.beginPath();
      ctx.ellipse(s.owner.x, s.owner.y, 118, 84, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // Authored Bagua Tai Chi Floor Seal during 64 / 128 Palms!
    if (s.domain) {
      const dom = s.domain;
      const p = clamp(dom.age / dom.life, 0, 1);
      const fade = p < 0.12 ? p / 0.12 : (p > 0.80 ? (1 - p) / 0.20 : 1);
      G.NejiArt?.drawProp(ctx, 'baguaField', dom.x, dom.y, {
        size: dom.radius * 1.95,
        scaleY: 0.72,
        rotation: dom.age * 0.55,
        alpha: fade * 0.82,
        smooth: true,
      });
    }
  }

  function drawAir(ctx, s) {
    // 1. Tenketsu Marks on marked enemies (Authored reticle!)
    for (const [e, mk] of s.marks.entries()) {
      if (!targetable(e)) continue;
      G.NejiArt?.drawProp(ctx, 'tenketsuMark', e.x, e.y - 16, {
        size: 28 + mk.stacks * 6,
        rotation: s.clock * 3.5,
        alpha: 0.78,
        smooth: true,
      });
    }

    // 2. Active Kaiten Rotation Dome around Neji!
    if (s.rotation) {
      const rot = s.rotation;
      const p = clamp(rot.age / rot.ttl, 0, 1);
      const fade = p > 0.82 ? (1 - p) / 0.18 : 1;
      G.NejiArt?.drawProp(ctx, 'kaitenDome', s.owner.x, s.owner.y - 24, {
        size: rot.radius * 1.9,
        rotation: rot.age * 13,
        alpha: 0.88 * fade,
        smooth: true,
      });
    }

    // 3. Flying Gentle Fist Palms, Air Palms & Vacuum Walls (with crisp wind trails!)
    for (const sh of s.shots) {
      const len = sh.kind === 'gentle' ? 30 : sh.kind === 'airPalm' ? 46 : 52;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = sh.kind === 'vacuum' ? 8 : sh.kind === 'airPalm' ? 5.5 : 3.5;
      ctx.globalAlpha = 0.58;
      ctx.beginPath();
      ctx.moveTo(sh.x - Math.cos(sh.angle) * len, sh.y - Math.sin(sh.angle) * len);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();
      ctx.restore();

      const key = sh.kind === 'gentle' ? 'gentlePalm' : sh.kind === 'airPalm' ? 'airPalm' : 'vacuumWall';
      G.NejiArt?.drawProp(ctx, key, sh.x, sh.y, { size: sh.size, rotation: sh.angle, smooth: true });
    }

    // 4. Byakugan Vertical Tenketsu Needles
    for (const nd of s.needles) {
      const p = clamp(nd.age / nd.life, 0, 1);
      const drop = (1 - Math.min(1, p * 3.2)) * 85;
      G.NejiArt?.drawProp(ctx, 'tenketsuNeedle', nd.x, nd.y - 28 - drop, {
        size: 76,
        alpha: p > 0.65 ? (1 - p) / 0.35 : 0.95,
        smooth: true,
      });
    }

    // 5. Tenketsu Pop & 64-Palm Finisher Bursts
    for (const b of s.bursts) {
      const p = clamp(b.age / b.life, 0, 1);
      G.NejiArt?.drawProp(ctx, b.key, b.x, b.y, {
        size: b.size * (0.65 + p * 0.55),
        rotation: b.age * 4,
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
  }

  // Hook G.Combat lifecycle
  const C = G.Combat;
  const prevTick = C.tick, prevClear = C.clearFields;
  const prevDrawGround = C.drawGroundFields, prevDrawAir = C.drawAirFields;

  C.clearFields = function (...args) {
    clear();
    return prevClear.apply(this, args);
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
    G.JujutsuGrowth.registerQuantityConsumer('neji-gentle-fist', (player, move) => ({ 柔拳掌波數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-air-palm', (player, move) => ({ 八卦空掌數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-rotation', (player, move) => ({ 回天斬擊波次: profile(player, move).ticks }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-byakugan', (player, move) => ({ 白眼破穴目標: profile(player, move).targets }));
    G.JujutsuGrowth.registerQuantityConsumer('neji-vacuum-wall', (player, move) => ({ 空壁掌波數: profile(player, move).count }));
  }

  // Kaiten 75% DR + Lv.3 Byakugan lethal-save Extreme Rotation!
  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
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
    activeFor: owner => stateFor(owner)?.pose || null,
    statusFor: (owner, move) => {
      const s = stateFor(owner);
      if (!s) return null;
      if (move?.digiMode === 'neji-rotation' && s.rotation) {
        return { label: '回天防禦', fraction: 1 - s.rotation.age / s.rotation.ttl };
      }
      if (move?.digiMode === 'neji-64palms' && s.domain) {
        return { label: '八卦領域', fraction: 1 - s.domain.age / s.domain.life };
      }
      return { label: s.byakugan.active ? '白眼開' : '柔拳', fraction: 0 };
    },
  };
})();
