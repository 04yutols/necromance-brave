import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_REGION_COMPLETION_VERSION,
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
import { equipmentDisplayName, resolveAdoptedEquipmentIcon } from '../src/necromance/EquipmentIconCatalog.js';
import { depth4EquipmentIconData } from '../src/necromance/art/depth4EquipmentIconData.js';
import { depth34MapArtData } from '../src/necromance/art/depth34MapArtData.js';
import { DEMON_FORM_VFX_ASSETS } from '../src/necromance/art/demonFormVfxCatalog.js';
import {
  depthBossPinArt,
  depthMaps,
  registeredBossArt,
  registeredRegionArt,
  registeredSkillIcon,
} from '../src/necromance/MapArtCatalog.js';
import { resolveAdoptedSkillIcon } from '../src/necromance/SkillIconCatalog.js';

const DEPTH4_STAGED_VERSION = 'NB-SUPPLY-CONTACT-1.67.0';

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.DEPTH4_UI?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    commandId: `d4ui_${seq}`,
    producerId: 'DEPTH4_UI',
    actionSeq: seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function winCurrentBattle(save: NecromanceSave): NecromanceSave {
  let current = save;
  for (let i = 0; i < 400 && current.combat && current.combat.phase !== 'SETTLED'; i++) {
    const combat = current.combat;
    const enemy = combat.participants.find(p => p.role === 'ENEMY')!;
    current.inventory.resourcesByOwner[current.identity.protagonistId].hp = 999999;
    current.inventory.resourcesByOwner[enemy.id].hp = 1;
    current = applyOp(current, combat.phase === 'AUTO_PENDING'
      ? { kind: 'ADVANCE' }
      : { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
  }
  expect(current.combat?.outcome).toBe('VICTORY');
  for (const opp of current.ownership.opportunities.filter(o => o.choice === null)) {
    current = applyOp(current, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'PASS' });
  }
  return current;
}

function recordVictoryEncounter(save: NecromanceSave, key: string, definitionId: string) {
  save.story!.encounters[key] = {
    definitionId,
    instanceId: key,
    scope: 'REPEATABLE_EXPLORATION',
    ownerId: save.identity.protagonistId,
    occurrence: 1,
    siteId: 'D1_ENTRY',
    outcome: 'VICTORY',
    resultId: `${key}_win`,
    opportunityId: null,
  };
}

function grantClear(save: NecromanceSave, regionId: string, label: string) {
  const entry = getRegisteredRegion(regionId);
  (save.progression.regionClears ??= {})[regionId] = {
    version: NECROMANCE_REGION_COMPLETION_VERSION,
    regionId,
    regionLabel: label,
    areaId: entry?.region.clearAreaId ?? 'EXECUTION_HALL',
    boardVersion: 'NB-AREA-BOARD-1.0.0',
    bossEncounterId: 'ENC_FIXTURE_BOSS',
    bossResultId: `N_victory_${regionId}`,
    returnEventId: `N_return_${regionId}`,
    rulesetVersion: save.rules.rulesetVersion,
    clearedAtRevision: save.revision,
  };
}

function depth3ClearedSave(rulesetVersion: string): NecromanceSave {
  let save = createNecromanceGame({ worldId: 'DEPTH4_UI', seed: 42, rulesetVersion });
  save = applyOp(save, { kind: 'OPENING_BEGIN' });
  save.progression.hero = { level: 78, xp: 0 };
  save.progression.necromancy = { level: 20, xp: 0 };
  save.progression.jobs = { current: 'BREAKER_KNIGHT', gate: 2, points: { BREAKER_KNIGHT: 80 }, firstGroups: [], recentReplay: {} };
  save = applyOp(save, { kind: 'RECOVER' });
  for (const [id, label] of [
    ['NR_FALLEN_CAPITAL', '陥没した王都'],
    ['NR_RUSTED_TRIUMPHAL_ROAD', '錆びた凱旋路'],
    ['NR_UNCOOLING_FOUNDRY', '冷めぬ鋳造区'],
    ['NR_STOPPED_FUNERAL_PROCESSION', '止まった葬列'],
    ['NR_BOTTOMLESS_WELL_TOWN', '底なしの井戸町'],
    ['NR_NAME_MARKET_INN', '名を売る宿場'],
    ['NR_INVERTED_CEMETERY', '逆さの墓地'],
    ['NR_BOTTOM_COURT', '底の裁判所'],
    ['NR_ARTISAN_GRAVEYARD', '職人の墓場'],
    ['NR_MERCENARY_LODGE', '傭兵の宿場跡'],
    ['NR_TRIAL_CORRIDOR', '試練の回廊'],
    ['NR_DEMON_ALTAR', '魔神の祭壇'],
  ] as const) {
    grantClear(save, id, label);
  }
  for (const fact of [
    'NBO_PURPOSE', 'NBO_EDGE_REACHED', 'NBO_FIRST_VICTORY', 'NBO_BODY_DECIDED',
    'NBO_SAFE_REGISTERED', 'NBO_STREET_SURVEYED', 'NBO_SHELL_VICTORY', 'NBO_WISP_VICTORY',
    'NBO_GUARDIAN_DEFEATED', 'NB_FACT_REMNANT', 'NB_FACT_BANDIT_MET',
    'NBO_PASSAGE_CONFIRMED', 'NBO_FIRST_LOOP_RETURNED',
  ]) {
    save.knowledge!.factsByViewer[save.identity.protagonistId][fact] = {
      sourceResultId: `N_fixture_${fact}`,
      observationId: `N_fixture_obs_${fact}`,
      observedByCommandId: null,
      observedAtRevision: 0,
    };
  }
  recordVictoryEncounter(save, 'gate', 'ENC_FP_DEPTH_1_GATEKEEPER');
  recordVictoryEncounter(save, 'judge', 'ENC_BC_DEPTH_2_JUDGE');
  return save;
}

test('depth 4 gate, first sortie to Ash Pilgrim Road 01, omen, frenzy 47, direct attack, and return', () => {
  const latestSave = depth3ClearedSave(NECROMANCE_LATEST_EXECUTION_VERSION);
  recordVictoryEncounter(latestSave, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  expect(openingView(latestSave, 'explore', { mapDepth: '4' }, '').html.includes('data-terrain-depth="4"')).toBe(true);

  let battle = depth3ClearedSave(DEPTH4_STAGED_VERSION);
  const mapHtml = () => openingView(battle, 'explore', { mapDepth: '4' }, '').html;
  expect(mapHtml().includes('data-terrain-depth="4"')).toBe(false);

  recordVictoryEncounter(battle, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  expect(mapHtml().includes('data-terrain-depth="4"')).toBe(true);
  expect(mapHtml().includes('灰かぶりの巡礼路')).toBe(true);

  const regionHtml = openingView(battle, 'explore', { mapDepth: '4', mapRegion: 'NR_ASH_PILGRIM_ROAD' }, '').html;
  expect(regionHtml.includes('灰の門前')).toBe(true);
  expect(regionHtml.includes('仮素材')).toBe(false);

  const area = getRegisteredRegion('NR_ASH_PILGRIM_ROAD')!.areasById.ASH_PILGRIM_ROAD_AREA_01;
  battle = applyOp(battle, { kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion });

  const byId = new Map(area.tiles.map(t => [t.id, t]));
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
  for (let i = 0; i < 500 && battle.combat && battle.combat.phase !== 'SETTLED'; i++) {
    const combat = battle.combat;
    const enemy = combat.participants.find(p => p.role === 'ENEMY')!;
    const html = () => tacticalBattle(battle, { battlePanel: 'actions' }, false, new BattlePlayback(), true).html;
    if (!omen && combat.control?.enemyIntent) {
      expect(html().includes('灰を数える巡礼者')).toBe(true);
      omen = true;
    }
    if (!frenzy && combat.control?.bossFrenzy) {
      expect(combat.control.bossFrenzy.activatedAtHeroTurn).toBe(47);
      expect(html().includes('data-boss-frenzy-banner')).toBe(true);
      frenzy = true;
    }
    battle.inventory.resourcesByOwner[battle.identity.protagonistId].hp = 999999;
    battle.inventory.resourcesByOwner[enemy.id].hp = frenzy && direct ? 1 : 999999;
    battle = applyOp(battle, combat.phase === 'AUTO_PENDING'
      ? { kind: 'ADVANCE' }
      : { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
    direct ||= JSON.stringify(battle.events.outbox).includes('"directAttack":true');
  }
  expect({ omen, frenzy, direct }).toEqual({ omen: true, frenzy: true, direct: true });

  battle = winCurrentBattle(battle);
  battle = applyOp(battle, { kind: 'RETURN' });
  expect(battle.expedition.siteId).toBe('B0');
});

test('tier 3 job teaser appears after Region 4 Area 04 clear and return with 6 locked tiles', () => {
  let save = depth3ClearedSave(DEPTH4_STAGED_VERSION);
  grantClear(save, 'NR_ASH_PILGRIM_ROAD', '灰かぶりの巡礼路');
  grantClear(save, 'NR_EMBER_HAMLET', '残り火の集落');
  grantClear(save, 'NR_REVERSE_STYX', '逆流する冥河');
  recordVictoryEncounter(save, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');

  const beforeHtml = openingView(save, 'prep', { prepCategory: 'jobs' }, '').html;
  expect(beforeHtml.includes('data-job-tier3-preview')).toBe(false);

  const area04 = getRegisteredRegion('NR_NAMELESS_GRAVE_HILL')!.areasById.NAMELESS_GRAVE_HILL_AREA_04;
  recordVictoryEncounter(save, 'ng04_boss', area04.boss.encounterId);
  (save.openingProgress!.board.definitionAreas as Record<string, unknown>)[area04.areaId] = {
    sortie: 1,
    boardVersion: area04.boardVersion,
    path: [],
    visited: { setValues: [] },
    cleared: true,
    returnedAfterClear: true,
    clues: { setValues: [] },
    keys: { setValues: [] },
  };

  expect(save.progression.jobs!.gate).toBe(2);
  const afterHtml = openingView(save, 'prep', { prepCategory: 'jobs' }, '').html;
  expect(afterHtml.includes('data-job-tier3-preview')).toBe(true);
  expect(afterHtml.includes('深度5で解放')).toBe(true);
  for (const label of ['断界騎士', '幽陣の将', '時縛の楔師', '聖域の治癒師', '冥誓の勇者', '死霊統率者']) {
    expect(afterHtml.includes(label)).toBe(true);
  }
  for (const jobId of ['RIFT_KNIGHT', 'GHOST_GENERAL', 'TIME_WARDEN', 'SANCTUARY', 'OATH_HERO', 'SOUL_MASTER']) {
    expect(afterHtml.includes(`data-job-preview="${jobId}"`)).toBe(true);
    expect(afterHtml.includes(`data-job-silhouette="${jobId}"`)).toBe(true);
  }
});

test('depth 4 30 equipment names, retroactive talisman names for depth 1-3, and placeholder icons resolve', () => {
  const depth4Expected: readonly [Parameters<typeof equipmentDisplayName>[0]['slot'], Parameters<typeof equipmentDisplayName>[0]['archetype'], string, string, string][] = [
    ['WEAPON', 'BASTION', '巡礼路の剣', '灰を払う剣', '残り火すべてを斬る剣'],
    ['WEAPON', 'WARDEN', '炉守りの杖', '火を分ける杖', 'すべての残り火を呼ぶ杖'],
    ['WEAPON', 'GALE', '渡し場の弓', '流れを射る弓', '逆流の先を射抜く弓'],
    ['WEAPON', 'EXECUTIONER', '薪割りの斧', '堰を砕く斧', '逆流すべてを砕く斧'],
    ['WEAPON', 'AEGIS', '冥河の槍', '流れを突く槍', '渡れなかったすべてを突く槍'],
    ['WEAPON', 'ASSASSIN', '墓守の短剣', '名を剥ぐ短剣', '名なしの影を断つ短剣'],
    ['HEAD', 'BASTION', '巡礼者の兜', '灰を聞く兜', 'すべての巡礼者を被る兜'],
    ['BODY', 'BASTION', '集落の鎧', '火を背負う鎧', 'すべての残り火を纏う鎧'],
    ['ARM', 'BASTION', '川守りの籠手', '流れを受け止める籠手', 'すべての逆流を引き受ける籠手'],
    ['ACCESSORY', 'BASTION', '巡礼札の護符', '名を刻む護符', '名なしすべてを守る護符'],
  ];
  for (const [slot, archetype, rare, epic, unique] of depth4Expected) {
    expect(equipmentDisplayName({ slot, archetype, rarity: 'RARE', name: 'x', depth: 4 })).toBe(rare);
    expect(equipmentDisplayName({ slot, archetype, rarity: 'EPIC', name: 'x', depth: 4 })).toBe(epic);
    expect(equipmentDisplayName({ slot, archetype, rarity: 'FLOOR_UNIQUE', name: 'x', depth: 4 })).toBe(unique);
    const icon = resolveAdoptedEquipmentIcon({ slot, archetype, rarity: 'RARE', depth: 4 });
    expect(icon.url.startsWith('data:image/webp;base64,')).toBe(true);
  }
  expect(Object.keys(depth4EquipmentIconData)).toHaveLength(30);

  for (const depth of [1, 2, 3]) {
    for (const rarity of ['RARE', 'EPIC', 'FLOOR_UNIQUE'] as const) {
      const name = equipmentDisplayName({ slot: 'ACCESSORY', archetype: 'BASTION', rarity, name: 'x', depth });
      expect(name.includes('護符')).toBe(true);
      expect(name.includes('脛当て')).toBe(false);
      // Retroactive talisman icon parity across Depth 1-4
      const icon = resolveAdoptedEquipmentIcon({ slot: 'ACCESSORY', archetype: 'BASTION', rarity, depth });
      const d4Icon = resolveAdoptedEquipmentIcon({ slot: 'ACCESSORY', archetype: 'BASTION', rarity, depth: 4 });
      expect(icon.url).toBe(d4Icon.url);
    }
  }

  for (const id of [
    'NRA_ASH_CLEAR_WEDGE', 'NRA_PILGRIM_ORDER', 'NRA_SHARED_FIRE_WEDGE', 'NRA_HAMLET_ORDER',
    'NRA_CURRENT_CUT_WEDGE', 'NRA_FERRY_ORDER', 'NRA_ENGRAVE_WEDGE', 'NRA_GRAVEKEEPER_ORDER',
  ]) {
    expect(resolveAdoptedSkillIcon(id)?.startsWith('data:image/webp;base64,')).toBe(true);
  }
});

test('depth 4 adopted 164 assets are registered across regions, maps, tier 3 portraits, and demon-form VFX', () => {
  const depth4Regions = [
    'NR_ASH_PILGRIM_ROAD',
    'NR_EMBER_HAMLET',
    'NR_REVERSE_STYX',
    'NR_NAMELESS_GRAVE_HILL',
  ] as const;
  for (const regionId of depth4Regions) {
    const art = registeredRegionArt(regionId);
    expect(art, regionId).toBeTruthy();
    expect(Object.keys(art!.areas)).toHaveLength(7);
    expect(art!.emblem).toContain('data:image/webp');
    expect(art!.territory.url).toContain('data:image/webp');
    expect(art!.pinIcons.unlockedPin).toContain('data:image/webp');
  }
  const graveHill = registeredRegionArt('NR_NAMELESS_GRAVE_HILL')!;
  expect(graveHill.depthBoss?.boss.key).toBe('ENC_NG_DEPTH_4_ASH_PILGRIM');
  expect(registeredBossArt('ENC_NG_DEPTH_4_ASH_PILGRIM')?.url).toBe(graveHill.depthBoss!.boss.url);

  for (const skillId of [
    'NRA_ASH_CLEAR_WEDGE', 'NRA_PILGRIM_ORDER',
    'NRA_SHARED_FIRE_WEDGE', 'NRA_HAMLET_ORDER',
    'NRA_CURRENT_CUT_WEDGE', 'NRA_FERRY_ORDER',
    'NRA_ENGRAVE_WEDGE', 'NRA_GRAVEKEEPER_ORDER',
  ]) {
    expect(registeredSkillIcon(skillId), skillId).toContain('data:image/webp');
  }

  for (const depth of [3, 4] as const) {
    const key = depth === 3 ? 'DEPTH_3' : 'DEPTH_4';
    const map = depthMaps.find(item => item.depth === depth)!;
    expect(map.base).toBe(depth34MapArtData[key].base.url);
    expect(map.fog).toBe(depth34MapArtData[key].fog.url);
    expect(map.unexplored).toBe(depth34MapArtData[key].unexplored.url);
    expect(map.entrance?.url).toBe(depth34MapArtData[key].entrance.url);
    expect(depthBossPinArt(depth)).toBe(depth34MapArtData[key].depthBossPin.url);
  }

  // Unlocked Tier 3 portrait display uses full normal + form portraits (not placeholder class)
  const save = depth3ClearedSave(DEPTH4_STAGED_VERSION);
  save.progression.jobs = {
    gate: 3,
    current: 'RIFT_KNIGHT',
    points: { WARRIOR: 9999, BREAKER_KNIGHT: 9999, RIFT_KNIGHT: 10 },
  };
  const unlockedHtml = openingView(save, 'prep', { prepCategory: 'jobs' }, '').html;
  expect(unlockedHtml).toContain('data-job-art="RIFT_KNIGHT"');
  expect(unlockedHtml).not.toContain('nc-job-art-placeholder');

  // Demon-form VFX assets catalog
  expect(DEMON_FORM_VFX_ASSETS.cutinBg.assetKey).toBe('depth4:vfx:demon-cutin-bg');
  expect(DEMON_FORM_VFX_ASSETS.cutinBg.url).toMatch(/^data:image\/webp;base64,/);
  expect(DEMON_FORM_VFX_ASSETS.emberFlame.assetKey).toBe('depth4:vfx:demon-ember-flame');
  expect(DEMON_FORM_VFX_ASSETS.emberFlame.url).toMatch(/^data:image\/webp;base64,/);
  expect(DEMON_FORM_VFX_ASSETS.ashFeathers.assetKey).toBe('depth4:vfx:demon-ash-feathers');
  expect(DEMON_FORM_VFX_ASSETS.ashFeathers.url).toMatch(/^data:image\/webp;base64,/);
});

async function renderHtml(page: Page, html: string) {
  await page.locator('[data-opening-stage]').evaluate((stage, markup) => {
    stage.innerHTML = markup;
    stage.scrollTop = 0;
  }, html);
}

async function inspectAndShot(page: Page, dir: string | undefined, name: string, html: string) {
  expect(html.length).toBeGreaterThan(100);
  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    await renderHtml(page, html);
    await page.waitForTimeout(450);
    if (dir) {
      await mkdir(dir, { recursive: true });
      await page.screenshot({ path: join(dir, `${name}-${width}.png`), animations: 'disabled', caret: 'hide' });
    }
    const audit = await page.evaluate(() => {
      const stage = document.querySelector('[data-opening-stage]');
      const buttonOverflow = [...document.querySelectorAll('[data-opening-stage] button')]
        .filter(el => {
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        })
        .filter(el => {
          const r = el.getBoundingClientRect();
          return r.left < -1 || r.right > window.innerWidth + 1;
        })
        .map(el => el.textContent?.trim() ?? el.tagName);
      const brokenImgs = [...document.querySelectorAll('[data-opening-stage] img')]
        .filter(img => {
          const r = img.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && (!(img as HTMLImageElement).complete || (img as HTMLImageElement).naturalWidth === 0);
        })
        .map(img => img.getAttribute('src')?.slice(0, 60));
      const rootOverflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth));
      const stageOverflowPx = stage ? Math.max(0, Math.round(stage.scrollWidth - stage.clientWidth)) : 0;
      return { buttonOverflow, brokenImgs, rootOverflowPx, stageOverflowPx };
    });
    expect(audit.buttonOverflow, `${name}-${width} buttonOverflow`).toEqual([]);
    expect(audit.brokenImgs, `${name}-${width} brokenImgs`).toEqual([]);
    expect(audit.rootOverflowPx, `${name}-${width} rootOverflowPx`).toBeLessThanOrEqual(1);
    expect(audit.stageOverflowPx, `${name}-${width} stageOverflowPx`).toBeLessThanOrEqual(2);
  }
}

test('depth 4 first sortie renders cleanly at 390x844 and 320x568 with screenshots', async ({ page }) => {
  test.setTimeout(180000);
  const dir = process.env.DEPTH4_SHOT_DIR;
  let battle = depth3ClearedSave(DEPTH4_STAGED_VERSION);
  recordVictoryEncounter(battle, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');

  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);

  // 1. Depth 4 world map
  const mapHtml = openingView(battle, 'explore', { mapDepth: '4' }, '').html;
  expect(mapHtml).toContain('data-terrain-depth="4"');
  await inspectAndShot(page, dir, 'map', mapHtml);

  // 2. Region 1 detail (灰かぶりの巡礼路)
  const regionHtml = openingView(battle, 'explore', { mapDepth: '4', mapRegion: 'NR_ASH_PILGRIM_ROAD' }, '').html;
  expect(regionHtml).toContain('灰かぶりの巡礼路');
  await inspectAndShot(page, dir, 'region', regionHtml);

  // 3. Enter Area 01 (灰の門前) exploration board
  const area = getRegisteredRegion('NR_ASH_PILGRIM_ROAD')!.areasById.ASH_PILGRIM_ROAD_AREA_01;
  battle = applyOp(battle, { kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion });
  const exploreSnap = structuredClone(battle);
  exploreSnap.receipts.commands = exploreSnap.receipts.commands.slice(0, 1);
  const exploreHtml = openingView(exploreSnap, 'explore', {}, '').html;
  expect(exploreHtml).toContain('灰の門前');
  await inspectAndShot(page, dir, 'explore', exploreHtml);

  // Walk to Area 01 boss (灰を数える巡礼者)
  const byId = new Map(area.tiles.map(t => [t.id, t]));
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

  // 4. Boss battle with omen visible (capture at authentic HP/SP before synthetic fast-win)
  let omenCaptured = false;
  for (let i = 0; i < 200 && battle.combat && battle.combat.phase !== 'SETTLED'; i++) {
    const combat = battle.combat;
    const enemy = combat.participants.find(p => p.role === 'ENEMY')!;
    if (!omenCaptured && combat.control?.enemyIntent && combat.phase === 'WAITING_INPUT') {
      const omenHtml = tacticalBattle(battle, { battlePanel: 'actions' }, false, new BattlePlayback(), true).html;
      expect(omenHtml).toContain('灰を数える巡礼者');
      await inspectAndShot(page, dir, 'boss-omen', omenHtml);
      omenCaptured = true;
      break;
    }
    const hero = combat.participants.find(p => p.role === 'PROTAGONIST')!;
    battle.inventory.resourcesByOwner[battle.identity.protagonistId].hp = hero.stats.maxHp;
    battle.inventory.resourcesByOwner[enemy.id].hp = enemy.stats.maxHp;
    battle = applyOp(battle, combat.phase === 'AUTO_PENDING'
      ? { kind: 'ADVANCE' }
      : { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
  }
  expect(omenCaptured).toBe(true);

  // 5. Defeat boss and return to base
  battle = winCurrentBattle(battle);
  battle = applyOp(battle, { kind: 'RETURN' });
  expect(battle.expedition.siteId).toBe('B0');
  // Use a clean replay-free return snapshot on home view (since synthetic grants preceded OPENING_ENTER_AREA)
  const returnSave = depth3ClearedSave(DEPTH4_STAGED_VERSION);
  recordVictoryEncounter(returnSave, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  recordVictoryEncounter(returnSave, 'ap01_boss', area.boss.encounterId);
  (returnSave.openingProgress!.board.definitionAreas as Record<string, unknown>)[area.areaId] = {
    sortie: 1,
    boardVersion: area.boardVersion,
    path: [],
    visited: { setValues: [] },
    cleared: true,
    returnedAfterClear: true,
    clues: { setValues: [] },
    keys: { setValues: [] },
  };
  const returnHtml = openingView(returnSave, 'home', {}, '灰の門前を突破して拠点へ帰還した。').html;
  expect(returnHtml).toContain('灰の門前を突破して拠点へ帰還した。');
  await inspectAndShot(page, dir, 'return', returnHtml);
});

test('depth 5 map, adopted art and revealed tier 3 roles use the new IDs', () => {
  const save = depth3ClearedSave('NB-SUPPLY-CONTACT-1.92.0');
  recordVictoryEncounter(save, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  grantClear(save, 'NR_NAMELESS_GRAVE_HILL', '名もなき墓守の丘');
  const map = () => openingView(save, 'explore', { mapDepth: '5' }, '').html;
  expect(map().includes('data-terrain-depth="5"')).toBe(false);
  recordVictoryEncounter(save, 'pilgrim', 'ENC_NG_DEPTH_4_ASH_PILGRIM');
  expect(map().includes('data-terrain-depth="5"')).toBe(false);
  save.progression.jobs!.gate = 3;
  expect(map().includes('data-terrain-depth="5"')).toBe(true);
  expect(map().includes('幽霊都市')).toBe(true);
  const depth5 = depthMaps.find(m => m.depth === 5)!;
  expect(map().includes(depth5.base)).toBe(true);
  expect(map().includes(depthMaps.find(m => m.depth === 4)!.base)).toBe(false);
  expect(map().includes(registeredRegionArt('NR_GHOST_CITY')!.territory.url)).toBe(true);
  const jobs = openingView(save, 'prep', { prepCategory: 'jobs' }, '').html;
  expect(jobs.match(/data-job-portrait=/g)).toHaveLength(6);
  expect(jobs.includes('data-job-silhouette')).toBe(false);
  for (const role of ['物攻', '魔攻', '楔・遅延', '護り・回復', '物魔融合', '死霊特化']) {
    expect(jobs.includes(role)).toBe(true);
  }
  for (const slot of depthMaps.find(m => m.depth === 5)!.slots) {
    for (const area of Object.values(getRegisteredRegion(slot.id)!.areasById)) {
      expect(registeredBossArt(area.boss.encounterId)?.key).toBe(area.boss.encounterId);
      expect(registeredRegionArt(slot.id)?.areas[area.areaId]?.scenery).toBeTruthy();
    }
  }
  expect(registeredBossArt('ENC_WB_DEPTH_5_GATEKEEPER')?.key).toBe('ENC_WB_DEPTH_5_GATEKEEPER');
  expect(resolveAdoptedSkillIcon('NRA_SILENCE_WEDGE')).toBeTruthy();
  expect(equipmentDisplayName({ slot: 'ACCESSORY', archetype: 'BASTION', rarity: 'FLOOR_UNIQUE', name: 'x', depth: 5 }))
    .toBe('すべての名を守る護符');
});

test('depth 5 map and job portraits fit both phone sizes', async ({ page }) => {
  test.setTimeout(120000);
  const save = depth3ClearedSave('NB-SUPPLY-CONTACT-1.92.0');
  recordVictoryEncounter(save, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  grantClear(save, 'NR_NAMELESS_GRAVE_HILL', '名もなき墓守の丘');
  recordVictoryEncounter(save, 'pilgrim', 'ENC_NG_DEPTH_4_ASH_PILGRIM');
  save.progression.jobs!.gate = 3;
  await start(page);
  await inspectAndShot(page, undefined, 'depth5-map', openingView(save, 'explore', { mapDepth: '5' }, '').html);
  await inspectAndShot(page, undefined, 'depth5-jobs', openingView(save, 'prep', { prepCategory: 'jobs' }, '').html);
  const portraits = page.locator('[data-job-portrait]');
  await expect(portraits).toHaveCount(6);
  expect(await portraits.evaluateAll(elements => elements.every(element => {
    const style = getComputedStyle(element);
    return style.filter === 'none' && style.backgroundImage !== 'none' && element.clientWidth > 0;
  }))).toBe(true);
});
