import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const output=process.env.DEVICE_EVIDENCE_DIR;
test('a release URL bypasses an old active cache and records both current builds',async({page,context})=>{
 test.skip(!process.env.DEVICE_OLD_SITE_ROOT||!process.env.DEVICE_SITE_ROOT||!output,'Needs both archived and current packages and a new evidence folder');test.setTimeout(90000);
 const oldRoot=await realpath(resolve(process.env.DEVICE_OLD_SITE_ROOT!,'dist')),newRoot=await realpath(resolve(process.env.DEVICE_SITE_ROOT!,'dist'));
 const build=JSON.parse(await readFile(resolve(newRoot,'MEASUREMENT_BUILD.json'),'utf8')),oldBuild=JSON.parse(await readFile(resolve(oldRoot,'MEASUREMENT_BUILD.json'),'utf8'));
 expect(build.entryPath).toMatch(/^\/iphone-[0-9a-f]{12}$/);expect(build.studyPath).toMatch(/^\/battle-flow-[0-9a-f]{12}$/);
 let current=oldRoot,pinOldWorker=true;
 const mime:Record<string,string>={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const url=new URL(req.url!,'http://localhost'),path=decodeURIComponent(url.pathname);if(path.endsWith('.html')){res.writeHead(307,{location:path.slice(0,-5)+url.search});res.end();return;}const root=path==='/sw.js'&&pinOldWorker?oldRoot:current,file=resolve(root,path==='/'?'index.html':'.'+path+(extname(path)?'':'.html'));if(!file.startsWith(root+sep))throw new Error('Outside fixture');const bytes=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'text/plain','cache-control':'no-store'});res.end(bytes);}catch{res.writeHead(404);res.end();}});
 await new Promise<void>(done=>server.listen(0,'127.0.0.1',done));const address=server.address();if(!address||typeof address==='string')throw new Error('Missing local port');const origin=`http://127.0.0.1:${address.port}`;
 try{
  await page.goto(origin+'/iphone');await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});
  await expect(page.locator('#build')).toContainText(oldBuild.sourceCommit.slice(0,12));await page.locator('#speed').selectOption('SKIP');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');
  current=newRoot;await page.reload();await expect(page.locator('#build')).toContainText(oldBuild.sourceCommit.slice(0,12));
  const stale=await page.evaluate(()=>({build:document.querySelector('#build')!.textContent,report:JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!)}));
  await page.goto(origin+build.entryPath);await expect(page.locator('#build')).toContainText(build.sourceCommit.slice(0,12));await expect(page.locator('#status')).toContainText('前の版の結果');
  await page.locator('#speed').selectOption('SKIP');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');
  const fresh=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));expect(fresh.code.commit).toBe(build.sourceCommit);expect(fresh.sceneCode).toEqual(fresh.code);expect(fresh.expectedCommit).toBe(build.sourceCommit);expect(fresh.trials[0].outcomeMatches).toBe(true);
  pinOldWorker=false;await page.evaluate(async()=>{(window as any).upgradeController=navigator.serviceWorker.controller;const reg=await navigator.serviceWorker.ready;await reg.update();});
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==(window as any).upgradeController);
  await page.waitForFunction(async entry=>{const keys=await caches.keys();for(const key of keys)if(await(await caches.open(key)).match(entry+'.html'))return true;return false;},build.entryPath);
  await context.setOffline(true);await page.reload();await page.locator('#speed').selectOption('SKIP');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');
  const offline=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));expect(offline.sceneCode).toEqual(fresh.sceneCode);expect(offline.device.online).toBe(false);
  await mkdir(output!,{recursive:true});await writeFile(output+'upgrade.json',JSON.stringify({verification:'Desktop WebKit; previous worker held active to reproduce a stale cache. This reproduces a possible cause, not the physical phone cache state.',stale,fresh,offline},null,2)+'\n');await page.screenshot({path:output+'upgrade.png',fullPage:true});
 }finally{await context.setOffline(false);server.closeAllConnections();await new Promise<void>(done=>server.close(()=>done()));}
});
