"""Build Sasuke Uchiha (dex 30002) unified 2-head chibi pixel-art atlas matching Konan's style.

Packs:
  - 11 base poses (from 4x3 body-v1-chibi.jpg; portraitIdle exported separately as 96x112 portrait)
  - 6 combat/Chidori/Kusanagi poses (from 3x2 skills-v1-chibi.jpg)
into a 6x3 atlas (200x128 cells -> 1200x384) at bodyHeight=90 (matching Konan),
writes .omx/naruto/portraits/sasuke.png (96x112), and art-review/sasuke-frames.json.
"""
from __future__ import annotations

from collections import deque
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, find_objects, label

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / 'art-review' / 'sasuke' / 'source'
OUT_DIR = ROOT / 'art-review' / 'sasuke'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'sasuke.png'

BODY_SRC = SRC_DIR / 'body-v1-chibi.jpg'
SKILLS_SRC = SRC_DIR / 'skills-v1-chibi.jpg'

BODY_GRID_KEYS = [
    'idle', 'run1', 'run2', 'hurt',
    'frontIdle', 'frontRun1', 'backIdle', 'backRun1',
    'castThrow', 'castFireball', 'portraitIdle', 'faint',
]

SKILL_GRID_KEYS = [
    'chidoriCharge1', 'chidoriCharge2', 'chidoriRun1',
    'chidoriRun2', 'chidoriStrike', 'swordSlash',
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

    # Sasuke has zero magenta/purple in his canonical palette (red crest/eyes have b << r, navy has r < g+10).
    # Aggressively remove enclosed magenta pockets (between arm/torso, hair gaps, inside Chidori arcs).
    if aggressive_holes:
        strict_hole = (m > 38) & (r > 75) & (b > 75) & (g < 160)
    else:
        strict_hole = (m > 45) & (r > 80) & (b > 80) & (g < 155)
    bg = vis | strict_hole
    dil = binary_dilation(bg, iterations=1)
    bg |= (dil & (~bg) & (m > 26) & (g < 155))
    rgba[bg] = 0

    # Despill residual magenta/pink halo tint on silhouette edges without touching red (b << r) or navy (r <= g+15)
    dil2 = binary_dilation(bg, iterations=2)
    edge = dil2 & (~bg) & (m > 14) & (r > g + 14) & (b > g + 14)
    if np.any(edge):
        # Neutralize pinkish JPEG bleed toward natural dark outline / neutral tone
        r_old = rgba[edge, 0].astype(np.int16)
        g_old = rgba[edge, 1].astype(np.int16)
        b_old = rgba[edge, 2].astype(np.int16)
        cap = np.clip(g_old + 12, 0, 255).astype(np.uint8)
        rgba[edge, 0] = np.minimum(r_old, cap).astype(np.uint8)
        # Preserve slight cool-navy hue where blue originally dominated red
        cool_cap = np.clip(g_old + 24, 0, 255).astype(np.uint8)
        rgba[edge, 2] = np.where(b_old > r_old + 18, np.minimum(b_old, cool_cap), np.minimum(b_old, cap)).astype(np.uint8)
    # Remove any isolated tiny magenta specks remaining inside the sprite
    rem_m = (rgba[:, :, 3] > 20) & ((np.minimum(rgba[:, :, 0].astype(np.int16), rgba[:, :, 2].astype(np.int16)) - rgba[:, :, 1].astype(np.int16)) > 48)
    rgba[rem_m] = 0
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


def find_body_bbox(arr: np.ndarray) -> tuple[int, int, int, int]:
    """Locate Sasuke's core body (hair/navy/skin/shorts) excluding bright cyan/yellow/orange VFX and far sword blades."""
    a = arr[:, :, 3] > 60
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    # Exclude bright yellow/orange flames, golden-yellow outer Chidori lightning, and bright cyan/white sparks
    is_flame = (r > 200) & (g > 85) & (b < 115) & ((r - b) > 95)
    is_yellow_lightning = (r > 190) & (g > 140) & (b < 150) & ((r - b) > 55)
    is_lightning = (b > 175) & (g > 155) & ((b - r) > 35)
    is_bright_white = (r > 238) & (g > 238) & (b > 238)
    core = a & (~is_flame) & (~is_yellow_lightning) & (~is_lightning) & (~is_bright_white)
    # Keep the largest connected component (character body) so detached shuriken/sparks don't skew bounds
    lbl, n = label(core)
    if n > 0:
        counts = np.bincount(lbl.ravel())
        counts[0] = 0
        best = int(counts.argmax())
        core = lbl == best
    ys, xs = np.where(core if np.any(core) else a)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def strip_fireball_flame(arr: np.ndarray) -> np.ndarray:
    """Derive clean no-flame Tiger hand-seal frame (`castSeal`) from `castFireball`."""
    out = arr.copy()
    a = out[:, :, 3] > 60
    r = out[:, :, 0].astype(np.int16)
    g = out[:, :, 1].astype(np.int16)
    b = out[:, :, 2].astype(np.int16)
    # Locate bright orange/yellow flame pixels (far stronger saturation than Sasuke's face/hand skin)
    is_flame = a & (r > 185) & (g > 60) & (b < 135) & ((r - b) > 90)
    # Only strip pixels in the right flame plume (never touch skin tones on the left/body)
    bx0, _, bx1, _ = find_body_bbox(out)
    # Keep only flame region to the right of the body's main right-hand edge OR any orange cluster > 100 diff
    x_idx = np.arange(out.shape[1])[None, :]
    flame_mask = is_flame & ((x_idx >= int(bx1 * 0.85)) | ((r - b) > 105))
    # Dilate 2px slightly to remove dark-orange flame outline fringe, without eroding body
    dil_flame = binary_dilation(flame_mask, iterations=2)
    # Protect navy/dark-hair/skin/white core pixels from dilation
    is_outline_or_warm = (r > g + 18) & (r > b + 40)
    out[flame_mask | (dil_flame & is_outline_or_warm & (x_idx >= int(bx1 * 0.82)))] = 0
    # Keep only the largest connected component (Sasuke himself)
    lbl, n = label(out[:, :, 3] > 60)
    if n > 0:
        counts = np.bincount(lbl.ravel())
        counts[0] = 0
        best = int(counts.argmax())
        out[lbl != best] = 0
    ys, xs = np.where(out[:, :, 3] > 60)
    assert len(xs) > 0, 'castSeal became empty'
    return out[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()


def find_head_anchor_x(arr: np.ndarray, key: str) -> float:
    """Return horizontal anchor inside trimmed cell `arr` centered on Sasuke's hair/head mass."""
    if key == 'faint':
        return arr.shape[1] * 0.5
    bx0, by0, bx1, by1 = find_body_bbox(arr)
    bh = max(1, by1 - by0)
    upper = arr[by0:by0 + max(1, int(bh * 0.52)), bx0:bx1]
    a = upper[:, :, 3] > 60
    r = upper[:, :, 0].astype(np.int16)
    g = upper[:, :, 1].astype(np.int16)
    b = upper[:, :, 2].astype(np.int16)
    # Dark hair/navy pixels in upper half (robust against flame, shuriken, Chidori, katana)
    dark = a & (r < 95) & (g < 105) & (b < 130)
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
        'source': '.omx/naruto/portraits/sasuke.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [tw // 2, th - 2],
    }


def pack_char_sheet(
    body_src: Path,
    skills_src: Path,
    out_name: str,
    body_height: int = 90,
) -> tuple[dict, np.ndarray]:
    body_rgba = remove_magenta_bg_flood(Image.open(body_src))
    body_cells = extract_grid(body_rgba, 4, 3, min_area=32)
    assert len(body_cells) == 12, f'Expected 12 body cells, got {len(body_cells)}'

    skills_rgba = remove_magenta_bg_flood(Image.open(skills_src))
    skill_cells = extract_grid(skills_rgba, 3, 2, min_area=24)
    assert len(skill_cells) == 6, f'Expected 6 skill cells, got {len(skill_cells)}'

    portrait_cell = body_cells[10]  # portraitIdle

    entries: list[tuple[str, np.ndarray, bool]] = []
    for idx, key in enumerate(BODY_GRID_KEYS):
        if key == 'portraitIdle':
            continue
        entries.append((key, body_cells[idx], False))
    for key, arr in zip(SKILL_GRID_KEYS, skill_cells):
        entries.append((key, arr, True))
    # 18th frame: clean no-flame Tiger hand-seal derived from castFireball (fills 6x3 slot 18)
    entries.append(('castSeal', strip_fireball_flame(body_cells[9]), False))

    ref_h = float(np.median([body_cells[i].shape[0] for i in (0, 4, 6)]))
    base_scale = body_height / ref_h

    # Measure core body heights of the skill poses (excluding lightning arcs / weapon reach)
    skill_body_heights = []
    for idx in range(len(skill_cells)):
        _, by0, _, by1 = find_body_bbox(skill_cells[idx])
        skill_body_heights.append(by1 - by0)
    # Use standing/crouched median slightly compensating crouch (~94% of standing height)
    skill_ref_h = float(np.median(skill_body_heights))
    skill_scale = (body_height * 0.94) / skill_ref_h
    print(f'body ref_h={ref_h:.1f} base_scale={base_scale:.4f} | skill core_heights={skill_body_heights} ref_h={skill_ref_h:.1f} skill_scale={skill_scale:.4f}')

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
        # Align head horizontally on cell center (100) for projectiles/lightning/sword poses
        head_x_in_sp = find_head_anchor_x(arr, key) * local_scale
        if key in ('castThrow', 'castFireball', 'castSeal', 'chidoriCharge1', 'chidoriCharge2', 'chidoriRun1', 'chidoriRun2', 'chidoriStrike', 'swordSlash'):
            dx = round(cw * 0.5 - head_x_in_sp)
            # Clamp inside cell bounds
            dx = max(4, min(cw - nw - 4, dx))
        else:
            dx = (cw - nw) // 2

        # Align bottom of core body (feet) onto anchor_y so lightning under feet doesn't float Sasuke
        _, _, _, by1 = find_body_bbox(arr)
        foot_y_in_sp = by1 * local_scale
        if key == 'faint':
            dy = anchor_y - nh
        else:
            dy = round(anchor_y - foot_y_in_sp)
            dy = max(4, min(ch - nh - 2, dy))

        atlas.alpha_composite(sp, (gx + dx, gy + dy))
        actual_anchor_x = round(dx + head_x_in_sp) if key in ('castThrow', 'castFireball', 'castSeal', 'chidoriCharge1', 'chidoriCharge2', 'chidoriRun1', 'chidoriRun2', 'chidoriStrike', 'swordSlash') else (cw // 2)
        actual_anchor_x = max(20, min(cw - 20, actual_anchor_x))
        frames[key] = {
            'rect': [gx, gy, cw, ch],
            'anchor': [actual_anchor_x, anchor_y],
            'bodyHeight': body_height,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }
        print(f'  {key:16s} raw=({aw:3d}x{ah:3d}) scale={local_scale:.3f} packed=({nw:3d}x{nh:3d}) pos=({dx:2d},{dy:2d}) anchor=({actual_anchor_x},{anchor_y})')

    out_path = OUT_DIR / out_name
    atlas.save(out_path, optimize=True)
    sheet_meta = {
        'source': f'sasuke/{out_name}',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }
    return sheet_meta, portrait_cell


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    assert BODY_SRC.exists(), f'Missing {BODY_SRC}'
    assert SKILLS_SRC.exists(), f'Missing {SKILLS_SRC}'
    body, portrait_cell = pack_char_sheet(BODY_SRC, SKILLS_SRC, 'atlas-v1.png', body_height=90)
    portrait = pack_portrait_from_cell(portrait_cell, BODY_SRC)
    meta = {
        'version': 1,
        'dex': 30002,
        'slug': 'sasuke',
        'portrait': portrait,
        'sheets': {
            'body': body,
        },
    }
    meta_path = ROOT / 'art-review' / 'sasuke-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Built Sasuke v1 Konan-style 2-head chibi atlas ({len(body["frames"])} poses), portrait, and sasuke-frames.json.')


if __name__ == '__main__':
    main()
