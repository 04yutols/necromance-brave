import {CardinalBossPresentation,renderBossEffects,type BossPresentationRecipe,type BossMotion,type BossEffectTarget} from '@necromance/cardinal-engine';
import type {BattleViewState,BattleVisualEvent} from '@necromance/core-runtime';
import type {loadCombatMaterials} from './CombatMaterials.js';
type Point=[number,number];
type Materials=Awaited<ReturnType<typeof loadCombatMaterials>>;
export interface BossSceneLayout {enemyX:number;ground:number;scale:number;height:number;idleTime:number;deathStart:number;impact:number;detailed:boolean;position:(id:string)=>Point}
const smooth=(n:number)=>{const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t);};
const victimId=(e:BattleVisualEvent)=>e.kind==='PARRY'?e.actorId:e.targetId;

/** Only local display copies are grouped; journal entries and saved combat are never rewritten. */
export function groupBossEvents(before:BattleViewState,events:BattleVisualEvent[],bosses=new CardinalBossPresentation()){
 const out:BattleVisualEvent[]=[];let phase=before.enemy.phase2??false;
 for(let n=0;n<events.length;n++){
  const e=structuredClone(events[n]);if(e.kind==='PHASE_CHANGE'){phase=true;out.push(e);continue;}
  const deferred:BattleVisualEvent[]=[];
  if(e.enemyAction&&bosses.motion(e.enemyAction.node)){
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

export class BossBattleScene {
 private readonly recipes=new Map<number,BossPresentationRecipe>();
 private readonly images=new Map<string,OffscreenCanvas>();
 private last?:{frame:ReturnType<CardinalBossPresentation['renderFrame']>;x:number;y:number;time:number;motion?:BossMotion;event?:BattleVisualEvent;layout:BossSceneLayout};
 private effects?:ReturnType<typeof renderBossEffects>;
 public constructor(private readonly materials:Materials,private readonly seed:number,private readonly enemyId:string){}
 private recipe(state:BattleViewState){const phase=state.enemy.phase2?2:1;let r=this.recipes.get(phase);if(!r){r=this.materials.bosses.recipe({seed:this.seed,enemyId:this.enemyId,phase,profile:'FLOOR_1_EXECUTIONER'});this.recipes.set(phase,r);}return r;}
 public timing(e:BattleVisualEvent){if(e.kind==='PHASE_CHANGE')return{duration:760,impacts:[0],stops:[0]};const motion=e.enemyAction&&this.materials.bosses.motion(e.enemyAction.node);return motion?this.materials.bosses.timing(motion):undefined;}
 public state(e:BattleVisualEvent,u:number){
  const timing=this.timing(e);if(!timing||!e.enemyAction||u>=1)return e.after;const time=u*timing.duration,out=structuredClone(e.after);
  for(const r of e.enemyAction.results){const actor=out.party.find(a=>a.id===r.actorId);if(actor)actor.hp=r.hpBefore-r.hits.reduce((sum,damage,n)=>sum+(time>=(timing.impacts[n]??Infinity)?damage:0),0);}
  return out;
 }
 private image(key:string,pixels:Uint8ClampedArray,width:number,height:number){let image=this.images.get(key);if(!image||image.width!==width||image.height!==height){image=new OffscreenCanvas(width,height);this.images.set(key,image);}image.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);return image;}
 public drawEnemy(ctx:CanvasRenderingContext2D,host:HTMLElement,state:BattleViewState,event:BattleVisualEvent|undefined,u:number,l:BossSceneLayout){
  const r=this.recipe(state),motion=event?.enemyAction&&this.materials.bosses.motion(event.enemyAction.node),timing=event&&this.timing(event),defeat=event?.kind==='ATTACK'&&state.enemy.hp<=0&&u>=l.deathStart;
  const scope=host.closest('.battle-screen'),status=scope?.querySelector<HTMLElement>('[data-boss-action]'),tell=scope?.querySelector<HTMLElement>('[data-boss-telegraph]');if(status){status.hidden=!timing;const name=status.querySelector('[data-boss-action-name]'),kind=status.querySelector('[data-boss-action-scope]'),stateText=status.querySelector('[data-boss-action-state]');if(name)name.textContent=event?.kind==='PHASE_CHANGE'?event.label??'第2段階':event?.enemyAction?.node.name??'';if(kind)kind.textContent=event?.kind==='PHASE_CHANGE'?'形態変化':event?.enemyAction?.node.targetRule==='ALL'?'全体攻撃':event?.enemyAction?.node.targetRule==='FRONT'?'前衛への攻撃':'単体攻撃';if(stateText)stateText.textContent=event?.kind==='PHASE_CHANGE'?'新たな構えへ':motion==='FOUR_CUT'?this.materials.bosses.timing(motion).impacts.some(t=>t<=u*timing!.duration)?`${Math.min(4,this.materials.bosses.timing(motion).impacts.filter(t=>t<=u*timing!.duration).length)}撃目 / 全4撃`:'構え':'発動中';}if(tell)tell.hidden=!!timing||!state.enemy.intent;
  if(l.detailed&&!defeat){this.last=undefined;this.effects=undefined;return false;}
  const intent=state.enemy.intent,action=defeat?'DEFEAT':event?.kind==='PHASE_CHANGE'?'TRANSITION':motion?'ATTACK':!event&&intent?'CHARGE':event?.kind==='ATTACK'&&event.damage>0&&u>=l.impact?'HURT':'IDLE',time=defeat?Math.floor((u-l.deathStart)/(1-l.deathStart)*640):timing?Math.floor(u*timing.duration):action==='HURT'?Math.floor((u-l.impact)*1000):l.idleTime,frame=this.materials.bosses.renderFrame(r,action,time,{motion:motion??'CLEAVE',progress:intent?Math.max(0,Math.min(1,1-intent.remainingCounts/Math.max(intent.node.telegraphCounts,intent.remainingCounts))):0}),pose=this.materials.catalog.enemies[r.asset].poses.IDLE;
  let x=l.enemyX-(pose.x+pose.width/2)*l.scale,y=l.ground-208*l.scale;
  if(motion&&motion!=='FOUR_CUT'&&event?.enemyAction?.results.length){
   const target=event.enemyAction.results[0],[vx,vy]=l.position(target.actorId),point:Point=[vx+(target.parried?17:14*l.scale),vy-(target.parried?43:45)],p=this.materials.bosses.timing(motion),hit=this.materials.bosses.renderFrame(r,'ATTACK',p.impacts[0],{motion}),fraction=p.impacts[0]/p.duration,entry=smooth(u/fraction)*(1-smooth((u-.72)/.28)),vertical=smooth(u/fraction)*(1-smooth((u-fraction-p.stops[0]/p.duration)/.2));
   x+=(point[0]-hit.contact[0]*l.scale-x)*entry;y+=(point[1]-hit.contact[1]*l.scale-y)*vertical;host.dataset.bossContact=JSON.stringify({actual:[x+frame.contact[0]*l.scale,y+frame.contact[1]*l.scale],target:point});
  }else delete host.dataset.bossContact;
  ctx.save();ctx.globalAlpha=frame.opacity*(state.enemy.hp<=0&&!event?0:1);const center=(frame.feet[0][0]+frame.feet[1][0])/2;ctx.fillStyle='#07101188';ctx.beginPath();ctx.ellipse(x+center*l.scale,y+208*l.scale,40*l.scale,6*l.scale,0,0,Math.PI*2);ctx.fill();ctx.drawImage(this.image('body',frame.pixels,256,224),x,y,256*l.scale,224*l.scale);ctx.restore();
  host.dataset.bossPhase=String(r.phase);host.dataset.bossStage=frame.stage;host.dataset.bossBeat=String(frame.beat);this.last={frame,x,y,time,motion,event,layout:l};this.effects=undefined;
  if(!event&&intent){for(const actor of state.party.filter(a=>a.hp>0&&(intent.node.targetRule==='ALL'||intent.node.targetRule==='FRONT'&&a.front))){const [ax,ay]=l.position(actor.id);ctx.strokeStyle=actor.role==='PLAYER'&&state.enemy.parryReady?'#a5d6c8b8':'#d6a17399';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ax,ay+2,23*l.scale,5*l.scale,0,0,Math.PI*2);ctx.stroke();}}
  return true;
 }
 public recoil(id:string,event:BattleVisualEvent,u:number){const motion=event.enemyAction&&this.materials.bosses.motion(event.enemyAction.node),result=event.enemyAction?.results.find(r=>r.actorId===id);if(!motion||!result)return 0;const p=this.materials.bosses.timing(motion),time=u*p.duration;let offset=0;for(let n=0;n<result.hits.length;n++){const age=time-p.impacts[n]-p.stops[n];if(age>=0&&age<150)offset=-Math.sin(Math.PI*age/150)*(motion==='HEAVY'||n===3?4:2);}return offset;}
 public drawEffects(ctx:CanvasRenderingContext2D,state:BattleViewState,layer:'back'|'front'){
  const last=this.last;if(!last?.motion||!last.event?.enemyAction)return;const{layout:l,event:e,frame,x,y,time,motion}=last,p=this.materials.bosses.timing(motion);let beat=-1;for(let n=0;n<p.impacts.length;n++)if(time>=p.impacts[n]-110)beat=n;
  if(!this.effects){const targets:BossEffectTarget[]=e.enemyAction!.results.filter(r=>r.hits[beat]!==undefined||beat===0&&(r.parried||r.evaded)).map(r=>{const [vx,vy]=l.position(r.actorId);return{point:[vx+14*l.scale+this.recoil(r.actorId,e,time/p.duration),vy-45],damage:r.hits[beat]??0,parried:r.parried,evaded:r.evaded};});this.effects=renderBossEffects({width:384,height:l.height,time,motion,source:[x+frame.edge[0]*l.scale,y+frame.edge[1]*l.scale],targets,faces:state.party.map(a=>{const[px,py]=l.position(a.id);return[px-21*l.scale,py-94*l.scale,42*l.scale,43*l.scale] as const;})});}
  ctx.drawImage(this.image(layer,this.effects[layer],384,l.height),0,0);
 }
 public overlay(ctx:CanvasRenderingContext2D,event:BattleVisualEvent,u:number){
  const timing=this.timing(event);if(!timing)return false;const last=this.last,time=u*timing.duration,beat=timing.impacts.reduce((n,t,index)=>time>=t?index:n,-1);
  if(last&&event.enemyAction&&beat>=0){const age=time-timing.impacts[beat];if(age<timing.stops[beat]+160)for(const r of event.enemyAction.results){const damage=r.hits[beat],text=r.parried?(beat===0?'受け流し':''):r.evaded?(beat===0?'回避':''):damage===undefined?'':String(damage);if(!text)continue;const [x,y]=last.layout.position(r.actorId);ctx.font=damage===undefined?'bold 11px sans-serif':'bold 16px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#081014';ctx.fillStyle=r.parried?'#badfd4':r.evaded?'#d2d5c9':'#f2b097';const dx=Math.max(10,Math.min(326,x+17)),dy=y-22-Math.max(0,age-timing.stops[beat])*.035;ctx.strokeText(text,dx,dy);ctx.fillText(text,dx,dy);}}
  return true;
 }
}
