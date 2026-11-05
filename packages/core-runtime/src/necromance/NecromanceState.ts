import type { NecromanceCore, NecromanceGrowth, NecromancePolicy, NecromanceOrigin, NecromanceStats } from '@necromance/cardinal-engine';
import { NecromanceExecutionRules } from '@necromance/cardinal-engine';
export interface NewNecromanceGame { worldId: string; seed: number; rulesetVersion: string }
export interface Command { producerId: string; actionSeq: number; commandId: string; expectedRevision: number; operation: Operation }
export type Operation =
  | { kind: 'PREPARE'; deployedIds: string[]; core: NecromanceCore }
  | { kind: 'DEPART' }
  | { kind: 'ENCOUNTER'; speciesId: string; rank: 'NORMAL' | 'ELITE' }
  | { kind: 'ACT'; abilityId: string; targetId: string }
  | { kind: 'ADVANCE' }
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
export interface Participant { id: string; role: 'PROTAGONIST' | 'UNDEAD' | 'ENEMY'; tieKey: number; nextAt: number; opportunitySeq: number; stats: NecromanceStats; guardUntilSeq: number; guardPower: number }
export interface Battle {
  encounterId: string; definition: ReturnType<typeof NecromanceExecutionRules.encounter>; depth: number; count: number;
  participants: Participant[]; phase: 'WAITING_INPUT' | 'AUTO_PENDING' | 'SETTLED'; activeId: string | null;
  outcome: 'VICTORY' | 'DEFEAT' | null; actionCount: number;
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
  progression: { hero: NecromanceGrowth; necromancy: NecromanceGrowth; core: NecromanceCore; highestSafeDepth: number; rewards: Record<string, { preAcquisitionOwnedIds: string[]; grants: GrowthReceipt[] }> };
  expedition: { id: string | null; serial: number; location: 'SAFE' | 'FIELD'; depth: number; registeredSafeDepths: number[]; encounterSerial: number };
  combat: Battle | null;
  events: { nextSeq: number; outbox: DomainEvent[] };
  receipts: { initial: NewNecromanceGame; commands: Command[]; byProducer: Record<string, { highWater: number; entries: Record<string, { digest: string; commandId: string; result: CommandResult }> }> };
}
export interface CommandResult { commandId: string; revision: number; eventIds: string[] }
