import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{MemorySaveAdapter,GameSaveStore,GameRuntime,createCloudCheckpoint}from'../packages/core-runtime/dist/index.js';
import{requireMasterIntegrity}from'./lib/require-master-integrity.mjs';
import{MAX_BODY_BYTES}from'../packages/sync-server/dist/server.js';
requireMasterIntegrity();
const rows=[];
for(const account of[123,404,2026]){
 const raw=await readFile(`.local/audit/natural-authority-${account}.json`),save=JSON.parse(raw).save,backend={contents:{data:save,backups:[],cloud:{}},archives:[]},store=new GameSaveStore(new MemorySaveAdapter(backend));
 const start=performance.now(),loaded=await store.load(),loadMs=performance.now()-start;
 if(JSON.stringify(loaded)!==JSON.stringify(save))throw new Error('Large load changed the world');
 const writing=performance.now();await store.persist(loaded);const persistMs=performance.now()-writing,again=await store.load();
 if(JSON.stringify(again)!==JSON.stringify(save))throw new Error('Large round trip changed the world');new GameRuntime(again);const projection=createCloudCheckpoint(again);
 const cloudBytes=Buffer.byteLength(JSON.stringify({schemaVersion:1,baseRevision:0,operationId:crypto.randomUUID(),kind:'ON_TOWN_ENTER',checkpoint:projection}));if(cloudBytes>MAX_BODY_BYTES)throw new Error('Real progression exceeds sync server upload size');
 rows.push({account,sourceSha256:createHash('sha256').update(raw).digest('hex'),jsonBytes:Buffer.byteLength(JSON.stringify(save)),cloudBytes,cloudServerLimitBytes:MAX_BODY_BYTES,fingerprintCharacters:save.profile.authorityTrial.fingerprint.length,floor:save.profile.currentActiveFloor,authority:save.profile.authorityTrial.status,loadMs,persistMs,exactRoundTrip:true});
}
await writeFile('docs/verification/val03-large-save-roundtrip.json',JSON.stringify({date:new Date().toISOString(),passed:true,timingScope:'LOCAL_NODE_SINGLE_RUN_NOT_MOBILE_BENCHMARK',rows},null,2)+'\n');console.log(JSON.stringify({passed:true,rows}));
