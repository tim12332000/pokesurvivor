/* Momochi Zabuza (dex 30029) unified 2-head chibi pixel-art runtime — Kubikiribōchō cleaver, Demon Form & VFX props. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const META_URL = BASE + 'zabuza-frames.json?v=zabuza20270102v10';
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
    idle:         { gx: 15, gy: -24, ang: -2.90, layer: 'behind', flipBlade: true  },
    run1:         { gx: 2,  gy: -20, ang: 2.74,  layer: 'behind', flipBlade: false },
    run2:         { gx: 2,  gy: -20, ang: 2.74,  layer: 'behind', flipBlade: false },
    frontIdle:    { gx: 14, gy: -6,  ang: -1.57, layer: 'behind', flipBlade: false },
    frontRun1:    { gx: 7,  gy: -19, ang: -0.95, layer: 'front',  flipBlade: false },
    backIdle:     { gx: 15, gy: -38, ang: 2.34,  layer: 'front',  flipBlade: false },
    backRun1:     { gx: 15, gy: -38, ang: 2.34,  layer: 'front',  flipBlade: false },
    cleaveWindup: { gx: 11, gy: -26, ang: -2.42, layer: 'behind', flipBlade: true  },
    cleaveSwing:  { gx: 7,  gy: -18, ang: -0.42, layer: 'front',  flipBlade: false },
    mistDash:     { gx: 0,  gy: -17, ang: 2.80,  layer: 'behind', flipBlade: false },
    hurt:         { gx: 7,  gy: -20, ang: -1.05, layer: 'behind', flipBlade: false },
    demonForm:    { gx: 8,  gy: -14, ang: -0.95, layer: 'behind', flipBlade: false },
  };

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

    // Unified body + 2.5x Kubikiribōchō spinning cleave (NEVER separates blade from Zabuza!)
    if (opts.swing && !faintTilt && !opts.flash) {
      const sw = opts.swing;
      const p = Math.max(0, Math.min(1, Number(sw.progress) || 0));
      const ease = 1 - Math.pow(1 - p, 2.1);
      const spinSpan = sw.spinFull ? Math.PI * 2.0 : Math.max(Math.PI * 1.65, Number(sw.arcRad) || Math.PI * 1.65);
      const ang = (Number(sw.aim) || 0) - spinSpan * 0.5 + spinSpan * ease;
      const k = targetH / 64;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const bladeLen = Math.max(targetH * 2.5, Math.min(340, (Number(sw.radius) || 122) * 1.25));
      const bladeKey = (isDemon || sw.demon || Math.max(bloodTier, sw.tier || 0) >= 2) ? 'kubikiriBlood' : 'kubikiri';
      const handX = opts.x + cosA * 8 * k;
      const handY = opts.y + bobY - 20 * k + sinA * 5 * k;
      const fadeA = alpha * Math.min(1, (1 - p) * 2.4 + 0.55);

      // 4-way spinning body pose following the swinging blade!
      let spinKey = isDemon || sw.demon ? 'demonForm' : 'cleaveSwing';
      let spinFlip = cosA < 0;
      if (!(isDemon || sw.demon)) {
        if (sinA < -0.62) { spinKey = 'backIdle'; spinFlip = false; }
        else if (sinA > 0.62) { spinKey = 'frontRun1'; spinFlip = cosA < 0; }
      }
      const sfr = sheet.frames[spinKey] || fr;
      const [ssx, ssy, ssw, ssh] = sfr.rect;
      const [sax, say] = sfr.anchor;
      const sScale = targetH / (sfr.bodyHeight || sheet.bodyHeight || 90);

      // 2.5D grounded rotating blade shadow directly beneath Zabuza
      drawBlade(ctx, 'kubikiri', opts.x + cosA * 6 * k, opts.y + 3, bladeLen, ang, {
        shadow: true,
        scaleY: 0.58,
        alpha: 0.25 * fadeA,
      });

      const drawSpinArc = () => {
        const ax = opts.x + cosA * Math.min(bladeLen * 0.56, 115 * k);
        const ay = opts.y + bobY - 16 * k + sinA * Math.min(bladeLen * 0.56, 115 * k) * 0.58;
        drawProp(ctx, 'crimsonArc', ax, ay, {
          size: Math.min(310, bladeLen * 1.15),
          rotation: ang + 0.52,
          scaleY: 0.72,
          alpha: fadeA * ((isDemon || sw.demon) ? 0.85 : ((sw.tier || bloodTier) >= 1 ? 0.72 : 0.42)),
        });
      };

      const behindBody = sinA < 0;
      if (behindBody) {
        drawSpinArc();
        drawBlade(ctx, bladeKey, handX, handY, bladeLen, ang, { alpha });
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(opts.x, opts.y + bobY);
      if (spinFlip) ctx.scale(-1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(drawImg, ssx, ssy, ssw, ssh, -sax * sScale, -say * sScale, ssw * sScale, ssh * sScale);
      ctx.restore();
      if (!behindBody) {
        drawSpinArc();
        drawBlade(ctx, bladeKey, handX, handY, bladeLen, ang, { alpha });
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
