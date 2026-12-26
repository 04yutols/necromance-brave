import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const SHOTS_DIR = join(homedir(), 'workspace', 'goals', 'necromance-brave-development', 'files', 'demon-rework-prc-shots');

function ensureShotsDir() {
  mkdirSync(SHOTS_DIR, { recursive: true });
}

async function assertOneScreenNoOverlap(page: Page, viewportWidth: number, viewportHeight: number) {
  const metrics = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-opening-stage]');
    const battle = document.querySelector<HTMLElement>('[data-live-battle]');
    const order = document.querySelector<HTMLElement>('.nb-order');
    const art = document.querySelector<HTMLElement>('.nc-battle-art');
    const controls = document.querySelector<HTMLElement>('[data-battle-controls]');
    const allies = Array.from(document.querySelectorAll<HTMLElement>('.nc-arena-allies .nb-unit'));
    const enemy = document.querySelector<HTMLElement>('.nc-arena-enemy .nb-unit');
    const rect = (el: HTMLElement | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const allyRects = allies.map(a => rect(a)!);
    const enemyRect = rect(enemy);
    const overlap = Boolean(
      enemyRect && allyRects.some(a =>
        a.right > enemyRect.left + 2 &&
        a.left < enemyRect.right - 2 &&
        a.bottom > enemyRect.top + 2 &&
        a.top < enemyRect.bottom - 2,
      ),
    );
    return {
      docScrollH: document.documentElement.scrollHeight,
      stageScrollH: stage?.scrollHeight ?? 0,
      stageClientH: stage?.clientHeight ?? 0,
      battleScrollH: battle?.scrollHeight ?? 0,
      battleClientH: battle?.clientHeight ?? 0,
      orderRect: rect(order),
      artRect: rect(art),
      controlsRect: rect(controls),
      overlap,
    };
  });
  expect(metrics.docScrollH).toBeLessThanOrEqual(viewportHeight + 2);
  expect(metrics.stageScrollH).toBeLessThanOrEqual(metrics.stageClientH + 2);
  expect(metrics.battleScrollH).toBeLessThanOrEqual(metrics.battleClientH + 2);
  expect(metrics.overlap).toBe(false);
  expect(metrics.orderRect).not.toBeNull();
  expect(metrics.artRect).not.toBeNull();
  expect(metrics.controlsRect).not.toBeNull();
  expect(metrics.controlsRect!.bottom).toBeLessThanOrEqual(viewportHeight + 2);
  expect(metrics.controlsRect!.right).toBeLessThanOrEqual(viewportWidth + 2);
  return metrics;
}

async function waitAfterSkillCast(page: Page) {
  await expect.poll(async () => {
    if (await page.locator('[data-trial-settled]').count() > 0) return 'SETTLED';
    const battle = page.locator('[data-live-battle]');
    if (await battle.count() === 0) return 'NONE';
    return (await battle.getAttribute('data-phase')) ?? 'NONE';
  }, { timeout: 20_000 }).toMatch(/^(FORM_WINDOW|WAITING_INPUT|SETTLED)$/);
}

async function advanceToFormWindow(page: Page, wantChargingOmen = false) {
  const battle = page.locator('[data-live-battle]');
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');
  for (let i = 0; i < 12; i++) {
    const phase = await battle.getAttribute('data-phase');
    const formState = await battle.getAttribute('data-form');
    const omenPhase = await page.locator('[data-omen-panel]').getAttribute('data-omen-phase');
    if (phase === 'FORM_WINDOW' && (!wantChargingOmen || omenPhase === 'charging')) {
      return 'FORM_WINDOW';
    }
    if (phase === 'FORM_WINDOW') {
      await page.locator('[data-form-window-pass="true"]').click();
      await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
      continue;
    }
    if (formState === 'READY' && (!wantChargingOmen || omenPhase === 'charging')) {
      return 'HERO_TURN_READY';
    }
    if (formState === 'PREPARING') {
      const bindNeeded = await page.evaluate(() => {
        const s = (window as unknown as { __demonFormTrial: { snapshot: () => { combat?: { control?: { form?: { state?: { kind: string; heroActionId?: string | null; necromancyActionId?: string | null } } } } } } }).__demonFormTrial.snapshot();
        const st = s.combat?.control?.form?.state;
        return st?.kind === 'PREPARING' && Boolean(st.heroActionId) && !st.necromancyActionId;
      });
      if (bindNeeded) {
        await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
        const bindRow = page.locator('[data-battle-select-skill="NRA_BIND"]');
        if (await bindRow.isEnabled()) {
          await bindRow.click();
          await page.locator('.nc-battle-actions [data-command="NRA_BIND"]').click();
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

const ALL_13_JOBS = [
  'WARRIOR', 'MAGE', 'WARDEN',
  'BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER',
  'RIFT_KNIGHT', 'GHOST_GENERAL', 'TIME_WARDEN', 'SANCTUARY', 'SOUL_MASTER', 'OATH_HERO',
] as const;

test('demon-form-trial.html lists and switches all 13 jobs cleanly with provisional skill descriptions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const pageErrors: string[] = [];
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto('/demon-form-trial.html?reset=1&motion=off');
  const jobButtons = page.locator('[data-trial-job]');
  await expect(jobButtons).toHaveCount(13);

  for (const jobId of ALL_13_JOBS) {
    const btn = page.locator(`[data-trial-job="${jobId}"]`);
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    const skillItems = page.locator('[data-trial-job-skills] li');
    expect(await skillItems.count()).toBeGreaterThanOrEqual(1);
    await expect(page.locator('[data-trial-job-skills]')).toContainText('仮数値 provisional');
  }
  expect(pageErrors).toEqual([]);
});

for (const viewport of [
  { width: 390, height: 844, tag: '390x844' },
  { width: 320, height: 568, tag: '320x568' },
] as const) {
  test(`PR C representative Tier 1 (WARDEN) and Tier 3 (RIFT_KNIGHT, SANCTUARY) interrupt window & skill sheet at ${viewport.tag}`, async ({ page }) => {
    test.setTimeout(120_000);
    ensureShotsDir();
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    // 1. Tier 1 representative: WARDEN (守護兵) — interrupt window, skill sheet, multi-target picker
    await page.goto('/demon-form-trial.html?job=WARDEN&undead=1&encounter=C&autoStart=1&reset=1&motion=off');
    const battle = page.locator('[data-live-battle]');
    await expect(battle).toBeVisible();
    const wardenReady = await advanceToFormWindow(page, false);
    await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    if (wardenReady === 'FORM_WINDOW') {
      await expect(page.locator('[data-form-window-activate="true"]')).toHaveAttribute('data-demon-ready', 'true');
    }
    await page.screenshot({ path: join(SHOTS_DIR, `01-warden-window-${viewport.tag}.png`) });

    await page.locator('[data-command="form-activate"]').click();
    await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
    await expect(battle).toHaveAttribute('data-battle-sheet-open', 'true');
    await expect(page.locator('[data-art-role="PROTAGONIST"]')).toHaveAttribute('data-adopted-art', 'job-WARDEN-form');
    const shieldRow = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row').first();
    await expect(shieldRow).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_DEMON_SHIELD');
    await expect(shieldRow).toHaveAttribute('data-demon-job-skill', 'true');
    await expect(shieldRow).toContainText('冥盾');
    await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `02-warden-skills-${viewport.tag}.png`) });

    // Multi-target picker for WARDEN (hero + 1 undead)
    await shieldRow.click();
    await expect(page.locator('[data-battle-target-sheet="true"]')).toBeVisible();
    expect(await page.locator('[data-battle-choose-target]').count()).toBe(2);
    await page.locator('[data-battle-choose-target]').first().click();
    await page.locator('.nc-battle-actions [data-command="NRA_DEMON_JOB_DEMON_SHIELD"]').click();
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

    // 2. Tier 3 representative: RIFT_KNIGHT (断界騎士) — interrupt window + purple 断界斬 skill sheet + 2-tap direct execute
    await page.goto('/demon-form-trial.html?job=RIFT_KNIGHT&undead=1&encounter=C&autoStart=1&reset=1&motion=off');
    await expect(battle).toBeVisible();
    await advanceToFormWindow(page, false);
    await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `03-rift-knight-window-${viewport.tag}.png`) });

    await page.locator('[data-command="form-activate"]').click();
    await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
    await expect(battle).toHaveAttribute('data-battle-sheet-open', 'true');
    await expect(page.locator('[data-art-role="PROTAGONIST"]')).toHaveAttribute('data-adopted-art', 'job-RIFT_KNIGHT-form');
    const cleaveRow = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row').first();
    await expect(cleaveRow).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_RIFT_CLEAVE');
    await expect(cleaveRow).toHaveAttribute('data-demon-job-skill', 'true');
    await expect(cleaveRow).toContainText('断界斬');
    await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `04-rift-knight-skills-${viewport.tag}.png`) });

    await page.locator('[data-battle-direct-skill="NRA_DEMON_JOB_RIFT_CLEAVE"]').click();
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

    // 3. Tier 3 representative: SANCTUARY (聖域の治癒師) — party-wide 冥聖域 during charging omen + recast lock
    await page.goto('/demon-form-trial.html?job=SANCTUARY&undead=2&encounter=C&autoStart=1&reset=1&motion=off');
    await expect(battle).toBeVisible();
    await advanceToFormWindow(page, true);
    await page.locator('[data-command="form-activate"]').click();
    await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
    await expect(page.locator('[data-art-role="PROTAGONIST"]')).toHaveAttribute('data-adopted-art', 'job-SANCTUARY-form');
    const sancRow = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row').first();
    await expect(sancRow).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_NETHER_SANCTUARY');
    await expect(sancRow).toContainText('冥聖域');
    await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `05-sanctuary-skills-${viewport.tag}.png`) });

    await page.locator('[data-battle-direct-skill="NRA_DEMON_JOB_NETHER_SANCTUARY"]').click();
    await waitAfterSkillCast(page);
    expect(pageErrors).toEqual([]);
  });
}

test('remaining new jobs (WARRIOR, MAGE, GHOST_GENERAL, TIME_WARDEN, SOUL_MASTER 2u & solo, OATH_HERO) execute cleanly in trial UI', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const pageErrors: string[] = [];
  page.on('pageerror', err => pageErrors.push(err.message));
  const battle = page.locator('[data-live-battle]');

  const directJobs = [
    { job: 'WARRIOR', ability: 'NRA_DEMON_JOB_DEMON_BLADE', undead: 1, wantOmen: false },
    { job: 'MAGE', ability: 'NRA_DEMON_JOB_NETHER_FLAME', undead: 1, wantOmen: false },
    { job: 'GHOST_GENERAL', ability: 'NRA_DEMON_JOB_PHANTOM_FORMATION', undead: 2, wantOmen: false },
    { job: 'TIME_WARDEN', ability: 'NRA_DEMON_JOB_CHRONO_CHAINS', undead: 1, wantOmen: true },
    { job: 'OATH_HERO', ability: 'NRA_DEMON_JOB_OATH_TWIN_STRIKE', undead: 1, wantOmen: false },
  ] as const;

  for (const item of directJobs) {
    await page.goto(`/demon-form-trial.html?job=${item.job}&undead=${item.undead}&encounter=C&autoStart=1&reset=1&motion=off`);
    await expect(battle).toBeVisible();
    await advanceToFormWindow(page, item.wantOmen);
    await page.locator('[data-command="form-activate"]').click();
    await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
    const row = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row').first();
    await expect(row).toHaveAttribute('data-battle-select-skill', item.ability);
    await expect(row).toBeEnabled();
    await page.locator(`[data-battle-direct-skill="${item.ability}"]`).click();
    await waitAfterSkillCast(page);
  }

  // SOUL_MASTER with 2 undead -> multi-target picker for 死霊軍令
  await page.goto('/demon-form-trial.html?job=SOUL_MASTER&undead=2&encounter=C&autoStart=1&reset=1&motion=off');
  await advanceToFormWindow(page, false);
  await page.locator('[data-command="form-activate"]').click();
  const smRows = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row[data-demon-job-skill="true"]');
  await expect(smRows).toHaveCount(2);
  await expect(smRows.nth(0)).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_UNDEAD_COMMAND');
  await expect(smRows.nth(1)).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_COMMAND_LANCE');
  await smRows.nth(0).click();
  await expect(page.locator('[data-battle-target-sheet="true"]')).toBeVisible();
  expect(await page.locator('[data-battle-choose-target]').count()).toBe(2);
  await page.locator('[data-battle-choose-target]').first().click();
  await page.locator('.nc-battle-actions [data-command="NRA_DEMON_JOB_UNDEAD_COMMAND"]').click();
  await waitAfterSkillCast(page);

  // SOUL_MASTER solo (0 undead) -> 死霊軍令 disabled, 統率の冥槍 usable
  await page.goto('/demon-form-trial.html?job=SOUL_MASTER&undead=0&encounter=C&autoStart=1&reset=1&motion=off');
  await advanceToFormWindow(page, false);
  await page.locator('[data-command="form-activate"]').click();
  await expect(page.locator('[data-battle-select-skill="NRA_DEMON_JOB_UNDEAD_COMMAND"]')).toBeDisabled();
  await expect(page.locator('[data-battle-select-skill="NRA_DEMON_JOB_COMMAND_LANCE"]')).toBeEnabled();
  await page.locator('[data-battle-direct-skill="NRA_DEMON_JOB_COMMAND_LANCE"]').click();
  await waitAfterSkillCast(page);

  expect(pageErrors).toEqual([]);
});
