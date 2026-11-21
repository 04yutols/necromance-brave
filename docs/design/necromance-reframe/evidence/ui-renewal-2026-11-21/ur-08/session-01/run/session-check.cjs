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
    const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
    const errors=[], checks=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const draw=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=array=>{
        if(array instanceof Uint32Array&&array.length===1) {array[0]=42;return array;}
        return draw(array);
      };
    });
    const root=page.locator('#nb-opening');
    const stage=root.locator('[data-opening-stage]');
    const entry=root.locator('[data-session-settings]');
    const dialog=root.getByRole('dialog',{name:'中断・設定'});
    const motion=dialog.locator('[data-session-motion]');
    const resume=dialog.getByRole('button',{name:'冒険を再開',exact:true});
    const saved=()=>page.evaluate(name=>new Promise((resolve,reject)=>{
      const open=indexedDB.open(name,1);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('save','readonly'),request=tx.objectStore('save').get('current');
        tx.oncomplete=()=>{db.close();resolve(request.result);};
        tx.onerror=()=>{db.close();reject(tx.error);};
      };
    }),runtime.NECROMANCE_DATABASE);
    const game=async()=>runtime.decodeNecromanceSave((await saved()).current);
    const screen=id=>root.locator(`[data-screen="${id}"]`);
    const choose=id=>root.locator(`[data-route-choice="${id}"]`).tap();
    const tab=async id=>{await root.locator(`nav [data-tab="${id}"]`).tap();await screen(id).waitFor();};
    const phase=value=>root.locator(`[data-phase="${value}"]`).waitFor();
    async function resumeCurrent() {
      await resume.tap();
      await dialog.waitFor({state:'detached'});
      await page.waitForFunction(()=>document.querySelector('[data-session-settings]')?.textContent.trim()==='中断・設定');
    }
    async function capture(name) {
      const bounds=await dialog.boundingBox();
      assert(bounds.y>=0&&bounds.y+bounds.height<=page.viewportSize().height+1);
      assert(await resume.evaluate(el=>el.getBoundingClientRect().height>=44));
      await page.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
    }

    await page.goto(url);
    await root.locator('[data-start]').tap();
    await tab('explore');
    await choose('begin');
    const route=root.locator('[data-route-choice="D1_ENTRY"]');
    await route.evaluate(el=>el.scrollIntoView({block:'center'}));
    const scroll=await stage.evaluate(el=>el.scrollTop);
    assert(scroll>0);
    const exploration=await game();
    await entry.tap();
    await resume.waitFor();
    const paused=await game();
    assert.equal(paused.world.manualPause,true);
    assert.equal(paused.revision,exploration.revision+1);
    assert.equal(paused.world.tick,exploration.world.tick);
    assert(await resume.evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Escape');
    assert(await dialog.isVisible());
    await route.evaluate(el=>el.click());
    const unchanged=await saved();
    await motion.selectOption('off');
    assert.equal(await root.getAttribute('data-session-motion-enabled'),'false');
    assert.deepEqual(await saved(),unchanged);
    await capture('paused-exploration-320');
    await resumeCurrent();
    assert(await entry.evaluate(el=>el===document.activeElement));
    assert.equal(await stage.evaluate(el=>el.scrollTop),scroll);
    const resumed=await game();
    assert.equal(resumed.world.tick,exploration.world.tick);
    assert.deepEqual(resumed.receipts.commands.slice(-2).map(command=>command.operation),
      [{kind:'WORLD_SET_PAUSE',paused:true},{kind:'WORLD_SET_PAUSE',paused:false}]);
    checks.push('pause-and-resume-restore-the-exploration-position-without-elapsing-game-time');
    checks.push('motion-setting-changes-presentation-without-writing-the-save');

    await tab('quests');
    await root.getByRole('combobox',{name:'依頼のカテゴリ',exact:true}).selectOption('story');
    await root.locator('[data-run="open-story"]').tap();
    const closeStory=root.locator('[data-run="close-story"]');
    await closeStory.waitFor();
    const reading=await game();
    assert(reading.presentation.narrative.cursor);
    await entry.tap();
    await resume.waitFor();
    await resumeCurrent();
    const resumedReading=await game();
    assert.equal(resumedReading.world.manualPause,false);
    assert.deepEqual(resumedReading.presentation.narrative.cursor,reading.presentation.narrative.cursor);
    assert.equal(resumedReading.world.tick,reading.world.tick);
    await closeStory.tap();
    await root.locator('[data-run="open-story"]').waitFor();
    checks.push('resuming-manual-pause-keeps-the-story-cursor-and-its-reading-stop');

    await page.setViewportSize({width:390,height:844});
    await tab('explore');
    await choose('D1_ENTRY');
    await choose('NBO_ENCOUNTER_FIRST');
    await phase('WAITING_INPUT');
    assert.equal(await root.locator('.nc-battle').getAttribute('data-motion-enabled'),'false');
    await page.evaluate(()=>{
      const app=document.querySelector('#nb-opening');
      const observer=new MutationObserver(()=>{
        if(!app.querySelector('[data-phase="AUTO_PENDING"]'))return;
        observer.disconnect();
        app.querySelector('[data-session-settings]').click();
      });
      observer.observe(app,{childList:true});
    });
    await root.locator('[data-command="NRA_HERO_ATTACK"]').tap();
    await resume.waitFor();
    assert(await root.locator('[data-cue-id]').count()>0);
    assert.equal(await root.locator('.nc-battle').evaluate(el=>el.getAnimations({subtree:true}).length),0);
    const pending=await game();
    assert.equal(pending.combat.phase,'AUTO_PENDING');
    assert(pending.world.manualPause);
    const stable=await saved();
    await page.waitForTimeout(750);
    assert.deepEqual(await saved(),stable);
    await capture('paused-battle-390');
    await page.reload();
    await phase('AUTO_PENDING');
    assert.equal(await entry.textContent(),'中断中');
    assert.equal(await root.locator('[data-cue-id]').count(),0);
    assert.equal(await root.getAttribute('data-session-motion-enabled'),'false');
    await page.waitForTimeout(750);
    assert.deepEqual(await saved(),stable);
    await entry.tap();
    await resume.waitFor();
    assert.equal(await motion.inputValue(),'off');
    assert.deepEqual(await saved(),stable);
    await resumeCurrent();
    await phase('WAITING_INPUT');
    const active=await game();
    assert.deepEqual(active.receipts.commands.slice(pending.revision).map(command=>command.operation),
      [{kind:'WORLD_SET_PAUSE',paused:false},{kind:'ADVANCE'}]);
    checks.push('saved-automatic-battle-stays-paused-across-reload-and-advances-once-after-resuming');
    checks.push('motion-off-keeps-written-results-and-survives-reload-without-replaying-past-actions');
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(output,'session-check.json'),JSON.stringify({passed:true,engine,checks,errors},null,2)+'\n');
    console.log(JSON.stringify({passed:true,engine,checks:checks.length}));
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
