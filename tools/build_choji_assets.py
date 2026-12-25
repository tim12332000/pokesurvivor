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
ARM_KEYS = ['armFist', 'armPalm', 'boulderSpinH', 'boulderSpinV']
ATTACK_FIST_KEYS = ['punch_e', 'punch_se', 'punch_s', 'punch_ne', 'punch_n', 'stomp_s']
ATTACK_PALM_KEYS = ['palm_e', 'palm_se', 'palm_s', 'palm_ne', 'palm_n', 'stomp_e']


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


def recolor_butterfly_wings_cyan(rgba: np.ndarray) -> np.ndarray:
    """Shift ONLY pink/magenta butterfly chakra wing pixels to canon glowing cyan-blue (~196° hue),
    preserving Choji's crimson samurai armor, chestnut hair, and warm skin tones untouched."""
    out = rgba.copy()
    alpha = out[:, :, 3]
    rgb = out[:, :, :3].astype(np.float32) / 255.0
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin

    hue = np.zeros_like(cmax)
    nz = delta > 1e-5
    mr = nz & (cmax == r)
    mg = nz & (cmax == g)
    mb = nz & (cmax == b)
    hue[mr] = ((g[mr] - b[mr]) / delta[mr]) % 6.0
    hue[mg] = (b[mg] - r[mg]) / delta[mg] + 2.0
    hue[mb] = (r[mb] - g[mb]) / delta[mb] + 4.0
    hue *= 60.0  # 0..360

    sat = np.where(cmax > 1e-5, delta / np.maximum(cmax, 1e-5), 0.0)
    # Pink/magenta wing membranes sit squarely in hue 265..342 with blue clearly above green.
    # Crimson red armor sits near hue 348..360 or 0..22 (and red >> blue).
    wing_mask = (
        (alpha > 20)
        & (hue >= 265.0) & (hue <= 344.0)
        & (sat >= 0.14)
        & (cmax >= 0.25)
        & (b >= g + 0.06)
    )
    if np.any(wing_mask):
        v = cmax[wing_mask]
        s = np.clip(sat[wing_mask] * 1.05, 0.0, 0.92)
        # Target bright anime cyan-blue: hue 194°..202° slight shimmer by brightness
        h_target = (196.0 + (1.0 - v) * 8.0) / 60.0
        hi = np.floor(h_target).astype(np.int32) % 6
        f = h_target - np.floor(h_target)
        p = v * (1.0 - s)
        q = v * (1.0 - s * f)
        t = v * (1.0 - s * (1.0 - f))
        nr = np.zeros_like(v)
        ng = np.zeros_like(v)
        nb = np.zeros_like(v)
        m3 = hi == 3
        nr[m3], ng[m3], nb[m3] = p[m3], q[m3], v[m3]
        m4 = hi == 4
        nr[m4], ng[m4], nb[m4] = t[m4], p[m4], v[m4]
        # fallback for any other sector (shouldn't happen around 196-204°)
        m_other = ~(m3 | m4)
        nr[m_other], ng[m_other], nb[m_other] = p[m_other], q[m_other], v[m_other]

        out[wing_mask, 0] = np.clip(np.round(nr * 255.0), 0, 255).astype(np.uint8)
        out[wing_mask, 1] = np.clip(np.round(ng * 255.0), 0, 255).astype(np.uint8)
        out[wing_mask, 2] = np.clip(np.round(nb * 255.0), 0, 255).astype(np.uint8)
    # Remove any olive/yellow-green chroma halo along the outer silhouette of cyan wings ONLY
    # (NO pink_scarf bleaching — preserves BOTH left and right red cheek swirls cleanly!)
    r = out[:, :, 0].astype(np.int16)
    g = out[:, :, 1].astype(np.int16)
    b = out[:, :, 2].astype(np.int16)

    # Outer-edge halo erosion & olive/green despill strictly adjacent to cyan-blue wing pixels
    bg = alpha <= 20
    dil = bg.copy()
    for _ in range(3):
        nd = dil.copy()
        nd[1:, :] |= dil[:-1, :]
        nd[:-1, :] |= dil[1:, :]
        nd[:, 1:] |= dil[:, :-1]
        nd[:, :-1] |= dil[:, 1:]
        dil = nd
    outer = dil & (~bg)
    if np.any(outer):
        ro, go, bo = r[outer], g[outer], b[outer]
        # Kill yellow-olive/brownish green-keyed halo pixels right outside wings
        olive = outer.copy()
        olive[outer] = (go >= bo - 4) & (ro >= bo - 10) & ((go - bo > 6) | (ro - bo > 12)) & (bo < 230)
        # Only strip olive pixels where nearest sprite mass is NOT Choji's brown hair/skin
        # (i.e. pixels adjacent to cyan-blue wing pixels!)
        cyan_px = (alpha > 20) & (b > r + 25) & (g > r + 15)
        c_dil = cyan_px.copy()
        for _ in range(5):
            nc = c_dil.copy()
            nc[1:, :] |= c_dil[:-1, :]
            nc[:-1, :] |= c_dil[1:, :]
            nc[:, 1:] |= c_dil[:, :-1]
            nc[:, :-1] |= c_dil[:, 1:]
            c_dil = nc
        kill_halo = olive & c_dil
        out[kill_halo] = 0
        # Despill remaining outer cyan edge pixels
        edge_despill = outer & c_dil & (~kill_halo)
        if np.any(edge_despill):
            mx = np.maximum(out[edge_despill, 0], out[edge_despill, 2])
            out[edge_despill, 1] = np.minimum(out[edge_despill, 1], mx)
    return out


def is_magenta_bg(im: Image.Image) -> bool:
    arr = np.array(im.convert('RGB'), dtype=np.int16)
    h, w, _ = arr.shape
    pts = [arr[0, 0], arr[0, w - 1], arr[h - 1, 0], arr[h - 1, w - 1]]
    hits = sum(1 for r, g, b in pts if r > 170 and b > 170 and g < 90)
    return hits >= 3


def remove_magenta_bg(im: Image.Image) -> np.ndarray:
    """Clean chroma-key removal for pure #FF00FF magenta background so forest-green jackets,
    navy hoods, crimson `食` kanji, cyan wings & white scarves remain 100% untouched."""
    rgba = np.array(im.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    dom = np.minimum(r, b) - g
    cand = (dom > 42) & (r > 130) & (b > 130)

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

    strict_hole = (dom > 72) & (r > 150) & (b > 150) & (g < 120)
    bg = vis | strict_hole
    dil = bg.copy()
    dil[1:, :] |= bg[:-1, :]
    dil[:-1, :] |= bg[1:, :]
    dil[:, 1:] |= bg[:, :-1]
    dil[:, :-1] |= bg[:, 1:]
    bg |= (dil & (~bg) & (dom > 24) & (r > 110) & (b > 110))
    rgba[bg] = 0

    # Strip any tiny trapped magenta-pink anti-alias pockets between fingers/hair
    a = rgba[:, :, 3]
    kill_inner = (a > 0) & (dom > 34) & (g < 125) & (r > 125) & (b > 125)
    rgba[kill_inner] = 0
    bg = rgba[:, :, 3] == 0

    # 2px border-only magenta despill (clamps R/B strictly on edge pixels touching transparent bg)
    dil2 = bg.copy()
    for _ in range(2):
        nd = dil2.copy()
        nd[1:, :] |= dil2[:-1, :]
        nd[:-1, :] |= dil2[1:, :]
        nd[:, 1:] |= dil2[:, :-1]
        nd[:, :-1] |= dil2[:, 1:]
        dil2 = nd
    edge = dil2 & (~bg) & (dom > 12)
    if np.any(edge):
        ge = g[edge]
        rgba[edge, 0] = np.minimum(r[edge], np.clip(ge + 18, 0, 255)).astype(np.uint8)
        rgba[edge, 2] = np.minimum(b[edge], np.clip(ge + 18, 0, 255)).astype(np.uint8)
    return rgba


def remove_bg_auto(im: Image.Image, strict: bool = False) -> np.ndarray:
    if is_magenta_bg(im):
        return remove_magenta_bg(im)
    return remove_green_bg_strict(im) if strict else remove_green_bg(im)


def pack_character_sheet(
    src_path: Path, out_path: Path, rel_source: str,
    keys: list[str], cols: int, rows: int,
    cw: int, ch: int, body_height: int, ref_indices: tuple[int, ...],
    post_process=None,
) -> tuple[dict, list[np.ndarray]]:
    rgba = remove_bg_auto(Image.open(src_path), strict=False)
    if post_process is not None:
        rgba = post_process(rgba)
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


def pack_props_sheet(
    src_path: Path, out_path: Path, rel_source: str, keys: list[str],
    cols: int = 2, rows: int = 2, cell: int = 256,
    overrides: dict[str, Path] | None = None,
    override_arrays: dict[str, np.ndarray] | None = None,
) -> dict:
    rgba = remove_bg_auto(Image.open(src_path), strict=False)
    cells = extract_grid(rgba, cols, rows, min_area=60)
    assert len(cells) == len(keys), f'Expected {len(keys)} props, got {len(cells)}'

    if overrides:
        for idx, key in enumerate(keys):
            ov_path = overrides.get(key)
            if ov_path and ov_path.exists():
                ov_rgba = remove_bg_auto(Image.open(ov_path), strict=True)
                ov_cells = extract_grid(ov_rgba, 1, 1, min_area=80)
                if ov_cells:
                    cells[idx] = ov_cells[0]
                    print(f'  Override prop [{key}] from {ov_path.name}')
    if override_arrays:
        for idx, key in enumerate(keys):
            if key in override_arrays:
                cells[idx] = override_arrays[key]
                print(f'  Override prop [{key}] from array cell')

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


def remove_green_bg_strict(im: Image.Image) -> np.ndarray:
    """Stricter chroma-green removal + global green-spill suppression for white motion streaks & hair spikes."""
    rgba = remove_green_bg(im)
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    a = rgba[:, :, 3]
    # Remove any green-tinted pixels trapped inside white motion-blur streaks or hair gaps
    dom = g - np.maximum(r, b)
    kill_inner = (a > 0) & (dom > 26) & (g > 110)
    rgba[kill_inner] = 0
    # Clamp green spill globally so white streaks stay pure crisp neutral white (never yellowish-green!)
    spill = (rgba[:, :, 3] > 0) & (g > np.maximum(r, b) + 2)
    if np.any(spill):
        mx = np.maximum(r[spill], b[spill]).clip(0, 255).astype(np.uint8)
        rgba[spill, 1] = np.minimum(rgba[spill, 1], mx)
    return rgba


def feather_arm_left_edge(arr: np.ndarray, frac: float = 0.14) -> np.ndarray:
    """Softly taper/feather the left sleeve cut edge so arm sprites blend naturally into expansion chakra puffs."""
    out = arr.copy()
    h, w, _ = out.shape
    fade_w = max(8, int(round(w * frac)))
    xs = np.linspace(0.0, 1.0, fade_w, dtype=np.float32)
    curve = xs * xs * (3.0 - 2.0 * xs)  # smoothstep 0 -> 1
    out[:, :fade_w, 3] = np.round(out[:, :fade_w, 3].astype(np.float32) * curve[None, :]).astype(np.uint8)
    return out


def pack_arms_sheet(src_path: Path, out_path: Path, rel_source: str, keys: list[str], cols: int = 2, rows: int = 2, cell: int = 320) -> tuple[dict, list[np.ndarray]]:
    rgba = remove_bg_auto(Image.open(src_path), strict=True)
    raw_cells = extract_grid(rgba, cols, rows, min_area=60)
    assert len(raw_cells) == len(keys), f'Expected {len(keys)} arms/boulders, got {len(raw_cells)}'

    atlas = Image.new('RGBA', (cell * cols, cell * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(keys, raw_cells)):
        if key.startswith('arm'):
            arr = feather_arm_left_edge(arr, frac=0.14)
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
    }, raw_cells


def detect_choji_anchor(arr: np.ndarray) -> tuple[float, float, float]:
    """Detect (foot_midpoint_x, foot_y, body_h) directly from Choji's crimson armor, chestnut hair,
    and eroded dark-charcoal sandal/pants blobs so giant fists, cyan palms, and 2px black ink outlines
    NEVER pull the foot anchor or distort bodyHeight normalization."""
    from scipy.ndimage import binary_erosion
    h, w, _ = arr.shape
    a = arr[:, :, 3]
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)

    # Prefer Part 1 Kid Choji forest-green vest; fall back to crimson armor/`食` kanji
    green_vest = (a > 60) & (g > 55) & (g < 170) & (g > r + 8) & (g >= b - 6) & (r < 125)
    crimson_armor = (a > 60) & (r > 110) & (g < 95) & (b < 95) & (r - g > 55)
    armor = green_vest if int(green_vest.sum()) >= 15 else crimson_armor
    ys_arm, xs_arm = np.where(armor)
    if len(xs_arm) >= 15:
        torso_cx = float(np.median(xs_arm))
        armor_top = float(np.percentile(ys_arm, 5))
        armor_bot = float(np.percentile(ys_arm, 95))
        armor_h = max(14.0, armor_bot - armor_top)
        armor_w = max(14.0, float(np.percentile(xs_arm, 95) - np.percentile(xs_arm, 5)))
    else:
        torso_cx, armor_top, armor_bot = w * 0.5, h * 0.38, h * 0.62
        armor_h, armor_w = max(14.0, armor_bot - armor_top), max(14.0, w * 0.16)

    # Navy cloth hood + chestnut brown hair tufts directly above torso (excludes peach fists & outlines)
    hx0 = max(0, int(round(torso_cx - armor_w * 0.78)))
    hx1 = min(w, int(round(torso_cx + armor_w * 0.78)))
    hy0 = max(0, int(round(armor_top - armor_h * 1.45)))
    hy1 = max(hy0 + 1, int(round(armor_top + 4)))
    hr = r[hy0:hy1, hx0:hx1]
    hg = g[hy0:hy1, hx0:hx1]
    hb = b[hy0:hy1, hx0:hx1]
    ha = a[hy0:hy1, hx0:hx1]
    navy_hood = (ha > 80) & (hb > hr + 18) & (hb > 60) & (hb < 195) & (hr < 100)
    hair_px = (ha > 80) & (hr > 85) & (hr < 205) & (hg > 40) & (hg < 135) & (hb > 15) & (hb < 95) & (hr - hb > 35)
    head_px = navy_hood | hair_px
    ys_h, xs_h = np.where(head_px)
    if len(ys_h) >= 20:
        head_y = float(hy0 + ys_h.min())
        head_cx = float(hx0 + np.median(xs_h))
        # Refine torso center toward actual head-armor centerline (resists side shoulder/sleeve bias)
        body_cx = 0.5 * (torso_cx + head_cx)
    else:
        head_y = max(0.0, armor_top - armor_h * 0.95)
        body_cx = torso_cx

    # Erode dark charcoal shorts & dark navy sandals below torso so thin black fist outlines disappear!
    # Wide lunge stances (punch_se / palm_e) extend sandals up to ~1.15× torso width from body_cx.
    sx0 = max(0, int(round(body_cx - armor_w * 1.15)))
    sx1 = min(w, int(round(body_cx + armor_w * 1.15)))
    sy0 = max(0, int(round(armor_bot - 2)))
    sy1 = min(h, int(round(armor_bot + armor_h * 0.95)))
    dark_raw = (
        (a[sy0:sy1, sx0:sx1] > 80)
        & (r[sy0:sy1, sx0:sx1] < 95)
        & (g[sy0:sy1, sx0:sx1] < 95)
        & (b[sy0:sy1, sx0:sx1] < 150)
    )
    # 2px erosion deletes thin black outlines of peach fists while keeping solid dark pants & sandals
    dark_solid = binary_erosion(dark_raw, iterations=1)
    anchor_x = body_cx
    foot_y = float(min(h - 1, armor_bot + armor_h * 0.52))
    # Find the actual lowest solid dark-sandal row per left/right foot cluster
    lbl_s, n_s = label(dark_solid)
    if n_s > 0:
        # Collect dark leg/sandal components with reasonable solid pixel area
        comps = []
        for cid, sl in enumerate(find_objects(lbl_s), 1):
            if sl is None:
                continue
            area = int((lbl_s[sl] == cid).sum())
            if area >= 25:
                cy0, cy1 = sl[0].start, sl[0].stop
                cx0, cx1 = sl[1].start, sl[1].stop
                comps.append((area, sx0 + 0.5 * (cx0 + cx1), sy0 + cy1))
        if comps:
            # Lowest dark pixels belong to sandals (not upper belt/shorts)
            max_bot = max(c[2] for c in comps)
            bottom_band = min(h - 1, int(round(max_bot + 3)))
            # Search exact foot pixels inside bottom 18% of leg/sandal region (excluding fists)
            fy_scan0 = max(sy0, int(round(max_bot - armor_h * 0.30)))
            sandal_bot = (
                (a[fy_scan0:bottom_band, sx0:sx1] > 80)
                & (r[fy_scan0:bottom_band, sx0:sx1] < 95)
                & (g[fy_scan0:bottom_band, sx0:sx1] < 95)
                & (b[fy_scan0:bottom_band, sx0:sx1] < 155)
            )
            # Only keep columns directly connected under dark_solid leg blobs
            dark_leg_cols = np.any(dark_solid, axis=0)
            sandal_bot &= dark_leg_cols[None, :]
            foot_cols = np.where(np.any(sandal_bot, axis=0))[0]
            if len(foot_cols) >= 4:
                splits = np.where(np.diff(foot_cols) > 5)[0] + 1
                clusters = [c for c in np.split(foot_cols, splits) if len(c) >= 3]
                if len(clusters) >= 2:
                    # Prefer the pair centered closest to body_cx
                    best_pair = min(
                        [(clusters[i], clusters[j]) for i in range(len(clusters)) for j in range(i + 1, len(clusters))],
                        key=lambda pr: abs(sx0 + 0.5 * (float(np.mean(pr[0])) + float(np.mean(pr[1]))) - body_cx),
                    )
                    anchor_x = sx0 + 0.5 * (float(np.mean(best_pair[0])) + float(np.mean(best_pair[1])))
                    sel = np.zeros_like(sandal_bot)
                    for c in best_pair:
                        sel[:, c] = sandal_bot[:, c]
                    ys_f = np.where(sel)[0]
                    foot_y = float(fy_scan0 + ys_f.max()) if len(ys_f) else max_bot
                else:
                    anchor_x = body_cx
                    foot_y = float(max_bot)
            else:
                anchor_x = body_cx
                foot_y = float(max_bot)

    # Actual head-to-sandals standing height (tight natural clamp around Choji's chibi proportions)
    raw_bh = max(16.0, foot_y - head_y)
    return anchor_x, foot_y, raw_bh


def pack_attack_sheet(
    src_path: Path, out_path: Path, rel_source: str,
    keys: list[str], cols: int = 3, rows: int = 2,
    cell_w: int = 480, cell_h: int = 420, target_body_h: int = 115,
) -> tuple[dict, list[tuple[str, Image.Image, int, int, int]]]:
    rgba = remove_bg_auto(Image.open(src_path), strict=True)
    cells = extract_grid(rgba, cols, rows, min_area=80)
    assert len(cells) == len(keys), f'Expected {len(keys)} attack poses, got {len(cells)}'

    anchors = [detect_choji_anchor(arr) for arr in cells]
    med_body_h = float(np.median([bh for _, _, bh in anchors]))
    base_scale = target_body_h / max(1.0, med_body_h)

    atlas = Image.new('RGBA', (cell_w * cols, cell_h * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    debug_items: list[tuple[str, Image.Image, int, int, int]] = []

    # Print per-frame diagnostics & normalize bodyHeight uniformly using median clean body height
    # so Choji's own torso/head stays identical scale when switching E -> SE -> S -> NE -> N!
    for idx, (key, arr, (tcx, foot_y, body_h)) in enumerate(zip(keys, cells, anchors)):
        ah, aw, _ = arr.shape
        local_scale = min(base_scale, (cell_w - 16) / aw, (cell_h - 16) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)

        stcx = tcx * local_scale
        sfoot = foot_y * local_scale
        ox = int(round(np.clip(cell_w * 0.5 - stcx, 6, cell_w - nw - 6)))
        # Keep feet around 68% height so colossal downward fists in punch_s / stomp_s never clip!
        oy = int(round(np.clip(cell_h * 0.68 - sfoot, 6, cell_h - nh - 6)))

        gx, gy = (idx % cols) * cell_w, (idx // cols) * cell_h
        atlas.alpha_composite(sp, (gx + ox, gy + oy))
        ax = int(round(ox + stcx))
        ay = int(round(oy + sfoot))
        norm_bh = max(1, round(med_body_h * local_scale))
        print(f'  [{key:9s}] anchor=({ax},{ay}) norm_bh={norm_bh} raw_bh={body_h:.1f} size=({nw}x{nh})')

        cell_dbg = Image.new('RGBA', (cell_w, cell_h), (28, 34, 42, 255))
        cell_dbg.alpha_composite(sp, (ox, oy))
        debug_items.append((key, cell_dbg, ax, ay, norm_bh))

        frames[key] = {
            'rect': [gx, gy, cell_w, cell_h],
            'anchor': [ax, ay],
            'bodyHeight': norm_bh,
            'visibleWidth': nw,
            'visibleHeight': nh,
        }

    atlas.save(out_path, optimize=True)
    return {
        'source': rel_source,
        'bodyHeight': target_body_h,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, debug_items


def save_anchor_debug_sheet(debug_items: list[tuple[str, Image.Image, int, int, int]], out_path: Path) -> None:
    if not debug_items:
        return
    from PIL import ImageDraw
    cols = 3
    rows = (len(debug_items) + cols - 1) // cols
    cw, ch = debug_items[0][1].size
    sheet = Image.new('RGBA', (cols * cw, rows * ch), (20, 24, 30, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (key, cell_im, ax, ay, norm_bh) in enumerate(debug_items):
        gx, gy = (idx % cols) * cw, (idx // cols) * ch
        sheet.alpha_composite(cell_im, (gx, gy))
        cx, cy = gx + ax, gy + ay
        draw.rectangle((cx - 28, cy - norm_bh, cx + 28, cy), outline=(0, 255, 100, 255), width=2)
        draw.line((cx - 20, cy, cx + 20, cy), fill=(255, 0, 255, 255), width=3)
        draw.line((cx, cy - 20, cx, cy + 20), fill=(0, 255, 255, 255), width=3)
        draw.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), outline=(255, 255, 0, 255), width=2)
        draw.text((gx + 8, gy + 8), f'{key} ({ax},{ay}) bh={norm_bh}', fill=(255, 255, 255, 255))
        draw.rectangle((gx, gy, gx + cw - 1, gy + ch - 1), outline=(90, 100, 115, 255), width=1)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, optimize=True)


def find_first(src_dir: Path, *names: str) -> Path | None:
    for name in names:
        p = src_dir / name
        if p.exists():
            return p
    return None


def main() -> None:
    slug = 'choji'
    dex = 30027
    src_dir = ROOT / 'art-review' / slug / 'source'
    out_dir = ROOT / 'art-review' / slug
    src_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    kid_body = find_first(src_dir, 'body-kid-v1.png', 'body-kid-v1.jpg')
    kid_mode = kid_body is not None
    if kid_mode:
        dst = kid_body
        body_meta, body_cells = pack_character_sheet(
            dst, out_dir / 'atlas-v1.png', f'{slug}/atlas-v1.png',
            BASE_KEYS, 4, 3, 216, 180, 140, (0, 4, 8),
        )
    else:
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
    print(f'Packed atlas-v1.png ({body_meta["sha256"][:12]}) from {dst.name} kid_mode={kid_mode}')

    butterfly_src = find_first(src_dir, 'butterfly-kid-v1.png', 'butterfly-kid-v1.jpg') if kid_mode else None
    b_is_kid = butterfly_src is not None
    if not butterfly_src:
        butterfly_src = find_first(src_dir, 'butterfly-v1-chibi.jpg', 'butterfly-v1-chibi.png')
    if butterfly_src and butterfly_src.exists():
        b_meta, _ = pack_character_sheet(
            butterfly_src, out_dir / 'butterfly-v1.png', f'{slug}/butterfly-v1.png',
            BUTTERFLY_KEYS, 4, 2, 260 if b_is_kid else 240, 210 if b_is_kid else 200, 140, (0, 4, 7),
            post_process=None if b_is_kid else recolor_butterfly_wings_cyan,
        )
        sheets['butterfly'] = b_meta
        print(f'Packed cyan butterfly-v1.png ({b_meta["sha256"][:12]}) from {butterfly_src.name}')

    arms_src = find_first(src_dir, 'arms-kid-v1.png', 'arms-kid-v1.jpg') if kid_mode else None
    a_is_kid = arms_src is not None
    if not arms_src:
        arms_src = find_first(src_dir, 'arms-v6-props.jpg', 'arms-v6-props.png', 'arms-v1-props.jpg', 'arms-v1-props.png')
    arm_cells_raw: list[np.ndarray] = []
    if arms_src and arms_src.exists():
        a_meta, arm_cells_raw = pack_arms_sheet(
            arms_src, out_dir / 'arms-v1.png', f'{slug}/arms-v1.png',
            ARM_KEYS, 2, 2, 320,
        )
        sheets['arms'] = a_meta
        print(f'Packed arms-v1.png ({a_meta["sha256"][:12]}) from {arms_src.name}')

    forms_src = find_first(src_dir, 'forms-v1-props.jpg', 'forms-v1-props.png')
    if forms_src and forms_src.exists():
        prop_overrides: dict[str, Path] = {}
        food_ov = find_first(src_dir, 'food-v2.png', 'food-v2.jpg')
        if food_ov:
            prop_overrides['food'] = food_ov
        arr_overrides: dict[str, np.ndarray] = {}
        if a_is_kid and len(arm_cells_raw) == 4:
            # Override boulder/fist/palm from arms-kid-v1 so ZERO Shippuden red armor remains!
            arr_overrides['fist'] = arm_cells_raw[0]
            arr_overrides['palm'] = arm_cells_raw[1]
            arr_overrides['boulder'] = arm_cells_raw[2]
        f_meta = pack_props_sheet(
            forms_src, out_dir / 'forms-v1.png', f'{slug}/forms-v1.png',
            FORM_KEYS, 2, 2, 256,
            overrides=prop_overrides,
            override_arrays=arr_overrides,
        )
        sheets['forms'] = f_meta
        print(f'Packed forms-v1.png ({f_meta["sha256"][:12]})')

    debug_all: list[tuple[str, Image.Image, int, int, int]] = []
    debug_fist_v10: list[tuple[str, Image.Image, int, int, int]] = []
    debug_v9: list[tuple[str, Image.Image, int, int, int]] = []
    fist_src = find_first(src_dir, 'attack-fist-kid-v1.png', 'attack-fist-kid-v1.jpg') if kid_mode else None
    if not fist_src and not kid_mode:
        fist_src = src_dir / 'attack-fist-v1.jpg'
    if fist_src and fist_src.exists():
        af_meta, af_dbg = pack_attack_sheet(
            fist_src, out_dir / 'attack-fist-v1.png', f'{slug}/attack-fist-v1.png',
            ATTACK_FIST_KEYS, 3, 2, 640, 540, 125,
        )
        sheets['attackFist'] = af_meta
        debug_fist_v10.extend(af_dbg)
        print(f'Packed attack-fist-v1.png ({af_meta["sha256"][:12]}) from {fist_src.name}')

    palm_src = find_first(src_dir, 'attack-palm-kid-v1.png', 'attack-palm-kid-v1.jpg') if kid_mode else None
    if not palm_src and not kid_mode:
        palm_src = src_dir / 'attack-palm-v1.jpg'
    if palm_src and palm_src.exists():
        ap_meta, ap_dbg = pack_attack_sheet(
            palm_src, out_dir / 'attack-palm-v1.png', f'{slug}/attack-palm-v1.png',
            ATTACK_PALM_KEYS, 3, 2, 480, 420, 195,
        )
        sheets['attackPalm'] = ap_meta
        debug_all.extend(ap_dbg)
        print(f'Packed attack-palm-v1.png ({ap_meta["sha256"][:12]}) from {palm_src.name}')

    extra_specs = (
        ('attackFistWindup', ('attack-fist-windup-kid-v1.png', 'attack-fist-windup-kid-v1.jpg') if kid_mode else ('attack-fist-windup-v1.jpg',), 'attack-fist-windup-v1.png', ATTACK_FIST_KEYS),
        ('attackFistFollow', ('attack-fist-follow-kid-v1.png', 'attack-fist-follow-kid-v1.jpg') if kid_mode else ('attack-fist-follow-v1.jpg',), 'attack-fist-follow-v1.png', ATTACK_FIST_KEYS),
        ('attackPalmWindup', ('attack-palm-windup-kid-v1.png', 'attack-palm-windup-kid-v1.jpg') if kid_mode else ('attack-palm-windup-v1.jpg',), 'attack-palm-windup-v1.png', ATTACK_PALM_KEYS),
        ('attackPalmClap', ('attack-palm-clap-kid-v1.png', 'attack-palm-clap-kid-v1.jpg') if kid_mode else ('attack-palm-clap-v1.jpg',), 'attack-palm-clap-v1.png', ATTACK_PALM_KEYS),
    )
    for sheet_key, src_cands, out_name, keys in extra_specs:
        extra_src = find_first(src_dir, *src_cands)
        if extra_src and extra_src.exists():
            emeta, edbg = pack_attack_sheet(
                extra_src, out_dir / out_name, f'{slug}/{out_name}',
                keys, 3, 2, 480, 420, 195,
            )
            sheets[sheet_key] = emeta
            debug_v9.extend(edbg)
            print(f'Packed {out_name} ({emeta["sha256"][:12]}) from {extra_src.name}')

    if debug_all:
        save_anchor_debug_sheet(debug_all, out_dir / 'qa' / 'attack-anchors-debug.png')
        print('Saved attack-anchors-debug.png')
    if debug_fist_v10:
        save_anchor_debug_sheet(debug_fist_v10, out_dir / 'qa' / 'attack-fist-v10-debug.png')
        print('Saved attack-fist-v10-debug.png')
    if debug_v9:
        save_anchor_debug_sheet(debug_v9, out_dir / 'qa' / 'attack-anchors-v9-debug.png')
        print('Saved attack-anchors-v9-debug.png')

    meta = {
        'version': 13 if kid_mode else 11,
        'dex': dex,
        'slug': slug,
        'portrait': portrait,
        'sheets': sheets,
    }
    meta_path = ROOT / 'art-review' / f'{slug}-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Built {slug} (dex {dex}) v{meta["version"]} sheets={list(sheets.keys())}.')


if __name__ == '__main__':
    main()
