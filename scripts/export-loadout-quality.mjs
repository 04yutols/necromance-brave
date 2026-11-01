import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,CHARACTER_WEAPONS,extendBossCatalog,extendEnemyCatalog} from '../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';

const root='docs/design/loadout-quality';await mkdir(root,{recursive:true});
const catalog=extendBossCatalog(extendEnemyCatalog(JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')))),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/polish-rig.json'));
const directors=[new CardinalCharacterPresentation(catalog,rig,'character-presentation-1'),new CardinalCharacterPresentation(catalog,rig,'character-presentation-2')],roles=['PLAYER','DPS','TANK','HEAL'],subs=['SHIELD',...CHARACTER_WEAPONS],hash=p=>createHash('sha256').update(p).digest('hex');
const input=(actor,weapon,subEquipment='EMPTY',enemy='WOLF')=>({seed:76544,actor,weapon,subEquipment,subjectId:actor,itemId:`audit/main/${weapon}`,subItemId:`audit/sub/${subEquipment}`,floor:3,subFloor:3,rarity:'COMMON',enemy,enemyId:'audit-target'});
function sheet(columns,rows){const width=columns*256,height=rows*224,pixels=new Uint8Array(width*height*4);for(let n=0;n<pixels.length;n+=4)pixels.set([28,39,43,255],n);return{width,height,pixels};}
function put(out,pixels,column,row){for(let y=0;y<224;y++)for(let x=0;x<256;x++){const n=(y*256+x)*4;if(pixels[n+3])out.pixels.set(pixels.subarray(n,n+4),((row*224+y)*out.width+column*256+x)*4);}}
const cases=[...roles.flatMap(actor=>CHARACTER_WEAPONS.map(weapon=>input(actor,weapon))),...subs.flatMap(sub=>CHARACTER_WEAPONS.map(weapon=>input('PLAYER',weapon,sub)))],records=[];
for(const [index,d]of directors.entries()){
 const main=sheet(7,4),secondary=sheet(7,8),name=index?'after':'before';
 for(const[i,c]of cases.entries()){
  const recipe=d.recipe(c,d.skills(c.actor,c.weapon)[0]),frame=d.renderFrame(recipe,0,{effects:false});
  if(i<28)put(main,frame.actor,i%7,Math.floor(i/7));else put(secondary,frame.actor,(i-28)%7,Math.floor((i-28)/7));
  records.push({version:name,index:i,input:c,recipe,idleHash:hash(frame.actor),geometry:frame.geometry});
 }
 for(const [kind,out]of [['main',main],['secondary',secondary]])await writeFile(`${root}/${kind}-${name}.png`,encodePixelApng(out.width,out.height,[out.pixels]));
}
const comparison=sheet(3,4),motions=[],faceAudit=[];
for(const [row,actor]of roles.entries()){
 const i=input(actor,'AXE_2H'),reference=directors[1].renderFrame(directors[1].recipe({...i,weapon:'SWORD_1H'},'FIRE_SWEEP'),0).actor,counts=[];
 for(const [column,d]of directors.entries()){
  const recipe=d.recipe(i,'HEAVY_CLEAVE'),idle=d.renderFrame(recipe,0,{effects:false});put(comparison,idle.actor,column,row);
  let changed=0;for(let y=96;y<146;y++)for(let x=78;x<134;x++){const n=(y*256+x)*4;if(reference[n+3]&&idle.actor.subarray(n,n+4).some((v,j)=>v!==reference[n+j]))changed++;}counts.push(changed);
  if(column===1){const frames=[],times=[];for(let t=0;t<recipe.duration+160;t+=40){frames.push(d.renderFrame(recipe,t,{shake:false}).pixels);times.push(t);}const file=`${actor.toLowerCase()}-axe.png`;await writeFile(`${root}/${file}`,encodePixelApng(384,256,frames,40));motions.push({file,recipe,times});}
 }
 put(comparison,reference,2,row);faceAudit.push({actor,before:counts[0],after:counts[1]});
}
await writeFile(`${root}/axe-comparison.png`,encodePixelApng(comparison.width,comparison.height,[comparison.pixels]));
await writeFile(`${root}/REVIEW.json`,JSON.stringify({seed:76544,roles,weapons:CHARACTER_WEAPONS,secondary:subs,scope:'28 role/main combinations and 56 PLAYER main/secondary combinations per version. Rendering topology fixtures, not a claim that every combination is legal gameplay equipment.',versions:directors.map(d=>({version:d.version,digest:d.digest,brief:d.generationBrief()})),faceMask:{bounds:[78,96,134,146],method:'Compare only opaque reference head pixels; reference is the same subject holding SWORD_1H.',results:faceAudit},records,motions},null,2)+'\n');
console.log(JSON.stringify({root,loadoutsPerVersion:cases.length,faceAudit}));
