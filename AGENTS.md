# PokéSurvivor 專案 agent 接點

本檔補充工作區既有 OMX 操作規則。依使用者當次範圍執行，保留無關改動；發布依當次授權。

## 修改版主線與固定發布

- 本修改版正式主線為 `mod-main`；原作者的 `upstream/main` 僅作獨立參照，不把它當作本修改版的整併目標。
- 本遊戲預設為直式手機版：正式直式入口為 `.omx/portrait.html`（`.omx/digimon.html` 亦透過 `.omx/desktop-portrait.js` 自動重導向至此，內含「切換寬版」按鈕）。以後提供試玩連結與畫面驗收一律預設使用 `.omx/portrait.html`，不要預設加 `layout=wide`，也不要改用 `tools/bot/mobile_play.html` 外框。
- GitHub Pages 固定使用 `gh-pages:/`。保留倉庫名稱、原網址、HTTPS與既有網域／服務保護；不要再為每個角色建立新的Pages發布分支或來回切換來源。
- 從乾淨的 `mod-main` 來源建置，使用 `tools/publish_mod_pages.py` 準備／發布固定分支。先執行dry-run與必要檢查；發布後核對公開manifest、資產及正常入口。Actions失效時可本機走同一工具，不更動保護來繞過。
- 每次正式發布使用release tag回溯；舊分支已封存在 `archive/2026-11-17/*`。清理分支前仍須確認沒有新commit或工作樹資料，不能直接刪除舊研究／QA／錄影目錄。

## 角色設計與改善

先讀 [現有設計 agent 入口](art-review/design-council/charter.md)，按任務載入企劃、美術、動漫的職責指引。**完整新增、生成或整體重做角色，預設自動執行 [完整角色 SOP](art-review/design-council/new-character-sop.md)**：主代理總控、獨立品質總監、原生多 agent 有界分工，內部反覆修到完整候選，不等使用者提醒。美術與動漫各自實看正常入口，不能互相代替驗收；單點修圖／bug／單招調整保持相關範圍的輕量流程。

完整新角色的可重用經驗在 [角色品質準則](art-review/design-council/character-quality.md)；技能入口為 `.codex/skills/naruto-survivor-skills/SKILL.md`，同樣適用本專案其他跨界作品。先讀對應任務段落，不套舊角色數值或跑完整無關流程。

使用者精心調整的**現行火影角色實作**是手感基準。先查當前程式、載入覆寫和當次正常入口畫面，再引用舊企劃或歷史驗收。對照相關角色的普攻空檔、追身與接觸、群攻規模、成長卡連動、變身高潮及玩家撤退意圖；不要把技能數、數值、鏡頭或操作模式硬套給其他角色。

新角色已有的連動先查證，不能把重新提議現有功能稱為改善。不為了讓新角色達標而改弱既有火影角色。修改需交代玩家能感受到的差異與保留短板；程式／畫面證據、自動化驗證和玩家主觀樂趣分開報告。

使用者要求「誇張爽感」時，優先做出真實多段攻擊、大片清怪與幾張成長卡就看得出的火力變化；允許刻意大幅強化規模與輸出。不以保留舊傷害、射程、CD或硬加弱點作為預設限制，也不能只修命中、縮等待就宣稱爽感完成。保留原作辨識、玩家輪廓和可承受效能，不等於保守壓小招式。

## 驗證與交付

依變更核對真正命中、移動中的本體／敵人、障礙與生命週期，以及正常入口的桌機／手機畫面。配裝比較使用相同成本和遭遇；試招等級不代表自然成長。涉及美術修改時依視覺驗收流程保存證據，不用自評分數取代具體問題。

完整角色還須從正常Lv1、真選卡玩到招牌成形與完整核心循環；有變身／高潮則驗完整窗口及收束。受控高配、短靶場、測試全綠不能代替。總監未解的實際阻擋不可用舊通過結論蓋掉。已有有效發布授權即直接提交／部署／線上核對，不重複問確認；先查當前遠端來源，push／queued不算發布成功，部署決策可參考 [現行發布記錄](art-review/madara/publishing-v2.md)但不得硬套舊分支／hash。SOP不自動授權其他任務發文或變更服務保護。

無新增依賴，除非使用者明確要求。凡涉及 BOT 實況遊玩、單場錄影或強度／多巴胺評估，先讀 [BOT 操作 Skill](.agents/skills/pokesurvivor-bot/SKILL.md)（嚴禁用瀏覽器代理手動按鍵假裝 BOT，實況一律透過 `serve_live.py` 注入 `utility_bt_bot.js` 並驗證 `HAS_BOT_SCRIPT: True` 後保留分頁以 0 Token 運行）。所有評估、統計與復盤報告一律產出為自包含互動式 HTML 報告（例如透過 `tools/bot/build_html_report.py` 產出至 `output/bot-logs/report.html`），不以純 Markdown 取代最終報告交付。提交遵守使用者的 Lore protocol：首行說明意圖，必要時用 `Tested:`、`Not-tested:`、`Directive:` 等 git trailers 記錄決策和驗證限制。
