const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input,output] = process.argv.slice(2,4).map(directory=>path.resolve(directory));
  const engine = process.argv[4];
  const runtime = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  await fs.mkdir(output);
  const browser = await {chromium,webkit}[engine].launch();
  try {
    const page = await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors = [], checks = [], layouts = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const snap=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const record=()=>page.evaluate(()=>window.cyclePrototype.reproduction());
    const button=(kind,value='')=>frame.locator(`button[data-input*='"kind":"${kind}"']${value?`[data-input*='${value}']`:''}`).first();
    const tap=async(kind,value)=>{await button(kind,value).tap();assert.equal((await snap()).error,'');};
    const untilTurn=()=>page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
    async function capture(name) {
      const layout=await frame.evaluate((el,name)=>{
        const main=el.querySelector('main'),footer=el.querySelector('footer');
        const buttons=[...footer.querySelectorAll('button')];
        return {name,width:el.clientWidth,bodyHeight:main.clientHeight,scrollNeeded:main.scrollHeight>main.clientHeight+1,
          footerVisible:footer.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1,
          controlHeights:buttons.map(button=>button.getBoundingClientRect().height)};
      },name);
      assert(!layout.scrollNeeded&&layout.footerVisible&&layout.controlHeights.every(height=>height>=44),JSON.stringify(layout));
      await frame.screenshot({path:path.join(output,name+'.png')});
      layouts.push(layout);
    }

    await tap('OPEN_PROLOGUE');
    await tap('CONFIRM_PURPOSE');
    await tap('SELECT_SITE','D1_ENTRY');
    await tap('DEPART');
    const firstExpeditionId=(await snap()).expedition.id;
    await tap('ENCOUNTER','NBO_ENCOUNTER_FIRST');
    await untilTurn();
    for(let turns=0;(await snap()).battle;turns++){
      assert(turns<40);
      await tap('ACT','NRA_HERO_ATTACK');
      await untilTurn();
    }
    const victory=await snap();
    assert.equal(victory.lastBattle.outcome,'VICTORY');
    const reward=victory.lastBattle.drops[0].item;
    await tap('CHOOSE_BODY','ACQUIRE');
    const individual=(await snap()).owned[0];
    assert(individual.individualId&&individual.coreId);
    await tap('RETURN_CONFIRM');
    await tap('RETURN');
    const home=await snap();
    assert.equal(home.view,'JOURNEY_RESULT');
    assert.equal(home.site.id,'B0');
    assert.equal(home.hero.resource.hp,home.hero.stats.maxHp);
    assert.equal(home.hero.resource.sp,home.hero.stats.maxSp);
    assert.deepEqual(home.wallet,victory.wallet);
    await capture('return-320');
    await page.setViewportSize({width:390,height:844});
    await capture('return-390');
    checks.push('normal-first-victory-leads-to-a-compact-return-screen-with-map-and-hub');

    await frame.locator('[data-field-sheet="combat-loot-sheet"]').tap();
    await frame.getByRole('button',{name:'武具を比べる'}).tap();
    assert.equal((await snap()).selectedItem.id,reward.id);
    await tap('EQUIP_ITEM');
    await tap('BACK');
    assert.equal((await snap()).view,'JOURNEY_RESULT');
    await tap('OPEN_ROSTER');
    await tap('TOGGLE_MEMBER',individual.individualId);
    assert.deepEqual((await snap()).deployedIds,[]);
    await tap('PREPARE');
    await tap('BACK');
    const prepared=await snap();
    assert.equal(prepared.view,'JOURNEY_RESULT');
    assert.equal(prepared.items.find(item=>item.id===reward.id).equipped,true);
    assert.deepEqual(prepared.deployedIds,[individual.individualId]);
    checks.push('claimed-equipment-and-the-same-undead-can-be-prepared-from-the-results');

    await tap('OPEN_MAP');
    assert.equal((await snap()).view,'MAP');
    assert(await button('DEPART').isDisabled());
    await tap('BACK');
    assert.equal((await snap()).view,'JOURNEY_RESULT');
    assert(await button('OPEN_MAP').evaluate(el=>el===document.activeElement));
    await tap('OPEN_MAP');
    await tap('SELECT_SITE','D1_ENTRY');
    const map=await snap();
    assert.equal(map.site.id,'B0');
    assert.equal(map.revision,prepared.revision);
    assert.deepEqual(map.simulation,prepared.simulation);
    assert.deepEqual(map.wallet,prepared.wallet);
    assert.match(await frame.locator('.cycle-departure-detail').textContent(),new RegExp(individual.name));
    await frame.screenshot({path:path.join(output,'next-map-390.png')});
    checks.push('viewing-the-map-and-going-back-preserve-the-confirmed-journey-and-world-time');

    await tap('DEPART');
    const field=await snap();
    assert.notEqual(field.expedition.id,firstExpeditionId);
    assert.equal(field.site.id,'D1_ENTRY');
    assert.equal(field.items.find(item=>item.id===reward.id).equipped,true);
    assert.equal(field.owned[0].coreId,individual.coreId);
    await tap('ENCOUNTER','NBO_ENCOUNTER_WOLF_REVISIT');
    await untilTurn();
    const battle=await snap();
    assert.equal(battle.battle.participants.find(unit=>unit.role==='UNDEAD').id,individual.individualId);
    assert.deepEqual(battle.wallet,home.wallet);
    checks.push('next-expedition-and-battle-retain-the-equipped-item-and-individual');

    const reproduction=await record();
    let game=runtime.createNecromanceGame(reproduction.runtimeInitialInput);
    for(const input of reproduction.trace.filter(step=>step.input?.operation)) {
      game=runtime.applyNecromanceCommand(game,input.input).save;
      assert.equal(game.revision,input.resultRevision);
    }
    const operations=reproduction.trace.flatMap(step=>step.input?.operation?[step.input.operation.kind]:[]);
    assert.equal(operations.filter(kind=>kind==='RETURN').length,1);
    assert.equal(operations.filter(kind=>kind==='ACQUIRE').length,1);
    assert.equal(operations.filter(kind=>kind==='EQUIP_ITEM').length,1);
    assert.equal(operations.filter(kind=>kind==='PREPARE').length,1);
    assert.deepEqual(game.inventory.wallet,battle.wallet);
    assert.equal(game.inventory.equipment.equipped[reward.slot],reward.id);
    assert.deepEqual(game.ownership.deployedIds,[individual.individualId]);
    assert.equal(reproduction.normalSaveCreated,false);
    assert.deepEqual(errors,[]);
    checks.push('canonical-replay-executes-the-same-operations-without-duplicating-rewards');
    await fs.writeFile(path.join(output,'redeparture-check.json'),JSON.stringify({passed:true,engine,checks,layouts,operations,reproduction,errors},null,2)+'\n');
    console.log(JSON.stringify({passed:true,engine,checks:checks.length}));
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
