import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalSkillMasteryRules as Rules, CardinalSwordSkillRules as Skills, CardinalFloorScaler as Scale, CardinalMonsterAndSoulGenerator as Enemies, SeededPRNG } from '@necromance/cardinal-engine';
import { CombatSession, createActor, SkillMasteryManager as Mastery, createGameSave, createCloudCheckpoint, restoreCloudCheckpoint } from '../index.js';
function battle(id='SK_SW1_01',value=0){
 const skill=Skills.all().find(s=>s.skillId===id)!,party=(['PLAYER','DPS','TANK','HEAL'] as const).map(r=>createActor(r,r,100,{STR:80,VIT:100,AGI:40,DEX:50},500));
 const p=party[0];p.weaponType=skill.weaponType;p.proficiency=1000;p.sp=100;Mastery.initialize(p);p.skillMastery![id]=value;
 const enemy=structuredClone(Enemies.generateFloorEcosystem(100,42).monsters[0]);Object.assign(enemy,{hp:1e8,def:100,maxBreak:1e8,weakPhysical:'NONE',weakElement:'NONE',resistPhysical:'NONE'});if(skill.target==='SINGLE_BACK')enemy.row='BACK';
 const s=new CombatSession(party,enemy,2,new SeededPRNG(2026));s.rng.nextFloat=()=>0;return{s,p};
}
test('all 84 catalog entries have stable legacy definitions and canonical per-floor mastery caps',()=>{
 Skills.validate();Rules.validate();assert.equal(Skills.all().length,84);assert.equal(Skills.all('1.0.0').length,42);
 for(let floor=1;floor<=100;floor++)assert.equal(Rules.cap(floor),Scale.getProficiencyCap(floor));
 for(const s of Skills.all())if(s.catalogVersion==='2.0.0')assert.throws(()=>Skills.get(s.weaponType,s.skillId,1000,'1.0.0'));
 assert.equal(Rules.gain(1,'SK_SW1_01',199),200);assert.equal(Rules.gain(1,'SK_SW1_01',600),600);assert.equal(Rules.cap(100),999.9);
});
test('a damaging multi-hit cast grants one mastery increment; misses, immune targets and rejected casts grant none',()=>{
 const {s,p}=battle('SK_SW1_12');p.sp=100;s.execute(p,{kind:'SKILL',skillId:'SK_SW1_12'});assert.equal(p.skillMastery!.SK_SW1_12,5);
 const immune=battle();immune.s.enemy.damageImmune=true;immune.s.execute(immune.p,{kind:'SKILL',skillId:'SK_SW1_01'});assert.equal(immune.p.skillMastery!.SK_SW1_01,0);
 const missed=battle();missed.s.rng.nextFloat=()=>.999999;missed.p.stats.DEX=0;missed.s.execute(missed.p,{kind:'SKILL',skillId:'SK_SW1_01'});assert.equal(missed.p.skillMastery!.SK_SW1_01,0);
 const rejected=battle();rejected.p.sp=0;const before=structuredClone(rejected.s.snapshot());assert.throws(()=>rejected.s.execute(rejected.p,{kind:'SKILL',skillId:'SK_SW1_01'}));assert.deepEqual(rejected.s.snapshot(),before);
});
test('mastered skills use the same damage, delay and SP plan as execution without modifying their authored definition',()=>{
 const fresh=battle(),trained=battle('SK_SW1_01',1000),definition=structuredClone(Skills.all()[0]);
 const freshCost=fresh.s.skillCost(fresh.p,'SK_SW1_01'),trainedCost=trained.s.skillCost(trained.p,'SK_SW1_01');assert.equal(trainedCost,freshCost-3);
 fresh.s.execute(fresh.p,{kind:'SKILL',skillId:'SK_SW1_01'});trained.s.execute(trained.p,{kind:'SKILL',skillId:'SK_SW1_01'});
 assert.equal(trained.p.sp,100-trainedCost);assert.ok(trained.s.enemy.maxHp-trained.s.enemy.hp>fresh.s.enemy.maxHp-fresh.s.enemy.hp);assert.ok(trained.p.waitCount<fresh.p.waitCount);assert.deepEqual(Skills.all()[0],definition);
});
test('mastery survives exact battle replay and cloud projection while old 42-skill snapshots remain frozen',()=>{
 const {s,p}=battle();s.rng.nextFloat=SeededPRNG.prototype.nextFloat.bind(s.rng);s.execute(p,{kind:'SKILL',skillId:'SK_SW1_01'});const checkpoint=structuredClone(s.snapshot()),a=CombatSession.restore(checkpoint),b=CombatSession.restore(checkpoint);a.run();b.run();assert.deepEqual(a.snapshot(),b.snapshot());
 const old=structuredClone(checkpoint);old.skillRulesetVersion='1.0.0';old.party.forEach(actor=>{delete actor.skillMastery;delete actor.skillMasteryRulesetVersion;});const resumed=CombatSession.restore(old);assert.equal(resumed.snapshot().skillRulesetVersion,'1.0.0');assert.throws(()=>resumed.execute(resumed.party[0],{kind:'SKILL',skillId:'SK_SW1_07'}));resumed.execute(resumed.party[0],{kind:'SKILL',skillId:'SK_SW1_01'});assert.equal(resumed.party[0].skillMastery,undefined);
 const save=createGameSave(84001);save.inventory.player.skillMastery={SK_SW1_01:125.5};const restored=restoreCloudCheckpoint(createCloudCheckpoint(save));assert.deepEqual(restored.inventory.player.skillMastery,save.inventory.player.skillMastery);
});
test('unknown or corrupt mastery is rejected and mirror actors cannot earn permanent mastery',()=>{
 assert.throws(()=>Rules.validateMap({INVALID:1}));assert.throws(()=>Rules.validateMap({SK_SW1_01:-1}));assert.throws(()=>Rules.validateMap({SK_SW1_01:1.234}));assert.throws(()=>Rules.validateMap({SK_SW1_01:1001}));
 const {s,p}=battle();const copy=structuredClone(p);copy.role='ENEMY';Mastery.gain(copy,100,'SK_SW1_01');assert.equal(copy.skillMastery!.SK_SW1_01,0);
 const corrupt=structuredClone(s.snapshot());corrupt.party[0].skillMasteryRulesetVersion='invalid';assert.throws(()=>CombatSession.restore(corrupt));
});
