/* Valley of the End standing One-Tail Nine-Tails Chakra Cloak form. */
(() => {
  'use strict';
  const script = new URL(document.currentScript.src), base = new URL('./', script), installed = new WeakSet();
  const version = script.searchParams.get('v') || 'one-tail-standing-v1';
  const assetURL = path => { const url = new URL(path, base); url.searchParams.set('v', version); return url; };
  let metadata, image, directionalImage, pending;

  function load() {
    if (pending) return pending;
    pending = (async () => {
      const source = new Image();
      source.src = assetURL('naruto-kyuubi/one-tail-standing.png').href;
      await source.decode();
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      canvas.dataset.source = source.src;
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0);
      image = directionalImage = canvas;
      metadata = {
        source: 'naruto-kyuubi/one-tail-standing.png',
        bodyHeight: source.height * 0.76,
        width: source.width,
        height: source.height,
        anchor: [Math.round(source.width * 0.56), source.height - 2]
      };
      return window.KyuubiForm;
    })().catch(error => { pending = null; throw error; });
    return pending;
  }

  function install(G, { enabled = () => true } = {}) {
    if (installed.has(G)) return G.KyuubiForm;
    installed.add(G);
    const shadow = owner => G.NarutoClones?.actors.includes(owner);
    const source = owner => shadow(owner) ? owner.owner : owner;
    const effect = owner => G.NarutoSupport?.effects.find(f => f.owner === source(owner) && f.world === G.World && f.mode === 'nine-tails-cloak' && f.age < f.ttl);
    const active = owner => {
      const root = source(owner);
      return !!(image && enabled() && (root === G.Game.player || G.SelfClones?.isActor(root)) && root?.dex === 30001 && !root.dead && root.hp > 0 && !owner.dead && (!shadow(owner) || owner.world === G.World) && effect(owner));
    };
    const smooth = value => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };

    function poseFor(animator) {
      const owner = G.Game.player?.anim === animator ? G.Game.player : G.SelfClones?.actors().find(a => a.anim === animator) || G.NarutoClones?.actors.find(a => a.anim === animator);
      if (owner?.anim !== animator || !active(owner)) return null;
      const action = G.AnimationLab.stateFor(animator), buff = effect(owner);
      const direction = action.direction;
      const aim = owner.comboT > 0 ? owner.comboAim : owner.target ? Math.atan2(owner.target.y - owner.y, owner.target.x - owner.x) : source(owner).aim;
      const mirror = direction === 'left' || (direction !== 'right' && Math.cos(aim || 0) < 0);
      const blend = smooth((buff.age - .15) / .22) * smooth((buff.ttl - buff.age) / .25);
      const moving = owner.walking || animator.base === 'Walk' || action.state === 'movement';
      const bob = moving ? Math.abs(Math.sin(buff.age * 13)) * 3.5 : Math.sin(buff.age * 6) * 1.4;
      const tilt = moving ? Math.sin(buff.age * 13) * 0.05 : 0;
      const pulseScale = buff.pulseFlash > 0 ? 1 + (buff.pulseFlash / .18) * 0.08 : 1;
      return {
        key: 'naruto-one-tail',
        animation: moving ? 'run' : 'idle',
        frame: 0,
        rect: [0, 0, metadata.width, metadata.height],
        anchor: metadata.anchor,
        mirror,
        direction,
        blend,
        bob,
        tilt,
        pulseScale,
        source: metadata.source,
        bodyHeight: metadata.bodyHeight,
        orb: null
      };
    }

    const draw = G.Sprites.Animator.prototype.draw;
    G.Sprites.Animator.prototype.draw = function(ctx, x, y, options = {}) {
      const pose = poseFor(this);
      if (!pose) return draw.apply(this, arguments);
      // Standing Valley of the End One-Tail sprite (crisp pixel art, upright fierce combat stance!)
      const scale = 72 * (this.scale || 1) / metadata.height * pose.pulseScale;
      const [sx, sy, w, h] = pose.rect;
      if (pose.blend < 1) {
        const opts = { ...options, alpha: (options.alpha ?? 1) * (1 - pose.blend) };
        draw.call(this, ctx, x, y, opts);
      }
      ctx.save();
      ctx.translate(x, y - pose.bob);
      if (pose.tilt) ctx.rotate(pose.tilt);
      ctx.scale((pose.mirror ? -1 : 1) * scale, scale);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha *= (options.alpha ?? 1) * pose.blend;
      ctx.drawImage(options.flash ? G.Sprites.white(image) : image, sx, sy, w, h, -pose.anchor[0], -pose.anchor[1], w, h);
      ctx.restore();
      const counters = G.AnimationLab.counters;
      counters.candidate++;
      counters.byState[pose.animation === 'run' ? 'movement' : 'idle'] = (counters.byState[pose.animation === 'run' ? 'movement' : 'idle'] || 0) + 1;
    };

    G.KyuubiForm = { active, poseFor, get image() { return image; }, get directionalImage() { return directionalImage; }, get metadata() { return metadata; } };
    return G.KyuubiForm;
  }

  window.KyuubiForm = { load, install, get image() { return image; }, get metadata() { return metadata; } };
})();
