import test from 'node:test';
import assert from 'node:assert/strict';
import{CardinalMonsterAndSoulGenerator as Monsters,SeededPRNG}from'@necromance/cardinal-engine';
import{createGameSave,GameRuntime,CombatSession,AllyCombatAIEngine as AI,createCloudCheckpoint,restoreCloudCheckpoint}from'../index.js';
test('counter support suppresses ally offense and new provocations while retaining emergency care',()=>{
 const g=new GameRuntime(createGameSave(99201)),s=new CombatSession(g.party,Monsters.generateFloorEcosystem(1,42).monsters[4],0,new SeededPRNG(42)),tank=g.party.find(a=>a.role==='TANK')!,heal=g.party.find(a=>a.role==='HEAL')!,dps=g.party.find(a=>a.role==='DPS')!;
 for(const a of[tank,heal,dps])assert.equal(AI.decideTurnAction(a,g.party,s.enemy,'DEFENSE_HEAL',false,undefined,true).kind,'GUARD');
 assert.equal(AI.decideTurnAction(tank,g.party,s.enemy,'DEFENSE_HEAL').kind,'PROVOKE');
 for(const stance of['FOCUS_ASSAULT','HATE_DIVERT','DEFENSE_HEAL','ACTIVE_SWITCH']as const)for(const a of g.party)assert.deepEqual(AI.decideTurnAction(a,g.party,s.enemy,stance),AI.decideTurnAction(a,g.party,s.enemy,stance,false,undefined,false));
 g.party[0].hp=1;assert.equal(AI.decideTurnAction(heal,g.party,s.enemy,'DEFENSE_HEAL',false,undefined,true).kind,'HEAL');
 g.party[0].ailments.AIL_05_FREEZE={stacks:1,remaining:5,sourceAtk:1,tickProgress:0};heal.potions.cleanse=1;assert.equal(AI.decideTurnAction(heal,g.party,s.enemy,'DEFENSE_HEAL',false,undefined,true).kind,'CLEANSE');
});
test('support order survives battle and cloud restores without crediting any qualification',()=>{
 const g=new GameRuntime(createGameSave(99202));g.setCounterSupport(true);g.startSpot('SPOT_02_FIELD');g.chooseNode(0);
 if(!g.combat)g.combat=new CombatSession(g.party,Monsters.generateFloorEcosystem(1,42).monsters[4],0,new SeededPRNG(42));g.combat.formation.setCounterSupport(true);
 const snapshot=structuredClone(g.combat.snapshot());assert.equal(snapshot.counterSupport,true);assert.deepEqual(CombatSession.restore(snapshot).snapshot(),snapshot);
 assert.equal(restoreCloudCheckpoint(createCloudCheckpoint({...g.save,run:{...g.save.run,activeSpotId:'SPOT_01_TOWN',pendingNode:undefined,pendingCamp:undefined,pendingChest:undefined}})).profile.counterSupport,true);
 assert.equal(g.save.profile.flawlessLateWins,undefined);g.setCounterSupport(false);assert.equal(g.save.profile.counterSupport,undefined);assert.equal(g.combat.snapshot().counterSupport,undefined);
 const bad=structuredClone(g.save);(bad.profile as any).counterSupport='yes';assert.throws(()=>new GameRuntime(bad));
});
test('manual sword skills expose the player recovery window for an immediate three-stage switch',()=>{
 const g=new GameRuntime(createGameSave(99203));g.combat=new CombatSession(g.party,Monsters.generateFloorEcosystem(100,42).monsters[5],0,new SeededPRNG(42));g.setCounterSupport(true);
 g.advance({kind:'SKILL',skillId:'SK_SW1_01'});assert.ok(g.combat);assert.ok(g.party[0].activePostDelay>0);assert.equal(g.combat.actions,1);
 for(let n=0;n<3;n++)g.switch();assert.equal(g.combat!.switchCount,3);assert.equal(g.combat!.telemetry.tripleChains,1);
 const snapshot=structuredClone(g.combat!.snapshot());assert.deepEqual(CombatSession.restore(snapshot).snapshot(),snapshot);assert.equal(g.save.profile.flawlessLateWins,undefined);
});
