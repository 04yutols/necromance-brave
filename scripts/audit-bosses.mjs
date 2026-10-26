import{writeFile}from'node:fs/promises';
import{CardinalBossRules as R,CardinalMonsterAndSoulGenerator as G,SeededPRNG,MASTER_PROVENANCE}from'../packages/cardinal-engine/dist/index.js';
import{CombatSession}from'../packages/core-runtime/dist/index.js';
import{MonteCarloCTBSimulator}from'../packages/cardinal-mcp/dist/index.js';
import{requireMasterIntegrity}from'./lib/require-master-integrity.mjs';
requireMasterIntegrity();const rows=[],errors=[];let restored=0;
for(let floor=1;floor<=10;floor++)for(let trial=0;trial<100;trial++){try{const s=new CombatSession(MonteCarloCTBSimulator.expectedParty(floor),G.generateFloorEcosystem(floor,42).monsters[7],trial%2?2:0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(2026,floor,trial)));for(let i=0;i<3&&!s.finished;i++)s.step();const other=CombatSession.restore(structuredClone(s.snapshot())),a=s.run(),b=other.run();if(JSON.stringify(a)!==JSON.stringify(b)||JSON.stringify(s.party)!==JSON.stringify(other.party))throw new Error('Boss replay diverged');restored++;rows.push({floor,trial,sealed:!!(trial%2),won:a.won});}catch(error){errors.push({floor,trial,error:String(error)});}}
const report={date:'2026-10-26',bossRulesetVersion:R.version,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,trials:1000,restoredReplays:restored,errors,passed:errors.length===0&&restored===1000,rows};await writeFile('docs/verification/spec06-boss-replays.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({trials:1000,restored,errors:errors.length,passed:report.passed}));if(!report.passed)process.exitCode=1;
