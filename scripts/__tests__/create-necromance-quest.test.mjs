import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildCandidateAreaBoard,
  buildMeasureConditions,
  buildRouteLegsFromChain,
  evaluateBandResult,
  formatDiagnostics,
  generateArtifacts,
  loadEngine,
  nextCandidateFromHistory,
  patchAreaBoardRulesTs,
  patchBoardRulesTs,
  patchGrowthRulesTs,
  proposeInitialCombat,
  getAreaMetadata,
  isDefinitionAreaId,
  patchProvenanceRegistryJson,
  patchRegionsIndexTs,
  serializeDefinitionQuestJson,
  validateQuestInput,
} from '../create-necromance-quest.mjs';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(dirname(__filename), '../..');
const CLI_PATH = resolve(REPO_ROOT, 'scripts/create-necromance-quest.mjs');
const EXAMPLE_FIXTURE = resolve(REPO_ROOT, 'scripts/__tests__/fixtures/guardhouse-elite-example.json');
const BOARD_RULES_FILE = resolve(REPO_ROOT, 'packages/cardinal-engine/src/execution/NecromanceOpeningBoardRules.ts');
const AREA_BOARD_RULES_FILE = resolve(REPO_ROOT, 'packages/cardinal-engine/src/execution/NecromanceAreaBoardRules.ts');
const GROWTH_RULES_FILE = resolve(REPO_ROOT, 'packages/cardinal-engine/src/execution/NecromanceOpeningGrowthRules.ts');

function parseMajor(boardVersion) {
  const m = /^NB-AREA-BOARD-(\d+)\.0\.0$/.exec(boardVersion);
  return m ? Number.parseInt(m[1], 10) : 1;
}

function getLatestBoardVersion(engine, areaId) {
  const boards = engine.getRegisteredAreaBoardDefinitions().filter(b => b.areaId === areaId);
  return boards.reduce((best, cur) => (parseMajor(cur.boardVersion) > parseMajor(best.boardVersion) ? cur : best), boards[0]).boardVersion;
}

function getNextBoardVersion(engine, areaId) {
  return `NB-AREA-BOARD-${parseMajor(getLatestBoardVersion(engine, areaId)) + 1}.0.0`;
}

function getChainTailId(engine) {
  const stage4 = engine.openingBoardRequests.filter(r => 'kind' in r);
  const referenced = new Set(stage4.map(r => r.requires?.previousRequest).filter(Boolean));
  const tails = stage4.filter(r => !referenced.has(r.id));
  return tails.at(-1)?.id ?? 'NBQ_SLUICE_SIDEPATH_1';
}

function getBaselineFixtures(engine) {
  const legacyIds = new Set([
    'NBQ_CANAL_RESCUE_1',
    'NBQ_BARRACKS_HUNT_1',
    'NBQ_ROAD_SIDEPATH_1',
    'NBQ_SLUICE_ELITE_HUNT_1',
    'NBQ_ROAD_ELITE_HUNT_1',
    'NBQ_SLUICE_SIDEPATH_1',
  ]);
  const baselineRequests = engine.openingBoardRequests.filter(r => legacyIds.has(r.id));
  const baselineMaxMajor = {
    COLLAPSED_ROAD: 2,
    OLD_SLUICE: 3,
    OLD_TOWN_GUARDHOUSE: 1,
    BELL_TOWER_RUINS: 1,
    COLLAPSED_BARRACKS: 1,
    INNER_OSSUARY: 1,
    EXECUTION_HALL: 1,
  };
  const baselineBoards = engine.getRegisteredAreaBoardDefinitions().filter(
    b => parseMajor(b.boardVersion) <= (baselineMaxMajor[b.areaId] ?? 1),
  );
  return { existingRequests: baselineRequests, areaBoards: baselineBoards };
}

function loadExampleQuest() {
  return JSON.parse(readFileSync(EXAMPLE_FIXTURE, 'utf8'));
}

function makeValidSidepathQuest() {
  return {
    id: 'NBQ_GUARDHOUSE_SIDEPATH_TEST_1',
    areaId: 'OLD_TOWN_GUARDHOUSE',
    boardVersion: 'NB-AREA-BOARD-2.0.0',
    kind: 'SIDEPATH',
    title: '番所の裏路地調査',
    recommendedLevel: 6,
    requires: { previousRequest: 'NBQ_SLUICE_SIDEPATH_1', minSortie: 2 },
    entryFrom: 'guardhouse_stone_bench',
    tileId: 'guardhouse_side_alley',
    tile: {
      label: '番所の裏路地',
      siteId: 'D1_SIDE_SHELL',
      row: 5,
      x: 34,
      next: ['guardhouse_side_cache'],
    },
    treasureTileId: 'guardhouse_side_cache',
    treasureTile: {
      label: '隠された備蓄箱',
      siteId: 'D1_SIDE_SHELL',
      row: 6,
      x: 34,
      next: ['guardhouse_exit'],
    },
    supply: { item: 'REMNANT', quantity: 1 },
    sidePathEvent: { kind: 'QUIET', label: '石の腰掛けの裏手に崩れた通路が続いている。' },
    treasureEvent: { kind: 'SUPPLIES', label: '裏路地の奥の備蓄箱から研究残滓を回収した。' },
    rewardXp: 50,
    brief: '石の腰掛けの裏手に、見落とされていた裏路地があるらしい。',
    objectiveText: '裏路地の奥にある備蓄箱から研究残滓を回収する。',
    completionText: '番所の裏路地で研究残滓を回収し、調査を終えた。',
  };
}

function makeBellTowerSidepathQuest() {
  return {
    id: 'NBQ_BELL_TOWER_SIDEPATH_TEST_1',
    areaId: 'BELL_TOWER_RUINS',
    boardVersion: 'NB-AREA-BOARD-2.0.0',
    kind: 'SIDEPATH',
    title: '鐘楼跡の横道調査テスト',
    recommendedLevel: 7,
    requires: { previousRequest: 'NBQ_SLUICE_SIDEPATH_1', minSortie: 2 },
    entryFrom: 'c_front_store',
    tileId: 'bell_side_path_test',
    tile: {
      label: '物置の裏手',
      siteId: 'D1_SIDE_WISP',
      row: 8,
      x: 18,
      next: ['bell_side_treasure_test'],
    },
    treasureTileId: 'bell_side_treasure_test',
    treasureTile: {
      label: '鐘楼の古箱',
      siteId: 'D1_SIDE_WISP',
      row: 9,
      x: 18,
      next: ['c_exit', 'c_boss'],
    },
    supply: { item: 'REMNANT', quantity: 1 },
    sidePathEvent: { kind: 'QUIET', label: '表の物置の裏に崩れた隙間が開いている。奥に古い箱の気配がある。' },
    treasureEvent: { kind: 'SUPPLIES', label: '横道の奥の古箱から研究残滓を回収した。' },
    rewardXp: 50,
    brief: '鐘楼跡の表の物置の裏に、奥へ抜ける古い横道が隠されているらしい。',
    objectiveText: '表の物置から横道に入り、奥の残滓を回収する。',
    completionText: '鐘楼跡の横道の奥で研究残滓を回収し、調査を終えた。',
  };
}

test('valid Area C ELITE_HUNT example fixture uses test-only IDs and passes all validations under STANDARD_AREA', async () => {
  const engine = await loadEngine();
  const base = getBaselineFixtures(engine);
  const quest = loadExampleQuest();
  assert.equal(quest.id, 'NBQ_GUARDHOUSE_ELITE_EXAMPLE_1');
  assert.equal(quest.encounter.id, 'NBO_ENCOUNTER_GUARDHOUSE_ELITE_EXAMPLE');
  const res = await validateQuestInput(quest, { engine, ...base });
  assert.equal(res.valid, true, formatDiagnostics(res.diagnostics, res.valid));
  assert.equal(res.diagnostics.length, 0);
  assert.equal(res.boardProfile, 'STANDARD_AREA');
  assert.equal(res.boardExceptionReason, null);
  assert.ok(res.enemyPreview && res.enemyPreview.maxHp > 0 && res.enemyPreview.atk > 0);
  assert.ok(res.compatibilityChecklist.length >= 5);
});

test('shape validation rejects missing fields, bad IDs, legacy kinds, invalid ranges, empty/null next, unknown fields, non-boolean once, bad hazard, tileId mismatch, and out-of-range recommendedLevel', async () => {
  const engine = await loadEngine();
  const base = getBaselineFixtures(engine);

  // Bad non-object root
  const nonObj = await validateQuestInput([], { engine, ...base });
  assert.equal(nonObj.valid, false);
  assert.ok(nonObj.diagnostics.some(d => d.code === 'INVALID_JSON_SHAPE'));

  // Bad ID, legacy kind, empty requires, bad rewardXp, empty tile.next, bad recommendedLevel
  const broken = {
    ...loadExampleQuest(),
    id: 'bad_id_1',
    kind: 'RESCUE',
    recommendedLevel: 10,
    requires: {},
    rewardXp: -10,
    tile: {
      label: '古びた詰所跡',
      siteId: 'D1_SIDE_SHELL',
      row: -1,
      x: 150,
      next: [],
    },
  };
  const res = await validateQuestInput(broken, { engine, ...base });
  assert.equal(res.valid, false);
  const codes = new Set(res.diagnostics.map(d => d.code));
  assert.ok(codes.has('INVALID_REQUEST_ID'));
  assert.ok(codes.has('UNSUPPORTED_REQUEST_KIND'));
  assert.ok(codes.has('RECOMMENDED_LEVEL_OUT_OF_RANGE'));
  assert.ok(codes.has('INVALID_REQUIRES'));
  assert.ok(codes.has('INVALID_NUMBER_RANGE'));
  assert.ok(codes.has('EMPTY_TILE_NEXT'));

  // tile.next: null must return structured diagnostic instead of throwing "not iterable" (Fix #7)
  const nullNext = {
    ...loadExampleQuest(),
    tile: { ...loadExampleQuest().tile, next: null },
  };
  const nullNextRes = await validateQuestInput(nullNext, { engine, ...base });
  assert.equal(nullNextRes.valid, false);
  assert.ok(nullNextRes.diagnostics.some(d => d.code === 'EMPTY_TILE_NEXT'));
  assert.equal(nullNextRes.candidateBoardInfo, null);

  // Unknown keys (e.g., combat.finalHpBps, root extra) must be rejected with UNKNOWN_FIELD (Fix #7)
  const unknownFields = {
    ...loadExampleQuest(),
    extraUnexpectedRoot: true,
    combat: { ...loadExampleQuest().combat, finalHpBps: 50000 },
  };
  const unkRes = await validateQuestInput(unknownFields, { engine, ...base });
  assert.equal(unkRes.valid, false);
  assert.ok(unkRes.diagnostics.some(d => d.code === 'UNKNOWN_FIELD' && d.target === 'combat.finalHpBps'));
  assert.ok(unkRes.diagnostics.some(d => d.code === 'UNKNOWN_FIELD' && d.target === 'extraUnexpectedRoot'));

  // M7 Round 2: encounter.once string "false", invalid hazard, and tileId/tile.id mismatch MUST be rejected
  const strictTypes = {
    ...loadExampleQuest(),
    tile: { ...loadExampleQuest().tile, id: 'different_tile_id' },
    encounter: {
      ...loadExampleQuest().encounter,
      once: 'false',
      hazard: 'LAVA',
    },
  };
  const strictRes = await validateQuestInput(strictTypes, { engine, ...base });
  assert.equal(strictRes.valid, false);
  assert.ok(strictRes.diagnostics.some(d => d.code === 'INVALID_FIELD_TYPE' && d.target === 'encounter.once'));
  assert.ok(strictRes.diagnostics.some(d => d.code === 'INVALID_ENCOUNTER_HAZARD' && d.target === 'encounter.hazard'));
  assert.ok(strictRes.diagnostics.some(d => d.code === 'TILE_ID_MISMATCH' && d.target === 'tile.id'));

  // M7 Round 2: treasureTileId vs treasureTile.id mismatch MUST also be rejected
  const badTreasureId = {
    ...makeValidSidepathQuest(),
    treasureTile: { ...makeValidSidepathQuest().treasureTile, id: 'wrong_treasure_id' },
  };
  const badTreasureRes = await validateQuestInput(badTreasureId, { engine, ...base });
  assert.equal(badTreasureRes.valid, false);
  assert.ok(badTreasureRes.diagnostics.some(d => d.code === 'TILE_ID_MISMATCH' && d.target === 'treasureTile.id'));

  // Duplicate existing request ID
  const dupId = { ...loadExampleQuest(), id: 'NBQ_ROAD_SIDEPATH_1' };
  const dupRes = await validateQuestInput(dupId, { engine, ...base });
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.diagnostics.some(d => d.code === 'DUPLICATE_REQUEST_ID'));

  // minSortie out of 1..5 range
  const badSortie = { ...loadExampleQuest(), requires: { previousRequest: 'NBQ_SLUICE_SIDEPATH_1', minSortie: 6 } };
  const sortieRes = await validateQuestInput(badSortie, { engine, ...base });
  assert.equal(sortieRes.valid, false);
  assert.ok(sortieRes.diagnostics.some(d => d.code === 'INVALID_NUMBER_RANGE'));
});

test('vocabulary validation rejects Unicode emojis, forbidden terms from engine registry, and empty text fields', async () => {
  const engine = await loadEngine();

  const withEmoji = {
    ...loadExampleQuest(),
    title: '番所の討伐 \u2694\ufe0f',
    brief: '   ',
  };
  const emojiRes = await validateQuestInput(withEmoji, { engine });
  assert.equal(emojiRes.valid, false);
  assert.ok(emojiRes.diagnostics.some(d => d.code === 'EMOJI_DETECTED'));
  assert.ok(emojiRes.diagnostics.some(d => d.code === 'EMPTY_TEXT_FIELD'));

  // Build negative sample from engine FORBIDDEN_TERMS without hardcoding prohibited names (Fix #11)
  const forbiddenSample = engine.FORBIDDEN_TERMS[0];
  assert.ok(typeof forbiddenSample === 'string' && forbiddenSample.length > 0);
  const withForbidden = {
    ...loadExampleQuest(),
    completionText: `${forbiddenSample}が番所の敵を倒した。`,
  };
  const forbRes = await validateQuestInput(withForbidden, { engine });
  assert.equal(forbRes.valid, false);
  assert.ok(forbRes.diagnostics.some(d => d.code === 'FORBIDDEN_TERM_DETECTED'));
});

test('board validation rejects dead-end tile, isolated tile, cycles, REQUEST-tile entryFrom, and refuses LEGACY_COMPAT fallback without explicit reason or on worsened diagnostics; Bell Tower selects MIDBOSS_AREA', async () => {
  const engine = await loadEngine();
  const base = getBaselineFixtures(engine);

  // 1. Dead-end / self-loop
  const selfLoop = {
    ...loadExampleQuest(),
    tile: {
      ...loadExampleQuest().tile,
      next: ['guardhouse_elite_post'],
    },
  };
  const selfRes = await validateQuestInput(selfLoop, { engine, ...base });
  assert.equal(selfRes.valid, false);
  assert.ok(selfRes.diagnostics.some(d => d.code === 'SELF_LOOP' || d.code === 'DEAD_END_UNREACHABLE_EXIT'));
  assert.equal(selfRes.boardProfile, 'STANDARD_AREA', 'New violation must NOT fall back to LEGACY_COMPAT');
  assert.equal(selfRes.boardExceptionReason, null);

  // 2. Cycle: request tile connects back to entryFrom
  const cyclic = {
    ...loadExampleQuest(),
    tile: {
      ...loadExampleQuest().tile,
      next: ['guardhouse_aid_box'],
    },
  };
  const cycRes = await validateQuestInput(cyclic, { engine, ...base });
  assert.equal(cycRes.valid, false);
  assert.ok(cycRes.diagnostics.some(d => d.code === 'CYCLE_DETECTED'));
  assert.ok(cycRes.diagnostics.some(d => d.code === 'BACKWARD_TILE_EDGE'));

  // 3. Isolated treasure tile in SIDEPATH
  const isolatedSidepath = makeValidSidepathQuest();
  isolatedSidepath.tile.next = ['guardhouse_exit'];
  const isoRes = await validateQuestInput(isolatedSidepath, { engine, ...base });
  assert.equal(isoRes.valid, false);
  assert.ok(isoRes.diagnostics.some(d => d.code === 'ISOLATED_TILE'));
  assert.equal(isoRes.boardProfile, 'STANDARD_AREA');

  // 4. H1 Round 2: entryFrom pointing to an existing conditional REQUEST tile MUST be rejected cleanly
  const reqEntry = {
    ...makeValidSidepathQuest(),
    id: 'NBQ_SLUICE_FROM_REQ_TILE_TEST',
    areaId: 'OLD_SLUICE',
    boardVersion: 'NB-AREA-BOARD-4.0.0',
    recommendedLevel: 5,
    entryFrom: 'sluice_side_path',
    tileId: 'sluice_sub_branch',
    tile: { label: '側溝の奥分岐', siteId: 'D1_SIDE_WISP', row: 5, x: 52, next: ['sluice_sub_cache'] },
    treasureTileId: 'sluice_sub_cache',
    treasureTile: { label: '側溝奥の小箱', siteId: 'D1_SIDE_WISP', row: 6, x: 52, next: ['sluice_exit'] },
  };
  const reqEntryRes = await validateQuestInput(reqEntry, { engine, ...base });
  assert.equal(reqEntryRes.valid, false);
  assert.ok(reqEntryRes.diagnostics.some(d => d.code === 'INVALID_ENTRY_FROM' && d.target === 'entryFrom'));

  // 5. M6 Round 2: Normal area with inherited base diagnostics (simulated V1 old sluice base) MUST NOT synthesize LEGACY_COMPAT reason without explicit legacyCompatReason
  const sluiceV1OnlyBoards = base.areaBoards.filter(b => !(b.areaId === 'OLD_SLUICE' && b.boardVersion !== 'NB-AREA-BOARD-1.0.0'));
  const sluiceOnV1NoReason = {
    ...makeValidSidepathQuest(),
    id: 'NBQ_SLUICE_V2_NO_REASON_TEST',
    areaId: 'OLD_SLUICE',
    boardVersion: 'NB-AREA-BOARD-2.0.0',
    recommendedLevel: 5,
    entryFrom: 'sluice_cabinet',
    tileId: 'sluice_v2_side_path',
    tile: { label: '棚裏の横道', siteId: 'D1_SIDE_WISP', row: 2, x: 50, next: ['sluice_v2_side_cache'] },
    treasureTileId: 'sluice_v2_side_cache',
    treasureTile: { label: '棚裏の古箱', siteId: 'D1_SIDE_WISP', row: 3, x: 50, next: ['sluice_exit'] },
  };
  const noReasonRes = await validateQuestInput(sluiceOnV1NoReason, { engine, existingRequests: base.existingRequests, areaBoards: sluiceV1OnlyBoards });
  assert.equal(noReasonRes.valid, false, 'Must refuse LEGACY_COMPAT fallback when no explicit design-record reason is supplied');
  assert.equal(noReasonRes.boardExceptionReason, null);

  // 6. Bell Tower (Q7 shape) selects MIDBOSS_AREA per design record (Fix #6)
  const bellQuest = makeBellTowerSidepathQuest();
  const bellRes = await validateQuestInput(bellQuest, { engine, ...base });
  assert.equal(bellRes.valid, true, formatDiagnostics(bellRes.diagnostics, bellRes.valid));
  assert.equal(bellRes.boardProfile, 'MIDBOSS_AREA');
  assert.equal(bellRes.boardExceptionReason, null);
});

test('board validation records explicit LEGACY_COMPAT exception for Collapsed Road extensions only when full diagnostic signatures match base without worsening', async () => {
  const engine = await loadEngine();
  const base = getBaselineFixtures(engine);
  const roadSidepath = {
    id: 'NBQ_ROAD_SIDEPATH_2',
    areaId: 'COLLAPSED_ROAD',
    boardVersion: 'NB-AREA-BOARD-3.0.0',
    kind: 'SIDEPATH',
    title: '崩落街道の脇道探索',
    recommendedLevel: 3,
    requires: { previousRequest: 'NBQ_SLUICE_SIDEPATH_1', minSortie: 4 },
    entryFrom: 'canal',
    tileId: 'road_extra_side',
    tile: { label: '崩れた水路脇道', siteId: 'D1_SIDE_WISP', row: 4, x: 64, next: ['road_extra_cache'] },
    treasureTileId: 'road_extra_cache',
    treasureTile: { label: '水路脇の薬箱', siteId: 'D1_SIDE_WISP', row: 5, x: 64, next: ['exit'] },
    supply: { item: 'MEDICINE', quantity: 1 },
    sidePathEvent: { kind: 'QUIET', label: '崩れた水路の脇に小さな抜け道がある。' },
    treasureEvent: { kind: 'SUPPLIES', label: '抜け道の奥で携行薬を見つけた。' },
    rewardXp: 30,
    brief: '水路脇に新しい横道が見つかったらしい。',
    objectiveText: '水路脇の横道から薬箱を回収する。',
    completionText: '水路脇の横道から携行薬を回収した。',
  };
  const res = await validateQuestInput(roadSidepath, { engine, ...base });
  assert.equal(res.valid, true, formatDiagnostics(res.diagnostics, res.valid));
  assert.equal(res.boardProfile, 'LEGACY_COMPAT');
  assert.ok(res.boardExceptionReason && res.boardExceptionReason.length > 0);

  // M6 Round 2: worsening shortest boss path on Collapsed Road (entry -> shortcut -> deepest) MUST be rejected even on COLLAPSED_ROAD
  const worsenedRoad = {
    ...roadSidepath,
    id: 'NBQ_ROAD_WORSENED_TEST',
    entryFrom: 'entry',
    tileId: 'road_bad_shortcut',
    tile: { label: '危険な近道', siteId: 'D1_SIDE_WISP', row: 1, x: 10, next: ['road_bad_cache'] },
    treasureTileId: 'road_bad_cache',
    treasureTile: { label: '近道の箱', siteId: 'D1_SIDE_WISP', row: 2, x: 10, next: ['deepest'] },
  };
  const worsenedRes = await validateQuestInput(worsenedRoad, { engine, ...base });
  assert.equal(worsenedRes.valid, false, 'Worsening an existing diagnostic metric must NOT inherit LEGACY_COMPAT');
});

test('enemy validation rejects unknown species, off-area species, non-ELITE rank, duplicate encounterId, and hardcoded stats', async () => {
  const engine = await loadEngine();

  const badEnemy = {
    ...loadExampleQuest(),
    encounter: {
      ...loadExampleQuest().encounter,
      id: 'NBO_ENCOUNTER_SLUICE_ELITE',
      speciesId: 'NRS_SLIME',
      rank: 'NORMAL',
      hp: 999,
    },
    combat: {
      hpBps: 35000,
      attackBps: 15000,
      atk: 50,
    },
  };
  const res = await validateQuestInput(badEnemy, { engine });
  assert.equal(res.valid, false);
  const codes = new Set(res.diagnostics.map(d => d.code));
  assert.ok(codes.has('DUPLICATE_ENCOUNTER_ID'));
  assert.ok(codes.has('SPECIES_NOT_IN_AREA'));
  assert.ok(codes.has('INVALID_ENEMY_RANK'));
  assert.ok(codes.has('HARDCODED_ENEMY_STATS'));

  const unknownSp = {
    ...loadExampleQuest(),
    encounter: { ...loadExampleQuest().encounter, speciesId: 'NRS_DRAGON_FAKE' },
  };
  const spRes = await validateQuestInput(unknownSp, { engine });
  assert.equal(spRes.valid, false);
  assert.ok(spRes.diagnostics.some(d => d.code === 'UNKNOWN_SPECIES_ID'));
});

test('chain validation rejects unknown previousRequest, cycles, branching chains (already has successor), and second ELITE_HUNT in same area', async () => {
  const engine = await loadEngine();

  // Unknown previousRequest
  const unknownPrev = {
    ...loadExampleQuest(),
    requires: { previousRequest: 'NBQ_DOES_NOT_EXIST', minSortie: 3 },
  };
  const res1 = await validateQuestInput(unknownPrev, { engine });
  assert.equal(res1.valid, false);
  assert.ok(res1.diagnostics.some(d => d.code === 'UNKNOWN_PREVIOUS_REQUEST'));

  // Branching chain: Q1 already has Q2 as successor -> MUST be rejected (Fix #10)
  const branching = {
    ...loadExampleQuest(),
    requires: { previousRequest: 'NBQ_ROAD_SIDEPATH_1', minSortie: 3 },
  };
  const branchRes = await validateQuestInput(branching, { engine });
  assert.equal(branchRes.valid, false);
  assert.ok(branchRes.diagnostics.some(d => d.code === 'BRANCHING_REQUEST_CHAIN'));

  // Self-cycle
  const selfCycle = {
    ...loadExampleQuest(),
    requires: { previousRequest: 'NBQ_GUARDHOUSE_ELITE_EXAMPLE_1', minSortie: 3 },
  };
  const res2 = await validateQuestInput(selfCycle, { engine });
  assert.equal(res2.valid, false);
  assert.ok(res2.diagnostics.some(d => d.code === 'REQUEST_CHAIN_CYCLE'));

  // Multi-node cycle using custom existingRequests
  const existingWithCycle = [
    ...engine.openingBoardRequests,
    { id: 'NBQ_CYCLE_A', areaId: 'OLD_TOWN_GUARDHOUSE', kind: 'SIDEPATH', requires: { previousRequest: 'NBQ_CYCLE_B' } },
    { id: 'NBQ_CYCLE_B', areaId: 'OLD_TOWN_GUARDHOUSE', kind: 'SIDEPATH', requires: { previousRequest: 'NBQ_GUARDHOUSE_ELITE_EXAMPLE_1' } },
  ];
  const multiCycle = {
    ...loadExampleQuest(),
    requires: { previousRequest: 'NBQ_CYCLE_A', minSortie: 3 },
  };
  const res3 = await validateQuestInput(multiCycle, { engine, existingRequests: existingWithCycle });
  assert.equal(res3.valid, false);
  assert.ok(res3.diagnostics.some(d => d.code === 'REQUEST_CHAIN_CYCLE'));

  // Second ELITE_HUNT in OLD_SLUICE
  const dupEliteArea = {
    ...loadExampleQuest(),
    id: 'NBQ_SLUICE_ELITE_HUNT_2',
    areaId: 'OLD_SLUICE',
    boardVersion: 'NB-AREA-BOARD-4.0.0',
    recommendedLevel: 5,
    entryFrom: 'sluice_cabinet',
    tileId: 'sluice_elite_nest_2',
    tile: { label: '水門の別巣', siteId: 'D1_SIDE_WISP', row: 5, x: 50, next: ['sluice_exit'] },
    encounter: {
      ...loadExampleQuest().encounter,
      id: 'NBO_ENCOUNTER_SLUICE_ELITE_2',
      siteId: 'D1_SIDE_WISP',
      speciesId: 'NRS_SLIME',
    },
  };
  const res4 = await validateQuestInput(dupEliteArea, { engine });
  assert.equal(res4.valid, false);
  assert.ok(res4.diagnostics.some(d => d.code === 'DUPLICATE_AREA_ELITE_HUNT'));
});

test('reward validation enforces growth budgets through engine verifyOpeningGrowthBudgets on repeat XP (999999 rejected), SIDEPATH completion XP, and matches REQUEST output shape', async () => {
  const engine = await loadEngine();
  const base = getBaselineFixtures(engine);

  // Overwriting battle victory reward is rejected
  const overwrite = { ...loadExampleQuest(), overrideBattleReward: true };
  const res1 = await validateQuestInput(overwrite, { engine, ...base });
  assert.equal(res1.valid, false);
  assert.ok(res1.diagnostics.some(d => d.code === 'DUPLICATE_COMPLETION_REWARD'));

  // SIDEPATH with SUPPLIES on both sidePathEvent and treasureEvent is rejected
  const dupSupply = makeValidSidepathQuest();
  dupSupply.sidePathEvent = { kind: 'SUPPLIES', label: '二重の補給' };
  const res2 = await validateQuestInput(dupSupply, { engine, ...base });
  assert.equal(res2.valid, false);
  assert.ok(res2.diagnostics.some(d => d.code === 'DUPLICATE_COMPLETION_REWARD' || d.code === 'INVALID_EVENT_KIND'));

  // REQUEST-kind battleReward with non-zero repeat XP is rejected
  const badGrowth = { ...loadExampleQuest(), battleReward: { kind: 'REQUEST', first: 100, repeat: 50 } };
  const res3 = await validateQuestInput(badGrowth, { engine, ...base });
  assert.equal(res3.valid, false);
  assert.ok(res3.diagnostics.some(d => d.code === 'GROWTH_BUDGET_VIOLATION'));

  // Fixture repeat XP set to 999999 MUST produce GROWTH_BUDGET_VIOLATION diagnostic (Fix #5)
  const hugeRepeat = { ...loadExampleQuest(), battleReward: { first: 150, repeat: 999999 } };
  const hugeRepeatRes = await validateQuestInput(hugeRepeat, { engine, ...base });
  assert.equal(hugeRepeatRes.valid, false);
  assert.ok(hugeRepeatRes.diagnostics.some(d => d.code === 'GROWTH_BUDGET_VIOLATION'));

  // SIDEPATH excessive completion XP must also fail area growth budget via engine verifyOpeningGrowthBudgets (Fix #5)
  const hugeSidepath = { ...makeValidSidepathQuest(), rewardXp: 900 };
  const hugeSideRes = await validateQuestInput(hugeSidepath, { engine, ...base });
  assert.equal(hugeSideRes.valid, false);
  assert.ok(hugeSideRes.diagnostics.some(d => d.code === 'GROWTH_BUDGET_VIOLATION' && d.message.includes('verifyOpeningGrowthBudgets')));

  // REQUEST-kind battleReward with repeat === 0 emits request(...) in growth rules output (Fix #5)
  const reqKindQuest = { ...loadExampleQuest(), battleReward: { kind: 'REQUEST', first: 150, repeat: 0, requestId: 'NBQ_GUARDHOUSE_ELITE_EXAMPLE_1' } };
  const reqKindRes = await validateQuestInput(reqKindQuest, { engine, ...base });
  assert.equal(reqKindRes.valid, true, formatDiagnostics(reqKindRes.diagnostics, reqKindRes.valid));
  const patchedGrowth = patchGrowthRulesTs(readFileSync(GROWTH_RULES_FILE, 'utf8'), reqKindQuest);
  assert.ok(patchedGrowth.includes('NBO_ENCOUNTER_GUARDHOUSE_ELITE_EXAMPLE: request("NBQ_GUARDHOUSE_ELITE_EXAMPLE_1", 150),'));
});

test('old-save compatibility rejects tile ID reuse and unincremented boardVersion, while auditing registered Q2/Q3 succeeds even after newer area boards exist', async () => {
  const engine = await loadEngine();
  const base = getBaselineFixtures(engine);

  const reusedTile = {
    ...loadExampleQuest(),
    tileId: 'guardhouse_front',
  };
  const res1 = await validateQuestInput(reusedTile, { engine, ...base });
  assert.equal(res1.valid, false);
  assert.ok(res1.diagnostics.some(d => d.code === 'TILE_ID_REUSED'));

  const sameVer = {
    ...loadExampleQuest(),
    boardVersion: 'NB-AREA-BOARD-1.0.0',
  };
  const res2 = await validateQuestInput(sameVer, { engine, ...base });
  assert.equal(res2.valid, false);
  assert.ok(res2.diagnostics.some(d => d.code === 'BOARD_VERSION_NOT_INCREMENTED'));

  // M8 Round 2: Auditing registered Q2 (Old Sluice V3) MUST NOT fail OLD_BOARD_MUTATED even when Old Sluice V4 exists
  const sluiceV3 = base.areaBoards.find(b => b.areaId === 'OLD_SLUICE' && b.boardVersion === 'NB-AREA-BOARD-3.0.0');
  const syntheticSluiceV4 = { ...structuredClone(sluiceV3), boardVersion: 'NB-AREA-BOARD-4.0.0' };
  const q2Res = await validateQuestInput(engine.necromanceSluiceEliteHuntRules, {
    engine,
    existingRequests: base.existingRequests,
    areaBoards: [...base.areaBoards, syntheticSluiceV4],
    allowExistingId: true,
    allowSameBoardVersion: true,
  });
  assert.equal(q2Res.valid, true, formatDiagnostics(q2Res.diagnostics, q2Res.valid));
});

test('buildMeasureConditions generates Q3 legs, Area C legs, intermediate QUEST_<ID> legs, and non-overlapping seeds even for seedCount > 96', async () => {
  const engine = await loadEngine();

  const q3Cond = buildMeasureConditions(engine.necromanceRoadEliteHuntRules, engine);
  assert.deepEqual(q3Cond.legs, [
    { area: 'A', rounds: 5 },
    { area: 'B', rounds: 1 },
    { area: 'A', rounds: 1 },
  ]);
  assert.deepEqual(q3Cond.fixedCondition.route.gears, ['budget-max', 'zero']);
  assert.deepEqual(q3Cond.fixedCondition.policies, ['skill', 'spam', 'reactive']);
  assert.deepEqual(q3Cond.fixedCondition.seeds, { start: 132, count: 96 });
  assert.deepEqual(q3Cond.newSeedsCondition.seeds, { start: 228, count: 96 });

  const exCond = buildMeasureConditions(loadExampleQuest(), engine);
  assert.deepEqual(exCond.legs, [
    { area: 'A', rounds: 5 },
    { area: 'B', rounds: 1 },
    { area: 'A', rounds: 1 },
    { area: 'B', rounds: 4 },
    { area: 'C', rounds: 4 },
  ]);
  assert.equal(exCond.fixedCondition.encounterId, 'NBO_ENCOUNTER_GUARDHOUSE_ELITE_EXAMPLE');
  assert.equal(exCond.fixedCondition.route.targetArea, 'C');

  // Seed count > 96 must NOT overlap fixed and new seed ranges (Fix #9)
  const bigSeeds = buildMeasureConditions(loadExampleQuest(), engine, { seedCount: 120 });
  assert.equal(bigSeeds.fixedCondition.seeds.start, 132);
  assert.equal(bigSeeds.fixedCondition.seeds.count, 120);
  assert.ok(bigSeeds.newSeedsCondition.seeds.start >= 132 + 120, 'new seeds must start after fixed seeds end');

  // Intermediate QUEST_<ID> chain (Q5 -> Q6) carries questStep for generic execution (Fix #8)
  // Also verify M8 Round 2: non-legacy intermediate quest WITHOUT minSortie gets rounds >= 2 (1 visit to record seenBoardMajor + 1 quest sortie)
  const q5NoMinSortie = {
    ...makeValidSidepathQuest(),
    requires: { previousRequest: 'NBQ_SLUICE_SIDEPATH_1' },
  };
  const q6 = {
    ...loadExampleQuest(),
    id: 'NBQ_GUARDHOUSE_ELITE_TEST_2',
    boardVersion: 'NB-AREA-BOARD-3.0.0',
    requires: { previousRequest: q5NoMinSortie.id },
  };
  const { legs: detailedLegs } = buildRouteLegsFromChain(q6, [...engine.openingBoardRequests, q5NoMinSortie], engine);
  const q5Leg = detailedLegs.find(l => l.questId === q5NoMinSortie.id);
  assert.ok(q5Leg && q5Leg.questGoal === `QUEST_${q5NoMinSortie.id}` && q5Leg.questStep?.id === q5NoMinSortie.id);
  assert.ok(q5Leg.rounds >= 2, `Expected >= 2 rounds for first-visit intermediate quest without minSortie, got ${q5Leg.rounds}`);
});

test('proposeInitialCombat derives baseline stats from CardinalFloorScaler without hardcoding', async () => {
  const engine = await loadEngine();
  const proposal = proposeInitialCombat(loadExampleQuest(), engine);
  assert.equal(proposal.hpBps, 10000);
  assert.equal(proposal.attackBps, 10000);
  assert.equal(proposal.firstAttackWindup, true);
  assert.ok(proposal.eliteBaseStats.maxHp > proposal.normalBaseStats.maxHp);
  assert.ok(proposal.eliteBaseStats.atk >= proposal.normalBaseStats.atk);
});

test('evaluateBandResult enforces both seed sets, full arrival reach (rejecting missing counts), zero ERROR/ABORT, 40-55% band, and spam <= skill; nextCandidateFromHistory uses both sets and stops cleanly on exhaustion', () => {
  const makeSummary = (skill, spam, reactive, zeroSkill = 0, requested = 96, reached = 96, extra = {}) => ({
    byGear: {
      'budget-max': {
        requested,
        reached,
        unreached: requested - reached,
        byPolicy: {
          skill: { winRate: skill, requested, reached, unreached: requested - reached, errors: 0, aborts: 0, ...(extra.skill ?? {}) },
          spam: { winRate: spam, requested, reached, unreached: requested - reached, errors: 0, aborts: 0, ...(extra.spam ?? {}) },
          reactive: { winRate: reactive, requested, reached, unreached: requested - reached, errors: 0, aborts: 0, ...(extra.reactive ?? {}) },
        },
      },
      zero: {
        requested,
        reached,
        unreached: requested - reached,
        byPolicy: {
          skill: { winRate: zeroSkill, requested, reached, unreached: requested - reached, errors: 0, aborts: 0, ...(extra.zeroSkill ?? {}) },
        },
      },
    },
  });

  // Pass when both sets in band, full reach, zero errors/aborts, and spam <= skill
  const pass = evaluateBandResult(makeSummary(0.4688, 0.35, 0.42, 0), makeSummary(0.5104, 0.40, 0.45, 0));
  assert.equal(pass.passed, true);
  assert.equal(pass.spamExceedsSkill, false);
  assert.equal(pass.fixedNoBattleErrors, true);
  assert.equal(pass.newNoBattleErrors, true);

  // Single seed set alone cannot pass overall adoption
  const singleOnly = evaluateBandResult(makeSummary(0.47, 0.35, 0.42, 0), null);
  assert.equal(singleOnly.fixedPassed, true);
  assert.equal(singleOnly.passed, false);

  // spam > skill MUST fail adoption (not merely warn) (Fix #9)
  const spamFail = evaluateBandResult(makeSummary(0.45, 0.50, 0.40, 0), makeSummary(0.48, 0.42, 0.40, 0));
  assert.equal(spamFail.passed, false);
  assert.equal(spamFail.spamExceedsSkill, true);

  // Incomplete arrival reach MUST fail adoption (Fix #9)
  const partialReach = evaluateBandResult(makeSummary(0.48, 0.35, 0.42, 0, 96, 80), makeSummary(0.48, 0.35, 0.42, 0, 96, 96));
  assert.equal(partialReach.passed, false);
  assert.equal(partialReach.fixedReachComplete, false);

  // M9 Round 2: Missing requested/reached counts MUST be treated as unreached (never pass!)
  const missingReach = {
    byGear: {
      'budget-max': {
        byPolicy: {
          skill: { winRate: 0.48 },
          spam: { winRate: 0.35 },
          reactive: { winRate: 0.90 },
        },
      },
    },
  };
  const missingReachRes = evaluateBandResult(missingReach, missingReach);
  assert.equal(missingReachRes.passed, false);
  assert.equal(missingReachRes.fixedReachComplete, false);
  assert.equal(missingReachRes.newReachComplete, false);

  // M9 Round 2: Even 100 reached + 45 wins + 55 ERROR (or 1 ABORT) MUST fail adoption!
  const withErrors = evaluateBandResult(
    makeSummary(0.45, 0.35, 0.90, 0, 100, 100, { skill: { wins: 45, defeats: 0, errors: 55, aborts: 0 } }),
    makeSummary(0.45, 0.35, 0.90, 0, 100, 100),
  );
  assert.equal(withErrors.passed, false);
  assert.equal(withErrors.fixedNoBattleErrors, false);

  const withAbort = evaluateBandResult(
    makeSummary(0.45, 0.35, 0.90, 0, 96, 96),
    makeSummary(0.45, 0.35, 0.90, 0, 96, 96, { reactive: { aborts: 1 } }),
  );
  assert.equal(withAbort.passed, false);
  assert.equal(withAbort.newNoBattleErrors, false);

  // Tuning direction considers new seeds when fixed is in band and new is below band (Fix #9)
  const historyNewTooHard = [{
    candidate: { hpBps: 50000, attackBps: 14000, firstAttackWindup: true },
    evaluation: evaluateBandResult(makeSummary(0.50, 0.40, 0.80), makeSummary(0.32, 0.25, 0.80)),
  }];
  const nextEasier = nextCandidateFromHistory(historyNewTooHard, new Set(['50000:14000']));
  assert.equal(nextEasier.exhausted, undefined);
  assert.ok(nextEasier.hpBps < 50000, 'Must ease boss when fixed is in band (50%) but new seeds are too hard (32%)');

  // Exhaustion at lower bound 1000:1000 terminates cleanly with reason instead of infinite loop (Fix #9)
  const historyAtFloor = [{
    candidate: { hpBps: 1000, attackBps: 1000, firstAttackWindup: true },
    evaluation: evaluateBandResult(makeSummary(0.10, 0.05, 0.20), makeSummary(0.10, 0.05, 0.20)),
  }];
  const exhausted = nextCandidateFromHistory(historyAtFloor, new Set(['1000:1000']));
  assert.equal(exhausted.exhausted, true);
  assert.ok(typeof exhausted.reason === 'string' && exhausted.reason.length > 0);
});

test('patchBoardRulesTs & patchAreaBoardRulesTs reproduce contract boards (including Old Sluice V3->V4 inherited tiles), escape newlines, and derive versions dynamically from registry', async () => {
  const engine = await loadEngine();
  const baseBoardRules = readFileSync(BOARD_RULES_FILE, 'utf8');
  const baseAreaBoardRules = readFileSync(AREA_BOARD_RULES_FILE, 'utf8');

  // Dynamically derive current chain tail & next Guardhouse versions so this test remains valid even when Q5/Q6/Q7 are integrated (H2)
  const tailId = getChainTailId(engine);
  const ghLatestMajor = parseMajor(getLatestBoardVersion(engine, 'OLD_TOWN_GUARDHOUSE'));
  const ghNext1 = `NB-AREA-BOARD-${ghLatestMajor + 1}.0.0`;
  const ghNext2 = `NB-AREA-BOARD-${ghLatestMajor + 2}.0.0`;
  const ghPrevRulesName = ghLatestMajor <= 1 ? 'necromanceOldTownGuardhouseAreaRules' : `necromanceOldTownGuardhouseAreaRulesV${ghLatestMajor}`;
  const ghRulesName1 = `necromanceOldTownGuardhouseAreaRulesV${ghLatestMajor + 1}`;
  const ghRulesName2 = `necromanceOldTownGuardhouseAreaRulesV${ghLatestMajor + 2}`;
  const ghBoardDef1 = `necromanceOldTownGuardhouseBoardDefinitionV${ghLatestMajor + 1}`;
  const ghBoardDef2 = `necromanceOldTownGuardhouseBoardDefinitionV${ghLatestMajor + 2}`;

  const q5 = {
    ...makeValidSidepathQuest(),
    id: 'NBQ_PATCH_SEQ_SIDE_1',
    boardVersion: ghNext1,
    requires: { previousRequest: tailId, minSortie: 2 },
    tileId: 'guardhouse_patch_side_1',
    tile: { ...makeValidSidepathQuest().tile, next: ['guardhouse_patch_cache_1'] },
    treasureTileId: 'guardhouse_patch_cache_1',
    brief: '一行目の説明。\n二行目の説明。',
  };
  const v5 = await validateQuestInput(q5, { engine });
  assert.equal(v5.valid, true, formatDiagnostics(v5.diagnostics, v5.valid));

  const boardAfterQ5 = patchBoardRulesTs(baseBoardRules, q5, v5, engine);
  const areaAfterQ5 = patchAreaBoardRulesTs(baseAreaBoardRules, q5);

  assert.ok(boardAfterQ5.includes('brief: "一行目の説明。\\n二行目の説明。"'));
  assert.ok(boardAfterQ5.includes(`export const ${ghRulesName1} = {`));
  assert.ok(boardAfterQ5.includes(`next: [...${ghPrevRulesName}.tiles.guardhouse_stone_bench.next, necromancePatchSeqSide1Rules.tileId]`));
  assert.ok(boardAfterQ5.includes('[necromancePatchSeqSide1Rules.tileId]: necromancePatchSeqSide1Rules.tile'));
  assert.ok(boardAfterQ5.includes('[necromancePatchSeqSide1Rules.treasureTileId]: necromancePatchSeqSide1Rules.treasureTile'));
  assert.ok(areaAfterQ5.includes(`export const ${ghBoardDef1}: AreaBoardDefinition = buildStandardAreaBoardDefinition(`));
  assert.equal(areaAfterQ5.split(`${ghBoardDef1},`).length - 1, 2);

  // Sequential second patch on top of first patch (use SIDEPATH so it never conflicts if an ELITE_HUNT is already integrated in Area C)
  const q6 = {
    ...makeValidSidepathQuest(),
    id: 'NBQ_PATCH_SEQ_SIDE_2',
    boardVersion: ghNext2,
    requires: { previousRequest: q5.id, minSortie: 3 },
    entryFrom: 'guardhouse_aid_box',
    tileId: 'guardhouse_patch_side_2',
    tile: { label: '詰所の奥横道', siteId: 'D1_SIDE_SHELL', row: 5, x: 52, next: ['guardhouse_patch_cache_2'] },
    treasureTileId: 'guardhouse_patch_cache_2',
    treasureTile: { label: '詰所の隠匿箱', siteId: 'D1_SIDE_SHELL', row: 6, x: 52, next: ['guardhouse_exit'] },
  };
  const v6 = await validateQuestInput(q6, {
    engine,
    existingRequests: [...engine.openingBoardRequests, q5],
    areaBoards: [...engine.getRegisteredAreaBoardDefinitions(), v5.candidateBoardInfo.board],
  });
  assert.equal(v6.valid, true, formatDiagnostics(v6.diagnostics, v6.valid));

  const boardAfterQ6 = patchBoardRulesTs(boardAfterQ5, q6, v6, engine);
  const areaAfterQ6 = patchAreaBoardRulesTs(areaAfterQ5, q6);

  assert.ok(boardAfterQ6.includes(`export const ${ghRulesName2} = {`));
  assert.ok(boardAfterQ6.includes(`next: [...${ghRulesName1}.tiles.guardhouse_aid_box.next, necromancePatchSeqSide2Rules.tileId]`));
  assert.ok(boardAfterQ6.includes('necromancePatchSeqSide1Rules,'));
  assert.ok(boardAfterQ6.includes('necromancePatchSeqSide2Rules,'));
  assert.ok(areaAfterQ6.includes(`export const ${ghBoardDef2}: AreaBoardDefinition = buildStandardAreaBoardDefinition(`));
  assert.equal(areaAfterQ6.split(`${ghBoardDef2},`).length - 1, 2);

  // H1 Round 2: Old Sluice V3 -> V4 generator MUST reproduce Q2 & Q4 tiles + entry edges from contract board!
  const base = getBaselineFixtures(engine);
  const sluiceV4Quest = {
    id: 'NBQ_SLUICE_V4_CONTRACT_TEST',
    areaId: 'OLD_SLUICE',
    boardVersion: 'NB-AREA-BOARD-4.0.0',
    kind: 'SIDEPATH',
    title: '旧水門跡の奥棚調査',
    recommendedLevel: 6,
    requires: { previousRequest: 'NBQ_SLUICE_SIDEPATH_1', minSortie: 4 },
    entryFrom: 'sluice_cabinet',
    tileId: 'sluice_v4_extra_side',
    tile: { label: '棚裏の排水口', siteId: 'D1_SIDE_WISP', row: 5, x: 60, next: ['sluice_v4_extra_cache'] },
    treasureTileId: 'sluice_v4_extra_cache',
    treasureTile: { label: '排水口の木箱', siteId: 'D1_SIDE_WISP', row: 6, x: 60, next: ['sluice_exit'] },
    supply: { item: 'REMNANT', quantity: 1 },
    sidePathEvent: { kind: 'QUIET', label: '棚の裏に古い排水口が続いている。' },
    treasureEvent: { kind: 'SUPPLIES', label: '排水口の木箱から研究残滓を回収した。' },
    rewardXp: 30,
    brief: '水路沿いの棚の裏に排水口があるらしい。',
    objectiveText: '棚裏の排水口から研究残滓を回収する。',
    completionText: '旧水門跡の排水口から研究残滓を回収した。',
  };
  const vSluice4 = await validateQuestInput(sluiceV4Quest, { engine, ...base });
  assert.equal(vSluice4.valid, true, formatDiagnostics(vSluice4.diagnostics, vSluice4.valid));
  const sluiceV4Patched = patchBoardRulesTs(baseBoardRules, sluiceV4Quest, vSluice4, engine);
  assert.ok(sluiceV4Patched.includes('export const necromanceOldSluiceAreaRulesV4 = {'));
  assert.ok(sluiceV4Patched.includes('sluice_elite_nest: necromanceSluiceEliteHuntRules.tile,'), 'Old Sluice V4 must inherit Q2 tile from V3 contract');
  assert.ok(sluiceV4Patched.includes('sluice_side_path: necromanceSluiceSidepathRules.tile,'), 'Old Sluice V4 must inherit Q4 sidepath tile from V3 contract');
  assert.ok(sluiceV4Patched.includes('sluice_side_treasure: necromanceSluiceSidepathRules.treasureTile,'), 'Old Sluice V4 must inherit Q4 treasure tile from V3 contract');
  assert.ok(sluiceV4Patched.includes('...necromanceOldSluiceAreaRulesV3.tiles.sluice_drain_walk.next, "sluice_elite_nest"'), 'Old Sluice V4 must inherit Q2 entry edge from V3 contract');
  assert.ok(sluiceV4Patched.includes('...necromanceOldSluiceAreaRulesV3.tiles.sluice_ditch.next, "sluice_side_path"'), 'Old Sluice V4 must inherit Q4 entry edge from V3 contract');
});

test('CLI create writes artifacts on valid input (registry-derived chain tail & board versions, Collapsed Road consistent board-diff), writes nothing on invalid input, and SIDEPATH --measure skips cleanly', async () => {
  const engine = await loadEngine();
  const tailId = getChainTailId(engine);
  const bellNextVer = getNextBoardVersion(engine, 'BELL_TOWER_RUINS');
  const roadNextVer = getNextBoardVersion(engine, 'COLLAPSED_ROAD');
  const ghNextVer = getNextBoardVersion(engine, 'OLD_TOWN_GUARDHOUSE');
  const bellHasElite = engine.openingBoardRequests.some(r => r.areaId === 'BELL_TOWER_RUINS' && 'kind' in r && r.kind === 'ELITE_HUNT');

  const tempDir = mkdtempSync(join(tmpdir(), 'nb-quest-cli-test-'));
  try {
    // Use Bell Tower ELITE_HUNT if Area D has no ELITE_HUNT yet, otherwise Collapsed Barracks ELITE_HUNT
    const validPath = join(tempDir, 'valid-elite.json');
    const validQuest = bellHasElite ? {
      id: 'NBQ_BARRACKS_ELITE_CLI_TEST_1',
      areaId: 'COLLAPSED_BARRACKS',
      boardVersion: getNextBoardVersion(engine, 'COLLAPSED_BARRACKS'),
      kind: 'ELITE_HUNT',
      title: '兵舎の強敵討伐テスト',
      recommendedLevel: 8,
      requires: { previousRequest: tailId, minSortie: 2 },
      entryFrom: 'barracks_med',
      tileId: 'barracks_elite_cli_tile',
      tile: { label: '兵舎の奥詰所', siteId: 'D1_SIDE_SHELL', row: 5, x: 40, next: ['barracks_exit'] },
      encounter: {
        id: 'NBO_ENCOUNTER_BARRACKS_ELITE_CLI_TEST',
        label: '兵舎の重装骸骨',
        level: 5,
        siteId: 'D1_SIDE_SHELL',
        speciesId: 'NRS_SKELETON',
        rank: 'ELITE',
        origin: 'ECOLOGICAL_MONSTER',
        eventId: null,
        once: false,
        requires: ['NBO_FIRST_LOOP_RETURNED'],
        objective: 'DEFEAT',
        hazard: 'NONE',
      },
      combat: { hpBps: 40000, attackBps: 14000, firstAttackWindup: true },
      battleReward: { first: 100, repeat: 60 },
      rewardXp: 50,
      brief: '薬箱の奥に強敵が潜んでいる。',
      objectiveText: '兵舎の奥詰所にいる強敵を倒す。',
      completionText: '兵舎の奥詰所に潜んでいた強敵を討伐した。',
    } : {
      id: 'NBQ_BELL_TOWER_ELITE_TEST_1',
      areaId: 'BELL_TOWER_RUINS',
      boardVersion: bellNextVer,
      kind: 'ELITE_HUNT',
      title: '鐘楼跡の強敵討伐テスト',
      recommendedLevel: 7,
      requires: { previousRequest: tailId, minSortie: 2 },
      entryFrom: 'c_front_store',
      tileId: 'bell_elite_test_tile',
      tile: { label: '鐘楼の隠し回廊', siteId: 'D1_SIDE_WISP', row: 8, x: 18, next: ['c_exit'] },
      encounter: {
        id: 'NBO_ENCOUNTER_BELL_ELITE_TEST',
        label: '鐘楼の重装騎士',
        level: 4,
        siteId: 'D1_SIDE_WISP',
        speciesId: 'NRS_ARMOR',
        rank: 'ELITE',
        origin: 'ECOLOGICAL_MONSTER',
        eventId: null,
        once: false,
        requires: ['NBO_FIRST_LOOP_RETURNED'],
        objective: 'DEFEAT',
        hazard: 'NONE',
      },
      combat: { hpBps: 40000, attackBps: 14000, firstAttackWindup: true },
      battleReward: { first: 80, repeat: 40 },
      rewardXp: 40,
      brief: '表の物置の先に強敵が潜んでいる。',
      objectiveText: '鐘楼の隠し回廊にいる強敵を倒す。',
      completionText: '鐘楼跡に潜んでいた強敵を討伐した。',
    };
    writeFileSync(validPath, JSON.stringify(validQuest));

    const outDir = join(tempDir, 'out-valid');
    const okRes = spawnSync(process.execPath, [CLI_PATH, validPath, '--output-dir', outDir, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.equal(okRes.status, 0, okRes.stderr || okRes.stdout);
    const parsed = JSON.parse(okRes.stdout);
    assert.equal(parsed.valid, true);
    assert.equal(parsed.questId, validQuest.id);
    assert.equal(parsed.manifest.boardProfile, bellHasElite ? 'STANDARD_AREA' : 'MIDBOSS_AREA');
    assert.ok(existsSync(join(outDir, 'quest.json')));
    assert.ok(existsSync(join(outDir, 'request-rule.ts')));
    assert.ok(existsSync(join(outDir, 'board-diff.ts')));
    assert.ok(existsSync(join(outDir, 'growth-reward.ts')));
    assert.ok(existsSync(join(outDir, 'measure-condition.json')));
    assert.ok(existsSync(join(outDir, 'compatibility-checklist.md')));

    // Verify Collapsed Road board-diff matches actual integration code (buildCollapsedRoadBoardDefinition, no unused openingBoardTilesV<N>) (H1 Round 2)
    const roadPath = join(tempDir, 'road-side.json');
    const roadOutDir = join(tempDir, 'out-road');
    writeFileSync(roadPath, JSON.stringify({
      id: 'NBQ_ROAD_SIDEPATH_TEST_2',
      areaId: 'COLLAPSED_ROAD',
      boardVersion: roadNextVer,
      kind: 'SIDEPATH',
      title: '崩落街道の脇道テスト',
      recommendedLevel: 3,
      requires: { previousRequest: tailId, minSortie: 4 },
      entryFrom: 'canal',
      tileId: 'road_extra_side_test',
      tile: { label: '崩れた水路脇道', siteId: 'D1_SIDE_WISP', row: 4, x: 64, next: ['road_extra_cache_test'] },
      treasureTileId: 'road_extra_cache_test',
      treasureTile: { label: '水路脇の薬箱', siteId: 'D1_SIDE_WISP', row: 5, x: 64, next: ['exit'] },
      supply: { item: 'MEDICINE', quantity: 1 },
      sidePathEvent: { kind: 'QUIET', label: '崩れた水路の脇に小さな抜け道がある。' },
      treasureEvent: { kind: 'SUPPLIES', label: '抜け道の奥で携行薬を見つけた。' },
      rewardXp: 30,
      brief: '水路脇に新しい横道が見つかったらしい。',
      objectiveText: '水路脇の横道から薬箱を回収する。',
      completionText: '水路脇の横道から携行薬を回収した。',
    }));
    const roadRes = spawnSync(process.execPath, [CLI_PATH, roadPath, '--output-dir', roadOutDir, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.equal(roadRes.status, 0, roadRes.stderr || roadRes.stdout);
    const roadBoardDiff = readFileSync(join(roadOutDir, 'board-diff.ts'), 'utf8');
    assert.ok(roadBoardDiff.includes('buildCollapsedRoadBoardDefinition('));
    assert.ok(roadBoardDiff.includes('[necromanceRoadSidepathTest2Rules.tileId]: necromanceRoadSidepathTest2Rules.tile,'));
    assert.ok(!roadBoardDiff.includes('export const openingBoardTilesV'));

    // Invalid create writes nothing
    const badPath = join(tempDir, 'bad-quest.json');
    const badOutDir = join(tempDir, 'out-bad');
    writeFileSync(badPath, JSON.stringify({ ...loadExampleQuest(), id: 'INVALID' }));
    const badRes = spawnSync(process.execPath, [CLI_PATH, badPath, '--output-dir', badOutDir, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.notEqual(badRes.status, 0);
    assert.equal(existsSync(badOutDir), false);
    const badJson = JSON.parse(badRes.stdout);
    assert.equal(badJson.valid, false);
    assert.ok(badJson.diagnostics.some(d => d.code === 'INVALID_REQUEST_ID'));

    // SIDEPATH --measure skips cleanly (§5.6)
    const sidePath = join(tempDir, 'sidepath.json');
    writeFileSync(sidePath, JSON.stringify({
      ...makeValidSidepathQuest(),
      boardVersion: ghNextVer,
      requires: { previousRequest: tailId, minSortie: 2 },
    }));
    const measureSide = spawnSync(process.execPath, [CLI_PATH, '--measure', sidePath, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.equal(measureSide.status, 0, measureSide.stderr);
    const sideJson = JSON.parse(measureSide.stdout);
    assert.equal(sideJson.skipped, true);

    // Existing registered Q2 audit by ID succeeds without duplicate-ID rejection (Fix #8)
    const auditQ2 = spawnSync(process.execPath, [CLI_PATH, '--audit', 'NBQ_SLUICE_ELITE_HUNT_1', '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.equal(auditQ2.status, 0, auditQ2.stderr || auditQ2.stdout);
    assert.equal(JSON.parse(auditQ2.stdout).valid, true);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});


test('definition quest measurement conditions select an edition that exposes the Foundry', async () => {
  const engine = await loadEngine();
  const quest = {
    id: 'NBQ_UF02_ELITE_PROTO_TEST',
    kind: 'ELITE_HUNT',
    areaId: 'UNCOOLING_FOUNDRY_AREA_02',
    encounter: { id: 'ENC_UF02_PROTO_TEST' },
    requires: {},
  };
  const { fixedCondition, newSeedsCondition } = buildMeasureConditions(quest, engine);
  assert.ok(engine.enabledDefinitionAreaIdsForVersion(fixedCondition.ruleset).has(quest.areaId));
  assert.equal(newSeedsCondition.ruleset, fixedCondition.ruleset);
});

test('definition-area metadata, Q8 zero-diff regeneration, validation, standard-state measure conditions, and dry-run integration', async () => {
  const engine = await loadEngine();

  // 1. Metadata from region registry (King's Capital legacy preserved)
  const rtr01 = getAreaMetadata('RTR_MILITARY_ROAD_ENTRANCE', engine);
  assert.equal(rtr01.isDefinitionArea, true);
  assert.equal(rtr01.defaultProfile, 'STANDARD_AREA');
  assert.equal(rtr01.regionDir, 'rusted-triumphal-road');
  assert.equal(getAreaMetadata('RTR_SIEGE_ENGINE_HILL', engine).defaultProfile, 'MIDBOSS_AREA');
  assert.equal(getAreaMetadata('RTR_TRIUMPHAL_GATE', engine).defaultProfile, 'REGION_BOSS_AREA');
  assert.equal(isDefinitionAreaId('COLLAPSED_ROAD', engine), false);
  assert.equal(isDefinitionAreaId('RTR_MILITARY_ROAD_ENTRANCE', engine), true);

  // 2. Q8 audit & zero-diff CLI regeneration
  const q8Path = resolve(REPO_ROOT, 'packages/cardinal-engine/src/execution/regions/rusted-triumphal-road/quests/q08-blank-return-date.json');
  const q8Raw = readFileSync(q8Path, 'utf8');
  const q8Obj = JSON.parse(q8Raw);
  const q8Audit = await validateQuestInput(q8Obj, { engine, allowExistingId: true, allowSameBoardVersion: true });
  assert.equal(q8Audit.valid, true, JSON.stringify(q8Audit.diagnostics));
  assert.equal(JSON.stringify(serializeDefinitionQuestJson(q8Obj), null, 2) + '\n', q8Raw);

  // 3. Prototype definition-area ELITE_HUNT validation & rejection cases
  const area02 = engine.getRegisteredRegionArea('RTR_TRIUMPHAL_GATE').area;
  const nonTerminal = area02.tiles.find(t => t.role !== 'ENTRY' && t.role !== 'EXIT' && t.role !== 'BOSS');
  const exitTile = area02.tiles.find(t => t.role === 'EXIT');
  const ecoSpecies = area02.encounters.find(e => e.speciesId)?.speciesId ?? 'RUT_HOUND';
  const protoQ9 = {
    id: 'NBQ_RTR07_ELITE_PROTO_TEST',
    kind: 'ELITE_HUNT',
    title: '試作精鋭討伐',
    areaId: area02.areaId,
    areaBoardVersion: area02.boardVersion,
    recommendedLevel: engine.getRegisteredRegionArea(area02.areaId).skeleton.entryLevel,
    requires: { afterAreaClear: area02.areaId, minSortie: 2 },
    entryFrom: nonTerminal.id,
    tileId: 'rtr07_proto_elite_tile',
    tile: {
      label: '試作精鋭の巣',
      siteId: nonTerminal.siteId,
      row: nonTerminal.row + 1,
      x: 10,
      next: [exitTile.id],
    },
    encounter: {
      id: 'NB_ENC_RTR07_PROTO_ELITE_TEST',
      label: '試作の錆びた精鋭',
      level: engine.getRegisteredRegionArea(area02.areaId).skeleton.entryLevel,
      siteId: nonTerminal.siteId,
      speciesId: ecoSpecies,
      rank: 'ELITE',
      origin: 'ECOLOGICAL_MONSTER',
      eventId: null,
      once: false,
      requires: ['RTR_AREA_07_CLEARED'],
      objective: 'DEFEAT',
      hazard: 'NONE',
      combat: { hpBps: 10000, attackBps: 10000, firstAttackWindup: true },
    },
    battleReward: { first: 140, repeat: 95 },
    rewardXp: 80,
    brief: '補給庫跡の奥に潜む精鋭個体を討伐する。',
    objectiveText: '試作精鋭の巣へ向かい、精鋭個体を撃破する。',
    completionText: '精鋭個体の討伐を確認した。',
  };

  const validRes = await validateQuestInput(protoQ9, { engine });
  assert.equal(validRes.valid, true, JSON.stringify(validRes.diagnostics));
  assert.equal(validRes.boardProfile, 'REGION_BOSS_AREA');
  assert.ok(validRes.enemyPreview && validRes.enemyPreview.maxHp > 0);

  // Reject missing battleReward
  const noReward = structuredClone(protoQ9);
  delete noReward.battleReward;
  const noRewardRes = await validateQuestInput(noReward, { engine });
  assert.equal(noRewardRes.valid, false);
  assert.ok(noRewardRes.diagnostics.some(d => d.code === 'MISSING_REQUIRED_FIELD' && d.target === 'battleReward'));

  // Reject tile ID collision with base area
  const collide = structuredClone(protoQ9);
  collide.tileId = nonTerminal.id;
  const collideRes = await validateQuestInput(collide, { engine });
  assert.equal(collideRes.valid, false);
  assert.ok(collideRes.diagnostics.some(d => d.code === 'TILE_ID_REUSED'));

  // Reject areaBoardVersion mismatch
  const badVer = structuredClone(protoQ9);
  badVer.areaBoardVersion = 'NB-AREA-BOARD-RTR07-9.0.0';
  const badVerRes = await validateQuestInput(badVer, { engine });
  assert.equal(badVerRes.valid, false);
  assert.ok(badVerRes.diagnostics.some(d => d.code === 'BOARD_VERSION_MISMATCH'));

  // 4. Standard-state measure conditions (route.mode = 'standard', no ELITE_REQUEST_SPECS)
  const cond = buildMeasureConditions(protoQ9, engine);
  assert.equal(cond.mode, 'standard');
  assert.equal(cond.fixedCondition.route.mode, 'standard');
  assert.equal(cond.fixedCondition.route.targetArea, area02.areaId);
  assert.equal(cond.fixedCondition.ruleset, 'rtr-quests-full');
  assert.equal(cond.newSeedsCondition.route.mode, 'standard');

  // 5. Patch helpers for regions/index.ts & provenance registry
  const regionsIdx = readFileSync(resolve(REPO_ROOT, 'packages/cardinal-engine/src/execution/regions/index.ts'), 'utf8');
  const patchedIdx = patchRegionsIndexTs(regionsIdx, {
    regionDir: 'rusted-triumphal-road',
    questFileName: 'q14-proto-test.json',
    importVarName: 'rtrQ14Json',
  });
  assert.ok(patchedIdx.includes("import rtrQ14Json from './rusted-triumphal-road/quests/q14-proto-test.json' with { type: 'json' };"));
  assert.ok(patchedIdx.includes('rtrQ14Json]'));

  const provRaw = readFileSync(resolve(REPO_ROOT, 'docs/specs/necromance_provenance_registry.json'), 'utf8');
  const questRel = 'packages/cardinal-engine/src/execution/regions/rusted-triumphal-road/quests/q14-proto-test.json';
  const patchedProv = patchProvenanceRegistryJson(provRaw, questRel);
  assert.ok(patchedProv.includes(questRel));

  // 6. Dry-run integration targets quests/*.json + regions/index.ts + provenance registry
  const tmpDir = mkdtempSync(join(tmpdir(), 'rtr-quest-cli-test-'));
  try {
    const tmpQuestPath = join(tmpDir, 'proto-q9.json');
    writeFileSync(tmpQuestPath, JSON.stringify(protoQ9, null, 2) + '\n');
    const dryRun = spawnSync(process.execPath, [CLI_PATH, '--integrate', tmpQuestPath, '--dry-run', '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.equal(dryRun.status, 0, dryRun.stderr || dryRun.stdout);
    const dryJson = JSON.parse(dryRun.stdout);
    assert.equal(dryJson.valid, true);
    assert.equal(dryJson.dryRun, true);
    assert.ok(dryJson.targetFiles.some(f => f.startsWith('packages/cardinal-engine/src/execution/regions/rusted-triumphal-road/quests/')));
    assert.ok(dryJson.targetFiles.includes('packages/cardinal-engine/src/execution/regions/index.ts'));
    assert.ok(dryJson.targetFiles.includes('docs/specs/necromance_provenance_registry.json'));
    assert.ok(!dryJson.targetFiles.some(f => f.includes('NecromanceOpeningBoardRules.ts')));
    // Definition registration alone does not enable the quest: the result
    // must say so explicitly instead of implying it is playable.
    assert.equal(dryJson.activation.activation, 'PENDING_VERSION_SET');
    assert.equal(dryJson.activation.enabledInLatestVersion, false);
    assert.equal(dryJson.activation.inLatestSnapshot, false);
    assert.equal(dryJson.activation.targetVersion, engine.NECROMANCE_LATEST_EXECUTION_VERSION);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
