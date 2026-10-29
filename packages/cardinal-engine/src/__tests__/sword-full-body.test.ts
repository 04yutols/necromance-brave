import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalSkillDirector,CardinalSwordStudy,SIGNATURE_SKILLS,type StudioCatalog,type SwordRig} from '../index.js';
import {makeSwordFacingParts} from '../visual/SwordFacingParts.js';
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json');
const input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'} as const;
const digest=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('the sweep finishes in a turned, advanced stance and steps through before deliberately returning',()=>{
 const study=new CardinalSwordStudy(catalog,rig,'SWEEP','FULL_BODY'),r=study.recipe(input),start=study.sample(r,0),hit=study.sample(r,320),finish=study.sample(r,520);
 assert.ok(finish.hips[0]-start.hips[0]>24);assert.ok(finish.bodyYaw!>145&&finish.pelvisYaw!>145&&finish.headYaw!>120);
 assert.ok(finish.hand[0]<finish.hips[0]-15);assert.ok(finish.rearFoot[0]-start.rearFoot[0]>30);assert.ok(finish.tip[0]<finish.hand[0]);
 assert.equal(finish.frontFoot[0],hit.frontFoot[0]);assert.equal(finish.frontFoot[1],208);assert.equal(finish.rearFoot[1],208);
 assert.ok(study.sample(r,292).pelvisYaw!>study.sample(r,292).bodyYaw!);assert.ok(study.sample(r,450).bodyYaw!>study.sample(r,450).headYaw!);
 assert.deepEqual(study.sample(r,760).hips,start.hips);assert.equal(study.sample(r,760).bodyYaw,0);
});

test('full body poses keep arms, blade and feet connected at every millisecond for three target heights',()=>{
 for(const style of ['SWEEP','THRUST','OVERHEAD'] as const)for(const enemy of ['SLIME','WOLF','GOLEM']){
  const s=new CardinalSwordStudy(catalog,rig,style,'FULL_BODY',style==='THRUST'),r=s.recipe({...input,enemy,enemyId:`studio/${enemy}`});let previous=s.sample(r,0);
  for(let time=1;time<=760;time++){const g=s.sample(r,time);
   assert.ok(Math.abs(Math.hypot(g.elbow[0]-g.shoulder[0],g.elbow[1]-g.shoulder[1])-17)<.02);
   assert.ok(Math.abs(Math.hypot(g.hand[0]-g.elbow[0],g.hand[1]-g.elbow[1])-18)<.02);
   assert.ok(g.frontFoot[1]<=208&&g.rearFoot[1]<=208);
   for(const part of ['hips','head','hand','frontFoot','rearFoot','tip'] as const)assert.ok(Math.hypot(g[part][0]-previous[part][0],g[part][1]-previous[part][1])<(part==='tip'?9:part==='hand'?3:1),`${style}/${enemy}/${part}/${time}`);
   if(g.bladeBasis){const b=g.bladeBasis,w=rig.weapon;assert.ok(Math.abs(g.tip[0]-g.hand[0]-b[0]*(w.tip[0]-w.pivot[0])-b[2]*(w.tip[1]-w.pivot[1]))<.01);assert.ok(Math.abs(b[0]*b[3]-b[1]*b[2])>.025);}
   previous=g;
  }
 }
});

test('rear-facing parts replace eyes and front costume details without mutating source art',()=>{
 const before=JSON.stringify(rig),views=makeSwordFacingParts(rig),back=views.BACK.HEAD;let brightFace=0;
 for(let y=25;y<51;y++)for(let x=0;x<back.width;x++){const c=rig.headPalette[back.pixels[y*back.width+x]];if(c[3]&&c[0]>210&&c[1]>140)brightFace++;}
 assert.equal(brightFace,0);assert.notDeepEqual(views.BACK.TORSO.pixels,rig.parts.TORSO.pixels);assert.notDeepEqual(views.BACK.HIPS.pixels,rig.parts.HIPS.pixels);assert.equal(JSON.stringify(rig),before);
 const director=new CardinalSkillDirector(catalog,rig),legacy=new CardinalSkillDirector(catalog,rig,'ORIGINAL');
 for(const skill of SIGNATURE_SKILLS){const a=director.recipe(input,skill),b=legacy.recipe(input,skill);assert.notEqual(digest(director.renderFrame(a,a.impactAt,false).actor),digest(legacy.renderFrame(b,b.impactAt,false).actor));}
});

test('the original skill edition reproduces every archived GIF source frame byte for byte',()=>{
 const archived=read('../../../../docs/design/skill-director/v1/recipes.json'),director=new CardinalSkillDirector(catalog,rig,'ORIGINAL');
 assert.equal(director.libraryDigest,archived.libraryDigest);
 for(const clip of archived.clips)for(const frame of clip.hashes)assert.equal(digest(director.renderFrame(clip.recipe,frame.time).pixels),frame.sha256,`${clip.name}/${frame.time}`);
 assert.throws(()=>new CardinalSkillDirector(catalog,rig).renderFrame(archived.clips[0].recipe,0),/match/);
});
