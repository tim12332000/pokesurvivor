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


def pack_character_sheet(
    src_path: Path, out_path: Path, rel_source: str,
    keys: list[str], cols: int, rows: int,
    cw: int, ch: int, body_height: int, ref_indices: tuple[int, ...],
    post_process=None,
) -> tuple[dict, list[np.ndarray]]:
    rgba = remove_green_bg(Image.open(src_path))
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


def pack_arms_sheet(src_path: Path, out_path: Path, rel_source: str, keys: list[str], cols: int = 2, rows: int = 2, cell: int = 320) -> dict:
    rgba = remove_green_bg_strict(Image.open(src_path))
    cells = extract_grid(rgba, cols, rows, min_area=60)
    assert len(cells) == len(keys), f'Expected {len(keys)} arms/boulders, got {len(cells)}'

    atlas = Image.new('RGBA', (cell * cols, cell * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    for idx, (key, arr) in enumerate(zip(keys, cells)):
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
    }


def detect_choji_anchor(arr: np.ndarray) -> tuple[float, float, float]:
    """Detect (foot_midpoint_x, foot_y, body_h) directly from Choji's actual sandals/feet
    so every pose (including side/diagonal lunges) sits strictly centered between both feet
    with zero sliding or snapping when switching directions or mirroring (flipX)."""
    h, w, _ = arr.shape
    a = arr[:, :, 3]
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)

    armor = (a > 60) & (r > 120) & (r - np.maximum(g, b) > 45)
    ys_arm, xs_arm = np.where(armor)
    torso_cx = float(np.median(xs_arm)) if len(xs_arm) >= 25 else w * 0.5

    # Find overall vertical extent near torso for head_y & foot_y
    band = max(18, int(round(w * 0.22)))
    x0 = max(0, int(round(torso_cx - band)))
    x1 = min(w, int(round(torso_cx + band)))
    ys_s, _ = np.where(a[:, x0:x1] > 80)
    if len(ys_s) > 0:
        head_y = float(ys_s.min())
        torso_bot_y = float(ys_s.max())
    else:
        head_y, torso_bot_y = 0.0, float(h - 1)

    # Locate true foot-midpoint X from the bottom horizontal band (exclude low outstretched front fist in punch_s!)
    ys_all, xs_all = np.where(a > 80)
    max_y = int(ys_all.max()) if len(ys_all) else h - 1
    foot_band_top = max(0, max_y - max(10, int(round(h * 0.11))))
    foot_mask = a[foot_band_top:max_y + 1, :] > 80
    # Ignore any fist hanging strictly between the feet by taking left/right outer solid columns in foot band
    col_any = np.any(foot_mask, axis=0)
    foot_cols = np.where(col_any)[0]
    if len(foot_cols) >= 4:
        # Cluster contiguous X runs to separate left sandal vs right sandal (or fists)
        splits = np.where(np.diff(foot_cols) > 6)[0] + 1
        clusters = np.split(foot_cols, splits)
        if len(clusters) >= 2:
            # Pick the two outermost clusters representing left & right feet (exclude tiny noise < 4px)
            good = [c for c in clusters if len(c) >= 4]
            if len(good) >= 2:
                # For stomp_s/punch_s where fists reach near feet, take the pair centered closest to torso_cx
                best_pair = min(
                    [(good[i], good[j]) for i in range(len(good)) for j in range(i + 1, len(good))],
                    key=lambda pr: abs(0.5 * (np.mean(pr[0]) + np.mean(pr[1])) - torso_cx)
                )
                anchor_x = 0.5 * (float(np.mean(best_pair[0])) + float(np.mean(best_pair[1])))
                # Compute foot_y from the selected sandal clusters
                sel_mask = np.zeros_like(foot_mask)
                for c in best_pair:
                    sel_mask[:, c] = foot_mask[:, c]
                fy_rel = np.where(sel_mask)[0]
                foot_y = float(foot_band_top + fy_rel.max()) if len(fy_rel) else float(max_y)
            else:
                anchor_x = 0.5 * float(foot_cols[0] + foot_cols[-1])
                foot_y = float(max_y)
        else:
            anchor_x = 0.5 * float(foot_cols[0] + foot_cols[-1])
            foot_y = float(max_y)
    else:
        anchor_x = torso_cx
        foot_y = torso_bot_y

    body_h = float(np.clip(foot_y - head_y, h * 0.42, h * 0.98))
    return anchor_x, foot_y, body_h


def pack_attack_sheet(
    src_path: Path, out_path: Path, rel_source: str,
    keys: list[str], cols: int = 3, rows: int = 2,
    cell_w: int = 320, cell_h: int = 280, target_body_h: int = 160,
) -> tuple[dict, list[tuple[str, Image.Image, int, int]]]:
    rgba = remove_green_bg_strict(Image.open(src_path))
    cells = extract_grid(rgba, cols, rows, min_area=80)
    assert len(cells) == len(keys), f'Expected {len(keys)} attack poses, got {len(cells)}'

    # First pass: compute anchors & common scale so every pose fits cleanly inside cell_w x cell_h
    anchors = [detect_choji_anchor(arr) for arr in cells]
    med_body_h = float(np.median([bh for _, _, bh in anchors]))
    base_scale = target_body_h / max(1.0, med_body_h)

    atlas = Image.new('RGBA', (cell_w * cols, cell_h * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    debug_items: list[tuple[str, Image.Image, int, int]] = []

    for idx, (key, arr, (tcx, foot_y, body_h)) in enumerate(zip(keys, cells, anchors)):
        ah, aw, _ = arr.shape
        local_scale = min(base_scale, (cell_w - 16) / aw, (cell_h - 16) / ah)
        # Keep each cell's body normalized tightly near target_body_h while never clipping limbs
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.LANCZOS)

        # Place scaled torso center horizontally near cell_w // 2, clamped cleanly inside cell
        stcx = tcx * local_scale
        sfoot = foot_y * local_scale
        ox = int(round(np.clip(cell_w * 0.5 - stcx, 6, cell_w - nw - 6)))
        # Keep feet comfortably near bottom (target cell_h - 24), clamped inside cell
        oy = int(round(np.clip((cell_h - 24) - sfoot, 6, cell_h - nh - 6)))

        gx, gy = (idx % cols) * cell_w, (idx // cols) * cell_h
        atlas.alpha_composite(sp, (gx + ox, gy + oy))
        ax = int(round(ox + stcx))
        ay = int(round(oy + sfoot))
        norm_bh = max(1, round(body_h * local_scale))

        cell_dbg = Image.new('RGBA', (cell_w, cell_h), (28, 34, 42, 255))
        cell_dbg.alpha_composite(sp, (ox, oy))
        debug_items.append((key, cell_dbg, ax, ay))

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


def save_anchor_debug_sheet(debug_items: list[tuple[str, Image.Image, int, int]], out_path: Path) -> None:
    if not debug_items:
        return
    from PIL import ImageDraw
    cols = 3
    rows = (len(debug_items) + cols - 1) // cols
    cw, ch = debug_items[0][1].size
    sheet = Image.new('RGBA', (cols * cw, rows * ch), (20, 24, 30, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (key, cell_im, ax, ay) in enumerate(debug_items):
        gx, gy = (idx % cols) * cw, (idx // cols) * ch
        sheet.alpha_composite(cell_im, (gx, gy))
        cx, cy = gx + ax, gy + ay
        draw.line((cx - 18, cy, cx + 18, cy), fill=(255, 0, 255, 255), width=3)
        draw.line((cx, cy - 18, cx, cy + 18), fill=(0, 255, 255, 255), width=3)
        draw.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), outline=(255, 255, 0, 255), width=2)
        draw.text((gx + 8, gy + 8), f'{key} ({ax},{ay})', fill=(255, 255, 255, 255))
        draw.rectangle((gx, gy, gx + cw - 1, gy + ch - 1), outline=(90, 100, 115, 255), width=1)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, optimize=True)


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
            post_process=recolor_butterfly_wings_cyan,
        )
        sheets['butterfly'] = b_meta
        print(f'Packed cyan butterfly-v1.png ({b_meta["sha256"][:12]})')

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

    arms_src = src_dir / 'arms-v6-props.jpg'
    if not arms_src.exists():
        for cand in ('arms-v6-props.png', 'arms-v1-props.jpg', 'arms-v1-props.png'):
            p = src_dir / cand
            if p.exists():
                arms_src = p
                break
    if arms_src.exists():
        a_meta = pack_arms_sheet(
            arms_src, out_dir / 'arms-v1.png', f'{slug}/arms-v1.png',
            ARM_KEYS, 2, 2, 320,
        )
        sheets['arms'] = a_meta
        print(f'Packed arms-v1.png ({a_meta["sha256"][:12]}) from {arms_src.name}')

    debug_all: list[tuple[str, Image.Image, int, int]] = []
    fist_src = src_dir / 'attack-fist-v1.jpg'
    if fist_src.exists():
        af_meta, af_dbg = pack_attack_sheet(
            fist_src, out_dir / 'attack-fist-v1.png', f'{slug}/attack-fist-v1.png',
            ATTACK_FIST_KEYS, 3, 2, 320, 280, 160,
        )
        sheets['attackFist'] = af_meta
        debug_all.extend(af_dbg)
        print(f'Packed attack-fist-v1.png ({af_meta["sha256"][:12]})')

    palm_src = src_dir / 'attack-palm-v1.jpg'
    if palm_src.exists():
        ap_meta, ap_dbg = pack_attack_sheet(
            palm_src, out_dir / 'attack-palm-v1.png', f'{slug}/attack-palm-v1.png',
            ATTACK_PALM_KEYS, 3, 2, 320, 280, 160,
        )
        sheets['attackPalm'] = ap_meta
        debug_all.extend(ap_dbg)
        print(f'Packed attack-palm-v1.png ({ap_meta["sha256"][:12]})')

    if debug_all:
        save_anchor_debug_sheet(debug_all, out_dir / 'qa' / 'attack-anchors-debug.png')
        print('Saved attack-anchors-debug.png')

    meta = {
        'version': 7,
        'dex': dex,
        'slug': slug,
        'portrait': portrait,
        'sheets': sheets,
    }
    meta_path = ROOT / 'art-review' / f'{slug}-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Built {slug} (dex {dex}) v7 sheets={list(sheets.keys())}.')


if __name__ == '__main__':
    main()
