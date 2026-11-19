const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('@playwright/test');

(async () => {
 const input = path.resolve(process.argv[2]);
 const output = path.resolve(process.argv[3]);
 await fs.mkdir(output);
 const browser = await chromium.launch();
 const checks = [];
 const errors = [];
 const layouts = [];
 try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
   window.storageAttempts = [];
   const stop = name => () => {window.storageAttempts.push(name); throw Error(name);};
   Object.defineProperty(window, 'indexedDB', {value:{open:stop('indexedDB.open')}});
   for (const method of ['setItem','removeItem','clear']) Storage.prototype[method] = stop(method);
  });
  const url = pathToFileURL(path.join(input,'cycle-prototype.html')).href;
  await page.goto(url);
  await page.waitForFunction(() => window.cyclePrototype);
  const snapshot = () => page.evaluate(() => window.cyclePrototype.snapshot());
  const trace = () => page.evaluate(() => window.cyclePrototype.trace());
  const commands = async kind => (await trace()).filter(t => t.input?.operation?.kind === kind);
  const frame = page.locator('#prototype-frame');
  const button = (kind, extra = '') => frame.locator('button[data-input*=\'"kind":"'+kind+'"\']'+extra).first();
  const click = async (kind, extra) => {
   await button(kind, extra).click();
   assert.equal((await snapshot()).error, '');
  };
  const test = async (name, run) => {await run(); checks.push(name); console.log(name);};
  const observe = async label => {
   layouts.push(await frame.evaluate((el, label) => {
    const content = el.querySelector('main');
    return {
     label, view:el.dataset.view, width:el.clientWidth, scale:el.style.getPropertyValue('--cycle-scale'),
     overflow:el.scrollWidth>el.clientWidth+1||content.scrollWidth>content.clientWidth+1,
     contentHeight:content.clientHeight,
     short:new Array(...el.querySelectorAll('button,select')).filter(x=>x.getBoundingClientRect().height<43.9).length,
    };
   },label));
  };
  const shot = name => frame.screenshot({path:path.join(output,name+'.png')});
  const settle = () => page.waitForFunction(() => window.cyclePrototype.snapshot().battle?.phase !== 'AUTO_PENDING');

  await test('title-and-reading-do-not-commit-the-purpose', async () => {
   const initial = await snapshot();
   assert.equal(initial.view, 'TITLE');
   assert.equal(initial.revision, 0);
   assert.equal(initial.canBegin, true);
   assert.equal(initial.journal.story.entries.length, 1);
   assert.equal(initial.map.nodes.length, 1);
   assert.equal(await button('OPEN_MAP').count(), 0);
   await observe('title');
   await shot('title');
   await click('OPEN_PROLOGUE');
   const reading = await snapshot();
   assert.equal(reading.reading.entry.sceneId, 'NBO_TEXT_BEGIN');
   assert.equal(await frame.locator('[data-story-text]').textContent(), reading.reading.page.text);
   assert.equal(reading.reading.page.pageIndex, 0);
   assert.equal(reading.simulation.worldTick, 0);
   assert.equal((await commands('OPENING_BEGIN')).length, 0);
   await click('NEXT_STORY');
   await click('CLOSE_STORY');
   assert.equal((await snapshot()).view, 'TITLE');
   assert.equal(await button('OPEN_PROLOGUE').innerText(), '序章の続きを読む');
   await click('OPEN_PROLOGUE');
   assert.equal((await snapshot()).reading.page.pageIndex, 1);
  });

  await test('settings-and-session-pause-keep-the-reading-cursor', async () => {
   const before = await snapshot();
   await click('SUSPEND_SESSION');
   let state = await snapshot();
   assert.equal(state.suspendedFrom,'STORY');
   assert.deepEqual(state.worldPanel.pauseReasons,['MANUAL','READING']);
   await page.setViewportSize({width:320,height:568});
   await page.locator('#cycle-text-scale').selectOption('2');
   await observe('suspended-320-200');
   await shot('suspended-320-200');
   await click('RESUME_SESSION');
   state = await snapshot();
   assert.equal(state.view,'STORY');
   assert.deepEqual(state.reading,before.reading);
   assert.deepEqual(state.worldPanel.pauseReasons,['READING']);
   assert.equal(state.simulation.worldTick,before.simulation.worldTick);
   assert.equal(await frame.getAttribute('style'),'--cycle-scale: 2;');
   await observe('prologue-320-200');
   await shot('prologue-320-200');
   await page.setViewportSize({width:390,height:844});
  });

  await test('purpose-is-explicit-and-unlocks-the-map-once', async () => {
   for(let count=0;(await snapshot()).view==='STORY';count++) {
    assert(count<10);
    await click('NEXT_STORY');
   }
   let state = await snapshot();
   assert.equal(state.view,'OPENING_OBJECTIVE');
   assert.equal(state.canBegin,true);
   assert.equal((await commands('OPENING_BEGIN')).length,0);
   await observe('purpose-390-200');
   await shot('purpose-390-200');
   await button('CONFIRM_PURPOSE').dblclick();
   state = await snapshot();
   assert.equal(state.view,'HUB');
   assert.equal(state.canBegin,false);
   assert.equal((await commands('OPENING_BEGIN')).length,1);
   assert(state.map.nodes.some(n=>n.id==='D1_ENTRY'));
   assert(state.journal.story.entries.some(entry=>entry.sceneId==='NBO_TEXT_BEGIN_AFTER'));
  });

  await test('preparation-retains-destination-and-keyboard-focus-on-resume', async () => {
   await click('OPEN_MAP');
   await click('SELECT_SITE','[data-input*="D1_ENTRY"]');
   await click('OPEN_PREPARATION');
   const before = await snapshot();
   await button('SUSPEND_SESSION').press('Enter');
   await page.locator('#cycle-text-scale').selectOption('1');
   await button('RESUME_SESSION').press('Enter');
   const resumed = await snapshot();
   assert.equal(resumed.view,'PREPARATION');
   assert.equal(resumed.selectedSiteId,before.selectedSiteId);
   assert.deepEqual(resumed.hero,before.hero);
   assert.deepEqual(resumed.simulation,before.simulation);
   assert.equal(await button('SUSPEND_SESSION').evaluate(el=>document.activeElement===el),true);
  });

  await test('confirmed-action-pauses-before-auto-advance-then-resumes-without-replaying', async () => {
   await click('DEPART');
   await click('ENCOUNTER');
   await click('START_BATTLE');
   await settle();
   await click('BATTLE_PANEL','[data-input*="SKILLS"]');
   await click('SELECT_ABILITY','[data-input*="NRA_HERO_ATTACK"]');
   const draft = (await snapshot()).battle.selection;
   await click('SUSPEND_SESSION');
   await click('RESUME_SESSION');
   assert.deepEqual((await snapshot()).battle.selection,draft);
   const autoBefore = (await commands('ADVANCE')).length;
   // The two clicks run in one browser task, before the automatic timer can fire.
   await page.evaluate(() => {
    const action = document.querySelector('.cycle-footer button[data-input*=\'"kind":"ACT"\']');
    action.click();
    document.querySelector('button[data-input*=\'"kind":"SUSPEND_SESSION"\']').click();
   });
   const paused = await snapshot();
   assert.equal(paused.view,'SUSPENDED');
   assert.equal(paused.suspendedFrom,'BATTLE');
   assert.equal(paused.battle.phase,'AUTO_PENDING');
   assert.equal((await commands('ADVANCE')).length,autoBefore);
   assert.equal((await commands('ACT_TACTICAL')).length,1);
   await page.waitForTimeout(400);
   assert.deepEqual((await snapshot()).simulation,paused.simulation);
   assert.equal((await snapshot()).revision,paused.revision);
   await click('RESUME_SESSION');
   await settle();
   assert((await commands('ADVANCE')).length>autoBefore);
   assert.equal((await commands('ACT_TACTICAL')).length,1);
   for (let count=0;(await snapshot()).battle;count++) {
    assert(count<20);
    await click('ACT','[data-input*="NRA_HERO_ATTACK"]');
    await settle();
   }
   assert.equal((await snapshot()).lastBattle.outcome,'VICTORY');
   await click('CHOOSE_BODY','[data-input*="MATERIAL"]');
   await click('RETURN_CONFIRM');
   await click('RETURN');
   await click('CLOSE_JOURNEY');
   assert.equal((await snapshot()).view,'HUB');
  });

  const reproduction = await page.evaluate(() => window.cyclePrototype.reproduction());
  await test('command-record-replays-and-file-reload-returns-to-title', async () => {
   const runtime = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
   let game = runtime.createNecromanceGame(reproduction.runtimeInitialInput);
   for (const step of reproduction.trace) {
    if(step.input?.operation) game = runtime.applyNecromanceCommand(game,step.input).save;
   }
   const state = await snapshot();
   assert.equal(game.revision,state.revision);
   assert.deepEqual(game.inventory.wallet,state.wallet);
   assert.equal(game.world.tick,state.simulation.worldTick);
   assert.equal(game.receipts.commands.filter(c=>c.operation.kind==='OPENING_BEGIN').length,1);
   assert.deepEqual(await page.evaluate(()=>window.storageAttempts),[]);
   await page.reload();
   assert.equal((await snapshot()).view,'TITLE');
   assert.equal((await snapshot()).revision,0);
   await click('OPEN_PROLOGUE');
   await click('SKIP_STORY');
   assert.equal((await snapshot()).view,'OPENING_OBJECTIVE');
   assert.equal((await commands('OPENING_BEGIN')).length,0);
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(layouts.filter(layout=>layout.overflow||layout.short||layout.contentHeight<80),[]);
  await fs.writeFile(path.join(output,'session-check.json'),JSON.stringify({passed:true,checks,layouts,errors,reproduction},null,2)+'\n');
  console.log(JSON.stringify({checks:checks.length,layouts:layouts.length}));
 } finally {
  await browser.close();
 }
})().catch(error => {console.error(error);process.exitCode=1;});
