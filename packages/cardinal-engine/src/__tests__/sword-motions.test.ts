import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalSwordStudy,CardinalSkillVfx,SWORD_MOTIONS,VFX_FAMILIES,type StudioCatalog,type SwordRig} from '../index.js';
const catalog:StudioCatalog=JSON.parse(readFileSync(new URL('../../../ui-client/public/pixel-studio/catalog.json',import.meta.url),'utf8'));
const rig:SwordRig=JSON.parse(readFileSync(new URL('../../../ui-client/public/pixel-studio/sword/combat-rig.json',import.meta.url),'utf8'));
const input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'} as const;
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex'),distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test('three authored motion templates keep connected arms, planted contact feet and smooth native movement',()=>{
 const poses=[];
 for(const motion of SWORD_MOTIONS.filter(m=>m!=='REFERENCE'))for(const enemy of ['SLIME','WOLF','GOLEM']){
  const study=new CardinalSwordStudy(catalog,rig,motion),r=study.recipe({...input,enemy,enemyId:`studio/${enemy}`});let previous;
  for(let t=0;t<=760;t++){
   const g=study.sample(r,t);assert.ok(Math.abs(distance(g.shoulder,g.elbow)-17)<.02);assert.ok(Math.abs(distance(g.elbow,g.hand)-18)<.02);assert.deepEqual(g.rearFoot,[75,208]);assert.ok(g.frontFoot[1]<=208);assert.ok(g.tip[1]<=206.5);
   if(t>=320&&t<=450)assert.deepEqual(g.frontFoot,study.sample(r,320).frontFoot);
   if(previous){assert.ok(distance(g.hand,previous.hand)<2.5);assert.ok(distance(g.head,previous.head)<.5);assert.ok(distance(g.tip,previous.tip)<8.5);}previous=g;
  }
  assert.equal(hash(study.renderActor(r,0)),hash(study.renderActor(r,760)));assert.equal(hash(study.renderActor(r,320)),hash(study.renderActor(r,367)));
  for(const t of [0,145,248,280,296,320,367,409,450,535,690]){const pixels=study.renderActor(r,t);for(let n=0;n<256*224;n++){const a=pixels[n*4+3];assert.ok(a===0||a===255);if(n%256===0||n%256===255||n<256||n>=256*223)assert.equal(a,0);}}
  if(enemy==='WOLF')poses.push(hash(study.renderActor(r,248)));
 }
 assert.equal(new Set(poses).size,3);
});

test('every motion and elemental timing has one exact contact boundary against each enemy silhouette',()=>{
 for(const motion of SWORD_MOTIONS)for(const enemy of ['SLIME','WOLF','GOLEM'])for(const family of VFX_FAMILIES){
  const study=new CardinalSwordStudy(catalog,rig,motion),s=study.recipe({...input,enemy,enemyId:`studio/${enemy}`}),vfx=new CardinalSkillVfx(study),r=vfx.recipe(s,family),frame=vfx.renderFrame(r,r.impactAt),body=catalog.enemies[enemy].poses.IDLE;
  assert.ok(vfx.baseTime(r,r.impactAt-1)<320);assert.equal(vfx.baseTime(r,r.impactAt),320);assert.ok(vfx.baseTime(r,r.duration-1)<760);assert.equal(vfx.baseTime(r,r.duration),760);
  const x=frame.contact[0]-frame.enemyOffset[0]-body.x,y=frame.contact[1]-body.y;assert.equal(catalog.enemies[enemy].palette[body.pixels[y*body.width+x]][3],255);
  assert.equal(hash(vfx.renderFrame(r,r.duration+320).pixels),hash(vfx.renderFrame(r,0).pixels));assert.deepEqual(frame.enemyOffset,study.renderFrame(s,0).enemyOffset);
 }
});

test('motion identity and curve digest survive seeking and reject cross-template replay',()=>{
 const reference=new CardinalSwordStudy(catalog,rig),study=new CardinalSwordStudy(catalog,rig,'OVERHEAD'),r=study.recipe(input);assert.equal(reference.recipe(input).motion,undefined);assert.equal(r.motion?.style,'OVERHEAD');
 assert.throws(()=>reference.sample(r,320),/match/);assert.throws(()=>study.sample({...r,motion:{...r.motion!,digest:'changed'}},320),/match/);
 const vfx=new CardinalSkillVfx(study),recipe=vfx.recipe(r,'FIRE'),first=hash(vfx.renderFrame(recipe,recipe.impactAt).pixels);vfx.renderFrame(recipe,0);vfx.renderFrame(recipe,recipe.duration);assert.equal(hash(vfx.renderFrame(JSON.parse(JSON.stringify(recipe)),recipe.impactAt).pixels),first);
});
