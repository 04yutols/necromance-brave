import { CardinalBossRules, AuraOpcodes, BossAttackSpec } from './CardinalBossRules.js';
import { applyBossBehaviorProfile } from './CardinalCombatBalance.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { config, tier1 } from '../data/masters.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { CardinalProgressionRules } from '../scaling/CardinalProgressionRules.js';
import { getFloorContext } from './BiomeCatalog.js';
import { CardinalSoulRules, SoulBurst } from './CardinalSoulRules.js';
export type EnemyRank = 'NORMAL' | 'ELITE' | 'SUB_BOSS' | 'FLOOR_BOSS';
export type CombatRule = 'RULE_A_SEAL_CORE' | 'RULE_B_PART_BREAK' | 'RULE_C_VIP_RESCUE' | 'RULE_D_TREASURE_HUNT' | 'RULE_E_MIRROR_DUEL';
export const COMBAT_RULES: readonly CombatRule[] = ['RULE_A_SEAL_CORE', 'RULE_B_PART_BREAK', 'RULE_C_VIP_RESCUE', 'RULE_D_TREASURE_HUNT', 'RULE_E_MIRROR_DUEL'];
export interface BehaviorNode {
  id: string; name: string; weight: number; damageMult: number; baseDelay: number; postDelay: number;
  targetRule: 'HATE' | 'SNIPE_DELAY' | 'ALL' | 'FRONT'; isTelegraphedSkill: boolean; telegraphCounts: number;
  requiredPartId?:string; execution?: BossAttackSpec;
  cooldown: number; phase: 1 | 2; sealMilestone?: 'M02_SUB_BOSS'; ailment?: string; ailmentChance?: number; additionalAilments?: { id: string; chance: number }[];
}
export interface SoulItem {
  id: string; monsterId: string; name: string; floor: number; rank: number;
  grade: 'COMMON_SOUL' | 'ELITE_SOUL' | 'BOSS_UNIQUE_SOUL'; element: 'FIRE' | 'ICE' | 'BOLT' | 'DARK';
  passive: string; effectMultiplier: number; craftCategory: string;
  skeleton?: string; rulesetVersion?: string;
  burst: SoulBurst;
}
export interface MonsterDef {
  id: string; name: string; floor: number; rank: EnemyRank; skeleton: string; ai: string;
  row?: 'FRONT'|'BACK';
  campaignCombat?:{rulesetVersion:string;difficulty:'STANDARD'|'MILESTONE';kind:'NORMAL'|'BOUNDARY'|'CHAPTER'};
  reachableCombat?:{rulesetVersion:string;openingPartyWaitCounts?:number;damageBps:number;waitBps:number;openingBreakResistanceCounts:number;normalWeightBps:number;frontPressureWeight:number;gimmickWeightBps:number;frontPressureDamageBps:number};
  playerLike?:boolean; evasionBps?:number; encounterKind?: 'TRAP_MIMIC' | 'RARE_RABBIT' | 'GOLDEN_BUG' | 'RED_MIRROR'; mutationId?: string; xpReward?: number; progressionRulesetVersion?: string;
  hp: number; atk: number; def: number; agi: number; maxBreak: number; weakPhysical: string; resistPhysical: string;
  weakElement: string; element: SoulItem['element']; behaviorNodes: BehaviorNode[];
  environmentalAura?: { id: string; name: string; effect: string; sealMilestone: string; opcodes?: AuraOpcodes };
  phase2Concept: string; soul: SoulItem; soulDropRate: number;
}
export interface SkeletonSelection { fieldMobs: string[]; subDungeonMob: string; labyrinthMob: string; eliteA: string; eliteB: string; subBoss: string; floorBoss: string }
export interface FloorEcosystemBundle { floor: number; context: ReturnType<typeof getFloorContext>; monsters: MonsterDef[]; souls: SoulItem[] }
export class CardinalMonsterAndSoulGenerator {
  public static generateFloorEcosystem(floor: number, masterSeed: number, selected?: SkeletonSelection): FloorEcosystemBundle {
    const context = getFloorContext(floor);
    const fixed = tier1.floors.find(f => f.floor === floor);
    if (selected && selected.fieldMobs.length !== 2) throw new Error('Exactly two field mobs required');
    const codes = selected ? [...selected.fieldMobs, selected.subDungeonMob, selected.labyrinthMob, selected.eliteA, selected.eliteB, selected.subBoss, selected.floorBoss] : [];
    const monsters = Array.from({ length: 8 }, (_, slot): MonsterDef => {
      const rng = new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed, floor, slot));
      const skeleton = codes[slot] ? config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === codes[slot]) : rng.pick(config.monsterAndSoulGenerator.speciesSkeletons);
      if (!skeleton) throw new Error(`Unknown skeleton: ${codes[slot]}`);
      const rank: EnemyRank = slot < 4 ? 'NORMAL' : slot < 6 ? 'ELITE' : slot === 6 ? 'SUB_BOSS' : 'FLOOR_BOSS';
      const mutation = rank === 'ELITE' ? rng.pick(config.monsterAndSoulGenerator.eliteMutationPrefixes) : undefined;
      const mods = mutation as { hpBonus?: number; atkBonus?: number; agiBonus?: number; defBonus?: number; elementOverride?: SoulItem['element'] } | undefined;
      const id = `ENEMY_F${String(floor).padStart(3, '0')}_${slot}`;
      const isBoss = rank === 'FLOOR_BOSS';
      const element = mods?.elementOverride ?? context.element;
      const name = isBoss && fixed ? fixed.floorBoss.name : rank === 'SUB_BOSS' && fixed ? fixed.subBoss.name : `${mutation?.nameJa ?? context.theme}${skeleton.nameJa}`;
      const nodes: BehaviorNode[] = [
        { id: `${id}_NORMAL`, name: '連撃', weight: 55, damageMult: 1, baseDelay: 12, postDelay: 0, targetRule: skeleton.ai === 'AI_01_ASSASSIN' ? 'SNIPE_DELAY' : 'HATE', isTelegraphedSkill: false, telegraphCounts: 0, cooldown: 0, phase: 1 },
        { id: `${id}_HEAVY`, name: '崩撃', weight: 30, damageMult: 2.7, baseDelay: 14, postDelay: 28, targetRule: 'HATE', isTelegraphedSkill: true, telegraphCounts: 6, cooldown: 24, phase: 1 },
        { id: `${id}_ULT`, name: fixed && isBoss ? fixed.floorBoss.phase2Ultimate.name : '深淵の咆哮', weight: 15, damageMult: 4.2, baseDelay: 18, postDelay: 45, targetRule: 'ALL', isTelegraphedSkill: true, telegraphCounts: 8, cooldown: 40, phase: 2 }
      ];
      if (skeleton.ai === 'AI_03_HEXER') nodes[0].ailment = element === 'ICE' ? 'AIL_05_FREEZE' : element === 'BOLT' ? 'AIL_04_PARALYSIS' : 'AIL_01_POISON';
      if (isBoss) nodes.push({ ...nodes[1], id: `${id}_GIMMICK`, name: context.gimmick.name, weight: 20, sealMilestone: 'M02_SUB_BOSS', ailment: 'AIL_01_POISON' });
      if (isBoss) applyBossBehaviorProfile(floor, nodes);
      if (isBoss && fixed) {
        nodes[0].name = fixed.floorBoss.phase1Skills[0]; nodes[1].name = fixed.floorBoss.phase1Skills[2].replace(/\(.*\)/, '');
        nodes[1].telegraphCounts = Math.max(6, Math.min(8, Number(/予兆(\d+)c/.exec(fixed.floorBoss.phase1Skills[2])?.[1] ?? 6)));
        const phase1 = { ...structuredClone(nodes[0]), id: `${id}_PHASE1`, name: fixed.floorBoss.phase1Skills[1], weight: nodes[0].weight * .25 }; nodes[0].weight *= .75; nodes.push(phase1);
        nodes[2].telegraphCounts = fixed.floorBoss.phase2Ultimate.telegraphCounts;
        nodes[2].execution = structuredClone(fixed.floorBoss.phase2Ultimate.execution) as BossAttackSpec;
        nodes[2].targetRule = nodes[2].execution.targetRule;
      }
      const scaling = context.scaling;
      const soul: SoulItem = { id: `SOUL_${id}`, monsterId: id, name: `${name}の魂`, floor, rank: 1,
        grade: isBoss ? 'BOSS_UNIQUE_SOUL' : rank === 'NORMAL' ? 'COMMON_SOUL' : 'ELITE_SOUL', element,
        passive: skeleton.soulPassive, effectMultiplier: 1, craftCategory: skeleton.craftCategory, skeleton: skeleton.code, rulesetVersion: CardinalSoulRules.version,
        burst: { spCost: 40, damageMult: 2.4 + 0.01 * floor, element } };
      if (fixed && isBoss) soul.name = fixed.floorBoss.bossUniqueSoul.name;
      soul.burst = CardinalSoulRules.resolve(soul).burst;
      return { id, name, floor, rank, mutationId: mutation?.prefixId, xpReward: CardinalProgressionRules.enemyXp(floor, rank), progressionRulesetVersion: CardinalProgressionRules.version, skeleton: skeleton.code, ai: rank === 'SUB_BOSS' || isBoss ? 'AI_04_GUARDIAN' : skeleton.ai,
        hp: isBoss ? scaling.floorBossHp : rank === 'SUB_BOSS' ? scaling.subBossHp : Math.floor(scaling.enemyBaseHp * skeleton.hpMod * (rank === 'ELITE' ? 2.4 : 1) * (1 + (mods?.hpBonus ?? 0))),
        atk: CardinalFloorScaler.getEnemyAtk(floor, rank, skeleton.atkMod, mods?.atkBonus ?? 0, isBoss ? fixed?.floorBoss.attackScale : undefined),
        def: CardinalFloorScaler.getEnemyDef(floor, rank, skeleton.defMod, mods?.defBonus ?? 0, isBoss ? fixed?.floorBoss.def : undefined),
        agi: CardinalFloorScaler.getEnemyAgi(floor, skeleton.agiMod, mods?.agiBonus ?? 0),
        maxBreak: isBoss ? fixed?.floorBoss.maxBreak ?? 130 : rank === 'SUB_BOSS' ? 130 : rank === 'ELITE' ? 100 : 60,
        weakPhysical: isBoss && fixed ? fixed.floorBoss.weakPhysical : skeleton.weakPhys, resistPhysical: skeleton.resistPhys,
        weakElement: isBoss && fixed ? fixed.floorBoss.weakElement : element === 'ICE' ? 'FIRE' : 'ICE', element,
        behaviorNodes: nodes, environmentalAura: isBoss ? { ...context.gimmick, opcodes: CardinalBossRules.aura(floor) } : undefined,
        phase2Concept: fixed && isBoss ? fixed.floorBoss.phase2Transition : '武装変形', soul, soulDropRate: rank === 'NORMAL' ? 0.12 : rank === 'ELITE' ? 0.35 : 1 };
    });
    return { floor, context, monsters, souls: monsters.map(m => m.soul) };
  }
}
