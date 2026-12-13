"""Generate a self-contained interactive HTML balance & difficulty report from output/bot-logs/.

Zero external CDN dependencies. Reads all JSON logs indexed in output/bot-logs/index.jsonl
(defaulting the main view to the latest run per hero, with a toggle to inspect all historical runs),
and writes output/bot-logs/report.html.

Usage:
  python tools/bot/build_html_report.py
"""
from __future__ import annotations

from datetime import datetime
import json
import math
from pathlib import Path
import statistics

ROOT = Path(__file__).resolve().parents[2]
LOG_DIR = ROOT / 'output' / 'bot-logs'
INDEX_PATH = LOG_DIR / 'index.jsonl'
OUT_HTML = LOG_DIR / 'report.html'

HERO_ZH = {
    30001: '漩渦鳴人',
    30002: '宇智波佐助',
    30006: '李洛克 (小李)',
    30007: '我愛羅',
    30009: '天天',
    30010: '沛恩六道',
    30011: '手鞠',
    30012: '君麻呂',
    30013: '乙骨憂太',
    30014: '石流龍',
    30015: '烏鷺亨子',
    30016: '宇智波斑',
    30017: '奈良鹿丸',
    30018: 'Freeze 冰人',
    30019: 'Firzen 冰火人',
    30020: 'Julian 邪鬼',
    30021: 'Firen 火人',
    30022: '迪達拉',
}


def compute_dopamine(tl: list[dict]) -> dict:
    dps_vals = [p.get('dpsWindow', 0) for p in tl if p.get('t', 0) >= 10]
    if len(dps_vals) < 5:
        return {'score': 0.0, 'peakDps': 0, 'peakRatio': 0.0, 'cv': 0.0, 'bursts': 0, 'gapCv': 0.0, 'maxKill2s': 0, 'accel': 1.0}
    mean_dps = statistics.mean(dps_vals)
    std_dps = statistics.stdev(dps_vals)
    peak_dps = max(dps_vals)
    cv = std_dps / mean_dps if mean_dps > 0 else 0.0
    peak_ratio = peak_dps / mean_dps if mean_dps > 0 else 0.0
    thresh = max(450.0, mean_dps * 2.0)
    bursts = []
    last_bt = -99.0
    for p in tl:
        if p.get('dpsWindow', 0) >= thresh and p['t'] - last_bt >= 6.0:
            bursts.append((p['t'], p['dpsWindow']))
            last_bt = p['t']
    gaps = [bursts[i][0] - bursts[i - 1][0] for i in range(1, len(bursts))]
    gap_cv = (statistics.stdev(gaps) / statistics.mean(gaps)) if len(gaps) >= 2 and statistics.mean(gaps) > 0 else 0.0
    kill_deltas = [max(0, tl[i]['kills'] - tl[i - 1]['kills']) for i in range(1, len(tl))]
    max_kill_2s = max(kill_deltas) if kill_deltas else 0
    early = [p['dpsWindow'] for p in tl if 20 <= p['t'] <= 70]
    late = [p['dpsWindow'] for p in tl if 120 <= p['t'] <= 185]
    early_m = statistics.mean(early) if early else 1.0
    late_m = statistics.mean(late) if late else 0.0
    accel = late_m / max(20.0, early_m)
    s_peak = min(28.0, math.log10(max(10.0, peak_dps)) / math.log10(18000.0) * 28.0)
    s_contrast = min(14.0, peak_ratio / 12.0 * 14.0) + min(10.0, cv / 2.6 * 10.0)
    b_cnt = len(bursts)
    b_fit = 1.0 if 3 <= b_cnt <= 9 else (b_cnt / 3.0 if b_cnt < 3 else max(0.4, 1.0 - (b_cnt - 9) * 0.08))
    s_cadence = b_fit * 14.0 + min(6.0, gap_cv * 8.0)
    s_clear = min(16.0, max_kill_2s / 24.0 * 16.0)
    s_accel = min(12.0, math.log2(max(1.0, accel)) / math.log2(25.0) * 12.0)
    return {
        'score': round(s_peak + s_contrast + s_cadence + s_clear + s_accel, 1),
        'peakDps': round(peak_dps),
        'peakRatio': round(peak_ratio, 1),
        'cv': round(cv, 2),
        'bursts': b_cnt,
        'gapCv': round(gap_cv, 2),
        'maxKill2s': max_kill_2s,
        'accel': round(accel, 1),
    }


def load_runs() -> list[dict]:
    if not INDEX_PATH.exists():
        return []
    runs: list[dict] = []
    for raw in INDEX_PATH.read_text(encoding='utf8').splitlines():
        if not raw.strip():
            continue
        try:
            idx = json.loads(raw)
        except Exception:
            continue
        rel = idx.get('file')
        fpath = (ROOT / rel) if rel else None
        if not fpath or not fpath.is_file():
            continue
        try:
            full = json.loads(fpath.read_text(encoding='utf8'))
        except Exception:
            continue
        meta = full.get('meta') or {}
        s = full.get('summary') or {}
        dex = meta.get('heroDex')
        zh = HERO_ZH.get(dex) or meta.get('heroLabel') or meta.get('heroName') or str(dex)
        runs.append({
            'runId': meta.get('runId') or idx.get('runId'),
            'savedAt': full.get('savedAt') or idx.get('savedAt') or '',
            'mode': meta.get('mode', ''),
            'persona': meta.get('persona') or idx.get('persona') or 'pro',
            'reactionMs': meta.get('reactionMs') or (50 if (meta.get('persona') or 'pro') == 'pro' else 240),
            'dex': dex,
            'name': zh,
            'engName': meta.get('heroName') or '',
            'time': s.get('time', 0),
            'dead': bool(s.get('dead', False)),
            'level': s.get('level', 0),
            'hp': s.get('hp', 0),
            'maxHp': s.get('maxHp', 0),
            'minHpRatio': s.get('minHpRatio', 1),
            'kills': s.get('kills', 0),
            'dmgDealt': s.get('dmgDealt', 0),
            'avgDps': s.get('avgDps', 0),
            'damageTakenTotal': s.get('damageTakenTotal', 0),
            'damageTakenCount': s.get('damageTakenCount', 0),
            'playbackSpeed': s.get('playbackSpeed', 2),
            'avgFps': s.get('avgFps', 0),
            'moves': s.get('moves') or [],
            'btStats': full.get('btStats') or {'branchSharesPct': {}},
            'skills': full.get('skills') or {},
            'deathContext': full.get('deathContext'),
            'events': full.get('events') or [],
            'timeline': full.get('timeline') or [],
            'dopamine': compute_dopamine(full.get('timeline') or []),
            'file': rel,
        })
    return runs


HTML_TEMPLATE = r"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>PokéSurvivor 角色平衡與難度復盤報告</title>
<style>
  :root {
    --bg: #0b101d;
    --panel: #131b2e;
    --panel2: #18233c;
    --border: #253454;
    --text: #e6edf7;
    --muted: #8fa3c4;
    --accent: #5ef2a6;
    --blue: #60a5fa;
    --gold: #fbbf24;
    --red: #f87171;
    --purple: #c084fc;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: "Segoe UI", "Microsoft JhengHei", system-ui, sans-serif;
    line-height: 1.45;
  }
  .wrap { max-width: 1440px; margin: 0 auto; padding: 20px 22px 48px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end;
    gap: 12px; margin-bottom: 18px; border-bottom: 1px solid var(--border); padding-bottom: 14px;
  }
  h1 { margin: 0; font-size: 22px; letter-spacing: .3px; }
  .sub { color: var(--muted); font-size: 13px; margin-top: 4px; }
  .controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .btn {
    background: var(--panel2); color: var(--text); border: 1px solid var(--border);
    padding: 6px 12px; border-radius: 8px; cursor: pointer; font-size: 12px;
  }
  .btn.active { background: var(--accent); color: #09121e; border-color: var(--accent); font-weight: 700; }
  input.search {
    background: var(--panel); color: var(--text); border: 1px solid var(--border);
    padding: 6px 10px; border-radius: 8px; font-size: 12px; width: 180px;
  }
  .kpis {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 12px; margin-bottom: 18px;
  }
  .kpi {
    background: var(--panel); border: 1px solid var(--border); border-radius: 12px;
    padding: 12px 14px;
  }
  .kpi .k { font-size: 11px; color: var(--muted); text-transform: uppercase; }
  .kpi .v { font-size: 22px; font-weight: 700; margin-top: 4px; }
  .kpi .d { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .card {
    background: var(--panel); border: 1px solid var(--border); border-radius: 12px;
    padding: 14px 16px; margin-bottom: 18px;
  }
  .card h2 { margin: 0 0 12px; font-size: 15px; display: flex; justify-content: space-between; align-items: center; }
  .dps-bars { display: grid; gap: 7px; }
  .bar-row {
    display: grid; grid-template-columns: 145px 1fr 78px 66px; align-items: center; gap: 10px;
    font-size: 12px; cursor: pointer; padding: 3px 6px; border-radius: 6px;
  }
  .bar-row:hover, .bar-row.selected { background: rgba(94, 242, 166, 0.10); }
  .bar-track { height: 14px; background: rgba(255,255,255,0.06); border-radius: 99px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 99px; transition: width .25s; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { padding: 9px 8px; text-align: left; border-bottom: 1px solid rgba(255,255,255,0.06); }
  th {
    color: var(--muted); font-weight: 600; cursor: pointer; user-select: none; white-space: nowrap;
  }
  th:hover { color: var(--text); }
  tbody tr { cursor: pointer; }
  tbody tr:hover { background: rgba(96, 165, 250, 0.08); }
  tbody tr.selected { background: rgba(94, 242, 166, 0.12); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .pill {
    display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 11px; font-weight: 600;
  }
  .pill.ok { background: rgba(94,242,166,.16); color: var(--accent); }
  .pill.dead { background: rgba(248,113,113,.2); color: var(--red); }
  .pill.warn { background: rgba(251,191,36,.18); color: var(--gold); }
  .detail-grid {
    display: grid; grid-template-columns: 1.55fr 1fr; gap: 16px;
  }
  @media (max-width: 980px) { .detail-grid { grid-template-columns: 1fr; } }
  .chart-box { width: 100%; overflow-x: auto; }
  .skill-row {
    display: grid; grid-template-columns: 170px 1fr 90px; gap: 8px; align-items: center;
    font-size: 12px; margin-bottom: 7px;
  }
  .bt-bar {
    display: flex; height: 18px; border-radius: 8px; overflow: hidden; margin: 8px 0 6px;
    background: rgba(255,255,255,0.06);
  }
  .legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 11.5px; color: var(--muted); }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 4px; }
  .events-list {
    max-height: 230px; overflow-y: auto; font-size: 12px;
    border-top: 1px solid var(--border); margin-top: 8px; padding-top: 6px;
  }
  .ev { padding: 4px 0; border-bottom: 1px dashed rgba(255,255,255,0.06); display: flex; gap: 8px; }
  .ev .t { color: var(--muted); min-width: 46px; font-variant-numeric: tabular-nums; }
  .ev.dmg { color: var(--red); }
  .ev.pick { color: #cbd5e1; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>PokéSurvivor 角色平衡與難度復盤儀表板</h1>
      <div class="sub">產生時間：__GENERATED_AT__ · 資料來源：<code>output/bot-logs/index.jsonl</code>（點擊任一角色查看完整時序曲線、技能佔比與選卡歷程）</div>
    </div>
    <div class="controls">
      <button class="btn active" id="btn-latest">每角色最新一局</button>
      <button class="btn" id="btn-batch">僅 batch-eval 批次</button>
      <button class="btn" id="btn-all">全部歷史紀錄</button>
      <input class="search" id="search" placeholder="搜尋角色或 Dex..." />
    </div>
  </header>

  <section class="kpis" id="kpis"></section>

  <section class="card">
    <h2>
      <span id="bar-title">多巴胺 × 間歇性獎勵指數排行（點擊長條檢視詳情）</span>
      <span style="display:flex;gap:6px;align-items:center">
        <button class="btn active" id="mode-dopa">多巴胺指數</button>
        <button class="btn" id="mode-dps">平均 DPS</button>
        <span style="font-size:12px;color:var(--muted);margin-left:6px" id="count-label"></span>
      </span>
    </h2>
    <div class="dps-bars" id="dps-bars"></div>
  </section>

  <section class="card">
    <h2><span>全角色數據對照表（平衡 × 多巴胺 × 間歇性獎勵，點擊欄位標題排序）</span></h2>
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th data-sort="name">角色</th>
            <th data-sort="dex" class="num">Dex</th>
            <th data-sort="dopaScore" class="num">多巴胺分</th>
            <th data-sort="peakDps" class="num">峰值DPS(倍數)</th>
            <th data-sort="cv" class="num">波動CV</th>
            <th data-sort="maxKill2s" class="num">2s清怪</th>
            <th data-sort="accel" class="num">成長膨脹</th>
            <th data-sort="avgDps" class="num">平均DPS</th>
            <th data-sort="kills" class="num">總擊殺</th>
            <th data-sort="minHpRatio" class="num">最低血量</th>
            <th data-sort="evadePct" class="num">緊急閃避%</th>
            <th data-sort="avgFps" class="num">FPS</th>
            <th>主要輸出技能</th>
          </tr>
        </thead>
        <tbody id="tbody"></tbody>
      </table>
    </div>
  </section>

  <section class="card" id="detail-panel">
    <h2 id="detail-title">選擇上方任一角色以查看復盤詳情</h2>
    <div class="detail-grid" id="detail-body"></div>
  </section>
</div>

<script>
const ALL_RUNS = __RUNS_JSON__;

let filterMode = 'latest';
let barMode = 'dopa';
let sortKey = 'dopaScore';
let sortDir = -1;
let searchText = '';
let selectedRunId = null;

function evadeOf(r) {
  return (r.btStats && r.btStats.branchSharesPct && r.btStats.branchSharesPct.EmergencyEvade) || 0;
}

function metricOf(r, k) {
  const d = r.dopamine || {};
  if (k === 'evadePct') return evadeOf(r);
  if (k === 'dopaScore') return d.score || 0;
  if (k === 'peakDps') return d.peakDps || 0;
  if (k === 'cv') return d.cv || 0;
  if (k === 'maxKill2s') return d.maxKill2s || 0;
  if (k === 'accel') return d.accel || 0;
  return r[k];
}

function topSkillsText(r) {
  const entries = Object.entries(r.skills || {}).sort((a, b) => (b[1].damage || 0) - (a[1].damage || 0));
  if (!entries.length) return '-';
  return entries.slice(0, 2).map(([id, v]) => `${id.replace(/^(naruto|jjk|lf2)-/, '')} ${v.damageSharePct}%`).join(' · ');
}

function getFilteredRuns() {
  let list = ALL_RUNS.slice();
  if (filterMode === 'batch') {
    const batchOnly = list.filter(r => r.mode === 'batch-eval');
    const byDex = new Map();
    for (const r of batchOnly) byDex.set(r.dex, r);
    list = [...byDex.values()];
  } else if (filterMode === 'latest') {
    const byDex = new Map();
    for (const r of list) byDex.set(r.dex, r);
    list = [...byDex.values()];
  }
  if (searchText) {
    const q = searchText.toLowerCase();
    list = list.filter(r =>
      String(r.dex).includes(q) ||
      (r.name || '').toLowerCase().includes(q) ||
      (r.engName || '').toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => {
    const va = metricOf(a, sortKey);
    const vb = metricOf(b, sortKey);
    if (typeof va === 'string') return va.localeCompare(vb) * sortDir;
    return ((va || 0) - (vb || 0)) * sortDir;
  });
  return list;
}

function dpsColor(dps, maxDps) {
  const ratio = maxDps ? dps / maxDps : 0;
  if (ratio >= 0.62) return 'linear-gradient(90deg,#f59e0b,#ef4444)';
  if (ratio >= 0.34) return 'linear-gradient(90deg,#34d399,#60a5fa)';
  return 'linear-gradient(90deg,#94a3b8,#64748b)';
}

function renderKPIs(runs) {
  const box = document.getElementById('kpis');
  if (!runs.length) { box.innerHTML = ''; return; }
  const survived = runs.filter(r => !r.dead).length;
  const topDps = [...runs].sort((a, b) => b.avgDps - a.avgDps)[0];
  const lowDps = [...runs].sort((a, b) => a.avgDps - b.avgDps)[0];
  const topKills = [...runs].sort((a, b) => b.kills - a.kills)[0];
  const avgFps = runs.reduce((s, r) => s + (r.avgFps || 0), 0) / runs.length;
  const avgDpsAll = runs.reduce((s, r) => s + (r.avgDps || 0), 0) / runs.length;
  box.innerHTML = `
    <div class="kpi"><div class="k">樣本數 / 存活率</div><div class="v" style="color:var(--accent)">${runs.length} 局 · ${(survived / runs.length * 100).toFixed(0)}%</div><div class="d">整體平均 DPS：${avgDpsAll.toFixed(1)}</div></div>
    <div class="kpi"><div class="k">最高輸出角色</div><div class="v" style="color:var(--gold)">${topDps.name}</div><div class="d">DPS ${topDps.avgDps} · 擊殺 ${topDps.kills}</div></div>
    <div class="kpi"><div class="k">最低輸出警示</div><div class="v" style="color:var(--red)">${lowDps.name}</div><div class="d">DPS ${lowDps.avgDps} · 最低血量 ${(lowDps.minHpRatio * 100).toFixed(0)}%</div></div>
    <div class="kpi"><div class="k">最高清怪數</div><div class="v" style="color:var(--blue)">${topKills.name}</div><div class="d">${topKills.kills} 擊殺 (${topKills.time}s)</div></div>
    <div class="kpi"><div class="k">平均渲染效能</div><div class="v">${avgFps.toFixed(0)} FPS</div><div class="d">高倍速模擬無掉幀門檻 (&gt;30 FPS)</div></div>
  `;
}

function renderBars(runs) {
  const box = document.getElementById('dps-bars');
  const titleEl = document.getElementById('bar-title');
  const isDopa = barMode === 'dopa';
  titleEl.textContent = isDopa
    ? '多巴胺 × 間歇性獎勵指數排行（峰值反差 · 波動 CV · 2s 清怪 · 成長膨脹）'
    : '平均 DPS 排行（點擊長條檢視詳情）';
  const sorted = [...runs].sort((a, b) => isDopa
    ? (metricOf(b, 'dopaScore') - metricOf(a, 'dopaScore'))
    : (b.avgDps - a.avgDps));
  const maxVal = isDopa ? 100 : (sorted.length ? Math.max(...sorted.map(r => r.avgDps), 1) : 1);
  document.getElementById('count-label').textContent = `顯示 ${runs.length} 筆對局`;
  box.innerHTML = sorted.map(r => {
    const d = r.dopamine || {};
    const val = isDopa ? (d.score || 0) : r.avgDps;
    const right1 = isDopa ? `${val.toFixed(1)} 分` : `${val.toFixed(1)}`;
    const right2 = isDopa ? `${d.peakRatio || 0}x` : `${r.kills}殺`;
    return `
      <div class="bar-row ${r.runId === selectedRunId ? 'selected' : ''}" data-run="${r.runId}">
        <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r.name}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${(val / maxVal * 100).toFixed(1)}%;background:${dpsColor(val, maxVal)}"></div></div>
        <div class="num" style="font-weight:700">${right1}</div>
        <div class="num" style="color:var(--muted)">${right2}</div>
      </div>
    `;
  }).join('');
  for (const el of box.querySelectorAll('.bar-row')) {
    el.onclick = () => { selectedRunId = el.dataset.run; renderAll(); };
  }
}

function renderTable(runs) {
  const tbody = document.getElementById('tbody');
  tbody.innerHTML = runs.map(r => {
    const ev = evadeOf(r);
    const d = r.dopamine || {};
    const minHp = Math.round((r.minHpRatio || 0) * 100);
    const hpClass = minHp <= 55 ? 'dead' : minHp <= 75 ? 'warn' : 'ok';
    const dClass = (d.score || 0) >= 82 ? 'ok' : (d.score || 0) < 60 ? 'dead' : 'warn';
    return `
      <tr class="${r.runId === selectedRunId ? 'selected' : ''}" data-run="${r.runId}">
        <td><strong>${r.name}</strong><div style="font-size:11px;color:var(--muted)">${r.persona || 'pro'} (${r.reactionMs || 50}ms) · ${r.dead ? '陣亡' : '存活'} ${r.time.toFixed(0)}s · Lv.${r.level}</div></td>
        <td class="num"><code>${r.dex}</code></td>
        <td class="num"><span class="pill ${dClass}">${(d.score || 0).toFixed(1)}</span></td>
        <td class="num"><strong>${d.peakDps || 0}</strong> <span style="color:var(--muted);font-size:11px">(${d.peakRatio || 0}x)</span></td>
        <td class="num">${(d.cv || 0).toFixed(2)}</td>
        <td class="num">${d.maxKill2s || 0}</td>
        <td class="num">${(d.accel || 1).toFixed(1)}x</td>
        <td class="num">${r.avgDps.toFixed(1)}</td>
        <td class="num">${r.kills}</td>
        <td class="num"><span class="pill ${hpClass}">${minHp}%</span></td>
        <td class="num" style="color:${ev >= 25 ? 'var(--gold)' : 'inherit'}">${ev.toFixed(1)}%</td>
        <td class="num">${Math.round(r.avgFps || 0)}</td>
        <td style="font-size:11.5px;color:#cbd5e1">${topSkillsText(r)}</td>
      </tr>
    `;
  }).join('');
  for (const tr of tbody.querySelectorAll('tr')) {
    tr.onclick = () => { selectedRunId = tr.dataset.run; renderAll(); };
  }
}

function buildTimelineSVG(r) {
  const tl = r.timeline || [];
  if (tl.length < 2) return '<div style="color:var(--muted);font-size:12px">無時序資料</div>';
  const W = 720, H = 220, padL = 44, padR = 40, padT = 18, padB = 28;
  const maxT = Math.max(...tl.map(p => p.t), 1);
  const maxDps = Math.max(...tl.map(p => p.dpsWindow || 0), 10);
  const maxEn = Math.max(...tl.map(p => p.enemiesNear || 0), 10);
  const xOf = t => padL + (t / maxT) * (W - padL - padR);
  const yDps = v => H - padB - (v / maxDps) * (H - padT - padB);
  const yHp = ratio => H - padB - Math.max(0, Math.min(1, ratio)) * (H - padT - padB);
  const yEn = v => H - padB - (v / maxEn) * (H - padT - padB) * 0.6;

  const dpsPts = tl.map(p => `${xOf(p.t).toFixed(1)},${yDps(p.dpsWindow || 0).toFixed(1)}`).join(' ');
  const hpPts = tl.map(p => `${xOf(p.t).toFixed(1)},${yHp(p.hpRatio ?? 1).toFixed(1)}`).join(' ');
  const enPts = tl.map(p => `${xOf(p.t).toFixed(1)},${yEn(p.enemiesNear || 0).toFixed(1)}`).join(' ');

  const dmgDots = (r.events || []).filter(e => e.type === 'damage_taken').map(e =>
    `<circle cx="${xOf(e.t).toFixed(1)}" cy="${yHp(e.hpRatio ?? 0.5).toFixed(1)}" r="3.5" fill="#f87171"><title>t=${e.t}s 扣血 -${e.loss}</title></circle>`
  ).join('');

  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => {
    const t = Math.round(maxT * f);
    const x = xOf(t);
    return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="rgba(255,255,255,0.06)" />
            <text x="${x}" y="${H - 8}" fill="#8fa3c4" font-size="10" text-anchor="middle">${t}s</text>`;
  }).join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;height:auto;display:block">
      ${ticks}
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="rgba(255,255,255,0.06)" />
      <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="rgba(255,255,255,0.16)" />
      <polyline fill="none" stroke="rgba(192,132,252,0.45)" stroke-width="1.5" points="${enPts}" />
      <polyline fill="none" stroke="#60a5fa" stroke-width="2" points="${dpsPts}" />
      <polyline fill="none" stroke="#5ef2a6" stroke-width="2" points="${hpPts}" />
      ${dmgDots}
      <text x="${padL - 6}" y="${padT + 8}" fill="#60a5fa" font-size="10" text-anchor="end">${Math.round(maxDps)}</text>
      <text x="${padL - 6}" y="${H - padB}" fill="#8fa3c4" font-size="10" text-anchor="end">0</text>
      <text x="${W - padR + 6}" y="${padT + 8}" fill="#5ef2a6" font-size="10">100%</text>
      <text x="${W - padR + 6}" y="${H - padB}" fill="#5ef2a6" font-size="10">0%</text>
    </svg>
    <div class="legend">
      <span><i class="dot" style="background:#60a5fa"></i>區間 DPS（左軸，最高 ${Math.round(maxDps)}）</span>
      <span><i class="dot" style="background:#5ef2a6"></i>血量比例（右軸）</span>
      <span><i class="dot" style="background:#c084fc"></i>周圍怪數（最高 ${maxEn}）</span>
      <span><i class="dot" style="background:#f87171"></i>受傷事件</span>
    </div>
  `;
}

function renderDetail(r) {
  const title = document.getElementById('detail-title');
  const body = document.getElementById('detail-body');
  if (!r) {
    title.textContent = '選擇上方任一角色以查看復盤詳情';
    body.innerHTML = '';
    return;
  }
  title.innerHTML = `<span>${r.name}（<code>${r.dex}</code>）復盤詳情</span><span style="font-size:12px;color:var(--muted)">${r.runId} · 檔案：${r.file}</span>`;

  const skills = Object.entries(r.skills || {}).sort((a, b) => (b[1].damage || 0) - (a[1].damage || 0));
  const skillHtml = skills.length ? skills.map(([id, v]) => `
    <div class="skill-row">
      <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${id}">${id.replace(/^(naruto|jjk|lf2)-/, '')} <span style="color:var(--muted)">Lv.${v.finalRank || '-'}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, v.damageSharePct)}%;background:linear-gradient(90deg,#60a5fa,#c084fc)"></div></div>
      <div class="num">${v.damageSharePct}% (${v.damage})</div>
    </div>
  `).join('') : '<div style="color:var(--muted);font-size:12px">無技能傷害紀錄</div>';

  const shares = (r.btStats && r.btStats.branchSharesPct) || {};
  const btColors = { KiteAndFarm: '#60a5fa', HerdAndKite: '#60a5fa', CollectXP: '#5ef2a6', SeekSpecial: '#fbbf24', EmergencyEvade: '#f87171', SeekHeal: '#c084fc', CausalIdle: '#94a3b8', HoldForBurst: '#a78bfa' };
  const btSegs = Object.entries(shares).map(([k, pct]) =>
    `<div style="width:${pct}%;background:${btColors[k] || '#94a3b8'}" title="${k}: ${pct}%"></div>`
  ).join('');
  const btLegend = Object.entries(shares).map(([k, pct]) =>
    `<span><i class="dot" style="background:${btColors[k] || '#94a3b8'}"></i>${k} ${pct}%</span>`
  ).join('');

  const rp = (r.btStats && r.btStats.rewardProcess) || null;
  let rpHtml = '';
  if (rp) {
    const totDec = (rp.optimalBranchPicks || 0) + (rp.suboptimalBranchPicks || 0) || 1;
    const subPct = ((rp.suboptimalBranchPicks || 0) / totDec * 100).toFixed(1);
    const totCard = (rp.cardTopPicks || 0) + (rp.cardSuboptimalPicks || 0) || 1;
    const cardSubPct = ((rp.cardSuboptimalPicks || 0) / totCard * 100).toFixed(1);
    rpHtml = `
      <div style="font-size:13px;font-weight:600;margin:16px 0 6px">BOT 意圖與多巴胺決策過程（rewardProcess${rp.buildPlan ? ' · 藍圖: ' + rp.buildPlan : ''}）</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px">
        <div style="background:var(--panel2);padding:8px 10px;border-radius:8px;border:1px solid var(--border)">非最優衝動分支<br><strong style="color:var(--gold);font-size:15px">${subPct}%</strong> (${rp.suboptimalBranchPicks}/${totDec})</div>
        <div style="background:var(--panel2);padding:8px 10px;border-radius:8px;border:1px solid var(--border)">等引爆站定 / 總停頓 / 聚怪<br><strong style="color:var(--purple);font-size:15px">${rp.holdForBurstPicks || 0}</strong> / ${rp.causalIdlePicks || 0} / <strong style="color:var(--blue)">${rp.herdPackPicks || 0}</strong></div>
        <div style="background:var(--panel2);padding:8px 10px;border-radius:8px;border:1px solid var(--border)">誘餌衝動 / 好奇新卡<br><strong style="color:var(--accent);font-size:15px">${rp.impulseSpecialPicks || 0}次</strong> / ${rp.cardCuriosityNewPicks || 0}張 (${cardSubPct}%非最優)</div>
        <div style="background:var(--panel2);padding:8px 10px;border-radius:8px;border:1px solid var(--border)">危機 0.25s / 巡航 0.46s<br><strong style="color:var(--red);font-size:15px">${rp.crisisDecisions || 0}</strong> / ${rp.cruiseDecisions || 0} 次</div>
      </div>
    `;
  }

  const evHtml = (r.events || []).slice(0, 60).map(e => {
    if (e.type === 'damage_taken') {
      return `<div class="ev dmg"><span class="t">${e.t}s</span><span>受傷 -${e.loss}（剩餘 HP ${e.hpAfter} / 威脅 ${e.enemiesNear} / ${e.activeBranch}）</span></div>`;
    }
    if (e.type === 'card_pick') {
      const p = e.picked || {};
      return `<div class="ev pick"><span class="t">${e.t}s</span><span>Lv.${e.level} 選卡：<strong>${p.title || p.key || ''}</strong>${p.score ? `（評分 ${p.score}）` : ''}</span></div>`;
    }
    if (e.type === 'council_pick') {
      return `<div class="ev pick"><span class="t">${e.t}s</span><span>羈絆精通：<strong>${e.picked || ''}</strong></span></div>`;
    }
    return `<div class="ev pick"><span class="t">${e.t || 0}s</span><span>${e.type}: ${e.title || ''}</span></div>`;
  }).join('') || '<div style="color:var(--muted)">無事件紀錄</div>';

  body.innerHTML = `
    <div>
      <div style="font-size:13px;font-weight:600;margin-bottom:6px">時序曲線（DPS / 血量 / 敵人壓力）</div>
      <div class="chart-box">${buildTimelineSVG(r)}</div>
      <div style="font-size:13px;font-weight:600;margin:14px 0 4px">關鍵事件流（選卡 / 羈絆 / 受傷）</div>
      <div class="events-list">${evHtml}</div>
    </div>
    <div>
      <div style="font-size:13px;font-weight:600;margin-bottom:8px">技能傷害佔比</div>
      ${skillHtml}
      <div style="font-size:13px;font-weight:600;margin:16px 0 4px">Utility BT 決策時間佔比</div>
      <div class="bt-bar">${btSegs}</div>
      <div class="legend">${btLegend}</div>
      ${rpHtml}
    </div>
  `;
}

function renderAll() {
  const runs = getFilteredRuns();
  if (!selectedRunId || !runs.some(r => r.runId === selectedRunId)) {
    selectedRunId = runs.length ? runs[0].runId : null;
  }
  renderKPIs(runs);
  renderBars(runs);
  renderTable(runs);
  renderDetail(runs.find(r => r.runId === selectedRunId) || null);
}

for (const th of document.querySelectorAll('th[data-sort]')) {
  th.onclick = () => {
    const k = th.dataset.sort;
    if (sortKey === k) sortDir *= -1;
    else { sortKey = k; sortDir = k === 'name' ? 1 : -1; }
    renderAll();
  };
}
document.getElementById('btn-latest').onclick = e => { filterMode = 'latest'; setActive(e.target); renderAll(); };
document.getElementById('btn-batch').onclick = e => { filterMode = 'batch'; setActive(e.target); renderAll(); };
document.getElementById('btn-all').onclick = e => { filterMode = 'all'; setActive(e.target); renderAll(); };
document.getElementById('mode-dopa').onclick = e => { barMode = 'dopa'; document.getElementById('mode-dopa').classList.add('active'); document.getElementById('mode-dps').classList.remove('active'); renderAll(); };
document.getElementById('mode-dps').onclick = e => { barMode = 'dps'; document.getElementById('mode-dps').classList.add('active'); document.getElementById('mode-dopa').classList.remove('active'); renderAll(); };
document.getElementById('search').oninput = e => { searchText = e.target.value.trim(); renderAll(); };
function setActive(btn) {
  for (const b of document.querySelectorAll('.controls .btn')) b.classList.remove('active');
  btn.classList.add('active');
}

renderAll();
</script>
</body>
</html>
"""


def build_report() -> Path:
    runs = load_runs()
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    html = (
        HTML_TEMPLATE
        .replace('__GENERATED_AT__', datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        .replace('__RUNS_JSON__', json.dumps(runs, ensure_ascii=False))
    )
    OUT_HTML.write_text(html, encoding='utf8')
    return OUT_HTML


if __name__ == '__main__':
    out = build_report()
    print(f'[HTML Report] Generated -> {out} ({out.stat().st_size} bytes)')
