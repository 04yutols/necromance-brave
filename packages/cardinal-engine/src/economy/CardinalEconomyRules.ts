import { CardinalMonsterAndSoulGenerator } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { config } from '../data/masters.js';
import { CardinalFloorScaler as Scale } from '../scaling/CardinalFloorScaler.js';
import type { WeaponItem } from './CardinalTownEconomyGenerator.js';
import type { SoulItem } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
export type MealGrade = keyof typeof config.economyRules.meals;
export type Ingredients = { meat: number; herb: number; rabbit: number };
export type IngredientSource = keyof typeof config.economyRules.ingredientDrops;
export type AssetCost = Partial<{ col: number; lowOre: number; midOre: number; highOre: number; soulDust: number }>;
export class CardinalEconomyRules {
  public static readonly rules = config.economyRules;
  public static readonly version = this.rules.version;
  public static emptyIngredients(): Ingredients { return { meat: 0, herb: 0, rabbit: 0 }; }
  public static col(floor: number, multiplier: number): number {
    if (!Number.isFinite(multiplier) || multiplier < 0) throw new RangeError('Invalid price multiplier');
    const result = Math.floor(Scale.getBaseCol(floor) * multiplier);
    if (!Number.isSafeInteger(result)) throw new RangeError('Price overflow');
    return result;
  }
  public static soulUpgrade(soul: Pick<SoulItem, 'floor' | 'rank' | 'grade'>): AssetCost {
    if (!Number.isInteger(soul.rank) || soul.rank < 1 || soul.rank >= 5) throw new RangeError('Soul at rank cap');
    if (soul.grade === 'BOSS_UNIQUE_SOUL') return { col: this.col(soul.floor, this.rules.bossColMultiplier), soulDust: this.rules.bossDust[soul.rank - 1] };
    if (soul.grade !== 'COMMON_SOUL' && soul.grade !== 'ELITE_SOUL') throw new Error('Unknown soul grade');
    return { col: this.col(soul.floor, this.rules.fusionColMultipliers[soul.rank - 1]) };
  }
  public static intel(floor: number, id: string) {
    const item = this.rules.intel.find(i => i.id === id); if (!item) throw new Error('Unknown intel product');
    return { ...item, col: this.col(floor, item.colMultiplier) };
  }
  public static recovery(floor: number, count: number): number {
    if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Invalid recovery item count');
    return this.col(floor, this.rules.recovery.baseColMultiplier + count * this.rules.recovery.perItemColMultiplier);
  }
  public static sale(weapon: WeaponItem): number { return this.col(weapon.floor, this.rules.sellRarityMultipliers[weapon.rarity] * (1 + weapon.plusLevel * 0.2)); }
  public static meal(grade: MealGrade) { const meal = this.rules.meals[grade]; if (!Object.hasOwn(this.rules.meals, grade)) throw new Error('Unknown meal'); return meal; }
  public static rollIngredients(source: IngredientSource, rng: { nextFloat(): number; nextInt(min: number, max: number): number }): Ingredients {
    const table = this.rules.ingredientDrops[source]; if (!table) throw new Error('Unknown ingredient source');
    const result = this.emptyIngredients();
    for (const key of ['meat', 'herb', 'rabbit'] as const) {
      const [chance, min, max] = table[key];
      result[key] = chance > 0 && rng.nextFloat() < chance ? rng.nextInt(min, max) : 0;
    }
    return result;
  }
  public static rareRabbit(floor: number, seed: number) {
    const enemy = structuredClone(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, seed).monsters[0]);
    enemy.id = `ENEMY_F${String(floor).padStart(3, '0')}_RARE_RABBIT`; enemy.name = 'ラグー・ラビット'; enemy.encounterKind = 'RARE_RABBIT';
    enemy.soul.id = `SOUL_${enemy.id}`; enemy.soul.monsterId = enemy.id; enemy.soul.name = `${enemy.name}の魂`;
    return enemy;
  }
  public static validate(): void {
    const r = this.rules;
    const nonnegative = (v: number) => Number.isFinite(v) && v >= 0;
    const integer = (v: number) => Number.isSafeInteger(v) && v >= 0;
    if (r.version !== '1.0.0' || r.fusionColMultipliers.length !== 4 || r.bossDust.length !== 4 || !r.bossDust.every(integer) || !r.fusionColMultipliers.every(nonnegative) || !nonnegative(r.bossColMultiplier) || r.upgradeRates.length !== 15 || r.upgradeColMultipliers.length !== 15 || !r.upgradeRates.every(p => nonnegative(p) && p <= 1) || !r.upgradeColMultipliers.every(nonnegative)) throw new Error('Invalid facility prices');
    if (r.oreRefineRatio !== 5 || !integer(r.allyRiskyAttemptCap) || r.allyUpgradeReserves.length !== 3 || !r.allyUpgradeReserves.every(v => v >= 1 && Number.isFinite(v)) || !Object.values(r.potions).every(v => v > 0 && Number.isFinite(v)) || !Object.values(r.sellRarityMultipliers).every(nonnegative)) throw new Error('Invalid ally economy');
    if (r.intel.length !== 3 || new Set(r.intel.map(i => i.flag)).size !== 3 || r.intel.some(i => ![1, 2, 4].includes(i.flag) || !nonnegative(i.colMultiplier)) || !nonnegative(r.recovery.baseColMultiplier) || !nonnegative(r.recovery.perItemColMultiplier) || !nonnegative(r.rareRabbitNodeChance) || r.rareRabbitNodeChance > 1) throw new Error('Invalid exploration economy');
    for (const row of Object.values(r.ingredientDrops)) for (const [chance, min, max] of Object.values(row)) if (!nonnegative(chance) || chance > 1 || !integer(min) || !integer(max) || min > max) throw new Error('Invalid ingredient drop');
    for (const m of Object.values(r.meals)) if (!Object.values(m.cost).every(integer) || !(m.healPct >= 0 && m.healPct <= 1) || !(m.environmentSlipMultiplier >= 0 && m.environmentSlipMultiplier <= 1) || ![m.maxHpBps, m.defBps, m.atkBps, m.allStatsBps, m.critRateBps, m.turnSpRegen].every(integer) || !Number.isFinite(m.lootMultiplier) || m.lootMultiplier < 1) throw new Error('Invalid meal');
    if (r.socketExpansion.length !== 2 || r.socketExpansion.some(c => !Object.values(c).every(integer)) || !Object.values(r.salvageDust).every(integer)) throw new Error('Invalid soul cost');
  }
}
