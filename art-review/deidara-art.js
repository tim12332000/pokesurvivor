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
    // 4-beat lively chibi run cycle: run1 -> idle -> run2 -> idle so feet visibly stride instead of gliding
    const cycleFor = (facing, tSec) => {
      const step = Math.floor(tSec * 9.5) % 4;
      const baseIdle = facing === 'down' ? 'frontIdle' : facing === 'up' ? 'backIdle' : 'idle';
      const baseRun = facing === 'down' ? 'frontRun' : facing === 'up' ? 'backRun' : 'run';
      if (step === 0) return { key: baseRun + '1', step };
      if (step === 2) return { key: baseRun + '2', step };
      return { key: baseIdle, step };
    };
    const walkMotion = (facing, tSec) => {
      const phase = tSec * 9.5 * Math.PI * 0.5;
      const bounce = Math.abs(Math.sin(phase));
      const stride = Math.sin(phase);
      const isSide = facing === 'left' || facing === 'right';
      return {
        bobY: -bounce * 4.5,
        scaleX: 1 + (1 - bounce) * 0.06,
        scaleY: 1 - (1 - bounce) * 0.06 + bounce * 0.04,
        tilt: isSide ? 0.065 * bounce : 0.045 * stride,
      };
    };

    let key = idle;
    let motion = null;
    if (state === 'walk' || state === 'move') {
      const c = cycleFor(movementDirection, walkTime);
      key = c.key;
      motion = walkMotion(movementDirection, walkTime);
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
    const result = { ...frame, key, sheet: 'body', direction: d, source: metadata.sheets.body.source, state, motion };
    if (composite) {
      const lower = cycleFor(movementDirection, walkTime);
      result.motion = walkMotion(movementDirection, walkTime);
      result.lowerFrame = {
        ...frames[lower.key],
        key: lower.key,
        sheet: 'body',
        direction: movementDirection,
        source: metadata.sheets.body.source,
        state: 'walk',
        motion: result.motion,
      };
      result.splitHeight = 0.34;
    }
    return result;
  }

  function paintFrame(ctx, frame, options) {
    const [sx, sy, sw, sh] = frame.rect;
    const k = (options.height ?? 64) / frame.bodyHeight;
    const m = frame.motion;
    const bobY = m?.bobY ?? 0;
    const scaleX = m?.scaleX ?? 1;
    const scaleY = m?.scaleY ?? 1;
    const tilt = m?.tilt ?? 0;
    ctx.save();
    ctx.translate(options.x ?? 0, (options.y ?? 0) + bobY);
    ctx.scale((frame.direction === 'left' ? -k : k) * scaleX, k * scaleY);
    if (tilt) ctx.rotate(tilt);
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
    const combatClock = G.NarutoDeidara?.stateFor?.(actor)?.clock;
    const smoothWalkTime = Number.isFinite(combatClock)
      ? combatClock
      : (actor.anim ? ((actor.anim.frame || 0) * 6 + (actor.anim.t || 0)) / 60 : (options.time ?? 0));
    const state = options.state || 'idle';
    const isMoving = state === 'walk' || state === 'move' || !!livePose?.moving;
    const pose = livePose
      ? { ...livePose, moving: isMoving, walkTime: smoothWalkTime }
      : (isMoving ? { moving: true, walkTime: smoothWalkTime } : null);
    const frame = sample(
      state,
      state === 'walk' || state === 'move' ? smoothWalkTime : (options.time ?? pose?.age ?? 0),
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
    const scaleX = options.scaleX ?? 1;
    const scaleY = options.scaleY ?? 1;
    ctx.save();
    ctx.translate(x, y);
    if (options.rotation) ctx.rotate(options.rotation);
    ctx.scale(scaleX, scaleY);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.imageSmoothingEnabled = true;
    // Pillar base is anchored strictly to the bottom edge (-size) so it grows straight up from the fixed floor point!
    ctx.drawImage(img, -size * 0.5, -size, size, size);
    if (options.flash > 0.02 && whites.starburst) {
      ctx.globalAlpha *= Math.min(1, options.flash);
      ctx.drawImage(whites.starburst, -size * 0.5, -size, size, size);
    }
    ctx.restore();
    return true;
  }

  function drawMountBird(ctx, x, y, options = {}) {
    if (!api.loaded || !images.mountBird) {
      if (!api.loaded) void load().catch(() => {});
      return false;
    }
    const img = images.mountBird;
    const size = options.size ?? 160;
    const sxSign = options.flipX ? -1 : 1;
    const scaleX = options.scaleX ?? 1;
    const scaleY = options.scaleY ?? 1;
    ctx.save();
    ctx.translate(x, y);
    if (options.rotation) ctx.rotate(options.rotation);
    ctx.scale(sxSign * scaleX, scaleY);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
    ctx.restore();
    return true;
  }

  function drawCutIn(ctx, t, options = {}) {
    if (!api.loaded || !images.body || !metadata?.sheets?.body) return false;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const dpr = Math.max(1, Math.min(3, W / Math.max(320, window.innerWidth || W)));
    // Slide-in (0..0.18), hold (0.18..0.82), slide/fade-out (0.82..1)
    const enter = t < 0.16 ? t / 0.16 : 1;
    const exit = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1;
    const alpha = Math.min(enter, exit);
    const slideOffset = (1 - enter) * W * 0.35;
    const bandH = Math.round(Math.min(H * 0.26, Math.max(138 * dpr, W * 0.40)));
    const bandY = Math.round(H * 0.33);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;

    // Cinematic dark anime slate backdrop band
    const bgGrad = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
    bgGrad.addColorStop(0, 'rgba(15, 20, 26, 0.92)');
    bgGrad.addColorStop(0.5, 'rgba(30, 38, 46, 0.90)');
    bgGrad.addColorStop(1, 'rgba(12, 16, 22, 0.94)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, bandY, W, bandH);

    // Clip inside cinematic band
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, bandY, W, bandH);
    ctx.clip();

    // Dynamic anime speed lines streaking across the dark sky
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.lineWidth = 2 * dpr;
    for (let i = 0; i < 14; i++) {
      const ly = bandY + ((i * 37 + t * 180) % bandH);
      ctx.beginPath();
      ctx.moveTo(-40, ly + 12 * dpr);
      ctx.lineTo(W + 40, ly - 18 * dpr);
      ctx.stroke();
    }

    // Close-up of Deidara making the one-handed Katsu hand seal (frontKatsu frame)
    const frame = metadata.sheets.body.frames.frontKatsu || metadata.sheets.body.frames.katsu || metadata.sheets.body.frames.frontIdle;
    if (frame) {
      const [sx, sy, sw, sh] = frame.rect;
      // Crop upper 68% (intense eyes + headband + raised hand seal!) and scale generously inside the band
      const cropH = Math.round(sh * 0.68);
      const drawH = bandH * 0.92;
      const drawW = drawH * (sw / cropH);
      const cx = W * 0.5 + slideOffset;
      const cy = bandY + bandH * 0.40;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(images.body, sx, sy, sw, cropH, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
      if (t < 0.14 && whites.body) {
        ctx.globalAlpha = alpha * (1 - t / 0.14) * 0.55;
        ctx.drawImage(whites.body, sx, sy, sw, cropH, cx - drawW * 0.5, cy - drawH * 0.54, drawW, drawH);
        ctx.globalAlpha = alpha;
      }
    }

    // Subtitle bar at bottom of the cut-in banner matching the iconic anime screenshot!
    const subH = Math.round(bandH * 0.34);
    const subY = bandY + bandH - subH - Math.round(4 * dpr);
    const subW = Math.min(W * 0.88, 340 * dpr);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.fillRect((W - subW) * 0.5, subY, subW, subH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const zhSize = Math.round(Math.max(13 * dpr, subH * 0.38));
    const jpSize = Math.round(Math.max(11 * dpr, subH * 0.32));
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.lineWidth = 3 * dpr;
    ctx.font = `bold ${zhSize}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
    const zhY = subY + subH * 0.33;
    ctx.strokeText('藝術就是爆炸！！', W * 0.5, zhY);
    ctx.fillText('藝術就是爆炸！！', W * 0.5, zhY);

    ctx.font = `bold ${jpSize}px "Noto Sans JP", "Yu Gothic", sans-serif`;
    const jpY = subY + subH * 0.74;
    ctx.strokeText('芸術は爆発なのだァァ！！', W * 0.5, jpY);
    ctx.fillText('芸術は爆発なのだァァ！！', W * 0.5, jpY);

    ctx.restore();

    // Crisp top & bottom anime frame borders
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.fillRect(0, bandY, W, Math.max(2, 2 * dpr));
    ctx.fillRect(0, bandY + bandH - Math.max(2, 2 * dpr), W, Math.max(2, 2 * dpr));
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
    drawMountBird,
    drawCutIn,
    handSocketWorld,
    get ready() { return load(); },
    get metadata() { return metadata; },
    get images() { return images; },
  };
  window.DeidaraArt = api;
  if (window.G) G.DeidaraArt = api;
})();
