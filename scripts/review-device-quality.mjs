import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('../docs/design/device-quality/',import.meta.url);
const read=async name=>JSON.parse(await readFile(new URL(`preflight/${name}.json`,root),'utf8'));
const rows=[];
for(const browser of ['chromium','webkit'])for(const mode of ['normal','fast','skip','offline','cancelled','hidden','reload']){
 const data=await read(`${browser}-${mode}`),complete=['normal','fast','skip','offline'].includes(mode);
 assert.equal(data.version,'battle-device-report-1');assert.equal(data.device.kind,'DESKTOP_PREFLIGHT');assert.equal(data.scope,'ISOLATED_BATTLE_REPLAY');assert.equal(data.status,complete?'COMPLETE':'INTERRUPTED');
 for(const trial of data.trials){
  const values=trial.samples.map(s=>s.interval).sort((a,b)=>a-b);assert.equal(trial.metrics.count,values.length);
  assert.equal(trial.metrics.p95Ms,values.length?values[Math.ceil(values.length*.95)-1]:null);assert.equal(trial.metrics.over50,values.filter(v=>v>50).length);
  if(complete){assert.equal(trial.outcomeMatches,true);assert.equal(trial.cleanup,true);assert.equal(trial.status,'COMPLETE');}
  if(mode==='skip'||mode==='offline'){assert.equal(trial.metrics.p95Ms,null);assert.equal(trial.requestToFirstSampleMs,null);}
 }
 if(mode==='offline')assert.equal(data.device.online,false);
 rows.push({browser,mode,status:data.status,kind:data.device.kind,build:data.code,trialCount:data.trials.length,intervalSamples:data.trials.reduce((sum,t)=>sum+t.metrics.count,0),p95Ms:data.trials.map(t=>t.metrics.p95Ms),heapAvailable:data.trials.some(t=>t.heapBytes!==null)});
}
const review={version:'device-preflight-review-1',date:'2026-11-02',priority:'iPhone / Safari',functionalChecksPassed:true,physicalDeviceMeasured:false,performanceAccepted:false,rows,limits:['Automated desktop Chrome and WebKit runs verify collector behavior. They do not establish iPhone performance.','Intervals are requestAnimationFrame callback gaps, not presented-frame FPS or touch response.','Repeat replay is not a sequence of real domain battles.','Offline replay requires the scenes and optional artwork to have loaded online first.','Each record retains its own source commit and dirty flag; dirty builds are preliminary records.','Heap readings are optional and browser-dependent; unavailable readings stay null.']};
await writeFile(new URL('REVIEW.json',root),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify({functionalChecksPassed:true,records:rows.length,physicalDeviceMeasured:false,performanceAccepted:false},null,2));
