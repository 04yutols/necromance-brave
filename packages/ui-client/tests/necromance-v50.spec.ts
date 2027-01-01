import { expect, test } from '@playwright/test';
import { decodeNecromanceSave, NecromanceSaveStore, MemoryNecromanceAdapter } from '@necromance/core-runtime';
import { record, restoreRecord } from './cycle-test-driver.js';
import { openingView } from '../src/necromance/OpeningView.js';
import { openingCommand } from '../src/necromance/OpeningChoices.js';
import { nextRegionUpgradeVersion } from '@necromance/cardinal-engine';

for (const minor of [62, 69]) test('return and resume v50 from 1.' + minor, async ({ page }) => {
  const store = new NecromanceSaveStore(new MemoryNecromanceAdapter());
  await store.start({ worldId: 'V50_RETURN', seed: 42, rulesetVersion: 'NB-SUPPLY-CONTACT-1.' + minor + '.0' });
  for (const operation of [{ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' }, { kind: 'RETURN' }] as const) {
    const expectedRevision = store.snapshot().revision, actionSeq = expectedRevision + 1;
    await store.dispatch({ producerId: 'OPENING_UI', actionSeq, commandId: 'E0_OPENING_UI_' + actionSeq, expectedRevision, operation });
  }
  const current = store.exportOriginal();
  await page.goto('/necromance-opening.html?v=50');
  await expect(page.locator('[data-start]')).toBeVisible();
  await restoreRecord(page, { current, generation: 5, backups: [], archives: [] });
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(page.locator('nav [data-tab="home"]')).toBeVisible();
    const stored = await record(page);
    expect(decodeNecromanceSave(stored.current!).rules.rulesetVersion).toBe('NB-SUPPLY-CONTACT-1.141.0');
    expect(stored.generation).toBe(6);
    expect(stored.backups).toEqual([current]);
  }
});

test('v50 projects the home screen before writing and after a cold reload', async () => {
  const adapter = new MemoryNecromanceAdapter();
  const store = new NecromanceSaveStore(adapter);
  const start = await store.start({ worldId: 'V50_RETURN', seed: 42, rulesetVersion: 'NB-SUPPLY-CONTACT-1.69.0' });
  await store.dispatch(openingCommand(start, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' }));
  await store.dispatch(openingCommand(store.snapshot(), { kind: 'RETURN' }));
  const original = await adapter.read();
  const before = (await store.load())!;
  const next = (state: typeof before) => {
    const rulesetVersion = nextRegionUpgradeVersion(state.rules.rulesetVersion);
    return rulesetVersion ? openingCommand(state, { kind: 'UPGRADE_EXECUTION', rulesetVersion }) : undefined;
  };
  const renderHome = (state: typeof before) => {
    expect(openingView(state, 'home', {}, '').html).toContain('data-screen="home"');
  };
  const write = adapter.compareAndSwap.bind(adapter);
  adapter.compareAndSwap = async () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
  await expect(store.migrateAtBase(next, renderHome)).rejects.toMatchObject({ name: 'QuotaExceededError' });
  expect(await adapter.read()).toEqual(original);
  renderHome(store.snapshot());
  adapter.compareAndSwap = write;
  const retry = new NecromanceSaveStore(adapter);
  await retry.load();
  await retry.migrateAtBase(next, renderHome);
  const loaded = (await new NecromanceSaveStore(adapter).load())!;
  expect(loaded.rules.rulesetVersion).toBe('NB-SUPPLY-CONTACT-1.141.0');
  expect(openingView(loaded, 'home', {}, '').html).toContain('data-screen="home"');
});
