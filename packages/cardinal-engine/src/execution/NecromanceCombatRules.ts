import { allRegisteredDemonFormJobSkills, demonFormJobSkillsForVersion, depthGrowthForVersion, necromanceDeriveWedgeSkillPower, necromanceResolveWedgeSkillPower } from './regions/editions.js';
import type { BossFrenzyConfig, BossFrenzyOverride, BossFrenzyStage, WedgeRedesignEdition } from './regions/editions.js';
import { executionTuning, hasFuneralProcession, hasNecromanceHeroSkillsLv10To13, hasNecromanceHeroSkillsLv17To20 } from './NecromanceExecutionRules.js';
import { hasNecromanceBossBreak } from '../world/NecromanceWorldRules.js';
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
/** Boss Break Redesign rules: damage-based break gauge on boss telegraphs, tight defensive guard attenuation (no gauge advance), and non-proportional DEX-scaled bind nudge. */
export const necromanceBossBreakRules = {
  thresholdMaxHpBps: 518,
  bindGaugeRatioBps: 0,
  bindGaugeDexScaleBps: 10000,
  bindDelayBaseCounts: 8,
  bindDelayDexBonusMax: 4,
  guardAbsorbCapBps: 3000,
  guardAbsorbCapHeavyBps: 2000,
  guardPowerScale: 6,
  soulAegisDefBonusBps: 500,
  openingBossEncounterIds: [
    'NBO_ENCOUNTER_GUARDIAN',
    'NBO_ENCOUNTER_SLUICE_BOSS',
    'NBO_ENCOUNTER_GUARDHOUSE_BOSS',
    'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS',
    'ENC_BARRACKS_BOSS',
    'ENC_OSSUARY_BOSS',
    'ENC_EXECUTION_HALL_BOSS',
  ] as readonly string[],
} as const;
/** Break Weak-Point rules (Depth 3+ edition): stopping a boss telegraph opens a 1-action weak point for the next ally action. */
export const necromanceBreakWeakPointRules = {
  defaultDamageBonusBps: 5000,
  depth3DefaultDamageBonusBps: 50000,
} as const;
export function necromanceApplyBreakWeakPointDamage(damage: number, damageBonusBps: number): number {
  if (damageBonusBps <= 0) return damage;
  return Math.max(1, Math.floor(damage * (10000 + damageBonusBps) / 10000));
}
/** Depth 3 F-plan rules: decision-indexed telegraph/direct action pattern and configurable direct-attack power scaling. */
export const necromanceBossBreakFRules = {
  defaultActionPattern: ['HEAVY', 'ATTACK'] as readonly ('HEAVY' | 'ATTACK')[],
  patternPresets: {
    balanced: ['HEAVY', 'ATTACK'] as readonly ('HEAVY' | 'ATTACK')[],
    heavyLeaning: ['HEAVY', 'HEAVY', 'ATTACK'] as readonly ('HEAVY' | 'ATTACK')[],
    directLeaning: ['HEAVY', 'ATTACK', 'ATTACK'] as readonly ('HEAVY' | 'ATTACK')[],
  },
  defaultDirectAttackPowerBps: 10000,
  minDirectAttackPowerBps: 1,
  defaultFrenzy: {
    triggerHeroTurns: 47,
    stageIntervalHeroTurns: 3,
    minWindupCounts: 4,
    stages: [
      {
        directAttackPowerBonusBps: 5000,
        actionPattern: ['HEAVY', 'ATTACK', 'ATTACK'] as readonly ('HEAVY' | 'ATTACK')[],
        windupReductionCounts: 8,
        enemyWaitScaleBps: 5000,
        tickDamageBps: 100,
        breakThresholdScaleBps: 20000,
        bindDelayScaleBps: 0,
      },
      {
        directAttackPowerBonusBps: 10000,
        actionPattern: ['ATTACK', 'ATTACK', 'HEAVY'] as readonly ('HEAVY' | 'ATTACK')[],
        windupReductionCounts: 12,
        enemyWaitScaleBps: 3333,
        tickDamageBps: 200,
        breakThresholdScaleBps: 20000,
        bindDelayScaleBps: 0,
      },
      {
        directAttackPowerBonusBps: 15000,
        actionPattern: ['ATTACK', 'ATTACK', 'ATTACK', 'HEAVY'] as readonly ('HEAVY' | 'ATTACK')[],
        windupReductionCounts: 16,
        enemyWaitScaleBps: 2500,
        tickDamageBps: 400,
        breakThresholdScaleBps: 20000,
        bindDelayScaleBps: 0,
      },
    ],
  } satisfies BossFrenzyConfig,
} as const;
export function necromanceApplyDirectAttackPower(enemyAtk: number, powerBps: number): number {
  if (powerBps === 10000) return enemyAtk;
  return Math.max(1, Math.floor(enemyAtk * powerBps / 10000));
}
export function resolveNecromanceBossFrenzyConfig(
  base: BossFrenzyConfig | undefined,
  ...overrides: readonly (BossFrenzyOverride | undefined)[]
): BossFrenzyConfig | undefined {
  let current: BossFrenzyConfig | undefined = base;
  for (const ov of overrides) {
    if (!ov) continue;
    const fallback = current ?? necromanceBossBreakFRules.defaultFrenzy;
    current = {
      triggerHeroTurns: ov.triggerHeroTurns ?? fallback.triggerHeroTurns,
      stageIntervalHeroTurns: ov.stageIntervalHeroTurns ?? fallback.stageIntervalHeroTurns,
      minWindupCounts: ov.minWindupCounts ?? fallback.minWindupCounts,
      stages: ov.stages ?? fallback.stages,
    };
  }
  return current;
}
export function necromanceBossFrenzyStage(heroTurns: number, config: BossFrenzyConfig | undefined): number {
  if (!config || config.triggerHeroTurns <= 0 || config.stages.length === 0 || heroTurns < config.triggerHeroTurns) {
    return 0;
  }
  if (config.stageIntervalHeroTurns <= 0) return 1;
  return Math.min(config.stages.length, 1 + Math.floor((heroTurns - config.triggerHeroTurns) / config.stageIntervalHeroTurns));
}
export function necromanceBossFrenzyDirectPowerBps(baseDirectPowerBps: number, stage: BossFrenzyStage | undefined): number {
  if (!stage || stage.directAttackPowerBonusBps <= 0) return baseDirectPowerBps;
  return Math.max(1, Math.floor(baseDirectPowerBps * (10000 + stage.directAttackPowerBonusBps) / 10000));
}
export function necromanceBossFrenzyWindupCounts(baseWindup: number, stage: BossFrenzyStage | undefined, minWindupCounts: number): number {
  if (!stage || stage.windupReductionCounts <= 0) return baseWindup;
  return Math.max(Math.max(1, minWindupCounts), baseWindup - stage.windupReductionCounts);
}
export function necromanceBossFrenzyEnemyWait(
  baseWait: number,
  stage: BossFrenzyStage | undefined,
  minimumWait = executionTuning.minimumWait,
): number {
  const scale = stage?.enemyWaitScaleBps;
  if (scale === undefined || scale <= 0 || scale === 10000) return baseWait;
  return Math.max(minimumWait, Math.floor(baseWait * scale / 10000));
}
export function necromanceBossFrenzyCompressRemainingWait(
  remainingCounts: number,
  stage: BossFrenzyStage | undefined,
): number {
  const scale = stage?.enemyWaitScaleBps;
  if (remainingCounts <= 0 || scale === undefined || scale <= 0 || scale === 10000) return remainingCounts;
  return Math.max(1, Math.floor(remainingCounts * scale / 10000));
}
export function necromanceBossFrenzyTickDamage(
  maxHp: number,
  stage: BossFrenzyStage | undefined,
): number {
  const bps = stage?.tickDamageBps;
  if (bps === undefined || bps <= 0 || maxHp <= 0) return 0;
  return Math.max(1, Math.floor(maxHp * bps / 10000));
}
export function necromanceBossFrenzyBreakThreshold(
  baseThreshold: number,
  stage: BossFrenzyStage | undefined,
): number {
  const scale = stage?.breakThresholdScaleBps;
  if (scale === undefined || scale <= 0 || scale === 10000) return baseThreshold;
  return Math.max(1, Math.floor(baseThreshold * scale / 10000));
}
export function necromanceBossFrenzyBindDelay(
  baseDelay: number,
  stage: BossFrenzyStage | undefined,
): number {
  const scale = stage?.bindDelayScaleBps;
  if (scale === undefined || scale === 10000) return baseDelay;
  if (scale <= 0) return 0;
  return Math.floor(baseDelay * scale / 10000);
}
export type NecromanceBreakGaugeStage = 'LOW' | 'HALF' | 'NEAR' | 'BROKEN';
export function necromanceBossBreakThreshold(bossMaxHp: number, thresholdMaxHpBps?: number): number {
  const bps = thresholdMaxHpBps ?? necromanceBossBreakRules.thresholdMaxHpBps;
  return Math.max(1, Math.floor(bossMaxHp * bps / 10000));
}
export function necromanceBindBreakGaugeAdvance(
  threshold: number,
  potencyBps: number,
  bindGaugeRatioBps?: number,
  actorDex = 0,
  bindGaugeDexScaleBps?: number,
): number {
  const ratio = bindGaugeRatioBps ?? necromanceBossBreakRules.bindGaugeRatioBps;
  const dexScale = bindGaugeDexScaleBps ?? necromanceBossBreakRules.bindGaugeDexScaleBps;
  const proportional = ratio > 0 ? Math.max(1, Math.floor(threshold * ratio * potencyBps / (10000 * 10000))) : 0;
  const dexBased = dexScale > 0 && actorDex > 0
    ? Math.max(1, Math.floor(actorDex * dexScale * potencyBps / (10000 * 10000)))
    : 0;
  return proportional + dexBased;
}
export function necromanceBossBreakBindDelay(
  potencyBps: number,
  interruptDex: number,
  targetPoise: number,
  supportBonus = 0,
  baseCounts?: number,
): number {
  const base = baseCounts ?? necromanceBossBreakRules.bindDelayBaseCounts;
  const dexBonus = Math.min(
    necromanceBossBreakRules.bindDelayDexBonusMax,
    Math.floor(interruptDex / Math.max(10, targetPoise) * 4),
  );
  return necromanceInterruptDelay(base, potencyBps) + dexBonus + supportBonus;
}

export type NecromanceOmenDisruptionBlockedReason =
  | 'OMEN_ALREADY_BROKEN'
  | 'OMEN_DISRUPTION_USED'
  | 'INTERRUPT_IMMUNE'
  | 'OMEN_REQUIRED'
  | 'FRENZY_DELAY_BLOCKED'
  | 'DISRUPTION_NO_EFFECT';

export interface NecromanceOmenDisruptionInput {
  readonly abilityId: string;
  readonly effect: 'BIND' | 'INTERRUPT';
  readonly potencyBps: number;
  readonly delayPowerBps?: number;
  readonly gaugePowerBps?: number;
  readonly isEclipseWedge: boolean;
  readonly jobBindOverride?: {
    readonly maxDelayWindupRatioBps: number;
    readonly maxDelayCounts: number;
    readonly gaugeRatioBps: number;
  };
  // Job BIND that may be cast with no active (unbroken) omen as a plain
  // magic attack: no enemy delay and no break-gauge shave in that case.
  readonly nonOmenDamage?: boolean;
  readonly count: number;
  readonly interruptImmuneUntil: number;
  readonly targetNextAt: number;
  readonly interruptDex: number;
  readonly actorDex: number;
  readonly targetPoise: number;
  readonly supportBonus: number;
  readonly hasBossBreak: boolean;
  readonly bindDelayBaseCounts?: number;
  readonly bindGaugeRatioBps?: number;
  readonly bindGaugeDexScaleBps?: number;
  readonly firstEncounterSpecial?: boolean;
  readonly frenzyStage?: BossFrenzyStage;
  readonly intent: {
    readonly omenId?: string;
    readonly resolveAt: number;
    readonly initialWindup?: number;
    readonly initialBreakThreshold?: number;
    readonly breakGauge?: number;
    readonly breakThreshold?: number;
    readonly broken?: boolean;
    readonly disruptionUsed?: boolean;
  } | null;
  readonly usedOmenDisruptions: number;
  readonly wedgeRedesign: WedgeRedesignEdition;
}

export interface NecromanceOmenDisruptionResult {
  readonly allowed: boolean;
  readonly blockedReason: NecromanceOmenDisruptionBlockedReason | null;
  readonly delayCandidate: number;
  readonly delayApplied: number;
  readonly gaugeCandidate: number;
  readonly gaugeApplied: number;
  readonly consumesOmenDisruption: boolean;
  readonly isNonOmenDelay: boolean;
  readonly nonOmenDamage: boolean;
  readonly frenzyDelayBlocked: boolean;
  readonly delayPowerBps: number;
  readonly gaugePowerBps: number;
}

/**
 * Single authoritative Rules/Runtime API for wedge/disruption delay and break-gauge math.
 * Covers normal BIND/INTERRUPT (hero, undead, reserved directive) and Eclipse Wedge uniformly.
 */
export function evaluateNecromanceOmenDisruption(
  input: NecromanceOmenDisruptionInput,
): NecromanceOmenDisruptionResult {
  const { wedgeRedesign, intent, count, interruptImmuneUntil, frenzyStage } = input;
  const isJobOmenBind = input.isEclipseWedge || Boolean(input.jobBindOverride);
  const resolvedPower = isJobOmenBind
    ? { delayPowerBps: input.potencyBps, gaugePowerBps: input.potencyBps }
    : (input.delayPowerBps !== undefined && input.gaugePowerBps !== undefined)
      ? { delayPowerBps: input.delayPowerBps, gaugePowerBps: input.gaugePowerBps }
      : necromanceResolveWedgeSkillPower(input.abilityId, input.potencyBps, wedgeRedesign);
  const frenzyDelayBlocked = Boolean(frenzyStage?.bindDelayScaleBps !== undefined && frenzyStage.bindDelayScaleBps <= 0);
  const blocked = (reason: NecromanceOmenDisruptionBlockedReason): NecromanceOmenDisruptionResult => ({
    allowed: false,
    blockedReason: reason,
    delayCandidate: 0,
    delayApplied: 0,
    gaugeCandidate: 0,
    gaugeApplied: 0,
    consumesOmenDisruption: false,
    isNonOmenDelay: false,
    nonOmenDamage: false,
    frenzyDelayBlocked,
    delayPowerBps: resolvedPower.delayPowerBps,
    gaugePowerBps: resolvedPower.gaugePowerBps,
  });

  const nonOmenDamageCast = (): NecromanceOmenDisruptionResult => ({
    allowed: true,
    blockedReason: null,
    delayCandidate: 0,
    delayApplied: 0,
    gaugeCandidate: 0,
    gaugeApplied: 0,
    consumesOmenDisruption: false,
    isNonOmenDelay: false,
    nonOmenDamage: true,
    frenzyDelayBlocked,
    delayPowerBps: resolvedPower.delayPowerBps,
    gaugePowerBps: resolvedPower.gaugePowerBps,
  });

  if (intent !== null) {
    // A broken omen is already resolved, so a non-omen-damage job BIND may
    // be cast as a plain magic attack instead of being blocked.
    if (intent.broken) return input.nonOmenDamage ? nonOmenDamageCast() : blocked('OMEN_ALREADY_BROKEN');
    if (intent.disruptionUsed || input.usedOmenDisruptions >= wedgeRedesign.sharedOmenDisruptionCap) {
      return blocked('OMEN_DISRUPTION_USED');
    }
    if (count < interruptImmuneUntil) return blocked('INTERRUPT_IMMUNE');

    const initialW = Math.max(0, intent.initialWindup ?? Math.max(0, intent.resolveAt - count));
    const initialG = intent.initialBreakThreshold ?? intent.breakThreshold ?? 0;
    const remainingGauge = intent.breakThreshold !== undefined
      ? Math.max(0, intent.breakThreshold - (intent.breakGauge ?? 0))
      : 0;

    let delayCandidate: number;
    let delayApplied: number;
    let gaugeCandidate: number;
    let gaugeApplied: number;

    if (isJobOmenBind) {
      const ew = input.jobBindOverride ?? wedgeRedesign.eclipseWedge;
      delayCandidate = Math.max(0, necromanceBossFrenzyBindDelay(ew.maxDelayCounts, frenzyStage));
      const windupCap = Math.floor(initialW * ew.maxDelayWindupRatioBps / 10000);
      delayApplied = Math.max(0, Math.min(delayCandidate, windupCap, ew.maxDelayCounts));
      gaugeCandidate = initialG > 0 ? Math.floor(initialG * ew.gaugeRatioBps / 10000) : 0;
      gaugeApplied = Math.max(0, Math.min(gaugeCandidate, remainingGauge));
    } else {
      const nw = wedgeRedesign.normalWedge;
      const rawDelay = necromanceBossBreakBindDelay(
        resolvedPower.delayPowerBps,
        input.interruptDex,
        input.targetPoise,
        input.supportBonus,
        input.bindDelayBaseCounts,
      );
      delayCandidate = Math.max(0, necromanceBossFrenzyBindDelay(rawDelay, frenzyStage));
      const windupCap = Math.floor(initialW * nw.maxDelayWindupRatioBps / 10000);
      delayApplied = Math.max(0, Math.min(delayCandidate, windupCap, nw.maxDelayCounts));
      if (input.hasBossBreak && initialG > 0 && remainingGauge > 0) {
        gaugeCandidate = necromanceBindBreakGaugeAdvance(
          initialG,
          resolvedPower.gaugePowerBps,
          input.bindGaugeRatioBps,
          input.actorDex,
          input.bindGaugeDexScaleBps,
        );
        if (input.firstEncounterSpecial) {
          gaugeApplied = Math.max(0, Math.min(gaugeCandidate, remainingGauge));
        } else {
          const gaugeCap = Math.floor(initialG * nw.maxGaugeRatioBps / 10000);
          gaugeApplied = Math.max(0, Math.min(gaugeCandidate, gaugeCap, remainingGauge));
        }
      } else {
        gaugeCandidate = 0;
        gaugeApplied = 0;
      }
    }

    if (delayApplied <= 0 && gaugeApplied <= 0) {
      return blocked(frenzyDelayBlocked ? 'FRENZY_DELAY_BLOCKED' : 'DISRUPTION_NO_EFFECT');
    }

    return {
      allowed: true,
      blockedReason: null,
      delayCandidate,
      delayApplied,
      gaugeCandidate,
      gaugeApplied,
      consumesOmenDisruption: true,
      isNonOmenDelay: false,
      nonOmenDamage: false,
      frenzyDelayBlocked,
      delayPowerBps: resolvedPower.delayPowerBps,
      gaugePowerBps: resolvedPower.gaugePowerBps,
    };
  }

  // Non-omen case (intent === null):
  // Job-specific omen binds (Eclipse Wedge / Chrono Chains) and pure INTERRUPT require an active omen,
  // unless the job BIND is explicitly castable outside an omen as a magic attack.
  if (isJobOmenBind && input.nonOmenDamage) {
    return nonOmenDamageCast();
  }
  if (isJobOmenBind || input.effect === 'INTERRUPT') {
    return blocked('OMEN_REQUIRED');
  }
  if (count < interruptImmuneUntil) return blocked('INTERRUPT_IMMUNE');

  const nw = wedgeRedesign.normalWedge;
  const rawDelay = necromanceBossBreakBindDelay(
    resolvedPower.delayPowerBps,
    input.interruptDex,
    input.targetPoise,
    input.supportBonus,
    input.bindDelayBaseCounts,
  );
  const delayCandidate = Math.max(0, necromanceBossFrenzyBindDelay(rawDelay, frenzyStage));
  const boundedDelay = Math.max(0, Math.min(delayCandidate, nw.maxDelayCounts));
  const nextAt = Math.max(input.targetNextAt, count + boundedDelay);
  const actualShift = Math.max(0, nextAt - input.targetNextAt);
  if (actualShift <= 0) {
    return blocked(frenzyDelayBlocked ? 'FRENZY_DELAY_BLOCKED' : 'DISRUPTION_NO_EFFECT');
  }
  return {
    allowed: true,
    blockedReason: null,
    delayCandidate,
    delayApplied: actualShift,
    gaugeCandidate: 0,
    gaugeApplied: 0,
    consumesOmenDisruption: false,
    isNonOmenDelay: true,
    nonOmenDamage: false,
    frenzyDelayBlocked,
    delayPowerBps: resolvedPower.delayPowerBps,
    gaugePowerBps: resolvedPower.gaugePowerBps,
  };
}
export function necromanceBreakGaugeStage(current: number, threshold: number): NecromanceBreakGaugeStage {
  if (threshold <= 0 || current >= threshold) return 'BROKEN';
  if (current * 4 >= threshold * 3) return 'NEAR';
  if (current * 2 >= threshold) return 'HALF';
  return 'LOW';
}
export function necromanceBreakGaugeStageLabel(stage: NecromanceBreakGaugeStage): string {
  switch (stage) {
    case 'BROKEN': return '大技を止めた';
    case 'NEAR': return 'あと少しで止まる';
    case 'HALF': return '半分以上削った';
    case 'LOW': return '攻撃で削って止める';
  }
}
export function necromanceEffectiveAbilityTarget(
  ability: { effect: string; target: string },
  _rulesetVersion?: string,
): string {
  return ability.target;
}
const bossBreakAbilityDescriptions: Readonly<Record<string, string>> = {
  NRA_HERO_GUARD: '物理防御をもとに味方一体を護り、削りきれない大技の被害を少し抑える（ブレイクゲージは削れない）。',
  NRA_WARD: '術防御をもとに味方一体へ防護を置き、削りきれない大技の被害を少し抑える（ブレイクゲージは削れない）。',
  NRA_UNDEAD_GUARD: '物理防御をもとに自分への攻撃に備え、被ダメージを少し抑える（ブレイクゲージは削れない）。',
  NRA_CARAPACE: '甲殻型の死霊が物理防御をもとに味方一体を護り、被ダメージを少し抑える（ブレイクゲージは削れない）。',
  NRA_AEGIS: '重装鎧の死霊が物理防御をもとに味方一体を護り、被ダメージを少し抑える（ブレイクゲージは削れない）。',
  NRA_DEMON_GUARD: '魔神化した主人公が味方一体へ有限の防護を置き、被ダメージを少し抑える（ブレイクゲージは削れない）。',
  NRA_BIND: '術式の楔で敵の着弾を遅らせ、器用さに応じてボスの予兆ゲージを少し削る。',
  NRA_BINDING: '呪縛の重楔で敵の着弾を遅らせ、器用さに応じてボスの予兆ゲージを少し削る。',
  NRA_COUNTER_ORDER: '敵の予兆の着弾を遅らせ、器用さに応じてボスの予兆ゲージを少し削る。',
  NRA_DISRUPT: '浮遊霊型の死霊が敵の着弾を遅らせ、器用さに応じてボスの予兆ゲージを少し削る。',
  NRA_ADHERE: '粘体型の死霊が敵の着弾を遅らせ、器用さに応じてボスの予兆ゲージを少し削る。',
};
export function necromanceAbilityDescriptionOverride(abilityId: string, rulesetVersion?: string): string | undefined {
  if (!rulesetVersion || !hasNecromanceBossBreak(rulesetVersion)) return undefined;
  return Object.hasOwn(bossBreakAbilityDescriptions, abilityId) ? bossBreakAbilityDescriptions[abilityId] : undefined;
}
const bossBreakTacticDescriptions: Readonly<Record<string, string>> = {
  NRA_UNDEAD_GUARD: '防護・小。物理防御をもとに自分を護り、被ダメージを少し抑える。',
  NRA_CARAPACE: '防護・中。物理防御をもとに味方一人を護り、被ダメージを少し抑える。',
  NRA_AEGIS: '防護・大。物理防御をもとに味方一人を護り、被ダメージを少し抑える。',
  NRA_DISRUPT: '妨害。器用さをもとに敵の着弾を遅らせ、ボスのブレイクゲージを少し削る。',
  NRA_ADHERE: '拘束。器用さをもとに敵の着弾を遅らせ、ボスのブレイクゲージを少し削る。',
};
export function necromanceTacticOptionForVersion(abilityId: string, rulesetVersion?: string) {
  const option = necromanceTacticOption(abilityId);
  if (!option) return undefined;
  if (rulesetVersion && hasNecromanceBossBreak(rulesetVersion) && Object.hasOwn(bossBreakTacticDescriptions, abilityId)) {
    return { ...option, description: bossBreakTacticDescriptions[abilityId] };
  }
  return option;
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
  if (rulesetVersion && hasNecromanceHeroSkillsLv17To20(rulesetVersion)) {
    return [
      ...necromanceSkillRefreshRules.learnSchedule,
      ...heroSkillsLv10To13Schedule,
      { level: 17, abilityId: 'NRA_FOUNDRY_WEDGE', alwaysAvailable: false },
      { level: 20, abilityId: 'NRA_FOUNDRY_AEGIS', alwaysAvailable: false },
      ...(hasFuneralProcession(rulesetVersion) ? [
        { level: 24, abilityId: 'NRA_FUNERAL_ORDER', alwaysAvailable: false },
        { level: 27, abilityId: 'NRA_EMBER_WEDGE', alwaysAvailable: false },
      ] : []),
      ...depthGrowthForVersion(rulesetVersion).flatMap(growth =>
        growth.skills.map(skill => ({ ...skill, alwaysAvailable: false }))),
    ];
  }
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
  _rulesetVersion?: string,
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
  rulesetVersion?: string,
): string {
  const { bare, equipped } = necromanceSkillRefreshRules.basisLabels;
  if (!equipActive) {
    if (ability.effect === 'GUARD') return bare.guard;
    if (ability.effect === 'BIND' || ability.effect === 'SUPPORT' || ability.effect === 'INTERRUPT') return bare.dexterity;
    return bare.attack;
  }
  const jobSpec = (rulesetVersion ? demonFormJobSkillsForVersion(rulesetVersion)?.skills.find(s => s.abilityId === ability.id) : undefined)
    ?? allRegisteredDemonFormJobSkills().find(s => s.abilityId === ability.id);
  if (ability.effect === 'GUARD') {
    if (jobSpec) return jobSpec.damageKind === 'MAGIC' ? equipped.magicGuard : equipped.physicalGuard;
    return ability.id === 'NRA_WARD' ? equipped.magicGuard : equipped.physicalGuard;
  }
  if (ability.effect === 'BIND' || ability.effect === 'SUPPORT' || ability.effect === 'INTERRUPT') return equipped.dexterity;
  if (jobSpec) return jobSpec.damageKind === 'MAGIC' ? equipped.magicAttack : equipped.physicalAttack;
  return ability.id === 'NRA_RESONANCE' ? equipped.magicAttack : equipped.physicalAttack;
}
