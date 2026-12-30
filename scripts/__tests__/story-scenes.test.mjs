import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile, inputs, release} from '../bake-story-scenes.mjs';
const arrival = inputs().find(p=>p.scenes.some(s=>s.id==='D2_ARRIVAL'));
const sample = {...arrival,scenes:arrival.scenes.filter(s=>s.id==='D2_ARRIVAL')};
const withoutArrival = () => inputs().filter(p=>p.area!==arrival.area);
const read = ()=>readFileSync(new URL('../../packages/ui-client/src/necromance/StoryCatalog.json',import.meta.url),'utf8');
const original = read(), previous=JSON.parse(original);
test('stable build and additive preview leave shipped catalog untouched',()=>{
  assert.deepEqual(compile(inputs().reverse(),previous),previous);
  const baseline=compile(withoutArrival());
  const next=compile([arrival,...withoutArrival()],baseline);
  assert.equal(next.storyDigest,previous.storyDigest);
  assert.notEqual(next.latest,baseline.latest);
  assert.deepEqual(next,previous);
  assert.equal(next.scenes.length,baseline.scenes.length+arrival.scenes.length);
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
  assert.throws(()=>release('--write',[...withoutArrival(),s]),new RegExp(error));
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
  assert.ok(previous.scenes.some(r=>r.area==='BOTTOM_COURT_AREA_07' &&
    r.gate.kind==='JOB_TIER' && r.gate.ref===2));
});
test('depth two scope, order and gates',()=>{
  const rows=previous.scenes.filter(r=>r.depth===2);
  assert.equal(rows.length,56);
  assert.equal(rows.flatMap(r=>r.pages).length,140);
  assert.equal(new Set(rows.map(r=>r.area)).size,28);
  assert.ok(rows.every((r,i)=>r.chapter===1 && (!i||rows[i-1].order<r.order)));
  assert.deepEqual(rows.reduce((counts,r)=>{
    counts[r.gate.kind]=(counts[r.gate.kind]??0)+1;
    return counts;
  },{}),{ARRIVAL:1,CLUE:25,QUEST:24,CLEAR:4,VICTORY:1,JOB_TIER:1});
});
