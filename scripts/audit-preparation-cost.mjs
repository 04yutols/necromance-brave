import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {CardinalSkillDirector,CardinalCharacterPresentation,CardinalPixelStudio,extendEnemyCatalog,extendBossCatalog,SIGNATURE_SKILLS,BOSS_ASSETS} from '../packages/cardinal-engine/dist/index.js';
const stage=process.argv[2];assert(['before','after'].includes(stage));
const root=new URL('../docs/design/device-quality/preparation-cost/',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,import.meta.url),'utf8')),hash=b=>createHash('sha256').update(b).digest('hex'),timings=[];
const measure=(name,fn)=>{const start=performance.now(),value=fn();timings.push({name,elapsedMs:performance.now()-start});return value;};
const source=await read('../packages/ui-client/public/pixel-studio/catalog.json'),rig=await read('../packages/ui-client/public/pixel-studio/sword/polish-rig.json');
const enemyCatalog=measure('extendEnemyCatalog',()=>extendEnemyCatalog(source)),catalog=measure('extendBossCatalog',()=>extendBossCatalog(enemyCatalog));
// Reproduce the production material constructor order. Timings include all setup work.
measure('CardinalCharacterPresentation',()=>new CardinalCharacterPresentation(catalog,rig));
measure('CardinalPixelStudio',()=>new CardinalPixelStudio(catalog));
const records=[];
for(const [name,materials,enemies]of [['source',source,['SLIME','WOLF','GOLEM']],['extended',catalog,['WYVERN','DEMON',...BOSS_ASSETS]]]){
 const director=measure(`CardinalSkillDirector/${name}`,()=>new CardinalSkillDirector(materials,rig)),actor='PLAYER',weapon='SWORD_1H';
 for(const enemy of enemies){
  assert(Object.hasOwn(materials.enemies,enemy));
  for(const skill of SIGNATURE_SKILLS)for(const tier of [1,2,3]){
   const recipe=director.recipe({seed:76544,actor,weapon,enemy,subjectId:actor,itemId:`preparation/${weapon}`,enemyId:`preparation/${enemy}`},skill,tier),frames=[];
   for(const time of [0,recipe.impactAt-1,recipe.impactAt,recipe.impactAt+Math.floor(recipe.stop/2),recipe.impactAt+recipe.stop,recipe.duration])for(const effects of [false,true]){
    const {pixels,actor:pixelsActor,...metadata}=director.renderFrame(recipe,time,effects);
    frames.push({time,effects,pixels:hash(pixels),actor:hash(pixelsActor),metadata});
   }
   records.push({catalog:name,recipe,frames});
  }
 }
}
const golden=await read('../docs/verification/skill-director-audit.json'),director=new CardinalSkillDirector(source,rig);
for(const row of golden.rows){
 const recipe=director.recipe({seed:row.tier===3?9001:7,actor:'PLAYER',enemy:row.enemy,weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:`studio/${row.enemy}`},row.skill,row.tier),frame=director.renderFrame(recipe,row.time);
 assert.equal(hash(frame.pixels),row.sha256);assert.equal(frame.stage,row.stage);
}
const sources={};for(const name of ['CardinalSkillDirector','CardinalCharacterPresentation','CardinalPixelStudio'])sources[name]=hash(await readFile(new URL(`../packages/cardinal-engine/src/visual/${name}.ts`,import.meta.url)));
if(stage==='after')assert.deepEqual(records,(await read('../docs/design/device-quality/preparation-cost/before/engine.json')).records);
await mkdir(new URL(stage+'/',root),{recursive:true});
await writeFile(new URL(stage+'/engine.json',root),JSON.stringify({version:'preparation-cost-audit-1',scope:'LOCAL_NODE_PREFLIGHT',sources,timings,existingSignatureGoldenFrames:golden.rows.length,records},null,2)+'\n');
console.log(JSON.stringify({stage,recipes:records.length,frames:records.reduce((n,r)=>n+r.frames.length,0),existingSignatureGoldenFrames:golden.rows.length,parity:stage==='after',timings}));
