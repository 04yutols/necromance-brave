import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalSwordStudy,CardinalPixelStudio,extendBossCatalog,extendEnemyCatalog} from '../packages/cardinal-engine/dist/index.js';

const stage=process.argv[2];assert(['before','after'].includes(stage));
const root=new URL('../docs/design/device-quality/command-phases/outline/',import.meta.url);
if(stage==='before')assert(!existsSync(new URL('before.json',root)),'Baseline already exists; use after to compare.');
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const catalog=extendBossCatalog(extendEnemyCatalog(await read('../packages/ui-client/public/pixel-studio/catalog.json')));
const rig=await read('../packages/ui-client/public/pixel-studio/sword/polish-rig.json');
const baseline=new CardinalPixelStudio(catalog),digest=p=>createHash('sha256').update(p).digest('hex'),rows=[],constructors=[];
for(const [motion,edition]of [['REFERENCE','CLASSIC'],['THRUST','CLASSIC'],['THRUST','POLISHED'],['CROSSCUT','POLISHED'],['OVERHEAD','POLISHED'],['SWEEP','HORIZONTAL'],['TRIPLE','POLISHED']]){
 const start=performance.now(),study=new CardinalSwordStudy(catalog,rig,motion,edition,false,undefined,baseline);constructors.push({motion,edition,wallMs:performance.now()-start});
 for(const enemy of Object.keys(catalog.enemies)){
  const recipe=study.recipe({seed:76544,actor:'PLAYER',weapon:'SWORD_1H',enemy,subjectId:'PLAYER',itemId:'outline/weapon',enemyId:`outline/${enemy}`});
  for(const time of [0,319,320,367,535,760]){
   const frame=study.renderFrame(recipe,time);rows.push({motion,edition,enemy,time,recipe,pixels:digest(frame.pixels),actor:digest(frame.actor),geometry:frame.geometry,contact:frame.contact,enemyOffset:frame.enemyOffset,enemyPose:frame.enemyPose,enemyBounds:frame.enemyBounds??null});
  }
 }
}
if(stage==='after'){const before=await readFile(new URL('before.json',root),'utf8');assert.deepEqual(rows,JSON.parse(before).rows);}
await mkdir(root,{recursive:true});await writeFile(new URL(`${stage}.json`,root),JSON.stringify({version:'sword-outline-comparison-1',scope:'LOCAL_RENDER_EQUIVALENCE_NOT_DEVICE_PERFORMANCE',stage,enemyCount:Object.keys(catalog.enemies).length,frameCount:rows.length,matchedBefore:stage==='after',constructors,rowsSha256:digest(JSON.stringify(rows)),...(stage==='before'?{rows}:{})},null,2)+'\n');
console.log(JSON.stringify({stage,enemies:Object.keys(catalog.enemies).length,frames:rows.length,matchedBefore:stage==='after',constructors}));
