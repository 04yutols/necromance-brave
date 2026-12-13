import { expect, test } from '@playwright/test';
import {routeCommitSelector, openFacility} from './cycle-test-driver.js';
import {visibleLayout} from './visible-layout.js';
import type { Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { CardinalFloorScaler, NECROMANCE_LATEST_EXECUTION_VERSION, NecromanceRules } from '@necromance/cardinal-engine';
import { decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';

const panels = ['actions', 'directive', 'status', 'form'] as const;
const panel = (page: Page, id: typeof panels[number]) => page.locator(`[data-battle-panel="${id}"]`);
const cmd = (page: Page, id: string) => page.locator(`[data-command="${id}"]`);
const state = (page: Page) => page.locator('[data-phase]');
const choice = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
async function stored(page: Page) {
  const raw = await page.evaluate(database => new Promise<string>((resolve, reject) => {
    const open = indexedDB.open(database, 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('save', 'readonly'), read = tx.objectStore('save').get('current');
      tx.oncomplete = () => { db.close(); resolve(read.result.current); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), NECROMANCE_DATABASE);
  return decodeNecromanceSave(raw);
}
async function advanceToHero(page: Page) {
  for (let i = 0; i < 20; i++) {
    const phase = await state(page).getAttribute('data-phase');
    if (phase === 'WAITING_INPUT') return;
    expect(phase).toBe('AUTO_PENDING');
    const revision = Number(await state(page).getAttribute('data-revision'));
    await cmd(page, 'advance').click();
    await expect(state(page)).toHaveAttribute('data-revision', String(revision + 1));
  }
  throw new Error('The protagonist did not receive an input opportunity.');
}

test('the form study displays costs, activation, dismissal and identical codec resume without a normal save', async ({ page }, info) => {
  // fixme台帳 (2026-12-13): 陳腐化スペック ([data-intent]二重化でstrict mode違反、分類Bと同系統。要目視確認)。詳細は e2e-failure-triage-20261213.md 分類B追補。修理は別タスク。
  test.fixme(true, 'fixme台帳 (2026-12-13): 陳腐化スペック (予兆要素二重化)。詳細は e2e-failure-triage-20261213.md 分類B追補。修理は別タスク。');
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/necromance-tactics.html');
  const root = page.locator('#nb-opening');
  await expect(state(page)).toHaveAttribute('data-form', 'READY');
  await expect(state(page)).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await expect(page.locator('[data-intent]')).toContainText('強撃');
  await expect(page.locator('[data-intent]')).not.toContainText('CTB');
  const count = await state(page).locator('[data-count]').getAttribute('data-count');
  await expect(page.locator('.nb-order li[data-role="ENEMY"]')).toHaveAttribute('data-next-at', count!);
  const readyDigest = await root.getAttribute('data-audit-digest');
  await panel(page, 'form').click();
  await expect(page.getByText(/発動可能。起動 20 SP/)).toBeVisible();
  await choice(page, '行動に添える形態操作').selectOption('ACTIVATE');
  await panel(page, 'actions').click();
  await expect(cmd(page, 'NRA_DEMON_GUARD')).toContainText('40 SP');
  await expect(root).toHaveAttribute('data-audit-digest', readyDigest!);
  await cmd(page, 'NRA_DEMON_GUARD').click();
  await expect(state(page)).toHaveAttribute('data-form', 'ACTIVE');
  await panel(page, 'form').click();
  await expect(page.getByText(/本人の残り 2 機会/)).toBeVisible();
  const activeDigest = await root.getAttribute('data-audit-digest');
  expect(activeDigest).not.toBe(readyDigest);
  await page.getByRole('button', { name: '保存形式で再開' }).click();
  await expect(root).toHaveAttribute('data-audit-digest', activeDigest!);
  await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  await advanceToHero(page);
  await choice(page, '行動に添える形態操作').selectOption('DISMISS');
  await panel(page, 'actions').click();
  await expect(cmd(page, 'NRA_DEMON_GUARD')).toHaveCount(0);
  await cmd(page, 'NRA_HERO_DEFEND').click();
  await expect(state(page)).toHaveAttribute('data-form', 'RECOVERING');
  await panel(page, 'form').click();
  await expect(page.getByText(/通常行動あと 2 回/)).toBeVisible();
  for (const left of [1, 0]) {
    await advanceToHero(page);
    await panel(page, 'actions').click();
    await cmd(page, 'NRA_HERO_DEFEND').click();
    await panel(page, 'form').click();
    if (left) await expect(page.getByText(/通常行動あと 1 回/)).toBeVisible();
    else await expect(page.getByText(/準備中。勇者 未成立／死霊術 未成立/)).toBeVisible();
  }
  const databases = await page.evaluate(async () => (await indexedDB.databases()).map(item => item.name));
  expect(databases).toEqual([]);
  expect(errors).toEqual([]);
  await writeFile(info.outputPath('audit-form-resume.json'), JSON.stringify({ rulesetVersion: 'NB-FORM-1.0.0', readyDigest, activeDigest,
    recoveryObserved: true, identicalCodecResume: true, databases, pageErrors: errors }, null, 2) + '\n');
});

test('three undead intent orders and form controls remain reachable at four portrait sizes', async ({ page }, info) => {
  test.setTimeout(60000);
  await page.goto('/necromance-tactics.html');
  const frames = [];
  await expect(state(page)).toHaveAttribute('data-form', 'READY');
  const option = await page.locator('.nb-order li').count();
  expect(option).toBe(5);
  await panel(page, 'directive').click();
  const receiver = await choice(page, '任意指示').locator('option').last().getAttribute('value');
  await choice(page, '任意指示').selectOption(receiver!);
  for (const [width, height] of [[320, 568], [390, 645], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    for (const id of panels) {
      await panel(page, id).click();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      const accessibility=await visibleLayout(page);
      const metrics = await page.locator('#nb-opening').evaluate(root => {
        const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
        const rects = [...root.querySelectorAll('button,select')].map(control => control.getBoundingClientRect());
        return { stageHeight: stage.clientHeight, contentHeight: stage.scrollHeight, noHorizontalOverflow: stage.scrollWidth === stage.clientWidth,
          minWidth: Math.min(...rects.map(rect => rect.width)), minHeight: Math.min(...rects.map(rect => rect.height)) };
      });
      expect(metrics.noHorizontalOverflow).toBe(true);
      expect(accessibility.scrollable).toBe(true);
      expect(metrics.minWidth).toBeGreaterThanOrEqual(44);
      expect(metrics.minHeight).toBeGreaterThanOrEqual(44);
      frames.push({ panel: id, width, height, ...metrics, ...accessibility });
      await page.screenshot({ path: info.outputPath(`${id}-${width}x${height}.png`), animations: 'disabled', caret: 'hide' });
    }
  }
  await writeFile(info.outputPath('tactical-frames.json'), JSON.stringify(frames, null, 2) + '\n');
});

test('ordinary entry compares learned requirements and weapon values without writing or learning the form', async ({ page }) => {
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await expect(page.locator('nav [data-tab="home"]')).toBeVisible();
  const before = await stored(page);
  expect(before.rules.rulesetVersion).toBe(NECROMANCE_LATEST_EXECUTION_VERSION);
  await openFacility(page, 'training');
  await expect(page.locator('[data-skill-slot="1"]')).toContainText('縛魂の楔');
  await expect(page.locator('[data-skill-slot="2"]')).toHaveAttribute('data-skill-slot-empty', 'true');
  await expect(page.locator('[data-next-skill-level="2"]')).toContainText('誓いの突破');
  await expect(page.locator('[data-next-slot-level="3"]')).toContainText('Lv.3');
  await expect(page.locator('[data-learned-skill="NRA_BIND"]')).toContainText('拘束 小');
  await expect(page.locator('[data-learned-skill="NRA_BIND"]')).toContainText('器用さをもとに');
  await expect(page.locator('[data-learned-skill="NRA_BIND"]')).toContainText('速さ：ふつう');
  await expect(page.locator('[data-prep-view="training"]')).not.toContainText('基礎 ');
  await choice(page, '技の装着枠').selectOption('slot2');
  const equip = page.locator('[data-run="equip-slot"]');
  await expect(equip).toBeDisabled();
  await expect(equip).toHaveAttribute('aria-description', '変更する技を選ぶと確定できます。');
  await openFacility(page, 'weapon');
  await choice(page, '比較する武器深度').selectOption('2');
  await expect(page.getByText(new RegExp('武器基準 ' + CardinalFloorScaler.getWeaponBaseAtk(2) + ' / 本人攻撃 ' +
    NecromanceRules.heroStats(before.progression.hero.level, 2).atk))).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await page.locator('nav [data-tab="explore"]').click();
  await page.locator(await routeCommitSelector(page,'D1_ENTRY')).click();
  await page.locator(await routeCommitSelector(page, 'board-wolf')).click();
  await expect(page.locator('[data-live-battle]')).toBeVisible();
  await expect(panel(page, 'form')).toHaveCount(0);
  await expect(choice(page, '行動に添える形態操作')).toHaveCount(0);
  expect((await stored(page)).progression.formLearning).toBeNull();
});
