import { expect, test } from '@playwright/test';
import { NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_STAT_KEYS_18 } from '@necromance/cardinal-engine';
import type { NecromanceStats18 } from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  encodeNecromanceSave,
  getNecromanceOpeningBoard,
  getNecromanceOpeningRequests,
} from '@necromance/core-runtime';
import type { NecromanceBattleResult, NecromanceSave, Operation } from '@necromance/core-runtime';
import { openingView } from '../src/necromance/OpeningView.js';
import { equipmentRoleLines } from '../src/necromance/PreparationViews.js';
import { battleSettlementView, bindingResultView } from '../src/necromance/ResultsView.js';
import { worldPanel } from '../src/necromance/WorldPanel.js';
import { commit, finish, raw, restoreRecord, route, start, state, tab } from './cycle-test-driver.js';

function freshSave(): NecromanceSave {
  return createNecromanceGame({ worldId: 'P1_TEST', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
}

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.P1_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'P1_TEST',
    actionSeq: seq,
    commandId: 'P1_TEST_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function winCurrentBattle(save: NecromanceSave, acquireChoice: 'ACQUIRE' | 'MATERIAL'): NecromanceSave {
  let s = save;
  for (let i = 0; i < 1200 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
    if (s.combat.phase === 'AUTO_PENDING') {
      s = applyOp(s, { kind: 'ADVANCE' });
    } else {
      const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
      const heroRes = s.inventory.resourcesByOwner[s.identity.protagonistId];
      const loadout = s.progression.training?.loadout;
      const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
      const abilityId = s.combat.control?.enemyIntent && equipped.includes('NRA_HERO_BREAK') && heroRes.sp >= 15
        ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK';
      s = applyOp(s, { kind: 'ACT_TACTICAL', abilityId, targetId: enemy.id, directive: null, policyChanges: {} });
    }
  }
  expect(s.combat?.outcome).toBe('VICTORY');
  for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
    s = applyOp(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: acquireChoice });
  }
  return s;
}

function injectUndead(save: NecromanceSave, id: string, speciesId: string, name: string): NecromanceSave {
  const next = structuredClone(save);
  next.actors.undeadById[id] = {
    individualId: id,
    coreId: id + '_core',
    name,
    origin: { kind: 'ECOLOGICAL_MONSTER', speciesId, encounterId: 'ENC_TEST', bodyId: 'BODY_TEST', opportunityId: 'OPP_TEST', victoryResultId: 'RES_TEST' },
    growth: { level: 1, xp: 0 },
    policy: 'ASSAULT',
    favorite: false,
    dispersedExpeditionId: null,
    tactics: [],
  } as NecromanceSave['actors']['undeadById'][string];
  next.ownership.ownedIds.push(id);
  next.inventory.resourcesByOwner[id] = { hp: 100, sp: 100 };
  return next;
}

test('P1-3 first departure goes straight to confirmation only when the road is the sole destination', () => {
  const fresh = freshSave();
  const home = openingView(fresh, 'home', {}, '').html;
  expect(home).toContain('data-depart-direct="D1_ENTRY"');
  expect(home).toContain('崩落街道へ出発');
  // 地図は任意のまま残る
  expect(home).toContain('魔界の地図');

  // 帰還済みセーブでは直行しない
  const returned = structuredClone(fresh);
  (returned.story!.results as Record<string, unknown>).NBO_RETURN = { resultId: 'RES_RETURN' };
  expect(openingView(returned, 'home', {}, '').html).not.toContain('data-depart-direct');
});

test('P1-2 skill first choice appears at Lv.2 with an empty slot and never overwrites equipped skills', () => {
  const lv2 = structuredClone(freshSave());
  lv2.progression.hero = { level: 2, xp: 0 };
  const skills = openingView(lv2, 'prep', { prepCategory: 'training' }, '').html;
  expect(skills).toContain('data-skill-first-choice');
  expect(skills).toContain('攻撃寄り');
  expect(skills).toContain('誓いの突破');
  expect(skills).toContain('勇者本人で押し切る選択');
  expect(skills).toContain('支援寄り');
  expect(skills).toContain('弔いの号令');
  expect(skills).toContain('死霊術で味方を活かす選択');
  expect(skills).toContain('装着済みの技はそのまま残ります');

  // 既に装着済みなら二択は出ない
  const equipped = structuredClone(lv2);
  equipped.progression.training!.loadout = { skills: ['NRA_BIND', 'NRA_HERO_BREAK'] };
  expect(openingView(equipped, 'prep', { prepCategory: 'training' }, '').html).not.toContain('data-skill-first-choice');

  // Lv.1 ではまだ選択が生まれない
  expect(openingView(freshSave(), 'prep', { prepCategory: 'training' }, '').html).not.toContain('data-skill-first-choice');
});

test('P1-2 roster shows undead roles derived from species skills', () => {
  let save = injectUndead(freshSave(), 'U_WOLF', 'NRS_WOLF', '狼の死霊');
  save = injectUndead(save, 'U_SLIME', 'NRS_SLIME', '粘体の死霊');
  save.ownership.deployedIds = ['U_WOLF'];
  const roster = openingView(save, 'roster', {}, '').html;
  expect(roster).toContain('追撃');
  expect(roster).toContain('着弾遅延');
  const swap = openingView(save, 'roster', { rosterView: 'swap' }, '').html;
  expect(swap).toContain('役割 着弾遅延');
  expect(swap).toContain('敵の行動を遅らせて着弾をずらす役');
  const detail = openingView(save, 'roster', { rosterId: 'U_WOLF' }, '').html;
  expect(detail).toContain('data-roster-role="追撃"');
  expect(detail).toContain('敵に追撃して削る攻め役');
});

test('P1-2 victory settlement compares binding, material and passing from the second body onward', () => {
  const battle = {
    id: 'B1', encounterId: 'ENC1', outcome: 'VICTORY', col: 10, xp: 5, spSpent: 0, actions: 1,
    grants: [], drops: [],
    body: { opportunityId: 'OPP1', speciesId: 'NRS_WOLF', choice: null },
  } as unknown as NecromanceBattleResult;
  const withOne = injectUndead(freshSave(), 'U1', 'NRS_SHELL', '殻の死霊');
  const html = battleSettlementView(battle, withOne, '<button type="button">死霊にする</button>', 8000);
  expect(html).toContain('data-settlement-compare');
  expect(html).toContain('成功率 80%');
  expect(html).toContain('固有技は');
  expect(html).toContain('役割：追撃');
  expect(html).toContain('研究残滓 +1');
  expect(html).toContain('武具の強化に使います');

  // 1体目（所持0）では比較表を出さない
  const first = battleSettlementView(battle, freshSave(), '<button type="button">死霊にする</button>', 10000);
  expect(first).not.toContain('data-settlement-compare');
  expect(first).toContain('初めての死霊化は必ず成功します');
});

test('P1-3 first binding shows a short conversation and does not refire for later bindings', () => {
  const base = injectUndead(freshSave(), 'U1', 'NRS_WOLF', '狼の死霊');
  const save = structuredClone(base);
  save.combat = { encounterId: 'ENC1', phase: 'SETTLED', outcome: 'VICTORY' } as NecromanceSave['combat'];
  save.expedition.siteId = 'D1_ENTRY';
  (save.story!.encounters as Record<string, unknown>).ENC1 = { siteId: 'D1_ENTRY', definitionId: 'DEF1' };
  const battle = {
    id: 'B1', encounterId: 'ENC1', outcome: 'VICTORY',
    body: { opportunityId: 'OPP1', speciesId: 'NRS_WOLF', choice: 'ACQUIRE', individualId: 'U1', bindingAttempt: { success: true, chanceBps: 10000 } },
  } as unknown as NecromanceBattleResult;
  const html = bindingResultView(battle, save);
  expect(html).toContain('data-first-binding-talk');
  expect(html).toContain('ロリイン');
  expect(html).toContain('狼の死霊');

  // 2体目以降（成功率80%）では会話は出ない
  const second = structuredClone(save);
  second.ownership.ownedIds.push('U2');
  const battle2 = structuredClone(battle) as unknown as { body: { bindingAttempt: { chanceBps: number } } };
  battle2.body.bindingAttempt.chanceBps = 8000;
  expect(bindingResultView(battle2 as unknown as NecromanceBattleResult, second)).not.toContain('data-first-binding-talk');
});

test('P1-2 equipment role lines derive only from stat deltas', () => {
  const stats = (over: Partial<NecromanceStats18>): NecromanceStats18 =>
    Object.fromEntries(NECROMANCE_STAT_KEYS_18.map(key => [key, over[key] ?? 0])) as NecromanceStats18;
  const current = stats({ patk: 100, agi: 10 });
  const faster = stats({ patk: 90, agi: 14 });
  const lines = equipmentRoleLines(current, faster);
  expect(lines.join(' ')).toContain('素早さが上がり');
  expect(lines.join(' ')).toContain('火力は落ちる');
  expect(equipmentRoleLines(current, current)).toEqual([]);
});

test('P1-3 world panel leads with supply results and keeps tick in details', () => {
  const save = freshSave();
  const summary = worldPanel(save).html;
  expect(summary).toContain('data-world-headline');
  expect(summary.indexOf('data-world-headline')).toBeLessThan(summary.indexOf('時間の詳細'));
  expect(summary).toContain('tick</p></details>');
  const report = worldPanel(save, undefined, '', 'report').html;
  expect(report).toContain('data-world-headline');
  expect(report).toContain('時間の詳細');
});

test('P1-3 first return keeps requests, recovery and explored tiles; re-sortie offers auto-walk', () => {
  let s = freshSave();
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  s = winCurrentBattle(s, 'ACQUIRE');
  expect(s.ownership.ownedIds).toHaveLength(1);
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'PREPARE_FIRST_UNDEAD', individualId: s.ownership.ownedIds[0] });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // 初帰還の利点: 拠点に戻り、依頼が開き、HP/SPが回復し、踏破が残る
  expect(s.expedition.siteId).toBe('B0');
  const requests = getNecromanceOpeningRequests(s);
  expect(requests.some(r => r.status === 'AVAILABLE')).toBe(true);
  const heroRes = s.inventory.resourcesByOwner[s.identity.protagonistId];
  expect(heroRes.hp).toBeGreaterThan(0);

  // 再出撃: 踏破済み区画への自動歩行ショートカットが出る
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  const board = getNecromanceOpeningBoard(s);
  expect(board?.tiles.some(tile => tile.explored)).toBe(true);
  const explore = openingView(s, 'explore', {}, '').html;
  expect(explore).toContain('data-autowalk-shortcuts');
  expect(explore).toContain('自動で歩く');
});

test('P1-2/P1-3 browser flow at 320 and 390px: first skill fills the empty slot and survives reload', async ({ page }) => {
  test.setTimeout(90_000);
  // 実操作でLv.2・帰還済みのセーブを作る
  let s = freshSave();
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  s = winCurrentBattle(s, 'ACQUIRE');
  expect(s.progression.hero.level).toBe(2);
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'PREPARE_FIRST_UNDEAD', individualId: s.ownership.ownedIds[0] });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  for (const [width, height] of [[320, 568], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/necromance-opening.html');
    await restoreRecord(page, { current: encodeNecromanceSave(s), generation: 1, backups: [], archives: [] });
    await page.reload();
    await expect(tab(page, 'home')).toBeVisible();
    await page.locator('[data-home-tile="skills"]').click();
    await expect(page.locator('[data-skill-first-choice]')).toBeVisible();
    const overflow = await page.locator('#nb-opening').evaluate(root => {
      const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
      return stage.scrollWidth > stage.clientWidth + 1;
    });
    expect(overflow, `horizontal overflow at ${width}px`).toBe(false);
    const ability = width === 390 ? 'NRA_DOMINION' : 'NRA_HERO_BREAK';
    const initial = await raw(page);
    await expect(page.locator('[data-skill-slot="2"]')).toHaveAttribute('aria-pressed', 'true');
    // Even after inspecting the occupied slot, the first-choice shortcut only fills the empty one.
    if (width === 320) await page.locator('[data-skill-pick-slot="1"]').click();
    await page.locator(`[data-skill-first-choice] [data-skill-pick-candidate="${ability}"]`).click();
    await page.locator('[data-skill-open-confirm]').click();
    await expect(page.locator('[data-skill-confirm-diff]')).toContainText('空き枠');
    await expect(page.locator('[data-run="equip-slot"]')).toHaveText('枠2に装備する');
    await page.getByRole('button', { name: 'キャンセル' }).click();
    expect(await raw(page)).toBe(initial);
    await page.locator('[data-skill-open-confirm]').click();
    const saved = await commit(page, '[data-run="equip-slot"]');
    expect(saved.progression.training!.loadout).toEqual({ skills: ['NRA_BIND', ability] });
    await expect(page.locator('[data-skill-first-choice]')).toHaveCount(0);
    await page.reload();
    await expect(tab(page, 'home')).toBeVisible();
    expect((await state(page)).progression.training!.loadout).toEqual(saved.progression.training!.loadout);
    // An intentional replacement in the regular list must still use the selected slot.
    await page.locator('[data-home-tile="skills"]').click();
    await page.locator('[data-skill-pick-slot="1"]').click();
    await page.locator(`[data-learned-skill="${ability}"]`).click();
    await expect(page.locator('[data-skill-open-confirm]')).toBeDisabled();
    const other = width === 390 ? 'NRA_HERO_BREAK' : 'NRA_DOMINION';
    await page.locator(`[data-learned-skill="${other}"]`).click();
    await page.locator('[data-skill-open-confirm]').click();
    await expect(page.locator('[data-run="equip-slot"]')).toHaveText('枠1を差し替える');
    const changed = await commit(page, '[data-run="equip-slot"]');
    expect(changed.progression.training!.loadout).toEqual({ skills: [other, ability] });
  }
});

for (const [width, height] of [[320, 568], [390, 844]] as const) {
  test(`first victory at ${width}: learn now, equip only at a safe point`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await start(page, 42);
    await page.locator('[data-depart-direct="D1_ENTRY"]').click();
    await commit(page, '[data-primary-action="depart-map"]');
    await route(page, 'board-wolf');
    await finish(page);
    const settlement = page.locator('[data-battle-settlement]');
    await expect(settlement.locator('[data-skill-learned]')).toHaveCount(2);
    await expect(settlement.locator('[data-result-go="training"]')).toHaveCount(0);
    await page.reload();
    await expect(settlement).toBeVisible();
    await expect(settlement.locator('[data-result-go="training"]')).toHaveCount(0);
    const pending = (await state(page)).ownership.opportunities.find(o => o.choice === null)!;
    const bound = await route(page, pending.opportunityId + '_ACQUIRE');
    await route(page, 'board-refuge');
    const deployed = await commit(page, '[data-run="refuge-prepare"]');
    expect(deployed.ownership.deployedIds).toEqual([bound.ownership.ownedIds[0]]);
    await expect(page.locator('[data-exploration-location]')).toHaveText('石垣の陰');
    await route(page, 'board-canal');
    await route(page, 'board-chapel');
    await route(page, 'board-exit');
    const report = page.getByRole('region', { name: '冒険の成果' });
    await expect(report.locator('[data-result-go="home"]')).toBeInViewport({ ratio: 1 });
    await report.locator('[data-journey-detail] > summary').click();
    await report.locator('[data-result-go="training"]').click();
    await expect(page.locator('[data-skill-first-choice]')).toBeVisible();
    await expect(page.locator('[data-skill-open-confirm]')).toBeEnabled();
  });
}

test('P1-3 browser: first departure button lands on the confirmation screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, 42);
  await page.locator('[data-depart-direct="D1_ENTRY"]').click();
  await expect(page.locator('[data-map-level="confirm"]')).toBeVisible();
  await expect(page.locator('[data-primary-action="depart-map"]')).toBeVisible();
});
