/* Momochi Zabuza (dex 30029) unified 2-head chibi pixel-art runtime — Kubikiribōchō cleaver, Demon Form & VFX props. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const META_URL = BASE + 'zabuza-frames.json?v=zabuza20270102v11';
  const WALK_CYCLE = ['run1', 'idle', 'run2', 'idle'];
  const FRONT_WALK = ['frontIdle', 'frontRun1'];
  const BACK_WALK = ['backIdle', 'backRun1'];

  let metadata = null;
  let loadPromise = null;
  const images = { body: null, props: null };
  const whiteCache = new WeakMap();
  const waterCloneCache = new WeakMap();

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load ' + src));
      img.src = src;
    });
  }

  function whiteImage(img) {
    if (!img) return null;
    if (whiteCache.has(img)) return whiteCache.get(img);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, c.width, c.height);
    whiteCache.set(img, c);
    return c;
  }

  function waterCloneImage(img) {
    if (!img) return null;
    if (waterCloneCache.has(img)) return waterCloneCache.get(img);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    const g = x.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, 'rgba(186, 230, 253, 0.72)');
    g.addColorStop(0.55, 'rgba(56, 189, 248, 0.76)');
    g.addColorStop(1, 'rgba(14, 116, 144, 0.84)');
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
    waterCloneCache.set(img, c);
    return c;
  }

  const blackCache = new WeakMap();
  function shadowImage(img) {
    if (!img) return null;
    if (blackCache.has(img)) return blackCache.get(img);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = '#0f172a';
    x.fillRect(0, 0, c.width, c.height);
    blackCache.set(img, c);
    return c;
  }

  function load() {
    if (loadPromise) return loadPromise;
    loadPromise = fetch(META_URL)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(async meta => {
        metadata = meta;
        const [bodyImg, propsImg] = await Promise.all([
          loadImage(BASE + meta.sheets.body.source + '?h=' + meta.sheets.body.sha256.slice(0, 10)),
          loadImage(BASE + meta.sheets.props.source + '?h=' + meta.sheets.props.sha256.slice(0, 10)),
        ]);
        images.body = bodyImg;
        images.props = propsImg;
        return meta;
      })
      .catch(err => {
        loadPromise = null;
        console.warn('[ZabuzaArt] load failed', err);
        throw err;
      });
    return loadPromise;
  }

  function pickFrame(opts) {
    const state = opts.state || 'idle';
    const time = Math.max(0, Number(opts.time) || 0);
    const dir = opts.dir || 0;
    const pose = opts.pose || null;
    const demon = !!opts.demon;

    const d = ((dir % 8) + 8) % 8;
    const flipLeft = d >= 5;

    if (state === 'faint') return { key: 'hurt', flip: flipLeft, faintTilt: true };
    if (state === 'hurt') return { key: 'hurt', flip: flipLeft };

    if (pose) {
      const aim = pose.aim ?? 0;
      const flip = Math.cos(aim) < -0.15;
      if (pose.kind === 'demon') return { key: 'demonForm', flip };
      if (pose.kind === 'mistDash') return { key: 'mistDash', flip };
      if (pose.kind === 'cleaveWindup') return { key: demon ? 'demonForm' : 'cleaveWindup', flip };
      if (pose.kind === 'cleaveSwing') return { key: demon ? 'demonForm' : 'cleaveSwing', flip };
      if (pose.kind === 'prison') return { key: demon ? 'demonForm' : 'cleaveWindup', flip };
    }

    if (demon) {
      return { key: 'demonForm', flip: flipLeft };
    }

    const isWalk = state === 'walk';
    if (d === 0) {
      return { key: isWalk ? FRONT_WALK[Math.floor(time * 7) % FRONT_WALK.length] : 'frontIdle', flip: false };
    }
    if (d === 4) {
      return { key: isWalk ? BACK_WALK[Math.floor(time * 7) % BACK_WALK.length] : 'backIdle', flip: false };
    }
    const key = isWalk ? WALK_CYCLE[Math.floor(time * 8.5) % WALK_CYCLE.length] : 'idle';
    return { key, flip: flipLeft };
  }

  function drawDemonAura(ctx, x, y, opts = {}) {
    if (!metadata || !images.props) return false;
    const fr = metadata.sheets.props.frames.demonAura;
    if (!fr) return false;
    const [sx, sy, sw, sh] = fr.rect;
    const size = opts.size || 96;
    const alpha = opts.alpha ?? 0.55;
    const scale = size / Math.max(1, sw);
    const dw = sw * scale, dh = sh * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (opts.rotation) ctx.rotate(opts.rotation);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(images.props, sx, sy, sw, sh, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return true;
  }

  function drawProp(ctx, key, x, y, opts = {}) {
    if (!metadata || !images.props) return false;
    const fr = metadata.sheets.props.frames[key];
    if (!fr) return false;
    const [sx, sy, sw, sh] = fr.rect;
    const size = opts.size || 48;
    const scale = size / Math.max(1, Math.max(fr.visibleWidth || sw, fr.visibleHeight || sh));
    const dw = sw * scale * (opts.scaleX ?? 1);
    const dh = sh * scale * (opts.scaleY ?? 1);
    ctx.save();
    ctx.globalAlpha = opts.alpha ?? 1;
    ctx.translate(x, y);
    if (opts.rotation) ctx.rotate(opts.rotation);
    if (opts.flipX) ctx.scale(-1, 1);
    if (opts.flipY) ctx.scale(1, -1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(images.props, sx, sy, sw, sh, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return true;
  }

  // Hand/grip poses (relative to anchor at targetH = 64px) for blade-free atlas-v3.png + 2.5x Kubikiribōchō.
  const CARRY_POSE = {
    idle:         { gx: 15, gy: -24, ang: -2.80, layer: 'behind', flipBlade: true  },
    run1:         { gx: 3,  gy: -22, ang: 2.86,  layer: 'behind', flipBlade: false },
    run2:         { gx: 3,  gy: -22, ang: 2.86,  layer: 'behind', flipBlade: false },
    frontIdle:    { gx: -8, gy: -12, ang: -0.78, layer: 'behind', flipBlade: false }, // classic diagonal shoulder carry!
    frontRun1:    { gx: 7,  gy: -19, ang: -0.72, layer: 'behind', flipBlade: false },
    backIdle:     { gx: 15, gy: -38, ang: 2.34,  layer: 'front',  flipBlade: false },
    backRun1:     { gx: 15, gy: -38, ang: 2.34,  layer: 'front',  flipBlade: false },
    cleaveWindup: { gx: 11, gy: -26, ang: -2.42, layer: 'behind', flipBlade: true  },
    cleaveSwing:  { gx: 7,  gy: -18, ang: -0.35, layer: 'behind', flipBlade: false },
    mistDash:     { gx: 0,  gy: -18, ang: 2.84,  layer: 'behind', flipBlade: false },
    hurt:         { gx: 7,  gy: -20, ang: -0.88, layer: 'behind', flipBlade: false },
    demonForm:    { gx: -6, gy: -14, ang: -0.78, layer: 'behind', flipBlade: false }, // diagonal crimson carry!
  };

  /**
   * Draw a crisp hollow cel-shaded anime slash smear on a 2.5D horizontal plane (`scaleY = isoY`).
   * Keeps the center completely hollow so Zabuza's face and body are NEVER obscured by a muddy blob.
   */
  function drawAnimeSlashSmear(ctx, cx, cy, innerR, outerR, tipAng, trailSpan, style, alpha, isoY = 0.46, dirSign = 1, comboHit = 1) {
    if (alpha <= 0.02 || trailSpan <= 0.05) return;
    const isDemon = style === 'demon';
    const isBlood = style === 'blood';
    const isCombo2 = comboHit === 2;
    const isCombo3 = comboHit >= 3;
    const colOuter = isCombo3 ? '#ea580c' : isDemon ? '#be123c' : isBlood ? '#991b1b' : '#475569';
    const colMid   = isCombo3 ? '#fb923c' : isDemon ? '#ff4d6d' : isBlood ? '#ef4444' : '#cbd5e1';
    const colCore  = isCombo3 ? '#fffbeb' : isDemon ? '#fff1f2' : isBlood ? '#fecaca' : '#f8fafc';
    const steps = 28;

    const buildCrescent = (rInScale, rOutScale, spanMul) => {
      const sp = trailSpan * spanMul;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const a = tipAng - dirSign * sp * f;
        // Razor leading edge tapering down to a needle tail
        const rOut = outerR * (rOutScale - f * 0.06);
        const px = Math.cos(a) * rOut;
        const py = Math.sin(a) * rOut;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = steps; i >= 0; i--) {
        const f = i / steps;
        const a = tipAng - dirSign * sp * f;
        const widthRatio = Math.pow(1 - f, 0.72);
        const rOut = outerR * (rOutScale - f * 0.06);
        const rIn = rOut - (outerR - innerR) * rInScale * widthRatio;
        ctx.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      ctx.closePath();
    };

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, isoY);

    // 1. Outer wind/mist crescent
    ctx.globalAlpha = alpha * 0.44;
    ctx.fillStyle = colOuter;
    buildCrescent(1.06, 1.04, 1.0);
    ctx.fill();

    // 2. Sharp mid cel-shaded blade ribbon
    ctx.globalAlpha = alpha * 0.78;
    ctx.fillStyle = colMid;
    buildCrescent(0.68, 1.01, 0.86);
    ctx.fill();

    // 3. Hot leading-edge steel/crimson glint crescent
    ctx.globalAlpha = alpha * 0.94;
    ctx.fillStyle = colCore;
    buildCrescent(0.28, 1.0, 0.62);
    ctx.fill();

    // 4. Crisp white (gold-white on combo #2, blazing flame-gold on combo #3) outer speedline arc + thin inner wind line
    ctx.globalAlpha = alpha * (isCombo3 ? 0.98 : 0.92);
    ctx.strokeStyle = isCombo3 ? '#fef08a' : (isCombo2 && !isDemon) ? '#fef08a' : '#ffffff';
    ctx.lineWidth = isCombo3 ? 4.2 : isCombo2 ? 3.8 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (dirSign >= 0) ctx.arc(0, 0, outerR * 1.02, tipAng - trailSpan * 0.64, tipAng + 0.04, false);
    else ctx.arc(0, 0, outerR * 1.02, tipAng + trailSpan * 0.64, tipAng - 0.04, true);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = isCombo3 ? '#fdba74' : isDemon ? '#fda4af' : (isCombo2 ? '#fde047' : '#e2e8f0');
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (dirSign >= 0) ctx.arc(0, 0, innerR + (outerR - innerR) * 0.22, tipAng - trailSpan * 0.92, tipAng - trailSpan * 0.14, false);
    else ctx.arc(0, 0, innerR + (outerR - innerR) * 0.22, tipAng + trailSpan * 0.92, tipAng + trailSpan * 0.14, true);
    ctx.stroke();

    ctx.restore();
  }

  function drawWindupGlint(ctx, x, y, size, alpha) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.35);
    ctx.lineTo(size * 0.22, -size * 0.22);
    ctx.lineTo(size * 1.35, 0);
    ctx.lineTo(size * 0.22, size * 0.22);
    ctx.lineTo(0, size * 1.35);
    ctx.lineTo(-size * 0.22, size * 0.22);
    ctx.lineTo(-size * 1.35, 0);
    ctx.lineTo(-size * 0.22, -size * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCarryBlade(ctx, key, x, y, bobY, targetH, flip, opts = {}) {
    const pose = CARRY_POSE[key] || CARRY_POSE.idle;
    const isDemon = !!opts.demon;
    const bloodTier = Math.max(0, Math.min(3, opts.bloodTier || 0));
    const bladeKey = (isDemon || bloodTier >= 2) ? 'kubikiriBlood' : 'kubikiri';
    const carryLen = targetH * 2.5 * (1 + bloodTier * 0.08) * (isDemon ? 1.15 : 1);
    const k = targetH / 64;
    const gx = x + (flip ? -pose.gx : pose.gx) * k;
    const gy = y + bobY + pose.gy * k;
    const ang = flip ? (Math.PI - pose.ang) : pose.ang;
    const flipBlade = flip ? !pose.flipBlade : pose.flipBlade;
    if (opts.shadowOnly) {
      drawBlade(ctx, 'kubikiri', gx, y + 3, carryLen, ang, {
        shadow: true,
        scaleY: 0.58,
        alpha: 0.22 * (opts.alpha ?? 1),
        flipBlade,
      });
      return;
    }
    drawBlade(ctx, bladeKey, gx, gy, carryLen, ang, {
      alpha: opts.alpha ?? 1,
      flipBlade,
    });
  }

  function draw(ctx, actor, opts = {}) {
    if (!metadata || !images.body) {
      void load();
      return false;
    }
    const { key, flip, faintTilt } = pickFrame(opts);
    const sheet = metadata.sheets.body;
    const fr = sheet.frames[key] || sheet.frames.idle;
    if (!fr) return false;

    const targetH = opts.height || 64;
    const scale = targetH / (fr.bodyHeight || sheet.bodyHeight || 90);
    const [sx, sy, sw, sh] = fr.rect;
    const [ax, ay] = fr.anchor;
    const alpha = opts.alpha ?? 1;
    const bloodTier = Math.max(0, Math.min(3, opts.bloodTier || 0));
    const isDemon = !!opts.demon;
    const isWalk = (opts.state || 'idle') === 'walk';
    const time = Math.max(0, Number(opts.time) || 0);
    const showCarryBlade = !opts.swinging && !faintTilt && !opts.flash;
    const carryPose = CARRY_POSE[key] || CARRY_POSE.idle;

    // Behind-character Oni aura during Demon Awakening
    if (isDemon) {
      const pulse = 1 + Math.sin(time * 8) * 0.08;
      drawDemonAura(ctx, opts.x, opts.y - targetH * 0.62, {
        size: targetH * 1.65 * pulse,
        alpha: 0.42 * alpha,
      });
    } else if (bloodTier >= 2) {
      ctx.save();
      ctx.globalAlpha = (bloodTier === 3 ? 0.30 : 0.18) * alpha;
      ctx.strokeStyle = bloodTier === 3 ? '#ff3b5c' : '#dc2626';
      ctx.lineWidth = bloodTier === 3 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.ellipse(opts.x, opts.y - 2, 18 + bloodTier * 4, 8 + bloodTier * 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const bobY = isWalk ? -Math.abs(Math.sin(time * 11)) * 2.5 : 0;
    const drawImg = opts.flash ? whiteImage(images.body) : images.body;

    // Unified 2.5D horizontal heavy cleave (3-phase anime timing + hollow razor smear + ZERO face overlap!)
    if (opts.swing && !faintTilt && !opts.flash) {
      const sw = opts.swing;
      const p = Math.max(0, Math.min(1, Number(sw.progress) || 0));
      const aim = Number(sw.aim) || 0;
      const spinSpan = sw.spinFull ? Math.PI * 2.0 : Math.max(Math.PI * 1.38, Math.min(Math.PI * 1.9, Number(sw.arcRad) || Math.PI * 1.55));
      const dirSign = sw.reverse ? -1 : 1;
      const comboHit = sw.comboHit || 1;
      const isComboFast = comboHit >= 2;
      const baseStart = aim - dirSign * spinSpan * 0.5;
      const baseEnd = aim + dirSign * spinSpan * 0.5;
      const k = targetH / 64;
      const SWEEP_ISO = 0.46; // authentic 2.5D horizontal slash plane
      const planeY = opts.y + bobY - 18 * k; // waist-height pivot so blade NEVER covers Zabuza's face!
      const bladeLen = Math.max(targetH * 2.5, Math.min(340, (Number(sw.radius) || 122) * 1.25));
      const tier = Math.max(bloodTier, sw.tier || 0);
      const demonMode = !!(isDemon || sw.demon);
      const bladeKey = (demonMode || tier >= 2) ? 'kubikiriBlood' : 'kubikiri';
      const smearStyle = demonMode ? 'demon' : tier >= 2 ? 'blood' : 'normal';

      // 3-phase 30kg heavy blade timing: snappier windup on combo hits #2/#3
      const windEnd = isComboFast ? 0.10 : 0.16;
      let ang = baseStart;
      let smearAlpha = 0;
      let trailSpan = 0;
      let glintAlpha = 0;
      let spinKey = demonMode ? 'demonForm' : 'cleaveSwing';
      let spinFlip = Math.cos(aim) < 0;

      if (p < windEnd) {
        const u = p / windEnd;
        ang = baseStart - dirSign * 0.24 * Math.sin(u * Math.PI * 0.5);
        spinKey = demonMode ? 'demonForm' : 'cleaveWindup';
        spinFlip = Math.cos(ang) > 0; // face away from coiled blade
        if (p > windEnd * 0.35) glintAlpha = Math.sin(((p - windEnd * 0.35) / (windEnd * 0.65)) * Math.PI) * 0.95;
      } else if (p < 0.64) {
        const t = (p - windEnd) / (0.64 - windEnd);
        const ease = 1 - Math.pow(1 - t, 3.2);
        ang = baseStart + dirSign * spinSpan * ease;
        trailSpan = Math.min(2.25, spinSpan * (0.24 + 0.56 * Math.sin(t * Math.PI * 0.85)));
        smearAlpha = alpha * Math.min(1, t * 5.0) * (1 - Math.max(0, t - 0.72) * 0.8);
        if (!demonMode) {
          if (Math.sin(ang) < -0.78) { spinKey = 'backIdle'; spinFlip = false; }
          else { spinKey = 'cleaveSwing'; spinFlip = Math.cos(ang) < 0; }
        } else {
          spinFlip = Math.cos(ang) < 0;
        }
      } else {
        const u = (p - 0.64) / 0.36;
        ang = baseEnd + dirSign * 0.06 * Math.sin(u * Math.PI); // heavy 30kg settle recoil
        trailSpan = Math.min(2.25, spinSpan * 0.48) * (1 - u * 0.45);
        smearAlpha = alpha * (1 - u) * 0.72;
        spinKey = demonMode ? 'demonForm' : 'cleaveSwing';
        spinFlip = Math.cos(ang) < 0;
      }

      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const handX = opts.x + cosA * 10 * k;
      const handY = planeY + sinA * 10 * k * SWEEP_ISO;
      const sfr = sheet.frames[spinKey] || fr;
      const [ssx, ssy, ssw, ssh] = sfr.rect;
      const [sax, say] = sfr.anchor;
      const sScale = targetH / (sfr.bodyHeight || sheet.bodyHeight || 90);

      // Grounded 2.5D blade shadow directly on floor ellipse
      drawBlade(ctx, 'kubikiri', opts.x + cosA * 8 * k, opts.y + 3, bladeLen, ang, {
        shadow: true,
        scaleY: SWEEP_ISO,
        alpha: 0.22 * alpha,
      });

      const behindBody = sinA < 0.08;
      if (behindBody) {
        drawAnimeSlashSmear(ctx, opts.x, planeY, bladeLen * 0.46, bladeLen * 1.04, ang, trailSpan, smearStyle, smearAlpha, SWEEP_ISO, dirSign, comboHit);
        drawBlade(ctx, bladeKey, handX, handY, bladeLen, ang, { scaleY: SWEEP_ISO, alpha });
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(opts.x, opts.y + bobY);
      if (spinFlip) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(drawImg, ssx, ssy, ssw, ssh, -sax * sScale, -say * sScale, ssw * sScale, ssh * sScale);
      ctx.restore();
      if (!behindBody) {
        drawBlade(ctx, bladeKey, handX, handY, bladeLen, ang, { scaleY: SWEEP_ISO, alpha });
        drawAnimeSlashSmear(ctx, opts.x, planeY, bladeLen * 0.46, bladeLen * 1.04, ang, trailSpan, smearStyle, smearAlpha, SWEEP_ISO, dirSign, comboHit);
      }

      if (glintAlpha > 0.02) {
        drawWindupGlint(ctx, handX + cosA * bladeLen * 0.68, handY + sinA * bladeLen * 0.68 * SWEEP_ISO, 10 * k, glintAlpha);
      }
      return true;
    }

    // Grounded 2.5D shadow + behind-body towering 2.5x Kubikiribōchō
    if (showCarryBlade) {
      drawCarryBlade(ctx, key, opts.x, opts.y, bobY, targetH, flip, { bloodTier, demon: isDemon, alpha, shadowOnly: true });
      if (carryPose.layer === 'behind') {
        drawCarryBlade(ctx, key, opts.x, opts.y, bobY, targetH, flip, { bloodTier, demon: isDemon, alpha });
      }
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(opts.x, opts.y + bobY);
    if (faintTilt) ctx.rotate(flip ? 1.15 : -1.15);
    if (flip) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(drawImg, sx, sy, sw, sh, -ax * scale, -ay * scale, sw * scale, sh * scale);
    ctx.restore();

    // Front-layer towering 2.5x Kubikiribōchō (back/swing/frontRun poses)
    if (showCarryBlade && carryPose.layer === 'front') {
      drawCarryBlade(ctx, key, opts.x, opts.y, bobY, targetH, flip, { bloodTier, demon: isDemon, alpha });
    }
    return true;
  }

  /** Draw translucent blue Water Clone (水分身) standing on a 2.5D ripple puddle holding hand-seals. */
  function drawWaterClone(ctx, x, y, opts = {}) {
    if (!metadata || !images.body) return false;
    const sheet = metadata.sheets.body;
    const key = opts.pose === 'cast' ? 'cleaveWindup' : (opts.pose || 'frontIdle');
    const fr = sheet.frames[key] || sheet.frames.idle;
    if (!fr) return false;
    const targetH = opts.height || 58;
    const scale = targetH / (fr.bodyHeight || sheet.bodyHeight || 90);
    const [sx, sy, sw, sh] = fr.rect;
    const [ax, ay] = fr.anchor;
    const alpha = opts.alpha ?? 0.72;
    const time = Math.max(0, Number(opts.time) || 0);
    const flip = !!opts.flip;
    const ripple = Math.sin(time * 7.5) * 1.4;

    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    ctx.translate(x, y);
    // 2.5D foreshortened cyan water puddle under the clone's feet
    ctx.save();
    ctx.scale(1, 0.58);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 0, 18 + Math.sin(time * 5) * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13 + ((time * 16) % 10), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Soft water-tint body silhouette with subtle vertical bob
    ctx.globalAlpha = alpha;
    if (flip) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    const img = waterCloneImage(images.body);
    ctx.drawImage(img, sx, sy, sw, sh, -ax * scale, -ay * scale + ripple, sw * scale, sh * scale);
    ctx.restore();
    return true;
  }

  /** Draw Kubikiribōchō pivoted at its handle near (x, y) sweeping out to full `length` px along `angle`. */
  function drawBlade(ctx, key, x, y, length, angle, opts = {}) {
    if (!metadata || !images.props) return false;
    const fr = metadata.sheets.props.frames[key] || metadata.sheets.props.frames.kubikiri;
    if (!fr) return false;
    const [sx, sy, sw, sh] = fr.rect;
    // The prop blade runs bottom-left (handle pommel) -> top-right (blade tip) at ~-45 deg (-PI/4).
    const diag = Math.hypot(fr.visibleWidth || sw, fr.visibleHeight || sh);
    const scale = length / Math.max(1, diag * 0.88);
    const dw = sw * scale, dh = sh * scale;
    const drawImg = opts.shadow ? shadowImage(images.props) : images.props;
    ctx.save();
    ctx.globalAlpha = opts.alpha ?? 1;
    ctx.translate(x, y);
    if (opts.scaleY != null && opts.scaleY !== 1) ctx.scale(1, opts.scaleY);
    ctx.rotate(angle);
    if (opts.flipBlade) ctx.scale(1, -1);
    ctx.rotate(Math.PI * 0.25); // align bottom-left->top-right sprite along +X (`angle`)
    ctx.imageSmoothingEnabled = false;
    // Pivot near handle pommel (bottom-left ~16%, 84% of sprite rect)
    ctx.drawImage(drawImg, sx, sy, sw, sh, -dw * 0.16, -dh * 0.84, dw, dh);
    ctx.restore();
    return true;
  }

  G.ZabuzaArt = {
    load,
    get ready() { return !!(metadata && images.body && images.props); },
    draw,
    drawWaterClone,
    drawProp,
    drawBlade,
    drawDemonAura,
  };
})();
