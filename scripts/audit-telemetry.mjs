import{writeFile}from'node:fs/promises';
import{CardinalMonsterAndSoulGenerator as G,CardinalTelemetryRules as R,MASTER_PROVENANCE,SeededPRNG}from'../packages/cardinal-engine/dist/index.js';
import{GameRuntime,createGameSave,CombatSession,TelemetryRuntime}from'../packages/core-runtime/dist/index.js';
import{MonteCarloCTBSimulator}from'../packages/cardinal-mcp/dist/index.js';
import{requireMasterIntegrity}from'./lib/require-master-integrity.mjs';
requireMasterIntegrity();const errors=[],rows=[],seen=new Set();let replays=0;
for(let floor=1;floor<=100;floor++)for(let trial=0;trial<10;trial++){
 try{
  const save=createGameSave(900+trial);save.profile.currentActiveFloor=floor;save.run.activeSpotId='SPOT_02_FIELD';save.run.combatSerial=1;
  const party=MonteCarloCTBSimulator.expectedParty(floor);save.inventory.player=party[0];save.profile.playerLevel=party[0].level;save.profile.playerBaseStats={...party[0].stats};save.inventory.allies.forEach((a,i)=>a.actor=party[i+1]);
  const a=new GameRuntime(save);a.combat=new CombatSession(party,G.generateFloorEcosystem(floor,42).monsters[trial%2?4:0],0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(2026,floor,trial)),a.events);
  for(let i=0;i<3&&!a.combat.finished;i++)a.combat.step();await a.persist();
  const b=new GameRuntime(structuredClone(a.save)),ra=a.combat.run(),rb=b.combat.run();if(JSON.stringify(ra)!==JSON.stringify(rb)||JSON.stringify(a.combat.party)!==JSON.stringify(b.combat.party))throw new Error('Telemetry replay changed combat');
  TelemetryRuntime.syncCombat(a.save,a.combat);TelemetryRuntime.syncCombat(b.save,b.combat);if(JSON.stringify(a.save.profile.combatTelemetry)!==JSON.stringify(b.save.profile.combatTelemetry))throw new Error('Telemetry totals diverged');
  const before=JSON.stringify(a.save.profile);for(let i=0;i<3;i++){a.events.emit('ON_PARRY_SUCCESS',{actorId:'PLAYER'});a.events.emit('ON_ENEMY_DEFEATED',{won:true});TelemetryRuntime.syncCombat(a.save,a.combat);}if(JSON.stringify(a.save.profile)!==before)throw new Error('Replayed events increased progression');
  Object.keys(a.save.profile.combatTelemetry).forEach(k=>seen.add(k));replays++;rows.push({floor,trial,won:ra.won,counts:a.save.profile.combatTelemetry});
 }catch(error){errors.push({floor,trial,error:String(error)});}
}
const report={date:'2026-10-26',telemetryRulesetVersion:R.version,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,trials:1000,restoredReplays:replays,eventResendsPerReplay:6,observedCounterTypes:[...seen].sort(),acceptance:'DETERMINISTIC_REPLAY_AND_IDEMPOTENT_COUNTS_NOT_MIRROR_TRIAL_GAMEPLAY',errors,passed:errors.length===0&&replays===1000,rows};
await writeFile('docs/verification/spec08-telemetry-audit.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({trials:1000,replays,errors:errors.length,passed:report.passed}));if(!report.passed)process.exitCode=1;
