import {TrapConditionManager as Traps,AuthorityEffectResolver as Authority,type CombatSession,type BattleVisualBatch} from '@necromance/core-runtime';

/** Presentation of the current rules; reading this never advances CTB or RNG. */
export function battleReactions(c:CombatSession){
 const p=c.party.find(a=>a.role==='PLAYER')!,out=c.party.find(a=>c.formation.isFront(a)&&a.activePostDelay>0),incoming=out?c.formation.responder(out,c.enemy):undefined;
 const rear=c.party.filter(a=>!c.formation.isFront(a)&&a.hp>0);
 const state=(enabled:boolean,code:string,hint:string)=>({enabled,code,hint});
 const swap=c.finished?state(false,'FINISHED','戦闘終了'):c.formation.switchCooldown>0?state(false,'COOLDOWN',`あと${c.formation.switchCooldown}c`):!out?state(false,'NO_POST_DELAY','スキル後に交代'):out.hp<=0?state(false,'DOWN','前衛が戦闘不能'):!Traps.canReact(out)?state(false,'FROZEN','凍結中'):c.formation.chain>=3?state(false,'CHAIN_LIMIT','連携終了'):!incoming?state(false,'NO_RESPONDER',!rear.length?'後衛が戦闘不能':rear.every(a=>a.sp<25)?'後衛25 SP不足':'後衛が行動不能'):state(true,'READY',c.formation.chain?`${c.formation.chain}段 / 25 SP`:'後衛25 SP');
 const parry=c.canPlayerParry?state(true,'READY','自分を守る / 10 SP'):c.finished?state(false,'FINISHED','戦闘終了'):p.hp<=0?state(false,'DOWN','戦闘不能'):p.sp<10?state(false,'SP','SP不足'):!c.formation.isFront(p)?state(false,'REAR','自分は後衛'):!Traps.canReact(p)?state(false,'FROZEN','凍結中'):p.parryRemaining>0?state(false,'STANCED','構え中'):!c.enemy.charging?state(false,'NO_TELEGRAPH','予兆を待つ'):state(false,'EARLY',`あと${Math.max(0,c.enemy.waitCount-Authority.parryWindow(p))}cで受付`);
 return{switch:{...swap,outgoingId:out?.id??null,incomingId:incoming?.id??null},parry:{...parry,remainingCounts:c.enemy.charging?c.enemy.waitCount:null,windowCounts:Authority.parryWindow(p)}};
}

export function parryOutcome(batch:BattleVisualBatch|undefined,playerId:string){
 if(!batch||batch.omitted)return'受け流し結果を確認できず';
 const casts=new Map((batch?.events??[]).flatMap(e=>e.enemyAction?[[e.enemyAction.castId,e.enemyAction] as const]:[])),hits=[...casts.values()].flatMap(c=>c.results);
 if(hits.some(r=>r.actorId===playerId&&r.parried))return'受け流し成功';
 if(hits.some(r=>r.actorId===playerId))return'受け流しは成立せず';
 if(hits.length)return'仲間への攻撃でした';
 return'受け流しの構え';
}
