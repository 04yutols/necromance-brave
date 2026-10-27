import {CardinalReachableCombatRules as Rules,SeededPRNG} from '../../packages/cardinal-engine/dist/index.js';
import {CombatSession,BossBattleCompiler} from '../../packages/core-runtime/dist/index.js';
export function assessReachableScenario(cp,sealed,profile,trials=512,seed=42,{abortOnError=false,actionBudget=10000}={}){
 let wins=0,oneShots=0,errors=0,counts=0,actualTrials=0;
 for(let i=0;i<trials;i++)try{
  actualTrials++;
  const session=new CombatSession(structuredClone(sealed?cp.party:(cp.unsealedParty??cp.party)),cp.definition,sealed?2:0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,cp.floor,i)));
  session.enemy.definition=BossBattleCompiler.compile(Rules.apply(cp.definition,sealed,profile),sealed?2:0);
  session.party.forEach((a,i)=>a.waitCount=Math.max((sealed?cp.party:cp.unsealedParty)[i].waitCount,profile.openingPartyWaitCounts??0));
  const damage=session.status.damage.bind(session.status);let statusOneShot=false;
  session.status.damage=(actor,amount)=>{if(actor.role!=='ENEMY'&&(Math.floor(amount*(actor.enhancedCurse&&actor.ailments.AIL_06_CURSE?1.15:1)))>=actor.maxHp)statusOneShot=true;damage(actor,amount);};
  while(!session.finished){if(session.actions>actionBudget)throw new Error('Calibration action budget exceeded');session.step();}wins+=Number(session.won);counts+=session.timeline.count;oneShots+=Number(session.oneShotRiskDetected||statusOneShot);
 }catch{errors++;if(abortOnError)break;}
 return{...profile,trials,actualTrials,wins,winRate:wins/trials,oneShots,errors,averageCounts:counts/trials};
}
