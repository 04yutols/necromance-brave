import { undeadCapacity } from '@necromance/cardinal-engine';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  executionTuning,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  NECROMANCE_DATABASE,
  projectNecromanceResults,
  type NecromanceSave,
  type Operation,
  type StoredNecromance,
} from '@necromance/core-runtime';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import {
  DISCOVERY_PRIORITY_STORAGE_KEY,
  DISCOVERY_PRIORITY_VERSION,
  clearDiscoveryPrioritySettings,
  defaultDiscoveryPrioritySettings,
  evaluateAutoMaterialization,
  normalizeDiscoveryPrioritySettings,
  readDiscoveryPrioritySettings,
  updateSpeciesPreference,
  writeDiscoveryPrioritySettings,
  type DiscoveryPrioritySettings,
} from '../src/necromance/DiscoveryPriority.js';
import { battleSettlementView } from '../src/necromance/ResultsView.js';
import {
  battleCommandSelector,
  dismissIntroIfPresent,
  finish,
  raw,
  restoreRecord,
  route,
  state,
} from './cycle-test-driver.js';

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.PRC_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'PRC_TEST',
    actionSeq: seq,
    commandId: 'PRC_TEST_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function winHeadlessBattle(save: NecromanceSave): NecromanceSave {
  let s = save;
  for (let i = 0; i < 600 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
    s = applyOp(s, s.combat.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : chooseOpeningAuditInput(s));
  }
  expect(s.combat?.outcome).toBe('VICTORY');
  return s;
}

/**
 * Builds a canonical save standing on `refuge` during Sortie 2 where:
 * - Wolf #1 is acquired and deployed (filling deployment slot 1/1),
 * - When `recruitShell === true`, Shell #1 is ALSO acquired on Sortie 1 (so NRS_SHELL is a known, owned species),
 * - `barracks` and `bridge` are already explored (`visited`), and stepping onto `barracks` starts a repeatable NORMAL `NRS_SHELL` battle.
 */
function buildSortie2AtRefuge(worldId: string, options: { seed?: number; recruitShell?: boolean } = {}): NecromanceSave {
  const { seed = 42, recruitShell = true } = options;
  let s = applyOp(
    createNecromanceGame({ worldId, seed, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION }),
    { kind: 'OPENING_DISMISS_PROLOGUE' },
  );
  // Sortie 1: recruit wolf, deploy at refuge, fight barracks (NRS_SHELL), visit bridge & exit
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  s = winHeadlessBattle(s);
  const firstOpp = s.ownership.opportunities.find(o => o.choice === null)!;
  s = applyOp(s, { kind: 'ACQUIRE', opportunityId: firstOpp.opportunityId, choice: 'ACQUIRE' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'PREPARE_FIRST_UNDEAD', individualId: s.ownership.ownedIds[0] });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  s = winHeadlessBattle(s);
  const shellOpp = s.ownership.opportunities.find(o => o.choice === null)!;
  s = applyOp(s, { kind: 'ACQUIRE', opportunityId: shellOpp.opportunityId, choice: recruitShell ? 'ACQUIRE' : 'PASS' });
  if (recruitShell) {
    expect(s.ownership.ownedIds.some(id => s.actors.undeadById[id]?.origin.speciesId === 'NRS_SHELL')).toBe(true);
  }
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  for (const id of s.ownership.ownedIds) {
    if (s.actors.undeadById[id]?.dispersedExpeditionId !== null) {
      s = applyOp(s, { kind: 'RECONSTRUCT', individualId: id });
    }
  }
  if (s.ownership.deployedIds.length === 0 && s.ownership.ownedIds.length > 0) {
    s = applyOp(s, { kind: 'PREPARE', deployedIds: [s.ownership.ownedIds[0]], core: s.progression.core });
  }
  // Sortie 2: move to refuge right next to visited `barracks`
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  return s;
}

/** Builds a canonical save right after winning a repeatable NORMAL NRS_SHELL battle with 1 pending body. */
function buildSettledKnownShellSave(worldId = 'PRC_UNIT_SHELL'): NecromanceSave {
  let s = buildSortie2AtRefuge(worldId, { recruitShell: true });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  s = winHeadlessBattle(s);
  return s;
}

/** Builds a save poised on the exact final winning hero command against repeatable NORMAL NRS_SHELL. */
function buildPreWinningBlowSave(
  worldId: string,
  options: { recruitShell?: boolean } = {},
): { save: NecromanceSave; finalOp: Extract<Operation, { kind: 'ACT_TACTICAL' | 'ACT' }> } {
  let cur = applyOp(
    buildSortie2AtRefuge(worldId, { recruitShell: options.recruitShell ?? true }),
    { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' },
  );
  for (let i = 0; i < 600 && cur.combat && cur.combat.phase !== 'SETTLED'; i++) {
    const nextOp = cur.combat.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' as const } : chooseOpeningAuditInput(cur);
    const nextState = applyOp(cur, nextOp);
    if (nextState.combat?.phase === 'SETTLED') {
      expect(nextState.combat.outcome).toBe('VICTORY');
      if (nextOp.kind !== 'ACT_TACTICAL' && nextOp.kind !== 'ACT') {
        throw new Error(`Expected hero command for winning blow, got ${nextOp.kind}`);
      }
      return { save: cur, finalOp: nextOp };
    }
    cur = nextState;
  }
  throw new Error('Could not find final winning blow');
}

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear() { map.clear(); },
    getItem(key: string) { return map.get(key) ?? null; },
    key(index: number) { return [...map.keys()][index] ?? null; },
    removeItem(key: string) { map.delete(key); },
    setItem(key: string, value: string) { map.set(key, value); },
  };
}

async function loadSaveIntoPage(page: Page, save: NecromanceSave, viewport: { width: number; height: number } = { width: 390, height: 844 }) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (!page.url().includes('/necromance-opening.html')) {
    await page.goto('/necromance-opening.html', { waitUntil: 'domcontentloaded' });
  }
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await restoreRecord(page, { current: encodeNecromanceSave(save), generation: save.revision, backups: [], archives: [] });
  await page.reload();
  if (save.combat && save.combat.phase !== 'SETTLED') {
    await expect(page.locator('[data-live-battle]')).toBeVisible();
  } else {
    await dismissIntroIfPresent(page);
  }
}

async function seedOptInSpecies(page: Page, worldId: string, autoMaterialSpeciesIds: string[], wishlistSpeciesIds: string[] = []) {
  await page.evaluate(({ key, version, worldId, autoMaterialSpeciesIds, wishlistSpeciesIds }) => {
    localStorage.setItem(key, JSON.stringify({
      version,
      byWorldId: {
        [worldId]: { version, enabled: true, autoMaterialSpeciesIds, wishlistSpeciesIds },
      },
    }));
  }, { key: DISCOVERY_PRIORITY_STORAGE_KEY, version: DISCOVERY_PRIORITY_VERSION, worldId, autoMaterialSpeciesIds, wishlistSpeciesIds });
}

interface DiscoveryLogView {
  outcome: string;
  reason: string;
  opportunityId: string | null;
  remnantsDelta: number;
  errorCode?: string;
}

async function readDiscoveryLog(page: Page): Promise<DiscoveryLogView[]> {
  return page.evaluate(() => (window as unknown as {
    __nbDiscoveryPriority: { log(): DiscoveryLogView[] };
  }).__nbDiscoveryPriority.log());
}

/** Waits until any armed/in-flight auto-materialization settles and flushes two animation frames (no fixed sleeps). */
async function waitForDiscoveryIdle(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const api = (window as unknown as {
      __nbDiscoveryPriority?: { armed: unknown; inFlight: unknown };
    }).__nbDiscoveryPriority;
    return Boolean(api) && api!.armed === null && api!.inFlight === null;
  })).toBe(true);
  await page.evaluate(() => new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

async function playWinningBlow(page: Page, finalOp: Extract<Operation, { kind: 'ACT_TACTICAL' | 'ACT' }>) {
  const sel = await battleCommandSelector(page, finalOp.abilityId, finalOp.targetId);
  await page.locator(sel).click();
}

test('PR C pure evaluator & storage: manual default, opt-in, wishlist, unacquired, strong/elite, unknown info, full roster, open slots, boss, multiple candidates', () => {
  const base = buildSettledKnownShellSave();
  const opp = base.ownership.opportunities.find(o => o.choice === null)!;
  expect(opp.speciesId).toBe('NRS_SHELL');

  const optInShell: DiscoveryPrioritySettings = {
    version: DISCOVERY_PRIORITY_VERSION,
    enabled: true,
    autoMaterialSpeciesIds: ['NRS_SHELL'],
    wishlistSpeciesIds: [],
  };

  // 1. Storage defaults to manual; corrupt / wrong version / unavailable fails closed; preference updates & clear work
  const storage = makeMemoryStorage();
  expect(readDiscoveryPrioritySettings(base.worldId, storage)).toEqual({
    settings: defaultDiscoveryPrioritySettings(),
    status: 'DEFAULT',
  });
  expect(writeDiscoveryPrioritySettings(base.worldId, optInShell, storage)).toBe(true);
  expect(readDiscoveryPrioritySettings(base.worldId, storage)).toEqual({
    settings: optInShell,
    status: 'OK',
  });
  expect(updateSpeciesPreference(optInShell, 'NRS_SHELL', 'wishlist')).toEqual({
    version: DISCOVERY_PRIORITY_VERSION,
    enabled: true,
    autoMaterialSpeciesIds: [],
    wishlistSpeciesIds: ['NRS_SHELL'],
  });
  expect(updateSpeciesPreference(optInShell, 'NRS_WELL_LORD', 'auto').autoMaterialSpeciesIds).toEqual(['NRS_SHELL']);
  clearDiscoveryPrioritySettings(base.worldId, storage);
  expect(readDiscoveryPrioritySettings(base.worldId, storage).status).toBe('DEFAULT');
  storage.setItem(DISCOVERY_PRIORITY_STORAGE_KEY, '{broken-json');
  expect(readDiscoveryPrioritySettings(base.worldId, storage).status).toBe('INVALID');
  storage.setItem(DISCOVERY_PRIORITY_STORAGE_KEY, JSON.stringify({ version: 'WRONG-VERSION', byWorldId: {} }));
  expect(readDiscoveryPrioritySettings(base.worldId, storage).status).toBe('INVALID');
  const throwingStorage = {
    ...makeMemoryStorage(),
    getItem() { throw new Error('blocked'); },
  } as Storage;
  expect(readDiscoveryPrioritySettings(base.worldId, throwingStorage).status).toBe('UNAVAILABLE');

  // 2. Manual default -> MANUAL
  expect(evaluateAutoMaterialization({
    save: base,
    settings: defaultDiscoveryPrioritySettings(),
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'MODE_MANUAL' });

  // 3. Missing / unreadable settings -> MANUAL (fail-closed)
  expect(evaluateAutoMaterialization({
    save: base,
    settings: null,
    settingsStatus: 'UNAVAILABLE',
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'SETTINGS_UNAVAILABLE' });

  // 4. Opt-in ON but species not listed -> MANUAL
  expect(evaluateAutoMaterialization({
    save: base,
    settings: { ...optInShell, autoMaterialSpeciesIds: ['NRS_WOLF'] },
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'SPECIES_NOT_OPTED_IN' });

  // 5. Explicit opt-in known normal species with full formation & verified stats -> AUTO_MATERIAL
  expect(evaluateAutoMaterialization({
    save: base,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({
    action: 'AUTO_MATERIAL',
    reason: 'OPTED_IN_KNOWN_SPECIES',
    opportunityId: opp.opportunityId,
    speciesId: 'NRS_SHELL',
    bodyId: opp.bodyId,
  });

  // 5b. Runtime state guards: paused world, active combat, already-resolved opportunity -> MANUAL
  const paused = structuredClone(base);
  if (paused.world) paused.world.manualPause = true;
  if (paused.world) {
    expect(evaluateAutoMaterialization({
      save: paused,
      settings: optInShell,
      opportunityId: opp.opportunityId,
    })).toMatchObject({ action: 'MANUAL', reason: 'WORLD_PAUSED' });
  }
  const activeCombat = structuredClone(base);
  activeCombat.combat!.phase = 'WAITING_INPUT';
  expect(evaluateAutoMaterialization({
    save: activeCombat,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'COMBAT_ACTIVE' });
  const resolvedSave = applyOp(base, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  expect(evaluateAutoMaterialization({
    save: resolvedSave,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'OPPORTUNITY_ALREADY_RESOLVED' });

  // 6. Wishlist overrides opt-in -> MANUAL
  expect(evaluateAutoMaterialization({
    save: base,
    settings: { ...optInShell, wishlistSpeciesIds: ['NRS_SHELL'] },
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'WISHLIST_SPECIES' });

  // 7. First binding guaranteed -> MANUAL
  const firstOnly = structuredClone(base);
  firstOnly.ownership.ownedIds = [];
  firstOnly.ownership.deployedIds = [];
  firstOnly.actors.undeadById = {};
  firstOnly.ownership.opportunities = [{ ...opp, choice: null, individualId: null }];
  expect(evaluateAutoMaterialization({
    save: firstOnly,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'FIRST_BINDING_GUARANTEED' });

  // 8. Unacquired species (not currently owned) -> MANUAL
  const unacquired = structuredClone(base);
  for (const id of unacquired.ownership.ownedIds) {
    unacquired.actors.undeadById[id].origin.speciesId = 'NRS_WOLF';
  }
  expect(evaluateAutoMaterialization({
    save: unacquired,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'UNACQUIRED_SPECIES' });

  // 9. Owned same-species individual is dispersed -> MANUAL
  const dispersed = structuredClone(base);
  for (const id of dispersed.ownership.ownedIds) {
    if (dispersed.actors.undeadById[id].origin.speciesId === 'NRS_SHELL') {
      dispersed.actors.undeadById[id].dispersedExpeditionId = 'EXP_1';
    }
  }
  expect(evaluateAutoMaterialization({
    save: dispersed,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'OWNED_SPECIES_DISPERSED' });

  // 10. Open formation slot (現編成に空き) -> MANUAL
  const openFormation = structuredClone(base);
  openFormation.ownership.deployedIds = [];
  expect(evaluateAutoMaterialization({
    save: openFormation,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'FORMATION_SLOTS_OPEN' });

  // 11. Full roster (満員 所持満杯) -> MANUAL
  const fullRoster = structuredClone(base);
  const templateUnit = fullRoster.actors.undeadById[fullRoster.ownership.ownedIds[0]];
  while (fullRoster.ownership.ownedIds.length < undeadCapacity(fullRoster.rules.rulesetVersion)) {
    const id = 'EXTRA_' + fullRoster.ownership.ownedIds.length;
    fullRoster.ownership.ownedIds.push(id);
    fullRoster.actors.undeadById[id] = { ...structuredClone(templateUnit), individualId: id, coreId: 'CORE_' + id };
  }
  expect(evaluateAutoMaterialization({
    save: fullRoster,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'ROSTER_FULL' });

  // 12. Strong / Elite known species -> MANUAL
  const eliteKnown = structuredClone(base);
  eliteKnown.combat!.definition.rank = 'ELITE';
  expect(evaluateAutoMaterialization({
    save: eliteKnown,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'RARE_OR_ELITE_INDIVIDUAL' });

  // 13. Uncharted deeper depth known species -> MANUAL (PROMISING_INDIVIDUAL)
  const deeperKnown = structuredClone(base);
  deeperKnown.combat!.depth = Math.max(1, deeperKnown.progression.highestSafeDepth) + 1;
  expect(evaluateAutoMaterialization({
    save: deeperKnown,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'PROMISING_INDIVIDUAL' });

  // 14. Boss / unique encounter (storyActor, canonical boss, firstClear, boss species) -> MANUAL
  const storyBoss = structuredClone(base);
  storyBoss.combat!.storyActor = { origin: { kind: 'PERSON', sourceId: 'BOSS_X' }, label: '固有ボス' };
  expect(evaluateAutoMaterialization({
    save: storyBoss,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'BOSS_OR_UNIQUE_ENCOUNTER' });

  const canonicalBoss = structuredClone(base);
  canonicalBoss.story!.encounters[opp.encounterId].definitionId = 'NBO_ENCOUNTER_GUARDIAN';
  expect(evaluateAutoMaterialization({
    save: canonicalBoss,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'BOSS_OR_UNIQUE_ENCOUNTER' });

  expect(evaluateAutoMaterialization({
    save: base,
    settings: optInShell,
    opportunityId: opp.opportunityId,
    firstClear: {
      kind: 'area',
      eventId: 'EVT_C1',
      title: '突破',
      subtitle: '初回',
      bossName: '守護者',
      unlockText: '次へ',
    },
  })).toMatchObject({ action: 'MANUAL', reason: 'BOSS_OR_UNIQUE_ENCOUNTER' });

  // Boss species stripped during normalization
  expect(normalizeDiscoveryPrioritySettings({
    version: DISCOVERY_PRIORITY_VERSION,
    enabled: true,
    autoMaterialSpeciesIds: ['NRS_WELL_LORD', 'NRS_SHELL'],
    wishlistSpeciesIds: [],
  })?.autoMaterialSpeciesIds).toEqual(['NRS_SHELL']);

  // 15. Unknown / missing / unverified metadata -> fail-closed MANUAL
  const mismatchedCombat = structuredClone(base);
  mismatchedCombat.combat!.encounterId = 'DIFFERENT_ENC';
  expect(evaluateAutoMaterialization({
    save: mismatchedCombat,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'UNVERIFIABLE_ABILITY_DELTA' });

  const extraStatOpp = structuredClone(base);
  const extraTarget = extraStatOpp.ownership.opportunities.find(o => o.opportunityId === opp.opportunityId)! as unknown as Record<string, unknown>;
  extraTarget.bonusStats = { atk: 12 };
  expect(evaluateAutoMaterialization({
    save: extraStatOpp,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'PROMISING_INDIVIDUAL' });

  const extraOpaqueOpp = structuredClone(base);
  (extraOpaqueOpp.ownership.opportunities.find(o => o.opportunityId === opp.opportunityId)! as unknown as Record<string, unknown>).unmodeledQuality = 'unknown';
  expect(evaluateAutoMaterialization({
    save: extraOpaqueOpp,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'UNVERIFIABLE_ABILITY_DELTA' });

  const missingBodyId = structuredClone(base);
  missingBodyId.ownership.opportunities.find(o => o.opportunityId === opp.opportunityId)!.bodyId = '';
  expect(evaluateAutoMaterialization({
    save: missingBodyId,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'INVALID_OPPORTUNITY_METADATA' });

  // 16. Multiple pending opportunities -> MANUAL
  const multiPending = structuredClone(base);
  multiPending.ownership.opportunities.push({
    ...structuredClone(opp),
    opportunityId: 'OPP_SECOND_PENDING',
    bodyId: 'BODY_SECOND',
  });
  expect(evaluateAutoMaterialization({
    save: multiPending,
    settings: optInShell,
    opportunityId: opp.opportunityId,
  })).toMatchObject({ action: 'MANUAL', reason: 'MULTIPLE_PENDING_OPPORTUNITIES' });
});

test('PR C E2E: manual default pauses for confirmation without remnant gain and 320x568 / 390x844 settings layout stays intact', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  const cp = buildPreWinningBlowSave('PRC_E2E_MANUAL', { recruitShell: true });
  await loadSaveIntoPage(page, cp.save, { width: 320, height: 568 });

  // Check Settings UI at 320x568 & 390x844 (default OFF = manual)
  await page.locator('[data-session-settings]').click();
  const sheet = page.locator('dialog.nb-bottom-sheet[open]');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-discovery-enabled]')).not.toBeChecked();
  await expect(sheet.locator('[data-discovery-mode-badge]')).toContainText('OFF · 毎回確認');
  await expect(sheet.locator('[data-discovery-species="NRS_WOLF"]')).toBeVisible();
  await expect(sheet.locator('[data-discovery-species="NRS_SHELL"]')).toBeVisible();

  for (const vp of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    const metrics = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('#nb-opening')!;
      const dlg = document.querySelector<HTMLElement>('dialog.nb-bottom-sheet[open]')!;
      const resume = dlg.querySelector<HTMLElement>('[data-resume-session]')!;
      const toggle = dlg.querySelector<HTMLElement>('.nc-discovery-toggle')!;
      const prefs = Array.from(dlg.querySelectorAll<HTMLElement>('[data-discovery-species-mode]'));
      return {
        rootOverflowY: root.scrollHeight - root.clientHeight,
        rootOverflowX: root.scrollWidth - root.clientWidth,
        dlgOverflowX: dlg.scrollWidth - dlg.clientWidth,
        resumeH: resume.getBoundingClientRect().height,
        resumeBottom: resume.getBoundingClientRect().bottom,
        toggleH: toggle.getBoundingClientRect().height,
        minPrefH: Math.min(...prefs.map(p => p.getBoundingClientRect().height)),
        viewportH: window.innerHeight,
      };
    });
    expect(metrics.rootOverflowY, `${vp.width}x${vp.height} rootY`).toBeLessThanOrEqual(1);
    expect(metrics.rootOverflowX, `${vp.width}x${vp.height} rootX`).toBeLessThanOrEqual(1);
    expect(metrics.dlgOverflowX, `${vp.width}x${vp.height} dlgX`).toBeLessThanOrEqual(1);
    expect(metrics.resumeH, `${vp.width}x${vp.height} resumeH`).toBeGreaterThanOrEqual(44);
    expect(metrics.resumeBottom, `${vp.width}x${vp.height} resumeBottom`).toBeLessThanOrEqual(metrics.viewportH + 1);
    expect(metrics.toggleH, `${vp.width}x${vp.height} toggleH`).toBeGreaterThanOrEqual(44);
    expect(metrics.minPrefH, `${vp.width}x${vp.height} prefH`).toBeGreaterThanOrEqual(44);
  }

  // Close settings with mode still OFF -> winning blow MUST pause for manual confirmation without remnant gain
  await sheet.locator('[data-resume-session]').click();
  await expect(sheet).toHaveCount(0);

  const beforeManualRemnants = (await state(page)).inventory.wallet.researchRemnants;
  await playWinningBlow(page, cp.finalOp);
  await expect(page.locator('[data-battle-settlement][data-settlement-mode="body"]')).toBeVisible();
  await waitForDiscoveryIdle(page);
  expect((await state(page)).inventory.wallet.researchRemnants).toBe(beforeManualRemnants);

  const manualOpp = (await state(page)).ownership.opportunities.find(o => o.choice === null)!;
  await route(page, `${manualOpp.opportunityId}_PASS`);
  await expect(page.locator('[data-battle-settlement]')).toHaveCount(0);
  expect((await state(page)).inventory.wallet.researchRemnants).toBe(beforeManualRemnants);
  expect(errors).toEqual([]);
});

test('PR C E2E: opt-in auto-materialization commits once, survives reload without double credit, and records journey history', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  const cp = buildPreWinningBlowSave('PRC_E2E_AUTO', { recruitShell: true });
  await loadSaveIntoPage(page, cp.save);

  // Opt-in Discovery Priority Mode + NRS_SHELL via real Settings UI
  await page.locator('[data-session-settings]').click();
  const sheet = page.locator('dialog.nb-bottom-sheet[open]');
  await expect(sheet).toBeVisible();
  await sheet.locator('[data-discovery-enabled]').check();
  await sheet.locator('[data-discovery-species-id="NRS_SHELL"][data-discovery-species-mode="auto"]').click();
  await expect(sheet.locator('[data-discovery-mode-badge]')).toContainText('ON · 自動指定 1種');
  await sheet.locator('[data-resume-session]').click();
  await expect(sheet).toHaveCount(0);

  const preAutoState = await state(page);
  const preRemnants = preAutoState.inventory.wallet.researchRemnants;
  const preOwned = [...preAutoState.ownership.ownedIds];
  const preDeployed = [...preAutoState.ownership.deployedIds];

  await playWinningBlow(page, cp.finalOp);

  // Canonical ACQUIRE(MATERIAL) commits automatically once and closes settlement panel
  await expect.poll(async () => (await state(page)).ownership.opportunities.filter(o => o.choice === null).length).toBe(0);
  await expect(page.locator('[data-battle-settlement]')).toHaveCount(0);
  await expect(page.locator('[data-district-fixed]')).toBeVisible();
  await waitForDiscoveryIdle(page);

  const postAutoState = await state(page);
  const autoOpp = postAutoState.ownership.opportunities.at(-1)!;
  expect(autoOpp.speciesId).toBe('NRS_SHELL');
  expect(autoOpp.choice).toBe('MATERIAL');
  expect(autoOpp.individualId).toBeNull();
  expect(postAutoState.inventory.wallet.researchRemnants).toBe(preRemnants + executionTuning.materialPerBody);
  expect(postAutoState.ownership.ownedIds).toEqual(preOwned);
  expect(postAutoState.ownership.deployedIds).toEqual(preDeployed);

  // Exactly ONE canonical ACQUIRE command for this opportunityId + full replay validity
  const matchingAcquireCmds = postAutoState.receipts.commands.filter(
    c => c.operation.kind === 'ACQUIRE' && c.operation.opportunityId === autoOpp.opportunityId,
  );
  expect(matchingAcquireCmds).toHaveLength(1);
  expect(matchingAcquireCmds[0].operation).toEqual({ kind: 'ACQUIRE', opportunityId: autoOpp.opportunityId, choice: 'MATERIAL' });
  decodeNecromanceSave(await raw(page));

  // Decision log captures COMMITTED with remnantsDelta === materialPerBody
  const log = await readDiscoveryLog(page);
  expect(log.some(e => e.outcome === 'COMMITTED' && e.opportunityId === autoOpp.opportunityId && e.remnantsDelta === executionTuning.materialPerBody)).toBe(true);

  // Reload stability: NO extra commit, NO double remnant gain
  const revAfterAuto = postAutoState.revision;
  await page.reload();
  await expect(page.locator('[data-district-fixed]')).toBeVisible();
  await waitForDiscoveryIdle(page);
  const afterReload = await state(page);
  expect(afterReload.revision).toBe(revAfterAuto);
  expect(afterReload.inventory.wallet.researchRemnants).toBe(preRemnants + executionTuning.materialPerBody);

  // Return to base and verify journey result history records auto-materialized battle accurately
  await route(page, 'board-bridge');
  await route(page, 'board-exit');
  await expect(page.getByRole('region', { name: '冒険の成果' })).toBeVisible();
  const projected = projectNecromanceResults(await state(page));
  const latestJourney = projected.journeys.at(-1)!;
  const shellBattle = latestJourney.battles.find(b => b.body?.opportunityId === autoOpp.opportunityId)!;
  expect(shellBattle.body?.choice).toBe('MATERIAL');
  expect(latestJourney.remnantsGained).toBeGreaterThanOrEqual(executionTuning.materialPerBody);
  expect(errors).toEqual([]);
});

test('PR C E2E: unacquired species stay protected in manual confirmation without remnant gain', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  // 1. Unacquired species protection: NRS_SHELL is NOT owned, mode ON with NRS_WOLF opted-in
  const unacqCp = buildPreWinningBlowSave('PRC_E2E_UNACQ', { recruitShell: false });
  await loadSaveIntoPage(page, unacqCp.save);
  await seedOptInSpecies(page, unacqCp.save.worldId, ['NRS_WOLF']);
  const remBeforeUnacq = (await state(page)).inventory.wallet.researchRemnants;
  await playWinningBlow(page, unacqCp.finalOp);
  await expect(page.locator('[data-battle-settlement][data-settlement-mode="body"]')).toBeVisible();
  await expect(page.locator('[data-discovery-protected="SPECIES_NOT_OPTED_IN"]')).toBeVisible();
  await waitForDiscoveryIdle(page);
  expect((await state(page)).inventory.wallet.researchRemnants).toBe(remBeforeUnacq);

  // 2. Forcefully injected unowned NRS_SHELL into autoMaterialSpeciesIds -> UNACQUIRED_SPECIES protects
  const unacqInjectedCp = buildPreWinningBlowSave('PRC_E2E_UNACQ_INJECTED', { recruitShell: false });
  await loadSaveIntoPage(page, unacqInjectedCp.save);
  await seedOptInSpecies(page, unacqInjectedCp.save.worldId, ['NRS_SHELL']);
  const remBeforeUnacq2 = (await state(page)).inventory.wallet.researchRemnants;
  await playWinningBlow(page, unacqInjectedCp.finalOp);
  await expect(page.locator('[data-battle-settlement][data-settlement-mode="body"]')).toBeVisible();
  await expect(page.locator('[data-discovery-protected="UNACQUIRED_SPECIES"]')).toBeVisible();
  await waitForDiscoveryIdle(page);
  expect((await state(page)).inventory.wallet.researchRemnants).toBe(remBeforeUnacq2);
  expect(errors).toEqual([]);
});

test('PR C E2E: wishlist species marked in settings stay protected in manual confirmation without remnant gain', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  const wishCp = buildPreWinningBlowSave('PRC_E2E_WISHLIST', { recruitShell: true });
  await loadSaveIntoPage(page, wishCp.save);
  await page.locator('[data-session-settings]').click();
  const sheet = page.locator('dialog.nb-bottom-sheet[open]');
  await expect(sheet).toBeVisible();
  await sheet.locator('[data-discovery-enabled]').check();
  await sheet.locator('[data-discovery-species-id="NRS_SHELL"][data-discovery-species-mode="wishlist"]').click();
  await sheet.locator('[data-resume-session]').click();
  await expect(sheet).toHaveCount(0);
  const remBeforeWish = (await state(page)).inventory.wallet.researchRemnants;
  await playWinningBlow(page, wishCp.finalOp);
  await expect(page.locator('[data-battle-settlement][data-settlement-mode="body"]')).toBeVisible();
  await expect(page.locator('[data-discovery-protected="WISHLIST_SPECIES"]')).toBeVisible();
  await waitForDiscoveryIdle(page);
  expect((await state(page)).inventory.wallet.researchRemnants).toBe(remBeforeWish);
  expect(errors).toEqual([]);
});

test('PR C E2E concurrency (tab hidden): aborts auto-materialization safely to manual without remnant gain', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  const hiddenCp = buildPreWinningBlowSave('PRC_CONCURRENCY_HIDDEN');
  await loadSaveIntoPage(page, hiddenCp.save);
  await seedOptInSpecies(page, hiddenCp.save.worldId, ['NRS_SHELL']);

  // Deterministically flip document.hidden to true right as the winning SETTLED save commits to IndexedDB
  // (avoids CDP round-trip races against reduced-motion microtask auto-materialization).
  await page.evaluate(() => {
    let triggered = false;
    const origPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      const req = origPut.call(this, value, key);
      if (!triggered && this.name === 'save' && key === 'current' && value && typeof value === 'object') {
        const stored = value as StoredNecromance;
        if (stored.current && stored.current.includes('"phase":"SETTLED"')) {
          triggered = true;
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
          document.dispatchEvent(new Event('visibilitychange'));
        }
      }
      return req;
    };
  });

  const remBeforeHidden = (await state(page)).inventory.wallet.researchRemnants;
  await playWinningBlow(page, hiddenCp.finalOp);
  await expect.poll(async () => (await state(page)).combat?.phase).toBe('SETTLED');
  await expect.poll(async () => (await readDiscoveryLog(page)).some(
    e => e.outcome === 'ABORTED_HIDDEN' && e.reason === 'TAB_HIDDEN' && e.remnantsDelta === 0,
  )).toBe(true);
  await waitForDiscoveryIdle(page);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitForDiscoveryIdle(page);

  const afterHidden = await state(page);
  expect(afterHidden.ownership.opportunities.filter(o => o.choice === null)).toHaveLength(1);
  expect(afterHidden.inventory.wallet.researchRemnants).toBe(remBeforeHidden);
  await expect(page.locator('[data-battle-settlement][data-settlement-mode="body"]')).toBeVisible();
  await expect(page.locator('[data-discovery-protected="TAB_HIDDEN"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('PR C E2E concurrency (CAS conflict): fails safely without remnant credit and recovers cleanly to manual on reload', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  const conflictCp = buildPreWinningBlowSave('PRC_CONCURRENCY_CONFLICT');
  await loadSaveIntoPage(page, conflictCp.save);
  await seedOptInSpecies(page, conflictCp.save.worldId, ['NRS_SHELL']);

  await page.evaluate(database => {
    let seenCombatPut = false;
    const origPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      if (!seenCombatPut && this.name === 'save' && key === 'current' && value && typeof value === 'object') {
        const stored = value as StoredNecromance;
        if (stored.current && stored.current.includes('"phase":"SETTLED"')) {
          seenCombatPut = true;
          return origPut.call(this, { ...stored, generation: stored.generation + 10 }, key);
        }
      }
      return origPut.call(this, value, key);
    };
    void database;
  }, NECROMANCE_DATABASE);

  const remBeforeConflict = (await state(page)).inventory.wallet.researchRemnants;
  await playWinningBlow(page, conflictCp.finalOp);
  await expect(page.locator('[data-reload]')).toBeVisible();
  const conflictLog = await readDiscoveryLog(page);
  expect(conflictLog.some(e => e.outcome === 'COMMIT_FAILED' && e.errorCode === 'STORAGE_CONFLICT' && e.remnantsDelta === 0)).toBe(true);

  const persisted = await state(page);
  expect(persisted.ownership.opportunities.filter(o => o.choice === null)).toHaveLength(1);
  expect(persisted.inventory.wallet.researchRemnants).toBe(remBeforeConflict);

  await page.locator('[data-reload]').click();
  await expect(page.locator('[data-battle-settlement][data-settlement-mode="body"]')).toBeVisible();
  await waitForDiscoveryIdle(page);
  expect((await state(page)).ownership.opportunities.filter(o => o.choice === null)).toHaveLength(1);
  expect((await state(page)).inventory.wallet.researchRemnants).toBe(remBeforeConflict);
  expect(errors).toEqual([]);
});

test('PR C E2E concurrency (rapid clicks): never double-commits or credits remnants twice', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  const rapidCp = buildPreWinningBlowSave('PRC_CONCURRENCY_RAPID');
  await loadSaveIntoPage(page, rapidCp.save);
  await seedOptInSpecies(page, rapidCp.save.worldId, ['NRS_SHELL']);

  const remBeforeRapid = (await state(page)).inventory.wallet.researchRemnants;
  const sel = await battleCommandSelector(page, rapidCp.finalOp.abilityId, rapidCp.finalOp.targetId);

  // Fire 5 synchronous DOM clicks on the winning-blow button in one turn so rapid clicks
  // hit the busy/autoMaterialInFlight guards directly without hanging on detached locators.
  const dispatchedClicks = await page.evaluate(selector => {
    const button = document.querySelector<HTMLButtonElement>(selector);
    if (!button) throw new Error(`Missing winning-blow button: ${selector}`);
    let fired = 0;
    for (let i = 0; i < 5; i++) {
      button.click();
      fired++;
    }
    return fired;
  }, sel);
  expect(dispatchedClicks).toBe(5);

  await expect.poll(async () => (await state(page)).ownership.opportunities.filter(o => o.choice === null).length).toBe(0);
  await expect(page.locator('[data-district-fixed]')).toBeVisible();
  await waitForDiscoveryIdle(page);

  const afterRapid = await state(page);
  const rapidOpp = afterRapid.ownership.opportunities.at(-1)!;
  expect(rapidOpp.choice).toBe('MATERIAL');
  expect(afterRapid.inventory.wallet.researchRemnants).toBe(remBeforeRapid + executionTuning.materialPerBody);
  const rapidAcquireCmds = afterRapid.receipts.commands.filter(
    c => c.operation.kind === 'ACQUIRE' && c.operation.opportunityId === rapidOpp.opportunityId,
  );
  expect(rapidAcquireCmds).toHaveLength(1);
  expect(rapidAcquireCmds[0].operation).toEqual({ kind: 'ACQUIRE', opportunityId: rapidOpp.opportunityId, choice: 'MATERIAL' });
  decodeNecromanceSave(await raw(page));

  // Verify revision stays completely stable (no recursive commit on render / busy release)
  const stableRev = afterRapid.revision;
  await waitForDiscoveryIdle(page);
  expect((await state(page)).revision).toBe(stableRev);
  expect(errors).toEqual([]);
});

test('PR C E2E: auto-walk stops cleanly on encounter, opt-in auto-materialization resolves once without auto-resuming walk, and full-roster protection layout stays intact', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));

  const s = buildSortie2AtRefuge('PRC_AUTOWALK', { recruitShell: true });
  await loadSaveIntoPage(page, s);
  await seedOptInSpecies(page, s.worldId, ['NRS_SHELL']);

  // Open full map and auto-walk to visited `bridge` (path: refuge -> barracks [BATTLE] -> bridge)
  await page.locator('[data-minimap-open]').click();
  await expect(page.locator('[data-district-fullmap]')).toBeVisible();
  await page.locator('[data-fullmap-tile="bridge"]').click();
  const walkBtn = page.locator('[data-fullmap-autowalk="bridge"]');
  await expect(walkBtn).toBeEnabled();
  await walkBtn.click();

  // Auto-walk encounters NRS_SHELL on `barracks` tile and stops walking
  await expect(page.locator('[data-live-battle]')).toBeVisible();
  const remBefore = (await state(page)).inventory.wallet.researchRemnants;
  await finish(page);

  // Opt-in auto-materializes once and returns to explore board; auto-walk does NOT unexpectedly resume!
  await expect.poll(async () => (await state(page)).ownership.opportunities.filter(o => o.choice === null).length).toBe(0);
  await expect(page.locator('[data-district-fixed]')).toBeVisible();
  await expect(page.locator('[data-autowalk-stop]')).toHaveCount(0);
  await waitForDiscoveryIdle(page);
  const afterWalk = await state(page);
  expect(afterWalk.inventory.wallet.researchRemnants).toBe(remBefore + executionTuning.materialPerBody);
  const boardPos = await page.locator('[data-hex-board]').getAttribute('data-hex-position');
  expect(boardPos).toMatch(/:barracks$/);

  // Verify full-roster protection pill renders cleanly with zero external scroll at 320x568 and 390x844
  const fullHtml = battleSettlementView(
    {
      id: 'EVT_FULL',
      encounterId: 'ENC_FULL',
      outcome: 'VICTORY',
      col: 18,
      xp: 32,
      grants: [],
      spSpent: 8,
      actions: 2,
      count: 1,
      body: {
        opportunityId: 'OPP_FULL',
        speciesId: 'NRS_SHELL',
        encounterId: 'ENC_FULL',
        bodyId: 'BODY_FULL',
        victoryResultId: 'RES_FULL',
        choice: null,
        individualId: null,
      },
      drops: [],
    },
    (() => {
      const full = structuredClone(afterWalk);
      const u0 = full.actors.undeadById[full.ownership.ownedIds[0]];
      while (full.ownership.ownedIds.length < undeadCapacity(full.rules.rulesetVersion)) {
        const id = 'U_FULL_' + full.ownership.ownedIds.length;
        full.ownership.ownedIds.push(id);
        full.actors.undeadById[id] = { ...structuredClone(u0), individualId: id, coreId: 'C_' + id };
      }
      return full;
    })(),
    '<button type="button" class="nc-s2-btn-secondary nc-settlement-btn-material" data-route-choice="OPP_FULL_MATERIAL">素材化 +1</button><button type="button" class="nc-settlement-btn-pass" data-route-choice="OPP_FULL_PASS">見送る</button>',
    undefined,
    { protectionReason: { code: 'ROSTER_FULL', label: '所持枠が満杯のため手動確認' } },
  );
  for (const vp of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await page.evaluate(markup => {
      const root = document.querySelector('#nb-opening')!;
      const footer = root.querySelector('.nb-frame-footer');
      if (footer) footer.innerHTML = '';
      root.querySelector<HTMLElement>('[data-opening-stage]')!.innerHTML =
        `<main class="no-stage nb-zero-stage" data-screen="explore" data-settlement-active="true">${markup}</main>`;
    }, fullHtml);
    await expect(page.locator('[data-discovery-protected="ROSTER_FULL"]')).toBeVisible();
    const layout = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-opening-stage]')!;
      const frame = document.querySelector<HTMLElement>('[data-soul-art-frame]')!;
      const r = frame.getBoundingClientRect();
      const btns = Array.from(document.querySelectorAll<HTMLElement>('.nc-settlement-footer button')).map(b => b.getBoundingClientRect().height);
      return { overflowY: stage.scrollHeight - stage.clientHeight, w: Math.round(r.width), h: Math.round(r.height), minBtnH: Math.min(...btns) };
    });
    expect(layout.overflowY, `full-${vp.width}`).toBeLessThanOrEqual(1);
    expect(Math.abs(layout.w - layout.h), `full-square-${vp.width}`).toBeLessThanOrEqual(1);
    expect(layout.minBtnH, `full-btn-${vp.width}`).toBeGreaterThanOrEqual(44);
  }
  expect(errors).toEqual([]);
});
