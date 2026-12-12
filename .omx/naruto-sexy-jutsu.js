/* Naruto Sexy Jutsu & Harem Jutsu (anime-faithful 4-beat adaptation):
 * 1. Billowing white transformation smoke -> Naruko pixel sprite swap
 * 2. Harem clones actively rush and surround/mob nearby enemy clusters while Naruto moves freely
 * 3. Charmed enemies are pinned, blushing with hearts & vulnerability
 * 4. Climax: giant anime twin-jet crimson nosebleed geysers + heavy launch knockback!
 */
(() => {
  const controlled = owner => G.SelfClones?.isControlled(owner) ?? (owner === G.Game.player);
  if (G.NarutoSexyJutsu) return;
  const C = G.Combat, TAU = Math.PI * 2;
  const MODE = 'sexy-jutsu';
  const ID = 'naruto-sexy-jutsu';

  const config = Object.freeze({
    radii: Object.freeze([230, 255, 280, 305, 330]),
    charmDurations: Object.freeze([3.2, 3.6, 4.0, 4.4, 4.8]),
    vulnBonuses: Object.freeze([0.20, 0.22, 0.25, 0.30, 0.35]),
    haremCaps: Object.freeze([4, 5, 6, 7, 10]),
    haremMaxCap: 16,
    haremBonusPerClone: 0.15,
    haremBonusMax: 1.35,
    poofDuration: 0.22,
    pulseInterval: 0.72,
    afterBurstHold: 0.78,
    minCooldown: 3
  });

  // Load dedicated pixel-art Naruko transformation sprite (anime-faithful cloud-veiled design)
  const spriteImg = new Image();
  let spriteReady = false;
  spriteImg.onload = () => { spriteReady = spriteImg.naturalWidth > 0 && spriteImg.naturalHeight > 0; };
  spriteImg.src = 'art-review/naruto-sexy-jutsu/naruko-sprite.png?v=naruko20261213pose';

  const casts = [];
  const charmed = new Map(); // enemy -> { owner, world, until, vuln, srcX, srcY, seed }
  const particles = []; // smoke, heart, blood
  const geysers = []; // anime twin-column nosebleed fountains!
  let simClock = 0;

  const alive = o => !!o && !o.dead && o.hp > 0;
  const valid = c => controlled(c.owner) && alive(c.owner) && c.world === G.World;
  const nearby = (x, y, r) => [...new Set(G.EnemyMgr.queryCircle(x, y, r))].filter(e => !e.dead);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function clearPath(ax, ay, bx, by) {
    const d = Math.hypot(bx - ax, by - ay);
    const steps = Math.min(140, Math.max(1, Math.ceil(d / 6)));
    for (let i = 1; i <= steps; i++) {
      const x = ax + (bx - ax) * i / steps, y = ay + (by - ay) * i / steps;
      if (G.World.isWall?.(x, y) || G.World.projectileBlock(x, y, 1)) return false;
    }
    return true;
  }

  function tierOf(move) {
    return clamp((move?.lvl | 0) || 1, 1, 5) - 1;
  }

  function quantityPicks(owner) {
    return Math.max(0, (owner?.quantityPicks | 0) || (G.Quantity?.picks?.(owner) | 0) || 0);
  }

  function profile(owner, move) {
    const idx = tierOf(move);
    const baseCap = config.haremCaps[idx];
    const haremCap = Math.min(config.haremMaxCap, G.Quantity?.countAtCast(owner, move, baseCap) ?? baseCap);
    const qPicks = quantityPicks(owner);
    return {
      tier: idx + 1,
      radius: config.radii[idx],
      charmDuration: config.charmDurations[idx],
      vulnBonus: config.vulnBonuses[idx],
      haremCap,
      extraWaves: Math.min(3, qPicks),
      dmg: Number.isFinite(move?.dmg) ? move.dmg : 52,
      knock: 230 + (idx + 1) * 18
    };
  }

  function pushParticle(p) {
    const low = (G.Settings?.fx ?? 1) <= 0;
    const cap = low ? 130 : 320;
    if (particles.length >= cap) particles.shift();
    particles.push(p);
  }

  // Thick white anime transformation smoke clouds (like the 4-panel reference)
  function spawnPoof(x, y, large = true) {
    const low = (G.Settings?.fx ?? 1) <= 0;
    const n = low ? 7 : (large ? 14 : 10);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.45;
      const spd = (large ? 26 : 18) + Math.random() * 44;
      pushParticle({
        kind: 'smoke',
        x: x + Math.cos(a) * 8,
        y: y - 18 + Math.sin(a) * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.55 - 12,
        r: (large ? 9 : 7) + Math.random() * 7,
        t: 0,
        life: 0.42 + Math.random() * 0.22,
        color: i % 4 === 0 ? '#eaeef5' : '#ffffff'
      });
    }
  }

  function spawnHearts(x, y, count = 4) {
    const low = (G.Settings?.fx ?? 1) <= 0;
    const n = low ? Math.max(1, Math.ceil(count * 0.5)) : count;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const spd = 28 + Math.random() * 46;
      pushParticle({
        kind: 'heart',
        x: x + (Math.random() - 0.5) * 20,
        y: y - 34 + (Math.random() - 0.5) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        r: 4 + Math.random() * 2,
        t: 0,
        life: 0.58 + Math.random() * 0.25,
        color: i % 2 === 0 ? '#ff4d94' : '#ff8ec6'
      });
    }
  }

  // Anime panel-4 climax: giant twin crimson nosebleed geysers + high-arcing droplets!
  function spawnNosebleedGeyser(enemy, fromX, fromY) {
    const low = (G.Settings?.fx ?? 1) <= 0;
    const dx = enemy.x - fromX, dy = enemy.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    const headY = enemy.y - (enemy.bodyH || 28) * 0.72;

    if (geysers.length < (low ? 14 : 36)) {
      geysers.push({
        enemy,
        x: enemy.x,
        y: headY,
        nx,
        ny,
        height: 130 + Math.random() * 65,
        lean: (nx >= 0 ? 1 : -1) * (32 + Math.random() * 28),
        t: 0,
        life: 0.85
      });
    }

    const n = low ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const side = (i % 2 === 0 ? -1 : 1) * 3.5;
      const spd = 90 + Math.random() * 115;
      pushParticle({
        kind: 'blood',
        x: enemy.x + side,
        y: headY,
        vx: nx * spd * 0.72 + side * 7 + (Math.random() - 0.5) * 36,
        vy: ny * spd * 0.25 - (145 + Math.random() * 110),
        g: 420,
        r: 3 + Math.random() * 2.5,
        t: 0,
        life: 0.48 + Math.random() * 0.25,
        color: i % 3 === 0 ? '#e61c3d' : '#a80c24'
      });
    }
  }

  function dealDamage(c, enemy, base, dx, dy, knock, color) {
    if (!valid(c) || !enemy || enemy.dead) return 0;
    const owner = c.owner;
    const type = c.m.type || 'fairy';
    const mult = G.Types.mult(type, enemy.types) * G.Weather.mult(type);
    const crit = owner.critChance > 0 && Math.random() < owner.critChance;
    const dmg = base * (owner.atk || 1) * mult * (crit ? 1.5 : 1) * (G.NarutoSupport?.precisionMultiplier(owner, enemy) || 1);
    enemy.hurt(dmg, color, dx, dy, knock, crit ? 'crit' : G.Types.label(G.Types.mult(type, enemy.types)), owner, c.m.id);
    owner.onDealt(dmg);
    owner.dmgDealt += dmg;
    G.DamageSplash?.hit(owner, enemy, dmg, color, c.m.id);
    return dmg;
  }

  function pickMobTarget(owner, radius) {
    const list = nearby(owner.x, owner.y, radius * 1.15).filter(e => clearPath(owner.x, owner.y, e.x, e.y));
    if (!list.length) return null;
    // Prefer boss/elite or densest cluster center so Harem clones visibly mob them!
    let best = list[0], bestScore = -1;
    for (const e of list) {
      let score = (e.boss ? 8 : e.elite ? 4 : 1);
      for (const other of list) {
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 90) score += 1;
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function canCast(owner, move) {
    if (move?.digiMode !== MODE || !controlled(owner) || !alive(owner) || owner.mon?.dex !== 30001) return false;
    if (casts.some(c => c.owner === owner && valid(c))) return false;
    const p = profile(owner, move);
    return nearby(owner.x, owner.y, p.radius).some(e => clearPath(owner.x, owner.y, e.x, e.y));
  }

  function cast(owner, move) {
    if (!canCast(owner, move)) return false;
    ensureAnimatorHook();
    const p = profile(owner, move);
    const clones = (G.NarutoClones?.actors || [])
      .filter(a => !a.dead && a.owner === owner && a.world === G.World && Math.hypot(a.x - owner.x, a.y - owner.y) <= 440)
      .sort((a, b) => Math.hypot(a.x - owner.x, a.y - owner.y) - Math.hypot(b.x - owner.x, b.y - owner.y))
      .slice(0, p.haremCap);

    const mobTarget = pickMobTarget(owner, p.radius);
    const sources = [{
      ref: owner, x: owner.x, y: owner.y, isOwner: true,
      seed: Math.random() * TAU, mirror: false, orbitAngle: 0, orbitR: 0
    }];
    const totalClones = clones.length;
    for (let i = 0; i < totalClones; i++) {
      const cl = clones[i];
      // Assign each Harem clone a tight hugging angle around the target (like panel 3!)
      const angle = (i / Math.max(1, totalClones)) * TAU + (Math.random() - 0.5) * 0.25;
      const ring = i >= 6 ? 44 : 28;
      sources.push({
        ref: cl, x: cl.x, y: cl.y, isOwner: false,
        seed: Math.random() * TAU,
        mirror: Math.cos(angle) > 0, // face inward toward the mobbed enemy!
        orbitAngle: angle,
        orbitR: ring
      });
    }

    const isHarem = clones.length > 0;
    const haremMul = 1 + Math.min(config.haremBonusMax, clones.length * config.haremBonusPerClone);
    const transformEnd = config.poofDuration + p.charmDuration;

    const entry = {
      owner,
      world: G.World,
      m: { ...move },
      p,
      sources,
      mobTarget,
      isHarem,
      haremCount: clones.length,
      haremMul,
      age: 0,
      transformEnd,
      totalDuration: transformEnd + config.afterBurstHold,
      phase: 'poof',
      charmApplied: false,
      nextPulseAt: config.poofDuration + config.pulseInterval,
      extraWaveIndex: 0,
      nextExtraWaveAt: config.poofDuration + 0.35,
      burstApplied: false,
      charmedTargets: new Map()
    };
    casts.push(entry);

    for (const s of sources) spawnPoof(s.x, s.y, true);
    owner.anim?.play('Charge');
    if (G.FX?.dmgText) {
      G.FX.dmgText(
        owner.x,
        owner.y - (owner.bodyH || 36) - 16,
        isHarem ? `色誘・後宮之術 ×${clones.length + 1}！` : '色誘之術！',
        isHarem ? '#ff4d94' : '#ff85c0'
      );
    }
    return true;
  }

  function applyCharmWave(c, ratio, isInitial) {
    if (!valid(c)) return;
    const r = c.p.radius;
    const hitThisWave = new Set();
    for (const s of c.sources) {
      if (s.isOwner && alive(c.owner)) { s.x = c.owner.x; s.y = c.owner.y; }
      else if (s.ref && !s.ref.dead) { s.x = s.ref.x; s.y = s.ref.y; }
      const srcR = s.isOwner ? r : Math.round(r * 0.78);
      spawnHearts(s.x, s.y, s.isOwner ? 4 : 2);
      for (const e of nearby(s.x, s.y, srcR)) {
        if (!valid(c)) return;
        if (hitThisWave.has(e) || e.dead) continue;
        if (!clearPath(s.x, s.y, e.x, e.y)) continue;
        hitThisWave.add(e);
        const boss = !!(e.boss || e.legend || e.judge);
        const rem = Math.max(0.6, c.transformEnd - c.age + 0.35);
        const dur = boss ? rem * 0.5 : rem;
        const slow = boss ? 0.35 : 0.92;
        if (typeof e.applySlow === 'function') e.applySlow(slow, dur);
        charmed.set(e, {
          owner: c.owner,
          world: G.World,
          until: simClock + dur,
          vuln: c.p.vulnBonus,
          srcX: s.x,
          srcY: s.y,
          seed: Math.random() * TAU
        });
        c.charmedTargets.set(e, { srcX: s.x, srcY: s.y });
        dealDamage(c, e, c.p.dmg * ratio, e.x - s.x, e.y - s.y, isInitial ? 6 : 10, '#ff7ec4');
      }
    }
  }

  function applyNosebleedBurst(c) {
    if (!valid(c)) return;
    const targets = [...c.charmedTargets.entries()];
    let blasted = 0;
    for (const [e, src] of targets) {
      if (!valid(c)) return;
      if (!e || e.dead) continue;
      if (!clearPath(src.srcX, src.srcY, e.x, e.y)) continue;
      const boss = !!(e.boss || e.legend || e.judge);
      const dx = e.x - src.srcX, dy = e.y - src.srcY;
      const knock = boss ? 30 : c.p.knock;
      spawnNosebleedGeyser(e, src.srcX, src.srcY);
      dealDamage(c, e, c.p.dmg * 0.85 * c.haremMul, dx, dy, knock, '#e61c3d');
      blasted++;
    }
    for (const s of c.sources) spawnPoof(s.x, s.y, false);
    if (blasted > 0 && G.FX?.ring) {
      G.FX.ring(c.owner.x, c.owner.y, 16, c.p.radius * 0.95, '#e61c3d', 0.32, 4);
    }
  }

  // Keep transformed Harem clones anchored cleanly at their transform spots (no teleporting or dragging across the map!)
  function syncHaremClones(c) {
    if (!c.isHarem || c.age < config.poofDuration * 0.5 || c.age >= c.transformEnd) return;
    for (let j = 1; j < c.sources.length; j++) {
      const s = c.sources[j];
      const cl = s.ref;
      if (!cl || cl.dead) continue;
      // Hold clone smoothly in place while striking the pose so it never teleports or dashes away
      cl.x = s.x;
      cl.y = s.y;
      if (cl.ttl - cl.age < 0.5) cl.ttl = cl.age + 0.5;
    }
  }

  function update(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    simClock += dt;

    // Advance existing geysers and particles first so newly spawned bursts start cleanly at t=0
    for (let i = geysers.length - 1; i >= 0; i--) {
      const g = geysers[i];
      g.t += dt;
      if (g.enemy && !g.enemy.dead && g.t < 0.35) {
        g.x = g.enemy.x;
        g.y = g.enemy.y - (g.enemy.bodyH || 28) * 0.72;
      }
      if (g.t >= g.life) geysers.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.t += dt;
      if (p.t >= p.life) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.g) p.vy += p.g * dt;
      if (p.kind === 'smoke') { p.vx *= 0.93; p.vy *= 0.93; }
    }

    for (const [e, info] of charmed.entries()) {
      if (!e || e.dead || info.world !== G.World || !alive(info.owner) || simClock >= info.until) {
        charmed.delete(e);
      }
    }

    for (let i = casts.length - 1; i >= 0; i--) {
      const c = casts[i];
      if (!valid(c)) { casts.splice(i, 1); continue; }
      c.age += dt;
      if (c.sources[0]?.isOwner) {
        c.sources[0].x = c.owner.x;
        c.sources[0].y = c.owner.y;
      }
      syncHaremClones(c);

      if (!c.charmApplied && c.age >= config.poofDuration) {
        c.charmApplied = true;
        c.phase = 'charm';
        applyCharmWave(c, 0.30, true);
      }
      if (c.charmApplied && !c.burstApplied && c.age >= c.nextPulseAt && c.age < c.transformEnd - 0.12) {
        c.nextPulseAt += config.pulseInterval;
        applyCharmWave(c, 0.16, false);
      }
      if (c.charmApplied && !c.burstApplied && c.extraWaveIndex < c.p.extraWaves && c.age >= c.nextExtraWaveAt && c.age < c.transformEnd - 0.12) {
        c.extraWaveIndex++;
        c.nextExtraWaveAt += 0.45;
        applyCharmWave(c, 0.15, false);
      }
      if (!c.burstApplied && c.age >= c.transformEnd) {
        c.burstApplied = true;
        c.phase = 'nosebleed';
        applyNosebleedBurst(c);
      }
      if (c.age >= c.totalDuration) {
        casts.splice(i, 1);
      }
    }
  }

  function drawHeart(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    const s = Math.max(2, Math.round(size));
    const px = Math.round(x), py = Math.round(y);
    ctx.fillRect(px - s, py - s, s, s);
    ctx.fillRect(px, py - s, s, s);
    ctx.fillRect(px - s - 1, py - Math.floor(s * 0.5), s * 2 + 2, s);
    ctx.fillRect(px - Math.floor(s * 0.7), py + Math.floor(s * 0.4), Math.max(2, Math.floor(s * 1.4)), Math.max(2, Math.floor(s * 0.7)));
    ctx.fillRect(px - 1, py + s, 2, 2);
    ctx.restore();
  }

  // Draw dedicated pixel-art Naruko sprite + billowing anime white smoke skirt
  function drawNarukoSprite(ctx, x, y, age, isHarem, scaleMul = 1, mirror = false, alpha = 1) {
    const bob = Math.sin(age * 8.5) * 1.6;
    const baseY = Math.round(y + bob);
    const px = Math.round(x);
    ctx.save();

    // Soft pink glow behind Naruko
    ctx.globalAlpha = alpha * 0.30;
    ctx.fillStyle = isHarem ? '#ff5ca8' : '#ff94c8';
    ctx.beginPath();
    ctx.ellipse(px, baseY - 28 * scaleMul, 22 * scaleMul, 28 * scaleMul, 0, 0, TAU);
    ctx.fill();

    // Draw crisp Naruko pixel sprite
    ctx.globalAlpha = alpha;
    if (spriteReady) {
      const targetH = Math.round(66 * scaleMul);
      const targetW = Math.round(targetH * spriteImg.naturalWidth / spriteImg.naturalHeight);
      ctx.save();
      ctx.translate(px, baseY);
      if (mirror) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spriteImg, Math.round(-targetW / 2), -targetH, targetW, targetH);
      ctx.restore();
    }

    // Drifting anime white smoke wisps drifting across feet/sides (like panels 1–3)
    const drift = Math.sin(age * 4.5) * 4;
    ctx.globalAlpha = alpha * 0.78;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px - 13 + drift, baseY - 4, 6.5 * scaleMul, 0, TAU);
    ctx.arc(px + 12 - drift, baseY - 5, 6 * scaleMul, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Floating blown-kiss heart & anime sparkles
    const spark = Math.sin(age * 14) * 2.5;
    drawHeart(ctx, px + (mirror ? -18 : 18) + spark, baseY - 42 * scaleMul - Math.abs(spark), 3.5, '#ff3f82', alpha * 0.96);
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = '#fff6a6';
    ctx.fillRect(Math.round(px - 20), Math.round(baseY - 52 * scaleMul + spark), 3, 3);
    ctx.fillRect(Math.round(px + 18), Math.round(baseY - 24 * scaleMul - spark), 3, 3);
    ctx.restore();
  }

  function activeTransformForAnimator(animator) {
    if (!animator || !casts.length) return null;
    for (const c of casts) {
      if (!valid(c)) continue;
      if (c.age < config.poofDuration * 0.5 || c.age >= c.transformEnd) continue;
      for (const s of c.sources) {
        if (s.ref?.anim === animator) return { cast: c, source: s };
      }
    }
    return null;
  }

  let wrappedDraw = null;
  function ensureAnimatorHook() {
    const proto = G.Sprites?.Animator?.prototype;
    if (!proto?.draw || proto.draw === wrappedDraw) return;
    const origAnimDraw = proto.draw;
    wrappedDraw = function(ctx, x, y, options = {}) {
      const hit = activeTransformForAnimator(this);
      if (!hit) return origAnimDraw.apply(this, arguments);
      const { cast: c, source: s } = hit;
      const scaleMul = this.scale || 1;
      const alpha = options.alpha ?? 1;
      drawNarukoSprite(ctx, x, y, c.age + s.seed, c.isHarem, scaleMul, !!s.mirror, alpha);
    };
    proto.draw = wrappedDraw;
  }
  ensureAnimatorHook();
  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      ensureAnimatorHook();
      if (window.PS_REDRAWN_READY?.then) window.PS_REDRAWN_READY.then(ensureAnimatorHook, ensureAnimatorHook);
    });
  }

  function drawGround(ctx) {
    for (const c of casts) {
      if (!valid(c)) continue;
      if (c.age < config.poofDuration || c.age >= c.transformEnd) continue;
      const elapsed = c.age - config.poofDuration;
      const pulseT = (elapsed % config.pulseInterval) / config.pulseInterval;
      for (const s of c.sources) {
        if (!G.Camera.sees(s.x, s.y, c.p.radius + 40)) continue;
        const maxR = s.isOwner ? c.p.radius : c.p.radius * 0.72;
        const r = Math.max(18, maxR * (0.35 + 0.65 * Math.min(1, pulseT * 1.25)));
        ctx.save();
        ctx.globalAlpha = (1 - pulseT * 0.55) * (c.isHarem ? 0.48 : 0.38);
        ctx.strokeStyle = c.isHarem ? '#ff4f9a' : '#ff86c4';
        ctx.lineWidth = s.isOwner ? 3 : 2;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, r, r * 0.72, 0, 0, TAU);
        ctx.stroke();
        if (s.isOwner) {
          ctx.globalAlpha = 0.11;
          ctx.fillStyle = '#ff70b8';
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, maxR * 0.92, maxR * 0.66, 0, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // Draw panel-4 twin crimson nosebleed geysers shooting skyward!
  function drawNosebleedGeysers(ctx) {
    for (const g of geysers) {
      if (!G.Camera.sees(g.x, g.y, 180)) continue;
      const p = clamp(g.t / g.life, 0, 1);
      const extend = Math.min(1, p * 3.6);
      const alpha = p < 0.55 ? 0.95 : clamp(1 - (p - 0.55) / 0.45, 0, 1);
      const h = g.height * extend;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';

      for (const side of [-1, 1]) {
        const sx = g.x + side * 4;
        const sy = g.y;
        const ex = sx + g.lean * extend + side * (12 * extend);
        const ey = sy - h;
        const cx = sx + g.lean * 0.45 * extend + side * 6;
        const cy = sy - h * 0.62;

        // Dark crimson outer jet (bold anime comic ink look like panel 4)
        ctx.strokeStyle = '#680414';
        ctx.lineWidth = Math.max(2, 11.5 - p * 6.0);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();

        // Bright red inner jet
        ctx.strokeStyle = '#ef1b3b';
        ctx.lineWidth = Math.max(1.5, 7.0 - p * 3.8);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawAir(ctx) {
    // Fallback draw only if a clone vanished mid-cast
    for (const c of casts) {
      if (!valid(c)) continue;
      if (c.age >= config.poofDuration * 0.5 && c.age < c.transformEnd) {
        for (const s of c.sources) {
          if (s.ref && !s.ref.dead && s.ref.anim) continue;
          if (!G.Camera.sees(s.x, s.y, 120)) continue;
          drawNarukoSprite(ctx, s.x, s.y, c.age + s.seed, c.isHarem, 1, !!s.mirror, 0.9);
        }
      }
    }

    // Floating hearts above charmed enemies
    for (const [e, info] of charmed.entries()) {
      if (!e || e.dead || !G.Camera.sees(e.x, e.y, 80)) continue;
      const headY = e.y - (e.bodyH || 28) - 10;
      const wobble = Math.sin(simClock * 9 + info.seed) * 4;
      drawHeart(ctx, e.x - 6 + wobble, headY, 3, '#ff4d94', 0.94);
      drawHeart(ctx, e.x + 6 - wobble, headY - 4, 2.5, '#ff94c8', 0.88);
    }

    // Smoke, heart, and blood droplets
    for (const p of particles) {
      if (!G.Camera.sees(p.x, p.y, 80)) continue;
      const a = clamp(1 - p.t / p.life, 0, 1);
      if (p.kind === 'smoke') {
        ctx.save();
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(Math.round(p.x), Math.round(p.y), p.r * (0.85 + (p.t / p.life) * 0.7), 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'heart') {
        drawHeart(ctx, p.x, p.y, p.r, p.color, a);
      } else if (p.kind === 'blood') {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        const sz = Math.max(2, Math.round(p.r));
        ctx.fillRect(Math.round(p.x), Math.round(p.y), sz, sz + 2);
        ctx.restore();
      }
    }

    // Draw giant twin-column anime nosebleed geysers ON TOP of smoke!
    drawNosebleedGeysers(ctx);
  }

  function clear(owner) {
    for (let i = casts.length - 1; i >= 0; i--) {
      if (!owner || casts[i].owner === owner) casts.splice(i, 1);
    }
    for (const [e, info] of charmed.entries()) {
      if (!owner || info.owner === owner) charmed.delete(e);
    }
    if (!owner) {
      particles.length = 0;
      geysers.length = 0;
    }
  }

  if (G.Enemy?.prototype?.hurt) {
    const origHurt = G.Enemy.prototype.hurt;
    G.Enemy.prototype.hurt = function(amount, color, dirX, dirY, knock, eff, owner, moveId) {
      const mark = charmed.get(this);
      if (mark && amount > 0 && owner && (owner === mark.owner || owner.owner === mark.owner) && moveId !== ID) {
        amount *= 1 + mark.vuln;
      }
      return origHurt.call(this, amount, color, dirX, dirY, knock, eff, owner, moveId);
    };
  }

  const updateFields = C.updateFields, ground = C.drawGroundFields, air = C.drawAirFields, clearFields = C.clearFields;
  C.updateFields = function(dt) { const r = updateFields.call(this, dt); update(dt); return r; };
  C.drawGroundFields = function(ctx) { ground.call(this, ctx); drawGround(ctx); };
  C.drawAirFields = function(ctx) { air.call(this, ctx); drawAir(ctx); };
  C.clearFields = function(owner) { clearFields.call(this, owner); clear(owner); };
  if (G.DigimonSkills?.clear) {
    const prevClear = G.DigimonSkills.clear;
    G.DigimonSkills.clear = owner => { prevClear(owner); clear(owner); };
  }

  G.NarutoSexyJutsu = {
    config,
    supports: mode => mode === MODE,
    profile,
    canCast,
    cast,
    update,
    clear,
    isCharmed: e => charmed.has(e),
    get casts() { return casts; },
    get charmedCount() { return charmed.size; },
    get particleCount() { return particles.length; },
    get geyserCount() { return geysers.length; }
  };
})();
