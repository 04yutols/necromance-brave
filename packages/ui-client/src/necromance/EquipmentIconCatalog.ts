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
