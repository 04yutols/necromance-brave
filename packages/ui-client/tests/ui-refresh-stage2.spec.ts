import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_CYCLE_VERSION,
  NECROMANCE_REGION_COMPLETION_VERSION,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  encodeNecromanceSave,
  necromanceDeploymentLimit,
  projectNecromanceResults,
} from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { commit, dismissIntroIfPresent, mapDeparture, raw, restoreRecord, start, state, tab } from './cycle-test-driver.js';
import { depthDoorLabel, departureRegions, observeMapUnlock } from '../src/necromance/OpeningTerrainMap.js';
import { openingView } from '../src/necromance/OpeningView.js';

const FORBIDDEN_PATTERN = /前衛|後衛|連携効果|霊力|再使用|18\/40|次の行動|Lv\.34|崩落王道|王都大門前|1,280 G/;
const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.STAGE2_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'STAGE2_TEST',
    actionSeq: seq,
    commandId: 'STAGE2_TEST_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function winCurrentBattle(save: NecromanceSave, acquireChoice: 'ACQUIRE' | 'MATERIAL' = 'ACQUIRE'): NecromanceSave {
  let s = save;
  for (let i = 0; i < 1200 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
    if (s.combat.phase === 'AUTO_PENDING') {
      s = applyOp(s, { kind: 'ADVANCE' });
    } else {
      const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
      const heroRes = s.inventory.resourcesByOwner[s.identity.protagonistId];
      const loadout = s.progression.training?.loadout;
      const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
      const abilityId = s.combat.control?.enemyIntent && equipped.includes('NRA_HERO_BREAK') && heroRes.sp >= 15
        ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK';
      s = applyOp(s, { kind: 'ACT_TACTICAL', abilityId, targetId: enemy.id, directive: null, policyChanges: {} });
    }
  }
  for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
    s = applyOp(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: acquireChoice });
  }
  return s;
}

function buildCanonicalSave(targetLevel: number, minUndead = 2, seed = 42): NecromanceSave {
  let s = createNecromanceGame({ worldId: `STAGE2_LV${targetLevel}`, seed, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  for (let sortie = 0; sortie < 25 && (s.ownership.ownedIds.length < minUndead || s.progression.hero.level < targetLevel); sortie++) {
    s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    s = winCurrentBattle(s, s.ownership.ownedIds.length < minUndead ? 'ACQUIRE' : 'MATERIAL');
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    if (sortie === 0) {
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
      s = winCurrentBattle(s, s.ownership.ownedIds.length < minUndead ? 'ACQUIRE' : 'MATERIAL');
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
    } else {
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
      s = winCurrentBattle(s, s.ownership.ownedIds.length < minUndead ? 'ACQUIRE' : 'MATERIAL');
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    }
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    if (s.ownership.deployedIds.length === 0 && s.ownership.ownedIds.length >= 1) {
      s = applyOp(s, { kind: 'PREPARE', core: s.progression.core, deployedIds: [s.ownership.ownedIds[0]] });
    }
  }
  return s;
}

function buildSyntheticStateForRender(base: NecromanceSave, heroLevel: number, unlockSlot2 = false): NecromanceSave {
  let next = structuredClone(base);
  if (unlockSlot2) {
    // Clear Collapsed Road deepest guardian so campaign version activates
    if (!next.story?.results.NBO_RETURN) {
      next = applyOp(next, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
      next = winCurrentBattle(next, 'MATERIAL');
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
      next = winCurrentBattle(next, 'MATERIAL');
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
      next = applyOp(next, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
      next = winCurrentBattle(next, 'MATERIAL');
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
      next = winCurrentBattle(next, 'MATERIAL');
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
      next = applyOp(next, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
      next = winCurrentBattle(next, 'MATERIAL');
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
      next = winCurrentBattle(next, 'MATERIAL');
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
      next = winCurrentBattle(next, 'MATERIAL');
      next = applyOp(next, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    }
    next.progression.hero = { level: heroLevel, xp: 0 };
    next.progression.necromancy = { level: Math.min(heroLevel, 15), xp: 0 };
    (next.progression.regionClears ??= {}).NR_FALLEN_CAPITAL = {
      version: NECROMANCE_REGION_COMPLETION_VERSION,
      regionId: 'NR_FALLEN_CAPITAL',
      regionLabel: '陥没した王都',
      areaId: 'EXECUTION_HALL',
      boardVersion: 'NB-AREA-BOARD-1.0.0',
      bossEncounterId: 'ENC_EXECUTION_HALL_BOSS',
      bossResultId: 'N_victory_stage2_test',
      returnEventId: 'N_event_stage2_return',
      rulesetVersion: next.rules.rulesetVersion,
      clearedAtRevision: next.revision,
    };
    let s = applyOp(next, { kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE', boardVersion: 'NB-AREA-BOARD-RTR01-1.0.0' });
    s = structuredClone(s);
    for (const id of [s.identity.protagonistId, ...s.ownership.ownedIds]) {
      s.inventory.resourcesByOwner[id] = { hp: 99999, sp: 999 };
    }
    for (const tileId of ['rtr01_milepost', 'rtr01_vanguard', 'rtr01_banner_post', 'rtr01_armored_lane', 'rtr01_milestone_tally', 'rtr01_gate_approach', 'rtr01_boss', 'rtr01_exit']) {
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId });
      if (s.combat && s.combat.phase !== 'SETTLED') s = winCurrentBattle(s, 'MATERIAL');
    }
    return s;
  }
  next.progression.hero = { level: heroLevel, xp: 0 };
  next.progression.necromancy = { level: Math.min(heroLevel, 15), xp: 0 };
  return next;
}

async function injectSave(page: Page, save: NecromanceSave) {
  await page.goto('/necromance-opening.html');
  await restoreRecord(page, { current: encodeNecromanceSave(save), generation: 1, backups: [], archives: [] });
  await page.reload();
  await dismissIntroIfPresent(page);
  await expect(tab(page, 'home')).toBeVisible();
}

async function assertCleanLayout(page: Page, label: string) {
  const check = await page.locator('#nb-opening').evaluate(root => {
    const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
    const text = root.innerText;
    return {
      overflow: stage.scrollWidth > stage.clientWidth + 1,
      scrollWidth: stage.scrollWidth,
      clientWidth: stage.clientWidth,
      text,
    };
  });
  expect(check.overflow, `${label}: horizontal overflow ${check.scrollWidth} > ${check.clientWidth}`).toBe(false);
  expect(check.text, `${label}: forbidden sample/legacy wording`).not.toMatch(FORBIDDEN_PATTERN);
  expect(check.text, `${label}: zero emojis`).not.toMatch(EMOJI_PATTERN);
}

async function saveShot(page: Page, name: string, outputDir?: string) {
  if (!outputDir) return;
  await mkdir(outputDir, { recursive: true });
  await page.screenshot({ path: join(outputDir, name), animations: 'disabled', caret: 'hide' });
}

test('all 7 screens and key states enforce current rules and exclude forbidden sample items', () => {
  const base = buildCanonicalSave(3, 2, 42);
  expect(base.ownership.ownedIds.length).toBeGreaterThanOrEqual(2);
  expect(base.progression.hero.level).toBeGreaterThanOrEqual(3);
  expect(necromanceDeploymentLimit(base)).toBe(1);

  const views = [
    ['home', openingView(base, 'home', {}, '').html],
    ['party', openingView(base, 'roster', {}, '').html],
    ['party-swap', openingView(base, 'roster', { rosterView: 'swap' }, '').html],
    ['tactics', openingView(base, 'tactics', {}, '').html],
    ['rule-edit', openingView(base, 'tactics', { tacticsView: 'edit', tacticEditIndex: '0' }, '').html],
    ['skills', openingView(base, 'prep', { prepCategory: 'training' }, '').html],
    ['skill-confirm', openingView(base, 'prep', { prepCategory: 'training', slot: 'slot2', 'loadout-slot2': 'NRA_HERO_BREAK', skillView: 'confirm' }, '').html],
  ] as const;

  for (const [name, html] of views) {
    expect(html, `${name}: forbidden wording`).not.toMatch(FORBIDDEN_PATTERN);
    expect(html, `${name}: zero emojis`).not.toMatch(EMOJI_PATTERN);
  }

  // Home must not show 探索を再開 when at hub with no active expedition
  expect(views[0][1]).not.toContain('探索を再開');
  // Party has hero + 3 undead slots (4 max), slot 2 & 3 locked at start
  expect(views[1][1]).toContain('data-party-slot="hero"');
  expect(views[1][1]).toContain('data-party-slot="1"');
  expect(views[1][1]).toContain('data-party-slot="2" data-slot-locked="true"');
  expect(views[1][1]).toContain('data-party-slot="3" data-slot-locked="true"');
  // Tactics targets undead only (no protagonist tab), fixed 5 conditions in rule-edit
  expect(views[3][1]).not.toContain(`data-tactic-unit="${base.identity.protagonistId}"`);
  expect(views[4][1]).toContain('data-rule-condition="ALWAYS"');
  expect(views[4][1]).toContain('data-rule-condition="INTENT"');
  expect(views[4][1]).toContain('data-rule-condition="ALLY_TARGETED"');
  expect(views[4][1]).toContain('data-rule-condition="ALLY_HALF_HP"');
  expect(views[4][1]).toContain('data-rule-condition="SELF_HALF_HP"');

  // Verify Lv.6 (4 slots), Lv.15 cap, and Slot 2 unlock + post-return home banner
  const lv15Unlocked = buildSyntheticStateForRender(base, 15, true);
  expect(necromanceDeploymentLimit(lv15Unlocked)).toBe(2);
  const baseResults = projectNecromanceResults(base);
  const resultsUnlocked = {
    ...baseResults,
    journeys: baseResults.journeys.map((j, idx, arr) =>
      idx === arr.length - 1 ? { ...j, deploymentUnlocked: 2 } : j,
    ),
  };
  const homeUnlockedHtml = openingView(lv15Unlocked, 'home', {}, '', resultsUnlocked).html;
  expect(homeUnlockedHtml).toContain('data-home-deployment-unlock="2"');
  expect(homeUnlockedHtml).toContain('data-hero-level="15"');
  const partyUnlockedHtml = openingView(lv15Unlocked, 'roster', {}, '', resultsUnlocked).html;
  expect(partyUnlockedHtml).not.toContain('data-party-slot="2" data-slot-locked="true"');
  expect(partyUnlockedHtml).toContain('data-party-slot="3" data-slot-locked="true"');
  const skillsLv15Html = openingView(lv15Unlocked, 'prep', { prepCategory: 'training' }, '', resultsUnlocked).html;
  expect(skillsLv15Html).toContain('data-skill-slot="4"');
  expect(skillsLv15Html).not.toContain('data-skill-slot-locked="true"');
  expect(skillsLv15Html).toContain('data-next-skill-level="17"');
  expect(skillsLv15Html).toContain('鋳止めの重楔');
  expect(skillsLv15Html).not.toContain('data-level-cap-reached');
  expect(skillsLv15Html).toContain('号令返し');
  expect(skillsLv15Html).toContain('凱旋の号令');
});

test('foundry skills render with their names and icons only in the enabled edition', () => {
  for (const [rulesetVersion, enabled] of [
    ['NB-EQUIPMENT-1.23.0', false],
    ['NB-EQUIPMENT-1.24.0', true],
  ] as const) {
    const save = createNecromanceGame({ worldId: 'FOUNDRY_UI', seed: 42, rulesetVersion });
    save.progression.hero.level = 20;
    const html = openingView(save, 'prep', { prepCategory: 'training' }, '').html;
    for (const [id, name] of [
      ['NRA_FOUNDRY_WEDGE', '鋳止めの重楔'],
      ['NRA_FOUNDRY_AEGIS', '炉守りの鉄壁'],
    ]) {
      expect(html.includes(name)).toBe(enabled);
      expect(html.includes(`data-skill-icon="${id}"`)).toBe(enabled);
    }
  }
});

test('home jobs tile shows the unlock condition and opens the current job at gate 2', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const save = createNecromanceGame({ worldId: 'HOME_JOBS', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  const legacy = structuredClone(save);
  delete legacy.progression.jobs;
  expect(openingView(legacy, 'home', {}, '').html).toContain('data-home-tile="jobs" data-facility-locked="true" disabled');
  await injectSave(page, save);
  const tile = page.locator('[data-home-tile="jobs"]');
  await expect(tile).toBeDisabled();
  await expect(tile).toHaveAccessibleDescription('深度2クリア後の帰還で解放');
  await expect(tile.locator('small')).toHaveText('深度2突破・帰還');
  await expect(page.locator('.nc-camp-mastery')).toHaveCount(0);
  await page.locator('[data-camp-growth]').click();
  const jobs = page.locator('.nc-camp-tabs [data-prep-category="jobs"]');
  await expect(jobs).toBeDisabled();
  await expect(jobs).toHaveAccessibleDescription('深度2クリア後の帰還で解放');
  await expect(jobs.locator('small')).toHaveText('深度2クリア後の帰還で解放');
  expect(await jobs.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await assertCleanLayout(page, 'locked jobs');
  await tab(page, 'home').click();

  // Render the gate fixture directly because a synthetic gate cannot pass save replay.
  save.progression.jobs!.gate = 2;
  await page.locator('.nc-home').evaluate((screen, html) => {
    const home = new DOMParser().parseFromString(html, 'text/html');
    screen.replaceWith(home.querySelector('.nc-home')!);
  }, openingView(save, 'home', {}, '').html);
  await expect(page.locator('[data-prep-category="jobs"]')).toHaveCount(1);
  await expect(tile).toBeEnabled();
  await expect(tile).toContainText('転職');
  await expect(page.locator('[data-camp-growth]')).toContainText('戦士');
  await expect(page.locator('.nc-camp-mastery')).toHaveAccessibleName('熟練度 1');
  await assertCleanLayout(page, 'unlocked jobs');
  await expect(tile).toHaveAttribute('data-prep-category', 'jobs');
  // The real save is still locked. A stale button cannot bypass the gate.
  await tile.click();
  await expect(page.locator('[data-prep-view="growth"]')).toBeVisible();
});

test('new save primary flow, all 7 screens interaction, and state coverage at 390x844 and 320x568', async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const shotDir = process.env.STAGE2_SHOT_DIR;

  // 1. Fresh new save flow: Start -> Home -> Party (reserve 0) -> Skills (2 slots)
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await expect(page.locator('[data-s2-screen="home"]')).toBeVisible();
  await expect(page.locator('[data-home-hero] img[data-adopted-art="hero-04"]')).toBeVisible();
  await expect(page.locator('[data-home-resume]')).toHaveCount(0);
  await assertCleanLayout(page, 'fresh-home-390');

  await page.locator('[data-home-tile="party"]').click();
  await expect(page.locator('[data-s2-screen="party"]')).toBeVisible();
  await expect(page.locator('[data-reserve-empty]')).toBeVisible();
  await expect(page.locator('[data-party-slot="2"][data-slot-locked="true"]')).toBeVisible();
  await expect(page.locator('[data-party-slot="3"][data-slot-locked="true"]')).toBeVisible();
  await saveShot(page, 'state-party-slot1-reserve0-390.png', shotDir);
  await assertCleanLayout(page, 'fresh-party-reserve0-390');

  await tab(page, 'home').click();
  await page.locator('[data-home-tile="skills"]').click();
  await expect(page.locator('[data-s2-screen="skills"]')).toBeVisible();
  await expect(page.locator('[data-skill-slot="1"]')).toContainText('縛魂の楔');
  await expect(page.locator('[data-skill-slot="1"] img[data-skill-icon="NRA_BIND"]')).toHaveJSProperty('naturalWidth', 128);
  await expect(page.locator('[data-skill-slot="2"]')).toHaveAttribute('data-skill-slot-empty', 'true');
  await expect(page.locator('[data-skill-slot="3"]')).toHaveAttribute('data-skill-slot-locked', 'true');
  await expect(page.locator('[data-skill-slot="4"]')).toHaveAttribute('data-skill-slot-locked', 'true');
  await saveShot(page, 'state-skills-lv1-2slots-390.png', shotDir);
  await assertCleanLayout(page, 'fresh-skills-2slots-390');

  // 2. Full 7-screen interactive flow with canonical Lv.3 save + 2 undead at 390x844 and 320x568
  const richSave = buildCanonicalSave(3, 2, 42);
  await injectSave(page, richSave);

  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    const tag = `${width}x${height}`;
    await page.setViewportSize({ width, height });

    // 01 Home
    await tab(page, 'home').click();
    await expect(page.locator('[data-s2-screen="home"]')).toBeVisible();
    await assertCleanLayout(page, `01-home-${tag}`);
    await saveShot(page, `01-home-${tag}.png`, shotDir);

    // 07 Party
    await page.locator('[data-home-tile="party"]').click();
    await expect(page.locator('[data-s2-screen="party"]')).toBeVisible();
    await assertCleanLayout(page, `07-party-${tag}`);
    await saveShot(page, `07-party-${tag}.png`, shotDir);

    // 13 Undead Swap
    await page.locator('[data-roster-open-swap="1"]').click();
    await expect(page.locator('[data-s2-screen="party-swap"]')).toBeVisible();
    await assertCleanLayout(page, `13-party-swap-${tag}`);
    await saveShot(page, `13-party-swap-${tag}.png`, shotDir);
    if (width === 390) {
      const beforeDeployed = (await state(page)).ownership.deployedIds[0];
      await page.locator('[data-run="swap-commit"]').click();
      await expect(page.locator('[data-s2-screen="party"]')).toBeVisible();
      const afterDeployed = (await state(page)).ownership.deployedIds[0];
      expect(afterDeployed).not.toBe(beforeDeployed);
    } else {
      await page.locator('[data-roster-view="overview"]').first().click();
    }

    // 08 Tactics
    await page.locator('[data-s2-screen="party"] [data-tab="tactics"]').click();
    await expect(page.locator('[data-s2-screen="tactics"]')).toBeVisible();
    await assertCleanLayout(page, `08-tactics-${tag}`);
    await saveShot(page, `08-tactics-${tag}.png`, shotDir);

    // 14 Rule Edit
    await page.locator('[data-tactic-edit-row="0"]').click();
    await expect(page.locator('[data-s2-screen="rule-edit"]')).toBeVisible();
    await assertCleanLayout(page, `14-rule-edit-${tag}`);
    await saveShot(page, `14-rule-edit-${tag}.png`, shotDir);
    if (width === 390) {
      await page.locator('[data-rule-skill="NRA_UNDEAD_GUARD"]').click();
      await expect(page.locator('[data-rule-condition="SELF_HALF_HP"]')).toBeEnabled();
      await expect(page.locator('[data-rule-condition="ALLY_HALF_HP"]')).toBeDisabled();
      await page.locator('[data-rule-condition="SELF_HALF_HP"]').click();
      await page.locator('[data-run="tactic-rule-save"]').click();
      await expect(page.locator('[data-s2-screen="tactics"]')).toBeVisible();
      const unitId = (await state(page)).ownership.deployedIds[0];
      expect((await state(page)).actors.undeadById[unitId].tactics).toEqual([
        { abilityId: 'NRA_UNDEAD_GUARD', condition: 'SELF_HALF_HP' },
      ]);
      // Test empty tactics row state by deleting the only row
      await page.locator('[data-tactic-edit-row="0"]').click();
      await page.locator('[data-tactic-delete-row="0"]').click();
      await expect(page.locator('[data-tactic-empty="true"]')).toBeVisible();
      await saveShot(page, 'state-tactics-empty-390.png', shotDir);
      // Restore species preset
      await page.locator('[data-tactic-preset="true"]').click();
      await expect(page.locator('[data-tactic-row="0"]')).toBeVisible();
    } else {
      await page.locator('[data-tactics-view="list"]').first().click();
    }

    // 10 Skills (Lv.3 has 3 slots)
    await tab(page, 'home').click();
    await page.locator('[data-home-tile="skills"]').click();
    await expect(page.locator('[data-s2-screen="skills"]')).toBeVisible();
    await expect(page.locator('[data-skill-slot="3"]')).not.toHaveAttribute('data-skill-slot-locked', 'true');
    await expect(page.locator('[data-skill-slot="4"]')).toHaveAttribute('data-skill-slot-locked', 'true');
    await assertCleanLayout(page, `10-skills-${tag}`);
    await saveShot(page, `10-skills-${tag}.png`, shotDir);

    // 15 Skill Swap Confirm
    await page.locator('[data-skill-pick-slot="2"]').click();
    await page.locator(width === 390 ? '[data-skill-pick-candidate="NRA_HERO_BREAK"]' : '[data-skill-pick-candidate="NRA_DOMINION"]').click();
    await page.locator('[data-skill-open-confirm="true"]').click();
    await expect(page.locator('[data-s2-screen="skill-confirm"]')).toBeVisible();
    await assertCleanLayout(page, `15-skill-confirm-${tag}`);
    await saveShot(page, `15-skill-confirm-${tag}.png`, shotDir);
    if (width === 390) {
      await page.locator('[data-run="equip-slot"]').click();
      await expect(page.locator('[data-s2-screen="skills"]')).toBeVisible();
      await expect(page.locator('[data-skill-slot="2"]')).toContainText('誓いの突破');
    } else {
      await page.locator('[data-skill-view="list"]').first().click();
    }
  }

  // 3. Visual verification of Lv.15 cap + Slot 2 unlocked + Post-return unlock banner in real browser styles
  await page.setViewportSize({ width: 390, height: 844 });
  const lv15Unlocked = buildSyntheticStateForRender(richSave, 15, true);
  const baseResults = projectNecromanceResults(richSave);
  const unlockedResults = {
    ...baseResults,
    journeys: baseResults.journeys.map((j, idx, arr) =>
      idx === arr.length - 1 ? { ...j, deploymentUnlocked: 2 } : j,
    ),
  };
  for (const [label, html] of [
    ['state-home-lv15-unlock2-390.png', openingView(lv15Unlocked, 'home', {}, '', unlockedResults).html],
    ['state-party-slot2-unlocked-390.png', openingView(lv15Unlocked, 'roster', {}, '', unlockedResults).html],
    ['state-skills-lv15-4slots-390.png', openingView(lv15Unlocked, 'prep', { prepCategory: 'training' }, '', unlockedResults).html],
  ] as const) {
    await page.locator('[data-opening-stage]').evaluate((stage, markup) => {
      stage.innerHTML = markup;
      stage.scrollTop = 0;
    }, html);
    await assertCleanLayout(page, label);
    await saveShot(page, label, shotDir);
  }

  // 4. Expedition away state: Home shows 探索を再開 only when away
  await injectSave(page, richSave);
  await tab(page, 'explore').click();
  await page.locator('[data-map-region]').first().click();
  await page.locator('[data-map-areas]').click();
  await page.locator('[data-route-choice="D1_ENTRY"]').click();
  await page.locator('[data-map-confirm]').click();
  await page.locator('[data-primary-action="depart-map"]').click();
  await expect(page.locator('[data-screen="explore"]')).toBeVisible();
  await tab(page, 'home').click();
  await expect(page.locator('[data-home-resume="true"]')).toBeVisible();
  await expect(page.locator('[data-home-resume="true"]')).toHaveText('探索を再開');
  await assertCleanLayout(page, 'state-home-away-resume-390');
  await saveShot(page, 'state-home-away-resume-390.png', shotDir);

  // 5. Legacy save compatibility (NB-OPENING-CYCLE with 3 slots unlocked)
  const legacySave = createNecromanceGame({ worldId: 'STAGE2_LEGACY_COMPAT', seed: 42, rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION });
  await injectSave(page, legacySave);
  await expect(page.locator('[data-s2-screen="home"]')).toBeVisible();
  await page.locator('[data-home-tile="party"]').click();
  await expect(page.locator('.nc-camp-tabs [data-tab="tactics"]')).toBeDisabled();
  await expect(page.locator('[data-s2-screen="party"]')).toBeVisible();
  await tab(page, 'home').click();
  await page.locator('[data-home-tile="skills"]').click();
  await expect(page.locator('[data-prep-view="training"]')).toBeVisible();

  expect(errors).toEqual([]);
  await writeFile(info.outputPath('stage2-report.json'), JSON.stringify({ passed: true, errors }, null, 2) + '\n');
});

function recordGateVictory(save: NecromanceSave) {
  save.story!.encounters.gate = {
    definitionId: 'ENC_FP_DEPTH_1_GATEKEEPER', instanceId: 'gate', scope: 'REPEATABLE_EXPLORATION',
    ownerId: save.identity.protagonistId, occurrence: 1, siteId: 'D1_ENTRY', outcome: 'VICTORY',
    resultId: 'gate-victory', opportunityId: null,
  };
}

test('funeral procession map, descent and skill art follow the active edition and victory', () => {
  for (const [rulesetVersion, enabled] of [['NB-EQUIPMENT-1.31.0', false], ['NB-EQUIPMENT-1.33.0', true]] as const) {
    const save = createNecromanceGame({ worldId: 'FUNERAL_UI', seed: 42, rulesetVersion });
    save.progression.hero.level = enabled ? 29 : 22;
    const training = openingView(save, 'prep', { prepCategory: 'training' }, '').html;
    for (const [id, label] of [['NRA_FUNERAL_ORDER', '葬列の号令'], ['NRA_EMBER_WEDGE', '送り火の楔']]) {
      expect(training.includes(label)).toBe(enabled);
      expect(training.includes(`data-skill-icon="${id}"`)).toBe(enabled);
    }
    const world = () => openingView(save, 'explore', {}, '').html;
    expect(world().includes('止まった葬列')).toBe(enabled);
    expect(world()).not.toContain('深度2へ降りる');
    expect(world()).not.toContain('data-map-depth=');
    const door = 'STOPPED_FUNERAL_PROCESSION_AREA_07';
    expect(depthDoorLabel(save, door)).toBe('底への扉を開く · 門番に挑む');
    const before = structuredClone(save);
    recordGateVictory(save);
    expect(world()).not.toContain('深度2へ降りる');
    expect(world().includes('data-map-depth="2" aria-pressed="false"')).toBe(enabled);
    expect(depthDoorLabel(save, door)).toBe(enabled ? '底への扉 · 門番に再戦' : '底への扉を開く · 門番に挑む');
    const below = openingView(save, 'explore', { mapDepth: '2' }, '').html;
    expect(below.includes('底なしの井戸町')).toBe(enabled);
    expect(below).not.toContain('深度1へ戻る');
    expect(below.includes('data-map-depth="1" aria-pressed="false"')).toBe(enabled);
    if (!enabled) continue;
    const values: Record<string, string> = { mapLastRegion1: 'NR_FALLEN_CAPITAL' };
    observeMapUnlock(before, save, values, false);
    expect(values.mapNotice).toBeUndefined();
    observeMapUnlock(save, save, values, true);
    expect(openingView(save, 'home', values, '').html).toContain('底への道が開いた。地図から深度2へ降りられる。');
    expect(openingView(save, 'explore', values, '').html).toContain('降下路を降りると');
    expect(values).toMatchObject({ mapDepth: '2', mapLastRegion2: 'NR_BOTTOMLESS_WELL_TOWN', mapLastRegion1: 'NR_FALLEN_CAPITAL' });
    delete values.mapNotice;
    values.mapDepth = '1';
    observeMapUnlock(save, save, values, true);
    expect(values.mapNotice).toBeUndefined();
    expect(values.mapDepth).toBe('1');
    expect(departureRegions(save, false, 2)).toEqual([]);
    expect(below).not.toContain('陥没した王都');
    expect(below).toContain('降下路の周りにできた、底へ物を落とす者たちの集落。');
    expect(below).not.toContain('data-map-summary-open');
    expect(below.match(/data-map-region-locked=/g)).toHaveLength(3);
    expect(below.match(/>未踏の地</g)).toHaveLength(3);
    expect(below.match(/data-map-route=/g)).toHaveLength(4);
    expect(below.match(/data-map-layer="mist"/g)).toHaveLength(3);
    expect(below).toContain('data-map-entrance');
    expect(below).toContain('data-terrain-depth="2"');
    expect(below).toContain('data-map-territory="NR_BOTTOMLESS_WELL_TOWN"');
    expect(below).toContain('data-map-layer="base"');
    expect(below).toContain('data-map-layer="unexplored"');
    expect(below).toContain('disabled>町へはまだ入れない');
    expect(below).toContain('class="nc-map-emblem"');
  }
});

test('depth map pins and names fit both mobile sizes', async ({ page }) => {
  await start(page);
  const save = createNecromanceGame({ worldId: 'BASIN_UI', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  recordGateVictory(save);
  const below = openingView(save, 'explore', { mapDepth: '2' }, '').html;
  await page.locator('[data-opening-stage]').evaluate((stage, html) => { stage.innerHTML = html; }, below);
  const board = page.locator('.nc-s4-map-board');
  await expect(board.locator('[data-map-entrance]')).toHaveCount(1);
  await expect(board.locator('[data-map-route]')).toHaveCount(4);
  await expect(board.locator('[data-map-territory]')).toHaveCount(4);
  await expect(board.locator('[data-map-layer="mist"]')).toHaveCount(0);
  await expect(board.getByText('未踏の地', { exact: true })).toHaveCount(0);
  await expect(board.locator('[data-current-region]')).toHaveText('底なしの井戸町');
  await expect(page.getByRole('button', { name: '地域詳細へ' })).toBeEnabled();
  await expect(page.getByRole('heading', { name: '底なしの井戸町' })).toBeVisible();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await board.evaluate(async node => Promise.all([...node.querySelectorAll('img')].map(img => img.decode())));
    expect(await board.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      const exit = node.querySelector('[data-map-entrance]')!.getBoundingClientRect();
      const town = node.querySelector('button.nc-s4-pin')!.getBoundingClientRect();
      if (exit.right > town.left && exit.left < town.right && exit.bottom > town.top) return false;
      return [...node.querySelectorAll('.nc-s4-pin img, .nc-s4-pin strong, [data-map-entrance], [data-map-territory]')].every(pin => {
        const rect = pin.getBoundingClientRect();
        return rect.left >= bounds.left && rect.top >= bounds.top && rect.right <= bounds.right && rect.bottom <= bounds.bottom;
      });
    })).toBe(true);
  }
});

async function checkCampFrame(page: Page) {
  const camp = page.locator('.nc-camp');
  await expect(camp.locator('.nc-camp-squad button')).toHaveCount(4);
  await expect(camp.locator('.nc-camp-actions button')).toHaveText([/転職/, /スキル/, /武具/, /補給/]);
  await expect(camp.locator('.nc-camp-go')).toBeInViewport({ ratio: 1 });
  await expect(camp.locator('.nc-camp-goal')).toBeInViewport({ ratio: 1 });
  const overflow = await camp.evaluate(el => {
    const frames = [document.documentElement, el.closest('[data-opening-stage]')!, el.closest('main')!, el];
    const actions = [...el.querySelectorAll('.nc-camp-actions button, .nc-camp-go')];
    return [...frames, ...actions].filter(n => n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1)
      .map(n => [n.className, n.clientHeight, n.scrollHeight, n.clientWidth, n.scrollWidth]);
  });
  expect(overflow).toEqual([]);
  await expect(page.locator('[data-world-tick]')).toHaveCount(0);
  await expect(camp).not.toContainText(/武器基準|死霊術 Lv|中核/);
}

for (const [width, height] of [[320, 568], [390, 844]] as const) {
  test(`camp B: one screen, resume, groups and request shortcuts at ${width}`, async ({ page }, info) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height });
    await start(page, 42);
    await checkCampFrame(page);
    await expect(page.locator('[data-home-tile="jobs"]')).toBeDisabled();
    await page.locator('[data-depart-direct]').click();
    await commit(page, mapDeparture);
    await tab(page, 'home').click();
    await checkCampFrame(page);
    await expect(page.locator('[data-home-away-notice]')).toContainText('未帰還');
    await page.screenshot({ path: info.outputPath(`away-${width}.png`) });
    const away = await raw(page);
    await page.locator('[data-home-resume]').click();
    await expect(page.locator('[data-exploration-mode="district-board"]')).toBeVisible();
    expect(await raw(page)).toBe(away);

    // A generated, replayable first-return save. No synthetic job gate in IndexedDB.
    const returned = buildCanonicalSave(2, 1);
    await injectSave(page, returned);
    const before = await raw(page);
    await checkCampFrame(page);
    await page.locator('[data-home-tile="supplies"]').click();
    await expect(page.locator('.nc-supply-shop')).toBeVisible();
    await page.locator('.nc-camp-tabs [data-prep-category="world"]').click();
    await expect(page.locator('[data-world-tick]')).toBeHidden();
    await page.locator('details:has([data-world-tick]) summary').click();
    await expect(page.locator('[data-world-tick]')).toBeVisible();
    await tab(page, 'home').click();
    await page.locator('[data-hero-level]').click();
    await expect(page.locator('.nc-growth-tracks dd')).toHaveCount(1);
    await expect(page.locator('[data-prep-category="formation"], [data-prep-category="weapon"]')).toHaveCount(0);
    await tab(page, 'home').click();
    await page.locator('[data-request-journal]').first().click();
    await expect(page.locator('.nc-opening-request')).toBeVisible();
    await tab(page, 'home').click();
    await page.locator('[data-request-map]').first().click();
    await expect(page.locator('[data-map-area-select][aria-pressed="true"]')).toBeVisible();
    expect(await raw(page)).toBe(before);
    await page.reload();
    await checkCampFrame(page);
    expect(await raw(page)).toBe(before);
  });
}

test('camp B: generated job gates, upper job and independent mastery after a runtime change', () => {
  const save = buildCanonicalSave(3, 2);
  // A synthetic gate has no unlock receipt. Keep the last real journey projection
  // separate, just as the slot-unlock render test above does.
  const journeys = projectNecromanceResults(save);
  // Test-only progression for rendering. Real rules perform and validate each change.
  save.progression.jobs = {
    gate: 2, current: 'WARRIOR', points: { WARRIOR: 20, BREAKER_KNIGHT: 80 }, firstGroups: [], recentReplay: {},
  };
  const advanced = applyOp(save, { kind: 'JOB_CHANGE', jobId: 'BREAKER_KNIGHT' });
  expect(openingView(advanced, 'home', {}, '', journeys).html).toContain('data-camp-job="BREAKER_KNIGHT"');
  expect(openingView(advanced, 'prep', { prepCategory: 'jobs' }, '', journeys).html).toContain('現職　破陣騎士');
  advanced.progression.jobs!.gate = 3;
  const third = applyOp(advanced, { kind: 'JOB_CHANGE', jobId: 'RIFT_KNIGHT' });
  expect(openingView(third, 'home', {}, '', journeys).html).toContain('data-camp-job="RIFT_KNIGHT"');
  expect(third.progression.jobs!.points).toEqual(save.progression.jobs.points);
  expect(third.progression.training).toEqual(save.progression.training);
  expect(third.progression.necromancy).toEqual(save.progression.necromancy);
  expect(third.progression.core).toEqual(save.progression.core);
  expect(third.progression.linkAllocation).toEqual(save.progression.linkAllocation);
  expect(third.inventory.weapon).toEqual(save.inventory.weapon);
});
