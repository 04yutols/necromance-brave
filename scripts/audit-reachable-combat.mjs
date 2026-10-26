import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {MASTER_PROVENANCE,CardinalReachableCombatRules as Rules} from '../packages/cardinal-engine/dist/index.js';
import {callCardinalTool} from '../packages/cardinal-mcp/dist/index.js';
import {requireMasterIntegrity} from './lib/require-master-integrity.mjs';
import {weightedGrowthProfiles} from './lib/reachable-growth-weights.mjs';
requireMasterIntegrity();
const selected=process.env.REACHABLE_ACCOUNT,accounts=selected?[Number(selected)]:[123,404,2026];
const trials=Number(process.env.REACHABLE_TRIALS??1000),from=Number(process.env.REACHABLE_FROM??1),to=Number(process.env.REACHABLE_TO??100),counterPolicy=process.env.REACHABLE_COUNTERS==='1'?'COUNTERS':'AUTO';
if(accounts.some(a=>!Number.isSafeInteger(a)||a<0)||!Number.isInteger(trials)||trials<1||trials>100000||!Number.isInteger(from)||!Number.isInteger(to)||from<1||from>to||to>100)throw new Error('Invalid reachable audit arguments');
const inputs=await Promise.all(accounts.map(async account=>{
 const path=`docs/verification/reachable-party-checkpoints-${account}.json`,raw=await readFile(path,'utf8'),data=JSON.parse(raw);
 if(!data.separatePreSealParties||data.checkpoints.length!==100)throw new Error('Regenerate complete real pre-seal and post-seal checkpoints first');
 return{account,path,sha256:createHash('sha256').update(raw).digest('hex'),sourceMasterDataDigest:data.masterDataDigest,data};
}));
const reference=!selected&&counterPolicy==='AUTO',rows=[];
const referenceSourceSha256=createHash('sha256').update(JSON.stringify(inputs.map(s=>({account:s.account,sha256:s.sha256})))).digest('hex');
if(reference&&referenceSourceSha256!==Rules.rules.referenceSourceSha256)throw new Error('Frozen reference sources changed; recalibrate and update their provenance first');
for(let floor=from;floor<=to;floor++)for(const masterSeed of [42,2026]){
 const parties=[];
 for(const source of inputs){
  const cp=source.data.checkpoints[floor-1];if(cp.floor!==floor)throw new Error('Out of order checkpoints');
  const result=await callCardinalTool('cardinal_audit_combat_simulation',{floor,trials,masterSeed,bossDefinition:cp.definition,partyDefinition:cp.party,unsealedPartyDefinition:cp.unsealedParty,counterPolicy});
  parties.push({account:source.account,...result});
 }
 const grading={unsealed:weightedGrowthProfiles(floor,false,inputs.map(s=>({account:s.account,party:s.data.checkpoints[floor-1].unsealedParty}))),sealed:weightedGrowthProfiles(floor,true,inputs.map(s=>({account:s.account,party:s.data.checkpoints[floor-1].party})))};
 for(const party of parties)party.growth={unsealed:grading.unsealed.find(g=>g.account===party.account),sealed:grading.sealed.find(g=>g.account===party.account)};
 const mean=key=>{const mode=key==='winRateGimmickUnsealed'?'unsealed':'sealed';return parties.reduce((n,p)=>n+p[key]*p.growth[mode].weight,0);};
 const unsealed=mean('winRateGimmickUnsealed'),sealed=mean('winRateGimmickSealed'),errors=parties.reduce((n,p)=>n+p.errors,0);
 const row={floor,seed:masterSeed,winRateGimmickUnsealed:unsealed,winRateGimmickSealed:sealed,unweightedWinRateGimmickUnsealed:parties.reduce((n,p)=>n+p.winRateGimmickUnsealed,0)/parties.length,unweightedWinRateGimmickSealed:parties.reduce((n,p)=>n+p.winRateGimmickSealed,0)/parties.length,errors,oneShotRiskDetected:parties.some(p=>p.oneShotRiskDetected),balancePassed:errors===0&&unsealed>=.15&&unsealed<=.3&&sealed>=.75&&sealed<=.9,parties};
 rows.push(row);console.log(`Floor ${floor} seed ${masterSeed}: ${unsealed.toFixed(3)} / ${sealed.toFixed(3)} ${row.balancePassed?'PASS':'OUTSIDE'} profiles=${parties.map(p=>`${p.account}:${p.winRateGimmickUnsealed.toFixed(3)}/${p.winRateGimmickSealed.toFixed(3)}`).join(',')}`);
}
const terminationPassed=rows.every(r=>r.errors===0),referenceBalancePassed=rows.every(r=>r.balancePassed);
const sources=inputs.map(({data,...s})=>s);
const report={date:new Date().toISOString(),profile:'REAL_GAMEPLAY_84_SKILLS_MASTERY_GROWTH_WEIGHTED_PATHS',growthWeightRules:Rules.rules.auditGrowthWeights,accounts,counterPolicy,acceptance:reference?'GROWTH_WEIGHTED_FLOOR_TARGETS':'ADDITIONAL_PROFILE_DIAGNOSTICS',sources,referenceSourceSha256,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,reachableRulesetVersion:Rules.version,trialsPerPartyScenario:trials,battleSeeds:[42,2026],totalBattles:rows.length*trials*2*accounts.length,terminationPassed,oneShotPolicy:'DIAGNOSTIC_ONLY_FRONT_TANK_EXPECTED',referenceBalancePassed,passed:terminationPassed&&(!reference||referenceBalancePassed),rows};
const suffix=from===1&&to===100?'':`-floors-${from}-${to}`;
await writeFile(`docs/verification/reachable-combat-${counterPolicy==='COUNTERS'?'counters-':''}${selected??'weighted'}${suffix}.json`,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({battles:report.totalBattles,terminationPassed,referenceBalancePassed,passed:report.passed}));if(!report.passed)process.exitCode=1;
