import type { AwakeningState, BattleAwakening } from './NecromanceUndead.js';
import type { NecromanceOpeningTacticPreset, NecromanceTacticBias, NecromanceTacticRow } from '@necromance/cardinal-engine';
import type { CampaignProgress } from '../narrative/NecromanceCampaignRuntime.js';
import type { NecromanceRegionalProfile } from '@necromance/cardinal-engine';
import type { RegionalExpedition } from './NecromanceRegionalRuntime.js';
import type { NecromanceWorldState } from '../world/NecromanceWorldRuntime.js';
import type { NecromanceCore, NecromanceGrowth, NecromancePolicy, NecromanceOrigin, NecromanceStats, NecromanceFormState,
  NecromanceEquipmentItem, NecromanceEquipmentSlot, NecromanceEquipmentArchetype, NecromanceEquippedLoadout, NecromanceUniqueLotteryState, NecromanceLinkAllocation, NecromanceStats18 } from '@necromance/cardinal-engine';
import { NecromanceExecutionRules } from '@necromance/cardinal-engine';
import type { OpeningSiteId } from '@necromance/cardinal-engine';
import type { JobPilotId, JobPilotProgress } from './NecromanceJobPilot.js';
import type { JobProgression, JobTrialEncounterId, NecromanceJobId } from './NecromanceJobProgression.js';
export interface NewNecromanceGame { worldId: string; seed: number; rulesetVersion: string; purpose?: 'AUDIT' | 'TRIAL' | 'JOB_PILOT' | 'JOB_PROGRESSION_TRIAL' | 'DEMON_FORM_TRIAL' }
export interface Command { producerId: string; actionSeq: number; commandId: string; expectedRevision: number; operation: Operation }
export type Operation =
  | { kind: 'JOB_CHANGE'; jobId: NecromanceJobId }
  | { kind: 'JOB_TRIAL_BATTLE'; encounter: JobTrialEncounterId }
  | { kind: 'JOB_TRIAL_RETURN' }
  | { kind: 'JOB_PILOT_CHANGE'; jobId: JobPilotId }
  | { kind: 'JOB_PILOT_DUEL' }
  | { kind: 'PREPARE_FIRST_UNDEAD'; individualId: string }
  | { kind: 'SET_OPENING_TACTIC_PRESET'; individualId: string; preset: NecromanceOpeningTacticPreset }
  | { kind: 'SET_UNDEAD_TACTICS'; individualId: string; rows: NecromanceTacticRow[] }
  | { kind: 'SET_TACTIC_BIAS'; bias: NecromanceTacticBias }
  | { kind: 'EQUIP_ITEM'; itemId: string }
  | { kind: 'UPGRADE_ITEM'; itemId: string }
  | { kind: 'DISMANTLE_ITEM'; itemId: string }
  | { kind: 'BUY_ITEM'; slot: NecromanceEquipmentSlot; archetype: NecromanceEquipmentArchetype }
  | { kind: 'ALLOCATE_LINK_POINTS'; hpPoints: number; atkPoints: number; defPoints: number }
  | { kind: 'REGIONAL_CONFIGURE'; depth: number; profile: NecromanceRegionalProfile }
  | { kind: 'REGIONAL_PROVISION' | 'REGIONAL_WORK' | 'REGIONAL_RETURN' }
  | { kind: 'REGIONAL_MOVE'; destination: 'APPROACH' | 'SURVEY' | 'HABITAT' | 'EXIT' }
  | { kind: 'CAMPAIGN_ENTER' | 'CAMPAIGN_RETURN' | 'CAMPAIGN_DESCEND' | 'CAMPAIGN_SURVEY' | 'CAMPAIGN_HUNT' | 'CAMPAIGN_CONTACT' | 'CAMPAIGN_CONFRONT' | 'CAMPAIGN_REFIT' }
  | { kind: 'WORLD_WAIT'; ticks: number }
  | { kind: 'WORLD_SET_PAUSE'; paused: boolean }
  | { kind: 'WORLD_CLAIM_SALVAGE' }
  | { kind: 'WORLD_OBSERVE_SUPPLY' }
  | { kind: 'WORLD_CONTACT_SUPPLY' }
  | { kind: 'WORLD_BUY_MEDICINE' }
  | { kind: 'WORLD_USE_MEDICINE' }
  | { kind: 'WORLD_OBSERVE_FACTIONS' }
  | { kind: 'WORLD_UNDERTAKE_TRIAL' }
  | { kind: 'STORY_OPEN'; entryId: string; pageIndex: number | null }
  | { kind: 'STORY_NEXT' }
  | { kind: 'STORY_CLOSE' }
  | { kind: 'STORY_SKIP'; entryId: string }
  | { kind: 'STORY_SET_MODE'; mode: 'NORMAL' | 'FAST' }
  | { kind: 'OPENING_BEGIN' }
  | { kind: 'OPENING_DISMISS_PROLOGUE' }
  | { kind: 'OPENING_MOVE'; destinationId: string; boardVersion?: string }
  | { kind: 'OPENING_ENTER_AREA'; areaId: string; boardVersion?: string }
  | { kind: 'OPENING_BOARD_STEP'; tileId: string }
  | { kind: 'OPENING_ACCEPT_REQUEST'; requestId: string }
  | { kind: 'OPENING_ENCOUNTER'; definitionId: string }
  | { kind: 'OPENING_INVESTIGATE'; investigationId: string }
  | { kind: 'OPENING_ACKNOWLEDGE'; resultId: string }
  | { kind: 'PREPARE'; deployedIds: string[]; core: NecromanceCore }
  | { kind: 'DEPART' }
  | { kind: 'CHECKPOINT' }
  | { kind: 'UPGRADE_EXECUTION'; rulesetVersion: string }
  | { kind: 'ENCOUNTER'; speciesId: string; rank: 'NORMAL' | 'ELITE' }
  | { kind: 'ACT'; abilityId: string; targetId: string }
  | { kind: 'ADVANCE' }
  | { kind: 'TACTICAL_ENCOUNTER'; speciesId: string; rank: 'NORMAL' | 'ELITE'; objective: 'DEFEAT' | 'RESCUE'; hazard: 'NONE' | 'POISON' | 'STUN'; enemyInitiative: boolean }
  | { kind: 'ACT_TACTICAL'; abilityId: string; targetId: string; directive: Directive | 'CANCEL' | null; policyChanges: Record<string, NecromancePolicy> }
  | { kind: 'ACT_FORM'; abilityId: string; targetId: string; mode: 'NONE' | 'ACTIVATE' | 'DISMISS'; strikeBinding: 'KEEP' | 'RELEASE'; directive: Directive | 'CANCEL' | null; policyChanges: Record<string, NecromancePolicy> }
  | { kind: 'FORM_ACTIVATE'; windowId: string }
  | { kind: 'FORM_PASS'; windowId: string }
  | { kind: 'AUDIT_BATTLE_PROFILE'; profileId: string }
  | { kind: 'AUDIT_FORM_LEARNING'; scenarioId: 'COOPERATION_LEARNED' }
  | { kind: 'RETREAT' }
  | { kind: 'TRAIN'; lessonId: 'CORE' | 'HERO' | 'RESONANCE' | 'WEAPON' }
  | { kind: 'PREPARE_TACTICS'; loadout: Loadout; policies: Record<string, NecromancePolicy> }
  | { kind: 'ACQUIRE'; opportunityId: string; choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' }
  | { kind: 'RETURN' }
  | { kind: 'RECONSTRUCT'; individualId: string }
  | { kind: 'RECOVER' }
  | { kind: 'AWAKEN'; individualId: string; payment: 'POINTS' | 'FREE' }
  | { kind: 'CATCH_UP'; individualId: string }
  | { kind: 'FAVORITE'; individualId: string; value: boolean }
  | { kind: 'RELEASE'; individualId: string; confirmedId: string };
export interface Individual {
  individualId: string; coreId: string; name: string; origin: Extract<NecromanceOrigin, { kind: 'ECOLOGICAL_MONSTER' }>;
  openingTacticPreset?: NecromanceOpeningTacticPreset;
  tactics?: NecromanceTacticRow[]; growth: NecromanceGrowth; policy: NecromancePolicy; favorite: boolean; dispersedExpeditionId: string | null;
}
export interface Resource { hp: number; sp: number }
export interface Participant { id: string; role: 'PROTAGONIST' | 'UNDEAD' | 'ENEMY' | 'RESCUE'; tieKey: number; nextAt: number; opportunitySeq: number; stats: NecromanceStats; stats18?: NecromanceStats18; guardUntilSeq: number; guardPower: number }
export interface Battle {
  awakening?: BattleAwakening;
  encounterId: string; definition: ReturnType<typeof NecromanceExecutionRules.encounter>; depth: number; count: number;
  participants: Participant[]; phase: 'WAITING_INPUT' | 'AUTO_PENDING' | 'FORM_WINDOW' | 'SETTLED'; activeId: string | null;
  storyActor?: { origin: { kind: 'PERSON' | 'TRANSFORMED_PERSON' | 'PERSONALITY_BOUND'; sourceId: string }; label: string; commanderIntervened?: boolean };
  jobTrialEncounter?: JobTrialEncounterId;
  control?: CombatControl;
  outcome: 'VICTORY' | 'DEFEAT' | 'RETREAT' | null; actionCount: number;
}
export interface Opportunity {
  opportunityId: string; bodyId: string; encounterId: string; victoryResultId: string; speciesId: string;
  choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' | null; individualId: string | null;
  bindingAttempt?: ReturnType<typeof NecromanceExecutionRules.bodyBinding>;
}
export interface GrowthReceipt { recipientId: string; track: string; before: NecromanceGrowth; after: NecromanceGrowth; cap: number; discardedXp: number }
export interface DomainEvent { eventId: string; seq: number; causeCommandId: string; kind: string; payload: Record<string, unknown>; encounterCount: number | null }
export interface OpeningResult {
  resultId: string; definitionId: string; instanceId: string; scope: 'PERSONAL_STORY'; ownerId: string;
  occurrence: 1; participants: string[]; causeCommandId: string; causalResultIds: string[];
}
export interface OpeningStory {
  version: 'NB-OPENING-1.0.0'; results: Record<string, OpeningResult>; facts: Record<string, { ownerId: string; resultId: string }>;
  firstOpportunityId: string | null; activeEncounterId: string | null;
  encounters: Record<string, { definitionId: string; instanceId: string; scope: 'PERSONAL_STORY' | 'REPEATABLE_EXPLORATION'; ownerId: string; occurrence: number;
    siteId: OpeningSiteId; outcome: 'VICTORY' | 'DEFEAT' | 'RETREAT' | null; resultId: string | null; opportunityId: string | null }>;
}
export interface OpeningKnowledge {
  factsByViewer: Record<string, Record<string, { sourceResultId: string; observationId: string; observedByCommandId: string | null; observedAtRevision: number }>>;
}
export interface RegionClearRecord {
  version: 'NB-REGION-COMPLETION-1.0.0';
  regionId: string;
  regionLabel: string;
  areaId: string;
  boardVersion: string;
  bossEncounterId: string;
  bossResultId: string;
  returnEventId: string;
  rulesetVersion: string;
  clearedAtRevision: number;
}
export interface EnemyGuardState {
  effectId: string;
  reductionBps: number;
  startedAtCount: number;
  expiresAtCount: number;
  sourceActionId: string;
}
export interface NecromanceSave {
  kind: 'NECROMANCE'; schemaVersion: '1.0.0' | '1.1.0' | '1.2.0' | '1.3.0' | '1.4.0' | '1.5.0' | '1.6.0' | '1.7.0'; rules: ReturnType<typeof NecromanceExecutionRules.binding>; worldId: string; revision: number;
  identity: { protagonistId: string; cohabitingSoulId: string; name: string; seed: number; prngStates: { combat: number } };
  actors: { undeadById: Record<string, Individual>; releasedIds: string[] };
  ownership: { ownedIds: string[]; deployedIds: string[]; opportunities: Opportunity[] };
  inventory: { resourcesByOwner: Record<string, Resource>; wallet: { col: number; researchRemnants: number }; weapon: { id: string; depth: number };
    equipment?: { items: NecromanceEquipmentItem[]; equipped: NecromanceEquippedLoadout; lottery: NecromanceUniqueLotteryState } };
  progression: { awakening?: AwakeningState; firstBreakSucceeded?: true; introPrologueSeen?: true; jobPilot?: JobPilotProgress; jobs?: JobProgression; hero: NecromanceGrowth; necromancy: NecromanceGrowth; core: NecromanceCore; highestSafeDepth: number; rewards: Record<string, { preAcquisitionOwnedIds: string[]; grants: GrowthReceipt[] }>; linkAllocation?: NecromanceLinkAllocation; auditProfile?: { id: string; scope: 'AUDIT_NOT_NORMAL_PROGRESS' }; formLearning?: { sourceResultId: string; scope: 'AUDIT_NOT_STORY_PROGRESS' | 'STORY_COOPERATION' | 'JOB_TIER_UNLOCKED' } | null; training?: { learned: string[]; lessonResults: string[]; loadout: Loadout }; regionClears?: Record<string, RegionClearRecord> };
  expedition: { id: string | null; serial: number; location: 'SAFE' | 'FIELD'; depth: number; registeredSafeDepths: number[]; encounterSerial: number;
    siteId?: OpeningSiteId; visitedSiteIds?: OpeningSiteId[]; registeredSafeSiteIds?: OpeningSiteId[] };
  story?: OpeningStory; knowledge?: OpeningKnowledge; presentation?: { acknowledgedResultIds: string[]; narrative?: NarrativePresentation };
  combat: Battle | null;
  world?: NecromanceWorldState;
  campaign?: CampaignProgress;
  regional?: RegionalExpedition | null;
  openingUpgradeVersions?: string[];
  openingProgress?: { board: Record<string, unknown>; clearedAreas: string[] };
  events: { nextSeq: number; outbox: DomainEvent[] };
  lastResults?: import('./NecromanceResults.js').NecromanceResults;
  receipts: { base?: NecromanceCheckpoint | null; initial: NewNecromanceGame; commands: Command[]; byProducer: Record<string, { highWater: number; entries: Record<string, { digest: string; commandId: string; result: CommandResult }> }> };
}
export interface NecromanceNarrativeEntry {
  entryId: string; sceneId: string; groupKey: string; sourceResultId: string; observedAtRevision: number; siteId: string;
  bindings: Record<string, string>;
}
export interface NarrativePresentation {
  packageDigest: string; entries: NecromanceNarrativeEntry[]; seenPages: Record<string, number[]>; skippedEntryIds: string[];
  resumePages: Record<string, number>; cursor: { entryId: string; pageIndex: number } | null; mode: 'NORMAL' | 'FAST';
}
export interface CommandResult { commandId: string; revision: number; eventIds: string[] }

export interface LegacyLoadout { hero: string[]; necromancy: string | null; free: string | null }
export interface FreeSlotLoadout { skills: string[] }
export type Loadout = LegacyLoadout | FreeSlotLoadout;
export interface Directive { actorId: string; abilityId: string; targetId: string }
export interface CombatEffect { id: string; kind: 'GUARD' | 'SUPPORT'; targetId: string; ownerId: string; sourceActionId: string; sourceAbilityId: string; power: number; expiresAtOpportunity: number; scope: 'SKILL_DEADLINE' | 'FORM_BOUND'; consumable?: boolean; remainingPool?: number; attackBonusBps?: number; consumeOnAttack?: boolean; oneHit?: boolean; boundOmenId?: string; omenReductionBps?: number }
export interface CombatStatus { id: string; kind: 'POISON' | 'STUN'; targetId: string; ownerId: string; remainingOpportunities: number; power: number }
export type FormActivationWindowTrigger = 'READY_BEFORE_AUTO' | 'OMEN_BEFORE_RESOLVE' | 'HERO_TURN';
export interface FormInterruptWindow {
  windowId: string;
  trigger: 'READY_BEFORE_AUTO' | 'OMEN_BEFORE_RESOLVE';
  periodId: string;
  omenId: string | null;
  upcomingActorId: string;
  upcomingAt: number;
}
export interface PendingFormInterrupt {
  windowId: string;
  trigger: 'READY_BEFORE_AUTO' | 'OMEN_BEFORE_RESOLVE';
  interruptedActorId: string;
  originalHeroNextAt: number;
}
export interface CombatControl {
  form?: {
    state: NecromanceFormState;
    periodSerial: number;
    lastDismissedCommandId: string | null;
    sources: Record<string, { source: 'HERO' | 'NECROMANCY'; periodId: string | null; actorId: string; opportunitySeq: number }>;
    interruptWindow?: FormInterruptWindow | null;
    pendingInterrupt?: PendingFormInterrupt | null;
    consumedPeriodIds?: string[];
    consumedOmenIds?: string[];
    consumedFollowUpOmenIds?: string[];
    omenDelayCounts?: Record<string, number>;
    aegisOmenCasts?: Record<string, string[]>;
  };
  demonJobFollowUp?: { id: string; targetId: string; ownerId: string; omenId: string; bonusBps: number; expiresAtOpportunity: number; sourceActionId: string; sourceAbilityId: string } | null;
  binding?: { effectId: string; targetId: string; ownerId: string; expiresAtCount: number } | null;
  objective: 'DEFEAT' | 'RESCUE'; hazard: 'NONE' | 'POISON' | 'STUN';
  tacticBias?: NecromanceTacticBias;
  pendingDirective: (Directive & { sourceCommandId: string }) | null; policies: Record<string, NecromancePolicy>;
  enemyIntent: { kind: 'HEAVY' | 'HEX'; targetId: string; resolveAt: number; omenId?: string; initialWindup?: number; initialResolveAt?: number; initialBreakThreshold?: number; disruptionUsed?: boolean; hitCount?: number; weakened?: boolean; breakGauge?: number; breakThreshold?: number; broken?: boolean } | null;
  breakWeakPoint?: { targetId: string; damageBonusBps: number; sourceActorId: string; sourceCommandId: string } | null;
  intentCrushes?: number;
  enemyDecisionSeq?: number;
  bossFrenzy?: { stage: number; maxStage: number; activatedAtHeroTurn: number; lastEscalatedAtHeroTurn: number; directAttackPowerBonusBps: number; windupReductionCounts: number; enemyWaitScaleBps?: number; tickDamageBps?: number; breakThresholdScaleBps?: number; bindDelayScaleBps?: number };
  enemyGuard?: { active: EnemyGuardState | null; nextActionStep: number };
  interruptImmuneUntil: number; effects: CombatEffect[]; statuses: CombatStatus[]; skipActorId: string | null;
  metrics: { heroDamage: number; undeadDamage: number; enemyDamage: number; prevented: number; enemyGuardPrevented?: number; weakPointTriggers?: number; weakPointBonusDamage?: number; directAttacks?: number; frenzyMaxStage?: number; frenzyActivatedAtHeroTurn?: number; frenzyTickDamage?: number; interrupts: number; expiredDirectives: number; heroOpportunities: number; undeadOpportunities: number; enemyOpportunities: number; spSpent: number; dispersed: number };
}

export interface NecromanceCheckpoint {
  epoch: number;
  revision: number;
  foldedCommands: number;
  foldedEvents: number;
  command: Command;
  highWater: Record<string, number>;
  state: Omit<NecromanceSave, 'events' | 'receipts'>;
  stateDigest: string;
  prevDigest: string;
  digest: string;
}
