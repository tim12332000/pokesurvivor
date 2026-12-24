/* Choji Akimichi (dex 30027) v5 — 100% Real Anime Sprite Runtime (Cohesive Expanding Arms, 2-Frame Vertical Boulder & True Growth Scaling). */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const VER = 'choji20261224v5';
  const META_URL = BASE + 'choji-frames.json?v=' + VER;
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1', 'frontIdle', 'frontRun2'];
  const BACK_WALK = ['backIdle', 'backRun1', 'backIdle', 'backRun2'];
  const TAU = Math.PI * 2;

  let metadata = null;
  let loadPromise = null;
  const images = { body: null, butterfly: null, forms: null, arms: null };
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
   * True 2.5D Anime Spiky Human Boulder renderer — ZERO procedural spheres or triangle spikes!
   * - Horizontal motion (|dirX| >= |dirY| * 0.85): rotates `forms.boulder` CW right / CCW left.
   * - Vertical motion (|dirY| > |dirX| * 0.85): alternates the real anime `boulderVert1` <-> `boulderVert2`
   *   frames from `arms-v1.png` for a crisp tumbling vertical boulder roll with subtle squash/stretch.
   */
  function drawRollingBoulder(ctx, x, y, diam, rollPhase, dirX = 1, dirY = 0, opts = {}) {
    const r = diam * 0.44;
    const alpha = opts.alpha ?? 1;
    const isChoza = !!opts.isChoza;
    const flame = !!opts.flame;
    const cy = y - r * 0.72;

    // 1. Soft 2.5D ground contact shadow
    drawGroundShadow(ctx, x, y + 4, r * 1.08, r * 0.42, 0.42 * alpha);

    // Subtle energy wake arc for Choza / Flame mode
    if (isChoza || flame) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.72;
      ctx.globalCompositeOperation = 'lighter';
      const arcCol = isChoza ? '#fbbf24' : '#fb923c';
      ctx.strokeStyle = arcCol;
      ctx.lineWidth = Math.max(2.5, r * 0.08);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(x, y + 2, r * 1.18, r * 0.52, 0, rollPhase * 0.9, rollPhase * 0.9 + Math.PI * 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, r * 1.06, r * 0.46, 0, -rollPhase * 1.1, -rollPhase * 1.1 + Math.PI * 0.9);
      ctx.stroke();
      ctx.restore();
    }

    const absX = Math.abs(dirX), absY = Math.abs(dirY);
    const horizontal = absX >= absY * 0.85;

    if (horizontal) {
      // Case A: True horizontal wheel roll (CW right, CCW left!)
      const sign = dirX >= 0 ? 1 : -1;
      const rot = rollPhase * sign;
      const drew = drawProp(ctx, 'boulder', x, cy, diam, {
        rot,
        scaleX: 1.05,
        scaleY: 0.95,
        flash: opts.flash,
        alpha,
      });
      if (drew) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.65;
        ctx.strokeStyle = isChoza ? '#fde047' : (flame ? '#fef08a' : '#f8fafc');
        ctx.lineWidth = Math.max(2, r * 0.07);
        ctx.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          const ly = cy + k * r * 0.48;
          const tailLen = r * (0.6 + (k === 0 ? 0.35 : 0));
          ctx.beginPath();
          ctx.moveTo(x - sign * r * 0.72, ly);
          ctx.lineTo(x - sign * (r * 0.72 + tailLen), ly);
          ctx.stroke();
        }
        ctx.restore();
        return true;
      }
    }

    // Case B: True 2-frame Anime Vertical Tumbling Boulder (moving UP / DOWN!)
    const signY = dirY >= 0 ? 1 : -1;
    const vertFrameKey = (Math.floor(Math.abs(rollPhase) * 2.2) % 2 === 0) ? 'boulderVert1' : 'boulderVert2';
    const vertFrame = metadata?.sheets?.arms?.frames?.[vertFrameKey];
    const sq = Math.sin(rollPhase * 2) * 0.045;

    const drewVert = vertFrame && images.arms
      ? drawSheetFrame(ctx, images.arms, vertFrame, x, cy, diam * 1.02, {
          flipY: dirY < 0,
          scaleX: 1 + sq,
          scaleY: 1 - sq,
          flash: opts.flash,
          alpha,
        })
      : drawProp(ctx, 'boulder', x, cy, diam, {
          flipY: dirY < 0,
          scaleX: 1 + sq,
          scaleY: 1 - sq,
          flash: opts.flash,
          alpha,
        });

    if (drewVert) {
      // Crisp vertical motion-blur speed lines trailing behind roll direction
      ctx.save();
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = isChoza ? '#fde047' : (flame ? '#fef08a' : 'rgba(255,255,255,0.82)');
      ctx.lineWidth = Math.max(2, r * 0.065);
      ctx.lineCap = 'round';
      for (let k = -1; k <= 1; k++) {
        const lx = x + k * r * 0.56;
        const tailLen = r * (0.58 + (k === 0 ? 0.34 : 0));
        ctx.beginPath();
        ctx.moveTo(lx, cy - signY * r * 0.78);
        ctx.lineTo(lx, cy - signY * (r * 0.78 + tailLen));
        ctx.stroke();
      }
      ctx.restore();
    }
    return !!drewVert;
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
      const boulderDiam = Math.max(76, height * Math.min(2.05, sizeScale) * 1.38);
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
        drawGroundShadow(ctx, x, y + 4, 24 * 1.25, 10 * 1.25, 0.30);
        const [sx, sy, sw, sh] = frame.rect;
        const bScale = cs.titanTimer > 0 ? Math.max(1.38, sizeScale * 0.72) : 1.38;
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

    // 3. Base Choji Form with Real Persistent Calorie Growth (1.0 -> 1.60 -> 1.95 -> 2.65 Titan Giant!)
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
    get metadata() { return metadata; },
  };
  window.ChojiArt = api;
  if (window.G) G.ChojiArt = api;
})();
