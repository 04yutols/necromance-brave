import {test,expect} from '@playwright/test';
import {createServer,type ServerResponse} from 'node:http';
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';

test('prepared release navigation and battle remain usable while document responses are stalled, and generic entries stay fresh',async({page,browserName})=>{
 test.skip(!process.env.DEVICE_SITE_ROOT||!process.env.DEVICE_EVIDENCE_DIR,'Needs a prepared Site and evidence folder');test.setTimeout(90000);
 const root=await realpath(resolve(process.env.DEVICE_SITE_ROOT!,'dist')),build=JSON.parse(await readFile(resolve(root,'MEASUREMENT_BUILD.json'),'utf8')),output=process.env.DEVICE_EVIDENCE_DIR!,expectNetwork=process.env.DEVICE_EXPECT_VERSIONED_CACHE==='network';
 const releasePaths=[build.entryPath,build.studyPath],pending=new Set<ServerResponse>(),requests:{path:string;query:string;blocked:boolean}[]=[];let hold=false,freshGeneric=false,onBlocked:()=>void=()=>{};
 const mime:Record<string,string>={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{
  const url=new URL(req.url!,'http://localhost'),path=decodeURIComponent(url.pathname),versioned=releasePaths.includes(path.replace(/\.html$/,''));requests.push({path,query:url.search,blocked:hold&&versioned});
  if(hold&&versioned){pending.add(res);onBlocked();return;}
  if(path.endsWith('.html')){res.writeHead(307,{location:path.slice(0,-5)+url.search});res.end();return;}
  const file=resolve(root,path==='/'?'index.html':'.'+path+(extname(path)?'':'.html'));if(!file.startsWith(root+sep))throw new Error('Outside fixture');let bytes=await readFile(file);
  if(freshGeneric&&path==='/iphone')bytes=Buffer.from(bytes.toString().replace('</body>','<p id="network-marker">Fresh generic entry</p></body>'));
  res.writeHead(200,{'content-type':mime[extname(file)]??'text/plain','cache-control':'no-store'});res.end(bytes);
 }catch{res.writeHead(404);res.end();}});
 const release=()=>{hold=false;for(const res of pending){res.writeHead(503);res.end();}pending.clear();};
 await new Promise<void>(done=>server.listen(0,'127.0.0.1',done));const address=server.address();if(!address||typeof address==='string')throw new Error('Missing local port');const origin=`http://127.0.0.1:${address.port}`;
 const check=async(work:()=>Promise<unknown>)=>{
  const blocked=new Promise<string>(done=>onBlocked=()=>done('NETWORK_WAIT'));hold=true;const complete=work().then(()=>'COMPLETE');const result=await Promise.race([blocked,complete]);
  try{expect(result).toBe(expectNetwork?'NETWORK_WAIT':'COMPLETE');}finally{release();}await complete;return result;
 };
 try{
  await page.goto(origin+build.entryPath);await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(done=>navigator.serviceWorker.addEventListener('controllerchange',()=>done(),{once:true}));});
  await page.locator('#speed').selectOption('SKIP');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');
  const parent=await check(()=>page.reload({waitUntil:'domcontentloaded'}));await expect(page.locator('#build')).toContainText(build.sourceCommit.slice(0,12));
  await page.locator('#enemy').selectOption('SKEL_DEMON');await page.locator('#speed').selectOption('NORMAL');
  const child=await check(async()=>{await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');});
  const record=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));expect(record.status).toBe('COMPLETE');expect(record.expectedCommit).toBe(build.sourceCommit);expect(record.code.commit).toBe(build.sourceCommit);expect(record.sceneCode).toEqual(record.code);expect(record.config.enemy).toBe('SKEL_DEMON');expect(record.config.profile).toBe(false);expect(record.trials[0].outcomeMatches&&record.trials[0].cleanup).toBe(true);
  expect(record.study.actorPresentationPlan).not.toBeNull();expect(record.study.clocks).not.toBeNull();
  freshGeneric=true;await page.goto(origin+'/iphone');await expect(page.locator('#network-marker')).toHaveText('Fresh generic entry');
  await page.evaluate(async path=>{for(const key of await caches.keys())await(await caches.open(key)).delete(path+'.html');},build.studyPath);const missStart=requests.length;
  await page.locator('#enemy').selectOption('SKEL_DEMON');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');
  const cacheMissRecord=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));expect(requests.slice(missStart).some(r=>r.path===build.studyPath)).toBe(true);expect(cacheMissRecord.sceneCode).toEqual(record.code);expect(cacheMissRecord.study).toEqual(record.study);expect(cacheMissRecord.trials[0].outcomeMatches&&cacheMissRecord.trials[0].cleanup).toBe(true);
  await mkdir(output,{recursive:true});await writeFile(output+`${browserName}-versioned-cache.json`,JSON.stringify({version:'versioned-document-cache-check-1',scope:'LOCAL_PREFLIGHT',policy:expectNetwork?'network-first':'versioned-cache-first',parent,child,genericEntryFresh:true,cacheMissFetched:true,cacheMissStudyMatches:true,requests,record,limits:['Actual local HTTP responses are held after Service Worker preparation. This tests behavior, not physical phone speed.','The generic entry still obtains a fresh network response. Cached versioned documents retain their requested query and build checks.']},null,2)+'\n');
 }finally{release();server.closeAllConnections();await new Promise<void>(done=>server.close(()=>done()));}
});
