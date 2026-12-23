/* Isaac Newton (dex 30025) v4 — JoJo x One Piece x DBZ Boss-Tier Classical Physics Combat.
 *
 * Zero textbook labels — pure anime combat impact, kinetic chain reactions & player positioning synergy:
 *   Lv.1 naruto-newton          (newton-apple)    : Meteor Gravity Apples — crimson-black aura apples slam vertically from sky with shockwave cracks, applying Heavy Gravity mark & bouncing parabolically to chain-smash heads (NinjaToolBounce eligible!).
 *   Lv.2 naruto-newton-cradle   (newton-cradle)   : Giant Newton's Cradle Domino Bowling — huge chrome spheres slam & launch momentum waves; struck enemies become LIVE BOWLING BALLS flying backward and triggering explosive momentum-chain domino bursts on every foe they collide into!
 *   Lv.4 naruto-newton-gravity  (newton-gravity)  : Conqueror's Universal Gravitation — black-red haki lightning abyss crushes & swirls hordes inward; colliding enemies violently slam into each other with crimson sparks, then collapse scaled by gathered mass (2x vs Heavy-marked foes!).
 *   Lv.6 naruto-newton-optics   (newton-optics)   : 1666 Prism Aurora Cannon — golden full-sun -> thick pure white beam -> crystal prism -> colossal DBZ-scale 7-spectrum sweeping aurora beams -> twin-prism reconvergence purple-gold supernova wipe!
 *   Lv.8 naruto-newton-calculus (newton-calculus) : Celestial Trajectory Awakening — permanent Boss aura (speed/crit/damage), periodic high-speed golden orbital slashes piercing high-threat targets across the arena, and Lv.3 lethal-save Inertia Rebound!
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
    'newton-optics',
    'newton-calculus',
  ]);
  const SPECTRUM = [
    { color: '#ff2d55', angleOff: -0.42, lenMul: 1.22, dmgMul: 0.94, crit: 0.08 },
    { color: '#ff7b00', angleOff: -0.28, lenMul: 1.15, dmgMul: 0.98, crit: 0.12 },
    { color: '#ffd60a', angleOff: -0.14, lenMul: 1.08, dmgMul: 1.02, crit: 0.16 },
    { color: '#22c55e', angleOff:  0.00, lenMul: 1.02, dmgMul: 1.06, crit: 0.20 },
    { color: '#00d2ff', angleOff:  0.14, lenMul: 0.96, dmgMul: 1.12, crit: 0.26 },
    { color: '#4f46e5', angleOff:  0.28, lenMul: 0.91, dmgMul: 1.18, crit: 0.32 },
    { color: '#c026d3', angleOff:  0.42, lenMul: 0.86, dmgMul: 1.28, crit: 0.42 },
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
        cooldowns: { apple: 0.35, cradle: 1.5, gravity: 3.4, optics: 7.0, calculus: 5.5 },
        pose: null,
        fallingApples: [], // Meteor gravity apples with parabolic 3rd-law chain smashes!
        cradles: [],       // Giant chrome Newton's Cradle battlefield stages
        bowlingFoes: [],   // LIVE BOWLING ENEMIES flying backward & domino-exploding other foes!
        wells: [],         // Conqueror's Haki Universal Gravitation wells
        crashSparks: [],   // Enemy-enemy collision shock sparks
        optics: [],        // 1666 Prism Aurora Cannon + Supernova
        orbitalSlashes: [],// High-speed golden celestial trajectory slashes
        bursts: [],
        heavyMarks: new Map(), // enemy -> until (2x gravity crush synergy!)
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
        cd: Math.max(1.02, (1.82 - (lv - 1) * 0.14) * cm),
        count: Math.min(6, 1 + Math.floor((lv - 1) / 2) + qb),
        bounces: Math.min(8, bounces),
        dmg: Math.round((24 + (lv - 1) * 8) * atkScale(owner, move)),
        range: 320 + lv * 22,
        splashR: Math.round((42 + lv * 4) * gm),
      };
    }
    if (mode === 'newton-cradle') {
      return {
        cd: Math.max(3.5, (5.9 - (lv - 1) * 0.40) * cm),
        spheres: Math.min(7, 3 + lv + Math.floor(qb / 3)),
        dmg: Math.round((76 + (lv - 1) * 24) * atkScale(owner, move)),
        dominoDmg: Math.round((68 + (lv - 1) * 22) * atkScale(owner, move)),
        sweepR: Math.round((136 + lv * 14) * gm),
      };
    }
    if (mode === 'newton-gravity') {
      return {
        cd: Math.max(7.0, (11.8 - (lv - 1) * 0.78) * cm),
        wells: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((188 + (lv - 1) * 20) * gm),
        duration: 2.3 + (lv - 1) * 0.18,
        collideDmg: Math.round((46 + (lv - 1) * 15) * atkScale(owner, move)),
        collapseBase: Math.round((520 + (lv - 1) * 165) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-optics') {
      return {
        cd: Math.max(15.5, (23.8 - (lv - 1) * 1.4) * cm),
        beams: Math.min(11, 7 + Math.floor(qb / 2)),
        length: Math.round((465 + (lv - 1) * 44) * gm),
        beamDmg: Math.round((148 + (lv - 1) * 46) * atkScale(owner, move)),
        novaRadius: Math.round((430 + (lv - 1) * 40) * gm),
        novaDmg: Math.round((1380 + (lv - 1) * 420) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-calculus') {
      return {
        cd: Math.max(7.8, (13.0 - (lv - 1) * 0.85) * cm),
        slashes: Math.min(8, 3 + lv + Math.floor(qb / 2)),
        dmg: Math.round((145 + (lv - 1) * 45) * atkScale(owner, move)),
        spdBonus: 0.12 + (lv - 1) * 0.03,
        critBonus: 0.15 + (lv - 1) * 0.04,
        dmgMul: 1.14 + (lv - 1) * 0.06,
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
        if (i !== j && dist(e.x, e.y, list[j].x, list[j].y) <= 120) score += 1;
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
    const color = opts.color || (move?.digiMode === 'newton-optics' ? '#fde047' : move?.digiMode === 'newton-gravity' ? '#f43f5e' : move?.digiMode === 'newton-calculus' ? '#38bdf8' : '#fca5a5');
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

  // --- Skill 1: Meteor Gravity Apples ---
  function castApple(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range);
    if (!list.length) { s.cooldowns.apple = 0.28; return; }
    list.sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    setPose(s, 'apple', Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x), 0.28);

    for (let i = 0; i < p.count; i++) {
      const tgt = list[i % list.length];
      const tx = tgt.x + (i >= list.length ? (Math.random() - 0.5) * 30 : 0);
      const ty = tgt.y + (i >= list.length ? (Math.random() - 0.5) * 30 : 0);
      s.fallingApples.push({
        id: ++serial, move,
        phase: 'drop',
        sx: tx, sy: ty, tx, ty, x: tx, y: ty,
        z: 185 + i * 20, vz: 260, g: 2600,
        t: 0, dur: 0.26,
        bouncesLeft: p.bounces, bounceCount: 0,
        dmg: p.dmg, splashR: p.splashR,
        seen: new Set(), arcTrail: [],
      });
    }
    G.Audio?.play?.('hit', 0.22, 1.35);
    s.cooldowns.apple = p.cd;
  }

  // --- Skill 2: Giant Newton's Cradle DOMINO BOWLING ---
  function castCradle(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 260);
    if (!cluster) { s.cooldowns.cradle = 0.35; return; }
    const aim = Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x);
    setPose(s, 'cradle', aim, 0.55);

    const cx = (s.owner.x + cluster.x) * 0.5;
    const cy = (s.owner.y + cluster.y) * 0.5;
    s.cradles.push({
      move, cx, cy,
      spheres: p.spheres,
      dmg: p.dmg, dominoDmg: p.dominoDmg,
      sweepR: p.sweepR,
      age: 0, ttl: 1.42,
      rightHitDone: false, leftHitDone: false,
    });
    G.Audio?.play?.('crit', 0.28, 1.15);
    s.cooldowns.cradle = p.cd;
  }

  function triggerCradleSweep(s, cr, dirSign) {
    const hitCenterX = cr.cx + dirSign * 78;
    const hitCenterY = cr.cy + 14;
    s.bursts.push({ x: hitCenterX, y: hitCenterY, r: cr.sweepR * 0.78, age: 0, ttl: 0.30, color: '#fbbf24', ring: '#ffffff', kind: 'cradle' });
    const struck = enemiesIn(hitCenterX, hitCenterY, cr.sweepR);
    for (const e of struck) {
      if (!stateLegal(s)) break;
      dealDamage(s, e, cr.dmg, cr.move, { kb: isBossEnemy(e) ? 20 : 120, kx: dirSign, ky: 0, bossMul: 0.30 });
      // Turn non-boss struck enemies into LIVE BOWLING BALLS slamming into enemies behind them!
      if (!isBossEnemy(e) && targetable(e) && s.bowlingFoes.length < 18) {
        s.bowlingFoes.push({
          enemy: e,
          move: cr.move,
          vx: dirSign * 440,
          vy: (e.y - hitCenterY) * 1.4,
          age: 0, ttl: 0.36,
          dmg: cr.dominoDmg,
          hit: new Set([e]),
          chainDepth: 0,
        });
      }
    }
    G.Audio?.play?.('crit', 0.32, dirSign > 0 ? 1.25 : 1.02);
  }

  // --- Skill 3: Conqueror's Universal Gravitation ---
  function castGravity(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 330);
    if (!cluster) { s.cooldowns.gravity = 0.5; return; }
    setPose(s, 'gravity', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);

    for (let i = 0; i < p.wells; i++) {
      const offA = i === 0 ? 0 : (i * TAU) / p.wells;
      const wx = i === 0 ? cluster.x : clamp(cluster.x + Math.cos(offA) * 95, 40, (G.World?.w || 2000) - 40);
      const wy = i === 0 ? cluster.y : clamp(cluster.y + Math.sin(offA) * 95, 40, (G.World?.h || 2000) - 40);
      s.wells.push({
        move, x: wx, y: wy, r: p.radius,
        age: 0, ttl: p.duration,
        collideT: 0.26, collideDmg: p.collideDmg, collapseBase: p.collapseBase,
        capturedMass: 0, collapsed: false,
      });
    }
    G.Audio?.play?.('boss', 0.28, 0.72);
    s.cooldowns.gravity = p.cd;
  }

  // --- Skill 4: 1666 Prism Aurora Cannon (DBZ-scale 7-Spectrum Beam + Supernova!) ---
  function castOptics(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const aim = cluster ? Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'optics', aim, 1.55);
    s.impactFrame = 0.14;

    s.optics.push({
      move, cx: s.owner.x, cy: s.owner.y, baseAim: aim,
      beams: p.beams, length: p.length,
      beamDmg: p.beamDmg, novaRadius: p.novaRadius, novaDmg: p.novaDmg,
      age: 0, incidentT: 0.42, disperseT: 1.25, ttl: 2.05,
      nextTick: 0.42, novaDone: false,
    });
    G.Audio?.play?.('level', 0.36, 0.85);
    s.cooldowns.optics = p.cd;
  }

  // --- Skill 5: Celestial Trajectory Slashes (Boss Awakening!) ---
  function castCalculus(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 390).sort((a, b) => (b.hp || 0) - (a.hp || 0));
    if (!list.length) { s.cooldowns.calculus = 0.6; return; }
    setPose(s, 'calculus', Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x), 0.40);

    for (let i = 0; i < Math.min(p.slashes, list.length); i++) {
      const t = list[i];
      const ang = (Math.random() - 0.5) * 1.4;
      const len = 115;
      s.orbitalSlashes.push({
        move,
        x0: t.x - Math.cos(ang) * len * 0.5, y0: t.y - Math.sin(ang) * len * 0.5,
        x1: t.x + Math.cos(ang) * len * 0.5, y1: t.y + Math.sin(ang) * len * 0.5,
        dmg: p.dmg, age: 0, delay: i * 0.06, hitDone: false, ttl: 0.42 + i * 0.06,
      });
    }
    G.Audio?.play?.('crit', 0.30, 1.45);
    s.cooldowns.calculus = p.cd;
  }

  function syncCalculusBuff(s) {
    const m = moveByMode(s.owner, 'newton-calculus');
    if (!m) {
      s.calculus.active = false;
      s.calculus.dmgMul = 1;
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
      if (Number.isFinite(s.owner.spdMul)) {
        s.owner.spdMul += p.spdBonus;
        s.spdApplied = p.spdBonus;
      }
      if (Number.isFinite(s.owner.critChance)) {
        s.owner.critChance += p.critBonus;
        s.critApplied = p.critBonus;
      }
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
    for (const [e, until] of s.heavyMarks) {
      if (!targetable(e) || s.clock >= until) s.heavyMarks.delete(e);
    }

    syncCalculusBuff(s);

    const mApple = moveByMode(owner, 'newton-apple');
    if (mApple) {
      s.cooldowns.apple -= dt;
      if (s.cooldowns.apple <= 0) castApple(s, mApple);
    }
    const mCradle = moveByMode(owner, 'newton-cradle');
    if (mCradle) {
      s.cooldowns.cradle -= dt;
      if (s.cooldowns.cradle <= 0) castCradle(s, mCradle);
    }
    const mGrav = moveByMode(owner, 'newton-gravity');
    if (mGrav) {
      s.cooldowns.gravity -= dt;
      if (s.cooldowns.gravity <= 0) castGravity(s, mGrav);
    }
    const mOpt = moveByMode(owner, 'newton-optics');
    if (mOpt) {
      s.cooldowns.optics -= dt;
      if (s.cooldowns.optics <= 0) castOptics(s, mOpt);
    }
    const mCalc = moveByMode(owner, 'newton-calculus');
    if (mCalc) {
      s.cooldowns.calculus -= dt;
      if (s.cooldowns.calculus <= 0) castCalculus(s, mCalc);
    }

    // 1. Update Meteor Gravity Apples
    for (let i = s.fallingApples.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const a = s.fallingApples[i];
      if (a.phase === 'drop') {
        a.vz += a.g * dt;
        a.z -= a.vz * dt;
        if (a.z <= 0) {
          a.z = 0;
          s.bursts.push({ x: a.x, y: a.y, r: a.splashR, age: 0, ttl: 0.25, color: '#dc2626', ring: '#0f172a', kind: 'apple' });
          const hits = enemiesIn(a.x, a.y, a.splashR);
          let mainVictim = null;
          for (const e of hits) {
            if (!stateLegal(s)) break;
            if (!mainVictim) mainVictim = e;
            a.seen.add(e);
            s.heavyMarks.set(e, s.clock + 5.0); // Apply Heavy Gravity mark for synergy!
            dealDamage(s, e, e === mainVictim ? a.dmg * 1.18 : a.dmg * 0.65, a.move, { bossMul: 0.34 });
          }
          if (a.bouncesLeft > 0 && stateLegal(s)) {
            const nextList = enemiesIn(a.x, a.y, 190).filter(e => !a.seen.has(e));
            const nextT = nextList[0] || enemiesIn(a.x, a.y, 190).find(e => e !== mainVictim);
            if (nextT) {
              a.bouncesLeft--;
              a.bounceCount++;
              a.phase = 'rebound';
              a.sx = a.x; a.sy = a.y;
              a.tx = nextT.x; a.ty = nextT.y;
              a.t = 0; a.dur = 0.25;
              a.dmg = Math.round(a.dmg * 1.12);
              a.arcTrail = [];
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
        a.z = 4 * 82 * u * (1 - u);
        a.arcTrail.push({ x: a.x, y: a.y - a.z - 10 });
        if (a.arcTrail.length > 9) a.arcTrail.shift();
        if (u >= 1) {
          a.z = 0; a.phase = 'drop'; a.vz = 1100;
        }
      }
    }

    // 2. Update Giant Newton's Cradle Stages
    for (let i = s.cradles.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const cr = s.cradles[i];
      cr.age += dt;
      if (!cr.rightHitDone && cr.age >= 0.38) { cr.rightHitDone = true; triggerCradleSweep(s, cr, +1); }
      if (!cr.leftHitDone && cr.age >= 0.92) { cr.leftHitDone = true; triggerCradleSweep(s, cr, -1); }
      if (cr.age >= cr.ttl) s.cradles.splice(i, 1);
    }

    // 2b. Update LIVE BOWLING ENEMIES (True Domino Chain Reaction!)
    for (let i = s.bowlingFoes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const bf = s.bowlingFoes[i];
      bf.age += dt;
      if (!targetable(bf.enemy) || bf.age >= bf.ttl) {
        s.bowlingFoes.splice(i, 1);
        continue;
      }
      const nx = bf.enemy.x + bf.vx * dt;
      const ny = bf.enemy.y + bf.vy * dt;
      if (!G.World?.isWall?.(nx, ny)) {
        bf.enemy.x = nx;
        bf.enemy.y = ny;
      }
      bf.vx *= Math.pow(0.2, dt);
      bf.vy *= Math.pow(0.2, dt);

      // Collide with other enemies -> DOMINO MOMENTUM EXPLOSION!
      for (const other of enemiesIn(bf.enemy.x, bf.enemy.y, 34)) {
        if (!stateLegal(s)) break;
        if (bf.hit.has(other)) continue;
        bf.hit.add(other);
        s.crashSparks.push({ x: (bf.enemy.x + other.x) * 0.5, y: (bf.enemy.y + other.y) * 0.5 - 10, age: 0, ttl: 0.24, color: '#fbbf24' });
        s.bursts.push({ x: other.x, y: other.y, r: 52, age: 0, ttl: 0.22, color: '#fbbf24', ring: '#ffffff', kind: 'domino' });
        dealDamage(s, other, bf.dmg, bf.move, { kb: isBossEnemy(other) ? 16 : 95, kx: Math.sign(bf.vx) || 1, ky: 0, bossMul: 0.26 });
        // Domino chain propagation (up to depth 2)!
        if (!isBossEnemy(other) && bf.chainDepth < 2 && s.bowlingFoes.length < 22 && targetable(other)) {
          s.bowlingFoes.push({
            enemy: other, move: bf.move,
            vx: bf.vx * 0.85, vy: bf.vy * 0.85,
            age: 0, ttl: 0.28, dmg: bf.dmg * 0.9,
            hit: new Set([...bf.hit, other]),
            chainDepth: bf.chainDepth + 1,
          });
        }
      }
    }

    // 3. Update Conqueror's Universal Gravitation Wells
    for (let i = s.wells.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const w = s.wells[i];
      w.age += dt;
      w.collideT -= dt;
      magnetGems(w.x, w.y, w.r * 1.6, 2.8);

      const inside = enemiesIn(w.x, w.y, w.r);
      for (const e of inside) {
        const dx = w.x - e.x, dy = w.y - e.y;
        const d = Math.max(18, Math.hypot(dx, dy));
        const invSq = clamp((w.r * w.r) / (d * d), 0.75, 3.4);
        const pull = (isBossEnemy(e) ? 32 : 98 * invSq) * dt;
        const swirl = (isBossEnemy(e) ? 16 : 66) * dt;
        const nx = e.x + (dx / d) * pull + (-dy / d) * swirl;
        const ny = e.y + (dy / d) * pull + (dx / d) * swirl;
        if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
      }

      if (w.collideT <= 0 && w.age < w.ttl - 0.15) {
        w.collideT = 0.34;
        w.capturedMass = Math.max(w.capturedMass, inside.length);
        let sparks = 0;
        for (const e of inside) {
          if (!stateLegal(s)) break;
          const near = inside.filter(o => o !== e && dist(e.x, e.y, o.x, o.y) <= 48);
          if (near.length > 0 || inside.length === 1) {
            if (near.length > 0 && sparks < 5) {
              sparks++;
              s.crashSparks.push({ x: (e.x + near[0].x) * 0.5, y: (e.y + near[0].y) * 0.5 - 10, age: 0, ttl: 0.22, color: '#f43f5e' });
            }
            const heavyMul = s.heavyMarks.has(e) ? 1.55 : 1;
            dealDamage(s, e, w.collideDmg * heavyMul * (1 + Math.min(1.2, near.length * 0.25)), w.move, { bossMul: 0.28 });
          }
        }
      }

      if (w.age >= w.ttl && !w.collapsed) {
        w.collapsed = true;
        s.impactFrame = Math.max(s.impactFrame, 0.10);
        const massMul = 1 + Math.min(1.5, w.capturedMass * 0.11);
        s.bursts.push({ x: w.x, y: w.y, r: w.r * 1.15, age: 0, ttl: 0.46, color: '#dc2626', ring: '#0f172a', kind: 'gravity' });
        for (const e of enemiesIn(w.x, w.y, w.r * 1.15)) {
          if (!stateLegal(s)) break;
          const heavyMul = s.heavyMarks.has(e) ? 1.45 : 1;
          dealDamage(s, e, w.collapseBase * massMul * heavyMul, w.move, { bossMul: 0.28 });
        }
        G.Audio?.play?.('boom', 0.34, 0.76);
        s.wells.splice(i, 1);
      }
    }

    // 4. Update 1666 Prism Aurora Cannon + Supernova
    for (let i = s.optics.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const o = s.optics[i];
      o.age += dt;
      o.cx = owner.x;
      o.cy = owner.y;
      const px = o.cx + Math.cos(o.baseAim) * 44;
      const py = o.cy + Math.sin(o.baseAim) * 44;

      if (o.age >= o.incidentT && o.age <= o.incidentT + o.disperseT) {
        if (o.age >= o.nextTick) {
          o.nextTick += 0.22;
          const prog = (o.age - o.incidentT) / o.disperseT;
          const sweep = (prog - 0.5) * 0.92;
          const hitThisTick = new Set();
          for (let b = 0; b < o.beams; b++) {
            const sp = SPECTRUM[b % SPECTRUM.length];
            const ang = o.baseAim + sweep + sp.angleOff * 1.35;
            const len = o.length * sp.lenMul;
            const ex = px + Math.cos(ang) * len;
            const ey = py + Math.sin(ang) * len;
            for (const e of lineHitEnemies(px, py, ex, ey, 26)) {
              if (!stateLegal(s)) break;
              if (hitThisTick.has(e)) continue;
              hitThisTick.add(e);
              dealDamage(s, e, o.beamDmg * sp.dmgMul, o.move, { critBonus: sp.crit, color: sp.color, bossMul: 0.25 });
            }
          }
        }
      }

      if (!o.novaDone && o.age >= o.incidentT + o.disperseT) {
        o.novaDone = true;
        s.impactFrame = Math.max(s.impactFrame, 0.14);
        const nx = o.cx + Math.cos(o.baseAim) * 125;
        const ny = o.cy + Math.sin(o.baseAim) * 125;
        s.bursts.push({ x: nx, y: ny, r: o.novaRadius, age: 0, ttl: 0.60, color: '#ffffff', ring: '#d946ef', kind: 'supernova' });
        magnetGems(nx, ny, o.novaRadius * 1.9, 4.5);
        for (const e of enemiesIn(nx, ny, o.novaRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, o.novaDmg, o.move, { bossMul: 0.22 });
        }
        G.Audio?.play?.('boom', 0.44, 0.95);
      }

      if (o.age >= o.ttl) s.optics.splice(i, 1);
    }

    // 5. Update Celestial Trajectory Slashes
    for (let i = s.orbitalSlashes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const sl = s.orbitalSlashes[i];
      sl.age += dt;
      if (!sl.hitDone && sl.age >= sl.delay + 0.08) {
        sl.hitDone = true;
        for (const e of lineHitEnemies(sl.x0, sl.y0, sl.x1, sl.y1, 28)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, sl.dmg, sl.move, { critBonus: 0.30, color: '#38bdf8', bossMul: 0.28 });
        }
      }
      if (sl.age >= sl.ttl) s.orbitalSlashes.splice(i, 1);
    }

    // 6. Decay VFX
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].ttl) s.bursts.splice(i, 1);
    }
    for (let i = s.crashSparks.length - 1; i >= 0; i--) {
      s.crashSparks[i].age += dt;
      if (s.crashSparks[i].age >= s.crashSparks[i].ttl) s.crashSparks.splice(i, 1);
    }
  }

  // --- Ground-plane VFX (Pure anime combat aesthetics, zero textbook text!) ---
  function drawGround(ctx, s) {
    // 1. Heavy Gravity cracks under marked enemies
    for (const [e] of s.heavyMarks) {
      if (!targetable(e)) continue;
      ctx.save();
      ctx.translate(e.x, e.y + 4);
      ctx.scale(1, 0.65);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, (e.r || 12) + 6, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Conqueror's Universal Gravitation Abyss + Black-Red Haki Lightning
    for (const w of s.wells) {
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(1, 0.72);
      const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, w.r);
      grad.addColorStop(0, 'rgba(2, 6, 23, 0.94)');
      grad.addColorStop(0.45, 'rgba(185, 28, 28, 0.48)');
      grad.addColorStop(0.85, 'rgba(244, 63, 94, 0.16)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, w.r, 0, TAU);
      ctx.fill();

      // Black-red Conqueror Haki lightning bolts radiating inward!
      for (let k = 0; k < 6; k++) {
        const a = w.age * 4.5 + (k * TAU) / 6;
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
        ctx.lineTo(Math.cos(a + 0.25) * w.r * 0.52, Math.sin(a + 0.25) * w.r * 0.52);
        ctx.lineTo(Math.cos(a - 0.12) * w.r * 0.94, Math.sin(a - 0.12) * w.r * 0.94);
        ctx.stroke();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Shockwave Bursts
    for (const b of s.bursts) {
      const t = clamp(b.age / b.ttl, 0, 1);
      const curR = b.r * (0.25 + 0.75 * Math.pow(t, 0.52));
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1, 0.74);
      ctx.globalAlpha = (1 - t) * 0.88;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.68, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = b.ring;
      ctx.lineWidth = b.kind === 'supernova' ? 12 * (1 - t) + 2 : 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- Air-plane VFX ---
  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Meteor Gravity Apples
    for (const a of s.fallingApples) {
      const ay = a.y - a.z - 12;
      ctx.save();
      if (a.phase === 'drop') {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.82)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(a.x, ay);
        ctx.lineTo(a.x, ay - clamp(a.vz * 0.04, 18, 66));
        ctx.stroke();
      } else if (a.arcTrail.length > 1) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.88)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let k = 0; k < a.arcTrail.length; k++) {
          if (k === 0) ctx.moveTo(a.arcTrail[k].x, a.arcTrail[k].y);
          else ctx.lineTo(a.arcTrail[k].x, a.arcTrail[k].y);
        }
        ctx.stroke();
      }
      ctx.translate(a.x, ay);
      const r = 11 + Math.min(4, a.bounceCount * 1.2);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fecaca';
      ctx.beginPath();
      ctx.arc(-3.5, -3.5, 3.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(4, -r - 2, 5, 2.6, -0.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 2. Giant Battlefield Newton's Cradle Stage
    for (const cr of s.cradles) {
      const fade = clamp(Math.min(cr.age * 8, (cr.ttl - cr.age) * 5), 0, 1);
      const count = cr.spheres;
      const ballR = 16;
      const spacing = ballR * 2.04;
      const barY = cr.cy - 80;
      const restY = cr.cy + 10;
      const cordLen = restY - barY;
      const startX = cr.cx - ((count - 1) * spacing) * 0.5;

      let leftAngle = 0, rightAngle = 0, impulseIdx = -1;
      if (cr.age < 0.26) {
        leftAngle = -1.20 * Math.cos((cr.age / 0.26) * Math.PI * 0.5);
      } else if (cr.age < 0.38) {
        impulseIdx = Math.floor(((cr.age - 0.26) / 0.12) * count);
      } else if (cr.age < 0.82) {
        rightAngle = 1.30 * Math.sin(((cr.age - 0.38) / 0.44) * Math.PI);
      } else if (cr.age < 0.92) {
        impulseIdx = count - 1 - Math.floor(((cr.age - 0.82) / 0.10) * count);
      } else {
        leftAngle = -1.30 * Math.sin(clamp((cr.age - 0.92) / 0.48, 0, 1) * Math.PI);
      }

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(startX - 42, barY);
      ctx.lineTo(startX + (count - 1) * spacing + 42, barY);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const anchorX = startX + i * spacing;
        const ang = i === 0 ? leftAngle : (i === count - 1 ? rightAngle : 0);
        const bx = anchorX + Math.sin(ang) * cordLen;
        const by = barY + Math.cos(ang) * cordLen;
        const isLit = (i === impulseIdx);

        ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(anchorX, barY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        const g = ctx.createRadialGradient(bx - 5, by - 5, 2, bx, by, ballR);
        g.addColorStop(0, isLit ? '#fef08a' : '#ffffff');
        g.addColorStop(0.45, isLit ? '#f59e0b' : '#cbd5e1');
        g.addColorStop(0.85, '#334155');
        g.addColorStop(1, '#020617');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, isLit ? ballR + 3 : ballR, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = isLit ? '#fde047' : '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2b. Golden kinetic speed trails on Live Bowling Enemies!
    for (const bf of s.bowlingFoes) {
      if (!targetable(bf.enemy)) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bf.enemy.x, bf.enemy.y - 10);
      ctx.lineTo(bf.enemy.x - bf.vx * 0.08, bf.enemy.y - 10 - bf.vy * 0.08);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Collision Sparks
    for (const sp of s.crashSparks) {
      const t = sp.age / sp.ttl;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = sp.color || '#fef08a';
      ctx.lineWidth = 3.2;
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6 + t * 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
        ctx.lineTo(Math.cos(a) * (20 + t * 16), Math.sin(a) * (20 + t * 16));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. 1666 Prism Aurora Cannon (DBZ-Scale 7-Spectrum Sweeping Beams!)
    for (const o of s.optics) {
      ctx.save();
      const sunX = o.cx - Math.cos(o.baseAim) * 72;
      const sunY = o.cy - 48 - Math.sin(o.baseAim) * 32;
      const px = o.cx + Math.cos(o.baseAim) * 44;
      const py = o.cy - 14 + Math.sin(o.baseAim) * 32;

      const sg = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 52);
      sg.addColorStop(0, 'rgba(255, 255, 255, 1)');
      sg.addColorStop(0.5, 'rgba(250, 204, 21, 0.82)');
      sg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 52, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 16;
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, py - 24);
      ctx.lineTo(px + 22, py + 16);
      ctx.lineTo(px - 22, py + 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (o.age >= o.incidentT && o.age <= o.incidentT + o.disperseT + 0.15) {
        const prog = clamp((o.age - o.incidentT) / o.disperseT, 0, 1);
        const sweep = (prog - 0.5) * 0.92;
        ctx.globalCompositeOperation = 'lighter';
        for (let b = 0; b < o.beams; b++) {
          const sp = SPECTRUM[b % SPECTRUM.length];
          const ang = o.baseAim + sweep + sp.angleOff * 1.35;
          const len = o.length * sp.lenMul;
          const ex = px + Math.cos(ang) * len;
          const ey = py + Math.sin(ang) * len;
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = 16;
          ctx.globalAlpha = 0.82;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4.5;
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 5. Celestial Trajectory Slashes
    for (const sl of s.orbitalSlashes) {
      if (sl.age < sl.delay) continue;
      const t = clamp((sl.age - sl.delay) / 0.36, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 9 * (1 - t) + 1;
      ctx.beginPath();
      ctx.moveTo(sl.x0, sl.y0 - 10);
      ctx.lineTo(sl.x1, sl.y1 - 10);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * (1 - t) + 1;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Brief Manga B&W Impact Frame Speed Lines
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.5, 0, 0.55);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      for (let k = 0; k < 18; k++) {
        const a = (k * TAU) / 18 + s.clock * 8;
        ctx.beginPath();
        ctx.moveTo(owner.x + Math.cos(a) * 65, owner.y + Math.sin(a) * 65);
        ctx.lineTo(owner.x + Math.cos(a) * 250, owner.y + Math.sin(a) * 250);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // --- Hook into G.Combat ---
  const C = G.Combat;
  const prevClear = C.clearFields;
  const prevTick = C.tick;
  const prevDrawGround = C.drawGroundFields;
  const prevDrawAir = C.drawAirFields;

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

  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('newton-apple', (player, move) => ({ 重力蘋果數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-cradle', (player, move) => ({ 巨型牛頓擺球數: profile(player, move).spheres }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-gravity', (player, move) => ({ 萬有引力核心數: profile(player, move).wells }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-optics', (player, move) => ({ 極光光譜束數: profile(player, move).beams }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-calculus', (player, move) => ({ 天體軌跡斬數: profile(player, move).slashes }));
  }

  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        const mCalc = moveByMode(this, 'newton-calculus');
        if (mCalc && !s.calculus.saveUsed && rank(mCalc) >= 3 && this.hp - dmg <= 0) {
          s.calculus.saveUsed = true;
          s.invulnUntil = s.clock + 2.2;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.40));
          s.impactFrame = 0.14;
          s.bursts.push({ x: this.x, y: this.y, r: 230, age: 0, ttl: 0.45, color: '#fde047', ring: '#0f172a', kind: 'rebound' });
          for (const e of enemiesIn(this.x, this.y, 230)) {
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            dealDamage(s, e, 180, mCalc, { kb: 170, kx: Math.cos(ang), ky: Math.sin(ang) });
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
      const cdMap = { 'newton-apple': 'apple', 'newton-cradle': 'cradle', 'newton-gravity': 'gravity', 'newton-optics': 'optics', 'newton-calculus': 'calculus' };
      const cdKey = cdMap[move?.digiMode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '萬有引力', fraction: 0 };
    },
  };
})();
