import {createWorldSave,GameRuntime,PartyDomainContext} from '../../packages/core-runtime/dist/index.js';
import {CardinalPartyQuestGenerator,canonicalJson,sha256,CardinalWorldRules as Rules} from '../../packages/cardinal-engine/dist/index.js';
export function auditWorldOperations(trials=1000){
let errors=0,wins=0,operations=0;const failures=[];const begin=performance.now();
for(let trial=0;trial<trials;trial++)try{
 const s=createWorldSave(42,{cpuParties:1,worldId:'operation-audit'}),p=s.parties.P0000,f=p.floors[1];f.milestoneFlags=256;f.bossRoomState=1;
 const defs=CardinalPartyQuestGenerator.generate(1,s.world.seed).filter(q=>q.requiredForDeparture);f.questClaims=defs.map(q=>q.id);
 for(const d of defs)p.quests.instances[d.id]={id:sha256(canonicalJson([s.world.id,p.id,d.id,d.version])),definition:d,acceptedAtMs:0,baselines:{},status:'CLAIMED'};
 const ctx=new PartyDomainContext(s,p),g=new GameRuntime(ctx.save,undefined,{bossCleared:()=>false,bossSealed:()=>trial%2===0});g.random.restoreState(Rules.seedFor(s.world.seed,'DRIVER_AUDIT',trial));g.startBoss();
 let n=0;while(g.combat){if(++n>10000)throw Error('Operation budget exceeded');const combat=g.combat;g.advanceOperation(undefined,true);if(!g.combat&&combat.won)wins++;}operations+=n;
}catch(e){errors++;if(failures.length<3)failures.push(String(e));}
return {scope:'ONE_OPERATION_CTB_DRIVER_SYNTHETIC_DOOR_NOT_REACHABLE_GROWTH',trials,sealedTrials:Math.ceil(trials/2),unsealedTrials:Math.floor(trials/2),errors,wins,operations,elapsedMs:Math.round(performance.now()-begin),failures};
}
