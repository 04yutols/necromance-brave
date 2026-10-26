import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGameSave, createCloudCheckpoint, GameSaveStore, MemorySaveAdapter, CloudSyncController, type CloudFetch } from '@necromance/core-runtime';
import { startSyncServer, hashToken, createAccount } from '../server.js';
const token='a'.repeat(43),otherToken='b'.repeat(43);
async function fixture(t:test.TestContext){
 const dir=await mkdtemp(join(tmpdir(),'necromance-sync-'));const options={dataDir:dir,accounts:[{accountId:'primary',tokenHash:hashToken(token)},{accountId:'secondary',tokenHash:hashToken(otherToken)}],port:0};
 let service=await startSyncServer(options);t.after(async()=>{await service.close();await rm(dir,{recursive:true,force:true});});
 return{dir,get service(){return service;},async restart(){await service.close();service=await startSyncServer(options);return service;}};
}
function device(url:string,fetcher?:CloudFetch,adapter=new MemorySaveAdapter()){
 const cloud=new CloudSyncController(adapter,fetcher),store=new GameSaveStore(adapter);store.attachCloud(cloud);
 return{cloud,store,adapter,configure:()=>cloud.configure(url,token)};
}
const payload=(col=123,baseRevision=0,operationId='test_operation_0001')=>{const save=createGameSave(80808);save.inventory.playerWallet.col=col;return{schemaVersion:1,baseRevision,operationId,kind:'ON_TOWN_ENTER',checkpoint:createCloudCheckpoint(save)};};
const json=async(response:Response):Promise<any>=>response.json();
const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'};

test('HTTP auth, CORS, account separation, schema limits, CAS and idempotency survive restart',async t=>{
 const f=await fixture(t);let url=f.service.url+'/v1/save';
 assert.equal((await fetch(url)).status,401);assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+'x'.repeat(43)}})).status,401);
 assert.equal((await fetch(url,{headers:{...headers,Origin:'https://untrusted.invalid'}})).status,403);
 assert.equal((await fetch(url,{method:'OPTIONS',headers:{Origin:'http://127.0.0.1:4173'}})).headers.get('access-control-allow-origin'),'http://127.0.0.1:4173');
 assert.equal((await fetch(url,{headers})).status,404);
 const p=payload();let response=await fetch(url,{method:'PUT',headers,body:JSON.stringify(p)});assert.equal(response.status,200);assert.equal((await json(response)).revision,1);
 response=await fetch(url,{method:'PUT',headers,body:JSON.stringify(p)});assert.equal((await json(response)).revision,1);
 assert.equal((await fetch(url,{method:'PUT',headers,body:JSON.stringify({...payload(999),operationId:p.operationId})})).status,422);
 response=await fetch(url,{method:'PUT',headers,body:JSON.stringify(payload(999,0,'test_operation_0002'))});assert.equal(response.status,409);assert.equal((await json(response)).checkpoint.inventory.playerWallet.col,123);
 assert.equal((await fetch(url,{headers:{Authorization:`Bearer ${otherToken}`}})).status,404);
 assert.equal((await fetch(url,{method:'PUT',headers,body:JSON.stringify({...p,checkpoint:{schemaVersion:9}})})).status,422);
 assert.equal((await fetch(url,{method:'PUT',headers,body:'x'.repeat(5*1024*1024+1)})).status,413);
 await f.restart();url=f.service.url+'/v1/save';assert.equal((await json(await fetch(url,{headers}))).revision,1);
 assert.equal((await json(await fetch(url,{method:'PUT',headers,body:JSON.stringify(p)}))).revision,1);
 const file=await readFile(join(f.dir,'primary.json'),'utf8');assert.equal(file.includes(token),false);
});
test('lost HTTP acknowledgement retries the durable operation exactly once',async t=>{
 const f=await fixture(t);let lose=true;
 const d=device(f.service.url,async(url,options)=>{const response=await fetch(url,options);if(options.method==='PUT'&&lose){lose=false;throw new Error('lost response');}return response;});await d.configure();const save=createGameSave(80809);save.inventory.playerWallet.col=456;
 await d.store.persist(save,'ON_TOWN_ENTER');await d.cloud.flush();assert.equal((await d.cloud.status()).pending,true);
 const resumed=device(f.service.url,undefined,d.adapter);await resumed.cloud.flush();assert.equal((await resumed.cloud.status()).pending,false);assert.equal((await resumed.cloud.status()).revision,1);assert.equal((await json(await fetch(f.service.url+'/v1/save',{headers}))).revision,1);
});
test('a newer checkpoint written while its predecessor is in flight remains queued and rebases',async t=>{
 const f=await fixture(t);let release!:()=>void,ready!:()=>void;const gate=new Promise<void>(r=>release=r),sent=new Promise<void>(r=>ready=r);let held=false;
 const d=device(f.service.url,async(url,options)=>{const response=await fetch(url,options);if(options.method==='PUT'&&!held){held=true;ready();await gate;}return response;});await d.configure();const save=createGameSave(80810);
 await d.store.persist(save,'ON_TOWN_ENTER');await sent;save.inventory.playerWallet.col=999;await d.store.persist(save,'ON_TOWN_ENTER');release();await d.cloud.flush();
 assert.equal((await d.cloud.status()).revision,2);assert.equal((await d.cloud.status()).pending,false);assert.equal((await json(await fetch(f.service.url+'/v1/save',{headers}))).checkpoint.inventory.playerWallet.col,999);
 await d.store.persist(save,'ON_TOWN_ENTER');await d.cloud.flush();assert.equal((await d.cloud.status()).revision,2);
});
test('two devices resolve conflicts by whole-checkpoint choice with a reversible local backup',async t=>{
 const f=await fixture(t),a=device(f.service.url),b=device(f.service.url);await a.configure();await b.configure();const sa=createGameSave(80811),sb=createGameSave(80812);
 sa.inventory.playerWallet.col=100;await a.store.persist(sa,'ON_TOWN_ENTER');await a.cloud.flush();await b.store.persist(sb,'ON_TOWN_ENTER');await b.cloud.flush();assert.equal((await b.cloud.status()).conflict!.revision,1);
 const restored=await b.cloud.chooseRemote();assert.equal(restored.profile.accountId,sa.profile.accountId);assert.equal((await b.cloud.status()).hasBackup,true);
 sa.inventory.playerWallet.col=200;await a.store.persist(sa,'ON_TOWN_ENTER');await a.cloud.flush();restored.inventory.playerWallet.col=300;await b.store.persist(restored,'ON_TOWN_ENTER');await b.cloud.flush();assert.equal((await b.cloud.status()).conflict!.revision,2);assert.equal((await b.store.load())!.inventory.playerWallet.col,300);
 await b.cloud.chooseLocal(restored);assert.equal((await b.cloud.status()).revision,3);assert.equal((await json(await fetch(f.service.url+'/v1/save',{headers}))).checkpoint.inventory.playerWallet.col,300);
 sa.inventory.playerWallet.col=400;await a.store.persist(sa,'ON_TOWN_ENTER');await a.cloud.flush();const selected=await a.cloud.chooseRemote();assert.equal(selected.inventory.playerWallet.col,300);assert.equal((await a.cloud.restoreBackup()).inventory.playerWallet.col,400);
});
test('connection changes isolate in-flight credentials and restore refuses an active expedition',async t=>{
 const f=await fixture(t);let release!:()=>void,ready!:()=>void;const gate=new Promise<void>(r=>release=r),sent=new Promise<void>(r=>ready=r);
 const d=device(f.service.url,async(url,options)=>{const response=await fetch(url,options);if(options.method==='PUT'){ready();await gate;}return response;});await d.configure();await d.store.persist(createGameSave(80813),'ON_TOWN_ENTER');await sent;await d.cloud.disconnect();release();await d.cloud.flush();assert.equal((await d.cloud.status()).connected,false);assert.equal((await d.cloud.status()).revision,undefined);
 const b=device(f.service.url);await b.configure();const local=createGameSave(80814);local.run.activeSpotId='SPOT_02_FIELD';await b.store.persist(local);await b.cloud.inspectRemote();await assert.rejects(()=>b.cloud.chooseRemote());assert.equal((await b.store.load())!.run.activeSpotId,'SPOT_02_FIELD');
});
test('history is bounded and private account creation never stores plaintext credentials',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'necromance-sync-account-'));const credential=await createAccount(dir,'test_account');assert.equal(credential.length,43);assert.equal((await readFile(join(dir,'accounts.json'),'utf8')).includes(credential),false);
 let time=new Date('2026-01-01T00:00:00Z');const service=await startSyncServer({dataDir:dir,port:0,now:()=>time});t.after(async()=>{await service.close();await rm(dir,{recursive:true,force:true});});
 await assert.rejects(()=>startSyncServer({dataDir:dir,port:0}));
 const auth={Authorization:`Bearer ${credential}`,'Content-Type':'application/json'};
 for(let i=0;i<25;i++)assert.equal((await fetch(service.url+'/v1/save',{method:'PUT',headers:auth,body:JSON.stringify(payload(i,i,`history_operation_${String(i).padStart(4,'0')}`))})).status,200);
 let record=JSON.parse(await readFile(join(dir,'test_account.json'),'utf8'));assert.equal(record.history.length,20);
 time=new Date('2026-03-01T00:00:00Z');await fetch(service.url+'/v1/save',{method:'PUT',headers:auth,body:JSON.stringify(payload(25,25,'history_operation_last'))});record=JSON.parse(await readFile(join(dir,'test_account.json'),'utf8'));assert.equal(record.history.length,0);assert.equal(record.operations.length,1);assert.equal(record.current.revision,26);
});
test('concurrent controllers sharing an outbox deduplicate one operation without clearing a newer one',async t=>{
 const f=await fixture(t),adapter=new MemorySaveAdapter(),a=device(f.service.url,undefined,adapter),b=device(f.service.url,undefined,adapter);await a.configure();
 const save=createGameSave(80815);await a.store.persist(save,'ON_TOWN_ENTER');await Promise.all([a.cloud.flush(),b.cloud.flush()]);assert.equal((await a.cloud.status()).revision,1);assert.equal((await b.cloud.status()).pending,false);
 save.inventory.playerWallet.col=17;await b.store.persist(save,'ON_TOWN_ENTER');await Promise.all([a.cloud.flush(),b.cloud.flush()]);assert.equal((await a.cloud.status()).revision,2);assert.equal((await(await fetch(f.service.url+'/v1/save',{headers})).json() as any).checkpoint.inventory.playerWallet.col,17);
});
