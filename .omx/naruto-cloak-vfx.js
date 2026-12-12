/* Red one-tail Valley of the End chakra cloak VFX: boiling crimson aura, rising bubbles, feral ground vortex, and fierce shockwave pulses. */
(() => {
  'use strict';
  const G = window.G, TAU = Math.PI * 2;
  const snap = value => Math.round(value / 2) * 2;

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
      // Swirling Valley of the End dark-crimson chakra ground aura
      const pulse = 1 + Math.sin(age * 9) * .08;
      ctx.save();
      ctx.globalAlpha *= .26;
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
    } else {
      // Boiling crimson chakra bubbles & feral flame wisps rising around Naruto
      ctx.save();
      ctx.scale(scale, scale);
      for (let i = 0; i < 16; i++) {
        const life = (age * 1.15 + i * .137) % 1;
        const side = i % 2 ? -1 : 1;
        const spread = 12 + (i % 4) * 5;
        const x = side * (spread + Math.sin(age * 6 + i * 2.3) * 4);
        const y = -6 - life * 58;
        const r = (1 - life) * (i % 3 === 0 ? 4.5 : 3);
        ctx.globalAlpha = (1 - life) * .82;
        ctx.fillStyle = i % 3 === 0 ? '#ff9944' : i % 3 === 1 ? '#ff3322' : '#b8101c';
        ctx.beginPath(); ctx.arc(snap(x), snap(y), Math.max(1.5, r), 0, TAU); ctx.fill();
        if (i % 3 === 0) {
          ctx.fillStyle = '#fff0b0';
          ctx.fillRect(snap(x) - 1, snap(y) - 1, 2, 2);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  G.NarutoCloakVFX = { draw };
})();
