/* Crisp 2px pixel-art Valley of the End One-Tail chakra cloak VFX: no smooth vector strokes or blur, matching the game's native pixel grid. */
(() => {
  'use strict';
  const G = window.G, TAU = Math.PI * 2;
  const P = 2;
  const snap = value => Math.round(value / P) * P;

  function drawTail(ctx, x, y, age, direction, scale = 1, alpha = 1) {
    // 8-direction exact facing angles: 0:down, 1:down-right, 2:right, 3:up-right, 4:up, 5:up-left, 6:left, 7:down-left
    const angles = [Math.PI / 2, Math.PI / 4, 0, -Math.PI / 4, -Math.PI / 2, -Math.PI * 3 / 4, Math.PI, Math.PI * 3 / 4];
    const angle = angles[direction] ?? Math.PI / 2;
    const bx = -Math.cos(angle), by = -Math.sin(angle);
    // Perpendicular vector for S-curve flame wave
    const nx = -by, ny = bx;
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const len = 6 + 38 * t;
      const sway = Math.sin(age * 6.5 - t * 4.0) * 7 * t + Math.sin(t * Math.PI) * 5 * (bx >= 0 ? 1 : -1);
      // Extend behind facing direction + natural upward flame lift
      const px = bx * len + nx * sway;
      const py = -15 + by * len * 0.72 + ny * sway * 0.65 - 18 * t;
      pts.push([px, py, t]);
    }
    ctx.save();
    ctx.translate(snap(x), snap(y));
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;
    // Pixel-snapped 3-pass translucent chakra flame tail: dark outline -> crimson body -> bright orange-gold core
    for (const [color, factor, aMult] of [['#8f141e', 1.0, .42], ['#f03228', .72, .50], ['#ff9e48', .36, .58]]) {
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha * aMult;
      for (const [px, py, t] of pts) {
        const w = Math.max(P, snap((14 * (1 - t * .78) + Math.sin(t * Math.PI) * 3) * factor));
        ctx.fillRect(snap(px - w / 2), snap(py - w / 2), w, w);
      }
    }
    ctx.restore();
  }

  function drawOverlay(ctx, x, y, age, direction, scale = 1, alpha = 1, isClone = false) {
    ctx.save();
    ctx.translate(snap(x), snap(y));
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;

    // Glowing red pixel eyes when not facing away
    if (direction !== 4) {
      const lookX = direction === 2 ? 2 : direction === 6 ? -2 : 0;
      ctx.globalAlpha = alpha * .95;
      ctx.fillStyle = '#ff2424';
      ctx.fillRect(snap(-5 + lookX), snap(-39), P * 1.5, P);
      ctx.fillRect(snap(2 + lookX), snap(-39), P * 1.5, P);
    }

    // Crisp 2px pixel boiling crimson motes rising around Naruto
    const count = isClone ? 5 : 10;
    for (let i = 0; i < count; i++) {
      const life = (age * 1.1 + i * .193) % 1;
      const side = i % 2 ? -1 : 1;
      const bx = side * (11 + (i % 3) * 4 + Math.sin(age * 6 + i * 2.1) * 2);
      const by = -6 - life * 48;
      const sz = life < .6 ? (i % 3 === 0 ? 4 : 2) : 2;
      ctx.globalAlpha = alpha * (1 - life) * .88;
      ctx.fillStyle = i % 3 === 0 ? '#ff9944' : i % 3 === 1 ? '#e82e25' : '#8a141c';
      ctx.fillRect(snap(bx), snap(by), sz, sz);
    }
    ctx.restore();
  }

  function drawPulse(ctx, radius, flash) {
    if (!(flash > 0)) return;
    const t = 1 - Math.min(1, flash / .18);
    const r = Math.max(20, Math.min(500, radius)) * (.45 + t * .55);
    ctx.save();
    ctx.globalAlpha *= (1 - t) * .85;
    for (let i = 0; i < 36; i++) {
      const a = i * TAU / 36 + t * .8;
      ctx.fillStyle = i % 2 === 0 ? '#ff8c42' : '#e82e25';
      ctx.fillRect(snap(Math.cos(a) * r), snap(Math.sin(a) * r * .72), 4, 4);
      ctx.fillStyle = '#ff4433';
      ctx.fillRect(snap(Math.cos(a) * r * .76), snap(Math.sin(a) * r * .55), 2, 2);
    }
    ctx.restore();
  }

  function draw(ctx, f, ground) {
    const owner = f.owner;
    if (!owner?.anim || owner.dead || !(owner.hp > 0) || !Number.isFinite(owner.x) || !Number.isFinite(owner.y)) return;
    const age = Math.max(0, f.age || 0), scale = Math.min(1.4, Math.max(.65, owner.anim.scale ?? 1));
    const fade = Math.max(0, Math.min(1, age / .2, (f.ttl - age) / .3));
    if (!fade) return;

    ctx.save();
    ctx.translate(snap(owner.x), snap(owner.y));
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= fade;

    if (ground) {
      // Crisp pixel-dotted crimson ground chakra ring
      const r = 24 * scale;
      for (let i = 0; i < 16; i++) {
        const a = age * 4 + i * TAU / 16;
        ctx.fillStyle = i % 2 === 0 ? '#e82e25' : '#ff8c42';
        ctx.globalAlpha = fade * .65;
        ctx.fillRect(snap(Math.cos(a) * r), snap(Math.sin(a) * r * .62), 4, 2);
      }
      drawPulse(ctx, f.m?.radius || 96, f.pulseFlash);
    }
    ctx.restore();
  }

  G.NarutoCloakVFX = { draw, drawTail, drawOverlay };
})();
