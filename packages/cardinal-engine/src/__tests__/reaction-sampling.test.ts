import test from 'node:test';
import assert from 'node:assert/strict';
import {CardinalEnemyCastTransitions,CardinalEnemySkillPresentation,ENEMY_SKILL_FAMILIES,enemySkillStudyRecipes} from '../index.js';

test('scalar reaction paths retain recipe drift checks after earlier successful use',()=>{
 const transitions=new CardinalEnemyCastTransitions(),skills=new CardinalEnemySkillPresentation();
 const input={width:384,height:320,source:[270,140] as [number,number],targets:[],protectedRects:[]};
 for(const family of ENEMY_SKILL_FAMILIES)for(const skill of enemySkillStudyRecipes(76544,family,'DARK')){
  const transition=transitions.recipe(skill.cast,'HOLD'),copy=structuredClone(transition);transitions.sample(transition,0);assert.deepEqual(transition,copy);
  for(const change of [(r:typeof transition)=>{r.duration++;},(r:typeof transition)=>{r.libraryDigest+='invalid';},(r:typeof transition)=>{r.cast.body.tone++;},(r:typeof transition)=>{r.cast.impacts[0]++;}]){
   const bad=structuredClone(transition);transitions.sample(bad,0);change(bad);
   assert.throws(()=>transitions.sample(bad,0));assert.throws(()=>transitions.renderFrame(bad,0));assert.throws(()=>skills.renderReactionFrame(skill,bad,0));assert.throws(()=>skills.renderReactionEffects(skill,bad,0,input));
  }
  for(const time of [-1,.5,NaN,Infinity]){assert.throws(()=>transitions.sample(transition,time));assert.throws(()=>skills.renderReactionFrame(skill,transition,time));assert.throws(()=>skills.renderReactionEffects(skill,transition,time,input));}
  assert.throws(()=>transitions.sample(transition,0,null as unknown as boolean));assert.throws(()=>skills.renderReactionFrame(skill,transition,0,null as unknown as boolean));
 }
});
