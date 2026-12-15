---
name: pokesurvivor-bot
description: >-
  PokéSurvivor / Naruto Survivor 內建 Behavior Tree BOT（utility_bt_bot.js / serve_live.py / play_bot.py / eval_all_heroes.py）標準操作手冊。
  當使用者要求「用 BOT 玩給我看」、「開 BOT 實況」、「跑 BOT 測試／檢查強度／多巴胺指數」或任何與遊戲自動遊玩 BOT 相關的任務時，必須先讀取並嚴格遵守本 Skill。
---

# PokéSurvivor BOT 操作規則

本專案已內建純前端 **Utility Behavior Tree + Context Steering BOT**（`tools/bot/utility_bt_bot.js`，掛載於 `window.PSBot`），在瀏覽器本地運行、**零 Token 消耗**。

## 絕對禁止事項

1. **禁止用 LLM 瀏覽器代理（`browser` subagent）手動輪流按方向鍵假裝 BOT 玩遊戲**——既耗 Token 又慢，且不是專案內建的 Behavior Tree BOT。
2. **禁止在未驗證 `utility_bt_bot.js` 成功注入前就交付實況分頁**——Windows 上舊的靜態伺服器常佔用 `8765` 埠口，務必先檢查 `HAS_BOT_SCRIPT: True`。
3. **禁止預設使用 `layout=wide` 或 `tools/bot/mobile_play.html`**——一律使用正式直式入口 `.omx/portrait.html`。

---

## 三種標準 BOT 模式（依需求選用）

### 模式 A：開給使用者現場看（0 Token 內建瀏覽器分頁實況）

當使用者說「用 BOT 玩給我看」、「開 BOT 實況」、「讓 BOT 自己跑」時，**一律優先使用此模式**：

1. **啟動本地注入伺服器（`IsDaemon: true`）**：
   - 使用 `tools/bot/serve_live.py` 的 `BotInjectHandler`（會在 `?bot=1` 的 `.html` 請求自動注入 `tools/bot/utility_bt_bot.js` 並執行 `PSBot.startLiveLoop()`）。
   - 為避免與既有的 `8765` 靜態伺服器衝突，優先綁乾淨埠口（如 `8766`）：
     ```powershell
     python -c "from http.server import ThreadingHTTPServer; import sys; sys.path.insert(0, 'tools/bot'); from serve_live import BotInjectHandler; s = ThreadingHTTPServer(('127.0.0.1', 8766), BotInjectHandler); print('Bot live server ready on 127.0.0.1:8766', flush=True); s.serve_forever()"
     ```
2. **驗證確實注入 `utility_bt_bot.js`（必做！）**：
   ```powershell
   python -c "import urllib.request; s = urllib.request.urlopen('http://127.0.0.1:8766/.omx/digimon.html?lang=zh-TW&hero=30001&bot=1&layout=portrait').read().decode('utf-8'); print('HAS_BOT_SCRIPT:', 'utility_bt_bot.js' in s)"
   ```
   - 必須印出 `HAS_BOT_SCRIPT: True` 才可開分頁；若為 `False` 代表該埠口被其他伺服器佔用，立即換新埠口。
3. **開啟直式實況分頁並交給純本地 BOT**：
   - 網址格式：`http://127.0.0.1:<port>/.omx/portrait.html?lang=zh-TW&hero=<dex>&bot=1`（可選 `&speed=2`）。
   - 委派 `browser` subagent（`Model: "flash"`）只做兩件事：
     1. 打開上述網址並點擊一次 iframe 內的「開始遊戲」進入戰鬥（`G.Game.state === 'playing'` 後 `PSBot` 才會開始自動走路）。
     2. 等待約 3 秒確認畫面出現 **`Bot 速度: 1x / 2x / 5x / 10x`** 控制列、BT HUD 且角色開始自動移動與選卡後，**立刻結束退場並保留分頁**（不要按方向鍵干擾 BOT）。
   - 退場後整場由瀏覽器本地 JS Behavior Tree 自行運行，**0 Token 消耗**。

---

### 模式 B：單場完整自動實戰＋錄影／事件日誌（`tools/play_bot.py`）

當需要單場結構化紀錄（升級卡選擇記錄、分支佔比、console 錯誤檢查、`.webm` 錄影）時使用：

```powershell
python tools/play_bot.py --hero 30001 --seconds 120 --speed 2 --out output/bot-runs/naruto
```

- 常用參數：
  - `--hero`：角色代號或 dex（例如 `30001`、`deidara`、`shikamaru`）
  - `--seconds`：目標遊戲秒數（預設 90，完整循環建議 120–240）
  - `--speed`：倍速 `1..10`（預設 2）
  - `--record`：錄製 `.webm` 影片
  - `--headed`：開啟 Windows 桌面獨立 Chromium 視窗（注意：此視窗在 Windows 工作列外部，**不在** Antigravity 內建瀏覽器分頁中）
- 產出：`output/bot-runs/<hero>/report.json`（與錄影／截圖）。

---

### 模式 C：多場平行強度與多巴胺指數評估（`tools/bot/eval_all_heroes.py`）

當需要檢查角色強度、多巴胺指數、與基準角色（如迪達拉 `30022`）對照，或做改版驗收報告時使用：

```powershell
python tools/bot/eval_all_heroes.py --heroes 30001,30022 --runs 3 --seconds 240 --workers 4 --out output/bot-logs/report.html
```

- 必須產出自包含互動式 HTML 報告（`output/bot-logs/report.html`），不得以純 Markdown 取代最終評估交付。
- 核心健康指標：
  - 多巴胺分數、峰值爆發倍率、節奏 CV、成長膨脹、最高招佔比、最低血量、Walk 比率（須為 `100.0%`）、狀態 `[全部健康]` 與零 console 錯誤。
  - **首王擊殺耗時（`firstBossTTK`）為強制調參參考值**：第一個 BOSS 登場到擊殺的理想區間為 **6s～25s**；若 `< 4.0s` 代表單體爆發過強（秒殺王異常），必須調整 BOSS 耐性或單體倍率。

---

## 檔案索引

- 核心決策引擎：[utility_bt_bot.js](../../../tools/bot/utility_bt_bot.js)
- 本地實況注入伺服器：[serve_live.py](../../../tools/bot/serve_live.py)
- 單場 Playwright BOT 執行器：[play_bot.py](../../../tools/play_bot.py)
- 多場平行多巴胺評估＋HTML 報告：[eval_all_heroes.py](../../../tools/bot/eval_all_heroes.py)
