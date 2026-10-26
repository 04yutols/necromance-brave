import { skills } from '../data/masters.js';
import type { WeaponCategory } from '../weapons/CardinalUniqueGenerator.js';
export interface SkillBuff {stat:'ATK'|'DEF'|'AGI'|'EVA'|'RES';potency:number;turns:number}
export interface SkillExecution {
 critBps?:number;defIgnoreBps?:number;shatter?:boolean;shatterBonusBps?:number;finalCrit?:boolean;enemyWait?:number;guardBreakMult?:number;castingBreakFlat?:number;switchCritDamageBps?:number;nextBaseMultiplier?:number;hateMult?:number;hateFlat?:number;drainBps?:number;burnDamageMult?:number;executeMult?:number;superArmor?:boolean;enhancedCurse?:boolean;ailmentDamageBps?:number;ailmentDamageCapBps?:number;parryDamageMult?:number;ignoreGuard?:boolean;critSp?:number;allyPostMultiplier?:number;allySp?:number;conditionalCrit?:boolean;shatterMult?:number;shatterBreak?:number;onBreakAllySp?:number;frontShieldBps?:number;
 ailments?:{id:string;chance:number;stacks:number;perHit:boolean;duration?:number}[];debuffs?:{stat:'ATK'|'DEF';potency:number;chance:number;turns:number}[];buffs?:SkillBuff[];onCritBuff?:SkillBuff;
}
export class CardinalSwordSkillRules {
 public static readonly version='1.0.0';
 private static readonly table=skills.weaponArchetypes.flatMap(w=>w.skills.map(s=>({...s,weaponType:w.weaponType as WeaponCategory,execution:s.execution as SkillExecution})));
 public static all(){return this.table;}
 public static get(type:WeaponCategory,id:string,proficiency:number){const s=this.all().find(s=>s.skillId===id&&s.weaponType===type);if(!s||!Number.isFinite(proficiency)||s.unlockProf>proficiency)throw new Error('Skill unavailable for this weapon or proficiency');return s;}
 public static validate(){const all=this.all();if(all.length!==42||new Set(all.map(s=>s.skillId)).size!==42)throw new Error('Expected forty-two sword skills');for(const s of all){if(!Number.isInteger(s.hits)||s.hits<1||s.totalMultiplier<=0||!s.execution)throw new Error('Invalid sword skill');for(const e of s.execution.ailments??[])if(!/^AIL_0[1-6]_/.test(e.id)||e.chance<0||e.chance>1||!Number.isInteger(e.stacks)||e.stacks<1)throw new Error('Invalid skill ailment');}}
}
