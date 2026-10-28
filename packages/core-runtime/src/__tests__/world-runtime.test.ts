import test from 'node:test';
import assert from 'node:assert/strict';
import {CardinalPartyQuestGenerator as Quests,CardinalWorldRules as Rules,canonicalJson,sha256} from '@necromance/cardinal-engine';
import {createWorldSave,WorldRuntime,validateWorldSave,decodeWorldSave,createWorldCheckpoint,restoreWorldCheckpoint,PartyDomainContext,MemorySaveAdapter,WorldSaveStore,type WorldSaveV3,type WorldCommand} from '../index.js';

const normalize=(s:WorldSaveV3)=>({...s,revision:0});
async function command(w:WorldRuntime,c:WorldCommand,key='command'){
  const s=w.snapshot(),p=s.parties.P0000;
  return w.dispatch({worldId:w.worldId,partyId:'P0000',clientCommandId:`${key}/${p.actionSeq}`,expectedRevision:w.revision,expectedPartyActionSeq:p.actionSeq,command:c});
}
/** Synthetic door/claim fixture for settlement tests, never a reachable-growth claim. */
function ready(save:WorldSaveV3,id:string){
  const p=save.parties[id],floor=p.floors[1];floor.milestoneFlags=256;floor.bossRoomState=1;
  const definitions=Quests.generate(1,save.world.seed).filter(q=>q.requiredForDeparture);
  for(const definition of definitions){p.quests.instances[definition.id]={id:sha256(canonicalJson([save.world.id,p.id,definition.id,definition.version])),definition,acceptedAtMs:0,baselines:{},status:'CLAIMED'};}
  floor.questClaims=definitions.map(q=>q.id);
}
function clearCpuSchedules(save:WorldSaveV3){for(const p of Object.values(save.parties)){p.pending=undefined;p.lastSettledActionSeq=p.actionSeq;p.status='IDLE';}save.world.commandQueue=[];}

test('foreground time, suspension and frame partition preserve the same world without offline catch-up',async()=>{
  const initial=createWorldSave(4001,{worldId:'clock-world',cpuParties:1}),a=new WorldRuntime(initial),b=new WorldRuntime(initial);
  for(let i=0;i<8;i++)await a.advanceForeground(1000);
  for(let i=0;i<32;i++)await b.advanceForeground(250);
  assert.deepEqual(normalize(a.snapshot()),normalize(b.snapshot()));
  const before=a.snapshot();a.pause('HIDDEN');a.pause('NARRATIVE');await a.advanceForeground(1000);a.resume('HIDDEN');await a.advanceForeground(1000);assert.deepEqual(a.snapshot(),before);
  a.resume('NARRATIVE');await a.advanceForeground(2001);assert.deepEqual(a.snapshot(),before);
  const restored=new WorldRuntime(decodeWorldSave(a.snapshot()).save);assert.deepEqual(restored.snapshot(),a.snapshot());
});

test('CPU expedition earns real XP, leaves the human untouched and resumes the same queued battles',async()=>{
  const initial=createWorldSave(4002,{worldId:'expedition-world',cpuParties:1}),a=new WorldRuntime(initial);
  await a.advanceTicks(250);const mid=a.snapshot(),b=new WorldRuntime(restoreWorldCheckpoint(createWorldCheckpoint(mid)));
  assert.deepEqual({...mid.parties.P0000,knowledge:initial.parties.P0000.knowledge},initial.parties.P0000);
  assert.ok(mid.parties.P0001.profile.playerLevel>1);
  assert.ok(Object.values(mid.parties.P0001.knowledge.monsterObservations).some(o=>o.wins>0));
  assert.deepEqual(Object.keys(mid.parties.P0001.floors),['1']);
  await a.advanceTicks(100);await b.advanceTicks(100);assert.deepEqual(a.snapshot(),b.snapshot());
  validateWorldSave(a.snapshot(),true);
});

test('same-tick contention collects all candidates before drawing, independent of queue order',async()=>{
  const initial=createWorldSave(4003,{worldId:'contention-world',cpuParties:1});clearCpuSchedules(initial);ready(initial,'P0000');ready(initial,'P0001');
  const human={id:`${initial.world.id}/P0000/1`,partyId:'P0000',seq:1,due:6,phase:'ARRIVAL' as const,command:{kind:'BEGIN_BOSS' as const}};
  const cpu={...human,id:`${initial.world.id}/P0001/2`,partyId:'P0001',seq:2};
  for(const a of [human,cpu]){const p=initial.parties[a.partyId];p.actionSeq=a.seq;p.lastSettledActionSeq=a.seq-1;p.pending=a;p.status='BUSY';}initial.world.commandQueue=[human,cpu];
  const reverse=structuredClone(initial);reverse.world.commandQueue.reverse();const a=new WorldRuntime(initial),b=new WorldRuntime(reverse);
  await a.advanceTicks(6);await b.advanceTicks(6);
  assert.deepEqual(a.snapshot(),b.snapshot());const s=a.snapshot(),boss=s.world.bosses[1];
  assert.equal(boss.state,'ENGAGED');assert.deepEqual(boss.lastContention!.candidates,['P0000','P0001']);
  assert.equal(Object.values(s.parties).filter(p=>p.battleDriver?.boss).length,1);
  const loser=s.parties[boss.partyId==='P0000'?'P0001':'P0000'];
  assert.equal(loser.inventory.player.experience,0);assert.equal(loser.run.activeSpotId,'SPOT_06_LABYRINTH');assert.equal(loser.run.currentDepth,15);
});

test('one shared boss victory grants only its owner rewards and opens a passage without personal credit',async()=>{
  const initial=createWorldSave(4004,{worldId:'victory-world',cpuParties:1});clearCpuSchedules(initial);ready(initial,'P0000');ready(initial,'P0001');
  const w=new WorldRuntime(initial);await command(w,{kind:'BEGIN_BOSS'});await w.advanceTicks(6);
  const engaged=w.snapshot(),p=engaged.parties.P0000;
  const forged=structuredClone(engaged);forged.parties.P0000.battleDriver!.boss=false;
  forged.world.bosses[1].state='AVAILABLE';delete forged.world.bosses[1].partyId;delete forged.world.bosses[1].encounterId;delete forged.world.bosses[1].compiledDigest;
  assert.throws(()=>decodeWorldSave(forged),{code:'INVALID_COMBAT_BINDING'});
  // A completed-battle settlement fixture; outcome probability is tested separately.
  p.run.combatSnapshot!.enemy.hp=0;
  const win=new WorldRuntime(engaged);await command(win,{kind:'COMBAT_OPERATION',action:{kind:'NORMAL'}});await win.advanceTicks(1);
  const done=win.snapshot();assert.equal(done.world.bosses[1].state,'DEFEATED');assert.equal(done.world.globalMaxOpenFloor,2);
  assert.equal(done.parties.P0000.floors[1].bossRoomState,2);assert.equal(done.parties.P0000.profile.highestFloorReached,1);
  assert.equal(done.parties.P0001.floors[1].bossRoomState,1);assert.equal(done.parties.P0001.inventory.player.experience,0);
  assert.equal(done.parties.P0001.profile.highestFloorReached,1);
  await assert.rejects(command(win,{kind:'BEGIN_BOSS'}),{code:'TARGET_UNAVAILABLE'});
  assert.deepEqual(restoreWorldCheckpoint(createWorldCheckpoint(done)),done);
});

test('more than 32 same-tick events remain private until all slices commit atomically',async()=>{
  const initial=createWorldSave(4005,{worldId:'slice-world',cpuParties:64});
  for(const p of Object.values(initial.parties))if(p.pending){p.pending.due=2;}
  initial.world.commandQueue=Object.values(initial.parties).flatMap(p=>p.pending?[p.pending]:[]);
  const w=new WorldRuntime(initial);await w.advanceForeground(2000);
  assert.equal(w.tick,0);assert.equal(w.catchingUp,true);
  assert.ok(Object.values(w.snapshot().parties).every(p=>Object.keys(p.quests.instances).length===0));
  w.discardUncommittedSlice();await w.drainSlice();assert.equal(w.tick,0);await w.drainSlice();assert.equal(w.tick,2);
  assert.ok(Object.values(w.snapshot().parties).filter(p=>p.controller==='CPU').every(p=>p.lastSettledActionSeq===1&&p.pending?.command.kind==='TOWN_BATCH'));
});

test('CAS, failed writes and duplicate commands preserve the last committed world',async()=>{
  const adapter=new MemorySaveAdapter<WorldSaveV3>(undefined,decodeWorldSave),store=new WorldSaveStore(adapter);await store.load();
  const initial=createWorldSave(4006,{worldId:'storage-world',cpuParties:1});await store.persist(initial);
  let fail=true;const w=new WorldRuntime(initial,async s=>{if(fail)throw new Error('quota');await store.persist(s);});
  await assert.rejects(w.advanceForeground(1000));assert.deepEqual(w.snapshot(),initial);assert.deepEqual(await store.load(),initial);assert.deepEqual(w.pauseReasons,['SAVE_FAILED']);
  fail=false;await w.retrySave();await w.drainSlice();assert.equal(w.tick,1);
  const staleStore=new WorldSaveStore(adapter.fork()),stale=await staleStore.load();assert.ok(stale);
  const s=w.snapshot(),q=new PartyDomainContext(s,s.parties.P0000).save.profile.partyQuests!;
  const id=Quests.generate(1,s.world.seed).find(q=>!q.prerequisiteId)!.id;
  const request={worldId:w.worldId,partyId:'P0000',clientCommandId:'repeat',expectedRevision:w.revision,expectedPartyActionSeq:0,command:{kind:'ACCEPT_QUEST' as const,id}};
  const receipt=await w.dispatch(request),after=w.snapshot();assert.deepEqual(await w.dispatch(request),receipt);assert.deepEqual(w.snapshot(),after);
  await assert.rejects(staleStore.persist(stale!),{code:'CONFLICT'});assert.equal(q.worldId,w.worldId);
});

test('world decoder rejects ownership, clock, pending command and combat binding corruption',async()=>{
  const initial=createWorldSave(4007,{worldId:'invalid-world',cpuParties:1});
  for(const change of [(s:WorldSaveV3)=>{s.world.tick=100;},(s:WorldSaveV3)=>{s.parties.P0001.inventory.player.id='P0000/LEADER';},(s:WorldSaveV3)=>{s.world.commandQueue=[];},(s:WorldSaveV3)=>{s.world.rulesDigest='unknown';},(s:WorldSaveV3)=>{s.world.recentEvents=[null as never];},(s:WorldSaveV3)=>{s.parties.P0000.knowledge.knownParties={UNKNOWN:null as never};}]){const bad=structuredClone(initial);change(bad);assert.throws(()=>decodeWorldSave(bad));}
  const w=new WorldRuntime(initial);await assert.rejects(command(w,{kind:'WAIT',ticks:0}),{code:'INVALID_STATE'});assert.deepEqual(w.snapshot(),initial);
  await assert.rejects(command(w,{kind:'COMBAT_OPERATION',action:{kind:'SKILL'}}),{code:'INVALID_COMMAND'});assert.deepEqual(w.snapshot(),initial);assert.equal(w.paused,false);
  const orphan=structuredClone(initial),orphanAction=structuredClone(orphan.world.commandQueue[0]);clearCpuSchedules(orphan);orphanAction.partyId='UNKNOWN';orphanAction.id=orphan.world.id+'/UNKNOWN/1';orphan.world.commandQueue=[orphanAction];assert.throws(()=>decodeWorldSave(orphan),{code:'INVALID_QUEUE'});
  const receipt=structuredClone(initial);receipt.parties.P0000.recentReceipts=[null as never];assert.throws(()=>decodeWorldSave(receipt),{code:'INVALID_RECEIPT'});
});

test('two parties own separate instances of the same quest in one shared world',async()=>{
  const w=new WorldRuntime(createWorldSave(4008,{worldId:'quest-world',cpuParties:1}));
  const id=Quests.generate(1,w.snapshot().world.seed).filter(q=>q.requiredForDeparture&&!q.prerequisiteId).map(q=>q.id).sort()[0];
  await command(w,{kind:'ACCEPT_QUEST',id});await w.advanceTicks(20);
  const checkpoint=w.snapshot(),human=checkpoint.parties.P0000,cpu=checkpoint.parties.P0001;
  assert.ok(cpu.quests.instances[id]);assert.notEqual(human.quests.instances[id].id,cpu.quests.instances[id].id);
  for(const o of human.quests.instances[id].definition.objectives){if(o.condition.kind==='COUNTER')human.floors[1].counters[o.condition.key]=o.condition.required;if(o.condition.kind==='EXPLORE')human.floors[1].spotExplorePct[o.condition.spot]=o.condition.required;}
  const settle=new WorldRuntime(checkpoint);await command(settle,{kind:'CLAIM_QUEST',id});await settle.advanceTicks(2);
  const result=settle.snapshot();assert.equal(result.parties.P0000.quests.instances[id].status,'CLAIMED');assert.equal(result.parties.P0001.quests.instances[id].status,'ACCEPTED');assert.equal(result.parties.P0001.inventory.playerWallet.col,0);
  const view=settle.getPartyView();view.party.inventory.playerWallet.col=999999;
  assert.notEqual(settle.snapshot().parties.P0000.inventory.playerWallet.col,999999);
  view.runtime.save.profile.floorDefinitions!.push(null as never);assert.deepEqual(settle.snapshot().floorDefinitions,[]);
});

test('a shared seal affects the next boss compiler without granting a personal milestone or altering a running boss',async()=>{
  const initial=createWorldSave(4009,{worldId:'seal-world',cpuParties:1});clearCpuSchedules(initial);ready(initial,'P0000');
  const w=new WorldRuntime(initial);await command(w,{kind:'BEGIN_BOSS'});await w.advanceTicks(6);
  const active=w.snapshot(),definition=structuredClone(active.parties.P0000.run.combatSnapshot!.enemy.definition);
  active.parties.P0001.floors[1].milestoneFlags=2;active.world.bosses[1].sealed=true;active.world.bosses[1].sealRecord={partyId:'P0001',tick:6,eventId:'seal-world/EVENT/1'};
  const resumed=new WorldRuntime(active);await resumed.advanceTicks(1);
  assert.deepEqual(resumed.snapshot().parties.P0000.run.combatSnapshot!.enemy.definition,definition);
  assert.equal(resumed.snapshot().parties.P0000.floors[1].milestoneFlags&2,0);
  const sealed=createWorldSave(4010,{worldId:'sealed-start',cpuParties:1});clearCpuSchedules(sealed);ready(sealed,'P0000');
  sealed.parties.P0001.floors[1].milestoneFlags=2;sealed.world.bosses[1].sealed=true;sealed.world.bosses[1].sealRecord={partyId:'P0001',tick:0,eventId:'sealed-start/EVENT/1'};
  const next=new WorldRuntime(sealed);await command(next,{kind:'BEGIN_BOSS'});await next.advanceTicks(6);
  assert.equal(next.snapshot().parties.P0000.run.combatSnapshot!.enemy.definition.environmentalAura,undefined);
  assert.equal(next.snapshot().parties.P0000.floors[1].milestoneFlags&2,0);
});
