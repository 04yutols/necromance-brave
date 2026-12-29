import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile, inputs, release} from '../bake-story-scenes.mjs';
const sample = JSON.parse(readFileSync(new URL('../../packages/ui-client/tests/fixtures/story-depth2.json',import.meta.url)));
const read = ()=>readFileSync(new URL('../../packages/ui-client/src/necromance/StoryCatalog.json',import.meta.url),'utf8');
const original = read(), previous=JSON.parse(original);
test('stable build and additive preview leave shipped catalog untouched',()=>{
  assert.deepEqual(compile(inputs().reverse(),previous),previous);
  const next=release('--validate',[sample,...inputs()]);
  assert.equal(next.storyDigest,previous.storyDigest);
  assert.notEqual(next.latest,previous.latest);
  assert.equal(next.scenes.length,previous.scenes.length+1);
  assert.equal(read(),original);
});
for(const [error,edit] of [
  ['DUPLICATE_ID',x=>x.id='OLD_SLUICE'],
  ['DUPLICATE_GATE',(x,s)=>s.scenes.push({...x,id:'TEST_DUP',order:201})],
  ['UNKNOWN_OR_UNREACHABLE_GATE',x=>x.gate={kind:'VICTORY',ref:'NO_SUCH_ID'}],
  ['UNKNOWN_OR_UNREACHABLE_GATE',x=>x.gate={kind:'OBSERVED',ref:'NBO_TEXT_FIRST'}],
  ['UNKNOWN_OR_UNREACHABLE_GATE',x=>x.gate={kind:'QUEST',ref:'INVALID'}],
  ['PAGE_OR_SPEAKER',x=>x.pages[0].speaker='missing'],
  ['MISSING_ASSET',x=>x.background='unknown.webp'],
  ['UNREACHABLE_OR_POLICY',x=>x.auto=x.replay=false],
  ['UNKNOWN_AREA',(_,s)=>s.depth=6],
  ['SCENE',x=>x.execute='bad']
])test(error,()=>{
  const s=structuredClone(sample);edit(s.scenes[0],s);
  assert.throws(()=>release('--write',[...inputs(),s]),new RegExp(error));
  assert.equal(read(),original);
});
test('changes require revision and cannot repurpose IDs',()=>{
  const parts=inputs(),scene=parts[0].scenes[0];
  scene.title+='改';
  assert.throws(()=>compile(parts,previous),/REVISION_REQUIRED/);
  scene.revision++;
  assert.notEqual(compile(parts,previous).latest,previous.latest);
  scene.id='OTHER_ID';
  assert.throws(()=>compile(parts,previous),/RETIRED_OR_REBOUND_ID/);
  assert.throws(()=>compile(inputs(),{...previous,storyDigest:'other'}),/INCOMPATIBLE_RELEASE/);
});
test('job gates require the correct registered depth boss',()=>{
  const part=structuredClone(sample);
  const scene=part.scenes[0];
  scene.gate={kind:'JOB_TIER',ref:2};
  assert.throws(()=>compile([...inputs(),part]),/UNKNOWN_OR_UNREACHABLE_GATE/);
  part.region='NR_BOTTOM_COURT';
  part.area='BOTTOM_COURT_AREA_07';
  scene.background='story-v8/bg-0.webp';
  assert.ok(compile([...inputs(),part]).scenes.some(r=>r.id===scene.id));
});
