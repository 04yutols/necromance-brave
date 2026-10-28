import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createWorldSave,WorldRuntime,validateWorldSave,createWorldCheckpoint,restoreWorldCheckpoint} from '../packages/core-runtime/dist/index.js';
import {AuthoredFloorResolver,CardinalWorldRules,canonicalJson,sha256} from '../packages/cardinal-engine/dist/index.js';
import {callCardinalTool} from '../packages/cardinal-mcp/dist/index.js';
import {auditWorldOperations} from './lib/world-operation-audit.mjs';
import {requireMasterIntegrity} from './lib/require-master-integrity.mjs';

requireMasterIntegrity();
const operationDriver=auditWorldOperations();assert.equal(operationDriver.errors,0);
console.log(JSON.stringify({stage:'operation-driver',trials:operationDriver.trials,errors:operationDriver.errors}));
const definitions=[];
for(let floor=1;floor<=10;floor++)definitions.push(AuthoredFloorResolver.fromPackage(JSON.parse(await readFile(`packages/ui-client/public/floors/floor_${String(floor).padStart(3,'0')}_manifest.json`,'utf8'))));
const initial=createWorldSave(42,{worldId:'NATURAL_AUDIT_42',floorDefinitions:definitions}),world=new WorldRuntime(initial),samples=[],resumeCases=[];
while(world.tick<40000){
  await world.advanceTicks(1000);const snapshot=world.snapshot();validateWorldSave(snapshot,true);
  assert.deepEqual(snapshot.parties.P0000.inventory,initial.parties.P0000.inventory);
  assert.deepEqual(snapshot.parties.P0000.floors,initial.parties.P0000.floors);
  samples.push({tick:world.tick,openFloor:snapshot.world.globalMaxOpenFloor,firstClears:Object.values(snapshot.world.bosses).filter(b=>b.state==='DEFEATED').length});
  if(samples.length<=3){const a=new WorldRuntime(snapshot),b=new WorldRuntime(restoreWorldCheckpoint(createWorldCheckpoint(snapshot)));await a.advanceTicks(15);await b.advanceTicks(15);assert.deepEqual(a.snapshot(),b.snapshot());resumeCases.push({tick:world.tick,activeBattles:Object.values(snapshot.parties).filter(p=>p.run.combatSnapshot).length,identical:true});}
  console.log(JSON.stringify({stage:'natural-progression',...samples.at(-1)}));
  if(snapshot.world.globalMaxOpenFloor>=3&&Object.values(snapshot.parties).some(p=>p.profile.currentActiveFloor>=3))break;
}
const final=world.snapshot();assert.ok(final.world.globalMaxOpenFloor>=3,'Natural CPU progression must open the third floor');
assert.ok(Object.values(final.parties).some(p=>p.profile.currentActiveFloor>=3),'A CPU must move into the third floor through the normal gate');
const populations=[];
for(const count of CardinalWorldRules.rules.world.benchmarkCpuParties){
  const runtime=new WorldRuntime(createWorldSave(42,{cpuParties:count,worldId:`POPULATION_${count}`})),slices=[],begin=performance.now();
  while(runtime.tick<100){const t=performance.now();if(runtime.catchingUp)await runtime.drainSlice();else await runtime.advanceForeground(1000);slices.push(performance.now()-t);}
  const snapshot=runtime.snapshot();validateWorldSave(snapshot,true);const sorted=[...slices].sort((a,b)=>a-b);
  populations.push({cpuParties:count,completedTick:runtime.tick,headlessElapsedMs:performance.now()-begin,p95PulseMs:sorted[Math.floor((sorted.length-1)*.95)],maximumPulseMs:Math.max(...slices),saveBytes:Buffer.byteLength(JSON.stringify(snapshot)),allPartiesScheduled:Object.values(snapshot.parties).filter(p=>p.controller==='CPU').every(p=>!!p.pending)});
}
const mcp=await callCardinalTool('cardinal_audit_world_simulation',{accountId:42,cpuParties:4,ticks:100});assert.equal(mcp.errors,0);assert.equal(mcp.passed,true);
const direct=new WorldRuntime(createWorldSave(42,{cpuParties:4,worldId:'AUDIT_42'}));await direct.advanceTicks(100);assert.equal(mcp.stateDigest,sha256(canonicalJson(direct.snapshot())));
const sources={};for(const path of ['packages/core-runtime/src/world/WorldRuntime.ts','packages/core-runtime/src/world/WorldSaveCodec.ts','packages/core-runtime/src/world/PartyDomainContext.ts','packages/core-runtime/src/world/CpuExpeditionPlanner.ts','packages/cardinal-mcp/src/simulator/WorldSimulationAuditor.ts','packages/ui-client/src/WorldScreen.ts'])sources[path]=createHash('sha256').update(await readFile(path)).digest('hex');
const report={date:'2026-10-28',scope:'WORLD_CLOCK_CPU_EXPEDITION_SHARED_BOSS_RUNTIME',passed:true,masterDataDigest:final.world.masterDataDigest,rulesDigest:CardinalWorldRules.digest,sources,operationDriver,naturalProgression:{accountId:42,cpuParties:4,start:'NORMAL_INITIAL_ASSETS',grantingXpWinsAssetsOrQuestCredit:false,completedTick:world.tick,globalMaxOpenFloor:final.world.globalMaxOpenFloor,partySummary:Object.values(final.parties).map(p=>({id:p.id,floor:p.profile.currentActiveFloor,level:p.profile.playerLevel,reportedQuests:Object.values(p.quests.instances).filter(q=>q.status==='CLAIMED').length})),firstClears:Object.entries(final.world.bosses).filter(([,b])=>b.state==='DEFEATED').map(([floor,b])=>({floor:Number(floor),partyId:b.partyId,tick:b.defeatedAt,attempts:b.attemptSeq,compiledDigest:b.compiledDigest})),humanAssetsAndProgressUnchanged:true,stateDigest:sha256(canonicalJson(final)),samples},resumeCases,populations,populationMeasurementScope:'LOCAL_NODE_HEADLESS_EXCLUDES_INDEXEDDB_RENDER_AND_MOBILE_DEVICE_COST',mcpParity:{accountId:42,cpuParties:4,ticks:100,stateDigest:mcp.stateDigest,passed:true},limitations:['The CTB driver fixture tests termination, not natural growth or boss win-rate acceptance','Natural progression covers one world seed into floor 3, not all 100 floors','64 CPU parties were measured headlessly on local Node, not certified on iOS or Android','World cloud checkpoints round-trip through the API; HTTP synchronization of version 3 worlds is not connected','World-state narrative variants and satisfaction calibration remain separate work']};
await mkdir('docs/verification',{recursive:true});await writeFile('docs/verification/autonomous-world-runtime.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({passed:true,output:'docs/verification/autonomous-world-runtime.json',tick:world.tick,operationTrials:operationDriver.trials,populations:populations.map(p=>p.cpuParties)}));
