import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { depthMaps } from '../src/necromance/MapArtCatalog.js';
import { dismissIntroIfPresent, state, tab } from './cycle-test-driver.js';

const entry = '/necromance-opening.html?v=62';
const staged = /\/assets\/nb-map-[0-9a-f]{32}\.webp/;
const base = 'img[data-map-layer="base"]';
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const pathFor = (data: string) => '/assets/nb-map-' + hash(Buffer.from(data.split(',')[1], 'base64')).slice(0, 32) + '.webp';

test.skip(process.env.NB_INLINE_MAP_ART === '1' || !!process.env.NECROMANCE_TEST_BASE_URL,
  'Requires a local production preview of the staged build.');
test.use({ hasTouch: true, isMobile: true });

test('staged art is byte-identical, referenced, and decodes in the browser', async ({ page }) => {
  test.setTimeout(120000);
  const art = fileURLToPath(new URL('../src/necromance/art/', import.meta.url));
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const modules = readdirSync(art).filter(file => /(?:MapArtData|depth6EquipmentIconData)\.ts$/.test(file));
  const regions = readdirSync(art + 'registeredRegionArt').filter(file => file.endsWith('.json'));
  const urls = new Set<string>();
  for (const file of [...modules, ...regions.map(name => 'registeredRegionArt/' + name)]) {
    for (const [data] of readFileSync(art + file, 'utf8').matchAll(/data:image\/webp;base64,[A-Za-z0-9+/]+=*/g)) {
      const url = pathFor(data);
      expect(hash(readFileSync(dist + url)), file).toBe(hash(Buffer.from(data.split(',')[1], 'base64')));
      urls.add(url);
    }
  }
  const assets = readdirSync(dist + 'assets');
  expect(new Set(assets.map(name => '/assets/' + name).filter(name => staged.test(name)))).toEqual(urls);
  const referenced = new Set(assets.filter(name => name.endsWith('.js')).flatMap(name =>
    readFileSync(dist + 'assets/' + name, 'utf8').match(new RegExp(staged, 'g')) ?? []));
  expect(referenced).toEqual(urls);
  expect(depthMaps.map(map => map.depth)).toEqual(expect.arrayContaining([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
  for (const map of depthMaps) expect(urls.has(pathFor(map.base))).toBe(true);
  await page.goto(entry);
  await expect(page.locator('[data-start]')).toBeVisible();
  await page.evaluate(async paths => {
    for (let i = 0; i < paths.length; i += 8) {
      await Promise.all(paths.slice(i, i + 8).map(async path => {
        const image = new Image();
        image.src = path;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw Error(path);
      }));
    }
  }, [...urls]);
  console.log('Region files:', regions.length, 'unique images:', urls.size);
});

for (const [width, height] of [[320, 568], [390, 844]]) {
  test(`opening to map, recover and revisit at ${width}x${height}`, async ({ page, context }) => {
    const errors: string[] = [];
    const requests: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (staged.test(request.url())) requests.push(request.url()); });
    await page.setViewportSize({ width, height });
    await page.goto(entry);
    await page.locator('[data-start]').tap();
    await dismissIntroIfPresent(page);
    const revision = (await state(page)).revision;
    expect(requests).toHaveLength(0);
    const url = pathFor(depthMaps[0].base);
    if (width === 320) {
      await page.route('**' + url, route => route.fulfill({ status: 503, body: 'unavailable' }), { times: 1 });
    } else {
      await context.setOffline(true);
    }
    await tab(page, 'explore').tap();
    const layer = page.locator(base);
    if (width === 390) {
      await expect(layer).toHaveAttribute('data-map-art-failed', url);
      await context.setOffline(false);
    }
    await expect(layer).toHaveAttribute('src', url + '?retry=1');
    for (let n = 0; n < 2; n++) {
      await layer.evaluate(img => (img as HTMLImageElement).decode());
      await page.locator('[data-map-region]').first().tap();
      await page.locator('[data-map-areas]').tap();
      await page.locator('[data-map-area-select="D1_ENTRY"]').tap();
      await expect(page.locator('[data-map-destination]')).toBeVisible();
      await page.locator('.nc-s4 img').evaluateAll(imgs =>
        Promise.all(imgs.map(img => (img as HTMLImageElement).decode())));
      await page.locator('[data-map-detail]').tap();
      await page.locator('[data-map-world]').first().tap();
      await tab(page, 'home').tap();
      if (n === 0) await page.reload();
      await tab(page, 'explore').tap();
    }
    await layer.evaluate(img => (img as HTMLImageElement).decode());
    for (const map of depthMaps.slice(1)) expect(requests.some(req => req.endsWith(pathFor(map.base)))).toBe(false);
    expect((await state(page)).revision).toBe(revision);
    expect(errors).toEqual([]);
  });
}
