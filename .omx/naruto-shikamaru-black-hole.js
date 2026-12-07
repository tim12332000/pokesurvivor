/* A fixed-point shadow trap that pulls enemies into its next damaging beat. */
(() => {
  'use strict';
  if (G.NarutoShikamaruBlackHole) return;

  const S = G.NarutoShikamaru, C = G.Combat;
  const ID = 'naruto-shikamaru-black-hole', MODE = 'shikamaru-black-hole', DEX = 30017;
  const FRAME_W = 144, FRAME_H = 86, COLUMNS = 11, FPS = 12, LAST_FRAME = 21, SPRITE_RADIUS = 42;
  const FIRST_PULL = .39, PULL_GAP = 1.80, DRAG_GAP = .36, FIRST_CLOSE = 8.70, CLOSE_TIME = .30;
  const LEARN_LEVEL = 7, LEVEL_GROWTH_CAP = 20;
  const EPS = 1e-8;
  const states = new Map();
  let sequence = 0;

  const source = typeof document === 'undefined' ? null : document.currentScript?.src;
  const assetVersion = source && new URL(source).searchParams.get('data');
  const atlas = typeof Image === 'function' ? new Image() : null;
  if (atlas) atlas.src = 'assets/naruto/shikamaru-black-hole.png' + (/^[a-f\d]{12}$/.test(assetVersion) ? '?v=' + assetVersion : '');

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const alive = actor => !!actor && !actor.dead && actor.hp > 0;
  const valid = actor => alive(actor) && (actor === G.Game.player || G.SelfClones?.isActor?.(actor)) && (actor.mon?.dex ?? actor.dex) === DEX;
  const grounded = enemy => !enemy.flying && !(enemy.jumpLift > 0) && !(enemy.jumpT > 0);
  const targetable = enemy => alive(enemy) && !enemy.friendly && !enemy.destructible && enemy.behavior !== 'thief';
  const learned = owner => owner?.moves?.find(move => move.id === ID);
  const supports = move => (typeof move === 'string' ? move : move?.digiMode) === MODE;
  const path = (a, b) => S.clearPath(a.x, a.y, b.x, b.y);
  const epoch = () => G.CombatPulse?.epoch;

  function profile(owner, move) {
    const L = clamp(Math.floor(move?.lvl || 1), 1, 5);
    const Q = Math.max(0, Math.floor(G.Quantity?.bonus(owner) ?? owner?.quantityPicks ?? owner?.quantityBonus ?? 0));
    const characterLevel = Number.isFinite(owner?.level) ? Math.floor(owner.level) : LEARN_LEVEL;
    const levelGrowth = clamp(characterLevel - LEARN_LEVEL, 0, LEVEL_GROWTH_CAP);
    const pulses = Math.min(6, 3 + Q);
    const collapseAt = FIRST_CLOSE + (pulses - 3) * PULL_GAP;
    return {
      kind: 'black-hole', L, Q, characterLevel, levelGrowth, pulses, collapseAt, duration: collapseAt + CLOSE_TIME,
      radius: 180 + 10 * (L - 1) + 4 * levelGrowth,
      collapseRadius: 80 + 5 * (L - 1) + 2 * levelGrowth, range: move?.range ?? 355,
      damage: (move?.dmg ?? 84) * (owner?.atk ?? 1), pulseScale: .036, collapseScale: .13,
      cd: (move?.cd ?? 18) * (owner?.cdMul ?? 1),
    };
  }

  function stateLegal(state) {
    const game = G.Game.state;
    return states.get(state.owner) === state && valid(state.owner) && !!learned(state.owner) &&
      state.world === G.World && state.epoch === epoch() && game !== 'over' && game !== 'ui';
  }

  function clear(owner) {
    if (owner) states.delete(owner);
    else states.clear();
  }

  function stateFor(owner = G.Game.player) {
    const state = states.get(owner);
    return state && stateLegal(state) ? state : null;
  }

  function getState(owner) {
    let state = stateFor(owner);
    if (!state) {
      state = { owner, world: G.World, epoch: epoch(), cooldown: 0, cast: null,
        casts: 0, pulses: 0, collapses: 0, hits: 0, pulled: 0, damage: 0, contacts: [] };
      states.set(owner, state);
    }
    return state;
  }

  const live = cast => stateLegal(cast.state) && cast.state.cast === cast;
  const atRange = (enemy, center, radius) => distance(enemy, center) <= radius + (enemy.r || 0);

  function selectAnchor(owner, spec) {
    const candidates = Array.from(new Set(G.EnemyMgr.queryCircle(owner.x, owner.y, spec.range + 64)))
      .filter(enemy => targetable(enemy) && atRange(enemy, owner, spec.range));
    if (!candidates.length) return null;

    const decoys = (G.NarutoShikamaruDecoy?.decoys?.() || [])
      .filter(decoy => decoy.owner === owner && distance(decoy, owner) <= spec.range && path(owner, decoy));
    let best = null, bestCount = 0;
    for (const decoy of decoys) {
      const count = candidates.filter(enemy => grounded(enemy) && atRange(enemy, decoy, spec.radius) && path(decoy, enemy)).length;
      if (count > bestCount) {
        bestCount = count;
        best = decoy;
      }
    }
    if (best) return { x: best.x, y: best.y, decoy: best };

    const reachable = candidates.filter(enemy => path(owner, enemy)).sort((a, b) => distance(owner, a) - distance(owner, b));
    // Candidate centers on the near edge of the pack give the other enemies a reachable place to gather.
    for (const enemy of reachable.slice(0, 12)) {
      const d = distance(owner, enemy);
      const reach = Math.min(d, spec.range);
      const step = d > EPS ? Math.max(0, reach - Math.min(30, reach * .23)) / d : 0;
      const center = { x: owner.x + (enemy.x - owner.x) * step, y: owner.y + (enemy.y - owner.y) * step, decoy: null };
      if (!G.World.isFree(center.x, center.y, 12, true) || !path(owner, center) || !path(center, enemy)) continue;
      const count = reachable.filter(target => atRange(target, center, spec.radius) && path(center, target)).length;
      if (count > bestCount) {
        best = center;
        bestCount = count;
      }
    }
    return best;
  }

  function ready(owner, move) {
    if (G.Game.state !== 'playing' || !valid(owner) || owner.frozen || !supports(move) || !learned(owner)) return false;
    const state = stateFor(owner);
    return !state?.cast && (state?.cooldown || 0) <= EPS;
  }

  function canCast(owner, move) {
    return ready(owner, move) && !!selectAnchor(owner, profile(owner, move));
  }

  function cast(owner, move) {
    if (!ready(owner, move)) return false;
    const spec = profile(owner, move), center = selectAnchor(owner, spec);
    if (!center) return false;
    const state = getState(owner);
    state.cast = { serial: ++sequence, owner, state, center, spec, type: move.type || 'dark',
      origin: { x: owner.x, y: owner.y }, age: 0, pulsesDone: 0, dragsDone: 0, collapsed: false, tetherAt: 0, tethers: [] };
    state.cooldown = spec.cd;
    state.casts++;
    move.t = spec.cd;
    return true;
  }

  function pull(enemy, current) {
    if (!grounded(enemy) || enemy.remote || enemy.boss || enemy.elite || enemy.legend || enemy.judge || S.held(enemy) ||
      G.NarutoLee?.bound?.(enemy) || G.NarutoKimimaro?.held?.(enemy) || G.NarutoTemari?.held?.(enemy) ||
      G.JujutsuYuta?.stopped?.(enemy) || G.LF2Freeze?.stopped?.(enemy) || G.LF2Firzen?.stopped?.(enemy)) return 0;

    const center = current.center, d = distance(enemy, center), x = enemy.x, y = enemy.y;
    const limit = Math.min(current.spec.radius * .20, d - Math.max(12, enemy.r || 0));
    if (limit <= EPS) return 0;
    const steps = Math.ceil(limit / 3);
    const dx = (center.x - x) / d * limit / steps, dy = (center.y - y) / d * limit / steps;
    for (let index = 0; index < steps; index++) {
      const nextX = enemy.x + dx, nextY = enemy.y + dy;
      if (!G.World.isFree(nextX, nextY, enemy.r || 8, true)) break;
      enemy.x = nextX;
      enemy.y = nextY;
    }
    return Math.hypot(enemy.x - x, enemy.y - y);
  }

  function strike(current, enemy, scale, stage, moved) {
    const owner = current.owner, state = current.state;
    const multiplier = G.Types?.mult?.(current.type, enemy.types) ?? 1;
    const critical = Math.random() < (owner.critChance || 0);
    const damage = current.spec.damage * scale * multiplier * (G.Weather?.mult?.(current.type) ?? 1) * (critical ? 1.5 : 1);
    const color = stage === 'collapse' ? '#e3ecff' : '#c2a8e8';
    enemy.hurt(damage, color, 0, 0, 0, critical ? 'crit' : G.Types?.label?.(multiplier), owner, ID);
    if (!live(current)) return false;
    owner.onDealt?.(damage);
    if (!live(current)) return false;
    owner.dmgDealt = (owner.dmgDealt || 0) + damage;
    state.hits++;
    state.damage += damage;
    if (moved > EPS) state.pulled++;
    if (state.contacts.length < 256) state.contacts.push({ stage, pulse: current.pulsesDone, distance: moved,
      targetId: enemy.id, x: enemy.x, y: enemy.y, damage, origin: { x: current.center.x, y: current.center.y } });
    return true;
  }

  function beat(current, closing) {
    const { center, spec, state } = current;
    const radius = closing ? spec.collapseRadius : spec.radius;
    const stage = closing ? 'collapse' : 'pull';
    const scale = closing ? spec.collapseScale : spec.pulseScale;
    const targets = new Set(G.EnemyMgr.queryCircle(center.x, center.y, spec.radius + 64));
    current.tethers.length = 0;
    current.tetherAt = current.age;
    if (closing) state.collapses++;
    else state.pulses++;
    for (const enemy of targets) {
      if (!live(current)) return;
      if (!targetable(enemy) || !atRange(enemy, center, radius) || !path(center, enemy)) continue;
      const startX = enemy.x, startY = enemy.y;
      const moved = closing ? 0 : pull(enemy, current);
      if (moved > EPS && current.tethers.length < 20) current.tethers.push({ x: startX, y: startY });
      if (!strike(current, enemy, scale, stage, moved)) return;
    }
  }

  function drag(current) {
    const { center, spec, state } = current;
    const targets = new Set(G.EnemyMgr.queryCircle(center.x, center.y, spec.radius + 64));
    current.tethers.length = 0;
    current.tetherAt = current.age;
    for (const enemy of targets) {
      if (!live(current)) return;
      if (!targetable(enemy) || !atRange(enemy, center, spec.radius) || !path(center, enemy)) continue;
      const startX = enemy.x, startY = enemy.y;
      const moved = pull(enemy, current);
      if (moved > EPS) {
        state.pulled++;
        if (current.tethers.length < 20) current.tethers.push({ x: startX, y: startY });
      }
    }
  }

  function update(dt) {
    for (const [owner, state] of states) if (!stateLegal(state)) clear(owner);
    if (G.Game.state !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
    for (const state of states.values()) {
      const current = state.cast;
      if (!current) continue;
      current.age += dt;
      while (live(current) && current.pulsesDone < current.spec.pulses && current.age + EPS >= FIRST_PULL + current.pulsesDone * PULL_GAP) {
        current.pulsesDone++;
        beat(current, false);
      }
      while (live(current) && !current.collapsed && current.age < current.spec.collapseAt &&
        current.age + EPS >= FIRST_PULL + (current.dragsDone + 1) * DRAG_GAP) {
        current.dragsDone++;
        if (current.age - current.tetherAt > DRAG_GAP * .5) drag(current);
      }
      if (live(current) && !current.collapsed && current.age + EPS >= current.spec.collapseAt) {
        current.collapsed = true;
        beat(current, true);
      }
      if (live(current) && current.age >= current.spec.duration) state.cast = null;
    }
  }

  function frameFor(current) {
    const { age, spec } = current;
    if (age >= spec.collapseAt) return Math.min(LAST_FRAME, 18 + Math.floor((age - spec.collapseAt) * FPS));
    if (age < FIRST_PULL) return Math.min(4, Math.floor(age * FPS));
    return 5 + Math.floor((age - FIRST_PULL) * FPS) % 13;
  }

  function drawRibbon(ctx, from, center, opacity, width) {
    const dx = center.x - from.x, dy = center.y - from.y, d = Math.hypot(dx, dy);
    if (d < 2 || opacity <= 0) return;
    const nx = -dy / d * width, ny = dx / d * width;
    const x = (from.x + center.x) * .5, y = (from.y + center.y) * .5;
    ctx.beginPath();
    ctx.moveTo(from.x + nx, from.y + ny);
    ctx.quadraticCurveTo(x + nx * 1.2, y + ny * 1.2, center.x, center.y);
    ctx.quadraticCurveTo(x - nx * 1.6, y - ny * 1.6, from.x - nx, from.y - ny);
    ctx.closePath();
    ctx.strokeStyle = '#8e52cc';
    ctx.lineWidth = 5;
    ctx.globalAlpha = opacity * .4;
    ctx.stroke();
    ctx.strokeStyle = '#c084ff';
    ctx.lineWidth = 2;
    ctx.globalAlpha = opacity * .74;
    ctx.stroke();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#040307';
    ctx.fill();
  }

  function drawVortex(ctx, current) {
    const { center, age, spec } = current;
    const open = clamp(age / FIRST_PULL, 0, 1);
    const closing = age >= spec.collapseAt ? clamp((age - spec.collapseAt) / CLOSE_TIME, 0, 1) : 0;
    const scale = open * (1 - closing * .88);
    if (scale <= .02) return;
    const detail = (G.Settings?.fx ?? 1) > 0;
    const rx = spec.radius * .78 * scale, ry = rx * .56;
    const spin = age * 2.15 + current.serial * 1.1;
    const cx = center.x, cy = center.y;

    // 1. Soft dark gravity well & subtle tactical pull-radius rim.
    const well = ctx.createRadialGradient(cx, cy, rx * .15, cx, cy, rx * 1.26);
    well.addColorStop(0, 'rgba(6, 4, 12, .56)');
    well.addColorStop(.68, 'rgba(54, 22, 92, .22)');
    well.addColorStop(1, 'rgba(54, 22, 92, 0)');
    ctx.fillStyle = well;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.26, ry * 1.26, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Outer living shadow vortex body (crisp silhouette matching Shikamaru's foot pool & shadow streams).
    ctx.beginPath();
    const pts = 48;
    for (let i = 0; i <= pts; i++) {
      const a = (i * Math.PI * 2) / pts;
      const wave = 1 + .075 * Math.sin(a * 4 - spin * 2.2) + .045 * Math.cos(a * 6 + spin * 1.6);
      const px = cx + Math.cos(a) * rx * .84 * wave;
      const py = cy + Math.sin(a) * ry * .84 * wave;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#8e52cc';
    ctx.lineWidth = 8;
    ctx.globalAlpha = .36 * (1 - closing * .5);
    ctx.stroke();
    ctx.strokeStyle = '#c084ff';
    ctx.lineWidth = 3.2;
    ctx.globalAlpha = .72 * (1 - closing * .4);
    ctx.stroke();
    ctx.fillStyle = '#040307';
    ctx.globalAlpha = .92 * (1 - closing * .35);
    ctx.fill();

    // 3. Crisp spiraling violet chakra arms swirling inward toward the abyss eye.
    const arms = detail ? 5 : 3;
    ctx.lineCap = 'round';
    for (let k = 0; k < arms; k++) {
      const base = spin + (k * Math.PI * 2) / arms;
      ctx.beginPath();
      for (let s = 0; s <= 14; s++) {
        const t = s / 14;
        const rFrac = (.94 - .74 * t);
        const a = base + t * 2.35;
        const px = cx + Math.cos(a) * rx * rFrac;
        const py = cy + Math.sin(a) * ry * rFrac;
        s ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.strokeStyle = '#8e52cc';
      ctx.lineWidth = 4.2;
      ctx.globalAlpha = .42 * (1 - closing * .4);
      ctx.stroke();
      ctx.strokeStyle = k % 2 ? '#c084ff' : '#ead0ff';
      ctx.lineWidth = 1.7;
      ctx.globalAlpha = .78 * (1 - closing * .3);
      ctx.stroke();
    }

    // 4. Deep pure-black event horizon eye & crisp inner lilac rim.
    const eyeRx = rx * .32, eyeRy = ry * .32;
    ctx.beginPath();
    ctx.ellipse(cx, cy, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#020105';
    ctx.globalAlpha = .98;
    ctx.fill();
    ctx.strokeStyle = closing > 0 ? '#fff2ff' : '#d6a3ff';
    ctx.lineWidth = closing > 0 ? 3 : 1.8;
    ctx.globalAlpha = .82;
    ctx.stroke();

    // 5. Fine 2px pixel shadow motes spiraling inward (matches the game's true pixel scale).
    if (detail) {
      const motes = 10;
      for (let i = 0; i < motes; i++) {
        const cyc = (age * .9 + i / motes) % 1;
        const rFrac = 1.05 * (1 - cyc * .82);
        const a = spin * 1.4 + i * 2.39996 + cyc * 2.2;
        const mx = Math.round((cx + Math.cos(a) * rx * rFrac) * .5) * 2;
        const my = Math.round((cy + Math.sin(a) * ry * rFrac) * .5) * 2;
        ctx.fillStyle = i % 3 === 0 ? '#ead0ff' : '#b474f5';
        ctx.globalAlpha = Math.sin(Math.PI * cyc) * .88;
        ctx.fillRect(mx - 1, my - 1, 2, 2);
      }
    }

    // 6. Collapse flash at the center when the black hole snaps shut.
    if (closing > 0) {
      const flash = Math.sin(Math.PI * closing);
      ctx.globalAlpha = flash * .92;
      ctx.fillStyle = '#c084ff';
      ctx.beginPath();
      ctx.ellipse(cx, cy, spec.collapseRadius * .36 * flash, spec.collapseRadius * .22 * flash, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8ff';
      ctx.beginPath();
      ctx.ellipse(cx, cy, spec.collapseRadius * .16 * flash, spec.collapseRadius * .1 * flash, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGround(ctx) {
    for (const state of states.values()) {
      const current = state.cast;
      if (!current || !live(current)) continue;
      const { center, age, spec } = current;
      ctx.save();
      if (age < FIRST_PULL && !center.decoy) drawRibbon(ctx, current.origin, center, .86 * (1 - age / FIRST_PULL), 7);
      const response = clamp(1 - (age - current.tetherAt) / .24, 0, 1);
      if (response > 0) {
        for (const contact of current.tethers) drawRibbon(ctx, contact, center, .82 * response, 6);
        // Subtle Nara violet pulse ring echoing the pull / collapse beat in the same palette.
        const ringR = current.collapsed ? spec.collapseRadius * (1.15 - .65 * response) : spec.radius * (.32 + .68 * response);
        ctx.strokeStyle = current.collapsed ? '#ead0ff' : '#c084ff';
        ctx.lineWidth = current.collapsed ? 3.2 : 2;
        ctx.globalAlpha = response * (current.collapsed ? .82 : .42);
        ctx.beginPath();
        ctx.ellipse(center.x, center.y, ringR, ringR * .58, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawVortex(ctx, current);
      ctx.restore();
    }
  }

  function statusFor(owner, move) {
    const state = stateFor(owner), current = state?.cast, remaining = state?.cooldown || 0;
    const english = G.I18n?.lang === 'en';
    const text = current ? current.collapsed ? (english ? 'Collapse' : '閉合') : (english ? 'Pull ' : '牽引 ') + current.pulsesDone + '/' + current.spec.pulses :
      remaining > 0 ? (english ? 'Black hole ' : '黑洞 ') + Math.ceil(remaining) + 's' : (english ? 'Black hole ready' : '黑洞待命');
    return { label: text, fraction: 1 - Math.min(1, remaining / Math.max(EPS, profile(owner, move).cd)) };
  }

  const previousTick = C.tick, previousUpdate = C.updateFields, previousClear = C.clearFields, previousDraw = C.drawGroundFields;
  C.tick = function(dt, owner, ...args) {
    const result = previousTick.call(this, dt, owner, ...args);
    if (G.Game.state !== 'playing' || !valid(owner) || owner.frozen || !Number.isFinite(dt) || dt <= 0) return result;
    const move = learned(owner);
    if (!move) return result;
    const state = getState(owner);
    state.cooldown = Math.max(0, state.cooldown - dt);
    move.t = state.cooldown;
    if (state.cooldown <= EPS) cast(owner, move);
    return result;
  };
  C.updateFields = function(dt) {
    const result = previousUpdate.call(this, dt);
    update(dt);
    return result;
  };
  C.clearFields = function(owner) {
    clear(owner);
    return previousClear.call(this, owner);
  };
  C.drawGroundFields = function(ctx) {
    drawGround(ctx);
    return previousDraw.call(this, ctx);
  };

  const previousSupports = S.supports, previousCanCast = S.canCast, previousCast = S.cast;
  const previousProfile = S.profile, previousStatus = S.statusFor, previousShadowClear = S.clear;
  S.supports = move => supports(move) || previousSupports(move);
  S.canCast = (owner, move) => supports(move) ? canCast(owner, move) : previousCanCast(owner, move);
  S.cast = (owner, move) => supports(move) ? cast(owner, move) : previousCast(owner, move);
  S.profile = (owner, move) => supports(move) ? profile(owner, move) : previousProfile(owner, move);
  S.statusFor = (owner, move) => supports(move) ? statusFor(owner, move) : previousStatus(owner, move);
  S.clear = owner => {
    clear(owner);
    return previousShadowClear(owner);
  };

  function stats(owner = G.Game.player) {
    const state = stateFor(owner);
    if (!state) return null;
    return { casts: state.casts, pulses: state.pulses, collapses: state.collapses, hits: state.hits,
      pulled: state.pulled, damage: state.damage, contacts: state.contacts.slice() };
  }

  G.NarutoShikamaruBlackHole = { supports, profile, canCast, cast, update, clear, statusFor, stateFor, stats, frameFor, drawGround,
    get casts() { return Array.from(states.values(), state => state.cast).filter(current => current && live(current)); } };
})();
