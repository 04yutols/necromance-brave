import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION, necromanceFormTuningForVersion } from '@necromance/cardinal-engine';

const SHOTS_DIR = join(homedir(), 'workspace', 'goals', 'necromance-brave-development', 'files', 'demon-rework-shots');
const FORM_OPPORTUNITIES = necromanceFormTuningForVersion(NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION).opportunities;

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
      docClientH: document.documentElement.clientHeight,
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

/** Plays two hero turns (NRA_HERO_ATTACK + NRA_BIND) to reach READY and open FORM_WINDOW or READY on hero turn. */
async function advanceToFormReadyOrWindow(page: Page) {
  const battle = page.locator('[data-live-battle]');
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

  // Turn 1: Hero attack -> fills HERO mark (and deployed undead action may immediately fill NECROMANCY mark -> FORM_WINDOW!).
  await page.locator('.nc-battle-actions [data-command="NRA_HERO_ATTACK"]').click();
  await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);

  // If still PREPARING (e.g. solo with 0 undead), use NRA_BIND to fill NECROMANCY mark -> READY -> FORM_WINDOW!
  for (let i = 0; i < 4; i++) {
    const formState = await battle.getAttribute('data-form');
    const phase = await battle.getAttribute('data-phase');
    if (phase === 'FORM_WINDOW' || formState === 'READY') break;
    await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
    await page.locator('[data-battle-select-skill="NRA_BIND"]').click();
    await page.locator('.nc-battle-actions [data-command="NRA_BIND"]').click();
    await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
  }
}

for (const viewport of [
  { width: 390, height: 844, tag: '390x844' },
  { width: 320, height: 568, tag: '320x568' },
] as const) {
  test(`demon form interrupt flow, VFX lock, 2-tap job skill, and 1-screen layout at ${viewport.tag}`, async ({ page }) => {
    test.setTimeout(90_000);
    ensureShotsDir();
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto('/demon-form-trial.html?job=BREAKER_KNIGHT&undead=1&encounter=C&autoStart=1&reset=1&motion=on');
    const battle = page.locator('[data-live-battle]');
    await expect(battle).toBeVisible();
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

    // Fill HERO + NECROMANCY preparation marks -> FORM_WINDOW opens!
    await advanceToFormReadyOrWindow(page);
    await expect(battle).toHaveAttribute('data-form', 'READY');
    await expect(battle).toHaveAttribute('data-phase', 'FORM_WINDOW');
    await expect(battle).toHaveAttribute('data-form-window', 'true');

    const activateBtn = page.locator('[data-form-window-activate="true"]');
    const passBtn = page.locator('[data-form-window-pass="true"]');
    await expect(activateBtn).toBeVisible();
    await expect(activateBtn).toBeEnabled();
    await expect(activateBtn).toHaveAttribute('data-demon-ready', 'true');
    await expect(passBtn).toBeVisible();
    await expect(passBtn).toBeEnabled();

    // Verify FORM_WINDOW pauses auto progression stably (revision does not advance on its own).
    const revAtWindow = await battle.getAttribute('data-revision');
    await page.waitForTimeout(450);
    expect(await battle.getAttribute('data-revision')).toBe(revAtWindow);

    // Check 1-screen no-scroll / no-overlap invariant and capture FORM_WINDOW screenshot.
    const beforeSheetMetrics = await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `01-form-window-${viewport.tag}.png`) });

    // Tap 1: Press Demon Form button -> existing heart/white-flash/dark-flame VFX plays and locks input!
    // Trigger click and verify immediate VFX lock + rapid-tap rejection synchronously in-page during the lock window.
    const vfxLockCheck = await page.evaluate(() => {
      const btn = document.querySelector<HTMLButtonElement>('[data-form-window-activate="true"]')!;
      const root = document.querySelector<HTMLElement>('#nb-opening')!;
      btn.click();
      const lockedAfterClick = root.getAttribute('data-final-vfx-locked');
      const hasVfxOverlay = Boolean(document.querySelector('.nc-final-vfx[data-final-vfx="demon"]'));
      const revAfterActivate = document.querySelector('[data-live-battle]')?.getAttribute('data-revision');
      // Attempt rapid click on the first tab / action button while VFX lock is active.
      document.querySelector<HTMLButtonElement>('[data-battle-panel="directive"]')?.click();
      const sheetOpenDuringVfx = document.querySelector('[data-live-battle]')?.getAttribute('data-battle-sheet-open');
      const revAfterRapidClick = document.querySelector('[data-live-battle]')?.getAttribute('data-revision');
      return { lockedAfterClick, hasVfxOverlay, revAfterActivate, sheetOpenDuringVfx, revAfterRapidClick };
    });
    expect(vfxLockCheck.lockedAfterClick).toBe('demon');
    expect(vfxLockCheck.hasVfxOverlay).toBe(true);
    expect(Number(vfxLockCheck.revAfterActivate)).toBe(Number(revAtWindow) + 1);
    expect(vfxLockCheck.sheetOpenDuringVfx).toBe('false');
    expect(vfxLockCheck.revAfterRapidClick).toBe(vfxLockCheck.revAfterActivate);

    // Verify next turn does not advance while VFX is still running.
    await page.waitForTimeout(300);
    expect(await battle.getAttribute('data-revision')).toBe(vfxLockCheck.revAfterActivate);

    // Wait for VFX to unlock & finish fading out -> skill sheet opens automatically with purple job skill at the top!
    await expect(page.locator('#nb-opening')).not.toHaveAttribute('data-final-vfx-locked', /.+/);
    await expect(page.locator('.nc-final-vfx')).toHaveCount(0);
    await expect(battle).toHaveAttribute('data-battle-sheet-open', 'true');
    await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
    await expect(battle).toHaveAttribute('data-interrupt-pending', 'true');

    // Verify skill sheet overlays inside the field container without pushing the battlefield down.
    const duringSheetMetrics = await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    expect(duringSheetMetrics.artRect!.top).toBeLessThanOrEqual(beforeSheetMetrics.artRect!.top + 2);
    const sheetOverlayInsideField = await page.evaluate(() => {
      const sheet = document.querySelector<HTMLElement>('.nc-battle-sheet')?.getBoundingClientRect();
      const wrap = document.querySelector<HTMLElement>('.nc-battle-field-wrap')?.getBoundingClientRect();
      return Boolean(sheet && wrap && sheet.top >= wrap.top - 2 && sheet.bottom <= wrap.bottom + 2);
    });
    expect(sheetOverlayInsideField).toBe(true);

    // Verify top skill is purple BREAKER_KNIGHT job skill + SP and remaining turns shown.
    const firstSkill = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row').first();
    await expect(firstSkill).toHaveAttribute('data-demon-job-skill', 'true');
    await expect(firstSkill).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_RIFT_GREATSWORD');
    await expect(firstSkill).toHaveAttribute('data-command', 'NRA_DEMON_JOB_RIFT_GREATSWORD');
    await expect(firstSkill).toContainText('冥裂の大剣');
    await expect(page.locator('.nc-battle-sheet .nc-battle-skill-cost')).toContainText(`残り ${FORM_OPPORTUNITIES} 手`);

    // Verify purple protagonist timeline slot with interrupt tag + demon form portrait.
    const heroOrderSlot = page.locator('.nb-order ol li[data-role="PROTAGONIST"]').first();
    await expect(heroOrderSlot).toHaveAttribute('data-demon-active', 'true');
    await expect(heroOrderSlot).toHaveAttribute('data-demon-interrupt', 'true');
    await expect(heroOrderSlot.locator('.nc-order-tag')).toHaveText('割込');
    // Repeated protagonist timeline entries must NOT duplicate the interrupt tag.
    await expect(page.locator('.nb-order ol li[data-demon-interrupt="true"]')).toHaveCount(1);
    await expect(page.locator('[data-art-role="PROTAGONIST"]')).toHaveAttribute('data-shape', 'demon');
    await expect(page.locator('[data-art-role="PROTAGONIST"]')).toHaveAttribute('data-adopted-art', 'job-BREAKER_KNIGHT-form');

    await page.screenshot({ path: join(SHOTS_DIR, `02-skill-sheet-${viewport.tag}.png`) });

    // Closing the skill sheet keeps WAITING_INPUT + ACTIVE + pendingInterrupt (no cancel, no SP refund).
    const spWhileActive = await page.evaluate(() => {
      const s = (window as unknown as { __demonFormTrial: { snapshot: () => { identity: { protagonistId: string }; inventory: { resourcesByOwner: Record<string, { sp: number }> } } } }).__demonFormTrial.snapshot();
      return s.inventory.resourcesByOwner[s.identity.protagonistId].sp;
    });
    await page.locator('[data-battle-close]').click();
    await expect(battle).toHaveAttribute('data-battle-sheet-open', 'false');
    await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
    await expect(battle).toHaveAttribute('data-interrupt-pending', 'true');
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');
    const spAfterClose = await page.evaluate(() => {
      const s = (window as unknown as { __demonFormTrial: { snapshot: () => { identity: { protagonistId: string }; inventory: { resourcesByOwner: Record<string, { sp: number }> } } } }).__demonFormTrial.snapshot();
      return s.inventory.resourcesByOwner[s.identity.protagonistId].sp;
    });
    expect(spAfterClose).toBe(spWhileActive);

    // Capture screenshot of Demon Form active battlefield (portrait + purple timeline + 専用技 button).
    await assertOneScreenNoOverlap(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `03-demon-active-${viewport.tag}.png`) });

    // Re-open skill sheet and execute single-target Rift Greatsword in 1 click (2 taps from 魔神化).
    await page.locator('[data-demon-skills-btn="true"]').click();
    await expect(battle).toHaveAttribute('data-battle-sheet-open', 'true');
    const revBeforeSkill = Number(await battle.getAttribute('data-revision'));
    await page.locator('[data-battle-direct-skill="NRA_DEMON_JOB_RIFT_GREATSWORD"]').click();

    // Skill executes immediately and advances through enemy/undead turns back to normal WAITING_INPUT!
    await expect.poll(async () => Number(await battle.getAttribute('data-revision'))).toBeGreaterThan(revBeforeSkill);
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');
    await expect(battle).toHaveAttribute('data-interrupt-pending', 'false');
    await expect(page.locator('[data-form-badge]')).toContainText(`残り${FORM_OPPORTUNITIES - 1}手`);

    // Verify normal attack works right after any major VFX finishes completely.
    await expect(page.locator('#nb-opening')).not.toHaveAttribute('data-final-vfx-locked', /.+/);
    await expect(page.locator('.nc-final-vfx')).toHaveCount(0);
    const revBeforeNormal = Number(await battle.getAttribute('data-revision'));
    await page.locator('.nc-battle-actions [data-command="NRA_HERO_ATTACK"]').click();
    await expect.poll(async () => Number(await battle.getAttribute('data-revision'))).toBeGreaterThan(revBeforeNormal);
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

    expect(pageErrors).toEqual([]);
  });
}

test('HEALER multi-target selection, SOUL_MARSHAL (with & without undead), and WEDGE job skills work in trial UI', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  // 1. HEALER with undead -> multi-target selection adds target picker step.
  await page.goto('/demon-form-trial.html?job=HEALER&undead=1&encounter=C&autoStart=1&reset=1&motion=off');
  const battle = page.locator('[data-live-battle]');
  await advanceToFormReadyOrWindow(page);
  await page.locator('[data-command="form-activate"]').click();
  await expect(battle).toHaveAttribute('data-battle-sheet-open', 'true');
  const healerRow = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row').first();
  await expect(healerRow).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_AEGIS_WARD');
  await expect(healerRow).toHaveAttribute('data-demon-job-skill', 'true');
  // Multi-target: does NOT have direct data-command on list row; clicking opens target picker!
  await expect(healerRow).not.toHaveAttribute('data-command', /.+/);
  await healerRow.click();
  await expect(page.locator('[data-battle-target-sheet="true"]')).toBeVisible();
  const targetCards = page.locator('[data-battle-choose-target]');
  expect(await targetCards.count()).toBe(2);
  await targetCards.first().click();
  const revBeforeHeal = Number(await battle.getAttribute('data-revision'));
  await page.locator('.nc-battle-actions [data-command="NRA_DEMON_JOB_AEGIS_WARD"]').click();
  await expect.poll(async () => Number(await battle.getAttribute('data-revision'))).toBeGreaterThan(revBeforeHeal);
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

  // 2. SOUL_MARSHAL with undead -> Nether Decree & Soul Bolt at top of skill sheet.
  await page.goto('/demon-form-trial.html?job=SOUL_MARSHAL&undead=1&encounter=C&autoStart=1&reset=1&motion=off');
  await advanceToFormReadyOrWindow(page);
  await page.locator('[data-command="form-activate"]').click();
  const smRows = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row[data-demon-job-skill="true"]');
  await expect(smRows).toHaveCount(2);
  await expect(smRows.nth(0)).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_NETHER_DECREE');
  await expect(smRows.nth(1)).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_SOUL_BOLT');
  // Execute Nether Decree (single deployed undead -> 1 click direct execute).
  await smRows.nth(0).click();
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

  // 3. SOUL_MARSHAL solo (0 undead) -> Nether Decree disabled, Soul Bolt usable!
  await page.goto('/demon-form-trial.html?job=SOUL_MARSHAL&undead=0&encounter=C&autoStart=1&reset=1&motion=off');
  await advanceToFormReadyOrWindow(page);
  await page.locator('[data-command="form-activate"]').click();
  await expect(page.locator('[data-battle-select-skill="NRA_DEMON_JOB_NETHER_DECREE"]')).toBeDisabled();
  await expect(page.locator('[data-battle-select-skill="NRA_DEMON_JOB_SOUL_BOLT"]')).toBeEnabled();
  await page.locator('[data-battle-direct-skill="NRA_DEMON_JOB_SOUL_BOLT"]').click();
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

  // 4. WEDGE -> Eclipse Wedge at top and usable during an active charging omen.
  await page.goto('/demon-form-trial.html?job=WEDGE&undead=1&encounter=C&autoStart=1&reset=1&motion=off');
  await advanceToFormReadyOrWindow(page);
  for (let i = 0; i < 8; i++) {
    const omenPhase = await page.locator('[data-omen-panel]').getAttribute('data-omen-phase');
    const phase = await battle.getAttribute('data-phase');
    if (omenPhase === 'charging' && (phase === 'FORM_WINDOW' || await battle.getAttribute('data-form') === 'READY')) {
      break;
    }
    if (phase === 'FORM_WINDOW') {
      await page.locator('[data-form-window-pass="true"]').click();
      await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
      continue;
    }
    await page.locator('.nc-battle-actions [data-command="NRA_HERO_ATTACK"]').click();
    await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
  }
  await page.locator('[data-command="form-activate"]').click();
  const wedgeRow = page.locator('.nc-skill-sheet-list .nc-skill-sheet-row').first();
  await expect(wedgeRow).toHaveAttribute('data-battle-select-skill', 'NRA_DEMON_JOB_ECLIPSE_WEDGE');
  await expect(wedgeRow).toHaveAttribute('data-demon-job-skill', 'true');
  await wedgeRow.click();
  await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

  expect(pageErrors).toEqual([]);
});
