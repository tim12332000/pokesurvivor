/* Isaac Newton (dex 30025) v5 — Classical Physics Toybox & Celestial Sandbox.
 *
 * Built to stand shoulder-to-shoulder with Deidara, Konan, Pain & Naruto — living battlefield entities,
 * real cross-skill ecosystem synergies, and rich layered 2.5D art (zero textbook text clutter):
 *   Lv.1 naruto-newton          (newton-apple)    : Gravity Apple Orchard — Newton plants glowing golden apple trees along the battlefield! Enemies near a tree trigger ripe apples to drop vertically & bounce parabolically head-to-head (NinjaToolBounce eligible!).
 *   Lv.2 naruto-newton-cradle   (newton-cradle)   : Kepler Solar System Orbit — Newton becomes the Sun! 3D shaded planets (Mercury, Venus, Earth+Moon, Mars, Jupiter, ringed Saturn!) orbit on tilted 2.5D ellipses, accelerating at perihelion (Kepler's 2nd Law), smashing foes, magnetizing gems & slicing hostile bullets with Saturn's rings!
 *   Lv.4 naruto-newton-gravity  (newton-gravity)  : Giant 3D Newton's Cradle Bowling — huge chrome pendulum rack slams enemies into LIVE BOWLING BALLS that domino-explode hordes AND shake any Apple Trees they hit, dropping ALL ripe apples at once!
 *   Lv.6 naruto-newton-optics   (newton-optics)   : 1666 Tri-Prism Optical Web & Supernova — deploys 3 floating crystal prisms around the arena; pure white sunbeam enters Prism 1 -> splits into 7 rich 2.5D rainbow aurora bands refracting between Prisms 2 & 3 into a full-screen prismatic web -> reconverges into a colossal supernova!
 *   Lv.8 naruto-newton-calculus (newton-calculus) : Anti-Gravity Sovereign — permanent levitating golden astrolabe aura under Newton + periodic Gravity Inversion that visibly LIFTS nearby hordes high into mid-air (floating!) before slamming them back into the earth! Lv.3 lethal-save anti-gravity burst.
 */
(() => {
  'use strict';
  if (!window.G || !G.Combat || G.NarutoNewton) return;

  const DEX = 30025;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'newton-apple',
    'newton-cradle',
    'newton-gravity',
    'newton-tide',
    'newton-optics',
    'newton-calculus',
  ]);
  const SPECTRUM = ['#ff2d55', '#ff7b00', '#ffd60a', '#22c55e', '#00d2ff', '#4f46e5', '#c026d3'];
  const PLANETS = [
    { name: 'Mercury', r: 8,  orbit: 72,  ecc: 0.24, spd: 3.1, c1: '#e2e8f0', c2: '#64748b', ring: false, moon: false },
    { name: 'Venus',   r: 10, orbit: 96,  ecc: 0.18, spd: 2.5, c1: '#fef08a', c2: '#d97706', ring: false, moon: false },
    { name: 'Earth',   r: 12, orbit: 122, ecc: 0.20, spd: 2.1, c1: '#38bdf8', c2: '#15803d', ring: false, moon: true  },
    { name: 'Mars',    r: 10, orbit: 146, ecc: 0.26, spd: 1.8, c1: '#fb923c', c2: '#b91c1c', ring: false, moon: false },
    { name: 'Jupiter', r: 16, orbit: 174, ecc: 0.16, spd: 1.45,c1: '#fed7aa', c2: '#9a3412', ring: false, moon: false },
    { name: 'Saturn',  r: 14, orbit: 204, ecc: 0.20, spd: 1.25,c1: '#fde68a', c2: '#a16207', ring: true,  moon: false },
    { name: 'Uranus',  r: 12, orbit: 230, ecc: 0.18, spd: 1.1, c1: '#a5f3fc', c2: '#0284c7', ring: true,  moon: false },
    { name: 'Neptune', r: 12, orbit: 254, ecc: 0.15, spd: 1.0, c1: '#93c5fd', c2: '#1d4ed8', ring: false, moon: false },
  ];

  const states = new Map();
  let serial = 0;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const alive = a => !!a && !a.dead && a.hp > 0;
  const valid = a => alive(a) && (a === G.Game.player || !!G.SelfClones?.isActor?.(a)) && (a.mon?.dex ?? a.dex) === DEX;
  const isSelfClone = a => !!G.SelfClones?.isActor?.(a);
  const rank = m => clamp(Math.floor(m?.lvl || 1), 1, 5);
  const isBossEnemy = e => !!(e && (e.boss || e.legend || e.judge));
  const targetable = e => alive(e) && !e.friendly && e.behavior !== 'thief';
  const moveByMode = (a, mode) => a?.moves?.find(m => m.digiMode === mode) || null;
  const supports = m => MODES.has(typeof m === 'string' ? m : m?.digiMode);
  const epoch = () => G.CombatPulse?.epoch;

  function stateLegal(s) {
    const gs = G.Game?.state;
    return !!s && states.get(s.owner) === s && valid(s.owner) &&
      s.world === G.World && s.epoch === epoch() && gs !== 'over' && gs !== 'ui';
  }

  function removeCalculusBuffs(s) {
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
      if (s) removeCalculusBuffs(s);
      states.delete(owner);
      return;
    }
    for (const s of states.values()) removeCalculusBuffs(s);
    states.clear();
  }

  function stateFor(owner) {
    if (!valid(owner)) return null;
    let s = states.get(owner);
    if (s && (s.world !== G.World || s.epoch !== epoch())) {
      removeCalculusBuffs(s);
      states.delete(owner);
      s = null;
    }
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, moving: false,
        cooldowns: { tree: 0.4, appleDirect: 0.8, meteor: 2.2, tide: 3.4, optics: 7.0, invert: 5.5 },
        pose: null,
        trees: [],         // Living Golden Apple Trees planted on the battlefield!
        fallingApples: [], // Ripe apples dropping from trees & bouncing head-to-head!
        planetAngles: Array.from({ length: 10 }, (_, i) => (i * TAU) / 6),
        planetHits: new Map(), // "pIdx:eId" -> nextAllowedTime
        meteors: [],       // Falling flaming celestial meteors pulled by Universal Gravitation!
        craters: [],       // Molten gravity craters that scorch & slow foes
        tides: [],         // Lv.5 Lunar Tidal Slash — sweeping azure-silver tsunami crescents!
        optics: [],        // 1666 Tri-Prism Optical Web & Supernova
        inversions: [],    // Anti-gravity lift & slam fields (enemies visibly float up!)
        liftedFoes: new Map(), // enemy -> { z, vz }
        crashSparks: [],
        bursts: [],
        impactFrame: 0,
        calculus: { active: false, lastLvl: 0, dmgMul: 1, saveUsed: false },
        spdApplied: 0,
        critApplied: 0,
        invulnUntil: 0,
      };
      states.set(owner, s);
    }
    return s;
  }

  function qtyBonus(owner, move) {
    if (!owner) return 0;
    const base = G.Quantity?.extra ? G.Quantity.extra(owner, move) : Math.max(0, Math.floor(owner.quantityPicks || owner.extraProjectiles || 0));
    return clamp(base, 0, 8);
  }

  function giantMul(owner) {
    return clamp(G.Giant?.areaMul ? G.Giant.areaMul(owner) : (owner?.giantScale || 1), 1, 2.6);
  }

  function cdMul(owner) {
    return clamp(owner?.cdMul || 1, 0.35, 1.5);
  }

  function atkScale(owner, move) {
    const atk = (owner?.atk || 1.32) * (owner?.dmgMul || 1);
    const s = states.get(owner);
    const calcMul = s?.calculus?.dmgMul || 1;
    const cloneMul = isSelfClone(owner) ? 0.55 : 1;
    const moveMul = move?.dmgMul || 1;
    return atk * calcMul * cloneMul * moveMul;
  }

  function profile(owner, move) {
    const mode = typeof move === 'string' ? move : move?.digiMode;
    const lv = rank(move);
    const qb = qtyBonus(owner, move);
    const gm = giantMul(owner);
    const cm = cdMul(owner);

    if (mode === 'newton-apple') {
      const bounces = 1 + Math.floor(lv / 2) + (G.NinjaToolBounce?.count ? G.NinjaToolBounce.count(owner) : 0);
      return {
        cd: Math.max(2.4, (4.4 - (lv - 1) * 0.35) * cm),
        maxTrees: Math.min(7, 2 + Math.floor(lv / 2) + Math.floor(qb / 2)),
        treeR: Math.round((145 + lv * 14) * gm),
        bounces: Math.min(8, bounces),
        dmg: Math.round((30 + (lv - 1) * 9) * atkScale(owner, move)),
        splashR: Math.round((44 + lv * 4) * gm),
      };
    }
    if (mode === 'newton-cradle') {
      // Lv.2 Kepler Solar System Planets (visual +1 planet per level!)
      return {
        cd: 0,
        planets: Math.min(10, 1 + lv + Math.floor(qb / 2)), // Lv1:2 -> Lv5:6 planets (Mercury..Saturn!)
        dmg: Math.round((68 + (lv - 1) * 22) * atkScale(owner, move)),
        scale: gm,
      };
    }
    if (mode === 'newton-gravity') {
      // Lv.4 Universal Gravitation: Celestial Meteor Strike (pulls hordes + shakes apple trees + molten crater!)
      return {
        cd: Math.max(4.4, (7.0 - (lv - 1) * 0.48) * cm),
        meteors: Math.min(4, 1 + Math.floor(lv / 2) + Math.floor(qb / 2)),
        dmg: Math.round((215 + (lv - 1) * 68) * atkScale(owner, move)),
        craterDmg: Math.round((42 + (lv - 1) * 14) * atkScale(owner, move)),
        radius: Math.round((138 + lv * 14) * gm),
        scale: gm,
      };
    }
    if (mode === 'newton-tide') {
      // Lv.5 Lunar Tidal Slash — sweeping tsunami arcs that herd hordes & irrigate Golden Apple Trees!
      return {
        cd: Math.max(4.0, (6.4 - (lv - 1) * 0.45) * cm),
        waves: Math.min(4, 2 + Math.floor((lv - 1) / 2) + Math.floor(qb / 2)),
        dmg: Math.round((155 + (lv - 1) * 48) * atkScale(owner, move)),
        range: Math.round((270 + lv * 24) * gm),
        arcWidth: Math.round((115 + lv * 14) * gm),
      };
    }
    if (mode === 'newton-optics') {
      // Lv.6 1666 Tri-Prism Optical Web & Supernova (Main Climax!)
      return {
        cd: Math.max(15.0, (23.2 - (lv - 1) * 1.4) * cm),
        beams: Math.min(11, 7 + Math.floor(qb / 2)),
        radius: Math.round((230 + (lv - 1) * 22) * gm),
        beamDmg: Math.round((145 + (lv - 1) * 45) * atkScale(owner, move)),
        novaRadius: Math.round((440 + (lv - 1) * 40) * gm),
        novaDmg: Math.round((1180 + (lv - 1) * 340) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-calculus') {
      // Lv.8 Anti-Gravity Sovereign (Lift & Slam!)
      return {
        cd: Math.max(7.2, (11.8 - (lv - 1) * 0.80) * cm),
        radius: Math.round((195 + (lv - 1) * 22) * gm),
        liftDur: 0.78,
        dmg: Math.round((265 + (lv - 1) * 82) * atkScale(owner, move)),
        spdBonus: 0.14 + (lv - 1) * 0.03,
        critBonus: 0.15 + (lv - 1) * 0.04,
        dmgMul: 1.15 + (lv - 1) * 0.06,
      };
    }
    return { cd: 2, count: 1, dmg: 25 };
  }

  function enemiesIn(x, y, r) {
    const raw = G.EnemyMgr?.queryCircle ? G.EnemyMgr.queryCircle(x, y, r) : (G.EnemyMgr?.enemies || []);
    const out = [];
    const seen = new Set();
    for (const e of raw) {
      if (!targetable(e) || seen.has(e)) continue;
      if (dist(x, y, e.x, e.y) <= r + (e.r || 12)) {
        seen.add(e);
        out.push(e);
      }
    }
    return out;
  }

  function densestCluster(x, y, r) {
    const list = enemiesIn(x, y, r);
    if (!list.length) return null;
    let best = list[0], bestScore = -1;
    for (let i = 0; i < Math.min(list.length, 18); i++) {
      const e = list[i];
      let score = isBossEnemy(e) ? 3.5 : 1;
      for (let j = 0; j < Math.min(list.length, 24); j++) {
        if (i !== j && dist(e.x, e.y, list[j].x, list[j].y) <= 125) score += 1;
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function dealDamage(s, enemy, rawDmg, move, opts = {}) {
    if (!stateLegal(s) || !targetable(enemy) || rawDmg <= 0) return 0;
    const owner = s.owner;
    let dmg = isBossEnemy(enemy) ? rawDmg * (opts.bossMul ?? 0.28) : rawDmg;
    const critChance = clamp((owner.critChance || 0.08) + (opts.critBonus || 0), 0, 0.88);
    const crit = Math.random() < critChance;
    if (crit) dmg *= 1.65;
    dmg = Math.max(1, Math.round(dmg));

    const prevHp = Math.max(0, enemy.hp) + Math.max(0, enemy.shield || 0);
    const moveId = move?.id || 'naruto-newton';
    const color = opts.color || (move?.digiMode === 'newton-optics' ? '#fde047' : move?.digiMode === 'newton-gravity' ? '#fbbf24' : move?.digiMode === 'newton-calculus' ? '#38bdf8' : '#fca5a5');
    const dx = opts.kx ?? (enemy.x - owner.x);
    const dy = opts.ky ?? (enemy.y - owner.y);
    const knock = opts.kb ?? 0;
    const eff = crit ? 'crit' : G.Types?.label?.(move?.type || 'psychic');

    if (typeof enemy.hurt === 'function') {
      enemy.hurt(dmg, color, dx, dy, knock, eff, owner, moveId);
    } else {
      enemy.hp = Math.max(0, enemy.hp - dmg);
    }
    const afterHp = Math.max(0, enemy.hp || 0) + Math.max(0, enemy.shield || 0);
    const dealt = Math.max(0, prevHp - afterHp);
    if (dealt > 0) {
      owner.onDealt?.(dealt);
      owner.dmgDealt = (owner.dmgDealt || 0) + dealt;
    }
    return dealt;
  }

  function setPose(s, kind, aim, ttl = 0.35) {
    s.pose = { kind, aim, age: 0, ttl };
  }

  function magnetGems(x, y, r, strength = 1) {
    const gems = G.Drops?.gems || G.Game?.gems;
    if (!Array.isArray(gems)) return;
    for (const g of gems) {
      if (!g || g.collected) continue;
      const d = dist(x, y, g.x, g.y);
      if (d > 8 && d <= r) {
        const pull = Math.min(d, 250 * strength * 0.016);
        g.x += ((x - g.x) / d) * pull;
        g.y += ((y - g.y) / d) * pull;
      }
    }
  }

  function spawnAppleDrop(s, move, p, tx, ty, startZ = 92) {
    s.fallingApples.push({
      id: ++serial, move,
      phase: 'drop',
      sx: tx, sy: ty, tx, ty, x: tx, y: ty,
      z: startZ, vz: 180, g: 2400,
      t: 0, dur: 0.25,
      bouncesLeft: p.bounces, bounceCount: 0,
      dmg: p.dmg, splashR: p.splashR,
      seen: new Set(), arcTrail: [],
    });
  }

  // --- Skill 1: Plant Living Gravity Apple Trees! ---
  function plantAppleTree(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 260);
    const tx = cluster ? clamp((s.owner.x + cluster.x) * 0.5, 45, (G.World?.w || 2000) - 45) : s.owner.x;
    const ty = cluster ? clamp((s.owner.y + cluster.y) * 0.5, 45, (G.World?.h || 2000) - 45) : s.owner.y;
    if (G.World?.isWall?.(tx, ty)) return;
    if (s.trees.length >= p.maxTrees) s.trees.shift();
    s.trees.push({
      move, x: tx, y: ty, r: p.treeR,
      age: 0, ttl: 15.0,
      dropCd: 0.35, planetShakeCd: 0, ripeApples: 4, shakeT: 0,
    });
    s.bursts.push({ x: tx, y: ty, r: 44, age: 0, ttl: 0.28, color: '#22c55e', ring: '#fde047', kind: 'tree' });
    s.cooldowns.tree = p.cd;
  }

  // --- Skill 3: Universal Gravitation — Celestial Meteor Strike (Pulls Hordes + Shakes Apple Trees!) ---
  function castMeteor(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 340);
    if (!list.length) { s.cooldowns.meteor = 0.35; return; }
    const cluster = densestCluster(s.owner.x, s.owner.y, 340) || list[0];
    setPose(s, 'gravity', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.60);

    for (let k = 0; k < p.meteors; k++) {
      const tgt = k === 0 ? cluster : (list[(k * 3) % list.length] || cluster);
      const jitter = k === 0 ? 0 : 48;
      const tx = clamp(tgt.x + (Math.random() - 0.5) * jitter, 50, (G.World?.w || 2000) - 50);
      const ty = clamp(tgt.y + (Math.random() - 0.5) * jitter, 50, (G.World?.h || 2000) - 50);
      s.meteors.push({
        move, tx, ty,
        delay: k * 0.26,
        age: 0, dur: 0.48,
        r: p.radius, rockR: Math.round(28 * Math.min(1.45, p.scale)),
        dmg: p.dmg, craterDmg: p.craterDmg,
        impacted: false,
      });
    }
    G.Audio?.play?.('crit', 0.28, 0.92);
    s.cooldowns.meteor = p.cd;
  }

  function impactMeteor(s, m) {
    s.impactFrame = Math.max(s.impactFrame, 0.07);
    s.bursts.push({ x: m.tx, y: m.ty, r: m.r * 1.15, age: 0, ttl: 0.38, color: '#f97316', ring: '#fde047', kind: 'meteor' });
    s.craters.push({
      move: m.move, x: m.tx, y: m.ty, r: m.r * 0.86,
      dmg: m.craterDmg, age: 0, ttl: 1.85, tickT: 0.32,
    });
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6 + Math.random() * 0.35;
      s.crashSparks.push({ x: m.tx + Math.cos(a) * m.r * 0.45, y: m.ty + Math.sin(a) * m.r * 0.32, age: 0, ttl: 0.28, color: '#fb923c' });
    }

    // CROSS-SKILL ECOSYSTEM SYNERGY: Meteor tremor shakes nearby Golden Apple Trees to drop all ripe apples!
    const mApple = moveByMode(s.owner, 'newton-apple');
    if (mApple) {
      const pa = profile(s.owner, mApple);
      for (const tr of s.trees) {
        if (dist(m.tx, m.ty, tr.x, tr.y) <= m.r + 110) {
          tr.shakeT = 0.48;
          const nearby = enemiesIn(tr.x, tr.y, tr.r + 75);
          for (let k = 0; k < 4; k++) {
            const tgt = nearby[k % Math.max(1, nearby.length)];
            const ax = tgt ? tgt.x : tr.x + (Math.random() - 0.5) * 90;
            const ay = tgt ? tgt.y : tr.y + (Math.random() - 0.5) * 90;
            spawnAppleDrop(s, mApple, pa, ax, ay, 88 + k * 14);
          }
        }
      }
    }

    for (const e of enemiesIn(m.tx, m.ty, m.r)) {
      if (!stateLegal(s)) break;
      const ang = Math.atan2(e.y - m.ty, e.x - m.tx);
      dealDamage(s, e, m.dmg, m.move, {
        kb: isBossEnemy(e) ? 18 : 115, kx: Math.cos(ang), ky: Math.sin(ang),
        color: '#fb923c', bossMul: 0.30,
      });
    }
    G.Audio?.play?.('boom', 0.38, 0.85);
  }

  // --- Skill 3.5 (Lv.5): Lunar Tidal Slash (Azure-Silver Tsunami Waves + Irrigates Apple Trees!) ---
  function castTide(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 320);
    const baseA = cluster ? Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'gravity', baseA, 0.45);
    for (let k = 0; k < p.waves; k++) {
      const ang = baseA + (k * TAU) / p.waves;
      s.tides.push({
        move,
        sx: s.owner.x, sy: s.owner.y,
        x: s.owner.x, y: s.owner.y,
        ang, vx: Math.cos(ang) * 430, vy: Math.sin(ang) * 430,
        age: 0, ttl: p.range / 430,
        width: p.arcWidth, dmg: p.dmg,
        hit: new Set(), irrigated: new Set(),
      });
    }
    G.Audio?.play?.('crit', 0.30, 1.32);
    s.cooldowns.tide = p.cd;
  }

  // --- Skill 4: 1666 Tri-Prism Optical Web & Supernova ---
  function castOptics(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const cx = cluster ? cluster.x : s.owner.x + Math.cos(s.owner.facingAngle || 0) * 100;
    const cy = cluster ? cluster.y : s.owner.y + Math.sin(s.owner.facingAngle || 0) * 100;
    setPose(s, 'optics', Math.atan2(cy - s.owner.y, cx - s.owner.x), 1.55);
    s.impactFrame = 0.14;

    // 3 floating crystal prisms arranged in an equilateral optical triangle around the enemy horde!
    const baseA = Math.atan2(cy - s.owner.y, cx - s.owner.x) + Math.PI;
    const prisms = [0, 1, 2].map(k => ({
      x: cx + Math.cos(baseA + (k * TAU) / 3) * p.radius * 0.78,
      y: cy + Math.sin(baseA + (k * TAU) / 3) * p.radius * 0.62,
    }));
    s.optics.push({
      move, cx, cy, prisms, baseA, orbitR: p.radius * 0.78,
      beams: p.beams, beamDmg: p.beamDmg,
      novaRadius: p.novaRadius, novaDmg: p.novaDmg,
      age: 0, incidentT: 0.34, webT: 1.25, ttl: 2.02,
      nextTick: 0.34, novaDone: false,
    });
    G.Audio?.play?.('level', 0.38, 0.85);
    s.cooldowns.optics = p.cd;
  }

  // --- Skill 5: Anti-Gravity Inversion (Visibly LIFTS enemies into mid-air then SLAMS them down!) ---
  function castGravityInvert(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 340);
    if (!cluster) { s.cooldowns.invert = 0.5; return; }
    setPose(s, 'calculus', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);

    const victims = enemiesIn(cluster.x, cluster.y, p.radius);
    s.inversions.push({
      move, x: cluster.x, y: cluster.y, r: p.radius,
      victims, age: 0, liftDur: p.liftDur, slammed: false, ttl: p.liftDur + 0.45,
      dmg: p.dmg,
    });
    G.Audio?.play?.('boss', 0.28, 0.78);
    s.cooldowns.invert = p.cd;
  }

  function syncCalculusBuff(s) {
    const m = moveByMode(s.owner, 'newton-calculus');
    if (!m) {
      s.calculus.active = false; s.calculus.dmgMul = 1;
      removeCalculusBuffs(s);
      return;
    }
    const lv = rank(m);
    s.calculus.active = true;
    const p = profile(s.owner, m);
    s.calculus.dmgMul = p.dmgMul;
    if (s.calculus.lastLvl !== lv) {
      s.calculus.lastLvl = lv;
      removeCalculusBuffs(s);
      if (Number.isFinite(s.owner.spdMul)) { s.owner.spdMul += p.spdBonus; s.spdApplied = p.spdBonus; }
      if (Number.isFinite(s.owner.critChance)) { s.owner.critChance += p.critBonus; s.critApplied = p.critBonus; }
    }
  }

  function lineHitEnemies(x0, y0, x1, y1, halfW) {
    const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
    const segLen = Math.max(1, dist(x0, y0, x1, y1));
    const list = enemiesIn(mx, my, segLen * 0.5 + halfW + 18);
    const dx = (x1 - x0) / segLen, dy = (y1 - y0) / segLen;
    const out = [];
    for (const e of list) {
      const rx = e.x - x0, ry = e.y - y0;
      const proj = rx * dx + ry * dy;
      if (proj < -halfW || proj > segLen + halfW) continue;
      const perp = Math.abs(rx * -dy + ry * dx);
      if (perp <= halfW + (e.r || 12)) out.push(e);
    }
    return out;
  }

  // Saturn's rings slice hostile projectiles!
  function preResolveSaturnRings(owner) {
    const s = stateFor(owner);
    const mOrb = moveByMode(owner, 'newton-cradle');
    if (!s || !mOrb) return;
    const p = profile(owner, mOrb);
    const projs = G.Projectiles?.list || G.Combat?.enemyProjectiles;
    if (!Array.isArray(projs)) return;
    for (let i = 0; i < p.planets; i++) {
      const pl = PLANETS[i % PLANETS.length];
      if (!pl.ring) continue;
      const ang = s.planetAngles[i];
      const rx = pl.orbit * p.scale, ry = pl.orbit * 0.68 * p.scale;
      const px = owner.x + Math.cos(ang) * rx;
      const py = owner.y + Math.sin(ang) * ry;
      for (const pr of projs) {
        if (!pr || pr.dead || pr.friendly || pr.owner === owner) continue;
        if (dist(px, py, pr.x, pr.y) <= pl.r * 2.2) pr.dead = true;
      }
    }
  }

  function tickActor(owner, dt) {
    const s = stateFor(owner);
    if (!s || !stateLegal(s) || dt <= 0) return;

    s.clock += dt;
    s.moving = dist(s.prevX, s.prevY, owner.x, owner.y) > 0.45;
    s.prevX = owner.x;
    s.prevY = owner.y;
    if (s.impactFrame > 0) s.impactFrame = Math.max(0, s.impactFrame - dt);

    if (s.pose) {
      s.pose.age += dt;
      if (s.pose.age >= s.pose.ttl) s.pose = null;
    }
    syncCalculusBuff(s);

    // 1. Gravity Apple Orchard (Plant trees + drop ripe apples on enemies walking under them!)
    const mApple = moveByMode(owner, 'newton-apple');
    if (mApple) {
      const pa = profile(owner, mApple);
      s.cooldowns.tree -= dt;
      if (s.cooldowns.tree <= 0) plantAppleTree(s, mApple);
      // Direct fallback apple drop so Lv.1 feels snappy immediately
      s.cooldowns.appleDirect -= dt;
      if (s.cooldowns.appleDirect <= 0) {
        const list = enemiesIn(owner.x, owner.y, 290);
        if (list.length) {
          const t = list[0];
          spawnAppleDrop(s, mApple, pa, t.x, t.y, 165);
          s.cooldowns.appleDirect = Math.max(1.05, 1.55 * cdMul(owner));
        } else {
          s.cooldowns.appleDirect = 0.35;
        }
      }
      for (let i = s.trees.length - 1; i >= 0; i--) {
        if (!stateLegal(s)) return;
        const tr = s.trees[i];
        tr.age += dt;
        if (tr.shakeT > 0) tr.shakeT = Math.max(0, tr.shakeT - dt);
        if (tr.planetShakeCd > 0) tr.planetShakeCd = Math.max(0, tr.planetShakeCd - dt);
        tr.dropCd -= dt;
        if (tr.dropCd <= 0) {
          const under = enemiesIn(tr.x, tr.y, tr.r);
          if (under.length) {
            const tgt = under[Math.floor(Math.random() * under.length)];
            spawnAppleDrop(s, mApple, pa, tgt.x, tgt.y, 82);
            tr.shakeT = 0.18;
            tr.dropCd = 1.35 * cdMul(owner);
          } else {
            tr.dropCd = 0.25;
          }
        }
        if (tr.age >= tr.ttl) s.trees.splice(i, 1);
      }
    }

    // 2. Kepler Solar System Orbiting Planets (Kepler's 2nd Law: faster near perihelion!)
    const mOrb = moveByMode(owner, 'newton-cradle');
    if (mOrb) {
      const po = profile(owner, mOrb);
      for (let i = 0; i < po.planets; i++) {
        const pl = PLANETS[i % PLANETS.length];
        // Kepler's 2nd Law: angular speed surges when cos(angle) > 0 (perihelion)!
        const keplerBoost = 1 + pl.ecc * 1.8 * Math.cos(s.planetAngles[i]);
        s.planetAngles[i] = (s.planetAngles[i] + pl.spd * keplerBoost * dt) % TAU;
        const rx = pl.orbit * po.scale;
        const ry = pl.orbit * 0.68 * po.scale;
        const px = owner.x + Math.cos(s.planetAngles[i]) * rx;
        const py = owner.y + Math.sin(s.planetAngles[i]) * ry;
        magnetGems(px, py, pl.r * 3.8, 1.8);
        // SYNERGY: Orbiting planets sweeping past a Golden Apple Tree shake ripe apples loose!
        if (mApple && s.trees.length) {
          const pa = profile(owner, mApple);
          for (const tr of s.trees) {
            if (tr.planetShakeCd <= 0 && dist(px, py, tr.x, tr.y) <= pl.r + 42) {
              tr.planetShakeCd = 1.6;
              tr.shakeT = 0.28;
              const under = enemiesIn(tr.x, tr.y, tr.r + 80);
              for (let k = 0; k < 2; k++) {
                const tgt = under[k % Math.max(1, under.length)];
                if (tgt) spawnAppleDrop(s, mApple, pa, tgt.x, tgt.y, 85 + k * 14);
              }
            }
          }
        }
        for (const e of enemiesIn(px, py, pl.r + 22)) {
          if (!stateLegal(s)) break;
          const key = `${i}:${e.id}`;
          if ((s.planetHits.get(key) || 0) > s.clock) continue;
          s.planetHits.set(key, s.clock + 0.36);
          dealDamage(s, e, po.dmg * (keplerBoost > 1.1 ? 1.25 : 1), mOrb, {
            kb: isBossEnemy(e) ? 8 : 55,
            kx: -Math.sin(s.planetAngles[i]), ky: Math.cos(s.planetAngles[i]),
            color: pl.c1, bossMul: 0.26,
          });
        }
      }
      if (s.planetHits.size > 160) {
        for (const [k, until] of s.planetHits) if (until <= s.clock) s.planetHits.delete(k);
      }
    }

    // 3. Universal Gravitation — Celestial Meteor Strike
    const mGrav = moveByMode(owner, 'newton-gravity');
    if (mGrav) {
      s.cooldowns.meteor -= dt;
      if (s.cooldowns.meteor <= 0) castMeteor(s, mGrav);
    }

    // 3.5. Lunar Tidal Slash (Lv.5)
    const mTide = moveByMode(owner, 'newton-tide');
    if (mTide) {
      s.cooldowns.tide -= dt;
      if (s.cooldowns.tide <= 0) castTide(s, mTide);
    }

    // 4. 1666 Tri-Prism Optical Web & Supernova
    const mOpt = moveByMode(owner, 'newton-optics');
    if (mOpt) {
      s.cooldowns.optics -= dt;
      if (s.cooldowns.optics <= 0) castOptics(s, mOpt);
    }

    // 5. Anti-Gravity Sovereign Lift & Slam
    const mCalc = moveByMode(owner, 'newton-calculus');
    if (mCalc) {
      s.cooldowns.invert -= dt;
      if (s.cooldowns.invert <= 0) castGravityInvert(s, mCalc);
    }

    // Update Falling Apples
    for (let i = s.fallingApples.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const a = s.fallingApples[i];
      if (a.phase === 'drop') {
        a.vz += a.g * dt;
        a.z -= a.vz * dt;
        if (a.z <= 0) {
          a.z = 0;
          const superApple = a.bounceCount >= 2;
          const hitR = superApple ? a.splashR * 1.35 : a.splashR;
          s.bursts.push({ x: a.x, y: a.y, r: hitR, age: 0, ttl: superApple ? 0.30 : 0.24, color: superApple ? '#fbbf24' : '#dc2626', ring: '#fde047', kind: 'apple' });
          const hits = enemiesIn(a.x, a.y, hitR);
          let mainVictim = null;
          for (const e of hits) {
            if (!stateLegal(s)) break;
            if (!mainVictim) mainVictim = e;
            a.seen.add(e);
            dealDamage(s, e, e === mainVictim ? a.dmg * 1.15 : a.dmg * 0.65, a.move, { bossMul: 0.32 });
          }
          if (a.bouncesLeft > 0 && stateLegal(s)) {
            const nextList = enemiesIn(a.x, a.y, 185).filter(e => !a.seen.has(e));
            const nextT = nextList[0] || enemiesIn(a.x, a.y, 185).find(e => e !== mainVictim);
            if (nextT) {
              a.bouncesLeft--; a.bounceCount++; a.phase = 'rebound';
              a.sx = a.x; a.sy = a.y; a.tx = nextT.x; a.ty = nextT.y;
              a.t = 0; a.dur = 0.25; a.dmg = Math.round(a.dmg * 1.12); a.arcTrail = [];
              continue;
            }
          }
          s.fallingApples.splice(i, 1);
        }
      } else {
        a.t += dt;
        const u = clamp(a.t / a.dur, 0, 1);
        a.x = a.sx + (a.tx - a.sx) * u;
        a.y = a.sy + (a.ty - a.sy) * u;
        a.z = 4 * 80 * u * (1 - u);
        a.arcTrail.push({ x: a.x, y: a.y - a.z - 10 });
        if (a.arcTrail.length > 9) a.arcTrail.shift();
        if (u >= 1) { a.z = 0; a.phase = 'drop'; a.vz = 1100; }
      }
    }

    // Update Falling Celestial Meteors & Molten Gravity Craters
    for (let i = s.meteors.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const m = s.meteors[i];
      if (m.delay > 0) { m.delay -= dt; continue; }
      m.age += dt;
      // Pull nearby enemies toward impact center during gravity lock-on!
      for (const e of enemiesIn(m.tx, m.ty, m.r * 1.18)) {
        const d = dist(m.tx, m.ty, e.x, e.y);
        if (d > 10) {
          const pull = (isBossEnemy(e) ? 35 : 155) * dt;
          const nx = e.x + ((m.tx - e.x) / d) * pull;
          const ny = e.y + ((m.ty - e.y) / d) * pull;
          if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
        }
      }
      if (!m.impacted && m.age >= m.dur) {
        m.impacted = true;
        impactMeteor(s, m);
        s.meteors.splice(i, 1);
      }
    }
    for (let i = s.craters.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const cr = s.craters[i];
      cr.age += dt;
      cr.tickT -= dt;
      if (cr.tickT <= 0) {
        cr.tickT = 0.36;
        for (const e of enemiesIn(cr.x, cr.y, cr.r)) {
          if (!stateLegal(s)) break;
          if (typeof e.applySlow === 'function') e.applySlow(isBossEnemy(e) ? 0.82 : 0.52, 0.42);
          dealDamage(s, e, cr.dmg, cr.move, { color: '#fb923c', bossMul: 0.26 });
        }
      }
      if (cr.age >= cr.ttl) s.craters.splice(i, 1);
    }

    // Update Lunar Tidal Slash Waves (herd enemies + irrigate Golden Apple Trees!)
    for (let i = s.tides.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const td = s.tides[i];
      td.age += dt;
      td.x += td.vx * dt;
      td.y += td.vy * dt;
      for (const e of enemiesIn(td.x, td.y, td.width * 0.52)) {
        if (!stateLegal(s)) break;
        if (td.hit.has(e)) continue;
        td.hit.add(e);
        dealDamage(s, e, td.dmg, td.move, {
          kb: isBossEnemy(e) ? 20 : 120, kx: Math.cos(td.ang), ky: Math.sin(td.ang),
          color: '#38bdf8', bossMul: 0.28,
        });
      }
      // SYNERGY: Tidal wave irrigates Golden Apple Trees -> extends life & drops 3 ripe golden apples!
      if (mApple) {
        const pa = profile(owner, mApple);
        for (const tr of s.trees) {
          if (!td.irrigated.has(tr) && dist(td.x, td.y, tr.x, tr.y) <= td.width * 0.65) {
            td.irrigated.add(tr);
            tr.ttl = Math.min(24, tr.ttl + 4.0);
            tr.shakeT = 0.42;
            s.bursts.push({ x: tr.x, y: tr.y, r: 58, age: 0, ttl: 0.30, color: '#38bdf8', ring: '#fde047', kind: 'tide' });
            const nearby = enemiesIn(tr.x, tr.y, tr.r + 90);
            for (let k = 0; k < 3; k++) {
              const tgt = nearby[k % Math.max(1, nearby.length)];
              if (tgt) spawnAppleDrop(s, mApple, pa, tgt.x, tgt.y, 92 + k * 12);
            }
          }
        }
      }
      if (td.age >= td.ttl || G.World?.isWall?.(td.x, td.y)) s.tides.splice(i, 1);
    }

    // Update 1666 Tri-Prism Optical Web & Supernova (Rotating converging crystal prisms!)
    for (let i = s.optics.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const o = s.optics[i];
      o.age += dt;
      // Dynamically spin & tighten the 3 crystal prisms around the center!
      const webProg = clamp((o.age - o.incidentT) / o.webT, 0, 1);
      const curR = o.orbitR * (1 - webProg * 0.48);
      const spin = o.baseA + webProg * 2.8;
      for (let k = 0; k < 3; k++) {
        o.prisms[k].x = o.cx + Math.cos(spin + (k * TAU) / 3) * curR;
        o.prisms[k].y = o.cy + Math.sin(spin + (k * TAU) / 3) * curR * 0.78;
      }
      if (o.age >= o.incidentT && o.age <= o.incidentT + o.webT && o.age >= o.nextTick) {
        o.nextTick += 0.24;
        const hitSet = new Set();
        // Refracted rainbow beams bounce across all 3 prisms + sweep through center!
        const edges = [[o.prisms[0], o.prisms[1]], [o.prisms[1], o.prisms[2]], [o.prisms[2], o.prisms[0]]];
        for (const [a, b] of edges) {
          for (const e of lineHitEnemies(a.x, a.y, b.x, b.y, 32)) {
            if (!stateLegal(s)) break;
            if (hitSet.has(e)) continue;
            hitSet.add(e);
            dealDamage(s, e, o.beamDmg, o.move, { critBonus: 0.22, color: SPECTRUM[Math.floor(o.age * 10) % 7], bossMul: 0.24 });
          }
        }
        for (const e of enemiesIn(o.cx, o.cy, 150)) {
          if (!stateLegal(s)) break;
          if (hitSet.has(e)) continue;
          hitSet.add(e);
          dealDamage(s, e, o.beamDmg * 0.92, o.move, { critBonus: 0.20, color: '#fde047', bossMul: 0.22 });
        }
      }
      if (!o.novaDone && o.age >= o.incidentT + o.webT) {
        o.novaDone = true;
        s.impactFrame = Math.max(s.impactFrame, 0.14);
        s.bursts.push({ x: o.cx, y: o.cy, r: o.novaRadius, age: 0, ttl: 0.62, color: '#ffffff', ring: '#d946ef', kind: 'supernova' });
        magnetGems(o.cx, o.cy, o.novaRadius * 1.9, 4.5);
        for (const e of enemiesIn(o.cx, o.cy, o.novaRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, o.novaDmg, o.move, { bossMul: 0.22 });
        }
        G.Audio?.play?.('boom', 0.44, 0.95);
      }
      if (o.age >= o.ttl) s.optics.splice(i, 1);
    }

    // Update Anti-Gravity Inversions (Lift enemies up, then SLAM down!)
    for (let i = s.inversions.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const inv = s.inversions[i];
      inv.age += dt;
      if (inv.age < inv.liftDur) {
        for (const e of inv.victims) {
          if (!targetable(e)) continue;
          if (typeof e.applySlow === 'function') e.applySlow(isBossEnemy(e) ? 0.65 : 0.15, 0.25);
        }
      } else if (!inv.slammed) {
        inv.slammed = true;
        s.impactFrame = Math.max(s.impactFrame, 0.10);
        s.bursts.push({ x: inv.x, y: inv.y, r: inv.r * 1.08, age: 0, ttl: 0.42, color: '#38bdf8', ring: '#fde047', kind: 'slam' });
        for (const e of enemiesIn(inv.x, inv.y, inv.r * 1.08)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, inv.dmg, inv.move, { bossMul: 0.28 });
        }
        G.Audio?.play?.('boom', 0.34, 0.80);
      }
      if (inv.age >= inv.ttl) s.inversions.splice(i, 1);
    }

    for (let i = s.bursts.length - 1; i >= 0; i--) { s.bursts[i].age += dt; if (s.bursts[i].age >= s.bursts[i].ttl) s.bursts.splice(i, 1); }
    for (let i = s.crashSparks.length - 1; i >= 0; i--) { s.crashSparks[i].age += dt; if (s.crashSparks[i].age >= s.crashSparks[i].ttl) s.crashSparks.splice(i, 1); }
  }

  // --- Ground-plane VFX ---
  function drawGround(ctx, s) {
    const owner = s.owner;

    // 0. Anti-Gravity Sovereign Rotating Golden Astrolabe under Newton!
    if (s.calculus.active) {
      ctx.save();
      ctx.translate(owner.x, owner.y + 4);
      ctx.scale(1, 0.66);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.stroke();
      ctx.rotate(s.clock * 1.8);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // 1. Subtle 2.5D Kepler Elliptical Orbit Paths around Newton!
    const mOrb = moveByMode(owner, 'newton-cradle');
    if (mOrb) {
      const po = profile(owner, mOrb);
      ctx.save();
      ctx.translate(owner.x, owner.y);
      for (let i = 0; i < po.planets; i++) {
        const pl = PLANETS[i % PLANETS.length];
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, pl.orbit * po.scale, pl.orbit * 0.68 * po.scale, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Gravity Apple Tree subtle ground shadow & gravity ring
    for (const tr of s.trees) {
      const fade = clamp(Math.min(tr.age * 4, (tr.ttl - tr.age) * 2), 0, 1);
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.scale(1, 0.68);
      ctx.globalAlpha = 0.55 * fade;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(0, 0, tr.r, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // 2.5 Molten Gravity Craters & Meteor Lock-On Gravity Circles!
    for (const cr of s.craters) {
      const fade = clamp(1 - cr.age / cr.ttl, 0, 1);
      ctx.save();
      ctx.translate(cr.x, cr.y);
      ctx.scale(1, 0.68);
      ctx.globalAlpha = fade * 0.82;
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, cr.r);
      g.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
      g.addColorStop(0.55, 'rgba(124, 45, 18, 0.55)');
      g.addColorStop(0.88, 'rgba(88, 28, 135, 0.32)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, cr.r, 0, TAU); ctx.fill();
      // Glowing magma fissures
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6 + 0.3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.lineTo(Math.cos(a + 0.14) * cr.r * 0.55, Math.sin(a + 0.14) * cr.r * 0.55);
        ctx.lineTo(Math.cos(a - 0.08) * cr.r * 0.88, Math.sin(a - 0.08) * cr.r * 0.88);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const m of s.meteors) {
      if (m.delay > 0) continue;
      const p = clamp(m.age / m.dur, 0, 1);
      ctx.save();
      ctx.translate(m.tx, m.ty);
      ctx.scale(1, 0.68);
      // Purple-gold Universal Gravitation pull circle (Fujitora style!)
      const g = ctx.createRadialGradient(0, 0, 6, 0, 0, m.r);
      g.addColorStop(0, 'rgba(192, 132, 252, 0.42)');
      g.addColorStop(0.65, 'rgba(126, 34, 206, 0.26)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, m.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, m.r * (1 - p * 0.25), 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 7]);
      ctx.rotate(s.clock * 4.5);
      ctx.beginPath(); ctx.arc(0, 0, m.r * 0.72, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      // Growing dark shadow of descending meteor
      ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
      ctx.beginPath(); ctx.arc(0, 0, m.rockR * (0.35 + 0.95 * p), 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 3. Anti-Gravity Inversion Lift Rings
    for (const inv of s.inversions) {
      const p = clamp(inv.age / inv.liftDur, 0, 1);
      ctx.save();
      ctx.translate(inv.x, inv.y);
      ctx.scale(1, 0.70);
      ctx.globalAlpha = inv.slammed ? clamp(1 - (inv.age - inv.liftDur) / 0.4, 0, 1) : 0.75;
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, inv.r);
      g.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
      g.addColorStop(0.7, 'rgba(139, 92, 246, 0.24)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, inv.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, inv.r * (0.4 + 0.6 * p), 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // 4. Shockwave Bursts
    for (const b of s.bursts) {
      const t = clamp(b.age / b.ttl, 0, 1);
      const curR = b.r * (0.25 + 0.75 * Math.pow(t, 0.52));
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1, 0.74);
      ctx.globalAlpha = (1 - t) * 0.88;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, curR * 0.68, 0, TAU); ctx.fill();
      ctx.strokeStyle = b.ring;
      ctx.lineWidth = b.kind === 'supernova' ? 12 * (1 - t) + 2 : 4 * (1 - t) + 1;
      ctx.beginPath(); ctx.arc(0, 0, curR, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  // --- Air-plane VFX ---
  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Living Golden Apple Trees (lush 2.5D canopy + glowing ripe red apples!)
    for (const tr of s.trees) {
      const fade = clamp(Math.min(tr.age * 4, (tr.ttl - tr.age) * 2), 0, 1);
      const sway = tr.shakeT > 0 ? Math.sin(tr.shakeT * 55) * 6 : Math.sin(s.clock * 2.4 + tr.x) * 1.5;
      ctx.save();
      ctx.translate(tr.x + sway, tr.y);
      ctx.globalAlpha = fade;
      // Sturdy tree trunk
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(-5, -34, 10, 34);
      ctx.strokeRect(-5, -34, 10, 34);
      // Lush layered golden-emerald canopy
      const puffs = [[0, -48, 22], [-16, -40, 16], [16, -40, 16], [0, -36, 18]];
      for (const [px, py, pr] of puffs) {
        const g = ctx.createRadialGradient(px - 4, py - 4, 2, px, py, pr);
        g.addColorStop(0, '#86efac');
        g.addColorStop(0.6, '#16a34a');
        g.addColorStop(1, '#14532d');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#052e16'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      // Glowing ripe red apples hanging in canopy!
      for (const [ax, ay] of [[-12, -42], [11, -44], [0, -52], [6, -34]]) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(ax, ay, 4.2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(ax - 1.2, ay - 1.2, 1.3, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    // 2. 3D Shaded Kepler Solar System Planets (with Saturn's Ring & Earth's Moon!)
    const mOrb = moveByMode(owner, 'newton-cradle');
    if (mOrb) {
      const po = profile(owner, mOrb);
      for (let i = 0; i < po.planets; i++) {
        const pl = PLANETS[i % PLANETS.length];
        const ang = s.planetAngles[i];
        const rx = pl.orbit * po.scale, ry = pl.orbit * 0.68 * po.scale;
        const px = owner.x + Math.cos(ang) * rx;
        const py = owner.y - 12 + Math.sin(ang) * ry;
        const r = pl.r * Math.min(1.4, po.scale);

        ctx.save();
        ctx.translate(px, py);
        // Comet speed trail at perihelion!
        const tx = Math.sin(ang) * 26, ty = -Math.cos(ang) * 18;
        ctx.strokeStyle = pl.c1;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = r * 0.85;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.globalAlpha = 1;

        // Back ring half (Saturn/Uranus)
        if (pl.ring) {
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.ellipse(0, 0, r * 2.0, r * 0.65, -0.25, Math.PI, TAU); ctx.stroke();
        }
        // 3D shaded planet sphere
        const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.15, 0, 0, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, pl.c1);
        g.addColorStop(1, pl.c2);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6; ctx.stroke();

        // Front ring half
        if (pl.ring) {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.ellipse(0, 0, r * 2.0, r * 0.65, -0.25, 0, Math.PI); ctx.stroke();
        }
        // Earth's orbiting tiny Moon!
        if (pl.moon) {
          const ma = s.clock * 7.5;
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath(); ctx.arc(Math.cos(ma) * (r + 8), Math.sin(ma) * (r + 5), 3.4, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
    }

    // 3. Falling Gravity Apples
    for (const a of s.fallingApples) {
      const ay = a.y - a.z - 12;
      ctx.save();
      if (a.arcTrail.length > 1) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        for (let k = 0; k < a.arcTrail.length; k++) {
          if (k === 0) ctx.moveTo(a.arcTrail[k].x, a.arcTrail[k].y);
          else ctx.lineTo(a.arcTrail[k].x, a.arcTrail[k].y);
        }
        ctx.stroke();
      }
      ctx.translate(a.x, ay);
      const isSuper = a.bounceCount >= 2;
      const r = 10 + Math.min(6, a.bounceCount * 2.0);
      ctx.fillStyle = isSuper ? '#f59e0b' : '#dc2626'; ctx.strokeStyle = isSuper ? '#fef08a' : '#0f172a'; ctx.lineWidth = isSuper ? 2.8 : 2.2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isSuper ? '#ffffff' : '#fecaca'; ctx.beginPath(); ctx.arc(-3, -3, 3.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.ellipse(4, -r - 2, 4.5, 2.4, -0.4, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 3.5. Lunar Tidal Slash Sweeping Tsunami Crescents!
    for (const td of s.tides) {
      const fade = clamp(1 - td.age / td.ttl, 0, 1);
      ctx.save();
      ctx.translate(td.x, td.y - 12);
      ctx.rotate(td.ang);
      ctx.globalAlpha = 0.90 * fade;
      ctx.globalCompositeOperation = 'lighter';
      // Outer azure tsunami crescent
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-td.width * 0.25, 0, td.width * 0.56, -0.95, 0.95); ctx.stroke();
      // Inner luminous silver-white foam crest
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(-td.width * 0.20, 0, td.width * 0.56, -0.82, 0.82); ctx.stroke();
      ctx.restore();
    }

    // 4. Celestial Gravity Meteors (Blazing Atmospheric Entry Trail + Molten Core!)
    for (const m of s.meteors) {
      if (m.delay > 0) continue;
      const p = clamp(m.age / m.dur, 0, 1);
      const ease = p * p;
      const sx = m.tx + 240, sy = m.ty - 380;
      const mx = sx + (m.tx - sx) * ease;
      const my = sy + (m.ty - sy) * ease;
      const r = m.rockR * (0.72 + 0.38 * p);

      ctx.save();
      // Blazing diagonal atmospheric entry plasma cone
      const grad = ctx.createLinearGradient(mx, my, mx + 120, my - 190);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(0.28, 'rgba(251, 146, 60, 0.85)');
      grad.addColorStop(0.68, 'rgba(192, 132, 252, 0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = r * 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + 120, my - 190); ctx.stroke();

      // Meteor rocky body with molten fissures
      ctx.translate(mx, my);
      const rg = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.15, 0, 0, r);
      rg.addColorStop(0, '#fef08a');
      rg.addColorStop(0.32, '#f97316');
      rg.addColorStop(0.72, '#7c2d12');
      rg.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Glowing magma cracks across the meteor
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.1); ctx.lineTo(0, r * 0.15); ctx.lineTo(r * 0.5, -r * 0.25);
      ctx.moveTo(0, r * 0.15); ctx.lineTo(-r * 0.15, r * 0.62);
      ctx.stroke();
      ctx.restore();
    }

    // 4b. Impact crash sparks
    for (const sp of s.crashSparks) {
      const t = sp.age / sp.ttl;
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = sp.color || '#fef08a'; ctx.lineWidth = 3.2;
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6 + t * 2.5;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); ctx.lineTo(Math.cos(a) * (20 + t * 16), Math.sin(a) * (20 + t * 16)); ctx.stroke();
      }
      ctx.restore();
    }

    // 5. 1666 Tri-Prism Optical Web (3 Floating Prisms + 7-Spectrum Refracting Laser Web!)
    for (const o of s.optics) {
      ctx.save();
      const [p0, p1, p2] = o.prisms;
      // White sunbeam from high sky into Prism 0!
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 14; ctx.globalAlpha = 0.94;
      ctx.beginPath(); ctx.moveTo(p0.x - 40, p0.y - 190); ctx.lineTo(p0.x, p0.y - 14); ctx.stroke();

      // Refracted 7-spectrum laser web bouncing between all 3 prisms!
      if (o.age >= o.incidentT && o.age <= o.incidentT + o.webT + 0.15) {
        ctx.globalCompositeOperation = 'lighter';
        const pairs = [[p0, p1], [p1, p2], [p2, p0]];
        for (let eIdx = 0; eIdx < pairs.length; eIdx++) {
          const [a, b] = pairs[eIdx];
          for (let c = 0; c < 7; c++) {
            const off = (c - 3) * 4.5;
            ctx.strokeStyle = SPECTRUM[c];
            ctx.lineWidth = 6.5;
            ctx.globalAlpha = 0.78;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y - 14 + off);
            ctx.lineTo(b.x, b.y - 14 + off);
            ctx.stroke();
          }
        }
        // Converging beams into center supernova core
        for (const pr of o.prisms) {
          ctx.strokeStyle = '#fde047'; ctx.lineWidth = 8; ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(pr.x, pr.y - 14); ctx.lineTo(o.cx, o.cy - 14); ctx.stroke();
        }
      }

      // Draw the 3 glowing crystal prisms
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.96;
      for (const pr of o.prisms) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.92)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y - 34); ctx.lineTo(pr.x + 20, pr.y + 2); ctx.lineTo(pr.x - 20, pr.y + 2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Anti-Gravity Upward Floating Energy Ribbons + Victim Levitation Columns
    for (const inv of s.inversions) {
      if (inv.slammed) continue;
      const p = clamp(inv.age / inv.liftDur, 0, 1);
      ctx.save();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6; ctx.globalAlpha = 0.78;
      for (const e of inv.victims) {
        if (!targetable(e)) continue;
        ctx.beginPath(); ctx.moveTo(e.x, e.y + 4); ctx.lineTo(e.x, e.y - 38 - p * 42); ctx.stroke();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(e.x, e.y - 18 - p * 26, (e.r || 12) + 4, 6, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
      }
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8 + inv.age * 2.5;
        const bx = inv.x + Math.cos(a) * inv.r * 0.65;
        const by = inv.y + Math.sin(a) * inv.r * 0.45;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 55 - p * 45); ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Brief Impact Speed Lines
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.5, 0, 0.55);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.2;
      for (let k = 0; k < 18; k++) {
        const a = (k * TAU) / 18 + s.clock * 8;
        ctx.beginPath(); ctx.moveTo(owner.x + Math.cos(a) * 65, owner.y + Math.sin(a) * 65);
        ctx.lineTo(owner.x + Math.cos(a) * 250, owner.y + Math.sin(a) * 250); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // --- Hook into G.Combat ---
  const C = G.Combat;
  const prevClear = C.clearFields;
  const prevResolve = C.resolve;
  const prevTick = C.tick;
  const prevDrawGround = C.drawGroundFields;
  const prevDrawAir = C.drawAirFields;

  C.clearFields = function (...args) { clear(); return prevClear.apply(this, args); };
  C.resolve = function (dt, pl, ...rest) {
    const p = pl || G.Game?.player;
    if (valid(p)) preResolveSaturnRings(p);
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

  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('newton-apple', (player, move) => ({ 黃金蘋果樹上限: profile(player, move).maxTrees }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-cradle', (player, move) => ({ 太陽系行星數: profile(player, move).planets }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-gravity', (player, move) => ({ 天墜隕星數: profile(player, move).meteors }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-tide', (player, move) => ({ 月潮浪刃數: profile(player, move).waves }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-optics', (player, move) => ({ 三稜鏡光譜束: profile(player, move).beams }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-calculus', (player, move) => ({ 反重力半徑: profile(player, move).radius }));
  }

  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        const mCalc = moveByMode(this, 'newton-calculus');
        if (mCalc && !s.calculus.saveUsed && rank(mCalc) >= 3 && this.hp - dmg <= 0) {
          s.calculus.saveUsed = true; s.invulnUntil = s.clock + 2.2;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.42));
          s.impactFrame = 0.14;
          s.bursts.push({ x: this.x, y: this.y, r: 240, age: 0, ttl: 0.48, color: '#38bdf8', ring: '#fde047', kind: 'rebound' });
          for (const e of enemiesIn(this.x, this.y, 240)) {
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            dealDamage(s, e, 190, mCalc, { kb: 180, kx: Math.cos(ang), ky: Math.sin(ang) });
          }
          return;
        }
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoNewton = {
    dex: DEX, MODES, supports, profile, stateFor, clear,
    activeFor: owner => stateFor(owner)?.pose || null,
    statusFor: (owner, move) => {
      const s = stateFor(owner);
      if (!s) return null;
      if (move?.digiMode === 'newton-cradle') return { label: `${profile(owner, move).planets}行星`, fraction: 0 };
      const cdMap = { 'newton-apple': 'tree', 'newton-gravity': 'meteor', 'newton-tide': 'tide', 'newton-optics': 'optics', 'newton-calculus': 'invert' };
      const cdKey = cdMap[move?.digiMode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '蘋果林', fraction: 0 };
    },
  };
})();
