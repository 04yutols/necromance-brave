import type {BattleVisualBatch,CombatSession} from '@necromance/core-runtime';
export interface BattleStudyRecord {
 version:'battle-study-probe-1';batch:BattleVisualBatch;snapshot:ReturnType<CombatSession['snapshot']>;
 actorPresentationPlan:unknown;clocks:unknown;
}
export interface BattleStudyBridge {read():BattleStudyRecord}
declare global {interface Window {necromanceBattleStudy?:BattleStudyBridge}}
