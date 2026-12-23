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
import { jobProgressionView } from '../src/necromance/JobProgressionView.js';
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
    omenState.progression.jobs!.gate = 2;
    omenState.combat!.control!.form!.state = { kind: 'PREPARING', periodId: 'prep', heroActionId: 'action', necromancyActionId: null };
    const omenHtml = tacticalBattle(omenState, {}, false, new BattlePlayback(), true).html;
    await page.evaluate(html => {
      const root = document.querySelector('#nb-opening')!;
      root.innerHTML = `<div class="no-shell" data-tab="explore"><div class="no-body">${html}</div></div>`;
    }, omenHtml);

    await expect(page.locator('[data-boss-frenzy-pill="true"]')).toContainText('狂暴化 2');
    await expect(page.locator('[data-boss-frenzy-banner="true"]')).toContainText('直撃+100% · 溜め短縮-12');
    await expect(page.locator('[data-omen-panel]')).toHaveAttribute('data-omen-phase', 'charging');
    await expect(page.locator('[data-break-gauge-remaining="60"]')).toBeVisible();

    const preparation = page.locator('[data-form-preparation]');
    await expect(preparation).toHaveText('勇済・霊未');
    await expect(preparation).toBeInViewport();
    expect((await preparation.boundingBox())!.y).toBeGreaterThanOrEqual(
      await omen.evaluate(el => el.getBoundingClientRect().bottom));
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

for (const [width, height] of [[390, 844], [320, 568]] as const) {
  test(`base job list fits and can scroll at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto('/necromance-opening.html');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    const jobs = createBreakFBattleSave(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION).progression.jobs!;
    jobs.gate = 2;
    jobs.current = 'BREAKER_KNIGHT';
    jobs.points.BREAKER_KNIGHT = 12;
    await page.evaluate(html => {
      document.querySelector('#nb-opening')!.innerHTML = `<div class="no-shell" data-tab="prep"><div class="no-body"><main class="no-stage nb-zero-stage" data-screen="prep" data-prep-view="jobs">${html}</main></div></div>`;
    }, jobProgressionView(jobs, true));
    await expect(page.locator('[data-job-change]')).toHaveCount(7);
    await expect(page.locator('[data-job-progress]')).toContainText('★5（68 pt）');
    await expect(page.locator('[data-job-change="BREAKER_KNIGHT"]')).toBeDisabled();
    await expect(page.locator('[data-job-art] span')).toHaveCount(2);
    await page.screenshot({ path: info.outputPath('jobs.png') });
    const last = page.locator('[data-job-change]').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    expect(await last.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(width);
  });
}

test('job portraits load in normal and form order including third-tier jobs and gated tier-3 teaser silhouettes', async ({ page }) => {
  await page.goto('/necromance-opening.html');
  await page.waitForLoadState('networkidle');
  const jobs = createBreakFBattleSave(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION).progression.jobs!;
  const tier12Jobs = ['WARRIOR', 'MAGE', 'WARDEN', 'BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER'] as const;
  const tier3Jobs = ['TIME_WARDEN', 'SANCTUARY', 'SOUL_MASTER', 'RIFT_KNIGHT', 'GHOST_GENERAL', 'OATH_HERO'] as const;

  // Unlocked (gate 3): all 13 jobs (1st/2nd/3rd tier) render full normal and demon-form 480x480 portraits.
  jobs.gate = 3;
  for (const current of [...tier12Jobs, ...tier3Jobs] as const) {
    await page.locator('#nb-opening').evaluate((root, html) => {
      root.innerHTML = html;
    }, jobProgressionView({ ...jobs, current }, true));
    const portraits = page.locator(`[data-job-art="${current}"] span`);
    await expect(portraits).toHaveCount(2);
    const slug = current.toLowerCase().replace('_', '-');
    for (const [index, state] of ['normal', 'form'].entries()) {
      const image = await portraits.nth(index).evaluate(async el => {
        const img = new Image();
        img.src = getComputedStyle(el).backgroundImage.slice(5, -2);
        await img.decode();
        return { src: img.src, width: img.naturalWidth, height: img.naturalHeight };
      });
      expect(image).toEqual({ src: expect.stringContaining(`/${slug}-${state}`), width: 480, height: 480 });
    }
  }

  // Gate 2 before Region 4 Area 04 return: no third-tier preview tiles shown.
  const gate2NoPreview = jobProgressionView({ ...jobs, gate: 2, current: 'BREAKER_KNIGHT' }, true);
  expect(gate2NoPreview).not.toContain('data-job-tier3-preview');

  // Gate 2 after Region 4 Area 04 return (tier3Preview: true): 6 locked teaser tiles with real silhouette images.
  await page.locator('#nb-opening').evaluate((root, html) => {
    root.innerHTML = html;
  }, jobProgressionView({ ...jobs, gate: 2, current: 'BREAKER_KNIGHT' }, true, { tier3Preview: true }));
  await expect(page.locator('[data-job-tier3-preview]')).toHaveCount(1);
  await expect(page.locator('[data-job-locked-tier="3"]')).toHaveCount(6);
  for (const id of tier3Jobs) {
    const tile = page.locator(`[data-job-preview="${id}"]`);
    await expect(tile).toBeDisabled();
    await expect(tile).toContainText('深度5で解放');
    const slug = id.toLowerCase().replace('_', '-');
    const silImage = await page.locator(`[data-job-silhouette="${id}"]`).evaluate(async el => {
      const img = new Image();
      img.src = getComputedStyle(el).backgroundImage.slice(5, -2);
      await img.decode();
      return { src: img.src, width: img.naturalWidth, height: img.naturalHeight };
    });
    expect(silImage).toEqual({ src: expect.stringContaining(`/${slug}-normal`), width: 480, height: 480 });
  }
});

test('job and form controls follow the unlocked state and keep activation attached to the selected skill', () => {
  const save = createBreakFBattleSave(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION);
  const jobs = save.progression.jobs!;
  expect(jobProgressionView(jobs, true)).toBe('');
  jobs.gate = 2;
  jobs.current = 'MAGE';
  const html = jobProgressionView(jobs, true);
  expect(html.match(/data-job-change=/g)).toHaveLength(7);
  expect(html).toContain('data-job-art="MAGE"');
  expect(html).toContain('★2（8 pt）');
  save.progression.formLearning = { scope: 'JOB_TIER_UNLOCKED', sourceResultId: 'gate' };
  const form = save.combat!.control!.form!;
  form.state = { kind: 'PREPARING', periodId: 'p', heroActionId: 'h', necromancyActionId: null };
  expect(tacticalBattle(save, {}, false, new BattlePlayback(), true).html).toContain('勇済・霊未');
  form.state = { kind: 'READY', periodId: 'p', heroActionId: 'h', necromancyActionId: 'n' };
  save.inventory.resourcesByOwner[save.identity.protagonistId].sp = 60;
  const battle = tacticalBattle(save, { battlePanel: 'skills', battleForm: 'ACTIVATE' }, false, new BattlePlayback(), true);
  expect(battle.commands.get('NRA_DEMON_STRIKE')).toMatchObject({ kind: 'ACT_FORM', mode: 'ACTIVATE' });
});
