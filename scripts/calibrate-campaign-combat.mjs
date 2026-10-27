import{readFile,writeFile,rename}from'node:fs/promises';
import{createHash}from'node:crypto';
import{CardinalCampaignBossRules as Rules,CardinalReachableCombatRules as Reachable,MASTER_PROVENANCE}from'../packages/cardinal-engine/dist/index.js';
import{assessReachableScenario}from'./lib/reachable-scenario.mjs';
import{weightedGrowthProfiles}from'./lib/reachable-growth-weights.mjs';
import{combatProfile,searchCombatProfile}from'./lib/search-combat-profile.mjs';
import{requireMasterIntegrity}from'./lib/require-master-integrity.mjs';
requireMasterIntegrity();
const from=Number(process.env.CALIBRATE_FROM??1),to=Number(process.env.CALIBRATE_TO??100);
if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||from>to||to>100)throw new Error('Invalid campaign calibration range');
const sources=await Promise.all([123,404,2026].map(async account=>{const path=`docs/verification/reachable-party-checkpoints-${account}-campaign.json`,raw=await readFile(path),data=JSON.parse(raw);if(!data.separatePreSealParties||data.checkpoints.length!==100)throw new Error('Complete all long-campaign reference runs first');return{account,path,sha256:createHash('sha256').update(raw).digest('hex'),sourceMasterDataDigest:data.masterDataDigest,data};}));
const rows=[],failures=[];let evaluations=0;
if(process.env.CALIBRATE_RESUME==='1'){
 const previous=JSON.parse(await readFile(`docs/verification/campaign-calibration-${from}-${to}.json`));
 if(JSON.stringify(previous.sources)!==JSON.stringify(sources.map(({data,...s})=>s)))throw new Error('Cannot resume calibration with different sources');
 rows.push(...previous.rows);failures.push(...previous.failures);evaluations=previous.evaluations;
 if(rows.some((r,i)=>r.floor!==from+i))throw new Error('Invalid calibration resume sequence');
}
for(let floor=from;floor<=to;floor++){
 if(rows.some(r=>r.floor===floor))continue;
 const row={floor,standard:{},milestone:undefined},cache=new Map();
 for(const sealed of [false,true]){
  const key=sealed?'sealed':'unsealed',grades=weightedGrowthProfiles(floor,sealed,sources.map(s=>({account:s.account,party:sealed?s.data.checkpoints[floor-1].party:s.data.checkpoints[floor-1].unsealedParty})));
  const assess=(profile,n)=>{const cacheKey=JSON.stringify([sealed,profile,n]);if(!cache.has(cacheKey)){evaluations++;const parts=sources.map(s=>({...assessReachableScenario(s.data.checkpoints[floor-1],sealed,profile,n,42,{abortOnError:true,actionBudget:1000}),account:s.account,growth:grades.find(g=>g.account===s.account)}));cache.set(cacheKey,{...profile,trialsPerParty:n,winRate:parts.reduce((n,p)=>n+p.winRate*p.growth.weight,0),errors:parts.reduce((n,p)=>n+p.errors,0),oneShots:parts.reduce((n,p)=>n+p.oneShots,0),parts});}return cache.get(cacheKey);};
  const baseline=searchCombatProfile(assess,Rules.profile(floor,sealed,'STANDARD'),sealed?.825:.225,{trials:512,seed:floor*71+Number(sealed),tolerance:.018});row.standard[key]=combatProfile(baseline);row.standard[key+'Measurement']=baseline;
  if(baseline.errors||baseline.winRate<(sealed?.75:.15)||baseline.winRate>(sealed?.9:.3))failures.push({floor,mode:'STANDARD',sealed,winRate:baseline.winRate});
  if(floor%5===0){
   row.milestone??={};const standard=assess(combatProfile(baseline),1024),range=Rules.reductionRange(floor),target=Math.max(0,standard.winRate-(range[0]+range[1])/20000);
   const hard=searchCombatProfile(assess,combatProfile(baseline),target,{trials:1024,seed:floor*73+Number(sealed),tolerance:.007});
   row.standard[key+'Measurement']=standard;row.milestone[key]=combatProfile(hard);row.milestone[key+'Measurement']=hard;row.milestone[key+'Reduction']=standard.winRate-hard.winRate;
   if(hard.errors||row.milestone[key+'Reduction']<range[0]/10000||row.milestone[key+'Reduction']>range[1]/10000)failures.push({floor,mode:'MILESTONE',sealed,reduction:row.milestone[key+'Reduction']});
  }
 }
 rows.push(row);console.log(JSON.stringify({floor,standard:[row.standard.unsealedMeasurement.winRate,row.standard.sealedMeasurement.winRate],reduction:row.milestone?[row.milestone.unsealedReduction,row.milestone.sealedReduction]:undefined}));
 const path=`docs/verification/campaign-calibration-${from}-${to}.json`,tmp=path+`.tmp-${process.pid}`;await writeFile(tmp,JSON.stringify({date:new Date().toISOString(),masterDataDigest:MASTER_PROVENANCE.masterDataDigest,sources:sources.map(({data,...s})=>s),growthWeights:Reachable.rules.auditGrowthWeights,trainingSeed:42,rows,failures,evaluations},null,2)+'\n');await rename(tmp,path);
}
console.log(JSON.stringify({floors:rows.length,failures,evaluations}));if(failures.length)process.exitCode=1;
