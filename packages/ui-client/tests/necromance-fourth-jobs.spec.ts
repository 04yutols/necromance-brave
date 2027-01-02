import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { NECROMANCE_OPENING_FOURTH_JOBS_VERSION } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand, type NecromanceSave, type Operation } from '@necromance/core-runtime';
import { jobProgressionView } from '../src/necromance/JobProgressionView.js';
import { resolveAdoptedSkillIcon } from '../src/necromance/SkillIconCatalog.js';

const SHOTS_DIR = resolve(process.cwd(), '../../dist/necromance-verification/fourth-jobs-shots');

const FOURTH_SKILL_IDS = [
  'NRA_DEMON_JOB_RIFT_SAINT_CLEAVE',
  'NRA_DEMON_JOB_NETHER_GRAND_FORMATION',
  'NRA_DEMON_JOB_CHRONO_SEVER',
  'NRA_DEMON_JOB_NETHER_BASTION',
  'NRA_DEMON_JOB_OATH_CHAIN_STRIKE',
  'NRA_DEMON_JOB_SOUL_ARMY_DECREE',
  'NRA_DEMON_JOB_SOUL_ARMY_LANCE',
] as const;

const FOURTH_JOB_IDS = [
  'RIFT_SAINT',
  'NETHER_GRAND_GENERAL',
  'CHRONO_SEVERER',
  'SANCTUARY_GUARDIAN',
  'OATH_CHAMPION',
  'SOUL_ARMY_COMMANDER',
] as const;

function makeFourthJobSave(): NecromanceSave {
  let save = createNecromanceGame({
    worldId: 'FOURTH_UI_SHOT',
    seed: 20270102,
    rulesetVersion: NECROMANCE_OPENING_FOURTH_JOBS_VERSION,
  });
  const step = (operation: Operation) => {
    const n = save.revision + 1;
    save = applyNecromanceCommand(save, {
      producerId: 'UI_SHOT',
      actionSeq: n,
      commandId: `UI_SHOT_${n}`,
      expectedRevision: save.revision,
      operation,
    }).save;
  };
  step({ kind: 'OPENING_BEGIN' });
  save.progression.formLearning = { sourceResultId: 'UI_SHOT_FORM', scope: 'JOB_TIER_UNLOCKED' };
  save.progression.jobs = {
    current: 'RIFT_SAINT',
    gate: 4,
    points: {
      WARRIOR: 98,
      BREAKER_KNIGHT: 68,
      SOUL_MARSHAL: 68,
      WEDGE: 68,
      HEALER: 68,
      RIFT_KNIGHT: 80,
      GHOST_GENERAL: 80,
      TIME_WARDEN: 80,
      SANCTUARY: 80,
      OATH_HERO: 80,
      SOUL_MASTER: 80,
      RIFT_SAINT: 200, // ★8
    },
    firstGroups: [],
    recentReplay: {},
  };
  return save;
}

async function assertNoHorizontalOverflow(page: Page, viewportWidth: number) {
  const metrics = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const stage = document.querySelector<HTMLElement>('[data-opening-stage], .no-stage');
    const stageOverflow = stage ? stage.scrollWidth - stage.clientWidth : 0;
    const maxButtonRight = Math.max(
      0,
      ...Array.from(document.querySelectorAll<HTMLElement>('button'))
        .filter(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0)
        .map(el => el.getBoundingClientRect().right),
    );
    return { docOverflow, stageOverflow, maxButtonRight };
  });
  expect(metrics.docOverflow).toBeLessThanOrEqual(1);
  expect(metrics.stageOverflow).toBeLessThanOrEqual(1);
  expect(metrics.maxButtonRight).toBeLessThanOrEqual(viewportWidth + 1);
}

async function advanceToFormWindow(page: Page) {
  const battle = page.locator('[data-live-battle]');
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');
  for (let i = 0; i < 16; i++) {
    const phase = await battle.getAttribute('data-phase');
    const formState = await battle.getAttribute('data-form');
    if (phase === 'FORM_WINDOW') return 'FORM_WINDOW';
    if (formState === 'READY') return 'HERO_TURN_READY';
    if (formState === 'PREPARING') {
      const bindNeeded = await page.evaluate(() => {
        const s = (window as unknown as {
          __demonFormTrial: {
            snapshot: () => { combat?: { control?: { form?: { state?: { kind: string; heroActionId?: string | null; necromancyActionId?: string | null } } } } };
          };
        }).__demonFormTrial.snapshot();
        const st = s.combat?.control?.form?.state;
        return st?.kind === 'PREPARING' && Boolean(st.heroActionId) && !st.necromancyActionId;
      });
      if (bindNeeded) {
        await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
        const bindRow = page.locator('[data-battle-select-skill="NRA_BIND"]');
        if (await bindRow.isEnabled()) {
          await bindRow.click();
          await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
          continue;
        }
        await page.locator('[data-battle-close]').click();
      }
    }
    await page.locator('.nc-battle-actions [data-command="NRA_HERO_ATTACK"]').click();
    await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
  }
  throw new Error('Failed to reach FORM_WINDOW or READY');
}

test('all 7 fourth-job exclusive skill icons resolve as unique WebP assets', () => {
  const seen = new Set<string>();
  for (const id of FOURTH_SKILL_IDS) {
    const url = resolveAdoptedSkillIcon(id);
    expect(url, id).toBeTruthy();
    expect(url, id).toMatch(/^data:image\/webp;base64,/);
    expect(seen.has(url!), `duplicate icon for ${id}`).toBe(false);
    seen.add(url!);
  }
  expect(seen.size).toBe(7);
});

for (const viewport of [
  { width: 390, height: 844, tag: '390x844' },
  { width: 320, height: 568, tag: '320x568' },
] as const) {
  test(`job progression screen renders 4th jobs without demon-form portrait and without overflow at ${viewport.tag}`, async ({ page }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.goto('/necromance-opening.html');
    await page.waitForLoadState('networkidle');

    // 1) Locked preview at gate 3 shows unlock condition & prerequisites
    const saveLocked = makeFourthJobSave();
    saveLocked.progression.jobs!.gate = 3;
    saveLocked.progression.jobs!.current = 'RIFT_KNIGHT';
    const lockedHtml = jobProgressionView(saveLocked.progression.jobs!, true, { tier4Preview: true, save: saveLocked });
    expect(lockedHtml).toContain('data-job-tier4-preview');
    expect(lockedHtml).toContain('深度9深度ボス撃破→拠点帰還');
    expect(lockedHtml).toContain('前提：断界騎士★5');

    // 2) Unlocked gate 4 with RIFT_SAINT active (★8 / ★9)
    const save = makeFourthJobSave();
    const html = jobProgressionView(save.progression.jobs!, true, { save });
    await page.evaluate(markup => {
      document.querySelector('#nb-opening')!.innerHTML = `<div class="no-shell" data-tab="prep"><div class="no-body"><main class="no-stage nb-zero-stage" data-screen="prep" data-prep-view="jobs">${markup}</main></div></div>`;
    }, html);

    // No demon-form standing portrait on job-change screen for 4th job (only 1 normal-fallback span).
    await expect(page.locator('[data-job-art="RIFT_SAINT"]')).toHaveAttribute('data-job-art-normal-only', 'true');
    await expect(page.locator('[data-job-art="RIFT_SAINT"] span')).toHaveCount(1);
    await expect(page.locator('[data-job-change]')).toHaveCount(19);
    await expect(page.locator('[data-job-progress]')).toContainText('熟練 ★8 / ★9');
    await expect(page.locator('[data-job-progress]')).toContainText('断界剣聖');
    await expect(page.locator('[data-job-progress]')).toContainText('断界極斬');
    await expect(page.locator('[data-job-progress]')).toContainText('魂軍大令・魂軍の冥槍');

    // All 7 dedicated skill icons appear in the 4th job cards and decode cleanly.
    for (const id of FOURTH_SKILL_IDS) {
      const icon = page.locator(`[data-skill-icon="${id}"]`);
      await expect(icon).toHaveCount(1);
      const dims = await icon.evaluate(async (img: HTMLImageElement) => {
        if (!img.complete) await img.decode();
        return { w: img.naturalWidth, h: img.naturalHeight };
      });
      expect(dims).toEqual({ w: 256, h: 256 });
    }

    await assertNoHorizontalOverflow(page, viewport.width);
    await page.screenshot({ path: resolve(SHOTS_DIR, `jobs-fourth-top-${viewport.tag}.png`) });

    // Scroll to 4th job list and capture
    const firstFourth = page.locator('[data-job-change="RIFT_SAINT"]');
    await firstFourth.scrollIntoViewIfNeeded();
    await expect(firstFourth).toBeVisible();
    await assertNoHorizontalOverflow(page, viewport.width);
    await page.screenshot({ path: resolve(SHOTS_DIR, `jobs-fourth-list-${viewport.tag}.png`) });

    expect(pageErrors).toEqual([]);
  });

  test(`battle ACTIVE demon form displays 4th-job exclusive skill and executes cleanly at ${viewport.tag}`, async ({ page }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.goto('/demon-form-trial.html?candidate=FOURTH_JOBS&reset=1&motion=off');
    await expect(page.locator('[data-trial-job]')).toHaveCount(19);
    for (const id of FOURTH_JOB_IDS) {
      await expect(page.locator(`[data-trial-job="${id}"]`)).toBeVisible();
    }

    // Select RIFT_SAINT (4th job) and start boss battle
    await page.locator('[data-trial-job="RIFT_SAINT"]').click();
    await expect(page.locator('[data-trial-job="RIFT_SAINT"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-trial-job-skills]')).toContainText('断界極斬');

    await page.locator('[data-trial-fight="C"]').click();
    const trigger = await advanceToFormWindow(page);
    if (trigger === 'FORM_WINDOW') {
      await page.locator('[data-form-window-activate="true"]').click();
    } else {
      await page.locator('[data-command="form-activate"]').click();
    }

    const battle = page.locator('[data-live-battle]');
    await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

    // Open ACTIVE demon-form skill sheet (auto-opened on FORM_ACTIVATE) showing 断界極斬 with its 256x256 icon
    const demonSkillsBtn = page.locator('[data-demon-skills-btn="true"]');
    if (await demonSkillsBtn.count() > 0 && await demonSkillsBtn.isVisible()) {
      await demonSkillsBtn.click();
    }
    const skillBtn = page.locator('[data-battle-select-skill="NRA_DEMON_JOB_RIFT_SAINT_CLEAVE"]');
    await expect(skillBtn).toBeVisible();
    await expect(skillBtn).toBeEnabled();
    await expect(skillBtn).toContainText('断界極斬');
    await expect(skillBtn).toContainText('SP 22');
    const iconDims = await skillBtn.locator('[data-skill-icon="NRA_DEMON_JOB_RIFT_SAINT_CLEAVE"]').evaluate(async (img: HTMLImageElement) => {
      if (!img.complete) await img.decode();
      return { w: img.naturalWidth, h: img.naturalHeight };
    });
    expect(iconDims).toEqual({ w: 256, h: 256 });

    await assertNoHorizontalOverflow(page, viewport.width);
    await page.screenshot({ path: resolve(SHOTS_DIR, `battle-fourth-demon-skill-${viewport.tag}.png`) });

    // Execute the 4th-job exclusive skill legally
    await skillBtn.click();
    await expect.poll(async () => {
      if (await page.locator('[data-trial-settled]').count() > 0) return 'SETTLED';
      return (await battle.getAttribute('data-phase')) ?? 'NONE';
    }, { timeout: 20_000 }).toMatch(/^(FORM_WINDOW|WAITING_INPUT|SETTLED)$/);

    expect(pageErrors).toEqual([]);
  });
}
