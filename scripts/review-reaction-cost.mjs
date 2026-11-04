import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../docs/design/device-quality/reaction-cost/',import.meta.url),baseline=new URL('../docs/design/device-quality/render-cost/before/',import.meta.url);
const read=async(path,base=root)=>JSON.parse(await readFile(new URL(path,base),'utf8')),hash=b=>createHash('sha256').update(b).digest('hex');
const before=await read('before/engine.json'),after=await read('after/engine.json');assert.deepEqual(after.records,before.records);
const mean=(rows,key)=>rows.reduce((n,r)=>n+r[key],0)/rows.length,engine={records:after.records.length,bodyFrames:after.records.length*2,samePixelsAndSerializedMetadata:true,before:{bodyMs:mean(before.timings,'bodyMs'),effectsMs:mean(before.timings,'effectsMs')},after:{bodyMs:mean(after.timings,'bodyMs'),effectsMs:mean(after.timings,'effectsMs')}};
for(const [name,digest] of Object.entries(after.sources))assert.equal(hash(await readFile(new URL(`../packages/cardinal-engine/src/visual/${name}.ts`,import.meta.url))),digest);
const frames=[];
for(const name of(await readdir(baseline)).filter(n=>n.endsWith('-fixed.json'))){
 const a=await read(name,baseline),b=await read('after/'+name);assert.deepEqual(a,b);
 for(let index=0;index<b.frames.length;index++)assert.equal(hash(await readFile(new URL('after/'+name.replace('-fixed.json',`-${index}-canvas.png`),root))),b.frames[index].sha256);
 frames.push({enemy:b.enemy,width:b.width,count:b.frames.length,sameStudy:true,samePixels:true});
}
const browser=[];
for(const enemy of ['SKEL_WRAITH','SKEL_WYVERN','SKEL_DEMON']){
 const runs=[];for(const stage of ['before','after']){
  const report=await read(`${stage}/chromium-${enemy}-cpu.json`),t=report.trials[0];assert.equal(report.status,'COMPLETE');assert.equal(t.outcomeMatches,true);assert.equal(t.cleanup,true);assert.equal(t.renderProfile.truncated,false);
  runs.push({stage,actions:[0,1,2].map(index=>{const ss=t.renderProfile.samples.filter(s=>s.index===index);return{index,count:ss.length,meanTotalMs:mean(ss,'totalMs'),meanWorkMs:Object.fromEntries(['actorPixels','enemyPixels','enemyEffects'].map(key=>[key,ss.reduce((n,s)=>n+(s.work[key]??0),0)/ss.length]))};})});
 }browser.push({enemy,runs});
}
await writeFile(new URL('REVIEW.json',root),JSON.stringify({version:'reaction-cost-review-1',scope:'LOCAL_PREFLIGHT',engine,frames,browser,limits:['Fixed-input Node timings are warm local observations, not iPhone rAF or presented FPS.','One diagnostic browser replay per enemy and revision; observed times and frame counts differ.','The supplied physical profile is pre-optimization. A new diagnostic-off physical run is needed.']},null,2)+'\n');
console.log(JSON.stringify({engineFrames:engine.bodyFrames,effectCases:engine.records,sceneFrames:frames.reduce((n,r)=>n+r.count,0),parity:true}));
