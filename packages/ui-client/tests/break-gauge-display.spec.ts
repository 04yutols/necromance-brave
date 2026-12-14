import { test, expect } from '@playwright/test';
import {
  NECROMANCE_OPENING_BOSS_BREAK_VERSION,
  CardinalMonsterAndSoulGenerator,
  SeededPRNG,
} from '@necromance/cardinal-engine';
import {
  createNecromanceGame,
  applyNecromanceCommand,
  createGameSave,
  GameRuntime,
  CombatSession,
  type NecromanceOperation,
  type NecromanceSave,
} from '@necromance/core-runtime';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';
import { battleScreen, battleInspector } from '../src/BattleScreen.js';

function createBossBreakBattleSave(): NecromanceSave {
  let save = createNecromanceGame({
    rulesetVersion: NECROMANCE_OPENING_BOSS_BREAK_VERSION,
    worldId: 'BREAK_GAUGE_DISPLAY_TEST',
    seed: 42,
  });
  let seq = 1;
  const send = (operation: NecromanceOperation) => {
    save = applyNecromanceCommand(save, {
      producerId: 'BREAK_GAUGE_DISPLAY_TEST',
      actionSeq: seq,
      commandId: `BREAK_GAUGE_DISPLAY_TEST_${seq}`,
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
  return save;
}

test('omen area break gauge displays remaining values depleting from full to zero', () => {
  const base = createBossBreakBattleSave();
  const heroId = base.identity.protagonistId;
  const enemy = base.combat!.participants.find(p => p.role === 'ENEMY')!;
  const playback = new BattlePlayback();

  const renderWith = (breakGauge: number, breakThreshold: number, broken: boolean, panel: 'actions' | 'status' = 'actions', automatic = true) => {
    const cloned = structuredClone(base);
    cloned.combat!.control!.enemyIntent = {
      kind: 'HEAVY',
      targetId: heroId,
      resolveAt: cloned.combat!.count + 30,
      breakGauge,
      breakThreshold,
      broken,
    };
    return tacticalBattle(cloned, { battlePanel: panel, battleStatus: enemy.id }, false, playback, automatic).html;
  };

  // Start (0 damage dealt): full remaining 100/100, 100% bar width
  const startHtml = renderWith(0, 100, false);
  expect(startHtml).toContain('data-break-gauge-stage="LOW"');
  expect(startHtml).toContain('data-break-gauge-current="0"');
  expect(startHtml).toContain('data-break-gauge-remaining="100"');
  expect(startHtml).toContain('data-break-gauge-threshold="100"');
  expect(startHtml).toContain('data-break-gauge-pct="100"');
  expect(startHtml).toContain('<strong>ブレイク 100/100</strong><span>攻撃で削って止める</span>');
  expect(startHtml).toContain('aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><i style="width:100%"></i>');
  expect(startHtml).not.toContain('溜めて');

  // Halfway+ chipped (60 damage dealt): 40/100 remaining, 40% bar width
  const halfHtml = renderWith(60, 100, false);
  expect(halfHtml).toContain('data-break-gauge-stage="HALF"');
  expect(halfHtml).toContain('data-break-gauge-remaining="40"');
  expect(halfHtml).toContain('data-break-gauge-pct="40"');
  expect(halfHtml).toContain('<strong>ブレイク 40/100</strong><span>半分以上削った</span>');
  expect(halfHtml).toContain('aria-valuenow="40"><i style="width:40%"></i>');

  // Near break (80 damage dealt): 20/100 remaining, 20% bar width
  const nearHtml = renderWith(80, 100, false);
  expect(nearHtml).toContain('data-break-gauge-stage="NEAR"');
  expect(nearHtml).toContain('data-break-gauge-remaining="20"');
  expect(nearHtml).toContain('data-break-gauge-pct="20"');
  expect(nearHtml).toContain('<strong>ブレイク 20/100</strong><span>あと少しで止まる</span>');
  expect(nearHtml).toContain('aria-valuenow="20"><i style="width:20%"></i>');

  // Broken (100 damage dealt): 0/100 remaining, 0% bar width
  const brokenHtml = renderWith(100, 100, true);
  expect(brokenHtml).toContain('data-break-gauge-stage="BROKEN"');
  expect(brokenHtml).toContain('data-break-gauge-remaining="0"');
  expect(brokenHtml).toContain('data-break-gauge-pct="0"');
  expect(brokenHtml).toContain('<strong>ブレイク 0/100</strong><span>大技を止めた</span>');
  expect(brokenHtml).toContain('aria-valuenow="0"><i style="width:0%"></i>');

  // Status tab and study mode wording also use depleting direction
  const statusHtml = renderWith(60, 100, false, 'status', true);
  expect(statusHtml).toContain('ブレイクゲージ 残り 40/100（半分以上削った）');
  expect(statusHtml).toContain('ゲージを削りきると止められます');
  expect(statusHtml).not.toContain('溜めて');

  const studyHtml = renderWith(60, 100, false, 'actions', false);
  expect(studyHtml).toContain('半分以上削った（ブレイク残り 40/100）。');
});

test('small break gauge under enemy HP displays remaining value depleting to zero', () => {
  const g = new GameRuntime(createGameSave(76544));
  const monster = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 76544).monsters[4];
  g.combat = new CombatSession(g.party, monster, 0, new SeededPRNG(42), g.events);
  g.combat.enemy.maxBreak = 100;
  const opts = { open: false, targetRow: 'FRONT' as const, tier: 0, tab: 'skills' as const, playerArt: '', enemyArt: '' };

  // Untouched: 100% bar width and 100 / 100
  g.combat.enemy.breakGauge = 0;
  g.combat.enemy.breakRemaining = 0;
  let html = battleScreen(g, opts);
  expect(html).toContain('<div data-enemy-breakbar><div class="progress-track break"><span style="width:100%"></span></div></div><span data-enemy-break>100 / 100</span>');
  expect(battleInspector(g, 'enemy')!.html).toContain('<p>体幹 100 / 100</p>');

  // Partially chipped: 65% bar width and 65 / 100
  g.combat.enemy.breakGauge = 35;
  html = battleScreen(g, opts);
  expect(html).toContain('<div data-enemy-breakbar><div class="progress-track break"><span style="width:65%"></span></div></div><span data-enemy-break>65 / 100</span>');
  expect(battleInspector(g, 'enemy')!.html).toContain('<p>体幹 65 / 100</p>');

  // Almost broken: 99.99 damage still shows 1 / 100 (never 0 before break)
  g.combat.enemy.breakGauge = 99.99;
  html = battleScreen(g, opts);
  expect(html).toContain('<span data-enemy-break>1 / 100</span>');

  // Broken: 0% bar width and break status
  g.combat.enemy.breakGauge = 100;
  g.combat.enemy.breakRemaining = 20;
  html = battleScreen(g, opts);
  expect(html).toContain('<div data-enemy-breakbar><div class="progress-track break"><span style="width:0%"></span></div></div><span data-enemy-break>体勢崩し 20カウント</span>');
  expect(battleInspector(g, 'enemy')!.html).toContain('<p>体幹 0 / 100</p>');
});

test('live battle scene updates small break gauge under HP in depleting direction', async ({ page }) => {
  await page.goto('/battle-flow-lab.html?enemy=SKEL_WRAITH&response=BREAK');
  await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready', 'true');
  // Fixture starts at breakGauge = maxBreak - 1, so remaining is 1
  await expect(page.locator('[data-enemy-break]')).toHaveText(/^1 \/ \d+$/);
  const initialWidth = await page.locator('[data-enemy-breakbar] .break span').evaluate(el => parseFloat((el as HTMLElement).style.width));
  expect(initialWidth).toBeGreaterThan(0);
  expect(initialWidth).toBeLessThan(5);

  await page.getByLabel('戦闘演出の速度').selectOption('SKIP');
  await page.locator('#flow-play').click();
  await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('[data-enemy-break]')).toContainText('体勢崩し');
  const brokenWidth = await page.locator('[data-enemy-breakbar] .break span').evaluate(el => parseFloat((el as HTMLElement).style.width));
  expect(brokenWidth).toBe(0);
});
