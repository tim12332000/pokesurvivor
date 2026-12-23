/* Albert Einstein (dex 30026) — JoJo x HxH Zoldyck Elder x Silver Fang x DBZ Relativity Combat System.
 *
 * All skills are passive:true (auto-cast, never occupy selectable active slots):
 *   Lv.1 naruto-einstein            (einstein-photon)     : Photoelectric Effect photon bolts (NinjaToolBounce eligible!) + free-electron chain arcs + Curvature Mark
 *   Lv.2 naruto-einstein-relativity (einstein-relativity) : Special Relativity lightspeed martial-arts afterimage rush (+1 clone/lvl) + Lorentz bullet-deflect shield
 *   Lv.4 naruto-einstein-general    (einstein-general)    : General Relativity (廣義相對論) 3D warped spacetime grid — real time-dilation slow + inward gravity + curvature burst
 *   Lv.6 naruto-einstein-blackhole  (einstein-blackhole)  : E=mc² Singularity Black Hole (奇點黑洞) — golden accretion vortex pulling whole arena -> white-void E=mc² supernova wipe!
 *   Lv.8 naruto-einstein-unified    (einstein-unified)    : Unified Field Theory — permanent speed/CD/crit + wormhole gem-warp & strike + Lv.3 lethal-save Time Rewind!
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
        cooldowns: { photon: 0.30, relativity: 1.5, general: 3.4, blackhole: 7.0, wormhole: 5.0 },
        pose: null,
        photons: [],     // Photoelectric photon bolts (NinjaToolBounce eligible!)
        arcs: [],        // Free-electron chain lightning arcs
        afterimages: [], // Lightspeed martial-arts afterimage dashes
        lorentzUntil: 0, // Active Lorentz bullet-deflection shield timer
        grids: [],       // General Relativity 3D warped spacetime grids
        blackholes: [],  // E=mc² Singularity Black Holes
        bursts: [],      // Shockwaves & white-void E=mc² blasts
        callouts: [],    // Anime kanji / E=mc² callouts
        marks: new Map(),// enemy -> { stacks, until }
        impactFrame: 0,  // Brief pure-white / B&W impact flash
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
        cd: Math.max(1.05, (1.86 - (lv - 1) * 0.14) * cm),
        count: Math.min(6, 1 + Math.floor(lv / 2) + qb),
        dmg: Math.round((18 + (lv - 1) * 6) * atkScale(owner, move)),
        chainTargets: Math.min(3, 1 + Math.floor(lv / 2)),
        speed: 520 + lv * 26,
        range: 310 + lv * 20,
        markBurstDmg: Math.round((50 + (lv - 1) * 16) * atkScale(owner, move)),
      };
    }
    if (mode === 'einstein-relativity') {
      return {
        cd: Math.max(3.2, (5.5 - (lv - 1) * 0.40) * cm),
        clones: Math.min(8, 1 + lv + Math.floor(qb / 2)),
        dmg: Math.round((64 + (lv - 1) * 20) * atkScale(owner, move)),
        range: Math.round((205 + lv * 18) * gm),
        shieldSec: 0.90 + (lv - 1) * 0.12,
      };
    }
    if (mode === 'einstein-general') {
      return {
        cd: Math.max(6.8, (11.8 - (lv - 1) * 0.80) * cm),
        grids: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((172 + (lv - 1) * 18) * gm),
        duration: 2.5 + (lv - 1) * 0.18,
        slowFactor: 0.52 - (lv - 1) * 0.04,
        tickDmg: Math.round((44 + (lv - 1) * 14) * atkScale(owner, move)),
      };
    }
    if (mode === 'einstein-blackhole') {
      return {
        cd: Math.max(15.5, (24.5 - (lv - 1) * 1.4) * cm),
        holes: Math.min(2, 1 + (qb >= 4 ? 1 : 0)),
        radius: Math.round((285 + (lv - 1) * 30) * gm),
        pullDur: 1.55,
        tickDmg: Math.round((52 + (lv - 1) * 16) * atkScale(owner, move)),
        blastRadius: Math.round((395 + (lv - 1) * 38) * gm),
        blastDmg: Math.round((1220 + (lv - 1) * 380) * atkScale(owner, move)),
      };
    }
    if (mode === 'einstein-unified') {
      return {
        cd: Math.max(9.2, (15.0 - (lv - 1) * 0.95) * cm),
        strikes: Math.min(5, 2 + Math.floor(lv / 2) + Math.floor(qb / 3)),
        radius: Math.round((90 + (lv - 1) * 10) * gm),
        dmg: Math.round((125 + (lv - 1) * 38) * atkScale(owner, move)),
        spdBonus: 0.12 + (lv - 1) * 0.03,
        critBonus: 0.12 + (lv - 1) * 0.035,
        cdFactor: 0.92 - (lv - 1) * 0.025,
        dmgMul: 1.10 + (lv - 1) * 0.05,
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
    const critChance = clamp((owner.critChance || 0.08) + (opts.critBonus || 0), 0, 0.85);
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
    if (opts.addMark && stateLegal(s) && targetable(enemy)) {
      addCurvatureMark(s, enemy, opts.addMark, move);
    }
    return dealt;
  }

  function addCurvatureMark(s, enemy, stacks, move) {
    const cur = s.marks.get(enemy) || { stacks: 0, until: 0 };
    cur.stacks = Math.min(3, cur.stacks + stacks);
    cur.until = s.clock + 5.5;
    s.marks.set(enemy, cur);
    if (cur.stacks >= 3) {
      s.marks.delete(enemy);
      const mPho = moveByMode(s.owner, 'einstein-photon') || move;
      const p = profile(s.owner, mPho);
      s.bursts.push({ x: enemy.x, y: enemy.y, r: 62, age: 0, ttl: 0.30, color: '#a855f7', ring: '#fef08a', kind: 'mark' });
      for (const t of enemiesIn(enemy.x, enemy.y, 62)) {
        if (!stateLegal(s)) break;
        dealDamage(s, t, p.markBurstDmg, mPho, { bossMul: 0.55 });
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
        const pull = Math.min(d, 260 * strength * 0.016);
        g.x += ((x - g.x) / d) * pull;
        g.y += ((y - g.y) / d) * pull;
      }
    }
  }

  // --- Skill 1: Photoelectric Effect Photon Bolts (NinjaToolBounce eligible!) ---
  function castPhoton(s, move) {
    const p = profile(s.owner, move);
    const target = nearestEnemy(s.owner.x, s.owner.y, p.range);
    const baseAngle = target ? Math.atan2(target.y - s.owner.y, target.x - s.owner.x) : (s.owner.facingAngle || 0);
    setPose(s, 'photon', baseAngle, 0.25);

    const spread = p.count > 1 ? Math.min(0.88, (p.count - 1) * 0.14) : 0;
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
        px: s.owner.x,
        py: s.owner.y,
        vx: Math.cos(ang) * p.speed,
        vy: Math.sin(ang) * p.speed,
        t: 0,
        life: p.range / p.speed + 0.16,
        dmg: p.dmg,
        chainTargets: p.chainTargets,
        hit: new Set(),
        toolBounce: tb,
      });
    }
    G.Audio?.play?.('hit', 0.20, 1.55);
    s.cooldowns.photon = p.cd;
  }

  // --- Skill 2: Special Relativity Lightspeed Afterimages + Lorentz Shield ---
  function castRelativity(s, move) {
    const p = profile(s.owner, move);
    const targets = enemiesIn(s.owner.x, s.owner.y, p.range);
    if (!targets.length) { s.cooldowns.relativity = 0.35; return; }
    s.lorentzUntil = Math.max(s.lorentzUntil, s.clock + p.shieldSec);
    setPose(s, 'relativity', Math.atan2(targets[0].y - s.owner.y, targets[0].x - s.owner.x), 0.40);
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 44, text: '光速殘影・狹義相對論', color: '#e0f2fe', age: 0, ttl: 0.78 });

    for (let i = 0; i < p.clones; i++) {
      const tgt = targets[i % targets.length];
      s.afterimages.push({
        move,
        sx: s.owner.x,
        sy: s.owner.y,
        tx: tgt.x,
        ty: tgt.y,
        dmg: p.dmg,
        age: 0,
        delay: i * 0.065,
        hitDone: false,
        ttl: 0.36 + i * 0.065,
      });
    }
    G.Audio?.play?.('crit', 0.25, 1.35);
    s.cooldowns.relativity = p.cd;
  }

  // --- Skill 3: General Relativity 3D Warped Spacetime Grid (廣義相對論) ---
  function castGeneral(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 330);
    if (!cluster) { s.cooldowns.general = 0.5; return; }
    setPose(s, 'general', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);
    s.callouts.push({ x: cluster.x, y: cluster.y - 54, text: '廣義相對論・時空彎曲', color: '#c084fc', age: 0, ttl: 1.05, big: true });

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

  // --- Skill 4: E=mc² Singularity Black Hole (奇點黑洞 — Video 3:14 Climax!) ---
  function castBlackHole(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 380);
    const cx = cluster ? cluster.x : s.owner.x + Math.cos(s.owner.facingAngle || 0) * 110;
    const cy = cluster ? cluster.y : s.owner.y + Math.sin(s.owner.facingAngle || 0) * 110;
    setPose(s, 'blackhole', Math.atan2(cy - s.owner.y, cx - s.owner.x), 1.25);
    s.callouts.push({ x: cx, y: cy - 64, text: 'E = mc² 奇點黑洞', color: '#fde047', age: 0, ttl: 1.45, big: true });

    for (let i = 0; i < p.holes; i++) {
      const hx = i === 0 ? cx : clamp(s.owner.x + (s.owner.x - cx) * 0.6, 50, (G.World?.w || 2000) - 50);
      const hy = i === 0 ? cy : clamp(s.owner.y + (s.owner.y - cy) * 0.6, 50, (G.World?.h || 2000) - 50);
      s.blackholes.push({
        move, x: hx, y: hy,
        r: p.radius,
        blastRadius: p.blastRadius,
        pullDur: p.pullDur,
        age: 0,
        ttl: p.pullDur + 0.55,
        tickT: 0.22,
        tickDmg: p.tickDmg,
        blastDmg: p.blastDmg,
        blasted: false,
      });
    }
    G.Audio?.play?.('level', 0.36, 0.72);
    s.cooldowns.blackhole = p.cd;
  }

  // --- Skill 5: Unified Field Theory Wormhole Strike + Gem Warp ---
  function castWormhole(s, move) {
    const p = profile(s.owner, move);
    magnetGems(s.owner.x, s.owner.y, 520, 6.0);
    const list = enemiesIn(s.owner.x, s.owner.y, 400).sort((a, b) => (b.hp || 0) - (a.hp || 0));
    if (!list.length) { s.cooldowns.wormhole = 0.7; return; }
    for (let i = 0; i < Math.min(p.strikes, list.length); i++) {
      const t = list[i];
      s.bursts.push({ x: t.x, y: t.y, r: p.radius, age: 0, ttl: 0.38, color: '#818cf8', ring: '#ffffff', kind: 'wormhole' });
      for (const e of enemiesIn(t.x, t.y, p.radius)) {
        if (!stateLegal(s)) break;
        dealDamage(s, e, p.dmg, move, { bossMul: 0.55 });
      }
    }
    s.callouts.push({ x: s.owner.x, y: s.owner.y - 46, text: '蟲洞折躍・統一場', color: '#a5b4fc', age: 0, ttl: 0.9 });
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

  // Intercept hostile projectiles while Lorentz shield is active!
  function preResolveDeflect(owner) {
    const s = stateFor(owner);
    if (!s || s.clock >= s.lorentzUntil) return;
    const projs = G.Projectiles?.list || G.Combat?.enemyProjectiles;
    if (!Array.isArray(projs)) return;
    for (let i = projs.length - 1; i >= 0; i--) {
      const pr = projs[i];
      if (!pr || pr.dead || pr.friendly || pr.owner === owner) continue;
      if (dist(owner.x, owner.y, pr.x, pr.y) <= 78) {
        pr.dead = true;
        s.arcs.push({ x0: owner.x, y0: owner.y - 12, x1: pr.x, y1: pr.y, age: 0, ttl: 0.18, color: '#38bdf8' });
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

    for (const [e, mk] of s.marks) {
      if (!targetable(e) || s.clock >= mk.until) s.marks.delete(e);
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

    // 1. Update Photoelectric Photon Bolts (NinjaToolBounce + free-electron chain arcs!)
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
        dealDamage(s, victim, b.dmg, b.move, { addMark: 1, bossMul: 0.65 });
        // Free-electron chain arc to nearby enemies!
        if (stateLegal(s) && b.chainTargets > 0) {
          const nearby = enemiesIn(victim.x, victim.y, 118).filter(e => e !== victim).slice(0, b.chainTargets);
          for (const ne of nearby) {
            if (!stateLegal(s)) break;
            s.arcs.push({ x0: victim.x, y0: victim.y - 10, x1: ne.x, y1: ne.y - 10, age: 0, ttl: 0.20, color: '#fef08a' });
            dealDamage(s, ne, b.dmg * 0.48, b.move, { bossMul: 0.50 });
          }
        }
        if (b.toolBounce && G.NinjaToolBounce?.redirectProjectile?.(b, victim)) {
          b.hit.clear();
          b.hit.add(victim);
          continue;
        }
        s.photons.splice(i, 1);
      }
    }

    // 2. Update Special Relativity Afterimages
    for (let i = s.afterimages.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const af = s.afterimages[i];
      af.age += dt;
      if (!af.hitDone && af.age >= af.delay + 0.08) {
        af.hitDone = true;
        s.bursts.push({ x: af.tx, y: af.ty, r: 54, age: 0, ttl: 0.22, color: '#e2e8f0', ring: '#38bdf8', kind: 'palm' });
        for (const e of enemiesIn(af.tx, af.ty, 54)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, af.dmg, af.move, { addMark: 1, bossMul: 0.58 });
        }
      }
      if (af.age >= af.ttl) s.afterimages.splice(i, 1);
    }

    // 3. Update General Relativity Spacetime Grids
    for (let i = s.grids.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const g = s.grids[i];
      g.age += dt;
      g.tickT -= dt;

      const inside = enemiesIn(g.x, g.y, g.r);
      for (const e of inside) {
        // Real time-dilation slow without overwriting external slow permanently
        const slowDur = 0.35;
        if (typeof e.applySlow === 'function') {
          e.applySlow(isBossEnemy(e) ? 0.75 : g.slowFactor, slowDur);
        } else {
          e.slowT = Math.max(e.slowT || 0, slowDur);
          e.slowMul = Math.min(e.slowMul || 1, isBossEnemy(e) ? 0.75 : g.slowFactor);
        }
        const d = dist(g.x, g.y, e.x, e.y);
        if (d > 16) {
          const pull = (isBossEnemy(e) ? 26 : 85) * dt;
          const nx = e.x + ((g.x - e.x) / d) * pull;
          const ny = e.y + ((g.y - e.y) / d) * pull;
          if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
        }
      }

      if (g.tickT <= 0) {
        g.tickT = 0.44;
        for (const e of inside) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, g.tickDmg, g.move, { addMark: 1, bossMul: 0.56 });
        }
      }
      if (g.age >= g.ttl) s.grids.splice(i, 1);
    }

    // 4. Update E=mc² Singularity Black Holes!
    for (let i = s.blackholes.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const bh = s.blackholes[i];
      bh.age += dt;
      bh.tickT -= dt;

      if (bh.age < bh.pullDur) {
        magnetGems(bh.x, bh.y, bh.r * 1.85, 3.8);
        const inside = enemiesIn(bh.x, bh.y, bh.r);
        for (const e of inside) {
          const d = dist(bh.x, bh.y, e.x, e.y);
          if (d > 10) {
            const pull = (isBossEnemy(e) ? 45 : 195) * dt;
            const nx = e.x + ((bh.x - e.x) / d) * pull;
            const ny = e.y + ((bh.y - e.y) / d) * pull;
            if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
          }
        }
        if (bh.tickT <= 0) {
          bh.tickT = 0.28;
          for (const e of inside) {
            if (!stateLegal(s)) break;
            dealDamage(s, e, bh.tickDmg, bh.move, { addMark: 1, bossMul: 0.52 });
          }
        }
      } else if (!bh.blasted) {
        bh.blasted = true;
        s.impactFrame = Math.max(s.impactFrame, 0.13);
        s.bursts.push({ x: bh.x, y: bh.y, r: bh.blastRadius, age: 0, ttl: 0.55, color: '#ffffff', ring: '#d946ef', kind: 'emc2' });
        magnetGems(bh.x, bh.y, bh.blastRadius * 1.9, 5.0);
        for (const e of enemiesIn(bh.x, bh.y, bh.blastRadius)) {
          if (!stateLegal(s)) break;
          dealDamage(s, e, bh.blastDmg, bh.move, { bossMul: 0.20 });
        }
        G.Audio?.play?.('boom', 0.42, 0.70);
      }

      if (bh.age >= bh.ttl) s.blackholes.splice(i, 1);
    }

    // 5. Decay VFX
    for (let i = s.arcs.length - 1; i >= 0; i--) {
      s.arcs[i].age += dt;
      if (s.arcs[i].age >= s.arcs[i].ttl) s.arcs.splice(i, 1);
    }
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
    // 1. General Relativity 3D Warped Spacetime Grid
    for (const g of s.grids) {
      const fade = clamp(Math.min(g.age * 4, (g.ttl - g.age) * 3), 0, 1);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.scale(1, 0.68);
      ctx.globalAlpha = 0.78 * fade;

      const bg = ctx.createRadialGradient(0, 0, 8, 0, 0, g.r);
      bg.addColorStop(0, 'rgba(88, 28, 135, 0.72)');
      bg.addColorStop(0.55, 'rgba(139, 92, 246, 0.28)');
      bg.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, g.r, 0, TAU);
      ctx.fill();

      // Warped spacetime concentric + radial grid lines
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.6;
      for (let k = 1; k <= 4; k++) {
        const rr = g.r * (k / 4);
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, TAU);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8 + g.age * 0.45;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a + 0.35) * g.r * 0.52, Math.sin(a + 0.35) * g.r * 0.52, Math.cos(a) * g.r, Math.sin(a) * g.r);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Singularity Black Hole Ground Vortex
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

      // Swirling golden accretion disk arcs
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

    // 3. Bursts & E=mc² Pure-White Supernova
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

    // 1. Lorentz Bullet-Deflect Shield Ring
    if (s.clock < s.lorentzUntil) {
      ctx.save();
      ctx.translate(owner.x, owner.y - 16);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.72;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 44, s.clock * 4, s.clock * 4 + TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Photoelectric Photon Bolts
    for (const b of s.photons) {
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(b.x, b.y - 12);
      ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 4.5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(3, 0, 8, 2.4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 3. Free-Electron Chain Arcs
    for (const ac of s.arcs) {
      const t = ac.age / ac.ttl;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = ac.color;
      ctx.lineWidth = 3 * (1 - t) + 1;
      const mx = (ac.x0 + ac.x1) * 0.5 + (Math.random() - 0.5) * 16;
      const my = (ac.y0 + ac.y1) * 0.5 + (Math.random() - 0.5) * 16;
      ctx.beginPath();
      ctx.moveTo(ac.x0, ac.y0);
      ctx.lineTo(mx, my);
      ctx.lineTo(ac.x1, ac.y1);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Special Relativity Lightspeed Afterimages (Silver Fang / B&W Dash Lines!)
    for (const af of s.afterimages) {
      if (af.age < af.delay) continue;
      const p = clamp((af.age - af.delay) / 0.28, 0, 1);
      const x = af.sx + (af.tx - af.sx) * Math.min(1, p * 2.2);
      const y = af.sy + (af.ty - af.sy) * Math.min(1, p * 2.2);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      // High-speed B&W dash streak
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 6 * (1 - p) + 1;
      ctx.beginPath();
      ctx.moveTo(af.sx, af.sy - 14);
      ctx.lineTo(x, y - 14);
      ctx.stroke();
      // Silver-white martial silhouette ghost
      if (G.EinsteinArt?.draw) {
        G.EinsteinArt.draw(ctx, owner, {
          x, y, height: 60, state: 'cast',
          pose: { kind: 'relativity', aim: Math.atan2(af.ty - af.sy, af.tx - af.sx) },
          flash: true, alpha: (1 - p) * 0.72,
        });
      }
      ctx.restore();
    }

    // 5. Singularity Black Hole Core Sphere (Pitch-Black Event Horizon + Golden Photon Ring!)
    for (const bh of s.blackholes) {
      if (bh.blasted) continue;
      const grow = clamp(bh.age / 0.35, 0.2, 1);
      const coreR = 30 * grow;
      ctx.save();
      ctx.translate(bh.x, bh.y - 24);
      // Outer purple-gold photon ring
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.shadowColor = '#d946ef';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 4, 0, TAU);
      ctx.stroke();
      // Pitch-black singularity void
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 6. Curvature Marks on enemies
    for (const [e, mk] of s.marks) {
      if (!targetable(e)) continue;
      ctx.save();
      ctx.translate(e.x, e.y - (e.r || 14) - 12);
      ctx.fillStyle = mk.stacks >= 2 ? '#c084fc' : '#38bdf8';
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

    // 7. Anime Callouts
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

    // 8. Brief Pure-White Void Impact Accent (Video 3:24 homage, non-blinding)
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.5, 0, 0.5);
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
    if (valid(p)) preResolveDeflect(p);
    if (p === G.Game?.player) {
      for (const cl of G.SelfClones?.actors?.() || []) if (valid(cl)) preResolveDeflect(cl);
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

  // Register Quantity +1 consumers
  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('einstein-photon', (player, move) => ({ 光子連彈數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-relativity', (player, move) => ({ 光速殘影數: profile(player, move).clones }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-general', (player, move) => ({ 時空網格數: profile(player, move).grids }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-blackhole', (player, move) => ({ 奇點黑洞數: profile(player, move).holes }));
    G.JujutsuGrowth.registerQuantityConsumer('einstein-unified', (player, move) => ({ 蟲洞折躍數: profile(player, move).strikes }));
  }

  // Lorentz 25% DR while shield active + Lv.3 Unified Field lethal-save "Time Rewind"
  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        if (s.clock < s.lorentzUntil) dmg *= 0.75;
        const mUni = moveByMode(this, 'einstein-unified');
        if (mUni && !s.unified.saveUsed && rank(mUni) >= 3 && this.hp - dmg <= 0) {
          s.unified.saveUsed = true;
          s.invulnUntil = s.clock + 2.4;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.42));
          s.impactFrame = 0.13;
          s.bursts.push({ x: this.x, y: this.y, r: 230, age: 0, ttl: 0.48, color: '#ffffff', ring: '#c084fc', kind: 'rewind' });
          s.callouts.push({ x: this.x, y: this.y - 54, text: '時間倒流・奇點重生!', color: '#e9d5ff', age: 0, ttl: 1.25, big: true });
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
      const mode = move?.digiMode;
      const cdMap = {
        'einstein-photon': 'photon',
        'einstein-relativity': 'relativity',
        'einstein-general': 'general',
        'einstein-blackhole': 'blackhole',
        'einstein-unified': 'wormhole',
      };
      const cdKey = cdMap[mode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '相對論', fraction: 0 };
    },
  };
})();
