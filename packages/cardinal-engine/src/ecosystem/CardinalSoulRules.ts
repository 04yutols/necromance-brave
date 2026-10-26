import { config, tier1 } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import type { SoulItem } from './CardinalMonsterAndSoulGenerator.js';

export const SOUL_EFFECT_KEYS = ['STR', 'VIT', 'AGI', 'DEX', 'allStatsBps', 'weaponAtkBps', 'maxHpBps', 'maxSp', 'defBps', 'critDamageBps', 'defIgnoreBps', 'ailmentChanceBps', 'ailmentResistBps', 'evadeBps', 'switchDamageBps', 'breakDamageBps', 'elementDamageBps', 'lifeStealBps', 'turnHpRegenBps', 'turnSpRegen', 'parryBreakFlat', 'guardReductionBps', 'critRateBps', 'bleedChanceBps', 'skillDamageBps', 'skillSpReductionBps', 'postDelayReductionBps', 'afflictedDamageBps', 'castReductionBps', 'fireOrStrikeDamageBps', 'shatterDamageBps', 'tripleSwitchDamageBps'] as const;
export type SoulEffectKey = typeof SOUL_EFFECT_KEYS[number];
export type SoulEffects = Partial<Record<SoulEffectKey, number>>;
export interface SoulCoefficient { stat: SoulEffectKey; base: number; growth: number }
export interface SoulBurst {
  spCost: number; damageMult: number; element: string; breakDamage?: number;
  defIgnoreBps?: number; guaranteedCrit?: boolean; ailment?: string; guaranteedAilment?: boolean;
  enemyWait?: number; lifeStealBps?: number;
}
export interface BossSoulDefinition { effects: SoulCoefficient[]; burstSpec: Omit<SoulBurst, 'element'> }
export class CardinalSoulRules {
  public static readonly version = config.soulRules.version;
  public static rankMultiplier(rank: number): number {
    if (!Number.isInteger(rank) || rank < 1 || rank > 5) throw new RangeError('Soul rank must be 1..5');
    return 1 + 0.25 * (rank - 1);
  }
  public static bonus(floor: number, rank: number, coefficient: SoulCoefficient): number {
    CardinalFloorScaler.assertFloor(floor);
    if (!SOUL_EFFECT_KEYS.includes(coefficient.stat) || !Number.isFinite(coefficient.base) || !Number.isFinite(coefficient.growth) || coefficient.base < 0 || coefficient.growth < 0) throw new RangeError('Invalid soul coefficient');
    // Coefficients have at most two decimal places. Integer hundredths avoid rounding across the final floor.
    const base = Math.round(coefficient.base * 100), growth = Math.round(coefficient.growth * 100);
    if (Math.abs(base / 100 - coefficient.base) > 1e-9 || Math.abs(growth / 100 - coefficient.growth) > 1e-9) throw new RangeError('Soul coefficients require at most two decimals');
    const numerator = (base + floor * growth) * (rank + 3);
    this.rankMultiplier(rank);
    if (!Number.isSafeInteger(numerator)) throw new RangeError('Soul coefficient exceeds exact range');
    return Math.floor(numerator / 400);
  }
  public static resolve(soul: SoulItem): { effects: SoulEffects; burst: SoulBurst; rulesetVersion: string } {
    CardinalFloorScaler.assertFloor(soul.floor); this.rankMultiplier(soul.rank);
    if (!['COMMON_SOUL', 'ELITE_SOUL', 'BOSS_UNIQUE_SOUL'].includes(soul.grade)) throw new RangeError('Invalid soul grade');
    if (soul.rulesetVersion && soul.rulesetVersion !== this.version) throw new Error('Unsupported soul ruleset');
    const skeleton = config.monsterAndSoulGenerator.speciesSkeletons.find(s => soul.skeleton ? s.code === soul.skeleton : s.soulPassive === soul.passive);
    if (!skeleton) throw new Error('Unknown soul skeleton');
    const fixed = soul.grade === 'BOSS_UNIQUE_SOUL' && soul.monsterId === `ENEMY_F${String(soul.floor).padStart(3, '0')}_7` ? tier1.floors.find(f => f.floor === soul.floor)?.floorBoss.bossUniqueSoul as unknown as BossSoulDefinition | undefined : undefined;
    let coefficients: readonly SoulCoefficient[] = fixed?.effects ?? config.soulRules.effects[skeleton.code as keyof typeof config.soulRules.effects] as readonly SoulCoefficient[];
    if (fixed && !fixed.effects) throw new Error('Missing authored boss soul effects');
    if (!fixed && soul.grade === 'COMMON_SOUL') coefficients = coefficients.slice(0, 1);
    const effects: SoulEffects = {};
    for (const entry of coefficients) effects[entry.stat] = (effects[entry.stat] ?? 0) + this.bonus(soul.floor, soul.rank, entry);
    if (!fixed && soul.grade === 'BOSS_UNIQUE_SOUL') effects.weaponAtkBps = this.bonus(soul.floor, soul.rank, { stat: 'weaponAtkBps', base: config.soulRules.genericBossWeaponAtkBps, growth: 0 });
    const burst: SoulBurst = fixed ? { ...fixed.burstSpec, element: soul.element } : { spCost: 40, damageMult: 2.4 + 0.01 * soul.floor, element: soul.element, breakDamage: 40 };
    return { effects, burst, rulesetVersion: this.version };
  }
  public static combine(souls: readonly SoulItem[],capacity:3|6=3): SoulEffects {
    const ids = new Set<string>(), monsters = new Set<string>();
    const result: SoulEffects = {};
    if(capacity!==3&&capacity!==6)throw new Error('Invalid soul loadout capacity');
    if (souls.length > capacity) throw new Error(capacity===3?'A weapon supports at most three souls':'A paired loadout supports at most six souls');
    for (const soul of souls) {
      if (ids.has(soul.id) || monsters.has(soul.monsterId)) throw new Error('Duplicate monster soul in loadout');
      ids.add(soul.id); monsters.add(soul.monsterId);
      for (const [key, value] of Object.entries(this.resolve(soul).effects)) result[key as SoulEffectKey] = (result[key as SoulEffectKey] ?? 0) + value;
    }
    for (const [key, cap] of Object.entries(config.soulRules.caps)) if (result[key as SoulEffectKey] !== undefined) result[key as SoulEffectKey] = Math.min(cap, result[key as SoulEffectKey]!);
    return result;
  }
  public static describe(soul: SoulItem): string {
    const labels: Record<SoulEffectKey, string> = { STR: '筋力', VIT: '耐久', AGI: '敏捷', DEX: '器用', allStatsBps: '全基礎ステータス', weaponAtkBps: '武器攻撃力', maxHpBps: '最大HP', maxSp: '最大SP', defBps: '防御力', critDamageBps: '会心倍率', defIgnoreBps: '防御無視', ailmentChanceBps: '状態異常付与率', ailmentResistBps: '状態異常耐性', evadeBps: '回避率', switchDamageBps: 'スイッチ威力', breakDamageBps: '体幹削り', elementDamageBps: '属性威力', lifeStealBps: 'HP吸収', turnHpRegenBps: '手番HP回復', turnSpRegen: '手番SP回復', parryBreakFlat: 'パリィ体幹削り', guardReductionBps: 'ガード軽減率', critRateBps: '会心率', bleedChanceBps: '出血付与率', skillDamageBps: '剣技威力', skillSpReductionBps: '剣技SP節約', postDelayReductionBps: '技後硬直短縮', afflictedDamageBps: '毒・出血への威力', castReductionBps: '硬直中軽減率', fireOrStrikeDamageBps: '火・打撃威力', shatterDamageBps: '氷砕き追撃威力', tripleSwitchDamageBps: '3段スイッチ威力' };
    return Object.entries(this.resolve(soul).effects).map(([key, value]) => `${labels[key as SoulEffectKey]} +${key.endsWith('Bps') ? `${value / 100}%` : value}`).join(' / ');
  }
  public static validate(masters = tier1): { passed: boolean; errors: string[]; skeletons: number; fixedBosses: number } {
    const errors: string[] = [];
    const check = (label: string, coefficients: readonly SoulCoefficient[]) => {
      if (!Array.isArray(coefficients) || coefficients.length !== 2 || new Set(coefficients.map(c => c.stat)).size !== 2) { errors.push(`${label}: two distinct effects required`); return; }
      for (const coefficient of coefficients) try { for (const floor of [1, 100]) this.bonus(floor, 5, coefficient); } catch (error) { errors.push(`${label}: ${error}`); }
    };
    if (config.soulRules.version !== '1.0.0' || config.schemaVersion !== '1.1.0') errors.push('Unsupported soul configuration schema');
    if (!Number.isSafeInteger(config.soulRules.genericBossWeaponAtkBps) || config.soulRules.genericBossWeaponAtkBps < 0) errors.push('Invalid generic boss soul attack');
    for (const [key, value] of Object.entries(config.soulRules.caps)) if (!SOUL_EFFECT_KEYS.includes(key as SoulEffectKey) || !Number.isSafeInteger(value) || value < 0 || value >= 10000) errors.push(`Invalid soul cap: ${key}`);
    const expected = config.monsterAndSoulGenerator.speciesSkeletons.map(s => s.code).sort();
    if (JSON.stringify(Object.keys(config.soulRules.effects).sort()) !== JSON.stringify(expected)) errors.push('Soul coefficients must cover exactly the 14 skeletons');
    for (const [code, coefficients] of Object.entries(config.soulRules.effects)) check(code, coefficients as SoulCoefficient[]);
    for (const row of masters.floors) {
      const soul = row.floorBoss.bossUniqueSoul as unknown as BossSoulDefinition;
      check(`Boss F${row.floor}`, soul.effects);
      const b = soul.burstSpec;
      if (!b || b.spCost !== 40 || !Number.isFinite(b.damageMult) || b.damageMult <= 0 || !Number.isSafeInteger(b.breakDamage) || b.breakDamage! < 0 || b.defIgnoreBps !== undefined && (!Number.isSafeInteger(b.defIgnoreBps) || b.defIgnoreBps < 0 || b.defIgnoreBps > 8000) || b.enemyWait !== undefined && (!Number.isInteger(b.enemyWait) || b.enemyWait < 0) || b.lifeStealBps !== undefined && (!Number.isSafeInteger(b.lifeStealBps) || b.lifeStealBps < 0 || b.lifeStealBps > 3000) || b.ailment !== undefined && !['AIL_01_POISON', 'AIL_02_BURN', 'AIL_03_BLEED', 'AIL_04_PARALYSIS', 'AIL_05_FREEZE', 'AIL_06_CURSE'].includes(b.ailment) || b.guaranteedCrit !== undefined && typeof b.guaranteedCrit !== 'boolean' || b.guaranteedAilment !== undefined && typeof b.guaranteedAilment !== 'boolean') errors.push(`Invalid boss soul burst F${row.floor}`);
    }
    return { passed: errors.length === 0, errors, skeletons: expected.length, fixedBosses: masters.floors.length };
  }
}
