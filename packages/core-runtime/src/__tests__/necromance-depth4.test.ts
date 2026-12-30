import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_REGION_COMPLETION_VERSION,
  NecromanceEquipmentRules,
  NecromanceRules,
  depthGrowthForVersion,
  equipmentSetForDepth,
  funeralPressureBps,
  getEditionLevelCap,
  getRegisteredDepth,
  getRegisteredRegion,
  isDefinitionAreaEnabledForVersion,
  necromanceEquippableAbilitiesForLevel,
  pressureLabel, bossBreakFForVersion, openingBalanceForRegionEdition,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  hasReturnedAfterClearingDefinitionArea,
  isDefinitionRegionUnlocked,
} from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';
import { openingEncounterCombatRules } from '../narrative/NecromanceOpeningRuntime.js';

const DEPTH4_STAGED_VERSION = 'NB-SUPPLY-CONTACT-1.67.0';

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.d4_test?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    commandId: `d4_cmd_${seq}`,
    producerId: 'd4_test',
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
  assert.equal(current.combat?.outcome, 'VICTORY');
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

function grantRegionClear(save: NecromanceSave, regionId: string, label: string) {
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

function seedEndOfDepth3Save(rulesetVersion: string): NecromanceSave {
  let save = createNecromanceGame({ worldId: 'DEPTH4_TEST', seed: 42, rulesetVersion });
  save = applyOp(save, { kind: 'OPENING_BEGIN' });
  save.progression.hero = { level: 78, xp: 0 };
  save.progression.necromancy = { level: 20, xp: 0 };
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
  ] as const) {
    grantRegionClear(save, id, label);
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
  recordVictoryEncounter(save, 'd2_judge', 'ENC_BC_DEPTH_2_JUDGE');
  recordVictoryEncounter(save, 'd3_da07', 'ENC_DEMON_ALTAR_AREA_07_BOSS');
  return save;
}

test('Depth 4 editions promote latest to 1.68.0 and expose Lv99, NRE_DEPTH_4, 8 skills, and pressure labels', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.111.0');
  assert.equal(isDefinitionAreaEnabledForVersion('ASH_PILGRIM_ROAD_AREA_01', NECROMANCE_LATEST_EXECUTION_VERSION), true);
  assert.equal(isDefinitionAreaEnabledForVersion('ASH_PILGRIM_ROAD_AREA_01', DEPTH4_STAGED_VERSION), true);
  assert.equal(isDefinitionAreaEnabledForVersion('NAMELESS_GRAVE_HILL_AREA_07', DEPTH4_STAGED_VERSION), true);

  const depth4 = getRegisteredDepth(4);
  assert.ok(depth4);
  assert.equal(depth4.growth.levelCap, 99);
  assert.equal(depth4.growth.equipmentSet, 'NRE_DEPTH_4');
  assert.equal(getEditionLevelCap(DEPTH4_STAGED_VERSION), 99);
  assert.equal(equipmentSetForDepth(DEPTH4_STAGED_VERSION, 4), 'NRE_DEPTH_4');
  assert.equal(depthGrowthForVersion(DEPTH4_STAGED_VERSION).some(g => g.depth === 4), true);

  const expectedSkills: readonly [number, string][] = [
    [80, 'NRA_ASH_CLEAR_WEDGE'],
    [82, 'NRA_PILGRIM_ORDER'],
    [86, 'NRA_SHARED_FIRE_WEDGE'],
    [88, 'NRA_HAMLET_ORDER'],
    [91, 'NRA_CURRENT_CUT_WEDGE'],
    [93, 'NRA_FERRY_ORDER'],
    [96, 'NRA_ENGRAVE_WEDGE'],
    [98, 'NRA_GRAVEKEEPER_ORDER'],
  ];
  for (const [lv, id] of expectedSkills) {
    assert.equal(necromanceEquippableAbilitiesForLevel(lv - 1, DEPTH4_STAGED_VERSION).includes(id), false, `${id} before Lv${lv}`);
    assert.equal(necromanceEquippableAbilitiesForLevel(lv, DEPTH4_STAGED_VERSION).includes(id), true, `${id} at Lv${lv}`);
  }

  for (const [encId, expectedLabel] of [
    ['ENC_ASH_PILGRIM_ROAD_AREA_01_BOSS', '残り香'],
    ['ENC_EMBER_HAMLET_AREA_03_BOSS', '分け火'],
    ['ENC_REVERSE_STYX_AREA_04_BOSS', '逆流'],
    ['ENC_NAMELESS_GRAVE_HILL_AREA_01_BOSS', '名なし'],
  ] as const) {
    assert.equal(pressureLabel(encId), expectedLabel);
    assert.ok((funeralPressureBps(DEPTH4_STAGED_VERSION, encId, 6) ?? 0) > 0);
  }

  for (const rarity of ['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE'] as const) {
    const d3 = NecromanceEquipmentRules.buildItem({
      id: `d3_${rarity}`, slot: 'WEAPON', archetype: 'BASTION', rarity, depth: 3, plusLevel: 0, rulesetVersion: DEPTH4_STAGED_VERSION,
    });
    const d4 = NecromanceEquipmentRules.buildItem({
      id: `d4_${rarity}`, slot: 'WEAPON', archetype: 'BASTION', rarity, depth: 4, plusLevel: 0, rulesetVersion: DEPTH4_STAGED_VERSION,
    });
    assert.ok(d4.stats.patk > d3.stats.patk, `Depth 4 ${rarity} patk (${d4.stats.patk}) > Depth 3 (${d3.stats.patk})`);
  }
  assert.equal(NecromanceRules.depthFour().equipmentBaseBps, 19531);
});

test('Depth 3 clear -> return -> Depth 4 unlock -> Ash Pilgrim Road 01 boss sortie and return', () => {
  let save = seedEndOfDepth3Save(DEPTH4_STAGED_VERSION);
  assert.equal(isDefinitionRegionUnlocked(save, 'NR_ASH_PILGRIM_ROAD'), false);

  grantRegionClear(save, 'NR_DEMON_ALTAR', '魔神の祭壇');
  recordVictoryEncounter(save, 'd3_successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  assert.equal(isDefinitionRegionUnlocked(save, 'NR_ASH_PILGRIM_ROAD'), true);

  clearFirstArea(save, 'NR_ASH_PILGRIM_ROAD', 'ASH_PILGRIM_ROAD_AREA_01');
});

function clearFirstArea(save: NecromanceSave, regionId: string, areaId: string) {
  const area = getRegisteredRegion(regionId)!.areasById[areaId];
  save = applyOp(save, { kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion });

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
  assert.equal(walk(area.entryTileId), true);

  for (const tileId of path) {
    save = applyOp(save, { kind: 'OPENING_BOARD_STEP', tileId });
    if (save.combat && save.combat.phase !== 'SETTLED') {
      if (tileId === area.bossTileId) break;
      save = winCurrentBattle(save);
    }
  }
  assert.ok(save.combat && save.combat.phase !== 'SETTLED');
  assert.equal(save.story!.encounters[save.combat.encounterId]?.definitionId, area.boss.encounterId);
  assert.equal(save.combat.definition.speciesId, 'NRS_SKELETON');

  save = winCurrentBattle(save);
  save = applyOp(save, { kind: 'RETURN' });
  assert.equal(save.expedition.siteId, 'B0');
  assert.equal(hasReturnedAfterClearingDefinitionArea(save, areaId), true);
  return save;
}

test('Depth 5 opens with tier 3 on return, supports a city sortie and re-entry', () => {
  let save = seedEndOfDepth3Save('NB-SUPPLY-CONTACT-1.92.0');
  grantRegionClear(save, 'NR_DEMON_ALTAR', '魔神の祭壇');
  recordVictoryEncounter(save, 'd3_successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  for (const slot of getRegisteredDepth(4)!.map.slots) {
    const region = getRegisteredRegion(slot.regionId!)!.region;
    grantRegionClear(save, region.regionId, region.label);
  }
  save.progression.hero.level = 99;
  save.progression.jobs = { current: 'BREAKER_KNIGHT', gate: 2, points: { BREAKER_KNIGHT: 68 }, firstGroups: [], recentReplay: {} };
  const door = getRegisteredRegion('NR_NAMELESS_GRAVE_HILL')!.areasById.NAMELESS_GRAVE_HILL_AREA_07;
  (save.openingProgress!.board.definitionAreas as Record<string, unknown>)[door.areaId] = {
    sortie: 1, boardVersion: door.boardVersion, path: [], visited: { setValues: [] },
    cleared: true, returnedAfterClear: true, clues: { setValues: [] }, keys: { setValues: [] },
  };
  const road = getRegisteredRegion('NR_ASH_PILGRIM_ROAD')!.areasById.ASH_PILGRIM_ROAD_AREA_01;
  save = applyOp(save, { kind: 'OPENING_ENTER_AREA', areaId: road.areaId, boardVersion: road.boardVersion });
  assert.equal(isDefinitionRegionUnlocked(save, 'NR_GHOST_CITY'), false);
  recordVictoryEncounter(save, 'd4_gate', door.depthBoss!.encounterId);
  assert.equal(save.progression.jobs!.gate, 2);
  save = applyOp(save, { kind: 'RETURN' });
  assert.equal(save.progression.jobs!.gate, 3);
  assert.equal(isDefinitionRegionUnlocked(save, 'NR_GHOST_CITY'), true);
  save = applyOp(save, { kind: 'JOB_CHANGE', jobId: 'RIFT_KNIGHT' });
  save = clearFirstArea(save, 'NR_GHOST_CITY', 'GHOST_CITY_AREA_01');
  const city = getRegisteredRegion('NR_GHOST_CITY')!.areasById.GHOST_CITY_AREA_01;
  save = applyOp(save, { kind: 'OPENING_ENTER_AREA', areaId: city.areaId, boardVersion: city.boardVersion });
  assert.equal(save.progression.jobs!.current, 'RIFT_KNIGHT');
});

test('Depth 4 ORDER skills advance undead CTB and recover SP, while Tier 3 jobs unlock only after Depth 4 depth boss return', () => {
  let save = seedEndOfDepth3Save(DEPTH4_STAGED_VERSION);
  grantRegionClear(save, 'NR_DEMON_ALTAR', '魔神の祭壇');
  grantRegionClear(save, 'NR_ASH_PILGRIM_ROAD', '灰かぶりの巡礼路');
  grantRegionClear(save, 'NR_EMBER_HAMLET', '残り火の集落');
  grantRegionClear(save, 'NR_REVERSE_STYX', '逆流する冥河');
  recordVictoryEncounter(save, 'd3_successor', 'ENC_DA_DEPTH_3_SUCCESSOR');
  save.progression.hero = { level: 98, xp: 0 };
  save.progression.jobs = { current: 'BREAKER_KNIGHT', gate: 2, points: { BREAKER_KNIGHT: 80 }, firstGroups: [], recentReplay: {} };

  const area04 = getRegisteredRegion('NR_NAMELESS_GRAVE_HILL')!.areasById.NAMELESS_GRAVE_HILL_AREA_04;
  const area01 = getRegisteredRegion('NR_ASH_PILGRIM_ROAD')!.areasById.ASH_PILGRIM_ROAD_AREA_01;
  for (const aId of ['NAMELESS_GRAVE_HILL_AREA_01', 'NAMELESS_GRAVE_HILL_AREA_02', 'NAMELESS_GRAVE_HILL_AREA_03'] as const) {
    const a = getRegisteredRegion('NR_NAMELESS_GRAVE_HILL')!.areasById[aId];
    recordVictoryEncounter(save, `clr_${aId}`, a.boss.encounterId);
    (save.openingProgress!.board.definitionAreas as Record<string, unknown>)[aId] = {
      sortie: 1,
      boardVersion: a.boardVersion,
      path: [],
      visited: { setValues: [] },
      cleared: true,
      returnedAfterClear: true,
      clues: { setValues: [] },
      keys: { setValues: [] },
    };
  }
  save = applyOp(save, { kind: 'OPENING_ENTER_AREA', areaId: area04.areaId, boardVersion: area04.boardVersion });
  const area04Path = [
    'nameless_grave_hill_area_04_stop_01',
    'nameless_grave_hill_area_04_stop_04',
    'nameless_grave_hill_area_04_stop_05',
    'nameless_grave_hill_area_04_stop_06',
    'nameless_grave_hill_area_04_stop_09',
    'nameless_grave_hill_area_04_stop_14',
    'nameless_grave_hill_area_04_boss',
  ];
  for (const tileId of area04Path) {
    save = applyOp(save, { kind: 'OPENING_BOARD_STEP', tileId });
    if (save.combat && save.combat.phase !== 'SETTLED') save = winCurrentBattle(save);
  }
  save = applyOp(save, { kind: 'RETURN' });
  assert.equal(hasReturnedAfterClearingDefinitionArea(save, 'NAMELESS_GRAVE_HILL_AREA_04'), true);
  assert.equal(save.progression.jobs!.gate, 2);

  const allyId = 'u_d4_test';
  save.actors.undeadById[allyId] = {
    individualId: allyId,
    coreId: 'DOMINION',
    name: '巡礼の死霊',
    origin: {
      kind: 'ECOLOGICAL_MONSTER',
      speciesId: 'NRS_SKELETON',
      encounterId: 'd3_da07',
      bodyId: 'body_d4_test',
      opportunityId: 'opp_d4_test',
      victoryResultId: 'd3_da07_win',
    },
    growth: { level: 95, xp: 0 },
    policy: 'ASSAULT',
    favorite: false,
    dispersedExpeditionId: null,
  };
  save.ownership.ownedIds.push(allyId);
  save.ownership.deployedIds.push(allyId);
  save.inventory.resourcesByOwner[allyId] = { hp: 5000, sp: 10 };
  save = applyOp(save, {
    kind: 'PREPARE_TACTICS',
    loadout: { skills: ['NRA_HERO_BREAK', 'NRA_BURIAL_GUARD', 'NRA_ENGRAVE_WEDGE', 'NRA_PILGRIM_ORDER'] },
    policies: {},
  });
  save = applyOp(save, { kind: 'OPENING_ENTER_AREA', areaId: area01.areaId, boardVersion: area01.boardVersion });
  const battleTile = area01.tiles.find(t => t.event?.kind === 'BATTLE')!;
  const byId01 = new Map(area01.tiles.map(t => [t.id, t]));
  const bPath: string[] = [];
  const seen01 = new Set<string>();
  const walkTo = (id: string, target: string): boolean => {
    if (id === target) return true;
    if (seen01.has(id)) return false;
    seen01.add(id);
    for (const next of byId01.get(id)?.next ?? []) {
      bPath.push(next);
      if (walkTo(next, target)) return true;
      bPath.pop();
    }
    return false;
  };
  assert.equal(walkTo(area01.entryTileId, battleTile.id), true);
  for (const tileId of bPath) {
    save = applyOp(save, { kind: 'OPENING_BOARD_STEP', tileId });
    if (save.combat && save.combat.phase !== 'SETTLED') break;
  }
  assert.ok(save.combat);
  while (save.combat && save.combat.phase === 'AUTO_PENDING') {
    save = applyOp(save, { kind: 'ADVANCE' });
  }
  assert.ok(save.combat);
  const allyParticipant = save.combat.participants.find(p => p.id === allyId)!;
  allyParticipant.nextAt = save.combat.count + 40;
  save.inventory.resourcesByOwner[allyId].sp = 10;
  save.inventory.resourcesByOwner[save.identity.protagonistId].sp = 100;
  const beforeNextAt = allyParticipant.nextAt;
  const beforeSp = save.inventory.resourcesByOwner[allyId].sp;
  save = applyOp(save, {
    kind: 'ACT_TACTICAL',
    abilityId: 'NRA_PILGRIM_ORDER',
    targetId: allyId,
    directive: null,
    policyChanges: {},
  });
  const afterAlly = save.combat!.participants.find(p => p.id === allyId)!;
  assert.ok(afterAlly.nextAt < beforeNextAt, 'NRA_PILGRIM_ORDER should pull forward deployed undead CTB');
  assert.ok(save.inventory.resourcesByOwner[allyId].sp > beforeSp, 'NRA_PILGRIM_ORDER should restore deployed undead SP');
  save = winCurrentBattle(save);
  save = applyOp(save, { kind: 'RETURN' });

  recordVictoryEncounter(save, 'd4_ng07', 'ENC_NAMELESS_GRAVE_HILL_AREA_07_BOSS');
  recordVictoryEncounter(save, 'd4_ash_pilgrim', 'ENC_NG_DEPTH_4_ASH_PILGRIM');
  const area07 = getRegisteredRegion('NR_NAMELESS_GRAVE_HILL')!.areasById.NAMELESS_GRAVE_HILL_AREA_07;
  (save.openingProgress!.board.definitionAreas as Record<string, unknown>)[area07.areaId] = {
    sortie: 1,
    boardVersion: area07.boardVersion,
    path: [],
    visited: { setValues: [] },
    cleared: true,
    returnedAfterClear: true,
    clues: { setValues: [] },
    keys: { setValues: [] },
  };
  save = applyOp(save, { kind: 'OPENING_ENTER_AREA', areaId: area01.areaId, boardVersion: area01.boardVersion });
  save = applyOp(save, { kind: 'RETURN' });
  assert.equal(hasReturnedAfterClearingDefinitionArea(save, area07.areaId), true);
  assert.equal(save.progression.jobs!.gate, 3);
});

test('Depth 5 growth, pressure, equipment and isolated gatekeeper overrides', () => {
  const version = 'NB-SUPPLY-CONTACT-1.92.0';
  const previous = 'NB-SUPPLY-CONTACT-1.83.0';
  const depth = getRegisteredDepth(5)!;
  assert.equal(getEditionLevelCap(version), 120);
  assert.equal(getEditionLevelCap(previous), 99);
  assert.equal(depth.growth.skills.length, 8);
  for (const { level, abilityId } of depth.growth.skills) {
    assert.ok(!necromanceEquippableAbilitiesForLevel(level - 1, version).includes(abilityId));
    assert.ok(necromanceEquippableAbilitiesForLevel(level, version).includes(abilityId));
  }
  for (const [i, slot] of depth.map.slots.entries()) {
    const entry = getRegisteredRegion(slot.regionId!)!;
    assert.equal(entry.quests.length, 6);
    assert.equal(entry.region.areas.length, 7);
    for (const area of entry.region.areas) {
      assert.ok(!isDefinitionAreaEnabledForVersion(area.areaId, previous));
      assert.ok(isDefinitionAreaEnabledForVersion(area.areaId, version));
      assert.equal(area.equipmentMaxPlusBonus, (area.order < 4 ? 14 : 15) + i);
      const id = entry.areasById[area.areaId].boss.encounterId;
      assert.equal(pressureLabel(id), [1, 3, 4].includes(area.order) ? ['静寂', '腐海', '忘却', '慟哭'][i] : '弔いの圧');
    }
  }
  const id = depth.depthBoss!.encounterId!;
  const save = seedEndOfDepth3Save(version);
  const gatekeeper = openingEncounterCombatRules(save, id)!;
  assert.equal(gatekeeper.bossBreak?.thresholdMaxHpBps, 673);
  assert.equal(openingEncounterCombatRules(save, 'ENC_WAILING_BASIN_AREA_07_BOSS')?.bossBreak?.thresholdMaxHpBps, 518);
  assert.equal(depth.depthBoss!.rematchable, true);
  assert.equal(depth.depthBoss!.necromancyRate, 0.1);
  const cfg = bossBreakFForVersion(version)!;
  assert.deepEqual(cfg.bossActionPattern?.[id], ['HEAVY', 'ATTACK', 'ATTACK']);
  assert.equal(cfg.bossFrenzy?.[id].triggerHeroTurns, 44);
  const stages = cfg.bossFrenzy?.[id].stages;
  assert.ok(stages && stages.length === cfg.frenzy?.stages.length);
  for (const stage of stages) assert.deepEqual(stage.actionPattern, ['HEAVY', 'ATTACK', 'ATTACK']);
  assert.equal(cfg.frenzy?.triggerHeroTurns, 47);
  for (const key of ['bossHpBps', 'bossAttackBps', 'bossDefBps'] as const) {
    const old = openingBalanceForRegionEdition(previous)![key];
    const current = openingBalanceForRegionEdition(version)![key];
    for (const [boss, value] of Object.entries(old)) assert.equal(current[boss], value);
  }
  for (const rarity of ['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE'] as const) {
    const attack = (depth: number) => NecromanceEquipmentRules.buildItem({
      id: `gear_${depth}_${rarity}`, slot: 'WEAPON', archetype: 'BASTION', rarity, depth, plusLevel: 0, rulesetVersion: version,
    }).stats.patk;
    assert.ok(attack(5) > attack(4));
  }
});
