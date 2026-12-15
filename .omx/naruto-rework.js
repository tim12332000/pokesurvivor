/* Naruto Uzumaki (dex 30001) Rework v2 — Progressive Lv.1->Lv.7 Kit matching Deidara's polish & dopamine pacing.
 * - Lv.1 Multi Shadow Clones: 2..6 (+Q up to 10) clones using unified NarutoArt, smooth punch DPS, mimic & harem synergy.
 * - Lv.2 Sexy / Harem Jutsu: Naruko transformation + clone rush + charm slow + vulnerability debuff (+25%..+48%) + nosebleed launch.
 * - Lv.3 Rasengan Rush: Progressive tier scaling (Standard -> Twin -> Odama -> Twin Odama -> Ultra Odama) dash burst.
 * - Lv.4 Wind Release: Rasenshuriken: Homing/targeted wind shuriken expanding into multi-tick vortex dome (turns orange in Kyuubi mode).
 * - Lv.5 Summoning: Gamabunta: Colossal toad drop + Toad Oil Flame Bullet sweep (moved from Lv.12 -> Lv.5).
 * - Lv.6 Nine-Tails Chakra Cloak: Auto-cycling Kyuubi amplification (+45%..+95% all skill dmg, +28% spd, 30% DR) + Lv.3 once-per-run lethal save.
 * - Lv.7 Sage Art: Tailed Beast Ultra-Big Ball Rasengan: Gravity vortex pull + colossal screen-clearing finisher + residual storm.
 */
(() => {
  'use strict';
  if (G.NarutoRework) return;

  const C = G.Combat;
  const DEX = 30001;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'naruto-clone-squad',
    'naruto-sexy-harem',
    'naruto-rasengan-rush',
    'naruto-rasenshuriken-v2',
    'naruto-toad-gamabunta',
    'naruto-kyuubi-cloak',
    'naruto-bijuu-rasengan',
  ]);

  const states = new Map();
  let serial = 0;

  // Dedicated anime-proportion cute Naruko pixel sprite for Sexy Jutsu (owner-only)
  const narukoImg = new Image();
  let narukoReady = false;
  narukoImg.onload = () => { narukoReady = narukoImg.naturalWidth > 0 && narukoImg.naturalHeight > 0; };
  narukoImg.src = 'art-review/naruto-sexy-jutsu/naruko-sprite.png?v=naruko20261215match';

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
        owner,
        world: G.World,
        epoch: epoch(),
        clock: 0,
        prevX: owner.x,
        prevY: owner.y,
        moving: false,
        cooldowns: { clones: 0.25, sexy: 1.4, rasengan: 0.9, shuriken: 1.8, toad: 2.5, cloak: 1.2, bijuu: 4.0 },
        pose: null,
        clones: [],
        sexy: null,         // Active Naruko transformation state
        vulns: new Map(),   // enemy -> { bonus, until }
        rasengans: [],      // Flying Rasengan orbs rushing from Naruto to target cluster
        shurikens: [],      // Flying Rasenshurikens
        domes: [],          // Expanding Rasenshuriken vortex domes
        bijuuDrops: [],     // Lv.7 Gravity pull + Ultra-Big Ball / Bijuu Rasengan
        storms: [],         // Residual chakra vortex zones
        blasts: [],         // Visual shockwaves & callouts
        particles: [],      // Smoke poofs, hearts, crimson blood jets, chakra motes
        cloak: { active: false, stage: 0, lastLvl: 0, age: 0, pulseT: 0, orbT: 0, dmgMul: 1, dr: 0, saveUsed: false },
        truthOrbs: [],      // Stage 3 Six Paths Truth-Seeking Ball homing shots
        cloakSpeedApplied: 0,
        invulnUntil: 0,
        screenFlash: null,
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
      const maxClones = Math.min(10, 2 + L + Math.floor((Q + 1) / 2)); // Lv1..5 => 3..7 (+Q up to 10)
      return {
        kind: 'clones', L, Q,
        maxClones,
        spawnBatch: Math.min(3, 2 + (L >= 4 || Q >= 3 ? 1 : 0)),
        cd: Math.max(2.0, (3.6 - (L - 1) * 0.15) * cdMul),
        dmg: [38, 46, 56, 68, 82][L - 1] * atk,
        punchCd: Math.max(0.68, 0.94 - (L - 1) * 0.04),
        duration: 20,
        hitsToDismiss: 5 + (L >= 4 ? 2 : 0),
        range: 255,
      };
    }
    if (mode === 'naruto-sexy-harem') {
      return {
        kind: 'sexy', L, Q,
        cd: Math.max(6.2, (12.0 - (L - 1) * 0.45) * cdMul),
        radius: [175, 198, 222, 246, 272][L - 1],
        duration: [2.4, 2.7, 3.0, 3.3, 3.6][L - 1],
        pulseDmg: [30, 38, 48, 60, 74][L - 1] * atk,
        burstDmg: [135, 170, 215, 270, 335][L - 1] * atk,
        vulnBonus: [0.30, 0.35, 0.42, 0.48, 0.56][L - 1],
        haremCap: Math.min(10, 3 + L + Math.floor(Q / 2)),
        range: 310,
      };
    }
    if (mode === 'naruto-rasengan-rush') {
      const baseBursts = [1, 2, 2, 3, 3][L - 1];
      const bursts = Math.min(5, baseBursts + Math.floor(Q / 2));
      const tierNames = ['螺旋丸', '雙連螺旋丸', '大玉螺旋丸', '大玉螺旋連彈', '超大玉螺旋丸'];
      return {
        kind: 'rasengan', L, Q,
        bursts,
        tierName: tierNames[L - 1],
        cd: Math.max(4.0, (7.4 - (L - 1) * 0.30) * cdMul),
        dmg: [130, 160, 198, 245, 300][L - 1] * atk,
        radius: [120, 136, 155, 175, 198][L - 1],
        orbSize: [18, 22, 28, 32, 38][L - 1],
        range: 330,
      };
    }
    if (mode === 'naruto-rasenshuriken-v2') {
      const count = Math.min(3, 1 + Math.floor((Q + (L >= 5 ? 1 : 0)) / 2));
      return {
        kind: 'shuriken', L, Q,
        count,
        cd: Math.max(5.2, (9.8 - (L - 1) * 0.38) * cdMul),
        dmg: [195, 248, 312, 390, 485][L - 1] * atk,
        radius: [142, 162, 182, 202, 224][L - 1],
        projSize: [15, 18, 21, 24, 28][L - 1],
        speed: 380,
        range: 460,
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
      // Permanent 3-stage evolution: Lv.1-2 Stage 1 (Red One-Tail) -> Lv.3-4 Stage 2 (Gold Kurama KCM2) -> Lv.5 Stage 3 (Six Paths Sage Mode + 9 Truth-Seeking Balls)
      const stage = L >= 5 ? 3 : L >= 3 ? 2 : 1;
      const stageNames = ['九尾查克拉外衣・紅蓮', '九喇嘛模式・金色查克拉', '六道仙人模式'];
      return {
        kind: 'cloak', L, Q, stage,
        stageName: stageNames[stage - 1],
        cd: 0,
        dmgMul: [1.35, 1.48, 1.65, 1.82, 2.05][L - 1],
        speedBonus: [0.16, 0.20, 0.25, 0.30, 0.35][L - 1],
        dr: [0.14, 0.18, 0.22, 0.26, 0.30][L - 1],
        roarDmg: [190, 240, 310, 390, 500][L - 1] * atk,
        pulseDmg: [45, 58, 76, 98, 125][L - 1] * atk,
        orbDmg: [0, 0, 0, 0, 145][L - 1] * atk,
        roarRadius: [220, 245, 275, 305, 345][L - 1],
        unlocksSave: L >= 3,
      };
    }
    // Lv.7 naruto-bijuu-rasengan
    return {
      kind: 'bijuu', L, Q,
      cd: Math.max(15.5, (24.5 - (L - 1) * 0.75) * cdMul),
      pullRadius: [395, 430, 465, 500, 540][L - 1],
      blastRadius: [405, 442, 480, 518, 558][L - 1],
      coreDmg: [1280, 1660, 2120, 2680, 3380][L - 1] * atk,
      ringDmg: [680, 880, 1120, 1420, 1800][L - 1] * atk,
      stormTickDmg: [65, 84, 108, 138, 175][L - 1] * atk,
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
    const cap = (G.Settings?.fx ?? 1) <= 0 ? 110 : 280;
    if (s.particles.length >= cap) s.particles.shift();
    s.particles.push(p);
  }

  function spawnPoof(s, x, y, large = false) {
    const n = (G.Settings?.fx ?? 1) <= 0 ? 5 : (large ? 12 : 8);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.4;
      const spd = (large ? 32 : 20) + Math.random() * 38;
      pushParticle(s, {
        kind: 'smoke', x: x + Math.cos(a) * 6, y: y - 18 + Math.sin(a) * 6,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.6 - 14,
        r: (large ? 10 : 7) + Math.random() * 6, age: 0, life: 0.36 + Math.random() * 0.18,
        color: i % 3 === 0 ? '#e2e8f0' : '#ffffff',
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
        r: 4 + Math.random() * 2, age: 0, life: 0.72 + Math.random() * 0.25,
        color: i % 2 ? '#ff5ca8' : '#ffb3d9',
      });
    }
  }

  function spawnBloodGeyser(s, x, y) {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pushParticle(s, {
        kind: 'blood', x: x + side * 4, y: y - 22,
        vx: side * (22 + Math.random() * 32), vy: -(75 + Math.random() * 55),
        r: 3 + Math.random() * 2.5, age: 0, life: 0.52 + Math.random() * 0.2,
        color: i % 2 ? '#dc2626' : '#f87171',
      });
    }
  }

  function setPose(s, kind, phase, duration, aim) {
    s.pose = { kind, phase, age: 0, phaseAge: 0, duration, phaseDuration: duration, aim, moving: s.moving };
  }

  function deal(s, enemy, rawDmg, type, knock, srcX, srcY, moveId, color = '#38bdf8') {
    if (!stateLegal(s) || !targetable(enemy)) return 0;
    const owner = s.owner;
    const cloakMul = s.cloak.active ? s.cloak.dmgMul : 1;
    const v = s.vulns.get(enemy);
    const vulnMul = (v && v.until > s.clock) ? (1 + v.bonus) : 1;
    const typeK = G.Types?.mult ? G.Types.mult(type, enemy.types) : 1;
    const weatherK = G.Weather?.mult ? G.Weather.mult(type) : 1;
    const crit = owner.critChance > 0 && Math.random() < owner.critChance;
    const dmg = rawDmg * cloakMul * vulnMul * typeK * weatherK * (crit ? 1.5 : 1);
    const dx = enemy.x - srcX, dy = enemy.y - srcY;
    const k = strong(enemy) ? Math.min(24, knock * 0.25) : knock;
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
      if (dist(cx, cy, g.x, g.y) <= r) {
        g.magnet = true;
        g.target = s.owner;
      }
    }
  }

  // --- Skill 1: Multi Shadow Clones ---
  function castClones(s, m) {
    const p = profile(s.owner, m);
    if (s.clones.length >= p.maxClones) return false;
    let spawned = 0;
    for (let i = 0; i < p.spawnBatch && s.clones.length < p.maxClones; i++) {
      const idx = s.clones.length;
      const angle = (idx * 2.399963) + s.clock * 0.7;
      let sx = s.owner.x + Math.cos(angle) * 62;
      let sy = s.owner.y + Math.sin(angle) * 52;
      if (G.World?.isFree && !G.World.isFree(sx, sy, 10, true)) { sx = s.owner.x; sy = s.owner.y; }
      s.clones.push({
        id: ++serial, x: sx, y: sy, vx: 0, vy: 0, dir: s.owner.anim?.dir ?? 0,
        age: 0, ttl: p.duration, hitsLeft: p.hitsToDismiss,
        punchCd: 0.25 + idx * 0.08, punchRate: p.punchCd, dmg: p.dmg,
        moving: false, pose: null, hurtFlash: 0,
      });
      spawnPoof(s, sx, sy, false);
      spawned++;
    }
    if (spawned) {
      setPose(s, 'clone', 'seal', 0.34, s.owner.anim?.dir ?? 0);
      playSfxThrottled(s, 'hit', 0.35);
      return true;
    }
    return false;
  }

  // --- Skill 2: Sexy Jutsu (Owner-only) ---
  function castSexy(s, m) {
    if (s.sexy) return false;
    const p = profile(s.owner, m);
    const target = densestCluster(s.owner, p.range, 160);
    if (!target) return false;
    s.sexy = {
      m, p, age: 0, ttl: p.duration, pulseT: 0.15,
    };
    spawnPoof(s, s.owner.x, s.owner.y, true);
    spawnHearts(s, s.owner.x, s.owner.y, 7);
    if (G.FX?.dmgText) {
      G.FX.dmgText(s.owner.x, s.owner.y - 68, '色誘之術！', '#ff77b8');
    }
    playSfxThrottled(s, 'level', 0.5);
    return true;
  }

  // --- Skill 3: Rasengan Rush (Visible spinning Rasengan orb flying from Naruto to target!) ---
  function castRasengan(s, m) {
    const p = profile(s.owner, m);
    const target = densestCluster(s.owner, p.range, 120);
    if (!target) return false;
    const aim = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    setPose(s, 'rasengan', 'charge', 0.36, aim);
    for (let i = 0; i < p.bursts; i++) {
      s.rasengans.push({
        id: ++serial, m, p, delay: 0.10 + i * 0.22, age: 0, launched: false,
        x: s.owner.x, y: s.owner.y - 24, sx: s.owner.x, sy: s.owner.y - 24,
        tx: target.x, ty: target.y, flyT: 0, flyDur: 0.24,
        aim, idx: i, stage: s.cloak.stage,
      });
    }
    s.invulnUntil = Math.max(s.invulnUntil, s.clock + 0.18);
    return true;
  }

  // --- Skill 4: Rasenshuriken ---
  function castShuriken(s, m) {
    const p = profile(s.owner, m);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range).filter(e => clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e));
    if (!list.length) return false;
    const main = densestCluster(s.owner, p.range, 150) || list[0];
    const baseAim = Math.atan2(main.y - s.owner.y, main.x - s.owner.x);
    setPose(s, 'shuriken', 'throw', 0.42, baseAim);
    for (let i = 0; i < p.count; i++) {
      const spread = p.count === 1 ? 0 : (i - (p.count - 1) / 2) * 0.34;
      const a = baseAim + spread;
      const tx = i === 0 ? main.x : s.owner.x + Math.cos(a) * Math.min(p.range * 0.85, dist(s.owner.x, s.owner.y, main.x, main.y) + 40);
      const ty = i === 0 ? main.y : s.owner.y + Math.sin(a) * Math.min(p.range * 0.85, dist(s.owner.x, s.owner.y, main.x, main.y) + 40);
      s.shurikens.push({
        id: ++serial, m, p, x: s.owner.x, y: s.owner.y - 22,
        vx: Math.cos(a) * p.speed, vy: Math.sin(a) * p.speed,
        tx, ty, age: 0, maxAge: 1.25, cloak: s.cloak.active, mini: false,
      });
    }
    // Up to 2 living shadow clones mimic smaller Rasenshurikens!
    const mimics = Math.min(2, s.clones.length);
    for (let i = 0; i < mimics; i++) {
      const c = s.clones[i];
      const a = Math.atan2(main.y - c.y, main.x - c.x);
      c.pose = { kind: 'shuriken', phase: 'throw', age: 0, phaseAge: 0, duration: 0.36, phaseDuration: 0.36, aim: a };
      s.shurikens.push({
        id: ++serial, m, p: { ...p, dmg: p.dmg * 0.38, radius: p.radius * 0.65, projSize: p.projSize * 0.72 },
        x: c.x, y: c.y - 20, vx: Math.cos(a) * (p.speed * 0.95), vy: Math.sin(a) * (p.speed * 0.95),
        tx: main.x, ty: main.y, age: 0, maxAge: 1.0, cloak: s.cloak.active, mini: true,
      });
    }
    playSfxThrottled(s, 'shoot', 0.25);
    return true;
  }

  // --- Skill 5: Gamabunta Summon ---
  function castToad(s, m) {
    if (!G.NarutoSummoning?.canCast) return false;
    const p = profile(s.owner, m);
    const boostedMove = {
      ...m,
      dmg: p.dmg / Math.max(0.1, s.owner.atk || 1) * (s.cloak.active ? s.cloak.dmgMul : 1),
      range: p.range,
      radius: p.radius,
    };
    if (!G.NarutoSummoning.canCast(s.owner, boostedMove)) return false;
    const ok = G.NarutoSummoning.cast(s.owner, boostedMove);
    if (ok) {
      setPose(s, 'toad', 'summon', 0.55, s.owner.anim?.dir ?? 0);
      playSfxThrottled(s, 'boom', 0.4);
    }
    return ok;
  }

  // --- Skill 6: Permanent 3-Stage Nine-Tails -> Golden Kurama -> Six Paths Sage Mode ---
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
    // Trigger dramatic evolution shockwave when first learned, when advancing to a higher stage, or on lethal save!
    if (isSave || prevStage < p.stage || prevLvl === 0) {
      setPose(s, 'cloak', 'shout', 0.5, s.owner.anim?.dir ?? 0);
      const r = isSave ? p.roarRadius * 1.45 : p.roarRadius;
      const roarD = isSave ? p.roarDmg * 2.2 : p.roarDmg;
      const col = p.stage >= 3 ? '#fde047' : p.stage === 2 ? '#fbbf24' : '#ff5232';
      for (const e of enemiesIn(s.owner.x, s.owner.y, r)) {
        if (clearPath(s.owner.x, s.owner.y, e.x, e.y, 1, e)) {
          deal(s, e, roarD, 'fighting', isSave ? 260 : 155, s.owner.x, s.owner.y, m.id, col);
        }
      }
      const label = isSave ? '九喇嘛暴走！！' : (p.stage === 3 ? '進化・六道仙人模式！！' : p.stage === 2 ? '進化・金色九喇嘛模式！' : '常駐・九尾查克拉外衣！');
      s.blasts.push({ x: s.owner.x, y: s.owner.y, r, age: 0, life: 0.62, kind: p.stage >= 2 ? 'gold-kyuubi' : 'kyuubi', label });
      if (isSave || p.stage >= 2) {
        s.screenFlash = { age: 0, life: 0.55, color: p.stage >= 3 ? '#fef08a' : p.stage === 2 ? '#f59e0b' : '#ff381f' };
      }
      if (isSave) s.invulnUntil = Math.max(s.invulnUntil, s.clock + 2.4);
      playSfxThrottled(s, 'boom', 0.25);
    }
    return true;
  }

  // --- Skill 7: Sage Art: Tailed Beast Ultra-Big Ball Rasengan (Dopamine Finisher!) ---
  function castBijuu(s, m) {
    const p = profile(s.owner, m);
    const target = densestCluster(s.owner, p.range, 210);
    if (!target) return false;
    const tx = target.x, ty = target.y;
    const aim = Math.atan2(ty - s.owner.y, tx - s.owner.x);
    setPose(s, 'bijuu', 'summon', 0.85, aim);
    s.invulnUntil = Math.max(s.invulnUntil, s.clock + 0.95);
    s.bijuuDrops.push({
      id: ++serial, m, p, x: tx, y: ty, age: 0, chargeTime: 0.82,
      detonated: false, cloak: s.cloak.active,
    });
    if (G.FX?.dmgText) {
      G.FX.dmgText(tx, ty - 110, s.cloak.active ? '尾獸玉・螺旋手裏劍！！' : '仙法・尾獸超大玉螺旋丸！！', s.cloak.active ? '#ff6b35' : '#38bdf8');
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
      s.pose.phaseAge += dt;
      s.pose.moving = s.moving;
      if (s.pose.age >= s.pose.duration) s.pose = null;
    }

    // Prune expired vulns
    for (const [e, v] of s.vulns) {
      if (!targetable(e) || v.until <= s.clock) s.vulns.delete(e);
    }

    // Cooldown tick & auto-cast scheduler
    for (const k of Object.keys(s.cooldowns)) {
      if (s.cooldowns[k] > 0) s.cooldowns[k] = Math.max(0, s.cooldowns[k] - dt);
    }

    const mClones = moveByMode(owner, 'naruto-clone-squad');
    if (mClones && s.cooldowns.clones <= 0) {
      const p = profile(owner, mClones);
      if (s.clones.length < p.maxClones && castClones(s, mClones)) {
        s.cooldowns.clones = p.cd;
        mClones.t = p.cd;
      } else {
        s.cooldowns.clones = 0.45;
      }
    }

    const mSexy = moveByMode(owner, 'naruto-sexy-harem');
    if (mSexy && s.cooldowns.sexy <= 0) {
      const p = profile(owner, mSexy);
      if (castSexy(s, mSexy)) { s.cooldowns.sexy = p.cd; mSexy.t = p.cd; }
      else s.cooldowns.sexy = 0.35;
    }

    const mRas = moveByMode(owner, 'naruto-rasengan-rush');
    if (mRas && s.cooldowns.rasengan <= 0) {
      const p = profile(owner, mRas);
      if (castRasengan(s, mRas)) { s.cooldowns.rasengan = p.cd; mRas.t = p.cd; }
      else s.cooldowns.rasengan = 0.30;
    }

    const mShur = moveByMode(owner, 'naruto-rasenshuriken-v2');
    if (mShur && s.cooldowns.shuriken <= 0) {
      const p = profile(owner, mShur);
      if (castShuriken(s, mShur)) { s.cooldowns.shuriken = p.cd; mShur.t = p.cd; }
      else s.cooldowns.shuriken = 0.35;
    }

    const mToad = moveByMode(owner, 'naruto-toad-gamabunta');
    if (mToad && s.cooldowns.toad <= 0) {
      const p = profile(owner, mToad);
      if (castToad(s, mToad)) { s.cooldowns.toad = p.cd; mToad.t = p.cd; }
      else s.cooldowns.toad = 0.55;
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

    // Update Permanent 3-Stage Cloak & Stage 3 Six Paths Truth-Seeking Balls
    if (s.cloak.active && mCloak) {
      const p = profile(owner, mCloak);
      s.cloak.age += dt;
      s.cloak.pulseT -= dt;
      if (s.cloak.pulseT <= 0) {
        s.cloak.pulseT = p.stage >= 3 ? 1.85 : p.stage === 2 ? 2.05 : 2.25;
        const pulseR = p.stage >= 3 ? 155 : p.stage === 2 ? 140 : 125;
        const col = p.stage >= 3 ? '#fef08a' : p.stage === 2 ? '#fbbf24' : '#ff7832';
        for (const e of enemiesIn(owner.x, owner.y, pulseR)) {
          deal(s, e, p.pulseDmg, 'fighting', 35, owner.x, owner.y, mCloak.id, col);
        }
        s.blasts.push({ x: owner.x, y: owner.y, r: pulseR, age: 0, life: 0.32, kind: p.stage >= 2 ? 'gold-kyuubi-pulse' : 'kyuubi-pulse' });
      }
      // Stage 3 Six Paths Sage Mode: Truth-Seeking Balls auto-launch black-gold orbs at nearby enemies!
      if (p.stage >= 3) {
        s.cloak.orbT -= dt;
        if (s.cloak.orbT <= 0) {
          const targets = enemiesIn(owner.x, owner.y, 380).filter(e => clearPath(owner.x, owner.y, e.x, e.y, 1, e)).slice(0, 3);
          if (targets.length) {
            s.cloak.orbT = 1.45;
            for (const tgt of targets) {
              const a = Math.atan2(tgt.y - owner.y, tgt.x - owner.x);
              s.truthOrbs.push({
                x: owner.x, y: owner.y - 28, vx: Math.cos(a) * 460, vy: Math.sin(a) * 460,
                target: tgt, dmg: p.orbDmg, m: mCloak, age: 0, maxAge: 0.95,
              });
            }
          } else {
            s.cloak.orbT = 0.35;
          }
        }
      }
    }
    for (let i = s.truthOrbs.length - 1; i >= 0; i--) {
      const ob = s.truthOrbs[i];
      ob.age += dt;
      if (targetable(ob.target)) {
        const a = Math.atan2(ob.target.y - ob.y, ob.target.x - ob.x);
        ob.vx = ob.vx * 0.82 + Math.cos(a) * 460 * 0.18;
        ob.vy = ob.vy * 0.82 + Math.sin(a) * 460 * 0.18;
      }
      ob.x += ob.vx * dt;
      ob.y += ob.vy * dt;
      const hit = enemiesIn(ob.x, ob.y, 26)[0];
      if (hit || ob.age >= ob.maxAge) {
        for (const e of enemiesIn(ob.x, ob.y, 68)) {
          deal(s, e, ob.dmg, 'fighting', 55, ob.x, ob.y, ob.m.id, '#fde047');
        }
        s.blasts.push({ x: ob.x, y: ob.y, r: 68, age: 0, life: 0.28, kind: 'six-orb' });
        s.truthOrbs.splice(i, 1);
      }
    }

    // Update Shadow Clones
    for (let i = s.clones.length - 1; i >= 0; i--) {
      const c = s.clones[i];
      c.age += dt;
      if (c.hurtFlash > 0) c.hurtFlash = Math.max(0, c.hurtFlash - dt);
      if (c.pose) { c.pose.age += dt; c.pose.phaseAge += dt; if (c.pose.age >= c.pose.duration) c.pose = null; }
      if (c.age >= c.ttl || c.hitsLeft <= 0) {
        spawnPoof(s, c.x, c.y, false);
        s.clones.splice(i, 1);
        continue;
      }
      const near = enemiesIn(c.x, c.y, 260).sort((a, b) => dist(c.x, c.y, a.x, a.y) - dist(c.x, c.y, b.x, b.y))[0];
      const maxLeash = 290;
      const slotAngle = c.id * 2.399963;
      let tx = owner.x + Math.cos(slotAngle) * 66;
      let ty = owner.y + Math.sin(slotAngle) * 52;
      const chasing = !!(near && dist(owner.x, owner.y, near.x, near.y) <= maxLeash);
      if (chasing) {
        tx = near.x; ty = near.y;
      }
      const d = dist(c.x, c.y, tx, ty);
      const spd = (s.cloak.active ? 225 : 185);
      // Use hysteresis (start moving >34px, stop <=10px when idle; >26px / <=18px when chasing) to prevent idle/walk jitter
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
      // Clone punch (52px small AOE + knockback + gem magnet nearby!)
      magnetGems(s, c.x, c.y, 76);
      c.punchCd -= dt;
      if (c.punchCd <= 0 && near && dist(c.x, c.y, near.x, near.y) <= 52) {
        c.punchCd = c.punchRate;
        const aim = Math.atan2(near.y - c.y, near.x - c.x);
        c.pose = { kind: 'punch', phase: 'punch', age: 0, phaseAge: 0, duration: 0.24, phaseDuration: 0.24, aim, moving: c.moving };
        for (const e of enemiesIn(near.x, near.y, 52)) {
          deal(s, e, c.dmg, 'fighting', 32, c.x, c.y, mClones?.id || 'naruto-shadow-clones', s.cloak.active ? '#ff7a32' : '#7dd3fc');
        }
      }
    }

    // Update Sexy Jutsu (Owner-only)
    if (s.sexy) {
      const sx = s.sexy;
      sx.age += dt;
      sx.pulseT -= dt;
      if (sx.pulseT <= 0) {
        sx.pulseT = 0.65;
        spawnHearts(s, owner.x, owner.y, 4);
        for (const e of enemiesIn(owner.x, owner.y, sx.p.radius)) {
          if (!clearPath(owner.x, owner.y, e.x, e.y, 1, e)) continue;
          s.vulns.set(e, { bonus: sx.p.vulnBonus, until: s.clock + 5.0 });
          if (e.applySlow) e.applySlow(strong(e) ? 0.35 : 0.82, 1.0);
          deal(s, e, sx.p.pulseDmg, 'fairy', 14, owner.x, owner.y, sx.m.id, '#ff69b4');
        }
        s.blasts.push({ x: owner.x, y: owner.y, r: sx.p.radius, age: 0, life: 0.4, kind: 'heart' });
      }
      if (sx.age >= sx.ttl) {
        // Nosebleed finale!
        for (const e of enemiesIn(owner.x, owner.y, sx.p.radius * 1.1)) {
          if (clearPath(owner.x, owner.y, e.x, e.y, 1, e)) {
            deal(s, e, sx.p.burstDmg * 1.3, 'fairy', 210, owner.x, owner.y, sx.m.id, '#ff3366');
            spawnBloodGeyser(s, e.x, e.y);
          }
        }
        spawnPoof(s, owner.x, owner.y, true);
        s.blasts.push({ x: owner.x, y: owner.y, r: sx.p.radius * 1.1, age: 0, life: 0.45, kind: 'heart-burst', label: '鼻血大噴發！' });
        playSfxThrottled(s, 'boom', 0.25);
        s.sexy = null;
      }
    }

    // Update Rasengan Rush (visible orb flight -> crisp spiral impact ring)
    for (let i = s.rasengans.length - 1; i >= 0; i--) {
      const r = s.rasengans[i];
      r.age += dt;
      if (!r.launched) {
        r.x = owner.x;
        r.y = owner.y - 24;
        if (r.age >= r.delay) {
          r.launched = true;
          r.sx = owner.x;
          r.sy = owner.y - 24;
          const near = densestCluster(owner, r.p.range, 110);
          r.tx = near ? near.x : owner.x + Math.cos(r.aim) * 115;
          r.ty = near ? near.y : owner.y + Math.sin(r.aim) * 115;
          r.aim = Math.atan2(r.ty - owner.y, r.tx - owner.x);
          r.stage = s.cloak.stage;
          setPose(s, 'rasengan', 'release', 0.28, r.aim);
        }
        continue;
      }
      r.flyT += dt;
      const u = clamp(r.flyT / r.flyDur, 0, 1);
      r.x = r.sx + (r.tx - r.sx) * u;
      r.y = r.sy + (r.ty - r.sy) * u;
      if (u >= 1) {
        const bx = r.tx, by = r.ty;
        const dmgCol = r.stage >= 2 ? '#fbbf24' : r.stage === 1 ? '#ff8a2a' : '#38bdf8';
        for (const e of enemiesIn(bx, by, r.p.radius)) {
          if (clearPath(bx, by, e.x, e.y, 1, e)) {
            deal(s, e, r.p.dmg, 'fighting', 150, bx, by, r.m.id, dmgCol);
          }
        }
        s.blasts.push({
          x: bx, y: by, r: r.p.radius, orbR: r.p.orbSize, age: 0, life: 0.36,
          kind: r.stage >= 2 ? 'rasengan-gold' : r.stage === 1 ? 'rasengan-kyuubi' : 'rasengan',
          label: r.idx === 0 ? r.p.tierName + '！' : '',
        });
        playSfxThrottled(s, 'boom', 0.2);
        s.rasengans.splice(i, 1);
      }
    }

    // Update Flying Rasenshurikens
    for (let i = s.shurikens.length - 1; i >= 0; i--) {
      const sh = s.shurikens[i];
      sh.age += dt;
      const nx = sh.x + sh.vx * dt, ny = sh.y + sh.vy * dt;
      const blocked = G.World?.projectileBlock?.(nx, ny, 4);
      const hitEnemy = enemiesIn(nx, ny, sh.p.projSize + 10)[0];
      const arrived = dist(nx, ny, sh.tx, sh.ty) < 22 || sh.age >= sh.maxAge;
      sh.x = nx; sh.y = ny;
      if (blocked || hitEnemy || arrived) {
        s.domes.push({
          x: sh.x, y: sh.y, m: sh.m, p: sh.p, age: 0, ttl: 0.92,
          ticksLeft: 3, tickT: 0, cloak: sh.cloak,
        });
        if (G.NarutoRasenshurikenVFX?.impact) {
          G.NarutoRasenshurikenVFX.impact(owner, sh.x, sh.y, sh.p.radius, { cloak: sh.cloak });
        }
        playSfxThrottled(s, 'boom', 0.22);
        s.shurikens.splice(i, 1);
      }
    }

    // Update Rasenshuriken Vortex Domes
    for (let i = s.domes.length - 1; i >= 0; i--) {
      const dm = s.domes[i];
      dm.age += dt;
      dm.tickT -= dt;
      // Gentle vacuum pull during first 0.45s
      if (dm.age < 0.45) {
        for (const e of enemiesIn(dm.x, dm.y, dm.p.radius * 1.12)) {
          if (strong(e)) continue;
          const d = dist(dm.x, dm.y, e.x, e.y);
          if (d > 14) {
            const pull = 120 * dt;
            const px = e.x + ((dm.x - e.x) / d) * pull;
            const py = e.y + ((dm.y - e.y) / d) * pull;
            if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
          }
        }
      }
      if (dm.tickT <= 0 && dm.ticksLeft > 0) {
        dm.tickT = 0.26;
        dm.ticksLeft--;
        const ratio = dm.ticksLeft === 0 ? 0.5 : 0.3;
        for (const e of enemiesIn(dm.x, dm.y, dm.p.radius)) {
          if (clearPath(dm.x, dm.y, e.x, e.y, 1, e)) {
            deal(s, e, dm.p.dmg * ratio, 'flying', dm.ticksLeft === 0 ? 110 : 18, dm.x, dm.y, dm.m.id, dm.cloak ? '#ff9e44' : '#38bdf8');
          }
        }
      }
      if (dm.age >= dm.ttl) s.domes.splice(i, 1);
    }

    // Update Lv.7 Bijuu Ultra-Big Ball Rasengan
    for (let i = s.bijuuDrops.length - 1; i >= 0; i--) {
      const b = s.bijuuDrops[i];
      b.age += dt;
      // Gravity vortex pull during charge!
      if (!b.detonated) {
        for (const e of enemiesIn(b.x, b.y, b.p.pullRadius)) {
          if (strong(e)) continue;
          const d = dist(b.x, b.y, e.x, e.y);
          if (d > 18) {
            const pull = 215 * dt;
            const px = e.x + ((b.x - e.x) / d) * pull;
            const py = e.y + ((b.y - e.y) / d) * pull;
            if (!G.World?.isFree || G.World.isFree(px, py, e.r || 10, true)) { e.x = px; e.y = py; }
          }
        }
      }
      if (!b.detonated && b.age >= b.chargeTime) {
        b.detonated = true;
        // Screen-clearing detonation!
        for (const e of enemiesIn(b.x, b.y, b.p.blastRadius)) {
          if (!clearPath(b.x, b.y, e.x, e.y, 1, e)) continue;
          const d = dist(b.x, b.y, e.x, e.y);
          const inCore = d <= b.p.blastRadius * 0.68;
          deal(s, e, inCore ? b.p.coreDmg : b.p.ringDmg, 'fighting', 280, b.x, b.y, b.m.id, b.cloak ? '#ff5722' : '#38bdf8');
        }
        magnetGems(s, b.x, b.y, b.p.blastRadius * 1.15);
        s.blasts.push({
          x: b.x, y: b.y, r: b.p.blastRadius, age: 0, life: 0.78,
          kind: b.cloak ? 'bijuu-kyuubi' : 'bijuu',
        });
        s.storms.push({
          x: b.x, y: b.y, r: b.p.blastRadius * 0.58, m: b.m, p: b.p,
          age: 0, ttl: 3.4, tickT: 0.45, cloak: b.cloak,
        });
        s.screenFlash = { age: 0, life: 0.48, color: b.cloak ? '#ff6b35' : '#7dd3fc' };
        playSfxThrottled(s, 'boom', 0.1);
        s.bijuuDrops.splice(i, 1);
      }
    }

    // Update residual chakra storms
    for (let i = s.storms.length - 1; i >= 0; i--) {
      const st = s.storms[i];
      st.age += dt;
      st.tickT -= dt;
      if (st.tickT <= 0) {
        st.tickT = 0.48;
        for (const e of enemiesIn(st.x, st.y, st.r)) {
          if (clearPath(st.x, st.y, e.x, e.y, 1, e)) {
            deal(s, e, st.p.stormTickDmg, 'flying', 22, st.x, st.y, st.m.id, st.cloak ? '#ff9e44' : '#7dd3fc');
          }
        }
      }
      if (st.age >= st.ttl) s.storms.splice(i, 1);
    }

    // Update visual blasts & particles
    for (let i = s.blasts.length - 1; i >= 0; i--) {
      s.blasts[i].age += dt;
      if (s.blasts[i].age >= s.blasts[i].life) s.blasts.splice(i, 1);
    }
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const pt = s.particles[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'blood') pt.vy += 260 * dt;
      if (pt.age >= pt.life) s.particles.splice(i, 1);
    }
    if (s.screenFlash) {
      s.screenFlash.age += dt;
      if (s.screenFlash.age >= s.screenFlash.life) s.screenFlash = null;
    }
  }

  // --- Drawing ---
  function drawGround(ctx, s) {
    // Residual chakra storms
    for (const st of s.storms) {
      const fade = Math.min(1, (st.ttl - st.age) / 0.6);
      ctx.save();
      ctx.globalAlpha = 0.28 * fade;
      const grad = ctx.createRadialGradient(st.x, st.y, 8, st.x, st.y, st.r);
      if (st.cloak) {
        grad.addColorStop(0, 'rgba(255,140,40,0.85)');
        grad.addColorStop(0.65, 'rgba(230,45,30,0.45)');
        grad.addColorStop(1, 'rgba(230,45,30,0)');
      } else {
        grad.addColorStop(0, 'rgba(160,235,255,0.85)');
        grad.addColorStop(0.65, 'rgba(56,189,248,0.45)');
        grad.addColorStop(1, 'rgba(56,189,248,0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(st.x, st.y, st.r, st.r * 0.72, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = st.cloak ? '#ffb347' : '#bae6fd';
      ctx.lineWidth = 2.5;
      for (let k = 0; k < 3; k++) {
        const a = st.age * 5.5 + k * TAU / 3;
        ctx.beginPath();
        ctx.ellipse(st.x, st.y, st.r * (0.4 + k * 0.22), st.r * 0.72 * (0.4 + k * 0.22), 0, a, a + 1.8);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Bijuu gravity pull ring
    for (const b of s.bijuuDrops) {
      const p = clamp(b.age / b.chargeTime, 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.35 + p * 0.45;
      ctx.strokeStyle = b.cloak ? '#ff5722' : '#38bdf8';
      ctx.lineWidth = 3 + p * 3;
      const curR = b.p.pullRadius * (1 - p * 0.35);
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, curR, curR * 0.72, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.p.blastRadius * 0.68, b.p.blastRadius * 0.68 * 0.72, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Cloak ground ring (Stage 1 Red -> Stage 2 Gold -> Stage 3 Six Paths Magatama Ring)
    if (s.cloak.active) {
      ctx.save();
      ctx.globalAlpha = s.cloak.stage >= 3 ? 0.72 : 0.55;
      ctx.strokeStyle = s.cloak.stage >= 3 ? '#fef08a' : s.cloak.stage === 2 ? '#fbbf24' : '#ff4d2e';
      ctx.lineWidth = s.cloak.stage >= 3 ? 3.5 : 3;
      const rx = (s.cloak.stage >= 3 ? 34 : 28) + Math.sin(s.clock * 9) * 3;
      ctx.beginPath();
      ctx.ellipse(s.owner.x, s.owner.y, rx, rx * 0.62, 0, 0, TAU);
      ctx.stroke();
      if (s.cloak.stage >= 3) {
        // 6 glowing Six Paths magatama dots circling the ground ring
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 6; k++) {
          const a = s.clock * 2.2 + k * TAU / 6;
          const mx = s.owner.x + Math.cos(a) * rx;
          const my = s.owner.y + Math.sin(a) * rx * 0.62;
          ctx.beginPath();
          ctx.arc(mx, my, 3.2, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  function drawActorsAndVfx(ctx, s) {
    // Draw Shadow Clones
    for (const c of s.clones) {
      // Ground shadow
      ctx.save();
      ctx.fillStyle = s.cloak.active ? 'rgba(255,70,30,0.28)' : 'rgba(56,189,248,0.28)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 16, 8, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (G.NarutoArt?.loaded) {
        const stName = c.moving ? 'walk' : (c.pose ? 'cast' : 'idle');
        const cPose = c.pose ? { ...c.pose, moving: c.moving } : null;
        G.NarutoArt.draw(ctx, { x: c.x, y: c.y, anim: { dir: c.dir } }, {
          x: c.x, y: c.y, height: 60, state: stName, time: s.clock + c.id * 0.21,
          dir: c.dir, pose: cPose, alpha: 0.90, kyuubi: s.cloak.active, cloakStage: s.cloak.stage, cloakAge: s.cloak.age, isClone: true,
        });
      }
    }

    // Draw Naruko over Naruto when Sexy Jutsu is active
    if (s.sexy && narukoReady) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const h = 66, w = h * (narukoImg.naturalWidth / narukoImg.naturalHeight);
      const bob = Math.sin(s.clock * 12) * 2.5;
      ctx.drawImage(narukoImg, Math.round(s.owner.x - w / 2), Math.round(s.owner.y - h + bob), Math.round(w), Math.round(h));
      ctx.restore();
    }

    // Draw Flying Rasengan Orbs (clear spinning chakra sphere + spiral arcs)
    for (const r of s.rasengans) {
      if (!r.launched) continue;
      const orbR = r.p.orbSize * 0.9;
      const isGold = r.stage >= 2, isRed = r.stage === 1;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.fillStyle = isGold ? 'rgba(251,191,36,0.38)' : isRed ? 'rgba(255,90,40,0.38)' : 'rgba(56,189,248,0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, orbR * 1.25, 0, TAU);
      ctx.fill();
      ctx.fillStyle = isGold ? '#fef08a' : isRed ? '#ffedd5' : '#e0f7ff';
      ctx.beginPath();
      ctx.arc(0, 0, orbR * 0.72, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = isGold ? '#f59e0b' : isRed ? '#ff4500' : '#0284c7';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 3; k++) {
        const a = s.clock * 18 + k * TAU / 3;
        ctx.beginPath();
        ctx.arc(0, 0, orbR * 0.95, a, a + 1.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw Flying Rasenshurikens
    for (const sh of s.shurikens) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.age * 18);
      const r = sh.p.projSize * 1.45;
      const c1 = sh.cloak ? '#ff8a2a' : '#38bdf8';
      const c2 = sh.cloak ? '#fff0c2' : '#e0f7ff';
      for (let b = 0; b < 4; b++) {
        ctx.save();
        ctx.rotate(b * Math.PI / 2);
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.22);
        ctx.quadraticCurveTo(r * 0.75, -r * 0.45, r * 1.3, 0);
        ctx.quadraticCurveTo(r * 0.65, r * 0.28, 0, r * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = c2;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.1);
        ctx.quadraticCurveTo(r * 0.6, -r * 0.22, r * 1.05, 0);
        ctx.quadraticCurveTo(r * 0.5, r * 0.12, 0, r * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Draw Rasenshuriken Vortex Domes
    for (const dm of s.domes) {
      const p = clamp(dm.age / dm.ttl, 0, 1);
      const curR = dm.p.radius * (0.35 + 0.65 * Math.sin(Math.min(1, p * 2.2) * Math.PI / 2));
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.72;
      const grad = ctx.createRadialGradient(dm.x, dm.y, 4, dm.x, dm.y, curR);
      if (dm.cloak) {
        grad.addColorStop(0, '#fff7ed');
        grad.addColorStop(0.45, 'rgba(255,140,40,0.75)');
        grad.addColorStop(1, 'rgba(234,88,12,0)');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, 'rgba(56,189,248,0.75)');
        grad.addColorStop(1, 'rgba(14,165,233,0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dm.x, dm.y, curR, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      for (let k = 0; k < 4; k++) {
        const a = dm.age * 12 + k * Math.PI / 2;
        ctx.beginPath();
        ctx.arc(dm.x, dm.y, curR * (0.55 + (k % 2) * 0.28), a, a + 1.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw Lv.7 Falling Colossal Bijuu / Ultra-Big Ball Rasengan
    for (const b of s.bijuuDrops) {
      const p = clamp(b.age / b.chargeTime, 0, 1);
      const dropY = b.y - (1 - p * p) * 230 - 30;
      const orbR = 26 + p * 68;
      ctx.save();
      // Converging chakra beams
      ctx.globalAlpha = 0.4 + p * 0.5;
      for (let k = 0; k < 12; k++) {
        const a = k * TAU / 12 + b.age * 4;
        const outerR = orbR * 2.2 * (1 - p * 0.45);
        ctx.strokeStyle = b.cloak ? (k % 2 ? '#ff6b35' : '#fde047') : (k % 2 ? '#38bdf8' : '#ffffff');
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(a) * outerR, dropY + Math.sin(a) * outerR);
        ctx.lineTo(b.x + Math.cos(a) * orbR * 0.7, dropY + Math.sin(a) * orbR * 0.7);
        ctx.stroke();
      }
      // Giant glowing orb
      const grad = ctx.createRadialGradient(b.x, dropY, orbR * 0.1, b.x, dropY, orbR);
      if (b.cloak) {
        grad.addColorStop(0, '#fff7ed');
        grad.addColorStop(0.45, '#ff4500');
        grad.addColorStop(0.82, '#7c1123');
        grad.addColorStop(1, 'rgba(30,10,20,0)');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, '#7dd3fc');
        grad.addColorStop(0.82, '#0284c7');
        grad.addColorStop(1, 'rgba(2,132,199,0)');
      }
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, dropY, orbR, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      for (let k = 0; k < 4; k++) {
        const a = b.age * 11 + k * Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(b.x, dropY, orbR * 0.85, orbR * 0.48, a, 0, Math.PI * 1.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw Stage 3 Six Paths Truth-Seeking Ball projectiles
    for (const ob of s.truthOrbs) {
      ctx.save();
      ctx.fillStyle = 'rgba(254,240,138,0.65)';
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, 11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#09090f';
      ctx.beginPath();
      ctx.arc(ob.x, ob.y, 7.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // Draw Blasts (crisp hollow shockwave rings + spiral lines — NO screen-blinding solid blobs!)
    for (const bl of s.blasts) {
      const p = clamp(bl.age / bl.life, 0, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      const curR = bl.r * (0.25 + 0.75 * ease);
      ctx.save();
      const isGold = bl.kind.includes('gold') || bl.kind === 'six-orb';
      const isWarm = bl.kind.includes('kyuubi') && !isGold;
      const isPink = bl.kind.includes('heart');
      const isBijuu = bl.kind.startsWith('bijuu');
      const mainCol = isPink ? '#ff5ca8' : isGold ? '#fbbf24' : isWarm ? '#ff5722' : '#38bdf8';
      const subCol = isPink ? '#fbcfe8' : isGold ? '#fef08a' : isWarm ? '#fed7aa' : '#bae6fd';

      // Subtle translucent center wash ONLY for major finishers (bijuu / rasengan / heart-burst), never blinding
      if (isBijuu || bl.kind.startsWith('rasengan') || bl.kind === 'heart-burst') {
        ctx.globalAlpha = (1 - p) * (isBijuu ? 0.24 : 0.16);
        ctx.fillStyle = mainCol;
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, curR, 0, TAU);
        ctx.fill();
      }

      // Crisp expanding outer shockwave ring
      ctx.globalAlpha = (1 - p) * (isBijuu ? 0.92 : 0.75);
      ctx.strokeStyle = mainCol;
      ctx.lineWidth = isBijuu ? 6 * (1 - p * 0.5) : 3.2 * (1 - p * 0.4);
      ctx.beginPath();
      ctx.arc(bl.x, bl.y, curR, 0, TAU);
      ctx.stroke();

      // Inner spinning chakra / wind accent arcs so every skill reads clearly
      ctx.globalAlpha = (1 - p) * 0.82;
      ctx.strokeStyle = subCol;
      ctx.lineWidth = isBijuu ? 3.5 : 2;
      const arcs = isBijuu ? 6 : 3;
      for (let k = 0; k < arcs; k++) {
        const a = bl.age * 9 + k * TAU / arcs;
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, curR * 0.62, a, a + 0.95);
        ctx.stroke();
      }

      if (bl.label && bl.age < 0.05 && G.FX?.dmgText) {
        G.FX.dmgText(bl.x, bl.y - 60, bl.label, isPink ? '#ff77b8' : isGold ? '#fde047' : isWarm ? '#ff8a2a' : '#7dd3fc');
      }
      ctx.restore();
    }

    // Draw Particles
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
        ctx.arc(pt.x, pt.y, pt.r * (pt.kind === 'smoke' ? (0.7 + p * 0.8) : 1), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // --- Combat Hooks (matching Deidara's exact G.Combat contract) ---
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
    for (const s of states.values()) {
      if (!stateLegal(s)) continue;
      drawActorsAndVfx(ctx, s);
      // Keep screenFlash ultra-subtle (max 0.11 alpha) so the screen never strobes/blinds
      if (s.screenFlash) {
        const p = clamp(s.screenFlash.age / s.screenFlash.life, 0, 1);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = (1 - p) * 0.11;
        ctx.fillStyle = s.screenFlash.color;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      }
    }
    return res;
  };

  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('naruto-clone-squad', (player, move) => {
      const sp = profile(player, move);
      return { 影分身上限: sp.maxClones };
    });
    G.JujutsuGrowth.registerQuantityConsumer('naruto-rasengan-rush', (player, move) => {
      const sp = profile(player, move);
      return { 螺旋丸連發: sp.bursts };
    });
    G.JujutsuGrowth.registerQuantityConsumer('naruto-rasenshuriken-v2', (player, move) => {
      const sp = profile(player, move);
      return { 螺旋手裏劍數: sp.count };
    });
  }

  // Damage mitigation & Kyuubi Lv.3 once-per-run lethal save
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
