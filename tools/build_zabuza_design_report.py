"""Generate self-contained interactive HTML report analyzing Momochi Zabuza's (30029)
full 7-canon-skill / 6-slot 2.5D anti-template design vs Haku, Konan, Naruto, and Deidara.

Reads real 3x240s BOT metrics directly from output/bot-logs/zabuza_compare_eval.html
and embeds the 4 QA screenshots as base64 data URIs so the HTML is 100% self-contained.
Output: output/zabuza-design-report.html
"""
from __future__ import annotations

import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EVAL_HTML = ROOT / 'output' / 'bot-logs' / 'zabuza_compare_eval.html'
QA_DIR = ROOT / 'output' / 'zabuza-qa'
OUT_HTML = ROOT / 'output' / 'zabuza-design-report.html'


def load_eval_rows() -> list[dict]:
    txt = EVAL_HTML.read_text(encoding='utf-8')
    m = re.search(r'const\s+DATA\s*=\s*(\{.*?\});', txt, re.S)
    if not m:
        raise RuntimeError(f'Could not find DATA JSON in {EVAL_HTML}')
    data = json.loads(m.group(1))
    return data['rows']


def img_data_uri(name: str) -> str:
    p = QA_DIR / name
    if not p.exists():
        return ''
    b64 = base64.b64encode(p.read_bytes()).decode('ascii')
    return f'data:image/png;base64,{b64}'


def main() -> None:
    rows = load_eval_rows()
    rows_json = json.dumps(rows, ensure_ascii=False)
    img1 = img_data_uri('01-mobile-cleave-mist-prison.png')
    img2 = img_data_uri('02-mobile-water-dragon-waterfall.png')
    img3 = img_data_uri('03-mobile-demon-form.png')
    img4 = img_data_uri('04-desktop-entry.png')

    html = r'''<!doctype html>
<html lang="zh-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>桃地再不斬（30029）原作七技 × 2.5D 設計差異化分析報告</title>
<style>
  :root {
    --bg: #0b0e19;
    --card: #12172a;
    --card2: #18203a;
    --border: #2a365f;
    --text: #e9eefc;
    --muted: #9aa9cc;
    --crimson: #ff4d6d;
    --cyan: #38bdf8;
    --gold: #ffd24d;
    --green: #5ee39a;
    --purple: #a78bfa;
    --slate: #94a3b8;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", "Microsoft JhengHei", system-ui, sans-serif;
    background: radial-gradient(circle at top right, #23142a 0%, #10162c 42%, var(--bg) 100%);
    color: var(--text);
    line-height: 1.55;
  }
  .wrap { max-width: 1320px; margin: 0 auto; padding: 26px 20px 60px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px;
    padding-bottom: 18px; border-bottom: 1px solid var(--border); margin-bottom: 22px;
  }
  h1 { margin: 0 0 6px; font-size: 27px; letter-spacing: 0.4px; }
  .accent-r { color: var(--crimson); }
  .accent-b { color: var(--cyan); }
  .sub { margin: 0; color: var(--muted); font-size: 13px; }
  .badge-row { display: flex; flex-wrap: wrap; gap: 8px; }
  .pill {
    padding: 5px 11px; border-radius: 99px; font-size: 12px; font-weight: 700;
    background: #1b2442; border: 1px solid var(--border); color: var(--text);
  }
  .pill.crimson { background: rgba(255,77,109,0.16); border-color: rgba(255,77,109,0.5); color: #ff8fa3; }
  .pill.cyan { background: rgba(56,189,248,0.16); border-color: rgba(56,189,248,0.5); color: #7dd3fc; }
  .pill.green { background: rgba(94,227,154,0.16); border-color: rgba(94,227,154,0.5); color: #86efac; }
  .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 22px; }
  .kpi {
    background: linear-gradient(180deg, var(--card2), var(--card));
    border: 1px solid var(--border); border-radius: 14px; padding: 15px 16px;
  }
  .kpi .lbl { font-size: 12px; color: var(--muted); margin-bottom: 5px; }
  .kpi .val { font-size: 24px; font-weight: 800; color: #fff; }
  .kpi .note { font-size: 12px; color: var(--muted); margin-top: 4px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-bottom: 22px; }
  .card {
    background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px 18px;
  }
  .card.full { grid-column: 1 / -1; }
  .card-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
  .card h2 { margin: 0; font-size: 16.5px; }
  .card .hint { font-size: 12px; color: var(--muted); }
  .seg { display: inline-flex; background: #0c1124; border: 1px solid var(--border); border-radius: 9px; padding: 3px; gap: 2px; }
  .seg button {
    border: 0; background: transparent; color: var(--muted); font-size: 12px; font-weight: 600;
    padding: 5px 11px; border-radius: 6px; cursor: pointer;
  }
  .seg button.on { background: #263564; color: #fff; }
  canvas { width: 100%; height: 300px; display: block; border-radius: 10px; background: #0a0f1f; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { padding: 9px 10px; border-bottom: 1px solid #1d2647; text-align: left; vertical-align: top; }
  th { color: var(--muted); font-weight: 600; background: #0e1429; }
  tr.z-row td { background: rgba(255,77,109,0.08); }
  .num { text-align: right; white-space: nowrap; }
  .tag { display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 11px; font-weight: 700; }
  .tag.ok { background: rgba(94,227,154,0.18); color: #86efac; }
  .tag.warn { background: rgba(255,210,77,0.18); color: #fde68a; }
  .tag.bad { background: rgba(255,77,109,0.2); color: #ff8fa3; }
  .split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .panel { background: #0e152b; border: 1px solid var(--border); border-left: 4px solid var(--cyan); border-radius: 10px; padding: 14px; font-size: 13px; }
  .panel.crimson { border-left-color: var(--crimson); }
  .panel.gold { border-left-color: var(--gold); }
  .panel.green { border-left-color: var(--green); }
  .panel h3 { margin: 0 0 8px; font-size: 14.5px; }
  .panel ul { margin: 0; padding-left: 18px; }
  .panel li { margin: 4px 0; }
  .skill-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; }
  .sk {
    background: #0e1428; border: 1px solid var(--border); border-radius: 10px; padding: 11px;
    font-size: 12px; display: flex; flex-direction: column; gap: 5px;
  }
  .sk b { color: #fff; font-size: 13px; }
  .sk .lv { color: var(--gold); font-weight: 700; font-size: 11px; }
  .bar-bg { height: 8px; background: #1a2342; border-radius: 99px; overflow: hidden; margin-top: auto; }
  .bar-fill { height: 100%; border-radius: 99px; }
  .shots { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
  .shot { background: #0d1326; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  .shot img { width: 100%; height: auto; display: block; background: #000; }
  .shot figcaption { padding: 8px 10px; font-size: 12px; color: var(--muted); line-height: 1.4; }
  .shot figcaption b { color: #fff; display: block; margin-bottom: 2px; }
  @media (max-width: 1100px) {
    .kpis, .grid, .split, .skill-grid, .shots { grid-template-columns: 1fr 1fr; }
  }
  @media (max-width: 680px) {
    .kpis, .grid, .split, .skill-grid, .shots { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>桃地再不斬（<span class="accent-r">30029</span>）原作七技 × <span class="accent-b">2.5D</span> 設計差異化報告</h1>
      <p class="sub">零彈幕重劍格擋・2.5D 斜俯視水遁空間控場・血鐵鍛刃進化｜實測數據讀取自 <code>output/bot-logs/zabuza_compare_eval.html</code>（5 角色 × 3×240s）</p>
    </div>
    <div class="badge-row">
      <span class="pill crimson">0 投射物・不入忍具連彈</span>
      <span class="pill cyan">ISO_Y=0.60 真 2.5D 透視</span>
      <span class="pill green">6 招全自動・BOT 全部健康</span>
    </div>
  </header>

  <section class="kpis" id="kpis"></section>

  <section class="card full" style="margin-bottom:22px">
    <div class="card-head">
      <h2>原作 7 大設定技能 → 6 招零彈幕 2.5D 實裝對照表</h2>
      <span class="hint">不硬塞小彈幕／連發模板：每招都對應明確的空間互動、物理反饋或 2.5D 高度演出</span>
    </div>
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>原作技能（使用者提供參考圖）</th>
            <th>實裝槽位／技能名</th>
            <th>核心機制（如何避免「連發彈幕」模板）</th>
            <th>2.5D 斜俯視表現</th>
          </tr>
        </thead>
        <tbody>
          <tr class="z-row">
            <td><strong>斬首大刀體術</strong>（30kg 劈砍＋格擋＋血液修復）</td>
            <td>Lv.1 <code>naruto-zabuza</code><br><strong>斬首大刀・斷頭格擋</strong></td>
            <td>純實體巨弧橫斬（122→267px）；<strong>揮刀瞬間實體劈碎敵方飛彈（格擋 +6 血鐵）</strong>；掛上裂鐵移動割傷並整合三階飲血鍛刀（+58% 刀長、+35% 攻速、三階回血）。</td>
            <td>貼地 <code>ISO_Y=0.60</code> 深色巨刃陰影弧＋抬升握柄樞軸巨刀＋金屬格擋火花。</td>
          </tr>
          <tr>
            <td><strong>霧隱之術</strong> ＋ <strong>無聲殺人術</strong></td>
            <td>Lv.2 <code>naruto-zabuza-mist</code><br><strong>霧隱・無聲殺人術</strong></td>
            <td>低遮蔽濃霧（<code>alpha ≤ 0.22</code>）減速並延緩遠程射擊；霧內走位與斬擊疊加「無聲」（最高 -38% CD、+18% 移速），步行蓄滿觸發死角背刺重劈。</td>
            <td>3 層緩慢旋轉漂浮的 2.5D 橢圓霧帶＋虛線透視邊界，保持敵彈高可讀性。</td>
          </tr>
          <tr class="z-row">
            <td><strong>水遁・水分身之術</strong> ＋ <strong>水遁・水牢之術</strong></td>
            <td>Lv.3 <code>naruto-zabuza-prison</code><br><strong>水分身・水牢破斬</strong></td>
            <td>忠實解決原作「水牢須雙手結印無法移動」限制——召出<strong>水分身</strong>代持結印維持水牢（小怪真定身 <code>stopped()</code>、首領緩速 +18% 易傷），本體自由走位<strong>親手劈爆水牢</strong>引爆 180% 破牢震爆＋分身爆散＋+45 血鐵！</td>
            <td>半透明水藍水分身立於 2.5D 橢圓水窪＋發光查克拉連線連向抬升水牢球＋貼地紅光破牢橢圓。</td>
          </tr>
          <tr>
            <td><strong>水遁・水龍彈之術</strong></td>
            <td>Lv.4 <code>naruto-zabuza-dragon</code><br><strong>水遁・水龍彈之術</strong></td>
            <td><strong>非小彈幕！</strong>單條多節巨型水龍高壓貫穿並擊退整列敵人（數量+1 變雙龍交錯），墜落砸出範圍水柱。</td>
            <td>16 節平滑龍身依 <code>z</code> 高度曲線躍空，下方每節皆有隨高度縮放淡化的 2.5D 地面陰影＋終點垂直水柱。</td>
          </tr>
          <tr class="z-row">
            <td><strong>水遁・大瀑布之術</strong></td>
            <td>Lv.5 <code>naruto-zabuza-waterfall</code><br><strong>水遁・大瀑布之術</strong></td>
            <td>寬幅海嘯水牆橫推戰場，將散落敵群<strong>實體推擠聚攏成排</strong>；撞牆或推進水牢觸發 1.4× 水壓碎擊（數量+1 加寬並追加次波）。</td>
            <td>拔高 62px 的 2.5D 半透明藍水幕＋垂直瀑布流水線＋翻捲白色浪冠＋貼地濕痕陰影。</td>
          </tr>
          <tr>
            <td>（招牌高潮整合）</td>
            <td>Lv.6 <code>naruto-zabuza-demon</code><br><strong>霧隱鬼人・修羅一文字</strong></td>
            <td>血鐵滿 100 <strong>資源驅動覺醒</strong> 5.4–6.8s（擊殺延長最高 +2s），範圍 +55%、攻速 +35%、傷害 +32%；收尾橫斷處決殘敵並磁吸經驗。</td>
            <td>背後血紅鬼氣＋全面赤化巨刀＋2.5D 傾斜銳利菱形「修羅一文字」光刃。</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="card full" style="margin-bottom:22px">
    <div class="card-head">
      <h2>設計範式對照矩陣：與既有角色的核心差異</h2>
      <span class="hint">從「遠程發射／多段彈幕」轉向「巨刃體積、格擋、空間推拉與資源覺醒」</span>
    </div>
    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>角色</th>
            <th>核心攻擊媒介</th>
            <th>成長主要感受</th>
            <th>招牌互動／走位意義</th>
            <th>大招觸發方式</th>
            <th>投射物依賴</th>
            <th>忍具連彈</th>
          </tr>
        </thead>
        <tbody>
          <tr class="z-row">
            <td><strong>桃地再不斬 (30029)</strong></td>
            <td><strong>純實體巨劍＋空間水遁</strong></td>
            <td><strong>刀長 122→267px、揮速 1.28→0.38s</strong></td>
            <td><strong>揮刀格擋飛彈＋劈爆水牢＋大瀑布聚怪</strong></td>
            <td><strong>血鐵滿 100 資源驅動</strong></td>
            <td style="color:var(--green)"><strong>0%（零彈幕）</strong></td>
            <td style="color:var(--green)">刻意排除</td>
          </tr>
          <tr>
            <td>白 (30028)</td>
            <td>千本／水針投射物＋冰棘</td>
            <td>針數增加、寒霜碎冰頻率</td>
            <td>風箏疊寒霜＋鏡陣自動穿射</td>
            <td>固定冷卻 (27.5s)</td>
            <td>高</td>
            <td>白名單</td>
          </tr>
          <tr>
            <td>小南 (30024)</td>
            <td>紙手裡劍／紙矛彈幕＋蝴蝶</td>
            <td>彈量密度、爆破覆蓋</td>
            <td>中距離保持輸出</td>
            <td>固定冷卻</td>
            <td>高</td>
            <td>白名單</td>
          </tr>
          <tr>
            <td>漩渦鳴人 (30001)</td>
            <td>分身協戰＋螺旋丸／手裡劍</td>
            <td>分身數量＋多段連擊</td>
            <td>人海鋪場＋遠程手裡劍轟炸</td>
            <td>冷卻＋型態累積</td>
            <td>中高</td>
            <td>白名單</td>
          </tr>
          <tr>
            <td>迪達拉 (30022)</td>
            <td>蜘蛛／小兔／白鳥炸彈</td>
            <td>炸彈隻數＋半徑反差</td>
            <td>拉開距離留雷等炸</td>
            <td>固定冷卻 (C3 核爆)</td>
            <td>極高（召喚爆彈）</td>
            <td>—</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="card full" style="margin-bottom:22px">
    <div class="card-head">
      <h2>實機截圖驗收（預設直式手機 412×915 ＋ 桌機入口）</h2>
      <span class="hint">以內嵌 Base64 保存，單一 HTML 檔可離線檢視</span>
    </div>
    <div class="shots">
      <figure class="shot">
        <img src="__IMG1__" alt="2.5D 霧隱濃霧＋水分身代持水牢">
        <figcaption><b>01. 2.5D 霧隱＋水分身水牢</b>清晰可見橢圓霧帶、藍色水分身連線抬升水牢球與貼地破牢紅圈。</figcaption>
      </figure>
      <figure class="shot">
        <img src="__IMG2__" alt="2.5D 躍空水龍彈＋立體海嘯大瀑布">
        <figcaption><b>02. 躍空水龍彈＋大瀑布浪牆</b>深藍輪廓水龍配貼地縮放陰影，前方拔高 62px 捲浪海嘯橫推敵群。</figcaption>
      </figure>
      <figure class="shot">
        <img src="__IMG3__" alt="霧隱鬼人覺醒＋修羅一文字">
        <figcaption><b>03. 霧隱鬼人＋修羅一文字</b>血鐵赤化巨刀＋貼地刀影＋銳利菱形血紅光刃橫斷戰場。</figcaption>
      </figure>
      <figure class="shot">
        <img src="__IMG4__" alt="寬版／桌機入口與小南頭身比例">
        <figcaption><b>04. 入口比例與高聳斬首大刀</b>2 頭身頭部大小像素級對齊小南（headH 45px），巨刀直聳頭頂。</figcaption>
      </figure>
    </div>
  </section>

  <section class="grid">
    <div class="card">
      <div class="card-head">
        <h2>圖表 1：斬首大刀「真實範圍 × 斬擊速度」演進</h2>
        <span class="hint">Lv.1 整合血鐵鍛刀，實際判定半徑與冷卻同步成長</span>
      </div>
      <canvas id="c-blade"></canvas>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>圖表 2：5 角色多巴胺與節奏結構對照</h2>
        <div class="seg" id="metric-seg">
          <button data-m="score" class="on">多巴胺總分</button>
          <button data-m="peakRatio">爆發倍率</button>
          <button data-m="accel">成長膨脹</button>
          <button data-m="firstBossTTK">首王 TTK</button>
          <button data-m="maxSfxRate">SFX 峰值</button>
        </div>
      </div>
      <canvas id="c-compare"></canvas>
    </div>

    <div class="card full">
      <div class="card-head">
        <h2>再不斬 6 招實戰傷害占比（3×240s BOT 平均）</h2>
        <span class="hint">六招分工極為均衡（最高僅 22.5%），全員 <code>passive: true</code> 不占 4 格主動切換槽</span>
      </div>
      <div class="skill-grid" id="skill-grid"></div>
    </div>

    <div class="card full">
      <div class="card-head">
        <h2>5 角色實測數據總表（3×240s，0 console errors）</h2>
        <span class="hint">來源：<code>output/bot-logs/zabuza_compare_eval.html</code></span>
      </div>
      <div style="overflow-x:auto">
        <table>
          <thead>
            <tr>
              <th>角色</th>
              <th class="num">多巴胺</th>
              <th class="num">微獎 / 爆發</th>
              <th class="num">成長膨脹</th>
              <th class="num">爆發倍率</th>
              <th class="num">節奏 CV</th>
              <th class="num">最高招%</th>
              <th class="num">首王 TTK</th>
              <th class="num">最低血</th>
              <th class="num">Walk%</th>
              <th class="num">SFX 峰值</th>
              <th>健康狀態</th>
            </tr>
          </thead>
          <tbody id="eval-tbody"></tbody>
        </table>
      </div>
    </div>
  </section>

  <section class="split">
    <div class="panel green">
      <h3>✅ 程式、視覺與 BOT 實證（可核對事實）</h3>
      <ul>
        <li><strong>零投射物＋6 招全自動</strong>：<code>test_zabuza_kit.py</code> 驗證 <code>projectileCount = 0</code>、6 招皆 <code>passive: true</code>、<code>slotCount = 0</code>、<code>noneInBounce = true</code>。</li>
        <li><strong>30kg 重刀格擋實測通過</strong>：敵方 3 顆可攔截飛彈進入揮弧後全數被劈碎移除（<code>parriedShots = 3</code>、<code>bloodIron +20.1</code>），同時 1 顆標記 <code>interceptable: false</code> 的 Boss 詠唱彈完整保留不被誤刪（已補入總監建議防護）。</li>
        <li><strong>空間互動與推擠實測通過</strong>：水分身結印座標成立、小怪真定身 <code>stopped() = true</code>、親手破牢觸發分身爆散（<code>cloneSplashHits = 3</code>、<code>bloodGain = +54</code>）；水龍彈命中 <code>14</code> 次、大瀑布實體推擠 <code>150.5px</code>。</li>
        <li><strong>六招極致均衡且全部健康</strong>：<code>水牢破斬 22.5%</code>／<code>斷頭格擋 22.1%</code>／<code>水龍彈 18.7%</code>／<code>大瀑布 17.1%</code>／<code>霧隱鬼人 16.8%</code>／<code>霧隱 2.4%</code>；多巴胺 <strong>87.6</strong>、首王 TTK <strong>16.0s (min 6.1s)</strong>、<code>Walk 100.0%</code>、<code>SFX 峰值 4.28/s</code>、<code>[全部健康]</code>。</li>
        <li><strong>Q 版比例與 2.5D 透視</strong>：頭部像素級對齊小南（<code>headH=45px</code>）且巨刃高聳；地面橢圓統一 <code>ISO_Y = 0.60</code>，所有抬升元素附貼地陰影。</li>
      </ul>
    </div>
    <div class="panel gold">
      <h3>⚠️ 誠實評估：設計取捨、保留事項與總監備註</h3>
      <ul>
        <li><strong>真正的差異感</strong>：核心循環是「<strong>踩霧疊斬速 → 揮刀劈爆敵彈 → 切進水分身水牢親手破牢 → 大瀑布把怪推成一排 → 水龍彈與鬼人修羅一文字收割</strong>」，完全脫離單調站樁丟彈幕。</li>
        <li><strong>保留短板 ①（霧區定位為控場＋背刺）</strong>：<code>naruto-zabuza-mist</code> 傷害占比 <code>2.4%</code>，其主要價值是減速、延緩敵方 <code>shotCd</code> 與提供「無聲」斬速疊層，並非純輸出招。</li>
        <li><strong>保留短板 ②（2.5D 水牆／水龍的程式繪製）</strong>：受限於生圖配額冷卻，水龍彈與大瀑布採用程式化 2.5D Canvas 繪製（含深藍輪廓、鱗背反光、貼地陰影與白沫浪冠），與像素風本體並置時畫風層次略異，日後可視需要再替換手繪像素序列幀。</li>
        <li><strong>保留短板 ③（總監註記的輕微視覺細節）</strong>：截圖 <code>01</code> 的 <code>破牢斬…血鐵</code> 浮字與傷害數字偶有略微重疊、<code>03</code> 的 <code>霧隱鬼人！</code> 仍略近角色頭部；<code>02</code> 水龍正上方垂直行進時視角略直（未來可再加微幅 S 形擺動）。</li>
        <li><strong>統計口徑與公平對照</strong>：<code>overkillRatio = 0.07x</code> 係因 <code>deal()</code> 扣血記錄口徑差異，不得解讀為零溢傷；<code>hit</code> SFX 的 <code>0.14s</code> 節流僅作用於再不斬自身 <code>deal()</code>（<code>try...finally</code> 還原，不影響其他角色與實際傷害／擊殺音效）。未為再不斬改弱任何既有角色；對照組當次結果如實並列（迪達拉 90.7／鳴人 88.4／白 86.2／小南 76.8）。240s BOT 不等同真人 10–12 分鐘長局主觀樂趣，建議至直式入口實玩驗收刀感與 2.5D 深度感。</li>
      </ul>
    </div>
  </section>
</div>

<script>
(() => {
  'use strict';
  const ROWS = __ROWS_JSON__;
  const Z = ROWS.find(r => r.dex === 30029) || ROWS[0];
  const ORDER = [30029, 30028, 30024, 30001, 30022];
  const ORDERED = ORDER.map(d => ROWS.find(r => r.dex === d)).filter(Boolean);

  document.getElementById('kpis').innerHTML = `
    <div class="kpi"><div class="lbl">綜合多巴胺 / 狀態</div><div class="val" style="color:var(--green)">${Z.score.toFixed(1)}</div><div class="note">全部健康 · Walk ${Z.walkRatioPct}% · 0 errors</div></div>
    <div class="kpi"><div class="lbl">成長膨脹（巨刀越斬越猛）</div><div class="val" style="color:var(--crimson)">${Z.accel.toFixed(1)}×</div><div class="note">最高招僅 ${Z.topSkillShare.toFixed(1)}% · 六招均衡</div></div>
    <div class="kpi"><div class="lbl">首王 TTK（目標 6–25s）</div><div class="val" style="color:var(--gold)">${Z.firstBossTTK.toFixed(1)}s</div><div class="note">單場最低 ${Z.minBossTTK.toFixed(1)}s · 100% 存活</div></div>
    <div class="kpi"><div class="lbl">投射物 / SFX 峰值</div><div class="val" style="color:var(--cyan)">0 / ${Z.maxSfxRate}</div><div class="note">零彈幕重劍 · 遠低於 15/s 紅線</div></div>
  `;

  function fitCanvas(id) {
    const c = document.getElementById(id);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || 560, h = c.clientHeight || 300;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function drawBlade() {
    const { ctx, w, h } = fitCanvas('c-blade');
    const pad = { l: 54, r: 54, t: 28, b: 44 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const stages = [
      { label: 'Lv.1\n開局', r: 122, cd: 1.28 },
      { label: 'Lv.3\n血鐵I', r: 158, cd: 1.04 },
      { label: 'Lv.4\n血鐵II', r: 201, cd: 0.78 },
      { label: '滿階\n血鐵III', r: 250, cd: 0.50 },
      { label: '鬼人\n覺醒', r: 267, cd: 0.38 },
    ];
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#1f2b4f'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ih * (1 - i / 4);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = '#7e90b8'; ctx.font = '11px system-ui'; ctx.textAlign = 'right';
      ctx.fillText(Math.round(i * 75) + 'px', pad.l - 8, y + 4);
      ctx.textAlign = 'left'; ctx.fillStyle = '#7dd3fc';
      ctx.fillText((i * 0.4).toFixed(1) + 's', w - pad.r + 8, y + 4);
    }
    const bw = iw / stages.length;
    stages.forEach((st, i) => {
      const cx = pad.l + bw * (i + 0.5);
      const bh = (st.r / 300) * ih;
      const g = ctx.createLinearGradient(0, pad.t + ih - bh, 0, pad.t + ih);
      g.addColorStop(0, i === 4 ? '#ff2e55' : i >= 2 ? '#ef4444' : '#94a3b8');
      g.addColorStop(1, 'rgba(255,77,109,0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - bw * 0.28, pad.t + ih - bh, bw * 0.56, bh);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11.5px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(st.r + 'px', cx, pad.t + ih - bh - 6);
      st.label.split('\n').forEach((ln, li) => {
        ctx.fillStyle = '#b4c2e3'; ctx.font = '11px system-ui';
        ctx.fillText(ln, cx, h - pad.b + 16 + li * 13);
      });
    });
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    stages.forEach((st, i) => {
      const cx = pad.l + bw * (i + 0.5);
      const cy = pad.t + ih * (1 - st.cd / 1.6);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    stages.forEach((st, i) => {
      const cx = pad.l + bw * (i + 0.5);
      const cy = pad.t + ih * (1 - st.cd / 1.6);
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#bae6fd'; ctx.font = 'bold 10.5px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(st.cd.toFixed(2) + 's', cx, cy - 9);
    });
  }

  let curMetric = 'score';
  function drawCompare() {
    const { ctx, w, h } = fitCanvas('c-compare');
    const pad = { l: 48, r: 20, t: 28, b: 40 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const vals = ORDERED.map(r => Number(r[curMetric] ?? 0));
    const maxV = Math.max(1, ...vals) * 1.18;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#1f2b4f';
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ih * (1 - i / 4);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = '#7e90b8'; ctx.font = '11px system-ui'; ctx.textAlign = 'right';
      ctx.fillText((maxV * i / 4).toFixed(curMetric === 'score' ? 0 : 1), pad.l - 7, y + 4);
    }
    const bw = iw / ORDERED.length;
    const palette = { 30029: '#ff4d6d', 30028: '#38bdf8', 30024: '#a78bfa', 30001: '#ffd24d', 30022: '#fb923c' };
    ORDERED.forEach((r, i) => {
      const v = Number(r[curMetric] ?? 0);
      const cx = pad.l + bw * (i + 0.5);
      const bh = (v / maxV) * ih;
      ctx.fillStyle = palette[r.dex] || '#64748b';
      ctx.fillRect(cx - bw * 0.28, pad.t + ih - bh, bw * 0.56, bh);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
      const unit = curMetric === 'firstBossTTK' ? 's' : curMetric === 'peakRatio' || curMetric === 'accel' ? '×' : curMetric === 'maxSfxRate' ? '/s' : '';
      ctx.fillText(v.toFixed(1) + unit, cx, pad.t + ih - bh - 6);
      ctx.fillStyle = r.dex === 30029 ? '#ff8fa3' : '#b4c2e3';
      ctx.font = r.dex === 30029 ? 'bold 11.5px system-ui' : '11px system-ui';
      ctx.fillText(r.name, cx, h - 16);
    });
  }

  const SK_META = {
    'naruto-zabuza-prison': ['水分身・水牢破斬', 'Lv.3 · 結印分身＋破牢', '#38bdf8'],
    'naruto-zabuza': ['斬首大刀・斷頭格擋', 'Lv.1 · 格擋＋飲血鍛刃', '#e2e8f0'],
    'naruto-zabuza-dragon': ['水遁・水龍彈之術', 'Lv.4 · 2.5D 躍空巨龍', '#0ea5e9'],
    'naruto-zabuza-waterfall': ['水遁・大瀑布之術', 'Lv.5 · 海嘯推進牆', '#67e8f9'],
    'naruto-zabuza-demon': ['霧隱鬼人・修羅一文字', 'Lv.6 · 資源驅動覺醒', '#ff2e55'],
    'naruto-zabuza-mist': ['霧隱・無聲殺人術', 'Lv.2 · 控場＋疊速背刺', '#94a3b8'],
  };
  document.getElementById('skill-grid').innerHTML = (Z.topSkills || []).map(sk => {
    const meta = SK_META[sk.id] || [sk.id, '', '#94a3b8'];
    return `<div class="sk">
      <div class="lv">${meta[1]}</div>
      <b>${meta[0]}</b>
      <div style="font-size:18px;font-weight:800;color:${meta[2]}">${sk.share.toFixed(1)}%</div>
      <div style="color:var(--muted);font-size:11.5px">平均傷 ${Math.round(sk.damage).toLocaleString('en-US')}</div>
      <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, sk.share * 3)}%;background:${meta[2]}"></div></div>
    </div>`;
  }).join('');

  document.getElementById('eval-tbody').innerHTML = ORDERED.map(r => {
    const fl = (r.flags || []).map(f => `<span class="tag ${f.level}">${f.text}</span>`).join(' ');
    return `<tr class="${r.dex === 30029 ? 'z-row' : ''}">
      <td><strong>${r.name}</strong> <span style="color:var(--muted)">(${r.dex})</span></td>
      <td class="num"><strong>${r.score.toFixed(1)}</strong></td>
      <td class="num">${r.microScore.toFixed(1)} / ${r.burstScore.toFixed(1)}</td>
      <td class="num"><strong>${r.accel.toFixed(1)}×</strong></td>
      <td class="num">${r.peakRatio.toFixed(1)}×</td>
      <td class="num">${r.cv.toFixed(2)}</td>
      <td class="num">${r.topSkillShare.toFixed(1)}%</td>
      <td class="num">${r.firstBossTTK != null ? r.firstBossTTK.toFixed(1) + 's' : '—'}</td>
      <td class="num">${r.minHp}%</td>
      <td class="num">${r.walkRatioPct}%</td>
      <td class="num">${r.maxSfxRate}/s</td>
      <td>${fl}</td>
    </tr>`;
  }).join('');

  document.querySelectorAll('#metric-seg button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#metric-seg button').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      curMetric = btn.dataset.m;
      drawCompare();
    });
  });
  window.addEventListener('resize', () => { drawBlade(); drawCompare(); });
  drawBlade();
  drawCompare();
})();
</script>
</body>
</html>
'''
    out = (
        html.replace('__ROWS_JSON__', rows_json)
        .replace('__IMG1__', img1)
        .replace('__IMG2__', img2)
        .replace('__IMG3__', img3)
        .replace('__IMG4__', img4)
    )
    OUT_HTML.write_text(out, encoding='utf-8')
    print(f'Wrote {OUT_HTML} ({OUT_HTML.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
