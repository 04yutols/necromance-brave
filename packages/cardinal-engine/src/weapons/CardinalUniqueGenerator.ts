import { validateNarrative } from '../text/NarrativeGovernance.js';
import { tier1 } from '../data/masters.js';
import { CardinalFloorScaler } from "../scaling/CardinalFloorScaler.js";

export type WeaponCategory =
  | "SWORD_1H"
  | "RAPIER"
  | "AXE_2H"
  | "SCYTHE"
  | "KATANA"
  | "DAGGER"
  | "MACE_2H";

export interface WeaponTypeMeta {
  code: WeaponCategory;
  nameJp: string;
  physicalAttr: "SLASH" | "PIERCE" | "STRIKE";
  baseWT: number;
  typeAtkMod: number;
  passiveArchetype: "COUNTER_BREAKER" | "GALE_CHAIN" | "TECTONIC_CRUSH";
}

export const WEAPON_ROTATION_TABLE: readonly WeaponTypeMeta[] = [
  { code: "SWORD_1H", nameJp: "片手直剣", physicalAttr: "SLASH", baseWT: 3.0, typeAtkMod: 1.00, passiveArchetype: "COUNTER_BREAKER" },
  { code: "RAPIER", nameJp: "細剣", physicalAttr: "PIERCE", baseWT: 2.0, typeAtkMod: 0.92, passiveArchetype: "GALE_CHAIN" },
  { code: "AXE_2H", nameJp: "両手斧", physicalAttr: "STRIKE", baseWT: 5.5, typeAtkMod: 1.22, passiveArchetype: "TECTONIC_CRUSH" },
  { code: "SCYTHE", nameJp: "大鎌", physicalAttr: "SLASH", baseWT: 4.5, typeAtkMod: 1.12, passiveArchetype: "TECTONIC_CRUSH" },
  { code: "KATANA", nameJp: "刀", physicalAttr: "SLASH", baseWT: 3.5, typeAtkMod: 1.08, passiveArchetype: "COUNTER_BREAKER" },
  { code: "DAGGER", nameJp: "短剣", physicalAttr: "PIERCE", baseWT: 1.5, typeAtkMod: 0.85, passiveArchetype: "GALE_CHAIN" },
  { code: "MACE_2H", nameJp: "両手大槌", physicalAttr: "STRIKE", baseWT: 6.0, typeAtkMod: 1.25, passiveArchetype: "TECTONIC_CRUSH" }
];

export interface FloorUniqueWeaponManifest {
  uniqueItemId: string;
  floorNumber: number;
  displayName: string;
  weaponType: WeaponCategory;
  physicalAttribute: "SLASH" | "PIERCE" | "STRIKE";
  elementAttribute: "FIRE" | "ICE" | "BOLT" | "DARK";
  baseAtk: number;
  maxPlus10Atk: number;
  maxPlusLevel: 10;
  weightWT: number;
  socketCount: 3;
  passiveArchetype: "COUNTER_BREAKER" | "GALE_CHAIN" | "TECTONIC_CRUSH";
}

const TIER_ELEMENTS: readonly ("FIRE" | "ICE" | "BOLT" | "DARK")[] = [
  "DARK", "ICE", "DARK", "FIRE", "ICE", "BOLT", "DARK", "BOLT", "DARK", "FIRE"
];

const TIER_PREFIXES: readonly [string, string][] = [
  ["骨喰", "黒鉄"],
  ["蒼波", "深淵"],
  ["深緑", "腐蝕"],
  ["紅蓮", "熔獄"],
  ["凍氷", "白夜"],
  ["紫電", "鳴神"],
  ["冥府", "怨嗟"],
  ["稜鏡", "煌晶"],
  ["虚空", "星蝕"],
  ["終焉", "覇王"]
];

export class CardinalUniqueGenerator {
  public static getFloorUniqueManifest(floor: number, customNameOverride?: string): FloorUniqueWeaponManifest {
    CardinalFloorScaler.assertFloor(floor);
    if (customNameOverride !== undefined && (!customNameOverride.trim() || !validateNarrative(floor, customNameOverride).valid)) throw new Error("Invalid unique weapon name");
    const wIdx = (floor - 1) % 7;
    const tierIdx = Math.min(9, Math.max(0, Math.floor((floor - 1) / 10)));
    const wMeta = WEAPON_ROTATION_TABLE[wIdx];
    const baseAtk = CardinalFloorScaler.getWeaponItemBaseAtk(floor, 'FLOOR_UNIQUE', wMeta.typeAtkMod);
    const maxPlus10Atk = CardinalFloorScaler.upgradeWeaponAtk(baseAtk, 'FLOOR_UNIQUE', 10);
    const prefix = TIER_PREFIXES[tierIdx][(floor - 1) % 2];
    const fixed = tier1.floors.find(f => f.floor === floor)?.uniqueWeapon;
    const defaultName = fixed?.name ?? `《${prefix}の${wMeta.nameJp}・第${floor}層秘宝》`;

    return {
      uniqueItemId: `UNQ_F${String(floor).padStart(3, "0")}_${wMeta.code}`,
      floorNumber: floor,
      displayName: customNameOverride ?? defaultName,
      weaponType: wMeta.code,
      physicalAttribute: wMeta.physicalAttr,
      elementAttribute: (fixed?.elementAttr as FloorUniqueWeaponManifest["elementAttribute"] | undefined) ?? TIER_ELEMENTS[tierIdx],
      baseAtk,
      maxPlus10Atk,
      maxPlusLevel: 10,
      weightWT: wMeta.baseWT,
      socketCount: 3,
      passiveArchetype: wMeta.passiveArchetype
    };
  }
}
