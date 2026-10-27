import test from'node:test';
import assert from'node:assert/strict';
import{createGameSave,GameRuntime,GameSaveStore,MemorySaveAdapter,CloudSyncController,type MemorySaveBackend}from'../index.js';
function legacy(data:unknown){const backend:MemorySaveBackend={contents:{data:structuredClone(data),backups:[],cloud:{}},archives:[]};return{backend,adapter:new MemorySaveAdapter(backend)};}
test('legacy saves migrate once, retain body resources, and archive the exact original',async()=>{
 const original:any=createGameSave(81301);original.version=1;delete original.inventory.oreTier;original.inventory.player.hp=7;original.inventory.playerWallet.col=333;
 const{backend,adapter}=legacy(original),store=new GameSaveStore(adapter),save=(await store.load())!;assert.equal(save.version,2);assert.equal(save.inventory.oreTier,1);assert.equal(save.inventory.player.hp,7);assert.equal(save.inventory.playerWallet.col,333);assert.deepEqual(backend.archives[0].data,original);assert.equal(store.loadNotes.length,1);
 await store.load();assert.equal(store.loadNotes.length,0);assert.equal(backend.archives.length,1);
});
test('a town save retains its unused safe-loot marker while the next departure initializes it',async()=>{
 const save=createGameSave(81314);save.run.safeLootCount=1;const{adapter}=legacy(save),store=new GameSaveStore(adapter),loaded=(await store.load())!;assert.equal(loaded.run.safeLootCount,1);const g=new GameRuntime(loaded);g.startSpot('SPOT_02_FIELD');assert.equal(g.save.run.safeLootCount,0);
});
test('legacy active trial scaffolds return to preparation without granting or spending anything',async()=>{
 const original:any=createGameSave(81302);original.profile.hiddenTrialMapPurchased=true;original.profile.authorityTrial={status:'ACTIVE'};original.inventory.playerWallet.col=123;
 const{backend,adapter}=legacy(original),store=new GameSaveStore(adapter),save=(await store.load())!;assert.equal(save.profile.authorityTrial,undefined);assert.equal(save.profile.authority,undefined);assert.equal(save.profile.hiddenTrialMapPurchased,true);assert.equal(save.inventory.playerWallet.col,123);assert.equal((backend.archives[0].data as any).profile.authorityTrial.status,'ACTIVE');
});
test('old active skill snapshots retain skill rules and RNG without replaying past telemetry',async()=>{
 const save=createGameSave(81303);for(const a of[save.inventory.player,...save.inventory.allies.map(a=>a.actor)]){delete a.skillMastery;delete a.skillMasteryRulesetVersion;}
 const g=new GameRuntime(save);g.state.milestoneFlags=256;g.startBoss();g.combat!.skillRulesetVersion='1.0.0';for(const a of g.party){delete a.skillMastery;delete a.skillMasteryRulesetVersion;}await g.persist();delete save.run.combatSerial;delete save.run.lastSettledCombatSerial;delete save.run.telemetryCursor;const state=save.run.combatSnapshot!.randomState;
 const{adapter}=legacy(save),loaded=(await new GameSaveStore(adapter).load())!,copy=new GameRuntime(loaded);assert.equal(copy.combat!.skillRulesetVersion,'1.0.0');assert.equal(copy.combat!.rng.getState(),state);assert.equal(copy.party[0].skillMasteryRulesetVersion,undefined);assert.equal(loaded.profile.authority,undefined);assert.ok(loaded.run.combatSerial);assert.ok(loaded.run.telemetryCursor);
});
test('corrupt and future saves cannot be silently overwritten and original exports remain available',async()=>{
 for(const mutate of[(s:any)=>s.inventory.playerWallet.col=-1,(s:any)=>s.version=999,(s:any)=>s.run.collectedCol=-1,(s:any)=>s.profile.proficiencyMap={},(s:any)=>s.profile.combatTelemetry.UNKNOWN=1]){
  const original:any=createGameSave(81304);mutate(original);const{backend,adapter}=legacy(original),store=new GameSaveStore(adapter);await assert.rejects(store.load());assert.equal(store.exportCurrent(),JSON.stringify(original,null,2));await assert.rejects(store.persist(createGameSave(81304)));assert.deepEqual(backend.contents.data,original);
 }
});
test('backup recovery archives corruption and adopts one exact save without healing or merging wallets',async()=>{
 const good=createGameSave(81305);good.inventory.playerWallet.col=41;good.inventory.player.hp=12;const bad=structuredClone(good);bad.inventory.playerWallet.col=-1;
 const{backend,adapter}=legacy(bad);backend.contents.backups=[{id:7,json:JSON.stringify(good)}];const store=new GameSaveStore(adapter);await assert.rejects(store.load());assert.equal(store.recovery!.backups.length,1);const restored=(await store.restoreLocalBackup(7))!;assert.equal(restored.inventory.playerWallet.col,41);assert.equal(restored.inventory.player.hp,12);assert.deepEqual(backend.archives[0].data,bad);assert.equal(store.recovery,undefined);
});
test('independent writers reject stale world saves and preserve current data through cloud metadata updates',async()=>{
 const first=new MemorySaveAdapter(),a=new GameSaveStore(first),s=createGameSave(81306);await a.persist(s);const fork=first.fork(),b=new GameSaveStore(fork),old=(await b.load())!;s.inventory.playerWallet.col=50;await a.persist(s);old.inventory.playerWallet.col=500;await assert.rejects(b.persist(old),e=>(e as any).code==='CONFLICT');
 const cloud=new CloudSyncController(fork,async()=>{throw new Error('offline');});await cloud.status();assert.equal(fork.issue?.code,'CONFLICT');await assert.rejects(cloud.persistLocal(old),e=>(e as any).code==='CONFLICT');assert.equal((await a.load())!.inventory.playerWallet.col,50);
 await b.load();old.inventory.playerWallet.col=51;await b.persist(old);assert.equal((await a.load())!.inventory.playerWallet.col,51);
});
test('unversioned old-client writes are detected by exact content comparison',async()=>{
 const{backend,adapter}=legacy(undefined),store=new GameSaveStore(adapter),save=createGameSave(81307);await store.load();await store.persist(save);(backend.contents.data as any).inventory.playerWallet.col=88;await assert.rejects(store.persist(save));await assert.rejects(store.load());assert.equal(store.recovery!.canAdopt,true);const adopted=(await store.adoptOriginal())!;assert.equal(adopted.inventory.playerWallet.col,88);assert.equal((backend.archives[0].data as any).inventory.playerWallet.col,88);
});
test('recovery uses the inspected revision rather than silently adopting a newer tab revision',async()=>{
 const good=createGameSave(81315),bad=structuredClone(good);bad.inventory.playerWallet.col=-1;const{backend,adapter}=legacy(bad);backend.contents.backups=[{id:0,json:JSON.stringify(good)}];const a=new GameSaveStore(adapter),b=new GameSaveStore(adapter.fork());await assert.rejects(a.load());await assert.rejects(b.load());await a.restoreLocalBackup(0);await assert.rejects(b.restoreLocalBackup(0),e=>(e as any).code==='CONFLICT');assert.equal(backend.archives.length,1);
});
test('non-JSON corruption remains archived even when only a backup can be exported',async()=>{
 const bad:any={version:2};bad.cycle=bad;const good=createGameSave(81316),{backend,adapter}=legacy(bad);backend.contents.backups=[{id:0,json:JSON.stringify(good)}];const store=new GameSaveStore(adapter);await assert.rejects(store.load());assert.throws(()=>store.exportCurrent());await store.restoreLocalBackup(0);const archived:any=backend.archives[0].data;assert.equal(archived.cycle,archived);assert.equal((await store.load())!.profile.accountId,81316);
});
test('a new storage generation rejects stale writers even if metadata was lost and JSON is identical',async()=>{
 const{backend,adapter}=legacy(undefined),a=new GameSaveStore(adapter),save=createGameSave(81317);await a.load();await a.persist(save);const b=new GameSaveStore(adapter.fork());await b.load();backend.contents.meta=undefined;await a.load();await a.persist(save);await assert.rejects(b.persist(save),e=>(e as any).code==='CONFLICT');
});
test('backup rotation, explicit import and new-game archives never merge or erase old data',async()=>{
 const{backend,adapter}=legacy(undefined),store=new GameSaveStore(adapter),save=createGameSave(81308);await store.load();for(let n=0;n<6;n++){save.inventory.playerWallet.col=n;await store.persist(save);}assert.equal(backend.contents.backups.length,3);
 const imported=createGameSave(81309);imported.inventory.playerWallet.col=100;await store.importLocalSave(JSON.stringify(imported));assert.equal((await store.load())!.inventory.playerWallet.col,100);assert.equal((backend.archives[0].data as any).inventory.playerWallet.col,5);await store.archiveAndStartNew();assert.equal(await store.load(),undefined);assert.equal(backend.archives.length,2);await store.persist(createGameSave(81310));assert.equal((await store.load())!.profile.accountId,81310);
});
test('failed writes keep the last durable save and expose a persistent error for export',async()=>{
 const adapter=new MemorySaveAdapter(),save=createGameSave(81311);await adapter.write(save);const store=new GameSaveStore({read:()=>adapter.read(),write:async()=>{throw new Error('quota');}});await store.load();save.inventory.playerWallet.col=700;await assert.rejects(store.persist(save));assert.equal((await adapter.read())!.inventory.playerWallet.col,0);assert.equal(store.storageIssue?.code,'STORAGE_FAILED');assert.equal(JSON.parse(store.exportCurrent(save)).inventory.playerWallet.col,700);
});
test('corrupt combat actors, formations, moves and future skill versions are rejected without settlement',async()=>{
 const g=new GameRuntime(createGameSave(81312));g.state.milestoneFlags=256;g.startBoss();await g.persist();
 for(const change of[(s:any)=>s.run.combatSnapshot.party[0].hp=-1,(s:any)=>s.run.combatSnapshot.slots[1]=s.run.combatSnapshot.slots[0],(s:any)=>s.run.combatSnapshot.enemy.definition.behaviorNodes[0].damageMult=NaN,(s:any)=>s.run.combatSnapshot.skillRulesetVersion='future']){
  const data=structuredClone(g.save);change(data);const{backend,adapter}=legacy(data),store=new GameSaveStore(adapter);await assert.rejects(store.load());assert.deepEqual(backend.contents.data,data);assert.equal((backend.contents.data as any).floors[0].bossRoomState,1);assert.equal(backend.archives.length,0);
 }
});

test('validation cannot be skipped by routing a validated store adapter through an unvalidated cloud adapter',async()=>{
 let writes=0;const cloudAdapter={read:async()=>undefined,write:async()=>{writes++;},cloudTransaction:async(update:any)=>{const r=update({revision:0},undefined);if(r.save)writes++;return r.value;}};
 const store=new GameSaveStore(new MemorySaveAdapter());store.attachCloud(new CloudSyncController(cloudAdapter));const bad=createGameSave(81302);bad.inventory.playerWallet.col=-1;await assert.rejects(()=>store.persist(bad));assert.equal(writes,0);
 const native=new MemorySaveAdapter();await assert.rejects(()=>native.write(bad));assert.equal(await native.read(),undefined);
});
