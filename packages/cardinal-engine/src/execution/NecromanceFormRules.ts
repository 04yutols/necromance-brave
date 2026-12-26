import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { NecromanceRules as F, necromanceFail, necromanceInteger } from '../necromance/NecromanceRules.js';
import type { NecromanceAbility, NecromanceFormState, NecromanceGrowth } from '../necromance/NecromanceTypes.js';
import {
  allRegisteredDemonFormJobSkills,
  demonFormInterruptForVersion,
  demonFormJobSkillsForVersion,
  demonFormStage1ForVersion,
  necromanceResolveWedgeSkillPower,
  wedgeRedesignForVersion,
} from './regions/editions.js';
import type {
  DemonFormInterruptTurnOrderMode,
  DemonFormInterruptWindowTrigger,
  DemonFormJobSkillEntry,
} from './regions/editions.js';

export const necromanceFormTuning = { bindingCounts: 48, releasedStrikePowerBps: 12000 } as const;
export const NECROMANCE_FORM_LEARNING_AUDIT_SCENARIO = 'COOPERATION_LEARNED';

export interface ResolvedNecromanceFormTuning {
  readonly opportunities: number;
  readonly recoveryNormalActions: number;
  readonly activationSp: number;
  readonly strikeBreakBonusBps: number;
}

// Provisional P0 trial policy: activation SP, opportunities, and recovery counts
// stay inherited from the current edition via necromanceFormTuningForVersion without hardcoding.
export interface ResolvedNecromanceFormInterruptPolicy {
  readonly enabled: boolean;
  readonly turnOrderMode: DemonFormInterruptTurnOrderMode;
  readonly windowTriggers: readonly DemonFormInterruptWindowTrigger[];
}

export function necromanceFormInterruptPolicyForVersion(version?: string): ResolvedNecromanceFormInterruptPolicy {
  const cfg = version ? demonFormInterruptForVersion(version) : undefined;
  if (!cfg?.enabled) {
    return {
      enabled: false,
      turnOrderMode: 'BORROW_NEXT_HERO_TURN',
      windowTriggers: [],
    };
  }
  return {
    enabled: true,
    turnOrderMode: cfg.turnOrderMode,
    windowTriggers: [...cfg.windowTriggers],
  };
}

export interface ResolvedDemonFormJobSkillCatalog {
  readonly provisionalTag: string | null;
  readonly sharedOmenDelayCap: number;
  readonly skills: readonly DemonFormJobSkillEntry[];
  readonly byJobId: Readonly<Record<string, readonly DemonFormJobSkillEntry[]>>;
  readonly byAbilityId: Readonly<Record<string, DemonFormJobSkillEntry>>;
}

const allDemonFormJobSkillsById = new Map<string, DemonFormJobSkillEntry>(
  allRegisteredDemonFormJobSkills().map(skill => [skill.abilityId, skill]),
);

export function necromanceDemonFormJobSkillsForVersion(version?: string): ResolvedDemonFormJobSkillCatalog {
  const cfg = version ? demonFormJobSkillsForVersion(version) : undefined;
  if (!cfg) {
    return {
      provisionalTag: null,
      sharedOmenDelayCap: 0,
      skills: [],
      byJobId: {},
      byAbilityId: {},
    };
  }
  const byJobId: Record<string, DemonFormJobSkillEntry[]> = {};
  const byAbilityId: Record<string, DemonFormJobSkillEntry> = {};
  for (const skill of cfg.skills) {
    (byJobId[skill.jobId] ??= []).push(skill);
    byAbilityId[skill.abilityId] = skill;
  }
  return {
    provisionalTag: cfg.provisionalTag,
    sharedOmenDelayCap: cfg.sharedOmenDelayCap,
    skills: cfg.skills,
    byJobId,
    byAbilityId,
  };
}

export function necromanceDemonFormJobSkillsForJob(version: string | undefined, jobId: string): readonly DemonFormJobSkillEntry[] {
  return necromanceDemonFormJobSkillsForVersion(version).byJobId[jobId] ?? [];
}

export function necromanceDemonFormJobAbilityIdsForJob(version: string | undefined, jobId: string): readonly string[] {
  return necromanceDemonFormJobSkillsForJob(version, jobId).map(skill => skill.abilityId);
}

export function necromanceDemonFormJobSkillSpec(version: string | undefined, abilityId: string): DemonFormJobSkillEntry | undefined {
  return necromanceDemonFormJobSkillsForVersion(version).byAbilityId[abilityId];
}

export function necromanceDemonFormJobSkillSpecAny(abilityId: string): DemonFormJobSkillEntry | undefined {
  return allDemonFormJobSkillsById.get(abilityId);
}

export function necromanceDemonFormJobSkillToAbility(spec: DemonFormJobSkillEntry): NecromanceAbility {
  return {
    id: spec.abilityId,
    source: 'DEMON_FORM',
    user: 'PROTAGONIST',
    target: spec.target,
    effect: spec.effect,
    spCost: spec.spCost,
    nextWait: spec.nextWait,
    potencyBps: spec.potencyBps,
    duration: spec.durationOpportunities > 0
      ? { unit: 'ACTOR_OPPORTUNITY', owner: 'USER', opportunities: spec.durationOpportunities, expiresAt: 'FUTURE_OPPORTUNITY_START' }
      : { unit: 'ACTION_RESOLUTION' },
    requiredCore: null,
    requiredForm: 'ACTIVE',
    preparationSource: null,
  };
}

export function resolveNecromanceAbility(abilityId: string, version?: string): NecromanceAbility {
  const jobSpec = version !== undefined
    ? necromanceDemonFormJobSkillSpec(version, abilityId)
    : necromanceDemonFormJobSkillSpecAny(abilityId);
  if (jobSpec) return necromanceDemonFormJobSkillToAbility(jobSpec);
  const ability = F.ability(abilityId);
  const wr = version !== undefined ? wedgeRedesignForVersion(version) : undefined;
  if (wr && (ability.effect === 'BIND' || ability.effect === 'INTERRUPT')) {
    const { delayPowerBps, gaugePowerBps } = necromanceResolveWedgeSkillPower(ability.id, ability.potencyBps, wr);
    return { ...ability, delayPowerBps, gaugePowerBps };
  }
  return ability;
}

export function calculateNecromanceAbilityForVersion(
  abilityId: string,
  growth: { hero: NecromanceGrowth; necromancy: NecromanceGrowth },
  depth: number,
  version?: string,
  undead?: { speciesId: string; level: number },
) {
  const jobSpec = version !== undefined
    ? necromanceDemonFormJobSkillSpec(version, abilityId)
    : necromanceDemonFormJobSkillSpecAny(abilityId);
  if (!jobSpec) return F.calculateAbility(abilityId, growth, depth, undead);
  F.assertGrowth(growth.hero, 'growth.hero');
  F.assertGrowth(growth.necromancy, 'growth.necromancy');
  CardinalFloorScaler.assertFloor(depth);
  const ability = necromanceDemonFormJobSkillToAbility(jobSpec);
  const sourceLevel = growth.hero.level;
  const basis = F.heroStats(sourceLevel, depth);
  const basisStat = ability.effect === 'GUARD' ? 'def' : ability.effect === 'BIND' || ability.effect === 'SUPPORT' ? 'dex' : 'atk';
  return {
    ...ability,
    resourceOwner: ability.user,
    sourceLevel,
    basisStat,
    rawPower: Math.floor(basis[basisStat] * ability.potencyBps / 10000),
  };
}

export function necromanceFormTuningForVersion(version?: string): ResolvedNecromanceFormTuning {
  const base = F.snapshot().tuning.form;
  const stage1 = version ? demonFormStage1ForVersion(version) : undefined;
  return {
    opportunities: stage1?.opportunities ?? base.opportunities,
    recoveryNormalActions: stage1?.recoveryNormalActions ?? base.recoveryNormalActions,
    activationSp: base.activationSp,
    strikeBreakBonusBps: stage1?.strikeBreakBonusBps ?? 0,
  };
}

export function validateNecromanceFormStateForVersion(value: NecromanceFormState, version?: string): NecromanceFormState {
  const tuning = necromanceFormTuningForVersion(version);
  const shape: Record<NecromanceFormState['kind'], string[]> = {
    UNLEARNED: ['kind'],
    PREPARING: ['kind', 'periodId', 'heroActionId', 'necromancyActionId'],
    READY: ['kind', 'periodId', 'heroActionId', 'necromancyActionId'],
    ACTIVE: ['kind', 'activationResultId', 'remainingOpportunities'],
    RECOVERING: ['kind', 'remainingNormalActions'],
  };
  if (!value || !Object.hasOwn(shape, value.kind) || Object.keys(value).sort().join(',') !== [...shape[value.kind]].sort().join(',')) {
    necromanceFail('INVALID_FORM', 'form', 'FORM-01', 'Unknown or inconsistent form state');
  }
  const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(v);
  if ((value.kind === 'PREPARING' || value.kind === 'READY') &&
      (!id(value.periodId) ||
       ![value.heroActionId, value.necromancyActionId].every(v => v === null && value.kind === 'PREPARING' || id(v)) ||
       value.heroActionId !== null && value.heroActionId === value.necromancyActionId ||
       value.kind === 'PREPARING' && value.heroActionId !== null && value.necromancyActionId !== null)) {
    necromanceFail('INVALID_FORM', 'form', 'FORM-01', 'Preparation requires different result sources in one period');
  }
  if (value.kind === 'ACTIVE') {
    if (!id(value.activationResultId)) necromanceFail('INVALID_FORM', 'form.activationResultId', 'FORM-02', 'Activation result required');
    necromanceInteger(value.remainingOpportunities, 1, tuning.opportunities, 'form.remainingOpportunities');
  }
  if (value.kind === 'RECOVERING') {
    necromanceInteger(value.remainingNormalActions, 1, tuning.recoveryNormalActions, 'form.remainingNormalActions');
  }
  return structuredClone(value);
}
