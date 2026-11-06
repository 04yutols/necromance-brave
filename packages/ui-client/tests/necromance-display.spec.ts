import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { canonicalJson, sha256, NecromanceRules } from '@necromance/cardinal-engine';
import { abilityUnavailable, encodeNecromanceSave } from '@necromance/core-runtime';
import { createDisplayFixture, dispatchDisplayCommand, displayCases } from '../src/necromance/DisplayFixtures.js';
import type { DisplayCase } from '../src/necromance/DisplayFixtures.js';

test.use({ reducedMotion: 'reduce' });
const sizes = [[320, 568], [390, 645], [390, 844], [430, 932]] as const;
const cases = Object.keys(displayCases) as DisplayCase[];

for (const kind of cases) for (const [width, height] of sizes) {
  test(`registered display ${kind} at ${width}x${height}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height });
    await page.goto(`/necromance-display.html?case=${kind}`);

    const save = createDisplayFixture(kind), battle = save.combat!;
    const main = page.getByRole('main');
    await expect(main).toHaveAttribute('data-digest', sha256(canonicalJson(save)));
    await expect(main).toHaveAttribute('data-phase', battle.phase);
    await expect(main.locator('[data-count]')).toHaveText(`${battle.count} CTB`);
    await expect(page.locator('[data-actor-id]')).toHaveCount(battle.participants.length);
    await expect(page.locator(`[data-actor-id="${save.identity.cohabitingSoulId}"]`)).toHaveCount(0);
    for (const actor of battle.participants) {
      const card = main.locator(`[data-actor-id="${actor.id}"]`);
      const resource = save.inventory.resourcesByOwner[actor.id];
      await expect(card.locator('[data-hp]')).toHaveText(`${resource.hp} / ${actor.stats.maxHp}`);
      if (actor.role !== 'ENEMY') await expect(card.locator('[data-sp]')).toHaveText(`${resource.sp} / ${actor.stats.maxSp}`);
    }
    if (battle.activeId) {
      const active = battle.participants.find(actor => actor.id === battle.activeId)!;
      await expect(main.locator('.nb-order [data-active="true"]')).toHaveAttribute('data-next-at', String(active.nextAt));
    }

    const attack = main.locator('[data-command="NRA_HERO_ATTACK"]');
    if (kind === 'normal' || kind === 'insufficient') await expect(attack).toBeEnabled();
    else await expect(attack).toBeDisabled();
    if (kind === 'insufficient') {
      const hero = save.identity.protagonistId, cost = NecromanceRules.ability('NRA_HERO_GUARD').spCost;
      expect(abilityUnavailable(save, hero, 'NRA_HERO_GUARD', hero)).toBe('INSUFFICIENT_OWN_SP');
      const guard = main.locator('[data-command="NRA_HERO_GUARD"]');
      await expect(guard).toBeDisabled();
      await expect(guard).toContainText(`${cost} SP / SP不足`);
    }
    if (kind === 'waiting' || kind === 'resumed') await expect(main.getByRole('button', { name: '次の行動へ' })).toBeEnabled();
    if (kind === 'downed') {
      await expect(main.getByRole('heading', { name: '主人公が戦闘不能' })).toBeVisible();
      await expect(main.getByRole('button', { name: '回復する' })).toBeEnabled();
    }
    if (kind === 'resumed') {
      await expect(main.getByText('保存した行動順で再開。')).toBeVisible();
      expect(canonicalJson(save)).toBe(canonicalJson(createDisplayFixture('waiting')));
    }

    const metrics = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-display-stage]')!;
      const rect = (element: Element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
      };
      return {
        browser: navigator.userAgent,
        viewport: { width: innerWidth, height: innerHeight },
        documentWidth: document.documentElement.scrollWidth, documentHeight: document.documentElement.scrollHeight,
        stage: { ...rect(stage), scrollWidth: stage.scrollWidth, scrollHeight: stage.scrollHeight, clientWidth: stage.clientWidth, clientHeight: stage.clientHeight },
        header: rect(document.querySelector('.nb-frame-header')!), footer: rect(document.querySelector('.nb-frame-footer')!),
        controls: Array.from(document.querySelectorAll('button, select'), rect),
        smallestText: Math.min(...Array.from(document.querySelectorAll('.nb-stage span, .nb-stage p, .nb-stage small'), el => parseFloat(getComputedStyle(el).fontSize))),
      };
    });
    expect(errors).toEqual([]);
    expect(metrics.documentWidth).toBeLessThanOrEqual(width);
    expect(metrics.documentHeight).toBeLessThanOrEqual(height);
    expect(metrics.stage.scrollWidth).toBeLessThanOrEqual(metrics.stage.clientWidth + 1);
    expect(metrics.stage.scrollHeight).toBeLessThanOrEqual(metrics.stage.clientHeight + 1);
    expect(Math.abs(metrics.header.height - height * .06)).toBeLessThan(1);
    expect(Math.abs(metrics.footer.height - height * .14)).toBeLessThan(1);
    expect(metrics.smallestText).toBeGreaterThanOrEqual(12);
    for (const control of metrics.controls) {
      expect(control.width).toBeGreaterThanOrEqual(44);
      expect(control.height).toBeGreaterThanOrEqual(44);
      expect(control.x).toBeGreaterThanOrEqual(0);
      expect(control.x + control.width).toBeLessThanOrEqual(width + 1);
      expect(control.y + control.height).toBeLessThanOrEqual(height + 1);
    }
    const name = `${kind}-${width}x${height}`;
    await page.screenshot({ path: info.outputPath(`${name}.png`), animations: 'disabled', caret: 'hide' });
    await writeFile(info.outputPath('metrics.json'), JSON.stringify({ name, kind, width, height, rulesetVersion: save.rules.rulesetVersion,
      digest: sha256(canonicalJson(save)), revision: save.revision, phase: battle.phase, pageErrors: errors, ...metrics }, null, 2));
    if (width === 320) await writeFile(info.outputPath('checkpoint.json'), encodeNecromanceSave(save) + '\n');
  });
}

test('display actions use the runtime once and reset to the same isolated checkpoint', async ({ page }) => {
  await page.goto('/necromance-display.html?case=resumed');
  const main = page.getByRole('main');
  const fixture = createDisplayFixture('resumed'), after = dispatchDisplayCommand(fixture, { kind: 'ADVANCE' });
  await main.getByRole('button', { name: '次の行動へ' }).click();
  await expect(main).toHaveAttribute('data-digest', sha256(canonicalJson(after)));
  await expect(page.getByText('保存した行動順で再開。')).toHaveCount(0);
  await page.getByRole('button', { name: '基準に戻す' }).click();
  await expect(main).toHaveAttribute('data-digest', sha256(canonicalJson(fixture)));
  await page.getByLabel('表示状態').selectOption('downed');
  await main.getByRole('button', { name: '回復する' }).click();
  const recovered = dispatchDisplayCommand(createDisplayFixture('downed'), { kind: 'RECOVER' });
  await expect(main).toHaveAttribute('data-digest', sha256(canonicalJson(recovered)));
  const databases = await page.evaluate(async () => (await indexedDB.databases()).map(database => database.name));
  expect(databases).toEqual([]);
});

test('opening the source HTML directly shows the registered screenshot', async ({ page }) => {
  await page.goto(new URL('../necromance-display.html', import.meta.url).href);
  await expect(page.getByRole('heading', { name: '戦闘画面の基準' })).toBeVisible();
  const image = page.getByRole('img', { name: /通常の戦闘画面/ });
  await expect(image).toBeVisible();
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(390);
});

test('the built page keeps its screenshot when the script cannot load', async ({ page }) => {
  await page.route('**/*', route => route.request().resourceType() === 'script' ? route.abort() : route.continue());
  await page.goto('/necromance-display.html');
  const image = page.getByRole('img', { name: /通常の戦闘画面/ });
  await expect(image).toBeVisible();
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(390);
});

test('the display build opens its own page under the game service worker while offline', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.goto('/necromance-display.html?case=resumed');
  await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  await expect(page.getByRole('button', { name: '次の行動へ' })).toBeEnabled();
});
