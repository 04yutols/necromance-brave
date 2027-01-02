import definitions from './editions.json' with { type: 'json' };

export const regionBossBpsFields = ['bossHpBps', 'bossAttackBps', 'bossDefBps'] as const;

export interface DepthGrowthEdition {
  readonly depth: number;
  readonly levelCap: number;
  readonly equipmentSet: string;
  readonly skills: readonly { readonly level: number; readonly abilityId: string }[];
}

export interface BreakWeakPointEdition {
  readonly damageBonusBps: number;
}

export interface DemonFormStage1Edition {
  readonly opportunities: number;
  readonly recoveryNormalActions: number;
  readonly strikeBreakBonusBps: number;
}

// Provisional P0 trial settings (feature-gated since 1.70.0).
export type DemonFormInterruptTurnOrderMode = 'BORROW_NEXT_HERO_TURN';
export type DemonFormInterruptWindowTrigger = 'READY_BEFORE_AUTO' | 'OMEN_BEFORE_RESOLVE';

export interface DemonFormInterruptEdition {
  readonly enabled: boolean;
  readonly turnOrderMode: DemonFormInterruptTurnOrderMode;
  readonly windowTriggers: readonly DemonFormInterruptWindowTrigger[];
}

export type DemonFormJobSkillTarget = 'ENEMY' | 'SELF' | 'ALLY' | 'DEPLOYED_UNDEAD';
export type DemonFormJobSkillEffect = 'DAMAGE' | 'GUARD' | 'INTERRUPT' | 'BIND' | 'SUPPORT';
export type DemonFormJobSkillDamageKind = 'PHYSICAL' | 'MAGIC';

export interface DemonFormJobSkillEntry {
  readonly abilityId: string;
  readonly jobId: string;
  readonly name: string;
  readonly description: string;
  readonly shortDescription: string;
  readonly target: DemonFormJobSkillTarget;
  readonly effect: DemonFormJobSkillEffect;
  readonly damageKind: DemonFormJobSkillDamageKind;
  readonly spCost: number;
  readonly nextWait: number;
  readonly potencyBps: number;
  readonly breakBonusBps?: number;
  readonly followUpBonusBps?: number;
  readonly attackBonusBps?: number;
  readonly maxTargets?: number;
  readonly noRefreshOnRecast?: boolean;
  readonly delayCounts?: number;
  readonly maxDelaysPerOmen?: number;
  // BIND job skill that may also be cast outside an active omen as a plain
  // magic attack (no enemy delay, no break-gauge shave in that case).
  readonly nonOmenDamage?: boolean;
  readonly healBps?: number;
  readonly oneHitWard?: boolean;
  readonly omenWardReductionBps?: number;
  readonly partyWideWard?: boolean;
  readonly brokenTargetBonusBps?: number;
  readonly allUndeadAttackBonusBps?: number;
  readonly oathLinkBonusBps?: number;
  readonly delayWindupRatioBps?: number;
  readonly durationOpportunities: number;
  readonly maxStacks: number;
  readonly provisional: boolean;
}

export interface DemonFormJobSkillOverridesEdition {
  readonly provisionalTag?: string;
  readonly skills?: Readonly<Record<string, Partial<DemonFormJobSkillEntry>>>;
}

export interface DemonFormJobSkillsEdition {
  readonly provisionalTag: string;
  readonly sharedOmenDelayCap: number;
  readonly skills: readonly DemonFormJobSkillEntry[];
}

export interface WedgeRedesignNormalConfig {
  readonly delayGrowthRateBps: number;
  readonly delayBonusCapBps: number;
  readonly gaugeGrowthRateBps: number;
  readonly maxDelayWindupRatioBps: number;
  readonly maxDelayCounts: number;
  readonly maxGaugeRatioBps: number;
}

export interface WedgeRedesignEclipseConfig {
  readonly maxDelayWindupRatioBps: number;
  readonly maxDelayCounts: number;
  readonly gaugeRatioBps: number;
}

export interface WedgeRedesignSkillPower {
  readonly delayPowerBps: number;
  readonly gaugePowerBps: number;
}

export interface WedgeRedesignEdition {
  readonly candidateId: 'A' | 'B' | 'C';
  readonly label: string;
  readonly provisional: boolean;
  readonly sharedOmenDisruptionCap: number;
  readonly restoreSkipResolveAtOnBreak?: boolean;
  readonly normalWedge: WedgeRedesignNormalConfig;
  readonly eclipseWedge: WedgeRedesignEclipseConfig;
  readonly skillPowers: Readonly<Record<string, WedgeRedesignSkillPower>>;
}

export type BossActionKind = 'HEAVY' | 'ATTACK';

export interface BossFrenzyStage {
  readonly directAttackPowerBonusBps: number;
  readonly actionPattern: readonly BossActionKind[];
  readonly windupReductionCounts: number;
  readonly enemyWaitScaleBps?: number;
  readonly tickDamageBps?: number;
  readonly breakThresholdScaleBps?: number;
  readonly bindDelayScaleBps?: number;
}

export interface BossFrenzyConfig {
  readonly triggerHeroTurns: number;
  readonly stageIntervalHeroTurns: number;
  readonly minWindupCounts: number;
  readonly stages: readonly BossFrenzyStage[];
}

export type BossFrenzyOverride = Partial<BossFrenzyConfig>;

export interface BossBreakFEdition {
  readonly defaultActionPattern: readonly BossActionKind[];
  readonly defaultDirectAttackPowerBps: number;
  readonly decisionIndexedPattern: boolean;
  readonly frenzy?: BossFrenzyConfig;
  readonly bossActionPattern?: Readonly<Record<string, readonly BossActionKind[]>>;
  readonly bossDirectAttackPowerBps?: Readonly<Record<string, number>>;
  readonly bossFrenzy?: Readonly<Record<string, BossFrenzyOverride>>;
}

export const NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION = 'NB-SUPPLY-CONTACT-1.55.0';
export const NECROMANCE_CAMPAIGN_BREAK_WEAK_POINT_VERSION = 'NB-CAMPAIGN-ENTRY-1.59.0';
export const NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION = 'NB-EQUIPMENT-1.48.0';

export const NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION = 'NB-SUPPLY-CONTACT-1.56.0';
export const NECROMANCE_CAMPAIGN_DEPTH3_BREAK_F_VERSION = 'NB-CAMPAIGN-ENTRY-1.60.0';
export const NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION = 'NB-EQUIPMENT-1.49.0';

export const NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION = 'NB-SUPPLY-CONTACT-1.62.0';
export const NECROMANCE_CAMPAIGN_DEMON_FORM_STAGE1_VERSION = 'NB-CAMPAIGN-ENTRY-1.66.0';
export const NECROMANCE_EQUIPMENT_DEMON_FORM_STAGE1_VERSION = 'NB-EQUIPMENT-1.55.0';

export const NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION = 'NB-SUPPLY-CONTACT-1.70.0';
export const NECROMANCE_CAMPAIGN_DEMON_FORM_INTERRUPT_TRIAL_VERSION = 'NB-CAMPAIGN-ENTRY-1.74.0';
export const NECROMANCE_EQUIPMENT_DEMON_FORM_INTERRUPT_TRIAL_VERSION = 'NB-EQUIPMENT-1.63.0';

export const NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_A_VERSION = 'NB-SUPPLY-CONTACT-1.71.0';
export const NECROMANCE_CAMPAIGN_WEDGE_REDESIGN_CANDIDATE_A_VERSION = 'NB-CAMPAIGN-ENTRY-1.75.0';
export const NECROMANCE_EQUIPMENT_WEDGE_REDESIGN_CANDIDATE_A_VERSION = 'NB-EQUIPMENT-1.64.0';

export const NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION = 'NB-SUPPLY-CONTACT-1.72.0';
export const NECROMANCE_CAMPAIGN_WEDGE_REDESIGN_CANDIDATE_B_VERSION = 'NB-CAMPAIGN-ENTRY-1.76.0';
export const NECROMANCE_EQUIPMENT_WEDGE_REDESIGN_CANDIDATE_B_VERSION = 'NB-EQUIPMENT-1.65.0';

export const NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_C_VERSION = 'NB-SUPPLY-CONTACT-1.73.0';
export const NECROMANCE_CAMPAIGN_WEDGE_REDESIGN_CANDIDATE_C_VERSION = 'NB-CAMPAIGN-ENTRY-1.77.0';
export const NECROMANCE_EQUIPMENT_WEDGE_REDESIGN_CANDIDATE_C_VERSION = 'NB-EQUIPMENT-1.66.0';

export const NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION = 'NB-SUPPLY-CONTACT-1.74.0';
export const NECROMANCE_CAMPAIGN_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION = 'NB-CAMPAIGN-ENTRY-1.78.0';
export const NECROMANCE_EQUIPMENT_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION = 'NB-EQUIPMENT-1.67.0';

export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION = 'NB-SUPPLY-CONTACT-1.75.0';
export const NECROMANCE_CAMPAIGN_WEDGE_REDESIGN_STAGE2_BASE_VERSION = 'NB-CAMPAIGN-ENTRY-1.79.0';
export const NECROMANCE_EQUIPMENT_WEDGE_REDESIGN_STAGE2_BASE_VERSION = 'NB-EQUIPMENT-1.68.0';

export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_45_VERSION = 'NB-SUPPLY-CONTACT-1.76.0';
export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_65_VERSION = 'NB-SUPPLY-CONTACT-1.77.0';
export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_50_VERSION = 'NB-SUPPLY-CONTACT-1.78.0';
export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_90_VERSION = 'NB-SUPPLY-CONTACT-1.79.0';
export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_2X45_VERSION = 'NB-SUPPLY-CONTACT-1.80.0';
export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_20_VERSION = 'NB-SUPPLY-CONTACT-1.81.0';
export const NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_15_VERSION = 'NB-SUPPLY-CONTACT-1.82.0';

// Provisional PR C all-13-jobs trial & measurement edition (based on stage2_base = 1.75.0).
export const NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION = 'NB-SUPPLY-CONTACT-1.83.0';
export const NECROMANCE_CAMPAIGN_DEMON_FORM_ALL_JOBS_VERSION = 'NB-CAMPAIGN-ENTRY-1.87.0';
export const NECROMANCE_EQUIPMENT_DEMON_FORM_ALL_JOBS_VERSION = 'NB-EQUIPMENT-1.76.0';

// Fourth-tier jobs (6 jobs + 7 demon-form exclusive skills) edition.
export const NECROMANCE_OPENING_FOURTH_JOBS_VERSION = 'NB-SUPPLY-CONTACT-1.155.0';
export const NECROMANCE_CAMPAIGN_FOURTH_JOBS_VERSION = 'NB-CAMPAIGN-ENTRY-1.159.0';
export const NECROMANCE_EQUIPMENT_FOURTH_JOBS_VERSION = 'NB-EQUIPMENT-1.148.0';

export const NECROMANCE_WEDGE_REDESIGN_CANDIDATE_VERSIONS = {
  A: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_A_VERSION,
  B: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION,
  C: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_C_VERSION,
} as const;

export const NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS = {
  base: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION,
  healer_45: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_45_VERSION,
  healer_55: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION,
  healer_65: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_65_VERSION,
  marshal_50: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_50_VERSION,
  marshal_70: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION,
  marshal_90: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_90_VERSION,
  marshal_2x45: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_2X45_VERSION,
  breaker_25: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION,
  breaker_20: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_20_VERSION,
  breaker_15: NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_15_VERSION,
} as const;

type Edition = {
  readonly depthGrowth?: DepthGrowthEdition;
  readonly breakWeakPoint?: BreakWeakPointEdition;
  readonly bossBreakF?: BossBreakFEdition;
  readonly demonFormStage1?: DemonFormStage1Edition;
  readonly demonFormInterrupt?: DemonFormInterruptEdition;
  readonly demonFormAllJobs?: boolean;
  readonly fourthJobs?: boolean;
  readonly demonFormJobSkills?: DemonFormJobSkillsEdition;
  readonly demonFormJobSkillOverrides?: DemonFormJobSkillOverridesEdition;
  readonly wedgeRedesign?: WedgeRedesignEdition;
  readonly undeadAwakening?: boolean;
  readonly undeadGrowth?: { readonly capacity: number; readonly gap: number; readonly unlock: string };
  readonly regionId: string;
  readonly areaIds: readonly string[];
  readonly funeralProcession?: boolean;
  readonly checkpoint?: boolean;
  readonly equipmentInventory500?: boolean;
  readonly openingPreparation?: boolean;
  readonly openingClueGate?: boolean;
  readonly firstEncounter?: { readonly hpBps: number; readonly attackBps: number; readonly thresholdMaxHpBps: number; readonly bindGaugeRatioBps: number };
  readonly openingIntroPrologue?: boolean;
  readonly collapsedRoadGatePassThrough?: boolean;
  readonly openingShell?: { readonly encounterIds: readonly string[]; readonly closedReductionBps: number };
  readonly heroSkillsLv17To20?: boolean;
  readonly questIds?: readonly string[];
  readonly bossBalance?: Readonly<Partial<Record<string, Partial<Record<(typeof regionBossBpsFields)[number], number>>>>>;
  readonly balanceVersion: string;
  readonly versions: Readonly<Record<'supply' | 'campaign' | 'equipment', string>>;
  readonly parents: Readonly<Record<'supply' | 'campaign' | 'equipment', string>>;
};

export const regionEditions: readonly Edition[] = definitions.editions as readonly Edition[];
const isBossActionKind = (value: string): value is BossActionKind => value === 'HEAVY' || value === 'ATTACK';
for (const edition of regionEditions) {
  if (edition.bossBreakF) {
    if (!edition.bossBreakF.defaultActionPattern.length || !edition.bossBreakF.defaultActionPattern.every(isBossActionKind)) {
      throw new Error(`Invalid bossBreakF.defaultActionPattern in ${edition.versions.supply}`);
    }
    for (const [encId, pat] of Object.entries(edition.bossBreakF.bossActionPattern ?? {})) {
      if (!pat.length || !pat.every(isBossActionKind)) {
        throw new Error(`Invalid bossBreakF.bossActionPattern[${encId}] in ${edition.versions.supply}`);
      }
    }
    if (edition.bossBreakF.frenzy) {
      const f = edition.bossBreakF.frenzy;
      if (!Number.isInteger(f.triggerHeroTurns) || f.triggerHeroTurns < 0 ||
          !Number.isInteger(f.stageIntervalHeroTurns) || f.stageIntervalHeroTurns < 0 ||
          !Number.isInteger(f.minWindupCounts) || f.minWindupCounts < 1) {
        throw new Error(`Invalid bossBreakF.frenzy parameters in ${edition.versions.supply}`);
      }
      for (const stage of f.stages) {
        if (!stage.actionPattern.length || !stage.actionPattern.every(isBossActionKind)) {
          throw new Error(`Invalid bossBreakF.frenzy stage actionPattern in ${edition.versions.supply}`);
        }
        if (
          (stage.enemyWaitScaleBps !== undefined && (!Number.isInteger(stage.enemyWaitScaleBps) || stage.enemyWaitScaleBps < 0)) ||
          (stage.tickDamageBps !== undefined && (!Number.isInteger(stage.tickDamageBps) || stage.tickDamageBps < 0)) ||
          (stage.breakThresholdScaleBps !== undefined && (!Number.isInteger(stage.breakThresholdScaleBps) || stage.breakThresholdScaleBps < 0)) ||
          (stage.bindDelayScaleBps !== undefined && (!Number.isInteger(stage.bindDelayScaleBps) || stage.bindDelayScaleBps < 0))
        ) {
          throw new Error(`Invalid bossBreakF.frenzy stage pressure parameters in ${edition.versions.supply}`);
        }
      }
    }
  }
  if (edition.demonFormStage1) {
    const df = edition.demonFormStage1;
    if (
      !Number.isInteger(df.opportunities) || df.opportunities < 1 ||
      !Number.isInteger(df.recoveryNormalActions) || df.recoveryNormalActions < 1 ||
      !Number.isInteger(df.strikeBreakBonusBps) || df.strikeBreakBonusBps < 0 || df.strikeBreakBonusBps > 10000
    ) {
      throw new Error(`Invalid demonFormStage1 parameters in ${edition.versions.supply}`);
    }
  }
  if (edition.demonFormInterrupt) {
    const dfi = edition.demonFormInterrupt;
    const validTriggers = new Set<string>(['READY_BEFORE_AUTO', 'OMEN_BEFORE_RESOLVE']);
    if (
      typeof dfi.enabled !== 'boolean' ||
      dfi.turnOrderMode !== 'BORROW_NEXT_HERO_TURN' ||
      !Array.isArray(dfi.windowTriggers) ||
      dfi.windowTriggers.some(trigger => !validTriggers.has(trigger)) ||
      new Set(dfi.windowTriggers).size !== dfi.windowTriggers.length
    ) {
      throw new Error(`Invalid demonFormInterrupt parameters in ${edition.versions.supply}`);
    }
  }
  if (edition.demonFormJobSkills) {
    const dfjs = edition.demonFormJobSkills;
    const validTargets = new Set<string>(['ENEMY', 'SELF', 'ALLY', 'DEPLOYED_UNDEAD']);
    const validEffects = new Set<string>(['DAMAGE', 'GUARD', 'INTERRUPT', 'BIND', 'SUPPORT']);
    const validDamageKinds = new Set<string>(['PHYSICAL', 'MAGIC']);
    const seenIds = new Set<string>();
    if (
      typeof dfjs.provisionalTag !== 'string' || !dfjs.provisionalTag.length ||
      !Number.isInteger(dfjs.sharedOmenDelayCap) || dfjs.sharedOmenDelayCap < 1 ||
      !Array.isArray(dfjs.skills) || !dfjs.skills.length
    ) {
      throw new Error(`Invalid demonFormJobSkills header in ${edition.versions.supply}`);
    }
    for (const skill of dfjs.skills) {
      if (
        typeof skill.abilityId !== 'string' || !/^NRA_DEMON_JOB_[A-Z0-9_]+$/.test(skill.abilityId) ||
        seenIds.has(skill.abilityId) ||
        typeof skill.jobId !== 'string' || !skill.jobId.length ||
        typeof skill.name !== 'string' || !skill.name.length ||
        typeof skill.description !== 'string' || !skill.description.length ||
        typeof skill.shortDescription !== 'string' || !skill.shortDescription.length ||
        !validTargets.has(skill.target) ||
        !validEffects.has(skill.effect) ||
        !validDamageKinds.has(skill.damageKind) ||
        !Number.isInteger(skill.spCost) || skill.spCost < 0 || skill.spCost > 100 ||
        !Number.isInteger(skill.nextWait) || skill.nextWait < 1 || skill.nextWait > 1000 ||
        !Number.isInteger(skill.potencyBps) || skill.potencyBps < 1 || skill.potencyBps > 100000 ||
        !Number.isInteger(skill.durationOpportunities) || skill.durationOpportunities < 0 ||
        !Number.isInteger(skill.maxStacks) || skill.maxStacks < 1 ||
        (skill.maxTargets !== undefined && (!Number.isInteger(skill.maxTargets) || skill.maxTargets < 1 || skill.maxTargets > 4)) ||
        (skill.noRefreshOnRecast !== undefined && typeof skill.noRefreshOnRecast !== 'boolean') ||
        (skill.omenWardReductionBps !== undefined && (!Number.isInteger(skill.omenWardReductionBps) || skill.omenWardReductionBps < 0 || skill.omenWardReductionBps > 10000)) ||
        (skill.partyWideWard !== undefined && typeof skill.partyWideWard !== 'boolean') ||
        (skill.brokenTargetBonusBps !== undefined && (!Number.isInteger(skill.brokenTargetBonusBps) || skill.brokenTargetBonusBps < 0 || skill.brokenTargetBonusBps > 50000)) ||
        (skill.allUndeadAttackBonusBps !== undefined && (!Number.isInteger(skill.allUndeadAttackBonusBps) || skill.allUndeadAttackBonusBps < 0 || skill.allUndeadAttackBonusBps > 50000)) ||
        (skill.oathLinkBonusBps !== undefined && (!Number.isInteger(skill.oathLinkBonusBps) || skill.oathLinkBonusBps < 0 || skill.oathLinkBonusBps > 50000)) ||
        (skill.delayWindupRatioBps !== undefined && (!Number.isInteger(skill.delayWindupRatioBps) || skill.delayWindupRatioBps < 0 || skill.delayWindupRatioBps > 10000)) ||
        typeof skill.provisional !== 'boolean'
      ) {
        throw new Error(`Invalid demonFormJobSkills entry ${skill.abilityId} in ${edition.versions.supply}`);
      }
      seenIds.add(skill.abilityId);
    }
  }
  if (edition.wedgeRedesign) {
    const wr = edition.wedgeRedesign;
    const nw = wr.normalWedge;
    const ew = wr.eclipseWedge;
    if (
      !['A', 'B', 'C'].includes(wr.candidateId) ||
      typeof wr.label !== 'string' || !wr.label.length ||
      typeof wr.provisional !== 'boolean' ||
      (wr.restoreSkipResolveAtOnBreak !== undefined && typeof wr.restoreSkipResolveAtOnBreak !== 'boolean') ||
      !Number.isInteger(wr.sharedOmenDisruptionCap) || wr.sharedOmenDisruptionCap < 1 ||
      !Number.isInteger(nw.delayGrowthRateBps) || nw.delayGrowthRateBps < 0 || nw.delayGrowthRateBps > 10000 ||
      !Number.isInteger(nw.delayBonusCapBps) || nw.delayBonusCapBps < 0 || nw.delayBonusCapBps > 100000 ||
      !Number.isInteger(nw.gaugeGrowthRateBps) || nw.gaugeGrowthRateBps < 0 || nw.gaugeGrowthRateBps > 10000 ||
      !Number.isInteger(nw.maxDelayWindupRatioBps) || nw.maxDelayWindupRatioBps < 0 || nw.maxDelayWindupRatioBps > 10000 ||
      !Number.isInteger(nw.maxDelayCounts) || nw.maxDelayCounts < 0 || nw.maxDelayCounts > 100 ||
      !Number.isInteger(nw.maxGaugeRatioBps) || nw.maxGaugeRatioBps < 0 || nw.maxGaugeRatioBps > 10000 ||
      !Number.isInteger(ew.maxDelayWindupRatioBps) || ew.maxDelayWindupRatioBps < 0 || ew.maxDelayWindupRatioBps > 10000 ||
      !Number.isInteger(ew.maxDelayCounts) || ew.maxDelayCounts < 0 || ew.maxDelayCounts > 100 ||
      !Number.isInteger(ew.gaugeRatioBps) || ew.gaugeRatioBps < 0 || ew.gaugeRatioBps > 10000
    ) {
      throw new Error(`Invalid wedgeRedesign parameters in ${edition.versions.supply}`);
    }
    for (const [abilityId, power] of Object.entries(wr.skillPowers ?? {})) {
      if (
        !Number.isInteger(power.delayPowerBps) || power.delayPowerBps < 1 || power.delayPowerBps > 100000 ||
        !Number.isInteger(power.gaugePowerBps) || power.gaugePowerBps < 1 || power.gaugePowerBps > 100000
      ) {
        throw new Error(`Invalid wedgeRedesign.skillPowers[${abilityId}] in ${edition.versions.supply}`);
      }
    }
  }
}
const byVersion = new Map<string, { edition: Edition; parent: string; base: string }>();
for (const edition of regionEditions) {
  for (const family of ['supply', 'campaign', 'equipment'] as const) {
    const version = edition.versions[family];
    const parent = edition.parents[family];
    if (byVersion.has(version) || version === parent) {
      throw new Error(`Duplicate or self-referencing region edition: ${version}`);
    }
    byVersion.set(version, { edition, parent, base: byVersion.get(parent)?.base ?? parent });
  }
}

const declaredLatest = (definitions as { readonly latest?: string }).latest;
export const latestRegionEditionVersion: string =
  declaredLatest ?? regionEditions.at(-1)?.versions.supply ?? '';
if (
  regionEditions.length > 0 &&
  (!latestRegionEditionVersion ||
    !regionEditions.some(edition => edition.versions.supply === latestRegionEditionVersion))
) {
  throw new Error(`Invalid latest region edition version: ${latestRegionEditionVersion}`);
}

export function hasNecromanceOpeningPreparation(version: string): boolean {
  const entry = byVersion.get(version);
  return entry !== undefined && (entry.edition.openingPreparation === true || hasNecromanceOpeningPreparation(entry.parent));
}

export function hasNecromanceEquipmentInventory500(version: string): boolean {
  const entry = byVersion.get(version);
  return entry !== undefined && (entry.edition.equipmentInventory500 === true || hasNecromanceEquipmentInventory500(entry.parent));
}

// Follow the promoted ancestry so sibling trial editions cannot divert a save.
export function nextRegionUpgradeVersion(version: string): string | undefined {
  const latest = byVersion.get(latestRegionEditionVersion);
  if (!latest) return undefined;
  for (let child of Object.values(latest.edition.versions)) {
    for (let entry = byVersion.get(child); entry; entry = byVersion.get(child)) {
      if (entry.parent === version) return child;
      child = entry.parent;
    }
  }
  return undefined;
}

export function regionEditionForVersion(version: string) {
  return byVersion.get(version);
}

export function regionEditionBaseVersion(version: string) {
  return byVersion.get(version)?.base ?? version;
}

/** Ordered snapshots inherited by all three execution families. */
export function depthGrowthForVersion(version: string): DepthGrowthEdition[] {
  const result: DepthGrowthEdition[] = [];
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.depthGrowth) result.unshift(entry.edition.depthGrowth);
  }
  return result;
}

export function breakWeakPointForVersion(version: string): BreakWeakPointEdition | undefined {
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.breakWeakPoint) return entry.edition.breakWeakPoint;
  }
  return undefined;
}

export function hasNecromanceBreakWeakPoint(version: string): boolean {
  return breakWeakPointForVersion(version) !== undefined;
}

export function bossBreakFForVersion(version: string): BossBreakFEdition | undefined {
  const chain: BossBreakFEdition[] = [];
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.bossBreakF) chain.unshift(entry.edition.bossBreakF);
  }
  if (!chain.length) return undefined;
  let merged: BossBreakFEdition = chain[0];
  for (let i = 1; i < chain.length; i++) {
    const next = chain[i];
    merged = {
      ...merged,
      ...next,
      ...(merged.bossActionPattern || next.bossActionPattern
        ? { bossActionPattern: { ...merged.bossActionPattern, ...next.bossActionPattern } }
        : {}),
      ...(merged.bossDirectAttackPowerBps || next.bossDirectAttackPowerBps
        ? { bossDirectAttackPowerBps: { ...merged.bossDirectAttackPowerBps, ...next.bossDirectAttackPowerBps } }
        : {}),
      ...(merged.bossFrenzy || next.bossFrenzy
        ? { bossFrenzy: { ...merged.bossFrenzy, ...next.bossFrenzy } }
        : {}),
    };
  }
  return merged;
}

export function hasNecromanceBossBreakF(version: string): boolean {
  return bossBreakFForVersion(version) !== undefined;
}

export function demonFormStage1ForVersion(version: string): DemonFormStage1Edition | undefined {
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.demonFormStage1) return entry.edition.demonFormStage1;
  }
  return undefined;
}

export function hasNecromanceDemonFormStage1(version: string): boolean {
  return demonFormStage1ForVersion(version) !== undefined;
}

export function demonFormInterruptForVersion(version: string): DemonFormInterruptEdition | undefined {
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.demonFormInterrupt) return entry.edition.demonFormInterrupt;
  }
  return undefined;
}

export function hasNecromanceDemonFormInterrupt(version: string): boolean {
  return demonFormInterruptForVersion(version)?.enabled === true;
}

export function hasNecromanceDemonFormAllJobs(version: string): boolean {
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.demonFormAllJobs === true) return true;
  }
  return false;
}

export function hasNecromanceFourthJobs(version: string): boolean {
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.fourthJobs === true) return true;
  }
  return false;
}

export function demonFormJobSkillsForVersion(version: string): DemonFormJobSkillsEdition | undefined {
  const chain: Edition[] = [];
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    chain.unshift(entry.edition);
  }
  let resolved: DemonFormJobSkillsEdition | undefined;
  for (const ed of chain) {
    if (ed.demonFormJobSkills) {
      resolved = ed.demonFormJobSkills;
    }
    if (ed.demonFormJobSkillOverrides && resolved) {
      const ov = ed.demonFormJobSkillOverrides;
      const skillOverrides = ov.skills ?? {};
      resolved = {
        ...resolved,
        ...(ov.provisionalTag ? { provisionalTag: ov.provisionalTag } : {}),
        skills: resolved.skills.map(skill =>
          Object.hasOwn(skillOverrides, skill.abilityId)
            ? { ...skill, ...skillOverrides[skill.abilityId] }
            : skill,
        ),
      };
    }
  }
  return resolved;
}

for (const edition of regionEditions) {
  if (!edition.demonFormJobSkillOverrides) continue;
  const resolved = demonFormJobSkillsForVersion(edition.versions.supply);
  if (!resolved) {
    throw new Error(`demonFormJobSkillOverrides without base demonFormJobSkills in ${edition.versions.supply}`);
  }
  for (const abilityId of Object.keys(edition.demonFormJobSkillOverrides.skills ?? {})) {
    if (!resolved.skills.some(s => s.abilityId === abilityId)) {
      throw new Error(`Unknown demonFormJobSkillOverrides abilityId ${abilityId} in ${edition.versions.supply}`);
    }
  }
  for (const skill of resolved.skills) {
    if (
      !Number.isInteger(skill.spCost) || skill.spCost < 0 || skill.spCost > 100 ||
      !Number.isInteger(skill.nextWait) || skill.nextWait < 1 || skill.nextWait > 1000 ||
      !Number.isInteger(skill.potencyBps) || skill.potencyBps < 1 || skill.potencyBps > 100000 ||
      (skill.breakBonusBps !== undefined && (!Number.isInteger(skill.breakBonusBps) || skill.breakBonusBps < 0 || skill.breakBonusBps > 10000)) ||
      (skill.attackBonusBps !== undefined && (!Number.isInteger(skill.attackBonusBps) || skill.attackBonusBps < 0 || skill.attackBonusBps > 50000)) ||
      (skill.maxTargets !== undefined && (!Number.isInteger(skill.maxTargets) || skill.maxTargets < 1 || skill.maxTargets > 4)) ||
      (skill.noRefreshOnRecast !== undefined && typeof skill.noRefreshOnRecast !== 'boolean') ||
      (skill.omenWardReductionBps !== undefined && (!Number.isInteger(skill.omenWardReductionBps) || skill.omenWardReductionBps < 0 || skill.omenWardReductionBps > 10000))
    ) {
      throw new Error(`Invalid resolved demonFormJobSkills entry ${skill.abilityId} in ${edition.versions.supply}`);
    }
  }
}

export function wedgeRedesignForVersion(version: string): WedgeRedesignEdition | undefined {
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.wedgeRedesign) return entry.edition.wedgeRedesign;
  }
  return undefined;
}

export function hasNecromanceWedgeRedesign(version: string): boolean {
  return wedgeRedesignForVersion(version) !== undefined;
}

export function necromanceDeriveWedgeSkillPower(
  potencyBps: number,
  normalConfig: Pick<WedgeRedesignNormalConfig, 'delayGrowthRateBps' | 'delayBonusCapBps' | 'gaugeGrowthRateBps'>,
): WedgeRedesignSkillPower {
  const base = Math.min(potencyBps, 10000);
  const excess = Math.max(0, potencyBps - 10000);
  const delayPowerBps = base + Math.min(normalConfig.delayBonusCapBps, Math.floor(excess * normalConfig.delayGrowthRateBps / 10000));
  const gaugePowerBps = base + Math.floor(excess * normalConfig.gaugeGrowthRateBps / 10000);
  return { delayPowerBps, gaugePowerBps };
}

export function necromanceResolveWedgeSkillPower(
  abilityId: string,
  potencyBps: number,
  versionOrConfig: string | WedgeRedesignEdition | undefined,
): WedgeRedesignSkillPower {
  const cfg = typeof versionOrConfig === 'string' ? wedgeRedesignForVersion(versionOrConfig) : versionOrConfig;
  if (!cfg) return { delayPowerBps: potencyBps, gaugePowerBps: potencyBps };
  const registered = Object.hasOwn(cfg.skillPowers, abilityId) ? cfg.skillPowers[abilityId] : undefined;
  if (registered) return registered;
  return necromanceDeriveWedgeSkillPower(potencyBps, cfg.normalWedge);
}

export function allRegisteredDemonFormJobSkills(): readonly DemonFormJobSkillEntry[] {
  const byId = new Map<string, DemonFormJobSkillEntry>();
  for (const edition of regionEditions) {
    for (const skill of edition.demonFormJobSkills?.skills ?? []) {
      if (!byId.has(skill.abilityId)) {
        byId.set(skill.abilityId, skill);
      }
    }
  }
  return [...byId.values()];
}
