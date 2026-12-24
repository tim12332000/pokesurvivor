/* Choji Akimichi (dex 30027) v2 — Authentic Anime Story & Iconic Scene Rework.
 *
 * Every skill is reworked from its iconic Naruto / Shippuden anime episodes & story beats,
 * with all 6 skills passive:true auto-cast (never occupying selectable active slots):
 *   Lv.1 naruto-choji           (choji-kunai)          : 部分倍化・碎岩怒拳 (Ep.56 & Ep.114 Last-Chip Smash! Expanding giant arm punch + bouncing shattered rock shards, NinjaToolBounce eligible + hits Tanks!)
 *   Lv.2 naruto-choji-tank      (choji-spiky-tank)     : 肉彈針戰車・父子雙戰車 (Ep.49, 112-113, Ship.159! 3-stage evolution + ground trench + Choza Double Tank cross-clash, Walk 100% safe!)
 *   Lv.4 naruto-choji-palm      (choji-mega-palm)      : 部分倍化・超張手 (Ship.86, 159, 276! 5-finger manga giant palms + blue-white pressure veins + "CLAP!" cross shockwave + visible Shatter marks!)
 *   Lv.5 naruto-choji-pills     (choji-three-pills)    : 秋道三色秘藥 (Ep.113-114! Orbiting Spinach/Curry/Chili pill spheres + tier-colored swallow beam + burning calorie flames + Lv.5 Chili Pill 24% HP high-tension butterfly save!)
 *   Lv.6 naruto-choji-butterfly (choji-butterfly-bomb) : 蝶彈爆擊・破繭蝶化 (Ep.114 & Ship.273-274! Cocoon windup + left-fist condensed chakra orb + dual-vein glowing wings + butterfly crater + 72-petal light rain!)
 *   Lv.8 naruto-choji-stomp     (choji-super-stomp)    : 超倍化・蝶翼巨人降臨 (Ship.276-277 Gedo Statue! Giant butterfly titan shadow + twin red-armored fists + Choza father-son combo slam + jagged fissure canyon + flying rocks!)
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
        cooldowns: { kunai: 0.3, tank: 1.3, palm: 2.5, butterfly: 4.0, stomp: 3.6 },
        pose: null,
        punchCount: 0,           // Tracks every 4th punch for "Last Chip Smash" rage!
        calorie: 0,              // 0..100 Calorie heat gauge
        overloadTimer: 0,        // 6s Overheat mode from Three Colored Pills
        overloadTier: 1,         // Tier color of active overheat
        butterflyTimer: 0,       // 5s Butterfly Afterglow
        pillTier: 0,             // 1: Spinach, 2: Curry, 3: Chili
        pillDmgMul: 1,
        pillDmgRed: 0,
        spdApplied: 0,
        saveUsed: false,
        invulnUntil: 0,
        lastSfxAt: 0,
        punches: [],             // Lv.1 Expanding Giant Arm punches
        kunais: [],              // Lv.1 Bouncing shattered rock shards (NinjaToolBounce eligible)
        tanks: [],               // Lv.2 Spiky Human Boulder & Choza Double Tank
        tankClashCd: new Map(),  // Pair key -> next clash clock
        scorches: [],            // Fiery trail scorches from Stage 3 Flame Spiky Tank
        palms: [],               // Lv.4 Five-Finger Super Open Hand Slap
        shattered: new WeakMap(),// enemy -> expiry clock
        shatterList: [],         // Visual tracking list (capped at 32)
        pillBeams: [],           // Lv.5 Pill swallow sky beams & guardian auras
        butterflies: [],         // Lv.6 Butterfly Bullet Bombing sequences
        stomps: [],              // Lv.8 Super Expansion: Butterfly Titan & Choza Slam
        petals: [],              // Butterfly chakra scales/petals (capped at 72)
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
    const over = (s?.overloadTimer || 0) > 0;

    if (mode === 'choji-kunai') {
      // Lv.1 部分倍化・碎岩怒拳 (Last-Chip Smash + Bouncing Rock Shards)
      const bounces = 2 + Math.floor(lv / 2) + (G.NinjaToolBounce?.count ? G.NinjaToolBounce.count(owner) : 0);
      return {
        cd: Math.max(0.95, (1.48 - (lv - 1) * 0.10) * cm),
        shards: Math.min(6, 2 + Math.floor((lv + 1) / 2) + Math.floor(qb / 2)),
        bounces: Math.min(7, bounces),
        punchDmg: Math.round((46 + (lv - 1) * 14) * atkScale(owner, move) * (bGlow ? 1.22 : 1)),
        shardDmg: Math.round((34 + (lv - 1) * 10) * atkScale(owner, move) * (bGlow ? 1.2 : 1)),
        punchLen: Math.round((155 + lv * 14) * (bGlow ? 1.35 : 1) * Math.min(1.45, gm)),
        punchW: Math.round((34 + lv * 4) * (bGlow ? 1.4 : 1) * Math.min(1.45, gm)),
        range: Math.round(370 + lv * 18),
        splashR: lv >= 4 ? Math.round(52 * gm) : 0,
      };
    }
    if (mode === 'choji-spiky-tank') {
      // Lv.2 肉彈針戰車・父子雙戰車 (3-stage evolution)
      const stage = (over || (s?.pillTier || 0) >= 3 || bGlow) ? 3
        : (lv >= 3 || (s?.pillTier || 0) >= 2 || (s?.calorie || 0) >= 50) ? 2 : 1;
      const stageRadMul = stage === 3 ? 1.22 : stage === 2 ? 1.12 : 1.0;
      return {
        cd: Math.max(4.4, (6.5 - (lv - 1) * 0.35) * cm),
        count: Math.min(3, 1 + Math.floor(lv / 3) + Math.floor(qb / 2)),
        doubleChoza: lv >= 4 || over,
        maxActive: isSelfClone(owner) ? 2 : 4,
        radius: Math.round((46 + (lv - 1) * 5.5) * stageRadMul * Math.min(1.5, gm)),
        bounces: Math.min(7, 3 + Math.floor(lv / 2) + (stage >= 2 ? 1 : 0)),
        speed: Math.round((340 + lv * 18) * (stage === 3 ? 1.26 : stage === 2 ? 1.1 : 1)),
        dmg: Math.round((86 + (lv - 1) * 24) * atkScale(owner, move) * (stage === 3 ? 1.32 : stage === 2 ? 1.12 : 1)),
        stage,
        flame: stage === 3,
      };
    }
    if (mode === 'choji-mega-palm') {
      // Lv.4 部分倍化・超張手 (5-Finger Manga Palms)
      return {
        cd: Math.max(4.2, (7.0 - (lv - 1) * 0.40) * cm * (over ? 0.80 : 1)),
        radius: Math.round((168 + (lv - 1) * 16) * (bGlow ? 1.28 : 1) * Math.min(1.55, gm)),
        dmg: Math.round((175 + (lv - 1) * 48) * atkScale(owner, move)),
        doubleClap: lv >= 4,
        extraWave: qb >= 1,
        pullMax: (s?.pillTier || 0) >= 2 ? 105 : 74,
        shatterDur: bGlow ? 4.5 : 3.5,
      };
    }
    if (mode === 'choji-three-pills') {
      // Lv.5 秋道三色秘藥 (Spinach -> Curry -> Chili)
      const tier = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      return {
        cd: 0,
        tier,
        radius: Math.round((180 + (lv - 1) * 14) * Math.min(1.5, gm)),
        burstDmg: Math.round((170 + (lv - 1) * 52) * atkScale(owner, move)),
        spdBonus: tier >= 1 ? 0.04 : 0,
        dmgRed: tier >= 2 ? 0.05 : 0,
        dmgMul: tier >= 3 ? 1.28 : (tier >= 2 ? 1.12 : 1.05),
      };
    }
    if (mode === 'choji-butterfly-bomb') {
      // Lv.6 蝶彈爆擊・破繭蝶化 (Signature High-Contrast Screen Clear!)
      const redPillBoost = over ? 1.22 : 1.0;
      const radBoost = over ? 1.12 : 1.0;
      return {
        cd: Math.max(15.5, (21.5 - (lv - 1) * 0.85) * cm),
        coreR: Math.round((330 + (lv - 1) * 24) * radBoost * Math.min(1.55, gm)),
        outerR: Math.round((490 + (lv - 1) * 26) * radBoost * Math.min(1.55, gm)),
        waves: lv >= 3 ? 3 : 2,
        dmg: Math.round((2750 + (lv - 1) * 720) * atkScale(owner, move) * redPillBoost),
      };
    }
    if (mode === 'choji-super-stomp') {
      // Lv.8 超倍化・蝶翼巨人降臨 (Gedo Statue Father-Son Titan Slam!)
      return {
        cd: Math.max(6.4, (9.2 - (lv - 1) * 0.48) * cm),
        radius: Math.round((250 + (lv - 1) * 20) * (bGlow ? 1.2 : 1) * Math.min(1.55, gm)),
        slams: Math.min(3, 1 + (qb >= 1 ? 1 : 0) + (lv >= 4 || bGlow ? 1 : 0)),
        dmg: Math.round((780 + (lv - 1) * 200) * atkScale(owner, move)),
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
        if (i !== j && dist(e.x, e.y, list[j].x, list[j].y) <= 135) score += 1;
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function isShattered(s, enemy) {
    const exp = s.shattered.get(enemy);
    return typeof exp === 'number' && exp > s.clock;
  }

  function markShattered(s, enemy, dur) {
    const exp = s.clock + dur;
    s.shattered.set(enemy, exp);
    if (!s.shatterList.includes(enemy)) {
      if (s.shatterList.length >= 32) s.shatterList.shift();
      s.shatterList.push(enemy);
    }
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
    let dmg = boss ? rawDmg * (opts.bossMul ?? 0.28) : rawDmg;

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
      if (s.petals.length >= 72) s.petals.shift();
      const ang = Math.random() * TAU;
      const spd = 38 + Math.random() * 125;
      s.petals.push({
        x: x + (Math.random() - 0.5) * spread,
        y: y + (Math.random() - 0.5) * spread,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 26,
        r: 3 + Math.random() * 4.8,
        age: 0, ttl: 0.78 + Math.random() * 0.72,
        hue: Math.random() < 0.45 ? '#f472b6' : (Math.random() < 0.5 ? '#e879f9' : '#fdf2f8'),
        star: Math.random() < 0.35,
      });
    }
  }

  // --- Skill 4 Trigger: Three Colored Pills Swallow Beam + Tier Overheat Ring ---
  function triggerCalorieOverheat(s, move) {
    const p = profile(s.owner, move);
    s.calorie = 0;
    s.overloadTimer = 6.0;
    s.overloadTier = p.tier;
    const colMain = p.tier >= 3 ? '#ef4444' : p.tier === 2 ? '#eab308' : '#22c55e';
    const colCore = p.tier >= 3 ? '#f472b6' : p.tier === 2 ? '#fef08a' : '#bbf7d0';
    s.pillBeams.push({
      x: s.owner.x, y: s.owner.y,
      color: colMain, core: colCore, tier: p.tier,
      age: 0, ttl: 0.44, guardian: false,
    });
    s.bursts.push({ x: s.owner.x, y: s.owner.y, r: p.radius, age: 0, ttl: 0.48, color: colMain, ring: colCore, kind: 'calorie' });
    playSfx(s, 'hit');
    const targets = enemiesIn(s.owner.x, s.owner.y, p.radius);
    for (const e of targets) {
      if (!stateLegal(s)) break;
      const ang = Math.atan2(e.y - s.owner.y, e.x - s.owner.x);
      dealDamage(s, e, p.burstDmg, move, {
        bossMul: 0.30, bossCapFrac: 0.08,
        kb: 95, kx: Math.cos(ang), ky: Math.sin(ang),
      });
    }
  }

  // --- Skill 1: Partial Multi-Size: Last-Chip Smash (Expanding Giant Arm Punch + Bouncing Rock Shards) ---
  function spawnRockShards(s, move, p, ox, oy, baseAng, count, rage) {
    const spreadStep = count > 1 ? 0.24 : 0;
    const startOffset = -((count - 1) * spreadStep) * 0.5;
    for (let i = 0; i < count; i++) {
      const ang = baseAng + startOffset + i * spreadStep;
      const spd = 540;
      s.kunais.push({
        id: ++serial, move,
        x: ox, y: oy,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        ang, spin: Math.random() * TAU, speed: spd,
        width: Math.round(13 + (rage ? 3 : 0)),
        dmg: Math.round(p.shardDmg * (rage ? 1.2 : 1)),
        splashR: p.splashR,
        bouncesLeft: p.bounces,
        rage,
        age: 0, ttl: p.range / spd + 0.35,
        seen: new Set(),
        trail: [],
      });
    }
  }

  function castKunai(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range + 40);
    if (!list.length) { s.cooldowns.kunai = 0.25; return; }
    list.sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    const lead = list[0];
    const baseAng = Math.atan2(lead.y - s.owner.y, lead.x - s.owner.x);
    setPose(s, 'kunai', baseAng, 0.28);

    s.punchCount = (s.punchCount + 1) % 4;
    const rage = s.punchCount === 0 || s.calorie >= 80;
    const bGlow = s.butterflyTimer > 0;
    const punchLen = Math.round(p.punchLen * (rage ? 1.15 : 1));
    const punchW = Math.round(p.punchW * (rage ? 1.22 : 1));
    const punchDmg = Math.round(p.punchDmg * (rage ? 1.25 : 1));

    // Visual expanding giant arm punch (never locks player walk!)
    s.punches.push({
      id: ++serial, move,
      ox: s.owner.x, oy: s.owner.y,
      ang: baseAng, len: punchLen, w: punchW,
      rage, bGlow, flame: s.overloadTimer > 0,
      age: 0, hitAt: 0.09, ttl: 0.28,
      hitDone: false,
      dmg: punchDmg, p,
    });
    s.cooldowns.kunai = p.cd;
  }

  // --- Skill 2: Spiky Human Boulder & Choza Double Tank ---
  function spawnOneTank(s, move, p, ang, isChoza) {
    if (s.tanks.length >= p.maxActive) s.tanks.shift();
    s.tanks.push({
      id: ++serial, move,
      x: s.owner.x + Math.cos(ang) * 26,
      y: s.owner.y + Math.sin(ang) * 26,
      vx: Math.cos(ang) * p.speed,
      vy: Math.sin(ang) * p.speed,
      speed: p.speed,
      r: isChoza ? Math.round(p.radius * 1.06) : p.radius,
      dmg: isChoza ? Math.round(p.dmg * 0.85) : p.dmg,
      stage: p.stage,
      flame: p.flame,
      isChoza,
      bouncesLeft: p.bounces,
      spin: 0,
      age: 0, ttl: 5.0,
      scorchCd: 0,
      history: [],
      hitCd: new Map(),
      bossDmgMap: new Map(),
    });
  }

  function castSpikyTank(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 420);
    if (!list.length) { s.cooldowns.tank = 0.35; return; }
    const cluster = densestCluster(s.owner.x, s.owner.y, 420) || list[0];
    const baseAng = Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x);
    setPose(s, 'tank', baseAng, 0.34);

    if (p.doubleChoza) {
      // Father-Son Double Human Bullet Tank converging from symmetric angles!
      spawnOneTank(s, move, p, baseAng - 0.28, false);
      spawnOneTank(s, move, p, baseAng + 0.28, true);
    } else {
      for (let k = 0; k < p.count; k++) {
        const ang = baseAng + (k === 0 ? 0 : (k % 2 === 1 ? 0.40 : -0.40));
        spawnOneTank(s, move, p, ang, false);
      }
    }
    s.cooldowns.tank = p.cd;
  }

  // --- Skill 3: Partial Multi-Size: Super Open Hand Slap (5-Finger Manga Giant Palms) ---
  function castMegaPalm(s, move) {
    const p = profile(s.owner, move);
    const cluster = densestCluster(s.owner.x, s.owner.y, 340);
    if (!cluster) { s.cooldowns.palm = 0.35; return; }
    const tx = cluster.x;
    const ty = cluster.y;
    setPose(s, 'palm', Math.atan2(ty - s.owner.y, tx - s.owner.x), 0.46);

    const bGlow = s.butterflyTimer > 0;
    const over = s.overloadTimer > 0;
    s.palms.push({
      id: ++serial, move,
      tx, ty, r: p.radius, dmg: p.dmg,
      pullMax: p.pullMax, shatterDur: p.shatterDur,
      age: 0, clapAt: 0.24, ttl: 0.58,
      rot: 0,
      clapped: false,
      extraWave: p.extraWave,
      bGlow, over,
    });
    if (p.doubleClap) {
      // Diagonal ±35° second clap (Father-Son combo tribute)
      s.palms.push({
        id: ++serial, move,
        tx, ty, r: Math.round(p.radius * 1.06), dmg: Math.round(p.dmg * 0.72),
        pullMax: p.pullMax, shatterDur: p.shatterDur,
        age: -0.24, clapAt: 0.24, ttl: 0.58,
        rot: 0.62,
        clapped: false,
        extraWave: false,
        bGlow, over,
      });
    }
    s.cooldowns.palm = p.cd;
  }

  // --- Skill 5: Butterfly Bullet Bombing (Cocoon Windup -> Left-Fist Orb -> Butterfly Crater) ---
  function castButterflyBomb(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.outerR + 80);
    if (list.length < 2) { s.cooldowns.butterfly = 0.6; return; }
    const cluster = densestCluster(s.owner.x, s.owner.y, p.outerR) || list[0];
    const ang = Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x);
    setPose(s, 'butterfly', ang, 0.92);
    s.butterflies.push({
      id: ++serial, move,
      ox: s.owner.x, oy: s.owner.y,
      tx: cluster.x, ty: cluster.y,
      ang,
      coreR: p.coreR, outerR: p.outerR,
      dmg: p.dmg,
      redOverload: s.overloadTimer > 0,
      wavesTotal: p.waves,
      wavesFired: 0,
      age: 0, windup: 0.40, ttl: 1.55,
      afterglowSet: false,
    });
    spawnPetals(s, s.owner.x, s.owner.y, 24, 130);
    s.cooldowns.butterfly = p.cd;
  }

  // --- Skill 6: Super Expansion: Butterfly Titan & Choza Slam (Gedo Statue Tribute) ---
  function makeCracks(r, count = 11) {
    const cracks = [];
    for (let k = 0; k < count; k++) {
      const a = (k * TAU) / count + (Math.random() - 0.5) * 0.25;
      const pts = [{ x: 0, y: 0 }];
      let cur = 0;
      for (let seg = 1; seg <= 3; seg++) {
        cur = (seg / 3) * r * (0.85 + Math.random() * 0.2);
        const jitter = (Math.random() - 0.5) * 0.24;
        pts.push({ x: Math.cos(a + jitter) * cur, y: Math.sin(a + jitter) * cur * 0.64 });
      }
      cracks.push(pts);
    }
    return cracks;
  }

  function makeRocks(count = 10) {
    const rocks = [];
    for (let k = 0; k < count; k++) {
      const a = Math.random() * TAU;
      const spd = 95 + Math.random() * 170;
      rocks.push({
        x: 0, y: 0, z: 6,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.68,
        vz: 180 + Math.random() * 140,
        r: 6 + Math.random() * 7,
        rot: Math.random() * TAU, vrot: (Math.random() - 0.5) * 10,
      });
    }
    return rocks;
  }

  function castSuperStomp(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 380);
    if (!list.length) { s.cooldowns.stomp = 0.4; return; }
    const cluster = densestCluster(s.owner.x, s.owner.y, 380) || list[0];
    setPose(s, 'stomp', Math.atan2(cluster.y - s.owner.y, cluster.x - s.owner.x), 0.55);

    for (let k = 0; k < p.slams; k++) {
      const tgt = k === 0 ? cluster : (list[(k * 4) % list.length] || cluster);
      const tx = tgt.x + (k ? (Math.random() - 0.5) * 44 : 0);
      const ty = tgt.y + (k ? (Math.random() - 0.5) * 44 : 0);
      // When slams >= 2, strike #2 is Father Choza Titan assist pulling foes inward!
      const isChoza = p.slams >= 2 && k === 1;
      const isFinisher = p.slams >= 3 && k === 2;
      const rad = isFinisher ? Math.round(p.radius * 1.14) : p.radius;
      s.stomps.push({
        id: ++serial, move,
        tx, ty, r: rad,
        dmg: k === 0 ? p.dmg : Math.round(p.dmg * (isFinisher ? 0.88 : 0.70)),
        isChoza, isFinisher,
        cracks: makeCracks(rad, 11),
        rocks: [],
        delay: k * 0.30,
        age: 0, impactAt: 0.40, ttl: 1.05,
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

  function tickPunches(s, dt) {
    for (let i = s.punches.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const pn = s.punches[i];
      pn.age += dt;
      // Anchor smoothly tracks Choji's live body so walking never detaches the arm
      pn.ox = s.owner.x;
      pn.oy = s.owner.y;
      if (pn.age >= pn.ttl) { s.punches.splice(i, 1); continue; }

      if (!pn.hitDone && pn.age >= pn.hitAt) {
        pn.hitDone = true;
        const cx = pn.ox + Math.cos(pn.ang) * (pn.len * 0.62);
        const cy = pn.oy + Math.sin(pn.ang) * (pn.len * 0.62);
        const hitR = Math.max(pn.w * 1.4, pn.len * 0.46);
        const targets = enemiesIn(cx, cy, hitR);
        let firstHit = null;
        let bonusShatterShard = 0;
        for (const e of targets) {
          if (!stateLegal(s)) return;
          if (!firstHit) firstHit = e;
          const hadShatter = isShattered(s, e);
          const dealt = dealDamage(s, e, pn.dmg, pn.move, {
            bossMul: 0.34, kx: Math.cos(pn.ang), ky: Math.sin(pn.ang), kb: 18,
          });
          if (!stateLegal(s)) return;
          if (dealt > 0) addCalorie(s, 5);
          if (hadShatter && bonusShatterShard < 1) bonusShatterShard = 1;
        }
        // Cross-skill synergy: Punching an active Spiky Tank bats it forward with boost!
        for (const t of s.tanks) {
          if (dist(cx, cy, t.x, t.y) <= hitR + t.r) {
            t.vx = Math.cos(pn.ang) * t.speed * 1.24;
            t.vy = Math.sin(pn.ang) * t.speed * 1.24;
            t.bouncesLeft = Math.min(7, t.bouncesLeft + 1);
          }
        }
        // Impact point bursts shattered rock shards (NinjaToolBounce eligible!)
        const sx = firstHit ? firstHit.x : (pn.ox + Math.cos(pn.ang) * pn.len * 0.85);
        const sy = firstHit ? firstHit.y : (pn.oy + Math.sin(pn.ang) * pn.len * 0.85);
        s.bursts.push({
          x: sx, y: sy, r: pn.w * 1.5, age: 0, ttl: 0.24,
          color: pn.bGlow ? '#f472b6' : (pn.rage ? '#ef4444' : '#fb923c'),
          ring: '#fde047', kind: 'punch',
        });
        if (pn.bGlow) spawnPetals(s, sx, sy, 4, 42);
        spawnRockShards(s, pn.move, pn.p, sx, sy, pn.ang, pn.p.shards + bonusShatterShard, pn.rage);
      }
    }
  }

  function tickKunais(s, dt) {
    for (let i = s.kunais.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const k = s.kunais[i];
      k.age += dt;
      k.spin += dt * 16;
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
          bossMul: 0.36, kx: k.vx, ky: k.vy, kb: 0,
        });
        if (!stateLegal(s)) return;
        if (dealt > 0) addCalorie(s, 4);

        const spR = k.splashR || (s.butterflyTimer > 0 ? 44 : 0);
        if (spR > 0) {
          s.bursts.push({
            x: hitEnemy.x, y: hitEnemy.y, r: spR, age: 0, ttl: 0.22,
            color: s.butterflyTimer > 0 ? '#f472b6' : '#fb923c', ring: '#fde047', kind: 'kunai',
          });
          for (const se of enemiesIn(hitEnemy.x, hitEnemy.y, spR)) {
            if (!stateLegal(s)) return;
            if (se === hitEnemy) continue;
            dealDamage(s, se, Math.round(k.dmg * 0.55), k.move, { bossMul: 0.22 });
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
      t.spin += dt * (t.stage === 3 ? 18 : t.stage === 2 ? 14 : 11);
      if (t.age >= t.ttl) { s.tanks.splice(i, 1); continue; }

      t.history.push({ x: t.x, y: t.y });
      if (t.history.length > 12) t.history.shift();

      let nx = t.x + t.vx * dt;
      let ny = t.y + t.vy * dt;
      let bounced = false;
      if (G.World?.isWall?.(nx, t.y)) { t.vx = -t.vx; bounced = true; nx = t.x; }
      if (G.World?.isWall?.(t.x, ny)) { t.vy = -t.vy; bounced = true; ny = t.y; }
      t.x = nx; t.y = ny;

      if (!bounced && dist(s.owner.x, s.owner.y, t.x, t.y) > 360) bounced = true;

      if (bounced) {
        if (t.bouncesLeft <= 0) { s.tanks.splice(i, 1); continue; }
        t.bouncesLeft--;
        s.bursts.push({
          x: t.x, y: t.y, r: t.r * 1.35, age: 0, ttl: 0.24,
          color: t.flame ? '#ef4444' : '#fb923c', ring: '#fef08a', kind: 'tank-impact',
        });
        const nxt = densestCluster(s.owner.x, s.owner.y, 340);
        const tx = nxt ? nxt.x : s.owner.x;
        const ty = nxt ? nxt.y : s.owner.y;
        const a = Math.atan2(ty - t.y, tx - t.x);
        t.vx = Math.cos(a) * t.speed;
        t.vy = Math.sin(a) * t.speed;
      }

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
          bossMul: 0.22, bossCapFrac: 0.042,
          kb: 38, kx: Math.cos(ang), ky: Math.sin(ang),
        });
        if (!stateLegal(s)) return;
        if (boss && dealt > 0) t.bossDmgMap.set(e, (t.bossDmgMap.get(e) || 0) + dealt);
        if (dealt > 0) { addCalorie(s, 3); hitCount++; }
      }

      if (hitCount >= 3 && t.bouncesLeft > 0 && t.age > 0.45) {
        const other = enemiesIn(t.x, t.y, 380).find(e => dist(t.x, t.y, e.x, e.y) > t.r + 70);
        if (other) {
          t.bouncesLeft--;
          const a = Math.atan2(other.y - t.y, other.x - t.x);
          t.vx = Math.cos(a) * t.speed;
          t.vy = Math.sin(a) * t.speed;
          s.bursts.push({ x: t.x, y: t.y, r: t.r * 1.25, age: 0, ttl: 0.24, color: t.flame ? '#ef4444' : '#f97316', ring: '#fde047', kind: 'tank-impact' });
        }
      }
    }

    // Father-Son Double Human Bullet Tank Cross-Clash Shockwave!
    for (let i = 0; i < s.tanks.length; i++) {
      for (let j = i + 1; j < s.tanks.length; j++) {
        if (!stateLegal(s)) return;
        const a = s.tanks[i], b = s.tanks[j];
        if (dist(a.x, a.y, b.x, b.y) <= a.r + b.r + 18) {
          const pairKey = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
          if (s.clock < (s.tankClashCd.get(pairKey) || 0)) continue;
          s.tankClashCd.set(pairKey, s.clock + 1.4);
          const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
          playSfx(s, 'hit');
          s.bursts.push({ x: mx, y: my, r: 175, age: 0, ttl: 0.36, color: '#f97316', ring: '#fef08a', kind: 'tank-impact' });
          for (const e of enemiesIn(mx, my, 175)) {
            if (!stateLegal(s)) return;
            dealDamage(s, e, Math.round(a.dmg * 1.15), a.move, { bossMul: 0.18, bossCapFrac: 0.06 });
          }
        }
      }
    }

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
          dealDamage(s, e, sc.dmg, sc.move, { bossMul: 0.20 });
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
        s.impactFrame = Math.max(s.impactFrame, 0.06);
        playSfx(s, 'hit');
        s.bursts.push({
          x: p.tx, y: p.ty, r: p.r, age: 0, ttl: 0.38,
          color: p.bGlow ? '#f472b6' : (p.over ? '#ef4444' : '#fb923c'),
          ring: '#fef08a', kind: 'palm-clap',
        });
        const targets = enemiesIn(p.tx, p.ty, p.r);
        for (const e of targets) {
          if (!stateLegal(s)) return;
          if (!isBossEnemy(e)) {
            const d = dist(p.tx, p.ty, e.x, e.y);
            if (d > 14) {
              const pull = Math.min(d * 0.62, p.pullMax);
              const nx = e.x + ((p.tx - e.x) / d) * pull;
              const ny = e.y + ((p.ty - e.y) / d) * pull;
              if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
            }
          }
          markShattered(s, e, p.shatterDur);
          const dealt = dealDamage(s, e, p.dmg, p.move, {
            bossMul: 0.24, bossCapFrac: p.over ? 0.12 : 0.09,
          });
          if (!stateLegal(s)) return;
          if (dealt > 0) addCalorie(s, p.bGlow ? 6 : 3);
        }
        if (p.bGlow) {
          spawnPetals(s, p.tx, p.ty, 10, p.r * 0.6);
          for (const e of enemiesIn(p.tx, p.ty, p.r * 1.15)) {
            if (!stateLegal(s)) return;
            if (dist(p.tx, p.ty, e.x, e.y) > p.r * 0.85) {
              dealDamage(s, e, Math.round(p.dmg * 0.42), p.move, { bossMul: 0.18 });
            }
          }
        } else if (p.extraWave) {
          for (const e of enemiesIn(p.tx, p.ty, p.r * 1.25)) {
            if (!stateLegal(s)) return;
            if (dist(p.tx, p.ty, e.x, e.y) > p.r * 0.85) {
              dealDamage(s, e, Math.round(p.dmg * 0.45), p.move, { bossMul: 0.20 });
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
      b.ox = s.owner.x;
      b.oy = s.owner.y;

      if (b.age < b.windup) {
        const pullFoes = enemiesIn(b.tx, b.ty, b.outerR);
        for (const e of pullFoes) {
          if (isBossEnemy(e)) continue;
          const d = dist(b.tx, b.ty, e.x, e.y);
          if (d > 24) {
            const step = Math.min(d * 0.22, 185 * dt);
            const nx = e.x + ((b.tx - e.x) / d) * step;
            const ny = e.y + ((b.ty - e.y) / d) * step;
            if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
          }
        }
        continue;
      }

      const waveInterval = 0.22;
      const targetWaves = Math.min(b.wavesTotal, 1 + Math.floor((b.age - b.windup) / waveInterval));
      while (b.wavesFired < targetWaves) {
        const wIdx = b.wavesFired++;
        const frac = b.wavesTotal === 1 ? 1.0 : (wIdx === 0 ? 0.56 : 0.36);
        s.impactFrame = 0.16;
        playSfx(s, 'blast');
        spawnPetals(s, b.tx, b.ty, 22, b.coreR * 0.85);
        s.bursts.push({
          x: b.tx, y: b.ty, r: wIdx === 0 ? b.outerR : b.coreR * 1.12,
          age: 0, ttl: 0.58,
          color: b.redOverload ? '#f43f5e' : '#ec4899',
          ring: '#fdf2f8', kind: 'butterfly',
        });

        const targets = enemiesIn(b.tx, b.ty, b.outerR);
        let hitAny = false;
        for (const e of targets) {
          if (!stateLegal(s)) return;
          const d = dist(b.tx, b.ty, e.x, e.y);
          const inCore = d <= b.coreR;
          const raw = Math.round(b.dmg * frac * (inCore ? 1.0 : 0.72));
          const hadShatter = isShattered(s, e);
          const ang = Math.atan2(e.y - b.ty, e.x - b.tx);
          const dealt = dealDamage(s, e, raw, b.move, {
            bossMul: 0.16, bossCapFrac: 0.16 / b.wavesTotal,
            shatterHeavy: true, critBonus: 0.22,
            kb: 115, kx: Math.cos(ang), ky: Math.sin(ang),
          });
          if (!stateLegal(s)) return;
          if (dealt > 0) hitAny = true;
          if (hadShatter && wIdx === 0) {
            s.bursts.push({ x: e.x, y: e.y, r: 90, age: 0, ttl: 0.26, color: '#f472b6', ring: '#fef08a', kind: 'chain' });
            for (const ce of enemiesIn(e.x, e.y, 90)) {
              if (!stateLegal(s)) return;
              if (ce === e) continue;
              dealDamage(s, ce, Math.round(raw * 0.26), b.move, { bossMul: 0.12, bossCapFrac: 0.04 });
            }
          }
        }
        if (hitAny && wIdx === 0) addCalorie(s, 35);

        // Synergy: Butterfly shockwave ignites & re-launches Spiky Tanks!
        if (wIdx === 0) {
          for (const t of s.tanks) {
            if (dist(b.tx, b.ty, t.x, t.y) <= b.outerR) {
              t.flame = true; t.stage = 3;
              t.bouncesLeft = Math.min(7, t.bouncesLeft + 2);
              const nxt = densestCluster(t.x, t.y, 420);
              if (nxt) {
                const a = Math.atan2(nxt.y - t.y, nxt.x - t.x);
                t.vx = Math.cos(a) * t.speed * 1.15;
                t.vy = Math.sin(a) * t.speed * 1.15;
              }
            }
          }
        }
        magnetAllGems(s.owner.x, s.owner.y, 540, 4.2);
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

      for (const rk of st.rocks) {
        rk.x += rk.vx * dt;
        rk.y += rk.vy * dt;
        rk.vz -= 680 * dt;
        rk.z = Math.max(0, rk.z + rk.vz * dt);
        rk.rot += rk.vrot * dt;
      }

      if (!st.impacted && st.age >= st.impactAt) {
        st.impacted = true;
        st.rocks = makeRocks(10);
        s.impactFrame = Math.max(s.impactFrame, st.isFinisher ? 0.14 : 0.09);
        playSfx(s, 'hit');
        s.bursts.push({
          x: st.tx, y: st.ty, r: st.r, age: 0, ttl: 0.52,
          color: st.isChoza ? '#b45309' : '#ea580c',
          ring: st.isChoza ? '#fde047' : '#f472b6', kind: 'stomp',
        });
        const targets = enemiesIn(st.tx, st.ty, st.r);
        for (const e of targets) {
          if (!stateLegal(s)) return;
          const hadShatter = isShattered(s, e);
          const ang = Math.atan2(e.y - st.ty, e.x - st.tx);
          // Choza assist pulls outer foes inward to set up Choji's finishing slam!
          if (st.isChoza && !isBossEnemy(e)) {
            const d = dist(st.tx, st.ty, e.x, e.y);
            if (d > 24) {
              const pull = Math.min(d * 0.45, 78);
              const nx = e.x + ((st.tx - e.x) / d) * pull;
              const ny = e.y + ((st.ty - e.y) / d) * pull;
              if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
            }
          }
          const dealt = dealDamage(s, e, st.dmg, st.move, {
            bossMul: 0.20, bossCapFrac: 0.11,
            shatterHeavy: true, kb: st.isChoza ? 0 : 95, kx: Math.cos(ang), ky: Math.sin(ang),
          });
          if (!stateLegal(s)) return;
          if (dealt > 0) addCalorie(s, 3);
          if (hadShatter) {
            spawnPetals(s, e.x, e.y, 2, 24);
            for (const se of enemiesIn(e.x, e.y, 110)) {
              if (!stateLegal(s)) return;
              if (se === e) continue;
              dealDamage(s, se, Math.round(st.dmg * 0.24), st.move, { bossMul: 0.10, bossCapFrac: 0.04 });
            }
          }
        }

        // Synergy: Titan Slam re-launches & supercharges nearby Spiky Tanks!
        for (const t of s.tanks) {
          if (dist(st.tx, st.ty, t.x, t.y) <= st.r + t.r + 60) {
            t.bouncesLeft = Math.min(7, t.bouncesLeft + 2);
            t.ttl = Math.max(t.ttl, t.age + 2.4);
            t.flame = true; t.stage = 3;
            t.r = Math.min(82, Math.round(t.r * 1.12));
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
      if (Math.random() < dt * 11) spawnPetals(s, owner.x, owner.y - 18, 1, 38);
    }
    if (s.impactFrame > 0) s.impactFrame = Math.max(0, s.impactFrame - dt);

    // Prune expired shatter visual list
    for (let i = s.shatterList.length - 1; i >= 0; i--) {
      const e = s.shatterList[i];
      if (!targetable(e) || !isShattered(s, e)) s.shatterList.splice(i, 1);
    }

    syncPillPassives(s);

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

    tickPunches(s, dt);
    tickKunais(s, dt);
    tickTanks(s, dt);
    tickPalms(s, dt);
    tickButterflies(s, dt);
    tickStomps(s, dt);

    for (let i = s.pillBeams.length - 1; i >= 0; i--) {
      s.pillBeams[i].age += dt;
      if (s.pillBeams[i].age >= s.pillBeams[i].ttl) s.pillBeams.splice(i, 1);
    }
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
  function drawButterflyWings(ctx, x, y, scale, alpha, pulse, redMode = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    const flap1 = Math.sin(pulse * 7.8) * 0.14;
    const flap2 = Math.sin(pulse * 7.8 - 0.5) * 0.18;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);

      // Back translucent outer wing layer
      ctx.save();
      ctx.rotate(flap2);
      const gOut = ctx.createRadialGradient(34 * scale, -22 * scale, 6, 62 * scale, -30 * scale, 102 * scale);
      gOut.addColorStop(0, redMode ? 'rgba(255, 228, 230, 0.92)' : 'rgba(253, 242, 248, 0.92)');
      gOut.addColorStop(0.38, redMode ? 'rgba(244, 63, 94, 0.78)' : 'rgba(244, 114, 182, 0.78)');
      gOut.addColorStop(0.78, redMode ? 'rgba(190, 18, 60, 0.45)' : 'rgba(192, 38, 211, 0.44)');
      gOut.addColorStop(1, 'rgba(157, 23, 77, 0)');
      ctx.fillStyle = gOut;
      ctx.beginPath();
      ctx.moveTo(4 * scale, -6 * scale);
      ctx.bezierCurveTo(44 * scale, -86 * scale, 134 * scale, -72 * scale, 118 * scale, -12 * scale);
      ctx.bezierCurveTo(106 * scale, 18 * scale, 46 * scale, 14 * scale, 4 * scale, 2 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 240, 248, 0.88)';
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.stroke();

      // Glowing inner wing veins
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = Math.max(1, 1.4 * scale);
      for (const [vx, vy] of [[78, -54], [98, -32], [86, -4]]) {
        ctx.beginPath();
        ctx.moveTo(10 * scale, -4 * scale);
        ctx.quadraticCurveTo(vx * 0.55 * scale, vy * 0.85 * scale, vx * scale, vy * scale);
        ctx.stroke();
      }
      ctx.restore();

      // Lower glowing wing
      ctx.save();
      ctx.rotate(flap1);
      const g2 = ctx.createRadialGradient(22 * scale, 18 * scale, 3, 46 * scale, 30 * scale, 64 * scale);
      g2.addColorStop(0, 'rgba(252, 231, 243, 0.88)');
      g2.addColorStop(0.45, redMode ? 'rgba(251, 113, 133, 0.68)' : 'rgba(232, 121, 249, 0.68)');
      g2.addColorStop(1, 'rgba(162, 28, 175, 0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(4 * scale, 4 * scale);
      ctx.bezierCurveTo(60 * scale, 6 * scale, 88 * scale, 44 * scale, 54 * scale, 62 * scale);
      ctx.bezierCurveTo(28 * scale, 72 * scale, 10 * scale, 38 * scale, 4 * scale, 12 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawMangaPalm(ctx, side, px, palmR, bGlow, over) {
    ctx.save();
    ctx.translate(px, 0);
    ctx.scale(side, 1);
    const fill1 = bGlow ? '#fbcfe8' : (over ? '#fecaca' : '#ffedd5');
    const fill2 = bGlow ? '#ec4899' : (over ? '#ef4444' : '#fb923c');
    const fill3 = bGlow ? '#9d174d' : (over ? '#991b1b' : '#c2410c');
    const g = ctx.createRadialGradient(-palmR * 0.15, -palmR * 0.1, palmR * 0.1, 0, 0, palmR * 1.1);
    g.addColorStop(0, fill1);
    g.addColorStop(0.58, fill2);
    g.addColorStop(1, fill3);
    ctx.fillStyle = g;
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 3;

    // 5-finger manga palm silhouette (thumb + 4 fingers + broad palm)
    ctx.beginPath();
    ctx.moveTo(palmR * 0.45, -palmR * 0.45);
    // Thumb
    ctx.quadraticCurveTo(palmR * 0.15, -palmR * 1.05, -palmR * 0.18, -palmR * 0.85);
    ctx.quadraticCurveTo(-palmR * 0.05, -palmR * 0.55, -palmR * 0.15, -palmR * 0.48);
    // 4 spread fingers facing inward (-x)
    const fy = [-0.52, -0.18, 0.18, 0.52];
    for (let k = 0; k < 4; k++) {
      const y0 = fy[k] * palmR;
      ctx.lineTo(-palmR * 0.92, y0 - palmR * 0.11);
      ctx.quadraticCurveTo(-palmR * 1.06, y0, -palmR * 0.92, y0 + palmR * 0.11);
      ctx.lineTo(-palmR * 0.25, y0 + palmR * 0.16);
    }
    ctx.quadraticCurveTo(palmR * 0.35, palmR * 0.72, palmR * 0.48, palmR * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Blue-white / chakra expansion veins on palm
    ctx.strokeStyle = bGlow ? 'rgba(253, 242, 248, 0.85)' : (over ? 'rgba(254, 240, 138, 0.85)' : 'rgba(186, 230, 253, 0.82)');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(palmR * 0.36, -palmR * 0.2); ctx.lineTo(-palmR * 0.5, -palmR * 0.28);
    ctx.moveTo(palmR * 0.36, 0); ctx.lineTo(-palmR * 0.58, 0);
    ctx.moveTo(palmR * 0.36, palmR * 0.2); ctx.lineTo(-palmR * 0.5, palmR * 0.28);
    ctx.stroke();

    // Red Akimichi forearm armor cuff + gold trim
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2.4;
    ctx.fillRect(palmR * 0.38, -palmR * 0.50, palmR * 0.36, palmR);
    ctx.strokeRect(palmR * 0.38, -palmR * 0.50, palmR * 0.36, palmR);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(palmR * 0.38, -palmR * 0.50, 5, palmR);
    ctx.restore();
  }

  function drawGround(ctx, s) {
    const owner = s.owner;

    // 1. Three Colored Pills Calorie Ring + Overheat Burning Base
    if (s.pillTier > 0 || s.calorie > 0) {
      const frac = clamp(s.calorie / 100, 0, 1);
      const tierCol = s.overloadTimer > 0
        ? (s.overloadTier >= 3 ? '#ef4444' : s.overloadTier === 2 ? '#eab308' : '#22c55e')
        : (s.pillTier >= 3 ? '#f43f5e' : s.pillTier >= 2 ? '#eab308' : '#22c55e');
      ctx.save();
      ctx.translate(owner.x, owner.y + 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 18, 0, 0, TAU);
      ctx.stroke();
      if (frac > 0.02 || s.overloadTimer > 0) {
        ctx.strokeStyle = tierCol;
        ctx.lineWidth = s.overloadTimer > 0 ? 4.6 : 3.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 18, 0, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * (s.overloadTimer > 0 ? 1 : frac));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Spiky Tank Plowed Dirt Trenches (from tank history)
    for (const t of s.tanks) {
      if (t.history.length > 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = t.flame ? 'rgba(220, 38, 38, 0.36)' : 'rgba(92, 52, 24, 0.38)';
        ctx.lineWidth = t.r * 0.85;
        ctx.beginPath();
        ctx.moveTo(t.history[0].x, t.history[0].y + 8);
        for (let j = 1; j < t.history.length; j++) ctx.lineTo(t.history[j].x, t.history[j].y + 8);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Fiery Scorch Patches from Stage 3 Flame Spiky Tank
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

    // 4. Super Open Hand Slap Ground Telegraph & Palm Shadows
    for (const p of s.palms) {
      if (p.age < 0 || p.clapped) continue;
      const t = clamp(p.age / p.clapAt, 0, 1);
      ctx.save();
      ctx.translate(p.tx, p.ty);
      ctx.strokeStyle = p.bGlow ? 'rgba(244, 114, 182, 0.55)' : 'rgba(251, 146, 60, 0.5)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.62, 0, 0, TAU);
      ctx.stroke();
      const gap = (1 - t * t) * p.r * 0.85;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * gap, 14, p.r * 0.28, p.r * 0.16, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Super Expansion: Butterfly Titan Giant Shadow + 3-Layer Jagged Fissure Canyon
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      ctx.save();
      if (!st.impacted) {
        const p = clamp(st.age / st.impactAt, 0, 1);
        const sc = 1.35 - 0.35 * p;
        // Giant Butterfly Titan silhouette shadow on ground
        ctx.translate(st.tx, st.ty);
        ctx.fillStyle = st.isChoza ? 'rgba(42, 18, 6, 0.42)' : 'rgba(28, 10, 22, 0.44)';
        ctx.beginPath();
        ctx.ellipse(0, 0, st.r * 0.55 * sc, st.r * 0.38 * sc, 0, 0, TAU);
        ctx.fill();
        if (!st.isChoza) {
          ctx.fillStyle = 'rgba(219, 39, 119, 0.22)';
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(side * st.r * 0.58 * sc, -st.r * 0.12 * sc, st.r * 0.48 * sc, st.r * 0.26 * sc, side * -0.28, 0, TAU);
            ctx.fill();
          }
        }
        ctx.strokeStyle = st.isChoza ? '#fbbf24' : '#f472b6';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, st.r, st.r * 0.62, 0, 0, TAU);
        ctx.stroke();
      } else {
        const fade = clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1);
        ctx.globalAlpha = fade * 0.88;
        // Deep crater dark core
        ctx.fillStyle = 'rgba(39, 15, 8, 0.62)';
        ctx.beginPath();
        ctx.ellipse(st.tx, st.ty, st.r * 0.56, st.r * 0.36, 0, 0, TAU);
        ctx.fill();
        // Jagged lightning fissure canyon + glowing magma/butterfly core cracks
        for (const pts of st.cracks) {
          ctx.strokeStyle = '#431407';
          ctx.lineWidth = 5.2;
          ctx.beginPath();
          ctx.moveTo(st.tx + pts[0].x, st.ty + pts[0].y);
          for (let j = 1; j < pts.length; j++) ctx.lineTo(st.tx + pts[j].x, st.ty + pts[j].y);
          ctx.stroke();
          ctx.strokeStyle = st.isChoza ? '#fbbf24' : '#f472b6';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 6. Butterfly Cocoon Ground Seal & Giant Butterfly Impact Crater
    for (const b of s.butterflies) {
      const fade = clamp(1 - b.age / b.ttl, 0, 1);
      ctx.save();
      ctx.translate(b.tx, b.ty);
      ctx.globalAlpha = fade * 0.64;
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, b.outerR);
      g.addColorStop(0, 'rgba(244, 114, 182, 0.58)');
      g.addColorStop(0.55, 'rgba(219, 39, 119, 0.24)');
      g.addColorStop(1, 'rgba(219, 39, 119, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, b.outerR, 0, TAU);
      ctx.fill();
      // Giant glowing Butterfly Emblem etched onto the battlefield after impact!
      if (b.wavesFired > 0) {
        ctx.strokeStyle = 'rgba(253, 242, 248, 0.78)';
        ctx.lineWidth = 3.5;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(side * b.coreR * 0.55, -b.coreR * 0.78, side * b.coreR * 1.15, -b.coreR * 0.32, side * b.coreR * 0.85, b.coreR * 0.14);
          ctx.bezierCurveTo(side * b.coreR * 0.55, b.coreR * 0.42, side * b.coreR * 0.22, b.coreR * 0.22, 0, 0);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  function drawAir(ctx, s) {
    const owner = s.owner;

    // 1. Dual-Layer Glowing Butterfly Wings + Cocoon Left-Fist Orb Windup
    const activeButt = s.butterflies.find(b => b.age < b.windup + 0.55);
    if (activeButt) {
      const p = clamp(activeButt.age / activeButt.windup, 0, 1);
      drawButterflyWings(ctx, owner.x, owner.y - 28, 0.92 + p * 1.25, 0.95, s.clock, activeButt.redOverload);
      if (activeButt.age < activeButt.windup) {
        // Cocoon shrinking ring + condensed Left-Fist swirling chakra orb!
        ctx.save();
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 3.2;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(owner.x, owner.y - 18, 92 * (1 - p * 0.65), 0, TAU);
        ctx.stroke();
        const fx = owner.x + Math.cos(activeButt.ang) * 26;
        const fy = owner.y - 18 + Math.sin(activeButt.ang) * 26;
        const og = ctx.createRadialGradient(fx, fy, 2, fx, fy, 18 + p * 18);
        og.addColorStop(0, '#ffffff');
        og.addColorStop(0.45, '#e0f2fe');
        og.addColorStop(0.75, '#ec4899');
        og.addColorStop(1, 'rgba(219, 39, 119, 0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(fx, fy, 18 + p * 18, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else {
        // High-speed Butterfly Bullet Fist impact trail from Choji to target!
        const tp = clamp((activeButt.age - activeButt.windup) / 0.22, 0, 1);
        if (tp < 1) {
          const bx = owner.x + (activeButt.tx - owner.x) * tp;
          const by = owner.y - 18 + (activeButt.ty - (owner.y - 18)) * tp;
          ctx.save();
          ctx.strokeStyle = 'rgba(244, 114, 182, 0.78)';
          ctx.lineWidth = 24 * (1 - tp * 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(owner.x, owner.y - 18);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.fillStyle = '#fdf2f8';
          ctx.beginPath();
          ctx.arc(bx, by, 26, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (s.butterflyTimer > 0) {
      const a = clamp(s.butterflyTimer / 1.2, 0, 0.84);
      drawButterflyWings(ctx, owner.x, owner.y - 26, 0.90, a, s.clock, s.overloadTimer > 0);
    }

    // 2. Lv.5 Orbiting Three Colored Pills + Overheat Burning Calorie Flames + Swallow Sky Beam
    if (s.pillTier > 0) {
      const pills = s.pillTier >= 3 ? ['#22c55e', '#eab308', '#ef4444'] : s.pillTier === 2 ? ['#22c55e', '#eab308'] : ['#22c55e'];
      const nearFull = s.calorie >= 85;
      const orbR = nearFull ? 24 : 36;
      const spd = nearFull ? 7.5 : 3.2;
      ctx.save();
      for (let idx = 0; idx < pills.length; idx++) {
        const a = s.clock * spd + (idx * TAU) / pills.length;
        const px = owner.x + Math.cos(a) * orbR;
        const py = owner.y - 22 + Math.sin(a) * (orbR * 0.52);
        ctx.fillStyle = pills[idx];
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, py, nearFull ? 6.2 : 5.2, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(px - 1.8, py - 1.8, 1.8, 0, TAU);
        ctx.fill();
      }
      if (s.overloadTimer > 0) {
        const fCol = s.overloadTier >= 3 ? '#f43f5e' : s.overloadTier === 2 ? '#facc15' : '#4ade80';
        ctx.globalAlpha = 0.68;
        ctx.fillStyle = fCol;
        for (let f = 0; f < 5; f++) {
          const ph = (s.clock * 4 + f * 1.3) % 1;
          const fx = owner.x + Math.sin(f * 2.1 + s.clock * 5) * 18;
          const fy = owner.y - 8 - ph * 46;
          ctx.beginPath();
          ctx.ellipse(fx, fy, 4.5 * (1 - ph * 0.6), 9 * (1 - ph * 0.5), 0, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    for (const bm of s.pillBeams) {
      const p = clamp(bm.age / bm.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.82;
      const bw = (bm.guardian ? 88 : 54) * (1 - p * 0.45);
      const g = ctx.createLinearGradient(bm.x - bw, bm.y, bm.x + bw, bm.y);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.3, bm.color);
      g.addColorStop(0.5, bm.core);
      g.addColorStop(0.7, bm.color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bm.x - bw, bm.y - 420, bw * 2, 430);
      if (bm.guardian) {
        // Konoha emerald + gold-red Guardian Comrade Aura!
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(bm.x, bm.y, 60 + p * 180, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Lv.1 Expanding Giant Arm Punches (部分倍化・碎岩怒拳)
    for (const pn of s.punches) {
      const ext = pn.age < pn.hitAt ? clamp(pn.age / pn.hitAt, 0, 1) : 1;
      const fade = pn.age > pn.hitAt ? clamp(1 - (pn.age - pn.hitAt) / (pn.ttl - pn.hitAt), 0, 1) : 1;
      const curLen = pn.len * (0.25 + 0.75 * ext);
      ctx.save();
      ctx.translate(pn.ox, pn.oy - 14);
      ctx.rotate(pn.ang);
      ctx.globalAlpha = fade * 0.94;

      // White puff smoke at shoulder
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.arc(12, 0, 16 * fade, 0, TAU);
      ctx.fill();

      // Expanding forearm with red Akimichi arm guard
      const ag = ctx.createLinearGradient(10, -pn.w * 0.5, curLen, pn.w * 0.5);
      ag.addColorStop(0, '#dc2626');
      ag.addColorStop(0.45, pn.bGlow ? '#f472b6' : (pn.rage ? '#ef4444' : '#fb923c'));
      ag.addColorStop(1, pn.bGlow ? '#fbcfe8' : '#fed7aa');
      ctx.fillStyle = ag;
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(10, -pn.w * 0.24);
      ctx.lineTo(curLen - pn.w * 0.35, -pn.w * 0.52);
      ctx.lineTo(curLen - pn.w * 0.35, pn.w * 0.52);
      ctx.lineTo(10, pn.w * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Giant clenched fist head
      ctx.fillStyle = pn.bGlow ? '#f472b6' : (pn.rage ? '#fb923c' : '#fed7aa');
      ctx.beginPath();
      ctx.arc(curLen, 0, pn.w * 0.58, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (pn.rage) {
        // Last-Chip golden-red rage outline glow!
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(curLen, 0, pn.w * 0.68, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Lv.1 Bouncing Shattered Rock Shards (with Last-Chip golden aura)
    for (const k of s.kunais) {
      ctx.save();
      if (k.trail.length > 1) {
        ctx.strokeStyle = s.butterflyTimer > 0 ? 'rgba(244, 114, 182, 0.62)' : (k.rage ? 'rgba(250, 204, 21, 0.72)' : 'rgba(251, 146, 60, 0.52)');
        ctx.lineWidth = Math.max(3, k.width * 0.42);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(k.trail[0].x, k.trail[0].y);
        for (let j = 1; j < k.trail.length; j++) ctx.lineTo(k.trail[j].x, k.trail[j].y);
        ctx.lineTo(k.x, k.y);
        ctx.stroke();
      }
      ctx.translate(k.x, k.y);
      ctx.rotate(k.spin);
      const sz = Math.max(8, k.width * 0.72);
      ctx.fillStyle = k.rage ? '#f59e0b' : '#a8a29e';
      ctx.strokeStyle = k.rage ? '#fef08a' : '#292524';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sz * 1.1, 0);
      ctx.lineTo(sz * 0.3, -sz * 0.85);
      ctx.lineTo(-sz * 0.9, -sz * 0.45);
      ctx.lineTo(-sz * 0.75, sz * 0.65);
      ctx.lineTo(sz * 0.4, sz * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. Lv.2 Spiky Human Boulder & Choza Double Tank (Afterimages + Dual-Layer Hair/Steel Spikes + Vortex)
    for (const t of s.tanks) {
      ctx.save();
      // Red armor motion afterimages
      for (let h = Math.max(0, t.history.length - 4); h < t.history.length; h++) {
        const pt = t.history[h];
        ctx.globalAlpha = 0.14 * ((h + 1) / t.history.length);
        ctx.fillStyle = t.isChoza ? '#92400e' : (t.flame ? '#ef4444' : '#dc2626');
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, t.r * 0.88, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + t.r * 0.72, t.r * 0.85, t.r * 0.34, 0, 0, TAU);
      ctx.fill();

      ctx.translate(t.x, t.y);
      ctx.rotate(t.spin);

      // Stage 2 & 3: Dual-layer Brown Hardened Hair Spikes + White-Hot Steel Kunai Needles
      if (t.stage >= 2) {
        const spikes = t.stage === 3 ? 22 : 18;
        for (let k = 0; k < spikes; k++) {
          const a = (k * TAU) / spikes;
          ctx.save();
          ctx.rotate(a);
          // Inner brown hardened spiky hair needle
          ctx.fillStyle = t.isChoza ? '#78350f' : '#92400e';
          ctx.beginPath();
          ctx.moveTo(t.r * 0.78, -5.5);
          ctx.lineTo(t.r * 1.18, 0);
          ctx.lineTo(t.r * 0.78, 5.5);
          ctx.closePath();
          ctx.fill();
          // Outer steel/white-hot needle blade on alternating spikes
          if (k % 2 === 0) {
            ctx.fillStyle = t.flame ? '#fef08a' : '#f8fafc';
            ctx.strokeStyle = t.flame ? '#dc2626' : '#334155';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(t.r * 0.88, -3.8);
            ctx.lineTo(t.r * 1.32, 0);
            ctx.lineTo(t.r * 0.88, 3.8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Main 2.5D shaded armor boulder
      const g = ctx.createRadialGradient(-t.r * 0.3, -t.r * 0.3, t.r * 0.12, 0, 0, t.r);
      if (t.isChoza) {
        g.addColorStop(0, '#fde68a');
        g.addColorStop(0.42, '#b45309');
        g.addColorStop(0.88, '#78350f');
        g.addColorStop(1, '#451a03');
      } else if (t.flame) {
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
      ctx.arc(0, 0, t.r * 0.90, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // White scarf + spinning vortex wind arcs
      ctx.strokeStyle = t.flame ? 'rgba(254, 240, 138, 0.88)' : 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 3.8;
      for (let v = 0; v < 3; v++) {
        const va = (v * TAU) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, t.r * 0.58, va, va + 1.35);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Lv.4 Five-Finger Manga Super Open Hand Slap + "CLAP!" Cross Shockwave
    for (const p of s.palms) {
      if (p.age < 0) continue;
      const t = clamp(p.age / p.clapAt, 0, 1);
      const fade = p.age > p.clapAt ? clamp(1 - (p.age - p.clapAt) / (p.ttl - p.clapAt), 0, 1) : 1;
      const gap = (1 - t * t) * p.r * 0.92;
      const palmR = Math.max(40, p.r * 0.38);

      ctx.save();
      ctx.translate(p.tx, p.ty);
      if (p.rot) ctx.rotate(p.rot);
      for (const side of [-1, 1]) {
        // Expansion afterimage trails while approaching
        if (t < 0.78) {
          ctx.globalAlpha = 0.24 * fade;
          drawMangaPalm(ctx, side, side * (gap + palmR * 0.72), palmR * 0.92, p.bGlow, p.over);
        }
        ctx.globalAlpha = fade * 0.95;
        drawMangaPalm(ctx, side, side * (gap + palmR * 0.40), palmR, p.bGlow, p.over);
      }
      // Cross air-pressure shockwave at clap moment!
      if (p.clapped) {
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 5 * fade;
        const cl = p.r * (0.4 + 0.7 * (1 - fade));
        ctx.beginPath();
        ctx.moveTo(-cl, 0); ctx.lineTo(cl, 0);
        ctx.moveTo(0, -cl * 0.85); ctx.lineTo(0, cl * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Visible Shatter Cracked Armor Marks on debuffed foes
    for (const e of s.shatterList) {
      if (!targetable(e)) continue;
      ctx.save();
      ctx.translate(e.x, e.y - (e.r || 14) - 10);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-7, -7); ctx.lineTo(7, 7);
      ctx.moveTo(7, -7); ctx.lineTo(-7, 7);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Lv.8 Super Expansion: Twin Red-Armored Butterfly Titan Fists + Flying Rocks
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      const p = clamp(st.age / st.impactAt, 0, 1);
      const fade = st.impacted ? clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1) : 1;
      const dropY = st.impacted ? 0 : (1 - p * p) * 230;
      const fistR = st.r * 0.34;
      ctx.save();
      ctx.globalAlpha = fade * 0.95;

      // Twin interlocking giant fists descending with red armor wrist & butterfly flame aura
      for (const side of [-1, 1]) {
        const fx = st.tx + side * fistR * 0.65;
        const fy = st.ty - dropY;
        const g = ctx.createRadialGradient(fx - 8, fy - 10, 6, fx, fy, fistR);
        g.addColorStop(0, st.isChoza ? '#fef3c7' : '#ffedd5');
        g.addColorStop(0.55, st.isChoza ? '#d97706' : '#fb923c');
        g.addColorStop(1, st.isChoza ? '#78350f' : '#9a3412');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(fx, fy, fistR, 0, TAU);
        ctx.fill();
        ctx.stroke();
        // Knuckle ridges
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.arc(fx + k * fistR * 0.35, fy + fistR * 0.32, fistR * 0.22, 0, Math.PI);
          ctx.stroke();
        }
        // Red Akimichi armor plate + white bandage on forearm above fist
        ctx.fillStyle = st.isChoza ? '#92400e' : '#dc2626';
        ctx.fillRect(fx - fistR * 0.55, fy - fistR * 1.42, fistR * 1.1, fistR * 0.55);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(fx - fistR * 0.55, fy - fistR * 0.92, fistR * 1.1, 7);
      }

      // 2.5D parabolic flying boulders after impact
      for (const rk of st.rocks) {
        const rx = st.tx + rk.x, ry = st.ty + rk.y;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(rx, ry + 4, rk.r * 0.9, rk.r * 0.45, 0, 0, TAU);
        ctx.fill();
        ctx.save();
        ctx.translate(rx, ry - rk.z);
        ctx.rotate(rk.rot);
        ctx.fillStyle = '#78716c';
        ctx.strokeStyle = '#292524';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rk.r, 0); ctx.lineTo(0, -rk.r * 0.85); ctx.lineTo(-rk.r, 0); ctx.lineTo(0, rk.r * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 9. Burst Rings & Shockwaves
    for (const b of s.bursts) {
      const p = clamp(b.age / b.ttl, 0, 1);
      const rad = b.r * (0.28 + 0.78 * p);
      ctx.save();
      ctx.globalAlpha = (1 - p) * (b.kind === 'butterfly' ? 0.92 : 0.78);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.kind === 'butterfly' ? 13 * (1 - p * 0.6) : 5.5 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(b.x, b.y, rad, 0, TAU);
      ctx.stroke();
      if (b.ring) {
        ctx.strokeStyle = b.ring;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad * 0.84, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 10. Butterfly Chakra Petals & Starlight Dust (cap 72)
    for (const pt of s.petals) {
      const a = clamp(1 - pt.age / pt.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.88;
      ctx.fillStyle = pt.hue;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.r, pt.r * 0.58, pt.age * 4, 0, TAU);
      ctx.fill();
      if (pt.star) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * 0.35, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // 11. Brief Anime Impact Speed Lines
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
    G.JujutsuGrowth.registerQuantityConsumer('choji-kunai', (player, move) => ({ 碎岩連彈數: profile(player, move).shards }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-spiky-tank', (player, move) => ({ 肉彈戰車數: profile(player, move).count }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-mega-palm', (player, move) => ({ 超張手半徑: profile(player, move).radius }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-butterfly-bomb', (player, move) => ({ 蝶彈波數: profile(player, move).waves }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-super-stomp', (player, move) => ({ 巨人重砸數: profile(player, move).slams }));
  }

  // Three Colored Pills damage reduction + Lv.5 Chili Pill 24% HP high-tension Butterfly Guardian Save!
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
          s.invulnUntil = s.clock + 1.5;
          s.butterflyTimer = 6.0;
          s.overloadTimer = 6.0;
          s.overloadTier = 3;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.24));
          s.impactFrame = 0.18;
          spawnPetals(s, this.x, this.y, 44, 160);
          s.pillBeams.push({ x: this.x, y: this.y, color: '#ef4444', core: '#f472b6', tier: 3, age: 0, ttl: 0.65, guardian: true });
          s.bursts.push({ x: this.x, y: this.y, r: 260, age: 0, ttl: 0.55, color: '#ec4899', ring: '#22c55e', kind: 'butterfly' });
          for (const e of enemiesIn(this.x, this.y, 260)) {
            if (!stateLegal(s)) break;
            const ang = Math.atan2(e.y - this.y, e.x - this.x);
            dealDamage(s, e, 240, mPill, { bossMul: 0.22, kb: 175, kx: Math.cos(ang), ky: Math.sin(ang) });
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
        const tierName = s.overloadTimer > 0 ? (s.overloadTier >= 3 ? '辣椒過載' : s.overloadTier === 2 ? '咖哩過載' : '菠菜過載') : `熱量${Math.round(s.calorie)}%`;
        return { label: tierName, fraction: clamp(s.calorie / 100, 0, 1) };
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
