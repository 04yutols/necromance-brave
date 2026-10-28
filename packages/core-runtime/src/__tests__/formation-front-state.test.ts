import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalMonsterAndSoulGenerator as G, CardinalTelemetrySynthesizer as Synth, SeededPRNG } from '@necromance/cardinal-engine';
import { CombatSession, createActor, TelemetryEffectResolver as T1 } from '../index.js';
function setup(){
 const party=(['PLAYER','DPS','TANK','HEAL'] as const).map(r=>createActor(r,r,10,{STR:20,VIT:20,AGI:20,DEX:20},100));
 T1.freeze(party[0],[Synth.synthesizeTier1('FRONT_TANK','STR',1)]);
 const enemy=structuredClone(G.generateFloorEcosystem(1,42).monsters[0]);enemy.hp=1000000;
 const s=new CombatSession(party,enemy,2,new SeededPRNG(42));s.party[0].activePostDelay=20;assert.ok(s.switch(s.party[0]));s.party[0].activePostDelay=20;return s;
}
test('new formations synchronize auto promotion, recovery expiry and dead actors without enabling rear effects',()=>{
 const s=setup(),p=s.party[0];assert.equal(p.tier1Front,false);assert.equal(T1.effects(p).atkMultiplier,1);
 s.formation.autoShift();assert.equal(p.tier1Front,false);
 s.party.find(a=>a.id===s.formation.slots[0])!.hp=0;s.formation.autoShift();assert.equal(s.formation.isFront(p),true);assert.equal(p.tier1Front,true);assert.equal(T1.effects(p).atkMultiplier,1+p.tier1Skills![0].effectValue);
 assert.equal(s.party.find(a=>a.hp===0)!.tier1Front,false);p.activePostDelay=0;assert.equal(T1.effects(p).atkMultiplier,1);
});
test('before and after auto promotion snapshots resume with identical effects, RNG and combat outcome',()=>{
 for(const promoted of [false,true]){const s=setup();s.party.find(a=>a.id===s.formation.slots[0])!.hp=0;if(promoted)s.formation.autoShift();const restored=CombatSession.restore(s.snapshot());s.formation.autoShift();restored.formation.autoShift();assert.deepEqual(restored.snapshot(),s.snapshot());assert.deepEqual(T1.effects(restored.party[0]),T1.effects(s.party[0]));s.run();restored.run();assert.deepEqual(restored.snapshot(),s.snapshot());}
});
test('unversioned battles retain old cached behavior and serialization until the next new battle',()=>{
 const modern=setup(),old=structuredClone(modern.snapshot());delete old.formationRulesetVersion;
 old.party.find(a=>a.id===old.slots[0])!.hp=0;const s=CombatSession.restore(old);assert.equal(s.formation.trackFront,false);assert.deepEqual(s.snapshot(),old);s.formation.autoShift();assert.equal(s.formation.isFront(s.party[0]),true);assert.equal(s.party[0].tier1Front,false);assert.equal(T1.effects(s.party[0]).atkMultiplier,1);assert.equal(Object.hasOwn(s.snapshot(),'formationRulesetVersion'),false);
 const bad=structuredClone(modern.snapshot());bad.formationRulesetVersion='FUTURE';assert.throws(()=>CombatSession.restore(bad),/formation rules/);
});
