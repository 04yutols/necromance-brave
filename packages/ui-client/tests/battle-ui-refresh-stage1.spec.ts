import { test, expect } from '@playwright/test';
import {
  NECROMANCE_OPENING_BOSS_BREAK_VERSION,
  getRegisteredRegions,
} from '@necromance/cardinal-engine';
import {
  createNecromanceGame,
  applyNecromanceCommand,
  getNecromanceOpeningBoard,
  necromanceIntentBreakRemaining,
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
import { battleArtwork, battleEnemyHud, battleGround, battlePartyHud } from '../src/necromance/BattleArtwork.js';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';
import { openingDistrictBoard } from '../src/necromance/components/OpeningDistrictBoard.js';
import { visibleLayout } from './visible-layout.js';
import { commit, deployUndead, finish, openFacility, route, start, startLegacyOpening, state, tab } from './cycle-test-driver.js';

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
  expect(artHtml).not.toContain('data-enemy-break-small');
  const enemy = save.combat!.participants.find(p => p.role === 'ENEMY')!;
  const enemyHudHtml = battleEnemyHud(save, enemy, '番獣', true);
  expect(enemyHudHtml).toContain('data-enemy-break-small');
  expect(enemyHudHtml).toContain('data-break-phase="charging"');
  expect(enemyHudHtml).toContain('data-break-remaining="65"');
  expect(enemyHudHtml).toContain('data-break-pct="65"');
  expect(enemyHudHtml).toContain('aria-label="敵HP下のブレイクゲージ"');
  const allies = save.combat!.participants.filter(p => p.role !== 'ENEMY');
  const partyHudHtml = battlePartyHud(save, allies, () => '主人公');
  expect(partyHudHtml).toContain('data-party-hud');
  expect(partyHudHtml).toContain('味方 <strong>1体</strong>');

  // Verify adopted boss hex art renders on sealed boss tile of district board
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
  expect(boardHtml).toContain('nc-hex-boss-art');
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
  expect(skillsHtml).not.toContain('data-omen-forecast');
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
    await expect(page.locator('[data-command="NRA_HERO_ATTACK"]')).toBeVisible();
    await expect(page.locator('.nc-battle-actions [data-battle-panel="skills"]')).toBeVisible();
    await expect(page.locator('[data-hero-sp-readout]')).toBeVisible();

    // Sample-aligned vertical order: Turn Order -> Enemy HUD -> Omen Gauge -> Battlefield -> Party HUD -> Action Label -> Action Buttons
    const boxes = await page.locator('[data-live-battle]').evaluate(root => {
      const topOf = (sel: string) => root.querySelector(sel)!.getBoundingClientRect();
      return {
        order: topOf('.nb-order'),
        field: topOf('.nc-battle-art'),
        enemyHud: topOf('[data-enemy-hud]'),
        partyHud: topOf('[data-party-hud]'),
        omen: topOf('[data-omen-panel]'),
        decision: topOf('.nc-battle-decision'),
        actions: topOf('.nc-battle-actions'),
      };
    });
    for (const metrics of await page.locator('html, [data-opening-stage], [data-live-battle]').evaluateAll(nodes =>
      nodes.map(n => [n.scrollHeight - n.clientHeight, n.scrollWidth - n.clientWidth]))) {
      expect(Math.max(...metrics)).toBeLessThanOrEqual(1);
    }
    expect(boxes.order.bottom).toBeLessThanOrEqual(boxes.enemyHud.top + 2);
    expect(boxes.enemyHud.bottom).toBeLessThanOrEqual(boxes.omen.top + 2);
    expect(boxes.omen.bottom).toBeLessThanOrEqual(boxes.field.top + 2);
    expect(boxes.field.bottom).toBeLessThanOrEqual(boxes.partyHud.top + 2);
    expect(boxes.partyHud.bottom).toBeLessThanOrEqual(boxes.decision.top + 2);
    expect(boxes.decision.bottom).toBeLessThanOrEqual(boxes.actions.top + 2);

    const layout05 = await visibleLayout(page);
    expect(layout05.minWidth).toBeGreaterThanOrEqual(44);
    expect(layout05.minHeight).toBeGreaterThanOrEqual(44);
    expect(await page.locator('.nc-battle').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`05-battle-${width}x${height}.png`), animations: 'disabled' });

    // 05a Battle skills sheet (overlays battlefield while HUD/omen/actions stay below)
    await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
    await expect(page.locator('[data-skill-sheet-list]')).toBeVisible();
    await expect(page.locator('[data-enemy-hud]')).toBeVisible();
    await expect(page.locator('[data-party-hud]')).toBeVisible();
    await expect(page.locator('[data-omen-panel]')).toBeVisible();
    await expect(page.locator('.nc-battle-actions [data-battle-close]')).toHaveText('閉じる');
    await page.screenshot({ path: info.outputPath(`05a-skills-${width}x${height}.png`), animations: 'disabled' });
    const layout05a = await visibleLayout(page);
    expect(layout05a.minWidth).toBeGreaterThanOrEqual(44);
    expect(layout05a.minHeight).toBeGreaterThanOrEqual(44);

    await expect(page.locator('[data-battle-direct-skill="NRA_BIND"]')).toBeEnabled();
    await expect(page.locator('[data-skill-sheet-list]')).toBeVisible();

    // Peripheral 06 Unit detail sheet via tapping the protagonist party card
    await page.locator('[data-battle-close]').click();
    await page.locator('[data-party-hud] [data-status-role="PROTAGONIST"]').click();
    await expect(page.locator('[data-battle-detail="status"]')).toBeVisible();
    await expect(page.locator('[data-unit-detail-role="PROTAGONIST"]')).toBeVisible();
    await expect(page.locator('.nc-battle-actions [data-battle-close]')).toHaveText('戦闘に戻る');
    await page.locator('.nc-unit-chip[data-role="ENEMY"]').click();
    await expect(page.locator('[data-unit-detail-role="ENEMY"]')).toBeVisible();
    await page.screenshot({ path: info.outputPath(`06-unit-detail-${width}x${height}.png`), animations: 'disabled' });
    const layout06 = await visibleLayout(page);
    expect(layout06.minWidth).toBeGreaterThanOrEqual(44);
    expect(layout06.minHeight).toBeGreaterThanOrEqual(44);

    await page.locator('[data-battle-close]').click();
    await commit(page, '[data-command="NRA_HERO_ATTACK"]');
    await expect(page.locator('[data-command="NRA_HERO_ATTACK"]')).toBeEnabled();
    await expect(page.locator('[data-guide-bind]')).toBeEnabled();
    await expect(page.locator('[data-omen-landing]')).toBeVisible();
    await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
    await expect(page.locator('[data-battle-direct-skill="NRA_BIND"]')).toContainText('この一手で中断');
    const confirmed = await commit(page, '[data-battle-direct-skill="NRA_BIND"]');
    expect(confirmed.progression.firstBreakSucceeded).toBe(true);
    // The broken intent is cleared by the enemy's automatic skipped turn.
    await expect.poll(async () => (await state(page)).combat!.phase).toBe('WAITING_INPUT');
    expect((await state(page)).combat!.control!.enemyIntent).toBeNull();
    await expect(page.locator('[data-guide-bind]')).toHaveCount(0);
    await expect(page.locator('[data-omen-landing]')).toHaveCount(0);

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
  await deployUndead(page, allyId);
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

  // Open skills sheet and select NRA_HERO_GUARD -> target selection cards
  await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
  await expect(page.locator('[data-skill-sheet-list]')).toBeVisible();
  await page.locator('[data-battle-select-skill="NRA_HERO_GUARD"]').click();

  await expect(page.locator('[data-battle-target-sheet="true"]')).toBeVisible();
  await expect(page.locator('[data-target-picker-cards] .nc-target-card')).toHaveCount(2);
  await expect(page.locator('[data-sp-after-preview]')).toContainText('使用後 SP');

  const allyCard = page.locator(`[data-battle-choose-target="${allyId}"]`);
  await expect(allyCard).toHaveAttribute('data-command', /target:/);
  await expect(allyCard).toContainText('使用後SP');
  await page.screenshot({ path: info.outputPath('05-target-select-390x844.png'), animations: 'disabled' });

  const layoutTarget = await visibleLayout(page);
  expect(layoutTarget.minWidth).toBeGreaterThanOrEqual(44);
  expect(layoutTarget.minHeight).toBeGreaterThanOrEqual(44);

  expect(errors).toEqual([]);
});

function buildPartyBossBattleSave() {
  const save = buildBattleSave(true);
  const combat = save.combat!;
  const allyTemplates = [
    { id: 'U_ALLY_1', name: '骨背負い', speciesId: 'NRS_SKELETON', hp: 180, maxHp: 210, sp: 24, maxSp: 40 },
    { id: 'U_ALLY_2', name: '布の亡霊', speciesId: 'NRS_WISP', hp: 132, maxHp: 160, sp: 36, maxSp: 48 },
    { id: 'U_ALLY_3', name: '兜蜘蛛', speciesId: 'NRS_ARMOR', hp: 145, maxHp: 190, sp: 18, maxSp: 35 },
  ];
  for (let i = 0; i < allyTemplates.length; i++) {
    const t = allyTemplates[i];
    save.actors.undeadById[t.id] = {
      id: t.id,
      name: t.name,
      coreId: 'WARD',
      origin: {
        speciesId: t.speciesId,
        encounterId: combat.encounterId,
        depth: 1,
        acquiredAtCommand: 'TEST_SEED',
      },
      growth: { level: 2, xp: 0 },
      dispersedExpeditionId: null,
      policy: 'ASSAULT',
    };
    save.ownership.ownedIds.push(t.id);
    save.ownership.deployedIds.push(t.id);
    save.inventory.resourcesByOwner[t.id] = { hp: t.hp, sp: t.sp };
    combat.participants.push({
      id: t.id,
      role: 'UNDEAD',
      stats: {
        maxHp: t.maxHp,
        maxSp: t.maxSp,
        atk: 26,
        def: 16,
        mag: 20,
        res: 14,
        agi: 14 - i,
        hit: 95,
        eva: 5,
        crit: 8,
      },
      nextAt: combat.count + 4 + i * 2,
      tieKey: 10 + i,
      opportunitySeq: 0,
    });
    combat.control!.policies[t.id] = 'ASSAULT';
  }
  combat.definition = { ...combat.definition, rank: 'ELITE' };
  if (save.story?.encounters[combat.encounterId]) {
    save.story.encounters[combat.encounterId] = {
      ...save.story.encounters[combat.encounterId],
      definitionId: 'NBO_ENCOUNTER_GUARDIAN',
    };
  }
  combat.control!.enemyIntent = {
    kind: 'HEAVY',
    targetId: save.identity.protagonistId,
    resolveAt: combat.count + 18,
    breakGauge: 35,
    breakThreshold: 100,
    broken: false,
  };

  const enemy = combat.participants.find(actor => actor.role === 'ENEMY')!;
  enemy.nextAt = combat.control!.enemyIntent.resolveAt;
  return { save, combat, enemy };
}

const bindChoice = { battlePanel: 'skills', battleSkill: 'NRA_BIND', battleSkillPicked: '1' };

test('omen preview markup distinguishes moving an ally ahead, insufficient break and an effect arriving too late', () => {
  const { save, combat, enemy } = buildPartyBossBattleSave();
  const playback = new BattlePlayback();
  const ally = combat.participants.find(actor => actor.id === 'U_ALLY_3')!;
  const intent = combat.control!.enemyIntent!;
  ally.nextAt = intent.resolveAt + 1;
  const render = (state: NecromanceSave, choice = bindChoice) => tacticalBattle(state, choice, false, playback, true);
  const current = tacticalBattle(save, { battlePanel: 'actions' }, false, playback, true);
  expect(current.timelineHtml).toMatch(new RegExp(`data-actor-id="${enemy.id}" data-omen-landing`));
  expect(current.timelineHtml).toContain(`data-actor-id="${save.identity.protagonistId}" data-enemy-target="true"`);
  expect(current.timelineHtml).toContain('大技は3手後・対象 主人公');

  const applyBind = (state: NecromanceSave) => applyNecromanceCommand(state, {
    producerId: 'P0_TEST', actionSeq: 1, commandId: 'P0_BIND', expectedRevision: state.revision,
    operation: { kind: 'ACT_TACTICAL', abilityId: 'NRA_BIND', targetId: enemy.id, directive: null, policyChanges: {} },
  }).save;
  const gaugesMatch = (html: string, remaining: number) => {
    expect(html).toContain(`data-break-gauge-remaining="${remaining}"`);
    expect(html).toMatch(new RegExp(`data-enemy-break-small [^>]*data-break-remaining="${remaining}"`));
  };
  const preview = render(save);
  expect(preview.timelineHtml).toContain('主人公の次手番は');
  expect(preview.timelineHtml).toContain('兜蜘蛛が大技の前に行動予定');
  expect(preview.timelineHtml).toContain('削りが足りない');
  expect(preview.timelineHtml).not.toContain('間に合わない');
  expect(preview.html).toContain('使用後 SP');
  expect(preview.timelineHtml.indexOf(`data-actor-id="${ally.id}"`))
    .toBeLessThan(preview.timelineHtml.indexOf(`data-actor-id="${enemy.id}"`));
  gaugesMatch(preview.html, 65);
  const afterBind = applyBind(save);
  const remaining = necromanceIntentBreakRemaining(afterBind.combat!.control!.enemyIntent)!;
  expect(remaining).toBeLessThan(65);
  expect(remaining).toBeGreaterThan(0);
  expect(preview.timelineHtml).toContain(`ブレイク ${65 - remaining}削り・残り${remaining}`);
  gaugesMatch(render(afterBind).html, remaining);

  const late = structuredClone(save);
  late.combat!.control!.interruptImmuneUntil = intent.resolveAt + 1;
  const latePreview = render(late).timelineHtml;
  expect(latePreview).toContain('妨害が大技の発動に間に合わない');
  expect(latePreview).not.toContain('削りが足りない');
  expect(latePreview).toContain('ブレイク 0削り・残り65');
  expect(applyBind(late).combat!.control!.enemyIntent).toEqual(late.combat!.control!.enemyIntent);

  const almostBroken = structuredClone(save);
  almostBroken.combat!.control!.enemyIntent!.breakGauge = 99;
  const interrupt = render(almostBroken);
  expect(interrupt.timelineHtml).toContain('この一手で中断');
  expect(interrupt.timelineHtml).not.toContain('data-omen-landing');
  gaugesMatch(interrupt.html, 1);
  gaugesMatch(render(applyBind(almostBroken)).html, 0);
});

function equipOpeningResponses(save: NecromanceSave) {
  save.progression.hero.level = 3;
  save.progression.training!.loadout = { skills: ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_HERO_GUARD'] };
}

test('equipped Lv.3 skills show distinct answers to the same bell omen and check guard target and timing', () => {
  const { save, combat } = buildPartyBossBattleSave();
  equipOpeningResponses(save);
  save.story!.encounters[combat.encounterId].definitionId = 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS';
  const intent = combat.control!.enemyIntent!;
  const ally = combat.participants.find(actor => actor.id === 'U_ALLY_3')!;
  intent.resolveAt = combat.count + 8;
  combat.participants.find(actor => actor.role === 'ENEMY')!.nextAt = intent.resolveAt;
  ally.nextAt = intent.resolveAt + 1;
  const before = structuredClone(save);
  const playback = new BattlePlayback();
  const list = tacticalBattle(save, { battlePanel: 'skills' }, false, playback, true).html;
  expect(list).toContain('鐘を鳴らす前にブレイクを削りきる');
  expect(list).toMatch(/data-battle-select-skill="NRA_BIND"[\s\S]*?data-omen-option>[^<]*兜蜘蛛が大技の前に行動予定/);
  expect(list).toMatch(/data-battle-select-skill="NRA_HERO_BREAK"[\s\S]*?data-omen-option>[^<]*攻撃より手番が遅い/);
  expect(list).toMatch(/data-battle-select-skill="NRA_HERO_GUARD"[\s\S]*?data-omen-option>主人公に使用時。[^<]*ブレイク 0削り・残り65[^<]*大技は止まらないが被害を抑える/);
  expect(list).not.toContain('data-battle-select-skill="NRA_HERO_DEFEND"');
  expect(list).not.toContain('data-battle-select-skill="NRA_BINDING"');

  const guardChoice = { ...bindChoice, battleSkill: 'NRA_HERO_GUARD' };
  const guard = tacticalBattle(save, guardChoice, false, playback, true);
  expect(guard.timelineHtml).toContain('大技は止まらないが被害を抑える');
  expect(guard.timelineHtml).not.toContain('削りが足りない');
  const other = tacticalBattle(save, { ...guardChoice, 'battleTarget-NRA_HERO_GUARD': ally.id }, false, playback, true);
  expect(other.timelineHtml).toContain('大技の対象を護れない');
  expect(save).toEqual(before);

  intent.resolveAt = combat.count + 60;
  combat.participants.find(actor => actor.role === 'ENEMY')!.nextAt = intent.resolveAt;
  const early = tacticalBattle(save, guardChoice, false, playback, true);
  expect(early.timelineHtml).toContain('大技の前に護りが切れる');
});

for (const [width, height] of [[390, 844], [320, 568]] as const) {
  test(`4-ally boss break omen battle matches sample layout at ${width}x${height}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.setViewportSize({ width, height });
    await page.goto('/necromance-opening.html');

    const { save, combat } = buildPartyBossBattleSave();
    const playback = new BattlePlayback();
    const view = tacticalBattle(save, { battlePanel: 'actions' }, false, playback, true);
    await page.evaluate(({ where, count, html }) => {
      const root = document.getElementById('nb-opening')!;
      root.innerHTML = `<header class="nb-frame-header nc-battle-header">
        <div class="nc-battle-header-title"><small>${where}</small><h1 tabindex="-1">戦闘</h1></div>
        <span data-count="${count}" hidden></span>
        <button type="button" class="nc-session-button" data-session-settings>中断・設定</button>
      </header><div data-opening-stage class="nb-zero-stage-container">${html}</div><footer class="nb-frame-footer"></footer>`;
    }, { where: view.where, count: view.count, html: view.html });

    await expect(page.locator('[data-live-battle]')).toBeVisible();
    await expect(page.locator('[data-party-hud] .nc-party-unit')).toHaveCount(4);
    await expect(page.locator('[data-party-hud] .nc-party-label')).toContainText('味方 4体');
    await expect(page.locator('[data-enemy-hud] .nc-boss-name small')).toHaveText('BOSS');
    await expect(page.locator('[data-enemy-hud] [data-enemy-break-small]')).toHaveAttribute('data-break-remaining', '65');
    await expect(page.locator('[data-omen-panel]')).toHaveAttribute('data-omen-phase', 'charging');
    await expect(page.locator('[data-omen-panel] [data-break-gauge-remaining="65"]')).toBeVisible();
    await expect(page.locator('[data-command="NRA_HERO_DEFEND"]')).toHaveCount(0);
    await expect(page.locator('[data-command="NRA_HERO_ATTACK"]')).toBeVisible();
    await expect(page.locator('.nc-battle-actions [data-battle-panel="skills"]')).toBeVisible();

    const boxes = await page.locator('[data-live-battle]').evaluate(root => {
      const r = (sel: string) => root.querySelector(sel)!.getBoundingClientRect();
      return {
        order: r('.nb-order'),
        field: r('.nc-battle-art'),
        enemyHud: r('[data-enemy-hud]'),
        partyHud: r('[data-party-hud]'),
        omen: r('[data-omen-panel]'),
        decision: r('.nc-battle-decision'),
        actions: r('.nc-battle-actions'),
      };
    });
    for (const metrics of await page.locator('html, [data-opening-stage], [data-live-battle]').evaluateAll(nodes =>
      nodes.map(n => [n.scrollHeight - n.clientHeight, n.scrollWidth - n.clientWidth]))) {
      expect(Math.max(...metrics)).toBeLessThanOrEqual(1);
    }
    expect(boxes.order.bottom).toBeLessThanOrEqual(boxes.enemyHud.top + 2);
    expect(boxes.enemyHud.bottom).toBeLessThanOrEqual(boxes.omen.top + 2);
    expect(boxes.omen.bottom).toBeLessThanOrEqual(boxes.field.top + 2);
    expect(boxes.field.bottom).toBeLessThanOrEqual(boxes.partyHud.top + 2);
    expect(boxes.partyHud.bottom).toBeLessThanOrEqual(boxes.decision.top + 2);
    expect(boxes.decision.bottom).toBeLessThanOrEqual(boxes.actions.top + 2);
    expect(await page.locator('.nc-battle').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

    const layout = await visibleLayout(page);
    expect(layout.minWidth).toBeGreaterThanOrEqual(44);
    expect(layout.minHeight).toBeGreaterThanOrEqual(44);

    await page.screenshot({ path: info.outputPath(`boss-4ally-omen-${width}x${height}.png`), animations: 'disabled' });
    const ally = combat.participants.find(actor => actor.id === 'U_ALLY_3')!;
    ally.nextAt = combat.control!.enemyIntent!.resolveAt + 1;
    const preview = tacticalBattle(save, bindChoice, false, playback, true);
    await page.locator('[data-opening-stage]').evaluate((stage, html) => { stage.innerHTML = html; }, preview.html);
    await expect(page.locator('[data-omen-forecast]')).toContainText('兜蜘蛛が大技の前に行動予定');
    for (const selector of ['.nb-order', '[data-enemy-hud]', '[data-party-hud]', '[data-omen-panel]', '[data-sp-after-preview]']) {
      await expect(page.locator(selector)).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('.nc-battle-actions [data-command="NRA_BIND"]')).toBeInViewport({ ratio: 1 });

    equipOpeningResponses(save);
    const intent = combat.control!.enemyIntent!;
    intent.resolveAt = combat.count + 8;
    combat.participants.find(actor => actor.role === 'ENEMY')!.nextAt = intent.resolveAt;
    for (const choice of [{ battlePanel: 'skills' }, { ...bindChoice, battleSkill: 'NRA_HERO_GUARD' }]) {
      const response = tacticalBattle(save, choice, false, playback, true);
      await page.locator('[data-opening-stage]').evaluate((stage, html) => { stage.innerHTML = html; }, response.html);
      for (const selector of ['.nb-order', '[data-enemy-hud]', '[data-party-hud]', '[data-omen-panel]']) {
        await expect(page.locator(selector)).toBeInViewport({ ratio: 1 });
      }
      await expect(page.locator('[data-battle-detail="skills"]')).toBeInViewport({ ratio: 1 });
      expect(await page.locator('.nc-battle').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      if (choice.battleSkill) {
        await expect(page.locator('[data-omen-forecast]')).toContainText('大技は止まらないが被害を抑える');
      } else {
        await expect(page.locator('[data-omen-option]')).toHaveCount(4);
      }
    }

    expect(errors).toEqual([]);
  });
}


test('J artwork uses registered boss grades and preserves dispersed slots', () => {
  const save = buildBattleSave(false);
  const encounter = save.story!.encounters[save.combat!.encounterId];
  const depth = getRegisteredRegions().flatMap(region => Object.values(region.areasById))
    .find(area => area.depthBoss)!.depthBoss!;
  for (const [grade, definitionId] of [
    ['normal', encounter.definitionId], ['area', 'NBO_ENCOUNTER_GUARDIAN'],
    ['region', 'ENC_EXECUTION_HALL_BOSS'], ['depth', depth.encounterId],
  ]) {
    encounter.definitionId = definitionId;
    expect(battleArtwork(save, id => id, true)).toContain(`data-enemy-grade="${grade}"`);
  }
  const {save: party} = buildPartyBossBattleSave();
  const slots = () => battleArtwork(party, id => id, true).match(/data-art-actor="[^"]+"/g);
  const before = slots();
  party.inventory.resourcesByOwner.U_ALLY_2.hp = 0;
  expect(slots()).toEqual(before);
  expect(battleArtwork(party, id => id, true)).toMatch(/data-art-actor="U_ALLY_2"[^>]*data-down="true"/);
});
