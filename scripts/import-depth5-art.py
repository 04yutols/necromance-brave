"""Run from repo root with recommendation Markdown and extracted PNG directory.
Requires Pillow (WebP), numpy and scipy. Also emits the adoption ledger.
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
report, source = map(Path, sys.argv[1:])
rows = re.findall(r'^- (.+?): \*\*([ABCDE])\*\*', report.read_text().split('## 推薦一覧')[1], re.M)
choices = dict(rows)
assert len(rows) == len(choices) == 141
ledger = {}
outputs = {}


def bake(target, file, key, size, mode='sprite'):
    image = Image.open(source / f'{target}_{choices[target]}.png').convert('RGBA')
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
    assert decoded.getbbox() and target not in ledger
    if mode != 'scene':
        assert decoded.mode == 'RGBA' and decoded.getchannel('A').getextrema()[0] == 0, target
    ledger[target] = (file, key, *decoded.size, len(data))
    return dict(width=image.width, height=image.height,
                url='data:image/webp;base64,' + base64.b64encode(data).decode())


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2)


map_file = 'depth5MapArtData.ts'
layers = {}
for label, key, limit in [
    ('土台', 'base', 768), ('霧', 'fog', 768), ('未踏', 'unexplored', 768),
    ('出口', 'entrance', 256), ('道筋', 'route', 384),
    ('地域ピン', 'regionPin', 128), ('深度ボスピン', 'depthBossPin', 128),
]:
    target, = [t for t in choices if t.startswith(f'深度5_{label}_')]
    layers[key] = bake(target, map_file, key, (limit, limit), 'map')
outputs[map_file] = ("import type { Depth34MapArtSet } from './depth34MapArtData.js';\n\n"
                     "export const depth5MapArtData: Depth34MapArtSet = " + dump(layers) + ";\n")

depth = json.loads((engine / 'depths/depth-5/depth.json').read_text())
skills = [('SILENCE', 'CITY'), ('ROT', 'FOREST'), ('OBLIVION', 'RIDGE'), ('WAILING', 'BASIN')]
for slot, (wedge, order) in zip(depth['map']['slots'], skills, strict=True):
    name = slot['regionId']
    folder = engine / 'regions' / name[3:].lower().replace('_', '-')
    region = json.loads((folder / 'region.json').read_text())
    label = region['label']
    file = f'registeredRegionArt/{name}.json'
    pin = slot['pin']
    entry = dict(pin=pin, skills={}, areas={})
    entry['territory'] = dict(**pin, width=.39, url=bake(
        '深度5_領地_' + label, file, 'territory', (512, 512), 'map')['url'])
    entry['pinIcons'] = {state + 'Pin': layers['regionPin']['url']
                         for state in ('current', 'unlocked', 'locked', 'cleared')}
    entry['emblem'] = bake(f'{label}_紋章_{label}', file, 'emblem', (512, 512))['url']
    for target in choices:
        if target.startswith(label + '_スキルアイコン_'):
            key = f'NRA_{order}_ORDER' if target.endswith('号令') else f'NRA_{wedge}_WEDGE'
            entry['skills'][key] = bake(target, file, 'skills.' + key, (256, 256))['url']
    for area in region['areas']:
        aid = area['areaId']
        title = area['label']
        encounter = 'ENC_' + aid + '_BOSS'
        definition = (folder / 'areas' / ('%02d.json' % area['order'])).read_text()
        boss = label + "_ボス_" + json.loads(definition)["boss"]["name"]
        entry['areas'][aid] = dict(
            boss=dict(key=encounter, **bake(boss, file, encounter, (512, 640))),
            background=dict(key=aid, **bake(f'{label}_戦闘背景_{title}', file, aid + '.background', (432, 768), 'scene')),
            scenery=bake(f'{label}_エリア小景_{title}', file, aid + '.scenery', (512, 512), 'scene')['url'])
    if name == 'NR_WAILING_BASIN':
        gate = 'ENC_WB_DEPTH_5_GATEKEEPER'
        entry['depthBoss'] = dict(
            boss=dict(key=gate, **bake(label + '_深度ボス_直轄深域の関門守', file, gate, (512, 640))),
            background={**entry['areas'][region['clearAreaId']]['background'], 'key': gate},
            fog=layers['fog']['url'])
    outputs[file] = dump(entry) + '\n'

file = 'depth5EquipmentIconData.ts'
equipment = {}
for jp, kind in zip('剣 杖 弓 斧 槍 短剣 頭 胴 腕 護符'.split(),
                    'sword staff bow axe spear dagger head body arm leg'.split(), strict=True):
    for grade, rarity in [('レア', 'RARE'), ('エピック', 'EPIC'), ('ユニーク', 'FLOOR_UNIQUE')]:
        target, = [t for t in choices if t.startswith(f'{jp}_{grade}_')]
        key = kind + ':' + rarity
        equipment[key] = dict(key=key, kind=kind, rarity=rarity, adoptedRetouch=False,
                              **bake(target, file, key, (128, 128)))
outputs[file] = ("import type { AdoptedEquipmentIconAsset, AdoptedEquipmentIconKey } from './adoptedEquipmentIconData.js';\n\n"
                 "export const depth5EquipmentIconData: Readonly<Partial<Record<AdoptedEquipmentIconKey, AdoptedEquipmentIconAsset>>> = "
                 + dump(equipment) + ";\n")

file = 'depth5DemonFormVfxData.ts'
effects = {}
for title, key, size in [
    ('魔神化カットイン遷移の閃光', 'cutinBg', (768, 432)),
    ('火の粉の粒子', 'emberFlame', (512, 512)),
    ('灰の羽根の散らし', 'ashFeathers', (512, 342)),
]:
    effects[key] = bake('魔神化_演出_' + title, file, key, size)
outputs[file] = 'export const depth5DemonFormVfxData = ' + dump(effects) + ' as const;\n'

assert ledger.keys() == choices.keys()
for file, content in outputs.items():
    (art / file).write_text(content, encoding='utf-8')
with Path('scripts/depth5-art.csv').open('w', newline='') as stream:
    writer = csv.writer(stream, lineterminator='\n')
    writer.writerow(['対象', '採用案', 'art/以下のファイル', 'キー', '幅', '高さ', 'WebPバイト'])
    for target, choice in rows:
        writer.writerow([target, choice, *ledger[target]])
