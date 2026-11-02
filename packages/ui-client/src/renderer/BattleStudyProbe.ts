import type {BattleVisualBatch,CombatSession} from '@necromance/core-runtime';
export interface BattleStudyRecord {
 version:'battle-study-probe-1';batch:BattleVisualBatch;snapshot:ReturnType<CombatSession['snapshot']>;
 actorPresentationPlan:unknown;clocks:unknown;
}
export interface BattleStudyBridge {build():{commit:string;dirty:boolean};read():BattleStudyRecord;renderProfile():import('./BattleRenderProfile.js').BattleRenderReport|null}
declare global {interface Window {necromanceBattleStudy?:BattleStudyBridge}}
