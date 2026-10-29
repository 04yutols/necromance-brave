import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalSwordStudy,CardinalSkillVfx,VFX_FAMILIES,type StudioCatalog,type SwordRig} from '../index.js';
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json');
const input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'} as const;
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex'),distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test('the new sweep crosses the body horizontally with a connected projected blade and stable support',()=>{
 for(const enemy of ['SLIME','WOLF','GOLEM']){
  const study=new CardinalSwordStudy(catalog,rig,'SWEEP'),r=study.recipe({...input,enemy,enemyId:`studio/${enemy}`});let previous,minX=999,maxX=-999,minY=999,maxY=-999;
  for(let time=0;time<=760;time++){
   const g=study.sample(r,time),[a,b,c,d]=g.bladeBasis!,w=rig.weapon,tip=[g.hand[0]+a*(w.tip[0]-w.pivot[0])+c*(w.tip[1]-w.pivot[1]),g.hand[1]+b*(w.tip[0]-w.pivot[0])+d*(w.tip[1]-w.pivot[1])];
   assert.ok(distance(tip,g.tip)<.01);assert.ok(Math.abs(a*d-b*c)>.07);assert.ok(Math.abs(distance(g.shoulder,g.elbow)-17)<.02);assert.ok(Math.abs(distance(g.elbow,g.hand)-18)<.02);assert.deepEqual(g.rearFoot,[75,208]);assert.ok(g.frontFoot[1]<=208);
   if(time>=320&&time<=470)assert.deepEqual(g.frontFoot,study.sample(r,320).frontFoot);
   if(previous){assert.ok(distance(g.hand,previous.hand)<1.6);assert.ok(distance(g.head,previous.head)<.4);assert.ok(distance(g.tip,previous.tip)<6);assert.ok(distance(g.frontFoot,previous.frontFoot)<.5);}previous=g;
   if(time>=248&&time<=320){minX=Math.min(minX,g.tip[0]);maxX=Math.max(maxX,g.tip[0]);minY=Math.min(minY,g.tip[1]);maxY=Math.max(maxY,g.tip[1]);}
  }
  assert.ok(maxX-minX>150);assert.ok(maxY-minY<35);assert.equal(hash(study.renderActor(r,0)),hash(study.renderActor(r,760)));
  assert.ok(study.sample(r,280).bladeScale!<.3);assert.ok(study.sample(r,320).bladeScale!>.95);
 }
});

test('horizontal trails stay flat, all elements align with the silhouette, and seeking preserves the grip and hold',()=>{
 for(const enemy of ['SLIME','WOLF','GOLEM'])for(const family of VFX_FAMILIES)for(const intensity of [1,2,3] as const){
  const study=new CardinalSwordStudy(catalog,rig,'SWEEP'),vfx=new CardinalSkillVfx(study),sword=study.recipe({...input,enemy,enemyId:`studio/${enemy}`}),r=vfx.recipe(sword,family,intensity),hit=r.hits![0],frame=vfx.renderFrame(r,hit.at),body=catalog.enemies[enemy].poses.IDLE;
  const x=frame.contact[0]-frame.enemyOffset[0]-body.x,y=frame.contact[1]-body.y;assert.equal(catalog.enemies[enemy].palette[body.pixels[y*body.width+x]][3],255);assert.ok(vfx.baseTime(r,hit.at-1)<320);assert.equal(vfx.baseTime(r,hit.at),320);
  assert.equal(hash(vfx.renderFrame(r,hit.at+hit.stop-1).actor),hash(frame.actor));assert.equal(hash(vfx.renderFrame(r,r.duration+320).pixels),hash(vfx.renderFrame(r,0).pixels));assert.equal(hash(vfx.renderFrame(JSON.parse(JSON.stringify(r)),hit.at).pixels),hash(frame.pixels));
  const trail=study.renderSweepTrail(sword,312);let left=999,right=-999,top=999,bottom=-999,count=0;for(let n=0;n<trail.length/4;n++)if(trail[n*4+3]){count++;left=Math.min(left,n%256);right=Math.max(right,n%256);top=Math.min(top,Math.floor(n/256));bottom=Math.max(bottom,Math.floor(n/256));}
  assert.ok(count>80);assert.ok((right-left)/(bottom-top)>2.5);
  for(const t of [0,200,248,270,280,300,312,320,367,410,450,620,760]){const p=study.renderActor(sword,t);for(let n=0;n<256*224;n++){const a=p[n*4+3];assert.ok(a===0||a===255);if(n%256===0||n%256===255||n<256||n>=256*223)assert.equal(a,0);}}
 }
});

test('the enemy reaction changes continuously around the feet and stays inside the scene',()=>{
 for(const enemy of ['SLIME','WOLF','GOLEM']){
  const study=new CardinalSwordStudy(catalog,rig,'SWEEP'),r=study.recipe({...input,enemy,enemyId:`studio/${enemy}`});let previous;
  for(let time=320;time<=620;time+=4){const b=study.renderFrame(r,time,false).enemyBounds!;assert.ok(b.left>0&&b.right<383&&b.top>0&&b.bottom<255);if(previous)for(const key of ['left','right','top','bottom'] as const)assert.ok(Math.abs(b[key]-previous[key])<=4);previous=b;}
 }
});

test('version 2 pixels remain unchanged and the new motion rejects incompatible recipes',()=>{
 const archive=read('../../../../docs/design/sword-polish-v2/recipes.json');for(const clip of archive.clips){const study=new CardinalSwordStudy(catalog,rig,clip.recipe.sword.motion.style,'POLISHED'),vfx=new CardinalSkillVfx(study);for(const f of clip.hashes)assert.equal(hash(vfx.renderFrame(clip.recipe,f.time).pixels),f.sha256);}
 const sweep=new CardinalSwordStudy(catalog,rig,'SWEEP'),r=sweep.recipe(input),prior=new CardinalSwordStudy(catalog,rig,'CROSSCUT','POLISHED');assert.equal(r.motion!.version,'sword-motion-3.0.0');assert.throws(()=>prior.sample(r,320),/match/);assert.throws(()=>sweep.renderFrame({...r,motion:{...r.motion!,digest:'changed'}},320),/match/);assert.throws(()=>new CardinalSwordStudy(catalog,rig,'SWEEP','CLASSIC'));
});
