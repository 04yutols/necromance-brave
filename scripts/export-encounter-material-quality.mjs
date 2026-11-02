import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,CHARACTER_WEAPONS,extendBossCatalog,extendEnemyCatalog} from '../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';
const root='docs/design/encounter-material-quality';await mkdir(root,{recursive:true});
const catalog=extendBossCatalog(extendEnemyCatalog(JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')))),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/polish-rig.json')),d=new CardinalCharacterPresentation(catalog,rig),targets=['KOBOLD_LARGE','WRAITH_LARGE','PLANT_LARGE','DRAKE_LARGE','KOBOLD_LORD_SHIELD','KOBOLD_LORD_BLADE'],records=[],hash=p=>createHash('sha256').update(p).digest('hex');
const input=(actor,weapon,subEquipment,enemy)=>({seed:76544,actor,weapon,subEquipment,subjectId:actor,itemId:`audit/main/${weapon}`,subItemId:`audit/sub/${subEquipment}`,floor:3,subFloor:3,enemy,enemyId:'audit-target'});
for(const weapon of CHARACTER_WEAPONS)for(const sub of ['AXE_2H','SCYTHE'])for(const enemy of targets){
 const recipe=d.recipe(input('PLAYER',weapon,sub,enemy),d.skills('PLAYER',weapon)[0]),frames=[];
 for(const time of [0,recipe.clock[2][0],recipe.impactAt,recipe.impactAt+recipe.stop+90,recipe.duration]){const f=d.renderFrame(recipe,time,{effects:false});frames.push({time,actorHash:hash(f.actor),enemyHash:hash(f.layers.enemy),contact:f.contact,enemyFace:f.enemyFace,enemyOffset:f.enemyOffset,geometry:f.geometry});}
 records.push({recipe,frames});
}
const width=384*6,height=256*4,roles=[['PLAYER','RAPIER','DAGGER'],['DPS','KATANA','SHIELD'],['TANK','AXE_2H','SCYTHE'],['HEAL','SCYTHE','AXE_2H']],samples=[];
for(const phase of ['idle','contact']){const pixels=new Uint8Array(width*height*4);for(const[row,[actor,weapon,sub]]of roles.entries())for(const[column,enemy]of targets.entries()){const recipe=d.recipe(input(actor,weapon,sub,enemy),d.skills(actor,weapon)[0]),time=phase==='idle'?0:recipe.impactAt,f=d.renderFrame(recipe,time,{shake:false,effects:false});for(let y=0;y<256;y++)pixels.set(f.pixels.subarray(y*384*4,(y+1)*384*4),((row*256+y)*width+column*384)*4);samples.push({row,column,phase,recipe,time,frameHash:hash(f.pixels)});}await writeFile(`${root}/native-${phase}.png`,encodePixelApng(width,height,[pixels]));}
await writeFile(`${root}/NATIVE.json`,JSON.stringify({seed:76544,targets,roles,version:d.version,digest:d.digest,brief:d.generationBrief(),scope:'Native drawing topology audit, not a claim of legal game equipment for all combinations.',records,samples},null,2)+'\n');console.log(JSON.stringify({root,loadouts:records.length,nativeFrames:records.length*5,samples:samples.length}));
