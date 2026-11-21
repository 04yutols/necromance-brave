const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input,output] = process.argv.slice(2,4).map(directory=>path.resolve(directory));
  const engine = process.argv[4];
  await fs.mkdir(output);
  const browser = await {chromium,webkit}[engine].launch();
  try {
    const page = await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors = [], checks = [], layouts = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame = page.locator('#prototype-frame');
    const scene = frame.locator('.cycle-battle-scene');
    const panel = frame.locator('#cycle-combat-panel');
    const button = (kind,value='')=>frame.locator(`button[data-input*='"kind":"${kind}"']${value?`[data-input*='${value}']`:''}`).first();
    const snapshot = ()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const trace = ()=>page.evaluate(()=>window.cyclePrototype.trace());
    const tap = async (kind,value)=>{
      await button(kind,value).tap();
      assert.equal((await snapshot()).error,'');
    };
    const waitTurn = ()=>page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase==='WAITING_INPUT');
    const currentScene = ()=>scene.evaluate(el=>{window.initialScene=el;});
    const sameScene = ()=>scene.evaluate(el=>el===window.initialScene && el.isConnected);
    const unchanged = async before=>{
      const after = await snapshot();
      assert.equal(after.revision,before.revision);
      assert.equal(after.simulation.worldTick,before.simulation.worldTick);
      assert.equal(after.battle.actionCount,before.battle.actionCount);
      assert.deepEqual(after.battle.pendingDirective,before.battle.pendingDirective);
    };
    async function capture(name) {
      const layout = await frame.evaluate((el,name)=>{
        const bounds=el.getBoundingClientRect(),battle=el.querySelector('.cycle-battle-scene').getBoundingClientRect();
        const sheet=el.querySelector('#cycle-combat-panel').getBoundingClientRect();
        const footer=el.querySelector('.cycle-combat-confirm')?.getBoundingClientRect();
        const visible=rect=>rect?.height>0 && rect.top>=bounds.top-1 && rect.bottom<=bounds.bottom+1;
        return {name, battleHeight:battle.height, panelHeight:sheet.height, panelVisible:visible(sheet),
          battleVisible:visible(battle), confirmVisible:footer ? visible(footer) : null,
          horizontalOverflow:el.scrollWidth>el.clientWidth+1};
      },name);
      assert(layout.battleHeight>=64 && layout.panelVisible && layout.battleVisible && !layout.horizontalOverflow,JSON.stringify(layout));
      assert.notEqual(layout.confirmVisible,false);
      await frame.screenshot({path:path.join(output,name+'.png')});
      layouts.push(layout);
    }
    async function enter(encounter, first) {
      if(first){await tap('OPEN_PROLOGUE');await tap('CONFIRM_PURPOSE');}
      else await tap('OPEN_MAP');
      await tap('SELECT_SITE','D1_ENTRY');
      await tap('DEPART');
      await tap('ENCOUNTER',encounter);
      await waitTurn();
      await currentScene();
    }

    await enter('NBO_ENCOUNTER_FIRST',true);
    const before = await snapshot();
    const bind = before.battle.abilities.find(a=>a.id==='NRA_BIND');
    await tap('BATTLE_PANEL','SKILLS');
    assert.equal(await frame.locator(':scope > .cycle-header b').textContent(),'戦闘');
    assert(await sameScene());
    await capture('skills-320');
    await tap('SELECT_ABILITY','NRA_BIND');
    assert(await sameScene());
    assert.match(await panel.locator('.cycle-combat-cost').textContent(),new RegExp(bind.sp+' SP.+ '+bind.wait+' CTB'));
    assert.equal(await frame.locator('.cycle-battle-scene .is-targeted').getAttribute('data-battle-unit'),before.battle.enemyId);
    assert.equal(await button('SELECT_TARGET').count(),0);
    await capture('target-320');
    assert.equal(layouts[0].battleHeight,layouts[1].battleHeight);
    assert.equal(layouts[0].panelHeight,layouts[1].panelHeight);
    await tap('BATTLE_PANEL','BATTLE_STATUS');
    assert(await sameScene());
    await tap('BACK');
    assert(await sameScene());
    assert.equal((await snapshot()).battle.selection.targetId,before.battle.enemyId);
    await unchanged(before);
    checks.push('battle-stays-mounted-and-same-size-from-skills-to-target-and-status');

    await page.keyboard.press('Escape');
    assert(await sameScene());
    assert.equal(await panel.count(),0);
    assert.equal((await snapshot()).battle.selection.targetId,null);
    assert.equal(await page.evaluate(()=>JSON.parse(document.activeElement.dataset.input).panel),'SKILLS');
    await unchanged(before);
    checks.push('escape-closes-draft-and-restores-focus-without-spending-a-turn');

    await page.setViewportSize({width:390,height:844});
    await tap('BATTLE_PANEL','SKILLS');
    await tap('SELECT_ABILITY','NRA_BIND');
    await capture('target-390');
    await page.setViewportSize({width:320,height:568});
    await tap('SUSPEND_SESSION');
    await frame.locator('#cycle-text-scale').selectOption('2');
    await tap('RESUME_SESSION');
    assert.equal((await snapshot()).view,'TARGET');
    assert.equal((await snapshot()).battle.selection.targetId,before.battle.enemyId);
    await panel.locator('.cycle-combat-cost').evaluate(el=>el.scrollIntoView({block:'start'}));
    await capture('target-320-text200');
    await tap('SUSPEND_SESSION');
    await frame.locator('#cycle-text-scale').selectOption('1');
    await tap('RESUME_SESSION');
    await button('ACT').evaluate(el=>{el.click();el.click();});
    await waitTurn();
    assert.equal(await panel.count(),0);
    const acted = (await trace()).filter(e=>e.input?.operation?.kind==='ACT_TACTICAL');
    assert.equal(acted.length,1);
    assert.equal(acted[0].input.operation.abilityId,bind.id);
    assert.equal(acted[0].input.operation.targetId,before.battle.enemyId);
    checks.push('pending-skill-survives-pause-and-200-percent-text');
    checks.push('one-confirmation-closes-panel-and-automatically-reaches-next-hero-turn');

    await page.locator('.prototype-review summary').click();
    await page.locator('#prototype-roster').selectOption('1');
    await page.locator('#prototype-reset').click();
    await page.locator('.prototype-review summary').click();
    await enter('NBO_ENCOUNTER_WOLF_REVISIT',false);
    const withUndead=await snapshot();
    await tap('BATTLE_PANEL','SKILLS');
    await tap('SELECT_ABILITY','NRA_HERO_DEFEND');
    await tap('BATTLE_PANEL','DIRECTIVE');
    assert(await sameScene());
    await tap('ATTACH_DIRECTIVE');
    assert(await sameScene());
    const draft=(await snapshot()).battle.selection;
    assert(draft.directive);
    assert.equal(draft.targetId,withUndead.battle.heroId);
    await unchanged(withUndead);
    await capture('directive-320');
    await tap('ACT');
    const sent=(await trace()).filter(e=>e.source==='USER'&&e.input?.operation?.kind==='ACT_TACTICAL');
    assert.equal(sent.length,1);
    assert.deepEqual(sent[0].input.operation.directive,draft.directive);
    checks.push('directive-is-chosen-in-the-same-panel-and-sent-with-the-hero-action');
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(output,'combat-panel-check.json'),JSON.stringify({passed:true,engine,checks,layouts,errors},null,2)+'\n');
    console.log(JSON.stringify({passed:true,engine,checks:checks.length,layouts}));
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
