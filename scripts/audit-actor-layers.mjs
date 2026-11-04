import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {CardinalCharacterPresentation,CHARACTER_WEAPONS,BOSS_ASSETS,extendBossCatalog,extendEnemyCatalog} from '../packages/cardinal-engine/dist/index.js';
const stage=process.argv[2];if(!['before','after'].includes(stage))throw new Error('Use before or after');
const root=new URL('../docs/design/device-quality/actor-cost/',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,import.meta.url),'utf8')),hash=b=>createHash('sha256').update(b).digest('hex');
const catalog=extendBossCatalog(extendEnemyCatalog(await read('../packages/ui-client/public/pixel-studio/catalog.json'))),rig=await read('../packages/ui-client/public/pixel-studio/sword/polish-rig.json'),enemies=['WOLF','WYVERN','PLANT',BOSS_ASSETS[0]],records=[];
const plain=v=>JSON.parse(JSON.stringify(v)),frameRecord=f=>{const{pixels,actor,layers,...metadata}=f;return{pixels:hash(pixels),actor:hash(actor),layers:Object.fromEntries(Object.entries(layers).map(([k,p])=>[k,hash(p)])),metadata:plain(metadata)};};
for(const version of ['character-presentation-1','character-presentation-2','character-presentation-3']){
 const d=new CardinalCharacterPresentation(catalog,rig,version);
 for(const role of ['PLAYER','DPS','TANK','HEAL'])for(const [wi,weapon]of CHARACTER_WEAPONS.entries())for(const [ei,enemy]of enemies.entries()){
  const skills=d.skills(role,weapon),recipe=d.recipe({seed:76544,actor:role,weapon,subEquipment:['EMPTY','SHIELD','AXE_2H'][(wi+ei)%3],floor:4,subFloor:3,subjectId:role,itemId:`main/${weapon}`,subItemId:'sub/actor-cost',enemy,enemyId:'actor-cost/enemy'},skills[ei%skills.length]),frames=[];
  let impact;
  for(const[time,effects]of [[0,false],[recipe.impactAt,false],[recipe.impactAt,true],[recipe.impactAt+recipe.stop+70,true],[recipe.duration,false]]){
   const options={effects,shake:effects},full=d.renderFrame(recipe,time,options),record=frameRecord(full);frames.push({time,effects,...record});
   if(time===recipe.impactAt&&!effects)impact={contact:full.contact,enemyOffset:full.enemyOffset};
   if(stage==='after'){
    const parts=d.renderLayers(recipe,time,options),{actor,layers,...metadata}=parts,expectedLayers={...record.layers};delete expectedLayers.foreground;
    assert.deepEqual({actor:hash(actor),layers:Object.fromEntries(Object.entries(layers).map(([k,p])=>[k,hash(p)])),metadata:plain(metadata)},{actor:record.actor,layers:expectedLayers,metadata:record.metadata});
   }
  }
  if(stage==='after')assert.deepEqual(d.impactReference(recipe),impact);
  records.push({version,role,weapon,enemy,recipe,frames,impact});
 }
}
const d=new CardinalCharacterPresentation(catalog,rig),recipe=d.recipe({seed:76544,actor:'DPS',weapon:'RAPIER',subjectId:'DPS',itemId:'actor-cost/benchmark',enemy:'WYVERN',enemyId:'actor-cost/enemy'},'THUNDER_THRUST'),timings=[];
for(let round=0;round<16;round++){
 const start=performance.now();if(stage==='before')d.renderFrame(recipe,0,{effects:false,shake:false});else d.renderLayers(recipe,0,{effects:false,shake:false});const layersMs=performance.now()-start,next=performance.now();if(stage==='before')d.renderFrame(recipe,recipe.impactAt,{effects:false});else d.impactReference(recipe);if(round)timings.push({round,layersMs,referenceMs:performance.now()-next});
}
const sources={};for(const name of ['CardinalCombatPresentation','CardinalCharacterPresentation'])sources[name]=hash(await readFile(new URL(`../packages/cardinal-engine/src/visual/${name}.ts`,import.meta.url)));
if(stage==='after')assert.deepEqual(plain(records),await read('../docs/design/device-quality/actor-cost/before/engine.json').then(r=>r.records));
await mkdir(new URL(stage+'/',root),{recursive:true});
const text='{"version":"actor-layer-audit-1","scope":"NODE_FIXED_INPUT_PREFLIGHT","sources":'+JSON.stringify(sources)+',"timings":'+JSON.stringify(timings)+',"records":[\n'+records.map(r=>JSON.stringify(r)).join(',\n')+'\n]}\n';await writeFile(new URL(stage+'/engine.json',root),text);
console.log(JSON.stringify({stage,recipes:records.length,frames:records.reduce((n,r)=>n+r.frames.length,0),parity:stage==='after',meanLayersMs:timings.reduce((n,r)=>n+r.layersMs,0)/timings.length,meanReferenceMs:timings.reduce((n,r)=>n+r.referenceMs,0)/timings.length}));
