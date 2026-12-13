# 迪達拉（`30022`）點陣美術與動畫架構規格書

> 角色定位：疾風傳・曉組織・起爆黏土爆破藝術家（`dex: 30022`, `slug: 'deidara'`）
> 架構基準：沿用鹿丸（`30017`）的 `art-review/shikamaru-art.js`、`art-review/shikamaru-frames.json` 與 `tools/build_shikamaru_assets.py` 單一固定比例點陣管線，並結合現行選角頭像預覽機制（`.omx/naruto/portraits/*.png`）。
> 視窗基準：直式手機正式入口 `.omx/portrait.html`（360px / 390px 寬度優先驗證，兼顧寬版）。

---

## 1. 角色視覺基準與輪廓辨識

在正常戰鬥尺寸（`height = 64 * scale`，約 64px 高）與 360px 直式手機畫面下，迪達拉必須不依賴臉部微細線條即可瞬間辨識：

| 辨識要素 | 設計規格 | 縮放至 64px 下的視覺錨點 |
| --- | --- | --- |
| **金色長髮與高馬尾** | 亮金黃（`#F4D35E` / 陰影 `#C6972C`），頭頂紮起高揚馬尾辮、身後垂髮，正面左側斜長瀏海遮住左眼（配偵測單眼鏡片反光點）。 | 頭頂高馬尾在所有方向與動作中均為最高辨識剪影；跑動與結印時向後/側方擺動。 |
| **曉組織黑底紅雲長袍** | 高立領黑袍（`#1C1E26` / 亮面 `#323644`），胸前與下擺點綴高飽和紅雲（`#D9383A` 配白細邊），避免黑袍糊成單一黑塊。 | 紅雲與高立領建立曉組織陣營身份；腰間兩側配米色圓鼓黏土忍具袋（`#D8C8A8`）作為視覺腰線。 |
| **掌心嘴與起爆黏土** | 施術時雙手/單手掌心可見粉紅裂口點綴與高對比純白黏土塊（`#F7F5EE` 配冷灰陰影 `#B8BDC9`）。 | 揉黏土（`mould`）與投擲（`throw*`）的手部白色黏土團必須達 5–8px 以上，讓玩家清楚讀到「正在捏黏土→投出」。 |
| **單手未印「喝！」** | 引爆動作以單手豎起食指與中指（未印 / 爆印）舉至胸前/臉側，另一手微張壓低平衡重心，配合張口吶喊表情。 | 動作剪影明顯區別於投擲（雙臂大弧揮出）與揉黏土（雙手收於腹前/腰袋側）。 |
| **方向與鏡射策略** | 實繪 **下（front）、上（back）、右（side）** 三視角；**左（left）由右（side）水平鏡射**。 | 正面格嚴格維持「左眼瀏海遮蔽、右眼露出」的原作不對稱；側面鏡射屬本專案標準規範（同鹿丸）。 |

---

## 2. 本體點陣圖集與 Metadata 規格

### 2.1 圖集與打包規格

- **輸出圖集**：`art-review/deidara/atlas-v1.png`
- **Metadata**：`art-review/deidara-frames.json`
- **執行期繪製模組**：`art-review/deidara-art.js`（掛載為 `window.DeidaraArt` 與 `G.DeidaraArt`）
- **打包腳本**：`tools/build_deidara_assets.py`（參照 `tools/build_shikamaru_assets.py`，**僅做量測與重排，絕不由程式合成原畫**）
- **原稿來源**：
  - `art-review/deidara/source-v1.png`：24 格基礎動作原稿（4 列 × 6 欄，透明背景，以 `imagegen` 產出並經人工實看驗收）。
  - `art-review/deidara/source-v2-throw.png`：6 格正/背面投擲補充原稿（2 列 × 3 欄，透明背景）。
- **單格尺寸與錨點**（與鹿丸完全一致）：
  - 畫布總尺寸：`768 × 520`（6 欄 × 5 列，共 30 格）
  - 單格 `rect`：`128 × 104`
  - 基準人物高度：`bodyHeight = 92`
  - 腳底中心錨點：`anchor = [64, 100]`（底部保留 4px 緩衝，避免鞋底或長袍下擺裁切）
  - 縮放方式：以 `frontIdle` 連通分量實際像素高度 `refHeight` 計算單一固定比例 `scale = 92 / refHeight`，全格使用 `Image.Resampling.NEAREST` 縮放，禁止混用雙線性平滑導致邊緣發糊。

### 2.2 30 格動作表（Row 0 ~ Row 4）

| Index | Row, Col | Frame Key | 視角 | 動作語意與關鍵姿勢細節 |
| --- | --- | --- | --- | --- |
| 0 | (0, 0) | `frontIdle` | 下 (front) | 自然站姿，雙手輕垂於腰間黏土袋旁，高馬尾微揚，紅雲清晰。 |
| 1 | (0, 1) | `backIdle` | 上 (back) | 背面站姿，長金髮與高馬尾清晰，背後大片紅雲與兩側黏土袋可見。 |
| 2 | (0, 2) | `idle` | 右 (side) | 側面 3/4 站姿面向右，手微舉展示掌心白黏土，馬尾向後垂。 |
| 3 | (0, 3) | `frontRun1` | 下 (front) | 正面奔跑步 1：左腳前踏、右臂前擺，長袍下擺開衩露出忍鞋與護腿。 |
| 4 | (0, 4) | `frontRun2` | 下 (front) | 正面奔跑步 2：右腳前踏、左臂前擺，馬尾反向微甩。 |
| 5 | (0, 5) | `backRun1` | 上 (back) | 背面奔跑步 1：左腳蹬地、長袍下擺飄起，長髮微揚。 |
| 6 | (1, 0) | `backRun2` | 上 (back) | 背面奔跑步 2：右腳蹬地、長袍下擺反向飄起。 |
| 7 | (1, 1) | `run1` | 右 (side) | 側面忍者前傾奔跑步 1：右腳跨前、長袍後揚，馬尾平拉。 |
| 8 | (1, 2) | `run2` | 右 (side) | 側面忍者前傾奔跑步 2：左腳跨前、重心交替。 |
| 9 | (1, 3) | `frontMould` | 下 (front) | 正面揉黏土：雙手合於腹前/腰袋旁揉捏發亮白黏土球，上身微挺（**不可深蹲**，配合移動合成）。 |
| 10 | (1, 4) | `frontKatsu` | 下 (front) | 正面引爆「喝！」：右手立單手未印於胸前偏右，左手微張壓低，馬尾與衣領微震。 |
| 11 | (1, 5) | `frontSummon` | 下 (front) | 正面大招解放（C2/C3/C4）：雙臂向兩側展開高舉，釋放大量白色黏土團。 |
| 12 | (2, 0) | `backMould` | 上 (back) | 背面揉黏土：雙肘微張收於身前揉捏，肩部微聳。 |
| 13 | (2, 1) | `backKatsu` | 上 (back) | 背面引爆「喝！」：右手斜舉過肩立起未印（確保背面也讀得出結印手勢）。 |
| 14 | (2, 2) | `backSummon` | 上 (back) | 背面大招解放：雙臂大幅張開、長袍下擺與金髮氣流吹拂。 |
| 15 | (2, 3) | `mould` | 右 (side) | 側面揉黏土：雙手於身前揉搓白黏土球，掌心嘴輪廓略顯。 |
| 16 | (2, 4) | `katsu` | 右 (side) | 側面引爆「喝！」：單手高舉未印指向前方，身體微後仰帶出傲慢藝術家神態。 |
| 17 | (2, 5) | `summon` | 右 (side) | 側面大招解放：雙手向前/上方大張拋出巨量黏土，重心前壓。 |
| 18 | (3, 0) | `throwPrepare` | 右 (side) | 側面投擲蓄力：右手持白黏土向後拉弓，左手前指瞄準。 |
| 19 | (3, 1) | `throwRelease` | 右 (side) | 側面投擲出手：右手大幅向前揮甩放出起爆黏土，軀幹扭轉明顯。 |
| 20 | (3, 2) | `throwRecover` | 右 (side) | 側面投擲收勢：右臂順勢下揮收尾，重心回正。 |
| 21 | (3, 3) | `hurt` | 右 (side) | 受擊後仰：軀幹後折、護額與高馬尾甩動、雙臂微舉格擋。 |
| 22 | (3, 4) | `exhausted` | 右 (side) | 倒下過渡：單膝跪地撐手喘息，長袍垂地。 |
| 23 | (3, 5) | `faint` | 右 (side) | 戰敗倒地：側臥地面，金髮散落，黏土袋微傾。 |
| 24 | (4, 0) | `frontThrowPrepare` | 下 (front) | 正面投擲蓄力：右手舉白黏土於耳側後引，肩線斜轉。 |
| 25 | (4, 1) | `frontThrowRelease` | 下 (front) | 正面投擲出手：右手向畫面下方/前側大步甩出。 |
| 26 | (4, 2) | `frontThrowRecover` | 下 (front) | 正面投擲收勢：手臂下放回位，保持站立重心。 |
| 27 | (4, 3) | `backThrowPrepare` | 上 (back) | 背面投擲蓄力：右手向後上舉起白黏土。 |
| 28 | (4, 4) | `backThrowRelease` | 上 (back) | 背面投擲出手：右手向前上方甩出，肩背扭轉。 |
| 29 | (4, 5) | `backThrowRecover` | 上 (back) | 背面投擲收勢：手臂回落，準備銜接下一步動作。 |

### 2.3 移動中上下半身合成（Composite）防滑行規範

沿用 `shikamaru-art.js` 的核心無滑行架構，並針對迪達拉的**曉組織長袍**做專門幾何約定：

1. **腰線切分高度（`splitHeight = 0.34`）**：
   - 鹿丸穿著緊身褲裝，使用 `splitHeight = 0.30`；迪達拉穿著曉組織長袍，若切在過低的膝蓋處容易因袍襬擺動產生斷層。
   - 規定所有非倒地格在 `y = anchorY - round(bodyHeight * 0.34)`（約距腳底 `31px`，對應兩側黏土忍具袋下緣、黑袍開衩起點）維持**一致的黑袍腰寬（約 24–28px）與深黑底色**。
   - 繪製時在同一座標空間先以 `waist = y - height * 0.34` 與 `overlap = height / 128`（1px 重疊消除半透明縫）裁切繪製下半身 `lowerFrame`（永遠採用移動方向 `movementDirection` 的 `*Run1`/`*Run2`，由 `actor.anim` 原生走路時鐘驅動），再裁切繪製上半身（採用瞄準方向 `aim` 的 `mould` / `throw*` / `katsu` / `summon`）。
2. **上半身觸發條件（`activeUpper`）**：
   - 當 `pose.moving === true` 且 `state` 不在 `['walk', 'move', 'hurt', 'faint', 'death']`，且 `pose.phase` 為 `mould`、`throw-prepare`、`throw-release`、`throw-recover`、`katsu`、`summon` 時啟用 `composite = true`。
   - 禁止在移動中播放深蹲或低重心動作；所有施術格均保持直立軀幹高度，確保上半身接上跑步下半身時比例自然不浮空。
3. **唯讀取樣契約（Read-Only Pose Selector）**：
   - `DeidaraArt.sample(state, time, dir, pose)` 嚴禁維護內部冷卻或傷害計時器，全部時間軸（`pose.age`, `pose.phase`, `pose.phaseAge`, `pose.phaseDuration`, `pose.aim`, `pose.moving`, `pose.walkTime`）由戰鬥模組 `G.NarutoDeidara` 擁有。
   - 載入完成時同步生成全白離屏 `whites.body` Canvas，供 `options.flash` 以 `globalAlpha *= 0.55` 繪製受擊閃白。

### 2.4 `art-review/deidara-frames.json` Schema

```json
{
  "version": 1,
  "dex": 30022,
  "provenance": "Original imagegen artwork; 30 measured Deidara body poses + clay sculpture sheet packed at fixed scale. Left uses side mirror.",
  "sourceSha256": "<sha256 of source-v1.png>",
  "supplementSha256": "<sha256 of source-v2-throw.png>",
  "claySourceSha256": "<sha256 of clay-source-v1.png>",
  "sheets": {
    "body": {
      "source": "deidara/atlas-v1.png",
      "bodyHeight": 92,
      "splitHeight": 0.34,
      "sha256": "<sha256 of atlas-v1.png>",
      "frames": {
        "frontIdle": {
          "rect": [0, 0, 128, 104],
          "anchor": [64, 100],
          "bodyHeight": 92,
          "sourceRect": [0, 0, 0, 0],
          "visibleHeight": 92
        }
      }
    },
    "clay": {
      "source": "deidara/clay-atlas-v1.png",
      "sha256": "<sha256 of clay-atlas-v1.png>",
      "frames": {
        "c1Spider1": { "rect": [0, 0, 64, 64], "anchor": [32, 54], "baseHeight": 32 },
        "c1Spider2": { "rect": [64, 0, 64, 64], "anchor": [32, 54], "baseHeight": 32 },
        "c1Bird1":   { "rect": [128, 0, 64, 64], "anchor": [32, 36], "baseHeight": 34 },
        "c1Bird2":   { "rect": [192, 0, 64, 64], "anchor": [32, 36], "baseHeight": 34 },
        "c2Mine":    { "rect": [256, 0, 64, 64], "anchor": [32, 46], "baseHeight": 28 },
        "c2Missile": { "rect": [320, 0, 64, 64], "anchor": [32, 32], "baseHeight": 40 },
        "c2Dragon1": { "rect": [0, 64, 160, 128], "anchor": [80, 96], "baseHeight": 96 },
        "c2Dragon2": { "rect": [160, 64, 160, 128], "anchor": [80, 96], "baseHeight": 96 },
        "c2DragonSpit": { "rect": [320, 64, 160, 128], "anchor": [80, 96], "baseHeight": 96 },
        "c3Fall":    { "rect": [0, 192, 128, 128], "anchor": [64, 108], "baseHeight": 96 },
        "c3Swell":   { "rect": [128, 192, 128, 128], "anchor": [64, 110], "baseHeight": 106 },
        "c4Statue":  { "rect": [256, 192, 128, 160], "anchor": [64, 152], "baseHeight": 144 },
        "c4Rupture": { "rect": [384, 192, 128, 160], "anchor": [64, 152], "baseHeight": 144 }
      }
    }
  }
}
```

---

## 3. 選角頭像 `.omx/naruto/portraits/deidara.png` 規格

參照 `.omx/naruto.js`（L40 與 L157–L170）的 `pixel.preview` 渲染機制與現行 `pain.png` / `temari.png` / `kimimaro.png` 標準：

- **檔案路徑**：`.omx/naruto/portraits/deidara.png`
- **尺寸與格式**：`96 × 112` px，32-bit RGBA PNG，全透明背景，無外框、無文字、無底板陰影。
- **Metadata 綁定**（供 `.omx/naruto.js` 接線用）：
  - `preview: { source: '.omx/naruto/portraits/deidara.png', w: 96, h: 112, ax: 48, ay: 110 }`
  - 腳底對齊 `y = 110`（距底 2px 緩衝），頭頂馬尾最高點不超過 `y = 4`，左右保留至少 6px 邊距以免選角卡片縮放時裁切。
- **構圖與姿態**：
  - 全身正面微側 3/4 站姿（與同批火影頭像統一全身站立比例），右手微舉捏著一隻純白 C1 黏土小鳥或黏土球，左手立起半結印姿態，金髮高馬尾與紅雲黑袍對比鮮明。
  - 點陣風格與 `atlas-v1.png` 完全同色票、同描邊深度（深炭黑 `#181A22` 像素輪廓），在 `ctx.imageSmoothingEnabled = false` 下於 360px / 390px 直式選角格中不模糊、不雜訊。
- **載入策略**：
  - 在 `Animator.prototype.draw` 中，當 `ui && pixel.preview` 命中時直接繪製 `.omx/naruto/portraits/deidara.png`，不需等待完整 `atlas-v1.png` + `clay-atlas-v1.png` 下載即可於選角畫面即時呈現；選中進入戰鬥時才由 `.omx/redrawn-init.js` 按需載入 `G.DeidaraArt.load()`。

---

## 4. 實體化起爆黏土與爆破特效規格（點陣圖集 vs. 程式像素化 Canvas）

為兼顧「原作黏土雕塑的高辨識度」與「大規模連鎖爆破的 60fps 效能、精準碰撞範圍對齊」，明確拆分為兩層製作：

### 4.1 點陣圖集負責項目（`art-review/deidara/clay-atlas-v1.png`，畫布 `512 × 360`）

所有起爆黏土均採**陶瓷白主色（`#F6F4EC`）＋暖灰陰影（`#C9C4B8`）＋深炭描邊（`#232530`）**，與戰場草地/暗地及敵群形成極高明度對比；引爆前 `0.35s` 透過預建橘紅/純白閃光遮罩做高頻脈衝提示（`sin(t * 28)`）。

| 物件 | 圖集格位與幀數 | 遊戲內繪製尺寸 | 視覺重點與動畫行為 |
| --- | --- | --- | --- |
| **C1 黏土蜘蛛** | `c1Spider1`, `c1Spider2`（64×64, 2 幀） | 高 `24–30px` | 6 足短胖白陶蜘蛛，快節奏 10fps 交替爬行；貼地繪製獨立小橢圓暗影；靠近目標臨爆時微膨脹 1.18× 並橘紅閃爍。 |
| **C1 黏土飛鳥** | `c1Bird1`, `c1Bird2`（64×64, 2 幀） | 高 `26–32px` | 流線白陶飛鳥，雙翼上下振翅（依飛行角度旋轉朝向，向左翻轉防倒飛）；與地面投射陰影分離 `14–18px` 表達低空掠飛高度。 |
| **C2 黏土巨龍** | `c2Dragon1`, `c2Dragon2`, `c2DragonSpit`（160×128, 3 幀） | 高 `88–112px` | 招牌長頸多翼白龍，駐場或盤旋於戰場上空；待機 2 幀緩慢振翅＋上下浮動（`±4px`），吐出導彈時切換 `c2DragonSpit` 張口蓄光；地面投射大橢圓柔和陰影（與本體分離 `26–34px`）區分浮空層級，避免誤認地面障礙。 |
| **C2 翼龍導彈 & 地雷** | `c2Missile`（64×64, 1 幀）<br>`c2Mine`（64×64, 1 幀） | 導彈 `30–36px`<br>地雷 `22–26px` | 導彈具尖吻尾翼，隨飛行方向旋轉並拖曳程式白色像素煙尾；地雷為半埋地表的圓頂白陶球，中心帶呼吸感橘紅裂紋點，明確傳達「踩踏或引爆會炸」。 |
| **C3「十八番」巨型人形炸彈** | `c3Fall`, `c3Swell`（128×128, 2 幀） | 墜落 `76px` → 膨脹 `110px` | 經典無面張臂純白大陶偶。高空垂直下墜時以 `c3Fall` 從上方落向地面預告圈；著地後 0.25s 切 `c3Swell` 急劇鼓脹＋表面裂出橘金光縫，隨後觸發超大爆破。 |
| **C4「迦樓羅」巨型白色迪達拉像** | `c4Statue`, `c4Rupture`（128×160, 2 幀） | 高 `136–168px` | 巨大純白陶瓷迪達拉半身/全身像（高馬尾、張口造型清晰可辨）。召喚成形時自地面隆起（`c4Statue`），隨後鼓脹龜裂（`c4Rupture`）並爆散為全場覆蓋的微米雲霧，雕像本體在 `0.25s` 內像素化淡出，**不長期遮擋視野**。 |

### 4.2 程式幾何與像素化 Canvas 負責項目（由戰鬥/VFX 模組繪製，對齊真實命中幾何）

所有程式 VFX 嚴禁畫出超出真實傷害半徑的誤導性外光，也嚴禁在低畫質下隱藏合法攻擊範圍：

1. **多層次起爆火光與衝擊波（C1 / C2 / C3 通用，按真實 `radius` 等比縮放）**：
   - **Phase 1（0 ~ 0.06s，起爆閃白）**：核心純白硬邊圓（`0.65 * radius`）＋像素十字星芒，短暫 3 幀即退，絕不長時間全屏白屏遮蔽敵彈。
   - **Phase 2（0.06 ~ 0.26s，火球膨脹與真實範圍環）**：
     - 內部為 2–3 層交錯暖黃（`#FFF1A8`）與爆裂橘紅（`#FF6B2B`）像素感不規則圓團（以 `Math.round` 對齊 2px 像素網格繪製）。
     - **外緣合法範圍環**：在真實 `radius` 處繪製 `2–3px` 寬的亮琥珀/赤紅衝擊波圓環（隨進度擴張至 `1.0 * radius`），讓玩家與敵方命中判定 100% 一致。
   - **Phase 3（0.26 ~ 0.60s，像素煙塵與地面焦痕）**：深灰/炭黑像素塊煙團向上飄散（快速降透明度至 `0.35` 以下避免遮敵彈），地面留下短暫半透明焦黑裂紋印記（C3 留存較久）。
2. **C2 地雷覆蓋與連鎖引爆視覺**：
   - 地雷周圍以低透明度虛線像素環（`rgba(255, 140, 60, 0.28)`）標示真實觸發/爆炸半徑；多顆地雷連鎖引爆時，在相鄰爆點之間繪製 `0.18s` 橘金衝擊連接弧，清楚表達「連鎖起爆」收益。
3. **C4 迦樓羅微米雲霧（Microscopic Bomb Cloud）**：
   - 覆蓋範圍以真實傷害區半徑繪製：底層極淡暖白霧氣（`alpha <= 0.16`，絕不泛白蓋掉敵彈），外圍以清晰虛線/微閃金白邊界環標示生效範圍，內部飄浮細小閃爍白金微粒。
   - **命中反饋**：處於微米雲霧內持續扣血的敵人，疊加短暫「灰白化閃爍＋細小像素碎片剝落」效果，直觀還原「細胞層級分解」。
4. **「喝！（KATSU!）」日文字浮標與藝術高潮演出**：
   - **「喝！」浮標**：玩家觸發主動引爆或大型起爆（C2 連爆 / C3 / C4）時，於迪達拉肩上方或主爆點上方彈出漫畫風爆發浮標：粗黑邊＋朱紅底裂紋框＋高對比白字 **`喝！`**（18–22px 粗體，彈性放大 1.25× → 1.0× 後於 `0.45s` 上浮淡出）。
   - **藝術大獎 / 連鎖高潮**：當單次引爆達高連鎖門檻或施放 C3/C4 時，於螢幕頂部偏上或爆點旁短暫閃現「藝術就是爆炸！」（或簡潔藝術倍率/連鎖數標記），畫面外框加上 `0.25s` 輕微暖橘邊緣光暈；**禁止常駐滿屏強光或強制強震**，震屏幅度依戰鬥模組既有設定控制。

---

## 5. 直式手機可讀性、圖層順序與低畫質降階契約

### 5.1 強制渲染層級（Z-Order，由底至頂）

1. **戰場地面與焦痕層**：C1/C2/C3 爆炸焦黑地痕、C3 墜落目標預告圈、C2 地雷真實觸發半徑淡環。
2. **地面陰影與 C4 雲霧底層**：玩家/敵人/浮空黏土的地面投射陰影；C4 微米雲霧半透明底層與外緣邊界環。
3. **貼地黏土層**：C1 黏土蜘蛛、C2 半埋地雷。
4. **地面角色與敵人層**：一般敵人、玩家本體迪達拉（按 Y 軸深度排序）。
5. **高危敵彈與威脅預告層（關鍵防遮蔽層）**：**所有敵方投射物與危險紅圈必須高於地面煙塵與 C4 雲霧底層**，確保玩家在滿屏爆破中仍能看清走位與閃避。
6. **浮空黏土層**：C1 飛鳥、C2 翼龍導彈、C2 巨龍本體、C3 下墜陶偶、C4 巨型雕像。
7. **瞬時爆發與浮標層**：起爆火光、真實範圍衝擊環、像素煙塵、「喝！」日文浮標與傷害數字。
8. **UI 與觸控層**：直式手機搖桿、血條、技能冷卻與選卡介面。

### 5.2 低畫質模式（`lowQuality`）降階契約

| 項目 | 標準畫質 | 低畫質降階允許 | 嚴禁降階（紅線） |
| --- | --- | --- | --- |
| **黏土點陣本體** | 全幀動畫＋脈衝閃光 | 保持全幀或減緩脈衝頻率 | 禁止以純白方塊或細線取代 C1/C2/C3/C4 雕塑 |
| **爆炸火光與範圍** | 4 層像素火球＋煙塵＋碎片＋焦痕 | 減少煙塵顆粒與焦痕留存至 30% | **嚴禁縮小或移除外緣真實命中範圍衝擊環** |
| **C4 微米雲霧** | 內部微粒飄浮＋外緣閃動邊界＋敵人化灰粒子 | 內部微粒減至 25% | **嚴禁隱藏雲霧外緣邊界環或移除敵人受擊閃白** |
| **「喝！」浮標** | 漫畫爆發框＋彈性縮放 | 簡化外框為俐落圓角紅底白字 | 禁止完全消失導致玩家讀不出主動引爆時機 |

---

## 6. 製作流程與驗收清單

### 6.1 資產產出與接線清單

1. 透過 `imagegen` 生成並人工實看驗收：
   - `art-review/deidara/source-v1.png`（24 格基礎動作，透明背景，無重疊連通分量）
   - `art-review/deidara/source-v2-throw.png`（6 格正/背面投擲，透明背景）
   - `art-review/deidara/clay-source-v1.png`（13 格 C1/C2/C3/C4 黏土雕塑，透明背景）
   - `.omx/naruto/portraits/deidara.png`（`96 × 112` 選角全身頭像）
2. 撰寫 `tools/build_deidara_assets.py` 打包生成：
   - `art-review/deidara/atlas-v1.png`（`768 × 520`）
   - `art-review/deidara/clay-atlas-v1.png`（`512 × 360`）
   - `art-review/deidara-frames.json`（含 `sha256`、`sourceRect`、`visibleHeight`）
3. 撰寫 `art-review/deidara-art.js`（公開 `load`, `sample`, `paint`, `draw`, `drawClay` API），並於 `.omx/digimon.html` / `.omx/make_digimon.py` / `.omx/naruto.js` / `.omx/redrawn-init.js` 依鹿丸模式接線。

### 6.2 必驗項目（交回視覺驗收與品質總監）

- [ ] **直式手機選角卡（360px / 390px）**：`.omx/naruto/portraits/deidara.png` 清晰無模糊、無裁切、未載入大圖集前即正常顯示。
- [ ] **移動中施法合成**：向四方向移動並同時揉黏土 / 投擲 / 結「喝！」印時，腰部 `splitHeight = 0.34` 無白縫、無錯位、下半身不滑行。
- [ ] **動作語意區分**：64px 實際戰鬥高度下，一眼可分 `mould`（收手揉白土）、`throw*`（揮臂投出）、`katsu`（單手立未印）、`summon`（雙臂展開）。
- [ ] **真實範圍對齊**：C1 蜘蛛/飛鳥、C2 巨龍導彈/地雷、C3 十八番、C4 迦樓羅雲霧的爆炸環與碰撞半徑 1:1 對齊，敵人受擊閃白與扣血同步。
- [ ] **敵彈可讀性**：C3 連爆與 C4 微米雲霧覆蓋期間，敵方子彈與紅圈預告仍清楚可辨。
- [ ] **狀態清理**：暫停、角色死亡（`exhausted` → `faint`）、重開新局後，無殘留黏土、雲霧或「喝！」浮標。
