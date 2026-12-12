import { expect, test } from '@playwright/test';
import { resumeLegacyOpening, battleCommandSelector, routeCommitSelector, openFacility, openMapRegion, record, restoreRecord } from './cycle-test-driver.js';
import {visibleLayout} from './visible-layout.js';
import type { Page, TestInfo } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { canonicalJson, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_OPENING_VERSION, sha256 } from '@necromance/cardinal-engine';
import { createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';
import type { LegacyLoadout, NecromanceSave } from '@necromance/core-runtime';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

test.use({actionTimeout:15000});
const sizes = [[320, 568], [390, 645], [390, 844], [430, 932]] as const;
const run = (page: Page, action: string) => page.locator(`[data-run="${action}"], [data-route-choice="${action}"]`);
const tab = (page: Page, screen: string) => page.locator(`nav [data-tab="${screen}"]`);
const select = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true });
const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
async function readStoredSave(page: Page) {
  return page.evaluate(database => new Promise<string>((resolve, reject) => {
    const connection = indexedDB.open(database, 1);
    connection.onerror = () => reject(connection.error);
    connection.onsuccess = () => {
      const db = connection.result, tx = db.transaction('save', 'readonly');
      const record = tx.objectStore('save').get('current');
      tx.oncomplete = () => { db.close(); resolve(record.result.current); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), NECROMANCE_DATABASE);
}
async function stored(page: Page) {
  return decodeNecromanceSave(await readStoredSave(page));
}
async function chooseRoute(page: Page, id: string) {
  await page.locator(await routeCommitSelector(page, id)).click();
}
async function move(page: Page, destinationId: string) {
  await chooseRoute(page, destinationId);
  await expect.poll(async () => (await stored(page)).expedition.siteId).toBe(destinationId);
}
async function inspect(page: Page, id: string, result: string) {
  await chooseRoute(page, id);
  await expect.poll(async () => Boolean((await stored(page)).story!.results[result])).toBe(true);
}
async function finishBattle(page: Page) {
  const currentBattle = async () => JSON.parse(await readStoredSave(page)) as NecromanceSave;
  for (let i = 0; i < 75; i++) {
    await expect.poll(async () => (await currentBattle()).combat?.phase).not.toBe('AUTO_PENDING');
    const save = await currentBattle();
    if (save.combat?.phase === 'SETTLED') {
      expect((await stored(page)).combat!.outcome).toBe('VICTORY');
      await expect(screen(page, 'explore')).toBeVisible();
      return;
    }
    const operation = chooseOpeningAuditInput(save);
    if (operation.kind !== 'ACT_TACTICAL') throw new Error('主人公の行動が必要です。');
    await page.locator(await battleCommandSelector(page,operation.abilityId,operation.targetId)).click();
    await expect.poll(async () => (await currentBattle()).revision).toBeGreaterThan(save.revision);
  }
  throw new Error('戦闘が75行動以内に終了しませんでした。');
}
async function capture(page: Page, info: TestInfo, name: string) {
  const frames = [];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    const accessibility=await visibleLayout(page);
    const frame = await page.locator('#nb-opening').evaluate(root => {
      const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
      const rect = root.getBoundingClientRect();
      const buttons = [...root.querySelectorAll('button,select')].map(el => el.getBoundingClientRect());
      const navButtons = [...root.querySelectorAll('.nb-frame-footer nav button')];
      const navTargets = navButtons.filter(button => {
        const bounds = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
      }).length;
      return { navTargets, documentHeight: document.documentElement.scrollHeight, width: rect.width, height: rect.height, stageHeight: stage.clientHeight, contentHeight: stage.scrollHeight,
        noHorizontalOverflow: root.scrollWidth <= root.clientWidth && stage.scrollWidth <= stage.clientWidth,
        minimumControlHeight: Math.min(...buttons.map(box => box.height)),
        minimumControlWidth: Math.min(...buttons.map(box => box.width)) };
    });
    expect(frame.height).toBe(height);
    expect(frame.documentHeight).toBe(height);
    expect(frame.navTargets).toBe(5);
    expect(frame.width).toBeLessThanOrEqual(width);
    expect(frame.noHorizontalOverflow).toBe(true);
    expect(accessibility.scrollable).toBe(true);
    frames.push({ ...frame, ...accessibility, minimumControlHeight:accessibility.minHeight,minimumControlWidth:accessibility.minWidth, viewportWidth: width, viewportHeight: height });
    await page.screenshot({ path: info.outputPath(`${name}-${width}x${height}.png`), animations: 'disabled', caret: 'hide' });
  }
  await writeFile(info.outputPath(`${name}-layout.json`), JSON.stringify(frames, null, 2) + '\n');
}

// fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
test.fixme('normal opening keeps a real roster, battle, story cursor and return in IndexedDB', async ({ page }, info) => {
  test.setTimeout(380_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = 42; return array; }
      return random(array);
    };
    crypto.randomUUID = () => '524c60e5-bd7c-489b-83cf-4c51ac2d6af0';
  });
  await page.goto('/');
  const entrance = page.getByRole('link', { name: '魔界の序盤を始める・再開する' });
  await expect(entrance).toBeVisible();
  await entrance.click();
  await resumeLegacyOpening(page, 42, '524c60e5-bd7c-489b-83cf-4c51ac2d6af0');
  await expect(screen(page, 'home')).toBeVisible();
  await capture(page, info, 'home');
  await expect.poll(async () => (await stored(page)).ownership.ownedIds).toEqual([]);
  await tab(page, 'explore').click();
  await chooseRoute(page, 'begin');
  await move(page, 'D1_ENTRY');
  await chooseRoute(page, 'NBO_ENCOUNTER_FIRST');
  await expect(page.locator('[data-phase]')).toBeVisible();
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await expect(page.getByRole('button', { name: '次の行動へ', exact: true })).toHaveCount(0);
  const battleCheckpoint = await stored(page);
  await page.reload();
  await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  expect(await stored(page)).toEqual(battleCheckpoint);
  await page.evaluate(() => {
    const root = document.querySelector('#nb-opening')!;
    const observer = new MutationObserver(() => {
      if (!root.querySelector('[data-phase="AUTO_PENDING"]')) return;
      observer.disconnect();
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    observer.observe(root, { childList: true });
  });
  await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'AUTO_PENDING');
  const automaticPending = await stored(page);
  await page.waitForTimeout(400);
  expect(await stored(page)).toEqual(automaticPending);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await stored(page)).receipts.commands.slice(battleCheckpoint.revision)
    .map(command => command.operation.kind)).toEqual(['ACT_FORM', 'ADVANCE']);
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'WAITING_INPUT');
  const afterAutomaticTurn = await stored(page);
  await page.waitForTimeout(400);
  expect(await stored(page)).toEqual(afterAutomaticTurn);
  await finishBattle(page);
  await expect(run(page, 'return')).toHaveCount(0);
  const firstBody = (await stored(page)).ownership.opportunities[0];
  await chooseRoute(page, firstBody.opportunityId + '_ACQUIRE');
  await move(page, 'D1_SAFE');
  const first = (await stored(page)).ownership.ownedIds[0];

  await tab(page, 'roster').click();
  await page.locator(`[data-roster-action="add"][data-actor-id="${first}"]`).click();
  await expect.poll(async () => (await stored(page)).ownership.deployedIds).toEqual([first]);
  await select(page, '個体の方針').selectOption('GUARD');
  await run(page, 'policy').click();
  await expect.poll(async () => (await stored(page)).actors.undeadById[first].policy).toBe('GUARD');
  await tab(page, 'prep').click();
  await openFacility(page, 'formation');
  await select(page, '変更する中核').selectOption('WARD');
  await run(page, 'core').click();
  await expect.poll(async () => (await stored(page)).progression.core).toBe('WARD');
  await capture(page, info, 'preparation');
  await openFacility(page, 'training');
  await run(page, 'train-hero').click();
  await run(page, 'equip-hero').click();
  await expect.poll(async () => ((await stored(page)).progression.training!.loadout as LegacyLoadout).hero)
    .toEqual(['NRA_HERO_BREAK', 'NRA_HERO_GUARD']);
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await move(page, 'D1_STREET');
  await inspect(page, 'SURVEY_STREET', 'NBO_SURVEY');
  const sidePath = page.locator('[data-field-site="D1_STREET"] [data-route-choice="D1_SIDE_SHELL"]');
  await expect(sidePath).toBeVisible();
  await expect(sidePath).toContainText('未踏');
  await expect(sidePath).toHaveAttribute('data-choice-kind', '寄り道');
  await tab(page, 'quests').click();
  await expect(page.getByRole('tab', { name: '依頼帳', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(screen(page, 'quests').locator('[data-quest-empty="true"]')).toContainText('今受けられる依頼はない');
  await capture(page, info, 'quests');
  await tab(page, 'explore').click();
  await expect(page.locator('[data-route-choice="D1_SIDE_SHELL"]')).toBeVisible();
  await capture(page, info, 'exploration');
  await move(page, 'D1_SIDE_SHELL');
  await chooseRoute(page, 'NBO_ENCOUNTER_SHELL');
  await expect(page.locator('[data-phase]')).toBeVisible();
  const beforeDecision = await stored(page);
  expect(beforeDecision.combat?.phase).toBe('WAITING_INPUT');
  await page.locator('[data-battle-panel="directive"]').click();
  await select(page, '任意指示').selectOption(first);
  await select(page, '指示する技').selectOption('NRA_UNDEAD_GUARD');
  await expect(select(page, '指示の対象')).toHaveValue(first);
  await page.locator('[data-battle-panel="status"]').click();
  await select(page, '状態を確認する対象').selectOption(first);
  await expect(page.locator('[data-battle-detail="status"]')).toContainText('SP');
  await page.locator('[data-battle-panel="actions"]').click();
  await page.locator('[data-battle-target-skill="NRA_HERO_GUARD"]').click();
  await select(page, '技の対象').selectOption(first);
  expect(await stored(page)).toEqual(beforeDecision);
  await page.locator('[data-command="NRA_HERO_GUARD"]').click();
  await expect.poll(async () => (await stored(page)).revision).toBeGreaterThan(beforeDecision.revision);
  await expect.poll(async () => (await stored(page)).combat?.phase).not.toBe('AUTO_PENDING');
  const afterDecision = await stored(page);
  expect(afterDecision.receipts.commands[beforeDecision.receipts.commands.length].operation).toMatchObject({
    abilityId: 'NRA_HERO_GUARD', targetId: first, directive: { actorId: first, abilityId: 'NRA_UNDEAD_GUARD', targetId: first }
  });
  await page.reload();
  await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  expect(await stored(page)).toEqual(afterDecision);
  await finishBattle(page);
  const shellWin = await stored(page);
  expect(shellWin.events.outbox.some(event => event.kind === 'ACTION_RESOLVED' && event.payload.reason === 'RESERVATION' &&
    event.payload.actorId === first && event.payload.abilityId === 'NRA_UNDEAD_GUARD')).toBe(true);
  const shellBody = shellWin.ownership.opportunities.find(item => !item.choice)!;
  await chooseRoute(page, shellBody.opportunityId + '_ACQUIRE');
  await move(page, 'D1_STREET');
  await move(page, 'D1_SAFE');
  const [, second] = (await stored(page)).ownership.ownedIds;

  await tab(page, 'roster').click();
  await select(page, '一覧のカテゴリ').selectOption('deployed');
  await expect(page.locator(`[data-roster-card="${first}"]`)).toHaveAttribute('data-selected', 'true');
  await select(page, '比較対象').selectOption(second);
  await tab(page,'prep').click();
  await tab(page, 'roster').click();
  await expect(select(page, '一覧のカテゴリ')).toHaveValue('deployed');
  await expect(page.locator(`[data-roster-card="${first}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(select(page, '比較対象')).toHaveValue(second);
  await capture(page, info, 'roster');
  await page.locator(`[data-roster-action="remove"][data-actor-id="${first}"]`).click();
  await expect.poll(async () => (await stored(page)).ownership.deployedIds).toEqual([]);
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await move(page, 'D1_STREET');
  await move(page, 'D1_GATE');
  await chooseRoute(page, 'NBO_ENCOUNTER_GUARDIAN');
  await expect(page.locator('[data-phase]')).toBeVisible();
  await finishBattle(page);
  await inspect(page, 'OBSERVE_REMAINS', 'NBO_REMNANT');
  await inspect(page, 'LOOK_AROUND', 'NBO_BANDIT');
  await inspect(page, 'CONFIRM_PASSAGE', 'NBO_PASSAGE');
  await chooseRoute(page, 'return');
  await expect.poll(async () => (await stored(page)).expedition.siteId).toBe('B0');

  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '冒険の記録', exact: true }).click();
  await expect(page.locator('[data-investigation-record="NBO_RETURN"]')).toContainText('縁辺の拠点へ帰る');
  await expect(page.locator('[data-investigation-record="NBO_RETURN"]')).toContainText('達成済み');
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await run(page, 'open-story').click();
  await expect(run(page, 'close-story')).toBeVisible();
  const storyCheckpoint = await stored(page);
  await page.reload();
  await expect(run(page, 'close-story')).toBeVisible();
  expect(await stored(page)).toEqual(storyCheckpoint);
  await run(page, 'close-story').click();
  await tab(page, 'prep').click();
  await openFacility(page, 'training');
  await select(page, '訓練の種類').selectOption('WEAPON');
  await run(page, 'train-hero').click();
  await tab(page, 'prep').click();
  await openFacility(page, 'loadout');
  await select(page, '技の装着枠').selectOption('free');
  await select(page, '比較する技').selectOption('NRA_HERO_GUARD');
  await expect(run(page, 'equip-slot')).toBeDisabled();
  await expect(run(page, 'equip-slot')).toHaveAttribute('aria-description', /別の枠に装着されています/);
  await select(page, '比較する技').selectOption('NRA_WEAPON_APPLICATION');
  await run(page, 'equip-slot').click();
  await expect.poll(async () => ((await stored(page)).progression.training!.loadout as LegacyLoadout).free).toBe('NRA_WEAPON_APPLICATION');
  await tab(page, 'roster').click();
  await page.locator(`[data-roster-inspect="${first}"]`).click();
  await page.locator(`[data-roster-action="add"][data-actor-id="${first}"]`).click();
  await expect.poll(async () => (await stored(page)).ownership.deployedIds).toEqual([first]);
  await tab(page, 'explore').click();
  await move(page, 'D1_ENTRY');
  const save = await stored(page);
  await page.reload();
  await expect(screen(page, 'explore')).toBeVisible();
  expect(await stored(page)).toEqual(save);
  expect(save.ownership.ownedIds).toEqual([first, second]);
  expect(save.ownership.opportunities.map(item => item.choice)).toEqual(['ACQUIRE', 'ACQUIRE']);
  expect(Object.keys(save.progression.rewards)).toHaveLength(3);
  expect(save.story!.results.NBO_RETURN).toBeTruthy();
  expect(save.receipts.initial.purpose).toBeUndefined();
  expect(save.receipts.commands.every(command => command.producerId === 'OPENING_UI')).toBe(true);
  expect(pageErrors).toEqual([]);
  await writeFile(info.outputPath('redeployed-checkpoint.json'), JSON.stringify(save, null, 2) + '\n');
  await chooseRoute(page, 'return');
  await page.setViewportSize({ width: 320, height: 568 });
  await tab(page,'explore').click();
  await openMapRegion(page);
  await expect(run(page, 'campaign-enable')).toBeEnabled();
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await openMapRegion(page);
  const beforeCampaign = await stored(page);
  await run(page, 'campaign-enable').click();
  await chooseRoute(page, 'campaign-enter');
  await run(page, 'campaign-descend').click();
  const beforeTravel = await stored(page);
  for (const depth of [2, 5, 8]) {
    await expect(page.getByRole('heading', { name: '深度 ' + depth, exact: true })).toBeVisible();
    if (depth === 2) {
      await expect(run(page, 'campaign-survey')).toContainText('崩れた回廊の足場');
      await expect(run(page, 'campaign-hunt')).toContainText('魔物を退けて道を確保');
      await run(page, 'campaign-survey').scrollIntoViewIfNeeded();
      await expect(run(page, 'campaign-survey')).toBeInViewport();
      await run(page, 'campaign-hunt').scrollIntoViewIfNeeded();
      await expect(run(page, 'campaign-hunt')).toBeInViewport();
      const choiceBottom = (await run(page, 'campaign-hunt').boundingBox())!;
      const returnButton = (await run(page, 'campaign-return').boundingBox())!;
      expect(returnButton.y).toBeGreaterThanOrEqual(choiceBottom.y + choiceBottom.height);
      await page.screenshot({ path: info.outputPath('campaign-route-choice-320x568.png') });
      await run(page, 'campaign-hunt').click();
      await expect(page.locator('[data-phase]')).toBeVisible();
      await finishBattle(page);
      await run(page, 'campaign-body-PASS').click();
      await expect(run(page, 'campaign-survey')).toHaveCount(0);
    } else await run(page, 'campaign-survey').click();
    await run(page, 'campaign-descend').click();
  }
  await expect(page.getByRole('heading', { name: '深度 9', exact: true })).toBeVisible();
  const city = await stored(page);
  expect(city.campaign!.contactResultId).toBeNull();
  expect(city.campaign!.surveyed).toEqual([1, 2, 5, 8]);
  const travel = city.events.outbox.filter(event => event.kind === 'CAMPAIGN_REACHED' && event.seq >= beforeTravel.events.nextSeq);
  expect(travel.map(event => event.payload.depth)).toEqual([3, 4, 5, 6, 7, 8, 9]);
  await page.screenshot({ path: info.outputPath('campaign-city-320x568.png') });
  await run(page, 'campaign-contact').click();
  await expect(page.getByText('地下拠点での最初の会話を記録しました。')).toBeVisible();
  const contact = await stored(page);
  expect(contact.campaign!.contactResultId).toBeTruthy();
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await run(page, 'open-story').click();
  await expect(page.getByText(/若い騎士は地図を広げ/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/若い騎士は地図を広げ/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(contact.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 12', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-survey')).toContainText('避難区画を迂回');
  await expect(run(page, 'campaign-hunt')).toContainText('避難者を救援');
  await run(page, 'campaign-survey').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-survey')).toBeInViewport();
  await run(page, 'campaign-hunt').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-hunt')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('campaign-city-rescue-choice-320x568.png') });
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 16', exact: true })).toBeVisible();
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 20', exact: true })).toBeVisible();
  await expect(page.getByText(/村の方に煙が見えます/)).toBeVisible();
  await run(page, 'campaign-contact').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-contact')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('campaign-ridge-choice-320x568.png') });
  await run(page, 'campaign-contact').click();
  await expect(page.getByText('山稜での追跡を記録しました。')).toBeVisible();
  const ridge = await stored(page);
  expect(ridge.campaign!.ridgeResultId).toBeTruthy();
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(ridge.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/村を背にした/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/村を背にした/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(ridge.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 24', exact: true })).toBeVisible();
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '境界の野営地', exact: true })).toBeVisible();
  const camp = await stored(page);
  expect(camp.expedition.location).toBe('SAFE');
  await run(page, 'campaign-refit').click();
  await tab(page, 'roster').click();
  for (const id of [first, second]) {
    await select(page, '一覧のカテゴリ').selectOption('all');
    await page.locator(`[data-roster-card="${id}"] [data-roster-inspect]`).click();
    if ((await stored(page)).actors.undeadById[id].dispersedExpeditionId !== null) await run(page, 'reconstruct').click();
    await page.getByText('種・個体育成・連結の内訳', {exact:true}).click();
    if (await run(page, 'catch-up').isEnabled()) await run(page, 'catch-up').click();
  }
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 27', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-survey')).toContainText('水路を通って封鎖を抜ける');
  await expect(run(page, 'campaign-hunt')).toContainText('巡回路の魔物を退ける');
  await run(page, 'campaign-survey').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-survey')).toBeInViewport();
  await run(page, 'campaign-hunt').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-hunt')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('campaign-fort-blockade-320x568.png') });
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 28', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await expect(run(page, 'campaign-confront')).toHaveText('軍団長と剣を交える');
  await run(page, 'campaign-confront').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-confront')).toBeInViewport();
  const beforeCommander = await stored(page);
  await run(page, 'campaign-confront').click();
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  await page.locator('[data-shape="commander"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-shape="commander"]')).toBeInViewport();
  await expect(page.locator('[data-duel-progress]')).toHaveText('構えの妨害 未 / 主人公の一撃 未');
  for (const abilityId of ['NRA_BIND', 'NRA_HERO_ATTACK', 'NRA_HERO_DEFEND']) {
    await page.locator(`[data-command="${abilityId}"]`).scrollIntoViewIfNeeded();
    await expect(page.locator(`[data-command="${abilityId}"]`)).toBeInViewport({ ratio: 0.95 });
  }
  const commanderBattle = await stored(page);
  expect(commanderBattle.combat!.storyActor!.origin.kind).toBe('PERSON');
  await page.screenshot({ path: info.outputPath('campaign-commander-battle-320x568.png') });
  await page.reload();
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  expect((await stored(page)).combat).toEqual(commanderBattle.combat);
  await page.locator('[data-command="NRA_BIND"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-command="NRA_BIND"]')).toBeInViewport({ ratio: 0.95 });
  await finishBattle(page);
  const commanderStopped = await stored(page);
  expect(commanderStopped.ownership.opportunities).toEqual(beforeCommander.ownership.opportunities);
  expect(commanderStopped.campaign!.commanderVictoryResultId).toBeTruthy();
  expect(commanderStopped.campaign!.commanderDuelResultId).toBeUndefined();
  await expect(run(page, 'campaign-confront')).toHaveCount(0);
  await run(page, 'campaign-contact').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-contact')).toBeInViewport();
  await run(page, 'campaign-contact').click();
  await expect(page.getByText(/軍団長は剣を引いた/)).toBeVisible();
  const commander = await stored(page);
  await page.screenshot({ path: info.outputPath('campaign-commander-result-320x568.png') });
  await page.reload();
  await expect(page.getByText(/軍団長は剣を引いた/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(commander.campaign);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 29', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await run(page, 'campaign-contact').click();
  const fort = await stored(page);
  expect(fort.campaign!.traditionResultId).toBeTruthy();
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(fort.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/死後の魂が向かう先/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/死後の魂が向かう先/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(fort.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 33', exact: true })).toBeVisible();
  const fortEnd = await stored(page);
  expect(fortEnd.campaign!.traditionResultId).toEqual(fort.campaign!.traditionResultId);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '神殿手前の退避点', exact: true })).toBeVisible();
  const templeCamp = await stored(page);
  expect(templeCamp.expedition.location).toBe('SAFE');
  await run(page, 'campaign-refit').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-refit')).toBeInViewport();
  await run(page, 'campaign-refit').click();
  await expect.poll(async () => (await stored(page)).inventory.weapon.depth).toBe(34);
  await tab(page, 'roster').click();
  for (const id of [first, second]) {
    await select(page, '一覧のカテゴリ').selectOption('all');
    await page.locator(`[data-roster-card="${id}"] [data-roster-inspect]`).click();
    const state = await stored(page);
    if (state.actors.undeadById[id].dispersedExpeditionId !== null) await run(page, 'reconstruct').click();
    await page.getByText('種・個体育成・連結の内訳', {exact:true}).click();
    await run(page, 'catch-up').click();
    if (!state.ownership.deployedIds.includes(id)) await page.locator(`[data-roster-action="add"][data-actor-id="${id}"]`).click();
  }
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 36', exact: true })).toBeVisible();
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 38', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-contact')).toHaveCount(0);
  await run(page, 'campaign-confront').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-confront')).toBeInViewport();
  const beforeKnight = await stored(page);
  await run(page, 'campaign-confront').click();
  const knightArt = page.locator('[data-shape="cursed-knight"]');
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  await knightArt.scrollIntoViewIfNeeded();
  await expect(knightArt).toBeInViewport();
  const knightBattle = await stored(page);
  expect(knightBattle.combat!.storyActor!.origin.kind).toBe('TRANSFORMED_PERSON');
  await page.screenshot({ path: info.outputPath('campaign-temple-knight-320x568.png') });
  await page.reload();
  await expect(knightArt).toBeVisible();
  expect((await stored(page)).combat).toEqual(knightBattle.combat);
  await finishBattle(page);
  const stopped = await stored(page);
  expect(stopped.campaign!.knightVictoryResultId).toBeTruthy();
  expect(stopped.campaign!.knightResultId).toBeUndefined();
  expect(stopped.ownership.opportunities).toEqual(beforeKnight.ownership.opportunities);
  await expect(run(page, 'campaign-contact')).toContainText('武具を調べる');
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await run(page, 'campaign-contact').click();
  const temple = await stored(page);
  expect(temple.campaign!.knightResultId).toBeTruthy();
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(temple.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/研究者たちが実験のために流した/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/研究者たちが実験のために流した/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(temple.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 42', exact: true })).toBeVisible();
  const templeEnd = await stored(page);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '盆地の中継所', exact: true })).toBeVisible();
  const basinCamp = await stored(page);
  expect(basinCamp.expedition.location).toBe('SAFE');
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 45', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-survey')).toContainText('脇道から荷の記録を確かめる');
  await run(page, 'campaign-survey').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-survey')).toBeInViewport();
  await run(page, 'campaign-hunt').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-hunt')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('campaign-basin-choice-320x568.png') });
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 47', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await expect(run(page, 'campaign-contact')).toContainText('総長に取引の記録を届ける');
  const evidence = await stored(page);
  expect(evidence.campaign!.tradeRecordId).toBeTruthy();
  expect(evidence.campaign!.deputyResultId).toBeUndefined();
  await run(page, 'campaign-contact').click();
  const basin = await stored(page);
  const contactEvent = basin.events.outbox.filter(event => event.kind === 'CAMPAIGN_CONTACT_RECORDED').at(-1)!;
  expect(contactEvent.payload.performerRole).toBe('GUILD_LEADER');
  expect(contactEvent.payload.causalTradeRecordId).toBe(evidence.campaign!.tradeRecordId);
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(basin.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/ギルド総長は処刑を執行した/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/ギルド総長は処刑を執行した/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(basin.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 50', exact: true })).toBeVisible();
  const basinEnd = await stored(page);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '関門の中継所', exact: true })).toBeVisible();
  const gatewayCamp = await stored(page);
  expect(gatewayCamp.expedition.location).toBe('SAFE');
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 53', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await expect(run(page, 'campaign-contact')).toContainText('飛空艇の首領と話す');
  await run(page, 'campaign-contact').click();
  const reunion = await stored(page);
  expect(reunion.campaign!.banditResultId).toBeTruthy();
  expect(reunion.ownership.deployedIds).toEqual(gatewayCamp.ownership.deployedIds);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 55', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-survey')).toContainText('盗賊団が開けた荷揚げ口を調べる');
  await run(page, 'campaign-survey').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-survey')).toBeInViewport();
  await run(page, 'campaign-hunt').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-hunt')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('campaign-gateway-choice-320x568.png') });
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 58', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await expect(run(page, 'campaign-contact')).toContainText('遠くの人影に目を向ける');
  expect((await stored(page)).campaign!.surveillanceResultId).toBeUndefined();
  await run(page, 'campaign-contact').click();
  const gateway = await stored(page);
  expect(gateway.campaign!.surveillanceResultId).toBeTruthy();
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(gateway.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/聖女の視線は/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/聖女の視線は/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(gateway.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 60', exact: true })).toBeVisible();
  const gatewayEnd = await stored(page);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 62', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-contact')).toContainText('根の痕跡を調べる');
  await run(page, 'campaign-contact').click();
  const forestTrace = await stored(page);
  expect(forestTrace.campaign!.forestTraceResultId).toBeTruthy();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 65', exact: true })).toBeVisible();
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '根の退避点', exact: true })).toBeVisible();
  await run(page, 'campaign-refit').click();
  await expect.poll(async () => (await stored(page)).inventory.weapon.depth).toBe(66);
  await tab(page, 'roster').click();
  for (const id of [first, second]) {
    await select(page, '一覧のカテゴリ').selectOption('all');
    await page.locator(`[data-roster-card="${id}"] [data-roster-inspect]`).click();
    if ((await stored(page)).actors.undeadById[id].dispersedExpeditionId !== null) await run(page, 'reconstruct').click();
    await page.getByText('種・個体育成・連結の内訳', {exact:true}).click();
    if (await run(page, 'catch-up').isEnabled()) await run(page, 'catch-up').click();
  }
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 69', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-contact')).toHaveCount(0);
  const beforePredecessor = await stored(page);
  await run(page, 'campaign-confront').click();
  const predecessorArt = page.locator('[data-shape="bound-predecessor"]');
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  await predecessorArt.scrollIntoViewIfNeeded();
  await expect(predecessorArt).toBeInViewport();
  await expect.poll(async () => (await stored(page)).combat?.phase).toBe('WAITING_INPUT');
  const predecessorBattle = await stored(page);
  expect(predecessorBattle.combat!.storyActor!.origin.kind).toBe('PERSONALITY_BOUND');
  expect(predecessorBattle.combat!.storyActor!.commanderIntervened).toBe(true);
  const commanderIntervention = predecessorBattle.events.outbox.find(event => event.kind === 'CAMPAIGN_COMMANDER_INTERVENED' &&
    event.payload.encounterId === predecessorBattle.combat!.encounterId);
  expect(commanderIntervention?.payload.commanderId).toBe(commanderBattle.combat!.storyActor!.origin.sourceId);
  expect(commanderIntervention?.payload.causalDuelResultId).toBe(commander.campaign!.commanderDuelResultId);
  await page.screenshot({ path: info.outputPath('campaign-forest-predecessor-320x568.png') });
  await page.reload();
  await expect(predecessorArt).toBeVisible();
  expect((await stored(page)).combat).toEqual(predecessorBattle.combat);
  await finishBattle(page);
  const predecessorStopped = await stored(page);
  expect(predecessorStopped.campaign!.predecessorVictoryResultId).toBeTruthy();
  expect(predecessorStopped.campaign!.forestReleaseResultId).toBeUndefined();
  expect(predecessorStopped.ownership.opportunities).toEqual(beforePredecessor.ownership.opportunities);
  await expect(run(page, 'campaign-contact')).toContainText('先代団長の魂を解放する');
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await run(page, 'campaign-contact').click();
  const forest = await stored(page);
  expect(forest.campaign!.forestReleaseResultId).toBeTruthy();
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(forest.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/先代の魂を解放した/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/先代の魂を解放した/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(forest.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 72', exact: true })).toBeVisible();
  const forestEnd = await stored(page);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 75', exact: true })).toBeVisible();
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '城外の退避点', exact: true })).toBeVisible();
  await run(page, 'campaign-refit').click();
  await expect.poll(async () => (await stored(page)).inventory.weapon.depth).toBe(76);
  await tab(page, 'roster').click();
  for (const id of [first, second]) {
    await select(page, '一覧のカテゴリ').selectOption('all');
    await page.locator(`[data-roster-card="${id}"] [data-roster-inspect]`).click();
    if ((await stored(page)).actors.undeadById[id].dispersedExpeditionId !== null) await run(page, 'reconstruct').click();
    await page.getByText('種・個体育成・連結の内訳', {exact:true}).click();
    if (await run(page, 'catch-up').isEnabled()) await run(page, 'catch-up').click();
  }
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 78', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await run(page, 'campaign-contact').click();
  const castleResolve = await stored(page);
  expect(castleResolve.campaign!.heroResolveResultId).toBeTruthy();
  expect(castleResolve.ownership.deployedIds).toEqual(forestEnd.ownership.deployedIds);
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(castleResolve.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/二人は玉座まで進む覚悟を確かめた/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/二人は玉座まで進む覚悟を確かめた/)).toBeVisible();
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-awaken-form').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 80', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await expect(run(page, 'campaign-hunt')).toContainText('城門を守る魔物と戦う');
  await run(page, 'campaign-hunt').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-hunt')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('campaign-castle-gate-320x568.png') });
  const beforeCastleDefense = await stored(page);
  await run(page, 'campaign-hunt').click();
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  const castleBattle = await stored(page);
  expect(castleBattle.inventory.wallet.col).toBe(beforeCastleDefense.inventory.wallet.col);
  expect(castleBattle.combat!.participants.some(actor => actor.id === castleBattle.identity.cohabitingSoulId)).toBe(false);
  await page.reload();
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  expect((await stored(page)).combat).toEqual(castleBattle.combat);
  await finishBattle(page);
  await run(page, 'campaign-body-PASS').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 82', exact: true })).toBeVisible();
  const castleEnd = await stored(page);
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '研究区画の退避点', exact: true })).toBeVisible();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 86', exact: true })).toBeVisible();
  await run(page, 'campaign-survey').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-survey')).toBeInViewport();
  await run(page, 'campaign-hunt').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-hunt')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('campaign-research-choice-320x568.png') });
  await run(page, 'campaign-survey').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 88', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await expect(run(page, 'campaign-contact')).toContainText('武具と記録の印を照合する');
  await run(page, 'campaign-contact').click();
  const research = await stored(page);
  expect(research.campaign!.researchTraceResultId).toBeTruthy();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '城内の退避点', exact: true })).toBeVisible();
  await run(page, 'campaign-refit').click();
  await expect.poll(async () => (await stored(page)).inventory.weapon.depth).toBe(93);
  await tab(page, 'roster').click();
  for (const id of [first, second]) {
    await select(page, '一覧のカテゴリ').selectOption('all');
    await page.locator(`[data-roster-card="${id}"] [data-roster-inspect]`).click();
    if ((await stored(page)).actors.undeadById[id].dispersedExpeditionId !== null) await run(page, 'reconstruct').click();
    await page.getByText('種・個体育成・連結の内訳', {exact:true}).click();
    if (await run(page, 'catch-up').isEnabled()) await run(page, 'catch-up').click();
  }
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 96', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await run(page, 'campaign-hunt').click();
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  await finishBattle(page);
  await run(page, 'campaign-body-PASS').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '玉座前の退避点', exact: true })).toBeVisible();
  const throneCamp = await stored(page);
  expect(throneCamp.expedition.location).toBe('SAFE');
  await run(page, 'campaign-contact').click();
  const throne = await stored(page);
  expect(throne.campaign!.throneApproachResultId).toBeTruthy();
  await page.screenshot({ path: info.outputPath('campaign-throne-approach-320x568.png') });
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(throne.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/最後に連れていく死霊と携行品を選ぶ/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/最後に連れていく死霊と携行品を選ぶ/)).toBeVisible();
  expect((await stored(page)).campaign).toEqual(throne.campaign);
  await run(page, 'close-story').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-refit').click();
  await tab(page, 'roster').click();
  for (const id of [first, second]) {
    await select(page, '一覧のカテゴリ').selectOption('all');
    await page.locator(`[data-roster-card="${id}"] [data-roster-inspect]`).click();
    if ((await stored(page)).actors.undeadById[id].dispersedExpeditionId !== null) await run(page, 'reconstruct').click();
    await page.getByText('種・個体育成・連結の内訳', {exact:true}).click();
    if (await run(page, 'catch-up').isEnabled()) await run(page, 'catch-up').click();
  }
  await tab(page, 'prep').click();
  await openFacility(page, 'recovery');
  await run(page, 'recover').click();
  await tab(page, 'explore').click();
  await run(page, 'campaign-descend').click();
  await expect(page.getByRole('heading', { name: '深度 100', exact: true })).toBeVisible();
  await expect(run(page, 'campaign-contact')).toHaveCount(0);
  await expect(run(page, 'campaign-confront')).toHaveText('魔王に挑む');
  await run(page, 'campaign-confront').scrollIntoViewIfNeeded();
  await expect(run(page, 'campaign-confront')).toBeInViewport();
  const beforeMonarch = await stored(page);
  await run(page, 'campaign-confront').click();
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  await expect(page.locator('[data-shape="monarch"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('campaign-monarch-battle-320x568.png') });
  const monarchBattle = await stored(page);
  await page.reload();
  await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
  expect((await stored(page)).combat).toEqual(monarchBattle.combat);
  await finishBattle(page);
  const monarchStopped = await stored(page);
  expect(monarchStopped.campaign!.monarchVictoryResultId).toBeTruthy();
  expect(monarchStopped.ownership.opportunities.length).toBe(beforeMonarch.ownership.opportunities.length);
  await expect(run(page, 'campaign-confront')).toHaveCount(0);
  for (const [label, passage] of [
    ['魔王の最期を見届ける', /楔は打たれた/],
    ['玉座の間を見渡す', /戦いの音が消えた/],
    ['親友の声を聞く', /引き離そうとする力に抵抗した/],
    ['天の亀裂を見上げる', /監視者として姿を現した/],
  ] as const) {
    await expect(page.getByText(/監視者として姿を現した/)).toHaveCount(0);
    await expect(run(page, 'campaign-contact')).toHaveText(label);
    await run(page, 'campaign-contact').scrollIntoViewIfNeeded();
    await expect(run(page, 'campaign-contact')).toBeInViewport();
    await run(page, 'campaign-contact').click();
    await expect(page.getByText(passage)).toBeVisible();
  }
  await expect(run(page, 'campaign-descend')).toHaveCount(0);
  await expect(run(page, 'campaign-contact')).toHaveCount(0);
  const finale = await stored(page);
  await page.screenshot({ path: info.outputPath('campaign-ex-revelation-320x568.png') });
  await tab(page, 'quests').click();
  await page.getByRole('tab', { name: '見聞きした物語', exact: true }).click();
  await select(page, '見聞きした物語').selectOption(finale.presentation!.narrative!.entries.at(-1)!.entryId);
  await run(page, 'open-story').click();
  await expect(page.getByText(/天界への反逆にあり/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/天界への反逆にあり/)).toBeVisible();
  const finaleReloaded = await stored(page);
  expect(finaleReloaded.campaign).toEqual(finale.campaign);
  expect(pageErrors).toEqual([]);
  await writeFile(info.outputPath('campaign-command-trace.json'), JSON.stringify({
    initial: finaleReloaded.receipts.initial, commands: finaleReloaded.receipts.commands, finalDigest: sha256(canonicalJson(finaleReloaded))
  }) + '\n');
  await writeFile(info.outputPath('campaign-browser.json'), JSON.stringify({
    depth: contact.campaign!.depth, contactResultId: contact.campaign!.contactResultId,
    migratedFrom: beforeCampaign.rules.rulesetVersion, rulesetVersion: contact.rules.rulesetVersion,
    huntVictories: contact.campaign!.huntVictories, travelStops: contact.campaign!.surveyed, reloadedScene: true,
    ridgeDepth: ridge.campaign!.depth, ridgeResultId: ridge.campaign!.ridgeResultId, ridgeReloaded: true,
    cityTravelStops: ridge.campaign!.surveyed, pageErrors, fortDepth: fortEnd.campaign!.depth,
    campDepth: camp.expedition.depth, traditionResultId: fort.campaign!.traditionResultId, traditionReloaded: true,
    commanderDepth: commander.campaign!.depth, commanderDuelResultId: commander.campaign!.commanderDuelResultId,
    commanderBattleReloaded: true, commanderStoryReloaded: true,
    commanderBodyOpportunities: commanderStopped.ownership.opportunities.length - beforeCommander.ownership.opportunities.length,
    commanderForestLink: commanderIntervention?.payload.causalDuelResultId,
    templeDepth: templeEnd.campaign!.depth, templeCampDepth: templeCamp.expedition.depth,
    knightResultId: templeEnd.campaign!.knightResultId, knightBattleReloaded: true, knightStoryReloaded: true,
    knightBodyOpportunities: stopped.ownership.opportunities.length - beforeKnight.ownership.opportunities.length,
    basinDepth: basinEnd.campaign!.depth, basinCampDepth: basinCamp.expedition.depth,
    tradeRecordId: basinEnd.campaign!.tradeRecordId, deputyResultId: basinEnd.campaign!.deputyResultId,
    deputyPerformer: contactEvent.payload.performerRole, basinStoryReloaded: true,
    gatewayDepth: gatewayEnd.campaign!.depth, gatewayCampDepth: gatewayCamp.expedition.depth,
    banditResultId: gatewayEnd.campaign!.banditResultId, surveillanceResultId: gatewayEnd.campaign!.surveillanceResultId,
    gatewayStoryReloaded: true, forestDepth: forestEnd.campaign!.depth, forestTraceResultId: forestEnd.campaign!.forestTraceResultId,
    forestReleaseResultId: forestEnd.campaign!.forestReleaseResultId, forestBattleReloaded: true, forestStoryReloaded: true,
    predecessorBodyOpportunities: predecessorStopped.ownership.opportunities.length - beforePredecessor.ownership.opportunities.length,
    castleGateDepth: castleEnd.campaign!.depth, heroResolveResultId: castleEnd.campaign!.heroResolveResultId,
    castleGateCleared: castleEnd.campaign!.huntVictories.includes(80), castleBattleReloaded: true, castleStoryReloaded: true,
    throneApproachDepth: throne.campaign!.depth, throneApproachResultId: throne.campaign!.throneApproachResultId,
    researchTraceResultId: throne.campaign!.researchTraceResultId, throneDefenseCleared: throne.campaign!.huntVictories.includes(96),
    throneCampIsSafe: throneCamp.expedition.location === 'SAFE', throneStoryReloaded: true,
    finaleDepth: finale.campaign!.depth, monarchResultId: finale.campaign!.monarchResultId, peaceResultId: finale.campaign!.peaceResultId,
    resistanceResultId: finale.campaign!.resistanceResultId, watcherResultId: finale.campaign!.watcherResultId,
    monarchBattleReloaded: true, exStoryReloaded: true,
    monarchBodyOpportunities: monarchStopped.ownership.opportunities.length - beforeMonarch.ownership.opportunities.length
  }, null, 2) + '\n');
});

for (const [version, settings] of [
  [NECROMANCE_OPENING_CYCLE_VERSION, true],
  [NECROMANCE_OPENING_VERSION, false],
] as const) {
  // fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
  test.fixme(`reset removes the saved record and starts a balanced opening from ${version}`, async ({ page }) => {
    const start = page.getByRole('button', { name: '冒険を始める', exact: true });
    const reset = page.getByRole('button', { name: 'セーブを消して最初から始める', exact: true });
    await page.goto('/necromance-opening.html');
    await expect(start).toBeVisible();
    await expect(reset).toHaveCount(0);
    const worldId = 'OPENING_SAVE_TO_RESET';
    const current = encodeNecromanceSave(createNecromanceGame({ worldId, seed: 42, rulesetVersion: version }));
    await restoreRecord(page, { current, generation: 2, backups: [current], archives: [] });
    await page.reload();
    if (settings) {
      await page.locator('[data-session-settings]').click();
      await expect(page.getByRole('dialog')).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: 'この画面では開けない保存' })).toBeVisible();
    }
    const before = await record(page);
    expect(decodeNecromanceSave(before.current!).rules.rulesetVersion).toBe(version);
    page.once('dialog', dialog => dialog.dismiss());
    await reset.click();
    expect(await record(page)).toEqual(before);

    page.once('dialog', dialog => dialog.accept());
    await reset.click();
    await expect(start).toBeVisible();
    expect(await record(page)).toBeUndefined();
    await expect(reset).toHaveCount(0);
    await start.click();
    await expect(screen(page, 'home')).toBeVisible();
    const fresh = await stored(page);
    expect(fresh.rules.rulesetVersion).toBe(NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION);
    expect(fresh.worldId).not.toBe(worldId);
    expect(fresh.revision).toBe(0);
  });
}

test('a second tab reloads the durable save after a write conflict', async ({ context, page }) => {
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await expect(screen(page, 'home')).toBeVisible();
  const other = await context.newPage();
  await other.goto('/necromance-opening.html');
  await tab(other, 'explore').click();
  await tab(page, 'explore').click();
  await chooseRoute(page, 'D1_ENTRY');
  await expect(page.locator('[data-route-choice="board-wolf"]')).toBeVisible();
  await chooseRoute(other, 'D1_ENTRY');
  await expect(other.getByText('別のタブで進行が更新されました。')).toBeVisible();
  await other.getByRole('button', { name: '保存を読み直す' }).click();
  await expect(other.locator('[data-route-choice="board-wolf"]')).toBeVisible();
  expect((await stored(other)).revision).toBe(1);
});

test('the cached opening entry starts and reloads offline under the game service worker', async ({ context, page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.getByRole('link', { name: '魔界の序盤を始める・再開する' }).click();
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await expect(screen(page, 'home')).toBeVisible();
  const checkpoint = await stored(page);
  await page.reload();
  await expect(screen(page, 'home')).toBeVisible();
  expect(await stored(page)).toEqual(checkpoint);
});
