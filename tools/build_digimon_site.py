"""Build only the public game files, excluding local state and the upstream domain."""
from pathlib import Path
from datetime import datetime, timezone
import hashlib
import json
import re
import shutil
import struct
import subprocess

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist-digimon'
OUT.mkdir(exist_ok=True)
excluded = {'js/app.min.js', 'js/data/funding.js', 'js/ui/support-ui.js',
            'art-review/redrawn/temari-kamatari-v1.png', 'art-review/redrawn/temari-cyclone-wind-v1.png'}
# Remove obsolete files from an existing local artifact as well as fresh CI builds.
for name in excluded:
    stale=OUT/name
    assert stale.resolve().is_relative_to(OUT.resolve())
    stale.unlink(missing_ok=True)
tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
# New public runtime files must also be included in builds before a commit.
public_new = subprocess.check_output(
    ['git', 'ls-files', '--others', '--exclude-standard', '-z', '--', 'assets', 'css', 'js'],
    cwd=ROOT).decode().split('\0')
# Reviewed character runtime only; gallery controls and source references stay local.
review_runtime = ['art-review/' + name for name in [
    'cast-continuity.js', 'animation-assets.js', 'animation-runtime.js',
    'kyuubi-form.js', 'animation-assets.json', 'kyuubi-frames.json']]
metadata = json.loads((ROOT / 'art-review/animation-assets.json').read_text('utf-8'))
sources = {item['source'] for item in metadata.values()}
cloak = json.loads((ROOT / 'art-review/kyuubi-frames.json').read_text('utf-8'))
sources.add(cloak['source'])
sources.add(cloak['directional']['source'])
for source in sorted(sources):
    path = Path('art-review') / source
    assert source.startswith('redrawn/') and path.suffix == '.png'
    assert (ROOT / path).resolve().is_relative_to((ROOT / 'art-review/redrawn').resolve())
    review_runtime.append(path.as_posix())
portraits = json.loads((ROOT / '.omx/naruto/sprites.json').read_text('utf-8'))
for hero in ('naruto', 'sasuke', 'rock-lee', 'gaara', 'tenten'):
    source = portraits[hero]['preview']['source']
    assert source.startswith('.omx/naruto/portraits/') and Path(source).suffix == '.png'
    assert (ROOT / source).resolve().is_relative_to((ROOT / '.omx/naruto/portraits').resolve())
    review_runtime.append(source)
review_runtime.append('.omx/naruto-rasenshuriken-vfx.js')
review_runtime.extend(['.omx/naruto-shikamaru.js', '.omx/naruto-shikamaru-mass.js', '.omx/naruto-shikamaru-decoy.js',
                       '.omx/naruto-shikamaru-black-hole.js', '.omx/naruto-shikamaru-orbs.js', 'art-review/shikamaru-art.js',
                       'art-review/shikamaru-frames.json', 'art-review/shikamaru/atlas-v1.png',
                       'art-review/shikamaru/reference-shadow-geometry.js'])
deidara = json.loads((ROOT / 'art-review/deidara-frames.json').read_text('utf-8'))
review_runtime.extend(['.omx/naruto-deidara.js', 'art-review/deidara-art.js', 'art-review/deidara-frames.json',
                       '.omx/naruto/portraits/deidara.png'])
for sheet in deidara['sheets'].values():
    deidara_atlas = Path('art-review') / sheet['source']
    assert deidara_atlas.suffix == '.png' and (ROOT / deidara_atlas).resolve().is_relative_to((ROOT / 'art-review/deidara').resolve())
    atlas_bytes = (ROOT / deidara_atlas).read_bytes()
    assert hashlib.sha256(atlas_bytes).hexdigest() == sheet['sha256'], f'Deidara atlas differs from metadata: {deidara_atlas}'
    assert atlas_bytes.startswith(b'\x89PNG\r\n\x1a\n'), f'Invalid Deidara PNG: {deidara_atlas}'
    review_runtime.append(deidara_atlas.as_posix())
naruto_rework = json.loads((ROOT / 'art-review/naruto-frames.json').read_text('utf-8'))
review_runtime.extend(['.omx/naruto-rework.js', 'art-review/naruto-art.js', 'art-review/naruto-frames.json',
                       '.omx/naruto/portraits/naruto.png'])
for sheet in naruto_rework['sheets'].values():
    naruto_atlas = Path('art-review') / sheet['source']
    assert naruto_atlas.suffix == '.png' and (ROOT / naruto_atlas).resolve().is_relative_to((ROOT / 'art-review/naruto').resolve())
    atlas_bytes = (ROOT / naruto_atlas).read_bytes()
    assert hashlib.sha256(atlas_bytes).hexdigest() == sheet['sha256'], f'Naruto atlas differs from metadata: {naruto_atlas}'
    assert atlas_bytes.startswith(b'\x89PNG\r\n\x1a\n'), f'Invalid Naruto PNG: {naruto_atlas}'
    review_runtime.append(naruto_atlas.as_posix())
sasuke_rework = json.loads((ROOT / 'art-review/sasuke-frames.json').read_text('utf-8'))
review_runtime.extend(['art-review/sasuke-art.js', 'art-review/sasuke-frames.json'])
for sheet in sasuke_rework['sheets'].values():
    sasuke_atlas = Path('art-review') / sheet['source']
    assert sasuke_atlas.suffix == '.png' and (ROOT / sasuke_atlas).resolve().is_relative_to((ROOT / 'art-review/sasuke').resolve())
    atlas_bytes = (ROOT / sasuke_atlas).read_bytes()
    assert hashlib.sha256(atlas_bytes).hexdigest() == sheet['sha256'], f'Sasuke atlas differs from metadata: {sasuke_atlas}'
    assert atlas_bytes.startswith(b'\x89PNG\r\n\x1a\n'), f'Invalid Sasuke PNG: {sasuke_atlas}'
    review_runtime.append(sasuke_atlas.as_posix())
neji = json.loads((ROOT / 'art-review/neji-frames.json').read_text('utf-8'))
review_runtime.extend(['.omx/naruto-neji.js', 'art-review/neji-art.js', 'art-review/neji-frames.json',
                       '.omx/naruto/portraits/neji.png'])
for sheet in neji['sheets'].values():
    neji_atlas = Path('art-review') / sheet['source']
    assert neji_atlas.suffix == '.png' and (ROOT / neji_atlas).resolve().is_relative_to((ROOT / 'art-review/neji').resolve())
    atlas_bytes = (ROOT / neji_atlas).read_bytes()
    assert hashlib.sha256(atlas_bytes).hexdigest() == sheet['sha256'], f'Neji atlas differs from metadata: {neji_atlas}'
    assert atlas_bytes.startswith(b'\x89PNG\r\n\x1a\n'), f'Invalid Neji PNG: {neji_atlas}'
    review_runtime.append(neji_atlas.as_posix())

konan = json.loads((ROOT / 'art-review/konan-frames.json').read_text('utf-8'))
review_runtime.extend(['.omx/naruto-konan.js', 'art-review/konan-art.js', 'art-review/konan-frames.json',
                       'art-review/konan/ult-climax.png', '.omx/naruto/portraits/konan.png'])
for sheet in konan['sheets'].values():
    konan_atlas = Path('art-review') / sheet['source']
    assert konan_atlas.suffix == '.png' and (ROOT / konan_atlas).resolve().is_relative_to((ROOT / 'art-review/konan').resolve())
    atlas_bytes = (ROOT / konan_atlas).read_bytes()
    assert hashlib.sha256(atlas_bytes).hexdigest() == sheet['sha256'], f'Konan atlas differs from metadata: {konan_atlas}'
    assert atlas_bytes.startswith(b'\x89PNG\r\n\x1a\n'), f'Invalid Konan PNG: {konan_atlas}'
    review_runtime.append(konan_atlas.as_posix())

for phys_slug, phys_label in (('newton', 'Newton'), ('einstein', 'Einstein'), ('choji', 'Choji'), ('haku', 'Haku'), ('zabuza', 'Zabuza')):
    phys_meta = json.loads((ROOT / f'art-review/{phys_slug}-frames.json').read_text('utf-8'))
    review_runtime.extend([f'.omx/naruto-{phys_slug}.js', f'art-review/{phys_slug}-art.js',
                           f'art-review/{phys_slug}-frames.json', f'.omx/naruto/portraits/{phys_slug}.png'])
    for sheet in phys_meta['sheets'].values():
        phys_atlas = Path('art-review') / sheet['source']
        assert phys_atlas.suffix == '.png' and (ROOT / phys_atlas).resolve().is_relative_to((ROOT / f'art-review/{phys_slug}').resolve())
        atlas_bytes = (ROOT / phys_atlas).read_bytes()
        assert hashlib.sha256(atlas_bytes).hexdigest() == sheet['sha256'], f'{phys_label} atlas differs from metadata: {phys_atlas}'
        assert atlas_bytes.startswith(b'\x89PNG\r\n\x1a\n'), f'Invalid {phys_label} PNG: {phys_atlas}'
        review_runtime.append(phys_atlas.as_posix())
review_runtime.extend(['.omx/naruto-summoning.js', 'art-review/redrawn/gamabunta-summon-v2.png', 'art-review/redrawn/gamabunta-water-v1.png'])
review_runtime.extend('art-review/redrawn/'+name for name in ['gamabunta-sword-v1.png','gamabunta-oil-v1.png','gamabunta-combo-fox-v2.png'])
review_runtime.extend('art-review/redrawn/'+name for name in ['gamabunta-breath-actor-v1.png','gamabunta-oil-flame-v1.png'])
review_runtime.append('.omx/naruto-rasengan-vfx.js')
review_runtime.extend(['.omx/naruto-madara.js', '.omx/naruto-madara-camera.js', 'art-review/madara/runtime.js',
                       'art-review/madara/frames.json'])
madara = json.loads((ROOT / 'art-review/madara/frames.json').read_text('utf-8'))
assert {'taijutsu', 'bodyDirections', 'walkDirections', 'castingDirections', 'elements', 'wood',
        'rib', 'armored', 'perfect', 'ribDirections', 'armoredDirections', 'perfectDirections'} <= madara.get('sheets', {}).keys(), 'Madara production animation set is incomplete'
for sheet in [madara, *madara.get('sheets', {}).values()]:
    madara_atlas = Path('art-review/madara') / sheet['source']
    assert madara_atlas.suffix == '.png' and (ROOT / madara_atlas).resolve().is_relative_to((ROOT / 'art-review/madara').resolve())
    atlas_bytes = (ROOT / madara_atlas).read_bytes()
    assert hashlib.sha256(atlas_bytes).hexdigest() == sheet['sha256'], f'Madara atlas differs from reviewed metadata: {madara_atlas}'
    assert atlas_bytes.startswith(b'\x89PNG\r\n\x1a\n'), f'Invalid Madara PNG: {madara_atlas}'
    atlas_width, atlas_height = struct.unpack('>II', atlas_bytes[16:24])
    for frame in sheet['frames']:
        x, y, width, height = frame['rect']
        assert x >= 0 and y >= 0 and width > 0 and height > 0 and x + width <= atlas_width and y + height <= atlas_height, f'Madara frame outside atlas: {madara_atlas} / {frame["name"]}'
    review_runtime.append(madara_atlas.as_posix())
review_runtime.extend(['.omx/naruto/portraits/pain.png', '.omx/naruto/portraits/temari.png'])
assert sources == {
    'redrawn/naruto-common-v1.png', 'redrawn/naruto-skills-v2.png',
    'redrawn/sasuke-common-v1.png', 'redrawn/sasuke-skills-v2.png',
    'redrawn/sasuke-chidori-charge-v3.png', 'redrawn/sasuke-chidori-walk-v1.png',
    'redrawn/one-tail-v2.png', 'redrawn/one-tail-vertical-v1.png',
    'redrawn/lee-common-v1.png', 'redrawn/lee-skills-v1.png',
    'redrawn/lee-gates-common-v1.png', 'redrawn/lee-gates-skills-v1.png',
    'redrawn/lee-death-common-v3.png', 'redrawn/lee-death-skills-v3.png',
    'redrawn/lee-death-bandage-v3.png', 'redrawn/lee-death-front-lotus-hold-v3.png',
    'redrawn/lee-death-whirlwind-air-v3.png',
    'redrawn/gaara-common-v1.png', 'redrawn/gaara-skills-v1.png',
    'redrawn/tenten-common-v1.png', 'redrawn/tenten-skills-v1.png',
    'redrawn/tenten-twin-release-v1.png',
    'redrawn/lee-bandage-v1.png',
    'redrawn/lee-front-lotus-hold-v1.png',
    'redrawn/lee-whirlwind-air-v1.png',
}, 'Unexpected reviewed hero atlas inventory'
pain = json.loads((ROOT / 'art-review/pain-frames.json').read_text('utf-8'))
assert set(pain['bodies']) == {'tendo','asura','animal','human','preta','naraka','rhino','king'}, 'Six distinct Pain bodies and both summons are required'
review_runtime.extend(['art-review/pain-art.js', 'art-review/pain-frames.json'])
for item in pain['bodies'].values():
    path = Path('art-review') / item['source']
    assert item['source'].startswith('redrawn/') and path.suffix == '.png'
    assert (ROOT / path).resolve().is_relative_to((ROOT / 'art-review/redrawn').resolve())
    review_runtime.append(path.as_posix())
review_runtime.extend(['art-review/temari-art.js', 'art-review/temari-frames.json'])
kimimaro = json.loads((ROOT / 'art-review/kimimaro-frames.json').read_text('utf-8'))
review_runtime.extend(['art-review/kimimaro-art.js', 'art-review/kimimaro-frames.json', '.omx/naruto-kimimaro.js', '.omx/naruto/portraits/kimimaro.png'])
for sheet in kimimaro['sheets'].values():
    source = sheet['source']
    assert source.startswith('redrawn/kimimaro-') and Path(source).suffix == '.png'
    path = ROOT / 'art-review' / source
    assert path.resolve().is_relative_to((ROOT / 'art-review/redrawn').resolve())
    assert path.is_file(), f'Missing Kimimaro runtime atlas: {source}'
    review_runtime.append('art-review/' + source)
review_runtime.extend(['.omx/jujutsu.js', '.omx/jujutsu-art.js', '.omx/jjk-yuta.js', '.omx/jjk-ryu.js', '.omx/jjk-uro.js', 'art-review/jjk-skills-v2.json'])
review_runtime.extend(['.omx/lf2.js', '.omx/lf2-art.js', '.omx/lf2-audio.js', '.omx/lf2-freeze-combat.js'])
review_runtime.extend(['.omx/lf2-firen.js', '.omx/lf2-firen-art.js', '.omx/lf2-firen-combat.js', '.omx/lf2-bosses.js', '.omx/lf2-boss-art.js', '.omx/lf2-firzen-combat.js', '.omx/lf2-julian-combat.js'])
for hero in ['firzen', 'julian', 'firen']:
    boss_root = ROOT / 'assets/lf2' / hero
    boss = json.loads((boss_root / 'manifest.json').read_text('utf-8'))
    for item in boss['source']['files']:
        if 'runtime' not in item:
            continue
        source = (ROOT / item['runtime']).resolve()
        assert source.is_relative_to(boss_root.resolve()) and source.is_file()
        assert hashlib.sha256(source.read_bytes()).hexdigest() == item['runtime_sha256'], 'Classic boss asset changed'
    for obj in boss['objects'].values():
        for sheet in obj['sheets']:
            source = (boss_root / sheet['image']).resolve()
            assert source.is_relative_to(boss_root.resolve()) and source.is_file(), 'Missing classic boss atlas'
freeze_root = ROOT / 'assets/lf2/freeze'
freeze = json.loads((freeze_root / 'manifest.json').read_text('utf-8'))
for item in freeze['source']['files']:
    if 'runtime' not in item:
        continue
    source = (ROOT / item['runtime']).resolve()
    assert source.is_relative_to(freeze_root.resolve()) and source.is_file()
    assert hashlib.sha256(source.read_bytes()).hexdigest() == item['runtime_sha256'], 'Classic LF2 source pixels changed'
for obj in freeze['objects'].values():
    for sheet in obj['sheets']:
        source = (freeze_root / sheet['image']).resolve()
        assert source.is_relative_to(freeze_root.resolve()) and source.is_file(), 'Missing classic LF2 atlas'
review_runtime.extend('.omx/'+name+'.js' for name in ['combat-pulse','jujutsu-growth','jujutsu-vfx','trial-build','run-insights'])
review_runtime.extend('.omx/naruto/portraits/jjk-'+hero+'.png' for hero in ('yuta','ryu','uro'))
jujutsu = json.loads((ROOT / 'art-review/jjk-skills-v2.json').read_text('utf-8'))
assert set(jujutsu['sheets']) == {'yuta-common','ryu-common','uro-common','yuta-skills','ryu-skills','uro-skills','rika-skills'}, 'Corrected common and skill sheets for all three Sendai characters and Rika are required'
assert set(jujutsu['animations']) == {'yuta','ryu','uro','rika'}, 'Semantic animation registration is incomplete'
for sheet in jujutsu['sheets'].values():
    source = sheet['source']
    assert source.startswith('redrawn/jjk-') and Path(source).suffix == '.png'
    path = ROOT / 'art-review' / source
    assert path.resolve().is_relative_to((ROOT / 'art-review/redrawn').resolve())
    assert path.is_file(), f'Missing Jujutsu runtime atlas: {source}'
    review_runtime.append('art-review/' + source)
for source in ('temari-common-v1.png', 'temari-skills-v1.png', 'temari-kamatari-v2.png', 'temari-spin-v1.png'):
    review_runtime.append('art-review/redrawn/' + source)
for name in review_runtime + ['.omx/redrawn-init.js', '.omx/naruto-sexy-jutsu.js', 'art-review/naruto-sexy-jutsu/naruko-sprite.png', 'art-review/naruto-kyuubi/one-tail-standing.png', '.omx/naruto-lee-pursuit.js', '.omx/naruto-lee-drunken.js', '.omx/naruto-sand-guard.js', '.omx/damage-splash.js', '.omx/naruto-tenten.js', '.omx/naruto-pain.js', '.omx/naruto-temari.js', '.omx/naruto-temari-reflect.js', '.omx/temari-cyclone-vfx.js', '.omx/temari-coop.js', '.omx/naruto-pain-ui.js', '.omx/pain-beta.js', '.omx/menu-layout.css', '.omx/desktop-portrait.js', '.omx/portrait.html']:
    target = OUT / name
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / name, target)
for name in filter(None, tracked + public_new + ['.omx/naruto-en.js', '.omx/naruto-skills-en.js']):
    if name in excluded:
        continue
    path = Path(name)
    public = path.parts[0] in {'assets', 'css', 'js'}
    sandbox = name.startswith('.omx/') and (path.suffix in {'.js', '.css', '.html', '.png', '.json', '.md'})
    root_file = name in {'sw.js', 'manifest.webmanifest', 'version.json', 'LICENSE', 'LICENSE-NONCOMMERCIAL.md'}
    if not (public or sandbox or root_file):
        continue
    target = OUT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / path, target)

html_path = OUT / '.omx/digimon.html'
html = html_path.read_text(encoding='utf-8')
scripts = [source.split('?', 1)[0] for source in re.findall(r'<script\b[^>]*\bsrc="([^"]+)"', html)]
shadow_runtime = ['art-review/shikamaru/reference-shadow-geometry.js', '.omx/naruto-shikamaru.js',
                  '.omx/naruto-shikamaru-mass.js', '.omx/naruto-shikamaru-decoy.js',
                  '.omx/naruto-shikamaru-black-hole.js', '.omx/naruto-shikamaru-orbs.js', 'js/main.js']
assert all(scripts.count(source) == 1 for source in shadow_runtime), 'Missing or duplicate Shikamaru runtime script'
assert [scripts.index(source) for source in shadow_runtime] == sorted(scripts.index(source) for source in shadow_runtime), 'Incorrect Shikamaru runtime load order'
shadow_hole_atlas = (OUT / 'assets/naruto/shikamaru-black-hole.png').read_bytes()
assert shadow_hole_atlas[:8] == b'\x89PNG\r\n\x1a\n' and shadow_hole_atlas[12:16] == b'IHDR' and \
    struct.unpack('>IIBB', shadow_hole_atlas[16:26]) == (11 * 144, 2 * 86, 8, 6), 'Invalid Shikamaru black-hole RGBA atlas'
# Version the actual bytes, including local changes built before a commit.
def version_asset(match):
    source = match[2]
    digest = hashlib.sha256((OUT / source).read_bytes()).hexdigest()[:12]
    query = '?v=' + digest
    if source == 'art-review/madara/runtime.js':
        query += '&amp;data=' + hashlib.sha256((OUT / 'art-review/madara/frames.json').read_bytes()).hexdigest()[:12]
    if source == '.omx/naruto-shikamaru-black-hole.js':
        query += '&amp;data=' + hashlib.sha256(shadow_hole_atlas).hexdigest()[:12]
    if source == '.omx/lf2-art.js':
        query += '&amp;data=' + hashlib.sha256((OUT / 'assets/lf2/freeze/manifest.json').read_bytes()).hexdigest()[:12]
    if source == '.omx/lf2-boss-art.js':
        query += '&amp;data=' + hashlib.sha256(b''.join((OUT / 'assets/lf2' / hero / 'manifest.json').read_bytes() for hero in ['firzen', 'julian', 'firen'])).hexdigest()[:12]
    return match[1] + source + query + match[3]

html = re.sub(r'(<script\b[^>]*\bsrc=")(?!https?://)([^"?]+)(?:\?[^"\s]*)?(")',
              version_asset, html)
html = re.sub(r'(<link\b(?=[^>]*\brel="stylesheet")[^>]*\bhref=")(?!https?://)([^"?]+)(?:\?[^"\s]*)?(")',
              version_asset, html)
html = re.sub(r'<!-- seo:begin -->.*?<!-- seo:end -->', '', html, flags=re.S)
html = re.sub(r'<title>.*?</title>', '<title>Naruto Survivor</title>', html, flags=re.S)
html = html.replace('<html lang="es">', '<html lang="zh-TW">')
html = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="免費遊玩、非營利、無廣告、無付費內容。原作由 JPTER78 開發，感謝原作者；本網站為非官方跨界修改版。">', html)
for source in re.findall(r'<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"', html):
    if source.startswith(('js/', 'css/', '.omx/', 'art-review/')):
        assert (OUT / source.split('?', 1)[0]).is_file(), f'Missing runtime script: {source}'
build_hash = hashlib.sha256(html.encode('utf-8')).hexdigest()[:8]
build_time = datetime.now(timezone.utc)
build_version = f"v{build_time.strftime('%Y.%m.%d')}-{build_hash}"
if re.search(r'<meta\b[^>]*\bname="ps-version"[^>]*>', html):
    html = re.sub(r'(<meta\b[^>]*\bname="ps-version"[^>]*\bcontent=")[^"]*(")', rf'\g<1>{build_version}\2', html)
elif '</head>' in html:
    html = html.replace('</head>', f'<meta name="ps-version" content="{build_version}">\n</head>', 1)
else:
    html = f'<meta name="ps-version" content="{build_version}">\n' + html
html_path.write_text(html, encoding='utf-8')
(OUT / 'version.json').write_text(
    json.dumps({'v': build_version, 'at': build_time.strftime('%Y-%m-%dT%H:%M:%SZ')}, indent=2) + '\n',
    encoding='utf-8',
)
(OUT / 'index.html').write_text('''<!doctype html>
<html lang="zh-TW"><meta charset="utf-8"><meta name="robots" content="noindex">
<script>
const target=new URL('.omx/digimon.html',location.href);
target.search=location.search;
if(!target.searchParams.has('lang'))target.searchParams.set('lang','zh-TW');
target.hash=location.hash;
location.replace(target.href);
</script>
<noscript><meta http-equiv="refresh" content="0;url=.omx/digimon.html?lang=zh-TW"></noscript>
<title>PokéSurvivor 跨界同人沙盒版</title>
<a href=".omx/digimon.html?lang=zh-TW">開啟寶可夢 × 數碼寶貝 × 火影忍者</a></html>
''', encoding='utf-8')
(OUT / '.nojekyll').touch()
assert not (OUT / 'CNAME').exists(), 'Never publish the upstream custom domain'
assert not (OUT / '.omx/github_publish.py').exists(), 'Never publish local tooling'
print(f'Built Digimon site: {OUT}')
