import { expect, test } from '@playwright/test';
import {battleCommandSelector, commit, dismissIntroIfPresent, finish, first, route, routeCommitSelector, openFacility, skipObservedFilms, start, state as saveState} from './cycle-test-driver.js';
import {visibleLayout} from './visible-layout.js';
import type { Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { NECROMANCE_LATEST_EXECUTION_VERSION } from '@necromance/cardinal-engine';
import { actorStats, applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';

import { openingView } from '../src/necromance/OpeningView.js';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';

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
  await skipObservedFilms(page);
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await dismissIntroIfPresent(page);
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
  await page.locator('[data-skill-pick-slot="2"]').click();
  const openConfirm = page.locator('[data-skill-open-confirm="true"]');
  await expect(openConfirm).toBeDisabled();
  await expect(openConfirm).toHaveAttribute('aria-description', '変更する技を選ぶと確定できます。');
  await openFacility(page, 'growth');
  await expect(page.locator('[data-prep-category="weapon"]')).toHaveCount(0);
  const expectedHero = actorStats(before, before.identity.protagonistId);
  await expect(page.locator('[data-hero-growth-stat="maxHp"] [data-current]')).toHaveText(String(expectedHero.maxHp));
  await expect(page.locator('[data-hero-growth-stat="atk"] [data-current]')).toHaveText(String(expectedHero.atk));
  expect(await stored(page)).toEqual(before);
  await page.locator('nav [data-tab="explore"]').click();
  await page.locator(await routeCommitSelector(page,'D1_ENTRY')).click();
  await page.locator(await routeCommitSelector(page, 'board-wolf')).click();
  await expect(page.locator('[data-live-battle]')).toBeVisible();
  await expect(panel(page, 'form')).toHaveCount(0);
  await expect(choice(page, '行動に添える形態操作')).toHaveCount(0);
  expect((await stored(page)).progression.formLearning).toBeNull();
});

test('first undead can be deployed at the refuge and its next tactic is visible', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page, 1);
  await first(page);
  await finish(page);
  const atGate = await saveState(page);
  const body = atGate.ownership.opportunities.find(op => op.choice === null)!;
  await expect(page.locator('[data-binding-chance="10000"]')).toContainText('必ず成功');
  await route(page, body.opportunityId + '_ACQUIRE');
  await expect(page.locator('[data-binding-result]')).toContainText('石垣の陰');
  const refuge = await route(page, 'board-refuge');
  expect(refuge.ownership.deployedIds).toEqual([]);
  await expect(page.locator('[data-opening-refuge]')).toBeVisible();
  await commit(page, '[data-run="refuge-prepare"]');
  const prepared = await saveState(page);
  const [id] = prepared.ownership.deployedIds;
  expect(id).toBeTruthy();
  expect(prepared.inventory.wallet).toEqual(refuge.inventory.wallet);
  const layoutFits = () => page.locator('[data-opening-stage]').evaluate(el => el.scrollWidth <= el.clientWidth);
  await expect(page.locator('[data-district-fixed] p:visible', { hasText: '作戦が解禁されました' }).first()).toBeVisible();
  await expect(page.locator('[data-route-choice="board-barracks"]')).toBeEnabled();
  await page.getByRole('button', { name: '死霊の作戦を選ぶ' }).click();
  const presets = page.locator('[data-opening-presets]');
  await expect(presets.getByRole('button', { name: '積極攻撃' })).toBeDisabled();
  await expect(presets.getByRole('button', { name: 'SP温存' })).toBeEnabled();
  expect(await layoutFits()).toBe(true);
  await commit(page, '[data-run="opening-preset-SAVE_SP"]');
  await expect(presets.getByRole('button', { name: 'SP温存' })).toBeDisabled();
  const toggled = await saveState(page);
  expect(toggled.ownership).toEqual(prepared.ownership);
  expect(toggled.actors.undeadById[id].tactics).toEqual(prepared.actors.undeadById[id].tactics);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await layoutFits()).toBe(true);

  await page.getByRole('button', { name: '探索へ戻る' }).click();
  await route(page, 'board-barracks');
  const forecast = page.locator('[data-undead-forecast]');
  await expect(forecast).toContainText('骨牙の追撃（次の1回分のSPが残る）');
  await page.locator('[data-battle-panel="skills"]').click();
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect(forecast).toBeInViewport();
    await expect(page.locator('.nc-boss-hud [data-resource="HP"]')).toBeInViewport();
    await expect(page.locator('.nc-party-hud [data-resource="HP"]')).toHaveCount(2);
    for (const vitals of await page.locator('.nc-party-hud [data-resource="HP"], .nc-party-hud [data-resource="SP"]').all()) {
      await expect(vitals).toBeInViewport();
    }
    expect(await layoutFits()).toBe(true);
  }
});

test('opening presets project selection for zero, one and three undead and show SP decisions', () => {
  let snapshot = createNecromanceGame({ rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION, seed: 1, worldId: 'PRESET_VIEW' });
  const send = (operation: Parameters<typeof applyNecromanceCommand>[1]['operation']) => {
    const actionSeq = snapshot.revision + 1;
    snapshot = applyNecromanceCommand(snapshot, { operation, actionSeq, producerId: 'PLAYER',
      commandId: 'INPUT_' + actionSeq, expectedRevision: snapshot.revision }).save;
  };
  const empty = openingView(snapshot, 'tactics', {}, '');
  expect(empty.html).toContain('data-tactics-no-undead');
  expect(empty.commands.has('opening-preset-AGGRESSIVE')).toBe(false);
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  for (let turn = 0; turn < 100 && snapshot.combat!.phase !== 'SETTLED'; turn++) {
    const enemy = snapshot.combat!.participants.find(p => p.role === 'ENEMY')!;
    send(snapshot.combat!.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } :
      { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
  }
  expect(snapshot.combat!.outcome).toBe('VICTORY');
  const body = snapshot.ownership.opportunities.at(-1)!;
  const settlement = openingView(snapshot, 'explore', {}, '');
  expect(settlement.html).toContain('data-binding-chance="10000"');
  send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'ACQUIRE' });
  const [id] = snapshot.ownership.ownedIds;
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  const refuge = openingView(snapshot, 'explore', {}, '');
  expect(refuge.commands.get('refuge-prepare')).toEqual({ kind: 'PREPARE_FIRST_UNDEAD', individualId: id });
  send({ kind: 'PREPARE_FIRST_UNDEAD', individualId: id });
  const deployed = openingView(snapshot, 'explore', {}, '作戦が解禁されました');
  expect(deployed.html).toContain('作戦が解禁されました');
  expect(deployed.html).toContain('data-route-choice="board-barracks"');
  expect(deployed.html).not.toContain('data-opening-presets');
  send({ kind: 'SET_OPENING_TACTIC_PRESET', individualId: id, preset: 'SAVE_SP' });
  const one = openingView(snapshot, 'tactics', {}, '');
  expect(one.html.match(/data-tactic-unit=/g)).toHaveLength(1);
  const party = structuredClone(snapshot);
  for (const extra of ['SECOND', 'THIRD']) {
    party.ownership.ownedIds.push(extra);
    party.ownership.deployedIds.push(extra);
    party.actors.undeadById[extra] = { ...structuredClone(party.actors.undeadById[id]), individualId: extra };
    party.inventory.resourcesByOwner[extra] = { ...party.inventory.resourcesByOwner[id] };
  }
  for (const individualId of party.ownership.deployedIds) {
    const view = openingView(party, 'tactics', { tacticUnit: individualId }, '');
    expect(view.html.match(/data-tactic-unit=/g)).toHaveLength(3);
    expect(view.commands.get('opening-preset-AGGRESSIVE')).toEqual({ kind: 'SET_OPENING_TACTIC_PRESET', individualId, preset: 'AGGRESSIVE' });
  }

  send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  const projection = (sp: number) => {
    snapshot.inventory.resourcesByOwner[id].sp = sp;
    return tacticalBattle(snapshot, {}, false, new BattlePlayback(), true).timelineHtml;
  };
  expect(projection(24)).toContain('骨牙の追撃（次の1回分のSPが残る）');
  expect(projection(12)).toContain('通常攻撃（SP温存）');
  expect(projection(11)).toContain('通常攻撃（技のSP不足）');

  // The first wolf was defeated without breaking. The next omen still offers guidance.
  for (let step = 0; step < 30; step++) {
    const battle = snapshot.combat!;
    if (battle.phase === 'WAITING_INPUT' && battle.control!.enemyIntent) break;
    send(battle.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } :
      { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: battle.participants.find(p => p.role === 'ENEMY')!.id });
  }
  const render = () => tacticalBattle(snapshot, {}, false, new BattlePlayback(), true).html;
  expect(render()).toContain('data-guide-bind');
  expect(render()).toContain('楔でゲージを削って止めよう');
  const hero = snapshot.inventory.resourcesByOwner[snapshot.identity.protagonistId];
  const sp = hero.sp;
  hero.sp = 0;
  expect(render()).not.toContain('data-guide-bind');
  hero.sp = sp;
  snapshot.progression.firstBreakSucceeded = true;
  expect(render()).not.toContain('data-guide-bind');
});

test('first omen highlights the optional wedge until a successful break', async ({ page }) => {
  test.setTimeout(90000);
  await start(page, 42);
  await first(page);
  await commit(page, '[data-command="NRA_HERO_ATTACK"]');
  const guide = page.locator('[data-guide-bind]');
  await expect(guide).toBeEnabled();
  await expect(page.locator('.nc-omen-hint')).toHaveText('楔でゲージを削って止めよう');
  await expect(cmd(page, 'NRA_HERO_ATTACK')).toBeEnabled();
  const enemy = (await saveState(page)).combat!.participants.find(p => p.role === 'ENEMY')!;
  await commit(page, await battleCommandSelector(page, 'NRA_BIND', enemy.id));
  await expect.poll(async () => (await saveState(page)).progression.firstBreakSucceeded).toBe(true);
  await page.reload();
  await expect(page.locator('[data-live-battle]')).toBeVisible();
  await expect(guide).toHaveCount(0);
  expect((await stored(page)).progression.firstBreakSucceeded).toBe(true);
});
