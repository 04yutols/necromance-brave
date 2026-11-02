import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {studioEnemyReadabilityBrief} from '../packages/cardinal-engine/dist/index.js';
const root=new URL('../docs/design/battle-edge-quality/',import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const modes=['SLIME','WOLF','GOLEM','SWITCH','DOWN','BREAK','CAST_DEFEAT'],rows=[];
const overlap=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
for(const mode of modes)for(const width of [390,320]){
 const name=`${mode.toLowerCase()}-${width}`,before=await read(`before/${name}.json`),after=await read(`after/${name}.json`);
 for(const key of ['initial','batch','expected','recipes','finalSave'])assert.deepEqual(after[key],before[key],`${name}/${key}`);
 for(const frame of after.frames)for(const label of frame.labels)assert.ok(!frame.protected.some(r=>overlap(label,r)),`${name}: label overlaps a protected area`);
 const row={mode,width,identical:['initial','batch','expected','recipes','finalSave'],events:after.batch.events.length,recordedSamples:after.frames.length,faceSamples:after.frames.filter(f=>f.enemyFace).length,settled:after.settled?'BATTLE':mode==='DOWN'?'EMERGENCY_RETURN':'VICTORY'};
 if(mode==='SWITCH'){
  const id=before.batch.before.party.find(a=>a.role==='PLAYER').id;
  const points=d=>d.frames.filter(f=>f.index===0).map(f=>f.anchors.find(a=>a.id===id)?.point).filter(Boolean);
  const jump=p=>Math.max(0,...p.slice(1).map((v,n)=>Math.abs(v[0]-p[n][0])));
  row.outgoingMaxSampleStep={before:jump(points(before)),after:jump(points(after))};
  assert.equal(row.outgoingMaxSampleStep.before,95);assert.ok(row.outgoingMaxSampleStep.after<40);
  assert.ok(points(after).some(p=>p[0]>49&&p[0]<142));
 }
 rows.push(row);
}
for(const mode of ['switch','break'])for(const speed of ['fast','skip']){
 const before=await read(`before/${mode}-${speed}.json`),after=await read(`after/${mode}-${speed}.json`);
 assert.deepEqual(after,before,`${mode}/${speed} changed real resources`);
}
const midSkip=await read('after/switch-mid-skip.json');assert.deepEqual(midSkip.actual,midSkip.expected);
const review={version:'battle-edge-quality-1',baseline:'4e66423 plus actor anchor telemetry',date:'2026-11-02',passed:true,screenConditions:rows.length,policyConditions:4,additionalPolicy:'switch skipped during playback retains the headless final formation',nativeFrames:63,landmarks:studioEnemyReadabilityBrief(),formation:{version:'battle-formation-transition-1',start:'switch windup',end:'first real impact',curve:'smoothstep',clearedOn:['finish','skip','clear']},rows,limits:['Desktop Chrome at two CSS viewport sizes; no physical-device timing claim.','DOWN is player KO followed by the existing emergency return, not ally KO with automatic formation changes.','Sample steps depend on capture cadence; they are not velocity or performance measurements.']};
await writeFile(new URL('REVIEW.json',root),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify({passed:true,screens:rows.length,policies:4,events:rows.reduce((sum,r)=>sum+r.events,0),switchSteps:rows.filter(r=>r.mode==='SWITCH').map(r=>({width:r.width,...r.outgoingMaxSampleStep}))},null,2));
