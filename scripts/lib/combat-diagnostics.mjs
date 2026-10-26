export function combatDiagnostics(session,policy='AUTO'){
 const initialPotions=session.party.reduce((n,a)=>n+a.potions.hp+a.potions.cleanse,0),base=session.status.damage.bind(session.status),recent=[],frozen=new Map();let maxBurstRatio20c=0,maxFreezeCounts=0,steps=0;
 session.status.damage=(actor,amount)=>{const before=actor.hp;base(actor,amount);if(actor.role!=='ENEMY'&&actor.hp<before){recent.push({id:actor.id,count:session.timeline.count,loss:(before-actor.hp)/actor.maxHp});while(recent.length&&recent[0].count<session.timeline.count-20)recent.shift();maxBurstRatio20c=Math.max(maxBurstRatio20c,recent.filter(r=>r.id===actor.id).reduce((n,r)=>n+r.loss,0));}};
 while(!session.finished){
  if(++steps>12000)throw new Error('Diagnostic combat exceeded action budget');
  const before=session.timeline.count,remaining=new Map(session.party.map(a=>[a.id,a.ailments.AIL_05_FREEZE?.remaining??0]));
  const player=session.party.find(a=>a.role==='PLAYER');
  if(policy==='COUNTERS'&&(session.canPlayerParry||session.pauseAtCounterWindow()))session.execute(player,{kind:'PARRY'});else session.step();
  if(policy==='COUNTERS')for(let chain=0;!session.finished&&chain<3;chain++){const outgoing=session.party.find(a=>a.hp>0&&session.formation.isFront(a)&&a.activePostDelay>0);if(!outgoing||!session.switch(outgoing))break;}
  for(const a of session.party){const value=(remaining.get(a.id)??0)>0?(frozen.get(a.id)??0)+Math.min(session.timeline.count-before,remaining.get(a.id)):0;frozen.set(a.id,value);maxFreezeCounts=Math.max(maxFreezeCounts,value);}
 }
 return{won:session.won,actions:session.actions,counts:session.timeline.count,parries:session.parries,switches:session.switchCount,oneShot:session.oneShotRiskDetected,knockouts:session.party.filter(a=>a.hp<=0).length,potionsUsed:initialPotions-session.party.reduce((n,a)=>n+a.potions.hp+a.potions.cleanse,0),maxBurstRatio20c,maxFreezeCounts};
}
