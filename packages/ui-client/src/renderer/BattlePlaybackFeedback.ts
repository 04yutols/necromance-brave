import type {BattleVisualEvent} from '@necromance/core-runtime';
import type {BattlePlaybackClip} from './BattlePlaybackPlan.js';

/** Presentation feedback follows the observed actor and display clock, never the selected command. */
export function battlePlaybackFeedback(event:BattleVisualEvent,clip:BattlePlaybackClip,time:number,index:number,total:number,chosenCommand?:string){
 const role=event.after.party.find(a=>a.id===event.actorId)?.role??'ENEMY';
 const actor=role==='PLAYER'?'PLAYER':role==='ENEMY'?'ENEMY':'ALLY';
 const name=role==='PLAYER'&&index===0&&chosenCommand?chosenCommand:({PLAYER:'自分の行動',DPS:'攻撃役の行動',TANK:'守備役の行動',HEAL:'回復役の行動',ENEMY:'敵の行動'} as const)[role];
 const beat=clip.impacts.reduce((last,hit,n)=>time>=hit?n:last,-1);
 const results=event.enemyAction?.results,evaded=!!results?.length&&results.every(r=>r.evaded),parried=!!results?.length&&results.every(r=>r.parried);
 const noSwitchDamage=event.switchEntry&&event.hits===0&&event.damage===0;
 const stage=event.kind==='PHASE_CHANGE'?'形態変化':beat<0?'構え':time<=clip.impacts[beat]+clip.stops[beat]?noSwitchDamage?'ダメージなし':evaded?'回避':parried?'受け流し':'命中':beat===clip.impacts.length-1?'戻り':'連撃';
 return{actor,name,stage,description:`実行中 ${index+1} / ${total} ・ ${stage}`};
}
