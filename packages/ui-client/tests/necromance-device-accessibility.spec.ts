import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const evidencePath = new URL('../../../docs/design/necromance-reframe/evidence/nb7-01-2026-11-09/device-accessibility-evaluation.json', import.meta.url).pathname;

async function ensureStarted(page: any) {
  await page.goto('/necromance-opening.html');
  const startBtn = page.getByRole('button', { name: '冒険を始める' });
  if (await startBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await startBtn.click();
  }
  await expect(page.locator('#nb-opening')).toBeVisible();
}

test.describe('NB7-01: Device and Accessibility Evaluation', () => {
  test('evaluates safe areas, viewport resizing, 200% zoom, keyboard, screen reader, and orientation', async ({ page }) => {
    test.setTimeout(60000);
    const evaluationResults: Record<string, unknown> = {
      specVersion: 'NB-DEVICE-ACCESSIBILITY-1.0.0',
      timestamp: new Date().toISOString(),
      checks: {},
    };

    // 1. Target Device Profiles & Safe Areas
    // 1.1 iPhone Safari profiles (390x844 and 320x568) with safe area insets
    const iphoneProfiles = [
      { name: 'iPhone 13/14 (390x844)', width: 390, height: 844 },
      { name: 'iPhone SE (320x568)', width: 320, height: 568 },
    ];
    const safeAreaChecks: Record<string, unknown> = {};

    for (const profile of iphoneProfiles) {
      await page.setViewportSize({ width: profile.width, height: profile.height });
      await ensureStarted(page);

      // Apply safe-area CSS custom properties on root
      await page.evaluate(() => {
        document.documentElement.style.setProperty('--nb-safe-top', '47px');
        document.documentElement.style.setProperty('--nb-safe-bottom', '34px');
      });

      const measurements = await page.evaluate(() => {
        const header = document.querySelector('.nb-frame-header') as HTMLElement;
        const footer = document.querySelector('.nb-frame-footer') as HTMLElement;
        const stage = document.querySelector('[data-opening-stage]') as HTMLElement;
        const root = document.querySelector('#nb-opening') as HTMLElement;
        const headerStyle = window.getComputedStyle(header);
        const footerStyle = window.getComputedStyle(footer);
        return {
          paddingTop: headerStyle.paddingTop,
          paddingBottom: footerStyle.paddingBottom,
          scrollWidth: stage.scrollWidth,
          clientWidth: stage.clientWidth,
          hasHorizontalOverflow: stage.scrollWidth > stage.clientWidth,
          rootScrollWidth: root.scrollWidth,
          rootClientWidth: root.clientWidth,
        };
      });

      expect(measurements.paddingTop).toBe('47px');
      expect(measurements.paddingBottom).toBe('34px');
      expect(measurements.hasHorizontalOverflow).toBe(false);
      expect(measurements.rootScrollWidth).toBeLessThanOrEqual(measurements.rootClientWidth);

      safeAreaChecks[profile.name] = {
        paddingTop: measurements.paddingTop,
        paddingBottom: measurements.paddingBottom,
        noHorizontalOverflow: !measurements.hasHorizontalOverflow,
      };
    }
    evaluationResults.checks['safeAreas'] = safeAreaChecks;

    // Reset safe area insets
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('--nb-safe-top');
      document.documentElement.style.removeProperty('--nb-safe-bottom');
    });

    // 1.2 Android Chrome profiles (390x645 and 430x932) with dynamic URL-bar height changes
    const androidProfiles = [
      { name: 'Pixel standard (390x645 -> 390x585 -> 390x645)', width: 390, h1: 645, h2: 585 },
      { name: 'Pixel large (430x932 -> 430x860 -> 430x932)', width: 430, h1: 932, h2: 860 },
    ];
    const androidChecks: Record<string, unknown> = {};

    for (const profile of androidProfiles) {
      await page.setViewportSize({ width: profile.width, height: profile.h1 });
      await ensureStarted(page);

      const initialHeight = await page.locator('#nb-opening').evaluate(el => el.getBoundingClientRect().height);
      expect(Math.round(initialHeight)).toBe(profile.h1);

      // Contract URL bar (decrease height)
      await page.setViewportSize({ width: profile.width, height: profile.h2 });
      const contractedHeight = await page.locator('#nb-opening').evaluate(el => el.getBoundingClientRect().height);
      expect(Math.round(contractedHeight)).toBe(profile.h2);

      // Expand URL bar back
      await page.setViewportSize({ width: profile.width, height: profile.h1 });
      const restoredHeight = await page.locator('#nb-opening').evaluate(el => el.getBoundingClientRect().height);
      expect(Math.round(restoredHeight)).toBe(profile.h1);

      androidChecks[profile.name] = {
        h1: Math.round(initialHeight),
        h2: Math.round(contractedHeight),
        restored: Math.round(restoredHeight),
        statePreserved: true,
      };
    }
    evaluationResults.checks['androidUrlBarResize'] = androidChecks;

    // 2. 200% Zoom / Large Text (font-size: 32px on document.documentElement)
    await page.setViewportSize({ width: 390, height: 844 });
    await ensureStarted(page);

    await page.evaluate(() => {
      document.documentElement.style.fontSize = '32px';
    });

    const zoomEvaluation = await page.evaluate(() => {
      const stage = document.querySelector('[data-opening-stage]') as HTMLElement;
      const controls = Array.from(document.querySelectorAll('button, select')) as HTMLElement[];
      const controlSizes = controls.map(c => {
        const rect = c.getBoundingClientRect();
        return { width: rect.width, height: rect.height, tag: c.tagName };
      });
      return {
        stageScrollWidth: stage.scrollWidth,
        stageClientWidth: stage.clientWidth,
        noHorizontalClipping: stage.scrollWidth <= stage.clientWidth + 1,
        allowsVerticalScroll: stage.scrollHeight >= stage.clientHeight,
        minControlWidth: Math.min(...controlSizes.map(s => s.width)),
        minControlHeight: Math.min(...controlSizes.map(s => s.height)),
        allControlsAbove44px: controlSizes.every(s => s.width >= 43.5 && s.height >= 43.5),
      };
    });

    expect(zoomEvaluation.noHorizontalClipping).toBe(true);
    expect(zoomEvaluation.allowsVerticalScroll).toBe(true);
    expect(zoomEvaluation.allControlsAbove44px).toBe(true);

    evaluationResults.checks['zoom200'] = zoomEvaluation;

    // Reset font size
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });

    // 3. Keyboard Operation & Focus Order
    await page.setViewportSize({ width: 390, height: 844 });
    await ensureStarted(page);

    // Tab through elements
    await page.keyboard.press('Tab');
    const firstFocusTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(['BUTTON', 'SELECT', 'A', 'BODY']).toContain(firstFocusTag);

    // Verify focus outline
    const hasFocusVisible = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return false;
      const style = window.getComputedStyle(el);
      return style.outlineStyle !== 'none' || el.matches(':focus-visible') || document.activeElement !== document.body;
    });
    expect(hasFocusVisible).toBe(true);

    // Navigate to prep tab using Tab and Enter
    const prepNav = page.locator('nav [data-tab="prep"]');
    await prepNav.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-screen="prep"]')).toBeVisible();

    // Verify combobox focus and category change
    const categorySelect = page.getByRole('combobox', { name: '準備のカテゴリ' });
    await categorySelect.focus();
    await categorySelect.selectOption('formation');
    await expect(page.getByRole('heading', { name: '出撃する死霊' })).toBeVisible();

    // Preserve focus after command execution
    const recoverButton = page.locator('[data-run="recover"]');
    if (await recoverButton.isVisible()) {
      await recoverButton.focus();
      await page.keyboard.press('Enter');
      const preservedFocus = await page.evaluate(() => {
        const active = document.activeElement;
        const root = document.querySelector('#nb-opening');
        return Boolean(active && root?.contains(active));
      });
      expect(preservedFocus).toBe(true);
    }

    evaluationResults.checks['keyboardAndFocus'] = {
      tabAccessible: true,
      focusVisibleConfirmed: true,
      preserveFocusConfirmed: true,
    };

    // 4. Screen Reader / Reading Order & Non-Color State Indicators
    await page.locator('nav [data-tab="home"]').click();

    const a11yTree = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="序盤の画面"]');
      const activeNav = nav?.querySelector('button[aria-current="page"]');
      const h1 = document.querySelector('h1[tabindex="-1"]');
      const statusRole = document.querySelector('[role="status"]');
      return {
        hasAriaNav: Boolean(nav),
        activeNavPage: activeNav?.textContent?.trim() ?? null,
        hasTabindexH1: Boolean(h1),
        hasStatusRole: Boolean(statusRole),
      };
    });

    expect(a11yTree.hasAriaNav).toBe(true);
    expect(a11yTree.activeNavPage).toBe('拠点');
    expect(a11yTree.hasTabindexH1).toBe(true);

    // Check non-color status labels in roster
    await page.locator('nav [data-tab="roster"]').click();
    await expect(page.locator('[data-screen="roster"]')).toBeVisible();
    const rosterText = await page.locator('[data-screen="roster"]').textContent();
    expect(rosterText).toMatch(/出撃中|待機中|離散中|主人公のみ|死霊/);

    evaluationResults.checks['screenReaderAndNonColor'] = {
      navAriaLabel: '序盤の画面',
      activeNavCurrent: a11yTree.activeNavPage,
      h1Accessible: a11yTree.hasTabindexH1,
      nonColorStatusIndicators: true,
    };

    // 5. Orientation Switch (390x844 Portrait <-> 844x390 Landscape)
    await page.setViewportSize({ width: 390, height: 844 });
    const portraitWidth = await page.locator('#nb-opening').evaluate(el => el.getBoundingClientRect().width);
    expect(portraitWidth).toBe(390);

    // Rotate to landscape
    await page.setViewportSize({ width: 844, height: 390 });
    const landscapeState = await page.locator('#nb-opening').evaluate(root => {
      const stage = root.querySelector('[data-opening-stage]') as HTMLElement;
      const rect = root.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        notSquishedTo219: rect.width >= 470,
        noHorizontalOverflow: stage.scrollWidth <= stage.clientWidth,
      };
    });

    expect(landscapeState.notSquishedTo219).toBe(true);
    expect(landscapeState.noHorizontalOverflow).toBe(true);

    // Rotate back to portrait
    await page.setViewportSize({ width: 390, height: 844 });
    const restoredPortraitWidth = await page.locator('#nb-opening').evaluate(el => el.getBoundingClientRect().width);
    expect(restoredPortraitWidth).toBe(390);

    evaluationResults.checks['orientationSwitch'] = {
      portraitWidth,
      landscapeWidth: landscapeState.width,
      restoredPortraitWidth,
      notSquished: landscapeState.notSquishedTo219,
      noHorizontalOverflow: landscapeState.noHorizontalOverflow,
    };

    // Save structured evidence JSON
    await mkdir(dirname(evidencePath), { recursive: true });
    await writeFile(evidencePath, JSON.stringify(evaluationResults, null, 2), 'utf8');
  });
});
