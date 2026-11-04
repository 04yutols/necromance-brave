import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,extendBossCatalog,extendEnemyCatalog} from '../index.js';
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8')),catalog=extendBossCatalog(extendEnemyCatalog(read('../../../ui-client/public/pixel-studio/catalog.json'))),rig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('effects and attachments preserve caller isolation and validation when sharing actor studies',()=>{
 const renderer=new CardinalCharacterPresentation(catalog,rig);
 for(const version of ['character-presentation-1','character-presentation-2','character-presentation-3'] as const){
  const owner=new CardinalCharacterPresentation(catalog,rig,version),recipe=owner.recipe({seed:76544,actor:'DPS',weapon:'RAPIER',subEquipment:'AXE_2H',subjectId:'DPS',itemId:'shared-study/test',enemy:'WYVERN',enemyId:'shared-study/enemy'},'THUNDER_THRUST'),original=JSON.stringify(recipe);
  const frameHash=hash(renderer.renderFrame(recipe,recipe.impactAt).pixels),effects=renderer.renderEffects(recipe,320),effectHash=hash(effects),attachments=renderer.renderAttachments(recipe,recipe.impactAt),attachmentHashes=[attachments.head,attachments.main,attachments.secondary].map(hash);
  effects.fill(0);for(const layer of [attachments.head,attachments.main,attachments.secondary])layer.fill(0);
  assert.equal(hash(renderer.renderEffects(recipe,320)),effectHash);const again=renderer.renderAttachments(recipe,recipe.impactAt);assert.deepEqual([again.head,again.main,again.secondary].map(hash),attachmentHashes);assert.equal(hash(renderer.renderFrame(recipe,recipe.impactAt).pixels),frameHash);assert.equal(JSON.stringify(recipe),original);
  for(const invalid of [{...recipe,characterDigest:'invalid'},{...recipe,characterVersion:'unknown' as any},{...recipe,motion:{...recipe.motion,rigDigest:'invalid'}},{...recipe,impactAt:recipe.impactAt+1}]){
   assert.throws(()=>renderer.renderEffects(invalid,0));assert.throws(()=>renderer.renderAttachments(invalid,0));
  }
  for(const time of [-1,NaN,Infinity,.5]){assert.throws(()=>renderer.renderEffects(recipe,time));assert.throws(()=>renderer.renderAttachments(recipe,time));}
 }
});
