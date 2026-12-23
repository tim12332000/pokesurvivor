"""Build Isaac Newton (dex 30025) & Albert Einstein (dex 30026) unified chibi cel-shaded atlases.

Packs:
  - .omx/naruto/portraits/newton.png & einstein.png (96x112 standing portraits)
  - art-review/newton/atlas-v1.png & art-review/einstein/atlas-v1.png (4x3 12-pose sheets)
  - art-review/newton-frames.json & art-review/einstein-frames.json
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
BRAIN = Path(r'C:\Users\Tim\.gemini\antigravity\brain\0168cec8-9b14-426c-8d5c-035d8f8b1935')

BASE_KEYS = [
    'idle', 'run1', 'run2', 'cast',
    'frontIdle', 'frontRun1', 'frontRun2', 'frontCast',
    'backIdle', 'backRun1', 'backRun2', 'hurt',
]

HEROES = [
    {
        'dex': 30025,
        'slug': 'newton',
        'src_file': 'body-v1-chibi.jpg',
        'brain_path': BRAIN / 'isaac_newton_sprite_sheet_1798034440321.jpg',
    },
    {
        'dex': 30026,
        'slug': 'einstein',
        'src_file': 'body-v1-chibi.jpg',
        'brain_path': BRAIN / 'einstein_grandmaster_spritesheet_1798034443236.jpg',
    },
]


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


def build_hero(cfg: dict) -> None:
    slug = cfg['slug']
    dex = cfg['dex']
    src_dir = ROOT / 'art-review' / slug / 'source'
    out_dir = ROOT / 'art-review' / slug
    src_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    dst = src_dir / cfg['src_file']
    if cfg['brain_path'].exists():
        shutil.copy2(cfg['brain_path'], dst)
    assert dst.exists(), f'Missing source {dst}'

    rgba = remove_green_bg(Image.open(dst))
    cells = extract_grid(rgba, 4, 3, min_area=40)
    assert len(cells) == len(BASE_KEYS) == 12

    body_height = 140
    ref_h = float(np.median([cells[i].shape[0] for i in (0, 4, 8)]))
    base_scale = body_height / ref_h
    cw, ch = 192, 168
    atlas = Image.new('RGBA', (cw * 4, ch * 3), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(BASE_KEYS, cells)):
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

    out_path = out_dir / 'atlas-v1.png'
    atlas.save(out_path, optimize=True)
    portrait = pack_portrait_from_cell(cells[4], dst, slug)

    meta = {
        'version': 1,
        'dex': dex,
        'slug': slug,
        'portrait': portrait,
        'sheets': {
            'body': {
                'source': f'{slug}/atlas-v1.png',
                'bodyHeight': body_height,
                'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
                'frames': frames,
            },
        },
    }
    meta_path = ROOT / 'art-review' / f'{slug}-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Built {slug} (dex {dex}) portrait, atlas-v1.png, and {slug}-frames.json.')


def main() -> None:
    for cfg in HEROES:
        build_hero(cfg)


if __name__ == '__main__':
    main()
