import test from 'node:test';
import assert from 'node:assert/strict';
import {CardinalFloorQuestGenerator as Q,CardinalFloorScaler as Scale,validateNarrative} from '../index.js';
test('all hundred floors have deterministic connected campaign chapters with canonical rewards and governed narrative',()=>{
 Q.validate();let total=0;
 for(let floor=1;floor<=100;floor++)for(const seed of [42,731,9209]){
  const defs=Q.generate(floor,seed),expected=floor%25===0?20:floor%5===0?16:12;
  assert.equal(defs.length,expected);assert.deepEqual(defs,Q.generate(floor,seed));assert.equal(new Set(defs.map(q=>q.id)).size,expected);
  const earlier=new Set<string>();for(const [i,q]of defs.entries()){assert.equal(q.floor,floor);if(q.prerequisite)assert.ok(earlier.has(q.prerequisite));earlier.add(q.id);assert.equal(q.reward.col,Math.floor(Scale.getBaseCol(floor)*Q.rules.rewardColMultipliers[i]));assert.ok(q.objectives.length);}
  assert.equal(validateNarrative(floor,defs.map(q=>q.title+'\n'+q.briefing+'\n'+q.completion).join('\n')).valid,true);
  if(seed===42)total+=defs.length;
 }
 assert.equal(total,1296);const plan=Q.durationPlan();assert.ok(plan.plannedHours[0]>=300&&plan.plannedHours[1]<=400);assert.equal(plan.scope,'DESIGN_BUDGET_NOT_MEASURED_PLAY_TIME');assert.equal(plan.floors.filter(f=>f.kind==='CHAPTER').length,4);
});
test('campaign routes expose every objective and field species alternate without changing legacy routes',async()=>{
 const {CardinalDungeonDAGGenerator:D,CardinalEncounterRules:E,SPOTS}=await import('../index.js');
 for(const seed of [42,731,9209])for(let floor=1;floor<=100;floor++){
  const field=D.generate(floor,SPOTS[1],seed,true),lab=D.generate(floor,SPOTS[5],seed,true),all=SPOTS.slice(1).flatMap(s=>D.generate(floor,s,seed,true).flat());
  assert.ok(field.flat().some(n=>!n.terminal&&n.type==='NODE_02_ELITE'));assert.ok(lab.flat().some(n=>!n.terminal&&n.type==='NODE_02_ELITE'));
  for(const type of ['NODE_05_SAFE_CAMP','NODE_06_VIP_RESCUE','NODE_08_MONOLITH'])assert.ok(all.some(n=>!n.terminal&&n.type===type));
  const n=field[0][0];assert.notEqual(E.normalSpeciesSlot(floor,SPOTS[1],n,seed,0),E.normalSpeciesSlot(floor,SPOTS[1],n,seed,1));assert.equal(E.normalSpeciesSlot(floor,SPOTS[3],n,seed,0),2);assert.equal(E.normalSpeciesSlot(floor,SPOTS[5],n,seed,0),3);
  for(const node of D.generate(floor,SPOTS[1],seed).flat())assert.ok(D.matches(node,floor,SPOTS[1],seed,true));
 }
});
