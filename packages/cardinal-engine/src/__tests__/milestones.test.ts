import test from 'node:test';import assert from 'node:assert/strict';
import { CardinalDungeonDAGGenerator as D, CardinalQuestAndTrialGenerator as Q, SPOTS } from '../index.js';
test('all floors across five seeds contain the required two monoliths and immutable deterministic routes',()=>{
 for(const seed of[0,42,2026,919,9999])for(let floor=1;floor<=100;floor++){
  const nodes=SPOTS.slice(1).flatMap(s=>D.generate(floor,s,seed).flat());assert.ok(nodes.filter(n=>n.type==='NODE_08_MONOLITH').length>=Q.rules.standardMilestones[6].requiredMonoliths!);
  const route=D.generate(floor,'SPOT_02_FIELD',seed),copy=structuredClone(route);route[0][0].progress=-1;assert.deepEqual(D.generate(floor,'SPOT_02_FIELD',seed),copy);
 }
});
test('monolith repairs only change the missing locations and retain matching legacy checkpoints',()=>{
 for(const floor of[35,66])for(const spot of SPOTS.slice(1)){const old=D.legacyGenerate(floor,spot,42).flat(),next=D.generate(floor,spot,42).flat();for(let i=0;i<old.length;i++){assert.equal(old[i].id,next[i].id);assert.deepEqual(old[i].nextIds,next[i].nextIds);assert.equal(D.matches(old[i],floor,spot,42),true);if(old[i].type!==next[i].type)assert.equal(next[i].type,'NODE_08_MONOLITH');}}
});
