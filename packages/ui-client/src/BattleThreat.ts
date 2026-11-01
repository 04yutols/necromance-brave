import type {BattleViewState,BattleVisualEvent} from '@necromance/core-runtime';

type Enemy=Pick<BattleViewState['enemy'],'hp'|'intent'|'breakRemaining'|'activePostDelay'|'parryRemaining'|'parryReady'>;
/** Read-only copy for both the initial UI and the current observed animation state. */
export function battleThreat(e:Enemy){
 if(e.hp<=0)return{visible:false,kind:'defeated',label:'撃破',detail:'',hint:'',heading:'敵を倒した'};
 if((e.breakRemaining??0)>0)return{visible:true,kind:'break',label:'体勢崩し',detail:`あと${e.breakRemaining}カウント`,hint:'今なら与えるダメージが2倍になる',heading:'敵の体勢を崩した！'};
 if(e.intent){const rule=e.intent.node.targetRule,scope=rule==='ALL'?'全体攻撃':rule==='FRONT'?'前衛への攻撃':'単体攻撃';return{visible:true,kind:'charge',label:`${scope} ・ あと${e.intent.remainingCounts}カウント`,detail:e.intent.node.name,hint:e.parryReady?'受け流しが狙える':rule==='ALL'?'生存中の味方全員が対象':rule==='FRONT'?'前衛の味方が対象':'狙う相手は発動時に決まる',heading:e.parryReady?'受け流しが狙える':'敵が技を準備している'};}
 if((e.parryRemaining??0)>0)return{visible:true,kind:'parry',label:'敵の構え',detail:`敵が受け流しの構え（あと${e.parryRemaining}カウント）`,hint:'',heading:undefined};
 if((e.activePostDelay??0)>0)return{visible:true,kind:'opening',label:'攻撃の隙',detail:`あと${e.activePostDelay}カウント`,hint:'敵が体勢を戻している',heading:'攻撃のチャンス'};
 return{visible:false,kind:'normal',label:'',detail:'',hint:'',heading:undefined};
}
export interface IncomingTarget {id:string;state:'incoming'|'hit'|'parry'|'evaded';text:string;description:string}
export function incomingTargets(e:BattleVisualEvent|undefined,u:number,timing:{duration:number;impacts:number[];stops:number[]}|undefined):IncomingTarget[]{
 if(!e?.enemyAction||!timing)return[];
 const time=Math.floor(u*timing.duration),beat=timing.impacts.reduce((n,t,index)=>time>=t?index:n,-1);
 return e.enemyAction.results.flatMap<IncomingTarget>(target=>{
  if(target.hpBefore<=0)return[];
  // Outcomes stay hidden until the first recorded impact, including parry and evasion.
  if(beat<0)return[{id:target.actorId,state:'incoming' as const,text:'対象',description:'この攻撃の対象'}];
  if(time>timing.impacts[beat]+timing.stops[beat]+160)return[];
  if(target.parried)return beat===0?[{id:target.actorId,state:'parry' as const,text:'受け流し',description:'受け流しに成功'}]:[];
  if(target.evaded)return beat===0?[{id:target.actorId,state:'evaded' as const,text:'回避',description:'攻撃を回避'}]:[];
  return target.hits[beat]!==undefined?[{id:target.actorId,state:'hit' as const,text:'命中',description:`${beat+1}撃目が命中`}]:[];
 });
}
export function syncIncomingTargets(scope:Element|undefined|null,targets:IncomingTarget[]){
 scope?.querySelectorAll<HTMLElement>('[data-battle-actor]').forEach(card=>{
  const target=targets.find(t=>t.id===card.dataset.battleActor),label=card.querySelector<HTMLElement>('[data-incoming-label]');
  if(target)card.dataset.incomingState=target.state;else delete card.dataset.incomingState;
  if(label){label.hidden=!target;label.textContent=target?.text??'';if(target)label.setAttribute('aria-label',target.description);else label.removeAttribute('aria-label');}
 });
}
