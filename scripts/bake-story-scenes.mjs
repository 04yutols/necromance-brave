import { createRequire } from 'node:module';
// Presentation-only release. The executable StoryPackage and save digest stay pinned.
import { readFileSync, readdirSync, existsSync, lstatSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { sha, stable, safePath, GRAPH_DIRECTORY, BUILT_GRAPH_DIRECTORY } from './lib/necromance-provenance.mjs';
import { getRegisteredRegions, isDefinitionAreaEnabledForVersion, NECROMANCE_LATEST_EXECUTION_VERSION as rules,
  NecromanceStoryPackage, NecromanceOpeningRules, openingBoardRequests, normalizeDefinitionAreaClueId } from '@necromance/cardinal-engine';

import { necromanceJobEdition } from '@necromance/core-runtime';

const jobs = necromanceJobEdition(rules);
const root = fileURLToPath(new URL('../',import.meta.url));
const ui = resolve(root,'packages/ui-client'), source = resolve(root,'docs/story-scenes');
const target = resolve(ui,'src/necromance/StoryCatalog.json');
const pkg = NecromanceStoryPackage.registered();
const road = 'COLLAPSED_ROAD', capital = 'NR_FALLEN_CAPITAL';
const oldAreas = [road,'OLD_SLUICE','OLD_TOWN_GUARDHOUSE','BELL_TOWER_RUINS','COLLAPSED_BARRACKS','INNER_OSSUARY','EXECUTION_HALL'];
const areas = new Map(oldAreas.map(id=>[id,{region:capital,depth:1,quests:openingBoardRequests}]));
for (const {region,areasById,quests} of getRegisteredRegions()) {
  for (const [id,area] of Object.entries(areasById)) {
    if (isDefinitionAreaEnabledForVersion(id,rules)) areas.set(id,{region:region.regionId,depth:region.depth,area,quests,clear:region.clearAreaId});
  }
}
const string = v => typeof v==='string' && v.trim() && v.length<=512 && !/[\x00-\x1f]/.test(v);
const fields = (x,list) => x && typeof x==='object' && !Array.isArray(x) && Object.keys(x).every(k=>list.split(' ').includes(k));
const positive = v => Number.isSafeInteger(v) && v>0;
function requireThat(ok,code,where) { if(!ok) throw Error(code+' '+where); }
function read(file) {
  requireThat(!lstatSync(file).isSymbolicLink(),'SYMLINK',file);
  return JSON.parse(readFileSync(file,'utf8'));
}
let adoptedBattleEnvText;
function adoptedAreaBackground(area) {
  if(!/^[A-Z0-9_]+$/.test(area)) return undefined;
  if(adoptedBattleEnvText===undefined){
    const file=resolve(ui,'src/necromance/art/adoptedBattleEnvData.ts');
    if(existsSync(file)){
      requireThat(!lstatSync(file).isSymbolicLink(),'SYMLINK',file);
      adoptedBattleEnvText=readFileSync(file,'utf8');
    } else adoptedBattleEnvText='';
  }
  return adoptedBattleEnvText.match(new RegExp(`^\\s*${area}:\\s*\\{[^{}]*?\\burl:\\s*(['"])(data:image\\/[^'"]+)\\1`,'m'))?.[2];
}
function validateGate(row,gate,where) {
  const {area,quests,clear}=areas.get(row.area);
  requireThat(fields(gate,'kind ref'),'GATE',where);
  const {kind,ref}=gate, onRoad=row.area===road;
  const refs = {
    PROLOGUE: onRoad && ref===undefined && row.id==='intro',
    OBSERVED: onRoad && pkg.definition.some(s=>s.id===ref && s.phase==='AFTER' && s.channel==='SCENE' && s.id!=='NBO_TEXT_ACQUIRED'),
    BINDING: onRoad && ['SUCCESS','FAILURE'].includes(ref),
    CLEAR: !onRoad && ref===undefined,
    ARRIVAL: !!area && ref===undefined,
    RETURN: !!area && ref===undefined,
    REGION_RETURN: ref===undefined && (clear===row.area || row.area==='EXECUTION_HALL'),
    CLUE: string(ref) && area?.tiles.some(t=>t.grantsClue && normalizeDefinitionAreaClueId(row.area,t.grantsClue)===normalizeDefinitionAreaClueId(row.area,ref)),
    DISCOVER: string(ref) && area?.tiles.some(t=>t.id===ref),
    VICTORY: string(ref) && (area?.encounters ?? (onRoad?NecromanceOpeningRules.snapshot().encounters:[])).some(e=>e.id===ref),
    QUEST: string(ref) && quests.some(q=>q.id===ref && q.areaId===row.area),
    JOB_TIER: [2,3,4].includes(ref) && jobs?.doors.some(d=>d.areaId===row.area &&
      d.depth===(ref===2?jobs.tier2AfterDepth:ref===3?jobs.tier3AfterDepth:jobs.tier4AfterDepth))
  };
  requireThat(typeof kind==='string' && Object.hasOwn(refs,kind) && refs[kind],'UNKNOWN_OR_UNREACHABLE_GATE',where+' '+stable(gate));
  if (kind==='VICTORY' && area?.boss?.encounterId===ref) return 'CLEAR/'+row.area;
  if (kind==='DISCOVER' && ref===area.entryTileId) return 'ARRIVAL/'+row.area;
  if (kind==='DISCOVER' && area.tiles.find(t=>t.id===ref)?.grantsClue && area.tiles.find(t=>t.id===ref).event?.kind!=='BATTLE') return 'CLUE/'+area.tiles.find(t=>t.id===ref).grantsClue+'/'+row.area;
  if (kind==='REGION_RETURN' && area) return 'RETURN/'+row.area;
  if (kind==='OBSERVED') {
    const victory={NBO_TEXT_FIRST:'FIRST',NBO_TEXT_SHELL:'SHELL',NBO_TEXT_WISP:'WISP',NBO_TEXT_GUARDIAN_AFTER:'GUARDIAN'}[ref];
    if(victory) return 'VICTORY/NBO_ENCOUNTER_'+victory+'/'+road;
  }
  return [kind,ref,...(kind==='JOB_TIER'?[]:[row.area])].filter(v=>v!==undefined).join('/');
}

export function inputs() {
  const files = readdirSync(source,{recursive:true}).filter(p=>p.endsWith('.json') && p!=='cast.json').sort();
  return files.map(p=>{
    safePath(p);
    const part=read(resolve(source,p));
    requireThat(p==='d'+String(part.depth).padStart(2,'0')+'/'+part.region+'/'+part.area+'.json','PATH_SCOPE',p);
    return part;
  });
}
export function compile(parts,previous=null,cast=read(resolve(source,'cast.json'))) {
  requireThat(fields(cast,'schema label speakers') && cast.schema===1 && string(cast.label) && cast.speakers && typeof cast.speakers==='object','CAST','cast.json');
  const assets={}, ids=new Set(), gates=new Set(), order=new Set(), rows=[];
  function asset(path,sound=false) {
    requireThat(typeof path==='string' && (sound?/\.mp3$/:/\.(webp|png|jpg)$/).test(path),'ASSET_TYPE',String(path));
    safePath(path);
    let file=resolve(ui,'public');
    for(const segment of path.split('/')){
      file=resolve(file,segment);
      requireThat(existsSync(file) && !lstatSync(file).isSymbolicLink(),'MISSING_ASSET',path);
    }
    requireThat(lstatSync(file).isFile() && lstatSync(file).size>0,'EMPTY_ASSET',path);
    assets[path] ??= sha(readFileSync(file));
  }
  for(const [role,path] of Object.entries(cast.speakers)){
    requireThat(string(role),'SPEAKER',role);
    if(path!==null) asset(path);
  }
  for(const part of parts){
    const {depth,chapter,region,area,scenes}=part, match=areas.get(area);
    requireThat(fields(part,'schema chapter depth region area scenes') && part.schema===1 && positive(chapter) && match &&
      match.depth===depth && match.region===region && Array.isArray(scenes) && scenes.length,'UNKNOWN_AREA',area);
    for(const scene of scenes){
      const {id,revision,gate,title,pages,template,background}=scene;
      requireThat(fields(scene,'id revision order gate title pages template background seconds auto replay skip') &&
        typeof id==='string' && /^(intro|[A-Z][A-Z0-9_]{1,95})$/.test(id) && positive(revision) && positive(scene.order) &&
        string(title) && ['cut','dialogue'].includes(template) && Array.isArray(pages) && pages.length && pages.length<=32,'SCENE',id);
      const row={depth,chapter,region,area,seconds:8,auto:true,replay:true,skip:true,...scene};
      requireThat(typeof row.seconds==='number' && row.seconds>=1 && row.seconds<=30 &&
        [row.auto,row.replay,row.skip].every(x=>typeof x==='boolean') && (row.auto||row.replay) &&
        (id!=='intro'||(gate.kind==='PROLOGUE' && template==='cut' && row.auto && row.skip && row.replay)),'UNREACHABLE_OR_POLICY',id);
      const key=validateGate(row,gate,id);
      const rank=[chapter,depth,region,area,scene.order].join('/');
      for(const [set,value,code] of [[ids,id,'DUPLICATE_ID'],[gates,key,'DUPLICATE_GATE'],[order,rank,'DUPLICATE_ORDER']]){
        requireThat(!set.has(value),code,value); set.add(value);
      }
      function backdrop(path) {
        if(path!=='@area') return asset(path);
        const regionFile=resolve(ui,'src/necromance/art/registeredRegionArt/'+region+'.json');
        const registeredUrl=existsSync(regionFile)?read(regionFile).areas?.[area]?.background?.url:undefined;
        const url=registeredUrl?.startsWith('data:image/')?registeredUrl:adoptedAreaBackground(area);
        requireThat(url?.startsWith('data:image/'),'MISSING_BACKGROUND',area);
        assets['@area/'+area]=sha(url);
      }
      backdrop(background);
      for(const [index,p] of pages.entries()){
        const where=id+'/'+index;
        requireThat(fields(p,'speaker text background effect overlay sound') && string(p.text) && string(p.speaker) && Object.hasOwn(cast.speakers,p.speaker),'PAGE_OR_SPEAKER',where);
        if(p.background!==undefined)backdrop(p.background);
        if(p.sound!==undefined){requireThat(id!=='intro' && index+1<pages.length,'UNREACHABLE_SOUND',where);asset(p.sound,true)}
        if(p.effect!==undefined || p.overlay!==undefined){requireThat(['ship','shadow'].includes(p.effect),'EFFECT',where);asset(p.overlay)}
      }
      rows.push(row);
    }
  }
  requireThat(ids.has('intro'),'MISSING_PROLOGUE','intro');
  rows.sort((a,b)=>a.chapter-b.chapter || a.depth-b.depth || a.order-b.order || (a.id<b.id?-1:1));
  if(previous){
    const {latest,...body}=previous;
    requireThat(latest===sha(stable(body)) && body.schema===1 && body.storyDigest===pkg.digest,'INCOMPATIBLE_RELEASE','StoryCatalog');
    for(const old of previous.scenes){
      const next=rows.find(x=>x.id===old.id);
      requireThat(next && old.area===next.area && stable(next.gate)===stable(old.gate),'RETIRED_OR_REBOUND_ID',old.id);
      requireThat(next.revision>old.revision || stable(next)===stable(old),'REVISION_REQUIRED',old.id);
    }
  }
  const sources=Object.fromEntries(parts.map(part=>[part.area,sha(stable(part))]).sort(([a],[b])=>a<b?-1:1));
  requireThat(Object.keys(sources).length===parts.length,'DUPLICATE_AREA','one file per area');
  const body={schema:1,rules,storyDigest:pkg.digest,cast,assets,sources,scenes:rows};
  return {...body,latest:sha(stable(body))};
}

function atomic(file,data) {
  const temp=file+'.writing-'+process.pid;
  try { writeFileSync(temp,data,{flag:'wx'}); renameSync(temp,file); }
  finally { if(existsSync(temp))unlinkSync(temp); }
}
function sync(mode) {
  const r=spawnSync(process.execPath,['scripts/sync-necromance-provenance.mjs',mode,'--engine'],{cwd:root,encoding:'utf8'});
  requireThat(r.status===0,'PROVENANCE',r.stderr||r.stdout||r.error);
}
export function release(mode,parts=inputs()) {
  const previous=existsSync(target)?read(target):null;
  const result=compile(parts,previous);
  const bytes=JSON.stringify(JSON.parse(stable(result)),null,2)+'\n';
  if(mode==='--check'){
    requireThat(previous && readFileSync(target,'utf8')===bytes,'STALE_CATALOG',relative(root,target));
    sync('--check');
  } else if(mode==='--write'){
    const files=[target,...[GRAPH_DIRECTORY,BUILT_GRAPH_DIRECTORY].flatMap(d=>['registry.json','provenance.json'].map(n=>resolve(root,d,n)))];
    const saved=files.map(f=>existsSync(f)?readFileSync(f):null);
    try {atomic(target,bytes);sync('--write');sync('--check')}
    catch(error){files.forEach((f,i)=>{if(saved[i])atomic(f,saved[i]);else if(existsSync(f))unlinkSync(f)});throw error}
  } else requireThat(mode==='--validate','MODE',mode);
  return result;
}
async function main([mode,path,...extra]) {
  requireThat(!extra.length && (['--preview','--validate'].includes(mode)||!path),'ARGS','--write | --check | --validate [sample.json] | --preview sample.json');
  const parts=inputs();
  if(path)parts.push(read(resolve(path)));
  const catalog=release(mode==='--preview'?'--validate':mode,parts);
  console.log(JSON.stringify({mode,latest:catalog.latest,storyDigest:catalog.storyDigest,rules,ids:catalog.scenes.map(x=>x.id)}));
  if(mode==='--preview'){
    requireThat(path,'PREVIEW','sample.json');
    const {createServer}=await import(createRequire(resolve(ui,'package.json')).resolve('vite'));
    const server=await createServer({root:ui,server:{host:'127.0.0.1',port:5187,strictPort:true},
      plugins:[{name:'story-preview',enforce:'pre',load(id){if(id.split('?')[0]===target)return stable(catalog)}}]});
    await server.listen();server.printUrls();
  }
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1});
