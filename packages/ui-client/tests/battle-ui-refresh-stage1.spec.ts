import { test, expect } from '@playwright/test';
import {
  NECROMANCE_OPENING_BOSS_BREAK_VERSION,
} from '@necromance/cardinal-engine';
import {
  createNecromanceGame,
  applyNecromanceCommand,
  getNecromanceOpeningBoard,
  type NecromanceOperation,
  type NecromanceSave,
} from '@necromance/core-runtime';
import {
  BATTLE_BACKGROUND_KEYS,
  adoptedBattleBackgroundByKey,
  adoptedBattleEffectByKey,
  resolveBattleBackgroundByAreaId,
  resolveBattleBackgroundByEncounterId,
} from '../src/necromance/BattleEnvCatalog.js';
import { battleArtwork, battleGround } from '../src/necromance/BattleArtwork.js';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';
import { openingDistrictBoard } from '../src/necromance/components/OpeningDistrictBoard.js';
import { visibleLayout } from './visible-layout.js';
import { commit, finish, openFacility, route, start, startLegacyOpening, state, tab } from './cycle-test-driver.js';

function buildBattleSave(withBossBreak = true): NecromanceSave {
  let save = createNecromanceGame({
    rulesetVersion: NECROMANCE_OPENING_BOSS_BREAK_VERSION,
    worldId: 'UI_REFRESH_STAGE1_TEST',
    seed: 42,
  });
  let seq = 1;
  const send = (operation: NecromanceOperation) => {
    save = applyNecromanceCommand(save, {
      producerId: 'UI_REFRESH_STAGE1_TEST',
      actionSeq: seq,
      commandId: `UI_REFRESH_STAGE1_${seq}`,
      expectedRevision: save.revision,
      operation,
    }).save;
    seq += 1;
  };
  send({ kind: 'OPENING_BEGIN' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  for (let i = 0; i < 60 && save.combat && save.combat.phase !== 'WAITING_INPUT'; i++) {
    send({ kind: 'ADVANCE' });
  }
  if (withBossBreak && save.combat?.control) {
    save.combat.definition = { ...save.combat.definition, rank: 'ELITE' };
    save.combat.control.enemyIntent = {
      kind: 'HEAVY',
      targetId: save.identity.protagonistId,
      resolveAt: save.combat.count + 30,
      breakGauge: 35,
      breakThreshold: 100,
      broken: false,
    };
  }
  return save;
}

test('all 14 area battle backgrounds and 3 effect assets resolve and render in battle and board markup', () => {
  expect(BATTLE_BACKGROUND_KEYS).toHaveLength(14);
  for (const key of BATTLE_BACKGROUND_KEYS) {
    const asset = adoptedBattleBackgroundByKey(key);
    expect(asset.url.startsWith('data:image/webp;base64,')).toBe(true);
    expect(asset.width).toBeGreaterThanOrEqual(320);
    expect(asset.height).toBeGreaterThanOrEqual(500);
    expect(resolveBattleBackgroundByAreaId(key)?.key).toBe(key);
    const groundHtml = battleGround(false, asset);
    expect(groundHtml).toContain(`data-battle-bg="${key}"`);
    expect(groundHtml).toContain('class="nc-battle-bg-img"');
  }

  expect(resolveBattleBackgroundByEncounterId('NBO_ENCOUNTER_GUARDIAN')?.key).toBe('COLLAPSED_ROAD');
  expect(resolveBattleBackgroundByEncounterId('NBO_ENCOUNTER_BELL_TOWER_MIDBOSS')?.key).toBe('BELL_TOWER_RUINS');
  expect(resolveBattleBackgroundByEncounterId('ENC_EXECUTION_HALL_BOSS')?.key).toBe('EXECUTION_HALL');
  expect(resolveBattleBackgroundByEncounterId('ENC_RTR01_BOSS')?.key).toBe('RTR_MILITARY_ROAD_ENTRANCE');
  expect(resolveBattleBackgroundByEncounterId('ENC_RTR07_BOSS')?.key).toBe('RTR_TRIUMPHAL_GATE');

  for (const fxKey of ['sealedDoor', 'bleed', 'floorMark'] as const) {
    const fx = adoptedBattleEffectByKey(fxKey);
    expect(fx.url.startsWith('data:image/webp;base64,')).toBe(true);
    expect(fx.width).toBeGreaterThan(0);
    expect(fx.height).toBeGreaterThan(0);
  }

  const save = buildBattleSave(true);
  const artHtml = battleArtwork(save, id => id, true);
  expect(artHtml).toContain('data-battle-effect="floor-mark"');
  expect(artHtml).toContain('data-enemy-break-small');
  expect(artHtml).toContain('data-break-phase="charging"');
  expect(artHtml).toContain('data-break-remaining="65"');
  expect(artHtml).toContain('data-break-pct="65"');
  expect(artHtml).toContain('aria-label="敵HP下のブレイクゲージ"');

  // Verify sealed door effect renders on sealed boss tile of district board
  const board = getNecromanceOpeningBoard(save)!;
  const hasDeepest = board.tiles.some(tile => tile.id === 'deepest');
  const boardWithKnownBoss = {
    ...board,
    tiles: hasDeepest
      ? board.tiles.map(tile => tile.id === 'deepest' ? { ...tile, explored: true } : tile)
      : [
          ...board.tiles,
          {
            id: 'deepest',
            label: '最奥',
            siteId: 'D1_GATE',
            row: 5,
            x: 69,
            next: [],
            status: 'locked' as const,
            kind: 'BATTLE' as const,
            explored: true,
            clueKnown: false,
            request: false,
            locked: true,
          },
        ],
  };
  const boardHtml = openingDistrictBoard(boardWithKnownBoss, '', false);
  expect(boardHtml).toContain('data-district-special="boss"');
  expect(boardHtml).toContain('data-battle-effect="sealed-door"');
});

test('stage 1 battle markup enforces current rules: no defend button, dual depleting break gauges, no omen damage numbers, SP-only skills', () => {
  const base = buildBattleSave(true);
  const playback = new BattlePlayback();

  const actionsHtml = tacticalBattle(base, { battlePanel: 'actions' }, false, playback, true).html;
  expect(actionsHtml).not.toContain('NRA_HERO_DEFEND');
  expect(actionsHtml).not.toContain('身構え');
  expect(actionsHtml).not.toContain('霊力');
  expect(actionsHtml).not.toContain('再使用');
  expect(actionsHtml).toContain('data-battle-bg="COLLAPSED_ROAD"');
  expect(actionsHtml).toContain('data-battle-effect="floor-mark"');
  // Dual depleting break gauges: large omen gauge + small gauge under enemy HP
  expect(actionsHtml).toContain('data-break-gauge-remaining="65"');
  expect(actionsHtml).toContain('data-break-gauge-pct="65"');
  expect(actionsHtml).toContain('data-enemy-break-small');
  expect(actionsHtml).toContain('data-break-remaining="65"');
  expect(actionsHtml).toContain('data-break-pct="65"');
  // No predicted damage numbers in omen area
  expect(actionsHtml).not.toMatch(/予測ダメージ|ダメージ\s*\d+/);

  // Broken state depletes both gauges to 0%
  const broken = structuredClone(base);
  broken.combat!.control!.enemyIntent!.breakGauge = 100;
  broken.combat!.control!.enemyIntent!.broken = true;
  const brokenHtml = tacticalBattle(broken, { battlePanel: 'actions' }, false, playback, true).html;
  expect(brokenHtml).toContain('data-break-gauge-remaining="0"');
  expect(brokenHtml).toContain('data-break-gauge-pct="0"');
  expect(brokenHtml).toContain('data-break-phase="broken"');
  expect(brokenHtml).toContain('data-break-remaining="0"');
  expect(brokenHtml).toContain('data-break-pct="0"');
  expect(brokenHtml).toContain('>阻止<');

  // 05a Skill list sheet
  const skillsHtml = tacticalBattle(base, { battlePanel: 'skills' }, false, playback, true).html;
  expect(skillsHtml).toContain('data-skill-sheet-list');
  expect(skillsHtml).not.toContain('NRA_HERO_DEFEND');
  expect(skillsHtml).not.toContain('霊力');
  expect(skillsHtml).not.toContain('再使用');

  // Peripheral 06 Unit detail sheet
  const statusHtml = tacticalBattle(base, { battlePanel: 'status' }, false, playback, true).html;
  expect(statusHtml).toContain('data-unit-detail-actor');
  expect(statusHtml).toContain('data-battle-inspect-actor');
  expect(statusHtml).not.toContain('行動予測');
});

for (const [width, height] of [[390, 844], [320, 568]] as const) {
  test(`live battle 05, 05a, and 06 unit detail pass layout and interaction checks at ${width}x${height}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.setViewportSize({ width, height });
    await start(page);
    await tab(page, 'explore').click();
    await route(page, 'D1_ENTRY');
    await route(page, 'board-wolf');

    // 05 Battle screen
    await expect(page.locator('[data-live-battle]')).toBeVisible();
    await expect(page.locator('[data-battle-bg="COLLAPSED_ROAD"] .nc-battle-bg-img')).toBeVisible();
    await expect(page.locator('[data-battle-effect="floor-mark"]')).toBeVisible();
    await expect(page.locator('[data-command="NRA_HERO_DEFEND"]')).toHaveCount(0);
    await expect(page.locator('[data-hero-sp-readout]')).toBeVisible();
    const layout05 = await visibleLayout(page);
    expect(layout05.minWidth).toBeGreaterThanOrEqual(44);
    expect(layout05.minHeight).toBeGreaterThanOrEqual(44);
    expect(await page.locator('.nc-battle').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`05-battle-${width}x${height}.png`), animations: 'disabled' });

    // 05a Battle skills sheet
    await page.locator('[data-battle-panel="skills"]').click();
    await expect(page.locator('[data-skill-sheet-list]')).toBeVisible();
    await page.screenshot({ path: info.outputPath(`05a-skills-${width}x${height}.png`), animations: 'disabled' });
    const layout05a = await visibleLayout(page);
    expect(layout05a.minWidth).toBeGreaterThanOrEqual(44);
    expect(layout05a.minHeight).toBeGreaterThanOrEqual(44);

    // Select a skill via the new list button
    await page.locator('[data-battle-select-skill="NRA_HERO_ATTACK"]').click();
    await expect(page.locator('[data-skill-detail-box="NRA_HERO_ATTACK"]')).toBeVisible();

    // Peripheral 06 Unit detail sheet via tapping the protagonist status plate
    await page.locator('[data-battle-close]').click();
    await page.locator('[data-status-role="PROTAGONIST"]').click();
    await expect(page.locator('[data-battle-detail="status"]')).toBeVisible();
    await expect(page.locator('[data-unit-detail-role="PROTAGONIST"]')).toBeVisible();
    await page.locator('.nc-unit-chip[data-role="ENEMY"]').click();
    await expect(page.locator('[data-unit-detail-role="ENEMY"]')).toBeVisible();
    await page.screenshot({ path: info.outputPath(`06-unit-detail-${width}x${height}.png`), animations: 'disabled' });
    const layout06 = await visibleLayout(page);
    expect(layout06.minWidth).toBeGreaterThanOrEqual(44);
    expect(layout06.minHeight).toBeGreaterThanOrEqual(44);

    expect(errors).toEqual([]);
  });
}

test('peripheral 05 target selection cards and SP after preview work in real ally battle', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await startLegacyOpening(page);
  await tab(page, 'explore').click();
  await route(page, 'begin');
  await route(page, 'D1_ENTRY');
  await route(page, 'NBO_ENCOUNTER_FIRST');

  // Win first battle and acquire an undead companion via canonical gameplay flow
  await finish(page);
  const afterWin = await state(page);
  const body = afterWin.ownership.opportunities.find(o => o.choice === null);
  expect(body).toBeTruthy();
  const acquired = await route(page, `${body!.opportunityId}_ACQUIRE`);
  const allyId = acquired.ownership.ownedIds.at(-1)!;

  // Deploy the acquired undead and equip NRA_HERO_GUARD, then re-enter combat
  await route(page, 'D1_SAFE');
  await tab(page, 'roster').click();
  await commit(page, `[data-roster-action="add"][data-actor-id="${allyId}"]`);
  await openFacility(page, 'training');
  await commit(page, '[data-run="train-hero"]');
  await commit(page, '[data-run="equip-hero"]');
  await openFacility(page, 'recovery');
  await commit(page, '.nb-frame-footer [data-primary-action="primary-recover"]');
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  await route(page, 'NBO_ENCOUNTER_WOLF_REVISIT');
  await expect(page.locator('[data-live-battle]')).toBeVisible();
  await expect(page.locator('.nc-arena-allies .nb-unit')).toHaveCount(2);

  // Open target selection for NRA_HERO_GUARD
  const multiTargetBtn = page.locator('[data-battle-target-skill="NRA_HERO_GUARD"]');
  await expect(multiTargetBtn).toBeVisible();
  await multiTargetBtn.click();

  await expect(page.locator('[data-battle-target-sheet="true"]')).toBeVisible();
  await expect(page.locator('[data-target-picker-cards] .nc-target-card')).toHaveCount(2);
  await expect(page.locator('[data-sp-after-preview]')).toContainText('使用後 SP');

  // Select the undead target via card button
  await page.locator(`[data-battle-choose-target="${allyId}"]`).click();
  await expect(page.locator(`[data-battle-choose-target="${allyId}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`[data-art-actor="${allyId}"]`)).toHaveAttribute('data-battle-targeted', '');
  await expect(page.locator('.nc-battle-sheet footer button[data-command="NRA_HERO_GUARD"]')).toBeEnabled();
  await page.screenshot({ path: info.outputPath('05-target-select-390x844.png'), animations: 'disabled' });

  const layoutTarget = await visibleLayout(page);
  expect(layoutTarget.minWidth).toBeGreaterThanOrEqual(44);
  expect(layoutTarget.minHeight).toBeGreaterThanOrEqual(44);

  expect(errors).toEqual([]);
});
