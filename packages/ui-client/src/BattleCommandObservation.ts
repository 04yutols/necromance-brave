import type {BattleVisualBatch,BattleViewState,BattleVisualEvent,CombatSession} from '@necromance/core-runtime';

type Phase=1|2|null;
export type PlaybackStopReason='USER_SKIP'|'SPEED_SKIP'|'HIDDEN'|'PAGEHIDE'|'SCENE_CLEAR'|'SCENE_DETACHED'|'ERROR';
type Status='NOT_STARTED'|'NO_EVENTS'|'UNAVAILABLE'|'COMPLETED'|'SKIPPED'|'INTERRUPTED'|'ERROR';
type Enemy={id:string;rank:string;phase:Phase;hp:number;maxHp:number;intent:{nodeId:string;remainingCounts:number}|null};
type PhaseChange={eventIndex:number;enemyId:string;from:Phase;to:Phase;count:number};
type Transition={eventIndex:number;playbackIndex:number|null;enemyId:string;from:Phase;to:Phase;renderedFrames:number;firstRenderedPhase:Phase;lastRenderedPhase:Phase;clipCompleted:boolean;completed:boolean};
const phase=(enemy:{definition:{rank:string};phase2?:boolean}):Phase=>enemy.definition.rank==='FLOOR_BOSS'?(enemy.phase2?2:1):null;
const renderedPhase=(value:string|undefined):Phase=>value==='1'?1:value==='2'?2:null;
function viewEnemy(enemy:BattleViewState['enemy']):Enemy{return{id:enemy.id,rank:enemy.definition.rank,phase:phase(enemy),hp:enemy.hp,maxHp:enemy.maxHp,intent:enemy.intent?{nodeId:enemy.intent.node.id,remainingCounts:enemy.intent.remainingCounts}:null};}
export function observeCombatEnemy(combat:CombatSession|undefined):Enemy|null{
 if(!combat)return null;const e=combat.enemy;return{id:e.id,rank:e.definition.rank,phase:phase(e),hp:e.hp,maxHp:e.maxHp,intent:e.charging?{nodeId:e.charging.id,remainingCounts:e.waitCount}:null};
}
function changes(before:BattleViewState,events:BattleVisualEvent[]):PhaseChange[]{
 let prior=phase(before.enemy);const rows:PhaseChange[]=[];
 // Attack placeholders may already contain the resolved phase. Explicit phase
 // events, rather than those updated attack snapshots, advance this cursor.
 events.forEach((e,index)=>{if(e.kind==='PHASE_CHANGE'){const to=phase(e.after.enemy);rows.push({eventIndex:index,enemyId:e.after.enemy.id,from:prior,to,count:e.after.count});prior=to;}});
 return rows;
}

/** Read-only, opt-in observations of resolved events and callbacks that drew them. */
export class BattleCommandObservation {
 private readonly resolution;
 private readonly playback:{status:Status;reason:string|null;speed:'NORMAL'|'FAST'|'SKIP'|null;reducedMotion:boolean|null;sceneReady:boolean;bossRenderer:boolean;finalRenderedPhase:Phase;transitions:Transition[]};
 constructor(batch:BattleVisualBatch|undefined){
  const casts=new Map<string,NonNullable<BattleVisualEvent['enemyAction']>>();for(const e of batch?.events??[])if(e.enemyAction)casts.set(e.enemyAction.castId,e.enemyAction);
  const enemyActions=[...casts.values()].map(e=>({castId:e.castId,enemyId:e.enemyId,nodeId:e.node.id,results:e.results.map(r=>({actorId:r.actorId,hpBefore:r.hpBefore,hpAfter:r.hpAfter,hits:[...r.hits],parried:r.parried,evaded:r.evaded}))}));
  const switchEntries=(batch?.events??[]).flatMap((e,eventIndex)=>e.switchEntry?[{eventIndex,actorId:e.actorId,damage:e.damage,hits:e.hits,frontIds:e.after.party.filter(a=>a.front).map(a=>a.id)}]:[]);
  this.resolution=batch?{switchEntries,before:viewEnemy(batch.before.enemy),after:viewEnemy(batch.after.enemy),eventCount:batch.events.length,omittedEvents:batch.omitted,phaseChanges:changes(batch.before,batch.events),enemyActions}:null;
  this.playback={status:'NOT_STARTED',reason:null,speed:null,reducedMotion:null,sceneReady:false,bossRenderer:false,finalRenderedPhase:null,transitions:(this.resolution?.phaseChanges??[]).map(e=>({...e,playbackIndex:null,renderedFrames:0,firstRenderedPhase:null,lastRenderedPhase:null,clipCompleted:false,completed:false}))};
 }
 configure(speed:'NORMAL'|'FAST'|'SKIP',reducedMotion:boolean,sceneReady:boolean,bossRenderer:boolean){Object.assign(this.playback,{speed,reducedMotion,sceneReady,bossRenderer});}
 plan(before:BattleViewState,events:BattleVisualEvent[]){
  const grouped=changes(before,events);
  this.playback.transitions.forEach((row,index)=>{const e=grouped[index];if(e&&e.enemyId===row.enemyId&&e.from===row.from&&e.to===row.to)row.playbackIndex=e.eventIndex;});
 }
 frame(index:number,host:HTMLElement|undefined){
  const row=this.playback.transitions.find(e=>e.playbackIndex===index),p=renderedPhase(host?.dataset.bossPhase);
  if(!row||!this.playback.bossRenderer||host?.dataset.bossStage!=='TRANSITION'||p===null)return;
  row.renderedFrames++;row.firstRenderedPhase??=p;row.lastRenderedPhase=p;
 }
 clipCompleted(index:number){const row=this.playback.transitions.find(e=>e.playbackIndex===index);if(row){row.clipCompleted=true;row.completed=row.renderedFrames>0&&row.to!==null&&row.lastRenderedPhase===row.to;}}
 stop(status:Status,reason:string|null=null){if(this.playback.status!=='ERROR'){this.playback.status=status;this.playback.reason=reason;}}
 finalFrame(host:HTMLElement|undefined){if(this.playback.bossRenderer)this.playback.finalRenderedPhase=renderedPhase(host?.dataset.bossPhase);}
 fail(){this.playback.status='ERROR';this.playback.reason='ERROR';}
 read(){
  const expected=this.resolution?.phaseChanges,fullyObserved=!!expected?.length&&this.resolution?.omittedEvents===0&&this.playback.status==='COMPLETED'&&this.playback.sceneReady&&this.playback.bossRenderer&&this.playback.finalRenderedPhase===2&&expected.every(e=>e.from===1&&e.to===2)&&this.playback.transitions.every(e=>e.completed);
  return structuredClone({version:'battle-command-observation-1' as const,resolution:this.resolution,playback:this.playback,phaseTransition:expected?.length?{resolvedCount:expected.length,completedClips:this.playback.transitions.filter(e=>e.completed).length,fullyObserved}:null,limits:{resolvedEventIsNotVisualCompletion:true,renderCallbacksAreNotPresentedFrames:true}});
 }
}
