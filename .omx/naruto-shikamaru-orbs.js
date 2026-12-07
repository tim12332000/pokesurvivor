/* Persistent orbiting shadow-ink spheres around Shikamaru. */
(() => {
  'use strict';
  if (G.NarutoShikamaruOrbs) return;

  const S = G.NarutoShikamaru, C = G.Combat;
  const ID = 'naruto-shikamaru-orbs', MODE = 'shikamaru-orbs', DEX = 30017;
  const MAX_ORBS = 16, HIT_COOLDOWN = .38, ORB_RADIUS = 15;
  const states = new Map();

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const alive = actor => !!actor && !actor.dead && actor.hp > 0;
  const valid = actor => alive(actor) && (actor === G.Game.player || G.SelfClones?.isActor?.(actor)) && (actor.mon?.dex ?? actor.dex) === DEX;
  const targetable = enemy => alive(enemy) && !enemy.friendly && !enemy.destructible && enemy.behavior !== 'thief';
  const learned = owner => owner?.moves?.find(move => move.id === ID);
  const supports = move => (typeof move === 'string' ? move : move?.digiMode) === MODE;
  const epoch = () => G.CombatPulse?.epoch;

  function profile(owner, move) {
    const L = clamp(Math.floor(move?.lvl || 1), 1, 5);
    const Q = Math.max(0, Math.floor(G.Quantity?.bonus(owner) ?? owner?.quantityPicks ?? owner?.quantityBonus ?? 0));
    const count = Math.min(MAX_ORBS, 1 + L + Q);
    return {
      kind: 'orbs', L, Q, count,
      orbitRadius: 66 + Math.min(22, Math.max(0, count - 2) * 2.5),
      orbRadius: ORB_RADIUS,
      speed: 2.65 + .14 * (L - 1),
      damage: (move?.dmg ?? 30) * (owner?.atk ?? 1),
      hitCd: HIT_COOLDOWN,
      cd: 0,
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
      state = { owner, world: G.World, epoch: epoch(), angle: 0, clock: 0, hitAt: new Map(), sparks: [], hits: 0, damage: 0 };
      states.set(owner, state);
    }
    return state;
  }

  function orbPositions(owner, move, state) {
    const spec = profile(owner, move), out = [];
    for (let i = 0; i < spec.count; i++) {
      const a = state.angle + (i * Math.PI * 2) / spec.count;
      out.push({ index: i, angle: a, x: owner.x + Math.cos(a) * spec.orbitRadius, y: owner.y + Math.sin(a) * spec.orbitRadius });
    }
    return { spec, orbs: out };
  }

  function hit(state, owner, move, spec, orb, enemy) {
    const multiplier = G.Types?.mult?.(move.type || 'psychic', enemy.types) ?? 1;
    const critical = Math.random() < (owner.critChance || 0);
    const damage = spec.damage * multiplier * (G.Weather?.mult?.(move.type || 'psychic') ?? 1) * (critical ? 1.5 : 1);
    enemy.hurt(damage, '#d5a8ff', 0, 0, 0, critical ? 'crit' : G.Types?.label?.(multiplier), owner, ID);
    if (!stateLegal(state)) return false;
    owner.onDealt?.(damage);
    if (!stateLegal(state)) return false;
    owner.dmgDealt = (owner.dmgDealt || 0) + damage;
    state.hits++;
    state.damage += damage;
    if (state.sparks.length < 24) state.sparks.push({ x: orb.x, y: orb.y - 16, age: 0, life: .22 });
    return true;
  }

  function update(dt) {
    for (const [owner, state] of states) if (!stateLegal(state)) clear(owner);
    if (G.Game.state !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;

    for (const actor of [G.Game.player, ...(G.SelfClones?.actors?.() || [])]) {
      if (!valid(actor)) continue;
      const move = learned(actor);
      if (!move) continue;
      const state = getState(actor);
      const { spec, orbs } = orbPositions(actor, move, state);
      state.clock += dt;
      state.angle = (state.angle + spec.speed * dt) % (Math.PI * 2);
      move.t = 0;

      for (let i = state.sparks.length - 1; i >= 0; i--) {
        state.sparks[i].age += dt;
        if (state.sparks[i].age >= state.sparks[i].life) state.sparks.splice(i, 1);
      }

      const candidates = Array.from(new Set(G.EnemyMgr.queryCircle(actor.x, actor.y, spec.orbitRadius + spec.orbRadius + 40)));
      if (candidates.length) {
        for (const orb of orbs) {
          if (!stateLegal(state)) break;
          if (S?.clearPath && !S.clearPath(actor.x, actor.y, orb.x, orb.y)) continue;
          for (const enemy of candidates) {
            if (!stateLegal(state)) break;
            if (!targetable(enemy)) continue;
            const r = spec.orbRadius + (enemy.r || 10);
            const dx = enemy.x - orb.x, dy = enemy.y - orb.y;
            if (dx * dx + dy * dy > r * r) continue;
            const key = `${orb.index}:${enemy.id}`;
            const last = state.hitAt.get(key) ?? -999;
            if (state.clock - last < spec.hitCd) continue;
            state.hitAt.set(key, state.clock);
            hit(state, actor, move, spec, orb, enemy);
          }
        }
      }
      if (state.hitAt.size > 256) {
        for (const [key, at] of state.hitAt) if (state.clock - at > spec.hitCd * 2) state.hitAt.delete(key);
      }
    }
  }

  function drawAir(ctx) {
    const detail = (G.Settings?.fx ?? 1) > 0;
    for (const state of states.values()) {
      if (!stateLegal(state)) continue;
      const owner = state.owner, move = learned(owner);
      if (!move) continue;
      const { spec, orbs } = orbPositions(owner, move, state);
      ctx.save();
      for (const orb of orbs) {
        const ox = orb.x, oy = orb.y - 16;
        // Layered violet-and-ink shadow wake matching Shikamaru's unified palette.
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#8e52cc';
        ctx.lineWidth = 6.2;
        ctx.globalAlpha = .34;
        ctx.beginPath();
        ctx.arc(owner.x, owner.y - 16, spec.orbitRadius, orb.angle - .46, orb.angle);
        ctx.stroke();

        ctx.strokeStyle = '#040307';
        ctx.lineWidth = 3.2;
        ctx.globalAlpha = .72;
        ctx.beginPath();
        ctx.arc(owner.x, owner.y - 16, spec.orbitRadius, orb.angle - .32, orb.angle);
        ctx.stroke();

        ctx.strokeStyle = '#c084ff';
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = .78;
        ctx.beginPath();
        ctx.arc(owner.x, owner.y - 16, spec.orbitRadius, orb.angle - .26, orb.angle);
        ctx.stroke();

        // Living liquid-ink shadow orb (wavy silhouette with dual-layer violet halo + pure black core).
        ctx.beginPath();
        const wobblePhase = state.clock * 5.2 + orb.index * 1.9;
        for (let k = 0; k <= 16; k++) {
          const a = (k * Math.PI * 2) / 16;
          const r = 9.2 + 1.15 * Math.sin(a * 3 - wobblePhase) + .65 * Math.cos(a * 2 + wobblePhase * .8);
          const px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r;
          k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.globalAlpha = .38;
        ctx.strokeStyle = '#8e52cc';
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.globalAlpha = .74;
        ctx.strokeStyle = '#c084ff';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#040307';
        ctx.fill();

        if (detail) {
          const trailA = orb.angle - .16;
          const mx = Math.round(owner.x + Math.cos(trailA) * spec.orbitRadius + Math.sin(wobblePhase) * 3);
          const my = Math.round(owner.y - 16 + Math.sin(trailA) * spec.orbitRadius + Math.cos(wobblePhase) * 3);
          ctx.fillStyle = '#ead0ff';
          ctx.globalAlpha = .82;
          ctx.fillRect(mx - 1, my - 1, 2, 2);
        }
      }

      for (const sp of state.sparks) {
        const u = clamp(sp.age / sp.life, 0, 1), fade = 1 - u, span = 7 + 10 * u;
        ctx.globalAlpha = fade * .92;
        ctx.strokeStyle = '#b46eff';
        ctx.lineWidth = 2.6 * (1 - .4 * u);
        ctx.beginPath();
        ctx.moveTo(sp.x - span, sp.y - span * .6); ctx.lineTo(sp.x + span, sp.y + span * .6);
        ctx.moveTo(sp.x + span * .7, sp.y - span * .8); ctx.lineTo(sp.x - span * .7, sp.y + span * .8);
        ctx.stroke();
        ctx.strokeStyle = '#f5e2ff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function statusFor(owner, move) {
    const spec = profile(owner, move);
    const english = G.I18n?.lang === 'en';
    return { label: (english ? 'Orbs ' : '黑球 ') + spec.count, fraction: 1 };
  }

  const previousUpdate = C.updateFields, previousClear = C.clearFields, previousAir = C.drawAirFields;
  C.updateFields = function(dt) {
    const result = previousUpdate.call(this, dt);
    update(dt);
    return result;
  };
  C.clearFields = function(owner) {
    clear(owner);
    return previousClear.call(this, owner);
  };
  C.drawAirFields = function(ctx) {
    const result = previousAir.call(this, ctx);
    drawAir(ctx);
    return result;
  };

  const previousSupports = S.supports, previousCanCast = S.canCast, previousCast = S.cast;
  const previousProfile = S.profile, previousStatus = S.statusFor, previousShadowClear = S.clear;
  S.supports = move => supports(move) || previousSupports(move);
  S.canCast = (owner, move) => supports(move) ? false : previousCanCast(owner, move);
  S.cast = (owner, move) => supports(move) ? false : previousCast(owner, move);
  S.profile = (owner, move) => supports(move) ? profile(owner, move) : previousProfile(owner, move);
  S.statusFor = (owner, move) => supports(move) ? statusFor(owner, move) : previousStatus(owner, move);
  S.clear = owner => {
    clear(owner);
    return previousShadowClear(owner);
  };

  G.NarutoShikamaruOrbs = { supports, profile, update, clear, statusFor, stateFor, orbPositions, drawAir };
})();
