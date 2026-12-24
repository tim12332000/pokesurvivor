/* Choji Akimichi (dex 30027) — Shippuden & Great Ninja War Akimichi Expansion Kit.
 *
 * All 6 skills are passive:true auto-cast (never occupy selectable active slots).
 * Cross-skill synergies & dopamine cadence:
 *   Lv.1 naruto-choji           (choji-kunai)          : 部分倍化・巨苦無連擲 (NinjaToolBounce eligible + Calorie recharge)
 *   Lv.2 naruto-choji-tank      (choji-spiky-tank)     : 肉彈針戰車 (independent bouncing spiky boulder; Walk 100% safe!)
 *   Lv.4 naruto-choji-palm      (choji-mega-palm)      : 部分倍化・雙巨掌拍擊 (twin giant palms clap, herd & apply Shatter)
 *   Lv.5 naruto-choji-pills     (choji-three-pills)    : 秋道三色秘藥 (Calorie gauge 0..100 -> Overheat Ring + 3 Pill Tiers + Lv5 Lethal Save)
 *   Lv.6 naruto-choji-butterfly (choji-butterfly-bomb) : 蝶彈爆擊・超倍化蝶化 (signature 23s screen-clearing Butterfly Bomb + 5s Butterfly Afterglow)
 *   Lv.8 naruto-choji-stomp     (choji-super-stomp)    : 超倍化・泰山壓頂 (Titan Slam shockwaves that re-launch active Spiky Tanks!)
 */
(() => {
  'use strict';
  if (!window.G || !G.Combat || G.NarutoChoji) return;

  const DEX = 30027;
  const TAU = Math.PI * 2;
  const MODES = new Set([
    'choji-kunai',
    'choji-spiky-tank',
    'choji-mega-palm',
    'choji-three-pills',
    'choji-butterfly-bomb',
    'choji-super-stomp',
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

  function stateLegal(s) {
    const gs = G.Game?.state;
    return !!s && states.get(s.owner) === s && valid(s.owner) &&
      s.world === G.World && s.epoch === epoch() && gs !== 'over' && gs !== 'ui';
  }

  function removePillBuffs(s) {
    if (!s) return;
    if (s.spdApplied && s.owner && Number.isFinite(s.owner.spdMul)) {
      s.owner.spdMul = Math.max(0.2, s.owner.spdMul - s.spdApplied);
      s.spdApplied = 0;
    }
  }

  function clear(owner) {
    if (owner) {
      const s = states.get(owner);
      if (s) removePillBuffs(s);
      states.delete(owner);
      return;
    }
    for (const s of states.values()) removePillBuffs(s);
    states.clear();
  }

  function stateFor(owner) {
    if (!valid(owner)) return null;
    let s = states.get(owner);
    if (s && (s.world !== G.World || s.epoch !== epoch())) {
      removePillBuffs(s);
      states.delete(owner);
      s = null;
    }
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, moving: false,
        cooldowns: { kunai: 0.35, tank: 1.4, palm: 2.6, butterfly: 5.5, stomp: 3.8 },
        pose: null,
        calorie: 0,           // 0..100 Calorie heat gauge
        overloadTimer: 0,     // 6s Overheat mode from Three Colored Pills
        butterflyTimer: 0,    // 5s Butterfly Afterglow (enlarges all expansion skills!)
        pillTier: 0,          // 1: Spinach, 2: Curry, 3: Chili
        pillDmgMul: 1,
        pillDmgRed: 0,
        spdApplied: 0,
        saveUsed: false,
        invulnUntil: 0,
        lastSfxAt: 0,
        kunais: [],           // Enlarged thrown kunai projectiles (NinjaToolBounce eligible)
        tanks: [],            // Independent Spiky Human Boulder spheres
        scorches: [],         // Fiery trail scorches from Flame Spiky Tank
        palms: [],            // Twin Mega Palm claps
        shattered: new WeakMap(), // enemy -> expiry clock
        butterflies: [],      // Active Butterfly Bullet Bombing sequences
        stomps: [],           // Active Titan Slam sequences
        petals: [],           // Butterfly chakra scales/petals (capped at 48)
        bursts: [],
        impactFrame: 0,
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
    return clamp(G.Giant?.areaMul ? G.Giant.areaMul(owner) : (owner?.giantScale || 1), 1, 2.5);
  }

  function cdMul(owner) {
    return clamp(owner?.cdMul || 1, 0.4, 1.5);
  }

  function atkScale(owner, move) {
    const atk = (owner?.atk || 1.32) * (owner?.dmgMul || 1);
    const s = states.get(owner);
    const pillMul = s?.pillDmgMul || 1;
    const cloneMul = isSelfClone(owner) ? 0.55 : 1;
    const moveMul = move?.dmgMul || 1;
    return atk * pillMul * cloneMul * moveMul;
  }

  function profile(owner, move) {
    const mode = typeof move === 'string' ? move : move?.digiMode;
    const lv = rank(move);
    const qb = qtyBonus(owner, move);
    const gm = giantMul(owner);
    const cm = cdMul(owner);
    const s = states.get(owner);
    const bGlow = (s?.butterflyTimer || 0) > 0;

    if (mode === 'choji-kunai') {
      const bounces = 2 + Math.floor(lv / 2) + (G.NinjaToolBounce?.count ? G.NinjaToolBounce.count(owner) : 0);
      return {
        cd: Math.max(1.05, (1.58 - (lv - 1) * 0.10) * cm),
        count: Math.min(6, 2 + Math.floor((lv + 1) / 2) + Math.floor(qb / 2)),
        bounces: Math.min(7, bounces),
        dmg: Math.round((40 + (lv - 1) * 12) * atkScale(owner, move) * (bGlow ? 1.2 : 1)),
        width: Math.round((15 + lv * 1.5) * (bGlow ? 1.4 : 1) * Math.min(1.5, gm)),
        range: Math.round(390 + lv * 18),
        splashR: lv >= 4 ? Math.round(52 * gm) : 0,
      };
    }
    if (mode === 'choji-spiky-tank') {
      const flame = (s?.overloadTimer || 0) > 0 || (s?.calorie || 0) >= 60;
      return {
        cd: Math.max(4.6, (6.8 - (lv - 1) * 0.35) * cm),
        count: Math.min(3, 1 + Math.floor(lv / 3) + Math.floor(qb / 2)),
        maxActive: isSelfClone(owner) ? 2 : 3,
        radius: Math.round((46 + (lv - 1) * 6) * (bGlow ? 1.25 : 1) * Math.min(1.55, gm)),
        bounces: Math.min(6, 3 + Math.floor(lv / 2)),
        speed: Math.round((345 + lv * 18) * (flame ? 1.25 : 1)),
        dmg: Math.round((90 + (lv - 1) * 26) * atkScale(owner, move) * (flame ? 1.35 : 1)),
        flame,
      };
    }
    if (mode === 'choji-mega-palm') {
      return {
        cd: Math.max(5.0, (7.4 - (lv - 1) * 0.42) * cm),
        radius: Math.round((168 + (lv - 1) * 16) * (bGlow ? 1.3 : 1) * Math.min(1.55, gm)),
        dmg: Math.round((175 + (lv - 1) * 50) * atkScale(owner, move)),
        doubleClap: lv >= 4,
        extraWave: qb >= 1,
      };
    }
    if (mode === 'choji-three-pills') {
      const tier = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      return {
        cd: 0,
        tier,
        radius: Math.round((175 + (lv - 1) * 12) * Math.min(1.5, gm)),
        burstDmg: Math.round((165 + (lv - 1) * 52) * atkScale(owner, move)),
        spdBonus: tier >= 1 ? 0.04 : 0,
        dmgRed: tier >= 2 ? 0.05 : 0,
        dmgMul: tier >= 3 ? 1.28 : (tier >= 2 ? 1.12 : 1.05),
      };
    }
    if (mode === 'choji-butterfly-bomb') {
      return {
        cd: Math.max(17.5, (24.5 - (lv - 1) * 0.90) * cm),
        coreR: Math.round((325 + (lv - 1) * 24) * Math.min(1.55, gm)),
        outerR: Math.round((485 + (lv - 1) * 26) * Math.min(1.55, gm)),
        waves: lv >= 4 ? 3 : (lv >= 2 ? 2 : 1),
        dmg: Math.round((2950 + (lv - 1) * 780) * atkScale(owner, move)),
      };
    }
    if (mode === 'choji-super-stomp') {
      return {
        cd: Math.max(5.8, (8.2 - (lv - 1) * 0.45) * cm),
        radius: Math.round((265 + (lv - 1) * 22) * (bGlow ? 1.2 : 1) * Math.min(1.55, gm)),
        slams: Math.min(3, 1 + (qb >= 1 ? 1 : 0) + (lv >= 4 ? 1 : 0)),
        dmg: Math.round((920 + (lv - 1) * 230) * atkScale(owner, move)),
      };
    }
    return { cd: 2, count: 1, dmg: 25 };
  }

  function playSfx(s, name) {
    if (!G.Sfx?.play) return;
    if (s.clock - s.lastSfxAt < 0.24) return;
    s.lastSfxAt = s.clock;
    try { G.Sfx.play(name); } catch (_) {}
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
        if (i !== j && dist(e.x, e.y, list[j].x, list[j].y) <= 130) score += 1;
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function isShattered(s, enemy) {
    const exp = s.shattered.get(enemy);
    return typeof exp === 'number' && exp > s.clock;
  }

  function addCalorie(s, amount) {
    if (!stateLegal(s) || amount <= 0) return;
    const mPill = moveByMode(s.owner, 'choji-three-pills');
    const gainMul = mPill ? (rank(mPill) >= 2 ? 1.25 : 1.15) : 1.0;
    s.calorie = clamp(s.calorie + amount * gainMul, 0, 100);
    if (s.calorie >= 100 && mPill) {
      triggerCalorieOverheat(s, mPill);
    }
  }

  function dealDamage(s, enemy, rawDmg, move, opts = {}) {
    if (!stateLegal(s) || !targetable(enemy) || rawDmg <= 0) return 0;
    const owner = s.owner;
    const boss = isBossEnemy(enemy);
    let dmg = boss ? rawDmg * (opts.bossMul ?? 0.32) : rawDmg;

    // Cross-skill synergy: Shattered foes from Twin Mega Palms take bonus damage
    if (isShattered(s, enemy)) {
      dmg *= opts.shatterHeavy ? (boss ? 1.15 : 1.35) : (boss ? 1.15 : 1.25);
    }

    const critChance = clamp((owner.critChance || 0.08) + (opts.critBonus || 0), 0, 0.85);
    const crit = Math.random() < critChance;
    if (crit) dmg *= 1.6;
    if (boss && opts.bossCapFrac && enemy.maxHp > 0) {
      dmg = Math.min(dmg, Math.max(12, enemy.maxHp * opts.bossCapFrac));
    }
    dmg = Math.max(1, Math.round(dmg));

    const prevHp = Math.max(0, enemy.hp) + Math.max(0, enemy.shield || 0);
    const moveId = move?.id || 'naruto-choji';
    const color = opts.color || (
      move?.digiMode === 'choji-butterfly-bomb' ? '#f472b6'
        : move?.digiMode === 'choji-spiky-tank' ? '#fb923c'
          : move?.digiMode === 'choji-super-stomp' ? '#f97316'
            : move?.digiMode === 'choji-three-pills' ? '#ef4444'
              : '#fde047'
    );
    const dx = opts.kx ?? (enemy.x - owner.x);
    const dy = opts.ky ?? (enemy.y - owner.y);
    const knock = boss ? 0 : (opts.kb ?? 0);
    const eff = crit ? 'crit' : G.Types?.label?.(move?.type || 'fighting');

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

  function setPose(s, kind, aim, ttl = 0.34) {
    s.pose = { kind, aim, age: 0, ttl };
  }

  function magnetAllGems(x, y, r, strength = 1) {
    const gems = G.Drops?.gems || G.Game?.gems;
    if (!Array.isArray(gems)) return;
    for (const g of gems) {
      if (!g || g.collected) continue;
      const d = dist(x, y, g.x, g.y);
      if (d > 8 && d <= r) {
        const pull = Math.min(d, 360 * strength * 0.016);
        g.x += ((x - g.x) / d) * pull;
        g.y += ((y - g.y) / d) * pull;
      }
    }
  }

  function spawnPetals(s, x, y, count, spread = 90) {
    for (let i = 0; i < count; i++) {
      if (s.petals.length >= 48) s.petals.shift();
      const ang = Math.random() * TAU;
      const spd = 35 + Math.random() * 110;
      s.petals.push({
        x: x + (Math.random() - 0.5) * spread,
        y: y + (Math.random() - 0.5) * spread,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        r: 3 + Math.random() * 4.5,
        age: 0, ttl: 0.75 + Math.random() * 0.65,
        hue: Math.random() < 0.5 ? '#f472b6' : '#e879f9',
      });
    }
  }

  // --- Skill 4 Trigger: Calorie Overheat Ring ---
  function triggerCalorieOverheat(s, move) {
    const p = profile(s.owner, move);
    s.calorie = 0;
    s.overloadTimer = 6.0;
    s.bursts.push({ x: s.owner.x, y: s.owner.y, r: p.radius, age: 0, ttl: 0.45, color: '#ef4444', ring: '#fde047', kind: 'calorie' });
    playSfx(s, 'hit');
    const targets = enemiesIn(s.owner.x, s.owner.y, p.radius);
    for (const e of targets) {
      if (!stateLegal(s)) break;
      const ang = Math.atan2(e.y - s.owner.y, e.x - s.owner.x);
      dealDamage(s, e, p.burstDmg, move, {
        bossMul: 0.38, bossCapFrac: 0.10,
        kb: 110, kx: Math.cos(ang), ky: Math.sin(ang),
      });
    }
  }

  // --- Skill 1: Enlarged Kunai Barrage (NinjaToolBounce eligible + Calorie recharge) ---
  function castKunai(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range + 60);
    if (!list.length) { s.cooldowns.kunai = 0.28; return; }
    list.sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    const lead = list[0];
    const baseAng = Math.atan2(lead.y - s.owner.y, lead.x - s.owner.x);
    setPose(s, 'kunai', baseAng, 0.28);

    const spreadStep = p.count > 1 ? 0.19 : 0;
    const startOffset = -((p.count - 1) * spreadStep) * 0.5;
    for (let i = 0; i < p.count; i++) {
      const ang = baseAng + startOffset + i * spreadStep;
      const spd = 560;
      s.kunais.push({
        id: ++serial, move,
        x: s.owner.x + Math.cos(ang) * 18,
        y: s.owner.y + Math.sin(ang) * 18,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        ang, speed: spd,
        width: p.width,
        dmg: p.dmg,
        splashR: p.splashR,
        bouncesLeft: p.bounces,
        age: 0, ttl: p.range / spd + 0.35,
        seen: new Set(),
        trail: [],
      });
    }
    s.cooldowns.kunai = p.cd;
  }

  // --- Skill 2: Spiky Human Boulder (independent bouncing spiky sphere) ---
  function castSpikyTank(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 420);
    if (!list.length) { s.cooldowns.tank = 0.35; return; }
    const cluster = densestCluster(s.owner.x, s.owner.y, 420) || list[0];
    const baseAng = Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x);
    setPose(s, 'tank', baseAng, 0.34);

    for (let k = 0; k < p.count; k++) {
      if (s.tanks.length >= p.maxActive) s.tanks.shift();
      const ang = baseAng + (k === 0 ? 0 : (k % 2 === 1 ? 0.42 : -0.42));
      s.tanks.push({
        id: ++serial, move,
        x: s.owner.x + Math.cos(ang) * 24,
        y: s.owner.y + Math.sin(ang) * 24,
        vx: Math.cos(ang) * p.speed,
        vy: Math.sin(ang) * p.speed,
        speed: p.speed,
        r: p.radius,
        dmg: p.dmg,
        flame: p.flame,
        bouncesLeft: p.bounces,
        spin: 0,
        age: 0, ttl: 4.8,
        scorchCd: 0,
        hitCd: new Map(), // enemy -> nextAllowedClock
        bossDmgMap: new Map(), // boss -> totalDmg dealt by this tank
      });
    }
    s.cooldowns.tank = p.cd;
  }

  // --- Skill 3: Twin Mega Palms (Clap, Herd & Shatter) ---
  function castMegaPalm(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 330);
    if (!cluster) { s.cooldowns.palm = 0.35; return; }
    const tx = cluster.x;
    const ty = cluster.y;
    setPose(s, 'palm', Math.atan2(ty - s.owner.y, tx - s.owner.x), 0.46);

    s.palms.push({
      id: ++serial, move,
      tx, ty, r: p.radius, dmg: p.dmg,
      age: 0, clapAt: 0.24, ttl: 0.56,
      axis: 0, // 0 = horizontal clap, 1 = vertical clap
      clapped: false,
      extraWave: p.extraWave,
    });
    if (p.doubleClap) {
      s.palms.push({
        id: ++serial, move,
        tx, ty, r: Math.round(p.radius * 1.06), dmg: Math.round(p.dmg * 0.72),
        age: -0.24, clapAt: 0.24, ttl: 0.56,
        axis: 1,
        clapped: false,
        extraWave: false,
      });
    }
    s.cooldowns.palm = p.cd;
  }

  // --- Skill 5: Butterfly Bullet Bombing (Signature High-Contrast Screen Clear!) ---
  function castButterflyBomb(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.outerR + 80);
    if (list.length < 2) { s.cooldowns.butterfly = 0.6; return; }
    const cluster = densestCluster(s.owner.x, s.owner.y, p.outerR) || list[0];
    setPose(s, 'butterfly', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.85);
    s.butterflies.push({
      id: ++serial, move,
      tx: cluster.x, ty: cluster.y,
      coreR: p.coreR, outerR: p.outerR,
      dmg: p.dmg,
      wavesTotal: p.waves,
      wavesFired: 0,
      age: 0, windup: 0.38, ttl: 1.45,
      afterglowSet: false,
    });
    spawnPetals(s, s.owner.x, s.owner.y, 18, 120);
    s.cooldowns.butterfly = p.cd;
  }

  // --- Skill 6: Super Expansion: Titan Slam (re-launches Spiky Tanks!) ---
  function castSuperStomp(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 380);
    if (!list.length) { s.cooldowns.stomp = 0.4; return; }
    const cluster = densestCluster(s.owner.x, s.owner.y, 380) || list[0];
    setPose(s, 'stomp', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.5);

    for (let k = 0; k < p.slams; k++) {
      const tgt = k === 0 ? cluster : (list[(k * 4) % list.length] || cluster);
      const tx = tgt.x + (k ? (Math.random() - 0.5) * 44 : 0);
      const ty = tgt.y + (k ? (Math.random() - 0.5) * 44 : 0);
      s.stomps.push({
        id: ++serial, move,
        tx, ty, r: p.radius, dmg: k === 0 ? p.dmg : Math.round(p.dmg * 0.72),
        delay: k * 0.28,
        age: 0, impactAt: 0.35, ttl: 0.92,
        impacted: false,
      });
    }
    s.cooldowns.stomp = p.cd;
  }

  function syncPillPassives(s) {
    const mPill = moveByMode(s.owner, 'choji-three-pills');
    if (!mPill) {
      removePillBuffs(s);
      s.pillTier = 0; s.pillDmgMul = 1; s.pillDmgRed = 0;
      return;
    }
    const p = profile(s.owner, mPill);
    s.pillTier = p.tier;
    s.pillDmgMul = p.dmgMul;
    s.pillDmgRed = p.dmgRed;
    const wantSpd = p.spdBonus;
    if (Math.abs(wantSpd - s.spdApplied) > 1e-4 && Number.isFinite(s.owner.spdMul)) {
      s.owner.spdMul = Math.max(0.2, s.owner.spdMul + (wantSpd - s.spdApplied));
      s.spdApplied = wantSpd;
    }
  }

  function tickKunais(s, dt) {
    for (let i = s.kunais.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const k = s.kunais[i];
      k.age += dt;
      if (k.age >= k.ttl) { s.kunais.splice(i, 1); continue; }

      k.trail.push({ x: k.x, y: k.y });
      if (k.trail.length > 7) k.trail.shift();

      const nx = k.x + k.vx * dt;
      const ny = k.y + k.vy * dt;
      if (G.World?.isWall?.(nx, ny)) {
        s.kunais.splice(i, 1);
        continue;
      }
      k.x = nx; k.y = ny;

      const hitList = enemiesIn(k.x, k.y, k.width * 0.9 + 8);
      let hitEnemy = null;
      for (const e of hitList) {
        if (!k.seen.has(e)) { hitEnemy = e; break; }
      }
      if (hitEnemy) {
        k.seen.add(hitEnemy);
        const dealt = dealDamage(s, hitEnemy, k.dmg, k.move, {
          bossMul: 0.42, kx: k.vx, ky: k.vy, kb: 0,
        });
        if (!stateLegal(s)) return;
        if (dealt > 0) addCalorie(s, 4);

        if (k.splashR > 0) {
          s.bursts.push({ x: hitEnemy.x, y: hitEnemy.y, r: k.splashR, age: 0, ttl: 0.22, color: '#fb923c', ring: '#fde047', kind: 'kunai' });
          for (const se of enemiesIn(hitEnemy.x, hitEnemy.y, k.splashR)) {
            if (!stateLegal(s)) return;
            if (se === hitEnemy) continue;
            dealDamage(s, se, Math.round(k.dmg * 0.55), k.move, { bossMul: 0.25 });
          }
        }

        if (k.bouncesLeft > 0) {
          k.bouncesLeft--;
          const near = enemiesIn(k.x, k.y, 260).filter(e => !k.seen.has(e));
          if (near.length) {
            near.sort((a, b) => dist(k.x, k.y, a.x, a.y) - dist(k.x, k.y, b.x, b.y));
            const nxt = near[0];
            k.ang = Math.atan2(nxt.y - k.y, nxt.x - k.x);
            k.vx = Math.cos(k.ang) * k.speed;
            k.vy = Math.sin(k.ang) * k.speed;
            k.ttl = Math.max(k.ttl, k.age + 0.55);
            continue;
          }
        }
        s.kunais.splice(i, 1);
      }
    }
  }

  function tickTanks(s, dt) {
    for (let i = s.tanks.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const t = s.tanks[i];
      t.age += dt;
      t.spin += dt * (t.flame ? 17 : 12);
      if (t.age >= t.ttl) { s.tanks.splice(i, 1); continue; }

      let nx = t.x + t.vx * dt;
      let ny = t.y + t.vy * dt;
      let bounced = false;
      if (G.World?.isWall?.(nx, t.y)) { t.vx = -t.vx; bounced = true; nx = t.x; }
      if (G.World?.isWall?.(t.x, ny)) { t.vy = -t.vy; bounced = true; ny = t.y; }
      t.x = nx; t.y = ny;

      // Tether bounce: keep Spiky Tank roaring inside the active arena around Choji!
      if (!bounced && dist(s.owner.x, s.owner.y, t.x, t.y) > 360) {
        bounced = true;
      }

      if (bounced) {
        if (t.bouncesLeft <= 0) { s.tanks.splice(i, 1); continue; }
        t.bouncesLeft--;
        const nxt = densestCluster(s.owner.x, s.owner.y, 340);
        const tx = nxt ? nxt.x : s.owner.x;
        const ty = nxt ? nxt.y : s.owner.y;
        const a = Math.atan2(ty - t.y, tx - t.x);
        t.vx = Math.cos(a) * t.speed;
        t.vy = Math.sin(a) * t.speed;
      }

      // Fiery trail scorches when Flame Spiky Tank is active
      if (t.flame) {
        t.scorchCd -= dt;
        if (t.scorchCd <= 0) {
          t.scorchCd = 0.26;
          if (s.scorches.length >= 16) s.scorches.shift();
          s.scorches.push({
            move: t.move, x: t.x, y: t.y, r: Math.round(t.r * 0.72),
            dmg: Math.round(t.dmg * 0.34), age: 0, ttl: 2.5, tickCd: 0.3,
          });
        }
      }

      const targets = enemiesIn(t.x, t.y, t.r);
      let hitCount = 0;
      for (const e of targets) {
        if (!stateLegal(s)) return;
        const nextOk = t.hitCd.get(e) || 0;
        if (s.clock < nextOk) continue;
        const boss = isBossEnemy(e);
        if (boss) {
          const spent = t.bossDmgMap.get(e) || 0;
          const cap = Math.max(30, (e.maxHp || 1000) * 0.14);
          if (spent >= cap) { t.hitCd.set(e, s.clock + 0.4); continue; }
        }
        t.hitCd.set(e, s.clock + (boss ? 0.36 : 0.24));
        const ang = Math.atan2(e.y - t.y, e.x - t.x);
        const dealt = dealDamage(s, e, t.dmg, t.move, {
          bossMul: 0.24, bossCapFrac: 0.045,
          kb: 42, kx: Math.cos(ang), ky: Math.sin(ang),
        });
        if (!stateLegal(s)) return;
        if (boss && dealt > 0) t.bossDmgMap.set(e, (t.bossDmgMap.get(e) || 0) + dealt);
        if (dealt > 0) { addCalorie(s, 3); hitCount++; }
      }

      // Auto-ricochet toward another cluster after crushing a dense pack
      if (hitCount >= 3 && t.bouncesLeft > 0 && t.age > 0.45) {
        const other = enemiesIn(t.x, t.y, 380).find(e => dist(t.x, t.y, e.x, e.y) > t.r + 70);
        if (other) {
          t.bouncesLeft--;
          const a = Math.atan2(other.y - t.y, other.x - t.x);
          t.vx = Math.cos(a) * t.speed;
          t.vy = Math.sin(a) * t.speed;
          s.bursts.push({ x: t.x, y: t.y, r: t.r * 1.15, age: 0, ttl: 0.22, color: t.flame ? '#ef4444' : '#f97316', ring: '#fde047', kind: 'tank' });
        }
      }
    }

    // Tick Flame Spiky Tank scorch patches
    for (let i = s.scorches.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const sc = s.scorches[i];
      sc.age += dt;
      if (sc.age >= sc.ttl) { s.scorches.splice(i, 1); continue; }
      sc.tickCd -= dt;
      if (sc.tickCd <= 0) {
        sc.tickCd = 0.45;
        for (const e of enemiesIn(sc.x, sc.y, sc.r)) {
          if (!stateLegal(s)) return;
          dealDamage(s, e, sc.dmg, sc.move, { bossMul: 0.22 });
        }
      }
    }
  }

  function tickPalms(s, dt) {
    for (let i = s.palms.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const p = s.palms[i];
      p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.ttl) { s.palms.splice(i, 1); continue; }

      if (!p.clapped && p.age >= p.clapAt) {
        p.clapped = true;
        playSfx(s, 'hit');
        s.bursts.push({ x: p.tx, y: p.ty, r: p.r, age: 0, ttl: 0.36, color: '#fb923c', ring: '#fef08a', kind: 'palm' });
        const targets = enemiesIn(p.tx, p.ty, p.r);
        for (const e of targets) {
          if (!stateLegal(s)) return;
          // Herd non-boss foes toward the clap center!
          if (!isBossEnemy(e)) {
            const d = dist(p.tx, p.ty, e.x, e.y);
            if (d > 14) {
              const pull = Math.min(d * 0.58, 72);
              const nx = e.x + ((p.tx - e.x) / d) * pull;
              const ny = e.y + ((p.ty - e.y) / d) * pull;
              if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
            }
          }
          s.shattered.set(e, s.clock + 3.5);
          const dealt = dealDamage(s, e, p.dmg, p.move, {
            bossMul: 0.24, bossCapFrac: 0.09,
          });
          if (!stateLegal(s)) return;
          if (dealt > 0) addCalorie(s, 3);
        }
        if (p.extraWave) {
          const outer = enemiesIn(p.tx, p.ty, p.r * 1.25);
          for (const e of outer) {
            if (!stateLegal(s)) return;
            if (dist(p.tx, p.ty, e.x, e.y) > p.r * 0.85) {
              dealDamage(s, e, Math.round(p.dmg * 0.45), p.move, { bossMul: 0.22 });
            }
          }
        }
      }
    }
  }

  function tickButterflies(s, dt) {
    for (let i = s.butterflies.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const b = s.butterflies[i];
      b.age += dt;

      // Windup suction + wing spread anticipation
      if (b.age < b.windup) {
        const pullFoes = enemiesIn(b.tx, b.ty, b.outerR);
        for (const e of pullFoes) {
          if (isBossEnemy(e)) continue;
          const d = dist(b.tx, b.ty, e.x, e.y);
          if (d > 24) {
            const step = Math.min(d * 0.2, 165 * dt);
            const nx = e.x + ((b.tx - e.x) / d) * step;
            const ny = e.y + ((b.ty - e.y) / d) * step;
            if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
          }
        }
        continue;
      }

      // Trigger wave detonations (1..3 waves depending on rank)
      const waveInterval = 0.24;
      const targetWaves = Math.min(b.wavesTotal, 1 + Math.floor((b.age - b.windup) / waveInterval));
      while (b.wavesFired < targetWaves) {
        const wIdx = b.wavesFired++;
        const frac = b.wavesTotal === 1 ? 1.0 : (wIdx === 0 ? 0.62 : 0.45);
        s.impactFrame = 0.14;
        playSfx(s, 'blast');
        spawnPetals(s, b.tx, b.ty, 16, b.coreR * 0.85);
        s.bursts.push({
          x: b.tx, y: b.ty, r: wIdx === 0 ? b.outerR : b.coreR * 1.15,
          age: 0, ttl: 0.55, color: '#ec4899', ring: '#fdf2f8', kind: 'butterfly',
        });

        const targets = enemiesIn(b.tx, b.ty, b.outerR);
        for (const e of targets) {
          if (!stateLegal(s)) return;
          const d = dist(b.tx, b.ty, e.x, e.y);
          const inCore = d <= b.coreR;
          const raw = Math.round(b.dmg * frac * (inCore ? 1.0 : 0.72));
          const hadShatter = isShattered(s, e);
          const ang = Math.atan2(e.y - b.ty, e.x - b.tx);
          dealDamage(s, e, raw, b.move, {
            bossMul: 0.14, bossCapFrac: 0.14 / b.wavesTotal,
            shatterHeavy: true, critBonus: 0.22,
            kb: 155, kx: Math.cos(ang), ky: Math.sin(ang),
          });
          if (!stateLegal(s)) return;
          // Cross-skill synergy: Shattered targets chain a secondary pink shockwave!
          if (hadShatter && wIdx === 0) {
            s.bursts.push({ x: e.x, y: e.y, r: 85, age: 0, ttl: 0.26, color: '#f472b6', ring: '#fef08a', kind: 'chain' });
            for (const ce of enemiesIn(e.x, e.y, 85)) {
              if (!stateLegal(s)) return;
              if (ce === e) continue;
              dealDamage(s, ce, Math.round(raw * 0.28), b.move, { bossMul: 0.14, bossCapFrac: 0.05 });
            }
          }
        }
        // Magnetize arena gems on Butterfly Bomb!
        magnetAllGems(s.owner.x, s.owner.y, 560, 4.5);
      }

      if (!b.afterglowSet && b.wavesFired >= 1) {
        b.afterglowSet = true;
        s.butterflyTimer = 5.0;
      }

      if (b.age >= b.ttl) s.butterflies.splice(i, 1);
    }
  }

  function tickStomps(s, dt) {
    for (let i = s.stomps.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const st = s.stomps[i];
      if (st.delay > 0) { st.delay -= dt; continue; }
      st.age += dt;
      if (st.age >= st.ttl) { s.stomps.splice(i, 1); continue; }

      if (!st.impacted && st.age >= st.impactAt) {
        st.impacted = true;
        s.impactFrame = 0.08;
        playSfx(s, 'hit');
        s.bursts.push({ x: st.tx, y: st.ty, r: st.r, age: 0, ttl: 0.48, color: '#ea580c', ring: '#fde047', kind: 'stomp' });
        const targets = enemiesIn(st.tx, st.ty, st.r);
        for (const e of targets) {
          if (!stateLegal(s)) return;
          const ang = Math.atan2(e.y - st.ty, e.x - st.tx);
          const dealt = dealDamage(s, e, st.dmg, st.move, {
            bossMul: 0.22, bossCapFrac: 0.12,
            shatterHeavy: true, kb: 135, kx: Math.cos(ang), ky: Math.sin(ang),
          });
          if (!stateLegal(s)) return;
          if (dealt > 0) addCalorie(s, 3);
        }

        // Cross-skill synergy 4: Titan Slam shockwave re-launches nearby Spiky Tanks!
        for (const t of s.tanks) {
          if (dist(st.tx, st.ty, t.x, t.y) <= st.r + t.r + 50) {
            t.bouncesLeft = Math.min(6, t.bouncesLeft + 2);
            t.ttl = Math.max(t.ttl, t.age + 2.4);
            t.flame = true;
            const nxt = densestCluster(t.x, t.y, 420);
            if (nxt) {
              const a = Math.atan2(nxt.y - t.y, nxt.x - t.x);
              t.vx = Math.cos(a) * t.speed * 1.18;
              t.vy = Math.sin(a) * t.speed * 1.18;
            }
          }
        }
      }
    }
  }

  function tickActor(owner, dt) {
    if (!valid(owner) || !(dt > 0)) return;
    const s = stateFor(owner);
    if (!stateLegal(s)) return;

    s.clock += dt;
    const moved = Math.hypot(owner.x - s.prevX, owner.y - s.prevY);
    s.moving = moved > 0.35;
    s.prevX = owner.x; s.prevY = owner.y;

    if (s.pose) {
      s.pose.age += dt;
      if (s.pose.age >= s.pose.ttl) s.pose = null;
    }
    if (s.overloadTimer > 0) s.overloadTimer = Math.max(0, s.overloadTimer - dt);
    if (s.butterflyTimer > 0) {
      s.butterflyTimer = Math.max(0, s.butterflyTimer - dt);
      if (Math.random() < dt * 7) spawnPetals(s, owner.x, owner.y - 16, 1, 32);
    }
    if (s.impactFrame > 0) s.impactFrame = Math.max(0, s.impactFrame - dt);

    syncPillPassives(s);

    // Tick cooldowns & auto-cast all unlocked passive skills
    const mKunai = moveByMode(owner, 'choji-kunai');
    if (mKunai) {
      s.cooldowns.kunai -= dt;
      if (s.cooldowns.kunai <= 0) castKunai(s, mKunai);
    }
    const mTank = moveByMode(owner, 'choji-spiky-tank');
    if (mTank) {
      s.cooldowns.tank -= dt;
      if (s.cooldowns.tank <= 0) castSpikyTank(s, mTank);
    }
    const mPalm = moveByMode(owner, 'choji-mega-palm');
    if (mPalm) {
      s.cooldowns.palm -= dt;
      if (s.cooldowns.palm <= 0) castMegaPalm(s, mPalm);
    }
    const mButt = moveByMode(owner, 'choji-butterfly-bomb');
    if (mButt) {
      s.cooldowns.butterfly -= dt;
      if (s.cooldowns.butterfly <= 0) castButterflyBomb(s, mButt);
    }
    const mStomp = moveByMode(owner, 'choji-super-stomp');
    if (mStomp) {
      s.cooldowns.stomp -= dt;
      if (s.cooldowns.stomp <= 0) castSuperStomp(s, mStomp);
    }

    tickKunais(s, dt);
    tickTanks(s, dt);
    tickPalms(s, dt);
    tickButterflies(s, dt);
    tickStomps(s, dt);

    for (let i = s.petals.length - 1; i >= 0; i--) {
      const pt = s.petals[i];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96; pt.vy *= 0.96;
      if (pt.age >= pt.ttl) s.petals.splice(i, 1);
    }
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      const b = s.bursts[i];
      b.age += dt;
      if (b.age >= b.ttl) s.bursts.splice(i, 1);
    }
  }

  // --- Layered 2.5D Rendering (Read-Only) ---
  function drawButterflyWings(ctx, x, y, scale, alpha, pulse) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    const flap = Math.sin(pulse * 7.5) * 0.14;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(flap);
      // Upper giant wing
      const g1 = ctx.createRadialGradient(26 * scale, -18 * scale, 4, 52 * scale, -26 * scale, 82 * scale);
      g1.addColorStop(0, 'rgba(253, 242, 248, 0.92)');
      g1.addColorStop(0.35, 'rgba(244, 114, 182, 0.78)');
      g1.addColorStop(0.75, 'rgba(219, 39, 119, 0.48)');
      g1.addColorStop(1, 'rgba(190, 24, 93, 0)');
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.moveTo(4 * scale, -6 * scale);
      ctx.bezierCurveTo(38 * scale, -74 * scale, 118 * scale, -64 * scale, 108 * scale, -10 * scale);
      ctx.bezierCurveTo(100 * scale, 16 * scale, 42 * scale, 14 * scale, 4 * scale, 2 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 228, 242, 0.85)';
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.stroke();

      // Lower wing
      const g2 = ctx.createRadialGradient(22 * scale, 16 * scale, 3, 44 * scale, 28 * scale, 58 * scale);
      g2.addColorStop(0, 'rgba(252, 231, 243, 0.86)');
      g2.addColorStop(0.45, 'rgba(232, 121, 249, 0.65)');
      g2.addColorStop(1, 'rgba(162, 28, 175, 0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(4 * scale, 4 * scale);
      ctx.bezierCurveTo(56 * scale, 6 * scale, 82 * scale, 42 * scale, 52 * scale, 58 * scale);
      ctx.bezierCurveTo(28 * scale, 68 * scale, 10 * scale, 36 * scale, 4 * scale, 12 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawGround(ctx, s) {
    const owner = s.owner;

    // 1. Three Colored Pills Calorie Ring under Choji
    if (s.pillTier > 0 || s.calorie > 0) {
      const frac = clamp(s.calorie / 100, 0, 1);
      const tierCol = s.overloadTimer > 0 ? '#ef4444' : (s.pillTier >= 3 ? '#f43f5e' : s.pillTier >= 2 ? '#eab308' : '#22c55e');
      ctx.save();
      ctx.translate(owner.x, owner.y + 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 18, 0, 0, TAU);
      ctx.stroke();
      if (frac > 0.02 || s.overloadTimer > 0) {
        ctx.strokeStyle = tierCol;
        ctx.lineWidth = s.overloadTimer > 0 ? 4.4 : 3.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 18, 0, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * (s.overloadTimer > 0 ? 1 : frac));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Fiery Scorch Patches from Flame Spiky Tank
    for (const sc of s.scorches) {
      const a = clamp(1 - sc.age / sc.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.45;
      const g = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.r);
      g.addColorStop(0, '#fde047');
      g.addColorStop(0.5, '#ef4444');
      g.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sc.x, sc.y, sc.r, sc.r * 0.68, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 3. Titan Slam Ground Shadows & Cracks
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      ctx.save();
      if (!st.impacted) {
        const p = clamp(st.age / st.impactAt, 0, 1);
        ctx.fillStyle = 'rgba(24, 12, 8, 0.36)';
        ctx.beginPath();
        ctx.ellipse(st.tx, st.ty, st.r * (0.45 + 0.55 * p), st.r * 0.58 * (0.45 + 0.55 * p), 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(st.tx, st.ty, st.r, st.r * 0.62, 0, 0, TAU);
        ctx.stroke();
      } else {
        const fade = clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1);
        ctx.globalAlpha = fade * 0.82;
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3.2;
        for (let k = 0; k < 8; k++) {
          const ang = (k * TAU) / 8 + 0.2;
          ctx.beginPath();
          ctx.moveTo(st.tx, st.ty);
          ctx.lineTo(st.tx + Math.cos(ang) * st.r * 0.92, st.ty + Math.sin(ang) * st.r * 0.62);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 4. Butterfly Windup Ground Seal
    for (const b of s.butterflies) {
      const fade = clamp(1 - b.age / b.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = fade * 0.55;
      const g = ctx.createRadialGradient(b.tx, b.ty, 10, b.tx, b.ty, b.outerR);
      g.addColorStop(0, 'rgba(244, 114, 182, 0.55)');
      g.addColorStop(0.6, 'rgba(219, 39, 119, 0.22)');
      g.addColorStop(1, 'rgba(219, 39, 119, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.tx, b.ty, b.outerR, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Butterfly Chakra Wings behind/around Choji during Windup or 5s Butterfly Afterglow
    const activeButt = s.butterflies.find(b => b.age < b.windup + 0.45);
    if (activeButt) {
      const p = clamp(activeButt.age / activeButt.windup, 0, 1);
      drawButterflyWings(ctx, owner.x, owner.y - 28, 0.85 + p * 1.15, 0.92, s.clock);
    } else if (s.butterflyTimer > 0) {
      const a = clamp(s.butterflyTimer / 1.2, 0, 0.78);
      drawButterflyWings(ctx, owner.x, owner.y - 26, 0.82, a, s.clock);
    }

    // 2. Enlarged Kunai Barrage
    for (const k of s.kunais) {
      ctx.save();
      if (k.trail.length > 1) {
        ctx.strokeStyle = s.butterflyTimer > 0 ? 'rgba(244, 114, 182, 0.62)' : 'rgba(251, 146, 60, 0.55)';
        ctx.lineWidth = Math.max(3, k.width * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(k.trail[0].x, k.trail[0].y);
        for (let j = 1; j < k.trail.length; j++) ctx.lineTo(k.trail[j].x, k.trail[j].y);
        ctx.lineTo(k.x, k.y);
        ctx.stroke();
      }
      ctx.translate(k.x, k.y);
      ctx.rotate(k.ang);
      const sz = Math.max(10, k.width * 0.85);
      // Heavy expanded iron kunai blade
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sz * 1.45, 0);
      ctx.lineTo(-sz * 0.3, -sz * 0.52);
      ctx.lineTo(-sz * 0.65, 0);
      ctx.lineTo(-sz * 0.3, sz * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Red cloth handle + ring
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-sz * 1.25, -sz * 0.16, sz * 0.65, sz * 0.32);
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(-sz * 1.4, 0, sz * 0.22, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Spiky Human Boulder (肉彈針戰車)
    for (const t of s.tanks) {
      ctx.save();
      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + t.r * 0.72, t.r * 0.85, t.r * 0.34, 0, 0, TAU);
      ctx.fill();

      ctx.translate(t.x, t.y);
      ctx.rotate(t.spin);

      // Outer kunai spikes ring
      const spikes = 12;
      ctx.fillStyle = t.flame ? '#fef08a' : '#e2e8f0';
      ctx.strokeStyle = t.flame ? '#dc2626' : '#334155';
      ctx.lineWidth = 1.8;
      for (let k = 0; k < spikes; k++) {
        const a = (k * TAU) / spikes;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(t.r * 0.85, -5);
        ctx.lineTo(t.r * 1.24, 0);
        ctx.lineTo(t.r * 0.85, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Main 2.5D shaded red armor boulder sphere
      const g = ctx.createRadialGradient(-t.r * 0.3, -t.r * 0.3, t.r * 0.12, 0, 0, t.r);
      if (t.flame) {
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.42, '#f97316');
        g.addColorStop(0.85, '#b91c1c');
        g.addColorStop(1, '#7f1d1d');
      } else {
        g.addColorStop(0, '#fca5a5');
        g.addColorStop(0.45, '#dc2626');
        g.addColorStop(0.88, '#7f1d1d');
        g.addColorStop(1, '#450a0a');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, t.r * 0.92, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // White scarf + brown hair spin bands
      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, t.r * 0.56, 0.2, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, t.r * 0.56, Math.PI + 0.2, Math.PI + 2.2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Twin Mega Palms (部分倍化・雙巨掌拍擊)
    for (const p of s.palms) {
      if (p.age < 0) continue;
      const t = clamp(p.age / p.clapAt, 0, 1);
      const fade = p.age > p.clapAt ? clamp(1 - (p.age - p.clapAt) / (p.ttl - p.clapAt), 0, 1) : 1;
      const gap = (1 - t * t) * p.r * 0.95;
      const palmR = Math.max(36, p.r * 0.36);

      ctx.save();
      ctx.translate(p.tx, p.ty);
      if (p.axis === 1) ctx.rotate(Math.PI * 0.5);
      ctx.globalAlpha = fade * 0.92;
      for (const side of [-1, 1]) {
        const px = side * (gap + palmR * 0.42);
        const g = ctx.createRadialGradient(px, -6, 6, px, 0, palmR);
        g.addColorStop(0, '#fed7aa');
        g.addColorStop(0.65, '#fb923c');
        g.addColorStop(1, '#c2410c');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, 0, palmR * 0.72, palmR, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        // Red wrist armor band
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(px + side * palmR * 0.45 - 8, -palmR * 0.48, 16, palmR * 0.96);
      }
      ctx.restore();
    }

    // 5. Titan Slam Giant Fist descending
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      const p = clamp(st.age / st.impactAt, 0, 1);
      const fade = st.impacted ? clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1) : 1;
      const dropY = st.impacted ? 0 : (1 - p * p) * 210;
      const fistR = st.r * 0.48;
      ctx.save();
      ctx.globalAlpha = fade * 0.94;
      const g = ctx.createRadialGradient(st.tx - 10, st.ty - dropY - 12, 8, st.tx, st.ty - dropY, fistR);
      g.addColorStop(0, '#ffedd5');
      g.addColorStop(0.55, '#fb923c');
      g.addColorStop(1, '#9a3412');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(st.tx, st.ty - dropY, fistR, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6. Burst Rings & Shockwaves
    for (const b of s.bursts) {
      const p = clamp(b.age / b.ttl, 0, 1);
      const rad = b.r * (0.28 + 0.78 * p);
      ctx.save();
      ctx.globalAlpha = (1 - p) * (b.kind === 'butterfly' ? 0.92 : 0.76);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.kind === 'butterfly' ? 12 * (1 - p * 0.6) : 5.5 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(b.x, b.y, rad, 0, TAU);
      ctx.stroke();
      if (b.ring) {
        ctx.strokeStyle = b.ring;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad * 0.86, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Butterfly Chakra Petals
    for (const pt of s.petals) {
      const a = clamp(1 - pt.age / pt.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = pt.hue;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.r, pt.r * 0.6, pt.age * 4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 8. Brief Anime Impact Speed Lines
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.2, 0, 0.52);
      ctx.strokeStyle = '#fdf2f8';
      ctx.lineWidth = 3;
      for (let k = 0; k < 16; k++) {
        const a = (k * TAU) / 16 + s.clock * 7;
        ctx.beginPath();
        ctx.moveTo(owner.x + Math.cos(a) * 68, owner.y + Math.sin(a) * 68);
        ctx.lineTo(owner.x + Math.cos(a) * 245, owner.y + Math.sin(a) * 245);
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

  C.clearFields = function (...args) { clear(); return prevClear.apply(this, args); };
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
    G.JujutsuGrowth.registerQuantityConsumer('choji-kunai', (player, move) => ({ 巨苦無數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-spiky-tank', (player, move) => ({ 肉彈戰車數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-mega-palm', (player, move) => ({ 巨掌半徑: profile(player, move).radius }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-butterfly-bomb', (player, move) => ({ 蝶彈波數: profile(player, move).waves }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-super-stomp', (player, move) => ({ 泰山重壓數: profile(player, move).slams }));
  }

  // Three Colored Pills damage reduction + Lv.5 Chili Pill lethal save!
  if (G.Player?.prototype?.hurt) {
    const origHurt = G.Player.prototype.hurt;
    G.Player.prototype.hurt = function (dmg, ...rest) {
      const s = stateFor(this);
      if (s) {
        if (s.clock < s.invulnUntil) return;
        const reduced = s.pillDmgRed > 0 ? Math.max(1, Math.round(dmg * (1 - s.pillDmgRed))) : dmg;
        const mPill = moveByMode(this, 'choji-three-pills');
        if (mPill && !s.saveUsed && rank(mPill) >= 5 && this.hp - reduced <= 0) {
          s.saveUsed = true;
          s.invulnUntil = s.clock + 2.2;
          s.butterflyTimer = 5.0;
          s.overloadTimer = 6.0;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.40));
          s.impactFrame = 0.16;
          spawnPetals(s, this.x, this.y, 24, 140);
          s.bursts.push({ x: this.x, y: this.y, r: 240, age: 0, ttl: 0.5, color: '#ec4899', ring: '#fde047', kind: 'butterfly' });
          for (const e of enemiesIn(this.x, this.y, 240)) {
            if (!stateLegal(s)) break;
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            dealDamage(s, e, 220, mPill, { bossMul: 0.25, kb: 170, kx: Math.cos(ang), ky: Math.sin(ang) });
          }
          return;
        }
        return origHurt.call(this, reduced, ...rest);
      }
      return origHurt.call(this, dmg, ...rest);
    };
  }

  G.NarutoChoji = {
    dex: DEX, MODES, supports, profile, stateFor, clear,
    activeFor: owner => stateFor(owner)?.pose || null,
    statusFor: (owner, move) => {
      const s = stateFor(owner);
      if (!s) return null;
      if (move?.digiMode === 'choji-three-pills') {
        const tierLabel = s.overloadTimer > 0 ? '高熱過載' : `熱量${Math.round(s.calorie)}%`;
        return { label: tierLabel, fraction: clamp(s.calorie / 100, 0, 1) };
      }
      const cdMap = {
        'choji-kunai': 'kunai',
        'choji-spiky-tank': 'tank',
        'choji-mega-palm': 'palm',
        'choji-butterfly-bomb': 'butterfly',
        'choji-super-stomp': 'stomp',
      };
      const cdKey = cdMap[move?.digiMode];
      if (cdKey) {
        const rem = Math.max(0, s.cooldowns[cdKey] || 0);
        const cd = profile(owner, move).cd || 5;
        return { label: rem > 0.05 ? rem.toFixed(1) + 's' : '就緒', fraction: clamp(rem / cd, 0, 1) };
      }
      return { label: '倍化術', fraction: 0 };
    },
  };
})();
