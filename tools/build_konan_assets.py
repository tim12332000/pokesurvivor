"""Build Konan (dex 30024) unified 2-head chibi pixel-art portrait, 17-pose body atlas (11 base + 6 multi-frame Paper Angel), 8-prop 2.5D paper VFX atlas, and konan-frames.json."""
from __future__ import annotations

from collections import deque
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, find_objects, label

ROOT = Path(__file__).resolve().parent.parent
BRAIN_DIR = Path(r'C:\Users\Tim\.gemini\antigravity\brain\665184d3-80c9-4383-b53e-9086c22762cc')
SRC_DIR = ROOT / 'art-review' / 'konan' / 'source'
OUT_DIR = ROOT / 'art-review' / 'konan'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'konan.png'

SOURCES = {
    'body': ('body-v3-chibi.jpg', BRAIN_DIR / 'konan_body_v3_chibi_1797622554467.jpg'),
    'angel': ('angel-v3-chibi.jpg', BRAIN_DIR / 'angel_v3_chibi_v3_1797622637209.jpg'),
    'props': ('props-v1.jpg', SRC_DIR / 'props-v1.jpg'),
    'plane': ('plane-v1.jpg', Path(r'C:\Users\Tim\.gemini\antigravity\brain\510c346e-9678-4f30-beb3-f2b0b420a631\konan_paper_airplane_v1_1797685710269.jpg')),
}

BODY_GRID_KEYS = [
    'idle', 'run1', 'run2', 'hurt',
    'frontIdle', 'frontRun1', 'backIdle', 'backRun1',
    'castShuriken', 'castSpear', 'portraitIdle', 'faint',
]

ANGEL_GRID_KEYS = [
    'angelHover1', 'angelHover2', 'angelHover3',
    'angelHover4', 'angelCast1', 'angelCast2',
]

PROP_KEYS = [
    'paperShuriken', 'paperButterfly', 'paperSpear', 'paperWings',
    'paperTag', 'paperSea', 'paperExplosion', 'paperVortex',
]


def remove_magenta_bg_flood(im: Image.Image, aggressive_holes: bool = False) -> np.ndarray:
    rgba = np.array(im.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    m = np.minimum(r, b) - g
    cand = (m > 55) & (r > 125) & (b > 125) & (g < 145)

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
        strict_hole = (m > 48) & (r > 125) & (b > 125) & (g < 155)
    else:
        strict_hole = (m > 120) & (r > 175) & (b > 175) & (g < 90)
    bg = vis | strict_hole
    dil = binary_dilation(bg, iterations=1)
    bg |= (dil & (~bg) & (m > 32) & (g < 150))
    rgba[bg] = 0

    # Despill residual magenta tint on silhouette edges
    dil2 = binary_dilation(bg, iterations=2)
    edge = dil2 & (~bg) & (m > 18) & (r > 105) & (b > 105)
    if np.any(edge):
        rgba[edge, 0] = np.minimum(rgba[edge, 0], np.clip(g[edge] + 22, 0, 255).astype(np.uint8))
        rgba[edge, 2] = np.minimum(rgba[edge, 2], np.clip(g[edge] + 22, 0, 255).astype(np.uint8))
    return rgba


def extract_grid(rgba: np.ndarray, cols: int, rows: int, min_area: int = 24) -> list[np.ndarray]:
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


def pack_portrait_from_cell(portrait_arr: np.ndarray, src: Path) -> dict:
    crop = Image.fromarray(portrait_arr)
    tw, th = 96, 112
    scale = min((tw - 6) / crop.width, (th - 6) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.NEAREST)
    canvas = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((tw - nw) // 2, th - 2 - nh))
    PORTRAIT_OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PORTRAIT_OUT, optimize=True)
    return {
        'source': '.omx/naruto/portraits/konan.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [tw // 2, th - 2],
    }


def pack_char_sheet(
    body_src: Path,
    angel_src: Path,
    out_name: str,
    body_height: int = 90,
) -> tuple[dict, np.ndarray]:
    body_rgba = remove_magenta_bg_flood(Image.open(body_src))
    body_cells = extract_grid(body_rgba, 4, 3, min_area=32)
    assert len(body_cells) == 12

    angel_rgba = remove_magenta_bg_flood(Image.open(angel_src))
    angel_cells = extract_grid(angel_rgba, 3, 2, min_area=20)
    assert len(angel_cells) == 6

    portrait_cell = body_cells[10]  # portraitIdle

    # 11 base poses + 6 multi-frame Paper Angel poses = 17 poses packed cleanly into 6x3
    entries: list[tuple[str, np.ndarray, bool]] = []
    for idx, key in enumerate(BODY_GRID_KEYS):
        if key == 'portraitIdle':
            continue
        entries.append((key, body_cells[idx], False))
    for key, arr in zip(ANGEL_GRID_KEYS, angel_cells):
        entries.append((key, arr, True))

    ref_h = float(np.median([body_cells[i].shape[0] for i in (0, 4, 6)]))
    base_scale = body_height / ref_h

    # Measure angel hover vertical body span so Konan's head matches base Konan's 2-head chibi scale
    angel_ref_h = float(np.median([angel_cells[i].shape[0] for i in (0, 1, 2, 3)]))
    angel_scale = (body_height * 1.04) / angel_ref_h

    cw, ch = 200, 128
    cols, rows = 6, 3
    atlas = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    anchor_y = ch - 8

    for idx, (key, arr, is_angel) in enumerate(entries):
        ah, aw, _ = arr.shape
        if is_angel:
            local_scale = min(angel_scale, (cw - 8) / aw, (ch - 8) / ah)
        else:
            local_scale = min(base_scale, (cw - 8) / aw, (ch - 10) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.NEAREST)
        gx, gy = (idx % cols) * cw, (idx // cols) * ch
        dy = gy + (anchor_y - nh) if not is_angel else gy + (ch - nh) // 2
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, dy))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [cw // 2, anchor_y if not is_angel else (ch - 14)],
            'bodyHeight': body_height,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }

    out_path = OUT_DIR / out_name
    atlas.save(out_path, optimize=True)
    sheet_meta = {
        'source': f'konan/{out_name}',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }
    return sheet_meta, portrait_cell


def pack_props(src: Path, plane_src: Path) -> dict:
    rgba = remove_magenta_bg_flood(Image.open(src), aggressive_holes=True)
    cells = extract_grid(rgba, 4, 2, min_area=14)
    assert len(cells) == len(PROP_KEYS) == 8
    plane_rgba = remove_magenta_bg_flood(Image.open(plane_src), aggressive_holes=True)
    plane_cells = extract_grid(plane_rgba, 1, 1, min_area=20)
    all_keys = PROP_KEYS + ['paperPlane']
    all_cells = cells + [plane_cells[0]]
    cw, ch = 128, 128
    atlas = Image.new('RGBA', (cw * 4, ch * 3), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(all_keys, all_cells)):
        ah, aw, _ = arr.shape
        fit = min((cw - 6) / aw, (ch - 6) / ah)
        nw, nh = max(1, round(aw * fit)), max(1, round(ah * fit))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)
        gx, gy = (idx % 4) * cw, (idx // 4) * ch
        dy = gy + (ch - nh) // 2
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, dy))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [64, 64],
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
    out_path = OUT_DIR / 'props-v1.png'
    atlas.save(out_path, optimize=True)
    return {
        'source': 'konan/props-v1.png',
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    paths = ensure_sources()
    body, portrait_cell = pack_char_sheet(paths['body'], paths['angel'], 'atlas-v1.png', body_height=90)
    portrait = pack_portrait_from_cell(portrait_cell, paths['body'])
    props = pack_props(paths['props'], paths['plane'])
    meta = {
        'version': 3,
        'dex': 30024,
        'slug': 'konan',
        'portrait': portrait,
        'sheets': {
            'body': body,
            'props': props,
        },
    }
    meta_path = ROOT / 'art-review' / 'konan-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print('Built Konan v3 unified 2-head chibi pixel-art portrait, 17-pose atlas (6 Paper Angel flap frames), props atlas, and konan-frames.json.')


if __name__ == '__main__':
    main()
