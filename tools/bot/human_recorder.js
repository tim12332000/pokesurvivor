/* ============ human_recorder.js — Real Human Gameplay Telemetry Recorder ============
 * Zero-interference recorder injected only when ?record=1 is present on localhost.
 * Never drives inputs or alters gameplay; passively records keystrokes, steering cadence,
 * spacing to enemies, reaction time to hazards/projectiles, card pick latency & choices,
 * and full combat timeline to POST /api/bot-log (mode: 'human-play', persona: 'real-human').
 */
(() => {
  if (window.PSHumanRec) return;
  const host = (window.location && window.location.hostname || '').toLowerCase();
  const isLocal = !host || host === '127.0.0.1' || host === 'localhost' || host === '[::1]'
    || /^192\.168\./.test(host) || /^10\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (!isLocal) return;

  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  const rec = {
    hooked: false,
    playerRef: null,
    runId: null,
    startedAt: null,
    heroDex: null,
    heroName: '',
    held: new Set(),
    curDirKey: '0,0',
    lastDirSwitchGameT: 0,
    lastDirSwitchRealMs: 0,
    dirHoldDurationsGame: [],
    dirHoldDurationsReal: [],
    dirSwitchCount: 0,
    idleTicks: 0,
    moveTicks: 0,
    enemyDistSamples: [],
    towardNearestSamples: [], // dot(moveDir, dirToNearestEnemy): +1 = approaching, -1 = retreating
    towardXpSamples: [],
    hazardEntries: [],        // { enteredT, reactedT, latency }
    activeHazardEntry: null,
    cardOfferShownAtMs: 0,
    cardThinkTimesMs: [],
    skills: {},
    events: [],
    timeline: [],
    damageTakenTotal: 0,
    damageTakenCount: 0,
    minHpRatio: 1,
    lastSampleT: -99,
    lastSampleDmg: 0,
    lastCheckpointWall: 0,
    finalSent: false,
    deathContext: null,
    badge: null
  };

  function pad2(n) { return String(n).padStart(2, '0'); }
  function makeRunId(dex) {
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
    const slug = dex === 30017 ? 'shikamaru' : `dex${dex || 0}`;
    return `${stamp}_${slug}_HUMAN`;
  }

  function currentAxis() {
    // Prefer G.Input.axis() so both mobile virtual touch joystick AND desktop keyboard work seamlessly
    if (window.G && G.Input && G.Input.axis) {
      const a = G.Input.axis();
      if (a && (Math.abs(a[0]) > 0.08 || Math.abs(a[1]) > 0.08)) {
        // Quantize to 8-sector key so subtle touch micro-jitter doesn't count as a new direction switch
        const sector = Math.round(Math.atan2(a[1], a[0]) / (Math.PI / 4));
        return [a[0], a[1], `s${sector}`];
      }
      return [0, 0, '0,0'];
    }
    let x = 0, y = 0;
    if (rec.held.has('KeyA') || rec.held.has('ArrowLeft')) x -= 1;
    if (rec.held.has('KeyD') || rec.held.has('ArrowRight')) x += 1;
    if (rec.held.has('KeyW') || rec.held.has('ArrowUp')) y -= 1;
    if (rec.held.has('KeyS') || rec.held.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    return len > 0 ? [x / len, y / len, `${x},${y}`] : [0, 0, '0,0'];
  }

  function trackAxisChange(key) {
    if (!window.G || !G.Game || G.Game.state !== 'playing' || !G.Game.player || G.Game.player.dead) return;
    if (key !== rec.curDirKey) {
      const nowGame = G.Game.st ? G.Game.st.time : 0;
      const nowReal = performance.now();
      const dtGame = nowGame - rec.lastDirSwitchGameT;
      const dtReal = nowReal - rec.lastDirSwitchRealMs;
      if (dtReal >= 40 && dtReal < 10000) {
        rec.dirHoldDurationsReal.push(Math.round(dtReal));
        rec.dirHoldDurationsGame.push(+(dtGame).toFixed(3));
      }
      rec.dirSwitchCount++;
      rec.curDirKey = key;
      rec.lastDirSwitchGameT = nowGame;
      rec.lastDirSwitchRealMs = nowReal;

      if (rec.activeHazardEntry && !rec.activeHazardEntry.reacted) {
        rec.activeHazardEntry.reacted = true;
        rec.activeHazardEntry.latencyRealMs = Math.round(nowReal - rec.activeHazardEntry.enteredRealMs);
        rec.activeHazardEntry.latencyGameS = +(nowGame - rec.activeHazardEntry.enteredGameT).toFixed(3);
        rec.hazardEntries.push({ ...rec.activeHazardEntry });
      }
    }
  }

  function ensureSkill(id) {
    const k = id || 'other';
    if (!rec.skills[k]) rec.skills[k] = { casts: 0, hits: 0, damage: 0 };
    return rec.skills[k];
  }

  function resetForPlayer(p) {
    rec.playerRef = p;
    rec.runId = makeRunId(p.dex);
    rec.startedAt = new Date().toISOString();
    rec.heroDex = p.dex;
    rec.heroName = (p.mon && (p.mon.name || p.mon.zhName)) || `dex${p.dex}`;
    rec.dirHoldDurationsGame = [];
    rec.dirHoldDurationsReal = [];
    rec.dirSwitchCount = 0;
    rec.idleTicks = 0;
    rec.moveTicks = 0;
    rec.enemyDistSamples = [];
    rec.towardNearestSamples = [];
    rec.towardXpSamples = [];
    rec.hazardEntries = [];
    rec.activeHazardEntry = null;
    rec.cardThinkTimesMs = [];
    rec.skills = {};
    rec.events = [];
    rec.timeline = [];
    rec.damageTakenTotal = 0;
    rec.damageTakenCount = 0;
    rec.minHpRatio = 1;
    rec.lastSampleT = -99;
    rec.lastSampleDmg = 0;
    rec.lastCheckpointWall = performance.now();
    rec.finalSent = false;
    rec.deathContext = null;
    rec.lastDirSwitchGameT = G.Game.st ? G.Game.st.time : 0;
    rec.lastDirSwitchRealMs = performance.now();
  }

  function quantile(arr, q) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const idx = Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))));
    return +s[idx].toFixed(2);
  }

  function mean(arr) {
    return arr.length ? +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2) : 0;
  }

  function onKeyChange(e, isDown) {
    const code = e.code;
    if (!MOVE_CODES.has(code)) return;
    if (isDown) rec.held.add(code);
    else rec.held.delete(code);

    if (!window.G || !G.Game || G.Game.state !== 'playing' || !G.Game.player || G.Game.player.dead) return;
    const [, , key] = currentAxis();
    if (key !== rec.curDirKey) {
      const nowGame = G.Game.st ? G.Game.st.time : 0;
      const nowReal = performance.now();
      const dtGame = nowGame - rec.lastDirSwitchGameT;
      const dtReal = nowReal - rec.lastDirSwitchRealMs;
      if (dtReal >= 25 && dtReal < 10000) {
        rec.dirHoldDurationsReal.push(Math.round(dtReal));
        rec.dirHoldDurationsGame.push(+(dtGame).toFixed(3));
      }
      rec.dirSwitchCount++;
      rec.curDirKey = key;
      rec.lastDirSwitchGameT = nowGame;
      rec.lastDirSwitchRealMs = nowReal;

      if (rec.activeHazardEntry && !rec.activeHazardEntry.reacted) {
        rec.activeHazardEntry.reacted = true;
        rec.activeHazardEntry.latencyRealMs = Math.round(nowReal - rec.activeHazardEntry.enteredRealMs);
        rec.activeHazardEntry.latencyGameS = +(nowGame - rec.activeHazardEntry.enteredGameT).toFixed(3);
        rec.hazardEntries.push({ ...rec.activeHazardEntry });
      }
    }
  }

  function ensureBadge() {
    if (rec.badge && document.body.contains(rec.badge)) return rec.badge;
    const el = document.createElement('div');
    el.id = 'ps-human-rec-badge';
    Object.assign(el.style, {
      position: 'fixed',
      right: '14px',
      bottom: '14px',
      padding: '6px 11px',
      borderRadius: '99px',
      background: 'rgba(10, 14, 24, 0.84)',
      border: '1px solid rgba(248, 113, 113, 0.75)',
      color: '#fecaca',
      fontFamily: '"Segoe UI", "Microsoft JhengHei", sans-serif',
      fontSize: '12px',
      fontWeight: '600',
      zIndex: '10000',
      pointerEvents: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '6px'
    });
    el.innerHTML = '<span style="width:8px;height:8px;border-radius:50%;background:#ef4444;display:inline-block"></span><span id="ps-rec-txt">真人側錄待命中</span>';
    document.body.appendChild(el);
    rec.badge = el;
    return el;
  }

  function installHooks() {
    if (rec.hooked || !window.G) return;
    rec.hooked = true;

    window.addEventListener('keydown', e => onKeyChange(e, true), true);
    window.addEventListener('keyup', e => onKeyChange(e, false), true);
    window.addEventListener('blur', () => rec.held.clear());

    if (G.Enemy && G.Enemy.prototype && G.Enemy.prototype.hurt) {
      const orig = G.Enemy.prototype.hurt;
      G.Enemy.prototype.hurt = function(...args) {
        const hpBefore = this.hp;
        const res = orig.apply(this, args);
        if (args[6] === G.Game.player) {
          const loss = Math.max(0, hpBefore - this.hp);
          const s = ensureSkill(args[7]);
          s.hits++;
          s.damage += loss;
        }
        return res;
      };
    }

    if (G.Player && G.Player.prototype && G.Player.prototype.cast) {
      const orig = G.Player.prototype.cast;
      G.Player.prototype.cast = function(m, ...args) {
        if (this === G.Game.player && m) ensureSkill(m.id).casts++;
        return orig.call(this, m, ...args);
      };
    }

    if (G.Player && G.Player.prototype && G.Player.prototype.hurt) {
      const orig = G.Player.prototype.hurt;
      G.Player.prototype.hurt = function(...args) {
        const hpBefore = this.hp;
        const res = orig.apply(this, args);
        if (this === G.Game.player) {
          const loss = Math.max(0, hpBefore - this.hp);
          if (loss > 0.01) {
            const t = +(G.Game.st ? G.Game.st.time : 0).toFixed(2);
            const ratio = this.maxHp ? +(this.hp / this.maxHp).toFixed(3) : 0;
            rec.damageTakenTotal += loss;
            rec.damageTakenCount++;
            if (ratio < rec.minHpRatio) rec.minHpRatio = ratio;
            const enemies = G.EnemyMgr ? G.EnemyMgr.queryCircle(this.x, this.y, 400).filter(e => !e.dead) : [];
            rec.events.push({
              type: 'damage_taken',
              t,
              loss: +loss.toFixed(1),
              hpAfter: Math.round(this.hp),
              hpRatio: ratio,
              enemiesNear: enemies.length,
              bossAlive: !!(G.EnemyMgr && G.EnemyMgr.bossAlive && G.EnemyMgr.bossAlive()),
              activeBranch: 'human-control'
            });
          }
        }
        return res;
      };
    }

    if (G.RunUI && G.RunUI.showLevelUp) {
      const origShow = G.RunUI.showLevelUp;
      G.RunUI.showLevelUp = function(level, list, cb, ...args) {
        rec.cardOfferShownAtMs = performance.now();
        const opts = list.map((c, idx) => ({ idx, key: c.key, type: c.type, title: c.title }));
        return origShow.call(this, level, list, card => {
          const thinkMs = Math.round(performance.now() - rec.cardOfferShownAtMs);
          if (thinkMs >= 50 && thinkMs < 120000) rec.cardThinkTimesMs.push(thinkMs);
          rec.events.push({
            type: 'card_pick',
            t: +(G.Game.st ? G.Game.st.time : 0).toFixed(2),
            level,
            thinkMs,
            picked: { key: card.key, title: card.title, type: card.type },
            options: opts
          });
          cb(card);
        }, ...args);
      };
    }

    window.addEventListener('pagehide', () => {
      if (rec.playerRef && !rec.finalSent) sendBeacon(false);
    });
  }

  function sampleBehavior() {
    const p = G.Game.player;
    if (!p) return;
    if (rec.playerRef !== p) resetForPlayer(p);

    const badge = ensureBadge();
    const txt = badge.querySelector('#ps-rec-txt');
    const t = G.Game.st ? G.Game.st.time : 0;

    if (p.dead || G.Game.state === 'over') {
      if (txt) txt.textContent = `真人側錄已存檔 (${t.toFixed(0)}s)`;
      if (!rec.finalSent) {
        rec.deathContext = { t: +t.toFixed(2), level: p.level, kills: p.kills || 0 };
        postLog(true);
      }
      return;
    }

    if (G.Game.state !== 'playing') {
      if (txt) txt.textContent = `真人側錄中 · ${t.toFixed(0)}s (${G.Game.state})`;
      return;
    }

    if (txt) txt.textContent = `真人側錄中 · ${t.toFixed(0)}s · 切換:${rec.dirSwitchCount}`;

    const [ax, ay, dirKey] = currentAxis();
    trackAxisChange(dirKey);
    if (ax === 0 && ay === 0) rec.idleTicks++;
    else rec.moveTicks++;

    const enemies = G.EnemyMgr ? G.EnemyMgr.queryCircle(p.x, p.y, 480).filter(e => !e.dead) : [];
    let nearest = null, nearestD = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < nearestD) { nearestD = d; nearest = e; }
    }
    if (nearest && nearestD < 480) {
      rec.enemyDistSamples.push(Math.round(nearestD));
      if (ax !== 0 || ay !== 0) {
        const dot = (ax * (nearest.x - p.x) + ay * (nearest.y - p.y)) / (nearestD || 1);
        rec.towardNearestSamples.push(+dot.toFixed(2));
      }
    }

    // Check XP attraction behavior
    if ((ax !== 0 || ay !== 0) && G.Pickups) {
      let bestXp = null, bestD = 260;
      for (const pk of G.Pickups.all()) {
        if (pk.kind !== 'xp' && pk.kind !== 'xpBig') continue;
        const d = Math.hypot(pk.x - p.x, pk.y - p.y);
        if (d < bestD && d > 16) { bestD = d; bestXp = pk; }
      }
      if (bestXp) {
        const dotXp = (ax * (bestXp.x - p.x) + ay * (bestXp.y - p.y)) / bestD;
        rec.towardXpSamples.push(+dotXp.toFixed(2));
      }
    }

    // Track hazard entry for reaction latency measurement
    const inHaz = G.Hazards && (G.Hazards.all || []).some(h => !h.hit && G.Hazards.inside(h, p.x, p.y, (p.r || 12) + 10));
    if (inHaz && !rec.activeHazardEntry) {
      rec.activeHazardEntry = { enteredGameT: t, enteredRealMs: performance.now(), reacted: false };
    } else if (!inHaz && rec.activeHazardEntry) {
      rec.activeHazardEntry = null;
    }

    // 2s timeline sampling (same schema as bot logs)
    if (t - rec.lastSampleT >= 2.0) {
      const dt = Math.max(0.1, t - (rec.lastSampleT < 0 ? 0 : rec.lastSampleT));
      const dmgNow = p.dmgDealt || 0;
      const dpsWindow = +((dmgNow - rec.lastSampleDmg) / dt).toFixed(1);
      rec.lastSampleT = t;
      rec.lastSampleDmg = dmgNow;
      const hpRatio = p.maxHp ? +(p.hp / p.maxHp).toFixed(3) : 1;
      if (hpRatio < rec.minHpRatio) rec.minHpRatio = hpRatio;
      const projs = G.Projectiles ? G.Projectiles.all().filter(pr => pr && !pr.friendly && Math.hypot(pr.x - p.x, pr.y - p.y) < 360).length : 0;
      rec.timeline.push({
        t: +t.toFixed(1),
        level: p.level,
        hp: Math.round(p.hp),
        maxHp: Math.round(p.maxHp),
        hpRatio,
        kills: p.kills || 0,
        dmgDealt: Math.round(dmgNow),
        dpsWindow,
        enemiesNear: enemies.length,
        bossAlive: !!(G.EnemyMgr && G.EnemyMgr.bossAlive && G.EnemyMgr.bossAlive()),
        projectilesNear: projs,
        activeBranch: (ax === 0 && ay === 0) ? 'HumanIdle' : 'HumanMove',
        utilityScores: {},
        x: Math.round(p.x),
        y: Math.round(p.y)
      });
    }

    if (performance.now() - rec.lastCheckpointWall >= 8000) {
      postLog(false);
    }
  }

  function exportLog(isFinal = false) {
    const p = G.Game.player || rec.playerRef;
    const t = +(G.Game.st ? G.Game.st.time : 0).toFixed(2);
    const dmgDealt = p ? Math.round(p.dmgDealt || 0) : 0;
    const totalSkillDmg = Object.values(rec.skills).reduce((s, v) => s + v.damage, 0) || 1;
    const rankMap = {};
    if (p && p.moves) for (const m of p.moves) rankMap[m.id] = m.lvl;
    const skills = {};
    for (const [id, v] of Object.entries(rec.skills)) {
      skills[id] = {
        casts: v.casts,
        hits: v.hits,
        damage: Math.round(v.damage),
        damageSharePct: +(v.damage / totalSkillDmg * 100).toFixed(1),
        finalRank: rankMap[id] || 0
      };
    }
    const totalMoveTicks = rec.idleTicks + rec.moveTicks || 1;
    const retreatPct = rec.towardNearestSamples.length
      ? +(rec.towardNearestSamples.filter(d => d < -0.2).length / rec.towardNearestSamples.length * 100).toFixed(1)
      : 0;
    const chaseXpPct = rec.towardXpSamples.length
      ? +(rec.towardXpSamples.filter(d => d > 0.35).length / rec.towardXpSamples.length * 100).toFixed(1)
      : 0;

    return {
      isFinal: !!isFinal,
      meta: {
        runId: rec.runId || makeRunId(p ? p.dex : 0),
        startedAt: rec.startedAt || new Date().toISOString(),
        mode: 'human-play',
        persona: 'real-human',
        reactionMs: Math.round(quantile(rec.dirHoldDurationsReal, 0.5)),
        heroDex: p ? p.dex : rec.heroDex,
        heroName: rec.heroName
      },
      summary: {
        time: t,
        dead: !!(p && p.dead),
        state: G.Game.state,
        playbackSpeed: G.Game.playbackSpeed || 2,
        avgFps: 60,
        level: p ? p.level : 0,
        hp: p ? Math.round(p.hp) : 0,
        maxHp: p ? Math.round(p.maxHp) : 0,
        minHpRatio: +rec.minHpRatio.toFixed(3),
        kills: p ? (p.kills || 0) : 0,
        dmgDealt,
        avgDps: t > 0.5 ? +(dmgDealt / t).toFixed(1) : 0,
        damageTakenTotal: Math.round(rec.damageTakenTotal),
        damageTakenCount: rec.damageTakenCount,
        moves: p && p.moves ? p.moves.map(m => ({ id: m.id, rank: m.lvl, passive: !!m.passive })) : []
      },
      humanBehavior: {
        dirSwitchCount: rec.dirSwitchCount,
        dirSwitchesPerSec: t > 1 ? +(rec.dirSwitchCount / t).toFixed(2) : 0,
        dirHoldRealMs: {
          mean: mean(rec.dirHoldDurationsReal),
          p25: quantile(rec.dirHoldDurationsReal, 0.25),
          median: quantile(rec.dirHoldDurationsReal, 0.5),
          p75: quantile(rec.dirHoldDurationsReal, 0.75)
        },
        dirHoldGameS: {
          mean: mean(rec.dirHoldDurationsGame),
          median: quantile(rec.dirHoldDurationsGame, 0.5)
        },
        idlePct: +(rec.idleTicks / totalMoveTicks * 100).toFixed(1),
        enemySpacingPx: {
          p10: quantile(rec.enemyDistSamples, 0.1),
          p25: quantile(rec.enemyDistSamples, 0.25),
          median: quantile(rec.enemyDistSamples, 0.5),
          p75: quantile(rec.enemyDistSamples, 0.75)
        },
        retreatWhenNearPct: retreatPct,
        chaseXpPct,
        cardThinkMs: {
          mean: mean(rec.cardThinkTimesMs),
          median: quantile(rec.cardThinkTimesMs, 0.5),
          samples: rec.cardThinkTimesMs
        },
        hazardReactions: rec.hazardEntries
      },
      btStats: {
        totalTicks: totalMoveTicks,
        branchSharesPct: {
          HumanMove: +(rec.moveTicks / totalMoveTicks * 100).toFixed(1),
          HumanIdle: +(rec.idleTicks / totalMoveTicks * 100).toFixed(1)
        }
      },
      skills,
      deathContext: rec.deathContext,
      events: rec.events,
      timeline: rec.timeline
    };
  }

  function postLog(isFinal = false) {
    if (!rec.playerRef) return;
    const payload = exportLog(isFinal);
    if (isFinal) rec.finalSent = true;
    rec.lastCheckpointWall = performance.now();
    try {
      fetch('/api/bot-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (_) {}
  }

  function sendBeacon(isFinal = false) {
    if (!rec.playerRef || !navigator.sendBeacon) return;
    try {
      const blob = new Blob([JSON.stringify(exportLog(isFinal))], { type: 'application/json' });
      navigator.sendBeacon('/api/bot-log', blob);
    } catch (_) {}
  }

  function start() {
    installHooks();
    ensureBadge();
    setInterval(sampleBehavior, 60);
  }

  window.PSHumanRec = { start, exportLog, postLog };
})();
