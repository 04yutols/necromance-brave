import { CombatRule, COMBAT_RULES, CardinalFloorScaler, CardinalEncounterRules as Rules } from '@necromance/cardinal-engine';
import { CombatActor, RuntimeEnemy } from './types.js';
export interface RuleTarget { id: string; name: string; hp: number; maxHp: number; kind: 'CORE' | 'PART'; row?:'FRONT'|'BACK' }
export interface SpecialRuleState { rulesetVersion?:string; legacyParts?:boolean; rule: CombatRule; targets: RuleTarget[]; vip?: { hp: number; maxHp: number }; escapeRemaining: number; escaped: boolean; destroyedParts: string[] }
export class SpecialCombatRuleManager {
 public readonly state:SpecialRuleState;
 constructor(rule:CombatRule,floor:number,snapshot?:SpecialRuleState){
  if(!COMBAT_RULES.includes(rule)||snapshot?.rulesetVersion&&snapshot.rulesetVersion!==Rules.version)throw new Error('Unsupported special combat rules');
  const hp=CardinalFloorScaler.getEnemyBaseHp(floor),r=Rules.rules;
  this.state=snapshot?structuredClone(snapshot):{rulesetVersion:Rules.version,legacyParts:false,rule,targets:rule==='RULE_A_SEAL_CORE'?[{id:'SEAL_CORE',name:'空間封印核',hp,maxHp:hp,kind:'CORE',row:'BACK'}]:rule==='RULE_B_PART_BREAK'?r.parts.map(p=>({id:p.id,name:p.name,hp,maxHp:hp,kind:'PART',row:p.row as 'FRONT'})):[],vip:rule==='RULE_C_VIP_RESCUE'?{hp:Math.floor(hp*r.vipInitialHpBps/10000),maxHp:hp}:undefined,escapeRemaining:r.escapeCounts,escaped:false,destroyedParts:[]};
  if(snapshot){this.state.legacyParts??=snapshot.rulesetVersion===undefined;this.state.rulesetVersion??=Rules.version;}
  if(new Set(this.state.destroyedParts).size!==this.state.destroyedParts.length||this.state.destroyedParts.some(id=>!this.state.targets.some(t=>t.id===id&&t.kind==='PART'&&t.hp===0))||this.state.targets.length!==(rule==='RULE_A_SEAL_CORE'?1:rule==='RULE_B_PART_BREAK'?2:0))throw new Error('Invalid destroyed part checkpoint');
  if(this.state.rule!==rule||new Set(this.state.targets.map(t=>t.id)).size!==this.state.targets.length||this.state.targets.some(t=>!Number.isSafeInteger(t.hp)||!Number.isSafeInteger(t.maxHp)||t.hp<0||t.hp>t.maxHp||t.maxHp<=0)||!Number.isSafeInteger(this.state.escapeRemaining)||this.state.vip&&(!Number.isSafeInteger(this.state.vip.hp)||this.state.vip.hp<0||this.state.vip.hp>this.state.vip.maxHp))throw new Error('Invalid special combat checkpoint');
 }
 public install(enemy:RuntimeEnemy){
  if(this.state.rule==='RULE_A_SEAL_CORE'){enemy.damageImmune=true;if(enemy.hp<=0&&this.state.targets.some(t=>t.hp>0))enemy.hp=enemy.maxHp;}
  if(this.state.rule!=='RULE_B_PART_BREAK'||this.state.legacyParts)return;
  if(!enemy.definition.behaviorNodes.some(n=>n.requiredPartId)){
   for(const n of enemy.definition.behaviorNodes){const poison=n.ailment==='AIL_01_POISON'||n.additionalAilments?.some(a=>a.id==='AIL_01_POISON')||n.execution?.ailments.some(a=>a.id==='AIL_01_POISON');if(poison)n.requiredPartId='MIASMA_SAC';else if(n.isTelegraphedSkill)n.requiredPartId='RIGHT_ARM';}
   if(!enemy.definition.behaviorNodes.some(n=>!n.requiredPartId&&n.phase===1&&n.cooldown===0)){const base=structuredClone(enemy.definition.behaviorNodes.find(n=>!n.isTelegraphedSkill)??enemy.definition.behaviorNodes[0]);delete base.requiredPartId;delete base.ailment;delete base.ailmentChance;delete base.additionalAilments;delete base.execution;Object.assign(base,{id:`${enemy.id}_BODY_NORMAL`,name:'本体の体当たり',phase:1,cooldown:0,isTelegraphedSkill:false,telegraphCounts:0});enemy.definition.behaviorNodes.push(base);}
   enemy.definition.behaviorNodes.push(...Rules.partNodes(enemy.definition));
  }
  enemy.definition.behaviorNodes=enemy.definition.behaviorNodes.filter(n=>!n.requiredPartId||!this.state.destroyedParts.includes(n.requiredPartId));
 }
 public damageTarget(id:string,amount:number,enemy:RuntimeEnemy):boolean{
  if(!Number.isFinite(amount)||amount<0)throw new Error('Invalid part damage');this.install(enemy);
  const target=this.state.targets.find(t=>t.id===id&&t.hp>0);if(!target)return false;
  target.hp=Math.max(0,target.hp-Math.floor(amount));if(!target.hp&&target.kind==='PART'){
   if(!this.state.destroyedParts.includes(target.id))this.state.destroyedParts.push(target.id);
   enemy.definition.behaviorNodes=enemy.definition.behaviorNodes.filter(n=>this.state.legacyParts?target.id==='RIGHT_ARM'?!n.isTelegraphedSkill:!n.ailment:n.requiredPartId!==target.id);
   if(this.state.legacyParts||enemy.charging?.requiredPartId===target.id)enemy.charging=undefined;
  }return true;
 }
 public elapse(counts:number,enemy:RuntimeEnemy){if(!Number.isSafeInteger(counts)||counts<0)throw new Error('Invalid special combat elapsed counts');if(this.state.rule==='RULE_D_TREASURE_HUNT'){const active=Math.max(0,counts-enemy.breakRemaining);this.state.escapeRemaining=Math.max(0,this.state.escapeRemaining-active);if(this.state.escapeRemaining===0)this.state.escaped=true;}}
 public delayEscape(counts:number){if(!Number.isSafeInteger(counts)||counts<0||!Number.isSafeInteger(this.state.escapeRemaining+counts))throw new Error('Invalid escape delay');this.state.escapeRemaining+=counts;}
 public outcome(enemy:RuntimeEnemy):'WON'|'LOST'|undefined{
  if(this.state.vip&&this.state.vip.hp<=0)return'LOST';if(enemy.hp<=0&&this.state.rule!=='RULE_A_SEAL_CORE')return'WON';if(this.state.escaped)return'LOST';if(this.state.rule==='RULE_A_SEAL_CORE')return this.state.targets[0].hp<=0?'WON':undefined;return enemy.hp<=0?'WON':undefined;
 }
 public protectVip(party:CombatActor[],enemy:RuntimeEnemy,roll:number){if(!this.state.vip)return false;const tank=party.find(a=>a.role==='TANK'&&a.hp>0&&a.provokeRemaining>0);return!tank&&roll<Rules.rules.vipTargetChance;}
}
