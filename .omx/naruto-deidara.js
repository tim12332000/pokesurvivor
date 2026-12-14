/* Deidara (dex 30022) v2: 6 Distinct Survivor-Synergy Explosive Clay Mechanics + Katsu Dopamine System.
 * - C1: Orbital baby spider guard ring (anti-melee knockback) + homing birds that pull nearby XP gems.
 * - Clone: Taunt magnet decoy + 4s sticky clay slow mud zone on detonation (kite & crowd control).
 * - C2: Rideable Cute White Dragon (5.5s flight: +38% move speed, pass over enemies safely, paint mines along player's path!).
 * - Art is an Explosion!: Chain multiplier + Jackpot waves trigger XP magnet, 6% heal, & -0.15s ult CD per marked kill + once-per-run C0.
 * - C3: Gravity vacuum pull during drop + massive knockback shockwave + 5s burning clay ember zone.
 * - C4: Player-following mobile micron aura (slows enemies, executes <22% HP mobs, grand Katsu burst at end).
 */
(() => {
  'use strict';
  if (G.NarutoDeidara) return;

  const C = G.Combat;
  const DEX = 30022;
  const EPS = 1e-8;
  const MODES = new Set([
    'deidara-c1',
    'deidara-bird',
    'deidara-clone',
    'deidara-c2',
    'deidara-art',
    'deidara-c3',
    'deidara-rabbit',
  ]);

  const states = new Map();
  let serial = 0;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const alive = a => !!a && !a.dead && a.hp > 0;
  const valid = a => alive(a) && (a === G.Game.player || !!G.SelfClones?.isActor?.(a)) && (a.mon?.dex ?? a.dex) === DEX;
  const rank = m => clamp(Math.floor(m?.lvl || 1), 1, 5);
  const strong = e => !!(e && (e.boss || e.elite || e.legend || e.judge));
  const targetable = e => alive(e) && !e.friendly && e.behavior !== 'thief';
  const moveByMode = (a, mode) => a?.moves?.find(m => m.digiMode === mode) || null;
  const supports = m => MODES.has(typeof m === 'string' ? m : m?.digiMode);
  const epoch = () => G.CombatPulse?.epoch;

  function clearPath(ax, ay, bx, by, r = 1, target = null) {
    if (G.World?.projectilePathClear) {
      return G.World.projectilePathClear(ax, ay, bx, by, target, { radius: r, spacing: 6, includeStart: false });
    }
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n;
      const y = ay + (by - ay) * i / n;
      const b = G.World?.projectileBlock?.(x, y, r);
      if (b && b !== target) return false;
      if (!G.World?.projectileBlock && G.World?.isWall?.(x, y)) return false;
    }
    return true;
  }

  function stateLegal(s) {
    const gs = G.Game?.state;
    return !!s && states.get(s.owner) === s && valid(s.owner) &&
      s.world === G.World && s.epoch === epoch() && gs !== 'over' && gs !== 'ui';
  }

  function removeRideBonus(s) {
    if (!s || !s.rideSpeedApplied) return;
    if (s.owner && Number.isFinite(s.owner.spdMul)) {
      s.owner.spdMul = Math.max(0.2, s.owner.spdMul - s.rideSpeedApplied);
    }
    s.rideSpeedApplied = 0;
  }

  function clear(owner) {
    if (owner) {
      const s = states.get(owner);
      if (s) removeRideBonus(s);
      states.delete(owner);
    } else {
      for (const s of states.values()) removeRideBonus(s);
      states.clear();
    }
  }

  function stateFor(owner = G.Game?.player) {
    const s = states.get(owner);
    return s && stateLegal(s) ? s : null;
  }

  function getState(owner) {
    let s = stateFor(owner);
    if (!s) {
      s = {
        owner,
        world: G.World,
        epoch: epoch(),
        clock: 0,
        prevX: owner.x,
        prevY: owner.y,
        moving: false,
        cooldowns: { c1: 0, katsu: 2.2, clone: 0, c2: 1.5, c3: 3.0, rabbit: 0.6 },
        pose: null,
        roamingSpiders: [], // C1 cute clay spiders that walk around on the road & explode on enemy contact!
        orbitBirds: [],     // Wide-orbit bomber white bird(s) circling Deidara and dropping bombs onto the floor!
        fallingBombs: [],   // Bombs visually falling from the orbiting bird to the floor before arming as floor mines
        projectiles: [],   // C1 birds (XP-pulling), C2 rockets
        mines: [],         // Ground residual C1 clay & C2 macaron landmines
        marks: new Map(),  // enemy -> { stacks, until }
        clones: [],        // Taunt-magnet clay clones
        mudZones: [],      // Sticky white clay slow zones left by clones
        emberZones: [],    // Burning clay zones left by C3
        dragons: [],       // Rideable C2 dragon (follows player, paints mines along path)
        rideSpeedApplied: 0,
        c3Drops: [],       // Falling C3 No.18 with gravity vacuum pull
        rabbits: [],       // Cute white clay rabbits: 3 random hops then explode in place!
        chainQueue: [],    // Scheduled domino detonations
        blasts: [],        // Cute puffy cloud explosions & Katsu callouts
        cutIn: null,       // Iconic Naruto anime top-panel close-up Cut-in ("藝術就是爆炸！！")
        screenFlash: null, // Anime dark-sky contrast + white flash for C0/C3 Patrick Star pillar
        c0Used: false,
        invulnUntil: 0,
        stats: {
          casts: 0,
          detonations: 0,
          chainDetonations: 0,
          jackpots: 0,
          superJackpots: 0,
          c0Triggers: 0,
          hits: 0,
          damage: 0,
          maxChain: 0,
        },
      };
      states.set(owner, s);
    }
    return s;
  }

  function profile(a, m) {
    const L = rank(m);
    const Q = Math.max(0, Math.min(16, Math.floor(G.Quantity?.bonus(a) ?? a?.quantityPicks ?? a?.quantityBonus ?? 0)));
    const giantScale = Math.max(1, a?.giantScale || a?.anim?.scale || 1);
    const artMove = moveByMode(a, 'deidara-art');
    const A = artMove ? rank(artMove) : 0;
    const atk = a?.atk ?? 1;
    const cdMul = a?.cdMul ?? 1;
    const mode = typeof m === 'string' ? m : (m?.digiMode || 'deidara-c1');

    if (mode === 'deidara-c1') {
      const maxSpiders = Math.min(9, 3 + (L - 1) + Math.floor((Q + 1) / 2));
      const spiderSpawn = Math.min(2, 1 + (L >= 5 || Q >= 4 ? 1 : 0));
      return {
        kind: 'c1', L, Q, A,
        count: maxSpiders,
        maxSpiders,
        spiderSpawn,
        spiderBlastRadius: (38 + 4 * (L - 1) + 1.5 * Math.min(6, Q)) * Math.min(1.3, giantScale),
        spiderDmg: (86 + 14 * (L - 1)) * atk,
        katsuDmg: (72 + 14 * (L - 1)) * atk,
        blastRadius: (46 + 5 * (L - 1) + 1.5 * Math.min(6, Q)) * Math.min(1.3, giantScale),
        cd: Math.max(1.1, (2.4 - 0.15 * (L - 1)) * cdMul),
        katsuCd: Math.max(3.2, (5.5 - 0.3 * (L - 1)) * cdMul),
        maxMines: Math.min(14, 8 + L + Math.floor(Q / 3)),
      };
    }
    if (mode === 'deidara-bird') {
      const orbitBirds = Math.min(6, L + Math.floor(Q / 2));
      const birdDmgByLv = [96, 70, 64, 64, 66];
      return {
        kind: 'bird', L, Q, A,
        orbitBirds,
        orbitBirdRadius: (152 + 10 * (L - 1)) * Math.min(1.25, giantScale),
        orbitDropInterval: Math.max(2.4, (3.6 - 0.15 * (L - 1)) * cdMul),
        orbitBombDmg: birdDmgByLv[Math.min(4, Math.max(0, L - 1))] * atk,
        orbitBombRadius: (52 + 5 * (L - 1) + 1.5 * Math.min(6, Q)) * Math.min(1.3, giantScale),
        cd: 0,
      };
    }
    if (mode === 'deidara-clone') {
      return {
        kind: 'clone', L, Q, A,
        maxClones: Math.min(4, 1 + Math.floor(L / 2) + Math.floor(Q / 3)),
        blastRadius: (122 + 11 * (L - 1) + 3 * Math.min(6, Q)) * Math.min(1.35, giantScale),
        damage: (195 + 58 * (L - 1)) * atk,
        duration: 20.0,
        cd: Math.max(6.5, (13.0 - 0.9 * (L - 1)) * cdMul),
      };
    }
    if (mode === 'deidara-c2') {
      return {
        kind: 'c2', L, Q, A,
        mines: Math.min(10, 4 + Math.floor((L + 1) / 2) + Math.floor(Q / 2)),
        mineRadius: (86 + 7 * (L - 1)) * Math.min(1.3, giantScale),
        mineDmg: (165 + 52 * (L - 1)) * atk,
        duration: 4.8 + 0.3 * (L - 1),
        rideSpeedPct: 0.38 + 0.04 * (L - 1),
        cd: Math.max(12.0, (22.0 - 1.2 * (L - 1)) * cdMul),
        maxHops: 8,
      };
    }
    if (mode === 'deidara-art') {
      const extraByLv = [1, 1, 2, 2, 3];
      return {
        kind: 'art', L, Q, A: L,
        extraBlasts: extraByLv[Math.min(4, Math.max(0, L - 1))],
        echoInterval: 0.24,
        echoDmgScale: 0.85 + 0.08 * (L - 1),
        c0Unlocked: L >= 3,
        c0Radius: 600,
        c0Dmg: (860 + 230 * (L - 1)) * atk,
      };
    }
    if (mode === 'deidara-rabbit') {
      return {
        kind: 'rabbit', L, Q, A,
        count: Math.min(4, 1 + Math.floor((L - 1) / 2) + Math.floor(Q / 3)),
        hops: 3,
        hopDistMin: 62,
        hopDistMax: 108,
        hopDuration: 0.40,
        pauseDuration: 0.14,
        fuseDuration: 0.18,
        blastRadius: (72 + 7 * (L - 1)) * Math.min(1.3, giantScale),
        dmg: (160 + 48 * (L - 1)) * atk,
        cd: Math.max(3.6, (7.0 - 0.5 * (L - 1)) * cdMul),
      };
    }
    // deidara-c3
    return {
      kind: 'c3', L, Q, A,
      submunitions: Math.min(6, (L >= 2 ? 2 : 0) + (L >= 4 ? 2 : 0) + Math.floor(Q / 2)),
      coreRadius: (280 + 20 * (L - 1)) * Math.min(1.45, giantScale),
      waveRadius: (360 + 25 * (L - 1)) * Math.min(1.45, giantScale),
      igniteRadius: 540 + 30 * (L - 1),
      emberRadius: (210 + 20 * (L - 1)) * Math.min(1.4, giantScale),
      emberDuration: 5.0,
      emberDps: (48 + 16 * (L - 1)) * atk,
      coreDmg: (460 + 145 * (L - 1)) * atk,
      waveDmg: (240 + 76 * (L - 1)) * atk,
      subDmg: (125 + 36 * (L - 1)) * atk,
      fallTime: 0.95,
      cd: Math.max(18.0, (32.0 - 1.6 * (L - 1)) * cdMul),
    };
  }

  function setPose(s, phase, duration, aim) {
    s.pose = {
      phase,
      age: 0,
      phaseAge: 0,
      phaseDuration: Math.max(0.16, duration),
      duration: Math.max(0.2, duration),
      aim: Number.isFinite(aim) ? aim : (s.pose?.aim ?? 0),
      moving: s.moving,
    };
  }

  function activeFor(actor) {
    const s = stateFor(actor);
    if (!s || !s.pose) return null;
    return { ...s.pose, moving: s.moving, walkTime: s.clock };
  }

  function findTargets(x, y, radius, needLos = true) {
    const seen = new Set();
    const out = [];
    for (const e of G.EnemyMgr.queryCircle(x, y, radius + 48)) {
      if (seen.has(e) || !targetable(e)) continue;
      seen.add(e);
      if (dist(x, y, e.x, e.y) > radius + (e.r || 0)) continue;
      if (needLos && !clearPath(x, y, e.x, e.y, 1, e)) continue;
      out.push(e);
    }
    return out;
  }

  function pullPickupsToward(x, y, radius, strength = 1.0) {
    const list = G.Pickups?.list || G.Pickups?.items || G.PickupMgr?.list;
    if (!Array.isArray(list)) return;
    for (const pk of list) {
      if (!pk || pk.dead || pk.collected) continue;
      const d = dist(x, y, pk.x, pk.y);
      if (d > 4 && d <= radius) {
        if (strength >= 0.99) {
          pk.magnet = true;
          pk.magnetized = true;
        }
        const step = Math.min(d, 260 * strength);
        pk.x += (x - pk.x) / d * step;
        pk.y += (y - pk.y) / d * step;
      }
    }
  }

  function pushEnemyAway(e, ox, oy, amount) {
    if (!targetable(e) || amount <= 0) return;
    const d = dist(ox, oy, e.x, e.y) || 1;
    const scale = strong(e) ? 0.25 : 1.0;
    const nx = e.x + (e.x - ox) / d * amount * scale;
    const ny = e.y + (e.y - oy) / d * amount * scale;
    if (G.World?.isFree?.(nx, ny, e.r || 10, true)) {
      e.x = nx;
      e.y = ny;
    }
  }

  function dealDamage(s, enemy, amount, moveId, label, fxColor = '#ffb902', knock = 0, ox = 0, oy = 0) {
    if (!stateLegal(s) || !targetable(enemy) || amount <= 0) return false;
    const owner = s.owner;
    const wasMarked = s.marks.has(enemy);
    const mult = G.Types?.mult?.('fire', enemy.types) ?? 1;
    const crit = Math.random() < (owner.critChance || 0);
    const dmg = amount * mult * (G.Weather?.mult?.('fire') ?? 1) * (crit ? 1.5 : 1);
    const eff = crit ? 'crit' : G.Types?.label?.(mult);
    try {
      if (typeof enemy.hurt === 'function') {
        enemy.hurt(dmg, fxColor, 0, 0, 0, eff, owner, moveId);
      } else {
        enemy.hp = Math.max(0, enemy.hp - dmg);
      }
    } catch (_) {
      return false;
    }
    if (!stateLegal(s)) return false;
    owner.onDealt?.(dmg);
    if (!stateLegal(s)) return false;
    owner.dmgDealt = (owner.dmgDealt || 0) + dmg;
    s.stats.hits++;
    s.stats.damage += dmg;
    if (knock > 0 && targetable(enemy)) pushEnemyAway(enemy, ox, oy, knock);

    // Art passive synergy: remove old cdRefundPerKill call (Art is now pure repeat-blast + C0)

    if (G.Particles?.burst && Math.random() < 0.35) {
      G.Particles.burst(enemy.x, enemy.y, fxColor, 3, 90);
    }
    return stateLegal(s);
  }

  function addMark(s, enemy, stacks = 1) {
    if (!targetable(enemy)) return;
    const prev = s.marks.get(enemy) || { stacks: 0, until: 0 };
    prev.stacks = Math.min(6, prev.stacks + stacks);
    prev.until = s.clock + 8.0;
    s.marks.set(enemy, prev);
  }

  function addBlast(s, x, y, radius, style = 'normal', text = '') {
    if (s.blasts.length >= 64) s.blasts.shift();
    s.blasts.push({
      x, y, radius, style, text,
      age: 0,
      duration: style === 'c0' ? 1.55 : style === 'c3' ? 1.35 : style === 'jackpot' || style === 'super' ? 0.65 : 0.42,
    });
  }

  function clearEnemyProjectilesIn(x, y, radius) {
    const projs = G.Combat?.eProjs || G.Combat?.enemyProjs;
    if (!Array.isArray(projs)) return 0;
    let cleared = 0;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      if (p && dist(x, y, p.x, p.y) <= radius) {
        projs.splice(i, 1);
        cleared++;
      }
    }
    return cleared;
  }

  function triggerExplosion(s, opts) {
    if (!stateLegal(s)) return 0;
    const {
      x, y, radius, damage, moveId, label,
      style = 'normal',
      chainId = ++serial,
      hop = 0,
      chainCountRef = { count: 0 },
      needLos = true,
      text = '',
      canChain = true,
      allowJackpot = true,
      isEcho = false,
      knock = 0,
    } = opts;

    const owner = s.owner;
    const artMove = moveByMode(owner, 'deidara-art');
    const artSpec = artMove ? profile(owner, artMove) : null;

    chainCountRef.count++;
    s.stats.detonations++;
    if (hop > 0 || isEcho) s.stats.chainDetonations++;
    if (chainCountRef.count > s.stats.maxChain) s.stats.maxChain = chainCountRef.count;

    const hopMul = 1 + Math.min(10, hop) * 0.10;
    const effRadius = radius * (1 + Math.min(10, hop) * 0.05);
    const effDmg = damage * hopMul;

    addBlast(s, x, y, effRadius, style, text);
    if (owner === G.Game.player && G.Audio?.sfx && (!G.Camera?.sees || G.Camera.sees(x, y, 80))) {
      const heavy = style === 'c0' || style === 'c3';
      const minGap = heavy ? 0.1 : 0.14;
      if (s.clock - (s.lastBlastSfxAt ?? -9) >= minGap) {
        s.lastBlastSfxAt = s.clock;
        G.Audio.sfx(heavy ? 'quake' : 'break');
      }
    }

    const targets = findTargets(x, y, effRadius, needLos);
    for (const e of targets) {
      if (!stateLegal(s)) return chainCountRef.count;
      let total = effDmg;
      const mark = s.marks.get(e);
      if (mark && mark.until > s.clock && mark.stacks > 0) {
        const c1Move = moveByMode(owner, 'deidara-c1');
        const c1Spec = c1Move ? profile(owner, c1Move) : { katsuDmg: 58 * (owner.atk ?? 1) };
        total += mark.stacks * c1Spec.katsuDmg * 0.5;
        s.marks.delete(e);
        chainCountRef.count++;
        if (chainCountRef.count > s.stats.maxChain) s.stats.maxChain = chainCountRef.count;
      }
      if (!dealDamage(s, e, total, moveId, label, style === 'c0' ? '#e11d48' : '#ffb902', knock, x, y)) {
        return chainCountRef.count;
      }
    }

    if (!stateLegal(s)) return chainCountRef.count;

    if (canChain && !isEcho && hop < 10) {
      const igniteRange = effRadius + 55;
      for (const mine of s.mines) {
        if (mine.detonated) continue;
        if (dist(x, y, mine.x, mine.y) <= igniteRange && clearPath(x, y, mine.x, mine.y)) {
          mine.detonated = true;
          s.chainQueue.push({
            delay: 0.075,
            x: mine.x,
            y: mine.y,
            radius: mine.radius,
            damage: mine.damage,
            moveId: mine.moveId,
            label: mine.label,
            style: mine.kind === 'c2Mine' ? 'c2' : 'normal',
            chainId,
            hop: hop + 1,
            chainCountRef,
            allowJackpot,
          });
        }
      }
      // Stationary white clay clones are NOT chain-detonated by friendly blasts; only enemy contact triggers them!
    }

    // "Art is an Explosion!" — Simple & ultra-satisfying: after every non-echo explosion, explode again +1..+5 times (1 per level)!
    if (allowJackpot && !isEcho && artSpec && artSpec.extraBlasts > 0 && s.chainQueue.length < 48) {
      s.stats.jackpots++;
      for (let k = 1; k <= artSpec.extraBlasts; k++) {
        s.chainQueue.push({
          delay: k * artSpec.echoInterval,
          x, y,
          radius: effRadius * (1 + k * 0.08),
          damage: effDmg * artSpec.echoDmgScale,
          moveId: 'naruto-deidara-art',
          label: '藝術就是爆炸！',
          style: k === artSpec.extraBlasts ? 'jackpot' : 'normal',
          text: k === artSpec.extraBlasts ? '喝！！' : '',
          chainId,
          hop,
          chainCountRef,
          needLos,
          canChain: false,
          allowJackpot: false,
          isEcho: true,
        });
      }
    }

    return chainCountRef.count;
  }

  function spawnMine(s, x, y, kind, radius, damage, moveId, label, life = 12) {
    if (!G.World?.isFree?.(x, y, 8, true)) return false;
    const c1Move = moveByMode(s.owner, 'deidara-c1');
    const maxMines = c1Move ? profile(s.owner, c1Move).maxMines : 22;
    if (s.mines.length >= maxMines) {
      const idx = s.mines.findIndex(m => m.kind !== 'c2Mine');
      s.mines.splice(idx >= 0 ? idx : 0, 1);
    }
    s.mines.push({
      x, y, kind, radius, damage, moveId, label,
      age: 0, life, armTime: kind === 'c2Mine' ? 0.3 : 0.2,
      detonated: false,
    });
    return true;
  }

  function castC1(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    if (s.roamingSpiders.length >= spec.maxSpiders) return false;

    // Pure autonomous roaming clay spiders (no hand-thrown projectiles!)
    let spawned = 0;
    for (let k = 0; k < spec.spiderSpawn && s.roamingSpiders.length < spec.maxSpiders; k++) {
      const ang = Math.random() * Math.PI * 2;
      const sx = owner.x + Math.cos(ang) * 28;
      const sy = owner.y + Math.sin(ang) * 28;
      s.roamingSpiders.push({
        x: G.World?.isFree?.(sx, sy, 8, true) ? sx : owner.x,
        y: G.World?.isFree?.(sx, sy, 8, true) ? sy : owner.y,
        dir: ang,
        wanderTimer: 0.7 + Math.random() * 1.1,
        speed: 96 + Math.random() * 24,
        chaseSpeed: 205,
        age: 0,
        life: 16.0,
        damage: spec.spiderDmg,
        blastRadius: spec.spiderBlastRadius,
        moveId: move.id,
        chasing: false,
      });
      spawned++;
    }
    if (!spawned) return false;
    setPose(s, 'mould', 0.28, s.pose?.aim ?? 0);
    s.cooldowns.c1 = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;
    return true;
  }

  function triggerKatsuPulse(s) {
    const owner = s.owner;
    const c1Move = moveByMode(owner, 'deidara-c1');
    if (!c1Move) return false;
    const spec = profile(owner, c1Move);

    let markedEnemies = [];
    for (const [e, mk] of s.marks) {
      if (targetable(e) && mk.until > s.clock) markedEnemies.push(e);
      else s.marks.delete(e);
    }
    const armedMines = s.mines.filter(m => !m.detonated && m.age >= m.armTime);
    if (markedEnemies.length + armedMines.length < 2) return false;

    setPose(s, 'katsu', 0.36, s.pose?.aim ?? 0);
    s.cooldowns.katsu = spec.katsuCd;
    const chainId = ++serial;
    const chainRef = { count: 0 };

    let first = true;
    for (const e of markedEnemies.slice(0, 4)) {
      if (!stateLegal(s)) return true;
      triggerExplosion(s, {
        x: e.x, y: e.y,
        radius: spec.blastRadius,
        damage: spec.katsuDmg,
        moveId: c1Move.id,
        label: '起爆黏土・喝！',
        style: 'normal',
        text: first ? '喝！' : '',
        chainId,
        hop: 0,
        chainCountRef: chainRef,
      });
      first = false;
    }

    for (const mine of armedMines.slice(0, 2)) {
      if (!stateLegal(s)) return true;
      if (mine.detonated) continue;
      mine.detonated = true;
      triggerExplosion(s, {
        x: mine.x, y: mine.y,
        radius: mine.radius,
        damage: mine.damage,
        moveId: mine.moveId,
        label: mine.label,
        style: mine.kind === 'c2Mine' ? 'c2' : 'normal',
        text: first ? '喝！' : '',
        chainId,
        hop: 0,
        chainCountRef: chainRef,
      });
      first = false;
    }
    return true;
  }

  function castClone(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    if (s.clones.length >= spec.maxClones) s.clones.shift();

    // Place a stationary pure-white clay copy of Deidara right where he stands (30s lifetime, explodes on contact, nothing else!)
    setPose(s, 'mould', 0.28, s.pose?.aim ?? 0);
    s.cooldowns.clone = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    s.clones.push({
      x: owner.x,
      y: owner.y,
      dir: owner.anim?.dir ?? 0,
      scale: owner.anim?.scale || 1,
      age: 0,
      duration: spec.duration,
      blastRadius: spec.blastRadius,
      damage: spec.damage,
      detonated: false,
    });
    return true;
  }

  function castC2(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    const list = findTargets(owner.x, owner.y, 460, false);

    setPose(s, 'summon', 0.45, list.length ? Math.atan2(list[0].y - owner.y, list[0].x - owner.x) : (s.pose?.aim ?? 0));
    s.cooldowns.c2 = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    // Mount Cute C2 White Dragon: speed boost via writable spdMul + flight + paint macaron landmines along your path!
    if (!s.rideSpeedApplied && Number.isFinite(owner.spdMul)) {
      owner.spdMul += spec.rideSpeedPct;
      s.rideSpeedApplied = spec.rideSpeedPct;
    }

    s.dragons.push({
      x: owner.x,
      y: owner.y,
      age: 0,
      duration: spec.duration,
      minesLeft: spec.mines,
      lastMineX: owner.x,
      lastMineY: owner.y,
      mineRadius: spec.mineRadius,
      mineDmg: spec.mineDmg,
      moveId: move.id,
      facingLeft: list.length ? list[0].x < owner.x : false,
    });
    return true;
  }

  function castC3(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    const list = findTargets(owner.x, owner.y, 420, false);
    if (!list.length) return false;

    let best = list[0], bestCount = 0;
    for (const cand of list.slice(0, 10)) {
      let c = 0;
      for (const other of list) {
        if (dist(cand.x, cand.y, other.x, other.y) <= spec.coreRadius) c++;
      }
      if (c > bestCount) { bestCount = c; best = cand; }
    }

    setPose(s, 'summon', 0.48, Math.atan2(best.y - owner.y, best.x - owner.x));
    s.cooldowns.c3 = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    s.c3Drops.push({
      x: best.x,
      y: best.y,
      age: 0,
      fallTime: spec.fallTime,
      spec,
      moveId: move.id,
      detonated: false,
      waveDone: false,
    });
    return true;
  }

  function pickRabbitHopTarget(x, y, minDist, maxDist) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const d = minDist + Math.random() * (maxDist - minDist);
      const tx = x + Math.cos(ang) * d;
      const ty = y + Math.sin(ang) * d;
      if (!G.World?.isFree || G.World.isFree(tx, ty, 12, true)) {
        return { tx, ty, dir: ang };
      }
    }
    const fallbackAng = Math.random() * Math.PI * 2;
    return { tx: x + Math.cos(fallbackAng) * 24, ty: y + Math.sin(fallbackAng) * 24, dir: fallbackAng };
  }

  function castRabbit(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    setPose(s, 'summon', 0.36, Math.random() * Math.PI * 2);
    s.cooldowns.rabbit = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    for (let i = 0; i < spec.count; i++) {
      if (s.rabbits.length >= 14) s.rabbits.shift();
      const spawnAng = (Math.PI * 2 * i) / Math.max(1, spec.count) + Math.random() * 0.8;
      const sx = owner.x + Math.cos(spawnAng) * 20;
      const sy = owner.y + Math.sin(spawnAng) * 20;
      const first = pickRabbitHopTarget(sx, sy, spec.hopDistMin, spec.hopDistMax);
      s.rabbits.push({
        x: sx,
        y: sy,
        startX: sx,
        startY: sy,
        targetX: first.tx,
        targetY: first.ty,
        facingLeft: Math.cos(first.dir) < 0,
        hopIndex: 0,       // 0, 1, 2 -> 3 hops total
        maxHops: spec.hops,
        phase: 'hop',      // 'hop' -> 'pause' -> 'hop' -> ... -> 'fuse' -> BOOM!
        phaseAge: 0,
        hopDuration: spec.hopDuration,
        pauseDuration: spec.pauseDuration,
        fuseDuration: spec.fuseDuration,
        hopDistMin: spec.hopDistMin,
        hopDistMax: spec.hopDistMax,
        blastRadius: spec.blastRadius,
        damage: spec.dmg,
        moveId: move.id,
        z: 0,
      });
    }
    return true;
  }

  function triggerC0Ultimate(s) {
    const owner = s.owner;
    const artMove = moveByMode(owner, 'deidara-art');
    if (!artMove || s.c0Used) return false;
    const spec = profile(owner, artMove);
    if (!spec.c0Unlocked) return false;

    s.c0Used = true;
    s.stats.c0Triggers++;
    owner.hp = Math.max(1, Math.round((owner.maxHp || 100) * 0.25));
    s.invulnUntil = s.clock + 1.4;
    setPose(s, 'katsu', 0.85, 0);
    s.screenFlash = { age: 0, duration: 1.25, strength: 0.65 };

    clearEnemyProjectilesIn(owner.x, owner.y, spec.c0Radius);
    const chainId = ++serial;
    triggerExplosion(s, {
      x: owner.x,
      y: owner.y,
      radius: spec.c0Radius,
      damage: spec.c0Dmg,
      moveId: artMove.id,
      label: 'C0・究極藝術！',
      style: 'c0',
      text: '究極藝術・喝！！',
      chainId,
      hop: 0,
      chainCountRef: { count: 0, jackpotRolled: true },
      needLos: false,
      allowJackpot: false,
      knock: 140,
    });
    return true;
  }

  function updateState(s, dt) {
    const owner = s.owner;
    s.clock += dt;
    const dxMove = owner.x - s.prevX;
    const dyMove = owner.y - s.prevY;
    const moved = Math.hypot(dxMove, dyMove);
    s.moving = moved > 0.35;
    s.prevX = owner.x;
    s.prevY = owner.y;

    if (s.pose) {
      s.pose.age += dt;
      s.pose.phaseAge += dt;
      s.pose.moving = s.moving;
      if (s.pose.age >= s.pose.duration) s.pose = null;
    }

    for (const k of Object.keys(s.cooldowns)) {
      s.cooldowns[k] = Math.max(0, s.cooldowns[k] - dt);
    }
    for (const m of owner.moves || []) {
      if (m.digiMode === 'deidara-c1') m.t = s.cooldowns.c1;
      else if (m.digiMode === 'deidara-clone') m.t = s.cooldowns.clone;
      else if (m.digiMode === 'deidara-c2') m.t = s.cooldowns.c2;
      else if (m.digiMode === 'deidara-c3') m.t = s.cooldowns.c3;
      else if (m.digiMode === 'deidara-rabbit') m.t = s.cooldowns.rabbit;
    }

    for (const [e, mk] of s.marks) {
      if (!targetable(e) || mk.until <= s.clock) s.marks.delete(e);
    }

    // Auto-cast cadence
    const mC1 = moveByMode(owner, 'deidara-c1');
    if (mC1 && s.cooldowns.c1 <= EPS) castC1(s, mC1);

    const mClone = moveByMode(owner, 'deidara-clone');
    if (mClone && s.cooldowns.clone <= EPS) castClone(s, mClone);

    const mC2 = moveByMode(owner, 'deidara-c2');
    if (mC2 && s.cooldowns.c2 <= EPS) castC2(s, mC2);

    const mC3 = moveByMode(owner, 'deidara-c3');
    if (mC3 && s.cooldowns.c3 <= EPS) castC3(s, mC3);

    const mRabbit = moveByMode(owner, 'deidara-rabbit');
    if (mRabbit && s.cooldowns.rabbit <= EPS) castRabbit(s, mRabbit);

    if (mC1 && s.cooldowns.katsu <= EPS) triggerKatsuPulse(s);

    // 1. Update C1 Autonomous Roaming Clay Spiders (walk around on the road, chase nearby enemies & explode on contact!)
    for (let i = s.roamingSpiders.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const sp = s.roamingSpiders[i];
      sp.age += dt;
      if (sp.age >= sp.life) {
        s.roamingSpiders.splice(i, 1);
        continue;
      }

      // Check for nearby enemy to lock onto & rush, or explode immediately on contact
      let nearest = null, bestD = 175;
      for (const e of G.EnemyMgr.queryCircle(sp.x, sp.y, 175)) {
        if (!targetable(e)) continue;
        const d = dist(sp.x, sp.y, e.x, e.y);
        if (d < bestD) { bestD = d; nearest = e; }
      }

      if (nearest && bestD <= (nearest.r || 14) + 18) {
        // Touched enemy -> BOOM! Real AOE explosion + domino chain ignition!
        s.roamingSpiders.splice(i, 1);
        triggerExplosion(s, {
          x: sp.x, y: sp.y,
          radius: sp.blastRadius,
          damage: sp.damage,
          moveId: sp.moveId,
          label: 'C1・漫步黏土蜘蛛',
          style: 'normal',
          text: '喝！',
          knock: 36,
        });
        continue;
      }

      let spd = sp.speed;
      if (nearest) {
        sp.chasing = true;
        sp.dir = Math.atan2(nearest.y - sp.y, nearest.x - sp.x);
        spd = sp.chaseSpeed;
      } else {
        sp.chasing = false;
        sp.wanderTimer -= dt;
        const distOwner = dist(sp.x, sp.y, owner.x, owner.y);
        if (distOwner > 360) {
          // Gently stroll back toward Deidara so spiders stay around the action
          sp.dir = Math.atan2(owner.y - sp.y, owner.x - sp.x) + (Math.random() - 0.5) * 0.7;
          sp.wanderTimer = 0.9;
        } else if (sp.wanderTimer <= 0) {
          sp.dir += (Math.random() - 0.5) * 2.2;
          sp.wanderTimer = 0.7 + Math.random() * 1.2;
        }
      }

      const nx = sp.x + Math.cos(sp.dir) * spd * dt;
      const ny = sp.y + Math.sin(sp.dir) * spd * dt;
      if (G.World?.isFree?.(nx, ny, 8, true)) {
        sp.x = nx;
        sp.y = ny;
      } else {
        // Bounce smoothly off walls & keep strolling
        sp.dir += Math.PI * 0.65 + (Math.random() - 0.5) * 0.6;
        sp.wanderTimer = 0.5;
      }
    }

    // 1b. Update Wide-Orbit Bomber White Bird(s) (dedicated Lv.2 skill: naruto-deidara-bird)
    const mBird = moveByMode(owner, 'deidara-bird');
    if (mBird) {
      const birdSpec = profile(owner, mBird);
      const prevBirdCount = s.orbitBirds.length;
      while (s.orbitBirds.length < birdSpec.orbitBirds) {
        const idx = s.orbitBirds.length;
        s.orbitBirds.push({
          angle: (Math.PI * 2 * idx) / Math.max(1, birdSpec.orbitBirds),
          dropTimer: 0.45 + idx * 0.35,
          x: owner.x + birdSpec.orbitBirdRadius,
          y: owner.y,
          facingLeft: false,
        });
      }
      if (s.orbitBirds.length > birdSpec.orbitBirds) s.orbitBirds.length = birdSpec.orbitBirds;
      if (s.orbitBirds.length !== prevBirdCount && s.orbitBirds.length > 0) {
        const baseAngle = s.orbitBirds[0].angle || 0;
        const n = s.orbitBirds.length;
        for (let bi = 0; bi < n; bi++) {
          s.orbitBirds[bi].angle = baseAngle + (Math.PI * 2 * bi) / n;
        }
      }

      for (const bird of s.orbitBirds) {
        if (!stateLegal(s)) return;
        const prevAngle = bird.angle;
        bird.angle += dt * 0.72;
        const bx = owner.x + Math.cos(bird.angle) * birdSpec.orbitBirdRadius;
        const by = owner.y + Math.sin(bird.angle) * birdSpec.orbitBirdRadius;
        bird.facingLeft = Math.cos(bird.angle) < Math.cos(prevAngle);
        bird.x = bx;
        bird.y = by;
        // Gently sweep nearby XP gems along the bird's orbit path toward Deidara
        pullPickupsToward(owner.x, owner.y, birdSpec.orbitBirdRadius + 40, dt * 0.7);
        bird.dropTimer -= dt;
        if (bird.dropTimer <= 0) {
          bird.dropTimer = birdSpec.orbitDropInterval;
          if (G.World?.isFree?.(bx, by, 8, true)) {
            s.fallingBombs.push({
              x: bx,
              y: by,
              age: 0,
              duration: 0.32,
              radius: birdSpec.orbitBombRadius,
              damage: birdSpec.orbitBombDmg,
              moveId: mBird.id,
            });
          }
        }
      }
    } else if (s.orbitBirds.length) {
      s.orbitBirds.length = 0;
    }

    // Update bombs falling from the orbiting bird onto the floor -> arm as proximity floor mines!
    for (let i = s.fallingBombs.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const fb = s.fallingBombs[i];
      fb.age += dt;
      if (fb.age >= fb.duration) {
        s.fallingBombs.splice(i, 1);
        spawnMine(s, fb.x, fb.y, 'birdBomb', fb.radius, fb.damage, fb.moveId, '白鳥空投炸彈', 8);
      }
    }

    // 2. Update Projectiles (C1 XP-pulling birds, C2 rockets)
    for (let i = s.projectiles.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const p = s.projectiles[i];
      p.age += dt;
      if (p.age >= p.life) {
        if (p.leavesMine) {
          spawnMine(s, p.x, p.y, p.kind, p.blastRadius, p.katsuDmg, p.moveId, p.label, 9);
        }
        s.projectiles.splice(i, 1);
        continue;
      }
      if (p.homing > 0 && targetable(p.target)) {
        const want = Math.atan2(p.target.y - p.y, p.target.x - p.x);
        const cur = Math.atan2(p.vy, p.vx);
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const next = cur + clamp(diff, -p.homing * dt, p.homing * dt);
        p.vx = Math.cos(next) * p.speed;
        p.vy = Math.sin(next) * p.speed;
      }
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      if (G.World?.isWall?.(nx, ny)) {
        if (p.detonateOnHit) {
          triggerExplosion(s, {
            x: p.x, y: p.y,
            radius: p.blastRadius,
            damage: p.impactDmg,
            moveId: p.moveId,
            label: p.label,
            style: 'c2',
          });
        } else if (p.leavesMine) {
          spawnMine(s, p.x, p.y, p.kind, p.blastRadius, p.katsuDmg, p.moveId, p.label, 9);
        }
        s.projectiles.splice(i, 1);
        continue;
      }
      p.x = nx;
      p.y = ny;

      // C1 Cute Birds gently sweep nearby XP gems toward Deidara as they fly!
      if (p.pullsXp) {
        pullPickupsToward(owner.x, owner.y, 130, dt * 1.4);
      }

      let hitEnemy = null;
      for (const e of G.EnemyMgr.queryCircle(p.x, p.y, 28)) {
        if (targetable(e) && dist(p.x, p.y, e.x, e.y) <= (e.r || 14) + 12) {
          hitEnemy = e;
          break;
        }
      }
      if (hitEnemy) {
        s.projectiles.splice(i, 1);
        if (p.detonateOnHit) {
          triggerExplosion(s, {
            x: hitEnemy.x, y: hitEnemy.y,
            radius: p.blastRadius,
            damage: p.impactDmg,
            moveId: p.moveId,
            label: p.label,
            style: 'c2',
          });
        } else {
          addMark(s, hitEnemy, 1);
          dealDamage(s, hitEnemy, p.impactDmg, p.moveId, p.label, '#f4f6f8');
          if (stateLegal(s) && p.leavesMine) {
            spawnMine(s, hitEnemy.x, hitEnemy.y, p.kind, p.blastRadius, p.katsuDmg, p.moveId, p.label, 9);
          }
        }
      }
    }

    // 3. Update Ground Mines (proximity detonation for C2 macaron mines)
    for (let i = s.mines.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const m = s.mines[i];
      if (m.detonated) { s.mines.splice(i, 1); continue; }
      m.age += dt;
      if (m.age >= m.life) { s.mines.splice(i, 1); continue; }
      if ((m.kind === 'c2Mine' || m.kind === 'birdBomb') && m.age >= m.armTime) {
        for (const e of G.EnemyMgr.queryCircle(m.x, m.y, 44)) {
          if (targetable(e) && dist(m.x, m.y, e.x, e.y) <= 34 + (e.r || 0)) {
            m.detonated = true;
            s.mines.splice(i, 1);
            triggerExplosion(s, {
              x: m.x, y: m.y,
              radius: m.radius,
              damage: m.damage,
              moveId: m.moveId,
              label: m.label,
              style: m.kind === 'c2Mine' ? 'c2' : 'normal',
              text: '喝！',
            });
            break;
          }
        }
      }
    }

    // 4. Update Stationary White Clay Clones (30s lifetime, explode on enemy contact, do nothing else!)
    for (let i = s.clones.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const cl = s.clones[i];
      if (cl.detonated) { s.clones.splice(i, 1); continue; }
      cl.age += dt;
      if (cl.age >= cl.duration) {
        s.clones.splice(i, 1);
        continue;
      }
      // Explode only when an enemy touches the clay clone (after a brief 0.4s placement arm)
      if (cl.age < 0.4) continue;
      for (const e of G.EnemyMgr.queryCircle(cl.x, cl.y, 40)) {
        if (targetable(e) && dist(cl.x, cl.y, e.x, e.y) <= (e.r || 14) + 22) {
          cl.detonated = true;
          s.clones.splice(i, 1);
          triggerExplosion(s, {
            x: cl.x, y: cl.y,
            radius: cl.blastRadius,
            damage: cl.damage,
            moveId: 'naruto-deidara-clone',
            label: '起爆黏土分身',
            style: 'c2',
            text: '分身・喝！',
          });
          break;
        }
      }
    }

    for (let i = s.mudZones.length - 1; i >= 0; i--) {
      const mz = s.mudZones[i];
      mz.age += dt;
      mz.markTick += dt;
      const doMark = mz.markTick >= 0.85;
      if (doMark) mz.markTick = 0;
      for (const e of G.EnemyMgr.queryCircle(mz.x, mz.y, mz.radius)) {
        if (!targetable(e)) continue;
        if (dist(mz.x, mz.y, e.x, e.y) <= mz.radius + (e.r || 0)) {
          // Sticky white clay slows enemies by 45% (respects existing slow timers cleanly)
          e.slowT = Math.max(e.slowT || 0, 0.35);
          e.slowMul = Math.min(e.slowMul || 1, strong(e) ? 0.8 : 0.55);
          if (doMark) addMark(s, e, 1);
        }
      }
      if (mz.age >= mz.duration) s.mudZones.splice(i, 1);
    }

    // 5. Update Rideable C2 White Dragon (mounted flight + paint macaron mines along player's path!)
    for (let i = s.dragons.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const dr = s.dragons[i];
      dr.age += dt;
      // Dragon carries Deidara directly!
      dr.x = owner.x;
      dr.y = owner.y - 6;
      if (Math.abs(dxMove) > 0.25) dr.facingLeft = dxMove < 0;

      // Paint macaron landmines along the player's flight path (every 52px moved, or every 0.65s if hovering)
      dr.mineTimer = (dr.mineTimer || 0) + dt;
      if (dr.minesLeft > 0 && (dist(owner.x, owner.y, dr.lastMineX, dr.lastMineY) >= 52 || dr.mineTimer >= 0.65)) {
        if (spawnMine(s, owner.x, owner.y + 8, 'c2Mine', dr.mineRadius, dr.mineDmg, dr.moveId, 'C2・空投地雷', 14)) {
          dr.minesLeft--;
          dr.lastMineX = owner.x;
          dr.lastMineY = owner.y;
          dr.mineTimer = 0;
        }
      }

      if (dr.age >= dr.duration) {
        s.dragons.splice(i, 1);
        if (!s.dragons.length) removeRideBonus(s);
      }
    }

    // 6. Update C3 No.18 Drops (gravity vacuum pull during fall + knockback wave + 5s burning ember zone!)
    for (let i = s.c3Drops.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const c3 = s.c3Drops[i];
      c3.age += dt;
      if (!c3.detonated) {
        // Gravity pressure pulls normal enemies inward toward the drop zone so they can't escape!
        for (const e of G.EnemyMgr.queryCircle(c3.x, c3.y, c3.spec.coreRadius)) {
          if (!targetable(e) || strong(e)) continue;
          const d = dist(e.x, e.y, c3.x, c3.y);
          if (d > 18 && d <= c3.spec.coreRadius) {
            const pull = Math.min(d - 14, 130 * dt);
            const nx = e.x + (c3.x - e.x) / d * pull;
            const ny = e.y + (c3.y - e.y) / d * pull;
            if (G.World?.isFree?.(nx, ny, e.r || 10, true)) { e.x = nx; e.y = ny; }
          }
        }
      }
      if (!c3.detonated && c3.age >= c3.fallTime) {
        c3.detonated = true;
        s.screenFlash = { age: 0, duration: 1.05, strength: 0.48 };
        setPose(s, 'katsu', 0.42, Math.atan2(c3.y - owner.y, c3.x - owner.x));
        const chainId = ++serial;
        const chainRef = { count: 0 };
        triggerExplosion(s, {
          x: c3.x, y: c3.y,
          radius: c3.spec.coreRadius,
          damage: c3.spec.coreDmg,
          moveId: c3.moveId,
          label: 'C3・十八番',
          style: 'c3',
          text: 'C3・喝！！',
          chainId,
          hop: 0,
          chainCountRef: chainRef,
          needLos: false,
          knock: 95,
        });
        if (!stateLegal(s)) return;
        s.emberZones.push({
          x: c3.x, y: c3.y,
          radius: c3.spec.emberRadius,
          age: 0,
          duration: c3.spec.emberDuration,
          dps: c3.spec.emberDps,
          moveId: c3.moveId,
          tick: 0,
        });
        for (const mine of s.mines) {
          if (!mine.detonated && dist(c3.x, c3.y, mine.x, mine.y) <= c3.spec.igniteRadius) {
            mine.detonated = true;
            s.chainQueue.push({
              delay: 0.08,
              x: mine.x, y: mine.y,
              radius: mine.radius,
              damage: mine.damage,
              moveId: mine.moveId,
              label: mine.label,
              style: 'c2',
              chainId,
              hop: 1,
              chainCountRef: chainRef,
              allowJackpot: true,
            });
          }
        }
        for (let k = 0; k < c3.spec.submunitions; k++) {
          const ang = (Math.PI * 2 * k) / Math.max(1, c3.spec.submunitions);
          const tx = c3.x + Math.cos(ang) * (120 + Math.random() * 140);
          const ty = c3.y + Math.sin(ang) * (120 + Math.random() * 140);
          s.chainQueue.push({
            delay: 0.16 + (k % 3) * 0.06,
            x: tx, y: ty,
            radius: 95,
            damage: c3.spec.subDmg,
            moveId: c3.moveId,
            label: 'C3・子母黏土彈',
            style: 'normal',
            chainId,
            hop: 2,
            chainCountRef: chainRef,
            allowJackpot: true,
          });
        }
      }
      if (c3.detonated && !c3.waveDone && c3.age >= c3.fallTime + 0.22) {
        c3.waveDone = true;
        triggerExplosion(s, {
          x: c3.x, y: c3.y,
          radius: c3.spec.waveRadius,
          damage: c3.spec.waveDmg,
          moveId: c3.moveId,
          label: 'C3・震盪衝擊波',
          style: 'c3wave',
          needLos: false,
          canChain: false,
          allowJackpot: false,
          knock: 120,
        });
        s.c3Drops.splice(i, 1);
      }
    }

    // Update C3 Burning Ember Zones
    for (let i = s.emberZones.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const ez = s.emberZones[i];
      ez.age += dt;
      ez.tick += dt;
      if (ez.tick >= 0.45) {
        ez.tick = 0;
        for (const e of findTargets(ez.x, ez.y, ez.radius, false)) {
          if (!stateLegal(s)) return;
          dealDamage(s, e, ez.dps * 0.45, ez.moveId, 'C3・黏土餘燼', '#fbbf24');
        }
      }
      if (ez.age >= ez.duration) s.emberZones.splice(i, 1);
    }

    // 7. Update Hopping Clay Rabbits: 3 random hops, then explode in place!
    for (let i = s.rabbits.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const rb = s.rabbits[i];
      rb.phaseAge += dt;
      if (rb.phase === 'hop') {
        const p = clamp(rb.phaseAge / rb.hopDuration, 0, 1);
        rb.x = rb.startX + (rb.targetX - rb.startX) * p;
        rb.y = rb.startY + (rb.targetY - rb.startY) * p;
        rb.z = Math.sin(p * Math.PI) * 28;
        if (p >= 1) {
          rb.x = rb.targetX;
          rb.y = rb.targetY;
          rb.z = 0;
          rb.hopIndex++;
          rb.phaseAge = 0;
          if (rb.hopIndex >= rb.maxHops) {
            rb.phase = 'fuse';
          } else {
            rb.phase = 'pause';
          }
        }
      } else if (rb.phase === 'pause') {
        rb.z = 0;
        if (rb.phaseAge >= rb.pauseDuration) {
          const next = pickRabbitHopTarget(rb.x, rb.y, rb.hopDistMin, rb.hopDistMax);
          rb.startX = rb.x;
          rb.startY = rb.y;
          rb.targetX = next.tx;
          rb.targetY = next.ty;
          rb.facingLeft = Math.cos(next.dir) < 0;
          rb.phase = 'hop';
          rb.phaseAge = 0;
        }
      } else if (rb.phase === 'fuse') {
        rb.z = 0;
        if (rb.phaseAge >= rb.fuseDuration) {
          s.rabbits.splice(i, 1);
          triggerExplosion(s, {
            x: rb.x,
            y: rb.y,
            radius: rb.blastRadius,
            damage: rb.damage,
            moveId: rb.moveId,
            label: '蹦跳小兔・喝！',
            style: 'normal',
            text: '小兔・喝！',
            needLos: false,
            knock: 48,
          });
        }
      }
    }

    // Process scheduled domino chain detonations
    for (let i = s.chainQueue.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const item = s.chainQueue[i];
      item.delay -= dt;
      if (item.delay <= 0) {
        s.chainQueue.splice(i, 1);
        if (item.clearProjectiles) clearEnemyProjectilesIn(item.x, item.y, item.radius);
        if (item.spawnMud) {
          s.mudZones.push({ x: item.x, y: item.y, radius: item.spawnMud.radius, age: 0, duration: item.spawnMud.duration, markTick: 0 });
        }
        triggerExplosion(s, item);
        if (stateLegal(s) && item.scatterClay > 0) {
          for (let k = 0; k < item.scatterClay; k++) {
            const ang = (Math.PI * 2 * k) / item.scatterClay;
            spawnMine(s, item.x + Math.cos(ang) * 95, item.y + Math.sin(ang) * 95, 'c1Spider', 92, 48 * (owner.atk ?? 1), 'naruto-deidara', '藝術餘燼黏土', 10);
          }
        }
      }
    }

    for (let i = s.blasts.length - 1; i >= 0; i--) {
      s.blasts[i].age += dt;
      if (s.blasts[i].age >= s.blasts[i].duration) s.blasts.splice(i, 1);
    }
    if (s.cutIn) {
      s.cutIn.age += dt;
      if (s.cutIn.age >= s.cutIn.duration) s.cutIn = null;
    }
    if (s.screenFlash) {
      s.screenFlash.age += dt;
      if (s.screenFlash.age >= s.screenFlash.duration) s.screenFlash = null;
    }
  }

  // ===== Read-only Rendering (Ground layer + Air/VFX layer) =====
  function drawGround(ctx) {
    for (const s of states.values()) {
      if (!stateLegal(s)) continue;
      ctx.save();

      // 1. Sticky White Clay Slow Mud Zones (left by Clones)
      for (const mz of s.mudZones) {
        const fade = clamp(1 - Math.max(0, mz.age - (mz.duration - 0.8)) / 0.8, 0, 1);
        ctx.fillStyle = `rgba(235, 244, 255, ${0.22 * fade})`;
        ctx.beginPath();
        ctx.arc(mz.x, mz.y, mz.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(186, 230, 253, ${0.65 * fade})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 2. C3 Burning Clay Ember Zones
      for (const ez of s.emberZones) {
        const fade = clamp(1 - Math.max(0, ez.age - (ez.duration - 0.8)) / 0.8, 0, 1);
        ctx.fillStyle = `rgba(255, 200, 80, ${0.18 * fade})`;
        ctx.beginPath();
        ctx.arc(ez.x, ez.y, ez.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 165, 50, ${0.6 * fade})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 3. C3 Gravity Vacuum Drop Ring
      for (const c3 of s.c3Drops) {
        if (!c3.detonated) {
          const p = clamp(c3.age / c3.fallTime, 0, 1);
          ctx.fillStyle = `rgba(255, 205, 80, ${0.10 + 0.12 * p})`;
          ctx.beginPath();
          ctx.arc(c3.x, c3.y, c3.spec.coreRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(c3.x, c3.y, c3.spec.coreRadius * (1 - 0.4 * p), 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 5. Armed Ground Mines, Bird Floor Bombs & Residual Clay
      for (const m of s.mines) {
        if (m.detonated) continue;
        const pulse = 0.5 + 0.5 * Math.sin(s.clock * 8 + m.x);
        if (m.kind === 'c2Mine' || m.kind === 'birdBomb') {
          ctx.strokeStyle = m.kind === 'birdBomb'
            ? `rgba(255, 224, 102, ${0.34 + 0.25 * pulse})`
            : `rgba(251, 191, 36, ${0.32 + 0.25 * pulse})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.kind === 'birdBomb' ? 22 : 26, 0, Math.PI * 2);
          ctx.stroke();
          G.DeidaraArt?.drawClay?.(ctx, 'c2Mine', m.x, m.y, { size: m.kind === 'birdBomb' ? 26 : 32, flash: pulse * 0.22 });
        } else {
          G.DeidaraArt?.drawClay?.(ctx, m.kind === 'c1Bird' ? 'c1Bird' : 'c1Spider', m.x, m.y, { size: 24, alpha: 0.92 });
        }
      }

      // 6. Rideable C2 White Dragon Ground Shadow only (the dragon & mounted Deidara render in top Air layer!)
      for (const dr of s.dragons) {
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(dr.x, dr.y + 12, 48, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawAir(ctx) {
    for (const s of states.values()) {
      if (!stateLegal(s)) continue;
      ctx.save();

      // 1. C1 Autonomous Roaming Clay Spiders strolling on the road with cute waddle animation
      for (const sp of s.roamingSpiders) {
        const waddle = Math.sin(sp.age * (sp.chasing ? 22 : 13)) * 0.2;
        const hop = Math.abs(Math.sin(sp.age * (sp.chasing ? 16 : 9))) * 3.5;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y + 9, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        G.DeidaraArt?.drawClay?.(ctx, 'c1Spider', sp.x, sp.y - hop, {
          size: sp.chasing ? 36 : 32,
          flipX: Math.cos(sp.dir) < 0,
          rotation: waddle,
          flash: sp.chasing ? 0.2 : 0,
        });
      }

      // 1b. Wide-Orbit Bomber White Bird(s) flying around Deidara & bombs falling to the floor!
      for (const fb of s.fallingBombs) {
        const p = clamp(fb.age / fb.duration, 0, 1);
        const lift = (1 - p * p) * 34;
        ctx.fillStyle = `rgba(0,0,0,${0.12 + 0.16 * p})`;
        ctx.beginPath();
        ctx.ellipse(fb.x, fb.y + 4, 8 + 4 * p, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        G.DeidaraArt?.drawClay?.(ctx, 'c2Mine', fb.x, fb.y - lift, { size: 20 + 6 * p, flash: 0.2 });
      }
      for (const bird of s.orbitBirds) {
        const bob = Math.sin(s.clock * 7 + bird.angle) * 4;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(bird.x, bird.y + 8, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        G.DeidaraArt?.drawClay?.(ctx, 'c1Bird', bird.x, bird.y - 32 + bob, {
          size: 46,
          flipX: bird.facingLeft,
          rotation: Math.sin(s.clock * 9 + bird.angle) * 0.1,
        });
      }

      // 2. Stationary Pure-White Clay Clones (identical silhouette to Deidara, 30s lifetime, explode on touch)
      for (const cl of s.clones) {
        const fade = clamp(1 - Math.max(0, cl.age - (cl.duration - 1.5)) / 1.5, 0, 1);
        ctx.fillStyle = `rgba(0,0,0,${0.22 * fade})`;
        ctx.beginPath();
        ctx.ellipse(cl.x, cl.y + 4, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        G.DeidaraArt?.drawWhiteClay?.(ctx, cl.x, cl.y, {
          dir: cl.dir,
          height: 64 * (cl.scale || 1),
          alpha: fade,
        });
      }

      // 3. Flying Projectiles (Cute White Birds + >w< Rockets with trails)
      for (const p of s.projectiles) {
        const ang = Math.atan2(p.vy, p.vx);
        const flipX = p.vx < 0;
        const isMissile = p.kind === 'c2Missile';
        const size = isMissile ? 48 : 38;
        const tx = p.x - Math.cos(ang) * (isMissile ? 26 : 18);
        const ty = p.y - Math.sin(ang) * (isMissile ? 26 : 18);
        ctx.strokeStyle = isMissile ? 'rgba(255, 190, 50, 0.88)' : 'rgba(255, 253, 240, 0.78)';
        ctx.lineWidth = isMissile ? 6 : 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        G.DeidaraArt?.drawClay?.(ctx, p.kind, p.x, p.y, {
          size,
          flipX,
          rotation: flipX ? ang + Math.PI : ang,
        });
      }

      // 3b. Rideable Anime Giant White Clay Owl-Bird Mount flying HIGH in top air layer!
      for (const dr of s.dragons) {
        const bob = Math.sin(dr.age * 5.2) * 5;
        const flap = 1 + Math.sin(dr.age * 7.5) * 0.04;
        const tilt = Math.sin(dr.age * 5.2) * 0.04 * (dr.facingLeft ? -1 : 1);
        const flyY = dr.y - 30 + bob;
        // Soft sky-white wind aura ring around the soaring giant clay bird
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.ellipse(dr.x, flyY + 26, 66 + 6 * Math.sin(dr.age * 9), 22, 0, 0, Math.PI * 2);
        ctx.stroke();
        const drewMount = G.DeidaraArt?.drawMountBird?.(ctx, dr.x, flyY, {
          size: 164,
          flipX: dr.facingLeft,
          rotation: tilt,
          scaleY: flap,
        });
        if (!drewMount) {
          G.DeidaraArt?.drawClay?.(ctx, 'c2Dragon', dr.x, flyY, { size: 132, flipX: dr.facingLeft });
        }
        // Draw mounted Deidara standing proudly on the giant white bird's saddle back (just like the anime!)
        G.DeidaraArt?.draw?.(ctx, s.owner, {
          x: dr.x + (dr.facingLeft ? -16 : 16),
          y: flyY + 12,
          height: 54 * (s.owner.anim?.scale || 1),
          state: 'idle',
          time: dr.age,
          dir: dr.facingLeft ? 6 : 2,
          pose: null,
        });
      }

      // 4. Falling C3 No.18 Cute Giant Doll
      for (const c3 of s.c3Drops) {
        if (!c3.detonated) {
          const p = clamp(c3.age / c3.fallTime, 0, 1);
          const lift = (1 - p * p) * 280;
          const scaleSize = 80 + p * 64;
          ctx.strokeStyle = 'rgba(255, 230, 120, 0.7)';
          ctx.lineWidth = 3;
          for (const ox of [-26, 0, 26]) {
            ctx.beginPath();
            ctx.moveTo(c3.x + ox, c3.y - lift - 55);
            ctx.lineTo(c3.x + ox, c3.y - lift - 10);
            ctx.stroke();
          }
          G.DeidaraArt?.drawClay?.(ctx, 'c3Doll', c3.x, c3.y - lift, { size: scaleSize, flash: p > 0.72 ? (p - 0.72) * 3 : 0 });
        }
      }

      // 5. Cute Hopping White Clay Rabbits (3 random hops -> squash & flash -> BOOM!)
      for (const rb of s.rabbits) {
        const shadowScale = clamp(1 - rb.z / 56, 0.45, 1);
        ctx.fillStyle = `rgba(0,0,0,${0.24 * shadowScale})`;
        ctx.beginPath();
        ctx.ellipse(rb.x, rb.y + 10, 14 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        let scaleX = 1, scaleY = 1, flash = 0;
        if (rb.phase === 'hop') {
          const p = clamp(rb.phaseAge / rb.hopDuration, 0, 1);
          const airStretch = Math.sin(p * Math.PI);
          scaleX = 1 - 0.14 * airStretch;
          scaleY = 1 + 0.18 * airStretch;
        } else if (rb.phase === 'pause') {
          const p = clamp(rb.phaseAge / rb.pauseDuration, 0, 1);
          const squash = Math.sin(p * Math.PI);
          scaleX = 1 + 0.18 * squash;
          scaleY = 1 - 0.18 * squash;
        } else if (rb.phase === 'fuse') {
          const p = clamp(rb.phaseAge / rb.fuseDuration, 0, 1);
          scaleX = 1 + 0.24 * p;
          scaleY = 1 + 0.24 * p;
          flash = 0.4 + 0.6 * p;
        }
        G.DeidaraArt?.drawClay?.(ctx, 'rabbit', rb.x, rb.y - rb.z, {
          size: 40,
          flipX: rb.facingLeft,
          scaleX,
          scaleY,
          flash,
        });
      }

      // 5b. Stormy anime twilight backdrop BEFORE blasts so the pure-white Patrick Star pillar glows blindingly bright!
      if (s.screenFlash) {
        const ft = clamp(s.screenFlash.age / s.screenFlash.duration, 0, 1);
        if (ft >= 0.14) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          const darkAlpha = (1 - (ft - 0.14) / 0.86) * 0.42;
          ctx.fillStyle = `rgba(15, 23, 42, ${darkAlpha})`;
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.restore();
        }
      }

      // 6. Cute Puffy Cloud Explosions, Shockwaves & Manga "喝!" Callouts
      for (const b of s.blasts) {
        const t = clamp(b.age / b.duration, 0, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        const r = b.radius * (0.28 + 0.72 * ease);
        const alpha = 1 - t;

        if (b.style === 'c0' || b.style === 'c3') {
          // Exact Naruto anime C0 / C3 "Patrick Star" pure-white light pillar growing straight UP from a fixed ground anchor!
          const isC0 = b.style === 'c0';
          const finalR = b.radius * (isC0 ? 0.96 : 0.88);
          const groundY = b.y + 34; // Fixed floor anchor — NEVER slides downward while growing!

          // Fast ground-up growth curve (0 -> 1 over first 22% of duration), then holds tall & fades cleanly
          const rise = clamp(t / 0.22, 0, 1);
          const riseEase = 1 - Math.pow(1 - rise, 3);
          const scaleY = 0.06 + 0.94 * riseEase;
          const scaleX = 0.78 + 0.22 * riseEase;
          const spriteSize = finalR * 2.05;
          const currentTopY = groundY - spriteSize * scaleY;

          // 1. Expanding icy-white radiant glow aura centered above the fixed ground base
          const glowY = groundY - spriteSize * scaleY * 0.45;
          const halo = ctx.createRadialGradient(b.x, glowY, finalR * 0.1, b.x, glowY, finalR * 1.15);
          halo.addColorStop(0, `rgba(255,255,255,${0.88 * alpha})`);
          halo.addColorStop(0.50, `rgba(216,243,255,${0.48 * alpha})`);
          halo.addColorStop(0.84, `rgba(186,230,253,${0.20 * alpha})`);
          halo.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(b.x, glowY, finalR * 1.15, 0, Math.PI * 2);
          ctx.fill();

          // 2. Horizontal wide sky shockwave cloud rings expanding outward as the pillar shoots up
          const ringAlpha = clamp((1 - t * 0.95) * 0.72 * riseEase, 0, 1);
          ctx.strokeStyle = `rgba(240, 249, 255, ${ringAlpha})`;
          ctx.lineWidth = (isC0 ? 7 : 5) * (1 - t * 0.5);
          ctx.beginPath();
          ctx.ellipse(b.x, groundY - spriteSize * scaleY * 0.48, finalR * (0.55 + 0.85 * ease), finalR * (0.12 + 0.10 * ease), 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 255, 255, ${ringAlpha * 0.85})`;
          ctx.lineWidth = (isC0 ? 5 : 3.5) * (1 - t * 0.5);
          ctx.beginPath();
          ctx.ellipse(b.x, currentTopY + spriteSize * scaleY * 0.18, finalR * (0.38 + 0.52 * ease), finalR * (0.08 + 0.08 * ease), 0, 0, Math.PI * 2);
          ctx.stroke();

          // 3. The iconic Patrick Star pure-white light pillar anchored strictly at groundY, shooting straight skyward!
          const flashAmt = t < 0.16 ? (1 - t / 0.16) * 0.60 : 0;
          const drewSprite = G.DeidaraArt?.drawStarburst?.(ctx, b.x, groundY, {
            size: spriteSize,
            scaleX,
            scaleY,
            alpha: clamp(alpha * 1.35, 0, 1),
            flash: flashAmt,
          });

          if (!drewSprite) {
            ctx.fillStyle = `rgba(255,255,255,${0.95 * alpha})`;
            ctx.beginPath();
            ctx.arc(b.x, b.y, finalR * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const isGold = b.style === 'jackpot' || b.style === 'super';
          const grad = ctx.createRadialGradient(b.x, b.y, r * 0.08, b.x, b.y, r);
          grad.addColorStop(0, `rgba(255,253,230,${(isGold ? 0.76 : 0.60) * alpha})`);
          grad.addColorStop(0.42, `rgba(255,212,71,${(isGold ? 0.62 : 0.48) * alpha})`);
          grad.addColorStop(0.78, `rgba(255,148,114,${(isGold ? 0.36 : 0.26) * alpha})`);
          grad.addColorStop(1, 'rgba(255,180,120,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.fill();
          const puffs = isGold ? 8 : 6;
          for (let k = 0; k < puffs; k++) {
            const ang = (Math.PI * 2 * k) / puffs + t * 0.6;
            const px = b.x + Math.cos(ang) * r * 0.86;
            const py = b.y + Math.sin(ang) * r * 0.86;
            ctx.fillStyle = k % 2 === 0
              ? `rgba(255,250,220,${0.72 * alpha})`
              : `rgba(255,215,100,${0.68 * alpha})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(4, r * 0.14 * (1 - t * 0.3)), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = b.style === 'super'
            ? `rgba(255,255,255,${0.95 * alpha})`
            : isGold
              ? `rgba(255,230,110,${0.92 * alpha})`
              : `rgba(255,195,90,${0.82 * alpha})`;
          ctx.lineWidth = (isGold ? 4.5 : 2.8) * alpha;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (b.text && t < 0.78) {
          ctx.save();
          ctx.font = b.style === 'super' || b.style === 'c0' ? 'bold 26px "Pixelify Sans", system-ui, sans-serif' : 'bold 19px "Pixelify Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 4;
          ctx.strokeStyle = `rgba(18,12,16,${0.9 * (1 - t / 0.78)})`;
          ctx.fillStyle = b.style === 'c0' || b.style === 'super' ? `rgba(255,255,255,${1 - t / 0.78})` : `rgba(255,230,90,${1 - t / 0.78})`;
          const ty = b.y - 26 - t * 28;
          ctx.strokeText(b.text, b.x, ty);
          ctx.fillText(b.text, b.x, ty);
          ctx.restore();
        }
      }

      // 7. Brief pure-white initial detonation flash on top
      if (s.screenFlash) {
        const ft = clamp(s.screenFlash.age / s.screenFlash.duration, 0, 1);
        if (ft < 0.14) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = `rgba(255, 255, 255, ${(1 - ft / 0.14) * s.screenFlash.strength})`;
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  function statusFor(owner, move) {
    const s = stateFor(owner);
    if (!s || !move) return { label: '起爆黏土', fraction: 0 };
    const spec = profile(owner, move);
    if (move.digiMode === 'deidara-art') {
      return {
        label: s.c0Used ? `連爆+${spec.extraBlasts} · C0已用` : spec.c0Unlocked ? `連爆+${spec.extraBlasts} · C0就緒` : `連爆 +${spec.extraBlasts}次`,
        fraction: spec.c0Unlocked && !s.c0Used ? 1 : 0.6,
      };
    }
    if (move.digiMode === 'deidara-bird') {
      return { label: `轟炸白鳥 ${s.orbitBirds.length}隻`, fraction: 1 };
    }
    if (move.digiMode === 'deidara-c1') {
      return { label: `蜘蛛 ${s.roamingSpiders.length}/${spec.maxSpiders}`, fraction: clamp(s.roamingSpiders.length / Math.max(1, spec.maxSpiders), 0, 1) };
    }
    if (move.digiMode === 'deidara-c2' && s.dragons.length) {
      const dr = s.dragons[0];
      const left = Math.max(0, dr.duration - dr.age);
      return { label: `騎鳥 ${left.toFixed(1)}s`, fraction: left / Math.max(EPS, dr.duration) };
    }
    if (move.digiMode === 'deidara-rabbit' && s.rabbits.length) {
      return { label: `小兔 ${s.rabbits.length}隻`, fraction: 1 };
    }
    const key = move.digiMode.replace('deidara-', '');
    const rem = s.cooldowns[key] || 0;
    const total = Math.max(EPS, spec.cd || 1);
    return {
      label: rem > 0.1 ? `${Math.ceil(rem)}s` : '就緒',
      fraction: 1 - clamp(rem / total, 0, 1),
    };
  }

  // ===== Hook into Combat & Player =====
  const prevTick = C.tick;
  C.tick = function (dt, owner, ...args) {
    const res = prevTick.call(this, dt, owner, ...args);
    if (G.Game.state === 'playing' && valid(owner) && !owner.frozen && Number.isFinite(dt) && dt > 0) {
      updateState(getState(owner), dt);
    }
    return res;
  };

  const prevClear = C.clearFields;
  C.clearFields = function (owner) {
    clear(owner);
    return prevClear.call(this, owner);
  };

  const prevDrawGround = C.drawGroundFields;
  C.drawGroundFields = function (ctx) {
    drawGround(ctx);
    return prevDrawGround.call(this, ctx);
  };

  const prevDrawAir = C.drawAirFields;
  C.drawAirFields = function (ctx) {
    const res = prevDrawAir.call(this, ctx);
    drawAir(ctx);
    return res;
  };

  // Player hurt hook: Dragon flight immunity (reduced/dodged ground contact) + once-per-run C0 lethal-save
  const prevHurt = G.Player?.prototype?.hurt;
  if (typeof prevHurt === 'function') {
    G.Player.prototype.hurt = function (dmg, ...rest) {
      if ((this.mon?.dex ?? this.dex) === DEX && alive(this)) {
        const s = stateFor(this);
        if (s && s.clock < s.invulnUntil) return false;
        // Flying high on C2 White Dragon reduces contact threat by 60%
        if (s && s.dragons.length > 0 && dmg > 0 && dmg < this.hp) {
          return prevHurt.call(this, Math.max(1, Math.round(dmg * 0.4)), ...rest);
        }
        if (s && !s.c0Used && dmg >= this.hp) {
          if (triggerC0Ultimate(s)) return false;
        }
      }
      return prevHurt.call(this, dmg, ...rest);
    };
  }

  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer(DEX, (player, bonus) => {
      const items = [];
      const c1 = moveByMode(player, 'deidara-c1');
      if (c1) items.push(`漫步蜘蛛上限 ${Math.min(9, 3 + (rank(c1) - 1) + Math.floor((bonus + 1) / 2))}`);
      const bird = moveByMode(player, 'deidara-bird');
      if (bird) items.push(`外圍白鳥 ${Math.min(6, rank(bird) + Math.floor(bonus / 2))}隻`);
      const c2 = moveByMode(player, 'deidara-c2');
      if (c2) items.push(`C2路徑地雷 ${Math.min(10, 4 + Math.floor((rank(c2) + 1) / 2) + Math.floor(bonus / 2))}`);
      const c3 = moveByMode(player, 'deidara-c3');
      if (c3) items.push(`C3子母彈 ${Math.min(6, (rank(c3) >= 2 ? 2 : 0) + (rank(c3) >= 4 ? 2 : 0) + Math.floor(bonus / 2))}`);
      const rb = moveByMode(player, 'deidara-rabbit');
      if (rb) items.push(`蹦跳小兔 ${Math.min(4, 1 + Math.floor((rank(rb) - 1) / 2) + Math.floor(bonus / 3))}隻`);
      return items.join(' · ') || '起爆黏土數量與連鎖規模提升';
    });
  }

  G.NarutoDeidara = {
    version: '2.0.0',
    DEX,
    supports,
    profile,
    activeFor,
    stateFor,
    clear,
    statusFor,
    triggerExplosion,
    triggerKatsuPulse,
    triggerC0Ultimate,
    castC1,
    castClone,
    castC2,
    castC3,
    castRabbit,
    clearPath,
    stats: (owner = G.Game?.player) => {
      const s = stateFor(owner);
      return s ? { ...s.stats, mines: s.mines.length, marks: s.marks.size, c0Used: s.c0Used, ridingDragon: s.dragons.length > 0 } : null;
    },
  };
})();
