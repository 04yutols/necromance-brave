import type { NecromanceCore, NecromanceGrowth, NecromancePolicy, NecromanceOrigin, NecromanceStats, NecromanceFormState } from '@necromance/cardinal-engine';
import { NecromanceExecutionRules } from '@necromance/cardinal-engine';
export interface NewNecromanceGame { worldId: string; seed: number; rulesetVersion: string; purpose?: 'AUDIT' }
export interface Command { producerId: string; actionSeq: number; commandId: string; expectedRevision: number; operation: Operation }
export type Operation =
  | { kind: 'PREPARE'; deployedIds: string[]; core: NecromanceCore }
  | { kind: 'DEPART' }
  | { kind: 'UPGRADE_EXECUTION'; rulesetVersion: string }
  | { kind: 'ENCOUNTER'; speciesId: string; rank: 'NORMAL' | 'ELITE' }
  | { kind: 'ACT'; abilityId: string; targetId: string }
  | { kind: 'ADVANCE' }
  | { kind: 'TACTICAL_ENCOUNTER'; speciesId: string; rank: 'NORMAL' | 'ELITE'; objective: 'DEFEAT' | 'RESCUE'; hazard: 'NONE' | 'POISON' | 'STUN'; enemyInitiative: boolean }
  | { kind: 'ACT_TACTICAL'; abilityId: string; targetId: string; directive: Directive | 'CANCEL' | null; policyChanges: Record<string, NecromancePolicy> }
  | { kind: 'ACT_FORM'; abilityId: string; targetId: string; mode: 'NONE' | 'ACTIVATE' | 'DISMISS'; strikeBinding: 'KEEP' | 'RELEASE'; directive: Directive | 'CANCEL' | null; policyChanges: Record<string, NecromancePolicy> }
  | { kind: 'AUDIT_BATTLE_PROFILE'; profileId: string }
  | { kind: 'AUDIT_FORM_LEARNING'; scenarioId: 'COOPERATION_LEARNED' }
  | { kind: 'RETREAT' }
  | { kind: 'TRAIN'; lessonId: 'CORE' | 'HERO' | 'RESONANCE' | 'WEAPON' }
  | { kind: 'PREPARE_TACTICS'; loadout: Loadout; policies: Record<string, NecromancePolicy> }
  | { kind: 'ACQUIRE'; opportunityId: string; choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' }
  | { kind: 'RETURN' }
  | { kind: 'RECONSTRUCT'; individualId: string }
  | { kind: 'RECOVER' }
  | { kind: 'CATCH_UP'; individualId: string }
  | { kind: 'FAVORITE'; individualId: string; value: boolean }
  | { kind: 'RELEASE'; individualId: string; confirmedId: string };
export interface Individual {
  individualId: string; coreId: string; name: string; origin: Extract<NecromanceOrigin, { kind: 'ECOLOGICAL_MONSTER' }>;
  growth: NecromanceGrowth; policy: NecromancePolicy; favorite: boolean; dispersedExpeditionId: string | null;
}
export interface Resource { hp: number; sp: number }
export interface Participant { id: string; role: 'PROTAGONIST' | 'UNDEAD' | 'ENEMY' | 'RESCUE'; tieKey: number; nextAt: number; opportunitySeq: number; stats: NecromanceStats; guardUntilSeq: number; guardPower: number }
export interface Battle {
  encounterId: string; definition: ReturnType<typeof NecromanceExecutionRules.encounter>; depth: number; count: number;
  participants: Participant[]; phase: 'WAITING_INPUT' | 'AUTO_PENDING' | 'SETTLED'; activeId: string | null;
  control?: CombatControl;
  outcome: 'VICTORY' | 'DEFEAT' | 'RETREAT' | null; actionCount: number;
}
export interface Opportunity { opportunityId: string; bodyId: string; encounterId: string; victoryResultId: string; speciesId: string; choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' | null; individualId: string | null }
export interface GrowthReceipt { recipientId: string; track: string; before: NecromanceGrowth; after: NecromanceGrowth; cap: number; discardedXp: number }
export interface DomainEvent { eventId: string; seq: number; causeCommandId: string; kind: string; payload: Record<string, unknown>; encounterCount: number | null }
export interface NecromanceSave {
  kind: 'NECROMANCE'; schemaVersion: '1.0.0'; rules: ReturnType<typeof NecromanceExecutionRules.binding>; worldId: string; revision: number;
  identity: { protagonistId: string; cohabitingSoulId: string; name: string; seed: number; prngStates: { combat: number } };
  actors: { undeadById: Record<string, Individual>; releasedIds: string[] };
  ownership: { ownedIds: string[]; deployedIds: string[]; opportunities: Opportunity[] };
  inventory: { resourcesByOwner: Record<string, Resource>; wallet: { col: number; researchRemnants: number }; weapon: { id: string; depth: number } };
  progression: { hero: NecromanceGrowth; necromancy: NecromanceGrowth; core: NecromanceCore; highestSafeDepth: number; rewards: Record<string, { preAcquisitionOwnedIds: string[]; grants: GrowthReceipt[] }>; auditProfile?: { id: string; scope: 'AUDIT_NOT_NORMAL_PROGRESS' }; formLearning?: { sourceResultId: string; scope: 'AUDIT_NOT_STORY_PROGRESS' } | null; training?: { learned: string[]; lessonResults: string[]; loadout: Loadout } };
  expedition: { id: string | null; serial: number; location: 'SAFE' | 'FIELD'; depth: number; registeredSafeDepths: number[]; encounterSerial: number };
  combat: Battle | null;
  events: { nextSeq: number; outbox: DomainEvent[] };
  receipts: { initial: NewNecromanceGame; commands: Command[]; byProducer: Record<string, { highWater: number; entries: Record<string, { digest: string; commandId: string; result: CommandResult }> }> };
}
export interface CommandResult { commandId: string; revision: number; eventIds: string[] }

export interface Loadout { hero: string[]; necromancy: string | null; free: string | null }
export interface Directive { actorId: string; abilityId: string; targetId: string }
export interface CombatEffect { id: string; kind: 'GUARD' | 'SUPPORT'; targetId: string; ownerId: string; sourceActionId: string; sourceAbilityId: string; power: number; expiresAtOpportunity: number; scope: 'SKILL_DEADLINE' | 'FORM_BOUND'; consumable?: boolean; remainingPool?: number }
export interface CombatStatus { id: string; kind: 'POISON' | 'STUN'; targetId: string; ownerId: string; remainingOpportunities: number; power: number }
export interface CombatControl {
  form?: { state: NecromanceFormState; periodSerial: number; lastDismissedCommandId: string | null; sources: Record<string, { source: 'HERO' | 'NECROMANCY'; periodId: string | null; actorId: string; opportunitySeq: number }> };
  binding?: { effectId: string; targetId: string; ownerId: string; expiresAtCount: number } | null;
  objective: 'DEFEAT' | 'RESCUE'; hazard: 'NONE' | 'POISON' | 'STUN';
  pendingDirective: (Directive & { sourceCommandId: string }) | null; policies: Record<string, NecromancePolicy>;
  enemyIntent: { kind: 'HEAVY' | 'HEX'; targetId: string; resolveAt: number } | null;
  interruptImmuneUntil: number; effects: CombatEffect[]; statuses: CombatStatus[]; skipActorId: string | null;
  metrics: { heroDamage: number; undeadDamage: number; enemyDamage: number; prevented: number; interrupts: number; expiredDirectives: number; heroOpportunities: number; undeadOpportunities: number; enemyOpportunities: number; spSpent: number; dispersed: number };
}
