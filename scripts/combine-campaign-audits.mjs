import{readFile,writeFile}from'node:fs/promises';
const reports=await Promise.all([[1,25],[26,50],[51,75],[76,100]].map(async([from,to])=>JSON.parse(await readFile(`docs/verification/campaign-combat-${from}-${to}.json`))));
const first=reports[0],rows=reports.flatMap(r=>r.rows).sort((a,b)=>a.floor-b.floor||a.seed-b.seed);
if(rows.length!==200||new Set(rows.map(r=>`${r.floor}/${r.seed}`)).size!==200||reports.some(r=>r.masterDataDigest!==first.masterDataDigest||r.referenceSourceSha256!==first.referenceSourceSha256||r.trialsPerPartyScenario!==first.trialsPerPartyScenario||JSON.stringify(r.sources)!==JSON.stringify(first.sources)||JSON.stringify(r.growthWeightRules)!==JSON.stringify(first.growthWeightRules)))throw new Error('Incomplete or mixed campaign audit chunks');
for(let floor=1;floor<=100;floor++)for(const seed of[42,2026])if(!rows.some(r=>r.floor===floor&&r.seed===seed))throw new Error('Missing campaign scenario');
let finalRows=rows,confirmations=[];
if(process.env.CAMPAIGN_CONFIRM_MILESTONES==='1'){
 confirmations=await Promise.all([[1,25],[26,50],[51,75],[76,100]].map(async([from,to])=>JSON.parse(await readFile(`docs/verification/campaign-combat-milestones-${from}-${to}.json`))));
 const extra=confirmations.flatMap(r=>r.rows);
 if(extra.length!==40||new Set(extra.map(r=>`${r.floor}/${r.seed}`)).size!==40||extra.some(r=>r.floor%5!==0)||confirmations.some(r=>r.masterDataDigest!==first.masterDataDigest||r.referenceSourceSha256!==first.referenceSourceSha256||r.trialsPerPartyScenario!==4000||JSON.stringify(r.sources)!==JSON.stringify(first.sources)))throw new Error('Invalid milestone confirmation');
 for(let floor=5;floor<=100;floor+=5)for(const seed of[42,2026])if(!extra.some(r=>r.floor===floor&&r.seed===seed))throw new Error('Missing milestone confirmation scenario');
 finalRows=rows.map(r=>({...r,trialsPerPartyScenario:1000,...(r.floor%5===0?{...extra.find(e=>e.floor===r.floor&&e.seed===r.seed),trialsPerPartyScenario:4000}:{} )}));
}
const actualExecutedBattles=[...reports,...confirmations].reduce((n,r)=>n+r.totalBattles,0);
const totalBattles=finalRows.reduce((n,r)=>n+(r.trialsPerPartyScenario??first.trialsPerPartyScenario)*2*3*(r.floor%5===0?2:1),0);
const result={...first,date:new Date().toISOString(),trialsPerPartyScenario:confirmations.length?{normal:1000,milestone:4000}:first.trialsPerPartyScenario,totalBattles,actualExecutedBattles,initialScreening:{totalBattles:reports.reduce((n,r)=>n+r.totalBattles,0),passed:rows.every(r=>r.passed),failed:rows.filter(r=>!r.passed).map(({floor,seed,reduction})=>({floor,seed,reduction}))},confirmationPolicy:confirmations.length?'ALL_20_MILESTONES_HIGHER_SAMPLE_WITHOUT_RETUNING':'NONE',passed:finalRows.every(r=>r.passed),rows:finalRows};
await writeFile('docs/verification/campaign-combat-weighted.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({totalBattles:result.totalBattles,actualExecutedBattles:result.actualExecutedBattles,passed:result.passed,failed:finalRows.filter(r=>!r.passed).map(({floor,seed})=>({floor,seed})),initialFailed:result.initialScreening.failed}));if(!result.passed)process.exitCode=1;
