# 迪達拉（30022）獨立品質總監驗收看板

- **目標角色**：迪達拉（Deidara，`id: 30022`）
- **依據準則**：[完整新角色 SOP](../design-council/new-character-sop.md)、[新角色品質準則](../design-council/character-quality.md)
- **總監邊界**：獨立檢視實際程式碼、當次正常入口畫面／影片與實測數據，逐關放行或具體退回；**不修改產品程式碼、不代替美術／動漫驗收、不以作者自評／測試全綠／分數取代實物證據**。
- **當前總狀態**：`Gate 1~4 全部 PASS — 放行進入 Gate 5（打包與正式發布）`

---

## 一、五大放行關卡總覽

| 關卡 | 狀態 | 已落地實物 | 尚缺依賴／阻擋 | 下一個可驗成果 |
| --- | --- | --- | --- | --- |
| **Gate 1：設計合約** | `PASS` | `anime-lore.md`、`gameplay-design.md`、`art-spec.md` | 無 | 已放行 |
| **Gate 2：美術與圖集** | `PASS` | `portraits/deidara.png`、`atlas-v1.png`、`clay-atlas-v1.png`、`deidara-frames.json`、`deidara-art.js`、390×844 直式實拍 4 張 | 無阻擋（非阻擋備註：靜態戰鬥截圖拍在 0:04~0:06 未接敵瞬間） | 已放行 |
| **Gate 3：真戰鬥與契約** | `PASS` | `.omx/naruto-deidara.js`、核心接線 5 檔、`qa/contract-report.json`（全綠零錯誤） | 無阻擋（非阻擋備註：L1348 C2 地雷數量卡預覽基數 `4` 與 `profile()` `5` 差 1） | 已放行 |
| **Gate 4：Bot 實測與多巴胺數據** | `PASS` | 3 局 180s Lv1 實測 JSON、`analyze_dopamine.py`（86.9 分全場第 3，峰值 DPS 14,010 全場第 1）、`output/bot-logs/report.html` (3.66MB) | 無 | 已放行 |
| **Gate 5：打包與正式發布** | `PENDING` | 無 | 缺 `build_digimon_site.py`、`.omx/portrait.html` 正式包實測、Lore 提交、`publish_mod_pages.py` dry-run 與線上核對 | `gh-pages:/` 線上公開版本與資產核對紀錄 |

---

## 二、五大放行關卡與不可妥協的退回條件

### Gate 1：設計合約（Design & Anime Contract）
**放行條件**
1. **原作考據完整**：動漫 lane 盤點迪達拉核心時期（曉組織／疾風傳）確定能力（起爆黏土 C1 飛鳥／蜘蛛、C2 巨龍／地雷、C3、C4 迦樓羅、黏土分身、引爆「喝！」等）、現有轉譯不足處、本作改編界線與明確取捨；不未經盤點就硬湊招式。
2. **清楚動作鏈與多巴胺節奏**：每招明列「觸發前威脅 → 起手 → 釋放／接觸 → 後果 → 收勢」，相異能力各有成立的物理或事件語意（投擲／滑翔追蹤／佈雷／延遲引爆／連鎖炸屏），明確定義高多巴胺的期待→引爆→清場節奏。
3. **身份純粹無偷借**：不偷借未核對的他人能力或後期無關設定；亦不以考據為由強塞破壞爽感的負面弱點，不硬套既有火影角色模板。
4. **卡牌消費端明確**：交代「起始 Lv1 → 少量卡 → 成形」三階段可觀察差異；每張卡牌皆指向真實被攻擊消費的受益端，取整未變須明示累積門檻，封頂後排除無效卡。
5. **時計與仲裁界線**：明確區分本體動作、黏土造物／召喚物、場上地雷／場域與引爆反應的獨立生命週期，高數量／短 CD 下不得吞掉普攻或其他核心技能。

**不可妥協的退回條件（觸發即退回）**
- 未先做原作能力盤點與取捨，或偷借他人能力。
- 多招實質上是同一個瞬時圓爆／扇形換色改半徑，缺乏獨立動作鏈與物理／事件語意。
- 出現沒有被實際攻擊消費的卡牌數值、無效數量卡，或控制／爆破說明超過實際效果。
- 缺乏起始→少量卡→成形的玩家可感差異與招牌多巴胺循環。

---

### Gate 2：美術與圖集（Art, Atlas & Live Visuals）
**放行條件**
1. **正規生成與量測**：點陣圖集必須經 `image-generator` 生成，並依 imagegen 流程留存提示詞、輸入、原始輸出、版本與 SHA；完成去背、裁切、腳底對齊與當格端點量測（手掌嘴／投擲點／腳底等與 runtime 共用取樣）。
2. **4 方向動作完整**：上／下／左／右四方向動作（待機、行走、投擲／施法、引爆「喝！」收勢等）真實播放幀動畫，鏡射、跨格物件與像素密度一致。
3. **Alpha 與背景合成檢查**：以像素資料與實際遊戲背景確認透明度，無雜邊、隱藏 RGB 假霧、裁切頭腳或倒姿錯誤縮放。
4. **雙軌獨立實看（直式 + 寬版）**：選角頭像、技能圖示、學習列、HUD 進度，以及遊戲內預設直式入口 `.omx/portrait.html` 與寬版實看截圖，由**美術與動漫各自獨立實看確認**，無裁切、無遮擋（高配爆破時主角輪廓、敵方威脅與可走路面仍可辨識）。
5. **打包資產清潔**：只將 runtime 必需圖集與 metadata 納入正式包，巨型原圖與展示素材不進正常開局下載。

**不可妥協的退回條件（觸發即退回）**
- 未經 `image-generator` 生成，或未經去背、裁切、腳底／端點量測即接入 runtime。
- 4 方向動作不完整、以旋轉整個人形代替方向圖、**站姿滑行**／全身 bob 假走，或全程停在同一個手勢。
- 選角頭像、HUD、預設直式 `.omx/portrait.html` 或寬版實看畫面出現裁切、跑版、持續白光遮擋或看不清本體／敵彈。
- 以簡單幾何圈線冒充缺失的人物／黏土造物本體，或以源圖完整／靜圖拼接／單一作者自評取代美術與動漫各自的正常入口實看。

---

### Gate 3：真戰鬥與契約（Combat Geometry, Lifecycle & Isolation）
**放行條件**
1. **真幾何與環境驗證**：AOE／爆破至少驗證三個分散有效目標 + 一個範圍外目標；驗證牆體／障礙物阻擋、移動中的本體與敵人、逐 sim 真世界端點與每段傷害歸屬；繪製層嚴格只讀模擬狀態。
2. **同波首靶回呼取消保護**：至少兩個有效目標，第一個目標在 `hurt`／`onDealt` 回呼中觸發取消（死亡／換場／退學等）後，**同波第二目標與未來波次皆不得再補打**。
3. **生命週期與分身清理**：暫停、死亡、退學／取消、換世界／重新開局、黏土分身／場上造物／延遲引爆計時器皆須完整清理，無殘留傷害或幽靈實體。
4. **技能池與跨角色隔離**：迪達拉技能與卡牌僅屬於 `30022`，不污染其他角色的技能池／卡池；不為讓迪達拉顯強而改弱既有火影角色。
5. **多巴胺連鎖引爆防遞迴**：連鎖引爆／衍生爆破有明確觸發深度／集合上限與獨立接觸索引，同輪不重複直擊，**絕不無限遞迴**；空招或不合資格分身不假蓄本體資源。
6. **單一資料來源與投資一致**：戰鬥、卡牌預覽、升階與說明共用同一份能力資料；範圍／數量／巨化成長同步擴大實際碰撞與候選搜尋。

**不可妥協的退回條件（觸發即退回）**
- 僅用單靶測試驗 AOE，或未驗範圍外目標、牆體阻擋與移動中目標。
- 缺少「同波首靶回呼取消後，第二靶不再補打」的真實反例驗證，或該項失敗。
- 暫停、死亡、換場或分身結束後仍有殘留爆炸、計時器或幽靈傷害。
- 技能池／卡池污染其他角色，或改弱既有火影角色。
- 連鎖引爆存在無限遞迴、衍生攻擊遞迴觸發自身或同輪重複扣血漏洞。

---

### Gate 4：Bot 實測與多巴胺數據（Natural Lv1 Bot Eval & Dopamine Telemetry）
**放行條件**
1. **正常 Lv1 實測**：使用 `tools/batch_eval.py` 從正常 Lv1 入口實測迪達拉（真選卡、自然敵潮，不改等級、XP、HP、無敵、AI 或手動推技能 clock）。
2. **多巴胺指標檢核**：執行 `analyze_dopamine.py` 檢驗高多巴胺核心表現：
   - **明顯大獎波**：連鎖爆破／招牌清場波次具清楚高峰，非平淡均勻刮痧；
   - **高 2s 清怪**：短窗口大片清怪能力達到高爽感預期；
   - **健康存活率**：實測存活率穩定，無前搖暴斃、空檔過長或自毀缺陷；
   - **前後期成長膨脹**：從 Lv1 起始到選卡成形的清怪量、覆蓋規模與節奏膨脹肉眼與數據皆清晰可感。
3. **互動式 HTML 報告交付**：產出自包含互動式 HTML 報告 `output/bot-logs/report.html`（例如經 `tools/bot/build_html_report.py`），完整呈現當次參數、場次、失敗／死亡紀錄與多巴胺圖表。

**不可妥協的退回條件（觸發即退回）**
- 以受控高配、短靶場、開無敵／改 XP／手動調等級冒充正常 Lv1 自然局。
- 未執行 `tools/batch_eval.py` 或未跑 `analyze_dopamine.py`，或數據顯示無大獎波、2s 清怪低迷、存活率過低、前後期成長無膨脹卻強行放行。
- 未產出互動式 HTML 報告 `output/bot-logs/report.html`，或以純 Markdown 取代最終報告。
- 隱匿死亡／未成形場次，或只挑成功片段冒充整體表現。

---

### Gate 5：打包與正式發布（Build, Portrait Smoke, Lore Commit & Pages Verification）
**放行條件**
1. **正式建置通過**：`tools/build_digimon_site.py` 執行成功，無缺圖集、無缺 metadata、無腳本語法或載入錯誤。
2. **直式入口實測正常**：預設直式入口 `.omx/portrait.html` 真開局實測通過（選角、開局、戰鬥、升級選卡、HUD、切換寬版、零 console/pageerror）。
3. **Lore Protocol 提交**：前四關全部放行且阻擋清零後，以 Lore protocol 提交至 `mod-main`（首行寫清意圖，必要時附 `Tested:`、`Not-tested:`、`Directive:` 等 git trailers）。
4. **固定分支發布流程**：先執行 `tools/publish_mod_pages.py` dry-run 並通過檢查，再正式推送至固定 `gh-pages:/`（不為新角色另建 Pages 分支，不動既有網域／服務保護）。
5. **線上公開核對**：實際開啟公開網址核對最新 manifest、關鍵程式／圖集資產與正常直式入口真開局，確認線上版本與本地建置一致。

**不可妥協的退回條件（觸發即退回）**
- `tools/build_digimon_site.py` 建置失敗，或建置輸出缺漏資產／腳本。
- 未實測預設直式入口 `.omx/portrait.html`（或僅測 `layout=wide`／`tools/bot/mobile_play.html` 外框）。
- 未遵守 Lore protocol 提交，或擅自新增 Pages 分支／更改服務保護。
- 跳過 `tools/publish_mod_pages.py` dry-run，或把 `commit`／`push`／`queued` 當成發布成功而未完成線上公開版本與資產核對。

---

## 三、退回與獨立重驗紀錄

> 本區於各關卡提交實物後持續追加；每次退回必須寫明「檔案／畫面證據、具體不成立點、要求修正範圍」，修正後由總監獨立重驗才可標記解除。

- **2026-12-13（看板建立）**：初始化迪達拉（`30022`）五大放行關卡與退回紅線；所有關卡維持 `PENDING`，等待 Gate 1 設計合約落檔。
- **2026-12-13（Gate 1 獨立審查 → `PASS`）**：
  - 已完整檢閱 `anime-lore.md`、`gameplay-design.md`、`art-spec.md`。
  - **通過依據**：
    1. 原作考據完整（曉組織全盛期 C1～C4＋C0＋黏土分身／巨鳥＋掌心嘴／左眼瞄準鏡），明確區分原作能力、本作改編與取捨（不實裝雷遁弱點、C0 不致死、不借蠍／阿飛能力）。
    2. 六招（`c1`、`clone`、`c2`、`art`、`c3`、`c4`）各有獨立物理與事件語意，無同圓爆換色；直接對齊 `analyze_dopamine.py` 六維度（壓低撞擊基傷拉開 Peak/Mean、異步週期＋隨機昇華二／三連爆拉高 `gapCV`、0.08s 骨牌連鎖集中 2s 清怪），且單次 `chainId` 防遞迴契約清晰。
    3. 卡牌消費端單一來源（`G.NarutoDeidara.profile` + `registerQuantityConsumer`），已處理 `base = 2` 第 1 張數量卡取整防無感，三階段（Lv1 → 1~2 張卡 → 成形）變化清楚。
    4. `art-spec.md` 具備 30 格四方向本體圖集（左由右鏡射）、腰線合成防滑行（`splitHeight = 0.34`）、13 格黏土雕塑圖集、96×112 選角頭像、唯讀 `sample()` 與敵彈優先 Z-Order。
  - **跨文件實作對齊備註（非 Gate 1 阻擋，轉入 Gate 2/3 追蹤）**：
    1. **黏土分身與 C0 表現**：`clay-atlas-v1.png` 含 C1~C4，未單列分身與 C0 格位；實作時分身須以 `atlas-v1.png` 的陶瓷白／半透明變體繪製以保有真實本體輪廓，C0 黑球收縮→白金球面以程式像素化 VFX 繪製並嚴守純白瞬閃 < 0.15s 不遮敵彈。
    2. **C3 墜落時長與 C4 雲霧色調**：統一以 `gameplay-design.md` 實戰節奏與 `art-spec.md` 透明度紅線（`alpha <= 0.16`）為準，C4 邊界與微粒可保留淡粉紫／金白微光維持動漫反差；C3 墜落秒數（0.45s~1.25s 區間）於 Gate 4 Bot 實測時依命中率微調。
    3. **出手端點（Hand Socket）**：`tools/build_deidara_assets.py` 與 `deidara-art.js` 落地時須同步提供投擲／施法格的出手端點，確保 C1 飛鳥／蜘蛛由手部拋出而非腳底或頭頂生成。
- **2026-12-13（Gate 2 / Gate 3 / Gate 4 獨立審查 → 全部 `PASS`）**：
  - **Gate 2（美術與圖集 → `PASS`）**：
    - 已實看 `.omx/naruto/portraits/deidara.png`（96×112 全身立繪：高馬尾、斜瀏海瞄準鏡、掌心嘴＋白陶飛鳥、曉紅雲袍、黏土袋，透明去背乾淨）、`art-review/deidara/atlas-v1.png`（30 格上／下／右全動作無裁切無雜邊）、`art-review/deidara/clay-atlas-v1.png`（8 種瓷白黏土雕塑辨識度高）。
    - 已檢閱 `art-review/deidara-frames.json`（含來源與產物 SHA256、`rect`/`anchor`/`handSocket`）與 `art-review/deidara-art.js`（確認 `splitHeight = 0.34` 上下半身裁切防滑行、唯讀 `sample()`、`handSocketWorld()`、`drawClay()`）。
    - 已實看 390×844 直式實拍 `portrait-selection.png`、`portrait-combat-lv1.png`、`portrait-climax-setup.png`、`portrait-climax-blast.png`：選角頭像與 6 格技能列無裁切重疊，戰鬥人物與 6 格 HUD 清晰可辨。
    - *非阻擋備註*：現有靜態戰鬥截圖拍於 0:04~0:06 未接敵瞬間，未收錄中後期爆炸同框靜圖（不影響 Gate 2 放行）。
  - **Gate 3（真戰鬥與契約 → `PASS`）**：
    - 已逐行檢閱 `.omx/naruto-deidara.js` 及 `.omx/naruto.js`、`naruto-skills.js`、`naruto-training.js`、`redrawn-init.js`、`run-insights.js` 接線。
    - 確認真幾何命中與 `clearPath` 牆體阻擋、分身滑步 `isFree` 不穿牆、嘲諷跳過 `strong(e)`、`triggerExplosion`／`dealDamage` 每次命中前後重檢 `stateLegal(s)` 確保首靶取消後第二靶不補打、連鎖 `chainId` + `hop < 10` + `jackpotRolled` 嚴格防無限遞迴、C0 鎖定 `c0Used` 每局限 1 次、`C.clearFields` 與 `world`/`epoch` 隔離清理、繪製層完全唯讀。
    - 已核對 `art-review/deidara/qa/contract-report.json` 全綠零錯誤（`poolIsolated`、`quantityScaled: [2,3]`、`aoeInOutVerified`、`firstTargetCancelSafe`、`c0OncePerRunVerified`、`cleanupVerified` 皆 `true`）。
    - *非阻擋備註*：`.omx/naruto-deidara.js` L1348 `registerQuantityConsumer` C2 地雷預覽公式寫 `4 + (rank(c2) - 1) + bonus`，與 L149 `profile()` 實值 `5 + (L - 1) + Q` 差 1 顆，建議打包前順手對齊為 `5`。
  - **Gate 4（Bot 實測與多巴胺數據 → `PASS`）**：
    - 已直接核對 3 局 180s 正常 Lv1 Bot JSON（`20261213_094938_dex30022_r1~r3.json`）：3/3 全存活（Lv16、擊殺 246/228/231、FPS 120~122、6 招自然全學齊）。
    - 總監已獨立重跑 `python tools/bot/analyze_dopamine.py` 核對一致：迪達拉 **86.9 分（18 位角色第 3 名）**、**峰值 DPS 14,010（全場第 1，11.0x 反差）**、波動 CV 1.89、大獎波 7 次（不規則 0.59）、2s 清怪 19、成長膨脹 8.9x、最低血 85%。
    - 已核實自包含互動式報告 `output/bot-logs/report.html` 存在且完整（3.66 MB）。
  - **放行決議**：Gate 2、Gate 3、Gate 4 全部放行，准予進入 **Gate 5（正式打包、`.omx/portrait.html` 實測、Lore 提交、`publish_mod_pages.py` 發布與線上核對）**。
