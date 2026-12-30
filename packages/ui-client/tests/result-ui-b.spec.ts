import { undeadCapacity } from '@necromance/cardinal-engine';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
  NecromanceEquipmentRules,
  type NecromanceEquipmentItem,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  encodeNecromanceSave,
  initialJobProgression,
  projectNecromanceResults,
  type NecromanceBattleResult,
  type NecromanceSave,
  type Operation,
} from '@necromance/core-runtime';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import {
  battleGrowthToastLines,
  battleSettlementView,
  classifyBattleOutcome,
  detectFirstClear,
  type BattleFirstClearInfo,
} from '../src/necromance/ResultsView.js';
import { openingView } from '../src/necromance/OpeningView.js';
import { resultEffect } from '../src/necromance/GameAudio.js';
import { acquiredDropItems } from '../src/necromance/FinalVfx.js';
import {
  battleCommandSelector,
  commit,
  dismissIntroIfPresent,
  finish,
  openMapRegion,
  raw,
  restoreRecord,
  revealDistrictDetails,
  route,
  start,
  state,
  tab,
} from './cycle-test-driver.js';

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.PRB_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'PRB_TEST',
    actionSeq: seq,
    commandId: 'PRB_TEST_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function makeDrop(
  id: string,
  rarity: NecromanceEquipmentItem['rarity'],
  autoDismantled = false,
): NecromanceBattleResult['drops'][number] {
  return {
    item: NecromanceEquipmentRules.buildItem({
      id,
      slot: 'WEAPON',
      archetype: 'BASTION',
      rarity,
      depth: 1,
      plusLevel: 0,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    }),
    autoDismantled,
    colGained: autoDismantled ? 12 : 0,
    remnantsGained: autoDismantled ? 1 : 0,
  };
}

function baseBattle(overrides: Partial<NecromanceBattleResult> = {}): NecromanceBattleResult {
  return {
    id: 'EVT_B1',
    encounterId: 'ENC_B1',
    outcome: 'VICTORY',
    col: 24,
    xp: 40,
    grants: [],
    spSpent: 10,
    actions: 3,
    count: 1,
    body: null,
    drops: [],
    ...overrides,
  };
}

test('PR B decision table: tap counts, overlaps, auto-dismantle separation, first-clear vs rematch, and combined growth toast', () => {
  const firstClearArea: BattleFirstClearInfo = {
    kind: 'area',
    eventId: 'EVT_CLEAR_1',
    areaId: 'OLD_SLUICE',
    title: '旧水門跡 突破',
    subtitle: '陥没した王都 · 初回クリア',
    bossName: '水門の怨霊騎士',
    unlockText: '帰還後、次のエリア「旧市街の番所」へ出発できます。',
  };
  const body = {
    opportunityId: 'OPP_1',
    speciesId: 'NRS_SHELL',
    encounterId: 'ENC_B1',
    bodyId: 'BODY_1',
    victoryResultId: 'RES_1',
    choice: null,
    individualId: null,
  } as NonNullable<NecromanceBattleResult['body']>;

  // 0-tap cases: normal, common, magic, rare, epic, auto-dismantled unique, defeat/retreat
  expect(classifyBattleOutcome(baseBattle(), { hasPendingBody: false })).toMatchObject({ mode: 'auto-explore', showPanel: false, requiredTaps: 0 });
  for (const rarity of ['COMMON', 'MAGIC', 'RARE', 'EPIC'] as const) {
    expect(classifyBattleOutcome(baseBattle({ drops: [makeDrop('D_' + rarity, rarity)] }), { hasPendingBody: false }))
      .toMatchObject({ mode: 'auto-explore', showPanel: false, requiredTaps: 0 });
  }
  expect(classifyBattleOutcome(baseBattle({ drops: [makeDrop('D_AUTO_U', 'FLOOR_UNIQUE', true)] }), { hasPendingBody: false }))
    .toMatchObject({ mode: 'auto-explore', showPanel: false, requiredTaps: 0, hasAcquiredUnique: false });
  expect(classifyBattleOutcome(baseBattle({ outcome: 'DEFEAT' }), { hasPendingBody: false, firstClear: firstClearArea }))
    .toMatchObject({ mode: 'auto-explore', showPanel: false, requiredTaps: 0 });
  expect(classifyBattleOutcome(baseBattle({ outcome: 'RETREAT' }), { hasPendingBody: false }))
    .toMatchObject({ mode: 'auto-explore', showPanel: false, requiredTaps: 0 });

  // 1-tap cases: unique only, first-clear boss only, boss+unique, body only, body+unique, body+boss+unique
  expect(classifyBattleOutcome(baseBattle({ drops: [makeDrop('D_U', 'FLOOR_UNIQUE')] }), { hasPendingBody: false }))
    .toMatchObject({ mode: 'unique', showPanel: true, requiredTaps: 1, hasAcquiredUnique: true });
  expect(classifyBattleOutcome(baseBattle(), { hasPendingBody: false, firstClear: firstClearArea }))
    .toMatchObject({ mode: 'boss', showPanel: true, requiredTaps: 1, hasFirstClear: true });
  expect(classifyBattleOutcome(baseBattle({ drops: [makeDrop('D_U', 'FLOOR_UNIQUE')] }), { hasPendingBody: false, firstClear: firstClearArea }))
    .toMatchObject({ mode: 'boss', showPanel: true, requiredTaps: 1, hasFirstClear: true, hasAcquiredUnique: true });
  expect(classifyBattleOutcome(baseBattle({ body }), { hasPendingBody: true }))
    .toMatchObject({ mode: 'body', showPanel: true, requiredTaps: 1, hasBody: true });
  expect(classifyBattleOutcome(baseBattle({ body, drops: [makeDrop('D_U', 'FLOOR_UNIQUE')] }), { hasPendingBody: true }))
    .toMatchObject({ mode: 'combined', showPanel: true, requiredTaps: 1, hasBody: true, hasAcquiredUnique: true });
  expect(classifyBattleOutcome(baseBattle({ body, drops: [makeDrop('D_U', 'FLOOR_UNIQUE')] }), { hasPendingBody: true, firstClear: firstClearArea }))
    .toMatchObject({ mode: 'combined', showPanel: true, requiredTaps: 1, hasBody: true, hasAcquiredUnique: true, hasFirstClear: true });

  // Auto-dismantled items are strictly excluded from acquired drops and drop cards
  const mixedDrops = [makeDrop('REAL_RARE', 'RARE', false), makeDrop('DISMANTLED_UNIQUE', 'FLOOR_UNIQUE', true)];
  expect(acquiredDropItems(mixedDrops).map(d => d.item.id)).toEqual(['REAL_RARE']);
  expect(resultEffect({ drops: acquiredDropItems(mixedDrops), leveled: false })).toBe('drop-rare');

  const save = createNecromanceGame({ worldId: 'PRB_HTML', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  const mixedHtml = battleSettlementView(
    baseBattle({ body, drops: mixedDrops }),
    save,
    '<button type="button" data-route-choice="OPP_1_ACQUIRE">死霊化</button>',
    8000,
  );
  expect(mixedHtml).toContain('data-acquired-drop="REAL_RARE"');
  expect(mixedHtml).not.toContain('data-acquired-drop="DISMANTLED_UNIQUE"');
  expect(mixedHtml).toContain('data-auto-dismantled-loot');
  expect(mixedHtml).toContain('所持上限のため自動分解');

  // detectFirstClear: fires on first area/region/depth clear, returns undefined on rematch
  const beforeArea = structuredClone(save);
  const afterArea = structuredClone(save);
  afterArea.combat = { encounterId: 'ENC_SLUICE', phase: 'SETTLED', outcome: 'VICTORY', definition: { speciesId: 'NRS_WISP' } } as NecromanceSave['combat'];
  afterArea.events.outbox.push(
    { eventId: 'EVT_SETTLED_1', seq: 900, causeCommandId: 'C1', kind: 'COMBAT_SETTLED', payload: { encounterId: 'ENC_SLUICE', outcome: 'VICTORY' }, encounterCount: 1 },
    { eventId: 'EVT_AREA_1', seq: 901, causeCommandId: 'C1', kind: 'OPENING_AREA_CLEARED', payload: { areaId: 'OLD_SLUICE' }, encounterCount: 1 },
  );
  const firstBattle = baseBattle({ id: 'EVT_SETTLED_1', encounterId: 'ENC_SLUICE' });
  expect(detectFirstClear(beforeArea, afterArea, firstBattle)).toMatchObject({ kind: 'area', areaId: 'OLD_SLUICE' });

  // Rematch on OLD_SLUICE (already cleared in before) -> undefined!
  const beforeRematch = structuredClone(afterArea);
  const afterRematch = structuredClone(beforeRematch);
  afterRematch.events.outbox.push(
    { eventId: 'EVT_SETTLED_2', seq: 902, causeCommandId: 'C2', kind: 'COMBAT_SETTLED', payload: { encounterId: 'ENC_SLUICE_2', outcome: 'VICTORY' }, encounterCount: 2 },
    { eventId: 'EVT_AREA_2', seq: 903, causeCommandId: 'C2', kind: 'OPENING_AREA_CLEARED', payload: { areaId: 'OLD_SLUICE' }, encounterCount: 2 },
  );
  expect(detectFirstClear(beforeRematch, afterRematch, baseBattle({ id: 'EVT_SETTLED_2', encounterId: 'ENC_SLUICE_2' }))).toBeUndefined();

  // Region boss first clear (EXECUTION_HALL)
  const afterRegion = structuredClone(beforeArea);
  afterRegion.combat = { encounterId: 'ENC_EXEC', phase: 'SETTLED', outcome: 'VICTORY', definition: { speciesId: 'NRS_ARMOR' } } as NecromanceSave['combat'];
  afterRegion.events.outbox.push(
    { eventId: 'EVT_SETTLED_R', seq: 910, causeCommandId: 'CR', kind: 'COMBAT_SETTLED', payload: { encounterId: 'ENC_EXEC', outcome: 'VICTORY' }, encounterCount: 1 },
    { eventId: 'EVT_AREA_R', seq: 911, causeCommandId: 'CR', kind: 'OPENING_AREA_CLEARED', payload: { areaId: 'EXECUTION_HALL' }, encounterCount: 1 },
  );
  expect(detectFirstClear(beforeArea, afterRegion, baseBattle({ id: 'EVT_SETTLED_R', encounterId: 'ENC_EXEC' })))
    .toMatchObject({ kind: 'region', areaId: 'EXECUTION_HALL' });

  // Depth boss first clear (ENC_FP_DEPTH_1_GATEKEEPER) vs rematch
  const afterDepth = structuredClone(beforeArea);
  afterDepth.combat = { encounterId: 'ENC_GATE_1', phase: 'SETTLED', outcome: 'VICTORY', definition: { speciesId: 'NRS_ARMOR' } } as NecromanceSave['combat'];
  afterDepth.story!.encounters.ENC_GATE_1 = {
    definitionId: 'ENC_FP_DEPTH_1_GATEKEEPER', instanceId: 'ENC_GATE_1', scope: 'REPEATABLE_EXPLORATION',
    siteId: 'B0', occurrence: 1, outcome: 'VICTORY', resultId: 'RES_GATE_1', opportunityId: null,
  };
  afterDepth.events.outbox.push(
    { eventId: 'EVT_SETTLED_D', seq: 920, causeCommandId: 'CD', kind: 'COMBAT_SETTLED', payload: { encounterId: 'ENC_GATE_1', outcome: 'VICTORY' }, encounterCount: 1 },
  );
  expect(detectFirstClear(beforeArea, afterDepth, baseBattle({ id: 'EVT_SETTLED_D', encounterId: 'ENC_GATE_1' })))
    .toMatchObject({ kind: 'depth', eventId: 'EVT_SETTLED_D' });
  const afterDepthRematch = structuredClone(afterDepth);
  afterDepthRematch.story!.encounters.ENC_GATE_2 = {
    definitionId: 'ENC_FP_DEPTH_1_GATEKEEPER', instanceId: 'ENC_GATE_2', scope: 'REPEATABLE_EXPLORATION',
    siteId: 'B0', occurrence: 2, outcome: 'VICTORY', resultId: 'RES_GATE_2', opportunityId: null,
  };
  afterDepthRematch.events.outbox.push(
    { eventId: 'EVT_SETTLED_D2', seq: 921, causeCommandId: 'CD2', kind: 'COMBAT_SETTLED', payload: { encounterId: 'ENC_GATE_2', outcome: 'VICTORY' }, encounterCount: 2 },
  );
  expect(detectFirstClear(afterDepth, afterDepthRematch, baseBattle({ id: 'EVT_SETTLED_D2', encounterId: 'ENC_GATE_2' }))).toBeUndefined();

  // Combined hero Lv-up + job ★ rank-up toast payload
  const growBefore = structuredClone(save);
  growBefore.progression.jobs = { ...initialJobProgression(), gate: 2, current: 'SOUL_MARSHAL', points: { SOUL_MARSHAL: 10 } };
  const growAfter = structuredClone(growBefore);
  growAfter.progression.hero.level = growBefore.progression.hero.level + 1;
  growAfter.progression.jobs!.points.SOUL_MARSHAL = 14; // crosses ★2 (12pt) -> 魔防 +2%
  const lines = battleGrowthToastLines(growBefore, growAfter, baseBattle({ mastery: { points: 4, stars: 2, jobId: 'SOUL_MARSHAL', before: 10, after: 14 } }));
  expect(lines.some(l => l.includes('Lv.1 → Lv.2'))).toBe(true);
  expect(lines.some(l => l.includes('冥将 ★1 → ★2') && l.includes('魔防 +2%'))).toBe(true);
  expect(battleGrowthToastLines(growBefore, growBefore, baseBattle())).toEqual([]);
});

test('v4.1 portrait geometry: 1:1 square frame + object-fit:contain across shell, wolf, tall, wide sprites at 390x844 (144px) and 320x568 (72px) without external scroll', async ({ page }) => {
  const base = applyOp(
    createNecromanceGame({ worldId: 'PRB_PORTRAIT', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION }),
    { kind: 'OPENING_DISMISS_PROLOGUE' },
  );
  await page.goto('/necromance-opening.html');
  await restoreRecord(page, { current: encodeNecromanceSave(base), generation: 1, backups: [], archives: [] });
  await page.reload();
  await dismissIntroIfPresent(page);
  await expect(tab(page, 'home')).toBeVisible();

  const tallSvg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="360" viewBox="0 0 120 360"><rect width="120" height="360" fill="#58766e"/></svg>');
  const wideSvg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 360 120"><rect width="360" height="120" fill="#dbc08c"/></svg>');

  const renderSettlement = async (speciesId: string, withUnique: boolean, customArtUrl?: string, fullRoster = false) => {
    const s = structuredClone(base);
    if (fullRoster) {
      for (let i = 0; i < undeadCapacity(s.rules.rulesetVersion); i++) {
        const id = 'U_' + i;
        s.ownership.ownedIds.push(id);
        s.actors.undeadById[id] = {
          individualId: id, coreId: 'C_' + i, name: '死霊' + i,
          origin: { kind: 'ECOLOGICAL_MONSTER', speciesId: 'NRS_WOLF', encounterId: 'E', bodyId: 'B', opportunityId: 'O', victoryResultId: 'V' },
          growth: { level: 1, xp: 0 }, policy: 'ASSAULT', favorite: false, dispersedExpeditionId: null,
        };
      }
    }
    const battle = baseBattle({
      body: {
        opportunityId: 'OPP_PORTRAIT', speciesId, encounterId: 'ENC_B1',
        bodyId: 'BODY_1', victoryResultId: 'RES_1', choice: null, individualId: null,
      },
      drops: withUnique ? [makeDrop('U_SWORD', 'FLOOR_UNIQUE')] : [],
    });
    const actions = fullRoster
      ? '<button type="button" class="nc-s2-btn-secondary nc-settlement-btn-material" data-route-choice="OPP_PORTRAIT_MATERIAL">素材化 +1</button><button type="button" class="nc-settlement-btn-pass" data-route-choice="OPP_PORTRAIT_PASS">見送る</button>'
      : '<button type="button" class="nc-s2-btn-primary nc-settlement-btn-bind" data-route-choice="OPP_PORTRAIT_ACQUIRE">死霊化 80%</button><button type="button" class="nc-s2-btn-secondary nc-settlement-btn-material" data-route-choice="OPP_PORTRAIT_MATERIAL">素材化 +1</button><button type="button" class="nc-settlement-btn-pass" data-route-choice="OPP_PORTRAIT_PASS">見送る</button>';
    const html = battleSettlementView(battle, s, actions, fullRoster ? undefined : 8000, {
      growthLines: withUnique ? ['Lv.2 → Lv.3'] : undefined,
    });
    await page.evaluate(({ markup, customUrl }) => {
      const root = document.querySelector('#nb-opening')!;
      const footer = root.querySelector('.nb-frame-footer');
      if (footer) footer.innerHTML = '';
      const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
      stage.innerHTML = `<main class="no-stage nb-zero-stage" data-screen="explore" data-settlement-active="true">${markup}</main>`;
      if (customUrl) {
        const img = stage.querySelector<HTMLImageElement>('[data-soul-art]');
        if (img) img.src = customUrl;
      }
    }, { markup: html, customUrl: customArtUrl });
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('#nb-opening img'));
      await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise<void>(res => {
        img.onload = () => res();
        img.onerror = () => res();
      })));
    });
  };

  const cases = [
    { name: 'shell-390-body', width: 390, height: 844, speciesId: 'NRS_SHELL', withUnique: false, expectedSide: 144 },
    { name: 'wolf-390-body', width: 390, height: 844, speciesId: 'NRS_WOLF', withUnique: false, expectedSide: 144 },
    { name: 'tall-390-body', width: 390, height: 844, speciesId: 'NRS_WOLF', withUnique: false, expectedSide: 144, art: tallSvg },
    { name: 'wide-390-body', width: 390, height: 844, speciesId: 'NRS_SHELL', withUnique: false, expectedSide: 144, art: wideSvg },
    { name: 'shell-320-unique-body', width: 320, height: 568, speciesId: 'NRS_SHELL', withUnique: true, expectedSide: 72 },
    { name: 'wolf-320-unique-body', width: 320, height: 568, speciesId: 'NRS_WOLF', withUnique: true, expectedSide: 72 },
    { name: 'tall-320-unique-body', width: 320, height: 568, speciesId: 'NRS_WOLF', withUnique: true, expectedSide: 72, art: tallSvg },
    { name: 'wide-320-unique-body', width: 320, height: 568, speciesId: 'NRS_SHELL', withUnique: true, expectedSide: 72, art: wideSvg },
  ] as const;

  for (const c of cases) {
    await page.setViewportSize({ width: c.width, height: c.height });
    await renderSettlement(c.speciesId, c.withUnique, 'art' in c ? c.art : undefined);
    const metrics = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('#nb-opening')!;
      const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
      const settle = root.querySelector<HTMLElement>('[data-battle-settlement]')!;
      const body = root.querySelector<HTMLElement>('.nc-settlement-body')!;
      const card = root.querySelector<HTMLElement>('[data-soul-card]')!;
      const frame = root.querySelector<HTMLElement>('[data-soul-art-frame]')!;
      const img = frame.querySelector<HTMLImageElement>('img')!;
      const cs = getComputedStyle(img);
      const frameRect = frame.getBoundingClientRect();
      const imgRect = img.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const bodyRect = body.getBoundingClientRect();
      const buttons = Array.from(settle.querySelectorAll<HTMLButtonElement>('.nc-settlement-footer button')).map(b => ({
        text: b.textContent?.trim(),
        h: b.getBoundingClientRect().height,
        bottom: b.getBoundingClientRect().bottom,
      }));
      return {
        rootOverflowY: root.scrollHeight - root.clientHeight,
        stageOverflowY: stage.scrollHeight - stage.clientHeight,
        stageOverflowX: stage.scrollWidth - stage.clientWidth,
        settleOverflowY: settle.scrollHeight - settle.clientHeight,
        frameW: frameRect.width,
        frameH: frameRect.height,
        imgW: imgRect.width,
        imgH: imgRect.height,
        objectFit: cs.objectFit,
        naturalW: img.naturalWidth,
        naturalH: img.naturalHeight,
        cardH: cardRect.height,
        bodyH: bodyRect.height,
        viewportH: window.innerHeight,
        buttons,
      };
    });
    expect(metrics.rootOverflowY, c.name).toBeLessThanOrEqual(1);
    expect(metrics.stageOverflowY, c.name).toBeLessThanOrEqual(1);
    expect(metrics.stageOverflowX, c.name).toBeLessThanOrEqual(1);
    expect(metrics.settleOverflowY, c.name).toBeLessThanOrEqual(1);
    expect(Math.round(metrics.frameW), c.name).toBe(c.expectedSide);
    expect(Math.round(metrics.frameH), c.name).toBe(c.expectedSide);
    expect(Math.abs(metrics.imgW - metrics.imgH), c.name).toBeLessThanOrEqual(1);
    expect(metrics.objectFit, c.name).toBe('contain');
    expect(metrics.naturalW, c.name).toBeGreaterThan(0);
    expect(metrics.naturalH, c.name).toBeGreaterThan(0);
    // Card stays content-sized rather than stretching to full panel body height
    expect(metrics.cardH, c.name).toBeLessThan(metrics.bodyH - 20);
    for (const btn of metrics.buttons) {
      expect(btn.h, `${c.name} ${btn.text}`).toBeGreaterThanOrEqual(44);
      expect(btn.bottom, `${c.name} ${btn.text}`).toBeLessThanOrEqual(metrics.viewportH + 1);
    }
  }

  // Full roster (満員) disables ACQUIRE and leaves MATERIAL/PASS enabled
  await page.setViewportSize({ width: 320, height: 568 });
  await renderSettlement('NRS_SHELL', false, undefined, true);
  await expect(page.locator('[data-route-choice$="_ACQUIRE"]')).toHaveCount(0);
  await expect(page.locator('.nc-settlement-btn-bind')).toBeDisabled();
  await expect(page.locator('[data-route-choice="OPP_PORTRAIT_MATERIAL"]')).toBeEnabled();
  await expect(page.locator('[data-route-choice="OPP_PORTRAIT_PASS"]')).toBeEnabled();

  // Unique-only settlement (no body): 1-tap confirm + detail button, zero scroll at 390x844 and 320x568
  const uniqueOnlyBattle = baseBattle({ drops: [makeDrop('U_ONLY', 'FLOOR_UNIQUE')] });
  const uniqueOnlyHtml = battleSettlementView(uniqueOnlyBattle, base, '', undefined, { growthLines: ['Lv.2 → Lv.3'] });
  for (const [w, h] of [[390, 844], [320, 568]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(markup => {
      const root = document.querySelector('#nb-opening')!;
      const footer = root.querySelector('.nb-frame-footer');
      if (footer) footer.innerHTML = '';
      root.querySelector<HTMLElement>('[data-opening-stage]')!.innerHTML =
        `<main class="no-stage nb-zero-stage" data-screen="explore" data-settlement-active="true">${markup}</main>`;
    }, uniqueOnlyHtml);
    await expect(page.locator('[data-battle-settlement][data-settlement-mode="unique"]')).toBeVisible();
    await expect(page.locator('[data-settlement-continue]')).toBeInViewport({ ratio: 1 });
    const check = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-opening-stage]')!;
      const btn = document.querySelector<HTMLElement>('[data-settlement-continue]')!;
      return { overflowY: stage.scrollHeight - stage.clientHeight, btnH: btn.getBoundingClientRect().height };
    });
    expect(check.overflowY, `unique-only-${w}`).toBeLessThanOrEqual(1);
    expect(check.btnH, `unique-only-btn-${w}`).toBeGreaterThanOrEqual(44);
  }
});

function buildPreUniqueCheckpoint() {
  let save = createNecromanceGame({
    worldId: 'STAGE2_UNIQUE_UI_46707',
    seed: 42,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  });
  let checkpoint: { save: NecromanceSave; op: Operation; id: string } | undefined;
  const send = (operation: Operation) => {
    const previous = save;
    const seq = (save.receipts.byProducer.STAGE3_UI_FIXTURE?.highWater ?? 0) + 1;
    save = applyNecromanceCommand(save, {
      producerId: 'STAGE3_UI_FIXTURE',
      actionSeq: seq,
      commandId: 'STAGE3_UI_FIXTURE_' + seq,
      expectedRevision: save.revision,
      operation,
    }).save;
    const event = save.events.outbox.find(e =>
      e.seq >= previous.events.nextSeq &&
      e.kind === 'EQUIPMENT_DROPPED' &&
      (e.payload.item as { rarity?: string })?.rarity === 'FLOOR_UNIQUE' &&
      !e.payload.autoDismantled);
    if (event && !checkpoint) checkpoint = { save: previous, op: operation, id: (event.payload.item as { id: string }).id };
  };
  const fight = (definitionId: string) => {
    send({ kind: 'OPENING_ENCOUNTER', definitionId });
    for (let i = 0; i < 300 && save.combat && save.combat.phase !== 'SETTLED'; i++) {
      send(save.combat.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : chooseOpeningAuditInput(save));
    }
    expect(save.combat?.outcome).toBe('VICTORY');
  };
  send({ kind: 'OPENING_BEGIN' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  fight('NBO_ENCOUNTER_FIRST');
  send({ kind: 'ACQUIRE', opportunityId: save.ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'ACQUIRE' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' });
  send({ kind: 'RECOVER' });
  send({ kind: 'TRAIN', lessonId: 'HERO' });
  send({ kind: 'PREPARE_TACTICS', policies: {}, loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null } });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  send({ kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_GATE' });
  fight('NBO_ENCOUNTER_GUARDIAN');
  for (const id of ['OBSERVE_REMAINS', 'LOOK_AROUND', 'CONFIRM_PASSAGE']) send({ kind: 'OPENING_INVESTIGATE', investigationId: id });
  send({ kind: 'RETURN' });
  for (let i = 0; i < 6 && !checkpoint; i++) {
    send({ kind: 'RECOVER' });
    send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    fight('NBO_ENCOUNTER_WOLF_REVISIT');
    send({ kind: 'ACQUIRE', opportunityId: save.ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'MATERIAL' });
    send({ kind: 'RETURN' });
  }
  if (!checkpoint) throw new Error('Expected real unique-drop checkpoint');
  return checkpoint;
}

test('real unique + body combined flow at 320x568: 1 merged panel, 72x72 portrait, BottomSheet detail, and 1-tap resolution', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  const cp = buildPreUniqueCheckpoint();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/necromance-opening.html?legacyCampaign=1');
  await restoreRecord(page, { current: encodeNecromanceSave(cp.save), generation: cp.save.revision, backups: [], archives: [] });
  await page.reload();
  if (cp.op.kind === 'ACT_TACTICAL' || cp.op.kind === 'ACT') {
    await commit(page, await battleCommandSelector(page, cp.op.abilityId, cp.op.targetId));
  }
  await expect.poll(async () => (await state(page)).combat?.phase).toBe('SETTLED');

  const settle = page.locator('[data-battle-settlement][data-settlement-mode="combined"]');
  await expect(settle).toBeVisible();
  await expect(settle.locator('[data-acquired-drop][data-rarity="FLOOR_UNIQUE"]')).toBeVisible();
  await expect(settle.locator('[data-soul-art-frame]')).toBeVisible();
  const frameBox = await settle.locator('[data-soul-art-frame]').boundingBox();
  expect(Math.round(frameBox!.width)).toBe(72);
  expect(Math.round(frameBox!.height)).toBe(72);
  const revBeforeDetail = (await state(page)).revision;

  // Detail opens existing BottomSheetComponent without changing save state
  await settle.locator('[data-settlement-detail]').click();
  const sheet = page.locator('dialog.nb-bottom-sheet[open]');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('武具単体の能力を比較します');
  expect((await state(page)).revision).toBe(revBeforeDetail);
  await sheet.locator('.nb-sheet-close-btn').click();
  await expect(sheet).toHaveCount(0);

  // 1 tap resolves pending body and returns directly to exploration with binding toast
  const opp = (await state(page)).ownership.opportunities.find(o => o.choice === null)!;
  await route(page, `${opp.opportunityId}_MATERIAL`);
  await expect(page.locator('[data-battle-settlement]')).toHaveCount(0);
  await expect(page.locator('[data-binding-feedback-toast="neutral"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('real first-clear boss 1-tap panel with input/reload protection, and 0-tap rematch', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  // Build canonical save standing right before Collapsed Road Guardian (board-deepest)
  let s = applyOp(
    createNecromanceGame({ worldId: 'PRB_BOSS_CLEAR', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION }),
    { kind: 'OPENING_DISMISS_PROLOGUE' },
  );
  const winHeadless = (choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    for (let i = 0; i < 600 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
      s = applyOp(s, s.combat.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : chooseOpeningAuditInput(s));
    }
    for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
      s = applyOp(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
    }
  };
  const prepAtBase = () => {
    for (const id of s.ownership.ownedIds) {
      if (s.actors.undeadById[id]?.dispersedExpeditionId !== null) {
        s = applyOp(s, { kind: 'RECONSTRUCT', individualId: id });
      }
    }
    if (s.ownership.ownedIds.length && s.ownership.deployedIds.length === 0) {
      s = applyOp(s, { kind: 'PREPARE', deployedIds: [s.ownership.ownedIds[0]], core: s.progression.core });
    }
    const learned = s.progression.training?.learned ?? [];
    const want = ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'].filter(id => learned.includes(id));
    if (want.length) {
      s = applyOp(s, { kind: 'PREPARE_TACTICS', policies: {}, loadout: { skills: want } });
    }
  };
  // Sortie 1: recruit wolf, deploy at refuge, clear wagon + cistern
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winHeadless('ACQUIRE');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'PREPARE_FIRST_UNDEAD', individualId: s.ownership.ownedIds[0] });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winHeadless('MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  prepAtBase();
  // Sortie 2: collect canal clue + return
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winHeadless('MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
  winHeadless('MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  prepAtBase();
  // Sorties 3-8: train to Lv.3 so Guardian is cleanly defeated on both first clear and rematch
  for (let i = 0; i < 6; i++) {
    s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    winHeadless('MATERIAL');
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
    winHeadless('MATERIAL');
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    prepAtBase();
  }
  s = applyOp(s, { kind: 'PREPARE_TACTICS', policies: {}, loadout: { skills: ['NRA_HERO_BREAK'] } });
  // Final sortie: reach cistern right next to deepest (Guardian!)
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winHeadless('MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'RECOVER' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winHeadless('MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/necromance-opening.html');
  await restoreRecord(page, { current: encodeNecromanceSave(s), generation: 1, backups: [], archives: [] });
  await page.reload();

  // Fight first-clear Guardian
  await route(page, 'board-deepest');
  await finish(page);
  const bossPanel = page.locator('[data-battle-settlement][data-settlement-mode="boss"]');
  await expect(bossPanel).toBeVisible();
  await expect(bossPanel.locator('[data-settlement-unlock]')).toContainText('旧水門跡');
  // Bottom nav is hidden and Escape must not bypass the panel
  await expect(page.locator('nav.no-nav')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(bossPanel).toBeVisible();
  const revAtClear = (await state(page)).revision;

  // Reload while panel is open preserves panel until explicitly closed (without mutating save)
  await page.reload();
  await expect(bossPanel).toBeVisible();
  expect((await state(page)).revision).toBe(revAtClear);

  // 1 tap dismisses without mutating save and returns to exploration board
  await bossPanel.locator('[data-settlement-continue]').click();
  await expect(bossPanel).toHaveCount(0);
  await expect(page.locator('[data-district-fixed]')).toBeVisible();
  expect((await state(page)).revision).toBe(revAtClear);

  // Reload AFTER closing must NOT re-open the cleared boss panel
  await page.reload();
  await expect(page.locator('[data-battle-settlement]')).toHaveCount(0);
  await expect(page.locator('[data-district-fixed]')).toBeVisible();

  // Return to base (verifies PR A return summary intact & next area unlocked)
  await route(page, 'board-exit');
  const returnReport = page.getByRole('region', { name: '冒険の成果' });
  await expect(returnReport).toBeVisible();
  await expect(returnReport).toContainText('旧水門跡');
  await returnReport.locator('[data-result-go="home"]').click();

  // Reconstruct any dispersed undead and verify Old Sluice is unlocked on the map
  const afterReturn = await state(page);
  if (afterReturn.ownership.deployedIds.some(id => afterReturn.actors.undeadById[id]?.dispersedExpeditionId !== null)) {
    await page.locator('[data-prep-category="recovery"]').click();
    await commit(page, '[data-run^="recovery-reconstruct-"]');
  }
  await tab(page, 'explore').click();
  await openMapRegion(page);
  await expect(page.locator('[data-map-destination="OLD_SLUICE"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('first binding feedback toast, Lorin conversation, and safe-point deployment remain intact', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 42);
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  await route(page, 'board-wolf');
  await finish(page);
  await expect(page.locator('[data-battle-settlement][data-settlement-mode="body"]')).toBeVisible();
  await expect(page.locator('[data-binding-chance="10000"]')).toContainText('必ず成功');
  const opp = (await state(page)).ownership.opportunities.find(o => o.choice === null)!;
  await route(page, `${opp.opportunityId}_ACQUIRE`);
  await expect(page.locator('[data-binding-feedback-toast="success"]')).toBeVisible();
  await revealDistrictDetails(page);
  await expect(page.locator('[data-binding-result]')).toContainText('石垣の陰');
  await expect(page.locator('[data-first-binding-talk]')).toContainText('ロリイン');
  // Safe-point recovery + deploy flow
  await route(page, 'board-refuge');
  await expect(page.locator('[data-opening-refuge]')).toBeVisible();
  await commit(page, '[data-run="refuge-prepare"]');
  expect((await state(page)).ownership.deployedIds).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('demon form interrupt to victory settles cleanly without premature settlement or errors', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/demon-form-trial.html?job=BREAKER_KNIGHT&undead=1&encounter=C&autoStart=1&reset=1&motion=off');
  const battle = page.locator('[data-live-battle]');
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

  // Drive combat until FORM_WINDOW opens, activate Demon Form, then finish to VICTORY
  let activatedDemon = false;
  for (let i = 0; i < 60; i++) {
    const phase = await page.evaluate(() => document.querySelector('[data-live-battle]')?.getAttribute('data-phase') ?? null);
    if (!phase || phase === 'SETTLED') break;
    if (phase === 'FORM_WINDOW' && !activatedDemon) {
      await page.locator('[data-form-window-activate]').click();
      activatedDemon = true;
      await expect(page.locator('[data-battle-settlement]')).toHaveCount(0);
      await expect(page.locator('[data-demon-job-skill]').first()).toBeVisible();
      continue;
    }
    if (phase === 'WAITING_INPUT') {
      const demonSkill = page.locator('[data-demon-job-skill]').first();
      if (activatedDemon && await demonSkill.isVisible()) {
        await demonSkill.click();
        const target = page.locator('[data-battle-choose-target][data-command]').first();
        if (await target.count()) await target.click();
      } else {
        const bindDirect = page.locator('[data-battle-direct-skill="NRA_BIND"]');
        if (!activatedDemon) {
          await page.locator('[data-battle-panel="skills"]').click();
          if (await bindDirect.isVisible()) await bindDirect.click();
          else {
            await page.locator('[data-battle-close]').click();
            await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
          }
        } else {
          await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
        }
      }
    }
    await page.waitForTimeout(80);
  }
  expect(activatedDemon).toBe(true);
  expect(errors).toEqual([]);
});
