import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewPreparedCommand} from '../lib/review-prepared-command.mjs';
const root=new URL('../../docs/design/device-quality/',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const data=await read('iphone-command-preparation-first/raw/progression-device-report-5.json'),previous=await read('iphone-progression-journal-first/REVIEW.json'),deployment=await read('command-phases/delivery/DEPLOYMENT.json');

test('one-page command check preserves chained fight serials without inventing a reload or stable improvement',()=>{
 const r=reviewPreparedCommand(data,previous,deployment);
 assert.equal(r.observedNewBattles.length,7);assert.equal(r.cumulativeDirectWins,56);assert.deepEqual(r.observedCombatStarts,[51,52,53,54,55,56,57]);assert.deepEqual(r.unobservedEarlierBattleSerials,[43]);
 assert.equal(r.firstBattleCommand.callbackIntervals.maxMs,37);assert.equal(r.battleCallbacks.maxMs,55);assert.equal(r.allActionCallbacks.maxMs,73);assert.equal(r.comparison.firstCommandIsTrapMimic,true);assert.equal(r.comparison.firstMatchingEnemyCommand.battle.serial,52);assert.equal(r.comparison.firstMatchingEnemyCommand.callbackIntervals.maxMs,33);assert.equal(r.sameBuildReloadVerified,false);assert.equal(r.comparison.stablePhysicalImprovementVerified,false);
});
test('a duplicate export never adds another victory',()=>{
 const r=structuredClone(data);r.records.push(structuredClone(r.records.findLast(e=>e.kind==='CHECKPOINT'&&e.reason==='EXPORT')));
 assert.equal(reviewPreparedCommand(r,previous,deployment).cumulativeDirectWins,56);
});
test('a mismatched anchor, missing action end, altered settlement or different final save is rejected',()=>{
 for(const mutate of [r=>{r.records.find(e=>e.kind==='CHECKPOINT').revision++;},r=>{r.records.splice(r.records.findIndex(e=>e.kind==='ACTION_END'&&e.battle?.serial===55),1);},r=>{r.records.find(e=>e.kind==='ACTION_END'&&e.battle?.finished&&e.battle.serial===55).after.save.lastSettledCombatSerial=56;},r=>{r.records.findLast(e=>e.kind==='CHECKPOINT').state.save.wallet.col++;}]){
  const r=structuredClone(data);mutate(r);assert.throws(()=>reviewPreparedCommand(r,previous,deployment));
 }
});
