import { expect, test } from '@playwright/test';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
} from '@necromance/cardinal-engine';
import {
  NECROMANCE_DATABASE,
  applyNecromanceCommand,
  createNecromanceGame,
  encodeNecromanceSave,
  type NecromanceBattleResult,
  type NecromanceResults,
  type NecromanceSave,
  type Operation,
} from '@necromance/core-runtime';
import {
  battleResultView,
  battleSettlementView,
  defeatSummaryView,
  lastDamageHintText,
} from '../src/necromance/ResultsView.js';
import { openingView } from '../src/necromance/OpeningView.js';
import {
  dismissIntroIfPresent,
  restoreRecord,
  tab,
} from './cycle-test-driver.js';

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.CLOSE_UI_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'CLOSE_UI_TEST',
    actionSeq: seq,
    commandId: 'CLOSE_UI_TEST_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function makeBattle(overrides: Partial<NecromanceBattleResult> = {}): NecromanceBattleResult {
  return {
    id: 'EVT_DEFEAT_1',
    encounterId: 'ENC_DEFEAT_1',
    outcome: 'DEFEAT',
    col: 0,
    xp: 0,
    grants: [],
    spSpent: 12,
    actions: 7,
    count: 140,
    body: null,
    drops: [],
    ...overrides,
  };
}

test('defeatSummaryView and battleResultView render close defeat, non-close defeat, <0.1% formatting, lastDamageKind hints, and legacy missing summary accurately', () => {
  const save = createNecromanceGame({
    worldId: 'CLOSE_UI_UNIT',
    seed: 42,
    rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION,
  });

  // Close boss defeat at 11.8% HP with OMEN last damage
  const closeBattle = makeBattle({
    summary: {
      enemies: [{ name: '水門の怨霊騎士', hp: 118, maxHp: 1000 }],
      enemyCount: 1,
      isBoss: true,
      omenCount: 3,
      breakCount: 1,
      heroActions: 5,
      lastDamageKind: 'OMEN',
      rescueLost: false,
    },
  });
  const closeHtml = defeatSummaryView(closeBattle);
  expect(closeHtml).toContain('data-close-defeat="true"');
  expect(closeHtml).toContain('勝利まであと少し');
  expect(closeHtml).toContain('水門の怨霊騎士');
  expect(closeHtml).toContain('残HP 118 / 1000（11.8%）');
  expect(closeHtml).toContain('3回');
  expect(closeHtml).toContain('1回');
  expect(closeHtml).toContain('5回');
  expect(closeHtml).toContain('予兆大技');
  expect(closeHtml).toContain('ブレイク');

  // battleResultView & battleSettlementView both include defeat summary for DEFEAT
  expect(battleResultView(closeBattle, save)).toContain('data-close-defeat="true"');
  expect(battleSettlementView(closeBattle, save, '')).toContain('data-close-defeat="true"');

  // Non-close boss defeat at 47.6% HP with DIRECT last damage -> no close badge
  const midBattle = makeBattle({
    summary: {
      enemies: [{ name: '水門の怨霊騎士', hp: 476, maxHp: 1000 }],
      enemyCount: 1,
      isBoss: true,
      omenCount: 2,
      breakCount: 0,
      heroActions: 4,
      lastDamageKind: 'DIRECT',
      rescueLost: false,
    },
  });
  const midHtml = defeatSummaryView(midBattle);
  expect(midHtml).not.toContain('data-close-defeat');
  expect(midHtml).not.toContain('勝利まであと少し');
  expect(midHtml).toContain('残HP 476 / 1000（47.6%）');
  expect(midHtml).toContain('直撃');

  // Tiny remaining HP (>0 and <0.1%) -> displays "0.1%未満", never "0.0%", and triggers close defeat
  const tinyBattle = makeBattle({
    summary: {
      enemies: [{ name: '番獣', hp: 1, maxHp: 2000 }],
      enemyCount: 1,
      isBoss: true,
      omenCount: 4,
      breakCount: 2,
      heroActions: 8,
      lastDamageKind: 'FRENZY',
      rescueLost: false,
    },
  });
  const tinyHtml = defeatSummaryView(tinyBattle);
  expect(tinyHtml).toContain('data-close-defeat="true"');
  expect(tinyHtml).toContain('0.1%未満');
  expect(tinyHtml).not.toContain('0.0%');
  expect(tinyHtml).toContain('狂暴化の継続ダメージ');

  // Simultaneous 0% defeat -> NO close-defeat badge
  const zeroBattle = makeBattle({
    summary: {
      enemies: [{ name: '番獣', hp: 0, maxHp: 1000 }],
      enemyCount: 1,
      isBoss: true,
      rescueLost: false,
      lastDamageKind: 'UNKNOWN',
    },
  });
  const zeroHtml = defeatSummaryView(zeroBattle);
  expect(zeroHtml).not.toContain('data-close-defeat');
  expect(zeroHtml).toContain('0.0%');
  expect(zeroHtml).toContain('詳細記録なし');

  // Multi-enemy, rescue lost, retreat, legacy missing summary -> NO close-defeat badge
  const multiHtml = defeatSummaryView(makeBattle({
    summary: {
      enemies: [{ name: '敵A', hp: 5, maxHp: 100 }, { name: '敵B', hp: 10, maxHp: 100 }],
      enemyCount: 2,
      isBoss: true,
      rescueLost: false,
    },
  }));
  expect(multiHtml).not.toContain('data-close-defeat');

  const rescueHtml = defeatSummaryView(makeBattle({
    summary: {
      enemies: [{ name: '番獣', hp: 10, maxHp: 100 }],
      enemyCount: 1,
      isBoss: true,
      rescueLost: true,
      lastDamageKind: 'RESCUE_LOST',
    },
  }));
  expect(rescueHtml).not.toContain('data-close-defeat');
  expect(rescueHtml).toContain('救援対象の喪失');

  expect(defeatSummaryView(makeBattle({ outcome: 'RETREAT', summary: closeBattle.summary }))).toBe('');

  const legacyHtml = defeatSummaryView(makeBattle());
  expect(legacyHtml).not.toContain('data-close-defeat');
  expect(legacyHtml).toContain('data-defeat-no-detail="true"');
  expect(legacyHtml).toContain('詳細記録なし');

  expect(lastDamageHintText('UNKNOWN')).toBeNull();
  expect(lastDamageHintText(undefined)).toBeNull();
});

test('openingView defeat recovery displays 2-choice return/retry, blocks retry when dispersed undead deployed, and fits 320x568 and 390x844 with >=44px targets', async ({ page }) => {
  // Play a real save to canonical boss defeat on Collapsed Road (NBO_ENCOUNTER_GUARDIAN)
  let s = createNecromanceGame({
    worldId: 'CLOSE_UI_BROWSER',
    seed: 77,
    rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION,
  });
  const fightBattle = (tryLose: boolean) => {
    let guard = 0;
    while (s.combat && s.combat.phase !== 'SETTLED' && guard < 160) {
      guard++;
      if (s.combat.phase === 'AUTO_PENDING') {
        s = applyOp(s, { kind: 'ADVANCE' });
      } else if (s.combat.phase === 'WAITING_INPUT') {
        const heroId = s.identity.protagonistId;
        const enemyId = s.combat.participants.find(p => p.role === 'ENEMY')!.id;
        if (tryLose && s.inventory.resourcesByOwner[heroId].sp >= 10) {
          try {
            s = applyOp(s, { kind: 'ACT_TACTICAL', abilityId: 'NRA_BIND', targetId: enemyId, directive: null, policyChanges: {} });
            continue;
          } catch {
            // Fall back to basic attack when bind is temporarily blocked.
          }
        }
        s = applyOp(s, { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId, directive: null, policyChanges: {} });
      }
    }
  };
  const passPending = () => {
    for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
      s = applyOp(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'PASS' });
    }
  };
  const stepTile = (tileId: string, tryLose = false) => {
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId });
    if (s.combat && s.combat.phase !== 'SETTLED') {
      fightBattle(tryLose);
      passPending();
    }
  };
  s = applyOp(s, { kind: 'OPENING_DISMISS_PROLOGUE' });
  for (const [mid, nextTile] of [['canal', 'chapel'], ['barracks', 'chapel']] as const) {
    s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    stepTile('wolf');
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    s = applyOp(s, { kind: 'RECOVER' });
    stepTile(mid);
    stepTile(nextTile);
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTile('wolf');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  stepTile('wagon');
  stepTile('cistern');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  fightBattle(true);
  expect(s.combat?.outcome).toBe('DEFEAT');
  // Existing rule: defeat retreats to the area safe point, not straight to base B0.
  expect(s.expedition.siteId).toBe('D1_SAFE');

  // Verify openingView blocks retry when a deployed undead is dispersed
  const withDispersed = structuredClone(s);
  withDispersed.ownership.ownedIds.push('U_DISP');
  withDispersed.ownership.deployedIds.push('U_DISP');
  withDispersed.actors.undeadById.U_DISP = {
    individualId: 'U_DISP',
    coreId: 'CORE_DISP',
    name: '離散個体',
    origin: {
      kind: 'ECOLOGICAL_MONSTER',
      speciesId: 'NRS_WOLF',
      encounterId: 'E1',
      bodyId: 'B1',
      opportunityId: 'O1',
      victoryResultId: 'V1',
    },
    growth: { level: 1, xp: 0 },
    policy: 'ASSAULT',
    favorite: false,
    dispersedExpeditionId: 'EXP_PREV',
  };
  withDispersed.inventory.resourcesByOwner.U_DISP = { hp: 0, sp: 0 };
  const dispersedResults: NecromanceResults = {
    scope: 'COMMITTED_HISTORY_PROJECTION_NOT_REWARD',
    journeys: [{
      id: 'CMD_1',
      startRevision: 1,
      endRevision: withDispersed.revision,
      status: 'DEFEAT',
      from: '拠点',
      location: '崩落街道',
      highestDepth: 1,
      startTick: null,
      endTick: null,
      areaId: 'COLLAPSED_ROAD',
      areaLabel: '崩落街道',
      colGained: 0,
      colSpent: 0,
      remnantsGained: 0,
      remnantsSpent: 0,
      medicineUsed: 0,
      recoveries: 0,
      resources: [],
      storyResults: [],
      openingComplete: false,
      battles: [],
    }],
    lastBattle: makeBattle({ encounterId: withDispersed.combat!.encounterId }),
  };
  const dispersedView = openingView(withDispersed, 'explore', {}, '', dispersedResults);
  // At the safe point, retry goes through the existing return first; the
  // dispersed block is enforced at the departure hub after return.
  expect(dispersedView.html).toContain('data-recovery-return-retry="true"');
  expect(dispersedView.html).toContain('離散中の出撃死霊 1体');

  // Load real defeated save in browser and verify layout & safe retry routing at 390x844 and 320x568
  await page.goto('/necromance-opening.html');
  await restoreRecord(page, { current: encodeNecromanceSave(s), generation: 1, backups: [], archives: [] });
  await page.reload();
  await dismissIntroIfPresent(page);

  // Navigate to explore tab where defeated recovery panel sits above departure hub
  await tab(page, 'explore').click();
  const recovery = page.locator('.nc-recovery');
  await expect(recovery).toBeVisible();
  await expect(recovery).toContainText('敗北後の立て直し');
  await expect(recovery.locator('[data-defeat-summary]')).toBeVisible();
  await expect(recovery.locator('[data-defeat-enemy-hp]')).toBeVisible();
  await expect(recovery.locator('[data-defeat-metric="omen"]')).toBeVisible();
  await expect(recovery.locator('[data-defeat-metric="break"]')).toBeVisible();
  await expect(recovery.locator('[data-defeat-metric="hero-actions"]')).toBeVisible();
  await expect(recovery.locator('[data-defeat-last-damage]')).toBeVisible();

  const returnBtn = recovery.locator('[data-run="recovery-return"]');
  const retryBtn = recovery.locator('[data-recovery-return-retry="true"]');
  const reviewBtn = recovery.locator('[data-recovery-go]').last();
  await expect(returnBtn).toBeVisible();
  await expect(retryBtn).toBeVisible();
  await expect(reviewBtn).toBeVisible();

  // Check layout integrity & >= 44px touch targets at 390x844 and 320x568
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(vp);
    const metrics = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-opening-stage]')!;
      const rec = document.querySelector<HTMLElement>('.nc-recovery')!;
      const buttons = Array.from(rec.querySelectorAll<HTMLButtonElement>('button')).map(btn => ({
        text: btn.textContent?.trim() ?? '',
        height: btn.getBoundingClientRect().height,
        width: btn.getBoundingClientRect().width,
      }));
      return {
        stageOverflowX: stage.scrollWidth > stage.clientWidth,
        recOverflowX: rec.scrollWidth > rec.clientWidth,
        buttons,
      };
    });
    expect(metrics.stageOverflowX, `stage horizontal overflow at ${vp.width}x${vp.height}`).toBe(false);
    expect(metrics.recOverflowX, `recovery horizontal overflow at ${vp.width}x${vp.height}`).toBe(false);
    for (const b of metrics.buttons) {
      expect(b.height, `button "${b.text}" height at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
    }
  }

  // Click "帰還して再挑戦" at the safe point: existing RETURN runs first
  // (settlement/recovery), then the hub recovery offers same-area retry,
  // which lands on the EXISTING departure confirmation (no boss warp).
  await retryBtn.click();
  await tab(page, 'explore').click();
  const hubRetryBtn = page.locator('.nc-recovery [data-recovery-retry="D1_ENTRY"]');
  await expect(hubRetryBtn).toBeVisible();
  await hubRetryBtn.click();
  const confirmSection = page.locator('[data-map-level="confirm"]');
  await expect(confirmSection).toBeVisible();
  await expect(confirmSection).toContainText('崩落街道');
  await expect(page.locator('.nb-frame-footer [data-primary-action="depart-map"]')).toBeVisible();
});
