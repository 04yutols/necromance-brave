import test from 'node:test';import assert from 'node:assert/strict';
import { config, CardinalFloorScaler as Scale, CardinalEncounterRules as Rules, CardinalEconomyRules as E, CardinalMonsterAndSoulGenerator as G, CardinalDungeonDAGGenerator as DAG, CardinalSoulRules, SeededPRNG } from '../index.js';
test('all floors use generated HP and ATK for rare species and valid souls with explicit defense and evasion',()=>{
 Rules.validate();for(let floor=1;floor<=100;floor++){
  const plain=E.rareRabbit(floor,42),rabbit=Rules.rareEnemy(floor,42,'RARE_RABBIT'),gold=Rules.rareEnemy(floor,42,'GOLDEN_BUG');assert.equal(rabbit.hp,plain.hp);assert.equal(rabbit.atk,plain.atk);assert.equal(rabbit.def,Math.floor(plain.def*Rules.rules.rareDefMultiplier));const insect=config.monsterAndSoulGenerator.speciesSkeletons.find(s=>s.code==='SKEL_INSECT')!;assert.equal(gold.hp,Math.floor(Scale.getEnemyBaseHp(floor)*insect.hpMod));assert.equal(gold.atk,Math.floor(Scale.getEnemyBaseAtk(floor)*insect.atkMod));assert.equal(gold.skeleton,'SKEL_INSECT');assert.equal(gold.soul.skeleton,'SKEL_INSECT');assert.equal(gold.evasionBps,4500);assert.doesNotThrow(()=>CardinalSoulRules.resolve(gold.soul));assert.ok(gold.hp>0&&gold.atk>0);
 }
});
test('rare previews are deterministic per node visit without changing the supplied random stream',()=>{
 const node=DAG.generate(1,'SPOT_02_FIELD',42)[0].find(n=>n.type==='NODE_01_NORMAL')!,seen=new Set();assert.ok(node);
 for(let seed=0;seed<5000;seed++){const a=Rules.plan(1,'SPOT_02_FIELD',node,seed,0);assert.equal(a,Rules.plan(1,'SPOT_02_FIELD',structuredClone(node),seed,0));if(a)seen.add(a);}assert.deepEqual([...seen].sort(),['GOLDEN_BUG','RARE_RABBIT']);assert.throws(()=>Rules.plan(1,'SPOT_02_FIELD',node,42,-1));
 const rng=new SeededPRNG(42),state=rng.getState();Rules.plan(1,'SPOT_02_FIELD',node,state,0);assert.equal(rng.getState(),state);
});
