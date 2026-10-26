import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalMonsterAndSoulGenerator as G, CardinalBossRules, SeededPRNG, tier1 } from '@necromance/cardinal-engine';
import { CombatSession, createActor, BossBattleCompiler, CTBTimelineEngine, EnvironmentalAuraResolver, BuffStackingResolver } from '../index.js';
function session(floor=1,flags=0) {
 const party=(['PLAYER','DPS','TANK','HEAL'] as const).map(role=>createActor(role,role,100,{STR:20,VIT:100,AGI:10,DEX:20},100));
 const s=new CombatSession(party,G.generateFloorEcosystem(floor,42).monsters[7],flags,new SeededPRNG(42)); s.rng.nextFloat=()=>.99; return s;
}
test('all fixed boss effects compile from typed opcodes and sealing removes the entire aura and tagged behavior',()=>{
 CardinalBossRules.validate();
 for(let f=1;f<=10;f++) {const s=session(f),b=tier1.floors[f-1].floorBoss;assert.deepEqual(s.enemy.definition.environmentalAura!.opcodes,b.gimmick.opcodes);assert.equal(s.enemy.definition.behaviorNodes.find(n=>n.execution)!.execution!.hitCount,b.phase2Ultimate.execution.hitCount);assert.equal(BossBattleCompiler.compile(s.enemy.definition,2).environmentalAura,undefined);assert.ok(!BossBattleCompiler.compile(s.enemy.definition,2).behaviorNodes.some(n=>n.sealMilestone));const sealed=session(f,2);assert.equal(EnvironmentalAuraResolver.effects(sealed.enemy).slipPct,0);}
 assert.equal(EnvironmentalAuraResolver.effects(session(5).enemy).slipPct,.02);assert.equal(EnvironmentalAuraResolver.effects(session(8).enemy).bleedChanceBonus,.3);
});
test('fixed ultimates execute exact named stack counts, front targeting and defense down without multiplying total damage by hits',()=>{
 for(let floor=1;floor<=10;floor++) {const s=session(floor,2),node=s.enemy.definition.behaviorNodes.find(n=>n.execution)!;s.enemy.atk=1;s.enemy.phase2=true;s.enemy.charging=node;s.enemy.waitCount=0;
  for(const a of s.party){a.maxHp=a.hp=100000;a.def=1000;a.parryRemaining=0;} (s as any).enemyTurn();
  const targets=s.party.filter(a=>a.damageTaken>0);assert.equal(targets.length,node.targetRule==='ALL'?4:node.targetRule==='FRONT'?2:1);
  for(const t of targets)for(const effect of node.execution!.ailments)assert.equal(t.ailments[effect.id as keyof typeof t.ailments]?.stacks,effect.stacks);
  if(floor===10)assert.equal(BuffStackingResolver.effective(targets[0],'DEF'),700);
 }
 const s=session(1,2),node=s.enemy.definition.behaviorNodes.find(n=>n.execution)!; s.enemy.charging=node;s.enemy.phase2=true;s.enemy.atk=10;for(const a of s.party){a.def=0;a.hp=a.maxHp=100000;}
 (s as any).enemyTurn();assert.ok(s.party[0].damageTaken<10*node.damageMult*2);
});
test('poison killing the enemy ends the battle before its queued attack; KO regeneration cannot revive anyone',()=>{
 const s=session();s.enemy.phase2=true;s.enemy.hp=1;s.enemy.waitCount=0;s.party.forEach(a=>a.waitCount=100);s.enemy.ailments.AIL_01_POISON={stacks:1,remaining:3,sourceAtk:1,tickProgress:0};const hp=s.party.map(a=>a.hp);s.step();assert.equal(s.won,true);assert.deepEqual(s.party.map(a=>a.hp),hp);
 const p=session();p.party[0].hp=1;p.party[0].waitCount=0;p.party[0].soulEffects={turnHpRegenBps:10000};p.party[0].ailments.AIL_01_POISON={stacks:1,remaining:3,sourceAtk:1,tickProgress:0};p.step();assert.equal(p.party[0].hp,0);assert.equal(p.won,false);
});
test('parry reports gross recovery 35 and net 25, and blizzard halves gross recovery to 17',()=>{
 const s=session(),p=s.party[0];p.sp=20;assert.equal(s.timeline.beginParry(p,5),true);assert.equal(p.sp,10);assert.ok(s.timeline.resolveParry(p,s.enemy.id));assert.equal(p.sp,45);
 p.sp=20;s.timeline.beginParry(p,5);s.timeline.resolveParry(p,s.enemy.id,.5);assert.equal(p.sp,27);
 const cold=session(41),node=cold.enemy.definition.behaviorNodes.find(n=>n.isTelegraphedSkill)!;cold.enemy.charging=node;cold.party.forEach(a=>a.parryRemaining=0);cold.party[0].parryRemaining=6;cold.party[0].sp=10;(cold as any).enemyTurn();assert.equal(cold.party[0].sp,27);
});
test('typed auras and in-flight fixed attacks restore exactly, and simultaneous player and enemy death is a loss',()=>{
 const s=session(9);s.enemy.phase2=true;s.enemy.charging=s.enemy.definition.behaviorNodes.find(n=>n.execution);const snapshot=structuredClone(s.snapshot()),a=CombatSession.restore(snapshot),b=CombatSession.restore(structuredClone(snapshot));assert.deepEqual(a.run(),b.run());assert.deepEqual(a.party,b.party);
 const invalid=structuredClone(s.snapshot());invalid.bossRulesetVersion='future';assert.throws(()=>CombatSession.restore(invalid));delete invalid.bossRulesetVersion;assert.doesNotThrow(()=>CombatSession.restore(invalid));
 const dead=session();dead.party[0].hp=0;dead.enemy.hp=0;assert.equal(dead.won,false);assert.equal(dead.finished,true);
});
