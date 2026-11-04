import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalCombatPresentation,studioEnemyFaceAnchor,studioEnemyReadabilityBrief,type StudioCatalog,type SwordRig} from '../index.js';
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),director=new CardinalCombatPresentation(catalog,rig);

test('reviewed studio faces follow actual opaque pixels through recoil and squash',()=>{
 for(const enemy of ['SLIME','WOLF','GOLEM'])for(const skill of ['FIRE_SWEEP','THUNDER_THRUST','HEAVY_CLEAVE'] as const){
  const recipe=director.recipe({seed:7,actor:'PLAYER',weapon:'SWORD_1H',enemy,subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:`studio/${enemy}`},skill);
  const home=studioEnemyFaceAnchor(enemy)!;
  for(const time of [0,recipe.impactAt,recipe.impactAt+recipe.stop+42,recipe.impactAt+recipe.stop+90,recipe.duration]){
   const frame=director.renderFrame(recipe,time),face=frame.enemyFace!;
   assert.ok(face,`${enemy}/${skill}/${time}`);
   const x=Math.round(face[0]),y=Math.round(face[1]);
   assert.equal(frame.layers.enemy[(y*384+x)*4+3],255,`${enemy} face must remain inside the painted head`);
   if(time===0||time===recipe.duration)assert.deepEqual(face,[frame.enemyOffset[0]+home[0],32+home[1]]);
  }
 }
 const point=studioEnemyFaceAnchor('WOLF')!;point[0]=0;assert.equal(studioEnemyFaceAnchor('WOLF')![0],103);
 assert.equal(studioEnemyFaceAnchor('toString'),undefined);assert.equal(studioEnemyFaceAnchor('SKEL_UNKNOWN'),undefined);
 assert.equal(studioEnemyReadabilityBrief().version,'studio-enemy-face-1');
});

test('adding landmarks preserves all 63 recorded native frames and original recipes',()=>{
 const baseline=read('../../../../docs/design/battle-edge-quality/native-before.json');
 assert.equal(baseline.length,63);
 for(const row of baseline){assert.deepEqual(director.recipe(row.recipe.scene,row.recipe.skill,row.recipe.tier),row.recipe);assert.equal(createHash('sha256').update(director.renderFrame(row.recipe,row.time).pixels).digest('hex'),row.sha256);}
});
