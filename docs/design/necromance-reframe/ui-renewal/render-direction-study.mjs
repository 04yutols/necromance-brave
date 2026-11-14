import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {CardinalCharacterPresentation,CardinalPixelStudio,renderEnemyFrame} from '../../../../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from '../../../../scripts/lib/pixel-apng.mjs';

// A design-only exporter. It creates no game save and writes only to a fresh output directory.
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=='--output')throw new Error('Use --output dist/necromance-verification/UNIQUE');
const output=resolve(root,args[1]);
if(!relative(join(root,'dist/necromance-verification'),output)||relative(join(root,'dist/necromance-verification'),output).startsWith('..'))throw new Error('Use a fresh verification directory');
await mkdir(output,{recursive:false});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths={catalog:'packages/ui-client/public/pixel-studio/catalog.json',rig:'packages/ui-client/public/pixel-studio/sword/polish-rig.json',template:'docs/design/necromance-reframe/ui-renewal/direction-study.html'};
const sourceBytes=Object.fromEntries(await Promise.all(Object.entries(paths).map(async([key,path])=>[key,await readFile(join(root,path))])));
const catalog=JSON.parse(sourceBytes.catalog),rig=JSON.parse(sourceBytes.rig),director=new CardinalCharacterPresentation(catalog,rig),studio=new CardinalPixelStudio(catalog);
const input={seed:7,actor:'PLAYER',weapon:'SWORD_1H',subjectId:'ur03-study-protagonist',itemId:'ur03-study-weapon',enemy:'WOLF',enemyId:'ur03-study-enemy'};
const recipe=director.recipe(input,'FIRE_SWEEP');
const shield=director.recipe({...input,weapon:'RAPIER',subEquipment:'SHIELD',subItemId:'ur03-study-shield'},'FIRE_SWEEP');
const actor=(r,t)=>director.renderActorPose(r,t).actor;
const wolfRecipe=studio.recipe({...input,weapon:'SWORD_1H'});
const armor=renderEnemyFrame('ARMOR','IDLE',200,0);
const sources={hero:{pixels:actor(recipe,0),width:256,height:224},attack:{pixels:actor(recipe,recipe.impactAt),width:256,height:224},shield:{pixels:actor(shield,0),width:256,height:224},wolf:{pixels:studio.renderEnemy(wolfRecipe,'IDLE'),width:256,height:224},armor};
let html=sourceBytes.template.toString('utf8');
const records=[];
for(const [key,{pixels,width,height}] of Object.entries(sources)){
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
  if(right<left)throw new Error('Empty design sample: '+key);
  const w=right-left+1,h=bottom-top+1,crop=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)crop.set(pixels.subarray(((top+y)*width+left)*4,((top+y)*width+right+1)*4),y*w*4);
  const png=encodePixelApng(w,h,[crop]);
  await writeFile(join(output,key+'.png'),png);
  html=html.replaceAll('{{'+key+'}}','data:image/png;base64,'+png.toString('base64'));
  records.push({key,sourceDimensions:[width,height],bounds:[left,top,right,bottom],rgbaSha256:sha(pixels),pngSha256:sha(png)});
}
if(/\{\{[a-z]+\}\}/.test(html))throw new Error('Unresolved design image');
await writeFile(join(output,'direction-study.html'),html);
await writeFile(join(output,'materials.json'),JSON.stringify({scope:'ART_DIRECTION_ONLY_NOT_NORMAL_RUNTIME',rulesetVersion:null,gameSaveCreated:false,sourcePaths:paths,sourceHashes:Object.fromEntries(Object.entries(sourceBytes).map(([key,bytes])=>[key,sha(bytes)])),characterVersion:director.version,characterDigest:director.digest,recipes:{hero:recipe,shield,wolf:wolfRecipe},samples:records,htmlSha256:sha(html)},null,2)+'\n');
console.log(JSON.stringify({output:relative(root,output),samples:records.length,html:'direction-study.html',scope:'ART_DIRECTION_ONLY_NOT_NORMAL_RUNTIME'}));
