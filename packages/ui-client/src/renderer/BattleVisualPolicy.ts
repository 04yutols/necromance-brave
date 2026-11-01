import {LEGACY_SKILLS} from '../BattleText.js';
import {CardinalSwordSkillRules,CardinalCharacterPresentation,CardinalEnemyPresentation,CardinalBossPresentation,type BossAsset,type EnemyPartAsset,type CharacterRole,type WeaponCategory,type VisualEquipment,type SignatureSkill} from '@necromance/cardinal-engine';
import type {BattleViewState,BattleVisualEvent,BattleViewActor} from '@necromance/core-runtime';
export function battleEnemyAsset(state:BattleViewState):'SLIME'|'WOLF'|'GOLEM'|EnemyPartAsset|BossAsset|undefined{
 if(state.enemy.mirror||state.enemy.definition.encounterKind||state.enemy.id.endsWith('_TRAP_MIMIC'))return;
 const boss=CardinalBossPresentation.asset(state.enemy.definition,state.enemy.phase2);if(boss)return boss;
 const part=CardinalEnemyPresentation.asset(state.enemy.definition.skeleton,state.enemy.definition.rank);if(part)return part;
 return({SKEL_SLIME:'SLIME',SKEL_WOLF:'WOLF',SKEL_GOLEM:'GOLEM'} as const)[state.enemy.definition.skeleton as 'SKEL_SLIME'|'SKEL_WOLF'|'SKEL_GOLEM'];
}
export function battleActorAsset(actor:Pick<BattleViewActor,'role'|'weapon'|'subEquipment'>):{actor:CharacterRole;weapon:WeaponCategory;subEquipment:VisualEquipment}|undefined{
 if(CardinalCharacterPresentation.supports(actor.role,actor.weapon,actor.subEquipment))return{actor:actor.role as CharacterRole,weapon:actor.weapon,subEquipment:actor.subEquipment as VisualEquipment};
}
export function battleVisualPolicy(state:BattleViewState,event:BattleVisualEvent,ruleset:string){
 const actor=state.party.find(a=>a.id===event.actorId),asset=actor&&battleActorAsset(actor),enemy=battleEnemyAsset(state),skill=event.skillId?CardinalSwordSkillRules.all(ruleset).find(s=>s.skillId===event.skillId):undefined;
 const thrust=skill?.tags.includes('THRUST'),heavy=event.weight==='HEAVY'||skill?.tier===3||['AXE_2H','MACE_2H'].includes(asset?.weapon??''),signature:SignatureSkill=asset?.weapon==='SCYTHE'?'FIRE_SWEEP':heavy?'HEAVY_CLEAVE':thrust?'THUNDER_THRUST':'FIRE_SWEEP';
 const element=skill?.tags.find(t=>['FIRE','BOLT','ICE','DARK'].includes(t))??actor?.element??'NONE';
 const elemental=element==='FIRE'&&signature==='FIRE_SWEEP'||element==='BOLT'&&signature==='THUNDER_THRUST',power=signature==='HEAVY_CLEAVE'&&event.weight!=='NORMAL';
 return{asset,enemy,signature,element,elemental,power,normal:!elemental&&!power,label:event.label??skill?.nameJa??LEGACY_SKILLS[event.weight],detailed:event.kind==='ATTACK'&&!event.label&&(!event.skillId||!!skill)&&!!asset&&!!enemy};
}
