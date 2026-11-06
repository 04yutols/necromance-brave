import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { NECROMANCE_WORLD_VERSION } from '@necromance/cardinal-engine';
import { decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';

const clock = (page: Page) => page.locator('[data-world-tick]');
const action = (page: Page, id: string) => page.locator(`[data-run="${id}"]`);
const screen = (page: Page, name: string) => page.getByRole('navigation', { name: '序盤の画面' }).getByRole('button', { name, exact: true });
async function worldPanel(page: Page) {
  await screen(page, '準備').click();
  await page.getByRole('combobox', { name: '準備のカテゴリ' }).selectOption('world');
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
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await expect(clock(page)).toHaveText('0');
  expect((await stored(page)).rules.rulesetVersion).toBe(NECROMANCE_WORLD_VERSION);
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
