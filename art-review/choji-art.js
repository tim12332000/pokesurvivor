/* Choji Akimichi (dex 30027) v4 — Multi-Form Sprite Runtime with True Growth Scaling & 3D Axial Rolling Boulder. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const VER = 'choji20261224v4';
  const META_URL = BASE + 'choji-frames.json?v=' + VER;
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1', 'frontIdle', 'frontRun2'];
  const BACK_WALK = ['backIdle', 'backRun1', 'backIdle', 'backRun2'];
  const TAU = Math.PI * 2;

  let metadata = null;
  let loadPromise = null;
  const images = { body: null, butterfly: null, forms: null };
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

  function drawProp(ctx, key, x, y, size, opts = {}) {
    if (!api.loaded || !metadata?.sheets?.forms || !images.forms) return false;
    const frame = metadata.sheets.forms.frames?.[key];
    if (!frame) return false;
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
    const src = opts.flash ? whiteSheet(images.forms) : images.forms;
    ctx.drawImage(src, sx, sy, sw, sh, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return true;
  }

  /**
   * 3D axial rolling Spiky Human Boulder renderer!
   * - Horizontal motion (|dirX| >= |dirY| * 0.85): rotates `forms.boulder` CW when moving right, CCW when moving left,
   *   with subtle squash/stretch and dual wind-shear arcs.
   * - Vertical motion (|dirY| > |dirX| * 0.85): NEVER spins the flat 2D sprite like a fan!
   *   Renders a 2.5D top-down barrel roller whose red armor bands, white scarf straps, hardened hair bands,
   *   and side/front steel spikes genuinely roll TOP->BOTTOM (moving down) or BOTTOM->TOP (moving up).
   */
  function drawRollingBoulder(ctx, x, y, diam, rollPhase, dirX = 1, dirY = 0, opts = {}) {
    const r = diam * 0.44;
    const alpha = opts.alpha ?? 1;
    const isChoza = !!opts.isChoza;
    const flame = !!opts.flame;
    const cy = y - r * 0.72;

    // 1. Soft 2.5D ground contact shadow
    drawGroundShadow(ctx, x, y + 4, r * 1.08, r * 0.42, 0.42 * alpha);

    // Subtle energy wake arc for Choza / Flame mode (no solid flat yellow blobs!)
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
        // High-speed directional wind-shear streaks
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

    // Case B: True 2.5D Vertical Barrel Roller (moving UP / DOWN!)
    const signY = dirY >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(x, cy);
    ctx.globalAlpha *= alpha;

    // Outer steel kunai spikes on left & right wheel rims oscillating with roll
    const sideSpikes = 6;
    for (const side of [-1, 1]) {
      for (let i = 0; i < sideSpikes; i++) {
        const th = rollPhase * signY + (i * TAU) / sideSpikes;
        const vis = Math.cos(th);
        if (vis < -0.25) continue;
        const sy = Math.sin(th) * r * 0.86;
        const sx = side * (r * 0.92 + Math.max(0, vis) * r * 0.06);
        const tipX = side * (r * 1.24 + vis * r * 0.12);
        const halfH = Math.max(2.5, r * 0.11 * (0.6 + vis * 0.4));
        ctx.fillStyle = flame ? '#fef08a' : '#e2e8f0';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy - halfH);
        ctx.lineTo(tipX, sy);
        ctx.lineTo(sx, sy + halfH);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Top/bottom rim silhouette spikes emerging forward/back as barrel rolls!
    for (let i = -2; i <= 2; i++) {
      const th = rollPhase * signY + i * 0.52;
      const tipY = Math.sin(th) * r * 1.18;
      if (Math.abs(tipY) < r * 0.65) continue;
      const xPos = i * r * 0.28;
      const yBase = Math.sign(tipY) * r * 0.82;
      ctx.fillStyle = flame ? '#fde047' : '#cbd5e1';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xPos - r * 0.09, yBase);
      ctx.lineTo(xPos, tipY);
      ctx.lineTo(xPos + r * 0.09, yBase);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3D sphere barrel body with top-lit cel shading
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.96, r * 0.90, 0, 0, TAU);
    ctx.clip();

    const bodyG = ctx.createRadialGradient(-r * 0.22, -r * 0.34, r * 0.1, 0, 0, r * 1.05);
    if (opts.flash) {
      bodyG.addColorStop(0, '#ffffff');
      bodyG.addColorStop(1, '#ffffff');
    } else if (isChoza) {
      bodyG.addColorStop(0, '#92400e');
      bodyG.addColorStop(0.55, '#5c260a');
      bodyG.addColorStop(1, '#2b1206');
    } else {
      bodyG.addColorStop(0, '#78350f');
      bodyG.addColorStop(0.55, '#451a03');
      bodyG.addColorStop(1, '#1c0c04');
    }
    ctx.fillStyle = bodyG;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // 4 rolling armor + white scarf + hardened hair bands curving across the front hemisphere!
    if (!opts.flash) {
      for (let k = 0; k < 4; k++) {
        const th = rollPhase * signY + k * (Math.PI * 0.5);
        const vis = Math.cos(th);
        if (vis <= -0.15) continue;
        const yOff = Math.sin(th) * r * 0.84;
        const bandH = Math.max(4, (0.28 + Math.max(0, vis) * 0.32) * r * 0.58);
        const curveDip = Math.sin(th) * r * 0.18;

        // Hardened spiky brown hair tufts protruding between armor bands (matches forms.boulder!)
        ctx.fillStyle = isChoza ? '#451a03' : '#5c2d10';
        for (let t = -3; t <= 3; t++) {
          const hx = t * r * 0.26;
          const hy = yOff - bandH * 0.48 + curveDip * (1 - Math.abs(t * 0.26));
          ctx.beginPath();
          ctx.moveTo(hx - r * 0.08, hy + 2);
          ctx.lineTo(hx, hy - Math.max(5, bandH * 0.55));
          ctx.lineTo(hx + r * 0.08, hy + 2);
          ctx.closePath();
          ctx.fill();
        }

        // Red Akimichi Samurai Armor band (or Choza Deep Bronze/Gold)
        ctx.fillStyle = isChoza
          ? (k % 2 === 0 ? '#b45309' : '#f59e0b')
          : (flame ? (k % 2 === 0 ? '#ef4444' : '#f97316') : '#dc2626');
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.98, yOff - bandH * 0.5);
        ctx.quadraticCurveTo(0, yOff - bandH * 0.5 + curveDip, r * 0.98, yOff - bandH * 0.5);
        ctx.lineTo(r * 0.98, yOff + bandH * 0.5);
        ctx.quadraticCurveTo(0, yOff + bandH * 0.5 + curveDip, -r * 0.98, yOff + bandH * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Segmented vertical plate seams on armor band
        ctx.strokeStyle = 'rgba(20, 8, 8, 0.45)';
        ctx.lineWidth = 1.4;
        for (const sxFrac of [-0.46, 0, 0.46]) {
          const sx = sxFrac * r;
          ctx.beginPath();
          ctx.moveTo(sx, yOff - bandH * 0.45 + curveDip * (1 - Math.abs(sxFrac)));
          ctx.lineTo(sx, yOff + bandH * 0.45 + curveDip * (1 - Math.abs(sxFrac)));
          ctx.stroke();
        }

        // Wrapped white scarf ribbon between armor bands
        if (k % 2 === 0) {
          const wy = yOff + bandH * 0.52;
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-r * 0.98, wy - 4);
          ctx.quadraticCurveTo(0, wy + curveDip * 0.9, r * 0.98, wy - 2);
          ctx.lineTo(r * 0.98, wy + Math.max(4, bandH * 0.34));
          ctx.quadraticCurveTo(0, wy + curveDip * 0.9 + Math.max(6, bandH * 0.42), -r * 0.98, wy + Math.max(4, bandH * 0.30));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Glossy top-half highlight band for crisp 3D volume
      const sheen = ctx.createRadialGradient(-r * 0.16, -r * 0.42, 4, -r * 0.1, -r * 0.34, r * 0.65);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
    ctx.restore();

    // Bold outer cel outline
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(2.6, r * 0.08);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.96, r * 0.90, 0, 0, TAU);
    ctx.stroke();

    // Vertical speed lines trailing behind the direction of roll
    ctx.strokeStyle = isChoza ? '#fde047' : (flame ? '#fef08a' : 'rgba(255,255,255,0.78)');
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.lineCap = 'round';
    for (let k = -1; k <= 1; k++) {
      const lx = k * r * 0.56;
      const tailLen = r * (0.58 + (k === 0 ? 0.32 : 0));
      ctx.beginPath();
      ctx.moveTo(lx, -signY * r * 0.88);
      ctx.lineTo(lx, -signY * (r * 0.88 + tailLen));
      ctx.stroke();
    }
    ctx.restore();
    return true;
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
    drawRollingBoulder,
    get metadata() { return metadata; },
  };
  window.ChojiArt = api;
  if (window.G) G.ChojiArt = api;
})();
