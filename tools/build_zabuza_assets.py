"""Build Momochi Zabuza (dex 30029) v2 Konan-head-parity 2-head chibi pixel-art portrait,
12-pose anti-shrink atlas (256x176 cells for towering Kubikiribōchō), 6-prop VFX atlas,
zabuza-frames.json, and head-parity side-by-side verification strip.
"""
from __future__ import annotations

from collections import deque
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, find_objects, label

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / 'art-review' / 'zabuza' / 'source'
OUT_DIR = ROOT / 'art-review' / 'zabuza'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'zabuza.png'
PARITY_OUT = ROOT / 'output' / 'zabuza-qa' / 'head-parity-konan-haku-zabuza.png'

BODY_SRC = SRC_DIR / 'body-v2-chibi.jpg'
PROPS_SRC = SRC_DIR / 'props-v1.jpg'

BODY_GRID_KEYS = [
    'idle', 'run1', 'run2', 'frontIdle',
    'frontRun1', 'backIdle', 'backRun1', 'cleaveWindup',
    'cleaveSwing', 'mistDash', 'hurt', 'demonForm',
]

PROP_KEYS = [
    'kubikiri', 'kubikiriBlood', 'crimsonArc',
    'waterPrison', 'demonAura', 'bleedMark',
]


def remove_magenta_bg_safe(im: Image.Image, protect_crimson_aura: bool = False, clear_holes: bool = False) -> np.ndarray:
    """Flood-fill remove pure bright #FF00FF magenta from borders while preserving crimson flames & deep indigo aura."""
    rgba = np.array(im.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    m = np.minimum(r, b) - g

    if protect_crimson_aura:
        cand = (m > 68) & (r > 165) & (b > 165) & (g < 120) & (np.abs(r - b) < 55)
    else:
        cand = (m > 58) & (r > 140) & (b > 140) & (g < 135)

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

    bg = vis
    if clear_holes:
        hole = (m > 62) & (r > 155) & (b > 155) & (g < 125) & (np.abs(r - b) < 48)
        bg = bg | hole
    elif protect_crimson_aura:
        ultra_hole = (m > 74) & (r > 180) & (b > 180) & (g < 105) & (np.abs(r - b) < 38)
        bg = bg | ultra_hole

    dil = binary_dilation(bg, iterations=1)
    if protect_crimson_aura:
        bg |= (dil & (~bg) & (m > 52) & (g < 125) & (b > 140) & (np.abs(r - b) < 50))
    else:
        bg |= (dil & (~bg) & (m > 38) & (g < 145) & (b > 110) & ((r - b) < 42))

    rgba[bg] = 0

    dil2 = binary_dilation(bg, iterations=2)
    edge = dil2 & (~bg) & (m > 18) & (r > g + 18) & (b > g + 18)
    if np.any(edge):
        r_old = rgba[edge, 0].astype(np.int16)
        g_old = rgba[edge, 1].astype(np.int16)
        b_old = rgba[edge, 2].astype(np.int16)
        is_red = (r_old - b_old) > 25
        is_blue = (b_old - r_old) > 25
        cap = np.clip(g_old + 16, 0, 255).astype(np.uint8)
        cool_cap = np.clip(g_old + 24, 0, 255).astype(np.uint8)
        rgba[edge, 0] = np.clip(np.where(is_red, r_old, np.minimum(r_old, cap)), 0, 255).astype(np.uint8)
        rgba[edge, 2] = np.clip(np.where(is_blue, b_old, np.minimum(b_old, cool_cap)), 0, 255).astype(np.uint8)

    if not protect_crimson_aura:
        rem_m = (rgba[:, :, 3] > 20) & (m > 65) & (r > 150) & (b > 150) & (g < 120) & (np.abs(r - b) < 45)
        rgba[rem_m] = 0
    return rgba


def trim_cell(sub: np.ndarray, min_area: int = 24) -> np.ndarray:
    lbl, n = label(sub[:, :, 3] > 60)
    if n > 0:
        keep = np.zeros(sub.shape[:2], dtype=bool)
        for i, sl in enumerate(find_objects(lbl), 1):
            if sl is not None and (lbl[sl] == i).sum() >= min_area:
                keep[sl] |= (lbl[sl] == i)
        sub[~keep] = 0
    ys, xs = np.where(sub[:, :, 3] > 60)
    assert len(xs) > 0, 'Empty cell after chroma key'
    return sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()


def find_head_bbox(arr: np.ndarray) -> tuple[int, int, int, int]:
    """Find Zabuza's dark spiky hair + face bounding box, ignoring the towering steel blade."""
    a = arr[:, :, 3] > 60
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    # Dark charcoal spiky hair pixels (very low RGB) vs bright steel grey blade
    hair = a & (r < 62) & (g < 62) & (b < 78)
    lbl, n = label(hair)
    if n > 0:
        # Keep hair blobs strictly in upper-ish area (ignore boots/pants)
        h = arr.shape[0]
        best_score, best_sl = -1, None
        for i, sl in enumerate(find_objects(lbl), 1):
            if sl is None:
                continue
            ys, xs = np.where(lbl[sl] == i)
            cy = sl[0].start + ys.mean()
            area = len(xs)
            if cy < h * 0.58 and area > best_score:
                best_score = area
                best_sl = sl
        if best_sl is not None:
            hx0, hy0, hx1, hy1 = best_sl[1].start, best_sl[0].start, best_sl[1].stop, best_sl[0].stop
            # Extend down slightly to chin/bandage (~1.05x hair width below hair top)
            est_head_h = max(hy1 - hy0, int((hx1 - hx0) * 1.08))
            return int(hx0), int(hy0), int(hx1), int(min(arr.shape[0], hy0 + est_head_h))
    ys, xs = np.where(a)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.min() + (ys.max() - ys.min()) * 0.48)


def find_char_core_x_and_feet(arr: np.ndarray) -> tuple[float, int, int, int]:
    """Return (head_center_x, hair_top_y, head_h, foot_y) ignoring towering/extending blade."""
    hx0, hy0, hx1, hy1 = find_head_bbox(arr)
    head_cx = (hx0 + hx1) * 0.5
    head_h = hy1 - hy0
    # Feet: bottommost opaque pixel within head column +/- 0.85 * head_width (ignores long trailing blade)
    hw = max(20, hx1 - hx0)
    cx0 = max(0, int(head_cx - hw * 0.85))
    cx1 = min(arr.shape[1], int(head_cx + hw * 0.85))
    ys, _ = np.where(arr[:, cx0:cx1, 3] > 60)
    foot_y = int(ys.max()) + 1 if len(ys) else arr.shape[0]
    return head_cx, hy0, head_h, foot_y


def pack_portrait_from_cell(portrait_arr: np.ndarray, src: Path) -> dict:
    """Pack frontIdle into 96x112 portrait matching Konan's visible head presence."""
    crop = Image.fromarray(portrait_arr)
    tw, th = 96, 112
    # Fit full towering sword cleanly inside portrait frame while keeping strong head readability
    scale = min((tw - 4) / crop.width, (th - 2) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.NEAREST)
    canvas = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((tw - nw) // 2, th - 1 - nh))
    PORTRAIT_OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PORTRAIT_OUT, optimize=True)
    return {
        'source': '.omx/naruto/portraits/zabuza.png',
        'sourceSha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [tw, th],
        'anchor': [tw // 2, th - 1],
    }


def pack_char_sheet(body_src: Path, out_name: str, body_height: int = 90) -> tuple[dict, np.ndarray]:
    raw_im = Image.open(body_src).convert('RGBA')
    w, h = raw_im.size
    cols, rows = 4, 3
    cw_src, ch_src = w / cols, h / rows
    cells: list[tuple[str, np.ndarray]] = []
    for idx, key in enumerate(BODY_GRID_KEYS):
        r, c = idx // cols, idx % cols
        x0, y0 = int(round(c * cw_src)), int(round(r * ch_src))
        x1, y1 = int(round((c + 1) * cw_src)), int(round((r + 1) * ch_src))
        crop_im = raw_im.crop((x0, y0, x1, y1))
        rgba = remove_magenta_bg_safe(
            crop_im,
            protect_crimson_aura=(key == 'demonForm'),
            clear_holes=(key != 'demonForm'),
        )
        cells.append((key, trim_cell(rgba, min_area=24)))

    cell_map = dict(cells)
    portrait_cell = cell_map['frontIdle']

    # Anti-shrink scaling: measure ACTUAL head-top-to-feet height of Konan-matching upright poses (excluding towering blade!).
    # Konan atlas frontIdle has headH=45px, bodyH=91px (bodyHeight=90). Match Zabuza's REAL head+body scale directly!
    ref_body_h = float(np.median([
        find_char_core_x_and_feet(cell_map[k])[3] - find_char_core_x_and_feet(cell_map[k])[1]
        for k in ('idle', 'frontIdle', 'backIdle')
    ]))
    ref_head_h = float(np.median([
        find_char_core_x_and_feet(cell_map[k])[2]
        for k in ('idle', 'frontIdle', 'backIdle')
    ]))
    # Blend head-parity slightly upward (Konan atlas headH=45px, target ~45px so screen head matches Konan!)
    scale_by_body = body_height / max(1.0, ref_body_h)
    scale_by_head = 45.0 / max(1.0, ref_head_h)
    base_scale = max(scale_by_body, min(scale_by_head, scale_by_body * 1.15))
    print(f'ref_body_h={ref_body_h:.1f} ref_head_h={ref_head_h:.1f} | scale_by_body={scale_by_body:.4f} scale_by_head={scale_by_head:.4f} -> base_scale={base_scale:.4f}')

    # Large 256x176 cells give generous vertical/horizontal headroom so towering Kubikiribōchō NEVER shrinks the head!
    cw, ch = 256, 176
    atlas_cols, atlas_rows = 4, 3
    atlas = Image.new('RGBA', (cw * atlas_cols, ch * atlas_rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    anchor_y = ch - 10

    for idx, (key, arr) in enumerate(cells):
        ah, aw, _ = arr.shape
        local_scale = min(base_scale, (cw - 8) / aw, (ch - 8) / ah)
        nw, nh = max(1, round(aw * local_scale)), max(1, round(ah * local_scale))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.NEAREST)

        gx, gy = (idx % atlas_cols) * cw, (idx // atlas_cols) * ch
        head_cx, _, _, foot_y_raw = find_char_core_x_and_feet(arr)
        head_x_in_sp = head_cx * local_scale
        foot_y_in_sp = foot_y_raw * local_scale

        # Anchor horizontally on character's head center so swinging/trailing giant sword never shifts Zabuza sideways!
        dx = max(4, min(cw - nw - 4, round(cw * 0.5 - head_x_in_sp)))
        actual_anchor_x = max(24, min(cw - 24, round(dx + head_x_in_sp)))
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
        'source': f'zabuza/{out_name}',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }, portrait_cell


def pack_props(src: Path) -> dict:
    raw_im = Image.open(src).convert('RGBA')
    w, h = raw_im.size
    cols, rows = 3, 2
    cw_src, ch_src = w / cols, h / rows
    cw, ch = 128, 128
    atlas = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
    frames: dict[str, dict] = {}

    for idx, key in enumerate(PROP_KEYS):
        r, c = idx // cols, idx % cols
        x0, y0 = int(round(c * cw_src)), int(round(r * ch_src))
        x1, y1 = int(round((c + 1) * cw_src)), int(round((r + 1) * ch_src))
        crop_im = raw_im.crop((x0, y0, x1, y1))
        rgba = remove_magenta_bg_safe(
            crop_im,
            protect_crimson_aura=(key in ('kubikiriBlood', 'crimsonArc', 'demonAura', 'bleedMark')),
            clear_holes=(key in ('kubikiri', 'kubikiriBlood')),
        )
        arr = trim_cell(rgba, min_area=18)
        ah, aw, _ = arr.shape
        fit = min((cw - 6) / aw, (ch - 6) / ah)
        nw, nh = max(1, round(aw * fit)), max(1, round(ah * fit))
        sp = Image.fromarray(arr).resize((nw, nh), Image.Resampling.NEAREST)
        gx, gy = c * cw, r * ch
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
        'source': 'zabuza/props-v1.png',
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def build_parity_strip() -> None:
    """Render side-by-side head parity image: Konan vs Haku vs Zabuza at 2x game scale + portraits."""
    PARITY_OUT.parent.mkdir(parents=True, exist_ok=True)
    W, H = 960, 420
    canvas = Image.new('RGBA', (W, H), (22, 28, 48, 255))
    draw = ImageDraw.Draw(canvas)
    foot_line_y = 330
    draw.line([(20, foot_line_y), (W - 20, foot_line_y)], fill=(120, 140, 180, 180), width=1)
    # Konan reference head top line (bodyHeight=90, draw at 2x height=128 -> ~90*1.422=128? Let's draw at exact 2x in-game: targetH=128px)
    target_h = 128
    # Reference chin/top lines from Konan
    for i, (slug, label_txt) in enumerate([('konan', 'Konan 30024'), ('haku', 'Haku 30028'), ('zabuza', 'Zabuza 30029 v2')]):
        meta = json.loads((ROOT / f'art-review/{slug}-frames.json').read_text('utf-8'))
        body = meta['sheets']['body']
        im = Image.open(ROOT / 'art-review' / body['source']).convert('RGBA')
        fr = body['frames']['frontIdle']
        sx, sy, sw, sh = fr['rect']
        ax, ay = fr['anchor']
        bh = fr.get('bodyHeight') or body.get('bodyHeight') or 90
        sc = target_h / bh
        crop = im.crop((sx, sy, sx + sw, sy + sh))
        nw, nh = max(1, round(sw * sc)), max(1, round(sh * sc))
        resized = crop.resize((nw, nh), Image.Resampling.NEAREST)
        cx = 160 + i * 310
        canvas.alpha_composite(resized, (round(cx - ax * sc), round(foot_line_y - ay * sc)))
        draw.text((cx - 45, 355), label_txt, fill=(235, 240, 255, 255))
        # Draw Konan head-top & chin guides across whole strip
        if slug == 'konan':
            arr = np.array(resized)
            ys, _ = np.where(arr[:, :, 3] > 60)
            top_y = round(foot_line_y - ay * sc) + int(ys.min())
            chin_y = top_y + round(45 * sc)
            draw.line([(20, top_y), (W - 20, top_y)], fill=(255, 210, 77, 200), width=1)
            draw.line([(20, chin_y), (W - 20, chin_y)], fill=(56, 189, 248, 200), width=1)
            draw.text((24, top_y - 16), 'Konan Head Top', fill=(255, 210, 77, 255))
            draw.text((24, chin_y + 4), 'Konan Chin', fill=(56, 189, 248, 255))
    canvas.save(PARITY_OUT, optimize=True)
    print(f'Wrote parity strip: {PARITY_OUT}')


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for p in (BODY_SRC, PROPS_SRC):
        assert p.exists(), f'Missing {p}'
    body, portrait_cell = pack_char_sheet(BODY_SRC, 'atlas-v2.png', body_height=90)
    portrait = pack_portrait_from_cell(portrait_cell, BODY_SRC)
    props = pack_props(PROPS_SRC)
    meta = {
        'version': 2,
        'dex': 30029,
        'slug': 'zabuza',
        'portrait': portrait,
        'sheets': {
            'body': body,
            'props': props,
        },
    }
    meta_path = ROOT / 'art-review' / 'zabuza-frames.json'
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    build_parity_strip()
    print(f'Built Zabuza v2 Konan-parity atlas ({len(body["frames"])} poses, 256x176), portrait, props atlas, and zabuza-frames.json.')


if __name__ == '__main__':
    main()
