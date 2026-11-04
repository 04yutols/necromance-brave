import {assertOrdinaryProgressionReport} from './progression-report-domain.mjs';
import assert from 'node:assert/strict';

function callbacks(actions){
 const sampled=actions.map(e=>e.callbackIntervals).filter(f=>f.count);
 return {actions:actions.length,intervals:sampled.reduce((n,f)=>n+f.count,0),perActionP95RangeMs:sampled.length?[Math.min(...sampled.map(f=>f.p95Ms)),Math.max(...sampled.map(f=>f.p95Ms))]:null,maxMs:sampled.length?Math.max(...sampled.map(f=>f.maxMs)):null,over50Count:sampled.reduce((n,f)=>n+f.over50Count,0),perActionP95Over33:sampled.filter(f=>f.p95Ms>33).length,pooledP95Ms:null};
}

/** A command check may contain one page and no reload. Preserve that scope. */
export function reviewPreparedCommand(r,previous,deployment){
 assertOrdinaryProgressionReport(r);
 assert.equal(r.version,'progression-device-report-2');assert.equal(r.scope,'ACTUAL_GAME_INPUT_AND_SAVE_OBSERVATION');
 assert.equal(r.device.classification,'IPHONE_SAFARI');assert.equal(r.device.browser,'Safari');
 assert.deepEqual(r.currentBuild,{commit:deployment.implementationCommit,dirty:false});
 assert.equal(r.saveDatabase,'necromance-brave-progression-device-v1');assert.equal(r.journalBackend,'INDEXED_DB_APPEND_ONLY');
 assert.equal(r.pendingJournalRecords,0);assert.equal(r.droppedRecords,0);assert.equal(r.journalFailure,null);
 const opens=r.records.filter(e=>e.kind==='PAGE_OPEN'),pages=new Set(opens.map(e=>e.pageId));assert(opens.length>0);
 for(const page of opens){assert.deepEqual(page.build,r.currentBuild);assert.equal(page.url,deployment.entryUrl);assert(page.ua.includes('iPhone')&&page.ua.includes('Safari'));}
 const checks=[],actions=[],active=new Map(),starts=new Set(),completed=new Map();let priorSave;
 for(const e of r.records){
  assert(pages.has(e.pageId));assert(Number.isFinite(e.pageMs)&&e.pageMs>=0);
  assert(!['PAGE_ERROR','UNHANDLED_REJECTION','CHECKPOINT_ERROR','CHECKPOINT_UNAVAILABLE'].includes(e.kind));
  if(e.kind==='STATE')assert.equal(e.state.storageIssue,null);
  if(e.kind==='CHECKPOINT'){
   assert.equal(e.matches,true);assert.equal(e.memorySha256,e.persistedSha256);assert.match(e.persistedSha256,/^[a-f0-9]{64}$/);
   assert.equal(e.inconsistent,false);assert.equal(e.issue,null);assert(Number.isSafeInteger(e.revision)&&e.revision>0);checks.push(e);if(checks.length===1)priorSave=e.state.save;
  }
  if(e.kind==='ACTION_BEGIN'){
   assert(!active.has(e.pageId));assert.equal(e.state.storageIssue,null);if(priorSave)assert.deepEqual(e.state.save,priorSave);active.set(e.pageId,e);
  }
  if(e.kind!=='ACTION_END')continue;
  const begin=active.get(e.pageId);assert(begin);assert.equal(e.action,begin.action);assert.equal(e.value,begin.value);assert.deepEqual(e.before,begin.state);active.delete(e.pageId);
  assert.equal(e.outcome,'COMPLETED');assert.equal(e.after.busy,false);assert.equal(e.after.storageIssue,null);
  const b=e.before.save,a=e.after.save,f=e.callbackIntervals;assert.equal(a.seed,previous.finalSave.seed);assert.equal(b.seed,a.seed);
  for(const key of ['count','over50Count','omittedCount'])assert(Number.isInteger(f[key])&&f[key]>=0);
  assert.equal(f.omittedCount,0);assert(f.over50Count<=f.count);
  if(f.count){assert(Number.isFinite(f.p95Ms)&&Number.isFinite(f.maxMs));assert(f.p95Ms>=0&&f.p95Ms<=f.maxMs);assert.equal(f.maxMs>50,f.over50Count>0);}else{assert.equal(f.maxMs,null);assert.equal(f.p95Ms,null);assert.equal(f.over50Count,0);}
  // A settled fight can spawn the next fight in the same action. Its serial is
  // distinct from the settled battle's serial and must not count as another win.
  if(e.after.combat&&(!e.before.combat||a.combatSerial!==b.combatSerial))starts.add(a.combatSerial);
  if(e.battle){
   const battle=e.battle;assert(e.before.combat);assert.equal(battle.serial,b.combatSerial);assert(starts.has(battle.serial));
   assert.equal(typeof battle.finished,'boolean');assert.equal(typeof battle.won,'boolean');
   if(battle.finished){
    assert(battle.serial>previous.finalSavedSerial);assert.equal(a.lastSettledCombatSerial,battle.serial);
    const row={seed:a.seed,serial:battle.serial,won:battle.won,enemyId:battle.enemyId,rank:battle.enemyRank};
    assert(!completed.has(row.serial));completed.set(row.serial,row);
    if(e.after.combat){assert.equal(a.combatSerial,battle.serial+1);assert(starts.has(a.combatSerial));}
   }else{assert.equal(battle.won,false);assert(e.after.combat);assert.equal(a.combatSerial,battle.serial);}
  }
  actions.push(e);priorSave=a;
 }
 assert.equal(active.size,0);assert(actions.length>0);
 const first=checks[0],exports=checks.filter(e=>e.reason==='EXPORT');assert.equal(first.reason,'BOOT');assert(exports.length>0);
 assert.equal(first.persistedSha256,previous.reload.sha256);assert.equal(first.revision,previous.reload.revision);assert.deepEqual(first.state.save,previous.finalSave);
 const last=exports.at(-1);assert.deepEqual(last.state.save,priorSave);
 for(const e of exports){assert.equal(e.persistedSha256,last.persistedSha256);assert.equal(e.revision,last.revision);assert.deepEqual(e.state.save,last.state.save);}
 const battleActions=actions.filter(e=>e.battle);assert(battleActions.length>0);
 const returns=actions.filter(e=>e.action==='return').map(e=>({collected:e.before.save.collectedCol,walletIncrease:e.after.save.wallet.col-e.before.save.wallet.col,runColAfter:e.after.save.collectedCol}));
 for(const row of returns){assert.equal(row.collected,row.walletIncrease);assert.equal(row.runColAfter,0);}
 const firstBattle=battleActions[0],oldFirst=previous.slowActions.find(e=>e.battle),sameEnemy=battleActions.find(e=>e.battle.enemyId===oldFirst.battle.enemyId);
 const brief=e=>({action:e.action,value:e.value,at:e.at,battle:e.battle,callbackIntervals:e.callbackIntervals,handlerAndPresentationMs:e.handlerAndPresentationMs,visibilityChanged:e.visibilityChanged});
 return {version:'prepared-command-device-review-1',scope:'USER_SUBMITTED_PREPARATION_FIX_WINDOW',build:r.currentBuild,device:r.device,environment:r.environment,recordCount:r.records.length,completedActions:actions.length,recordedErrors:0,pendingRecords:r.pendingJournalRecords,droppedRecords:r.droppedRecords,journalFailure:r.journalFailure,saveAnchorAcrossBuilds:{matched:true,revision:first.revision,sha256:first.persistedSha256,serial:first.state.save.combatSerial},observedNewBattles:[...completed.values()],observedCombatStarts:[...starts].sort((a,b)=>a-b),cumulativeDirectWins:previous.cumulativeDirectWins+[...completed.values()].filter(e=>e.won).length,unobservedEarlierBattleSerials:previous.unobservedEarlierBattleSerials,finalSavedSerial:last.state.save.combatSerial,finalSettledSerial:last.state.save.lastSettledCombatSerial,finalExport:{revision:last.revision,sha256:last.persistedSha256,state:last.state.save},exportCount:exports.length,reloadObserved:r.records.some(e=>e.kind==='RELOAD_REQUEST'),sameBuildReloadVerified:false,returns,battleCallbacks:callbacks(battleActions),allActionCallbacks:callbacks(actions),firstBattleCommand:brief(firstBattle),comparison:{previousFirstCommand:brief(oldFirst),firstMatchingEnemyCommand:sameEnemy?brief(sameEnemy):null,firstCommandIsTrapMimic:firstBattle.battle.enemyId.endsWith('_TRAP_MIMIC'),initial136MsGapObservedInThisWindow:battleActions.some(e=>e.callbackIntervals.maxMs>=136),stablePhysicalImprovementVerified:false,causalPercentageReduction:null,conditionsDiffer:previous.device.conditions!==r.device.conditions},slowActions:actions.filter(e=>e.callbackIntervals.over50Count>0).map(brief),visibility:r.records.filter(e=>e.kind==='VISIBILITY'),allActionsHadNoVisibilityChange:actions.every(e=>!e.visibilityChanged),bossPhaseTransitionMeasured:false,longJournalRetentionOnPhysicalDeviceVerified:false,q5Complete:false};
}
