const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input,output]=process.argv.slice(2,4).map(p=>path.resolve(p));
  const engine=process.argv[4]||'chromium';
  const browserType={chromium,webkit}[engine];
  assert(browserType);
  await fs.mkdir(output);
  const R=await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const E=await import(pathToFileURL(path.resolve('packages/cardinal-engine/dist/index.js')).href);
  const {movementTicks,investigationTicks}=E.NecromanceWorldRules.snapshot();
  const browser=await browserType.launch();
  const checks=[],layouts=[],records=[],errors=[];
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference',hasTouch:true,isMobile:true});
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.spatialSideEffects=[];
      const stop=name=>()=>{window.spatialSideEffects.push(name);throw Error(name);};
      Object.defineProperty(window,'indexedDB',{value:{open:stop('IndexedDB.open')}});
      for(const key of ['setItem','removeItem','clear'])Storage.prototype[key]=stop('storage.'+key);
      window.fetch=stop('fetch');
    });
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const button=(kind,detail)=>frame.locator(`button[data-input*='"kind":"${kind}"']${detail?`[data-input*='${detail}']`:''}`).first();
    const marker=(kind,detail)=>button(kind,detail).locator('xpath=self::*[@data-walk-target]');
    const snap=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const record=()=>page.evaluate(()=>window.cyclePrototype.reproduction());
    const tap=async(kind,detail)=>{
      await button(kind,detail).tap();
      assert.equal((await snap()).error,'');
    };
    const view=target=>page.waitForFunction(target=>window.cyclePrototype.snapshot().view===target,target);
    const measured=async name=>{
      const layout=await frame.evaluate((el,name)=>{
        const main=el.querySelector('main');
        const stage=el.querySelector('[data-walk-terrain]')?.getBoundingClientRect();
        const rects=[...el.querySelectorAll('[data-walk-target]')].map(button=>button.getBoundingClientRect());
        return {name,width:el.clientWidth,height:el.clientHeight,contentHeight:main.clientHeight,
          overflow:main.scrollWidth>main.clientWidth+1,shortMarkers:rects.some(r=>r.height<44),
          markersOverlap:rects.some((a,i)=>rects.slice(i+1).some(b=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)),
          markersOnScene:Boolean(stage)&&rects.every(r=>r.top>=stage.top-1&&r.bottom<=stage.bottom+1&&r.left>=stage.left-1&&r.right<=stage.right+1)};
      },name);
      assert(!layout.overflow&&!layout.shortMarkers&&!layout.markersOverlap&&layout.contentHeight>=120,JSON.stringify(layout));
      layouts.push(layout);
      await frame.screenshot({path:path.join(output,name+'.png')});
      return layout;
    };
    const test=async(name,fn)=>{await fn();checks.push(name);console.log(name);};
    const enter=async()=>{
      await tap('OPEN_PROLOGUE');
      await tap('CONFIRM_PURPOSE');
      await tap('SELECT_SITE','D1_ENTRY');
      await tap('DEPART');
      assert.equal((await snap()).site.id,'D1_ENTRY');
    };
    const walk=async id=>{
      const before=await snap();
      const mark=(await record()).trace.length;
      await tap('FIELD_WALK',id);
      await page.waitForFunction(id=>window.cyclePrototype.snapshot().site.id===id,id);
      const after=await snap();
      assert.equal(after.simulation.worldTick-before.simulation.worldTick,movementTicks);
      assert.deepEqual((await record()).trace.slice(mark).filter(t=>t.input?.operation).map(t=>t.input.operation),
        [{kind:'OPENING_MOVE',destinationId:id}]);
    };
    const inspect=async()=>{
      const before=await snap();
      await tap('INVESTIGATE','SURVEY_STREET');
      await page.waitForFunction(revision=>window.cyclePrototype.snapshot().revision===revision+1,before.revision);
      assert.equal((await snap()).simulation.worldTick-before.simulation.worldTick,investigationTicks);
    };
    const win=async id=>{
      const sprite=button('ENCOUNTER',id).locator('.cycle-walk-enemy');
      if(await sprite.isVisible())await sprite.tap();
      else await tap('ENCOUNTER',id);
      await view('ENCOUNTER_CONFIRM');
      await tap('START_BATTLE');
      for(let n=0;(await snap()).battle;n++) {
        assert(n<40);
        await tap('ACT','NRA_HERO_ATTACK');
        await page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
      }
      assert.equal((await snap()).lastBattle.outcome,'VICTORY');
    };
    const reachStreet=async()=>{
      await win('NBO_ENCOUNTER_FIRST');
      await tap('CHOOSE_BODY','ACQUIRE');
      assert.equal((await snap()).site.id,'D1_ENTRY');
      await walk('D1_SAFE');
      await walk('D1_STREET');
    };
    const completeLoop=async()=>{
      await walk('D1_SIDE_SHELL');
      const before=await snap();
      await win('NBO_ENCOUNTER_SHELL');
      await tap('CHOOSE_BODY','MATERIAL');
      const victory=await snap();
      assert(victory.wallet.researchRemnants>before.wallet.researchRemnants);
      await walk('D1_STREET');
      await walk('D1_SIDE_WISP');
      await tap('ENCOUNTER','NBO_ENCOUNTER_WISP');
      await view('ENCOUNTER_CONFIRM');
      await tap('BACK');
      await walk('D1_STREET');
      assert.equal((await snap()).lastBattle.id,victory.lastBattle.id);
      await tap('RETURN_CONFIRM');
      await tap('RETURN');
      const home=await snap();
      assert.equal(home.view,'JOURNEY_RESULT');
      assert.equal(home.site.id,'B0');
      assert.equal(home.hero.resource.hp,home.hero.stats.maxHp);
      assert.deepEqual(home.wallet,victory.wallet);
      return home;
    };
    let baseline;
    await test('a-finger-moves-the-character-in-the-scenery-without-changing-runtime-state',async()=>{
      assert.equal((await snap()).explorationStyle,'walk');
      await enter();
      const actor=frame.locator('[data-walk-party]');
      const before=await snap();
      const x=await actor.evaluate(el=>el.style.getPropertyValue('--walk-x'));
      const ground=frame.locator('[data-walk-ground]');
      const rect=await ground.boundingBox();
      await page.touchscreen.tap(rect.x+rect.width*.83,rect.y+rect.height*.88);
      const nextX=await actor.evaluate(el=>el.style.getPropertyValue('--walk-x'));
      assert.notEqual(nextX,x);
      assert.equal((await snap()).revision,before.revision);
      assert.equal((await snap()).simulation.worldTick,before.simulation.worldTick);
      assert.equal((await snap()).site.id,before.site.id);
      assert((await measured('entrance-390')).markersOnScene);
    });
    await test('approach-then-inspect-exposes-only-the-canonical-exits-on-the-scene',async()=>{
      await reachStreet();
      assert.equal(await marker('FIELD_WALK','D1_SIDE_SHELL').count(),0);
      await measured('before-survey-390');
      const before=await snap();
      const x=await frame.locator('[data-walk-party]').evaluate(el=>el.style.getPropertyValue('--walk-x'));
      const immediate=await marker('INVESTIGATE','SURVEY_STREET').evaluate(button=>{
        button.click();
        button.click();
        return {revision:window.cyclePrototype.snapshot().revision,
          x:document.querySelector('[data-walk-party]').style.getPropertyValue('--walk-x')};
      });
      assert.equal(immediate.revision,before.revision);
      assert.notEqual(immediate.x,x);
      await page.waitForFunction(revision=>window.cyclePrototype.snapshot().revision===revision+1,before.revision);
      assert.equal((await snap()).simulation.worldTick-before.simulation.worldTick,investigationTicks);
      for(const id of ['D1_SIDE_SHELL','D1_SIDE_WISP','D1_GATE','D1_SAFE']){
        assert.equal(await marker('FIELD_WALK',id).count(),1);
      }
      assert.equal(await frame.locator('.cycle-field-path').count(),0);
      assert((await measured('fork-390')).markersOnScene);
      await page.setViewportSize({width:320,height:568});
      assert((await measured('fork-320')).markersOnScene);
      await page.locator('.prototype-review summary').click();
      await page.locator('#prototype-scale').selectOption('2');
      await page.locator('.prototype-review summary').click();
      assert(!(await measured('fork-320-200')).markersOnScene);
      await page.locator('.prototype-review summary').click();
      await page.locator('#prototype-scale').selectOption('1');
      await page.locator('.prototype-review summary').click();
      await page.setViewportSize({width:390,height:844});
      const beforeMap=await snap();
      const map=frame.getByText('街道の地図',{exact:true});
      await map.tap();
      assert(await frame.getByRole('img',{name:/観測した経路/}).isVisible());
      assert.equal((await snap()).revision,beforeMap.revision);
      await map.tap();
      baseline=await completeLoop();
      records.push({mode:'walk',snapshot:baseline,record:await record()});
    });
    await test('the-button-variant-uses-the-same-commands-and-produces-the-same-results',async()=>{
      await page.locator('.prototype-review summary').click();
      await page.locator('#prototype-exploration-style').selectOption('scene');
      await page.locator('#prototype-reset').click();
      await page.locator('.prototype-review summary').click();
      assert.equal((await snap()).explorationStyle,'scene');
      await enter();
      await reachStreet();
      await inspect();
      assert.equal(await frame.locator('[data-walk-target]').count(),0);
      await measured('fork-buttons-390');
      const comparison=await completeLoop();
      records.push({mode:'scene',snapshot:comparison,record:await record()});
      for(const key of ['wallet','hero','expedition','deployedIds','simulation','revision','baseRecovery'])assert.deepEqual(comparison[key],baseline[key],key);
      const operations=entry=>entry.record.trace.filter(t=>t.input?.operation).map(t=>t.input);
      assert.deepEqual(operations(records[0]),operations(records[1]));
    });
    await test('suspending-an-approach-cancels-the-commit-and-reduced-motion-can-retry',async()=>{
      await page.locator('.prototype-review summary').click();
      await page.locator('#prototype-exploration-style').selectOption('walk');
      await page.locator('#prototype-reset').click();
      await page.locator('.prototype-review summary').click();
      await enter();
      const before=await snap();
      await marker('ENCOUNTER','NBO_ENCOUNTER_FIRST').evaluate(button=>{
        button.click();
        document.querySelector('button[data-input*=SUSPEND_SESSION]').click();
      });
      await view('SUSPENDED');
      await tap('RESUME_SESSION');
      await view('FIELD');
      assert.equal((await snap()).site.id,before.site.id);
      assert.equal((await snap()).simulation.worldTick,before.simulation.worldTick);
      assert.equal((await record()).trace.filter(t=>t.source==='UI'&&t.input.kind==='ENCOUNTER').length,0);
      await page.emulateMedia({reducedMotion:'reduce'});
      const opened=await marker('ENCOUNTER','NBO_ENCOUNTER_FIRST').evaluate(button=>{
        button.focus();
        button.click();
        return window.cyclePrototype.snapshot().view;
      });
      assert.equal(opened,'ENCOUNTER_CONFIRM');
      assert.equal((await snap()).simulation.worldTick,before.simulation.worldTick);
    });
    await test('both-routes-replay-and-leave-no-persistence-side-effects',async()=>{
      for(const run of records){
        let state=R.createNecromanceGame(run.record.runtimeInitialInput);
        for(const t of run.record.trace.filter(t=>t.input?.operation)){
          state=R.applyNecromanceCommand(state,t.input).save;
          assert.equal(state.revision,t.resultRevision);
        }
        assert.deepEqual(state.expedition,run.snapshot.expedition);
        assert.deepEqual(state.inventory.wallet,run.snapshot.wallet);
        assert.equal(state.world.tick,run.snapshot.simulation.worldTick);
        assert.equal(run.record.persisted,false);
      }
      assert.deepEqual(await page.evaluate(()=>window.spatialSideEffects),[]);
      assert.deepEqual(errors,[]);
    });
    await fs.writeFile(path.join(output,'spatial-exploration-check.json'),JSON.stringify({
      scope:'UR07_SPATIAL_EXPLORATION_COMPARISON',engine,passed:true,checks,layouts,records,errors,
      humanPlayEvaluated:false,physicalDeviceEvaluated:false,
    },null,2)+'\n');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
