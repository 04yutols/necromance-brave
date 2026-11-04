import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const root=new URL('../docs/design/device-quality/command-phases/',import.meta.url);
const digest=value=>createHash('sha256').update(value).digest('hex');
const inputs=[];
async function read(path){const bytes=await readFile(new URL(path,root));inputs.push({path,sha256:digest(bytes)});return JSON.parse(bytes);}
function firstCommand(report){
 assert.equal(report.completeSaveEquality,true);assert.equal(report.sameAsPhysicalBattle50,false);assert.equal(report.runs[0].profile,null);
 assert.deepEqual(report.runs[0].checkpoints,report.runs[1].checkpoints);assert.equal(report.runs[0].finalSha256,report.runs[1].finalSha256);
 const command=report.runs[1].profile.commands.find(c=>c.action==='act');assert(command);assert.equal(command.outcome,'COMPLETED');assert.equal(command.hidden,false);assert.equal(command.truncated,false);assert.equal(command.render.truncated,false);
 const phases={};
 for(const span of command.spans){assert(span.startMs>=0&&span.endMs>=span.startMs&&span.endMs<=command.durationMs);(phases[span.name]??=[]).push({ms:span.endMs-span.startMs,detail:span.detail??null});}
 for(const name of ['game.advance','game.persist','presentation.prepare','presentation.frame','ui.render'])assert(phases[name]?.length);
 const intervals=command.callbacks.map(c=>c.intervalMs);assert(intervals.length>0);
 return {seed:report.seed,finalSaveSha256:report.runs[1].finalSha256,completeSaveEquality:true,phases,firstCallbackMs:command.firstCallbackMs,callbackMaxMs:Math.max(...intervals),callbackOver50Count:intervals.filter(n=>n>50).length,frameCpuMaxMs:Math.max(...command.render.samples.map(s=>s.totalMs))};
}
const broadChromium=firstCommand(await read('local/chromium-actual-command.json'));
const before=firstCommand(await read('local-detailed/chromium-actual-command.json'));
const beforeWebkit=firstCommand(await read('local/webkit-actual-command.json'));
const after=firstCommand(await read('after/chromium-actual-command.json'));
const afterWebkit=firstCommand(await read('after/webkit-actual-command.json'));
const cpu=firstCommand(await read('local-cpu/chromium-actual-command.json'));
for(const report of [broadChromium,beforeWebkit,after,afterWebkit,cpu]){assert.equal(report.seed,before.seed);assert.equal(report.finalSaveSha256,before.finalSaveSha256);}
const outlineBefore=await read('outline/before.json'),outlineAfter=await read('outline/after.json');
assert.equal(outlineAfter.matchedBefore,true);assert.equal(outlineAfter.frameCount,outlineBefore.rows.length);assert.equal(outlineAfter.rowsSha256,digest(JSON.stringify(outlineBefore.rows)));
let fixedFrames=0;
for(const enemy of ['SKEL_WRAITH','SKEL_PLANT','SKEL_WYVERN','SKEL_DRAKE','SKEL_DEMON'])for(const width of [390,320]){
 const path=`chromium-${enemy}-${width}-fixed.json`,current=await read('fixed/after/'+path),baseline=JSON.parse(await readFile(new URL('../preparation-cost/after/'+path,root),'utf8'));
 assert.deepEqual(current,baseline);
 for(const [index,frame] of current.frames.entries()){const bytes=await readFile(new URL(`fixed/after/chromium-${enemy}-${width}-${index}-canvas.png`,root));assert.equal(digest(bytes),frame.sha256);fixedFrames++;}
}
const paths=['packages/cardinal-engine/src/visual/CardinalSwordStudy.ts','packages/ui-client/src/CommandPhaseProfile.ts','packages/ui-client/src/main.ts','packages/ui-client/src/renderer/LiveBattleScene.ts'];
const source=[];for(const path of paths)source.push({path,sha256:digest(await readFile(new URL('../'+path,import.meta.url)))});
const review={version:'command-phase-review-1',scope:'LOCAL_CONTROLLED_ACTUAL_CLIENT_AND_RENDER_EQUIVALENCE',baselineParentCommit:'7fc36ee',source,inputs,chromium:{before,after},webkit:{before:beforeWebkit,after:afterWebkit,beforeRanAlongsideChromium:true},initialBroadChromium:broadChromium,cpuCapture:cpu,completeSaveAcrossBrowsersAndChange:true,outline:{enemyCount:outlineAfter.enemyCount,frameCount:outlineAfter.frameCount,recipesGeometryContactAndPixelsMatch:true},fixedScene:{cases:10,frames:fixedFrames,canvasPixelsContactHpSpPlaybackAndStudyMatch:true,baseline:'../preparation-cost/after/'},performanceAdoption:{singleControlledCasePerBuildAndBrowser:true,physical136MsGapCauseEstablished:false,physicalPerformanceImprovementVerified:false,q5Complete:false},deployedBuildUnchanged:'f0b5df0b2cd346796c9e5dd72865f5441bed0081'};
// Source hashes identify these local edits; the deployed build remains separate.
await writeFile(new URL('REVIEW.json',root),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify({saveUnchanged:true,frames:outlineAfter.frameCount,chromiumPreparationBeforeMs:before.phases['presentation.prepare'][0].ms,chromiumPreparationAfterMs:after.phases['presentation.prepare'][0].ms,physicalImprovementVerified:false}));
