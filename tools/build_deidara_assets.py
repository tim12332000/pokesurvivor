"""Repack generated Deidara poses, portrait, and clay constructs into clean RGBA atlases.

No artwork is synthesized by this tool; it performs chroma-key background removal
with magenta spill suppression, connected-component measurement, and fixed-scale
NEAREST packing.
"""
from __future__ import annotations

from collections import deque
import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label, find_objects

ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = ROOT / 'art-review' / 'deidara' / 'source'
OUT_DIR = ROOT / 'art-review' / 'deidara'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'deidara.png'

BODY_KEYS = [
    # Row 0 (Side-Right)
    'idle', 'run1', 'run2', 'mould', 'throwPrepare', 'throwRelease',
    # Row 1 (Side-Right actions + Damage/Faint)
    'throwRecover', 'katsu', 'summon', 'hurt', 'exhausted', 'faint',
    # Row 2 (Front)
    'frontIdle', 'frontRun1', 'frontRun2', 'frontMould', 'frontThrowPrepare', 'frontThrowRelease',
    # Row 3 (Front actions + Back base)
    'frontThrowRecover', 'frontKatsu', 'frontSummon', 'backIdle', 'backRun1', 'backRun2',
    # Row 4 (Back actions)
    'backMould', 'backThrowPrepare', 'backThrowRelease', 'backThrowRecover', 'backKatsu', 'backSummon',
]

CLAY_KEYS = [
    'c1Spider', 'c1Bird', 'c2Dragon', 'c2Missile',
    'c2Mine', 'c3Doll', 'c4Karura', 'clayClone',
]


def remove_magenta_bg(im: Image.Image) -> np.ndarray:
    """Flood-fill remove #FF00FF magenta background from borders + clean edge spill."""
    rgba = np.array(im.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)

    # Strong magenta detector (handles JPEG compression fringes around #FF00FF)
    magenta_score = np.minimum(r, b) - g
    is_bg_cand = (magenta_score > 70) & (r > 130) & (b > 130) & (g < 145)

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_cand[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_cand[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Also remove enclosed bright magenta holes (e.g. between legs/arms) that are clearly #FF00FF
    strict_hole = (magenta_score > 135) & (r > 180) & (b > 180) & (g < 85)
    bg_mask = visited | strict_hole

    # Soft 1-pixel fringe cleanup around bg_mask where magenta spill exists
    dilated = bg_mask.copy()
    dilated[1:, :] |= bg_mask[:-1, :]
    dilated[:-1, :] |= bg_mask[1:, :]
    dilated[:, 1:] |= bg_mask[:, :-1]
    dilated[:, :-1] |= bg_mask[:, 1:]
    fringe = dilated & (~bg_mask)
    fringe_magenta = fringe & (magenta_score > 35) & (g < 150)
    bg_mask |= fringe_magenta

    rgba[bg_mask, 3] = 0
    # Zero RGB on fully transparent pixels (no hidden RGB leak)
    rgba[bg_mask, :3] = 0

    # Despill remaining edge pixels slightly tinted by magenta JPEG halo
    dilated2 = bg_mask.copy()
    dilated2[1:, :] |= bg_mask[:-1, :]
    dilated2[:-1, :] |= bg_mask[1:, :]
    dilated2[:, 1:] |= bg_mask[:, :-1]
    dilated2[:, :-1] |= bg_mask[:, 1:]
    edge = dilated2 & (~bg_mask) & (magenta_score > 20) & (r > 110) & (b > 110)
    if np.any(edge):
        # Pull magenta tint down toward neutral dark outline
        rgba[edge, 0] = np.minimum(rgba[edge, 0], np.clip(g[edge] + 25, 0, 255).astype(np.uint8))
        rgba[edge, 2] = np.minimum(rgba[edge, 2], np.clip(g[edge] + 25, 0, 255).astype(np.uint8))

    return rgba


def extract_grid_cells(rgba: np.ndarray, cols: int, rows: int) -> list[np.ndarray]:
    """Slice an evenly spaced grid and tighten each cell to its primary foreground bbox."""
    h, w, _ = rgba.shape
    cw = w / cols
    ch = h / rows
    cells = []
    for r in range(rows):
        for c in range(cols):
            x0 = int(round(c * cw))
            y0 = int(round(r * ch))
            x1 = int(round((c + 1) * cw))
            y1 = int(round((r + 1) * ch))
            sub = rgba[y0:y1, x0:x1].copy()
            # Keep connected components of meaningful size (> 40 px) to drop JPEG dust
            lbl, n = label(sub[:, :, 3] > 60)
            if n > 0:
                keep = np.zeros(sub.shape[:2], dtype=bool)
                for i, sl in enumerate(find_objects(lbl), 1):
                    if sl is not None and (lbl[sl] == i).sum() >= 40:
                        keep[sl] |= (lbl[sl] == i)
                sub[~keep, :] = 0
            ys, xs = np.where(sub[:, :, 3] > 60)
            assert len(xs) > 0, f'Empty sprite cell at row {r} col {c}'
            tight = sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
            cells.append(tight)
    return cells


def build_portrait() -> dict:
    src = SRC_DIR / 'portrait-raw.jpg'
    rgba = remove_magenta_bg(Image.open(src))
    lbl, _ = label(rgba[:, :, 3] > 60)
    keep = np.zeros(rgba.shape[:2], dtype=bool)
    for i, sl in enumerate(find_objects(lbl), 1):
        if sl is not None and (lbl[sl] == i).sum() >= 200:
            keep[sl] |= (lbl[sl] == i)
    rgba[~keep, :] = 0
    ys, xs = np.where(rgba[:, :, 3] > 60)
    crop = Image.fromarray(rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1])

    target_w, target_h = 96, 112
    scale = min((target_w - 6) / crop.width, (target_h - 6) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.NEAREST)
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    px = (target_w - nw) // 2
    py = target_h - 2 - nh
    canvas.alpha_composite(resized, (px, py))
    PORTRAIT_OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PORTRAIT_OUT, optimize=True)
    return {
        'source': '.omx/naruto/portraits/deidara.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [target_w, target_h],
        'anchor': [48, 110],
    }


def build_body_atlas() -> tuple[dict, str]:
    src = SRC_DIR / 'body-sheet-raw.jpg'
    rgba = remove_magenta_bg(Image.open(src))
    cells = extract_grid_cells(rgba, 6, 5)
    assert len(cells) == len(BODY_KEYS) == 30

    # Measure median standing height from idle/run/katsu poses for one fixed scale
    standing_indices = [BODY_KEYS.index(k) for k in ('idle', 'frontIdle', 'backIdle', 'katsu', 'frontKatsu', 'backKatsu')]
    ref_h = float(np.median([cells[i].shape[0] for i in standing_indices]))
    body_height = 92
    scale = body_height / ref_h

    cell_w, cell_h = 128, 104
    atlas = Image.new('RGBA', (cell_w * 6, cell_h * 5), (0, 0, 0, 0))
    frames: dict[str, dict] = {}

    for idx, (key, crop_arr) in enumerate(zip(BODY_KEYS, cells)):
        ch, cw, _ = crop_arr.shape
        # Clamp if an unusually wide pose (e.g. faint or summon) exceeds cell width
        local_scale = min(scale, (cell_w - 4) / cw, (cell_h - 4) / ch)
        nw, nh = max(1, round(cw * local_scale)), max(1, round(ch * local_scale))
        sprite = Image.fromarray(crop_arr).resize((nw, nh), Image.Resampling.NEAREST)
        gx, gy = (idx % 6) * cell_w, (idx // 6) * cell_h
        dx = gx + (cell_w - nw) // 2
        dy = gy + 100 - nh
        atlas.alpha_composite(sprite, (dx, dy))

        # Approximate hand socket relative to anchor [64, 100] for projectile spawn
        if 'front' in key:
            socket = [14, -46]
        elif 'back' in key:
            socket = [12, -52]
        elif key in ('throwRelease', 'throwRecover'):
            socket = [30, -48]
        elif key == 'katsu':
            socket = [14, -56]
        else:
            socket = [20, -46]

        frames[key] = {
            'rect': [gx, gy, cell_w, cell_h],
            'anchor': [64, 100],
            'bodyHeight': body_height,
            'visibleHeight': nh,
            'visibleWidth': nw,
            'handSocket': socket,
        }

    out_path = OUT_DIR / 'atlas-v1.png'
    atlas.save(out_path, optimize=True)
    return {
        'source': 'deidara/atlas-v1.png',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, hashlib.sha256(src.read_bytes()).hexdigest()


def build_clay_atlas() -> tuple[dict, str]:
    src = SRC_DIR / 'clay-sheet-raw.jpg'
    rgba = remove_magenta_bg(Image.open(src))
    cells = extract_grid_cells(rgba, 4, 2)
    assert len(cells) == len(CLAY_KEYS) == 8

    cell_w, cell_h = 128, 128
    atlas = Image.new('RGBA', (cell_w * 4, cell_h * 2), (0, 0, 0, 0))
    frames: dict[str, dict] = {}

    for idx, (key, crop_arr) in enumerate(zip(CLAY_KEYS, cells)):
        if key in ('c4Karura', 'clayClone'):
            # Convert reddish-orange crack pixels into clean porcelain-grey clay shadow so statues never look bloody
            crop_arr = crop_arr.copy()
            rr = crop_arr[:, :, 0].astype(np.int16)
            gg = crop_arr[:, :, 1].astype(np.int16)
            bb = crop_arr[:, :, 2].astype(np.int16)
            aa = crop_arr[:, :, 3]
            red_crack = (aa > 60) & (rr > bb + 28) & (rr > 120)
            crop_arr[red_crack, 0] = 148
            crop_arr[red_crack, 1] = 163
            crop_arr[red_crack, 2] = 184
        ch, cw, _ = crop_arr.shape
        fit = min((cell_w - 8) / cw, (cell_h - 8) / ch)
        nw, nh = max(1, round(cw * fit)), max(1, round(ch * fit))
        sprite = Image.fromarray(crop_arr).resize((nw, nh), Image.Resampling.NEAREST)
        gx, gy = (idx % 4) * cell_w, (idx // 4) * cell_h
        dx = gx + (cell_w - nw) // 2
        dy = gy + (cell_h - nh) // 2
        atlas.alpha_composite(sprite, (dx, dy))
        frames[key] = {
            'rect': [gx, gy, cell_w, cell_h],
            'anchor': [64, 64],
            'visibleWidth': nw,
            'visibleHeight': nh,
        }

    out_path = OUT_DIR / 'clay-atlas-v1.png'
    atlas.save(out_path, optimize=True)
    return {
        'source': 'deidara/clay-atlas-v1.png',
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, hashlib.sha256(src.read_bytes()).hexdigest()


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    portrait_meta = build_portrait()
    body_sheet, body_src_sha = build_body_atlas()
    clay_sheet, clay_src_sha = build_clay_atlas()

    meta = {
        'version': 1,
        'dex': 30022,
        'provenance': 'Original imagegen artwork; 30 Deidara body poses, 8 porcelain clay constructs, and 96x112 portrait packed with chroma-key removal and NEAREST scaling.',
        'bodySourceSha256': body_src_sha,
        'claySourceSha256': clay_src_sha,
        'portrait': portrait_meta,
        'sheets': {
            'body': body_sheet,
            'clay': clay_sheet,
        },
    }
    frames_path = ROOT / 'art-review' / 'deidara-frames.json'
    frames_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f'Built portrait: {PORTRAIT_OUT}')
    print(f'Built body atlas: {OUT_DIR / "atlas-v1.png"} ({len(body_sheet["frames"])} frames)')
    print(f'Built clay atlas: {OUT_DIR / "clay-atlas-v1.png"} ({len(clay_sheet["frames"])} frames)')
    print(f'Wrote metadata: {frames_path}')


if __name__ == '__main__':
    main()
