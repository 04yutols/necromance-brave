const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium, webkit} = require('@playwright/test');

async function run() {
  const [input, output] = process.argv.slice(2, 4).map(directory => path.resolve(directory));
  const engine = process.argv[4];
  await fs.mkdir(output);
  const browser = await {chromium, webkit}[engine].launch();
  try {
    const page = await browser.newPage({viewport:{width:320, height:568}, isMobile:true, hasTouch:true, reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(input, 'cycle-prototype.html')).href);
    await page.waitForFunction(() => window.cyclePrototype);
    const frame = page.locator('#prototype-frame');
    const snapshot = () => page.evaluate(() => window.cyclePrototype.snapshot());
    const trace = () => page.evaluate(() => window.cyclePrototype.trace());
    const button = (kind, value) => frame.locator(`button[data-input*='"kind":"${kind}"']${value ? `[data-input*='${value}']` : ''}`).first();
    const tap = async (kind, value) => {
      await button(kind, value).tap();
      assert.equal((await snapshot()).error, '');
    };
    const capture = name => frame.screenshot({path:path.join(output, name+'.png')});
    const visibleChecks = async (...selectors) => {
      for (const selector of selectors) {
        const result = await frame.locator(selector).first().evaluate(element => {
          const clip = element.closest('main') || element.closest('#prototype-frame');
          const rect = element.getBoundingClientRect();
          const bounds = clip.getBoundingClientRect();
          return {visible: rect.height > 0 && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1
            && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1, rect:rect.toJSON(), bounds:bounds.toJSON()};
        });
        assert(result.visible, selector+' must fit in the visible area '+JSON.stringify(result));
      }
    };
    const assertNoTimeChange = async before => {
      const after = await snapshot();
      assert.equal(after.revision, before.revision);
      assert.equal(after.simulation.worldTick, before.simulation.worldTick);
      assert.equal(after.battle.actionCount, before.battle.actionCount);
      assert.deepEqual(after.battle.pendingDirective, before.battle.pendingDirective);
    };
    async function startBattle(encounter, fromTitle) {
      if (fromTitle) {
        await tap('OPEN_PROLOGUE');
        await tap('CONFIRM_PURPOSE');
      } else {
        await tap('OPEN_MAP');
      }
      await tap('SELECT_SITE','D1_ENTRY');
      await tap('DEPART');
      await tap('ENCOUNTER',encounter);
      await page.waitForFunction(() => window.cyclePrototype.snapshot().battle?.phase==='WAITING_INPUT');
    }

    await startBattle('NBO_ENCOUNTER_FIRST', true);
    const before = await snapshot();
    const skill = before.battle.abilities.find(ability => ability.id==='NRA_BIND');
    const cost = new RegExp(skill.sp+' SP.+ '+skill.wait+' CTB');
    await tap('BATTLE_PANEL','SKILLS');
    assert.match(await button('SELECT_ABILITY','NRA_BIND').textContent(), cost);
    await visibleChecks('.cycle-combat-turn','.cycle-combat-forecast','.cycle-combat-opponent','.cycle-combat-actions button');
    await capture('skills-320');
    await tap('SELECT_ABILITY','NRA_BIND');
    await visibleChecks('.cycle-combat-cost','.cycle-combat-choice .cycle-row','footer button');
    assert.match(await frame.locator('.cycle-combat-cost').textContent(), cost);
    const enemy = (await snapshot()).battle.enemyLabel;
    assert.match(await frame.locator('.cycle-combat-choice .cycle-row').textContent(), new RegExp(enemy));
    assert.equal(await button('SELECT_TARGET').count(), 0);
    await capture('target-320');
    await tap('BATTLE_PANEL','BATTLE_STATUS');
    await tap('BACK');
    assert.equal((await snapshot()).view,'TARGET');
    assert.equal((await snapshot()).battle.selection.targetId,before.battle.enemyId);
    await assertNoTimeChange(before);
    await page.setViewportSize({width:390,height:844});
    await visibleChecks('.cycle-combat-forecast','.cycle-combat-cost','.cycle-combat-choice .cycle-row','footer button');
    await capture('target-390');

    await page.setViewportSize({width:320,height:568});
    await tap('SUSPEND_SESSION');
    await frame.locator('#cycle-text-scale').selectOption('2');
    await tap('RESUME_SESSION');
    assert.equal((await snapshot()).view,'TARGET');
    assert.equal((await snapshot()).battle.selection.targetId,before.battle.enemyId);
    await visibleChecks('.cycle-combat-turn','.cycle-combat-forecast','.cycle-combat-resources','footer button');
    await frame.locator('.cycle-combat-cost').evaluate(el => el.scrollIntoView({block:'start'}));
    await visibleChecks('.cycle-combat-cost','footer button');
    await capture('target-320-text200');
    const layout = await frame.locator('main').evaluate(el => ({
      availableHeight:el.clientHeight, scrollHeight:el.scrollHeight,
      horizontalScroll:el.scrollWidth > el.clientWidth
    }));
    assert(!layout.horizontalScroll);
    await tap('SUSPEND_SESSION');
    await frame.locator('#cycle-text-scale').selectOption('1');
    await tap('RESUME_SESSION');

    await page.locator('.prototype-review summary').click();
    await page.locator('#prototype-roster').selectOption('1');
    await page.locator('#prototype-reset').click();
    await page.locator('.prototype-review summary').click();
    await startBattle('NBO_ENCOUNTER_WOLF_REVISIT', false);
    const withUndead = await snapshot();
    await tap('BATTLE_PANEL','SKILLS');
    await tap('SELECT_ABILITY','NRA_HERO_DEFEND');
    await tap('BATTLE_PANEL','DIRECTIVE');
    await tap('ATTACH_DIRECTIVE');
    const draft = (await snapshot()).battle.selection;
    assert.equal(draft.abilityId,'NRA_HERO_DEFEND');
    assert.equal(draft.targetId,withUndead.battle.heroId);
    assert(draft.directive);
    assert.match(await frame.locator('.cycle-combat-choice').textContent(), /添える指示.+ SP/s);
    await visibleChecks('.cycle-combat-forecast','.cycle-combat-choice .cycle-row','footer button');
    await capture('directive-attached-320');
    await assertNoTimeChange(withUndead);
    await tap('ACT');
    const sent = (await trace()).filter(entry => entry.source==='USER' && entry.input?.operation?.kind==='ACT_TACTICAL');
    assert.equal(sent.length,1);
    assert.equal(sent[0].input.operation.abilityId,draft.abilityId);
    assert.equal(sent[0].input.operation.targetId,draft.targetId);
    assert.deepEqual(sent[0].input.operation.directive,draft.directive);
    assert.deepEqual(errors,[]);
    const report = {passed:true, engine, checks:[
      'forecast-and-cost-visible-while-choosing-skill-and-target',
      'sole-target-needs-no-duplicate-tap',
      'reading-and-back-preserve-the-target-without-advancing-the-game',
      '200-percent-text-keeps-cost-and-confirmation-reachable',
      'directive-is-draft-until-the-hero-command-is-issued-once'
    ], layout, sent:sent[0], errors};
    await fs.writeFile(path.join(output,'combat-choice-check.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({passed:true,engine,checks:report.checks.length,layout}));
  } finally {
    await browser.close();
  }
}
run().catch(error => {console.error(error);process.exitCode=1;});
