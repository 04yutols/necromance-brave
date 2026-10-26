import { config } from '../data/masters.js';
export const CARDINAL_SCALING_VERSION = '2.2.0';
export type WeaponRarity = 'COMMON' | 'MAGIC' | 'RARE' | 'EPIC' | 'FLOOR_UNIQUE';
export type EnemyScalingRank = 'NORMAL' | 'ELITE' | 'SUB_BOSS' | 'FLOOR_BOSS';
export interface BossAttackScale { numerator: number; denominator: number }
export interface CrossoverAuditReport {
  passed: boolean;
  violations: string[];
  checkedPairs: { threeFloor: number; fiveFloor: number };
  minimumFiveFloorRatio: { floor: number; futureFloor: number; currentUniqueAtk: number; futureRareAtk: number; ratio: number } | null;
}
export const MAP_SALE_STAGES = [{ threshold: 25, multiplier: 0.5 }, { threshold: 50, multiplier: 1 }, { threshold: 80, multiplier: 1.5 }, { threshold: 100, multiplier: 2.5 }] as const;
const WEAPON_RULES = { COMMON: [1, 0.06, 5], MAGIC: [1, 0.06, 5], RARE: [1.15, 0.05, 15], EPIC: [1.15, 0.05, 15], FLOOR_UNIQUE: [1.45, 0.06, 10] } as const;

export interface FloorScalingSnapshot {
  scalingRulesetVersion: string;
  floor: number;
  tier: number;
  levelCapInitial: number;
  levelCapMax: number;
  proficiencyCap: number;
  baseCol: number;
  baseMapReward: number;
  totalMapRewardCol: number;
  enemyBaseHp: number;
  enemyBaseAtk: number;
  enemyBaseDef: number;
  enemyBaseAgi: number;
  subBossHp: number;
  floorBossHp: number;
  weaponBaseAtk: number;
  commonMaxPlus5Atk: number;
  lateBloomerMaxPlus15Atk: number;
  floorUniqueMaxPlus10Atk: number;
}

export class CardinalFloorScaler {
  public static readonly version = CARDINAL_SCALING_VERSION;
  public static readonly enemyAtkMultipliers = { NORMAL: 1, ELITE: 1.35, SUB_BOSS: 1.6, FLOOR_BOSS: 1 } as const;
  public static readonly formulas = {
    enemyHp: 'floor(420 * pow(1.082, floor - 1) + 65 * floor)',
    enemyAtk: 'floor(120 * pow(1.072, floor - 1) + 15 * floor)',
    bossHp: 'floor(2400 * pow(1.085, floor - 1) + 350 * floor)',
    weaponBaseAtk: 'floor(80 * pow(1.075, floor - 1) + 10 * floor)',
    proficiencyCap: 'min(1000, round(200 + 8.08 * (floor - 1), 1))',
    baseCol: 'floor(120 * pow(1.095, floor - 1) + 20 * floor)',
    mapTotal: 'sum(floor(floor(250 * pow(1.09, floor - 1)) * m), m in [0.5, 1, 1.5, 2.5])'
  } as const;
  public static assertFloor(floor: number): void {
    if (!Number.isInteger(floor) || floor < 1 || floor > 100) throw new RangeError('Floor must be an integer from 1 to 100');
  }
  public static getTier(floor: number): number {
    this.assertFloor(floor);
    return Math.floor((floor - 1) / 10) + 1;
  }

  public static getBossHp(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(2400 * Math.pow(1.085, floor - 1) + floor * 350);
  }

  public static getSubBossHp(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(this.getBossHp(floor) * 0.45);
  }

  public static getEnemyBaseHp(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(420 * Math.pow(1.082, floor - 1) + floor * 65);
  }

  public static getEnemyBaseAtk(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(120 * Math.pow(1.072, floor - 1) + floor * 15);
  }

  public static getEnemyAtk(floor: number, rank: EnemyScalingRank, skeletonAtkMod: number, mutationBonus = 0, bossScale?: BossAttackScale): number {
    const base = this.getEnemyBaseAtk(floor);
    const multipliers = this.enemyAtkMultipliers;
    if (!Object.hasOwn(multipliers, rank) || !Number.isFinite(skeletonAtkMod) || skeletonAtkMod <= 0 || !Number.isFinite(mutationBonus) || mutationBonus < 0) throw new RangeError('Invalid enemy attack parameters');
    if (bossScale) {
      if (rank !== 'FLOOR_BOSS' || !Number.isSafeInteger(bossScale.numerator) || bossScale.numerator <= 0 || !Number.isSafeInteger(bossScale.denominator) || bossScale.denominator <= 0) throw new RangeError('Invalid boss attack scale');
      if (!Number.isSafeInteger(base * bossScale.numerator)) throw new RangeError('Boss attack scale exceeds exact integer range');
      // Multiply before dividing so integer-ratio authored encounters retain their exact attack.
      return Math.floor(base * bossScale.numerator / bossScale.denominator);
    }
    return Math.floor(base * skeletonAtkMod * multipliers[rank] * (1 + mutationBonus));
  }

  public static getEnemyBaseStat(floor: number): number {
    this.assertFloor(floor);
    const rules = config.progressionRules.enemyBaseline;
    return rules.initialStat + rules.statPerFloor * (floor - 1);
  }
  public static getEnemyDef(floor: number, rank: EnemyScalingRank, skeletonDefMod: number, mutationBonus = 0, authoredDef?: number): number {
    const base = this.getEnemyBaseStat(floor);
    if (!Object.hasOwn(this.enemyAtkMultipliers, rank) || !Number.isFinite(skeletonDefMod) || skeletonDefMod <= 0 || !Number.isFinite(mutationBonus) || mutationBonus < 0) throw new RangeError('Invalid enemy defense parameters');
    if (authoredDef !== undefined) {
      if (rank !== 'FLOOR_BOSS' || floor > 10 || !Number.isSafeInteger(authoredDef) || authoredDef < 0) throw new RangeError('Invalid authored boss DEF');
      return authoredDef;
    }
    return Math.floor(base * config.progressionRules.enemyBaseline.defPerStat * skeletonDefMod * (1 + mutationBonus));
  }
  public static getEnemyAgi(floor: number, skeletonAgiMod: number, mutationBonus = 0): number {
    if (!Number.isFinite(skeletonAgiMod) || skeletonAgiMod <= 0 || !Number.isFinite(mutationBonus) || mutationBonus < 0) throw new RangeError('Invalid enemy agility parameters');
    return Math.floor(this.getEnemyBaseStat(floor) * skeletonAgiMod * (1 + mutationBonus));
  }

  public static getProficiencyCap(floor: number): number {
    this.assertFloor(floor);
    return Math.min(1000.0, Number((200.0 + 8.08 * (floor - 1)).toFixed(1)));
  }

  public static getBaseCol(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(120 * Math.pow(1.095, floor - 1) + floor * 20);
  }

  public static getBaseMapReward(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(250 * Math.pow(1.09, floor - 1));
  }

  public static getSkillMasteryCap(floor:number):number{return this.getProficiencyCap(floor);}

  public static getWeaponBaseAtk(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(80 * Math.pow(1.075, floor - 1) + floor * 10);
  }

  public static getWeaponItemBaseAtk(floor: number, rarity: WeaponRarity, typeAtkMod = 1): number {
    if (!Object.hasOwn(WEAPON_RULES, rarity) || !Number.isFinite(typeAtkMod) || typeAtkMod <= 0) throw new RangeError('Invalid weapon parameters');
    return Math.floor(this.getWeaponBaseAtk(floor) * WEAPON_RULES[rarity][0] * typeAtkMod);
  }

  public static upgradeWeaponAtk(baseAtk: number, rarity: WeaponRarity, plusLevel: number): number {
    if (!Object.hasOwn(WEAPON_RULES, rarity) || !Number.isSafeInteger(baseAtk) || baseAtk < 1 || !Number.isInteger(plusLevel) || plusLevel < 0 || plusLevel > WEAPON_RULES[rarity][2]) throw new RangeError('Invalid weapon upgrade parameters');
    return Math.floor(baseAtk * (1 + plusLevel * WEAPON_RULES[rarity][1]));
  }

  public static getWeaponAtk(floor: number, rarity: WeaponRarity, plusLevel: number, typeAtkMod = 1): number {
    return this.upgradeWeaponAtk(this.getWeaponItemBaseAtk(floor, rarity, typeAtkMod), rarity, plusLevel);
  }

  public static getMapSaleRewards(floor: number) {
    const base = this.getBaseMapReward(floor);
    return MAP_SALE_STAGES.map(stage => ({ threshold: stage.threshold, rewardCol: Math.floor(base * stage.multiplier) }));
  }

  public static computeFloorSnapshot(floor: number): FloorScalingSnapshot {
    this.assertFloor(floor);
    const baseMap = this.getBaseMapReward(floor);
    return {
      scalingRulesetVersion: this.version,
      floor,
      tier: this.getTier(floor),
      levelCapInitial: floor * 10 - 2,
      levelCapMax: floor * 10,
      proficiencyCap: this.getProficiencyCap(floor),
      baseCol: this.getBaseCol(floor),
      baseMapReward: baseMap,
      totalMapRewardCol: this.getMapSaleRewards(floor).reduce((sum, stage) => sum + stage.rewardCol, 0),
      enemyBaseHp: this.getEnemyBaseHp(floor),
      enemyBaseAtk: this.getEnemyBaseAtk(floor),
      enemyBaseDef: this.getEnemyDef(floor, 'NORMAL', 1),
      enemyBaseAgi: this.getEnemyBaseStat(floor),
      subBossHp: this.getSubBossHp(floor),
      floorBossHp: this.getBossHp(floor),
      weaponBaseAtk: this.getWeaponBaseAtk(floor),
      commonMaxPlus5Atk: this.getWeaponAtk(floor, 'COMMON', 5),
      lateBloomerMaxPlus15Atk: this.getWeaponAtk(floor, 'RARE', 15),
      floorUniqueMaxPlus10Atk: this.getWeaponAtk(floor, 'FLOOR_UNIQUE', 10)
    };
  }

  public static verifyCrossoverInequalities(maxFloor: number = 95): CrossoverAuditReport {
    const violations: string[] = [];
    const checkedPairs = { threeFloor: 0, fiveFloor: 0 };
    let minimumFiveFloorRatio: CrossoverAuditReport['minimumFiveFloorRatio'] = null;
    this.assertFloor(maxFloor);
    for (let f = 1; f <= maxFloor; f++) {
      const cur = this.computeFloorSnapshot(f);
      const plus3 = f + 3 <= 100 ? this.computeFloorSnapshot(f + 3) : undefined;
      const plus5 = f + 5 <= 100 ? this.computeFloorSnapshot(f + 5) : undefined;
      if (plus3) checkedPairs.threeFloor++;
      if (plus5) {
        checkedPairs.fiveFloor++;
        const ratio = plus5.lateBloomerMaxPlus15Atk / cur.floorUniqueMaxPlus10Atk;
        if (!minimumFiveFloorRatio || ratio < minimumFiveFloorRatio.ratio) minimumFiveFloorRatio = { floor: f, futureFloor: f + 5, currentUniqueAtk: cur.floorUniqueMaxPlus10Atk, futureRareAtk: plus5.lateBloomerMaxPlus15Atk, ratio };
      }

      if (plus3 && plus3.lateBloomerMaxPlus15Atk <= Math.max(cur.lateBloomerMaxPlus15Atk, cur.floorUniqueMaxPlus10Atk)) {
        violations.push(`Floor ${f}->${f + 3}: Late-bloomer +15 crossover failed`);
      }
      if (plus5 && plus5.lateBloomerMaxPlus15Atk <= cur.floorUniqueMaxPlus10Atk) {
        violations.push(`Floor ${f}->${f + 5}: Unique +10 -> Late-bloomer +15 crossover failed`);
      }
    }
    return { passed: violations.length === 0, violations, checkedPairs, minimumFiveFloorRatio };
  }
}
