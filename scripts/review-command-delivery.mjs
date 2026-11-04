import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';

const root=new URL('../docs/design/device-quality/command-phases/delivery/',import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const delivery=await read('DEPLOYMENT.json'),build=await read('PROGRESSION_BUILD.json'),packaged=await read('packaged/REVIEW.json'),upgrade=await read('packaged/webkit-v2-upgrade.json'),legacy=await read('legacy/webkit-versioned-cache.json');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),site=resolve('.local/iphone-safari-probe-20261102/dist');
assert.equal(delivery.deployment.status,'succeeded');assert.equal(delivery.projectId,build.projectId);assert.equal(delivery.implementationCommit,build.sourceCommit);assert.equal(delivery.entryUrl,new URL(build.entryPath,delivery.deployment.url).href);
assert.deepEqual(delivery.audience,{mode:'custom',ownerUsers:1,totalUsers:1,groups:0,externalVisitors:0});
assert.equal(build.saveDatabase,'necromance-brave-progression-device-v1');assert.equal(build.ordinaryGameEntryIncluded,false);assert.equal(build.serverIncluded,false);assert.equal(build.cloudEnabled,false);
assert.equal(packaged.rows.length,3);for(const row of packaged.rows)assert.deepEqual(row.build,{commit:build.sourceCommit,dirty:false});
assert.equal(upgrade.from.commit,'f0b5df0b2cd346796c9e5dd72865f5441bed0081');assert.deepEqual(upgrade.to,{commit:build.sourceCommit,dirty:false});
for(const key of ['fullSavePreserved','existingJournalPreserved','oldRecordsKeepOriginalBuild','sessionPreserved','localCpuDiagnosticInactive'])assert.equal(upgrade[key],true);
assert.equal(upgrade.pending,0);assert.equal(upgrade.dropped,0);assert.equal(upgrade.journalFailure,null);
for(const file of [...build.retainedFiles,...build.addedFiles]){assert(!file.path.includes('..'));assert.equal(hash(await readFile(resolve(site,file.path))),file.sha256,file.path);}
assert.equal(hash(await readFile(resolve(site,'sw.js'))),build.workerSha256);assert.equal(hash(await readFile(delivery.archive)),delivery.archiveSha256);
assert.equal(legacy.parent,'COMPLETE');assert.equal(legacy.child,'COMPLETE');assert.equal(legacy.genericEntryFresh,true);assert.equal(legacy.cacheMissStudyMatches,true);
execFileSync('git',['diff','--quiet',upgrade.from.commit,build.sourceCommit,'--','packages/core-runtime','docs/specs']);
const changed=execFileSync('git',['diff','--name-only',upgrade.from.commit,build.sourceCommit,'--','packages/cardinal-engine/src'],{encoding:'utf8'}).trim().split('\n').sort();
assert.deepEqual(changed,['packages/cardinal-engine/src/__tests__/sword-outline.test.ts','packages/cardinal-engine/src/visual/CardinalSwordStudy.ts']);
const result={version:'command-preparation-delivery-review-1',siteVersionNumber:delivery.siteVersionNumber,implementationCommit:build.sourceCommit,sourceCommit:delivery.sourceCommit,entryUrl:delivery.entryUrl,ownerOnly:true,retainedFilesVerified:build.retainedFiles.length,addedFilesVerified:build.addedFiles.length,archiveHashVerified:true,workerHashVerified:true,gameSaveNamespacePreserved:true,v2Upgrade:upgrade,packagedCases:8,legacyCases:4,gameplayRuntimeAndMasterDataPreserved:true,engineChangedOnlyOutlineAndTest:true,physicalPerformanceImprovementVerified:false,q5Complete:false};
await writeFile(new URL('REVIEW.json',root),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({siteVersionNumber:result.siteVersionNumber,ownerOnly:true,retainedFiles:result.retainedFilesVerified,v2UpgradeSaveAndJournalPreserved:true,physicalImprovementVerified:false}));
