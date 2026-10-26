import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalSwordSkillRules as Rules, CardinalMonsterAndSoulGenerator as G, SeededPRNG } from '@necromance/cardinal-engine';
import { CombatSession, createActor, AllyCombatAIEngine } from '../index.js';
function setup(id:string) {
 const skill=Rules.all().find(s=>s.skillId===id)!;
 const party=(['PLAYER','DPS','TANK','HEAL'] as const).map(r=>createActor(r,r,10,{STR:40,VIT:30,AGI:30,DEX:30},200));
 const p=party[0];p.weaponType=skill.weaponType;p.proficiency=1000;p.sp=p.maxSp=1000;
 const d=structuredClone(G.generateFloorEcosystem(1,42).monsters[0]);Object.assign(d,{hp:1000000,maxBreak:1000000,def:100,weakPhysical:'NONE',resistPhysical:'NONE',weakElement:'NONE'});
 if(skill.target==='SINGLE_BACK')d.row='BACK';
 const s=new CombatSession(party,d,2,new SeededPRNG(42));s.rng.nextFloat=()=>.01;return{s,p,skill};
}
test('all eighty-four skills execute their own hit packets, costs, delays and authored effects',()=>{
 Rules.validate();
 for(const skill of Rules.all()){
  const {s,p}=setup(skill.skillId),cost=s.skillCost(p,skill.skillId),events:any[]=[];
  s.events.on('ON_DAMAGE_CALC',e=>events.push(e));s.execute(p,{kind:'SKILL',skillId:skill.skillId});
  assert.ok(s.enemy.hp<s.enemy.maxHp,skill.skillId);assert.ok(p.sp<=1000-cost+8*20,skill.skillId);
  assert.ok(p.waitCount>0,skill.skillId);assert.equal(events.length,1,skill.skillId);assert.equal(events[0].skillId,skill.skillId);assert.ok(events[0].hits>=skill.hits);
  for(const a of skill.execution.ailments??[])assert.ok(s.enemy.ailments[a.id as keyof typeof s.enemy.ailments],skill.skillId+' '+a.id);
  for(const b of skill.execution.buffs??[])assert.ok(p.buffs.some(v=>v.stat===b.stat),skill.skillId);
  for(const b of skill.execution.debuffs??[])assert.ok(s.enemy.buffs.some(v=>v.stat===b.stat),skill.skillId);
  if(skill.execution.enemyWait)assert.equal(s.enemy.waitCount,skill.execution.enemyWait);
  if(skill.execution.superArmor)assert.equal(p.superArmorRemaining,p.waitCount);
  if(skill.execution.frontShieldBps)assert.ok((p.shieldHp??0)>0);
 }
});
test('unavailable skills and insufficient SP reject before consuming state or random numbers',()=>{
 const {s,p,skill}=setup(Rules.all()[1].skillId);p.proficiency=0;
 const before=structuredClone(s.snapshot());assert.throws(()=>s.execute(p,{kind:'SKILL',skillId:skill.skillId}));assert.deepEqual(s.snapshot(),before);
 p.proficiency=1000;p.sp=0;const empty=structuredClone(s.snapshot());assert.throws(()=>s.execute(p,{kind:'SKILL',skillId:skill.skillId}),/SP/);assert.deepEqual(s.snapshot(),empty);
 assert.throws(()=>s.execute(p,{kind:'SKILL',skillId:'INVALID'}));
});
test('modern skill snapshots resume exactly without mutating their source; older snapshots retain legacy AI',()=>{
 const {s,p,skill}=setup(Rules.all()[8].skillId);s.rng.nextFloat=SeededPRNG.prototype.nextFloat.bind(s.rng);
 s.execute(p,{kind:'SKILL',skillId:skill.skillId});const saved=structuredClone(s.snapshot()),copy=CombatSession.restore(saved),original=structuredClone(saved);
 assert.deepEqual(s.run(),copy.run());assert.deepEqual(s.party,copy.party);assert.deepEqual(saved,original);
 const old=structuredClone(original);delete old.skillRulesetVersion;delete (old as any).legacySkills;assert.equal(CombatSession.restore(old).legacySkills,true);
 assert.equal(AllyCombatAIEngine.decideTurnAction(p,s.party,s.enemy,'FOCUS_ASSAULT').kind,'SKILL');
});
