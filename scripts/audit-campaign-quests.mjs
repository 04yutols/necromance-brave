import{writeFile}from'node:fs/promises';
import{CardinalFloorQuestGenerator as Quests,MASTER_PROVENANCE}from'../packages/cardinal-engine/dist/index.js';
import{callCardinalTool}from'../packages/cardinal-mcp/dist/index.js';
import{requireMasterIntegrity}from'./lib/require-master-integrity.mjs';
requireMasterIntegrity();
const rows=[];
for(let floor=1;floor<=100;floor++){
 const quests=Quests.generate(floor,731),validation=await callCardinalTool('cardinal_validate_narrative_and_script',{floor,narrativeBundle:quests.map(q=>[q.title,q.briefing,q.completion].join('\n')).join('\n')});
 if(!validation.valid)throw new Error(JSON.stringify({floor,validation}));
 rows.push({floor,kind:Quests.floorKind(floor),quests:quests.length,required:quests.filter(q=>q.requiredForBoss).length,validation});
}
const report={date:new Date().toISOString(),masterDataDigest:MASTER_PROVENANCE.masterDataDigest,version:Quests.version,seed:731,passed:true,totalQuests:rows.reduce((n,r)=>n+r.quests,0),requiredQuests:rows.reduce((n,r)=>n+r.required,0),duration:Quests.durationPlan(),rows};
await writeFile('docs/verification/campaign-quest-generation.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,totalQuests:report.totalQuests,requiredQuests:report.requiredQuests}));
