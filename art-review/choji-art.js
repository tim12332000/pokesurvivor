/* Choji Akimichi (dex 30027) v7 — Pre-Drawn 360° Unified Choji+Giant-Arm(s) Attack Pose Sheets & Shippuden Boulder. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const VER = 'choji20261225v7b';
  const META_URL = BASE + 'choji-frames.json?v=' + VER;
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1', 'frontIdle', 'frontRun2'];
  const BACK_WALK = ['backIdle', 'backRun1', 'backIdle', 'backRun2'];
  const TAU = Math.PI * 2;

  let metadata = null;
  let loadPromise = null;
  const images = { body: null, butterfly: null, forms: null, arms: null, attackFist: null, attackPalm: null };
  const whiteCache = new WeakMap();

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load ' + src));
      img.src = src;
    });
  }

  function load() {
    if (loadPromise) return loadPromise;
    loadPromise = fetch(META_URL)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(async meta => {
        metadata = meta;
        const tasks = [
          loadImage(BASE + meta.sheets.body.source + '?v=' + VER).then(img => { images.body = img; }),
        ];
        if (meta.sheets.butterfly) {
          tasks.push(loadImage(BASE + meta.sheets.butterfly.source + '?v=' + VER).then(img => { images.butterfly = img; }).catch(() => {}));
        }
        if (meta.sheets.forms) {
          tasks.push(loadImage(BASE + meta.sheets.forms.source + '?v=' + VER).then(img => { images.forms = img; }).catch(() => {}));
        }
        if (meta.sheets.arms) {
          tasks.push(loadImage(BASE + meta.sheets.arms.source + '?v=' + VER).then(img => { images.arms = img; }).catch(() => {}));
        }
        if (meta.sheets.attackFist) {
          tasks.push(loadImage(BASE + meta.sheets.attackFist.source + '?v=' + VER).then(img => { images.attackFist = img; }).catch(() => {}));
        }
        if (meta.sheets.attackPalm) {
          tasks.push(loadImage(BASE + meta.sheets.attackPalm.source + '?v=' + VER).then(img => { images.attackPalm = img; }).catch(() => {}));
        }
        await Promise.all(tasks);
        api.loaded = true;
        return api;
      })
      .catch(err => {
        console.warn('[ChojiArt] load failed:', err);
        loadPromise = null;
        return null;
      });
    return loadPromise;
  }

  function whiteSheet(img) {
    if (!img) return null;
    if (whiteCache.has(img)) return whiteCache.get(img);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    whiteCache.set(img, c);
    return c;
  }

  function octantFromAngle(ang) {
    let a = Number.isFinite(ang) ? ang : 0;
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    const deg = (a * 180) / Math.PI;
    if (deg >= -22.5 && deg < 22.5) return { dir: 'e', flipX: false };
    if (deg >= 22.5 && deg < 67.5) return { dir: 'se', flipX: false };
    if (deg >= 67.5 && deg < 112.5) return { dir: 's', flipX: false };
    if (deg >= 112.5 && deg < 157.5) return { dir: 'se', flipX: true };
    if (deg >= 157.5 || deg < -157.5) return { dir: 'e', flipX: true };
    if (deg >= -157.5 && deg < -112.5) return { dir: 'ne', flipX: true };
    if (deg >= -112.5 && deg < -67.5) return { dir: 'n', flipX: false };
    return { dir: 'ne', flipX: false };
  }

  function pickUnifiedAttack(cs) {
    if (!cs) return null;
    // Priority 1: Lv.8 Super Expansion Twin Fist Slam
    if (Array.isArray(cs.stomps)) {
      for (let i = cs.stomps.length - 1; i >= 0; i--) {
        const st = cs.stomps[i];
        if (!st || st.delay > 0) continue;
        const oct = octantFromAngle(st.ang ?? Math.PI * 0.5);
        const prog = Math.max(0, Math.min(1, st.age / Math.max(0.05, st.impactAt || 0.3)));
        if (oct.dir === 's' && metadata?.sheets?.attackFist?.frames?.stomp_s && images.attackFist) {
          return { sheetName: 'attackFist', key: 'stomp_s', flipX: false, ang: st.ang ?? Math.PI * 0.5, prog, kind: 'stomp' };
        }
        if (oct.dir === 'n' && metadata?.sheets?.attackFist?.frames?.punch_n && images.attackFist) {
          return { sheetName: 'attackFist', key: 'punch_n', flipX: false, ang: st.ang ?? -Math.PI * 0.5, prog, kind: 'stomp' };
        }
        if (metadata?.sheets?.attackPalm?.frames?.stomp_e && images.attackPalm) {
          return { sheetName: 'attackPalm', key: 'stomp_e', flipX: oct.flipX, ang: st.ang ?? 0, prog, kind: 'stomp' };
        }
      }
    }
    // Priority 2: Lv.4 Dual Cyan Super Open Hand Slap
    if (Array.isArray(cs.palms)) {
      for (let i = cs.palms.length - 1; i >= 0; i--) {
        const p = cs.palms[i];
        if (!p || p.age < 0) continue;
        const oct = octantFromAngle(p.aim ?? 0);
        const key = 'palm_' + oct.dir;
        if (metadata?.sheets?.attackPalm?.frames?.[key] && images.attackPalm) {
          const prog = Math.max(0, Math.min(1, p.age / Math.max(0.05, p.clapAt || 0.25)));
          return { sheetName: 'attackPalm', key, flipX: oct.flipX, ang: p.aim ?? 0, prog, kind: 'palm' };
        }
      }
    }
    // Priority 3: Lv.1 Partial Multi-Size Giant Fist Punch
    if (Array.isArray(cs.punches) && cs.punches.length > 0) {
      const pn = cs.punches[cs.punches.length - 1];
      if (pn) {
        const oct = octantFromAngle(pn.baseAng ?? 0);
        const key = 'punch_' + oct.dir;
        if (metadata?.sheets?.attackFist?.frames?.[key] && images.attackFist) {
          const prog = Math.max(0, Math.min(1, pn.age / Math.max(0.05, pn.dur || 0.28)));
          return { sheetName: 'attackFist', key, flipX: oct.flipX, ang: pn.baseAng ?? 0, prog, kind: 'punch' };
        }
      }
    }
    return null;
  }

  function facingFromDir(dir, pose) {
    if (pose && Number.isFinite(pose.aim)) {
      const c = Math.cos(pose.aim), s = Math.sin(pose.aim);
      if (Math.abs(s) > Math.abs(c) * 1.35) return { view: s < 0 ? 'back' : 'front', flipX: false };
      return { view: 'side', flipX: c < 0 };
    }
    const d = ((dir ?? 0) % 8 + 8) % 8;
    if (d === 0) return { view: 'front', flipX: false };
    if (d === 4) return { view: 'back', flipX: false };
    return { view: 'side', flipX: d >= 5 };
  }

  function pickBaseKey(state, view, time, pose) {
    if (state === 'hurt' || state === 'faint') return 'hurt';
    if (state === 'cast' || pose) {
      const kind = pose?.kind || '';
      if (kind === 'palm' || kind === 'butterfly' || kind === 'stomp') return 'frontCast';
      return view === 'front' ? 'frontCast' : 'cast';
    }
    if (state === 'walk') {
      const step = Math.floor(Math.max(0, time) * 8.5) % 4;
      if (view === 'front') return FRONT_WALK[step];
      if (view === 'back') return BACK_WALK[step];
      return WALK_CYCLE[step];
    }
    if (view === 'front') return 'frontIdle';
    if (view === 'back') return 'backIdle';
    return 'idle';
  }

  function pickButterflyKey(state, view, time, pose) {
    if (state === 'cast' || pose) {
      if (view === 'front') return 'frontBurst';
      return 'cast';
    }
    if (view === 'back') return 'backFly';
    if (view === 'front') return state === 'walk' ? 'frontCharge' : 'frontIdle';
    if (state === 'walk') {
      const step = Math.floor(Math.max(0, time) * 9.0) % 2;
      return step === 0 ? 'dash1' : 'dash2';
    }
    return 'idle';
  }

  function drawGroundShadow(ctx, x, y, rx, ry, alpha = 0.34) {
    ctx.save();
    const g = ctx.createRadialGradient(x, y, rx * 0.12, x, y, rx);
    g.addColorStop(0, `rgba(12, 10, 18, ${alpha})`);
    g.addColorStop(0.68, `rgba(12, 10, 18, ${alpha * 0.48})`);
    g.addColorStop(1, 'rgba(12, 10, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawSheetFrame(ctx, img, frame, x, y, size, opts = {}) {
    if (!img || !frame) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const scale = size / Math.max(frame.visibleWidth || sw, frame.visibleHeight || sh, 1);
    const dw = Math.round(sw * scale);
    const dh = Math.round(sh * scale);

    ctx.save();
    ctx.translate(x, y);
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    if (opts.rot) ctx.rotate(opts.rot);
    if (opts.scaleX || opts.scaleY) ctx.scale(opts.scaleX ?? 1, opts.scaleY ?? 1);
    if (opts.flipX || opts.flipY) ctx.scale(opts.flipX ? -1 : 1, opts.flipY ? -1 : 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const src = opts.flash ? whiteSheet(img) : img;
    ctx.drawImage(src, sx, sy, sw, sh, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return true;
  }

  function drawProp(ctx, key, x, y, size, opts = {}) {
    if (!api.loaded || !metadata?.sheets?.forms || !images.forms) return false;
    return drawSheetFrame(ctx, images.forms, metadata.sheets.forms.frames?.[key], x, y, size, opts);
  }

  /**
   * Draws a cohesive anime expanding arm+hand sprite (armFist / armPalm) from `arms-v1.png`,
   * pinning its crimson samurai shoulder armor cuff directly onto (shX, shY) and extending cleanly
   * to the fist/palm tip at (tipX, tipY) with clamped natural aspect ratio.
   */
  function drawArmSprite(ctx, key, shX, shY, tipX, tipY, opts = {}) {
    if (!api.loaded || !metadata?.sheets?.arms || !images.arms) return false;
    const frame = metadata.sheets.arms.frames?.[key];
    if (!frame) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const dx = tipX - shX;
    const dy = tipY - shY;
    const len = Math.max(24, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    const span = Math.max(1, frame.span || 262);
    const scaleX = len / span;
    const minSY = opts.minScaleY ?? 0.28;
    const maxSY = opts.maxScaleY ?? 0.88;
    const scaleY = Math.max(minSY, Math.min(maxSY, scaleX * (opts.thicknessMul ?? 0.95)));
    const shoulderX = frame.shoulderX ?? 32;
    const midY = frame.midY ?? sh * 0.5;

    ctx.save();
    ctx.translate(shX, shY);
    ctx.rotate(ang);
    if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
    ctx.scale(scaleX, opts.flipY ? -scaleY : scaleY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const src = opts.flash ? whiteSheet(images.arms) : images.arms;
    ctx.drawImage(src, sx, sy, sw, sh, -shoulderX, -midY, sw, sh);
    ctx.restore();
    return true;
  }

  /**
   * Canon Shippuden / Naruto Mobile Spiky Human Bullet Tank renderer!
   * - Horizontal motion: rapidly spins `arms.boulderSpinH` CW right / CCW left with subtle squash/stretch.
   * - Vertical motion: tumbles `arms.boulderSpinV` with rapid alternating wobble & vertical squash/stretch.
   * - Adds Naruto Mobile ground-friction polish: billowing cream/white dust cloud puffs, orange-white
   *   contact sparks spraying off the rim, and crisp cyan-white (or gold for Choza) kinetic speed arcs!
   */
  function drawRollingBoulder(ctx, x, y, diam, rollPhase, dirX = 1, dirY = 0, opts = {}) {
    const r = diam * 0.45;
    const alpha = opts.alpha ?? 1;
    const isChoza = !!opts.isChoza;
    const flame = !!opts.flame;
    const cy = y - r * 0.72;
    const absX = Math.abs(dirX), absY = Math.abs(dirY);
    const horizontal = absX >= absY * 0.85;
    const signX = dirX >= 0 ? 1 : -1;
    const signY = dirY >= 0 ? 1 : -1;

    // 1. Soft 2.5D ground contact shadow
    drawGroundShadow(ctx, x, y + 4, r * 1.15, r * 0.44, 0.44 * alpha);

    // 2. Layered billowing cream/white Naruto Mobile dust plume hugging the ground behind roll direction!
    ctx.save();
    const trailX = horizontal ? -signX : 0;
    const trailY = horizontal ? 0 : -signY;
    for (let i = 0; i < 7; i++) {
      const puffR = r * (0.28 + (i % 3) * 0.14 + i * 0.05);
      const px = x + trailX * r * (0.18 + i * 0.24) + Math.sin(rollPhase * 2.5 + i * 2.1) * r * (horizontal ? 0.18 : 0.42);
      const py = y + 2 - puffR * 0.22 + trailY * r * (0.12 + i * 0.16) + Math.cos(rollPhase * 3 + i * 1.4) * r * 0.08;
      const pg = ctx.createRadialGradient(px, py, puffR * 0.08, px, py, puffR);
      pg.addColorStop(0, `rgba(250, 245, 234, ${alpha * Math.max(0.14, 0.72 - i * 0.085)})`);
      pg.addColorStop(0.55, `rgba(226, 214, 194, ${alpha * Math.max(0.08, 0.42 - i * 0.05)})`);
      pg.addColorStop(1, 'rgba(226, 214, 194, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(px, py, puffR * 1.32, puffR * 0.74, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 3. Real Shippuden spiky hair boulder sprite (`boulderSpinH` / `boulderSpinV` from `arms-v1.png`)
    let drew = false;
    const armsFrames = metadata?.sheets?.arms?.frames;
    if (horizontal && armsFrames?.boulderSpinH && images.arms) {
      drew = drawSheetFrame(ctx, images.arms, armsFrames.boulderSpinH, x, cy, diam * 1.08, {
        rot: rollPhase * 1.5 * signX,
        scaleX: 1.08,
        scaleY: 0.92,
        flash: opts.flash,
        alpha,
      });
    } else if (!horizontal && armsFrames?.boulderSpinV && images.arms) {
      const sq = Math.sin(rollPhase * 3.4) * 0.055;
      const flipAlt = (Math.floor(Math.abs(rollPhase) * 3.0) % 2) === 1;
      drew = drawSheetFrame(ctx, images.arms, armsFrames.boulderSpinV, x, cy, diam * 1.08, {
        flipX: flipAlt,
        flipY: dirY < 0,
        scaleX: 0.96 + sq,
        scaleY: 1.04 - sq,
        flash: opts.flash,
        alpha,
      });
    } else {
      drew = drawProp(ctx, 'boulder', x, cy, diam, {
        rot: horizontal ? rollPhase * signX : 0,
        flipY: !horizontal && dirY < 0,
        flash: opts.flash,
        alpha,
      });
    }

    // 4. Organic billowing dust wisps in front bottom contact rim + tapered trailing friction sparks
    //    (ZERO hard geometric headphone semicircles, ZERO straight laser/candle lines!)
    if (drew) {
      ctx.save();
      // Subtle translucent billowing dust crown hugging the lower ground contact arc
      for (let i = -2; i <= 2; i++) {
        const px = x + i * r * 0.28 + trailX * r * 0.14;
        const py = y + 3 - Math.abs(Math.sin(rollPhase * 3.2 + i)) * r * 0.14;
        const pr = r * (0.20 + (i === 0 ? 0.08 : 0));
        const dg = ctx.createRadialGradient(px, py, 2, px, py, pr);
        dg.addColorStop(0, `rgba(255, 250, 240, ${alpha * 0.56})`);
        dg.addColorStop(1, 'rgba(235, 224, 206, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.ellipse(px, py, pr * 1.4, pr * 0.65, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Soft faint kinetic wake arc (low opacity, no hard neon headphone ring!)
      const wakeCol = isChoza ? 'rgba(251, 191, 36, 0.36)' : 'rgba(186, 230, 253, 0.34)';
      ctx.strokeStyle = wakeCol;
      ctx.lineWidth = Math.max(2, r * 0.055);
      ctx.lineCap = 'round';
      for (let aIdx = 0; aIdx < 2; aIdx++) {
        const baseA = (horizontal ? (signX > 0 ? Math.PI : 0) : (signY > 0 ? -Math.PI * 0.5 : Math.PI * 0.5)) + (aIdx === 0 ? -0.45 : 0.22);
        const span = 0.55 + (aIdx === 0 ? 0.25 : 0);
        ctx.beginPath();
        ctx.ellipse(x, cy, r * (1.08 + aIdx * 0.12), r * (1.00 + aIdx * 0.10), 0, baseA, baseA + span);
        ctx.stroke();
      }

      // Lively orange-white Naruto Mobile ground-friction sparks spraying backward off the contact rim!
      const sparkCount = 12;
      for (let k = 0; k < sparkCount; k++) {
        const phase = ((rollPhase * 2.1 + k * 0.29) % 1 + 1) % 1;
        const spread = (k / sparkCount - 0.5) * 1.8;
        const sx = x + trailX * r * (0.14 + phase * 1.12) + (horizontal ? Math.sin(k * 3.1) * r * 0.16 : spread * r * 0.78);
        const sy = y + 3 - phase * r * (0.26 + (k % 3) * 0.18) + (horizontal ? spread * r * 0.24 : trailY * r * phase * 0.68);
        const tailLen = (1 - phase) * (11 + (k % 3) * 4);
        ctx.globalAlpha = alpha * (1 - phase * 0.55);
        ctx.strokeStyle = k % 3 === 0 ? '#ffffff' : (k % 2 === 0 ? '#f97316' : '#fde047');
        ctx.lineWidth = k % 3 === 0 ? 2.0 : 2.8;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - trailX * tailLen * 0.85 + (horizontal ? 0 : spread * 5), sy + 4);
        ctx.stroke();
      }
      ctx.restore();
    }
    return !!drew;
  }

  function draw(ctx, actor, options = {}) {
    if (!api.loaded || !metadata || !images.body) { void load(); return false; }
    const x = options.x ?? actor?.x ?? 0;
    const y = options.y ?? actor?.y ?? 0;
    const height = options.height ?? 64;
    const state = options.state ?? 'idle';
    const dir = options.dir ?? actor?.anim?.dir ?? 0;
    const pose = options.pose ?? null;
    const time = Number.isFinite(options.time)
      ? options.time
      : ((actor?.anim ? (actor.anim.frame * 6 + actor.anim.t) / 60 : 0) || (performance.now() * 0.001));
    const cs = actor ? window.G?.NarutoChoji?.stateFor?.(actor) : null;
    const sizeScale = cs?.sizeScale || 1;

    // 1. Self-Transformed Spiky Human Boulder Form with TRUE 3D Axial Rolling!
    if (cs && cs.selfTankTimer > 0 && state !== 'faint') {
      const boulderDiam = Math.max(76, height * Math.min(2.65, sizeScale) * 1.18);
      return drawRollingBoulder(
        ctx, x, y, boulderDiam,
        cs.selfTankRoll || 0,
        cs.moveDirX ?? 1, cs.moveDirY ?? 0,
        {
          flash: options.flash,
          alpha: options.alpha ?? 1,
          flame: cs.overloadTimer > 0 || cs.butterflyTimer > 0,
        }
      );
    }

    const facing = facingFromDir(dir, pose);

    // 2. True Butterfly Mode Form! (Dedicated 8-pose Butterfly Mode sprite sheet!)
    const inButterfly = !!(cs && cs.butterflyTimer > 0 && metadata.sheets.butterfly && images.butterfly && state !== 'faint' && state !== 'hurt');
    if (inButterfly) {
      const sheet = metadata.sheets.butterfly;
      const key = pickButterflyKey(state, facing.view, time, pose);
      const frame = sheet.frames[key] || sheet.frames.idle;
      if (frame) {
        const bScale = Math.max(1.38, sizeScale);
        drawGroundShadow(ctx, x, y + 4, 22 * bScale, 9.5 * bScale, 0.34);
        const [sx, sy, sw, sh] = frame.rect;
        const k = (height * bScale) / (frame.bodyHeight || sheet.bodyHeight || 140);
        const hover = -8 + Math.sin(time * 7.5) * 4.0;
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y + hover));
        ctx.globalAlpha *= options.alpha ?? 1;
        if (facing.flipX) ctx.scale(-1, 1);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const src = options.flash ? whiteSheet(images.butterfly) : images.butterfly;
        ctx.drawImage(
          src, sx, sy, sw, sh,
          -Math.round(frame.anchor[0] * k), -Math.round(frame.anchor[1] * k),
          Math.round(sw * k), Math.round(sh * k)
        );
        ctx.restore();
        return true;
      }
    }

    // 3. Pre-Drawn 360° Unified "Choji + Giant Arm(s)" Attack Pose (zero stitched arms!)
    const atk = state !== 'faint' ? pickUnifiedAttack(cs) : null;
    if (atk) {
      const sheet = metadata.sheets[atk.sheetName];
      const img = images[atk.sheetName];
      const frame = sheet?.frames?.[atk.key];
      if (sheet && img && frame) {
        drawGroundShadow(ctx, x, y + 4, 24 * sizeScale, 10 * sizeScale, 0.36);
        const [sx, sy, sw, sh] = frame.rect;
        const k = (height * sizeScale) / (frame.bodyHeight || sheet.bodyHeight || 160);
        const lunge = Math.sin(atk.prog * Math.PI) * (atk.kind === 'stomp' ? 4 : 6) * Math.min(1.6, sizeScale);
        const lx = Math.cos(atk.ang) * lunge;
        const ly = Math.sin(atk.ang) * lunge * 0.65;

        ctx.save();
        ctx.translate(Math.round(x + lx), Math.round(y + ly));
        ctx.globalAlpha *= options.alpha ?? 1;
        if (atk.flipX) ctx.scale(-1, 1);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const src = options.flash ? whiteSheet(img) : img;
        ctx.drawImage(
          src, sx, sy, sw, sh,
          -Math.round(frame.anchor[0] * k), -Math.round(frame.anchor[1] * k),
          Math.round(sw * k), Math.round(sh * k)
        );
        ctx.restore();
        return true;
      }
    }

    // 4. Base Choji Form with Real Persistent Calorie Growth (1.0 -> 1.60 -> 1.95 -> 2.65 Titan Giant!)
    const sheet = metadata.sheets.body;
    const key = pickBaseKey(state, facing.view, time, pose);
    const frame = sheet.frames[key] || sheet.frames.idle;
    if (!frame) return false;

    drawGroundShadow(ctx, x, y + 4, 22 * sizeScale, 9.5 * sizeScale, 0.36);

    const [sx, sy, sw, sh] = frame.rect;
    const k = (height * sizeScale) / (frame.bodyHeight || sheet.bodyHeight || 140);
    const bob = state === 'walk' ? -Math.abs(Math.sin(time * 8.5 * Math.PI * 0.5)) * 2.2 * Math.min(1.6, sizeScale) : 0;

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y + bob));
    ctx.globalAlpha *= options.alpha ?? 1;
    if (facing.flipX) ctx.scale(-1, 1);
    if (state === 'faint') ctx.scale(1, 0.45);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const src = options.flash ? whiteSheet(images.body) : images.body;
    ctx.drawImage(
      src, sx, sy, sw, sh,
      -Math.round(frame.anchor[0] * k), -Math.round(frame.anchor[1] * k),
      Math.round(sw * k), Math.round(sh * k)
    );
    ctx.restore();
    return true;
  }

  const api = {
    dex: 30027,
    loaded: false,
    load,
    draw,
    drawProp,
    drawArmSprite,
    drawRollingBoulder,
    octantFromAngle,
    get metadata() { return metadata; },
  };
  window.ChojiArt = api;
  if (window.G) G.ChojiArt = api;
})();
