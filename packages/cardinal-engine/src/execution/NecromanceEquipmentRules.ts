import { openingBalanceDefinition } from './NecromanceOpeningGrowthRules.js';
import { openingGrowthIncrement, openingGrowthAttackLink, type OpeningGrowthComparison } from './NecromanceOpeningGrowthRules.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { NecromanceRules as Foundation, necromanceFail, necromanceInteger } from '../necromance/NecromanceRules.js';
import type { NecromanceGrowth } from '../necromance/NecromanceTypes.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { CardinalFloorScaler as Scaler, type WeaponRarity } from '../scaling/CardinalFloorScaler.js';
import { NECROMANCE_EQUIPMENT_VERSION } from '../story/NecromanceCampaignPackage.js';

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
  }, commonStepBps?: number, shopComparison = false): NecromanceEquipmentItem {
    const { id, slot, archetype, rarity, depth, plusLevel = 0, equipmentClass } = params;
    const { wornBaseBps, shopBaseBps } = openingBalanceDefinition.equipment;
    const baseScaleBps = equipmentClass === 'WORN' ? wornBaseBps : equipmentClass === 'SHOP' ? shopBaseBps : params.baseScaleBps ?? 10000;
    const worn = equipmentClass === 'WORN' || params.worn;
    if (!NECROMANCE_EQUIPMENT_SLOTS.includes(slot)) necromanceFail('INVALID_EQUIPMENT_SLOT', 'slot', 'EQUIP-01', 'Unknown equipment slot');
    if (!NECROMANCE_EQUIPMENT_ARCHETYPES.includes(archetype)) necromanceFail('INVALID_EQUIPMENT_ARCHETYPE', 'archetype', 'EQUIP-01', 'Unknown equipment archetype');
    Scaler.assertFloor(depth);
    const meta = ARCHETYPE_META[archetype];
    const w = (key: NecromanceStatKey18) => meta.weights[key] ?? 10000;
    const scale = (base: number, key: NecromanceStatKey18) => this.scaleWithRarityAndPlus(scaleBps(scaleBps(base, w(key)), baseScaleBps), rarity, plusLevel, commonStepBps, shopComparison, equipmentClass);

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

    const rarityPrefix = rarity === 'FLOOR_UNIQUE' ? `第${depth}層秘宝・` : rarity === 'RARE' || rarity === 'EPIC' ? '精錬・' : '';
    const name = `${worn ? '型落ち・' : ''}${rarityPrefix}${meta.label}の${SLOT_LABELS[slot]}`;
    return {
      id,
      slot,
      archetype,
      rarity,
      depth,
      plusLevel,
      name,
      signaturePassive: rarity === 'FLOOR_UNIQUE' ? meta.signature : null,
      stats,
      ...(equipmentClass && { equipmentClass }),
    };
  }

  static starterSet(worldId: string, depth = 1, wornComparison = false, equipmentClass?: NecromanceEquipmentItem['equipmentClass']): { items: NecromanceEquipmentItem[]; equipped: NecromanceEquippedLoadout } {
    const items = NECROMANCE_EQUIPMENT_SLOTS.map(slot =>
      this.buildItem({
        id: `N_equip_${sha256(canonicalJson([worldId, 'STARTER', slot, depth])).slice(0, 24)}`,
        slot,
        archetype: 'BASTION',
        rarity: 'COMMON',
        depth,
        plusLevel: 0,
        equipmentClass,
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

  static heroStats18(
    growth: { hero: NecromanceGrowth; necromancy: NecromanceGrowth },
    equippedItems: NecromanceEquipmentItem[],
    linkAllocation?: NecromanceLinkAllocation,
    comparison?: OpeningGrowthComparison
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
      for (const key of NECROMANCE_STAT_KEYS_18) {
        total[key] += item.stats[key];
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

  static upgradeCost(item: NecromanceEquipmentItem): { col: number; remnants: number; nextPlusLevel: number } {
    const rule = RARITY_RULES[item.rarity];
    if (item.plusLevel >= rule.maxPlus) {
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
  }): { item: NecromanceEquipmentItem; nextRngState: number; nextLottery: NecromanceUniqueLotteryState } {
    const { worldId, encounterId, depth, rank, rngState, lottery } = params;
    Scaler.assertFloor(depth);
    const rng = new SeededPRNG(rngState);
    const nextLottery = { ...lottery };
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

  static verifyArmorCrossoverInequalities(maxFloor = 95): { passed: boolean; violations: string[]; checkedFloors: number } {
    Scaler.assertFloor(maxFloor);
    const violations: string[] = [];
    for (let f = 1; f <= maxFloor; f++) {
      for (const slot of ['HEAD', 'BODY', 'ARM', 'ACCESSORY'] as const) {
        const curRare = this.buildItem({ id: 'R', slot, archetype: 'BASTION', rarity: 'RARE', depth: f, plusLevel: 15 });
        const curUnique = this.buildItem({ id: 'U', slot, archetype: 'BASTION', rarity: 'FLOOR_UNIQUE', depth: f, plusLevel: 10 });
        const key: NecromanceStatKey18 = slot === 'ACCESSORY' ? 'linkHpBps' : slot === 'BODY' ? 'maxHp' : 'pdef';
        if (f + 3 <= 100) {
          const plus3Rare = this.buildItem({ id: 'R3', slot, archetype: 'BASTION', rarity: 'RARE', depth: f + 3, plusLevel: 15 });
          if (plus3Rare.stats[key] <= Math.max(curRare.stats[key], curUnique.stats[key])) {
            violations.push(`Slot ${slot} Floor ${f}->${f + 3} late-bloomer +15 crossover failed on ${key}`);
          }
        }
        if (f + 5 <= 100) {
          const plus5Rare = this.buildItem({ id: 'R5', slot, archetype: 'BASTION', rarity: 'RARE', depth: f + 5, plusLevel: 15 });
          if (plus5Rare.stats[key] <= curUnique.stats[key]) {
            violations.push(`Slot ${slot} Floor ${f}->${f + 5} unique +10 -> late-bloomer +15 crossover failed on ${key}`);
          }
        }
      }
    }
    return { passed: violations.length === 0, violations, checkedFloors: maxFloor };
  }
}
