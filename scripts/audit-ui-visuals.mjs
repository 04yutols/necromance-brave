import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {createGameSave,GameRuntime,CombatSession} from '../packages/core-runtime/dist/index.js';
import {SeededPRNG} from '../packages/cardinal-engine/dist/index.js';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url));
const {chromium}=require('@playwright/test');
const out=fileURLToPath(new URL('../docs/verification',import.meta.url));
const {preview}=await import(pathToFileURL(require.resolve('vite')));
const server=await preview({root:fileURLToPath(new URL('../packages/ui-client',import.meta.url)),logLevel:'silent',preview:{host:'127.0.0.1',port:0,strictPort:true}});
const baseUrl=`http://127.0.0.1:${server.httpServer.address().port}`;
await mkdir(out,{recursive:true});
let browser;
const report={errors:[],layouts:[],screens:[]};
try {
 browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL==='chromium'?undefined:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 page.on('pageerror',e=>report.errors.push(e.message));
 const ready=async()=>{await page.locator('main[aria-busy="false"]').waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('canvas.paper-doll')].every(c=>c.dataset.rendered==='true'));};
 const screenshot=async(name)=>{await ready();await page.locator('#zone-stage').evaluate(e=>{e.scrollTop=0;});await page.screenshot({path:out+'/vis01-'+name+'.png'});report.screens.push(name);};
 const check=async(screen)=>{
  await ready();
  const dims=await page.evaluate(()=>{
   const stage=document.getElementById('zone-stage'),app=document.getElementById('app-viewport');
   return {width:innerWidth,height:innerHeight,body:document.body.scrollWidth,stageWidth:stage.clientWidth,stageScroll:stage.scrollWidth,appHeight:app.getBoundingClientRect().height,art:[...document.querySelectorAll('canvas.paper-doll')].length};
  });
  report.layouts.push({screen,...dims});
  if(dims.body>dims.width||dims.stageScroll>dims.stageWidth||dims.appHeight!==dims.height)throw new Error('Layout overflow '+JSON.stringify(dims));
 };
 await page.goto(baseUrl);await screenshot('registration');
 for(const view of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:1440,height:900}]){await page.setViewportSize(view);await check('registration');}
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'この名前で登録する'}).click();await screenshot('scout');
 for(const view of [{width:320,height:568},{width:390,height:844}]){await page.setViewportSize(view);await check('scout');}
 await page.getByRole('button',{name:'この三人と出発する'}).click();await screenshot('town');
 await page.locator('[data-action="town-tab"][data-value="forge"]').click();await screenshot('forge');await check('forge');
 await page.locator('[data-action="town-tab"][data-value="shop"]').click();await screenshot('shop');await check('shop');
 const g=new GameRuntime(createGameSave(388291));g.save.run.activeSpotId='SPOT_02_FIELD';g.combat=new CombatSession(g.party,g.ecosystem.monsters[0],2,new SeededPRNG(388291));await g.persist();
 await page.evaluate(async save=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  await new Promise((resolve,reject)=>{const t=db.transaction('save','readwrite');t.objectStore('save').put(save,'current');t.objectStore('save').delete('local-meta');t.objectStore('save').delete('local-backups');t.oncomplete=resolve;t.onerror=()=>reject(t.error);});db.close();
 },g.save);
 await page.reload();await page.setViewportSize({width:390,height:844});await screenshot('combat');
 for(const view of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:1440,height:900}]){await page.setViewportSize(view);await check('combat');}
 report.passed=!report.errors.length;
} catch(e){report.passed=false;report.failure=e.message;process.exitCode=1;} finally {await browser?.close();await new Promise(resolve=>server.httpServer.close(resolve));await writeFile(out+'/vis01-layout-audit.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}
