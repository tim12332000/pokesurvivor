/* Albert Einstein (dex 30026) v2 — Authentic Relativity & Quantum Physics Combat System.
 *
 * Every skill faithfully translates the real physical origin & anime crossover spectacle (passive:true auto-cast):
 *   Lv.1 naruto-einstein            (einstein-photon)     : Photoelectric Effect (E = hf - φ) — high-frequency UV photons strike enemies (NinjaToolBounce eligible!) and physically EJECT real free photoelectrons flying out of struck enemies to pierce nearby foes!
 *   Lv.2 naruto-einstein-relativity (einstein-relativity) : Special Relativity (γ = 1/√(1-v²/c²)) — Time Dilation freezes nearby enemy projectiles & slows enemies in mid-air while Lorentz Length-Contraction afterimages slash through them!
 *   Lv.4 naruto-einstein-general    (einstein-general)    : General Relativity (Gμν = 8πTμν) — true sunken 3D spacetime fabric funnel; enemies slide along curved geodesics AND hostile projectiles entering the well bend via Gravitational Lensing to curve back & hit enemies!
 *   Lv.6 naruto-einstein-blackhole  (einstein-blackhole)  : Mass-Energy Equivalence (E = Σm·c²) Singularity Black Hole — pitch-black event horizon + Einstein Ring absorbs enemy mass Σm (live readout!) and converts total captured mass into a pure-white void E=mc² annihilation blast!
 *   Lv.8 naruto-einstein-unified    (einstein-unified)    : Einstein-Rosen Bridge (Wormhole A ↔ B) — opens paired spacetime portals that teleport enemies from Portal A to slam down out of Portal B onto other enemies while warping distant XP gems straight to Einstein! Lv.3 Time Rewind save.
 */
(() => {
  'use strict';
  if (!window.G || !G.Combat || G.NarutoEinstein) return;

  const DEX = 30026;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'einstein-photon',
    'einstein-relativity',
    'einstein-general',
    'einstein-blackhole',
    'einstein-unified',
  ]);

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

  function removeUnifiedBuffs(s) {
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
      if (s) removeUnifiedBuffs(s);
      states.delete(owner);
      return;
    }
    for (const s of states.values()) removeUnifiedBuffs(s);
    states.clear();
  }

  function stateFor(owner) {
    if (!valid(owner)) return null;
    let s = states.get(owner);
    if (s && (s.world !== G.World || s.epoch !== epoch())) {
      removeUnifiedBuffs(s);
      states.delete(owner);
      s = null;
    }
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, moving: false,
        cooldowns: { photon: 0.30, relativity: 1.6, general: 3.4, blackhole: 7.2, wormhole: 5.5 },
        pose: null,
        photons: [],        // High-frequency UV photon pulses (NinjaToolBounce eligible!)
        photoelectrons: [], // Real ejected free electrons flying OUT of struck enemies!
        afterimages: [],    // Special Relativity Lorentz-contraction dashes
        dilationUntil: 0,   // Time Dilation field freezing nearby enemy bullets!
        grids: [],          // General Relativity sunken 3D spacetime funnels (bends enemy bullets!)
        blackholes: [],     // E=Σm·c² Singularity Black Holes tracking live absorbed mass!
        wormholes: [],      // Einstein-Rosen Bridge paired Portal A <-> Portal B!
        bursts: [],
        callouts: [],
        impactFrame: 0,
        unified: { active: false, lastLvl: 0, cdFactor: 1, dmgMul: 1, saveUsed: false },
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
    const s = states.get(owner);
    const uf = s?.unified?.cdFactor || 1;
    return clamp((owner?.cdMul || 1) * uf, 0.35, 1.5);
  }

  function atkScale(owner, move) {
    const atk = (owner?.atk || 1.32) * (owner?.dmgMul || 1);
    const s = states.get(owner);
    const uniMul = s?.unified?.dmgMul || 1;
    const cloneMul = isSelfClone(owner) ? 0.55 : 1;
    const moveMul = move?.dmgMul || 1;
    return atk * uniMul * cloneMul * moveMul;
  }

  function profile(owner, move) {
    const mode = typeof move === 'string' ? move : move?.digiMode;
    const lv = rank(move);
    const qb = qtyBonus(owner, move);
    const gm = giantMul(owner);
    const cm = cdMul(owner);

    if (mode === 'einstein-photon') {
      return {
        cd: Math.max(1.02, (1.82 - (lv - 1) * 0.14) * cm),
        count: Math.min(6, 1 + Math.floor(lv / 2) + qb),
        electrons: Math.min(5, 2 + Math.floor(lv / 2)), // Real ejected photoelectrons per hit!
        dmg: Math.round((20 + (lv - 1) * 7) * atkScale(owner, move)),
        electronDmg: Math.round((15 + (lv - 1) * 5) * atkScale(owner, move)),
        speed: 540 + lv * 26,
        range: 325 + lv * 20,
      };
    }
    if (mode === 'einstein-relativity') {
      return {
        cd: Math.max(3.2, (5.5 - (lv - 1) * 0.40) * cm),
        clones: Math.min(8, 1 + lv + Math.floor(qb / 2)),
        dmg: Math.round((68 + (lv - 1) * 22) * atkScale(owner, move)),
        range: Math.round((215 + lv * 18) * gm),
        dilationSec: 1.35 + (lv - 1) * 0.18,
      };
    }
    if (mode === 'einstein-general') {
      return {
        cd: Math.max(6.8, (11.6 - (lv - 1) * 0.78) * cm),
        grids: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((176 + (lv - 1) * 18) * gm),
        duration: 2.7 + (lv - 1) * 0.20,
        slowFactor: 0.48 - (lv - 1) * 0.04,
        tickDmg: Math.round((46 + (lv - 1) * 15) * atkScale(owner, move)),
      };
    }
    if (mode === 'einstein-blackhole') {
      return {
        cd: Math.max(15.5, (24.2 - (lv - 1) * 1.4) * cm),
        holes: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((290 + (lv - 1) * 30) * gm),
        pullDur: 1.55,
        tickDmg: Math.round((50 + (lv - 1) * 16) * atkScale(owner, move)),
        blastRadius: Math.round((400 + (lv - 1) * 38) * gm),
        blastBase: Math.round((950 + (lv - 1) * 300) * atkScale(owner, move)), // Scales UP with absorbed mass Σm!
      };
    }
    if (mode === 'einstein-unified') {
      return {
        cd: Math.max(8.5, (14.0 - (lv - 1) * 0.90) * cm),
        portals: Math.min(3, 1 + Math.floor(qb / 3)),
        radius: Math.round((110 + (lv - 1) * 12) * gm),
        dmg: Math.round((155 + (lv - 1) * 48) * atkScale(owner, move)),
        spdBonus: 0.12 + (lv - 1) * 0.03,
        critBonus: 0.12 + (lv - 1) * 0.035,
        cdFactor: 0.92 - (lv - 1) * 0.025,
        dmgMul: 1.10 + (lv - 1) * 0.05,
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
        if (i !== j && dist(e.x, e.y, list[j].x, list[j].y) <= 120) score += 1;
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function dealDamage(s, enemy, rawDmg, move, opts = {}) {
    if (!stateLegal(s) || !targetable(enemy) || rawDmg <= 0) return 0;
    const owner = s.owner;
    let dmg = isBossEnemy(enemy) ? rawDmg * (opts.bossMul ?? 0.26) : rawDmg;
    const critChance = clamp((owner.critChance || 0.08) + (opts.critBonus || 0), 0, 0.88);
    const crit = Math.random() < critChance;
    if (crit) dmg *= 1.65;
    dmg = Math.max(1, Math.round(dmg));

    const prevHp = Math.max(0, enemy.hp) + Math.max(0, enemy.shield || 0);
    const moveId = move?.id || 'naruto-einstein';
    const color = opts.color || (move?.digiMode === 'einstein-blackhole' ? '#e879f9' : move?.digiMode === 'einstein-general' ? '#c084fc' : '#fef08a');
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
        const pull = Math.min(d, 260 * strength * 0.016);
        g.x += ((x - g.x) / d) * pull;
        g.y += ((y - g.y) / d) * pull;
      }
    }
  }

  // --- Skill 1: Photoelectric Effect (High-freq UV Photon -> Ejects REAL Free Photoelectrons!) ---
  function castPhoton(s, move) {
    const p = profile(s.owner, move);
    const target = nearestEnemy(s.owner.x, s.owner.y, p.range);
    const baseAngle = target ? Math.atan2(target.y - s.owner.y, target.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'photon', baseAngle, 0.25);

    const spread = p.count > 1 ? Math.min(0.85, (p.count - 1) * 0.15) : 0;
    for (let i = 0; i < p.count; i++) {
      const off = p.count === 1 ? 0 : -spread * 0.5 + (spread * i) / (p.count - 1);
      const ang = baseAngle + off;
      const tb = G.NinjaToolBounce?.create ? G.NinjaToolBounce.create(s.owner, move.id) : null;
      s.photons.push({
        id: ++serial,
        owner: s.owner,
        move,
        x: s.owner.x + Math.cos(ang) * 16,
        y: s.owner.y + Math.sin(ang) * 16,
        px: s.owner.x, py: s.owner.y,
        vx: Math.cos(ang) * p.speed,
        vy: Math.sin(ang) * p.speed,
        t: 0, life: p.range / p.speed + 0.16,
        dmg: p.dmg,
        electrons: p.electrons,
        electronDmg: p.electronDmg,
        hit: new Set(),
        toolBounce: tb,
      });
    }
    G.Audio?.play?.('hit', 0.20, 1.55);
    s.cooldowns.photon = p.cd;
  }

  // --- Skill 2: Special Relativity (Time Dilation freezes enemy bullets + Lorentz Length-Contraction Rush!) ---
  function castRelativity(s, move) {
    const p = profile(s.owner, move);
    const targets = enemiesIn(s.owner.x, s.owner.y, p.range);
    if (!targets.length) { s.cooldowns.relativity = 0.35; return; }
    s.dilationUntil = Math.max(s.dilationUntil, s.clock + p.dilationSec);
    setPose(s, 'relativity', Math.atan2(targets[0].y - s.owner.y, targets[0].x - s.owner.x), 0.42);
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 46, text: '狹義相對論・鐘慢尺縮', color: '#e0f2fe', age: 0, ttl: 0.85 });

    for (let i = 0; i < p.clones; i++) {
      const tgt = targets[i % targets.length];
      s.afterimages.push({
        move,
        sx: s.owner.x, sy: s.owner.y,
        tx: tgt.x, ty: tgt.y,
        dmg: p.dmg,
        age: 0, delay: i * 0.065,
        hitDone: false, ttl: 0.38 + i * 0.065,
      });
    }
    G.Audio?.play?.('crit', 0.25, 1.35);
    s.cooldowns.relativity = p.cd;
  }

  // --- Skill 3: General Relativity (Sunken 3D Spacetime Fabric + Gravitational Lensing bends enemy bullets!) ---
  function castGeneral(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 330);
    if (!cluster) { s.cooldowns.general = 0.5; return; }
    setPose(s, 'general', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);
    s.callouts.push({ x: cluster.x, y: cluster.y - 54, text: '廣義相對論・重力透鏡', color: '#c084fc', age: 0, ttl: 1.05, big: true });

    for (let i = 0; i < p.grids; i++) {
      const offA = i === 0 ? 0 : (i * TAU) / p.grids;
      const gx = i === 0 ? cluster.x : clamp(cluster.x + Math.cos(offA) * 98, 40, (G.World?.w || 2000) - 40);
      const gy = i === 0 ? cluster.y : clamp(cluster.y + Math.sin(offA) * 98, 40, (G.World?.h || 2000) - 40);
      s.grids.push({
        move, x: gx, y: gy,
        r: p.radius,
        age: 0, ttl: p.duration,
        slowFactor: p.slowFactor,
        tickT: 0.25,
        tickDmg: p.tickDmg,
      });
    }
    G.Audio?.play?.('boss', 0.24, 0.92);
    s.cooldowns.general = p.cd;
  }

  // --- Skill 4: E = Σm·c² Singularity Black Hole (Absorbs live mass Σm -> Pure-White Void Mass-Energy Annihilation!) ---
  function castBlackHole(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const cx = cluster ? cluster.x : s.owner.x + Math.cos(s.owner.facingAngle || 0) * 110;
    const cy = cluster ? cluster.y : s.owner.y + Math.sin(s.owner.facingAngle || 0) * 110;
    setPose(s, 'blackhole', Math.atan2(cy - s.owner.y, cx - s.owner.x), 1.30);
    s.callouts.push({ x: cx, y: cy - 64, text: 'E = Σm·c² 奇點湮滅', color: '#fde047', age: 0, ttl: 1.45, big: true });

    for (let i = 0; i < p.holes; i++) {
      const hx = i === 0 ? cx : clamp(s.owner.x + (s.owner.x - cx) * 0.6, 50, (G.World?.w || 2000) - 50);
      const hy = i === 0 ? cy : clamp(s.owner.y + (s.owner.y - cy) * 0.6, 50, (G.World?.h || 2000) - 50);
      s.blackholes.push({
        move, x: hx, y: hy,
        r: p.radius,
        blastRadius: p.blastRadius,
        pullDur: p.pullDur,
        age: 0, ttl: p.pullDur + 0.58,
        tickT: 0.24,
        tickDmg: p.tickDmg,
        blastBase: p.blastBase,
        absorbedMass: 0, // Live absorbed mass Σm!
        blasted: false,
      });
    }
    G.Audio?.play?.('level', 0.36, 0.72);
    s.cooldowns.blackhole = p.cd;
  }

  // --- Skill 5: Einstein-Rosen Bridge (Paired Wormhole A <-> B: teleports enemies to slam each other + warps XP!) ---
  function castWormhole(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 390);
    if (!list.length) { s.cooldowns.wormhole = 0.7; return; }
    // Portal A on one enemy cluster, Portal B on another (or boss)!
    const src = list[0];
    const dst = list.find(e => dist(src.x, src.y, e.x, e.y) > 100) || list[list.length - 1];
    s.wormholes.push({
      move,
      ax: src.x, ay: src.y,
      bx: dst.x, by: dst.y,
      r: p.radius,
      dmg: p.dmg,
      age: 0, warpAt: 0.42, warped: false, ttl: 1.05,
    });
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 48, text: '愛因斯坦-羅森橋・蟲洞折躍', color: '#a5b4fc', age: 0, ttl: 0.95 });
    s.cooldowns.wormhole = p.cd;
  }

  function syncUnifiedBuff(s) {
    const m = moveByMode(s.owner, 'einstein-unified');
    if (!m) {
      s.unified.active = false;
      s.unified.cdFactor = 1;
      s.unified.dmgMul = 1;
      removeUnifiedBuffs(s);
      return;
    }
    const lv = rank(m);
    s.unified.active = true;
    const p = profile(s.owner, m);
    s.unified.cdFactor = p.cdFactor;
    s.unified.dmgMul = p.dmgMul;
    if (s.unified.lastLvl !== lv) {
      s.unified.lastLvl = lv;
      removeUnifiedBuffs(s);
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

  // Real Physics Projectile Interaction:
  // 1. Special Relativity Time Dilation slows/freezes hostile bullets near Einstein!
  // 2. General Relativity Gravitational Lensing curves hostile bullets inside spacetime wells!
  function preResolvePhysics(owner, dt) {
    const s = stateFor(owner);
    if (!s) return;
    const projs = G.Projectiles?.list || G.Combat?.enemyProjectiles;
    if (!Array.isArray(projs)) return;

    for (let i = projs.length - 1; i >= 0; i--) {
      const pr = projs[i];
      if (!pr || pr.dead || pr.friendly || pr.owner === owner) continue;

      // Special Relativity: Time Dilation freezes bullets near Einstein
      if (s.clock < s.dilationUntil && dist(owner.x, owner.y, pr.x, pr.y) <= 105) {
        if (dist(owner.x, owner.y, pr.x, pr.y) <= 68) {
          pr.dead = true; // Shattered in dilated time!
        } else {
          pr.vx *= 0.82;
          pr.vy *= 0.82;
        }
        continue;
      }

      // General Relativity: Gravitational Lensing curves projectile trajectory around spacetime well!
      for (const g of s.grids) {
        const d = dist(g.x, g.y, pr.x, pr.y);
        if (d > 14 && d <= g.r) {
          const spd = Math.hypot(pr.vx || 0, pr.vy || 0) || 1;
          const toCenter = Math.atan2(g.y - pr.y, g.x - pr.x);
          // Bend velocity vector tangentially/inward (lensing deflection)
          pr.vx += Math.cos(toCenter) * spd * 3.8 * (dt || 0.016);
          pr.vy += Math.sin(toCenter) * spd * 3.8 * (dt || 0.016);
          const nSpd = Math.hypot(pr.vx, pr.vy) || 1;
          pr.vx = (pr.vx / nSpd) * spd;
          pr.vy = (pr.vy / nSpd) * spd;
        }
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

    syncUnifiedBuff(s);

    const mPho = moveByMode(owner, 'einstein-photon');
    if (mPho) {
      s.cooldowns.photon -= dt;
      if (s.cooldowns.photon <= 0) castPhoton(s, mPho);
    }
    const mRel = moveByMode(owner, 'einstein-relativity');
    if (mRel) {
      s.cooldowns.relativity -= dt;
      if (s.cooldowns.relativity <= 0) castRelativity(s, mRel);
    }
    const mGen = moveByMode(owner, 'einstein-general');
    if (mGen) {
      s.cooldowns.general -= dt;
      if (s.cooldowns.general <= 0) castGeneral(s, mGen);
    }
    const mBH = moveByMode(owner, 'einstein-blackhole');
    if (mBH) {
      s.cooldowns.blackhole -= dt;
      if (s.cooldowns.blackhole <= 0) castBlackHole(s, mBH);
    }
    const mUni = moveByMode(owner, 'einstein-unified');
    if (mUni) {
      s.cooldowns.wormhole -= dt;
      if (s.cooldowns.wormhole <= 0) castWormhole(s, mUni);
    }

    // 1. Update Photoelectric UV Photons -> Eject REAL Free Photoelectrons on impact!
    for (let i = s.photons.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const b = s.photons[i];
      b.t += dt;
      if (b.toolBounce?.chaining) G.NinjaToolBounce?.aimProjectile?.(b);
      const nx = b.x + b.vx * dt;
      const ny = b.y + b.vy * dt;
      if (!clearPath(b.x, b.y, nx, ny, 5) || b.t >= b.life) {
        s.photons.splice(i, 1);
        continue;
      }
      b.px = b.x; b.py = b.y; b.x = nx; b.y = ny;

      let victim = null;
      for (const e of enemiesIn(b.x, b.y, 16)) {
        if (!b.hit.has(e)) { victim = e; break; }
      }
      if (victim) {
        b.hit.add(victim);
        dealDamage(s, victim, b.dmg, b.move, { color: '#e9d5ff', bossMul: 0.30 });
        // TRUE PHOTOELECTRIC EFFECT: Knock free electrons OUT of the struck enemy towards other foes!
        const nearby = enemiesIn(victim.x, victim.y, 180).filter(e => e !== victim);
        for (let k = 0; k < b.electrons; k++) {
          const tgt = nearby[k % Math.max(1, nearby.length)];
          const ang = tgt ? Math.atan2(tgt.y - victim.y, tgt.x - victim.x) : (Math.random() * TAU);
          s.photoelectrons.push({
            move: b.move,
            x: victim.x, y: victim.y,
            vx: Math.cos(ang) * 420,
            vy: Math.sin(ang) * 420,
            dmg: b.electronDmg,
            life: 0.48, t: 0,
            hit: new Set([victim]),
          });
        }
        if (b.toolBounce && G.NinjaToolBounce?.redirectProjectile?.(b, victim)) {
          b.hit.clear();
          b.hit.add(victim);
          continue;
        }
        s.photons.splice(i, 1);
      }
    }

    // 1b. Update Ejected Free Photoelectrons (real secondary projectiles!)
    for (let i = s.photoelectrons.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const el = s.photoelectrons[i];
      el.t += dt;
      el.x += el.vx * dt;
      el.y += el.vy * dt;
      if (el.t >= el.life || G.World?.isWall?.(el.x, el.y)) {
        s.photoelectrons.splice(i, 1);
        continue;
      }
      for (const e of enemiesIn(el.x, el.y, 14)) {
        if (!stateLegal(s)) break;
        if (el.hit.has(e)) continue;
        el.hit.add(e);
        dealDamage(s, e, el.dmg, el.move, { color: '#38bdf8', bossMul: 0.25 });
      }
    }

    // 2. Update Special Relativity Time-Dilation & Lorentz-Contraction Afterimages
    if (s.clock < s.dilationUntil) {
      for (const e of enemiesIn(owner.x, owner.y, 165)) {
        if (typeof e.applySlow === 'function') e.applySlow(isBossEnemy(e) ? 0.72 : 0.35, 0.25);
        else { e.slowT = Math.max(e.slowT || 0, 0.25); e.slowMul = Math.min(e.slowMul || 1, isBossEnemy(e) ? 0.72 : 0.35); }
      }
    }
    for (let i = s.afterimages.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const af = s.afterimages[i];
      af.age += dt;
      if (!af.hitDone && af.age >= af.delay + 0.08) {
        af.hitDone = true;
        s.bursts.push({ x: af.tx, y: af.ty, r: 58, age: 0, ttl: 0.24, color: '#e2e8f0', ring: '#38bdf8', kind: 'lorentz' });
        for (const e of enemiesIn(af.tx, af.ty, 58)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, af.dmg, af.move, { color: '#e0f2fe', bossMul: 0.30 });
        }
      }
      if (af.age >= af.ttl) s.afterimages.splice(i, 1);
    }

    // 3. Update General Relativity Sunken 3D Spacetime Funnels (Curved Geodesics!)
    for (let i = s.grids.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const g = s.grids[i];
      g.age += dt;
      g.tickT -= dt;

      const inside = enemiesIn(g.x, g.y, g.r);
      for (const e of inside) {
        if (typeof e.applySlow === 'function') e.applySlow(isBossEnemy(e) ? 0.75 : g.slowFactor, 0.35);
        else { e.slowT = Math.max(e.slowT || 0, 0.35); e.slowMul = Math.min(e.slowMul || 1, isBossEnemy(e) ? 0.75 : g.slowFactor); }
        const dx = g.x - e.x, dy = g.y - e.y;
        const d = Math.max(16, Math.hypot(dx, dy));
        // Geodesic spiral inward into the funnel!
        const pull = (isBossEnemy(e) ? 28 : 92) * dt;
        const spiral = (isBossEnemy(e) ? 14 : 48) * dt;
        const nx = e.x + (dx / d) * pull + (-dy / d) * spiral;
        const ny = e.y + (dy / d) * pull + (dx / d) * spiral;
        if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
      }

      if (g.tickT <= 0) {
        g.tickT = 0.44;
        for (const e of inside) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, g.tickDmg, g.move, { color: '#c084fc', bossMul: 0.28 });
        }
      }
      if (g.age >= g.ttl) s.grids.splice(i, 1);
    }

    // 4. Update E = Σm·c² Singularity Black Holes (Live Mass Absorption -> Pure-White Void Annihilation!)
    for (let i = s.blackholes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const bh = s.blackholes[i];
      bh.age += dt;
      bh.tickT -= dt;

      if (bh.age < bh.pullDur) {
        magnetGems(bh.x, bh.y, bh.r * 1.9, 4.0);
        const inside = enemiesIn(bh.x, bh.y, bh.r);
        for (const e of inside) {
          const d = dist(bh.x, bh.y, e.x, e.y);
          if (d > 10) {
            const pull = (isBossEnemy(e) ? 45 : 200) * dt;
            const nx = e.x + ((bh.x - e.x) / d) * pull;
            const ny = e.y + ((bh.y - e.y) / d) * pull;
            if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
          }
        }
        if (bh.tickT <= 0) {
          bh.tickT = 0.28;
          bh.absorbedMass = Math.max(bh.absorbedMass, inside.length);
          for (const e of inside) {
            if (!stateLegal(s)) break;
            dealDamage(s, e, bh.tickDmg, bh.move, { bossMul: 0.24 });
          }
        }
      } else if (!bh.blasted) {
        bh.blasted = true;
        s.impactFrame = Math.max(s.impactFrame, 0.13);
        // E = Σm·c²: total captured mass scales blast energy!
        const massEnergyMul = 1 + Math.min(1.35, bh.absorbedMass * 0.09);
        s.bursts.push({ x: bh.x, y: bh.y, r: bh.blastRadius, age: 0, ttl: 0.56, color: '#ffffff', ring: '#d946ef', kind: 'emc2' });
        magnetGems(bh.x, bh.y, bh.blastRadius * 1.95, 5.2);
        for (const e of enemiesIn(bh.x, bh.y, bh.blastRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, bh.blastBase * massEnergyMul, bh.move, { bossMul: 0.20 });
        }
        G.Audio?.play?.('boom', 0.42, 0.70);
      }

      if (bh.age >= bh.ttl) s.blackholes.splice(i, 1);
    }

    // 5. Update Einstein-Rosen Bridge Wormholes (Portal A -> Portal B Enemy Drop + Gem Warp!)
    for (let i = s.wormholes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const wh = s.wormholes[i];
      wh.age += dt;
      if (!wh.warped && wh.age >= wh.warpAt) {
        wh.warped = true;
        // Warp all distant XP gems straight to Einstein!
        magnetGems(owner.x, owner.y, 560, 8.5);
        // Teleport non-boss enemies from Portal A to slam down at Portal B!
        const atA = enemiesIn(wh.ax, wh.ay, wh.r);
        for (const e of atA) {
          if (!stateLegal(s)) break;
          if (!isBossEnemy(e) && !G.World?.isWall?.(wh.bx, wh.by)) {
            e.x = wh.bx + (Math.random() - 0.5) * 28;
            e.y = wh.by + (Math.random() - 0.5) * 28;
          }
          dealDamage(s, e, wh.dmg * 0.75, wh.move, { color: '#818cf8', bossMul: 0.28 });
        }
        s.bursts.push({ x: wh.bx, y: wh.by, r: wh.r * 1.15, age: 0, ttl: 0.40, color: '#818cf8', ring: '#fef08a', kind: 'wormhole' });
        for (const e of enemiesIn(wh.bx, wh.by, wh.r * 1.15)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, wh.dmg, wh.move, { color: '#a5b4fc', bossMul: 0.28 });
        }
      }
      if (wh.age >= wh.ttl) s.wormholes.splice(i, 1);
    }

    // 6. Decay VFX
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].ttl) s.bursts.splice(i, 1);
    }
    for (let i = s.callouts.length - 1; i >= 0; i--) {
      s.callouts[i].age += dt;
      if (s.callouts[i].age >= s.callouts[i].ttl) s.callouts.splice(i, 1);
    }
  }

  // --- Ground-plane VFX ---
  function drawGround(ctx, s) {
    // 1. General Relativity True Sunken 3D Spacetime Fabric Funnel!
    for (const g of s.grids) {
      const fade = clamp(Math.min(g.age * 4, (g.ttl - g.age) * 3), 0, 1);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.globalAlpha = 0.82 * fade;

      // Draw sunken 3D Cartesian grid lines that physically dip downward toward (0,0)!
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.5;
      const lines = 7;
      for (let idx = -lines; idx <= lines; idx++) {
        const offset = (idx / lines) * g.r;
        // Horizontal warped grid line
        ctx.beginPath();
        for (let step = -12; step <= 12; step++) {
          const lx = (step / 12) * g.r;
          const ly = offset;
          const d = Math.hypot(lx, ly);
          if (d > g.r) continue;
          const dip = Math.exp(-(d * d) / (g.r * g.r * 0.26)) * 34; // True gravity funnel dip!
          const sx = lx;
          const sy = ly * 0.66 + dip;
          if (step === -12) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        // Vertical warped grid line
        ctx.beginPath();
        for (let step = -12; step <= 12; step++) {
          const lx = offset;
          const ly = (step / 12) * g.r;
          const d = Math.hypot(lx, ly);
          if (d > g.r) continue;
          const dip = Math.exp(-(d * d) / (g.r * g.r * 0.26)) * 34;
          const sx = lx;
          const sy = ly * 0.66 + dip;
          if (step === -12) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Einstein-Rosen Bridge Paired Portals A <-> B
    for (const wh of s.wormholes) {
      const fade = clamp(1 - wh.age / wh.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.85 * fade;
      // Glowing bridge tunnel line
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(wh.ax, wh.ay);
      ctx.lineTo(wh.bx, wh.by);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [px, py, col] of [[wh.ax, wh.ay, '#38bdf8'], [wh.bx, wh.by, '#f472b6']]) {
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, 0.68);
        ctx.strokeStyle = col;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, wh.r * 0.45, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. Singularity Black Hole Ground Accretion Vortex
    for (const bh of s.blackholes) {
      if (bh.blasted) continue;
      const p = clamp(bh.age / bh.pullDur, 0, 1);
      ctx.save();
      ctx.translate(bh.x, bh.y);
      ctx.scale(1, 0.68);
      const outer = bh.r * (0.45 + 0.55 * Math.min(1, p * 2.5));
      const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, outer);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0.98)');
      grad.addColorStop(0.28, 'rgba(245, 158, 11, 0.88)');
      grad.addColorStop(0.55, 'rgba(217, 70, 239, 0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, outer, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      for (let k = 0; k < 4; k++) {
        const a = bh.age * 5.2 + (k * TAU) / 4;
        ctx.beginPath();
        ctx.arc(0, 0, outer * (0.35 + k * 0.14), a, a + 1.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Bursts & E=mc² Pure-White Void Supernova
    for (const b of s.bursts) {
      const t = clamp(b.age / b.ttl, 0, 1);
      const curR = b.r * (0.25 + 0.75 * Math.pow(t, 0.52));
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(1, 0.74);
      ctx.globalAlpha = (1 - t) * 0.88;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(0, 0, curR * 0.7, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = b.ring;
      ctx.lineWidth = b.kind === 'emc2' ? 11 * (1 - t) + 2 : 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- Air-plane VFX ---
  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Special Relativity Time-Dilation Clock Ring around Einstein!
    if (s.clock < s.dilationUntil) {
      ctx.save();
      ctx.translate(owner.x, owner.y - 14);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, TAU);
      ctx.stroke();
      // Spinning relativistic clock hands!
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(s.clock * 9) * 34, Math.sin(s.clock * 9) * 34);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(s.clock * 2) * 22, Math.sin(s.clock * 2) * 22);
      ctx.stroke();
      ctx.restore();
    }

    // 2. High-Frequency UV Photons (wavy quantum wave-packet look!)
    for (const b of s.photons) {
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(b.x, b.y - 12);
      ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let x = -14; x <= 10; x += 4) {
        const y = Math.sin(x * 0.7 + s.clock * 24) * 4;
        if (x === -14) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, 0, 4.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 3. Ejected Free Photoelectrons (bright cyan e⁻ particles with electric trail flying out of enemies!)
    for (const el of s.photoelectrons) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(el.x, el.y - 12);
      ctx.lineTo(el.x - el.vx * 0.04, el.y - 12 - el.vy * 0.04);
      ctx.stroke();
      ctx.translate(el.x, el.y - 12);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 5.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 4. Special Relativity Lorentz-Contraction Afterimages (stretched along velocity vector!)
    for (const af of s.afterimages) {
      if (af.age < af.delay) continue;
      const p = clamp((af.age - af.delay) / 0.28, 0, 1);
      const x = af.sx + (af.tx - af.sx) * Math.min(1, p * 2.2);
      const y = af.sy + (af.ty - af.sy) * Math.min(1, p * 2.2);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 6 * (1 - p) + 1;
      ctx.beginPath();
      ctx.moveTo(af.sx, af.sy - 14);
      ctx.lineTo(x, y - 14);
      ctx.stroke();
      if (G.EinsteinArt?.draw) {
        G.EinsteinArt.draw(ctx, owner, {
          x, y, height: 60, state: 'cast',
          pose: { kind: 'relativity', aim: Math.atan2(af.ty - af.sy, af.tx - af.sx) },
          flash: true, alpha: (1 - p) * 0.72,
        });
      }
      ctx.restore();
    }

    // 5. Singularity Black Hole Core + Einstein Ring + Live Absorbed Mass Σm Counter!
    for (const bh of s.blackholes) {
      if (bh.blasted) continue;
      const grow = clamp(bh.age / 0.35, 0.2, 1);
      const coreR = 30 * grow;
      ctx.save();
      ctx.translate(bh.x, bh.y - 24);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.shadowColor = '#d946ef';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 4, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, TAU);
      ctx.fill();
      // Live Σm mass readout!
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`Σm=${bh.absorbedMass}`, 0, 4);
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

    // 7. Pure-White Void Impact Accent
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.5, 0, 0.52);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      for (let k = 0; k < 14; k++) {
        const a = (k * TAU) / 14 - s.clock * 7;
        ctx.beginPath();
        ctx.moveTo(owner.x + Math.cos(a) * 60, owner.y + Math.sin(a) * 60);
        ctx.lineTo(owner.x + Math.cos(a) * 235, owner.y + Math.sin(a) * 235);
        ctx.stroke();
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

  C.clearFields = function (...args) {
    clear();
    return prevClear.apply(this, args);
  };
  C.resolve = function (dt, pl, ...rest) {
    const p = pl || G.Game?.player;
    if (valid(p)) preResolvePhysics(p, dt);
    if (p === G.Game?.player) {
      for (const cl of G.SelfClones?.actors?.() || []) if (valid(cl)) preResolvePhysics(cl, dt);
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

  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('einstein-photon', (player, move) => ({ 紫外光子束: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-relativity', (player, move) => ({ 尺縮殘影數: profile(player, move).clones }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-general', (player, move) => ({ 時空漏斗數: profile(player, move).grids }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-blackhole', (player, move) => ({ 奇點黑洞數: profile(player, move).holes }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-unified', (player, move) => ({ 蟲洞對數: profile(player, move).portals }));
  }

  // Time Dilation 25% DR + Lv.3 Unified Field lethal-save "Closed Timelike Curve (Time Rewind)"
  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        if (s.clock < s.dilationUntil) dmg *= 0.75;
        const mUni = moveByMode(this, 'einstein-unified');
        if (mUni && !s.unified.saveUsed && rank(mUni) >= 3 && this.hp - dmg <= 0) {
          s.unified.saveUsed = true;
          s.invulnUntil = s.clock + 2.4;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.42));
          s.impactFrame = 0.13;
          s.bursts.push({ x: this.x, y: this.y, r: 230, age: 0, ttl: 0.48, color: '#ffffff', ring: '#c084fc', kind: 'rewind' });
          s.callouts.push({ x: this.x, y: this.y - 54, text: '類時曲線・時間倒流!', color: '#e9d5ff', age: 0, ttl: 1.25, big: true });
          for (const e of enemiesIn(this.x, this.y, 230)) {
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            dealDamage(s, e, 165, mUni, { kb: 170, kx: Math.cos(ang), ky: Math.sin(ang) });
          }
          return;
        }
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoEinstein = {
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
        'einstein-photon': 'photon',
        'einstein-relativity': 'relativity',
        'einstein-general': 'general',
        'einstein-blackhole': 'blackhole',
        'einstein-unified': 'wormhole',
      };
      const cdKey = cdMap[move?.digiMode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '相對論', fraction: 0 };
    },
  };
})();
