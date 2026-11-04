import {readFile,writeFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('../docs/design/battle-recovery-quality/',import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const modes=['ALLY_DOWN','EVADE_WOLF','EVADE_PLANT'],rows=[];
const points=(data,id)=>data.frames.flatMap(f=>{const a=f.anchors.find(a=>a.id===id);return a?[a.point]:[];});
const maxStep=p=>Math.max(0,...p.slice(1).map((v,n)=>Math.hypot(v[0]-p[n][0],v[1]-p[n][1])));
const overlap=(a,b)=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];
for(const mode of modes)for(const width of [390,320]){
 const name=`${mode.toLowerCase()}-${width}`,before=await read(`before/${name}.json`),after=await read(`after/${name}.json`);
 for(const key of ['initial','batch','expected','finalSave'])assert.deepEqual(after[key],before[key],`${name}/${key}`);
 const row={mode,width,identical:['initial','batch','expected','finalSave'],events:after.batch.events.length,samples:after.frames.length};
 for(const f of after.frames)for(const label of f.labels)assert.ok(!f.protections.some(r=>overlap(label,r)),`${name}/protected label`);
 if(mode==='ALLY_DOWN'){
  row.movements={};for(const role of ['DPS','TANK']){const id=after.batch.before.party.find(a=>a.role===role).id;row.movements[role]={before:maxStep(points(before,id)),after:maxStep(points(after,id))};assert.ok(row.movements[role].after<20);}
  const regroup=after.frames.filter(f=>f.formation?.reason==='AUTO');assert.ok(regroup.length>2);assert.ok(regroup.some(f=>f.formation.progress>0&&f.formation.progress<1));
  for(const f of regroup){assert.deepEqual(f.labels,[]);assert.deepEqual(f.lights,[]);assert.equal(f.targets,0);}
  row.formationSamples=regroup.length;row.motionFiles=(await readdir(new URL(`after/${name}-motion/`,root))).filter(p=>p.endsWith('.png')).sort();
 }else{
  const id=after.batch.events[0].targetId,origin=after.home.anchors.find(a=>a.id===id).point;
  const excursion=data=>Math.max(0,...data.frames.filter(f=>f.playing).map(f=>f.anchors.find(a=>a.id===id).point).map(p=>Math.hypot(p[0]-origin[0],p[1]-origin[1])));
  row.avoidedRecoil={before:excursion(before),after:excursion(after)};assert.equal(row.avoidedRecoil.after,0);
  assert.ok(after.frames.some(f=>f.playing&&f.feedback?.includes('回避')));assert.ok(!after.frames.some(f=>f.playing&&f.feedback?.includes('命中')));
 }
 rows.push(row);
}
const policyFiles=['ally-down-fast','ally-down-skip',...['ally_down','evade_wolf'].flatMap(m=>['reload','leave','hidden'].map(r=>`${m}-${r}`))];
for(const name of policyFiles){const before=await read(`before/${name}.json`),after=await read(`after/${name}.json`);assert.deepEqual(after.finalSave,before.finalSave,`${name}/full saved state`);assert.deepEqual(after.expected,before.expected);}
for(const route of ['skip','hidden']){const data=await read(`after/settlement-${route}.json`);assert.deepEqual(data.finalSave.run.combatSnapshot,data.expected);assert.equal(data.end.formation,null);assert.deepEqual(data.end.labels,[]);assert.deepEqual(data.end.lights,[]);assert.equal(data.end.targets,0);}
const review={version:'battle-recovery-quality-1',date:'2026-11-02',baseline:'af57a68',formationVersion:'battle-formation-transition-2',passed:true,normalScreens:6,comparedPolicyConditions:policyFiles.length,additionalSettlementConditions:2,rows,limits:['Desktop Chrome CSS viewports are not physical mobile devices.','HIDDEN simulates visibilitychange; reload and page navigation are actual browser operations.','Sample displacement is capture-dependent and is not an FPS or velocity measurement.','No new character, weapon, native attack recipe or gameplay rule was generated.']};
await writeFile(new URL('REVIEW.json',root),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify({passed:true,screens:6,policies:policyFiles.length,settlement:2,movements:rows.filter(r=>r.movements).map(r=>({width:r.width,...r.movements})),recoil:rows.filter(r=>r.avoidedRecoil).map(r=>({mode:r.mode,width:r.width,...r.avoidedRecoil}))},null,2));
