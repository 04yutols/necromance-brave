import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,extendBossCatalog,extendEnemyCatalog} from '../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';
import {attachmentMetrics} from './lib/attachment-metrics.mjs';

const root='docs/design/equipment-readability';await mkdir(root,{recursive:true});
const catalog=extendBossCatalog(extendEnemyCatalog(JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')))),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/polish-rig.json'));
const directors=[new CardinalCharacterPresentation(catalog,rig,'character-presentation-2'),new CardinalCharacterPresentation(catalog,rig,'character-presentation-3')],roles=['PLAYER','DPS','TANK','HEAL'],subs=['AXE_2H','SCYTHE'],weapons=['RAPIER','KATANA'],hash=p=>createHash('sha256').update(p).digest('hex');
const input=(actor,weapon,subEquipment='EMPTY')=>({seed:76544,actor,weapon,subEquipment,subjectId:actor,itemId:`audit/main/${weapon}`,subItemId:`audit/sub/${subEquipment}`,floor:3,subFloor:3,rarity:'COMMON',enemy:'WOLF',enemyId:'audit-target'});
function sheet(columns,rows){const width=columns*256,height=rows*224,pixels=new Uint8Array(width*height*4);for(let n=0;n<pixels.length;n+=4)pixels.set([28,39,43,255],n);return{width,height,pixels};}
function put(out,pixels,column,row){for(let y=0;y<224;y++)for(let x=0;x<256;x++){const n=(y*256+x)*4;if(pixels[n+3])out.pixels.set(pixels.subarray(n,n+4),((row*224+y)*out.width+column*256+x)*4);}}
const secondary=sheet(4,4),thin=sheet(4,4),mask=sheet(4,4),records=[],motions=[];
for(const [row,actor]of roles.entries())for(const [kind,items,out]of [['secondary',subs,secondary],['thin',weapons,thin]])for(const [col,item]of items.entries()){
 for(const [version,d]of directors.entries()){
  const i=input(actor,kind==='secondary'?'SWORD_1H':item,kind==='secondary'?item:'EMPTY'),recipe=d.recipe(i,'FIRE_SWEEP'),idle=d.renderFrame(recipe,0,{effects:false});put(out,idle.actor,col*2+version,row);
  const frames=[];for(const t of [0,recipe.clock[2][0],recipe.impactAt,recipe.impactAt+recipe.stop+90,recipe.duration]){
   const frame=d.renderFrame(recipe,t,{effects:false}),layers=d.renderAttachments(recipe,t),metrics=attachmentMetrics(layers);
   frames.push({time:t,actorHash:hash(frame.actor),mainHash:hash(layers.main),headHash:hash(layers.head),contact:frame.contact,geometry:frame.geometry,metrics});
   if(version&&kind==='secondary'&&(metrics.nearPixels||metrics.edgePixels))throw new Error(`Secondary clearance failed: ${actor}/${item}/${t}`);
   if(kind==='secondary'&&t===0){const colors=new Uint8ClampedArray(layers.head.length);for(let n=0;n<colors.length;n+=4){const h=layers.head[n+3],s=layers.secondary[n+3];if(h||s)colors.set(h&&s?[229,94,74,255]:h?[94,180,182,255]:[222,198,141,255],n);}put(mask,colors,col*2+version,row);}
  }
  records.push({kind,row,column:col*2+version,input:i,recipe,frames});
 }
}
for(const[name,out]of [['secondary-comparison',secondary],['thin-comparison',thin],['clearance',mask]])await writeFile(`${root}/${name}.png`,encodePixelApng(out.width,out.height,[out.pixels]));
for(const [name,i,skill]of [['dps-scythe',input('DPS','SWORD_1H','SCYTHE'),'FIRE_SWEEP'],['heal-katana-axe',input('HEAL','KATANA','AXE_2H'),'THUNDER_THRUST']])for(const[version,d]of directors.entries()){
 const recipe=d.recipe(i,skill),frames=[],times=[];for(let t=0;t<recipe.duration+160;t+=40){frames.push(d.renderFrame(recipe,t,{shake:false}).pixels);times.push(t);}const file=`motion-${name}-${version?'after':'before'}.png`;await writeFile(`${root}/${file}`,encodePixelApng(384,256,frames,40));motions.push({file,recipe,times});
}
await writeFile(`${root}/REVIEW.json`,JSON.stringify({seed:76544,roles,secondary:subs,weapons,versions:directors.map(d=>({version:d.version,digest:d.digest,brief:d.generationBrief()})),scope:'Four roles, two large secondary silhouettes and two thin primary weapons. Same source identities and five key times. Background and reduced-scale checks are recorded separately.',maskLegend:{head:'teal',secondary:'sand',overlap:'red',padding:2},records,motions},null,2)+'\n');
console.log(JSON.stringify({root,loadoutsPerVersion:records.length/2,frames:records.reduce((n,r)=>n+r.frames.length,0),motions:motions.length}));
