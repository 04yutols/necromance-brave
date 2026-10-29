import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalCombatPresentation,CardinalSkillDirector,CardinalSwordStudy,createCombatRig,COMBAT_LOADOUTS,type StudioCatalog,type SwordRig} from '../index.js';
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),director=new CardinalCombatPresentation(catalog,rig);
const input=(actor='PLAYER',weapon:'SWORD_1H'|'AXE_2H'|'SCYTHE'='SWORD_1H',enemy='WOLF')=>({seed:7,actor,weapon,enemy,subjectId:`${actor}/pixel-studio`,itemId:`studio/${weapon}`,enemyId:`studio/${enemy}`});
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('the restored signature renderer retains all accepted source pixels',()=>{
 const original=read('../../../../docs/design/skill-director/recipes.json'),d=new CardinalSkillDirector(catalog,rig);assert.equal(d.libraryDigest,original.libraryDigest);
 for(const clip of original.clips)for(const f of clip.hashes)assert.equal(hash(d.renderFrame(clip.recipe,f.time).pixels),f.sha256);
});

test('supported roles and weapons retain real blade contact, hitstop, settled pixels and bounded reaction',()=>{
 for(const[actor,weapon]of COMBAT_LOADOUTS)for(const skill of director.skills(actor,weapon))for(const enemy of ['SLIME','WOLF','GOLEM'])for(const tier of [1,3] as const){
  const r=director.recipe(input(actor,weapon,enemy),skill,tier),hit=director.renderFrame(r,r.impactAt,{shake:false}),pose=catalog.enemies[enemy].poses.IDLE,x=hit.contact[0]-hit.enemyOffset[0]-pose.x,y=hit.contact[1]-32-pose.y;
  assert.equal(catalog.enemies[enemy].palette[pose.pixels[y*pose.width+x]][3],255,`${actor}/${weapon}/${enemy}`);assert.equal(hash(hit.actor),hash(director.renderFrame(r,r.impactAt+r.stop-1).actor));assert.equal(director.renderFrame(r,r.impactAt-1).stage,'RELEASE');assert.equal(director.renderFrame(r,r.impactAt+r.stop).stage,'AFTERMATH');
  assert.equal(hash(director.renderFrame(r,r.duration+200).pixels),hash(director.renderFrame(r,0,{effects:false}).pixels));
  for(const t of [r.impactAt+r.stop,r.impactAt+r.stop+50,r.impactAt+r.stop+140]){const f=director.renderFrame(r,t,{shake:false});assert.ok(f.enemyBounds.left>0&&f.enemyBounds.right<383&&f.enemyBounds.top>0&&f.enemyBounds.bottom<255);assert.equal(f.geometry.rearFoot[1],208);}
  assert.equal(Object.hasOwn(hit.geometry,'bodyYaw'),false);
 }
 assert.throws(()=>director.recipe(input('TANK','AXE_2H'),'THUNDER_THRUST'),/pairing/);
});

test('retargeted two-hand grips stay on the shaft with connected IK for the full native timeline',()=>{
 for(const[actor,weapon]of COMBAT_LOADOUTS.filter(([,w])=>w!=='SWORD_1H')){const skill=director.skills(actor,weapon)[0],r=director.recipe(input(actor,weapon),skill),retarget=createCombatRig(catalog,rig,actor,weapon),s=new CardinalSwordStudy(catalog,retarget,r.motion.motion!.style,r.motion.motion!.style==='SWEEP'?'HORIZONTAL':'POLISHED',true,r.motion.accent!.style);
  assert.ok(retarget.offhand);assert.ok(retarget.weapon.palette[retarget.weapon.pixels[retarget.offhand![1]*retarget.weapon.width+retarget.offhand![0]]][3]);
  for(let time=0;time<=760;time++){const g=s.sample(r.motion,time);assert.ok(g.offHand&&g.offElbow&&g.offShoulder);assert.ok(Math.abs(Math.hypot(g.offHand![0]-g.offElbow![0],g.offHand![1]-g.offElbow![1])-18)<.02,`${actor}/${weapon}/${time}`);assert.ok(Math.abs(Math.hypot(g.offElbow![0]-g.offShoulder![0],g.offElbow![1]-g.offShoulder![1])-17)<.02);}
 }
});

test('effect silhouettes remain distinct, protect the actor, and use one bounded camera impulse',()=>{
 for(const skill of ['FIRE_SWEEP','THUNDER_THRUST','HEAVY_CLEAVE'] as const){const r=director.recipe(input(),skill),t=r.impactAt+8,on=director.renderFrame(r,t,{shake:false}),off=director.renderFrame(r,t,{effects:false});assert.notEqual(hash(on.pixels),hash(off.pixels));
  for(let n=0;n<on.layers.actor.length;n+=4)if(on.layers.actor[n+3])assert.deepEqual(on.pixels.subarray(n,n+4),on.layers.actor.subarray(n,n+4));
  for(let age=0;age<100;age+=5){const f=director.renderFrame(r,r.impactAt+age);assert.ok(Math.abs(f.camera[0])<=2&&Math.abs(f.camera[1])<=1);assert.deepEqual(director.renderFrame(r,r.impactAt+age,{shake:false}).camera,[0,0]);}
  assert.deepEqual(director.renderFrame(r,r.impactAt+100).camera,[0,0]);assert.equal(director.generationBrief(skill).residueLimit,5);
 }
});

test('simultaneous and repeated casts protect faces, preserve focus and reject lane overlaps',()=>{
 const fire=director.recipe(input(),'FIRE_SWEEP'),thunder=director.recipe(input('DPS'),'THUNDER_THRUST'),heavy=director.recipe(input('TANK','AXE_2H','GOLEM'),'HEAVY_CLEAVE'),casts=[{id:'F0',start:260,lane:0 as const,recipe:fire},{id:'D0',start:480,lane:1 as const,recipe:thunder},{id:'T0',start:0,lane:2 as const,recipe:heavy},{id:'F1',start:2060,lane:0 as const,recipe:fire}],r=director.encounter(casts,'F0');
 for(const time of [0,759,760,785,900,2580,r.duration]){const f=director.renderEncounter(r,time,{shake:false});for(const l of f.layers)for(let n=0;n<l.frame.layers.actor.length/4;n++)if(l.frame.layers.actor[n*4+3]&&Math.floor(n/384)>=l.frame.geometry.head[1]+2&&Math.floor(n/384)<l.frame.geometry.head[1]+27){const x=n%384,y=Math.floor(n/384)+l.dy;if(y>=0&&y<448)assert.deepEqual(f.pixels.subarray((y*384+x)*4,(y*384+x)*4+4),l.frame.layers.actor.subarray(n*4,n*4+4));}}
 assert.equal(director.renderEncounter(r,2580).activeCasts.find(c=>c.id==='F1')!.secondary,false);assert.ok(Math.abs(director.renderEncounter(r,760).camera[0])<=2);
 assert.throws(()=>director.encounter([...casts,{...casts[0],id:'overlap',start:300}],'F0'),/overlap/);
 const altered=structuredClone(r);altered.casts[0].recipe.cues[0].seed=0;assert.throws(()=>director.renderEncounter(altered,0),/match/);
});

test('seeking and saved recipes reproduce frames while bad versions and mutable outputs cannot change them',()=>{
 const r=director.recipe(input('DPS'),'FIRE_SWEEP'),first=hash(director.renderFrame(r,550).pixels);director.renderFrame(r,0);director.renderFrame(r,1000);assert.equal(hash(director.renderFrame(JSON.parse(JSON.stringify(r)),550).pixels),first);
 const f=director.renderFrame(r,550);f.pixels.fill(0);f.actor.fill(0);assert.equal(hash(director.renderFrame(r,550).pixels),first);assert.throws(()=>director.renderFrame({...r,libraryDigest:'altered'},550),/match/);assert.throws(()=>director.renderFrame(r,.5),/time/);
});
