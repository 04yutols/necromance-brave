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
    const root=page.locator('#nb-opening');
    const stage=root.locator('[data-opening-stage]');
    const route=root.locator('[data-route-choice="D1_ENTRY"]');
    const opener=root.locator('[data-route-detail="D1_ENTRY"]');
    const dialog=root.getByRole('dialog');
    const close=dialog.getByRole('button',{name:'閉じる',exact:true});
    const stored=()=>page.evaluate(name=>new Promise((resolve,reject)=>{
      const open=indexedDB.open(name,1);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('save','readonly'),request=tx.objectStore('save').get('current');
        tx.oncomplete=()=>{db.close();resolve(request.result??null);};
        tx.onerror=()=>{db.close();reject(tx.error);};
      };
    }),runtime.NECROMANCE_DATABASE);
    async function capture(name) {
      const layout=await dialog.evaluate((el,name)=>{
        const box=el.getBoundingClientRect(),buttons=[...el.querySelectorAll('button')];
        return {name,top:box.top,bottom:box.bottom,width:box.width,
          horizontalOverflow:el.scrollWidth>el.clientWidth+1,
          controlsFit:buttons.every(button=>{const b=button.getBoundingClientRect();return b.height>=44&&b.top>=box.top&&b.bottom<=box.bottom;})};
      },name);
      assert(layout.top>0&&layout.bottom<=page.viewportSize().height+1&&!layout.horizontalOverflow&&layout.controlsFit,JSON.stringify(layout));
      layouts.push(layout);
      await page.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
    }
    async function returned(trigger,offset) {
      await dialog.waitFor({state:'detached'});
      assert(await trigger.evaluate(el=>el===document.activeElement));
      assert.equal(await stage.evaluate(el=>el.scrollTop),offset);
    }

    await page.goto(url);
    await root.locator('[data-start]').tap();
    await root.locator('nav [data-tab="explore"]').tap();
    await root.locator('[data-route-choice="begin"]').tap();
    await route.waitFor();
    const initial=await stored();
    const before=runtime.decodeNecromanceSave(initial.current);
    assert.equal(before.expedition.siteId,'B0');

    await opener.evaluate(el=>el.scrollIntoView({block:'center'}));
    const offset=await stage.evaluate(el=>{window.referenceStage=el;return el.scrollTop;});
    assert(offset>0);
    await opener.press('Enter');
    assert.equal(await dialog.getAttribute('aria-label'),'王都の入口');
    assert.equal(await dialog.locator('dl dd').first().textContent(),'魔界縁辺の拠点');
    assert.match(await dialog.textContent(),/世界時間\s*\+\d+ tick/);
    assert(await close.evaluate(el=>el===document.activeElement));
    assert(await stage.evaluate(el=>el===window.referenceStage));
    // A programmatic click behind the native modal must not dispatch a move either.
    await route.evaluate(el=>el.click());
    assert(await dialog.isVisible());
    assert.deepEqual(await stored(),initial);
    await capture('route-320');
    await page.keyboard.press('Escape');
    await returned(opener,offset);
    checks.push('route-detail-retains-the-stage-and-returns-to-the-same-scroll-and-opener');

    const map=root.locator('[data-open-known-map]');
    await map.evaluate(el=>el.scrollIntoView({block:'center'}));
    const mapOffset=await stage.evaluate(el=>el.scrollTop);
    await map.tap();
    assert.match(await dialog.textContent(),/魔界縁辺の拠点.+王都の入口/s);
    assert.equal(await dialog.locator('[data-confirm-route]').count(),0);
    await capture('known-map-320');
    await close.tap();
    await returned(map,mapOffset);
    assert.deepEqual(await stored(),initial);
    checks.push('known-map-uses-the-same-panel-and-remains-read-only');

    await page.setViewportSize({width:390,height:844});
    await opener.evaluate(el=>el.scrollIntoView({block:'center'}));
    const offset390=await stage.evaluate(el=>el.scrollTop);
    await opener.tap();
    await capture('route-390');
    await page.touchscreen.tap(5,5);
    await returned(opener,offset390);
    assert.deepEqual(await stored(),initial);
    checks.push('tapping-the-backdrop-dismisses-without-writing');

    await page.setViewportSize({width:320,height:568});
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    await opener.tap();
    const confirm=dialog.getByRole('button',{name:'出発する',exact:true});
    await confirm.evaluate(el=>el.scrollIntoView({block:'nearest'}));
    await capture('route-320-text200');
    await close.tap();
    await dialog.waitFor({state:'detached'});
    assert.deepEqual(await stored(),initial);
    await page.evaluate(()=>{document.documentElement.style.removeProperty('font-size');});
    checks.push('enlarged-text-keeps-both-dismissal-and-confirmation-reachable');

    await opener.tap();
    const ticks=Number((await dialog.textContent()).match(/世界時間\s*\+(\d+) tick/)[1]);
    await dialog.getByRole('button',{name:'出発する',exact:true}).evaluate(el=>{el.click();el.click();});
    await page.waitForFunction(()=>document.querySelector('[data-exploration-location]')?.textContent==='王都の入口');
    await dialog.waitFor({state:'detached'});
    const final=await stored();
    const after=runtime.decodeNecromanceSave(final.current);
    assert.equal(final.generation,initial.generation+1);
    assert.equal(after.revision,before.revision+1);
    assert.equal(after.world.tick-before.world.tick,ticks);
    assert.deepEqual(after.receipts.commands.at(-1).operation,{kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});
    assert.deepEqual(errors,[]);
    checks.push('confirmation-writes-one-opening-move-with-the-previewed-cost');
    await fs.writeFile(path.join(output,'detail-check.json'),JSON.stringify({passed:true,engine,checks,layouts,errors},null,2)+'\n');
    console.log(JSON.stringify({passed:true,engine,checks:checks.length}));
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
