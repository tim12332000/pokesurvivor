/* ============ utility_bt_bot.js — Utility Behavior Tree + Context Steering Bot ============
 * Non-invasive browser-side decision engine injected by tools/play_bot.py.
 * Reads live game state from window.G, runs a Utility Behavior Tree with hysteresis,
 * computes a smooth 16-ray Context Steering move vector, scores upgrade cards, and
 * draws a lightweight live debug HUD overlay so the user can watch BT decisions live.
 */
(() => {
  if (window.PSBot) return;
  // Local-dev-only guard: never run on public/production origins
  const host = (window.location && window.location.hostname || '').toLowerCase();
  if (host && host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]') {
    console.warn('[PSBot] Disabled on non-local host:', host);
    return;
  }

  const TWO_PI = Math.PI * 2;
  const RAY_COUNT = 16;
  const RAYS = Array.from({ length: RAY_COUNT }, (_, i) => {
    const a = (i / RAY_COUNT) * TWO_PI;
    return { a, x: Math.cos(a), y: Math.sin(a) };
  });

  // ---------------- Behavior Tree Primitives ----------------

  class Selector {
    constructor(name, children) {
      this.name = name;
      this.children = children;
    }
    tick(bb) {
      for (const child of this.children) {
        const res = child.tick(bb);
        if (res && res.status === 'SUCCESS') return res;
      }
      return { status: 'FAILURE', node: this.name };
    }
  }

  class Sequence {
    constructor(name, children) {
      this.name = name;
      this.children = children;
    }
    tick(bb) {
      let last = { status: 'SUCCESS', node: this.name };
      for (const child of this.children) {
        last = child.tick(bb);
        if (!last || last.status !== 'SUCCESS') return { status: 'FAILURE', node: this.name };
      }
      return last;
    }
  }

  class Condition {
    constructor(name, fn) {
      this.name = name;
      this.fn = fn;
    }
    tick(bb) {
      return { status: this.fn(bb) ? 'SUCCESS' : 'FAILURE', node: this.name };
    }
  }

  class Action {
    constructor(name, fn) {
      this.name = name;
      this.fn = fn;
    }
    tick(bb) {
      const ok = this.fn(bb);
      return { status: ok === false ? 'FAILURE' : 'SUCCESS', node: this.name };
    }
  }

  /**
   * UtilitySelector (Bounded Rationality):
   * - When temperature <= 0 (pro persona): pure argmax optimal choice.
   * - When temperature > 0 (human personas): Softmax probabilistic sampling over
   *   candidate branches so the bot naturally exhibits impulse, curiosity, and
   *   human-like sub-optimality rather than robotic optimal play.
   */
  class UtilitySelector {
    constructor(name, branches, hysteresis = 11) {
      this.name = name;
      this.branches = branches; // [{ name, score(bb), node }]
      this.hysteresis = hysteresis;
      this.activeName = null;
    }
    tick(bb) {
      const scored = [];
      for (const b of this.branches) {
        const raw = Math.max(0, b.score(bb));
        const bonus = b.name === this.activeName && raw > 0 ? this.hysteresis : 0;
        const total = raw + bonus;
        scored.push({ branch: b, name: b.name, raw: Math.round(raw), bonus, total: Math.round(total) });
      }
      bb.utilityScores = scored.map(s => ({ name: s.name, raw: s.raw, bonus: s.bonus, total: s.total }));
      const valid = scored.filter(s => s.total > 0);
      if (!valid.length) {
        this.activeName = null;
        return { status: 'FAILURE', node: this.name };
      }

      const temp = (bb.persona && bb.persona.branchTemp) || 0;
      const topItem = valid.reduce((a, b) => (b.total > a.total ? b : a));
      const forcePriority = (topItem.name === 'EnterRift' || topItem.name === 'HuntBoss') && topItem.total >= 110;
      let chosen = null;
      if (temp <= 0.01 || forcePriority) {
        chosen = topItem;
      } else {
        const maxS = Math.max(...valid.map(v => v.total));
        const weights = valid.map(v => Math.exp((v.total - maxS) / temp));
        const sumW = weights.reduce((a, b) => a + b, 0);
        let r = Math.random() * sumW;
        chosen = valid[valid.length - 1];
        for (let i = 0; i < valid.length; i++) {
          r -= weights[i];
          if (r <= 0) { chosen = valid[i]; break; }
        }
      }

      this.activeName = chosen.name;
      const topScore = Math.max(...valid.map(v => v.total));
      bb.pickedSuboptimal = chosen.total < topScore;
      const res = chosen.branch.node.tick(bb);
      if (res && res.status === 'SUCCESS') {
        bb.activeBranch = chosen.name;
        return { status: 'SUCCESS', node: chosen.name };
      }
      return { status: 'FAILURE', node: this.name };
    }
  }

  // ---------------- Human-like Player Personas (Bounded Rationality + Dopamine) ----------------
  // Calibrated from real human telemetry (434s Shikamaru recording):
  //   - Dual-speed reaction: ~0.48s game-time casual cruise vs ~0.25s crisis/hazard reflex
  //   - Causal idle pauses (~18-20% when safe) instead of 100% hyperactive motion
  //   - Camera-bounded perception (G.Camera.sees) instead of 360-deg off-screen omniscience
  //   - Softmax probabilistic choice (branchTemp / cardTemp) instead of pure argmax optimal play
  const PERSONAS = {
    human: {
      label: '擬真玩家',
      cruiseInterval: 0.46,     // ~0.46s game-time calm direction holds (measured human median: 0.48s)
      crisisInterval: 0.25,     // ~0.25s game-time hazard/danger reflex (measured human median: 0.255s)
      cameraOnly: true,         // only reacts to threats visible inside actual screen viewport
      idleChanceWhenSafe: 0.24, // natural pause when no immediate threat (targets ~15-22% total idle)
      evadeMul: 0.72,           // willing to fight closer (~90-140px) like real players
      impulseMul: 1.35,         // hyperbolic discounting: tempted by chests/magnets/big XP
      xpWeight: 1.15,
      specialWeight: 1.3,
      healWeight: 0.95,
      curiosityBonus: 22,       // prefers trying unlearned skills / new combos
      projLookahead: 0.34,
      projReactChance: 0.72,
      steerNoiseRad: 0.17,
      branchTemp: 14,           // Softmax temperature for non-optimal human branch choice
      cardTemp: 16,             // Softmax temperature for upgrade card curiosity/imperfection
      cardJitter: 10,
      lethalPad: 18
    },
    greedy: {
      label: '衝動搶球',
      cruiseInterval: 0.42,
      crisisInterval: 0.26,
      cameraOnly: true,
      idleChanceWhenSafe: 0.12,
      evadeMul: 0.52,
      impulseMul: 1.75,
      xpWeight: 1.5,
      specialWeight: 1.6,
      healWeight: 0.65,
      curiosityBonus: 26,
      projLookahead: 0.26,
      projReactChance: 0.55,
      steerNoiseRad: 0.2,
      branchTemp: 18,
      cardTemp: 20,
      cardJitter: 14,
      lethalPad: 10
    },
    novice: {
      label: '新手休閒',
      cruiseInterval: 0.62,
      crisisInterval: 0.38,
      cameraOnly: true,
      idleChanceWhenSafe: 0.34,
      evadeMul: 0.48,
      impulseMul: 1.2,
      xpWeight: 0.95,
      specialWeight: 0.9,
      healWeight: 0.8,
      curiosityBonus: 30,
      projLookahead: 0.2,
      projReactChance: 0.38,
      steerNoiseRad: 0.28,
      branchTemp: 24,
      cardTemp: 28,
      cardJitter: 20,
      lethalPad: 6
    },
    cautious: {
      label: '保守老手',
      cruiseInterval: 0.32,
      crisisInterval: 0.16,
      cameraOnly: true,
      idleChanceWhenSafe: 0.10,
      evadeMul: 1.15,
      impulseMul: 0.9,
      xpWeight: 0.9,
      specialWeight: 0.95,
      healWeight: 1.25,
      curiosityBonus: 12,
      projLookahead: 0.5,
      projReactChance: 0.88,
      steerNoiseRad: 0.08,
      branchTemp: 7,
      cardTemp: 8,
      cardJitter: 6,
      lethalPad: 28
    },
    pro: {
      label: '極限AI',
      cruiseInterval: 0.05,
      crisisInterval: 0.05,
      cameraOnly: false,        // 360-deg full perception upper-bound reference
      idleChanceWhenSafe: 0.0,
      evadeMul: 1.0,
      impulseMul: 1.0,
      xpWeight: 1.0,
      specialWeight: 1.0,
      healWeight: 1.0,
      curiosityBonus: 0,
      projLookahead: 0.65,
      projReactChance: 1.0,
      steerNoiseRad: 0.0,
      branchTemp: 0,            // pure argmax optimal choice
      cardTemp: 0,
      cardJitter: 0,
      lethalPad: 34
    }
  };

  function getPersona() {
    return PERSONAS[state.persona] || PERSONAS.human;
  }

  function setPersona(name) {
    const key = String(name || 'human').toLowerCase().trim();
    state.persona = PERSONAS[key] ? key : 'human';
    return state.persona;
  }

  // ---------------- Hero Profiles ----------------

  const HERO_PROFILES = {
    // Shikamaru (30017): calibrated to real-human spacing (median 119px, P25 82px)
    30017: {
      name: '鹿丸',
      idealMin: 82,
      idealMax: 158,
      preferredSkills: [
        'naruto-shikamaru',
        'naruto-shikamaru-sewing',
        'naruto-shikamaru-trap',
        'naruto-shikamaru-tactics',
        'naruto-shikamaru-strangle',
        'naruto-shikamaru-decoy',
        'naruto-shikamaru-mass'
      ],
      cardWeights: {
        newCore: 130,
        upCore: 96,
        'stat:quantity': 102,
        'stat:cd': 84,
        'stat:atk': 78,
        'stat:maxHealthPercent': 62,
        'stat:heal': 52,
        'stat:spd': 58,
        'stat:magnet': 50
      }
    },
    default: {
      name: '通用',
      idealMin: 110,
      idealMax: 205,
      preferredSkills: [],
      cardWeights: {
        newCore: 120,
        upCore: 92,
        'stat:quantity': 98,
        'stat:ninjaBladeDouble': 96,
        'stat:shadowMulticast': 94,
        'stat:lightningResonance': 90,
        'stat:anbuExecute': 86,
        'stat:substitutionJutsu': 82,
        'stat:cd': 82,
        'stat:atk': 78,
        'stat:maxHealthPercent': 60,
        'stat:heal': 50,
        'stat:spd': 56,
        'stat:magnet': 48
      }
    }
  };

  function getProfile(p) {
    return (p && HERO_PROFILES[p.dex]) || HERO_PROFILES.default;
  }

  // ---------------- Perception (Blackboard Builder) ----------------

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function pathDanger(bb, tx, ty) {
    // Estimate enemy/hazard density along segment player -> (tx, ty)
    const p = bb.p;
    const dx = tx - p.x, dy = ty - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    let danger = 0;
    for (const e of bb.enemies) {
      if (e.held && !e.boss) continue;
      const ex = e.x - p.x, ey = e.y - p.y;
      const proj = clamp((ex * dx + ey * dy) / (dist * dist), 0, 1);
      const cx = p.x + dx * proj, cy = p.y + dy * proj;
      const d = Math.hypot(e.x - cx, e.y - cy);
      if (d < 78) danger += (1 - d / 78) * (e.boss ? 34 : 13);
    }
    for (const h of bb.hazards) {
      if (G.Hazards.inside(h, tx, ty, p.r + 18)) danger += 45;
    }
    return danger;
  }

  const projNoticed = new WeakMap();

  function buildBlackboard() {
    const p = G.Game.player;
    const state_s = G.Game.state;
    const time = G.Game.st ? G.Game.st.time : 0;
    const persona = getPersona();
    const bb = {
      p,
      state: state_s,
      time,
      persona,
      profile: getProfile(p),
      hpRatio: p && p.maxHp ? p.hp / p.maxHp : 1,
      xpRatio: p && p.xpNext ? p.xp / p.xpNext : 0,
      enemies: [],
      nearestThreat: null,
      nearestThreatDist: Infinity,
      closeDangerCount: 0,
      projectiles: [],
      incomingShot: null,
      hazards: [],
      insideHazard: false,
      traps: [],
      heals: [],
      specials: [],
      xpClusters: [],
      bestXp: null,
      bestHeal: null,
      bestSpecial: null,
      rift: null,
      bossTarget: null,
      lethalDanger: false,
      lethalReason: '',
      activeBranch: 'Idle',
      utilityScores: [],
      intent: null, // { kind, tx, ty, weight, evadeWeight, label }
      steering: { vx: 0, vy: 0, keys: [] }
    };

    if (!p || p.dead || state_s !== 'playing') return bb;

    // 1. Enemies (camera-bounded for human personas — no off-screen omniscience!)
    const rawEnemies = G.EnemyMgr ? G.EnemyMgr.queryCircle(p.x, p.y, 480) : [];
    const canSee = (x, y) => !persona.cameraOnly || !G.Camera || !G.Camera.sees || G.Camera.sees(x, y, 24);
    let heldCount = 0;
    let centroidX = 0, centroidY = 0;
    for (const e of rawEnemies) {
      if (!e || e.dead) continue;
      if (!canSee(e.x, e.y)) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      const held = !!(G.NarutoShikamaru && G.NarutoShikamaru.held && G.NarutoShikamaru.held(e));
      if (held) heldCount++;
      centroidX += e.x; centroidY += e.y;
      const contactRisk = (e.r || 14) + (p.r || 12);
      const item = { e, x: e.x, y: e.y, r: e.r || 14, d, dx, dy, boss: !!e.boss, held, contactRisk };
      bb.enemies.push(item);
      if (!held || e.boss) {
        if (d < bb.nearestThreatDist) {
          bb.nearestThreatDist = d;
          bb.nearestThreat = item;
        }
        if (d < contactRisk + 64) bb.closeDangerCount++;
      }
    }
    bb.heldCount = heldCount;
    bb.packCenter = bb.enemies.length > 0
      ? { x: centroidX / bb.enemies.length, y: centroidY / bb.enemies.length }
      : null;
    const shikaStats = (p.dex === 30017 && G.NarutoShikamaru && G.NarutoShikamaru.stats) ? G.NarutoShikamaru.stats(p) : null;
    bb.shikaPhase = shikaStats ? shikaStats.phase : null;

    // 1b. Purple Rift (HUD always announces & points to active rift)
    if (G.Rift && G.Rift.rift && !G.Rift.inArena) {
      const rf = G.Rift.rift;
      const rx = rf.x, ry = rf.y - 10;
      bb.rift = { x: rx, y: ry, d: Math.hypot(rx - p.x, ry - p.y), ttl: rf.ttl || 0 };
    }

    // 1c. Active Boss / Legendary / Elite target (HUD always shows boss bar & direction)
    const bossCandidates = G.EnemyMgr
      ? (typeof G.EnemyMgr.all === 'function' ? G.EnemyMgr.all() : G.EnemyMgr.queryCircle(p.x, p.y, 1800))
      : [];
    let bestBoss = null;
    let bestBossRank = -1;
    let bestBossDist = Infinity;
    for (const e of bossCandidates) {
      if (!e || e.dead || e.friendly) continue;
      const isLegend = !!(e.legend || e.judge);
      const isBoss = !!(e.boss || isLegend);
      const isElite = !!e.elite;
      if (!isBoss && !isElite) continue;
      const tier = isLegend ? 3 : isBoss ? 2 : 1;
      const dx = e.x - p.x, dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (tier > bestBossRank || (tier === bestBossRank && d < bestBossDist)) {
        bestBossRank = tier;
        bestBossDist = d;
        bestBoss = { e, x: e.x, y: e.y, r: e.r || 22, d, dx, dy, isLegend, isBoss, isElite };
      }
    }
    bb.bossTarget = bestBoss;

    // 2. Hostile projectiles (camera-bounded + human awareness chance + shorter lookahead)
    const allProj = G.Projectiles ? G.Projectiles.all() : [];
    let soonestT = Infinity;
    for (const pr of allProj) {
      if (!pr || pr.friendly) continue;
      if (!canSee(pr.x, pr.y)) continue;
      if (!projNoticed.has(pr)) {
        projNoticed.set(pr, Math.random() < persona.projReactChance);
      }
      if (!projNoticed.get(pr)) continue;
      const rx = pr.x - p.x, ry = pr.y - p.y;
      const dist = Math.hypot(rx, ry);
      if (dist > 340) continue;
      const vx = pr.vx || 0, vy = pr.vy || 0;
      const spd2 = vx * vx + vy * vy;
      let tClosest = 0;
      if (spd2 > 1) tClosest = clamp(-(rx * vx + ry * vy) / spd2, 0, persona.projLookahead);
      const fx = rx + vx * tClosest, fy = ry + vy * tClosest;
      const missDist = Math.hypot(fx, fy);
      const hitRadius = (pr.r || 6) + (p.r || 12) + 20;
      const info = { pr, x: pr.x, y: pr.y, vx, vy, dist, tClosest, missDist, willHit: missDist < hitRadius && tClosest <= persona.projLookahead };
      bb.projectiles.push(info);
      if (info.willHit && tClosest < soonestT) {
        soonestT = tClosest;
        bb.incomingShot = info;
      }
    }

    // 3. Ground hazards (zones & beams)
    const allHaz = (G.Hazards && G.Hazards.all) || [];
    for (const h of allHaz) {
      if (!h || h.hit) continue;
      bb.hazards.push(h);
      if (G.Hazards.inside(h, p.x, p.y, (p.r || 12) + 12)) {
        bb.insideHazard = true;
      }
    }

    // 4. Specials (springs, altars, bigchests, traps)
    const specials = G.World && G.World.specialsNear ? G.World.specialsNear(p.x, p.y, 680) : [];
    for (const sp of specials) {
      if (!sp) continue;
      const sy = (sp.type === 'spring' || sp.type === 'trap') ? sp.y - 8 : sp.y;
      const d = Math.hypot(sp.x - p.x, sy - p.y);
      if (sp.type === 'trap') {
        if (!sp.used) bb.traps.push({ x: sp.x, y: sy, d, r: 44 });
      } else if (sp.type === 'spring') {
        if ((sp.charge ?? 1) > 0.15) {
          bb.heals.push({ kind: 'spring', x: sp.x, y: sy, d, value: 85 * (sp.charge ?? 1) });
        }
      } else if (sp.type === 'bigchest' && !sp.used) {
        bb.specials.push({ kind: 'bigchest', x: sp.x, y: sy, d, value: 92 });
      } else if (sp.type === 'altar' && !sp.used) {
        bb.specials.push({ kind: 'altar', x: sp.x, y: sy, d, value: 78 });
      }
    }

    // 5. Pickups (heal, magnet, bomb, item, xpBig, xp)
    const pickups = G.Pickups ? G.Pickups.all() : [];
    const xpPoints = [];
    for (const pk of pickups) {
      if (!pk) continue;
      const d = Math.hypot(pk.x - p.x, pk.y - p.y);
      if (d > 560) continue;
      if (pk.kind === 'heal') {
        bb.heals.push({ kind: 'heal', x: pk.x, y: pk.y, d, value: 76 });
      } else if (pk.kind === 'magnet') {
        bb.specials.push({ kind: 'magnet', x: pk.x, y: pk.y, d, value: 86 });
      } else if (pk.kind === 'bomb') {
        bb.specials.push({ kind: 'bomb', x: pk.x, y: pk.y, d, value: 74 });
      } else if (pk.kind === 'item' || pk.kind === 'ticket10' || pk.kind === 'ticket') {
        bb.specials.push({ kind: pk.kind, x: pk.x, y: pk.y, d, value: 88 });
      } else if (pk.kind === 'xp' || pk.kind === 'xpBig') {
        xpPoints.push({ x: pk.x, y: pk.y, d, w: pk.kind === 'xpBig' ? 3.2 : 1.0 });
      }
    }

    // Pick best heal target
    let bestHealScore = -Infinity;
    for (const h of bb.heals) {
      const s = h.value - h.d * 0.13 - pathDanger(bb, h.x, h.y) * 0.9;
      if (s > bestHealScore) { bestHealScore = s; bb.bestHeal = { ...h, net: s }; }
    }

    // Pick best special target
    let bestSpecScore = -Infinity;
    for (const sp of bb.specials) {
      const s = sp.value - sp.d * 0.12 - pathDanger(bb, sp.x, sp.y) * 1.1;
      if (s > bestSpecScore) { bestSpecScore = s; bb.bestSpecial = { ...sp, net: s }; }
    }

    // Cluster nearby XP orbs into coarse 96px cells to find juicy pockets
    const cells = new Map();
    for (const pt of xpPoints) {
      const gx = Math.floor(pt.x / 96), gy = Math.floor(pt.y / 96);
      const key = gx + ',' + gy;
      let c = cells.get(key);
      if (!c) { c = { wx: 0, wy: 0, w: 0, count: 0 }; cells.set(key, c); }
      c.wx += pt.x * pt.w;
      c.wy += pt.y * pt.w;
      c.w += pt.w;
      c.count++;
    }
    let bestXpScore = -Infinity;
    for (const c of cells.values()) {
      const cx = c.wx / c.w, cy = c.wy / c.w;
      const d = Math.hypot(cx - p.x, cy - p.y);
      const danger = pathDanger(bb, cx, cy);
      const s = Math.min(48, c.w * 7.5) - d * 0.085 - danger * 1.15;
      const entry = { x: cx, y: cy, d, w: c.w, count: c.count, danger, net: s };
      bb.xpClusters.push(entry);
      if (s > bestXpScore) { bestXpScore = s; bb.bestXp = entry; }
    }

    // Lethal danger check (hard priority, scaled by persona reaction margin)
    const trapTooClose = bb.traps.some(t => t.d < 36 + persona.lethalPad * 0.6);
    if (bb.insideHazard) {
      bb.lethalDanger = true; bb.lethalReason = 'Hazard';
    } else if (bb.incomingShot) {
      bb.lethalDanger = true; bb.lethalReason = 'Projectile';
    } else if (trapTooClose) {
      bb.lethalDanger = true; bb.lethalReason = 'Trap';
    } else if (bb.nearestThreat && bb.nearestThreatDist < bb.nearestThreat.contactRisk + (bb.nearestThreat.boss ? persona.lethalPad + 24 : persona.lethalPad)) {
      bb.lethalDanger = true; bb.lethalReason = bb.nearestThreat.boss ? 'BossClose' : 'Surrounded';
    } else if (bb.closeDangerCount >= (persona.evadeMul < 0.7 ? 6 : 4)) {
      bb.lethalDanger = true; bb.lethalReason = 'Swarm';
    }

    return bb;
  }

  // ---------------- Context Steering (16-Ray Safe Movement) ----------------

  function computeSteering(bb) {
    const p = bb.p;
    if (!p || !bb.intent) return { vx: 0, vy: 0, keys: [] };
    if (bb.intent.kind === 'idle') return { vx: 0, vy: 0, keys: [] };

    const intent = bb.intent;
    const toX = intent.tx - p.x, toY = intent.ty - p.y;
    const toDist = Math.hypot(toX, toY);
    const dirX = toDist > 1 ? toX / toDist : 0;
    const dirY = toDist > 1 ? toY / toDist : 0;

    const interest = new Float32Array(RAY_COUNT);
    const danger = new Float32Array(RAY_COUNT);

    // 1. Interest toward goal (or away from threat centroid in EmergencyEvade)
    for (let i = 0; i < RAY_COUNT; i++) {
      const r = RAYS[i];
      if (intent.kind === 'evade') {
        interest[i] = 0.35; // baseline open-space preference
      } else if (toDist > 6) {
        const dot = r.x * dirX + r.y * dirY;
        interest[i] = Math.max(0, dot) * intent.weight;
      }
    }

    // 2. Wall / liquid / solid prop avoidance (multi-distance probe)
    const pr = (p.r || 12) + 4;
    for (let i = 0; i < RAY_COUNT; i++) {
      const r = RAYS[i];
      const freeNear = G.World.isFree(p.x + r.x * 36, p.y + r.y * 36, pr);
      const freeMid = freeNear && G.World.isFree(p.x + r.x * 74, p.y + r.y * 74, pr);
      const freeFar = freeMid && G.World.isFree(p.x + r.x * 116, p.y + r.y * 116, pr);
      if (!freeNear) danger[i] += 3.8;
      else if (!freeMid) danger[i] += 1.65;
      else if (!freeFar) danger[i] += 0.45;
    }

    // 3. Enemy threat repulsion (scaled by persona evade multiplier)
    const persona = bb.persona || getPersona();
    const evadeMul = (intent.evadeWeight || 1.0) * persona.evadeMul;
    for (const e of bb.enemies) {
      if (e.d > 240 || e.d < 0.001) continue;
      if (e.held && !e.boss) continue;
      const ex = e.dx / e.d, ey = e.dy / e.d;
      const safeDist = e.contactRisk + (e.boss ? 115 : 82);
      const proximity = clamp(1 - e.d / (safeDist + 90), 0, 1);
      const weight = (e.boss ? 2.4 : 1.15) * proximity * proximity * evadeMul;
      for (let i = 0; i < RAY_COUNT; i++) {
        const dot = RAYS[i].x * ex + RAYS[i].y * ey;
        if (dot > -0.1) danger[i] += (dot + 0.1) * weight;
      }
    }

    // 4. Projectile perpendicular dodge
    for (const shot of bb.projectiles) {
      if (!shot.willHit && shot.dist > 150) continue;
      const spd = Math.hypot(shot.vx, shot.vy) || 1;
      const sx = shot.vx / spd, sy = shot.vy / spd;
      // Perpendicular normals
      const nx = -sy, ny = sx;
      // Pick the normal pointing away from the shot's line
      const side = ((p.x - shot.x) * nx + (p.y - shot.y) * ny) >= 0 ? 1 : -1;
      const dodgeX = nx * side, dodgeY = ny * side;
      const urgency = shot.willHit ? 2.6 : 0.9;
      for (let i = 0; i < RAY_COUNT; i++) {
        const dotDodge = RAYS[i].x * dodgeX + RAYS[i].y * dodgeY;
        const dotToward = RAYS[i].x * ((shot.x - p.x) / (shot.dist || 1)) + RAYS[i].y * ((shot.y - p.y) / (shot.dist || 1));
        if (dotDodge > 0) interest[i] += dotDodge * urgency;
        if (dotToward > 0.2) danger[i] += dotToward * urgency * 1.1;
      }
    }

    // 5. Ground hazards (move strictly outside)
    for (const h of bb.hazards) {
      for (let i = 0; i < RAY_COUNT; i++) {
        const nx = p.x + RAYS[i].x * 48, ny = p.y + RAYS[i].y * 48;
        if (G.Hazards.inside(h, nx, ny, pr + 6)) danger[i] += 3.2;
      }
    }

    // 6. Traps avoidance
    for (const t of bb.traps) {
      if (t.d > 140) continue;
      const tx = (t.x - p.x) / (t.d || 1), ty = (t.y - p.y) / (t.d || 1);
      const w = clamp(1 - t.d / 140, 0, 1) * 2.2;
      for (let i = 0; i < RAY_COUNT; i++) {
        const dot = RAYS[i].x * tx + RAYS[i].y * ty;
        if (dot > 0) danger[i] += dot * w;
      }
    }

    // 7. Combine best rays + small momentum bonus for smooth motion
    const prev = state.smoothVec;
    let bestScore = -Infinity;
    let bestIdx = 0;
    const net = new Float32Array(RAY_COUNT);
    for (let i = 0; i < RAY_COUNT; i++) {
      const momentum = (RAYS[i].x * prev.x + RAYS[i].y * prev.y) * 0.16;
      net[i] = interest[i] - danger[i] + momentum;
      if (net[i] > bestScore) { bestScore = net[i]; bestIdx = i; }
    }

    // Blend top ray with its immediate neighbors if safe
    let sx = 0, sy = 0, sw = 0;
    for (const offset of [-1, 0, 1]) {
      const idx = (bestIdx + offset + RAY_COUNT) % RAY_COUNT;
      const w = Math.max(0.05, net[idx] - bestScore + 0.55);
      if (danger[idx] < danger[bestIdx] + 0.9) {
        sx += RAYS[idx].x * w;
        sy += RAYS[idx].y * w;
        sw += w;
      }
    }
    const len = Math.hypot(sx, sy) || 1;
    let rawVx = sx / len, rawVy = sy / len;

    // Human-like directional noise (imprecision in WASD / stick input)
    if (persona.steerNoiseRad > 0) {
      const ang = (Math.random() * 2 - 1) * persona.steerNoiseRad;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = rawVx * ca - rawVy * sa;
      const ny = rawVx * sa + rawVy * ca;
      rawVx = nx; rawVy = ny;
    }

    // Exponential smoothing
    state.smoothVec.x = state.smoothVec.x * 0.45 + rawVx * 0.55;
    state.smoothVec.y = state.smoothVec.y * 0.45 + rawVy * 0.55;
    const slen = Math.hypot(state.smoothVec.x, state.smoothVec.y) || 1;
    const vx = state.smoothVec.x / slen;
    const vy = state.smoothVec.y / slen;

    // Convert smooth vector into 8-way WASD keys with deadzone
    const keys = [];
    if (vx < -0.34) keys.push('KeyA');
    else if (vx > 0.34) keys.push('KeyD');
    if (vy < -0.34) keys.push('KeyW');
    else if (vy > 0.34) keys.push('KeyS');

    return { vx, vy, keys, bestScore, net };
  }

  // ---------------- Utility Behavior Tree Construction ----------------

  const utilityCombat = new UtilitySelector('CombatUtility', [
    {
      name: 'EnterRift',
      score(bb) {
        if (!bb.rift) return 0;
        if (bb.hpRatio < 0.28 && bb.bestHeal && bb.bestHeal.d < 160) return 35;
        return 135;
      },
      node: new Action('Action:EnterRift', bb => {
        const rf = bb.rift;
        if (!rf) return false;
        const nearEntry = rf.d < 150;
        bb.intent = {
          kind: 'rift',
          tx: rf.x,
          ty: rf.y,
          weight: nearEntry ? 2.1 : 1.75,
          evadeWeight: nearEntry ? 0.55 : 0.95,
          label: `衝進紫色裂縫 (${Math.round(rf.d)}px)`
        };
        return true;
      })
    },
    {
      name: 'HuntBoss',
      score(bb) {
        if (!bb.bossTarget) return 0;
        if (bb.hpRatio < 0.30 && bb.bestHeal && bb.bestHeal.d < 180) return 35;
        return bb.bossTarget.isBoss ? 126 : 114;
      },
      node: new Action('Action:HuntBoss', bb => {
        const b = bb.bossTarget;
        if (!b) return false;
        const p = bb.p;
        const prof = bb.profile;
        const engageMax = Math.max(195, prof.idealMax + 25);
        const engageMin = Math.max(105, prof.idealMin + 15);
        if (b.d > engageMax) {
          // Actively rush toward the boss so skills reach it ASAP
          bb.intent = {
            kind: 'boss_chase',
            tx: b.x,
            ty: b.y,
            weight: 1.7,
            evadeWeight: 1.0,
            label: b.isLegend ? '優先追打傳說王' : (b.isBoss ? '優先追打頭目' : '優先追打菁英王')
          };
          return true;
        }
        // Within combat band: circle-kite tightly around the boss to land full skill rotations safely
        const dx = p.x - b.x, dy = p.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d;
        const orbitSign = Math.floor(bb.time / 8) % 2 === 0 ? 1 : -1;
        const tx = -uy * orbitSign, ty = ux * orbitSign;
        let radial = 0;
        if (d < engageMin) radial = 0.95;
        else if (d > engageMax - 25) radial = -0.75;
        const goalX = p.x + (ux * radial + tx * 1.0) * 140;
        const goalY = p.y + (uy * radial + ty * 1.0) * 140;
        bb.intent = {
          kind: 'boss_kite',
          tx: goalX,
          ty: goalY,
          weight: 1.45,
          evadeWeight: 1.35,
          label: b.isLegend ? '繞打傳說王' : (b.isBoss ? '繞打頭目' : '繞打菁英王')
        };
        return true;
      })
    },
    {
      name: 'SeekHeal',
      score(bb) {
        if (!bb.bestHeal || bb.hpRatio >= 0.92) return 0;
        const missing = 1 - bb.hpRatio; // 0.08..1.0
        const urgency = 25 + Math.pow(missing, 0.85) * 95;
        return clamp((urgency + bb.bestHeal.net * 0.45 - 30) * bb.persona.healWeight, 0, 115);
      },
      node: new Action('Action:SeekHeal', bb => {
        const h = bb.bestHeal;
        if (!h) return false;
        bb.intent = { kind: 'heal', tx: h.x, ty: h.y, weight: 1.45, evadeWeight: 1.15, label: `回血 (${h.kind})` };
        return true;
      })
    },
    {
      name: 'SeekSpecial',
      score(bb) {
        if (!bb.bestSpecial) return 0;
        if (bb.hpRatio < 0.35 && bb.bestHeal) return 15; // survive first
        return clamp(bb.bestSpecial.net * bb.persona.specialWeight, 0, 105);
      },
      node: new Action('Action:SeekSpecial', bb => {
        const sp = bb.bestSpecial;
        if (!sp) return false;
        const imp = bb.persona.impulseMul || 1.0;
        bb.intent = { kind: 'special', tx: sp.x, ty: sp.y, weight: 1.35 * imp, evadeWeight: Math.max(0.45, 1.15 / imp), label: `衝動搶誘餌 (${sp.kind})` };
        return true;
      })
    },
    {
      name: 'CollectXP',
      score(bb) {
        if (!bb.bestXp) return 0;
        const levelBoost = bb.xpRatio > 0.72 ? 18 : bb.xpRatio > 0.45 ? 7 : 0;
        return clamp((28 + bb.bestXp.net + levelBoost) * bb.persona.xpWeight, 0, 98);
      },
      node: new Action('Action:CollectXP', bb => {
        const xp = bb.bestXp;
        if (!xp) return false;
        const imp = bb.persona.impulseMul || 1.0;
        bb.intent = { kind: 'xp', tx: xp.x, ty: xp.y, weight: 1.15 * imp, evadeWeight: Math.max(0.55, 1.2 / imp), label: `吸經驗 (${xp.count})` };
        return true;
      })
    },
    {
      name: 'HoldForBurst',
      score(bb) {
        // Real human intent-driven pause (replaces random idle):
        // Reason A: enemies are bound / Shikamaru blast-net-finish is going off -> hold to watch & collect detonation
        // Reason B: low threat (<= 9 enemies, <= 1 projectile, high HP) -> conserve effort & let pack walk into range
        if ((bb.persona.idleChanceWhenSafe || 0) <= 0) return 0;
        if (bb.rift || (bb.bossTarget && bb.bossTarget.d > 220)) return 0;
        if (bb.insideHazard || bb.incomingShot || bb.nearestThreatDist < 92) return 0;
        const detonateReady = bb.heldCount >= 2 || bb.shikaPhase === 'net' || bb.shikaPhase === 'blast' || bb.shikaPhase === 'finish';
        if (detonateReady && bb.nearestThreatDist > 96) {
          bb.holdReason = '等影術引爆收割';
          return 68;
        }
        if (bb.enemies.length <= 9 && bb.projectiles.length <= 1 && bb.hpRatio > 0.82 && !bb.bestSpecial) {
          bb.holdReason = '安全省力觀望';
          return 52;
        }
        return 0;
      },
      node: new Action('Action:HoldForBurst', bb => {
        bb.intent = { kind: 'idle', tx: bb.p.x, ty: bb.p.y, weight: 0, evadeWeight: 0, label: bb.holdReason || '站定等爆發' };
        return true;
      })
    },
    {
      name: 'HerdAndKite',
      score(bb) {
        // High-density pack -> actively herd enemies into a tight cluster for AoE/trap payoff
        if (bb.enemies.length >= 12 || bb.shikaPhase === 'drag') return 54;
        return bb.enemies.length > 0 ? 40 : 22;
      },
      node: new Action('Action:HerdAndKite', bb => {
        const p = bb.p;
        const prof = bb.profile;
        const anchor = (bb.enemies.length >= 10 && bb.packCenter) ? bb.packCenter : (bb.nearestThreat || bb.enemies[0]);
        if (!anchor) {
          const a = bb.time * 0.25;
          bb.intent = { kind: 'roam', tx: p.x + Math.cos(a) * 180, ty: p.y + Math.sin(a) * 180, weight: 0.9, evadeWeight: 1.0, label: '巡邏尋敵' };
          return true;
        }
        // Orbit around the enemy pack centroid to herd them into a tight kill zone
        const dx = p.x - anchor.x, dy = p.y - anchor.y;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d;
        const orbitSign = Math.floor(bb.time / 10) % 2 === 0 ? 1 : -1;
        const tx = -uy * orbitSign, ty = ux * orbitSign;
        let radial = 0;
        if (d < prof.idealMin) radial = 0.95;
        else if (d > prof.idealMax) radial = -0.8;
        const goalX = p.x + (ux * radial + tx * 1.0) * 150;
        const goalY = p.y + (uy * radial + ty * 1.0) * 150;
        const lbl = bb.enemies.length >= 12 ? '高速聚怪等炸' : '中距影術拉打';
        bb.intent = { kind: 'kite', tx: goalX, ty: goalY, weight: 1.1, evadeWeight: 1.35, label: lbl };
        return true;
      })
    }
  ], 11);

  const rootTree = new Selector('Root', [
    new Sequence('EmergencySurvival', [
      new Condition('IsLethalDanger', bb => bb.lethalDanger),
      new Action('EmergencyEvade', bb => {
        bb.activeBranch = 'EmergencyEvade';
        bb.intent = {
          kind: 'evade',
          tx: bb.p.x,
          ty: bb.p.y,
          weight: 0.2,
          evadeWeight: 2.35,
          label: `緊急閃避 (${bb.lethalReason})`
        };
        return true;
      })
    ]),
    utilityCombat
  ]);

  // ---------------- Upgrade Card Scorer ----------------

  // Per-run Build Plan (intent-driven card selection rather than pure random jitter)
  const BUILD_PLANS = [
    { id: 'full-kit-combo', label: '全套連攜＋數量膨脹', newBonus: 26, quantityBonus: 24, upBonus: 0, survBonus: 0 },
    { id: 'burst-carry',    label: '主力爆發＋冷卻攻擊', newBonus: 8,  quantityBonus: 18, upBonus: 20, survBonus: -5 },
    { id: 'bruiser-scale',  label: '穩健生存＋持續清場', newBonus: 14, quantityBonus: 12, upBonus: 10, survBonus: 22 }
  ];

  function scoreUpgradeCards(options) {
    const p = G.Game.player;
    const prof = getProfile(p);
    const w = prof.cardWeights;
    const hpRatio = p && p.maxHp ? p.hp / p.maxHp : 1;
    const plan = telemetry.buildPlan || BUILD_PLANS[0];
    // Dynamically detect any hero's native skill pool so all 17+ heroes build cleanly
    let corePool = prof.preferredSkills;
    if ((!corePool || corePool.length === 0) && p && p.mon && G.Moves && G.Moves.poolFor) {
      corePool = G.Moves.poolFor(p.mon) || [];
    }
    const scored = options.map((card, idx) => {
      let score = 30;
      const key = card.key || '';
      const skillId = key.replace(/^(new|up):/, '');
      const isCore = corePool.includes(skillId);
      if (card.type === 'new') {
        score = (isCore ? w.newCore : 85) + (getPersona().curiosityBonus || 0) + plan.newBonus;
        if (skillId === 'naruto-shikamaru-tactics') score += 12;
        if (skillId === 'naruto-shikamaru-trap') score += 14;
        if (skillId === 'naruto-shikamaru-sewing') score += 8;
        if (skillId === 'naruto-shikamaru-strangle') score += 10;
      } else if (card.type === 'up') {
        score = (isCore ? w.upCore : 72) + plan.upBonus;
        if (skillId === 'naruto-shikamaru-trap') score += 12;
        if (skillId === 'naruto-shikamaru-tactics') score += 10;
        if (skillId === 'naruto-shikamaru') score += 6;
      } else if (w[key] !== undefined) {
        score = w[key];
      }
      if (key === 'stat:quantity' || /clone|分身/.test(key + (card.title || ''))) {
        score += plan.quantityBonus;
      }
      if (key === 'stat:heal') {
        score += (hpRatio < 0.45 ? 65 : hpRatio < 0.7 ? 24 : -20) + plan.survBonus;
      } else if (key === 'stat:substitutionJutsu') {
        score += (hpRatio < 0.6 ? 24 : 0) + plan.survBonus;
      } else if (key === 'stat:maxHealthPercent') {
        score += (hpRatio < 0.55 ? 26 : 0) + plan.survBonus;
      }
      const jitter = getPersona().cardJitter || 0;
      if (jitter > 0) score += (Math.random() * 2 - 1) * jitter;
      return { idx, key, title: card.title, type: card.type, score: Math.round(score) };
    });
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    // Softmax probabilistic pick for bounded-rationality human personas
    const cTemp = getPersona().cardTemp || 0;
    if (cTemp > 0.01 && scored.length > 1) {
      const maxS = scored[0].score;
      const ws = scored.map(c => Math.exp((c.score - maxS) / cTemp));
      const sumW = ws.reduce((a, b) => a + b, 0);
      let r = Math.random() * sumW, pickPos = 0;
      for (let i = 0; i < scored.length; i++) {
        r -= ws[i];
        if (r <= 0) { pickPos = i; break; }
      }
      if (pickPos > 0) {
        const [picked] = scored.splice(pickPos, 1);
        picked.suboptimal = true;
        scored.unshift(picked);
        telemetry.rewardProcess.cardSuboptimalPicks++;
      } else {
        scored[0].suboptimal = false;
        telemetry.rewardProcess.cardTopPicks++;
      }
      if (scored[0] && scored[0].type === 'new') telemetry.rewardProcess.cardCuriosityNewPicks++;
    } else if (scored.length > 0) {
      scored[0].suboptimal = false;
      telemetry.rewardProcess.cardTopPicks++;
      if (scored[0].type === 'new') telemetry.rewardProcess.cardCuriosityNewPicks++;
    }
    return scored;
  }

  // ---------------- Live Debug HUD Overlay ----------------

  const state = {
    enabled: true,
    showOverlay: true,
    persona: 'human', // default: realistic human player (~240ms reaction)
    targetSpeed: null, // 1..10 (null = keep game default)
    smoothVec: { x: 1, y: 0 },
    lastBB: null,
    branchTicks: {},
    totalTicks: 0,
    lastCardDecision: null,
    overlay: null,
    octx: null,
    speedBar: null,
    fps: 60,
    fpsFrames: 0,
    fpsAccMs: 0,
    lastRafMs: 0,
    fpsSamples: []
  };

  function clampSpeed(k) {
    const n = Number(k);
    if (!Number.isFinite(n)) return 2;
    return Math.max(1, Math.min(10, Math.round(n * 10) / 10));
  }

  function setSpeed(k) {
    state.targetSpeed = clampSpeed(k);
    if (window.G && G.Game && G.Game.debugSpeed) {
      G.Game.debugSpeed(state.targetSpeed);
    }
    updateSpeedBarUI();
    return state.targetSpeed;
  }

  function updateSpeedBarUI() {
    if (!state.speedBar) return;
    const cur = (window.G && G.Game) ? G.Game.playbackSpeed : (state.targetSpeed || 2);
    for (const btn of state.speedBar.querySelectorAll('button[data-spd]')) {
      const val = Number(btn.dataset.spd);
      const active = Math.abs(cur - val) < 0.05;
      btn.style.background = active ? '#5ef2a6' : 'rgba(255,255,255,0.12)';
      btn.style.color = active ? '#0b1220' : '#dbeafe';
      btn.style.fontWeight = active ? '700' : '500';
    }
  }

  function ensureSpeedBar() {
    if (state.speedBar && document.body.contains(state.speedBar)) return state.speedBar;
    const bar = document.createElement('div');
    bar.id = 'ps-bot-speedbar';
    Object.assign(bar.style, {
      position: 'fixed',
      left: '14px',
      bottom: '186px',
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      padding: '4px 6px',
      borderRadius: '8px',
      background: 'rgba(10, 14, 24, 0.82)',
      border: '1px solid rgba(94, 242, 166, 0.45)',
      zIndex: '10000',
      fontFamily: '"Segoe UI", "Microsoft JhengHei", sans-serif',
      fontSize: '11px',
      color: '#cbd5e1',
      pointerEvents: 'auto'
    });
    const label = document.createElement('span');
    label.textContent = 'Bot 速度:';
    label.style.marginRight = '2px';
    bar.appendChild(label);
    for (const spd of [1, 2, 5, 10]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.spd = String(spd);
      btn.textContent = `${spd}x`;
      Object.assign(btn.style, {
        border: 'none',
        borderRadius: '5px',
        padding: '2px 7px',
        cursor: 'pointer',
        fontSize: '11px'
      });
      btn.addEventListener('click', () => setSpeed(spd));
      bar.appendChild(btn);
    }
    document.body.appendChild(bar);
    state.speedBar = bar;
    updateSpeedBarUI();
    return bar;
  }

  function ensureOverlay() {
    if (state.overlay && document.body.contains(state.overlay)) return state.overlay;
    const c = document.createElement('canvas');
    c.id = 'ps-bot-overlay';
    Object.assign(c.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      pointerEvents: 'none',
      zIndex: '9999'
    });
    document.body.appendChild(c);
    state.overlay = c;
    state.octx = c.getContext('2d');
    return c;
  }

  function worldToScreen(wx, wy) {
    const cam = G.Camera;
    const gameCv = document.getElementById('game');
    if (!cam || !gameCv) return null;
    const rect = gameCv.getBoundingClientRect();
    const sx = rect.left + (wx - cam.x) * cam.scale + rect.width * 0.5;
    const sy = rect.top + (wy - cam.y) * cam.scale + rect.height * 0.5;
    return { x: sx, y: sy };
  }

  function drawOverlay(bb) {
    if (!state.showOverlay) return;
    const c = ensureOverlay();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = state.octx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!bb || !bb.p || bb.state !== 'playing') {
      if (state.speedBar) state.speedBar.style.display = 'none';
      return;
    }
    const bar = ensureSpeedBar();
    bar.style.display = 'flex';
    updateSpeedBarUI();

    // 1. World-space target line + steering arrow
    const ps = worldToScreen(bb.p.x, bb.p.y);
    if (ps && bb.intent) {
      // Target point line
      if (bb.intent.kind !== 'evade') {
        const ts = worldToScreen(bb.intent.tx, bb.intent.ty);
        if (ts) {
          ctx.save();
          ctx.strokeStyle = 'rgba(110, 231, 255, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(ps.x, ps.y);
          ctx.lineTo(ts.x, ts.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(110, 231, 255, 0.85)';
          ctx.beginPath();
          ctx.arc(ts.x, ts.y, 5, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }
      } else {
        // Emergency evade ring
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 88, 102, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ps.x, ps.y, 44, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      // Final steering vector arrow
      const ax = ps.x + bb.steering.vx * 52;
      const ay = ps.y + bb.steering.vy * 52;
      ctx.save();
      ctx.strokeStyle = bb.activeBranch === 'EmergencyEvade' ? '#ff5866' : '#5ef2a6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ps.x, ps.y);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(ax, ay, 4.5, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 2. Compact Utility BT HUD panel (bottom-left so it doesn't cover top HP/XP HUD)
    const panelW = 248, panelH = 166;
    const px = 14, py = h - panelH - 14;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
    ctx.strokeStyle = bb.activeBranch === 'EmergencyEvade' ? 'rgba(255, 92, 108, 0.9)' : 'rgba(94, 242, 166, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, panelW, panelH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 11.5px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.fillStyle = '#e8f4ff';
    const curSpd = (window.G && G.Game) ? G.Game.playbackSpeed : (state.targetSpeed || 2);
    const pLabel = getPersona().label;
    ctx.fillText(`Bot · ${bb.profile.name} [${pLabel} · ${curSpd}x · ${state.fps}FPS]`, px + 10, py + 19);

    ctx.font = '11px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.fillStyle = bb.activeBranch === 'EmergencyEvade' ? '#ff7c89' : '#6ef2b4';
    const label = bb.intent ? bb.intent.label : bb.activeBranch;
    ctx.fillText(`決策: ${bb.activeBranch} — ${label}`, px + 10, py + 37);

    // Utility score bars
    let rowY = py + 54;
    const scores = bb.utilityScores || [];
    for (const s of scores) {
      const isActive = s.name === bb.activeBranch;
      ctx.fillStyle = isActive ? '#ffffff' : '#9fb3c8';
      ctx.fillText(s.name, px + 10, rowY + 9);
      const barX = px + 92, barW = 108, barH = 8;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(barX, rowY + 1, barW, barH);
      const fillW = Math.min(barW, (s.total / 110) * barW);
      ctx.fillStyle = isActive ? '#5ef2a6' : '#58a6ff';
      ctx.fillRect(barX, rowY + 1, fillW, barH);
      ctx.fillStyle = isActive ? '#5ef2a6' : '#cbd5e1';
      ctx.fillText(`${s.total}`, barX + barW + 6, rowY + 9);
      rowY += 18;
    }

    // Bottom status line
    ctx.fillStyle = '#9fb3c8';
    const keysStr = bb.steering.keys.map(k => k.replace('Key', '')).join('+') || '-';
    ctx.fillText(`移動: [${keysStr}]  威脅:${bb.enemies.length}  彈幕:${bb.projectiles.length}`, px + 10, py + panelH - 12);
    ctx.restore();
  }

  // ---------------- Post-Run Telemetry Recorder (Balance & Difficulty Review) ----------------

  const telemetry = {
    hooked: false,
    playerRef: null,
    runId: null,
    startedAt: null,
    heroDex: null,
    heroName: '',
    permanentUpgrades: {},
    timeline: [],
    events: [],
    skills: {}, // { [id]: { casts, hits, damage, rawDamage } }
    effectiveDmgTotal: 0,
    damageTakenTotal: 0,
    damageTakenCount: 0,
    minHpRatio: 1,
    lastSampleT: -99,
    lastSampleDmg: 0,
    lastSampleEffDmg: 0,
    lastCheckpointWall: 0,
    finalSent: false,
    deathContext: null,
    rewardProcess: {
      optimalBranchPicks: 0,
      suboptimalBranchPicks: 0,
      impulseSpecialPicks: 0,
      causalIdlePicks: 0,
      crisisDecisions: 0,
      cruiseDecisions: 0,
      cardTopPicks: 0,
      cardSuboptimalPicks: 0,
      cardCuriosityNewPicks: 0
    }
  };

  function pad2(n) { return String(n).padStart(2, '0'); }

  function makeRunId(dex) {
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
    const slug = dex === 30017 ? 'shikamaru' : `dex${dex || 0}`;
    return `${stamp}_${slug}`;
  }

  function resetTelemetryForPlayer(p) {
    telemetry.playerRef = p;
    telemetry.runId = makeRunId(p.dex);
    telemetry.startedAt = new Date().toISOString();
    telemetry.heroDex = p.dex;
    telemetry.heroName = (p.mon && (p.mon.name || p.mon.zhName)) || getProfile(p).name;
    telemetry.permanentUpgrades = (G.DB && G.DB.upgradesOf) ? { ...(G.DB.upgradesOf(p.dex) || {}) } : {};
    telemetry.timeline = [];
    telemetry.events = [];
    telemetry.skills = {};
    telemetry.effectiveDmgTotal = 0;
    telemetry.damageTakenTotal = 0;
    telemetry.damageTakenCount = 0;
    telemetry.minHpRatio = 1;
    telemetry.lastSampleT = -99;
    telemetry.lastSampleDmg = 0;
    telemetry.lastSampleEffDmg = 0;
    telemetry.lastCheckpointWall = performance.now();
    telemetry.finalSent = false;
    telemetry.deathContext = null;
    telemetry.buildPlan = BUILD_PLANS[Math.floor(Math.random() * BUILD_PLANS.length)];
    telemetry.rewardProcess = {
      buildPlan: telemetry.buildPlan.id,
      optimalBranchPicks: 0,
      suboptimalBranchPicks: 0,
      impulseSpecialPicks: 0,
      causalIdlePicks: 0,
      holdForBurstPicks: 0,
      herdPackPicks: 0,
      crisisDecisions: 0,
      cruiseDecisions: 0,
      cardTopPicks: 0,
      cardSuboptimalPicks: 0,
      cardCuriosityNewPicks: 0
    };
    state.branchTicks = {};
    state.totalTicks = 0;
    state.fpsSamples = [];
    live.simAcc = 99; // trigger immediate decision on frame 0
    if (state.targetSpeed !== null && window.G && G.Game && G.Game.debugSpeed) {
      G.Game.debugSpeed(state.targetSpeed);
    }
  }

  function ensureSkillStat(id) {
    const k = id || 'other';
    if (!telemetry.skills[k]) telemetry.skills[k] = { casts: 0, hits: 0, damage: 0, rawDamage: 0 };
    return telemetry.skills[k];
  }

  function installTelemetryHooks() {
    if (telemetry.hooked || !window.G) return;
    telemetry.hooked = true;

    if (G.Enemy && G.Enemy.prototype && G.Enemy.prototype.hurt) {
      const origEnemyHurt = G.Enemy.prototype.hurt;
      G.Enemy.prototype.hurt = function(...args) {
        const hpBefore = Math.max(0, this.hp);
        const res = origEnemyHurt.apply(this, args);
        const attacker = args[6];
        if (attacker === G.Game.player || (G.SelfClones?.isActor && G.SelfClones.isActor(attacker))) {
          const hpAfter = Math.max(0, this.hp);
          const effLoss = Math.max(0, hpBefore - hpAfter);
          const rawLoss = Math.max(0, Number(args[0]) || 0);
          telemetry.effectiveDmgTotal += effLoss;
          const s = ensureSkillStat(args[7]);
          s.hits++;
          s.damage += effLoss;
          s.rawDamage = (s.rawDamage || 0) + rawLoss;
        }
        return res;
      };
    }

    if (G.Player && G.Player.prototype && G.Player.prototype.cast) {
      const origCast = G.Player.prototype.cast;
      G.Player.prototype.cast = function(m, ...args) {
        if (this === G.Game.player && m) {
          ensureSkillStat(m.id).casts++;
        }
        return origCast.call(this, m, ...args);
      };
    }

    if (G.Player && G.Player.prototype && G.Player.prototype.hurt) {
      const origPlayerHurt = G.Player.prototype.hurt;
      G.Player.prototype.hurt = function(...args) {
        const hpBefore = this.hp;
        const res = origPlayerHurt.apply(this, args);
        if (this === G.Game.player) {
          const loss = Math.max(0, hpBefore - this.hp);
          if (loss > 0.01) {
            const t = +(G.Game.st ? G.Game.st.time : 0).toFixed(2);
            const ratio = this.maxHp ? +(this.hp / this.maxHp).toFixed(3) : 0;
            telemetry.damageTakenTotal += loss;
            telemetry.damageTakenCount++;
            if (ratio < telemetry.minHpRatio) telemetry.minHpRatio = ratio;
            const bb = state.lastBB;
            telemetry.events.push({
              type: 'damage_taken',
              t,
              loss: +loss.toFixed(1),
              hpAfter: Math.round(this.hp),
              hpRatio: ratio,
              enemiesNear: bb ? bb.enemies.length : 0,
              bossAlive: !!(G.EnemyMgr && G.EnemyMgr.bossAlive && G.EnemyMgr.bossAlive()),
              activeBranch: bb ? bb.activeBranch : 'unknown'
            });
          }
        }
        return res;
      };
    }

    if (G.Player && G.Player.prototype && G.Player.prototype.update) {
      const origPlayerUpdate = G.Player.prototype.update;
      G.Player.prototype.update = function(dt, ...args) {
        if (this === G.Game.player && live.simDrive && G.Game.state === 'playing' && !this.dead) {
          if (state.targetSpeed !== null && Math.abs(G.Game.playbackSpeed - state.targetSpeed) > 0.01) {
            G.Game.debugSpeed(state.targetSpeed);
          }
          live.simAcc += dt;
          const pCfg = getPersona();
          const curT = G.Game.st ? G.Game.st.time : 0;
          const recentlyHurt = telemetry.events.length > 0 && (() => {
            const last = telemetry.events[telemetry.events.length - 1];
            return last && last.type === 'damage_taken' && (curT - last.t) < 2.0;
          })();
          const inCrisis = !!(recentlyHurt || (state.lastBB && (state.lastBB.lethalDanger || state.lastBB.insideHazard || state.lastBB.incomingShot)));
          const interval = inCrisis ? (pCfg.crisisInterval || 0.25) : (pCfg.cruiseInterval || 0.46);
          if (live.simAcc >= interval) { // dual-speed human reaction cadence (game-time, FPS-independent)
            live.simAcc = 0;
            const res = decideOnly();
            syncDomKeys(res.keys);
          }
        }
        return origPlayerUpdate.call(this, dt, ...args);
      };
    }

    window.addEventListener('pagehide', () => {
      if (telemetry.playerRef && !telemetry.finalSent) {
        sendLogBeacon(false);
      }
    });
  }

  function recordTimeline(bb) {
    if (!bb || !bb.p) return;
    if (telemetry.playerRef !== bb.p) resetTelemetryForPlayer(bb.p);
    if (bb.state !== 'playing') return;
    if (bb.time - telemetry.lastSampleT < 2.0) return;

    const dt = Math.max(0.1, bb.time - (telemetry.lastSampleT < 0 ? 0 : telemetry.lastSampleT));
    const dmgNow = bb.p.dmgDealt || 0;
    const effNow = telemetry.effectiveDmgTotal || 0;
    const rawDpsWindow = +((dmgNow - telemetry.lastSampleDmg) / dt).toFixed(1);
    const effDpsWindow = +((effNow - telemetry.lastSampleEffDmg) / dt).toFixed(1);
    telemetry.lastSampleT = bb.time;
    telemetry.lastSampleDmg = dmgNow;
    telemetry.lastSampleEffDmg = effNow;
    if (bb.hpRatio < telemetry.minHpRatio) telemetry.minHpRatio = +bb.hpRatio.toFixed(3);

    telemetry.timeline.push({
      t: +bb.time.toFixed(1),
      level: bb.p.level,
      hp: Math.round(bb.p.hp),
      maxHp: Math.round(bb.p.maxHp),
      hpRatio: +bb.hpRatio.toFixed(3),
      kills: bb.p.kills || 0,
      dmgDealt: Math.round(dmgNow),
      effDmgDealt: Math.round(effNow),
      dpsWindow: effDpsWindow,
      effDpsWindow,
      rawDpsWindow,
      enemiesNear: bb.enemies.length,
      bossAlive: !!(G.EnemyMgr && G.EnemyMgr.bossAlive && G.EnemyMgr.bossAlive()),
      projectilesNear: bb.projectiles.length,
      activeBranch: bb.activeBranch,
      pickedSuboptimal: !!bb.pickedSuboptimal,
      inCrisis: !!(bb.lethalDanger || bb.insideHazard || bb.incomingShot),
      utilityScores: (bb.utilityScores || []).reduce((acc, s) => { acc[s.name] = s.total; return acc; }, {}),
      x: Math.round(bb.p.x),
      y: Math.round(bb.p.y)
    });
  }

  function exportLog(isFinal = false, mode = 'live-browser') {
    const p = G.Game.player || telemetry.playerRef;
    const t = +(G.Game.st ? G.Game.st.time : 0).toFixed(2);
    const dmgDealt = p ? Math.round(p.dmgDealt || 0) : 0;
    const totalSkillDmg = Object.values(telemetry.skills).reduce((s, v) => s + v.damage, 0) || 1;
    const moveRankById = {};
    if (p && p.moves) {
      for (const m of p.moves) moveRankById[m.id] = m.lvl;
    }
    const skills = {};
    for (const [id, v] of Object.entries(telemetry.skills)) {
      skills[id] = {
        casts: v.casts,
        hits: v.hits,
        damage: Math.round(v.damage),
        rawDamage: Math.round(v.rawDamage || 0),
        damageSharePct: +(v.damage / totalSkillDmg * 100).toFixed(1),
        finalRank: moveRankById[id] || 0
      };
    }
    const shares = {};
    for (const [k, v] of Object.entries(state.branchTicks)) {
      shares[k] = state.totalTicks ? +(v / state.totalTicks * 100).toFixed(1) : 0;
    }
    return {
      isFinal: !!isFinal,
      meta: {
        runId: telemetry.runId || makeRunId(p ? p.dex : 0),
        startedAt: telemetry.startedAt || new Date().toISOString(),
        mode,
        persona: state.persona,
        reactionMs: Math.round((getPersona().crisisInterval || 0.25) * 1000),
        cruiseMs: Math.round((getPersona().cruiseInterval || 0.46) * 1000),
        heroDex: p ? p.dex : telemetry.heroDex,
        heroName: telemetry.heroName || getProfile(p).name,
        permanentUpgrades: telemetry.permanentUpgrades
      },
      summary: {
        time: t,
        dead: !!(p && p.dead),
        state: G.Game.state,
        playbackSpeed: (window.G && G.Game) ? G.Game.playbackSpeed : (state.targetSpeed || 2),
        avgFps: state.fpsSamples.length
          ? +(state.fpsSamples.reduce((a, b) => a + b, 0) / state.fpsSamples.length).toFixed(1)
          : state.fps,
        level: p ? p.level : 0,
        hp: p ? Math.round(p.hp) : 0,
        maxHp: p ? Math.round(p.maxHp) : 0,
        minHpRatio: +telemetry.minHpRatio.toFixed(3),
        kills: p ? (p.kills || 0) : 0,
        dmgDealt,
        rawDmgDealt: dmgDealt,
        effectiveDmgDealt: Math.round(telemetry.effectiveDmgTotal),
        overkillRatio: +(dmgDealt / Math.max(1, telemetry.effectiveDmgTotal)).toFixed(2),
        avgDps: t > 0.5 ? +(dmgDealt / t).toFixed(1) : 0,
        avgEffDps: t > 0.5 ? +(telemetry.effectiveDmgTotal / t).toFixed(1) : 0,
        damageTakenTotal: Math.round(telemetry.damageTakenTotal),
        damageTakenCount: telemetry.damageTakenCount,
        moves: p && p.moves ? p.moves.map(m => ({ id: m.id, rank: m.lvl, passive: !!m.passive })) : []
      },
      btStats: {
        totalTicks: state.totalTicks,
        branchSharesPct: shares,
        rewardProcess: telemetry.rewardProcess
      },
      skills,
      deathContext: telemetry.deathContext,
      events: telemetry.events,
      timeline: telemetry.timeline
    };
  }

  function postLog(isFinal = false) {
    if (!telemetry.playerRef) return;
    const payload = exportLog(isFinal, 'live-browser');
    if (isFinal) telemetry.finalSent = true;
    telemetry.lastCheckpointWall = performance.now();
    try {
      fetch('/api/bot-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (_) {}
  }

  function sendLogBeacon(isFinal = false) {
    if (!telemetry.playerRef || !navigator.sendBeacon) return;
    try {
      const payload = exportLog(isFinal, 'live-browser');
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      navigator.sendBeacon('/api/bot-log', blob);
    } catch (_) {}
  }

  // ---------------- Public API ----------------

  function decideOnly() {
    installTelemetryHooks();
    const bb = buildBlackboard();
    if (bb.p && telemetry.playerRef !== bb.p) {
      resetTelemetryForPlayer(bb.p);
    }
    if (bb.state === 'playing' && bb.p && !bb.p.dead) {
      rootTree.tick(bb);
      bb.steering = computeSteering(bb);
      state.branchTicks[bb.activeBranch] = (state.branchTicks[bb.activeBranch] || 0) + 1;
      state.totalTicks++;
      if (bb.pickedSuboptimal) telemetry.rewardProcess.suboptimalBranchPicks++;
      else telemetry.rewardProcess.optimalBranchPicks++;
      if (bb.activeBranch === 'SeekSpecial') telemetry.rewardProcess.impulseSpecialPicks++;
      if (bb.activeBranch === 'HoldForBurst') {
        telemetry.rewardProcess.causalIdlePicks++;
        if (bb.holdReason === '等影術引爆收割') telemetry.rewardProcess.holdForBurstPicks++;
      }
      if (bb.activeBranch === 'HerdAndKite' && bb.enemies.length >= 12) telemetry.rewardProcess.herdPackPicks++;
      if (bb.lethalDanger || bb.insideHazard || bb.incomingShot) telemetry.rewardProcess.crisisDecisions++;
      else telemetry.rewardProcess.cruiseDecisions++;
      recordTimeline(bb);
    }
    state.lastBB = bb;
    return {
      state: bb.state,
      time: bb.time,
      dead: !!(bb.p && bb.p.dead),
      activeBranch: bb.activeBranch,
      intent: bb.intent ? bb.intent.label : '',
      keys: bb.steering.keys,
      utilityScores: bb.utilityScores,
      hp: bb.p ? Math.round(bb.p.hp) : 0,
      maxHp: bb.p ? Math.round(bb.p.maxHp) : 0,
      level: bb.p ? bb.p.level : 0,
      kills: bb.p ? bb.p.kills : 0
    };
  }

  function step() {
    const res = decideOnly();
    drawOverlay(state.lastBB);
    return res;
  }

  // ---------------- Browser-Native Live Auto-Driver ----------------

  const live = { timer: null, rafId: null, simDrive: false, simAcc: 0, held: new Set(), lastCardTime: 0, cardPauseMs: 220, cardHighlightMs: 0, modalOpenedAt: 0, pendingClick: false, origShow: null, currentOffer: null };

  function ensureCardFxStyle() {
    if (document.getElementById('ps-bot-card-fx-style')) return;
    const st = document.createElement('style');
    st.id = 'ps-bot-card-fx-style';
    st.textContent = `
      @keyframes psBotTapRipple {
        0% { transform: translate(-50%,-50%) scale(0.35); opacity: 0.95; }
        100% { transform: translate(-50%,-50%) scale(1.7); opacity: 0; }
      }
      .ps-bot-picked {
        position: relative !important;
        transform: scale(1.035) !important;
        outline: 3px solid #ffd84d !important;
        box-shadow: 0 0 22px rgba(255, 216, 77, 0.85), inset 0 0 14px rgba(94, 242, 166, 0.35) !important;
        transition: transform 0.14s ease-out, box-shadow 0.14s ease-out !important;
        z-index: 5 !important;
      }
      .ps-bot-dim {
        opacity: 0.42 !important;
        transition: opacity 0.14s ease-out !important;
      }
      .ps-bot-tap-ring {
        position: absolute;
        left: 50%; top: 50%;
        width: 56px; height: 56px;
        border-radius: 50%;
        border: 3px solid #ffd84d;
        background: rgba(255, 216, 77, 0.25);
        pointer-events: none;
        animation: psBotTapRipple 0.36s ease-out forwards;
        z-index: 9;
      }
      .ps-bot-pick-tag {
        position: absolute;
        right: 8px; top: 6px;
        background: #ffd84d;
        color: #111827;
        font-weight: 800;
        font-size: 11px;
        padding: 2px 7px;
        border-radius: 99px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.45);
        pointer-events: none;
        z-index: 10;
      }
    `;
    document.head.appendChild(st);
  }

  function clickWithHighlight(targetEl, siblingEls) {
    if (!targetEl) return;
    const dur = live.cardHighlightMs || 0;
    if (dur <= 0) {
      targetEl.click();
      return;
    }
    ensureCardFxStyle();
    live.pendingClick = true;
    for (const s of (siblingEls || [])) {
      if (s && s !== targetEl) s.classList.add('ps-bot-dim');
    }
    targetEl.classList.add('ps-bot-picked');
    const ring = document.createElement('span');
    ring.className = 'ps-bot-tap-ring';
    const tag = document.createElement('span');
    tag.className = 'ps-bot-pick-tag';
    tag.textContent = '✓ 選擇';
    targetEl.appendChild(ring);
    targetEl.appendChild(tag);
    setTimeout(() => {
      try {
        ring.remove();
        tag.remove();
        targetEl.classList.remove('ps-bot-picked');
        for (const s of (siblingEls || [])) if (s) s.classList.remove('ps-bot-dim');
        targetEl.click();
      } finally {
        live.pendingClick = false;
        live.lastCardTime = performance.now();
        live.modalOpenedAt = 0;
      }
    }, dur);
  }

  function startRafOverlay() {
    if (live.rafId) return;
    state.lastRafMs = performance.now();
    function tickRaf(now) {
      live.rafId = requestAnimationFrame(tickRaf);
      const dtMs = now - state.lastRafMs;
      state.lastRafMs = now;
      if (dtMs > 0 && dtMs < 500) {
        state.fpsAccMs += dtMs;
        state.fpsFrames++;
        if (state.fpsAccMs >= 500) {
          state.fps = Math.round(state.fpsFrames * 1000 / state.fpsAccMs);
          if (window.G && G.Game && G.Game.state === 'playing') {
            state.fpsSamples.push(state.fps);
          }
          state.fpsAccMs = 0;
          state.fpsFrames = 0;
        }
      }
      if (state.lastBB) drawOverlay(state.lastBB);
    }
    live.rafId = requestAnimationFrame(tickRaf);
  }

  function syncDomKeys(targetKeys) {
    const desired = new Set(targetKeys || []);
    for (const k of [...live.held]) {
      if (!desired.has(k)) {
        window.dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k.replace('Key', '').toLowerCase(), bubbles: true }));
        live.held.delete(k);
      }
    }
    for (const k of desired) {
      if (!live.held.has(k)) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: k, key: k.replace('Key', '').toLowerCase(), bubbles: true }));
        live.held.add(k);
      }
    }
  }

  function hookOffers() {
    if (live.origShow || !window.G || !G.RunUI || !G.RunUI.showLevelUp) return;
    live.origShow = G.RunUI.showLevelUp;
    G.RunUI.showLevelUp = function(level, list, cb, ...args) {
      live.currentOffer = list.map(c => ({ key: c.key, type: c.type, title: c.title, desc: c.desc }));
      return live.origShow.call(this, level, list, card => {
        live.currentOffer = null;
        cb(card);
      }, ...args);
    };
  }

  function isVisible(id) {
    const el = document.getElementById(id);
    if (!el || el.classList.contains('hidden')) return false;
    const cs = window.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function startLiveLoop(speedOpt = null, personaOpt = null) {
    installTelemetryHooks();
    hookOffers();
    startRafOverlay();
    live.simDrive = true;
    const qs = new URLSearchParams(window.location.search);
    const qsSpeed = qs.get('speed');
    const qsPersona = qs.get('persona');
    if (personaOpt) setPersona(personaOpt);
    else if (qsPersona) setPersona(qsPersona);
    if (speedOpt !== null && speedOpt !== undefined) setSpeed(speedOpt);
    else if (qsSpeed) setSpeed(qsSpeed);
    if (live.timer) return true;
    live.timer = setInterval(() => {
      try {
        if (!window.G || !G.Game) return;
        const res = live.simDrive && G.Game.state === 'playing' && state.lastBB && state.lastBB.p === G.Game.player
          ? {
              state: G.Game.state,
              time: G.Game.st ? G.Game.st.time : 0,
              dead: !!(G.Game.player && G.Game.player.dead),
              level: G.Game.player ? G.Game.player.level : 0,
              keys: state.lastBB.steering.keys
            }
          : decideOnly();
        if (res.dead || res.state === 'over') {
          syncDomKeys([]);
          if (!telemetry.finalSent && telemetry.playerRef) {
            const bb = state.lastBB;
            telemetry.deathContext = {
              t: +(res.time || 0).toFixed(2),
              level: res.level,
              enemiesNear: bb ? bb.enemies.length : 0,
              bossAlive: !!(G.EnemyMgr && G.EnemyMgr.bossAlive && G.EnemyMgr.bossAlive()),
              projectilesNear: bb ? bb.projectiles.length : 0,
              activeBranch: bb ? bb.activeBranch : 'unknown',
              nearestThreatDist: bb ? Math.round(bb.nearestThreatDist) : null
            };
            postLog(true);
          }
          return;
        }
        // Periodic checkpoint save every 10s so logs are preserved even if tab closes
        if (telemetry.playerRef && res.state === 'playing' && performance.now() - telemetry.lastCheckpointWall >= 10000) {
          postLog(false);
        }
        if (live.pendingClick) {
          syncDomKeys([]);
          return;
        }
        if (isVisible('council-choice')) {
          syncDomKeys([]);
          const now = performance.now();
          if (!live.modalOpenedAt) live.modalOpenedAt = now;
          if (now - live.modalOpenedAt < live.cardPauseMs) return;
          if (now - live.lastCardTime < 260) return;
          const btns = [...document.querySelectorAll('#council-choice button')].filter(b => !b.disabled);
          if (btns.length > 0) {
            const hpRatio = (G.Game.player && G.Game.player.maxHp) ? G.Game.player.hp / G.Game.player.maxHp : 1;
            let bestBtn = btns[0], bestScore = -Infinity;
            const choices = [];
            for (const b of btns) {
              const txt = (b.textContent || '').trim();
              let s = 40;
              if (/暫存|稍後|取消/.test(txt)) s = -50;
              else if (/進化覺醒/.test(txt)) s = 135;
              else if (/連升 \+2|即學 Lv\.2|雙重精通|影|奈良|起爆|穿刺|輪次|數量|分身|替身|斬殺|雷遁|影連印|連彈/.test(txt)) s = 120;
              else if (/吸血|暴擊|冷卻|攻擊|傷害|威力|反應/.test(txt)) s = 96;
              else if (/軍糧丸|全回|回復|生命|體力/.test(txt)) s = hpRatio < 0.55 ? 128 : 30;
              choices.push({ text: txt.slice(0, 80), score: s });
              if (s > bestScore) { bestScore = s; bestBtn = b; }
            }
            telemetry.events.push({
              type: 'council_pick',
              t: +(res.time || 0).toFixed(2),
              level: res.level,
              picked: (bestBtn.textContent || '').trim().slice(0, 80),
              score: bestScore,
              choices
            });
            live.lastCardTime = now;
            clickWithHighlight(bestBtn, btns);
          }
          return;
        }
        if (isVisible('scr-item')) {
          syncDomKeys([]);
          const now = performance.now();
          if (!live.modalOpenedAt) live.modalOpenedAt = now;
          if (now - live.modalOpenedAt < live.cardPauseMs) return;
          const cards = [...document.querySelectorAll('#item-cards .card')];
          if (cards.length > 0) {
            telemetry.events.push({ type: 'item_pick', t: +(res.time || 0).toFixed(2), title: (cards[0].textContent || '').trim().slice(0, 60) });
            clickWithHighlight(cards[0], cards);
          }
          return;
        }
        if (isVisible('scr-bond')) {
          syncDomKeys([]);
          const now = performance.now();
          if (!live.modalOpenedAt) live.modalOpenedAt = now;
          if (now - live.modalOpenedAt < live.cardPauseMs) return;
          const cards = [...document.querySelectorAll('#bond-cards .card')];
          if (cards.length > 0) {
            telemetry.events.push({ type: 'bond_pick', t: +(res.time || 0).toFixed(2), title: (cards[0].textContent || '').trim().slice(0, 60) });
            clickWithHighlight(cards[0], cards);
          }
          return;
        }
        if (res.state === 'levelup' && isVisible('scr-levelup')) {
          syncDomKeys([]);
          const now = performance.now();
          if (!live.modalOpenedAt) live.modalOpenedAt = now;
          if (now - live.modalOpenedAt < live.cardPauseMs) return;
          if (now - live.lastCardTime < 220) return;
          const cards = [...document.querySelectorAll('#cards .card')];
          if (cards.length > 0) {
            let idx = 0;
            let scored = null;
            if (live.currentOffer && live.currentOffer.length === cards.length) {
              scored = scoreUpgradeCards(live.currentOffer);
              idx = scored[0].idx;
            }
            telemetry.events.push({
              type: 'card_pick',
              t: +(res.time || 0).toFixed(2),
              level: res.level,
              picked: scored ? scored[0] : { idx, title: (cards[idx].textContent || '').trim().slice(0, 60) },
              options: scored || []
            });
            live.lastCardTime = now;
            clickWithHighlight(cards[Math.min(idx, cards.length - 1)], cards);
          }
          return;
        } else {
          live.modalOpenedAt = 0;
        }
        if (res.state === 'playing') {
          if (G.Judgment && G.Judgment.active) {
            G.Judgment.skip();
          }
          syncDomKeys(res.keys);
        } else {
          syncDomKeys([]);
        }
      } catch (err) {
        console.warn('[PSBot live]', err);
      }
    }, 50);
    return true;
  }

  function stopLiveLoop() {
    live.simDrive = false;
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    syncDomKeys([]);
  }

  window.PSBot = {
    step,
    scoreUpgradeCards,
    startLiveLoop,
    stopLiveLoop,
    setSpeed,
    setPersona,
    setCardPauseMs(ms) { live.cardPauseMs = Math.max(100, Number(ms) || 220); },
    setCardHighlightMs(ms) { live.cardHighlightMs = Math.max(0, Number(ms) || 0); },
    PERSONAS: Object.keys(PERSONAS),
    enableSimDrive(v) { installTelemetryHooks(); startRafOverlay(); live.simDrive = !!v; },
    exportLog,
    postLog,
    setOverlay(v) { state.showOverlay = !!v; if (state.speedBar) state.speedBar.style.display = v ? 'flex' : 'none'; },
    stats() {
      const shares = {};
      for (const [k, v] of Object.entries(state.branchTicks)) {
        shares[k] = state.totalTicks ? +(v / state.totalTicks * 100).toFixed(1) : 0;
      }
      return { totalTicks: state.totalTicks, branchTicks: state.branchTicks, branchSharesPct: shares };
    }
  };
})();
