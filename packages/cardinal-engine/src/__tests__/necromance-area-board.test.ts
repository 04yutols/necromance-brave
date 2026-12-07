import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_AREA_BOARD_CONTRACT_VERSION,
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION,
  NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION,
  NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION,
  NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
  NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION,
  NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION,
  NECROMANCE_OPENING_REGION_EF_VERSION,
  NECROMANCE_OPENING_REGION_G_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION,
  NECROMANCE_STANDARD_AREA_BOARD_STANDARDS,
  getAreaBoardContractSnapshot,
  getRegisteredAreaBoardDefinitions,
  necromanceBellTowerRuinsBoardDefinition,
  necromanceCollapsedBarracksBoardDefinition,
  necromanceCollapsedRoadBoardDefinition,
  necromanceCollapsedRoadBoardDefinitionV2,
  necromanceExecutionHallBoardDefinition,
  necromanceInnerOssuaryBoardDefinition,
  necromanceOldSluiceBoardDefinitionV1,
  necromanceOldSluiceBoardDefinitionV2,
  necromanceOldSluiceBoardDefinitionV3,
  necromanceOldTownGuardhouseBoardDefinition,
  necromanceRoadEliteHuntRules,
  necromanceRoadSidepathRules,
  necromanceSluiceEliteHuntRules,
  necromanceSluiceSidepathRules,
  validateNecromanceAreaBoard,
} from '../index.js';
import type { AreaBoardDefinition } from '../index.js';

test('old sluice v2 passes STANDARD_AREA validation with expected tile counts, routes and branching', () => {
  const report = validateNecromanceAreaBoard(necromanceOldSluiceBoardDefinitionV2, 'STANDARD_AREA');
  assert.equal(report.valid, true, JSON.stringify(report.diagnostics));
  assert.equal(report.contractVersion, NECROMANCE_AREA_BOARD_CONTRACT_VERSION);
  assert.equal(report.standardsVersion, NECROMANCE_STANDARD_AREA_BOARD_STANDARDS.version);
  assert.equal(report.areaId, 'OLD_SLUICE');
  assert.equal(report.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION);
  assert.deepEqual(report.counts, {
    totalTiles: 14,
    baseTiles: 14,
    explorationTiles: 11,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 0,
  });
  assert.ok(report.distinctBranchCount >= NECROMANCE_STANDARD_AREA_BOARD_STANDARDS.minDistinctBranches);
  assert.equal(report.maxExplorationTilesInSingleSortie, 5);
  assert.ok(report.maxExplorationTilesInSingleSortie < report.counts.explorationTiles);
  assert.equal(report.mandatoryBattlesBeforeBoss.bypassable, false);
  assert.equal(report.mandatoryBattlesBeforeBoss.minBattlesOnAnyBossPath, 1);
  assert.equal(report.routes.shortestMaterialExplorationTiles, 4);
  assert.equal(report.routes.shortestMedicineExplorationTiles, 4);
  assert.equal(report.routes.shortestBossExplorationTiles, 5);
  assert.equal(report.routes.longestBossExplorationTiles, 5);
  assert.deepEqual(report.consecutiveQuietPassThroughs, []);
});

test('old town guardhouse passes STANDARD_AREA validation with 13 tiles, 10 exploration tiles, mandatory watchpost battle and 3 post-battle branches', () => {
  const report = validateNecromanceAreaBoard(necromanceOldTownGuardhouseBoardDefinition, 'STANDARD_AREA');
  assert.equal(report.valid, true, JSON.stringify(report.diagnostics));
  assert.equal(report.contractVersion, NECROMANCE_AREA_BOARD_CONTRACT_VERSION);
  assert.equal(report.standardsVersion, NECROMANCE_STANDARD_AREA_BOARD_STANDARDS.version);
  assert.equal(report.areaId, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(report.boardVersion, NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION);
  assert.deepEqual(report.counts, {
    totalTiles: 13,
    baseTiles: 13,
    explorationTiles: 10,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 0,
  });
  assert.ok(report.distinctBranchCount >= NECROMANCE_STANDARD_AREA_BOARD_STANDARDS.minDistinctBranches);
  assert.equal(report.maxExplorationTilesInSingleSortie, 6);
  assert.ok(report.maxExplorationTilesInSingleSortie < report.counts.explorationTiles);
  assert.equal(report.mandatoryBattlesBeforeBoss.bypassable, false);
  assert.equal(report.mandatoryBattlesBeforeBoss.minBattlesOnAnyBossPath, 1);
  assert.equal(report.routes.shortestMaterialExplorationTiles, 5);
  assert.equal(report.routes.shortestMedicineExplorationTiles, 6);
  assert.equal(report.routes.shortestBossExplorationTiles, 6);
  assert.equal(report.routes.longestBossExplorationTiles, 6);
  assert.deepEqual(report.consecutiveQuietPassThroughs, []);
});

test('bell tower ruins plan C passes STANDARD_AREA validation with 17 tiles, 14 exploration tiles, key-locked back route and 3-plaque midboss trigger', () => {
  const report = validateNecromanceAreaBoard(necromanceBellTowerRuinsBoardDefinition, 'STANDARD_AREA');
  assert.equal(report.valid, true, JSON.stringify(report.diagnostics));
  assert.equal(report.contractVersion, NECROMANCE_AREA_BOARD_CONTRACT_VERSION);
  assert.equal(report.standardsVersion, NECROMANCE_STANDARD_AREA_BOARD_STANDARDS.version);
  assert.equal(report.areaId, 'BELL_TOWER_RUINS');
  assert.equal(report.boardVersion, NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION);
  assert.deepEqual(report.counts, {
    totalTiles: 17,
    baseTiles: 17,
    explorationTiles: 14,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 0,
  });
  assert.equal(report.distinctBranchCount, 3);
  assert.equal(report.maxExplorationTilesInSingleSortie, 8);
  assert.ok(report.maxExplorationTilesInSingleSortie < report.counts.explorationTiles);
  assert.equal(report.mandatoryBattlesBeforeBoss.bypassable, false);
  assert.ok((report.mandatoryBattlesBeforeBoss.minBattlesOnAnyBossPath ?? 0) >= 1);
  assert.equal(report.routes.shortestMaterialExplorationTiles, 4);
  assert.equal(report.routes.shortestBossExplorationTiles, 8);
  assert.equal(report.routes.longestBossExplorationTiles, 8);
  assert.deepEqual(report.consecutiveQuietPassThroughs, []);
});

test('old sluice v1 6-tile board passes LEGACY_COMPAT replay check but reports exact shortfalls under STANDARD_AREA', () => {
  const legacy = validateNecromanceAreaBoard(necromanceOldSluiceBoardDefinitionV1, 'LEGACY_COMPAT');
  assert.equal(legacy.valid, true);
  assert.equal(legacy.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION);
  assert.deepEqual(legacy.counts, {
    totalTiles: 6,
    baseTiles: 6,
    explorationTiles: 3,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 0,
  });

  const standard = validateNecromanceAreaBoard(necromanceOldSluiceBoardDefinitionV1, 'STANDARD_AREA');
  assert.equal(standard.valid, false);
  const codes = new Set(standard.diagnostics.map(d => d.code));
  assert.ok(codes.has('EXPLORATION_TILES_TOO_FEW'));
  assert.ok(codes.has('BOSS_PATH_TOO_SHORT'));
  assert.ok(codes.has('EARLY_COLLECTION_PATH_TOO_SHORT'));
  assert.ok(codes.has('MAX_SORTIE_EXPLORATION_TOO_SHORT'));
});

test('collapsed road separates base, exploration and request tile counts without merging incompatible request states', () => {
  const report = validateNecromanceAreaBoard(necromanceCollapsedRoadBoardDefinition, 'LEGACY_COMPAT');
  assert.equal(report.valid, true, JSON.stringify(report.diagnostics));
  assert.deepEqual(report.counts, {
    totalTiles: 13,
    baseTiles: 11,
    explorationTiles: 8,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 2,
  });
  assert.equal(report.maxExplorationTilesInSingleSortie, 4);
  assert.equal(report.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION);
  const snapshot = getAreaBoardContractSnapshot();
  const registered = getRegisteredAreaBoardDefinitions();
  assert.equal(snapshot.registeredBoards.length, registered.length);
  assert.ok(registered.length >= 10);
  assert.deepEqual(
    snapshot.registeredBoards.map(b => `${b.areaId}@${b.boardVersion}`),
    registered.map(b => `${b.areaId}@${b.boardVersion}`),
  );
});

test('exploration stage 4: collapsed road v2 (explicit LEGACY_COMPAT exception) and old sluice v3 (STANDARD_AREA) pass board validation with chained sidepath and elite hunt request tiles', () => {
  // 明示例外（決定済み）:
  // 崩落街道 V2 は旧盤面（V1）の地形・経路を変更せず依頼タイル（Q1・Q3）のみを追加した旧盤面改訂のため、
  // 通常基準（STANDARD_AREA）ではなく構造互換基準（LEGACY_COMPAT）を適用する。
  const roadV2 = validateNecromanceAreaBoard(necromanceCollapsedRoadBoardDefinitionV2, 'LEGACY_COMPAT');
  assert.equal(roadV2.valid, true, JSON.stringify(roadV2.diagnostics));
  assert.equal(roadV2.areaId, 'COLLAPSED_ROAD');
  assert.equal(roadV2.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
  assert.deepEqual(roadV2.counts, {
    totalTiles: 16,
    baseTiles: 11,
    explorationTiles: 8,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 5,
  });
  // 旧盤面由来の通常基準未達3項目が明示的に固定されていることも確認する
  const roadV2Standard = validateNecromanceAreaBoard(necromanceCollapsedRoadBoardDefinitionV2, 'STANDARD_AREA');
  assert.equal(roadV2Standard.valid, false);
  assert.deepEqual(
    roadV2Standard.diagnostics.map(d => d.code).sort(),
    ['BOSS_PATH_TOO_SHORT', 'EXPLORATION_TILES_TOO_FEW', 'MAX_SORTIE_EXPLORATION_TOO_SHORT'],
  );
  assert.deepEqual(necromanceRoadSidepathRules.requires, { minSortie: 2 });
  assert.deepEqual(necromanceRoadEliteHuntRules.requires, { previousRequest: necromanceSluiceEliteHuntRules.id, minSortie: 3 });
  assert.equal(necromanceRoadEliteHuntRules.encounter.speciesId, 'NRS_WOLF');
  assert.equal(necromanceRoadEliteHuntRules.encounter.rank, 'ELITE');
  assert.ok(necromanceRoadEliteHuntRules.combat.hpBps > 0 && necromanceRoadEliteHuntRules.combat.attackBps > 0);

  const sluiceV3 = validateNecromanceAreaBoard(necromanceOldSluiceBoardDefinitionV3, 'STANDARD_AREA');
  assert.equal(sluiceV3.valid, true, JSON.stringify(sluiceV3.diagnostics));
  assert.equal(sluiceV3.areaId, 'OLD_SLUICE');
  assert.equal(sluiceV3.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION);
  assert.deepEqual(sluiceV3.counts, {
    totalTiles: 17,
    baseTiles: 14,
    explorationTiles: 11,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 3,
  });
  assert.equal(sluiceV3.mandatoryBattlesBeforeBoss.bypassable, false);
  assert.equal(sluiceV3.routes.shortestBossExplorationTiles, 5);
  assert.equal(sluiceV3.routes.longestBossExplorationTiles, 5);
  assert.deepEqual(necromanceSluiceEliteHuntRules.requires, { previousRequest: necromanceRoadSidepathRules.id });
  assert.equal(necromanceSluiceEliteHuntRules.encounter.speciesId, 'NRS_SLIME');
  assert.equal(necromanceSluiceEliteHuntRules.encounter.rank, 'ELITE');
  assert.ok(necromanceSluiceEliteHuntRules.combat.hpBps > 0 && necromanceSluiceEliteHuntRules.combat.attackBps > 0);
  assert.deepEqual(necromanceSluiceSidepathRules.requires, { previousRequest: necromanceRoadEliteHuntRules.id, minSortie: 4 });
});

test('execution hall (G) passes REGION_BOSS_AREA validation and version-gates its enemy-only boss target', () => {
  const report = validateNecromanceAreaBoard(necromanceExecutionHallBoardDefinition, 'REGION_BOSS_AREA', NECROMANCE_OPENING_REGION_G_VERSION);
  assert.equal(report.valid, true, JSON.stringify(report.diagnostics));
  assert.equal(report.areaId, 'EXECUTION_HALL');
  assert.equal(report.boardVersion, NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION);
  assert.deepEqual(report.counts, {
    totalTiles: 12,
    baseTiles: 12,
    explorationTiles: 9,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 0,
  });
  assert.equal(report.mandatoryBattlesBeforeBoss.minBattlesOnAnyBossPath, 0);
  assert.equal(report.mandatoryBattlesBeforeBoss.bypassable, true);
  assert.deepEqual(report.consecutiveQuietPassThroughs, []);

  const olderVersion = validateNecromanceAreaBoard(necromanceExecutionHallBoardDefinition, 'REGION_BOSS_AREA', NECROMANCE_OPENING_REGION_EF_VERSION);
  assert.equal(olderVersion.valid, false);
  assert.ok(olderVersion.diagnostics.some(d => d.code === 'INVALID_ENCOUNTER_REF'));
});

test('collapsed barracks (E) and inner ossuary (F) pass STANDARD_AREA validation with expected tile counts and branching', () => {
  const barracks = validateNecromanceAreaBoard(necromanceCollapsedBarracksBoardDefinition, 'STANDARD_AREA');
  assert.equal(barracks.valid, true, JSON.stringify(barracks.diagnostics));
  assert.equal(barracks.areaId, 'COLLAPSED_BARRACKS');
  assert.equal(barracks.boardVersion, NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION);
  assert.deepEqual(barracks.counts, {
    totalTiles: 14,
    baseTiles: 14,
    explorationTiles: 11,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 0,
  });
  assert.equal(barracks.mandatoryBattlesBeforeBoss.bypassable, false);
  assert.deepEqual(barracks.consecutiveQuietPassThroughs, []);

  const ossuary = validateNecromanceAreaBoard(necromanceInnerOssuaryBoardDefinition, 'STANDARD_AREA');
  assert.equal(ossuary.valid, true, JSON.stringify(ossuary.diagnostics));
  assert.equal(ossuary.areaId, 'INNER_OSSUARY');
  assert.equal(ossuary.boardVersion, NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION);
  assert.deepEqual(ossuary.counts, {
    totalTiles: 15,
    baseTiles: 15,
    explorationTiles: 12,
    entryTiles: 1,
    exitTiles: 1,
    bossTiles: 1,
    requestTiles: 0,
  });
  assert.equal(ossuary.mandatoryBattlesBeforeBoss.bypassable, false);
  assert.deepEqual(ossuary.consecutiveQuietPassThroughs, []);
});

test('validator rejects structural errors: duplicate ID, undefined neighbor, isolated tile, unreachable exit, key self-lock, bypassable battle and consecutive quiet tiles', () => {
  // 1. Duplicate ID + undefined neighbor
  const dupAndUndef: AreaBoardDefinition = {
    areaId: 'BAD_1', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP',
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['a', 'ghost'] },
      { id: 'a', label: 'A', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['exit', 'boss'] },
      { id: 'a', label: 'A2', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['exit'] },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 2, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 2, x: 75, next: [] },
    ],
  };
  const r1 = validateNecromanceAreaBoard(dupAndUndef, 'LEGACY_COMPAT');
  assert.equal(r1.valid, false);
  assert.ok(r1.diagnostics.some(d => d.code === 'DUPLICATE_TILE_ID'));
  assert.ok(r1.diagnostics.some(d => d.code === 'UNDEFINED_NEIGHBOR'));

  // 2. Isolated tile + dead-end branch that cannot reach exit
  const isolatedAndDeadEnd: AreaBoardDefinition = {
    areaId: 'BAD_2', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP',
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['branch_ok', 'branch_dead'] },
      { id: 'branch_ok', label: '通路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 25, next: ['exit', 'boss'], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'branch_dead', label: '行き止まり', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 75, next: [], event: { kind: 'RECORD', label: '記録' } },
      { id: 'orphan', label: '孤立区画', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 2, x: 50, next: ['exit'], event: { kind: 'RECORD', label: '記録' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 3, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 3, x: 75, next: [] },
    ],
  };
  const r2 = validateNecromanceAreaBoard(isolatedAndDeadEnd, 'LEGACY_COMPAT');
  assert.equal(r2.valid, false);
  assert.ok(r2.diagnostics.some(d => d.code === 'ISOLATED_TILE'));
  assert.ok(r2.diagnostics.some(d => d.code === 'DEAD_END_UNREACHABLE_EXIT'));

  // 3. Key self-lock (key is behind the tile that requires that same key)
  const keySelfLock: AreaBoardDefinition = {
    areaId: 'BAD_3', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP',
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['locked_door', 'exit'] },
      { id: 'locked_door', label: '施錠扉', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 75, next: ['key_room'], unlockCondition: { kind: 'KEY', keyId: 'GATE_KEY' } },
      { id: 'key_room', label: '鍵の部屋', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 2, x: 75, next: ['boss'], grantsKey: 'GATE_KEY' },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 3, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 3, x: 75, next: [] },
    ],
  };
  const r3 = validateNecromanceAreaBoard(keySelfLock, 'LEGACY_COMPAT');
  assert.equal(r3.valid, false);
  assert.ok(r3.diagnostics.some(d => d.code === 'KEY_SELF_LOCK'));
  assert.ok(r3.diagnostics.some(d => d.code === 'ENTRY_CANNOT_REACH_BOSS'));

  // 4. Bypassable required battle + consecutive quiet pass-throughs (mutated from v2)
  const bypassable = structuredClone(necromanceOldSluiceBoardDefinitionV2) as unknown as {
    tiles: Array<AreaBoardDefinition['tiles'][number] & { next: string[]; event?: AreaBoardDefinition['tiles'][number]['event'] }>;
  };
  // Connect sluice_valve_room (reached without battle via sluice_warehouse) directly to sluice_boss
  bypassable.tiles.find(t => t.id === 'sluice_valve_room')!.next.push('sluice_boss');
  // Make two consecutive tiles QUIET
  bypassable.tiles.find(t => t.id === 'sluice_approach_west')!.event = { kind: 'QUIET', label: '静かな通路' };
  bypassable.tiles.find(t => t.id === 'sluice_ditch')!.event = { kind: 'QUIET', label: '静かな側溝' };
  bypassable.tiles.find(t => t.id === 'sluice_valve_room')!.event = { kind: 'QUIET', label: '静かな弁室' };
  const r4 = validateNecromanceAreaBoard(bypassable, 'STANDARD_AREA');
  assert.equal(r4.valid, false);
  assert.equal(r4.mandatoryBattlesBeforeBoss.bypassable, true);
  assert.ok(r4.diagnostics.some(d => d.code === 'REQUIRED_BATTLE_BYPASSABLE'));
  assert.ok(r4.diagnostics.some(d => d.code === 'CONSECUTIVE_QUIET_PASS_THROUGH'));
});

test('validator rejects boss-only exit key trapping material branch, incompatible chained requests, stripped rewards, boss without battle, and null tiles without throwing', () => {
  // 1. Exit requires a key only granted by BOSS: early material branch cannot reach EXIT on its sortie
  const bossOnlyExitKey: AreaBoardDefinition = {
    areaId: 'BAD_BOSS_KEY', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP',
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['mat', 'fight'] },
      { id: 'mat', label: '資材庫', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 25, next: ['exit'], event: { kind: 'SUPPLIES', label: '資材', rewardRef: { item: 'REMNANT', quantity: 1 } } },
      { id: 'fight', label: '水路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 75, next: ['boss'], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 2, x: 25, next: [], unlockCondition: { kind: 'KEY', keyId: 'BOSS_EXIT_KEY' } },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 2, x: 75, next: [], grantsKey: 'BOSS_EXIT_KEY', event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
    ],
  };
  const rKey = validateNecromanceAreaBoard(bossOnlyExitKey, 'LEGACY_COMPAT');
  assert.equal(rKey.valid, false);
  assert.equal(rKey.routes.earlyMaterialRoutes.length, 0);
  assert.ok(rKey.diagnostics.some(d => d.code === 'DEAD_END_UNREACHABLE_EXIT' && d.tileIds?.includes('mat')));

  // 2. Mutually exclusive REQUEST conditions chained together (REQ_A -> REQ_B -> exit)
  const chainedRequests: AreaBoardDefinition = {
    areaId: 'BAD_REQ_CHAIN', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP',
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['req_a', 'main'] },
      { id: 'req_a', label: '依頼A', role: 'REQUEST', siteId: 'D1_SIDE_WISP', row: 1, x: 20, next: ['req_b'], unlockCondition: { kind: 'REQUEST', requestId: 'REQ_A' }, event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'req_b', label: '依頼B', role: 'REQUEST', siteId: 'D1_SIDE_WISP', row: 2, x: 20, next: ['exit'], unlockCondition: { kind: 'REQUEST', requestId: 'REQ_B' }, event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'main', label: '本道', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 75, next: ['exit', 'boss'], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 3, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 3, x: 75, next: [], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
    ],
  };
  const rReq = validateNecromanceAreaBoard(chainedRequests, 'LEGACY_COMPAT');
  assert.equal(rReq.valid, false);
  assert.ok(rReq.diagnostics.some(d => d.code === 'DEAD_END_UNREACHABLE_EXIT' && d.tileIds?.includes('req_a')));
  assert.ok(rReq.diagnostics.some(d => d.code === 'ISOLATED_TILE' && d.tileIds?.includes('req_b')));

  // 3. Stripping all material/medicine rewards and removing boss battle from v2 fails STANDARD_AREA
  const stripped = structuredClone(necromanceOldSluiceBoardDefinitionV2) as unknown as {
    tiles: Array<{ id: string; role: string; event?: Record<string, unknown> }>;
  };
  for (const tile of stripped.tiles) {
    if (tile.event?.kind === 'SUPPLIES') {
      tile.event = { kind: 'RECORD', label: '記録のみ' };
    }
    if (tile.role === 'BOSS') {
      delete tile.event;
    }
  }
  const rStripped = validateNecromanceAreaBoard(stripped, 'STANDARD_AREA');
  assert.equal(rStripped.valid, false);
  assert.ok(rStripped.diagnostics.some(d => d.code === 'MISSING_MATERIAL_ROUTE'));
  assert.ok(rStripped.diagnostics.some(d => d.code === 'MISSING_MEDICINE_ROUTE'));
  assert.ok(rStripped.diagnostics.some(d => d.code === 'BOSS_MISSING_BATTLE'));

  // 4. Malformed board containing null tile returns structured diagnostics instead of throwing
  const withNullTile = {
    areaId: 'BAD_NULL',
    boardVersion: 'NB-AREA-BOARD-TEST-1',
    label: 'Null Tile',
    depth: 1,
    entrySiteId: 'D1_SIDE_WISP',
    tiles: [null, { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: [] }],
  };
  const rNull = validateNecromanceAreaBoard(withNullTile, 'STANDARD_AREA');
  assert.equal(rNull.valid, false);
  assert.ok(rNull.diagnostics.some(d => d.code === 'INVALID_TILE'));
});

test('validator rejects pre-clue request trapped behind clue-gated exit, boss without return when bossDefeatReturnsToExit is false, and null boss encounter definition', () => {
  // 1. Request tile reachable before clues are unlocked, but its only exit requires clues
  const requestBeforeClueExit: AreaBoardDefinition = {
    areaId: 'BAD_REQ_CLUE_EXIT', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP', requiredClues: 1,
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['clue_tile', 'req_tile'] },
      { id: 'clue_tile', label: '手掛かり', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 25, next: ['exit', 'boss'], grantsClue: 'CLUE_1', event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'req_tile', label: '依頼区画', role: 'REQUEST', siteId: 'D1_SIDE_WISP', row: 1, x: 75, next: ['clue_exit'], unlockCondition: { kind: 'REQUEST', requestId: 'REQ_1' }, event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'clue_exit', label: '手掛かり帰路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 2, x: 75, next: ['exit'], unlockCondition: { kind: 'CLUES', count: 1 }, event: { kind: 'RECORD', label: '記録' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 3, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 3, x: 75, next: [], unlockCondition: { kind: 'CLUES', count: 1 }, event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
    ],
  };
  const rReqClue = validateNecromanceAreaBoard(requestBeforeClueExit, 'LEGACY_COMPAT');
  assert.equal(rReqClue.valid, false);
  assert.ok(rReqClue.diagnostics.some(d => d.code === 'DEAD_END_UNREACHABLE_EXIT' && d.tileIds?.includes('req_tile')));

  // 2. bossDefeatReturnsToExit: false and BOSS has no path to EXIT -> rejected; with explicit next: ['exit'] -> accepted
  const bossNoReturn: AreaBoardDefinition = {
    areaId: 'BAD_BOSS_NO_RETURN', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP',
    bossDefeatReturnsToExit: false,
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['fight'] },
      { id: 'fight', label: '水路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['exit', 'boss'], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 2, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 2, x: 75, next: [], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
    ],
  };
  const rBossNoRet = validateNecromanceAreaBoard(bossNoReturn, 'LEGACY_COMPAT');
  assert.equal(rBossNoRet.valid, false);
  assert.ok(rBossNoRet.diagnostics.some(d => d.code === 'DEAD_END_UNREACHABLE_EXIT' && d.tileIds?.includes('boss')));

  const bossExplicitReturn = structuredClone(bossNoReturn) as unknown as { tiles: Array<{ id: string; next: string[] }> };
  bossExplicitReturn.tiles.find(t => t.id === 'boss')!.next.push('exit');
  const rBossExplicit = validateNecromanceAreaBoard(bossExplicitReturn, 'LEGACY_COMPAT');
  assert.equal(rBossExplicit.valid, true, JSON.stringify(rBossExplicit.diagnostics));

  // 3. Boss encounter ID registered in encounters map with null definition -> rejected with INVALID_ENCOUNTER_REF
  const nullBossEncounter = structuredClone(necromanceOldSluiceBoardDefinitionV2) as unknown as {
    encounters: Record<string, unknown>;
  };
  nullBossEncounter.encounters.NBO_ENCOUNTER_SLUICE_BOSS = null;
  const rNullEnc = validateNecromanceAreaBoard(nullBossEncounter, 'STANDARD_AREA');
  assert.equal(rNullEnc.valid, false);
  assert.ok(rNullEnc.diagnostics.some(d => d.code === 'INVALID_ENCOUNTER_REF' && d.tileIds?.includes('sluice_boss')));
});

test('validator accepts same-sortie clue-unlocked exit and boss-only exit path, and rejects unregistered speciesId in encounter ref', () => {
  // 1. Clue picked up during the same sortie opens the clue-gated exit on that sortie
  const sameSortieClueExit: AreaBoardDefinition = {
    areaId: 'OK_SAME_SORTIE_CLUE', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'OK', depth: 1, entrySiteId: 'D1_SIDE_WISP', requiredClues: 1,
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['clue_tile'] },
      { id: 'clue_tile', label: '手掛かり', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['exit', 'boss'], grantsClue: 'CLUE_1', event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 2, x: 25, next: [], unlockCondition: { kind: 'CLUES', count: 1 } },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 2, x: 75, next: [], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
    ],
  };
  const rSameClue = validateNecromanceAreaBoard(sameSortieClueExit, 'LEGACY_COMPAT');
  assert.equal(rSameClue.valid, true, JSON.stringify(rSameClue.diagnostics));

  // 2. Post-boss path is the ONLY route to EXIT (bossDefeatReturnsToExit: false, boss -> exit)
  const postBossOnlyExit: AreaBoardDefinition = {
    areaId: 'OK_POST_BOSS_EXIT', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'OK', depth: 1, entrySiteId: 'D1_SIDE_WISP',
    bossDefeatReturnsToExit: false,
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['fight'] },
      { id: 'fight', label: '水路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['boss'], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 2, x: 50, next: ['exit'], event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 3, x: 50, next: [] },
    ],
  };
  const rPostBoss = validateNecromanceAreaBoard(postBossOnlyExit, 'LEGACY_COMPAT');
  assert.equal(rPostBoss.valid, true, JSON.stringify(rPostBoss.diagnostics));

  // 3. Unregistered speciesId in boss encounter definition -> rejected with INVALID_ENCOUNTER_REF
  const unknownSpecies = structuredClone(necromanceOldSluiceBoardDefinitionV2) as unknown as {
    encounters: Record<string, { speciesId: string }>;
  };
  unknownSpecies.encounters.NBO_ENCOUNTER_SLUICE_BOSS.speciesId = 'NRS_UNREGISTERED_FAKE';
  const rUnknownSpecies = validateNecromanceAreaBoard(unknownSpecies, 'STANDARD_AREA');
  assert.equal(rUnknownSpecies.valid, false);
  assert.ok(rUnknownSpecies.diagnostics.some(d => d.code === 'INVALID_ENCOUNTER_REF' && d.tileIds?.includes('sluice_boss')));
});

test('validator rejects intermediate carryable clue state trapping a revisit branch (enterable at 1 clue, exit requires 2 clues)', () => {
  const partialClueTrap: AreaBoardDefinition = {
    areaId: 'BAD_PARTIAL_CLUE_TRAP', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Bad', depth: 1, entrySiteId: 'D1_SIDE_WISP', requiredClues: 2,
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['clue_a', 'clue_b', 'trap_branch'] },
      { id: 'clue_a', label: '手掛かりA', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 18, next: ['exit', 'boss'], grantsClue: 'CLUE_1', event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'clue_b', label: '手掛かりB', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['exit', 'boss'], grantsClue: 'CLUE_2', event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' } },
      { id: 'trap_branch', label: '1件で入れる袋小路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 82, next: ['exit_need_2'], unlockCondition: { kind: 'CLUES', count: 1 }, event: { kind: 'RECORD', label: '記録' } },
      { id: 'exit_need_2', label: '2件必要な帰路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 2, x: 82, next: ['exit'], unlockCondition: { kind: 'CLUES', count: 2 }, event: { kind: 'RECORD', label: '記録' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 3, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 3, x: 75, next: [], unlockCondition: { kind: 'CLUES', count: 2 }, event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
    ],
  };
  const report = validateNecromanceAreaBoard(partialClueTrap, 'LEGACY_COMPAT');
  assert.equal(report.valid, false);
  assert.ok(report.diagnostics.some(d => d.code === 'DEAD_END_UNREACHABLE_EXIT' && d.tileIds?.includes('trap_branch')));
});

test('validator fails closed with CLUE_STATE_SPACE_TRUNCATED when carryable clue combinations exceed the verification limit', () => {
  const clueIds = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];
  const manyCluesBoard: AreaBoardDefinition = {
    areaId: 'BAD_MANY_CLUES', boardVersion: 'NB-AREA-BOARD-TEST-1', label: 'Many Clues', depth: 1, entrySiteId: 'D1_SIDE_WISP', requiredClues: 4,
    tiles: [
      { id: 'entry', label: '入口', role: 'ENTRY', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: [...clueIds, 'trap4'] },
      ...clueIds.map((id, i) => ({
        id, label: `手掛かり${i + 1}`, role: 'EXPLORATION' as const, siteId: 'D1_SIDE_WISP', row: 1, x: (i + 1) * 12,
        next: ['exit', 'boss'], grantsClue: `CLUE_${i + 1}`, event: { kind: 'BATTLE' as const, encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' },
      })),
      { id: 'trap4', label: '4件で入れる袋小路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 1, x: 96, next: ['exit5'], unlockCondition: { kind: 'CLUES', count: 4 }, event: { kind: 'RECORD', label: '記録' } },
      { id: 'exit5', label: '5件必要な帰路', role: 'EXPLORATION', siteId: 'D1_SIDE_WISP', row: 2, x: 96, next: ['exit'], unlockCondition: { kind: 'CLUES', count: 5 }, event: { kind: 'RECORD', label: '記録' } },
      { id: 'exit', label: '帰還', role: 'EXIT', siteId: 'B0', row: 3, x: 25, next: [] },
      { id: 'boss', label: '最奥', role: 'BOSS', siteId: 'D1_SIDE_WISP', row: 3, x: 75, next: [], unlockCondition: { kind: 'CLUES', count: 4 }, event: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' } },
    ],
  };
  const report = validateNecromanceAreaBoard(manyCluesBoard, 'LEGACY_COMPAT');
  assert.equal(report.valid, false);
  assert.ok(report.diagnostics.some(d => d.code === 'CLUE_STATE_SPACE_TRUNCATED'));
});

test('bell tower ruins passes MIDBOSS_AREA with 17 total and 14 exploration tiles', () => {
  const report = validateNecromanceAreaBoard(necromanceBellTowerRuinsBoardDefinition, 'MIDBOSS_AREA');
  assert.equal(report.valid, true, JSON.stringify(report.diagnostics));
  assert.equal(report.counts.totalTiles, 17);
  assert.equal(report.counts.explorationTiles, 14);
});

function bossProfileBoard(total: number, exploration: number): AreaBoardDefinition {
  const source = necromanceBellTowerRuinsBoardDefinition;
  const battle = source.tiles.find(tile => tile.role === 'BOSS')!.event!;
  const base = { siteId: source.entrySiteId, x: 50, row: 0 };
  const exits = Array.from({ length: total - exploration - 2 }, (_, index) => `exit-${index}`);
  return {
    ...source,
    requiredClues: 1,
    tiles: [
      { ...base, id: 'entry', label: 'Entry', role: 'ENTRY', next: ['explore-0', ...exits] },
      ...Array.from({ length: exploration }, (_, index) => ({
        ...base, id: `explore-${index}`, label: 'Explore', role: 'EXPLORATION' as const,
        next: [index === exploration - 1 ? 'boss' : `explore-${index + 1}`, exits[0]],
        ...(index === 0 ? { grantsClue: 'clue' } : {}),
        event: { kind: 'RECORD' as const, label: 'Record' },
      })),
      { ...base, id: 'boss', label: 'Boss', role: 'BOSS', next: [],
        event: battle, unlockCondition: { kind: 'CLUES', count: 1 } },
      ...exits.map(id => ({ ...base, id, label: 'Exit', role: 'EXIT' as const, next: [] })),
    ],
  };
}

for (const [profile, minTotal, maxTotal, minExplore, maxExplore] of [
  ['MIDBOSS_AREA', 15, 20, 10, 14],
  ['REGION_BOSS_AREA', 12, 16, 8, 12],
  ['DEPTH_BOSS_AREA', 10, 14, 6, 10],
] as const) {
  test(`${profile} validates both inclusive bounds and rejects each independent overflow or underflow`, () => {
    for (const [total, exploration, diagnostics] of [
      [minTotal, minExplore, []],
      [maxTotal, maxExplore, []],
      [minTotal - 1, minExplore, ['TOTAL_TILES_TOO_FEW']],
      [maxTotal + 1, maxExplore, ['TOTAL_TILES_TOO_MANY']],
      [minTotal, minExplore - 1, ['EXPLORATION_TILES_TOO_FEW']],
      [maxTotal, maxExplore + 1, ['EXPLORATION_TILES_TOO_MANY']],
    ] as const) {
      const report = validateNecromanceAreaBoard(bossProfileBoard(total, exploration), profile);
      assert.deepEqual(report.diagnostics.map(diagnostic => diagnostic.code), diagnostics);
      assert.equal(report.valid, diagnostics.length === 0);
    }
  });

  test(`${profile} requires a meaningful boss gate`, () => {
    const board = bossProfileBoard(minTotal, minExplore);
    const report = validateNecromanceAreaBoard({
      ...board,
      tiles: board.tiles.map(tile => tile.role === 'BOSS'
        ? { ...tile, unlockCondition: { kind: 'ALWAYS' } }
        : tile),
    }, profile);
    assert.ok(report.diagnostics.some(diagnostic => diagnostic.code === 'INVALID_BOSS_UNLOCK'));
  });
}
