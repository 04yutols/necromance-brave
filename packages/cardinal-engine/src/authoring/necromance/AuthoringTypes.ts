import type { NecromanceFoundationIntent } from '../../necromance/NecromanceTypes.js';

export type AuthoringScope = 'PERSONAL_STORY' | 'SHARED_OPTIONAL' | 'FACTION_JOB' | 'REPEATABLE_EXPLORATION';
export interface AuthoringOwner { kind: 'PROTAGONIST' | 'WORLD' | 'FACTION'; id: string }
export interface AuthoringEvent {
  id: string; scope: AuthoringScope; owner: AuthoringOwner; beatId: string | null;
  requiresEventIds: string[]; requiresFacts: string[]; grantsFacts: string[];
  irreversible: 'NONE' | 'VILLAGE_ABANDONED' | 'KNIGHT_DEAD' | 'DEPUTY_EXECUTED' | 'PREDECESSOR_RELEASED' | 'MONARCH_DEAD';
}
export interface AuthoringFaction {
  id: string; templateId: 'B0_RECOVERY_SUPPLY'; home: 'B0'; knownDepths: number[];
  members: { id: string; role: 'GUARD' | 'SCOUT' | 'CARRIER' }[];
  resources: { rations: number; medicine: number; cargo: number };
}
export interface AuthoringTerm { id: string; kind: 'ENCOUNTER' | 'OBJECT' | 'LOCATION' | 'ITEM' | 'MATERIAL'; label: string; requiresFacts: string[] }
export interface AuthoringNarrative {
  id: string; eventId: string; phase: 'BEFORE' | 'AFTER'; channel: 'SCENE' | 'RUMOR' | 'NOTICE';
  speaker: { kind: 'NARRATOR' | 'PROTAGONIST' | 'COMPANION_SOUL' | 'UNDEAD' | 'FACTION_MEMBER'; id: string | null };
  requiresFacts: string[]; usesFacts: string[]; text: string;
  bindings: Record<string, { kind: 'UNDEAD' | 'TERM'; id: string }>;
}
export interface NecromanceAuthoringIntent {
  authoringVersion: string; id: string; seed: number;
  location: { chapterId: string; regionId: string; depth: number | null };
  foundation: NecromanceFoundationIntent; abilityIds: string[]; externalFacts: string[];
  events: AuthoringEvent[]; factions: AuthoringFaction[]; terms: AuthoringTerm[]; narrative: AuthoringNarrative[];
}
export interface NecromanceNarrativeView {
  viewerId: string; knownFacts: string[];
  completedEvents: { eventId: string; owner: AuthoringOwner; resultId: string }[];
  observedResultIds: string[]; deployedIds: string[]; dispersedIds: string[];
}
