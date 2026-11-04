import {readFile,writeFile,readdir,mkdir,realpath,stat} from 'node:fs/promises';
import {resolve,join,dirname,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const repo=fileURLToPath(new URL('../',import.meta.url)),build=join(repo,'packages/ui-client/dist'),project=await realpath(resolve(process.argv[2]??''));
if(!project.startsWith(join(repo,'.local')+'/'))throw new Error('Use the isolated Site checkout below .local');
const hosting=JSON.parse(await readFile(join(project,'.openai/hosting.json'),'utf8'));
if(!hosting.project_id||hosting.static?.directory!=='dist')throw new Error('A registered static Site is required');
const out=join(project,'dist'),sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim(),entryPath='/progression-'+sourceCommit.slice(0,12),bossEntryPath='/boss-test-'+sourceCommit.slice(0,12),hash=bytes=>createHash('sha256').update(bytes).digest('hex'),added=new Map();
execFileSync('git',['diff','--quiet','HEAD','--','packages','scripts','docs/specs'],{cwd:repo});
async function add(name){
 if(added.has(name))return;const source=resolve(build,name);if(!source.startsWith(build+'/'))throw new Error('Asset escapes build');const bytes=await readFile(source);added.set(name,bytes);
 if(!/\.(html|js|css)$/.test(name))return;
 for(const match of bytes.toString().matchAll(/["']([^"'\s<>]+)["']/g)){
  const ref=match[1].split(/[?#]/)[0];let next;if(ref.startsWith('/assets/')||ref.startsWith('assets/'))next=ref.replace(/^\//,'');else if(ref.startsWith('./')&&name.startsWith('assets/'))next='assets/'+basename(ref);
  if(next&&/\.(js|css|svg|png|webp|woff2?)$/.test(next))await add(next);
 }
}
await add('progression-device.html');
await add('boss-rehearsal.html');
added.set('boss-rehearsal.html',Buffer.from(added.get('boss-rehearsal.html').toString().replace('data-normal-entry="/progression-device.html"',`data-normal-entry="${entryPath}"`)));
added.set(bossEntryPath.slice(1)+'.html',added.get('boss-rehearsal.html'));
for(const name of await readdir(join(build,'floors')))if(/^floor_\d{3}_manifest\.json$/.test(name))await add('floors/'+name);
for(const name of ['pixel-studio/catalog.json','pixel-studio/sword/polish-rig.json'])await add(name);
added.set(entryPath.slice(1)+'.html',added.get('progression-device.html'));
// Keep all existing fixed-replay entry documents and their referenced assets byte-for-byte.
const retained=[];async function walk(dir,prefix=''){for(const e of await readdir(dir,{withFileTypes:true})){const name=prefix+e.name;if(e.isDirectory())await walk(join(dir,e.name),name+'/');else if(!['sw.js','PROGRESSION_BUILD.json','progression-device.html','boss-rehearsal.html'].includes(name))retained.push({path:name,sha256:hash(await readFile(join(out,name)))});}}
await walk(out);
for(const [name,bytes]of added){try{await stat(join(out,name));if(!['progression-device.html','boss-rehearsal.html'].includes(name)&&hash(await readFile(join(out,name)))!==hash(bytes))throw new Error('Refusing to replace retained asset: '+name);}catch(error){if(error.code!=='ENOENT')throw error;}await mkdir(dirname(join(out,name)),{recursive:true});await writeFile(join(out,name),bytes);}
const inputs=[...new Map([...retained,...[...added].map(([path,b])=>({path,sha256:hash(b)}))].map(f=>[f.path,f])).values()].sort((a,b)=>a.path.localeCompare(b.path)),digest=hash(JSON.stringify(inputs));
const files=['/',...inputs.map(f=>'/'+f.path)],immutable=files.filter(f=>/^\/(?:iphone|battle-flow|progression|boss-test)-[a-f0-9]{12}\.html$/.test(f));
const sw=`const CACHE=${JSON.stringify('necromance-device-'+digest.slice(0,16))},FILES=${JSON.stringify(files)},IMMUTABLE=${JSON.stringify(immutable)};
function keyFor(path){if(path==='/')return '/index.html';const clean=path.replace(/\\/+$/,'');return FILES.includes(clean+'.html')?clean+'.html':path;}
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(async c=>{await Promise.all(FILES.map(async path=>{const r=await fetch(new Request(path,{cache:'reload',credentials:'same-origin'}));if(!r.ok||new URL(r.url).origin!==self.location.origin)throw new Error('Measurement asset unavailable');await c.put(path,new Response(await r.arrayBuffer(),{status:r.status,statusText:r.statusText,headers:r.headers}));}));await self.skipWaiting();})));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('necromance-device-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),key=keyFor(u.pathname);if(e.request.method!=='GET'||u.origin!==self.location.origin||!FILES.includes(key))return;e.respondWith(caches.open(CACHE).then(async c=>{const saved=await c.match(key);if(saved&&IMMUTABLE.includes(key))return saved;if(key.endsWith('.html')){try{const r=await fetch(new Request(e.request,{cache:'no-cache'}));if(!r.ok||new URL(r.url).origin!==self.location.origin)throw new Error('Measurement page unavailable');const fresh=new Response(await r.arrayBuffer(),{status:r.status,statusText:r.statusText,headers:r.headers});await c.put(key,fresh.clone());return fresh;}catch{if(saved)return saved;}}return saved||fetch(e.request);}));});
`;
await writeFile(join(out,'sw.js'),sw);
const manifest={version:'progression-static-delivery-1',projectId:hosting.project_id,sourceCommit,entryPath,bossEntryPath,rehearsal:{saveDatabase:'necromance-brave-boss-rehearsal-v1',journalDatabase:'necromance-brave-boss-rehearsal-journal-v1',scope:'ISOLATED_BOSS_REHEARSAL',normalReturn:entryPath},inputDigest:digest,scope:'OWNER_ONLY_ACTUAL_GAME_INPUT_AND_SAVE_OBSERVATION',saveDatabase:'necromance-brave-progression-device-v1',ordinaryGameEntryIncluded:false,serverIncluded:false,cloudEnabled:false,retainedFiles:retained,addedFiles:[...added].map(([path,b])=>({path,sha256:hash(b)})),workerSha256:hash(sw)};
await writeFile(join(out,'PROGRESSION_BUILD.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({directory:out,sourceCommit,entryPath,bossEntryPath,retainedFiles:retained.length,addedFiles:added.size,inputDigest:digest}));
