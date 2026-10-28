import {createWorldSave,WorldRuntime,validateWorldSave} from '@necromance/core-runtime';
import {CardinalWorldRules,sha256,canonicalJson} from '@necromance/cardinal-engine';

/** Starts from normal initial assets and advances the real scheduler and expedition driver. */
export async function auditWorldSimulation(accountId:number,cpuParties=4,ticks=100){
  if(!Number.isSafeInteger(accountId)||accountId<0||!Number.isSafeInteger(ticks)||ticks<1||ticks>1000)throw new Error('Invalid world audit input');
  CardinalWorldRules.assertPopulation(cpuParties);
  const runtime=new WorldRuntime(createWorldSave(accountId,{cpuParties,worldId:`AUDIT_${accountId}`})),start=performance.now();
  let errors=0,failure:string|undefined;
  try{await runtime.advanceTicks(ticks);validateWorldSave(runtime.snapshot(),true);}catch(error){errors++;failure=error instanceof Error?error.message:String(error);}
  const save=runtime.snapshot();
  return{schemaVersion:'1.0.0',mode:'LIVE_WORLD_SCHEDULER_AND_NORMAL_CPU_PROGRESSION',liveSimulation:true,accountId,masterSeed:save.world.seed,rulesDigest:CardinalWorldRules.digest,masterDataDigest:save.world.masterDataDigest,cpuParties,requestedTicks:ticks,completedTick:runtime.tick,errors,failure,passed:errors===0&&runtime.tick===ticks,stateDigest:sha256(canonicalJson(save)),elapsedMs:performance.now()-start,
    parties:Object.values(save.parties).map(p=>({partyId:p.id,controller:p.controller,floor:p.profile.currentActiveFloor,level:p.profile.playerLevel,accepted:Object.keys(p.quests.instances).length,claimed:Object.values(p.quests.instances).filter(q=>q.status==='CLAIMED').length,observedWins:Object.values(p.knowledge.monsterObservations).reduce((n,o)=>n+o.wins,0),inCombat:!!p.run.combatSnapshot})),
    firstClears:Object.entries(save.world.bosses).filter(([,b])=>b.state==='DEFEATED').map(([floor,b])=>({floor:Number(floor),partyId:b.partyId,tick:b.defeatedAt})),
    scope:'HEADLESS_LOCAL_RUNTIME_NOT_MOBILE_PERFORMANCE_OR_FULL_CAMPAIGN_CERTIFICATION'};
}
