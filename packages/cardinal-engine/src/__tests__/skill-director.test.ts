import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalSkillDirector,CardinalSwordStudy,SIGNATURE_SKILLS,type StudioCatalog,type SwordRig} from '../index.js';
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),director=new CardinalSkillDirector(catalog,rig);
const input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'} as const;
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('three curated signatures define a complete ordered tell, release, contact and aftermath',()=>{
 for(const skill of SIGNATURE_SKILLS){const r=director.recipe(input,skill);assert.equal(r.cues.length,5);assert.deepEqual(r.cues.map(c=>c.role),['TELL','COAT','TRAIL','CONTACT','RESIDUE']);
  for(const c of r.cues){assert.ok(c.start>=0&&c.start<c.end&&c.end<r.duration);assert.ok(c.limit>=2&&c.limit<=10);assert.ok(Number.isSafeInteger(c.seed));}
  const release=r.cues.find(c=>c.role==='TRAIL')!.start;assert.ok(release<r.impactAt);assert.equal(r.cues.find(c=>c.role==='CONTACT')!.start,r.impactAt);
  assert.equal(director.stage(r,0),'TELL');assert.equal(director.stage(r,release),'RELEASE');assert.equal(director.stage(r,r.impactAt),'HIT');assert.equal(director.stage(r,r.impactAt+r.stop),'AFTERMATH');assert.equal(director.stage(r,r.duration),'DONE');
  assert.ok(director.baseTime(r,r.impactAt-1)<320);assert.equal(director.baseTime(r,r.impactAt),320);assert.ok(director.baseTime(r,r.impactAt+r.stop-1)<368);assert.equal(director.baseTime(r,r.impactAt+r.stop),368);assert.ok(director.baseTime(r,r.duration-1)<760);
 }
 assert.ok(director.recipe(input,'THUNDER_THRUST').stop<director.recipe(input,'FIRE_SWEEP').stop);assert.ok(director.recipe(input,'FIRE_SWEEP').stop<director.recipe(input,'HEAVY_CLEAVE').stop);
});

test('each signature keeps the real contact and hitstop across enemy shapes and effect strengths',()=>{
 for(const skill of SIGNATURE_SKILLS)for(const enemy of ['SLIME','WOLF','GOLEM'])for(const tier of [1,2,3] as const){
  const r=director.recipe({...input,enemy,enemyId:`studio/${enemy}`},skill,tier),frame=director.renderFrame(r,r.impactAt),idle=catalog.enemies[enemy].poses.IDLE,x=frame.contact[0]-frame.enemyOffset[0]-idle.x,y=frame.contact[1]-idle.y;
  assert.equal(catalog.enemies[enemy].palette[idle.pixels[y*idle.width+x]][3],255);assert.equal(hash(director.renderFrame(r,r.impactAt+r.stop-1).actor),hash(frame.actor));assert.equal(director.renderFrame(r,r.impactAt+r.stop-1).enemyPose,'IDLE');
  assert.equal(hash(director.renderFrame(r,r.duration+320).pixels),hash(director.renderFrame(r,0,false).pixels));assert.deepEqual(director.renderFrame(r,r.duration).cues,[]);
  const off=director.renderFrame(r,r.impactAt,false);assert.notEqual(hash(off.pixels),hash(frame.pixels));const recovered=director.renderFrame(r,r.impactAt+r.stop+140).enemyBounds!;assert.ok(recovered.left>0&&recovered.right<383&&recovered.bottom<255);assert.equal(frame.geometry.phase,'STRIKE');assert.equal(director.renderFrame(r,r.duration).stage,'DONE');
 }
 for(const skill of SIGNATURE_SKILLS){const a=director.recipe(input,skill,1),b=director.recipe(input,skill,3);assert.notEqual(hash(director.renderFrame(a,a.impactAt).pixels),hash(director.renderFrame(b,b.impactAt).pixels));}
});

test('effects preserve the face, scene borders and exact off-mode motion while remaining seekable',()=>{
 for(const skill of SIGNATURE_SKILLS){const r=director.recipe(input,skill),style=r.motion.motion!.style,study=new CardinalSwordStudy(catalog,rig,style,r.motion.motion!.version==='sword-motion-4.0.0'?'FULL_BODY':style==='SWEEP'?'HORIZONTAL':'POLISHED',Boolean(r.motion.layout));
  const times=[0,40,r.cues[1].start+40,r.cues[2].start,r.impactAt-20,r.impactAt,r.impactAt+r.stop-1,r.impactAt+r.stop+60,r.duration-1,r.duration,r.duration+320];
  for(const time of times){const on=director.renderFrame(r,time),off=director.renderFrame(r,time,false);assert.equal(hash(off.pixels),hash(study.renderFrame(r.motion,director.baseTime(r,time),false).pixels));
   for(let y=0;y<256;y++)for(let x=0;x<384;x++)if(y===0||y===255||x===0||x===383){const n=(y*384+x)*4;assert.deepEqual(Array.from(on.pixels.subarray(n,n+4)),Array.from(off.pixels.subarray(n,n+4)));}
   const g=on.geometry;for(let y=Math.round(g.head[1]-38);y<g.head[1]-10;y++)for(let x=Math.round(g.head[0]-18);x<g.head[0]+20;x++){const a=(y*256+x)*4;if(on.actor[a+3])assert.deepEqual(Array.from(on.pixels.subarray(((y+32)*384+x)*4,((y+32)*384+x)*4+4)),Array.from(on.actor.subarray(a,a+4)));}
  }
  const first=hash(director.renderFrame(r,r.impactAt+32).pixels);director.renderFrame(r,0);director.renderFrame(r,r.duration);assert.equal(hash(director.renderFrame(JSON.parse(JSON.stringify(r)),r.impactAt+32).pixels),first);const mutable=director.renderFrame(r,r.impactAt);mutable.pixels.fill(0);assert.notEqual(hash(director.renderFrame(r,r.impactAt).pixels),hash(mutable.pixels));
 }
});

test('versioned timing, seeds and part instructions reject changes and include reproducible asset constraints',()=>{
 const r=director.recipe(input,'FIRE_SWEEP');for(const bad of [{...r,libraryDigest:'changed'},{...r,impactAt:0},{...r,cues:[]},{...r,clock:[[0,0],[1,760]] as const},{...r,cues:r.cues.map(c=>({...c,seed:0}))}])assert.throws(()=>director.renderFrame(bad,500),/match/);
 for(const time of [-1,.5,NaN,Infinity])assert.throws(()=>director.renderFrame(r,time));
 for(const skill of SIGNATURE_SKILLS)for(const role of ['TELL','COAT','TRAIL','CONTACT','RESIDUE'] as const){const b=director.generationBrief(skill,role);assert.equal(b.frames,4);assert.match(b.prompt,/transparent/);assert.match(b.prompt,/palette/);assert.ok(b.pivot[0]>=0&&b.pivot[0]<b.nativeSize[0]&&b.pivot[1]>=0&&b.pivot[1]<b.nativeSize[1]);}
});
