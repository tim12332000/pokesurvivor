"""Build Konan (dex 30024) Pain-style high-res cel-shaded portrait, 13-pose body atlas (with no-feet Paper Angel), 8-prop 2.5D paper VFX atlas, and konan-frames.json."""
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
    'body': ('body-v2-painstyle.jpg', BRAIN_DIR / 'konan_sprite_sheet_v2_1797446035262.jpg'),
    'angel': ('angel-v2-nofeet.jpg', BRAIN_DIR / 'konan_angel_no_feet_v1_1797446194851.jpg'),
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
    edge = dil2 & (~bg) & (m > 16) & (r > 100) & (b > 100)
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
        if brain_path.exists():
            shutil.copy2(brain_path, dst)
        assert dst.exists(), f'Missing source {dst}'
        paths[k] = dst
    return paths


def pack_portrait_from_cell(idle_arr: np.ndarray, src: Path) -> dict:
    crop = Image.fromarray(idle_arr)
    tw, th = 192, 224
    scale = min((tw - 14) / crop.width, (th - 14) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((tw - nw) // 2, th - 6 - nh))
    PORTRAIT_OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PORTRAIT_OUT, optimize=True)
    return {
        'source': '.omx/naruto/portraits/konan.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [tw // 2, th - 4],
    }


def pack_char_sheet(
    body_src: Path,
    angel_src: Path,
    out_name: str,
    body_height: int = 172,
) -> tuple[dict, np.ndarray]:
    body_rgba = remove_magenta_bg(Image.open(body_src))
    body_cells = extract_grid(body_rgba, 4, 3, min_area=32)
    assert len(body_cells) == 12

    angel_rgba = remove_magenta_bg(Image.open(angel_src))
    angel_cells = extract_grid(angel_rgba, 2, 1, min_area=24)
    assert len(angel_cells) == 2

    # Replace slot 10 (angelHover) with dedicated no-feet layered-paper-wings Angel Hover,
    # and add slot 12 (angelCast) for no-feet Angel Dash/Cast!
    entries: list[tuple[str, np.ndarray, bool]] = []
    for idx, key in enumerate(BASE_KEYS):
        if key == 'angelHover':
            entries.append(('angelHover', angel_cells[0], True))
        else:
            entries.append((key, body_cells[idx], False))
    entries.append(('angelCast', angel_cells[1], True))

    ref_h = float(np.median([body_cells[i].shape[0] for i in (0, 4, 6)]))
    base_scale = body_height / ref_h

    # 4 cols x 4 rows high-res smooth cel-shaded atlas (matching Pain Tendo visual crispness)
    cw, ch = 320, 240
    cols, rows = 4, 4
    atlas = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    anchor_y = ch - 12

    for idx, (key, arr, is_angel) in enumerate(entries):
        ah, aw, _ = arr.shape
        if is_angel:
            # Give no-feet Paper Angel wings generous visual scale (~1.28x height) so head/torso match base Konan
            target_h = round(body_height * 1.28)
            local_scale = min(target_h / ah, (cw - 12) / aw, (ch - 14) / ah)
        else:
            local_scale = min(base_scale, (cw - 14) / aw, (ch - 16) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)
        gx, gy = (idx % cols) * cw, (idx // cols) * ch
        dy = gy + (anchor_y - nh) if not is_angel else gy + (ch - nh) // 2
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, dy))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [cw // 2, anchor_y if not is_angel else (ch - 18)],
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
    return sheet_meta, body_cells[0]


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
    body, idle_cell = pack_char_sheet(paths['body'], paths['angel'], 'atlas-v1.png', body_height=172)
    portrait = pack_portrait_from_cell(idle_cell, paths['body'])
    props = pack_props(paths['props'])
    meta = {
        'version': 2,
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
    print('Built Konan v2 Pain-style high-res portrait, 13-pose no-feet Angel body atlas, props atlas, and konan-frames.json.')


if __name__ == '__main__':
    main()
