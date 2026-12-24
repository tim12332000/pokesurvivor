/* Choji Akimichi (dex 30027) v3 — Multi-Form Sprite Runtime (Base + Butterfly Mode + Spiky Boulder & Manga Props). */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const VER = 'choji20261224v3';
  const META_URL = BASE + 'choji-frames.json?v=' + VER;
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1', 'frontIdle', 'frontRun2'];
  const BACK_WALK = ['backIdle', 'backRun1', 'backIdle', 'backRun2'];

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
    if (opts.flipX || opts.flipY) ctx.scale(opts.flipX ? -1 : 1, opts.flipY ? -1 : 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const src = opts.flash ? whiteSheet(images.forms) : images.forms;
    ctx.drawImage(src, sx, sy, sw, sh, -dw * 0.5, -dh * 0.5, dw, dh);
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

    // 1. Self-Transformed Spiky Human Boulder Form! (Player physically rolls as the boulder!)
    if (cs && cs.selfTankTimer > 0 && state !== 'faint') {
      const boulderDiam = Math.max(72, height * (cs.sizeScale || 1.15) * 1.45);
      const drew = drawProp(ctx, 'boulder', x, y - boulderDiam * 0.34, boulderDiam, {
        rot: cs.selfTankSpin || 0,
        flash: options.flash,
        alpha: options.alpha ?? 1,
      });
      if (drew) return true;
    }

    const facing = facingFromDir(dir, pose);

    // 2. True Butterfly Mode Form! (Dedicated 8-pose Butterfly Mode sprite sheet!)
    const inButterfly = !!(cs && cs.butterflyTimer > 0 && metadata.sheets.butterfly && images.butterfly && state !== 'faint' && state !== 'hurt');
    if (inButterfly) {
      const sheet = metadata.sheets.butterfly;
      const key = pickButterflyKey(state, facing.view, time, pose);
      const frame = sheet.frames[key] || sheet.frames.idle;
      if (frame) {
        const [sx, sy, sw, sh] = frame.rect;
        const sizeScale = cs?.sizeScale || 1.08;
        const k = (height * 1.18 * sizeScale) / (frame.bodyHeight || sheet.bodyHeight || 140);
        const hover = -5 + Math.sin(time * 7.5) * 3.2;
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

    // 3. Base Choji Form with Real Calorie Growth & Super Expansion Titan Scaling!
    const sheet = metadata.sheets.body;
    const key = pickBaseKey(state, facing.view, time, pose);
    const frame = sheet.frames[key] || sheet.frames.idle;
    if (!frame) return false;

    const [sx, sy, sw, sh] = frame.rect;
    const sizeScale = cs?.sizeScale || 1;
    const k = (height * sizeScale) / (frame.bodyHeight || sheet.bodyHeight || 140);
    const bob = state === 'walk' ? -Math.abs(Math.sin(time * 8.5 * Math.PI * 0.5)) * 2.2 : 0;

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
    get metadata() { return metadata; },
  };
  window.ChojiArt = api;
  if (window.G) G.ChojiArt = api;
})();
