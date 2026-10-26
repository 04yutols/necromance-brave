import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalReachableCombatRules as Rules, CardinalMonsterAndSoulGenerator as G, SeededPRNG } from '@necromance/cardinal-engine';
import { CombatSession, BossBattleCompiler, createGameSave } from '../index.js';
function session(){const save=createGameSave(99001);return new CombatSession([save.inventory.player,...save.inventory.allies.map(a=>a.actor)],G.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));}
test('modern profiles keep scaled HP, ATK and Break limits while old definitions remain unchanged',()=>{
 Rules.validate();for(let floor=1;floor<=100;floor++)for(const sealed of [false,true]){
  const original=G.generateFloorEcosystem(floor,42).monsters[7],before=structuredClone(original),modern=BossBattleCompiler.compile(original,sealed?2:0,true),legacy=BossBattleCompiler.compile(original,sealed?2:0);
  for(const key of ['hp','atk','def','maxBreak'] as const)assert.equal(modern[key],original[key]);assert.deepEqual(original,before);assert.equal(legacy.reachableCombat,undefined);assert.equal(modern.reachableCombat!.rulesetVersion,Rules.version);assert.equal(modern.reachableCombat!.openingBreakResistanceCounts,20);assert.ok(modern.behaviorNodes.filter(n=>n.isTelegraphedSkill).every(n=>n.telegraphCounts>=6));
 }
});
test('opening resistance expires on the saved CTB clock and three-stage forced Break can bypass only opening resistance',()=>{
 const s=session();assert.equal(s.enemy.openingBreakResistanceRemaining,20);s.addBreak(s.enemy.maxBreak*2);assert.equal(s.enemy.breakGauge,0);s.addBreak(0,true);assert.equal(s.enemy.breakRemaining,20);
 s.enemy.breakRemaining=0;s.enemy.breakRecoveryRemaining=20;s.addBreak(0,true);assert.equal(s.enemy.breakRemaining,0);
 const other=session();for(const a of [...other.party,other.enemy])a.waitCount=20;other.step({kind:'GUARD'});assert.equal(other.enemy.openingBreakResistanceRemaining,0);const copy=CombatSession.restore(structuredClone(other.snapshot()));assert.deepEqual(copy.snapshot(),other.snapshot());
 const saved=session().snapshot();saved.enemy.openingBreakResistanceRemaining=13;const resumed=CombatSession.restore(saved);assert.equal(resumed.enemy.openingBreakResistanceRemaining,13);
});
test('legacy battle snapshots do not acquire modern opening rules during restore',()=>{
 const s=session(),saved=structuredClone(s.snapshot());delete saved.enemy.definition.reachableCombat;delete saved.enemy.openingBreakResistanceRemaining;const restored=CombatSession.restore(saved);assert.equal(restored.enemy.definition.reachableCombat,undefined);assert.equal(restored.enemy.openingBreakResistanceRemaining,undefined);
 const bad=structuredClone(s.snapshot());bad.enemy.definition.reachableCombat!.rulesetVersion='future';assert.throws(()=>CombatSession.restore(bad));
});
test('modern ailment damage uses the authored packet coefficient without changing enemy ATK',()=>{
 const s=session(),original=G.generateFloorEcosystem(1,42).monsters[7];s.enemy.definition=Rules.apply(original,true,{damageBps:5000,waitBps:10000});const atk=s.enemy.atk;
 const node={...original.behaviorNodes[0],targetRule:'ALL' as const,isTelegraphedSkill:true,damageMult:.01,execution:{hitCount:1,targetRule:'ALL' as const,ailments:[{id:'AIL_02_BURN',stacks:1,chance:1}],defIgnoreBps:0,defDownBps:0,defDownCounts:0}};s.enemy.charging=node;s.rng.nextFloat=()=>.5;
 (s as any).enemyTurn();assert.equal(s.enemy.atk,atk);for(const actor of s.party)assert.equal(actor.ailments.AIL_02_BURN?.sourceAtk,Math.floor(atk*.5));
});
test('modern bosses retain lethal packets without an HP-relative damage ceiling',()=>{
 const save=createGameSave(99003),tank=save.inventory.allies.find(a=>a.actor.role==='TANK')!.actor;
 const s=new CombatSession([tank,save.inventory.player,...save.inventory.allies.filter(a=>a.actor!==tank).map(a=>a.actor)],G.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));
 const node={...s.enemy.definition.behaviorNodes[0],targetRule:'FRONT' as const,damageMult:1e9,isTelegraphedSkill:true};
 s.enemy.charging=node;s.rng.nextFloat=()=>.99;(s as any).enemyTurn();
 assert.equal(tank.hp,0);assert.equal(s.oneShotRiskDetected,true);
 assert.equal('packetDamageLimit' in s.enemy.definition.reachableCombat!,false);
});
test('modern battle restore preserves the authored profile and deterministic continuation',()=>{
 for(const sealed of [false,true]){
  const save=createGameSave(99004),s=new CombatSession([save.inventory.player,...save.inventory.allies.map(a=>a.actor)],G.generateFloorEcosystem(1,42).monsters[7],sealed?2:0,new SeededPRNG(42));
  for(let i=0;i<8&&!s.finished;i++)s.step();
  const checkpoint=structuredClone(s.snapshot()),copy=CombatSession.restore(checkpoint);
  assert.deepEqual(copy.enemy.definition,s.enemy.definition);assert.deepEqual(copy.run(),s.run());assert.deepEqual(copy.snapshot(),s.snapshot());
 }
});
test('authored initial waits give the boss initiative and persist without reapplying on restore',()=>{
 const save=createGameSave(99008),definition=Rules.apply(G.generateFloorEcosystem(51,42).monsters[7],false,{damageBps:10000,waitBps:10000,openingPartyWaitCounts:1});
 const s=new CombatSession([save.inventory.player,...save.inventory.allies.map(a=>a.actor)],definition,0,new SeededPRNG(42));
 assert.equal(s.enemy.maxHp,definition.hp);assert.equal(s.nextActor(),s.enemy);assert.ok(s.party.every(a=>a.waitCount===1));
 const snapshot=structuredClone(s.snapshot());snapshot.party[0].waitCount=0;const copy=CombatSession.restore(snapshot);assert.equal(copy.party[0].waitCount,0);
 assert.throws(()=>Rules.apply(G.generateFloorEcosystem(51,42).monsters[7],false,{damageBps:10000,waitBps:10000,openingPartyWaitCounts:5}));
});
