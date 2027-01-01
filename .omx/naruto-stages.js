/* ============ naruto-stages.js — 10 大全忍界巡迴場地：巨型簽名地標、微氣候與輕量機關 ============
 * 0 木葉演習場 · 1 砂隱村 · 2 霧隱村 · 3 雲隱村 · 4 岩隱村
 * 5 雨隱村高塔群 · 6 音隱村基地 · 7 死亡森林 · 8 終結之谷 · 9 忍界大戰荒原
 * - 全程式高精度像素繪製 10 座零碰撞巨型簽名地標（快取於 offscreen canvas，零外檔）
 * - 開局／換場於玩家前進方向約 390px 保底生成，駐留 0.55s 自動觸發一次性名場面互動
 * - 獨立共鳴 Buff 計時器（絕不覆蓋 pl.power），reset() 時精確還原
 */
G.NarutoStages = (() => {
  const STAGES = [
    { id: 0, act: '第一幕', name: '木葉演習場', color: '#78d86b', accent: '#ffe082', landmarkName: '木葉慰靈碑', triggerName: '火之意志' },
    { id: 1, act: '第二幕', name: '砂隱村', color: '#e6be72', accent: '#ffd470', landmarkName: '風影圓頂砂壇', triggerName: '砂暴送葬' },
    { id: 2, act: '第三幕', name: '霧隱村', color: '#64c6d4', accent: '#aef4ff', landmarkName: '忍刀斷刀鳥居', triggerName: '血霧斬' },
    { id: 3, act: '第四幕', name: '雲隱村', color: '#8ac2f0', accent: '#ffe46b', landmarkName: '雷影之巔', triggerName: '雷遁查克拉模式' },
    { id: 4, act: '第五幕', name: '岩隱村', color: '#d4825c', accent: '#a8f0ff', landmarkName: '土影浮空碑', triggerName: '塵遁 · 原界剝離' },
    { id: 5, act: '第六幕', name: '雨隱村高塔群', color: '#84d0ff', accent: '#d870ff', landmarkName: '通天避雷塔', triggerName: '雷霆審判' },
    { id: 6, act: '第七幕', name: '音隱村基地', color: '#a870dc', accent: '#e498ff', landmarkName: '雙蛇咒印壇', triggerName: '咒印解放' },
    { id: 7, act: '第八幕', name: '死亡森林', color: '#64c47a', accent: '#c486ff', landmarkName: '44號大門', triggerName: '天／地捲軸解放' },
    { id: 8, act: '第九幕', name: '終結之谷', color: '#6ab8ff', accent: '#ff7070', landmarkName: '雙像舞台', triggerName: '宿命共鳴' },
    { id: 9, act: '第十幕', name: '忍界大戰荒原', color: '#f07864', accent: '#ffd868', landmarkName: '神樹大彈坑', triggerName: '忍界聯軍查克拉' }
  ];

  let landmark = null;
  let banner = null;
  let buffs = [];
  let stormQueue = [];
  let hazardCd = 8.5;
  let pulseCd = 0;
  let raikageCd = 0;
  let parts = [];
  let ripples = [];
  const spriteCache = new Map();

  function mkCanvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return [cv, ctx];
  }
  function px(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function disc(ctx, cx, cy, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  function ell(ctx, cx, cy, rx, ry, c) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  // ---------------- 10 座巨型簽名地標 Sprite 生成 ----------------
  function buildLandmarkArt(stage) {
    if (spriteCache.has(stage)) return spriteCache.get(stage);
    let art;
    if (stage === 0) {
      // 0: 木葉慰靈碑與三樁練武場
      const [ground, g] = mkCanvas(96, 68);
      ell(g, 48, 36, 44, 27, 'rgba(138,112,72,0.58)');
      ell(g, 48, 36, 38, 23, 'rgba(166,138,94,0.45)');
      g.strokeStyle = 'rgba(242,226,184,0.42)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(48, 36, 33, 19, 0, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.ellipse(48, 36, 17, 10, 0, 0, Math.PI * 2); g.stroke();
      px(g, 44, 54, 8, 12, 'rgba(156,132,94,0.65)');
      px(g, 16, 30, 8, 5, 'rgba(110,92,66,0.5)');
      px(g, 72, 30, 8, 5, 'rgba(110,92,66,0.5)');

      const [body, c] = mkCanvas(80, 68);
      px(c, 28, 52, 24, 9, '#4e545c'); px(c, 30, 50, 20, 4, '#6b737e');
      px(c, 33, 18, 14, 33, '#58616c'); px(c, 34, 15, 12, 4, '#7a8492');
      px(c, 36, 12, 8, 4, '#8d98a6');
      px(c, 34, 18, 2, 32, '#7d8896'); px(c, 45, 18, 2, 32, '#3c424a');
      for (let y = 22; y <= 44; y += 4) px(c, 38, y, 5, 1, '#c8d0da');
      px(c, 39, 8, 2, 4, '#ffcb57'); px(c, 38, 10, 4, 2, '#ff8e3c');
      const posts = [[10, 32, 58], [62, 32, 58], [21, 24, 50]];
      for (const [x, y0, y1] of posts) {
        px(c, x, y0, 8, y1 - y0, '#7c5634');
        px(c, x, y0, 2, y1 - y0, '#a4764c');
        px(c, x + 6, y0, 2, y1 - y0, '#50341c');
        px(c, x + 1, y0 - 2, 6, 3, '#b88c60');
        px(c, x - 1, y1 - 12, 10, 3, '#e8d49c');
        px(c, x - 1, y1 - 7, 10, 2, '#d8c084');
      }
      px(c, 33, 49, 4, 3, '#f28ca8'); px(c, 44, 49, 4, 3, '#ffe07a');
      px(c, 28, 59, 24, 2, '#2a2e33');
      art = { ground, body, scale: 2, groundOy: 0, bodyOy: -24, glowR: 62, glowColor: '#ffd46b' };
    } else if (stage === 1) {
      // 1: 砂隱村 · 風影圓頂＆守鶴砂壇
      const [ground, g] = mkCanvas(108, 70);
      ell(g, 54, 37, 50, 27, 'rgba(130,96,48,0.58)');
      ell(g, 54, 37, 40, 21, 'rgba(202,160,86,0.45)');
      g.strokeStyle = 'rgba(244,210,126,0.55)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(54, 37, 34, 18, 0, 0, Math.PI * 2); g.stroke();
      // 砂紋螺旋（守鶴咒紋感）
      g.strokeStyle = 'rgba(138,44,44,0.45)';
      g.beginPath(); g.ellipse(54, 37, 19, 10, 0, 0, Math.PI * 2); g.stroke();

      const [body, c] = mkCanvas(96, 76);
      // 圓頂底部外框與砂土殿牆
      px(c, 16, 48, 64, 20, '#362614');
      px(c, 18, 50, 60, 16, '#b0864c');
      px(c, 18, 50, 10, 16, '#cfa464');
      px(c, 68, 50, 10, 16, '#846032');
      // 經典風影圓頂屋頂
      ell(c, 48, 42, 32, 22, '#362614');
      ell(c, 48, 42, 30, 20, '#c89b5a');
      ell(c, 42, 38, 20, 13, '#e2bc78');
      // 綠色風影斗笠徽帶
      px(c, 18, 42, 60, 5, '#2f6e52'); px(c, 18, 42, 60, 2, '#4ba078');
      // 中央「風」字暗紅印牌與拱門
      px(c, 40, 18, 16, 16, '#362614'); px(c, 42, 20, 12, 12, '#efe2c0');
      px(c, 44, 22, 8, 2, '#b82e2e'); px(c, 44, 22, 2, 8, '#b82e2e'); px(c, 50, 22, 2, 8, '#b82e2e'); px(c, 46, 26, 4, 2, '#b82e2e');
      px(c, 42, 54, 12, 14, '#2c1e10'); px(c, 44, 56, 8, 12, '#4a321a');
      // 兩側封印砂壺
      for (const x of [24, 64]) {
        px(c, x, 54, 8, 12, '#8c6236'); px(c, x + 2, 52, 4, 3, '#cfa464'); px(c, x, 59, 8, 2, '#9c2c2c');
      }
      art = { ground, body, scale: 2, groundOy: 2, bodyOy: -28, glowR: 68, glowColor: '#ffd470' };
    } else if (stage === 2) {
      // 2: 霧隱村 · 忍刀七人眾斷刀碑與濃霧鳥居
      const [ground, g] = mkCanvas(108, 68);
      ell(g, 54, 36, 48, 25, 'rgba(24,52,62,0.68)');
      ell(g, 54, 36, 36, 18, 'rgba(42,96,112,0.48)');
      g.strokeStyle = 'rgba(174,244,255,0.45)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(54, 36, 30, 15, 0, 0, Math.PI * 2); g.stroke();

      const [body, c] = mkCanvas(100, 78);
      // 濃霧青黑鳥居雙柱與橫樑
      for (const x of [22, 68]) {
        px(c, x - 1, 18, 12, 52, '#0e181e');
        px(c, x, 19, 10, 50, '#2a424e');
        px(c, x, 19, 3, 50, '#4a6e7e');
      }
      px(c, 10, 12, 80, 10, '#0e181e');
      px(c, 12, 14, 76, 6, '#365866'); px(c, 12, 14, 76, 2, '#6492a4');
      px(c, 16, 26, 68, 6, '#0e181e'); px(c, 18, 27, 64, 4, '#2a424e');
      // 水紋額牌
      px(c, 42, 18, 16, 16, '#0e181e'); px(c, 44, 20, 12, 12, '#7ecce0');
      px(c, 46, 23, 8, 2, '#1e3e4c'); px(c, 46, 27, 8, 2, '#1e3e4c');
      // 中央石台插著三把忍刀剪影（含斬首大刀寬刃感！）
      px(c, 32, 58, 36, 12, '#162228'); px(c, 34, 56, 32, 6, '#48606c');
      // 斬首大刀
      px(c, 46, 34, 8, 26, '#141c20'); px(c, 47, 35, 6, 22, '#a8b8c4'); disc(c, 50, 42, 2, '#3a4e58');
      px(c, 49, 28, 2, 7, '#2a2220');
      // 兩把側插短刀
      px(c, 38, 42, 3, 18, '#8fa8b8'); px(c, 59, 40, 3, 20, '#8fa8b8');
      art = { ground, body, scale: 2, groundOy: 2, bodyOy: -28, glowR: 68, glowColor: '#8cf0ff' };
    } else if (stage === 3) {
      // 3: 雲隱村 · 雷影之巔＆真實瀑布
      const [ground, g] = mkCanvas(112, 70);
      ell(g, 56, 37, 52, 27, 'rgba(182,214,240,0.45)');
      ell(g, 56, 37, 38, 20, 'rgba(72,102,138,0.55)');
      g.strokeStyle = 'rgba(255,228,107,0.55)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(56, 37, 29, 15, 0, 0, Math.PI * 2); g.stroke();

      const [body, c] = mkCanvas(98, 82);
      // 環繞雲朵
      disc(c, 22, 62, 12, '#eef8ff'); disc(c, 76, 62, 12, '#eef8ff'); disc(c, 49, 68, 16, '#dceeff');
      // 高山青石雷影殿基座
      px(c, 20, 42, 58, 24, '#141a24'); px(c, 22, 44, 54, 20, '#44546c');
      px(c, 22, 44, 8, 20, '#6a82a4'); px(c, 68, 44, 8, 20, '#2c384a');
      // 中央「真實瀑布」白藍水幕
      for (let i = 0; i < 6; i++) {
        px(c, 39 + i * 3, 44, 2, 22, i % 2 ? '#e6f8ff' : '#78c6f8');
      }
      // 雷影殿頂雙角與金雷珠
      px(c, 16, 30, 66, 14, '#141a24'); px(c, 18, 32, 62, 10, '#36465e');
      px(c, 26, 18, 46, 14, '#141a24'); px(c, 28, 20, 42, 10, '#506888');
      px(c, 16, 22, 8, 10, '#ffe066'); px(c, 74, 22, 8, 10, '#ffe066');
      // 中央「雷」字光印
      disc(c, 49, 14, 9, '#141a24'); disc(c, 49, 14, 7, '#ffe066');
      px(c, 47, 9, 4, 4, '#fff8c8'); px(c, 49, 13, 3, 5, '#c89210');
      art = { ground, body, scale: 2, groundOy: 2, bodyOy: -32, glowR: 70, glowColor: '#ffe066' };
    } else if (stage === 4) {
      // 4: 岩隱村 · 土影紅岩浮空碑與赤土城塞
      const [ground, g] = mkCanvas(108, 70);
      ell(g, 54, 37, 48, 26, 'rgba(64,34,26,0.68)');
      ell(g, 54, 37, 36, 19, 'rgba(138,78,56,0.45)');
      g.strokeStyle = 'rgba(168,240,255,0.52)'; g.lineWidth = 1.5;
      g.strokeRect(36, 26, 36, 22);

      const [body, c] = mkCanvas(96, 80);
      // 兩側赤岩城塞塔
      for (const x of [12, 64]) {
        px(c, x - 1, 34, 22, 36, '#1e100c');
        px(c, x, 35, 20, 34, '#7c4838');
        px(c, x, 35, 4, 34, '#aa6a54');
        px(c, x - 2, 30, 24, 6, '#5c3226');
      }
      // 中央懸浮土影紅岩碑（塵遁白藍方塊環繞！）
      px(c, 36, 18, 24, 34, '#1e100c'); px(c, 38, 20, 20, 30, '#8c5240');
      px(c, 38, 20, 4, 30, '#bd765e'); px(c, 54, 20, 4, 30, '#5a3226');
      // 塵遁發光立方核心
      px(c, 42, 26, 12, 12, 'rgba(160,240,255,0.5)');
      c.strokeStyle = '#e8fbff'; c.lineWidth = 2; c.strokeRect(42, 26, 12, 12);
      disc(c, 48, 32, 3, '#ffffff');
      // 浮空裂岩底陰影
      ell(c, 48, 62, 16, 6, 'rgba(20,10,8,0.65)');
      art = { ground, body, scale: 2, groundOy: 2, bodyOy: -30, glowR: 68, glowColor: '#a8f0ff' };
    } else if (stage === 5) {
      // 5: 雨隱村 · 佩恩通天避雷塔
      const [ground, g] = mkCanvas(96, 68);
      ell(g, 48, 36, 44, 26, 'rgba(32,46,66,0.72)');
      ell(g, 48, 36, 36, 21, 'rgba(54,104,150,0.48)');
      g.strokeStyle = 'rgba(136,220,255,0.6)'; g.lineWidth = 1.5;
      for (const rr of [14, 24, 34]) {
        g.beginPath(); g.ellipse(48, 36, rr, rr * 0.6, 0, 0, Math.PI * 2); g.stroke();
      }
      const [body, c] = mkCanvas(80, 96);
      px(c, 39, 1, 2, 22, '#9db4cc'); px(c, 38, 2, 4, 3, '#ff4e6a'); px(c, 35, 16, 10, 2, '#6c829c');
      for (let y = 20; y < 86; y++) {
        const hw = Math.floor(7 + (y - 20) * 0.22);
        px(c, 40 - hw, y, hw * 2, 1, '#313c4b');
        px(c, 40 - hw, y, 3, 1, '#687f9a');
        px(c, 40 + hw - 3, y, 3, 1, '#1d242f');
        if (y % 9 === 0) px(c, 40 - hw - 1, y, hw * 2 + 2, 2, '#536780');
      }
      disc(c, 40, 44, 9, '#b88aff'); disc(c, 40, 44, 6, '#3b2b58');
      disc(c, 40, 44, 4, '#b88aff'); disc(c, 40, 44, 2, '#1a1129');
      px(c, 16, 60, 12, 22, '#283240'); px(c, 52, 60, 12, 22, '#283240');
      px(c, 20, 66, 3, 8, '#7de0ff'); px(c, 57, 66, 3, 8, '#7de0ff');
      px(c, 37, 74, 6, 12, '#7de0ff'); px(c, 38, 76, 4, 10, '#e0f7ff');
      art = { ground, body, scale: 2, groundOy: 2, bodyOy: -50, glowR: 66, glowColor: '#7be0ff' };
    } else if (stage === 6) {
      // 6: 音隱村基地 · 大蛇丸雙蛇祭壇與天之咒印陣
      const [ground, g] = mkCanvas(108, 70);
      ell(g, 54, 37, 48, 25, 'rgba(32,18,46,0.78)');
      g.strokeStyle = 'rgba(208,136,255,0.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(54, 37, 36, 19, 0, 0, Math.PI * 2); g.stroke();
      // 三勾玉天之咒印地面點
      for (let i = 0; i < 3; i++) {
        const a = i * (Math.PI * 2 / 3) - Math.PI / 2;
        disc(g, 54 + Math.cos(a) * 18, 37 + Math.sin(a) * 10, 4.5, '#d486ff');
      }

      const [body, c] = mkCanvas(98, 80);
      // 雙側盤繞巨蛇石像
      for (const side of [-1, 1]) {
        const bx = 49 + side * 26;
        for (let y = 20; y < 68; y++) {
          const sx = bx + Math.sin(y * 0.25) * 4 * side;
          px(c, sx - 6, y, 12, 2, '#140c1e');
          px(c, sx - 5, y, 10, 2, side < 0 ? '#5c427a' : '#4a3564');
        }
        disc(c, bx, 20, 9, '#140c1e'); disc(c, bx, 20, 7, '#6d4e92');
        px(c, bx - 3, 18, 2, 2, '#e8ff78'); px(c, bx + 2, 18, 2, 2, '#e8ff78');
      }
      // 中央咒印紫水晶壇
      px(c, 36, 52, 26, 16, '#140c1e'); px(c, 38, 54, 22, 12, '#3a2a4d');
      disc(c, 49, 40, 10, '#a858f0'); disc(c, 49, 40, 6, '#e2b8ff'); disc(c, 49, 40, 3, '#221030');
      art = { ground, body, scale: 2, groundOy: 2, bodyOy: -28, glowR: 68, glowColor: '#d486ff' };
    } else if (stage === 7) {
      // 7: 死亡森林 · 第 44 演習場鐵絲網大門
      const [ground, g] = mkCanvas(112, 66);
      ell(g, 56, 36, 50, 25, 'rgba(38,54,36,0.68)');
      ell(g, 56, 36, 38, 19, 'rgba(62,74,52,0.55)');
      g.strokeStyle = 'rgba(182,130,232,0.55)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(56, 38, 22, 13, 0, 0, Math.PI * 2); g.stroke();
      px(g, 38, 35, 10, 6, '#e8dcc0'); px(g, 40, 36, 6, 4, '#2f5f9e');
      px(g, 64, 35, 10, 6, '#e8dcc0'); px(g, 66, 36, 6, 4, '#8c4c2a');

      const [body, c] = mkCanvas(108, 76);
      for (const x of [16, 78]) {
        px(c, x, 16, 14, 54, '#505a54'); px(c, x, 16, 3, 54, '#707d75');
        px(c, x + 11, 16, 3, 54, '#323a35'); px(c, x - 2, 12, 18, 5, '#68746c');
        px(c, x + 3, 28, 3, 18, '#2d6234'); px(c, x + 6, 34, 4, 8, '#3f8446');
      }
      for (const x0 of [2, 92]) {
        px(c, x0, 24, 14, 2, '#3d4642'); px(c, x0, 62, 14, 2, '#3d4642');
        for (let i = 0; i < 14; i += 3) px(c, x0 + i, 24, 1, 40, '#626f68');
        for (let j = 28; j < 62; j += 5) px(c, x0, j, 14, 1, '#58645e');
      }
      px(c, 16, 18, 76, 8, '#2b302e');
      for (let x = 18; x < 90; x += 8) px(c, x, 19, 4, 6, '#d9b23c');
      px(c, 42, 6, 24, 22, '#e6d8ad'); px(c, 43, 7, 22, 20, '#2a2220'); px(c, 45, 9, 18, 16, '#ebe0bf');
      px(c, 47, 11, 2, 6, '#b82e2e'); px(c, 51, 11, 2, 11, '#b82e2e'); px(c, 47, 16, 6, 2, '#b82e2e');
      px(c, 55, 11, 2, 6, '#b82e2e'); px(c, 59, 11, 2, 11, '#b82e2e'); px(c, 55, 16, 6, 2, '#b82e2e');
      px(c, 30, 28, 14, 38, 'rgba(60,68,64,0.35)'); px(c, 64, 28, 14, 38, 'rgba(60,68,64,0.35)');
      for (let i = 0; i < 14; i += 4) { px(c, 30 + i, 28, 1, 38, '#55615c'); px(c, 64 + i, 28, 1, 38, '#55615c'); }
      px(c, 31, 46, 12, 3, '#d93838'); px(c, 65, 42, 12, 3, '#d93838');
      art = { ground, body, scale: 2, groundOy: 2, bodyOy: -28, glowR: 68, glowColor: '#b97aff' };
    } else if (stage === 8) {
      // 8: 終結之谷 · 柱間＆斑對望雙像舞台
      const [ground, g] = mkCanvas(128, 72);
      ell(g, 64, 38, 58, 28, 'rgba(28,74,132,0.58)');
      ell(g, 64, 38, 44, 22, 'rgba(42,102,168,0.55)');
      ell(g, 64, 38, 26, 15, 'rgba(196,232,255,0.28)');
      g.strokeStyle = 'rgba(110,192,255,0.5)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(64, 38, 30, 17, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,112,112,0.45)';
      g.beginPath(); g.ellipse(64, 38, 22, 12, 0, 0, Math.PI * 2); g.stroke();

      const [body, c] = mkCanvas(120, 82);
      px(c, 7, 55, 32, 22, '#1d242c'); px(c, 8, 56, 30, 20, '#3e4852'); px(c, 10, 54, 26, 4, '#6e7e8e');
      px(c, 10, 58, 26, 2, '#2d353e'); px(c, 10, 66, 26, 2, '#2d353e');
      px(c, 11, 25, 24, 30, '#1d242c'); px(c, 12, 26, 22, 29, '#4c5763');
      px(c, 12, 26, 4, 28, '#667585'); px(c, 30, 26, 4, 28, '#343c46');
      for (const yy of [31, 36, 41]) px(c, 14, yy, 18, 2, '#2e3742');
      px(c, 9, 27, 6, 17, '#1d242c'); px(c, 10, 28, 4, 15, '#647484');
      px(c, 31, 27, 6, 17, '#1d242c'); px(c, 32, 28, 4, 15, '#3a444f');
      px(c, 15, 11, 16, 16, '#1d242c'); px(c, 16, 12, 14, 15, '#5e6b78');
      px(c, 16, 12, 3, 14, '#7a8a9a'); px(c, 27, 12, 3, 14, '#434d57');
      px(c, 11, 9, 7, 26, '#181e24'); px(c, 12, 10, 5, 24, '#363f47'); px(c, 13, 11, 2, 18, '#4f5b66');
      px(c, 27, 9, 7, 21, '#181e24'); px(c, 28, 10, 5, 19, '#313a42');
      px(c, 17, 8, 12, 5, '#181e24'); px(c, 18, 9, 10, 4, '#495460');
      px(c, 16, 14, 14, 3, '#8898a8'); px(c, 21, 14, 4, 3, '#b8c8d8');
      px(c, 24, 19, 3, 2, '#64e8ff'); px(c, 25, 19, 2, 1, '#e8fbff');
      px(c, 32, 35, 12, 6, '#1d242c'); px(c, 33, 36, 10, 4, '#768696'); px(c, 42, 33, 3, 7, '#98a8b8');

      px(c, 81, 55, 32, 22, '#1d242c'); px(c, 82, 56, 30, 20, '#3e4852'); px(c, 84, 54, 26, 4, '#6e7e8e');
      px(c, 84, 58, 26, 2, '#2d353e'); px(c, 84, 66, 26, 2, '#2d353e');
      px(c, 85, 25, 24, 30, '#1d242c'); px(c, 86, 26, 22, 29, '#4c5763');
      px(c, 86, 26, 4, 28, '#343c46'); px(c, 104, 26, 4, 28, '#667585');
      for (const yy of [31, 36, 41]) px(c, 88, yy, 18, 2, '#2e3742');
      px(c, 83, 27, 6, 17, '#1d242c'); px(c, 84, 28, 4, 15, '#3a444f');
      px(c, 105, 27, 6, 17, '#1d242c'); px(c, 106, 28, 4, 15, '#647484');
      px(c, 89, 11, 16, 16, '#1d242c'); px(c, 90, 12, 14, 15, '#5e6b78');
      px(c, 90, 12, 3, 14, '#434d57'); px(c, 101, 12, 3, 14, '#7a8a9a');
      px(c, 91, 5, 14, 9, '#181e24'); px(c, 92, 6, 12, 8, '#363f47'); px(c, 95, 7, 5, 3, '#4f5b66');
      px(c, 97, 8, 12, 18, '#181e24'); px(c, 98, 9, 10, 16, '#363f47');
      px(c, 103, 13, 8, 12, '#181e24'); px(c, 104, 14, 6, 10, '#363f47');
      px(c, 87, 10, 6, 15, '#181e24'); px(c, 88, 11, 4, 13, '#313a42');
      px(c, 92, 19, 3, 2, '#ff4848'); px(c, 92, 19, 2, 1, '#ffd0d0');
      px(c, 76, 35, 12, 6, '#1d242c'); px(c, 77, 36, 10, 4, '#768696'); px(c, 75, 33, 3, 7, '#98a8b8');
      ell(c, 109, 38, 7, 10, '#1d242c'); ell(c, 109, 38, 6, 9, '#5e4c52');
      px(c, 105, 35, 8, 3, '#9c4242'); px(c, 105, 38, 8, 3, '#88949e');
      px(c, 108, 47, 2, 10, '#444e58');
      for (let i = 0; i < 6; i++) {
        px(c, 53 + i * 3, 24 + (i % 2) * 4, 2, 34 - (i % 2) * 4, i % 2 ? 'rgba(190,232,255,0.45)' : 'rgba(110,180,245,0.35)');
      }
      ell(c, 60, 60, 14, 6, 'rgba(218,244,255,0.52)');
      art = { ground, body, scale: 2, groundOy: 4, bodyOy: -24, glowR: 74, glowColor: '#76ccff' };
    } else {
      // 9: 忍界大戰 · 神樹主幹與尾獸大彈坑
      const [ground, g] = mkCanvas(124, 74);
      ell(g, 62, 38, 56, 30, 'rgba(38,24,22,0.78)');
      ell(g, 62, 38, 42, 22, 'rgba(26,16,18,0.72)');
      g.strokeStyle = 'rgba(255,212,96,0.48)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(62, 38, 34, 18, 0, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        g.beginPath(); g.moveTo(62 + Math.cos(a) * 14, 38 + Math.sin(a) * 8);
        g.lineTo(62 + Math.cos(a) * 52, 38 + Math.sin(a) * 26); g.stroke();
      }
      const [body, c] = mkCanvas(108, 88);
      for (const [dx, w] of [[-28, 7], [-16, 9], [0, 12], [16, 9], [28, 7]]) {
        for (let y = 52; y < 80; y++) {
          const sx = 54 + dx * ((y - 46) / 30);
          px(c, sx - w / 2, y, w, 2, y % 6 === 0 ? '#6e3a5c' : '#857774');
          px(c, sx - w / 2, y, 2, 2, '#b0a29e');
        }
      }
      for (let y = 18; y < 68; y++) {
        const wave = Math.sin(y * 0.14) * 4;
        const hw = Math.floor(11 + (y > 46 ? (y - 46) * 0.55 : 0));
        px(c, 54 + wave - hw, y, hw * 2, 2, '#695c5a');
        px(c, 54 + wave - hw, y, 4, 2, '#a89a96');
        px(c, 54 + wave + hw - 4, y, 4, 2, '#403436');
        if (y % 8 === 0) px(c, 54 + wave - 3, y, 6, 2, '#c84f8f');
      }
      ell(c, 54, 18, 22, 10, '#4e3c4c'); ell(c, 54, 15, 16, 9, '#7a3f63');
      disc(c, 54, 11, 8, '#d4487e'); disc(c, 54, 11, 4, '#ff9cc4');
      art = { ground, body, scale: 2, groundOy: 4, bodyOy: -38, glowR: 76, glowColor: '#ffd468' };
    }
    spriteCache.set(stage, art);
    return art;
  }

  function addStageBuff(pl, id, dur, on, off) {
    removeStageBuff(pl, id);
    on(pl);
    buffs.push({ id, pl, t: dur, off });
  }
  function removeStageBuff(pl, id) {
    for (let i = buffs.length - 1; i >= 0; i--) {
      if (buffs[i].id === id) {
        try { buffs[i].off(buffs[i].pl || pl); } catch (_) {}
        buffs.splice(i, 1);
      }
    }
  }
  function clearBuffs(pl) {
    for (let i = buffs.length - 1; i >= 0; i--) {
      try { buffs[i].off(buffs[i].pl || pl); } catch (_) {}
    }
    buffs = [];
  }

  function lmGrassClearR(s) { return s === 8 ? 128 : s === 9 ? 118 : 108; }
  function spawnLandmark(stageIdx, pl) {
    if (!pl || stageIdx < 0 || stageIdx >= STAGES.length) { landmark = null; return; }
    const angle = pl.walking ? pl.moveAngle : (Number.isFinite(pl.aim) ? pl.aim : -Math.PI / 2);
    const baseDist = 390;
    let tx = pl.x + Math.cos(angle) * baseDist;
    let ty = pl.y + Math.sin(angle) * baseDist;
    for (let k = 0; k < 12; k++) {
      const a = angle + (k === 0 ? 0 : (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.48);
      const d = baseDist + (k > 6 ? 80 : 0);
      const cx = pl.x + Math.cos(a) * d;
      const cy = pl.y + Math.sin(a) * d;
      if (!G.World.isWall(cx, cy)) { tx = cx; ty = cy; break; }
    }
    landmark = { stage: stageIdx, x: tx, y: ty, r: 72, dwell: 0, activated: false, glowT: 0, clearedGrass: false };
  }

  // ---------------- 10 大名場面互動效果 ----------------
  function triggerLandmark(lm, pl) {
    lm.activated = true;
    lm.glowT = 2.4;
    const def = STAGES[lm.stage];
    G.Audio.sfx('legend');
    G.Camera.kick(0.55);
    G.FX.ring(lm.x, lm.y, 10, 220, def.accent, 0.7, 7);
    G.FX.burst(lm.x, lm.y - 16, def.accent, 34, 240);
    G.Spawner.say(`【${def.triggerName}】啟動！`, 3.2, true);

    const lvl = pl.level || 1;
    switch (lm.stage) {
      case 0: { // 火之意志
        const heal = pl.maxHp * 0.25;
        pl.hp = Math.min(Math.max(pl.maxHp, pl.hp), pl.hp + heal);
        G.FX.dmgText(pl.x, pl.y - pl.bodyH - 10, '+' + Math.round(heal), '#7dffb0');
        for (const e of G.EnemyMgr.queryCircle(lm.x, lm.y, 240)) {
          if (!e.dead && !e.remote) e.hurt(35 + lvl * 12, '#ffd46b', e.x - lm.x, e.y - lm.y, 300);
        }
        addStageBuff(pl, 'willOfFire', 20, p => { p.spdMul *= 1.2; p.magnet *= 2.2; }, p => { p.spdMul /= 1.2; p.magnet /= 2.2; });
        break;
      }
      case 1: { // 砂暴送葬
        const heal = pl.maxHp * 0.20;
        pl.hp = Math.min(Math.max(pl.maxHp, pl.hp), pl.hp + heal);
        G.FX.dmgText(pl.x, pl.y - pl.bodyH - 10, '+' + Math.round(heal), '#ffd470');
        G.FX.ring(lm.x, lm.y, 18, 260, '#e6be72', 0.8, 10);
        for (const e of G.EnemyMgr.queryCircle(lm.x, lm.y, 260)) {
          if (!e.dead && !e.remote) e.hurt(48 + lvl * 14, '#e6c278', e.x - lm.x, e.y - lm.y, 340);
        }
        addStageBuff(pl, 'sandBarrier', 18, p => { p.spdMul *= 1.15; p.regenFlat += 3; }, p => { p.spdMul /= 1.15; p.regenFlat = Math.max(0, p.regenFlat - 3); });
        break;
      }
      case 2: { // 血霧斬：四周 8 道水藍刀氣
        for (let i = 0; i < 8; i++) {
          const a = i * (Math.PI / 4);
          G.FX.beam(lm.x, lm.y - 8, a, 250, 22, '#8cf0ff', G.VFX.forType('water'));
        }
        for (const e of G.EnemyMgr.queryCircle(lm.x, lm.y, 260)) {
          if (!e.dead && !e.remote) e.hurt(55 + lvl * 15, '#9ef4ff', e.x - lm.x, e.y - lm.y, 260);
        }
        addStageBuff(pl, 'bloodMist', 18, p => { p.spdMul *= 1.25; p.cdMul *= 0.85; }, p => { p.spdMul /= 1.25; p.cdMul /= 0.85; });
        break;
      }
      case 3: { // 雷遁查克拉模式
        raikageCd = 0.25;
        addStageBuff(pl, 'raikageMode', 18, p => { p.spdMul *= 1.3; p.cdMul *= 0.75; }, p => { p.spdMul /= 1.3; p.cdMul /= 0.75; });
        break;
      }
      case 4: { // 塵遁 · 原界剝離
        for (let i = 0; i < 4; i++) {
          const a = i * (Math.PI / 2) + Math.PI / 4;
          G.Hazards.add({
            kind: 'zone', x: lm.x + Math.cos(a) * 90, y: lm.y + Math.sin(a) * 70, r: 92, delay: 0.35 + i * 0.1,
            dmg: 0, nonLethal: true, hitEnemies: true, enemyDmg: 90 + lvl * 22, enemyKnock: 260,
            color: '#a8f0ff', enemyColor: '#e8fbff'
          });
        }
        break;
      }
      case 5: { // 雷霆審判
        stormQueue = [];
        for (let i = 0; i < 5; i++) stormQueue.push({ t: 0.2 + i * 0.62 });
        break;
      }
      case 6: { // 咒印解放：3 波紫黑巨蛇衝擊
        for (let i = 0; i < 3; i++) {
          G.Hazards.add({
            kind: 'zone', x: lm.x, y: lm.y, r: 120 + i * 55, delay: 0.15 + i * 0.28,
            dmg: 0, nonLethal: true, hitEnemies: true, enemyDmg: 58 + lvl * 15, enemyKnock: 220,
            color: '#c270ff', enemyColor: '#e8b8ff'
          });
        }
        addStageBuff(pl, 'curseMark', 18, p => { p.atkMul *= 1.35; }, p => { p.atkMul /= 1.35; });
        break;
      }
      case 7: { // 天／地捲軸解放
        for (let i = 0; i < 6; i++) {
          const a = i * (Math.PI * 2 / 6);
          G.Hazards.add({
            kind: 'zone', x: lm.x + Math.cos(a) * 115, y: lm.y + Math.sin(a) * 90, r: 78, delay: 0.22 + i * 0.14,
            dmg: 0, nonLethal: true, hitEnemies: true, enemyDmg: 65 + lvl * 16, enemyKnock: 240,
            color: '#ff7442', enemyColor: '#ffaa44'
          });
        }
        for (let i = 0; i < 4; i++) {
          G.Pickups.dropXp(lm.x + G.U.rand(-40, 40), lm.y + G.U.rand(-28, 28), 10 + lvl * 2);
        }
        break;
      }
      case 8: { // 宿命共鳴
        G.FX.ring(lm.x - 74, lm.y - 20, 6, 90, '#64e8ff', 0.65, 5);
        G.FX.ring(lm.x + 74, lm.y - 20, 6, 90, '#ff4848', 0.65, 5);
        addStageBuff(pl, 'fateResonance', 18, p => { p.atkMul *= 1.3; p.cdMul *= 0.85; }, p => { p.atkMul /= 1.3; p.cdMul /= 0.85; });
        break;
      }
      case 9: { // 忍界聯軍查克拉
        pulseCd = 0.2;
        addStageBuff(pl, 'allianceChakra', 20, p => { p.cdMul *= 0.75; }, p => { p.cdMul /= 0.75; });
        break;
      }
    }
  }

  function reset(pl) {
    clearBuffs(pl);
    landmark = null; banner = null; stormQueue = [];
    parts = []; ripples = []; hazardCd = 9; pulseCd = 0; raikageCd = 0;
  }
  function showBanner(stageIdx) {
    if (!STAGES[stageIdx]) return;
    banner = { stage: stageIdx, t: 0, dur: 2.8 };
  }
  function onRunStart(pl, stageIdx = 0) {
    reset(pl); spawnLandmark(stageIdx, pl); showBanner(stageIdx);
  }
  function onStageChange(stageIdx, pl, instant = false) {
    stormQueue = []; ripples = []; parts = [];
    hazardCd = (stageIdx === 5 || stageIdx === 1 || stageIdx === 4) ? 7.0 : 8.5;
    spawnLandmark(stageIdx, pl); showBanner(stageIdx);
    if (!instant && pl) {
      const def = STAGES[stageIdx];
      G.FX.ring(pl.x, pl.y, 14, G.Camera.outerRadius(), def ? def.accent : '#ffffff', 0.8, 6);
    }
  }

  function pickEnemyCluster(pl) {
    const list = G.EnemyMgr.all().filter(e => !e.dead && !e.remote && G.Camera.sees(e.x, e.y, -20));
    if (!list.length) return { x: pl.x + G.U.rand(-110, 110), y: pl.y + G.U.rand(-120, 120) };
    let best = list[0], bestN = -1;
    const sample = Math.min(list.length, 16);
    for (let i = 0; i < sample; i++) {
      const cand = list[Math.floor(Math.random() * list.length)];
      let cnt = 0;
      for (const other of list) if (G.U.dist2(cand.x, cand.y, other.x, other.y) < 110 * 110) cnt++;
      if (cnt > bestN) { bestN = cnt; best = cand; }
    }
    return { x: best.x, y: best.y };
  }

  function update(dt, pl) {
    if (banner) { banner.t += dt; if (banner.t >= banner.dur) banner = null; }
    if (!pl || pl.dead) return;

    for (let i = buffs.length - 1; i >= 0; i--) {
      const b = buffs[i];
      b.t -= dt;
      if (b.id === 'allianceChakra') {
        pulseCd -= dt;
        if (pulseCd <= 0) {
          pulseCd = 2.0;
          const r = 190, lvl = pl.level || 1;
          G.FX.ring(pl.x, pl.y, 12, r, '#ffd468', 0.45, 5);
          for (const e of G.EnemyMgr.queryCircle(pl.x, pl.y, r)) {
            if (!e.dead && !e.remote) e.hurt(28 + lvl * 9, '#ffd468', e.x - pl.x, e.y - pl.y, 200);
          }
        }
      } else if (b.id === 'raikageMode') {
        raikageCd -= dt;
        if (raikageCd <= 0) {
          raikageCd = 1.5;
          const r = 145, lvl = pl.level || 1;
          G.FX.ring(pl.x, pl.y, 10, r, '#ffe46b', 0.35, 4);
          for (const e of G.EnemyMgr.queryCircle(pl.x, pl.y, r)) {
            if (!e.dead && !e.remote) { e.hurt(24 + lvl * 8, '#ffe46b', e.x - pl.x, e.y - pl.y, 120); e.applySlow?.(0.55, 1.0); }
          }
        }
      }
      if (b.t <= 0) {
        try { b.off(b.pl || pl); } catch (_) {}
        buffs.splice(i, 1);
      }
    }

    if (stormQueue.length) {
      for (let i = stormQueue.length - 1; i >= 0; i--) {
        stormQueue[i].t -= dt;
        if (stormQueue[i].t <= 0) {
          stormQueue.splice(i, 1);
          const pos = pickEnemyCluster(pl), lvl = pl.level || 1;
          G.Hazards.add({
            kind: 'zone', x: pos.x, y: pos.y, r: 86, delay: 0.35,
            dmg: 0, nonLethal: true, hitEnemies: true, enemyDmg: 95 + lvl * 22, enemyKnock: 220,
            color: '#88e8ff', enemyColor: '#e8fbff', vis: 'pillar'
          });
        }
      }
    }

    const stage = G.World.stageIndex();
    if (landmark) {
      if (!landmark.clearedGrass && landmark.stage === stage && G.World.clearGrassInCircle) {
        landmark.clearedGrass = true;
        G.World.clearGrassInCircle(landmark.x, landmark.y, lmGrassClearR(stage));
      }
      if (landmark.glowT > 0) landmark.glowT -= dt;
      if (!landmark.activated && landmark.stage === stage) {
        if (G.U.dist2(pl.x, pl.y, landmark.x, landmark.y) <= landmark.r * landmark.r) {
          landmark.dwell += dt;
          if (landmark.dwell >= 0.55) triggerLandmark(landmark, pl);
        } else {
          landmark.dwell = Math.max(0, landmark.dwell - dt * 1.4);
        }
      }
    }

    // 低頻以敵為主且不致死的輕量預警機關（砂隱流沙、岩隱岩刺、雨隱落雷、忍戰神樹根）
    if ((stage === 1 || stage === 4 || stage === 5 || stage === 9) && !G.Rift?.inArena && !G.Judgment?.active && (!G.Coop?.active || G.Coop.isHost)) {
      hazardCd -= dt;
      if (hazardCd <= 0) {
        const lvl = pl.level || 1, pos = pickEnemyCluster(pl);
        if (stage === 1) {
          hazardCd = G.U.rand(10.5, 13.5);
          G.Hazards.add({
            kind: 'zone', x: pos.x, y: pos.y, r: 66, delay: 1.3,
            dmg: Math.max(3, pl.maxHp * 0.04), nonLethal: true,
            hitEnemies: true, enemyDmg: 38 + lvl * 10, enemyKnock: 90,
            color: '#e6c278', enemyColor: '#ffe09a'
          });
        } else if (stage === 4) {
          hazardCd = G.U.rand(10.5, 13.5);
          G.Hazards.add({
            kind: 'zone', x: pos.x, y: pos.y, r: 60, delay: 1.25,
            dmg: Math.max(4, pl.maxHp * 0.05), nonLethal: true,
            hitEnemies: true, enemyDmg: 50 + lvl * 13, enemyKnock: 210,
            color: '#d4825c', enemyColor: '#ffc296'
          });
        } else if (stage === 5) {
          hazardCd = G.U.rand(9.5, 12.5);
          G.Hazards.add({
            kind: 'zone', x: pos.x, y: pos.y, r: 58, delay: 1.3,
            dmg: Math.max(4, pl.maxHp * 0.05), nonLethal: true,
            hitEnemies: true, enemyDmg: 45 + lvl * 12, enemyKnock: 160,
            color: '#78d8ff', enemyColor: '#c8f2ff', vis: 'pillar'
          });
        } else {
          hazardCd = G.U.rand(10.5, 14.0);
          G.Hazards.add({
            kind: 'zone', x: pos.x, y: pos.y, r: 64, delay: 1.25,
            dmg: Math.max(5, pl.maxHp * 0.06), nonLethal: true,
            hitEnemies: true, enemyDmg: 55 + lvl * 14, enemyKnock: 200,
            color: '#e8589c', enemyColor: '#ffb0d4'
          });
        }
      }
    }
  }

  function drawGroundLandmark(ctx, cam, t) {
    if (!landmark || landmark.stage !== G.World.stageIndex()) return;
    if (!cam.sees(landmark.x, landmark.y, 240)) return;
    const art = buildLandmarkArt(landmark.stage);
    const s = art.scale, w = art.ground.width * s, h = art.ground.height * s;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art.ground, Math.round(landmark.x - w / 2), Math.round(landmark.y - h / 2 + art.groundOy), w, h);
    const pulse = (Math.sin(t * 3.1) + 1) / 2;
    if (!landmark.activated) {
      ctx.globalAlpha = 0.25 + pulse * 0.22;
      ctx.strokeStyle = art.glowColor; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(landmark.x, landmark.y, landmark.r, landmark.r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      if (landmark.dwell > 0.02) {
        const k = Math.min(1, landmark.dwell / 0.55);
        ctx.globalAlpha = 0.85; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(landmark.x, landmark.y, landmark.r, landmark.r * 0.62, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
      }
    } else if (landmark.glowT > 0) {
      ctx.globalAlpha = Math.min(0.6, landmark.glowT * 0.3);
      ctx.strokeStyle = art.glowColor; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(landmark.x, landmark.y, landmark.r * 1.15, landmark.r * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function landmarkDrawable(cam) {
    if (!landmark || landmark.stage !== G.World.stageIndex()) return null;
    if (!cam.sees(landmark.x, landmark.y, 260)) return null;
    const lm = landmark;
    return {
      y: lm.y - 16,
      draw(ctx) {
        const art = buildLandmarkArt(lm.stage);
        const s = art.scale, w = art.body.width * s, h = art.body.height * s;
        ctx.save(); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(art.body, Math.round(lm.x - w / 2), Math.round(lm.y - h / 2 + art.bodyOy), w, h);
        ctx.restore();
      }
    };
  }

  function spawnPart(stage, w, h, any) {
    const y = any ? Math.random() * h : -12;
    if (stage === 0) return { x: Math.random() * w, y, vx: G.U.rand(-28, 12), vy: G.U.rand(24, 48), sz: 4, a: 0.6, c: Math.random() < 0.2 ? '#ffb8c8' : '#7cd85e' };
    if (stage === 1) return { x: any ? Math.random() * w : w + 16, y: Math.random() * h, vx: G.U.rand(-95, -55), vy: G.U.rand(8, 24), sz: 3, a: 0.48, c: '#f2d088' };
    if (stage === 2) return { x: Math.random() * w, y: Math.random() * h, vx: G.U.rand(10, 24), vy: G.U.rand(-6, 6), sz: 8, a: 0.14, c: '#c8eef5' };
    if (stage === 3) return { x: any ? Math.random() * w : -16, y: Math.random() * h, vx: G.U.rand(55, 95), vy: G.U.rand(-8, 8), sz: 4, a: 0.42, c: Math.random() < 0.22 ? '#ffe46b' : '#eef8ff' };
    if (stage === 4) return { x: Math.random() * w, y, vx: G.U.rand(-22, 18), vy: G.U.rand(20, 40), sz: 3, a: 0.46, c: Math.random() < 0.3 ? '#ffa860' : '#d49a7c' };
    if (stage === 5) return { x: Math.random() * (w + 160), y, vx: -135, vy: 640, sz: 2, a: 0.42, c: '#b8dcf8' };
    if (stage === 6) return { x: Math.random() * w, y: Math.random() * h, vx: G.U.rand(-10, 10), vy: G.U.rand(-22, -8), sz: 3, a: 0.5, c: Math.random() < 0.4 ? '#d88aff' : '#96f0b0' };
    if (stage === 7) return { x: Math.random() * w, y: Math.random() * h, vx: G.U.rand(-12, 12), vy: G.U.rand(-18, -6), sz: 3, a: 0.45, c: Math.random() < 0.35 ? '#c884ff' : '#80e88c' };
    if (stage === 8) return { x: Math.random() * w, y: any ? Math.random() * h : h + 8, vx: G.U.rand(-10, 14), vy: G.U.rand(-28, -14), sz: 3, a: 0.34, c: '#d8f2ff' };
    return { x: Math.random() * w, y, vx: G.U.rand(-20, 20), vy: G.U.rand(18, 42), sz: 3, a: 0.52, c: Math.random() < 0.45 ? '#ff9452' : '#d8688c' };
  }

  function drawOverlay(ctx, w, h, dt) {
    const stage = G.World.stageIndex();
    if (stage < 0) { parts.length = 0; ripples.length = 0; return; }
    const fxLevel = G.Settings.fx;
    if (fxLevel === 0) return;
    const calm = G.Settings.get('calm');
    const mult = (calm ? 0.45 : 1) * (fxLevel === 1 ? 0.65 : 1);
    const rainActive = G.Weather?.current?.kind === 'rain';
    const wantBase = stage === 5 ? (rainActive ? 16 : 44) : stage === 2 ? 16 : 22;
    const want = Math.max(4, Math.round(wantBase * mult * Math.min(1.2, Math.max(0.5, w / 900))));

    const tints = [
      'rgba(255,232,160,0.03)', 'rgba(218,168,84,0.05)', 'rgba(130,192,208,0.08)',
      'rgba(180,214,255,0.05)', 'rgba(168,88,52,0.05)', 'rgba(22,42,72,0.09)',
      'rgba(78,38,110,0.08)', 'rgba(24,52,32,0.06)', 'rgba(50,108,168,0.04)', 'rgba(110,38,44,0.07)'
    ];
    ctx.save();
    ctx.fillStyle = tints[stage] || 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, w, h);

    while (parts.length < want) parts.push(spawnPart(stage, w, h, true));
    if (parts.length > want + 4) parts.length = want;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > h + 20 || p.y < -25 || p.x < -40 || p.x > w + 180) {
        if (stage === 5 && Math.random() < 0.35 && ripples.length < 10) ripples.push({ x: Math.random() * w, y: Math.random() * h, r: 2, a: 0.45 });
        parts[i] = spawnPart(stage, w, h, false);
        continue;
      }
      ctx.globalAlpha = p.a; ctx.fillStyle = p.c;
      if (stage === 5) ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 11);
      else if (stage === 0) ctx.fillRect(Math.round(p.x), Math.round(p.y), 5, 3);
      else if (stage === 2) ctx.fillRect(Math.round(p.x), Math.round(p.y), 22, 8);
      else if (stage === 3) ctx.fillRect(Math.round(p.x), Math.round(p.y), 14, 3);
      else ctx.fillRect(Math.round(p.x), Math.round(p.y), p.sz, p.sz);
    }
    if (stage === 5 && ripples.length) {
      ctx.strokeStyle = '#9fe0ff'; ctx.lineWidth = 1.5;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += dt * 26; rp.a -= dt * 0.7;
        if (rp.a <= 0) { ripples.splice(i, 1); continue; }
        ctx.globalAlpha = rp.a;
        ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHUD(ctx, w, h, pl) {
    if (!pl || pl.dead) return;
    const touch = G.Touch.active;
    const portrait = h > w * 1.15;
    const safeTop = portrait ? Math.min(44, G.Touch.safeArea().top) : 0;

    const stage = G.World.stageIndex();
    if (landmark && !landmark.activated && landmark.stage === stage && !G.Camera.sees(landmark.x, landmark.y, -48)) {
      const sx = (landmark.x - G.Camera.left()) * G.Camera.scale;
      const sy = (landmark.y - G.Camera.top()) * G.Camera.scale;
      const dx = sx - w / 2, dy = sy - h / 2, ang = Math.atan2(dy, dx);
      const padX = 54, padTop = portrait ? 196 + safeTop : 90, padBot = touch ? 138 : 96;
      const rx = w / 2 - padX, ry = (h - padTop - padBot) / 2;
      const cx = w / 2, cy = padTop + ry;
      const scale = Math.min(Math.abs(rx / (Math.cos(ang) || 1e-4)), Math.abs(ry / (Math.sin(ang) || 1e-4)));
      let ix = G.U.clamp(cx + Math.cos(ang) * scale, padX, w - padX);
      let iy = G.U.clamp(cy + Math.sin(ang) * scale, padTop, h - padBot);
      const attrW = portrait ? 158 : 184;
      if (ix > w - attrW - 44 && iy < (portrait ? 310 + safeTop : 260)) iy = Math.max(iy, portrait ? 320 + safeTop : 270);
      const distM = Math.max(1, Math.round(G.U.dist(pl.x, pl.y, landmark.x, landmark.y) / 16));
      const def = STAGES[stage];

      ctx.save(); ctx.translate(ix, iy);
      const lbl = `${def.landmarkName} ${distM}m`;
      ctx.font = '700 10px "Segoe UI",system-ui,sans-serif';
      const tw = ctx.measureText(lbl).width + 22;
      G.HUD.roundRect(ctx, -tw / 2, -12, tw, 24, 12);
      ctx.fillStyle = 'rgba(8,14,26,0.78)'; ctx.fill();
      ctx.strokeStyle = def.accent; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = def.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(lbl, 0, 0.5);
      ctx.rotate(ang); ctx.fillStyle = def.accent;
      ctx.beginPath(); ctx.moveTo(tw / 2 + 8, 0); ctx.lineTo(tw / 2 + 1, -5); ctx.lineTo(tw / 2 + 1, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    if (buffs.length) {
      ctx.save();
      const bx = w / 2, by = portrait ? h - (touch ? 152 : 122) : h - 108;
      const b = buffs[0];
      const names = { willOfFire: '火之意志', sandBarrier: '砂暴護身', bloodMist: '血霧迅斬', raikageMode: '雷遁模式', curseMark: '咒印解放', fateResonance: '宿命共鳴', allianceChakra: '聯軍查克拉' };
      const colors = { willOfFire: '#ffd46b', sandBarrier: '#f0c870', bloodMist: '#8cf0ff', raikageMode: '#ffe46b', curseMark: '#d486ff', fateResonance: '#76ccff', allianceChakra: '#ffcf68' };
      const txt = `${names[b.id] || '共鳴'} ${Math.ceil(b.t)}s`;
      ctx.font = '700 11px "Segoe UI",system-ui,sans-serif';
      const tw = ctx.measureText(txt).width + 24;
      G.HUD.roundRect(ctx, bx - tw / 2, by - 11, tw, 22, 11);
      ctx.fillStyle = 'rgba(10,16,30,0.82)'; ctx.fill();
      ctx.strokeStyle = colors[b.id] || '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = colors[b.id] || '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, bx, by + 0.5);
      ctx.restore();
    }

    if (banner) {
      const def = STAGES[banner.stage];
      const alpha = Math.max(0, Math.min(Math.min(1, banner.t / 0.35), Math.min(1, (banner.dur - banner.t) / 0.45)));
      const bw = Math.min(w - 28, 340), bh = 58, bx = (w - bw) / 2, by = portrait ? 205 + safeTop : 96;
      ctx.save(); ctx.globalAlpha = alpha;
      G.HUD.roundRect(ctx, bx, by, bw, bh, 10);
      ctx.fillStyle = 'rgba(8,12,22,0.86)'; ctx.fill();
      ctx.strokeStyle = def.accent; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = def.color; ctx.fillRect(bx + 18, by + 5, bw - 36, 2); ctx.fillRect(bx + 18, by + bh - 7, bw - 36, 2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 10px "Segoe UI",system-ui,sans-serif'; ctx.fillStyle = def.accent;
      ctx.fillText(def.act + ' · 場地切換', w / 2, by + 20);
      ctx.font = '800 18px "Segoe UI",system-ui,sans-serif'; ctx.fillStyle = '#ffffff';
      ctx.fillText(def.name, w / 2, by + 39);
      ctx.restore();
    }
  }

  return {
    STAGES, reset, onRunStart, onStageChange, update,
    drawGroundLandmark, landmarkDrawable, drawOverlay, drawHUD,
    get landmark() { return landmark; },
    get activeBuffs() { return buffs.map(b => ({ id: b.id, t: b.t })); }
  };
})();
