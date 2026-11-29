import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 320, height: 568 } });

const action = (page: Page, id: string) => page.locator(`button[data-action="${id}"]`);
const tile = (page: Page, id: string) => page.locator(`[data-tile="${id}"]`);

async function depart(page: Page, variant: string) {
  await page.goto('/depth-exploration-trial.html');
  await expect(page.locator('[data-area="CAPITAL-2"]')).toContainText('未開通');
  await action(page, 'opening').click();
  if (variant !== 'supplies') {
    await page.getByText('試遊用の盤面を切り替える', { exact: true }).click();
    await page.locator(`[data-variant="${variant}"]`).click();
    await expect(page.locator(`[data-variant="${variant}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: '陥没した王都', exact: true })).toBeVisible();
  }
  await action(page, 'enter-area').click();
  await expect(tile(page, 'entry')).toHaveAttribute('aria-current', 'location');
  await expect(page.locator('button[data-tile]')).toHaveCount(2);
  await expect(page.getByText('試遊用の盤面を切り替える', { exact: true })).toHaveCount(0);
}

test('the supply route preserves discovery, offers a stronger encounter, and opens the third area on victory', async ({ page }, info) => {
  await depart(page, 'supplies');
  await expect(tile(page, 'warehouse')).toHaveText('?');
  await expect(tile(page, 'boss')).toHaveText('?');
  await expect(tile(page, 'boss')).toHaveAttribute('data-boss', '');
  await tile(page, 'warehouse').click();
  await expect(page.getByRole('status')).toContainText('研究残滓を1個回収した');
  await tile(page, 'exit').click();
  await expect(page.getByRole('status')).toContainText('拠点に帰還した');
  await action(page, 'enter-area').click();
  await expect(tile(page, 'warehouse')).toContainText('研究残滓');
  await expect(tile(page, 'patrol')).toHaveText('?');
  await tile(page, 'patrol').click();
  await expect(page.getByRole('heading', { name: /水路の怨霊 Lv.2/ })).toBeVisible();
  await action(page, 'win').click();
  await tile(page, 'cabinet').click();
  await expect(page.getByRole('status')).toContainText('携行薬を1個回収した');
  await page.screenshot({ path: info.outputPath('after-discovery.png') });
  await tile(page, 'boss').click();
  await expect(page.getByRole('heading', { name: /水門の怨霊騎士 Lv.2/ })).toBeVisible();
  await page.getByText('敵の能力を比較', { exact: true }).click();
  await expect(page.getByText('HP 1163 · 攻撃 204 · 敏捷 9', { exact: true })).toBeVisible();
  await expect(page.getByText('崩落街道の番獣 Lv.1 · HP 1105 · 攻撃 182 · 敏捷 8', { exact: true })).toBeVisible();
  await action(page, 'win').click();
  await expect(page.locator('[data-area="CAPITAL-3"]')).toContainText('開通');
  await expect(page.locator('[data-area="CAPITAL-4"]')).toContainText('中ボス');
  await expect(page.locator('[data-area="CAPITAL-7"]')).toContainText('地域ボス');
  expect(await page.locator('body').evaluate(node => node.scrollWidth)).toBe(320);
});

test('tile branches on the same board reveal the hidden boss across sorties', async ({ page }, info) => {
  await depart(page, 'routes');
  await expect(tile(page, 'boss')).toHaveCount(0);
  await tile(page, 'watermark').click();
  await tile(page, 'alcove').click();
  await expect(tile(page, 'alcove')).toContainText('回復');
  await tile(page, 'exit').click();
  await action(page, 'enter-area').click();
  await expect(page.locator('[data-clues]')).toContainText('1 / 2');
  await tile(page, 'patrol').click();
  await expect(page.getByRole('heading', { name: /水門の甲殻蟲 Lv.1/ })).toBeVisible();
  await action(page, 'win').click();
  await tile(page, 'crank').click();
  await expect(page.locator('[data-clues]')).toContainText('2 / 2');
  await expect(tile(page, 'boss')).toHaveText('?');
  await page.screenshot({ path: info.outputPath('second-route-boss.png') });
  await tile(page, 'cabinet').click();
  await tile(page, 'boss').click();
  await action(page, 'withdraw').click();
  await expect(page.locator('[data-area="CAPITAL-3"]')).toContainText('未開通');
});

test('the depth boss requires both conditions in either order, and only victory opens the next depth', async ({ page }) => {
  for (const order of [['sample-regions', 'sample-quest'], ['sample-quest', 'sample-regions']]) {
    await page.goto('/depth-exploration-trial.html');
    await action(page, 'depth').click();
    await action(page, 'gate').click();
    await action(page, order[0]).click();
    await expect(action(page, 'depth-victory')).toHaveCount(0);
    await action(page, order[1]).click();
    await expect(action(page, 'depth-victory')).toBeVisible();
    await expect(action(page, 'next-depth')).toHaveCount(0);
    await action(page, 'depth-victory').click();
    await action(page, 'next-depth').click();
    await expect(page.getByRole('heading', { name: '深度2' })).toBeVisible();
    await expect(page.getByText('地域E')).toBeVisible();
  }
});
