/* Haku (dex 30028) unified 2-head chibi pixel-art runtime — Land of Waves Ice Release & Masked Hunter-nin poses + props. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const META_URL = BASE + 'haku-frames.json?v=haku20270101v2';
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const MASK_WALK = ['maskIdle', 'maskDash1', 'maskIdle', 'maskDash2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1'];
  const BACK_WALK = ['backIdle', 'backRun1'];

  let metadata = null;
  let loadPromise = null;
  const images = { body: null, props: null };
  const whiteCache = new WeakMap();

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
        console.warn('[HakuArt] load failed', err);
        throw err;
      });
    return loadPromise;
  }

  function pickFrame(actor, opts) {
    const state = opts.state || 'idle';
    const time = Math.max(0, Number(opts.time) || 0);
    const dir = opts.dir || 0;
    const pose = opts.pose || null;
    const maskActive = !!opts.mask;

    const d = ((dir % 8) + 8) % 8;
    const flipLeft = d >= 5;

    if (state === 'faint') return { key: 'faint', flip: flipLeft };
    if (state === 'hurt') return { key: 'hurt', flip: flipLeft };

    if (pose) {
      const aim = pose.aim ?? 0;
      const flip = Math.cos(aim) < -0.15;
      if (pose.kind === 'mirrors') return { key: 'castMirrors', flip: false };
      if (pose.kind === 'maskDash') return { key: Math.floor(time * 12) % 2 === 0 ? 'maskDash1' : 'maskDash2', flip };
      if (pose.kind === 'suisho') return { key: 'castSuisho', flip };
      if (pose.kind === 'mist') return { key: 'castMist', flip: false };
      if (pose.kind === 'spikes') return { key: 'castSeal', flip };
      if (pose.kind === 'senbon') return { key: maskActive ? 'maskDash2' : 'castSenbon', flip };
    }

    const isWalk = state === 'walk';
    if (maskActive) {
      const key = isWalk ? MASK_WALK[Math.floor(time * 9.5) % MASK_WALK.length] : 'maskIdle';
      return { key, flip: flipLeft };
    }
    if (d === 0) {
      return { key: isWalk ? FRONT_WALK[Math.floor(time * 7) % FRONT_WALK.length] : 'frontIdle', flip: false };
    }
    if (d === 4) {
      return { key: isWalk ? BACK_WALK[Math.floor(time * 7) % BACK_WALK.length] : 'backIdle', flip: false };
    }
    const key = isWalk ? WALK_CYCLE[Math.floor(time * 9) % WALK_CYCLE.length] : 'idle';
    return { key, flip: flipLeft };
  }

  function draw(ctx, actor, options = {}) {
    if (!metadata || !images.body) { load(); return false; }
    const sheet = metadata.sheets.body;
    const picked = pickFrame(actor, options);
    const frame = sheet.frames[picked.key] || sheet.frames.idle;
    if (!frame) return false;

    const targetH = options.height || 64;
    const scale = targetH / (sheet.bodyHeight || 90);
    const [sx, sy, sw, sh] = frame.rect;
    const [ax, ay] = frame.anchor;
    const img = options.flash ? whiteImage(images.body) : images.body;

    ctx.save();
    ctx.translate(Math.round(options.x || 0), Math.round(options.y || 0));
    if (picked.flip) ctx.scale(-1, 1);
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, sw, sh, -Math.round(ax * scale), -Math.round(ay * scale), Math.round(sw * scale), Math.round(sh * scale));
    ctx.restore();
    return true;
  }

  function drawMirroredGhost(ctx, x, y, options = {}) {
    if (!metadata || !images.body) { load(); return false; }
    const sheet = metadata.sheets.body;
    const key = options.key || 'maskDash1';
    const frame = sheet.frames[key] || sheet.frames.maskIdle || sheet.frames.idle;
    if (!frame) return false;

    const targetH = options.height || 60;
    const scale = targetH / (sheet.bodyHeight || 90);
    const [sx, sy, sw, sh] = frame.rect;
    const [ax, ay] = frame.anchor;
    const flip = !!options.flip;

    ctx.save();
    ctx.translate(x, y);
    if (options.rotation) ctx.rotate(options.rotation);
    if (flip) ctx.scale(-1, 1);
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(options.tint ? whiteImage(images.body) : images.body, sx, sy, sw, sh, -Math.round(ax * scale), -Math.round(ay * scale), Math.round(sw * scale), Math.round(sh * scale));
    ctx.restore();
    return true;
  }

  function drawProp(ctx, propKey, x, y, options = {}) {
    if (!metadata || !images.props) { load(); return false; }
    const frame = metadata.sheets.props.frames[propKey];
    if (!frame) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const [ax, ay] = frame.anchor;
    const size = options.size || 64;
    const scale = size / sw;
    ctx.save();
    ctx.translate(x, y);
    if (options.tiltY != null && options.tiltY !== 1) ctx.scale(1, options.tiltY);
    if (options.rotation) ctx.rotate(options.rotation);
    if (options.flipX) ctx.scale(-1, 1);
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.imageSmoothingEnabled = options.smooth ?? false;
    ctx.drawImage(images.props, sx, sy, sw, sh, -ax * scale, -ay * scale, sw * scale, sh * scale);
    ctx.restore();
    return true;
  }

  window.G = window.G || {};
  window.G.HakuArt = {
    load,
    draw,
    drawMirroredGhost,
    drawProp,
    get loaded() { return !!(metadata && images.body && images.props); },
    get metadata() { return metadata; },
  };
})();
