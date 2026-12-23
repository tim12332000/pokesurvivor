/* Isaac Newton (dex 30025) — JoJo x HxH x One Piece x DBZ Crossover Physics Combat System.
 *
 * All skills are passive:true (auto-cast, never occupy selectable active slots):
 *   Lv.1 naruto-newton          (newton-apple)    : Gravity Falling Apple + F=ma recoil shockwave (NinjaToolBounce eligible!) + Gravity Mark
 *   Lv.2 naruto-newton-cradle   (newton-cradle)   : Giant Newton's Cradle floating steel spheres (+1 sphere/lvl) slamming momentum chain waves
 *   Lv.4 naruto-newton-gravity  (newton-gravity)  : Universal Gravitation (萬有引力) black-red Conqueror aura gravity well + collapse + mark detonate
 *   Lv.6 naruto-newton-optics   (newton-optics)   : Classical Optics (經典光學) golden sun + prism 7-spectrum sweeping laser beams + supernova climax
 *   Lv.8 naruto-newton-calculus (newton-calculus) : Fluxions & Orbital Mechanics awakening — crit/speed/orbital bombardment + Lv.3 lethal-save inertia rebound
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
  const SPECTRUM = ['#ff2d55', '#ff7b00', '#ffd60a', '#22c55e', '#00d2ff', '#4f46e5', '#c026d3'];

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
        cooldowns: { apple: 0.35, cradle: 1.4, gravity: 3.2, optics: 6.5, orbital: 4.5 },
        pose: null,
        apples: [],      // Gravity falling apple projectiles (NinjaToolBounce eligible!)
        cradlePhase: 0,  // Visual idle oscillation for floating Newton's Cradle spheres
        cradleSlams: [], // Active momentum chain waves launched by Newton's Cradle
        wells: [],       // Universal Gravitation pull wells
        optics: [],      // Classical Optics prism beam + supernova ultimates
        orbitals: [],    // Calculus orbital strikes
        bursts: [],      // Shockwaves & supernova blasts
        slashes: [],     // Comic impact slashes & lightning arcs
        callouts: [],    // Floating anime kanji / physics formula callouts
        marks: new Map(),// enemy -> { stacks, until }
        impactFrame: 0,  // Brief B&W manga impact frame flash (<= 0.12s)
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
      return {
        cd: Math.max(1.05, (1.88 - (lv - 1) * 0.14) * cm),
        count: Math.min(6, 1 + Math.floor(lv / 2) + qb),
        dmg: Math.round((19 + (lv - 1) * 6) * atkScale(owner, move)),
        speed: 440 + lv * 22,
        range: 300 + lv * 20,
        splashR: Math.round((34 + lv * 4) * gm),
        markBurstDmg: Math.round((52 + (lv - 1) * 16) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-cradle') {
      return {
        cd: Math.max(3.2, (5.5 - (lv - 1) * 0.40) * cm),
        spheres: Math.min(9, 2 + lv + Math.floor(qb / 2)),
        waves: Math.min(4, 1 + Math.floor(qb / 3) + (lv >= 4 ? 1 : 0)),
        dmg: Math.round((76 + (lv - 1) * 24) * atkScale(owner, move)),
        range: Math.round((255 + lv * 22) * gm),
        width: Math.round((40 + lv * 4) * gm),
      };
    }
    if (mode === 'newton-gravity') {
      return {
        cd: Math.max(6.8, (11.8 - (lv - 1) * 0.80) * cm),
        wells: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((175 + (lv - 1) * 20) * gm),
        duration: 2.0 + (lv - 1) * 0.16,
        tickDmg: Math.round((22 + (lv - 1) * 7) * atkScale(owner, move)),
        collapseDmg: Math.round((560 + (lv - 1) * 180) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-optics') {
      return {
        cd: Math.max(15.5, (24.0 - (lv - 1) * 1.4) * cm),
        beams: Math.min(11, 7 + Math.floor(qb / 2)),
        length: Math.round((430 + (lv - 1) * 40) * gm),
        beamDmg: Math.round((135 + (lv - 1) * 42) * atkScale(owner, move)),
        novaRadius: Math.round((380 + (lv - 1) * 36) * gm),
        novaDmg: Math.round((1180 + (lv - 1) * 360) * atkScale(owner, move)),
      };
    }
    if (mode === 'newton-calculus') {
      return {
        cd: Math.max(9.0, (14.8 - (lv - 1) * 0.95) * cm),
        strikes: Math.min(5, 2 + Math.floor(lv / 2) + Math.floor(qb / 3)),
        radius: Math.round((88 + (lv - 1) * 10) * gm),
        dmg: Math.round((130 + (lv - 1) * 40) * atkScale(owner, move)),
        spdBonus: 0.10 + (lv - 1) * 0.03,
        critBonus: 0.14 + (lv - 1) * 0.04,
        dmgMul: 1.12 + (lv - 1) * 0.06,
      };
    }
    return { cd: 2, count: 1, dmg: 30 };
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

  function nearestEnemy(x, y, r) {
    let best = null, bestD = r;
    for (const e of enemiesIn(x, y, r)) {
      const d = dist(x, y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function densestCluster(x, y, r) {
    const list = enemiesIn(x, y, r);
    if (!list.length) return null;
    let best = list[0], bestScore = -1;
    for (let i = 0; i < Math.min(list.length, 18); i++) {
      const e = list[i];
      let score = isBossEnemy(e) ? 3.5 : 1;
      for (let j = 0; j < Math.min(list.length, 24); j++) {
        if (i !== j && dist(e.x, e.y, list[j].x, list[j].y) <= 115) score += 1;
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function dealDamage(s, enemy, rawDmg, move, opts = {}) {
    if (!stateLegal(s) || !targetable(enemy) || rawDmg <= 0) return 0;
    const owner = s.owner;
    // Keep boss TTK in the exhilarating 6s-25s sweet spot (prevent <4s instant melt)
    let dmg = isBossEnemy(enemy) ? rawDmg * (opts.bossMul ?? 0.28) : rawDmg;
    const critChance = clamp((owner.critChance || 0.08) + (opts.critBonus || 0), 0, 0.85);
    const crit = Math.random() < critChance;
    if (crit) dmg *= 1.65;
    dmg = Math.max(1, Math.round(dmg));

    const prevHp = Math.max(0, enemy.hp) + Math.max(0, enemy.shield || 0);
    const moveId = move?.id || 'naruto-newton';
    const color = opts.color || (move?.digiMode === 'newton-optics' ? '#fde047' : move?.digiMode === 'newton-gravity' ? '#f43f5e' : '#fca5a5');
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
    if (opts.addMark && stateLegal(s) && targetable(enemy)) {
      addGravityMark(s, enemy, opts.addMark, move);
    }
    return dealt;
  }

  function addGravityMark(s, enemy, stacks, move) {
    const cur = s.marks.get(enemy) || { stacks: 0, until: 0 };
    cur.stacks = Math.min(3, cur.stacks + stacks);
    cur.until = s.clock + 5.5;
    s.marks.set(enemy, cur);
    if (cur.stacks >= 3) {
      s.marks.delete(enemy);
      const mApple = moveByMode(s.owner, 'newton-apple') || move;
      const p = profile(s.owner, mApple);
      s.bursts.push({ x: enemy.x, y: enemy.y, r: p.splashR * 1.15, age: 0, ttl: 0.34, color: '#ef4444', ring: '#111827', kind: 'mark' });
      const targets = enemiesIn(enemy.x, enemy.y, p.splashR * 1.15);
      for (const t of targets) {
        if (!stateLegal(s)) break;
        dealDamage(s, t, p.markBurstDmg, mApple, { bossMul: 0.55 });
      }
    }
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
        const pull = Math.min(d, 220 * strength * 0.016);
        g.x += ((x - g.x) / d) * pull;
        g.y += ((y - g.y) / d) * pull;
      }
    }
  }

  // --- Skill 1: Gravity Apple (NinjaToolBounce eligible!) ---
  function castApple(s, move) {
    const p = profile(s.owner, move);
    const target = nearestEnemy(s.owner.x, s.owner.y, p.range);
    const baseAngle = target ? Math.atan2(target.y - s.owner.y, target.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'apple', baseAngle, 0.28);

    const spread = p.count > 1 ? Math.min(0.95, (p.count - 1) * 0.16) : 0;
    for (let i = 0; i < p.count; i++) {
      const off = p.count === 1 ? 0 : -spread * 0.5 + (spread * i) / (p.count - 1);
      const ang = baseAngle + off;
      const tb = G.NinjaToolBounce?.create ? G.NinjaToolBounce.create(s.owner, move.id) : null;
      s.apples.push({
        id: ++serial,
        owner: s.owner,
        move,
        x: s.owner.x + Math.cos(ang) * 16,
        y: s.owner.y + Math.sin(ang) * 16,
        px: s.owner.x,
        py: s.owner.y,
        vx: Math.cos(ang) * p.speed,
        vy: Math.sin(ang) * p.speed,
        t: 0,
        life: p.range / p.speed + 0.18,
        dmg: p.dmg,
        splashR: p.splashR,
        hit: new Set(),
        toolBounce: tb,
        spin: Math.random() * TAU,
      });
    }
    G.Audio?.play?.('hit', 0.22, 1.35);
    s.cooldowns.apple = p.cd;
  }

  // --- Skill 2: Giant Newton's Cradle Momentum Chain ---
  function castCradle(s, move) {
    const p = profile(s.owner, move);
    const target = nearestEnemy(s.owner.x, s.owner.y, p.range + 60);
    if (!target) { s.cooldowns.cradle = 0.35; return; }
    const baseAngle = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    setPose(s, 'cradle', baseAngle, 0.42);
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 44, text: 'F = ma 動量傳導!', color: '#fbbf24', age: 0, ttl: 0.75 });

    for (let w = 0; w < p.waves; w++) {
      const ang = baseAngle + (w === 0 ? 0 : (w % 2 === 1 ? 1 : -1) * Math.ceil(w / 2) * 0.32);
      s.cradleSlams.push({
        move,
        ox: s.owner.x,
        oy: s.owner.y,
        x: s.owner.x,
        y: s.owner.y,
        ang,
        dist: 0,
        maxDist: p.range,
        speed: 560,
        width: p.width,
        dmg: p.dmg,
        spheres: p.spheres,
        delay: w * 0.12,
        hit: new Set(),
        chainCount: 0,
      });
    }
    G.Audio?.play?.('crit', 0.28, 0.9);
    s.cooldowns.cradle = p.cd;
  }

  // --- Skill 3: Universal Gravitation (萬有引力) ---
  function castGravity(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 330);
    if (!cluster) { s.cooldowns.gravity = 0.5; return; }
    const aim = Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x);
    setPose(s, 'gravity', aim, 0.55);
    s.callouts.push({ x: cluster.x, y: cluster.y - 52, text: '萬有引力', color: '#f43f5e', age: 0, ttl: 1.05, big: true });

    for (let i = 0; i < p.wells; i++) {
      const offA = i === 0 ? 0 : (i * TAU) / p.wells;
      const wx = i === 0 ? cluster.x : clamp(cluster.x + Math.cos(offA) * 95, 40, (G.World?.w || 2000) - 40);
      const wy = i === 0 ? cluster.y : clamp(cluster.y + Math.sin(offA) * 95, 40, (G.World?.h || 2000) - 40);
      s.wells.push({
        move, x: wx, y: wy,
        r: p.radius,
        age: 0, ttl: p.duration,
        tickT: 0.22,
        tickDmg: p.tickDmg,
        collapseDmg: p.collapseDmg,
        collapsed: false,
      });
    }
    G.Audio?.play?.('boss', 0.25, 0.72);
    s.cooldowns.gravity = p.cd;
  }

  // --- Skill 4: Classical Optics (經典光學 — 7-Spectrum Prism Laser + Supernova) ---
  function castOptics(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const aim = cluster ? Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'optics', aim, 1.35);
    s.impactFrame = 0.11;
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 62, text: '經典光學・稜鏡超新星', color: '#fde047', age: 0, ttl: 1.35, big: true });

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
      chargeT: 0.45,
      sweepT: 1.25,
      ttl: 1.95,
      nextTick: 0.45,
      novaDone: false,
    });
    G.Audio?.play?.('level', 0.35, 0.85);
    s.cooldowns.optics = p.cd;
  }

  // --- Skill 5: Calculus Orbital Bombardment ---
  function castOrbital(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 380).sort((a, b) => (b.hp || 0) - (a.hp || 0));
    if (!list.length) { s.cooldowns.orbital = 0.6; return; }
    for (let i = 0; i < Math.min(p.strikes, list.length); i++) {
      const t = list[i];
      s.orbitals.push({
        move, x: t.x, y: t.y, r: p.radius, dmg: p.dmg,
        age: 0, delay: 0.38 + i * 0.11, hitDone: false, ttl: 0.85 + i * 0.11,
      });
    }
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 46, text: 'd²r/dt² 軌道轟炸', color: '#38bdf8', age: 0, ttl: 0.9 });
    s.cooldowns.orbital = p.cd;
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
    s.cradlePhase += dt * 3.8;
    if (s.impactFrame > 0) s.impactFrame = Math.max(0, s.impactFrame - dt);

    if (s.pose) {
      s.pose.age += dt;
      if (s.pose.age >= s.pose.ttl) s.pose = null;
    }

    // Expire marks
    for (const [e, mk] of s.marks) {
      if (!targetable(e) || s.clock >= mk.until) s.marks.delete(e);
    }

    syncCalculusBuff(s);

    // Cooldowns & auto-casts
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
      s.cooldowns.orbital -= dt;
      if (s.cooldowns.orbital <= 0) castOrbital(s, mCalc);
    }

    // 1. Update Gravity Apples (with real NinjaToolBounce ricochet!)
    for (let i = s.apples.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const a = s.apples[i];
      a.t += dt;
      a.spin += dt * 14;
      if (a.toolBounce?.chaining) G.NinjaToolBounce?.aimProjectile?.(a);
      const nx = a.x + a.vx * dt;
      const ny = a.y + a.vy * dt;
      if (!clearPath(a.x, a.y, nx, ny, 6) || a.t >= a.life) {
        s.apples.splice(i, 1);
        continue;
      }
      a.px = a.x; a.py = a.y; a.x = nx; a.y = ny;

      const hitList = enemiesIn(a.x, a.y, 16);
      let victim = null;
      for (const e of hitList) {
        if (!a.hit.has(e)) { victim = e; break; }
      }
      if (victim) {
        a.hit.add(victim);
        dealDamage(s, victim, a.dmg, a.move, { addMark: 1, bossMul: 0.65 });
        // F=ma recoil mini shockwave
        s.bursts.push({ x: victim.x, y: victim.y, r: a.splashR * 0.72, age: 0, ttl: 0.22, color: '#ef4444', ring: '#fca5a5', kind: 'apple' });
        if (stateLegal(s)) {
          for (const ne of enemiesIn(victim.x, victim.y, a.splashR * 0.72)) {
            if (!stateLegal(s)) break;
            if (ne !== victim) dealDamage(s, ne, a.dmg * 0.42, a.move, { bossMul: 0.5 });
          }
        }
        // Try NinjaToolBounce ricochet
        if (a.toolBounce && G.NinjaToolBounce?.redirectProjectile?.(a, victim)) {
          a.hit.clear();
          a.hit.add(victim);
          continue;
        }
        s.apples.splice(i, 1);
      }
    }

    // 2. Update Newton's Cradle Momentum Chain Waves
    for (let i = s.cradleSlams.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const c = s.cradleSlams[i];
      if (c.delay > 0) { c.delay -= dt; continue; }
      const step = c.speed * dt;
      c.dist += step;
      c.x = c.ox + Math.cos(c.ang) * c.dist;
      c.y = c.oy + Math.sin(c.ang) * c.dist;
      const hits = enemiesIn(c.x, c.y, c.width * 0.65);
      for (const e of hits) {
        if (!stateLegal(s)) break;
        if (c.hit.has(e)) continue;
        c.hit.add(e);
        c.chainCount++;
        const chainMul = Math.min(1.65, 1 + (c.chainCount - 1) * 0.08);
        dealDamage(s, e, c.dmg * chainMul, c.move, {
          addMark: 1,
          kb: isBossEnemy(e) ? 24 : 95,
          kx: Math.cos(c.ang),
          ky: Math.sin(c.ang),
          bossMul: 0.60,
        });
        s.slashes.push({ x: e.x, y: e.y, ang: c.ang, age: 0, ttl: 0.20, color: '#fbbf24', len: 42 });
      }
      if (c.dist >= c.maxDist || !clearPath(c.ox, c.oy, c.x, c.y, 4)) {
        s.bursts.push({ x: c.x, y: c.y, r: c.width * 1.15, age: 0, ttl: 0.26, color: '#e2e8f0', ring: '#fbbf24', kind: 'cradle' });
        s.cradleSlams.splice(i, 1);
      }
    }

    // 3. Update Universal Gravitation Wells
    for (let i = s.wells.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const w = s.wells[i];
      w.age += dt;
      w.tickT -= dt;
      magnetGems(w.x, w.y, w.r * 1.45, 2.2);

      // Continuous pull
      const inside = enemiesIn(w.x, w.y, w.r);
      for (const e of inside) {
        const d = dist(w.x, w.y, e.x, e.y);
        if (d > 14) {
          const pull = (isBossEnemy(e) ? 38 : 135) * dt;
          const nx = e.x + ((w.x - e.x) / d) * pull;
          const ny = e.y + ((w.y - e.y) / d) * pull;
          if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
        }
      }

      if (w.tickT <= 0 && w.age < w.ttl - 0.15) {
        w.tickT = 0.34;
        for (const e of inside) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, w.tickDmg, w.move, { addMark: 1, bossMul: 0.55 });
        }
      }

      if (w.age >= w.ttl && !w.collapsed) {
        w.collapsed = true;
        s.impactFrame = Math.max(s.impactFrame, 0.08);
        s.bursts.push({ x: w.x, y: w.y, r: w.r * 1.12, age: 0, ttl: 0.42, color: '#dc2626', ring: '#0f172a', kind: 'gravity' });
        const victims = enemiesIn(w.x, w.y, w.r * 1.12);
        for (const e of victims) {
          if (!stateLegal(s)) break;
          const hasMark = s.marks.has(e);
          if (hasMark) s.marks.delete(e);
          dealDamage(s, e, w.collapseDmg * (hasMark ? 1.35 : 1), w.move, { bossMul: 0.58 });
        }
        G.Audio?.play?.('boom', 0.32, 0.78);
        s.wells.splice(i, 1);
      }
    }

    // 4. Update Classical Optics (7-Spectrum Prism Laser + Supernova)
    for (let i = s.optics.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const o = s.optics[i];
      o.age += dt;
      o.cx = owner.x;
      o.cy = owner.y;

      if (o.age >= o.chargeT && o.age <= o.chargeT + o.sweepT) {
        if (o.age >= o.nextTick) {
          o.nextTick += 0.24;
          const prog = (o.age - o.chargeT) / o.sweepT;
          const sweepOff = (prog - 0.5) * 1.35;
          const fan = 1.45;
          const hitThisTick = new Set();
          for (let b = 0; b < o.beams; b++) {
            const frac = o.beams > 1 ? b / (o.beams - 1) - 0.5 : 0;
            const ang = o.baseAim + sweepOff + frac * fan;
            const ex = o.cx + Math.cos(ang) * o.length;
            const ey = o.cy + Math.sin(ang) * o.length;
            for (const e of lineHitEnemies(o.cx, o.cy, ex, ey, 22)) {
              if (!stateLegal(s)) break;
              if (hitThisTick.has(e)) continue;
              hitThisTick.add(e);
              dealDamage(s, e, o.beamDmg, o.move, { addMark: 1, bossMul: 0.52 });
            }
          }
        }
      }

      if (!o.novaDone && o.age >= o.chargeT + o.sweepT) {
        o.novaDone = true;
        s.impactFrame = Math.max(s.impactFrame, 0.12);
        const nx = o.cx + Math.cos(o.baseAim) * 90;
        const ny = o.cy + Math.sin(o.baseAim) * 90;
        s.bursts.push({ x: nx, y: ny, r: o.novaRadius, age: 0, ttl: 0.55, color: '#d946ef', ring: '#fde047', kind: 'supernova' });
        magnetGems(nx, ny, o.novaRadius * 1.8, 3.5);
        for (const e of enemiesIn(nx, ny, o.novaRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, o.novaDmg, o.move, { bossMul: 0.22 });
        }
        G.Audio?.play?.('boom', 0.40, 0.95);
      }

      if (o.age >= o.ttl) s.optics.splice(i, 1);
    }

    // 5. Update Calculus Orbital Strikes
    for (let i = s.orbitals.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const ob = s.orbitals[i];
      ob.age += dt;
      if (!ob.hitDone && ob.age >= ob.delay) {
        ob.hitDone = true;
        s.bursts.push({ x: ob.x, y: ob.y, r: ob.r, age: 0, ttl: 0.34, color: '#38bdf8', ring: '#fef08a', kind: 'orbital' });
        for (const e of enemiesIn(ob.x, ob.y, ob.r)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, ob.dmg, ob.move, { bossMul: 0.55 });
        }
      }
      if (ob.age >= ob.ttl) s.orbitals.splice(i, 1);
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
    // 1. Universal Gravitation Wells
    for (const w of s.wells) {
      const t = clamp(w.age / w.ttl, 0, 1);
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(1, 0.72);
      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, w.r);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.88)');
      grad.addColorStop(0.45, 'rgba(185, 28, 28, 0.42)');
      grad.addColorStop(0.85, 'rgba(244, 63, 94, 0.18)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, w.r, 0, TAU);
      ctx.fill();

      // Rotating Conqueror black-red rings
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.6;
      for (let k = 0; k < 3; k++) {
        const rr = w.r * (1 - ((w.age * 1.4 + k * 0.33) % 1));
        ctx.globalAlpha = 0.65 * (1 - rr / w.r);
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, TAU);
        ctx.stroke();
      }
      // Black-red jagged Conqueror lightning spokes
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      for (let k = 0; k < 6; k++) {
        const a = w.age * 4.5 + (k * TAU) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
        ctx.lineTo(Math.cos(a + 0.25) * w.r * 0.55, Math.sin(a + 0.25) * w.r * 0.55);
        ctx.lineTo(Math.cos(a - 0.1) * w.r * (0.95 - t * 0.2), Math.sin(a - 0.1) * w.r * (0.95 - t * 0.2));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Calculus Orbital target rings
    for (const ob of s.orbitals) {
      const p = clamp(ob.age / ob.delay, 0, 1);
      ctx.save();
      ctx.translate(ob.x, ob.y);
      ctx.scale(1, 0.72);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(0, 0, ob.r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, ob.r * p, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 3. Shockwave Bursts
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
      ctx.lineWidth = b.kind === 'supernova' ? 9 * (1 - t) + 2 : 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- Air-plane VFX ---
  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Floating Newton's Cradle Spheres beside Newton (visible visual growth per level!)
    const mCradle = moveByMode(owner, 'newton-cradle');
    if (mCradle) {
      const p = profile(owner, mCradle);
      const count = p.spheres;
      const spacing = 13;
      const baseY = owner.y - 54;
      const startX = owner.x - ((count - 1) * spacing) * 0.5;
      const swing = Math.sin(s.cradlePhase);
      ctx.save();
      // Top golden suspension bar
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startX - 8, baseY - 14);
      ctx.lineTo(startX + (count - 1) * spacing + 8, baseY - 14);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        let sx = startX + i * spacing;
        let sy = baseY;
        if (i === 0 && swing < 0) {
          sx += swing * 12;
          sy -= Math.abs(swing) * 6;
        } else if (i === count - 1 && swing > 0) {
          sx += swing * 12;
          sy -= Math.abs(swing) * 6;
        }
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(startX + i * spacing, baseY - 14);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        const g = ctx.createRadialGradient(sx - 2, sy - 2, 1, sx, sy, 6.5);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, '#94a3b8');
        g.addColorStop(1, '#0f172a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, 6.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Gravity Apples in flight
    for (const a of s.apples) {
      ctx.save();
      ctx.translate(a.x, a.y - 12);
      // Red-black speed trail
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-a.vx * 0.045, -a.vy * 0.045);
      ctx.stroke();

      ctx.rotate(a.spin);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // Highlight + stem
      ctx.fillStyle = '#fecaca';
      ctx.beginPath();
      ctx.arc(-2.5, -2.5, 2.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(2, -12);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Newton's Cradle Momentum Slam Giant Steel Ball
    for (const c of s.cradleSlams) {
      if (c.delay > 0) continue;
      ctx.save();
      ctx.translate(c.x, c.y - 16);
      // Momentum chain shock trail
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = c.width * 0.42;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-Math.cos(c.ang) * 58, -Math.sin(c.ang) * 58);
      ctx.stroke();

      const r = 16;
      const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.4, '#cbd5e1');
      g.addColorStop(0.85, '#334155');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Classical Optics (Golden Sun + Triangle Prism + 7-Spectrum Sweeping Beams!)
    for (const o of s.optics) {
      ctx.save();
      const sunY = o.cy - 48;
      // Golden Sun halo behind Newton (video 2:18!)
      const sunR = 38 + Math.sin(o.age * 14) * 4;
      const sg = ctx.createRadialGradient(o.cx, sunY, 4, o.cx, sunY, sunR * 1.4);
      sg.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      sg.addColorStop(0.5, 'rgba(250, 204, 21, 0.65)');
      sg.addColorStop(1, 'rgba(217, 70, 239, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(o.cx, sunY, sunR * 1.4, 0, TAU);
      ctx.fill();

      // Crystal Glass Prism floating in front
      const px = o.cx + Math.cos(o.baseAim) * 28;
      const py = o.cy - 18 + Math.sin(o.baseAim) * 18;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(px, py - 18);
      ctx.lineTo(px + 16, py + 12);
      ctx.lineTo(px - 16, py + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 7-Spectrum Sweeping Laser Beams
      if (o.age >= o.chargeT && o.age <= o.chargeT + o.sweepT + 0.15) {
        const prog = clamp((o.age - o.chargeT) / o.sweepT, 0, 1);
        const sweepOff = (prog - 0.5) * 1.35;
        const fan = 1.45;
        ctx.globalCompositeOperation = 'lighter';
        for (let b = 0; b < o.beams; b++) {
          const frac = o.beams > 1 ? b / (o.beams - 1) - 0.5 : 0;
          const ang = o.baseAim + sweepOff + frac * fan;
          const ex = o.cx + Math.cos(ang) * o.length;
          const ey = o.cy - 12 + Math.sin(ang) * o.length;
          const col = SPECTRUM[b % SPECTRUM.length];
          ctx.strokeStyle = col;
          ctx.lineWidth = 13;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 5. Gravity Marks on enemies
    for (const [e, mk] of s.marks) {
      if (!targetable(e)) continue;
      ctx.save();
      ctx.translate(e.x, e.y - (e.r || 14) - 12);
      ctx.fillStyle = mk.stacks >= 2 ? '#ef4444' : '#f97316';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      for (let k = 0; k < mk.stacks; k++) {
        const ox = (k - (mk.stacks - 1) * 0.5) * 9;
        ctx.beginPath();
        ctx.arc(ox, 0, 3.6, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Comic Slashes & Anime Callouts
    for (const sl of s.slashes) {
      const t = sl.age / sl.ttl;
      ctx.save();
      ctx.translate(sl.x, sl.y - 10);
      ctx.rotate(sl.ang);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.moveTo(-sl.len * 0.5, 0);
      ctx.lineTo(sl.len * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    }

    for (const co of s.callouts) {
      const t = co.age / co.ttl;
      ctx.save();
      ctx.globalAlpha = clamp(1 - Math.max(0, t - 0.55) / 0.45, 0, 1);
      ctx.font = co.big ? '900 17px system-ui, sans-serif' : '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 4;
      const cx = clamp(co.x, owner.x - 135, owner.x + 135);
      const cy = co.y - t * 22;
      ctx.strokeText(co.text, cx, cy);
      ctx.fillStyle = co.color;
      ctx.fillText(co.text, cx, cy);
      ctx.restore();
    }

    // 7. Brief JoJo/Manga B&W Impact Frame accent (non-blinding ring + speed lines around Newton)
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 5, 0, 0.55);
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

  // Register Quantity +1 consumers
  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('newton-apple', (player, move) => ({ 重力蘋果數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-cradle', (player, move) => ({ 牛頓擺衝擊波: profile(player, move).waves }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-gravity', (player, move) => ({ 引力核心數: profile(player, move).wells }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-optics', (player, move) => ({ 光譜雷射束: profile(player, move).beams }));
    G.JujutsuGrowth.registerQuantityConsumer('newton-calculus', (player, move) => ({ 軌道轟炸數: profile(player, move).strikes }));
  }

  // Lv.3 Calculus lethal-save "Absolute Inertia Rebound"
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
          s.bursts.push({ x: this.x, y: this.y, r: 220, age: 0, ttl: 0.45, color: '#fbbf24', ring: '#0f172a', kind: 'rebound' });
          s.callouts.push({ x: this.x, y: this.y - 54, text: '慣性反作用・保命反彈!', color: '#fde047', age: 0, ttl: 1.2, big: true });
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
      const mode = move?.digiMode;
      const cdMap = {
        'newton-apple': 'apple',
        'newton-cradle': 'cradle',
        'newton-gravity': 'gravity',
        'newton-optics': 'optics',
        'newton-calculus': 'orbital',
      };
      const cdKey = cdMap[mode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '萬有引力', fraction: 0 };
    },
  };
})();
