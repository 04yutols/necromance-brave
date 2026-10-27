import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalMonsterAndSoulGenerator as G, SeededPRNG } from '@necromance/cardinal-engine';
import { CombatSession, GlobalEventBus, GameRuntime, createGameSave, createActor } from '../index.js';
function session(floor=1) {
  const party=(['PLAYER','DPS','TANK','HEAL'] as const).map(role=>createActor(role,role,10,{STR:20,VIT:20,AGI:20,DEX:20},100));
  return new CombatSession(party,G.generateFloorEcosystem(floor,42).monsters[7],0,new SeededPRNG(42));
}
test('delivery snapshots listeners and payloads, isolates exceptions and records bounded diagnostics',async()=>{
 const bus=new GlobalEventBus(),seen:number[]=[];let off=()=>{};
 bus.on('ON_TOWN_ENTER',p=>{off();bus.on('ON_TOWN_ENTER',()=>seen.push(3));(p.digest as string[]).push('CHANGED');});
 off=bus.on('ON_TOWN_ENTER',p=>{assert.deepEqual(p.digest,['ORIGINAL']);seen.push(2);});
 bus.on('ON_TOWN_ENTER',async()=>{throw new Error('ASYNC_FAILURE');});
 const payload={floor:1,returnReason:'RETURN' as const,digest:['ORIGINAL']};bus.emit('ON_TOWN_ENTER',payload);assert.deepEqual(seen,[2]);assert.deepEqual(payload.digest,['ORIGINAL']);await Promise.resolve();await Promise.resolve();assert.equal(bus.takeDeliveryErrors().length,2);
 bus.emit('ON_TOWN_ENTER',payload);assert.deepEqual(seen,[2,3]);
 for(let i=0;i<40;i++)bus.emit('ON_TOWN_ENTER',payload);assert.equal(bus.takeDeliveryErrors().length,32);
});
test('direct killing action notifies damage, defeat, end once; restore never replays history',()=>{
 const s=session(),trace:string[]=[];s.enemy.hp=1;s.enemy.def=0;s.party[0].atk=100000;s.rng.nextFloat=()=>.5;
 for(const event of ['ON_DAMAGE_CALC','ON_ENEMY_DEFEATED','ON_COMBAT_END'] as const)s.events.on(event,()=>{trace.push(event);});
 s.events.on('ON_ENEMY_DEFEATED',()=>{throw new Error('UI_FAILURE');});s.execute(s.party[0],{kind:'NORMAL'});assert.equal(s.won,true);assert.deepEqual(trace,['ON_DAMAGE_CALC','ON_ENEMY_DEFEATED','ON_COMBAT_END']);s.step();s.execute(s.party[0],{kind:'NORMAL'});assert.equal(trace.length,3);
 const events=new GlobalEventBus();events.on('ON_COMBAT_START',()=>assert.fail('restore start'));events.on('ON_COMBAT_END',()=>assert.fail('restore end'));const restored=CombatSession.restore(s.snapshot(),events);restored.step();assert.deepEqual(restored.snapshot(),s.snapshot());
 const legacy=structuredClone(s.snapshot());delete legacy.outcomeNotified;CombatSession.restore(legacy,events).step();
});
test('poison and elapsed burn end without a turn; simultaneous death is a loss with no defeat notification',()=>{
 for(const mode of ['POISON','BURN','SIMULTANEOUS'] as const){const s=session(),trace:string[]=[];s.enemy.phase2=true;s.events.on('ON_ACTOR_TURN_START',()=>trace.push('TURN'));s.events.on('ON_ENEMY_DEFEATED',()=>trace.push('DEFEAT'));s.events.on('ON_COMBAT_END',p=>trace.push(p.won?'WIN':'LOSS'));
 s.party.forEach(a=>a.waitCount=20);s.enemy.waitCount=0;s.enemy.hp=1;
 if(mode==='POISON')s.enemy.ailments.AIL_01_POISON={stacks:1,remaining:1,sourceAtk:1,tickProgress:0};
 else{s.enemy.waitCount=10;s.enemy.ailments.AIL_02_BURN={stacks:1,remaining:10,sourceAtk:100,tickProgress:0};if(mode==='SIMULTANEOUS'){s.party[0].hp=1;s.party[0].ailments.AIL_02_BURN={stacks:1,remaining:10,sourceAtk:100,tickProgress:0};}}
 s.step();assert.deepEqual(trace,mode==='SIMULTANEOUS'?['LOSS']:['DEFEAT','WIN']);s.step();assert.equal(trace.length,mode==='SIMULTANEOUS'?1:2);}
});
test('a phase interrupt precedes terminal observation; switch kills also finish once',()=>{
 const s=session(),trace:string[]=[];s.enemy.hp=510;s.enemy.maxHp=1000;s.party[0].atk=100;s.enemy.def=0;s.rng.nextFloat=()=>.5;
 s.events.on('ON_BOSS_PHASE_2',()=>trace.push('PHASE'));s.events.on('ON_COMBAT_END',()=>trace.push('END'));s.execute(s.party[0],{kind:'NORMAL'});assert.deepEqual(trace,['PHASE']);s.party[0].atk=100000;s.execute(s.party[0],{kind:'NORMAL'});assert.deepEqual(trace,['PHASE','END']);
 const chain=session();chain.enemy.hp=1;chain.enemy.def=0;chain.party.forEach(a=>{a.atk=100000;a.sp=100;});chain.party[0].activePostDelay=20;chain.rng.nextFloat=()=>.5;let ends=0;chain.events.on('ON_COMBAT_END',()=>ends++);assert.equal(chain.switch(chain.party[0]),true);assert.equal(ends,1);chain.step();assert.equal(ends,1);
});
test('runtime listeners cannot abort rewards; restoring settled combat cannot grant twice; orders notify only on command',async()=>{
 const save=createGameSave(42),g=new GameRuntime(save);let orders=0;g.events.on('ON_TACTICS_CHANGED',()=>orders++);g.changeStance('HATE_DIVERT');g.setCounterSupport(true);assert.equal(orders,2);
 (g as any).encounter(g.ecosystem.monsters[0]);assert.equal(orders,2);g.combat!.enemy.hp=1;g.party[0].atk=100000;g.party.forEach(a=>a.waitCount=20);g.party[0].waitCount=0;g.combat!.rng.nextFloat=()=>.5;
 g.events.on('ON_COMBAT_END',()=>{throw new Error('PRESENTATION_FAILURE');});g.advance({kind:'NORMAL'});assert.equal(g.combat,undefined);assert.ok((save.inventory.player.experience??0)>0);const before=structuredClone(save);g.advance();assert.deepEqual(save,before);await g.persist();new GameRuntime(structuredClone(save));
});
// The generic event key and its payload cannot be chosen independently.
function typeContract(bus:GlobalEventBus){
 // @ts-expect-error missing the target identity
 bus.emit('ON_DAMAGE_CALC',{actorId:'PLAYER',damage:1});
 // @ts-expect-error wrong order shape
 bus.emit('ON_TACTICS_CHANGED',{stance:'UNKNOWN',counterSupport:true});
}
void typeContract;
