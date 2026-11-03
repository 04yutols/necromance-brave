import {readFile,writeFile,mkdir,stat,mkdtemp,rename,rm,realpath} from 'node:fs/promises';
import {resolve,dirname,basename,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const repo=fileURLToPath(new URL('../',import.meta.url)),build=join(repo,'packages/ui-client/dist');
const project=await realpath(resolve(process.argv[2]??''));
if(!project.startsWith(join(repo,'.local')+'/'))throw new Error('Use an isolated Site checkout below .local');
const hosting=JSON.parse(await readFile(join(project,'.openai/hosting.json'),'utf8'));
if(!hosting.project_id||hosting.static?.directory!=='dist')throw new Error('A registered static Site manifest is required');
const hash=b=>createHash('sha256').update(b).digest('hex'),files=new Map();
const sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim();
const entryPath=`/iphone-${sourceCommit.slice(0,12)}`,studyPath=`/battle-flow-${sourceCommit.slice(0,12)}`;
async function add(name){
 if(files.has(name))return;const source=resolve(build,name);if(!source.startsWith(build+'/'))throw new Error('Asset escapes build directory');
 const bytes=await readFile(source);files.set(name,bytes);
 if(!/\.(html|js|css)$/.test(name))return;
 for(const match of bytes.toString().matchAll(/["']([^"'\s<>]+)["']/g)){
  const ref=match[1].split(/[?#]/)[0];let next;
  if(ref.startsWith('/assets/')||ref.startsWith('assets/'))next=ref.replace(/^\//,'');
  else if(ref.startsWith('./')&&name.startsWith('assets/'))next='assets/'+basename(ref);
  if(next&&/\.(js|css|svg|png|webp|woff2?)$/.test(next))await add(next);
 }
}
await add('battle-device-lab.html');await add('battle-flow-lab.html');
for(const file of ['pixel-studio/catalog.json','pixel-studio/sword/polish-rig.json'])await add(file);
const inject=html=>html.replace('<html ',`<html data-study-path="${studyPath}" data-measurement-commit="${sourceCommit}" `).replace('</body>','<script type="module" src="/delivery.js"></script></body>');
files.set('battle-device-lab.html',Buffer.from(inject(files.get('battle-device-lab.html').toString())));
files.set('index.html',files.get('battle-device-lab.html'));
files.set('iphone.html',files.get('battle-device-lab.html'));
files.set(entryPath.slice(1)+'.html',files.get('battle-device-lab.html'));
files.set(studyPath.slice(1)+'.html',files.get('battle-flow-lab.html'));
files.set('delivery.js',Buffer.from(`
const message=document.createElement('p');message.className='note';message.id='delivery-status';document.querySelector('header').append(message);
message.textContent='iPhoneのSafariでは「iPhone実機・Safari」を選んでください。ブラウザー欄はSafariと入力できます。';
if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(async()=>{await navigator.serviceWorker.ready;message.textContent+=' この端末への確認素材の保存が完了しました。';}).catch(()=>{message.textContent+=' オフライン用の素材保存は完了していません。オンラインで計測してください。';});
`));
files.set('LICENSE.md',await readFile(join(repo,'LICENSE.md')));
files.set('THIRD_PARTY_LICENSES.txt',execFileSync('tar',['-xOf',join(repo,'dist/release/necromance-brave-ui-preview.tar.gz'),'./THIRD_PARTY_LICENSES.txt']));
const inputFiles=[...files].map(([path,bytes])=>({path,sha256:hash(bytes)})).sort((a,b)=>a.path.localeCompare(b.path));
const digest=hash(JSON.stringify(inputFiles)),cache=`necromance-device-${digest.slice(0,16)}`;
const routes=['/',...inputFiles.map(f=>'/'+f.path)];
files.set('sw.js',Buffer.from(`const CACHE=${JSON.stringify(cache)},FILES=${JSON.stringify(routes)},VERSIONED_HTML=${JSON.stringify([entryPath+'.html',studyPath+'.html'])};
function keyFor(path){if(path==='/')return '/index.html';const clean=path.replace(/\\/+$/,'');return FILES.includes(clean+'.html')?clean+'.html':path;}
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(async c=>{await Promise.all(FILES.map(async path=>{const r=await fetch(new Request(path,{cache:'reload',credentials:'same-origin'}));if(!r.ok||new URL(r.url).origin!==self.location.origin)throw new Error('Device asset unavailable');await c.put(path,new Response(await r.arrayBuffer(),{status:r.status,statusText:r.statusText,headers:r.headers}));}));await self.skipWaiting();})));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('necromance-device-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),key=keyFor(u.pathname);if(e.request.method!=='GET'||u.origin!==self.location.origin||!FILES.includes(key))return;e.respondWith(caches.open(CACHE).then(async c=>{
 const saved=await c.match(key);
 // Only the two exact commit-addressed documents are immutable in this cache.
 if(saved&&VERSIONED_HTML.includes(key))return saved;
 if(key.endsWith('.html')){try{const r=await fetch(new Request(e.request,{cache:'no-cache'}));if(!r.ok||new URL(r.url).origin!==self.location.origin)throw new Error('Device page unavailable');const fresh=new Response(await r.arrayBuffer(),{status:r.status,statusText:r.statusText,headers:r.headers});await c.put(key,fresh.clone());return fresh;}catch{if(saved)return saved;}}
 return saved||fetch(e.request);
}));});
`));
files.set('MEASUREMENT_BUILD.json',Buffer.from(JSON.stringify({version:'device-static-delivery-1',sourceCommit,entryPath,studyPath,projectId:hosting.project_id,rights:'UNLICENSED',scope:'OWNER_ONLY_ISOLATED_BATTLE_MEASUREMENT',inputDigest:digest,files:inputFiles},null,2)+'\n'));
const stage=await mkdtemp(join(project,'.device-stage-'));
for(const [name,bytes]of files){const target=join(stage,name);await mkdir(dirname(target),{recursive:true});await writeFile(target,bytes);}
const output=join(project,'dist'),backup=join(project,'.previous-device-dist');
let existed=false;try{existed=(await stat(output)).isDirectory();}catch{}
if(existed)await rename(output,backup);await rename(stage,output);if(existed)await rm(backup,{recursive:true});
console.log(JSON.stringify({directory:output,files:files.size,inputDigest:digest,sourceCommit,entryPath,studyPath,gameEntryIncluded:false}));
