import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = process.env.BELL_MIDBOSS_SCREENSHOT_DIR;

async function assertNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test('390px: Bell Tower mid-boss telegraph, defend mitigation, reset, bind -> interrupt immunity -> save/resume -> defend', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');

  const intent = page.locator('[data-intent]');
  await expect(intent).toBeVisible();
  await expect(intent).toContainText('鐘撃');
  await expect(page.locator('[data-intent-target]')).toHaveText('主人公');
  await expect(intent).toContainText(/あと\s+2 CTB/);
  await expect(page.locator('.nb-order')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_DEFEND"]')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_ATTACK"]')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-initial-390.png`, fullPage: true });
  }

  // 1. Defend 1st Bell Strike and confirm prevented damage is visible
  await page.locator('button[data-command="NRA_HERO_DEFEND"]').click();
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
  await expect(page.locator('[data-trial-log]')).toContainText(/防護で \d+ 軽減/);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-defended-390.png`, fullPage: true });
  }

  // 2. Reset to identical start and Bind 1st Bell Strike -> 2nd Bell Strike arrives during interrupt immunity
  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-trial-prevented]')).toHaveText('累計防護軽減: 0');
  await expect(intent).toContainText('鐘撃');

  await page.locator('button[data-command="NRA_BIND"]').click();
  await expect(page.locator('[data-trial-interrupts]')).toHaveText('妨害: 1回');

  // Advance with basic attacks if Hero acts once before 2nd Bell Strike is prepared
  for (let i = 0; i < 4; i++) {
    if (await page.locator('[data-intent-immune="true"]').count()) break;
    await page.locator('button[data-command="NRA_HERO_ATTACK"]').click();
  }

  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  await expect(intent).toContainText('鐘撃');
  await expect(intent).toContainText('中断耐性中');
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-immune-390.png`, fullPage: true });
  }

  // 3. Mid-battle save & resume preserves telegraph, turn, and interrupt immunity
  const immuneIntentText = (await intent.textContent()) ?? '';
  await page.locator('button[data-trial-save]').click();
  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-intent-immune="true"]')).toHaveCount(0);

  await page.locator('button[data-trial-resume]').click();
  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  await expect(intent).toHaveText(immuneIntentText);

  // 4. Defend against 2nd Bell Strike while immune
  await page.locator('button[data-command="NRA_HERO_DEFEND"]').click();
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
});

test('320px: readable layout and wounded/low-SP preset falls back to Defend', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');

  await expect(page.locator('[data-intent]')).toContainText('鐘撃');
  await expect(page.locator('[data-intent-target]')).toHaveText('主人公');
  await expect(page.locator('.nb-order')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_DEFEND"]')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-initial-320.png`, fullPage: true });
  }

  // Switch to wounded / low-SP preset
  await page.locator('[data-trial-preset-select]').selectOption('wounded-lowsp');
  await expect(page.locator('[data-intent]')).toContainText('鐘撃');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeDisabled();
  await expect(page.locator('button[data-command="NRA_HERO_DEFEND"]')).toBeEnabled();
  await page.locator('button[data-command="NRA_HERO_DEFEND"]').click();
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
});

test('undead-targeted Bell Strike never recommends Hero self-defend mitigation, and resume restores preset selection & reset target', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  // Finding 3: save under geared-1 (1 undead), switch to no-bind, resume -> select & reset return to geared-1
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeEnabled();
  await page.locator('button[data-trial-save]').click();

  await page.locator('[data-trial-preset-select]').selectOption('no-bind');
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('no-bind');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toHaveCount(0);

  await page.locator('button[data-trial-resume]').click();
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('#nb-opening')).toHaveAttribute('data-trial-preset', 'geared-1');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeEnabled();

  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeEnabled();

  // Finding 2: with 2 undead, bind 1st Bell Strike -> when 2nd Bell Strike targets an undead ally during immunity,
  // guidance must NOT claim Hero self-defend mitigates it.
  await page.locator('[data-trial-preset-select]').selectOption('geared-2');
  await page.locator('button[data-command="NRA_BIND"]').click();
  let sawUndeadTargetDuringImmunity = false;
  for (let i = 0; i < 6; i++) {
    const immuneCount = await page.locator('[data-intent-immune="true"]').count();
    if (immuneCount > 0) {
      const targetName = (await page.locator('[data-intent-target]').textContent()) ?? '';
      if (targetName && targetName !== '主人公') {
        sawUndeadTargetDuringImmunity = true;
        const responseText = (await page.locator('[data-intent-response]').textContent()) ?? '';
        expect(responseText).not.toContain('身構え（0 SP）で軽減');
        expect(responseText).not.toContain('身構えで軽減');
        expect(responseText).toMatch(/防御を予約可能|防護は間に合わない（身構えは主人公専用）|を防護/);
        break;
      }
      break;
    }
    await page.locator('button[data-command="NRA_HERO_ATTACK"]').click();
  }
  expect(sawUndeadTargetDuringImmunity).toBe(true);
});

test('current fixed-version save resumes with preset and immunity intact after page reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');

  await page.locator('button[data-command="NRA_BIND"]').click();
  for (let i = 0; i < 4; i++) {
    if (await page.locator('[data-intent-immune="true"]').count()) break;
    await page.locator('button[data-command="NRA_HERO_ATTACK"]').click();
  }
  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  const savedIntentText = (await page.locator('[data-intent]').textContent()) ?? '';
  await page.locator('button[data-trial-save]').click();

  await page.goto('/bell-tower-midboss-trial.html?preset=no-bind');
  await expect(page.locator('button[data-trial-resume]')).toBeEnabled();
  await page.locator('button[data-trial-resume]').click();
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  await expect(page.locator('[data-intent]')).toHaveText(savedIntentText);
});

test('legacy 326ecb7 trial save disables resume button and shows guidance notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const legacy326Payload = JSON.stringify(JSON.stringify({
      schemaVersion: '1.2.0',
      revision: 1,
      receipts: { initial: { worldId: 'bell_trial_NB_EQUIPMENT_1_3_0', seed: 42, rulesetVersion: 'NB-EQUIPMENT-1.3.0' }, commands: [] },
    }));
    sessionStorage.setItem('nb-bell-midboss-trial-save-v1', legacy326Payload);
  });

  await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');
  await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
  await expect(page.locator('.nb-trial-notice')).toHaveText('旧試作の保存です。同じ条件でやり直してください');
});
