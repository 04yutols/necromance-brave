import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {reviewPreparedCommand} from './lib/review-prepared-command.mjs';

const root=new URL('../docs/design/device-quality/',import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const raw=await readFile(new URL('iphone-command-preparation-first/raw/progression-device-report-5.json',root)),sha256=createHash('sha256').update(raw).digest('hex');
assert.equal(sha256,'a8a5d8377b5105016f21f1c848fbdf35f05721f23f863de8933e004b668518d6');
const review={inputSha256:sha256,...reviewPreparedCommand(JSON.parse(raw),await read('iphone-progression-journal-first/REVIEW.json'),await read('command-phases/delivery/DEPLOYMENT.json'))};
await writeFile(new URL('iphone-command-preparation-first/REVIEW.json',root),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify({anchorMatched:true,newWins:review.observedNewBattles.filter(b=>b.won).length,cumulativeDirectWins:review.cumulativeDirectWins,finalSettledSerial:review.finalSettledSerial,firstCommandMaxMs:review.firstBattleCommand.callbackIntervals.maxMs,combatMaxMs:review.battleCallbacks.maxMs,allActionMaxMs:review.allActionCallbacks.maxMs,reloadObserved:review.reloadObserved,stablePhysicalImprovementVerified:false}));
