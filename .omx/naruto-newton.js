/* Isaac Newton (dex 30025) v2 — Authentic Classical Physics & Optics Combat System.
 *
 * Every skill faithfully translates the real physical origin & anime crossover spectacle (passive:true auto-cast):
 *   Lv.1 naruto-newton          (newton-apple)    : Free-Fall Gravity Apple (y = 1/2 gt^2) drops vertically from high sky onto enemy heads + Newton's 3rd Law parabolic rebound bounce (NinjaToolBounce eligible!)
 *   Lv.2 naruto-newton-cradle   (newton-cradle)   : True Newton's Cradle (p = mv) — left steel sphere swings down -> impulse flashes through stationary middle spheres -> right sphere launches out & transfers momentum chain-knocking enemies like billiard balls!
 *   Lv.4 naruto-newton-gravity  (newton-gravity)  : Universal Gravitation (F = G m1 m2 / r^2) — inverse-square mutual attraction & orbital swirl; colliding enemies crush each other for mutual impact damage, then collapse scaled by total captured mass!
 *   Lv.6 naruto-newton-optics   (newton-optics)   : 1666 Darkroom Prism Dispersion — pure white sunbeam enters crystal prism -> refracts at distinct angles into 7 spectrum beams (Red least refraction/long burn -> Violet max refraction/high-energy crit) -> twin prism reconverges into supernova!
 *   Lv.8 naruto-newton-calculus (newton-calculus) : Fluxions (dy/dx & ∫ f(x)dx) — plots glowing curve through enemies -> tangent derivative slashes + Riemann-sum vertical rectangles sweeping left-to-right to integrate enemies to zero! Lv.3 lim->0 lethal save.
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
  // Real optical dispersion order: Red (least bend, longest reach) -> Violet (most bend, highest energy)
  const SPECTRUM = [
    { name: '紅', color: '#ff2d55', angleOff: -0.42, lenMul: 1.18, dmgMul: 0.92, crit: 0.05 },
    { name: '橙', color: '#ff7b00', angleOff: -0.28, lenMul: 1.12, dmgMul: 0.96, crit: 0.08 },
    { name: '黃', color: '#ffd60a', angleOff: -0.14, lenMul: 1.06, dmgMul: 1.00, crit: 0.12 },
    { name: '綠', color: '#22c55e', angleOff:  0.00, lenMul: 1.00, dmgMul: 1.04, crit: 0.16 },
    { name: '藍', color: '#00d2ff', angleOff:  0.14, lenMul: 0.95, dmgMul: 1.10, crit: 0.22 },
    { name: '靛', color: '#4f46e5', angleOff:  0.28, lenMul: 0.90, dmgMul: 1.16, crit: 0.28 },
    { name: '紫', color: '#c026d3', angleOff:  0.42, lenMul: 0.86, dmgMul: 1.26, crit: 0.36 },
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
        fallingApples: [], // True vertical free-fall apples + parabolic 3rd-law rebounds!
        cradleState: { phase: 0, active: null }, // Visual & simulated Newton's Cradle rack!
        cradleBalls: [],   // Launched end-sphere & momentum-chained billiard impacts
        wells: [],         // Universal Gravitation mutual-attraction orbital wells
        optics: [],        // 1666 Darkroom white beam -> prism dispersion -> reconverge supernova
        riemanns: [],      // Calculus f(x) curve + tangent dy/dx slashes + Riemann ∫ rectangles
        bursts: [],
        slashes: [],
        callouts: [],
        squashed: new Map(), // enemy -> until (visual squash when apple drops on head!)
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
        cd: Math.max(1.05, (1.85 - (lv - 1) * 0.14) * cm),
        count: Math.min(6, 1 + Math.floor((lv - 1) / 2) + qb),
        bounces: Math.min(8, bounces), // 3rd-law parabolic head-bonk rebounds!
        dmg: Math.round((24 + (lv - 1) * 8) * atkScale(owner, move)),
        range: 310 + lv * 22,
        splashR: Math.round((36 + lv * 4) * gm),
      };
    }
    if (mode === 'newton-cradle') {
      return {
        cd: Math.max(3.2, (5.4 - (lv - 1) * 0.38) * cm),
        spheres: Math.min(9, 2 + lv + Math.floor(qb / 2)), // Lv1:3 -> Lv5:7 visible suspended spheres
        launches: Math.min(4, 1 + Math.floor(qb / 3) + (lv >= 4 ? 1 : 0)),
        dmg: Math.round((82 + (lv - 1) * 26) * atkScale(owner, move)),
        range: Math.round((275 + lv * 24) * gm),
        chainR: Math.round((78 + lv * 8) * gm),
      };
    }
    if (mode === 'newton-gravity') {
      return {
        cd: Math.max(6.8, (11.6 - (lv - 1) * 0.78) * cm),
        wells: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((180 + (lv - 1) * 20) * gm),
        duration: 2.2 + (lv - 1) * 0.18,
        collideDmg: Math.round((46 + (lv - 1) * 15) * atkScale(owner, move)),
        collapseBase: Math.round((420 + (lv - 1) * 135) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-optics') {
      return {
        cd: Math.max(15.5, (23.8 - (lv - 1) * 1.4) * cm),
        beams: Math.min(11, 7 + Math.floor(qb / 2)),
        length: Math.round((430 + (lv - 1) * 40) * gm),
        beamDmg: Math.round((138 + (lv - 1) * 44) * atkScale(owner, move)),
        novaRadius: Math.round((385 + (lv - 1) * 36) * gm),
        novaDmg: Math.round((1220 + (lv - 1) * 380) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-calculus') {
      return {
        cd: Math.max(8.2, (13.6 - (lv - 1) * 0.90) * cm),
        slices: Math.min(10, 5 + lv + Math.floor(qb / 2)), // Riemann sum ∫ rectangles!
        width: Math.round((250 + (lv - 1) * 26) * gm),
        height: Math.round((140 + (lv - 1) * 14) * gm),
        dmg: Math.round((135 + (lv - 1) * 42) * atkScale(owner, move)),
        spdBonus: 0.10 + (lv - 1) * 0.03,
        critBonus: 0.14 + (lv - 1) * 0.04,
        dmgMul: 1.12 + (lv - 1) * 0.06,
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
        const pull = Math.min(d, 240 * strength * 0.016);
        g.x += ((x - g.x) / d) * pull;
        g.y += ((y - g.y) / d) * pull;
      }
    }
  }

  // --- Skill 1: Free-Fall Gravity Apple (y = 1/2 gt^2 vertical drop -> 3rd-Law parabolic rebound!) ---
  function castApple(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range);
    if (!list.length) { s.cooldowns.apple = 0.30; return; }
    list.sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    setPose(s, 'apple', Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x), 0.28);

    for (let i = 0; i < p.count; i++) {
      const tgt = list[i % list.length];
      const tx = tgt.x + (i >= list.length ? (Math.random() - 0.5) * 32 : 0);
      const ty = tgt.y + (i >= list.length ? (Math.random() - 0.5) * 32 : 0);
      s.fallingApples.push({
        id: ++serial,
        move,
        phase: 'drop', // 'drop' (vertical free-fall from high sky) -> 'rebound' (3rd-law parabolic hop to next head!)
        sx: tx, sy: ty,
        tx, ty,
        x: tx, y: ty,
        z: 175 + i * 18, // Height above ground!
        vz: 0,           // Starts at rest (v0 = 0), accelerates by g!
        g: 1850,
        t: 0,
        dur: 0.38,
        bouncesLeft: p.bounces,
        dmg: p.dmg,
        splashR: p.splashR,
        seen: new Set(),
      });
    }
    G.Audio?.play?.('hit', 0.20, 1.45);
    s.cooldowns.apple = p.cd;
  }

  // --- Skill 2: True Newton's Cradle (Pull back -> Impulse flash through middle balls -> End ball launches & billiard-chains!) ---
  function castCradle(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range + 60);
    if (!list.length) { s.cooldowns.cradle = 0.35; return; }
    list.sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    const baseAngle = Math.atan2(list[0].y - s.owner.y, list[0].x - s.owner.x);
    setPose(s, 'cradle', baseAngle, 0.55);

    // Trigger authentic 3-stage rack animation: pull -> impulse propagation -> launch!
    s.cradleState.active = {
      move, baseAngle, p,
      age: 0,
      pullT: 0.22,
      propT: 0.36, // Impulse flashes ball-by-ball across stationary middle spheres!
      launched: false,
      ttl: 0.72,
    };
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 54, text: '牛頓擺・動量傳導!', color: '#fbbf24', age: 0, ttl: 0.82 });
    G.Audio?.play?.('crit', 0.24, 1.15);
    s.cooldowns.cradle = p.cd;
  }

  // --- Skill 3: Universal Gravitation (Mutual Inverse-Square Attraction + Orbital Swirl + Enemy-to-Enemy Crushing!) ---
  function castGravity(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 330);
    if (!cluster) { s.cooldowns.gravity = 0.5; return; }
    setPose(s, 'gravity', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);
    s.callouts.push({ x: cluster.x, y: cluster.y - 52, text: '萬有引力 F=Gm₁m₂/r²', color: '#f43f5e', age: 0, ttl: 1.05, big: true });

    for (let i = 0; i < p.wells; i++) {
      const offA = i === 0 ? 0 : (i * TAU) / p.wells;
      const wx = i === 0 ? cluster.x : clamp(cluster.x + Math.cos(offA) * 95, 40, (G.World?.w || 2000) - 40);
      const wy = i === 0 ? cluster.y : clamp(cluster.y + Math.sin(offA) * 95, 40, (G.World?.h || 2000) - 40);
      s.wells.push({
        move, x: wx, y: wy,
        r: p.radius,
        age: 0, ttl: p.duration,
        collideT: 0.28,
        collideDmg: p.collideDmg,
        collapseBase: p.collapseBase,
        capturedMass: 0,
        collapsed: false,
      });
    }
    G.Audio?.play?.('boss', 0.25, 0.72);
    s.cooldowns.gravity = p.cd;
  }

  // --- Skill 4: 1666 Classical Optics (White Sunbeam -> Crystal Prism Refraction -> 7 Spectrum Angles -> Twin-Prism Reconverge Supernova!) ---
  function castOptics(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const aim = cluster ? Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'optics', aim, 1.45);
    s.impactFrame = 0.12;
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 62, text: '經典光學・三稜鏡色散', color: '#fde047', age: 0, ttl: 1.35, big: true });

    s.optics.push({
      move,
      cx: s.owner.x,
      cy: s.owner.y,
      baseAim: aim,
      beams: p.beams,
      length: p.length,
      beamDmg: p.beamDmg,
      novaRadius: p.novaRadius,
      novaDmg: p.novaDmg,
      age: 0,
      incidentT: 0.36, // Pure white beam shoots into prism first!
      disperseT: 1.25, // Refracts into 7 distinct angles & sweeps!
      ttl: 1.98,
      nextTick: 0.36,
      novaDone: false,
    });
    G.Audio?.play?.('level', 0.35, 0.85);
    s.cooldowns.optics = p.cd;
  }

  // --- Skill 5: Calculus (f(x) Curve + Tangent Derivative Slashes dy/dx + Riemann Sum ∫ Rectangles!) ---
  function castCalculus(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 350);
    if (!cluster) { s.cooldowns.calculus = 0.6; return; }
    setPose(s, 'calculus', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.45);
    s.callouts.push({ x: cluster.x, y: cluster.y - 54, text: '∫ f(x)dx 黎曼積分收割!', color: '#38bdf8', age: 0, ttl: 1.0, big: true });

    s.riemanns.push({
      move,
      cx: cluster.x,
      cy: cluster.y,
      width: p.width,
      height: p.height,
      slices: p.slices,
      dmg: p.dmg,
      age: 0,
      ttl: 1.05,
      sweptSlice: -1,
    });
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
    s.cradleState.phase += dt * 3.6;
    if (s.impactFrame > 0) s.impactFrame = Math.max(0, s.impactFrame - dt);

    if (s.pose) {
      s.pose.age += dt;
      if (s.pose.age >= s.pose.ttl) s.pose = null;
    }

    for (const [e, until] of s.squashed) {
      if (!targetable(e) || s.clock >= until) s.squashed.delete(e);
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

    // 1. Update Free-Fall Gravity Apples & 3rd-Law Parabolic Head-Bonk Rebounds!
    for (let i = s.fallingApples.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const a = s.fallingApples[i];
      if (a.phase === 'drop') {
        a.vz += a.g * dt;
        a.z -= a.vz * dt;
        if (a.z <= 0) {
          a.z = 0;
          // Impact on head!
          s.bursts.push({ x: a.x, y: a.y, r: a.splashR, age: 0, ttl: 0.24, color: '#ef4444', ring: '#fde047', kind: 'apple' });
          const hits = enemiesIn(a.x, a.y, a.splashR);
          let mainVictim = null;
          for (const e of hits) {
            if (!stateLegal(s)) break;
            if (!mainVictim) mainVictim = e;
            a.seen.add(e);
            s.squashed.set(e, s.clock + 0.22);
            dealDamage(s, e, e === mainVictim ? a.dmg * 1.15 : a.dmg * 0.65, a.move, { bossMul: 0.34 });
          }
          // Newton's 3rd Law parabolic rebound to next nearby enemy head!
          if (a.bouncesLeft > 0 && stateLegal(s)) {
            const nextList = enemiesIn(a.x, a.y, 170).filter(e => !a.seen.has(e));
            const nextT = nextList[0] || enemiesIn(a.x, a.y, 170).find(e => e !== mainVictim);
            if (nextT) {
              a.bouncesLeft--;
              a.phase = 'rebound';
              a.sx = a.x; a.sy = a.y;
              a.tx = nextT.x; a.ty = nextT.y;
              a.t = 0; a.dur = 0.26;
              a.dmg = Math.round(a.dmg * 1.06); // Momentum conservation bonus!
              continue;
            }
          }
          s.fallingApples.splice(i, 1);
        }
      } else {
        // Parabolic rebound arc: z = 4 * H * u * (1 - u)
        a.t += dt;
        const u = clamp(a.t / a.dur, 0, 1);
        a.x = a.sx + (a.tx - a.sx) * u;
        a.y = a.sy + (a.ty - a.sy) * u;
        a.z = 4 * 78 * u * (1 - u);
        if (u >= 1) {
          a.z = 0;
          a.phase = 'drop'; // Immediately trigger impact logic on next frame
          a.vz = 900;
        }
      }
    }

    // 2. Update True Newton's Cradle: Left sphere swings down -> impulse flashes through stationary middle spheres -> Right sphere swings out & chains enemies -> swings BACK to launch Left sphere!
    if (s.cradleState.active) {
      const act = s.cradleState.active;
      act.age += dt;
      // First strike (Rightward launch after left sphere slams middle row)
      if (!act.launchedRight && act.age >= act.propT) {
        act.launchedRight = true;
        const ang = act.baseAngle;
        s.cradleBalls.push({
          move: act.move,
          ox: owner.x, oy: owner.y,
          x: owner.x, y: owner.y,
          ang, dist: 0, maxDist: act.p.range,
          speed: 620, dmg: act.p.dmg, chainR: act.p.chainR,
          hit: new Set(), returning: false, side: 'right',
        });
        G.Audio?.play?.('crit', 0.28, 1.25);
      }
      // Second strike (Opposite-direction pendulum rebound launch!)
      if (!act.launchedLeft && act.age >= act.propT + 0.42) {
        act.launchedLeft = true;
        const backAng = act.baseAngle + Math.PI;
        s.cradleBalls.push({
          move: act.move,
          ox: owner.x, oy: owner.y,
          x: owner.x, y: owner.y,
          ang: backAng, dist: 0, maxDist: act.p.range * 0.92,
          speed: 620, dmg: act.p.dmg * 0.95, chainR: act.p.chainR,
          hit: new Set(), returning: false, side: 'left',
        });
        // Extra bonus launches from quantity / rank
        for (let w = 1; w < act.p.launches; w++) {
          const extraAng = act.baseAngle + (w % 2 === 1 ? 1 : -1) * Math.ceil(w / 2) * 0.42;
          s.cradleBalls.push({
            move: act.move,
            ox: owner.x, oy: owner.y,
            x: owner.x, y: owner.y,
            ang: extraAng, dist: 0, maxDist: act.p.range * 0.88,
            speed: 600, dmg: act.p.dmg * 0.88, chainR: act.p.chainR,
            hit: new Set(), returning: false, side: 'extra',
          });
        }
        G.Audio?.play?.('crit', 0.26, 1.05);
      }
      if (act.age >= act.ttl + 0.35) s.cradleState.active = null;
    }

    for (let i = s.cradleBalls.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const b = s.cradleBalls[i];
      const step = b.speed * dt;
      if (!b.returning) {
        b.dist += step;
        b.x = b.ox + Math.cos(b.ang) * b.dist;
        b.y = b.oy + Math.sin(b.ang) * b.dist;
        if (b.dist >= b.maxDist) {
          b.returning = true;
          b.hit.clear(); // Swings BACK through enemies (true pendulum return!)
        }
      } else {
        const angBack = Math.atan2(owner.y - b.y, owner.x - b.x);
        b.x += Math.cos(angBack) * step * 1.15;
        b.y += Math.sin(angBack) * step * 1.15;
        if (dist(b.x, b.y, owner.x, owner.y) <= 26) {
          s.cradleBalls.splice(i, 1);
          continue;
        }
      }

      for (const e of enemiesIn(b.x, b.y, 26)) {
        if (!stateLegal(s)) break;
        if (b.hit.has(e)) continue;
        b.hit.add(e);
        dealDamage(s, e, b.dmg, b.move, { bossMul: 0.32 });
        // TRUE NEWTON'S CRADLE MOMENTUM TRANSFER:
        // First enemy absorbs impulse & instantly transfers it to enemies behind them along the impact vector!
        const chainTargets = enemiesIn(e.x + Math.cos(b.ang) * 44, e.y + Math.sin(b.ang) * 44, b.chainR)
          .filter(ne => ne !== e && !b.hit.has(ne))
          .slice(0, 4);
        for (const ne of chainTargets) {
          if (!stateLegal(s)) break;
          b.hit.add(ne);
          s.slashes.push({ x0: e.x, y0: e.y - 10, x1: ne.x, y1: ne.y - 10, age: 0, ttl: 0.24, color: '#fbbf24' });
          dealDamage(s, ne, b.dmg * 0.92, b.move, {
            kb: isBossEnemy(ne) ? 20 : 125,
            kx: Math.cos(b.ang), ky: Math.sin(b.ang),
            bossMul: 0.28,
          });
        }
      }
    }

    // 3. Update Universal Gravitation (Inverse-Square Mutual Attraction + Orbital Swirl + Enemy-Enemy Crushing!)
    for (let i = s.wells.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const w = s.wells[i];
      w.age += dt;
      w.collideT -= dt;
      magnetGems(w.x, w.y, w.r * 1.5, 2.5);

      const inside = enemiesIn(w.x, w.y, w.r);
      for (const e of inside) {
        const dx = w.x - e.x, dy = w.y - e.y;
        const d = Math.max(18, Math.hypot(dx, dy));
        // Inverse-square law pull + orbital tangential swirl!
        const invSq = clamp((w.r * w.r) / (d * d), 0.7, 3.2);
        const pull = (isBossEnemy(e) ? 32 : 88 * invSq) * dt;
        const swirl = (isBossEnemy(e) ? 16 : 62) * dt;
        const nx = e.x + (dx / d) * pull + (-dy / d) * swirl;
        const ny = e.y + (dy / d) * pull + (dx / d) * swirl;
        if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
      }

      // Mutual enemy-to-enemy collision crushing!
      if (w.collideT <= 0 && w.age < w.ttl - 0.15) {
        w.collideT = 0.36;
        w.capturedMass = Math.max(w.capturedMass, inside.length);
        for (const e of inside) {
          if (!stateLegal(s)) break;
          // Enemies crushed together near center take extra mutual-mass impact!
          const nearCount = inside.filter(o => o !== e && dist(e.x, e.y, o.x, o.y) <= 46).length;
          if (nearCount > 0 || inside.length === 1) {
            dealDamage(s, e, w.collideDmg * (1 + Math.min(1.2, nearCount * 0.25)), w.move, { bossMul: 0.28 });
          }
        }
      }

      if (w.age >= w.ttl && !w.collapsed) {
        w.collapsed = true;
        s.impactFrame = Math.max(s.impactFrame, 0.08);
        // Total captured mass scales collapse damage!
        const massMul = 1 + Math.min(1.4, w.capturedMass * 0.10);
        s.bursts.push({ x: w.x, y: w.y, r: w.r * 1.12, age: 0, ttl: 0.44, color: '#dc2626', ring: '#0f172a', kind: 'gravity' });
        for (const e of enemiesIn(w.x, w.y, w.r * 1.12)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, w.collapseBase * massMul, w.move, { bossMul: 0.28 });
        }
        G.Audio?.play?.('boom', 0.32, 0.78);
        s.wells.splice(i, 1);
      }
    }

    // 4. Update 1666 Classical Optics (White Sunbeam -> Prism -> 7 Distinct Refraction Beams -> Reconverge Supernova!)
    for (let i = s.optics.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const o = s.optics[i];
      o.age += dt;
      o.cx = owner.x;
      o.cy = owner.y;
      const px = o.cx + Math.cos(o.baseAim) * 32;
      const py = o.cy + Math.sin(o.baseAim) * 32;

      if (o.age >= o.incidentT && o.age <= o.incidentT + o.disperseT) {
        if (o.age >= o.nextTick) {
          o.nextTick += 0.24;
          const prog = (o.age - o.incidentT) / o.disperseT;
          const sweep = (prog - 0.5) * 0.95;
          const hitThisTick = new Set();
          for (let b = 0; b < o.beams; b++) {
            const sp = SPECTRUM[b % SPECTRUM.length];
            const ang = o.baseAim + sweep + sp.angleOff * 1.35;
            const len = o.length * sp.lenMul;
            const ex = px + Math.cos(ang) * len;
            const ey = py + Math.sin(ang) * len;
            for (const e of lineHitEnemies(px, py, ex, ey, 22)) {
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
        s.impactFrame = Math.max(s.impactFrame, 0.12);
        const nx = o.cx + Math.cos(o.baseAim) * 105;
        const ny = o.cy + Math.sin(o.baseAim) * 105;
        s.bursts.push({ x: nx, y: ny, r: o.novaRadius, age: 0, ttl: 0.56, color: '#d946ef', ring: '#fde047', kind: 'supernova' });
        magnetGems(nx, ny, o.novaRadius * 1.85, 4.0);
        for (const e of enemiesIn(nx, ny, o.novaRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, o.novaDmg, o.move, { bossMul: 0.22 });
        }
        G.Audio?.play?.('boom', 0.40, 0.95);
      }

      if (o.age >= o.ttl) s.optics.splice(i, 1);
    }

    // 5. Update Calculus Riemann-Sum ∫ Rectangles & Tangent dy/dx Slashes!
    for (let i = s.riemanns.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const rm = s.riemanns[i];
      rm.age += dt;
      const curSlice = Math.min(rm.slices - 1, Math.floor((rm.age / (rm.ttl * 0.72)) * rm.slices));
      while (rm.sweptSlice < curSlice) {
        rm.sweptSlice++;
        const sw = rm.width / rm.slices;
        const rx = rm.cx - rm.width * 0.5 + (rm.sweptSlice + 0.5) * sw;
        const ry = rm.cy;
        for (const e of enemiesIn(rx, ry, Math.max(sw, rm.height * 0.58))) {
          if (!stateLegal(s)) break;
          if (Math.abs(e.x - rx) <= sw * 0.75 + (e.r || 12) && Math.abs(e.y - ry) <= rm.height * 0.55 + (e.r || 12)) {
            dealDamage(s, e, rm.dmg, rm.move, { critBonus: 0.25, color: '#38bdf8', bossMul: 0.28 });
          }
        }
      }
      if (rm.age >= rm.ttl) s.riemanns.splice(i, 1);
    }

    // 6. Decay VFX
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].ttl) s.bursts.splice(i, 1);
    }
    for (let i = s.slashes.length - 1; i >= 0; i--) {
      s.slashes[i].age += dt;
      if (s.slashes[i].age >= s.slashes[i].ttl) s.slashes.splice(i, 1);
    }
    for (let i = s.callouts.length - 1; i >= 0; i--) {
      s.callouts[i].age += dt;
      if (s.callouts[i].age >= s.callouts[i].ttl) s.callouts.splice(i, 1);
    }
  }

  // --- Ground-plane VFX ---
  function drawGround(ctx, s) {
    // 1. Falling Apple target shadows on ground (grows larger as apple accelerates down!)
    for (const a of s.fallingApples) {
      const scale = clamp(1 - a.z / 220, 0.25, 1);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.scale(1, 0.65);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, 14 * scale, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, a.splashR * 0.65 * scale, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Universal Gravitation Orbital Wells
    for (const w of s.wells) {
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(1, 0.72);
      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, w.r);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
      grad.addColorStop(0.45, 'rgba(185, 28, 28, 0.44)');
      grad.addColorStop(0.85, 'rgba(244, 63, 94, 0.16)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, w.r, 0, TAU);
      ctx.fill();

      // Elliptical planetary orbits around the center mass!
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1.8;
      for (let k = 1; k <= 3; k++) {
        ctx.save();
        ctx.rotate(w.age * (1.2 + k * 0.6));
        ctx.beginPath();
        ctx.ellipse(0, 0, w.r * (0.32 * k), w.r * (0.22 * k), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. Calculus Riemann Sum ∫ Rectangles + Function Curve f(x) + Tangent dy/dx!
    for (const rm of s.riemanns) {
      const fade = clamp(1 - Math.max(0, rm.age / rm.ttl - 0.65) / 0.35, 0, 1);
      const sw = rm.width / rm.slices;
      const x0 = rm.cx - rm.width * 0.5;
      const baseY = rm.cy + rm.height * 0.42;
      ctx.save();
      ctx.globalAlpha = 0.85 * fade;

      // X-axis & Y-axis
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0 - 14, baseY);
      ctx.lineTo(x0 + rm.width + 14, baseY);
      ctx.moveTo(x0, baseY + 12);
      ctx.lineTo(x0, baseY - rm.height - 10);
      ctx.stroke();

      // Draw Riemann vertical integration bars left-to-right!
      for (let k = 0; k <= rm.sweptSlice; k++) {
        const u = (k + 0.5) / rm.slices;
        const h = rm.height * (0.35 + 0.65 * Math.sin(u * Math.PI));
        ctx.fillStyle = k === rm.sweptSlice ? 'rgba(253, 224, 71, 0.55)' : 'rgba(56, 189, 248, 0.30)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.fillRect(x0 + k * sw, baseY - h, sw - 2, h);
        ctx.strokeRect(x0 + k * sw, baseY - h, sw - 2, h);
      }

      // Smooth curve f(x) over the bars
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let sIdx = 0; sIdx <= 20; sIdx++) {
        const u = sIdx / 20;
        const px = x0 + u * rm.width;
        const py = baseY - rm.height * (0.35 + 0.65 * Math.sin(u * Math.PI));
        if (sIdx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Shockwave Bursts
    for (const b of s.bursts) {
      const t = clamp(b.age / b.ttl, 0, 1);
      const curR = b.r * (0.25 + 0.75 * Math.pow(t, 0.55));
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1, 0.74);
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.65, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = b.ring;
      ctx.lineWidth = b.kind === 'supernova' ? 10 * (1 - t) + 2 : 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- Air-plane VFX ---
  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Authentic Newton's Cradle Rack above Newton (shows pull -> impulse propagation -> end-ball kick!)
    const mCradle = moveByMode(owner, 'newton-cradle');
    if (mCradle) {
      const p = profile(owner, mCradle);
      const count = p.spheres;
      const spacing = 13;
      const baseY = owner.y - 54;
      const startX = owner.x - ((count - 1) * spacing) * 0.5;
      const act = s.cradleState.active;
      const idleSwing = Math.sin(s.cradleState.phase);

      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(startX - 10, baseY - 16);
      ctx.lineTo(startX + (count - 1) * spacing + 10, baseY - 16);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        let sx = startX + i * spacing;
        let sy = baseY;
        let glowImpulse = false;
        if (act) {
          if (act.age < act.pullT) {
            // Stage 1: Leftmost sphere pulls way back!
            if (i === 0) {
              const pull = Math.sin((act.age / act.pullT) * Math.PI);
              sx -= pull * 22;
              sy -= pull * 12;
            }
          } else if (act.age < act.propT) {
            // Stage 2: Momentum impulse flashes ball-by-ball through stationary middle balls!
            const prog = (act.age - act.pullT) / (act.propT - act.pullT);
            const litIdx = Math.floor(prog * count);
            if (i === litIdx) glowImpulse = true;
          } else if (i === count - 1) {
            // Stage 3: Rightmost sphere kicks up after launching!
            const kick = clamp(1 - (act.age - act.propT) / 0.35, 0, 1);
            sx += kick * 24;
            sy -= kick * 14;
          }
        } else {
          if (i === 0 && idleSwing < 0) { sx += idleSwing * 11; sy -= Math.abs(idleSwing) * 5; }
          else if (i === count - 1 && idleSwing > 0) { sx += idleSwing * 11; sy -= Math.abs(idleSwing) * 5; }
        }

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(startX + i * spacing, baseY - 16);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        const g = ctx.createRadialGradient(sx - 2, sy - 2, 1, sx, sy, 6.5);
        g.addColorStop(0, glowImpulse ? '#fef08a' : '#ffffff');
        g.addColorStop(0.45, glowImpulse ? '#f59e0b' : '#94a3b8');
        g.addColorStop(1, '#0f172a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, glowImpulse ? 7.6 : 6.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Vertical Free-Fall Gravity Apples & Parabolic Rebounds!
    for (const a of s.fallingApples) {
      const ay = a.y - a.z - 10;
      ctx.save();
      if (a.phase === 'drop') {
        // Vertical gravity acceleration speed lines!
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(a.x, ay);
        ctx.lineTo(a.x, ay - clamp(a.vz * 0.045, 14, 58));
        ctx.stroke();
      }
      ctx.translate(a.x, ay);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 9.2, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fecaca';
      ctx.beginPath();
      ctx.arc(-2.6, -2.6, 2.6, 0, TAU);
      ctx.fill();
      // Stem + leaf
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(2, -13);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Launched Newton's Cradle Giant Steel Sphere
    for (const b of s.cradleBalls) {
      ctx.save();
      ctx.translate(b.x, b.y - 16);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-Math.cos(b.ang) * (b.returning ? -44 : 52), -Math.sin(b.ang) * (b.returning ? -44 : 52));
      ctx.stroke();
      const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, 16);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, '#cbd5e1');
      g.addColorStop(0.85, '#334155');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // 4. 1666 Classical Optics: Pure White Sunbeam -> Crystal Prism -> 7 Distinct Refraction Beams!
    for (const o of s.optics) {
      ctx.save();
      const sunX = o.cx - Math.cos(o.baseAim) * 58;
      const sunY = o.cy - 44 - Math.sin(o.baseAim) * 24;
      const px = o.cx + Math.cos(o.baseAim) * 32;
      const py = o.cy - 14 + Math.sin(o.baseAim) * 24;

      // Golden Sun source
      const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 44);
      sg.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      sg.addColorStop(0.5, 'rgba(250, 204, 21, 0.72)');
      sg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 44, 0, TAU);
      ctx.fill();

      // Stage 1: Pure WHITE Incident Sunbeam entering the prism!
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 11;
      ctx.globalAlpha = 0.94;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(px, py);
      ctx.stroke();

      // Crystal Glass Prism
      ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px, py - 20);
      ctx.lineTo(px + 18, py + 13);
      ctx.lineTo(px - 18, py + 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Stage 2: True Optical Dispersion into 7 refracted angles (Red least bend -> Violet most bend!)
      if (o.age >= o.incidentT && o.age <= o.incidentT + o.disperseT + 0.15) {
        const prog = clamp((o.age - o.incidentT) / o.disperseT, 0, 1);
        const sweep = (prog - 0.5) * 0.95;
        ctx.globalCompositeOperation = 'lighter';
        for (let b = 0; b < o.beams; b++) {
          const sp = SPECTRUM[b % SPECTRUM.length];
          const ang = o.baseAim + sweep + sp.angleOff * 1.35;
          const len = o.length * sp.lenMul;
          const ex = px + Math.cos(ang) * len;
          const ey = py + Math.sin(ang) * len;
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = 12;
          ctx.globalAlpha = 0.75;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3.5;
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        // Stage 3 preview: Second inverted prism reconverging spectrum near climax!
        if (prog > 0.72) {
          const rx = o.cx + Math.cos(o.baseAim) * 105;
          const ry = o.cy - 12 + Math.sin(o.baseAim) * 105;
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(rx, ry + 18);
          ctx.lineTo(rx + 16, ry - 12);
          ctx.lineTo(rx - 16, ry - 12);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 5. Momentum Transfer Impulse Chains
    for (const sl of s.slashes) {
      const t = sl.age / sl.ttl;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 4.5 * (1 - t) + 1;
      ctx.beginPath();
      ctx.moveTo(sl.x0, sl.y0);
      ctx.lineTo(sl.x1, sl.y1);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Clamped Anime Callouts (never clipped on portrait edges)
    for (const co of s.callouts) {
      const t = co.age / co.ttl;
      ctx.save();
      ctx.globalAlpha = clamp(1 - Math.max(0, t - 0.55) / 0.45, 0, 1);
      ctx.font = co.big ? '900 16px system-ui, sans-serif' : '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 4;
      const cx = clamp(co.x, owner.x - 130, owner.x + 130);
      const cy = co.y - t * 22;
      ctx.strokeText(co.text, cx, cy);
      ctx.fillStyle = co.color;
      ctx.fillText(co.text, cx, cy);
      ctx.restore();
    }

    // 7. Brief JoJo/Darkroom B&W Impact Frame accent
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.5, 0, 0.52);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      for (let k = 0; k < 16; k++) {
        const a = (k * TAU) / 16 + s.clock * 8;
        ctx.beginPath();
        ctx.moveTo(owner.x + Math.cos(a) * 65, owner.y + Math.sin(a) * 65);
        ctx.lineTo(owner.x + Math.cos(a) * 240, owner.y + Math.sin(a) * 240);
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
    G.JujutsuGrowth.registerQuantityConsumer('newton-apple', (player, move) => ({ 自由落體蘋果數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-cradle', (player, move) => ({ 牛頓擺彈射波數: profile(player, move).launches }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-gravity', (player, move) => ({ 萬有引力天體數: profile(player, move).wells }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-optics', (player, move) => ({ 三稜鏡色散光束: profile(player, move).beams }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-calculus', (player, move) => ({ 黎曼積分切條數: profile(player, move).slices }));
  }

  // Lv.3 Calculus lethal-save "lim -> 0 Limit Shield"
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
          s.impactFrame = 0.12;
          s.bursts.push({ x: this.x, y: this.y, r: 220, age: 0, ttl: 0.45, color: '#38bdf8', ring: '#0f172a', kind: 'rebound' });
          s.callouts.push({ x: this.x, y: this.y - 54, text: 'lim ΔHP→0 微分保命!', color: '#fde047', age: 0, ttl: 1.2, big: true });
          for (const e of enemiesIn(this.x, this.y, 220)) {
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            dealDamage(s, e, 160, mCalc, { kb: 160, kx: Math.cos(ang), ky: Math.sin(ang) });
          }
          return;
        }
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoNewton = {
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
      const cdMap = {
        'newton-apple': 'apple',
        'newton-cradle': 'cradle',
        'newton-gravity': 'gravity',
        'newton-optics': 'optics',
        'newton-calculus': 'calculus',
      };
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
