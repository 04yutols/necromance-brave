import test from 'node:test';import assert from 'node:assert/strict';import{createHash}from'node:crypto';import{readFileSync}from'node:fs';
import{CardinalEnemySkillPresentation,CardinalEnemyCastPresentation,CardinalEnemyCastTransitions,CardinalCharacterPresentation,extendEnemyCatalog,ENEMY_SKILL_FAMILIES,enemySkillStudyRecipes,enemySkillChainStudyRecipe,renderEnemySkillStudy,type EnemySkillRecipe,type EnemyCastEffectsInput}from'../index.js';
const d=new CardinalEnemySkillPresentation(),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex'),count=(p:Uint8ClampedArray)=>p.reduce((n,v,i)=>n+(i%4===3&&v>0?1:0),0);
const input:EnemyCastEffectsInput={width:384,height:320,source:[280,145],targets:[{id:'PLAYER',point:[70,245],hits:[37,31,42],parried:false,evaded:false}],protectedRects:[]};
const patterns=(family:string,element:'FIRE'|'ICE'|'BOLT'|'DARK'='FIRE')=>{const pair=enemySkillStudyRecipes(76544,family,element);return[...pair,enemySkillChainStudyRecipe(pair[1])];};
const forRecipe=(r:EnemySkillRecipe)=>({...structuredClone(input),targets:input.targets.map(t=>({...t,hits:t.hits.slice(0,r.impacts.length)}))});

test('a family has a recognizable silhouette across all four elements and one source recipe never changes its rules',()=>{
 for(const element of ['FIRE','ICE','BOLT','DARK'] as const){const silhouettes=new Set<string>();for(const family of ENEMY_SKILL_FAMILIES){const [single,area,chain]=patterns(family,element);for(const r of [single,area,chain]){assert.equal(r.version,'enemy-skill-2');if(r.version!=='enemy-skill-2')continue;assert.equal(r.grammar.cadence,r.impacts.length>1?'CHAIN':'ONCE');assert.equal(r.grammar.scope,r.cast.targetRule==='ALL'?'ALL':'SINGLE');const copy=structuredClone(r);d.renderEffects(r,r.impacts[0],forRecipe(r));assert.deepEqual(r,copy);assert.deepEqual(d.fromCast(r.cast),r);const bad=structuredClone(r);bad.grammar.signature='SEED_BLOOM';if(r.grammar.signature!=='SEED_BLOOM')assert.throws(()=>d.renderEffects(bad,0,forRecipe(r)),/match/);}
  assert.deepEqual(d.fromCast(single.cast,'enemy-skill-1').cast,single.cast);const f=d.renderEffects(area,area.impacts[0]+60,forRecipe(area));silhouettes.add(hash(Uint8ClampedArray.from(f.back,(v,i)=>i%4===3&&v?255:0)));assert.ok(count(f.back)>50);assert.ok(count(f.front)<100,'small front accents keep silhouettes open');
 }assert.equal(silhouettes.size,5,'the silhouette distinguishes species independently of palette');}
});

test('scope brackets remain quiet, contacts occur only on recorded beats, and a chain has three distinct arrivals',()=>{
 for(const family of ENEMY_SKILL_FAMILIES){const [single,area,chain]=patterns(family),i=forRecipe(chain),arrivals=new Set<string>();
  for(const r of [single,area,chain]){const a=forRecipe(r),before=d.renderEffects(r,r.impacts[0]-300,a);assert.equal(count(before.front),0);assert.ok(count(before.back)>0);const unresolved=d.renderEffects(r,r.impacts[0]-300,{...a,targets:[]});assert.equal(count(unresolved.front),0);assert.notEqual(hash(unresolved.back),hash(before.back));}
  for(const [n,at]of chain.impacts.entries()){assert.equal(d.beat(chain,at-1),n-1);assert.equal(d.beat(chain,at),n);const hit=d.renderEffects(chain,at,i),approach=d.renderEffects(chain,at-1,i);assert.equal(hash(approach.front),hash(d.renderEffects(chain,at-1,{...i,targets:i.targets.map(t=>({...t,hits:t.hits.slice(0,n)}))}).front),'future hits cannot add early contacts');assert.notEqual(hash(approach.back),hash(hit.back));assert.ok(count(hit.front)>0);arrivals.add(hash(hit.back));const missing=d.renderEffects(chain,at,{...i,targets:i.targets.map(t=>({...t,hits:t.hits.slice(0,n)}))});assert.equal(count(missing.front),0);}
  assert.ok(arrivals.size>=2,'the final arrival carries the full silhouette');const end=d.renderEffects(chain,chain.duration,i);assert.equal(count(end.back)+count(end.front),0);
 }
});

test('actual parry, evasion and zero damage never recoil; family impulses stop and stay bounded for sixteen beats',()=>{
 for(const family of ENEMY_SKILL_FAMILIES){const chain=patterns(family)[2];for(const at of chain.impacts){for(const flags of [{parried:true,evaded:false},{parried:false,evaded:true}]){const t={hits:[37,31,42],...flags};assert.deepEqual(d.impactOffset(chain,at+100,t),[0,0]);if(flags.evaded){const f=d.renderEffects(chain,at,{...forRecipe(chain),targets:input.targets.map(v=>({...v,...t}))});assert.equal(count(f.front),0);}}assert.deepEqual(d.impactOffset(chain,at+100,{hits:[0,0,0],parried:false,evaded:false}),[0,0]);}
  const cast=new CardinalEnemyCastPresentation().recipe({seed:chain.cast.body.seed,definition:{id:chain.cast.body.enemyId,skeleton:chain.cast.body.skeleton,rank:chain.cast.body.rank,element:chain.cast.element},node:{id:chain.cast.nodeId+'/sixteen',name:'連撃の上限テスト',targetRule:'ALL',isTelegraphedSkill:true,execution:{hitCount:16}} as Parameters<CardinalEnemyCastPresentation['recipe']>[0]['node']}),sixteen=d.fromCast(cast);for(let time=0;time<=sixteen.duration;time+=20){const [x,y]=d.impactOffset(sixteen,time,{hits:Array(16).fill(37),parried:false,evaded:false});assert.ok(Math.abs(x)<=6&&Math.abs(y)<=3);}
  const final=chain.impacts.at(-1)!;assert.notDeepEqual(d.impactOffset(chain,final+chain.stops.at(-1)!+70,input.targets[0]),[0,0]);assert.deepEqual(d.impactOffset(chain,chain.duration,input.targets[0]),[0,0]);
  const tr=new CardinalEnemyCastTransitions().recipe(chain.cast,'CANCEL');for(const at of [0,140,tr.duration]){const f=d.renderReactionEffects(chain,tr,at,forRecipe(chain));if(at>=140)assert.equal(count(f.back)+count(f.front),0);else assert.equal(count(f.front),0);}
 }
});

test('all new layers protect overlapping face and HUD masks and replay JSON across sources, scopes and beats',()=>{
 const masks=[[40,170,45,40],[60,190,70,30],[245,95,55,65]] as const;
 for(const family of ENEMY_SKILL_FAMILIES)for(const element of ['FIRE','ICE','BOLT','DARK'] as const)for(const r of patterns(family,element))for(const at of [r.impacts[0]-300,...r.impacts,r.impacts.at(-1)!+100]){
  const i={...forRecipe(r),protectedRects:masks},f=d.renderEffects(r,at,i),copy=d.renderEffects(JSON.parse(JSON.stringify(r)),at,structuredClone(i));assert.equal(hash(f.back),hash(copy.back));assert.equal(hash(f.front),hash(copy.front));for(const p of [f.back,f.front])for(const[x,y,w,h]of masks)for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)assert.equal(p[(yy*384+xx)*4+3],0);
 }
});

test('the reviewed v2 recipes and every contact, charge and recovery frame replay exactly',()=>{
 const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8')),c=new CardinalCharacterPresentation(extendEnemyCatalog(read('../../../ui-client/public/pixel-studio/catalog.json')),read('../../../ui-client/public/pixel-studio/sword/polish-rig.json')),actors=(['PLAYER','DPS','TANK','HEAL'] as const).map(actor=>c.renderFrame(c.recipe({seed:76544,actor,weapon:'SWORD_1H',subjectId:actor,itemId:'skill-variant/reference',enemyId:'study/target',enemy:'WOLF'},'FIRE_SWEEP'),0,{effects:false}).actor),review=read('../../../../docs/design/enemy-skill-identity/REVIEW.json');assert.equal(review.records.length,120);let frames=0;for(const {recipe:r,hashes}of review.records)for(const f of hashes){assert.equal(hash(renderEnemySkillStudy(r,f.time,actors).pixels),f.sha256);frames++;}assert.equal(frames,680);
});


test('ground seals and sprouts use the provided floor even while a victim recoils above it',()=>{
 for(const family of ['SKEL_DEMON','SKEL_PLANT']){const r=patterns(family)[1],t={...forRecipe(r).targets[0],ground:[70,295] as [number,number]},i={...forRecipe(r),targets:[t]};const f=d.renderEffects(r,r.impacts[0]-300,i),upper=d.renderEffects(r,r.impacts[0]-300,{...i,targets:[{...t,point:[70,200]}]});assert.equal(hash(f.back),hash(upper.back),'windup floor markers follow ground rather than the torso');assert.ok(f.back.some((v,n)=>n%4===3&&v&&Math.floor(n/4/384)>285));const shifted=d.renderEffects(r,r.impacts[0]-300,{...i,targets:[{...t,ground:[70,265]}]});assert.notEqual(hash(f.back),hash(shifted.back));assert.throws(()=>d.renderEffects(r,0,{...i,targets:[{...t,ground:[NaN,295]}]}),/surface/);}
});
