import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,CHARACTER_WEAPONS} from '../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';
const root='docs/design/character-loadouts';await mkdir(root,{recursive:true});
const catalog=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/polish-rig.json')),director=new CardinalCharacterPresentation(catalog,rig,'character-presentation-1'),roles=['PLAYER','DPS','TANK','HEAL'],rows=[...roles.map(actor=>CHARACTER_WEAPONS.map(weapon=>({actor,weapon,subEquipment:'EMPTY'}))),['SHIELD',...CHARACTER_WEAPONS].map(subEquipment=>({actor:'PLAYER',weapon:'SWORD_1H',subEquipment}))],width=2048,height=880,sheet=new Uint8Array(width*height*4),manifest=[];
for(let n=0;n<sheet.length;n+=4)sheet.set([28,39,43,255],n);
for(const[row,items]of rows.entries())for(const[col,item]of items.entries()){
 const input={seed:76544,subjectId:item.actor,itemId:`review/${item.weapon}`,subItemId:`review/sub/${item.subEquipment}`,floor:3,subFloor:3,enemy:'WOLF',enemyId:'review-target',...item},recipe=director.recipe(input,director.skills(item.actor,item.weapon)[0]),pixels=director.renderFrame(recipe,0,{effects:false}).actor;
 for(let y=0;y<168;y++)for(let x=0;x<256;x++){const p=((y+56)*256+x)*4;if(pixels[p+3])sheet.set(pixels.subarray(p,p+4),((row*176+y)*width+col*256+x)*4);}
 manifest.push({row,col,input,recipe,sha256:createHash('sha256').update(pixels).digest('hex')});
}
await writeFile(`${root}/loadouts.png`,encodePixelApng(width,height,[sheet],32));
const previews=[];
for(const[actor,weapon,subEquipment,skill]of [['PLAYER','KATANA','EMPTY','FIRE_SWEEP'],['DPS','RAPIER','DAGGER','THUNDER_THRUST'],['TANK','MACE_2H','EMPTY','HEAVY_CLEAVE'],['HEAL','SWORD_1H','SHIELD','FIRE_SWEEP']]){
 const recipe=director.recipe({seed:76544,actor,weapon,subEquipment,subjectId:actor,itemId:`review/${weapon}`,subItemId:`review/sub/${subEquipment}`,enemy:'WOLF',enemyId:'review-target'},skill),frames=[];
 for(let time=0;time<recipe.duration+200;time+=40)frames.push(director.renderFrame(recipe,time,{shake:false}).pixels);
 const name=`${actor.toLowerCase()}-${weapon.toLowerCase()}`;await writeFile(`${root}/${name}.png`,encodePixelApng(384,256,frames,40));previews.push({name,recipe});
}
await writeFile(`${root}/REVIEW.json`,JSON.stringify({version:director.version,digest:director.digest,brief:director.generationBrief(),loadouts:manifest,previews},null,2)+'\n');
console.log(JSON.stringify({path:`${root}/loadouts.png`,loadouts:manifest.length,previews:previews.length}));
