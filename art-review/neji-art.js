/* Neji Hyuga (dex 30023) unified pixel-art runtime — Shippuden body + Eight Trigrams VFX props. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const META_URL = BASE + 'neji-frames.json?v=neji20261220v5';
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1', 'frontIdle', 'frontRun2'];
  const BACK_WALK = ['backIdle', 'backRun1', 'backIdle', 'backRun2'];

  let metadata = null;
  let loadPromise = null;
  const images = { body: null, props: null };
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
        const ver = '?v=neji20261220v5';
        const [bodyImg, propsImg] = await Promise.all([
          loadImage(BASE + meta.sheets.body.source + ver),
          loadImage(BASE + meta.sheets.props.source + ver),
        ]);
        images.body = bodyImg;
        images.props = propsImg;
        api.loaded = true;
        return api;
      })
      .catch(err => {
        console.warn('[NejiArt] load failed:', err);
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

  function pickKey(state, view, time, pose) {
    if (state === 'hurt' || state === 'faint') return 'hurt';
    if (state === 'cast' || pose) {
      const kind = pose?.kind || '';
      if (kind === 'rotation' || kind === 'byakugan' || kind === 'palms64') return 'frontCast';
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
    const facing = facingFromDir(dir, pose);
    const key = pickKey(state, facing.view, time, pose);
    const sheet = metadata.sheets.body;
    const frame = sheet.frames[key] || sheet.frames.idle;
    if (!frame) return false;

    const [sx, sy, sw, sh] = frame.rect;
    const k = height / (frame.bodyHeight || sheet.bodyHeight || 90);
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

  function drawProp(ctx, propKey, x, y, options = {}) {
    if (!api.loaded || !metadata || !images.props) { void load(); return false; }
    const frame = metadata.sheets.props.frames[propKey];
    if (!frame) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const size = options.size ?? 48;
    const k = size / 110;
    const sxMul = options.scaleX ?? 1;
    const syMul = options.scaleY ?? 1;
    ctx.save();
    ctx.translate(x, y);
    // Apply 2.5D ground-plane perspective BEFORE rotation so floor seals stay flat on the ground!
    if (options.tiltY && options.tiltY !== 1) ctx.scale(1, options.tiltY);
    if (options.rotation) ctx.rotate(options.rotation);
    ctx.scale(k * sxMul * (options.flipX ? -1 : 1), k * syMul);
    ctx.globalAlpha *= options.alpha ?? 1;
    const smooth = !!(options.smooth ?? (options.rotation || k < 0.9));
    ctx.imageSmoothingEnabled = smooth;
    if (smooth) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(images.props, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    ctx.restore();
    return true;
  }

  const api = {
    dex: 30023,
    loaded: false,
    load,
    draw,
    drawProp,
    get metadata() { return metadata; },
  };
  window.NejiArt = api;
  if (window.G) G.NejiArt = api;
})();
