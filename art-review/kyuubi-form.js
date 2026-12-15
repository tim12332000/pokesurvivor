/* Valley of the End One-Tail Nine-Tails Chakra Cloak: preserves 100% of Naruto's full directional, walk, attack, Rasengan & throw animations while wrapping him in a boiling crimson chakra cloak, fox ears, and fierce animated flame tail. */
(() => {
  'use strict';
  const installed = new WeakSet();
  let readyFlag = true;

  function load() {
    readyFlag = true;
    return Promise.resolve(window.KyuubiForm);
  }

  function install(G, { enabled = () => true } = {}) {
    if (installed.has(G)) return G.KyuubiForm;
    installed.add(G);
    const shadow = owner => G.NarutoClones?.actors.includes(owner);
    const source = owner => shadow(owner) ? owner.owner : owner;
    const effect = owner => G.NarutoSupport?.effects.find(f => f.owner === source(owner) && f.world === G.World && f.mode === 'nine-tails-cloak' && f.age < f.ttl);
    const active = owner => {
      const root = source(owner);
      return !!(readyFlag && enabled() && (root === G.Game.player || G.SelfClones?.isActor(root)) && root?.dex === 30001 && !root.dead && root.hp > 0 && !owner.dead && (!shadow(owner) || owner.world === G.World) && effect(owner));
    };

    // Return null from poseFor so Naruto & clones keep ALL native redrawn walk/run/attack/Rasengan/throw/seal animations!
    function poseFor() { return null; }

    // Wrap Animator.prototype.draw to render the animated tail behind and boiling crimson chakra cloak + fox ears right onto every real animation frame!
    const origDraw = G.Sprites.Animator.prototype.draw;
    G.Sprites.Animator.prototype.draw = function(ctx, x, y, options = {}) {
      if (this.dex === 30001 && G.NarutoArt) return origDraw.apply(this, arguments);
      const owner = G.Game.player?.anim === this ? G.Game.player
        : G.SelfClones?.actors().find(a => a.anim === this)
        || G.NarutoClones?.actors.find(a => a.anim === this);
      if (!owner || !active(owner)) return origDraw.apply(this, arguments);

      const buff = effect(owner);
      const age = Math.max(0, buff?.age || 0);
      const scale = Math.min(1.4, Math.max(.65, this.scale || 1));
      const fade = Math.max(0, Math.min(1, age / .2, ((buff?.ttl || 1) - age) / .25));
      const dir = this.dir ?? 0;
      const tailInFront = dir === 3 || dir === 4 || dir === 5; // facing north: tail trails south in front of body

      // 1. Draw fierce animated crimson-orange flame tail behind (when facing south/left/right)
      if (!tailInFront && G.NarutoCloakVFX?.drawTail) {
        G.NarutoCloakVFX.drawTail(ctx, x, y, age, dir, scale, (options.alpha ?? 1) * fade);
      }

      // 2. Draw Naruto's FULL real crisp pixel animation (no blurry shadowBlur!)
      origDraw.apply(this, arguments);

      // 2b. When facing north, tail trails behind the back (foreground on screen)
      if (tailInFront && G.NarutoCloakVFX?.drawTail) {
        G.NarutoCloakVFX.drawTail(ctx, x, y, age, dir, scale, (options.alpha ?? 1) * fade);
      }

      // 3. Draw glowing translucent crimson fox ears + boiling cloak rim accents tracking Naruto's actual moving body!
      if (G.NarutoCloakVFX?.drawOverlay) {
        G.NarutoCloakVFX.drawOverlay(ctx, x, y, age, dir, scale, (options.alpha ?? 1) * fade, !!shadow(owner));
      }
    };

    G.KyuubiForm = {
      active,
      poseFor,
      get image() { return true; },
      get directionalImage() { return true; },
      get metadata() { return null; }
    };
    return G.KyuubiForm;
  }

  window.KyuubiForm = { load, install, get image() { return true; }, get metadata() { return null; } };
})();
