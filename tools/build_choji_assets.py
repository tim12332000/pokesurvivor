"""Build Choji Akimichi (dex 30027) v3 multi-form atlases & portrait.

Packs:
  - .omx/naruto/portraits/choji.png (96x112 standing portrait)
  - art-review/choji/atlas-v1.png (4x3 12-pose base sheet)
  - art-review/choji/butterfly-v1.png (4x2 8-pose Butterfly Mode sheet, when source exists)
  - art-review/choji/forms-v1.png (2x2 boulder/fist/palm/food props sheet, when source exists)
  - art-review/choji-frames.json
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
BRAIN_SRC = Path(r'C:\Users\Tim\.gemini\antigravity\brain\d5badc54-346c-4997-981d-93b8efd231e8\choji_shippuden_sprite_sheet_1798114783682.jpg')

BASE_KEYS = [
    'idle', 'run1', 'run2', 'cast',
    'frontIdle', 'frontRun1', 'frontRun2', 'frontCast',
    'backIdle', 'backRun1', 'backRun2', 'hurt',
]

BUTTERFLY_KEYS = [
    'idle', 'dash1', 'dash2', 'cast',
    'frontIdle', 'frontCharge', 'frontBurst', 'backFly',
]

FORM_KEYS = ['boulder', 'fist', 'palm', 'food']
ARM_KEYS = ['armFist', 'armPalm', 'boulderVert1', 'boulderVert2']


def remove_green_bg(im: Image.Image) -> np.ndarray:
    rgba = np.array(im.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    dom = g - np.maximum(r, b)
    cand = (dom > 50) & (g > 125)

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

    strict_hole = (dom > 80) & (g > 160) & (r < 125) & (b < 125)
    bg = vis | strict_hole
    dil = bg.copy()
    dil[1:, :] |= bg[:-1, :]
    dil[:-1, :] |= bg[1:, :]
    dil[:, 1:] |= bg[:, :-1]
    dil[:, :-1] |= bg[:, 1:]
    bg |= (dil & (~bg) & (dom > 30) & (g > 105))
    rgba[bg] = 0

    dil2 = bg.copy()
    dil2[1:, :] |= bg[:-1, :]
    dil2[:-1, :] |= bg[1:, :]
    dil2[:, 1:] |= bg[:, :-1]
    dil2[:, :-1] |= bg[:, 1:]
    edge = dil2 & (~bg) & (dom > 12)
    if np.any(edge):
        mx = np.maximum(r[edge], b[edge])
        rgba[edge, 1] = np.minimum(rgba[edge, 1], np.clip(mx + 10, 0, 255).astype(np.uint8))
    return rgba


def extract_grid(rgba: np.ndarray, cols: int, rows: int, min_area: int = 40) -> list[np.ndarray]:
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


def pack_portrait_from_cell(cell_arr: np.ndarray, src: Path, slug: str) -> dict:
    portrait_out = ROOT / '.omx' / 'naruto' / 'portraits' / f'{slug}.png'
    crop = Image.fromarray(cell_arr)
    tw, th = 96, 112
    scale = min((tw - 6) / crop.width, (th - 6) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((tw - nw) // 2, th - 2 - nh))
    portrait_out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(portrait_out, optimize=True)
    return {
        'source': f'.omx/naruto/portraits/{slug}.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(portrait_out.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [48, 110],
    }


def pack_character_sheet(
    src_path: Path, out_path: Path, rel_source: str,
    keys: list[str], cols: int, rows: int,
    cw: int, ch: int, body_height: int, ref_indices: tuple[int, ...],
) -> tuple[dict, list[np.ndarray]]:
    rgba = remove_green_bg(Image.open(src_path))
    cells = extract_grid(rgba, cols, rows, min_area=40)
    assert len(cells) == len(keys), f'Expected {len(keys)} cells, got {len(cells)}'

    ref_h = float(np.median([cells[i].shape[0] for i in ref_indices]))
    base_scale = body_height / ref_h
    atlas = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(keys, cells)):
        ah, aw, _ = arr.shape
        local_scale = min(base_scale, (cw - 8) / aw, (ch - 8) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)
        gx, gy = (idx % cols) * cw, (idx // cols) * ch
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, gy + (ch - 6) - nh))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [cw // 2, ch - 6],
            'bodyHeight': body_height,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
    atlas.save(out_path, optimize=True)
    return {
        'source': rel_source,
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, cells


def pack_props_sheet(src_path: Path, out_path: Path, rel_source: str, keys: list[str], cols: int = 2, rows: int = 2, cell: int = 256) -> dict:
    rgba = remove_green_bg(Image.open(src_path))
    cells = extract_grid(rgba, cols, rows, min_area=60)
    assert len(cells) == len(keys), f'Expected {len(keys)} props, got {len(cells)}'

    atlas = Image.new('RGBA', (cell * cols, cell * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(keys, cells)):
        ah, aw, _ = arr.shape
        scale = min((cell - 16) / aw, (cell - 16) / ah)
        nw, nh = max(1, round(aw * scale)), max(1, round(ah * scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)
        gx, gy = (idx % cols) * cell, (idx // cols) * cell
        ox, oy = (cell - nw) // 2, (cell - nh) // 2
        atlas.alpha_composite(sp, (gx + ox, gy + oy))
        frames[key] = {
            'rect': [gx, gy, cell, cell],
            'anchor': [cell // 2, cell // 2],
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
    atlas.save(out_path, optimize=True)
    return {
        'source': rel_source,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def pack_arms_sheet(src_path: Path, out_path: Path, rel_source: str, keys: list[str], cols: int = 2, rows: int = 2, cell: int = 320) -> dict:
    rgba = remove_green_bg(Image.open(src_path))
    cells = extract_grid(rgba, cols, rows, min_area=60)
    assert len(cells) == len(keys), f'Expected {len(keys)} arms/boulders, got {len(cells)}'

    atlas = Image.new('RGBA', (cell * cols, cell * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(keys, cells)):
        ah, aw, _ = arr.shape
        scale = min((cell - 16) / aw, (cell - 16) / ah)
        nw, nh = max(1, round(aw * scale)), max(1, round(ah * scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)
        gx, gy = (idx % cols) * cell, (idx // cols) * cell
        ox, oy = (cell - nw) // 2, (cell - nh) // 2
        atlas.alpha_composite(sp, (gx + ox, gy + oy))
        meta_entry: dict = {
            'rect': [gx, gy, cell, cell],
            'anchor': [cell // 2, cell // 2],
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
        if key.startswith('arm'):
            shoulder_x = ox + round(nw * 0.08)
            tip_x = ox + round(nw * 0.94)
            meta_entry['shoulderX'] = shoulder_x
            meta_entry['tipX'] = tip_x
            meta_entry['midY'] = cell // 2
            meta_entry['span'] = max(1, tip_x - shoulder_x)
        frames[key] = meta_entry
    atlas.save(out_path, optimize=True)
    return {
        'source': rel_source,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def main() -> None:
    slug = 'choji'
    dex = 30027
    src_dir = ROOT / 'art-review' / slug / 'source'
    out_dir = ROOT / 'art-review' / slug
    src_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    dst = src_dir / 'body-v1-chibi.jpg'
    if BRAIN_SRC.exists():
        shutil.copy2(BRAIN_SRC, dst)
    assert dst.exists(), f'Missing source {dst}'

    body_meta, body_cells = pack_character_sheet(
        dst, out_dir / 'atlas-v1.png', f'{slug}/atlas-v1.png',
        BASE_KEYS, 4, 3, 192, 168, 140, (0, 4, 8),
    )
    portrait = pack_portrait_from_cell(body_cells[4], dst, slug)
    sheets = {'body': body_meta}

    butterfly_src = src_dir / 'butterfly-v1-chibi.jpg'
    if not butterfly_src.exists():
        butterfly_png_src = src_dir / 'butterfly-v1-chibi.png'
        if butterfly_png_src.exists():
            butterfly_src = butterfly_png_src
    if butterfly_src.exists():
        b_meta, _ = pack_character_sheet(
            butterfly_src, out_dir / 'butterfly-v1.png', f'{slug}/butterfly-v1.png',
            BUTTERFLY_KEYS, 4, 2, 240, 200, 140, (0, 4, 7),
        )
        sheets['butterfly'] = b_meta
        print(f'Packed butterfly-v1.png ({b_meta["sha256"][:12]})')

    forms_src = src_dir / 'forms-v1-props.jpg'
    if not forms_src.exists():
        forms_png_src = src_dir / 'forms-v1-props.png'
        if forms_png_src.exists():
            forms_src = forms_png_src
    if forms_src.exists():
        f_meta = pack_props_sheet(
            forms_src, out_dir / 'forms-v1.png', f'{slug}/forms-v1.png',
            FORM_KEYS, 2, 2, 256,
        )
        sheets['forms'] = f_meta
        print(f'Packed forms-v1.png ({f_meta["sha256"][:12]})')

    arms_src = src_dir / 'arms-v1-props.jpg'
    if not arms_src.exists():
        arms_png_src = src_dir / 'arms-v1-props.png'
        if arms_png_src.exists():
            arms_src = arms_png_src
    if arms_src.exists():
        a_meta = pack_arms_sheet(
            arms_src, out_dir / 'arms-v1.png', f'{slug}/arms-v1.png',
            ARM_KEYS, 2, 2, 320,
        )
        sheets['arms'] = a_meta
        print(f'Packed arms-v1.png ({a_meta["sha256"][:12]})')

    meta = {
        'version': 5,
        'dex': dex,
        'slug': slug,
        'portrait': portrait,
        'sheets': sheets,
    }
    meta_path = ROOT / 'art-review' / f'{slug}-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Built {slug} (dex {dex}) v5 sheets={list(sheets.keys())}.')


if __name__ == '__main__':
    main()
