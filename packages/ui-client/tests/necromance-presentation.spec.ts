import { expect, test } from '@playwright/test';
import { battleCommandSelector, dismissIntroIfPresent, route, skipObservedFilms } from './cycle-test-driver.js';
import {visibleLayout} from './visible-layout.js';
import type { Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { NECROMANCE_BATTLE_PRESENTATION_VERSION, necromanceBattleCues, necromanceSilhouette } from '@necromance/cardinal-engine';
import { describeBattleCue } from '../src/necromance/BattlePlayback.js';
import { battleArtwork, battleFace } from '../src/necromance/BattleArtwork.js';
import {
  CAPITAL_BOSS_ART_BY_ENCOUNTER_ID,
  HERO_ART_KEY,
  NORMAL_ENEMY_ART_BY_SPECIES_ID,
  RTR_BOSS_ART_BY_ENCOUNTER_ID,
  adoptedArtByKey,
  adoptedArtFacePosition,
  resolveAdoptedArtForBattleActor,
  resolveAdoptedArtForEncounter,
  resolveAdoptedArtForProtagonist,
} from '../src/necromance/EnemyArtCatalog.js';
import { decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';
import type { NecromanceSave } from '@necromance/core-runtime';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

const command = (page: Page, id: string) => page.locator(`[data-command="${id}"]`);
const panel = (page: Page, id: string) => page.locator(`[data-battle-panel="${id}"]`);
const result = (page: Page) => page.locator('[data-cue-id]');
const media = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true });

async function saveOf(page: Page) {
  return decodeNecromanceSave(await page.evaluate(name => new Promise<string>((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('save', 'readonly'), read = tx.objectStore('save').get('current');
      tx.oncomplete = () => { db.close(); resolve(read.result.current); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), NECROMANCE_DATABASE));
}

test('registered cues keep one recorded damage value and suppress invented effects', () => {
  const input = [
    { eventId: 'miss', kind: 'ACTION_RESOLVED', payload: { actorId: 'hero', targetId: 'enemy', abilityId: 'NRA_HERO_ATTACK', damage: 0, effective: false } },
    { eventId: 'guard', kind: 'ACTION_RESOLVED', payload: { actorId: 'hero', targetId: 'hero', abilityId: 'NRA_HERO_GUARD', effective: true } },
    { eventId: 'hit', kind: 'ACTION_RESOLVED', payload: { actorId: 'enemy', targetId: 'hero', abilityId: 'HEAVY', damage: 37, effective: true } },
    { eventId: 'tick', kind: 'FORM_CHANGED', payload: { before: { kind: 'ACTIVE' }, after: { kind: 'ACTIVE' } } },
    { eventId: 'form', kind: 'FORM_CHANGED', payload: { before: { kind: 'READY' }, after: { kind: 'ACTIVE' } } },
  ];
  const copy = structuredClone(input);
  const cues = necromanceBattleCues(input, 'hero');
  expect(cues.map(cue => cue.kind)).toEqual(['ineffective', 'guard', 'hit', 'form']);
  expect(cues.map(cue => cue.damage)).toEqual([undefined, undefined, 37, undefined]);
  const actor = (id: string) => ({ hero: '主人公', wolf: '灰狼1', enemy: '敵' }[id] ?? id);
  const ability = (id: string) => ({ NRA_HERO_ATTACK: '武器攻撃', NRA_PURSUIT: '骨牙の追撃', NRA_UNDEAD_ATTACK: '死霊の一撃' }[id] ?? id);
  expect(describeBattleCue({ eventId: 'e1', actorId: 'hero', targetId: 'enemy', abilityId: 'NRA_HERO_ATTACK', kind: 'hit', damage: 18 }, actor, ability)).toBe('主人公（武器攻撃） → 敵　被害 18');
  expect(describeBattleCue({ eventId: 'e2', actorId: 'wolf', targetId: 'enemy', abilityId: 'NRA_PURSUIT', kind: 'hit', damage: 22 }, actor, ability)).toBe('灰狼1（骨牙の追撃） → 敵　被害 22');
  expect(describeBattleCue({ eventId: 'e3', actorId: 'wolf', targetId: 'enemy', abilityId: 'NRA_UNDEAD_ATTACK', kind: 'hit', damage: 11 }, actor, ability)).toBe('灰狼1（死霊の一撃） → 敵　被害 11');
  expect(describeBattleCue({ eventId: 'e4', actorId: 'enemy', targetId: 'hero', abilityId: 'HEAVY', kind: 'hit', damage: 37 }, actor, ability)).toBe('敵（強撃） → 主人公　被害 37');
  expect(describeBattleCue({ eventId: 'e5', actorId: 'enemy', targetId: 'hero', abilityId: 'HEAVY', kind: 'hit', damage: 37 }, actor, ability, '鐘楼の叩きつけ')).toBe('敵（鐘楼の叩きつけ） → 主人公　被害 37');
  expect(input).toEqual(copy);
  expect(['NRS_WOLF','NRS_SHELL','NRS_WISP','NRS_SLIME','NRS_SKELETON','NRS_ARMOR'].map(id => necromanceSilhouette('UNDEAD', id))).toEqual(['wolf','shell','wisp','slime','skeleton','armor']);
  expect(necromanceSilhouette('ENEMY', undefined)).toBe('guardian');
});

test('adopted hero and Rusted Triumphal Road boss artwork resolve in catalog and battle markup', () => {
  const rtrExpected: readonly [string, string, keyof typeof RTR_BOSS_ART_BY_ENCOUNTER_ID extends never ? never : string][] = [
    ['ENC_RTR01_BOSS', 'NRS_ARMOR', 'rtr01-B'],
    ['ENC_RTR02_BOSS', 'NRS_SLIME', 'rtr02-A'],
    ['ENC_RTR03_BOSS', 'NRS_SKELETON', 'rtr03-B'],
    ['ENC_RTR04_BOSS', 'NRS_SKELETON', 'rtr04-D'],
    ['ENC_RTR05_BOSS', 'NRS_WISP', 'rtr05-E'],
    ['ENC_RTR06_BOSS', 'NRS_SHELL', 'rtr06-A'],
    ['ENC_RTR07_BOSS', 'NRS_ARMOR', 'rtr07-02'],
  ];
  expect(Object.keys(CAPITAL_BOSS_ART_BY_ENCOUNTER_ID)).toHaveLength(7);
  expect(Object.keys(RTR_BOSS_ART_BY_ENCOUNTER_ID)).toHaveLength(7);
  expect(Object.keys(NORMAL_ENEMY_ART_BY_SPECIES_ID)).toHaveLength(6);
  expect(HERO_ART_KEY).toBe('hero-04');

  const heroArt = resolveAdoptedArtForProtagonist();
  expect(heroArt.key).toBe('hero-04');
  expect(heroArt.url.startsWith('data:image/webp;base64,')).toBe(true);
  expect(adoptedArtFacePosition('hero-04')).toMatch(/^\d+% \d+%$/);

  for (const [encounterId, speciesId, expectedKey] of rtrExpected) {
    const resolved = resolveAdoptedArtForEncounter(encounterId, speciesId);
    expect(resolved?.key).toBe(expectedKey);
    expect(resolved?.url.startsWith('data:image/webp;base64,')).toBe(true);
    expect(adoptedArtByKey(resolved!.key).width).toBeGreaterThan(0);
    expect(adoptedArtByKey(resolved!.key).height).toBeGreaterThan(0);
    expect(adoptedArtFacePosition(resolved!.key)).toMatch(/^\d+% \d+%$/);

    const mockSave = {
      identity: { protagonistId: 'protagonist' },
      actors: { undeadById: {} },
      inventory: {
        resourcesByOwner: {
          protagonist: { hp: 500, sp: 100 },
          enemy_1: { hp: 1000, sp: 50 },
        },
      },
      story: {
        encounters: {
          enc_inst: { definitionId: encounterId },
        },
      },
      combat: {
        encounterId: 'enc_inst',
        activeId: 'protagonist',
        definition: { speciesId, rank: 'ELITE' },
        participants: [
          { id: 'protagonist', role: 'PROTAGONIST', stats: { maxHp: 500, maxSp: 100 } },
          { id: 'enemy_1', role: 'ENEMY', stats: { maxHp: 1000, maxSp: 50 } },
        ],
      },
    } as unknown as NecromanceSave;

    const protagonist = mockSave.combat!.participants[0];
    const boss = mockSave.combat!.participants[1];
    expect(resolveAdoptedArtForBattleActor(mockSave, protagonist)?.key).toBe('hero-04');
    expect(resolveAdoptedArtForBattleActor(mockSave, boss)?.key).toBe(expectedKey);
    expect(battleFace(mockSave, protagonist)).toContain('data-adopted-art="hero-04"');
    expect(battleFace(mockSave, boss)).toContain(`data-adopted-art="${expectedKey}"`);

    const html = battleArtwork(mockSave, id => id, true);
    expect(html).toContain('data-art-role="PROTAGONIST" data-shape="hero" data-adopted-art="hero-04"');
    expect(html).toContain(`data-art-role="ENEMY" data-shape="${necromanceSilhouette('ENEMY', speciesId)}" data-adopted-art="${expectedKey}"`);
  }
});

test('the normal battle plays only fresh durable events and remains legible without sound and motion', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const counts = { motion: 0, audio: 0, haptics: 0 };
    Object.defineProperty(window, '__mediaCounts', { value: counts });
    Object.defineProperty(navigator, 'vibrate', { value: () => { counts.haptics++; return true; } });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) { counts.motion++; return animate.apply(this, args); };
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { counts.audio++; return create.call(this); };
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = 42; return array; }
      return random(array);
    };
    crypto.randomUUID = () => '4d5b8469-2f9d-43ca-b702-2fb2a5a28e6d';
  });
  const readCounts = () => page.evaluate(() => (window as unknown as {
    __mediaCounts: { motion: number; audio: number; haptics: number }
  }).__mediaCounts);
  await skipObservedFilms(page);
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await dismissIntroIfPresent(page);
  await page.locator('nav [data-tab="explore"]').click();
  await route(page, 'D1_ENTRY');
  await route(page, 'board-wolf');
  await expect(page.locator('[data-shape="wolf"][data-art-role="ENEMY"]')).toBeVisible();
  await expect(page.locator('[data-shape="hero"][data-adopted-art="job-WARRIOR-normal"] .art-adopted-image').first()).toBeVisible();
  const phase = page.locator('[data-phase]');
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await panel(page, 'more').click();
  await panel(page, 'media').click();
  await expect(media(page, '効果音')).toHaveValue('on');
  await media(page, '効果音').selectOption('off');
  await panel(page, 'actions').click();
  const before = await saveOf(page);
  await command(page, 'NRA_HERO_ATTACK').click();
  await expect.poll(async () => (await saveOf(page)).revision).toBeGreaterThan(before.revision);
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await expect(result(page)).toHaveAttribute('data-cue-kind', 'tell');
  const after = await saveOf(page);
  expect(after.receipts.commands[before.receipts.commands.length].operation).toMatchObject({ abilityId: 'NRA_HERO_ATTACK' });
  const tell = after.events.outbox.slice(before.events.outbox.length).find(event => event.kind === 'ENEMY_PREPARED')!;
  await expect(result(page)).toHaveAttribute('data-cue-id', tell.eventId);
  await expect(result(page)).toHaveText('強撃の構え → 主人公');
  expect(await readCounts()).toEqual({ motion: 0, audio: 0, haptics: 0 });
  await panel(page, 'more').click();
  await panel(page, 'media').click();
  await media(page, '効果音').selectOption('on');
  await media(page, '振動').selectOption('on');
  await panel(page, 'actions').click();
  expect(await saveOf(page)).toEqual(after);
  expect(await readCounts()).toEqual({ motion: 0, audio: 0, haptics: 0 });
  await command(page, 'NRA_HERO_ATTACK').click();
  // The hero's attack and the wolf's uninterrupted heavy hit each play once.
  await expect.poll(readCounts).toEqual({ motion: 0, audio: 2, haptics: 2 });
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await expect(result(page)).toHaveAttribute('data-cue-kind', 'hit');
  const checkpoint = await saveOf(page);
  const counts = await readCounts();
  const fresh = checkpoint.events.outbox.slice(after.events.outbox.length);
  const hits = fresh.filter(event => event.kind === 'ACTION_RESOLVED');
  expect(hits.map(event => event.payload.abilityId)).toEqual(['NRA_HERO_ATTACK', 'HEAVY']);
  const hit = hits[1];
  const eventId = hit.eventId;
  await expect(result(page)).toHaveAttribute('data-cue-id', eventId);
  expect(hit.payload.targetId).toBe(checkpoint.identity.protagonistId);
  await expect(result(page)).toContainText('（強撃）');
  await expect(result(page)).toContainText('被害 ' + hit.payload.damage);

  await page.reload();
  await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  expect(await saveOf(page)).toEqual(checkpoint);
  await expect(result(page)).toHaveCount(0);
  expect(await readCounts()).toEqual({ motion: 0, audio: 0, haptics: 0 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await command(page, 'NRA_HERO_ATTACK').click();
  await expect.poll(async () => (await readCounts()).motion).toBeGreaterThan(0);
  await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
  const motionCalls = (await readCounts()).motion;
  await panel(page, 'status').click();
  await panel(page, 'actions').click();
  expect((await readCounts()).motion).toBe(motionCalls);
  await writeFile(info.outputPath('committed-cue.json'), JSON.stringify({
    version: NECROMANCE_BATTLE_PRESENTATION_VERSION, cueEventId: eventId, hit: hit.payload,
    optInAudioCalls: counts.audio, optInVibrationCalls: counts.haptics, reducedMotionCalls: counts.motion, replayedCalls: 0, motionCalls
  }, null, 2) + '\n');
});

test('form and rescue scenes retain distinct silhouettes and fit all portrait sizes', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const frames = [];
  for (const scenario of ['rescue', 'demon']) {
    await page.goto('/necromance-tactics.html' + (scenario === 'rescue' ? '?case=rescue' : ''));
    if (scenario === 'demon') {
      await page.getByRole('button', { name: '発動中を開く' }).click();
      const demonTableau = page.locator('.nb-tableau[data-hero-sword-ready="true"][data-demon-form="active"]');
      await expect(demonTableau).toBeVisible();
      const canvasData = await demonTableau.locator('canvas').evaluate(el => (el as HTMLCanvasElement).toDataURL());
      expect(canvasData.length).toBeGreaterThan(100);
    }
    await expect(page.locator('[data-hero-sword-ready="true"]')).toBeVisible();
    const shapes = page.locator('[data-art-actor]');
    await expect(shapes).toHaveCount(scenario === 'rescue' ? 6 : 5);
    const undead = page.locator('[data-art-role="UNDEAD"] [data-companion-vitals]');
    await expect(undead).toHaveCount(3);
    for (const vitals of await undead.all()) {
      await expect(vitals).toContainText(/HP \d+/);
      await expect(vitals).toContainText(/SP \d+/);
    }
    if (scenario === 'rescue') {
      await expect(page.getByRole('heading', { name: '救援の検証戦' })).toBeVisible();
      await expect(page.locator('[data-shape="living"][data-art-role="RESCUE"]')).toBeVisible();
      await expect(page.locator('[data-art-role="RESCUE"] figcaption')).toHaveText('救援対象');
      await expect(page.locator('[data-art-role="RESCUE"] [data-companion-vitals]')).toContainText(/HP \d+/);
      await expect(page.locator('[data-shape="wisp"][data-art-role="ENEMY"]')).toBeVisible();
      await command(page, 'advance').click();
      const aimedAt = await page.locator('[data-intent-target]').getAttribute('data-intent-target');
      await expect(page.locator('[data-art-role="RESCUE"][data-target="true"]')).toHaveAttribute('data-art-actor', aimedAt!);
      await expect(page.locator('.nb-order [data-role="RESCUE"]')).toHaveCount(0);
    } else {
      await expect(page.locator('[data-shape="demon"][data-art-role="PROTAGONIST"]')).toBeVisible();
      await expect(page.locator('[data-art-role="UNDEAD"][data-shape="shell"]')).toHaveCount(3);
      await expect(page.locator('[data-art-role="ENEMY"][data-tell="true"]')).toBeVisible();
      await expect(page.locator('[data-art-role="PROTAGONIST"][data-target="true"]')).toBeVisible();
    }
    for (const [width, height] of [[320, 568], [390, 645], [390, 844], [430, 932]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      const accessibility=await visibleLayout(page);
      const geometry = await page.locator('#nb-opening').evaluate(root => {
        const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
        return { artHeights: [...stage.querySelectorAll('.nb-silhouette')].map(el => el.getBoundingClientRect().height),
          stageWidth: stage.clientWidth, contentWidth: stage.scrollWidth, stageHeight: stage.clientHeight, contentHeight: stage.scrollHeight, canvasWidth:stage.querySelector('canvas')?.width, tableauWidth:stage.querySelector('.nb-tableau')?.clientWidth };
      });
      if(geometry.contentWidth!==geometry.stageWidth)await writeFile(info.outputPath('overflow.json'),JSON.stringify(await page.locator('[data-opening-stage]').evaluate(stage=>[...stage.querySelectorAll('*')].map(el=>({tag:el.tagName,cls:el.getAttribute('class'),x:el.getBoundingClientRect().x,width:el.getBoundingClientRect().width,right:el.getBoundingClientRect().right})).filter(x=>x.right>stage.getBoundingClientRect().right+1)),null,2));
      expect(geometry.artHeights.every(value => value >= 44)).toBe(true);
      expect(geometry.contentWidth).toBe(geometry.stageWidth);
      expect(geometry.canvasWidth).toBe(geometry.tableauWidth);
      expect(accessibility.scrollable).toBe(true);
      frames.push({ scenario, width, height, ...geometry, ...accessibility });
      await page.screenshot({ path: info.outputPath(`${scenario}-${width}x${height}.png`), animations: 'disabled', caret: 'hide' });
    }
    if (scenario === 'demon') {
      for (let step = 0; step < 10; step++) {
        if (await page.locator('[data-phase]').getAttribute('data-phase') === 'WAITING_INPUT') break;
        await command(page, 'advance').click();
      }
      const demonStrikeBtn = command(page, 'NRA_DEMON_STRIKE');
      await expect(demonStrikeBtn).toBeVisible();
      await demonStrikeBtn.click();
      await expect(page.locator('.nb-tableau')).toHaveAttribute('data-last-hero-skill', 'NRA_DEMON_STRIKE');
    }
  }
  expect(errors).toEqual([]);
  expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  await writeFile(info.outputPath('presentation-frames.json'), JSON.stringify({ frames, pageErrors: errors }, null, 2) + '\n');
});

test('the original sword rig reaches the committed target and finishes the battle in the normal UI', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 320, height: 568 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = 42; return array; }
      return random(array);
    };
    crypto.randomUUID = () => '524c60e5-bd7c-489b-83cf-4c51ac2d6af1';
    const impacts: { eventId: string; phase: string | null; outcome: string | null; pixels: string; target?: string; reaction?: string }[] = [];
    Object.defineProperty(window, '__swordImpacts', { value: impacts });
    new MutationObserver(() => {
      const tableau = document.querySelector<HTMLElement>('[data-sword-frame="impact"]');
      const canvas = tableau?.querySelector('canvas');
      const eventId = tableau?.dataset.swordEvent;
      if (canvas && eventId && !impacts.some(item => item.eventId === eventId)) {
        const stage = tableau.closest('[data-phase]');
        const reaction = tableau.querySelector<HTMLElement>(`[data-reaction-event="${eventId}"]`);
        impacts.push({ eventId, phase: stage?.getAttribute('data-phase') ?? null,
          outcome: stage?.querySelector('[data-battle-outcome]')?.textContent ?? null, pixels: canvas.toDataURL(),
          target: reaction?.closest<HTMLElement>('[data-art-actor]')?.dataset.artActor, reaction: reaction?.textContent ?? undefined });
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-sword-frame'] });
  });
  const impacts = () => page.evaluate(() => (window as unknown as {
    __swordImpacts: { eventId: string; phase: string | null; outcome: string | null; pixels: string; target?: string; reaction?: string }[]
  }).__swordImpacts);
  await skipObservedFilms(page);
  await page.goto('/necromance-opening.html');
  await page.getByRole('button', { name: '冒険を始める' }).click();
  await dismissIntroIfPresent(page);
  await page.locator('nav [data-tab="explore"]').click();
  await route(page, 'D1_ENTRY');
  await route(page, 'board-wolf');
  const tableau = page.locator('[data-hero-sword-ready="true"]');
  await expect(tableau).toBeVisible();
  await expect(page.locator('[data-companion-vitals]')).toHaveCount(0);
  await expect(page.locator('.nb-tableau .nb-unit[data-art-role="ENEMY"]')).toHaveAttribute('data-pixel-rendered', 'true');
  const idle = await tableau.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL());
  await page.screenshot({ path: info.outputPath('hero-sword-idle-320x568.png') });
  const before = await saveOf(page);
  await command(page, 'NRA_HERO_ATTACK').click();
  await expect.poll(async () => (await impacts()).length).toBe(1);
  const first = (await impacts())[0];
  expect(first.pixels).not.toBe(idle);
  const after = await saveOf(page);
  const hit = after.events.outbox.find(event => event.eventId === first.eventId)!;
  expect(hit.kind).toBe('ACTION_RESOLVED');
  expect(hit.payload).toMatchObject({ actorId: before.identity.protagonistId, abilityId: 'NRA_HERO_ATTACK' });
  expect(Number(hit.payload.damage)).toBeGreaterThan(0);
  expect(first.target).toBe(hit.payload.targetId);
  expect(first.reaction).toBe('−' + hit.payload.damage);
  await writeFile(info.outputPath('hero-sword-impact.png'), Buffer.from(first.pixels.split(',')[1], 'base64'));
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await page.reload();
  await expect(tableau).toBeVisible();
  expect(await impacts()).toEqual([]);
  await expect(result(page)).toHaveCount(0);

  for (let attempt = 0; attempt < 15; attempt++) {
    await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'WAITING_INPUT');
    const current = await saveOf(page);
    const operation = chooseOpeningAuditInput(current);
    if (operation.kind !== 'ACT_TACTICAL') throw new Error('主人公の手番が必要です。');
    const previousImpacts = (await impacts()).length;
    await page.locator(await battleCommandSelector(page,operation.abilityId,operation.targetId)).click();
    if (operation.abilityId === 'NRA_HERO_ATTACK') await expect.poll(async () => (await impacts()).length).toBe(previousImpacts + 1);
    await expect.poll(async () => (await saveOf(page)).revision).toBeGreaterThan(current.revision);
    if ((await saveOf(page)).combat!.phase === 'SETTLED') break;
  }
  const finished = (await impacts()).at(-1)!;
  expect(finished.phase).toBe('SETTLED');
  expect(finished.outcome).toBe('勝利');
  expect((await saveOf(page)).combat!.outcome).toBe('VICTORY');
  await expect(page.locator('[data-screen="explore"]')).toBeVisible();
  expect(errors).toEqual([]);
  await writeFile(info.outputPath('hero-sword-receipt.json'), JSON.stringify({
    firstHitEventId: first.eventId, damage: hit.payload.damage, target: first.target, reactionAtContact: first.reaction,
    settledHitEventId: finished.eventId, outcomeAtContact: finished.outcome,
    continuedAfterReload: true, errors
  }, null, 2) + '\n');
});
