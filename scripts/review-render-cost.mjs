import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../docs/design/device-quality/render-cost/',import.meta.url);
const read=async name=>JSON.parse(await readFile(new URL(name,root),'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const comparisons=[];
for(const name of (await readdir(new URL('before/',root))).filter(n=>n.endsWith('-fixed.json'))){
 const before=await read('before/'+name),after=await read('after/'+name);assert.deepEqual(after,before);
 for(let index=0;index<before.frames.length;index++)for(const phase of ['before','after']){
  const image=name.replace('-fixed.json',`-${index}-canvas.png`),bytes=await readFile(new URL(`${phase}/${image}`,root));assert.equal(hash(bytes),before.frames[index].sha256);
 }
 comparisons.push({enemy:before.enemy,width:before.width,frames:before.frames.length,sameStudy:true,samePixels:true});
}
const diagnostic=[];
for(const enemy of ['SKEL_WRAITH','SKEL_WYVERN','SKEL_DEMON']){
 const pair=[];
 for(const phase of ['before','after']){
  const report=await read(`${phase}/chromium-${enemy}-cpu.json`),trial=report.trials[0];assert.equal(report.status,'COMPLETE');assert.equal(trial.outcomeMatches,true);assert.equal(trial.cleanup,true);assert.equal(trial.renderProfile.truncated,false);
  const actions=[0,1,2].map(index=>{const rows=trial.renderProfile.samples.filter(s=>s.index===index),mean=key=>rows.reduce((n,s)=>n+key(s),0)/rows.length;return{index,count:rows.length,meanTotalMs:mean(s=>s.totalMs),meanWorkMs:Object.fromEntries(['actorPixels','enemyContact','enemyPixels','enemyEffects','canvasTransfer','hud','layout'].map(k=>[k,mean(s=>s.work[k]??0)])),calls:Object.fromEntries(['enemyContact','enemyPixels','enemyEffects','canvasTransfer'].map(k=>[k,rows.reduce((n,s)=>n+(s.calls[k]??0),0)]))};});
  pair.push({phase,actions});
 }
 diagnostic.push({enemy,runs:pair});
}
const result={version:'render-cost-review-1',scope:'DESKTOP_CHROMIUM_PREFLIGHT',fixedTimeComparisons:comparisons,pixelFrames:comparisons.reduce((n,v)=>n+v.frames,0),diagnostic,limits:['One instrumented run per enemy and revision; sample counts and sampled native times differ. These means are preliminary CPU observations, not a paired benchmark or iPhone performance.','Diagnostic spans and parent sampling contain timer overhead. Bookkeeping timing covers only recorded bookkeeping, not all profiler overhead.','Nested spans must not be added to totalMs. No physical device, touch latency, actual campaign streak or Safari memory conclusion is supplied.']};
await writeFile(new URL('REVIEW.json',root),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({pixelFrames:result.pixelFrames,sameStudy:true,diagnosticEnemies:diagnostic.length}));
