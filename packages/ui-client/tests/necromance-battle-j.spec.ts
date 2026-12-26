import { expect, test } from '@playwright/test';
import { NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, type Operation } from '@necromance/core-runtime';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';

test('J command map matches canonical actions at the same seed and revision', () => {
  let save = createNecromanceGame({ worldId: 'BATTLE_J', seed: 20261225,
    rulesetVersion: NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION, purpose: 'DEMON_FORM_TRIAL' });
  const run = (operation: Operation) => applyNecromanceCommand(save, {
    producerId: 'J_TEST', actionSeq: save.revision + 1, commandId: 'J_' + save.revision,
    expectedRevision: save.revision, operation,
  }).save;
  save = run({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  while (save.combat?.phase === 'AUTO_PENDING') save = run({ kind: 'ADVANCE' });
  const playback = new BattlePlayback();
  const list = tacticalBattle(save, {battlePanel:'skills'}, false, playback, true);
  const enemy = save.combat!.participants.find(actor => actor.role === 'ENEMY')!;
  for (const abilityId of ['NRA_HERO_ATTACK','NRA_BIND']) {
    const action = list.commands.get(abilityId)!;
    expect(run(action)).toEqual(run({kind:'ACT_FORM', abilityId, targetId: enemy.id,
      mode:'NONE', strikeBinding:'KEEP', directive:null, policyChanges:{}}));
  }
  expect(list.sheetHtml).toContain('data-battle-direct-skill="NRA_BIND"');
  const targets = tacticalBattle(save, {battlePanel:'skills', battleSkill:'NRA_HERO_GUARD', battleSkillPicked:'1'}, false, playback, true);
  expect(targets.sheetHtml).toContain('data-battle-choose-target');
  for (const id of [save.identity.protagonistId, ...save.ownership.deployedIds]) {
    const key = `target:${save.revision}:NRA_HERO_GUARD:${id}`;
    expect(targets.commands.get(key)).toMatchObject({targetId:id, abilityId:'NRA_HERO_GUARD'});
    expect(targets.sheetHtml).toContain(`data-command="${key}"`);
  }
});

for (const [width,height] of [[320,568],[390,844]]) {
  test(`J fixed battlefield, 1/2/3 taps and interrupt resume at ${width}x${height}`, async ({page}, info) => {
    test.setTimeout(90000);
    await page.setViewportSize({width,height});
    const battle = page.locator('[data-live-battle]');
    const start = async () => {
      await page.goto('/demon-form-trial.html?job=BREAKER_KNIGHT&undead=1&encounter=C&autoStart=1&reset=1&motion=on');
      await expect(battle).toHaveAttribute('data-phase','WAITING_INPUT');
    };
    const measure = async (name: string) => {
      const result = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        return {
          overflow: [...document.querySelectorAll('html,[data-opening-stage],[data-live-battle]')]
            .map(e => [e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth]),
          coordinates: ['.nb-order','.nc-battle-art','[data-battle-controls]'].flatMap(s => [box(s).top,box(s).height]),
        };
      });
      await info.attach(name,{body:JSON.stringify(result),contentType:'application/json'});
      expect(Math.max(...result.overflow.flat())).toBeLessThanOrEqual(1);
      await page.screenshot({path:info.outputPath(`${width}-${name}.png`)});
      return result.coordinates;
    };
    await start();
    const initial = await measure('normal');
    const stable = async (name: string) => {
      const now = await measure(name);
      now.forEach((value,i) => expect(Math.abs(value-initial[i])).toBeLessThanOrEqual(1));
    };
    const skills = page.locator('[data-battle-panel="skills"]');
    const revision = () => battle.getAttribute('data-revision');
    const original = await revision();
    await skills.click();
    await stable('skills');
    await page.locator('[data-battle-select-skill="NRA_HERO_GUARD"]').click();
    await stable('targets');
    await page.locator('[data-battle-close]').click();
    expect(await revision()).toBe(original);
    for (const sequence of [
      ['[data-battle-panel="skills"]','[data-battle-select-skill="NRA_HERO_GUARD"]','[data-battle-choose-target][data-command]'],
      ['[data-battle-panel="skills"]','[data-battle-direct-skill="NRA_BIND"]'],
      ['[data-command="NRA_HERO_ATTACK"]'],
    ]) {
      await start();
      const before = await revision();
      for (const selector of sequence) {
        expect(await revision()).toBe(before);
        await page.locator(selector).first().click();
      }
      await expect(battle).not.toHaveAttribute('data-revision',before!);
    }
    await expect(battle).toHaveAttribute('data-phase',/^(FORM_WINDOW|WAITING_INPUT)$/);
    if (await battle.getAttribute('data-phase') === 'WAITING_INPUT') {
      await skills.click();
      await page.locator('[data-battle-direct-skill="NRA_BIND"]').click();
    }
    await expect(battle).toHaveAttribute('data-phase','FORM_WINDOW');
    await stable('interrupt');
    const windowRevision = await revision();
    await page.goto('/demon-form-trial.html');
    await expect(battle).toHaveAttribute('data-revision',windowRevision!);
    await expect(battle).toHaveAttribute('data-phase','FORM_WINDOW');
    await page.locator('[data-form-window-activate]').click();
    await expect(page.locator('[data-final-vfx="demon"]')).toBeVisible();
    await expect(page.locator('[data-demon-job-skill]').first()).toBeVisible();
    expect(Number(await revision())).toBe(Number(windowRevision)+1);
    await stable('active');
  });
}
