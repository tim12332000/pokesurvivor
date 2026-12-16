/* Konan (dex 30024) unified pixel-art runtime — Akatsuki Paper Angel body + 2.5D Paper VFX props. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const META_URL = BASE + 'konan-frames.json?v=konan20261217v1';
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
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

    if (state === 'faint') return { key: 'faint', flip: false };
    if (state === 'hurt') return { key: 'hurt', flip: dir === 2 || dir === 3 };
    if (pose) {
      const aim = pose.aim ?? 0;
      const flip = Math.cos(aim) < -0.15;
      if (pose.kind === 'angel' || pose.kind === 'rain' || pose.kind === '600b') return { key: 'angelHover', flip: false };
      if (pose.kind === 'spear' || pose.kind === 'clone') return { key: 'castSpear', flip };
      if (pose.kind === 'shuriken' || pose.kind === 'butterfly') return { key: 'castShuriken', flip };
    }
    if (angelActive && (opts.hovering || state === 'idle')) {
      return { key: 'angelHover', flip: false };
    }
    const isWalk = state === 'walk';
    if (dir === 0) {
      return { key: isWalk ? FRONT_WALK[Math.floor(time * 7) % FRONT_WALK.length] : 'frontIdle', flip: false };
    }
    if (dir === 4) {
      return { key: isWalk ? BACK_WALK[Math.floor(time * 7) % BACK_WALK.length] : 'backIdle', flip: false };
    }
    const flip = dir === 2 || dir === 1 || dir === 3;
    const key = isWalk ? WALK_CYCLE[Math.floor(time * 9) % WALK_CYCLE.length] : 'idle';
    return { key, flip };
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

    // Gentle floating bob when Paper Angel Awakening is active!
    const hoverBob = options.angel ? (-6 - Math.sin((options.time || 0) * 5.2) * 3.5) : 0;

    // If Paper Angel is active and not already using angelHover frame, layer flapping white paper wings behind Konan!
    if (options.angel && picked.key !== 'angelHover' && images.props && !options.flash) {
      const wingScale = 1 + Math.sin((options.time || 0) * 6.5) * 0.08;
      drawProp(ctx, 'paperWings', options.x, options.y - targetH * 0.56 + hoverBob, {
        size: targetH * 1.48 * wingScale,
        alpha: (options.alpha ?? 1) * 0.92,
        smooth: true,
      });
    }

    ctx.save();
    ctx.translate(options.x || 0, (options.y || 0) + hoverBob);
    if (picked.flip) ctx.scale(-1, 1);
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, sw, sh, -ax * scale, -ay * scale, sw * scale, sh * scale);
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

  window.G = window.G || {};
  window.G.KonanArt = {
    load,
    draw,
    drawProp,
    get loaded() { return !!(metadata && images.body && images.props); },
    get metadata() { return metadata; },
  };
})();
