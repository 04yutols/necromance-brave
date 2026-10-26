import { CardinalSkillMasteryRules as Rules } from '@necromance/cardinal-engine';
import type { CombatActor } from './types.js';
export class SkillMasteryManager {
 public static initialize(actor:CombatActor){
  this.validate(actor);actor.skillMasteryRulesetVersion=Rules.version;actor.skillMastery??={};
 }
 public static validate(actor:CombatActor){
  if(actor.skillMasteryRulesetVersion===undefined){if(actor.skillMastery!==undefined)throw new Error('Unversioned skill mastery');return;}
  if(actor.skillMasteryRulesetVersion!==Rules.version)throw new Error('Unsupported skill mastery rules');Rules.validateMap(actor.skillMastery??{});
 }
 public static value(actor:CombatActor,id:string){return actor.skillMasteryRulesetVersion===Rules.version?Rules.value(actor.skillMastery,id):0;}
 public static gain(actor:CombatActor,floor:number,id:string){
  if(actor.role==='ENEMY'||actor.skillMasteryRulesetVersion!==Rules.version)return;
  actor.skillMastery??={};actor.skillMastery[id]=Rules.gain(floor,id,this.value(actor,id));
 }
}
