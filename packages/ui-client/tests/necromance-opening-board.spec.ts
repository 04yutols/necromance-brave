import { expect, test } from '@playwright/test';
import { NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_OPENING_REQUEST_VERSION } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave, getNecromanceOpeningBoard, getNecromanceOpeningRequest } from '@necromance/core-runtime';
import { category, commit, finish, openMapRegion, raw, record, recover, restoreRecord, route, start, state, tab } from './cycle-test-driver.js';

test('normal opening uses the district board, enters combat and opens the deepest tile during the second sortie', async ({ page }, info) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page);
  expect((await state(page)).rules.rulesetVersion).toBe(NECROMANCE_OPENING_REQUEST_VERSION);
  await tab(page, 'explore').click();
  await openMapRegion(page);
  await expect(page.getByRole('button', { name: '王都への旅を始める' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'エリアに入る', exact: true })).toBeDisabled();
  const departed = await route(page, 'D1_ENTRY');
  expect(departed.receipts.commands.map(command => command.operation.kind)).toEqual(['OPENING_MOVE']);
  const board = page.getByRole('region', { name: '崩落街道の区画タイル' });
  await expect(board.locator('[aria-current="location"]')).toContainText('王都の入口');
  await expect(board.locator('[data-district-tile]')).toHaveCount(10);
  await expect(board.getByRole('button', { name: /崩れた門、未確認/ })).toBeVisible();
  await expect(board.locator('[data-district-tile="deepest"]')).toHaveCount(0);
  const wolf = async () => {
    const saved = await route(page, 'board-wolf');
    expect(saved.combat?.phase).toBe('WAITING_INPUT');
    await finish(page);
    const body = (await state(page)).ownership.opportunities.find(op => op.choice === null)!;
    await route(page, body.opportunityId + '_PASS');
    await route(page, 'board-refuge');
  };
  await wolf();
  await expect(board.locator('[data-district-tile="canal"]')).toContainText('未確認');
  await route(page, 'board-canal');
  await expect(board.locator('[data-district-observation]')).toContainText('親友');
  await expect(board.locator('button[data-route-choice]')).toHaveCount(2);
  await expect(board.locator('[data-route-choice="board-chapel"]')).toBeEnabled();
  await expect(board.locator('[data-route-choice="board-cistern"]')).toBeEnabled();
  await expect(board.locator('[data-district-clues]')).toHaveText('最奥への手掛かり 1 / 2');
  await route(page, 'board-chapel');
  await route(page, 'board-exit');
  await expect(page.locator('main[data-screen="home"]')).toBeVisible();
  const beforeReload = await raw(page);
  await page.reload();
  await expect(tab(page, 'home')).toBeVisible();
  expect(await raw(page)).toBe(beforeReload);
  expect(getNecromanceOpeningBoard(decodeNecromanceSave(beforeReload))?.clues).toHaveLength(1);

  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  await wolf();
  await route(page, 'board-barracks');
  await expect(board.locator('[data-district-observation]')).toContainText('研究残滓');
  await expect(board.locator('[data-district-clues]')).toHaveText('最奥開通');
  await expect(board.locator('[data-district-tile]')).toHaveCount(11);
  await expect(board.locator('[data-district-tile="deepest"]')).toContainText('未確認');
  await expect(board).not.toContainText(/余力|行動上限|エリア探索率/);
  await page.screenshot({ path: info.outputPath('clue-unlock.png') });
  await page.reload();
  await expect(board.locator('[aria-current="location"]')).toContainText('兵舎跡');
  await expect(board.locator('[data-district-clues]')).toHaveText('最奥開通');
  await route(page, 'board-chapel');
  await expect(board.locator('[data-route-choice="board-exit"]')).toBeVisible();
  const guardian = await route(page, 'board-deepest');
  expect(guardian.story?.encounters[guardian.combat!.encounterId]?.definitionId).toBe('NBO_ENCOUNTER_GUARDIAN');
  await expect(page.locator('[data-live-battle]')).toBeVisible();
});

test('the older opening save retains its route until the explicit base update and is archived during conversion', async ({ page }) => {
  await page.goto('/necromance-opening.html');
  await expect(page.locator('[data-start]')).toBeVisible();
  const original = encodeNecromanceSave(createNecromanceGame({
    worldId: 'DISTRICT_BOARD_UPGRADE', seed: 42, rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION,
  }));
  await restoreRecord(page, { current: original, generation: 1, backups: [], archives: [] });
  await page.reload();
  await tab(page, 'explore').click();
  await route(page, 'begin');
  await route(page, 'D1_ENTRY');
  await expect(page.locator('[data-route-choice="NBO_ENCOUNTER_FIRST"]')).toBeVisible();
  await route(page, 'return');
  const lastLegacy = await raw(page);
  await tab(page, 'explore').click();
  await route(page, 'board-enable');
  expect((await state(page)).rules.rulesetVersion).toBe(NECROMANCE_OPENING_REQUEST_VERSION);
  expect((await record(page)).archives.some(entry => entry.raw === lastLegacy)).toBe(true);
  await route(page, 'D1_ENTRY');
  await expect(page.locator('[data-route-choice="board-wolf"]')).toBeVisible();
  await expect(page.locator('[data-route-choice="NBO_ENCOUNTER_FIRST"]')).toHaveCount(0);
});

test('reloading the previous board migrates the same sortie and archives its original save', async ({ page }) => {
  await page.goto('/necromance-opening.html');
  await expect(page.locator('[data-start]')).toBeVisible();
  let old = createNecromanceGame({ worldId: 'BOARD_FLOW_UPGRADE', seed: 42, rulesetVersion: NECROMANCE_OPENING_BOARD_VERSION });
  for (const operation of [{ kind: 'OPENING_BEGIN' }, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' }] as const) {
    const actionSeq = old.revision + 1;
    old = applyNecromanceCommand(old, { producerId: 'PLAYER', actionSeq, commandId: 'OLD_' + actionSeq, expectedRevision: old.revision, operation }).save;
  }
  const current = encodeNecromanceSave(old);
  await restoreRecord(page, { current, generation: 3, backups: [], archives: [] });
  await page.reload();
  await expect(page.locator('[data-route-choice="board-wolf"]')).toBeVisible();
  const migrated = decodeNecromanceSave(await raw(page));
  expect(migrated.rules.rulesetVersion).toBe(NECROMANCE_OPENING_REQUEST_VERSION);
  expect(migrated.worldId).toBe(old.worldId);
  expect(getNecromanceOpeningBoard(migrated)?.path).toEqual(['entry']);
  expect((await record(page)).archives.some(entry => entry.raw === current)).toBe(true);
});

test('the accepted canal request adds a hidden encounter, then records the rescue on return', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page);
  const board = page.getByRole('region', { name: '崩落街道の区画タイル' });
  const tiles = board.locator('[data-district-tile]');
  const sluice = board.locator('[data-district-tile="sluice"]');
  const request = page.getByRole('region', { name: '水路の救援', exact: true });
  const finishOrdinaryBattle = async () => {
    await finish(page);
    const pending = (await state(page)).ownership.opportunities.find(op => op.choice === null)!;
    await route(page, pending.opportunityId + '_PASS');
  };
  const enterRefuge = async (expectedTileCount: number) => {
    await tab(page, 'explore').click();
    await route(page, 'D1_ENTRY');
    await expect(tiles).toHaveCount(expectedTileCount);
    await route(page, 'board-wolf');
    await finishOrdinaryBattle();
    await route(page, 'board-refuge');
  };
  await expect(page.locator('[data-request-journal]')).toHaveCount(0);
  await enterRefuge(10);
  await expect(sluice).toHaveCount(0);
  await category(page, 'training');
  await commit(page, '[data-run="train-hero"]');
  await commit(page, '[data-run="equip-hero"]');
  await tab(page, 'explore').click();
  await route(page, 'board-wagon');
  await route(page, 'board-cistern');
  await route(page, 'board-exit');
  await page.getByRole('button', { name: /水路の救援.*受注可能/ }).click();
  await expect(request).toContainText('受注可能');
  await commit(page, '[data-run="opening-request-accept"]');
  await expect(request).toContainText('受注済み');
  await expect(request).toContainText('崩れた水門');
  await page.reload();
  await expect(page.getByRole('button', { name: /水路の救援.*受注済み/ })).toBeVisible();
  expect(getNecromanceOpeningRequest(decodeNecromanceSave(await raw(page)))?.status).toBe('ACCEPTED');

  await enterRefuge(11);
  await expect(sluice).toContainText('未確認');
  await recover(page);
  await tab(page, 'explore').click();
  const canal = await route(page, 'board-canal');
  if (canal.combat && canal.combat.phase !== 'SETTLED') await finishOrdinaryBattle();
  await expect(tiles).toHaveCount(12);
  await expect(board.locator('button[data-route-choice]')).toHaveCount(3);
  await expect(board.locator('[data-route-choice="board-chapel"]')).toBeEnabled();
  await expect(board.locator('[data-route-choice="board-cistern"]')).toBeEnabled();
  await expect(sluice).toContainText('未確認');
  await expect(sluice).toBeEnabled();
  const fits = await board.locator('[data-district-compact]').evaluateAll(elements => {
    const rectangles = elements.map(element => element.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    return rectangles.length === 4 && rectangles.every((rectangle, index) => rectangle.width >= 44 &&
      (index === 0 || rectangles[index - 1].right <= rectangle.left));
  });
  expect(fits).toBe(true);
  await page.screenshot({ path: info.outputPath('accepted-canal-route.png') });
  const entered = await route(page, 'board-sluice');
  expect(entered.combat?.control?.objective).toBe('RESCUE');
  await expect(page.locator('[data-rescue-objective]')).toHaveText('避難者を守り、魔物を退ける');
  await expect(page.locator('[data-art-role="RESCUE"]')).toBeVisible();
  await finish(page);
  await expect(board.locator('[aria-current="location"]')).toContainText('崩れた水門');
  await expect(board.locator('[data-district-observation]')).toContainText('救助した');
  await route(page, 'board-exit');
  await expect(page.getByRole('region', { name: '冒険リザルト' }).locator('[data-result-request]')).toHaveText('依頼完了「水路の救援」');
  expect(getNecromanceOpeningRequest(decodeNecromanceSave(await raw(page)))?.status).toBe('COMPLETED');
  await page.screenshot({ path: info.outputPath('rescue-results.png') });
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  await expect(tiles).toHaveCount(11);
  await expect(sluice).toHaveCount(0);
});
