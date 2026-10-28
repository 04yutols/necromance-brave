/** Design-only contracts. Not imported by the game or included in runtime masters. */
import type { GameSave, FloorProgress, CombatSession } from '@necromance/core-runtime';
import type { FloorQuestObjective, FloorQuestDef, AuthoredFloorDefinition } from '@necromance/cardinal-engine';

export type PartyId = string;
export type Tick = number;
export type Digest = string;
export type Controller = 'HUMAN' | 'CPU';
export type Mode = 'STANDARD' | 'STORY';
export type Snapshot = ReturnType<CombatSession['snapshot']>;
export type LegacyProfile = Omit<GameSave['profile'], 'accountId' | 'masterSeed' | 'floorDefinitions' | 'partyQuests'>;
export type MetricAxis = 'mastery' | 'agency' | 'discovery' | 'novelty' | 'rewardFit' | 'pacing';
export type Preference = 'TACTICS' | 'EXPLORATION' | 'GROWTH' | 'STORY';

export interface RulesBundle {
  version: '1.0.0-draft.2';
  digest: Digest;
  masterDataDigest: Digest;
  world: {
    tickMs: number; cpuParties: number; maxCpuParties: number; benchmarkCpuParties: number[]; memberCount: 4;
    maxHeartbeatGapMs: number; maxEventsPerSlice: number; maxPartyCandidates: number; maxActiveQuests: number;
    maxCombatOperationsPerSlice: number; maxCombatOperationsPerEncounter: number;
    decisionTicks: number; travelTicks: number; nodeTicks: number;
    reportTicks: number; townBatchTicks: number; combatOperationTicks: number;
    cpuBossRetreatOperations: number; maxRecentEvents: number;
    maxRecentReceipts: number; maxFullTraceOperations: number;
    maxCloudRequestBytes: number; maxLocalBytes: number;
  };
  policies: Record<string, CpuPolicy>;
  evaluation: {
    noveltyWindow: number;
    minimumEvidencePerExperience: number;
    profileWeightsBps: Record<Preference, Record<MetricAxis, number>>;
    challengeTrapezoidBps: [number, number, number, number];
    strategyEffectFullScaleBps: number;
    pacingRoutineGrace: number; pacingRoutineSpan: number; pacingExtraReturnsSpan: number;
    axisFloorBps: number;
  };
  presets: Record<Mode, {
    autoCounter: boolean; autoLeaderAction: boolean;
    questCounterRequirementBps: number;
    pauseOnNarrative: true; pauseOnSettings: true;
  }>;
}

export interface CpuPolicy {
  weights: { quest: number; growth: number; discovery: number; cooperation: number; risk: number; time: number; cost: number };
  utilityFloor: number;
  switchMargin: number;
  minimumLeaderHpBps: number;
  minimumPartyHpBps: number;
  desiredHpPotions: number;
  allocationOrder: ['STR' | 'VIT' | 'AGI' | 'DEX', 'STR' | 'VIT' | 'AGI' | 'DEX', 'STR' | 'VIT' | 'AGI' | 'DEX'];
}

export interface QuestDefinition {
  id: string; version: string; floor: number;
  prerequisiteId?: string;
  requiredForDeparture: boolean;
  offerAfterWorldClear: boolean;
  objectives: Array<{
    id: string;
    condition: Exclude<FloorQuestObjective, { kind: 'BOSS' }>;
    basis: 'PARTY_FLOOR_TOTAL' | 'SINCE_ACCEPTANCE' | 'CURRENT_STATE';
  }>;
  reward: FloorQuestDef['reward'];
  payer: 'LEADER'; beneficiary: 'LEADER';
  definitionDigest: Digest;
  narrativeVariantId: string;
}

export interface QuestInstance {
  id: string; partyId: PartyId; definition: QuestDefinition;
  acceptedAt: Tick; acceptedActionSeq: number;
  baselines: Record<string, number>;
  status: 'ACCEPTED' | 'CLAIMED';
  claimedAt?: Tick; claimReceiptId?: string;
}

export type Goal =
  | { kind: 'QUEST'; questInstanceId: string; objectiveId: string }
  | { kind: 'FORGE'; targetPlus: number; weaponId: string }
  | { kind: 'EXPLORE'; floor: number; spot: number; targetPct: number }
  | { kind: 'BOSS'; floor: number }
  | { kind: 'RECOVER' }
  | { kind: 'WAIT' };

export interface PartyState {
  id: PartyId; controller: Controller; mode: Mode; policyId: string;
  profile: LegacyProfile;
  inventory: GameSave['inventory'];
  run: GameSave['run'];
  journal: string[];
  floors: Record<string, FloorProgress>;
  quests: Record<string, QuestInstance>;
  knowledge: {
    eventIds: string[]; monsterObservations: Record<string, { wins: number; losses: number }>; knownFloors: number[];
    knownParties: Record<PartyId, { observedAt: Tick; floor: number; weaponName: string; weaponPlus: number; sourceEventId: string }>;
  };
  planner: { goal: Goal; retryAt: Tick; goalStartedAt: Tick; recentActionKeys: string[]; riskyForgeAttemptsThisVisit: Record<string, number> };
  battleDriver?: { encounterId: string; operationCount: number };
  actionSeq: number; lastSettledActionSeq: number;
  townVisitSeq: number; lastProcessedTownVisitSeq: number;
  pending?: ScheduledAction;
  recentReceipts: CommandReceipt[];
  status: 'IDLE' | 'BUSY' | 'WAITING_INPUT' | 'BLOCKED';
}

interface WorldBossBase {
  attemptSeq: number; sealed: boolean;
  sealRecord?: { eventId: string; partyId: PartyId; tick: Tick };
}
export type WorldBoss = WorldBossBase & (
  | { state: 'AVAILABLE' }
  | { state: 'ENGAGED'; partyId: PartyId; encounterId: string; compiledDigest: Digest }
  | { state: 'DEFEATED'; victorPartyId: PartyId; encounterId: string; defeatedAt: Tick; eventId: string; compiledDigest: Digest }
);

export interface ScheduledAction {
  id: string; partyId: PartyId; seq: number; due: Tick;
  phase: 'SETTLEMENT' | 'ARRIVAL' | 'COMMAND' | 'DECISION';
  command: PartyCommand | { kind: 'CPU_DECIDE' };
}

export type PartyCommand =
  | { kind: 'ACCEPT_QUEST'; definitionId: string }
  | { kind: 'CLAIM_QUEST'; instanceId: string }
  | { kind: 'START_SPOT'; spot: number }
  | { kind: 'SELECT_NODE'; nodeId: string }
  | { kind: 'RETURN_TOWN' }
  | { kind: 'TOWN_BATCH' }
  | { kind: 'BUY_POTION'; potion: 'hp' | 'cleanse' }
  | { kind: 'BUY_WEAPON'; stockId: string }
  | { kind: 'SELL_WEAPON'; weaponId: string }
  | { kind: 'EQUIP_WEAPON'; weaponId: string }
  | { kind: 'FORGE'; weaponId: string }
  | { kind: 'REFINE'; target: 'midOre' | 'highOre'; amount: number }
  | { kind: 'COOK'; grade: 'BASIC' | 'MID' | 'PREMIUM' }
  | { kind: 'RESOLVE_CHEST'; choice: 'DISARM' | 'OPEN' }
  | { kind: 'PURCHASE_INTEL'; intelId: string }
  | { kind: 'RECOVER_PARCEL'; parcelId: string }
  | { kind: 'ALLOCATE_STAT'; stat: 'STR' | 'VIT' | 'AGI' | 'DEX' }
  | { kind: 'SOCKET_SOUL'; weaponId: string; soulId: string }
  | { kind: 'EXTRACT_SOUL'; weaponId: string; slot: number }
  | { kind: 'FUSE_SOUL'; targetId: string; donorId: string }
  | { kind: 'SALVAGE_SOUL'; soulId: string }
  | { kind: 'LIMIT_BREAK_SOUL'; soulId: string }
  | { kind: 'IMPRINT'; weaponId: string; recipeId: string }
  | { kind: 'EXPAND_SOCKET'; weaponId: string }
  | { kind: 'BEGIN_BOSS'; floor: number }
  | { kind: 'COMBAT_OPERATION'; action: 'POLICY' }
  | { kind: 'COMBAT_OPERATION'; action: 'MANUAL'; manual: NonNullable<Parameters<CombatSession['step']>[0]> }
  | { kind: 'SWITCH' }
  | { kind: 'RETREAT_BOSS' }
  | { kind: 'MOVE_FLOOR'; floor: number }
  | { kind: 'WAIT'; ticks: number };

export interface CommandEnvelope {
  worldId: string; partyId: PartyId; clientCommandId: string;
  expectedRevision: number; expectedPartyActionSeq: number;
  command: PartyCommand;
}

export interface CommandReceipt {
  clientCommandId: string; actionSeq: number; settledAt?: Tick;
  status: 'SCHEDULED' | 'SETTLED' | 'REJECTED' | 'ALREADY_APPLIED';
  code?: string; resultDigest?: Digest;
}

export interface WorldEvent {
  id: string; seq: number; tick: Tick; partyId: PartyId; floor: number;
  kind: 'PARTY_RETURNED' | 'QUEST_CLAIMED' | 'BOSS_SEALED' | 'BOSS_DEFEATED' | 'PARTY_ENTERED_FLOOR';
  causeActionId: string;
  publicAfter: 'KNOWN_FLOOR' | 'DIRECT_CONTACT';
  facts: Record<string, string | number | boolean>;
}

export interface WorldState {
  id: string; seed: number; rules: RulesBundle;
  tick: Tick; requestedTick: Tick; foregroundRemainderMs: number;
  eventSeq: number; bosses: Record<string, WorldBoss>;
  recentEvents: WorldEvent[];
  globalMaxOpenFloor: number;
  commandQueue: ScheduledAction[];
}

export interface WorldSaveV3 {
  version: 3; kind: 'COMPETITIVE'; revision: number;
  accountId: number; humanPartyId: PartyId;
  world: WorldState; parties: Record<PartyId, PartyState>;
  floorDefinitions: AuthoredFloorDefinition[];
  questDefinitions: Record<string, QuestDefinition>;
}

export type GameDocument = GameSave | WorldSaveV3;

export interface WorldCheckpointV2 {
  schemaVersion: 2;
  saveVersion: 3;
  masterDataDigest: Digest;
  worldRulesDigest: Digest;
  save: WorldSaveV3;
}

export interface PartyDomainContext {
  controller: Controller; partyId: PartyId;
  profile: LegacyProfile;
  inventory: GameSave['inventory']; run: GameSave['run'];
  journal: string[];
  getFloor(floor: number): FloorProgress;
  getFloorDefinition(floor: number): AuthoredFloorDefinition | undefined;
  worldSeed: number;
}

export interface ModelScore {
  preference: Preference;
  status: 'SCORED' | 'PARTIAL' | 'BLOCKED';
  score: number | null; bounds: [number, number] | null; coverageBps: number;
  evidenceRefs: string[];
}

export interface EvaluationInput {
  worldDigest: Digest; partyId: PartyId; traceDigest: Digest;
  questInstanceIds: string[]; rulesDigest: Digest;
  humanResponseCount: number;
}
