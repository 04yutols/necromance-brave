import {fileURLToPath} from 'node:url';
if(!process.env.QUALITY_AUDIT_DIR)throw new Error('Set QUALITY_AUDIT_DIR to a new evidence directory');
import {writeFile} from 'node:fs/promises';
const base=fileURLToPath(new URL('../../../../',import.meta.url)).slice(0,-1);
const {callCardinalTool}=await import(base+'/packages/cardinal-mcp/dist/index.js');
const results=[];
for(const floor of [1,5,10]){const r=await callCardinalTool('cardinal_audit_combat_simulation',{floor,trials:1000,masterSeed:42});results.push(r);console.log(JSON.stringify({floor,unsealed:r.winRateGimmickUnsealed,sealed:r.winRateGimmickSealed,errors:r.errors,passed:r.balancePassed}));}
await writeFile(process.env.QUALITY_AUDIT_DIR+'/balance-sample.json',JSON.stringify({scope:'MCP_REFERENCE_PARTY_NOT_HUMAN_STRATEGY_COMPARISON',seed:42,trialsPerScenario:1000,totalBattles:6000,results},null,2)+'\n');
