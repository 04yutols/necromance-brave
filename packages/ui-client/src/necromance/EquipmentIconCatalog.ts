import type {
  NecromanceEquipmentArchetype,
  NecromanceEquipmentItem,
  NecromanceEquipmentSlot,
} from '@necromance/cardinal-engine';
import {
  adoptedEquipmentIconData,
  type AdoptedEquipmentIconAsset,
  type AdoptedEquipmentIconKey,
  type AdoptedEquipmentIconKind,
  type AdoptedEquipmentIconRarity,
} from './art/adoptedEquipmentIconData.js';

export type {
  AdoptedEquipmentIconAsset,
  AdoptedEquipmentIconKey,
  AdoptedEquipmentIconKind,
  AdoptedEquipmentIconRarity,
};

export const ADOPTED_RETOUCH_EQUIPMENT_ICON_KEYS: readonly AdoptedEquipmentIconKey[] = [
  'bow:FLOOR_UNIQUE',
  'spear:EPIC',
  'spear:FLOOR_UNIQUE',
  'axe:EPIC',
  'dagger:FLOOR_UNIQUE',
  'leg:FLOOR_UNIQUE',
  'leg:EPIC',
  'head:EPIC',
  'head:FLOOR_UNIQUE',
  'arm:RARE',
  'arm:MAGIC',
  'leg:MAGIC',
];

const WEAPON_KIND_BY_ARCHETYPE: Readonly<Record<NecromanceEquipmentArchetype, AdoptedEquipmentIconKind>> = {
  BASTION: 'sword',
  AEGIS: 'spear',
  WARDEN: 'staff',
  EXECUTIONER: 'axe',
  ASSASSIN: 'dagger',
  GALE: 'bow',
  HEXBINDER: 'staff',
};

type NamedRarity = 'RARE' | 'EPIC' | 'FLOOR_UNIQUE';

const EQUIPMENT_NAMES: Record<AdoptedEquipmentIconKind, Record<NamedRarity, string>> = {
  sword: { RARE: '番所の剣', EPIC: '鎖縛の剣', FLOOR_UNIQUE: '深淵を裂く墓守剣' },
  staff: { RARE: '鐘鳴りの杖', EPIC: '魂結びの杖', FLOOR_UNIQUE: '死者の灯を喰らう墓灯杖' },
  bow: { RARE: '水門の弓', EPIC: '亡霊狩りの弓', FLOOR_UNIQUE: '敗軍の凱旋を射る弓' },
  axe: { RARE: '納骨路の斧', EPIC: '軍旗斬り', FLOOR_UNIQUE: '重殻を砕き魂を割る斧' },
  spear: { RARE: '番所の槍', EPIC: '凱旋路の槍', FLOOR_UNIQUE: '深淵の底を突く槍' },
  dagger: { RARE: '墓荒らしの短剣', EPIC: '鍵開けの短剣', FLOOR_UNIQUE: '影を縫い命を断つ短剣' },
  head: { RARE: '番所の兜', EPIC: '鐘鳴りの兜', FLOOR_UNIQUE: '深淵を覗く墓守兜' },
  body: { RARE: '兵舎の鎧', EPIC: '鎖縛の鎧', FLOOR_UNIQUE: '死者の魂を纏う墓守鎧' },
  arm: { RARE: '水門の籠手', EPIC: '魂結びの籠手', FLOOR_UNIQUE: '影を掴む墓守籠手' },
  leg: { RARE: '凱旋路の脛当て', EPIC: '亡霊狩りの脛当て', FLOOR_UNIQUE: '深淵を踏む墓守脛当て' },
};

export function equipmentDisplayName(
  item: Pick<NecromanceEquipmentItem, 'slot' | 'archetype' | 'rarity' | 'name'>,
): string {
  const { rarity } = item;
  if (rarity !== 'RARE' && rarity !== 'EPIC' && rarity !== 'FLOOR_UNIQUE') return item.name;
  return EQUIPMENT_NAMES[equipmentIconKindFor(item.slot, item.archetype)][rarity];
}

const WEAPON_KIND_LABEL_JA: Readonly<Record<AdoptedEquipmentIconKind, string>> = {
  sword: '剣',
  staff: '杖',
  bow: '弓',
  axe: '斧',
  spear: '槍',
  dagger: '短剣',
  head: '頭',
  body: '胴',
  arm: '腕',
  leg: '装飾品',
};

export function equipmentIconKindFor(
  slot: NecromanceEquipmentSlot,
  archetype?: NecromanceEquipmentArchetype,
): AdoptedEquipmentIconKind {
  if (slot === 'WEAPON') {
    return archetype ? WEAPON_KIND_BY_ARCHETYPE[archetype] : 'sword';
  }
  if (slot === 'HEAD') return 'head';
  if (slot === 'BODY') return 'body';
  if (slot === 'ARM') return 'arm';
  return 'leg';
}

export function equipmentSubTypeLabel(
  slot: NecromanceEquipmentSlot,
  archetype?: NecromanceEquipmentArchetype,
): string {
  return WEAPON_KIND_LABEL_JA[equipmentIconKindFor(slot, archetype)];
}

export function resolveAdoptedEquipmentIconByKey(key: AdoptedEquipmentIconKey): AdoptedEquipmentIconAsset {
  return adoptedEquipmentIconData[key];
}

export function resolveAdoptedEquipmentIcon(
  item: Pick<NecromanceEquipmentItem, 'slot' | 'archetype' | 'rarity'>,
): AdoptedEquipmentIconAsset {
  const kind = equipmentIconKindFor(item.slot, item.archetype);
  const rarity: AdoptedEquipmentIconRarity =
    item.rarity === 'MAGIC' || item.rarity === 'RARE' || item.rarity === 'EPIC' || item.rarity === 'FLOOR_UNIQUE'
      ? item.rarity
      : 'COMMON';
  return adoptedEquipmentIconData[`${kind}:${rarity}`];
}

export function equipmentIconImg(
  item: Pick<NecromanceEquipmentItem, 'slot' | 'archetype' | 'rarity'>,
  cls = 'nc-s3-equip-icon',
): string {
  const asset = resolveAdoptedEquipmentIcon(item);
  return `<img class="${cls}" data-equipment-icon="${asset.key}" data-rarity="${asset.rarity}" src="${asset.url}" alt="" width="48" height="48" decoding="async">`;
}
