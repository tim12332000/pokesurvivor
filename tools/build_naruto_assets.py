"""Build unified high-clarity Naruto Uzumaki (dex 30001) atlas and portrait.

Packs 30 consistent poses from the authored redrawn sheets
(`naruto-common-v1.png` & `naruto-skills-v2.png`) into Deidara's exact
6x5 (768x520, cell 128x104, bodyHeight=92, anchor=[64,100]) atlas contract,
and generates a crisp 96x112 Rasengan-holding portrait for character selection.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label, find_objects

ROOT = Path(__file__).resolve().parents[1]
COMMON_SRC = ROOT / 'art-review' / 'redrawn' / 'naruto-common-v1.png'
SKILLS_SRC = ROOT / 'art-review' / 'redrawn' / 'naruto-skills-v2.png'
OUT_DIR = ROOT / 'art-review' / 'naruto'
PORTRAIT_OUT = ROOT / '.omx' / 'naruto' / 'portraits' / 'naruto.png'

BODY_KEYS = [
    # Row 0 (Side-Right)
    'idle', 'run1', 'run2', 'seal', 'charge', 'release',
    # Row 1 (Side-Right actions + Damage/Faint)
    'recover', 'shout', 'summon', 'hurt', 'exhausted', 'faint',
    # Row 2 (Front)
    'frontIdle', 'frontRun1', 'frontRun2', 'frontSeal', 'frontCharge', 'frontRelease',
    # Row 3 (Front actions + Back base)
    'frontRecover', 'frontShout', 'frontSummon', 'backIdle', 'backRun1', 'backRun2',
    # Row 4 (Back actions)
    'backSeal', 'backCharge', 'backRelease', 'backRecover', 'backShout', 'backSummon',
]


def extract_grid(path: Path, cols: int, rows: int) -> list[list[np.ndarray]]:
    im = Image.open(path).convert('RGBA')
    rgba = np.array(im, dtype=np.uint8)
    h, w, _ = rgba.shape
    cw, ch = w / cols, h / rows
    grid: list[list[np.ndarray]] = []
    for r in range(rows):
        row_cells: list[np.ndarray] = []
        for c in range(cols):
            x0, y0 = int(round(c * cw)), int(round(r * ch))
            x1, y1 = int(round((c + 1) * cw)), int(round((r + 1) * ch))
            sub = rgba[y0:y1, x0:x1].copy()
            sub[sub[:, :, 3] < 48] = 0
            lbl, n = label(sub[:, :, 3] > 48)
            if n > 0:
                # Keep only the main character component (largest near cell center) + any large attached aura
                cy_c, cx_c = sub.shape[0] * 0.5, sub.shape[1] * 0.5
                comps = []
                for i, sl in enumerate(find_objects(lbl), 1):
                    if sl is None:
                        continue
                    mask = (lbl[sl] == i)
                    area = int(mask.sum())
                    if area < 35:
                        continue
                    by0, by1 = sl[0].start, sl[0].stop
                    bx0, bx1 = sl[1].start, sl[1].stop
                    # Reject tiny fragments hugging the outer border (bleed from adjacent cell)
                    touch_edge = (bx0 <= 2 or bx1 >= sub.shape[1] - 2 or by0 <= 2 or by1 >= sub.shape[0] - 2)
                    if touch_edge and area < 1800:
                        continue
                    dist = np.hypot((by0 + by1) * 0.5 - cy_c, (bx0 + bx1) * 0.5 - cx_c)
                    comps.append((area, dist, i, sl))
                keep = np.zeros(sub.shape[:2], dtype=bool)
                if comps:
                    comps.sort(key=lambda t: (-t[0], t[1]))
                    main_area = comps[0][0]
                    for area, dist, i, sl in comps:
                        if area >= main_area * 0.08:
                            keep[sl] |= (lbl[sl] == i)
                sub[~keep] = 0
            ys, xs = np.where(sub[:, :, 3] > 48)
            assert len(xs) > 0, f'Empty cell ({r},{c}) in {path.name}'
            row_cells.append(sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy())
        grid.append(row_cells)
    return grid


def build_portrait(skills: list[list[np.ndarray]]) -> dict:
    # Use Row 1 Col 1 (confident Naruto holding glowing Rasengan in front of chest)
    crop_arr = skills[1][1]
    crop = Image.fromarray(crop_arr)
    target_w, target_h = 96, 112
    scale = min((target_w - 6) / crop.width, (target_h - 6) / crop.height)
    nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    # Sharpen alpha edges to stay crisp on pixel-art UI
    arr = np.array(resized, dtype=np.uint8)
    arr[arr[:, :, 3] < 96] = 0
    arr[arr[:, :, 3] >= 96, 3] = 255
    resized = Image.fromarray(arr)

    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    px = (target_w - nw) // 2
    py = target_h - 2 - nh
    canvas.alpha_composite(resized, (px, py))
    PORTRAIT_OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PORTRAIT_OUT, optimize=True)
    return {
        'source': '.omx/naruto/portraits/naruto.png',
        'sourceSha256': hashlib.sha256(SKILLS_SRC.read_bytes()).hexdigest(),
        'sha256': hashlib.sha256(PORTRAIT_OUT.read_bytes()).hexdigest(),
        'size': [target_w, target_h],
        'anchor': [48, 110],
    }


def build_body_atlas(common: list[list[np.ndarray]], skills: list[list[np.ndarray]]) -> dict:
    # Map each of the 30 keys to the crispest matching authored pose
    pose_map: dict[str, np.ndarray] = {
        # Side-Right (Row 0 & Row 1)
        'idle': common[1][0],
        'run1': common[3][0],
        'run2': common[3][2],
        'seal': skills[0][1],         # Shadow clone cross-finger seal
        'charge': skills[1][1],       # Forming glowing blue Rasengan (upright centered)
        'release': skills[1][1],      # Centered Rasengan thrust without forward lunge slide
        'recover': common[7][1],      # Crisp upright ninja punch (for shadow clones & melee)
        'shout': skills[3][1],        # Power stance / battle cry
        'summon': skills[3][2],       # Summoning palm slam / ultimate
        'hurt': common[1][2],         # Recoil hurt
        'exhausted': common[6][1],    # Kneeling exhausted
        'faint': common[6][3],        # Fainted flat

        # Front (Row 2 & Row 3)
        'frontIdle': common[0][0],
        'frontRun1': common[2][0],
        'frontRun2': common[2][2],
        'frontSeal': common[5][0],    # Front hand-seal stance
        'frontCharge': skills[1][1],  # Holding glowing Rasengan
        'frontRelease': skills[1][1], # Centered Rasengan without lunge slide
        'frontRecover': common[7][1], # Upright punch
        'frontShout': skills[3][1],   # Power stance
        'frontSummon': skills[3][2],  # Summoning palm slam

        # Back (Row 3 & Row 4)
        'backIdle': common[0][2],
        'backRun1': common[4][0],
        'backRun2': common[4][2],
        'backSeal': common[5][2],
        'backCharge': common[5][2],
        'backRelease': common[5][3],
        'backRecover': common[0][3],
        'backShout': common[5][3],
        'backSummon': common[5][2],
    }

    # Normalize each source sheet independently by its own standing height so all 30 poses match identically
    common_ref_h = float(np.median([common[0][0].shape[0], common[1][0].shape[0], common[0][2].shape[0]]))
    skills_ref_h = float(np.median([skills[0][1].shape[0], skills[1][1].shape[0], skills[3][0].shape[0]]))
    body_height = 90
    common_scale = body_height / common_ref_h
    skills_scale = body_height / skills_ref_h
    from_skills = {
        'seal', 'charge', 'release', 'shout', 'summon',
        'frontCharge', 'frontRelease', 'frontShout', 'frontSummon',
    }

    cell_w, cell_h = 128, 104
    atlas = Image.new('RGBA', (cell_w * 6, cell_h * 5), (0, 0, 0, 0))
    frames: dict[str, dict] = {}

    for idx, key in enumerate(BODY_KEYS):
        crop_arr = pose_map[key]
        ch, cw, _ = crop_arr.shape
        sheet_scale = skills_scale if key in from_skills else common_scale
        local_scale = min(sheet_scale, (cell_w - 6) / cw, (cell_h - 6) / ch)
        nw, nh = max(1, round(cw * local_scale)), max(1, round(ch * local_scale))
        sprite = Image.fromarray(crop_arr).resize((nw, nh), Image.Resampling.LANCZOS)
        # Keep crisp pixel edges (no muddy translucent halo)
        arr = np.array(sprite, dtype=np.uint8)
        arr[arr[:, :, 3] < 88] = 0
        arr[arr[:, :, 3] >= 88, 3] = 255
        sprite = Image.fromarray(arr)

        gx, gy = (idx % 6) * cell_w, (idx // 6) * cell_h
        dx = gx + (cell_w - nw) // 2
        dy = gy + 100 - nh
        atlas.alpha_composite(sprite, (dx, dy))

        if 'front' in key:
            socket = [14, -46]
        elif 'back' in key:
            socket = [10, -52]
        elif key in ('release', 'recover'):
            socket = [32, -48]
        elif key in ('shout', 'summon'):
            socket = [18, -54]
        else:
            socket = [22, -46]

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
        'source': 'naruto/atlas-v1.png',
        'bodyHeight': body_height,
        'sha256': hashlib.sha256(out_path.read_bytes()).hexdigest(),
        'frames': frames,
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    common = extract_grid(COMMON_SRC, 4, 8)
    skills = extract_grid(SKILLS_SRC, 4, 4)

    portrait_meta = build_portrait(skills)
    body_sheet = build_body_atlas(common, skills)

    meta = {
        'version': 1,
        'dex': 30001,
        'provenance': 'Unified crisp 30-pose Naruto atlas & 96x112 Rasengan portrait packed from redrawn master sheets.',
        'commonSourceSha256': hashlib.sha256(COMMON_SRC.read_bytes()).hexdigest(),
        'skillsSourceSha256': hashlib.sha256(SKILLS_SRC.read_bytes()).hexdigest(),
        'portrait': portrait_meta,
        'sheets': {
            'body': body_sheet,
        },
    }
    frames_path = ROOT / 'art-review' / 'naruto-frames.json'
    frames_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f'Built portrait: {PORTRAIT_OUT}')
    print(f'Built body atlas: {OUT_DIR / "atlas-v1.png"} ({len(body_sheet["frames"])} frames)')
    print(f'Wrote metadata: {frames_path}')


if __name__ == '__main__':
    main()
