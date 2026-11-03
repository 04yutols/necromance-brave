import {readFile,writeFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assertLoadTiming} from './lib/review-load-timing.mjs';
const root=new URL('../docs/design/device-quality/preparation-cost/',import.meta.url),read=async(p,base=root)=>JSON.parse(await readFile(new URL(p,base),'utf8')),hash=b=>createHash('sha256').update(b).digest('hex');
const before=await read('before/engine.json'),after=await read('after/engine.json');assert.deepEqual(before.records,after.records);assert.equal(before.existingSignatureGoldenFrames,after.existingSignatureGoldenFrames);
assert.notEqual(before.sources.CardinalSkillDirector,after.sources.CardinalSkillDirector);
for(const name of ['CardinalCharacterPresentation','CardinalPixelStudio'])assert.equal(before.sources[name],after.sources[name]);
for(const[name,digest]of Object.entries(after.sources))assert.equal(hash(await readFile(new URL(`../packages/cardinal-engine/src/visual/${name}.ts`,import.meta.url))),digest);
const constructorTimings=after.timings.map(row=>({name:row.name,beforeMs:before.timings.find(r=>r.name===row.name).elapsedMs,afterMs:row.elapsedMs}));
const fixed=[];for(const name of(await readdir(new URL('after/',root))).filter(n=>n.endsWith('-fixed.json'))){
 const data=await read('after/'+name),baseline=await read(name,new URL('../docs/design/device-quality/render-cost/before/',import.meta.url));assert.deepEqual(data,baseline);
 for(const[index,frame]of data.frames.entries())assert.equal(hash(await readFile(new URL('after/'+name.replace('-fixed.json',`-${index}-canvas.png`),root))),frame.sha256);
 fixed.push({enemy:data.enemy,width:data.width,frames:data.frames.length,sameStudy:true,samePixels:true});
}
assert.equal(fixed.length,10);
const regression=[];
for(const browser of ['chromium','webkit'])for(const speed of ['normal','fast','skip']){
 const data=await read(`regression/${browser}-${speed}.json`),prior=await read(`../loading-cost/regression/${browser}-${speed}.json`);assertLoadTiming(data);assert.equal(data.status,'COMPLETE');assert(data.trials.every(t=>t.status==='COMPLETE'&&t.outcomeMatches&&t.cleanup));assert.deepEqual(data.study,prior.study);regression.push({browser,speed,complete:true,sameStudy:true});
}
await writeFile(new URL('REVIEW.json',root),JSON.stringify({version:'preparation-cost-review-1',scope:'LOCAL_PREFLIGHT',recipes:after.records.length,frames:after.records.reduce((n,r)=>n+r.frames.length,0),existingSignatureGoldenFrames:after.existingSignatureGoldenFrames,parity:true,constructorTimings,fixed,regression,physicalAfterFix:false,q5Complete:false,limits:['Constructor measurements are one local Node run per revision, not physical iPhone loading or an accepted improvement rate.','All material setup remains in the loading measurement; no deferred validation or moved work is used.','Physical report26 still has two intervals over50ms; one replay cannot establish stable performance.']},null,2)+'\n');
console.log(JSON.stringify({recipes:after.records.length,frames:after.records.reduce((n,r)=>n+r.frames.length,0),existingGoldenFrames:after.existingSignatureGoldenFrames,fixedSceneFrames:fixed.reduce((n,r)=>n+r.frames,0),sameBattleStudies:regression.length,physicalAfterFix:false}));
