import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { NECROMANCE_LATEST_EXECUTION_VERSION } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, encodeNecromanceSave } from '@necromance/core-runtime';
import { battleCommandSelector, openMapRegion, restoreRecord, route, skipObservedFilms, state, tab } from './cycle-test-driver.js';

// Milestone (depth 1-10) integrated acceptance, screen flow only: base ->
// preparation/jobs -> exploration -> battle -> skill sheet -> result ->
// return, at both phone sizes, with no horizontal overflow and no page
// errors. Depth-boss/gate-4 logic, demon form and A/B/C regressions are
// covered by their own suites; this ties the screens together in one run
// and leaves screenshots for visual inspection. iPhone Safari on a real
// device is not covered here (Chromium only).

const SHOTS_DIR = resolve(process.cwd(), '../../dist/necromance-verification/milestone-shots');

async function assertNoHorizontalOverflow(page: Page, viewportWidth: number) {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const stage = document.querySelector<HTMLElement>('[data-opening-stage], .no-stage');
    const maxButtonRight = Math.max(
      0,
      ...Array.from(document.querySelectorAll<HTMLElement>('button'))
        .filter(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0)
        .map(el => el.getBoundingClientRect().right),
    );
    return {
      docOverflow: doc.scrollWidth - doc.clientWidth,
      stageOverflow: stage ? stage.scrollWidth - stage.clientWidth : 0,
      maxButtonRight,
    };
  });
  expect(metrics.docOverflow).toBeLessThanOrEqual(1);
  expect(metrics.stageOverflow).toBeLessThanOrEqual(1);
  expect(metrics.maxButtonRight).toBeLessThanOrEqual(viewportWidth + 1);
}

for (const viewport of [
  { width: 390, height: 844, tag: '390x844' },
  { width: 320, height: 568, tag: '320x568' },
] as const) {
  test(`milestone screen flow base/prep/explore/battle/skills/result/return at ${viewport.tag}`, async ({ page }) => {
    test.setTimeout(180_000);
    mkdirSync(SHOTS_DIR, { recursive: true });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));
    const shot = async (name: string) => {
      await assertNoHorizontalOverflow(page, viewport.width);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${name}-${viewport.tag}.png`) });
    };

    // Base (home): inject a replay-legal begun save so the flow does not
    // depend on intro-skip timing; every screen after this is driven
    // through the real UI.
    const fresh = createNecromanceGame({ worldId: 'MILESTONE_FLOW', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
    const begun = applyNecromanceCommand(fresh, {
      producerId: 'MILESTONE_FLOW', actionSeq: 1, commandId: 'MILESTONE_FLOW_1',
      expectedRevision: fresh.revision, operation: { kind: 'OPENING_DISMISS_PROLOGUE' },
    }).save;
    await skipObservedFilms(page);
    await page.goto('/necromance-opening.html');
    await restoreRecord(page, { current: encodeNecromanceSave(begun), generation: 1, backups: [], archives: [] });
    await page.reload();
    await page.waitForLoadState('networkidle');
    // Save replay validation on boot can exceed the default expect
    // timeout on a loaded machine; the assertion itself is unchanged.
    await expect(tab(page, 'home')).toBeVisible({ timeout: 60000 });
    await shot('01-base');

    // Preparation entry (job change itself is locked until the first depth
    // breakthrough; the skills facility opens the same prep screen)
    await page.locator('[data-home-tile="skills"]').click();
    await expect(page.locator('[data-prep-view]').first()).toBeVisible();
    await shot('02-prep');

    // Exploration: depart to the first district board
    await page.locator('nav [data-tab="explore"]').click();
    await openMapRegion(page);
    await route(page, 'D1_ENTRY');
    await expect(page.locator('[data-district-fixed], [data-exploration-mode]').first()).toBeVisible();
    await shot('03-exploration');

    // Battle: first encounter, then open the skill sheet
    await route(page, 'NBO_ENCOUNTER_FIRST');
    await expect(page.locator('[data-live-battle]')).toBeVisible();
    await shot('04-battle');
    const skillsPanel = page.locator('[data-battle-panel="skills"]');
    if (await skillsPanel.count()) {
      await skillsPanel.click();
      await expect(page.locator('[data-battle-select-skill]').first()).toBeVisible();
      await shot('05-skill-sheet');
      const close = page.locator('[data-battle-close]');
      if (await close.count()) await close.click();
    }

    // Fight to settlement with normal attacks only (opening wolf).
    for (let i = 0; i < 60; i++) {
      const s = await state(page);
      if (!s.combat || s.combat.phase === 'SETTLED') break;
      if (s.combat.phase === 'AUTO_PENDING') {
        await page.waitForTimeout(250);
        continue;
      }
      const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
      const selector = await battleCommandSelector(page, 'NRA_HERO_ATTACK', enemy.id);
      const before = (await state(page)).revision;
      await page.locator(selector).click();
      await expect.poll(async () => (await state(page)).revision).toBeGreaterThan(before);
    }
    const settled = await state(page);
    expect(settled.combat?.phase).toBe('SETTLED');
    expect(settled.combat?.outcome).toBe('VICTORY');
    await shot('06-result');

    // Resolve any pending body choice as material, then return to base.
    for (const opp of settled.ownership.opportunities.filter(o => o.choice === null)) {
      await route(page, `${opp.opportunityId}_MATERIAL`).catch(async () => {
        await route(page, `${opp.opportunityId}_ACQUIRE`);
      });
    }
    await route(page, 'return');
    await expect(page.getByRole('region', { name: '冒険の成果' })).toBeVisible();
    await shot('07-return-report');

    expect(pageErrors).toEqual([]);
  });
}
