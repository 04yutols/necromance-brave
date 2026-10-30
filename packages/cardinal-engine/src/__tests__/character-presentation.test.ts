import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,CardinalCombatPresentation,COMBAT_LOADOUTS,CHARACTER_WEAPONS,type CharacterRole,type CharacterPresentationInput,type StudioCatalog,type SwordRig} from '../index.js';
import {characterEquipment} from '../visual/CharacterEquipmentParts.js';
import {CardinalVisualGenerator} from '../visual/CardinalVisualGenerator.js';
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),director=new CardinalCharacterPresentation(catalog,rig),legacy=new CardinalCombatPresentation(catalog,rig);
const input=(actor:CharacterRole='PLAYER',weapon:CharacterPresentationInput['weapon']='SWORD_1H',subEquipment:CharacterPresentationInput['subEquipment']='EMPTY',enemy='WOLF'):CharacterPresentationInput=>({seed:7,actor,weapon,subEquipment,subjectId:actor,itemId:`main/${weapon}`,subItemId:`sub/${subEquipment}`,floor:4,subFloor:3,enemy,enemyId:enemy});
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('existing accepted characters, weapons and motion retain their pixels',()=>{
 for(const[actor,weapon]of COMBAT_LOADOUTS)for(const skill of legacy.skills(actor,weapon)){
  const i=input(actor,weapon),a=legacy.recipe(i as Parameters<typeof legacy.recipe>[0],skill),b=director.recipe(i,skill);
  for(const time of [0,a.impactAt,a.impactAt+a.stop+60,a.duration])assert.equal(hash(director.renderFrame(b,time).pixels),hash(legacy.renderFrame(a,time).pixels),`${actor}/${weapon}/${skill}/${time}`);
 }
});

test('all four roles and seven actual main weapons preserve ground, contact and recovery on three target sizes',()=>{
 for(const actor of ['PLAYER','DPS','TANK','HEAL'] as const)for(const weapon of CHARACTER_WEAPONS)for(const enemy of ['SLIME','WOLF','GOLEM']){
  const i=input(actor,weapon,'EMPTY',enemy),r=director.recipe(i,director.skills(actor,weapon)[0]),idle=director.renderFrame(r,0,{effects:false}),hit=director.renderFrame(r,r.impactAt,{effects:false}),p=catalog.enemies[enemy].poses.IDLE,x=hit.contact[0]-hit.enemyOffset[0]-p.x,y=hit.contact[1]-32-p.y;
  assert.equal(r.character.weapon,weapon);assert.equal(catalog.enemies[enemy].palette[p.pixels[y*p.width+x]][3],255,`${actor}/${weapon}/${enemy}`);
  assert.equal(hit.geometry.rearFoot[1],208);assert.equal(hit.geometry.frontFoot[1],208);assert.equal(hash(hit.actor),hash(director.renderFrame(r,r.impactAt+r.stop-1).actor));assert.equal(hash(idle.actor),hash(director.renderFrame(r,r.duration,{effects:false}).actor));
  assert.ok(hit.actor.some((v,n)=>n%4===3&&v));
 }
});

test('every main and secondary topology keeps the actual gear and a connected second arm',()=>{
 for(const weapon of CHARACTER_WEAPONS)for(const sub of ['SHIELD',...CHARACTER_WEAPONS] as const){
  const i=input('PLAYER',weapon,sub),r=director.recipe(i,director.skills(i.actor,weapon)[0]);
  assert.equal(r.character.subItemId,`sub/${sub}`);assert.equal(r.character.subEquipment,sub);
  for(const time of [0,r.impactAt,r.impactAt+r.stop+90,r.duration]){
   const {geometry:g,actor}=director.renderFrame(r,time,{effects:false});assert.ok(g.offHand&&g.offElbow&&g.offShoulder);
   assert.ok(Math.abs(Math.hypot(g.offHand[0]-g.offElbow[0],g.offHand[1]-g.offElbow[1])-18)<.02);assert.ok(Math.abs(Math.hypot(g.offElbow[0]-g.offShoulder[0],g.offElbow[1]-g.offShoulder[1])-17)<.02);
   // No equipment may be clipped by the native character surface.
   for(let x=0;x<256;x++){assert.equal(actor[x*4+3],0);assert.equal(actor[((224-1)*256+x)*4+3],0);}for(let y=0;y<224;y++){assert.equal(actor[(y*256)*4+3],0);assert.equal(actor[(y*256+255)*4+3],0);}
  }
 }
});

test('new main tips and every secondary pivot lie on visible material, with distinct silhouettes',()=>{
 const hashes=new Set<string>();for(const type of [...CHARACTER_WEAPONS,'SHIELD'] as const){const p=characterEquipment(type,catalog,rig,CardinalVisualGenerator.weapon(type,4,7,`main/${type}`));assert.equal(p.palette[p.pixels[p.pivot[1]*p.width+p.pivot[0]]][3],255,type);assert.equal(p.palette[p.pixels[p.tip[1]*p.width+p.tip[0]]][3],255,type);hashes.add(JSON.stringify(p.pixels));}assert.equal(hashes.size,8);
});

test('stable subject identity keeps the face when equipment changes; healer is a separate material and hood',()=>{
 const head=(pixels:Uint8ClampedArray)=>{const a:number[]=[];for(let y=96;y<145;y++)for(let x=78;x<123;x++)a.push(...pixels.subarray((y*256+x)*4,(y*256+x)*4+4));return JSON.stringify(a);};
 const a=input(),b=input('PLAYER','RAPIER'),c=input('PLAYER','KATANA','SHIELD');const frames=[a,b,c].map(i=>director.renderFrame(director.recipe(i,'FIRE_SWEEP'),0,{effects:false}).actor);assert.equal(head(frames[0]),head(frames[1]));assert.equal(head(frames[0]),head(frames[2]));
 const d=input('DPS'),h=input('HEAL');assert.notEqual(head(director.renderFrame(director.recipe(d,'FIRE_SWEEP'),0).actor),head(director.renderFrame(director.recipe(h,'FIRE_SWEEP'),0).actor));
});

test('recipes reproduce after serialization, cache eviction and seeking; damaged identities are rejected',()=>{
 const i=input('HEAL','RAPIER','SHIELD'),r=director.recipe(i,'THUNDER_THRUST'),serialized=JSON.stringify(r),first=hash(director.renderFrame(r,310).actor);for(let n=0;n<15;n++)director.recipe({...input(),itemId:`evict/${n}`},'FIRE_SWEEP');director.renderFrame(r,700);assert.equal(hash(director.renderFrame(JSON.parse(serialized),310).actor),first);
 const f=director.renderFrame(r,310);f.actor.fill(0);assert.equal(hash(director.renderFrame(r,310).actor),first);assert.equal(JSON.stringify(r),serialized);
 for(const altered of [{...r,characterDigest:'bad'},{...r,character:{...r.character,subjectId:'changed'}},{...r,motion:{...r.motion,rigDigest:'bad'}}])assert.throws(()=>director.renderFrame(altered,0),/match/);
 assert.throws(()=>director.recipe({...i,subEquipment:'UNKNOWN' as any},'FIRE_SWEEP'),/loadout/);assert.throws(()=>director.recipe({...i,floor:0},'FIRE_SWEEP'),/floor/i);assert.throws(()=>director.recipe({...i,weapon:'MACE_2H'},'THUNDER_THRUST'),/skill/);
});

test('secondary item identity has its own accent stream and never changes the main scene identity',()=>{
 const i=input('PLAYER','SWORD_1H','SHIELD'),pixels=new Set<string>(),base=director.recipe(i,'FIRE_SWEEP').scene;
 for(let n=0;n<8;n++){const r=director.recipe({...i,subItemId:`shield/${n}`},'FIRE_SWEEP');assert.deepEqual(r.scene,base);pixels.add(hash(director.renderFrame(r,0,{effects:false}).actor));}
 assert.ok(pixels.size>1);
 const r=director.recipe(i,'FIRE_SWEEP');assert.throws(()=>director.renderEffects({...r,duration:r.duration+1},0),/match/);
});
