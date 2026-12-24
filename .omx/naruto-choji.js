/* Choji Akimichi (dex 30027) v4 — High-Craft 2.5D Anime VFX, True Growth Scaling, Body-Anchored Arms & 3D Axial Rolling Tank.
 *
 * Preserves all verified v3 gameplay loops & tank stats (HP 162, spd 120), while elevating every visual & physical detail:
 *   1. True Persistent Expansion: eating BBQ/Chips adds persistent `growthStacks` (1.0x -> 1.60x base, NEVER reset on Pill Overheat!),
 *      Overheat boosts to +0.35 (up to 1.95x), Lv.8 Super Expansion swells Choji to a towering 2.65x Giant for 3.8s!
 *   2. 100% Body-Anchored Cel-Shaded Arms (`drawCelArm`): Lv.1 Giant Arm Sweep, Lv.4 Dual Curved Shoulder Palms, and Lv.8
 *      2.65x Giant Choji slamming his OWN twin fists into the ground — zero floating hands appearing out of thin air!
 *   3. True 3D Axial Rolling Boulder (`G.ChojiArt.drawRollingBoulder`): horizontal roll CW right / CCW left, vertical roll renders
 *      a 2.5D barrel roller whose armor bands & white scarf genuinely roll top<->bottom instead of spinning flat like a fan!
 *   4. Naruto v6-tier 2.5D VFX: fluffy ninja smoke poofs, dust wakes, stretched sparks, crescent slash waves, `lighter` 2.5D
 *      squashed impact ellipses, dual counter-rotating dashed chakra wind rings & skyward magenta Butterfly pillar.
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
  const isLowFx = () => (G.Settings?.fx ?? 1) <= 0;

  function stateLegal(s) {
    const gs = G.Game?.state;
    return !!s && states.get(s.owner) === s && valid(s.owner) &&
      s.world === G.World && s.epoch === epoch() && gs !== 'over' && gs !== 'ui';
  }

  function removeSpeedBuffs(s) {
    if (!s) return;
    if (s.spdApplied && s.owner && Number.isFinite(s.owner.spdMul)) {
      s.owner.spdMul = Math.max(0.2, s.owner.spdMul - s.spdApplied);
      s.spdApplied = 0;
    }
  }

  function clear(owner) {
    if (owner) {
      const s = states.get(owner);
      if (s) removeSpeedBuffs(s);
      states.delete(owner);
      return;
    }
    for (const s of states.values()) removeSpeedBuffs(s);
    states.clear();
  }

  function stateFor(owner) {
    if (!valid(owner)) return null;
    let s = states.get(owner);
    if (s && (s.world !== G.World || s.epoch !== epoch())) {
      removeSpeedBuffs(s);
      states.delete(owner);
      s = null;
    }
    if (!s) {
      s = {
        owner, world: G.World, epoch: epoch(), clock: 0,
        prevX: owner.x, prevY: owner.y, aim: 0, moving: false,
        moveDirX: 1, moveDirY: 0,
        cooldowns: { kunai: 0.25, tank: 2.2, palm: 3.0, butterfly: 5.5, stomp: 4.2, food: 4.5 },
        pose: null,
        punchCount: 0,
        calorie: 0,                 // 0..100 Calorie metabolism gauge (feeds Pill Overheat)
        growthStacks: 0,            // Persistent food expansion stacks (NEVER reset on Overheat!)
        chipRageTimer: 0,           // 3s "Last Potato Chip" buff after eating food
        sizeScale: 1.0,             // Monotonic body scale read by choji-art.js (NEVER shrinks back once grown!)
        maxSizeScale: 1.0,          // Highest scale ever reached in this run (1.0 -> 1.60 -> 1.95 -> 2.65!)
        titanTimer: 0,              // 3.8s Super Expansion 2.65x giant window
        titanStepCd: 0,
        selfTankTimer: 0,           // >0: Choji HIMSELF is transformed into Spiky Human Boulder!
        selfTankRoll: 0,            // Distance-driven axial roll phase
        selfTankDustCd: 0,
        selfTankR: 58,
        selfTankDmg: 132,
        selfTankMove: null,
        selfTankHitCd: new Map(),
        selfTankBossDmg: new Map(),
        selfTankScorchCd: 0,
        overloadTimer: 0,           // 6s Overheat from Three Colored Pills
        overloadTier: 1,
        butterflyTimer: 0,          // >0: True 6.0s Butterfly Mode sprite transformation!
        butterflyMove: null,
        butterflyFinisherDone: false,
        pillTier: 0,                // 1: Spinach, 2: Curry, 3: Chili
        pillDmgMul: 1,
        pillDmgRed: 0,
        spdApplied: 0,
        saveUsed: false,
        invulnUntil: 0,
        lastSfxAt: 0,
        lastKillCount: G.Game?.st?.kills || 0,
        foods: [],                  // BBQ Meat & Potato Chip pickups on the ground (cap 5)
        punches: [],                // Lv.1 Body-anchored expanding giant arm sweeps
        kunais: [],                 // Lv.1 Bouncing shattered rock shards (NinjaToolBounce eligible)
        tanks: [],                  // Father Choza Double Tank companion boulder
        tankClashCd: new Map(),
        scorches: [],
        palms: [],                  // Lv.4 Shoulder-extended dual 5-finger giant palms
        shattered: new WeakMap(),
        shatterList: [],
        pillBeams: [],
        butterflies: [],            // 2.5D Butterfly Chakra Vortex ground arrays
        stomps: [],                 // Lv.8 2.65x Giant Choji body-anchored twin fist ground slams
        particles: [],              // Unified fluffy smoke poofs, dust wakes & stretched sparks
        petals: [],                 // Starlight butterfly petals (cap 72)
        bursts: [],                 // 2.5D squashed shockwave rings
        impactFrame: 0,
      };
      states.set(owner, s);
    }
    return s;
  }

  // --- High-Craft Particle Spawners (Naruto v6 style, low-FX safe) ---
  function pushParticle(s, p) {
    const cap = isLowFx() ? 80 : 180;
    if (s.particles.length >= cap) s.particles.shift();
    s.particles.push(p);
  }

  function spawnPoof(s, x, y, scale = 1, tint = '#f8fafc') {
    const n = isLowFx() ? 4 : Math.max(5, Math.round(7 * Math.min(1.6, scale)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.45;
      const spd = (24 + Math.random() * 44) * Math.min(1.6, scale);
      pushParticle(s, {
        kind: 'smoke',
        x: x + Math.cos(a) * 6 * scale,
        y: y + Math.sin(a) * 4 * scale,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.62 - 14 * scale,
        r: (9 + Math.random() * 6) * Math.min(1.8, scale),
        age: 0, life: 0.34 + Math.random() * 0.18,
        color: i % 3 === 0 ? '#e2e8f0' : tint,
      });
    }
  }

  function spawnDust(s, x, y, count = 4, color = '#d6c1a3') {
    const n = isLowFx() ? Math.max(1, Math.floor(count * 0.5)) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const spd = 18 + Math.random() * 42;
      pushParticle(s, {
        kind: 'smoke',
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.45 - 12,
        r: 7 + Math.random() * 5,
        age: 0, life: 0.30 + Math.random() * 0.16,
        color,
      });
    }
  }

  function spawnSparks(s, x, y, count = 6, color = '#fde047') {
    const n = isLowFx() ? Math.max(2, Math.floor(count * 0.5)) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const spd = 95 + Math.random() * 145;
      pushParticle(s, {
        kind: 'spark',
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.85,
        len: 8 + Math.random() * 9,
        age: 0, life: 0.20 + Math.random() * 0.12,
        color,
      });
    }
  }

  function qtyBonus(owner, move) {
    if (!owner) return 0;
    const base = G.Quantity?.extra ? G.Quantity.extra(owner, move) : Math.max(0, Math.floor(owner.quantityPicks || owner.extraProjectiles || 0));
    return clamp(base, 0, 8);
  }

  function giantMul(owner) {
    return clamp(G.Giant?.areaMul ? G.Giant.areaMul(owner) : (owner?.giantScale || 1), 1, 2.4);
  }

  function cdMul(owner) {
    return clamp(owner?.cdMul || 1, 0.4, 1.5);
  }

  function atkScale(owner, move) {
    const atk = (owner?.atk || 1.32) * (owner?.dmgMul || 1);
    const s = states.get(owner);
    const pillMul = s?.pillDmgMul || 1;
    const chipMul = (s?.chipRageTimer || 0) > 0 ? 1.18 : 1;
    const cloneMul = isSelfClone(owner) ? 0.55 : 1;
    const moveMul = move?.dmgMul || 1;
    return atk * pillMul * chipMul * cloneMul * moveMul;
  }

  function baseGrowthScale(s) {
    if (!s) return 1;
    const lvBonus = Math.floor(((s.owner?.lvl || 1) - 1) / 2);
    const totalStacks = Math.min(12, (s.growthStacks || 0) + lvBonus);
    return 1.0 + totalStacks * 0.05; // 1.0x -> 1.60x persistent giant-bruiser build!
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
    const bodyMul = Math.min(1.55, baseGrowthScale(s));

    if (mode === 'choji-kunai') {
      const bounces = 2 + Math.floor(lv / 2) + (G.NinjaToolBounce?.count ? G.NinjaToolBounce.count(owner) : 0);
      return {
        cd: Math.max(0.56, (bGlow ? 0.78 : 1.50 - (lv - 1) * 0.09) * cm),
        shards: Math.min(6, 2 + Math.floor((lv + 1) / 2) + Math.floor(qb / 2)),
        bounces: Math.min(7, bounces),
        punchDmg: Math.round((56 + (lv - 1) * 16) * atkScale(owner, move) * (bGlow ? 1.28 : 1)),
        shardDmg: Math.round((34 + (lv - 1) * 10) * atkScale(owner, move) * (bGlow ? 1.25 : 1)),
        sweepR: Math.round((168 + (lv - 1) * 14) * bodyMul * (bGlow ? 1.18 : 1) * Math.min(1.35, gm)),
        fistSize: Math.round((64 + lv * 6) * bodyMul * (bGlow ? 1.2 : 1)),
        range: Math.round(350 + lv * 18),
        splashR: lv >= 4 ? Math.round(54 * gm) : 0,
      };
    }
    if (mode === 'choji-spiky-tank') {
      const stage = (over || (s?.pillTier || 0) >= 3 || bGlow) ? 3
        : (lv >= 3 || (s?.pillTier || 0) >= 2 || (s?.calorie || 0) >= 50) ? 2 : 1;
      return {
        cd: Math.max(4.8, (7.0 - (lv - 1) * 0.35) * cm),
        dur: Math.min(4.0, 2.8 + (lv - 1) * 0.20),
        doubleChoza: lv >= 4 || over,
        radius: Math.round((58 + (lv - 1) * 5.5) * Math.min(1.4, bodyMul) * (stage === 3 ? 1.15 : 1.0) * Math.min(1.4, gm)),
        dmg: Math.round((132 + (lv - 1) * 38) * atkScale(owner, move) * (stage === 3 ? 1.28 : stage === 2 ? 1.12 : 1)),
        stage,
        flame: stage === 3,
      };
    }
    if (mode === 'choji-mega-palm') {
      return {
        cd: Math.max(4.4, (6.4 - (lv - 1) * 0.36) * cm * (over ? 0.84 : 1)),
        reach: Math.round((128 + (lv - 1) * 8) * Math.min(1.4, bodyMul)),
        radius: Math.round((162 + (lv - 1) * 15) * Math.min(1.4, bodyMul) * (bGlow ? 1.2 : 1) * Math.min(1.4, gm)),
        dmg: Math.round((275 + (lv - 1) * 76) * atkScale(owner, move)),
        doubleClap: lv >= 4,
        extraWave: qb >= 1,
        pullMax: (s?.pillTier || 0) >= 2 ? 102 : 76,
        shatterDur: bGlow ? 4.5 : 3.5,
      };
    }
    if (mode === 'choji-three-pills') {
      const tier = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
      return {
        cd: 0,
        tier,
        radius: Math.round((185 + (lv - 1) * 14) * Math.min(1.45, gm)),
        burstDmg: Math.round((220 + (lv - 1) * 65) * atkScale(owner, move)),
        spdBonus: tier >= 1 ? 0.04 : 0,
        dmgRed: tier >= 2 ? 0.05 : 0,
        dmgMul: tier >= 3 ? 1.28 : (tier >= 2 ? 1.12 : 1.05),
      };
    }
    if (mode === 'choji-butterfly-bomb') {
      const redPillBoost = over ? 1.20 : 1.0;
      const radBoost = over ? 1.10 : 1.0;
      return {
        cd: Math.max(18.5, (24.0 - (lv - 1) * 0.90) * cm),
        dur: 6.0,
        coreR: Math.round((320 + (lv - 1) * 22) * radBoost * Math.min(1.5, gm)),
        outerR: Math.round((465 + (lv - 1) * 22) * radBoost * Math.min(1.5, gm)),
        waves: lv >= 3 ? 3 : 2,
        dmg: Math.round((2750 + (lv - 1) * 680) * atkScale(owner, move) * redPillBoost),
      };
    }
    if (mode === 'choji-super-stomp') {
      return {
        cd: Math.max(6.2, (8.8 - (lv - 1) * 0.42) * cm),
        radius: Math.round((256 + (lv - 1) * 20) * Math.min(1.35, bodyMul) * (bGlow ? 1.16 : 1) * Math.min(1.45, gm)),
        slams: Math.min(3, 2 + (qb >= 1 || lv >= 4 || bGlow ? 1 : 0)),
        dmg: Math.round((1050 + (lv - 1) * 270) * atkScale(owner, move)),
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

  function markShattered(s, enemy, dur) {
    s.shattered.set(enemy, s.clock + dur);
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
      move?.digiMode === 'choji-butterfly-bomb' ? '#38bdf8'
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
        const pull = Math.min(d, 380 * strength * 0.016);
        g.x += ((x - g.x) / d) * pull;
        g.y += ((y - g.y) / d) * pull;
      }
    }
  }

  function destroyHostileBulletsNear(x, y, r) {
    const projs = G.Projectiles?.list || G.Projectiles?.items;
    if (!Array.isArray(projs)) return;
    for (let i = projs.length - 1; i >= 0; i--) {
      const pr = projs[i];
      if (!pr || pr.friendly || pr.owner === G.Game?.player) continue;
      if (dist(x, y, pr.x, pr.y) <= r) {
        try { G.Projectiles.remove?.(pr); } catch (_) {}
      }
    }
  }

  function spawnPetals(s, x, y, count, spread = 90) {
    const cap = isLowFx() ? 36 : 72;
    for (let i = 0; i < count; i++) {
      if (s.petals.length >= cap) s.petals.shift();
      const ang = Math.random() * TAU;
      const spd = 38 + Math.random() * 135;
      s.petals.push({
        x: x + (Math.random() - 0.5) * spread,
        y: y + (Math.random() - 0.5) * spread * 0.72,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.78 - 28,
        r: 3.5 + Math.random() * 5.0,
        age: 0, ttl: 0.78 + Math.random() * 0.75,
        hue: Math.random() < 0.45 ? '#38bdf8' : (Math.random() < 0.5 ? '#7dd3fc' : '#e0f2fe'),
        star: Math.random() < 0.42,
      });
    }
  }

  // --- Core Loop: BBQ Meat & Potato Chip Pickups (add PERSISTENT growthStacks!) ---
  function spawnFoodPickup(s, x, y) {
    if (s.foods.length >= 5) s.foods.shift();
    if (G.World?.isWall?.(x, y)) return;
    s.foods.push({
      id: ++serial, x, y, age: 0, ttl: 18.0, bobPhase: Math.random() * TAU,
    });
  }

  function tickFoods(s, dt) {
    const owner = s.owner;
    s.cooldowns.food -= dt;
    if (s.cooldowns.food <= 0) {
      s.cooldowns.food = 9.0;
      const ang = Math.random() * TAU;
      const rad = 140 + Math.random() * 120;
      spawnFoodPickup(s, owner.x + Math.cos(ang) * rad, owner.y + Math.sin(ang) * rad);
    }

    const curKills = G.Game?.st?.kills || 0;
    if (curKills > s.lastKillCount && owner === G.Game.player) {
      const gained = curKills - s.lastKillCount;
      s.lastKillCount = curKills;
      if (gained >= 1 && Math.random() < 0.11 && s.foods.length < 5) {
        const ang = Math.random() * TAU;
        spawnFoodPickup(s, owner.x + Math.cos(ang) * 95, owner.y + Math.sin(ang) * 95);
      }
    }

    for (let i = s.foods.length - 1; i >= 0; i--) {
      const f = s.foods[i];
      f.age += dt;
      if (f.age >= f.ttl) { s.foods.splice(i, 1); continue; }
      const d = dist(owner.x, owner.y, f.x, f.y);
      if (d <= 82 && d > 4) {
        const pull = Math.min(d, 310 * dt);
        f.x += ((owner.x - f.x) / d) * pull;
        f.y += ((owner.y - f.y) / d) * pull;
      }
      if (d <= 36) {
        s.foods.splice(i, 1);
        if (owner.maxHp > 0 && owner.hp < owner.maxHp) {
          owner.hp = Math.min(owner.maxHp, Math.round(owner.hp + owner.maxHp * 0.025));
        }
        s.growthStacks = Math.min(12, s.growthStacks + 1); // PERSISTENT body expansion!
        s.chipRageTimer = 3.0;
        addCalorie(s, 24);
        spawnPoof(s, owner.x, owner.y - 18, 0.9, '#fef08a');
        spawnSparks(s, owner.x, owner.y - 18, 6, '#fde047');
        s.bursts.push({ x: owner.x, y: owner.y, r: 54 * s.sizeScale, age: 0, ttl: 0.28, color: '#fde047', ring: '#fb923c', kind: 'food' });
        playSfx(s, 'xp');
      }
    }
  }

  // --- Skill 4 Trigger: Three Colored Pills Swallow Beam + Tier Overheat (NEVER resets growthStacks!) ---
  function triggerCalorieOverheat(s, move) {
    const p = profile(s.owner, move);
    s.calorie = 0; // Only consumes calorie meter; persistent growthStacks remain & body expands +0.35!
    s.overloadTimer = 6.0;
    s.overloadTier = p.tier;
    s.maxSizeScale = Math.max(s.maxSizeScale || 1, Math.min(1.95, baseGrowthScale(s) + 0.35));
    const colMain = p.tier >= 3 ? '#ef4444' : p.tier === 2 ? '#eab308' : '#22c55e';
    const colCore = p.tier >= 3 ? '#fecaca' : p.tier === 2 ? '#fef08a' : '#bbf7d0';
    spawnPoof(s, s.owner.x, s.owner.y - 18, 1.35, colCore);
    spawnSparks(s, s.owner.x, s.owner.y - 20, 10, colCore);
    s.pillBeams.push({
      x: s.owner.x, y: s.owner.y,
      color: colMain, core: colCore, tier: p.tier,
      age: 0, ttl: 0.52, guardian: false,
    });
    s.bursts.push({ x: s.owner.x, y: s.owner.y, r: p.radius, age: 0, ttl: 0.52, color: colMain, ring: colCore, kind: 'calorie' });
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

  // --- Skill 1: Partial Multi-Size: Body-Anchored Giant Arm Sweep ---
  function spawnRockShards(s, move, p, ox, oy, baseAng, count, rage) {
    const spreadStep = count > 1 ? 0.25 : 0;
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
        dmg: Math.round(p.shardDmg * (rage ? 1.25 : 1)),
        splashR: p.splashR,
        bouncesLeft: p.bounces,
        rage,
        butterfly: s.butterflyTimer > 0,
        age: 0, ttl: p.range / spd + 0.35,
        seen: new Set(),
        trail: [],
      });
    }
  }

  function castKunai(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.range + 20);
    if (!list.length) { s.cooldowns.kunai = 0.22; return; }
    list.sort((a, b) => dist(s.owner.x, s.owner.y, a.x, a.y) - dist(s.owner.x, s.owner.y, b.x, b.y));
    const lead = list[0];
    const baseAng = Math.atan2(lead.y - s.owner.y, lead.x - s.owner.x);
    s.aim = baseAng;
    setPose(s, 'kunai', baseAng, 0.28);

    s.punchCount = (s.punchCount + 1) % 4;
    const rage = s.punchCount === 0 || s.chipRageTimer > 0 || s.calorie >= 80;
    const bGlow = s.butterflyTimer > 0;
    const sweepR = Math.round(p.sweepR * (rage ? 1.15 : 1));
    const fistSize = Math.round(p.fistSize * (rage ? 1.28 : 1));
    const punchDmg = Math.round(p.punchDmg * (rage ? 1.30 : 1));

    spawnPoof(s, s.owner.x + Math.cos(baseAng) * 14, s.owner.y - 20 * s.sizeScale, 0.75 * Math.min(1.5, s.sizeScale));
    s.punches.push({
      id: ++serial, move,
      ox: s.owner.x, oy: s.owner.y,
      baseAng, curAng: baseAng - 1.12,
      sweepR, fistSize,
      rage, bGlow, flame: s.overloadTimer > 0,
      age: 0, dur: bGlow ? 0.22 : 0.28,
      hitDone: false,
      dmg: punchDmg, p,
    });
    s.cooldowns.kunai = p.cd;
  }

  // --- Skill 2: Spiky Human Boulder (3D Axial Self-Roll + Father Choza Double Tank!) ---
  function spawnChozaTank(s, move, p, ang) {
    if (s.tanks.length >= 2) s.tanks.shift();
    s.tanks.push({
      id: ++serial, move,
      x: s.owner.x + Math.cos(ang) * 44,
      y: s.owner.y + Math.sin(ang) * 44,
      vx: Math.cos(ang) * 365,
      vy: Math.sin(ang) * 365,
      dirX: Math.cos(ang),
      dirY: Math.sin(ang),
      speed: 365,
      r: Math.round(p.radius * 1.05),
      dmg: Math.round(p.dmg * 0.90),
      stage: p.stage,
      flame: p.flame,
      bouncesLeft: 5,
      roll: 0,
      dustCd: 0,
      age: 0, ttl: p.dur + 0.6,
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

    s.selfTankTimer = p.dur;
    s.selfTankR = p.radius;
    s.selfTankDmg = p.dmg;
    s.selfTankMove = move;
    s.selfTankHitCd.clear();
    s.selfTankBossDmg.clear();
    spawnPoof(s, s.owner.x, s.owner.y - 14, 1.35);
    spawnSparks(s, s.owner.x, s.owner.y - 14, 8, p.flame ? '#fef08a' : '#fde047');
    s.bursts.push({
      x: s.owner.x, y: s.owner.y, r: p.radius * 1.45, age: 0, ttl: 0.30,
      color: p.flame ? '#ef4444' : '#dc2626', ring: '#fde047', kind: 'tank-impact',
    });
    playSfx(s, 'hit');

    if (p.doubleChoza) spawnChozaTank(s, move, p, baseAng + 0.34);
    s.cooldowns.tank = p.cd;
  }

  // --- Skill 3: Partial Multi-Size: Dual Shoulder-Extended Curved Super Open Hand Slap ---
  function castMegaPalm(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 340);
    if (!list.length) { s.cooldowns.palm = 0.35; return; }
    const target = densestCluster(s.owner.x, s.owner.y, 320) || list[0];
    const aim = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    s.aim = aim;
    setPose(s, 'palm', aim, 0.46);

    const bGlow = s.butterflyTimer > 0;
    const over = s.overloadTimer > 0;
    const perp = aim + Math.PI * 0.5;
    spawnPoof(s, s.owner.x + Math.cos(perp) * 20, s.owner.y - 22 * s.sizeScale, 0.8);
    spawnPoof(s, s.owner.x - Math.cos(perp) * 20, s.owner.y - 22 * s.sizeScale, 0.8);
    s.palms.push({
      id: ++serial, move,
      aim, reach: p.reach, r: p.radius, dmg: p.dmg,
      pullMax: p.pullMax, shatterDur: p.shatterDur,
      age: 0, clapAt: 0.25, ttl: 0.58,
      rotOffset: 0,
      clapped: false,
      extraWave: p.extraWave,
      bGlow, over,
    });
    if (p.doubleClap) {
      s.palms.push({
        id: ++serial, move,
        aim, reach: p.reach, r: Math.round(p.radius * 1.06), dmg: Math.round(p.dmg * 0.72),
        pullMax: p.pullMax, shatterDur: p.shatterDur,
        age: -0.22, clapAt: 0.25, ttl: 0.58,
        rotOffset: 0.55,
        clapped: false,
        extraWave: false,
        bGlow, over,
      });
    }
    s.cooldowns.palm = p.cd;
  }

  // --- Skill 5: Butterfly Mode 6.0s True Transformation & 2.5D Chakra Vortex ---
  function fireButterflyExplosion(s, move, p, tx, ty, frac, isOpening) {
    s.impactFrame = isOpening ? 0.12 : 0.18;
    playSfx(s, 'blast');
    spawnPoof(s, tx, ty - 16, isOpening ? 1.3 : 1.7, '#e0f2fe');
    spawnSparks(s, tx, ty - 16, isOpening ? 12 : 18, '#38bdf8');
    spawnPetals(s, tx, ty, isOpening ? 24 : 38, p.coreR * 0.8);
    s.bursts.push({
      x: tx, y: ty, r: isOpening ? p.coreR * 0.92 : p.outerR,
      age: 0, ttl: 0.62,
      color: s.overloadTimer > 0 ? '#0ea5e9' : '#38bdf8',
      ring: '#e0f2fe', kind: 'butterfly',
    });
    s.butterflies.push({
      id: ++serial, tx, ty,
      coreR: isOpening ? p.coreR * 0.78 : p.coreR,
      outerR: isOpening ? p.outerR * 0.75 : p.outerR,
      age: 0, ttl: isOpening ? 1.15 : 1.65,
      isOpening,
    });
    const rad = isOpening ? p.coreR * 0.92 : p.outerR;
    const targets = enemiesIn(tx, ty, rad);
    for (const e of targets) {
      if (!stateLegal(s)) return;
      const d = dist(tx, ty, e.x, e.y);
      const raw = Math.round(p.dmg * frac * (d <= p.coreR ? 1.0 : 0.74));
      const hadShatter = isShattered(s, e);
      const ang = Math.atan2(e.y - ty, e.x - tx);
      dealDamage(s, e, raw, move, {
        bossMul: 0.17, bossCapFrac: isOpening ? 0.08 : 0.14,
        shatterHeavy: true, critBonus: 0.24,
        kb: 115, kx: Math.cos(ang), ky: Math.sin(ang),
      });
      if (!stateLegal(s)) return;
      if (hadShatter && !isOpening) {
        s.bursts.push({ x: e.x, y: e.y, r: 88, age: 0, ttl: 0.26, color: '#38bdf8', ring: '#e0f2fe', kind: 'chain' });
        for (const ce of enemiesIn(e.x, e.y, 88)) {
          if (!stateLegal(s)) return;
          if (ce === e) continue;
          dealDamage(s, ce, Math.round(raw * 0.25), move, { bossMul: 0.12, bossCapFrac: 0.04 });
        }
      }
    }
    magnetAllGems(s.owner.x, s.owner.y, isOpening ? 360 : 620, 4.5);
  }

  function castButterflyBomb(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, p.outerR);
    if (list.length < 2) { s.cooldowns.butterfly = 0.6; return; }

    s.butterflyTimer = p.dur;
    s.butterflyMove = move;
    s.butterflyFinisherDone = false;
    setPose(s, 'butterfly', s.aim, 0.55);
    fireButterflyExplosion(s, move, p, s.owner.x, s.owner.y, 0.36, true);
    s.cooldowns.butterfly = p.cd;
  }

  // --- Skill 6: Super Expansion: 2.65x Towering Giant Choji Slamming His OWN Fists! ---
  function makeCracks(r, count = 10) {
    const cracks = [];
    for (let k = 0; k < count; k++) {
      const a = (k * TAU) / count + (Math.random() - 0.5) * 0.24;
      const pts = [{ x: 0, y: 0 }];
      for (let seg = 1; seg <= 3; seg++) {
        const cur = (seg / 3) * r * (0.82 + Math.random() * 0.22);
        const jitter = (Math.random() - 0.5) * 0.24;
        pts.push({ x: Math.cos(a + jitter) * cur, y: Math.sin(a + jitter) * cur * 0.62 });
      }
      cracks.push(pts);
    }
    return cracks;
  }

  function makeRocks(count = 10) {
    const rocks = [];
    for (let k = 0; k < count; k++) {
      const a = Math.random() * TAU;
      const spd = 95 + Math.random() * 175;
      rocks.push({
        x: 0, y: 0, z: 8,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.64,
        vz: 185 + Math.random() * 145,
        r: 6 + Math.random() * 7.5,
        rot: Math.random() * TAU, vrot: (Math.random() - 0.5) * 10,
      });
    }
    return rocks;
  }

  function castSuperStomp(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 380);
    if (!list.length) { s.cooldowns.stomp = 0.4; return; }
    // Physically expand Choji into a towering 2.65x Giant permanently!
    s.titanTimer = 3.8;
    s.maxSizeScale = Math.max(s.maxSizeScale || 1, 2.65);
    s.titanStepCd = 0.25;
    spawnPoof(s, s.owner.x, s.owner.y - 24, 1.85);
    spawnDust(s, s.owner.x, s.owner.y, 8);
    setPose(s, 'stomp', s.aim, 0.62);

    for (let k = 0; k < p.slams; k++) {
      const isBoth = p.slams >= 3 && k === 2;
      const side = k === 0 ? -1 : (k === 1 ? 1 : 0);
      const offAng = s.aim + (k === 0 ? -0.45 : (k === 1 ? 0.45 : 0));
      const offDist = isBoth ? 132 : 126;
      const tx = s.owner.x + Math.cos(offAng) * offDist;
      const ty = s.owner.y + Math.sin(offAng) * offDist * 0.85;
      const isChoza = p.slams >= 2 && k === 1;
      const rad = isBoth ? Math.round(p.radius * 1.12) : p.radius;
      s.stomps.push({
        id: ++serial, move,
        side, isBoth, isChoza,
        ang: offAng, dist: offDist,
        tx, ty, r: rad,
        dmg: Math.round(p.dmg * (isBoth ? 0.92 : isChoza ? 0.72 : 1.0)),
        cracks: makeCracks(rad, 10),
        rocks: [],
        delay: k * 0.30,
        age: 0, impactAt: 0.30, ttl: 1.08,
        impacted: false,
      });
    }
    s.cooldowns.stomp = p.cd;
  }

  function syncBodyAndSpeed(s) {
    const owner = s.owner;
    const base = baseGrowthScale(s);
    const wantSize = s.titanTimer > 0
      ? 2.65
      : (s.overloadTimer > 0 ? Math.min(1.95, base + 0.35) : base);
    // Strictly monotonic body expansion: once Choji grows larger, he NEVER shrinks back down!
    s.maxSizeScale = Math.max(s.maxSizeScale || 1, wantSize);
    s.sizeScale += (s.maxSizeScale - s.sizeScale) * 0.28;

    const mPill = moveByMode(owner, 'choji-three-pills');
    if (mPill) {
      const p = profile(owner, mPill);
      s.pillTier = p.tier;
      s.pillDmgMul = p.dmgMul;
      s.pillDmgRed = p.dmgRed;
    } else {
      s.pillTier = 0; s.pillDmgMul = 1; s.pillDmgRed = 0;
    }

    const pillSpd = mPill ? profile(owner, mPill).spdBonus : 0;
    const tankSpd = s.selfTankTimer > 0 ? 0.32 : 0;
    const buttSpd = s.butterflyTimer > 0 ? 0.20 : 0;
    const wantSpd = pillSpd + tankSpd + buttSpd;
    if (Math.abs(wantSpd - s.spdApplied) > 1e-4 && Number.isFinite(owner.spdMul)) {
      owner.spdMul = Math.max(0.2, owner.spdMul + (wantSpd - s.spdApplied));
      s.spdApplied = wantSpd;
    }
  }

  function tickSelfTank(s, dt) {
    if (s.selfTankTimer <= 0) return;
    s.selfTankTimer = Math.max(0, s.selfTankTimer - dt);
    s.selfTankDustCd -= dt;
    if (s.selfTankDustCd <= 0) {
      s.selfTankDustCd = 0.08;
      spawnDust(s, s.owner.x - s.moveDirX * 20, s.owner.y + 4 - s.moveDirY * 12, 3, '#ebe3d3');
      spawnSparks(s, s.owner.x - s.moveDirX * 14, s.owner.y + 2, 2, (s.overloadTimer > 0 || s.butterflyTimer > 0) ? '#38bdf8' : '#fb923c');
    }

    destroyHostileBulletsNear(s.owner.x, s.owner.y, s.selfTankR + 14);
    magnetAllGems(s.owner.x, s.owner.y, s.selfTankR + 65, 2.2);

    if (s.overloadTimer > 0 || s.butterflyTimer > 0) {
      s.selfTankScorchCd -= dt;
      if (s.selfTankScorchCd <= 0) {
        s.selfTankScorchCd = 0.24;
        if (s.scorches.length >= 14) s.scorches.shift();
        s.scorches.push({
          move: s.selfTankMove, x: s.owner.x, y: s.owner.y,
          r: Math.round(s.selfTankR * 0.72),
          dmg: Math.round(s.selfTankDmg * 0.32),
          age: 0, ttl: 2.0, tickCd: 0.3,
        });
      }
    }

    const targets = enemiesIn(s.owner.x, s.owner.y, s.selfTankR);
    for (const e of targets) {
      if (!stateLegal(s)) return;
      if (s.clock < (s.selfTankHitCd.get(e) || 0)) continue;
      const boss = isBossEnemy(e);
      if (boss && (s.selfTankBossDmg.get(e) || 0) >= Math.max(30, (e.maxHp || 1000) * 0.16)) {
        s.selfTankHitCd.set(e, s.clock + 0.4);
        continue;
      }
      s.selfTankHitCd.set(e, s.clock + (boss ? 0.34 : 0.22));
      const ang = Math.atan2(e.y - s.owner.y, e.x - s.owner.x);
      const dealt = dealDamage(s, e, s.selfTankDmg, s.selfTankMove, {
        bossMul: 0.20, bossCapFrac: 0.038,
        kb: 52, kx: Math.cos(ang), ky: Math.sin(ang),
      });
      if (!stateLegal(s)) return;
      if (dealt > 0) spawnSparks(s, e.x, e.y - 10, 3, '#fde047');
      if (boss && dealt > 0) s.selfTankBossDmg.set(e, (s.selfTankBossDmg.get(e) || 0) + dealt);
      if (dealt > 0) addCalorie(s, 3);
    }
  }

  function tickPunches(s, dt) {
    for (let i = s.punches.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const pn = s.punches[i];
      pn.age += dt;
      pn.ox = s.owner.x;
      pn.oy = s.owner.y;
      const prog = clamp(pn.age / pn.dur, 0, 1);
      pn.curAng = pn.baseAng - 1.12 + prog * 2.24;
      if (pn.age >= pn.dur) { s.punches.splice(i, 1); continue; }

      if (!pn.hitDone && prog >= 0.42) {
        pn.hitDone = true;
        const targets = enemiesIn(pn.ox, pn.oy, pn.sweepR);
        let firstHit = null;
        let bonusShard = 0;
        for (const e of targets) {
          if (!stateLegal(s)) return;
          const ea = Math.atan2(e.y - pn.oy, e.x - pn.ox);
          let diff = ea - pn.baseAng;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          if (Math.abs(diff) > 1.25 && dist(pn.ox, pn.oy, e.x, e.y) > 58) continue;
          if (!firstHit) firstHit = e;
          const hadShatter = isShattered(s, e);
          const dealt = dealDamage(s, e, pn.dmg, pn.move, {
            bossMul: 0.34, kx: Math.cos(ea), ky: Math.sin(ea), kb: 32,
          });
          if (!stateLegal(s)) return;
          if (dealt > 0) addCalorie(s, 4);
          if (hadShatter && bonusShard < 1) bonusShard = 1;
        }
        const sx = firstHit ? firstHit.x : (pn.ox + Math.cos(pn.baseAng) * pn.sweepR * 0.72);
        const sy = firstHit ? firstHit.y : (pn.oy + Math.sin(pn.baseAng) * pn.sweepR * 0.72);
        spawnSparks(s, sx, sy - 10, 7, pn.bGlow ? '#38bdf8' : '#fde047');
        spawnPoof(s, sx, sy - 8, 0.85);
        s.bursts.push({
          x: sx, y: sy, r: 62, age: 0, ttl: 0.26,
          color: pn.bGlow ? '#38bdf8' : (pn.rage ? '#ef4444' : '#fb923c'),
          ring: pn.bGlow ? '#e0f2fe' : '#fde047', kind: 'punch',
        });
        if (pn.bGlow) spawnPetals(s, sx, sy, 6, 48);
        spawnRockShards(s, pn.move, pn.p, sx, sy, pn.baseAng, pn.p.shards + bonusShard, pn.rage);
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
      if (G.World?.isWall?.(nx, ny)) { s.kunais.splice(i, 1); continue; }
      k.x = nx; k.y = ny;

      const hitList = enemiesIn(k.x, k.y, k.width * 0.9 + 8);
      let hitEnemy = null;
      for (const e of hitList) { if (!k.seen.has(e)) { hitEnemy = e; break; } }
      if (hitEnemy) {
        k.seen.add(hitEnemy);
        const dealt = dealDamage(s, hitEnemy, k.dmg, k.move, { bossMul: 0.34, kx: k.vx, ky: k.vy, kb: 0 });
        if (!stateLegal(s)) return;
        if (dealt > 0) { addCalorie(s, 3); spawnSparks(s, hitEnemy.x, hitEnemy.y - 8, 3, k.butterfly ? '#38bdf8' : '#fde047'); }

        const spR = k.splashR || (k.butterfly ? 46 : 0);
        if (spR > 0) {
          s.bursts.push({
            x: hitEnemy.x, y: hitEnemy.y, r: spR, age: 0, ttl: 0.22,
            color: k.butterfly ? '#38bdf8' : '#fb923c', ring: '#e0f2fe', kind: 'kunai',
          });
          for (const se of enemiesIn(hitEnemy.x, hitEnemy.y, spR)) {
            if (!stateLegal(s)) return;
            if (se === hitEnemy) continue;
            dealDamage(s, se, Math.round(k.dmg * 0.55), k.move, { bossMul: 0.20 });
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

  function tickChozaTanks(s, dt) {
    for (let i = s.tanks.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const t = s.tanks[i];
      t.age += dt;
      if (t.age >= t.ttl) { s.tanks.splice(i, 1); continue; }

      const dx = t.vx * dt, dy = t.vy * dt;
      t.roll += Math.hypot(dx, dy) * 0.095;
      t.dirX = t.vx / Math.max(1, t.speed);
      t.dirY = t.vy / Math.max(1, t.speed);

      t.dustCd -= dt;
      if (t.dustCd <= 0) {
        t.dustCd = 0.10;
        spawnDust(s, t.x - t.dirX * 16, t.y + 4 - t.dirY * 10, 2, '#d6c1a3');
      }

      let nx = t.x + dx, ny = t.y + dy, bounced = false;
      if (G.World?.isWall?.(nx, t.y)) { t.vx = -t.vx; bounced = true; nx = t.x; }
      if (G.World?.isWall?.(t.x, ny)) { t.vy = -t.vy; bounced = true; ny = t.y; }
      t.x = nx; t.y = ny;
      if (!bounced && dist(s.owner.x, s.owner.y, t.x, t.y) > 340) bounced = true;
      if (bounced) {
        if (t.bouncesLeft <= 0) { s.tanks.splice(i, 1); continue; }
        t.bouncesLeft--;
        const nxt = densestCluster(s.owner.x, s.owner.y, 320);
        const tx = nxt ? nxt.x : s.owner.x, ty = nxt ? nxt.y : s.owner.y;
        const a = Math.atan2(ty - t.y, tx - t.x);
        t.vx = Math.cos(a) * t.speed; t.vy = Math.sin(a) * t.speed;
      }

      if (s.selfTankTimer > 0 && dist(s.owner.x, s.owner.y, t.x, t.y) <= s.selfTankR + t.r + 22) {
        if (s.clock >= (s.tankClashCd.get(t.id) || 0)) {
          s.tankClashCd.set(t.id, s.clock + 1.4);
          const mx = (s.owner.x + t.x) * 0.5, my = (s.owner.y + t.y) * 0.5;
          playSfx(s, 'hit');
          spawnSparks(s, mx, my - 10, 12, '#fde047');
          spawnPoof(s, mx, my, 1.25);
          s.bursts.push({ x: mx, y: my, r: 185, age: 0, ttl: 0.38, color: '#f97316', ring: '#fef08a', kind: 'tank-impact' });
          for (const e of enemiesIn(mx, my, 185)) {
            if (!stateLegal(s)) return;
            dealDamage(s, e, Math.round(t.dmg * 1.25), t.move, { bossMul: 0.18, bossCapFrac: 0.06 });
          }
        }
      }

      for (const e of enemiesIn(t.x, t.y, t.r)) {
        if (!stateLegal(s)) return;
        if (s.clock < (t.hitCd.get(e) || 0)) continue;
        t.hitCd.set(e, s.clock + 0.28);
        dealDamage(s, e, t.dmg, t.move, { bossMul: 0.22, bossCapFrac: 0.04 });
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
          dealDamage(s, e, sc.dmg, sc.move, { bossMul: 0.18 });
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

      const tx = s.owner.x + Math.cos(p.aim) * p.reach;
      const ty = s.owner.y + Math.sin(p.aim) * p.reach;
      p.tx = tx; p.ty = ty;

      if (!p.clapped && p.age >= p.clapAt) {
        p.clapped = true;
        s.impactFrame = Math.max(s.impactFrame, 0.06);
        playSfx(s, 'hit');
        spawnPoof(s, tx, ty - 12, 1.35, '#e0f2fe');
        spawnDust(s, tx, ty + 4, 8, '#e7dfd0');
        spawnSparks(s, tx, ty - 12, 10, '#7dd3fc');
        s.bursts.push({
          x: tx, y: ty, r: p.r, age: 0, ttl: 0.40,
          color: p.over ? '#0ea5e9' : '#38bdf8',
          ring: '#e0f2fe', kind: 'palm-clap',
        });
        const targets = enemiesIn(tx, ty, p.r);
        for (const e of targets) {
          if (!stateLegal(s)) return;
          if (!isBossEnemy(e)) {
            const d = dist(tx, ty, e.x, e.y);
            if (d > 14) {
              const pull = Math.min(d * 0.62, p.pullMax);
              const nx = e.x + ((tx - e.x) / d) * pull;
              const ny = e.y + ((ty - e.y) / d) * pull;
              if (!G.World?.isWall?.(nx, ny)) { e.x = nx; e.y = ny; }
            }
          }
          markShattered(s, e, p.shatterDur);
          const dealt = dealDamage(s, e, p.dmg, p.move, { bossMul: 0.24, bossCapFrac: p.over ? 0.12 : 0.09 });
          if (!stateLegal(s)) return;
          if (dealt > 0) addCalorie(s, p.bGlow ? 6 : 3);
        }
        if (p.bGlow) spawnPetals(s, tx, ty, 12, p.r * 0.6);
      }
    }
  }

  function tickStomps(s, dt) {
    for (let i = s.stomps.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const st = s.stomps[i];
      if (st.delay > 0) { st.delay -= dt; continue; }
      st.age += dt;
      if (st.age >= st.ttl) { s.stomps.splice(i, 1); continue; }

      // Keep impact anchored around Giant Choji's body!
      if (!st.impacted) {
        st.tx = s.owner.x + Math.cos(st.ang) * st.dist;
        st.ty = s.owner.y + Math.sin(st.ang) * st.dist * 0.85;
      }

      for (const rk of st.rocks) {
        rk.x += rk.vx * dt; rk.y += rk.vy * dt;
        rk.vz -= 680 * dt; rk.z = Math.max(0, rk.z + rk.vz * dt);
        rk.rot += rk.vrot * dt;
      }

      if (!st.impacted && st.age >= st.impactAt) {
        st.impacted = true;
        st.rocks = makeRocks(10);
        s.impactFrame = Math.max(s.impactFrame, st.isBoth ? 0.14 : 0.09);
        playSfx(s, 'hit');
        spawnPoof(s, st.tx, st.ty - 6, 1.55, '#e7e5e4');
        spawnDust(s, st.tx, st.ty, 9, '#d6c1a3');
        spawnSparks(s, st.tx, st.ty - 10, 12, st.isChoza ? '#fde047' : '#38bdf8');
        s.bursts.push({
          x: st.tx, y: st.ty, r: st.r, age: 0, ttl: 0.54,
          color: st.isChoza ? '#d97706' : '#0ea5e9',
          ring: st.isChoza ? '#fde047' : '#e0f2fe', kind: 'stomp',
        });
        const targets = enemiesIn(st.tx, st.ty, st.r);
        for (const e of targets) {
          if (!stateLegal(s)) return;
          const hadShatter = isShattered(s, e);
          const ang = Math.atan2(e.y - st.ty, e.x - st.tx);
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
            bossMul: 0.22, bossCapFrac: 0.11,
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
      }
    }
  }

  function tickActor(owner, dt) {
    if (!valid(owner) || !(dt > 0)) return;
    const s = stateFor(owner);
    if (!stateLegal(s)) return;

    s.clock += dt;
    const dx = owner.x - s.prevX, dy = owner.y - s.prevY;
    const moved = Math.hypot(dx, dy);
    s.moving = moved > 0.35;
    if (moved > 0.45) {
      s.aim = Math.atan2(dy, dx);
      // Smooth normalized movement direction for true 3D axial boulder rolling
      const ndx = dx / moved, ndy = dy / moved;
      s.moveDirX += (ndx - s.moveDirX) * 0.35;
      s.moveDirY += (ndy - s.moveDirY) * 0.35;
      const ml = Math.hypot(s.moveDirX, s.moveDirY) || 1;
      s.moveDirX /= ml; s.moveDirY /= ml;
      s.selfTankRoll += moved * 0.095;
    } else if (s.selfTankTimer > 0) {
      s.selfTankRoll += dt * 3.8; // Idle charge-spin when player pauses briefly
    }
    s.prevX = owner.x; s.prevY = owner.y;

    if (s.pose) { s.pose.age += dt; if (s.pose.age >= s.pose.ttl) s.pose = null; }
    if (s.chipRageTimer > 0) s.chipRageTimer = Math.max(0, s.chipRageTimer - dt);
    if (s.overloadTimer > 0) s.overloadTimer = Math.max(0, s.overloadTimer - dt);
    if (s.impactFrame > 0) s.impactFrame = Math.max(0, s.impactFrame - dt);

    // Towering 2.65x Giant stomp dust footsteps (stays active once permanently expanded!)
    if (s.titanTimer > 0) s.titanTimer = Math.max(0, s.titanTimer - dt);
    if ((s.titanTimer > 0 || s.sizeScale >= 2.4) && s.moving) {
      s.titanStepCd -= dt;
      if (s.titanStepCd <= 0) {
        s.titanStepCd = 0.28;
        spawnDust(s, owner.x, owner.y + 4, 4, '#d6c1a3');
      }
    }

    if (s.butterflyTimer > 0) {
      s.butterflyTimer = Math.max(0, s.butterflyTimer - dt);
      if (Math.random() < dt * 16) spawnPetals(s, owner.x, owner.y - 24, 1, 52);
      if (!s.butterflyFinisherDone && s.butterflyTimer <= 0.65 && s.butterflyMove) {
        s.butterflyFinisherDone = true;
        const p = profile(owner, s.butterflyMove);
        fireButterflyExplosion(s, s.butterflyMove, p, owner.x, owner.y, 0.92, false);
      }
    }

    for (let i = s.shatterList.length - 1; i >= 0; i--) {
      const e = s.shatterList[i];
      if (!targetable(e) || !isShattered(s, e)) s.shatterList.splice(i, 1);
    }

    syncBodyAndSpeed(s);
    tickFoods(s, dt);

    const mKunai = moveByMode(owner, 'choji-kunai');
    if (mKunai) {
      s.cooldowns.kunai -= dt;
      if (s.cooldowns.kunai <= 0) castKunai(s, mKunai);
    }
    const mTank = moveByMode(owner, 'choji-spiky-tank');
    if (mTank) {
      s.cooldowns.tank -= dt;
      if (s.cooldowns.tank <= 0 && s.selfTankTimer <= 0) castSpikyTank(s, mTank);
    }
    const mPalm = moveByMode(owner, 'choji-mega-palm');
    if (mPalm) {
      s.cooldowns.palm -= dt;
      if (s.cooldowns.palm <= 0) castMegaPalm(s, mPalm);
    }
    const mButt = moveByMode(owner, 'choji-butterfly-bomb');
    if (mButt) {
      s.cooldowns.butterfly -= dt;
      if (s.cooldowns.butterfly <= 0 && s.butterflyTimer <= 0) castButterflyBomb(s, mButt);
    }
    const mStomp = moveByMode(owner, 'choji-super-stomp');
    if (mStomp) {
      s.cooldowns.stomp -= dt;
      if (s.cooldowns.stomp <= 0) castSuperStomp(s, mStomp);
    }

    tickSelfTank(s, dt);
    tickPunches(s, dt);
    tickKunais(s, dt);
    tickChozaTanks(s, dt);
    tickPalms(s, dt);
    tickStomps(s, dt);

    for (let i = s.butterflies.length - 1; i >= 0; i--) {
      s.butterflies[i].age += dt;
      if (s.butterflies[i].age >= s.butterflies[i].ttl) s.butterflies.splice(i, 1);
    }
    for (let i = s.pillBeams.length - 1; i >= 0; i--) {
      s.pillBeams[i].age += dt;
      if (s.pillBeams[i].age >= s.pillBeams[i].ttl) s.pillBeams.splice(i, 1);
    }
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const pt = s.particles[i];
      pt.age += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.92; pt.vy *= 0.92;
      if (pt.age >= pt.life) s.particles.splice(i, 1);
    }
    for (let i = s.petals.length - 1; i >= 0; i--) {
      const pt = s.petals[i];
      pt.age += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.95; pt.vy *= 0.95;
      if (pt.age >= pt.ttl) s.petals.splice(i, 1);
    }
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].ttl) s.bursts.splice(i, 1);
    }
  }

  // --- High-Craft 2.5D Ground Rendering (Naruto v6 Perspective: ry = rx * 0.64) ---
  function drawGround(ctx, s) {
    const owner = s.owner;

    // 1. Subtle 2.5D Calorie Aura & Soft Glowing Arc under Choji
    if (s.pillTier > 0 || s.calorie > 0 || s.butterflyTimer > 0) {
      const frac = clamp(s.calorie / 100, 0, 1);
      const col = s.butterflyTimer > 0 ? '#38bdf8'
        : s.overloadTimer > 0 ? (s.overloadTier >= 3 ? '#ef4444' : s.overloadTier === 2 ? '#eab308' : '#22c55e')
          : '#fb923c';
      const rr = Math.round(28 * Math.min(2.1, s.sizeScale));
      ctx.save();
      ctx.translate(owner.x, owner.y + 4);
      const aura = ctx.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr * 1.15);
      aura.addColorStop(0, 'rgba(0,0,0,0)');
      aura.addColorStop(0.75, s.butterflyTimer > 0 ? 'rgba(56,189,248,0.24)' : 'rgba(251,146,60,0.14)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.ellipse(0, 0, rr * 1.15, rr * 0.62, 0, 0, TAU); ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(0, 0, rr, rr * 0.50, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = s.overloadTimer > 0 || s.butterflyTimer > 0 ? 3.2 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0, 0, rr, rr * 0.50, 0, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * (s.overloadTimer > 0 || s.butterflyTimer > 0 ? 1 : frac));
      ctx.stroke();
      ctx.restore();
    }

    // 2. Fiery Scorch Patches (soft glowing embers)
    for (const sc of s.scorches) {
      const a = clamp(1 - sc.age / sc.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.36;
      const g = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.r);
      g.addColorStop(0, '#fde047'); g.addColorStop(0.45, '#ef4444'); g.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(sc.x, sc.y, sc.r, sc.r * 0.60, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 3. Lv.8 Super Expansion Crater & Subtle Tapered Earth Fissures
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      ctx.save();
      if (!st.impacted) {
        const p = clamp(st.age / st.impactAt, 0, 1);
        ctx.strokeStyle = st.isChoza ? 'rgba(251, 191, 36, 0.55)' : 'rgba(217, 119, 6, 0.58)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([12, 8]);
        ctx.lineDashOffset = -s.clock * 90;
        ctx.beginPath(); ctx.ellipse(st.tx, st.ty, st.r * (1.05 - p * 0.15), st.r * 0.62 * (1.05 - p * 0.15), 0, 0, TAU); ctx.stroke();
      } else {
        const fade = clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1);
        ctx.globalAlpha = fade * 0.90;
        const cr = ctx.createRadialGradient(st.tx, st.ty, 8, st.tx, st.ty, st.r * 0.72);
        cr.addColorStop(0, 'rgba(18, 10, 6, 0.80)');
        cr.addColorStop(0.45, 'rgba(42, 24, 12, 0.52)');
        cr.addColorStop(0.8, 'rgba(72, 42, 20, 0.22)');
        cr.addColorStop(1, 'rgba(72, 42, 20, 0)');
        ctx.fillStyle = cr;
        ctx.beginPath(); ctx.ellipse(st.tx, st.ty, st.r * 0.72, st.r * 0.46, 0, 0, TAU); ctx.fill();
        // Soft shaded earthen crater with two-tone sunlit rim mounds (NO flat black-outlined chocolate triangles!)
        ctx.save();
        const pit = ctx.createRadialGradient(st.tx, st.ty, 8, st.tx, st.ty, st.r * 0.56);
        pit.addColorStop(0, 'rgba(20, 12, 6, 0.86)');
        pit.addColorStop(0.50, 'rgba(58, 34, 16, 0.64)');
        pit.addColorStop(0.78, 'rgba(98, 66, 38, 0.34)');
        pit.addColorStop(1, 'rgba(98, 66, 38, 0)');
        ctx.fillStyle = pit;
        ctx.beginPath(); ctx.ellipse(st.tx, st.ty, st.r * 0.56, st.r * 0.36, 0, 0, TAU); ctx.fill();

        // Soft sculpted earthen rim mounds hugging the crater lip (gradient-lit, zero sticker outlines!)
        const chunks = 12;
        for (let ci = 0; ci < chunks; ci++) {
          const a = (ci * TAU) / chunks + 0.14;
          const rx = st.tx + Math.cos(a) * st.r * (0.44 + (ci % 3) * 0.05);
          const ry = st.ty + Math.sin(a) * st.r * (0.28 + (ci % 3) * 0.035);
          const mRx = 18 + (ci % 4) * 6;
          const mRy = 9 + (ci % 3) * 3;
          const mg = ctx.createRadialGradient(rx - 3, ry - 4, 2, rx, ry, mRx);
          mg.addColorStop(0, 'rgba(156, 122, 84, 0.72)');
          mg.addColorStop(0.65, 'rgba(88, 56, 32, 0.55)');
          mg.addColorStop(1, 'rgba(42, 24, 12, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath(); ctx.ellipse(rx, ry, mRx, mRy, a * 0.15, 0, TAU); ctx.fill();
        }

        // Subtle soft billowing beige impact dust ring
        for (let di = 0; di < 10; di++) {
          const a = (di * TAU) / 10 + 0.22;
          const dx = st.tx + Math.cos(a) * st.r * (0.52 + (di % 2) * 0.10);
          const dy = st.ty + Math.sin(a) * st.r * (0.33 + (di % 2) * 0.06);
          const dr = 26 + (di % 3) * 14;
          const dg = ctx.createRadialGradient(dx, dy, 4, dx, dy, dr);
          dg.addColorStop(0, `rgba(244, 236, 220, ${fade * 0.48})`);
          dg.addColorStop(1, 'rgba(214, 193, 163, 0)');
          ctx.fillStyle = dg;
          ctx.beginPath(); ctx.ellipse(dx, dy, dr * 1.3, dr * 0.76, 0, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. Lv.6 Butterfly Chakra Vortex & Soft Background Skyward Glow (BEHIND Choji so he stays razor sharp!)
    for (const b of s.butterflies) {
      const p = clamp(b.age / b.ttl, 0, 1);
      const fade = 1 - p;
      const curR = b.outerR * (0.45 + 0.55 * (1 - Math.pow(1 - Math.min(1, p * 2.2), 2.5)));
      ctx.save();
      ctx.translate(b.tx, b.ty);

      // Gentle background skyward aura beam (drawn BEHIND Choji — zero face whiteout!)
      if (p < 0.78) {
        const bp = p / 0.78;
        ctx.save();
        ctx.globalAlpha = (1 - bp) * 0.38;
        const bw = (b.isOpening ? 44 : 68) * (1 - bp * 0.35);
        const bg = ctx.createLinearGradient(-bw, 0, bw, 0);
        bg.addColorStop(0, 'rgba(14,165,233,0)');
        bg.addColorStop(0.32, 'rgba(56,189,248,0.55)');
        bg.addColorStop(0.5, 'rgba(186,230,253,0.75)');
        bg.addColorStop(0.68, 'rgba(56,189,248,0.55)');
        bg.addColorStop(1, 'rgba(14,165,233,0)');
        ctx.fillStyle = bg;
        ctx.fillRect(-bw, -460, bw * 2, 465);
        ctx.restore();
      }

      // Soft radial cyan floor aura (subtle so grass & Choji remain crisp!)
      const wash = ctx.createRadialGradient(0, 0, 18, 0, 0, curR * 0.92);
      wash.addColorStop(0, `rgba(56, 189, 248, ${fade * 0.16})`);
      wash.addColorStop(0.45, `rgba(14, 165, 233, ${fade * 0.18})`);
      wash.addColorStop(0.82, `rgba(2, 132, 199, ${fade * 0.08})`);
      wash.addColorStop(1, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = wash;
      ctx.beginPath(); ctx.ellipse(0, 0, curR * 0.92, curR * 0.56, 0, 0, TAU); ctx.fill();

      // Tapered curved crescent chakra wind-ribbons (pointed tips, organic swirl — zero TD radar feel!)
      ctx.globalCompositeOperation = 'lighter';
      for (let w = 0; w < 6; w++) {
        const a0 = s.clock * (w % 2 === 0 ? 2.4 : -1.9) + (w * TAU) / 6;
        const rr = curR * (0.36 + (w % 3) * 0.19);
        const span = 0.85 + (w % 2) * 0.42;
        const segs = 12;
        const ptsOut = [], ptsIn = [];
        const tilt = (w - 2.5) * 0.11;
        const ct = Math.cos(tilt), st = Math.sin(tilt);
        for (let j = 0; j <= segs; j++) {
          const u = j / segs;
          const th = a0 + u * span;
          const taper = Math.sin(u * Math.PI);
          const thick = (4.5 + (w % 2) * 2.5) * taper;
          const rx0 = Math.cos(th) * (rr + thick);
          const ry0 = Math.sin(th) * (rr + thick) * 0.58;
          const rx1 = Math.cos(th) * (rr - thick);
          const ry1 = Math.sin(th) * (rr - thick) * 0.58;
          ptsOut.push([rx0 * ct - ry0 * st, rx0 * st + ry0 * ct]);
          ptsIn.push([rx1 * ct - ry1 * st, rx1 * st + ry1 * ct]);
        }
        ctx.fillStyle = w % 2 === 0 ? `rgba(56, 189, 248, ${fade * 0.52})` : `rgba(224, 242, 254, ${fade * 0.46})`;
        ctx.beginPath();
        ctx.moveTo(ptsOut[0][0], ptsOut[0][1]);
        for (let j = 1; j <= segs; j++) ctx.lineTo(ptsOut[j][0], ptsOut[j][1]);
        for (let j = segs; j >= 0; j--) ctx.lineTo(ptsIn[j][0], ptsIn[j][1]);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Lv.4 Dual Shoulder-Extended Super Open Hand Slap (rendered BEHIND Choji's body so cuffs NEVER cover his torso!)
    const palmArt = G.ChojiArt;
    const pSc = Math.min(2.0, s.sizeScale || 1);
    for (const p of s.palms) {
      if (p.age < 0) continue;
      const t = clamp(p.age / p.clapAt, 0, 1);
      const fade = p.age > p.clapAt ? clamp(1 - (p.age - p.clapAt) / (p.ttl - p.clapAt), 0, 1) : 1;
      const gap = (1 - t * t) * p.r * 0.82;
      const perp = p.aim + Math.PI * 0.5 + p.rotOffset;
      const cx = p.tx ?? (owner.x + Math.cos(p.aim) * p.reach);
      const cy = p.ty ?? (owner.y + Math.sin(p.aim) * p.reach);

      for (const side of [-1, 1]) {
        const px = cx + Math.cos(perp) * side * gap;
        const py = cy + Math.sin(perp) * side * gap;
        // Symmetrical shoulder sockets behind Choji's red torso armor (exact shoulder-blade height!)
        const shX = owner.x + side * Math.round(13 * pSc);
        const shY = owner.y - Math.round(20 * pSc);

        if (t < 0.82) {
          const agap = gap + p.r * 0.16;
          const ax = cx + Math.cos(perp) * side * agap;
          const ay = cy + Math.sin(perp) * side * agap;
          palmArt?.drawArmSprite?.(ctx, 'armPalm', shX, shY, ax, ay, {
            flipY: side < 0,
            alpha: fade * 0.20,
            thicknessMul: 0.64,
            maxScaleY: 0.42,
          });
        }

        // Glowing cyan palm aura around the open hand!
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fade * 0.68;
        const pg = ctx.createRadialGradient(px, py, 2, px, py, 30);
        pg.addColorStop(0, 'rgba(224,242,254,0.68)');
        pg.addColorStop(0.55, 'rgba(56,189,248,0.40)');
        pg.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(px, py, 30, 0, TAU); ctx.fill();
        ctx.restore();

        palmArt?.drawArmSprite?.(ctx, 'armPalm', shX, shY, px, py, {
          flipY: side < 0,
          alpha: fade,
          thicknessMul: 0.68,
          maxScaleY: 0.44,
        });
      }
    }

    // 6. Shattered Armor Debuff — subtle glowing 2.5D ring under enemy feet (NO crude orange X!)
    for (const e of s.shatterList) {
      if (!targetable(e)) continue;
      const rr = (e.r || 14) + 6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = s.clock * 36;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 3, rr, rr * 0.56, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  // --- High-Craft Air VFX & Body-Anchored Props ---
  function drawAir(ctx, s) {
    const owner = s.owner;
    const art = G.ChojiArt;
    const sc = s.sizeScale || 1;
    // Actual sprite height is ~64*sc with anchor at feet; shoulders sit at ~26*sc above feet!
    const shOffY = -Math.round(25 * Math.min(2.65, sc));
    const shOffX = Math.round(18 * Math.min(2.65, sc));

    // 1. BBQ Meat & Potato Chip Pickups with soft contact glow
    for (const f of s.foods) {
      const bob = Math.sin(s.clock * 4 + f.bobPhase) * 4;
      ctx.save();
      const fg = ctx.createRadialGradient(f.x, f.y + 6, 2, f.x, f.y + 6, 22);
      fg.addColorStop(0, 'rgba(253, 224, 71, 0.36)'); fg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 6, 22, 11, 0, 0, TAU); ctx.fill();
      ctx.restore();
      art?.drawProp?.(ctx, 'food', f.x, f.y - 10 + bob, 42);
    }

    // 2. Lv.1 Body-Anchored Expanding Giant Arm Sweep (100% cohesive anime armFist sprite + razor wind-shear arcs!)
    for (const pn of s.punches) {
      const prog = clamp(pn.age / pn.dur, 0, 1);
      const fade = prog > 0.72 ? clamp(1 - (prog - 0.72) / 0.28, 0, 1) : 1;
      const extend = Math.sin(Math.min(1, prog * 1.15) * Math.PI);
      const reach = pn.sweepR * (0.34 + 0.66 * Math.max(0.45, extend));
      const scClamped = Math.min(2.65, sc);
      // True shoulder height so the giant forearm bursts cleanly from Choji's shoulder (NOT pelvis/waist!)
      const shX = pn.ox + Math.cos(pn.curAng) * Math.round(9 * Math.min(1.6, scClamped));
      const shY = pn.oy - Math.round(25 * scClamped);
      const fx = shX + Math.cos(pn.curAng) * reach;
      const fy = shY + Math.sin(pn.curAng) * reach;
      const flipArm = Math.cos(pn.curAng) < 0;

      // Soft 2.5D shadow under giant fist
      ctx.save();
      ctx.fillStyle = `rgba(12, 10, 18, ${0.28 * fade})`;
      ctx.beginPath(); ctx.ellipse(fx, fy + 18, pn.fistSize * 0.42, pn.fistSize * 0.18, 0, 0, TAU); ctx.fill();
      ctx.restore();

      // Subtle cyan-white chakra expansion seam right at the sleeve cuff (small & crisp, NEVER washes chest!)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade * 0.48;
      const jg = ctx.createRadialGradient(shX + 4, shY, 1, shX + 4, shY, 13 * Math.min(1.4, scClamped));
      jg.addColorStop(0, '#ffffff');
      jg.addColorStop(0.55, 'rgba(56,189,248,0.65)');
      jg.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = jg;
      ctx.beginPath(); ctx.arc(shX + 4, shY, 13 * Math.min(1.4, scClamped), 0, TAU); ctx.fill();

      // Razor-sharp cyan-white wind-shear speed arcs!
      ctx.globalAlpha = fade * 0.82;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4.2 * fade;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(pn.ox, shY, reach * 0.96, Math.max(pn.baseAng - 1.1, pn.curAng - 0.92), pn.curAng - 0.08); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0 * fade;
      ctx.beginPath(); ctx.arc(pn.ox, shY, reach * 0.90, Math.max(pn.baseAng - 1.0, pn.curAng - 0.72), pn.curAng - 0.14); ctx.stroke();
      ctx.strokeStyle = 'rgba(186,230,253,0.65)';
      ctx.lineWidth = 1.6 * fade;
      ctx.beginPath(); ctx.arc(pn.ox, shY, reach * 1.04, Math.max(pn.baseAng - 1.0, pn.curAng - 0.65), pn.curAng - 0.05); ctx.stroke();
      ctx.restore();

      // Subtle motion afterimage trailing behind the punch arc
      if (prog > 0.12) {
        const backAng = pn.curAng - 0.22;
        art?.drawArmSprite?.(
          ctx, 'armFist', shX, shY,
          shX + Math.cos(backAng) * reach * 0.96, shY + Math.sin(backAng) * reach * 0.96,
          { flipY: Math.cos(backAng) < 0, alpha: fade * 0.22, thicknessMul: 0.74, maxScaleY: 0.48 }
        );
      }

      // Single cohesive anime giant muscular arm + clenched fist anchored at Choji's front shoulder!
      art?.drawArmSprite?.(ctx, 'armFist', shX, shY, fx, fy, {
        flipY: flipArm,
        alpha: fade,
        thicknessMul: 0.74,
        maxScaleY: 0.46,
      });

      // Tiny soft rim halo right at sleeve joint edge (never washes out chest armor or scarf!)
      ctx.save();
      ctx.globalAlpha = fade * 0.34;
      const cg = ctx.createRadialGradient(shX + Math.cos(pn.curAng) * 5, shY, 1, shX + Math.cos(pn.curAng) * 5, shY, 10 * Math.min(1.3, scClamped));
      cg.addColorStop(0, 'rgba(240,249,255,0.85)');
      cg.addColorStop(0.6, 'rgba(125,211,252,0.45)');
      cg.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(shX + Math.cos(pn.curAng) * 5, shY, 10 * Math.min(1.3, scClamped), 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 3. Lv.1 Bouncing Shattered Rock Shards
    for (const k of s.kunais) {
      ctx.save();
      if (k.trail.length > 1) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = k.butterfly ? 'rgba(56, 189, 248, 0.78)' : (k.rage ? 'rgba(250, 204, 21, 0.78)' : 'rgba(251, 146, 60, 0.58)');
        ctx.lineWidth = Math.max(3, k.width * 0.42); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(k.trail[0].x, k.trail[0].y);
        for (let j = 1; j < k.trail.length; j++) ctx.lineTo(k.trail[j].x, k.trail[j].y);
        ctx.lineTo(k.x, k.y); ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.translate(k.x, k.y); ctx.rotate(k.spin);
      const sz = Math.max(8, k.width * 0.72);
      ctx.fillStyle = k.butterfly ? '#38bdf8' : (k.rage ? '#f59e0b' : '#a8a29e');
      ctx.strokeStyle = k.rage ? '#fef08a' : '#292524'; ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sz * 1.1, 0); ctx.lineTo(sz * 0.3, -sz * 0.85); ctx.lineTo(-sz * 0.9, -sz * 0.45);
      ctx.lineTo(-sz * 0.75, sz * 0.65); ctx.lineTo(sz * 0.4, sz * 0.82); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 4. Father Choza Companion Tank with TRUE 3D Axial Rolling!
    for (const t of s.tanks) {
      art?.drawRollingBoulder?.(ctx, t.x, t.y, t.r * 2.1, t.roll, t.dirX, t.dirY, { isChoza: true, flame: t.flame });
    }

    // 5. Lv.4 Clap Impact Flash (arms & palms render cleanly BEHIND Choji in drawGround!)
    for (const p of s.palms) {
      if (p.age < 0 || !p.clapped) continue;
      const fade = p.age > p.clapAt ? clamp(1 - (p.age - p.clapAt) / (p.ttl - p.clapAt), 0, 1) : 1;
      const cx = p.tx ?? (owner.x + Math.cos(p.aim) * p.reach);
      const cy = p.ty ?? (owner.y + Math.sin(p.aim) * p.reach);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade * 0.92;
      const cl = p.r * (0.42 + 0.62 * (1 - fade));
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4.5 * fade;
      ctx.beginPath(); ctx.moveTo(cx - cl, cy); ctx.lineTo(cx + cl, cy);
      ctx.moveTo(cx, cy - cl * 0.64); ctx.lineTo(cx, cy + cl * 0.64); ctx.stroke();
      ctx.restore();
    }

    // 6. Lv.5 Luminous Orbiting Three Colored Pills (soft glow + bright core + light ribbon tail!)
    if (s.pillTier > 0) {
      const pills = s.pillTier >= 3 ? ['#22c55e', '#eab308', '#ef4444'] : s.pillTier === 2 ? ['#22c55e', '#eab308'] : ['#22c55e'];
      const nearFull = s.calorie >= 85;
      const orbR = Math.round((nearFull ? 26 : 38) * Math.min(1.9, sc));
      const spd = nearFull ? 7.2 : 3.0;
      const oy = owner.y - Math.round(26 * Math.min(2.0, sc));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let idx = 0; idx < pills.length; idx++) {
        const a = s.clock * spd + (idx * TAU) / pills.length;
        const px = owner.x + Math.cos(a) * orbR;
        const py = oy + Math.sin(a) * (orbR * 0.48);

        // Luminous trailing arc ribbon
        ctx.strokeStyle = pills[idx];
        ctx.lineWidth = 3.0;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.48;
        ctx.beginPath();
        ctx.ellipse(owner.x, oy, orbR, orbR * 0.48, 0, a - 0.72, a);
        ctx.stroke();

        // Soft glowing aura orb + pure white core
        ctx.globalAlpha = 0.92;
        const og = ctx.createRadialGradient(px, py, 1, px, py, 13);
        og.addColorStop(0, '#ffffff');
        og.addColorStop(0.35, pills[idx]);
        og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og;
        ctx.beginPath(); ctx.arc(px, py, 13, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    // 7. Skyward Chakra Pillars (Pill Swallow Beam ONLY — Butterfly pillar moved behind Choji in drawGround!)
    for (const bm of s.pillBeams) {
      const p = clamp(bm.age / bm.ttl, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - p) * 0.72;
      const bw = (bm.guardian ? 82 : 52) * (1 - p * 0.45);
      const g = ctx.createLinearGradient(bm.x - bw, bm.y, bm.x + bw, bm.y);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, bm.color); g.addColorStop(0.5, bm.core);
      g.addColorStop(0.7, bm.color); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bm.x - bw, bm.y - 440, bw * 2, 450);
      ctx.restore();
    }

    // 8. Lv.8 2.65x Towering Giant Choji Slamming His OWN Twin Fists!
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      const p = clamp(st.age / st.impactAt, 0, 1);
      const fade = st.impacted ? clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1) : 1;
      const fSize = Math.round(Math.min(185, st.r * 0.60));
      const arms = st.isBoth ? [-1, 1] : [st.side || 1];

      for (const side of arms) {
        // TRUE symmetrical Giant Choji left/right shoulders (±15*sc, -23*sc covers base small arms completely — ZERO 4-arm look!)
        const scClamped = Math.min(2.65, sc);
        const shX = owner.x + side * Math.round(15 * scClamped);
        const shY = owner.y - Math.round(23 * scClamped);
        const targetX = st.tx + (st.isBoth ? side * Math.round(fSize * 0.46) : 0);
        const targetY = st.ty;
        const arcLift = st.impacted ? 0 : Math.sin(p * Math.PI) * 95;
        const fx = st.impacted ? targetX : (shX + (targetX - shX) * (0.25 + 0.75 * p));
        const fy = st.impacted ? targetY : (shY + (targetY - shY) * (p * p) - arcLift);

        art?.drawArmSprite?.(ctx, 'armFist', shX, shY, fx, fy, {
          flipY: side < 0,
          alpha: fade,
          thicknessMul: 0.78,
          maxScaleY: 0.56,
        });

        // Subtle cyan-white expansion seam haze right over the shoulder joint
        ctx.save();
        ctx.globalAlpha = fade * 0.44;
        const jg = ctx.createRadialGradient(shX + side * 4, shY, 2, shX + side * 4, shY, 18);
        jg.addColorStop(0, 'rgba(240,249,255,0.88)');
        jg.addColorStop(0.55, 'rgba(125,211,252,0.52)');
        jg.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = jg;
        ctx.beginPath(); ctx.arc(shX + side * 4, shY, 18, 0, TAU); ctx.fill();
        ctx.restore();
      }

      // Soft cel-shaded two-tone flying boulders (NO thick black triangle outlines!)
      ctx.save(); ctx.globalAlpha = fade;
      for (const rk of st.rocks) {
        const rx = st.tx + rk.x, ry = st.ty + rk.y;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.ellipse(rx, ry + 4, rk.r * 0.95, rk.r * 0.42, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(rx, ry - rk.z); ctx.rotate(rk.rot);
        const rg = ctx.createRadialGradient(-rk.r * 0.25, -rk.r * 0.3, 1, 0, 0, rk.r * 1.15);
        rg.addColorStop(0, '#c2a684');
        rg.addColorStop(0.6, '#7c5c40');
        rg.addColorStop(1, '#4a3320');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rk.r * 0.95, -rk.r * 0.1);
        ctx.lineTo(rk.r * 0.35, -rk.r * 0.85);
        ctx.lineTo(-rk.r * 0.65, -rk.r * 0.52);
        ctx.lineTo(-rk.r * 0.88, rk.r * 0.32);
        ctx.lineTo(-rk.r * 0.15, rk.r * 0.82);
        ctx.lineTo(rk.r * 0.72, rk.r * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 9. 2.5D Squashed Shockwave Ellipses (ry = rx * 0.64)
    for (const b of s.bursts) {
      const p = clamp(b.age / b.ttl, 0, 1);
      const ease = 1 - Math.pow(1 - p, 2.4);
      const rad = b.r * (0.24 + 0.76 * ease);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - p) * (b.kind === 'butterfly' ? 0.88 : 0.76);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = (b.kind === 'butterfly' ? 9 : 4.8) * (1 - p * 0.55);
      ctx.beginPath(); ctx.ellipse(b.x, b.y, rad, rad * 0.64, 0, 0, TAU); ctx.stroke();
      if (b.ring) {
        ctx.strokeStyle = b.ring; ctx.lineWidth = 2.2 * (1 - p * 0.4);
        ctx.beginPath(); ctx.ellipse(b.x, b.y, rad * 0.74, rad * 0.74 * 0.64, 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }

    // 10. Fluffy Ninja Smoke Poofs, Dust Wakes & Stretched Sparks
    for (const pt of s.particles) {
      const p = clamp(pt.age / pt.life, 0, 1);
      ctx.save();
      if (pt.kind === 'smoke') {
        ctx.globalAlpha = (1 - p) * 0.62;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (0.7 + p * 0.85), 0, TAU);
        ctx.fill();
      } else if (pt.kind === 'spark') {
        const ang = Math.atan2(pt.vy, pt.vx);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - p) * 0.92;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2.4 * (1 - p * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - Math.cos(ang) * pt.len, pt.y - Math.sin(ang) * pt.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 11. Starlight Butterfly Chakra Petals
    for (const pt of s.petals) {
      const a = clamp(1 - pt.age / pt.ttl, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.90;
      ctx.fillStyle = pt.hue;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y, pt.r, pt.r * 0.52, pt.age * 4, 0, TAU); ctx.fill();
      if (pt.star) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
        const sl = pt.r * 1.4;
        ctx.beginPath(); ctx.moveTo(pt.x - sl, pt.y); ctx.lineTo(pt.x + sl, pt.y);
        ctx.moveTo(pt.x, pt.y - sl); ctx.lineTo(pt.x, pt.y + sl); ctx.stroke();
      }
      ctx.restore();
    }

    // 12. Brief Anime Impact Speed Lines
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 3.8, 0, 0.44);
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2.6;
      for (let k = 0; k < 14; k++) {
        const a = (k * TAU) / 14 + s.clock * 7;
        ctx.beginPath();
        ctx.moveTo(owner.x + Math.cos(a) * 76, owner.y + Math.sin(a) * 76);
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
    G.JujutsuGrowth.registerQuantityConsumer('choji-spiky-tank', (player, move) => ({ 戰車持續秒: Number(profile(player, move).dur.toFixed(1)) }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-mega-palm', (player, move) => ({ 超張手半徑: profile(player, move).radius }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-butterfly-bomb', (player, move) => ({ 蝶彈波數: profile(player, move).waves }));
    G.JujutsuGrowth.registerQuantityConsumer('choji-super-stomp', (player, move) => ({ 巨人重砸數: profile(player, move).slams }));
  }

  // Three Colored Pills damage reduction + Lv.5 Chili Pill 28% HP Butterfly Guardian Save!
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
          s.invulnUntil = s.clock + 1.6;
          s.butterflyTimer = 6.0;
          s.butterflyMove = moveByMode(this, 'choji-butterfly-bomb') || mPill;
          s.butterflyFinisherDone = false;
          s.overloadTimer = 6.0;
          s.overloadTier = 3;
          this.hp = Math.max(1, Math.round(this.maxHp * 0.28));
          s.impactFrame = 0.18;
          spawnPetals(s, this.x, this.y, 48, 160);
          spawnPoof(s, this.x, this.y - 20, 1.5, '#e0f2fe');
          s.pillBeams.push({ x: this.x, y: this.y, color: '#0ea5e9', core: '#e0f2fe', tier: 3, age: 0, ttl: 0.65, guardian: true });
          s.bursts.push({ x: this.x, y: this.y, r: 265, age: 0, ttl: 0.55, color: '#38bdf8', ring: '#e0f2fe', kind: 'butterfly' });
          for (const e of enemiesIn(this.x, this.y, 265)) {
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
      if (move?.digiMode === 'choji-spiky-tank' && s.selfTankTimer > 0) {
        return { label: `翻滾${s.selfTankTimer.toFixed(1)}s`, fraction: clamp(s.selfTankTimer / 3.5, 0, 1) };
      }
      if (move?.digiMode === 'choji-butterfly-bomb' && s.butterflyTimer > 0) {
        return { label: `蝶化${s.butterflyTimer.toFixed(1)}s`, fraction: clamp(s.butterflyTimer / 6.0, 0, 1) };
      }
      if (move?.digiMode === 'choji-super-stomp' && s.titanTimer > 0) {
        return { label: `巨人${s.titanTimer.toFixed(1)}s`, fraction: clamp(s.titanTimer / 3.8, 0, 1) };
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
