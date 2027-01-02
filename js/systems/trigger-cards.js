/* ============ trigger-cards.js — 觸發與連鎖系列局內升級卡 ============
 * 四張跨角色通用局內觸發卡：
 *   1. substitutionJutsu   (替身術)   — 受傷／致死自動替身瞬移無敵＋原地起爆木樁（保留氣勢披帶）
 *   2. anbuExecute         (暗部斬殺) — 低血量瞬間處決＋X字刀光＋額外經驗球
 *   3. lightningResonance  (雷遁感應) — 命中／暴擊／忍具連彈累積層數降下連鎖天雷
 *   4. shadowMulticast     (影連印)   — 技能命中機率觸發影分身二重結印追擊
 */
(() => {
  'use strict';
  if (G.TriggerCards) return;

  const SUB_CD = [24, 18, 13, 9];
  const LIGHTNING_HITS = [6, 5, 4, 3, 3];
  const LIGHTNING_RADIUS = 175;
  const MULTICAST_CHANCE = 0.18;
  const MULTICAST_MOVE_DEDUP = 0.65;
  const MULTICAST_GLOBAL_CD = 0.28;
  const MULTICAST_DELAY = 0.15;
  const MULTICAST_SPLASH_R = 85;
  const MAX_XP_DROPS_PER_SEC = 12;

  const config = {
    subCd: SUB_CD,
    subMax: 4,
    executeMax: 4,
    lightningHits: LIGHTNING_HITS,
    lightningMax: 5,
    lightningRadius: LIGHTNING_RADIUS,
    multicastChance: MULTICAST_CHANCE,
    multicastMax: 4,
    mobExecuteThreshold: p => (p > 0 ? 0.08 + 0.06 * Math.min(4, p) : 0),
    bossExecuteThreshold: p => (p > 0 ? 0.025 + 0.025 * Math.min(4, p) : 0),
  };

  let states = new WeakMap();
  let logs = [], bolts = [], slashes = [], echoes = [], pendingEchoes = [];
  let internalDepth = 0;
  let forceMulticast = null;
  let globalClock = 0;
  let xpDropBucket = { sec: -1, count: 0 };

  const alive = e => !!e && !e.dead && e.hp > 0 && !e.friendly;
  const isBossLike = e => !!(e?.boss || e?.legend || e?.judge);
  const rootOf = o => (o && o.sourceOwner ? o.sourceOwner : o);
  const isOwnedActor = o => !!o && !o.dead && o.hp > 0 && (G.Game.everyone().includes(o) || G.SelfClones?.isActor?.(o));
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

  function getState(owner) {
    if (!owner) return null;
    let st = states.get(owner);
    if (!st) {
      st = {
        clock: 0,
        subCd: 0,
        lightningStacks: 0,
        lightningCd: 0,
        multicastGlobalCd: 0,
        multicastMoveCd: new Map(),
      };
      states.set(owner, st);
    }
    return st;
  }

  function clear(owner = null) {
    if (!owner) {
      states = new WeakMap();
      logs = [];
      bolts = [];
      slashes = [];
      echoes = [];
      pendingEchoes = [];
      globalClock = 0;
      xpDropBucket = { sec: -1, count: 0 };
      return;
    }
    states.delete(owner);
    logs = logs.filter(f => f.owner !== owner);
    echoes = echoes.filter(f => f.owner !== owner);
    pendingEchoes = pendingEchoes.filter(f => f.owner !== owner);
  }

  function resetCooldowns(owner) {
    const st = getState(owner);
    if (!st) return;
    st.subCd = 0;
    st.lightningCd = 0;
    st.multicastGlobalCd = 0;
    st.multicastMoveCd.clear();
  }

  function withInternal(fn) {
    internalDepth++;
    try {
      if (G.DamageSplash?.withSecondary) return G.DamageSplash.withSecondary(fn);
      return fn();
    } finally {
      internalDepth--;
    }
  }

  function queryAlive(x, y, r) {
    return [...new Set(G.EnemyMgr.queryCircle(x, y, r))]
      .filter(e => alive(e) && !e.remote && dist(x, y, e.x, e.y) <= r + (e.r || 12));
  }

  function safeTeleportPos(pl) {
    const ox = pl.x, oy = pl.y;
    const nearby = queryAlive(ox, oy, 160);
    let awayAng = (pl.moveAngle ?? pl.aim ?? 0) + Math.PI;
    if (nearby.length) {
      let cx = 0, cy = 0;
      for (const e of nearby) { cx += e.x; cy += e.y; }
      cx /= nearby.length; cy /= nearby.length;
      if (dist(ox, oy, cx, cy) > 2) awayAng = Math.atan2(oy - cy, ox - cx);
    }
    const offsets = [0, 0.5, -0.5, 1.0, -1.0, 1.57, -1.57, 2.35, -2.35, Math.PI];
    const radii = [135, 110, 85, 60];
    let fallback = null;
    for (const r of radii) {
      for (const off of offsets) {
        const a = awayAng + off;
        const tx = ox + Math.cos(a) * r;
        const ty = oy + Math.sin(a) * r;
        if (!G.World.isFree(tx, ty, pl.r, true)) continue;
        if (!fallback) fallback = { x: tx, y: ty };
        if (!G.World.isLiquid?.(tx, ty)) return { x: tx, y: ty };
      }
    }
    return fallback || { x: ox, y: oy };
  }

  function tryDropBonusXp(e) {
    const sec = Math.floor(globalClock);
    if (xpDropBucket.sec !== sec) { xpDropBucket.sec = sec; xpDropBucket.count = 0; }
    if (xpDropBucket.count >= MAX_XP_DROPS_PER_SEC) return;
    xpDropBucket.count++;
    G.Pickups?.drop?.('xp', e.x + G.U.rand(-8, 8), e.y + G.U.rand(-8, 8), Math.max(2, Math.round((e.xp || 4) * 0.35)));
  }

  // ---------------- Register 4 Level-Up Cards ----------------
  G.LevelUp.STATS.push(
    {
      id: 'substitutionJutsu', icon: 'substitution', title: '替身術', max: 4,
      desc: '受擊自動瞬移無敵 1.2 秒，留起爆木樁反炸擊退（CD 24→9 秒）。',
      apply: owner => { owner.substitutionPicks = Math.min(4, (owner.substitutionPicks || 0) + 1); }
    },
    {
      id: 'anbuExecute', icon: 'anbuExecute', title: '暗部斬殺', max: 4,
      desc: '目標血量低於斬殺線直接處決並掉經驗（小怪 14–32%／首領 5–12.5%）。',
      apply: owner => { owner.anbuExecutePicks = Math.min(4, (owner.anbuExecutePicks || 0) + 1); }
    },
    {
      id: 'lightningResonance', icon: 'lightningResonance', title: '雷遁感應', max: 5,
      desc: '命中疊層降下連鎖天雷並麻痺（每 6→3 擊觸發，彈跳 3→7 人）。',
      apply: owner => { owner.lightningResonancePicks = Math.min(5, (owner.lightningResonancePicks || 0) + 1); }
    },
    {
      id: 'shadowMulticast', icon: 'shadowMulticast', title: '影連印', max: 4,
      desc: '技能命中 18–72% 機率喚出殘影追加一道紫金連擊。',
      apply: owner => { owner.shadowMulticastPicks = Math.min(4, (owner.shadowMulticastPicks || 0) + 1); }
    }
  );

  // ---------------- Hook 1: 替身術 on Player.prototype.hurt ----------------
  const origPlayerHurt = G.Player.prototype.hurt;
  G.Player.prototype.hurt = function (...args) {
    const isClone = !!G.SelfClones?.isActor?.(this);
    const picks = Math.min(4, Math.floor(this.substitutionPicks || 0));
    if (isClone || picks <= 0 || this.dead) return origPlayerHurt.apply(this, args);
    const st = getState(this);
    const hpBefore = this.hp;
    const sashBefore = this.sashT;
    const ox = this.x, oy = this.y;
    const res = origPlayerHurt.apply(this, args);
    if ((this.hp < hpBefore || this.dead) && st && st.subCd <= 0) {
      // Cancel damage & death and preserve Focus Sash for a true second life.
      this.hp = Math.max(1, hpBefore);
      this.dead = false;
      this.reviveT = 0;
      this.invuln = Math.max(this.invuln || 0, 1.2);
      this.flash = 0;
      this.sashT = sashBefore;
      this.anim?._start?.('Idle', false);
      st.subCd = SUB_CD[picks - 1];
      const dest = safeTeleportPos(this);
      this.x = dest.x;
      this.y = dest.y;
      G.World?.collide?.(this);
      logs.push({
        owner: this, world: G.World,
        x: ox, y: oy, nx: this.x, ny: this.y,
        age: 0, life: 2.2, detonateAt: 1.15, detonated: false,
        radius: 115 + 15 * (picks - 1),
        dmg: this.atk * (8 + 4 * picks),
      });
      if (logs.length > 16) logs.shift();
      G.FX?.burst?.(ox, oy - 12, '#eef6ff', 14, 110);
      G.FX?.burst?.(this.x, this.y - 12, '#eef6ff', 10, 85);
      G.FX?.dmgText?.(this.x, this.y - this.bodyH - 14, '替身', '#e8dcc4', false);
      G.Audio?.sfx?.('select');
    }
    return res;
  };

  // ---------------- Hook 2: 雷遁感應 / 影連印 / 暗部斬殺 on Enemy.prototype.hurt ----------------
  const origEnemyHurt = G.Enemy.prototype.hurt;
  G.Enemy.prototype.hurt = function (amount, color, dirX, dirY, knock, eff, owner, moveId) {
    const res = origEnemyHurt.apply(this, arguments);
    if (
      internalDepth > 0 ||
      G.DamageSplash?.isSecondary?.() ||
      this.remote ||
      this.friendly ||
      !Number.isFinite(amount) || amount <= 0 ||
      !isOwnedActor(owner)
    ) return res;

    const root = rootOf(owner);
    const st = getState(root);
    if (!st) return res;

    // (a) 雷遁感應 — stacks on every primary hit (including each ninja-tool bounce hit!)
    const lPicks = Math.min(5, Math.floor(root.lightningResonancePicks || 0));
    if (lPicks > 0) {
      st.lightningStacks += (eff === 'crit' ? 2 : 1);
      const req = LIGHTNING_HITS[lPicks - 1];
      if (st.lightningStacks >= req && st.lightningCd <= 0) {
        st.lightningStacks = 0;
        st.lightningCd = 0.18;
        const maxTargets = 2 + lPicks;
        const chain = [];
        const seen = new Set();
        let ox = this.x, oy = this.y;
        if (alive(this) && !this.remote) {
          chain.push(this);
          seen.add(this);
        }
        while (chain.length < maxTargets) {
          const next = queryAlive(ox, oy, LIGHTNING_RADIUS)
            .filter(e => !seen.has(e))
            .sort((a, b) => dist(ox, oy, a.x, a.y) - dist(ox, oy, b.x, b.y))[0];
          if (!next) break;
          chain.push(next);
          seen.add(next);
          ox = next.x; oy = next.y;
        }
        if (chain.length) {
          const pts = [];
          withInternal(() => {
            for (let i = 0; i < chain.length; i++) {
              const tgt = chain[i];
              if (!alive(tgt)) continue;
              const bossMul = isBossLike(tgt) ? 0.75 : 1;
              const dmg = root.atk * (12 + 6 * lPicks) * Math.pow(0.88, i) * bossMul;
              pts.push({ x: tgt.x, y: tgt.y - (tgt.bodyH || 24) * 0.45 });
              origEnemyHurt.call(tgt, dmg, '#4ef2ff', 0, 0, 45, i === 0 ? 'crit' : null, owner, moveId);
              owner.dmgDealt = (owner.dmgDealt || 0) + dmg;
              owner.onDealt?.(dmg);
              if (alive(tgt)) tgt.applySlow?.(0.35, 0.7);
            }
          });
          if (pts.length) {
            if (bolts.length >= 24) bolts.shift();
            bolts.push({ pts, age: 0, life: 0.28, seed: Math.random() * 999, world: G.World });
            G.FX?.ring?.(pts[0].x, chain[0].y, 6, 46, '#4ef2ff', 0.24, 3);
          }
        }
      }
    }

    // (b) 影連印 — double-cast echo volley (deduplicated per skill window)
    const mPicks = Math.min(4, Math.floor(root.shadowMulticastPicks || 0));
    if (mPicks > 0) {
      const mKey = moveId || 'basic';
      const moveReadyAt = st.multicastMoveCd.get(mKey) ?? -1;
      if (st.clock >= moveReadyAt && st.clock >= st.multicastGlobalCd) {
        st.multicastMoveCd.set(mKey, st.clock + MULTICAST_MOVE_DEDUP);
        const roll = forceMulticast != null ? (forceMulticast ? 0 : 1) : Math.random();
        if (roll < mPicks * MULTICAST_CHANCE) {
          st.multicastGlobalCd = st.clock + MULTICAST_GLOBAL_CD;
          const aim = Math.atan2(this.y - owner.y, this.x - owner.x);
          const side = (echoes.length % 2 === 0 ? 1 : -1);
          const ex = owner.x - Math.sin(aim) * 26 * side;
          const ey = owner.y + Math.cos(aim) * 22 * side;
          echoes.push({
            owner, world: G.World,
            x: ex, y: ey, tx: this.x, ty: this.y,
            age: 0, life: 0.48, fired: false,
          });
          if (echoes.length > 18) echoes.shift();
          pendingEchoes.push({
            owner, root, world: G.World,
            moveId,
            ex, ey,
            target: this,
            tx: this.x, ty: this.y,
            baseAmount: amount,
            picks: mPicks,
            delay: MULTICAST_DELAY,
            age: 0,
          });
          if (pendingEchoes.length > 24) pendingEchoes.shift();
        }
      }
    }

    // (c) 暗部斬殺 — checked last so lightning & main damage can bring target into execute range
    const ePicks = Math.min(4, Math.floor(root.anbuExecutePicks || 0));
    if (ePicks > 0 && alive(this) && this.maxHp > 0) {
      const thresh = isBossLike(this) ? config.bossExecuteThreshold(ePicks) : config.mobExecuteThreshold(ePicks);
      if (this.hp / this.maxHp <= thresh) {
        const killDmg = Math.ceil(this.hp + (this.shield || 0) + 1);
        withInternal(() => {
          origEnemyHurt.call(this, killDmg, '#ff3b5c', 0, 0, 0, 'crit', owner, moveId);
          owner.dmgDealt = (owner.dmgDealt || 0) + killDmg;
          owner.onDealt?.(killDmg);
        });
        if (slashes.length >= 28) slashes.shift();
        slashes.push({ x: this.x, y: this.y - (this.bodyH || 24) * 0.5, r: Math.max(24, (this.r || 14) * 1.9), age: 0, life: 0.32, world: G.World });
        G.FX?.ring?.(this.x, this.y, 4, (this.r || 14) * 2.8, '#ff3b5c', 0.25, 3);
        tryDropBonusXp(this);
      }
    }

    return res;
  };

  // ---------------- Update & VFX Hooks ----------------
  function update(dt) {
    if (!(dt > 0)) return;
    globalClock += dt;
    const everyone = G.Game.everyone?.() || [];
    for (const pl of everyone) {
      if (!pl) continue;
      const st = states.get(pl);
      if (!st) continue;
      st.clock += dt;
      if (st.subCd > 0) st.subCd = Math.max(0, st.subCd - dt);
      if (st.lightningCd > 0) st.lightningCd = Math.max(0, st.lightningCd - dt);
    }

    // Logs (替身木樁 detonation)
    for (let i = logs.length - 1; i >= 0; i--) {
      const f = logs[i];
      if (f.world !== G.World) { logs.splice(i, 1); continue; }
      f.age += dt;
      if (!f.detonated && f.age >= f.detonateAt) {
        f.detonated = true;
        const targets = queryAlive(f.x, f.y, f.radius);
        withInternal(() => {
          for (const e of targets) {
            origEnemyHurt.call(e, f.dmg, '#ff9a3d', e.x - f.x, e.y - f.y, 240, 'crit', f.owner, null);
            f.owner.dmgDealt = (f.owner.dmgDealt || 0) + f.dmg;
            f.owner.onDealt?.(f.dmg);
            if (alive(e)) e.applySlow?.(0.35, 1.2);
          }
        });
        G.FX?.ring?.(f.x, f.y, 8, f.radius, '#ff7b3d', 0.36, 5);
        G.FX?.ring?.(f.x, f.y, 4, f.radius * 0.68, '#ffe699', 0.28, 3);
        G.FX?.burst?.(f.x, f.y - 10, '#c68a52', 14, 150);
        G.Audio?.sfx?.('hit');
      }
      if (f.age >= f.life) logs.splice(i, 1);
    }

    // Pending multicast echoes
    for (let i = pendingEchoes.length - 1; i >= 0; i--) {
      const pe = pendingEchoes[i];
      if (pe.world !== G.World || pe.root?.dead) { pendingEchoes.splice(i, 1); continue; }
      pe.age += dt;
      if (pe.age < pe.delay) continue;
      pendingEchoes.splice(i, 1);
      const primary = alive(pe.target) ? pe.target : queryAlive(pe.tx, pe.ty, 140)
        .sort((a, b) => dist(pe.tx, pe.ty, a.x, a.y) - dist(pe.tx, pe.ty, b.x, b.y))[0];
      const cx = primary ? primary.x : pe.tx;
      const cy = primary ? primary.y : pe.ty;
      const splash = queryAlive(cx, cy, MULTICAST_SPLASH_R).slice(0, 3 + pe.picks);
      const targets = primary && !splash.includes(primary) ? [primary, ...splash.slice(0, 2 + pe.picks)] : splash;
      withInternal(() => {
        for (const e of targets) {
          if (!alive(e)) continue;
          const cap = pe.root.atk * (isBossLike(e) ? 32 : 45);
          const dmg = Math.min(cap, Math.max(pe.root.atk * 8, pe.baseAmount * (0.62 + 0.08 * pe.picks)));
          origEnemyHurt.call(e, dmg, '#d8b4fe', e.x - pe.ex, e.y - pe.ey, 40, null, pe.owner, pe.moveId);
          pe.owner.dmgDealt = (pe.owner.dmgDealt || 0) + dmg;
          pe.owner.onDealt?.(dmg);
        }
      });
      echoes.push({
        owner: pe.owner, world: G.World,
        x: pe.ex, y: pe.ey, tx: cx, ty: cy,
        age: 0, life: 0.34, fired: true,
      });
      if (echoes.length > 24) echoes.shift();
      G.FX?.ring?.(cx, cy, 6, 62, '#b975ff', 0.28, 4);
      G.FX?.ring?.(cx, cy, 4, 38, '#ffd24d', 0.22, 2);
    }

    for (let i = bolts.length - 1; i >= 0; i--) {
      bolts[i].age += dt;
      if (bolts[i].age >= bolts[i].life || bolts[i].world !== G.World) bolts.splice(i, 1);
    }
    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].age += dt;
      if (slashes[i].age >= slashes[i].life || slashes[i].world !== G.World) slashes.splice(i, 1);
    }
    for (let i = echoes.length - 1; i >= 0; i--) {
      echoes[i].age += dt;
      if (echoes[i].age >= echoes[i].life || echoes[i].world !== G.World) echoes.splice(i, 1);
    }
  }

  function drawGround(ctx) {
    for (const f of logs) {
      if (f.world !== G.World) continue;
      const a = f.detonated ? Math.max(0, 1 - (f.age - f.detonateAt) / (f.life - f.detonateAt)) : 1;
      ctx.save();
      ctx.globalAlpha = a * 0.55;
      // Dashed escape trail from log to player landing point
      ctx.strokeStyle = '#eef6ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 6);
      ctx.lineTo(f.nx, f.ny - 6);
      ctx.stroke();
      ctx.setLineDash([]);
      // Blast warning ring before detonation
      if (!f.detonated) {
        const u = Math.min(1, f.age / f.detonateAt);
        ctx.globalAlpha = 0.35 + u * 0.45;
        ctx.strokeStyle = u > 0.5 ? '#ff5f3d' : '#ffd24d';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, f.radius * (0.35 + 0.65 * u), f.radius * (0.35 + 0.65 * u) * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawAir(ctx) {
    // 1. 替身木樁（高辨識大號火影木樁＋彈跳落地＋雙片嫩葉＋漫畫白煙雲＋炸後焦木淡出）
    for (const f of logs) {
      if (f.world !== G.World) continue;
      // 炸後焦黑殘木淡出（1.15s - 2.2s）
      if (f.detonated) {
        const afterU = Math.min(1, (f.age - f.detonateAt) / Math.max(0.01, f.life - f.detonateAt));
        const a = Math.max(0, 1 - afterU);
        ctx.save();
        ctx.globalAlpha = a * 0.9;
        ctx.translate(f.x, f.y - 6);
        // 陰影
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath(); ctx.ellipse(0, 7, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
        // 焦黑裂開的兩截殘木
        for (const [ox, rot] of [[-11, -0.22], [11, 0.26]]) {
          ctx.save();
          ctx.translate(ox, 0);
          ctx.rotate(rot);
          ctx.fillStyle = '#1b1210';
          ctx.fillRect(-10, -7, 20, 14);
          ctx.fillStyle = '#4a352a';
          ctx.fillRect(-8, -5, 16, 10);
          ctx.fillStyle = '#8b6a50';
          ctx.beginPath(); ctx.ellipse(ox < 0 ? -7 : 7, 0, 3, 5, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        continue;
      }

      // 兩段拋物線彈跳落地（0 -> 0.34s）
      let bounceY = 0;
      let rot = -0.10;
      if (f.age < 0.22) {
        const u = f.age / 0.22;
        bounceY = 26 * (1 - u) * (1 - u) + Math.sin(u * Math.PI) * 14;
        rot = -0.45 * (1 - u) + 0.14 * Math.sin(u * Math.PI);
      } else if (f.age < 0.34) {
        const u = (f.age - 0.22) / 0.12;
        bounceY = Math.sin(u * Math.PI) * 7;
        rot = 0.08 * Math.sin(u * Math.PI);
      }

      const fuseU = Math.min(1, f.age / f.detonateAt);
      const blinkRate = 10 + fuseU * 26;
      const blink = Math.floor(f.age * blinkRate) % 2 === 0;

      ctx.save();
      ctx.translate(f.x, f.y - 8);
      // 地面橢圓陰影
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      const shScale = Math.max(0.55, 1 - bounceY / 65);
      ctx.beginPath(); ctx.ellipse(0, 8, 22 * shScale, 7 * shScale, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(0, -bounceY);
      ctx.rotate(rot);

      // 大號火影替身木樁主體（約 44x22px，含深黑外框）
      ctx.fillStyle = '#1f130d';
      ctx.beginPath();
      ctx.roundRect(-22, -11, 44, 22, 5);
      ctx.fill();
      // 深棕樹皮底層
      ctx.fillStyle = '#6b3f1f';
      ctx.beginPath();
      ctx.roundRect(-20, -9, 40, 18, 4);
      ctx.fill();
      // 中棕樹皮高光
      ctx.fillStyle = '#a86c3b';
      ctx.fillRect(-14, -8, 32, 11);
      // 樹皮紋理線
      ctx.fillStyle = '#532f16';
      ctx.fillRect(-8, -5, 9, 2);
      ctx.fillRect(6, 2, 11, 2);
      ctx.fillRect(-3, 5, 10, 2);
      // 左側淺黃同心圓年輪切面
      ctx.fillStyle = '#1f130d';
      ctx.beginPath(); ctx.ellipse(-18, 0, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8c48c';
      ctx.beginPath(); ctx.ellipse(-18, 0, 5.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#9c6838'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(-18, 0, 3.2, 5.2, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#7c4c24';
      ctx.beginPath(); ctx.arc(-18, 0, 1.3, 0, Math.PI * 2); ctx.fill();

      // 頂端雙片經典嫩綠樹葉
      ctx.fillStyle = '#1f130d';
      ctx.beginPath(); ctx.ellipse(-4, -14, 6, 3.2, -0.55, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(4, -14, 6, 3.2, 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5ee36b';
      ctx.beginPath(); ctx.ellipse(-4, -14, 4.5, 2.1, -0.55, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(4, -14, 4.5, 2.1, 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#228a38';
      ctx.fillRect(-1, -13, 2, 4);

      // 麻繩綁帶
      ctx.fillStyle = '#d4b483';
      ctx.fillRect(-2, -10, 4, 20);
      ctx.fillStyle = '#8b6a3e';
      ctx.fillRect(-2, -4, 4, 1.5);
      ctx.fillRect(-2, 3, 4, 1.5);

      // 中央紅白起爆符（急促閃爍＋倒數火花）
      ctx.fillStyle = blink ? '#ff3b5c' : '#fff7dc';
      ctx.fillRect(-4, -8, 8, 16);
      ctx.strokeStyle = '#6b1c1c'; ctx.lineWidth = 1.2;
      ctx.strokeRect(-4, -8, 8, 16);
      ctx.fillStyle = blink ? '#fff7dc' : '#d92643';
      ctx.fillRect(-1.5, -5, 3, 10);
      if (fuseU > 0.55) {
        const sparkR = 2 + (fuseU - 0.55) * 6;
        ctx.fillStyle = blink ? '#ffe866' : '#ff7b3d';
        ctx.beginPath(); ctx.arc(0, -10, sparkR * 0.65, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      // 0.00s - 0.38s 漫畫風純白忍術煙雲爆開
      if (f.age < 0.38) {
        const su = f.age / 0.38;
        const smokeAlpha = Math.max(0, 1 - su * su);
        const puffs = [
          [-18, -8, 11], [18, -10, 12], [-8, -22, 13], [10, -20, 11], [0, -12, 14],
        ];
        ctx.save();
        ctx.globalAlpha = smokeAlpha * 0.92;
        for (const [px, py, pr] of puffs) {
          const sx = px * (0.5 + su * 1.15);
          const sy = py * (0.5 + su * 0.95) - su * 14;
          const r = pr * (0.65 + su * 0.65);
          ctx.fillStyle = '#c8d6e5';
          ctx.beginPath(); ctx.arc(sx, sy, r + 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f8fbff';
          ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. 雷遁感應 — vertical thunder pillar + chain lightning
    for (const b of bolts) {
      if (b.world !== G.World || !b.pts.length) continue;
      const alpha = Math.max(0, 1 - b.age / b.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawZig = (ax, ay, bx, by, segs, amp) => {
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          const j = (Math.sin(b.seed + i * 17.3 + b.age * 60) * amp);
          ctx.lineTo(ax + (bx - ax) * t + j, ay + (by - ay) * t + j * 0.35);
        }
        ctx.lineTo(bx, by);
        ctx.stroke();
      };
      // Pillar from sky onto first target
      const p0 = b.pts[0];
      ctx.strokeStyle = '#1d8cff'; ctx.lineWidth = 10 * alpha;
      drawZig(p0.x, p0.y - 180, p0.x, p0.y, 8, 12);
      ctx.strokeStyle = '#4ef2ff'; ctx.lineWidth = 5 * alpha;
      drawZig(p0.x, p0.y - 180, p0.x, p0.y, 8, 9);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2 * alpha;
      drawZig(p0.x, p0.y - 180, p0.x, p0.y, 8, 6);
      // Chain arcs between targets
      for (let i = 1; i < b.pts.length; i++) {
        const a = b.pts[i - 1], c = b.pts[i];
        ctx.strokeStyle = '#4ef2ff'; ctx.lineWidth = 6 * alpha;
        drawZig(a.x, a.y, c.x, c.y, 5, 11);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * alpha;
        drawZig(a.x, a.y, c.x, c.y, 5, 8);
      }
      ctx.restore();
    }

    // 3. 影連印 — twin shadow seal silhouette + slash beam
    for (const ec of echoes) {
      if (ec.world !== G.World) continue;
      const u = Math.min(1, ec.age / ec.life);
      const alpha = 1 - u;
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      // Twin seal ring around echo
      ctx.strokeStyle = ec.fired ? '#ffd24d' : '#b975ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ec.x, ec.y - 18, 14 + u * 12, u * 4, u * 4 + Math.PI * 1.6);
      ctx.stroke();
      ctx.fillStyle = '#6734b8';
      ctx.beginPath();
      ctx.ellipse(ec.x, ec.y - 18, 9, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd24d';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (ec.fired) {
        ctx.strokeStyle = '#b975ff';
        ctx.lineWidth = 6 * alpha;
        ctx.beginPath();
        ctx.moveTo(ec.x, ec.y - 16);
        ctx.lineTo(ec.tx, ec.ty - 14);
        ctx.stroke();
        ctx.strokeStyle = '#fff4d6';
        ctx.lineWidth = 2.2 * alpha;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. 暗部斬殺 — high-contrast crimson/white X cross slash
    for (const sl of slashes) {
      if (sl.world !== G.World) continue;
      const u = Math.min(1, sl.age / sl.life);
      const alpha = 1 - u;
      const r = sl.r * (0.65 + u * 0.75);
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
        ctx.save();
        ctx.rotate(ang);
        ctx.strokeStyle = '#8f142c'; ctx.lineWidth = 9 * alpha;
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
        ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 5 * alpha;
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * alpha;
        ctx.beginPath(); ctx.moveTo(-r * 0.85, 0); ctx.lineTo(r * 0.85, 0); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  if (G.Combat) {
    const oldUpdate = G.Combat.updateFields;
    const oldGround = G.Combat.drawGroundFields;
    const oldAir = G.Combat.drawAirFields;
    const oldClear = G.Combat.clearFields;
    G.Combat.updateFields = function (dt) { const r = oldUpdate.call(this, dt); update(dt); return r; };
    G.Combat.drawGroundFields = function (ctx) { oldGround.call(this, ctx); drawGround(ctx); };
    G.Combat.drawAirFields = function (ctx) { oldAir.call(this, ctx); drawAir(ctx); };
    G.Combat.clearFields = function (owner) { clear(owner); return oldClear.call(this, owner); };
  }

  // ---------------- ?testCards=1 Quick Verification Pack ----------------
  function wantsTestPack() {
    const check = qs => {
      try { return new URLSearchParams(qs).get('testCards') === '1'; } catch { return false; }
    };
    if (check(location.search)) return true;
    try {
      if (window.parent && window.parent !== window && check(window.parent.location.search)) return true;
    } catch {}
    return false;
  }

  function grantTestPack(pl = G.Game.player) {
    if (!pl) return false;
    pl.statsTaken = pl.statsTaken || {};
    const ids = ['substitutionJutsu', 'anbuExecute', 'lightningResonance', 'shadowMulticast'];
    if (G.NinjaToolBounce?.eligible?.(pl)) ids.push('ninjaToolBounce');
    for (const id of ids) {
      const card = G.LevelUp.STATS.find(s => s.id === id);
      if (!card) continue;
      card.apply(pl);
      pl.statsTaken[id] = (pl.statsTaken[id] || 0) + 1;
    }
    return ids;
  }

  if (G.Game?.startRun) {
    const oldStart = G.Game.startRun;
    G.Game.startRun = function (...args) {
      clear();
      const res = oldStart.apply(this, args);
      const after = () => {
        if (wantsTestPack() && G.Game.player) {
          grantTestPack(G.Game.player);
        }
      };
      if (res && typeof res.then === 'function') return res.then(v => { after(); return v; });
      after();
      return res;
    };
  }

  G.TriggerCards = {
    config,
    getState,
    clear,
    debugEffects: () => ({ logs, bolts, slashes, echoes, pendingEchoes }),
    setForceMulticast: v => { forceMulticast = v; },
    resetCooldowns,
    grantTestPack,
  };
})();
