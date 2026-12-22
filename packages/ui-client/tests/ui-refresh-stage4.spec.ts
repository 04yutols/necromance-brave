import { expect, test } from '@playwright/test';
import { NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_OPENING_BOSS_BREAK_VERSION } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, encodeNecromanceSave, getNecromanceOpeningRequests } from '@necromance/core-runtime';
import { openingCommand } from '../src/necromance/OpeningChoices.js';
import { openingView } from '../src/necromance/OpeningView.js';
import { openingRegionId } from '../src/necromance/OpeningTerrainMap.js';
import { commit, restoreRecord, route, start, state, tab } from './cycle-test-driver.js';

test('stage 4 view contract uses runtime departure and request commands', () => {
  const save = createNecromanceGame({ worldId: 'STAGE4_VIEW', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  const region = { mapRegion: openingRegionId };
  const areas = { ...region, mapAreas: '1' };
  const world = openingView(save, 'explore', {}, '').html;
  expect(world).toContain('data-map-level="world"');
  expect(world).toContain('data-map-route="NR_UNCOOLING_FOUNDRY"');
  expect(world).toContain('data-map-region-locked="NR_STOPPED_FUNERAL_PROCESSION"');
  expect(world).toContain('冷めぬ鋳造区を制覇すると解禁');
  const legacy = createNecromanceGame({ worldId: 'STAGE4_LEGACY', seed: 42, rulesetVersion: NECROMANCE_OPENING_BOSS_BREAK_VERSION });
  expect(openingView(legacy, 'explore', {}, '').html).not.toContain('data-map-route="NR_UNCOOLING_FOUNDRY"');
  const detail = openingView(save, 'explore', region, '');
  expect(detail.html).toContain('data-map-level="detail"');
  expect(detail.commands.size).toBe(0);

  const areaList = openingView(save, 'explore', areas, '').html;
  expect(areaList.match(/data-map-area-select="/g)).toHaveLength(7);
  expect(areaList).toContain('推奨 Lv.1');
  expect(areaList).toContain('挑戦可');
  expect(areaList).toContain('未解禁');
  expect(areaList).not.toContain('入手品');

  const locked = openingView(save, 'explore', { ...areas, mapDestination: 'OLD_SLUICE', mapConfirm: '1' }, '');
  expect(locked.html).toContain('data-map-level="region"');
  expect(locked.html).toContain('崩落街道をクリアして拠点へ帰還すると解禁');
  expect(locked.commands.has('depart-map')).toBe(false);
  const ready = openingView(save, 'explore', { ...areas, mapDestination: 'D1_ENTRY', mapConfirm: '1' }, '');
  expect(ready.html).toContain('data-map-level="confirm"');
  expect(ready.html.match(/class="nc-s2-card nc-s4-unit"/g)).toHaveLength(4);
  const depart = ready.commands.get('depart-map');
  expect(depart).toMatchObject({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  const field = applyNecromanceCommand(save, openingCommand(save, depart!)).save;
  const returned = applyNecromanceCommand(field, openingCommand(field, { kind: 'RETURN' })).save;
  const request = getNecromanceOpeningRequests(returned).find(item => item.status === 'AVAILABLE');
  expect(request).toBeDefined();
  const quest = { selectedRequestId: request!.id, questDetail: '1' };
  const offer = openingView(returned, 'quests', quest, '');
  const id = 'opening-request-accept-' + request!.id;
  const accept = offer.commands.get(id);
  expect(accept).toEqual({ kind: 'OPENING_ACCEPT_REQUEST', requestId: request!.id });
  const accepted = applyNecromanceCommand(returned, openingCommand(returned, accept!)).save;
  const acceptedView = openingView(accepted, 'quests', quest, '');
  expect(acceptedView.html).toContain('data-opening-request="ACCEPTED"');
  expect(acceptedView.commands.has(id)).toBe(false);
});

test('a boss break save resumes at the latest foundry edition', async ({ page }) => {
  const old = createNecromanceGame({ worldId: 'STAGE4_MIGRATION', seed: 42, rulesetVersion: NECROMANCE_OPENING_BOSS_BREAK_VERSION });
  await page.goto('/necromance-opening.html');
  await expect(page.locator('[data-start]')).toBeVisible();
  await restoreRecord(page, { current: encodeNecromanceSave(old), generation: 1, backups: [], archives: [] });
  await page.reload();
  await expect(tab(page, 'home')).toBeVisible();
  const migrated = await state(page);
  expect(migrated.rules.rulesetVersion).toBe(NECROMANCE_LATEST_EXECUTION_VERSION);
  expect(migrated.identity).toEqual(old.identity);
  expect(migrated.progression).toEqual({
    ...old.progression,
    jobs: { current: 'WARRIOR', firstGroups: [], gate: 1, points: {}, recentReplay: {} },
  });
});

for (const [width, height] of [[390, 844], [320, 568]]) {
  test(`stage 4 map, departure and journal at ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const stage = page.locator('[data-opening-stage]');
    const capture = async (name: string) => {
      await stage.evaluate(element => element.scrollTop = 0);
      expect(await stage.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      await stage.locator('.nc-s4 img[src^="data:image/webp"]').evaluateAll(
        images => Promise.all(images.map(image => (image as HTMLImageElement).decode())),
      );
      await page.screenshot({ path: info.outputPath(`${name}-${width}.png`) });
      if (await stage.evaluate(element => element.scrollHeight > element.clientHeight + 2)) {
        await stage.evaluate(element => element.scrollTop = element.scrollHeight);
        await page.screenshot({ path: info.outputPath(`${name}-${width}-bottom.png`) });
      }
    };

    await start(page);
    await tab(page, 'explore').click();
    const before = (await state(page)).revision;
    await expect(page.getByRole('heading', { name: '魔界の地図', exact: true })).toBeVisible();
    await expect(page.locator('[data-map-region]')).toHaveCount(1);
    await expect(page.locator('[data-map-region-locked] .nc-s4-pin-art')).toHaveCount(3);
    const foundryRoute = page.locator('[data-map-route="NR_UNCOOLING_FOUNDRY"]');
    await expect(foundryRoute).toBeVisible();
    await foundryRoute.evaluate(image => (image as HTMLImageElement).decode());
    expect(await page.locator('[data-map-layer]').evaluateAll(layers => layers.map(layer => layer.getAttribute('data-map-layer'))))
      .toEqual(['base', 'route', 'capitalTerritory', 'roadTerritory', 'unexplored', 'fog']);
    await expect(page.locator('.nc-s4-lock-line')).toHaveText([
      /陥没した王都を制覇すると解禁/, /錆びた凱旋路を制覇すると解禁/, /冷めぬ鋳造区を制覇すると解禁/,
    ]);
    await capture('02-map');
    await page.locator('[data-map-region]').click();
    await expect(page.locator('[data-map-level="detail"] .nc-s4-region-list li')).toHaveCount(7);
    await expect(page.locator('[data-map-level="detail"] .nc-s4-emblem')).toBeVisible();
    await expect(page.locator('.nc-s4-region-list .nc-s4-scenery img')).toHaveCount(7);
    await capture('region-detail');
    await page.locator('[data-map-areas]').click();
    await expect(page.locator('[data-map-area-select]')).toHaveCount(7);
    await expect(page.locator('[data-map-level="region"] .nc-s4-emblem')).toBeVisible();
    await expect(page.locator('[data-map-area-select] .nc-s4-scenery img')).toHaveCount(7);
    await expect(page.locator('[data-map-destination]')).toHaveCount(1);
    const readyArea = page.locator('[data-map-area-select="D1_ENTRY"]');
    await expect(readyArea.locator('.nc-s4-area-level')).toContainText('推奨 Lv.1');
    await expect(readyArea.locator('.nc-s4-area-state')).toHaveText('挑戦可');
    const scenery = await readyArea.locator('.nc-s4-scenery').boundingBox();
    expect(scenery?.width).toBeGreaterThanOrEqual(64);
    expect(scenery?.height).toBeGreaterThanOrEqual(64);
    await expect(page.locator('[data-map-area-select="OLD_SLUICE"] .nc-s4-area-state')).toHaveText('未解禁');
    await page.locator('[data-map-area-select="OLD_SLUICE"]').click();
    await expect(page.locator('[data-map-confirm]')).toBeDisabled();
    await expect(page.locator('.nc-s4-lock-line')).toContainText('崩落街道をクリア');
    await page.locator('[data-map-destination="D1_ENTRY"]').click();
    await capture('03-areas');
    await page.locator('[data-map-confirm]').click();
    await expect(page.locator('.nc-s4-unit')).toHaveCount(4);
    await expect(page.locator('[data-slot-locked="true"]')).toHaveCount(2);
    await capture('departure');
    await page.getByRole('button', { name: 'やめる', exact: true }).click();
    await expect(page.locator('[data-map-area-select="D1_ENTRY"]')).toHaveAttribute('aria-pressed', 'true');
    expect((await state(page)).revision).toBe(before);

    await tab(page, 'quests').click();
    await expect(page.locator('[data-quest-empty]')).toBeVisible();
    await page.locator('[data-quest-open]').click();
    await expect(page.getByRole('heading', { name: '依頼詳細', exact: true })).toBeVisible();
    await expect(page.locator('[data-run^="opening-request-accept"]')).toHaveCount(0);
    await tab(page, 'explore').click();
    await route(page, 'D1_ENTRY');
    await expect(page.locator('[data-exploration-mode="district-board"]')).toBeVisible();
    await route(page, 'return');
    const results = page.getByRole('region', { name: '冒険の成果' });
    await results.locator('[data-result-go="home"]').click();
    await expect(results).toBeHidden();
    const available = getNecromanceOpeningRequests(await state(page)).find(request => request.status === 'AVAILABLE');
    expect(available).toBeDefined();

    await tab(page, 'quests').click();
    await page.locator(`[data-quest-select="${available!.id}"]`).click();
    await capture('06-quests');
    await page.locator('[data-quest-open]').click();
    await capture('quest-detail');
    await commit(page, `[data-run="opening-request-accept-${available!.id}"]`);
    await expect(page.locator('.nc-opening-request')).toHaveAttribute('data-opening-request', 'ACCEPTED');
    await expect(page.locator('[data-run^="opening-request-accept"]')).toHaveCount(0);
    await page.getByRole('button', { name: '一覧へ戻る', exact: true }).click();
    await expect(page.locator(`[data-quest-select="${available!.id}"]`)).toHaveAttribute('aria-pressed', 'true');
  });
}
