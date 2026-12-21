import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
  NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
  necromanceBattleCues,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  type NecromanceOperation,
  type NecromanceSave,
} from '@necromance/core-runtime';
import { BattlePlayback, describeBattleCue } from '../src/necromance/BattlePlayback.js';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { projectDisplayBattle, renderDisplayBattle } from '../src/necromance/DisplayBattle.js';

function createBreakFBattleSave(rulesetVersion: string): NecromanceSave {
  let save = createNecromanceGame({
    rulesetVersion,
    worldId: 'DEPTH3_BREAK_F_DISPLAY_TEST',
    seed: 42,
  });
  let seq = 1;
  const send = (operation: NecromanceOperation) => {
    save = applyNecromanceCommand(save, {
      producerId: 'DEPTH3_BREAK_F_DISPLAY_TEST',
      actionSeq: seq,
      commandId: `DEPTH3_BREAK_F_DISPLAY_TEST_${seq}`,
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

test('direct attack cue uses boss skill name while keeping omen area strictly for telegraphs, and frenzy cue renders cleanly', () => {
  const cues = necromanceBattleCues(
    [
      {
        eventId: 'ev-direct-1',
        kind: 'ACTION_RESOLVED',
        payload: {
          actorId: 'enemy_1',
          targetId: 'hero_1',
          abilityId: 'ENEMY_ATTACK',
          damage: 145,
          effective: true,
          directAttack: true,
          directAttackPowerBps: 7500,
        },
      },
      {
        eventId: 'ev-frenzy-1',
        kind: 'BOSS_FRENZY_CHANGED',
        payload: {
          actorId: 'enemy_1',
          previousStage: 0,
          stage: 1,
          maxStage: 3,
          heroTurn: 59,
          directAttackPowerBonusBps: 5000,
          windupReductionCounts: 8,
        },
      },
      {
        eventId: 'ev-frenzy-tick-1',
        kind: 'BOSS_FRENZY_TICK',
        payload: {
          actorId: 'enemy_1',
          stage: 1,
          maxStage: 3,
          heroTurn: 59,
          tickDamageBps: 1000,
          totalDamage: 320,
          targets: [{ targetId: 'hero_1', damage: 320, remainingHp: 680 }],
        },
      },
    ],
    'hero_1',
  );
  expect(cues).toHaveLength(3);
  expect(cues[0]).toMatchObject({ kind: 'hit', abilityId: 'ENEMY_ATTACK', damage: 145, detail: 'DIRECT_ATTACK' });
  expect(cues[1]).toMatchObject({ kind: 'status', detail: 'BOSS_FRENZY:1' });
  expect(cues[2]).toMatchObject({ kind: 'status', damage: 320, detail: 'BOSS_FRENZY_TICK:1' });

  const names = (id: string) => (id === 'hero_1' ? '主人公' : '裁きの番人');
  expect(describeBattleCue(cues[0], names, id => id, '判決の一撃', '断罪の薙ぎ払い'))
    .toBe('裁きの番人（断罪の薙ぎ払い） → 主人公　被害 145');
  expect(describeBattleCue(cues[1], names, id => id, '判決の一撃', '断罪の薙ぎ払い'))
    .toBe('裁きの番人が狂暴化した（段階1）');
  expect(describeBattleCue(cues[2], names, id => id, '判決の一撃', '断罪の薙ぎ払い'))
    .toBe('裁きの番人の狂暴化の圧が味方を蝕む（味方全体 計320被害）');

  // Legacy 1.55.0 battle HTML contains no frenzy attributes or banners
  const legacySave = createBreakFBattleSave(NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION);
  const legacyHtml = tacticalBattle(legacySave, {}, false, new BattlePlayback(), true).html;
  expect(legacyHtml).not.toContain('data-boss-frenzy');
  expect(legacyHtml).not.toContain('狂暴化');

  // 1.56.0 battle with frenzy active and NO telegraph: frenzy shows in enemy HUD/status/display, omen stays idle
  const save = createBreakFBattleSave(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION);
  const enemy = save.combat!.participants.find(p => p.role === 'ENEMY')!;
  save.combat!.definition.rank = 'ELITE';
  save.combat!.control!.enemyIntent = null;
  save.combat!.control!.bossFrenzy = {
    stage: 1,
    maxStage: 3,
    activatedAtHeroTurn: 59,
    lastEscalatedAtHeroTurn: 59,
    directAttackPowerBonusBps: 5000,
    windupReductionCounts: 8,
  };
  const playback = new BattlePlayback();
  playback.cues = [
    {
      eventId: 'ev-direct-live',
      actorId: enemy.id,
      targetId: save.identity.protagonistId,
      abilityId: 'ENEMY_ATTACK',
      kind: 'hit',
      damage: 145,
      detail: 'DIRECT_ATTACK',
    },
  ];
  const liveHtml = tacticalBattle(save, {}, false, playback, true).html;
  expect(liveHtml).toContain('data-boss-frenzy-pill="true"');
  expect(liveHtml).toContain('data-boss-frenzy-banner="true"');
  expect(liveHtml).toContain('狂暴化 1');
  expect(liveHtml).toContain('直撃+50% · 溜め短縮-8');
  expect(liveHtml).toContain('data-omen-phase="idle"');
  expect(liveHtml).toContain('大技予兆なし');
  expect(liveHtml).toContain('data-cue-detail="DIRECT_ATTACK"');

  const statusHtml = tacticalBattle(save, { battlePanel: 'status', battleStatus: enemy.id }, false, playback, true).html;
  expect(statusHtml).toContain('狂暴化（段階1/3・直撃+50%・溜め短縮-8）');

  const displayHtml = renderDisplayBattle(projectDisplayBattle(save), false);
  expect(displayHtml).toContain('data-boss-frenzy="true"');
  expect(displayHtml).toContain('狂暴化（段階1/3・直撃+50%・溜め短縮-8）');
});

for (const [width, height] of [[390, 844], [320, 568]] as const) {
  test(`real screen renders boss frenzy and direct attack without mixing omen area or non-interactive glow at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto('/necromance-opening.html');
    await page.waitForSelector('#nb-opening');

    const baseSave = createBreakFBattleSave(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION);
    const enemy = baseSave.combat!.participants.find(p => p.role === 'ENEMY')!;
    const heroId = baseSave.identity.protagonistId;
    baseSave.combat!.definition.rank = 'ELITE';

    // State 1: Direct attack cue (no telegraph) + Frenzy Stage 1
    const directState = structuredClone(baseSave);
    directState.combat!.control!.enemyIntent = null;
    directState.combat!.control!.bossFrenzy = {
      stage: 1,
      maxStage: 3,
      activatedAtHeroTurn: 59,
      lastEscalatedAtHeroTurn: 59,
      directAttackPowerBonusBps: 5000,
      windupReductionCounts: 8,
    };
    const playback = new BattlePlayback();
    playback.cues = [
      {
        eventId: 'ev-direct-screen',
        actorId: enemy.id,
        targetId: heroId,
        abilityId: 'ENEMY_ATTACK',
        kind: 'hit',
        damage: 145,
        detail: 'DIRECT_ATTACK',
      },
    ];
    const directHtml = tacticalBattle(directState, {}, false, playback, true).html
      .replace('（敵の攻撃）', '（断罪の薙ぎ払い）');

    await page.evaluate(html => {
      const root = document.querySelector('#nb-opening')!;
      root.innerHTML = `<div class="no-shell" data-tab="explore"><div class="no-body">${html}</div></div>`;
    }, directHtml);

    const pill = page.locator('[data-boss-frenzy-pill="true"]');
    const banner = page.locator('[data-boss-frenzy-banner="true"]');
    const omen = page.locator('[data-omen-panel]');
    const cue = page.locator('.nt-cue [data-cue-detail="DIRECT_ATTACK"]');
    const attackBtn = page.locator('[data-command="NRA_HERO_ATTACK"]');
    const skillBtn = page.locator('[data-battle-panel="skills"]');

    await expect(pill).toBeVisible();
    await expect(pill).toContainText('狂暴化 1');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('狂暴化 段階1');
    await expect(omen).toHaveAttribute('data-omen-phase', 'idle');
    await expect(omen).toContainText('大技予兆なし');
    await expect(cue).toBeVisible();
    await expect(cue).toContainText('断罪の薙ぎ払い');
    await expect(attackBtn).toBeVisible();
    await expect(skillBtn).toBeVisible();

    // Verify no horizontal overflow and no glow (box-shadow) on non-interactive frenzy indicators
    const metrics = await page.evaluate(() => {
      const pillEl = document.querySelector('[data-boss-frenzy-pill="true"]')!;
      const bannerEl = document.querySelector('[data-boss-frenzy-banner="true"]')!;
      const pillStyle = getComputedStyle(pillEl);
      const bannerStyle = getComputedStyle(bannerEl);
      const pillRect = pillEl.getBoundingClientRect();
      const bannerRect = bannerEl.getBoundingClientRect();
      const attackRect = document.querySelector('[data-command="NRA_HERO_ATTACK"]')!.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        pillBoxShadow: pillStyle.boxShadow,
        bannerBoxShadow: bannerStyle.boxShadow,
        pillRight: pillRect.right,
        bannerRight: bannerRect.right,
        attackBottom: attackRect.bottom,
        bannerBottom: bannerRect.bottom,
        attackTop: attackRect.top,
      };
    });
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.pillBoxShadow).toBe('none');
    expect(metrics.bannerBoxShadow).toBe('none');
    expect(metrics.pillRight).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.bannerRight).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.bannerBottom).toBeLessThanOrEqual(metrics.attackTop);

    const outPathDirect = info.outputPath(`break-f-direct-frenzy-${width}x${height}.png`);
    await page.screenshot({ path: outPathDirect });
    if (process.env.DEPTH3_BREAK_F_SCREENSHOT_DIR) {
      mkdirSync(process.env.DEPTH3_BREAK_F_SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.DEPTH3_BREAK_F_SCREENSHOT_DIR, `break-f-direct-frenzy-${width}x${height}.png`) });
    }

    // State 2: Frenzy Stage 2 + Active Telegraph (verify both frenzy HUD and omen break gauge coexist cleanly)
    const omenState = structuredClone(baseSave);
    omenState.combat!.control!.bossFrenzy = {
      stage: 2,
      maxStage: 3,
      activatedAtHeroTurn: 59,
      lastEscalatedAtHeroTurn: 64,
      directAttackPowerBonusBps: 10000,
      windupReductionCounts: 12,
    };
    omenState.combat!.control!.enemyIntent = {
      kind: 'HEAVY',
      targetId: heroId,
      resolveAt: omenState.combat!.count + 24,
      breakGauge: 40,
      breakThreshold: 100,
      broken: false,
    };
    const omenHtml = tacticalBattle(omenState, {}, false, new BattlePlayback(), true).html;
    await page.evaluate(html => {
      const root = document.querySelector('#nb-opening')!;
      root.innerHTML = `<div class="no-shell" data-tab="explore"><div class="no-body">${html}</div></div>`;
    }, omenHtml);

    await expect(page.locator('[data-boss-frenzy-pill="true"]')).toContainText('狂暴化 2');
    await expect(page.locator('[data-boss-frenzy-banner="true"]')).toContainText('直撃+100% · 溜め短縮-12');
    await expect(page.locator('[data-omen-panel]')).toHaveAttribute('data-omen-phase', 'charging');
    await expect(page.locator('[data-break-gauge-remaining="60"]')).toBeVisible();

    const omenMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(omenMetrics.scrollWidth).toBeLessThanOrEqual(omenMetrics.innerWidth);

    const outPathOmen = info.outputPath(`break-f-omen-frenzy-${width}x${height}.png`);
    await page.screenshot({ path: outPathOmen });
    if (process.env.DEPTH3_BREAK_F_SCREENSHOT_DIR) {
      await page.screenshot({ path: join(process.env.DEPTH3_BREAK_F_SCREENSHOT_DIR, `break-f-omen-frenzy-${width}x${height}.png`) });
    }
  });
}
