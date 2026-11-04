import {assertOrdinaryProgressionReport,assertOrdinaryProgressionReview,ordinaryReviewProvenance} from './progression-report-domain.mjs';
import assert from 'node:assert/strict';

const stateSave=s=>s?.save;
const hex=/^[a-f0-9]{64}$/;
export function reviewSubmittedProgression(r,deployment){
 assertOrdinaryProgressionReport(r);
 assert.equal(r.version,'progression-device-report-1');assert.equal(r.scope,'ACTUAL_GAME_INPUT_AND_SAVE_OBSERVATION');assert.equal(r.saveDatabase,'necromance-brave-progression-device-v1');
 assert.equal(r.device.classification,'IPHONE_SAFARI');assert.equal(r.device.browser,'Safari');assert.deepEqual(r.currentBuild,{commit:deployment.implementationCommit,dirty:false});assert.equal(r.journalFailure,null);assert.equal(r.droppedRecords,0);assert(Array.isArray(r.records)&&r.records.length>0);
 const opens=r.records.filter(e=>e.kind==='PAGE_OPEN'),pages=new Set(opens.map(e=>e.pageId)),actions=[],checkpoints=[],active=new Map(),finished=new Map(),started=new Set(),seeds=new Set(),downed=new Set(),restored=new Set();
 assert(opens.length>=2);assert.equal(pages.size,opens.length);
 for(const e of opens){assert.deepEqual(e.build,r.currentBuild);assert.equal(e.url,deployment.entryUrl);assert(e.ua.includes('iPhone')&&e.ua.includes('Safari'));}
 const pageTimes=new Map();
 for(const e of r.records){
  assert(pages.has(e.pageId));assert(Number.isFinite(e.pageMs)&&e.pageMs>=0);assert(Number.isFinite(Date.parse(e.at)));assert(e.pageMs>=(pageTimes.get(e.pageId)??0));pageTimes.set(e.pageId,e.pageMs);
  assert(!['PAGE_ERROR','UNHANDLED_REJECTION','CHECKPOINT_ERROR','CHECKPOINT_UNAVAILABLE'].includes(e.kind),'Error or unavailable checkpoint recorded');
  if(e.kind==='STATE'){assert.equal(e.state.storageIssue,null);if(stateSave(e.state))seeds.add(e.state.save.seed);}
  if(e.kind==='ACTION_BEGIN'){assert(!active.has(e.pageId),'An action remains unfinished');active.set(e.pageId,e);}
  if(e.kind==='ACTION_END'){
   const begin=active.get(e.pageId);assert(begin,'Action end has no begin');assert.equal(e.action,begin.action);assert.equal(e.value,begin.value);assert.deepEqual(e.before,begin.state);active.delete(e.pageId);assert.equal(e.outcome,'COMPLETED');assert.equal(e.after.busy,false);assert.equal(e.after.storageIssue,null);
   const f=e.callbackIntervals;for(const key of ['count','over50Count','omittedCount'])assert(Number.isSafeInteger(f[key])&&f[key]>=0);assert.equal(f.omittedCount,0);assert(f.over50Count<=f.count);if(f.count){assert(Number.isFinite(f.p95Ms)&&f.p95Ms>=0&&f.p95Ms<=f.maxMs);assert.equal(f.maxMs>50,f.over50Count>0);}else{assert.equal(f.p95Ms,null);assert.equal(f.maxMs,null);assert.equal(f.over50Count,0);}
   assert(Number.isFinite(e.handlerAndPresentationMs)&&e.handlerAndPresentationMs>=0);const before=stateSave(e.before),after=stateSave(e.after);if(after)seeds.add(after.seed);
   if(before&&after){assert.equal(before.seed,after.seed);for(const actor of after.actors){const previous=before.actors.find(a=>a.id===actor.id);assert(previous);if(previous.hp>0&&actor.hp===0)downed.add(actor.id);if(previous.hp===0&&actor.hp>0&&e.after.atTown)restored.add(actor.id);}}
   if(!e.before.combat&&e.after.combat){assert(after);assert(Number.isSafeInteger(after.combatSerial)&&after.combatSerial>0);started.add(`${after.seed}:${after.combatSerial}`);}
   if(e.battle){assert(e.before.combat);assert(before);assert.equal(e.battle.serial,before.combatSerial);if(e.battle.finished){const key=`${before.seed}:${e.battle.serial}`,row={seed:before.seed,serial:e.battle.serial,won:e.battle.won,enemyId:e.battle.enemyId,rank:e.battle.enemyRank};assert(started.has(key),'Battle has no observed start');if(finished.has(key))assert.deepEqual(finished.get(key),row);finished.set(key,row);if(row.won)assert(after.lastSettledCombatSerial>=row.serial);else assert.equal(e.after.atTown,true);}}
   actions.push(e);
  }
  if(e.kind==='CHECKPOINT'){
   assert.equal(e.inconsistent,false);assert.equal(e.issue,null);
   if(e.persistedSha256===null){assert.equal(e.memorySha256,null);assert.equal(e.matches,null);assert.equal(e.revision,null);}else{assert(hex.test(e.persistedSha256));assert.equal(e.memorySha256,e.persistedSha256);assert.equal(e.matches,true);assert(Number.isSafeInteger(e.revision)&&e.revision>0);}
   checkpoints.push(e);
  }
 }
 assert.equal(active.size,0,'Unfinished action is not a completed progression sample');assert.equal(seeds.size,1);assert(finished.size>=1);
 const initial=checkpoints[0];assert.equal(initial.reason,'BOOT');assert.equal(initial.state.save,null);assert(actions.some(e=>e.action==='confirm-party'));
 const returns=actions.filter(e=>e.action==='return').map(e=>({pageId:e.pageId,at:e.at,before:e.before.save,after:e.after.save,collectedCol:e.before.save.collectedCol,walletIncrease:e.after.save.wallet.col-e.before.save.wallet.col}));assert(returns.length>0);
 for(const e of returns){assert.equal(e.walletIncrease,e.collectedCol);assert.equal(e.after.collectedCol,0);assert.equal(e.after.hasCombatSnapshot,false);}
 const beforeReload=checkpoints.findLast(e=>e.reason==='BEFORE_RELOAD');assert(beforeReload);const loaded=checkpoints.find(e=>e.reason==='BOOT'&&e.pageId!==beforeReload.pageId&&e.persistedMatchesPreviousPage===true);assert(loaded,'Reload comparison is missing');const exported=checkpoints.findLast(e=>e.reason==='EXPORT');assert(exported);assert.notEqual(beforeReload.pageId,loaded.pageId);assert.equal(exported.pageId,loaded.pageId);
 for(const e of [loaded,exported]){assert.equal(e.persistedSha256,beforeReload.persistedSha256);assert.equal(e.revision,beforeReload.revision);assert.deepEqual(e.state.save,beforeReload.state.save);}assert.equal(loaded.previousPagePersistedSha256,beforeReload.persistedSha256);
 const playback=actions.filter(e=>e.battle),sampled=playback.filter(e=>e.callbackIntervals.count>0),slow=actions.filter(e=>e.callbackIntervals.over50Count>0).map(e=>({at:e.at,action:e.action,value:e.value,battle:e.battle,handlerAndPresentationMs:e.handlerAndPresentationMs,callbackIntervals:e.callbackIntervals,visibilityChanged:e.visibilityChanged}));
 const importOrResetObserved=r.records.some(e=>e.kind==='UI_CHANGE'&&e.id==='local-save-file'||e.kind==='ACTION_END'&&['local-new','local-adopt','local-restore'].includes(e.action));assert.equal(importOrResetObserved,false);
 return {version:'iphone-progression-submission-review-1',...ordinaryReviewProvenance(r),build:r.currentBuild,sessionId:r.sessionId,device:r.device,environment:r.environment,pages:opens.map(e=>({pageId:e.pageId,navigation:e.navigation,viewport:e.viewport,online:e.online,resumed:e.resumed})),recordCount:r.records.length,completedActions:actions.length,actionErrors:0,recordDrops:0,initialRegistrationObserved:true,gameplayImportOrResetObserved:false,observedCompletedBattles:[...finished.values()],observedBattleCount:finished.size,observedWins:[...finished.values()].filter(e=>e.won).length,downedActors:[...downed],restoredAtTownActors:[...restored],returns:returns.map(({before,after,...e})=>({...e,finalWallet:after.wallet,finalActors:after.actors})),reload:{matched:true,revision:loaded.revision,sha256:loaded.persistedSha256,previousPageId:beforeReload.pageId,loadedPageId:loaded.pageId,navigation:opens.find(e=>e.pageId===loaded.pageId).navigation,summaryPreserved:true},battleCallbacks:{observedIntervals:sampled.reduce((n,e)=>n+e.callbackIntervals.count,0),perActionP95RangeMs:sampled.length?[Math.min(...sampled.map(e=>e.callbackIntervals.p95Ms)),Math.max(...sampled.map(e=>e.callbackIntervals.p95Ms))]:null,maxMs:sampled.length?Math.max(...sampled.map(e=>e.callbackIntervals.maxMs)):null,over50Count:sampled.reduce((n,e)=>n+e.callbackIntervals.over50Count,0),pooledP95Ms:null},slowActions:slow,deviceIdentityIndependentlyAttested:false,fullSaveRecomputedFromRuntime:false,physicalTouchLatencyMeasured:false,stablePerformanceAccepted:false,naturalCampaign20BattlesMeasured:false,q5Complete:false};
}

export function combineSubmittedProgression(reviews,target=20){
 for(const review of reviews)assertOrdinaryProgressionReview(review);
 const campaigns=new Set(reviews.flatMap(r=>r.observedCompletedBattles.map(b=>`${r.build.commit}:${b.seed}`)));assert(campaigns.size<=1,'Keep builds and progression seeds in separate continuous-run audits');
 const battles=new Map();for(const r of reviews)for(const b of r.observedCompletedBattles){const key=`${r.build.commit}:${b.seed}:${b.serial}`;if(battles.has(key))assert.deepEqual(battles.get(key),b,'Conflicting outcomes for the same recorded battle');battles.set(key,b);}
 return {observedUniqueBattles:battles.size,observedUniqueWins:[...battles.values()].filter(b=>b.won).length,comparisonKey:'implementation commit + progression seed + combat serial',target,remainingToTarget:Math.max(0,target-battles.size),observationCountReachedTarget:battles.size>=target,naturalCampaign20BattlesIndependentlyCertified:false,q5Complete:false};
}
