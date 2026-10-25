import { test, expect, type Page } from '@playwright/test';
import { createGameSave, GameRuntime, CombatSession } from '@necromance/core-runtime';
import { CardinalMonsterAndSoulGenerator, SeededPRNG } from '@necromance/cardinal-engine';

async function finishCombat(page: Page) {
  for (let turn = 0; turn < 100; turn++) {
    await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    const normal = page.locator('[data-action="act"][data-value="NORMAL"]');
    if (!await normal.count()) return;
    const parry = page.locator('[data-action="act"][data-value="PARRY"]');
    if (await parry.isEnabled()) await parry.click();
    else if (await normal.isEnabled()) await normal.click();
    else await page.locator('[data-action="wait"]').click();
  }
  throw new Error('Combat did not finish');
}

test('registration, scout, exploration, combat, return and IndexedDB reload', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await expect(page.getByRole('heading', { name: '冥府へ、名を刻め。' })).toBeVisible();
  await page.getByRole('button', { name: 'この名前で登録する' }).click();
  await expect(page.getByRole('heading', { name: '道を拓く、四人。' })).toBeVisible();
  await page.getByRole('button', { name: 'この三人と出発する' }).click();
  await page.getByRole('button', { name: '地図', exact: true }).click();
  await page.locator('[data-action="spot"][data-value="1"]').click();
  await expect(page.locator('.route-card')).toHaveCount(3);
  // Choose a route, then exercise actual player inputs until that battle resolves.
  await page.locator('.route-card').first().click();
  await finishCombat(page);
  await page.reload();
  const back = page.getByRole('button', { name: '街へ帰還する', exact: true });
  if (await back.count()) await back.click();
  else {
    await finishCombat(page);
    if (await back.count()) await back.click();
  }
  await page.getByRole('button', { name: 'ソウル', exact: true }).click();
  await expect(page.getByRole('heading', { name: '魂を、刃に宿す。' })).toBeVisible();
  await page.getByRole('button', { name: '手帳', exact: true }).click();
  await expect(page.getByRole('heading', { name: '四人の足跡' })).toBeVisible();
  await page.reload(); await expect(page.getByRole('heading', { name: '自由都市はじまりの街' })).toBeVisible();
  expect(errors).toEqual([]);
});
test('mobile fixed zones fit short and tall viewports and preserve 6/80/14 ratios', async ({ page }) => {
  await page.goto('/');
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    const dims = await page.evaluate(() => {
      const app = document.querySelector('#app-viewport')!.getBoundingClientRect();
      return { bodyWidth: document.body.scrollWidth, viewportWidth: innerWidth, appHeight: app.height, innerHeight, header: document.querySelector('#zone-header')!.getBoundingClientRect().height, stage: document.querySelector('#zone-stage')!.getBoundingClientRect().height, console: document.querySelector('#zone-console')!.getBoundingClientRect().height };
    });
    expect(dims.bodyWidth).toBeLessThanOrEqual(dims.viewportWidth);
    expect(dims.appHeight).toBe(dims.innerHeight);
    expect(dims.header / dims.appHeight).toBeCloseTo(0.06, 2);
    expect(dims.stage / dims.appHeight).toBeCloseTo(0.8, 2);
    expect(dims.console / dims.appHeight).toBeCloseTo(0.14, 2);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/registration-mobile.png', fullPage: true });
});

test('saved counter window accepts out-of-turn parry during BREAK resistance and survives reload', async ({ page }) => {
  const game = new GameRuntime(createGameSave(10));
  const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42).monsters[7];
  const session = new CombatSession(game.party, boss, 2, new SeededPRNG(10));
  game.combat = session; game.save.run.activeSpotId = 'SPOT_06_LABYRINTH';
  game.party.forEach(a => a.waitCount = 50);
  session.enemy.charging = session.enemy.definition.behaviorNodes.find(n => n.isTelegraphedSkill)!;
  session.enemy.waitCount = 5; session.enemy.breakRecoveryRemaining = 15;
  game.party[0].sp = 50;
  const hp = game.party[0].hp;
  await game.persist();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '冥府へ、名を刻め。' })).toBeVisible();
  await page.evaluate(async save => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('necromance-brave', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('save', 'readwrite');
      transaction.objectStore('save').put(save, 'current');
      transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, game.save);
  await page.reload();
  await expect(page.getByText('BREAK耐性 15c', { exact: true })).toBeVisible();
  await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();
  await expect(page.getByRole('button', { name: '構えず進む', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '受け流し', exact: true }).click();
  await expect(page.getByText('BREAK耐性 10c', { exact: true })).toBeVisible();
  const player = page.locator('.actor-card').filter({ hasText: 'PLAYER' });
  await expect(player).toContainText(`HP ${hp} / ${hp} ・ SP 75`);
  await expect(page.getByRole('log')).toContainText('ジャストパリィ');
  await expect(page.locator('[data-value="NORMAL"]')).toBeEnabled();
  await page.reload();
  await expect(page.getByText('BREAK耐性 10c', { exact: true })).toBeVisible();
  await expect(player).toContainText(`HP ${hp} / ${hp} ・ SP 75`);
});

test('production app reopens offline from its service worker cache', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })); });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: '冥府へ、名を刻め。' })).toBeVisible();
  await page.getByRole('button', { name: 'この名前で登録する' }).click();
  await expect(page.getByRole('heading', { name: '道を拓く、四人。' })).toBeVisible();
});
