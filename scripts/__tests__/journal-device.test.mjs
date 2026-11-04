import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewJournalDevice} from '../lib/review-journal-device.mjs';
const root=new URL('../../docs/design/device-quality/',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8')),data=await read('iphone-progression-journal-first/raw/progression-device-report-4.json'),previous=await read('iphone-progression-long/REVIEW.json'),deployment=await read('progression-journal-fix/delivery/DEPLOYMENT.json');
test('two exports count the new victory once and preserve the unobserved earlier battle',()=>{const r=reviewJournalDevice(data,previous,deployment);assert.equal(r.exportCount,2);assert.equal(r.observedNewBattles.length,1);assert.equal(r.cumulativeDirectWins,49);assert.deepEqual(r.unobservedEarlierBattleSerials,[43]);assert.equal(r.battleCallbacks.maxMs,136);assert.equal(r.physicalPerformanceImprovementVerified,false);});
test('a changed save anchor does not pass as an upgrade preserving progress',()=>{const r=structuredClone(data);r.records.find(e=>e.kind==='CHECKPOINT').revision++;assert.throws(()=>reviewJournalDevice(r,previous,deployment));});
test('pending or failed journal writes cannot pass the short recording confirmation',()=>{for(const patch of [{pendingJournalRecords:1},{journalFailure:'JOURNAL_EXPORT_FAILED'},{droppedRecords:1}])assert.throws(()=>reviewJournalDevice({...data,...patch},previous,deployment));});
