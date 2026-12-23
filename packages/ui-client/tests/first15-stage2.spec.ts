import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { NECROMANCE_LATEST_EXECUTION_VERSION, regionEditionForVersion } from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  type NecromanceSave,
  type Operation,
} from '@necromance/core-runtime';
import { INTRO_PROLOGUE_LINES } from '../src/necromance/IntroPrologue.js';
import { finish, openFacility, raw, restoreRecord, route, start, state, tab } from './cycle-test-driver.js';

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

async function injectSave(page: Page, save: NecromanceSave) {
  await page.goto('/necromance-opening.html');
  await restoreRecord(page, { current: encodeNecromanceSave(save), generation: 1, backups: [], archives: [] });
  await page.reload();
}

async function assertClean320Layout(page: Page, label: string) {
  const result = await page.locator('#nb-opening').evaluate(root => {
    const stage = root.querySelector<HTMLElement>('[data-opening-stage]') ?? root.querySelector<HTMLElement>('main')!;
    const overflow = stage.scrollWidth > stage.clientWidth + 1;
    const text = root.innerText;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button')].filter(btn => btn.offsetParent !== null || btn.getClientRects().length > 0).map(btn => {
      const r = btn.getBoundingClientRect();
      return {
        label: (btn.innerText || btn.getAttribute('aria-label') || '').trim().slice(0, 30),
        width: r.width,
        height: r.height,
        clipped: btn.scrollWidth > btn.clientWidth + 1,
      };
    });
    return { overflow, scrollWidth: stage.scrollWidth, clientWidth: stage.clientWidth, text, buttons };
  });
  expect(result.overflow, `${label}: horizontal overflow ${result.scrollWidth} > ${result.clientWidth}`).toBe(false);
  expect(result.text, `${label}: zero emojis`).not.toMatch(EMOJI_PATTERN);
  for (const btn of result.buttons) {
    expect(btn.clipped, `${label} button "${btn.label}" label not clipped`).toBe(false);
  }
}

function buildClearedRoadSave(seed = 42): NecromanceSave {
  let s = createNecromanceGame({ worldId: 'FIRST15_S2_CLEARED', seed, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  let seq = 0;
  const send = (operation: Operation) => {
    seq++;
    s = applyNecromanceCommand(s, {
      producerId: 'FIRST15_S2_UI',
      actionSeq: seq,
      commandId: `F15S2_${seq}`,
      expectedRevision: s.revision,
      operation,
    }).save;
  };
  const winCombat = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'PASS') => {
    if (!s.combat) return;
    let guard = 0;
    while (s.combat && s.combat.phase !== 'SETTLED' && ++guard < 250) {
      if (s.combat.phase === 'AUTO_PENDING') {
        send({ kind: 'ADVANCE' });
      } else {
        const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
        const heroId = s.identity.protagonistId;
        const heroSp = s.inventory.resourcesByOwner[heroId].sp;
        const loadout = s.progression.training?.loadout;
        const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
        const useBreak = equipped.includes('NRA_HERO_BREAK') && heroSp >= 15;
        send({ kind: 'ACT', abilityId: useBreak ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK', targetId: enemy.id });
      }
    }
    expect(s.combat?.outcome).toBe('VICTORY');
    while (s.ownership.opportunities.some(o => o.choice === null)) {
      const opp = s.ownership.opportunities.find(o => o.choice === null)!;
      send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
    }
  };
  send({ kind: 'OPENING_DISMISS_PROLOGUE' });
  // Sortie 1: first wolf + wagon clue
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat('ACQUIRE');
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  send({ kind: 'PREPARE_FIRST_UNDEAD', individualId: s.ownership.ownedIds[0] });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  // Sortie 2: barracks clue
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  winCombat('PASS');
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  // Sortie 3: canal clue
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  // Extra barracks runs for Lv before Guardian
  for (let i = 0; i < 2; i++) {
    send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
    winCombat('PASS');
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }
  // Guardian boss & return
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  winCombat('PASS');
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  return s;
}

test('Item 5: first-time 3-line intro prologue appears before home with exact copy, mis-tap guard, step/skip, and never repeats on reload or legacy saves', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/necromance-opening.html');
  await page.locator('[data-start]').click();

  // Prologue appears BEFORE entering home, with entry mis-tap guard active initially.
  const intro = page.locator('[data-intro-prologue]');
  await expect(intro).toBeVisible();
  await expect(tab(page, 'home')).toHaveCount(0);
  await expect(intro).toHaveAttribute('data-intro-guarded', 'true');
  await expect(page.locator('[data-intro-next]')).toBeDisabled();
  await expect(page.locator('[data-intro-skip]')).toBeDisabled();

  // Exact line 1 shown first; lines 2 and 3 not yet shown.
  await expect(page.locator('[data-intro-line="0"]')).toHaveText(INTRO_PROLOGUE_LINES[0]);
  await expect(page.locator('[data-intro-line="1"]')).toHaveCount(0);
  await expect(page.locator('[data-intro-line="2"]')).toHaveCount(0);
  await assertClean320Layout(page, 'intro-line-1-320');

  // Guard lifts after 350ms; stepping reveals lines 2 and 3 verbatim.
  await expect(intro).toHaveAttribute('data-intro-guarded', 'false');
  await page.locator('[data-intro-next]').click();
  await expect(page.locator('[data-intro-line="1"]')).toHaveText(INTRO_PROLOGUE_LINES[1]);
  await expect(page.locator('[data-intro-line="2"]')).toHaveCount(0);

  await page.locator('[data-intro-next]').click();
  await expect(page.locator('[data-intro-line="2"]')).toHaveText(INTRO_PROLOGUE_LINES[2]);
  await expect(page.locator('[data-intro-next]')).toHaveText('拠点へ進む');
  await assertClean320Layout(page, 'intro-line-3-320');

  // Complete prologue -> enters home, flag persisted, existing '序章を読む' still available.
  await page.locator('[data-intro-next]').click();
  await expect(tab(page, 'home')).toBeVisible();
  await expect(page.locator('[data-run="local-story"]')).toContainText('序章を読む');
  const afterIntro = decodeNecromanceSave(await raw(page));
  expect(afterIntro.progression.introPrologueSeen).toBe(true);

  // Reloading never shows the prologue again.
  await page.reload();
  await expect(tab(page, 'home')).toBeVisible();
  await expect(page.locator('[data-intro-prologue]')).toHaveCount(0);

  // Legacy-started save (1.68.0, even at revision 0 and auto-upgraded at base) NEVER shows the prologue.
  const legacy = createNecromanceGame({ worldId: 'LEGACY_NO_INTRO', seed: 42, rulesetVersion: 'NB-SUPPLY-CONTACT-1.68.0' });
  await injectSave(page, legacy);
  await expect(tab(page, 'home')).toBeVisible();
  await expect(page.locator('[data-intro-prologue]')).toHaveCount(0);
  const upgraded = decodeNecromanceSave(await raw(page));
  expect(upgraded.rules.rulesetVersion).toBe(NECROMANCE_LATEST_EXECUTION_VERSION);
  expect(upgraded.receipts.initial.rulesetVersion).toBe('NB-SUPPLY-CONTACT-1.68.0');
  expect(upgraded.progression.introPrologueSeen).toBeUndefined();
});

test('Item 5 (skip): new save can skip intro prologue directly after guard lifts and reload stays on home', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/necromance-opening.html');
  await page.locator('[data-start]').click();
  await expect(page.locator('[data-intro-prologue]')).toBeVisible();
  await expect(page.locator('[data-intro-skip]')).toBeEnabled();
  await page.locator('[data-intro-skip]').click();
  await expect(tab(page, 'home')).toBeVisible();
  expect((await state(page)).progression.introPrologueSeen).toBe(true);
  await page.reload();
  await expect(tab(page, 'home')).toBeVisible();
  await expect(page.locator('[data-intro-prologue]')).toHaveCount(0);
});

test('Item 6: return loop auto-walks through gate wolf without battle or rewards, while post-clear revisit battles normally', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, 42);

  // Sortie 1: first gate wolf battle happens normally, acquire undead, refuge, canal clue, return.
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  const firstWolf = await route(page, 'board-wolf');
  expect(firstWolf.combat?.phase).toBe('WAITING_INPUT');
  await finish(page);
  const body = (await state(page)).ownership.opportunities.find(op => op.choice === null)!;
  await route(page, body.opportunityId + '_ACQUIRE');
  await route(page, 'board-refuge');
  await page.getByRole('button', { name: '無料で全回復して配備する' }).click();
  await expect(page.locator('[data-exploration-location]')).toHaveText('石垣の陰');
  await route(page, 'board-canal');
  await route(page, 'board-chapel');
  await route(page, 'board-exit');
  await page.locator('[data-result-go="home"]').click();

  // Sortie 2 (clue gathering, Guardian NOT defeated): Full-map auto-walk passes straight through wolf to refuge!
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  const beforeWalk = await state(page);
  const beforeEncounters = Object.keys(beforeWalk.story!.encounters).length;
  const beforeOpps = beforeWalk.ownership.opportunities.length;
  const beforeCol = beforeWalk.inventory.wallet.col;
  const beforeHero = structuredClone(beforeWalk.progression.hero);

  await page.locator('[data-minimap-open]').click();
  const fullMap = page.locator('[data-district-fullmap]');
  await expect(fullMap).toBeVisible();
  await fullMap.locator('[data-fullmap-tile="refuge"]').click();
  await expect(fullMap.locator('[data-fullmap-autowalk="refuge"]')).toBeVisible();
  await fullMap.locator('[data-fullmap-autowalk="refuge"]').click();

  // Auto-walk arrives at refuge without any battle interrupting on wolf.
  await expect(page.locator('[data-exploration-location]')).toHaveText('石垣の陰', { timeout: 15_000 });
  await expect(page.locator('[data-live-battle]')).toHaveCount(0);

  const afterWalk = decodeNecromanceSave(await raw(page));
  expect(afterWalk.combat).toBeNull();
  expect(afterWalk.progression.hero).toEqual(beforeHero);
  expect(afterWalk.inventory.wallet.col).toBe(beforeCol);
  expect(afterWalk.ownership.opportunities).toHaveLength(beforeOpps);
  expect(Object.keys(afterWalk.story!.encounters)).toHaveLength(beforeEncounters);

  // Post-clear (Guardian defeated): revisit wolf starts battle normally!
  const cleared = buildClearedRoadSave(42);
  await injectSave(page, cleared);
  await expect(tab(page, 'home')).toBeVisible();
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  const postClearWolf = await route(page, 'board-wolf');
  expect(postClearWolf.combat?.phase).toBe('WAITING_INPUT');
  expect(postClearWolf.story!.encounters[postClearWolf.combat!.encounterId].definitionId).toBe('NBO_ENCOUNTER_WOLF_REVISIT');
});

test('Item 8: locked home items (tactics, gear, shop) are folded and dimmed while jobs preview stays intact, and unlocked items work at 320x568 and 390x844', async ({ page }) => {
  test.setTimeout(120_000);
  // 1. Fresh save after prologue: tactics, gear, shop are folded & disabled; party, skills, quests active; jobs unchanged.
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page, 42);
  const lockedStrip = page.locator('[data-home-locked-strip]');
  await expect(lockedStrip).toBeVisible();
  for (const tileId of ['tactics', 'gear', 'shop']) {
    const tile = lockedStrip.locator(`[data-home-tile="${tileId}"]`);
    await expect(tile).toBeVisible();
    await expect(tile).toBeDisabled();
    await expect(tile).toHaveAttribute('data-home-folded', 'true');
    const opacity = await tile.evaluate(el => Number(getComputedStyle(el).opacity));
    expect(opacity).toBeLessThan(0.5);
  }
  for (const activeId of ['party', 'skills', 'quests']) {
    const tile = page.locator(`.nc-s2-prep-grid > [data-home-tile="${activeId}"]`);
    await expect(tile).toBeVisible();
    await expect(tile).toBeEnabled();
  }
  // Jobs tile stays directly in prep-grid (NOT folded) with its existing unlock preview.
  const jobsTile = page.locator('.nc-s2-prep-grid > [data-home-tile="jobs"]');
  await expect(jobsTile).toBeVisible();
  await expect(jobsTile).toBeDisabled();
  await expect(jobsTile).not.toHaveAttribute('data-home-folded', 'true');
  await expect(jobsTile.locator('small')).toHaveText('深度2クリア後の帰還で解放');
  await assertClean320Layout(page, 'home-folded-initial-320');

  // 2. Cleared road save with undead owned + equipment unlocked -> tactics, gear, shop all active & clickable; folded strip disappears.
  const cleared = buildClearedRoadSave(42);
  await injectSave(page, cleared);
  await expect(page.locator('[data-home-tile="tactics"]')).toBeEnabled();
  await expect(page.locator('[data-home-tile="gear"]')).toBeEnabled();
  // Shop still folded until equipment system is upgraded/unlocked.
  await expect(page.locator('[data-home-locked-strip] [data-home-tile="shop"]')).toBeDisabled();
  await assertClean320Layout(page, 'home-partial-unlock-320');

  // Unlock equipment -> gear & shop both enabled, folded strip disappears.
  await openFacility(page, 'equipment');
  const { versions } = regionEditionForVersion(NECROMANCE_LATEST_EXECUTION_VERSION)!.edition;
  await page.locator('[data-run="enable-equipment"]').click();
  await expect.poll(async () => (await state(page)).rules.rulesetVersion).toBe(versions.equipment);
  await tab(page, 'home').click();
  await expect(page.locator('[data-home-locked-strip]')).toHaveCount(0);
  await expect(page.locator('[data-home-tile="tactics"]')).toBeEnabled();
  await expect(page.locator('[data-home-tile="gear"]')).toBeEnabled();
  await expect(page.locator('[data-home-tile="shop"]')).toBeEnabled();
  await assertClean320Layout(page, 'home-all-unlocked-320');

  // Clicking unlocked items works normally.
  await page.locator('[data-home-tile="tactics"]').click();
  await expect(page.locator('[data-s2-screen="tactics"]')).toBeVisible();
  await tab(page, 'home').click();
  await page.locator('[data-home-tile="shop"]').click();
  await expect(page.locator('[data-s3-screen="shop"]')).toBeVisible();

  // 3. Jobs Gate 2 view keeps 3rd-tier job silhouette preview intact.
  const withJobs = decodeNecromanceSave(await raw(page));
  withJobs.progression.jobs = { current: 'WARRIOR', firstGroups: [], gate: 2, points: {}, recentReplay: {} };
  const { openingView } = await import('../src/necromance/OpeningView.js');
  const jobsHomeHtml = openingView(withJobs, 'home', {}, '').html;
  expect(jobsHomeHtml).toContain('data-home-tile="jobs"');
  expect(jobsHomeHtml).not.toContain('data-home-tile="jobs" data-facility-locked="true"');
  const jobsScreenHtml = openingView(withJobs, 'prep', { prepCategory: 'jobs' }, '').html;
  // Tier-3 silhouette preview itself is gated on depth-4 area-04 return (existing
  // decision, covered by depth3-break-f-display.spec.ts); here we only fix that
  // the jobs screen still renders and the home tile is not folded away.
  expect(jobsScreenHtml).toContain('data-job-progress');
  expect(jobsHomeHtml).not.toContain('data-home-locked-strip"><button type="button" class="nc-s2-prep-tile is-folded" data-home-tile="jobs"');
});
