import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewProgressionWindow} from '../lib/review-progression-window.mjs';
const root=new URL('../../docs/design/device-quality/',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8')),data=await read('iphone-progression-long/raw/progression-device-report-2.json'),first=await read('iphone-progression-first/raw/progression-device-report.json'),deployment=await read('progression-entry/delivery/DEPLOYMENT.json');
test('partial window counts 48 direct victories while preserving the missing log and interrupted presentation',()=>{const r=reviewProgressionWindow(data,first,deployment);assert.equal(r.combined.observedUniqueWins,48);assert.equal(r.fullJournalPreserved,false);assert.equal(r.reportedDroppedRecords,115);assert.equal(r.recordsMissingBetweenExports,7);assert.equal(r.interruptedActions[0].serial,43);assert.equal(r.interruptedActions[0].won,null);assert.equal(r.interruptedActions[0].savedSettlementObserved,true);assert.equal(r.matchedRequestedReloads.length,4);});
test('changed final save is not hidden by a previously matched reload',()=>{const r=structuredClone(data);r.records.at(-1).memorySha256='0'.repeat(64);assert.throws(()=>reviewProgressionWindow(r,first,deployment));});
test('a broken cross-file anchor cannot join the previous three battles',()=>{const r=structuredClone(first);r.records.findLast(e=>e.kind==='CHECKPOINT').revision++;assert.throws(()=>reviewProgressionWindow(data,r,deployment));});
