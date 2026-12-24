/* Choji Akimichi (dex 30027) v3 — True Body-Expansion, Self-Transforming Tank, Calorie Food & Dedicated Butterfly Mode.
 *
 * Rebuilt from the ground up around Choji's TRUE body & metabolism gameplay loop (NOT 6 remote circular CD bombs):
 *   Core Loop  : BBQ Meat & Potato Chip pickups spawn naturally & on kills -> Eating heals 5% HP & grants +22 Calorie ->
 *                Calorie (0..100) physically scales Choji's body (`sizeScale: 1.0 -> 1.32`) and EVERY melee punch / palm / boulder radius!
 *   Lv.1 naruto-choji           (choji-kunai)          : 部分倍化・巨臂橫掃 (expanding arm + `forms.fist` prop sweeping a 130° cone from Choji's body + bouncing rock shards, NinjaToolBounce eligible!)
 *   Lv.2 naruto-choji-tank      (choji-spiky-tank)     : 肉彈針戰車・本體翻滾 (Choji HIMSELF transforms into `forms.boulder` for 2.8..3.6s, player steers freely with Walk 100%, +32% speed, shreds foes & eats bullets + gems! Lv.4+ adds Father Choza Double Tank!)
 *   Lv.4 naruto-choji-palm      (choji-mega-palm)      : 部分倍化・超張手 (two arms stretch out from Choji's shoulders with `forms.palm` 5-finger props, clapping 120px in front to pull & Shatter foes!)
 *   Lv.5 naruto-choji-pills     (choji-three-pills)    : 秋道三色秘藥 (orbiting Green/Yellow/Red pill spheres; 100% Calorie auto-swallows for sky beam + 6s Overheat! Lv.5 Chili Pill unlocks 28% HP high-tension Butterfly Guardian save!)
 *   Lv.6 naruto-choji-butterfly (choji-butterfly-bomb) : 破繭蝶化・蝶彈爆擊 (true 6.0s Butterfly Mode transformation using dedicated 8-pose `butterfly` sprite sheet, +20% speed, faster attacks turned into Butterfly Bullet strikes, opening shockwave & climactic screen-clear finisher!)
 *   Lv.8 naruto-choji-stomp     (choji-super-stomp)    : 超倍化・巨人降臨 (Choji physically expands to 2.05x Giant size for 1.2s, slamming twin `forms.fist` props around himself for 2..3 hits + Choza assist + jagged fissure canyon & flying rocks!)
 *
 * All 6 skills remain passive:true auto-cast (never occupy selectable active slots).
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
        cooldowns: { kunai: 0.25, tank: 2.2, palm: 3.0, butterfly: 5.5, stomp: 4.2, food: 4.5 },
        pose: null,
        punchCount: 0,
        calorie: 0,                 // 0..100 Calorie metabolism gauge
        chipRageTimer: 0,           // 3s "Last Potato Chip" buff after eating food
        sizeScale: 1.0,             // Physical body scale read by choji-art.js!
        titanTimer: 0,              // 1.2s Super Expansion 2.05x giant window
        selfTankTimer: 0,           // >0: Choji HIMSELF is transformed into Spiky Human Boulder!
        selfTankSpin: 0,
        selfTankR: 54,
        selfTankDmg: 74,
        selfTankMove: null,
        selfTankHitCd: new Map(),
        selfTankBossDmg: new Map(),
        selfTankHistory: [],
        selfTankScorchCd: 0,
        overloadTimer: 0,           // 6s Overheat from Three Colored Pills
        overloadTier: 1,
        butterflyTimer: 0,          // >0: True 6.0s Butterfly Mode sprite transformation!
        butterflyMove: null,
        butterflyFinisherDone: false,
        butterflyCenter: null,
        pillTier: 0,                // 1: Spinach, 2: Curry, 3: Chili
        pillDmgMul: 1,
        pillDmgRed: 0,
        spdApplied: 0,
        saveUsed: false,
        invulnUntil: 0,
        lastSfxAt: 0,
        lastKillCount: G.Game?.st?.kills || 0,
        foods: [],                  // BBQ Meat & Potato Chip pickups on the ground (cap 6)
        punches: [],                // Lv.1 Expanding giant arm sweeps from Choji's body
        kunais: [],                 // Lv.1 Bouncing shattered rock shards (NinjaToolBounce eligible)
        tanks: [],                  // Father Choza Double Tank companion boulder
        tankClashCd: new Map(),
        scorches: [],
        palms: [],                  // Lv.4 Shoulder-extended dual 5-finger giant palms
        shattered: new WeakMap(),
        shatterList: [],
        pillBeams: [],
        butterflies: [],            // Butterfly craters & windup/finisher visuals
        stomps: [],                 // Lv.8 Super Expansion twin giant fist slams
        petals: [],                 // Starlight butterfly petals (cap 72)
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

  function calorieScale(s) {
    // Calorie (0..100) physically scales body & melee expansion radii (1.0 -> 1.32)!
    const cal = clamp(s?.calorie || 0, 0, 100);
    return 1 + (cal / 100) * 0.32;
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
    const bodyMul = calorieScale(s);

    if (mode === 'choji-kunai') {
      // Lv.1 部分倍化・巨臂橫掃 (130° cone sweep from body + bouncing rock shards)
      const bounces = 2 + Math.floor(lv / 2) + (G.NinjaToolBounce?.count ? G.NinjaToolBounce.count(owner) : 0);
      return {
        cd: Math.max(0.56, (bGlow ? 0.78 : 1.50 - (lv - 1) * 0.09) * cm),
        shards: Math.min(6, 2 + Math.floor((lv + 1) / 2) + Math.floor(qb / 2)),
        bounces: Math.min(7, bounces),
        punchDmg: Math.round((56 + (lv - 1) * 16) * atkScale(owner, move) * (bGlow ? 1.28 : 1)),
        shardDmg: Math.round((34 + (lv - 1) * 10) * atkScale(owner, move) * (bGlow ? 1.25 : 1)),
        sweepR: Math.round((172 + (lv - 1) * 15) * bodyMul * (bGlow ? 1.2 : 1) * Math.min(1.4, gm)),
        fistSize: Math.round((58 + lv * 6) * bodyMul * (bGlow ? 1.25 : 1)),
        range: Math.round(350 + lv * 18),
        splashR: lv >= 4 ? Math.round(54 * gm) : 0,
      };
    }
    if (mode === 'choji-spiky-tank') {
      // Lv.2 肉彈針戰車・本體翻滾 (Player physically transforms into boulder!)
      const stage = (over || (s?.pillTier || 0) >= 3 || bGlow) ? 3
        : (lv >= 3 || (s?.pillTier || 0) >= 2 || (s?.calorie || 0) >= 50) ? 2 : 1;
      return {
        cd: Math.max(4.8, (7.0 - (lv - 1) * 0.35) * cm),
        dur: Math.min(4.0, 2.8 + (lv - 1) * 0.20),
        doubleChoza: lv >= 4 || over,
        radius: Math.round((58 + (lv - 1) * 5.5) * bodyMul * (stage === 3 ? 1.18 : 1.0) * Math.min(1.45, gm)),
        dmg: Math.round((132 + (lv - 1) * 38) * atkScale(owner, move) * (stage === 3 ? 1.28 : stage === 2 ? 1.12 : 1)),
        stage,
        flame: stage === 3,
      };
    }
    if (mode === 'choji-mega-palm') {
      // Lv.4 部分倍化・超張手 (Dual arms stretching from Choji's shoulders!)
      return {
        cd: Math.max(4.4, (6.4 - (lv - 1) * 0.36) * cm * (over ? 0.84 : 1)),
        reach: Math.round((122 + (lv - 1) * 8) * bodyMul),
        radius: Math.round((162 + (lv - 1) * 15) * bodyMul * (bGlow ? 1.22 : 1) * Math.min(1.45, gm)),
        dmg: Math.round((275 + (lv - 1) * 76) * atkScale(owner, move)),
        doubleClap: lv >= 4,
        extraWave: qb >= 1,
        pullMax: (s?.pillTier || 0) >= 2 ? 102 : 76,
        shatterDur: bGlow ? 4.5 : 3.5,
      };
    }
    if (mode === 'choji-three-pills') {
      // Lv.5 秋道三色秘藥 (Orbiting pills + sky beam + Lv.5 28% HP Butterfly Guardian Save!)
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
      // Lv.6 破繭蝶化・蝶彈爆擊 (True 6.0s Butterfly Mode sprite transformation + climactic finisher!)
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
      // Lv.8 超倍化・巨人降臨 (Choji physically swells to 2.05x Giant size for 1.2s!)
      return {
        cd: Math.max(6.2, (8.8 - (lv - 1) * 0.42) * cm),
        radius: Math.round((256 + (lv - 1) * 20) * bodyMul * (bGlow ? 1.18 : 1) * Math.min(1.45, gm)),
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

  // --- Core Loop: BBQ Meat & Potato Chip Pickups ---
  function spawnFoodPickup(s, x, y) {
    if (s.foods.length >= 6) s.foods.shift();
    if (G.World?.isWall?.(x, y)) return;
    s.foods.push({
      id: ++serial,
      x, y,
      age: 0, ttl: 18.0,
      bobPhase: Math.random() * TAU,
    });
  }

  function tickFoods(s, dt) {
    const owner = s.owner;
    // Periodic spawn around Choji (140..260px) every 9s
    s.cooldowns.food -= dt;
    if (s.cooldowns.food <= 0) {
      s.cooldowns.food = 9.0;
      const ang = Math.random() * TAU;
      const rad = 140 + Math.random() * 120;
      spawnFoodPickup(s, owner.x + Math.cos(ang) * rad, owner.y + Math.sin(ang) * rad);
    }

    // Also chance to drop on enemy kills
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
      // Magnet pull within 78px
      if (d <= 78 && d > 4) {
        const pull = Math.min(d, 310 * dt);
        f.x += ((owner.x - f.x) / d) * pull;
        f.y += ((owner.y - f.y) / d) * pull;
      }
      if (d <= 32) {
        s.foods.splice(i, 1);
        // Eating BBQ & Potato Chips heals 2.5% HP, grants +24 Calorie & triggers 3s Chip Rage!
        if (owner.maxHp > 0 && owner.hp < owner.maxHp) {
          owner.hp = Math.min(owner.maxHp, Math.round(owner.hp + owner.maxHp * 0.025));
        }
        s.chipRageTimer = 3.0;
        addCalorie(s, 24);
        s.bursts.push({ x: owner.x, y: owner.y - 12, r: 44, age: 0, ttl: 0.25, color: '#fde047', ring: '#fb923c', kind: 'food' });
        playSfx(s, 'xp');
      }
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
      age: 0, ttl: 0.48, guardian: false,
    });
    s.bursts.push({ x: s.owner.x, y: s.owner.y, r: p.radius, age: 0, ttl: 0.50, color: colMain, ring: colCore, kind: 'calorie' });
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

  // --- Skill 1: Partial Multi-Size: Giant Arm Sweep (130° cone from Choji's body + rock shards) ---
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
    setPose(s, 'kunai', baseAng, 0.26);

    s.punchCount = (s.punchCount + 1) % 4;
    const rage = s.punchCount === 0 || s.chipRageTimer > 0 || s.calorie >= 80;
    const bGlow = s.butterflyTimer > 0;
    const sweepR = Math.round(p.sweepR * (rage ? 1.15 : 1));
    const fistSize = Math.round(p.fistSize * (rage ? 1.32 : 1));
    const punchDmg = Math.round(p.punchDmg * (rage ? 1.30 : 1));

    // Real 130° sweeping giant arm punch attached to Choji's live body!
    s.punches.push({
      id: ++serial, move,
      ox: s.owner.x, oy: s.owner.y,
      baseAng, curAng: baseAng - 1.12,
      sweepR, fistSize,
      rage, bGlow, flame: s.overloadTimer > 0,
      age: 0, dur: bGlow ? 0.20 : 0.26,
      hitDone: false,
      dmg: punchDmg, p,
    });
    s.cooldowns.kunai = p.cd;
  }

  // --- Skill 2: Spiky Human Boulder (Choji HIMSELF transforms + Father Choza Double Tank!) ---
  function spawnChozaTank(s, move, p, ang) {
    if (s.tanks.length >= 2) s.tanks.shift();
    s.tanks.push({
      id: ++serial, move,
      x: s.owner.x + Math.cos(ang) * 38,
      y: s.owner.y + Math.sin(ang) * 38,
      vx: Math.cos(ang) * 365,
      vy: Math.sin(ang) * 365,
      speed: 365,
      r: Math.round(p.radius * 1.05),
      dmg: Math.round(p.dmg * 0.90),
      stage: p.stage,
      flame: p.flame,
      bouncesLeft: 5,
      spin: 0,
      age: 0, ttl: p.dur + 0.6,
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

    // Transform Choji HIMSELF into Spiky Human Boulder! Player keeps 100% steering & Walk!
    s.selfTankTimer = p.dur;
    s.selfTankR = p.radius;
    s.selfTankDmg = p.dmg;
    s.selfTankMove = move;
    s.selfTankHitCd.clear();
    s.selfTankBossDmg.clear();
    s.selfTankHistory = [];
    s.bursts.push({
      x: s.owner.x, y: s.owner.y, r: p.radius * 1.4, age: 0, ttl: 0.28,
      color: p.flame ? '#ef4444' : '#dc2626', ring: '#fde047', kind: 'tank-impact',
    });
    playSfx(s, 'hit');

    if (p.doubleChoza) {
      spawnChozaTank(s, move, p, baseAng + 0.32);
    }
    s.cooldowns.tank = p.cd;
  }

  // --- Skill 3: Partial Multi-Size: Super Open Hand Slap (Dual Arms from Choji's Shoulders!) ---
  function castMegaPalm(s, move) {
    const p = profile(s.owner, move);
    const list = enemiesIn(s.owner.x, s.owner.y, 340);
    if (!list.length) { s.cooldowns.palm = 0.35; return; }
    const target = densestCluster(s.owner.x, s.owner.y, 320) || list[0];
    const aim = Math.atan2(target.y - s.owner.y, target.x - s.owner.x);
    s.aim = aim;
    setPose(s, 'palm', aim, 0.44);

    const bGlow = s.butterflyTimer > 0;
    const over = s.overloadTimer > 0;
    s.palms.push({
      id: ++serial, move,
      aim, reach: p.reach, r: p.radius, dmg: p.dmg,
      pullMax: p.pullMax, shatterDur: p.shatterDur,
      age: 0, clapAt: 0.24, ttl: 0.56,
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
        age: -0.22, clapAt: 0.24, ttl: 0.56,
        rotOffset: 0.55,
        clapped: false,
        extraWave: false,
        bGlow, over,
      });
    }
    s.cooldowns.palm = p.cd;
  }

  // --- Skill 5: Butterfly Mode 6.0s True Transformation & Climactic Finisher! ---
  function fireButterflyExplosion(s, move, p, tx, ty, frac, isOpening) {
    s.impactFrame = isOpening ? 0.12 : 0.18;
    playSfx(s, 'blast');
    spawnPetals(s, tx, ty, isOpening ? 22 : 34, p.coreR * 0.8);
    s.bursts.push({
      x: tx, y: ty, r: isOpening ? p.coreR * 0.92 : p.outerR,
      age: 0, ttl: 0.58,
      color: s.overloadTimer > 0 ? '#f43f5e' : '#ec4899',
      ring: '#fdf2f8', kind: 'butterfly',
    });
    if (!isOpening) {
      s.butterflies.push({
        id: ++serial, tx, ty,
        coreR: p.coreR, outerR: p.outerR,
        age: 0, ttl: 1.35,
      });
    }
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
        s.bursts.push({ x: e.x, y: e.y, r: 88, age: 0, ttl: 0.26, color: '#f472b6', ring: '#fef08a', kind: 'chain' });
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

    // Enter TRUE 6.0s Butterfly Mode sprite transformation!
    s.butterflyTimer = p.dur;
    s.butterflyMove = move;
    s.butterflyFinisherDone = false;
    setPose(s, 'butterfly', s.aim, 0.55);
    fireButterflyExplosion(s, move, p, s.owner.x, s.owner.y, 0.36, true);
    s.cooldowns.butterfly = p.cd;
  }

  // --- Skill 6: Super Expansion: Giant Form (2.05x body scale!) + Twin Fist Slams around Choji ---
  function makeCracks(r, count = 11) {
    const cracks = [];
    for (let k = 0; k < count; k++) {
      const a = (k * TAU) / count + (Math.random() - 0.5) * 0.25;
      const pts = [{ x: 0, y: 0 }];
      for (let seg = 1; seg <= 3; seg++) {
        const cur = (seg / 3) * r * (0.85 + Math.random() * 0.2);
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
    // Choji physically expands to 2.05x Giant size for 1.2s!
    s.titanTimer = 1.2;
    setPose(s, 'stomp', s.aim, 0.55);

    for (let k = 0; k < p.slams; k++) {
      const ang = s.aim + (k === 0 ? 0 : (k === 1 ? 1.45 : -1.45));
      const off = k === 0 ? 78 : 115;
      const tx = s.owner.x + Math.cos(ang) * off;
      const ty = s.owner.y + Math.sin(ang) * off;
      const isChoza = p.slams >= 2 && k === 1;
      const isFinisher = p.slams >= 3 && k === 2;
      const rad = isFinisher ? Math.round(p.radius * 1.12) : p.radius;
      s.stomps.push({
        id: ++serial, move,
        tx, ty, r: rad,
        dmg: Math.round(p.dmg * (isFinisher ? 0.92 : isChoza ? 0.72 : 1.0)),
        isChoza, isFinisher,
        cracks: makeCracks(rad, 11),
        rocks: [],
        delay: k * 0.28,
        age: 0, impactAt: 0.34, ttl: 1.02,
        impacted: false,
      });
    }
    s.cooldowns.stomp = p.cd;
  }

  function syncBodyAndSpeed(s) {
    const owner = s.owner;
    // Physical body scaling driven by Calorie metabolism + Super Expansion Titan form!
    const wantSize = s.titanTimer > 0 ? 2.05 : calorieScale(s);
    s.sizeScale += (wantSize - s.sizeScale) * 0.22;

    const mPill = moveByMode(owner, 'choji-three-pills');
    if (mPill) {
      const p = profile(owner, mPill);
      s.pillTier = p.tier;
      s.pillDmgMul = p.dmgMul;
      s.pillDmgRed = p.dmgRed;
    } else {
      s.pillTier = 0; s.pillDmgMul = 1; s.pillDmgRed = 0;
    }

    // Additive speed delta: Pill + Self-Tank (+32%) + Butterfly Mode (+20%)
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
    s.selfTankSpin += dt * (s.overloadTimer > 0 || s.butterflyTimer > 0 ? 18 : 13);
    s.selfTankHistory.push({ x: s.owner.x, y: s.owner.y });
    if (s.selfTankHistory.length > 14) s.selfTankHistory.shift();

    // Real body rolling bulldozes bullets & sucks nearby gems!
    destroyHostileBulletsNear(s.owner.x, s.owner.y, s.selfTankR + 14);
    magnetAllGems(s.owner.x, s.owner.y, s.selfTankR + 65, 2.2);

    if (s.overloadTimer > 0 || s.butterflyTimer > 0) {
      s.selfTankScorchCd -= dt;
      if (s.selfTankScorchCd <= 0) {
        s.selfTankScorchCd = 0.24;
        if (s.scorches.length >= 16) s.scorches.shift();
        s.scorches.push({
          move: s.selfTankMove, x: s.owner.x, y: s.owner.y,
          r: Math.round(s.selfTankR * 0.72),
          dmg: Math.round(s.selfTankDmg * 0.32),
          age: 0, ttl: 2.2, tickCd: 0.3,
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
      if (boss && dealt > 0) s.selfTankBossDmg.set(e, (s.selfTankBossDmg.get(e) || 0) + dealt);
      if (dealt > 0) addCalorie(s, 3);
    }
  }

  function tickPunches(s, dt) {
    for (let i = s.punches.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const pn = s.punches[i];
      pn.age += dt;
      // Continuously anchored to Choji's live body!
      pn.ox = s.owner.x;
      pn.oy = s.owner.y;
      const prog = clamp(pn.age / pn.dur, 0, 1);
      pn.curAng = pn.baseAng - 1.12 + prog * 2.24; // True 130° sweeping arc!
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
        s.bursts.push({
          x: sx, y: sy, r: 58, age: 0, ttl: 0.24,
          color: pn.bGlow ? '#f472b6' : (pn.rage ? '#ef4444' : '#fb923c'),
          ring: '#fde047', kind: 'punch',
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
        if (dealt > 0) addCalorie(s, 3);

        const spR = k.splashR || (k.butterfly ? 46 : 0);
        if (spR > 0) {
          s.bursts.push({
            x: hitEnemy.x, y: hitEnemy.y, r: spR, age: 0, ttl: 0.22,
            color: k.butterfly ? '#f472b6' : '#fb923c', ring: '#fde047', kind: 'kunai',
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
      t.spin += dt * 15;
      if (t.age >= t.ttl) { s.tanks.splice(i, 1); continue; }
      t.history.push({ x: t.x, y: t.y });
      if (t.history.length > 10) t.history.shift();

      let nx = t.x + t.vx * dt, ny = t.y + t.vy * dt, bounced = false;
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

      // Cross-clash shockwave when Father Choza tank intersects Choji's rolling self-tank!
      if (s.selfTankTimer > 0 && dist(s.owner.x, s.owner.y, t.x, t.y) <= s.selfTankR + t.r + 22) {
        if (s.clock >= (s.tankClashCd.get(t.id) || 0)) {
          s.tankClashCd.set(t.id, s.clock + 1.4);
          const mx = (s.owner.x + t.x) * 0.5, my = (s.owner.y + t.y) * 0.5;
          playSfx(s, 'hit');
          s.bursts.push({ x: mx, y: my, r: 180, age: 0, ttl: 0.36, color: '#f97316', ring: '#fef08a', kind: 'tank-impact' });
          for (const e of enemiesIn(mx, my, 180)) {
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

      // Clap anchor tracks right in front of Choji's live body!
      const tx = s.owner.x + Math.cos(p.aim) * p.reach;
      const ty = s.owner.y + Math.sin(p.aim) * p.reach;
      p.tx = tx; p.ty = ty;

      if (!p.clapped && p.age >= p.clapAt) {
        p.clapped = true;
        s.impactFrame = Math.max(s.impactFrame, 0.06);
        playSfx(s, 'hit');
        s.bursts.push({
          x: tx, y: ty, r: p.r, age: 0, ttl: 0.36,
          color: p.bGlow ? '#f472b6' : (p.over ? '#ef4444' : '#fb923c'),
          ring: '#fef08a', kind: 'palm-clap',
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

      for (const rk of st.rocks) {
        rk.x += rk.vx * dt; rk.y += rk.vy * dt;
        rk.vz -= 680 * dt; rk.z = Math.max(0, rk.z + rk.vz * dt);
        rk.rot += rk.vrot * dt;
      }

      if (!st.impacted && st.age >= st.impactAt) {
        st.impacted = true;
        st.rocks = makeRocks(10);
        s.impactFrame = Math.max(s.impactFrame, st.isFinisher ? 0.14 : 0.09);
        playSfx(s, 'hit');
        s.bursts.push({
          x: st.tx, y: st.ty, r: st.r, age: 0, ttl: 0.50,
          color: st.isChoza ? '#b45309' : '#ea580c',
          ring: st.isChoza ? '#fde047' : '#f472b6', kind: 'stomp',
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
    if (moved > 0.5) s.aim = Math.atan2(dy, dx);
    s.prevX = owner.x; s.prevY = owner.y;

    if (s.pose) { s.pose.age += dt; if (s.pose.age >= s.pose.ttl) s.pose = null; }
    if (s.chipRageTimer > 0) s.chipRageTimer = Math.max(0, s.chipRageTimer - dt);
    if (s.titanTimer > 0) s.titanTimer = Math.max(0, s.titanTimer - dt);
    if (s.overloadTimer > 0) s.overloadTimer = Math.max(0, s.overloadTimer - dt);
    if (s.impactFrame > 0) s.impactFrame = Math.max(0, s.impactFrame - dt);

    // True 6.0s Butterfly Mode timer + climactic Butterfly Bullet Bombing finisher!
    if (s.butterflyTimer > 0) {
      s.butterflyTimer = Math.max(0, s.butterflyTimer - dt);
      if (Math.random() < dt * 15) spawnPetals(s, owner.x, owner.y - 20, 1, 44);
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
    for (let i = s.petals.length - 1; i >= 0; i--) {
      const pt = s.petals[i];
      pt.age += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.96; pt.vy *= 0.96;
      if (pt.age >= pt.ttl) s.petals.splice(i, 1);
    }
    for (let i = s.bursts.length - 1; i >= 0; i--) {
      s.bursts[i].age += dt;
      if (s.bursts[i].age >= s.bursts[i].ttl) s.bursts.splice(i, 1);
    }
  }

  // --- Layered 2.5D Rendering (Read-Only, using dedicated Sprite Props!) ---
  function drawGround(ctx, s) {
    const owner = s.owner;

    // 1. Calorie Ring under Choji
    if (s.pillTier > 0 || s.calorie > 0 || s.butterflyTimer > 0) {
      const frac = clamp(s.calorie / 100, 0, 1);
      const col = s.butterflyTimer > 0 ? '#f472b6'
        : s.overloadTimer > 0 ? (s.overloadTier >= 3 ? '#ef4444' : s.overloadTier === 2 ? '#eab308' : '#22c55e')
          : '#fb923c';
      const rr = Math.round(32 * s.sizeScale);
      ctx.save();
      ctx.translate(owner.x, owner.y + 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, rr, rr * 0.56, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = s.overloadTimer > 0 || s.butterflyTimer > 0 ? 4.4 : 3.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, rr, rr * 0.56, 0, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * (s.overloadTimer > 0 || s.butterflyTimer > 0 ? 1 : frac));
      ctx.stroke();
      ctx.restore();
    }

    // 2. Plowed Dirt Trenches under Choji's Self-Tank & Choza Tank
    const drawTrench = (hist, r, flame) => {
      if (hist.length < 3) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = flame ? 'rgba(220, 38, 38, 0.36)' : 'rgba(92, 52, 24, 0.38)';
      ctx.lineWidth = r * 0.85;
      ctx.beginPath(); ctx.moveTo(hist[0].x, hist[0].y + 8);
      for (let j = 1; j < hist.length; j++) ctx.lineTo(hist[j].x, hist[j].y + 8);
      ctx.stroke();
      ctx.restore();
    };
    if (s.selfTankTimer > 0) drawTrench(s.selfTankHistory, s.selfTankR, s.overloadTimer > 0 || s.butterflyTimer > 0);
    for (const t of s.tanks) drawTrench(t.history, t.r, t.flame);

    // 3. Fiery Scorch Patches
    for (const sc of s.scorches) {
      const a = clamp(1 - sc.age / sc.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.42;
      const g = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.r);
      g.addColorStop(0, '#fde047'); g.addColorStop(0.5, '#ef4444'); g.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(sc.x, sc.y, sc.r, sc.r * 0.68, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 4. Super Expansion Giant Fissure Canyons
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      ctx.save();
      if (!st.impacted) {
        const p = clamp(st.age / st.impactAt, 0, 1);
        ctx.fillStyle = st.isChoza ? 'rgba(42, 18, 6, 0.40)' : 'rgba(28, 10, 22, 0.42)';
        ctx.beginPath(); ctx.ellipse(st.tx, st.ty, st.r * (0.6 + 0.4 * p), st.r * 0.44 * (0.6 + 0.4 * p), 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = st.isChoza ? '#fbbf24' : '#f472b6';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.ellipse(st.tx, st.ty, st.r, st.r * 0.62, 0, 0, TAU); ctx.stroke();
      } else {
        const fade = clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1);
        ctx.globalAlpha = fade * 0.88;
        ctx.fillStyle = 'rgba(39, 15, 8, 0.62)';
        ctx.beginPath(); ctx.ellipse(st.tx, st.ty, st.r * 0.56, st.r * 0.36, 0, 0, TAU); ctx.fill();
        for (const pts of st.cracks) {
          ctx.strokeStyle = '#431407'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(st.tx + pts[0].x, st.ty + pts[0].y);
          for (let j = 1; j < pts.length; j++) ctx.lineTo(st.tx + pts[j].x, st.ty + pts[j].y);
          ctx.stroke();
          ctx.strokeStyle = st.isChoza ? '#fbbf24' : '#f472b6'; ctx.lineWidth = 2.2; ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 5. Giant Butterfly Impact Emblem Crater
    for (const b of s.butterflies) {
      const fade = clamp(1 - b.age / b.ttl, 0, 1);
      ctx.save();
      ctx.translate(b.tx, b.ty);
      ctx.globalAlpha = fade * 0.68;
      const g = ctx.createRadialGradient(0, 0, 12, 0, 0, b.outerR);
      g.addColorStop(0, 'rgba(244, 114, 182, 0.60)');
      g.addColorStop(0.55, 'rgba(219, 39, 119, 0.25)');
      g.addColorStop(1, 'rgba(219, 39, 119, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, b.outerR, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(253, 242, 248, 0.85)';
      ctx.lineWidth = 3.8;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(side * b.coreR * 0.55, -b.coreR * 0.78, side * b.coreR * 1.15, -b.coreR * 0.32, side * b.coreR * 0.85, b.coreR * 0.14);
        ctx.bezierCurveTo(side * b.coreR * 0.55, b.coreR * 0.42, side * b.coreR * 0.22, b.coreR * 0.22, 0, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawAir(ctx, s) {
    const owner = s.owner;
    const art = G.ChojiArt;

    // 1. BBQ Meat & Potato Chip Pickups on ground (using `forms.food` prop!)
    for (const f of s.foods) {
      const bob = Math.sin(s.clock * 4 + f.bobPhase) * 4;
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.26)';
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 6, 18, 9, 0, 0, TAU); ctx.fill();
      ctx.restore();
      const drew = art?.drawProp?.(ctx, 'food', f.x, f.y - 10 + bob, 40);
      if (!drew) {
        ctx.save();
        ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(f.x, f.y - 10 + bob, 11, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Lv.1 Giant Arm Sweeping Fist attached to Choji's body (using `forms.fist` prop!)
    for (const pn of s.punches) {
      const prog = clamp(pn.age / pn.dur, 0, 1);
      const fade = prog > 0.75 ? clamp(1 - (prog - 0.75) / 0.25, 0, 1) : 1;
      const reach = pn.sweepR * (0.45 + 0.52 * Math.sin(Math.min(1, prog * 1.4) * Math.PI * 0.5));
      const fx = pn.ox + Math.cos(pn.curAng) * reach;
      const fy = pn.oy - 14 + Math.sin(pn.curAng) * reach;
      const shX = pn.ox + Math.cos(pn.curAng) * 8;
      const shY = pn.oy - 14 + Math.sin(pn.curAng) * 8;
      const endX = fx - Math.cos(pn.curAng) * (pn.fistSize * 0.26);
      const endY = fy - Math.sin(pn.curAng) * (pn.fistSize * 0.26);
      const nx = -Math.sin(pn.curAng), ny = Math.cos(pn.curAng);
      const wStart = 7, wEnd = Math.max(12, pn.fistSize * 0.20);
      ctx.save();
      ctx.globalAlpha = fade * 0.94;
      // Tapered muscular forearm connecting Choji's body cleanly into the giant fist cuff!
      const ag = ctx.createLinearGradient(shX, shY, endX, endY);
      ag.addColorStop(0, pn.bGlow ? '#f472b6' : '#dc2626');
      ag.addColorStop(0.55, pn.bGlow ? '#fbcfe8' : (pn.rage ? '#fb923c' : '#f5c29b'));
      ag.addColorStop(1, pn.bGlow ? '#ec4899' : '#dc2626');
      ctx.fillStyle = ag;
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(shX + nx * wStart, shY + ny * wStart);
      ctx.lineTo(endX + nx * wEnd, endY + ny * wEnd);
      ctx.lineTo(endX - nx * wEnd, endY - ny * wEnd);
      ctx.lineTo(shX - nx * wStart, shY - ny * wStart);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Swing arc trail
      ctx.strokeStyle = pn.bGlow ? 'rgba(244, 114, 182, 0.55)' : (pn.rage ? 'rgba(250, 204, 21, 0.65)' : 'rgba(254, 215, 170, 0.52)');
      ctx.lineWidth = 9 * fade;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(pn.ox, pn.oy - 14, reach * 0.88, pn.baseAng - 1.1, pn.curAng); ctx.stroke();
      ctx.restore();
      const drew = art?.drawProp?.(ctx, 'fist', fx, fy, pn.fistSize, { rot: pn.curAng, alpha: fade });
      if (!drew) {
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = pn.bGlow ? '#f472b6' : '#fb923c';
        ctx.strokeStyle = pn.rage ? '#fde047' : '#431407';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(fx, fy, pn.fistSize * 0.42, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Lv.1 Bouncing Shattered Rock Shards
    for (const k of s.kunais) {
      ctx.save();
      if (k.trail.length > 1) {
        ctx.strokeStyle = k.butterfly ? 'rgba(244, 114, 182, 0.65)' : (k.rage ? 'rgba(250, 204, 21, 0.72)' : 'rgba(251, 146, 60, 0.52)');
        ctx.lineWidth = Math.max(3, k.width * 0.42); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(k.trail[0].x, k.trail[0].y);
        for (let j = 1; j < k.trail.length; j++) ctx.lineTo(k.trail[j].x, k.trail[j].y);
        ctx.lineTo(k.x, k.y); ctx.stroke();
      }
      ctx.translate(k.x, k.y); ctx.rotate(k.spin);
      const sz = Math.max(8, k.width * 0.72);
      ctx.fillStyle = k.butterfly ? '#f472b6' : (k.rage ? '#f59e0b' : '#a8a29e');
      ctx.strokeStyle = k.rage ? '#fef08a' : '#292524'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sz * 1.1, 0); ctx.lineTo(sz * 0.3, -sz * 0.85); ctx.lineTo(-sz * 0.9, -sz * 0.45);
      ctx.lineTo(-sz * 0.75, sz * 0.65); ctx.lineTo(sz * 0.4, sz * 0.82); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 4. Father Choza Companion Tank (uses `forms.boulder` prop with gold tint!)
    for (const t of s.tanks) {
      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.beginPath(); ctx.arc(t.x, t.y - 10, t.r * 1.15, 0, TAU); ctx.fill();
      ctx.restore();
      const drew = art?.drawProp?.(ctx, 'boulder', t.x, t.y - 10, t.r * 2.1, { rot: t.spin });
      if (!drew) {
        ctx.save();
        ctx.fillStyle = '#b45309'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(t.x, t.y - 10, t.r * 0.9, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Lv.4 Shoulder-Extended Dual 5-Finger Super Open Hand Slap (using `forms.palm` prop!)
    for (const p of s.palms) {
      if (p.age < 0) continue;
      const t = clamp(p.age / p.clapAt, 0, 1);
      const fade = p.age > p.clapAt ? clamp(1 - (p.age - p.clapAt) / (p.ttl - p.clapAt), 0, 1) : 1;
      const gap = (1 - t * t) * p.r * 0.82;
      const palmSize = Math.round(p.r * 0.68);
      const perp = p.aim + Math.PI * 0.5 + p.rotOffset;
      const cx = p.tx ?? (owner.x + Math.cos(p.aim) * p.reach);
      const cy = p.ty ?? (owner.y + Math.sin(p.aim) * p.reach);

      for (const side of [-1, 1]) {
        const px = cx + Math.cos(perp) * side * gap;
        const py = cy + Math.sin(perp) * side * gap;
        const shX = owner.x + Math.cos(perp) * side * 14;
        const shY = owner.y - 16 + Math.sin(perp) * side * 12;
        const armAng = Math.atan2(py - shY, px - shX);
        const endX = px - Math.cos(armAng) * (palmSize * 0.24);
        const endY = py - Math.sin(armAng) * (palmSize * 0.24);
        const nx = -Math.sin(armAng), ny = Math.cos(armAng);
        const wStart = 6, wEnd = Math.max(10, palmSize * 0.14);
        // Tapered muscular forearm connecting shoulder into wrist guard!
        ctx.save();
        ctx.globalAlpha = fade * 0.92;
        const pg = ctx.createLinearGradient(shX, shY, endX, endY);
        pg.addColorStop(0, p.bGlow ? '#f472b6' : '#dc2626');
        pg.addColorStop(0.55, p.bGlow ? '#fbcfe8' : (p.over ? '#fb923c' : '#f5c29b'));
        pg.addColorStop(1, p.bGlow ? '#ec4899' : '#dc2626');
        ctx.fillStyle = pg;
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(shX + nx * wStart, shY + ny * wStart);
        ctx.lineTo(endX + nx * wEnd, endY + ny * wEnd);
        ctx.lineTo(endX - nx * wEnd, endY - ny * wEnd);
        ctx.lineTo(shX - nx * wStart, shY - ny * wStart);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        // Original forms.palm has wrist at bottom-left and fingers pointing -PI/4 (up-right).
        // Rotate by armAng + PI/4 (normal) or flipY & armAng - PI/4 (mirror) so wrist connects directly to arm!
        const drew = art?.drawProp?.(ctx, 'palm', px, py, palmSize, {
          flipY: side > 0,
          rot: side > 0 ? armAng - Math.PI * 0.25 : armAng + Math.PI * 0.25,
          alpha: fade,
        });
        if (!drew) {
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.fillStyle = p.bGlow ? '#f472b6' : '#fb923c'; ctx.strokeStyle = '#431407'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(px, py, palmSize * 0.34, palmSize * 0.48, 0, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      }
      if (p.clapped) {
        ctx.save();
        ctx.globalAlpha = fade * 0.92;
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 5 * fade;
        const cl = p.r * (0.4 + 0.65 * (1 - fade));
        ctx.beginPath(); ctx.moveTo(cx - cl, cy); ctx.lineTo(cx + cl, cy);
        ctx.moveTo(cx, cy - cl * 0.85); ctx.lineTo(cx, cy + cl * 0.85); ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Lv.5 Orbiting Three Colored Pills + Burning Calorie Flames + Swallow Sky Beam
    if (s.pillTier > 0) {
      const pills = s.pillTier >= 3 ? ['#22c55e', '#eab308', '#ef4444'] : s.pillTier === 2 ? ['#22c55e', '#eab308'] : ['#22c55e'];
      const nearFull = s.calorie >= 85;
      const orbR = Math.round((nearFull ? 24 : 38) * s.sizeScale);
      const spd = nearFull ? 7.5 : 3.2;
      ctx.save();
      for (let idx = 0; idx < pills.length; idx++) {
        const a = s.clock * spd + (idx * TAU) / pills.length;
        const px = owner.x + Math.cos(a) * orbR;
        const py = owner.y - 22 + Math.sin(a) * (orbR * 0.52);
        ctx.fillStyle = pills[idx]; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(px, py, nearFull ? 6.4 : 5.4, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.arc(px - 1.8, py - 1.8, 1.8, 0, TAU); ctx.fill();
      }
      if (s.overloadTimer > 0) {
        ctx.globalAlpha = 0.68;
        ctx.fillStyle = s.overloadTier >= 3 ? '#f43f5e' : s.overloadTier === 2 ? '#facc15' : '#4ade80';
        for (let f = 0; f < 5; f++) {
          const ph = (s.clock * 4 + f * 1.3) % 1;
          ctx.beginPath();
          ctx.ellipse(owner.x + Math.sin(f * 2.1 + s.clock * 5) * 18, owner.y - 8 - ph * 46, 4.5 * (1 - ph * 0.6), 9 * (1 - ph * 0.5), 0, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    for (const bm of s.pillBeams) {
      const p = clamp(bm.age / bm.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.82;
      const bw = (bm.guardian ? 90 : 54) * (1 - p * 0.45);
      const g = ctx.createLinearGradient(bm.x - bw, bm.y, bm.x + bw, bm.y);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, bm.color); g.addColorStop(0.5, bm.core);
      g.addColorStop(0.7, bm.color); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bm.x - bw, bm.y - 420, bw * 2, 430);
      if (bm.guardian) {
        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(bm.x, bm.y, 60 + p * 185, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Visible Shatter Cracked Armor Marks on debuffed foes
    for (const e of s.shatterList) {
      if (!targetable(e)) continue;
      ctx.save();
      ctx.translate(e.x, e.y - (e.r || 14) - 10);
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(7, 7); ctx.moveTo(7, -7); ctx.lineTo(-7, 7); ctx.stroke();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // 8. Lv.8 Super Expansion: Twin `forms.fist` Prop Slams + Flying Boulders
    for (const st of s.stomps) {
      if (st.delay > 0) continue;
      const p = clamp(st.age / st.impactAt, 0, 1);
      const fade = st.impacted ? clamp(1 - (st.age - st.impactAt) / (st.ttl - st.impactAt), 0, 1) : 1;
      const dropY = st.impacted ? 0 : (1 - p * p) * 240;
      const fSize = Math.round(st.r * 0.72);
      for (const side of [-1, 1]) {
        const fx = st.tx + side * fSize * 0.34;
        const fy = st.ty - dropY;
        const drew = art?.drawProp?.(ctx, 'fist', fx, fy, fSize, {
          rot: Math.PI * 0.5 + side * 0.14,
          alpha: fade,
        });
        if (!drew) {
          ctx.save(); ctx.globalAlpha = fade;
          ctx.fillStyle = st.isChoza ? '#b45309' : '#fb923c';
          ctx.strokeStyle = '#431407'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(fx, fy, fSize * 0.42, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.save(); ctx.globalAlpha = fade;
      for (const rk of st.rocks) {
        const rx = st.tx + rk.x, ry = st.ty + rk.y;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath(); ctx.ellipse(rx, ry + 4, rk.r * 0.9, rk.r * 0.45, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(rx, ry - rk.z); ctx.rotate(rk.rot);
        ctx.fillStyle = '#78716c'; ctx.strokeStyle = '#292524'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(rk.r, 0); ctx.lineTo(0, -rk.r * 0.85); ctx.lineTo(-rk.r, 0); ctx.lineTo(0, rk.r * 0.75);
        ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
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
      ctx.beginPath(); ctx.arc(b.x, b.y, rad, 0, TAU); ctx.stroke();
      if (b.ring) {
        ctx.strokeStyle = b.ring; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(b.x, b.y, rad * 0.84, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }

    // 10. Butterfly Chakra Petals & Starlight Dust
    for (const pt of s.petals) {
      const a = clamp(1 - pt.age / pt.ttl, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.88;
      ctx.fillStyle = pt.hue;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y, pt.r, pt.r * 0.58, pt.age * 4, 0, TAU); ctx.fill();
      if (pt.star) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * 0.35, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    // 11. Anime Impact Speed Lines
    if (s.impactFrame > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(s.impactFrame * 4.2, 0, 0.52);
      ctx.strokeStyle = '#fdf2f8'; ctx.lineWidth = 3;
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
          s.pillBeams.push({ x: this.x, y: this.y, color: '#ef4444', core: '#f472b6', tier: 3, age: 0, ttl: 0.65, guardian: true });
          s.bursts.push({ x: this.x, y: this.y, r: 265, age: 0, ttl: 0.55, color: '#ec4899', ring: '#22c55e', kind: 'butterfly' });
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
