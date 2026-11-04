import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalSwordStudy,CardinalSkillVfx,VFX_FAMILIES,VFX_PARTS,type SwordRig,type StudioCatalog} from '../index.js';
const catalog:StudioCatalog=JSON.parse(readFileSync(new URL('../../../ui-client/public/pixel-studio/catalog.json',import.meta.url),'utf8'));
const load=(name:string):SwordRig=>JSON.parse(readFileSync(new URL(`../../../ui-client/public/pixel-studio/sword/${name}.json`,import.meta.url),'utf8'));
const rig=load('combat-rig'),study=new CardinalSwordStudy(catalog,rig),vfx=new CardinalSkillVfx(study);
const input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'} as const;
const sword=study.recipe(input),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('normal effects and all body parts survive the face correction unchanged',()=>{
 const old=load('rig');assert.notDeepEqual(rig.parts.HEAD,old.parts.HEAD);for(const key of Object.keys(old.parts) as (keyof SwordRig['parts'])[])if(key!=='HEAD')assert.deepEqual(rig.parts[key],old.parts[key]);
 const r=vfx.recipe(sword,'NORMAL');for(const t of [0,240,312,320,352,409,760])assert.equal(hash(vfx.renderFrame(r,t).pixels),hash(study.renderFrame(sword,t).pixels));
});

test('curated skill recipes attach to the actual impact and finish without residual pixels',()=>{
 for(const family of VFX_FAMILIES)for(const enemy of ['SLIME','WOLF','GOLEM'])for(const intensity of [1,2,3] as const){
  const s=study.recipe({...input,enemy,enemyId:`studio/${enemy}`}),r=vfx.recipe(s,family,intensity);
  assert.equal(vfx.baseTime(r,r.impactAt),320);assert.ok(vfx.baseTime(r,r.impactAt-1)<320);assert.equal(vfx.baseTime(r,r.duration),760);
  const a=vfx.renderFrame(r,r.impactAt),b=vfx.renderFrame(JSON.parse(JSON.stringify(r)),r.impactAt);assert.equal(hash(a.pixels),hash(b.pixels));assert.deepEqual(a.contact,study.contact(s));
  assert.equal(hash(vfx.renderFrame(r,r.duration+320).pixels),hash(vfx.renderFrame(r,0).pixels));
  if(family!=='NORMAL'){assert.equal(r.parts.length,4);assert.notEqual(hash(a.pixels),hash(vfx.renderFrame(r,r.impactAt,false).pixels));assert.ok(r.parts.every(p=>p.id.startsWith(family+'/')));}
 }
});

test('family templates produce pinned generation briefs and reject altered timelines, seeds and assets',()=>{
 assert.equal(VFX_PARTS.length,12);for(const part of VFX_PARTS){const b=vfx.generationBrief(part.family,part.role);assert.deepEqual(b.part,part);assert.match(b.prompt,/pivot/);assert.match(b.prompt,/transparent/);}
 const r=vfx.recipe(sword,'FIRE');for(const changed of [{...r,libraryDigest:'changed'},{...r,impactAt:0},{...r,parts:[]},{...r,parts:r.parts.map(p=>({...p,seed:0}))}])assert.throws(()=>vfx.renderFrame(changed,412),/match/);
 for(const time of [-1,.5,Infinity])assert.throws(()=>vfx.renderFrame(r,time));const original=hash(vfx.renderFrame(r,412).pixels),mutable=vfx.renderFrame(r,412);mutable.pixels.fill(0);assert.equal(hash(vfx.renderFrame(r,412).pixels),original);
});
