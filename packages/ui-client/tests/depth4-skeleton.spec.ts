import { expect, test } from '@playwright/test';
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
import { openingView } from '../src/necromance/OpeningView.js';
import { tacticalBattle } from '../src/necromance/TacticalBattle.js';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';
import { equipmentDisplayName, resolveAdoptedEquipmentIcon } from '../src/necromance/EquipmentIconCatalog.js';
import { depth4EquipmentIconData } from '../src/necromance/art/depth4EquipmentIconData.js';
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
  expect(openingView(latestSave, 'explore', { mapDepth: '4' }, '').html.includes('data-terrain-depth="4"')).toBe(false);

  let battle = depth3ClearedSave(DEPTH4_STAGED_VERSION);
  const mapHtml = () => openingView(battle, 'explore', { mapDepth: '4' }, '').html;
  expect(mapHtml().includes('data-terrain-depth="4"')).toBe(false);

  recordVictoryEncounter(battle, 'successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  expect(mapHtml().includes('data-terrain-depth="4"')).toBe(true);
  expect(mapHtml().includes('灰かぶりの巡礼路')).toBe(true);

  const regionHtml = openingView(battle, 'explore', { mapDepth: '4', mapRegion: 'NR_ASH_PILGRIM_ROAD' }, '').html;
  expect(regionHtml.includes('灰の門前')).toBe(true);
  expect(regionHtml.includes('仮素材')).toBe(true);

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
    }
  }

  for (const id of [
    'NRA_ASH_CLEAR_WEDGE', 'NRA_PILGRIM_ORDER', 'NRA_SHARED_FIRE_WEDGE', 'NRA_HAMLET_ORDER',
    'NRA_CURRENT_CUT_WEDGE', 'NRA_FERRY_ORDER', 'NRA_ENGRAVE_WEDGE', 'NRA_GRAVEKEEPER_ORDER',
  ]) {
    expect(resolveAdoptedSkillIcon(id)?.startsWith('data:image/webp;base64,')).toBe(true);
  }
});
