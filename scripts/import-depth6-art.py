"""Run from repo root with the adopted depth 6 manifest CSV (absolute PNG paths).
Requires Pillow (WebP), numpy and scipy. Also emits the adoption ledger.
Depth 6 has no demon-form VFX set; the depth boss background is dedicated art.
"""
import base64
import csv
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import binary_propagation

art = Path('packages/ui-client/src/necromance/art')
engine = Path('packages/cardinal-engine/src/execution')
manifest = Path(sys.argv[1])
with manifest.open(newline='', encoding='utf-8') as stream:
    rows = list(csv.DictReader(stream))
assert len(rows) == 139, len(rows)
by_key = {}
for row in rows:
    key = (row['便'], row['種類'], row['対象'])
    assert key not in by_key, key
    assert Path(row['ファイルパス']).is_file(), row['ファイルパス']
    by_key[key] = row
ledger = {}
outputs = {}


def bake(row, file, key, size, mode='sprite'):
    image = Image.open(row['ファイルパス']).convert('RGBA')
    if mode == 'scene':
        image = ImageOps.fit(image.convert('RGB'), size, Image.Resampling.LANCZOS)
    elif mode == 'map':
        image.thumbnail(size, Image.Resampling.LANCZOS)
    else:
        # Propagate only from the border, retaining enclosed dark details.
        pixels = np.array(image)
        dark = pixels[:, :, :3].max(axis=2) <= 15
        edge = dark.copy()
        edge[1:-1, 1:-1] = False
        pixels[binary_propagation(edge, mask=dark), 3] = 0
        image = Image.fromarray(pixels)
        image = ImageOps.pad(image.crop(image.getbbox()), size, Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, 'WEBP', quality=86, method=5)
    data = buffer.getvalue()
    decoded = Image.open(io.BytesIO(data))
    target = (row['便'], row['種類'], row['対象'])
    assert decoded.getbbox() and target not in ledger
    if mode != 'scene':
        assert decoded.mode == 'RGBA' and decoded.getchannel('A').getextrema()[0] == 0, target
    ledger[target] = (file, key, *decoded.size, len(data))
    return dict(width=image.width, height=image.height,
                url='data:image/webp;base64,' + base64.b64encode(data).decode())


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)


map_file = 'depth6MapArtData.ts'
layers = {}
for kind, key, limit in [
    ('地図（土台）', 'base', 768), ('地図（霧）', 'fog', 768), ('地図（未踏）', 'unexplored', 768),
    ('地図（出口）', 'entrance', 256), ('地図（道筋）', 'route', 384),
    ('地図（地域ピン）', 'regionPin', 128), ('地図（深度ボスピン）', 'depthBossPin', 128),
]:
    row, = [r for r in rows if r['種類'] == kind]
    layers[key] = bake(row, map_file, key, (limit, limit), 'map')
outputs[map_file] = ("import type { Depth34MapArtSet } from './depth34MapArtData.js';\n\n"
                     "export const depth6MapArtData: Depth34MapArtSet = " + dump(layers) + ";\n")

depth = json.loads((engine / 'depths/depth-6/depth.json').read_text())
skill_ids = {
    '検札を裂く楔': 'NRA_INSPECTION_WEDGE', '関門の号令': 'NRA_GATE_ORDER',
    '帳簿を断つ楔': 'NRA_LEDGER_WEDGE', '回廊の号令': 'NRA_CORRIDOR_ORDER',
    '配給を断つ楔': 'NRA_RATION_WEDGE', '貯蔵庫の号令': 'NRA_STOREHOUSE_ORDER',
    '名簿を刻む楔': 'NRA_ROSTER_WEDGE', '墓原の号令': 'NRA_GRAVEYARD_ORDER',
}
for batch, slot in enumerate(depth['map']['slots'], start=1):
    name = slot['regionId']
    folder = engine / 'regions' / name[3:].lower().replace('_', '-')
    region = json.loads((folder / 'region.json').read_text())
    label = region['label']
    file = f'registeredRegionArt/{name}.json'
    pin = slot['pin']
    entry = dict(pin=pin, skills={}, areas={})
    entry['territory'] = dict(**pin, width=.39, url=bake(
        by_key[('5', '地図（領地）', label)], file, 'territory', (512, 512), 'map')['url'])
    entry['pinIcons'] = {state + 'Pin': layers['regionPin']['url']
                         for state in ('current', 'unlocked', 'locked', 'cleared')}
    entry['emblem'] = bake(by_key[(str(batch), '紋章', label)], file, 'emblem', (512, 512))['url']
    for row in rows:
        if row['便'] == str(batch) and row['種類'] == 'スキルアイコン':
            key = skill_ids[row['対象']]
            entry['skills'][key] = bake(row, file, 'skills.' + key, (256, 256))['url']
    assert len(entry['skills']) == 2
    for area in region['areas']:
        aid = area['areaId']
        title = area['label']
        encounter = 'ENC_' + aid + '_BOSS'
        definition = json.loads((folder / 'areas' / ('%02d.json' % area['order'])).read_text())
        entry['areas'][aid] = dict(
            boss=dict(key=encounter, **bake(
                by_key[(str(batch), 'ボス', definition['boss']['name'])],
                file, encounter, (512, 640))),
            background=dict(key=aid, **bake(
                by_key[(str(batch), '戦闘背景', title)], file, aid + '.background', (432, 768), 'scene')),
            scenery=bake(by_key[(str(batch), 'エリア小景', title)],
                         file, aid + '.scenery', (512, 512), 'scene')['url'])
    if name == 'NR_ROSTER_GRAVEYARD':
        gate = 'ENC_RG_DEPTH_6_REGISTRAR'
        entry['depthBoss'] = dict(
            boss=dict(key=gate, **bake(
                by_key[('5', '深度ボス', '直轄深域の登録官')], file, gate, (512, 640))),
            background=dict(key=gate, **bake(
                by_key[('5', '戦闘背景（深度ボス専用）', '登録官の間')],
                file, gate + '.background', (432, 768), 'scene')),
            fog=layers['fog']['url'])
    outputs[file] = dump(entry) + '\n'

file = 'depth6EquipmentIconData.ts'
equipment = {}
kinds = dict(zip('剣 杖 弓 斧 槍 短剣 頭 胴 腕 護符'.split(),
                 'sword staff bow axe spear dagger head body arm leg'.split(), strict=True))
grades = {'レア': 'RARE', 'エピック': 'EPIC', 'ユニーク': 'FLOOR_UNIQUE'}
for row in rows:
    match = re.fullmatch(r'装備（(.+)・(.+)）', row['種類'])
    if not match:
        continue
    kind, rarity = kinds[match.group(1)], grades[match.group(2)]
    key = kind + ':' + rarity
    equipment[key] = dict(key=key, kind=kind, rarity=rarity, adoptedRetouch=False,
                          **bake(row, file, key, (128, 128)))
assert len(equipment) == 30
outputs[file] = ("import type { AdoptedEquipmentIconAsset, AdoptedEquipmentIconKey } from './adoptedEquipmentIconData.js';\n\n"
                 "export const depth6EquipmentIconData: Readonly<Partial<Record<AdoptedEquipmentIconKey, AdoptedEquipmentIconAsset>>> = "
                 + dump(equipment) + ";\n")

assert len(ledger) == 139
for file, content in outputs.items():
    (art / file).write_text(content, encoding='utf-8')
with Path('scripts/depth6-art.csv').open('w', newline='', encoding='utf-8') as stream:
    writer = csv.writer(stream, lineterminator='\n')
    writer.writerow(['便', '対象', '種類', '採用案', 'art/以下のファイル', 'キー', '幅', '高さ', 'WebPバイト'])
    for row in rows:
        writer.writerow([row['便'], row['対象'], row['種類'], row['採用案'],
                         *ledger[(row['便'], row['種類'], row['対象'])]])
print('depth6 art imported', len(ledger))
