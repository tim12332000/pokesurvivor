"""Build Neji Hyuga (dex 30023) unified chibi pixel-art atlases.

Packs:
  - .omx/naruto/portraits/neji.png (96x112 standing portrait)
  - art-review/neji/atlas-v1.png (4x3 Shippuden Neji 12-pose sheet)
  - art-review/neji/props-v1.png (4x2 authored Eight Trigrams / Byakugan VFX props)
  - art-review/neji-frames.json (metadata + SHA256 for build_digimon_site.py)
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
BRAIN = Path(r'C:\Users\Tim\.gemini\antigravity\brain\510c346e-9678-4f30-beb3-f2b0b420a631')
SRC_DIR = ROOT / 'art-review' / 'neji' / 'source'
OUT_DIR = ROOT / 'art-review' / 'neji'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'neji.png'

SOURCES = {
    'body': ('body-v3-chibi.jpg', BRAIN / 'neji_shippuden_super_chibi_sheet_v2_1797749021110.jpg'),
    'props': ('props-v2.jpg', BRAIN / 'neji_vfx_sheet_1797423772218.jpg'),
}

BASE_KEYS = [
    'idle', 'run1', 'run2', 'cast',
    'frontIdle', 'frontRun1', 'frontRun2', 'frontCast',
    'backIdle', 'backRun1', 'backRun2', 'hurt',
]

PROP_KEYS = [
    'baguaField', 'kaitenDome', 'airPalm', 'gentlePalm',
    'tenketsuNeedle', 'vacuumWall', 'tenketsuMark', 'finalBurst',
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

    strict_hole = (dom > 85) & (g > 165) & (r < 120) & (b < 120)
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
        strict_hole = (m > 48) & (r > 125) & (b > 125) & (g < 155)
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


def extract_grid(rgba: np.ndarray, cols: int, rows: int, min_area: int = 25) -> list[np.ndarray]:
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
        if brain_path.exists():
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
        'source': '.omx/naruto/portraits/neji.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [48, 110],
    }


def pack_char_sheet(src: Path, keys: list[str], out_name: str, body_height: int = 140) -> tuple[dict, np.ndarray]:
    rgba = remove_green_bg(Image.open(src))
    cells = extract_grid(rgba, 4, 3, min_area=40)
    assert len(cells) == len(keys) == 12
    ref_h = float(np.median([cells[i].shape[0] for i in (0, 4, 8) if i < len(cells)]))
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
        'source': f'neji/{out_name}',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, cells[4])


def recolor_bagua_emerald(arr: np.ndarray) -> np.ndarray:
    """Shift cyan/blue chakra pixels to authentic Naruto anime emerald/jade green for 64 Palms Bagua seal."""
    out = arr.copy()
    mask = out[:, :, 3] > 10
    if not np.any(mask):
        return out
    r = out[mask, 0].astype(np.float32) / 255.0
    g = out[mask, 1].astype(np.float32) / 255.0
    b = out[mask, 2].astype(np.float32) / 255.0
    lum = np.maximum(np.maximum(r, g), b)
    sat = lum - np.minimum(np.minimum(r, g), b)
    # Preserve near-white highlights; shift blue/cyan chakra into vivid anime jade/emerald green (#22c55e -> #86efac)
    nr = np.clip(lum * 0.30 + (1.0 - sat) * lum * 0.62, 0.0, 1.0)
    ng = np.clip(lum * 1.02 + sat * 0.14, 0.0, 1.0)
    nb = np.clip(lum * 0.56 + (1.0 - sat) * lum * 0.34, 0.0, 1.0)
    out[mask, 0] = np.round(nr * 255.0).astype(np.uint8)
    out[mask, 1] = np.round(ng * 255.0).astype(np.uint8)
    out[mask, 2] = np.round(nb * 255.0).astype(np.uint8)
    return out


def pack_props(src: Path) -> dict:
    rgba = remove_magenta_bg(Image.open(src), aggressive_holes=True)
    cells = extract_grid(rgba, 4, 2, min_area=18)
    assert len(cells) == len(PROP_KEYS) == 8
    cw, ch = 128, 128
    atlas = Image.new('RGBA', (cw * 4, ch * 2), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(PROP_KEYS, cells)):
        if key in ('baguaField', 'finalBurst'):
            arr = recolor_bagua_emerald(arr)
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
        'source': 'neji/props-v1.png',
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    paths = ensure_sources()
    body, front_idle = pack_char_sheet(paths['body'], BASE_KEYS, 'atlas-v1.png', body_height=140)
    portrait = pack_portrait_from_cell(front_idle, paths['body'])
    props = pack_props(paths['props'])
    meta = {
        'version': 1,
        'dex': 30023,
        'slug': 'neji',
        'portrait': portrait,
        'sheets': {
            'body': body,
            'props': props,
        },
    }
    meta_path = ROOT / 'art-review' / 'neji-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print('Built Neji v1 portrait, body atlas, props atlas, and neji-frames.json.')


if __name__ == '__main__':
    main()
