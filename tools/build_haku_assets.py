"""Build Haku (dex 30028) unified 2-head chibi pixel-art portrait, 17-pose body atlas (11 base + 6 combat/mask poses), 8-prop Ice Release VFX atlas, and haku-frames.json."""
from __future__ import annotations

from collections import deque
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, find_objects, label

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / 'art-review' / 'haku' / 'source'
OUT_DIR = ROOT / 'art-review' / 'haku'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'haku.png'

BODY_SRC = SRC_DIR / 'body-v2-chibi.jpg'
SKILLS_SRC = SRC_DIR / 'skills-v2-chibi.jpg'
PROPS_SRC = SRC_DIR / 'props-v1.jpg'

BODY_GRID_KEYS = [
    'idle', 'run1', 'run2', 'hurt',
    'frontIdle', 'frontRun1', 'backIdle', 'backRun1',
    'castSenbon', 'castSeal', 'portraitIdle', 'faint',
]

SKILL_GRID_KEYS = [
    'maskIdle', 'maskDash1', 'maskDash2',
    'castSuisho', 'castMirrors', 'castMist',
]

PROP_KEYS = [
    'senbon', 'waterNeedle', 'iceMirror', 'iceMirrorShard',
    'iceShield', 'iceSpike', 'frostMark', 'iceBurst',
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

    # Protect crimson red hair ribbon (r >> b) and cyan-white ice (b >= r). Only true magenta pockets (both r & b >> g) are removed.
    if aggressive_holes:
        strict_hole = (m > 40) & (r > 95) & (b > 95) & (g < 155)
    else:
        strict_hole = (m > 48) & (r > 105) & (b > 105) & (g < 150)
    bg = vis | strict_hole
    dil = binary_dilation(bg, iterations=1)
    bg |= (dil & (~bg) & (m > 28) & (g < 155) & (b > 75))
    rgba[bg] = 0

    # Despill residual magenta edge bleed without damaging crimson red ribbon (r > b + 45) or blue ice (b > r + 20)
    dil2 = binary_dilation(bg, iterations=2)
    edge = dil2 & (~bg) & (m > 14) & (r > g + 14) & (b > g + 14)
    if np.any(edge):
        r_old = rgba[edge, 0].astype(np.int16)
        g_old = rgba[edge, 1].astype(np.int16)
        b_old = rgba[edge, 2].astype(np.int16)
        is_red = (r_old - b_old) > 45
        is_blue = (b_old - r_old) > 25
        cap = np.clip(g_old + 12, 0, 255).astype(np.uint8)
        cool_cap = np.clip(g_old + 26, 0, 255).astype(np.uint8)
        new_r = np.where(is_red, r_old, np.minimum(r_old, cap))
        new_b = np.where(is_blue, b_old, np.minimum(b_old, cool_cap))
        rgba[edge, 0] = np.clip(new_r, 0, 255).astype(np.uint8)
        rgba[edge, 2] = np.clip(new_b, 0, 255).astype(np.uint8)

    # Clear stray high-magenta specks
    rem_m = (rgba[:, :, 3] > 20) & (
        (np.minimum(rgba[:, :, 0].astype(np.int16), rgba[:, :, 2].astype(np.int16)) - rgba[:, :, 1].astype(np.int16)) > 48
    )
    rgba[rem_m] = 0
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


def find_body_bbox(arr: np.ndarray) -> tuple[int, int, int, int]:
    """Locate Haku's core silhouette excluding tiny detached flying senbon / water droplets."""
    a = arr[:, :, 3] > 60
    lbl, n = label(a)
    if n > 0:
        counts = np.bincount(lbl.ravel())
        counts[0] = 0
        best = int(counts.argmax())
        core = lbl == best
    else:
        core = a
    ys, xs = np.where(core if np.any(core) else a)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def find_head_anchor_x(arr: np.ndarray, key: str) -> float:
    if key == 'faint':
        return arr.shape[1] * 0.5
    bx0, by0, bx1, by1 = find_body_bbox(arr)
    bh = max(1, by1 - by0)
    upper = arr[by0:by0 + max(1, int(bh * 0.48)), bx0:bx1]
    a = upper[:, :, 3] > 60
    r = upper[:, :, 0].astype(np.int16)
    g = upper[:, :, 1].astype(np.int16)
    b = upper[:, :, 2].astype(np.int16)
    # Dark black hair pixels in upper half stabilize horizontal alignment across throwing/dashing poses
    dark = a & (r < 85) & (g < 85) & (b < 95)
    ys, xs = np.where(dark)
    if len(xs) >= 30:
        return bx0 + float(np.median(xs))
    return (bx0 + bx1) * 0.5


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
        'source': '.omx/naruto/portraits/haku.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [tw // 2, th - 2],
    }


def pack_char_sheet(body_src: Path, skills_src: Path, out_name: str, body_height: int = 90) -> tuple[dict, np.ndarray]:
    body_rgba = remove_magenta_bg_flood(Image.open(body_src))
    body_cells = extract_grid(body_rgba, 4, 3, min_area=20)
    assert len(body_cells) == 12, f'Expected 12 body cells, got {len(body_cells)}'

    skills_rgba = remove_magenta_bg_flood(Image.open(skills_src))
    skill_cells = extract_grid(skills_rgba, 3, 2, min_area=18)
    assert len(skill_cells) == 6, f'Expected 6 skill cells, got {len(skill_cells)}'

    portrait_cell = body_cells[10]  # portraitIdle

    entries: list[tuple[str, np.ndarray, bool]] = []
    for idx, key in enumerate(BODY_GRID_KEYS):
        if key == 'portraitIdle':
            continue
        entries.append((key, body_cells[idx], False))
    for key, arr in zip(SKILL_GRID_KEYS, skill_cells):
        entries.append((key, arr, True))

    ref_h = float(np.median([find_body_bbox(body_cells[i])[3] - find_body_bbox(body_cells[i])[1] for i in (0, 4, 6)]))
    base_scale = body_height / ref_h
    skill_ref_h = float(np.median([find_body_bbox(skill_cells[i])[3] - find_body_bbox(skill_cells[i])[1] for i in (0, 3, 4, 5)]))
    skill_scale = body_height / skill_ref_h
    print(f'body ref_h={ref_h:.1f} base_scale={base_scale:.4f} | skill ref_h={skill_ref_h:.1f} skill_scale={skill_scale:.4f}')

    cw, ch = 200, 128
    cols, rows = 6, 3
    atlas = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    anchor_y = ch - 8

    for idx, (key, arr, is_skill) in enumerate(entries):
        ah, aw, _ = arr.shape
        raw_scale = skill_scale if is_skill else base_scale
        local_scale = min(raw_scale, (cw - 8) / aw, (ch - 10) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.NEAREST)

        gx, gy = (idx % cols) * cw, (idx // cols) * ch
        head_x_in_sp = find_head_anchor_x(arr, key) * local_scale
        if key in ('castSenbon', 'castSeal', 'maskDash1', 'maskDash2', 'castSuisho'):
            dx = max(4, min(cw - nw - 4, round(cw * 0.5 - head_x_in_sp)))
            actual_anchor_x = max(20, min(cw - 20, round(dx + head_x_in_sp)))
        else:
            dx = (cw - nw) // 2
            actual_anchor_x = cw // 2

        _, _, _, by1 = find_body_bbox(arr)
        foot_y_in_sp = by1 * local_scale
        if key == 'faint':
            dy = anchor_y - nh
        else:
            dy = max(4, min(ch - nh - 2, round(anchor_y - foot_y_in_sp)))

        atlas.alpha_composite(sp, (gx + dx, gy + dy))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [actual_anchor_x, anchor_y],
            'bodyHeight': body_height,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
        print(f'  {key:14s} raw=({aw:3d}x{ah:3d}) scale={local_scale:.3f} packed=({nw:3d}x{nh:3d}) pos=({dx:2d},{dy:2d}) anchor=({actual_anchor_x},{anchor_y})')

    out_path = OUT_DIR / out_name
    atlas.save(out_path, optimize=True)
    return {
        'source': f'haku/{out_name}',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, portrait_cell


def pack_props(src: Path) -> dict:
    rgba = remove_magenta_bg_flood(Image.open(src), aggressive_holes=True)
    cells = extract_grid(rgba, 4, 2, min_area=12)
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
        atlas.alpha_composite(sp, (gx + (cw - nw) // 2, gy + (ch - nh) // 2))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [64, 64],
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
        print(f'  prop {key:14s} raw=({aw:3d}x{ah:3d}) packed=({nw:3d}x{nh:3d})')
    out_path = OUT_DIR / 'props-v1.png'
    atlas.save(out_path, optimize=True)
    return {
        'source': 'haku/props-v1.png',
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for p in (BODY_SRC, SKILLS_SRC, PROPS_SRC):
        assert p.exists(), f'Missing {p}'
    body, portrait_cell = pack_char_sheet(BODY_SRC, SKILLS_SRC, 'atlas-v1.png', body_height=90)
    portrait = pack_portrait_from_cell(portrait_cell, BODY_SRC)
    props = pack_props(PROPS_SRC)
    meta = {
        'version': 1,
        'dex': 30028,
        'slug': 'haku',
        'portrait': portrait,
        'sheets': {
            'body': body,
            'props': props,
        },
    }
    meta_path = ROOT / 'art-review' / 'haku-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Built Haku v1 unified 2-head chibi atlas ({len(body["frames"])} poses), portrait, props atlas ({len(props["frames"])} props), and haku-frames.json.')


if __name__ == '__main__':
    main()
