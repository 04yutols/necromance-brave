"""Depth 10 art import: adapted from scripts/import-depth8-art.py.
Run from repo root: python3 <this> <assets.csv> <assets-src-dir>
CSV columns: 分類,種類,対象,...,ファイル名,... (139 rows, all A).
Emits depth10MapArtData.ts, depth10EquipmentIconData.ts, registeredRegionArt/NR_*.json,
and scripts/depth10-art.csv ledger."""
import base64, csv, io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import binary_propagation

art = Path('packages/ui-client/src/necromance/art')
engine = Path('packages/cardinal-engine/src/execution')
manifest, srcdir = Path(sys.argv[1]), Path(sys.argv[2])
with manifest.open(newline='', encoding='utf-8-sig') as stream:
    rows = list(csv.DictReader(stream))
assert len(rows) == 139, len(rows)
paths = {p.name: p for p in srcdir.rglob('*.png')}
by_key = {}
for row in rows:
    key = (row['分類'], row['種類'], row['対象'])
    assert key not in by_key, key
    assert row['ファイル名'] in paths, row['ファイル名']
    row['_path'] = paths[row['ファイル名']]
    by_key[key] = row
ledger, outputs = {}, {}

def bake(row, file, key, size, mode='sprite'):
    image = Image.open(row['_path']).convert('RGBA')
    if mode == 'scene':
        image = ImageOps.fit(image.convert('RGB'), size, Image.Resampling.LANCZOS)
    elif mode == 'map':
        image.thumbnail(size, Image.Resampling.LANCZOS)
    else:
        pixels = np.array(image)
        dark = pixels[:, :, :3].max(axis=2) <= 15
        edge = dark.copy(); edge[1:-1, 1:-1] = False
        pixels[binary_propagation(edge, mask=dark), 3] = 0
        image = Image.fromarray(pixels)
        image = ImageOps.pad(image.crop(image.getbbox()), size, Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, 'WEBP', quality=86, method=5)
    data = buffer.getvalue()
    decoded = Image.open(io.BytesIO(data))
    target = (row['分類'], row['種類'], row['対象'])
    assert decoded.getbbox() and target not in ledger, target
    if mode != 'scene':
        assert decoded.mode == 'RGBA' and decoded.getchannel('A').getextrema()[0] == 0, target
    ledger[target] = (file, key, *decoded.size, len(data))
    return dict(width=image.width, height=image.height,
                url='data:image/webp;base64,' + base64.b64encode(data).decode())

def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)

map_file = 'depth10MapArtData.ts'
layers = {}
for kind, key, limit in [('土台','base',768),('霧','fog',768),('未踏','unexplored',768),
                         ('出口','entrance',256),('道筋','route',384),
                         ('地域ピン','regionPin',128),('深度ボスピン','depthBossPin',128)]:
    layers[key] = bake(by_key[('深度10', kind, {'土台':'前哨砦と兵站路と術庫と封鎖線の土地','出口':'深度11への扉','道筋':'深度10の降下路','深度ボスピン':'魔将の印'}.get(kind, kind))],
                       map_file, key, (limit, limit), 'map')
outputs[map_file] = ("import type { Depth34MapArtSet } from './depth34MapArtData.js';\n\n"
                     "export const depth10MapArtData: Depth34MapArtSet = " + dump(layers) + ";\n")

depth = json.loads((engine / 'depths/depth-10/depth.json').read_text())
skill_ids = {
    '盾壁を割る楔':'NRA_SHIELD_WALL_WEDGE','前哨の号令':'NRA_OUTPOST_ORDER',
    '滑車を噛ませる楔':'NRA_PULLEY_WEDGE','連送の号令':'NRA_SUPPLY_ORDER',
    '結び目を留める楔':'NRA_BINDING_KNOT_WEDGE','術庫の号令':'NRA_VAULT_ORDER',
    '封鎖杭を断つ楔':'NRA_BLOCKADE_STAKE_WEDGE','封鎖を越える号令':'NRA_BLOCKADE_ORDER',
}
for slot in depth['map']['slots']:
    name = slot['regionId']
    folder = engine / 'regions' / name[3:].lower().replace('_', '-')
    region = json.loads((folder / 'region.json').read_text())
    label = region['label']
    file = f'registeredRegionArt/{name}.json'
    pin = slot['pin']
    entry = dict(pin=pin, skills={}, areas={})
    entry['territory'] = dict(**pin, width=.39, url=bake(
        by_key[('深度10','領地',label)], file, 'territory', (512,512), 'map')['url'])
    entry['pinIcons'] = {s+'Pin': layers['regionPin']['url'] for s in ('current','unlocked','locked','cleared')}
    entry['emblem'] = bake(by_key[(label,'紋章',label)], file, 'emblem', (512,512))['url']
    for row in rows:
        if row['分類'] == label and row['種類'] == 'スキルアイコン':
            key = skill_ids[row['対象']]
            entry['skills'][key] = bake(row, file, 'skills.'+key, (256,256))['url']
    assert len(entry['skills']) == 2, label
    for area in region['areas']:
        aid, title = area['areaId'], area['label']
        encounter = 'ENC_' + aid + '_BOSS'
        definition = json.loads((folder / 'areas' / ('%02d.json' % area['order'])).read_text())
        entry['areas'][aid] = dict(
            boss=dict(key=encounter, **bake(by_key[(label,'ボス',definition['boss']['name'])],
                                            file, encounter, (512,640))),
            background=dict(key=aid, **bake(by_key[(label,'戦闘背景',title)],
                                            file, aid+'.background', (432,768), 'scene')),
            scenery=bake(by_key[(label,'エリア小景',title)], file, aid+'.scenery', (512,512), 'scene')['url'])
    if name == 'NR_DOUBLE_BLOCKADE':
        gate = 'ENC_DB_DEPTH_10_BLOCKADE_WARDEN'
        entry['depthBoss'] = dict(
            boss=dict(key=gate, **bake(by_key[('深度10','ボス','魔将直属の封鎖守')], file, gate, (512,640))),
            background=dict(key=gate, **bake(by_key[('深度10','戦闘背景','魔将直属の封鎖陣')],
                                             file, gate+'.background', (432,768), 'scene')),
            fog=layers['fog']['url'])
    outputs[file] = dump(entry) + '\n'

file = 'depth10EquipmentIconData.ts'
equipment = {}
kinds = dict(zip('剣 杖 弓 斧 槍 短剣 頭 胴 腕 護符'.split(),
                 'sword staff bow axe spear dagger head body arm leg'.split(), strict=True))
grades = {'レア':'RARE','エピック':'EPIC','ユニーク':'FLOOR_UNIQUE'}
for row in rows:
    if row['分類'] in kinds and row['種類'] in grades:
        kind, rarity = kinds[row['分類']], grades[row['種類']]
        key = kind + ':' + rarity
        equipment[key] = dict(key=key, kind=kind, rarity=rarity, adoptedRetouch=False,
                              **bake(row, file, key, (128,128)))
assert len(equipment) == 30, len(equipment)
outputs[file] = ("import type { AdoptedEquipmentIconAsset, AdoptedEquipmentIconKey } from './adoptedEquipmentIconData.js';\n\n"
                 "export const depth10EquipmentIconData: Readonly<Partial<Record<AdoptedEquipmentIconKey, AdoptedEquipmentIconAsset>>> = "
                 + dump(equipment) + ";\n")

assert len(ledger) == 139, len(ledger)
for f, content in outputs.items():
    (art / f).write_text(content, encoding='utf-8')
with Path('scripts/depth10-art.csv').open('w', newline='', encoding='utf-8') as stream:
    writer = csv.writer(stream, lineterminator='\n')
    writer.writerow(['分類','対象','種類','採用案','art/以下のファイル','キー','幅','高さ','WebPバイト'])
    for row in rows:
        writer.writerow([row['分類'], row['対象'], row['種類'], 'A',
                         *ledger[(row['分類'], row['種類'], row['対象'])]])
print('depth10 art imported', len(ledger))
