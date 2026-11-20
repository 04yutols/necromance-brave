const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input,output] = process.argv.slice(2,4).map(p=>path.resolve(p));
  const engine=process.argv[4]||'chromium';
  const browserType={chromium,webkit}[engine];
  assert(browserType);
  await fs.mkdir(output);
  const R = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const E = await import(pathToFileURL(path.resolve('packages/cardinal-engine/dist/index.js')).href);
  const {movementTicks,investigationTicks} = E.NecromanceWorldRules.snapshot();
  const checks=[],layouts=[],errors=[],runs=[];
  const browser=await browserType.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.explorationSideEffects=[];
      const stop=name=>()=>{window.explorationSideEffects.push(name);throw Error(name);};
      Object.defineProperty(window,'indexedDB',{value:{open:stop('IndexedDB.open')}});
      for (const key of ['setItem','removeItem','clear']) Storage.prototype[key]=stop('storage.'+key);
      window.fetch=stop('fetch');
    });
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const button=(kind,detail)=>frame.locator(`button[data-input*='"kind":"${kind}"']${detail?`[data-input*='${detail}']`:''}`).first();
    const route=id=>frame.locator('[data-route-site="'+id+'"]');
    const snap=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const record=()=>page.evaluate(()=>window.cyclePrototype.reproduction());
    const click=async(kind,detail)=>{
      await button(kind,detail).click();
      assert.equal((await snap()).error,'');
    };
    const capture=async label=>runs.push({label,record:await record(),snapshot:await snap()});
    const test=async(name,fn)=>{await fn();checks.push(name);console.log(name);};
    const shot=async(name,width,height)=>{
      await page.setViewportSize({width,height});
      await frame.locator('main').evaluate(el=>el.scrollTop=0);
      const layout=await frame.evaluate((el,name)=>{
        const main=el.querySelector('main');
        return {name,width:el.clientWidth,height:el.clientHeight,contentHeight:main.clientHeight,
          overflow:el.scrollWidth>el.clientWidth+1||main.scrollWidth>main.clientWidth+1,
          footerVisible:el.querySelector('footer').getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1,
          shortControls:[...el.querySelectorAll('button,summary')].filter(item=>item.getClientRects().length&&item.getBoundingClientRect().height<43.9).length};
      },name);
      assert(!layout.overflow&&layout.footerVisible&&!layout.shortControls&&layout.contentHeight>=120,JSON.stringify(layout));
      layouts.push(layout);
      await frame.screenshot({path:path.join(output,name+'.png')});
    };
    const walk=async id=>{
      const before=await snap();
      const index=(await record()).trace.length;
      await click('FIELD_WALK',id);
      const after=await snap();
      assert.equal(after.site.id,id);
      assert.equal(after.revision,before.revision+1);
      assert.equal(after.simulation.worldTick-before.simulation.worldTick,movementTicks);
      assert.deepEqual(after.hero.resource,before.hero.resource);
      assert.deepEqual((await record()).trace.slice(index).filter(t=>t.input?.operation).map(t=>t.input.operation),[
        {kind:'OPENING_MOVE',destinationId:id},
      ]);
    };
    const win=async id=>{
      await click('ENCOUNTER',id);
      await click('START_BATTLE');
      for(let n=0;(await snap()).battle;n++){
        assert(n<40);
        await click('ACT','NRA_HERO_ATTACK');
        await page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
      }
      assert.equal((await snap()).lastBattle.outcome,'VICTORY');
    };
    await test('departure-map-uses-geography-and-first-contact-appears-in-the-scene',async()=>{
      assert.equal((await snap()).explorationStyle,'scene');
      await click('OPEN_PROLOGUE');
      await click('CONFIRM_PURPOSE');
      await click('SELECT_SITE','D1_ENTRY');
      const map=frame.getByRole('region',{name:'出発先の情報'});
      assert(!(await map.textContent()).includes('目的'));
      assert(!(await map.textContent()).includes('魔狼'));
      await shot('departure-390',390,844);
      await click('DEPART');
      assert.equal((await snap()).site.id,'D1_ENTRY');
      assert.equal(await frame.locator('.cycle-field-landscape [data-input*="NBO_ENCOUNTER_FIRST"]').count(),1);
      assert.equal(await frame.locator('.cycle-field-enemy').evaluate(el=>el.complete&&el.naturalWidth>0),true);
      assert.equal(await route('D1_SAFE').count(),0);
      await shot('entrance-390',390,844);
    });
    await test('battle-and-body-choice-return-to-the-place-and-reveal-the-way-to-shelter',async()=>{
      await win('NBO_ENCOUNTER_FIRST');
      await click('CHOOSE_BODY','ACQUIRE');
      const after=await snap();
      assert.equal(after.site.id,'D1_ENTRY');
      assert.equal(after.view,'FIELD');
      assert.equal(after.owned.length,1);
      const shelter=route('D1_SAFE');
      assert((await shelter.textContent()).includes('退避・手当て'));
      assert((await shelter.textContent()).includes('未踏'));
      await walk('D1_SAFE');
      assert.equal((await snap()).view,'SAFE');
      assert.equal(await button('RECOVER').count(),1);
      await walk('D1_STREET');
    });
    await test('survey-reveals-three-routes-in-place-and-the-map-does-not-spend-time',async()=>{
      const before=await snap();
      for(const id of ['D1_SIDE_SHELL','D1_SIDE_WISP','D1_GATE'])assert.equal(await route(id).count(),0);
      assert.equal(await frame.getByRole('button',{name:'瓦礫の脇を調べる'}).count(),1);
      await shot('before-survey-390',390,844);
      await click('INVESTIGATE','SURVEY_STREET');
      const after=await snap();
      assert.equal(after.site.id,before.site.id);
      assert.equal(after.revision,before.revision+1);
      assert.equal(after.simulation.worldTick-before.simulation.worldTick,investigationTicks);
      for(const [id,evidence] of [['D1_SIDE_SHELL','殻の跡'],['D1_SIDE_WISP','淡い灯'],['D1_GATE','街道の先']]){
        assert((await route(id).textContent()).includes(evidence));
        assert((await route(id).textContent()).includes('未踏'));
      }
      assert((await route('D1_SAFE').textContent()).includes('訪問済み'));
      assert.equal(await button('OPEN_MAP').count(),0);
      await shot('fork-390',390,844);
      const map=frame.getByText('街道の地図',{exact:true});
      await map.click();
      const diagram=frame.getByRole('img',{name:/観測した経路。現在地 崩落した街道/});
      assert(await diagram.isVisible());
      await diagram.scrollIntoViewIfNeeded();
      await frame.screenshot({path:path.join(output,'known-roads-390.png')});
      assert.equal((await snap()).revision,after.revision);
      assert.equal((await snap()).simulation.worldTick,after.simulation.worldTick);
      await map.click();
      await page.setViewportSize({width:320,height:568});
      await click('SUSPEND_SESSION');
      await page.locator('#cycle-text-scale').selectOption('2');
      await click('RESUME_SESSION');
      await shot('fork-320-200',320,568);
      const firstPathInView=await route('D1_SIDE_SHELL').locator('button').evaluate(button=>
        button.getBoundingClientRect().bottom<=button.closest('main').getBoundingClientRect().bottom);
      assert(firstPathInView,'A route must be reachable in the initial view at 200%');
      await click('SUSPEND_SESSION');
      await page.locator('#cycle-text-scale').selectOption('1');
      await click('RESUME_SESSION');
      await page.setViewportSize({width:390,height:844});
      await capture('fork');
    });
    await test('a-side-fight-yields-material-and-the-other-branch-can-be-left-unfought',async()=>{
      await walk('D1_SIDE_SHELL');
      const before=await snap();
      assert.equal(before.site.id,'D1_SIDE_SHELL');
      await win('NBO_ENCOUNTER_SHELL');
      await click('CHOOSE_BODY','MATERIAL');
      const after=await snap();
      assert.equal(after.site.id,'D1_SIDE_SHELL');
      assert(after.wallet.researchRemnants>before.wallet.researchRemnants);
      assert(after.hero.resource.hp<before.hero.resource.hp||after.hero.resource.sp<before.hero.resource.sp);
      await walk('D1_STREET');
      assert((await route('D1_SIDE_SHELL').textContent()).includes('訪問済み'));
      assert((await route('D1_SIDE_WISP').textContent()).includes('未踏'));
      await walk('D1_SIDE_WISP');
      await click('ENCOUNTER','NBO_ENCOUNTER_WISP');
      assert.equal((await snap()).view,'ENCOUNTER_CONFIRM');
      await click('BACK');
      await walk('D1_STREET');
      assert.equal((await snap()).lastBattle.id,after.lastBattle.id);
      assert((await route('D1_SIDE_WISP').textContent()).includes('訪問済み'));
      await click('RETURN_CONFIRM');
      await click('RETURN');
      const home=await snap();
      assert.equal(home.site.id,'B0');
      assert.equal(home.view,'JOURNEY_RESULT');
      assert(home.baseRecovery?.length);
      assert.deepEqual(home.wallet,after.wallet);
      await capture('return-after-optional-exploration');
    });
    await test('all-committed-actions-replay-without-new-rules-or-persistence',async()=>{
      for(const {record,snapshot} of runs){
        let state=R.createNecromanceGame(record.runtimeInitialInput);
        for(const entry of record.trace.filter(t=>t.input?.operation)){
          state=R.applyNecromanceCommand(state,entry.input).save;
          assert.equal(state.revision,entry.resultRevision);
        }
        assert.equal(state.revision,snapshot.revision);
        assert.deepEqual(state.expedition,snapshot.expedition);
        assert.deepEqual(state.inventory.wallet,snapshot.wallet);
        assert.equal(state.world.tick,snapshot.simulation.worldTick);
        assert.equal(record.persisted,false);
        assert.equal(record.normalSaveCreated,false);
      }
      assert.deepEqual(await page.evaluate(()=>window.explorationSideEffects),[]);
      assert.deepEqual(errors,[]);
    });
    await fs.writeFile(path.join(output,'exploration-check.json'),JSON.stringify({
      scope:'UR07_OPENING_EXPLORATION_SCENE',engine,passed:true,checks,layouts,errors,runs,
      humanPlayEvaluated:false,physicalDeviceEvaluated:false,
    },null,2)+'\n');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
