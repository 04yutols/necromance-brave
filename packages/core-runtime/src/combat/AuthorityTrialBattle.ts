import { CardinalMonsterAndSoulGenerator as G, SeededPRNG } from '@necromance/cardinal-engine';
import { CombatSession } from './CombatSession.js';
import { createEnemy, RuntimeEnemy } from './types.js';
import { GlobalEventBus } from '../events/GlobalEventBus.js';
import type { TrialBattleCheckpoint } from './AuthorityTrialManager.js';
export class AuthorityTrialBattle {
 public static create(b:TrialBattleCheckpoint,floor:number,events=new GlobalEventBus()){
  if(b.combatSnapshot)return CombatSession.restore(b.combatSnapshot,events);
  const definition=structuredClone(G.generateFloorEcosystem(floor,42).monsters[0]);definition.id=b.mirror.id;definition.name='鏡像';definition.ai='AI_01_ASSASSIN';definition.playerLike=true;delete definition.environmentalAura;definition.weakPhysical='NONE';definition.weakElement='NONE';definition.resistPhysical='NONE';
  Object.assign(definition,{hp:b.mirror.maxHp,atk:b.mirror.atk,def:b.mirror.def,agi:b.mirror.stats.AGI});
  const p=structuredClone(b.party[0]);Object.assign(p,{definition:{...structuredClone(definition),id:p.id,name:p.name,hp:p.maxHp,atk:p.atk,def:p.def,agi:p.stats.AGI},breakGauge:0,maxBreak:definition.maxBreak,breakRemaining:0,breakRecoveryRemaining:0,phase2:false,cooldowns:{},turns:0});
  const s=new CombatSession([p],definition,0,new SeededPRNG(b.randomState),events,'RULE_E_MIRROR_DUEL',b.telemetryContext);Object.assign(s.enemy,structuredClone(b.mirror));s.enemy.definition=definition;s.mirrorMode=true;
  return s;
 }
 public static checkpoint(b:TrialBattleCheckpoint,s:CombatSession):TrialBattleCheckpoint{return{...structuredClone(b),party:structuredClone(s.party),mirror:structuredClone(s.enemy),randomState:s.rng.getState(),combatSnapshot:structuredClone(s.snapshot())};}
}
