/* Sasuke Uchiha (dex 30002) unified 2-head chibi pixel-art runtime — matching Konan's art style. */
(() => {
  'use strict';
  const BASE = 'art-review/';
  const META_URL = BASE + 'sasuke-frames.json?v=sasuke20270101v3';
  const WALK_CYCLE = ['idle', 'run1', 'idle', 'run2'];
  const FRONT_WALK = ['frontIdle', 'frontRun1'];
  const BACK_WALK = ['backIdle', 'backRun1'];
  const CHIDORI_CHARGE = ['chidoriCharge1', 'chidoriCharge2'];
  const CHIDORI_RUN = ['chidoriRun1', 'chidoriRun2'];

  let metadata = null;
  let loadPromise = null;
  const images = { body: null };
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
        images.body = await loadImage(BASE + meta.sheets.body.source + '?h=' + meta.sheets.body.sha256.slice(0, 10));
        return meta;
      })
      .catch(err => {
        loadPromise = null;
        console.warn('[SasukeArt] load failed', err);
        throw err;
      });
    return loadPromise;
  }

  function pickFrame(actor, opts) {
    const state = opts.state || 'idle';
    const time = Math.max(0, Number(opts.time) || 0);
    const dir = opts.dir ?? actor?.anim?.dir ?? 0;
    const labPose = opts.labPose || null;
    const d = ((dir % 8) + 8) % 8;
    const flipLeft = d >= 5;

    // 1. Death always wins
    if (state === 'faint' || labPose?.state === 'death') {
      return { key: 'faint', flip: flipLeft, sharingan: false };
    }

    // 2. Chidori takes priority over hurt (matches legacy animation-runtime.js)
    const chidori = actor && window.G?.NarutoChidori?.activeFor ? window.G.NarutoChidori.activeFor(actor) : null;
    const labKey = labPose?.key || '';
    if (chidori || labKey.startsWith('sasuke-chidori')) {
      const aim = actor?.aim ?? labPose?.aim ?? 0;
      const flip = Math.cos(aim) < 0;
      const phase = chidori?.phase || labPose?.phase || 'dash';
      if (phase === 'charge') {
        const moving = !!(chidori?.chargeMoving || labKey === 'sasuke-chidori-charge-walk');
        if (moving) {
          const idx = chidori ? Math.floor((chidori.chargeDistance || 0) / 10) % 2 : ((labPose?.frame || 0) % 2);
          return { key: CHIDORI_RUN[Math.abs(idx) % 2], flip, sharingan: false };
        }
        return { key: CHIDORI_CHARGE[Math.floor(time * 10) % CHIDORI_CHARGE.length], flip, sharingan: false };
      }
      if (phase === 'return') {
        return { key: 'idle', flip, sharingan: false };
      }
      return { key: 'chidoriStrike', flip, sharingan: false };
    }

    // 3. Fireball 3-phase takes priority over hurt: seal (no flame) -> breath (flame) -> recovery (idle)
    const fire = actor && window.G?.NarutoFireball?.activeFor ? window.G.NarutoFireball.activeFor(actor) : null;
    if (fire || (labKey === 'sasuke-fireball' && labPose?.id !== 'naruto-sharingan')) {
      const aim = fire?.aim ?? labPose?.aim ?? actor?.aim ?? 0;
      const flip = Math.cos(aim) < 0;
      const phase = fire?.phase || labPose?.phase || 'breath';
      if (phase === 'seal' || phase === 'windup') {
        return { key: 'castSeal', flip, sharingan: false };
      }
      if (phase === 'recovery') {
        if (state !== 'walk') return { key: 'idle', flip, sharingan: false };
      } else {
        return { key: 'castFireball', flip, sharingan: false };
      }
    }

    // 4. Sharingan activation pose (clean seal + crimson eye accent)
    if (labPose?.id === 'naruto-sharingan') {
      const age = Math.max(0, Number(labPose.age) || 0);
      return { key: age < 0.4 ? 'castSeal' : 'idle', flip: false, sharingan: true };
    }

    // 5. Hurt recoil
    if (state === 'hurt' || labPose?.state === 'hurt') {
      return { key: 'hurt', flip: flipLeft, sharingan: false };
    }

    // 6. Kusanagi sword slash
    if (labKey === 'sasuke-sword') {
      const aim = labPose?.aim ?? actor?.aim ?? 0;
      return { key: 'swordSlash', flip: Math.cos(aim) < 0, sharingan: false };
    }

    // 7. Shuriken / Kunai / Fuma throw (restore Fuma held windup weapon)
    if (labKey === 'sasuke-throw' || labKey === 'sasuke-attack') {
      const aim = labPose?.aim ?? actor?.aim ?? 0;
      const fumaWindup = labPose?.id === 'naruto-fuma-shuriken' && labPose?.phase === 'windup';
      return { key: 'castThrow', flip: Math.cos(aim) < 0, sharingan: false, fumaWindup, aim };
    }

    const isWalk = state === 'walk';
    if (d === 0) {
      return { key: isWalk ? FRONT_WALK[Math.floor(time * 7) % FRONT_WALK.length] : 'frontIdle', flip: false, sharingan: false };
    }
    if (d === 4) {
      return { key: isWalk ? BACK_WALK[Math.floor(time * 7) % BACK_WALK.length] : 'backIdle', flip: false, sharingan: false };
    }
    const key = isWalk ? WALK_CYCLE[Math.floor(time * 9) % WALK_CYCLE.length] : 'idle';
    return { key, flip: flipLeft, sharingan: false };
  }

  function drawSharinganAccent(ctx, actor, pose, opts) {
    const level = window.G?.NarutoSharingan?.stage?.(actor || window.G?.Game?.player) || 0;
    if (!level) return;
    const t = Math.max(0, Number(pose?.age ?? opts.time) || 0);
    ctx.save();
    ctx.fillStyle = '#ff345d';
    ctx.fillRect(-7, -40, 4, 2);
    ctx.fillRect(3, -40, 4, 2);
    ctx.strokeStyle = level >= 4 ? '#bd53ff' : '#ff345d';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < level; i++) {
      const a = i * Math.PI * 2 / level + t * 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 14, -40 + Math.sin(a) * 9, 1.8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(ctx, actor, options = {}) {
    if (!metadata || !images.body) { load(); return false; }
    const sheet = metadata.sheets.body;
    const picked = options.forceFrame
      ? { key: options.forceFrame, flip: !!options.flip, sharingan: false }
      : pickFrame(actor, options);
    const frame = sheet.frames[picked.key] || sheet.frames.idle;
    if (!frame) return false;

    const targetH = options.height || 64;
    const scale = targetH / (sheet.bodyHeight || 90);
    const [sx, sy, sw, sh] = frame.rect;
    const [ax, ay] = frame.anchor;
    const img = options.flash ? whiteImage(images.body) : images.body;

    ctx.save();
    ctx.translate(Math.round(options.x || 0), Math.round(options.y || 0));
    if (options.alpha != null) ctx.globalAlpha *= options.alpha;
    ctx.save();
    if (picked.flip) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, sw, sh, -Math.round(ax * scale), -Math.round(ay * scale), Math.round(sw * scale), Math.round(sh * scale));
    ctx.restore();
    if (picked.sharingan && !options.flash) {
      drawSharinganAccent(ctx, actor, options.labPose, options);
    }
    if (picked.fumaWindup && !options.flash && window.G?.VFX?.draw) {
      const aim = picked.aim ?? options.labPose?.aim ?? actor?.aim ?? 0;
      const side = Math.cos(aim) < 0 ? -1 : 1;
      const sc = actor?.anim?.scale || 1;
      const hand = actor && window.G?.AnimationLab?.handFor ? window.G.AnimationLab.handFor(actor, options.labPose?.frame ?? 0) : null;
      const hx = hand && actor ? (hand.x - actor.x) : (-14 * side * sc);
      const hy = hand && actor ? (hand.y - actor.y - (window.G.LIFT || 0)) : (-38 * sc);
      window.G.VFX.draw(ctx, 'naruto-fuma-shuriken', 'naruto-fuma-steel', hx, hy, {
        scale: 0.9, angle: aim, frame: 0, alpha: options.alpha ?? 1,
      });
    }
    ctx.restore();
    return true;
  }

  const api = {
    dex: 30002,
    load,
    draw,
    pickFrame,
    get loaded() { return !!(metadata && images.body); },
    get metadata() { return metadata; },
  };
  window.SasukeArt = api;
  window.G = window.G || {};
  window.G.SasukeArt = api;
})();
