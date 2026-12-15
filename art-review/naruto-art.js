/* Unified Chibi Pixel-Art Naruto Uzumaki sprite runtime (matching Deidara's art pipeline).
 * Read-only pose sampling; combat owns all clocks. Includes seamless Kyuubi One-Tail aura overlay.
 */
(() => {
  'use strict';
  const base = new URL('./', document.currentScript.src), images = {}, whites = {}, kyuuTints = {}, goldTints = {}, sixTints = {};
  let metadata, pending;

  const direction = dir => typeof dir === 'string'
    ? dir
    : ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'][((dir || 0) % 8 + 8) % 8];

  async function load() {
    if (pending) return pending;
    pending = (async () => {
      const response = await fetch(new URL('naruto-frames.json', base));
      if (!response.ok) throw Error('鳴人動畫資料載入失敗');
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
        const fctx = flash.getContext('2d');
        fctx.drawImage(image, 0, 0);
        fctx.globalCompositeOperation = 'source-in';
        fctx.fillStyle = '#fff';
        fctx.fillRect(0, 0, flash.width, flash.height);
        whites[key] = flash;

        const makeTint = col => {
          const cv = document.createElement('canvas');
          cv.width = image.width;
          cv.height = image.height;
          const tctx = cv.getContext('2d');
          tctx.drawImage(image, 0, 0);
          tctx.globalCompositeOperation = 'source-in';
          tctx.fillStyle = col;
          tctx.fillRect(0, 0, cv.width, cv.height);
          return cv;
        };
        kyuuTints[key] = makeTint('#ff381f');
        goldTints[key] = makeTint('#ffcf2e');
        sixTints[key] = makeTint('#fff07c');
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

    const cycleFor = (facing, tSec) => {
      const step = Math.floor(tSec * 9.5) % 4;
      const baseIdle = facing === 'down' ? 'frontIdle' : facing === 'up' ? 'backIdle' : 'idle';
      const baseRun = facing === 'down' ? 'frontRun' : facing === 'up' ? 'backRun' : 'run';
      if (step === 0) return { key: baseRun + '1', step };
      if (step === 2) return { key: baseRun + '2', step };
      return { key: baseIdle, step };
    };
    const walkMotion = (facing, tSec) => {
      const ph = tSec * 9.5 * Math.PI * 0.5;
      const bounce = Math.abs(Math.sin(ph));
      const stride = Math.sin(ph);
      const isSide = facing === 'left' || facing === 'right';
      return {
        bobY: -bounce * 4.5,
        scaleX: 1 + (1 - bounce) * 0.06,
        scaleY: 1 - (1 - bounce) * 0.06 + bounce * 0.04,
        tilt: isSide ? 0.07 * bounce : 0.045 * stride,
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
      if (phase === 'seal') key = named('seal');
      else if (phase === 'punch') key = named('recover');
      else if (phase === 'charge') key = named('charge');
      else if (phase === 'release') key = named('release');
      else if (phase === 'recover') key = named('recover');
      else if (phase === 'shout') key = named('shout');
      else if (phase === 'summon' || phase === 'ult') key = named('summon');
      else if (phase === 'throw') key = named(p < 0.32 ? 'charge' : p < 0.75 ? 'release' : 'recover');
      else key = named('seal');
    } else if (state === 'cast' || pose) {
      const kind = pose?.kind || pose?.type || '';
      const duration = Math.max(0.25, pose?.duration || 0.5);
      const prog = age / duration;
      if (/clone|seal/.test(kind)) key = named('seal');
      else if (/bijuu|toad|summon|ult/.test(kind)) key = named('summon');
      else if (/cloak|shout/.test(kind)) key = named('shout');
      else if (prog < 0.32) key = named('charge');
      else if (prog < 0.78) key = named('release');
      else key = named('recover');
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
      result.splitHeight = 0.32;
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
    const stage = options.cloakStage ?? (options.kyuubi ? 1 : 0);
    const hoverY = stage >= 3 ? (-4 + Math.sin((options.cloakAge || 0) * 5.2) * 2.5) : 0;
    ctx.save();
    ctx.translate(options.x ?? 0, (options.y ?? 0) + bobY + hoverY);
    ctx.scale((frame.direction === 'left' ? -k : k) * scaleX, k * scaleY);
    if (tilt) ctx.rotate(tilt);
    ctx.globalAlpha *= options.alpha ?? 1;
    ctx.imageSmoothingEnabled = false;
    const auraTint = stage >= 3 ? sixTints.body : stage === 2 ? goldTints.body : stage === 1 ? kyuuTints.body : null;
    if (stage > 0 && auraTint) {
      const pulse = 1 + (stage >= 2 ? 0.065 : 0.05) * Math.sin((options.cloakAge || 0) * 14);
      ctx.save();
      ctx.scale((stage >= 2 ? 1.12 : 1.09) * pulse, (stage >= 2 ? 1.09 : 1.07) * pulse);
      ctx.globalAlpha *= stage >= 3 ? 0.78 : stage === 2 ? 0.68 : 0.58;
      ctx.drawImage(auraTint, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1] + 2, sw, sh);
      ctx.restore();
    }
    ctx.drawImage(images.body, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
    if (stage > 0 && auraTint) {
      ctx.save();
      ctx.globalAlpha *= stage >= 3 ? 0.42 : stage === 2 ? 0.36 : 0.24;
      ctx.drawImage(auraTint, sx, sy, sw, sh, -frame.anchor[0], -frame.anchor[1], sw, sh);
      ctx.restore();
    }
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
    const livePose = options.pose ?? G.NarutoRework?.activeFor?.(actor);
    const dir = livePose && Number.isFinite(livePose.aim)
      ? G.Sprites.dirFromAngle(livePose.aim)
      : (options.dir ?? actor.anim?.dir ?? 0);
    const frame = sample(options.state || 'cast', options.time ?? livePose?.age ?? 0, dir, livePose);
    if (!frame) return { x: actor.x, y: actor.y - height * 0.5 };
    const k = height / frame.bodyHeight;
    const [ox, oy] = frame.handSocket || [20, -46];
    const sign = frame.direction === 'left' ? -1 : 1;
    return { x: actor.x + ox * k * sign, y: actor.y + oy * k };
  }

  function draw(ctx, actor = {}, options) {
    if (!options) { options = actor; actor = {}; }
    if (!api.loaded) { void load().catch(() => {}); return false; }
    const livePose = options.pose ?? G.NarutoRework?.activeFor?.(actor);
    const st = G.NarutoRework?.stateFor?.(actor);
    const combatClock = st?.clock;
    const smoothWalkTime = Number.isFinite(options.time)
      ? options.time
      : Number.isFinite(combatClock)
        ? combatClock
        : (actor.anim ? ((actor.anim.frame || 0) * 6 + (actor.anim.t || 0)) / 60 : 0);
    const state = options.state || 'idle';
    const isMoving = state === 'walk' || state === 'move' || !!livePose?.moving;
    const pose = livePose
      ? { ...livePose, moving: isMoving, walkTime: smoothWalkTime }
      : (isMoving ? { moving: true, walkTime: smoothWalkTime } : null);
    const dirVal = pose && !pose.moving && Number.isFinite(pose.aim)
      ? G.Sprites.dirFromAngle(pose.aim)
      : (options.dir ?? actor.anim?.dir ?? 0);
    const frame = sample(
      state,
      state === 'walk' || state === 'move' ? smoothWalkTime : (options.time ?? pose?.age ?? 0),
      dirVal,
      pose
    );
    if (!frame) return false;

    const cloakStage = options.cloakStage ?? st?.cloak?.stage ?? (options.kyuubi ? 1 : 0);
    const kyuubi = cloakStage > 0;
    const cloakAge = options.cloakAge ?? st?.cloak?.age ?? smoothWalkTime;
    const scale = (options.height ?? 64) / 64;
    const cx = options.x ?? 0, cy = options.y ?? 0;

    // Stage 1: Red One-Tail flame tail; Stage 2: Golden Kurama chakra twin streams; Stage 3: Six Paths 9 Truth-Seeking Balls halo!
    if (cloakStage === 1 && G.NarutoCloakVFX?.drawTail) {
      G.NarutoCloakVFX.drawTail(ctx, cx, cy, cloakAge, dirVal, scale, options.alpha ?? 1);
    } else if (cloakStage === 2) {
      drawGoldKuramaAura(ctx, cx, cy, cloakAge, scale, options.alpha ?? 1, !!options.isClone);
    } else if (cloakStage >= 3) {
      drawSixPathsHalo(ctx, cx, cy, cloakAge, scale, options.alpha ?? 1, true, !!options.isClone);
    }

    const ok = paint(ctx, frame, { ...options, kyuubi, cloakStage, cloakAge });

    if (cloakStage === 1 && G.NarutoCloakVFX?.drawOverlay) {
      G.NarutoCloakVFX.drawOverlay(ctx, cx, cy, cloakAge, dirVal, scale, options.alpha ?? 1, !!options.isClone);
    } else if (cloakStage === 2) {
      drawGoldKuramaMotes(ctx, cx, cy, cloakAge, scale, options.alpha ?? 1, !!options.isClone);
    } else if (cloakStage >= 3) {
      drawSixPathsHalo(ctx, cx, cy, cloakAge, scale, options.alpha ?? 1, false, !!options.isClone);
    }
    return ok;
  }

  function drawGoldKuramaAura(ctx, x, y, age, scale, alpha, isClone) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha * 0.72;
    const grad = ctx.createRadialGradient(0, -28, 4, 0, -28, 34);
    grad.addColorStop(0, 'rgba(255,244,160,0.85)');
    grad.addColorStop(0.55, 'rgba(255,196,36,0.45)');
    grad.addColorStop(1, 'rgba(255,150,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -28, 34, 0, Math.PI * 2);
    ctx.fill();
    // Flowing golden cloak flames behind
    const flames = isClone ? 3 : 6;
    for (let i = 0; i < flames; i++) {
      const side = (i % 2 === 0 ? -1 : 1) * (10 + (i >> 1) * 6);
      const sway = Math.sin(age * 8 + i * 1.4) * 5;
      ctx.fillStyle = i % 2 ? '#ffe566' : '#ffaa1d';
      ctx.beginPath();
      ctx.ellipse(side + sway, -24 - (i % 3) * 8, 5, 14, side * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGoldKuramaMotes(ctx, x, y, age, scale, alpha, isClone) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const n = isClone ? 4 : 9;
    for (let i = 0; i < n; i++) {
      const life = (age * 1.3 + i * 0.17) % 1;
      const sx = Math.cos(i * 2.3 + age * 2) * (12 + (i % 3) * 4);
      const sy = -6 - life * 54;
      ctx.globalAlpha = alpha * (1 - life) * 0.9;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffe866' : '#ffae19';
      ctx.fillRect(Math.round(sx), Math.round(sy), i % 2 ? 3 : 2, i % 2 ? 3 : 2);
    }
    ctx.restore();
  }

  function drawSixPathsHalo(ctx, x, y, age, scale, alpha, behind, isClone) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const hover = -4 + Math.sin(age * 5.2) * 2.5;
    if (behind) {
      // Divine radiant Six Paths golden aura + back magatama glow
      ctx.globalAlpha = alpha * 0.78;
      const grad = ctx.createRadialGradient(0, -30 + hover, 6, 0, -30 + hover, 40);
      grad.addColorStop(0, 'rgba(255,252,210,0.92)');
      grad.addColorStop(0.5, 'rgba(255,214,68,0.48)');
      grad.addColorStop(1, 'rgba(255,180,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -30 + hover, 40, 0, Math.PI * 2);
      ctx.fill();
    }
    // 9 iconic black Truth-Seeking Balls (Gudōdama) orbiting behind/around Six Paths Naruto!
    const count = isClone ? 3 : 9;
    const rx = 30, ry = 17, cy = -34 + hover;
    for (let i = 0; i < count; i++) {
      const a = age * 2.3 + (i * Math.PI * 2) / count;
      const isBack = Math.sin(a) < 0;
      if (isBack !== behind) continue;
      const bx = Math.cos(a) * rx;
      const by = cy + Math.sin(a) * ry;
      ctx.globalAlpha = alpha * 0.96;
      // Subtle gold-white divine rim around pure black Truth-Seeking Orb
      ctx.fillStyle = '#fff3a0';
      ctx.beginPath();
      ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090f';
      ctx.beginPath();
      ctx.arc(bx, by, 3.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(Math.round(bx - 1.5), Math.round(by - 2), 1.5, 1.5);
    }
    ctx.restore();
  }

  const api = {
    dex: 30001,
    loaded: false,
    load,
    sample,
    draw,
    handSocketWorld,
    get metadata() { return metadata; },
  };
  window.NarutoArt = api;
  if (window.G) G.NarutoArt = api;
})();
