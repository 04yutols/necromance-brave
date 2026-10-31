import test from 'node:test';
import assert from 'node:assert/strict';
import {CardinalMonsterAndSoulGenerator,SeededPRNG} from '@necromance/cardinal-engine';
import {CombatSession,CombatPresentationJournal,createGameSave,GameRuntime} from '../index.js';
const session=()=>{const g=new GameRuntime(createGameSave(76544)),c=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(76544),g.events);c.party.forEach((a,n)=>a.waitCount=n*20);c.enemy.waitCount=200;return{g,c,journal:new CombatPresentationJournal(g.events)};};
test('presentation observations capture real results without advancing CTB, RNG or damage',()=>{
 const{c,journal}=session(),plain=CombatSession.restore(c.snapshot());journal.begin(c,{kind:'NORMAL'});c.step({kind:'NORMAL'});plain.step({kind:'NORMAL'});const b=journal.finish()!;assert.deepEqual(c.snapshot(),plain.snapshot());assert.equal(b.before.enemy.hp,plain.enemy.maxHp);assert.equal(b.after.enemy.hp,c.enemy.hp);assert.equal(b.events[0].damage,plain.enemy.maxHp-plain.enemy.hp);assert.equal(b.events[0].after.enemy.hp,c.enemy.hp);assert.equal(b.events[0].weight,'NORMAL');b.after.party[0].hp=0;assert.notEqual(c.party[0].hp,0);assert.equal(journal.finish(),undefined);journal.dispose();
});
test('killing hits and zero-damage actions remain present after domain settlement',()=>{
 const{c,journal}=session();c.enemy.hp=1;journal.begin(c,{kind:'NORMAL'});c.execute(c.party[0],{kind:'NORMAL'});const b=journal.finish()!;assert.equal(b.before.enemy.hp,1);assert.equal(b.after.enemy.hp,0);assert.equal(b.events[0].damage,1);assert.equal(c.finished,true);
 const next=session();next.journal.begin(next.c,{kind:'NORMAL'});next.c.rng.nextFloat=()=>.999;next.c.execute(next.c.party[0],{kind:'NORMAL'});const miss=next.journal.finish()!;assert.equal(miss.events[0].damage,0);assert.equal(miss.events[0].after.enemy.hp,miss.before.enemy.hp);
});
test('cancel, disposal and unobserved reloads never replay historical hits',()=>{
 const{c,journal}=session();journal.begin(c);c.execute(c.party[0],{kind:'LIGHT'});journal.cancel();assert.equal(journal.finish(),undefined);journal.begin(c);assert.equal(journal.finish(),undefined);journal.dispose();c.execute(c.party[0],{kind:'NORMAL'});assert.equal(journal.finish(),undefined);assert.equal(c.events.takeDeliveryErrors().length,0);
 const restored=CombatSession.restore(c.snapshot());const j=new CombatPresentationJournal(restored.events);j.begin(restored);assert.equal(j.finish(),undefined);assert.ok(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters.length);
});

test('unprepared soul and counter actions retain their real labels without visual substitution',()=>{
 const{c,journal}=session();journal.begin(c,{kind:'SOUL'});const soul=journal.finish()!;assert.equal(soul.events[0].label,'ソウル解放');assert.equal(soul.events[0].weight,'MID');journal.begin(c);c.events.emit('ON_DAMAGE_CALC',{actorId:c.party[0].id,targetId:c.enemy.id,damage:3,source:'AEGIS_COUNTER'});assert.equal(journal.finish()!.events[0].label,'反撃');journal.dispose();
});

test('an entirely evaded non-boss cast still records its actual result without changing combat',()=>{
 const{c,journal}=session();c.party.forEach(a=>a.waitCount=1000);c.enemy.waitCount=0;c.enemy.charging=c.enemy.definition.behaviorNodes[1];const plain=CombatSession.restore(c.snapshot());c.rng.nextFloat=plain.rng.nextFloat=()=>0;journal.begin(c);c.step();plain.step();const batch=journal.finish()!;assert.deepEqual(c.snapshot(),plain.snapshot());assert.ok(batch.events.length);const observed=batch.events.find(e=>e.enemyAction)!.enemyAction!;assert.ok(observed.results.every(r=>r.evaded&&r.hits.length===0&&r.hpBefore===r.hpAfter));journal.dispose();
});
