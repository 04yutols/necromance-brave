import test from 'node:test';
import assert from 'node:assert/strict';
import {CardinalMonsterAndSoulGenerator,SeededPRNG} from '@necromance/cardinal-engine';
import {CombatSession,CombatPresentationJournal,GameRuntime,createGameSave,type EnemyAttackObservation} from '../index.js';
function fixture(ultimate=true){const g=new GameRuntime(createGameSave(76544)),d=CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,76544).monsters[7],c=new CombatSession(g.party,d,2,new SeededPRNG(42),g.events);c.enemy.phase2=ultimate;c.enemy.charging=c.enemy.definition.behaviorNodes.find(n=>n.id.endsWith(ultimate?'_ULT':'_HEAVY'))!;c.enemy.waitCount=0;c.party.forEach((a,n)=>a.waitCount=n?1000:1);return{g,c,j:new CombatPresentationJournal(g.events)};}

test('enemy hit observations preserve every actual hit and journal only reads the combat clock and random state',()=>{
 const{c,j}=fixture(),plain=CombatSession.restore(c.snapshot());let observed:EnemyAttackObservation|undefined;c.events.on('ON_ENEMY_ATTACK_RESOLVED',p=>observed=structuredClone(p));const before=JSON.stringify(c.snapshot());const view=j.read(c);assert.equal(view.enemy.intent!.remainingCounts,0);assert.equal(view.enemy.intent!.node.execution!.hitCount,4);assert.equal(JSON.stringify(c.snapshot()),before);j.begin(c);c.step();plain.step();const batch=j.finish()!;assert.deepEqual(c.snapshot(),plain.snapshot());assert.ok(observed?.results.length);for(const r of observed!.results){assert.equal(r.hits.reduce((a,b)=>a+b,0),r.hpBefore-r.hpAfter);assert.ok(r.hits.length<=4);const event=batch.events.find(e=>e.targetId===r.actorId||e.kind==='PARRY'&&e.actorId===r.actorId);assert.ok(event?.enemyAction);assert.equal(event.enemyAction.castId,observed!.castId);}assert.equal(c.events.takeDeliveryErrors().length,0);
});

test('parry, evasion and a victim defeated mid-chain do not invent additional damaging hits',()=>{
 const first=fixture();first.c.party[0].parryRemaining=6;first.c.party[0].hp=first.c.party[0].maxHp;first.c.party[2].hp=1;first.j.begin(first.c);first.c.step();const batch=first.j.finish()!,results=batch.events.find(e=>e.enemyAction)!.enemyAction!.results,parried=results.find(r=>r.actorId===first.c.party[0].id)!;assert.equal(parried.parried,true);assert.deepEqual(parried.hits,[]);const dead=results.find(r=>r.actorId===first.c.party[2].id)!;if(!dead.evaded){assert.equal(dead.hits.length,1);assert.equal(dead.hpAfter,0);}
 const evasion=fixture();evasion.c.rng.nextFloat=()=>0;evasion.j.begin(evasion.c);evasion.c.step();const avoided=evasion.j.finish()!;assert.ok(avoided.events.filter(e=>e.enemyAction).every(e=>e.enemyAction!.results.every(r=>r.evaded&&r.hits.length===0)));assert.equal(evasion.c.events.takeDeliveryErrors().length,0);
});

test('the real phase transition is observed once and reload never manufactures another transition',()=>{
 const{c,j}=fixture(false);c.enemy.charging=undefined;c.enemy.hp=Math.floor(c.enemy.maxHp*.5)+1;c.enemy.waitCount=200;c.party[0].waitCount=0;j.begin(c,{kind:'NORMAL'});c.step({kind:'NORMAL'});const b=j.finish()!;assert.equal(b.events.filter(e=>e.kind==='PHASE_CHANGE').length,1);assert.ok(b.after.enemy.phase2);const restored=CombatSession.restore(c.snapshot()),next=new CombatPresentationJournal(restored.events);next.begin(restored);assert.equal(next.finish(),undefined);assert.equal(restored.events.takeDeliveryErrors().length,0);
});
