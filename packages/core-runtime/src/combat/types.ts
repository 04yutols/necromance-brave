import type { SynthesizedTier2Authority, TelemetryUnique } from '@necromance/cardinal-engine';
import { PrimaryStatKey, WeaponCategory, MonsterDef, BehaviorNode, SoulEffects, SoulBurst, CardinalFloorScaler, MealGrade, EquipmentEffects } from '@necromance/cardinal-engine';
import type { TrapConditions } from './TrapConditionManager.js';
export type Stats = Record<PrimaryStatKey, number>;
export type Role = 'PLAYER' | 'DPS' | 'TANK' | 'HEAL';
export type TacticsStance = 'FOCUS_ASSAULT' | 'HATE_DIVERT' | 'DEFENSE_HEAL' | 'ACTIVE_SWITCH';
export const STANCES: readonly TacticsStance[] = ['FOCUS_ASSAULT', 'HATE_DIVERT', 'DEFENSE_HEAL', 'ACTIVE_SWITCH'];
export type AilmentType = 'AIL_01_POISON' | 'AIL_02_BURN' | 'AIL_03_BLEED' | 'AIL_04_PARALYSIS' | 'AIL_05_FREEZE' | 'AIL_06_CURSE';
export interface Ailment { stacks: number; remaining: number; sourceAtk: number; tickProgress: number }
export interface Buff { groupId: string; skillUid: string; potency: number; remaining: number; bucket: 'B' | 'C'; stat: 'ATK' | 'DEF' | 'WAIT' | 'AGI' | 'EVA' | 'RES'; turns?: number; appliedAction?: number; stackable: boolean }
export interface CombatActor {
  id: string; name: string; role: Role | 'ENEMY'; level: number; stats: Stats;
  hp: number; maxHp: number; sp: number; maxSp: number; atk: number; def: number;
  damageImmune?:boolean; environmentWard?:boolean;
  tier1RulesetVersion?: string; tier1Skills?: TelemetryUnique[]; tier1Windows?: Record<string,number>; tier1Front?:boolean;
  skillMasteryRulesetVersion?:string; skillMastery?:Record<string,number>;
  skillPolicy?: 'MASTER'|'LEGACY';
  nextBaseDelayMultiplier?: number; nextPostDelayMultiplier?: number; superArmorRemaining?: number; shieldHp?: number; shieldRemaining?: number; enhancedCurse?: boolean;
  castDamageTakenMultiplier?: number;
  authority?: SynthesizedTier2Authority; authorityParryRemaining?:number; authorityOpening?:boolean; signatures?: NonNullable<CombatActor['signature']>[];
  signatureCharge?: boolean;
  signature?: 'COUNTER_BREAKER' | 'GALE_CHAIN' | 'TECTONIC_CRUSH';
  soulBurst?: SoulBurst;
  experience?: number; progressionRulesetVersion?: string;
  trapConditions?: TrapConditions;
  mealGrade?: MealGrade;
  equipmentEffects?: EquipmentEffects; equipmentRulesetVersion?: string;
  baseStats?: Stats; soulEffects?: SoulEffects; soulRulesetVersion?: string;
  weaponType: WeaponCategory; physicalAttr: string; element: string; proficiency: number; totalWT: number;
  waitCount: number; activePostDelay: number; hate: number; parryRemaining: number; provokeRemaining: number;
  guardRemaining: number; buffs: Buff[]; ailments: Partial<Record<AilmentType, Ailment>>;
  resistance: Partial<Record<AilmentType, { bonus: number; remaining: number }>>;
  potions: { hp: number; cleanse: number }; damageTaken: number;
}
export interface RuntimeEnemy extends CombatActor { definition: MonsterDef; breakGauge: number; maxBreak: number; breakRemaining: number; breakRecoveryRemaining: number; openingBreakResistanceRemaining?:number; phase2: boolean; charging?: BehaviorNode; cooldowns: Record<string, number>; turns: number }
export function deriveStats(level: number, stats: Stats) {
  return { charAtk: Math.floor(stats.STR * 2.5), maxHp: 250 + level * 35 + stats.VIT * 18, charDef: Math.floor(stats.VIT * 1.8),
    speedFactor: 100 / (100 + stats.AGI * 0.6), evadeRate: Math.min(0.35, 0.05 + stats.AGI * 0.0008),
    hitRate: 0.95 + stats.DEX * 0.0015, critRate: Math.min(0.6, 0.05 + stats.DEX * 0.0012), breakBonus: 1 + Math.min(0.5, stats.STR * 0.002) };
}
export function createActor(id: string, role: Role, level: number, stats: Stats, weaponAtk: number, name: string = role): CombatActor {
  const d = deriveStats(level, stats);
  return { id, name, role, level, stats: { ...stats }, hp: d.maxHp, maxHp: d.maxHp, sp: 100, maxSp: 100, atk: d.charAtk + weaponAtk, def: d.charDef,
    weaponType: role === 'TANK' ? 'MACE_2H' : role === 'HEAL' ? 'DAGGER' : role === 'DPS' ? 'RAPIER' : 'SWORD_1H',
    physicalAttr: role === 'TANK' ? 'STRIKE' : role === 'PLAYER' ? 'SLASH' : 'PIERCE', element: 'NONE', proficiency: 0, totalWT: role === 'TANK' ? 14 : 7.5,
    waitCount: 0, activePostDelay: 0, hate: role === 'PLAYER' || role === 'TANK' ? 100 : 30, parryRemaining: 0, provokeRemaining: 0, guardRemaining: 0,
    buffs: [], ailments: {}, resistance: {}, potions: { hp: role === 'DPS' ? 3 : role === 'TANK' ? 4 : 6, cleanse: role === 'DPS' || role === 'TANK' ? 2 : 4 }, damageTaken: 0 };
}
export function createEnemy(definition: MonsterDef): RuntimeEnemy {
  const stats = { STR: CardinalFloorScaler.getEnemyBaseStat(definition.floor), VIT: CardinalFloorScaler.getEnemyBaseStat(definition.floor), AGI: definition.agi, DEX: CardinalFloorScaler.getEnemyBaseStat(definition.floor) };
  return { ...createActor(definition.id, 'PLAYER', definition.floor * 10, stats, 0, definition.name), role: 'ENEMY',
    hp: definition.hp, maxHp: definition.hp, atk: definition.atk, def: definition.def, element: definition.element,
    definition: structuredClone(definition), maxBreak: definition.maxBreak, breakGauge: 0, breakRemaining: 0, breakRecoveryRemaining: 0, phase2: false, cooldowns: {}, turns: 0 };
}

export function clearDuelState(actor:CombatActor){for(const key of ['definition','breakGauge','maxBreak','breakRemaining','breakRecoveryRemaining','openingBreakResistanceRemaining','phase2','cooldowns','turns'] as const)delete(actor as unknown as Record<string,unknown>)[key];}
