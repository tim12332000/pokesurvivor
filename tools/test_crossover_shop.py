"""Verify non-Naruto mystery silhouette coin shop end-to-end and capture screenshots."""
from __future__ import annotations

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
import time

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.omx' / 'state' / 'crossover-shop'
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'

FREE_NARUTO = [30001, 30002, 30006, 30007, 30009, 30010, 30011, 30012, 30016, 30017, 30022, 30023, 30024, 30027, 30028]
PAID_HEROES = [30013, 30014, 30015, 30018, 30019, 30020, 30021, 30025, 30026]
ALL_HEROES = FREE_NARUTO + PAID_HEROES
NON_NARUTO_NAMES = ['乙骨憂太', '石流龍', '烏鷺亨子', 'Freeze', 'Firzen', 'Julian', 'Firen', '牛頓', '愛因斯坦']


class QuietHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        pass


def start_server():
    srv = ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler)
    port = srv.server_address[1]
    t = Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv, port


def wait_game(target):
    target.wait_for_function(
        'typeof G !== "undefined" && window.PS_REDRAWN_READY && G.DB?.save && document.getElementById("boot")?.classList.contains("hidden")',
        timeout=35000,
    )
    if target.locator('#tap-start').is_visible():
        target.locator('#tap-start').click()
    target.wait_for_function(
        'document.querySelector("#scr-menu") && !document.querySelector("#scr-menu").classList.contains("hidden")',
        timeout=15000,
    )


def analyze_canvas(target, selector):
    return target.evaluate(
        """(sel) => {
          const c = document.querySelector(sel);
          if (!c) return null;
          const ctx = c.getContext('2d');
          const d = ctx.getImageData(0, 0, c.width, c.height).data;
          let opaque = 0, black = 0, nonBlack = 0;
          for (let i = 0; i < d.length; i += 4) {
            const a = d[i + 3];
            if (a > 20) {
              opaque++;
              if (d[i] <= 4 && d[i + 1] <= 4 && d[i + 2] <= 4) black++;
              else nonBlack++;
            }
          }
          const total = c.width * c.height;
          return { width: c.width, height: c.height, opaque, black, nonBlack, opaquePct: +(opaque / total * 100).toFixed(1) };
        }""",
        selector,
    )


def wait_canvas_opaque(target, selector, min_px=40, timeout=15.0):
    t0 = time.monotonic()
    last = None
    while time.monotonic() - t0 < timeout:
        last = analyze_canvas(target, selector)
        if last and last['opaque'] >= min_px:
            return last
        target.wait_for_timeout(120)
    return last


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv, port = start_server()
    errors = []
    report = {'errors': errors}

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, headless=True)

            # ---- 1. Mobile portrait entry (.omx/portrait.html) ----
            ctx = browser.new_context(
                viewport={'width': 390, 'height': 844},
                is_mobile=True,
                has_touch=True,
                service_workers='block',
            )
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(f'portrait: {e}'))
            page.goto(f'http://127.0.0.1:{port}/.omx/portrait.html?lang=zh-TW', wait_until='domcontentloaded')
            page.wait_for_selector('#portrait-game')
            frame = page.frame(name='portrait-game') or page.frames[1]
            wait_game(frame)

            # Wait for all cards to be populated and sprites rendered
            coins = frame.evaluate('G.DB.save.coins')
            start_coins = frame.evaluate('G.DB.START_COINS')
            assert start_coins == 1000, f'Expected START_COINS=1000, got {start_coins}'
            # Fresh save starts with 1000 coins; menu open immediately triggers existing 'own1' achievement (+100).
            assert coins == 1100 and frame.evaluate('Boolean(G.DB.save.ach?.own1)'), f'Unexpected fresh coins: {coins}'
            order = frame.evaluate('[...G.Naruto.availableDexes]')
            assert order == ALL_HEROES, f'Unexpected roster order: {order}'

            # Check free Naruto unlocked, paid non-Naruto locked with ??? and 1,000
            for dex in FREE_NARUTO:
                card = frame.locator(f'[data-quick-naruto="{dex}"]')
                assert card.get_attribute('data-locked') == 'false', f'Free Naruto {dex} should be unlocked'
            for dex in PAID_HEROES:
                card = frame.locator(f'[data-quick-naruto="{dex}"]')
                assert card.get_attribute('data-locked') == 'true', f'Non-Naruto {dex} should be locked'
                assert card.locator('b').inner_text().strip() == '???', f'Locked {dex} name leaked'
                sel_text = card.locator('.naruto-selection').inner_text().strip()
                assert '1,000' in sel_text, f'Locked {dex} price missing: {sel_text!r}'
                assert card.locator('.naruto-selection').is_visible(), f'Mobile price pill hidden for {dex}'

            # Verify every locked card renders as a clean pure-black silhouette (not blank, not full-rect)
            silhouettes = {}
            for dex in PAID_HEROES:
                card = frame.locator(f'[data-quick-naruto="{dex}"]')
                card.scroll_into_view_if_needed()
                info = wait_canvas_opaque(frame, f'[data-quick-naruto="{dex}"] canvas', min_px=40)
                assert info and info['opaque'] >= 40, f'Silhouette blank for {dex}: {info}'
                assert info['nonBlack'] == 0, f'Silhouette NOT pure black for {dex}: {info}'
                assert info['opaquePct'] < 92.0, f'Silhouette looks like full rectangle for {dex}: {info}'
                silhouettes[str(dex)] = info
            report['portraitSilhouettes'] = silhouettes

            # Scroll back to top and screenshot initial portrait state (before purchase)
            frame.evaluate('document.querySelector("#naruto-quick-pick .naruto-grid").scrollTop = 0; document.querySelector("#scr-menu").scrollTop = 0;')
            frame.wait_for_timeout(150)
            assert frame.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Horizontal overflow on portrait'
            page.screenshot(path=str(OUT / 'portrait-initial.png'))

            # Scroll grid to bottom to show silhouettes + price pills on mobile portrait
            frame.evaluate('const g = document.querySelector("#naruto-quick-pick .naruto-grid"); g.scrollTop = g.scrollHeight; document.querySelector("#scr-menu").scrollTop = 0;')
            frame.wait_for_timeout(200)
            page.screenshot(path=str(OUT / 'portrait-locked-grid.png'))

            # 2. Click locked Uro (30015) -> shop preview, partner unchanged, kit hidden, Buy visible, Play hidden
            uro_card = frame.locator('[data-quick-naruto="30015"]')
            uro_card.click()
            frame.wait_for_timeout(250)
            assert frame.evaluate('G.DB.save.partner') == 30001, 'Clicking locked hero must not change partner'
            assert frame.locator('.launch-detail').get_attribute('data-locked') == 'true'
            assert frame.locator('.launch-detail .launch-name').inner_text().strip() == '???'
            assert frame.locator('.launch-kit').is_hidden(), 'Skill kit must be hidden for locked hero'
            assert frame.locator('#scr-menu [data-go="play"]').is_hidden(), 'Play button must be hidden for locked hero'
            assert frame.locator('#naruto-buy-btn').is_visible(), 'Buy button must be visible for locked hero'
            uro_preview = wait_canvas_opaque(frame, '.launch-portrait canvas', min_px=200)
            assert uro_preview and uro_preview['nonBlack'] == 0 and uro_preview['opaquePct'] < 92.0, f'Uro preview bad silhouette: {uro_preview}'
            report['uroPreviewSilhouette'] = uro_preview
            page.screenshot(path=str(OUT / 'portrait-inspect-locked.png'))

            # 3. Upgrades dropdown must not include locked non-Naruto heroes; modal note must not leak names
            frame.locator('#scr-menu [data-go="upgrades"]').click()
            frame.wait_for_timeout(120)
            upg_opts = frame.locator('#upg-mon option').evaluate_all('(els) => els.map(e => +e.value)')
            assert all(d not in PAID_HEROES for d in upg_opts), f'Locked heroes leaked into upgrades: {upg_opts}'
            frame.locator('#scr-upgrades [data-back]').click()
            frame.locator('#btn-naruto').click()
            frame.wait_for_timeout(150)
            note_txt = frame.locator('#scr-naruto .naruto-grid + .note').inner_text()
            for nm in NON_NARUTO_NAMES:
                assert nm not in note_txt, f'Modal note leaked locked hero name {nm}: {note_txt}'
            frame.locator('#naruto-close').click()

            # Re-inspect Uro and buy her (1st purchase: 1100 -> 100)
            frame.locator('[data-quick-naruto="30015"]').click()
            frame.wait_for_timeout(150)
            frame.locator('#naruto-buy-btn').click()
            frame.wait_for_timeout(350)
            assert frame.evaluate('G.DB.save.coins') == 100, 'Coins should drop 1100 -> 100 after 1st buy'
            assert frame.evaluate('G.DB.save.partner') == 30015, 'Bought hero should become partner'
            assert frame.evaluate('Boolean(G.DB.save.shopHeroes[30015])') is True
            assert frame.locator('.launch-detail').get_attribute('data-locked') == 'false'
            assert frame.locator('.launch-detail .launch-name').inner_text().strip() == '烏鷺亨子'
            assert frame.locator('#scr-menu [data-go="play"]').is_visible()
            assert frame.locator('#naruto-buy-btn').is_hidden()
            assert frame.locator('.launch-kit').is_visible()

            # Wait for unlocked color portrait to load and capture screenshot
            frame.wait_for_timeout(600)
            page.screenshot(path=str(OUT / 'portrait-after-unlock.png'))

            # Upgrades should now include 30015 and exclude other 8 paid heroes
            frame.locator('#scr-menu [data-go="upgrades"]').click()
            upg_opts = frame.locator('#upg-mon option').evaluate_all('(els) => els.map(e => +e.value)')
            assert 30015 in upg_opts, 'Unlocked hero missing from upgrades'
            assert all(d not in upg_opts for d in PAID_HEROES if d != 30015), f'Still-locked hero in upgrades: {upg_opts}'
            frame.locator('#scr-upgrades [data-back]').click()

            # All 8 remaining locked heroes now cost 2,000
            for dex in PAID_HEROES:
                if dex == 30015:
                    continue
                sel_text = frame.locator(f'[data-quick-naruto="{dex}"] .naruto-selection').inner_text().strip()
                assert '2,000' in sel_text, f'Expected 2,000 after 1st buy for {dex}, got {sel_text!r}'

            # 5. Try buying 2nd hero with 100 coins (< 2000) -> fails cleanly
            frame.locator('[data-quick-naruto="30013"]').click()
            frame.wait_for_timeout(100)
            assert frame.locator('#naruto-buy-btn').get_attribute('aria-disabled') == 'true'
            frame.locator('#naruto-buy-btn').click(force=True)
            frame.wait_for_timeout(120)
            assert frame.evaluate('G.DB.save.coins') == 100
            assert frame.evaluate('!G.DB.save.shopHeroes[30013]')
            assert frame.locator('.launch-detail').get_attribute('data-locked') == 'true'

            # 6. Progressive pricing 2000 -> 3000 -> ... -> 9000
            remaining = [d for d in PAID_HEROES if d != 30015]
            expected_prices = [2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000]
            assert len(remaining) == len(expected_prices)
            frame.evaluate('G.DB.save.coins = 44000; G.DB.commit(); G.UI.refreshCoins();')
            charged = []
            for dex, exp in zip(remaining, expected_prices):
                before = frame.evaluate('G.DB.save.coins')
                assert frame.evaluate('G.Naruto.nextUnlockPrice()') == exp
                frame.locator(f'[data-quick-naruto="{dex}"]').click()
                frame.locator('#naruto-buy-btn').click()
                after = frame.evaluate('G.DB.save.coins')
                assert before - after == exp, f'Expected charge {exp} for {dex}, got {before - after}'
                charged.append(before - after)
            assert frame.evaluate('G.DB.save.coins') == 0
            report['chargedPrices'] = [1000] + charged

            # 7. Reload persists all unlocked heroes and coin balance
            frame.evaluate('G.DB.save.coins = 1234; G.DB.commit();')
            page.reload(wait_until='domcontentloaded')
            page.wait_for_selector('#portrait-game')
            frame = page.frame(name='portrait-game') or page.frames[1]
            wait_game(frame)
            assert frame.evaluate('G.DB.save.coins') == 1234
            assert frame.evaluate('G.Naruto.purchasedCount()') == len(PAID_HEROES)
            for dex in PAID_HEROES:
                assert frame.locator(f'[data-quick-naruto="{dex}"]').get_attribute('data-locked') == 'false'
            ctx.close()

            # ---- 2. Desktop wide screenshot (fresh save) ----
            ctx_d = browser.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block')
            page_d = ctx_d.new_page()
            page_d.on('pageerror', lambda e: errors.append(f'desktop: {e}'))
            page_d.goto(f'http://127.0.0.1:{port}/.omx/digimon.html?lang=zh-TW&layout=wide', wait_until='domcontentloaded')
            wait_game(page_d)
            for dex in PAID_HEROES:
                page_d.locator(f'[data-quick-naruto="{dex}"]').scroll_into_view_if_needed()
                wait_canvas_opaque(page_d, f'[data-quick-naruto="{dex}"] canvas', min_px=40)
            page_d.locator('[data-quick-naruto="30025"]').click()
            wait_canvas_opaque(page_d, '.launch-portrait canvas', min_px=200)
            page_d.evaluate('const g = document.querySelector("#naruto-quick-pick .naruto-grid"); g.scrollTop = g.scrollHeight;')
            page_d.wait_for_timeout(200)
            page_d.screenshot(path=str(OUT / 'desktop-locked-shop.png'))

            # 8. Legacy untouched 500-coin save migration
            page_d.evaluate("""() => {
              const s = G.DB.save;
              s.coins = 500;
              s.shopHeroes = {};
              s.crossoverShopMigrated = false;
              s.stats.runs = 0;
              s.pupg = {};
              s.owned[30013] = { at: 1, from: 'starter' };
              s.partner = 30013;
              s.starter = 30013;
              G.DB.commit();
            }""")
            page_d.reload(wait_until='domcontentloaded')
            wait_game(page_d)
            assert page_d.evaluate('G.DB.save.coins') == 1000, 'Legacy untouched 500 save should migrate to 1000'
            assert page_d.evaluate('G.DB.save.partner') == 30001, 'Legacy locked partner should fallback to 30001'
            assert page_d.evaluate('!G.DB.save.owned[30013]'), 'Legacy starter grant on paid hero should be removed'
            assert page_d.evaluate('!G.Naruto.isUnlocked(30013)')
            ctx_d.close()

            # 9. URL ?hero= trial unlock for BOT/tests (not persisted in shopHeroes)
            for dex in [30013, 30025]:
                ctx_b = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, service_workers='block')
                page_b = ctx_b.new_page()
                page_b.on('pageerror', lambda e: errors.append(f'bot-{dex}: {e}'))
                page_b.goto(f'http://127.0.0.1:{port}/.omx/digimon.html?lang=zh-TW&hero={dex}', wait_until='domcontentloaded')
                wait_game(page_b)
                assert page_b.evaluate('G.DB.save.partner') == dex
                assert page_b.evaluate(f'G.Naruto.isUnlocked({dex})') is True
                assert page_b.evaluate(f'!G.DB.save.shopHeroes[{dex}]'), 'Trial unlock must not persist to shopHeroes'
                page_b.locator('#scr-menu [data-go="play"]').click()
                page_b.wait_for_function(f'G.Game.state === "playing" && G.Game.player?.dex === {dex}', timeout=25000)
                ctx_b.close()

            browser.close()
    finally:
        srv.shutdown()

    assert not errors, f'JS errors: {errors}'
    report['ok'] = True
    (OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'ok': True, 'chargedPrices': report['chargedPrices'], 'errors': 0}, ensure_ascii=False))


if __name__ == '__main__':
    main()
