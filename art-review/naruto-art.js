/* Naruto Uzumaki v3 Unified Chibi Pixel-Art Runtime (matching Deidara's quality).
 * Renders:
 *  - Base Shippuden Naruto (4-beat non-gliding run + directional idle/cast/hurt)
 *  - Dedicated authored 3-stage transformations (NO muddy color overlays!):
 *      Stage 1: One-Tail Red Cloak (fox ears + blazing red tail)
 *      Stage 2: Golden Kurama Mode (KCM2 radiant gold coat)
 *      Stage 3: Six Paths Sage Mode (gold haori + black inner suit + hovering + Truth-Seeking Balls)
 *  - 8 authored pixel-art jutsu/VFX props (Fuma Shuriken, Kunai, Rasengan, Gold Rasengan,
 *      Rasenshuriken, Bijuu Shuriken, Truth-Seeking Ball, Skyward Chakra Pillar)
 */
(() => {
  'use strict';
  const base = new URL('./', document.currentScript.src), images = {}, whites = {};
  let metadata, pending;

  const direction = dir => typeof dir === 'string'
    ? dir
    : ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'][((dir || 0) % 8 + 8) % 8];

  async function load() {
    if (pending) return pending;
    pending = (async () => {
      const response = await fetch(new URL('naruto-frames.json?v=naruto20261222v5', base));
      if (!response.ok) throw Error('鳴人 v3 動畫資料載入失敗');
      metadata = await response.json();
      await Promise.all(Object.entries(metadata.sheets).map(async ([key, sheet]) => {
        const image = new Image(), url = new URL(sheet.source, base);
        url.searchParams.set('v', sheet.sha256);
        image.src = url.href;
        await image.decode();
        images[key] = image;
        if (key === 'body' || key === 'forms') {
          const flash = document.createElement('canvas');
          flash.width = image.width;
          flash.height = image.height;
          const fctx = flash.getContext('2d');
          fctx.drawImage(image, 0, 0);
          fctx.globalCompositeOperation = 'source-in';
          fctx.fillStyle = '#fff';
          fctx.fillRect(0, 0, flash.width, flash.height);
          whites[key] = flash;
        }
      }));
      api.loaded = true;
      return api;
    })().catch(error => { pending = null; throw error; });
    return pending;
  }

  function walkMotion(facing, tSec, hover = false) {
    const ph = tSec * 9.5 * Math.PI * 0.5;
    const bounce = Math.abs(Math.sin(ph));
    const stride = Math.sin(ph);
    const isSide = facing === 'left' || facing === 'right';
    return {
      bobY: hover ? (-5 + Math.sin(tSec * 5.2) * 2.5) : (-bounce * 4.5),
      scaleX: hover ? 1 : (1 + (1 - bounce) * 0.055),
      scaleY: hover ? 1 : (1 - (1 - bounce) * 0.055 + bounce * 0.035),
      tilt: isSide ? (hover ? 0.06 : 0.065 * bounce) : 0.04 * stride,
    };
  }

  function sample(state = 'idle', time = 0, dir = 0, pose = null, cloakStage = 0) {
    if (!metadata) return null;
    const d = direction(dir);
    const tSec = Math.max(0, Number(pose?.walkTime ?? time) || 0);
    const step = Math.floor(tSec * 9.5) % 4;
    const isMoving = state === 'walk' || state === 'move';
    const isSide = d === 'left' || d === 'right';

    // Dedicated authored transformation sheets for Stage 1 / 2 / 3!
    if (cloakStage >= 1 && metadata.sheets.forms) {
      const pfx = cloakStage >= 3 ? 's3_' : cloakStage === 2 ? 's2_' : 's1_';
      const frames = metadata.sheets.forms.frames;
      let key = pfx + 'idle';
      let motion = cloakStage >= 3 ? { bobY: -5 + Math.sin(tSec * 5.0) * 2.5, scaleX: 1, scaleY: 1, tilt: 0 } : null;
      if (isMoving) {
        key = step === 0 ? (pfx + 'run1') : step === 2 ? (pfx + 'run2') : (pfx + 'idle');
        motion = walkMotion(d, tSec, cloakStage >= 3);
      } else if (d === 'down') {
        key = pfx + 'frontIdle';
      }
      const frame = frames[key] || frames[pfx + 'idle'];
      return { ...frame, key, sheet: 'forms', direction: d, state, motion };
    }

    // Base Shippuden Naruto sheet
    const frames = metadata.sheets.body.frames;
    const baseIdle = d === 'down' ? 'frontIdle' : d === 'up' ? 'backIdle' : 'idle';
    const baseRun = d === 'down' ? 'frontRun' : d === 'up' ? 'backRun' : 'run';
    let key = baseIdle;
    let motion = null;

    if (isMoving) {
      key = step === 0 ? (baseRun + '1') : step === 2 ? (baseRun + '2') : baseIdle;
      motion = walkMotion(d, tSec, false);
    } else if (state === 'hurt' || state === 'faint' || state === 'death') {
      key = 'hurt';
    } else if (state === 'cast' || pose) {
      key = d === 'down' ? 'frontCast' : d === 'up' ? 'backIdle' : 'cast';
    }

    const frame = frames[key] || frames[baseIdle];
    return { ...frame, key, sheet: 'body', direction: d, state, motion };
  }

  function draw(ctx, actor = {}, options) {
    if (!options) { options = actor; actor = {}; }
    if (!api.loaded) { void load().catch(() => {}); return false; }

    const st = G.NarutoRework?.stateFor?.(actor);
    const combatClock = st?.clock;
    const smoothWalkTime = Number.isFinite(options.time)
      ? options.time
      : Number.isFinite(combatClock)
        ? combatClock
        : (actor.anim ? ((actor.anim.frame || 0) * 6 + (actor.anim.t || 0)) / 60 : 0);

    const state = options.state || 'idle';
    const livePose = options.pose ?? G.NarutoRework?.activeFor?.(actor);
    const cloakStage = options.cloakStage ?? st?.cloak?.stage ?? (options.kyuubi ? 1 : 0);
    const dirVal = options.dir ?? actor.anim?.dir ?? 0;
    const frame = sample(state, smoothWalkTime, dirVal, livePose ? { ...livePose, walkTime: smoothWalkTime } : { walkTime: smoothWalkTime }, cloakStage);
    if (!frame) return false;

    const img = images[frame.sheet];
    if (!img) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const height = options.height ?? 64;
    const k = height / frame.bodyHeight;
    const m = frame.motion;
    const x = options.x ?? 0;
    const y = (options.y ?? 0) + (m?.bobY ?? 0);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale((frame.direction === 'left' ? -k : k) * (m?.scaleX ?? 1), k * (m?.scaleY ?? 1));
    if (m?.tilt) ctx.rotate(m.tilt);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    if (options.flash && whites[frame.sheet]) {
      ctx.globalAlpha *= 0.55;
      ctx.drawImage(whites[frame.sheet], sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    }
    ctx.restore();
    return true;
  }

  function drawProp(ctx, key, x, y, options = {}) {
    if (!api.loaded || !metadata?.sheets?.props || !images.props) return false;
    const frame = metadata.sheets.props.frames[key];
    if (!frame) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const size = options.size ?? 48;
    const k = size / 110;
    const sxMul = options.scaleX ?? 1;
    const syMul = options.scaleY ?? 1;
    ctx.save();
    ctx.translate(x, y);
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
    dex: 30001,
    loaded: false,
    load,
    sample,
    draw,
    drawProp,
    get metadata() { return metadata; },
  };
  window.NarutoArt = api;
  if (window.G) G.NarutoArt = api;
})();
