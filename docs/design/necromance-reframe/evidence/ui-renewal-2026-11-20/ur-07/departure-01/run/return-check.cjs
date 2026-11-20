const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('@playwright/test');

async function run() {
  const [input,output] = process.argv.slice(2).map(p=>path.resolve(p));
  await fs.mkdir(output);
  const R = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const E = await import(pathToFileURL(path.resolve('packages/cardinal-engine/dist/index.js')).href);
  const {preparationTicks,movementTicks} = E.NecromanceWorldRules.snapshot();
  const checks=[], runs=[], layouts=[], errors=[];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.returnSideEffects=[];
      const stop=name=>()=>{window.returnSideEffects.push(name);throw Error(name);};
      Object.defineProperty(window,'indexedDB',{value:{open:stop('IndexedDB.open')}});
      for (const key of ['setItem','removeItem','clear']) Storage.prototype[key]=stop('storage.'+key);
      window.fetch=stop('fetch');
    });
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const snap=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const record=()=>page.evaluate(()=>window.cyclePrototype.reproduction());
    const button=(kind,detail)=>frame.locator(`button[data-input*='"kind":"${kind}"']${detail?`[data-input*='${detail}']`:''}`).first();
    const click=async(kind,detail)=>{
      await button(kind,detail).click();
      assert.equal((await snap()).error,'');
    };
    const test=async(id,fn)=>{await fn();checks.push(id);console.log(id);};
    const reset=async(n=0)=>{
      await page.locator('.prototype-review summary').click();
      await page.selectOption('#prototype-roster',String(n));
      await page.click('#prototype-reset');
      await page.locator('.prototype-review summary').click();
      if (!n) {
        await click('OPEN_PROLOGUE');
        await click('CONFIRM_PURPOSE');
      } else await click('OPEN_MAP');
    };
    const depart=async()=>{
      await click('SELECT_SITE','D1_ENTRY');
      await click('OPEN_PREPARATION');
      assert.equal(await button('RECOVER').count(),0);
      await click('DEPART');
    };
    const move=async id=>{await click('OPEN_MAP');await click('SELECT_SITE',id);await click('CONFIRM_MOVE');await click('MOVE');};
    const start=async id=>{await click('ENCOUNTER',id);await click('START_BATTLE');};
    const settle=()=>page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
    const act=async ability=>{await click('ACT',ability);await settle();};
    const retreat=async()=>{await click('BATTLE_PANEL','BATTLE_STATUS');await click('RETREAT_CONFIRM');await click('RETREAT');await click('CLOSE_RESULT');};
    const full=actor=>assert.deepEqual(actor.resource,{hp:actor.stats.maxHp,sp:actor.stats.maxSp});
    const hasLoss=actor=>actor.resource.hp<actor.stats.maxHp||actor.resource.sp<actor.stats.maxSp;
    const returnNormally=async()=>{await click('RETURN_CONFIRM');await click('RETURN');};
    const recoverySteps=async()=> (await record()).trace.filter(step=>step.source==='AUTOMATIC'&&step.input?.operation?.kind==='RECOVER');
    const capture=async label=>runs.push({label,reproduction:await record(),snapshot:await snap()});
    const measure=async label=>layouts.push(await frame.evaluate((el,label)=>{
      const content=el.querySelector('main');
      return {label,width:el.clientWidth,overflow:el.scrollWidth>el.clientWidth+1||content.scrollWidth>content.clientWidth+1,
        contentHeight:content.clientHeight,shortControls:[...el.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().height<43.9).length};
    },label));
    await test('victory-then-return-heals-once-without-changing-rewards',async()=>{
      await reset();
      await depart();
      await start('NBO_ENCOUNTER_FIRST');
      for (let n=0;(await snap()).battle;n++) {assert(n<30);await act('NRA_HERO_ATTACK');}
      await click('CHOOSE_BODY','ACQUIRE');
      const field=await snap();
      assert.equal(field.lastBattle.outcome,'VICTORY');
      assert(hasLoss(field.hero));
      assert.equal(field.baseRecovery,null);
      await click('RETURN_CONFIRM');
      assert.deepEqual((await snap()).hero.resource,field.hero.resource);
      assert((await frame.textContent()).includes('拠点に着くとHP・SPが回復します。'));
      await click('RETURN');
      const base=await snap();
      assert.equal(base.view,'JOURNEY_RESULT');
      assert.equal(base.site.id,'B0');
      full(base.hero);
      assert.deepEqual(base.baseRecovery[0].before,field.hero.resource);
      assert.deepEqual(base.baseRecovery[0].after,base.hero.resource);
      assert.equal(base.simulation.worldTick-field.simulation.worldTick,movementTicks+preparationTicks);
      assert.deepEqual(base.wallet,field.wallet);
      assert.equal(base.lastBattle.id,field.lastBattle.id);
      assert(base.lastJourney.colGained>0);
      assert((await frame.textContent()).includes('拠点で回復'));
      assert.equal(await button('RECOVER').count(),0);
      assert(await frame.getByRole('heading',{name:'拠点で回復'}).evaluate(heading=>
        heading.nextElementSibling.getBoundingClientRect().bottom<=heading.closest('main').getBoundingClientRect().bottom));
      await measure('return-390-100');
      await frame.screenshot({path:path.join(output,'return-390-100.png')});
      await page.setViewportSize({width:320,height:568});
      await page.locator('.prototype-review summary').click();
      await page.selectOption('#prototype-scale','2');
      await page.locator('.prototype-review summary').click();
      await measure('return-320-200');
      await page.locator('.prototype-review summary').click();
      await page.selectOption('#prototype-scale','1');
      await page.locator('.prototype-review summary').click();
      await page.setViewportSize({width:390,height:844});
      await click('OPEN_ROSTER');
      await click('BACK');
      assert.equal((await snap()).revision,base.revision);
      assert.equal((await recoverySteps()).length,1);
      await capture('return-after-victory');
      await click('CLOSE_JOURNEY');
      assert.equal(await button('RECOVER').count(),0);
      assert.equal((await snap()).revision,base.revision);
    });
    await test('full-party-return-adds-only-travel-time',async()=>{
      await reset();
      await depart();
      const field=await snap();
      full(field.hero);
      await returnNormally();
      const base=await snap();
      assert.equal(base.simulation.worldTick-field.simulation.worldTick,movementTicks);
      assert.equal(base.baseRecovery,null);
      assert.equal((await recoverySteps()).length,0);
      await capture('full-return');
    });
    await test('map-arrival-heals-the-hero-and-undead-with-the-same-ids',async()=>{
      await reset(1);
      await depart();
      await start('NBO_ENCOUNTER_WOLF_REVISIT');
      const before=await snap();
      const undead=before.owned[0];
      // Spend SP on an actual command to guarantee visible depletion.
      await click('BATTLE_PANEL','SKILLS');
      await click('SELECT_ABILITY','NRA_BIND');
      await click('ACT');
      await settle();
      await retreat();
      const field=await snap();
      assert(hasLoss(field.hero));
      assert(hasLoss(field.owned[0]));
      await move('B0');
      const base=await snap();
      assert.equal(base.view,'HUB');
      assert.equal(base.site.id,'B0');
      assert.equal(base.notice,'拠点でHP・SPが回復しました。');
      assert.equal(await button('RECOVER').count(),0);
      full(base.hero);
      full(base.owned[0]);
      for (const key of ['individualId','coreId','growth','policy']) assert.deepEqual(base.owned[0][key],undead[key]);
      assert.equal(base.simulation.worldTick-field.simulation.worldTick,movementTicks+preparationTicks);
      assert.equal((await recoverySteps()).length,1);
      await capture('map-arrival');
    });
    await test('field-safe-point-retains-manual-healing-and-dispersal-persists-at-base',async()=>{
      await reset(1);
      await depart();
      await move('D1_SAFE');
      await move('D1_STREET');
      await click('INVESTIGATE','SURVEY_STREET');
      await move('D1_GATE');
      await start('NBO_ENCOUNTER_GUARDIAN');
      for (let n=0;!(await snap()).owned[0].dispersedExpeditionId;n++) {
        assert(n<60);await act('NRA_HERO_DEFEND');assert((await snap()).battle);
      }
      await retreat();
      await move('D1_STREET');
      await move('D1_SAFE');
      const safe=await snap();
      assert.equal(safe.site.id,'D1_SAFE');
      assert(hasLoss(safe.hero));
      assert.equal(safe.baseRecovery,null);
      assert.equal(await button('RECOVER').count(),1);
      assert.equal((await recoverySteps()).length,0);
      const dispersed=safe.owned[0];
      await returnNormally();
      const base=await snap();
      assert.equal(base.site.id,'B0');
      full(base.hero);
      assert.equal((await recoverySteps()).length,1);
      assert.deepEqual(base.owned[0],dispersed);
      assert.equal(base.baseRecovery.length,1);
      await click('OPEN_ROSTER');
      assert.equal(await button('RECONSTRUCT').count(),1);
      await capture('base-with-dispersed-undead');
    });
    await test('defeat-returned-to-base-heals-without-a-victory-or-body',async()=>{
      await reset();
      await depart();
      await start('NBO_ENCOUNTER_FIRST');
      const before=await snap();
      const cost=E.NecromanceRules.ability('NRA_BIND').spCost;
      let bank=false;
      for (let n=0;(await snap()).battle;n++) {
        assert(n<150);
        const s=await snap();
        if (s.hero.resource.sp<cost) bank=true;
        if (s.hero.resource.sp===s.hero.stats.maxSp) bank=false;
        if (bank) await act('NRA_HERO_DEFEND');
        else {
          await click('BATTLE_PANEL','SKILLS');await click('SELECT_ABILITY','NRA_BIND');await click('ACT');await settle();
        }
      }
      const base=await snap();
      assert.equal(base.lastBattle.outcome,'DEFEAT');
      assert.equal(base.lastJourney.status,'DEFEAT');
      assert.equal(base.pendingBody,null);
      assert.equal(base.site.id,'B0');
      assert.deepEqual(base.wallet,before.wallet);
      assert.deepEqual(base.hero.growth,before.hero.growth);
      full(base.hero);
      assert.equal(base.baseRecovery[0].before.hp,0);
      assert((await frame.textContent()).includes('敗北'));
      assert((await frame.textContent()).includes('拠点で回復'));
      assert.equal((await recoverySteps()).length,1);
      await capture('base-defeat');
      await click('CLOSE_RESULT');
      assert.equal((await snap()).revision,base.revision);
    });
    await test('recorded-arrival-and-recovery-replay-and-retry-without-duplication',async()=>{
      for (const {reproduction,snapshot} of runs) {
        let game=R.createNecromanceGame(reproduction.runtimeInitialInput);
        assert.equal(reproduction.case.autoRecoverAtBase,true);
        for (const step of reproduction.trace.filter(t=>t.input?.operation)) {
          const before=game;
          game=R.applyNecromanceCommand(game,step.input).save;
          assert.equal(game.revision,step.resultRevision);
          if (step.source==='AUTOMATIC'&&step.input.operation.kind==='RECOVER') {
            assert.equal(before.expedition.siteId,'B0');
            assert.equal(game.world.tick-before.world.tick,preparationTicks);
            assert.deepEqual(R.applyNecromanceCommand(game,step.input).save,game);
          }
        }
        assert.equal(game.revision,snapshot.revision);
        assert.equal(game.world.tick,snapshot.simulation.worldTick);
        assert.deepEqual(game.inventory.wallet,snapshot.wallet);
        assert.deepEqual(game.inventory.resourcesByOwner[game.identity.protagonistId],snapshot.hero.resource);
        for (const u of snapshot.owned) assert.deepEqual(game.inventory.resourcesByOwner[u.individualId],u.resource);
      }
    });
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>window.returnSideEffects),[]);
    assert(layouts.every(l=>!l.overflow&&l.contentHeight>=80&&!l.shortControls),JSON.stringify(layouts));
    await fs.writeFile(path.join(output,'return-check.json'),JSON.stringify({
      scope:'UR07_PROTOTYPE_BASE_ARRIVAL',passed:true,checks,layouts,errors,runs,
      gameRuntimeExecuted:true,normalSaveCreated:false,persistenceConnected:false,humanPlayEvaluated:false,physicalDeviceEvaluated:false,
    },null,2)+'\n');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
