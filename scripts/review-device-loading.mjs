import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {assertLoadTiming} from './lib/review-load-timing.mjs';
const root=new URL('../docs/design/device-quality/loading-cost/',import.meta.url),previous=new URL('../docs/design/device-quality/effect-study-cost/regression/',import.meta.url),read=async(p,base=root)=>JSON.parse(await readFile(new URL(p,base),'utf8')),rows=[];
for(const browser of ['chromium','webkit'])for(const name of ['normal','fast','skip','loading-delayed','loading-unavailable']){
 const file=`regression/${browser}-${name}.json`,data=await read(file),load=assertLoadTiming(data);assert.equal(data.status,'COMPLETE');assert.equal(data.device.kind,'DESKTOP_PREFLIGHT');assert(data.trials.every(t=>t.status==='COMPLETE'&&t.outcomeMatches&&t.cleanup));
 if(['normal','fast','skip'].includes(name))assert.deepEqual(data.study,(await read(`${browser}-${name}.json`,previous)).study);
 if(name==='loading-unavailable'){assert.equal(load.navigation,null);assert.equal(load.resources,null);}
 if(name==='loading-delayed')assert(load.resources.find(r=>r.path==='/pixel-studio/catalog.json').duration>=240);
 rows.push({file,totalMs:data.loadToReadyMs,frameNavigationMs:load.frameNavigationMs,postLoadReadyMs:load.postLoadReadyMs,collectionMs:load.collectionMs,resourceCount:load.resourceCount,sameBattleStudy:['normal','fast','skip'].includes(name)?true:null});
}
const valid=await read('regression/chromium-normal.json');
const invalids=[d=>delete d.loading,d=>d.loading.frameNavigationMs=null,d=>d.loading.postLoadReadyMs++,d=>d.loading.resources[0].path+='?secret=hidden',d=>d.loading.resources[0].duration=-1,d=>{d.loading.resources=null;d.loading.resourceCount=0;},d=>d.loading.resourceCount++];
for(const change of invalids){const copy=structuredClone(valid);change(copy);assert.throws(()=>assertLoadTiming(copy));}
await writeFile(new URL('REVIEW.json',root),JSON.stringify({version:'device-load-review-1',scope:'LOCAL_PREFLIGHT',rows,invalidCopiesRejected:invalids.length,physicalLoadingBreakdownMeasured:false,q5Complete:false,limits:['Synthetic delayed fetch and unavailable-API cases are desktop tests, not physical iPhone performance.','Document load and post-load ready milestones overlap network and execution; neither is a pure network or CPU phase.','Resource timing zero bytes or durations do not independently prove cache hits. Parallel resource durations must not be summed as elapsed loading time.']},null,2)+'\n');console.log(JSON.stringify({records:rows.length,sameStudies:6,invalidCopiesRejected:invalids.length,physicalAfterChange:false}));
