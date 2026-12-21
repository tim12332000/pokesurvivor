"""Build Naruto Uzumaki v4 unified 2.0-head super-chibi cel-shaded atlases (matching Konan & Neji).

Packs:
  - .omx/naruto/portraits/naruto.png (96x112 standing Part 1 Kid Naruto portrait)
  - art-review/naruto/atlas-v1.png (4x3 Part 1 Kid Naruto 12-pose sheet, 2.0-head big-chibi)
  - art-review/naruto/forms-v1.png (4x3 Stage 1 Part 1 One-Tail / Stage 2 Gold KCM2 / Stage 3 Six Paths Sage Mode)
  - art-review/naruto/props-v1.png (4x2 crisp jutsu props: Fuma Shuriken, Kunai, Rasengan, Gold Rasengan,
      Rasenshuriken, Bijuu Shuriken, Truth-Seeking Ball, Skyward Chakra Pillar)
  - art-review/naruto-sexy-jutsu/naruko-sprite.png (matching-style Naruko)
  - art-review/naruto-frames.json (metadata + SHA256 for build_digimon_site.py)
"""
from __future__ import annotations

from collections import deque
import hashlib
import json
from pathlib import Path
import shutil
import numpy as np
from PIL import Image
from scipy.ndimage import label, find_objects

ROOT = Path(__file__).resolve().parents[1]
BRAIN = Path(r'C:\Users\Tim\.gemini\antigravity\brain\40cd133b-e2ef-4fbc-bf5f-5a9882bf68ad')
SRC_DIR = ROOT / 'art-review' / 'naruto' / 'source'
OUT_DIR = ROOT / 'art-review' / 'naruto'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'naruto.png'
NARUKO_OUT = ROOT / 'art-review' / 'naruto-sexy-jutsu' / 'naruko-sprite.png'

SOURCES = {
    'body': ('body-v4-kid-chibi.jpg', BRAIN / 'naruto_part1_atlas_v2_1797872512582.jpg'),
    'forms': ('forms-v5-bighead.jpg', BRAIN / 'naruto_stages_atlas_v4_1797875669096.jpg'),
    'props': ('props-v3.jpg', SRC_DIR / 'props-v3.jpg'),
    'naruko': ('naruko-v3.jpg', SRC_DIR / 'naruko-v3.jpg'),
}

BASE_KEYS = [
    'idle', 'run1', 'run2', 'cast',
    'frontIdle', 'frontRun1', 'frontRun2', 'frontCast',
    'backIdle', 'backRun1', 'backRun2', 'hurt',
]

FORM_KEYS = [
    's1_idle', 's1_run1', 's1_run2', 's1_frontIdle',
    's2_idle', 's2_run1', 's2_run2', 's2_frontIdle',
    's3_idle', 's3_run1', 's3_run2', 's3_frontIdle',
]

PROP_KEYS = [
    'fumaShuriken', 'kunai', 'rasengan', 'goldRasengan',
    'rasenshuriken', 'bijuuShuriken', 'truthOrb', 'chakraPillar',
]


def remove_green_bg(im: Image.Image) -> np.ndarray:
    rgba = np.array(im.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    dom = g - np.maximum(r, b)
    cand = (dom > 55) & (g > 130)

    vis = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if cand[y, x] and not vis[y, x]:
                vis[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand[y, x] and not vis[y, x]:
                vis[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not vis[ny, nx] and cand[ny, nx]:
                vis[ny, nx] = True
                q.append((ny, nx))

    strict_hole = (dom > 42) & (g > 135) & (b < 150)
    bg = vis | strict_hole
    dil = bg.copy()
    dil[1:, :] |= bg[:-1, :]
    dil[:-1, :] |= bg[1:, :]
    dil[:, 1:] |= bg[:, :-1]
    dil[:, :-1] |= bg[:, 1:]
    bg |= (dil & (~bg) & (dom > 32) & (g > 110))
    rgba[bg] = 0

    dil2 = bg.copy()
    dil2[1:, :] |= bg[:-1, :]
    dil2[:-1, :] |= bg[1:, :]
    dil2[:, 1:] |= bg[:, :-1]
    dil2[:, :-1] |= bg[:, 1:]
    edge = dil2 & (~bg) & (dom > 12)
    if np.any(edge):
        mx = np.maximum(r[edge], b[edge])
        rgba[edge, 1] = np.minimum(rgba[edge, 1], np.clip(mx + 12, 0, 255).astype(np.uint8))
    return rgba


def remove_magenta_bg(im: Image.Image, aggressive_holes: bool = False) -> np.ndarray:
    rgba = np.array(im.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    m = np.minimum(r, b) - g
    cand = (m > 65) & (r > 130) & (b > 130) & (g < 145)

    vis = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if cand[y, x] and not vis[y, x]:
                vis[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand[y, x] and not vis[y, x]:
                vis[y, x] = True
                q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not vis[ny, nx] and cand[ny, nx]:
                vis[ny, nx] = True
                q.append((ny, nx))

    if aggressive_holes:
        strict_hole = (m > 48) & (r > 125) & (b > 125) & (g < 150)
    else:
        strict_hole = (m > 135) & (r > 180) & (b > 180) & (g < 85)
    bg = vis | strict_hole
    dil = bg.copy()
    dil[1:, :] |= bg[:-1, :]
    dil[:-1, :] |= bg[1:, :]
    dil[:, 1:] |= bg[:, :-1]
    dil[:, :-1] |= bg[:, 1:]
    bg |= (dil & (~bg) & (m > 35) & (g < 150))
    rgba[bg] = 0

    dil2 = bg.copy()
    dil2[1:, :] |= bg[:-1, :]
    dil2[:-1, :] |= bg[1:, :]
    dil2[:, 1:] |= bg[:, :-1]
    dil2[:, :-1] |= bg[:, 1:]
    edge = dil2 & (~bg) & (m > 20) & (r > 110) & (b > 110)
    if np.any(edge):
        rgba[edge, 0] = np.minimum(rgba[edge, 0], np.clip(g[edge] + 25, 0, 255).astype(np.uint8))
        rgba[edge, 2] = np.minimum(rgba[edge, 2], np.clip(g[edge] + 25, 0, 255).astype(np.uint8))
    return rgba


def extract_grid(rgba: np.ndarray, cols: int, rows: int, min_area: int = 35) -> list[np.ndarray]:
    h, w, _ = rgba.shape
    cw, ch = w / cols, h / rows
    cells = []
    for r in range(rows):
        for c in range(cols):
            x0, y0 = int(round(c * cw)), int(round(r * ch))
            x1, y1 = int(round((c + 1) * cw)), int(round((r + 1) * ch))
            sub = rgba[y0:y1, x0:x1].copy()
            lbl, n = label(sub[:, :, 3] > 60)
            if n > 0:
                keep = np.zeros(sub.shape[:2], dtype=bool)
                for i, sl in enumerate(find_objects(lbl), 1):
                    if sl is not None and (lbl[sl] == i).sum() >= min_area:
                        keep[sl] |= (lbl[sl] == i)
                sub[~keep] = 0
            ys, xs = np.where(sub[:, :, 3] > 60)
            assert len(xs) > 0, f'Empty cell ({r},{c})'
            cells.append(sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy())
    return cells


def ensure_sources() -> dict[str, Path]:
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    paths: dict[str, Path] = {}
    for k, (fname, brain_path) in SOURCES.items():
        dst = SRC_DIR / fname
        if brain_path.exists() and brain_path.resolve() != dst.resolve():
            shutil.copy2(brain_path, dst)
        assert dst.exists(), f'Missing source {dst}'
        paths[k] = dst
    return paths


def pack_portrait_from_cell(cell_arr: np.ndarray, src: Path) -> dict:
    crop = Image.fromarray(cell_arr)
    tw, th = 96, 112
    scale = min((tw - 6) / crop.width, (th - 6) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((tw - nw) // 2, th - 2 - nh))
    PORTRAIT_OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PORTRAIT_OUT, optimize=True)
    return {
        'source': '.omx/naruto/portraits/naruto.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [48, 110],
    }


def pack_naruko(src: Path) -> None:
    rgba = remove_magenta_bg(Image.open(src))
    ys, xs = np.where(rgba[:, :, 3] > 60)
    crop = Image.fromarray(rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    th = 96
    tw = max(1, round(crop.width * th / crop.height))
    out = crop.resize((tw, th), Image.Resampling.NEAREST)
    NARUKO_OUT.parent.mkdir(parents=True, exist_ok=True)
    out.save(NARUKO_OUT, optimize=True)


def pack_char_sheet(
    src: Path,
    keys: list[str],
    out_name: str,
    body_height: int = 140,
    ref_indices: tuple[int, ...] = (0, 4, 8),
) -> tuple[dict, np.ndarray]:
    rgba = remove_green_bg(Image.open(src))
    cells = extract_grid(rgba, 4, 3, min_area=40)
    assert len(cells) == len(keys) == 12
    ref_h = float(np.median([cells[i].shape[0] for i in ref_indices if i < len(cells)]))
    base_scale = body_height / ref_h
    cw, ch = 192, 168
    atlas = Image.new('RGBA', (cw * 4, ch * 3), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(keys, cells)):
        ah, aw, _ = arr.shape
        local_scale = min(base_scale, (cw - 8) / aw, (ch - 8) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)
        gx, gy = (idx % 4) * cw, (idx // 4) * ch
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, gy + (ch - 6) - nh))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [cw // 2, ch - 6],
            'bodyHeight': body_height,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
    out_path = OUT_DIR / out_name
    atlas.save(out_path, optimize=True)
    return ({
        'source': f'naruto/{out_name}',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, cells[4])


def pack_props(src: Path) -> dict:
    rgba = remove_magenta_bg(Image.open(src), aggressive_holes=True)
    cells = extract_grid(rgba, 4, 2, min_area=20)
    assert len(cells) == len(PROP_KEYS) == 8
    cw, ch = 128, 128
    atlas = Image.new('RGBA', (cw * 4, ch * 2), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(PROP_KEYS, cells)):
        ah, aw, _ = arr.shape
        fit = min((cw - 6) / aw, (ch - 6) / ah)
        nw, nh = max(1, round(aw * fit)), max(1, round(ah * fit))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.NEAREST)
        gx, gy = (idx % 4) * cw, (idx // 4) * ch
        # Anchor pillar at bottom center; all others at center
        if key == 'chakraPillar':
            dy = gy + ch - 2 - nh
            anchor = [64, 126]
        else:
            dy = gy + (ch - nh) // 2
            anchor = [64, 64]
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, dy))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': anchor,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
    out_path = OUT_DIR / 'props-v1.png'
    atlas.save(out_path, optimize=True)
    return {
        'source': 'naruto/props-v1.png',
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    paths = ensure_sources()
    pack_naruko(paths['naruko'])
    body_sheet, front_idle = pack_char_sheet(paths['body'], BASE_KEYS, 'atlas-v1.png', body_height=140, ref_indices=(0, 4, 8))
    portrait_meta = pack_portrait_from_cell(front_idle, paths['body'])
    # Use Row 2 (KCM2, no tall fox ears / top orb) standing poses as reference body height so all 3 stages match base body scale
    forms_sheet, _ = pack_char_sheet(paths['forms'], FORM_KEYS, 'forms-v1.png', body_height=140, ref_indices=(4, 7))
    props_sheet = pack_props(paths['props'])

    meta = {
        'version': 5,
        'dex': 30001,
        'provenance': 'Naruto v5 unified 2.0-head super-chibi cel-shaded art (locked to Part 1 Kid Naruto & Konan big-head ratio across all 4 stages): Part 1 Kid Naruto base & Stage 1 One-Tail, Stage 2 KCM2, Stage 3 Six Paths Sage Mode, 8 jutsu VFX props, standing portrait & Naruko.',
        'portrait': portrait_meta,
        'sheets': {
            'body': body_sheet,
            'forms': forms_sheet,
            'props': props_sheet,
        },
    }
    frames_path = ROOT / 'art-review' / 'naruto-frames.json'
    frames_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print('Built v4 Part 1 Kid Naruto portrait, body atlas, 3-stage forms atlas, props atlas, and Naruko sprite.')


if __name__ == '__main__':
    main()
