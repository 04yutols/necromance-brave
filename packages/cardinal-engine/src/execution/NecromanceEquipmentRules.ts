import { depthGrowthForVersion, getRegisteredRegionArea } from './regions/index.js';
import { hasNecromanceEquipmentInventory500 } from './regions/editions.js';
import { openingBalanceDefinition, openingBalanceEquipmentStage1Definition, openingBalanceEquipmentStage2Definition } from './NecromanceOpeningGrowthRules.js';
import { openingGrowthIncrement, openingGrowthAttackLink, type OpeningGrowthComparison } from './NecromanceOpeningGrowthRules.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { NecromanceRules as Foundation, necromanceFail, necromanceInteger } from '../necromance/NecromanceRules.js';
import type { NecromanceGrowth } from '../necromance/NecromanceTypes.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { CardinalFloorScaler as Scaler, type WeaponRarity } from '../scaling/CardinalFloorScaler.js';
import { NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION } from '../story/NecromanceCampaignPackage.js';
import { hasNecromanceBattleRedesignStage2, hasNecromanceBossBreak, hasNecromanceEquipmentStage1, hasNecromanceEquipmentStage2 } from '../world/NecromanceWorldRules.js';
import { necromanceBossBreakRules } from './NecromanceCombatRules.js';

export const NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION = 'NB-EQUIPMENT-RULES-2.0.0';
export const NECROMANCE_EQUIPMENT_RULES_STAGE2_VERSION = 'NB-EQUIPMENT-RULES-2.1.0';
export const NECROMANCE_EQUIPMENT_GROWTH_TYPES = ['EARLY', 'BALANCED', 'LATE'] as const;
export type NecromanceEquipmentGrowthType = typeof NECROMANCE_EQUIPMENT_GROWTH_TYPES[number];

export const NECROMANCE_EQUIPMENT_SLOTS = ['WEAPON', 'HEAD', 'BODY', 'ARM', 'ACCESSORY'] as const;
export type NecromanceEquipmentSlot = typeof NECROMANCE_EQUIPMENT_SLOTS[number];

export const NECROMANCE_EQUIPMENT_ARCHETYPES = [
  'BASTION',
  'AEGIS',
  'WARDEN',
  'EXECUTIONER',
  'ASSASSIN',
  'GALE',
  'HEXBINDER',
] as const;
export type NecromanceEquipmentArchetype = typeof NECROMANCE_EQUIPMENT_ARCHETYPES[number];

export const NECROMANCE_STAT_KEYS_18 = [
  'maxHp', 'maxSp', 'spRegen',
  'patk', 'matk', 'critRateBps', 'critMultBps',
  'pdef', 'mdef', 'guardBps',
  'agi', 'dex', 'poise',
  'ailmentResBps', 'heavyResBps',
  'linkHpBps', 'linkAtkBps', 'linkDefBps',
] as const;
export type NecromanceStatKey18 = typeof NECROMANCE_STAT_KEYS_18[number];
export type NecromanceStats18 = Record<NecromanceStatKey18, number>;

export interface NecromanceLinkAllocation {
  hpPoints: number;
  atkPoints: number;
  defPoints: number;
}

export interface NecromanceEquipmentItem {
  id: string;
  slot: NecromanceEquipmentSlot;
  archetype: NecromanceEquipmentArchetype;
  rarity: WeaponRarity;
  depth: number;
  plusLevel: number;
  name: string;
  signaturePassive: 'COUNTER_BREAKER' | 'GALE_CHAIN' | 'TECTONIC_CRUSH' | 'SOUL_AEGIS' | 'ABYSS_WARD' | null;
  stats: NecromanceStats18;
  equipmentClass?: 'WORN' | 'SHOP';
}

export type NecromanceEquippedLoadout = Record<NecromanceEquipmentSlot, string>;

export interface NecromanceUniqueLotteryState {
  unlockedDepth: number;
  cachedBaseUniqueRate: number;
  uniquePityPoints: number;
}

const RARITY_RULES: Record<WeaponRarity, { multBps: number; stepBps: number; maxPlus: number; dismantleColMult: number; dismantleRemnants: number }> = {
  COMMON: { multBps: 10000, stepBps: 600, maxPlus: 5, dismantleColMult: 1, dismantleRemnants: 1 },
  MAGIC: { multBps: 10000, stepBps: 600, maxPlus: 5, dismantleColMult: 2, dismantleRemnants: 1 },
  RARE: { multBps: 11500, stepBps: 500, maxPlus: 15, dismantleColMult: 4, dismantleRemnants: 2 },
  EPIC: { multBps: 11500, stepBps: 500, maxPlus: 15, dismantleColMult: 6, dismantleRemnants: 3 },
  FLOOR_UNIQUE: { multBps: 14500, stepBps: 600, maxPlus: 10, dismantleColMult: 12, dismantleRemnants: 5 },
};

const SLOT_LABELS: Record<NecromanceEquipmentSlot, string> = {
  WEAPON: '剣',
  HEAD: '兜',
  BODY: '鎧',
  ARM: '籠手盾',
  ACCESSORY: '護符',
};

const ARCHETYPE_META: Record<NecromanceEquipmentArchetype, {
  label: string;
  signature: NonNullable<NecromanceEquipmentItem['signaturePassive']>;
  weights: Partial<Record<NecromanceStatKey18, number>>;
}> = {
  BASTION: {
    label: '重装',
    signature: 'TECTONIC_CRUSH',
    weights: { maxHp: 13000, pdef: 13500, mdef: 9500, poise: 15000, heavyResBps: 13000, guardBps: 11000, agi: 9000 },
  },
  AEGIS: {
    label: '守護',
    signature: 'SOUL_AEGIS',
    weights: { maxHp: 11000, pdef: 11500, mdef: 11500, guardBps: 15000, heavyResBps: 14000, poise: 12000 },
  },
  WARDEN: {
    label: '破呪',
    signature: 'ABYSS_WARD',
    weights: { maxHp: 10500, mdef: 14000, pdef: 9500, ailmentResBps: 15000, maxSp: 13000, spRegen: 12000 },
  },
  EXECUTIONER: {
    label: '剛撃',
    signature: 'TECTONIC_CRUSH',
    weights: { patk: 13000, critMultBps: 14000, maxHp: 10500, pdef: 10500, heavyResBps: 11000 },
  },
  ASSASSIN: {
    label: '会心',
    signature: 'COUNTER_BREAKER',
    weights: { patk: 11500, critRateBps: 15000, critMultBps: 13500, agi: 11500, dex: 11500 },
  },
  GALE: {
    label: '迅雷',
    signature: 'GALE_CHAIN',
    weights: { agi: 14000, spRegen: 14000, patk: 11000, dex: 12000, critRateBps: 11500 },
  },
  HEXBINDER: {
    label: '冥術',
    signature: 'ABYSS_WARD',
    weights: { matk: 13500, dex: 13500, maxSp: 14000, spRegen: 12500, mdef: 11500, linkAtkBps: 12000, linkHpBps: 11500, linkDefBps: 11500 },
  },
};

export const necromanceEquipmentTuning = {
  maxInventoryItems: 25,
  pointsPerNecromancyLevel: 3,
  linkPointBps: { hp: 350, atk: 250, def: 350 },
  baseCritRateBps: 500,
  baseCritMultBps: 15000,
  baseGuardBps: 10000,
  maxCritRateBps: 10000,
  maxAilmentResBps: 8000,
  maxHeavyResBps: 6000,
  pityCap: 20000,
  baseUniqueRatePerMilestone: 1000,
  maxBaseUniqueRate: 10000,
} as const;

/** Equipment inventory expansion (supply 1.55.0+): cap 500, auto-dismantle COMMON only. */
export const necromanceEquipmentInventoryRules = {
  expandedMaxInventoryItems: 500,
  autoDismantleRarities: ['COMMON'],
  protectedRarities: ['MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE'],
} as const;

export function necromanceEquipmentInventoryLimit(rulesetVersion?: string): number {
  return rulesetVersion && hasNecromanceEquipmentInventory500(rulesetVersion)
    ? necromanceEquipmentInventoryRules.expandedMaxInventoryItems
    : necromanceEquipmentTuning.maxInventoryItems;
}

export function isNecromanceEquipmentAutoDismantleProtected(rulesetVersion: string, rarity: WeaponRarity): boolean {
  return hasNecromanceEquipmentInventory500(rulesetVersion) && rarity !== 'COMMON';
}

/** Battle Redesign Stage 2 Part 2: guard membrane refresh and ARM guardBps-to-defense conversion rules. */
export const necromanceGuardMembraneRefreshRules = {
  armGuardToPdefDivisor: 200,
  armGuardToMdefDivisor: 400,
  soulAegisMembraneBonusBps: openingBalanceEquipmentStage1Definition.equipment.stage1.passiveEffects.SOUL_AEGIS.guardBpsBonus,
  referenceStatMode: 'DEFENSE_ONLY',
} as const;

export function emptyStats18(): NecromanceStats18 {
  return {
    maxHp: 0, maxSp: 0, spRegen: 0,
    patk: 0, matk: 0, critRateBps: 0, critMultBps: 0,
    pdef: 0, mdef: 0, guardBps: 0,
    agi: 0, dex: 0, poise: 0,
    ailmentResBps: 0, heavyResBps: 0,
    linkHpBps: 0, linkAtkBps: 0, linkDefBps: 0,
  };
}

const scaleBps = (value: number, bps: number) => Math.floor(value * bps / 10000);

export class NecromanceEquipmentRules {
  static readonly version = NECROMANCE_EQUIPMENT_VERSION;
  static readonly stage1Version = NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION;
  static readonly stage2Version = NECROMANCE_EQUIPMENT_RULES_STAGE2_VERSION;

  static snapshot() {
    return structuredClone({
      version: this.version,
      slots: NECROMANCE_EQUIPMENT_SLOTS,
      archetypes: NECROMANCE_EQUIPMENT_ARCHETYPES,
      statKeys: NECROMANCE_STAT_KEYS_18,
      tuning: necromanceEquipmentTuning,
      rarityRules: RARITY_RULES,
    });
  }

  static stage1Snapshot() {
    return structuredClone({
      version: this.stage1Version,
      slots: NECROMANCE_EQUIPMENT_SLOTS,
      archetypes: NECROMANCE_EQUIPMENT_ARCHETYPES,
      growthTypes: NECROMANCE_EQUIPMENT_GROWTH_TYPES,
      statKeys: NECROMANCE_STAT_KEYS_18,
      tuning: necromanceEquipmentTuning,
      stage1: openingBalanceEquipmentStage1Definition.equipment.stage1,
      dismantleRules: Object.fromEntries(
        Object.entries(RARITY_RULES).map(([rarity, rule]) => [
          rarity,
          { dismantleColMult: rule.dismantleColMult, dismantleRemnants: rule.dismantleRemnants },
        ]),
      ),
    });
  }

  static stage2Snapshot() {
    return structuredClone({
      ...this.stage1Snapshot(),
      version: this.stage2Version,
      shop: {
        priceMultBps: openingBalanceEquipmentStage2Definition.equipment.shopPriceMultBps,
        unlockAfter: openingBalanceEquipmentStage2Definition.equipment.unlockAfter,
        wornRebuildEnabled: false,
        requiresBase: true,
      },
    });
  }

  static snapshotForVersion(rulesetVersion?: string) {
    const base = rulesetVersion && hasNecromanceEquipmentStage2(rulesetVersion)
      ? NecromanceEquipmentRules.stage2Snapshot()
      : rulesetVersion && hasNecromanceEquipmentStage1(rulesetVersion)
        ? NecromanceEquipmentRules.stage1Snapshot()
        : NecromanceEquipmentRules.snapshot();
    if (!rulesetVersion || !hasNecromanceEquipmentInventory500(rulesetVersion)) return base;
    return {
      ...base,
      tuning: { ...base.tuning, maxInventoryItems: necromanceEquipmentInventoryRules.expandedMaxInventoryItems },
      inventory: structuredClone(necromanceEquipmentInventoryRules),
    };
  }

  static shopPrice(depth: number): number {
    Scaler.assertFloor(depth);
    const multBps = openingBalanceEquipmentStage2Definition.equipment.shopPriceMultBps;
    return Math.floor(Scaler.getBaseCol(depth) * multBps / 10000);
  }

  static archetypeLabel(archetype: NecromanceEquipmentArchetype): string {
    return ARCHETYPE_META[archetype].label;
  }

  static growthTypeFor(archetype: NecromanceEquipmentArchetype, rarity: WeaponRarity): NecromanceEquipmentGrowthType {
    const stage1 = openingBalanceEquipmentStage1Definition.equipment.stage1;
    if (rarity === 'FLOOR_UNIQUE') return stage1.unique.growthType;
    return stage1.archetypeGrowthType[archetype];
  }

  static areaMaxPlusBonus(areaId?: string): number {
    if (!areaId) return 0;
    return openingBalanceEquipmentStage1Definition.equipment.stage1.areaMaxPlusBonus[areaId]
      ?? getRegisteredRegionArea(areaId)?.skeleton.equipmentMaxPlusBonus
      ?? 0;
  }

  static maxPlusFor(
    spec: { archetype: NecromanceEquipmentArchetype; rarity: WeaponRarity },
    rulesetVersion?: string,
    areaId?: string,
  ): number {
    if (!rulesetVersion || !hasNecromanceEquipmentStage1(rulesetVersion)) {
      const rule = RARITY_RULES[spec.rarity];
      if (!rule) necromanceFail('INVALID_EQUIPMENT_UPGRADE', 'rarity', 'EQUIP-01', 'Invalid rarity');
      return rule.maxPlus;
    }
    const stage1 = openingBalanceEquipmentStage1Definition.equipment.stage1;
    const growthType = NecromanceEquipmentRules.growthTypeFor(spec.archetype, spec.rarity);
    const rarityBonus = stage1.rarityMaxPlusBonus[spec.rarity];
    if (rarityBonus === undefined) necromanceFail('INVALID_EQUIPMENT_UPGRADE', 'rarity', 'EQUIP-01', 'Invalid rarity');
    return stage1.growthTypes[growthType].maxPlus + rarityBonus + NecromanceEquipmentRules.areaMaxPlusBonus(areaId);
  }

  static scaleStage1(
    base: number,
    archetype: NecromanceEquipmentArchetype,
    rarity: WeaponRarity,
    plusLevel: number,
    areaId?: string,
  ): number {
    const stage1 = openingBalanceEquipmentStage1Definition.equipment.stage1;
    const maxPlus = NecromanceEquipmentRules.maxPlusFor({ archetype, rarity }, NECROMANCE_EQUIPMENT_STAGE1_VERSION, areaId);
    if (!Number.isInteger(plusLevel) || plusLevel < 0 || plusLevel > maxPlus) {
      necromanceFail('INVALID_EQUIPMENT_UPGRADE', 'plusLevel', 'EQUIP-01', 'Invalid rarity or plus level');
    }
    const growth = stage1.growthTypes[NecromanceEquipmentRules.growthTypeFor(archetype, rarity)];
    if (rarity === 'FLOOR_UNIQUE') {
      const itemBase = Math.floor(base * stage1.unique.baseMultBps / 10000);
      return Math.floor(itemBase * (10000 + plusLevel * growth.stepBps) / 10000);
    }
    const rarityMultBps = stage1.rarityBaseMultBps[rarity];
    const itemBase = Number((BigInt(base) * BigInt(rarityMultBps) * BigInt(growth.baseMultBps)) / 100000000n);
    return Math.floor(itemBase * (10000 + plusLevel * growth.stepBps) / 10000);
  }

  static armorTotalBaseHp(depth: number): number {
    Scaler.assertFloor(depth);
    return Math.floor(380 * Math.pow(1.075, depth - 1) + 50 * depth);
  }

  static armorTotalBaseDef(depth: number): number {
    Scaler.assertFloor(depth);
    return Math.floor(70 * Math.pow(1.075, depth - 1) + 10 * depth);
  }

  static scaleWithRarityAndPlus(base: number, rarity: WeaponRarity, plusLevel: number, commonStepBps?: number, shopComparison = false, equipmentClass?: NecromanceEquipmentItem['equipmentClass']): number {
    const rule = RARITY_RULES[rarity];
    if (!rule || !Number.isInteger(plusLevel) || plusLevel < 0 || plusLevel > rule.maxPlus) {
      necromanceFail('INVALID_EQUIPMENT_UPGRADE', 'plusLevel', 'EQUIP-01', 'Invalid rarity or plus level');
    }
    const { rareEpicBps, plusStepBps } = openingBalanceDefinition.equipment;
    const multBps = (equipmentClass || shopComparison) && (rarity === 'RARE' || rarity === 'EPIC') ? rareEpicBps : rule.multBps;
    const stepBps = equipmentClass || shopComparison && (rarity === 'COMMON' || rarity === 'MAGIC') ? plusStepBps :
      rarity === 'COMMON' ? commonStepBps ?? rule.stepBps : rule.stepBps;
    const itemBase = Math.floor(base * multBps / 10000);
    return Math.floor(itemBase * (10000 + plusLevel * stepBps) / 10000);
  }

  static buildItem(params: {
    id: string;
    slot: NecromanceEquipmentSlot;
    archetype: NecromanceEquipmentArchetype;
    rarity: WeaponRarity;
    depth: number;
    plusLevel?: number;
    baseScaleBps?: number;
    worn?: boolean;
    equipmentClass?: NecromanceEquipmentItem['equipmentClass'];
    rulesetVersion?: string;
    areaId?: string;
  }, commonStepBps?: number, shopComparison = false): NecromanceEquipmentItem {
    const { id, slot, archetype, rarity, depth, plusLevel = 0, equipmentClass, rulesetVersion, areaId } = params;
    const isStage1 = Boolean(rulesetVersion && hasNecromanceEquipmentStage1(rulesetVersion));
    const equipDef = isStage1 ? openingBalanceEquipmentStage1Definition.equipment : openingBalanceDefinition.equipment;
    const { wornBaseBps, shopBaseBps } = equipDef;
    const classScale = equipmentClass === 'WORN' ? wornBaseBps : equipmentClass === 'SHOP' ? shopBaseBps : params.baseScaleBps ?? 10000;
    const baseScaleBps = depth === 10 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_10'
      ? scaleBps(classScale, Foundation.depthTen().equipmentBaseBps)
      : depth === 9 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_9'
      ? scaleBps(classScale, Foundation.depthNine().equipmentBaseBps)
      : depth === 8 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_8'
      ? scaleBps(classScale, Foundation.depthEight().equipmentBaseBps)
      : depth === 7 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_7'
      ? scaleBps(classScale, Foundation.depthSeven().equipmentBaseBps)
      : depth === 6 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_6'
      ? scaleBps(classScale, Foundation.depthSix().equipmentBaseBps)
      : depth === 5 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_5'
      ? scaleBps(classScale, Foundation.depthFive().equipmentBaseBps)
      : depth === 4 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_4'
      ? scaleBps(classScale, Foundation.depthFour().equipmentBaseBps)
      : depth === 3 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_3'
      ? scaleBps(classScale, Foundation.depthThree().equipmentBaseBps)
      : depth === 2 && rulesetVersion && equipmentSetForDepth(rulesetVersion, depth) === 'NRE_DEPTH_2'
      ? scaleBps(classScale, Foundation.depthTwo().equipmentBaseBps) : classScale;
    const worn = equipmentClass === 'WORN' || params.worn;
    if (!NECROMANCE_EQUIPMENT_SLOTS.includes(slot)) necromanceFail('INVALID_EQUIPMENT_SLOT', 'slot', 'EQUIP-01', 'Unknown equipment slot');
    if (!NECROMANCE_EQUIPMENT_ARCHETYPES.includes(archetype)) necromanceFail('INVALID_EQUIPMENT_ARCHETYPE', 'archetype', 'EQUIP-01', 'Unknown equipment archetype');
    Scaler.assertFloor(depth);
    const meta = ARCHETYPE_META[archetype];
    const w = (key: NecromanceStatKey18) => meta.weights[key] ?? 10000;
    const scale = (base: number, key: NecromanceStatKey18) => {
      const afterClass = scaleBps(scaleBps(base, w(key)), baseScaleBps);
      return isStage1
        ? this.scaleStage1(afterClass, archetype, rarity, plusLevel, areaId)
        : this.scaleWithRarityAndPlus(afterClass, rarity, plusLevel, commonStepBps, shopComparison, equipmentClass);
    };

    const wAtk = Scaler.getWeaponBaseAtk(depth);
    const aHp = this.armorTotalBaseHp(depth);
    const aDef = this.armorTotalBaseDef(depth);
    const eStat = Scaler.getEnemyBaseStat(depth);
    const tier = Scaler.getTier(depth);

    const stats = emptyStats18();
    if (slot === 'WEAPON') {
      stats.patk = scale(wAtk, 'patk');
      stats.matk = scale(Math.floor(wAtk * 0.9), 'matk');
      stats.critRateBps = Math.min(4500, scale(300 + tier * 80, 'critRateBps'));
      stats.critMultBps = scale(1200 + tier * 250, 'critMultBps');
      stats.agi = scale(Math.max(2, Math.floor(eStat * 0.18)), 'agi');
      stats.dex = scale(Math.max(2, Math.floor(eStat * 0.25)), 'dex');
      stats.spRegen = Math.max(0, Math.floor(scale(1 + Math.floor(tier / 3), 'spRegen')));
    } else if (slot === 'HEAD') {
      stats.maxHp = scale(Math.floor(aHp * 0.20), 'maxHp');
      stats.pdef = scale(Math.floor(aDef * 0.25), 'pdef');
      stats.mdef = scale(Math.floor(aDef * 0.35), 'mdef');
      stats.dex = scale(Math.max(3, Math.floor(eStat * 0.35)), 'dex');
      stats.ailmentResBps = Math.min(4000, scale(800 + tier * 180, 'ailmentResBps'));
      stats.maxSp = scale(5 + tier * 2, 'maxSp');
    } else if (slot === 'BODY') {
      stats.maxHp = scale(Math.floor(aHp * 0.55), 'maxHp');
      stats.pdef = scale(Math.floor(aDef * 0.40), 'pdef');
      stats.mdef = scale(Math.floor(aDef * 0.35), 'mdef');
      stats.poise = scale(15 + depth * 2, 'poise');
      stats.heavyResBps = Math.min(2500, scale(500 + tier * 100, 'heavyResBps'));
    } else if (slot === 'ARM') {
      stats.maxHp = scale(Math.floor(aHp * 0.25), 'maxHp');
      stats.pdef = scale(Math.floor(aDef * 0.35), 'pdef');
      stats.mdef = scale(Math.floor(aDef * 0.15), 'mdef');
      stats.patk = scale(Math.floor(wAtk * 0.12), 'patk');
      stats.guardBps = scale(2500 + tier * 350, 'guardBps');
      stats.poise = scale(20 + depth * 3, 'poise');
      stats.heavyResBps = Math.min(3000, scale(700 + tier * 120, 'heavyResBps'));
    } else if (slot === 'ACCESSORY') {
      stats.mdef = scale(Math.floor(aDef * 0.15), 'mdef');
      stats.maxSp = scale(10 + tier * 4, 'maxSp');
      stats.spRegen = Math.max(scaleBps(1, baseScaleBps), scale(2 + Math.floor(tier / 2), 'spRegen'));
      stats.matk = scale(Math.floor(wAtk * 0.18), 'matk');
      stats.ailmentResBps = Math.min(3500, scale(600 + tier * 140, 'ailmentResBps'));
      stats.linkHpBps = scale(Math.floor(wAtk * 3), 'linkHpBps');
      stats.linkAtkBps = scale(Math.floor(wAtk * 1.5), 'linkAtkBps');
      stats.linkDefBps = scale(Math.floor(aDef * 2.5), 'linkDefBps');
    }

    const rarityPrefix = rarity === 'FLOOR_UNIQUE'
      ? (isStage1 ? `第${depth}層ユニーク・` : `第${depth}層秘宝・`)
      : rarity === 'RARE' || rarity === 'EPIC' ? '精錬・' : '';
    const name = `${worn ? '型落ち・' : ''}${rarityPrefix}${meta.label}の${SLOT_LABELS[slot]}`;
    const signaturePassive = isStage1
      ? (rarity === 'RARE' || rarity === 'EPIC' || rarity === 'FLOOR_UNIQUE' ? meta.signature : null)
      : (rarity === 'FLOOR_UNIQUE' ? meta.signature : null);
    return {
      id,
      slot,
      archetype,
      rarity,
      depth,
      plusLevel,
      name,
      signaturePassive,
      stats,
      ...(equipmentClass && { equipmentClass }),
    };
  }

  static starterSet(
    worldId: string,
    depth = 1,
    wornComparison = false,
    equipmentClass?: NecromanceEquipmentItem['equipmentClass'],
    rulesetVersion?: string,
  ): { items: NecromanceEquipmentItem[]; equipped: NecromanceEquippedLoadout } {
    const items = NECROMANCE_EQUIPMENT_SLOTS.map(slot =>
      this.buildItem({
        id: `N_equip_${sha256(canonicalJson([worldId, 'STARTER', slot, depth])).slice(0, 24)}`,
        slot,
        archetype: 'BASTION',
        rarity: 'COMMON',
        depth,
        plusLevel: 0,
        equipmentClass,
        ...(rulesetVersion ? { rulesetVersion } : {}),
      })
    );
    if (wornComparison) {
      for (const item of items) {
        item.name = '型落ち・' + item.name;
        for (const key of NECROMANCE_STAT_KEYS_18) item.stats[key] = scaleBps(item.stats[key], 1250);
      }
    }
    const equipped = Object.fromEntries(items.map(item => [item.slot, item.id])) as NecromanceEquippedLoadout;
    return { items, equipped };
  }

  static availableLinkPoints(necromancyLevel: number): number {
    necromanceInteger(necromancyLevel, 1, 1000, 'necromancyLevel');
    return (necromancyLevel - 1) * necromanceEquipmentTuning.pointsPerNecromancyLevel;
  }

  static defaultLinkAllocation(necromancyLevel: number): NecromanceLinkAllocation {
    const total = this.availableLinkPoints(necromancyLevel);
    const base = Math.floor(total / 3);
    const rem = total % 3;
    return {
      hpPoints: base + (rem >= 1 ? 1 : 0),
      atkPoints: base + (rem >= 2 ? 1 : 0),
      defPoints: base,
    };
  }

  static validateLinkAllocation(allocation: NecromanceLinkAllocation, necromancyLevel: number): NecromanceLinkAllocation {
    if (!allocation || typeof allocation !== 'object') necromanceFail('INVALID_LINK_ALLOCATION', 'linkAllocation', 'GROWTH-04', 'Expected link allocation');
    const max = this.availableLinkPoints(necromancyLevel);
    necromanceInteger(allocation.hpPoints, 0, max, 'linkAllocation.hpPoints');
    necromanceInteger(allocation.atkPoints, 0, max, 'linkAllocation.atkPoints');
    necromanceInteger(allocation.defPoints, 0, max, 'linkAllocation.defPoints');
    if (allocation.hpPoints + allocation.atkPoints + allocation.defPoints > max) {
      necromanceFail('LINK_POINTS_EXCEEDED', 'linkAllocation', 'GROWTH-04', 'Allocated link points exceed available necromancy points');
    }
    return { ...allocation };
  }

  static effectiveItemStats(
    item: Pick<NecromanceEquipmentItem, 'slot' | 'stats'>,
    rulesetVersion?: string,
  ): NecromanceStats18 {
    const stats: NecromanceStats18 = { ...item.stats };
    if (rulesetVersion && hasNecromanceBattleRedesignStage2(rulesetVersion) && item.slot === 'ARM') {
      const armGuardBps = stats.guardBps;
      stats.pdef += Math.floor(armGuardBps / necromanceGuardMembraneRefreshRules.armGuardToPdefDivisor);
      stats.mdef += Math.floor(armGuardBps / necromanceGuardMembraneRefreshRules.armGuardToMdefDivisor);
      stats.guardBps = 0;
    }
    return stats;
  }

  static heroStats18(
    growth: { hero: NecromanceGrowth; necromancy: NecromanceGrowth },
    equippedItems: NecromanceEquipmentItem[],
    linkAllocation?: NecromanceLinkAllocation,
    comparison?: OpeningGrowthComparison,
    rulesetVersion?: string,
  ): NecromanceStats18 {
    Foundation.assertGrowth(growth.hero, 'growth.hero');
    Foundation.assertGrowth(growth.necromancy, 'growth.necromancy');
    const alloc = linkAllocation
      ? this.validateLinkAllocation(linkAllocation, growth.necromancy.level)
      : this.defaultLinkAllocation(growth.necromancy.level);

    const weaponDepth = equippedItems.find(i => i.slot === 'WEAPON')?.depth ?? 1;
    const base6 = Foundation.heroStats(growth.hero.level, weaponDepth);
    const baseWithoutWeaponAtk = base6.atk - Scaler.getWeaponBaseAtk(weaponDepth);
    const lv1 = comparison ? Foundation.heroStats(1, weaponDepth) : base6;
    const necroBase = Foundation.heroStats(growth.necromancy.level, 1);

    const total = emptyStats18();
    total.maxHp = (comparison?.heroHp || comparison?.heroHpIncrementBps) ? openingGrowthIncrement(lv1.maxHp, base6.maxHp, comparison.heroHpIncrementBps) : base6.maxHp;
    total.maxSp = base6.maxSp + (growth.necromancy.level - 1) * 2;
    total.spRegen = 6;
    total.patk = comparison?.heroPatk ? openingGrowthIncrement(lv1.atk, base6.atk) - Scaler.getWeaponBaseAtk(weaponDepth) : baseWithoutWeaponAtk;
    total.matk = necroBase.atk - Scaler.getWeaponBaseAtk(1) + growth.necromancy.level * 4;
    total.critRateBps = necromanceEquipmentTuning.baseCritRateBps + Math.min(1500, growth.hero.level * 15);
    total.critMultBps = necromanceEquipmentTuning.baseCritMultBps;
    total.pdef = base6.def;
    total.mdef = necroBase.def + growth.necromancy.level * 2;
    total.guardBps = necromanceEquipmentTuning.baseGuardBps;
    total.agi = base6.agi;
    total.dex = base6.dex + Math.floor(growth.necromancy.level / 2);
    total.poise = 10 + growth.hero.level * 2;
    total.ailmentResBps = 0;
    total.heavyResBps = 0;
    total.linkHpBps = alloc.hpPoints * necromanceEquipmentTuning.linkPointBps.hp;
    total.linkAtkBps = alloc.atkPoints * necromanceEquipmentTuning.linkPointBps.atk;
    if (comparison?.linkAtk) total.linkAtkBps = openingGrowthAttackLink(total.linkAtkBps);
    total.linkDefBps = alloc.defPoints * necromanceEquipmentTuning.linkPointBps.def;

    for (const item of equippedItems) {
      const stats = this.effectiveItemStats(item, rulesetVersion);
      for (const key of NECROMANCE_STAT_KEYS_18) {
        total[key] += stats[key];
      }
    }
    if (rulesetVersion && hasNecromanceEquipmentStage1(rulesetVersion)) {
      const activePassives = new Set(
        equippedItems
          .map(item => item.signaturePassive)
          .filter((passive): passive is NonNullable<NecromanceEquipmentItem['signaturePassive']> => passive !== null),
      );
      const fx = openingBalanceEquipmentStage1Definition.equipment.stage1.passiveEffects;
      if (activePassives.has('TECTONIC_CRUSH')) {
        total.dex += Math.floor(total.dex * fx.TECTONIC_CRUSH.dexBonusBps / 10000);
      }
      if (activePassives.has('SOUL_AEGIS')) {
        if (hasNecromanceBossBreak(rulesetVersion)) {
          total.pdef += Math.floor(total.pdef * necromanceBossBreakRules.soulAegisDefBonusBps / 10000);
          total.mdef += Math.floor(total.mdef * necromanceBossBreakRules.soulAegisDefBonusBps / 10000);
        } else {
          total.guardBps += hasNecromanceBattleRedesignStage2(rulesetVersion)
            ? necromanceGuardMembraneRefreshRules.soulAegisMembraneBonusBps
            : fx.SOUL_AEGIS.guardBpsBonus;
        }
      }
      if (activePassives.has('ABYSS_WARD')) {
        total.ailmentResBps += fx.ABYSS_WARD.ailmentResBpsBonus;
        total.heavyResBps += fx.ABYSS_WARD.heavyResBpsBonus;
      }
      if (activePassives.has('COUNTER_BREAKER')) {
        total.spRegen += Math.floor(total.spRegen * fx.COUNTER_BREAKER.spRegenBonusBps / 10000);
      }
      if (activePassives.has('GALE_CHAIN')) {
        total.agi += Math.floor(total.agi * fx.GALE_CHAIN.agiBonusBps / 10000);
      }
    }
    total.critRateBps = Math.min(necromanceEquipmentTuning.maxCritRateBps, total.critRateBps);
    total.ailmentResBps = Math.min(necromanceEquipmentTuning.maxAilmentResBps, total.ailmentResBps);
    total.heavyResBps = Math.min(necromanceEquipmentTuning.maxHeavyResBps, total.heavyResBps);
    return total;
  }

  static undeadStats18(
    speciesId: string,
    individualLevel: number,
    necromancyLevel: number,
    heroStats: NecromanceStats18,
    comparison?: OpeningGrowthComparison
  ) {
    const legacy = Foundation.undeadStats(speciesId, individualLevel, necromancyLevel);
    const effectiveMaxHp = Math.floor(legacy.base.maxHp * (10000 + heroStats.linkHpBps) / 10000);
    const baseAtk = comparison?.undeadPatk
      ? openingGrowthIncrement(Foundation.undeadStats(speciesId, 1, necromancyLevel).base.atk, legacy.base.atk)
      : legacy.base.atk;
    const effectiveAtk = Math.floor(baseAtk * (10000 + heroStats.linkAtkBps) / 10000);
    const effectiveDef = Math.floor(legacy.base.def * (10000 + heroStats.linkDefBps) / 10000);
    const stats18: NecromanceStats18 = {
      ...emptyStats18(),
      maxHp: effectiveMaxHp,
      maxSp: legacy.effective.maxSp,
      spRegen: 6,
      patk: effectiveAtk,
      matk: Math.floor(legacy.base.atk * (10000 + heroStats.linkAtkBps) / 10000),
      critRateBps: 500,
      critMultBps: 15000,
      pdef: effectiveDef,
      mdef: effectiveDef,
      guardBps: 10000,
      agi: legacy.effective.agi,
      dex: legacy.effective.dex,
      poise: 10 + individualLevel,
      ailmentResBps: Math.floor(heroStats.ailmentResBps / 2),
      heavyResBps: Math.min(necromanceEquipmentTuning.maxHeavyResBps, heroStats.heavyResBps),
    };
    return {
      base: { ...legacy.base, atk: baseAtk },
      linkBps: { maxHp: heroStats.linkHpBps, maxSp: 0, atk: heroStats.linkAtkBps, def: heroStats.linkDefBps, agi: 0, dex: 0 },
      effective: { maxHp: effectiveMaxHp, maxSp: legacy.effective.maxSp, atk: effectiveAtk, def: effectiveDef, agi: legacy.effective.agi, dex: legacy.effective.dex },
      stats18,
    };
  }

  static upgradeCost(
    item: NecromanceEquipmentItem,
    rulesetVersion?: string,
    areaId?: string,
  ): { col: number; remnants: number; nextPlusLevel: number } {
    const maxPlus = NecromanceEquipmentRules.maxPlusFor(item, rulesetVersion, areaId);
    if (item.plusLevel >= maxPlus) {
      necromanceFail('EQUIPMENT_MAX_PLUS', 'plusLevel', 'EQUIP-02', 'Equipment has reached its maximum upgrade level');
    }
    const nextPlusLevel = item.plusLevel + 1;
    const col = Math.max(10, Math.floor(Scaler.getBaseCol(item.depth) * (0.15 + nextPlusLevel * 0.08)));
    const remnants = item.rarity === 'FLOOR_UNIQUE' ? 2 : nextPlusLevel > 10 ? 2 : 1;
    return { col, remnants, nextPlusLevel };
  }

  static dismantleValue(item: NecromanceEquipmentItem): { col: number; remnants: number } {
    const rule = RARITY_RULES[item.rarity];
    const col = Math.max(5, Math.floor(Scaler.getBaseCol(item.depth) * 0.1 * rule.dismantleColMult * (1 + item.plusLevel * 0.2)));
    const remnants = rule.dismantleRemnants + Math.floor(item.plusLevel / 5);
    return { col, remnants };
  }

  static rollBattleDrop(params: {
    worldId: string;
    encounterId: string;
    depth: number;
    rank: 'NORMAL' | 'ELITE' | 'SUB_BOSS' | 'FLOOR_BOSS';
    rngState: number;
    lottery: NecromanceUniqueLotteryState;
    rulesetVersion?: string;
  }): { item: NecromanceEquipmentItem; nextRngState: number; nextLottery: NecromanceUniqueLotteryState } {
    const { worldId, encounterId, depth, rank, rngState, lottery, rulesetVersion } = params;
    Scaler.assertFloor(depth);
    const rng = new SeededPRNG(rngState);
    const nextLottery = { ...lottery };

    if (rulesetVersion && hasNecromanceEquipmentStage1(rulesetVersion)) {
      const drop = openingBalanceEquipmentStage1Definition.equipment.stage1.drop;
      const uniqueRoll = rng.nextInt(0, 99999999);
      let rarity: WeaponRarity;
      if (uniqueRoll < drop.uniqueRatePer100M) {
        rarity = 'FLOOR_UNIQUE';
      } else {
        const tierRoll = rng.nextInt(0, drop.standardRollScale - 1);
        if (tierRoll < drop.epicRateBps) {
          rarity = 'EPIC';
        } else if (tierRoll < drop.epicRateBps + drop.rareRateBps) {
          rarity = 'RARE';
        } else if (tierRoll < drop.epicRateBps + drop.rareRateBps + drop.magicRateBps) {
          rarity = 'MAGIC';
        } else {
          rarity = 'COMMON';
        }
      }
      const slot = NECROMANCE_EQUIPMENT_SLOTS[rng.nextInt(0, NECROMANCE_EQUIPMENT_SLOTS.length - 1)];
      const archetype = NECROMANCE_EQUIPMENT_ARCHETYPES[rng.nextInt(0, NECROMANCE_EQUIPMENT_ARCHETYPES.length - 1)];
      const id = `N_equip_${sha256(canonicalJson([worldId, encounterId, slot, archetype, rarity, depth])).slice(0, 24)}`;
      const item = this.buildItem({ id, slot, archetype, rarity, depth, plusLevel: 0, rulesetVersion });
      return { item, nextRngState: rng.getState(), nextLottery };
    }

    const mult = rank === 'NORMAL' ? 1 : rank === 'ELITE' ? 2.5 : 5;
    let isUnique = false;
    if (nextLottery.unlockedDepth >= depth && nextLottery.cachedBaseUniqueRate > 0) {
      const gainedPity = rank === 'NORMAL' ? 1 : rank === 'ELITE' ? 5 : 20;
      nextLottery.uniquePityPoints = Math.min(necromanceEquipmentTuning.pityCap, nextLottery.uniquePityPoints + gainedPity);
      const pityTriggered = nextLottery.uniquePityPoints >= necromanceEquipmentTuning.pityCap && rank !== 'NORMAL';
      const roll = rng.nextInt(0, 99999999);
      const threshold = Math.min(100000000, Math.floor(nextLottery.cachedBaseUniqueRate * mult));
      if (pityTriggered || roll < threshold) {
        isUnique = true;
        nextLottery.uniquePityPoints = 0;
      }
    }
    const rarityRoll = rng.nextInt(0, 99);
    const rarity: WeaponRarity = isUnique
      ? 'FLOOR_UNIQUE'
      : rank !== 'NORMAL' && rarityRoll < 35 || rarityRoll < 18
        ? 'RARE'
        : 'COMMON';
    const slot = NECROMANCE_EQUIPMENT_SLOTS[rng.nextInt(0, NECROMANCE_EQUIPMENT_SLOTS.length - 1)];
    const archetype = NECROMANCE_EQUIPMENT_ARCHETYPES[rng.nextInt(0, NECROMANCE_EQUIPMENT_ARCHETYPES.length - 1)];
    const id = `N_equip_${sha256(canonicalJson([worldId, encounterId, slot, archetype, rarity, depth])).slice(0, 24)}`;
    const item = this.buildItem({ id, slot, archetype, rarity, depth, plusLevel: 0 });
    return { item, nextRngState: rng.getState(), nextLottery };
  }

  static verifyArmorCrossoverInequalities(maxFloor = 90): { passed: boolean; violations: string[]; checkedFloors: number } {
    Scaler.assertFloor(maxFloor);
    const uniqueBaseMax = this.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'FLOOR_UNIQUE' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
    const lateEpicBaseMax = this.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'EPIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
    const slotStatCaps: Partial<Record<`${NecromanceEquipmentSlot}:${NecromanceStatKey18}`, number>> = {
      'WEAPON:critRateBps': 4500,
      'HEAD:ailmentResBps': 4000,
      'BODY:heavyResBps': 2500,
      'ARM:heavyResBps': 3000,
      'ACCESSORY:ailmentResBps': 3500,
    };
    const isEnemyBaseStatDerived = (slot: NecromanceEquipmentSlot, key: NecromanceStatKey18) =>
      (slot === 'WEAPON' && (key === 'agi' || key === 'dex')) || (slot === 'HEAD' && key === 'dex');
    const violations: string[] = [];
    for (let f = 1; f <= maxFloor; f++) {
      if (f + 10 > 100) continue;
      const compareDepth = f + 10;
      const uWeaponBase = this.scaleStage1(Scaler.getWeaponBaseAtk(f), 'EXECUTIONER', 'FLOOR_UNIQUE', uniqueBaseMax);
      const eWeaponBase = this.scaleStage1(Scaler.getWeaponBaseAtk(compareDepth), 'EXECUTIONER', 'EPIC', lateEpicBaseMax);
      if (uWeaponBase <= eWeaponBase) {
        violations.push(`Floor ${f}->${compareDepth} base weapon ATK unique +${uniqueBaseMax} (${uWeaponBase}) <= late epic +${lateEpicBaseMax} (${eWeaponBase})`);
      }
      const uArmorHpBase = this.scaleStage1(this.armorTotalBaseHp(f), 'EXECUTIONER', 'FLOOR_UNIQUE', uniqueBaseMax);
      const eArmorHpBase = this.scaleStage1(this.armorTotalBaseHp(compareDepth), 'EXECUTIONER', 'EPIC', lateEpicBaseMax);
      if (uArmorHpBase <= eArmorHpBase) {
        violations.push(`Floor ${f}->${compareDepth} base armor HP unique +${uniqueBaseMax} (${uArmorHpBase}) <= late epic +${lateEpicBaseMax} (${eArmorHpBase})`);
      }
      const uArmorDefBase = this.scaleStage1(this.armorTotalBaseDef(f), 'EXECUTIONER', 'FLOOR_UNIQUE', uniqueBaseMax);
      const eArmorDefBase = this.scaleStage1(this.armorTotalBaseDef(compareDepth), 'EXECUTIONER', 'EPIC', lateEpicBaseMax);
      if (uArmorDefBase <= eArmorDefBase) {
        violations.push(`Floor ${f}->${compareDepth} base armor DEF unique +${uniqueBaseMax} (${uArmorDefBase}) <= late epic +${lateEpicBaseMax} (${eArmorDefBase})`);
      }
      for (const archetype of NECROMANCE_EQUIPMENT_ARCHETYPES) {
        const uniqueMax = this.maxPlusFor({ archetype, rarity: 'FLOOR_UNIQUE' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
        const epicMax = this.maxPlusFor({ archetype, rarity: 'EPIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
        for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
          const uItem = this.buildItem({
            id: `U_${slot}`, slot, archetype, rarity: 'FLOOR_UNIQUE', depth: f, plusLevel: uniqueMax,
            rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
          });
          const eItem = this.buildItem({
            id: `E_${slot}`, slot, archetype, rarity: 'EPIC', depth: compareDepth, plusLevel: epicMax,
            rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
          });
          for (const key of NECROMANCE_STAT_KEYS_18) {
            const uVal = uItem.stats[key];
            const eVal = eItem.stats[key];
            if (uVal === 0 && eVal === 0) continue;
            if (isEnemyBaseStatDerived(slot, key)) continue;
            const cap = slotStatCaps[`${slot}:${key}`];
            if (cap !== undefined && uVal === cap && eVal === cap) continue;
            if (uVal <= eVal) {
              violations.push(
                `Floor ${f}->${compareDepth} ${archetype} ${slot}.${key} unique +${uniqueMax} (${uVal}) <= epic +${epicMax} (${eVal})`,
              );
            }
          }
        }
      }
    }
    return { passed: violations.length === 0, violations, checkedFloors: maxFloor };
  }
}

/** Register only implemented equipment sets here. Planned IDs stay in depth.json. */
export const depthEquipmentSets = {
  NRE_DEPTH_4: { depth: 4, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_10: { depth: 10, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_9: { depth: 9, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_8: { depth: 8, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_7: { depth: 7, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_6: { depth: 6, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_5: { depth: 5, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_3: { depth: 3, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_2: { depth: 2, rules: NecromanceEquipmentRules.stage2Version },
  NRE_DEPTH_1: { depth: 1, rules: NecromanceEquipmentRules.stage2Version },
} as const;

/** Equipment belongs to the drop depth, including after returning to an earlier map. */
export function equipmentSetForDepth(version: string, depth: number): string | undefined {
  if (depth === 1) return 'NRE_DEPTH_1';
  return depthGrowthForVersion(version).find(growth => growth.depth === depth)?.equipmentSet;
}
