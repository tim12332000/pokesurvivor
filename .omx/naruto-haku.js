/* Haku (dex 30028) — Land of Waves "Ice Release & Hunter-nin" Combat System.
 *
 * 6-Skill Full-Auto Passive Kit (zero manual switching, all passive:true):
 *   Lv.1 naruto-haku             (haku-senbon)      : Rapid Senbon Barrage — high-speed throwing needles (NinjaToolBounce eligible), applies Frost stack.
 *   Lv.2 naruto-haku-suisho      (haku-suisho)      : One-Handed Thousand Flying Water Needles — brief seal windup forming floating arc of water needles, then piercing volley (NinjaToolBounce eligible) dealing +25% bonus vs Frosted targets.
 *   Lv.3 naruto-haku-ice-wall    (haku-ice-wall)    : Ice Mirror Prism Shield — orbiting crystal shields intercept hostile bullets & reflect a homing shard, and chill/knockback close attackers on contact.
 *   Lv.4 naruto-haku-mist        (haku-mist)        : Hidden Mist Silent Frost Domain — translucent mist slows enemies, stacks Frost every 1.0s, and grants Haku speed & crit bonus cleanly removed on exit/clear.
 *   Lv.5 naruto-haku-ice-spikes  (haku-ice-spikes)  : Thousand Ice Spikes — erupts crystal pillars beneath densest hordes, truly freezing normal mobs (stopped=true, immune bosses slowed), then shatters for secondary burst.
 *   Lv.6 naruto-haku-mirrors     (haku-mirrors)     : Demonic Mirroring Ice Crystals — iconic ring of towering ice mirrors around densest horde; masked mirror-image Haku dashes diagonally between mirrors firing cross-senbon volleys, finishing in a colossal all-mirror shatter & XP pull!
 */
(() => {
  'use strict';
  if (!window.G || !G.Combat || G.NarutoHaku) return;

  const DEX = 30028;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'haku-senbon',
    'haku-suisho',
    'haku-ice-wall',
    'haku-mist',
    'haku-ice-spikes',
    'haku-mirrors',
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

  function pointToSegDist(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const len2 = abx * abx + aby * aby;
    if (len2 <= 1e-6) return Math.hypot(px - ax, py - ay);
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / len2, 0, 1);
    const cx = ax + abx * t, cy = ay + aby * t;
    return Math.hypot(px - cx, py - cy);
  }

  function stateLegal(s) {
    const gs = G.Game?.state;
    return !!s && states.get(s.owner) === s && valid(s.owner) &&
      s.world === G.World && s.epoch === epoch() && gs !== 'over' && gs !== 'ui';
  }

  function removeMistBuffs(s) {
    if (!s) return;
    if (s.mistSpdApplied && s.owner && Number.isFinite(s.owner.spdMul)) {
      s.owner.spdMul = Math.max(0.2, s.owner.spdMul - s.mistSpdApplied);
      s.mistSpdApplied = 0;
    }
    if (s.mistCritApplied && s.owner && Number.isFinite(s.owner.critChance)) {
      s.owner.critChance = Math.max(0, s.owner.critChance - s.mistCritApplied);
      s.mistCritApplied = 0;
    }
  }

  function clear(owner) {
    if (owner) {
      const s = states.get(owner);
      if (s) {
        removeMistBuffs(s);
        s.frozenEnemies.clear();
        states.delete(owner);
      }
      return;
    }
    for (const s of states.values()) {
      removeMistBuffs(s);
      s.frozenEnemies.clear();
    }
    states.clear();
  }

  function stateFor(owner) {
    if (!valid(owner)) return null;
    let s = states.get(owner);
    if (s && (s.world !== G.World || s.epoch !== epoch())) {
      removeMistBuffs(s);
      s.frozenEnemies.clear();
      states.delete(owner);
      s = null;
    }
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, moving: false,
        cooldowns: { senbon: 0.25, suisho: 2.2, mist: 5.0, spikes: 3.6, mirrors: 7.5 },
        pose: null,
        shots: [],          // Senbon, water needles, and reflected mirror shards
        pendingSuisho: [],  // Floating water needles charging during one-handed seal
        iceShields: [],     // Orbiting hexagonal ice crystal prism shields
        mist: null,         // Active Hidden Mist domain
        spikes: [],         // Erupting ice spike pillars
        mirrorDomain: null, // Active Demonic Mirroring Ice Crystals ring
        dashTrails: [],     // High-speed masked dash streak afterimages inside mirror ring
        bounceFlashes: [],  // Bright diamond flashes at NinjaToolBounce ricochet vertices
        bounceTrails: [],   // Lingering zigzag polyline trails after bouncing projectiles expire
        bursts: [],         // Ice crystal shatter bursts
        particles: [],      // Subtle cyan snow / shard flakes
        frost: new Map(),   // enemy -> { stacks: 1..3, until: number }
        frozenEnemies: new Map(), // enemy -> until (only non-boss/non-elite mobs)
        mistSpdApplied: 0,
        mistCritApplied: 0,
        lastPruneAt: 0,
        lastSfxAt: new Map(),
      };
      states.set(owner, s);
    }
    return s;
  }

  function playSfxThrottled(s, name, minGap = 0.16) {
    const last = s.lastSfxAt.get(name) ?? -99;
    if (s.clock - last < minGap) return;
    s.lastSfxAt.set(name, s.clock);
    if (G.SFX?.[name]) G.SFX[name]();
    else if (G.Audio?.sfx && (name === 'hit' || name === 'shot' || name === 'boom')) G.Audio.sfx(name);
  }

  function profile(a, m) {
    const L = rank(m);
    const Q = Math.max(0, Math.min(20, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const atk = a?.atk ?? 1;
    const cdMul = a?.cdMul ?? 1;
    const mode = typeof m === 'string' ? m : (m?.digiMode || 'haku-senbon');

    if (mode === 'haku-senbon') {
      const count = Math.min(14, [3, 4, 5, 6, 7][L - 1] + Q);
      return {
        kind: 'senbon', L, Q, count,
        cd: Math.max(0.55, [1.35, 1.25, 1.15, 1.05, 0.96][L - 1] * cdMul),
        dmg: [20, 26, 33, 42, 52][L - 1] * atk,
        speed: 560,
        range: 410,
      };
    }
    if (mode === 'haku-suisho') {
      const count = Math.min(28, [6, 8, 10, 12, 15][L - 1] + Q * 2);
      return {
        kind: 'suisho', L, Q, count,
        pierce: 2,
        windup: 0.32,
        cd: Math.max(3.2, [7.8, 7.2, 6.6, 6.0, 5.4][L - 1] * cdMul),
        dmg: [52, 68, 88, 112, 142][L - 1] * atk,
        speed: 620,
        range: 440,
      };
    }
    if (mode === 'haku-ice-wall') {
      const count = Math.min(8, [2, 2, 3, 3, 4][L - 1] + Q);
      return {
        kind: 'iceWall', L, Q, count,
        cd: 0,
        orbitR: 52,
        recharge: Math.max(3.4, [7.5, 6.8, 6.2, 5.6, 5.0][L - 1] * cdMul),
        reflectDmg: [78, 102, 132, 170, 215][L - 1] * atk,
        contactDmg: [30, 40, 52, 68, 86][L - 1] * atk,
        range: 420,
      };
    }
    if (mode === 'haku-mist') {
      return {
        kind: 'mist', L, Q,
        cd: Math.max(7.2, [15.5, 14.2, 13.0, 11.8, 10.6][L - 1] * cdMul),
        dur: 4.2,
        radius: [185, 205, 225, 245, 265][L - 1],
        slowMob: [0.35, 0.40, 0.45, 0.50, 0.55][L - 1],
        slowBoss: [0.12, 0.14, 0.16, 0.18, 0.20][L - 1],
        spdBonus: [0.16, 0.19, 0.22, 0.25, 0.28][L - 1],
        critBonus: [0.18, 0.23, 0.28, 0.33, 0.38][L - 1],
        range: 340,
      };
    }
    if (mode === 'haku-ice-spikes') {
      const count = Math.min(11, [3, 4, 5, 6, 7][L - 1] + Q);
      return {
        kind: 'spikes', L, Q, count,
        cd: Math.max(5.5, [13.0, 11.8, 10.8, 9.8, 8.8][L - 1] * cdMul),
        radius: 68,
        dmg: [120, 156, 200, 255, 320][L - 1] * atk,
        shatterMul: 0.65,
        freezeDur: [0.8, 0.9, 1.0, 1.1, 1.2][L - 1],
        range: 360,
      };
    }
    // Lv.6 Signature Ultimate: Demonic Mirroring Ice Crystals (魔鏡冰晶)
    const mirrorCount = Math.min(24, [8, 10, 12, 14, 16][L - 1] + Q * 2);
    const dashes = [6, 7, 8, 10, 12][L - 1];
    return {
      kind: 'mirrors', L, Q, mirrorCount, dashes,
      cd: Math.max(14.0, [26.0, 24.4, 22.8, 21.2, 19.6][L - 1] * cdMul),
      radius: [215, 235, 255, 278, 302][L - 1],
      barrageDmg: [120, 158, 206, 268, 345][L - 1] * atk,
      finisherDmg: [1600, 2100, 2750, 3550, 4550][L - 1] * atk,
      bossMul: 0.36,
      range: 420,
    };
  }

  function enemiesIn(x, y, r) {
    return [...new Set(G.EnemyMgr.queryCircle(x, y, r))]
      .filter(e => targetable(e) && dist(x, y, e.x, e.y) <= r + (e.r || 12));
  }

  function densestCluster(owner, range, clusterR = 150) {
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
    const cap = isSelfClone(s.owner) ? 16 : ((G.Settings?.fx ?? 1) <= 0 ? 45 : 115);
    if (s.particles.length >= cap) s.particles.shift();
    s.particles.push(p);
  }

  function spawnIceFlakes(s, x, y, n = 5, burst = false) {
    const low = (G.Settings?.fx ?? 1) <= 0;
    const count = low ? Math.max(1, Math.floor(n * 0.4)) : n;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, spd = (burst ? 65 : 28) + Math.random() * (burst ? 115 : 55);
      pushParticle(s, {
        x: x + (Math.random() - 0.5) * 14,
        y: y - 10 + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (burst ? 15 : 6),
        size: 2.5 + Math.random() * 2.5,
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 8,
        age: 0, life: 0.34 + Math.random() * 0.25,
        color: i % 2 === 0 ? '#e0f2fe' : '#67e8f9',
      });
    }
  }

  function pushBurst(s, x, y, size, life = 0.34, key = 'iceBurst') {
    const cap = isSelfClone(s.owner) ? 6 : 24;
    if (s.bursts.length >= cap) s.bursts.shift();
    s.bursts.push({ x, y, size, age: 0, life, key });
  }

  function setPose(s, kind, aim, dur) {
    if (!s) return;
    if (s.pose && s.pose.kind === 'mirrors' && kind !== 'mirrors' && kind !== 'maskDash') return;
    s.pose = { kind, aim, age: 0, dur };
  }

  function deal(s, enemy, rawDmg, elem = 'ice', knock = 45, ox = s.owner.x, oy = s.owner.y, moveId = 'naruto-haku', textColor = '#bae6fd') {
    if (!stateLegal(s) || !targetable(enemy)) return 0;
    const owner = s.owner;
    const boss = isBossEnemy(enemy);
    const strong = isStrongEnemy(enemy);
    // Tuned against Konan/Deidara baseline: crisp clear waves + First Boss TTK in 8s-18s range
    const KIT_POWER = 0.62;
    const bossScale = boss
      ? (moveId === 'naruto-haku-mirrors' ? 0.34 : 0.28)
      : (enemy.elite ? 0.88 : 1);
    const typeK = G.Types?.mult ? G.Types.mult(elem, enemy.types || ['normal']) : 1;
    const weatherK = G.Weather?.mult ? G.Weather.mult(elem) : 1;
    const critChance = clamp(owner.critChance || 0, 0, 0.95);
    const isCrit = critChance > 0 && Math.random() < critChance;
    const dmg = Math.max(1, rawDmg * KIT_POWER * bossScale * typeK * weatherK * (isCrit ? 1.5 : 1));
    const dx = ox != null ? enemy.x - ox : 0;
    const dy = oy != null ? enemy.y - oy : 0;
    const kb = strong ? Math.min(20, (knock || 0) * 0.25) : (knock || 0);
    const eff = isCrit ? 'crit' : G.Types?.label?.(typeK);
    const hpBefore = enemy.hp;
    if (typeof enemy.hurt === 'function') {
      enemy.hurt(dmg, textColor, dx, dy, kb, eff, owner, moveId);
    }
    const dealt = Math.max(0, hpBefore - Math.max(0, enemy.hp || 0));
    owner.onDealt?.(dmg);
    owner.dmgDealt = (owner.dmgDealt || 0) + dmg;
    G.DamageSplash?.hit?.(owner, enemy, dmg, textColor, moveId);
    if (isCrit && !isSelfClone(owner)) {
      spawnIceFlakes(s, enemy.x, enemy.y, 2, false);
    }
    return dealt;
  }

  function inMist(s, x, y) {
    if (!s.mist) return false;
    return dist(x, y, s.mist.x, s.mist.y) <= s.mist.radius;
  }

  // Shared Frost Stack & Vital-Point Shatter (strictly non-recursive!)
  function applyFrost(s, enemy, add = 1, sourceMoveId = 'naruto-haku', allowShatter = true) {
    if (!stateLegal(s) || !targetable(enemy) || add <= 0) return;
    const cur = s.frost.get(enemy) || { stacks: 0, until: 0 };
    cur.stacks = Math.min(3, cur.stacks + add);
    cur.until = s.clock + 4.0;
    s.frost.set(enemy, cur);
    if (cur.stacks < 3) {
      if (enemy.applySlow) {
        enemy.applySlow(isStrongEnemy(enemy) ? 0.05 * cur.stacks : 0.15 * cur.stacks, 2.2);
      }
      return;
    }
    if (!allowShatter) return;
    if (s.clock - (enemy._hakuLastShatterAt ?? -99) < 0.45) return;
    enemy._hakuLastShatterAt = s.clock;
    s.frost.delete(enemy);
    const sx = enemy.x, sy = enemy.y;
    const mistBoost = inMist(s, sx, sy) ? 1.35 : 1.0;
    const baseAtk = s.owner.atk || 1;
    const lvScale = 1 + Math.max(0, (s.owner.level || 1) - 1) * 0.04;
    const shatterBase = 58 * baseAtk * lvScale * mistBoost;
    pushBurst(s, sx, sy - 6, 78, 0.30, 'iceBurst');
    spawnIceFlakes(s, sx, sy, 8, true);
    playSfxThrottled(s, 'hit', 0.12);
    const targets = enemiesIn(sx, sy, 68);
    for (const te of targets) {
      if (!stateLegal(s)) break;
      if (!clearPath(sx, sy, te.x, te.y, 1, te)) continue;
      const dmg = shatterBase;
      deal(s, te, dmg, 'ice', 70, sx, sy, sourceMoveId, '#67e8f9');
      if (te.applySlow && targetable(te)) {
        te.applySlow(isStrongEnemy(te) ? 0.15 : 0.45, 1.0);
      }
      // Strictly NO applyFrost call inside shatter -> zero recursion guaranteed!
    }
  }

  function hasFrost(s, enemy) {
    const f = s.frost.get(enemy);
    return !!(f && f.until > s.clock && f.stacks > 0);
  }

  // ---------------- Cast Actions ----------------

  function castSenbon(s, move) {
    const p = profile(s.owner, move);
    const target = densestCluster(s.owner, p.range, 110) || enemiesIn(s.owner.x, s.owner.y, p.range)[0];
    if (!target) return false;
    const baseAim = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    const nearby = enemiesIn(s.owner.x, s.owner.y, p.range)
      .filter(e => clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e))
      .sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    const spread = Math.min(0.42, 0.08 + p.count * 0.032);
    for (let i = 0; i < p.count; i++) {
      let ang = baseAim;
      if (i < nearby.length && i < 4) {
        ang = Math.atan2(nearby[i].y - s.owner.y, nearby[i].x - s.owner.x);
      } else if (p.count > 1) {
        const frac = i / (p.count - 1) - 0.5;
        ang = baseAim + frac * spread;
      }
      const bounce = G.NinjaToolBounce?.create?.(s.owner, 'naruto-haku') || null;
      const sx = s.owner.x + Math.cos(ang) * 14;
      const sy = s.owner.y - 14 + Math.sin(ang) * 10;
      s.shots.push({
        kind: 'senbon',
        moveId: move.id,
        mode: move.digiMode,
        x: sx,
        y: sy,
        vx: Math.cos(ang) * p.speed,
        vy: Math.sin(ang) * p.speed,
        dmg: p.dmg,
        pierce: 0,
        hit: new Set(),
        t: 0,
        life: (p.range + 60) / p.speed,
        r: 9,
        toolBounce: bounce,
        ninjaToolTarget: null,
        fumaReturn: false,
        bounced: 0,
        trail: [{ x: sx, y: sy }],
      });
    }
    setPose(s, 'senbon', baseAim, 0.24);
    playSfxThrottled(s, 'shot', 0.14);
    return true;
  }

  function castSuisho(s, move) {
    const p = profile(s.owner, move);
    const target = densestCluster(s.owner, p.range, 130);
    if (!target) return false;
    const baseAim = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    setPose(s, 'suisho', baseAim, p.windup + 0.18);
    spawnIceFlakes(s, s.owner.x, s.owner.y - 16, 7, false);
    const arcSpan = Math.min(Math.PI * 0.9, 0.95 + p.count * 0.05);
    for (let i = 0; i < p.count; i++) {
      const frac = p.count > 1 ? i / (p.count - 1) - 0.5 : 0;
      const offsetAng = baseAim + frac * arcSpan;
      const launchDelay = p.windup + i * 0.024;
      s.pendingSuisho.push({
        moveId: move.id,
        mode: move.digiMode,
        aim: baseAim,
        offsetAng,
        distR: 34 + (i % 2) * 12,
        dmg: p.dmg,
        pierce: p.pierce,
        speed: p.speed,
        range: p.range,
        age: 0,
        launchAt: launchDelay,
      });
    }
    playSfxThrottled(s, 'shot', 0.22);
    return true;
  }

  function castMist(s, move) {
    const p = profile(s.owner, move);
    const cx = s.owner.x, cy = s.owner.y;
    s.mist = {
      moveId: move.id,
      x: cx, y: cy,
      radius: p.radius,
      age: 0,
      life: p.dur,
      tickAt: 0.2,
      slowMob: p.slowMob,
      slowBoss: p.slowBoss,
      spdBonus: p.spdBonus,
      critBonus: p.critBonus,
    };
    setPose(s, 'mist', 0, 0.36);
    spawnIceFlakes(s, cx, cy, 14, true);
    playSfxThrottled(s, 'hit', 0.22);
    return true;
  }

  function castIceSpikes(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner, p.range, 160);
    if (!cluster) return false;
    const candidates = enemiesIn(cluster.x, cluster.y, 190)
      .filter(e => !G.World?.isWall?.(e.x, e.y));
    const chosen = [];
    for (let i = 0; i < p.count; i++) {
      let sx, sy;
      if (i < candidates.length && i < 4) {
        sx = candidates[i].x;
        sy = candidates[i].y;
      } else {
        const ang = (i / Math.max(1, p.count)) * TAU + Math.random() * 0.4;
        const r = i === 0 ? 0 : 48 + Math.random() * 78;
        sx = cluster.x + Math.cos(ang) * r;
        sy = cluster.y + Math.sin(ang) * r;
      }
      if (G.World?.isWall?.(sx, sy)) continue;
      chosen.push({ x: sx, y: sy });
    }
    if (!chosen.length) return false;
    for (let i = 0; i < chosen.length; i++) {
      const pt = chosen[i];
      s.spikes.push({
        moveId: move.id,
        mode: move.digiMode,
        x: pt.x, y: pt.y,
        r: p.radius,
        dmg: p.dmg,
        shatterMul: p.shatterMul,
        freezeDur: p.freezeDur,
        age: 0,
        delay: i * 0.045,
        erupted: false,
        shatterAt: 1.15,
        shattered: false,
        life: 1.48,
      });
    }
    setPose(s, 'spikes', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.34);
    return true;
  }

  function castMirrors(s, move) {
    const p = profile(s.owner, move);
    const center = densestCluster(s.owner, p.range, 190) || s.owner;
    const cx = center.x, cy = center.y;
    const mirrors = [];
    for (let i = 0; i < p.mirrorCount; i++) {
      const ang = (i / p.mirrorCount) * TAU - Math.PI * 0.5;
      mirrors.push({
        ang,
        x: cx + Math.cos(ang) * p.radius,
        y: cy + Math.sin(ang) * p.radius * 0.84,
        flash: 0,
        shattered: false,
      });
    }
    const riseEnd = 0.40;
    const dashSpan = 2.15;
    const shatterAt = riseEnd + dashSpan;
    const life = shatterAt + 0.70;
    s.mirrorDomain = {
      moveId: move.id,
      mode: move.digiMode,
      x: cx, y: cy,
      radius: p.radius,
      mirrors,
      dashes: p.dashes,
      dashIdx: 0,
      nextDashAt: riseEnd,
      dashStep: dashSpan / Math.max(1, p.dashes),
      lastMirrorIdx: 0,
      barrageDmg: p.barrageDmg,
      finisherDmg: p.finisherDmg,
      bossMul: p.bossMul,
      riseEnd,
      shatterAt,
      shattered: false,
      age: 0,
      life,
    };
    setPose(s, 'mirrors', 0, 0.45);
    pushBurst(s, cx, cy, 130, 0.42, 'frostMark');
    spawnIceFlakes(s, cx, cy, 16, true);
    playSfxThrottled(s, 'boom', 0.2);
    return true;
  }

  // ---------------- Ice Shield Sync & Bullet Intercept ----------------

  function syncIceShields(s, dt) {
    const m = moveByMode(s.owner, 'haku-ice-wall');
    if (!m) {
      s.iceShields.length = 0;
      return;
    }
    const p = profile(s.owner, m);
    while (s.iceShields.length < p.count) {
      s.iceShields.push({ angle: 0, x: s.owner.x, y: s.owner.y, ready: true, recharge: 0, maxRecharge: p.recharge });
    }
    if (s.iceShields.length > p.count) s.iceShields.length = p.count;
    const spin = s.clock * 1.9;
    for (let i = 0; i < s.iceShields.length; i++) {
      const sh = s.iceShields[i];
      if (!sh.ready) {
        sh.recharge -= dt;
        if (sh.recharge <= 0) {
          sh.ready = true;
          sh.recharge = 0;
          spawnIceFlakes(s, sh.x, sh.y, 4, false);
        }
      }
      const a = spin + (i / Math.max(1, s.iceShields.length)) * TAU;
      sh.angle = a;
      sh.x = s.owner.x + Math.cos(a) * p.orbitR;
      sh.y = s.owner.y - 12 + Math.sin(a) * (p.orbitR * 0.78);
    }
    // Contact chill & knockback on close mobs (never invincible!)
    if (!isSelfClone(s.owner) && stateLegal(s)) {
      for (const sh of s.iceShields) {
        if (!sh.ready || !stateLegal(s) || !moveByMode(s.owner, 'haku-ice-wall')) break;
        const hit = enemiesIn(sh.x, sh.y, 22)[0];
        if (!hit) continue;
        sh.ready = false;
        sh.recharge = p.recharge;
        sh.maxRecharge = p.recharge;
        spawnIceFlakes(s, hit.x, hit.y, 6, true);
        deal(s, hit, p.contactDmg, 'ice', 180, s.owner.x, s.owner.y, m.id, '#bae6fd');
        if (targetable(hit)) applyFrost(s, hit, 1, m.id);
        playSfxThrottled(s, 'hit', 0.16);
      }
    }
  }

  function preResolveIntercept(owner) {
    if (!valid(owner) || G.Game?.state !== 'playing' || owner.frozen) return;
    const s = stateFor(owner);
    const m = moveByMode(owner, 'haku-ice-wall');
    if (!s || !m || !s.iceShields.length) return;
    const projAll = G.Projectiles?.all?.();
    if (!projAll) return;
    const p = profile(owner, m);
    for (const b of [...projAll]) {
      if (!b || b.friendly !== false || b.unblockable || b.guardUnblockable || b.uninterceptable ||
          b.hazard || b.laser || b.beam || b.ground || b.orb) continue;
      const hitR = 24 + Math.max(0, b.r || 6);
      for (const sh of s.iceShields) {
        if (!sh.ready) continue;
        if (dist(sh.x, sh.y, b.x, b.y) <= hitR) {
          G.Projectiles.remove(b);
          sh.ready = false;
          sh.recharge = p.recharge;
          sh.maxRecharge = p.recharge;
          spawnIceFlakes(s, b.x, b.y, 7, true);
          playSfxThrottled(s, 'hit', 0.14);
          // Fire reflected homing shard at nearest enemy
          const target = enemiesIn(sh.x, sh.y, p.range)
            .filter(e => clearPath(sh.x, sh.y, e.x, e.y, 1, e))
            .sort((a, c) => dist(sh.x, sh.y, a.x, a.y) - dist(sh.x, sh.y, c.x, c.y))[0];
          const ang = target ? Math.atan2(target.y - sh.y, target.x - sh.x) : Math.atan2(-b.vy || 0, -b.vx || 1);
          s.shots.push({
            kind: 'shard',
            moveId: m.id,
            mode: m.digiMode,
            x: sh.x, y: sh.y,
            vx: Math.cos(ang) * 620,
            vy: Math.sin(ang) * 620,
            dmg: p.reflectDmg,
            pierce: 0,
            hit: new Set(),
            homingTarget: target || null,
            t: 0, life: 0.9, r: 11,
            toolBounce: null,
          });
          if (G.FX?.dmgText && !isSelfClone(owner)) {
            G.FX.dmgText(b.x, b.y - 14, '玄冰反射！', '#7dd3fc');
          }
          break;
        }
      }
    }
  }

  // ---------------- Update Loop ----------------

  function syncMistBuffs(s) {
    removeMistBuffs(s);
    if (!s.mist || !stateLegal(s)) return;
    if (dist(s.owner.x, s.owner.y, s.mist.x, s.mist.y) <= s.mist.radius + 24) {
      if (Number.isFinite(s.owner.spdMul)) {
        s.owner.spdMul += s.mist.spdBonus;
        s.mistSpdApplied = s.mist.spdBonus;
      }
      if (Number.isFinite(s.owner.critChance)) {
        s.owner.critChance += s.mist.critBonus;
        s.mistCritApplied = s.mist.critBonus;
      }
    }
  }

  function tickMirrors(s, dt) {
    const md = s.mirrorDomain;
    if (!md) return;
    md.age += dt;
    for (const mr of md.mirrors) if (mr.flash > 0) mr.flash = Math.max(0, mr.flash - dt * 2.8);

    // Slow enemies trapped inside the mirror circle
    for (const e of enemiesIn(md.x, md.y, md.radius + 10)) {
      if (e.applySlow) e.applySlow(isStrongEnemy(e) ? 0.20 : 0.60, 0.25);
    }

    // Phase 2: High-speed masked mirror-to-mirror diagonal dashes + cross-senbon volleys
    while (md.dashIdx < md.dashes && md.age >= md.nextDashAt && stateLegal(s) && moveByMode(s.owner, 'haku-mirrors')) {
      const mCount = md.mirrors.length;
      const fromIdx = md.lastMirrorIdx % mCount;
      // Pick roughly opposite mirror for dramatic criss-cross pattern
      const step = Math.max(2, Math.floor(mCount / 2) + ((md.dashIdx % 2 === 0) ? 1 : -1));
      const toIdx = (fromIdx + step) % mCount;
      const a = md.mirrors[fromIdx];
      const b = md.mirrors[toIdx];
      a.flash = 1.0;
      b.flash = 1.0;
      md.lastMirrorIdx = toIdx;
      md.dashIdx += 1;
      md.nextDashAt += md.dashStep;

      const dashAng = Math.atan2(b.y - a.y, b.x - a.x);
      setPose(s, 'maskDash', dashAng, Math.max(0.18, md.dashStep * 0.9));
      s.dashTrails.push({
        ax: a.x, ay: a.y, bx: b.x, by: b.y,
        midX: (a.x + b.x) * 0.5, midY: (a.y + b.y) * 0.5,
        ang: dashAng,
        flip: Math.cos(dashAng) < -0.1,
        age: 0, life: 0.36,
      });
      playSfxThrottled(s, 'shot', 0.14);

      // True line-segment slash damage with independent hit set and callback-cancel check
      const segHits = enemiesIn(md.x, md.y, md.radius + 32)
        .filter(e => pointToSegDist(e.x, e.y, a.x, a.y, b.x, b.y) <= 36 + (e.r || 12));
      const seen = new Set();
      for (const te of segHits) {
        if (!stateLegal(s) || !moveByMode(s.owner, 'haku-mirrors')) break;
        if (seen.has(te)) continue;
        seen.add(te);
        const dmg = md.barrageDmg;
        deal(s, te, dmg, 'ice', 40, a.x, a.y, md.moveId, '#e0f2fe');
        if (stateLegal(s) && targetable(te)) applyFrost(s, te, 1, md.moveId);
      }

      // Launch cross-senbon shots from both mirror endpoints toward the center/target
      if (stateLegal(s) && moveByMode(s.owner, 'haku-mirrors')) {
        for (const srcM of [a, b]) {
          const toCenter = Math.atan2(md.y - srcM.y, md.x - srcM.x);
          const spread = [-0.22, 0.22];
          for (const sp of spread) {
            const ang = toCenter + sp;
            s.shots.push({
              kind: 'senbon',
              moveId: md.moveId,
              mode: md.mode,
              x: srcM.x, y: srcM.y - 12,
              vx: Math.cos(ang) * 520,
              vy: Math.sin(ang) * 520,
              dmg: md.barrageDmg * 0.42,
              pierce: 1,
              hit: new Set(),
              t: 0, life: (md.radius * 2.05) / 520, r: 9,
              toolBounce: null,
            });
          }
        }
      }
      spawnIceFlakes(s, b.x, b.y, 4, true);
    }

    // Phase 3: Colossal All-Mirror Shatter Finisher + XP Magnet Pull!
    if (!md.shattered && md.age >= md.shatterAt && stateLegal(s) && moveByMode(s.owner, 'haku-mirrors')) {
      md.shattered = true;
      for (const mr of md.mirrors) {
        mr.shattered = true;
        spawnIceFlakes(s, mr.x, mr.y, 5, true);
      }
      pushBurst(s, md.x, md.y, md.radius * 1.45, 0.52, 'iceBurst');
      playSfxThrottled(s, 'boom', 0.1);
      if (G.Camera?.kick && !isSelfClone(s.owner)) G.Camera.kick(0.32);

      const blastR = md.radius * 1.18;
      const targets = enemiesIn(md.x, md.y, blastR);
      for (const te of targets) {
        if (!stateLegal(s) || !moveByMode(s.owner, 'haku-mirrors')) break;
        const dmg = md.finisherDmg;
        deal(s, te, dmg, 'ice', 220, md.x, md.y, md.moveId, '#e0f2fe');
        if (stateLegal(s) && targetable(te) && hasFrost(s, te)) {
          // Force shatter existing Frost stack on surviving targets
          applyFrost(s, te, 3, md.moveId, true);
        }
      }
      // Pull nearby XP pickups smoothly toward player after climax shatter
      if (!isSelfClone(s.owner) && G.Pickups?.all) {
        for (const pk of G.Pickups.all()) {
          if (pk && (pk.kind === 'xp' || pk.xp > 0) && dist(pk.x, pk.y, md.x, md.y) <= blastR * 1.15) {
            pk.magnet = true;
          }
        }
      }
    }

    if (md.age >= md.life) {
      s.mirrorDomain = null;
    }
  }

  function tickActor(owner, dt) {
    if (!valid(owner) || dt <= 0 || G.Game?.state !== 'playing') return;
    const s = stateFor(owner);
    if (!s) return;

    s.clock += dt;
    s.moving = dist(s.prevX, s.prevY, owner.x, owner.y) > 0.35;
    s.prevX = owner.x;
    s.prevY = owner.y;

    if (s.pose) {
      s.pose.age += dt;
      if (s.pose.age >= s.pose.dur) s.pose = null;
    }

    // Periodically prune expired frost & freeze maps
    if (s.clock - s.lastPruneAt >= 0.25) {
      s.lastPruneAt = s.clock;
      for (const [e, f] of s.frost) {
        if (!targetable(e) || f.until <= s.clock) s.frost.delete(e);
      }
      for (const [e, until] of s.frozenEnemies) {
        if (!targetable(e) || until <= s.clock) s.frozenEnemies.delete(e);
      }
    }

    // Tick orbiting Ice Mirror Shields
    syncIceShields(s, dt);

    // Tick auto-cast cooldowns
    const autoCastTable = [
      ['haku-senbon', 'senbon', castSenbon],
      ['haku-suisho', 'suisho', castSuisho],
      ['haku-mist', 'mist', castMist],
      ['haku-ice-spikes', 'spikes', castIceSpikes],
      ['haku-mirrors', 'mirrors', castMirrors],
    ];
    for (const [mode, cdKey, fn] of autoCastTable) {
      if (!stateLegal(s)) return;
      const move = moveByMode(owner, mode);
      if (!move) continue;
      s.cooldowns[cdKey] -= dt;
      if (s.cooldowns[cdKey] <= 0) {
        const ok = fn(s, move);
        s.cooldowns[cdKey] = ok ? profile(owner, move).cd : 0.25;
        if (ok) move.castAt = performance.now();
      }
    }

    // Tick pending One-Handed Water Needles (floating arc -> high-speed volley)
    for (let i = s.pendingSuisho.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) break;
      const pn = s.pendingSuisho[i];
      pn.age += dt;
      if (pn.age >= pn.launchAt) {
        s.pendingSuisho.splice(i, 1);
        const target = densestCluster(owner, pn.range, 130);
        const ang = target ? Math.atan2(target.y - owner.y, target.x - owner.x) : pn.aim;
        const sx = owner.x + Math.cos(pn.offsetAng) * pn.distR;
        const sy = owner.y - 16 + Math.sin(pn.offsetAng) * (pn.distR * 0.72);
        const bounce = G.NinjaToolBounce?.create?.(owner, 'naruto-haku-suisho') || null;
        s.shots.push({
          kind: 'waterNeedle',
          moveId: pn.moveId,
          mode: pn.mode,
          x: sx, y: sy,
          vx: Math.cos(ang) * pn.speed,
          vy: Math.sin(ang) * pn.speed,
          dmg: pn.dmg,
          pierce: pn.pierce,
          hit: new Set(),
          t: 0, life: (pn.range + 80) / pn.speed, r: 12,
          toolBounce: bounce,
          ninjaToolTarget: null,
          fumaReturn: false,
          bounced: 0,
          trail: [{ x: sx, y: sy }],
        });
      }
    }

    // Tick Projectiles (Senbon, Water Needles, Reflected Ice Shards) with NinjaToolBounce support
    const saveBounceTrail = sh => {
      if (sh.bounced > 0 && sh.trail && sh.trail.length >= 2) {
        const cap = isSelfClone(s.owner) ? 4 : 18;
        if (s.bounceTrails.length >= cap) s.bounceTrails.shift();
        const pts = sh.trail.map(pt => ({ x: pt.x, y: pt.y }));
        pts.push({ x: sh.x, y: sh.y });
        s.bounceTrails.push({ pts, age: 0, life: 0.28 });
      }
    };
    for (let i = s.shots.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) break;
      const sh = s.shots[i];
      sh.t += dt;
      if (sh.t >= sh.life) {
        saveBounceTrail(sh);
        s.shots.splice(i, 1);
        continue;
      }
      if (sh.toolBounce?.chaining && G.NinjaToolBounce?.aimProjectile) {
        sh.owner = owner;
        G.NinjaToolBounce.aimProjectile(sh);
      } else if (sh.kind === 'shard' && targetable(sh.homingTarget)) {
        const sp = Math.hypot(sh.vx, sh.vy) || 620;
        const ang = Math.atan2(sh.homingTarget.y - sh.y, sh.homingTarget.x - sh.x);
        sh.vx = Math.cos(ang) * sp;
        sh.vy = Math.sin(ang) * sp;
      }
      sh.px = sh.x; sh.py = sh.y;
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (sh.trail) {
        const last = sh.trail[sh.trail.length - 1];
        if (!last || Math.hypot(sh.x - last.x, sh.y - last.y) > 8) {
          sh.trail.push({ x: sh.x, y: sh.y });
          if (sh.trail.length > 12) sh.trail.shift();
        }
      }
      if (G.World?.isWall?.(sh.x, sh.y)) {
        spawnIceFlakes(s, sh.x, sh.y, 2, false);
        saveBounceTrail(sh);
        s.shots.splice(i, 1);
        continue;
      }
      const hits = enemiesIn(sh.x, sh.y, sh.r).filter(e => !sh.hit.has(e));
      if (!hits.length) continue;
      let removed = false;
      for (const e of hits) {
        if (!stateLegal(s)) { removed = true; break; }
        sh.hit.add(e);
        let dmg = sh.dmg;
        if (sh.kind === 'waterNeedle' && hasFrost(s, e)) dmg *= 1.25;
        if (sh.bossMul && isBossEnemy(e)) dmg *= sh.bossMul;
        deal(s, e, dmg, 'ice', sh.kind === 'waterNeedle' ? 45 : 22, sh.px, sh.py, sh.moveId, sh.kind === 'shard' ? '#7dd3fc' : '#e0f2fe');
        if (stateLegal(s) && targetable(e)) applyFrost(s, e, 1, sh.moveId);
        if (!stateLegal(s)) { removed = true; break; }
        // Prioritize NinjaToolBounce ricochet BEFORE consuming pierce (matches Tenten!)
        if (sh.toolBounce && sh.toolBounce.remaining > 0 && G.NinjaToolBounce?.redirectProjectile) {
          sh.owner = owner;
          if (G.NinjaToolBounce.redirectProjectile(sh, e)) {
            sh.bounced = (sh.bounced || 0) + 1;
            if (sh.trail) {
              sh.trail.push({ x: e.x, y: e.y });
              if (sh.trail.length > 14) sh.trail.shift();
            } else {
              sh.trail = [{ x: sh.px, y: sh.py }, { x: e.x, y: e.y }];
            }
            const fCap = isSelfClone(owner) ? 4 : 24;
            if (s.bounceFlashes.length >= fCap) s.bounceFlashes.shift();
            s.bounceFlashes.push({ x: e.x, y: e.y, age: 0, life: 0.24 });
            playSfxThrottled(s, 'hit', 0.10);
            break;
          }
        }
        if (sh.pierce > 0) {
          sh.pierce -= 1;
        } else {
          removed = true;
          break;
        }
      }
      if (removed) {
        saveBounceTrail(sh);
        s.shots.splice(i, 1);
      }
    }

    // Tick Hidden Mist domain
    if (s.mist) {
      s.mist.age += dt;
      s.mist.tickAt -= dt;
      for (const e of enemiesIn(s.mist.x, s.mist.y, s.mist.radius)) {
        if (e.applySlow) e.applySlow(isStrongEnemy(e) ? s.mist.slowBoss : s.mist.slowMob, 0.25);
      }
      if (s.mist.tickAt <= 0) {
        s.mist.tickAt = 1.0;
        const targets = enemiesIn(s.mist.x, s.mist.y, s.mist.radius);
        for (const e of targets) {
          if (!stateLegal(s) || !s.mist) break;
          applyFrost(s, e, 1, s.mist.moveId);
        }
      }
      if (s.mist && s.mist.age >= s.mist.life) {
        s.mist = null;
      }
    }
    syncMistBuffs(s);

    // Tick Ice Spike pillars (erupt -> freeze mobs -> shatter burst)
    for (let i = s.spikes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) break;
      const sp = s.spikes[i];
      sp.age += dt;
      if (!sp.erupted && sp.age >= sp.delay) {
        sp.erupted = true;
        spawnIceFlakes(s, sp.x, sp.y, 7, true);
        playSfxThrottled(s, 'hit', 0.14);
        const targets = enemiesIn(sp.x, sp.y, sp.r);
        for (const e of targets) {
          if (!stateLegal(s) || !moveByMode(owner, 'haku-ice-spikes')) break;
          if (!clearPath(sp.x, sp.y, e.x, e.y, 1, e)) continue;
          deal(s, e, sp.dmg, 'ice', 120, sp.x, sp.y, sp.moveId, '#7dd3fc');
          if (stateLegal(s) && targetable(e)) {
            if (!isStrongEnemy(e)) {
              s.frozenEnemies.set(e, s.clock + sp.freezeDur);
            } else if (e.applySlow) {
              e.applySlow(0.25, sp.freezeDur);
            }
            applyFrost(s, e, 1, sp.moveId);
          }
        }
      }
      if (!sp.shattered && sp.age >= sp.delay + sp.shatterAt) {
        sp.shattered = true;
        pushBurst(s, sp.x, sp.y - 10, sp.r * 1.5, 0.32, 'iceBurst');
        spawnIceFlakes(s, sp.x, sp.y, 6, true);
        const targets = enemiesIn(sp.x, sp.y, sp.r * 1.1);
        for (const e of targets) {
          if (!stateLegal(s) || !moveByMode(owner, 'haku-ice-spikes')) break;
          deal(s, e, sp.dmg * sp.shatterMul, 'ice', 85, sp.x, sp.y, sp.moveId, '#e0f2fe');
          if (stateLegal(s) && targetable(e)) applyFrost(s, e, 2, sp.moveId);
        }
      }
      if (sp.age >= sp.delay + sp.life) {
        s.spikes.splice(i, 1);
      }
    }

    // Tick Demonic Mirroring Ice Crystals
    tickMirrors(s, dt);

    // Tick Dash Trails, Bounce Flashes/Trails, Bursts & Particles
    for (let i = s.dashTrails.length - 1; i >= 0; i--) {
      s.dashTrails[i].age += dt;
      if (s.dashTrails[i].age >= s.dashTrails[i].life) s.dashTrails.splice(i, 1);
    }
    for (let i = s.bounceFlashes.length - 1; i >= 0; i--) {
      s.bounceFlashes[i].age += dt;
      if (s.bounceFlashes[i].age >= s.bounceFlashes[i].life) s.bounceFlashes.splice(i, 1);
    }
    for (let i = s.bounceTrails.length - 1; i >= 0; i--) {
      s.bounceTrails[i].age += dt;
      if (s.bounceTrails[i].age >= s.bounceTrails[i].life) s.bounceTrails.splice(i, 1);
    }
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].life) s.bursts.splice(i, 1);
    }
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const p = s.particles[i];
      p.age += dt;
      if (p.age >= p.life) { s.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.rot += p.vrot * dt;
    }
  }

  // ---------------- Read-Only Rendering ----------------

  function drawGround(ctx, s) {
    // 1. Translucent Hidden Mist Silent Frost Domain
    if (s.mist) {
      const m = s.mist;
      const p = clamp(m.age / m.life, 0, 1);
      const fade = p < 0.10 ? p / 0.10 : p > 0.85 ? (1 - p) / 0.15 : 1;
      ctx.save();
      const grad = ctx.createRadialGradient(m.x, m.y, m.radius * 0.12, m.x, m.y, m.radius);
      grad.addColorStop(0, `rgba(224, 242, 254, ${0.14 * fade})`);
      grad.addColorStop(0.65, `rgba(186, 230, 253, ${0.18 * fade})`);
      grad.addColorStop(1, `rgba(125, 211, 252, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, m.radius, m.radius * 0.80, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(186, 230, 253, ${0.38 * fade})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, m.radius * 0.94, m.radius * 0.75, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Demonic Mirroring Ice Crystals ground frost seal
    if (s.mirrorDomain) {
      const md = s.mirrorDomain;
      const p = clamp(md.age / md.life, 0, 1);
      const rise = clamp(md.age / md.riseEnd, 0, 1);
      const fade = p > 0.82 ? (1 - p) / 0.18 : 1;
      ctx.save();
      const grad = ctx.createRadialGradient(md.x, md.y, 16, md.x, md.y, md.radius * rise);
      grad.addColorStop(0, `rgba(224, 242, 254, ${0.10 * fade})`);
      grad.addColorStop(0.75, `rgba(56, 189, 248, ${0.18 * fade})`);
      grad.addColorStop(1, `rgba(14, 165, 233, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(md.x, md.y, md.radius * rise, md.radius * rise * 0.84, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(186, 230, 253, ${0.55 * fade})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(md.x, md.y, md.radius * rise, md.radius * rise * 0.84, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Ice Spike telegraph shadows
    for (const sp of s.spikes) {
      const a = sp.erupted ? 0.25 : clamp(sp.age / Math.max(0.05, sp.delay), 0, 1) * 0.45;
      ctx.save();
      ctx.fillStyle = `rgba(56, 189, 248, ${a})`;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 4, sp.r * 0.55, sp.r * 0.34, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawAir(ctx, s) {
    // 1. Frost stack marks above affected enemies (subtle, readable!)
    for (const [e, f] of s.frost) {
      if (!targetable(e) || f.until <= s.clock) continue;
      if (f.stacks >= 1) {
        G.HakuArt?.drawProp(ctx, 'frostMark', e.x, e.y - (e.bodyH || 34) - 8, {
          size: 14 + f.stacks * 4,
          alpha: 0.72 + f.stacks * 0.1,
          rotation: s.clock * 1.4,
        });
      }
    }

    // 2. Frozen mob translucent crystal tint
    for (const [e, until] of s.frozenEnemies) {
      if (!targetable(e) || until <= s.clock) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.lineWidth = 2;
      const rw = (e.r || 14) + 8, rh = (e.bodyH || 34) + 10;
      ctx.beginPath();
      ctx.roundRect(e.x - rw * 0.7, e.y - rh, rw * 1.4, rh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Erupting Ice Spike pillars
    for (const sp of s.spikes) {
      if (!sp.erupted || sp.shattered) continue;
      const local = sp.age - sp.delay;
      const pop = clamp(local / 0.12, 0, 1);
      const pulse = local > sp.shatterAt - 0.25 ? 0.65 + Math.sin(local * 42) * 0.35 : 1;
      G.HakuArt?.drawProp(ctx, 'iceSpike', sp.x, sp.y - 22 * pop, {
        size: 72 * (0.55 + pop * 0.45),
        alpha: 0.95 * pulse,
      });
    }

    // 4. Orbiting Ice Mirror Prism Shields
    for (const sh of s.iceShields) {
      if (sh.ready) {
        G.HakuArt?.drawProp(ctx, 'iceShield', sh.x, sh.y, {
          size: 32,
          alpha: 0.92,
          rotation: Math.sin(s.clock * 3 + sh.angle) * 0.12,
        });
      } else {
        const prog = 1 - clamp(sh.recharge / Math.max(0.1, sh.maxRecharge), 0, 1);
        ctx.save();
        ctx.strokeStyle = `rgba(125, 211, 252, ${0.28 + prog * 0.35})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, 11, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * prog);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Pending One-Handed Water Needles arc
    for (const pn of s.pendingSuisho) {
      const p = clamp(pn.age / Math.max(0.05, pn.launchAt), 0, 1);
      const x = s.owner.x + Math.cos(pn.offsetAng) * pn.distR;
      const y = s.owner.y - 16 + Math.sin(pn.offsetAng) * (pn.distR * 0.72);
      G.HakuArt?.drawProp(ctx, 'waterNeedle', x, y, {
        size: 40 * (0.72 + 0.28 * p),
        rotation: pn.aim,
        alpha: 0.62 + 0.38 * p,
      });
    }

    // 6. Active Projectiles (Senbon, Water Needles, Reflected Mirror Shards) + High-Contrast Ricochet Zigzag Trails
    for (const bt of s.bounceTrails) {
      if (!bt.pts || bt.pts.length < 2) continue;
      const a = 1 - clamp(bt.age / bt.life, 0, 1);
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      bt.pts.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.50 * a})`;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(167, 255, 235, ${0.90 * a})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
    for (const sh of s.shots) {
      const ang = Math.atan2(sh.vy, sh.vx);
      const isBouncing = !!(sh.toolBounce?.chaining || sh.bounced > 0);
      if (isBouncing && sh.trail && sh.trail.length >= 1) {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        sh.trail.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
        ctx.lineTo(sh.x, sh.y);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 5.5;
        ctx.stroke();
        ctx.strokeStyle = '#a7ffeb';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      } else {
        const spd = Math.hypot(sh.vx, sh.vy) || 1;
        const tx = sh.x - (sh.vx / spd) * (sh.kind === 'waterNeedle' ? 28 : 20);
        const ty = sh.y - (sh.vy / spd) * (sh.kind === 'waterNeedle' ? 28 : 20);
        ctx.save();
        const grad = ctx.createLinearGradient(tx, ty, sh.x, sh.y);
        grad.addColorStop(0, 'rgba(186, 230, 253, 0)');
        grad.addColorStop(1, sh.kind === 'waterNeedle' ? 'rgba(103, 232, 249, 0.68)' : 'rgba(224, 242, 254, 0.62)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = sh.kind === 'waterNeedle' ? 3.5 : 2.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sh.x, sh.y);
        ctx.stroke();
        ctx.restore();
      }
      const key = sh.kind === 'waterNeedle' ? 'waterNeedle' : sh.kind === 'shard' ? 'iceMirrorShard' : 'senbon';
      const sz = sh.kind === 'waterNeedle' ? 52 : sh.kind === 'shard' ? 34 : 40;
      G.HakuArt?.drawProp(ctx, key, sh.x, sh.y, {
        size: sz,
        rotation: sh.kind === 'shard' ? ang + Math.PI * 0.5 : ang,
        alpha: 0.98,
      });
    }
    for (const bf of s.bounceFlashes) {
      const p = clamp(bf.age / bf.life, 0, 1);
      const a = 1 - p;
      const r = 7 + p * 15;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#a7ffeb';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bf.x - r, bf.y);
      ctx.lineTo(bf.x, bf.y - r);
      ctx.lineTo(bf.x + r, bf.y);
      ctx.lineTo(bf.x, bf.y + r);
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      const cr = r * 0.62;
      ctx.beginPath();
      ctx.moveTo(bf.x - cr, bf.y); ctx.lineTo(bf.x + cr, bf.y);
      ctx.moveTo(bf.x, bf.y - cr); ctx.lineTo(bf.x, bf.y + cr);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Demonic Mirroring Ice Crystals — 2.5D Depth-Sorted Mirrors, Razor Dash Streaks & Masked Afterimages!
    if (s.mirrorDomain) {
      const md = s.mirrorDomain;
      const rise = clamp(md.age / md.riseEnd, 0, 1);
      const sortedMirrors = [...md.mirrors].sort((a, b) => a.y - b.y);
      const drawMirror = mr => {
        if (mr.shattered) return;
        const size = (68 + mr.flash * 14) * rise;
        G.HakuArt?.drawProp(ctx, 'iceMirror', mr.x, mr.y - 24 * rise, {
          size,
          alpha: 0.90 + mr.flash * 0.10,
        });
        if (mr.flash > 0.2) {
          ctx.save();
          ctx.fillStyle = `rgba(224, 242, 254, ${mr.flash * 0.42})`;
          ctx.beginPath();
          ctx.arc(mr.x, mr.y - 24 * rise, size * 0.36, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      };
      // Back row mirrors behind trails
      for (const mr of sortedMirrors) if (mr.y <= md.y) drawMirror(mr);
      for (const tr of s.dashTrails) {
        const tp = clamp(tr.age / tr.life, 0, 1);
        const alpha = 1 - tp;
        const ax = tr.ax, ay = tr.ay - 22, bx = tr.bx, by = tr.by - 22;
        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const halfW = (1 - tp) * 5.5 + 1.5;
        // Razor tapered cyan aura + crisp white core slash blade
        ctx.save();
        ctx.fillStyle = `rgba(56, 189, 248, ${0.55 * alpha})`;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo((ax + bx) * 0.5 + nx * halfW * 1.9, (ay + by) * 0.5 + ny * halfW * 1.9);
        ctx.lineTo(bx, by);
        ctx.lineTo((ax + bx) * 0.5 - nx * halfW * 1.9, (ay + by) * 0.5 - ny * halfW * 1.9);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = `rgba(240, 249, 255, ${0.92 * alpha})`;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo((ax + bx) * 0.5 + nx * halfW * 0.65, (ay + by) * 0.5 + ny * halfW * 0.65);
        ctx.lineTo(bx, by);
        ctx.lineTo((ax + bx) * 0.5 - nx * halfW * 0.65, (ay + by) * 0.5 - ny * halfW * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        // Masked Hunter-nin afterimage keeps full mask & red-stripe detail (no whiteout!)
        G.HakuArt?.drawMirroredGhost(ctx, tr.midX, tr.midY + 4, {
          key: 'maskDash1',
          height: 58,
          flip: tr.flip,
          alpha: Math.max(0.32, alpha * 0.84),
          tint: false,
        });
      }
      // Front row mirrors in front of trails
      for (const mr of sortedMirrors) if (mr.y > md.y) drawMirror(mr);
    }

    // 8. Ice Crystal Shatter Bursts
    for (const b of s.bursts) {
      const p = clamp(b.age / b.life, 0, 1);
      G.HakuArt?.drawProp(ctx, b.key, b.x, b.y, {
        size: b.size * (0.55 + p * 0.65),
        alpha: 1 - p,
        rotation: p * 0.35,
      });
    }

    // 9. Subtle Ice Flakes
    for (const pt of s.particles) {
      const p = clamp(pt.age / pt.life, 0, 1);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
      ctx.restore();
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

  // Register Quantity +1 consumers for Haku's 5 scaling skills
  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('haku-senbon', (player, move) => ({ 千本連發數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('haku-suisho', (player, move) => ({ 千殺水針數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('haku-ice-wall', (player, move) => ({ 玄冰鏡盾數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('haku-ice-spikes', (player, move) => ({ 冰棘柱數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('haku-mirrors', (player, move) => ({ 魔鏡面數: profile(player, move).mirrorCount }));
  }

  function stopped(enemy) {
    if (!enemy) return false;
    for (const s of states.values()) {
      if (!stateLegal(s)) continue;
      const until = s.frozenEnemies.get(enemy);
      if (until && until > s.clock) return true;
    }
    return false;
  }

  G.NarutoHaku = {
    dex: DEX,
    MODES,
    supports,
    profile,
    stateFor,
    clear,
    activeFor: owner => stateFor(owner)?.pose || null,
    isMaskActive: owner => !!stateFor(owner)?.mirrorDomain,
    stopped,
    statusFor: (owner, move) => {
      const s = stateFor(owner);
      if (!s) return null;
      const mode = move?.digiMode;
      if (mode === 'haku-ice-wall') {
        const total = s.iceShields.length || 1;
        const ready = s.iceShields.reduce((n, sh) => n + (sh.ready ? 1 : 0), 0);
        return { label: `冰盾 ${ready}/${total}`, fraction: 1 - ready / total, ready, total };
      }
      if (mode === 'haku-mirrors' && s.mirrorDomain) {
        return { label: '魔鏡展開', fraction: 0 };
      }
      const cdMap = {
        'haku-senbon': 'senbon',
        'haku-suisho': 'suisho',
        'haku-mist': 'mist',
        'haku-ice-spikes': 'spikes',
        'haku-mirrors': 'mirrors',
      };
      const cdKey = cdMap[mode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '冰遁', fraction: 0 };
    },
  };
})();
