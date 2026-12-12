/* Red one-tail Valley of the End chakra cloak VFX: animated swirling flame tail, translucent fox ears, boiling crimson bubbles, feral ground vortex, and fierce shockwave pulses. */
(() => {
  'use strict';
  const G = window.G, TAU = Math.PI * 2;
  const snap = value => Math.round(value / 2) * 2;

  function drawTail(ctx, x, y, age, direction, scale = 1, alpha = 1) {
    const angles = [Math.PI / 2, Math.PI / 4, 0, -Math.PI / 4, -Math.PI / 2, -Math.PI * 3 / 4, Math.PI, Math.PI * 3 / 4];
    const angle = angles[direction] ?? 0;
    const back = -Math.cos(angle);
    const side = Math.abs(back) < .25 ? (direction === 4 ? 1 : -1) : Math.sign(back);
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const sway = Math.sin(age * 6.5 - t * 4.2) * 8 * t;
      const px = side * (6 + 44 * t + Math.sin(t * Math.PI) * 10) + sway;
      const py = -16 - 46 * t + Math.sin(t * Math.PI) * 18 - Math.sin(angle) * 6 * t;
      pts.push([px, py]);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha * .88;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [color, wMult, aMult] of [['#8f0e18', 1.0, .85], ['#eb2620', .72, .92], ['#ff8833', .36, .95]]) {
      for (let i = 0; i < pts.length - 1; i++) {
        const t = i / (pts.length - 1);
        const w = Math.max(2, (16 * (1 - t * .82) + Math.sin(t * Math.PI) * 5) * wMult);
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha * aMult * (1 - t * .15);
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawFoxEar(ctx, bx, by, tx, ty, w, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha * .85;
    ctx.fillStyle = '#d91c24';
    ctx.beginPath();
    ctx.moveTo(bx - w, by);
    ctx.quadraticCurveTo(bx - w * .6, (by + ty) * .5, tx, ty);
    ctx.quadraticCurveTo(bx + w * .6, (by + ty) * .5, bx + w, by);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = alpha * .75;
    ctx.fillStyle = '#ff7b33';
    ctx.beginPath();
    ctx.moveTo(bx - w * .52, by - 1);
    ctx.lineTo(tx, ty + 3);
    ctx.lineTo(bx + w * .52, by - 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawOverlay(ctx, x, y, age, direction, scale = 1, alpha = 1, isClone = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Translucent crimson chakra fox ears rising above Naruto's spiky hair
    const earBob = Math.sin(age * 11) * 1.4;
    const headTop = -49;
    drawFoxEar(ctx, -8, headTop + 4, -15, headTop - 13 + earBob, 6, alpha);
    drawFoxEar(ctx, 8, headTop + 4, 15, headTop - 13 - earBob, 6, alpha);

    // Subtle translucent crimson chakra sheen wrapping the moving silhouette
    ctx.globalAlpha = alpha * (.16 + Math.sin(age * 10) * .04);
    ctx.fillStyle = '#ff3822';
    ctx.beginPath();
    ctx.ellipse(0, -27, 15, 25, 0, 0, TAU);
    ctx.fill();

    // Glowing red Kyuubi eyes when facing forward/side
    if (direction !== 4) {
      const lookX = direction === 2 ? 3 : direction === 6 ? -3 : 0;
      ctx.globalAlpha = alpha * .92;
      ctx.fillStyle = '#ff2222';
      ctx.fillRect(snap(-5 + lookX), snap(-39), 3, 2);
      ctx.fillRect(snap(2 + lookX), snap(-39), 3, 2);
    }

    // Boiling crimson chakra bubbles clinging to the moving body
    const count = isClone ? 6 : 12;
    for (let i = 0; i < count; i++) {
      const life = (age * 1.2 + i * .173) % 1;
      const side = i % 2 ? -1 : 1;
      const bx = side * (10 + (i % 3) * 4 + Math.sin(age * 7 + i * 2.1) * 3);
      const by = -6 - life * 52;
      const r = (1 - life) * (i % 3 === 0 ? 4 : 2.6);
      ctx.globalAlpha = alpha * (1 - life) * .85;
      ctx.fillStyle = i % 3 === 0 ? '#ff9944' : i % 3 === 1 ? '#ff2c24' : '#b8101c';
      ctx.beginPath();
      ctx.arc(snap(bx), snap(by), Math.max(1.4, r), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPulse(ctx, radius, flash) {
    if (!(flash > 0)) return;
    const t = 1 - Math.min(1, flash / .18);
    const r = Math.max(20, Math.min(500, radius)) * (.45 + t * .55);
    ctx.save();
    ctx.globalAlpha *= (1 - t) * .30;
    ctx.fillStyle = '#e62222';
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * .72, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = Math.min(1, (1 - t) * .92);
    ctx.strokeStyle = '#ff9855'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * .72, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ff2a2a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, r * .74, r * .53, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function draw(ctx, f, ground) {
    const owner = f.owner;
    if (!owner?.anim || owner.dead || !(owner.hp > 0) || !Number.isFinite(owner.x) || !Number.isFinite(owner.y)) return;
    const age = Math.max(0, f.age || 0), scale = Math.min(1.4, Math.max(.65, owner.anim.scale ?? 1));
    const fade = Math.max(0, Math.min(1, age / .2, (f.ttl - age) / .3));
    if (!fade) return;

    ctx.save();
    ctx.translate(owner.x, owner.y);
    ctx.globalAlpha *= fade;

    if (ground) {
      // Swirling Valley of the End dark-crimson chakra ground vortex
      const pulse = 1 + Math.sin(age * 9) * .08;
      ctx.save();
      ctx.globalAlpha *= .28;
      ctx.fillStyle = '#c8141e';
      ctx.beginPath(); ctx.ellipse(0, 0, 32 * scale * pulse, 20 * scale * pulse, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha *= 2.2;
      ctx.strokeStyle = '#ff4b2b'; ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const a0 = age * 4.5 + i * TAU / 3;
        ctx.beginPath(); ctx.ellipse(0, 0, 28 * scale * pulse, 17 * scale * pulse, 0, a0, a0 + 1.2); ctx.stroke();
      }
      ctx.restore();
      drawPulse(ctx, f.m?.radius || 96, f.pulseFlash);
    }
    ctx.restore();
  }

  G.NarutoCloakVFX = { draw, drawTail, drawOverlay };
})();
