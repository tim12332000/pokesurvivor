/* Albert Einstein (dex 30026) v5 — Thought-Experiment Living Battlefield & Interstellar Spectacle.
 *
 * Standing shoulder-to-shoulder with Yuta/Rika, Naruto Clones, Deidara & Konan — living persistent companion,
 * cinematic Interstellar Gargantua double-lensed black hole, and THE WORLD Time-Stop bullet reversal:
 *   Lv.1 naruto-einstein            (einstein-photon)     : Photoelectric Quantum Pinball — high-frequency violet-gold wave-blades strike foes & burst out 3-5 blazing cyan free electrons that ricochet & chain-arc between hordes (NinjaToolBounce eligible!).
 *   Lv.2 naruto-einstein-relativity (einstein-relativity) : Twin Paradox Light-Speed Companion — deploys a PERSISTENT luminous silver-white Twin Einstein actor (like Rika!) who dashes at relativistic speed pummeling enemies; whenever the Twin reunites with Einstein, their time-difference erupts in a Relativity Sync Shockwave!
 *   Lv.4 naruto-einstein-general    (einstein-general)    : Special Relativity "THE WORLD" Roman Clock Stop — freezes enemies & suspends hostile bullets in golden stasis; ALL damage dealt by Einstein & his Twin during freeze is stored (+40% amp) and detonates SIMULTANEOUSLY while reversing frozen bullets back at foes!
 *   Lv.6 naruto-einstein-blackhole  (einstein-blackhole)  : Interstellar Gargantua E=mc² Singularity — cinematic double-lensed black hole with upper & lower warped incandescent orange-gold accretion arches devouring the entire arena -> 0.18s pinpoint collapse -> Pure-White Void annihilation!
 *   Lv.8 naruto-einstein-unified    (einstein-unified)    : Einstein-Rosen Cosmic Bridge — paired nebula wormhole portals scoop enemy packs and air-drop them vertically onto other packs while spraying distant XP gems out of a mini-wormhole straight onto Einstein! Lv.3 Time Rewind lethal save.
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
    'einstein-laser',
    'einstein-blackhole',
    'einstein-unified',
  ]);
  const ROMAN = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];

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
        cooldowns: { photon: 0.30, timeStop: 2.8, laser: 3.2, blackhole: 7.2, wormhole: 5.5 },
        pose: null,
        photons: [],
        photoelectrons: [],
        twins: [],         // PERSISTENT Light-Speed Twin Einstein companions (Twin Paradox!)
        twinSlashes: [],   // Cross-slash flashes when Twins teleport-strike foes!
        lasers: [],        // Lv.5 Stimulated Emission Quantum Orbital Lasers (synced with Twins + Wormhole refraction!)
        timeStop: null,    // THE WORLD Roman-Clock Time-Stop field
        storedDamage: new Map(),
        frozenBullets: [], // Hostile bullets reversed on time resume!
        blackholes: [],    // Interstellar Gargantua double-lensed black holes!
        wormholes: [],     // Einstein-Rosen Bridge air-drop portals!
        fallingFoes: [],   // Enemies visibly dropping from sky out of Wormhole B!
        bursts: [],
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
        cd: Math.max(1.05, (1.92 - (lv - 1) * 0.14) * cm),
        count: Math.min(6, 1 + Math.floor(lv / 2) + qb),
        electrons: Math.min(5, 2 + Math.floor(lv / 2)),
        dmg: Math.round((30 + (lv - 1) * 10) * atkScale(owner, move)),
        electronDmg: Math.round((24 + (lv - 1) * 8) * atkScale(owner, move)),
        speed: 550 + lv * 26,
        range: 340 + lv * 20,
      };
    }
    if (mode === 'einstein-relativity') {
      // Lv.2 Twin Paradox Persistent Light-Speed Companions!
      return {
        cd: 0,
        twins: Math.min(4, 1 + Math.floor((lv - 1) / 2) + Math.floor(qb / 3)),
        strikeDmg: Math.round((38 + (lv - 1) * 12) * atkScale(owner, move)),
        syncDmg: Math.round((125 + (lv - 1) * 38) * atkScale(owner, move)),
        syncR: Math.round((105 + lv * 10) * gm),
        speed: 410 + lv * 40,
      };
    }
    if (mode === 'einstein-general') {
      // Lv.4 THE WORLD Roman-Clock Time-Stop & Simultaneous Detonation!
      return {
        cd: Math.max(8.5, (14.0 - (lv - 1) * 0.85) * cm),
        radius: Math.round((205 + (lv - 1) * 18) * gm),
        stopSec: 1.45 + (lv - 1) * 0.16,
        burstDmg: Math.round((245 + (lv - 1) * 75) * atkScale(owner, move)),
      };
    }
    if (mode === 'einstein-laser') {
      // Lv.5 Stimulated Emission — Einstein LASER (Owner + ALL Twin clones fire simultaneously; refracts through Wormholes!)
      return {
        cd: Math.max(3.8, (6.2 - (lv - 1) * 0.44) * cm),
        beams: Math.min(3, 1 + Math.floor(qb / 3)),
        dmg: Math.round((165 + (lv - 1) * 52) * atkScale(owner, move)),
        width: Math.round((22 + lv * 4) * gm),
        len: Math.round((460 + lv * 35) * gm),
      };
    }
    if (mode === 'einstein-blackhole') {
      // Lv.6 Interstellar Gargantua Double-Lensed E=mc² Black Hole!
      return {
        cd: Math.max(15.5, (23.5 - (lv - 1) * 1.4) * cm),
        holes: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((305 + (lv - 1) * 30) * gm),
        pullDur: 1.55,
        pinchDur: 0.18,
        tickDmg: Math.round((46 + (lv - 1) * 14) * atkScale(owner, move)),
        blastRadius: Math.round((440 + (lv - 1) * 40) * gm),
        blastBase: Math.round((1040 + (lv - 1) * 300) * atkScale(owner, move)),
      };
    }
    if (mode === 'einstein-unified') {
      // Lv.8 Einstein-Rosen Cosmic Wormhole Air-Drop!
      return {
        cd: Math.max(8.0, (12.8 - (lv - 1) * 0.85) * cm),
        portals: Math.min(3, 1 + Math.floor(qb / 3)),
        radius: Math.round((125 + (lv - 1) * 12) * gm),
        dmg: Math.round((275 + (lv - 1) * 82) * atkScale(owner, move)),
        spdBonus: 0.14 + (lv - 1) * 0.03,
        critBonus: 0.14 + (lv - 1) * 0.035,
        cdFactor: 0.90 - (lv - 1) * 0.025,
        dmgMul: 1.12 + (lv - 1) * 0.05,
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

  function applyImmediateDamage(s, enemy, rawDmg, move, opts = {}) {
    if (!stateLegal(s) || !targetable(enemy) || rawDmg <= 0) return 0;
    const owner = s.owner;
    let dmg = isBossEnemy(enemy) ? rawDmg * (opts.bossMul ?? 0.26) : rawDmg;
    const critChance = clamp((owner.critChance || 0.08) + (opts.critBonus || 0), 0, 0.88);
    const crit = Math.random() < critChance;
    if (crit) dmg *= 1.65;
    dmg = Math.max(1, Math.round(dmg));

    const prevHp = Math.max(0, enemy.hp) + Math.max(0, enemy.shield || 0);
    const moveId = move?.id || 'naruto-einstein';
    const color = opts.color || (move?.digiMode === 'einstein-blackhole' ? '#e879f9' : move?.digiMode === 'einstein-general' ? '#fde047' : '#38bdf8');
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

  function dealDamage(s, enemy, rawDmg, move, opts = {}) {
    if (!stateLegal(s) || !targetable(enemy) || rawDmg <= 0) return 0;
    if (!opts.bypassTimeStop && s.timeStop && dist(s.timeStop.x, s.timeStop.y, enemy.x, enemy.y) <= s.timeStop.r) {
      const cur = s.storedDamage.get(enemy) || { dmg: 0, move: s.timeStop.move, hits: 0 };
      cur.dmg += rawDmg * 1.40;
      cur.hits += 1;
      s.storedDamage.set(enemy, cur);
      return applyImmediateDamage(s, enemy, rawDmg * 0.25, move, { ...opts, color: '#38bdf8' });
    }
    return applyImmediateDamage(s, enemy, rawDmg, move, opts);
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

  // --- Skill 1: Photoelectric Quantum Pinball ---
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
        id: ++serial, owner: s.owner, move,
        x: s.owner.x + Math.cos(ang) * 16, y: s.owner.y + Math.sin(ang) * 16,
        px: s.owner.x, py: s.owner.y,
        vx: Math.cos(ang) * p.speed, vy: Math.sin(ang) * p.speed,
        t: 0, life: p.range / p.speed + 0.16,
        dmg: p.dmg, electrons: p.electrons, electronDmg: p.electronDmg,
        hit: new Set(), toolBounce: tb,
      });
    }
    G.Audio?.play?.('hit', 0.20, 1.55);
    s.cooldowns.photon = p.cd;
  }

  // --- Skill 3: THE WORLD Roman-Clock Time-Stop ---
  function castTimeStop(s, move) {
    const p = profile(s.owner, move);
    const targets = enemiesIn(s.owner.x, s.owner.y, p.radius);
    if (!targets.length) { s.cooldowns.timeStop = 0.45; return; }
    setPose(s, 'general', Math.atan2(targets[0].y - s.owner.y, targets[0].x - s.owner.x), 0.55);
    s.timeStop = { x: s.owner.x, y: s.owner.y, r: p.radius, age: 0, ttl: p.stopSec, move, burstDmg: p.burstDmg };
    s.impactFrame = 0.10;
    G.Audio?.play?.('crit', 0.32, 0.80);
    s.cooldowns.timeStop = p.cd;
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

  function pointToSegDist(px, py, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1) return dist(px, py, x0, y0);
    const t = clamp(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1);
    return dist(px, py, x0 + t * dx, y0 + t * dy);
  }

  // --- Skill 3.5 (Lv.5): Stimulated Emission — Einstein LASER (Owner + All Twins Sync Fire + Wormhole 3-Way Split!) ---
  function fireLaserBeam(s, move, sx, sy, ang, len, width, dmg, canRefract) {
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len;
    s.lasers.push({ sx, sy, ex, ey, width, age: 0, ttl: 0.34, refracted: !canRefract });
    for (const e of lineHitEnemies(sx, sy, ex, ey, width * 0.68)) {
      if (!stateLegal(s)) break;
      dealDamage(s, e, dmg, move, { color: canRefract ? '#38bdf8' : '#e879f9', bossMul: 0.28 });
    }
    // CROSS-SKILL SYNERGY: If laser crosses any active Wormhole portal, split into 3 refracted lasers from the paired exit!
    if (canRefract && s.wormholes.length) {
      for (const wh of s.wormholes) {
        const hitA = pointToSegDist(wh.ax, wh.ay, sx, sy, ex, ey) <= wh.r * 0.65;
        const hitB = pointToSegDist(wh.bx, wh.by, sx, sy, ex, ey) <= wh.r * 0.65;
        if (hitA || hitB) {
          const ox = hitA ? wh.bx : wh.ax, oy = hitA ? wh.by : wh.ay;
          s.bursts.push({ x: ox, y: oy, r: 68, age: 0, ttl: 0.26, color: '#e879f9', ring: '#38bdf8', kind: 'refract' });
          for (const off of [-0.38, 0, 0.38]) {
            fireLaserBeam(s, move, ox, oy, ang + off, len * 0.78, width * 0.75, dmg * 0.65, false);
          }
          break;
        }
      }
    }
  }

  function castLaser(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 420);
    if (!cluster) { s.cooldowns.laser = 0.40; return; }
    const baseAng = Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x);
    setPose(s, 'photon', baseAng, 0.38);
    // Owner fires main beams
    for (let k = 0; k < p.beams; k++) {
      const off = p.beams === 1 ? 0 : (k - (p.beams - 1) * 0.5) * 0.22;
      fireLaserBeam(s, move, s.owner.x, s.owner.y, baseAng + off, p.len, p.width, p.dmg, true);
    }
    // SYNERGY: Every active Twin Paradox Clone ALSO fires a synchronized quantum laser at the target!
    for (const tw of s.twins) {
      const twAng = Math.atan2(cluster.y - tw.y, cluster.x - tw.x);
      fireLaserBeam(s, move, tw.x, tw.y, twAng, p.len * 0.85, p.width * 0.78, p.dmg * 0.62, true);
    }
    G.Audio?.play?.('crit', 0.34, 1.65);
    s.cooldowns.laser = p.cd;
  }

  // --- Skill 4: Interstellar Gargantua E=mc² Singularity ---
  function castBlackHole(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const cx = cluster ? cluster.x : s.owner.x + Math.cos(s.owner.facingAngle || 0) * 110;
    const cy = cluster ? cluster.y : s.owner.y + Math.sin(s.owner.facingAngle || 0) * 110;
    setPose(s, 'blackhole', Math.atan2(cy - s.owner.y, cx - s.owner.x), 1.35);

    for (let i = 0; i < p.holes; i++) {
      const hx = i === 0 ? cx : clamp(s.owner.x + (s.owner.x - cx) * 0.6, 50, (G.World?.w || 2000) - 50);
      const hy = i === 0 ? cy : clamp(s.owner.y + (s.owner.y - cy) * 0.6, 50, (G.World?.h || 2000) - 50);
      s.blackholes.push({
        move, x: hx, y: hy, r: p.radius,
        blastRadius: p.blastRadius, pullDur: p.pullDur, pinchDur: p.pinchDur,
        age: 0, ttl: p.pullDur + p.pinchDur + 0.62,
        tickT: 0.24, tickDmg: p.tickDmg, blastBase: p.blastBase,
        absorbedMass: 0, blasted: false,
      });
    }
    G.Audio?.play?.('level', 0.38, 0.72);
    s.cooldowns.blackhole = p.cd;
  }

  // --- Skill 5: Einstein-Rosen Cosmic Bridge ---
  function castWormhole(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 390);
    if (!list.length) { s.cooldowns.wormhole = 0.7; return; }
    const src = list[0];
    const dst = list.find(e => dist(src.x, src.y, e.x, e.y) > 105) || list[list.length - 1];
    s.wormholes.push({
      move, ax: src.x, ay: src.y, bx: dst.x, by: dst.y,
      r: p.radius, dmg: p.dmg, age: 0, warpAt: 0.42, warped: false, ttl: 1.15,
    });
    s.cooldowns.wormhole = p.cd;
  }

  function syncUnifiedBuff(s) {
    const m = moveByMode(s.owner, 'einstein-unified');
    if (!m) {
      s.unified.active = false; s.unified.cdFactor = 1; s.unified.dmgMul = 1;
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
      if (Number.isFinite(s.owner.spdMul)) { s.owner.spdMul += p.spdBonus; s.spdApplied = p.spdBonus; }
      if (Number.isFinite(s.owner.critChance)) { s.owner.critChance += p.critBonus; s.critApplied = p.critBonus; }
    }
  }

  // Freeze hostile projectiles in THE WORLD Time-Stop (and reverse them on resume!)
  function preResolveTimeStop(owner) {
    const s = stateFor(owner);
    if (!s || !s.timeStop) return;
    const projs = G.Projectiles?.list || G.Combat?.enemyProjectiles;
    if (!Array.isArray(projs)) return;
    for (const pr of projs) {
      if (!pr || pr.dead || pr.friendly || pr.owner === owner) continue;
      if (dist(s.timeStop.x, s.timeStop.y, pr.x, pr.y) <= s.timeStop.r) {
        if (dist(owner.x, owner.y, pr.x, pr.y) <= 44) {
          pr.dead = true;
        } else {
          pr.vx *= 0.75;
          pr.vy *= 0.75;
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
    if (mPho) { s.cooldowns.photon -= dt; if (s.cooldowns.photon <= 0) castPhoton(s, mPho); }
    const mGen = moveByMode(owner, 'einstein-general');
    if (mGen) { s.cooldowns.timeStop -= dt; if (s.cooldowns.timeStop <= 0) castTimeStop(s, mGen); }
    const mLas = moveByMode(owner, 'einstein-laser');
    if (mLas) { s.cooldowns.laser -= dt; if (s.cooldowns.laser <= 0) castLaser(s, mLas); }
    const mBH = moveByMode(owner, 'einstein-blackhole');
    if (mBH) { s.cooldowns.blackhole -= dt; if (s.cooldowns.blackhole <= 0) castBlackHole(s, mBH); }
    const mUni = moveByMode(owner, 'einstein-unified');
    if (mUni) { s.cooldowns.wormhole -= dt; if (s.cooldowns.wormhole <= 0) castWormhole(s, mUni); }

    // 0. PERSISTENT Twin Paradox Light-Speed Companions!
    const mTwin = moveByMode(owner, 'einstein-relativity');
    if (mTwin) {
      const pt = profile(owner, mTwin);
      while (s.twins.length < pt.twins) {
        const ang = (s.twins.length * TAU) / Math.max(1, pt.twins);
        s.twins.push({
          x: owner.x + Math.cos(ang) * 42, y: owner.y + Math.sin(ang) * 42,
          state: 'hunt', // 'hunt' (light-speed pummel) -> 'return' (reunite for Relativity Sync Shockwave!)
          strikesDone: 0, strikeCd: 0.15, aim: ang, trail: [],
        });
      }
      if (s.twins.length > pt.twins) s.twins.length = pt.twins;

      for (const tw of s.twins) {
        if (!stateLegal(s)) return;
        tw.strikeCd -= dt;
        tw.trail.push({ x: tw.x, y: tw.y });
        if (tw.trail.length > 8) tw.trail.shift();

        if (tw.state === 'hunt') {
          const tgt = nearestEnemy(tw.x, tw.y, 320);
          if (tgt && dist(owner.x, owner.y, tgt.x, tgt.y) < 360) {
            const ang = Math.atan2(tgt.y - tw.y, tgt.x - tw.x);
            tw.aim = ang;
            const d = dist(tw.x, tw.y, tgt.x, tgt.y);
            if (d > 28 && tw.strikeCd <= 0 && d < 150) {
              // Relativistic blink-slash directly behind the target!
              tw.x = tgt.x + Math.cos(ang) * 16;
              tw.y = tgt.y + Math.sin(ang) * 16;
              tw.strikeCd = 0.24;
              tw.strikesDone++;
              s.twinSlashes.push({ x: tgt.x, y: tgt.y, ang, age: 0, ttl: 0.22 });
              s.bursts.push({ x: tgt.x, y: tgt.y, r: 44, age: 0, ttl: 0.18, color: '#e0f2fe', ring: '#38bdf8', kind: 'twin' });
              dealDamage(s, tgt, pt.strikeDmg, mTwin, { color: '#e0f2fe', bossMul: 0.28 });
              if (tw.strikesDone >= 4) tw.state = 'return';
            } else if (d > 24) {
              tw.x += Math.cos(ang) * pt.speed * dt;
              tw.y += Math.sin(ang) * pt.speed * dt;
            } else if (tw.strikeCd <= 0) {
              tw.strikeCd = 0.24;
              tw.strikesDone++;
              s.twinSlashes.push({ x: tgt.x, y: tgt.y, ang, age: 0, ttl: 0.22 });
              s.bursts.push({ x: tgt.x, y: tgt.y, r: 44, age: 0, ttl: 0.18, color: '#e0f2fe', ring: '#38bdf8', kind: 'twin' });
              dealDamage(s, tgt, pt.strikeDmg, mTwin, { color: '#e0f2fe', bossMul: 0.28 });
              if (tw.strikesDone >= 4) tw.state = 'return';
            }
          } else {
            tw.state = 'return';
          }
        } else {
          // Return to Einstein -> REUNITE & TRIGGER RELATIVITY SYNC SHOCKWAVE!
          const ang = Math.atan2(owner.y - tw.y, owner.x - tw.x);
          tw.aim = ang;
          const d = dist(tw.x, tw.y, owner.x, owner.y);
          if (d > 32) {
            tw.x += Math.cos(ang) * pt.speed * 1.25 * dt;
            tw.y += Math.sin(ang) * pt.speed * 1.25 * dt;
          } else {
            if (tw.strikesDone > 0) {
              tw.strikesDone = 0;
              s.bursts.push({ x: owner.x, y: owner.y, r: pt.syncR, age: 0, ttl: 0.34, color: '#38bdf8', ring: '#fde047', kind: 'sync' });
              magnetGems(owner.x, owner.y, pt.syncR * 1.5, 2.5);
              for (const e of enemiesIn(owner.x, owner.y, pt.syncR)) {
                if (!stateLegal(s)) break;
                dealDamage(s, e, pt.syncDmg, mTwin, { color: '#fde047', bossMul: 0.28 });
              }
              G.Audio?.play?.('crit', 0.26, 1.35);
            }
            tw.state = 'hunt';
          }
        }
      }
    }

    // 1. Update THE WORLD Roman-Clock Time-Stop & Simultaneous Delayed Detonation!
    if (s.timeStop) {
      const ts = s.timeStop;
      ts.age += dt;
      ts.x = owner.x;
      ts.y = owner.y;
      for (const e of enemiesIn(ts.x, ts.y, ts.r)) {
        const freezeFactor = isBossEnemy(e) ? 0.55 : 0.06;
        if (typeof e.applySlow === 'function') e.applySlow(freezeFactor, 0.25);
        else { e.slowT = Math.max(e.slowT || 0, 0.25); e.slowMul = Math.min(e.slowMul || 1, freezeFactor); }
      }
      if (ts.age >= ts.ttl) {
        s.timeStop = null;
        s.impactFrame = Math.max(s.impactFrame, 0.12);
        // Detonate ALL stored damage + Roman clock shockwave simultaneously!
        for (const e of enemiesIn(ts.x, ts.y, ts.r)) {
          if (!stateLegal(s)) break;
          const rec = s.storedDamage.get(e);
          const totalDmg = (rec ? rec.dmg : 0) + ts.burstDmg;
          s.bursts.push({ x: e.x, y: e.y, r: 58, age: 0, ttl: 0.28, color: '#38bdf8', ring: '#fde047', kind: 'timeresume' });
          const ang = Math.atan2(e.y - owner.y, e.x - owner.x);
          applyImmediateDamage(s, e, totalDmg, ts.move, {
            kb: isBossEnemy(e) ? 20 : 125, kx: Math.cos(ang), ky: Math.sin(ang),
            color: '#fde047', bossMul: 0.28,
          });
        }
        s.storedDamage.clear();
        G.Audio?.play?.('boom', 0.36, 1.12);
      }
    }

    // 2. Update Photoelectric UV Photons -> Blazing Cyan Free Electrons
    for (let i = s.photons.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const b = s.photons[i];
      b.t += dt;
      if (b.toolBounce?.chaining) G.NinjaToolBounce?.aimProjectile?.(b);
      const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      if (!clearPath(b.x, b.y, nx, ny, 5) || b.t >= b.life) { s.photons.splice(i, 1); continue; }
      b.px = b.x; b.py = b.y; b.x = nx; b.y = ny;

      let victim = null;
      for (const e of enemiesIn(b.x, b.y, 16)) { if (!b.hit.has(e)) { victim = e; break; } }
      if (victim) {
        b.hit.add(victim);
        dealDamage(s, victim, b.dmg, b.move, { color: '#e9d5ff', bossMul: 0.30 });
        const nearby = enemiesIn(victim.x, victim.y, 200).filter(e => e !== victim);
        for (let k = 0; k < b.electrons; k++) {
          const tgt = nearby[k % Math.max(1, nearby.length)];
          const ang = tgt ? Math.atan2(tgt.y - victim.y, tgt.x - victim.x) : (Math.random() * TAU);
          s.photoelectrons.push({
            move: b.move, x: victim.x, y: victim.y,
            vx: Math.cos(ang) * 460, vy: Math.sin(ang) * 460,
            dmg: b.electronDmg, life: 0.54, t: 0, hit: new Set([victim]),
          });
        }
        if (b.toolBounce && G.NinjaToolBounce?.redirectProjectile?.(b, victim)) {
          b.hit.clear(); b.hit.add(victim); continue;
        }
        s.photons.splice(i, 1);
      }
    }
    for (let i = s.photoelectrons.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const el = s.photoelectrons[i];
      el.t += dt; el.x += el.vx * dt; el.y += el.vy * dt;
      if (el.t >= el.life || G.World?.isWall?.(el.x, el.y)) { s.photoelectrons.splice(i, 1); continue; }
      for (const e of enemiesIn(el.x, el.y, 16)) {
        if (!stateLegal(s)) break;
        if (el.hit.has(e)) continue;
        el.hit.add(e);
        dealDamage(s, e, el.dmg, el.move, { color: '#38bdf8', bossMul: 0.26 });
      }
    }

    // 3. Update Interstellar Gargantua Double-Lensed Black Holes!
    for (let i = s.blackholes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const bh = s.blackholes[i];
      bh.age += dt; bh.tickT -= dt;
      if (bh.age < bh.pullDur) {
        magnetGems(bh.x, bh.y, bh.r * 1.95, 4.4);
        const inside = enemiesIn(bh.x, bh.y, bh.r);
        for (const e of inside) {
          const d = dist(bh.x, bh.y, e.x, e.y);
          if (d > 10) {
            const pull = (isBossEnemy(e) ? 45 : 220) * dt;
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
      } else if (!bh.blasted && bh.age >= bh.pullDur + bh.pinchDur) {
        bh.blasted = true;
        s.impactFrame = Math.max(s.impactFrame, 0.16);
        const massEnergyMul = 1 + Math.min(1.45, bh.absorbedMass * 0.10);
        s.bursts.push({ x: bh.x, y: bh.y, r: bh.blastRadius, age: 0, ttl: 0.66, color: '#ffffff', ring: '#f97316', kind: 'emc2' });
        magnetGems(bh.x, bh.y, bh.blastRadius * 1.95, 5.5);
        for (const e of enemiesIn(bh.x, bh.y, bh.blastRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, bh.blastBase * massEnergyMul, bh.move, { bypassTimeStop: true, bossMul: 0.15 });
        }
        G.Audio?.play?.('boom', 0.45, 0.70);
      }
      if (bh.age >= bh.ttl) s.blackholes.splice(i, 1);
    }

    // 4. Update Einstein-Rosen Cosmic Bridge Wormholes (Air-drop slam + XP fountain!)
    for (let i = s.wormholes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const wh = s.wormholes[i];
      wh.age += dt;
      if (!wh.warped && wh.age >= wh.warpAt) {
        wh.warped = true;
        magnetGems(owner.x, owner.y, 580, 9.5);
        const atA = enemiesIn(wh.ax, wh.ay, wh.r);
        for (const e of atA) {
          if (!stateLegal(s)) break;
          if (!isBossEnemy(e) && !G.World?.isWall?.(wh.bx, wh.by)) {
            e.x = wh.bx + (Math.random() - 0.5) * 28;
            e.y = wh.by + (Math.random() - 0.5) * 28;
          }
          dealDamage(s, e, wh.dmg * 0.80, wh.move, { color: '#818cf8', bossMul: 0.28 });
        }
        s.bursts.push({ x: wh.bx, y: wh.by, r: wh.r * 1.25, age: 0, ttl: 0.44, color: '#f472b6', ring: '#38bdf8', kind: 'wormhole' });
        for (const e of enemiesIn(wh.bx, wh.by, wh.r * 1.25)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, wh.dmg, wh.move, { color: '#a5b4fc', bossMul: 0.28 });
        }
      }
      if (wh.age >= wh.ttl) s.wormholes.splice(i, 1);
    }

    for (let i = s.lasers.length - 1; i >= 0; i--) { s.lasers[i].age += dt; if (s.lasers[i].age >= s.lasers[i].ttl) s.lasers.splice(i, 1); }
    for (let i = s.twinSlashes.length - 1; i >= 0; i--) { s.twinSlashes[i].age += dt; if (s.twinSlashes[i].age >= s.twinSlashes[i].ttl) s.twinSlashes.splice(i, 1); }
    for (let i = s.bursts.length - 1; i >= 0; i--) { s.bursts[i].age += dt; if (s.bursts[i].age >= s.bursts[i].ttl) s.bursts.splice(i, 1); }
  }

  // --- Ground-plane VFX ---
  function drawGround(ctx, s) {
    // 1. THE WORLD Roman-Numeral Celestial Clock Field!
    if (s.timeStop) {
      const ts = s.timeStop;
      ctx.save();
      ctx.translate(ts.x, ts.y);
      ctx.scale(1, 0.72);
      const bg = ctx.createRadialGradient(0, 0, 14, 0, 0, ts.r);
      bg.addColorStop(0, 'rgba(15, 23, 42, 0.48)');
      bg.addColorStop(0.75, 'rgba(14, 165, 233, 0.20)');
      bg.addColorStop(1, 'rgba(253, 224, 71, 0.42)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(0, 0, ts.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(0, 0, ts.r, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, ts.r * 0.84, 0, TAU); ctx.stroke();
      ctx.font = '800 13px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fef08a';
      for (let k = 0; k < 12; k++) {
        const a = (k * TAU) / 12 - Math.PI * 0.5;
        ctx.fillText(ROMAN[k], Math.cos(a) * ts.r * 0.92, Math.sin(a) * ts.r * 0.92 + 4);
      }
      // Animated ticking golden clock hands + JOJO Time-Stop Ripple Ring
      const rippleP = clamp(ts.age / 0.35, 0, 1);
      if (rippleP < 1) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 8 * (1 - rippleP);
        ctx.beginPath(); ctx.arc(0, 0, ts.r * (0.2 + 0.9 * rippleP), 0, TAU); ctx.stroke();
      }
      const secAngle = Math.floor(ts.age * 4) * 0.12 - Math.PI * 0.5;
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(Math.cos(secAngle) * ts.r * 0.68, Math.sin(secAngle) * ts.r * 0.68);
      ctx.moveTo(0, 0); ctx.lineTo(ts.r * 0.42, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Einstein-Rosen Nebula Wormholes
    for (const wh of s.wormholes) {
      const fade = clamp(1 - wh.age / wh.ttl, 0, 1);
      ctx.save(); ctx.globalAlpha = 0.90 * fade;
      ctx.strokeStyle = '#a5b4fc'; ctx.lineWidth = 5; ctx.setLineDash([12, 6]);
      ctx.beginPath(); ctx.moveTo(wh.ax, wh.ay); ctx.lineTo(wh.bx, wh.by); ctx.stroke(); ctx.setLineDash([]);
      for (const [px, py, col] of [[wh.ax, wh.ay, '#38bdf8'], [wh.bx, wh.by, '#f472b6']]) {
        ctx.save(); ctx.translate(px, py); ctx.scale(1, 0.68);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.82)'; ctx.beginPath(); ctx.arc(0, 0, wh.r * 0.48, 0, TAU); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, 0, wh.r * 0.48, wh.age * 6, wh.age * 6 + TAU * 0.82); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. Bursts & Pure-White Void Detonation
    for (const b of s.bursts) {
      const t = clamp(b.age / b.ttl, 0, 1);
      const curR = b.r * (0.25 + 0.75 * Math.pow(t, 0.50));
      ctx.save(); ctx.translate(b.x, b.y); ctx.scale(1, 0.74);
      ctx.globalAlpha = (1 - t) * 0.92; ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, curR * 0.72, 0, TAU); ctx.fill();
      ctx.strokeStyle = b.ring;
      ctx.lineWidth = b.kind === 'emc2' ? 14 * (1 - t) + 2 : 4 * (1 - t) + 1;
      ctx.beginPath(); ctx.arc(0, 0, curR, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  // --- Air-plane VFX ---
  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. PERSISTENT Light-Speed Twin Einstein Companions (with glowing silver-cyan relativistic trails!)
    for (const tw of s.twins) {
      if (tw.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let k = 0; k < tw.trail.length; k++) {
          if (k === 0) ctx.moveTo(tw.trail[k].x, tw.trail[k].y - 16);
          else ctx.lineTo(tw.trail[k].x, tw.trail[k].y - 16);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (G.EinsteinArt?.draw) {
        G.EinsteinArt.draw(ctx, owner, {
          x: tw.x, y: tw.y, height: 60,
          state: tw.state === 'hunt' ? 'cast' : 'walk',
          pose: { kind: 'relativity', aim: tw.aim },
          flash: true, alpha: 0.78,
        });
      }
    }

    // 1.5. Twin Paradox Relativistic Cross-Slashes & Stimulated Emission Orbital Lasers!
    for (const sl of s.twinSlashes) {
      const t = clamp(sl.age / sl.ttl, 0, 1);
      ctx.save();
      ctx.translate(sl.x, sl.y - 12);
      ctx.rotate(sl.ang);
      ctx.globalAlpha = 1 - t;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 5 * (1 - t) + 1;
      const len = 26 + t * 18;
      ctx.beginPath();
      ctx.moveTo(-len, -len * 0.45); ctx.lineTo(len, len * 0.45);
      ctx.moveTo(-len, len * 0.45); ctx.lineTo(len, -len * 0.45);
      ctx.stroke();
      ctx.restore();
    }
    for (const ls of s.lasers) {
      const t = clamp(ls.age / ls.ttl, 0, 1);
      const fade = 1 - t;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      // Outer purple-cyan plasma halo
      ctx.strokeStyle = ls.refracted ? '#e879f9' : '#38bdf8';
      ctx.globalAlpha = 0.65 * fade;
      ctx.lineWidth = ls.width * (1.25 - t * 0.45);
      ctx.beginPath(); ctx.moveTo(ls.sx, ls.sy - 14); ctx.lineTo(ls.ex, ls.ey - 14); ctx.stroke();
      // Inner incandescent white-gold laser core
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.96 * fade;
      ctx.lineWidth = ls.width * 0.42 * fade;
      ctx.beginPath(); ctx.moveTo(ls.sx, ls.sy - 14); ctx.lineTo(ls.ex, ls.ey - 14); ctx.stroke();
      // Muzzle charge flare
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(ls.sx, ls.sy - 14, ls.width * 0.65 * fade, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 2. Stored Time-Stop Golden Time-Crack Marks on Frozen Enemies
    if (s.timeStop) {
      for (const [e, rec] of s.storedDamage) {
        if (!targetable(e)) continue;
        const r = (e.r || 12) + 6 + Math.min(8, rec.hits * 2);
        ctx.save(); ctx.translate(e.x, e.y - 10);
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
        // Glowing fracture spikes indicating stacked delayed detonation!
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        for (let k = 0; k < 4; k++) {
          const a = (k * TAU) / 4 + s.clock * 2;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
          ctx.lineTo(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7)); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 3. Quantum Wave-Blades & Blazing Cyan Free Electrons
    for (const b of s.photons) {
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save(); ctx.translate(b.x, b.y - 12); ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = -16; x <= 10; x += 4) {
        const y = Math.sin(x * 0.75 + s.clock * 26) * 4.8;
        if (x === -16) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(7, 0, 5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    for (const el of s.photoelectrons) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(el.x, el.y - 12); ctx.lineTo(el.x - el.vx * 0.055, el.y - 12 - el.vy * 0.055); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(el.x, el.y - 12, 3.2, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 4. CINEMATIC INTERSTELLAR GARGANTUA DOUBLE-LENSED BLACK HOLE!
    for (const bh of s.blackholes) {
      if (bh.blasted) continue;
      const isPinch = bh.age >= bh.pullDur;
      const massGlow = Math.min(16, bh.absorbedMass * 0.9);
      const scale = isPinch
        ? Math.max(0.12, 1 - (bh.age - bh.pullDur) / bh.pinchDur)
        : clamp(bh.age / 0.35, 0.25, 1);
      const coreR = (30 + massGlow * 0.5) * scale;

      ctx.save();
      ctx.translate(bh.x, bh.y - 26);

      // Spiraling stardust accretion streams + horizontal singularity flash line on pinch!
      if (isPinch) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6;
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 24;
        ctx.beginPath(); ctx.moveTo(-coreR * 9, 0); ctx.lineTo(coreR * 9, 0); ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 6; k++) {
          const a = bh.age * 5.2 + (k * TAU) / 6;
          const rOut = coreR * 3.6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * rOut, Math.sin(a) * rOut * 0.45);
          ctx.lineTo(Math.cos(a + 0.5) * coreR * 1.4, Math.sin(a + 0.5) * coreR * 0.6);
          ctx.stroke();
        }
      }

      // Upper & Lower Gravitationally-Lensed Warped Accretion Arches (Interstellar Gargantua signature!)
      ctx.strokeStyle = isPinch ? '#ffffff' : '#fb923c';
      ctx.lineWidth = (7 + massGlow * 0.2) * scale;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.arc(0, 0, coreR * 1.38, Math.PI, TAU); ctx.stroke(); // Upper lensed arch
      ctx.beginPath(); ctx.arc(0, 0, coreR * 1.24, 0, Math.PI); ctx.stroke();   // Lower lensed arch

      // Wide glowing incandescent horizontal accretion disk (back half)
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = (10 + massGlow * 0.25) * scale;
      ctx.beginPath(); ctx.ellipse(0, 0, coreR * 3.1, coreR * 0.65, -0.12, Math.PI, TAU); ctx.stroke();

      // Pitch-black Event Horizon sphere
      ctx.shadowBlur = 0;
      ctx.fillStyle = isPinch ? '#ffffff' : '#020617';
      ctx.beginPath(); ctx.arc(0, 0, coreR, 0, TAU); ctx.fill();

      // Front incandescent accretion disk crossing IN FRONT of the black hole!
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = (9 + massGlow * 0.25) * scale;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.ellipse(0, 0, coreR * 3.1, coreR * 0.65, -0.12, 0, Math.PI); ctx.stroke();
      ctx.restore();
    }

    // 5. Pure-White Void Impact Speed Lines
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.5, 0, 0.58);
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3.2;
      for (let k = 0; k < 16; k++) {
        const a = (k * TAU) / 16 - s.clock * 7;
        ctx.beginPath(); ctx.moveTo(owner.x + Math.cos(a) * 60, owner.y + Math.sin(a) * 60);
        ctx.lineTo(owner.x + Math.cos(a) * 245, owner.y + Math.sin(a) * 245); ctx.stroke();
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
    if (valid(p)) preResolveTimeStop(p);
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
    G.JujutsuGrowth.registerQuantityConsumer('einstein-photon', (player, move) => ({ 量子波刃數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-relativity', (player, move) => ({ 光速雙生分身: profile(player, move).twins }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-general', (player, move) => ({ 定格領域半徑: profile(player, move).radius }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-laser', (player, move) => ({ 量子雷射束: profile(player, move).beams }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-blackhole', (player, move) => ({ 奇點黑洞數: profile(player, move).holes }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-unified', (player, move) => ({ 蟲洞對數: profile(player, move).portals }));
  }

  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        if (s.timeStop) dmg *= 0.72;
        const mUni = moveByMode(this, 'einstein-unified');
        if (mUni && !s.unified.saveUsed && rank(mUni) >= 3 && this.hp - dmg <= 0) {
          s.unified.saveUsed = true; s.invulnUntil = s.clock + 2.4;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.42));
          s.impactFrame = 0.14;
          s.bursts.push({ x: this.x, y: this.y, r: 240, age: 0, ttl: 0.48, color: '#ffffff', ring: '#c084fc', kind: 'rewind' });
          for (const e of enemiesIn(this.x, this.y, 240)) {
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            applyImmediateDamage(s, e, 190, mUni, { kb: 180, kx: Math.cos(ang), ky: Math.sin(ang) });
          }
          return;
        }
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoEinstein = {
    dex: DEX, MODES, supports, profile, stateFor, clear,
    activeFor: owner => stateFor(owner)?.pose || null,
    statusFor: (owner, move) => {
      const s = stateFor(owner);
      if (!s) return null;
      if (move?.digiMode === 'einstein-relativity') return { label: `雙生×${s.twins.length}`, fraction: 0 };
      const cdMap = { 'einstein-photon': 'photon', 'einstein-general': 'timeStop', 'einstein-laser': 'laser', 'einstein-blackhole': 'blackhole', 'einstein-unified': 'wormhole' };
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
