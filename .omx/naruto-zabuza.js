/* Momochi Zabuza (dex 30029) — Full 7-Canon-Skill / 6-Slot 2.5D Heavy Cleaver & Spatial Water System.
 *
 * Design philosophy: ZERO player projectiles, ZERO bullet-hell spam, TRUE 2.5D oblique projection (ISO_Y = 0.60,
 * elevated z-height arcs, foreshortened elliptical puddles/fog/shadows, grounded dark blade shadows).
 *
 *   Lv.1 naruto-zabuza           (zabuza-cleave)    : 30kg Kubikiribōchō 2.5D heavy cleave + HOSTILE PROJECTILE PARRY (+6 Blood-Iron) + Blood-Iron 3-tier dynamic forging (bleed/move-rend + radius +58% / swing speed +35% / Tier-3 heal). Quantity+1 adds reverse twin sweep.
 *   Lv.2 naruto-zabuza-mist      (zabuza-mist)      : 2.5D elliptical layered fog (alpha <= 0.20) slows foes & delays shots; stacks Silent Speed (-38% CD, +18% move speed) and unlocks blind-spot Silent Assassination backstab.
 *   Lv.3 naruto-zabuza-prison    (zabuza-prison)    : Translucent Water Clone holds hand-seal beside a 2.5D floating Water Prison orb (true stopped() on mobs, slow+vuln on bosses), freeing real Zabuza to move and shatter the sphere (180% burst + Water Clone splash + +45 Blood-Iron). Quantity+1 increases concurrent clone+prison pairs.
 *   Lv.4 naruto-zabuza-dragon    (zabuza-dragon)    : Single colossal multi-segment 2.5D leaping Water Dragon (real z-curve + moving shrunk ground shadow) piercing/knocking back enemy lines and erupting into a tall 2.5D vertical geyser. Quantity+1 adds twin dragons.
 *   Lv.5 naruto-zabuza-waterfall (zabuza-waterfall) : Tall 2.5D curling Great Waterfall tsunami wall sweeping across the arena, physically pushing scattered mobs into a tight line (bonus crush damage against walls or Water Prisons). Quantity+1 widens wall + adds follow-up surge.
 *   Lv.6 naruto-zabuza-demon     (zabuza-demon)     : Resource-driven Demon of the Hidden Mist awakening at Blood-Iron 100 (5.4-6.8s, kill-extend max +2s); blazing demonForm + 2.5D crimson cleave sweeps; ends in a 2.5D tilted crimson execute line & XP pull.
 */
(() => {
  'use strict';
  if (!window.G || !G.Combat || G.NarutoZabuza) return;

  const DEX = 30029;
  const ISO_Y = 0.60; // 2.5D oblique foreshortening factor for ground planes
  const MODES = new Set([
    'zabuza-cleave',
    'zabuza-mist',
    'zabuza-prison',
    'zabuza-dragon',
    'zabuza-waterfall',
    'zabuza-demon',
    'zabuza-triple',
  ]);
  const STATES = new WeakMap();
  const LIVE_STATES = new Set();
  const STOPPED = new WeakMap();
  const CONFUSED = new Map(); // enemy -> { x, y, changeAt, until, state }
  const DOUBLE_CHANCES = [0.22, 0.42, 0.62, 0.80];
  let forceDoubleCleave = null;
  let mistPuffSprites = null;

  // Pre-bake 3 asymmetric two-tone volumetric mist cloud textures (cool slate underbelly + bright silver top, zero hard edges).
  function getMistPuffs() {
    if (mistPuffSprites) return mistPuffSprites;
    const makeCanvas = (w, h, blobs) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      // Pass 1: cool slate-blue underbelly shadow shifted slightly downward for 3D cloud volume
      for (const [cx, cy, rx, ry, a] of blobs) {
        g.save();
        g.translate(cx + 3, cy + 7);
        g.scale(1, ry / rx);
        const sg = g.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        sg.addColorStop(0, `rgba(128,152,176,${Math.min(0.68, a * 0.62)})`);
        sg.addColorStop(0.55, `rgba(120,144,168,${Math.min(0.45, a * 0.34)})`);
        sg.addColorStop(1, 'rgba(112,136,160,0)');
        g.fillStyle = sg;
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      // Pass 2: luminous silver-white drifting mist crest on top
      for (const [cx, cy, rx, ry, a] of blobs) {
        g.save();
        g.translate(cx, cy);
        g.scale(1, ry / rx);
        const grad = g.createRadialGradient(0, -rx * 0.10, rx * 0.06, 0, 0, rx);
        grad.addColorStop(0, `rgba(244,250,255,${Math.min(0.88, a * 0.88)})`);
        grad.addColorStop(0.46, `rgba(210,228,242,${Math.min(0.62, a * 0.52)})`);
        grad.addColorStop(0.80, `rgba(176,198,218,${Math.min(0.28, a * 0.18)})`);
        grad.addColorStop(1, 'rgba(148,163,184,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      return c;
    };
    mistPuffSprites = [
      // Kind 0: wide flat ground mist bank (180x128)
      makeCanvas(180, 128, [
        [90, 66, 62, 36, 0.72], [48, 72, 42, 26, 0.62], [134, 70, 44, 27, 0.62],
        [70, 52, 36, 24, 0.56], [112, 54, 38, 26, 0.54], [30, 64, 26, 18, 0.42],
        [152, 60, 28, 18, 0.42], [86, 80, 46, 22, 0.48], [58, 78, 30, 18, 0.38], [122, 78, 32, 18, 0.40],
      ]),
      // Kind 1: billowing layered rolling cloud
      makeCanvas(180, 128, [
        [92, 62, 52, 38, 0.76], [60, 50, 38, 30, 0.64], [122, 52, 36, 28, 0.60],
        [44, 72, 34, 24, 0.56], [134, 72, 34, 24, 0.56], [84, 40, 32, 24, 0.50],
        [108, 78, 40, 24, 0.52], [72, 76, 34, 22, 0.48], [148, 64, 24, 18, 0.34],
      ]),
      // Kind 2: elongated wind-stretched mist wisp ribbon
      makeCanvas(180, 128, [
        [90, 64, 74, 20, 0.74], [42, 60, 42, 14, 0.58], [138, 66, 40, 13, 0.54],
        [66, 70, 48, 15, 0.48], [116, 58, 46, 15, 0.50], [24, 64, 24, 10, 0.38],
        [156, 62, 22, 10, 0.36], [90, 54, 44, 13, 0.42], [76, 74, 36, 10, 0.34],
        [124, 72, 32, 10, 0.34], [52, 54, 26, 9, 0.32],
      ]),
    ];
    return mistPuffSprites;
  }

  function ensureMistParticles(mz) {
    if (mz.groundPuffs && mz.windRibbons) return mz;
    const r = mz.r || 240;
    const windAng = mz.windAng != null ? mz.windAng : (-0.18 + (Math.random() - 0.5) * 0.45);
    mz.windAng = windAng;
    mz.wx = Math.cos(windAng);
    mz.wy = Math.sin(windAng);
    mz.groundPuffs = [];
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r * 0.88;
      mz.groundPuffs.push({
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d * ISO_Y,
        speed: 34 + Math.random() * 24,
        sx: (0.95 + Math.random() * 0.70) * (r / 240),
        sy: (0.80 + Math.random() * 0.56) * (r / 240),
        phase: Math.random() * Math.PI * 2,
        bobAmp: 3 + Math.random() * 5,
        kind: i % 2,
        alpha: 0.50 + Math.random() * 0.20,
      });
    }
    mz.airWisps = [];
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r * 0.92;
      mz.airWisps.push({
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d * ISO_Y,
        z: 14 + Math.random() * 34,
        speed: (40 + Math.random() * 32) * 1.5,
        sx: (1.05 + Math.random() * 0.92) * (r / 240),
        sy: (0.64 + Math.random() * 0.44) * (r / 240),
        phase: Math.random() * Math.PI * 2,
        alpha: 0.32 + Math.random() * 0.14,
      });
    }
    mz.windRibbons = [];
    for (let i = 0; i < 6; i++) {
      const lane = ((i + 0.5) / 6 - 0.5) * 2;
      mz.windRibbons.push({
        ox: (Math.random() - 0.5) * r * 1.1,
        oy: lane * r * ISO_Y * 0.78,
        z: 12 + (i % 3) * 14,
        len: (118 + Math.random() * 72) * (r / 240),
        amp: 9 + Math.random() * 10,
        speed: 58 + Math.random() * 36,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.78 + Math.random() * 0.22,
      });
    }
    mz.motes = [];
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r * 0.94;
      mz.motes.push({
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d * ISO_Y,
        z: 6 + Math.random() * 48,
        speed: 24 + Math.random() * 32,
        size: 1.5 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.45 + Math.random() * 0.30,
      });
    }
    mz.burstPuffs = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
      mz.burstPuffs.push({
        ang: a,
        dist: 18 + Math.random() * 14,
        speed: 165 + Math.random() * 95,
        scale: (0.78 + Math.random() * 0.48) * (r / 240),
        kind: i % 2,
      });
    }
    return mz;
  }

  const finite = (n, fb = 0) => (Number.isFinite(n) ? n : fb);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const angDiff = (a, b) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  const isBossEnemy = e => !!(e && (e.boss || e.legend || e.judge));
  const qtyPicks = p => Math.max(0, Math.floor(p?.quantityPicks ?? p?.quantityBonus ?? 0));
  const supports = m => !!(m && (MODES.has(m.digiMode) || (typeof m.id === 'string' && m.id.startsWith('naruto-zabuza'))));
  const moveByMode = (owner, mode) => owner?.moves?.find(m => m.digiMode === mode) || null;
  const isActorAlive = p => !!(p && !p.dead && p.hp > 0);
  const isWorldEnemy = e => !!(e && !e.dead && e.hp > 0 && G.EnemyMgr?.all?.().includes(e));

  function stateLegal(s) {
    if (!s || s.cleared || !isActorAlive(s.owner)) return false;
    if (s.owner === G.Game?.player) return G.Game.state === 'playing';
    return !!(G.SelfClones?.isActor?.(s.owner) && G.Game.state === 'playing');
  }

  function makeState(owner) {
    const s = {
      owner,
      clock: 0,
      cleared: false,
      moving: false,
      lastX: owner.x || 0,
      lastY: owner.y || 0,
      lastAim: 0,
      pose: null,
      // Resource gauges
      bloodIron: 0,
      bloodTier: 0,
      silentStacks: 0,
      silentDecayAt: 0,
      fogWalkDist: 0,
      lastBackstabAt: -99,
      lastHealAt: -99,
      lastParryTextAt: -99,
      lastHitSfxAt: -99,
      // Applied speed delta (restored cleanly on exit/clear)
      appliedSpdBonus: 0,
      // Demon Awakening
      demon: null, // { left, total, extUsed, killAccum, aim }
      lastDemonEnd: -99,
      // Timers
      cds: { cleave: 0.15, mist: 8.0, prison: 2.6, dragon: 3.6, waterfall: 4.8 },
      lastSfxAt: -99,
      // Active entities
      slashes: [],       // 2.5D sweeping blade + shadow arcs
      mists: [],         // { x, y, r, age, life, slowMul }
      prisons: [],       // { id, x, y, r, cloneX, cloneY, age, life, accumDmg, tickT, trapped:Set }
      cloneSplashes: [], // { x, y, r, age, life }
      dragons: [],       // 2.5D multi-segment leaping water dragons
      geysers: [],       // 2.5D vertical splash pillars on dragon landing
      waterfalls: [],    // 2.5D curling tsunami walls pushing enemies
      pendingWaves: [],  // queued follow-up waterfall surges
      pendingDoubleCleaves: [], // queued 2nd strikes from ninjaBladeDouble card
      pendingTripleCleaves: [], // queued 2nd/3rd strikes from naruto-zabuza-triple passive
      tripleCount: 0,
      parrySparks: [],   // metallic sparks when 30kg blade slices enemy shots
      bleeds: new Map(), // enemy -> { until, tickT, baseDmg, lastX, lastY, moveRendFactor }
      execLines: [],     // finisher crimson line visuals
      afterimages: [],   // mist dash silhouettes
      nextPrisonId: 1,
      // Telemetry for Design Differentiation HTML Report
      telemetry: {
        projectileCount: 0,
        cleaveCasts: 0,
        cleaveHits: 0,
        maxCleavedPerSwing: 0,
        parriedShots: 0,
        prisonSpawns: 0,
        prisonShatters: 0,
        manualPrisonShatters: 0,
        cloneSplashHits: 0,
        dragonCasts: 0,
        dragonHits: 0,
        waterfallCasts: 0,
        waterfallPushes: 0,
        demonActivations: 0,
        backstabs: 0,
        bleedTicks: 0,
        moveRendDmg: 0,
        doubleCleaves: 0,
        tripleTriggers: 0,
        tripleFinisherCasts: 0,
        confusedTicks: 0,
        maxCleaveRadius: 0,
        minCleaveCd: 99,
        engageDistSamples: [],
        timeInMist: 0,
        killsBeforeDemon: 0,
      },
      seenKills: owner.kills || 0,
    };
    STATES.set(owner, s);
    LIVE_STATES.add(s);
    return s;
  }

  function stateFor(owner) {
    if (!owner) return null;
    return STATES.get(owner) || null;
  }

  function ensureState(owner) {
    let s = STATES.get(owner);
    if (!s || s.cleared) s = makeState(owner);
    return s;
  }

  function playSfx(s, name = 'shot', minGap = 0.55) {
    const gap = Math.max(0.45, minGap);
    if (s.clock - s.lastSfxAt < gap) return;
    s.lastSfxAt = s.clock;
    try { G.Audio?.sfx?.(name); } catch (_) {}
  }

  function setSpdBonus(s, bonus) {
    const owner = s.owner;
    const prev = s.appliedSpdBonus || 0;
    const next = clamp(bonus, 0, 0.35);
    if (Math.abs(next - prev) < 1e-4) return;
    const ratio = (1 + next) / (1 + prev);
    owner.spdMul = finite(owner.spdMul, 1) * ratio;
    s.appliedSpdBonus = next;
  }

  function clearStoppedByState(s) {
    for (const pr of s.prisons) {
      for (const e of pr.trapped) {
        if (STOPPED.get(e) === pr.id) STOPPED.delete(e);
      }
    }
  }

  function clear(owner = null) {
    const list = owner ? (STATES.get(owner) ? [STATES.get(owner)] : []) : [...LIVE_STATES];
    for (const s of list) {
      if (!s) continue;
      setSpdBonus(s, 0);
      clearStoppedByState(s);
      s.slashes.length = 0;
      s.mists.length = 0;
      s.prisons.length = 0;
      s.cloneSplashes.length = 0;
      s.dragons.length = 0;
      s.geysers.length = 0;
      s.waterfalls.length = 0;
      s.pendingWaves.length = 0;
      s.pendingDoubleCleaves.length = 0;
      s.pendingTripleCleaves.length = 0;
      s.tripleCount = 0;
      s.parrySparks.length = 0;
      for (const [e, c] of CONFUSED) {
        if (c.state === s) CONFUSED.delete(e);
      }
      s.bleeds.clear();
      s.execLines.length = 0;
      s.afterimages.length = 0;
      s.demon = null;
      s.pose = null;
      s.bloodIron = 0;
      s.bloodTier = 0;
      s.silentStacks = 0;
      s.cleared = true;
      LIVE_STATES.delete(s);
      STATES.delete(s.owner);
    }
  }

  function isDemonActive(owner) {
    const s = STATES.get(owner);
    return !!(s && s.demon && s.demon.left > 0);
  }

  function activeFor(owner) {
    const s = STATES.get(owner);
    if (!s || !s.pose || s.pose.left <= 0) return null;
    return s.pose;
  }

  function stopped(enemy) {
    return !!(enemy && STOPPED.has(enemy));
  }

  function bloodTierFor(val) {
    if (val >= 85) return 3;
    if (val >= 55) return 2;
    if (val >= 25) return 1;
    return 0;
  }

  // Blood-Iron dynamic forging is now integrated right into Lv.1 Kubikiribōchō (canon: blood repairs the blade).
  function forgeBonuses(s) {
    const hasBlade = !!moveByMode(s.owner, 'zabuza-cleave');
    const tier = hasBlade ? s.bloodTier : 0;
    if (tier === 3) return { radius: 0.58, speed: 0.35, heal: 5, tier: 3 };
    if (tier === 2) return { radius: 0.38, speed: 0.22, heal: 0, tier: 2 };
    if (tier === 1) return { radius: 0.18, speed: 0.10, heal: 0, tier: 1 };
    return { radius: 0, speed: 0, heal: 0, tier: 0 };
  }

  function profile(owner, move) {
    const mode = typeof move === 'string' ? move : (move?.digiMode || 'zabuza-cleave');
    const lvl = clamp(Math.floor(move?.lvl || 1), 1, 5);
    const i = lvl - 1;
    const q = qtyPicks(owner);
    const s = STATES.get(owner);
    const fb = s ? forgeBonuses(s) : { radius: 0, speed: 0, heal: 0, tier: 0 };
    const mistBonus = s ? s.silentStacks * 0.038 : 0;
    const demon = !!(s && s.demon && s.demon.left > 0);

    if (mode === 'zabuza-cleave') {
      const baseRadius = [122, 134, 146, 158, 172][i];
      const arcDeg = [160, 178, 195, 212, 232][i];
      const baseCd = [4.40, 4.10, 3.80, 3.50, 3.20][i];
      const baseDmg = [105, 130, 160, 195, 236][i];
      const arcs = clamp(1 + (q >= 1 ? 1 : 0) + (q >= 3 ? 1 : 0), 1, 3);
      const secWidthMul = q >= 2 ? 1 + Math.min(0.45, (q - 1) * 0.12) : 0.85;
      const radius = Math.round(baseRadius * (1 + fb.radius) * (demon ? 1.55 : 1));
      const cd = Math.max(1.35, baseCd * clamp(owner?.cdMul ?? 1, 0.35, 1.5) * (1 - mistBonus) * (1 - fb.speed) * (demon ? 0.65 : 1));
      const dmg = Math.round(baseDmg * (demon ? 1.32 : 1));
      return {
        baseRadius, radius, arcDeg, arcRad: (arcDeg * Math.PI) / 180, cd, dmg, arcs, secWidthMul, knock: 85,
        forgeTier: fb.tier,
        bleedDur: [4.0, 4.4, 4.8, 5.2, 5.6][i],
        bleedTickDmg: [12, 17, 23, 30, 38][i],
        moveRendFactor: [0.36, 0.48, 0.62, 0.78, 0.96][i],
      };
    }
    if (mode === 'zabuza-triple') {
      return {
        everyN: [10, 8, 6, 4, 2][i],
        hit2Mul: [0.85, 0.90, 0.95, 1.00, 1.05][i],
        hit3Mul: [1.25, 1.32, 1.40, 1.48, 1.58][i],
        hit3RadiusMul: 1.18,
      };
    }
    if (mode === 'zabuza-mist') {
      return {
        radius: [240, 260, 280, 300, 325][i],
        life: [5.5, 6.0, 6.5, 7.0, 7.5][i],
        cd: [26, 24, 22, 20, 18][i],
        maxZones: 1,
        backstabDmg: [135, 172, 216, 268, 330][i],
        slowMul: [0.68, 0.64, 0.60, 0.56, 0.52][i],
      };
    }
    if (mode === 'zabuza-prison') {
      return {
        count: clamp(1 + Math.floor((q + 1) / 2), 1, 3),
        radius: [82, 88, 94, 100, 108][i],
        life: [3.8, 4.0, 4.2, 4.4, 4.7][i],
        cd: [9.6, 8.9, 8.2, 7.5, 6.9][i],
        tickDmg: [16, 22, 30, 39, 50][i],
        baseBurst: [160, 205, 260, 330, 410][i],
        manualMul: 1.80,
      };
    }
    if (mode === 'zabuza-dragon') {
      return {
        count: clamp(1 + Math.floor((q + 1) / 2), 1, 3),
        distance: [320, 345, 365, 385, 410][i],
        dur: 0.78,
        hitR: [48, 52, 56, 60, 64][i],
        geyserR: [95, 104, 112, 120, 130][i],
        cd: [8.6, 8.0, 7.4, 6.8, 6.2][i],
        sweepDmg: [108, 134, 164, 198, 238][i],
        geyserDmg: [145, 180, 222, 270, 326][i],
        knock: 165,
      };
    }
    if (mode === 'zabuza-waterfall') {
      return {
        waves: q >= 1 ? 2 : 1,
        width: Math.round([190, 205, 220, 235, 250][i] * (q >= 2 ? 1 + Math.min(0.4, (q - 1) * 0.14) : q >= 1 ? 1.2 : 1)),
        distance: [320, 340, 355, 370, 390][i],
        speed: 260,
        cd: [10.2, 9.5, 8.8, 8.1, 7.4][i],
        dmg: [120, 148, 180, 218, 262][i],
        pushSpeed: 215,
      };
    }
    // zabuza-demon
    return {
      dur: [5.4, 5.8, 6.2, 6.6, 6.8][i],
      extCap: 2.0,
      cooldown: [14.5, 13.4, 12.2, 11.0, 9.8][i],
      finisherDmg: [235, 295, 370, 455, 560][i],
      finisherWidth: [350, 380, 410, 440, 475][i],
      execMobFrac: [0.20, 0.22, 0.24, 0.26, 0.28][i],
      execBossFrac: [0.045, 0.05, 0.055, 0.06, 0.065][i],
    };
  }

  function addBloodIron(s, amount) {
    if (!amount || amount <= 0) return;
    if (!moveByMode(s.owner, 'zabuza-cleave') && !moveByMode(s.owner, 'zabuza-demon')) return;
    s.bloodIron = clamp(s.bloodIron + amount, 0, 100);
    s.bloodTier = bloodTierFor(s.bloodIron);
  }

  function isInMist(s, x, y) {
    for (const mz of s.mists) {
      if (dist(x, y, mz.x, mz.y) <= mz.r) return true;
    }
    return false;
  }

  function pickPriorityTarget(s, maxRange = 280, requireMist = false) {
    const owner = s.owner;
    let best = null, bestScore = -1;
    for (const e of G.EnemyMgr.queryCircle(owner.x, owner.y, maxRange)) {
      if (!isWorldEnemy(e)) continue;
      if (requireMist && !isInMist(s, e.x, e.y)) continue;
      const d = dist(owner.x, owner.y, e.x, e.y);
      const sc = (isBossEnemy(e) ? 350 : 0) + (e.elite ? 80 : 0) + Math.max(0, maxRange - d);
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return best;
  }

  function findDensestCenter(owner, maxRange, clusterR) {
    const cands = G.EnemyMgr.queryCircle(owner.x, owner.y, maxRange).filter(isWorldEnemy);
    if (!cands.length) return { x: owner.x + Math.cos(0) * 115, y: owner.y };
    let best = cands[0], bestScore = -1;
    for (const e of cands) {
      let sc = isBossEnemy(e) ? 4.5 : 1;
      for (const o of cands) {
        if (o !== e && dist(e.x, e.y, o.x, o.y) <= clusterR) sc += isBossEnemy(o) ? 2.5 : 1;
      }
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return { x: best.x, y: best.y };
  }

  function deal(s, enemy, rawDmg, opts = {}) {
    if (!stateLegal(s) || !isWorldEnemy(enemy)) return 0;
    const owner = s.owner;
    const boss = isBossEnemy(enemy);
    const moveId = opts.moveId || 'naruto-zabuza';
    const isSecondary = !!opts.secondary;
    const atkMul = finite(owner.atkMul, 1);
    const bossScale = opts.bossMul ?? (moveId === 'naruto-zabuza-demon' ? 0.28 : moveId === 'naruto-zabuza-prison' ? 0.38 : 0.44);
    const prisonVuln = (!boss ? 1 : isTrappedInPrison(s, enemy) ? 1.18 : 1);
    let dmg = Math.max(1, rawDmg * atkMul * (boss ? bossScale : 1) * prisonVuln);
    if (boss && !opts.execute && enemy.maxHp > 0) dmg = Math.min(dmg, enemy.maxHp * 0.22);
    const color = opts.color || (s.demon ? '#ff4d6d' : '#f1f5f9');
    const knock = opts.knock ?? 0;
    const ox = opts.ox ?? owner.x;
    const oy = opts.oy ?? owner.y;
    const exec = () => {
      const audio = G.Audio;
      const prevSfx = audio?.sfx;
      const muteHit = !!(prevSfx && (s.clock - s.lastHitSfxAt < 0.14));
      if (prevSfx && !muteHit) s.lastHitSfxAt = s.clock;
      if (muteHit) {
        audio.sfx = function (name) {
          if (name === 'hit') return;
          return prevSfx.apply(this, arguments);
        };
      }
      try {
        const beforeHp = enemy.hp;
        enemy.hurt(dmg, color, enemy.x - ox, enemy.y - oy, knock, opts.elem || 'water', owner, moveId);
        return Math.max(0, beforeHp - Math.max(0, enemy.hp));
      } finally {
        if (muteHit) audio.sfx = prevSfx;
      }
    };
    if (isSecondary && G.DamageSplash?.withSecondary) {
      return G.DamageSplash.withSecondary(exec);
    }
    return exec();
  }

  function isTrappedInPrison(s, enemy) {
    for (const pr of s.prisons) {
      if (pr.trapped.has(enemy) || dist(pr.x, pr.y, enemy.x, enemy.y) <= pr.r) return true;
    }
    return false;
  }

  function applyBleed(s, enemy) {
    const m = moveByMode(s.owner, 'zabuza-cleave');
    if (!m || !isWorldEnemy(enemy)) return;
    const pf = profile(s.owner, m);
    const prev = s.bleeds.get(enemy);
    s.bleeds.set(enemy, {
      until: s.clock + pf.bleedDur,
      tickT: prev ? prev.tickT : 0.45,
      baseDmg: pf.bleedTickDmg,
      moveRendFactor: pf.moveRendFactor,
      lastX: enemy.x,
      lastY: enemy.y,
    });
  }

  // 30kg Heavy Blade Parry: physically slice apart incoming hostile projectiles inside the cleave arc.
  function parryHostileProjectiles(s, owner, aim, radius, arcRad) {
    const list = G.Projectiles?.all?.();
    if (!list || !list.length) return 0;
    const half = arcRad * 0.5;
    let count = 0;
    for (const p of [...list]) {
      if (!p || p.friendly || p.orb || p.interceptable === false) continue;
      const d = dist(owner.x, owner.y, p.x, p.y);
      if (d > radius + (p.r || 6) + 12) continue;
      const ang = Math.atan2(p.y - owner.y, p.x - owner.x);
      if (d > 36 && Math.abs(angDiff(ang, aim)) > half + 0.25) continue;
      G.Projectiles.remove(p);
      count++;
      s.telemetry.parriedShots++;
      addBloodIron(s, 6);
      s.parrySparks.push({ x: p.x, y: p.y, age: 0, life: 0.28, ang });
      if (s.parrySparks.length > 18) s.parrySparks.shift();
    }
    if (count > 0 && s.clock - s.lastParryTextAt >= 1.2) {
      s.lastParryTextAt = s.clock;
      G.FX?.dmgText?.(owner.x, owner.y - 44, '格擋！', '#e2e8f0', true);
      playSfx(s, 'hit', 0.28);
    }
    return count;
  }

  function shatterPrison(s, pr, manual) {
    const idx = s.prisons.indexOf(pr);
    if (idx < 0) return;
    s.prisons.splice(idx, 1);
    for (const e of pr.trapped) {
      if (STOPPED.get(e) === pr.id) STOPPED.delete(e);
    }
    pr.trapped.clear();
    if (!stateLegal(s)) return;

    const m = moveByMode(s.owner, 'zabuza-prison');
    const pf = profile(s.owner, m);
    const blastR = pr.r * (manual ? 1.68 : 1.15);
    const dmg = (pf.baseBurst + pr.accumDmg * 0.45) * (manual ? pf.manualMul : 1.0);
    s.telemetry.prisonShatters++;
    if (manual) {
      s.telemetry.manualPrisonShatters++;
      addBloodIron(s, 45);
      G.FX?.dmgText?.(pr.x, pr.y - 42, '破牢斬！+45血鐵', '#38bdf8', true);
    }
    G.FX?.ring?.(pr.x, pr.y, pr.r * 0.3, blastR, manual ? '#ff4d6d' : '#38bdf8', 0.48, manual ? 6 : 4);
    G.FX?.burst?.(pr.x, pr.y, manual ? '#fb7185' : '#7dd3fc', manual ? 22 : 12, 220);
    playSfx(s, 'break', 0.28);
    G.Camera?.kick?.(manual ? 0.42 : 0.20);

    const targets = [...G.EnemyMgr.queryCircle(pr.x, pr.y, blastR)];
    for (const e of targets) {
      if (!stateLegal(s)) break;
      if (!isWorldEnemy(e)) continue;
      deal(s, e, dmg, {
        moveId: 'naruto-zabuza-prison',
        secondary: true,
        color: manual ? '#38bdf8' : '#7dd3fc',
        knock: 110,
        ox: pr.x,
        oy: pr.y,
        bossMul: manual ? 0.46 : 0.30,
      });
    }

    // Canon synergy: when the prison shatters manually, the Water Clone holding the seal bursts into a hydro splash!
    if (manual && stateLegal(s)) {
      const splashR = 92;
      s.cloneSplashes.push({ x: pr.cloneX, y: pr.cloneY, r: splashR, age: 0, life: 0.36 });
      const splashTargets = [...G.EnemyMgr.queryCircle(pr.cloneX, pr.cloneY, splashR)];
      for (const e of splashTargets) {
        if (!stateLegal(s)) break;
        if (!isWorldEnemy(e)) continue;
        const lost = deal(s, e, dmg * 0.55, {
          moveId: 'naruto-zabuza-prison',
          secondary: true,
          color: '#bae6fd',
          knock: 95,
          ox: pr.cloneX,
          oy: pr.cloneY,
          bossMul: 0.34,
        });
        if (lost > 0 || e.dead) s.telemetry.cloneSplashHits++;
      }
    }
  }

  function performCleaveArc(s, aim, radius, arcRad, dmg, knock, isPrimary, moveId = 'naruto-zabuza', slashMeta = null) {
    if (!stateLegal(s)) return 0;
    const owner = s.owner;
    const half = arcRad * 0.5;
    s.slashes.push({
      x: owner.x,
      y: owner.y,
      aim,
      radius,
      arcRad,
      age: 0,
      life: s.demon ? 0.42 : 0.38,
      demon: !!s.demon,
      tier: s.bloodTier,
      primary: isPrimary,
      spinFull: !!(s.demon || arcRad >= Math.PI * 1.45 || (slashMeta && slashMeta.forceSpinFull)),
      reverse: !!(slashMeta && slashMeta.reverse),
      comboHit: (slashMeta && slashMeta.comboHit) || 1,
    });
    if (s.slashes.length > 10) s.slashes.shift();

    // 30kg Heavy Blade Parry against hostile projectiles!
    parryHostileProjectiles(s, owner, aim, radius, arcRad);

    // Spatial interaction: sweeping through any active Water Prison sphere shatters it!
    for (const pr of [...s.prisons]) {
      if (!stateLegal(s)) return 0;
      if (pr.age < 0.35) continue;
      const d = dist(owner.x, owner.y, pr.x, pr.y);
      if (d <= radius + pr.r * 0.72) {
        const ang = Math.atan2(pr.y - owner.y, pr.x - owner.x);
        if (Math.abs(angDiff(ang, aim)) <= half + 0.38 || d < pr.r * 0.9) {
          shatterPrison(s, pr, true);
        }
      }
    }

    const targets = [...G.EnemyMgr.queryCircle(owner.x, owner.y, radius + 24)];
    let hitCount = 0;
    for (const e of targets) {
      if (!stateLegal(s)) break;
      if (!isWorldEnemy(e)) continue;
      const d = dist(owner.x, owner.y, e.x, e.y);
      if (d > radius + (e.r || 12)) continue;
      const ang = Math.atan2(e.y - owner.y, e.x - owner.x);
      if (d > 26 && Math.abs(angDiff(ang, aim)) > half) continue;

      const wasBleeding = s.bleeds.has(e);
      const lost = deal(s, e, dmg, {
        moveId,
        secondary: !isPrimary,
        color: s.demon ? '#ff4d6d' : (wasBleeding ? '#fca5a5' : '#e2e8f0'),
        knock,
        ox: owner.x,
        oy: owner.y,
        bossMul: moveId === 'naruto-zabuza-demon' ? 0.46 : moveId === 'naruto-zabuza-triple' ? 0.62 : 0.68,
      });
      if (lost > 0 || e.dead) {
        hitCount++;
        s.telemetry.cleaveHits++;
        if (d > 0) {
          s.telemetry.engageDistSamples.push(Math.round(d));
          if (s.telemetry.engageDistSamples.length > 400) s.telemetry.engageDistSamples.shift();
        }
        applyBleed(s, e);
        addBloodIron(s, e.dead ? 6.5 : (wasBleeding ? 3.0 : 2.1));
      }
    }
    if (hitCount > s.telemetry.maxCleavedPerSwing) s.telemetry.maxCleavedPerSwing = hitCount;
    return hitCount;
  }

  function castCleave(s, move, opts = null) {
    if (!stateLegal(s)) return false;
    const owner = s.owner;
    const isDouble = !!(opts && opts.isDouble);
    const tripleStep = (opts && opts.tripleStep) || 0;
    const isFollowup = isDouble || tripleStep >= 2;
    const pf = profile(owner, move);
    const tpf = opts?.tripleMove ? profile(owner, opts.tripleMove) : null;
    const target = pickPriorityTarget(s, pf.radius + 90, false);
    const aim = target
      ? Math.atan2(target.y - owner.y, target.x - owner.x)
      : (owner.walking && Math.hypot(owner._vx || 0, owner._vy || 0) > 10 ? Math.atan2(owner._vy, owner._vx) : s.lastAim);
    s.lastAim = aim;
    s.pose = { kind: s.demon ? 'demon' : 'cleaveSwing', aim, left: s.demon ? 0.30 : (tripleStep === 3 ? 0.32 : 0.26), age: 0 };
    if (!isFollowup) {
      s.cds.cleave = pf.cd;
    } else if (isDouble) {
      s.telemetry.doubleCleaves++;
      G.FX?.ring?.(owner.x, owner.y - 12, 24, pf.radius * 0.72, '#fde047', 0.24, 3);
      G.FX?.dmgText?.(owner.x, owner.y - 48, '忍刀連擊！', '#fde047', false);
    } else if (tripleStep === 2) {
      G.FX?.ring?.(owner.x, owner.y - 12, 20, pf.radius * 0.72, '#fde047', 0.22, 3);
    } else if (tripleStep === 3) {
      s.telemetry.tripleFinisherCasts++;
      G.Camera?.kick?.(0.32);
      G.FX?.ring?.(owner.x, owner.y - 12, 28, pf.radius * 1.05, '#fb923c', 0.34, 4);
      G.FX?.dmgText?.(owner.x, owner.y - 54, '三連斬！', '#fb923c', false);
    }
    s.telemetry.cleaveCasts++;
    s.telemetry.maxCleaveRadius = Math.max(s.telemetry.maxCleaveRadius, pf.radius);
    s.telemetry.minCleaveCd = Math.min(s.telemetry.minCleaveCd, pf.cd);

    playSfx(s, isFollowup ? 'break' : (s.demon ? 'break' : 'hit'), tripleStep === 3 ? 0.30 : (isFollowup ? 0.24 : 0.34));

    const swingMoveId = tripleStep >= 2 ? 'naruto-zabuza-triple' : (s.demon ? 'naruto-zabuza-demon' : 'naruto-zabuza');
    const hitMul = tripleStep === 3 ? (tpf?.hit3Mul || 1.25) : tripleStep === 2 ? (tpf?.hit2Mul || 0.85) : isDouble ? 0.85 : 1.0;
    const effRadius = tripleStep === 3 ? Math.round(pf.radius * (tpf?.hit3RadiusMul || 1.18)) : pf.radius;
    const effArc = tripleStep === 3 ? Math.PI * 2.0 : pf.arcRad;
    const slashMeta = tripleStep === 3
      ? { reverse: false, comboHit: 3, forceSpinFull: true }
      : (tripleStep === 2 || isDouble)
        ? { reverse: true, comboHit: 2 }
        : { reverse: false, comboHit: 1 };
    const primaryHits = performCleaveArc(s, aim, effRadius, effArc, pf.dmg * hitMul, pf.knock, true, swingMoveId, slashMeta);
    if (pf.arcs >= 2 && stateLegal(s)) {
      performCleaveArc(s, aim + Math.PI, Math.round(effRadius * 0.92), effArc * pf.secWidthMul, pf.dmg * 0.72 * hitMul, pf.knock * 0.85, false, swingMoveId, slashMeta);
    }
    if (pf.arcs >= 3 && stateLegal(s)) {
      performCleaveArc(s, aim + Math.PI * 0.5, Math.round(effRadius * 0.86), effArc * 0.78, pf.dmg * 0.65 * hitMul, pf.knock * 0.7, false, swingMoveId, slashMeta);
    }

    if (!isFollowup && stateLegal(s)) {
      let triggeredTriple = false;
      const tripleMove = moveByMode(owner, 'zabuza-triple');
      if (tripleMove) {
        const tp = profile(owner, tripleMove);
        s.tripleCount++;
        if (s.tripleCount >= tp.everyN) {
          s.tripleCount = 0;
          s.telemetry.tripleTriggers++;
          triggeredTriple = true;
          s.pendingTripleCleaves.push(
            { at: s.clock + 0.22, step: 2, move, tripleMove },
            { at: s.clock + 0.44, step: 3, move, tripleMove }
          );
          if (s.pendingTripleCleaves.length > 6) s.pendingTripleCleaves.splice(0, s.pendingTripleCleaves.length - 6);
        }
      }
      if (!triggeredTriple) {
        const picks = Math.min(4, Math.floor(owner.ninjaBladeDoublePicks || 0));
        if (picks > 0) {
          const chance = DOUBLE_CHANCES[picks - 1];
          const triggered = forceDoubleCleave != null ? !!forceDoubleCleave : Math.random() < chance;
          if (triggered) {
            s.pendingDoubleCleaves.push({ at: s.clock + 0.26, move });
            if (s.pendingDoubleCleaves.length > 4) s.pendingDoubleCleaves.shift();
          }
        }
      }
    }

    // Tier-III Blood-Iron lifesteal reward on heavy cleave hit (throttled)
    const fb = forgeBonuses(s);
    if (primaryHits > 0 && fb.heal > 0 && s.clock - s.lastHealAt >= 0.60) {
      s.lastHealAt = s.clock;
      owner.heal(fb.heal + (s.demon ? 3 : 0));
    }
    if (primaryHits > 0 && isInMist(s, owner.x, owner.y)) {
      s.silentStacks = Math.min(10, s.silentStacks + 1);
      s.silentDecayAt = s.clock + 3.5;
    }
    return true;
  }

  function castMist(s, move) {
    if (!stateLegal(s)) return false;
    const owner = s.owner;
    const pf = profile(owner, move);
    s.cds.mist = Math.max(13, pf.cd * clamp(owner.cdMul ?? 1, 0.65, 1.4));
    s.mists.length = 0;
    s.mists.push(ensureMistParticles({ x: owner.x, y: owner.y, r: pf.radius, age: 0, life: pf.life, slowMul: pf.slowMul }));
    G.FX?.dmgText?.(owner.x, owner.y - 52, '霧隱之術', '#cbd5e1', false);
    playSfx(s, 'select', 0.34);
    return true;
  }

  function findMistForPoint(x, y) {
    for (const s of LIVE_STATES) {
      if (s.cleared) continue;
      for (const mz of s.mists) {
        const dx = x - mz.x;
        const dy = (y - mz.y) / ISO_Y;
        if (dx * dx + dy * dy <= mz.r * mz.r) return { state: s, mist: mz };
      }
    }
    return null;
  }

  // Hidden Mist confusion: normal mobs inside fog lose sight of Zabuza and wander/shoot at bogus mist points.
  function targetForEnemies(enemy, pl) {
    if (!enemy || enemy.dead || enemy.friendly || isBossEnemy(enemy)) return pl;
    const hit = findMistForPoint(enemy.x, enemy.y);
    if (!hit) {
      const prev = CONFUSED.get(enemy);
      if (prev && prev.state && prev.state.clock > prev.until) CONFUSED.delete(enemy);
      return pl;
    }
    const { state: s, mist: mz } = hit;
    let c = CONFUSED.get(enemy);
    if (!c || c.state !== s || s.clock >= c.changeAt) {
      const away = pl ? Math.atan2(enemy.y - pl.y, enemy.x - pl.x) : Math.random() * Math.PI * 2;
      let tx = mz.x;
      let ty = mz.y;
      const nearby = G.EnemyMgr?.queryCircle?.(enemy.x, enemy.y, 175) || [];
      const others = [];
      for (const o of nearby) {
        if (o && o !== enemy && !o.dead && o.hp > 0) others.push(o);
      }
      if (others.length && Math.random() < 0.35) {
        const pick = others[Math.floor(Math.random() * others.length)];
        tx = pick.x;
        ty = pick.y;
      } else {
        const ang = away + (Math.random() - 0.5) * 2.7;
        const r = 95 + Math.random() * 80;
        tx = enemy.x + Math.cos(ang) * r;
        ty = enemy.y + Math.sin(ang) * r * ISO_Y;
      }
      c = {
        x: tx,
        y: ty,
        changeAt: s.clock + 0.95 + Math.random() * 0.70,
        until: s.clock + 0.35,
        state: s,
      };
      CONFUSED.set(enemy, c);
    } else {
      c.until = s.clock + 0.35;
    }
    return { x: c.x, y: c.y, r: 14, _vx: 0, _vy: 0, mistPhantom: true };
  }

  function castPrison(s, move) {
    if (!stateLegal(s)) return false;
    const owner = s.owner;
    const pf = profile(owner, move);
    const liveEnemies = G.EnemyMgr.queryCircle(owner.x, owner.y, 380).filter(isWorldEnemy);
    if (!liveEnemies.length) {
      s.cds.prison = 0.6;
      return false;
    }
    s.cds.prison = pf.cd * clamp(owner.cdMul ?? 1, 0.45, 1.4);
    s.pose = { kind: 'prison', aim: s.lastAim, left: 0.22, age: 0 };
    const usedCenters = [];
    for (let k = 0; k < pf.count; k++) {
      let c = findDensestCenter(owner, 340, pf.radius);
      if (k > 0) {
        let alt = null;
        for (const e of liveEnemies) {
          if (usedCenters.every(u => dist(e.x, e.y, u.x, u.y) > pf.radius * 1.15)) { alt = { x: e.x, y: e.y }; break; }
        }
        if (alt) c = alt;
        else c = { x: c.x + Math.cos(k * 2.1) * 90, y: c.y + Math.sin(k * 2.1) * 90 };
      }
      usedCenters.push(c);
      // Place translucent Water Clone beside the sphere to hold hand-seals so real Zabuza stays mobile!
      const side = owner.x < c.x ? -1 : 1;
      let cx = c.x + side * (pf.radius * 0.68);
      let cy = c.y + 8;
      if (G.World?.isWall?.(cx, cy)) {
        cx = c.x - side * (pf.radius * 0.68);
        if (G.World?.isWall?.(cx, cy)) cx = c.x + side * (pf.radius * 0.45);
      }
      const pr = {
        id: s.nextPrisonId++,
        x: c.x,
        y: c.y,
        r: pf.radius,
        cloneX: cx,
        cloneY: cy,
        age: 0,
        life: pf.life,
        accumDmg: 0,
        tickT: 0.35,
        trapped: new Set(),
      };
      for (const e of G.EnemyMgr.queryCircle(pr.x, pr.y, pr.r)) {
        if (!isWorldEnemy(e) || isBossEnemy(e)) continue;
        if (!STOPPED.has(e)) {
          STOPPED.set(e, pr.id);
          pr.trapped.add(e);
        }
      }
      s.prisons.push(pr);
      s.telemetry.prisonSpawns++;
    }
    playSfx(s, 'select', 0.34);
    return true;
  }

  // Lv.4 Water Release: Water Dragon Bullet (single colossal 2.5D leaping multi-segment dragon, zero bullet spam!)
  function castDragon(s, move) {
    if (!stateLegal(s)) return false;
    const owner = s.owner;
    const pf = profile(owner, move);
    const liveEnemies = G.EnemyMgr.queryCircle(owner.x, owner.y, 400).filter(isWorldEnemy);
    if (!liveEnemies.length) {
      s.cds.dragon = 0.6;
      return false;
    }
    s.cds.dragon = pf.cd * clamp(owner.cdMul ?? 1, 0.45, 1.4);
    const target = findDensestCenter(owner, 380, 110);
    const baseAng = Math.atan2(target.y - owner.y, target.x - owner.x);
    s.lastAim = baseAng;
    s.pose = { kind: 'cleaveWindup', aim: baseAng, left: 0.24, age: 0 };

    const angles = pf.count === 1 ? [baseAng] : pf.count === 2 ? [baseAng - 0.26, baseAng + 0.26] : [baseAng - 0.36, baseAng, baseAng + 0.36];
    for (let idx = 0; idx < angles.length; idx++) {
      const ang = angles[idx];
      const sx = owner.x + Math.cos(ang) * 24;
      const sy = owner.y + Math.sin(ang) * 24;
      const tx = sx + Math.cos(ang) * pf.distance;
      const ty = sy + Math.sin(ang) * pf.distance;
      s.dragons.push({
        sx, sy, tx, ty, ang,
        curveSign: idx % 2 === 0 ? 1 : -1,
        age: 0,
        dur: pf.dur,
        hitR: pf.hitR,
        geyserR: pf.geyserR,
        sweepDmg: pf.sweepDmg,
        geyserDmg: pf.geyserDmg,
        knock: pf.knock,
        checkT: 0,
        hitCounts: new Map(), // max 2 suppression hits per enemy per dragon
      });
    }
    s.telemetry.dragonCasts++;
    playSfx(s, 'boss', 0.34);
    return true;
  }

  function dragonPointAt(dr, u) {
    const cu = clamp(u, 0, 1);
    const px = -Math.sin(dr.ang), py = Math.cos(dr.ang);
    const sway = Math.sin(cu * Math.PI * 2.2) * 32 * dr.curveSign * Math.sin(cu * Math.PI);
    const x = dr.sx + (dr.tx - dr.sx) * cu + px * sway;
    const y = dr.sy + (dr.ty - dr.sy) * cu + py * sway;
    const z = 12 + Math.sin(cu * Math.PI) * 62 + Math.sin(cu * 9 - dr.age * 14) * 9;
    return { x, y, z };
  }

  function spawnWaterfallWave(s, originX, originY, ang, pf) {
    s.waterfalls.push({
      ox: originX,
      oy: originY,
      x: originX,
      y: originY,
      ang,
      cos: Math.cos(ang),
      sin: Math.sin(ang),
      width: pf.width,
      dist: 0,
      maxDist: pf.distance,
      speed: pf.speed,
      pushSpeed: pf.pushSpeed,
      dmg: pf.dmg,
      hitCd: new Map(), // enemy -> nextAllowedHitClock
      crushDone: new Set(),
      age: 0,
    });
  }

  // Lv.5 Water Release: Great Waterfall (tall 2.5D curling tsunami wall that physically pushes mobs into a dense line!)
  function castWaterfall(s, move) {
    if (!stateLegal(s)) return false;
    const owner = s.owner;
    const pf = profile(owner, move);
    const target = findDensestCenter(owner, 380, 125);
    const ang = Math.atan2(target.y - owner.y, target.x - owner.x);
    s.lastAim = ang;
    s.cds.waterfall = pf.cd * clamp(owner.cdMul ?? 1, 0.45, 1.4);
    const ox = owner.x + Math.cos(ang) * 28;
    const oy = owner.y + Math.sin(ang) * 28;
    spawnWaterfallWave(s, ox, oy, ang, pf);
    if (pf.waves >= 2) {
      s.pendingWaves.push({ at: s.clock + 0.28, ox, oy, ang, pf });
    }
    s.telemetry.waterfallCasts++;
    playSfx(s, 'break', 0.34);
    G.Camera?.kick?.(0.32);
    return true;
  }

  function startDemon(s, move) {
    if (!stateLegal(s) || s.demon) return false;
    const pf = profile(s.owner, move);
    s.bloodIron = 0;
    s.bloodTier = 0;
    s.demon = {
      left: pf.dur,
      total: pf.dur,
      extUsed: 0,
      killAccum: 0,
      aim: s.lastAim,
    };
    s.telemetry.demonActivations++;
    s.pose = { kind: 'demon', aim: s.lastAim, left: 0.35, age: 0 };
    G.FX?.ring?.(s.owner.x, s.owner.y, 16, 175, '#ff3b5c', 0.6, 5);
    G.FX?.dmgText?.(s.owner.x, s.owner.y - 56, '霧隱鬼人！', '#ff4d6d', true);
    G.Camera?.kick?.(0.45);
    playSfx(s, 'boss', 0.35);
    return true;
  }

  function finishDemon(s) {
    const d = s.demon;
    s.demon = null;
    s.lastDemonEnd = s.clock;
    if (!d || !stateLegal(s)) return;
    const move = moveByMode(s.owner, 'zabuza-demon');
    if (!move) return;
    const pf = profile(s.owner, move);
    const owner = s.owner;
    const target = pickPriorityTarget(s, pf.finisherWidth, false);
    const aim = target ? Math.atan2(target.y - owner.y, target.x - owner.x) : s.lastAim;
    const halfW = pf.finisherWidth * 0.5;
    const bandH = 62;

    s.execLines.push({ x: owner.x, y: owner.y, aim, halfW, bandH, age: 0, life: 0.48 });
    G.Camera?.kick?.(0.6);
    playSfx(s, 'break', 0.28);
    G.FX?.dmgText?.(owner.x, owner.y - 46, '修羅一文字', '#ff2e55', true);

    const cos = Math.cos(aim), sin = Math.sin(aim);
    const targets = [...G.EnemyMgr.queryCircle(owner.x, owner.y, halfW + 40)];
    for (const e of targets) {
      if (!stateLegal(s)) break;
      if (!isWorldEnemy(e)) continue;
      const dx = e.x - owner.x, dy = e.y - owner.y;
      const along = dx * cos + dy * sin;
      const perp = Math.abs(-dx * sin + dy * cos);
      if (Math.abs(along) > halfW || perp > bandH + (e.r || 12)) continue;
      const boss = isBossEnemy(e);
      const frac = e.maxHp > 0 ? e.hp / e.maxHp : 1;
      if ((boss && frac <= pf.execBossFrac) || (!boss && frac <= pf.execMobFrac)) {
        deal(s, e, e.hp + 10, { moveId: 'naruto-zabuza-demon', secondary: true, color: '#ff2e55', knock: 0, bossMul: 1, execute: true });
      } else {
        deal(s, e, pf.finisherDmg, { moveId: 'naruto-zabuza-demon', secondary: true, color: '#ff4d6d', knock: 120, bossMul: 0.26 });
      }
    }
    G.Pickups?.pullAll?.();
  }

  // Mist Silent Assassination: spawn a mist afterimage behind the target instead of teleporting the real player!
  function tryMistBackstab(s) {
    const move = moveByMode(s.owner, 'zabuza-mist');
    if (!move || s.fogWalkDist < 220 || s.clock - s.lastBackstabAt < 2.2) return;
    const target = pickPriorityTarget(s, 300, true);
    if (!target) return;
    s.fogWalkDist = 0;
    s.lastBackstabAt = s.clock;
    s.telemetry.backstabs++;

    const owner = s.owner;
    const ang = Math.atan2(target.y - owner.y, target.x - owner.x);
    let destX = target.x + Math.cos(ang) * 32;
    let destY = target.y + Math.sin(ang) * 32;
    if (G.World?.isWall?.(destX, destY)) {
      destX = target.x;
      destY = target.y;
    }
    const backAim = Math.atan2(target.y - destY, target.x - destX);
    const radius = 118;
    const arcRad = Math.PI * 0.95;
    s.afterimages.push({ x: destX, y: destY, aim: backAim, age: 0, life: 0.42, backstab: true, radius });
    const pf = profile(owner, move);

    // Trigger Water Prison manual shatter if the mist afterimage strikes through an active sphere
    for (const pr of [...s.prisons]) {
      if (!stateLegal(s)) return;
      if (pr.age < 0.35) continue;
      if (dist(destX, destY, pr.x, pr.y) <= radius + pr.r * 0.72) {
        shatterPrison(s, pr, true);
      }
    }

    // Strike enemies from the mist afterimage position — NEVER move owner.x / owner.y!
    const half = arcRad * 0.5;
    let hits = 0;
    for (const e of [...G.EnemyMgr.queryCircle(destX, destY, radius + 24)]) {
      if (!stateLegal(s)) break;
      if (!isWorldEnemy(e)) continue;
      const d = dist(destX, destY, e.x, e.y);
      if (d > radius + (e.r || 12)) continue;
      const eAng = Math.atan2(e.y - destY, e.x - destX);
      if (d > 26 && Math.abs(angDiff(eAng, backAim)) > half) continue;
      const lost = deal(s, e, pf.backstabDmg, {
        moveId: 'naruto-zabuza-mist',
        secondary: true,
        color: '#bae6fd',
        knock: 95,
        ox: destX,
        oy: destY,
        bossMul: 0.48,
      });
      if (lost > 0 || e.dead) {
        hits++;
        applyBleed(s, e);
        addBloodIron(s, e.dead ? 6.5 : 2.1);
      }
    }
    if (hits > 0 && target.dead) addBloodIron(s, 15);
    playSfx(s, 'hit', 0.30);
  }

  function tick(dt, owner, now) {
    if (!owner || owner.dex !== DEX) return;
    if (!isActorAlive(owner)) {
      if (STATES.has(owner)) clear(owner);
      return;
    }
    // Prevent base G.Combat.tick from double-casting Zabuza's custom moves via Player.cast() (keeps Walk 100%).
    if (owner.moves) {
      for (const m of owner.moves) {
        if (supports(m)) m.t = 999;
      }
    }
    const s = ensureState(owner);
    s.clock += dt;

    // Movement tracking
    const mx = owner.x - s.lastX, my = owner.y - s.lastY;
    const moved = Math.hypot(mx, my);
    s.moving = moved > 0.35;
    s.lastX = owner.x;
    s.lastY = owner.y;

    // Kill tracking for Demon Awakening extension
    const kNow = owner.kills || 0;
    const dKills = Math.max(0, kNow - s.seenKills);
    s.seenKills = kNow;
    if (dKills > 0 && s.demon) {
      s.demon.killAccum += dKills;
      const moveD = moveByMode(owner, 'zabuza-demon');
      const cap = moveD ? profile(owner, moveD).extCap : 2.0;
      while (s.demon.killAccum >= 4 && s.demon.extUsed < cap) {
        s.demon.killAccum -= 4;
        const add = Math.min(0.3, cap - s.demon.extUsed);
        s.demon.left += add;
        s.demon.extUsed += add;
      }
    }

    if (s.pose) {
      s.pose.age += dt;
      s.pose.left -= dt;
      if (s.pose.left <= 0) s.pose = null;
    }

    // Update Mist zones, drifting 2.5D fog layers & Silent Speed stacks
    for (let i = s.mists.length - 1; i >= 0; i--) {
      const mz = ensureMistParticles(s.mists[i]);
      mz.age += dt;
      if (mz.age >= mz.life) { s.mists.splice(i, 1); continue; }
      const wrapR = mz.r * 1.04;
      const adv = (list, mul = 1) => {
        for (const p of list) {
          p.ox += mz.wx * p.speed * dt * mul;
          p.oy += mz.wy * p.speed * dt * ISO_Y * mul;
          const nx = p.ox / wrapR;
          const ny = p.oy / (wrapR * ISO_Y);
          if (nx * nx + ny * ny > 1.25 && (p.ox * mz.wx + p.oy * mz.wy) > 0) {
            // Re-enter smoothly from the upwind side with slight crosswind jitter
            const px = -mz.wy, py = mz.wx * ISO_Y;
            const spread = (Math.random() - 0.5) * mz.r * 1.35;
            p.ox = -mz.wx * mz.r * 0.92 + px * spread;
            p.oy = -mz.wy * mz.r * 0.92 * ISO_Y + py * spread * 0.72;
          }
        }
      };
      adv(mz.groundPuffs, 1);
      adv(mz.airWisps, 1);
      adv(mz.windRibbons, 1);
      adv(mz.motes, 1.15);
      if (mz.burstPuffs && mz.age < 1.1) {
        for (const bp of mz.burstPuffs) {
          bp.dist += bp.speed * Math.max(0.18, 1 - mz.age * 0.92) * dt;
        }
      }
      for (const e of G.EnemyMgr.queryCircle(mz.x, mz.y, mz.r)) {
        if (!isWorldEnemy(e)) continue;
        if (typeof e.applySlow === 'function') e.applySlow(mz.slowMul, 0.30);
        if (typeof e.shotCd === 'number' && e.shotCd > 0 && !(isBossEnemy(e) && e.ai?.cast)) {
          e.shotCd += dt * 0.45;
        }
        if (!isBossEnemy(e)) s.telemetry.confusedTicks++;
      }
    }
    // Prune stale mist confusion markers
    for (const [e, c] of CONFUSED) {
      if (c.state === s && (!isWorldEnemy(e) || s.clock > c.until)) CONFUSED.delete(e);
    }
    const inMist = isInMist(s, owner.x, owner.y);
    if (inMist) {
      s.telemetry.timeInMist += dt;
      s.silentDecayAt = s.clock + 3.5;
      if (moved > 0.3 && moved < 120) {
        s.fogWalkDist += moved;
        if (s.fogWalkDist >= 90 && s.silentStacks < 10 && Math.floor(s.fogWalkDist / 90) > Math.floor((s.fogWalkDist - moved) / 90)) {
          s.silentStacks = Math.min(10, s.silentStacks + 1);
        }
      }
      tryMistBackstab(s);
    } else if (s.silentStacks > 0 && s.clock >= s.silentDecayAt) {
      s.silentStacks = Math.max(0, s.silentStacks - 1);
      s.silentDecayAt = s.clock + 1.1;
    }
    setSpdBonus(s, s.silentStacks * 0.018);

    // Update Rending Bleeds (integrated into Lv.1 Kubikiribōchō)
    for (const [e, b] of s.bleeds) {
      if (!isWorldEnemy(e) || s.clock >= b.until) {
        s.bleeds.delete(e);
        continue;
      }
      const stepD = Math.hypot(e.x - b.lastX, e.y - b.lastY);
      b.lastX = e.x;
      b.lastY = e.y;
      if (stepD > 1 && stepD <= 160) {
        const clamped = Math.min(75, stepD);
        const rendDmg = clamped * b.moveRendFactor;
        if (rendDmg >= 2) {
          s.telemetry.moveRendDmg += rendDmg;
          deal(s, e, rendDmg, { moveId: 'naruto-zabuza', secondary: true, color: '#f87171', knock: 0, bossMul: 0.42 });
        }
      }
      b.tickT -= dt;
      if (b.tickT <= 0) {
        b.tickT = 0.45;
        s.telemetry.bleedTicks++;
        deal(s, e, b.baseDmg, { moveId: 'naruto-zabuza', secondary: true, color: '#ef4444', knock: 0, bossMul: 0.50 });
        addBloodIron(s, 0.9);
      }
    }

    // Update Water Prisons (stopped() for normal mobs, slow+vuln for bosses)
    for (let i = s.prisons.length - 1; i >= 0; i--) {
      const pr = s.prisons[i];
      pr.age += dt;
      if (pr.age >= pr.life) {
        shatterPrison(s, pr, false);
        continue;
      }
      for (const e of pr.trapped) {
        if (!isWorldEnemy(e) || dist(pr.x, pr.y, e.x, e.y) > pr.r * 1.15) {
          if (STOPPED.get(e) === pr.id) STOPPED.delete(e);
          pr.trapped.delete(e);
        }
      }
      for (const e of G.EnemyMgr.queryCircle(pr.x, pr.y, pr.r)) {
        if (!isWorldEnemy(e)) continue;
        if (isBossEnemy(e)) {
          if (typeof e.applySlow === 'function') e.applySlow(0.55, 0.30);
        } else {
          if (!STOPPED.has(e)) {
            STOPPED.set(e, pr.id);
            pr.trapped.add(e);
          }
          const dx = pr.x - e.x, dy = pr.y - e.y;
          const d = Math.hypot(dx, dy);
          if (d > pr.r * 0.65) {
            e.x += (dx / d) * 32 * dt;
            e.y += (dy / d) * 32 * dt;
          }
        }
      }
      pr.tickT -= dt;
      if (pr.tickT <= 0) {
        pr.tickT = 0.55;
        const mP = moveByMode(owner, 'zabuza-prison');
        const tDmg = mP ? profile(owner, mP).tickDmg : 18;
        for (const e of G.EnemyMgr.queryCircle(pr.x, pr.y, pr.r)) {
          if (!stateLegal(s)) break;
          if (!isWorldEnemy(e)) continue;
          const lost = deal(s, e, tDmg, { moveId: 'naruto-zabuza-prison', secondary: true, color: '#7dd3fc', knock: 0, bossMul: 0.34 });
          pr.accumDmg += Math.max(tDmg * 0.5, lost);
        }
      }
    }

    // Update 2.5D Water Dragons
    for (let i = s.dragons.length - 1; i >= 0; i--) {
      const dr = s.dragons[i];
      dr.age += dt;
      const u = dr.age / dr.dur;
      if (u >= 1) {
        // Crash into tall 2.5D vertical geyser
        s.geysers.push({ x: dr.tx, y: dr.ty, r: dr.geyserR, age: 0, life: 0.48 });
        playSfx(s, 'break', 0.28);
        G.Camera?.kick?.(0.32);
        const targets = [...G.EnemyMgr.queryCircle(dr.tx, dr.ty, dr.geyserR)];
        for (const e of targets) {
          if (!stateLegal(s)) break;
          if (!isWorldEnemy(e)) continue;
          const lost = deal(s, e, dr.geyserDmg, {
            moveId: 'naruto-zabuza-dragon',
            secondary: true,
            color: '#38bdf8',
            knock: dr.knock * 1.15,
            ox: dr.tx,
            oy: dr.ty,
            bossMul: 0.36,
          });
          if (lost > 0 || e.dead) s.telemetry.dragonHits++;
        }
        s.dragons.splice(i, 1);
        continue;
      }
      dr.checkT -= dt;
      if (dr.checkT <= 0) {
        dr.checkT = 0.06;
        const head = dragonPointAt(dr, u);
        for (const e of [...G.EnemyMgr.queryCircle(head.x, head.y, dr.hitR + 18)]) {
          if (!stateLegal(s) || !isWorldEnemy(e)) continue;
          const cnt = dr.hitCounts.get(e) || 0;
          if (cnt >= 2) continue;
          dr.hitCounts.set(e, cnt + 1);
          const lost = deal(s, e, dr.sweepDmg, {
            moveId: 'naruto-zabuza-dragon',
            color: '#7dd3fc',
            knock: dr.knock,
            ox: head.x - Math.cos(dr.ang) * 20,
            oy: head.y - Math.sin(dr.ang) * 20,
            bossMul: 0.34,
          });
          if (lost > 0 || e.dead) {
            s.telemetry.dragonHits++;
            addBloodIron(s, 1.5);
          }
        }
      }
    }

    // Update pending follow-up Waterfall waves
    for (let i = s.pendingWaves.length - 1; i >= 0; i--) {
      const pw = s.pendingWaves[i];
      if (s.clock >= pw.at) {
        s.pendingWaves.splice(i, 1);
        spawnWaterfallWave(s, pw.ox, pw.oy, pw.ang, pw.pf);
      }
    }

    // Update 2.5D Great Waterfall tsunami walls
    for (let i = s.waterfalls.length - 1; i >= 0; i--) {
      const wf = s.waterfalls[i];
      wf.age += dt;
      const step = wf.speed * dt;
      wf.x += wf.cos * step;
      wf.y += wf.sin * step;
      wf.dist += step;
      if (wf.dist >= wf.maxDist) { s.waterfalls.splice(i, 1); continue; }

      const halfW = wf.width * 0.5;
      const searchR = halfW + 46;
      for (const e of [...G.EnemyMgr.queryCircle(wf.x, wf.y, searchR)]) {
        if (!stateLegal(s) || !isWorldEnemy(e)) continue;
        const dx = e.x - wf.x, dy = e.y - wf.y;
        const along = dx * wf.cos + dy * wf.sin;
        const perp = Math.abs(-dx * wf.sin + dy * wf.cos);
        if (Math.abs(along) > 36 + (e.r || 12) || perp > halfW + (e.r || 12)) continue;

        let hitWall = false;
        if (!isBossEnemy(e)) {
          const pushStep = wf.pushSpeed * dt;
          const nx = e.x + wf.cos * pushStep;
          const ny = e.y + wf.sin * pushStep;
          if (G.World?.isWall?.(nx, ny)) {
            hitWall = true;
          } else {
            e.x = nx;
            e.y = ny;
          }
        }
        const nextOk = wf.hitCd.get(e) || 0;
        if (s.clock >= nextOk) {
          wf.hitCd.set(e, s.clock + 0.22);
          const lost = deal(s, e, wf.dmg * 0.72, {
            moveId: 'naruto-zabuza-waterfall',
            color: '#67e8f9',
            knock: 0,
            ox: wf.x - wf.cos * 25,
            oy: wf.y - wf.sin * 25,
            bossMul: 0.32,
          });
          if (lost > 0 || e.dead) s.telemetry.waterfallPushes++;
        }
        // Bonus crush damage when pushed against a wall or swept into an active Water Prison!
        if ((hitWall || isTrappedInPrison(s, e)) && !wf.crushDone.has(e)) {
          wf.crushDone.add(e);
          deal(s, e, wf.dmg * 1.4, {
            moveId: 'naruto-zabuza-waterfall',
            secondary: true,
            color: '#e0f2fe',
            knock: 0,
            ox: wf.x,
            oy: wf.y,
            bossMul: 0.38,
          });
        }
      }
    }

    // Update Demon Awakening timer
    if (s.demon) {
      s.demon.left -= dt;
      if (s.demon.left <= 0) finishDemon(s);
    }

    const demonMove = moveByMode(owner, 'zabuza-demon');
    if (demonMove && !s.demon && s.bloodIron >= 100 && s.clock - s.lastDemonEnd >= profile(owner, demonMove).cooldown) {
      startDemon(s, demonMove);
    }

    // Cooldown-driven auto-casts
    for (let i = s.pendingTripleCleaves.length - 1; i >= 0; i--) {
      const item = s.pendingTripleCleaves[i];
      if (s.clock < item.at) continue;
      s.pendingTripleCleaves.splice(i, 1);
      if (stateLegal(s) && item.move) castCleave(s, item.move, { tripleStep: item.step, tripleMove: item.tripleMove });
    }
    for (let i = s.pendingDoubleCleaves.length - 1; i >= 0; i--) {
      const item = s.pendingDoubleCleaves[i];
      if (s.clock < item.at) continue;
      s.pendingDoubleCleaves.splice(i, 1);
      if (stateLegal(s) && item.move) castCleave(s, item.move, { isDouble: true });
    }
    const cleaveMove = moveByMode(owner, 'zabuza-cleave');
    if (cleaveMove) {
      s.cds.cleave -= dt;
      if (s.cds.cleave <= 0) castCleave(s, cleaveMove);
    }
    const mistMove = moveByMode(owner, 'zabuza-mist');
    if (mistMove) {
      s.cds.mist -= dt;
      if (s.cds.mist <= 0) castMist(s, mistMove);
    }
    const prisonMove = moveByMode(owner, 'zabuza-prison');
    if (prisonMove) {
      s.cds.prison -= dt;
      if (s.cds.prison <= 0) castPrison(s, prisonMove);
    }
    const dragonMove = moveByMode(owner, 'zabuza-dragon');
    if (dragonMove) {
      s.cds.dragon -= dt;
      if (s.cds.dragon <= 0) castDragon(s, dragonMove);
    }
    const waterfallMove = moveByMode(owner, 'zabuza-waterfall');
    if (waterfallMove) {
      s.cds.waterfall -= dt;
      if (s.cds.waterfall <= 0) castWaterfall(s, waterfallMove);
    }

    // Visual trail fades
    for (let i = s.slashes.length - 1; i >= 0; i--) {
      s.slashes[i].age += dt;
      if (s.slashes[i].age >= s.slashes[i].life) s.slashes.splice(i, 1);
    }
    for (let i = s.cloneSplashes.length - 1; i >= 0; i--) {
      s.cloneSplashes[i].age += dt;
      if (s.cloneSplashes[i].age >= s.cloneSplashes[i].life) s.cloneSplashes.splice(i, 1);
    }
    for (let i = s.geysers.length - 1; i >= 0; i--) {
      s.geysers[i].age += dt;
      if (s.geysers[i].age >= s.geysers[i].life) s.geysers.splice(i, 1);
    }
    for (let i = s.parrySparks.length - 1; i >= 0; i--) {
      s.parrySparks[i].age += dt;
      if (s.parrySparks[i].age >= s.parrySparks[i].life) s.parrySparks.splice(i, 1);
    }
    for (let i = s.execLines.length - 1; i >= 0; i--) {
      s.execLines[i].age += dt;
      if (s.execLines[i].age >= s.execLines[i].life) s.execLines.splice(i, 1);
    }
    for (let i = s.afterimages.length - 1; i >= 0; i--) {
      s.afterimages[i].age += dt;
      if (s.afterimages[i].age >= s.afterimages[i].life) s.afterimages.splice(i, 1);
    }
  }

  function drawGround(ctx) {
    for (const s of LIVE_STATES) {
      if (s.cleared) continue;

      // 1. Real 2.5D Drifting Hidden Mist (pre-baked organic cloud puffs + wind advection + zero hard edges!)
      if (s.mists.length) {
        const puffs = getMistPuffs();
        for (const rawMz of s.mists) {
          const mz = ensureMistParticles(rawMz);
          const fadeIn = Math.min(1, mz.age / 0.55);
          const fadeOut = mz.age > mz.life - 1.1 ? Math.max(0, (mz.life - mz.age) / 1.1) : 1;
          const fade = fadeIn * fadeOut;
          const bloom = 0.45 + 0.55 * (1 - Math.pow(1 - Math.min(1, mz.age / 0.72), 2.4));
          const stretch = mz.age > mz.life - 1.1 ? 1 + (1 - fadeOut) * 0.38 : 1;

          // (a) Soft radial ground haze base — zero hard perimeter, zero dashed ring
          ctx.save();
          ctx.translate(mz.x, mz.y);
          ctx.scale(1, ISO_Y);
          const baseR = mz.r * 1.06 * bloom;
          const baseGrad = ctx.createRadialGradient(0, 0, baseR * 0.08, 0, 0, baseR);
          baseGrad.addColorStop(0, `rgba(206,222,236,${(0.34 * fade).toFixed(3)})`);
          baseGrad.addColorStop(0.55, `rgba(182,204,224,${(0.20 * fade).toFixed(3)})`);
          baseGrad.addColorStop(0.84, `rgba(154,178,200,${(0.08 * fade).toFixed(3)})`);
          baseGrad.addColorStop(1, 'rgba(148,163,184,0)');
          ctx.fillStyle = baseGrad;
          ctx.beginPath();
          ctx.arc(0, 0, baseR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // (b) 18 drifting ground cloud puffs with smooth edge fade
          for (const p of mz.groundPuffs) {
            const bx = p.ox * bloom;
            const by = p.oy * bloom + Math.sin(mz.age * 1.3 + p.phase) * p.bobAmp;
            const normD = Math.hypot(p.ox / mz.r, p.oy / (mz.r * ISO_Y));
            const edgeFade = clamp(1.18 - normD * 0.92, 0, 1);
            if (edgeFade <= 0.02) continue;
            const spr = puffs[p.kind];
            const dw = spr.width * p.sx * stretch;
            const dh = spr.height * p.sy * (0.94 + Math.sin(mz.age * 0.9 + p.phase) * 0.06);
            ctx.save();
            ctx.globalAlpha = p.alpha * fade * edgeFade;
            ctx.translate(mz.x + bx, mz.y + by);
            ctx.rotate(mz.windAng * 0.35);
            ctx.drawImage(spr, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          }

          // (c) Initial billowing mist burst surging out from Zabuza's feet (0..0.95s)
          if (mz.burstPuffs && mz.age < 0.95) {
            const bt = mz.age / 0.95;
            const bAlpha = (1 - bt) * Math.min(1, bt * 4.5) * 0.72;
            for (const bp of mz.burstPuffs) {
              const spr = puffs[bp.kind];
              const px = mz.x + Math.cos(bp.ang) * bp.dist;
              const py = mz.y + Math.sin(bp.ang) * bp.dist * ISO_Y;
              const sc = bp.scale * (0.7 + bt * 0.95);
              ctx.save();
              ctx.globalAlpha = bAlpha;
              ctx.drawImage(spr, px - spr.width * sc * 0.5, py - spr.height * sc * 0.5, spr.width * sc, spr.height * sc);
              ctx.restore();
            }
          }
        }
      }

      // 2. 2.5D Ground Slash Range Arc (locked to Zabuza's REAL-TIME position — blade itself is unified inside ZabuzaArt.draw!)
      for (const sl of s.slashes) {
        const t = sl.age / sl.life;
        const alpha = Math.max(0, 1 - t);
        const ox = s.owner ? s.owner.x : sl.x;
        const oy = s.owner ? s.owner.y : sl.y;
        const span = sl.spinFull ? Math.PI * 2.0 : Math.max(Math.PI * 1.65, sl.arcRad);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(1, 0.48);
        ctx.rotate(sl.aim);
        ctx.globalAlpha = alpha * (sl.primary ? 0.22 : 0.14);
        ctx.strokeStyle = sl.demon ? '#7f1d1d' : '#0f172a';
        ctx.lineWidth = (sl.demon ? 18 : (12 + sl.tier * 2)) * (1 - t * 0.4);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, sl.radius * (0.90 + t * 0.10), -span * 0.5, span * 0.5);
        ctx.stroke();
        ctx.globalAlpha = alpha * (sl.primary ? 0.28 : 0.18);
        ctx.strokeStyle = sl.demon ? '#ff2e55' : (sl.tier >= 2 ? '#ef4444' : '#e2e8f0');
        ctx.lineWidth = (sl.demon ? 8 : 5) * (1 - t * 0.45);
        ctx.beginPath();
        ctx.arc(0, 0, sl.radius * (0.92 + t * 0.08), -span * 0.48, span * 0.48);
        ctx.stroke();
        ctx.restore();
      }

      // 3. 2.5D Water Prison Ground Shadows, Ripples & Ready-to-Shatter Ellipses
      for (const pr of s.prisons) {
        const pop = pr.age < 0.25 ? pr.age / 0.25 : 1;
        const readyGlow = pr.age >= 0.35;
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.scale(1, ISO_Y);
        // Dark deep-water ground shadow beneath floating orb
        ctx.globalAlpha = 0.34;
        ctx.fillStyle = '#0c4a6e';
        ctx.beginPath();
        ctx.arc(0, 0, pr.r * 0.92 * pop, 0, Math.PI * 2);
        ctx.fill();
        // Expanding water ripple ring
        const rip = (pr.age * 0.9) % 1;
        ctx.globalAlpha = (1 - rip) * 0.46;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r * (0.45 + rip * 0.72), 0, Math.PI * 2);
        ctx.stroke();
        if (readyGlow) {
          ctx.globalAlpha = 0.48 + Math.sin(s.clock * 12) * 0.18;
          ctx.strokeStyle = '#ff6b81';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, pr.r * pop + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Water Clone Shatter Splash Ground Ripples
      for (const cs of s.cloneSplashes) {
        const t = cs.age / cs.life;
        ctx.save();
        ctx.translate(cs.x, cs.y);
        ctx.scale(1, ISO_Y);
        ctx.globalAlpha = Math.max(0, 1 - t) * 0.65;
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 6 * (1 - t * 0.6);
        ctx.beginPath();
        ctx.arc(0, 0, cs.r * (0.25 + t * 0.75), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 5. 2.5D Water Dragon Origin Vortex & Moving Height-Scaled Ground Shadows
      for (const dr of s.dragons) {
        const u = dr.age / dr.dur;
        // Origin foaming 2.5D vortex
        if (u < 0.7) {
          const vf = 1 - u / 0.7;
          ctx.save();
          ctx.translate(dr.sx, dr.sy);
          ctx.scale(1, ISO_Y);
          ctx.globalAlpha = 0.55 * vf;
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, 26 + (1 - vf) * 34, dr.age * 8, dr.age * 8 + Math.PI * 1.45);
          ctx.stroke();
          ctx.restore();
        }
        // Dynamic ground shadow under each segment (shrinks & softens as height z rises!)
        const segs = 14;
        for (let k = 0; k < segs; k++) {
          const su = u - k * 0.032;
          if (su < 0 || su > 1) continue;
          const pt = dragonPointAt(dr, su);
          const hf = clamp(1 - pt.z / 120, 0.35, 1);
          const rad = (24 - k * 1.0) * hf;
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.scale(1, ISO_Y);
          ctx.globalAlpha = 0.30 * hf;
          ctx.fillStyle = '#082f49';
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(5, rad), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 6. 2.5D Great Waterfall Wet Ground Shadow & Foam Front
      for (const wf of s.waterfalls) {
        const fade = wf.dist > wf.maxDist - 60 ? Math.max(0, (wf.maxDist - wf.dist) / 60) : 1;
        ctx.save();
        ctx.translate(wf.x, wf.y);
        ctx.rotate(wf.ang);
        ctx.globalAlpha = 0.28 * fade;
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(-52, -wf.width * 0.52, 74, wf.width * 1.04);
        ctx.globalAlpha = 0.72 * fade;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(10, -wf.width * 0.5, 12, wf.width);
        ctx.restore();
      }
    }
  }

  function drawAir(ctx) {
    for (const s of LIVE_STATES) {
      if (s.cleared) continue;

      // 1. Afterimages from Mist Silent Assassination (phantom strikes behind target while real Zabuza stays in player control!)
      for (const ai of s.afterimages) {
        const t = ai.age / ai.life;
        const a = Math.max(0, 1 - t);
        if (ai.backstab) {
          // Cool mist phantom slash arc (2.5D hollow crescent)
          const rOut = ai.radius || 118;
          ctx.save();
          ctx.translate(ai.x, ai.y - 16);
          ctx.scale(1, 0.48);
          ctx.rotate(ai.aim);
          ctx.globalAlpha = a * 0.72;
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 10 * (1 - t * 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, rOut * 0.85, -1.1, 1.1);
          ctx.stroke();
          ctx.globalAlpha = a * 0.92;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, rOut * 0.92, -0.75, 0.95);
          ctx.stroke();
          ctx.restore();
        }
        G.ZabuzaArt?.draw?.(ctx, s.owner, {
          x: ai.x, y: ai.y, height: 64, state: 'cast', dir: 2,
          pose: { kind: 'mistDash', aim: ai.aim },
          alpha: a * (ai.backstab ? 0.72 : 0.55),
        });
      }

      // 2. Water Clone holding hand-seal + chakra tether + 2.5D floating Water Prison sphere
      for (const pr of s.prisons) {
        const pop = pr.age < 0.25 ? pr.age / 0.25 : 1;
        const bob = Math.sin(pr.age * 4.5) * 3;
        // Glowing blue water tether from Water Clone's hands to floating sphere
        ctx.save();
        ctx.globalAlpha = 0.52;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(pr.cloneX, pr.cloneY - 22);
        ctx.lineTo(pr.x, pr.y - 16 + bob);
        ctx.stroke();
        ctx.restore();

        // Translucent Water Clone standing on 2.5D ripple puddle
        G.ZabuzaArt?.drawWaterClone?.(ctx, pr.cloneX, pr.cloneY, {
          height: 58,
          pose: 'cast',
          flip: pr.x < pr.cloneX,
          time: s.clock,
          alpha: 0.72,
        });

        // Floating 2.5D Water Prison sphere elevated at y - 22 (alpha <= 0.54 keeps Zabuza readable)
        const drawn = G.ZabuzaArt?.drawProp?.(ctx, 'waterPrison', pr.x, pr.y - 22 + bob, {
          size: pr.r * 1.92 * pop,
          rotation: pr.age * 1.1,
          alpha: 0.54,
        });
        // Crisp 2.5D specular glass highlight & lower refraction arc
        ctx.save();
        ctx.translate(pr.x, pr.y - 22 + bob);
        ctx.globalAlpha = drawn ? 0.52 : 0.72;
        if (!drawn) {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
          ctx.beginPath();
          ctx.arc(0, 0, pr.r * 0.85 * pop, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, pr.r * 0.78 * pop, Math.PI * 1.1, Math.PI * 1.55);
        ctx.stroke();
        ctx.restore();
      }

      // 3. (Kubikiribōchō blade + spin arc are now drawn unified with Zabuza's body inside G.ZabuzaArt.draw!)

      // 4. 2.5D Multi-Segment Leaping Water Dragon (dark navy silhouette, foam scales, whiskers & roaring jaw)
      for (const dr of s.dragons) {
        const u = dr.age / dr.dur;
        const segs = 16;
        for (let k = segs - 1; k >= 0; k--) {
          const su = u - k * 0.028;
          if (su < 0 || su > 1) continue;
          const pt = dragonPointAt(dr, su);
          const ratio = 1 - k / segs;
          const rad = 10 + ratio * 18;
          const sx = pt.x, sy = pt.y - pt.z;

          ctx.save();
          ctx.translate(sx, sy);
          // Crisp dark-navy outer contour so dragon pops off bright grass/water
          ctx.fillStyle = '#082f49';
          ctx.beginPath();
          ctx.arc(0, 1, rad + 2.5, 0, Math.PI * 2);
          ctx.fill();
          // Deep-blue lower belly
          ctx.fillStyle = k === 0 ? '#0369a1' : '#0284c7';
          ctx.beginPath();
          ctx.arc(0, 3, rad, 0, Math.PI * 2);
          ctx.fill();
          // Cyan scaled upper ridge
          ctx.fillStyle = k % 2 === 0 ? '#38bdf8' : '#0ea5e9';
          ctx.beginPath();
          ctx.arc(0, -1, rad * 0.84, 0, Math.PI * 2);
          ctx.fill();
          // White foam crescent scale highlight
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, -1, rad * 0.66, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
          // Flowing dorsal wave fins
          if (k > 0 && k % 2 === 1) {
            ctx.fillStyle = 'rgba(240, 249, 255, 0.92)';
            ctx.strokeStyle = '#0c4a6e';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-rad * 0.5, -rad * 0.5);
            ctx.lineTo(0, -rad * 1.55);
            ctx.lineTo(rad * 0.5, -rad * 0.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          // Horned Dragon Head with whiskers, glowing eyes & open roaring jaw
          if (k === 0) {
            ctx.rotate(dr.ang);
            // Swept water horns with navy outline
            ctx.fillStyle = '#e0f2fe';
            ctx.strokeStyle = '#082f49';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-6, -12); ctx.lineTo(-26, -28); ctx.lineTo(-10, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-6, 12); ctx.lineTo(-26, 28); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
            // Long whipping water whiskers
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(20, -8); ctx.quadraticCurveTo(8, -28, -14, -30);
            ctx.moveTo(20, 8); ctx.quadraticCurveTo(8, 28, -14, 30);
            ctx.stroke();
            // Snout with dark contour
            ctx.fillStyle = '#0284c7';
            ctx.strokeStyle = '#082f49';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.ellipse(16, 0, 20, 13, 0, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#bae6fd';
            ctx.beginPath();
            ctx.ellipse(18, -3, 12, 6, 0, 0, Math.PI * 2);
            ctx.fill();
            // Glowing fierce twin eyes
            for (const ey of [-7, 7]) {
              ctx.fillStyle = '#fef08a';
              ctx.beginPath();
              ctx.arc(10, ey, 3.8, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(11, ey - 0.5, 1.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }

      // 5. 2.5D Vertical Geyser Splash Pillars (on Water Dragon crash landing)
      for (const gz of s.geysers) {
        const t = gz.age / gz.life;
        const alpha = Math.max(0, 1 - t);
        const h = (1 - Math.abs(t - 0.25) * 0.9) * 98;
        ctx.save();
        ctx.translate(gz.x, gz.y);
        // Base 2.5D splash ring
        ctx.save();
        ctx.scale(1, ISO_Y);
        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 7 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, gz.r * (0.35 + t * 0.65), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        // Vertical 2.5D water pillar
        ctx.globalAlpha = alpha * 0.68;
        const grad = ctx.createLinearGradient(0, -h, 0, 0);
        grad.addColorStop(0, 'rgba(240, 249, 255, 0.95)');
        grad.addColorStop(0.35, 'rgba(56, 189, 248, 0.72)');
        grad.addColorStop(1, 'rgba(2, 132, 199, 0.45)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-gz.r * 0.34, 0);
        ctx.lineTo(-gz.r * 0.22, -h);
        ctx.lineTo(gz.r * 0.22, -h);
        ctx.lineTo(gz.r * 0.34, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 6. 2.5D Great Waterfall Tall Curling Tsunami Wall
      for (const wf of s.waterfalls) {
        const fade = wf.dist > wf.maxDist - 60 ? Math.max(0, (wf.maxDist - wf.dist) / 60) : 1;
        const halfW = wf.width * 0.5;
        const wallH = 62;
        ctx.save();
        ctx.translate(wf.x, wf.y);
        ctx.rotate(wf.ang);
        // Translucent deep-blue vertical water face (alpha <= 0.62 so enemies remain readable!)
        ctx.globalAlpha = 0.58 * fade;
        const grad = ctx.createLinearGradient(-34, 0, 18, 0);
        grad.addColorStop(0, 'rgba(12, 74, 110, 0.25)');
        grad.addColorStop(0.55, 'rgba(2, 132, 199, 0.85)');
        grad.addColorStop(1, 'rgba(125, 211, 252, 0.95)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-26, -halfW);
        ctx.lineTo(14, -halfW);
        ctx.lineTo(14, halfW);
        ctx.lineTo(-26, halfW);
        ctx.closePath();
        ctx.fill();

        // Elevated curling tsunami wall face shifted upward visually along screen -Y via local offset
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.62 * fade;
        const px = -Math.sin(wf.ang) * halfW, py = Math.cos(wf.ang) * halfW;
        const x1 = wf.x - px, y1 = wf.y - py;
        const x2 = wf.x + px, y2 = wf.y + py;
        const wGrad = ctx.createLinearGradient(wf.x, wf.y - wallH, wf.x, wf.y);
        wGrad.addColorStop(0, 'rgba(240, 249, 255, 0.92)');
        wGrad.addColorStop(0.28, 'rgba(56, 189, 248, 0.78)');
        wGrad.addColorStop(1, 'rgba(3, 105, 161, 0.58)');
        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1, y1 - wallH);
        ctx.lineTo(x2, y2 - wallH);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
        // Vertical rushing waterfall streaks
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.lineWidth = 2.5;
        const lines = 7;
        for (let k = 1; k < lines; k++) {
          const f = k / lines;
          const lx = x1 + (x2 - x1) * f;
          const ly = y1 + (y2 - y1) * f;
          const wave = Math.sin(wf.age * 16 + k * 1.4) * 5;
          ctx.beginPath();
          ctx.moveTo(lx, ly - wallH + wave);
          ctx.lineTo(lx, ly - 4);
          ctx.stroke();
        }
        // Curling white foam crest along the top ridge
        ctx.strokeStyle = '#f0f9ff';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1 - wallH);
        ctx.lineTo(x2, y2 - wallH);
        ctx.stroke();
        ctx.restore();
      }

      // 7. 30kg Blade Parry Metallic Sparks
      for (const sp of s.parrySparks) {
        const t = sp.age / sp.life;
        const a = Math.max(0, 1 - t);
        const sy = sp.y - (G.LIFT || 14);
        ctx.save();
        ctx.translate(sp.x, sy);
        ctx.rotate(sp.ang + t * 2.4);
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        const len = 10 + t * 18;
        ctx.beginPath();
        ctx.moveTo(-len, 0); ctx.lineTo(len, 0);
        ctx.moveTo(0, -len * 0.75); ctx.lineTo(0, len * 0.75);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Bleed debuff overhead icons
      for (const e of s.bleeds.keys()) {
        if (!isWorldEnemy(e)) continue;
        G.ZabuzaArt?.drawProp?.(ctx, 'bleedMark', e.x, e.y - (e.bodyH || 34) - 10, {
          size: 20,
          alpha: 0.92,
        });
      }

      // 9. Demon Awakening finisher 2.5D tapered razor-sharp crimson execute line (修羅一文字)
      for (const ex of s.execLines) {
        const t = ex.age / ex.life;
        const alpha = Math.max(0, 1 - t);
        const hOuter = ex.bandH * 0.56 * (1 - t * 0.45);
        const hInner = ex.bandH * 0.24 * (1 - t * 0.55);
        const hw = ex.halfW * (1 + t * 0.12);
        ctx.save();
        ctx.translate(ex.x, ex.y - 14);
        ctx.scale(1, 0.78);
        ctx.rotate(ex.aim);
        // Dark crimson outer slash aura (tapered diamond)
        ctx.globalAlpha = alpha * 0.65;
        ctx.fillStyle = '#881337';
        ctx.beginPath();
        ctx.moveTo(-hw * 1.08, 0);
        ctx.lineTo(0, -hOuter);
        ctx.lineTo(hw * 1.08, 0);
        ctx.lineTo(0, hOuter);
        ctx.closePath();
        ctx.fill();
        // Vivid crimson core blade
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = '#ff2e55';
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(0, -hInner * 1.5);
        ctx.lineTo(hw, 0);
        ctx.lineTo(0, hInner * 1.5);
        ctx.closePath();
        ctx.fill();
        // Razor white glint centerline
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-hw * 0.95, 0);
        ctx.lineTo(0, -Math.max(2, hInner * 0.48));
        ctx.lineTo(hw * 0.95, 0);
        ctx.lineTo(0, Math.max(2, hInner * 0.48));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Upper-layer 2.5D parallax drifting mist wisps & moisture motes (drawn ABOVE characters, BELOW '?' confusion markers)
    for (const s of LIVE_STATES) {
      if (s.cleared || !s.mists.length) continue;
      const puffs = getMistPuffs();
      const wispSpr = puffs[2];
      for (const rawMz of s.mists) {
        const mz = ensureMistParticles(rawMz);
        const fadeIn = Math.min(1, mz.age / 0.55);
        const fadeOut = mz.age > mz.life - 1.1 ? Math.max(0, (mz.life - mz.age) / 1.1) : 1;
        const fade = fadeIn * fadeOut;
        const bloom = 0.45 + 0.55 * (1 - Math.pow(1 - Math.min(1, mz.age / 0.72), 2.4));
        const stretch = mz.age > mz.life - 1.1 ? 1 + (1 - fadeOut) * 0.42 : 1;
        for (const w of mz.airWisps) {
          const normD = Math.hypot(w.ox / mz.r, w.oy / (mz.r * ISO_Y));
          const edgeFade = clamp(1.16 - normD * 0.96, 0, 1);
          if (edgeFade <= 0.02) continue;
          const dw = wispSpr.width * w.sx * stretch;
          const dh = wispSpr.height * w.sy;
          const wx = mz.x + w.ox * bloom;
          const wy = mz.y + w.oy * bloom - w.z + Math.sin(mz.age * 1.6 + w.phase) * 4;
          ctx.save();
          ctx.globalAlpha = w.alpha * fade * edgeFade;
          ctx.translate(wx, wy);
          ctx.rotate(mz.windAng * 0.48);
          ctx.drawImage(wispSpr, -dw * 0.5, -dh * 0.5, dw, dh);
          ctx.restore();
        }
        // 6 flowing S-curve wind-driven mist ribbons (immediately reads as moving fog even in still frames!)
        for (const rb of mz.windRibbons) {
          const normD = Math.hypot(rb.ox / mz.r, rb.oy / (mz.r * ISO_Y));
          const edgeFade = clamp(1.18 - normD * 0.92, 0, 1);
          if (edgeFade <= 0.04) continue;
          const rx = mz.x + rb.ox * bloom;
          const ry = mz.y + rb.oy * bloom - rb.z;
          const wave = Math.sin(mz.age * 2.4 + rb.phase) * rb.amp;
          const hw = rb.len * 0.5 * stretch;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(mz.windAng * 0.55);
          ctx.lineCap = 'round';
          const buildCurve = () => {
            ctx.beginPath();
            ctx.moveTo(-hw, -wave * 0.35);
            ctx.bezierCurveTo(-hw * 0.35, -rb.amp - wave * 0.4, hw * 0.35, rb.amp + wave * 0.4, hw, wave * 0.35);
          };
          ctx.globalAlpha = 0.16 * rb.alpha * fade * edgeFade;
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 14;
          buildCurve();
          ctx.stroke();
          ctx.globalAlpha = 0.28 * rb.alpha * fade * edgeFade;
          ctx.strokeStyle = '#e2eef8';
          ctx.lineWidth = 6;
          buildCurve();
          ctx.stroke();
          ctx.globalAlpha = 0.36 * rb.alpha * fade * edgeFade;
          ctx.strokeStyle = '#f8fbff';
          ctx.lineWidth = 2;
          buildCurve();
          ctx.stroke();
          ctx.restore();
        }
        for (const m of mz.motes) {
          const normD = Math.hypot(m.ox / mz.r, m.oy / (mz.r * ISO_Y));
          const edgeFade = clamp(1.12 - normD, 0, 1);
          if (edgeFade <= 0.05) continue;
          const twinkle = 0.55 + 0.45 * Math.sin(mz.age * 3.1 + m.phase);
          ctx.save();
          ctx.globalAlpha = m.alpha * fade * edgeFade * twinkle;
          ctx.fillStyle = '#f0f9ff';
          ctx.beginPath();
          ctx.arc(mz.x + m.ox * bloom, mz.y + m.oy * bloom - m.z + Math.sin(mz.age * 1.8 + m.phase) * 3, m.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Floating mist confusion '?' indicator over blinded mobs
    if (CONFUSED.size) {
      const now = performance.now() * 0.004;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 18px "Segoe UI",system-ui,sans-serif';
      for (const [e, c] of CONFUSED) {
        if (!e || e.dead || e.hp <= 0 || !c.state || c.state.cleared || c.state.clock > c.until) continue;
        const bob = Math.sin(now * 1.4 + (e.x || 0) * 0.05) * 3;
        const sway = Math.cos(now * 1.1 + (e.y || 0) * 0.05) * 2.5;
        const gx = e.x + sway;
        const gy = e.y - (e.bodyH || 28) - 14 + bob;
        // Subtle twin mist wisps orbiting the '?'
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.ellipse(gx - 9, gy + 2, 5, 2.5, -0.3, 0, Math.PI * 2);
        ctx.ellipse(gx + 9, gy - 1, 4.5, 2.2, 0.3, 0, Math.PI * 2);
        ctx.fill();
        // Crisp '?' glyph
        ctx.globalAlpha = 0.94;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText('？', gx, gy);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText('？', gx, gy);
      }
      ctx.restore();
    }
  }

  function statusFor(owner, move) {
    const s = STATES.get(owner);
    if (!s || !move) return { label: '待命', fraction: 0 };
    const mode = move.digiMode;
    if (mode === 'zabuza-cleave') {
      const names = ['鐵刃', '血鐵I', '血鐵II', '血鐵III'];
      const pf = profile(owner, move);
      return { label: `${names[s.bloodTier]} ${pf.radius}px`, fraction: Math.min(1, s.bloodIron / 100) };
    }
    if (mode === 'zabuza-mist') {
      return { label: s.silentStacks > 0 ? `無聲 ×${s.silentStacks}` : `${s.mists.length} 霧`, fraction: s.silentStacks / 10 };
    }
    if (mode === 'zabuza-prison') {
      return { label: s.prisons.length ? `分身牢 ×${s.prisons.length}` : '待囚', fraction: s.prisons.length ? 1 : Math.max(0, 1 - s.cds.prison / 9.6) };
    }
    if (mode === 'zabuza-dragon') {
      return { label: s.dragons.length ? '水龍躍空' : '待發', fraction: s.dragons.length ? 1 : Math.max(0, 1 - s.cds.dragon / 8.6) };
    }
    if (mode === 'zabuza-waterfall') {
      return { label: s.waterfalls.length ? '海嘯推進' : '待發', fraction: s.waterfalls.length ? 1 : Math.max(0, 1 - s.cds.waterfall / 10.2) };
    }
    if (mode === 'zabuza-demon') {
      if (s.demon) return { label: `鬼人 ${s.demon.left.toFixed(1)}s`, fraction: s.demon.left / Math.max(0.1, s.demon.total) };
      return { label: `血鐵 ${Math.round(s.bloodIron)}%`, fraction: s.bloodIron / 100 };
    }
    if (mode === 'zabuza-triple') {
      const tpf = profile(owner, move);
      return { label: `${s.tripleCount}/${tpf.everyN} 斬`, fraction: Math.min(1, s.tripleCount / Math.max(1, tpf.everyN)) };
    }
    return { label: '就緒', fraction: 0 };
  }

  function telemetryFor(owner) {
    const s = STATES.get(owner);
    if (!s) return null;
    const dists = [...s.telemetry.engageDistSamples].sort((a, b) => a - b);
    const medianDist = dists.length ? dists[Math.floor(dists.length * 0.5)] : 0;
    return {
      ...s.telemetry,
      medianEngageDist: medianDist,
      bloodIron: s.bloodIron,
      bloodTier: s.bloodTier,
      silentStacks: s.silentStacks,
      demonActive: !!s.demon,
      engageDistSamples: undefined,
    };
  }

  // Hook into G.Combat cleanly
  const origTick = G.Combat.tick;
  G.Combat.tick = function (dt, owner, now) {
    if (owner?.dex === DEX) tick(dt, owner, now);
    return origTick.call(this, dt, owner, now);
  };
  const origGround = G.Combat.drawGroundFields;
  G.Combat.drawGroundFields = function (ctx) {
    const res = origGround.call(this, ctx);
    drawGround(ctx);
    return res;
  };
  const origAir = G.Combat.drawAirFields;
  G.Combat.drawAirFields = function (ctx) {
    const res = origAir.call(this, ctx);
    drawAir(ctx);
    return res;
  };
  const origClear = G.Combat.clearFields;
  G.Combat.clearFields = function (owner) {
    clear(owner);
    return origClear.call(this, owner);
  };

  // Register real Quantity +1 consumers
  if (G.JujutsuGrowth?.registerQuantityConsumer) {
    G.JujutsuGrowth.registerQuantityConsumer('zabuza-cleave', (p, m) => ({ 斬擊弧數: profile(p, m).arcs }));
    G.JujutsuGrowth.registerQuantityConsumer('zabuza-mist', (p, m) => ({ 霧區上限: profile(p, m).maxZones }));
    G.JujutsuGrowth.registerQuantityConsumer('zabuza-prison', (p, m) => ({ 水分身水牢數: profile(p, m).count }));
    G.JujutsuGrowth.registerQuantityConsumer('zabuza-dragon', (p, m) => ({ 水龍條數: profile(p, m).count }));
    G.JujutsuGrowth.registerQuantityConsumer('zabuza-waterfall', (p, m) => ({ 瀑布波數: profile(p, m).waves }));
  }

  // Register exclusive level-up card: 忍刀連擊 (ninjaBladeDouble)
  if (G.Icons?.UI && !G.Icons.UI.ninjaBladeDouble) {
    G.Icons.UI.ninjaBladeDouble = {
      pal: { k: '#0f172a', s: '#94a3b8', w: '#f8fafc', y: '#fde047', r: '#ef4444' },
      outline: true,
      rows: [
        'kkk......kkk',
        'ksskk..kkssk',
        '.ksswkkwssk.',
        '..ksswwssk..',
        '...kyyyyk...',
        '..krsrrsrk..',
        '...kyyyyk...',
        '..ksswwssk..',
        '.ksswkkwssk.',
        'ksskk..kkssk',
        'kkk......kkk',
        '............',
      ],
    };
  }
  if (G.LevelUp?.STATS && !G.LevelUp.STATS.some(s => s.id === 'ninjaBladeDouble')) {
    G.LevelUp.STATS.push({
      id: 'ninjaBladeDouble',
      icon: 'ninjaBladeDouble',
      title: '忍刀連擊',
      max: 4,
      eligible: pl => !!pl && (pl.dex === DEX || pl.mon?.dex === DEX || !!pl.moves?.some(m => m.id === 'naruto-zabuza')),
      desc: '揮舞斬首大刀時有 22%／42%／62%／80% 機率觸發「忍刀連擊」，0.26 秒後反手追加第 2 段重斬（完整 2.5D 反方向大弧斬擊＋格擋飛彈＋破牢＋裂鐵流血，不重置冷卻、不無限連鎖）。',
      apply: owner => {
        owner.ninjaBladeDoublePicks = Math.min(4, Math.floor(owner.ninjaBladeDoublePicks || 0) + 1);
      },
    });
  }

  G.NarutoZabuza = {
    supports,
    stateFor,
    activeFor,
    isDemonActive,
    stopped,
    statusFor,
    profile,
    telemetryFor,
    clear,
    doubleChances: DOUBLE_CHANCES,
    setForceDoubleCleave: v => { forceDoubleCleave = v; },
    targetForEnemies,
    isConfused: e => CONFUSED.has(e),
  };
})();
