"""Analyze dopamine, randomness, and intermittent-reward proxy metrics from output/bot-logs/.

Computes per-hero objective time-series metrics from the 2-second timeline logs:
  - Peak DPS & Peak-to-Mean burst contrast (intermittent jackpot shock)
  - DPS Coefficient of Variation (CV = std / mean, rhythmic unpredictability)
  - Independent Jackpot Bursts count & inter-burst interval irregularity (gap CV)
  - Max 2-second screen-clear kill burst
  - Early-to-Late growth acceleration (power-fantasy ramp)

Usage:
  python tools/bot/analyze_dopamine.py
"""
from __future__ import annotations

import json
import math
from pathlib import Path
import statistics

ROOT = Path(__file__).resolve().parents[2]
INDEX_PATH = ROOT / 'output' / 'bot-logs' / 'index.jsonl'

ZH = {
    30001: '漩渦鳴人', 30002: '宇智波佐助', 30006: '小李', 30007: '我愛羅', 30009: '天天',
    30010: '沛恩六道', 30011: '手鞠', 30012: '君麻呂', 30013: '乙骨憂太', 30014: '石流龍',
    30015: '烏鷺亨子', 30016: '宇智波斑', 30017: '奈良鹿丸', 30018: 'Freeze 冰人',
    30019: 'Firzen 冰火人', 30020: 'Julian 邪鬼', 30021: 'Firen 火人', 30022: '迪達拉'
}


def analyze() -> list[dict]:
    idx_lines = [
        json.loads(l)
        for l in INDEX_PATH.read_text(encoding='utf8').splitlines()
        if l.strip()
    ]
    by_dex = {}
    for item in idx_lines:
        if item.get('mode') == 'batch-eval' and item.get('time', 0) >= 170:
            by_dex[item['heroDex']] = item

    rows = []
    for dex, item in sorted(by_dex.items()):
        d = json.loads((ROOT / item['file']).read_text(encoding='utf8'))
        tl = d.get('timeline') or []
        dps_vals = [p.get('dpsWindow', 0) for p in tl if p.get('t', 0) >= 10]
        if len(dps_vals) < 5:
            continue

        mean_dps = statistics.mean(dps_vals)
        std_dps = statistics.stdev(dps_vals)
        peak_dps = max(dps_vals)
        cv = std_dps / mean_dps if mean_dps > 0 else 0.0
        peak_ratio = peak_dps / mean_dps if mean_dps > 0 else 0.0

        # Independent jackpot spikes: >= max(450, mean * 2.0), separated by >= 6s
        thresh = max(450.0, mean_dps * 2.0)
        bursts = []
        last_bt = -99.0
        for p in tl:
            if p.get('dpsWindow', 0) >= thresh and p['t'] - last_bt >= 6.0:
                bursts.append((p['t'], p['dpsWindow']))
                last_bt = p['t']
        gaps = [bursts[i][0] - bursts[i - 1][0] for i in range(1, len(bursts))]
        gap_cv = (statistics.stdev(gaps) / statistics.mean(gaps)) if len(gaps) >= 2 and statistics.mean(gaps) > 0 else 0.0

        kill_deltas = [max(0, tl[i]['kills'] - tl[i - 1]['kills']) for i in range(1, len(tl))]
        max_kill_2s = max(kill_deltas) if kill_deltas else 0

        early = [p['dpsWindow'] for p in tl if 20 <= p['t'] <= 70]
        late = [p['dpsWindow'] for p in tl if 120 <= p['t'] <= 185]
        early_m = statistics.mean(early) if early else 1.0
        late_m = statistics.mean(late) if late else 0.0
        accel = late_m / max(20.0, early_m)

        # Composite proxy score (0..100)
        s_peak = min(28.0, math.log10(max(10.0, peak_dps)) / math.log10(18000.0) * 28.0)
        s_contrast = min(14.0, peak_ratio / 12.0 * 14.0) + min(10.0, cv / 2.6 * 10.0)
        b_cnt = len(bursts)
        b_fit = 1.0 if 3 <= b_cnt <= 9 else (b_cnt / 3.0 if b_cnt < 3 else max(0.4, 1.0 - (b_cnt - 9) * 0.08))
        s_cadence = b_fit * 14.0 + min(6.0, gap_cv * 8.0)
        s_clear = min(16.0, max_kill_2s / 24.0 * 16.0)
        s_accel = min(12.0, math.log2(max(1.0, accel)) / math.log2(25.0) * 12.0)

        total = round(s_peak + s_contrast + s_cadence + s_clear + s_accel, 1)
        rows.append({
            'dex': dex,
            'name': ZH.get(dex, item['heroName']),
            'score': total,
            'peakDps': round(peak_dps),
            'meanDps': round(mean_dps, 1),
            'peakRatio': round(peak_ratio, 1),
            'cv': round(cv, 2),
            'bursts': b_cnt,
            'gapCv': round(gap_cv, 2),
            'maxKill2s': max_kill_2s,
            'accel': round(accel, 1),
            'minHp': round(d['summary']['minHpRatio'] * 100),
        })

    rows.sort(key=lambda r: r['score'], reverse=True)
    return rows


def main():
    rows = analyze()
    for i, r in enumerate(rows, 1):
        print(
            f"{i:2d}. {r['name']:10s} | 指數={r['score']:5.1f} | 峰值DPS={r['peakDps']:5d} "
            f"(均{r['meanDps']:5.1f}, {r['peakRatio']:4.1f}x) | 波動CV={r['cv']:.2f} | "
            f"大獎波={r['bursts']:2d}次(不規則{r['gapCv']:.2f}) | 2s清怪={r['maxKill2s']:2d} | "
            f"成長膨脹={r['accel']:4.1f}x | 最低血={r['minHp']}%"
        )


if __name__ == '__main__':
    main()
