import { expect, test } from '@playwright/test';
import { NECROMANCE_LATEST_EXECUTION_VERSION } from '@necromance/cardinal-engine';
import {
  actorStats,
  applyNecromanceCommand,
  createNecromanceGame,
  encodeNecromanceSave,
  getNecromanceOpeningBoard,
  projectNecromanceResults,
} from '@necromance/core-runtime';
import type { NecromanceBattleResult, NecromanceResults, NecromanceSave, Operation } from '@necromance/core-runtime';
import { openingView, projectExpeditionStakes } from '../src/necromance/OpeningView.js';
import { openingDistrictBoard, renderReturnStakesHtml } from '../src/necromance/components/OpeningDistrictBoard.js';
import { raw, restoreRecord, state, tab } from './cycle-test-driver.js';

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.C_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'C_TEST',
    actionSeq: seq,
    commandId: 'C_TEST_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function departedCollapsedRoadSave(): NecromanceSave {
  let save = createNecromanceGame({
    worldId: 'TASK_C_TEST',
    seed: 42,
    rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION,
  });
  save = applyOp(save, { kind: 'OPENING_DISMISS_PROLOGUE' });
  save = applyOp(save, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  return save;
}

function winGateWolfAndContinue(save: NecromanceSave): NecromanceSave {
  let s = applyOp(save, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  for (let i = 0; i < 1200 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
    if (s.combat.phase === 'AUTO_PENDING') {
      s = applyOp(s, { kind: 'ADVANCE' });
    } else {
      const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
      s = applyOp(s, {
        kind: 'ACT_TACTICAL',
        abilityId: 'NRA_HERO_ATTACK',
        targetId: enemy.id,
        directive: null,
        policyChanges: {},
      });
    }
  }
  expect(s.combat?.outcome).toBe('VICTORY');
  for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
    s = applyOp(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  }
  return s;
}

function injectDeployedUndead(
  save: NecromanceSave,
  id: string,
  speciesId: string,
  name: string,
  opts?: { hpRatio?: number; dispersed?: boolean },
): NecromanceSave {
  const next = structuredClone(save);
  next.actors.undeadById[id] = {
    individualId: id,
    coreId: id + '_core',
    name,
    origin: {
      kind: 'ECOLOGICAL_MONSTER',
      speciesId,
      encounterId: 'ENC_TEST',
      bodyId: 'BODY_TEST',
      opportunityId: 'OPP_TEST',
      victoryResultId: 'RES_TEST',
    },
    growth: { level: 1, xp: 0 },
    policy: 'ASSAULT',
    favorite: false,
    dispersedExpeditionId: opts?.dispersed ? next.expedition.id : null,
    tactics: [],
  } as NecromanceSave['actors']['undeadById'][string];
  if (!next.ownership.ownedIds.includes(id)) next.ownership.ownedIds.push(id);
  if (!next.ownership.deployedIds.includes(id)) next.ownership.deployedIds.push(id);
  const stats = actorStats(next, id);
  const hp = opts?.dispersed ? 0 : Math.max(1, Math.floor(stats.maxHp * (opts?.hpRatio ?? 1)));
  next.inventory.resourcesByOwner[id] = { hp, sp: stats.maxSp };
  return next;
}

test('Task C: separates confirmed gains and pending awakening points, hiding pending card when absent', () => {
  const afterWin = winGateWolfAndContinue(departedCollapsedRoadSave());
  const baseResults = projectNecromanceResults(afterWin);
  const stakesBeforeUnlock = projectExpeditionStakes(afterWin, baseResults);

  expect(stakesBeforeUnlock.confirmed.xp).toBeGreaterThan(0);
  expect(stakesBeforeUnlock.pendingAwakening.unlocked).toBe(false);
  expect(stakesBeforeUnlock.pendingAwakening.units).toHaveLength(0);

  // Before awakening unlock: confirmed card shown, pending card hidden
  const htmlBeforeUnlock = openingView(afterWin, 'explore', {}, '', baseResults).html;
  expect(htmlBeforeUnlock).toContain('data-expedition-confirmed');
  expect(htmlBeforeUnlock).toContain(`XP +${stakesBeforeUnlock.confirmed.xp}`);
  expect(htmlBeforeUnlock).toContain(`Col +${stakesBeforeUnlock.confirmed.col}`);
  expect(htmlBeforeUnlock).toContain(`装備 ${stakesBeforeUnlock.confirmed.equipmentCount}点`);
  expect(htmlBeforeUnlock).toContain('敗北でも保持');
  expect(htmlBeforeUnlock).not.toContain('data-expedition-pending');

  // Unlocked but 0 pending points: pending card still hidden
  let withAllies = injectDeployedUndead(afterWin, 'U_WOLF', 'NRS_WOLF', '狼の死霊');
  withAllies = injectDeployedUndead(withAllies, 'U_SKEL', 'NRS_SKELETON', '骸骨の死霊');
  withAllies.progression.awakening = {
    free: false,
    units: { U_WOLF: { points: 3, awakened: false }, U_SKEL: { points: 1, awakened: false } },
    bosses: [],
    ledger: [],
    pending: [],
  };
  const htmlNoPending = openingView(withAllies, 'explore', {}, '', baseResults).html;
  expect(htmlNoPending).toContain('data-expedition-confirmed');
  expect(htmlNoPending).not.toContain('data-expedition-pending');

  // Already awakened unit with residual pending entry: pending card hidden
  const alreadyAwakened = structuredClone(withAllies);
  alreadyAwakened.progression.awakening!.units.U_WOLF = { points: 0, awakened: true };
  alreadyAwakened.progression.awakening!.pending = [{ rewardId: 'RW_1', id: 'U_WOLF', points: 2 }];
  expect(openingView(alreadyAwakened, 'explore', {}, '', baseResults).html).not.toContain('data-expedition-pending');

  // 1 unit with pending points: separate confirmed and pending cards shown
  const onePending = structuredClone(withAllies);
  onePending.progression.awakening!.pending = [{ rewardId: 'RW_1', id: 'U_WOLF', points: 2 }];
  const htmlOnePending = openingView(onePending, 'explore', {}, '', baseResults).html;
  expect(htmlOnePending).toContain('data-expedition-confirmed');
  expect(htmlOnePending).toContain('data-expedition-pending');
  expect(htmlOnePending).toContain('狼の死霊 +2pt（3→5/8pt）');
  expect(htmlOnePending).toContain('帰還で確定／敗北・撤退で消失');

  // Multiple units with pending points: compact "他1体" in footer, full list in details & return modal
  const multiPending = structuredClone(withAllies);
  multiPending.progression.awakening!.pending = [
    { rewardId: 'RW_1', id: 'U_WOLF', points: 2 },
    { rewardId: 'RW_1', id: 'U_SKEL', points: 1 },
  ];
  const multiStakes = projectExpeditionStakes(multiPending, baseResults);
  expect(multiStakes.pendingAwakening.totalPoints).toBe(3);
  expect(multiStakes.pendingAwakening.units).toHaveLength(2);
  const htmlMulti = openingView(multiPending, 'explore', {}, '', baseResults).html;
  expect(htmlMulti).toContain('狼の死霊 +2pt 他1体（計+3pt）');
  expect(htmlMulti).toContain('data-expedition-pending-detail');
  expect(htmlMulti).toContain('骸骨の死霊 +1pt（現在 1 → 帰還後 2 / 8pt）');

  // Return modal stakes HTML keeps confirmed and pending separate with full breakdown
  const returnHtml = renderReturnStakesHtml(multiStakes);
  expect(returnHtml).toContain('data-return-confirmed');
  expect(returnHtml).toContain('data-return-pending');
  expect(returnHtml).toContain('狼の死霊 +2pt（3→5/8pt）');
  expect(returnHtml).toContain('骸骨の死霊 +1pt（1→2/8pt）');

  // Auto-dismantled equipment is distinguished from acquired equipment using real equipment template
  const templateItem = afterWin.inventory.equipment!.items[0];
  expect(templateItem).toBeDefined();
  const withDropsResults: NecromanceResults = structuredClone(baseResults);
  const journey = withDropsResults.journeys.find(j => j.status === 'IN_PROGRESS')!;
  const makeDrop = (id: string, autoDismantled: boolean): NecromanceBattleResult['drops'][number] => ({
    item: { ...structuredClone(templateItem), id },
    autoDismantled,
    colGained: autoDismantled ? 10 : 0,
    remnantsGained: autoDismantled ? 1 : 0,
  });
  journey.battles[0].drops = [makeDrop('EQ_1', false), makeDrop('EQ_2', true)];
  const dropStakes = projectExpeditionStakes(onePending, withDropsResults);
  expect(dropStakes.confirmed.equipmentCount).toBe(1);
  expect(dropStakes.confirmed.autoDismantledCount).toBe(1);
  const htmlWithDrops = openingView(onePending, 'explore', {}, '', withDropsResults).html;
  expect(htmlWithDrops).toContain('装備 1点');
  expect(htmlWithDrops).toContain('自動分解 1点');
});

test('Task C: 1-row vitals bar shows hero HP/SP and deployed undead status summary above the map', () => {
  const base = departedCollapsedRoadSave();
  const htmlSolo = openingView(base, 'explore', {}, '').html;
  expect(htmlSolo).toContain('data-district-vitals');
  expect(htmlSolo).toContain('data-district-hero-hp=');
  expect(htmlSolo).toContain('data-district-hero-sp=');
  expect(htmlSolo).toContain('data-district-ally-summary>死霊 0体');
  expect(htmlSolo.indexOf('data-district-vitals')).toBeLessThan(htmlSolo.indexOf('data-hex-viewport'));

  const healthy = injectDeployedUndead(
    injectDeployedUndead(base, 'U_1', 'NRS_WOLF', '狼A', { hpRatio: 1 }),
    'U_2', 'NRS_SKELETON', '骸骨B', { hpRatio: 1 },
  );
  expect(openingView(healthy, 'explore', {}, '').html).toContain('死霊 2/2 健在');

  const wounded = injectDeployedUndead(
    injectDeployedUndead(base, 'U_1', 'NRS_WOLF', '狼A', { hpRatio: 0.4 }),
    'U_2', 'NRS_SKELETON', '骸骨B', { hpRatio: 1 },
  );
  expect(openingView(wounded, 'explore', {}, '').html).toContain('死霊 2/2 負傷1');

  const dispersed = injectDeployedUndead(
    injectDeployedUndead(base, 'U_1', 'NRS_WOLF', '狼A', { dispersed: true }),
    'U_2', 'NRS_SKELETON', '骸骨B', { hpRatio: 1 },
  );
  expect(openingView(dispersed, 'explore', {}, '').html).toContain('死霊 1/2 離散1');
});

test('Task C: selected tile displays legal route kind, prioritizes lock reason, and does not fabricate unexplored details', () => {
  const save = departedCollapsedRoadSave();
  const board = getNecromanceOpeningBoard(save, undefined, 'wolf')!;
  const wolfTile = board.tiles.find(t => t.id === 'wolf')!;

  // Unexplored main road without requiredBattle or branchPurpose does not leak enemy details
  const unexploredBoard = {
    ...board,
    next: ['refuge'],
    stepPreview: {
      kind: 'BATTLE' as const,
      hint: undefined,
      enemyName: '未公開の魔物',
      elite: false,
      requiredBattle: false,
      uncollectedClue: false,
      supply: undefined,
    },
    tiles: board.tiles.map(t => t.id === 'refuge' ? { ...t, status: 'open' as const, kind: 'UNKNOWN' as const, explored: false } : t),
  };
  const unexploredHtml = openingDistrictBoard(unexploredBoard, '', false, undefined, undefined, 'refuge');
  expect(unexploredHtml).toContain('data-district-route-tag="main-unexplored"');
  expect(unexploredHtml).toContain('本道へ進む（未踏）');
  expect(unexploredHtml).not.toContain('未公開の魔物');

  // Elite detour (revealed)
  const eliteBoard = {
    ...board,
    next: ['wolf'],
    tiles: board.tiles.map(t => t.id === 'wolf'
      ? { ...wolfTile, kind: 'BATTLE' as const, explored: false, request: true, requestKind: 'ELITE' as const, pickupItem: 'REMNANT' as const }
      : t),
  };
  const eliteHtml = openingDistrictBoard(eliteBoard, '', false, undefined, undefined, 'wolf');
  expect(eliteHtml).toContain('data-district-route-tag="elite-detour"');
  expect(eliteHtml).toContain('強敵へ寄り道（任意・戦闘あり）');
  expect(eliteHtml).toContain('報酬種別: 研究残滓');

  // Explored safe point
  const refugeBoard = {
    ...board,
    next: ['refuge'],
    tiles: board.tiles.map(t => t.id === 'refuge' ? { ...t, status: 'open' as const, kind: 'REFUGE' as const, explored: true } : t),
  };
  const refugeHtml = openingDistrictBoard(refugeBoard, '', false, undefined, undefined, 'refuge');
  expect(refugeHtml).toContain('data-district-route-tag="safe"');
  expect(refugeHtml).toContain('安全点へ戻る（踏破済み）');

  // Locked adjacent non-boss tile prioritizes lock reason and hides confirm button
  const lockedBoard = {
    ...board,
    next: [],
    tiles: board.tiles.map(t => t.id === 'wolf' ? { ...wolfTile, status: 'future' as const, locked: true } : t),
  };
  const lockedHtml = openingDistrictBoard(lockedBoard, '', false, undefined, undefined, 'wolf');
  expect(lockedHtml).toContain('data-district-route-tag="locked"');
  expect(lockedHtml).toContain('施錠中（裏口の鍵が必要）');
  expect(lockedHtml).not.toContain('data-district-confirm="board-wolf"');

  // EXIT tile offers both return and continue on the same card surface without forcing a modal
  const exitBoard = {
    ...board,
    next: ['exit'],
    stepPreview: {
      kind: 'EXIT' as const,
      hint: undefined,
      enemyName: undefined,
      elite: false,
      requiredBattle: false,
      uncollectedClue: false,
      supply: undefined,
    },
    tiles: board.tiles.map(t => t.id === 'exit' ? { ...t, status: 'open' as const, kind: 'EXIT' as const, explored: true } : t),
  };
  const exitHtml = openingDistrictBoard(exitBoard, '', false, undefined, undefined, 'exit');
  expect(exitHtml).toContain('data-district-route-tag="exit"');
  expect(exitHtml).toContain('帰還して立て直す');
  expect(exitHtml).toContain('探索を続ける');
  expect(exitHtml).toContain('data-district-confirm="board-exit"');
});

test('Task C: blocked return preserves existing reason and disables return decision on board', () => {
  const paused = applyOp(departedCollapsedRoadSave(), { kind: 'WORLD_SET_PAUSE', paused: true });
  const html = openingView(paused, 'explore', {}, '').html;
  expect(html).not.toContain('data-return-decision="return"');
  expect(html).toContain('冒険を中断中');
});

for (const [width, height] of [[320, 568], [390, 844]] as const) {
  test(`Task C browser layout & return decision at ${width}x${height} (reduced motion)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });

    // Browser save must be replay-legal; pending-awakening separation with
    // injected units is covered by the unit tests above.
    const prepared = winGateWolfAndContinue(departedCollapsedRoadSave());

    await page.goto('/necromance-opening.html');
    await restoreRecord(page, { current: encodeNecromanceSave(prepared), generation: 1, backups: [], archives: [] });
    await page.reload();
    await expect(tab(page, 'explore')).toBeVisible();
    await tab(page, 'explore').click();

    const board = page.locator('[data-district-fixed]');
    await expect(board).toBeVisible();
    await expect(board.locator('[data-district-vitals]')).toBeVisible();
    await expect(board.locator('[data-expedition-confirmed]')).toBeVisible();
    await expect(board.locator('[data-expedition-pending]')).toHaveCount(0);

    // Vitals strip sits above the scrollable map viewport; no outer stage/root overflow
    const geometry = await board.evaluate(el => {
      const vitals = el.querySelector<HTMLElement>('[data-district-vitals]')!.getBoundingClientRect();
      const viewport = el.querySelector<HTMLElement>('[data-hex-viewport]')!.getBoundingClientRect();
      const stage = el.closest<HTMLElement>('[data-opening-stage]')!;
      const root = document.querySelector<HTMLElement>('#nb-opening')!;
      const returnBtn = el.querySelector<HTMLElement>('[data-return-decision="return"]')!.getBoundingClientRect();
      const moreBtn = el.querySelector<HTMLElement>('[data-district-more] > summary')!.getBoundingClientRect();
      return {
        vitalsBottom: vitals.bottom,
        viewportTop: viewport.top,
        stageHeight: stage.clientHeight,
        stageContent: stage.scrollHeight,
        stageScroll: stage.scrollTop,
        rootHeight: root.clientHeight,
        rootContent: root.scrollHeight,
        returnBtnHeight: returnBtn.height,
        moreBtnHeight: moreBtn.height,
      };
    });
    expect(geometry.vitalsBottom).toBeLessThanOrEqual(geometry.viewportTop + 2);
    expect(geometry.stageContent).toBeLessThanOrEqual(geometry.stageHeight + 1);
    expect(geometry.rootContent).toBeLessThanOrEqual(geometry.rootHeight + 1);
    expect(geometry.stageScroll).toBe(0);
    expect(geometry.returnBtnHeight).toBeGreaterThanOrEqual(44);
    expect(geometry.moreBtnHeight).toBeGreaterThanOrEqual(44);

    // Same-surface return choice opens existing confirmation modal with confirmed & pending meaning
    const beforeModal = await raw(page);
    await board.locator('[data-return-decision="return"]').click();
    const dialog = page.getByRole('dialog', { name: '拠点に帰還しますか？' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-return-confirmed]')).toContainText('確定済み（敗北・撤退でも保持）');
    const continueBtn = dialog.getByRole('button', { name: '探索を続ける', exact: true });
    const confirmReturnBtn = dialog.getByRole('button', { name: '帰還して立て直す', exact: true });
    await expect(continueBtn).toBeVisible();
    await expect(confirmReturnBtn).toBeVisible();
    expect((await continueBtn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await confirmReturnBtn.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    // Continue exploration closes modal without mutating save
    await continueBtn.click();
    await expect(dialog).toHaveCount(0);
    expect(await raw(page)).toBe(beforeModal);

    // Re-open and confirm return through the existing settlement flow
    await board.locator('[data-return-decision="return"]').click();
    await page.locator('[data-confirm-route="return"]').click();
    await expect(page.getByRole('region', { name: '冒険の成果' })).toBeVisible();
  });
}

test('Task C browser: paused exploration keeps existing block reason in return modal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const paused = applyOp(departedCollapsedRoadSave(), { kind: 'WORLD_SET_PAUSE', paused: true });
  await page.goto('/necromance-opening.html');
  await restoreRecord(page, { current: encodeNecromanceSave(paused), generation: 1, backups: [], archives: [] });
  await page.reload();
  await expect(tab(page, 'explore')).toBeVisible();
  await tab(page, 'explore').click();

  await page.locator('[data-route-detail="return"]').click();
  const dialog = page.getByRole('dialog', { name: '拠点に帰還しますか？' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('「中断中」から冒険を再開してください。');
  await expect(dialog.locator('[data-confirm-route="return"]')).toHaveCount(0);
});
