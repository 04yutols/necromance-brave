import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalSwordStudy,CardinalPixelStudio,extendBossCatalog,extendEnemyCatalog,type StudioCatalog} from '../index.js';

const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const source:StudioCatalog=extendBossCatalog(extendEnemyCatalog(read('../../../ui-client/public/pixel-studio/catalog.json')));
const rig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json');
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');

test('compact outlines reproduce the pixel scan including empty rows and the twelve-row fallback',()=>{
 const catalog=structuredClone(source),wolf=catalog.enemies.WOLF;
 for(const pose of Object.values(wolf.poses)){pose.pixels.fill(0);pose.pixels[2*pose.width+5]=1;pose.pixels[(pose.height-3)*pose.width+9]=1;}
 const study=new CardinalSwordStudy(catalog,rig,'THRUST','POLISHED',true),recipe=study.recipe({seed:7,actor:'PLAYER',weapon:'SWORD_1H',enemy:'WOLF',subjectId:'PLAYER',itemId:'outline',enemyId:'outline/WOLF'});
 for(const [enemy,e] of Object.entries(catalog.enemies))for(const name of ['IDLE','HURT','RECOVER'] as const){
  const pose=e.poses[name];
  for(let y=pose.y-14;y<pose.y+pose.height+14;y++){
   let expected=pose.x,found=false;const row=Math.round(y)-pose.y;
   for(let delta=0;delta<12&&!found;delta++)for(const yy of delta?[row-delta,row+delta]:[row]){
    if(found||yy<0||yy>=pose.height)continue;
    for(let x=0;x<pose.width;x++)if(e.palette[pose.pixels[yy*pose.width+x]][3]){expected=pose.x+x;found=true;break;}
   }
   assert.equal((study as any).frontAt({...recipe,scene:{...recipe.scene,enemy}},name,y),expected,`${enemy}/${name}/${y}`);
  }
 }
});

test('caller mutations cannot alter a study snapshot and invalid source pixels are still rejected',()=>{
 const catalog=structuredClone(source),study=new CardinalSwordStudy(catalog,rig,'THRUST','POLISHED',true),recipe=study.recipe({seed:7,actor:'PLAYER',weapon:'SWORD_1H',enemy:'DEMON',subjectId:'PLAYER',itemId:'outline',enemyId:'outline/DEMON'});
 const before=study.renderFrame(recipe,320),geometry=structuredClone(before.geometry),digest=hash(before.pixels);
 catalog.enemies.DEMON.poses.IDLE.x+=100;catalog.enemies.DEMON.poses.IDLE.pixels.fill(0);catalog.enemies.DEMON.palette.forEach(c=>c.fill(0));
 assert.deepEqual(study.renderFrame(recipe,320).geometry,geometry);assert.equal(hash(study.renderFrame(recipe,320).pixels),digest);
 const invalid=structuredClone(source);invalid.enemies.WOLF.poses.IDLE.pixels[0]=99999;assert.throws(()=>new CardinalSwordStudy(invalid,rig),/studio layer/);
 // A shared validated renderer retains the original recipe contract and isolated output.
 const shared=new CardinalPixelStudio(source),reuse=new CardinalSwordStudy(source,rig,'THRUST','POLISHED',true,undefined,shared);
 assert.deepEqual(reuse.recipe(recipe.scene),recipe);assert.equal(hash(reuse.renderFrame(recipe,320).pixels),digest);
 before.pixels.fill(0);assert.equal(hash(reuse.renderFrame(recipe,320).pixels),digest);
});
