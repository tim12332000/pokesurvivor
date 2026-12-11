# Codex 交接規劃：鹿丸 YouTube 實戰精華錄影（FreeCamRecord CLI + v3 Bot）

## 1. 目標
使用已整合完成的 **v3 意圖＋多巴胺驅動數位玩家**（`tools/bot/utility_bt_bot.js`）搭配本機互動桌面上的 **`FreeCamRecord` CLI**（`C:\Git\FreeCamRecord\bin\cli-ready\freecam.exe`），自動錄製一支高留存率的 **奈良鹿丸（`dex=30017`）60 FPS 有聲 MP4** 影片：
- **0:00 → 0:30**：4x 快速熱身（不錄入影片），讓鹿丸進畫面第一秒就有影縫／起爆札／留影等核心招式。
- **0:30 → ~2:08**：切回 2x 正式開錄乾淨無除錯框的遊戲客戶區（無標題列邊框、含系統遊戲音效）。
- **~2:08 → ~2:30**：切進高潮硬拼（`RECKLESS_RUSH_JS`），讓鹿丸在 **2:30 左右自然被怪潮包圍陣亡**（製造 YouTube 懸念），保留 2.5 秒結算畫面後自動停錄並輸出 MP4 與復盤 LOG。

---

## 2. 已就緒檔案（皆已提交於 `mod-main`）
- **錄影主腳本**：`tools/bot/record_youtube_clip.py`
- **v3 意圖＋多巴胺機器人核心**：`tools/bot/utility_bt_bot.js`
- **已編譯完成的 FreeCamRecord CLI**：`C:\Git\FreeCamRecord\bin\cli-ready\freecam.exe`（與同目錄 `FreeCamRecord.exe` 配對；`screens --json` 與 `windows --filter` 已驗證通過）
- **輸出目錄**：
  - 影片：`output/youtube-clips/shikamaru_yt_<timestamp>.mp4`
  - 同局復盤 LOG：`output/bot-logs/`（並更新 `output/bot-logs/index.jsonl`）

---

## 3. Codex 執行步驟（須於有實體互動桌面的本機環境執行）

### Step 1：錄製橫屏 16:9 或手機直屏 9:16 Shorts
```powershell
# 橫屏 16:9 YouTube 版
python tools/bot/record_youtube_clip.py --hero 30017 --start-rec 30 --climax-at 128 --die-around 150 --speed 2 --fps 60 --audio system

# 或：手機直屏 9:16 YouTube Shorts 版
python tools/bot/record_youtube_clip.py --hero 30017 --portrait --start-rec 30 --climax-at 128 --die-around 150 --speed 2 --fps 60 --audio system
```

### Step 2：錄製完成後的品質檢核（Codex 驗證清單）
1. **檔案與音軌檢查**：確認 `output/youtube-clips/*.mp4` 存在、檔案大小正常（60s @ 60FPS 通常 15–60 MB），且包含 H.264 影像與 AAC 音軌（未靜音、無黑屏）。
2. **畫面乾淨度**：確認視窗只擷取到遊戲客戶區（`--client-area`），沒有瀏覽器網址列、沒有 Bot 除錯面板（`setOverlay(false)`）。
3. **節奏與懸念檢核**：
   - 開場畫面時間約 `0:30`（已有影術與敵人互動）。
   - 陣亡時間落在 `2:25–2:38` 之間，且結尾有完整 `2.5s` 結算畫面。
   - 若 `--portrait` 直屏模式因 `.omx/digimon.html` 自動導向 `portrait.html` 導致標題變更或腳本重載，請於 `record_youtube_clip.py` 改為直接開啟 `/.omx/portrait.html?lang=zh-TW&hero=30017` 並於頁面載入後再注入 `BOT_JS` 與設定 `document.title`。
4. **若高潮陣亡太早或太晚的微調點**：
   - 太早死：把 `--climax-at` 從 `128` 調晚至 `136`。
   - 2:30 還死不掉：調整 `record_youtube_clip.py` 中 `t >= args.die_around + 2.0` 的伏擊怪潮參數（`dmg` / 數量）讓包圍更緊湊自然，不生硬扣血。
5. **更新 HTML 儀表板**：跑完後執行 `python tools/bot/build_html_report.py` 確認這局錄影的復盤 LOG 也同步出現在 `output/bot-logs/report.html`。

---

## 4. 約束提醒
- 嚴格保持零侵入遊戲本體（不修改 `js/` 或 `.omx/` 遊戲邏輯），所有錄影與機器人腳本維持在 `tools/bot/`，不影響公開 `gh-pages` 發布。
