import { CardinalTelemetryRules as Rules, TelemetryUnique } from '@necromance/cardinal-engine';
import type { CombatActor } from './types.js';
import { StatusAilmentManager } from './StatusAilmentManager.js';
export interface Tier1Context { hook?:string; weak?:boolean; skill?:boolean; soul?:boolean; front?:boolean }
/** Frozen battle definitions; effect activation is driven by actions, never replayed bus notifications. */
export class TelemetryEffectResolver {
 public static select(skills:readonly TelemetryUnique[]) {
  const selected=new Map<string,TelemetryUnique>();
  for(const s of skills){if(!Rules.slot(s.skillUid)||!Number.isFinite(s.effectValue)||s.effectValue<0||!Rules.rules.execution.opcodeTypes.includes(s.opcodeType))throw new Error('Invalid Tier 1 effect');const key=Rules.activeKey(s.skillUid,s.opcodeType),old=selected.get(key);if(!old||s.rank>old.rank||s.rank===old.rank&&s.skillUid<old.skillUid)selected.set(key,s);}
  return [...selected.values()];
 }
 public static freeze(actor:CombatActor,skills:readonly TelemetryUnique[]){actor.tier1RulesetVersion=Rules.rules.execution.version;actor.tier1Skills=structuredClone(this.select(skills));actor.tier1Windows={};actor.buffs=actor.buffs.filter(b=>!/^T1_/.test(b.skillUid));}
 public static validate(a:CombatActor){if(!a.tier1Skills)return;if(a.tier1RulesetVersion!==Rules.rules.execution.version||JSON.stringify(this.select(a.tier1Skills))!==JSON.stringify(a.tier1Skills)||Object.values(a.tier1Windows??{}).some(n=>!Number.isInteger(n)||n<0||n>Rules.rules.execution.eventWindowCounts))throw new Error('Invalid frozen Tier 1 battle state');}
 private static eligible(a:CombatActor,s:TelemetryUnique,c:Tier1Context){
  const id=Number(s.skillUid.slice(4,6));
  if(id===0&&['OP_BUFF_ATK_PCT','OP_PASSIVE_ATK'].includes(s.opcodeType))return a.hp/a.maxHp<=Rules.rules.execution.clutchAtkHpBps/10000;
  if(id===5)return a.hp/a.maxHp<=Rules.rules.execution.crisisHpBps/10000;
  if(id===6)return (c.front??a.tier1Front??false)&&a.activePostDelay>0;
  if(id===8)return !!c.weak;
  if(id===9)return a.damageTaken===0;
  if([1,2,4,7].includes(id))return c.hook===s.triggerHook||id===4&&!!c.skill||id===7&&!!c.soul||(a.tier1Windows?.[id]??0)>0;
  return true;
 }
 public static effects(a:CombatActor,c:Tier1Context={}){
  const out={atkMultiplier:1,waitMultiplier:1,mitigationMultiplier:1,breakMultiplier:1,postReduction:0,spSaving:0,critBonus:0};
  for(const s of a.tier1Skills??[])if(this.eligible(a,s,c))switch(s.opcodeType){
   case'OP_BUFF_ATK_PCT':case'OP_PASSIVE_ATK':if(!a.enhancedCurse||!a.ailments.AIL_06_CURSE)out.atkMultiplier*=1+s.effectValue;break;
   case'OP_DMG_MITIGATE':out.mitigationMultiplier*=Math.max(0,1-s.effectValue);break;
   case'OP_BREAK_AMP':out.breakMultiplier*=1+s.effectValue;break;
   case'OP_REDUCE_WAIT':out.waitMultiplier*=Math.max(0,1-s.effectValue);break;
   case'OP_REDUCE_POST':out.postReduction+=s.effectValue;break;
   case'OP_SP_SAVER':if(c.skill)out.spSaving+=s.effectValue;break;
   case'OP_CRIT_UP':out.critBonus+=s.effectValue;break;
  }return out;
 }
 public static trigger(a:CombatActor,hook:string,c:Tier1Context={}){
  if(a.hp<=0||!a.tier1Skills)return;
  for(const s of a.tier1Skills)if(s.triggerHook===hook&&this.eligible(a,s,{...c,hook})){
   const id=Number(s.skillUid.slice(4,6));if([1,2,4,7].includes(id))(a.tier1Windows??={})[id]=Rules.rules.execution.eventWindowCounts;
   if(s.opcodeType==='OP_TURN_HEAL')a.hp=Math.min(a.maxHp,a.hp+Math.floor(a.maxHp*s.effectValue*StatusAilmentManager.healingMultiplier(a)));
  }
 }
 public static elapse(a:CombatActor,counts:number){for(const key of Object.keys(a.tier1Windows??{}))a.tier1Windows![key]=Math.max(0,a.tier1Windows![key]-counts);}
}
