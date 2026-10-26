import { skills } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { CardinalSwordSkillRules } from './CardinalSwordSkillRules.js';
import type { MutatedSwordSkillSpec } from './CardinalSkillMutationEngine.js';

export class CardinalSkillMasteryRules {
 public static readonly rules=skills.skillMasterySystem;
 public static readonly version=this.rules.version;
 public static cap(floor:number){return CardinalFloorScaler.getSkillMasteryCap(floor);}
 public static validateMap(values:Readonly<Record<string,number>>){
  if(!values||typeof values!=='object'||Array.isArray(values))throw new Error('Invalid skill mastery map');
  for(const[id,value]of Object.entries(values))if(!CardinalSwordSkillRules.all().some(s=>s.skillId===id)||!Number.isFinite(value)||value<0||value>this.rules.maxCap||Math.abs(Math.round(value*10)-value*10)>1e-7)throw new Error('Invalid skill mastery progress');
 }
 public static value(values:Readonly<Record<string,number>>|undefined,id:string){
  const value=values?.[id]??0;if(!Number.isFinite(value)||value<0||value>this.rules.maxCap)throw new Error('Invalid skill mastery value');return value;
 }
 public static bonuses(value:number){
  this.value({value},'value');const r=this.rules;
  return{damageMultiplier:1+Math.floor(value*r.damageBonusBps/r.maxCap)/10000,breakMultiplier:1+Math.floor(value*r.breakBonusBps/r.maxCap)/10000,postMultiplier:1-Math.floor(value*r.postReductionBps/r.maxCap)/10000,spSaving:Math.floor(value*r.spSaving/r.maxCap)};
 }
 public static apply(mutation:MutatedSwordSkillSpec,value:number){
  const b=this.bonuses(value);return{...mutation,damageMult:mutation.damageMult*b.damageMultiplier,baseBreak:mutation.baseBreak*b.breakMultiplier,postDelay:Math.max(0,Math.floor(mutation.postDelay*b.postMultiplier))};
 }
 public static gain(floor:number,id:string,current:number){
  const skill=CardinalSwordSkillRules.all().find(s=>s.skillId===id);if(!skill)throw new Error('Unknown mastery skill');this.value({current},'current');
  return Math.max(current,Math.min(this.cap(floor),Math.round((current+this.rules.gainPerHitCast[String(skill.tier) as '1'|'2'|'3'])*10)/10));
 }
 public static validate(){
  const r=this.rules;if(this.version!=='1.0.0'||r.maxCap!==1000||r.floorCapSource!=='CardinalFloorScaler.getProficiencyCap')throw new Error('Unsupported skill mastery rules');
  for(const value of [r.damageBonusBps,r.breakBonusBps,r.postReductionBps,r.spSaving,...Object.values(r.gainPerHitCast)])if(!Number.isSafeInteger(value)||value<0)throw new Error('Invalid skill mastery coefficient');
  if([r.damageBonusBps,r.breakBonusBps,r.postReductionBps].some(v=>v>5000)||r.spSaving>10||r.milestones.some((v,i)=>!Number.isSafeInteger(v)||v<1||v>1000||i>0&&v<=r.milestones[i-1]))throw new Error('Invalid skill mastery bounds');
 }
}
