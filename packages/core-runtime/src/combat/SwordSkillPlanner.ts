import { SkillMasteryManager as Mastery } from './SkillMasteryManager.js';
import { CardinalSkillMasteryRules as MasteryRules } from '@necromance/cardinal-engine';
import { TelemetryEffectResolver as T1 } from './TelemetryEffectResolver.js';
import { CardinalSwordSkillRules as Rules, CardinalSkillMutationEngine } from '@necromance/cardinal-engine';
import type{CombatActor,RuntimeEnemy}from'./types.js';
import{EquipmentEffectResolver}from'./EquipmentEffectResolver.js';
import{EnvironmentalAuraResolver}from'./EnvironmentalAuraResolver.js';
export function planSwordSkill(actor:CombatActor,enemy:RuntimeEnemy,id:string,version:string=Rules.version){
 const skill=Rules.get(actor.weaponType,id,actor.proficiency,version),element=(skill.tags.find(t=>['FIRE','ICE','BOLT','DARK'].includes(t))??actor.element) as 'NONE'|'FIRE'|'ICE'|'BOLT'|'DARK';
 const baseMutation=CardinalSkillMutationEngine.mutateSkill({skillId:id,name:skill.nameJa,tier:skill.tier as 1|2|3,spCost:skill.spCost,baseDelay:skill.baseDelay,postDelay:skill.postDelay,damageMult:skill.totalMultiplier,hitCount:skill.hits,baseBreak:skill.breakDamage},actor.stats,actor.proficiency,element);
 const value=version==='1.0.0'?0:Mastery.value(actor,id),mutation=MasteryRules.apply(baseMutation,value);
 const cost=Math.ceil(Math.ceil(mutation.spCost*(1-(EquipmentEffectResolver.effects(actor).skillSpReductionBps??0)/10000))*(EnvironmentalAuraResolver.effects(enemy).blizzard?1.5:1));return{skill,mutation,cost:Math.max(0,Math.ceil(cost-T1.effects(actor,{skill:true}).spSaving-MasteryRules.bonuses(value).spSaving))};
}
