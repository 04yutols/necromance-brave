import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{MASTER_PROVENANCE,CardinalCampaignBossRules as Rules,CardinalReachableCombatRules as Reachable}from'../packages/cardinal-engine/dist/index.js';
import{callCardinalTool}from'../packages/cardinal-mcp/dist/index.js';
import{weightedGrowthProfiles}from'./lib/reachable-growth-weights.mjs';
import{requireMasterIntegrity}from'./lib/require-master-integrity.mjs';
requireMasterIntegrity();
const from=Number(process.env.CAMPAIGN_FROM??1),to=Number(process.env.CAMPAIGN_TO??100),trials=Number(process.env.CAMPAIGN_TRIALS??1000);
const milestonesOnly=process.env.CAMPAIGN_MILESTONE_ONLY==='1';
if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>100||!Number.isInteger(trials)||trials<1000||trials>100000)throw new Error('Invalid campaign audit range or trial count');
const sources=await Promise.all([123,404,2026].map(async account=>{const path=`docs/verification/reachable-party-checkpoints-${account}-campaign.json`,raw=await readFile(path),data=JSON.parse(raw);if(!data.separatePreSealParties||data.checkpoints.length!==100)throw new Error('Incomplete campaign reference');return{account,path,sha256:createHash('sha256').update(raw).digest('hex'),data};}));
const referenceSourceSha256=createHash('sha256').update(JSON.stringify(sources.map(({account,sha256})=>({account,sha256})))).digest('hex');
if(referenceSourceSha256!==Rules.rules.referenceSourceSha256)throw new Error('Campaign source provenance mismatch');
const rows=[];let totalBattles=0;
for(let floor=from;floor<=to;floor++)for(const masterSeed of[42,2026]){
 if(milestonesOnly&&floor%5!==0)continue;
 const grading=Object.fromEntries([false,true].map(sealed=>[sealed?'sealed':'unsealed',weightedGrowthProfiles(floor,sealed,sources.map(s=>({account:s.account,party:sealed?s.data.checkpoints[floor-1].party:s.data.checkpoints[floor-1].unsealedParty})))]));
 const modes={};
 for(const campaignDifficulty of floor%5===0?['STANDARD','MILESTONE']:['STANDARD']){
  const parties=[];
  for(const source of sources){const cp=source.data.checkpoints[floor-1];if(cp.floor!==floor)throw new Error('Unordered checkpoints');const result=await callCardinalTool('cardinal_audit_combat_simulation',{floor,trials,masterSeed,bossDefinition:cp.definition,partyDefinition:cp.party,unsealedPartyDefinition:cp.unsealedParty,counterPolicy:'AUTO',campaignDifficulty});parties.push({account:source.account,...result,growth:{unsealed:grading.unsealed.find(g=>g.account===source.account),sealed:grading.sealed.find(g=>g.account===source.account)}});totalBattles+=trials*2;}
  const mean=(mode,key)=>parties.reduce((n,p)=>n+p[key]*p.growth[mode].weight,0);
  modes[campaignDifficulty]={unsealed:mean('unsealed','winRateGimmickUnsealed'),sealed:mean('sealed','winRateGimmickSealed'),errors:parties.reduce((n,p)=>n+p.errors,0),parties};
 }
 const baseline=modes.STANDARD,actual=modes.MILESTONE??baseline,range=Rules.reductionRange(floor).map(n=>n/10000),reduction={unsealed:baseline.unsealed-actual.unsealed,sealed:baseline.sealed-actual.sealed};
 const baselinePassed=baseline.unsealed>=.15&&baseline.unsealed<=.30&&baseline.sealed>=.75&&baseline.sealed<=.90;
 const reductionPassed=Object.values(reduction).every(n=>n>=range[0]-1e-12&&n<=range[1]+1e-12),errors=Object.values(modes).reduce((n,m)=>n+m.errors,0);
 const row={floor,seed:masterSeed,baselinePassed,reductionPassed,errors,passed:baselinePassed&&reductionPassed&&errors===0,reduction,range,modes};rows.push(row);
 console.log(JSON.stringify({floor,seed:masterSeed,baseline:[baseline.unsealed,baseline.sealed],actual:[actual.unsealed,actual.sealed],reduction,passed:row.passed}));
}
const report={date:new Date().toISOString(),profile:'LONG_CAMPAIGN_PAIRED_GROWTH_WEIGHTED',masterDataDigest:MASTER_PROVENANCE.masterDataDigest,referenceSourceSha256,sources:sources.map(({data,...s})=>s),growthWeightRules:Reachable.rules.auditGrowthWeights,trialsPerPartyScenario:trials,battleSeeds:[42,2026],totalBattles,oneShotPolicy:'DIAGNOSTIC_ONLY_FRONT_TANK_EXPECTED',passed:rows.every(r=>r.passed),rows};
await writeFile(`docs/verification/campaign-combat-${milestonesOnly?'milestones-':''}${from}-${to}.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({totalBattles,passed:report.passed,failed:rows.filter(r=>!r.passed).map(({floor,seed})=>({floor,seed}))}));if(!report.passed)process.exitCode=1;
