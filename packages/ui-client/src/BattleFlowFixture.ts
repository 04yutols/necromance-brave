import {GameRuntime,createGameSave,CombatSession,CombatPresentationJournal} from '@necromance/core-runtime';
import {CardinalMonsterAndSoulGenerator as Monsters,SeededPRNG,SPOTS} from '@necromance/cardinal-engine';
function reviewRuntime(seed:number,floor:number){const save=createGameSave(seed);save.profile.currentActiveFloor=floor;save.profile.highestFloorReached=floor;return new GameRuntime(save);}
/** A generated, isolated CTB observation. No storage, inventory writes or fabricated hit results. */
export function battleFlowFixture(skeleton='SKEL_WRAITH',seed=76544,floor=1){
 const g=reviewRuntime(seed,floor),definition=Monsters.generateFloorEcosystem(floor,seed,{fieldMobs:[skeleton,skeleton],subDungeonMob:skeleton,labyrinthMob:skeleton,eliteA:skeleton,eliteB:skeleton,subBoss:skeleton,floorBoss:skeleton}).monsters[0];g.save.run.activeSpotId=SPOTS[1];g.combat=new CombatSession(g.party,definition,0,new SeededPRNG(42),g.events);const c=g.combat;
 c.party.forEach((a,n)=>{a.waitCount=n===0?0:n===1?1:1000;a.guardRemaining=1000;});c.enemy.waitCount=4;c.enemy.charging=definition.behaviorNodes[2];g.save.run.combatSnapshot=c.snapshot();const initial=structuredClone(g.save),journal=new CombatPresentationJournal(g.events);journal.begin(c,{kind:'NORMAL'});for(let n=0;n<3&&!c.finished;n++)c.step(n===0?{kind:'NORMAL'}:undefined);const batch=journal.finish()!;journal.dispose();return{initial,batch,snapshot:c.snapshot()};
}

export type BattleResponseScenario='FLOW'|'HOLD'|'BREAK'|'PARRY';
/** Initial conditions for observing actual player responses; combat still resolves every outcome. */
export function battleResponseFixture(skeleton:string,scenario:BattleResponseScenario,seed=76544,floor=1){
 if(scenario==='FLOW')return battleFlowFixture(skeleton,seed,floor);
 if(!['HOLD','BREAK','PARRY'].includes(scenario))throw new Error('Unsupported battle response');
 const g=reviewRuntime(seed,floor),definition=Monsters.generateFloorEcosystem(floor,seed,{fieldMobs:[skeleton,skeleton],subDungeonMob:skeleton,labyrinthMob:skeleton,eliteA:skeleton,eliteB:skeleton,subBoss:skeleton,floorBoss:skeleton}).monsters[4];
 g.save.run.activeSpotId=SPOTS[1];g.combat=new CombatSession(g.party,definition,0,new SeededPRNG(42),g.events);const c=g.combat;
 c.party.forEach((a,n)=>{a.waitCount=scenario==='PARRY'?50:n?1000:0;if(scenario==='PARRY')a.guardRemaining=1000;});
 c.enemy.charging=definition.behaviorNodes[scenario==='PARRY'?2:1];c.enemy.waitCount=c.enemy.charging.telegraphCounts;
 if(scenario==='PARRY')c.pauseAtCounterWindow();
 if(scenario==='BREAK')c.enemy.breakGauge=c.enemy.maxBreak-1;
 g.save.run.combatSnapshot=c.snapshot();const initial=structuredClone(g.save),action={kind:scenario==='PARRY'?'PARRY' as const:'NORMAL' as const},journal=new CombatPresentationJournal(g.events);
 journal.begin(c,action);g.advance(action);const batch=journal.finish();journal.dispose();if(!batch)throw new Error('No observed response');return{initial,batch,snapshot:c.snapshot()};
}
