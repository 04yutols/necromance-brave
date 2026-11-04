import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {CardinalEnemyCastPresentation,CardinalEnemySkillPresentation} from '../packages/cardinal-engine/dist/index.js';
import {battlePlaybackClip} from '../packages/ui-client/src/renderer/BattlePlaybackPlan.ts';
import {groupObservedEnemyEvents} from '../packages/ui-client/src/renderer/ObservedEnemyAction.ts';

// Node 22.22 or newer reads the original UI timing policy via type stripping.
const folder=process.argv[2];if(!folder)throw new Error('Use a submitted report folder');
const root=new URL(`../${folder.replace(/\/$/,'')}/`,import.meta.url),read=async name=>{const bytes=await readFile(new URL(name,root));return{data:JSON.parse(bytes),sha256:createHash('sha256').update(bytes).digest('hex')};};
const {data:manifest}=await read('INPUTS.json');assert.equal(manifest.records.length,1);assert(manifest.baselineSpeedStudy);
const current=await read(manifest.records[0].file),baseline=await read(manifest.baselineSpeedStudy);assert.equal(current.sha256,manifest.records[0].sha256);
assert.deepEqual(current.data.code,baseline.data.code);assert.notEqual(current.data.config.speed,baseline.data.config.speed);
const {clocks:a,...studyA}=current.data.study,{clocks:b,...studyB}=baseline.data.study;assert.deepEqual(studyA,studyB);

function verifyClocks(data){
 assert(['NORMAL','FAST'].includes(data.config.speed));
 const casts=new CardinalEnemyCastPresentation(),skills=new CardinalEnemySkillPresentation(),study=data.study;
 const supports=e=>!!e.enemyAction&&!!CardinalEnemyCastPresentation.kind(e.after.enemy.definition,e.enemyAction.node);
 const events=groupObservedEnemyEvents(study.batch.before,study.batch.events,supports),recipes=study.actorPresentationPlan;
 assert.equal(events.length,recipes.length);assert.equal(events.length,study.clocks.length);
 const seed=recipes.find(r=>r?.character)?.character.seed;assert(Number.isSafeInteger(seed));
 const expected=events.map((event,index)=>{
  const recipe=recipes[index];let timing;
  if(supports(event)){
   const skill=skills.fromCast(casts.recipe({seed,definition:event.after.enemy.definition,node:event.enemyAction.node}));
   timing={duration:skill.duration,impacts:skill.impacts,stops:skill.stops,presentation:skill.style};
  }else{
   assert(recipe,'This audit requires an explicit native recipe for non-cast events');
   assert.equal(recipe.character.seed,seed);timing={duration:recipe.duration,impacts:[recipe.impactAt],stops:[recipe.stop]};
  }
  return battlePlaybackClip(event,timing,data.config.speed,recipe?.skill==='HEAVY_CLEAVE');
 });
 assert.deepEqual(study.clocks,expected);return expected;
}
const currentClocks=verifyClocks(current.data),baselineClocks=verifyClocks(baseline.data);
// A changed exported clock must fail even when the recorded combat is unchanged.
const invalid=structuredClone(current.data);invalid.study.clocks[0].duration++;assert.throws(()=>verifyClocks(invalid));
const summarize=(file,record,clocks)=>{const data=record.data,values=data.trials.map(t=>t.metrics.p95Ms).sort((a,b)=>a-b);assert(values.every(v=>typeof v==='number'));assert(data.trials.every(t=>t.status==='COMPLETE'&&t.outcomeMatches&&t.cleanup));return{file,sha256:record.sha256,speed:data.config.speed,trialCount:values.length,targetMet:values.filter(v=>v<=33).length,p95RangeMs:[values[0],values.at(-1)],medianP95Ms:(values[(values.length-1)>>1]+values[values.length>>1])/2,over50:data.trials.reduce((n,t)=>n+t.metrics.over50,0),maxMs:Math.max(...data.trials.map(t=>t.metrics.maxMs)),loadToReadyMs:data.loadToReadyMs,clocks};};
const runs=[summarize(manifest.baselineSpeedStudy,baseline,baselineClocks),summarize(manifest.records[0].file,current,currentClocks)];
const result={version:'iphone-speed-study-review-1',scope:'ISOLATED_BATTLE_REPLAY',code:current.data.code,sameBattleSnapshotAndRecipes:true,samePlaybackClocks:JSON.stringify(a)===JSON.stringify(b),bothPlaybackClocksMatchSourcePolicy:true,clockPolicySourceSha256:createHash('sha256').update(await readFile(new URL('../packages/ui-client/src/renderer/BattlePlaybackPlan.ts',import.meta.url))).digest('hex'),changedClockRejected:true,runs,q5Complete:false,limits:['Playback speed changes the exported display clocks. Compare combat and native recipes separately from display timing.','Normal and fast samples cover different playback times and counts. Their P95 difference is not a code optimization estimate.','Only observed fixed battle replay, not presented FPS, touch response or campaign save verification.']};
await writeFile(new URL('SPEEDS.json',root),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({sameBattleSnapshotAndRecipes:true,bothPlaybackClocksMatchSourcePolicy:true,speeds:runs.map(r=>r.speed)}));
