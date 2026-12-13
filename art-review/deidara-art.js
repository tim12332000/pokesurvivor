/* Original Deidara artwork & Explosive Clay sprite runtime. Read-only pose sampling; combat owns all clocks. */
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
      const response = await fetch(new URL('deidara-frames.json', base));
      if (!response.ok) throw Error('迪達拉動畫資料載入失敗');
      metadata = await response.json();
      await Promise.all(Object.entries(metadata.sheets).map(async ([key, sheet]) => {
        const image = new Image(), url = new URL(sheet.source, base);
        url.searchParams.set('v', sheet.sha256);
        image.src = url.href;
        await image.decode();
        images[key] = image;
        const flash = document.createElement('canvas');
        flash.width = image.width;
        flash.height = image.height;
        const ctx = flash.getContext('2d');
        ctx.drawImage(image, 0, 0);
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, flash.width, flash.height);
        whites[key] = flash;
      }));
      api.loaded = true;
      return api;
    })().catch(error => { pending = null; throw error; });
    return pending;
  }

  function sample(state = 'idle', time = 0, dir = 0, pose = null) {
    if (!metadata) return null;
    const movementDirection = direction(dir);
    const age = Math.max(0, Number(time) || 0);
    const moving = !!pose?.moving;
    const phase = pose?.phase;
    const localAge = Math.max(0, Number(pose?.phaseAge) || 0);
    const phaseDuration = Math.max(0.001, Number(pose?.phaseDuration) || 0.3);
    const p = Math.min(1, localAge / phaseDuration);

    const activeUpper = !!phase && !['walk', 'move', 'hurt', 'faint', 'death'].includes(state);
    const composite = moving && activeUpper;
    const d = composite && Number.isFinite(pose?.aim)
      ? direction(G.Sprites.dirFromAngle(pose.aim))
      : movementDirection;
    const prefix = d === 'down' ? 'front' : d === 'up' ? 'back' : '';
    const named = name => prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name;
    const idle = prefix ? prefix + 'Idle' : 'idle';
    const walkTime = Math.max(0, Number(pose?.walkTime ?? time) || 0);
    const walkIndex = 1 + Math.floor(walkTime * 10) % 2;
    const walkKey = (facing, index = walkIndex) =>
      (facing === 'down' ? 'frontRun' : facing === 'up' ? 'backRun' : 'run') + index;

    let key = idle;
    if (state === 'walk' || state === 'move') {
      key = walkKey(movementDirection, 1 + Math.floor(age * 10) % 2);
    } else if (state === 'hurt') {
      key = 'hurt';
    } else if (state === 'faint' || state === 'death') {
      key = age < 0.22 ? 'exhausted' : 'faint';
    } else if (phase) {
      if (phase === 'katsu') key = named('katsu');
      else if (phase === 'summon') key = named('summon');
      else if (phase === 'mould') key = named('mould');
      else if (phase === 'throw') {
        key = named(p < 0.28 ? 'throwPrepare' : p < 0.72 ? 'throwRelease' : 'throwRecover');
      } else if (phase === 'prepare') key = named('throwPrepare');
      else if (phase === 'release') key = named('throwRelease');
      else if (phase === 'recover') key = named('throwRecover');
      else key = named('mould');
    } else if (state === 'cast' || pose) {
      const kind = pose?.kind || pose?.type || '';
      const duration = Math.max(0.25, pose?.duration || 0.55);
      const prog = age / duration;
      if (/katsu|detonate|art|c0/.test(kind)) key = named('katsu');
      else if (/c2|c3|c4|summon/.test(kind)) key = named('summon');
      else if (prog < 0.25) key = named('mould');
      else if (prog < 0.55) key = named('throwPrepare');
      else if (prog < 0.82) key = named('throwRelease');
      else key = named('throwRecover');
    }

    const frames = metadata.sheets.body.frames;
    const frame = frames[key] || frames[idle];
    const result = { ...frame, key, sheet: 'body', direction: d, source: metadata.sheets.body.source, state };
    if (composite) {
      const lowerKey = walkKey(movementDirection);
      result.lowerFrame = {
        ...frames[lowerKey],
        key: lowerKey,
        sheet: 'body',
        direction: movementDirection,
        source: metadata.sheets.body.source,
        state: 'walk',
      };
      result.splitHeight = 0.34;
    }
    return result;
  }

  function paintFrame(ctx, frame, options) {
    const [sx, sy, sw, sh] = frame.rect;
    const k = (options.height ?? 64) / frame.bodyHeight;
    ctx.save();
    ctx.translate(options.x ?? 0, options.y ?? 0);
    ctx.scale(frame.direction === 'left' ? -k : k, k);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(images.body, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    if (options.flash) {
      ctx.globalAlpha *= 0.55;
      ctx.drawImage(whites.body, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    }
    ctx.restore();
    return true;
  }

  function paint(ctx, frame, options = {}) {
    if (!frame.lowerFrame) return paintFrame(ctx, frame, options);
    const height = options.height ?? 64, x = options.x ?? 0, y = options.y ?? 0;
    const waist = y - height * frame.splitHeight, overlap = height / 128, span = height * 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - span, waist - overlap, span * 2, span);
    ctx.clip();
    paintFrame(ctx, frame.lowerFrame, options);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - span, y - span, span * 2, span - height * frame.splitHeight + overlap);
    ctx.clip();
    paintFrame(ctx, frame, options);
    ctx.restore();
    return true;
  }

  function handSocketWorld(actor, options = {}) {
    const height = options.height ?? (actor.bodyH || 64);
    const livePose = options.pose ?? G.NarutoDeidara?.activeFor?.(actor);
    const dir = livePose && Number.isFinite(livePose.aim)
      ? G.Sprites.dirFromAngle(livePose.aim)
      : (options.dir ?? actor.anim?.dir ?? 0);
    const frame = sample(options.state || 'cast', options.time ?? livePose?.age ?? 0, dir, livePose);
    if (!frame) return { x: actor.x, y: actor.y - height * 0.5 };
    const k = height / frame.bodyHeight;
    const [ox, oy] = frame.handSocket || [18, -46];
    const sign = frame.direction === 'left' ? -1 : 1;
    return { x: actor.x + ox * k * sign, y: actor.y + oy * k };
  }

  function draw(ctx, actor = {}, options) {
    if (!options) { options = actor; actor = {}; }
    if (!api.loaded) { void load().catch(() => {}); return false; }
    const livePose = options.pose ?? G.NarutoDeidara?.activeFor?.(actor);
    const state = options.state || 'idle';
    const pose = livePose?.moving && actor.anim
      ? { ...livePose, walkTime: ((actor.anim.frame || 0) * 6 + (actor.anim.t || 0)) / 60 }
      : livePose;
    const frame = sample(
      state,
      options.time ?? pose?.age ?? 0,
      pose && !pose.moving && Number.isFinite(pose.aim)
        ? G.Sprites.dirFromAngle(pose.aim)
        : (options.dir ?? actor.anim?.dir ?? 0),
      pose
    );
    return !!frame && paint(ctx, frame, options);
  }

  function drawRabbitClay(ctx, x, y, options = {}) {
    const size = options.size ?? 38;
    const s = size / 38;
    const sxSign = options.flipX ? -1 : 1;
    const stretchX = options.scaleX ?? 1;
    const stretchY = options.scaleY ?? 1;
    ctx.save();
    ctx.translate(x, y);
    if (options.rotation) ctx.rotate(options.rotation);
    ctx.scale(s * sxSign * stretchX, s * stretchY);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const outline = '#1e293b';
    const bodyFill = options.flash > 0.35 ? '#fffbeb' : '#ffffff';
    const shade = '#e2e8f0';
    const earPink = '#fbcfe8';

    // Cute fluffy round tail behind body
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-11, 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Back ear
    ctx.beginPath();
    ctx.ellipse(-2.5, -14, 3.6, 8.8, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = earPink;
    ctx.beginPath();
    ctx.ellipse(-2.5, -13.5, 1.7, 5.5, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // Front ear
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(3.5, -14.5, 3.8, 9.2, 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = earPink;
    ctx.beginPath();
    ctx.ellipse(3.5, -14, 1.8, 5.8, 0.16, 0, Math.PI * 2);
    ctx.fill();

    // Plump white clay body
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(-1, 3, 11.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Soft bottom clay shadow
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(-1, 7.2, 8.5, 3.4, 0, 0, Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-1, 3, 11.5, 9.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Cute little paws
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(6.5, 10.2, 3.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-5.5, 10.2, 3.8, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute big sparkling eyes + pink blush + tiny mouth
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.arc(3.2, -0.2, 2.1, 0, Math.PI * 2);
    ctx.arc(8.4, -0.2, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(2.6, -0.9, 0.75, 0, Math.PI * 2);
    ctx.arc(7.9, -0.9, 0.7, 0, Math.PI * 2);
    ctx.fill();
    // Pink blush cheeks
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.ellipse(0.6, 2.6, 2.1, 1.2, 0, 0, Math.PI * 2);
    ctx.ellipse(9.5, 2.4, 1.7, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tiny pink nose
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(6.0, 2.0, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Warning glow pulse right before exploding
    if (options.flash > 0.05) {
      ctx.fillStyle = `rgba(255, 238, 170, ${Math.min(0.68, options.flash * 0.75)})`;
      ctx.beginPath();
      ctx.ellipse(-1, 2, 12.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  function drawClay(ctx, key, x, y, options = {}) {
    if (key === 'rabbit') return drawRabbitClay(ctx, x, y, options);
    if (!api.loaded || !metadata?.sheets?.clay || !images.clay) {
      if (!api.loaded) void load().catch(() => {});
      return false;
    }
    const frame = metadata.sheets.clay.frames[key];
    if (!frame) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const size = options.size ?? 44;
    const scale = size / Math.max(frame.visibleWidth || 64, frame.visibleHeight || 64);
    ctx.save();
    ctx.translate(x, y);
    if (options.rotation) ctx.rotate(options.rotation);
    const sxSign = options.flipX ? -1 : 1;
    ctx.scale(scale * sxSign, scale);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(images.clay, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    if (options.flash) {
      ctx.globalAlpha *= Math.min(1, options.flash);
      ctx.drawImage(whites.clay, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    }
    ctx.restore();
    return true;
  }

  function drawWhiteClay(ctx, x, y, options = {}) {
    if (!api.loaded || !metadata?.sheets?.body || !whites.body) {
      if (!api.loaded) void load().catch(() => {});
      return false;
    }
    const dir = direction(options.dir ?? 0);
    const prefix = dir === 'down' ? 'front' : dir === 'up' ? 'back' : '';
    const key = options.key || (prefix ? prefix + 'Idle' : 'idle');
    const frame = metadata.sheets.body.frames[key] || metadata.sheets.body.frames.idle;
    if (!frame) return false;
    const [sx, sy, sw, sh] = frame.rect;
    const k = (options.height ?? 64) / frame.bodyHeight;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir === 'left' ? -k : k, k);
    ctx.imageSmoothingEnabled = false;
    // Soft dark outline halo underneath so the pure-white clay silhouette pops crisply on grass
    ctx.globalAlpha = (options.alpha ?? 1) * 0.35;
    ctx.filter = 'brightness(0.2)';
    for (const [ox, oy] of [[-1.2, 0], [1.2, 0], [0, -1.2], [0, 1.2]]) {
      ctx.drawImage(whites.body, sx, sy, sw, sh, -frame.anchor[0] + ox, -frame.anchor[1] + oy, sw, sh);
    }
    ctx.filter = 'none';
    ctx.globalAlpha = (options.alpha ?? 1) * 0.94;
    ctx.drawImage(whites.body, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    ctx.restore();
    return true;
  }

  function drawStarburst(ctx, x, y, options = {}) {
    if (!api.loaded || !images.starburst) {
      if (!api.loaded) void load().catch(() => {});
      return false;
    }
    const img = images.starburst;
    const size = options.size ?? 320;
    ctx.save();
    ctx.translate(x, y);
    if (options.rotation) ctx.rotate(options.rotation);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, -size * 0.5, -size * 0.54, size, size);
    if (options.flash > 0.02 && whites.starburst) {
      ctx.globalAlpha *= Math.min(1, options.flash);
      ctx.drawImage(whites.starburst, -size * 0.5, -size * 0.54, size, size);
    }
    ctx.restore();
    return true;
  }

  const api = {
    loaded: false,
    load,
    sample,
    paint,
    draw,
    drawClay,
    drawWhiteClay,
    drawStarburst,
    handSocketWorld,
    get ready() { return load(); },
    get metadata() { return metadata; },
    get images() { return images; },
  };
  window.DeidaraArt = api;
  if (window.G) G.DeidaraArt = api;
})();
