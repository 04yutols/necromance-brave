const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input,output] = process.argv.slice(2,4).map(p=>path.resolve(p));
  const engine=process.argv[4]||'chromium';
  const browserType={chromium,webkit}[engine];
  assert(browserType,`Unknown browser engine: ${engine}`);
  await fs.mkdir(output);
  const R = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const E = await import(pathToFileURL(path.resolve('packages/cardinal-engine/dist/index.js')).href);
  const {movementTicks} = E.NecromanceWorldRules.snapshot();
  const checks=[], layouts=[], errors=[], runs=[];
  const browser=await browserType.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.departureSideEffects=[];
      const stop=name=>()=>{window.departureSideEffects.push(name);throw Error(name);};
      Object.defineProperty(window,'indexedDB',{value:{open:stop('IndexedDB.open')}});
      for (const key of ['setItem','removeItem','clear']) Storage.prototype[key]=stop('storage.'+key);
      window.fetch=stop('fetch');
    });
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const button=(kind,detail)=>frame.locator(`button[data-input*='"kind":"${kind}"']${detail?`[data-input*='${detail}']`:''}`).first();
    const snapshot=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const record=()=>page.evaluate(()=>window.cyclePrototype.reproduction());
    const click=async(kind,detail)=>{
      await button(kind,detail).click();
      assert.equal((await snapshot()).error,'');
    };
    const test=async(id,fn)=>{await fn();checks.push(id);console.log(id);};
    const capture=async label=>runs.push({label,record:await record(),snapshot:await snapshot()});
    const size=async(label,viewport,scale)=>{
      await page.setViewportSize(viewport);
      await page.locator('.prototype-review summary').click();
      await page.selectOption('#prototype-scale',String(scale));
      await page.locator('.prototype-review summary').click();
      const metrics=await frame.evaluate((el,label)=>{
        const main=el.querySelector('main');
        const footer=el.querySelector('footer');
        return {label,width:el.clientWidth,height:el.clientHeight,
          overflow:el.scrollWidth>el.clientWidth+1||main.scrollWidth>main.clientWidth+1,
          contentHeight:main.clientHeight,footerVisible:footer.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1,
          shortControls:[...el.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().height<43.9).length};
      },label);
      assert(!metrics.overflow&&metrics.contentHeight>=150&&metrics.footerVisible&&!metrics.shortControls,JSON.stringify(metrics));
      layouts.push(metrics);
      await frame.screenshot({path:path.join(output,label+'.png')});
    };
    const configure=async(roster,style='map')=>{
      await page.locator('.prototype-review summary').click();
      await page.selectOption('#prototype-roster',String(roster));
      await page.selectOption('#prototype-departure-style',style);
      await page.click('#prototype-reset');
      await page.locator('.prototype-review summary').click();
    };
    const opening=async()=>{
      assert.equal((await snapshot()).view,'TITLE');
      await click('OPEN_PROLOGUE');
      await click('CONFIRM_PURPOSE');
      assert.equal((await snapshot()).view,'MAP');
    };
    const select=async()=>click('SELECT_SITE','D1_ENTRY');
    const move=async id=>{await click('OPEN_MAP');await click('SELECT_SITE',id);await click('CONFIRM_MOVE');await click('MOVE');};
    const start=async id=>{await click('ENCOUNTER',id);await click('START_BATTLE');};
    const act=async ability=>{
      await click('ACT',ability);
      await page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
    };
    const uiInputs=(reproduction,first)=>reproduction.trace.slice(first).filter(t=>t.source==='UI').map(t=>t.input.kind);
    let direct, directInputs, priorPosition;
    await test('first-map-shows-purpose-and-resources-with-unknown-threats-before-commit',async()=>{
      assert.equal((await snapshot()).departureStyle,'map');
      await opening();
      const before=await snapshot();
      assert(await button('DEPART').isDisabled());
      assert.equal(await button('OPEN_PREPARATION').count(),0);
      await select();
      const selected=await snapshot();
      assert.equal(selected.selectedSiteId,'D1_ENTRY');
      assert.equal(await button('SELECT_SITE','D1_ENTRY').getAttribute('aria-pressed'),'true');
      assert.equal(selected.revision,before.revision);
      assert.equal(selected.simulation.worldTick,before.simulation.worldTick);
      assert.deepEqual(selected.simulation.prngStates,before.simulation.prngStates);
      assert.deepEqual(selected.knownThreats,[]);
      const panel=frame.getByRole('region',{name:'出発先の情報'});
      for (const label of ['王都の入口','王都へ続く道を確かめる','危険の情報','未確認','配備中の死霊','なし','携行薬','0 個']) {
        assert((await panel.textContent()).includes(label),label);
      }
      assert(!(await frame.textContent()).includes('魔狼'), 'The first map should not disclose the unobserved enemy');
      await size('map-390-100',{width:390,height:844},1);
      await size('map-320-200',{width:320,height:568},2);
      const titleHeight=await frame.locator('header b').evaluate(el=>el.getBoundingClientRect().height);
      assert(titleHeight<=48,'The map title must fit on one line at 200%');
      await page.setViewportSize({width:390,height:844});
      await page.locator('.prototype-review summary').click();
      await page.selectOption('#prototype-scale','1');
      await page.locator('.prototype-review summary').click();
      priorPosition=(await record()).trace.length;
    });
    await test('the-new-route-departs-once-in-one-input-and-continues-through-return',async()=>{
      const before=await snapshot();
      await button('DEPART').dblclick();
      direct=await snapshot();
      assert.equal(direct.error,'');
      assert.equal(direct.site.id,'D1_ENTRY');
      assert.equal(direct.revision,before.revision+1);
      assert.equal(direct.simulation.worldTick-before.simulation.worldTick,movementTicks);
      assert.equal(direct.view,'FIELD');
      const reproduction=await record();
      assert.equal(reproduction.trace.filter(t=>t.input?.operation?.kind==='OPENING_MOVE').length,1);
      directInputs=uiInputs(reproduction,priorPosition);
      assert.deepEqual(directInputs,['DEPART']);
      await capture('direct-departure');
      await start('NBO_ENCOUNTER_FIRST');
      for (let n=0;(await snapshot()).battle;n++) {
        assert(n<30);await act('NRA_HERO_ATTACK');
      }
      await click('CHOOSE_BODY','ACQUIRE');
      assert.equal((await snapshot()).lastBattle.outcome,'VICTORY');
      await click('RETURN_CONFIRM');
      await click('RETURN');
      const base=await snapshot();
      assert.equal(base.view,'JOURNEY_RESULT');
      assert.equal(base.hero.resource.hp,base.hero.stats.maxHp);
      assert(base.baseRecovery?.length);
      await click('CLOSE_JOURNEY');
      await click('OPEN_MAP');
      await select();
      const revealed=await snapshot();
      const wolf=E.NecromanceRules.species('NRS_WOLF').skeletonDefinition.nameJa;
      assert.deepEqual(revealed.knownThreats,[wolf]);
      assert((await frame.textContent()).includes('遭遇済み：'+wolf));
      assert.equal(revealed.owned.length,1);
      await capture('return-and-observed-risk');
    });
    await test('the-comparison-route-departs-in-two-inputs-with-identical-runtime-state',async()=>{
      await configure(0,'preparation');
      await opening();
      await select();
      const traceStart=(await record()).trace.length;
      await click('OPEN_PREPARATION');
      assert.equal((await snapshot()).view,'PREPARATION');
      await click('DEPART');
      const comparison=await snapshot();
      assert.deepEqual(uiInputs(await record(),traceStart),['OPEN_PREPARATION','DEPART']);
      for (const key of ['wallet','hero','expedition','deployedIds','simulation','revision']) assert.deepEqual(comparison[key],direct[key],key);
      assert.equal(comparison.autoRecoverAtBase,true);
      await capture('preparation-comparison');
    });
    await test('optional-preparation-keeps-the-destination-and-updates-equipment-and-formation',async()=>{
      await configure(1);
      await click('OPEN_MAP');
      await select();
      const selected=await snapshot();
      const optionalStart=(await record()).trace.length;
      const companion=selected.owned[0];
      const item=selected.items.find(i=>!i.equipped);
      assert(companion.deployed);
      assert(item);
      await click('OPEN_PREPARATION');
      assert.equal((await snapshot()).revision,selected.revision);
      assert.equal(await button('DEPART').count(),0);
      await size('prep-390-100',{width:390,height:844},1);
      await click('OPEN_INVENTORY');
      await click('OPEN_COMPARE',item.id);
      await click('EQUIP_ITEM');
      await click('BACK');
      await click('BACK');
      assert.equal((await snapshot()).view,'PREPARATION');
      await click('OPEN_ROSTER');
      await click('TOGGLE_MEMBER',companion.individualId);
      await click('PREPARE');
      await click('BACK');
      await click('OPEN_WORLD');
      await click('BACK');
      await click('BACK');
      const map=await snapshot();
      assert.equal(map.view,'MAP');
      assert.equal(map.selectedSiteId,selected.selectedSiteId);
      assert.deepEqual(map.deployedIds,[]);
      assert(map.items.find(i=>i.id===item.id).equipped);
      assert((await frame.getByRole('region',{name:'出発先の情報'}).textContent()).includes('配備中の死霊なし'));
      assert(!(await record()).trace.slice(optionalStart).some(t=>t.input?.operation?.kind==='OPENING_MOVE'));
      assert.equal(await button('DEPART').isDisabled(),false);
      await click('DEPART');
      assert.equal((await snapshot()).site.id,selected.selectedSiteId);
      await capture('optional-preparation');
    });
    await test('a-live-dispersal-blocks-departure-until-reconstructed-from-the-map',async()=>{
      await configure(1);
      await click('OPEN_MAP');
      await select();
      await click('DEPART');
      await move('D1_SAFE');
      await move('D1_STREET');
      await click('INVESTIGATE','SURVEY_STREET');
      await move('D1_GATE');
      await start('NBO_ENCOUNTER_GUARDIAN');
      for (let n=0;!(await snapshot()).owned[0].dispersedExpeditionId;n++) {
        assert(n<60);await act('NRA_HERO_DEFEND');assert((await snapshot()).battle);
      }
      await click('BATTLE_PANEL','BATTLE_STATUS');
      await click('RETREAT_CONFIRM');
      await click('RETREAT');
      await click('CLOSE_RESULT');
      await click('RETURN_CONFIRM');
      await click('RETURN');
      await click('CLOSE_JOURNEY');
      await click('OPEN_MAP');
      await select();
      const blocked=await snapshot();
      assert.equal(blocked.moveReasons.D1_ENTRY,'RECONSTRUCTION_REQUIRED');
      assert(await button('DEPART').isDisabled());
      assert((await frame.textContent()).includes('離散した死霊を再構成するか、編成から外してください。'));
      assert(await button('OPEN_ROSTER').isVisible());
      const dispersed=blocked.owned[0];
      assert(dispersed.dispersedExpeditionId);
      await size('blocked-390-100',{width:390,height:844},1);
      await click('OPEN_ROSTER');
      assert.equal((await snapshot()).revision,blocked.revision);
      await click('RECONSTRUCT',dispersed.individualId);
      await click('BACK');
      const ready=await snapshot();
      assert.equal(ready.selectedSiteId,'D1_ENTRY');
      assert.equal(ready.moveReasons.D1_ENTRY,null);
      assert.equal(await button('DEPART').isDisabled(),false);
      assert.equal(ready.owned[0].dispersedExpeditionId,null);
      assert.equal(ready.owned[0].coreId,dispersed.coreId);
      await click('DEPART');
      assert.equal((await snapshot()).site.id,'D1_ENTRY');
      await capture('blocked-then-reconstructed');
    });
    await test('all-runs-replay-independently-and-preserve-no-persistence',async()=>{
      for (const {record,snapshot} of runs) {
        let game=R.createNecromanceGame(record.runtimeInitialInput);
        for (const step of record.trace.filter(t=>t.input?.operation)) {
          game=R.applyNecromanceCommand(game,step.input).save;
          assert.equal(game.revision,step.resultRevision);
        }
        assert.equal(game.revision,snapshot.revision);
        assert.deepEqual(game.expedition,snapshot.expedition);
        assert.equal(game.world.tick,snapshot.simulation.worldTick);
        assert.deepEqual(game.ownership.deployedIds,snapshot.deployedIds);
        assert.deepEqual(game.inventory.wallet,snapshot.wallet);
        assert.deepEqual(game.inventory.resourcesByOwner[game.identity.protagonistId],snapshot.hero.resource);
        assert.equal(record.normalSaveCreated,false);
        assert.equal(record.persisted,false);
      }
      assert.deepEqual(await page.evaluate(()=>window.departureSideEffects),[]);
      assert.deepEqual(errors,[]);
    });
    await fs.writeFile(path.join(output,'map-departure-check.json'),JSON.stringify({
      scope:'UR07_MAP_DEPARTURE_COMPARISON',passed:true,engine,checks,layouts,errors,runs,
      requiredInputsAfterSelection:{map:directInputs.length,preparation:2},humanPlayEvaluated:false,physicalDeviceEvaluated:false,
    },null,2)+'\n');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
