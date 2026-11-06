import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { NECROMANCE_BATTLE_PRESENTATION_VERSION, necromanceBattleCues, necromanceSilhouette } from '@necromance/cardinal-engine';
import { decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';

const command = (page: Page, id: string) => page.locator(`[data-command="${id}"]`);
const panel = (page: Page, id: string) => page.locator(`[data-battle-panel="${id}"]`);
const result = (page: Page) => page.locator('[data-cue-id]');
const media = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true });

async function saveOf(page: Page) {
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

test('registered cues keep one recorded damage value and suppress invented effects', () => {
  const input = [
    { eventId: 'miss', kind: 'ACTION_RESOLVED', payload: { actorId: 'hero', targetId: 'enemy', abilityId: 'NRA_HERO_ATTACK', damage: 0, effective: false } },
    { eventId: 'guard', kind: 'ACTION_RESOLVED', payload: { actorId: 'hero', targetId: 'hero', abilityId: 'NRA_HERO_GUARD', effective: true } },
    { eventId: 'hit', kind: 'ACTION_RESOLVED', payload: { actorId: 'enemy', targetId: 'hero', abilityId: 'HEAVY', damage: 37, effective: true } },
    { eventId: 'tick', kind: 'FORM_CHANGED', payload: { before: { kind: 'ACTIVE' }, after: { kind: 'ACTIVE' } } },
    { eventId: 'form', kind: 'FORM_CHANGED', payload: { before: { kind: 'READY' }, after: { kind: 'ACTIVE' } } },
  ];
  const copy = structuredClone(input);
  const cues = necromanceBattleCues(input, 'hero');
  expect(cues.map(cue => cue.kind)).toEqual(['ineffective', 'guard', 'hit', 'form']);
  expect(cues.map(cue => cue.damage)).toEqual([undefined, undefined, 37, undefined]);
  expect(input).toEqual(copy);
  expect(['NRS_WOLF','NRS_SHELL','NRS_WISP'].map(id => necromanceSilhouette('UNDEAD', id))).toEqual(['wolf','shell','wisp']);
  expect(necromanceSilhouette('ENEMY', undefined)).toBe('guardian');
});

test('the normal battle plays only fresh durable events and remains legible without sound and motion', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const counts = { motion: 0, audio: 0, haptics: 0 };
    Object.defineProperty(window, '__mediaCounts', { value: counts });
    Object.defineProperty(navigator, 'vibrate', { value: () => { counts.haptics++; return true; } });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) { counts.motion++; return animate.apply(this, args); };
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { counts.audio++; return create.call(this); };
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = 42; return array; }
      return random(array);
    };
    crypto.randomUUID = () => '4d5b8469-2f9d-43ca-b702-2fb2a5a28e6d';
  });
  const readCounts = () => page.evaluate(() => (window as unknown as {
    __mediaCounts: { motion: number; audio: number; haptics: number }
  }).__mediaCounts);
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await page.locator('nav [data-tab="explore"]').click();
  const go = page.locator('[data-run="explore"]');
  await go.click();
  const route = media(page, '探索の行き先と行動');
  await route.selectOption('D1_ENTRY');
  await go.click();
  await route.selectOption('NBO_ENCOUNTER_FIRST');
  await go.click();
  await expect(page.locator('[data-shape="wolf"][data-art-role="ENEMY"]')).toBeVisible();
  await expect(page.locator('[data-shape="hero"] .art-blade').first()).toBeVisible();
  const phase = page.locator('[data-phase]');
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  const before = await saveOf(page);
  await command(page, 'NRA_HERO_ATTACK').click();
  await expect.poll(async () => (await saveOf(page)).revision).toBeGreaterThan(before.revision);
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await expect(result(page)).toHaveAttribute('data-cue-kind', 'hit');
  const after = await saveOf(page);
  expect(after.receipts.commands[before.receipts.commands.length].operation).toMatchObject({ abilityId: 'NRA_HERO_ATTACK' });
  const eventId = await result(page).getAttribute('data-cue-id');
  const hit = after.events.outbox.find(event => event.eventId === eventId)!;
  expect(hit.kind).toBe('ACTION_RESOLVED');
  await expect(result(page)).toContainText('被害 ' + hit.payload.damage);
  expect(await readCounts()).toEqual({ motion: 0, audio: 0, haptics: 0 });
  await panel(page, 'media').click();
  await media(page, '効果音').selectOption('on');
  await media(page, '振動').selectOption('on');
  await panel(page, 'actions').click();
  expect(await saveOf(page)).toEqual(after);
  expect(await readCounts()).toEqual({ motion: 0, audio: 0, haptics: 0 });
  await command(page, 'NRA_HERO_ATTACK').click();
  await expect.poll(readCounts).toEqual({ motion: 0, audio: 1, haptics: 1 });
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  const checkpoint = await saveOf(page);
  await page.reload();
  await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  expect(await saveOf(page)).toEqual(checkpoint);
  await expect(result(page)).toHaveCount(0);
  expect(await readCounts()).toEqual({ motion: 0, audio: 0, haptics: 0 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await command(page, 'NRA_HERO_DEFEND').click();
  await expect.poll(async () => (await readCounts()).motion).toBeGreaterThan(0);
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  const motionCalls = (await readCounts()).motion;
  await panel(page, 'status').click();
  await panel(page, 'actions').click();
  expect((await readCounts()).motion).toBe(motionCalls);
  await writeFile(info.outputPath('committed-cue.json'), JSON.stringify({
    version: NECROMANCE_BATTLE_PRESENTATION_VERSION, cueEventId: eventId, hit: hit.payload,
    optInAudioCalls: 1, optInVibrationCalls: 1, reducedMotionCalls: 0, replayedCalls: 0, motionCalls
  }, null, 2) + '\n');
});

test('form and rescue scenes retain distinct silhouettes and fit all portrait sizes', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const frames = [];
  for (const scenario of ['rescue', 'demon']) {
    await page.goto('/necromance-tactics.html' + (scenario === 'rescue' ? '?case=rescue' : ''));
    if (scenario === 'demon') await page.getByRole('button', { name: '発動中を開く' }).click();
    const shapes = page.locator('[data-art-actor]');
    await expect(shapes).toHaveCount(scenario === 'rescue' ? 6 : 5);
    if (scenario === 'rescue') {
      await expect(page.getByRole('heading', { name: '救援の検証戦' })).toBeVisible();
      await expect(page.locator('[data-shape="living"][data-art-role="RESCUE"]')).toBeVisible();
      await expect(page.locator('[data-shape="wisp"][data-art-role="ENEMY"]')).toBeVisible();
    } else {
      await expect(page.locator('[data-shape="demon"][data-art-role="PROTAGONIST"]')).toBeVisible();
      await expect(page.locator('[data-art-role="UNDEAD"][data-shape="shell"]')).toHaveCount(3);
      await expect(page.locator('[data-art-role="ENEMY"][data-tell="true"]')).toBeVisible();
      await expect(page.locator('[data-art-role="PROTAGONIST"][data-target="true"]')).toBeVisible();
    }
    for (const [width, height] of [[320, 568], [390, 645], [390, 844], [430, 932]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      const geometry = await page.locator('#nb-opening').evaluate(root => {
        const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
        return { artHeights: [...stage.querySelectorAll('.nb-silhouette')].map(el => el.getBoundingClientRect().height),
          stageWidth: stage.clientWidth, contentWidth: stage.scrollWidth, stageHeight: stage.clientHeight, contentHeight: stage.scrollHeight };
      });
      expect(geometry.artHeights.every(value => value >= 44)).toBe(true);
      expect(geometry.contentWidth).toBe(geometry.stageWidth);
      expect(geometry.contentHeight).toBeLessThanOrEqual(geometry.stageHeight + 1);
      frames.push({ scenario, width, height, ...geometry });
      await page.screenshot({ path: info.outputPath(`${scenario}-${width}x${height}.png`), animations: 'disabled', caret: 'hide' });
    }
  }
  expect(errors).toEqual([]);
  expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  await writeFile(info.outputPath('presentation-frames.json'), JSON.stringify({ frames, pageErrors: errors }, null, 2) + '\n');
});
