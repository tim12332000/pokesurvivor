"""Generate a self-contained interactive HTML report analyzing the 10-min pacing enemy scaling.

All formulas are taken directly from:
  - js/systems/spawner.js
  - js/data/enemies.js
  - js/systems/rift.js
  - js/systems/judgment.js
  - js/net/coop.js

Output: output/enemy-scaling-report.html
"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'enemy-scaling-report.html'
OUT.parent.mkdir(parents=True, exist_ok=True)

HTML = r'''<!doctype html>
<html lang="zh-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PokéSurvivor / Naruto Survivor — 10 分鐘節奏怪物強度走勢報告</title>
<style>
  :root {
    --bg: #0b1020;
    --card: #121933;
    --card2: #172042;
    --border: #26335f;
    --text: #e8eefc;
    --muted: #93a3c7;
    --accent: #4ef2ff;
    --gold: #ffd24d;
    --red: #ff5c7a;
    --orange: #ff9a3d;
    --purple: #b975ff;
    --green: #5ee39a;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", "Microsoft JhengHei", system-ui, sans-serif;
    background: radial-gradient(circle at top right, #19244a 0%, var(--bg) 55%);
    color: var(--text);
    line-height: 1.5;
  }
  .wrap { max-width: 1320px; margin: 0 auto; padding: 24px 20px 56px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px;
    padding-bottom: 18px; border-bottom: 1px solid var(--border); margin-bottom: 20px;
  }
  h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: 0.4px; }
  .subtitle { color: var(--muted); font-size: 13px; margin: 0; }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  .seg {
    display: inline-flex; background: #0d1428; border: 1px solid var(--border); border-radius: 10px; padding: 3px;
  }
  .seg button {
    border: 0; background: transparent; color: var(--muted); font-size: 13px; font-weight: 600;
    padding: 7px 14px; border-radius: 7px; cursor: pointer; transition: .15s;
  }
  .seg button.on { background: #223569; color: var(--accent); box-shadow: 0 0 0 1px #3a5aa8 inset; }
  .seg button:hover:not(.on) { color: var(--text); }
  .kpis {
    display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 20px;
  }
  .kpi {
    background: linear-gradient(180deg, var(--card2), var(--card));
    border: 1px solid var(--border); border-radius: 14px; padding: 15px 16px;
  }
  .kpi .lbl { font-size: 12px; color: var(--muted); margin-bottom: 6px; }
  .kpi .val { font-size: 22px; font-weight: 700; color: var(--text); letter-spacing: 0.3px; }
  .kpi .sub { font-size: 12px; color: var(--muted); margin-top: 4px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-bottom: 20px; }
  .card {
    background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px 18px;
  }
  .card.full { grid-column: 1 / -1; }
  .card-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
  .card h2 { margin: 0; font-size: 16px; }
  .card .hint { font-size: 12px; color: var(--muted); }
  .legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: var(--muted); margin-bottom: 8px; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .dot { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
  .dot.round { border-radius: 50%; }
  .canvas-box { position: relative; width: 100%; }
  canvas { width: 100%; height: 320px; display: block; border-radius: 8px; background: #0c1226; }
  canvas.tall { height: 360px; }
  #tooltip {
    position: fixed; pointer-events: none; z-index: 50; display: none;
    background: rgba(10, 16, 36, 0.96); border: 1px solid #3c538e; border-radius: 10px;
    padding: 10px 12px; font-size: 12px; color: var(--text); min-width: 210px;
    box-shadow: 0 10px 28px rgba(0,0,0,0.45);
  }
  #tooltip .tt-t { font-weight: 700; color: var(--gold); margin-bottom: 6px; border-bottom: 1px solid #24335e; padding-bottom: 4px; }
  #tooltip .tt-row { display: flex; justify-content: space-between; gap: 14px; margin: 2px 0; }
  .insights {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 20px;
  }
  .ins {
    background: #101831; border: 1px solid var(--border); border-left: 4px solid var(--accent);
    border-radius: 10px; padding: 12px 14px; font-size: 13px;
  }
  .ins.warn { border-left-color: var(--orange); }
  .ins.boss { border-left-color: var(--gold); }
  .ins.end { border-left-color: var(--red); }
  .ins strong { color: #fff; }
  .tbl-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #1e294d; text-align: right; white-space: nowrap; }
  th:first-child, td:first-child, th:nth-child(2), td:nth-child(2) { text-align: left; }
  th { color: var(--muted); font-weight: 600; background: #0f162e; position: sticky; top: 0; }
  tr:hover td { background: rgba(78, 242, 255, 0.05); }
  .tag {
    display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 11px; font-weight: 600;
    background: #1d2a52; color: var(--accent);
  }
  .tag.boss { background: #3b2d12; color: var(--gold); }
  .tag.cap { background: #3a1f2d; color: #ff8aa1; }
  .tag.rift { background: #2c1e4a; color: #d5b2ff; }
  .tag.end { background: #471722; color: #ff6b81; }
  .formulas { font-size: 12px; color: var(--muted); margin-top: 10px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 20px; }
  .formulas code { color: #a7f3ff; background: #0d1428; padding: 1px 5px; border-radius: 4px; }
  @media (max-width: 960px) {
    .kpis, .grid, .insights, .formulas { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>怪物強度走勢與時間關係報告（10 分鐘主線節奏）</h1>
      <p class="subtitle">10 分鐘巡迴 10 大忍界場地＋5 大主線首領（每 2 分鐘 1 王）｜12:00 阿爾宙斯審判收尾｜已修正 T6 權重回落 bug</p>
    </div>
    <div class="controls">
      <div class="seg" id="player-seg" title="切換多人連線倍率">
        <button data-p="1" class="on">單人 1P</button>
        <button data-p="2">2P</button>
        <button data-p="3">3P</button>
        <button data-p="4">4P</button>
      </div>
      <div class="seg" id="scale-seg" title="切換血量 Y 軸尺度">
        <button data-s="log" class="on">對數尺度 (Log)</button>
        <button data-s="lin">線性尺度 (Linear)</button>
      </div>
    </div>
  </header>

  <section class="kpis" id="kpis"></section>

  <section class="grid">
    <div class="card full">
      <div class="card-head">
        <h2>圖表 1：0:00–12:00 怪物血量走勢</h2>
        <span class="hint">移動滑鼠可讀任意秒數精確值｜虛線：T2–T6 階梯解鎖、hpK 封頂、移速封頂與 10:00 末王</span>
      </div>
      <div class="legend">
        <span><i class="dot" style="background:#4ef2ff"></i>普通怪加權均血（T6 永不降權）</span>
        <span><i class="dot" style="background:#5ee39a"></i>當前最高階普通怪實血</span>
        <span><i class="dot" style="background:#ff9a3d"></i>滿場菁英怪均血（≥55 隻觸發 ×1.6）</span>
        <span><i class="dot" style="background:#b975ff"></i>裂隙傳說血量（0:50–10:30）</span>
        <span><i class="dot round" style="background:#ffd24d"></i>5 大主線首領實血（2/4/6/8/10 分鐘）</span>
      </div>
      <div class="canvas-box"><canvas id="c-hp" class="tall"></canvas></div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>圖表 2：攻擊力與移速倍率（0:00–12:00）</h2>
        <span class="hint">左軸：單次傷害｜右軸：移速倍率（5:50 封頂 +35%）</span>
      </div>
      <div class="legend">
        <span><i class="dot" style="background:#ff5c7a"></i>普通均傷（含 DMG_K=2.15）</span>
        <span><i class="dot" style="background:#ff9a3d"></i>菁英傷害（×1.25）</span>
        <span><i class="dot" style="background:#b975ff"></i>裂隙傳說傷害</span>
        <span><i class="dot round" style="background:#ffd24d"></i>主線首領傷害</span>
        <span><i class="dot" style="background:#5ee39a"></i>移速倍率（右軸）</span>
      </div>
      <div class="canvas-box"><canvas id="c-dmg"></canvas></div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>圖表 3：刷怪壓力與理論清場 DPS 門檻</h2>
        <span class="hint">每秒新增總血量 ＝ 維持場上不爆滿（&lt;55 隻）所需的最低有效 DPS</span>
      </div>
      <div class="legend">
        <span><i class="dot" style="background:#4ef2ff"></i>每秒新增怪物總血量（左軸）</span>
        <span><i class="dot" style="background:#ffd24d"></i>刷怪速率 隻/秒（右軸）</span>
        <span><i class="dot" style="background:#b975ff"></i>潮汐單波突襲隻數（右軸參考）</span>
      </div>
      <div class="canvas-box"><canvas id="c-rate"></canvas></div>
    </div>

    <div class="card full">
      <div class="card-head">
        <h2>圖表 4：12:00+ 阿爾宙斯審判指數曲線（12:00 → 13:00）</h2>
        <span class="hint">10:00 擊敗末王後可選擇結算通關，或再戰 2 分鐘進入 12:00 阿爾宙斯審判強制收尾</span>
      </div>
      <div class="legend">
        <span><i class="dot" style="background:#ff5c7a"></i>審判傳說倍率 2ⁿ（Log 左軸：1× → 2,048×）</span>
        <span><i class="dot" style="background:#ffd24d"></i>阿爾宙斯追擊速度倍率（右軸：0.74× → 1.22×）</span>
      </div>
      <div class="canvas-box"><canvas id="c-judge"></canvas></div>
    </div>
  </section>

  <section class="insights" id="insights"></section>

  <section class="card">
    <div class="card-head">
      <h2>完整關鍵時間軸節點表（10 分鐘主線＋12 分鐘審判）</h2>
      <span class="hint">數值會隨上方「人數切換」即時重算</span>
    </div>
    <div class="tbl-wrap">
      <table>
        <thead>
          <tr>
            <th>時間</th>
            <th>關鍵事件 / 階梯</th>
            <th>最高階</th>
            <th>hpK 倍率</th>
            <th>普通均血</th>
            <th>最高階實血</th>
            <th>菁英均血</th>
            <th>普通均傷</th>
            <th>首領 / 傳說血</th>
            <th>移速倍率</th>
            <th>刷怪 (隻/秒)</th>
            <th>清場 DPS 門檻</th>
          </tr>
        </thead>
        <tbody id="tbody"></tbody>
      </table>
    </div>
    <div class="formulas">
      <div>普通怪血量：<code>tier.hp × (1 + t/78) × 1.28^max(0,(t-360)/60) × hpK(t) × scaleHp(n)</code></div>
      <div><code>hpK(t) = 2.8 + min(2.2, t/160)</code>（5:52 達 5.0× 封頂，6:00 起接柔和指數）</div>
      <div>普通怪傷害：<code>tier.dmg × (1 + t/340) × 1.12^max(0,(t-360)/60) × 2.15</code>（菁英 <code>×1.25</code>）</div>
      <div>移速倍率：<code>1 + min(0.35, t/1000)</code>（<strong>5:50</strong> 達 1.35× 封頂）</div>
      <div>刷怪速率：<code>(1.75 + 0.036t + 0.58×(t/60)^1.6) × 0.24 × scaleRate(n)</code></div>
      <div>主線首領：<code>slot.hp × 1.35 × (1 + t/480) × 1.22^lateMin × scaleHp(n) × (n&gt;1 ? 1.4 : 1)</code></div>
      <div>裂隙傳說：<code>(3000 + 11t) × scaleHp(n) × (n&gt;1 ? 1.4 : 1)</code>（0:50–10:30）</div>
      <div>場地／經驗：<code>STAGE_INTERVAL = 60s</code>（10 幕）、<code>XP_K = 5.8</code></div>
    </div>
  </section>
</div>

<div id="tooltip"></div>

<script>
(() => {
  'use strict';

  const TIERS = [
    { name: 'T1', from: 0,   hp: 17,  spd: 56, dmg: 6,   xp: 4 },
    { name: 'T2', from: 50,  hp: 32,  spd: 62, dmg: 8.5, xp: 5 },
    { name: 'T3', from: 110, hp: 52,  spd: 60, dmg: 11,  xp: 6.5 },
    { name: 'T4', from: 180, hp: 88,  spd: 70, dmg: 14,  xp: 8.5 },
    { name: 'T5', from: 270, hp: 150, spd: 66, dmg: 22,  xp: 11 },
    { name: 'T6', from: 360, hp: 250, spd: 72, dmg: 28,  xp: 14 },
  ];
  const BOSS_SLOTS = [
    { at: 120, hp: 680,   dmg: 26, xp: 220,  label: '首領 #1 (2:00)' },
    { at: 240, hp: 1900,  dmg: 34, xp: 420,  label: '首領 #2 (4:00)' },
    { at: 360, hp: 4400,  dmg: 44, xp: 680,  label: '首領 #3 (6:00)' },
    { at: 480, hp: 7800,  dmg: 54, xp: 1000, label: '首領 #4 (8:00)' },
    { at: 600, hp: 14000, dmg: 66, xp: 1800, label: '首領 #5 (10:00)' },
  ];
  const CAP = 64, ELITE_THRESHOLD = Math.ceil(CAP * 0.85);
  const DENSITY = 0.24, DMG_K = 2.15;
  const T_END = 720;

  let players = 1;
  let scaleMode = 'log';

  const scaleHp = n => 1 + 0.3 * Math.max(0, n - 1);
  const scaleRate = n => 1 + 0.75 * Math.max(0, n - 1);
  const hpK = t => 2.8 + Math.min(2.2, t / 160);
  const lateMin = t => Math.max(0, (t - 360) / 60);
  const mobHpScale = (t, n) => (1 + t / 78) * Math.pow(1.28, lateMin(t)) * hpK(t) * scaleHp(n);
  const mobDmgScale = t => (1 + t / 340) * Math.pow(1.12, lateMin(t)) * DMG_K;
  const mobSpdScale = t => 1 + Math.min(0.35, t / 1000);
  const spawnRate = (t, n) => (1.75 + t * 0.036 + Math.pow(t / 60, 1.6) * 0.58) * DENSITY * scaleRate(n);
  const surgeCount = (t, n) => Math.min(CAP, Math.round((14 + Math.floor(t / 16)) * scaleRate(n) * 0.4));
  const bossStats = (slot, n) => ({
    hp: Math.round(slot.hp * 1.35 * (1 + slot.at / 480) * Math.pow(1.22, lateMin(slot.at)) * scaleHp(n) * (n > 1 ? 1.4 : 1)),
    dmg: slot.dmg * 1.2 * (1 + slot.at / 480) * Math.pow(1.10, lateMin(slot.at)),
  });
  const riftStats = (t, n) => ({
    hp: Math.round((3000 + t * 11) * scaleHp(n) * (n > 1 ? 1.4 : 1)),
    dmg: 36 + t / 15,
  });

  function weightedTier(t) {
    let wSum = 0, hpSum = 0, dmgSum = 0, topTier = TIERS[0];
    for (let ti = 0; ti < TIERS.length; ti++) {
      const tr = TIERS[ti];
      if (t < tr.from) continue;
      // Match fixed enemies.js bagAt(t): highest tier (T6) never decays.
      const w = (ti < TIERS.length - 1 && t - tr.from > 180) ? 3 : 10;
      wSum += w; hpSum += tr.hp * w; dmgSum += tr.dmg * w; topTier = tr;
    }
    return { avgBaseHp: hpSum / wSum, avgBaseDmg: dmgSum / wSum, topTier };
  }

  function sampleAt(t, n) {
    const wt = weightedTier(t);
    const hs = mobHpScale(t, n);
    const ds = mobDmgScale(t);
    const avgHp = wt.avgBaseHp * hs;
    const topHp = wt.topTier.hp * hs;
    const eliteHp = avgHp * 1.6;
    const avgDmg = wt.avgBaseDmg * ds;
    const eliteDmg = avgDmg * 1.25;
    const spdMul = mobSpdScale(t);
    const rate = spawnRate(t, n);
    const reqDps = rate * avgHp;
    const rift = (t >= 50 && t <= 630) ? riftStats(t, n) : null;
    const surge = surgeCount(t, n);
    return { t, topName: wt.topTier.name, hpK: hpK(t), avgHp, topHp, eliteHp, avgDmg, eliteDmg, spdMul, rate, reqDps, rift, surge };
  }

  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const fmtNum = v => {
    if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e4) return (v / 1e3).toFixed(1) + 'k';
    if (v >= 100) return Math.round(v).toLocaleString('en-US');
    return v.toFixed(1);
  };

  function buildMarkers() {
    return [
      { t: 50,  label: 'T2', color: '#38bdf8', dy: 0 },
      { t: 110, label: 'T3', color: '#38bdf8', dy: 0 },
      { t: 180, label: 'T4', color: '#38bdf8', dy: 0 },
      { t: 270, label: 'T5', color: '#38bdf8', dy: 0 },
      { t: 350, label: '速封頂', color: '#5ee39a', dy: -11 },
      { t: 352, label: 'hpK 5×', color: '#ff9a3d', dy: -22 },
      { t: 360, label: 'T6', color: '#38bdf8', dy: 0 },
      { t: 600, label: '10:00 末王', color: '#ffd24d', dy: 0 },
    ];
  }

  function setupCanvas(cv) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = cv.getBoundingClientRect();
    cv.width = Math.max(300, Math.round(rect.width * dpr));
    cv.height = Math.max(200, Math.round(rect.height * dpr));
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height };
  }

  function mapY(v, lo, hi, top, bot, logScale) {
    if (logScale) {
      const l0 = Math.log10(Math.max(1, lo)), l1 = Math.log10(Math.max(lo + 1, hi));
      const lv = Math.log10(Math.max(1, v));
      return bot - (lv - l0) / (l1 - l0) * (bot - top);
    }
    return bot - (v - lo) / Math.max(1e-6, hi - lo) * (bot - top);
  }

  function makeTicks(lo, hi, logScale) {
    if (!logScale) {
      const step = (hi - lo) / 5;
      return Array.from({ length: 6 }, (_, i) => lo + step * i);
    }
    const minP = Math.floor(Math.log10(Math.max(1, lo)));
    const maxP = Math.ceil(Math.log10(Math.max(10, hi)));
    const out = [];
    for (let p = minP; p <= maxP; p++) {
      for (const m of [1, 2, 5]) {
        const val = m * Math.pow(10, p);
        if (val >= lo * 0.99 && val <= hi * 1.01) out.push(val);
      }
    }
    return out;
  }

  function drawLineChart(cv, opts) {
    const { ctx, w, h } = setupCanvas(cv);
    const pad = { l: 62, r: opts.rightAxis ? 56 : 22, t: 32, b: 36 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const xOf = t => pad.l + (t - opts.tMin) / (opts.tMax - opts.tMin) * pw;
    const yL = v => mapY(v, opts.yMin, opts.yMax, pad.t, pad.t + ph, opts.log);
    const yR = opts.rightAxis ? v => mapY(v, opts.rMin, opts.rMax, pad.t, pad.t + ph, false) : null;

    ctx.clearRect(0, 0, w, h);

    const ticks = makeTicks(opts.yMin, opts.yMax, opts.log);
    ctx.font = '11px "Segoe UI",system-ui,sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of ticks) {
      const y = yL(v);
      ctx.strokeStyle = 'rgba(147,163,199,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = '#93a3c7';
      ctx.fillText(fmtNum(v), pad.l - 8, y);
    }

    if (opts.rightAxis) {
      ctx.textAlign = 'left';
      for (let i = 0; i <= 4; i++) {
        const v = opts.rMin + (opts.rMax - opts.rMin) * (i / 4);
        const y = yR(v);
        ctx.fillStyle = opts.rightColor || '#5ee39a';
        ctx.fillText(opts.rightFmt ? opts.rightFmt(v) : fmtNum(v), w - pad.r + 8, y);
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xStep = opts.xStep || 120;
    for (let t = opts.tMin; t <= opts.tMax; t += xStep) {
      const x = xOf(t);
      ctx.strokeStyle = 'rgba(147,163,199,0.09)';
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
      ctx.fillStyle = '#93a3c7';
      ctx.fillText(opts.xFmt ? opts.xFmt(t) : fmtTime(t), x, pad.t + ph + 8);
    }

    if (opts.markers) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.font = '10px "Segoe UI",system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const mk of opts.markers) {
        const x = xOf(mk.t);
        ctx.strokeStyle = mk.color + '55';
        ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
        ctx.fillStyle = mk.color;
        ctx.fillText(mk.label, x, pad.t - 4 + (mk.dy || 0));
      }
      ctx.restore();
    }

    for (const s of opts.series) {
      const yf = s.axis === 'r' ? yR : yL;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 2.2;
      if (s.dash) ctx.setLineDash(s.dash);
      ctx.beginPath();
      let started = false;
      for (const pt of s.data) {
        if (pt.y == null || !Number.isFinite(pt.y)) { started = false; continue; }
        const x = xOf(pt.x), y = yf(pt.y);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (opts.points) {
      ctx.font = 'bold 10px "Segoe UI",system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const pt of opts.points) {
        const x = xOf(pt.x), y = yL(pt.y);
        ctx.fillStyle = '#0c1226';
        ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
        if (pt.label) {
          ctx.fillStyle = pt.color;
          ctx.fillText(pt.label, x, y - 9);
        }
      }
    }

    if (opts.hoverT != null) {
      const x = xOf(opts.hoverT);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = '#24335e';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, pw, ph);

    return { pad, pw, ph };
  }

  const tooltip = document.getElementById('tooltip');
  const chartMeta = new Map();

  function bindHover(id, tMin, tMax, renderFn, tipFn) {
    const cv = document.getElementById(id);
    cv.addEventListener('mousemove', ev => {
      const rect = cv.getBoundingClientRect();
      const meta = chartMeta.get(id);
      if (!meta) return;
      const mx = ev.clientX - rect.left;
      const u = (mx - meta.pad.l) / meta.pw;
      if (u < 0 || u > 1) {
        tooltip.style.display = 'none';
        renderFn(null);
        return;
      }
      const t = Math.round(tMin + u * (tMax - tMin));
      renderFn(t);
      tooltip.innerHTML = tipFn(t);
      tooltip.style.display = 'block';
      const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
      let tx = ev.clientX + 16, ty = ev.clientY - 12;
      if (tx + tw > window.innerWidth - 10) tx = ev.clientX - tw - 16;
      if (ty + th > window.innerHeight - 10) ty = window.innerHeight - th - 10;
      tooltip.style.left = tx + 'px';
      tooltip.style.top = ty + 'px';
    });
    cv.addEventListener('mouseleave', () => {
      tooltip.style.display = 'none';
      renderFn(null);
    });
  }

  let seriesCache = [];
  function computeSeries() {
    seriesCache = [];
    for (let t = 0; t <= T_END; t += 5) seriesCache.push(sampleAt(t, players));
  }

  function renderKPIs() {
    const s0 = sampleAt(0, players);
    const s10 = sampleAt(600, players);
    const s12 = sampleAt(720, players);
    const b1 = bossStats(BOSS_SLOTS[0], players);
    const b5 = bossStats(BOSS_SLOTS[4], players);
    document.getElementById('kpis').innerHTML = `
      <div class="kpi">
        <div class="lbl">普通怪均血成長（0:00 → 10:00 → 12:00）</div>
        <div class="val">${fmtNum(s0.avgHp)} → ${fmtNum(s10.avgHp)}</div>
        <div class="sub">10 分鐘 ×${Math.round(s10.avgHp / s0.avgHp)}｜12 分鐘 ${fmtNum(s12.avgHp)}（單調攀升無回落）</div>
      </div>
      <div class="kpi">
        <div class="lbl">5 大主線首領跨度（2:00 → 10:00）</div>
        <div class="val" style="color:var(--gold)">${fmtNum(b1.hp)} → ${fmtNum(b5.hp)}</div>
        <div class="sub">每 2 分鐘一王｜末王是首王的 ${(b5.hp / b1.hp).toFixed(1)}×（${players}P）</div>
      </div>
      <div class="kpi">
        <div class="lbl">理論清場最低 DPS（維持 &lt;${ELITE_THRESHOLD} 隻）</div>
        <div class="val" style="color:var(--accent)">${fmtNum(s0.reqDps)} → ${fmtNum(s10.reqDps)}/s</div>
        <div class="sub">12 分鐘門檻 ${fmtNum(s12.reqDps)}/s｜XP_K 5.8×（抑制後期連跳選卡）</div>
      </div>
      <div class="kpi">
        <div class="lbl">10 大場地巡迴與終局審判</div>
        <div class="val" style="color:var(--green)">60s / 幕</div>
        <div class="sub">10:00 完走全忍界＋末王｜12:00 審判強制終結</div>
      </div>
    `;
  }

  function renderHp(hoverT = null) {
    const isLog = scaleMode === 'log';
    const bPts = BOSS_SLOTS.map((sl, i) => ({
      x: sl.at, y: bossStats(sl, players).hp, color: '#ffd24d', label: `B${i+1}: ${fmtNum(bossStats(sl, players).hp)}`,
    }));
    const yMax = Math.max(
      ...seriesCache.map(s => Math.max(s.topHp, s.eliteHp, s.rift?.hp || 0)),
      ...bPts.map(p => p.y),
    ) * (isLog ? 1.55 : 1.12);
    const meta = drawLineChart(document.getElementById('c-hp'), {
      tMin: 0, tMax: T_END, yMin: isLog ? 40 : 0, yMax, log: isLog, xStep: 120,
      hoverT, markers: buildMarkers(),
      series: [
        { color: '#4ef2ff', width: 2.5, data: seriesCache.map(s => ({ x: s.t, y: s.avgHp })) },
        { color: '#5ee39a', width: 1.8, dash: [6, 3], data: seriesCache.map(s => ({ x: s.t, y: s.topHp })) },
        { color: '#ff9a3d', width: 2.0, data: seriesCache.map(s => ({ x: s.t, y: s.eliteHp })) },
        { color: '#b975ff', width: 2.1, dash: [4, 3], data: seriesCache.map(s => ({ x: s.t, y: s.rift ? s.rift.hp : null })) },
      ],
      points: bPts,
    });
    chartMeta.set('c-hp', meta);
  }

  function renderDmg(hoverT = null) {
    const bPts = BOSS_SLOTS.map((sl, i) => ({
      x: sl.at, y: bossStats(sl, players).dmg, color: '#ffd24d', label: `B${i+1}`,
    }));
    const yMax = Math.max(...seriesCache.map(s => s.eliteDmg), ...bPts.map(p => p.y)) * 1.15;
    const meta = drawLineChart(document.getElementById('c-dmg'), {
      tMin: 0, tMax: T_END, yMin: 0, yMax, log: false, xStep: 120,
      rightAxis: true, rMin: 1.0, rMax: 1.4, rightColor: '#5ee39a', rightFmt: v => v.toFixed(2) + '×',
      hoverT, markers: [{ t: 350, label: '速封頂', color: '#5ee39a' }, { t: 600, label: '末王', color: '#ffd24d' }],
      series: [
        { color: '#ff5c7a', width: 2.4, data: seriesCache.map(s => ({ x: s.t, y: s.avgDmg })) },
        { color: '#ff9a3d', width: 1.8, dash: [5, 3], data: seriesCache.map(s => ({ x: s.t, y: s.eliteDmg })) },
        { color: '#b975ff', width: 2.0, data: seriesCache.map(s => ({ x: s.t, y: s.rift ? s.rift.dmg : null })) },
        { color: '#5ee39a', width: 2.0, axis: 'r', dash: [6, 3], data: seriesCache.map(s => ({ x: s.t, y: s.spdMul })) },
      ],
      points: bPts,
    });
    chartMeta.set('c-dmg', meta);
  }

  function renderRate(hoverT = null) {
    const yMax = Math.max(...seriesCache.map(s => s.reqDps)) * 1.15;
    const rMax = Math.max(...seriesCache.map(s => s.surge)) * 1.18;
    const meta = drawLineChart(document.getElementById('c-rate'), {
      tMin: 0, tMax: T_END, yMin: 0, yMax, log: false, xStep: 120,
      rightAxis: true, rMin: 0, rMax, rightColor: '#ffd24d', rightFmt: v => Math.round(v),
      hoverT, markers: [{ t: 352, label: 'hpK 5×', color: '#ff9a3d' }, { t: 600, label: '末王', color: '#ffd24d' }],
      series: [
        { color: '#4ef2ff', width: 2.5, data: seriesCache.map(s => ({ x: s.t, y: s.reqDps })) },
        { color: '#ffd24d', width: 2.0, axis: 'r', data: seriesCache.map(s => ({ x: s.t, y: s.rate })) },
        { color: '#b975ff', width: 1.8, axis: 'r', dash: [5, 4], data: seriesCache.map(s => ({ x: s.t, y: s.surge })) },
      ],
    });
    chartMeta.set('c-rate', meta);
  }

  function renderJudge(hoverT = null) {
    const pts = [];
    for (let s = 0; s <= 60; s++) {
      pts.push({ s, mult: Math.pow(2, Math.floor(s / 5)), arceusSpd: Math.min(1.22, 0.74 + s * 0.013) });
    }
    const meta = drawLineChart(document.getElementById('c-judge'), {
      tMin: 0, tMax: 60, yMin: 1, yMax: 4500, log: true, xStep: 10,
      xFmt: s => `12:${String(s).padStart(2, '0')}`,
      rightAxis: true, rMin: 0.7, rMax: 1.3, rightColor: '#ffd24d', rightFmt: v => v.toFixed(2) + '×',
      hoverT, markers: [{ t: 20, label: '追平 1.0×', color: '#ffd24d' }, { t: 37, label: '1.22× 封頂', color: '#ff5c7a' }],
      series: [
        { color: '#ff5c7a', width: 2.6, data: pts.map(p => ({ x: p.s, y: p.mult })) },
        { color: '#ffd24d', width: 2.2, axis: 'r', dash: [5, 3], data: pts.map(p => ({ x: p.s, y: p.arceusSpd })) },
      ],
      points: [0, 15, 30, 45, 55].map(s => ({ x: s, y: Math.pow(2, Math.floor(s / 5)), color: '#ff5c7a', label: `×${Math.pow(2, Math.floor(s / 5))}` })),
    });
    chartMeta.set('c-judge', meta);
  }

  function renderInsights() {
    const s2 = sampleAt(120, players);
    const s6 = sampleAt(360, players);
    const s10 = sampleAt(600, players);
    document.getElementById('insights').innerHTML = `
      <div class="ins warn">
        <strong>① 兩段式爬坡（前 6 分跳階＋後段柔和指數）：</strong>
        前 6 分維持原節奏不變；<strong>6:00 起</strong>新增柔和指數乘區（普通怪 HP <code>×1.28^分</code> / 傷 <code>×1.12^分</code>、首領 HP <code>×1.22^分</code> / 傷 <code>×1.10^分</code>），讓 6:00 → 10:00 均血由 ${fmtNum(s6.avgHp)} 爬升至 ${fmtNum(s10.avgHp)}（<strong>${(s10.avgHp / s6.avgHp).toFixed(1)}×</strong>），消除斷崖軟掉感。
      </div>
      <div class="ins boss">
        <strong>② 每 2 分鐘一王，10:00 完整通關：</strong>
        5 大主線首領分布於 <strong>2:00 / 4:00 / 6:00 / 8:00 / 10:00</strong>，血量由 ${fmtNum(bossStats(BOSS_SLOTS[0], players).hp)} 推進至 ${fmtNum(bossStats(BOSS_SLOTS[4], players).hp)}，且 <code>STAGE_INTERVAL = 60s</code> 剛好在 10 分鐘走完 10 大忍界場地。
      </div>
      <div class="ins">
        <strong>③ 已修正 T6 權重回落＋指數接棒：</strong>
        <code>bagAt(t)</code> 永遠保留最高階 T6 為權重 10，搭配 6:00 後柔和指數接棒，6:00 → 12:00 難度曲線完全順暢攀升（10:00 清場門檻 ${fmtNum(s10.reqDps)}/s）。
      </div>
      <div class="ins end">
        <strong>④ 經驗加速與 12:00 審判收尾：</strong>
        配合 10 分鐘節奏，<code>XP_K</code> 調整為 <strong>5.8</strong>、收斂高階怪 XP（T6 38→14）並拉高 Lv11+ 升級需求，避免中後期狂跳選卡；10:00 打完末王可選擇結算或續戰 2 分鐘迎擊 12:00 審判。
      </div>
    `;
  }

  function renderTable() {
    const keyPoints = [
      { t: 0,   tag: '開局 T1 · 第一幕', cls: '' },
      { t: 50,  tag: 'T2 解鎖 / 裂隙開啟', cls: 'rift' },
      { t: 110, tag: 'T3 解鎖', cls: '' },
      { t: 120, tag: '首領 #1', cls: 'boss', boss: 0 },
      { t: 180, tag: 'T4 解鎖', cls: '' },
      { t: 240, tag: '首領 #2', cls: 'boss', boss: 1 },
      { t: 270, tag: 'T5 解鎖', cls: '' },
      { t: 350, tag: '移速 1.35× 封頂', cls: 'cap' },
      { t: 352, tag: 'hpK 5× 封頂', cls: 'cap' },
      { t: 360, tag: 'T6 解鎖 · 首領 #3', cls: 'boss', boss: 2 },
      { t: 480, tag: '首領 #4', cls: 'boss', boss: 3 },
      { t: 600, tag: '首領 #5（10 分通關）', cls: 'boss', boss: 4 },
      { t: 630, tag: '裂隙關閉', cls: 'rift' },
      { t: 720, tag: '阿爾宙斯審判', cls: 'end' },
    ];
    document.getElementById('tbody').innerHTML = keyPoints.map(kp => {
      const s = sampleAt(kp.t, players);
      let bossCell = s.rift ? `傳說 ${fmtNum(s.rift.hp)}` : '—';
      if (kp.boss != null) bossCell = `<strong style="color:var(--gold)">首領 ${fmtNum(bossStats(BOSS_SLOTS[kp.boss], players).hp)}</strong>`;
      return `<tr>
        <td><strong>${fmtTime(kp.t)}</strong></td>
        <td><span class="tag ${kp.cls}">${kp.tag}</span></td>
        <td>${s.topName}</td>
        <td>${s.hpK.toFixed(2)}×</td>
        <td>${fmtNum(s.avgHp)}</td>
        <td>${fmtNum(s.topHp)}</td>
        <td style="color:var(--orange)">${fmtNum(s.eliteHp)}</td>
        <td style="color:var(--red)">${fmtNum(s.avgDmg)}</td>
        <td>${bossCell}</td>
        <td>${s.spdMul.toFixed(2)}×</td>
        <td>${s.rate.toFixed(2)}</td>
        <td style="color:var(--accent)"><strong>${fmtNum(s.reqDps)}/s</strong></td>
      </tr>`;
    }).join('');
  }

  function renderAll() {
    computeSeries();
    renderKPIs();
    renderHp(null);
    renderDmg(null);
    renderRate(null);
    renderJudge(null);
    renderInsights();
    renderTable();
  }

  bindHover('c-hp', 0, T_END, renderHp, t => {
    const s = sampleAt(t, players);
    return `<div class="tt-t">${fmtTime(t)}（${s.topName}｜hpK ${s.hpK.toFixed(2)}×）</div>
      <div class="tt-row"><span style="color:#4ef2ff">普通均血</span><b>${fmtNum(s.avgHp)}</b></div>
      <div class="tt-row"><span style="color:#5ee39a">最高階實血</span><b>${fmtNum(s.topHp)}</b></div>
      <div class="tt-row"><span style="color:#ff9a3d">菁英均血</span><b>${fmtNum(s.eliteHp)}</b></div>
      ${s.rift ? `<div class="tt-row"><span style="color:#b975ff">裂隙傳說血</span><b>${fmtNum(s.rift.hp)}</b></div>` : ''}`;
  });
  bindHover('c-dmg', 0, T_END, renderDmg, t => {
    const s = sampleAt(t, players);
    return `<div class="tt-t">${fmtTime(t)}（${players}P）</div>
      <div class="tt-row"><span style="color:#ff5c7a">普通均傷</span><b>${fmtNum(s.avgDmg)}</b></div>
      <div class="tt-row"><span style="color:#ff9a3d">菁英傷害</span><b>${fmtNum(s.eliteDmg)}</b></div>
      ${s.rift ? `<div class="tt-row"><span style="color:#b975ff">裂隙傳說傷</span><b>${fmtNum(s.rift.dmg)}</b></div>` : ''}
      <div class="tt-row"><span style="color:#5ee39a">移速倍率</span><b>${s.spdMul.toFixed(2)}×</b></div>`;
  });
  bindHover('c-rate', 0, T_END, renderRate, t => {
    const s = sampleAt(t, players);
    return `<div class="tt-t">${fmtTime(t)}（${players}P）</div>
      <div class="tt-row"><span style="color:#4ef2ff">清場 DPS 門檻</span><b>${fmtNum(s.reqDps)}/s</b></div>
      <div class="tt-row"><span style="color:#ffd24d">刷怪速率</span><b>${s.rate.toFixed(2)} 隻/秒</b></div>
      <div class="tt-row"><span style="color:#b975ff">潮汐單波突襲</span><b>${s.surge} 隻</b></div>`;
  });
  bindHover('c-judge', 0, 60, renderJudge, s => {
    const idx = Math.floor(s / 5);
    const mult = Math.pow(2, idx);
    const spd = Math.min(1.22, 0.74 + s * 0.013);
    return `<div class="tt-t">審判 12:${String(s).padStart(2, '0')}（第 ${idx + 1} 隻傳說）</div>
      <div class="tt-row"><span style="color:#ff5c7a">血量／傷害倍率</span><b>×${mult.toLocaleString('en-US')}</b></div>
      <div class="tt-row"><span style="color:#ffd24d">阿爾宙斯移速</span><b>${spd.toFixed(2)}× 玩家</b></div>`;
  });

  document.querySelectorAll('#player-seg button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#player-seg button').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      players = Number(btn.dataset.p);
      renderAll();
    });
  });
  document.querySelectorAll('#scale-seg button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#scale-seg button').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      scaleMode = btn.dataset.s;
      renderHp(null);
    });
  });
  window.addEventListener('resize', renderAll);
  renderAll();
})();
</script>
</body>
</html>
'''


def main() -> None:
    OUT.write_text(HTML, encoding='utf-8')
    print(f'Wrote {OUT} ({OUT.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
