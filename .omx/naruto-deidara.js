/* Deidara (dex 30022): Explosive Clay C1-C4, C0 Ultimate Art & Katsu Chain-Detonation Dopamine Engine. */
(() => {
  'use strict';
  if (G.NarutoDeidara) return;

  const C = G.Combat;
  const DEX = 30022;
  const EPS = 1e-8;
  const MODES = new Set([
    'deidara-c1',
    'deidara-clone',
    'deidara-c2',
    'deidara-art',
    'deidara-c3',
    'deidara-c4',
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
  const learned = (a, id) => !!a?.moves?.some(m => m.id === id);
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

  function clear(owner) {
    if (owner) {
      states.delete(owner);
    } else {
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
        cooldowns: { c1: 0, katsu: 2.2, clone: 0, c2: 1.5, c3: 3.0, c4: 5.0 },
        pose: null,
        projectiles: [],   // C1 birds/spiders, C2 missiles, C3 cluster submunitions
        mines: [],         // Ground residual C1 clay & C2 landmines
        marks: new Map(),  // enemy -> { stacks, until }
        clones: [],        // Explosive clay decoys
        dragons: [],       // Active C2 dragons
        c3Drops: [],       // Falling C3 No.18 bombs
        c4Fields: [],      // C4 Karura statue & micron clouds
        chainQueue: [],    // Scheduled domino detonations
        blasts: [],        // Purely visual explosion rings / fireballs / Katsu callouts
        c0Used: false,
        c0Active: null,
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
      const count = Math.min(10, 2 + (L - 1) + Math.floor((Q + 1) / 2));
      return {
        kind: 'c1', L, Q, A,
        count,
        range: (380 + 24 * (L - 1)) * Math.min(1.4, giantScale),
        impactDmg: (5 + 1.5 * (L - 1)) * atk,
        katsuDmg: (54 + 18 * (L - 1)) * atk,
        blastRadius: (98 + 14 * (L - 1) + 5 * Math.min(8, Q)) * Math.min(1.5, giantScale),
        speed: 440 + 25 * (L - 1),
        cd: Math.max(0.45, (1.45 - 0.08 * (L - 1)) * cdMul),
        katsuCd: Math.max(2.4, (4.2 - 0.2 * (L - 1)) * cdMul),
        maxMines: Math.min(32, 14 + 2 * L + Q),
      };
    }
    if (mode === 'deidara-clone') {
      return {
        kind: 'clone', L, Q, A,
        clones: Math.min(3, 1 + (L >= 4 ? 1 : 0) + (Q >= 3 ? 1 : 0)),
        tauntRadius: 270 + 28 * (L - 1),
        blastRadius: (205 + 24 * (L - 1) + 6 * Math.min(8, Q)) * Math.min(1.5, giantScale),
        damage: (145 + 48 * (L - 1)) * atk,
        duration: 2.3 + 0.15 * (L - 1),
        dashDist: 112,
        cd: Math.max(3.6, (9.5 - 0.65 * (L - 1)) * cdMul),
      };
    }
    if (mode === 'deidara-c2') {
      return {
        kind: 'c2', L, Q, A,
        mines: Math.min(16, 5 + (L - 1) + Q),
        missiles: Math.min(12, 4 + (L - 1) + Math.floor((Q + 1) / 2)),
        mineRadius: (138 + 15 * (L - 1)) * Math.min(1.45, giantScale),
        missileRadius: (124 + 12 * (L - 1)) * Math.min(1.45, giantScale),
        mineDmg: (125 + 42 * (L - 1)) * atk,
        missileDmg: (82 + 28 * (L - 1)) * atk,
        duration: 6.0 + 0.4 * (L - 1),
        cd: Math.max(6.5, (14.5 - 0.75 * (L - 1)) * cdMul),
        maxHops: 10,
      };
    }
    if (mode === 'deidara-art') {
      return {
        kind: 'art', L, Q, A: L,
        chainStepBonus: 0.16 + 0.05 * (L - 1), // +16%..+36% per chain link
        maxChainStacks: 15,
        jackpotChance: 0.45 + 0.10 * (L - 1),  // 45%..85%
        superJackpotChance: 0.22 + 0.06 * (L - 1),
        jackpotRadius: (340 + 30 * (L - 1)) * Math.min(1.45, giantScale),
        jackpotDmg: (240 + 78 * (L - 1)) * atk,
        c0Unlocked: L >= 3,
        c0Radius: 680,
        c0Dmg: (820 + 220 * (L - 1)) * atk,
      };
    }
    if (mode === 'deidara-c3') {
      return {
        kind: 'c3', L, Q, A,
        submunitions: Math.min(12, (L >= 2 ? 2 : 0) + (L >= 4 ? 2 : 0) + Q),
        coreRadius: (345 + 30 * (L - 1)) * Math.min(1.5, giantScale),
        waveRadius: (460 + 34 * (L - 1)) * Math.min(1.5, giantScale),
        igniteRadius: 560 + 30 * (L - 1),
        coreDmg: (420 + 135 * (L - 1)) * atk,
        waveDmg: (220 + 72 * (L - 1)) * atk,
        subDmg: (115 + 34 * (L - 1)) * atk,
        fallTime: 0.85,
        cd: Math.max(12, (24 - 1.4 * (L - 1)) * cdMul),
      };
    }
    // deidara-c4
    return {
      kind: 'c4', L, Q, A,
      stacks: Math.min(8, 4 + Math.floor((L + 1) / 2) + Math.floor(Q / 3)),
      radius: (540 + 40 * (L - 1) + 12 * Math.min(8, Q)) * Math.min(1.45, giantScale),
      stackDmg: (95 + 34 * (L - 1)) * atk,
      pctHp: 0.09 + 0.018 * (L - 1),
      bossPctCap: 0.025,
      statueTime: 0.95,
      permeateTime: 1.3,
      cd: Math.max(16, (32 - 1.8 * (L - 1)) * cdMul),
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
    return { ...s.pose, moving: s.moving };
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

  function dealDamage(s, enemy, amount, moveId, label, fxColor = '#ff9d2e') {
    if (!stateLegal(s) || !targetable(enemy) || amount <= 0) return false;
    const owner = s.owner;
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
      duration: style === 'c0' ? 1.15 : style === 'jackpot' || style === 'super' ? 0.65 : style === 'c3' ? 0.72 : 0.42,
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
    } = opts;

    const owner = s.owner;
    const artMove = moveByMode(owner, 'deidara-art');
    const artSpec = artMove ? profile(owner, artMove) : null;

    chainCountRef.count++;
    s.stats.detonations++;
    if (hop > 0) s.stats.chainDetonations++;
    if (chainCountRef.count > s.stats.maxChain) s.stats.maxChain = chainCountRef.count;

    // Chain multiplier from "Art is an Explosion!" passive + domino hop scaling
    const chainStacks = Math.min(artSpec ? artSpec.maxChainStacks : 10, chainCountRef.count - 1);
    const artMul = artSpec ? (1 + chainStacks * artSpec.chainStepBonus) : (1 + chainStacks * 0.04);
    const hopMul = 1 + Math.min(10, hop) * 0.12;
    const effRadius = radius * (1 + Math.min(10, hop) * 0.06);
    const effDmg = damage * artMul * hopMul;

    addBlast(s, x, y, effRadius, style, text);

    // Apply real AOE damage — re-check stateLegal(s) before every enemy (contract: cancel on 1st hurt stops 2nd!)
    const targets = findTargets(x, y, effRadius, needLos);
    for (const e of targets) {
      if (!stateLegal(s)) return chainCountRef.count;
      let total = effDmg;
      const mark = s.marks.get(e);
      if (mark && mark.until > s.clock && mark.stacks > 0) {
        // Consume clay marks on hit for bonus burst
        const c1Move = moveByMode(owner, 'deidara-c1');
        const c1Spec = c1Move ? profile(owner, c1Move) : { katsuDmg: 34 * (owner.atk ?? 1) };
        total += mark.stacks * c1Spec.katsuDmg * 0.55 * artMul;
        s.marks.delete(e);
        chainCountRef.count++;
        if (chainCountRef.count > s.stats.maxChain) s.stats.maxChain = chainCountRef.count;
      }
      if (!dealDamage(s, e, total, moveId, label, style === 'c0' ? '#e11d48' : '#ffb902')) {
        return chainCountRef.count;
      }
    }

    if (!stateLegal(s)) return chainCountRef.count;

    // Schedule domino chain detonation for nearby un-detonated mines (capped at 10 hops, never infinite)
    if (canChain && hop < 10) {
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
      // Also ignite active clay clones in range
      for (const cl of s.clones) {
        if (cl.detonated) continue;
        if (dist(x, y, cl.x, cl.y) <= igniteRange) {
          cl.detonated = true;
          s.chainQueue.push({
            delay: 0.06,
            x: cl.x,
            y: cl.y,
            radius: cl.blastRadius,
            damage: cl.damage,
            moveId: 'naruto-deidara-clone',
            label: '起爆黏土分身',
            style: 'c2',
            chainId,
            hop: hop + 1,
            chainCountRef,
            allowJackpot,
          });
        }
      }
    }

    // Dopamine Jackpot Check ("Artistic Sublimation" / 藝術昇華) — max once per chainId
    if (allowJackpot && artSpec && !chainCountRef.jackpotRolled && chainCountRef.count >= 4) {
      chainCountRef.jackpotRolled = true;
      const roll = Math.random();
      if (roll < artSpec.jackpotChance) {
        s.stats.jackpots++;
        const isSuper = Math.random() < artSpec.superJackpotChance;
        if (isSuper) s.stats.superJackpots++;
        s.chainQueue.push({
          delay: 0.14,
          x, y,
          radius: artSpec.jackpotRadius * (isSuper ? 1.32 : 1.0),
          damage: artSpec.jackpotDmg * (isSuper ? 1.75 : 1.0),
          moveId: 'naruto-deidara-art',
          label: isSuper ? '究極藝術昇華！' : '藝術昇華！',
          style: isSuper ? 'super' : 'jackpot',
          text: isSuper ? '藝術就是爆炸！！' : '喝！！',
          chainId,
          hop: 10, // Jackpot wave does not re-trigger infinite loops
          chainCountRef,
          canChain: false,
          allowJackpot: false,
          clearProjectiles: true,
          scatterClay: isSuper ? 6 : 0,
        });
      }
    }

    return chainCountRef.count;
  }

  function spawnMine(s, x, y, kind, radius, damage, moveId, label, life = 11) {
    if (!G.World?.isFree?.(x, y, 8, true)) return false;
    const c1Move = moveByMode(s.owner, 'deidara-c1');
    const maxMines = c1Move ? profile(s.owner, c1Move).maxMines : 20;
    if (s.mines.length >= maxMines) {
      // Remove oldest non-c2 mine first
      const idx = s.mines.findIndex(m => m.kind !== 'c2Mine');
      s.mines.splice(idx >= 0 ? idx : 0, 1);
    }
    s.mines.push({
      x, y, kind, radius, damage, moveId, label,
      age: 0, life, armTime: kind === 'c2Mine' ? 0.35 : 0.2,
      detonated: false,
    });
    return true;
  }

  function castC1(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    const list = findTargets(owner.x, owner.y, spec.range, true)
      .sort((u, v) => dist(owner.x, owner.y, u.x, u.y) - dist(owner.x, owner.y, v.x, v.y));
    if (!list.length) return false;

    const primary = list[0];
    const baseAngle = Math.atan2(primary.y - owner.y, primary.x - owner.x);
    setPose(s, 'throw', 0.34, baseAngle);
    s.cooldowns.c1 = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    const origin = G.DeidaraArt?.handSocketWorld?.(owner, { pose: s.pose }) || { x: owner.x, y: owner.y - 24 };
    for (let i = 0; i < spec.count; i++) {
      const tgt = list[i % list.length];
      const d = dist(owner.x, owner.y, tgt.x, tgt.y);
      const isSpider = d < 165;
      const spread = spec.count > 1 ? ((i / (spec.count - 1)) - 0.5) * 0.42 : 0;
      const ang = Math.atan2(tgt.y - origin.y, tgt.x - origin.x) + spread;
      s.projectiles.push({
        kind: isSpider ? 'c1Spider' : 'c1Bird',
        x: origin.x,
        y: origin.y,
        vx: Math.cos(ang) * spec.speed * (isSpider ? 0.85 : 1.05),
        vy: Math.sin(ang) * spec.speed * (isSpider ? 0.85 : 1.05),
        speed: spec.speed * (isSpider ? 0.85 : 1.05),
        target: tgt,
        homing: isSpider ? 4.8 : 6.2,
        age: 0,
        life: 1.65,
        impactDmg: spec.impactDmg,
        blastRadius: spec.blastRadius,
        katsuDmg: spec.katsuDmg,
        moveId: move.id,
        label: '起爆黏土・C1',
        leavesMine: true,
      });
    }
    return true;
  }

  function triggerKatsuPulse(s) {
    const owner = s.owner;
    const c1Move = moveByMode(owner, 'deidara-c1');
    if (!c1Move) return false;
    const spec = profile(owner, c1Move);

    // Count active marks + armed mines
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

    // Detonate up to 4 marked enemies directly, which cascades into nearby mines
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

    // Also detonate 1~2 armed mines nearest to enemies if no marked enemy triggered them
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
    const list = findTargets(owner.x, owner.y, 380, false)
      .sort((u, v) => dist(owner.x, owner.y, u.x, u.y) - dist(owner.x, owner.y, v.x, v.y));
    if (!list.length) return false;

    // Never pull or teleport the player! Spawn autonomous rushing Explosive Clay Clones instead.
    const tgt = list[0];
    setPose(s, 'mould', 0.30, Math.atan2(tgt.y - owner.y, tgt.x - owner.x));
    s.cooldowns.clone = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    for (let i = 0; i < spec.clones; i++) {
      const target = list[i % list.length];
      const ang = Math.atan2(target.y - owner.y, target.x - owner.x) + (i - (spec.clones - 1) / 2) * 0.45;
      const sx = owner.x + Math.cos(ang) * 28;
      const sy = owner.y + Math.sin(ang) * 28;
      s.clones.push({
        x: G.World?.isFree?.(sx, sy, 10, true) ? sx : owner.x,
        y: G.World?.isFree?.(sx, sy, 10, true) ? sy : owner.y,
        vx: Math.cos(ang) * 210,
        vy: Math.sin(ang) * 210,
        speed: 225,
        target,
        age: 0,
        duration: spec.duration,
        tauntRadius: spec.tauntRadius,
        blastRadius: spec.blastRadius,
        damage: spec.damage,
        detonated: false,
      });
    }
    return true;
  }

  function castC2(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    const list = findTargets(owner.x, owner.y, 440, false);
    if (!list.length) return false;

    setPose(s, 'summon', 0.45, Math.atan2(list[0].y - owner.y, list[0].x - owner.x));
    s.cooldowns.c2 = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    // Immediately lay half the landmine field around the horde
    for (let i = 0; i < spec.mines; i++) {
      const tgt = list[i % list.length];
      const ang = (Math.PI * 2 * i) / Math.max(1, spec.mines) + Math.random() * 0.4;
      const r = 36 + Math.random() * 75;
      const mx = tgt.x + Math.cos(ang) * r;
      const my = tgt.y + Math.sin(ang) * r;
      spawnMine(s, mx, my, 'c2Mine', spec.mineRadius, spec.mineDmg, move.id, 'C2・黏土地雷', 14);
    }

    // Summon hovering C2 Dragon independent actor
    s.dragons.push({
      x: owner.x,
      y: owner.y - 70,
      age: 0,
      duration: spec.duration,
      missilesLeft: spec.missiles,
      fireTimer: 0.35,
      fireInterval: Math.max(0.32, (spec.duration - 0.8) / Math.max(1, spec.missiles)),
      missileDmg: spec.missileDmg,
      missileRadius: spec.missileRadius,
      moveId: move.id,
      facingLeft: list[0].x < owner.x,
    });
    return true;
  }

  function castC3(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    const list = findTargets(owner.x, owner.y, 420, false);
    if (!list.length) return false;

    // Pick densest cluster center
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

  function castC4(s, move) {
    const owner = s.owner;
    const spec = profile(owner, move);
    const list = findTargets(owner.x, owner.y, spec.radius, false);
    if (!list.length) return false;

    setPose(s, 'summon', 0.55, Math.atan2(list[0].y - owner.y, list[0].x - owner.x));
    s.cooldowns.c4 = spec.cd;
    move.t = spec.cd;
    s.stats.casts++;

    s.c4Fields.push({
      x: owner.x,
      y: owner.y,
      age: 0,
      statueTime: spec.statueTime,
      permeateTime: spec.permeateTime,
      spec,
      moveId: move.id,
      permeated: new Map(), // enemy -> stacks
      detonated: false,
      ticksDone: 0,
    });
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
    });
    return true;
  }

  function updateState(s, dt) {
    const owner = s.owner;
    s.clock += dt;
    const moved = Math.hypot(owner.x - s.prevX, owner.y - s.prevY);
    s.moving = moved > 0.35;
    s.prevX = owner.x;
    s.prevY = owner.y;

    if (s.pose) {
      s.pose.age += dt;
      s.pose.phaseAge += dt;
      s.pose.moving = s.moving;
      if (s.pose.age >= s.pose.duration) s.pose = null;
    }

    // Cooldowns tick
    for (const k of Object.keys(s.cooldowns)) {
      s.cooldowns[k] = Math.max(0, s.cooldowns[k] - dt);
    }
    for (const m of owner.moves || []) {
      if (m.digiMode === 'deidara-c1') m.t = s.cooldowns.c1;
      else if (m.digiMode === 'deidara-clone') m.t = s.cooldowns.clone;
      else if (m.digiMode === 'deidara-c2') m.t = s.cooldowns.c2;
      else if (m.digiMode === 'deidara-c3') m.t = s.cooldowns.c3;
      else if (m.digiMode === 'deidara-c4') m.t = s.cooldowns.c4;
    }

    // Expire marks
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

    const mC4 = moveByMode(owner, 'deidara-c4');
    if (mC4 && s.cooldowns.c4 <= EPS) castC4(s, mC4);

    if (mC1 && s.cooldowns.katsu <= EPS) triggerKatsuPulse(s);

    // Update projectiles (C1 birds/spiders, C2 missiles, C3 submunitions)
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
        // Wall hit detonates missiles or drops C1 clay safely before wall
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

      // Check enemy collision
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
          // C1 impact: light hit + clay mark + leave unexploded clay on ground for Katsu chain!
          addMark(s, hitEnemy, 1);
          dealDamage(s, hitEnemy, p.impactDmg, p.moveId, p.label, '#f4f6f8');
          if (stateLegal(s) && p.leavesMine) {
            spawnMine(s, hitEnemy.x, hitEnemy.y, p.kind, p.blastRadius, p.katsuDmg, p.moveId, p.label, 9);
          }
        }
      }
    }

    // Update mines (proximity detonation for C2 landmines)
    for (let i = s.mines.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const m = s.mines[i];
      if (m.detonated) { s.mines.splice(i, 1); continue; }
      m.age += dt;
      if (m.age >= m.life) { s.mines.splice(i, 1); continue; }
      if (m.kind === 'c2Mine' && m.age >= m.armTime) {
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
              style: 'c2',
              text: '喝！',
            });
            break;
          }
        }
      }
    }

    // Update Clay Clones: autonomously rush into the enemy pack, swell & detonate (never pulls player!)
    for (let i = s.clones.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const cl = s.clones[i];
      if (cl.detonated) { s.clones.splice(i, 1); continue; }
      cl.age += dt;
      // Rush toward nearest enemy pack
      if (!targetable(cl.target)) {
        const near = findTargets(cl.x, cl.y, 380, false).sort((u, v) => dist(cl.x, cl.y, u.x, u.y) - dist(cl.x, cl.y, v.x, v.y));
        cl.target = near[0] || null;
      }
      let reachedPack = false;
      if (targetable(cl.target)) {
        const d = dist(cl.x, cl.y, cl.target.x, cl.target.y);
        if (d <= 28) {
          reachedPack = true;
        } else {
          const step = Math.min(d, (cl.speed || 225) * dt);
          const nx = cl.x + (cl.target.x - cl.x) / d * step;
          const ny = cl.y + (cl.target.y - cl.y) / d * step;
          if (G.World?.isFree?.(nx, ny, 10, true)) { cl.x = nx; cl.y = ny; }
        }
      }
      // Gently pull nearby normal enemies into the swelling clone
      for (const e of G.EnemyMgr.queryCircle(cl.x, cl.y, cl.tauntRadius)) {
        if (!targetable(e) || strong(e)) continue;
        const d = dist(e.x, e.y, cl.x, cl.y);
        if (d > 20 && d <= cl.tauntRadius && clearPath(e.x, e.y, cl.x, cl.y)) {
          const step = Math.min(d - 16, 70 * dt);
          const nx = e.x + (cl.x - e.x) / d * step;
          const ny = e.y + (cl.y - e.y) / d * step;
          if (G.World?.isFree?.(nx, ny, e.r || 10, true)) { e.x = nx; e.y = ny; }
        }
      }
      if (cl.age >= cl.duration || (reachedPack && cl.age >= 0.45)) {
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
      }
    }

    // Update C2 Dragons
    for (let i = s.dragons.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const dr = s.dragons[i];
      dr.age += dt;
      // Hover above & orbit near owner
      const orbitAng = dr.age * 1.4;
      const wantX = owner.x + Math.cos(orbitAng) * 76;
      const wantY = owner.y - 68 + Math.sin(orbitAng * 1.3) * 26;
      dr.x += (wantX - dr.x) * Math.min(1, dt * 4.5);
      dr.y += (wantY - dr.y) * Math.min(1, dt * 4.5);
      dr.fireTimer -= dt;
      if (dr.missilesLeft > 0 && dr.fireTimer <= 0) {
        const list = findTargets(dr.x, dr.y, 500, false);
        if (list.length) {
          const tgt = list[Math.floor(Math.random() * Math.min(4, list.length))];
          dr.facingLeft = tgt.x < dr.x;
          const ang = Math.atan2(tgt.y - dr.y, tgt.x - dr.x);
          s.projectiles.push({
            kind: 'c2Missile',
            x: dr.x, y: dr.y,
            vx: Math.cos(ang) * 490,
            vy: Math.sin(ang) * 490,
            speed: 490,
            target: tgt,
            homing: 6.5,
            age: 0,
            life: 1.8,
            impactDmg: dr.missileDmg,
            blastRadius: dr.missileRadius,
            moveId: dr.moveId,
            label: 'C2・誘導飛彈',
            detonateOnHit: true,
          });
          dr.missilesLeft--;
          dr.fireTimer = dr.fireInterval;
        }
      }
      if (dr.age >= dr.duration) s.dragons.splice(i, 1);
    }

    // Update C3 No.18 Drops
    for (let i = s.c3Drops.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const c3 = s.c3Drops[i];
      c3.age += dt;
      if (!c3.detonated && c3.age >= c3.fallTime) {
        c3.detonated = true;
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
        });
        if (!stateLegal(s)) return;
        // Ignite all mines in wider igniteRadius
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
        // Scatter submunitions from Quantity bonus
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
          label: 'C3・熱浪衝擊',
          style: 'c3wave',
          needLos: false,
          canChain: false,
          allowJackpot: false,
        });
        s.c3Drops.splice(i, 1);
      }
    }

    // Update C4 Karura Fields
    for (let i = s.c4Fields.length - 1; i >= 0; i--) {
      if (!stateLegal(s)) return;
      const c4 = s.c4Fields[i];
      c4.age += dt;
      if (c4.age >= c4.statueTime && !c4.detonated) {
        const permAge = c4.age - c4.statueTime;
        const targetTicks = Math.min(c4.spec.stacks, Math.floor((permAge / c4.permeateTime) * c4.spec.stacks) + 1);
        while (c4.ticksDone < targetTicks) {
          c4.ticksDone++;
          for (const e of findTargets(c4.x, c4.y, c4.spec.radius, false)) {
            c4.permeated.set(e, Math.min(c4.spec.stacks, (c4.permeated.get(e) || 0) + 1));
          }
        }
        if (permAge >= c4.permeateTime) {
          c4.detonated = true;
          setPose(s, 'katsu', 0.45, 0);
          addBlast(s, c4.x, c4.y, c4.spec.radius, 'c4', 'C4・迦樓羅・喝！！');
          const artMove = moveByMode(owner, 'deidara-art');
          const artMul = artMove ? (1 + 0.25 * rank(artMove)) : 1;
          for (const [e, stacks] of c4.permeated) {
            if (!stateLegal(s)) return;
            if (!targetable(e)) continue;
            const pctPerStack = strong(e) ? c4.spec.bossPctCap : c4.spec.pctHp;
            const total = stacks * (c4.spec.stackDmg + (e.maxHp || 100) * pctPerStack) * artMul;
            if (!dealDamage(s, e, total, c4.moveId, 'C4・迦樓羅分解', '#f5d0fe')) return;
          }
          s.stats.detonations++;
          s.c4Fields.splice(i, 1);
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
        triggerExplosion(s, item);
        if (stateLegal(s) && item.scatterClay > 0) {
          for (let k = 0; k < item.scatterClay; k++) {
            const ang = (Math.PI * 2 * k) / item.scatterClay;
            spawnMine(s, item.x + Math.cos(ang) * 95, item.y + Math.sin(ang) * 95, 'c1Spider', 92, 48 * (owner.atk ?? 1), 'naruto-deidara', '藝術餘燼黏土', 10);
          }
        }
      }
    }

    // Update visual blasts (read-only cosmetics)
    for (let i = s.blasts.length - 1; i >= 0; i--) {
      s.blasts[i].age += dt;
      if (s.blasts[i].age >= s.blasts[i].duration) s.blasts.splice(i, 1);
    }
  }

  // ===== Read-only Rendering (Ground layer + Air/VFX layer) =====
  function drawGround(ctx) {
    for (const s of states.values()) {
      if (!stateLegal(s)) continue;
      ctx.save();
      // 1. C4 Karura micron cloud ground veil (strictly alpha <= 0.16 so enemy projectiles stay vivid)
      for (const c4 of s.c4Fields) {
        if (c4.age >= c4.statueTime) {
          const p = clamp((c4.age - c4.statueTime) / c4.permeateTime, 0, 1);
          const r = c4.spec.radius * (0.25 + 0.75 * Math.min(1, p * 1.4));
          ctx.fillStyle = 'rgba(245, 208, 254, 0.12)';
          ctx.beginPath();
          ctx.arc(c4.x, c4.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(253, 230, 138, 0.65)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([10, 8]);
          ctx.beginPath();
          ctx.arc(c4.x, c4.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 2. C3 target drop indicator ring
      for (const c3 of s.c3Drops) {
        if (!c3.detonated) {
          const p = clamp(c3.age / c3.fallTime, 0, 1);
          ctx.fillStyle = `rgba(255, 185, 2, ${0.08 + 0.12 * p})`;
          ctx.beginPath();
          ctx.arc(c3.x, c3.y, c3.spec.coreRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffb902';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(c3.x, c3.y, c3.spec.coreRadius * (1 - 0.35 * (1 - p)), 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 3. Armed ground mines & residual C1 clay
      for (const m of s.mines) {
        if (m.detonated) continue;
        const pulse = 0.5 + 0.5 * Math.sin(s.clock * 8 + m.x);
        if (m.kind === 'c2Mine') {
          ctx.strokeStyle = `rgba(240, 116, 4, ${0.24 + 0.2 * pulse})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(m.x, m.y, 26, 0, Math.PI * 2);
          ctx.stroke();
          G.DeidaraArt?.drawClay?.(ctx, 'c2Mine', m.x, m.y, { size: 30, flash: pulse * 0.25 });
        } else {
          G.DeidaraArt?.drawClay?.(ctx, m.kind === 'c1Bird' ? 'c1Bird' : 'c1Spider', m.x, m.y, { size: 22, alpha: 0.92 });
        }
      }
      ctx.restore();
    }
  }

  function drawAir(ctx) {
    for (const s of states.values()) {
      if (!stateLegal(s)) continue;
      ctx.save();

      // 1. Autonomous Rushing Clay Clones (swell & pulse orange-white before detonation)
      for (const cl of s.clones) {
        const swell = 1 + 0.25 * clamp(cl.age / Math.max(0.4, cl.duration), 0, 1);
        const blink = cl.age > cl.duration - 0.55 ? (Math.sin(cl.age * 36) > 0 ? 0.75 : 0.15) : 0.12;
        ctx.strokeStyle = 'rgba(255, 165, 30, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cl.x, cl.y, 26 + 8 * Math.sin(cl.age * 10), 0, Math.PI * 2);
        ctx.stroke();
        G.DeidaraArt?.drawClay?.(ctx, 'clayClone', cl.x, cl.y - 24, { size: 58 * swell, flash: blink });
      }

      // 2. Flying Projectiles (C1 birds/spiders, C2 missiles) with crisp trails so players clearly see them fly!
      for (const p of s.projectiles) {
        const ang = Math.atan2(p.vy, p.vx);
        const flipX = p.vx < 0;
        const isMissile = p.kind === 'c2Missile';
        const size = isMissile ? 48 : 38;
        const tx = p.x - Math.cos(ang) * (isMissile ? 26 : 18);
        const ty = p.y - Math.sin(ang) * (isMissile ? 26 : 18);
        ctx.strokeStyle = isMissile ? 'rgba(255, 145, 25, 0.85)' : 'rgba(255, 252, 235, 0.75)';
        ctx.lineWidth = isMissile ? 6 : 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        if (isMissile) {
          ctx.fillStyle = 'rgba(255, 225, 90, 0.85)';
          ctx.beginPath();
          ctx.arc(tx, ty, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        G.DeidaraArt?.drawClay?.(ctx, p.kind, p.x, p.y, {
          size,
          flipX,
          rotation: flipX ? ang + Math.PI : ang,
        });
      }

      // 3. Hovering C2 Dragons (with ground shadow)
      for (const dr of s.dragons) {
        const bob = Math.sin(dr.age * 5.5) * 6;
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(dr.x, dr.y + 66, 40, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        G.DeidaraArt?.drawClay?.(ctx, 'c2Dragon', dr.x, dr.y + bob, { size: 116, flipX: dr.facingLeft });
      }

      // 4. Falling C3 No.18 Giant Doll with speed lines
      for (const c3 of s.c3Drops) {
        if (!c3.detonated) {
          const p = clamp(c3.age / c3.fallTime, 0, 1);
          const lift = (1 - p * p) * 280;
          const scaleSize = 78 + p * 64;
          ctx.strokeStyle = 'rgba(255, 220, 110, 0.65)';
          ctx.lineWidth = 3;
          for (const ox of [-26, 0, 26]) {
            ctx.beginPath();
            ctx.moveTo(c3.x + ox, c3.y - lift - 55);
            ctx.lineTo(c3.x + ox, c3.y - lift - 10);
            ctx.stroke();
          }
          G.DeidaraArt?.drawClay?.(ctx, 'c3Doll', c3.x, c3.y - lift, { size: scaleSize, flash: p > 0.72 ? (p - 0.72) * 3.2 : 0 });
        }
      }

      // 5. Rising C4 Karura Giant Deidara Statue
      for (const c4 of s.c4Fields) {
        if (c4.age < c4.statueTime) {
          const p = clamp(c4.age / c4.statueTime, 0, 1);
          const size = 60 + p * 95;
          G.DeidaraArt?.drawClay?.(ctx, 'c4Karura', c4.x, c4.y - 45 - p * 25, { size, flash: p > 0.75 ? (p - 0.75) * 3 : 0 });
        }
      }

      // 6. Explosion Fireballs, Shockwaves & Manga "喝!" Callouts
      for (const b of s.blasts) {
        const t = clamp(b.age / b.duration, 0, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        const r = b.radius * (0.28 + 0.72 * ease);
        const alpha = 1 - t;

        if (b.style === 'c0') {
          // C0 Ultimate Art: Pure white -> Crimson -> Deep violet sphere (brief <0.14s white flash)
          const grad = ctx.createRadialGradient(b.x, b.y, r * 0.1, b.x, b.y, r);
          grad.addColorStop(0, t < 0.14 ? `rgba(255,255,255,${0.85 * alpha})` : `rgba(255,220,235,${0.62 * alpha})`);
          grad.addColorStop(0.55, `rgba(225,29,72,${0.48 * alpha})`);
          grad.addColorStop(1, `rgba(109,40,217,0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(255,255,255,${0.85 * alpha})`;
          ctx.lineWidth = 6 * alpha;
          ctx.stroke();
        } else if (b.style === 'c4') {
          ctx.fillStyle = `rgba(245,208,254,${0.32 * alpha})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(253,230,138,${0.88 * alpha})`;
          ctx.lineWidth = 4 * alpha;
          ctx.stroke();
        } else {
          const isGold = b.style === 'jackpot' || b.style === 'super' || b.style === 'c3';
          const grad = ctx.createRadialGradient(b.x, b.y, r * 0.08, b.x, b.y, r);
          grad.addColorStop(0, `rgba(255,253,230,${(isGold ? 0.76 : 0.60) * alpha})`);
          grad.addColorStop(0.42, `rgba(255,212,71,${(isGold ? 0.62 : 0.48) * alpha})`);
          grad.addColorStop(0.78, `rgba(255,148,114,${(isGold ? 0.36 : 0.26) * alpha})`);
          grad.addColorStop(1, 'rgba(255,180,120,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.fill();
          // Cute puffy cartoon cloud scallops & sparkling gold stars around the blast rim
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
          ctx.fillStyle = b.style === 'c0' || b.style === 'super' ? `rgba(255,255,255,${1 - t / 0.78})` : `rgba(255,220,70,${1 - t / 0.78})`;
          const ty = b.y - 26 - t * 28;
          ctx.strokeText(b.text, b.x, ty);
          ctx.fillText(b.text, b.x, ty);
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
      const jp = s.stats.jackpots;
      return {
        label: s.c0Used ? `昇華 ${jp} · C0已用` : spec.c0Unlocked ? `昇華 ${jp} · C0就緒` : `昇華 ${jp}次`,
        fraction: spec.c0Unlocked && !s.c0Used ? 1 : 0.5,
      };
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

  // Player hurt hook: C0 Ultimate Art lethal-save (strictly once per run; never forces player teleport)
  const prevHurt = G.Player?.prototype?.hurt;
  if (typeof prevHurt === 'function') {
    G.Player.prototype.hurt = function (dmg, ...rest) {
      if ((this.mon?.dex ?? this.dex) === DEX && alive(this)) {
        const s = stateFor(this);
        if (s && s.clock < s.invulnUntil) return false;
        // C0 Ultimate Art lethal save (strictly once per run when Art >= Lv.3)
        if (s && !s.c0Used && dmg >= this.hp) {
          if (triggerC0Ultimate(s)) return false;
        }
      }
      return prevHurt.call(this, dmg, ...rest);
    };
  }

  // Register Quantity card consumer so card previews reflect Deidara's real scaling
  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer(DEX, (player, bonus) => {
      const items = [];
      const c1 = moveByMode(player, 'deidara-c1');
      if (c1) items.push(`C1黏土彈 ${Math.min(10, 2 + (rank(c1) - 1) + Math.floor((bonus + 1) / 2))}`);
      const c2 = moveByMode(player, 'deidara-c2');
      if (c2) items.push(`C2地雷 ${Math.min(16, 5 + (rank(c2) - 1) + bonus)}`);
      const c3 = moveByMode(player, 'deidara-c3');
      if (c3) items.push(`C3子母彈 ${Math.min(12, (rank(c3) >= 2 ? 2 : 0) + (rank(c3) >= 4 ? 2 : 0) + bonus)}`);
      return items.join(' · ') || '起爆黏土數量與連鎖規模提升';
    });
  }

  G.NarutoDeidara = {
    version: '1.0.0',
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
    castC4,
    clearPath,
    stats: (owner = G.Game?.player) => {
      const s = stateFor(owner);
      return s ? { ...s.stats, mines: s.mines.length, marks: s.marks.size, c0Used: s.c0Used } : null;
    },
  };
})();
