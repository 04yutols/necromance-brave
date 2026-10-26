import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalQuestAndTrialGenerator as Q, CardinalMonsterAndSoulGenerator as G, CardinalDungeonDAGGenerator as DAG, CardinalFloorScaler as Scale, SeededPRNG } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, CombatSession, FloorProgressionAndReconManager as Progress } from '../index.js';
function fixture(floor=1){const save=createGameSave(505);save.profile.currentActiveFloor=floor;return new GameRuntime(save);}
function completed(g:GameRuntime,spot:'SPOT_02_FIELD'|'SPOT_03_OUTPOST'|'SPOT_04_SUB_DUNGEON'|'SPOT_05_SHRINE'|'SPOT_06_LABYRINTH',slot:number,depth=1){
 g.save.run.activeSpotId=spot;g.save.run.currentDepth=depth;g.save.run.pendingNode=DAG.generate(g.floor,spot,g.save.profile.masterSeed)[depth-1][0];g.save.run.combatSerial=(g.save.run.combatSerial??0)+1;
 const c=new CombatSession(g.party,g.ecosystem.monsters[slot],0,new SeededPRNG(42));c.enemy.hp=0;return c;
}
test('all 100 floor requirements match the three specified formulas and award every reward exactly once',()=>{
 for(let floor=1;floor<=100;floor++){
  const g=fixture(floor),p=g.progression,quests=p.milestones(),trial=quests[2].condition;
  const expected=floor%3===1?Math.min(15,3+Math.floor(floor/10)):floor%3===2?Math.min(15,4+Math.floor(floor/10)):Math.min(10,2+Math.floor(floor/12));assert.equal(trial.required,expected);assert.equal(p.clearMilestone(2),false);
  g.state.counters={outpostDefenseDepth:5,[`KILL_${quests[1].condition.targetId}`]:1,[`KILL_${quests[3].condition.targetId}`]:3,[`KILL_${quests[4].condition.targetId}`]:3,[trial.kind]:trial.required,vipSurvived:1,monoliths:2,labyrinthDepth:15};g.state.exploreProgressPct=100;g.state.spotExplorePct.fill(100);g.save.inventory.player.potions.cleanse=0;
  assert.equal(p.evaluateMilestones().length,10);assert.equal(g.state.milestoneFlags,1023);assert.equal(g.state.cachedBaseUniqueRate,10000);assert.equal(g.state.isPityActive,true);assert.equal(g.save.run.collectedCol,36*Scale.getBaseCol(floor)-(Scale.getBaseCol(floor)%2));assert.deepEqual(g.save.run.collectedOres,{lowOre:0,midOre:7,highOre:5});assert.equal(g.save.inventory.playerWallet.soulDust,90);assert.equal(g.save.inventory.player.potions.cleanse,2);
  const before=structuredClone(g.save),again=new GameRuntime(structuredClone(g.save));assert.deepEqual(again.progression.evaluateMilestones(),[]);assert.deepEqual(again.save,before);for(let i=0;i<10;i++)assert.equal(again.progression.clearMilestone(i),false);
 }
});
test('the exact enemy, spot, terminal depth and unique combat serial are required for bounties and seals',()=>{
 const g=fixture();let c=completed(g,'SPOT_02_FIELD',5);g.progression.onCombatResolved(c);assert.equal(g.state.counters[`KILL_${g.ecosystem.monsters[4].id}`],undefined);
 for(let n=0;n<2;n++){c=completed(g,'SPOT_02_FIELD',4);g.progression.onCombatResolved(c);const saved=structuredClone(g.save);assert.deepEqual(g.progression.onCombatResolved(c),[]);assert.deepEqual(g.save,saved);}assert.equal(g.state.milestoneFlags&8,0);
 c=completed(g,'SPOT_02_FIELD',4);g.progression.onCombatResolved(c);assert.ok(g.state.milestoneFlags&8);
 c=completed(g,'SPOT_04_SUB_DUNGEON',6,9);g.progression.onCombatResolved(c);assert.equal(g.state.milestoneFlags&2,0);c=completed(g,'SPOT_04_SUB_DUNGEON',6,10);g.progression.onCombatResolved(c);assert.ok(g.state.milestoneFlags&2);
 c=completed(g,'SPOT_03_OUTPOST',4,5);g.progression.onCombatResolved(c);assert.ok(g.state.milestoneFlags&1);
});
test('shrine terminal arrival is insufficient and player weak breaks count only a landed weak attack',()=>{
 const g=fixture(3),row=DAG.generate(3,'SPOT_05_SHRINE',g.save.profile.masterSeed)[4][0];g.save.run.activeSpotId='SPOT_05_SHRINE';g.save.run.currentDepth=5;g.progression.resolve(row);assert.equal(g.state.milestoneFlags&4,0);
 for(const weak of [true,false,true]){
  g.save.run.combatSerial=(g.save.run.combatSerial??0)+1;const c=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(42));c.rng.nextFloat=()=>.5;c.enemy.hp=c.enemy.maxHp=1e8;c.enemy.maxBreak=1;c.enemy.definition.weakPhysical=weak?'SLASH':'PIERCE';c.enemy.definition.weakElement='NONE';c.party[0].element='NONE';c.execute(c.party[0],{kind:'NORMAL'});assert.equal(c.playerWeakBreaks,Number(weak));
  const copy=CombatSession.restore(c.snapshot());assert.equal(copy.playerWeakBreaks,c.playerWeakBreaks);c.enemy.hp=0;g.progression.onCombatResolved(c);
 }assert.equal(g.state.counters.WEAK_BREAK_COUNT,2);assert.ok(g.state.milestoneFlags&4);
});
test('shrine progress excludes field battles, defeated parties and allies while retaining saved partial progress',()=>{
 const g=fixture(1);let c=completed(g,'SPOT_02_FIELD',0);c.telemetry.counts.PARRY_MASTER=3;g.progression.onCombatResolved(c);assert.equal(g.state.counters.PARRY_COUNT,undefined);
 c=completed(g,'SPOT_05_SHRINE',0);c.telemetry.counts.PARRY_MASTER=2;g.progression.onCombatResolved(c);assert.equal(g.state.counters.PARRY_COUNT,2);assert.equal(g.state.milestoneFlags&4,0);
 const restored=new GameRuntime(structuredClone(g.save));c=completed(restored,'SPOT_05_SHRINE',0);c.telemetry.counts.PARRY_MASTER=1;restored.progression.onCombatResolved(c);assert.ok(restored.state.milestoneFlags&4);
});
test('labyrinth shortcuts require both map and depth; capped supplies are reserved and invalid rewards do not set flags',()=>{
 const g=fixture(),p=g.progression;g.state.spotExplorePct[5]=100;assert.equal(p.clearMilestone(7),false);g.state.counters.labyrinthDepth=8;assert.equal(p.clearMilestone(7),true);assert.equal(p.clearMilestone(8),false);g.state.counters.labyrinthDepth=15;assert.equal(p.clearMilestone(8),true);assert.equal(g.state.bossRoomState,1);
 g.state.counters.vipSurvived=1;g.save.inventory.player.potions.cleanse=99;assert.equal(p.clearMilestone(5),true);assert.equal(g.save.inventory.milestonePotionReserve,2);g.save.inventory.player.potions.cleanse=97;assert.equal(p.claimMilestoneSupplies(),2);assert.equal(p.claimMilestoneSupplies(),0);
 g.state.counters.PARRY_COUNT=3;g.save.run.collectedCol=Number.MAX_SAFE_INTEGER;const before=structuredClone(g.save);assert.throws(()=>p.clearMilestone(2));assert.deepEqual(g.save,before);
});
test('an old camp checkpoint at a repaired location resumes and decoded stones remain collectible after an earlier visit',()=>{
 const save=createGameSave(506);save.profile.currentActiveFloor=66;save.profile.masterSeed=42;save.run.activeSpotId='SPOT_02_FIELD';save.run.currentDepth=2;const old=DAG.legacyGenerate(66,'SPOT_02_FIELD',42)[1][0];assert.equal(old.type,'NODE_05_SAFE_CAMP');save.run.pendingNode=old;save.run.pendingCamp={rulesetVersion:'1.0.0',floor:66,depth:2,nodeId:old.id,spotId:'SPOT_02_FIELD'};
 const g=new GameRuntime(structuredClone(save));g.cook('BASIC');assert.ok(g.state.resolvedNodes.includes(old.id));assert.equal(g.state.counters.monoliths??0,0);
 g.save.run.currentDepth=2;g.progression.resolve(DAG.generate(66,'SPOT_02_FIELD',42)[1][0]);assert.equal(g.state.counters.monoliths,1);
 g.save.run.activeSpotId='SPOT_03_OUTPOST';g.save.run.currentDepth=2;g.progression.resolve(DAG.generate(66,'SPOT_03_OUTPOST',42)[1][1]);assert.equal(g.state.counters.monoliths,2);assert.ok(g.state.milestoneFlags&64);assert.equal(g.save.inventory.playerWallet.soulDust,40);
 g.save.run.currentDepth=2;g.progression.resolve(DAG.generate(66,'SPOT_03_OUTPOST',42)[1][1]);assert.equal(g.state.counters.monoliths,2);assert.equal(g.save.inventory.playerWallet.soulDust,40);
});
