import {writeFile} from 'node:fs/promises';
import {CardinalMonsterAndSoulGenerator as G,SeededPRNG,canonicalJson} from '../packages/cardinal-engine/dist/index.js';
import {CombatSession,CombatPresentationJournal} from '../packages/core-runtime/dist/index.js';
import {MonteCarloCTBSimulator as Sim} from '../packages/cardinal-mcp/dist/index.js';
let observedEvents=0,replays=0;const errors=[];
for(let n=0;n<1000;n++)try{
 const floor=n%100+1,seed=9000+n,party=Sim.expectedParty(floor),enemy=G.generateFloorEcosystem(floor,seed).monsters[n%8],a=new CombatSession(structuredClone(party),enemy,0,new SeededPRNG(seed)),b=CombatSession.restore(a.snapshot()),j=new CombatPresentationJournal(b.events);
 let operations=0;while(!a.finished&&!b.finished&&operations++<10000){a.step();j.begin(b);b.step();const visual=j.finish();if(visual)observedEvents+=visual.events.length;}
 if(canonicalJson(a.snapshot())!==canonicalJson(b.snapshot()))throw new Error('Observer changed combat outcome or RNG');if(!a.finished)throw new Error('Battle did not terminate');if(b.events.takeDeliveryErrors().length)throw new Error('Observer delivery error');j.dispose();replays++;
}catch(e){errors.push({trial:n,error:String(e)});}
const report={trials:1000,replays,observedEvents,errors,passed:!errors.length&&replays===1000,acceptance:'OBSERVATION_DOES_NOT_CHANGE_DAMAGE_CTB_RNG_OR_TERMINATION'};await writeFile('docs/verification/live-battle-runtime-audit.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
