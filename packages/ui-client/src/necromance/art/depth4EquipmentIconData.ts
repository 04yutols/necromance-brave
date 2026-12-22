// Depth 4 equipment icons (30 icons: rare/epic/floor-unique for 10 kinds).
// Placeholder catalog reusing existing Depth 3 / Depth 1 icon data until dots 164-target
// assets arrive (including dedicated talisman icons for ACCESSORY/leg across Depth 1-4).
import {
  adoptedEquipmentIconData,
  type AdoptedEquipmentIconAsset,
  type AdoptedEquipmentIconKey,
} from './adoptedEquipmentIconData.js';
import { depth3EquipmentIconData } from './depth3EquipmentIconData.js';

export type Depth4EquipmentIconKey = Extract<
  AdoptedEquipmentIconKey,
  `${string}:RARE` | `${string}:EPIC` | `${string}:FLOOR_UNIQUE`
>;

export interface Depth4EquipmentIconPlaceholderAsset extends AdoptedEquipmentIconAsset {
  readonly assetKey: string;
  readonly placeholder: boolean;
  readonly fallbackSource: 'depth3EquipmentIconData' | 'adoptedEquipmentIconData';
}

const DEPTH4_NAMED_KEYS: readonly Depth4EquipmentIconKey[] = [
  'sword:RARE', 'sword:EPIC', 'sword:FLOOR_UNIQUE',
  'staff:RARE', 'staff:EPIC', 'staff:FLOOR_UNIQUE',
  'bow:RARE', 'bow:EPIC', 'bow:FLOOR_UNIQUE',
  'axe:RARE', 'axe:EPIC', 'axe:FLOOR_UNIQUE',
  'spear:RARE', 'spear:EPIC', 'spear:FLOOR_UNIQUE',
  'dagger:RARE', 'dagger:EPIC', 'dagger:FLOOR_UNIQUE',
  'head:RARE', 'head:EPIC', 'head:FLOOR_UNIQUE',
  'body:RARE', 'body:EPIC', 'body:FLOOR_UNIQUE',
  'arm:RARE', 'arm:EPIC', 'arm:FLOOR_UNIQUE',
  'leg:RARE', 'leg:EPIC', 'leg:FLOOR_UNIQUE',
];

function makePlaceholder(key: Depth4EquipmentIconKey): Depth4EquipmentIconPlaceholderAsset {
  const fromDepth3 = depth3EquipmentIconData[key];
  const base = fromDepth3 ?? adoptedEquipmentIconData[key];
  const kindPrefix = key.startsWith('leg:') ? 'talisman' : key.split(':')[0];
  const rarity = key.split(':')[1];
  return {
    ...base,
    assetKey: `depth4:equip:${kindPrefix}:${rarity}`,
    placeholder: true,
    fallbackSource: fromDepth3 ? 'depth3EquipmentIconData' : 'adoptedEquipmentIconData',
  };
}

export const depth4EquipmentIconData: Readonly<
  Partial<Record<AdoptedEquipmentIconKey, Depth4EquipmentIconPlaceholderAsset>>
> = Object.freeze(
  Object.fromEntries(DEPTH4_NAMED_KEYS.map(key => [key, makePlaceholder(key)])),
);

/** Retroactive talisman icon swap keys for Depth 1-3 ACCESSORY (currently reusing leg icon assets). */
export const TALISMAN_RETROACTIVE_ICON_KEYS: readonly {
  readonly key: Extract<AdoptedEquipmentIconKey, `leg:${'RARE' | 'EPIC' | 'FLOOR_UNIQUE'}`>;
  readonly assetKey: string;
}[] = [
  { key: 'leg:RARE', assetKey: 'depth4:equip:talisman:RARE' },
  { key: 'leg:EPIC', assetKey: 'depth4:equip:talisman:EPIC' },
  { key: 'leg:FLOOR_UNIQUE', assetKey: 'depth4:equip:talisman:FLOOR_UNIQUE' },
];
