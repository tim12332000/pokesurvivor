"""Fast parallel headless evaluator for all 18 crossover heroes (no video recording).

Runs N worker processes in parallel at 10x speed with zero card-preview delay,
collecting dopamine metrics, pacing tension, skill share, cast/SFX health,
and walk animation integrity, then generates a self-contained interactive HTML report.

Usage:
  python tools/bot/eval_all_heroes.py
  python tools/bot/eval_all_heroes.py --workers 6 --runs 1 --seconds 240
  python tools/bot/eval_all_heroes.py --heroes 30012,30016,30022 --runs 3
"""
from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import statistics
import sys
from threading import Thread
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))

HEROES: list[tuple[int, str]] = [
    (30001, '漩渦鳴人'),
    (30002, '宇智波佐助'),
    (30006, '洛克李'),
    (30007, '我愛羅'),
    (30009, '天天'),
    (30010, '沛恩六道'),
    (30011, '手鞠'),
    (30012, '君麻呂'),
    (30013, '乙骨憂太'),
    (30014, '石流龍'),
    (30015, '烏鷺亨子'),
    (30016, '宇智波斑'),
    (30017, '奈良鹿丸'),
    (30018, 'Freeze 冰人'),
    (30019, 'Firzen 冰火人'),
    (30020, 'Julian 邪鬼'),
    (30021, 'Firen 火人'),
    (30022, '迪達拉'),
    (30023, '日向寧次'),
    (30024, '小南'),
    (30025, '牛頓'),
    (30026, '愛因斯坦'),
    (30027, '秋道丁次'),
    (30028, '白'),
    (30029, '桃地再不斬'),
]
HERO_MAP = dict(HEROES)
BOT_JS_PATH = ROOT / 'tools' / 'bot' / 'utility_bt_bot.js'
DEFAULT_OUT = ROOT / 'output' / 'bot-logs' / 'dopamine_all_heroes.html'


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class QuietServer(ThreadingHTTPServer):
    request_queue_size = 128


def evaluate_run(d: dict, extra: dict) -> dict:
    tl = d.get('timeline') or []
    s = d.get('summary') or {}
    t_sec = max(1.0, float(s.get('time', 0) or 1.0))
    dps_vals = [p.get('effDpsWindow', p.get('dpsWindow', 0)) for p in tl if p.get('t', 0) >= 10]
    if len(dps_vals) < 5:
        mean_dps = std_dps = peak_dps = cv = peak_ratio = gap_cv = accel = total = 0.0
        b_cnt = max_kill_2s = 0
    else:
        mean_dps = statistics.mean(dps_vals)
        std_dps = statistics.stdev(dps_vals)
        peak_dps = max(dps_vals)
        cv = std_dps / mean_dps if mean_dps > 0 else 0.0
        peak_ratio = peak_dps / mean_dps if mean_dps > 0 else 0.0
        thresh = max(450.0, mean_dps * 2.0)
        bursts, last_bt = [], -99.0
        for p in tl:
            w_dps = p.get('effDpsWindow', p.get('dpsWindow', 0))
            if w_dps >= thresh and p['t'] - last_bt >= 6.0:
                bursts.append((p['t'], w_dps))
                last_bt = p['t']
        gaps = [bursts[i][0] - bursts[i - 1][0] for i in range(1, len(bursts))]
        gap_cv = (statistics.stdev(gaps) / statistics.mean(gaps)) if len(gaps) >= 2 and statistics.mean(gaps) > 0 else 0.0
        kill_deltas = [max(0, tl[i]['kills'] - tl[i - 1]['kills']) for i in range(1, len(tl))]
        max_kill_2s = max(kill_deltas) if kill_deltas else 0
        early = [p.get('effDpsWindow', p.get('dpsWindow', 0)) for p in tl if 20 <= p['t'] <= 70]
        late = [p.get('effDpsWindow', p.get('dpsWindow', 0)) for p in tl if 120 <= p['t'] <= 185]
        early_m = statistics.mean(early) if early else 1.0
        late_m = statistics.mean(late) if late else 0.0
        accel = late_m / max(20.0, early_m)
        s_peak = min(28.0, math.log10(max(10.0, peak_dps)) / math.log10(12000.0) * 28.0)
        s_contrast = min(14.0, peak_ratio / 12.0 * 14.0) + min(10.0, cv / 2.6 * 10.0)
        b_cnt = len(bursts)
        b_fit = 1.0 if 3 <= b_cnt <= 9 else (b_cnt / 3.0 if b_cnt < 3 else max(0.4, 1.0 - (b_cnt - 9) * 0.08))
        s_cadence = b_fit * 14.0 + min(6.0, gap_cv * 8.0)
        s_clear = min(16.0, max_kill_2s / 24.0 * 16.0)
        s_accel = min(12.0, math.log2(max(1.0, accel)) / math.log2(25.0) * 12.0)
        legacy_total = round(s_peak + s_contrast + s_cadence + s_clear + s_accel, 1)

    skills_raw = d.get('skills') or {}
    sk_sorted = sorted(skills_raw.items(), key=lambda kv: kv[1].get('damage', 0), reverse=True)
    top_share = sk_sorted[0][1].get('damageSharePct', 0) if sk_sorted else 0.0
    max_casts = max(((k, v.get('casts', 0)) for k, v in skills_raw.items()), key=lambda x: x[1], default=('', 0))
    sfx_counts = extra.get('sfx') or {}
    top_sfx = sorted(sfx_counts.items(), key=lambda kv: kv[1], reverse=True)[:5]
    sfx_per_sec = {k: round(v / t_sec, 2) for k, v in top_sfx}
    max_sfx_rate = max(sfx_per_sec.values()) if sfx_per_sec else 0.0

    eff_dmg = round(s.get('effectiveDmgDealt', s.get('dmgDealt', 0)) or 0)
    raw_dmg = round(s.get('rawDmgDealt', s.get('dmgDealt', 0)) or 0)
    overkill = round(raw_dmg / max(1, eff_dmg), 2) if eff_dmg > 0 else 1.0

    total_hits = int(extra.get('totalHits', 0) or 0)
    hit_bins = extra.get('hitBins1s') or {}
    bins_int = {int(k): int(v) for k, v in hit_bins.items()}
    start_sec = 10 if int(t_sec) > 12 else 0
    end_sec = max(start_sec + 1, int(t_sec))
    seq = [bins_int.get(sec, 0) for sec in range(start_sec, end_sec)]
    active_span = max(1, len(seq))
    hits_per_sec = round(sum(seq) / active_span, 1)
    p50_hits_per_sec = round(float(statistics.median(seq)), 1) if seq else 0.0
    drought_secs = 0
    max_drought_sec = 0
    cur_zero = 0
    for c in seq:
        if c == 0:
            cur_zero += 1
        else:
            if cur_zero >= 2:
                drought_secs += cur_zero
            if cur_zero > max_drought_sec:
                max_drought_sec = cur_zero
            cur_zero = 0
    if cur_zero >= 2:
        drought_secs += cur_zero
    if cur_zero > max_drought_sec:
        max_drought_sec = cur_zero
    drought_pct = round(drought_secs / active_span * 100.0, 1)

    kills_val = int(s.get('kills', 0) or 0)
    lv_val = int(s.get('level', 0) or 0)
    max_combo = int(extra.get('maxCombo', 0) or 0)
    combo10_pct = float(extra.get('combo10Pct', 0.0) or 0.0)

    if len(dps_vals) < 5:
        legacy_total = 0.0
        micro_score = burst_score = harvest_score = growth_score = total = 0.0
    else:
        n_hit = min(1.0, math.log1p(hits_per_sec) / math.log1p(15.0))
        n_p50 = min(1.0, math.log1p(p50_hits_per_sec) / math.log1p(8.0))
        n_flow = max(0.0, min(1.0, 1.0 - drought_pct / 45.0))
        n_combo = (
            0.55 * min(1.0, combo10_pct / 85.0)
            + 0.45 * min(1.0, math.log1p(max_combo) / math.log1p(150.0))
        )
        micro_score = round((0.35 * n_hit + 0.20 * n_p50 + 0.20 * n_flow + 0.25 * n_combo) * 100.0, 1)

        n_pr = min(1.0, peak_ratio / 12.0)
        n_cv = min(1.0, cv / 2.4)
        n_contrast = 0.60 * n_pr + 0.40 * n_cv
        b_fit = 1.0 if 3 <= b_cnt <= 9 else (b_cnt / 3.0 if b_cnt < 3 else max(0.4, 1.0 - (b_cnt - 9) * 0.08))
        n_cad = 0.70 * b_fit + 0.30 * min(1.0, gap_cv / 0.75)
        n_clr = min(1.0, max_kill_2s / 24.0)
        burst_score = round((0.40 * n_contrast + 0.30 * n_cad + 0.30 * n_clr) * 100.0, 1)

        kpm = kills_val / max(1.0, t_sec / 60.0)
        n_kpm = min(1.0, kpm / 100.0)
        n_dmg = min(1.0, math.log10(max(1000.0, eff_dmg)) / math.log10(110000.0))
        harvest_score = round((0.55 * n_kpm + 0.45 * n_dmg) * 100.0, 1)

        n_acc = min(1.0, math.log2(max(1.0, accel)) / math.log2(14.0))
        n_lv = min(1.0, lv_val / 22.0)
        growth_score = round((0.65 * n_acc + 0.35 * n_lv) * 100.0, 1)

        hi_style = max(micro_score, burst_score)
        lo_style = min(micro_score, burst_score)
        total = round(0.38 * hi_style + 0.17 * lo_style + 0.25 * harvest_score + 0.20 * growth_score, 1)

    return {
        'score': total,
        'legacyScore': legacy_total,
        'microScore': micro_score,
        'burstScore': burst_score,
        'harvestScore': harvest_score,
        'growthScore': growth_score,
        'maxCombo': max_combo,
        'combo10Pct': combo10_pct,
        'totalHits': total_hits,
        'hitsPerSec': hits_per_sec,
        'p50HitsPerSec': p50_hits_per_sec,
        'droughtPct': drought_pct,
        'maxDroughtSec': max_drought_sec,
        'peakDps': round(peak_dps),
        'meanDps': round(mean_dps, 1),
        'peakRatio': round(peak_ratio, 1),
        'cv': round(cv, 2),
        'bursts': b_cnt,
        'gapCv': round(gap_cv, 2),
        'maxKill2s': max_kill_2s,
        'accel': round(accel, 1),
        'time': round(t_sec, 1),
        'lv': int(s.get('level', 0) or 0),
        'kills': int(s.get('kills', 0) or 0),
        'dmg': eff_dmg,
        'rawDmg': raw_dmg,
        'overkillRatio': overkill,
        'dead': bool(s.get('dead', False)),
        'minHp': round((s.get('minHpRatio', 0) or 0) * 100),
        'dmgTakenCount': int(s.get('damageTakenCount', 0) or 0),
        'topSkillShare': round(float(top_share), 1),
        'topSkills': [
            {
                'id': k,
                'rank': v.get('finalRank', 1),
                'damage': round(v.get('damage', 0) or 0),
                'share': round(float(v.get('damageSharePct', 0) or 0), 1),
                'casts': int(v.get('casts', 0) or 0),
            }
            for k, v in sk_sorted[:6]
        ],
        'maxCastRate': round(max_casts[1] / t_sec, 2),
        'maxCastSkill': max_casts[0],
        'sfxPerSec': sfx_per_sec,
        'maxSfxRate': max_sfx_rate,
        'walkRatioPct': extra.get('walkRatioPct', 0.0),
        'firstBossSpawnAt': extra.get('firstBossSpawnAt'),
        'firstBossKillAt': extra.get('firstBossKillAt'),
        'firstBossTTK': extra.get('firstBossTTK'),
        'errors': extra.get('errors', []),
    }


def worker_run(job: tuple[int, int, int, int, int]) -> dict:
    dex, run_idx, port, seconds, speed = job
    from test_animation_complete import CHROME
    from playwright.sync_api import sync_playwright

    bot_js = BOT_JS_PATH.read_text(encoding='utf8')
    url = f'http://127.0.0.1:{port}/.omx/digimon.html?lang=zh-TW&hero={dex}'
    t_wall0 = time.monotonic()

    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True)
        ctx = br.new_context(
            viewport={'width': 390, 'height': 844},
            is_mobile=True,
            has_touch=True,
            service_workers='block',
        )
        page = ctx.new_page()
        page_errors: list[str] = []
        page.on('pageerror', lambda e: page_errors.append(str(e)))
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_function(
            'window.PS_REDRAWN_READY && window.G?.Game && document.getElementById("boot").classList.contains("hidden")',
            timeout=35000,
        )
        if page.locator('#tap-start').is_visible():
            page.locator('#tap-start').click()
        quick = page.locator(f'[data-quick-naruto="{dex}"]')
        if quick.count() > 0:
            quick.first.click()
            page.wait_for_function(f'!(window.G?.NarutoAssets?.loading?.({dex}))', timeout=25000)

        page.evaluate('''() => {
          window.__diag = {
            sfx: {}, moveTicks: 0, walkTicks: 0,
            bossRef: null, firstBossSpawnAt: null, firstBossKillAt: null,
            totalHits: 0, hitBins1s: {},
            curCombo: 0, maxCombo: 0, lastHitAt: -99,
            activeTicks: 0, comboHotTicks: 0
          };
          if (G.Enemy && G.Enemy.prototype && G.Enemy.prototype.hurt) {
            const origEnemyHurt = G.Enemy.prototype.hurt;
            G.Enemy.prototype.hurt = function(...args) {
              const wasDead = !!this.dead;
              const hpBefore = Math.max(0, this.hp || 0);
              const shBefore = Math.max(0, this.shield || 0);
              const res = origEnemyHurt.apply(this, args);
              if (!wasDead && G.Game?.state === 'playing') {
                const hpAfter = Math.max(0, this.hp || 0);
                const shAfter = Math.max(0, this.shield || 0);
                if (hpBefore > hpAfter || shBefore > shAfter) {
                  const nowT = +(G.Game.st?.time || 0);
                  window.__diag.totalHits++;
                  const sec = Math.max(0, Math.floor(nowT));
                  window.__diag.hitBins1s[sec] = (window.__diag.hitBins1s[sec] || 0) + 1;
                  if (nowT - window.__diag.lastHitAt <= 2.0) {
                    window.__diag.curCombo++;
                  } else {
                    window.__diag.curCombo = 1;
                  }
                  window.__diag.lastHitAt = nowT;
                  if (window.__diag.curCombo > window.__diag.maxCombo) {
                    window.__diag.maxCombo = window.__diag.curCombo;
                  }
                }
              }
              return res;
            };
          }
          const origSfx = G.Audio.sfx;
          G.Audio.sfx = function(name, opts) {
            const k = name + (opts?.kind ? ':' + opts.kind : '');
            window.__diag.sfx[k] = (window.__diag.sfx[k] || 0) + 1;
            return origSfx.apply(this, arguments);
          };
          window.__diagTimer = setInterval(() => {
            const p = G.Game?.player;
            if (!p || p.dead || G.Game.state !== 'playing') return;
            const t = +(G.Game.st?.time || 0);
            if (t >= 10) {
              window.__diag.activeTicks++;
              if (window.__diag.curCombo >= 10 && (t - window.__diag.lastHitAt) <= 2.0) {
                window.__diag.comboHotTicks++;
              }
            }
            if (p.walking) {
              window.__diag.moveTicks++;
              if ((p.anim?.cur || '') === 'Walk') window.__diag.walkTicks++;
            }
            const enemies = G.EnemyMgr?.list || G.EnemyMgr?.all?.() || [];
            if (!window.__diag.bossRef) {
              const b = enemies.find(e => e && e.boss && !e.dead && e.hp > 0);
              if (b) {
                window.__diag.bossRef = b;
                window.__diag.firstBossSpawnAt = +t.toFixed(2);
              }
            } else if (window.__diag.firstBossKillAt === null) {
              const b = window.__diag.bossRef;
              if (b.dead || b.hp <= 0 || !enemies.includes(b)) {
                window.__diag.firstBossKillAt = +t.toFixed(2);
              }
            }
          }, 100);
        }''')

        page.evaluate(bot_js)
        page.evaluate(
            f'window.PSBot.setOverlay(false); window.PSBot.setCardPauseMs(0); window.PSBot.setCardHighlightMs(0); window.PSBot.startLiveLoop({speed}, "human");'
        )
        page.locator('#scr-menu [data-go="play"]').click()
        page.wait_for_function(f'G.Game.player?.dex === {dex} && G.Game.state === "playing"', timeout=25000)
        page.evaluate(f'window.PSBot.setSpeed({speed});')

        max_wall = max(55.0, (seconds / max(1, speed)) * 2.6 + 20.0)
        t0 = time.monotonic()
        while time.monotonic() - t0 < max_wall:
            st = page.evaluate('() => ({ t: G.Game.st?.time || 0, dead: !!G.Game.player?.dead, state: G.Game.state })')
            if st['dead'] or st['state'] == 'over' or st['t'] >= seconds:
                break
            time.sleep(0.25)

        extra = page.evaluate('''() => {
          clearInterval(window.__diagTimer);
          const d = window.__diag;
          const ttk = (d.firstBossSpawnAt != null && d.firstBossKillAt != null)
            ? Math.max(0.1, +(d.firstBossKillAt - d.firstBossSpawnAt).toFixed(1))
            : null;
          return {
            sfx: d.sfx,
            walkRatioPct: d.moveTicks > 0 ? Math.round(d.walkTicks / d.moveTicks * 1000) / 10 : 0,
            firstBossSpawnAt: d.firstBossSpawnAt,
            firstBossKillAt: d.firstBossKillAt,
            firstBossTTK: ttk,
            totalHits: d.totalHits,
            hitBins1s: d.hitBins1s,
            maxCombo: d.maxCombo,
            combo10Pct: d.activeTicks > 0 ? Math.round(d.comboHotTicks / d.activeTicks * 1000) / 10 : 0
          };
        }''')
        extra['errors'] = page_errors
        payload = page.evaluate(f'window.PSBot.exportLog(true, "fast-all-{dex}")')
        ctx.close()
        br.close()

    res = evaluate_run(payload, extra)
    res['dex'] = dex
    res['name'] = HERO_MAP.get(dex, f'dex{dex}')
    res['run'] = run_idx
    res['wallSec'] = round(time.monotonic() - t_wall0, 1)
    return res


def detect_flags(r: dict) -> list[dict]:
    flags = []
    if r['errors']:
        flags.append({'level': 'bad', 'text': f'JS錯誤({len(r["errors"])})'})
    if r['maxCastRate'] >= 8.0:
        flags.append({'level': 'bad', 'text': f'異常高頻施法({r["maxCastRate"]}/s)'})
    if r['maxSfxRate'] >= 15.0:
        flags.append({'level': 'bad', 'text': f'音效轟炸({r["maxSfxRate"]}/s)'})
    if r['walkRatioPct'] < 25.0 and r['time'] >= 60:
        flags.append({'level': 'bad', 'text': f'Walk佔比過低({r["walkRatioPct"]}%)'})
    if r['deadRate'] > 0.5:
        flags.append({'level': 'warn', 'text': f'易陣亡(活{round((1-r["deadRate"])*100)}%)'})
    elif r['minHp'] >= 88:
        flags.append({'level': 'warn', 'text': f'張力偏低(最低血{r["minHp"]}%)'})
    if r['peakRatio'] < 6.0 and r.get('microScore', 0.0) < 70.0:
        flags.append({'level': 'warn', 'text': f'輸出太平({r["peakRatio"]}x)'})
    if r['topSkillShare'] >= 65.0:
        flags.append({'level': 'warn', 'text': f'單招獨大({r["topSkillShare"]}%)'})
    if r.get('minBossTTK') is not None and r['minBossTTK'] < 4.0:
        flags.append({'level': 'warn', 'text': f'單場秒王({r["minBossTTK"]}s)'})
    elif r.get('firstBossTTK') is not None and r['firstBossTTK'] < 4.0:
        flags.append({'level': 'warn', 'text': f'首王秒殺({r["firstBossTTK"]}s)'})
    if r.get('firstBossTTK') is not None and r['firstBossTTK'] > 25.0:
        flags.append({'level': 'warn', 'text': f'首王偏慢({r["firstBossTTK"]}s)'})
    if r.get('overkillRatio', 1.0) >= 2.5:
        flags.append({'level': 'warn', 'text': f'溢傷膨脹({r["overkillRatio"]}x)'})
    if r.get('meanDps', 0) >= 2200:
        flags.append({'level': 'warn', 'text': f'有效DPS過高({r["meanDps"]})'})
    if not flags:
        flags.append({'level': 'ok', 'text': '全部健康'})
    return flags


def aggregate_hero(dex: int, runs: list[dict]) -> dict:
    avg = lambda k: statistics.mean(r[k] for r in runs)
    all_errors = [e for r in runs for e in r.get('errors', [])]
    rep = max(runs, key=lambda r: r['score'])
    ttks = [r['firstBossTTK'] for r in runs if r.get('firstBossTTK') is not None]
    avg_ttk = round(statistics.mean(ttks), 1) if ttks else None
    min_ttk = round(min(ttks), 1) if ttks else None
    row = {
        'dex': dex,
        'name': HERO_MAP.get(dex, f'dex{dex}'),
        'runs': len(runs),
        'score': round(avg('score'), 1),
        'legacyScore': round(avg('legacyScore'), 1),
        'microScore': round(avg('microScore'), 1),
        'burstScore': round(avg('burstScore'), 1),
        'harvestScore': round(avg('harvestScore'), 1),
        'growthScore': round(avg('growthScore'), 1),
        'maxCombo': round(avg('maxCombo')),
        'combo10Pct': round(avg('combo10Pct'), 1),
        'totalHits': round(avg('totalHits')),
        'hitsPerSec': round(avg('hitsPerSec'), 1),
        'p50HitsPerSec': round(avg('p50HitsPerSec'), 1),
        'droughtPct': round(avg('droughtPct'), 1),
        'maxDroughtSec': round(avg('maxDroughtSec'), 1),
        'peakDps': round(avg('peakDps')),
        'meanDps': round(avg('meanDps'), 1),
        'peakRatio': round(avg('peakRatio'), 1),
        'cv': round(avg('cv'), 2),
        'bursts': round(avg('bursts'), 1),
        'gapCv': round(avg('gapCv'), 2),
        'maxKill2s': round(avg('maxKill2s'), 1),
        'accel': round(avg('accel'), 1),
        'time': round(avg('time'), 1),
        'lv': round(avg('lv'), 1),
        'kills': round(avg('kills')),
        'dmg': round(avg('dmg')),
        'rawDmg': round(avg('rawDmg')),
        'overkillRatio': round(avg('overkillRatio'), 2),
        'minHp': round(avg('minHp')),
        'deadRate': round(sum(1 for r in runs if r['dead']) / len(runs), 2),
        'topSkillShare': round(avg('topSkillShare'), 1),
        'maxCastRate': round(max(r['maxCastRate'] for r in runs), 2),
        'maxCastSkill': rep['maxCastSkill'],
        'maxSfxRate': round(max(r['maxSfxRate'] for r in runs), 2),
        'walkRatioPct': round(avg('walkRatioPct'), 1),
        'firstBossTTK': avg_ttk,
        'minBossTTK': min_ttk,
        'topSkills': rep['topSkills'],
        'sfxPerSec': rep['sfxPerSec'],
        'errors': all_errors,
    }
    ms, bs = row['microScore'], row['burstScore']
    if ms >= 72.0 and bs >= 72.0:
        row['style'] = '雙修'
    elif ms > bs + 10.0:
        row['style'] = '連擊流'
    elif bs > ms + 10.0:
        row['style'] = '爆發流'
    else:
        row['style'] = '均衡型'
    row['flags'] = detect_flags(row)
    return row


def build_html(rows: list[dict], meta: dict) -> str:
    data_json = json.dumps({'rows': rows, 'meta': meta}, ensure_ascii=False)
    return f"""<!doctype html>
<html lang="zh-TW">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>PokéSurvivor 全角色多巴胺與健康度速測報告</title>
<style>
  :root {{ --bg:#0b1020; --card:#131b33; --border:#25335c; --text:#e8eefc; --muted:#93a4cc; --ok:#34d399; --warn:#fbbf24; --bad:#f87171; --accent:#60a5fa; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; font-family:system-ui,-apple-system,"Segoe UI","Microsoft JhengHei",sans-serif; background:var(--bg); color:var(--text); padding:20px; }}
  .wrap {{ max-width:1380px; margin:0 auto; }}
  h1 {{ margin:0 0 6px; font-size:24px; }}
  .sub {{ color:var(--muted); font-size:13px; margin-bottom:16px; }}
  .cards {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:10px; margin-bottom:16px; }}
  .card {{ background:var(--card); border:1px solid var(--border); border-radius:10px; padding:12px 14px; }}
  .card .k {{ color:var(--muted); font-size:12px; }}
  .card .v {{ font-size:22px; font-weight:700; margin-top:4px; }}
  .controls {{ display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:12px; }}
  button {{ background:#1d294d; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:7px 12px; cursor:pointer; font-size:13px; }}
  button.on {{ background:#2563eb; border-color:#60a5fa; }}
  input[type=search] {{ background:#131b33; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:7px 10px; font-size:13px; }}
  .table-wrap {{ overflow:auto; border:1px solid var(--border); border-radius:10px; background:var(--card); }}
  table {{ width:100%; border-collapse:collapse; font-size:13px; }}
  th, td {{ padding:9px 10px; border-bottom:1px solid #1e2a4a; text-align:right; white-space:nowrap; }}
  th {{ position:sticky; top:0; background:#17213f; color:#cbd7f5; cursor:pointer; user-select:none; }}
  th:first-child, td:first-child, th:nth-child(2), td:nth-child(2), th:last-child, td:last-child {{ text-align:left; }}
  tr.row:hover {{ background:#1b2749; cursor:pointer; }}
  .pill {{ display:inline-block; padding:2px 7px; border-radius:999px; font-size:11px; margin-right:4px; font-weight:600; }}
  .pill.ok {{ background:#064e3b; color:#6ee7b7; }}
  .pill.warn {{ background:#451a03; color:#fcd34d; }}
  .pill.bad {{ background:#450a0a; color:#fca5a5; }}
  .tag-style {{ display:inline-block; padding:1px 6px; border-radius:999px; font-size:10px; margin-left:5px; font-weight:700; vertical-align:middle; }}
  .tag-style.combo {{ background:#0c4a6e; color:#7dd3fc; }}
  .tag-style.burst {{ background:#4c1d95; color:#d8b4fe; }}
  .tag-style.dual {{ background:#064e3b; color:#6ee7b7; }}
  .tag-style.bal {{ background:#334155; color:#cbd5e1; }}
  .score {{ font-weight:700; font-size:14px; }}
  .score.hi {{ color:var(--ok); }}
  .score.mid {{ color:var(--warn); }}
  .score.lo {{ color:var(--bad); }}
  .detail {{ display:none; background:#0f162c; }}
  .detail.open {{ display:table-row; }}
  .detail-box {{ padding:12px 16px; text-align:left; white-space:normal; }}
  .bars {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:8px; margin-top:8px; }}
  .bar-item {{ background:#151f3b; border:1px solid #243259; border-radius:8px; padding:8px 10px; }}
  .bar-bg {{ height:6px; background:#233157; border-radius:4px; overflow:hidden; margin-top:5px; }}
  .bar-fill {{ height:100%; background:linear-gradient(90deg,#38bdf8,#818cf8); }}
  .legend {{ margin-top:12px; color:var(--muted); font-size:12px; line-height:1.6; }}
</style>
</head>
<body>
<div class="wrap">
  <h1>PokéSurvivor 全角色多巴胺與健康度極速評測</h1>
  <div class="sub" id="meta"></div>
  <div class="cards" id="summary"></div>
  <div class="controls">
    <button class="on" data-filter="all">全部角色</button>
    <button data-filter="gold">多巴胺 ≥ 82</button>
    <button data-filter="warn">有警訊 / 異常</button>
    <input type="search" id="q" placeholder="搜尋角色名稱或 dex..." />
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th data-sort="name">角色</th>
          <th data-sort="score">多巴胺 ▼</th>
          <th data-sort="microScore">微獎連擊</th>
          <th data-sort="burstScore">爆發大獎</th>
          <th data-sort="hitsPerSec">命中/s</th>
          <th data-sort="droughtPct">空窗率</th>
          <th data-sort="maxCombo">連擊峰值</th>
          <th data-sort="peakDps">峰值有效DPS</th>
          <th data-sort="peakRatio">爆發倍數</th>
          <th data-sort="cv">波動CV</th>
          <th data-sort="bursts">大獎波</th>
          <th data-sort="maxKill2s">2s清怪</th>
          <th data-sort="accel">成長膨脹</th>
          <th data-sort="minHp">最低血</th>
          <th data-sort="firstBossTTK">首王TTK</th>
          <th data-sort="topSkillShare">最高招%</th>
          <th data-sort="walkRatioPct">Walk%</th>
          <th>診斷標籤（點擊列展開技能）</th>
        </tr>
      </thead>
      <tbody id="tb"></tbody>
    </table>
  </div>
  <div class="legend">
    <b>新版四維雙軌多巴胺 v2</b>：<code>總分 = 0.38×max(微獎連擊, 爆發大獎) + 0.17×min(微獎連擊, 爆發大獎) + 0.25×持續收割 + 0.20×成長膨脹</code>。<br />
    <b>微獎連擊</b>（平常每次命中回饋＋2秒斷連規則：<code>hits/s</code> 35%＋<code>中位/s</code> 20%＋<code>不斷檔</code> 20%＋<code>最高連擊&amp;10+連擊佔比</code> 25%）｜<b>爆發大獎</b>（爆發反差 40%＋大獎波節奏 30%＋2s清怪 30%）｜<b>持續收割</b>（<code>kills/min</code> 55%＋有效總傷 45%，防刮痧）｜<b>成長膨脹</b>（後/前期倍率 65%＋等級 35%）。<br />
    流派標籤：<b>雙修</b>（微獎與爆發皆 ≥72）｜<b>連擊流</b>（微獎領先 &gt;10）｜<b>爆發流</b>（爆發領先 &gt;10）｜<b>均衡型</b>。<code>輸出太平</code> 警示僅在「爆發倍數 &lt;6× 且微獎連擊 &lt;70」時觸發。<br />
    健康基準：多巴胺 <b>82～95</b>｜最低血 <b>35%～70%</b>｜首王擊殺 TTK <b>6s～25s</b>（&lt;4s 屬秒殺異常）｜招牌大招占比 <b>35%～60%</b>｜無異常高頻施法/音效與 Walk 斷裂。
  </div>
</div>
<script>
const DATA = {data_json};
let sortKey = 'score', sortDir = -1, filterMode = 'all', query = '';
const expanded = new Set();

document.getElementById('meta').textContent =
  `測試時間：${{DATA.meta.generatedAt}} ｜ 平行進程：${{DATA.meta.workers}} ｜ 每角局數：${{DATA.meta.runs}} × ${{DATA.meta.seconds}}s @ ${{DATA.meta.speed}}× ｜ 總耗時：${{DATA.meta.wallSec}}s`;

function renderSummary() {{
  const rs = DATA.rows;
  const avgScore = (rs.reduce((a,b)=>a+b.score,0)/rs.length).toFixed(1);
  const gold = rs.filter(r=>r.score>=82).length;
  const bad = rs.filter(r=>r.flags.some(f=>f.level==='bad')).length;
  const top = [...rs].sort((a,b)=>b.score-a.score)[0];
  const topMicro = [...rs].sort((a,b)=>(b.microScore||0)-(a.microScore||0))[0];
  const topHits = [...rs].sort((a,b)=>(b.hitsPerSec||0)-(a.hitsPerSec||0))[0];
  document.getElementById('summary').innerHTML = [
    ['受測角色數', rs.length],
    ['全體平均多巴胺', avgScore],
    ['達黃金標準 (≥82)', `${{gold}} / ${{rs.length}}`],
    ['最高總分', `${{top.name}} (${{top.score}})`],
    ['最高微獎連擊', `${{topMicro.name}} (${{(topMicro.microScore||0).toFixed(1)}})`],
    ['最高命中節奏', `${{topHits.name}} (${{(topHits.hitsPerSec||0).toFixed(1)}}/s)`],
    ['嚴重健康異常', bad],
  ].map(([k,v])=>`<div class="card"><div class="k">${{k}}</div><div class="v">${{v}}</div></div>`).join('');
}}

function render() {{
  let list = DATA.rows.filter(r => {{
    if (filterMode === 'gold' && r.score < 82) return false;
    if (filterMode === 'warn' && r.flags.every(f => f.level === 'ok')) return false;
    if (query && !(`${{r.name}} ${{r.dex}}`).toLowerCase().includes(query)) return false;
    return true;
  }});
  list.sort((a,b) => {{
    const av = a[sortKey], bv = b[sortKey];
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'string') return av.localeCompare(bv) * sortDir;
    return (av - bv) * sortDir;
  }});
  const tb = document.getElementById('tb');
  tb.innerHTML = list.map((r, i) => {{
    const scCls = r.score >= 82 ? 'hi' : r.score >= 70 ? 'mid' : 'lo';
    const msCls = (r.microScore||0) >= 75 ? 'hi' : (r.microScore||0) >= 58 ? 'mid' : '';
    const bsCls = (r.burstScore||0) >= 80 ? 'hi' : (r.burstScore||0) >= 65 ? 'mid' : '';
    const hitCls = (r.hitsPerSec||0) >= 15 ? 'hi' : (r.hitsPerSec||0) >= 7 ? 'mid' : '';
    const drCls = (r.droughtPct||0) <= 8 ? 'hi' : (r.droughtPct||0) <= 20 ? 'mid' : 'lo';
    const stCls = r.style === '連擊流' ? 'combo' : r.style === '爆發流' ? 'burst' : r.style === '雙修' ? 'dual' : 'bal';
    const styleBadge = r.style ? `<span class="tag-style ${{stCls}}">${{r.style}}</span>` : '';
    const pills = r.flags.map(f=>`<span class="pill ${{f.level}}">${{f.text}}</span>`).join('');
    const open = expanded.has(r.dex) ? 'open' : '';
    const bars = (r.topSkills || []).map(sk => `
      <div class="bar-item">
        <div><b>${{sk.id}}</b> (Lv.${{sk.rank}}) — ${{sk.damage.toLocaleString()}} (${{sk.share}}%, casts=${{sk.casts}})</div>
        <div class="bar-bg"><div class="bar-fill" style="width:${{Math.min(100, sk.share)}}%"></div></div>
      </div>`).join('');
    const sfxStr = Object.entries(r.sfxPerSec || {{}}).map(([k,v])=>`${{k}}: ${{v}}/s`).join(' · ') || '無';
    return `
      <tr class="row" data-dex="${{r.dex}}">
        <td>${{i+1}}</td>
        <td><b>${{r.name}}</b> <span style="color:#7c8db5;font-size:11px">${{r.dex}}</span>${{styleBadge}}</td>
        <td class="score ${{scCls}}">${{r.score.toFixed(1)}}</td>
        <td class="score ${{msCls}}">${{(r.microScore||0).toFixed(1)}}</td>
        <td class="score ${{bsCls}}">${{(r.burstScore||0).toFixed(1)}}</td>
        <td class="score ${{hitCls}}">${{(r.hitsPerSec||0).toFixed(1)}}/s</td>
        <td class="score ${{drCls}}">${{(r.droughtPct||0).toFixed(1)}}%</td>
        <td>${{r.maxCombo||0}}</td>
        <td>${{r.peakDps.toLocaleString()}}</td>
        <td>${{r.peakRatio}}×</td>
        <td>${{r.cv}}</td>
        <td>${{r.bursts}}</td>
        <td>${{r.maxKill2s}}</td>
        <td>${{r.accel}}×</td>
        <td>${{r.minHp}}%</td>
        <td>${{r.firstBossTTK != null ? r.firstBossTTK + 's' + (r.minBossTTK != null ? ' (' + r.minBossTTK + 's)' : '') : '—'}}</td>
        <td>${{r.topSkillShare}}%</td>
        <td>${{r.walkRatioPct}}%</td>
        <td>${{pills}}</td>
      </tr>
      <tr class="detail ${{open}}" data-detail="${{r.dex}}">
        <td colspan="19">
          <div class="detail-box">
            <div><b>舊版多巴胺</b> ${{(r.legacyScore||0).toFixed(1)}} · <b>微獎連擊</b> ${{(r.microScore||0).toFixed(1)}} · <b>爆發大獎</b> ${{(r.burstScore||0).toFixed(1)}} · <b>收割</b> ${{(r.harvestScore||0).toFixed(1)}} · <b>成長</b> ${{(r.growthScore||0).toFixed(1)}} · <b>最高連擊</b> ${{r.maxCombo||0}} (10+連擊佔比 ${{(r.combo10Pct||0).toFixed(1)}}%) · <b>總命中</b> ${{(r.totalHits||0).toLocaleString()}} · <b>命中/s</b> ${{(r.hitsPerSec||0).toFixed(1)}} (中位 ${{(r.p50HitsPerSec||0).toFixed(1)}}/s) · <b>空窗率</b> ${{(r.droughtPct||0).toFixed(1)}}% (最長 ${{(r.maxDroughtSec||0).toFixed(1)}}s) · <b>不規則</b> ${{r.gapCv}} · <b>最高施法/s</b> ${{r.maxCastRate}} · <b>時間</b> ${{r.time}}s · <b>等級</b> Lv.${{r.lv}} · <b>擊殺</b> ${{r.kills}} · <b>有效總傷</b> ${{r.dmg.toLocaleString()}} · <b>帳面總傷</b> ${{(r.rawDmg||r.dmg).toLocaleString()}} · <b>溢傷倍數</b> ${{(r.overkillRatio||1).toFixed(2)}}× · <b>陣亡率</b> ${{Math.round(r.deadRate*100)}}% · <b>音效(/s)</b> ${{sfxStr}}</div>
            <div class="bars">${{bars}}</div>
          </div>
        </td>
      </tr>`;
  }}).join('');
  tb.querySelectorAll('tr.row').forEach(tr => tr.onclick = () => {{
    const dex = +tr.dataset.dex;
    if (expanded.has(dex)) expanded.delete(dex); else expanded.add(dex);
    render();
  }});
}}

document.querySelectorAll('th[data-sort]').forEach(th => th.onclick = () => {{
  const k = th.dataset.sort;
  if (sortKey === k) sortDir *= -1; else {{ sortKey = k; sortDir = (k === 'name' || k === 'droughtPct') ? 1 : -1; }}
  render();
}});
document.querySelectorAll('button[data-filter]').forEach(btn => btn.onclick = () => {{
  document.querySelectorAll('button[data-filter]').forEach(b=>b.classList.remove('on'));
  btn.classList.add('on');
  filterMode = btn.dataset.filter;
  render();
}});
document.getElementById('q').oninput = e => {{ query = e.target.value.trim().toLowerCase(); render(); }};
renderSummary();
render();
</script>
</body>
</html>"""


def main():
    ap = argparse.ArgumentParser(description='Fast parallel headless evaluation for all crossover heroes.')
    ap.add_argument('--workers', type=int, default=6, help='Parallel headless browser workers (default: 6)')
    ap.add_argument('--runs', type=int, default=1, help='Runs per hero (default: 1)')
    ap.add_argument('--seconds', type=int, default=240, help='Target game seconds per run (default: 240)')
    ap.add_argument('--speed', type=int, default=10, help='Simulation playback speed (default: 10)')
    ap.add_argument('--heroes', default='', help='Optional comma-separated dex list (default: all 18)')
    ap.add_argument('--out', default=str(DEFAULT_OUT), help='Output HTML report path')
    args = ap.parse_args()

    if args.heroes.strip():
        dex_list = [int(x.strip()) for x in args.heroes.split(',') if x.strip()]
    else:
        dex_list = [dex for dex, _ in HEROES]

    srv = QuietServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(ROOT)))
    Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_port

    jobs = [(dex, r, port, args.seconds, args.speed) for dex in dex_list for r in range(1, args.runs + 1)]
    t_all0 = time.monotonic()
    by_dex: dict[int, list[dict]] = {d: [] for d in dex_list}

    print(f'[FastEval] Starting {len(jobs)} runs across {len(dex_list)} heroes ({args.workers} workers, {args.seconds}s @ {args.speed}x)...', flush=True)
    try:
        with ProcessPoolExecutor(max_workers=args.workers) as ex:
            futs = [ex.submit(worker_run, j) for j in jobs]
            done = 0
            for fut in as_completed(futs):
                r = fut.result()
                done += 1
                by_dex[r['dex']].append(r)
                ttk_s = f'{r["firstBossTTK"]:4.1f}s' if r.get("firstBossTTK") is not None else '  —  '
                print(
                    f'  [{done:2d}/{len(jobs)}] {r["name"]:10s} | 多巴胺={r["score"]:5.1f} (微{r["microScore"]:4.1f}/爆{r["burstScore"]:4.1f}) | 連擊={r["maxCombo"]:4d} ({r["combo10Pct"]:4.1f}%) | 命中={r["hitsPerSec"]:5.1f}/s | 空窗={r["droughtPct"]:4.1f}% | Peak={r["peakDps"]:5d} ({r["peakRatio"]:4.1f}x) | 首王={ttk_s} | minHP={r["minHp"]:3d}% | Walk={r["walkRatioPct"]:5.1f}% | {r["wallSec"]}s',
                    flush=True,
                )
    finally:
        srv.shutdown()
        srv.server_close()

    wall_total = round(time.monotonic() - t_all0, 1)
    rows = [aggregate_hero(d, by_dex[d]) for d in dex_list if by_dex[d]]
    rows.sort(key=lambda r: r['score'], reverse=True)

    meta = {
        'generatedAt': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
        'workers': args.workers,
        'runs': args.runs,
        'seconds': args.seconds,
        'speed': args.speed,
        'wallSec': wall_total,
    }
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(build_html(rows, meta), encoding='utf8')

    json_path = out_path.with_suffix('.json')
    json_path.write_text(json.dumps({'meta': meta, 'rows': rows}, ensure_ascii=False, indent=2), encoding='utf8')

    print(f'\n=== DONE in {wall_total}s ===', flush=True)
    for i, r in enumerate(rows, 1):
        fl = ', '.join(f['text'] for f in r['flags'])
        ttk_s = f'{r["firstBossTTK"]:4.1f}s(min {r["minBossTTK"]:.1f}s)' if r.get("firstBossTTK") is not None else '  —  '
        print(
            f'{i:2d}. {r["name"]:10s} [{r["style"]}] | 多巴胺={r["score"]:5.1f} (微獎{r["microScore"]:4.1f}/爆發{r["burstScore"]:4.1f}, 舊{r["legacyScore"]:4.1f}) | 連擊={r["maxCombo"]:4d} ({r["combo10Pct"]:4.1f}%) | 命中={r["hitsPerSec"]:5.1f}/s | 空窗={r["droughtPct"]:4.1f}% | 有效總傷={r["dmg"]:7d} | 首王={ttk_s} | Walk={r["walkRatioPct"]:5.1f}% | [{fl}]',
            flush=True,
        )
    print(f'HTML_REPORT: {out_path}', flush=True)


if __name__ == '__main__':
    main()
