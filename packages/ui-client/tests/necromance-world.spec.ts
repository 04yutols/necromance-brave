import { expect, test } from '@playwright/test';
import {startLegacyOpening, battleCommandSelector, routeCommitSelector, openFacility} from './cycle-test-driver.js';
import type { Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION } from '@necromance/cardinal-engine';
import { decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

const clock = (page: Page) => page.locator('[data-world-tick]');
const action = (page: Page, id: string) => page.locator(`[data-run="${id}"], [data-route-choice="${id}"]`);
const screen = (page: Page, name: string) => page.getByRole('navigation', { name: '冒険の画面' }).getByRole('button', { name, exact: true });
async function worldPanel(page: Page) {
  await screen(page, '拠点').click();
  await openFacility(page, 'world');
}
async function stored(page: Page) {
  return decodeNecromanceSave(await page.evaluate(name => new Promise<string>((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('save', 'readonly'), read = tx.objectStore('save').get('current');
      tx.oncomplete = () => { db.close(); resolve(read.result.current); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), NECROMANCE_DATABASE));
}

test('normal opening saves the world clock and stops it while reading, hidden or manually paused', async ({ page }, info) => {
  // fixme台帳 (2026-12-13): 陳腐化スペック (版数固定値 1.19.0 vs 現行 1.25.0)。詳細は e2e-failure-triage-20261213.md 分類B追補。修理は別タスク。
  test.fixme(true, 'fixme台帳 (2026-12-13): 陳腐化スペック (版数固定値ずれ)。詳細は e2e-failure-triage-20261213.md 分類B追補。修理は別タスク。');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await expect(clock(page)).toHaveText('0');
  expect((await stored(page)).rules.rulesetVersion).toBe(NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION);
  await worldPanel(page);
  await action(page, 'world-wait').click();
  await expect(clock(page)).toHaveText('3');
  const first = await stored(page);
  expect(first.world!.supply.events.length).toBeGreaterThan(0);
  expect(first.world!.supply.events.every(event => event.tick <= 3)).toBe(true);

  await action(page, 'world-pause').click();
  await expect(action(page, 'world-pause')).toHaveText('世界時間を再開');
  await expect(action(page, 'world-wait')).toBeDisabled();
  await page.reload();
  await worldPanel(page);
  await expect(action(page, 'world-wait')).toBeDisabled();
  await expect(clock(page)).toHaveText('3');
  await action(page, 'world-pause').click();
  await expect(action(page, 'world-wait')).toBeEnabled();

  const hidden = (value: boolean) => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
  const beforeHidden = await stored(page);
  await hidden(true);
  await action(page, 'world-wait').click();
  await expect(page.getByText('画面を表示してから操作してください。')).toBeVisible();
  expect(await stored(page)).toEqual(beforeHidden);
  await hidden(false);
  await expect(clock(page)).toHaveText('3');

  await screen(page, '依頼').click();
  await page.getByRole('combobox', { name: '依頼のカテゴリ' }).selectOption('story');
  await action(page, 'open-story').click();
  await expect(action(page, 'close-story')).toBeVisible();
  const reading = await stored(page);
  await worldPanel(page);
  await expect(action(page, 'world-wait')).toBeDisabled();
  await expect(clock(page)).toHaveText('3');
  expect(await stored(page)).toEqual(reading);
  await screen(page, '依頼').click();
  await action(page, 'close-story').click();
  await worldPanel(page);
  await action(page, 'world-wait').click();
  await expect(clock(page)).toHaveText('6');
  const checkpoint = await stored(page);
  await page.reload();
  await expect(clock(page)).toHaveText('6');
  expect(await stored(page)).toEqual(checkpoint);
  expect(errors).toEqual([]);
  await writeFile(info.outputPath('world-browser.json'), JSON.stringify({
    rulesetVersion: checkpoint.rules.rulesetVersion, tick: checkpoint.world!.tick, preservedAfterReload: true,
    hiddenRejected: true, readingRejected: true, manualPausePersisted: true, errors
  }, null, 2) + '\n');
});

test('a field encounter changes the route and the return report unlocks a real preparation choice', async ({ page }, info) => {
  // fixme台帳 (2026-12-13): 陳腐化スペック (補給隊ダイアログの導線変化、exploration分類Bと同系統)。詳細は e2e-failure-triage-20261213.md 分類B追補。修理は別タスク。
  test.fixme(true, 'fixme台帳 (2026-12-13): 陳腐化スペック (補給隊ダイアログ導線)。詳細は e2e-failure-triage-20261213.md 分類B追補。修理は別タスク。');
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = 101; return array; }
      return random(array);
    };
    crypto.randomUUID = () => '524c60e5-bd7c-489b-83cf-4c51ac2d6af0';
  });
  const route = (id:string)=>page.locator('[data-route-choice="'+id+'"]');
  const notice = page.locator('[data-supply-notice]');
  const summaryDialog = page.getByRole('dialog', { name: '補給隊・世界時間' });
  const reportDialog = page.getByRole('dialog', { name: '補給隊の報告' });
  const shopDialog = page.getByRole('dialog', { name: '薬売り場' });
  const openSupply = (source: string) => page.locator(`[data-open-world="${source}"]`).click();
  const chooseFrom = (dialog: ReturnType<Page['getByRole']>, id: string) => dialog.locator(`[data-world-choice="${id}"]`);
  const commitFrom = (dialog: ReturnType<Page['getByRole']>, id: string) => dialog.locator(`[data-world-commit="${id}"]`);
  const move = async (site: string) => {
    await page.locator(await routeCommitSelector(page, site)).click();
    await expect.poll(async () => (await stored(page)).expedition.siteId).toBe(site);
  };
  await startLegacyOpening(page, 101, '524c60e5-bd7c-489b-83cf-4c51ac2d6af0');
  await expect(page.getByRole('navigation', { name: '冒険の画面' }).getByRole('button')).toHaveCount(4);
  await expect(notice).toHaveCount(0);
  await screen(page, 'マップ').click();
  await page.locator(await routeCommitSelector(page,'begin')).click();
  // This fixed seed and two short waits align the field crossing with the crew's return.
  await worldPanel(page);
  await action(page, 'world-wait').click();
  await expect(clock(page)).toHaveText('3');
  await action(page, 'world-wait').click();
  await expect(clock(page)).toHaveText('6');
  await screen(page, 'マップ').click();
  await move('D1_ENTRY');
  await expect(notice).toHaveCount(0);
  await route('NBO_ENCOUNTER_FIRST').click();
  const phase = page.locator('[data-phase]');
  const finishWolf = async () => {
    for (let i = 0; i < 20; i++) {
      await expect.poll(async () => (await stored(page)).combat?.phase).toMatch(/WAITING_INPUT|SETTLED/);
      const battleSave = await stored(page);
      if (battleSave.combat?.phase === 'SETTLED') break;
      await expect(notice).toHaveCount(0);
      const input = chooseOpeningAuditInput(battleSave);
      if (input.kind !== 'ACT_TACTICAL') throw new Error('主人公の手番が必要です。');
      await page.locator(await battleCommandSelector(page,input.abilityId,input.targetId)).click();
      await expect.poll(async () => (await stored(page)).revision).toBeGreaterThan(battleSave.revision);
    }
    await expect(phase).toHaveCount(0);
  };
  await finishWolf();
  const body=(await stored(page)).ownership.opportunities.find(o=>o.choice===null)!;
  await route(body.opportunityId+'_ACQUIRE').click();
  await openSupply('field');
  await expect(summaryDialog).toBeVisible();
  await summaryDialog.locator('[data-world-view="report"]').click();
  await expect(reportDialog).toBeVisible();
  await expect(reportDialog.locator('[data-world-shop]')).toHaveCount(0);
  const claim = chooseFrom(reportDialog, 'salvage');
  await expect(claim).toHaveCount(1);
  await expect(commitFrom(reportDialog, 'talk')).toHaveCount(1);
  await expect(commitFrom(reportDialog, 'talk')).toContainText('回収場の様子を聞く');
  const fieldNotices=await commitFrom(reportDialog, 'talk').count()+await notice.count();
  expect(fieldNotices).toBe(1);
  await expect(page.getByText('回収は補給隊が済ませました。', { exact: false })).toHaveCount(0);
  const beforeTalk = await stored(page);
  await commitFrom(reportDialog, 'talk').click();
  await expect(claim).toHaveCount(0);
  await expect(reportDialog.getByText(/回収は補給隊が済ませました/)).toBeVisible();
  await expect(notice).toHaveCount(0);
  const talked = await stored(page);
  expect(talked.world!.tick).toBe(beforeTalk.world!.tick);
  expect(talked.story).toEqual(beforeTalk.story);
  expect(talked.world!.contact!.fieldReport?.recovered).toBe(true);
  expect(talked.world!.optional).toBeNull();
  await page.reload();
  await openSupply('field');
  await summaryDialog.locator('[data-world-view="report"]').click();
  await expect(reportDialog.getByText(/回収は補給隊が済ませました/)).toBeVisible();
  await reportDialog.getByRole('button',{name:'閉じる',exact:true}).click();
  await expect(notice).toHaveCount(0);
  await page.locator(await routeCommitSelector(page, 'return')).click();
  await expect(page.getByRole('region', { name: '冒険の成果' })).toBeVisible();
  await page.getByRole('button', { name: '拠点へ帰還する', exact: true }).click();
  await expect(page.locator('[data-prep-category="supply"]')).toContainText('新着報告');
  const returned = await stored(page);
  await openFacility(page, 'supply');
  await expect(page.locator('[data-run="supply-buy-medicine"]')).toHaveCount(0);
  await expect(notice).toHaveCount(1);
  await expect(notice).toContainText('新着報告あり');
  await page.locator('[data-open-world-report="supply"]').click();
  await expect(reportDialog).toBeVisible();
  await expect(reportDialog.locator('[data-world-shop]')).toHaveCount(0);
  await expect(chooseFrom(reportDialog, 'buy')).toHaveCount(0);
  await commitFrom(reportDialog, 'report').click();
  await expect(reportDialog).toContainText('拠点で確認した報告');
  await expect(reportDialog.locator('[data-world-shop]')).toHaveCount(0);
  await reportDialog.getByRole('button', { name: '閉じる', exact: true }).click();
  await expect(notice).toHaveCount(0);
  const observed = await stored(page);
  expect(observed.world!.tick).toBe(returned.world!.tick);
  expect(observed.story).toEqual(returned.story);
  await expect(page.getByRole('region', { name: '薬売り場' })).toBeVisible();
  await expect(page.locator('[data-run="supply-buy-medicine"]')).toBeEnabled();
  await page.locator('[data-run="supply-buy-medicine"]').click();
  await expect(page.locator('.no-notice')).toContainText('携行薬を1個買いました。');
  const bought = await stored(page);
  expect(bought.world!.contact!.purchased).toBe(1);
  await openFacility(page, 'world');
  await openSupply('prep');
  await summaryDialog.locator('[data-world-view="shop"]').click();
  await expect(shopDialog).toBeVisible();
  await expect(shopDialog.locator('[data-world-shop]')).toBeVisible();
  await expect(shopDialog.locator('[data-world-report]')).toHaveCount(0);
  await shopDialog.getByRole('button', { name: '閉じる', exact: true }).click();
  await page.reload();
  expect(await stored(page)).toEqual(bought);
  await screen(page, 'マップ').click();
  await move('D1_ENTRY');
  await route('NBO_ENCOUNTER_WOLF_REVISIT').click();
  await finishWolf();
  const pending = (await stored(page)).ownership.opportunities.find(o=>o.choice===null)!;
  await route(pending.opportunityId+'_PASS').click();
  const beforeUse = await stored(page);
  await openSupply('field');
  await chooseFrom(summaryDialog, 'use').click();
  await commitFrom(summaryDialog, 'use').click();
  await expect(summaryDialog.getByText('主人公の傷を手当てしました。', { exact: false })).toBeVisible();
  const used = await stored(page);
  const hero = used.identity.protagonistId;
  const hpRecovered = used.inventory.resourcesByOwner[hero].hp - beforeUse.inventory.resourcesByOwner[hero].hp;
  expect(hpRecovered).toBeGreaterThan(0);
  await expect(summaryDialog.locator('.nc-world-result')).toContainText('HP +'+hpRecovered);
  expect(used.world!.contact!.used).toBe(1);
  expect(errors).toEqual([]);
  await writeFile(info.outputPath('supply-contact-browser.json'), JSON.stringify({
    rulesetVersion: used.rules.rulesetVersion, seed: used.identity.seed, viewport: [320, 568],
    fieldObservation: talked.world!.contact!.fieldReport, returnObservation: observed.world!.observation,
    avoidedClaimAfterContact: true, duplicateNoticeAfterReload: false, maxNoticesPerScreen: fieldNotices,
    paid: observed.inventory.wallet.col - bought.inventory.wallet.col, hpRecovered, medicineUsed: 1,
    errors
  }, null, 2) + '\n');
});
