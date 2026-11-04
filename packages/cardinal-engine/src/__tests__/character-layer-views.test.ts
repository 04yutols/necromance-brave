import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,extendBossCatalog,extendEnemyCatalog} from '../index.js';
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8')),catalog=extendBossCatalog(extendEnemyCatalog(read('../../../ui-client/public/pixel-studio/catalog.json'))),rig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('layer and impact views preserve validation and input identity for all replay versions',()=>{
 const current=new CardinalCharacterPresentation(catalog,rig);
 for(const version of ['character-presentation-1','character-presentation-2','character-presentation-3'] as const){
  const old=new CardinalCharacterPresentation(catalog,rig,version),r=old.recipe({seed:76544,actor:'DPS',weapon:'RAPIER',subjectId:'DPS',itemId:'layer-view/test',enemy:'WYVERN',enemyId:'layer-view/enemy'},'THUNDER_THRUST'),serialized=JSON.stringify(r);
  const view=current.renderLayers(r,0,{effects:false}),reference=current.impactReference(r),pixelHash=hash(view.actor),point=structuredClone(reference);view.actor.fill(0);reference.contact[0]+=100;
  assert.equal(hash(current.renderLayers(r,0,{effects:false}).actor),pixelHash);assert.deepEqual(current.impactReference(r),point);assert.equal(JSON.stringify(r),serialized);
  for(const bad of [{...r,characterDigest:'invalid'},{...r,characterVersion:'unknown' as any},{...r,motion:{...r.motion,rigDigest:'invalid'}},{...r,impactAt:r.impactAt+1}]){
   assert.throws(()=>current.renderLayers(bad,0));assert.throws(()=>current.impactReference(bad));
  }
  for(const time of [-1,NaN,Infinity,.5])assert.throws(()=>current.renderLayers(r,time));
 }
});
