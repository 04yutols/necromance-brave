import { config } from '../data/masters.js';
import { CardinalFloorScaler as Scale } from '../scaling/CardinalFloorScaler.js';
import { CardinalMonsterAndSoulGenerator, MonsterDef } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { CardinalSoulRules } from '../ecosystem/CardinalSoulRules.js';
export const TRAP_EFFECTS = ['POISON', 'PARALYSIS', 'FREEZE', 'DARKNESS'] as const;
export type TrapEffect = typeof TRAP_EFFECTS[number];
export type ChestChoice = 'DISARM' | 'OPEN';
export type ChestOutcome = 'SUCCESS' | 'ENVIRONMENT' | 'MIMIC';
export class CardinalTrapRules {
  public static readonly version = config.trapRules.version;
  public static readonly rules = config.trapRules;
  public static dc(floor: number): number { Scale.assertFloor(floor); return this.rules.dcPerFloor * floor + this.rules.dcOffset; }
  public static disarmChance(floor: number, dex: number, agi: number): number {
    if (![dex, agi].every(v => Number.isFinite(v) && v >= 0)) throw new RangeError('Invalid trap disarm stats');
    return Math.max(this.rules.minDisarmChance, Math.min(this.rules.maxDisarmChance, this.rules.baseDisarmChance + (dex + agi * 0.5 - this.dc(floor)) * this.rules.statChanceFactor));
  }
  public static effect(floor: number): TrapEffect { return this.rules.tierEffects[Scale.getTier(floor) - 1] as TrapEffect; }
  public static resolve(floor: number, dex: number, agi: number, choice: ChestChoice, random: { nextFloat(): number }): ChestOutcome {
    if (choice !== 'DISARM' && choice !== 'OPEN') throw new Error('Unknown chest choice');
    const chance = this.disarmChance(floor, dex, agi);
    const draw = () => { const value = random.nextFloat(); if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Invalid chest random value'); return value; };
    if (choice === 'DISARM' && draw() < chance) return 'SUCCESS';
    return draw() < this.rules.mimicChanceOnFailure ? 'MIMIC' : 'ENVIRONMENT';
  }
  public static snapshot(floor: number) {
    return { rulesetVersion: this.version, floor, dc: this.dc(floor), effect: this.effect(floor), openingCounts: this.rules.openingCounts, mimicChanceOnFailure: this.rules.mimicChanceOnFailure };
  }
  public static generateMimic(floor: number, seed: number): MonsterDef {
    const skeleton = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === this.rules.mimic.skeleton)!;
    const mutation = config.monsterAndSoulGenerator.eliteMutationPrefixes.find(m => m.prefixId === this.rules.mimic.mutation)! as { hpBonus?: number; atkBonus?: number; defBonus?: number; agiBonus?: number; elementOverride?: 'FIRE' | 'ICE' | 'BOLT' | 'DARK' };
    const code = skeleton.code;
    const bundle = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, seed, { fieldMobs: [code, code], subDungeonMob: code, labyrinthMob: code, eliteA: code, eliteB: code, subBoss: code, floorBoss: code });
    const enemy = structuredClone(bundle.monsters[4]);
    enemy.id = `ENEMY_F${String(floor).padStart(3, '0')}_TRAP_MIMIC`; enemy.name = 'アビス・ミミック'; enemy.encounterKind = 'TRAP_MIMIC'; enemy.mutationId = this.rules.mimic.mutation;
    const rank = config.monsterAndSoulGenerator.rankMultipliers.ELITE;
    enemy.hp = Math.floor(Scale.getEnemyBaseHp(floor) * skeleton.hpMod * rank.hpMult * (1 + (mutation.hpBonus ?? 0)));
    enemy.atk = Scale.getEnemyAtk(floor, 'ELITE', skeleton.atkMod, mutation.atkBonus ?? 0);
    enemy.def = Scale.getEnemyDef(floor, 'ELITE', skeleton.defMod, mutation.defBonus ?? 0);
    enemy.agi = Scale.getEnemyAgi(floor, skeleton.agiMod, mutation.agiBonus ?? 0);
    enemy.maxBreak = this.rules.mimic.maxBreak; enemy.element = mutation.elementOverride ?? bundle.context.element;
    enemy.weakElement = enemy.element === 'ICE' ? 'FIRE' : 'ICE';
    enemy.phase2Concept = '擬態甲殻を開き、牙を広げる';
    // Reuse the existing elite behavior tree without changing weights, powers or telegraphs.
    enemy.behaviorNodes = enemy.behaviorNodes.map((node, i) => ({ ...node, id: `${enemy.id}_${i}` }));
    enemy.soul = { ...enemy.soul, id: `SOUL_${enemy.id}`, monsterId: enemy.id, name: 'アビス・ミミックの魂', element: enemy.element };
    enemy.soul.burst = CardinalSoulRules.resolve(enemy.soul).burst;
    return enemy;
  }
  public static validate(): void {
    const r = this.rules;
    if (r.version !== '1.0.0' || !Number.isSafeInteger(r.dcPerFloor) || r.dcPerFloor < 0 || !Number.isSafeInteger(r.dcOffset) || r.dcOffset < 0 || !Number.isSafeInteger(r.dcPerFloor * 100 + r.dcOffset)) throw new Error('Invalid trap DC rules');
    for (const value of [r.baseDisarmChance, r.statChanceFactor, r.minDisarmChance, r.maxDisarmChance, r.mimicChanceOnFailure, r.partyDamagePct, r.poisonHpPct, r.darknessAccuracyPenalty]) if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error('Invalid trap probability');
    if (r.minDisarmChance > r.maxDisarmChance || r.tierEffects.length !== 10 || r.tierEffects.some(e => !TRAP_EFFECTS.includes(e as TrapEffect))) throw new Error('Invalid trap effects');
    for (const value of [r.openingCounts, r.poisonPeriod, r.freezeWaitCounts, r.mimic.maxBreak, r.mimic.treasureMultiplier]) if (!Number.isSafeInteger(value) || value < 1) throw new Error('Invalid trap duration or reward');
    if (r.mimic.maxBreak <= config.monsterAndSoulGenerator.rankMultipliers.ELITE.maxBreak || r.mimic.treasureMultiplier !== 2 || r.freezeWaitCounts > r.openingCounts || r.poisonPeriod > r.openingCounts || !Number.isFinite(r.poisonHealingMultiplier) || r.poisonHealingMultiplier <= 0 || r.poisonHealingMultiplier > 1 || !Number.isFinite(r.paralysisPostMultiplier) || r.paralysisPostMultiplier < 1 || !config.monsterAndSoulGenerator.speciesSkeletons.some(s => s.code === r.mimic.skeleton) || !config.monsterAndSoulGenerator.eliteMutationPrefixes.some(m => m.prefixId === r.mimic.mutation)) throw new Error('Invalid mimic or trap mechanics');
  }
}
