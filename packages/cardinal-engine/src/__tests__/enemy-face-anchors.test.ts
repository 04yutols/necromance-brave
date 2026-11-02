import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CardinalEnemyPresentation,CardinalCharacterPresentation,NEW_ENEMY_ASSETS,CHARACTER_WEAPONS,extendEnemyCatalog,extendBossCatalog,type SwordRig,type StudioCatalog} from '../index.js';
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const catalog:StudioCatalog=extendBossCatalog(extendEnemyCatalog(read('../../../ui-client/public/pixel-studio/catalog.json'))),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),director=new CardinalCharacterPresentation(catalog,rig),enemies=new CardinalEnemyPresentation();
test('enemy number anchors follow visible head material across bodies and actions',()=>{
 for(const asset of NEW_ENEMY_ASSETS){const recipe=enemies.recipe({seed:76544,enemyId:asset,skeleton:`SKEL_${asset.replace('_LARGE','')}`,rank:asset.endsWith('_LARGE')?'ELITE':'NORMAL'});
  for(const[action,time]of [['IDLE',0],['ATTACK',Math.floor(recipe.impactAt*.65)],['ATTACK',recipe.impactAt],['HURT',70],['DEFEAT',100]] as const){
   const f=enemies.renderFrame(recipe,action,time),p=f.faceAnchor;assert.ok(p,asset);let visible=false;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const x=Math.round(p[0])+dx,y=Math.round(p[1])+dy;if(x>=0&&x<f.width&&y>=0&&y<f.height&&f.pixels[(y*f.width+x)*4+3])visible=true;}assert.ok(visible,`${asset}/${action}`);
  }
 }
});
test('seven main weapons and both large secondary parts preserve contacts and clear native bounds against six extended targets',()=>{
 for(const weapon of CHARACTER_WEAPONS)for(const subEquipment of ['AXE_2H','SCYTHE'] as const)for(const enemy of ['KOBOLD_LARGE','WRAITH_LARGE','PLANT_LARGE','DRAKE_LARGE','KOBOLD_LORD_SHIELD','KOBOLD_LORD_BLADE']){
  const r=director.recipe({seed:76544,actor:'PLAYER',weapon,subEquipment,subjectId:'PLAYER',itemId:`audit/main/${weapon}`,subItemId:`audit/sub/${subEquipment}`,floor:3,subFloor:3,enemy,enemyId:'audit-target'},director.skills('PLAYER',weapon)[0]);
  for(const t of [0,r.clock[2][0],r.impactAt,r.impactAt+r.stop+90,r.duration]){const f=director.renderFrame(r,t,{effects:false}),p=f.enemyFace;assert.ok(p,`${weapon}/${enemy}`);let visible=false;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const x=Math.round(p[0])+dx,y=Math.round(p[1])+dy;if(x>=0&&x<384&&y>=0&&y<256&&f.layers.enemy[(y*384+x)*4+3])visible=true;}assert.ok(visible,`${enemy} face projection`);
   for(let y=0;y<224;y++){assert.equal(f.actor[y*256*4+3],0);assert.equal(f.actor[(y*256+255)*4+3],0);}if(t===r.impactAt){const pose=catalog.enemies[enemy].poses.IDLE,x=f.contact[0]-f.enemyOffset[0]-pose.x,y=f.contact[1]-32-pose.y;assert.equal(catalog.enemies[enemy].palette[pose.pixels[y*pose.width+x]][3],255);assert.equal(f.geometry.rearFoot[1],208);assert.equal(f.geometry.frontFoot[1],208);}
  }
 }
});
