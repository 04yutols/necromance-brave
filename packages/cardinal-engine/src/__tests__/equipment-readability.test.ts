import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,CHARACTER_WEAPONS,extendBossCatalog,extendEnemyCatalog,type CharacterPresentationInput,type CharacterRole} from '../index.js';
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const source=read('../../../ui-client/public/pixel-studio/catalog.json'),rig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),catalog=extendBossCatalog(extendEnemyCatalog(source));
const current=new CardinalCharacterPresentation(catalog,rig),old=new CardinalCharacterPresentation(catalog,rig,'character-presentation-2');
const input=(actor:CharacterRole,weapon:CharacterPresentationInput['weapon'],subEquipment:CharacterPresentationInput['subEquipment']='EMPTY',enemy='WOLF'):CharacterPresentationInput=>({seed:76544,actor,weapon,subEquipment,subjectId:actor,itemId:`audit/main/${weapon}`,subItemId:`audit/sub/${subEquipment}`,floor:3,subFloor:3,rarity:'COMMON',enemy,enemyId:'audit-target'});
const hash=(a:Uint8ClampedArray)=>createHash('sha256').update(a).digest('hex');
function clearance(head:Uint8ClampedArray,secondary:Uint8ClampedArray){
 let count=0;for(let n=0;n<256*224;n++)if(secondary[n*4+3]){const x=n%256,y=Math.floor(n/256);let close=false;for(let dy=-2;dy<=2&&!close;dy++)for(let dx=-2;dx<=2;dx++)if(x+dx>=0&&x+dx<256&&y+dy>=0&&y+dy<224&&head[((y+dy)*256+x+dx)*4+3]){close=true;break;}if(close)count++;}return count;
}
function borders(p:Uint8ClampedArray){for(let x=0;x<256;x++){assert.equal(p[x*4+3],0);assert.equal(p[(223*256+x)*4+3],0);}for(let y=0;y<224;y++){assert.equal(p[y*256*4+3],0);assert.equal(p[(y*256+255)*4+3],0);}}

test('version three replays archived version two pixels and preserves its effects and attachment layers',()=>{
 const archive=read('../../../../docs/design/loadout-quality/REVIEW.json');
 const chosen=archive.records.filter((v:any)=>v.version==='after'&&((v.input.actor==='DPS'&&['RAPIER','KATANA'].includes(v.input.weapon))||(v.input.actor==='HEAL'&&v.input.weapon==='AXE_2H')||(v.input.weapon==='SWORD_1H'&&['AXE_2H','SCYTHE'].includes(v.input.subEquipment))));
 assert.equal(chosen.length,5);
 for(const record of chosen){const r=JSON.parse(JSON.stringify(record.recipe));assert.equal(hash(current.renderFrame(r,0).actor),record.idleHash);for(const t of [r.impactAt,r.duration]){assert.equal(hash(current.renderFrame(r,t).pixels),hash(old.renderFrame(r,t).pixels));assert.deepEqual(current.renderEffects(r,t),old.renderEffects(r,t));assert.deepEqual(current.renderAttachments(r,t),old.renderAttachments(r,t));}}
 const recipe=current.recipe(input('DPS','RAPIER','SCYTHE'),'THUNDER_THRUST');assert.equal(recipe.characterVersion,'character-presentation-3');assert.throws(()=>current.renderFrame({...recipe,characterVersion:'character-presentation-2'},0),/match/);
 const layers=current.renderAttachments(recipe,0),expected=hash(layers.head);layers.head.fill(0);assert.equal(hash(current.renderAttachments(recipe,0).head),expected);
});

test('large secondary equipment clears the unoccluded head through all role and main weapon topologies',()=>{
 let repaired=0;
 for(const actor of ['PLAYER','DPS','TANK','HEAL'] as const)for(const weapon of CHARACTER_WEAPONS)for(const sub of ['AXE_2H','SCYTHE'] as const){
  const i=input(actor,weapon,sub),skill=current.skills(actor,weapon)[0],r=current.recipe(i,skill),previous=old.recipe(i,skill);
  for(const time of [0,r.clock[2][0],r.impactAt,r.impactAt+r.stop+90,r.duration]){
   const layers=current.renderAttachments(r,time),frame=current.renderFrame(r,time,{effects:false}),before=old.renderFrame(previous,time,{effects:false}),g=frame.geometry;
   assert.equal(clearance(layers.head,layers.secondary),0,`${actor}/${weapon}/${sub}/${time}`);borders(layers.secondary);borders(frame.actor);
   for(const key of ['hand','shoulder','elbow','head','hips','rearFoot','frontFoot','tip','inner'] as const)assert.deepEqual(g[key],before.geometry[key],key);
   assert.deepEqual(frame.contact,before.contact);assert.equal(hash(layers.head),hash(old.renderAttachments(previous,time).head));
   assert.ok(Math.abs(Math.hypot(g.offHand![0]-g.offElbow![0],g.offHand![1]-g.offElbow![1])-18)<.02);assert.ok(Math.abs(Math.hypot(g.offElbow![0]-g.offShoulder![0],g.offElbow![1]-g.offShoulder![1])-17)<.02);
  }
  const prior=old.renderAttachments(previous,0);if(clearance(prior.head,prior.secondary)>0)repaired++;
 }
 assert.ok(repaired>0);
});

test('secondary grip stays connected and bounded across three attack paths and target sizes',()=>{
 for(const enemy of ['SLIME','WOLF','GOLEM'])for(const skill of current.skills('PLAYER','SWORD_1H'))for(const sub of ['AXE_2H','SCYTHE'] as const){
  const r=current.recipe(input('PLAYER','SWORD_1H',sub,enemy),skill);
  for(let t=0;t<=r.duration;t+=40){const f=current.renderFrame(r,t,{effects:false}),g=f.geometry,layers=current.renderAttachments(r,t);assert.equal(clearance(layers.head,layers.secondary),0,`${enemy}/${skill}/${sub}/${t}`);borders(f.actor);assert.ok(Math.abs(Math.hypot(g.offHand![0]-g.offElbow![0],g.offHand![1]-g.offElbow![1])-18)<.02);}
  assert.equal(hash(current.renderFrame(r,0).actor),hash(current.renderFrame(r,r.duration).actor));assert.equal(hash(current.renderFrame(r,r.impactAt).actor),hash(current.renderFrame(r,r.impactAt+r.stop-1).actor));
 }
});

test('rapier and katana retain their contact geometry while steel survives reduced sampling',()=>{
 const steel=(pixels:Uint8ClampedArray,scale:number,phase:number,handY:number)=>{let count=0;for(let y=0;y<Math.floor(224*scale);y++)for(let x=0;x<Math.floor(256*scale);x++){const sx=Math.floor((x+.5+phase)/scale),sy=Math.floor((y+.5+phase)/scale);if(sx>=256||sy>=handY-12)continue;const n=(sy*256+sx)*4;if(pixels[n+3]&&Math.min(pixels[n],pixels[n+1],pixels[n+2])>=140)count++;}return count;};
 for(const weapon of ['RAPIER','KATANA'] as const){
  const i=input('DPS',weapon),r=current.recipe(i,'FIRE_SWEEP'),a=old.recipe(i,'FIRE_SWEEP'),after=current.renderAttachments(r,0).main,before=old.renderAttachments(a,0).main;
  for(const t of [0,r.clock[2][0],r.impactAt,r.impactAt+r.stop+90,r.duration])assert.deepEqual(current.renderFrame(r,t).geometry,old.renderFrame(a,t).geometry);
  for(const scale of [.45,.613,.88]){let gain=0;for(const phase of [0,.25,.5,.75]){const b=steel(before,scale,phase,177),n=steel(after,scale,phase,177);assert.ok(n>=b,`${weapon}/${scale}/${phase}`);gain+=n-b;}assert.ok(gain>0,`${weapon}/${scale} has a stronger steel plane`);}
 }
});
