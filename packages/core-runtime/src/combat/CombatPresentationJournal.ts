import type {MonsterDef,WeaponCategory,BehaviorNode} from '@necromance/cardinal-engine';
import type {GlobalEventBus,EnemyAttackObservation} from '../events/GlobalEventBus.js';
import type {AllyAction} from '../ai/AllyCombatAIEngine.js';
import type {CombatSession} from './CombatSession.js';
import type {CombatActor} from './types.js';

export interface BattleViewActor {
 id:string;name:string;role:CombatActor['role'];weapon:WeaponCategory;element:string;
 hp:number;maxHp:number;sp:number;maxSp:number;front:boolean;subEquipment:string;
}
export interface BattleViewState {
 enemy:{id:string;name:string;hp:number;maxHp:number;breakGauge:number;maxBreak:number;breakRemaining?:number;breakRecoveryRemaining?:number;activePostDelay?:number;parryRemaining?:number;definition:MonsterDef;mirror:boolean;phase2?:boolean;intent?:{node:BehaviorNode;remainingCounts:number};parryReady?:boolean};
 party:BattleViewActor[];count:number;targetId:string;
}
export interface BattleVisualEvent {
 kind:'ATTACK'|'HURT'|'PARRY'|'PHASE_CHANGE';actorId:string;targetId:string;damage:number;hits:number;
 weight:'NORMAL'|'LIGHT'|'MID'|'HEAVY';enemyAction?:EnemyAttackObservation;skillId?:string;label?:string;switchEntry?:boolean;after:BattleViewState;
}
export interface BattleVisualBatch {before:BattleViewState;after:BattleViewState;events:BattleVisualEvent[];omitted:number}

/** Transient, read-only observations. Never persisted and never a combat clock. */
export class CombatPresentationJournal {
 private combat?:CombatSession;
 private initial?:BattleViewState;
 private entries:BattleVisualEvent[]=[];
 private omitted=0;
 private pending=new Map<string,number>();
 private switches=new Set<string>();
 private readonly off:(()=>void)[];
 public constructor(bus:GlobalEventBus){
  this.off=[
   bus.on('ON_SKILL_CAST',p=>{if(!this.combat)return;const index=this.pending.get(p.actorId),old=index===undefined?undefined:this.entries[index];if(old){old.weight=p.kind;old.skillId=p.skillId;old.after=this.read(this.combat);}else this.add({kind:'ATTACK',actorId:p.actorId,targetId:this.combat.enemy.id,damage:0,hits:1,weight:p.kind,skillId:p.skillId,after:this.read(this.combat)},true);}),
   bus.on('ON_DAMAGE_CALC',p=>{const c=this.combat;if(!c||!c.party.some(a=>a.id===p.actorId))return;const index=this.pending.get(p.actorId),old=index===undefined?undefined:this.entries[index],after=this.read(c),authority=c.party.find(a=>a.id===p.actorId)?.authority,label=p.source==='AEGIS_COUNTER'?'反撃':p.skillId===authority?.skillUid&&authority?authority.ultimate.ultimateName:undefined;if(old){Object.assign(old,{damage:p.damage,hits:p.hits??1,skillId:p.skillId??old.skillId,label:label??old.label,after,switchEntry:this.switches.has(p.actorId)});this.pending.delete(p.actorId);}else this.add({kind:'ATTACK',actorId:p.actorId,targetId:p.targetId,damage:p.damage,hits:p.hits??1,weight:'NORMAL',skillId:p.skillId,label,switchEntry:this.switches.has(p.actorId),after});}),
   bus.on('ON_DAMAGE_TAKEN',p=>{if(!this.combat)return;this.add({kind:'HURT',actorId:p.sourceId,targetId:p.actorId,damage:p.damage,hits:1,weight:'NORMAL',after:this.read(this.combat)});}),
   bus.on('ON_PARRY_SUCCESS',p=>{if(!this.combat)return;this.add({kind:'PARRY',actorId:p.actorId,targetId:p.enemyId,damage:0,hits:1,weight:'NORMAL',after:this.read(this.combat)});}),
   bus.on('ON_ENEMY_ATTACK_RESOLVED',p=>this.observeEnemy(p)),
   bus.on('ON_BOSS_PHASE_2',()=>{const c=this.combat;if(c?.enemy.definition.rank==='FLOOR_BOSS')this.add({kind:'PHASE_CHANGE',actorId:c.enemy.id,targetId:c.enemy.id,damage:0,hits:0,weight:'HEAVY',label:c.enemy.definition.phase2Concept,after:this.read(c)});}),
   bus.on('ON_SWITCH_ENTRY',p=>{const c=this.combat;if(!c)return;this.switches.add(p.actorId);this.add({kind:'ATTACK',actorId:p.actorId,targetId:c.enemy.id,damage:0,hits:0,weight:'NORMAL',switchEntry:true,after:this.read(c)},true);})
  ];
 }
 private observeEnemy(p:EnemyAttackObservation){
  const c=this.combat;if(!c||p.enemyId!==c.enemy.id)return;
  for(const result of p.results){let entry:BattleVisualEvent|undefined;for(let n=this.entries.length-1;n>=0;n--){const e=this.entries[n];if(!e.enemyAction&&(result.parried?e.kind==='PARRY'&&e.actorId===result.actorId&&e.targetId===p.enemyId:e.kind==='HURT'&&e.actorId===p.enemyId&&e.targetId===result.actorId)){entry=e;break;}}
   if(!entry){entry={kind:result.parried?'PARRY':'HURT',actorId:result.parried?result.actorId:p.enemyId,targetId:result.parried?p.enemyId:result.actorId,damage:result.hits.reduce((a,b)=>a+b,0),hits:result.hits.length,weight:'NORMAL',after:this.read(c)};this.add(entry);}
   if(entry)entry.enemyAction=structuredClone(p);
  }
 }
 public read(c:CombatSession):BattleViewState{return{enemy:{id:c.enemy.id,name:c.enemy.name,hp:c.enemy.hp,maxHp:c.enemy.maxHp,breakGauge:c.enemy.breakGauge,maxBreak:c.enemy.maxBreak,breakRemaining:c.enemy.breakRemaining,breakRecoveryRemaining:c.enemy.breakRecoveryRemaining,activePostDelay:c.enemy.activePostDelay,parryRemaining:c.enemy.parryRemaining,definition:structuredClone(c.enemy.definition),mirror:c.mirrorMode,phase2:c.enemy.phase2,intent:c.enemy.charging?{node:structuredClone(c.enemy.charging),remainingCounts:c.enemy.waitCount}:undefined,parryReady:c.canPlayerParry},party:c.party.map(a=>({id:a.id,name:a.name,role:a.role,weapon:a.weaponType,element:a.element,hp:a.hp,maxHp:a.maxHp,sp:a.sp,maxSp:a.maxSp,front:c.formation.isFront(a),subEquipment:a.authority?.subEquipment??'EMPTY'})),count:c.timeline.count,targetId:c.targetId};}
 public begin(c:CombatSession,action?:AllyAction){
  this.cancel();this.combat=c;this.initial=this.read(c);
  const actor=c.nextActor();if(actor?.role==='PLAYER'&&action&&['NORMAL','SKILL','LIGHT','MID','HEAVY','SOUL','ULTIMATE'].includes(action.kind))this.add({kind:'ATTACK',actorId:actor.id,targetId:c.enemy.id,damage:0,hits:1,weight:action.kind==='HEAVY'||action.kind==='ULTIMATE'?'HEAVY':action.kind==='MID'||action.kind==='SOUL'?'MID':action.kind==='LIGHT'?'LIGHT':'NORMAL',skillId:action.skillId,label:action.kind==='SOUL'?'ソウル解放':action.kind==='ULTIMATE'?actor.authority?.ultimate.ultimateName:undefined,after:this.read(c)},true);
 }
 private add(e:BattleVisualEvent,pending=false){if(this.entries.length>=64){this.omitted++;return;}if(pending)this.pending.set(e.actorId,this.entries.length);this.entries.push(e);}
 public finish():BattleVisualBatch|undefined{
  const batch=this.combat&&this.initial&&this.entries.length?{before:this.initial,after:this.read(this.combat),events:this.entries,omitted:this.omitted}:undefined;this.cancel();return batch?structuredClone(batch):undefined;
 }
 public cancel(){this.combat=undefined;this.initial=undefined;this.entries=[];this.pending.clear();this.switches.clear();this.omitted=0;}
 public dispose(){this.cancel();this.off.forEach(off=>off());}
}
