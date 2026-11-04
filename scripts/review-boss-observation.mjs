import assert from 'node:assert/strict';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(process.argv[2]??'docs/design/device-quality/boss-phase-observation/preflight'),hash=b=>createHash('sha256').update(b).digest('hex'),inputs=[];
async function read(name){const bytes=await readFile(join(root,name));inputs.push({path:name,sha256:hash(bytes)});return JSON.parse(bytes);}
const browsers=[...new Set((await readdir(root)).filter(p=>/^(chromium|webkit)-transition\.json$/.test(p)).map(p=>p.split('-')[0]))];assert(browsers.length>0);
const rows=[];
for(const browser of browsers){
 const get=async mode=>{const r=await read(`${browser}-${mode}.json`);assert.equal(r.version,'progression-device-report-2');assert.equal(r.journalFailure,null);assert.equal(r.pendingJournalRecords,0);assert.equal(r.droppedRecords,0);assert(!r.records.some(e=>['PAGE_ERROR','UNHANDLED_REJECTION','CHECKPOINT_ERROR'].includes(e.kind)));const c=r.records.findLast(e=>e.kind==='ACTION_END'&&['act','wait'].includes(e.action));assert(c);assert.equal(c.outcome,'COMPLETED');assert.equal(c.battleObservation.version,'battle-command-observation-1');const checkpoint=r.records.findLast(e=>e.kind==='CHECKPOINT'&&e.reason==='EXPORT');assert.equal(checkpoint.matches,true);assert.equal(checkpoint.memorySha256,checkpoint.persistedSha256);return{r,c,checkpoint};};
 const normal=await get('transition'),o=normal.c.battleObservation;
 assert.equal(normal.c.before.enemy.phase,1);assert.equal(normal.c.after.enemy.phase,2);assert.equal(o.resolution.omittedEvents,0);assert.deepEqual(o.phaseTransition,{resolvedCount:1,completedClips:1,fullyObserved:true});assert.equal(o.playback.status,'COMPLETED');assert(o.playback.transitions[0].renderedFrames>0);assert.equal(o.playback.finalRenderedPhase,2);
 const lastBoot=normal.r.records.findLast(e=>e.kind==='CHECKPOINT'&&e.reason==='BOOT');assert.equal(lastBoot.state.enemy.phase,2);
 for(const [mode,status,reason]of [['button','SKIPPED','USER_SKIP'],['speed','SKIPPED','SPEED_SKIP'],['hidden','INTERRUPTED','HIDDEN'],['missing','UNAVAILABLE','SCENE_NOT_READY'],['error','ERROR','ERROR']]){
  const result=await get(mode),p=result.c.battleObservation;assert.equal(p.resolution.phaseChanges.length,1);assert.equal(p.phaseTransition.fullyObserved,false);assert.equal(p.playback.status,status);assert.equal(p.playback.reason,reason);assert.equal(p.playback.transitions[0].completed,false);assert.equal(result.c.after.enemy.phase,2);
 }
 const multi=await get('multi-hit'),cast=multi.c.battleObservation.resolution.enemyActions;assert.equal(cast.length,1);assert.equal(multi.c.battleObservation.phaseTransition,null);for(const result of cast[0].results)assert.equal(result.hits.length,4);
 const equality=await read(`${browser}-save-equality.json`);assert.equal(equality.fullSaveEquality,true);
 for(const width of [320,390]){const button=await read(`${browser}-button-${width}.json`);assert.equal(button.measurementButtonClickable,true);assert.equal(button.fullSavePreserved,true);assert.equal(button.exportedPhase,1);}
 rows.push({browser,build:normal.r.currentBuild,scope:'LOCAL_CONTROLLED_FIXTURES',phaseTransitionFullyObserved:true,reloadKeepsPhaseTwo:true,partialPlaybackNotCertified:true,multiHitCastCount:1,fullSaveEquality:true,saveSha256:equality.sha256,saveComparison:equality.comparison??'ORDINARY_VS_OBSERVED',measurementButtonWidths:[320,390]});
}
const source=[];for(const path of ['packages/ui-client/src/BattleCommandObservation.ts','packages/ui-client/src/ProgressionDeviceProbe.ts','packages/ui-client/src/main.ts','packages/ui-client/src/renderer/LiveBattleScene.ts','packages/ui-client/src/progression-probe.css'])source.push({path,sha256:hash(await readFile(new URL('../'+path,import.meta.url)))});
await writeFile(join(root,'REVIEW.json'),JSON.stringify({source,version:'boss-observation-preflight-review-1',inputs,rows,physicalBossMeasured:false,naturalUnlockMeasured:false,q5Complete:false},null,2)+'\n');console.log(JSON.stringify({browsers,phaseAndPlaybackSeparated:true,fullSavePreserved:true,physicalBossMeasured:false}));
