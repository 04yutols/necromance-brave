import { CardinalTownEconomyGenerator, CardinalUniqueSkillSynthesizer, CardinalShieldGenerator, type WeaponCategory } from '@necromance/cardinal-engine';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameSave, GameSaveStore, MemorySaveAdapter } from '../store/GameSaveStore.js';
import { createCloudCheckpoint, restoreCloudCheckpoint } from '../cloud/CloudCheckpoint.js';
import { CloudSyncController } from '../cloud/CloudSyncController.js';
import { GameRuntime } from '../GameRuntime.js';

test('cloud projection strips exploration and combat effects and preserves settlement high-water and owned assets',()=>{
 const save=createGameSave(80801),g=new GameRuntime(save);g.startSpot('SPOT_02_FIELD');g.chooseNode(0);
 save.run.collectedCol=777;save.run.unappraisedLoot=[structuredClone(save.inventory.playerEquippedWeapon)];save.inventory.allies[0].pendingLoot=[structuredClone(save.inventory.allies[0].equippedWeapon)];
 save.inventory.player.environmentWard=true;save.inventory.player.mealGrade='PREMIUM';save.inventory.player.hp=1;save.inventory.player.waitCount=20;
 save.run.combatSerial=321;save.floors[0].counters.milestoneCombatSerial=400;save.inventory.playerWallet.col=123;save.profile.authorityTrialAttemptSerial=9;
 const projection=createCloudCheckpoint(save),restored=restoreCloudCheckpoint(projection);
 assert.equal((projection as unknown as Record<string,unknown>).run,undefined);assert.equal(projection.inventory.player.environmentWard,undefined);assert.equal(projection.inventory.player.mealGrade,undefined);assert.equal(projection.inventory.allies[0].pendingLoot.length,0);
 assert.equal(restored.run.activeSpotId,'SPOT_01_TOWN');assert.equal(restored.run.collectedCol,0);assert.equal(restored.run.unappraisedLoot.length,0);assert.equal(restored.inventory.playerWallet.col,123);assert.equal(restored.run.combatSerial,400);assert.equal(restored.run.lastSettledCombatSerial,400);assert.equal(restored.profile.authorityTrialAttemptSerial,9);assert.equal(restored.inventory.player.hp,restored.inventory.player.maxHp);
 assert.equal(save.run.unappraisedLoot.length,1);assert.equal(save.inventory.player.hp,1);assert.doesNotThrow(()=>new GameRuntime(restored));
});
test('invalid and unsafe cloud data cannot become a local save',()=>{
 const checkpoint=createCloudCheckpoint(createGameSave(80802));
 for(const change of [(c:any)=>c.schemaVersion=9,(c:any)=>c.inventory.playerWallet.col=-1,(c:any)=>c.floors[0].spotExplorePct[0]=101,(c:any)=>c.inventory.allies[0].pendingLoot.push({}),(c:any)=>c.inventory.player.potions.hp=100,(c:any)=>c.profile.authorityTrial={status:'ACTIVE'},(c:any)=>c.inventory.allies[0].actor.id=c.inventory.player.id]){
  const copy=structuredClone(checkpoint);change(copy);assert.throws(()=>restoreCloudCheckpoint(copy));
 }
 assert.throws(()=>restoreCloudCheckpoint(JSON.parse('{"__proto__":{"polluted":true}}')));assert.equal(({} as any).polluted,undefined);
});
test('milestone unique thresholds use canonical PPHM integers rather than probability fractions',()=>{
 const save=createGameSave(81313);save.floors[0].cachedBaseUniqueRate=1000;save.floors[0].milestoneFlags=1;const projected=createCloudCheckpoint(save);assert.equal(restoreCloudCheckpoint(projected).floors[0].cachedBaseUniqueRate,1000);const bad=structuredClone(projected);bad.floors[0].cachedBaseUniqueRate=10001;assert.throws(()=>restoreCloudCheckpoint(bad));
});
test('offline sync and legacy callback failures preserve successful local writes and durable outboxes',async()=>{
 const adapter=new MemorySaveAdapter(),cloud=new CloudSyncController(adapter,async()=>{throw new Error('offline');}),store=new GameSaveStore(adapter);store.attachCloud(cloud);
 await cloud.configure('http://127.0.0.1:8787','a'.repeat(43));const save=createGameSave(80803);save.inventory.playerWallet.col=444;
 await store.persist(save,'ON_TOWN_ENTER');await cloud.flush();assert.equal((await store.load())!.inventory.playerWallet.col,444);assert.equal((await cloud.status()).pending,true);assert.equal((await cloud.status()).lastError,'NETWORK_OR_SERVER_ERROR');
 const restarted=new CloudSyncController(adapter,async()=>{throw new Error('offline');});assert.equal((await restarted.status()).pending,true);assert.equal(JSON.stringify(save).includes('aaaaaaa'),false);
 const legacy=new GameSaveStore(new MemorySaveAdapter(),async()=>{throw new Error('network');});await legacy.persist(save,'ON_TOWN_ENTER');assert.equal((await legacy.load())!.inventory.playerWallet.col,444);assert.equal(legacy.lastSyncError,'SYNC_FAILED');
});
test('town transactions create cloud checkpoints but exploration saves stay local',async()=>{
 const adapter=new MemorySaveAdapter(),cloud=new CloudSyncController(adapter,async()=>{throw new Error('offline');}),store=new GameSaveStore(adapter);store.attachCloud(cloud);await cloud.configure('http://127.0.0.1:8787','b'.repeat(43));
 const g=new GameRuntime(createGameSave(80804),store);await g.persist();await cloud.flush();let first='';await adapter.cloudTransaction(s=>{first=s.pending!.operationId;return{state:s,value:undefined};});g.startSpot('SPOT_02_FIELD');await g.persist();await cloud.flush();await adapter.cloudTransaction(s=>{assert.equal(s.pending!.operationId,first);return{state:s,value:undefined};});
});
test('invalid local assets preserve the last valid save and cannot replace its durable outbox',async()=>{
 const adapter=new MemorySaveAdapter(),cloud=new CloudSyncController(adapter,async()=>{throw new Error('offline');}),store=new GameSaveStore(adapter);store.attachCloud(cloud);await cloud.configure('http://127.0.0.1:8787','d'.repeat(43));
 const valid=createGameSave(80805);await store.persist(valid,'ON_TOWN_ENTER');await cloud.flush();const invalid=structuredClone(valid);invalid.inventory.playerWallet.col=-1;await assert.rejects(store.persist(invalid,'ON_TOWN_ENTER'));assert.equal((await store.load())!.inventory.playerWallet.col,0);assert.equal((await cloud.status()).pending,true);
});
test('a transport timeout does not prevent local persistence and leaves a retryable checkpoint',async()=>{
 const adapter=new MemorySaveAdapter(),cloud=new CloudSyncController(adapter,async(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('timeout')),{once:true})),10),store=new GameSaveStore(adapter);store.attachCloud(cloud);await cloud.configure('http://127.0.0.1:8787','e'.repeat(43));
 await store.persist(createGameSave(80806),'ON_TOWN_ENTER');assert.ok(await store.load());await cloud.flush();assert.equal((await cloud.status()).pending,true);assert.equal((await cloud.status()).lastError,'NETWORK_OR_SERVER_ERROR');
});

test('all four authority equipment layouts restore from actual owned gear without losing sub-hand stats',()=>{
 for(const [main,sub] of [['SWORD_1H','RAPIER'],['AXE_2H','SCYTHE'],['SWORD_1H','SHIELD'],['KATANA','EMPTY']] as const){
  const save=createGameSave(80807),stock=CardinalTownEconomyGenerator.generateTownMarketAndRecipes(81,0,42).stock;
  save.profile.currentActiveFloor=81;save.profile.highestFloorReached=81;save.inventory.playerEquippedWeapon=structuredClone(stock.find(w=>w.weaponType===main)!);
  save.inventory.playerOffHand=sub==='EMPTY'?undefined:sub==='SHIELD'?CardinalShieldGenerator.market(81)[0]:structuredClone(stock.find(w=>w.weaponType===(sub as WeaponCategory))!);
  save.profile.authority=CardinalUniqueSkillSynthesizer.synthesizeTier2Authority(main,sub,{STR:700,AGI:1000,VIT:700,DEX:700});
  const game=new GameRuntime(save);game.refreshEquipment();const before=save.inventory.player;
  const restored=restoreCloudCheckpoint(createCloudCheckpoint(save));const resumed=new GameRuntime(restored);assert.equal(resumed.save.inventory.player.atk,before.atk);assert.equal(resumed.save.inventory.player.def,before.def);assert.equal(resumed.save.inventory.player.authority!.topology,before.authority!.topology);assert.deepEqual(restored.inventory.playerOffHand,save.inventory.playerOffHand);
 }
});
