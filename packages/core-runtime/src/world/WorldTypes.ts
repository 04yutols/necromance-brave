import type { AuthoredFloorDefinition, CpuPolicyId, WorldMode } from '@necromance/cardinal-engine';
import type { GameSave, FloorProgress } from '../store/GameSaveStore.js';
import type { PartyQuestSaveState } from '../dungeon/PartyQuestManager.js';
import type { AllyAction } from '../ai/AllyCombatAIEngine.js';

export type WorldCommand =
  | { kind:'ACCEPT_QUEST'|'CLAIM_QUEST'; id:string }
  | { kind:'START_SPOT'; spot:number; depth?:number }
  | { kind:'SELECT_NODE'; nodeId:string }
  | { kind:'BEGIN_BOSS'|'RETURN_TOWN'|'TOWN_BATCH'|'SWITCH'|'RETREAT_BOSS' }
  | { kind:'COMBAT_OPERATION'; action?:AllyAction }
  | { kind:'MOVE_FLOOR'; floor:number }
  | { kind:'WAIT'; ticks:number }
  | { kind:'BUY_POTION'; potion:'hp'|'cleanse' }
  | { kind:'BUY_WEAPON'|'EQUIP_WEAPON'|'SELL_WEAPON'|'FORGE'; id:string }
  | { kind:'COOK'; grade:'BASIC'|'MID'|'PREMIUM' }
  | { kind:'RESOLVE_CHEST'; choice:'DISARM'|'OPEN' }
  | { kind:'ALLOCATE_STAT'; stat:'STR'|'VIT'|'AGI'|'DEX' };
export type InternalCommand = WorldCommand | {kind:'CPU_DECIDE'};
export interface WorldAction { id:string; partyId:string; seq:number; due:number; phase:'SETTLEMENT'|'ARRIVAL'|'COMMAND'|'DECISION'; command:InternalCommand }
export interface WorldReceipt { clientCommandId:string; actionSeq:number; status:'SCHEDULED'|'SETTLED'|'REJECTED'; code?:string; settledAt?:number }
export interface WorldEnvelope { worldId:string; partyId:string; clientCommandId:string; expectedRevision:number; expectedPartyActionSeq:number; command:WorldCommand }
export interface WorldEvent { id:string; seq:number; tick:number; partyId:string; floor:number; kind:'BOSS_SEALED'|'BOSS_DEFEATED'|'PARTY_RETURNED'|'QUEST_CLAIMED'|'PARTY_ENTERED_FLOOR'; causeActionId:string }
export interface WorldBoss {
  state:'AVAILABLE'|'ENGAGED'|'DEFEATED'; sealed:boolean; attemptSeq:number;
  sealRecord?:{eventId:string;partyId:string;tick:number};
  partyId?:string; encounterId?:string; compiledDigest?:string; defeatedAt?:number; eventId?:string;
  lastContention?:{tick:number;candidates:string[];winner:string;seed:number};
}
export interface WorldParty {
  id:string; controller:'HUMAN'|'CPU'; mode:WorldMode; policyId:CpuPolicyId;
  profile:Omit<GameSave['profile'],'accountId'|'masterSeed'|'floorDefinitions'|'partyQuests'>;
  inventory:GameSave['inventory']; run:GameSave['run']; journal:string[];
  floors:Record<string,FloorProgress>; quests:PartyQuestSaveState;
  actionSeq:number; lastSettledActionSeq:number; pending?:WorldAction;
  recentReceipts:WorldReceipt[]; status:'IDLE'|'BUSY'|'WAITING_INPUT';
  townVisitSeq:number; lastProcessedTownVisitSeq:number;
  planner:{ goalKey?:string; riskyForgeAttempts:number; allocationCursor:number; lastDiagnostic?:string };
  knowledge:{monsterObservations:Record<string,{wins:number;losses:number}>;knownFloors:number[];knownParties?:Record<string,{observedAt:number;floor:number;name:string;level:number;weaponName:string;weaponPlus:number}>};
  battleDriver?:{encounterId:string;operationCount:number;boss:boolean};
}
export interface WorldSaveV3 {
  version:3; kind:'COMPETITIVE'; revision:number; accountId:number; humanPartyId:string;
  floorDefinitions:AuthoredFloorDefinition[];
  world:{id:string;seed:number;rulesDigest:string;masterDataDigest:string;tick:number;requestedTick:number;foregroundRemainderMs:number;globalMaxOpenFloor:number;eventSeq:number;recentEvents:WorldEvent[];bosses:Record<string,WorldBoss>;commandQueue:WorldAction[]};
  parties:Record<string,WorldParty>;
}
export interface WorldCheckpointV2 { schemaVersion:2; saveVersion:3; masterDataDigest:string; worldRulesDigest:string; save:WorldSaveV3 }
export type WorldPauseReason='MANUAL'|'HIDDEN'|'SETTINGS'|'NARRATIVE'|'SAVE_FAILED'|'SAVE_CONFLICT'|'SIMULATION_FAULT';
export class WorldRuntimeError extends Error {
  constructor(public readonly code:string,message=code){super(message);this.name='WorldRuntimeError';}
}

export function worldInteger(value:unknown,min=0,max=Number.MAX_SAFE_INTEGER):asserts value is number{if(!Number.isSafeInteger(value)||(value as number)<min||(value as number)>max)throw new WorldRuntimeError('INVALID_STATE');}
