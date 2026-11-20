const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('@playwright/test');

async function run() {
 const [input, output] = process.argv.slice(2).map(p => path.resolve(p));
 await fs.mkdir(output);
 const browser = await chromium.launch();
 try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const errors = [];
  const layouts = [];
  const checks = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
  await page.waitForFunction(() => window.cyclePrototype);
  const snapshot = () => page.evaluate(() => window.cyclePrototype.snapshot());
  const record = () => page.evaluate(() => window.cyclePrototype.reproduction());
  const frame = page.locator('#prototype-frame');
  const button = kind => frame.locator('button[data-input*=\'"kind":"'+kind+'"\']').first();
  const click = async kind => {
   await button(kind).click();
   assert.equal((await snapshot()).error,'');
  };
  const capture = name => frame.screenshot({path:path.join(output,name+'.png')});
  const measure = async label => layouts.push(await frame.evaluate((el,label) => {
   const content = el.querySelector('main');
   const footer = el.querySelector('footer');
   const art = el.querySelector('.cycle-opening-scene .cycle-scene');
   const hero = art?.querySelector('.cycle-hero');
   return {
    label,
    view:el.dataset.view,
    width:el.clientWidth,
    scale:el.style.getPropertyValue('--cycle-scale'),
    overflow:el.scrollWidth>el.clientWidth+1||content.scrollWidth>content.clientWidth+1,
    contentHeight:content.clientHeight,
    headerHeight:el.querySelector('header').clientHeight,
    heroClipped:hero ? hero.getBoundingClientRect().top<art.getBoundingClientRect().top-1 : false,
    footerVisible:footer.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1,
    shortControls:[...el.querySelectorAll('button,summary')].filter(
     x=>x.getBoundingClientRect().height<43.9
    ).length,
   };
  },label));

  await click('OPEN_PROLOGUE');
  const scene = await snapshot();
  assert.equal(scene.view,'OPENING_SCENE');
  assert.equal(scene.revision,0);
  assert(scene.canBegin);
  const prologue = scene.journal.story.entries.find(entry=>entry.sceneId==='NBO_TEXT_BEGIN');
  assert.deepEqual(await frame.locator('[data-opening-speaker] p').allTextContents(),
   prologue.pages.filter(p=>p.speaker).map(p=>p.text));
  assert.deepEqual(await frame.locator('[data-opening-narration]').allTextContents(),
   prologue.pages.filter(p=>!p.speaker).map(p=>p.text));
  assert.equal(await frame.locator('.cycle-scene .cycle-hero').count(),1);
  assert.equal(await frame.locator('.cycle-scene .cycle-ally').count(),0);
  assert.equal(await button('NEXT_STORY').count(),0);
  assert.equal((await record()).trace.filter(step=>step.input?.operation).length,0);
  await measure('scene-390-100');
  await capture('scene-390-100');
  checks.push('observed-dialogue-and-narration-in-the-location-with-one-body');

  await frame.getByText('ここまでの経緯',{exact:true}).click();
  assert(await frame.locator('[data-opening-background]').evaluate(e=>e.open));
  assert.equal((await snapshot()).revision,0);
  await click('SUSPEND_SESSION');
  await page.setViewportSize({width:320,height:568});
  await page.locator('#cycle-text-scale').selectOption('2');
  await click('RESUME_SESSION');
  assert.equal((await snapshot()).view,'OPENING_SCENE');
  assert(await frame.locator('[data-opening-background]').evaluate(e=>e.open));
  assert.equal((await snapshot()).simulation.worldTick,0);
  assert((await snapshot()).canBegin);
  await measure('scene-320-200');
  await capture('scene-320-200');
  await click('BACK');
  assert.equal((await snapshot()).view,'TITLE');
  assert((await snapshot()).canBegin);
  checks.push('optional-background-and-suspend-resume-do-not-start-the-journey');

  await click('OPEN_PROLOGUE');
  await button('CONFIRM_PURPOSE').dblclick();
  const sceneMap = await snapshot();
  const sceneRecord = await record();
  assert.equal(sceneMap.view,'MAP');
  assert.equal(sceneMap.canBegin,false);
  assert.equal(sceneMap.site.id,'B0');
  assert.equal(sceneMap.selectedSiteId,null);
  assert(sceneMap.map.nodes.some(n=>n.id==='D1_ENTRY'));
  assert.equal(sceneRecord.trace.filter(step=>step.input?.operation?.kind==='OPENING_BEGIN').length,1);
  assert(!sceneRecord.trace.some(step=>step.input?.operation?.kind==='OPENING_MOVE'));
  await measure('map-320-200');
  await click('BACK');
  assert.equal((await snapshot()).view,'HUB');
  await click('OPEN_JOURNAL');
  assert((await snapshot()).journal.story.entries.some(entry=>entry.entryId===prologue.entryId));
  checks.push('map-opens-after-one-canonical-purpose-command-and-returns-to-hub');

  async function restart(style) {
   await page.locator('.prototype-review summary').click();
   await page.selectOption('#prototype-opening-style',style);
   await page.selectOption('#prototype-scale','1');
   await page.click('#prototype-reset');
   await page.locator('.prototype-review summary').click();
  }
  await page.setViewportSize({width:390,height:844});
  await restart('pages');
  await click('OPEN_PROLOGUE');
  assert.equal((await snapshot()).view,'STORY');
  await capture('pages-390-100');
  let pageInputs = 1;
  while ((await snapshot()).view==='STORY') {
   assert(pageInputs<10);
   await click('NEXT_STORY');
   pageInputs++;
  }
  await click('CONFIRM_PURPOSE');
  await click('OPEN_MAP');
  pageInputs += 2;
  const baselineMap = await snapshot();
  const pageRecord = await record();
  assert.equal(pageRecord.case.openingStyle,'pages');
  assert.deepEqual(baselineMap.map,sceneMap.map);
  assert.deepEqual(baselineMap.hero,sceneMap.hero);
  assert.deepEqual(baselineMap.wallet,sceneMap.wallet);
  assert.deepEqual(baselineMap.simulation,sceneMap.simulation);
  checks.push('page-style-remains-playable-from-the-same-seed-and-reaches-the-same-map');

  await restart('scene');
  await click('OPEN_PROLOGUE');
  assert.equal((await snapshot()).view,'OPENING_SCENE');
  await click('CONFIRM_PURPOSE');
  const cleanSceneRecord = await record();
  const sceneInputs = cleanSceneRecord.trace.filter(step=>step.source==='UI').length;
  assert.equal(sceneInputs,2);
  assert.equal(pageInputs,7);
  const runtime = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  for (const run of [sceneRecord,pageRecord,cleanSceneRecord]) {
   let game = runtime.createNecromanceGame(run.runtimeInitialInput);
   for (const step of run.trace) {
    if(step.input?.operation) game = runtime.applyNecromanceCommand(game,step.input).save;
   }
   assert.equal(game.world.tick,0);
   assert.equal(game.receipts.commands.filter(cmd=>cmd.operation.kind==='OPENING_BEGIN').length,1);
   assert.equal(game.expedition.siteId,'B0');
  }
  checks.push('required-inputs-are-two-versus-seven-and-both-variants-replay');
  assert.deepEqual(errors,[]);
  assert.deepEqual(layouts.filter(l=>l.overflow||!l.footerVisible||l.contentHeight<80||l.shortControls||l.heroClipped||
   (l.label==='scene-320-200'&&l.headerHeight>150)),[]);
  const report = {passed:true,checks,layouts,errors,requiredInputs:{scene:sceneInputs,pages:pageInputs},
   records:[sceneRecord,pageRecord,cleanSceneRecord]};
  await fs.writeFile(path.join(output,'opening-check.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({checks:checks.length,layouts:layouts.length,requiredInputs:report.requiredInputs}));
 } finally {
  await browser.close();
 }
}

run().catch(error => {console.error(error);process.exitCode=1;});
