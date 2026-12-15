import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { campaignAwakeningRules, NecromanceRules, NECROMANCE_CAMPAIGN_CYCLE_VERSION, sha256 } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, encodeNecromanceSave } from '@necromance/core-runtime';
import type { Command, NewNecromanceGame } from '@necromance/core-runtime';
import { battleCommandSelector, commit, evidence, raw, record, restoreRecord, select, tab } from './cycle-test-driver.js';

const pacingEvidence = new URL('../../../docs/design/necromance-reframe/evidence/nb6-02-2026-11-08/pacing/', import.meta.url);
const { browser } = JSON.parse(readFileSync(new URL('verification.json', pacingEvidence), 'utf8'));
const trace: { initial: NewNecromanceGame; commands: Command[] } = JSON.parse(readFileSync(new URL(browser.commandTrace.path, pacingEvidence), 'utf8'));

test('the main story awakens the form, which survives battle reload and can be dismissed', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 568 });
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  let checkpoint = createNecromanceGame(trace.initial);
  for (const command of trace.commands) {
    checkpoint = applyNecromanceCommand(checkpoint, command).save;
    if (checkpoint.campaign?.depth === campaignAwakeningRules.depth) break;
  }
  expect(checkpoint.campaign?.depth).toBe(campaignAwakeningRules.depth);
  expect(checkpoint.campaign?.heroResolveResultId).toBeUndefined();
  expect(checkpoint.receipts.initial.purpose).toBeUndefined();
  expect(checkpoint.receipts.commands.every(command => command.producerId === 'OPENING_UI')).toBe(true);
  const current = encodeNecromanceSave(checkpoint);
  await page.goto('/necromance-opening.html?legacyCampaign=1');
  await restoreRecord(page, { current, generation: checkpoint.revision, backups: [], archives: [] });
  await page.reload();
  await tab(page, 'explore').click();
  expect(await raw(page)).toBe(current);
  const upgraded = await commit(page, '[data-run="campaign-update"]');
  expect(upgraded.rules.rulesetVersion).toBe(NECROMANCE_CAMPAIGN_CYCLE_VERSION);
  expect(upgraded.campaign).toEqual(checkpoint.campaign);
  expect(upgraded.progression.formLearning).toBeNull();
  expect((await record(page)).archives).toContainEqual(expect.objectContaining({ reason: 'UPGRADE_WORLD_EXECUTION', raw: current }));
  await expect(page.locator('[data-run="campaign-awaken-form"]')).toHaveCount(0);
  const resolved = await commit(page, '[data-run="campaign-contact"]');
  expect(resolved.progression.formLearning).toBeNull();
  await expect(page.locator('[data-run="campaign-descend"]')).toHaveCount(0);
  const learned = await commit(page, '[data-run="campaign-awaken-form"]');
  const learning = learned.progression.formLearning!;
  expect(learning.scope).toBe('STORY_COOPERATION');
  expect(learned.events.outbox.filter(event => event.kind === 'STORY_FORM_LEARNED')).toMatchObject([{
    payload: { ...learning, beatId: campaignAwakeningRules.beatId, depth: campaignAwakeningRules.depth,
      causalResolveResultId: resolved.campaign!.heroResolveResultId, companionSoulId: learned.identity.cohabitingSoulId },
  }]);
  await expect(page.locator('[data-form-learned]')).toHaveText(/魔神化を習得しました/);
  await expect(page.getByRole('heading', { name: '二人で重ねる力' })).toBeVisible();
  await page.locator('[data-form-learned]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('form-learned-320.png') });
  const learnedRaw = await raw(page);
  await page.reload();
  await expect(page.locator('[data-form-learned]')).toBeVisible();
  expect(await raw(page)).toBe(learnedRaw);

  await commit(page, '[data-run="campaign-descend"]');
  await commit(page, '[data-run="campaign-hunt"]');
  const field = page.locator('[data-live-battle]');
  await expect(field).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await expect(field).toHaveAttribute('data-form', 'PREPARING');
  const entered = JSON.parse(await raw(page)) as typeof checkpoint;
  const hero = entered.identity.protagonistId;
  const enemy = entered.combat!.participants.find(actor => actor.role === 'ENEMY')!.id;
  expect(entered.combat!.depth).toBe(80);
  expect(entered.combat!.participants.some(actor => actor.id === entered.identity.cohabitingSoulId)).toBe(false);
  const act = async (ability: string, targetId: string) => {
    await commit(page, await battleCommandSelector(page, ability, targetId));
    await expect(field).toHaveAttribute('data-phase', 'WAITING_INPUT');
  };
  await act('NRA_HERO_ATTACK', enemy);
  for (let retry = 0; retry < 3 && await field.getAttribute('data-form') === 'PREPARING'; retry++) await act('NRA_BIND', enemy);
  await expect(field).toHaveAttribute('data-form', 'READY');
  await expect(page.locator('[data-form-badge]')).toHaveText('魔神化可能');
  const selectMode = async (mode: 'ACTIVATE' | 'DISMISS') => {
    await page.locator('[data-battle-panel="form"]').click();
    await select(page, '行動に添える形態操作').selectOption(mode);
    await page.locator('[data-form-choose-action]').click();
  };
  const readyRaw = await raw(page);
  await selectMode('ACTIVATE');
  expect(await raw(page)).toBe(readyRaw);
  const formRules = NecromanceRules.snapshot().tuning.form;
  const guardCost = NecromanceRules.ability('NRA_DEMON_GUARD').spCost;
  const cost = formRules.activationSp + guardCost;
  await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
  await expect(page.locator('[data-battle-select-skill="NRA_DEMON_GUARD"]')).toContainText(`SP ${cost}`);
  await act('NRA_DEMON_GUARD', hero);
  const activeRaw = await raw(page);
  const active = JSON.parse(activeRaw) as typeof checkpoint;
  const remainingOpportunities = formRules.opportunities - 1;
  expect(active.combat!.control!.form!.state).toMatchObject({ kind: 'ACTIVE', remainingOpportunities });
  expect(JSON.parse(readyRaw).inventory.resourcesByOwner[hero].sp - active.inventory.resourcesByOwner[hero].sp).toBe(cost);
  await expect(page.locator('[data-form-badge]')).toHaveText('魔神化中・残り' + remainingOpportunities + '手');
  await expect(page.locator('[data-shape="demon"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('form-active-320.png') });
  await page.reload();
  await expect(field).toHaveAttribute('data-form', 'ACTIVE');
  expect(await raw(page)).toBe(activeRaw);
  await selectMode('DISMISS');
  await act('NRA_HERO_DEFEND', hero);
  const dismissed = JSON.parse(await raw(page)) as typeof checkpoint;
  const recovery = dismissed.combat!.control!.form!.state;
  expect(recovery).toEqual({ kind: 'RECOVERING', remainingNormalActions: formRules.recoveryNormalActions });
  expect(dismissed.progression.formLearning).toEqual(learning);
  expect(dismissed.events.outbox.filter(event => event.kind === 'STORY_FORM_LEARNED')).toHaveLength(1);
  expect(pageErrors).toEqual([]);
  await evidence(page, info, 'NORMAL_CAMPAIGN_REPLAY_PREFIX_AND_VISIBLE_FORM_ACTIONS', {
    checkpointDigest: sha256(current), checkpointRevision: checkpoint.revision, learning, activationSp: formRules.activationSp,
    guardCost, remainingOpportunities, activeRevision: active.revision, recovery, reloadedIdentically: true, pageErrors,
  });
});
