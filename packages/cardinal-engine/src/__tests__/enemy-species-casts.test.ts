import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalEnemyCastPresentation as Casts,CardinalEnemyPresentation as Enemies,CardinalCharacterPresentation,extendedEnemyCastStudyRecipes,renderEnemyCastStudy,type EnemyCastRecipe,type EnemyCastEffectsInput} from '../index.js';
const d=new Casts(),e=new Enemies(),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex'),read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const recipes=()=>extendedEnemyCastStudyRecipes(76544,'DARK').flatMap(r=>[r,d.recipe({seed:r.body.seed,definition:{id:r.body.enemyId,skeleton:r.body.skeleton,rank:'ELITE',element:r.element},node:{id:r.nodeId,name:r.name,isTelegraphedSkill:true,targetRule:r.targetRule} as any})]);
function visible(p:Uint8ClampedArray,x:number,y:number,radius=3){for(let r=0;r<=radius;r++)for(let yy=-r;yy<=r;yy++)for(let xx=-r;xx<=r;xx++){const a=Math.round(x)+xx,b=Math.round(y)+yy;if(a>=0&&a<256&&b>=0&&b<224&&p[(b*256+a)*4+3])return b*256+a;}return -1;}

test('all eight accepted drake and demon cast recipes keep their exact body and effect review pixels',()=>{
 const characters=new CardinalCharacterPresentation(read('../../../ui-client/public/pixel-studio/catalog.json'),read('../../../ui-client/public/pixel-studio/sword/polish-rig.json')),actor=characters.renderFrame(characters.recipe({seed:76544,subjectId:'PLAYER',itemId:'study/reference',enemyId:'study/target',actor:'PLAYER',weapon:'SWORD_1H',enemy:'WOLF'},'FIRE_SWEEP'),0,{effects:false}).actor;
 for(const {recipe:r,hashes}of read('../../../../docs/design/enemy-casts/REVIEW.json').records){d.renderFrame(r,0);for(const f of hashes)assert.equal(hash(renderEnemyCastStudy(r,f.time,actor).pixels),f.sha256);}
});

test('every new normal and strong cast fits native bounds, preserves its floor model and returns to the accepted idle',()=>{
 for(const r of recipes()){const idle=e.renderFrame(r.body,'IDLE',0),roots=idle.pixels.slice(203*256*4,208*256*4);assert.deepEqual(d.renderFrame(r,0).pixels,idle.pixels);assert.deepEqual(d.renderFrame(r,r.duration).pixels,idle.pixels);assert.deepEqual(d.renderFrame(r,0,true).pixels,d.renderFrame(r,0,false,true).pixels);
  for(let time=0;time<r.duration;time+=40){const f=d.renderFrame(r,time);let left=256,right=-1,top=224,bottom=-1;for(let n=0;n<f.pixels.length/4;n++)if(f.pixels[n*4+3]){left=Math.min(left,n%256);right=Math.max(right,n%256);top=Math.min(top,Math.floor(n/256));bottom=Math.max(bottom,Math.floor(n/256));}assert.ok(left>0&&right<255&&top>0&&bottom<223,`${r.kind}/${r.body.rank}/${time} bounds`);
   if(r.kind==='WRAITH_RITE'){assert.equal(f.locomotion,'FLOAT');assert.equal(f.feet.length,0);assert.ok(bottom<=200,`${r.body.asset}/${time} floating gap`);}else{assert.deepEqual(f.feet,idle.feet);for(const[x,y]of f.feet)assert.ok(visible(f.pixels,x,y-1,2)>=0);}
   if(r.kind==='ROOT_BURST')assert.deepEqual(f.pixels.slice(203*256*4,208*256*4),roots);
  }
 }
});

test('heads and real emitters remain joined through the suspended sleeves, bending stem or articulated neck',()=>{
 for(const r of recipes())for(const time of [Math.round(r.impacts[0]*.65),r.impacts[0],r.impacts[0]+120,Math.round(r.duration*.85)]){const f=d.renderFrame(r,time),start=visible(f.pixels,...f.face!),seen=new Set<number>([start]),todo=[start];assert.ok(start>=0,`${r.kind}/${time} face`);while(todo.length){const n=todo.pop()!,x=n%256;for(const a of [n-1,n+1,n-256,n+256])if(a>=0&&a<256*224&&Math.abs(a%256-x)<=1&&!seen.has(a)&&f.pixels[a*4+3]){seen.add(a);todo.push(a);}}const anchors=[f.emitter!,...f.feet.map(([x,y])=>[x,y-1] as [number,number])];for(const[x,y]of anchors){let connected=false;for(let yy=-3;yy<=3;yy++)for(let xx=-3;xx<=3;xx++)if(seen.has((Math.round(y)+yy)*256+Math.round(x)+xx))connected=true;assert.ok(connected,`${r.kind}/${r.body.rank}/${time} detached emitter or foot ${x},${y}`);}}
});

test('gather, release and following cloth or wings have distinct replayable poses and preserve prepared starts',()=>{
 const clocks=new Set<number>();for(const r of recipes()){clocks.add(r.impacts[0]);const gather=d.renderFrame(r,Math.round(r.impacts[0]*.7)),release=d.renderFrame(r,r.impacts[0]),follow=d.renderFrame(r,r.impacts[0]+120);assert.notEqual(hash(gather.pixels),hash(release.pixels));assert.notEqual(hash(release.pixels),hash(follow.pixels));assert.equal(hash(release.pixels),hash(d.renderFrame(JSON.parse(JSON.stringify(r)),r.impacts[0]).pixels));}assert.equal(clocks.size,3);
});

test('all twelve new element and anatomy combinations protect faces and HUD, and misses gain no contact sparks',()=>{
 const i:EnemyCastEffectsInput={width:384,height:320,source:[278,127],targets:[{id:'PLAYER',point:[77,220],hits:[12],parried:false,evaded:false}],protectedRects:[[56,168,40,36],[220,15,160,66]]},hashes=new Set<string>();for(const element of ['FIRE','ICE','BOLT','DARK'] as const)for(const r of extendedEnemyCastStudyRecipes(76544,element)){const hit=d.renderEffects(r,r.impacts[0],i);hashes.add(hash(new Uint8ClampedArray([...hit.back,...hit.front])));assert.ok(hit.front.some(n=>n));for(const t of [0,r.impacts[0]-100,r.impacts[0],r.impacts[0]+100]){const f=d.renderEffects(r,t,i);assert.equal(hash(f.back),hash(d.renderEffects(r,t,structuredClone(i)).back));for(const p of [f.back,f.front])for(const[x,y,w,h]of i.protectedRects)for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)assert.equal(p[(yy*384+xx)*4+3],0);}assert.ok(!d.renderEffects(r,r.impacts[0],{...i,targets:i.targets.map(t=>({...t,hits:[],evaded:true}))}).front.some(n=>n));}assert.equal(hashes.size,12);
});

test('new profiles reject ordinary actions and stale recipes and retain actual target and hit rules',()=>{
 for(const r of recipes()){assert.equal(d.generationBrief(r.kind).libraryDigest,r.libraryDigest);if(r.kind==='ROOT_BURST')assert.ok(d.generationBrief(r.kind).parts.includes('seed pod'));if(r.kind==='WRAITH_RITE')assert.ok(d.generationBrief(r.kind).parts.includes('orbiting wisp'));assert.ok(!Casts.kind({skeleton:r.body.skeleton},{isTelegraphedSkill:false} as any));assert.throws(()=>d.renderFrame({...r,libraryDigest:'bad'},10),/match/);const multi=d.recipe({seed:r.body.seed,definition:{id:r.body.enemyId,skeleton:r.body.skeleton,rank:r.body.rank,element:r.element},node:{id:r.nodeId,name:r.name,isTelegraphedSkill:true,targetRule:'FRONT',execution:{hitCount:3}} as any});assert.equal(multi.hitCount,3);assert.equal(multi.targetRule,'FRONT');assert.equal(d.beat(multi,multi.impacts[2]),2);}
});
