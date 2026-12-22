import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_REGION_COMPLETION_VERSION,
  NecromanceEquipmentRules,
  getRegisteredRegion,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
} from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { start } from './cycle-test-driver.js';
import { openingView } from '../src/necromance/OpeningView.js';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';
import { registeredBossArt, registeredRegionArt, regionEmblemArt } from '../src/necromance/MapArtCatalog.js';
import { equipmentIconImg, resolveAdoptedEquipmentIcon } from '../src/necromance/EquipmentIconCatalog.js';
import { depth2EquipmentIconData } from '../src/necromance/art/depth2EquipmentIconData.js';

const DEPTH2_REGIONS = [
  'NR_BOTTOMLESS_WELL_TOWN',
  'NR_NAME_MARKET_INN',
  'NR_INVERTED_CEMETERY',
  'NR_BOTTOM_COURT',
] as const;

function grantClear(save: NecromanceSave, regionId: string, label: string) {
  const entry = getRegisteredRegion(regionId);
  (save.progression.regionClears ??= {})[regionId] = {
    version: NECROMANCE_REGION_COMPLETION_VERSION,
    regionId,
    regionLabel: label,
    areaId: entry?.region.clearAreaId ?? 'EXECUTION_HALL',
    boardVersion: 'NB-AREA-BOARD-1.0.0',
    bossEncounterId: 'ENC_FIXTURE_BOSS',
    bossResultId: 'N_victory_depth2_assets',
    returnEventId: 'N_event_depth2_assets_return',
    rulesetVersion: save.rules.rulesetVersion,
    clearedAtRevision: save.revision,
  };
}

/** Synthetic render state: depth 1 cleared, gate beaten, depth 2 regions unlocked. */
function depth2Save(rulesetVersion = NECROMANCE_LATEST_EXECUTION_VERSION): NecromanceSave {
  const save = createNecromanceGame({
    worldId: 'DEPTH2_ASSETS', seed: 42, rulesetVersion,
  });
  save.progression.hero = { level: 57, xp: 0 };
  save.progression.necromancy = { level: 15, xp: 0 };
  grantClear(save, 'NR_FALLEN_CAPITAL', '陥没した王都');
  grantClear(save, 'NR_RUSTED_TRIUMPHAL_ROAD', '錆びた凱旋路');
  grantClear(save, 'NR_UNCOOLING_FOUNDRY', '冷めぬ鋳造区');
  grantClear(save, 'NR_STOPPED_FUNERAL_PROCESSION', '止まった葬列');
  grantClear(save, 'NR_BOTTOMLESS_WELL_TOWN', '底なしの井戸町');
  grantClear(save, 'NR_NAME_MARKET_INN', '名を売る宿場');
  grantClear(save, 'NR_INVERTED_CEMETERY', '逆さの墓地');
  for (const fact of [
    'NBO_PURPOSE', 'NBO_EDGE_REACHED', 'NBO_FIRST_VICTORY', 'NBO_BODY_DECIDED',
    'NBO_SAFE_REGISTERED', 'NBO_STREET_SURVEYED', 'NBO_SHELL_VICTORY', 'NBO_WISP_VICTORY',
    'NBO_GUARDIAN_DEFEATED', 'NB_FACT_REMNANT', 'NB_FACT_BANDIT_MET',
    'NBO_PASSAGE_CONFIRMED', 'NBO_FIRST_LOOP_RETURNED',
  ]) {
    save.knowledge!.factsByViewer[save.identity.protagonistId][fact] = {
      sourceResultId: 'N_fixture_' + fact, observationId: 'N_fixture_obs_' + fact,
      observedByCommandId: null, observedAtRevision: 0,
    };
  }
  save.story!.encounters.gate = {
    definitionId: 'ENC_FP_DEPTH_1_GATEKEEPER', instanceId: 'gate', scope: 'REPEATABLE_EXPLORATION',
    ownerId: save.identity.protagonistId, occurrence: 1, siteId: 'D1_ENTRY', outcome: 'VICTORY',
    resultId: 'gate-victory', opportunityId: null,
  };
  return save;
}

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.DEPTH2_ASSETS?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'DEPTH2_ASSETS',
    actionSeq: seq,
    commandId: 'DEPTH2_ASSETS_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function winCurrentBattle(save: NecromanceSave): NecromanceSave {
  let s = save;
  for (let i = 0; i < 1200 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
    if (s.combat.phase === 'AUTO_PENDING') {
      s = applyOp(s, { kind: 'ADVANCE' });
    } else {
      const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
      s = applyOp(s, {
        kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id,
        directive: null, policyChanges: {},
      });
    }
  }
  for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
    s = applyOp(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  }
  return s;
}

test('depth 2 regions have registered art for map, areas, skills and the depth boss', () => {
  for (const regionId of DEPTH2_REGIONS) {
    const art = registeredRegionArt(regionId);
    expect(art, regionId).toBeTruthy();
    expect(art!.territory.url).toContain('data:image/webp');
    expect(art!.emblem).toContain('data:image/webp');
    expect(Object.keys(art!.areas)).toHaveLength(7);
    expect(Object.keys(art!.skills ?? {})).toHaveLength(2);
    for (const area of Object.values(art!.areas)) {
      expect(area.scenery).toContain('data:image/webp');
      expect(area.boss.url).toContain('data:image/webp');
      expect(area.background.url).toContain('data:image/webp');
      expect(registeredBossArt(area.boss.key)?.url).toBe(area.boss.url);
    }
    expect(regionEmblemArt(regionId)).toBe(art!.emblem);
  }
  const court = registeredRegionArt('NR_BOTTOM_COURT')!;
  expect(court.depthBoss?.boss.key).toBe('ENC_BC_DEPTH_2_JUDGE');
  expect(registeredBossArt('ENC_BC_DEPTH_2_JUDGE')?.url).toBe(court.depthBoss!.boss.url);
});

test('depth 2 map and region details render without temporary-art wording', () => {
  const save = depth2Save();
  const map = openingView(save, 'explore', { mapDepth: '2' }, '').html;
  for (const regionId of DEPTH2_REGIONS) {
    expect(map).toContain(`data-map-territory="${regionId}"`);
    expect(map).toContain(`data-map-region="${regionId}"`);
  }
  expect(map).not.toContain('未踏の地');
  for (const regionId of DEPTH2_REGIONS) {
    const detail = openingView(save, 'explore', { mapDepth: '2', mapRegion: regionId }, '').html;
    expect(detail, regionId).not.toContain('仮素材');
    expect(detail).toContain('魔界の地図 · 地域詳細');
  }
});

test('depth 2 equipment icons cover rare and above, common and magic reuse depth 1', () => {
  expect(Object.keys(depth2EquipmentIconData)).toHaveLength(30);
  const kinds = [
    ['WEAPON', 'BASTION'], ['WEAPON', 'WARDEN'], ['WEAPON', 'GALE'], ['WEAPON', 'EXECUTIONER'],
    ['WEAPON', 'AEGIS'], ['WEAPON', 'ASSASSIN'], ['HEAD', 'BASTION'], ['BODY', 'BASTION'],
    ['ARM', 'BASTION'], ['ACCESSORY', 'BASTION'],
  ] as const;
  for (const [slot, archetype] of kinds) {
    for (const rarity of ['RARE', 'EPIC', 'FLOOR_UNIQUE'] as const) {
      const depth2 = resolveAdoptedEquipmentIcon({ slot, archetype, rarity, depth: 2 });
      const depth1 = resolveAdoptedEquipmentIcon({ slot, archetype, rarity, depth: 1 });
      if (slot === 'ACCESSORY') {
        // Adopted talisman icons are retroactively applied to ACCESSORY across Depth 1-4.
        expect(depth2.url, `${slot}:${rarity}`).toBe(depth1.url);
      } else {
        expect(depth2.url, `${slot}:${rarity}`).not.toBe(depth1.url);
      }
      expect(depth2.url).toContain('data:image/webp');
    }
    for (const rarity of ['COMMON', 'MAGIC'] as const) {
      expect(resolveAdoptedEquipmentIcon({ slot, archetype, rarity, depth: 2 }).url)
        .toBe(resolveAdoptedEquipmentIcon({ slot, archetype, rarity, depth: 1 }).url);
    }
  }
  expect(equipmentIconImg({ slot: 'WEAPON', archetype: 'BASTION', rarity: 'RARE', depth: 2 }))
    .toContain('data-equipment-icon="sword:RARE"');
});

/** Render view HTML inside the real app shell (synthetic saves cannot be encoded). */
async function renderHtml(page: Page, html: string) {
  await page.locator('[data-opening-stage]').evaluate((stage, markup) => {
    stage.innerHTML = markup;
    stage.scrollTop = 0;
  }, html);
}

async function shot(page: Page, dir: string | undefined, name: string) {
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(dir, name), animations: 'disabled', caret: 'hide' });
}

test('depth 2 screens render for visual inspection', async ({ page }) => {
  test.setTimeout(180000);
  const dir = process.env.DEPTH2_SHOT_DIR;
  const save = depth2Save();
  // Depth 2 rare-and-above items for the equipment screen.
  const equipment = save.inventory.equipment!;
  const additions = [
    ['WEAPON', 'BASTION', 'RARE'], ['WEAPON', 'WARDEN', 'EPIC'], ['WEAPON', 'GALE', 'FLOOR_UNIQUE'],
    ['HEAD', 'BASTION', 'EPIC'], ['BODY', 'BASTION', 'FLOOR_UNIQUE'], ['ARM', 'BASTION', 'RARE'],
    ['ACCESSORY', 'BASTION', 'EPIC'],
  ] as const;
  additions.forEach(([slot, archetype, rarity], i) => {
    equipment.items.push(NecromanceEquipmentRules.buildItem({
      id: `DEPTH2_SHOT_${i}`, slot, archetype, rarity, depth: 2, plusLevel: 0,
      rulesetVersion: save.rules.rulesetVersion,
    }));
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await renderHtml(page, openingView(save, 'explore', { mapDepth: '2' }, '').html);
    await expect(page.locator('[data-terrain-depth="2"]')).toBeVisible();
    await shot(page, dir, `depth2-map-${width}.png`);
    for (const [regionId, name] of [
      ['NR_NAME_MARKET_INN', 'inn'], ['NR_INVERTED_CEMETERY', 'cemetery'], ['NR_BOTTOM_COURT', 'court'],
    ] as const) {
      await renderHtml(page, openingView(save, 'explore', { mapDepth: '2', mapRegion: regionId }, '').html);
      await expect(page.locator('[data-map-level="detail"]')).toBeVisible();
      await shot(page, dir, `depth2-detail-${name}-${width}.png`);
    }
    // Equipment screen with depth 2 icons (rendered through the real view;
    // the equipment system activates on its own edition, so render under it).
    const equipSave = structuredClone(save);
    equipSave.rules.rulesetVersion = NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION;
    await renderHtml(page, openingView(equipSave, 'prep', {
      prepCategory: 'equipment', gearView: 'inventory', inventoryFilter: 'ALL',
    }, '').html);
    await shot(page, dir, `depth2-equipment-${width}.png`);
  }

  // Boss battle in the inn's first area (boss art over its battle background).
  let battle = depth2Save();
  const area = getRegisteredRegion('NR_NAME_MARKET_INN')!.areasById.NAME_MARKET_INN_AREA_01;
  battle = applyOp(battle, { kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion });
  // Walk the entry-to-boss path (the board branches).
  const byId = new Map(area.tiles.map(tile => [tile.id, tile]));
  const path: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string): boolean => {
    if (id === area.bossTileId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    for (const next of byId.get(id)?.next ?? []) {
      path.push(next);
      if (walk(next)) return true;
      path.pop();
    }
    return false;
  };
  expect(walk(area.entryTileId)).toBe(true);
  for (const tileId of path) {
    battle = applyOp(battle, { kind: 'OPENING_BOARD_STEP', tileId });
    if (battle.combat && battle.combat.phase !== 'SETTLED') {
      if (tileId === area.bossTileId) break;
      battle = winCurrentBattle(battle);
    }
  }
  expect(battle.combat?.phase).not.toBe('SETTLED');
  const battleHtml = tacticalBattle(battle, { battlePanel: 'actions' }, false, new BattlePlayback(), true).html;
  expect(battleHtml).toContain('名札を数える門番');
  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await renderHtml(page, battleHtml);
    await shot(page, dir, `depth2-battle-inn-boss-${width}.png`);
  }
});

test('depth 3 gate, first sortie, direct attack, omen, frenzy and return', async () => {
  await firstDepthThreeSortie();
});

test('depth 3 first sortie fits both portrait viewports', async ({ page }) => {
  test.setTimeout(150000);
  await firstDepthThreeSortie(page);
});

async function firstDepthThreeSortie(page?: Page) {
  let battle = depth2Save('NB-SUPPLY-CONTACT-1.61.0');
  battle = applyOp(battle, { kind: 'OPENING_BEGIN' });
  grantClear(battle, 'NR_BOTTOM_COURT', '底の裁判所');
  const map = () => openingView(battle, 'explore', { mapDepth: '3' }, '').html;
  expect(map().includes('data-terrain-depth="3"')).toBe(false);
  battle.story!.encounters.judge = { ...battle.story!.encounters.gate,
    definitionId: 'ENC_BC_DEPTH_2_JUDGE', instanceId: 'judge', resultId: 'judge-victory' };
  if (page) await start(page);
  const inspect = async (html: string, name: string) => {
    expect(html.length).toBeGreaterThan(100);
    if (!page) return;
    for (const [width, height] of [[390, 844], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await renderHtml(page, html);
      await shot(page, process.env.DEPTH3_SHOT_DIR, name + '-' + width + '.png');
      const overflow = await page.locator('[data-opening-stage] button:visible').evaluateAll(buttons =>
        buttons.filter(b => {
          const r = b.getBoundingClientRect();
          return r.left < -1 || r.right > innerWidth + 1;
        }).map(b => b.textContent?.trim()));
      expect(overflow).toEqual([]);
    }
  };
  expect(map().includes('data-terrain-depth="3"')).toBe(true);
  await inspect(map(), 'map');
  const area = getRegisteredRegion('NR_ARTISAN_GRAVEYARD')!.areasById.ARTISAN_GRAVEYARD_AREA_01;
  await inspect(openingView(battle, 'explore', { mapDepth: '3', mapRegion: 'NR_ARTISAN_GRAVEYARD' }, '').html, 'region');
  battle = applyOp(battle, { kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion });
  // Walk the entry-to-boss path (the board branches).
  const byId = new Map(area.tiles.map(tile => [tile.id, tile]));
  const path: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string): boolean => {
    if (id === area.bossTileId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    for (const next of byId.get(id)?.next ?? []) {
      path.push(next);
      if (walk(next)) return true;
      path.pop();
    }
    return false;
  };
  expect(walk(area.entryTileId)).toBe(true);
  for (const tileId of path) {
    battle = applyOp(battle, { kind: 'OPENING_BOARD_STEP', tileId });
    if (battle.combat && battle.combat.phase !== 'SETTLED') {
      if (tileId === area.bossTileId) break;
      battle = winCurrentBattle(battle);
    }
  }
  expect(battle.combat?.phase).not.toBe('SETTLED');

  let omen = false, frenzy = false, direct = false;
  // Keep both actors alive for the presentation checks, independent of tuning.
  for (let i = 0; i < 500 && battle.combat && battle.combat.phase !== 'SETTLED'; i++) {
    const combat = battle.combat;
    const enemy = combat.participants.find(p => p.role === 'ENEMY')!;
    const html = () => tacticalBattle(battle, { battlePanel: 'actions' }, false, new BattlePlayback(), true).html;
    if (!omen && combat.control?.enemyIntent) {
      expect(html().includes('作りかけを数える門番')).toBe(true);
      await inspect(html(), 'omen');
      omen = true;
    }
    if (!frenzy && combat.control?.bossFrenzy) {
      expect(combat.control.bossFrenzy.activatedAtHeroTurn).toBe(47);
      expect(html().includes('data-boss-frenzy-banner')).toBe(true);
      await inspect(html(), 'frenzy');
      frenzy = true;
    }
    battle.inventory.resourcesByOwner[battle.identity.protagonistId].hp = 999999;
    battle.inventory.resourcesByOwner[enemy.id].hp = frenzy && direct ? 1 : 999999;
    battle = applyOp(battle, combat.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : {
      kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {},
    });
    direct ||= JSON.stringify(battle.events.outbox).includes('"directAttack":true');
  }
  expect({ omen, frenzy, direct }).toEqual({ omen: true, frenzy: true, direct: true });
  battle = winCurrentBattle(battle);
  battle = applyOp(battle, { kind: 'RETURN' });
  expect(battle.expedition.siteId).toBe('B0');
}
