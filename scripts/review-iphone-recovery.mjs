import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const folder=process.argv[2];if(!folder)throw new Error('Use a submitted recovery folder');
const root=new URL(`../${folder.replace(/\/$/,'')}/`,import.meta.url),read=async name=>JSON.parse(await readFile(new URL(name,root),'utf8'));
const manifest=await read('INPUTS.json');assert.equal(manifest.records.length,2);
async function input(role){const entry=manifest.records.find(r=>r.role===role);assert(entry);const bytes=await readFile(new URL(entry.file,root));assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256);const data=JSON.parse(bytes);assert.equal(data.version,'battle-device-report-1');assert.equal(data.scope,'ISOLATED_BATTLE_REPLAY');assert.equal(data.code.commit,manifest.sourceCommit);assert.equal(data.code.dirty,false);assert.equal(data.expectedCommit,manifest.expectedSourceCommit);assert.deepEqual(data.sceneCode,data.code);assert.equal(data.device.kind,'IPHONE_SAFARI');assert.equal(data.config.speed,'NORMAL');assert.equal(data.config.profile,false);return{entry,data};}
const before=await input('INTERRUPTED'),after=await input('RESTARTED'),first=before.data,next=after.data,completion=await read(manifest.completionReview);
assert.equal(first.status,'INTERRUPTED');assert.equal(first.reason,manifest.reason);assert.equal(first.config.repeat,manifest.repeatBefore);assert(first.trials.length>0&&first.trials.length<=first.config.repeat);
assert.equal(next.status,'COMPLETE');assert.equal(next.config.repeat,manifest.repeatAfter);assert.equal(next.trials.length,manifest.repeatAfter);
assert.deepEqual(first.code,next.code);assert.deepEqual({...first.config,repeat:next.config.repeat},next.config);
for(const key of ['kind','model','os','browser','userAgent','url','reducedMotion'])assert.deepEqual(first.device[key],next.device[key]);
const separation=Date.parse(next.startedAt)-Date.parse(first.startedAt);assert(Number.isFinite(separation)&&separation>0);
const summarize=samples=>{const v=samples.map(s=>s.interval).sort((a,b)=>a-b),n=v.length;return{count:n,meanMs:n?v.reduce((a,b)=>a+b,0)/n:null,p50Ms:n?v[Math.ceil(n*.5)-1]:null,p95Ms:n?v[Math.ceil(n*.95)-1]:null,maxMs:n?v.at(-1):null,over50:v.filter(v=>v>50).length};};
for(const [position,t] of first.trials.entries()){
 assert.equal(t.index,position+1);assert.equal(t.truncated,false);assert.equal(t.renderProfile,null);assert(Number.isFinite(t.elapsedMs)&&t.elapsedMs>=0);
 assert(t.requestToFirstSampleMs===null||Number.isFinite(t.requestToFirstSampleMs)&&t.requestToFirstSampleMs>=0);
 for(const [i,s] of t.samples.entries()){assert(Number.isFinite(s.interval)&&s.interval>0&&Number.isFinite(s.at));if(i)assert(Math.abs(s.at-t.samples[i-1].at-s.interval)<1e-6);}
 assert.deepEqual(t.metrics,summarize(t.samples));
 if(position===first.trials.length-1){assert.equal(t.status,'INTERRUPTED');assert.equal(t.reason,manifest.reason);assert.equal(t.outcomeMatches,null);assert.equal(t.cleanup,null);}
 else{assert.equal(t.status,'COMPLETE');assert.equal(t.outcomeMatches,true);assert.equal(t.cleanup,true);}
}
assert.equal(completion.successfulTrials,next.trials.length);assert.equal(completion.measuredSourceMatchesExpected,true);assert.equal(completion.expectedSourceCommit,manifest.expectedSourceCommit);
for(const [index,t] of next.trials.entries()){const row=completion.rows[index];assert.equal(t.index,index+1);assert.equal(t.status,'COMPLETE');assert.equal(t.outcomeMatches,true);assert.equal(t.cleanup,true);assert.equal(t.truncated,false);assert.equal(row.trialIndex,t.index);assert.equal(row.sha256,after.entry.sha256);assert.equal(row.snapshotHpSpMatches,true);const metrics=summarize(t.samples);assert.deepEqual(metrics,t.metrics);for(const [key,value]of Object.entries(metrics))assert.equal(row[key],value);}
const stopped=first.trials.at(-1),observed=stopped.requestToFirstSampleMs!==null;
if(!observed)assert.deepEqual(stopped.samples,[]);
assert(first.study||first.trials.filter(t=>t.status==='COMPLETE').length===0);
if(first.study)assert.deepEqual(first.study,next.study);
const result={version:'iphone-recovery-review-1',scope:'ISOLATED_BATTLE_REPLAY',source:'USER_SUBMITTED_PHYSICAL_DEVICE_REPORTS',code:first.code,records:manifest.records,reportStartSeparationMs:separation,
 interrupted:{status:first.status,reason:first.reason,requestedTrials:first.config.repeat,completedTrials:first.trials.filter(t=>t.status==='COMPLETE').length,interruptedTrials:1,studyAvailable:!!first.study,trialIndex:stopped.index,elapsedMs:stopped.elapsedMs,sampleCount:stopped.samples.length,requestToFirstSampleMs:stopped.requestToFirstSampleMs,metrics:stopped.metrics,outcomeMatches:stopped.outcomeMatches,cleanup:stopped.cleanup,viewportStart:stopped.viewportStart,viewportEnd:stopped.viewportEnd,coverage:observed?'OBSERVED_PLAYBACK_INTERRUPTION':'BEFORE_FIRST_OBSERVED_PLAYBACK_SAMPLE'},
 restarted:{status:next.status,requestedTrials:next.config.repeat,completedTrials:next.trials.length,p95RangeMs:[Math.min(...completion.rows.map(r=>r.p95Ms)),Math.max(...completion.rows.map(r=>r.p95Ms))],targetMet:completion.targetMet,maxMs:Math.max(...completion.rows.map(r=>r.maxMs)),over50:completion.rows.reduce((n,r)=>n+r.over50,0),completionReview:manifest.completionReview},
 interruptedReportThenNewCompletionObserved:true,midPlaybackInterruptionObserved:observed,interruptedTrialOutcomeVerified:false,interruptedTrialCleanupVerified:false,sameTabContinuityAttested:false,hiddenDurationMs:null,returnLatencyMs:null,q5Complete:false,
 limits:['Two exported reports show a hidden interruption followed by a later complete run; no unique tab/session identifier proves continuity.','No visibility or return timestamps are exported. Start separation is not hidden duration or return latency.','Interrupted trial outcome and cleanup remain unobserved; later completion does not retroactively verify them.','No campaign save, double settlement, touch latency, memory or thermal conclusion follows from this isolated replay.']};
await writeFile(new URL('REVIEW.json',root),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({reason:first.reason,interruptedSamples:stopped.samples.length,midPlaybackInterruptionObserved:observed,restartedTrials:next.trials.length,restartedP95RangeMs:result.restarted.p95RangeMs}));
