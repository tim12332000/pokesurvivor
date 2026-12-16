"""Build Konan (dex 30024) portrait, 12-pose body atlas, 8-prop 2.5D paper VFX atlas, and konan-frames.json."""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, find_objects, label

ROOT = Path(__file__).resolve().parent.parent
BRAIN_DIR = Path(r'C:\Users\Tim\.gemini\antigravity\brain\510c346e-9678-4f30-beb3-f2b0b420a631')
SRC_DIR = ROOT / 'art-review' / 'konan' / 'source'
OUT_DIR = ROOT / 'art-review' / 'konan'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'konan.png'

SOURCES = {
    'portrait': ('portrait-v1.jpg', BRAIN_DIR / 'konan_pixel_portrait_1797441796424.jpg'),
    'body': ('body-v1.jpg', BRAIN_DIR / 'konan_sprite_sheet_v2_1797441838357.jpg'),
    'props': ('props-v1.jpg', BRAIN_DIR / 'konan_paper_vfx_sheet_1797441874043.jpg'),
}

BASE_KEYS = [
    'idle', 'run1', 'run2', 'hurt',
    'frontIdle', 'frontRun1', 'backIdle', 'backRun1',
    'castShuriken', 'castSpear', 'angelHover', 'faint',
]

PROP_KEYS = [
    'paperShuriken', 'paperButterfly', 'paperSpear', 'paperWings',
    'paperTag', 'paperSea', 'paperExplosion', 'paperVortex',
]


def remove_magenta_bg(img: Image.Image, aggressive_holes: bool = False) -> np.ndarray:
    rgba = np.array(img.convert('RGBA'), dtype=np.uint8)
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    m = np.minimum(r, b) - g
    bg = (m > 38) & (r > 120) & (b > 120)
    if aggressive_holes:
        bg |= (m > 22) & (r > 135) & (b > 135)
    dil = binary_dilation(bg, iterations=1)
    fringe = dil & (~bg) & (m > 18) & (r > 95) & (b > 95)
    bg |= fringe
    rgba[bg, 3] = 0
    # Despill residual magenta tint on outer silhouette pixels
    dil2 = binary_dilation(bg, iterations=2)
    edge = dil2 & (~bg) & (m > 20) & (r > 110) & (b > 110)
    if np.any(edge):
        rgba[edge, 0] = np.minimum(rgba[edge, 0], np.clip(g[edge] + 25, 0, 255).astype(np.uint8))
        rgba[edge, 2] = np.minimum(rgba[edge, 2], np.clip(g[edge] + 25, 0, 255).astype(np.uint8))
    return rgba


def extract_grid(rgba: np.ndarray, cols: int, rows: int, min_area: int = 20) -> list[np.ndarray]:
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


def pack_portrait(src: Path) -> dict:
    rgba = remove_magenta_bg(Image.open(src))
    ys, xs = np.where(rgba[:, :, 3] > 60)
    crop = Image.fromarray(rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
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
        'anchor': [48, 110],
    }


def pack_char_sheet(src: Path, keys: list[str], out_name: str, body_height: int = 90) -> dict:
    rgba = remove_magenta_bg(Image.open(src))
    cells = extract_grid(rgba, 4, 3, min_area=18)
    assert len(cells) == len(keys) == 12
    ref_h = float(np.median([cells[i].shape[0] for i in (0, 4, 6) if i < len(cells)]))
    base_scale = body_height / ref_h
    cw, ch = 128, 108
    atlas = Image.new('RGBA', (cw * 4, ch * 3), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(keys, cells)):
        ah, aw, _ = arr.shape
        local_scale = min(base_scale, (cw - 6) / aw, (ch - 6) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.NEAREST)
        gx, gy = (idx % 4) * cw, (idx // 4) * ch
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, gy + 104 - nh))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [64, 104],
            'bodyHeight': body_height,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
    out_path = OUT_DIR / out_name
    atlas.save(out_path, optimize=True)
    return {
        'source': f'konan/{out_name}',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def pack_props(src: Path) -> dict:
    rgba = remove_magenta_bg(Image.open(src), aggressive_holes=True)
    cells = extract_grid(rgba, 4, 2, min_area=14)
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
    portrait = pack_portrait(paths['portrait'])
    body = pack_char_sheet(paths['body'], BASE_KEYS, 'atlas-v1.png', body_height=90)
    props = pack_props(paths['props'])
    meta = {
        'version': 1,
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
    print('Built Konan v1 portrait, body atlas, props atlas, and konan-frames.json.')


if __name__ == '__main__':
    main()
