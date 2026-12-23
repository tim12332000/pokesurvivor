/* Isaac Newton (dex 30025) v3 — Ultra-Intuitive, Deep & Fun Authentic Classical Physics System.
 *
 * Designed so players IMMEDIATELY read the physical law on screen & feel deep synergy:
 *   Lv.1 naruto-newton          (newton-apple)    : Free-Fall Gravity Apple (y=1/2gt^2) — hovers briefly above enemy with g↓ drop line -> drops vertically BONK! -> 3rd-Law bright parabolic bounce arc to bonk next head (scales +12% per bounce, NinjaToolBounce eligible!)
 *   Lv.2 naruto-newton-cradle   (newton-cradle)   : GIANT Battlefield Newton's Cradle (p=mv) — deploys a huge 220px metallic frame & 5-7 hanging steel spheres right on the battlefield: Left sphere lifts & slams CLANG! -> golden impulse flashes through stationary middle balls -> Right sphere violently swings out sweeping & billiard-chaining enemies -> swings BACK to launch Left sphere!
 *   Lv.4 naruto-newton-gravity  (newton-gravity)  : Universal Gravitation (F=Gm1m2/r^2) — draws visible mutual-attraction tether lines (●↔●) between enemies, swirls them on Kepler orbits, triggers visible comic CRASH sparks when enemies slam INTO each other, and collapses scaled by live total mass M!
 *   Lv.6 naruto-newton-optics   (newton-optics)   : 1666 Twin-Prism Darkroom Dispersion — distant Golden Sun shoots thick PURE WHITE beam into large Crystal Prism -> cleanly refracts into 7 distinct-angle spectrum bands (Red longest/burn -> Violet sharpest/high-crit) -> distant Inverted Prism reconverges all 7 back into a white-gold supernova!
 *   Lv.8 naruto-newton-calculus (newton-calculus) : Fluxions (dy/dx & ∫f(x)dx) — high-contrast dark coordinate plane + glowing f(x) curve -> crimson tangent derivative slashes dy/dx -> rapid left-to-right glowing cyan Riemann rectangles ∫ sweeping enemies under the curve to zero! Lv.3 lim->0 lethal save.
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
    { name: '紅', color: '#ff2d55', angleOff: -0.45, lenMul: 1.22, dmgMul: 0.94, crit: 0.06 },
    { name: '橙', color: '#ff7b00', angleOff: -0.30, lenMul: 1.15, dmgMul: 0.98, crit: 0.10 },
    { name: '黃', color: '#ffd60a', angleOff: -0.15, lenMul: 1.08, dmgMul: 1.02, crit: 0.14 },
    { name: '綠', color: '#22c55e', angleOff:  0.00, lenMul: 1.02, dmgMul: 1.06, crit: 0.18 },
    { name: '藍', color: '#00d2ff', angleOff:  0.15, lenMul: 0.96, dmgMul: 1.12, crit: 0.24 },
    { name: '靛', color: '#4f46e5', angleOff:  0.30, lenMul: 0.91, dmgMul: 1.18, crit: 0.30 },
    { name: '紫', color: '#c026d3', angleOff:  0.45, lenMul: 0.86, dmgMul: 1.28, crit: 0.40 },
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
        fallingApples: [], // Hover -> vertical g↓ drop -> BONK! -> bright parabolic rebound arc!
        cradles: [],       // Giant battlefield Newton's Cradle stages (left slam -> impulse flash -> right sweep -> return -> left sweep!)
        cradleChains: [],  // Visible billiard-chain momentum knockback lines
        wells: [],         // Universal Gravitation mutual-attraction wells with live ●↔● tethers & crash sparks!
        crashSparks: [],   // Enemy-to-enemy collision sparks
        optics: [],        // 1666 Darkroom Sun -> White Beam -> Crystal Prism -> 7 Bands -> Inverted Prism Supernova!
        riemanns: [],      // Dark coordinate board + f(x) + crimson dy/dx tangent slashes + cyan ∫ rectangles!
        bursts: [],
        callouts: [],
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
        bounces: Math.min(8, bounces),
        dmg: Math.round((25 + (lv - 1) * 8) * atkScale(owner, move)),
        range: 315 + lv * 22,
        splashR: Math.round((40 + lv * 4) * gm),
      };
    }
    if (mode === 'newton-cradle') {
      return {
        cd: Math.max(3.6, (6.2 - (lv - 1) * 0.42) * cm),
        spheres: Math.min(7, 3 + lv + Math.floor(qb / 3)),
        cycles: Math.min(3, 1 + Math.floor(qb / 3) + (lv >= 5 ? 1 : 0)),
        dmg: Math.round((78 + (lv - 1) * 24) * atkScale(owner, move)),
        sweepR: Math.round((132 + lv * 14) * gm),
        chainR: Math.round((90 + lv * 10) * gm),
      };
    }
    if (mode === 'newton-gravity') {
      return {
        cd: Math.max(7.2, (11.8 - (lv - 1) * 0.80) * cm),
        wells: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((185 + (lv - 1) * 20) * gm),
        duration: 2.3 + (lv - 1) * 0.18,
        collideDmg: Math.round((48 + (lv - 1) * 15) * atkScale(owner, move)),
        collapseBase: Math.round((560 + (lv - 1) * 175) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-optics') {
      return {
        cd: Math.max(16.0, (24.5 - (lv - 1) * 1.4) * cm),
        beams: Math.min(11, 7 + Math.floor(qb / 2)),
        length: Math.round((450 + (lv - 1) * 42) * gm),
        beamDmg: Math.round((138 + (lv - 1) * 44) * atkScale(owner, move)),
        novaRadius: Math.round((420 + (lv - 1) * 40) * gm),
        novaDmg: Math.round((1120 + (lv - 1) * 340) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-calculus') {
      return {
        cd: Math.max(8.0, (13.4 - (lv - 1) * 0.88) * cm),
        slices: Math.min(10, 5 + lv + Math.floor(qb / 2)),
        width: Math.round((265 + (lv - 1) * 26) * gm),
        height: Math.round((148 + (lv - 1) * 14) * gm),
        dmg: Math.round((140 + (lv - 1) * 44) * atkScale(owner, move)),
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

  // --- Skill 1: Free-Fall Gravity Apple (Brief hover with g↓ drop line -> vertical drop BONK! -> bright parabolic rebound arc!) ---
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
        phase: 'hover', // 'hover' (0.14s tree-branch hang) -> 'drop' (vertical g↓) -> 'rebound' (parabolic 3rd-law bounce!)
        hoverT: 0.14 + i * 0.04,
        sx: tx, sy: ty,
        tx, ty, x: tx, y: ty,
        z: 165,
        vz: 0,
        g: 2100,
        t: 0, dur: 0.30,
        bouncesLeft: p.bounces,
        bounceCount: 0,
        dmg: p.dmg,
        splashR: p.splashR,
        seen: new Set(),
        arcTrail: [],
      });
    }
    G.Audio?.play?.('hit', 0.20, 1.45);
    s.cooldowns.apple = p.cd;
  }

  // --- Skill 2: GIANT Battlefield Newton's Cradle Stage (Left swing -> CLANG -> impulse flash -> Right sweep & billiard chain -> Return -> Left sweep!) ---
  function castCradle(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 260);
    if (!cluster) { s.cooldowns.cradle = 0.35; return; }
    setPose(s, 'cradle', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);
    s.callouts.push({ x: cluster.x, y: cluster.y - 78, text: '巨型牛頓擺・動量守恆!', color: '#fbbf24', age: 0, ttl: 1.0, big: true });

    // Place the giant physical Newton's Cradle rack right over the action!
    const cx = (s.owner.x + cluster.x) * 0.5;
    const cy = (s.owner.y + cluster.y) * 0.5;
    s.cradles.push({
      move,
      cx, cy,
      spheres: p.spheres,
      dmg: p.dmg,
      sweepR: p.sweepR,
      chainR: p.chainR,
      age: 0,
      ttl: 1.45,
      rightHitDone: false,
      leftHitDone: false,
    });
    G.Audio?.play?.('crit', 0.28, 1.15);
    s.cooldowns.cradle = p.cd;
  }

  // --- Skill 3: Universal Gravitation (Mutual ●↔● Tethers + Kepler Orbits + Visible Enemy-to-Enemy CRASH Sparks!) ---
  function castGravity(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 330);
    if (!cluster) { s.cooldowns.gravity = 0.5; return; }
    setPose(s, 'gravity', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);
    s.callouts.push({ x: cluster.x, y: cluster.y - 54, text: '萬有引力・質量互撞!', color: '#f43f5e', age: 0, ttl: 1.05, big: true });

    for (let i = 0; i < p.wells; i++) {
      const offA = i === 0 ? 0 : (i * TAU) / p.wells;
      const wx = i === 0 ? cluster.x : clamp(cluster.x + Math.cos(offA) * 95, 40, (G.World?.w || 2000) - 40);
      const wy = i === 0 ? cluster.y : clamp(cluster.y + Math.sin(offA) * 95, 40, (G.World?.h || 2000) - 40);
      s.wells.push({
        move, x: wx, y: wy,
        r: p.radius,
        age: 0, ttl: p.duration,
        collideT: 0.26,
        collideDmg: p.collideDmg,
        collapseBase: p.collapseBase,
        capturedMass: 0,
        tethers: [], // Pairs of [e1, e2] visibly pulling into each other!
        collapsed: false,
      });
    }
    G.Audio?.play?.('boss', 0.25, 0.72);
    s.cooldowns.gravity = p.cd;
  }

  // --- Skill 4: 1666 Twin-Prism Darkroom Dispersion (Clear cinematic staging: Sun -> Pure White Beam -> Crystal Prism -> 7 Distinct Bands -> Inverted Prism Supernova!) ---
  function castOptics(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const aim = cluster ? Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'optics', aim, 1.55);
    s.impactFrame = 0.12;
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 64, text: '1666 經典光學・雙稜鏡色散', color: '#fde047', age: 0, ttl: 1.45, big: true });

    s.optics.push({
      move,
      cx: s.owner.x, cy: s.owner.y,
      baseAim: aim,
      beams: p.beams,
      length: p.length,
      beamDmg: p.beamDmg,
      novaRadius: p.novaRadius,
      novaDmg: p.novaDmg,
      age: 0,
      incidentT: 0.45, // Clear 0.45s white sunbeam hitting the prism first!
      disperseT: 1.25,
      ttl: 2.08,
      nextTick: 0.45,
      novaDone: false,
    });
    G.Audio?.play?.('level', 0.35, 0.85);
    s.cooldowns.optics = p.cd;
  }

  // --- Skill 5: Calculus (Dark Coordinate Plane + f(x) + Crimson Tangent dy/dx Slashes + Cyan Riemann ∫ Rectangles!) ---
  function castCalculus(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 350);
    if (!cluster) { s.cooldowns.calculus = 0.6; return; }
    setPose(s, 'calculus', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.45);
    s.callouts.push({ x: cluster.x, y: cluster.y - 56, text: '微積分 dy/dx → ∫ f(x)dx!', color: '#38bdf8', age: 0, ttl: 1.05, big: true });

    s.riemanns.push({
      move,
      cx: cluster.x, cy: cluster.y,
      width: p.width, height: p.height,
      slices: p.slices, dmg: p.dmg,
      age: 0, ttl: 1.18,
      tangentDone: false,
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

  function triggerCradleSweep(s, cr, dirSign) {
    // dirSign = +1 (rightward kick) or -1 (leftward return kick)
    const hitCenterX = cr.cx + dirSign * 78;
    const hitCenterY = cr.cy + 14;
    s.bursts.push({ x: hitCenterX, y: hitCenterY, r: cr.sweepR * 0.72, age: 0, ttl: 0.28, color: '#fbbf24', ring: '#ffffff', kind: 'cradle' });
    const struck = enemiesIn(hitCenterX, hitCenterY, cr.sweepR);
    const hitSet = new Set();
    for (const e of struck) {
      if (!stateLegal(s)) break;
      hitSet.add(e);
      dealDamage(s, e, cr.dmg, cr.move, { kb: isBossEnemy(e) ? 18 : 110, kx: dirSign, ky: 0, bossMul: 0.30 });
      // True billiard momentum transfer to enemies further outward along dirSign!
      const behind = enemiesIn(e.x + dirSign * 58, e.y, cr.chainR).filter(ne => !hitSet.has(ne)).slice(0, 3);
      for (const ne of behind) {
        if (!stateLegal(s)) break;
        hitSet.add(ne);
        s.cradleChains.push({ x0: e.x, y0: e.y - 12, x1: ne.x, y1: ne.y - 12, age: 0, ttl: 0.28 });
        dealDamage(s, ne, cr.dmg * 0.88, cr.move, { kb: isBossEnemy(ne) ? 20 : 145, kx: dirSign, ky: 0, bossMul: 0.26 });
      }
    }
    G.Audio?.play?.('crit', 0.30, dirSign > 0 ? 1.25 : 1.05);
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

    // 1. Update Free-Fall Apples (hover -> vertical g↓ drop -> BONK! -> bright parabolic bounce!)
    for (let i = s.fallingApples.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const a = s.fallingApples[i];
      if (a.phase === 'hover') {
        a.hoverT -= dt;
        if (a.hoverT <= 0) a.phase = 'drop';
      } else if (a.phase === 'drop') {
        a.vz += a.g * dt;
        a.z -= a.vz * dt;
        if (a.z <= 0) {
          a.z = 0;
          s.bursts.push({ x: a.x, y: a.y, r: a.splashR, age: 0, ttl: 0.26, color: '#ef4444', ring: '#fde047', kind: 'apple' });
          if (a.bounceCount === 0) {
            s.callouts.push({ x: a.x, y: a.y - 24, text: 'BONK!', color: '#fde047', age: 0, ttl: 0.36 });
          }
          const hits = enemiesIn(a.x, a.y, a.splashR);
          let mainVictim = null;
          for (const e of hits) {
            if (!stateLegal(s)) break;
            if (!mainVictim) mainVictim = e;
            a.seen.add(e);
            dealDamage(s, e, e === mainVictim ? a.dmg * 1.18 : a.dmg * 0.65, a.move, { bossMul: 0.34 });
          }
          if (a.bouncesLeft > 0 && stateLegal(s)) {
            const nextList = enemiesIn(a.x, a.y, 185).filter(e => !a.seen.has(e));
            const nextT = nextList[0] || enemiesIn(a.x, a.y, 185).find(e => e !== mainVictim);
            if (nextT) {
              a.bouncesLeft--;
              a.bounceCount++;
              a.phase = 'rebound';
              a.sx = a.x; a.sy = a.y;
              a.tx = nextT.x; a.ty = nextT.y;
              a.t = 0; a.dur = 0.28;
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
        a.z = 4 * 86 * u * (1 - u);
        a.arcTrail.push({ x: a.x, y: a.y - a.z - 10 });
        if (a.arcTrail.length > 10) a.arcTrail.shift();
        if (u >= 1) {
          a.z = 0;
          a.phase = 'drop';
          a.vz = 1000;
        }
      }
    }

    // 2. Update Giant Battlefield Newton's Cradle Stages!
    for (let i = s.cradles.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const cr = s.cradles[i];
      cr.age += dt;
      // 0.36s: Left sphere hits middle -> impulse flashes across -> Right sphere violently kicks out!
      if (!cr.rightHitDone && cr.age >= 0.40) {
        cr.rightHitDone = true;
        triggerCradleSweep(s, cr, +1);
      }
      // 0.92s: Right sphere swings back & hits middle -> impulse flashes back -> Left sphere violently kicks out!
      if (!cr.leftHitDone && cr.age >= 0.94) {
        cr.leftHitDone = true;
        triggerCradleSweep(s, cr, -1);
      }
      if (cr.age >= cr.ttl) s.cradles.splice(i, 1);
    }

    // 3. Update Universal Gravitation Wells (Visible ●↔● Mutual Tethers + Enemy-to-Enemy CRASH Sparks!)
    for (let i = s.wells.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const w = s.wells[i];
      w.age += dt;
      w.collideT -= dt;
      magnetGems(w.x, w.y, w.r * 1.55, 2.6);

      const inside = enemiesIn(w.x, w.y, w.r);
      w.tethers = [];
      for (let k = 0; k < Math.min(inside.length, 10); k++) {
        const e = inside[k];
        if (k + 1 < inside.length) w.tethers.push([e, inside[k + 1]]);
      }

      for (const e of inside) {
        const dx = w.x - e.x, dy = w.y - e.y;
        const d = Math.max(18, Math.hypot(dx, dy));
        const invSq = clamp((w.r * w.r) / (d * d), 0.75, 3.3);
        const pull = (isBossEnemy(e) ? 32 : 94 * invSq) * dt;
        const swirl = (isBossEnemy(e) ? 16 : 64) * dt;
        const nx = e.x + (dx / d) * pull + (-dy / d) * swirl;
        const ny = e.y + (dy / d) * pull + (dx / d) * swirl;
        if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
      }

      if (w.collideT <= 0 && w.age < w.ttl - 0.15) {
        w.collideT = 0.34;
        w.capturedMass = Math.max(w.capturedMass, inside.length);
        let sparksAdded = 0;
        for (const e of inside) {
          if (!stateLegal(s)) break;
          const collidedWith = inside.filter(o => o !== e && dist(e.x, e.y, o.x, o.y) <= 48);
          if (collidedWith.length > 0 || inside.length === 1) {
            if (collidedWith.length > 0 && sparksAdded < 5) {
              sparksAdded++;
              s.crashSparks.push({ x: (e.x + collidedWith[0].x) * 0.5, y: (e.y + collidedWith[0].y) * 0.5 - 10, age: 0, ttl: 0.22 });
            }
            dealDamage(s, e, w.collideDmg * (1 + Math.min(1.3, collidedWith.length * 0.28)), w.move, { bossMul: 0.28 });
          }
        }
      }

      if (w.age >= w.ttl && !w.collapsed) {
        w.collapsed = true;
        s.impactFrame = Math.max(s.impactFrame, 0.08);
        const massMul = 1 + Math.min(1.5, w.capturedMass * 0.11);
        s.bursts.push({ x: w.x, y: w.y, r: w.r * 1.15, age: 0, ttl: 0.46, color: '#dc2626', ring: '#0f172a', kind: 'gravity' });
        for (const e of enemiesIn(w.x, w.y, w.r * 1.15)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, w.collapseBase * massMul, w.move, { bossMul: 0.28 });
        }
        G.Audio?.play?.('boom', 0.32, 0.78);
        s.wells.splice(i, 1);
      }
    }

    // 4. Update 1666 Twin-Prism Darkroom Dispersion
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
          o.nextTick += 0.24;
          const prog = (o.age - o.incidentT) / o.disperseT;
          const sweep = (prog - 0.5) * 0.90;
          const hitThisTick = new Set();
          for (let b = 0; b < o.beams; b++) {
            const sp = SPECTRUM[b % SPECTRUM.length];
            const ang = o.baseAim + sweep + sp.angleOff * 1.35;
            const len = o.length * sp.lenMul;
            const ex = px + Math.cos(ang) * len;
            const ey = py + Math.sin(ang) * len;
            for (const e of lineHitEnemies(px, py, ex, ey, 24)) {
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
        s.impactFrame = Math.max(s.impactFrame, 0.13);
        const nx = o.cx + Math.cos(o.baseAim) * 120;
        const ny = o.cy + Math.sin(o.baseAim) * 120;
        s.bursts.push({ x: nx, y: ny, r: o.novaRadius, age: 0, ttl: 0.58, color: '#ffffff', ring: '#d946ef', kind: 'supernova' });
        magnetGems(nx, ny, o.novaRadius * 1.9, 4.2);
        for (const e of enemiesIn(nx, ny, o.novaRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, o.novaDmg, o.move, { bossMul: 0.22 });
        }
        G.Audio?.play?.('boom', 0.42, 0.95);
      }

      if (o.age >= o.ttl) s.optics.splice(i, 1);
    }

    // 5. Update Calculus (Crimson dy/dx Tangent Slash -> Cyan ∫ Riemann Rectangles!)
    for (let i = s.riemanns.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const rm = s.riemanns[i];
      rm.age += dt;
      // Phase 1 (0.14s): Crimson derivative tangent slash dy/dx across the curve peak!
      if (!rm.tangentDone && rm.age >= 0.14) {
        rm.tangentDone = true;
        for (const e of lineHitEnemies(rm.cx - rm.width * 0.55, rm.cy - 22, rm.cx + rm.width * 0.55, rm.cy - 22, 34)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, rm.dmg * 0.95, rm.move, { critBonus: 0.35, color: '#f43f5e', bossMul: 0.26 });
        }
      }
      // Phase 2: Left-to-right Riemann sum ∫ rectangles!
      if (rm.age >= 0.22) {
        const curSlice = Math.min(rm.slices - 1, Math.floor(((rm.age - 0.22) / (rm.ttl * 0.58)) * rm.slices));
        while (rm.sweptSlice < curSlice) {
          rm.sweptSlice++;
          const sw = rm.width / rm.slices;
          const rx = rm.cx - rm.width * 0.5 + (rm.sweptSlice + 0.5) * sw;
          const ry = rm.cy;
          for (const e of enemiesIn(rx, ry, Math.max(sw, rm.height * 0.58))) {
            if (!stateLegal(s)) break;
            if (Math.abs(e.x - rx) <= sw * 0.78 + (e.r || 12) && Math.abs(e.y - ry) <= rm.height * 0.55 + (e.r || 12)) {
              dealDamage(s, e, rm.dmg, rm.move, { critBonus: 0.22, color: '#38bdf8', bossMul: 0.28 });
            }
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
    for (let i = s.cradleChains.length - 1; i >= 0; i--) {
      s.cradleChains[i].age += dt;
      if (s.cradleChains[i].age >= s.cradleChains[i].ttl) s.cradleChains.splice(i, 1);
    }
    for (let i = s.crashSparks.length - 1; i >= 0; i--) {
      s.crashSparks[i].age += dt;
      if (s.crashSparks[i].age >= s.crashSparks[i].ttl) s.crashSparks.splice(i, 1);
    }
    for (let i = s.callouts.length - 1; i >= 0; i--) {
      s.callouts[i].age += dt;
      if (s.callouts[i].age >= s.callouts[i].ttl) s.callouts.splice(i, 1);
    }
  }

  // --- Ground-plane VFX ---
  function drawGround(ctx, s) {
    // 1. Falling Apple target rings
    for (const a of s.fallingApples) {
      const scale = clamp(1 - a.z / 200, 0.3, 1);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.scale(1, 0.65);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
      ctx.beginPath();
      ctx.arc(0, 0, 16 * scale, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, a.splashR * 0.7 * scale, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Universal Gravitation Wells + Visible ●↔● Mutual Attraction Tethers!
    for (const w of s.wells) {
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(1, 0.72);
      const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, w.r);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
      grad.addColorStop(0.5, 'rgba(185, 28, 28, 0.42)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, w.r, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.68)';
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

      // Draw visible mutual-attraction tether lines between enemies being pulled together!
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      for (const [e1, e2] of w.tethers) {
        if (!targetable(e1) || !targetable(e2)) continue;
        ctx.beginPath();
        ctx.moveTo(e1.x, e1.y - 8);
        ctx.lineTo(e2.x, e2.y - 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Calculus High-Contrast Dark Coordinate Plane + f(x) + Crimson dy/dx Tangent + Cyan ∫ Rectangles!
    for (const rm of s.riemanns) {
      const fade = clamp(1 - Math.max(0, rm.age / rm.ttl - 0.68) / 0.32, 0, 1);
      const sw = rm.width / rm.slices;
      const x0 = rm.cx - rm.width * 0.5;
      const baseY = rm.cy + rm.height * 0.42;
      ctx.save();
      ctx.globalAlpha = 0.90 * fade;

      // Dark slate math-board backing so axes & Riemann bars pop vividly on green grass!
      ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
      ctx.fillRect(x0 - 16, baseY - rm.height - 16, rm.width + 32, rm.height + 32);

      // Axes
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0 - 12, baseY);
      ctx.lineTo(x0 + rm.width + 12, baseY);
      ctx.moveTo(x0, baseY + 10);
      ctx.lineTo(x0, baseY - rm.height - 10);
      ctx.stroke();

      // Riemann sum ∫ rectangles sweeping left-to-right!
      for (let k = 0; k <= rm.sweptSlice; k++) {
        const u = (k + 0.5) / rm.slices;
        const h = rm.height * (0.35 + 0.65 * Math.sin(u * Math.PI));
        ctx.fillStyle = k === rm.sweptSlice ? 'rgba(253, 224, 71, 0.65)' : 'rgba(56, 189, 248, 0.38)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.fillRect(x0 + k * sw, baseY - h, sw - 2, h);
        ctx.strokeRect(x0 + k * sw, baseY - h, sw - 2, h);
      }

      // Smooth golden curve f(x)
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let sIdx = 0; sIdx <= 20; sIdx++) {
        const u = sIdx / 20;
        const px = x0 + u * rm.width;
        const py = baseY - rm.height * (0.35 + 0.65 * Math.sin(u * Math.PI));
        if (sIdx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Crimson tangent derivative line dy/dx across curve peak!
      if (rm.tangentDone) {
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(x0 - 10, baseY - rm.height);
        ctx.lineTo(x0 + rm.width + 10, baseY - rm.height);
        ctx.stroke();
      }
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
      ctx.lineWidth = b.kind === 'supernova' ? 11 * (1 - t) + 2 : 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- Air-plane VFX ---
  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Free-Fall Gravity Apples (g↓ drop line + big bright red apple with green leaf + parabolic rebound trail!)
    for (const a of s.fallingApples) {
      const ay = a.y - a.z - 12;
      ctx.save();
      if (a.phase === 'hover' || a.phase === 'drop') {
        // Clear vertical g↓ gravity drop trajectory line!
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(a.x, ay + 10);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (a.arcTrail.length > 1) {
        // Bright parabolic 3rd-law bounce arc!
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.lineWidth = 3.5;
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
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fecaca';
      ctx.beginPath();
      ctx.arc(-3.5, -3.5, 3.2, 0, TAU);
      ctx.fill();
      // Leaf + stem (instant apple silhouette!)
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(4, -r - 2, 5, 2.6, -0.4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -r + 1);
      ctx.lineTo(1, -r - 5);
      ctx.stroke();
      ctx.restore();
    }

    // 2. GIANT Battlefield Newton's Cradle Stage (Huge metallic frame + 5-7 swinging giant steel spheres!)
    for (const cr of s.cradles) {
      const fade = clamp(Math.min(cr.age * 8, (cr.ttl - cr.age) * 5), 0, 1);
      const count = cr.spheres;
      const ballR = 15;
      const spacing = ballR * 2.04;
      const barY = cr.cy - 78;
      const restY = cr.cy + 8;
      const cordLen = restY - barY;
      const startX = cr.cx - ((count - 1) * spacing) * 0.5;

      // Compute exact physical pendulum angles for leftmost & rightmost spheres!
      let leftAngle = 0;   // negative = lifted left
      let rightAngle = 0;  // positive = lifted right
      let impulseIdx = -1;

      if (cr.age < 0.28) {
        // Left ball lifted high & swinging down!
        const u = cr.age / 0.28;
        leftAngle = -1.15 * Math.cos(u * Math.PI * 0.5);
      } else if (cr.age < 0.40) {
        // Golden impulse wave flashes left->right through stationary middle balls!
        const u = (cr.age - 0.28) / 0.12;
        impulseIdx = Math.floor(u * count);
      } else if (cr.age < 0.84) {
        // Right ball violently swings WAY out & comes back down!
        const u = (cr.age - 0.40) / 0.44;
        rightAngle = 1.25 * Math.sin(u * Math.PI);
      } else if (cr.age < 0.94) {
        // Impulse flashes right->left back through stationary middle balls!
        const u = (cr.age - 0.84) / 0.10;
        impulseIdx = count - 1 - Math.floor(u * count);
      } else {
        // Left ball violently swings WAY out!
        const u = clamp((cr.age - 0.94) / 0.48, 0, 1);
        leftAngle = -1.25 * Math.sin(u * Math.PI);
      }

      ctx.save();
      ctx.globalAlpha = fade;
      // Giant metallic top bar & side pillars
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(startX - 42, barY);
      ctx.lineTo(startX + (count - 1) * spacing + 42, barY);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(startX - 38, barY); ctx.lineTo(startX - 54, restY + 26);
      ctx.moveTo(startX + (count - 1) * spacing + 38, barY); ctx.lineTo(startX + (count - 1) * spacing + 54, restY + 26);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const anchorX = startX + i * spacing;
        const ang = i === 0 ? leftAngle : (i === count - 1 ? rightAngle : 0);
        const bx = anchorX + Math.sin(ang) * cordLen;
        const by = barY + Math.cos(ang) * cordLen;
        const isLit = (i === impulseIdx);

        // Steel suspension cord
        ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(anchorX, barY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Giant chrome steel sphere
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

    // 3. Billiard Momentum Chain Lines & Enemy-Enemy Crash Sparks!
    for (const ch of s.cradleChains) {
      const t = ch.age / ch.ttl;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5 * (1 - t) + 1;
      ctx.beginPath();
      ctx.moveTo(ch.x0, ch.y0);
      ctx.lineTo(ch.x1, ch.y1);
      ctx.stroke();
      ctx.restore();
    }
    for (const sp of s.crashSparks) {
      const t = sp.age / sp.ttl;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6 + t * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
        ctx.lineTo(Math.cos(a) * (18 + t * 14), Math.sin(a) * (18 + t * 14));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Live Mass M Readout on Universal Gravitation Wells
    for (const w of s.wells) {
      ctx.save();
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 3.5;
      const txt = `總質量 M=${w.capturedMass}`;
      ctx.strokeText(txt, w.x, w.y - 4);
      ctx.fillStyle = '#fde047';
      ctx.fillText(txt, w.x, w.y - 4);
      ctx.restore();
    }

    // 5. 1666 Twin-Prism Darkroom Dispersion (Clear Sun -> Thick White Beam -> Crystal Prism -> 7 Bands -> Inverted Prism!)
    for (const o of s.optics) {
      ctx.save();
      const sunX = o.cx - Math.cos(o.baseAim) * 72;
      const sunY = o.cy - 48 - Math.sin(o.baseAim) * 32;
      const px = o.cx + Math.cos(o.baseAim) * 44;
      const py = o.cy - 14 + Math.sin(o.baseAim) * 32;

      const sg = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 48);
      sg.addColorStop(0, 'rgba(255, 255, 255, 1)');
      sg.addColorStop(0.5, 'rgba(250, 204, 21, 0.78)');
      sg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 48, 0, TAU);
      ctx.fill();

      // Thick PURE WHITE Incident Sunbeam entering prism!
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 14;
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(px, py);
      ctx.stroke();

      // Large Crystal Glass Prism
      ctx.fillStyle = 'rgba(224, 242, 254, 0.90)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, py - 24);
      ctx.lineTo(px + 22, py + 15);
      ctx.lineTo(px - 22, py + 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (o.age >= o.incidentT && o.age <= o.incidentT + o.disperseT + 0.15) {
        const prog = clamp((o.age - o.incidentT) / o.disperseT, 0, 1);
        const sweep = (prog - 0.5) * 0.90;
        ctx.globalCompositeOperation = 'lighter';
        for (let b = 0; b < o.beams; b++) {
          const sp = SPECTRUM[b % SPECTRUM.length];
          const ang = o.baseAim + sweep + sp.angleOff * 1.35;
          const len = o.length * sp.lenMul;
          const ex = px + Math.cos(ang) * len;
          const ey = py + Math.sin(ang) * len;
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = 13;
          ctx.globalAlpha = 0.78;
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
        if (prog > 0.68) {
          const rx = o.cx + Math.cos(o.baseAim) * 120;
          const ry = o.cy - 14 + Math.sin(o.baseAim) * 120;
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(rx, ry + 22);
          ctx.lineTo(rx + 20, ry - 14);
          ctx.lineTo(rx - 20, ry - 14);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 6. Clamped Anime Callouts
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
    G.JujutsuGrowth.registerQuantityConsumer('newton-cradle', (player, move) => ({ 巨型牛頓擺球數: profile(player, move).spheres }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-gravity', (player, move) => ({ 萬有引力核心數: profile(player, move).wells }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-optics', (player, move) => ({ 雙稜鏡光譜束數: profile(player, move).beams }));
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
