/* ============ updater.js — 版本比對與手動刷新更新 ============
 * 每次建置 / 上架（tools/build_digimon_site.py、tools/publish_mod_pages.py）
 * 會將同一組版號寫入：
 *   1) .omx/digimon.html 的 <meta name="ps-version" content="vYYYY.MM.DD-xxxxxxxx">
 *   2) 網站根目錄的 version.json（{"v": "...", "at": "..."}）
 *
 * 玩家點開遊戲網頁時立即比對本頁版號與伺服器 version.json：
 *   - 若有新版本上架，顯示「發現新版本」提示橫幅，點「立即刷新」會清除程式碼快取
 *     並帶新版號參數重新載入最外層頁面（含 portrait.html 外框），確保刷到最新版。
 *   - 主選單角落顯示目前版號，點擊可手動檢查更新；進入戰鬥時自動隱藏不干擾操作。
 *   - 若伺服器 version.json 標記 force: true，保留強制存檔並倒數重載機制。
 */
G.Updater = (() => {
  const EVERY = 3 * 60 * 1000, VISIBILITY_COOLDOWN = 30 * 1000, FORCED = 10;

  function readLocalVersion() {
    const meta = document.querySelector('meta[name="ps-version"]');
    const fromMeta = meta ? (meta.getAttribute('content') || '').trim() : '';
    if (fromMeta) return fromMeta;
    const tag = document.querySelector('script[src*="app.min.js?v="]');
    return tag ? ((tag.getAttribute('src') || '').match(/v=([0-9a-f]+)/) || [])[1] || null : null;
  }

  const mine = readLocalVersion();
  const forceCheck = new URLSearchParams(location.search).get('checkUpdate') === '1';
  const enabled = !!mine && location.protocol.startsWith('http') && (mine !== 'dev' || forceCheck);

  let pending = false, forced = false, remoteVersion = null, dismissedVersion = null;
  let lastCheck = 0, timer = 0, counting = false, refreshing = false;
  let bannerEl = null, badgeEl = null;

  function lang() {
    const l = (typeof G === 'object' && G.I18n && G.I18n.lang) || document.documentElement.lang || 'zh-TW';
    if (l.startsWith('zh')) return 'zh';
    if (l.startsWith('es')) return 'es';
    return 'en';
  }

  function msg(key, vars = {}) {
    const dict = {
      zh: {
        title: '發現新版本',
        current: '目前版本 {mine}',
        hint: '點擊立即更新到最新版',
        refresh: '立即刷新',
        updating: '更新中…',
        close: '稍後再說',
        upToDate: '目前已是最新版本 ({mine})',
        checking: '正在檢查版本…',
        checkFail: '無法檢查版本，請確認網路連線',
        badgeTitle: '點擊檢查遊戲更新',
        badgeNew: '有新版本可更新',
        forcedToast: '強制更新：正在儲存進度，將於 {n} 秒後重新載入…',
      },
      en: {
        title: 'New version available',
        current: 'Current {mine}',
        hint: 'Tap to refresh to the latest build',
        refresh: 'Refresh now',
        updating: 'Updating…',
        close: 'Later',
        upToDate: 'Already up to date ({mine})',
        checking: 'Checking for updates…',
        checkFail: 'Could not check for updates',
        badgeTitle: 'Click to check for updates',
        badgeNew: 'Update available',
        forcedToast: 'Required update: saving progress and reloading in {n}s…',
      },
      es: {
        title: 'Nueva versión disponible',
        current: 'Actual {mine}',
        hint: 'Pulsa para actualizar a la última versión',
        refresh: 'Actualizar ahora',
        updating: 'Actualizando…',
        close: 'Más tarde',
        upToDate: 'Ya tienes la última versión ({mine})',
        checking: 'Comprobando versión…',
        checkFail: 'No se pudo comprobar la versión',
        badgeTitle: 'Pulsa para comprobar actualizaciones',
        badgeNew: 'Actualización disponible',
        forcedToast: 'Actualización obligatoria: guardando y recargando en {n} s…',
      },
    };
    let text = (dict[lang()] || dict.zh)[key] || key;
    for (const [k, v] of Object.entries(vars)) text = text.replace('{' + k + '}', v);
    return text;
  }

  function cleanReloadParam() {
    try {
      const url = new URL(location.href);
      if (!url.searchParams.has('_v')) return;
      url.searchParams.delete('_v');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    } catch (e) {}
  }

  function ensureBanner() {
    if (bannerEl) return bannerEl;
    const el = document.createElement('div');
    el.id = 'ps-update-banner';
    el.className = 'ps-update-banner hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('translate', 'no');
    el.innerHTML =
      '<div class="ps-upd-copy">' +
        '<div class="ps-upd-head">' +
          '<span class="ps-upd-dot" aria-hidden="true"></span>' +
          '<strong class="ps-upd-title"></strong>' +
          '<code class="ps-upd-ver"></code>' +
        '</div>' +
        '<div class="ps-upd-sub"></div>' +
      '</div>' +
      '<div class="ps-upd-actions">' +
        '<button type="button" id="ps-update-btn" class="btn gold small ps-upd-btn"></button>' +
        '<button type="button" id="ps-update-close" class="ps-upd-close" aria-label="Close">×</button>' +
      '</div>';
    document.body.appendChild(el);
    el.querySelector('#ps-update-btn').addEventListener('click', () => reload());
    el.querySelector('#ps-update-close').addEventListener('click', () => {
      dismissedVersion = remoteVersion;
      el.classList.add('hidden');
      syncBadge();
    });
    bannerEl = el;
    return el;
  }

  function showBanner() {
    if (!pending || !remoteVersion) return;
    const el = ensureBanner();
    el.querySelector('.ps-upd-title').textContent = msg('title');
    el.querySelector('.ps-upd-ver').textContent = remoteVersion;
    el.querySelector('.ps-upd-sub').textContent = msg('current', { mine }) + ' · ' + msg('hint');
    const btn = el.querySelector('#ps-update-btn');
    btn.textContent = refreshing ? msg('updating') : msg('refresh');
    btn.disabled = refreshing;
    el.querySelector('#ps-update-close').title = msg('close');
    el.classList.remove('hidden');
    syncBadge();
  }

  function ensureBadge() {
    if (badgeEl || !mine) return badgeEl;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'ps-version-badge';
    btn.className = 'ps-version-badge';
    btn.setAttribute('translate', 'no');
    btn.addEventListener('click', async () => {
      if (pending && remoteVersion) {
        dismissedVersion = null;
        showBanner();
        return;
      }
      if (!enabled) {
        if (G.UI && G.UI.toast) G.UI.toast(msg('upToDate', { mine }), 1800);
        return;
      }
      if (G.UI && G.UI.toast) G.UI.toast(msg('checking'), 1200);
      const res = await check({ manual: true });
      if (res === 'update') {
        dismissedVersion = null;
        showBanner();
      } else if (res === 'same') {
        if (G.UI && G.UI.toast) G.UI.toast(msg('upToDate', { mine }), 2000);
      } else if (res === 'error') {
        if (G.UI && G.UI.toast) G.UI.toast(msg('checkFail'), 2200);
      }
    });
    document.body.appendChild(btn);
    badgeEl = btn;
    return btn;
  }

  function syncBadge() {
    const btn = ensureBadge();
    if (!btn) return;
    const inUi = !G.Game || G.Game.state === 'ui';
    btn.classList.toggle('hidden', !inUi);
    btn.classList.toggle('has-update', !!(pending && remoteVersion));
    btn.textContent = pending && remoteVersion ? (mine + ' · ↑') : mine;
    btn.title = pending && remoteVersion ? msg('badgeNew') : msg('badgeTitle');
  }

  async function check(opts = {}) {
    if (!enabled) return 'disabled';
    if (pending && !opts.manual) return 'update';
    lastCheck = Date.now();
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return 'error';
      const j = await r.json();
      const next = j && typeof j.v === 'string' ? j.v.trim() : '';
      if (!next) return 'error';
      if (next !== mine) {
        const isNewerNotice = next !== remoteVersion;
        pending = true;
        remoteVersion = next;
        forced = !!j.force;
        console.log('[Updater] new version detected:', next, '(current:', mine + ')', forced ? 'FORCED' : '');
        if (isNewerNotice || next !== dismissedVersion) showBanner();
        else syncBadge();
        return 'update';
      }
      syncBadge();
      return 'same';
    } catch (e) {
      return 'error';
    }
  }

  async function clearCodeCaches() {
    if (!('caches' in window)) return;
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => !k.startsWith('ps-art-')).map(k => caches.delete(k)));
    } catch (e) {}
  }

  async function updateServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.race([
        Promise.all(regs.map(reg => reg.update().catch(() => {}))),
        new Promise(r => setTimeout(r, 1500)),
      ]);
    } catch (e) {}
  }

  async function reload() {
    if (refreshing) return;
    refreshing = true;
    if (bannerEl) {
      const btn = bannerEl.querySelector('#ps-update-btn');
      if (btn) { btn.textContent = msg('updating'); btn.disabled = true; }
    }
    const dirty = G.DB && G.DB.syncState && G.DB.syncState !== 'ok' && G.DB.syncState !== 'local';
    if (dirty && G.DB.flush) {
      try { await Promise.race([G.DB.flush(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
    }
    await Promise.all([clearCodeCaches(), updateServiceWorker()]);

    const stamp = remoteVersion || String(Date.now());
    let targetWin = window;
    try {
      if (window.top && window.top.location && window.top.location.href) targetWin = window.top;
    } catch (e) {
      targetWin = window;
    }
    try {
      const nextUrl = new URL(targetWin.location.href);
      nextUrl.searchParams.set('_v', stamp);
      targetWin.location.replace(nextUrl.href);
    } catch (e) {
      location.reload();
    }
  }

  function inRun() { return G.Game && G.Game.state !== 'ui' && G.Game.state !== 'over'; }

  function forceEnd() {
    counting = true;
    let n = FORCED;
    const tick = () => {
      if (!inRun()) { reload(); return; }
      if (n <= 0) {
        G.Game.quit();
        setTimeout(reload, 4000);
        return;
      }
      if (G.UI && G.UI.toast) G.UI.toast(msg('forcedToast', { n }), 1500);
      n--;
      setTimeout(tick, 1000);
    };
    tick();
  }

  function loop() {
    syncBadge();
    if (pending && forced && !counting && inRun()) { forceEnd(); return; }
    if (pending && forced && !counting && G.Game && G.Game.state === 'over') { reload(); return; }
    if (!pending && enabled && Date.now() - lastCheck > EVERY) check();
  }

  function init() {
    cleanReloadParam();
    syncBadge();
    if (!enabled) return;
    clearInterval(timer);
    timer = setInterval(loop, 2000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > VISIBILITY_COOLDOWN) check();
    });
    check();
  }

  return {
    init,
    check,
    reload,
    get pending() { return pending; },
    get version() { return mine; },
    get latestVersion() { return remoteVersion; },
  };
})();
