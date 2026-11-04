import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCombatRig,CardinalCombatPresentation,type StudioCatalog,type SwordRig} from '../index.js';
import {COMBAT_HEAD_SOURCES} from '../visual/CombatHeadParts.js';
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const catalog:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),template:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json');
const headHash=(actor:'DPS'|'TANK',data=catalog)=>{const rig=createCombatRig(data,template,actor,actor==='DPS'?'SWORD_1H':'AXE_2H');return createHash('sha256').update(JSON.stringify({part:rig.parts.HEAD,palette:rig.headPalette})).digest('hex');};

test('reviewed attack heads retain the right-facing gaze and open-eye artwork',()=>{
 // Visually reviewed native pixels, including both open eyes on TANK.
 assert.equal(headHash('DPS'),'885f448623d624dc3d04ec822859ef3c20e50581cd86c2b93a2ab36eb1a4d114');
 assert.equal(headHash('TANK'),'fe3fbdbbe9e2c10185d07f1d24d135f2ba02c91996f751d7547fe1e05c2fde43');
 for(const actor of ['DPS','TANK'] as const){assert.equal(COMBAT_HEAD_SOURCES[actor].pose,'STRIKE');const rig=createCombatRig(catalog,template,actor,actor==='DPS'?'SWORD_1H':'AXE_2H');assert.deepEqual(rig.parts.HEAD.pivot,template.parts.HEAD.pivot);assert.ok(rig.parts.HEAD.pixels.slice(48*66).every(p=>p===0),'Hands, shoulders and chest must not enter the head layer');}
});

test('idle and hurt expressions cannot silently become the combat head',()=>{
 const poisoned=structuredClone(catalog);for(const actor of ['DPS','TANK'] as const){const spec=COMBAT_HEAD_SOURCES[actor],rig=poisoned.actors[actor].rigs[spec.rig]!;rig.IDLE.pixels.fill(0);rig.HURT.pixels.fill(0);assert.equal(headHash(actor,poisoned),headHash(actor));Reflect.deleteProperty(rig,'STRIKE');assert.throws(()=>createCombatRig(poisoned,template,actor,actor==='DPS'?'SWORD_1H':'AXE_2H'),/Missing reviewed combat head/);}
});

test('each supported attack keeps the reviewed head facing the enemy through recovery',()=>{
 const d=new CardinalCombatPresentation(catalog,template);for(const[actor,weapon]of [['DPS','SWORD_1H'],['TANK','AXE_2H'],['TANK','SCYTHE']] as const)for(const skill of d.skills(actor,weapon)){
  const r=d.recipe({seed:7,actor,weapon,enemy:'GOLEM',subjectId:actor,itemId:weapon,enemyId:'GOLEM'},skill);
  for(const t of [0,150,r.impactAt-20,r.impactAt,r.impactAt+r.stop+100,r.duration]){const f=d.renderFrame(r,t,{shake:false});assert.ok(Math.abs(f.geometry.headAngle??0)<20);const off=d.renderFrame(r,t,{effects:false});for(let n=0;n<f.layers.actor.length;n+=4)if(f.layers.actor[n+3])assert.deepEqual(f.pixels.subarray(n,n+4),off.pixels.subarray(n,n+4));}
 }
});
