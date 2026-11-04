import {GameRuntime,createGameSave,CombatSession,CombatPresentationJournal} from '@necromance/core-runtime';
import {CardinalMonsterAndSoulGenerator as Monsters,SeededPRNG} from '@necromance/cardinal-engine';
export type RecoveryMode='ALLY_DOWN'|'EVADE_WOLF'|'EVADE_PLANT';
export function recoveryBattleFixture(mode:RecoveryMode){
 const g=new GameRuntime(createGameSave(76544)),skeleton=mode==='ALLY_DOWN'?'SKEL_DRAKE':mode==='EVADE_WOLF'?'SKEL_WOLF':'SKEL_PLANT';
 const definition=Monsters.generateFloorEcosystem(1,76544,{fieldMobs:[skeleton,skeleton],subDungeonMob:skeleton,labyrinthMob:skeleton,eliteA:skeleton,eliteB:skeleton,subBoss:skeleton,floorBoss:skeleton}).monsters[4];
 g.save.run.activeSpotId='SPOT_04_SUB_DUNGEON';g.combat=new CombatSession(g.party,definition,0,new SeededPRNG(mode==='ALLY_DOWN'?7:1),g.events);
 const c=g.combat;c.party.forEach(a=>{a.waitCount=20;a.sp=0;a.guardRemaining=1000;});
 if(mode==='ALLY_DOWN')c.party.find(a=>a.role==='TANK')!.hp=1;
 c.enemy.waitCount=5;c.enemy.charging=definition.behaviorNodes[mode==='ALLY_DOWN'?2:1];g.save.run.combatSnapshot=c.snapshot();
 const initial=structuredClone(g.save),journal=new CombatPresentationJournal(g.events);journal.begin(c);g.advance();const batch=journal.finish()!;journal.dispose();
 return{initial,batch,expected:g.combat!.snapshot()};
}
