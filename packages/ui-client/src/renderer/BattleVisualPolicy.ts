import {LEGACY_SKILLS} from '../BattleText.js';
import {CardinalSwordSkillRules,type PixelWeapon,type SignatureSkill} from '@necromance/cardinal-engine';
import type {BattleViewState,BattleVisualEvent,BattleViewActor} from '@necromance/core-runtime';
export function battleEnemyAsset(state:BattleViewState):'SLIME'|'WOLF'|'GOLEM'|undefined{
 if(state.enemy.mirror||state.enemy.definition.encounterKind||state.enemy.id.endsWith('_TRAP_MIMIC'))return;
 return({SKEL_SLIME:'SLIME',SKEL_WOLF:'WOLF',SKEL_GOLEM:'GOLEM'} as const)[state.enemy.definition.skeleton as 'SKEL_SLIME'|'SKEL_WOLF'|'SKEL_GOLEM'];
}
export function battleActorAsset(actor:Pick<BattleViewActor,'role'|'weapon'|'subEquipment'>):{actor:'PLAYER'|'DPS'|'TANK';weapon:PixelWeapon}|undefined{
 if(actor.subEquipment!=='EMPTY')return;
 if(actor.role==='PLAYER'&&['SWORD_1H','AXE_2H','SCYTHE'].includes(actor.weapon))return{actor:actor.role,weapon:actor.weapon as PixelWeapon};
 if(actor.role==='DPS'&&actor.weapon==='SWORD_1H')return{actor:actor.role,weapon:actor.weapon};
 if(actor.role==='TANK'&&['AXE_2H','SCYTHE'].includes(actor.weapon))return{actor:actor.role,weapon:actor.weapon as PixelWeapon};
}
export function battleVisualPolicy(state:BattleViewState,event:BattleVisualEvent,ruleset:string){
 const actor=state.party.find(a=>a.id===event.actorId),asset=actor&&battleActorAsset(actor),enemy=battleEnemyAsset(state),skill=event.skillId?CardinalSwordSkillRules.all(ruleset).find(s=>s.skillId===event.skillId):undefined;
 const thrust=skill?.tags.includes('THRUST'),heavy=event.weight==='HEAVY'||skill?.tier===3||asset?.weapon==='AXE_2H',signature:SignatureSkill=asset?.weapon==='SCYTHE'?'FIRE_SWEEP':heavy?'HEAVY_CLEAVE':thrust?'THUNDER_THRUST':'FIRE_SWEEP';
 const element=skill?.tags.find(t=>['FIRE','BOLT','ICE','DARK'].includes(t))??actor?.element??'NONE';
 const elemental=element==='FIRE'&&signature==='FIRE_SWEEP'||element==='BOLT'&&signature==='THUNDER_THRUST',power=signature==='HEAVY_CLEAVE'&&event.weight!=='NORMAL';
 return{asset,enemy,signature,elemental,power,normal:!elemental&&!power,label:event.label??skill?.nameJa??LEGACY_SKILLS[event.weight],detailed:event.kind==='ATTACK'&&!event.label&&(!event.skillId||!!skill)&&!!asset&&!!enemy};
}
