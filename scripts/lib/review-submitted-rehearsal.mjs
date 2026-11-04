import assert from 'node:assert/strict';
const normalPlayback=(row)=>row.outcome==='COMPLETED'&&row.after?.busy===false&&row.visibilityChanged===false&&row.battleObservation?.resolution?.omittedEvents===0&&row.battleObservation?.playback?.status==='COMPLETED'&&row.battleObservation.playback.sceneReady===true&&row.battleObservation.playback.bossRenderer===true&&row.battleObservation.playback.speed==='NORMAL'&&row.battleObservation.playback.reducedMotion===false;
function castCount(cast){const p=cast.castId?.split('/');return p?.length===3&&p[0]===cast.enemyId&&p.slice(1).every(v=>/^\d+$/.test(v)&&Number.isSafeInteger(Number(v)))?Number(p[2]):null;}
/** The isolated report is evidence for test playback, never a natural-clear receipt. */
export function reviewSubmittedRehearsal(report){
 assert.equal(report.scope,'ISOLATED_BOSS_REHEARSAL');assert.equal(report.testResultNotNaturalProgression,true);assert.equal(report.saveDatabase,'necromance-brave-boss-rehearsal-v1');assert.equal(report.rehearsal?.temporaryUnlock,true);assert.equal(report.rehearsal.sourceDatabase,'necromance-brave-progression-device-v1');for(const page of report.records.filter(r=>r.kind==='PAGE_OPEN'))assert.equal(page.scope,'ISOLATED_BOSS_REHEARSAL');
 const rows=report.records.filter(r=>r.kind==='ACTION_END'),transitions=[],attacks=[],sameCountNotUsed=[],seen=new Set();
 for(const row of rows){const o=row.battleObservation,res=o?.resolution,p=o?.playback;if(!res||res.before?.rank!=='FLOOR_BOSS')continue;
  const changes=(res.phaseChanges??[]).filter(e=>e.from===1&&e.to===2&&e.enemyId===res.before.id&&Number.isSafeInteger(e.count)&&e.count>=0);
  for(const change of changes){const clip=p?.transitions?.find(t=>t.eventIndex===change.eventIndex&&t.enemyId===change.enemyId&&t.from===1&&t.to===2),verified=normalPlayback(row)&&o.phaseTransition?.fullyObserved===true&&p.finalRenderedPhase===2&&!!clip&&clip.renderedFrames>0&&clip.lastRenderedPhase===2&&clip.clipCompleted===true&&clip.completed===true;transitions.push({pageMs:row.pageMs,serial:row.battle?.serial,action:row.action,value:row.value,change,clip:clip??null,verified});}
  for(const cast of res.enemyActions??[]){const count=castCount(cast),change=changes.find(c=>c.enemyId===cast.enemyId),phaseKnown=res.before.phase===2||!!change&&count!==null&&count>change.count,key=`${row.pageId}/${row.battle?.serial}/${cast.castId}`;if(seen.has(key))continue;seen.add(key);
   if(change&&count===change.count&&res.before.phase!==2)sameCountNotUsed.push(cast.castId);
   if(phaseKnown)attacks.push({pageMs:row.pageMs,serial:row.battle?.serial,castId:cast.castId,nodeId:cast.nodeId,count,phaseEvidence:res.before.phase===2?'COMMAND_BEGAN_IN_PHASE_2':'CAST_COUNT_STRICTLY_AFTER_PHASE_CHANGE',results:cast.results,verified:normalPlayback(row)});
  }
 }
 return{transitions,verifiedTransitions:transitions.filter(t=>t.verified),secondPhaseAttacks:attacks,verifiedSecondPhaseAttacks:attacks.filter(a=>a.verified),sameCountCastsNotUsedForPhaseProof:sameCountNotUsed,testWins:rows.filter(r=>r.battle?.finished&&r.battle.won).map(r=>({serial:r.battle.serial,rank:r.battle.enemyRank})),normalWinIncrement:0,limits:{ctbCountsAreNotMilliseconds:true,renderCallbacksNotPresentedFrames:true,subjectiveReadabilityNotMeasured:true,normalSaveNotReinspectedInThisReport:true}};
}
