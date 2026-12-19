/* Konan (dex 30024) unified 2-head chibi pixel-art runtime — Akatsuki Paper Angel (6-frame wing flap, no-feet) + 2.5D Paper VFX props. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const META_URL = BASE + 'konan-frames.json?v=konan20261219v36';
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1'];
  const BACK_WALK = ['backIdle', 'backRun1'];
  const ANGEL_HOVER_CYCLE = ['angelHover1', 'angelHover2', 'angelHover3', 'angelHover4', 'angelHover3', 'angelHover2'];
  const ANGEL_CAST_CYCLE = ['angelCast1', 'angelCast2'];

  let metadata = null;
  let loadPromise = null;
  const images = { body: null, props: null, ultClimax: null };
  const whiteCache = new WeakMap();
  const ULT_VER = 'v=konan20261217ult5clean';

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
        const [bodyImg, propsImg, ultClimax] = await Promise.all([
          loadImage(BASE + meta.sheets.body.source + '?h=' + meta.sheets.body.sha256.slice(0, 10)),
          loadImage(BASE + meta.sheets.props.source + '?h=' + meta.sheets.props.sha256.slice(0, 10)),
          loadImage(BASE + 'konan/ult-climax.png?' + ULT_VER).catch(() => null),
        ]);
        images.body = bodyImg;
        images.props = propsImg;
        images.ultClimax = ultClimax;
        return meta;
      })
      .catch(err => {
        loadPromise = null;
        console.warn('[KonanArt] load failed', err);
        throw err;
      });
    return loadPromise;
  }

  function pickFrame(actor, opts) {
    const state = opts.state || 'idle';
    const time = opts.time || 0;
    const dir = opts.dir || 0;
    const pose = opts.pose || null;
    const angelActive = !!opts.angel;

    const d = ((dir ?? 0) % 8 + 8) % 8;
    const flipLeft = d >= 5;

    if (state === 'faint') return { key: 'faint', flip: false };
    if (state === 'hurt') return { key: 'hurt', flip: flipLeft };

    // Canon Paper Angel Mode: Konan ALWAYS floats with NO legs/feet & smooth 6-step flapping paper wings!
    if (angelActive) {
      if (pose) {
        const aim = pose.aim ?? 0;
        const flip = Math.cos(aim) < -0.15;
        if (pose.kind === 'angel' || pose.kind === 'rain' || pose.kind === '600b') {
          const key = ANGEL_HOVER_CYCLE[Math.floor(Math.max(0, time) * 8.5) % ANGEL_HOVER_CYCLE.length];
          return { key, flip: false };
        }
        const key = ANGEL_CAST_CYCLE[Math.floor(Math.max(0, time) * 7.5) % ANGEL_CAST_CYCLE.length];
        return { key, flip };
      }
      const flapRate = state === 'walk' ? 9.5 : 7.0;
      const key = ANGEL_HOVER_CYCLE[Math.floor(Math.max(0, time) * flapRate) % ANGEL_HOVER_CYCLE.length];
      return { key, flip: false };
    }

    if (pose) {
      const aim = pose.aim ?? 0;
      const flip = Math.cos(aim) < -0.15;
      if (pose.kind === 'angel' || pose.kind === 'rain' || pose.kind === '600b') {
        const key = ANGEL_HOVER_CYCLE[Math.floor(Math.max(0, time) * 8.5) % ANGEL_HOVER_CYCLE.length];
        return { key, flip: false };
      }
      if (pose.kind === 'spear' || pose.kind === 'clone') return { key: 'castSpear', flip };
      if (pose.kind === 'shuriken' || pose.kind === 'butterfly') return { key: 'castShuriken', flip };
    }
    const isWalk = state === 'walk';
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
    const frame = sheet.frames[picked.key] || sheet.frames.angelHover1 || sheet.frames.idle;
    if (!frame) return false;

    const targetH = options.height || 64;
    const scale = targetH / (sheet.bodyHeight || 90);
    const [sx, sy, sw, sh] = frame.rect;
    const [ax, ay] = frame.anchor;
    const img = options.flash ? whiteImage(images.body) : images.body;

    // Gentle floating bob & airy wing-flap sway when Paper Angel Awakening (no-feet hover) is active!
    const t = options.time || 0;
    const hoverBob = options.angel ? (-6 - Math.sin(t * 5.2) * 3.5) : 0;
    const hoverTilt = options.angel ? Math.sin(t * 2.6) * 0.042 : 0;

    ctx.save();
    ctx.translate(Math.round(options.x || 0), Math.round((options.y || 0) + hoverBob));
    if (hoverTilt) ctx.rotate(hoverTilt);
    if (picked.flip) ctx.scale(-1, 1);
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, sw, sh, -Math.round(ax * scale), -Math.round(ay * scale), Math.round(sw * scale), Math.round(sh * scale));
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
    // Apply 2.5D ground-plane tiltY BEFORE rotation so flat ground seals/vortexes never warp!
    if (options.tiltY != null && options.tiltY !== 1) ctx.scale(1, options.tiltY);
    if (options.rotation) ctx.rotate(options.rotation);
    if (options.flipX) ctx.scale(-1, 1);
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.imageSmoothingEnabled = options.smooth ?? false;
    ctx.drawImage(images.props, sx, sy, sw, sh, -ax * scale, -ay * scale, sw * scale, sh * scale);
    ctx.restore();
    return true;
  }

  function drawUlt(ctx, key, x, y, options = {}) {
    const img = key === 'climax' ? images.ultClimax : null;
    if (!img) { if (!loadPromise) load(); return false; }
    const w = options.width || options.size || 512;
    const h = options.height || w;
    ctx.save();
    ctx.translate(x, y);
    if (options.tiltY != null && options.tiltY !== 1) ctx.scale(1, options.tiltY);
    if (options.rotation) ctx.rotate(options.rotation);
    if (options.flipX) ctx.scale(-1, 1);
    if (options.blend) ctx.globalCompositeOperation = options.blend;
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
    return true;
  }

  window.G = window.G || {};
  window.G.KonanArt = {
    load,
    draw,
    drawProp,
    drawUlt,
    get loaded() { return !!(metadata && images.body && images.props); },
    get metadata() { return metadata; },
  };
})();
