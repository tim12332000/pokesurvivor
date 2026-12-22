/* Naruto Uzumaki (dex 30001) v3 Complete Redesign — Tactile Physical Jutsu Props + Authored 3-Stage Evolution.
 * ZERO lazy solid-circle blast spam; EVERY skill uses authored pixel-art sprites & distinct physical gameplay:
 *  - Lv.1 Multi Shadow Clones (Naruto Barrage): 3..7 (+Q up to 10) agile clones using NarutoArt that dash in,
 *      deliver crisp Naruto Barrage kicks with impact sparks & knockback, magnet nearby XP gems, and stand calmly when idle.
 *  - Lv.2 Shuriken Shadow Clone Jutsu (Fuma Split!): Throws a gleaming giant steel Fuma Shuriken that POOFS mid-air
 *      into a fan of 5..13 piercing steel shurikens slicing through the horde, while clones toss follow-up kunai!
 *  - Lv.3 Rasengan Strike Squad (Progressive -> Planetary Rasengan): Spawns a visible spinning Rasengan sprite orb
 *      that charges into enemy clusters, dragging/slamming enemies; Lv.5 evolves into Planetary Rasengan with 3 orbiting mini-orbs!
 *  - Lv.4 Sexy Jutsu (Owner-only): Matching-style Naruko transformation charms & slows nearby enemies (+30%..+55% vuln)
 *      with floating pixel hearts and ends in a comic twin-jet nosebleed launch.
 *  - Lv.5 Summoning: Gamabunta: Colossal 17m toad boss drops in and sweeps the lane with Fire Release: Toad Oil Flame Bullet.
 *  - Lv.6 Nine-Tails 3-Stage Permanent Evolution: Permanent authored form swaps (NO color-overlay blobs!):
 *      Lv.1-2 Stage 1 One-Tail Red Cloak -> Lv.3-4 Stage 2 Golden Kurama Mode (KCM2 + once-per-run lethal save) ->
 *      Lv.5 Stage 3 Six Paths Sage Mode (auto-launching authored black-gold Truth-Seeking Balls!).
 *  - Lv.7 Finisher: Tailed Beast Ball Rasenshuriken + Skyward Chakra Pillar: Launches an authored colossal Bijuu Shuriken
 *      that vacuums the horde and erupts into a towering manga-style skyward chakra pillar clearing 20-35 enemies!
 */
(() => {
  'use strict';
  if (G.NarutoRework) return;

  const C = G.Combat;
  const DEX = 30001;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'naruto-clone-squad',
    'naruto-shuriken-clone',
    'naruto-rasengan-rush',
    'naruto-sexy-harem',
    'naruto-toad-gamabunta',
    'naruto-kyuubi-cloak',
    'naruto-bijuu-rasengan',
  ]);

  const states = new Map();
  let serial = 0;

  const narukoImg = new Image();
  let narukoReady = false;
  narukoImg.onload = () => { narukoReady = narukoImg.naturalWidth > 0 && narukoImg.naturalHeight > 0; };
  narukoImg.src = 'art-review/naruto-sexy-jutsu/naruko-sprite.png?v=naruto20261215v3';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const alive = a => !!a && !a.dead && a.hp > 0;
  const valid = a => alive(a) && (a === G.Game.player || !!G.SelfClones?.isActor?.(a)) && (a.mon?.dex ?? a.dex) === DEX;
  const rank = m => clamp(Math.floor(m?.lvl || 1), 1, 5);
  const strong = e => !!(e && (e.boss || e.elite || e.legend || e.judge));
  const targetable = e => alive(e) && !e.friendly && e.behavior !== 'thief';
  const moveByMode = (a, mode) => a?.moves?.find(m => m.digiMode === mode) || null;
  const supports = m => MODES.has(typeof m === 'string' ? m : m?.digiMode);
  const epoch = () => G.CombatPulse?.epoch;

  function clearPath(ax, ay, bx, by, r = 1, target = null) {
    if (G.World?.projectilePathClear) {
      return G.World.projectilePathClear(ax, ay, bx, by, target, { radius: r, spacing: 6, includeStart: false });
    }
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n;
      const b = G.World?.projectileBlock?.(x, y, r);
      if (b && b !== target) return false;
      if (!G.World?.projectileBlock && G.World?.isWall?.(x, y)) return false;
    }
    return true;
  }

  function stateLegal(s) {
    const gs = G.Game?.state;
    return !!s && states.get(s.owner) === s && valid(s.owner) &&
      s.world === G.World && s.epoch === epoch() && gs !== 'over' && gs !== 'ui';
  }

  function removeCloakSpeed(s) {
    if (!s || !s.cloakSpeedApplied) return;
    if (s.owner && Number.isFinite(s.owner.spdMul)) {
      s.owner.spdMul = Math.max(0.2, s.owner.spdMul - s.cloakSpeedApplied);
    }
    s.cloakSpeedApplied = 0;
  }

  function clear(owner) {
    if (owner) {
      const s = states.get(owner);
      if (s) removeCloakSpeed(s);
      states.delete(owner);
    } else {
      for (const s of states.values()) removeCloakSpeed(s);
      states.clear();
    }
  }

  function stateFor(owner = G.Game?.player) {
    const s = states.get(owner);
    return s && stateLegal(s) ? s : null;
  }

  function getState(owner) {
    let s = stateFor(owner);
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, moving: false,
        cooldowns: { clones: 0.25, fuma: 0.8, rasengan: 1.4, sexy: 2.2, toad: 3.0, bijuu: 4.5 },
        pose: null,
        clones: [],
        fumaShots: [],    // Giant Fuma Shurikens that split mid-air!
        blades: [],       // Split shurikens & clone kunai
        rasengans: [],    // Physical charging Rasengan / Planetary Rasengan orbs
        sexy: null,       // Owner-only Naruko charm state
        vulns: new Map(), // enemy -> { bonus, until }
        bijuuShots: [],   // Lv.7 Flying colossal Bijuu Shuriken -> Skyward Pillar
        pillars: [],      // Towering anime Chakra Pillar bursts!
        rasenganBursts: [], // Crisp 2.5D Rasengan & Planetary Rasengan impact shockwaves!
        roarWaves: [],      // Stage 1/2/3 evolution & lethal-save chakra roar shockwaves!
        slashArcs: [],      // Naruto Barrage clone impact slash arcs!
        splitRings: [],     // Shuriken Shadow Clone mid-air POOF split rings & cross-glints!
        truthOrbs: [],    // Stage 3 Six Paths homing Truth-Seeking Balls
        particles: [],    // Puffy white smoke, hearts, crimson jets, impact sparks
        cloak: { active: false, stage: 0, lastLvl: 0, age: 0, orbT: 0, dmgMul: 1, dr: 0, saveUsed: false },
        cloakSpeedApplied: 0,
        invulnUntil: 0,
        darkSky: null,    // Brief dramatic anime dark-sky contrast during Lv.7 pillar eruption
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
    const Q = Math.max(0, Math.min(16, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const atk = a?.atk ?? 1;
    const cdMul = a?.cdMul ?? 1;
    const mode = typeof m === 'string' ? m : (m?.digiMode || 'naruto-clone-squad');

    if (mode === 'naruto-clone-squad') {
      const maxClones = Math.min(16, 2 + L + Q); // Lv.1..5 => 3..7, 數量卡每選 1 次直接 +1（最高 16）
      return {
        kind: 'clones', L, Q, maxClones,
        spawnBatch: Math.min(3, 2 + (L >= 4 || Q >= 2 ? 1 : 0)),
        cd: Math.max(2.2, (3.8 - (L - 1) * 0.15) * cdMul),
        dmg: [30, 38, 46, 56, 68][L - 1] * atk,
        punchCd: Math.max(0.70, 0.95 - (L - 1) * 0.04),
        duration: 20,
        hitsToDismiss: 6 + (L >= 4 ? 2 : 0),
        range: 265,
      };
    }
    if (mode === 'naruto-shuriken-clone') {
      const splitCount = Math.min(20, [5, 7, 9, 11, 13][L - 1] + Q); // 數量卡每選 1 次直接 +1（最高 20）
      return {
        kind: 'fuma', L, Q, splitCount,
        cd: Math.max(3.0, (5.8 - (L - 1) * 0.25) * cdMul),
        fumaDmg: [76, 96, 120, 150, 185][L - 1] * atk,
        bladeDmg: [54, 68, 85, 106, 132][L - 1] * atk,
        kunaiDmg: [30, 38, 48, 60, 74][L - 1] * atk,
        range: 460,
      };
    }
    if (mode === 'naruto-rasengan-rush') {
      const bursts = Math.min(8, [1, 2, 2, 3, 3][L - 1] + Q); // 數量卡每選 1 次直接 +1（最高 8）
      const tierNames = ['螺旋丸', '雙連螺旋丸', '大玉螺旋丸', '超大玉連彈', '行星螺旋丸'];
      return {
        kind: 'rasengan', L, Q, bursts,
        planetary: L >= 5,
        tierName: tierNames[L - 1],
        cd: Math.max(4.2, (7.4 - (L - 1) * 0.30) * cdMul),
        dmg: [165, 208, 260, 325, 400][L - 1] * atk,
        radius: [118, 134, 154, 174, 198][L - 1],
        orbSize: [42, 46, 56, 62, 72][L - 1],
        range: 340,
      };
    }
    if (mode === 'naruto-sexy-harem') {
      return {
        kind: 'sexy', L, Q,
        cd: Math.max(6.5, (12.5 - (L - 1) * 0.45) * cdMul),
        radius: [175, 198, 222, 246, 272][L - 1],
        duration: [2.4, 2.7, 3.0, 3.3, 3.6][L - 1],
        pulseDmg: [30, 38, 48, 60, 74][L - 1] * atk,
        burstDmg: [155, 195, 245, 305, 380][L - 1] * atk,
        vulnBonus: [0.30, 0.36, 0.42, 0.48, 0.56][L - 1],
        range: 300,
      };
    }
    if (mode === 'naruto-toad-gamabunta') {
      return {
        kind: 'toad', L, Q,
        cd: Math.max(10.5, (18.5 - (L - 1) * 0.85) * cdMul),
        dmg: [420, 525, 655, 810, 995][L - 1] * atk,
        range: [390, 430, 470, 510, 550][L - 1],
        radius: [145, 160, 176, 192, 210][L - 1],
      };
    }
    if (mode === 'naruto-kyuubi-cloak') {
      const stage = L >= 5 ? 3 : L >= 3 ? 2 : 1;
      return {
        kind: 'cloak', L, Q, stage,
        cd: 0,
        dmgMul: [1.18, 1.28, 1.38, 1.50, 1.65][L - 1],
        speedBonus: [0.10, 0.13, 0.16, 0.20, 0.24][L - 1],
        dr: [0.02, 0.04, 0.06, 0.08, 0.10][L - 1],
        roarDmg: [190, 240, 305, 385, 480][L - 1] * atk,
        orbDmg: [0, 0, 0, 0, 210][L - 1] * atk,
        roarRadius: [220, 250, 285, 315, 355][L - 1],
        unlocksSave: L >= 3,
      };
    }
    // Lv.6 Finisher: Tailed Beast Ball Rasenshuriken -> Skyward Chakra Pillar
    return {
      kind: 'bijuu', L, Q,
      cd: Math.max(18.0, (26.5 - (L - 1) * 0.75) * cdMul),
      pullRadius: [380, 415, 450, 485, 525][L - 1],
      blastRadius: [390, 428, 466, 504, 545][L - 1],
      coreDmg: [1050, 1380, 1780, 2280, 2900][L - 1] * atk,
      ringDmg: [560, 740, 960, 1240, 1580][L - 1] * atk,
      range: 450,
    };
  }

  function enemiesIn(x, y, r) {
    return [...new Set(G.EnemyMgr.queryCircle(x, y, r))]
      .filter(e => targetable(e) && dist(x, y, e.x, e.y) <= r + (e.r || 12));
  }

  function densestCluster(owner, range, clusterR = 140) {
    const list = enemiesIn(owner.x, owner.y, range).filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e));
    if (!list.length) return null;
    let best = list[0], bestScore = -1;
    for (const e of list) {
      let sc = strong(e) ? 3 : 1;
      for (const o of list) if (dist(e.x, e.y, o.x, o.y) <= clusterR) sc += 1;
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return best;
  }

  function pushParticle(s, p) {
    const cap = (G.Settings?.fx ?? 1) <= 0 ? 90 : 240;
    if (s.particles.length >= cap) s.particles.shift();
    s.particles.push(p);
  }

  function spawnPoof(s, x, y, large = false) {
    const n = (G.Settings?.fx ?? 1) <= 0 ? 5 : (large ? 11 : 7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.35;
      const spd = (large ? 34 : 22) + Math.random() * 34;
      pushParticle(s, {
        kind: 'smoke', x: x + Math.cos(a) * 6, y: y - 16 + Math.sin(a) * 6,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.6 - 14,
        r: (large ? 11 : 8) + Math.random() * 5, age: 0, life: 0.36 + Math.random() * 0.16,
        color: i % 3 === 0 ? '#e2e8f0' : '#ffffff',
      });
    }
  }

  function spawnSpark(s, x, y, col = '#fde047', n = 5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, spd = 55 + Math.random() * 90;
      pushParticle(s, {
        kind: 'spark', x, y: y - 14, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        r: 2.5 + Math.random() * 2, age: 0, life: 0.24 + Math.random() * 0.12, color: col,
      });
    }
  }

  function spawnHearts(s, x, y, n = 4) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const spd = 28 + Math.random() * 44;
      pushParticle(s, {
        kind: 'heart', x: x + (Math.random() - 0.5) * 20, y: y - 34,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 16,
        r: 4.5 + Math.random() * 2, age: 0, life: 0.72 + Math.random() * 0.22,
        color: i % 2 ? '#ff5ca8' : '#ffb3d9',
      });
    }
  }

  function spawnBloodGeyser(s, x, y) {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pushParticle(s, {
        kind: 'blood', x: x + side * 4, y: y - 22,
        vx: side * (22 + Math.random() * 32), vy: -(78 + Math.random() * 52),
        r: 3 + Math.random() * 2.2, age: 0, life: 0.50 + Math.random() * 0.18,
        color: i % 2 ? '#dc2626' : '#f87171',
      });
    }
  }

  function setPose(s, kind, duration, aim) {
    s.pose = { kind, age: 0, duration, aim };
  }

  function deal(s, enemy, rawDmg, type, knock, srcX, srcY, moveId, color = '#38bdf8') {
    if (!stateLegal(s) || !targetable(enemy)) return 0;
    const owner = s.owner;
    const isBoss = !!(enemy.boss || enemy.legend || enemy.judge);
    const isStrong = isBoss || !!enemy.elite;
    const cloakMul = s.cloak.active ? s.cloak.dmgMul : 1;
    const v = s.vulns.get(enemy);
    const vulnMul = (v && v.until > s.clock) ? (1 + v.bonus * (isBoss ? 0.30 : isStrong ? 0.55 : 1)) : 1;
    // Target standard 10s-14s first-boss TTK while keeping full 100% horde-clearing dopamine!
    const bossScale = isBoss
      ? (moveId === 'naruto-bijuu-rasengan' ? 0.13 : moveId === 'naruto-naruto' ? 0.16 : 0.18)
      : (isStrong ? 0.55 : 1);
    const typeK = G.Types?.mult ? G.Types.mult(type, enemy.types) : 1;
    const weatherK = G.Weather?.mult ? G.Weather.mult(type) : 1;
    const crit = owner.critChance > 0 && Math.random() < owner.critChance;
    const dmg = rawDmg * bossScale * cloakMul * vulnMul * typeK * weatherK * (crit ? 1.5 : 1);
    const dx = enemy.x - srcX, dy = enemy.y - srcY;
    const k = isStrong ? Math.min(24, knock * 0.25) : knock;
    enemy.hurt(dmg, color, dx, dy, k, crit ? 'crit' : G.Types?.label?.(typeK), owner, moveId);
    owner.onDealt?.(dmg);
    owner.dmgDealt = (owner.dmgDealt || 0) + dmg;
    G.DamageSplash?.hit?.(owner, enemy, dmg, color, moveId);
    return dmg;
  }

  function magnetGems(s, cx, cy, r) {
    const gems = G.Drops?.all?.() || G.Game?.drops || G.Game?.gems || [];
    for (const g of gems) {
      if (!g || g.dead) continue;
      if (dist(cx, cy, g.x, g.y) <= r) { g.magnet = true; g.target = s.owner; }
    }
  }

  // --- Skill 1: Multi Shadow Clones ---
  function castClones(s, m) {
    const p = profile(s.owner, m);
    if (s.clones.length >= p.maxClones) return false;
    let spawned = 0;
    for (let i = 0; i < p.spawnBatch && s.clones.length < p.maxClones; i++) {
      const id = ++serial;
      const slotAngle = id * 2.399963;
      let sx = s.owner.x + Math.cos(slotAngle) * 64;
      let sy = s.owner.y + Math.sin(slotAngle) * 50;
      if (G.World?.isFree && !G.World.isFree(sx, sy, 10, true)) { sx = s.owner.x; sy = s.owner.y; }
      s.clones.push({
        id, slotAngle, x: sx, y: sy, dir: s.owner.anim?.dir ?? 0,
        age: 0, ttl: p.duration, hitsLeft: p.hitsToDismiss,
        punchCd: 0.25 + i * 0.1, punchRate: p.punchCd, dmg: p.dmg,
        moving: false, pose: null,
      });
      spawnPoof(s, sx, sy, false);
      spawned++;
    }
    if (spawned) {
      setPose(s, 'clone', 0.30, s.owner.anim?.dir ?? 0);
      playSfxThrottled(s, 'hit', 0.35);
      return true;
    }
    return false;
  }

  // --- Skill 2: Shuriken Shadow Clone Jutsu (Giant Fuma -> Mid-Air Poof Split!) ---
  function castFuma(s, m) {
    const p = profile(s.owner, m);
    const target = densestCluster(s.owner, p.range, 140);
    if (!target) return false;
    const aim = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    setPose(s, 'fuma', 0.32, aim);
    s.fumaShots.push({
      id: ++serial, m, p, x: s.owner.x, y: s.owner.y - 24,
      vx: Math.cos(aim) * 220, vy: Math.sin(aim) * 220,
      aim, age: 0, splitAt: 0.55, hitSet: new Set(),
    });
    // Living shadow clones ALSO cast Shuriken Shadow Clone (clone Fuma -> split fan) + kunai!
    for (let i = 0; i < s.clones.length; i++) {
      const c = s.clones[i];
      const ct = densestCluster(c, p.range, 130) || target;
      const a = Math.atan2(ct.y - c.y, ct.x - c.x);
      c.pose = { kind: 'throw', age: 0, duration: 0.30, aim: a };
      if (i < 3) {
        s.fumaShots.push({
          id: ++serial, m, p: { ...p, fumaDmg: p.fumaDmg * 0.20, bladeDmg: p.bladeDmg * 0.20, splitCount: Math.max(3, Math.ceil(p.splitCount * 0.55)) },
          x: c.x, y: c.y - 22, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210,
          aim: a, age: 0, splitAt: 0.48, isClone: true, hitSet: new Set(),
        });
      } else if (i < 6) {
        const bounces = G.NinjaToolBounce?.count?.(s.owner) || 0;
        s.blades.push({
          kind: 'kunai', m, dmg: p.kunaiDmg, x: c.x, y: c.y - 20,
          vx: Math.cos(a) * 340, vy: Math.sin(a) * 340,
          angle: a, age: 0, maxAge: 1.15, pierce: 2, bouncesLeft: bounces, hitSet: new Set(),
        });
      }
    }
    playSfxThrottled(s, 'shoot', 0.22);
    return true;
  }

  // --- Skill 3: Rasengan Strike (Authored Spinning Rasengan Prop -> Planetary Rasengan at Lv.5) ---
  function castRasengan(s, m) {
    const p = profile(s.owner, m);
    const target = densestCluster(s.owner, p.range, 120);
    if (!target) return false;
    const aim = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    setPose(s, 'rasengan', 0.35, aim);
    for (let i = 0; i < p.bursts; i++) {
      s.rasengans.push({
        id: ++serial, m, p, delay: 0.16 + i * 0.28, age: 0, launched: false,
        x: s.owner.x, y: s.owner.y - 24, sx: s.owner.x, sy: s.owner.y - 24,
        tx: target.x, ty: target.y, flyT: 0, flyDur: 0.55,
        aim, idx: i, stage: s.cloak.stage, isClone: false, src: null, hitSet: new Set(),
      });
    }
    // Shadow clones ALSO charge & launch Rasengans simultaneously!
    for (let i = 0; i < Math.min(4, s.clones.length); i++) {
      const c = s.clones[i];
      const ct = densestCluster(c, p.range, 110) || target;
      const ca = Math.atan2(ct.y - c.y, ct.x - c.x);
      c.pose = { kind: 'rasengan', age: 0, duration: 0.36, aim: ca };
      s.rasengans.push({
        id: ++serial, m, p: { ...p, dmg: p.dmg * 0.20, radius: p.radius * 0.78, orbSize: Math.max(32, p.orbSize * 0.8) },
        delay: 0.18 + i * 0.10, age: 0, launched: false,
        x: c.x, y: c.y - 22, sx: c.x, sy: c.y - 22,
        tx: ct.x, ty: ct.y, flyT: 0, flyDur: 0.52,
        aim: ca, idx: i + 1, stage: s.cloak.stage, isClone: true, src: c, hitSet: new Set(),
      });
    }
    return true;
  }

  // --- Skill 4: Sexy Jutsu (Owner-only) ---
  function castSexy(s, m) {
    if (s.sexy) return false;
    const p = profile(s.owner, m);
    const target = densestCluster(s.owner, p.range, 160);
    if (!target) return false;
    s.sexy = { m, p, age: 0, ttl: p.duration, pulseT: 0.15 };
    spawnPoof(s, s.owner.x, s.owner.y, true);
    spawnHearts(s, s.owner.x, s.owner.y, 8);
    if (G.FX?.dmgText) G.FX.dmgText(s.owner.x, s.owner.y - 68, '色誘之術！', '#ff77b8');
    playSfxThrottled(s, 'level', 0.5);
    return true;
  }

  // --- Skill 5: Summoning: Gamabunta ---
  function castToad(s, m) {
    if (!G.NarutoSummoning?.canCast) return false;
    const p = profile(s.owner, m);
    const boostedMove = {
      ...m,
      dmg: p.dmg / Math.max(0.1, s.owner.atk || 1) * (s.cloak.active ? s.cloak.dmgMul : 1),
      range: p.range, radius: p.radius,
    };
    if (!G.NarutoSummoning.canCast(s.owner, boostedMove)) return false;
    const ok = G.NarutoSummoning.cast(s.owner, boostedMove);
    if (ok) {
      setPose(s, 'toad', 0.45, s.owner.anim?.dir ?? 0);
      playSfxThrottled(s, 'boom', 0.4);
    }
    return ok;
  }

  // --- Skill 6: Permanent 3-Stage Evolution (One-Tail Red -> Golden Kurama -> Six Paths Sage Mode) ---
  function syncPermanentCloak(s, m, isSave = false) {
    const p = profile(s.owner, m);
    const prevStage = s.cloak.stage;
    const prevLvl = s.cloak.lastLvl;
    s.cloak.active = true;
    s.cloak.stage = p.stage;
    s.cloak.lastLvl = p.L;
    s.cloak.dmgMul = p.dmgMul;
    s.cloak.dr = p.dr;
    if (s.cloakSpeedApplied !== p.speedBonus) {
      removeCloakSpeed(s);
      if (Number.isFinite(s.owner.spdMul)) {
        s.owner.spdMul += p.speedBonus;
        s.cloakSpeedApplied = p.speedBonus;
      }
    }
    if (isSave || prevStage < p.stage || prevLvl === 0) {
      setPose(s, 'cloak', 0.42, s.owner.anim?.dir ?? 0);
      const r = isSave ? p.roarRadius * 1.4 : p.roarRadius;
      const roarD = isSave ? p.roarDmg * 2.2 : p.roarDmg;
      const col = p.stage >= 3 ? '#fde047' : p.stage === 2 ? '#fbbf24' : '#ff5232';
      for (const e of enemiesIn(s.owner.x, s.owner.y, r)) {
        if (clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e)) {
          deal(s, e, roarD, 'fighting', isSave ? 250 : 140, s.owner.x, s.owner.y, m.id, col);
        }
      }
      spawnPoof(s, s.owner.x, s.owner.y, true);
      spawnSpark(s, s.owner.x, s.owner.y, col, 12);
      s.roarWaves.push({ x: s.owner.x, y: s.owner.y, r, age: 0, life: 0.58, col, stage: p.stage, isSave });
      if (G.FX?.dmgText) {
        const label = isSave ? '九喇嘛暴走！！' : (p.stage === 3 ? '進化・六道仙人模式！！' : p.stage === 2 ? '進化・金色九喇嘛模式！' : '常駐・一尾紅蓮外衣！');
        G.FX.dmgText(s.owner.x, s.owner.y - 76, label, col);
      }
      if (isSave) s.invulnUntil = Math.max(s.invulnUntil, s.clock + 2.4);
      playSfxThrottled(s, 'boom', 0.25);
    }
    return true;
  }

  // --- Skill 7: Finisher — Tailed Beast Ball Rasenshuriken -> Towering Skyward Chakra Pillar! ---
  function castBijuu(s, m) {
    const p = profile(s.owner, m);
    const target = densestCluster(s.owner, p.range, 210);
    if (!target) return false;
    const tx = target.x, ty = target.y;
    const aim = Math.atan2(ty - s.owner.y, tx - s.owner.x);
    setPose(s, 'bijuu', 0.65, aim);
    s.invulnUntil = Math.max(s.invulnUntil, s.clock + 0.85);
    s.bijuuShots.push({
      id: ++serial, m, p, sx: s.owner.x, sy: s.owner.y - 36, x: s.owner.x, y: s.owner.y - 36,
      tx, ty, age: 0, flyDur: 0.72, stage: s.cloak.stage, isClone: false,
    });
    // Shadow clones ALSO throw secondary Bijuu Rasenshurikens!
    for (let i = 0; i < Math.min(2, s.clones.length); i++) {
      const c = s.clones[i];
      const ct = densestCluster(c, p.range, 160) || target;
      const spreadA = (i === 0 ? -0.55 : 0.55);
      const ctx2 = ct === target ? tx + Math.cos(aim + spreadA) * 110 : ct.x;
      const cty2 = ct === target ? ty + Math.sin(aim + spreadA) * 90 : ct.y;
      c.pose = { kind: 'bijuu', age: 0, duration: 0.55, aim: Math.atan2(cty2 - c.y, ctx2 - c.x) };
      s.bijuuShots.push({
        id: ++serial, m,
        p: { ...p, pullRadius: p.pullRadius * 0.65, blastRadius: p.blastRadius * 0.70, coreDmg: p.coreDmg * 0.20, ringDmg: p.ringDmg * 0.20 },
        sx: c.x, sy: c.y - 30, x: c.x, y: c.y - 30,
        tx: ctx2, ty: cty2, age: 0, flyDur: 0.68 + i * 0.08, stage: s.cloak.stage, isClone: true,
      });
    }
    if (G.FX?.dmgText) {
      G.FX.dmgText(tx, ty - 95, s.cloak.stage >= 2 ? '尾獸玉・螺旋手裏劍！！' : '仙法・風遁螺旋手裏劍！！', s.cloak.stage >= 2 ? '#fbbf24' : '#38bdf8');
    }
    playSfxThrottled(s, 'level', 0.4);
    return true;
  }

  // --- Simulation Update ---
  function updateState(s, dt) {
    s.clock += dt;
    const owner = s.owner;
    const moveDist = Math.hypot(owner.x - s.prevX, owner.y - s.prevY);
    s.moving = moveDist > 0.35 || !!owner.walking;
    s.prevX = owner.x;
    s.prevY = owner.y;

    if (s.pose) {
      s.pose.age += dt;
      if (s.pose.age >= s.pose.duration) s.pose = null;
    }
    for (const [e, v] of s.vulns) if (!targetable(e) || v.until <= s.clock) s.vulns.delete(e);
    for (const k of Object.keys(s.cooldowns)) if (s.cooldowns[k] > 0) s.cooldowns[k] = Math.max(0, s.cooldowns[k] - dt);

    // Auto-cast scheduler
    const mClones = moveByMode(owner, 'naruto-clone-squad');
    if (mClones && s.cooldowns.clones <= 0) {
      const p = profile(owner, mClones);
      if (s.clones.length < p.maxClones && castClones(s, mClones)) { s.cooldowns.clones = p.cd; mClones.t = p.cd; }
      else s.cooldowns.clones = 0.45;
    }

    const mFuma = moveByMode(owner, 'naruto-shuriken-clone');
    if (mFuma && s.cooldowns.fuma <= 0) {
      const p = profile(owner, mFuma);
      if (castFuma(s, mFuma)) { s.cooldowns.fuma = p.cd; mFuma.t = p.cd; }
      else s.cooldowns.fuma = 0.3;
    }

    const mRas = moveByMode(owner, 'naruto-rasengan-rush');
    if (mRas && s.cooldowns.rasengan <= 0) {
      const p = profile(owner, mRas);
      if (castRasengan(s, mRas)) { s.cooldowns.rasengan = p.cd; mRas.t = p.cd; }
      else s.cooldowns.rasengan = 0.3;
    }

    const mSexy = moveByMode(owner, 'naruto-sexy-harem');
    if (mSexy && s.cooldowns.sexy <= 0) {
      const p = profile(owner, mSexy);
      if (castSexy(s, mSexy)) { s.cooldowns.sexy = p.cd; mSexy.t = p.cd; }
      else s.cooldowns.sexy = 0.4;
    }

    const mCloak = moveByMode(owner, 'naruto-kyuubi-cloak');
    if (mCloak) {
      syncPermanentCloak(s, mCloak, false);
      mCloak.t = 0;
    }

    const mBijuu = moveByMode(owner, 'naruto-bijuu-rasengan');
    if (mBijuu && s.cooldowns.bijuu <= 0) {
      const p = profile(owner, mBijuu);
      if (castBijuu(s, mBijuu)) { s.cooldowns.bijuu = p.cd; mBijuu.t = p.cd; }
      else s.cooldowns.bijuu = 0.45;
    }

    // Stage 3 Six Paths Sage Mode: auto-launch authored Truth-Seeking Balls!
    if (s.cloak.active && s.cloak.stage >= 3 && mCloak) {
      s.cloak.age += dt;
      s.cloak.orbT -= dt;
      if (s.cloak.orbT <= 0) {
        const p = profile(owner, mCloak);
        const targets = enemiesIn(owner.x, owner.y, 400).filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e)).slice(0, 3);
        if (targets.length) {
          s.cloak.orbT = 1.55;
          for (const tgt of targets) {
            const a = Math.atan2(tgt.y - owner.y, tgt.x - owner.x);
            s.truthOrbs.push({
              x: owner.x, y: owner.y - 30, vx: Math.cos(a) * 480, vy: Math.sin(a) * 480,
              target: tgt, dmg: p.orbDmg, m: mCloak, age: 0, maxAge: 0.9, hitSet: new Set(),
            });
          }
          // Shadow clones in Six Paths mode ALSO launch Truth-Seeking Balls!
          for (let ci = 0; ci < Math.min(3, s.clones.length); ci++) {
            const c = s.clones[ci];
            const ct = targets[ci % targets.length];
            const ca = Math.atan2(ct.y - c.y, ct.x - c.x);
            s.truthOrbs.push({
              x: c.x, y: c.y - 26, vx: Math.cos(ca) * 460, vy: Math.sin(ca) * 460,
              target: ct, dmg: p.orbDmg * 0.20, m: mCloak, age: 0, maxAge: 0.85, hitSet: new Set(),
            });
          }
        } else {
          s.cloak.orbT = 0.35;
        }
      }
    } else if (s.cloak.active) {
      s.cloak.age += dt;
    }

    // Update Truth-Seeking Balls (piercing dark-gold orbs)
    for (let i = s.truthOrbs.length - 1; i >= 0; i--) {
      const ob = s.truthOrbs[i];
      ob.age += dt;
      if (targetable(ob.target)) {
        const a = Math.atan2(ob.target.y - ob.y, ob.target.x - ob.x);
        ob.vx = ob.vx * 0.84 + Math.cos(a) * 480 * 0.16;
        ob.vy = ob.vy * 0.84 + Math.sin(a) * 480 * 0.16;
      }
      ob.x += ob.vx * dt;
      ob.y += ob.vy * dt;
      for (const e of enemiesIn(ob.x, ob.y, 32)) {
        if (ob.hitSet.has(e)) continue;
        ob.hitSet.add(e);
        deal(s, e, ob.dmg, 'fighting', 55, ob.x, ob.y, ob.m.id, '#fde047');
        spawnSpark(s, e.x, e.y, '#fde047', 4);
      }
      if (ob.age >= ob.maxAge || G.World?.projectileBlock?.(ob.x, ob.y, 4)) s.truthOrbs.splice(i, 1);
    }

    // Update Shadow Clones (calm fixed guard when idle, fast Naruto Barrage rush on enemies!)
    for (let i = s.clones.length - 1; i >= 0; i--) {
      const c = s.clones[i];
      c.age += dt;
      if (c.pose) { c.pose.age += dt; if (c.pose.age >= c.pose.duration) c.pose = null; }
      if (c.age >= c.ttl || c.hitsLeft <= 0) {
        spawnPoof(s, c.x, c.y, false);
        s.clones.splice(i, 1);
        continue;
      }
      const near = enemiesIn(c.x, c.y, 265).sort((a, b) => dist(c.x, c.y, a.x, a.y) - dist(c.x, c.y, b.x, b.y))[0];
      const chasing = !!(near && dist(owner.x, owner.y, near.x, near.y) <= 295);
      const tx = chasing ? near.x : owner.x + Math.cos(c.slotAngle) * 64;
      const ty = chasing ? near.y : owner.y + Math.sin(c.slotAngle) * 50;
      const d = dist(c.x, c.y, tx, ty);
      const spd = s.cloak.active ? 235 : 195;
      const startThr = chasing ? 26 : 34;
      const stopThr = chasing ? 18 : 10;
      const shouldMove = c.moving ? (d > stopThr) : (d > startThr);
      if (shouldMove) {
        const nx = (tx - c.x) / d, ny = (ty - c.y) / d;
        const step = Math.min(Math.max(0, d - stopThr), spd * dt);
        const cx2 = c.x + nx * step, cy2 = c.y + ny * step;
        if (!G.World?.isFree || G.World.isFree(cx2, cy2, 9, true)) {
          c.x = cx2; c.y = cy2;
          c.dir = G.Sprites?.dirFromAngle ? G.Sprites.dirFromAngle(Math.atan2(ny, nx)) : c.dir;
          c.moving = true;
        } else {
          c.moving = false;
        }
      } else {
        c.moving = false;
        if (!chasing && !c.pose && owner.anim) c.dir = owner.anim.dir;
      }
      magnetGems(s, c.x, c.y, 76);
      c.punchCd -= dt;
      if (c.punchCd <= 0 && near && dist(c.x, c.y, near.x, near.y) <= 52) {
        c.punchCd = c.punchRate;
        const aim = Math.atan2(near.y - c.y, near.x - c.x);
        c.pose = { kind: 'punch', age: 0, duration: 0.24, aim };
        const col = s.cloak.stage >= 2 ? '#fbbf24' : s.cloak.stage === 1 ? '#ff7a32' : '#7dd3fc';
        for (const e of enemiesIn(near.x, near.y, 50)) {
          deal(s, e, c.dmg, 'fighting', 14, c.x, c.y, mClones?.id || 'naruto-shadow-clones', col);
        }
        spawnSpark(s, near.x, near.y, col, 4);
        if (s.slashArcs.length < 24) {
          s.slashArcs.push({
            x: near.x, y: near.y - 16, angle: aim,
            age: 0, life: 0.22, col, r: 22 + (s.cloak.stage >= 2 ? 6 : 0),
          });
        }
      }
    }

    // Update Giant Fuma Shurikens -> Mid-Air Shadow Clone Split!
    for (let i = s.fumaShots.length - 1; i >= 0; i--) {
      const f = s.fumaShots[i];
      f.age += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      for (const e of enemiesIn(f.x, f.y, 32)) {
        if (f.hitSet.has(e)) continue;
        f.hitSet.add(e);
        deal(s, e, f.p.fumaDmg, 'steel', 45, f.x, f.y, f.m.id, '#cbd5e1');
        spawnSpark(s, e.x, e.y, '#e2e8f0', 4);
      }
      const blocked = G.World?.projectileBlock?.(f.x, f.y, 4);
      if (blocked || f.age >= f.splitAt) {
        // POOF! Split into a gleaming fan of piercing shurikens!
        spawnPoof(s, f.x, f.y, true);
        spawnSpark(s, f.x, f.y, s.cloak.stage >= 2 ? '#fde047' : '#e0f2fe', 8);
        if (s.splitRings.length < 16) {
          s.splitRings.push({
            x: f.x, y: f.y, age: 0, life: 0.34,
            col: s.cloak.stage >= 2 ? '#fde047' : '#bae6fd',
            large: !f.isClone,
          });
        }
        if (!f.isClone && G.FX?.dmgText) G.FX.dmgText(f.x, f.y - 28, '影分身手裏劍！', s.cloak.stage >= 2 ? '#fde047' : '#bae6fd');
        const n = f.p.splitCount;
        const arc = Math.min(1.55, 0.50 + n * 0.08);
        const bounces = G.NinjaToolBounce?.count?.(s.owner) || 0;
        for (let k = 0; k < n; k++) {
          const a = f.aim + (n === 1 ? 0 : (k / (n - 1) - 0.5) * arc);
          s.blades.push({
            kind: 'shuriken', m: f.m, dmg: f.p.bladeDmg, x: f.x, y: f.y,
            vx: Math.cos(a) * 290, vy: Math.sin(a) * 290,
            angle: a, age: 0, maxAge: 1.25, pierce: 3, bouncesLeft: bounces, hitSet: new Set(),
          });
        }
        playSfxThrottled(s, 'hit', 0.16);
        s.fumaShots.splice(i, 1);
      }
    }

    // Update Split Shurikens & Clone Kunai
    for (let i = s.blades.length - 1; i >= 0; i--) {
      const b = s.blades[i];
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      for (const e of enemiesIn(b.x, b.y, 24)) {
        if (b.hitSet.has(e)) continue;
        b.hitSet.add(e);
        deal(s, e, b.dmg, 'steel', 28, b.x, b.y, b.m.id, '#e2e8f0');
        spawnSpark(s, e.x, e.y, '#ffffff', 3);
        if (b.bouncesLeft > 0 && G.NinjaToolBounce?.nearest) {
          const next = G.NinjaToolBounce.nearest(e, b.hitSet, 185);
          if (next) {
            b.bouncesLeft--;
            const spd = Math.hypot(b.vx, b.vy) || 300;
            const na = Math.atan2(next.y - e.y, next.x - e.x);
            b.x = e.x; b.y = e.y;
            b.vx = Math.cos(na) * spd; b.vy = Math.sin(na) * spd;
            b.angle = na; b.age = Math.min(b.age, b.maxAge * 0.45);
            spawnSpark(s, e.x, e.y, '#67e8f9', 5);
            break;
          }
        }
        if (b.hitSet.size >= b.pierce) { b.age = b.maxAge; break; }
      }
      if (b.age >= b.maxAge || G.World?.projectileBlock?.(b.x, b.y, 3)) s.blades.splice(i, 1);
    }

    // Update Physical Charging Rasengans (with Planetary Mini-Orbs at Lv.5!)
    for (let i = s.rasengans.length - 1; i >= 0; i--) {
      const r = s.rasengans[i];
      r.age += dt;
      if (!r.launched) {
        const anchor = (r.src && s.clones.includes(r.src)) ? r.src : owner;
        r.x = anchor.x; r.y = anchor.y - 24;
        if (r.age >= r.delay) {
          r.launched = true;
          r.sx = anchor.x; r.sy = anchor.y - 24;
          const near = densestCluster(anchor, r.p.range, 110);
          r.tx = near ? near.x : anchor.x + Math.cos(r.aim) * 125;
          r.ty = near ? near.y : anchor.y + Math.sin(r.aim) * 125;
          r.stage = s.cloak.stage;
          if (!r.isClone) setPose(s, 'rasengan', 0.28, Math.atan2(r.ty - owner.y, r.tx - owner.x));
        }
        continue;
      }
      r.flyT += dt;
      const u = clamp(r.flyT / r.flyDur, 0, 1);
      r.x = r.sx + (r.tx - r.sx) * u;
      r.y = r.sy + (r.ty - r.sy) * u;
      // Sweep enemies along flight path
      const col = r.stage >= 2 ? '#fbbf24' : '#38bdf8';
      for (const e of enemiesIn(r.x, r.y, 44)) {
        if (r.hitSet.has(e)) continue;
        r.hitSet.add(e);
        deal(s, e, r.p.dmg * 0.45, 'fighting', 65, r.x, r.y, r.m.id, col);
      }
      if (u >= 1) {
        for (const e of enemiesIn(r.tx, r.ty, r.p.radius)) {
          if (clearPath(r.tx, r.ty, e.x, e.y, 1, e)) {
            deal(s, e, r.p.dmg, 'fighting', 165, r.tx, r.ty, r.m.id, col);
          }
        }
        spawnSpark(s, r.tx, r.ty, col, 10);
        spawnPoof(s, r.tx, r.ty, false);
        if (s.rasenganBursts.length < 18) {
          s.rasenganBursts.push({
            x: r.tx, y: r.ty, r: r.p.radius, age: 0, life: 0.44,
            col, stage: r.stage, planetary: !!r.p.planetary, isClone: !!r.isClone,
          });
        }
        if (r.idx === 0 && G.FX?.dmgText) G.FX.dmgText(r.tx, r.ty - 52, r.p.tierName + '！', col);
        playSfxThrottled(s, 'boom', 0.2);
        s.rasengans.splice(i, 1);
      }
    }

    // Update Sexy Jutsu (Owner-only)
    if (s.sexy) {
      const sx = s.sexy;
      sx.age += dt;
      sx.pulseT -= dt;
      if (sx.pulseT <= 0) {
        sx.pulseT = 0.65;
        spawnHearts(s, owner.x, owner.y, 5);
        for (const e of enemiesIn(owner.x, owner.y, sx.p.radius)) {
          if (!clearPath(owner.x, owner.y, e.x, e.y, 1, e)) continue;
          s.vulns.set(e, { bonus: sx.p.vulnBonus, until: s.clock + 5.0 });
          if (e.applySlow) e.applySlow(strong(e) ? 0.35 : 0.84, 1.0);
          deal(s, e, sx.p.pulseDmg, 'fairy', 12, owner.x, owner.y, sx.m.id, '#ff69b4');
        }
      }
      if (sx.age >= sx.ttl) {
        for (const e of enemiesIn(owner.x, owner.y, sx.p.radius * 1.1)) {
          if (clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
            deal(s, e, sx.p.burstDmg, 'fairy', 215, owner.x, owner.y, sx.m.id, '#ff3366');
            spawnBloodGeyser(s, e.x, e.y);
          }
        }
        spawnPoof(s, owner.x, owner.y, true);
        s.roarWaves.push({ x: owner.x, y: owner.y, r: sx.p.radius * 1.1, age: 0, life: 0.45, col: '#ff5ca8', stage: 0, isSave: false });
        if (G.FX?.dmgText) G.FX.dmgText(owner.x, owner.y - 62, '鼻血大噴發！', '#ff5ca8');
        playSfxThrottled(s, 'boom', 0.25);
        s.sexy = null;
      }
    }

    // Update Lv.7 Flying Colossal Bijuu Rasenshuriken -> Towering Skyward Chakra Pillar!
    for (let i = s.bijuuShots.length - 1; i >= 0; i--) {
      const b = s.bijuuShots[i];
      b.age += dt;
      const u = clamp(b.age / b.flyDur, 0, 1);
      b.x = b.sx + (b.tx - b.sx) * u;
      b.y = b.sy + (b.ty - b.sy) * u - Math.sin(u * Math.PI) * 55;
      // Strong vacuum pull at target point while flying in!
      for (const e of enemiesIn(b.tx, b.ty, b.p.pullRadius)) {
        if (strong(e)) continue;
        const d = dist(b.tx, b.ty, e.x, e.y);
        if (d > 18) {
          const pull = 220 * dt;
          const px = e.x + ((b.tx - e.x) / d) * pull;
          const py = e.y + ((b.ty - e.y) / d) * pull;
          if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
        }
      }
      if (u >= 1) {
        // Erupt Towering Skyward Chakra Pillar!
        const col = b.stage >= 2 ? '#fbbf24' : '#38bdf8';
        for (const e of enemiesIn(b.tx, b.ty, b.p.blastRadius)) {
          if (!clearPath(b.tx, b.ty, e.x, e.y, 1, e)) continue;
          const d = dist(b.tx, b.ty, e.x, e.y);
          deal(s, e, d <= b.p.blastRadius * 0.68 ? b.p.coreDmg : b.p.ringDmg, 'fighting', 280, b.tx, b.ty, b.m.id, col);
        }
        magnetGems(s, b.tx, b.ty, b.p.blastRadius * 1.2);
        s.pillars.push({ x: b.tx, y: b.ty, r: b.p.blastRadius, age: 0, life: 1.05, stage: b.stage, isClone: !!b.isClone });
        if (!b.isClone) s.darkSky = { age: 0, life: 0.72 };
        spawnPoof(s, b.tx, b.ty, true);
        spawnSpark(s, b.tx, b.ty, col, 16);
        playSfxThrottled(s, 'boom', 0.1);
        s.bijuuShots.splice(i, 1);
      }
    }

    for (let i = s.pillars.length - 1; i >= 0; i--) {
      s.pillars[i].age += dt;
      if (s.pillars[i].age >= s.pillars[i].life) s.pillars.splice(i, 1);
    }
    for (let i = s.rasenganBursts.length - 1; i >= 0; i--) {
      s.rasenganBursts[i].age += dt;
      if (s.rasenganBursts[i].age >= s.rasenganBursts[i].life) s.rasenganBursts.splice(i, 1);
    }
    for (let i = s.roarWaves.length - 1; i >= 0; i--) {
      s.roarWaves[i].age += dt;
      if (s.roarWaves[i].age >= s.roarWaves[i].life) s.roarWaves.splice(i, 1);
    }
    for (let i = s.slashArcs.length - 1; i >= 0; i--) {
      s.slashArcs[i].age += dt;
      if (s.slashArcs[i].age >= s.slashArcs[i].life) s.slashArcs.splice(i, 1);
    }
    for (let i = s.splitRings.length - 1; i >= 0; i--) {
      s.splitRings[i].age += dt;
      if (s.splitRings[i].age >= s.splitRings[i].life) s.splitRings.splice(i, 1);
    }
    if (s.darkSky) {
      s.darkSky.age += dt;
      if (s.darkSky.age >= s.darkSky.life) s.darkSky = null;
    }

    for (let i = s.particles.length - 1; i >= 0; i--) {
      const pt = s.particles[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'blood') pt.vy += 260 * dt;
      if (pt.age >= pt.life) s.particles.splice(i, 1);
    }
  }

  // --- Drawing (100% Authored Sprites + Tactile 2.5D Anime Accents) ---
  function drawGround(ctx, s) {
    const lowFx = (G.Settings?.fx ?? 1) <= 0;
    const owner = s.owner;

    // Subtle dark-sky contrast ONLY during Lv.7 Skyward Pillar eruption (like Deidara C3)
    if (s.darkSky) {
      const p = clamp(s.darkSky.age / s.darkSky.life, 0, 1);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#070b18';
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.36;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }

    // Permanent 3-Stage Nine-Tails / KCM2 / Six Paths 2.5D ground chakra aura under owner
    if (s.cloak.active && !s.sexy) {
      const stg = s.cloak.stage;
      const pulse = 0.5 + 0.5 * Math.sin(s.clock * 6.5);
      ctx.save();
      ctx.translate(owner.x, owner.y);
      if (stg === 1) {
        // Stage 1: Bubbling crimson-orange One-Tail chakra ring
        ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 26 + pulse * 3, 15 + pulse * 2, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -s.clock * 36;
        ctx.beginPath();
        ctx.ellipse(0, 0, 25 + pulse * 2, 14 + pulse * 1.4, 0, 0, TAU);
        ctx.stroke();
      } else if (stg === 2) {
        // Stage 2: Radiant Golden Kurama (KCM2) dual flow aura
        ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 29 + pulse * 3, 17 + pulse * 2, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.82)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 28, 16, 0, 0, TAU);
        ctx.stroke();
        if (!lowFx) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([10, 8]);
          ctx.lineDashOffset = s.clock * 48;
          ctx.beginPath();
          ctx.ellipse(0, 0, 34, 20, 0, 0, TAU);
          ctx.stroke();
        }
      } else {
        // Stage 3: Six Paths Sage Mode golden-black floating seal ring + 6 orbiting magatama glints
        ctx.fillStyle = 'rgba(253, 224, 71, 0.15)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 32 + pulse * 2.5, 19 + pulse * 1.5, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.88)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 31, 18, 0, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -s.clock * 40;
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 14, 0, 0, TAU);
        ctx.stroke();
        if (!lowFx) {
          for (let k = 0; k < 6; k++) {
            const a = s.clock * 2.2 + k * TAU / 6;
            const gx = Math.cos(a) * 34, gy = Math.sin(a) * 20;
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(gx, gy, 3.2, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // Sexy Jutsu pink 2.5D charm pulse aura matching actual charm radius
    if (s.sexy) {
      const sx = s.sexy;
      const wave = (sx.age * 1.35) % 1;
      const curR = sx.p.radius * (0.28 + wave * 0.72);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 105, 180, 0.08)';
      ctx.beginPath();
      ctx.ellipse(owner.x, owner.y, sx.p.radius, sx.p.radius * 0.65, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ff77b8';
      ctx.globalAlpha = (1 - wave) * 0.72;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(owner.x, owner.y, curR, curR * 0.65, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Evolution / Lethal-Save / Sexy-Finisher 2.5D shockwaves
    for (const rw of s.roarWaves) {
      const p = clamp(rw.age / rw.life, 0, 1);
      const ease = 1 - Math.pow(1 - p, 2.6);
      const curR = rw.r * ease;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = rw.col;
      ctx.lineWidth = (rw.isSave ? 7 : 4.5) * (1 - p * 0.55);
      ctx.beginPath();
      ctx.ellipse(rw.x, rw.y, curR, curR * 0.65, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = (1 - p) * 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(rw.x, rw.y, curR * 0.78, curR * 0.78 * 0.65, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Rasengan / Planetary Rasengan 2.5D impact shockwave rings + swirling wind slices
    for (const rb of s.rasenganBursts) {
      const p = clamp(rb.age / rb.life, 0, 1);
      const ease = 1 - Math.pow(1 - p, 2.4);
      const curR = rb.r * (0.25 + ease * 0.75);
      ctx.save();
      // Ground 2.5D blast fill & outer pressure ring
      ctx.fillStyle = rb.stage >= 2 ? 'rgba(251, 191, 36, 0.14)' : 'rgba(56, 189, 248, 0.14)';
      ctx.globalAlpha = (1 - p);
      ctx.beginPath();
      ctx.ellipse(rb.x, rb.y, curR, curR * 0.65, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rb.col;
      ctx.lineWidth = (rb.isClone ? 2.6 : 4.2) * (1 - p * 0.5);
      ctx.beginPath();
      ctx.ellipse(rb.x, rb.y, curR, curR * 0.65, 0, 0, TAU);
      ctx.stroke();
      // Rotating spiral wind-shear arcs inside the blast zone
      if (!lowFx) {
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = (1 - p) * 0.82;
        ctx.lineWidth = 2;
        const arcCount = rb.planetary ? 4 : 3;
        for (let k = 0; k < arcCount; k++) {
          const a0 = p * 7.5 + k * (TAU / arcCount);
          ctx.beginPath();
          ctx.ellipse(rb.x, rb.y, curR * 0.64, curR * 0.64 * 0.65, 0, a0, a0 + 1.15);
          ctx.stroke();
        }
      }
      // Core white flash on initial contact
      if (p < 0.35) {
        const fp = 1 - p / 0.35;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = fp * 0.75;
        ctx.beginPath();
        ctx.arc(rb.x, rb.y - 12, (rb.isClone ? 18 : 28) * (0.6 + (1 - fp) * 0.6), 0, TAU);
        ctx.fill();
      }
      // Lv.5 Planetary Rasengan: 3 orbiting satellite mini-bursts!
      if (rb.planetary && !rb.isClone) {
        for (let k = 0; k < 3; k++) {
          const a = p * 4.5 + k * (TAU / 3);
          const mx = rb.x + Math.cos(a) * (curR * 0.58);
          const my = rb.y + Math.sin(a) * (curR * 0.58 * 0.65);
          ctx.strokeStyle = rb.col;
          ctx.globalAlpha = (1 - p) * 0.78;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(mx, my, curR * 0.28, curR * 0.28 * 0.65, 0, 0, TAU);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Vacuum wind swirl at Lv.7 target landing zone (dual counter-rotating rings)
    for (const b of s.bijuuShots) {
      const p = clamp(b.age / b.flyDur, 0, 1);
      const col = b.stage >= 2 ? '#fbbf24' : '#38bdf8';
      ctx.save();
      ctx.globalAlpha = 0.45 + p * 0.38;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.8;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -s.clock * 145;
      const curR = b.p.pullRadius * (1 - p * 0.35);
      ctx.beginPath();
      ctx.ellipse(b.tx, b.ty, curR, curR * 0.66, 0, 0, TAU);
      ctx.stroke();
      if (!lowFx) {
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.35 + p * 0.35;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([8, 12]);
        ctx.lineDashOffset = s.clock * 110;
        ctx.beginPath();
        ctx.ellipse(b.tx, b.ty, curR * 0.62, curR * 0.62 * 0.66, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Lv.7 Skyward Pillar 2.5D ground shockwave rings matching actual blastRadius
    for (const pl of s.pillars) {
      const p = clamp(pl.age / pl.life, 0, 1);
      const ease = 1 - Math.pow(1 - p, 2.5);
      const curR = pl.r * (0.22 + ease * 0.78);
      const col = pl.stage >= 2 ? '#fbbf24' : '#38bdf8';
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.82;
      ctx.strokeStyle = col;
      ctx.lineWidth = (pl.isClone ? 3.2 : 5.5) * (1 - p * 0.5);
      ctx.beginPath();
      ctx.ellipse(pl.x, pl.y, curR, curR * 0.65, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = (1 - p) * 0.68;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(pl.x, pl.y, curR * 0.72, curR * 0.72 * 0.65, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawActorsAndVfx(ctx, s) {
    // 1. Shadow Clones (using unified NarutoArt + matching 3-stage forms!)
    for (const c of s.clones) {
      ctx.save();
      ctx.fillStyle = s.cloak.stage >= 2 ? 'rgba(251,191,36,0.28)' : s.cloak.stage === 1 ? 'rgba(255,70,30,0.28)' : 'rgba(56,189,248,0.25)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 15, 7, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (G.NarutoArt?.loaded) {
        const stName = c.moving ? 'walk' : (c.pose ? 'cast' : 'idle');
        G.NarutoArt.draw(ctx, { x: c.x, y: c.y, anim: { dir: c.dir } }, {
          x: c.x, y: c.y, height: 60, state: stName, time: s.clock + c.id * 0.21,
          dir: c.dir, pose: c.pose, alpha: 0.92, cloakStage: s.cloak.stage, isClone: true,
        });
      }
    }

    // 2. Owner-only Naruko during Sexy Jutsu (high-quality smooth rendering)
    if (s.sexy && narukoReady) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const h = 64, w = h * (narukoImg.naturalWidth / narukoImg.naturalHeight);
      const bob = Math.sin(s.clock * 11) * 2.2;
      ctx.drawImage(narukoImg, Math.round(s.owner.x - w / 2), Math.round(s.owner.y - h + bob), Math.round(w), Math.round(h));
      ctx.restore();
    }

    // 3. Giant Fuma Shurikens & Split Blades (High-Contrast Crisp Steel + Wind Trails!)
    const bladeGlow = s.cloak.stage >= 2 ? '#fde047' : s.cloak.stage === 1 ? '#fb923c' : '#7dd3fc';
    for (const f of s.fumaShots) {
      const ang = Math.atan2(f.vy, f.vx);
      ctx.save();
      ctx.strokeStyle = bladeGlow;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(f.x - Math.cos(ang) * 44, f.y - Math.sin(ang) * 44);
      ctx.lineTo(f.x, f.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 34, f.age * 14, f.age * 14 + Math.PI * 1.35);
      ctx.stroke();
      ctx.restore();
      G.NarutoArt?.drawProp(ctx, 'fumaShuriken', f.x, f.y, { size: 84, rotation: f.age * 7.5, smooth: true });
    }
    for (const b of s.blades) {
      const len = b.kind === 'kunai' ? 32 : 42;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = bladeGlow;
      ctx.lineWidth = b.kind === 'kunai' ? 3.5 : 5.5;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(b.x - Math.cos(b.angle) * len, b.y - Math.sin(b.angle) * len);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = b.kind === 'kunai' ? 1.5 : 2.2;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(b.x - Math.cos(b.angle) * (len * 0.7), b.y - Math.sin(b.angle) * (len * 0.7));
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
      if (b.kind === 'kunai') {
        G.NarutoArt?.drawProp(ctx, 'kunai', b.x, b.y, { size: 42, rotation: b.angle, smooth: true });
      } else {
        G.NarutoArt?.drawProp(ctx, 'fumaShuriken', b.x, b.y, { size: 48, rotation: b.age * 7, smooth: true });
      }
    }

    // 4. Physical Charging Rasengan & Planetary Rasengan Orbs (Authored Prop!)
    for (const r of s.rasengans) {
      const propKey = r.stage >= 2 ? 'goldRasengan' : 'rasengan';
      if (!r.launched) {
        // Show growing Rasengan charging in Naruto's hand before launch!
        const chargeP = clamp(r.age / Math.max(0.05, r.delay), 0, 1);
        G.NarutoArt?.drawProp(ctx, propKey, r.x + Math.cos(r.aim) * 18, r.y + Math.sin(r.aim) * 12, {
          size: Math.max(22, r.p.orbSize * (0.45 + chargeP * 0.5)),
          rotation: s.clock * 14,
          smooth: true,
        });
        continue;
      }
      ctx.save();
      ctx.strokeStyle = r.stage >= 2 ? '#fde047' : '#7dd3fc';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(r.sx + (r.x - r.sx) * 0.55, r.sy + (r.y - r.sy) * 0.55);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
      ctx.restore();
      G.NarutoArt?.drawProp(ctx, propKey, r.x, r.y, { size: r.p.orbSize + 8, rotation: s.clock * 12, smooth: true });
      if (r.p.planetary) {
        // Lv.5 Planetary Rasengan: 3 mini-Rasengan moons orbiting the main orb!
        for (let k = 0; k < 3; k++) {
          const a = s.clock * 9 + k * TAU / 3;
          G.NarutoArt?.drawProp(ctx, propKey, r.x + Math.cos(a) * 42, r.y + Math.sin(a) * 32, { size: 32, rotation: -s.clock * 14, smooth: true });
        }
      }
    }

    // 5. Stage 3 Six Paths Homing Truth-Seeking Balls (Authored Prop!)
    for (const ob of s.truthOrbs) {
      G.NarutoArt?.drawProp(ctx, 'truthOrb', ob.x, ob.y, { size: 30, rotation: ob.age * 10 });
    }

    // 6. Lv.7 Flying Colossal Bijuu / Wind Rasenshuriken (Authored Prop + Wind-Vortex Trail!)
    for (const b of s.bijuuShots) {
      const p = clamp(b.age / b.flyDur, 0, 1);
      const propKey = b.stage >= 2 ? 'bijuuShuriken' : 'rasenshuriken';
      const ang = Math.atan2(b.ty - b.sy, b.tx - b.sx);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = b.stage >= 2 ? '#fbbf24' : '#7dd3fc';
      ctx.lineWidth = 10 + p * 8;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.moveTo(b.x - Math.cos(ang) * 75, b.y - Math.sin(ang) * 55);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 44 + p * 26, b.age * 16, b.age * 16 + Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
      G.NarutoArt?.drawProp(ctx, propKey, b.x, b.y, { size: 78 + p * 56, rotation: b.age * 18, smooth: true });
    }

    // 7. Lv.7 Towering Manga-Style Skyward Chakra Pillar (Authored Prop + Luminous Core Beam!)
    for (const pl of s.pillars) {
      const p = clamp(pl.age / pl.life, 0, 1);
      const grow = Math.min(1, p * 5.5);
      const fade = p > 0.55 ? (1 - (p - 0.55) / 0.45) : 1;
      // Soft luminous outer beam behind authored pillar for extra anime height & presence
      ctx.save();
      const beamW = (pl.isClone ? 38 : 58) * (0.75 + grow * 0.4) * (0.85 + (1 - fade) * 0.25);
      const beamH = (pl.isClone ? 280 : 420) * (0.35 + grow * 0.65);
      ctx.globalAlpha = fade * 0.32;
      ctx.fillStyle = pl.stage >= 2 ? '#fde047' : '#38bdf8';
      ctx.fillRect(pl.x - beamW * 0.72, pl.y - beamH, beamW * 1.44, beamH + 8);
      ctx.globalAlpha = fade * 0.58;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pl.x - beamW * 0.26, pl.y - beamH, beamW * 0.52, beamH + 4);
      ctx.restore();
      G.NarutoArt?.drawProp(ctx, 'chakraPillar', pl.x, pl.y + 12, {
        size: pl.isClone ? 185 : 260,
        scaleX: (0.7 + grow * 0.55) * (0.85 + (1 - fade) * 0.25),
        scaleY: 0.4 + grow * 1.45,
        alpha: fade * 0.96,
        smooth: true,
      });
    }

    // 7b. Naruto Barrage Clone Impact Slash Arcs & Shuriken Shadow Clone Mid-Air Split Glints
    for (const sa of s.slashArcs) {
      const p = clamp(sa.age / sa.life, 0, 1);
      ctx.save();
      ctx.translate(sa.x, sa.y);
      ctx.rotate(sa.angle);
      ctx.globalAlpha = (1 - p) * 0.92;
      ctx.strokeStyle = sa.col;
      ctx.lineWidth = 4.5 * (1 - p * 0.55);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, sa.r * (0.7 + p * 0.45), -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, sa.r * (0.62 + p * 0.45), -0.75, 0.75);
      ctx.stroke();
      ctx.restore();
    }
    for (const sr of s.splitRings) {
      const p = clamp(sr.age / sr.life, 0, 1);
      const rad = (sr.large ? 44 : 28) * (0.35 + p * 0.85);
      ctx.save();
      ctx.translate(sr.x, sr.y);
      ctx.globalAlpha = (1 - p) * 0.88;
      ctx.strokeStyle = sr.col;
      ctx.lineWidth = (sr.large ? 3.5 : 2.2) * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, TAU);
      ctx.stroke();
      // Crisp 4-point steel cross glint at split center
      const glint = (sr.large ? 26 : 16) * (1 - p * 0.65);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-glint, 0); ctx.lineTo(glint, 0);
      ctx.moveTo(0, -glint); ctx.lineTo(0, glint);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Crisp Particles (Puffy white smoke, hearts, crimson jets, sparks)
    for (const pt of s.particles) {
      const p = clamp(pt.age / pt.life, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = pt.color;
      if (pt.kind === 'heart') {
        const sz = pt.r;
        ctx.beginPath();
        ctx.arc(pt.x - sz * 0.45, pt.y, sz * 0.55, 0, TAU);
        ctx.arc(pt.x + sz * 0.45, pt.y, sz * 0.55, 0, TAU);
        ctx.lineTo(pt.x, pt.y + sz * 1.25);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (pt.kind === 'smoke' ? (0.7 + p * 0.75) : 1), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // --- Combat Hooks ---
  const prevTick = C.tick;
  C.tick = function (dt, owner, ...args) {
    const res = prevTick.call(this, dt, owner, ...args);
    if (G.Game.state === 'playing' && valid(owner) && !owner.frozen && Number.isFinite(dt) && dt > 0) {
      updateState(getState(owner), dt);
    }
    return res;
  };

  const prevClear = C.clearFields;
  C.clearFields = function (owner) {
    clear(owner);
    return prevClear.call(this, owner);
  };

  const prevDrawGround = C.drawGroundFields;
  C.drawGroundFields = function (ctx) {
    for (const s of states.values()) if (stateLegal(s)) drawGround(ctx, s);
    return prevDrawGround.call(this, ctx);
  };

  const prevDrawAir = C.drawAirFields;
  C.drawAirFields = function (ctx) {
    const res = prevDrawAir.call(this, ctx);
    for (const s of states.values()) if (stateLegal(s)) drawActorsAndVfx(ctx, s);
    return res;
  };

  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('naruto-clone-squad', (player, move) => ({ 影分身上限: profile(player, move).maxClones }));
    G.JujutsuGrowth.registerQuantityConsumer('naruto-shuriken-clone', (player, move) => ({ 分裂手裏劍數: profile(player, move).splitCount }));
    G.JujutsuGrowth.registerQuantityConsumer('naruto-rasengan-rush', (player, move) => ({ 螺旋丸連發: profile(player, move).bursts }));
  }

  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        if (s.cloak.active && s.cloak.dr > 0) dmg = dmg * (1 - s.cloak.dr);
        const mCloak = moveByMode(this, 'naruto-kyuubi-cloak');
        if (mCloak && !s.cloak.saveUsed && rank(mCloak) >= 3 && this.hp - dmg <= 0) {
          s.cloak.saveUsed = true;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.38));
          syncPermanentCloak(s, mCloak, true);
          return;
        }
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoRework = {
    dex: DEX,
    MODES,
    supports,
    profile,
    stateFor,
    clear,
    activeFor: owner => stateFor(owner)?.pose || null,
    isNaruko: owner => !!stateFor(owner)?.sexy,
    isCloakActive: owner => !!stateFor(owner)?.cloak?.active,
  };
})();
