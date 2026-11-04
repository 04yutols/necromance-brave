import test from 'node:test';
import assert from 'node:assert/strict';
import{readFileSync}from'node:fs';
import{createHash}from'node:crypto';
import{CardinalSwordStudy,CardinalPixelStudio,type StudioCatalog,type SwordRig}from'../index.js';
const catalog:StudioCatalog=JSON.parse(readFileSync(new URL('../../../ui-client/public/pixel-studio/catalog.json',import.meta.url),'utf8'));
const rig:SwordRig=JSON.parse(readFileSync(new URL('../../../ui-client/public/pixel-studio/sword/rig.json',import.meta.url),'utf8'));
const study=new CardinalSwordStudy(catalog,rig),baseline=new CardinalPixelStudio(catalog);
const input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'} as const;
const r=study.recipe(input),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex'),distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test('connected sword motion preserves bone lengths, planted support and bounded frame-to-frame movement',()=>{
 for(const enemy of ['SLIME','WOLF','GOLEM']){const recipe=study.recipe({...input,enemy,enemyId:`studio/${enemy}`});let previous;
  for(let time=0;time<=760;time++){
   const g=study.sample(recipe,time);assert.ok(Math.abs(distance(g.shoulder,g.elbow)-17)<.02);assert.ok(Math.abs(distance(g.elbow,g.hand)-18)<.02);
   assert.deepEqual(g.rearFoot,[75,208]);assert.ok(g.frontFoot[1]<=208);assert.ok(g.tip[1]<=206.5);
   if(time>=320&&time<=500)assert.deepEqual(g.frontFoot,[137,208]);
   if(previous){assert.ok(distance(g.hand,previous.hand)<4);assert.ok(distance(g.head,previous.head)<.5);assert.ok(distance(g.tip,previous.tip)<8);}
   previous=g;
  }
 }
});

test('blade and body share an exact hitstop and return to the same rest pixels',()=>{
 const first=study.sample(r,320),pixels=study.renderActor(r,320);
 for(const time of [321,336,352,367]){const g=study.sample(r,time);for(const key of ['hips','head','shoulder','elbow','hand','frontFoot','rearFoot','tip','inner'] as const)assert.deepEqual(g[key],first[key]);assert.equal(g.bladeAngle,first.bladeAngle);assert.equal(hash(study.renderActor(r,time)),hash(pixels));}
 assert.equal(study.sample(r,319).phase,'RELEASE');assert.equal(study.sample(r,320).phase,'STRIKE');assert.equal(study.sample(r,368).phase,'FOLLOWTHROUGH');
 assert.equal(hash(study.renderActor(r,760)),hash(study.renderActor(r,0)));assert.equal(hash(study.renderActor(r,1080)),hash(study.renderActor(r,0)));
});

test('actual enemy silhouette meets the blade at impact for all three heights',()=>{
 const ys=[];
 for(const enemy of ['SLIME','WOLF','GOLEM']){
  const recipe=study.recipe({...input,enemy,enemyId:`studio/${enemy}`}),frame=study.renderFrame(recipe,320,false),body=catalog.enemies[enemy].poses.IDLE;
  assert.equal(frame.enemyPose,'IDLE');assert.equal(study.renderFrame(recipe,336,false).enemyPose,'HURT');assert.ok(distance(frame.geometry.tip,frame.contact)<.8);
  const x=frame.contact[0]-frame.enemyOffset[0]-body.x,y=frame.contact[1]-body.y,index=body.pixels[y*body.width+x];assert.equal(catalog.enemies[enemy].palette[index][3],255);
  ys.push(frame.contact[1]);
  assert.deepEqual(study.renderFrame(recipe,0).enemyOffset,frame.enemyOffset);
 }
 assert.ok(ys[0]>ys[1]&&ys[1]>ys[2]);
});

test('eyes and face retain the original fixed pixels throughout the attack',()=>{
 const part=rig.parts.HEAD;
 for(const time of [0,90,145,200,240,264,280,296,304,320,367,409,535,690]){
  const g=study.sample(r,time),pixels=study.renderActor(r,time),left=Math.ceil(g.head[0]-part.pivot[0]-.5),top=Math.ceil(g.head[1]-part.pivot[1]-.5);
  for(let y=28;y<42;y++)for(let x=33;x<51;x++){const color=rig.headPalette[part.pixels[y*part.width+x]];if(!color[3])continue;const offset=((top+y)*256+left+x)*4;assert.deepEqual(Array.from(pixels.slice(offset,offset+4)),color,`${time}ms face ${x},${y}`);}
 }
});

test('swept trail has volume before impact, effects terminate and native borders stay transparent',()=>{
 const sweep=study.renderEffects(r,312);let visible=0;for(let i=3;i<sweep.length;i+=4)if(sweep[i])visible++;assert.ok(visible>100);
 assert.ok(study.renderEffects(r,0).every(v=>v===0));assert.ok(study.renderEffects(r,248).every(v=>v===0));assert.ok(study.renderEffects(r,490).every(v=>v===0));
 for(const time of [0,145,240,264,280,296,312,320,336,368,409,450,535,760])for(const pixels of [study.renderActor(r,time),study.renderEffects(r,time)]){
  for(let n=0;n<256*224;n++){const alpha=pixels[n*4+3];assert.ok(alpha===0||alpha===255);if(n%256===0||n%256===255||n<256||n>=256*223)assert.equal(alpha,0);}
 }
});

test('versioned sword recipe survives replay without poisoning caches or changing legacy art',()=>{
 const recipe=JSON.parse(JSON.stringify(r)),first=hash(study.renderFrame(recipe,312).pixels);study.renderFrame(recipe,690);assert.equal(hash(study.renderFrame(recipe,312).pixels),first);
 const actor=study.renderActor(recipe,312);actor.fill(0);assert.notEqual(hash(study.renderActor(recipe,312)),hash(actor));
 assert.equal(hash(study.renderPose(recipe,'GUARD')),hash(baseline.renderActor(recipe.scene,'GUARD')));
 assert.throws(()=>study.renderFrame({...recipe,rigDigest:'changed'},312),/match/);assert.throws(()=>study.renderFrame({...recipe,version:'future'},312),/match/);
 const changed=structuredClone(rig);changed.palette[1][0]^=1;assert.throws(()=>new CardinalSwordStudy(catalog,changed).renderFrame(recipe,312),/match/);
 assert.throws(()=>study.recipe({...input,actor:'DPS'}));assert.throws(()=>study.recipe({...input,weapon:'SCYTHE'}));for(const t of [-1,.5,NaN,Infinity])assert.throws(()=>study.renderFrame(recipe,t));
});
