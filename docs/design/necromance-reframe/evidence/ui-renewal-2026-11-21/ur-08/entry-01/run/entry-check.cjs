const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [origin,output,engine]=process.argv.slice(2);
  const url=new URL('/necromance-opening.html',origin).href;
  const runtime=await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  await fs.mkdir(output);
  const browser=await {chromium,webkit}[engine].launch();
  try {
    const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors=[], checks=[], layouts=[];
    page.on('pageerror',error=>errors.push(error.message));
    // Gate delivery of the real IndexedDB open event to inspect both pending screens.
    await page.addInitScript(database=>{
      const open=IDBFactory.prototype.open;
      window.holdNextSaveOpen=true;
      IDBFactory.prototype.open=function(name,version){
        const request=open.call(this,name,version);
        if(name===database&&window.holdNextSaveOpen){
          window.holdNextSaveOpen=false;
          Object.defineProperty(request,'onsuccess',{set(callback){
            request.addEventListener('success',event=>{
              window.releaseSaveOpen=()=>{window.releaseSaveOpen=null;callback.call(request,event);};
            },{once:true});
          }});
        }
        return request;
      };
    },runtime.NECROMANCE_DATABASE);
    const entry=page.locator('#nb-opening');
    const heading=entry.locator('h1');
    const start=entry.locator('[data-start]');
    const retry=entry.locator('[data-reload]');
    const state=name=>page.waitForFunction(name=>document.querySelector('#nb-opening')?.dataset.openingEntry===name,name);
    const release=async()=>{
      await page.waitForFunction(()=>typeof window.releaseSaveOpen==='function');
      await page.evaluate(()=>window.releaseSaveOpen());
    };
    const stored=()=>page.evaluate(name=>new Promise((resolve,reject)=>{
      const open=indexedDB.open(name,1);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('save','readonly'),request=tx.objectStore('save').get('current');
        tx.oncomplete=()=>{db.close();resolve(request.result??null);};
        tx.onerror=()=>{db.close();reject(tx.error);};
      };
    }),runtime.NECROMANCE_DATABASE);
    const install=record=>page.evaluate(({name,record})=>new Promise((resolve,reject)=>{
      const open=indexedDB.open(name,1);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('save','readwrite');
        tx.objectStore('save').put(record,'current');
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onerror=()=>{db.close();reject(tx.error);};
      };
    }),{name:runtime.NECROMANCE_DATABASE,record});
    async function capture(name) {
      const layout=await entry.evaluate((el,name)=>{
        const main=el.querySelector('main'),bounds=el.getBoundingClientRect();
        const control=main.querySelector('button, a')?.getBoundingClientRect();
        return {name,width:bounds.width,height:bounds.height,
          firstActionInViewport:!control||control.top>=bounds.top&&control.bottom<=bounds.bottom,
          actionHeight:control?.height??null,horizontalOverflow:main.scrollWidth>main.clientWidth+1};
      },name);
      assert(layout.firstActionInViewport&&!layout.horizontalOverflow,JSON.stringify(layout));
      assert(layout.actionHeight===null||layout.actionHeight>=44,JSON.stringify(layout));
      layouts.push(layout);
      await page.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
    }

    await page.goto(url);
    await state('loading');
    assert.equal(await start.count(),0);
    assert.equal(await retry.count(),0);
    await capture('loading-320');
    assert.equal(await stored(),null);
    await release();
    await state('ready');
    await capture('title-320');
    await page.setViewportSize({width:390,height:844});
    await capture('title-390');
    checks.push('real-loading-exposes-status-without-starting-or-overwriting-a-save');

    await page.evaluate(()=>{window.holdNextSaveOpen=true;});
    await start.press('Enter');
    await state('starting');
    assert.equal(await start.count(),0);
    assert.equal(await retry.count(),0);
    assert(await heading.evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Enter');
    assert.equal(await stored(),null);
    await capture('starting-390');
    await release();
    await entry.locator('[data-screen="home"]').waitFor();
    const original=await stored();
    assert.equal(original.generation,1);
    assert.equal(runtime.decodeNecromanceSave(original.current).revision,0);
    checks.push('one-keyboard-confirmation-writes-one-normal-save-and-shows-starting');

    await page.reload();
    await state('loading');
    assert.equal(await start.count(),0);
    await release();
    await entry.locator('[data-screen="home"]').waitFor();
    assert.deepEqual(await stored(),original);
    checks.push('automatic-resume-opens-the-valid-save-without-a-rewrite');

    const unsupported=runtime.createNecromanceGame({worldId:'UR08_UNSUPPORTED',seed:7,rulesetVersion:'NB-ACQUISITION-1.0.0'});
    const old={...original,current:runtime.encodeNecromanceSave(unsupported)};
    await install(old);
    await page.reload();
    await release();
    await state('unsupported');
    assert.equal(await start.count(),0);
    assert.equal(await retry.count(),0);
    assert(await entry.getByRole('link',{name:'タイトル選択へ戻る'}).isVisible());
    assert.deepEqual(await stored(),old);
    await capture('unsupported-390');
    checks.push('unsupported-execution-version-is-explained-and-preserved');

    const corrupt={...original,current:'{invalid json'};
    await install(corrupt);
    await page.reload();
    await release();
    await state('recovery');
    assert.equal(await start.count(),0);
    assert.deepEqual(await stored(),corrupt);
    await page.setViewportSize({width:320,height:568});
    await capture('recovery-320');
    await install(original);
    await page.evaluate(()=>{window.holdNextSaveOpen=true;});
    await retry.press('Enter');
    await state('loading');
    assert.equal(await retry.count(),0);
    assert(await heading.evaluate(el=>el===document.activeElement));
    await release();
    await entry.locator('[data-screen="home"]').waitFor();
    assert(await heading.evaluate(el=>el===document.activeElement));
    assert.deepEqual(await stored(),original);
    checks.push('explicit-retry-restores-focus-and-loads-recovered-data-without-writing');
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(output,'entry-check.json'),JSON.stringify({passed:true,engine,checks,layouts,errors},null,2)+'\n');
    console.log(JSON.stringify({passed:true,engine,checks:checks.length}));
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
