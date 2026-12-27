import { expect, test } from '@playwright/test';
import { openMapRegion, raw, route, start, tab } from './cycle-test-driver.js';

for (const [width, height] of [[320, 568], [390, 844]] as const) {
  test(`district exploration keeps fixed controls and uniform overview zoom at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page);
    await tab(page, 'explore').click();
    await openMapRegion(page);
    await route(page, 'D1_ENTRY');
    const board = page.locator('[data-district-fixed]');
    await expect(board).toBeVisible();
    await expect(board.locator('.nc-field-growth [role="meter"]')).toHaveCount(1);
    await expect(board.locator('.nc-field-growth')).toBeInViewport({ ratio: 1 });
    const snapshot = async () => board.evaluate(el => {
      const viewport = el.querySelector<HTMLElement>('[data-hex-viewport]')!;
      const footer = el.querySelector<HTMLElement>('.nc-district-fixed-footer')!;
      const rect = viewport.getBoundingClientRect();
      const stage = el.closest<HTMLElement>('[data-opening-stage]')!;
      return { x: rect.x, y: rect.y, w: rect.width, h: rect.height, scroll: viewport.scrollTop,
        footerY: footer.getBoundingClientRect().y, stageHeight: stage.clientHeight,
        stageContent: stage.scrollHeight, stageScroll: stage.scrollTop,
        rootHeight: document.querySelector('#nb-opening')!.clientHeight,
        rootContent: document.querySelector('#nb-opening')!.scrollHeight };
    });
    const beforeSave = await raw(page);
    const initial = await snapshot();
    expect(initial.stageContent).toBeLessThanOrEqual(initial.stageHeight + 1);
    expect(initial.rootContent).toBeLessThanOrEqual(initial.rootHeight + 1);
    expect(initial.stageScroll).toBe(0);
    const tile = board.locator('[data-district-tile="wolf"]');
    await tile.scrollIntoViewIfNeeded();
    const before = await snapshot();
    const box = await tile.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    const after = await snapshot();
    expect(after).toEqual(before);
    await expect(board.locator('[data-district-confirm="board-wolf"]')).toBeInViewport({ ratio: 1 });
    await board.locator('[data-district-cancel]').click();
    expect(await snapshot()).toEqual(before);
    await board.locator('[data-district-more] > summary').click();
    await expect(board.locator('[data-guardian-gate-status]')).toBeVisible();
    await expect(board.locator('[data-open-world="field"]')).toBeVisible();
    await board.locator('[data-district-more] > summary').click();
    await expect(board.locator('[data-district-more]')).not.toHaveAttribute('open', '');
    await board.locator('[data-minimap-open]').click();
    const full = page.locator('[data-district-fullmap]');
    const scale = async () => full.locator('[data-fullmap-viewport]').evaluate(el => {
      const canvas = el.querySelector<HTMLElement>('[data-fullmap-aspect]')!;
      const stage = el.querySelector<HTMLElement>('[data-fullmap-stage]')!;
      const r = canvas.getBoundingClientRect();
      return { x: r.width / canvas.offsetWidth, y: r.height / canvas.offsetHeight,
        stageW: stage.clientWidth, stageH: stage.clientHeight, viewW: el.clientWidth, viewH: el.clientHeight };
    });
    const fit = await scale();
    expect(Math.abs(fit.x - fit.y)).toBeLessThan(.01);
    expect(fit.stageW).toBeLessThanOrEqual(fit.viewW + 1);
    expect(fit.stageH).toBeLessThanOrEqual(fit.viewH + 1);
    await full.locator('[data-fullmap-zoom="75"]').click();
    const small = await scale();
    expect(small.x).toBeCloseTo(.75, 2);
    expect(small.y).toBeCloseTo(.75, 2);
    await full.locator('[data-fullmap-zoom="100"]').click();
    const normal = await scale();
    expect(normal.x).toBeCloseTo(1, 2);
    expect(normal.y).toBeCloseTo(1, 2);
    await full.locator('[data-fullmap-tile="refuge"]').click();
    await expect(full.locator('[data-fullmap-distance]')).toHaveText('あと2マス');
    await expect(full.locator('[data-fullmap-blocked-note]')).toContainText('未踏の区画');
    await expect(full.locator('[data-fullmap-zoom="100"]')).toHaveAttribute('aria-pressed','true');
    await full.locator('[data-fullmap-close]').click();
    await expect(board.locator('[data-minimap-open]')).toBeFocused();
    expect(await raw(page)).toBe(beforeSave);
  });
}
