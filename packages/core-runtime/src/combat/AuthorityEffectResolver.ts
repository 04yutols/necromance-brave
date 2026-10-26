import { CardinalAuthorityRules as Rules } from '@necromance/cardinal-engine';
import type { CombatActor } from './types.js';
export class AuthorityEffectResolver {
 public static validate(a:CombatActor){const v=a.authority;if(!v)return;if(v.rulesetVersion!==Rules.version)throw new Error('Unsupported authority battle rules');const expected=Rules.ultimate(v.topology,v.baseStats);for(const key of ['hitCount','spCost','totalDamageUnits','totalDamageDenominator','hitFractions'] as const)if(JSON.stringify(v.ultimate[key])!==JSON.stringify(expected[key]))throw new Error('Invalid authority ultimate definition');const passive=Rules.rules.passives.find(p=>p.trigger===v.passive.trigger);if(!passive||v.passive.opcode!==passive.opcode||!Number.isSafeInteger(v.passive.bonusBps)||v.passive.bonusBps<passive.baseBps||v.passive.bonusBps>passive.baseBps+passive.growthCapBps)throw new Error('Invalid authority passive definition');}
 public static is(a:CombatActor,topology:string){return a.authority?.topology===topology;}
 public static parryWindow(a:CombatActor){return 5+(this.is(a,'TOPOLOGY_AEGIS')?Rules.rules.equipment.aegisParryExtraCounts:0);}
 public static damage(a:CombatActor,c:{skill?:boolean;soul?:boolean;switch?:boolean;weak?:boolean;break?:boolean;telegraph?:boolean}){
  const p=a.authority?.passive;if(!p)return 1;
  const active=({LOW_HP_DAMAGE:a.hp/a.maxHp<=Rules.rules.execution.lowHpBps/10000,POST_PARRY_DAMAGE:(a.authorityParryRemaining??0)>0,SWITCH_DAMAGE:c.switch,BREAK_DAMAGE:c.break,SKILL_DAMAGE:c.skill,TELEGRAPH_DAMAGE:c.telegraph,SOUL_DAMAGE:c.soul,DOUBLE_WEAK_DAMAGE:c.weak,FLAWLESS_DAMAGE:a.damageTaken===0}as Record<string,boolean|undefined>)[p.opcode];
  return active?1+p.bonusBps/10000:1;
 }
 public static mitigation(a:CombatActor){return a.authority?.passive.opcode==='CAST_DAMAGE_REDUCTION'&&a.activePostDelay>0?1-a.authority.passive.bonusBps/10000:1;}
}
