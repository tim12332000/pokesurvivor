/* Gamabunta (anime-scale adaptation): colossal 17m toad boss drops in, unleashes one massive Fire Release: Toad Oil Flame Bullet (Gamayu Endan), then vanishes in a huge smoke poof. */
(() => {
  if (G.NarutoSummoning) return;
  const effects = [], shots = new Set(), C = G.Combat;
  const image = new Image(), oilArt = new Image(), flameArt = new Image();
  const loaded = img => new Promise(resolve => { img.onload = () => resolve(true); img.onerror = () => resolve(false); });
  const ready = Promise.all([image, oilArt, flameArt].map(loaded));
  image.src = 'art-review/redrawn/gamabunta-summon-v2.png';
  oilArt.src = 'art-review/redrawn/gamabunta-breath-actor-v1.png';
  flameArt.src = 'art-review/redrawn/gamabunta-oil-flame-v1.png';

  // Authored alpha bounds from redrawn atlases
  const frames = [[69,312,434,279],[585,157,458,383],[1121,297,448,287],[1672,209,408,375]];
  const oilFrames = [[120,112,706,522,355,518],[1084,139,1042,497,390,493]];
  const flameFrames = [
    [28,215,330,180,18,86,120],[465,150,475,280,15,150,185],
    [945,110,590,360,16,190,240],[0,590,528,360,2,194,240],
    [528,590,555,360,7,194,240],[1083,685,453,230,6,99,150]
  ];
  const flameWidths = [287,440,567,513,535,360];

  // Anime-faithful colossal toad scale (~2.25x larger than old tiny toad; grows slightly with rank)
  const BODY_SCALE_MUL = 2.25;
  const FLAME_RANGES = [360, 400, 440, 480, 520];
  const FLAME_HALF_WIDTHS = [74, 82, 94, 104, 118];
  const WINDUP = 0.52;
  const BREATH_WINDUP_END = 0.82;
  const FLAME_DURATION = 1.28;
  const TOTAL_DURATION = 2.55;
  const BURN_TICK = 0.25;

  const tier = m => Math.max(1, Math.min(5, (m?.lvl | 0) || 1));
  const sizeBoost = rank => rank >= 5 ? 1.24 : rank >= 3 ? 1.12 : 1.0;
  const actorScale = f => (f.m.radius * 1.5 * BODY_SCALE_MUL * sizeBoost(f.rank)) / 720;
  const landingScale = f => (f.m.radius * 1.5 * BODY_SCALE_MUL * sizeBoost(f.rank)) / 458;

  const flameMouth = f => {
    const scale = actorScale(f);
    return { x: f.x + 206 * scale * (f.mirror ? -1 : 1), y: f.y - 267 * scale + G.LIFT };
  };
  const mouth = flameMouth;

  const alive = actor => actor && !actor.dead && actor.hp > 0;
  const controlled = owner => G.SelfClones?.isControlled(owner) ?? (owner === G.Game.player);
  const valid = f => controlled(f.owner) && alive(f.owner) && f.owner.mon?.dex === 30001 && f.world === G.World;
  const supports = mode => mode === 'toad-summon' || mode === 'naruto-toad-gamabunta';
  const clearPath = (...args) => G.World.projectilePathClear(...args);

  function targetFor(owner, move) {
    const searchR = Math.max(move.range || 360, 380);
    return [...new Set(G.EnemyMgr.queryCircle(owner.x, owner.y, searchR))]
      .filter(e => alive(e) && Math.hypot(e.x - owner.x, e.y - owner.y) <= searchR && clearPath(owner.x, owner.y, e.x, e.y))
      .sort((a, b) => Math.hypot(a.x - owner.x, a.y - owner.y) - Math.hypot(b.x - owner.x, b.y - owner.y))[0];
  }

  function canCast(owner, move) {
    return supports(move.digiMode) && valid({ owner, world: G.World }) &&
      [image, oilArt, flameArt].every(img => img.complete && img.naturalWidth > 0) &&
      !effects.some(f => f.owner === owner) && !!targetFor(owner, move);
  }

  function cast(owner, move) {
    if (!canCast(owner, move)) return false;
    const target = targetFor(owner, move);
    const rank = tier(move);
    // Land near Naruto facing the enemy cluster so the colossal toad frames the shot cleanly
    const dx = target.x - owner.x, dy = target.y - owner.y;
    const dist = Math.hypot(dx, dy) || 1;
    const landDist = Math.min(dist * 0.45, 95);
    let lx = owner.x + (dx / dist) * landDist;
    let ly = owner.y + (dy / dist) * landDist;
    if (!G.World.isFree(lx, ly, 24, true)) { lx = owner.x; ly = owner.y; }
    effects.push({
      owner,
      world: G.World,
      m: { ...move },
      rank,
      x: lx,
      y: ly,
      age: 0,
      hit: false,
      atk: owner.atk,
      mirror: target.x < lx,
      events: [],
      fireAttempted: false,
      fireAt: null,
      fireOrigin: null,
      fireAim: 0,
      fireTick: 0,
      fireProps: new Set()
    });
    if (G.FX?.dmgText) {
      G.FX.dmgText(lx, ly - 95, '通靈・蛤蟆文太！', '#ffad47');
    }
    return true;
  }

  function clear(owner) {
    for (let i = effects.length - 1; i >= 0; i--) if (!owner || effects[i].owner === owner) effects.splice(i, 1);
    for (const shot of shots) if (!owner || shot.owner === owner) { G.Projectiles.remove(shot); shots.delete(shot); }
  }

  function pruneInvalid() {
    for (let i = effects.length - 1; i >= 0; i--) if (!valid(effects[i])) effects.splice(i, 1);
  }

  const event = (f, kind) => f.events.push({ kind, age: f.age });

  function deal(f, e, ratio, type = f.m.type, knock = 0, color = '#ff8a2a') {
    if (!valid(f) || !alive(e)) return;
    const mult = G.Types.mult(type, e.types), crit = Math.random() < (f.owner.critChance || 0);
    const damage = f.m.dmg * ratio * f.atk * mult * G.Weather.mult(type) * (crit ? 1.5 : 1) * (G.NarutoSupport?.precisionMultiplier(f.owner, e) || 1);
    const boss = e.boss || e.elite || e.legend || e.judge;
    e.hurt(damage, color, e.x - f.x, e.y - f.y, boss ? Math.min(20, knock * 0.25) : knock, crit ? 'crit' : G.Types.label(mult), f.owner, f.m.id);
    if (type === 'fire' && typeof e.applyBurn === 'function') e.applyBurn(0.18);
    f.owner.onDealt(damage);
    f.owner.dmgDealt += damage;
    G.DamageSplash?.hit(f.owner, e, damage, color, f.m.id);
  }

  function area(f, x, y, radius, ratio, type = f.m.type, knock = 0) {
    for (const e of new Set(G.EnemyMgr.queryCircle(x, y, radius))) {
      if (alive(e) && Math.hypot(e.x - x, e.y - y) <= radius + (e.r || 0) && clearPath(x, y, e.x, e.y)) {
        deal(f, e, ratio, type, knock, '#ead6aa');
      }
    }
    for (const prop of G.World.propsInCircle(x, y, radius)) {
      if (clearPath(x, y, prop.x, prop.y, prop)) G.World.damageProp(prop, f.m.dmg * ratio * f.atk, '#dfb879');
    }
  }

  function breathe(f) {
    f.fireAttempted = true;
    const target = targetFor(f, f.m);
    if (target) f.mirror = target.x < f.x;
    const origin = flameMouth(f);
    const side = f.mirror ? -1 : 1;
    f.fireAt = f.age;
    f.fireOrigin = origin;
    // Aim toward the target cluster (clamped to Gamabunta's forward hemisphere so art & hitbox match!)
    if (target) {
      let ang = Math.atan2(target.y - origin.y, target.x - origin.x);
      if (side > 0) ang = Math.max(-0.85, Math.min(0.85, ang));
      else {
        const rel = Math.atan2(target.y - origin.y, -(target.x - origin.x));
        ang = Math.PI - Math.max(-0.85, Math.min(0.85, rel));
      }
      f.fireAim = ang;
    } else {
      f.fireAim = Math.atan2(0.18, side);
    }
    f.fireTick = 0;
    f.fireProps = new Set();
    event(f, 'fire');
    if (G.FX?.dmgText) {
      G.FX.dmgText(f.x, f.y - 115 * sizeBoost(f.rank), '火遁・蝦蟇油炎彈！', '#ff6b1a');
    }
  }

  function flameFrame(f) {
    const t = f.age - (f.fireAt ?? 0);
    return t < 0.10 ? 0 : t < 0.22 ? 1 : t < FLAME_DURATION - 0.18 ? 2 + Math.floor((t - 0.22) * 14) % 3 : 5;
  }

  function maxFlameRange(f) {
    return FLAME_RANGES[f.rank - 1] || 360;
  }

  function flameLength(f) {
    const t = f.age - (f.fireAt ?? 0);
    const maxR = maxFlameRange(f);
    const grow = Math.min(1, Math.max(0, t / 0.28));
    const fade = Math.min(1, Math.max(0, (FLAME_DURATION - t) / 0.16));
    return maxR * Math.min(grow, fade);
  }

  function inFlame(f, e) {
    const o = f.fireOrigin, dx = e.x - o.x, dy = e.y - o.y;
    const c = Math.cos(f.fireAim), s = Math.sin(f.fireAim);
    const along = dx * c + dy * s;
    const len = flameLength(f);
    const halfW = 24 + (FLAME_HALF_WIDTHS[f.rank - 1] || 74) * Math.max(0, along) / maxFlameRange(f);
    return along >= -15 && along <= len && Math.abs(-dx * s + dy * c) <= halfW + (e.r || 0) && clearPath(o.x, o.y, e.x, e.y, e);
  }

  function burnPulse(f) {
    const o = f.fireOrigin;
    const scanR = maxFlameRange(f) + 90;
    for (const e of new Set(G.EnemyMgr.queryCircle(o.x, o.y, scanR))) {
      if (alive(e) && inFlame(f, e)) {
        deal(f, e, 0.36, 'fire', 38, '#ff7b29');
      }
    }
    for (const prop of G.World.propsInCircle(o.x, o.y, scanR)) {
      if (!f.fireProps.has(prop) && inFlame(f, prop)) {
        f.fireProps.add(prop);
        G.World.damageProp(prop, f.m.dmg * 0.65 * f.atk, '#ffb846');
      }
    }
  }

  function update(dt) {
    pruneInvalid();
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      if (!valid(f)) { effects.splice(i, 1); continue; }
      if (!(dt > 0) || !Number.isFinite(dt)) continue;
      f.age += dt;
      if (f.age >= TOTAL_DURATION) {
        G.FX.burst(f.x, f.y - 55, '#ece8df', 34, 130);
        effects.splice(i, 1);
        continue;
      }
      // Beat 1: Colossal toad heavy landing
      if (!f.hit && f.age >= WINDUP) {
        f.hit = true;
        event(f, 'heavy');
        const stompR = Math.round(f.m.radius * 1.35 * sizeBoost(f.rank));
        if (!G.World.isWall(f.x, f.y)) {
          area(f, f.x, f.y, stompR, 0.40, f.m.type, f.m.knock || 110);
          G.FX.ring(f.x, f.y, 14, stompR, '#ead6aa', 0.42, 5);
          G.FX.burst(f.x, f.y - 20, '#e5ded0', 36, 135);
        }
      }
      // Beat 2: Massive Fire Release: Toad Oil Flame Bullet (Gamayu Endan)
      if (!f.fireAttempted && f.age >= BREATH_WINDUP_END) {
        breathe(f);
        burnPulse(f);
      }
      if (f.fireAt != null && f.age - f.fireAt < FLAME_DURATION) {
        f.fireTick += dt;
        while (f.fireTick >= BURN_TICK) {
          f.fireTick -= BURN_TICK;
          burnPulse(f);
        }
      }
    }
  }

  function ground(ctx) {
    ctx.save();
    for (const f of effects) if (valid(f)) {
      const stompR = Math.round(f.m.radius * 1.35 * sizeBoost(f.rank));
      ctx.globalAlpha = f.hit ? 0.16 * Math.max(0, 1 - (f.age - WINDUP) / 0.45) : 0.34;
      ctx.fillStyle = '#e2c99a'; ctx.strokeStyle = '#ffe4b0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, stompR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (!f.hit) {
        ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(f.x, f.y, stompR * Math.min(1, f.age / WINDUP), 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#242331'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(f.x, f.y, 58, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * 28, f.y + Math.sin(a) * 28);
          ctx.lineTo(f.x + Math.cos(a) * 70, f.y + Math.sin(a) * 70); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawActor(ctx, art, frame, x, y, scale, mirror) {
    const [sx, sy, sw, sh, ax, ay] = frame;
    ctx.save();
    ctx.translate(x, y);
    if (mirror) ctx.scale(-1, 1);
    ctx.drawImage(art, sx, sy, sw, sh, -ax * scale, -ay * scale, sw * scale, sh * scale);
    ctx.restore();
  }

  function drawFlame(ctx, f) {
    const o = f.fireOrigin, c = Math.cos(f.fireAim), s = Math.sin(f.fireAim);
    const length = flameLength(f), t = f.age - f.fireAt;
    if (length <= 8) return;
    const frame = flameFrame(f), [sx, sy, sw, sh, ax, ay, reach] = flameFrames[frame];
    const scaleX = length / flameWidths[frame];
    const widthMul = (FLAME_HALF_WIDTHS[f.rank - 1] || 74) / 48;
    const scaleY = (reach / flameWidths[frame]) * widthMul * (0.65 + 0.35 * Math.min(1, length / maxFlameRange(f)));
    ctx.save();
    ctx.translate(o.x, o.y - G.LIFT);
    ctx.rotate(f.fireAim);
    ctx.globalAlpha *= Math.min(1, (FLAME_DURATION - t) / 0.16);
    ctx.beginPath();
    const halfSpan = Math.round((FLAME_HALF_WIDTHS[f.rank - 1] || 74) * 1.45);
    for (let d = 0; d < length; d += 12) {
      for (let offset = -halfSpan; offset < halfSpan; offset += 16) {
        const x = o.x + c * (d + 6) - s * (offset + 8);
        const y = o.y + s * (d + 6) + c * (offset + 8);
        if (clearPath(o.x, o.y, x, y) && !G.World.projectileBlock(x, y, 2)) {
          ctx.rect(d, offset, Math.min(12, length - d), 16);
        }
      }
    }
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(flameArt, sx, sy, sw, sh, -ax * scaleX, -ay * scaleY, sw * scaleX, sh * scaleY);
    ctx.restore();
  }

  function air(ctx) {
    if (!image.complete || !image.naturalWidth) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const f of effects) if (valid(f)) {
      const progress = Math.min(1, f.age / WINDUP);
      ctx.globalAlpha = Math.min(1, f.age / 0.10, (TOTAL_DURATION - f.age) / 0.22);
      const phase = phaseFor(f);
      if (phase === 'fire-windup' || phase === 'fire') {
        drawActor(ctx, oilArt, oilFrames[phase === 'fire-windup' ? 0 : 1], f.x, f.y, actorScale(f), f.mirror);
        if (phase === 'fire') drawFlame(ctx, f);
        continue;
      }
      const frame = !f.hit ? (progress < 0.28 ? 0 : 1) : f.age < WINDUP + 0.16 ? 2 : 3;
      const lift = !f.hit ? Math.sin(Math.max(0, (progress - 0.28) / 0.72) * Math.PI) * 210 : 0;
      const [sx, sy, sw, sh] = frames[frame], scale = landingScale(f);
      const width = sw * scale, height = sh * scale;
      ctx.save();
      ctx.translate(f.x, f.y - lift);
      if (f.mirror) ctx.scale(-1, 1);
      ctx.drawImage(image, sx, sy, sw, sh, Math.round(-width / 2), Math.round(-(sh - 4) * scale), width, height);
      ctx.restore();
    }
    ctx.restore();
  }

  const previous = { update: C.updateFields, resolve: C.resolve, ground: C.drawGroundFields, air: C.drawAirFields, clear: C.clearFields, skillClear: G.DigimonSkills.clear };
  C.resolve = function(...args) { pruneInvalid(); return previous.resolve.apply(this, args); };
  C.updateFields = function(dt) { const result = previous.update.call(this, dt); update(dt); return result; };
  C.drawGroundFields = function(ctx) { previous.ground.call(this, ctx); ground(ctx); };
  C.drawAirFields = function(ctx) { previous.air.call(this, ctx); air(ctx); };
  C.clearFields = function(owner) { previous.clear.call(this, owner); clear(owner); };
  G.DigimonSkills.clear = function(owner) { previous.skillClear.call(this, owner); clear(owner); };

  const playerHurt = G.Player.prototype.hurt, playerUpdate = G.Player.prototype.update;
  G.Player.prototype.hurt = function(...args) {
    const result = playerHurt.apply(this, args);
    if (!alive(this)) pruneInvalid();
    return result;
  };
  G.Player.prototype.update = function(...args) {
    pruneInvalid();
    const result = playerUpdate.apply(this, args);
    if (!alive(this)) pruneInvalid();
    return result;
  };

  function phaseFor(f) {
    if (f.age < WINDUP) return 'heavy-drop';
    if (f.age < BREATH_WINDUP_END) return 'fire-windup';
    if (f.fireAt != null && f.age - f.fireAt < FLAME_DURATION) return 'fire';
    return 'rest';
  }

  const poseFor = owner => {
    const f = effects.find(f => f.owner === owner && valid(f));
    if (!f) return null;
    if (f.age < 0.38) return { kind: 'seal', age: f.age };
    return null;
  };

  G.NarutoSummoning = {
    supports, canCast, cast, clear, ready, mouth, flameMouth, flameFrame, phaseFor, poseFor,
    get effects() { return effects; },
    get shots() { return [...shots]; }
  };
})();
