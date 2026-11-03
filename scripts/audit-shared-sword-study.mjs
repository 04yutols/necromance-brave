import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {CardinalCharacterPresentation,extendBossCatalog,extendEnemyCatalog} from '../packages/cardinal-engine/dist/index.js';
const stage=process.argv[2];assert(['before','after'].includes(stage));
const root=new URL('../docs/design/device-quality/effect-study-cost/',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,import.meta.url),'utf8')),hash=b=>createHash('sha256').update(b).digest('hex'),plain=v=>JSON.parse(JSON.stringify(v));
const sources={};for(const name of ['CardinalCombatPresentation','CardinalCharacterPresentation'])sources[name]=hash(await readFile(new URL(`../packages/cardinal-engine/src/visual/${name}.ts`,import.meta.url)));
const baseline=await read('../docs/design/device-quality/actor-cost/after/engine.json'),catalog=extendBossCatalog(extendEnemyCatalog(await read('../packages/ui-client/public/pixel-studio/catalog.json'))),rig=await read('../packages/ui-client/public/pixel-studio/sword/polish-rig.json'),records=[],timings=[];
let version,d;
const frameRecord=f=>{const{pixels,actor,layers,...metadata}=f;return{pixels:hash(pixels),actor:hash(actor),layers:Object.fromEntries(Object.entries(layers).map(([k,p])=>[k,hash(p)])),metadata:plain(metadata)};};
for(const row of baseline.records){
 if(version!==row.version){version=row.version;d=new CardinalCharacterPresentation(catalog,rig,version);}
 const r=d.recipe(row.recipe.character,row.recipe.skill,row.recipe.tier);assert.deepEqual(r,row.recipe);
 d.renderLayers(r,0,{effects:false});
 const effects=[];for(const time of [0,50,200,300,320,368,450,620,760]){const start=performance.now(),pixels=d.renderEffects(r,time);if(time===0)timings.push({version,role:row.role,weapon:row.weapon,enemy:row.enemy,firstEffectsAfterActorMs:performance.now()-start});effects.push({time,sha256:hash(pixels)});}
 const attachments=[];for(const time of [0,r.impactAt,r.impactAt+r.stop,r.impactAt+r.stop+70,r.duration]){const{head,secondary,main,...size}=d.renderAttachments(r,time);attachments.push({time,...size,head:hash(head),secondary:hash(secondary),main:hash(main)});}
 const frames=[];for(const f of row.frames){const actual=frameRecord(d.renderFrame(r,f.time,{effects:f.effects,shake:f.effects})),{time,effects,...expected}=f;assert.deepEqual(actual,expected);frames.push({time,effects,...actual});}
 records.push({version,role:row.role,weapon:row.weapon,enemy:row.enemy,recipe:r,effects,attachments,frames});
}
if(stage==='after')assert.deepEqual(plain(records),await read('../docs/design/device-quality/effect-study-cost/before/engine.json').then(r=>r.records));
await mkdir(new URL(stage+'/',root),{recursive:true});
await writeFile(new URL(stage+'/engine.json',root),'{"version":"shared-sword-study-audit-1","scope":"LOCAL_NODE_PREFLIGHT","sources":'+JSON.stringify(sources)+',"timings":'+JSON.stringify(timings)+',"records":[\n'+records.map(r=>JSON.stringify(r)).join(',\n')+'\n]}\n');
console.log(JSON.stringify({stage,recipes:records.length,effects:records.reduce((n,r)=>n+r.effects.length,0),attachments:records.reduce((n,r)=>n+r.attachments.length,0),frames:records.reduce((n,r)=>n+r.frames.length,0),fullFramesMatchPrevious:true,parity:stage==='after',meanFirstEffectsAfterActorMs:timings.reduce((n,t)=>n+t.firstEffectsAfterActorMs,0)/timings.length}));
