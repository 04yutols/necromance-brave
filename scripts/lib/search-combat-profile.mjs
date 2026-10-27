import {SeededPRNG} from '../../packages/cardinal-engine/dist/index.js';
export const combatProfile=r=>({openingPartyWaitCounts:r.openingPartyWaitCounts??0,damageBps:r.damageBps,waitBps:r.waitBps,frontPressureWeight:r.frontPressureWeight??0,gimmickWeightBps:r.gimmickWeightBps??10000,frontPressureDamageBps:r.frontPressureDamageBps??6000});
/** Search authored move coefficients; assessment never changes the live party's assets or stats. */
export function searchCombatProfile(assess,initial,target,{trials=512,seed=42,tolerance=.018}={}){
 const score=r=>Math.abs(r.winRate-target)+(r.errors?10:0),base=combatProfile(initial),clamp=(v,lo=1,hi=1000000)=>Math.max(lo,Math.min(hi,Math.round(v)));
 function fit(p,n=128,range=4){
  let low=clamp(p.damageBps/range),high=clamp(p.damageBps*range),best=assess(p,n);
  for(let i=0;i<18&&low<=high;i++){
   const damageBps=Math.round((low+high)/2),r=assess({...p,damageBps},n);if(score(r)<score(best))best=r;
   if(score(best)<.006)break;if(r.winRate>target)low=damageBps+1;else high=damageBps-1;
  }return best;
 }
 let best=assess(base,trials);
 if(score(best)>tolerance){
  const candidates=[];for(const factor of [1,.7,1.4,.3,3,.1,10]){
   const r=fit({...base,waitBps:clamp(base.waitBps*factor)});candidates.push(r);if(score(r)<.008)break;
  }
  for(const r of candidates.sort((a,b)=>score(a)-score(b)).slice(0,3)){const measured=assess(combatProfile(r),trials);if(score(measured)<score(best))best=measured;}
  const refined=fit(combatProfile(best),trials,1.5);if(score(refined)<score(best))best=refined;
 }
 if(score(best)>tolerance){
  for(const openingPartyWaitCounts of [0,1,2,3,4]){
   const r=fit({...combatProfile(best),openingPartyWaitCounts},128,8),measured=assess(combatProfile(r),trials);if(score(measured)<score(best))best=measured;if(score(best)<tolerance)break;
  }
 }
 if(score(best)>tolerance){
  const rng=new SeededPRNG(seed),candidates=[],log=(lo,hi)=>Math.exp(Math.log(lo)+rng.nextFloat()*Math.log(hi/lo));
  for(let i=0;i<240;i++)candidates.push(assess({openingPartyWaitCounts:i%5,damageBps:clamp(base.damageBps*log(.04,8)),waitBps:clamp(base.waitBps*log(.04,8)),frontPressureWeight:i%3===0?0:rng.nextInt(1,1000),gimmickWeightBps:clamp(log(100,1000000),100),frontPressureDamageBps:rng.nextInt(2000,20000)},64));
  for(const r of candidates.sort((a,b)=>score(a)-score(b)).slice(0,16)){const measured=assess(combatProfile(r),trials);if(score(measured)<score(best))best=measured;}
  for(let pass=0;pass<3&&score(best)>tolerance;pass++){
   const p=combatProfile(best),near=[];
   for(let i=0;i<60;i++){const mult=()=>1+(rng.nextFloat()*2-1)*(pass===0?.3:.12);near.push(assess({...p,damageBps:clamp(p.damageBps*mult()),waitBps:clamp(p.waitBps*mult()),frontPressureWeight:clamp(p.frontPressureWeight*mult(),0,1000),gimmickWeightBps:clamp(p.gimmickWeightBps*mult(),100),frontPressureDamageBps:clamp(p.frontPressureDamageBps*mult(),1,20000)},96));}
   for(const r of near.sort((a,b)=>score(a)-score(b)).slice(0,6)){const measured=assess(combatProfile(r),trials);if(score(measured)<score(best))best=measured;}
  }
 }
 const refined=fit(combatProfile(best),trials,1.25);if(score(refined)<score(best))best=refined;
 return best;
}
