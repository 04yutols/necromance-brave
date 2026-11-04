import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalSwordStudy,CardinalSkillVfx,VFX_FAMILIES,POLISHED_IMPACTS,type StudioCatalog,type SwordRig,type SwordMotion} from '../index.js';
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),old:SwordRig=read('../../../ui-client/public/pixel-studio/sword/combat-rig.json');
const input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'} as const;
const styles: SwordMotion[]=['THRUST','CROSSCUT','OVERHEAD','TRIPLE'];
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex'),distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test('secondary hair recomposes the original indexed head without changing face pixels',()=>{
 const head=rig.parts.HEAD,recomposed=new Array(head.pixels.length).fill(0);
 const layer=(pixels:number[],width:number,x:number,y:number)=>{for(let n=0;n<pixels.length;n++)if(pixels[n])recomposed[(Math.floor(n/width)+y)*head.width+n%width+x]=pixels[n];};
 const secondary=(key:'CROWN'|'BACK')=>{const h=rig.secondary![key];layer(h.part.pixels,h.part.width,h.headPivot[0]-h.part.pivot[0],h.headPivot[1]-h.part.pivot[1]);};
 secondary('BACK');layer(head.pixels,head.width,0,0);secondary('CROWN');assert.deepEqual(recomposed,old.parts.HEAD.pixels);assert.deepEqual(rig.headPalette,old.headPalette);
 const study=new CardinalSwordStudy(catalog,rig,'OVERHEAD','POLISHED'),r=study.recipe(input);assert.notEqual(study.sample(r,320).hairCrown,study.sample(r,450).hairCrown);assert.notEqual(study.sample(r,320).hairBack,0);
});

test('polished kinetic chains and all combo joins keep connected arms, grounded feet and bounded movement',()=>{
 for(const motion of styles)for(const enemy of ['SLIME','WOLF','GOLEM']){
  const study=new CardinalSwordStudy(catalog,rig,motion,'POLISHED'),r=study.recipe({...input,enemy,enemyId:`studio/${enemy}`});let previous;
  for(let t=0;t<=study.nativeDuration;t++){
   const g=study.sample(r,t);assert.ok(Math.abs(distance(g.shoulder,g.elbow)-17)<.02);assert.ok(Math.abs(distance(g.elbow,g.hand)-18)<.02);assert.ok(g.frontFoot[1]<=208&&g.rearFoot[1]<=208);assert.ok(g.tip[1]<=206.5);
   if(previous){assert.ok(distance(g.hand,previous.hand)<3.2,`${motion} hand ${t}`);assert.ok(distance(g.head,previous.head)<.7,`${motion} head ${t}`);assert.ok(distance(g.tip,previous.tip)<11,`${motion} tip ${t}`);assert.ok(distance(g.frontFoot,previous.frontFoot)<.8,`${motion} front foot ${t}`);assert.ok(distance(g.rearFoot,previous.rearFoot)<.8,`${motion} rear foot ${t}`);}previous=g;
  }
  assert.equal(hash(study.renderActor(r,0)),hash(study.renderActor(r,study.nativeDuration)));
  for(const at of study.impactTimes){const g=study.sample(r,at),a=hash(study.renderActor(r,at));for(const time of [at+1,at+Math.floor(g.stopDuration!/2),at+g.stopDuration!-1])assert.equal(hash(study.renderActor(r,time)),a);}
  for(const time of [0,208,280,390,450,529,530,649,650,768,939,940,1059,1060,1136,1310,1460,1599]){const pixels=study.renderActor(r,time);for(let n=0;n<256*224;n++){const a=pixels[n*4+3];assert.ok(a===0||a===255);if(n%256===0||n%256===255||n<256||n>=256*223)assert.equal(a,0);}}
 }
});

test('every polished hit has an exact contact, its own hitstop and an aligned elemental instance',()=>{
 for(const motion of styles)for(const enemy of ['SLIME','WOLF','GOLEM'])for(const family of VFX_FAMILIES){
  const study=new CardinalSwordStudy(catalog,rig,motion,'POLISHED'),vfx=new CardinalSkillVfx(study),sword=study.recipe({...input,enemy,enemyId:`studio/${enemy}`}),r=vfx.recipe(sword,family),offsets=[];
  for(const[index,hit]of r.hits!.entries()){
   assert.ok(vfx.baseTime(r,hit.at-1)<hit.native);assert.equal(vfx.baseTime(r,hit.at),hit.native);
   const first=vfx.renderFrame(r,hit.at),body=catalog.enemies[enemy].poses.IDLE,x=first.contact[0]-first.enemyOffset[0]-body.x,y=first.contact[1]-body.y;assert.equal(catalog.enemies[enemy].palette[body.pixels[y*body.width+x]][3],255);offsets.push(first.enemyOffset[0]);assert.ok(first.enemyBounds!.right<383&&first.enemyBounds!.left>0);const reaction=vfx.renderFrame(r,hit.at+hit.stop+80);assert.ok(reaction.enemyBounds!.right<383&&reaction.enemyBounds!.bottom<255);
   assert.equal(hash(vfx.renderFrame(r,hit.at+hit.stop-1).actor),hash(first.actor));assert.equal(first.enemyPose,'IDLE');assert.equal(vfx.renderFrame(r,hit.at+hit.stop-1).enemyPose,'IDLE');
   if(family!=='NORMAL')assert.ok(r.parts.some(p=>p.hit===index&&p.start===hit.at&&p.id.includes('/IMPACT/')));
  }
  if(motion==='TRIPLE'){assert.equal(r.hits!.length,3);assert.equal(new Set(offsets).size,1);assert.notEqual(hash(study.renderActor(sword,450)),hash(study.renderActor(sword,0)));}
  assert.equal(hash(vfx.renderFrame(r,r.duration+320).pixels),hash(vfx.renderFrame(r,0).pixels));
 }
 assert.ok(POLISHED_IMPACTS.THRUST.stop<POLISHED_IMPACTS.CROSSCUT.stop&&POLISHED_IMPACTS.CROSSCUT.stop<POLISHED_IMPACTS.OVERHEAD.stop);
});

test('previous motion recipes keep exact pixels while polished replay rejects curve and asset changes',()=>{
 const archive=read('../../../../docs/design/sword-motions/recipes.json');
 for(const clip of archive.clips){const study=new CardinalSwordStudy(catalog,old,clip.recipe.sword.motion.style),vfx=new CardinalSkillVfx(study);for(const frame of clip.hashes)assert.equal(hash(vfx.renderFrame(clip.recipe,frame.time).pixels),frame.sha256);}
 const study=new CardinalSwordStudy(catalog,rig,'TRIPLE','POLISHED'),vfx=new CardinalSkillVfx(study),r=vfx.recipe(study.recipe(input),'LIGHTNING'),time=r.hits![2].at,first=hash(vfx.renderFrame(r,time).pixels);
 vfx.renderFrame(r,0);vfx.renderFrame(r,r.duration);assert.equal(hash(vfx.renderFrame(JSON.parse(JSON.stringify(r)),time).pixels),first);assert.throws(()=>vfx.renderFrame({...r,hits:[]},time),/match/);
 const classic=new CardinalSwordStudy(catalog,old,'OVERHEAD');assert.throws(()=>classic.sample(r.sword,320),/match/);assert.throws(()=>new CardinalSwordStudy(catalog,rig,'TRIPLE','CLASSIC'));
});
