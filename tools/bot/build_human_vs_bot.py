"""Build self-contained interactive HTML comparing a real human telemetry log vs bots."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT / 'output' / 'bot-logs' / '_human_vs_bot_data.json'
OUT_HTML = ROOT / 'docs' / 'balance-review' / 'human_vs_bot_shikamaru.html'

TEMPLATE = r"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>真人（你）vs 機器人：鹿丸實戰行為 DNA 分析報告</title>
<style>
  :root {
    --bg: #0b101d; --panel: #131b2e; --panel2: #18233c;
    --border: #263657; --text: #e6edf7; --muted: #8fa3c4;
    --accent: #5ef2a6; --blue: #60a5fa; --gold: #fbbf24; --red: #f87171; --purple: #c084fc;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: "Segoe UI", "Microsoft JhengHei", system-ui, sans-serif; line-height: 1.55; }
  .wrap { max-width: 1240px; margin: 0 auto; padding: 24px 22px 60px; }
  header { border-bottom: 1px solid var(--border); padding-bottom: 14px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 23px; }
  .sub { color: var(--muted); font-size: 13px; margin-top: 5px; }
  .sub a { color: var(--blue); text-decoration: none; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 12px; margin-bottom: 18px; }
  .kpi { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; }
  .kpi .k { font-size: 11px; color: var(--muted); }
  .kpi .v { font-size: 21px; font-weight: 700; margin-top: 3px; }
  .kpi .d { font-size: 11.5px; color: var(--muted); margin-top: 2px; }
  .card { background: var(--panel); border: 1px solid var(--border); border-radius: 14px; padding: 16px 18px; margin-bottom: 18px; }
  .card h2 { margin: 0 0 12px; font-size: 16px; }
  .grid2 { display: grid; grid-template-columns: 1.25fr 1fr; gap: 16px; }
  @media (max-width: 960px) { .grid2 { grid-template-columns: 1fr; } }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 9px 10px; text-align: left; border-bottom: 1px solid rgba(255,255,255,0.07); }
  th { color: var(--muted); font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .pill { display: inline-block; padding: 2px 8px; border-radius: 99px; font-size: 11px; font-weight: 700; }
  .pill.g { background: rgba(94,242,166,.16); color: var(--accent); }
  .pill.y { background: rgba(251,191,36,.18); color: var(--gold); }
  .pill.r { background: rgba(248,113,113,.2); color: var(--red); }
  .bar-row { display: grid; grid-template-columns: 150px 1fr 90px; gap: 8px; align-items: center; font-size: 12.5px; margin-bottom: 7px; }
  .track { height: 12px; background: rgba(255,255,255,0.07); border-radius: 99px; overflow: hidden; }
  .fill { height: 100%; border-radius: 99px; }
  .insight { background: rgba(94,242,166,0.06); border-left: 3px solid var(--accent); padding: 10px 14px; border-radius: 0 10px 10px 0; margin-bottom: 10px; font-size: 13.5px; }
  .legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: var(--muted); margin-top: 6px; }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 4px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>真人（你）vs 機器人：鹿丸實戰行為 DNA 分析報告</h1>
    <div class="sub">側錄檔：<code>20261212_011605_shikamaru_HUMAN.json</code>（完整 7 分 14 秒 · Lv.36 · 978 殺 · 118 萬總傷） · <a href="./index.html">← 回參考資料中心</a></div>
  </header>

  <section class="kpis" id="kpis"></section>

  <section class="card">
    <h2>一、同時間軸（0–180 秒）三方對照：你本人 vs 240ms 擬真機器人 vs 50ms 極限機器人</h2>
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>指標（皆取前 180 秒基準）</th>
            <th class="num">你本人 (Real Human)</th>
            <th class="num">擬真機器人 (human 240ms)</th>
            <th class="num">極限機器人 (pro 50ms)</th>
            <th>判讀重點</th>
          </tr>
        </thead>
        <tbody id="cmp-body"></tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <h2>二、什麼才是「真人」？（從你 434 秒操作抽出的 5 項行為 DNA）</h2>
    <div id="dna-insights"></div>
  </section>

  <section class="grid2">
    <div class="card">
      <h2>三、你本人的完整 0–434 秒實戰曲線（DPS / 血量 / 怪數）</h2>
      <div id="tl-svg"></div>
    </div>
    <div class="card">
      <h2>四、你的技能傷害構成（全程 434s）與紅圈反應延遲</h2>
      <div id="skills-box"></div>
      <div style="margin-top:16px;font-size:13.5px;font-weight:600">紅圈（Hazard）真實反應延遲分布（n=36 次）</div>
      <div id="haz-svg" style="margin-top:6px"></div>
    </div>
  </section>
</div>

<script>
const D = __DATA_JSON__;
const H = D.human, BH = D.botHuman, BP = D.botPro;
const hb = H.hb;

document.getElementById('kpis').innerHTML = `
  <div class="kpi"><div class="k">你本局總戰績</div><div class="v" style="color:var(--accent)">${H.summary.time}s · Lv.${H.summary.level}</div><div class="d">${H.summary.kills} 擊殺 · ${(H.summary.dmgDealt/10000).toFixed(1)} 萬總傷</div></div>
  <div class="kpi"><div class="k">瞬間最高爆發 DPS</div><div class="v" style="color:var(--gold)">${H.dopamineFull.peakDps.toLocaleString()}</div><div class="d">峰值反差 ${H.dopamineFull.peakRatio}x · 2s 最高 ${H.dopamineFull.maxKill2s} 殺</div></div>
  <div class="kpi"><div class="k">紅圈真實反應（中位）</div><div class="v" style="color:var(--blue)">${H.hazGameMedian}s 遊戲時間</div><div class="d">真實手速 ${H.hazRealMedian}ms (平均 ${H.hazRealMean}ms, n=36)</div></div>
  <div class="kpi"><div class="k">平常換向按住（中位）</div><div class="v">${hb.dirHoldGameS.median}s 遊戲時間</div><div class="d">真實 ${hb.dirHoldRealMs.median}ms · 平均 ${hb.dirSwitchesPerSec} 次/秒</div></div>
  <div class="kpi"><div class="k">站著不動比例 (Idle)</div><div class="v" style="color:var(--purple)">${hb.idlePct}%</div><div class="d">機器人為 0%（永遠在跑）</div></div>
  <div class="kpi"><div class="k">與最近怪距離（中位）</div><div class="v">${hb.enemySpacingPx.median} px</div><div class="d">P10=${hb.enemySpacingPx.p10} · P25=${hb.enemySpacingPx.p25} · P75=${hb.enemySpacingPx.p75}</div></div>
`;

const rows = [
  ['0–180s 等級 / 擊殺', `Lv.${H.summary180.level} / ${H.summary180.kills}殺`, `Lv.${BH.summary.level} / ${BH.summary.kills}殺`, `Lv.${BP.summary.level} / ${BP.summary.kills}殺`, '成長與清怪速度極為接近'],
  ['0–180s 平均 DPS', H.summary180.avgDps, BH.summary.avgDps, BP.summary.avgDps, '真人前 3 分鐘略慢一點，4 分鐘後起爆札爆發直衝 2,714 DPS'],
  ['0–180s 最低血量', `<span class="pill r">${Math.round(H.summary180.minHpRatio*100)}%</span>`, `<span class="pill g">${Math.round(BH.summary.minHpRatio*100)}%</span>`, `<span class="pill g">${Math.round(BP.summary.minHpRatio*100)}%</span>`, '真人敢貼怪硬扛（前 3 分鐘就掉到 38%），機器人走位還是偏保守！'],
  ['0–180s 多巴胺指數', `<strong>${H.dopamine180.score}</strong> (${H.dopamine180.peakRatio}x)`, `<strong>${BH.dopamine.score}</strong> (${BH.dopamine.peakRatio}x)`, `<strong>${BP.dopamine.score}</strong> (${BP.dopamine.peakRatio}x)`, '240ms 擬真機器人（79.8）與你本人（78.4）誤差僅 1.4 分！'],
  ['紅圈 / 危機反應週期', `<strong>${H.hazGameMedian}s</strong> (實測中位)`, '0.240s (設定)', '0.050s (設定)', '我們設的 0.24s 幾乎精準命中你本人的 0.255s 危機反應！'],
  ['平常巡航換向間隔', `<strong>${hb.dirHoldGameS.median}s</strong> (中位)`, '0.240s', '0.050s', '真人平常不會頻繁狂切方向，而是每 ~0.48s 才換一次方向'],
  ['站著不動比例 (Idle)', `<strong>${hb.idlePct}%</strong>`, '0.0%', '0.0%', '真人有 1/5 時間站定不動（等影術控場／看局勢），機器人 0%'],
  ['選卡思考時間', `中位 ${(hb.cardThinkMs.median/1000).toFixed(2)}s`, '0.22s (秒選)', '0.22s (秒選)', '真人會花 0.8–2.1 秒看卡並刻意湊全套鹿丸＋分身＋數量']
];
document.getElementById('cmp-body').innerHTML = rows.map(r =>
  `<tr><td><strong>${r[0]}</strong></td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td><td style="color:var(--muted);font-size:12px">${r[4]}</td></tr>`
).join('');

document.getElementById('dna-insights').innerHTML = `
  <div class="insight"><strong>1. 真人是「雙速反應模型」而非單一頻率</strong>：平常走位巡航時，你中位數每 <strong>0.48 遊戲秒</strong> 才換一次方向（不抖動）；一旦腳下出現紅圈 Hazard，你的反應立刻加速一倍到 <strong>0.255 遊戲秒（127ms 真實手速）</strong>！</div>
  <div class="insight"><strong>2. 真人有高達 20.9% 的「站定停頓（Idle）」</strong>：機器人永遠像過動兒一樣 100% 移動，但真實人類在清怪空檔、等影術控場或觀察戰場時，有約 1/5 時間會鬆開搖桿／鍵盤站定。</div>
  <div class="insight"><strong>3. 真人敢貼得更近、只退一半</strong>：你與最近敵人的中位距離只有 <strong>119px</strong>（P25=82px、P10=49px），遇怪貼近時只有 <strong>40.9%</strong> 選擇後退，其餘 59% 是繞側或靠影術硬扛——這讓真人前 3 分鐘最低血量掉到 <strong>38%</strong>，而機器人還停在 <strong>85%</strong>。</div>
  <div class="insight"><strong>4. 真人選卡極度追求「全套連攜＋規模膨脹」</strong>：你前 10 張卡幾乎全部在湊鹿丸全套招式＋<strong>分身之術</strong>＋<strong>數量 ×1.25</strong>，最後靠<strong>起爆札（72.9% 總傷、77.5 萬傷）</strong>在第 6–7 分鐘炸出 <strong>64,700 峰值 DPS、2 秒 47 殺</strong>的核爆多巴胺高潮！</div>
  <div class="insight"><strong>5. 怎麼把機器人校準成 1:1 真人？</strong> 只要在 <code>human</code> 人格補上這 3 項實測參數：① <strong>雙速反應</strong>（巡航 0.48s / 危機 0.25s）、② <strong>加入 ~18% 自然停頓（安全或剛清場時短暫站定）</strong>、③ <strong>拉近交戰距離並把斥力再放寬 25%</strong>，機器人的前 3 分鐘血線就會從 85% 貼近你本人的 38%！</div>
`;

(function() {
  const tl = H.timeline;
  const W = 680, Hh = 250, padL = 52, padR = 40, padT = 18, padB = 28;
  const maxT = Math.max(...tl.map(p => p.t), 1);
  const maxDps = Math.max(...tl.map(p => p.dpsWindow || 0), 100);
  const maxEn = Math.max(...tl.map(p => p.enemiesNear || 0), 10);
  const xOf = t => padL + (t / maxT) * (W - padL - padR);
  const yDps = v => Hh - padB - (Math.sqrt(Math.max(0, v)) / Math.sqrt(maxDps)) * (Hh - padT - padB);
  const yHp = r => Hh - padB - Math.max(0, Math.min(1, r)) * (Hh - padT - padB);
  const yEn = v => Hh - padB - (v / maxEn) * (Hh - padT - padB) * 0.55;
  const dpsPts = tl.map(p => `${xOf(p.t).toFixed(1)},${yDps(p.dpsWindow||0).toFixed(1)}`).join(' ');
  const hpPts = tl.map(p => `${xOf(p.t).toFixed(1)},${yHp(p.hpRatio??1).toFixed(1)}`).join(' ');
  const enPts = tl.map(p => `${xOf(p.t).toFixed(1)},${yEn(p.enemiesNear||0).toFixed(1)}`).join(' ');
  const ticks = [0, 60, 120, 180, 240, 300, 360, 420].filter(t => t <= maxT).map(t =>
    `<line x1="${xOf(t)}" y1="${padT}" x2="${xOf(t)}" y2="${Hh-padB}" stroke="rgba(255,255,255,0.07)" />
     <text x="${xOf(t)}" y="${Hh-8}" fill="#8fa3c4" font-size="10" text-anchor="middle">${t}s</text>`
  ).join('');
  document.getElementById('tl-svg').innerHTML = `
    <svg viewBox="0 0 ${W} ${Hh}" style="width:100%;height:auto;display:block">
      ${ticks}
      <line x1="${padL}" y1="${Hh-padB}" x2="${W-padR}" y2="${Hh-padB}" stroke="rgba(255,255,255,0.18)" />
      <polyline fill="none" stroke="rgba(192,132,252,0.45)" stroke-width="1.5" points="${enPts}" />
      <polyline fill="none" stroke="#60a5fa" stroke-width="2" points="${dpsPts}" />
      <polyline fill="none" stroke="#5ef2a6" stroke-width="2" points="${hpPts}" />
      <text x="${padL-6}" y="${padT+8}" fill="#60a5fa" font-size="10" text-anchor="end">${Math.round(maxDps)}</text>
      <text x="${W-padR+6}" y="${padT+8}" fill="#5ef2a6" font-size="10">100%</text>
      <text x="${W-padR+6}" y="${Hh-padB}" fill="#5ef2a6" font-size="10">0%</text>
    </svg>
    <div class="legend">
      <span><i class="dot" style="background:#60a5fa"></i>區間 DPS（開根號刻度，峰值 ${Math.round(maxDps).toLocaleString()}）</span>
      <span><i class="dot" style="background:#5ef2a6"></i>血量 %</span>
      <span><i class="dot" style="background:#c084fc"></i>周圍怪數（最高 ${maxEn}）</span>
    </div>
  `;
})();

const skills = Object.entries(H.skills).sort((a,b) => b[1].damage - a[1].damage);
document.getElementById('skills-box').innerHTML = skills.map(([id, v]) => `
  <div class="bar-row">
    <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${id.replace('naruto-','')} <span style="color:var(--muted)">Lv.${v.finalRank}</span></div>
    <div class="track"><div class="fill" style="width:${Math.min(100,v.damageSharePct)}%;background:linear-gradient(90deg,#fbbf24,#f87171)"></div></div>
    <div class="num"><strong>${v.damageSharePct}%</strong> (${(v.damage/1000).toFixed(1)}k)</div>
  </div>
`).join('');

(function() {
  const bins = [
    ['< 80ms', H.hazRealList.filter(x => x < 80).length],
    ['80–140ms', H.hazRealList.filter(x => x >= 80 && x < 140).length],
    ['140–200ms', H.hazRealList.filter(x => x >= 140 && x < 200).length],
    ['200–300ms', H.hazRealList.filter(x => x >= 200 && x < 300).length],
    ['> 300ms', H.hazRealList.filter(x => x >= 300).length],
  ];
  const mx = Math.max(...bins.map(b => b[1]), 1);
  document.getElementById('haz-svg').innerHTML = bins.map(([lbl, cnt]) => `
    <div class="bar-row" style="grid-template-columns:85px 1fr 48px">
      <div style="color:var(--muted)">${lbl}</div>
      <div class="track"><div class="fill" style="width:${(cnt/mx*100).toFixed(0)}%;background:#60a5fa"></div></div>
      <div class="num">${cnt} 次</div>
    </div>
  `).join('');
})();
</script>
</body>
</html>
"""


def main():
    raw = DATA_PATH.read_text(encoding='utf8')
    OUT_HTML.write_text(TEMPLATE.replace('__DATA_JSON__', raw), encoding='utf8')
    print(f'Generated -> {OUT_HTML} ({OUT_HTML.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
