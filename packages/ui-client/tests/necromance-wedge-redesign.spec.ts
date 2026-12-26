import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const SHOTS_DIR = join(homedir(), 'workspace', 'goals', 'necromance-brave-development', 'files', 'wedge-redesign-shots');

function ensureShotsDir() {
  mkdirSync(SHOTS_DIR, { recursive: true });
}

async function assertOneScreenLayout(page: Page, viewportWidth: number, viewportHeight: number) {
  const metrics = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-opening-stage]');
    const battle = document.querySelector<HTMLElement>('[data-live-battle]');
    const controls = document.querySelector<HTMLElement>('[data-battle-controls]');
    const omen = document.querySelector<HTMLElement>('[data-omen-panel]');
    const rect = (el: HTMLElement | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    return {
      docScrollH: document.documentElement.scrollHeight,
      stageScrollH: stage?.scrollHeight ?? 0,
      stageClientH: stage?.clientHeight ?? 0,
      battleScrollH: battle?.scrollHeight ?? 0,
      battleClientH: battle?.clientHeight ?? 0,
      controlsRect: rect(controls),
      omenRect: rect(omen),
    };
  });
  expect(metrics.docScrollH).toBeLessThanOrEqual(viewportHeight + 2);
  expect(metrics.stageScrollH).toBeLessThanOrEqual(metrics.stageClientH + 2);
  expect(metrics.battleScrollH).toBeLessThanOrEqual(metrics.battleClientH + 2);
  expect(metrics.omenRect).not.toBeNull();
  expect(metrics.controlsRect).not.toBeNull();
  expect(metrics.controlsRect!.bottom).toBeLessThanOrEqual(viewportHeight + 2);
  expect(metrics.controlsRect!.right).toBeLessThanOrEqual(viewportWidth + 2);
}

for (const viewport of [
  { width: 390, height: 844, tag: '390x844' },
  { width: 320, height: 568, tag: '320x568' },
] as const) {
  test(`Candidate B wedge disruption UI badges (妨害済み / 耐性中 / 残りゲージ) and blocked skill sheet at ${viewport.tag}`, async ({ page }) => {
    test.setTimeout(90_000);
    ensureShotsDir();
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.goto('/demon-form-trial.html?candidate=B&job=WEDGE&undead=0&encounter=C&autoStart=1&reset=1&motion=off');
    const battle = page.locator('[data-live-battle]');
    await expect(battle).toBeVisible();
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

    // Wait for an active unbroken omen on hero turn
    for (let i = 0; i < 8; i++) {
      const phase = await battle.getAttribute('data-phase');
      if (phase === 'FORM_WINDOW') {
        await page.locator('[data-form-window-pass="true"]').click();
        await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
        continue;
      }
      const omenPhase = await page.locator('[data-omen-panel]').getAttribute('data-omen-phase');
      if (omenPhase === 'charging') break;
      await page.locator('.nc-battle-actions [data-command="NRA_HERO_ATTACK"]').click();
      await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
    }

    await expect(page.locator('[data-omen-panel]')).toHaveAttribute('data-omen-phase', 'charging');
    await expect(page.locator('[data-omen-panel] .nc-break-gauge-head')).toContainText('ブレイク');
    await expect(page.locator('[data-omen-panel] .nc-omen-badge')).toContainText('残り');

    // Cast normal wedge (NRA_BIND) on the active omen
    await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
    await page.locator('[data-battle-select-skill="NRA_BIND"]').click();
    await page.locator('.nc-battle-actions [data-command="NRA_BIND"]').click();

    // Advance past any FORM_WINDOW to next WAITING_INPUT while omen is still charging
    await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
    for (let i = 0; i < 4; i++) {
      const phase = await battle.getAttribute('data-phase');
      if (phase !== 'FORM_WINDOW') break;
      await page.locator('[data-form-window-pass="true"]').click();
      await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
    }

    // Omen panel displays 妨害済み, 耐性中, and remaining break gauge cleanly in 1 screen
    const omenPanel = page.locator('[data-omen-panel]');
    await expect(omenPanel.locator('[data-omen-disrupted="true"]')).toContainText('妨害済み');
    await expect(omenPanel.locator('[data-omen-immune="true"]')).toContainText('耐性中');
    await expect(omenPanel.locator('.nc-omen-badge')).toContainText('残り');
    await assertOneScreenLayout(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `01-omen-disrupted-${viewport.tag}.png`) });

    // Open skill sheet: NRA_BIND is disabled with reason 'この予兆は妨害済み'
    await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
    const bindRow = page.locator('.nc-skill-sheet-row[data-battle-select-skill="NRA_BIND"]');
    await expect(bindRow).toBeVisible();
    await expect(bindRow).toBeDisabled();
    await expect(bindRow).toContainText('この予兆は妨害済み');
    await assertOneScreenLayout(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `02-skill-sheet-blocked-${viewport.tag}.png`) });

    // Open status tab to confirm enemy status also displays 妨害済み and remaining break gauge
    await page.locator('[data-battle-controls] [data-battle-panel="status"]').click();
    const enemyChip = page.locator('.nc-unit-chip[data-role="ENEMY"]');
    if (await enemyChip.count()) await enemyChip.click();
    await expect(page.locator('.nc-status-effects')).toContainText('妨害済み');
    await expect(page.locator('.nc-status-effects')).toContainText('ブレイクゲージ');
    await assertOneScreenLayout(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `03-status-enemy-disrupted-${viewport.tag}.png`) });

    expect(pageErrors).toEqual([]);
  });

  test(`Stage 2 Healer Aegis Ward omen-bound badge and recast lock at ${viewport.tag}`, async ({ page }) => {
    test.setTimeout(90_000);
    ensureShotsDir();
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.goto('/demon-form-trial.html?candidate=STAGE2&job=HEALER&undead=0&encounter=C&autoStart=1&reset=1&motion=off');
    const battle = page.locator('[data-live-battle]');
    await expect(battle).toBeVisible();
    await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');

    // Step until Demon Form activates during an unbroken omen (activate on FORM_WINDOW or HERO_TURN once READY).
    let formActiveOnOmen = false;
    for (let i = 0; i < 20; i++) {
      const phase = await battle.getAttribute('data-phase');
      if (phase === 'FORM_WINDOW') {
        const omenPhase = await page.locator('[data-omen-panel]').getAttribute('data-omen-phase');
        const activateBtn = page.locator('[data-form-window-activate="true"]');
        if (omenPhase === 'charging' && await activateBtn.isEnabled()) {
          await activateBtn.click();
          await expect(battle).toHaveAttribute('data-phase', 'WAITING_INPUT');
          formActiveOnOmen = true;
          break;
        }
        await page.locator('[data-form-window-pass="true"]').click();
        await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
        continue;
      }
      const formAttr = await battle.getAttribute('data-form');
      const omenPhase = await page.locator('[data-omen-panel]').getAttribute('data-omen-phase');
      if (formAttr === 'ACTIVE' && omenPhase === 'charging') {
        formActiveOnOmen = true;
        break;
      }
      if (formAttr === 'READY' && omenPhase === 'charging') {
        const demonBtn = page.locator('[data-command="form-activate"]');
        if (await demonBtn.count() && await demonBtn.isEnabled()) {
          await demonBtn.click();
          await expect(battle).toHaveAttribute('data-form', 'ACTIVE');
          formActiveOnOmen = true;
          break;
        }
      }
      // Alternate hero attack and NRA_BIND (when not charging) or attack to build HERO + NECROMANCY form contributions
      const formState = await battle.getAttribute('data-form');
      if (formState === 'PREPARING' && omenPhase !== 'charging') {
        await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
        const bindRow = page.locator('[data-battle-select-skill="NRA_BIND"]');
        if (await bindRow.count() && await bindRow.isEnabled()) {
          await bindRow.click();
          await page.locator('.nc-battle-actions [data-command="NRA_BIND"]').click();
          await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
          continue;
        }
        const closeBtn = page.locator('[data-battle-close]');
        if (await closeBtn.count()) await closeBtn.click();
      }
      await page.locator('.nc-battle-actions [data-command="NRA_HERO_ATTACK"]').click();
      await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
    }
    expect(formActiveOnOmen).toBe(true);

    // Demon Form activation opens the skill sheet automatically; open it only if not already open.
    const aegisRow = page.locator('[data-battle-select-skill="NRA_DEMON_JOB_AEGIS_WARD"]');
    if (!(await aegisRow.isVisible())) {
      await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
    }
    await expect(aegisRow).toBeVisible();
    await expect(aegisRow).toBeEnabled();
    await expect(aegisRow).toContainText('予兆結界 55%軽減');
    await aegisRow.click();
    const confirmBtn = page.locator('.nc-battle-actions [data-command="NRA_DEMON_JOB_AEGIS_WARD"]');
    if (await confirmBtn.count() && await confirmBtn.isVisible()) {
      await confirmBtn.click();
    }

    await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
    for (let i = 0; i < 4; i++) {
      const phase = await battle.getAttribute('data-phase');
      if (phase !== 'FORM_WINDOW') break;
      await page.locator('[data-form-window-pass="true"]').click();
      await expect(battle).toHaveAttribute('data-phase', /^(FORM_WINDOW|WAITING_INPUT)$/);
    }

    // Omen panel displays 冥護結界 55%軽減 badge cleanly in 1 screen
    const omenPanel = page.locator('[data-omen-panel]');
    await expect(omenPanel.locator('[data-omen-aegis-bound="true"]')).toContainText('冥護結界 55%軽減');
    await assertOneScreenLayout(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `04-healer-aegis-omen-bound-${viewport.tag}.png`) });

    // Re-open skill sheet: NRA_DEMON_JOB_AEGIS_WARD is disabled for the same omen+target
    if (!(await aegisRow.isVisible())) {
      await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
    }
    await expect(aegisRow).toBeDisabled();
    await expect(aegisRow).toContainText('この予兆の同対象には詠唱済み');
    await assertOneScreenLayout(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `05-healer-aegis-recast-locked-${viewport.tag}.png`) });

    // Open status tab to confirm protagonist shows 冥護の結界 detail cleanly in 1 screen
    await page.locator('[data-battle-controls] [data-battle-panel="status"]').click();
    const heroChip = page.locator('.nc-unit-chip[data-role="PROTAGONIST"]');
    if (await heroChip.count()) await heroChip.click();
    await expect(page.locator('.nc-status-effects')).toContainText('冥護の結界');
    await expect(page.locator('.nc-status-effects')).toContainText('55% 軽減');
    await assertOneScreenLayout(page, viewport.width, viewport.height);
    await page.screenshot({ path: join(SHOTS_DIR, `06-healer-aegis-status-${viewport.tag}.png`) });

    expect(pageErrors).toEqual([]);
  });
}
