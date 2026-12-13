import { hasNecromanceHeroSkillsLv10To13 } from './NecromanceExecutionRules.js';
/** Shared, versioned execution coefficients; no UI/MCP calculation copies. */
export const necromanceCombatTuning = {
  guardPowerScale: 10, supportPowerScale: 2, bindDelay: 12, interruptImmunityCounts: 48,
  heavyPowerBps: 20000, windupCounts: 36, poisonPowerBps: 400, poisonOpportunities: 3,
  enemySpRecovery: 6, learnedMinimumLevel: 2,
} as const;
/** Battle Redesign Stage 1 combat rules (isolated from legacy necromanceCombatTuning). */
export const necromanceBattleRedesignStage1Rules = {
  guardAbsorbCapBps: 7000,
  guardAbsorbCapHeavyBps: 5000,
  intentCrushCap: 2,
  intentWeakenHitThreshold: 3,
  intentBindDelayCounts: 12,
} as const;
/** Boss anti-passive rules: Plan A guard fatigue, Plan B boss escalation, Plan C mixed normal attacks. */
export const necromanceBossAntiPassiveRules = {
  guardFatigue: {
    maxStage: 3,
    heavyCapStepBps: 1000,
    heavyCapMinBps: 2000,
    normalCapStepBps: 1000,
    normalCapMinBps: 4000,
    recoverCountsWithoutGuard: 72,
    recoverHitsRequired: 3,
  },
  escalation: {
    startAtTelegraphs: 5,
    stepTelegraphs: 2,
    maxStage: 3,
    attackBonusBpsPerStage: 1500,
    windupReductionCountsPerStage: 6,
    minWindupCounts: 10,
    uncrushableFromStage: 3,
  },
  defaultBossActionPattern: ['HEAVY', 'HEAVY', 'ATTACK'] as readonly ('HEAVY' | 'ATTACK')[],
} as const;
export function necromanceGuardFatigueCapBps(damageKind: 'PHYSICAL' | 'MAGIC' | 'HEAVY' | 'HEX', stage: number): number {
  const cfg = necromanceBossAntiPassiveRules.guardFatigue;
  const clamped = Math.max(0, Math.min(cfg.maxStage, Math.floor(stage)));
  if (damageKind === 'HEAVY') {
    return Math.max(cfg.heavyCapMinBps, necromanceBattleRedesignStage1Rules.guardAbsorbCapHeavyBps - clamped * cfg.heavyCapStepBps);
  }
  return Math.max(cfg.normalCapMinBps, necromanceBattleRedesignStage1Rules.guardAbsorbCapBps - clamped * cfg.normalCapStepBps);
}
export function necromanceBossEscalationStage(telegraphCount: number): number {
  const cfg = necromanceBossAntiPassiveRules.escalation;
  if (telegraphCount < cfg.startAtTelegraphs) return 0;
  return Math.min(cfg.maxStage, 1 + Math.floor((telegraphCount - cfg.startAtTelegraphs) / cfg.stepTelegraphs));
}
export function necromanceBossEscalationNextThreshold(stage: number): number | null {
  const cfg = necromanceBossAntiPassiveRules.escalation;
  if (stage >= cfg.maxStage) return null;
  if (stage <= 0) return cfg.startAtTelegraphs;
  return cfg.startAtTelegraphs + stage * cfg.stepTelegraphs;
}
export function necromanceBossEscalationEffects(stage: number): {
  readonly stage: number;
  readonly attackMultBps: number;
  readonly windupReductionCounts: number;
  readonly uncrushable: boolean;
} {
  const cfg = necromanceBossAntiPassiveRules.escalation;
  const clamped = Math.max(0, Math.min(cfg.maxStage, Math.floor(stage)));
  return {
    stage: clamped,
    attackMultBps: 10000 + clamped * cfg.attackBonusBpsPerStage,
    windupReductionCounts: clamped * cfg.windupReductionCountsPerStage,
    uncrushable: clamped >= cfg.uncrushableFromStage,
  };
}
export function necromanceBossEscalationWindup(baseWindup: number, stage: number): number {
  const cfg = necromanceBossAntiPassiveRules.escalation;
  const { windupReductionCounts } = necromanceBossEscalationEffects(stage);
  return Math.max(Math.min(baseWindup, cfg.minWindupCounts), baseWindup - windupReductionCounts);
}
export interface AutonomyView {
  actorId: string; speciesAbility: string; policy: 'ASSAULT' | 'GUARD' | 'DISRUPT'; sp: number;
  abilityCost: number; enemyId: string; intentTargetId: string | null; interruptible: boolean;
  targetAlreadyGuarded: boolean;
}
export function chooseNecromanceAutonomy(v: AutonomyView) {
  if (v.sp >= v.abilityCost) {
    if (v.policy === 'GUARD' && ['NRA_CARAPACE', 'NRA_AEGIS'].includes(v.speciesAbility) && v.intentTargetId && !v.targetAlreadyGuarded)
      return { abilityId: v.speciesAbility, targetId: v.intentTargetId, reason: 'PROTECT_VISIBLE_INTENT', fallbackReason: null };
    if (v.policy === 'DISRUPT' && ['NRA_DISRUPT', 'NRA_ADHERE'].includes(v.speciesAbility) && v.interruptible)
      return { abilityId: v.speciesAbility, targetId: v.enemyId, reason: 'INTERRUPT_VISIBLE_PREPARATION', fallbackReason: null };
    if (v.policy === 'ASSAULT' && ['NRA_PURSUIT', 'NRA_BONE_STRIKE'].includes(v.speciesAbility))
      return { abilityId: v.speciesAbility, targetId: v.enemyId, reason: 'SPECIES_PURSUIT', fallbackReason: null };
  }
  return { abilityId: 'NRA_UNDEAD_ATTACK', targetId: v.enemyId, reason: 'LEGAL_BASIC_ATTACK',
    fallbackReason: v.sp < v.abilityCost ? 'INSUFFICIENT_OWN_SP' : 'NO_EFFECTIVE_POLICY_ACTION' };
}

export const necromanceUndeadTacticsRules = {
  maxRows: 4,
  conditions: {
    ALWAYS: 'いつも',
    INTENT: '予兆が出ているとき',
    ALLY_TARGETED: '予兆の狙いが味方のとき',
    ALLY_HALF_HP: '味方のHPが半分以下のとき',
    SELF_HALF_HP: '自分のHPが半分以下のとき',
  },
  biases: { LIST: 'リスト通り', OFFENSE: '攻め寄せ', DEFENSE: '守り寄せ' },
  options: {
    NRA_UNDEAD_GUARD: { group: 'DEFENSE', conditions: ['ALWAYS', 'SELF_HALF_HP'], description: '防護・小。物理防御をもとに、自分を護る。' },
    NRA_PURSUIT: { group: 'OFFENSE', conditions: ['ALWAYS'], description: '威力・中。物理攻撃をもとに、敵に追撃する。' },
    NRA_BONE_STRIKE: { group: 'OFFENSE', conditions: ['ALWAYS'], description: '威力・大。物理攻撃をもとに、敵を強打する。' },
    NRA_DISRUPT: { group: 'SUPPORT', conditions: ['ALWAYS', 'INTENT'], description: '妨害。器用さをもとに、敵の予兆を乱す。' },
    NRA_ADHERE: { group: 'SUPPORT', conditions: ['ALWAYS', 'INTENT'], description: '拘束。器用さをもとに、敵の行動を遅らせる。' },
    NRA_CARAPACE: { group: 'DEFENSE', conditions: ['ALWAYS', 'ALLY_TARGETED', 'ALLY_HALF_HP'], description: '防護・中。物理防御をもとに、味方一人を護る。' },
    NRA_AEGIS: { group: 'DEFENSE', conditions: ['ALWAYS', 'ALLY_TARGETED', 'ALLY_HALF_HP'], description: '防護・大。物理防御をもとに、味方一人を護る。' },
  },
  presetConditions: { OFFENSE: 'ALWAYS', SUPPORT: 'INTENT', DEFENSE: 'ALLY_TARGETED' },
} as const;

export type NecromanceTacticCondition = keyof typeof necromanceUndeadTacticsRules.conditions;
export type NecromanceTacticBias = keyof typeof necromanceUndeadTacticsRules.biases;
export type NecromanceTacticRow = { abilityId: string; condition: NecromanceTacticCondition };

export function necromanceTacticOption(abilityId: string) {
  const options = necromanceUndeadTacticsRules.options;
  return Object.hasOwn(options, abilityId) ? options[abilityId as keyof typeof options] : undefined;
}

export function necromanceTacticPreset(abilityId: string): NecromanceTacticRow[] {
  const option = necromanceTacticOption(abilityId);
  return option ? [{ abilityId, condition: necromanceUndeadTacticsRules.presetConditions[option.group] }] : [];
}

/** Battle Redesign Stage 2 Part 1: protagonist level-derived skills, free loadout slots, and presentation rules. */
export const necromanceSkillRefreshRules = {
  alwaysAvailable: ['NRA_HERO_ATTACK'] as readonly string[],
  initialEquipped: ['NRA_BIND'] as readonly string[],
  learnSchedule: [
    { level: 1, abilityId: 'NRA_HERO_ATTACK', alwaysAvailable: true },
    { level: 1, abilityId: 'NRA_BIND', alwaysAvailable: false },
    { level: 2, abilityId: 'NRA_HERO_BREAK', alwaysAvailable: false },
    { level: 2, abilityId: 'NRA_DOMINION', alwaysAvailable: false },
    { level: 3, abilityId: 'NRA_HERO_GUARD', alwaysAvailable: false },
    { level: 3, abilityId: 'NRA_WARD', alwaysAvailable: false },
    { level: 4, abilityId: 'NRA_WEAPON_APPLICATION', alwaysAvailable: false },
    { level: 5, abilityId: 'NRA_BINDING', alwaysAvailable: false },
    { level: 7, abilityId: 'NRA_RESONANCE', alwaysAvailable: false },
  ],
  slotSchedule: [
    { minLevel: 1, slots: 2 },
    { minLevel: 3, slots: 3 },
    { minLevel: 6, slots: 4 },
  ],
  potencyTiers: {
    standard: { smallMaxBps: 11000, mediumMaxBps: 14000, largeMinBps: 14500 },
    guard: { mediumMaxBps: 5500 },
    effectPrefixes: {
      DAMAGE: '威力',
      GUARD: '護り',
      BIND: '拘束',
      SUPPORT: '支援',
      INTERRUPT: '妨害',
    },
  },
  speedTiers: {
    fastMaxWait: 14,
    normalMaxWait: 16,
    labels: { fast: '速い', normal: 'ふつう', slow: '遅い' },
  },
  basisLabels: {
    bare: {
      attack: '攻撃をもとに',
      dexterity: '器用さをもとに',
      guard: '防御をもとに味方を護る',
    },
    equipped: {
      physicalAttack: '物理攻撃をもとに',
      magicAttack: '術攻撃をもとに',
      dexterity: '器用さをもとに',
      physicalGuard: '物理防御をもとに味方を護る',
      magicGuard: '術防御をもとに味方を護る',
    },
  },
} as const;

const heroSkillsLv10To13Schedule = [
  { level: 10, abilityId: 'NRA_COUNTER_ORDER', alwaysAvailable: false },
  { level: 13, abilityId: 'NRA_TRIUMPH_ORDER', alwaysAvailable: false },
] as const;

export function necromanceSkillLearnSchedule(rulesetVersion?: string) {
  return rulesetVersion && hasNecromanceHeroSkillsLv10To13(rulesetVersion)
    ? [...necromanceSkillRefreshRules.learnSchedule, ...heroSkillsLv10To13Schedule]
    : necromanceSkillRefreshRules.learnSchedule;
}

export function necromanceLearnedAbilitiesForLevel(heroLevel: number, rulesetVersion?: string): string[] {
  return necromanceSkillLearnSchedule(rulesetVersion)
    .filter(entry => entry.level <= heroLevel)
    .map(entry => entry.abilityId);
}

export function necromanceEquippableAbilitiesForLevel(heroLevel: number, rulesetVersion?: string): string[] {
  return necromanceSkillLearnSchedule(rulesetVersion)
    .filter(entry => !entry.alwaysAvailable && entry.level <= heroLevel)
    .map(entry => entry.abilityId);
}

export function necromanceSkillLearnLevel(abilityId: string, rulesetVersion?: string): number | null {
  return necromanceSkillLearnSchedule(rulesetVersion).find(entry => entry.abilityId === abilityId)?.level ?? null;
}

export function necromanceNextSkillUnlocks(heroLevel: number, rulesetVersion?: string): { level: number; abilityIds: string[] } | null {
  const upcoming = necromanceSkillLearnSchedule(rulesetVersion).filter(entry => !entry.alwaysAvailable && entry.level > heroLevel);
  if (!upcoming.length) return null;
  const nextLevel = Math.min(...upcoming.map(entry => entry.level));
  return {
    level: nextLevel,
    abilityIds: upcoming.filter(entry => entry.level === nextLevel).map(entry => entry.abilityId),
  };
}

export function necromanceNewlyLearnedSkills(beforeLevel: number, afterLevel: number, rulesetVersion?: string): string[] {
  if (afterLevel <= beforeLevel) return [];
  return necromanceSkillLearnSchedule(rulesetVersion)
    .filter(entry => !entry.alwaysAvailable && entry.level > beforeLevel && entry.level <= afterLevel)
    .map(entry => entry.abilityId);
}

export function necromanceInterruptDelay(baseCounts: number, potencyBps: number): number {
  return Math.floor(baseCounts * potencyBps / 10000);
}

export function necromanceSkillSlotLimit(heroLevel: number): number {
  let slots: number = necromanceSkillRefreshRules.slotSchedule[0].slots;
  for (const entry of necromanceSkillRefreshRules.slotSchedule) {
    if (heroLevel >= entry.minLevel) slots = entry.slots;
  }
  return slots;
}

export function necromanceNextSkillSlotUnlock(heroLevel: number): { minLevel: number; slots: number } | null {
  const next = necromanceSkillRefreshRules.slotSchedule.find(entry => entry.minLevel > heroLevel);
  return next ? { minLevel: next.minLevel, slots: next.slots } : null;
}

export function necromancePotencyTierLabel(
  effect: keyof typeof necromanceSkillRefreshRules.potencyTiers.effectPrefixes,
  potencyBps: number,
): string {
  const { standard, guard, effectPrefixes } = necromanceSkillRefreshRules.potencyTiers;
  const prefix = effectPrefixes[effect];
  if (effect === 'GUARD') {
    return `${prefix} ${potencyBps <= guard.mediumMaxBps ? '中' : '大'}`;
  }
  const tier = potencyBps <= standard.smallMaxBps ? '小' : potencyBps >= standard.largeMinBps ? '大' : '中';
  return `${prefix} ${tier}`;
}

export function necromanceSpeedLabel(nextWait: number): string {
  const { fastMaxWait, normalMaxWait, labels } = necromanceSkillRefreshRules.speedTiers;
  if (nextWait <= fastMaxWait) return labels.fast;
  if (nextWait <= normalMaxWait) return labels.normal;
  return labels.slow;
}

export function necromanceSkillBasisLabel(
  ability: { id: string; effect: 'DAMAGE' | 'GUARD' | 'BIND' | 'SUPPORT' | 'INTERRUPT' },
  equipActive: boolean,
): string {
  const { bare, equipped } = necromanceSkillRefreshRules.basisLabels;
  if (!equipActive) {
    if (ability.effect === 'GUARD') return bare.guard;
    if (ability.effect === 'BIND' || ability.effect === 'SUPPORT' || ability.effect === 'INTERRUPT') return bare.dexterity;
    return bare.attack;
  }
  if (ability.effect === 'GUARD') return ability.id === 'NRA_WARD' ? equipped.magicGuard : equipped.physicalGuard;
  if (ability.effect === 'BIND' || ability.effect === 'SUPPORT' || ability.effect === 'INTERRUPT') return equipped.dexterity;
  return ability.id === 'NRA_RESONANCE' ? equipped.magicAttack : equipped.physicalAttack;
}
