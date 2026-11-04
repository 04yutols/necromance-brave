import type {BattleViewState,BattleVisualEvent} from '@necromance/core-runtime';
const victimId=(e:BattleVisualEvent)=>e.kind==='PARRY'?e.actorId:e.targetId;

/** Only local display copies are grouped; journal entries and saved combat are never rewritten. */
export function groupObservedEnemyEvents(before:BattleViewState,events:BattleVisualEvent[],accept:(e:BattleVisualEvent)=>boolean){
 const out:BattleVisualEvent[]=[];let phase=before.enemy.phase2??false;
 for(let n=0;n<events.length;n++){
  const e=structuredClone(events[n]);if(e.kind==='PHASE_CHANGE'){phase=true;out.push(e);continue;}
  const deferred:BattleVisualEvent[]=[];
  if(e.enemyAction&&accept(e)){
   const cast=e.enemyAction.castId;let lastIndex=n;for(let k=n+1;k<events.length;k++)if(events[k].enemyAction?.castId===cast)lastIndex=k;const span=events.slice(n,lastIndex+1),canDefer=span.every(v=>v.enemyAction?.castId===cast||v.kind==='ATTACK'&&v.label==='反撃'),members:BattleVisualEvent[]=[e],hpBeforeCounter=e.after.enemy.hp;
   if(canDefer){for(let k=n+1;k<=lastIndex;k++)if(events[k].enemyAction?.castId===cast)members.push(structuredClone(events[k]));else deferred.push(structuredClone(events[k]));n=lastIndex;}
   else while(n+1<events.length&&['HURT','PARRY'].includes(events[n+1].kind)&&events[n+1].enemyAction?.castId===cast)members.push(structuredClone(events[++n]));
   const ids=new Set(members.map(victimId));e.after=members.at(-1)!.after;e.enemyAction.results=e.enemyAction.results.filter(r=>ids.has(r.actorId));e.damage=e.enemyAction.results.reduce((sum,r)=>sum+r.hits.reduce((a,b)=>a+b,0),0);e.hits=e.enemyAction.node.execution?.hitCount??1;if(e.kind==='PARRY'&&e.enemyAction.results.some(r=>r.hits.length)){e.kind='HURT';e.actorId=e.enemyAction.enemyId;e.targetId=e.enemyAction.results.find(r=>r.hits.length)!.actorId;}
   if(deferred.length)e.after.enemy.hp=hpBeforeCounter;
  }
  e.after.enemy.phase2=phase;out.push(e);
  // A counter is the response to the completed enemy action. Keep every settled party HP.
  for(const counter of deferred){counter.after.party=structuredClone(e.after.party);counter.after.enemy.phase2=phase;counter.after.enemy.breakGauge=e.after.enemy.breakGauge;out.push(counter);}
 }
 return out;
}

