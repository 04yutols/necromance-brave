import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION,
  NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NecromanceExecutionRules,
  NecromanceRules,
  areaBoardValidationProfileForKind,
  buildDefinitionRegionsSnapshot,
  buildRegisteredRegionEntry,
  campaignCycleVersionFor,
  canUpgradeNecromanceCampaign,
  funeralPressureBps,
  getRegisteredDefinitionEncounter,
  necromanceLearnedAbilitiesForLevel,
  enabledDefinitionAreaIdsForVersion,
  enabledDefinitionQuestIdsForVersion,
  getRegisteredDefinitionRegionsSnapshot,
  type AreaDefinition,
  getRegisteredRegion,
  getRegisteredRegionArea,
  normalizeDefinitionAreaClueId,
  getRegisteredRegionQuests,
  getRegisteredQuest,
  getRegisteredQuestByTile,
  grantNecromanceGrowthWithMinCap,
  hasNecromanceBattleRedesignStage2,
  hasNecromanceEquipmentStage2,
  hasNecromanceEquipmentSystem,
  hasNecromanceRtrQuests,
  hasNecromanceRtrQuestsFull,
  hasNecromanceRustedTriumphalRoadArea01Tuning,
  hasNecromanceRustedTriumphalRoadAreas0204,
  hasNecromanceRustedTriumphalRoadStage1,
  isDefinitionAreaEnabledForVersion,
  isDefinitionQuestEnabledForVersion,
  openingBalanceBattleRedesignStage2Definition,
  openingBalanceRustedTriumphalRoadArea01TuningDefinition,
  openingBalanceRustedTriumphalRoadFullRegionDefinition,
  openingBalanceRustedTriumphalRoadStage1Definition,
  openingBalanceRtrQuestsDefinition,
  openingBalanceRtrQuestsFullDefinition,
  RTR_QUESTS_FULL_IDS,
  RTR_QUESTS_STAGE1_IDS,
  openingGrowthDefinition,
  openingGrowthRegionEfDefinition,
  openingGrowthRegionGDefinition,
  overlayQuestTilesOnAreaBoard,
  resolveOpeningGrowthReward,
  toAreaBoardDefinition,
  validateAreaDefinitionShape,
  validateNecromanceAreaBoard,
  validateRegionDefinitionShape,
  verifyDefinitionRegionGrowthBudgets,
  verifyOpeningGrowthBudgets,
} from '../index.js';

test('rusted triumphal road region definition and area 01 validate cleanly', () => {
  const entry = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD');
  assert.ok(entry);
  assert.equal(entry.region.label, '錆びた凱旋路');
  assert.equal(entry.region.depth, 1);
  assert.equal(entry.region.definitionVersion, 'NB-REGION-RTR-1.0.0');
  assert.equal(entry.region.unlock.requiresRegionClear, 'NR_FALLEN_CAPITAL');
  assert.equal(entry.region.clearAreaId, 'RTR_TRIUMPHAL_GATE');
  assert.deepEqual(entry.region.levelBand, { entryLevel: 8, levelCap: 15 });
  assert.equal(entry.region.areas.length, 7);
  assert.deepEqual(entry.implementedAreaIds, [
    'RTR_MILITARY_ROAD_ENTRANCE',
    'RTR_SUPPLY_DEPOT_RUINS',
    'RTR_RUSTED_TRAINING_GROUND',
    'RTR_SIEGE_ENGINE_HILL',
    'RTR_BANNER_AVENUE',
    'RTR_TRIUMPHAL_GATE_FORECOURT',
    'RTR_TRIUMPHAL_GATE',
  ]);

  const regionCheck = validateRegionDefinitionShape(entry.region);
  assert.equal(regionCheck.valid, true, regionCheck.errors.join('; '));

  const area01 = getRegisteredRegionArea('RTR_MILITARY_ROAD_ENTRANCE');
  assert.ok(area01);
  assert.equal(area01.area.boardVersion, 'NB-AREA-BOARD-RTR01-1.0.0');
  assert.equal(area01.area.boss.name, '軍旗なき門衛');
  assert.equal(area01.area.boss.speciesId, 'NRS_ARMOR');
  assert.equal('hpBps' in (area01.area.boss as unknown as Record<string, unknown>), false);

  const areaCheck = validateAreaDefinitionShape(
    area01.area,
    entry.region,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  );
  assert.equal(areaCheck.valid, true, areaCheck.errors.join('; '));

  const boardReport = validateNecromanceAreaBoard(
    toAreaBoardDefinition(entry.region, area01.area),
    areaBoardValidationProfileForKind(area01.skeleton.kind),
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  );
  assert.equal(boardReport.valid, true, boardReport.diagnostics.map(d => d.message).join('; '));
  assert.ok(boardReport.counts.explorationTiles >= 10 && boardReport.counts.explorationTiles <= 14);
  assert.ok(boardReport.distinctBranchCount >= 2);
  assert.equal(boardReport.mandatoryBattlesBeforeBoss.bypassable, false);
});

test('rusted triumphal road stage 1 version set, capabilities, balance 1.8.0, and version chains', () => {
  const newVersions = [
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  ] as const;

  assert.equal(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'NB-SUPPLY-CONTACT-1.22.0');
  assert.equal(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'NB-CAMPAIGN-ENTRY-1.26.0');
  assert.equal(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'NB-EQUIPMENT-1.15.0');
  assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.version, 'NB-OPENING-BALANCE-1.8.0');
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.150.0');

  for (const v of newVersions) {
    assert.equal(hasNecromanceRustedTriumphalRoadStage1(v), true, v);
    assert.equal(hasNecromanceBattleRedesignStage2(v), true, v);
    assert.equal(hasNecromanceEquipmentStage2(v), true, v);
    const caps = NECROMANCE_EXECUTION_REGISTRY[v] as readonly string[];
    assert.ok(caps.includes('RUSTED_TRIUMPHAL_ROAD_REGION'), `${v} missing RUSTED_TRIUMPHAL_ROAD_REGION`);
    assert.ok(caps.includes('UNDEAD_DEPLOYMENT_SLOT_2'), `${v} missing UNDEAD_DEPLOYMENT_SLOT_2`);
  }

  // Old stage 2 versions do NOT have the new capabilities or predicates
  for (const oldV of [
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
    NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
    NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  ] as const) {
    assert.equal(hasNecromanceRustedTriumphalRoadStage1(oldV), false, oldV);
    const caps = NECROMANCE_EXECUTION_REGISTRY[oldV] as readonly string[];
    assert.equal(caps.includes('RUSTED_TRIUMPHAL_ROAD_REGION'), false);
    assert.equal(caps.includes('UNDEAD_DEPLOYMENT_SLOT_2'), false);
  }

  // Distinct digests between 1.7.0 and 1.8.0 lineages
  assert.notEqual(
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION).rulesDigest,
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION).rulesDigest,
  );
  assert.notEqual(
    NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION).rulesDigest,
    NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION).rulesDigest,
  );

  // Balance 1.8.0 preserves all 1.7.0 boss multipliers verbatim
  for (const [id, val] of Object.entries(openingBalanceBattleRedesignStage2Definition.bossHpBps)) {
    assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.bossHpBps[id], val, `bossHpBps.${id}`);
  }
  for (const [id, val] of Object.entries(openingBalanceBattleRedesignStage2Definition.bossAttackBps)) {
    assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.bossAttackBps[id], val, `bossAttackBps.${id}`);
  }
  for (const [id, val] of Object.entries(openingBalanceBattleRedesignStage2Definition.bossDefBps)) {
    assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.bossDefBps[id], val, `bossDefBps.${id}`);
  }
  assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.levelCap, 15);
  assert.deepEqual(openingBalanceRustedTriumphalRoadStage1Definition.deployment.unlocks, [
    { slots: 2, afterAreaClear: 'RTR_MILITARY_ROAD_ENTRANCE' },
  ]);

  // Campaign upgrade & cycle chains
  assert.equal(hasNecromanceEquipmentSystem(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION), true);
  assert.equal(campaignCycleVersionFor(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION), NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION);
  assert.equal(campaignCycleVersionFor(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION), NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION), false);
});

test('area 01 boss tuning version set, balance 1.9.0 measured values, stage 1 values preserved', () => {
  assert.equal(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, 'NB-SUPPLY-CONTACT-1.23.0');
  assert.equal(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, 'NB-CAMPAIGN-ENTRY-1.27.0');
  assert.equal(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, 'NB-EQUIPMENT-1.16.0');
  assert.equal(openingBalanceRustedTriumphalRoadArea01TuningDefinition.version, 'NB-OPENING-BALANCE-1.9.0');

  // Measured candidate values (skill policy 56.6%, pass band 40-75%)
  assert.equal(openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossHpBps.ENC_RTR01_BOSS, 121000);
  assert.equal(openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossAttackBps.ENC_RTR01_BOSS, 21000);
  assert.equal(openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossDefBps.ENC_RTR01_BOSS, 49000);
  // Stage 1 provisional values stay untouched for existing saves
  assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.bossHpBps.ENC_RTR01_BOSS, 52000);
  assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.bossAttackBps.ENC_RTR01_BOSS, 12800);
  assert.equal(openingBalanceRustedTriumphalRoadStage1Definition.bossDefBps.ENC_RTR01_BOSS, 10500);
  // Everything else carries over from balance 1.8.0
  assert.equal(openingBalanceRustedTriumphalRoadArea01TuningDefinition.levelCap, 15);
  for (const [id, val] of Object.entries(openingBalanceRustedTriumphalRoadStage1Definition.bossHpBps)) {
    if (id === 'ENC_RTR01_BOSS') continue;
    assert.equal(openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossHpBps[id], val, `bossHpBps.${id}`);
  }

  for (const v of [
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  ] as const) {
    assert.equal(hasNecromanceRustedTriumphalRoadArea01Tuning(v), true, v);
    assert.equal(hasNecromanceRustedTriumphalRoadStage1(v), true, v);
    const caps = NECROMANCE_EXECUTION_REGISTRY[v] as readonly string[];
    assert.ok(caps.includes('RUSTED_TRIUMPHAL_ROAD_REGION'), `${v} missing RUSTED_TRIUMPHAL_ROAD_REGION`);
    assert.ok(caps.includes('UNDEAD_DEPLOYMENT_SLOT_2'), `${v} missing UNDEAD_DEPLOYMENT_SLOT_2`);
    assert.ok(caps.includes('RTR_AREA01_BOSS_TUNING'), `${v} missing RTR_AREA01_BOSS_TUNING`);
  }
  for (const v of [
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  ] as const) {
    assert.equal(hasNecromanceRustedTriumphalRoadArea01Tuning(v), false, v);
    const caps = NECROMANCE_EXECUTION_REGISTRY[v] as readonly string[];
    assert.equal(caps.includes('RTR_AREA01_BOSS_TUNING'), false, v);
  }

  // Distinct digests between 1.8.0 and 1.9.0 lineages
  assert.notEqual(
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION).rulesDigest,
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION).rulesDigest,
  );

  // Campaign upgrade chain stage 1 -> area 01 tuning
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION), false);
  assert.equal(campaignCycleVersionFor(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION), NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);
});

test('growth resolution preserves legacy areas and resolves area 01 rewards and budgets', () => {
  // Existing opening growth budgets remain green and unchanged
  assert.equal(verifyOpeningGrowthBudgets(openingGrowthDefinition).length, 4);
  assert.equal(verifyOpeningGrowthBudgets(openingGrowthRegionEfDefinition).length, 6);
  assert.equal(verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition).length, 6);
  assert.equal(resolveOpeningGrowthReward('NBO_ENCOUNTER_FIRST', false), 100);
  assert.equal(resolveOpeningGrowthReward('ENC_EXECUTION_HALL_BOSS', false), 200);
  assert.equal(resolveOpeningGrowthReward('ENC_EXECUTION_HALL_BOSS', true), 120);

  // New area 01 encounters resolve
  assert.equal(resolveOpeningGrowthReward('ENC_RTR01_WOLF', false), 80);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR01_WOLF', true), 80);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR01_SKELETON', false), 65);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR01_ARMOR', false), 65);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR01_BOSS', false), 140);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR01_BOSS', true), 100);

  // Region growth budgets verify cleanly
  const entry = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!;
  const rows = verifyDefinitionRegionGrowthBudgets(entry.region, entry.areasById);
  assert.equal(rows.length, 7);
  assert.equal(rows[0].areaId, 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(rows[0].implemented, true);
  assert.equal(rows[0].budget, 800);
  assert.deepEqual(rows.slice(0, 4).map(r => [r.areaId, r.implemented, r.budget]), [
    ['RTR_MILITARY_ROAD_ENTRANCE', true, 800],
    ['RTR_SUPPLY_DEPOT_RUINS', true, 900],
    ['RTR_RUSTED_TRAINING_GROUND', true, 1000],
    ['RTR_SIEGE_ENGINE_HILL', true, 1100],
  ]);
  assert.deepEqual(rows.slice(4).map(r => [r.areaId, r.implemented, r.budget]), [
    ['RTR_BANNER_AVENUE', true, 1200],
    ['RTR_TRIUMPHAL_GATE_FORECOURT', true, 1300],
    ['RTR_TRIUMPHAL_GATE', true, 1400],
  ]);

  // Level cap raising acts as a floor over depth formula, never lowering depth 2+ caps
  const capped10 = grantNecromanceGrowthWithMinCap({ level: 10, xp: 0 }, 5000, 1);
  assert.equal(capped10.cap, 10);
  assert.equal(capped10.growth.level, 10);

  const capped15 = grantNecromanceGrowthWithMinCap({ level: 10, xp: 0 }, 10000, 1, 15);
  assert.equal(capped15.cap, 15);
  assert.equal(capped15.growth.level, 15);
  assert.equal(capped15.growth.xp, 0);

  const depth2Wins = grantNecromanceGrowthWithMinCap({ level: 15, xp: 0 }, 20000, 2, 15);
  assert.equal(depth2Wins.cap, 20);
  assert.equal(depth2Wins.growth.level, 20);
});

test('areas 02-04 definitions and boards pass shape, profile, and text checks', () => {
  const entry = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!;
  const specs = [
    {
      areaId: 'RTR_SUPPLY_DEPOT_RUINS',
      boardVersion: 'NB-AREA-BOARD-RTR02-1.0.0',
      profile: 'STANDARD_AREA',
      bossName: '糧秣を呑む粘体',
      bossSpecies: 'NRS_SLIME',
      clues: 2,
      hasGuard: false,
    },
    {
      areaId: 'RTR_RUSTED_TRAINING_GROUND',
      boardVersion: 'NB-AREA-BOARD-RTR03-1.0.0',
      profile: 'STANDARD_AREA',
      bossName: '号令なき教練長',
      bossSpecies: 'NRS_SKELETON',
      clues: 2,
      hasGuard: false,
    },
    {
      areaId: 'RTR_SIEGE_ENGINE_HILL',
      boardVersion: 'NB-AREA-BOARD-RTR04-1.0.0',
      profile: 'MIDBOSS_AREA',
      bossName: '帰還を待つ工兵長',
      bossSpecies: 'NRS_SKELETON',
      clues: 3,
      hasGuard: true,
    },
  ] as const;

  for (const spec of specs) {
    const found = getRegisteredRegionArea(spec.areaId);
    assert.ok(found, spec.areaId);
    assert.equal(found.area.boardVersion, spec.boardVersion);
    assert.equal(found.area.boss.name, spec.bossName);
    assert.equal(found.area.boss.speciesId, spec.bossSpecies);
    assert.equal(found.area.requiredClues, spec.clues);
    assert.equal(Boolean(found.area.boss.pattern?.hasGuard), spec.hasGuard);
    assert.equal('hpBps' in (found.area.boss as unknown as Record<string, unknown>), false);

    const shape = validateAreaDefinitionShape(
      found.area,
      entry.region,
      NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    );
    assert.equal(shape.valid, true, `${spec.areaId}: ${shape.errors.join('; ')}`);
    assert.equal(areaBoardValidationProfileForKind(found.skeleton.kind), spec.profile);

    const report = validateNecromanceAreaBoard(
      toAreaBoardDefinition(entry.region, found.area),
      spec.profile,
      NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    );
    assert.equal(report.valid, true, `${spec.areaId}: ${report.diagnostics.map(d => d.message).join('; ')}`);
    assert.equal(report.mandatoryBattlesBeforeBoss.bypassable, false);
  }
});

test('registered regions with no enabled areas do not change versioned snapshots', () => {
  const existing = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!;
  const areaId = 'UNRELEASED_AREA';
  const area = { ...existing.areasById[existing.implementedAreaIds[0]], areaId };
  const candidate = {
    ...existing,
    region: { ...existing.region, regionId: 'NR_UNRELEASED' },
    implementedAreaIds: [areaId],
    areasById: { [areaId]: area },
    quests: [],
  };
  const entries = [existing, candidate];
  const allowed = enabledDefinitionAreaIdsForVersion(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  assert.deepEqual(buildDefinitionRegionsSnapshot(entries, allowed), buildDefinitionRegionsSnapshot([existing], allowed));
  assert.deepEqual(buildDefinitionRegionsSnapshot(entries).NR_UNRELEASED.areas, [area]);
  assert.deepEqual(buildDefinitionRegionsSnapshot(entries, new Set([areaId])).NR_UNRELEASED.areas, [area]);
});

test('published stage 1 and area 01 tuning rulesDigests remain bit-identical after adding areas 02-04', () => {
  const pinnedPublishedDigests: Readonly<Record<string, string>> = {
    [NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION]: '7334b6b400d127fdf61d348dd3faf981a9acc40bce3250a48d79c4f943fccce0',
    [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION]: '9fc509e398d79b9640baec1dc7cb8f95dc8e27d4080642631e3b99e712f74a9b',
    [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION]: 'b032f198e6484533f9e3778f327e9c54dff349c4b41e623ca156ae27cf64c812',
    [NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]: 'cd3d07cd1e7f466186bef115e4697a1a3450987cfd16d45669d625ed1372cf5f',
    [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]: '0e843baba5e8585ff9ce78f01e8a96f3b1608f972484f7b70d6f6040c629aa38',
    [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]: '7d38b35bff3e935f0da7fa77c1ce2a0dc1ecaa53fa3dc4f60e2f9880683fb0ca',
  };
  for (const [version, expectedDigest] of Object.entries(pinnedPublishedDigests)) {
    assert.equal(NecromanceExecutionRules.binding(version).rulesDigest, expectedDigest, version);
    const snap = getRegisteredDefinitionRegionsSnapshot(enabledDefinitionAreaIdsForVersion(version));
    assert.deepEqual(
      snap.NR_RUSTED_TRIUMPHAL_ROAD.areas.map(a => a.areaId),
      ['RTR_MILITARY_ROAD_ENTRANCE'],
      `snapshot for ${version} must only include Area 01`,
    );
  }
  const newSnap = getRegisteredDefinitionRegionsSnapshot(
    enabledDefinitionAreaIdsForVersion(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION),
  );
  assert.deepEqual(
    newSnap.NR_RUSTED_TRIUMPHAL_ROAD.areas.map(a => a.areaId),
    getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!.region.areas.map(a => a.areaId),
  );
});

test('published full region rulesDigests (1.24.0 / 1.28.0 / 1.17.0) remain bit-identical after adding RTR quests', () => {
  const pinnedFullRegionDigests: Readonly<Record<string, string>> = {
    [NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION]: '7d2906ff9a8128c679365c7cc95f6a88dd20d0b3f9b596ece0be790487759906',
    [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION]: 'b780a9a3c415a101883117858a248f7a9ef94c1f3bb422015a503808cc518ec4',
    [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION]: 'ac477b9e9ed61506e91a0f85254a4ff6316b58751583a7a6a7d794a389b5f2ab',
  };
  for (const [version, expectedDigest] of Object.entries(pinnedFullRegionDigests)) {
    assert.equal(NecromanceExecutionRules.binding(version).rulesDigest, expectedDigest, version);
    // The quest snapshot must not leak into the published full region versions.
    const snap = getRegisteredDefinitionRegionsSnapshot(
      enabledDefinitionAreaIdsForVersion(version),
      hasNecromanceRtrQuests(version),
    );
    assert.equal('quests' in snap.NR_RUSTED_TRIUMPHAL_ROAD, false, version);
  }
});

test('full region version set (1.24.0 / 1.28.0 / 1.17.0), capability RTR_AREAS_02_04, balance 1.10.0, and version-gated growth', () => {
  assert.equal(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, 'NB-SUPPLY-CONTACT-1.24.0');
  assert.equal(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, 'NB-CAMPAIGN-ENTRY-1.28.0');
  assert.equal(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, 'NB-EQUIPMENT-1.17.0');
  assert.equal(openingBalanceRustedTriumphalRoadFullRegionDefinition.version, 'NB-OPENING-BALANCE-1.10.0');

  const fullVersions = [
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  ] as const;
  for (const v of fullVersions) {
    assert.equal(hasNecromanceRustedTriumphalRoadAreas0204(v), true, v);
    assert.equal(hasNecromanceRustedTriumphalRoadArea01Tuning(v), true, v);
    assert.equal(hasNecromanceRustedTriumphalRoadStage1(v), true, v);
    const caps = NECROMANCE_EXECUTION_REGISTRY[v] as readonly string[];
    assert.ok(caps.includes('RTR_AREAS_02_04'), `${v} missing RTR_AREAS_02_04`);
    assert.ok(caps.includes('RTR_AREAS_05_07'), v);
    assert.ok(caps.includes('HERO_SKILLS_LV10_13'), v);
    assert.equal(isDefinitionAreaEnabledForVersion('RTR_SUPPLY_DEPOT_RUINS', v), true);
    assert.equal(isDefinitionAreaEnabledForVersion('RTR_RUSTED_TRAINING_GROUND', v), true);
    assert.equal(isDefinitionAreaEnabledForVersion('RTR_SIEGE_ENGINE_HILL', v), true);
  }

  for (const oldV of [
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  ] as const) {
    assert.equal(hasNecromanceRustedTriumphalRoadAreas0204(oldV), false, oldV);
    assert.equal(isDefinitionAreaEnabledForVersion('RTR_MILITARY_ROAD_ENTRANCE', oldV), true, oldV);
    assert.equal(isDefinitionAreaEnabledForVersion('RTR_SUPPLY_DEPOT_RUINS', oldV), false, oldV);
    assert.equal(isDefinitionAreaEnabledForVersion('RTR_RUSTED_TRAINING_GROUND', oldV), false, oldV);
    assert.equal(isDefinitionAreaEnabledForVersion('RTR_SIEGE_ENGINE_HILL', oldV), false, oldV);
    // Growth resolution on old versions resolves Area 01 and rejects Areas 02-04
    assert.equal(resolveOpeningGrowthReward('ENC_RTR01_BOSS', false, oldV), 140);
    assert.throws(() => resolveOpeningGrowthReward('ENC_RTR02_BOSS', false, oldV), /Unknown opening growth encounter/);
    assert.throws(() => resolveOpeningGrowthReward('ENC_RTR03_BOSS', false, oldV), /Unknown opening growth encounter/);
    assert.throws(() => resolveOpeningGrowthReward('ENC_RTR04_BOSS', false, oldV), /Unknown opening growth encounter/);
  }

  // Growth resolution on new version resolves Areas 01-04
  assert.equal(resolveOpeningGrowthReward('ENC_RTR02_SLIME', false, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 90);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR02_BOSS', false, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 160);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR02_BOSS', true, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 110);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR03_SKELETON', false, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 100);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR03_BOSS', false, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 180);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR03_BOSS', true, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 125);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR04_ARMOR', false, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 110);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR04_BOSS', false, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 190);
  assert.equal(resolveOpeningGrowthReward('ENC_RTR04_BOSS', true, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), 135);

  // Balance 1.10.0 preserves 1.9.0 bosses and adds measured 02-07 bosses + midboss guard
  const b110 = openingBalanceRustedTriumphalRoadFullRegionDefinition;
  const b19 = openingBalanceRustedTriumphalRoadArea01TuningDefinition;
  for (const [id, val] of Object.entries(b19.bossHpBps)) assert.equal(b110.bossHpBps[id], val, `bossHpBps.${id}`);
  for (const [id, val] of Object.entries(b19.bossAttackBps)) assert.equal(b110.bossAttackBps[id], val, `bossAttackBps.${id}`);
  for (const [id, val] of Object.entries(b19.bossDefBps)) assert.equal(b110.bossDefBps[id], val, `bossDefBps.${id}`);
  assert.equal(b110.bossHpBps.ENC_RTR02_BOSS, 227500);
  assert.equal(b110.bossAttackBps.ENC_RTR02_BOSS, 30250);
  assert.equal(b110.bossDefBps.ENC_RTR02_BOSS, 73500);
  assert.equal(b110.bossHpBps.ENC_RTR03_BOSS, 224000);
  assert.equal(b110.bossAttackBps.ENC_RTR03_BOSS, 30550);
  assert.equal(b110.bossDefBps.ENC_RTR03_BOSS, 80000);
  assert.equal(b110.bossHpBps.ENC_RTR04_BOSS, 255000);
  assert.equal(b110.bossAttackBps.ENC_RTR04_BOSS, 33500);
  assert.equal(b110.bossDefBps.ENC_RTR04_BOSS, 89000);
  assert.deepEqual(b110.bossGuard.ENC_RTR04_BOSS, {
    reductionBps: 4000,
    durationCounts: 90,
    intervalActions: 3,
    guardWait: 24,
  });
  assert.deepEqual(b110.bossGuard.ENC_EXECUTION_HALL_BOSS, b19.bossGuard.ENC_EXECUTION_HALL_BOSS);

  // Campaign upgrade & equipment chains
  assert.equal(hasNecromanceEquipmentSystem(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), true);
  assert.equal(campaignCycleVersionFor(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  assert.equal(campaignCycleVersionFor(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION), false);
});


test('areas 05–07 resolve only in the full region versions and use the prescribed boss and XP data', () => {
  const full = NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION;
  const old = NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION;
  const balance = openingBalanceRustedTriumphalRoadFullRegionDefinition;
  const specs = [
    ['RTR_BANNER_AVENUE', 'ENC_RTR05_BOSS', 'NRS_WISP', 'STANDARD_AREA', 16, 1200, 200, 140, 278500, 35550, 80100],
    ['RTR_TRIUMPHAL_GATE_FORECOURT', 'ENC_RTR06_BOSS', 'NRS_SHELL', 'STANDARD_AREA', 17, 1300, 220, 155, 265200, 34750, 96900],
    ['RTR_TRIUMPHAL_GATE', 'ENC_RTR07_BOSS', 'NRS_ARMOR', 'REGION_BOSS_AREA', 12, 1400, 240, 170, 243700, 32700, 80500],
  ] as const;
  for (const [areaId, bossId, species, profile, tiles, budget, first, repeat, hp, attack, defense] of specs) {
    const { area, region, skeleton } = getRegisteredRegionArea(areaId)!;
    assert.equal(isDefinitionAreaEnabledForVersion(areaId, old), false);
    assert.equal(isDefinitionAreaEnabledForVersion(areaId, full), true);
    assert.equal(area.tiles.length, tiles);
    assert.equal(area.requiredClues, 2);
    assert.equal(area.boss.encounterId, bossId);
    assert.equal(areaBoardValidationProfileForKind(skeleton.kind), profile);
    assert.equal(validateAreaDefinitionShape(area, region, full).valid, true);
    assert.equal(area.encounters.find(e => e.id === bossId)?.rank, 'ELITE');
    assert.equal(area.boss.speciesId, species);
    assert.equal(area.boss.pattern?.hasGuard, profile === 'REGION_BOSS_AREA');
    assert.equal(balance.bossHpBps[bossId], hp);
    assert.equal(balance.bossAttackBps[bossId], attack);
    assert.equal(balance.bossDefBps[bossId], defense);
    assert.throws(() => resolveOpeningGrowthReward(bossId, false, old), /Unknown opening growth encounter/);
    assert.equal(resolveOpeningGrowthReward(bossId, false, full), first);
    assert.equal(resolveOpeningGrowthReward(bossId, true, full), repeat);
    assert.equal(area.growth.targetRuns, 5);
    const history = new Set<string>();
    const xp = area.growth.runs.flat().reduce((sum, id) => {
      const reward = resolveOpeningGrowthReward(id, history.has(id), full);
      history.add(id);
      return sum + reward;
    }, 0);
    assert.equal(xp, budget);
    assert.equal(xp, skeleton.xpBudget);
  }
});

test('RTR_QUESTS stage 1 registers Q8, gates definition snapshot, and overlays onto Area 01 board cleanly', () => {
  const questVersions = [
    NECROMANCE_OPENING_RTR_QUESTS_VERSION,
    NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION,
    NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
  ] as const;
  for (const v of questVersions) {
    assert.equal(hasNecromanceRtrQuests(v), true, v);
    const caps = NECROMANCE_EXECUTION_REGISTRY[v] as readonly string[];
    assert.ok(caps.includes('RTR_QUESTS'), `${v} missing RTR_QUESTS`);
    assert.ok(caps.includes('RTR_AREAS_02_04'), `${v} missing RTR_AREAS_02_04`);
  }
  assert.equal(hasNecromanceRtrQuests(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), false);

  const quests = getRegisteredRegionQuests('NR_RUSTED_TRIUMPHAL_ROAD');
  assert.deepEqual(quests.map(q => q.id), ['NBQ_RTR01_SIDEPATH_1', 'NBQ_RTR02_ELITE_HUNT_1', 'NBQ_RTR03_SIDEPATH_1', 'NBQ_RTR04_ELITE_HUNT_1', 'NBQ_RTR05_SIDEPATH_1', 'NBQ_RTR06_ELITE_HUNT_1']);
  const foundQ8 = getRegisteredQuest('NBQ_RTR01_SIDEPATH_1');
  assert.ok(foundQ8);
  const q8 = foundQ8.quest;
  assert.equal(q8.areaId, 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(q8.kind, 'SIDEPATH');
  assert.equal(q8.rewardXp, 60);
  assert.deepEqual(q8.supply, { item: 'MEDICINE', quantity: 1 });
  assert.deepEqual(q8.requires, { afterAreaClear: 'RTR_MILITARY_ROAD_ENTRANCE', minSortie: 2 });

  const snapshotWithoutQuests = getRegisteredDefinitionRegionsSnapshot(undefined, false);
  const snapshotWithQuests = getRegisteredDefinitionRegionsSnapshot(undefined, true);
  assert.equal('quests' in snapshotWithoutQuests.NR_RUSTED_TRIUMPHAL_ROAD, false);
  assert.equal(snapshotWithQuests.NR_RUSTED_TRIUMPHAL_ROAD.quests?.length, 6);

  const { region, area: area01 } = getRegisteredRegionArea('RTR_MILITARY_ROAD_ENTRANCE')!;
  const overlaid = overlayQuestTilesOnAreaBoard(region, area01, [q8]);
  assert.equal(Object.keys(overlaid.tiles).length, area01.tiles.length + 2);
  const report = validateNecromanceAreaBoard(overlaid, 'STANDARD_AREA', NECROMANCE_OPENING_RTR_QUESTS_VERSION);
  assert.equal(report.valid, true, JSON.stringify(report.diagnostics));
});

test('RTR_QUESTS stage 1 rulesDigests (1.25.0 / 1.29.0 / 1.18.0) are pinned and immune to registering additional quests', () => {
  const pinnedStage1QuestDigests: Readonly<Record<string, string>> = {
    [NECROMANCE_OPENING_RTR_QUESTS_VERSION]: '9f3a8549cc3a7edd0c7b24ec60fed312c62e90ed9e2c315e1f250a78e179aefa',
    [NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION]: 'e9c21b177e57b538dab677c529ed5625eeb54a4691e565d1482f29b0d055962f',
    [NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION]: '2ecb57da085fd41c87c938e79aef6388c55538c4e5488a82b5624c1343647143',
  };

  assert.equal(enabledDefinitionQuestIdsForVersion(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION).size, 0);
  assert.equal(getRegisteredRegionQuests('NR_RUSTED_TRIUMPHAL_ROAD', NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION).length, 0);
  assert.equal(getRegisteredQuest('NBQ_RTR01_SIDEPATH_1', NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), undefined);
  assert.equal(getRegisteredQuestByTile('rtr01_side_messenger', NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), undefined);

  const entry = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!;
  const area02 = entry.areasById.RTR_SUPPLY_DEPOT_RUINS;
  const syntheticQ9 = {
    id: 'NBQ_RTR02_SYNTHETIC_EXTRA',
    kind: 'ELITE_HUNT' as const,
    title: '糧秣庫を塞ぐ大粘体',
    areaId: area02.areaId,
    areaBoardVersion: area02.boardVersion,
    recommendedLevel: 10,
    requires: { previousRequest: 'NBQ_RTR01_SIDEPATH_1' },
    entryFrom: area02.entryTileId,
    tileId: 'rtr02_elite_depot_slime',
    tile: { label: '糧秣庫の奥', siteId: area02.entrySiteId, row: 2, x: 85, next: [area02.exitTileId] },
    encounter: {
      id: 'NBE_RTR02_ELITE_SLIME',
      label: '糧秣庫の大粘体',
      level: 10,
      siteId: area02.entrySiteId,
      speciesId: 'NRS_SLIME',
      rank: 'ELITE' as const,
      origin: 'ECOLOGICAL_MONSTER' as const,
      eventId: null,
      once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'],
      objective: 'DEFEAT' as const,
      hazard: 'NONE' as const,
      combat: { hpBps: 70000, attackBps: 18500, firstAttackWindup: true },
    },
    battleReward: { first: 160, repeat: 0 },
    rewardXp: 100,
    brief: '兵站の跡の貯蔵庫を塞ぐ大粘体を討つ。',
    objectiveText: '糧秣庫の奥に潜む大粘体を討伐する。',
    completionText: '糧秣庫を塞いでいた大粘体を討伐した。',
  };

  const entryWithExtraQuest = buildRegisteredRegionEntry(
    entry.region,
    entry.implementedAreaIds.map(id => entry.areasById[id]),
    [...entry.quests, syntheticQ9],
  );
  assert.equal(entryWithExtraQuest.quests.length, 7);

  for (const [version, expectedDigest] of Object.entries(pinnedStage1QuestDigests)) {
    assert.equal(NecromanceExecutionRules.binding(version).rulesDigest, expectedDigest, version);
    const allowedAreas = enabledDefinitionAreaIdsForVersion(version);
    const allowedQuests = enabledDefinitionQuestIdsForVersion(version);
    assert.deepEqual([...allowedQuests], ['NBQ_RTR01_SIDEPATH_1']);
    assert.equal(isDefinitionQuestEnabledForVersion('NBQ_RTR01_SIDEPATH_1', version), true);
    assert.equal(isDefinitionQuestEnabledForVersion('NBQ_RTR02_ELITE_HUNT_1', version), false);
    assert.equal(getRegisteredQuest('NBQ_RTR01_SIDEPATH_1', version)?.quest.id, 'NBQ_RTR01_SIDEPATH_1');
    assert.equal(getRegisteredQuestByTile('rtr01_side_messenger', version)?.id, 'NBQ_RTR01_SIDEPATH_1');

    const baselineSnap = getRegisteredDefinitionRegionsSnapshot(allowedAreas, allowedQuests);
    const withExtraQuestSnap = buildDefinitionRegionsSnapshot([entryWithExtraQuest], allowedAreas, allowedQuests);
    assert.equal(JSON.stringify(withExtraQuestSnap), JSON.stringify(baselineSnap), `snapshot drift on ${version}`);
    assert.deepEqual(withExtraQuestSnap.NR_RUSTED_TRIUMPHAL_ROAD.quests?.map(q => q.id), ['NBQ_RTR01_SIDEPATH_1']);
  }
});

test('region quest registration rejects tile ID collisions and ELITE_HUNT missing battleReward', () => {
  const entry = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!;
  const areas = entry.implementedAreaIds.map(id => entry.areasById[id]);
  const q8 = entry.quests[0];
  const area02 = entry.areasById.RTR_SUPPLY_DEPOT_RUINS;

  // 1. Tile ID colliding with a base area tile
  assert.throws(
    () => buildRegisteredRegionEntry(entry.region, areas, [
      q8,
      { ...q8, id: 'NBQ_RTR01_COLLIDE_AREA', tileId: 'rtr01_wagon_side', treasureTileId: 'rtr01_unique_treasure' },
    ]),
    /collides with an existing area tile/,
  );

  // 2. Tile ID colliding with another quest's tile
  assert.throws(
    () => buildRegisteredRegionEntry(entry.region, areas, [
      q8,
      { ...q8, id: 'NBQ_RTR01_COLLIDE_QUEST', tileId: q8.tileId, treasureTileId: 'rtr01_unique_treasure_2' },
    ]),
    /Duplicate tile id/,
  );

  // 3. ELITE_HUNT missing battleReward
  assert.throws(
    () => buildRegisteredRegionEntry(entry.region, areas, [
      q8,
      {
        id: 'NBQ_RTR02_MISSING_REWARD',
        kind: 'ELITE_HUNT',
        title: '報酬欠落テスト',
        areaId: area02.areaId,
        areaBoardVersion: area02.boardVersion,
        recommendedLevel: 10,
        requires: { previousRequest: 'NBQ_RTR01_SIDEPATH_1' },
        entryFrom: area02.entryTileId,
        tileId: 'rtr02_missing_reward_tile',
        tile: { label: '試作地点', siteId: area02.entrySiteId, row: 2, x: 85, next: [area02.exitTileId] },
        encounter: {
          id: 'NBE_RTR02_MISSING_REWARD',
          label: '報酬欠落敵',
          level: 10,
          siteId: area02.entrySiteId,
          speciesId: 'NRS_SLIME',
          rank: 'ELITE',
          origin: 'ECOLOGICAL_MONSTER',
          eventId: null,
          once: false,
          requires: ['NBO_FIRST_LOOP_RETURNED'],
          objective: 'DEFEAT',
          hazard: 'NONE',
          combat: { hpBps: 70000, attackBps: 18500, firstAttackWindup: true },
        },
        rewardXp: 100,
        brief: '討伐の報酬欠落を検証する。',
        objectiveText: '対象を討伐する。',
        completionText: '討伐を終えた。',
      },
    ]),
    /battleReward/,
  );

  // 4. Direct registration reusing a legacy (Fallen Capital) quest tile ID
  const q9 = entry.quests.find(q => q.id === 'NBQ_RTR02_ELITE_HUNT_1')!;
  assert.throws(
    () => buildRegisteredRegionEntry(entry.region, areas, [
      { ...q9, tileId: 'sluice_elite_nest' },
    ]),
    /reserved by a legacy quest/,
  );

  // 5. Direct registration reusing a legacy quest encounter ID
  assert.throws(
    () => buildRegisteredRegionEntry(entry.region, areas, [
      { ...q9, encounter: { ...q9.encounter!, id: 'NBO_ENCOUNTER_SLUICE_ELITE' } },
    ]),
    /reserved by a legacy quest/,
  );

  // 6. Legacy sidepath treasure tile IDs are reserved as well
  assert.throws(
    () => buildRegisteredRegionEntry(entry.region, areas, [
      { ...q8, treasureTileId: 'road_side_treasure' },
    ]),
    /reserved by a legacy quest/,
  );
});

test('RTR_QUESTS_FULL version set (1.26.0 / 1.30.0 / 1.19.0), capability, balance 1.12.0, quest set, and pinned digests', () => {
  assert.equal(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'NB-SUPPLY-CONTACT-1.26.0');
  assert.equal(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, 'NB-CAMPAIGN-ENTRY-1.30.0');
  assert.equal(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION, 'NB-EQUIPMENT-1.19.0');
  assert.equal(openingBalanceRtrQuestsFullDefinition.version, 'NB-OPENING-BALANCE-1.12.0');
  // Balance 1.12.0 inherits every 1.11.0 combat value verbatim; only the version differs.
  assert.deepEqual(
    { ...openingBalanceRtrQuestsFullDefinition, version: openingBalanceRtrQuestsDefinition.version },
    openingBalanceRtrQuestsDefinition,
  );

  const fullVersions = [
    NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION,
    NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,
    NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  ] as const;
  const stage1Versions = [
    NECROMANCE_OPENING_RTR_QUESTS_VERSION,
    NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION,
    NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
  ] as const;
  const fullQuestIds = [
    'NBQ_RTR01_SIDEPATH_1',
    'NBQ_RTR02_ELITE_HUNT_1',
    'NBQ_RTR03_SIDEPATH_1',
    'NBQ_RTR04_ELITE_HUNT_1',
    'NBQ_RTR05_SIDEPATH_1',
    'NBQ_RTR06_ELITE_HUNT_1',
  ];
  assert.deepEqual([...RTR_QUESTS_FULL_IDS], fullQuestIds);
  assert.deepEqual([...RTR_QUESTS_STAGE1_IDS], ['NBQ_RTR01_SIDEPATH_1']);

  for (const v of fullVersions) {
    assert.equal(hasNecromanceRtrQuestsFull(v), true, v);
    assert.equal(hasNecromanceRtrQuests(v), true, v);
    assert.equal(hasNecromanceRustedTriumphalRoadAreas0204(v), true, v);
    const caps = NECROMANCE_EXECUTION_REGISTRY[v] as readonly string[];
    assert.ok(caps.includes('RTR_QUESTS_FULL'), `${v} missing RTR_QUESTS_FULL`);
    assert.ok(caps.includes('RTR_QUESTS'), `${v} missing RTR_QUESTS`);
    assert.deepEqual([...enabledDefinitionQuestIdsForVersion(v)], fullQuestIds, v);
    for (const id of fullQuestIds) assert.equal(isDefinitionQuestEnabledForVersion(id, v), true, `${v}:${id}`);
    // Unregistered quest definitions are filtered out of the snapshot, not an error.
    const snap = getRegisteredDefinitionRegionsSnapshot(enabledDefinitionAreaIdsForVersion(v), enabledDefinitionQuestIdsForVersion(v));
    assert.deepEqual(
      snap.NR_RUSTED_TRIUMPHAL_ROAD.quests?.map(q => q.id),
      getRegisteredRegionQuests('NR_RUSTED_TRIUMPHAL_ROAD', v).map(q => q.id),
      v,
    );
  }
  for (const v of stage1Versions) {
    assert.equal(hasNecromanceRtrQuestsFull(v), false, v);
    assert.equal(hasNecromanceRtrQuests(v), true, v);
    const caps = NECROMANCE_EXECUTION_REGISTRY[v] as readonly string[];
    assert.equal(caps.includes('RTR_QUESTS_FULL'), false, v);
    assert.deepEqual([...enabledDefinitionQuestIdsForVersion(v)], ['NBQ_RTR01_SIDEPATH_1'], v);
  }
  assert.equal(hasNecromanceRtrQuestsFull(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION), false);

  assert.equal(hasNecromanceEquipmentSystem(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION), true);
  assert.equal(campaignCycleVersionFor(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION), NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION);
  assert.equal(campaignCycleVersionFor(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION), NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION), false);

  const pinnedFullQuestDigests: Readonly<Record<string, string>> = {
    [NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION]: '1b39760efb9188a9f01b8d6e6dc65cf00cb70e76e6bef75d3e22800f5a2d3be6',
    [NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION]: 'e53d6d925f5e5f96f6e44a2bb5d62b418b4e8671b100db59807435131c8b2855',
    [NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION]: '3c4d281c0760f96dfc4b43f08edd95e2da926ca35e4008f0426a706777ede577',
  };
  for (const [version, expectedDigest] of Object.entries(pinnedFullQuestDigests)) {
    assert.equal(NecromanceExecutionRules.binding(version).rulesDigest, expectedDigest, version);
  }
});

test('funeral procession gates encounters, pressure, skills and six quest rewards by edition', () => {
  const previous = 'NB-SUPPLY-CONTACT-1.38.0';
  const version = 'NB-SUPPLY-CONTACT-1.40.0';
  const entry = getRegisteredRegion('NR_STOPPED_FUNERAL_PROCESSION')!;
  const region = entry.region;
  assert.equal(region.unlock.requiresRegionClear, 'NR_UNCOOLING_FOUNDRY');
  assert.deepEqual(region.deploymentUnlocks, []);
  assert.deepEqual(region.areas.map(a => a.equipmentMaxPlusBonus), [1, 1, 1, 2, 2, 2, 2]);
  for (const [i, skeleton] of region.areas.entries()) {
    const area = entry.areasById[skeleton.areaId];
    assert.equal(isDefinitionAreaEnabledForVersion(area.areaId, previous), false);
    for (const encounter of area.encounters) {
      assert.equal(getRegisteredDefinitionEncounter(encounter.id, previous), undefined);
      assert.ok(getRegisteredDefinitionEncounter(encounter.id, version));
    }
    const boss = area.boss.encounterId;
    assert.equal(funeralPressureBps(previous, boss, 9), undefined);
    assert.deepEqual([1, 3, 6, 99].map(turn => funeralPressureBps(version, boss, turn)),
      [0, 2, 3].includes(i) ? [0, 2500, 5000, 15000] : [undefined, undefined, undefined, undefined]);
  }
  for (const [id, level] of [['NRA_FUNERAL_ORDER', 24], ['NRA_EMBER_WEDGE', 27]] as const) {
    assert.ok(!NecromanceExecutionRules.availableAbilityIds(previous).includes(id));
    assert.ok(!necromanceLearnedAbilitiesForLevel(level - 1, version).includes(id));
    assert.ok(necromanceLearnedAbilitiesForLevel(level, version).includes(id));
  }
  const quests = getRegisteredRegionQuests(region.regionId, version);
  assert.deepEqual(quests.map(q => q.kind), ['SIDEPATH', 'ELITE_HUNT', 'SIDEPATH', 'ELITE_HUNT', 'SIDEPATH', 'ELITE_HUNT']);
  assert.equal(getRegisteredRegionQuests(region.regionId, 'NB-SUPPLY-CONTACT-1.39.0').length, 0);
  assert.ok(quests.reduce((sum, q) => sum + q.rewardXp + (q.battleReward?.first ?? 0), 0)
    <= region.areas.reduce((sum, a) => sum + a.xpBudget, 0) * 0.14);
});

test('depth 4 all 28 areas grant only clues defined in their own clueLabels', () => {
  const depth4Regions = [
    ['NR_ASH_PILGRIM_ROAD', 'AP'],
    ['NR_EMBER_HAMLET', 'EH'],
    ['NR_REVERSE_STYX', 'RS'],
    ['NR_NAMELESS_GRAVE_HILL', 'NG'],
  ] as const;

  let areaCount = 0;
  let grantsCount = 0;
  for (const [regionId, prefix] of depth4Regions) {
    const entry = getRegisteredRegion(regionId);
    if (!entry) assert.fail(`Missing region ${regionId}`);
    assert.equal(entry.region.depth, 4, regionId);
    assert.equal(entry.implementedAreaIds.length, 7, regionId);

    let regionGrants = 0;
    for (const areaId of entry.implementedAreaIds) {
      areaCount++;
      const area: AreaDefinition = entry.areasById[areaId];
      const labels: Readonly<Record<string, string>> = area.clueLabels ?? {};
      for (const tile of area.tiles) {
        const clueId: string | undefined = tile.grantsClue;
        if (!clueId) continue;
        regionGrants++;
        grantsCount++;
        assert.equal(
          clueId.startsWith(prefix),
          true,
          `${areaId}/${tile.id}: expected ${prefix}* clueId, got ${clueId}`,
        );
        assert.equal(
          Object.hasOwn(labels, clueId),
          true,
          `${areaId}/${tile.id}: grantsClue ${clueId} missing from clueLabels`,
        );
        assert.equal(labels[clueId].length > 0, true, `${areaId}: empty label for ${clueId}`);
      }
    }
    assert.equal(regionGrants, 15, `${regionId} expected 15 grantsClue`);
  }
  assert.equal(areaCount, 28);
  assert.equal(grantsCount, 60);
  assert.equal(
    getRegisteredRegionArea('ASH_PILGRIM_ROAD_AREA_02')?.area.clueLabels?.AP02_RATION_LEDGER,
    '鋳型の跡',
  );
  assert.equal(
    getRegisteredRegionArea('NAMELESS_GRAVE_HILL_AREA_02')?.area.clueLabels?.NG02_RATION_LEDGER,
    '墓標の跡',
  );
});

test('normalizeDefinitionAreaClueId maps legacy depth-4 clue IDs without affecting depth 3 or unrelated IDs', () => {
  // Same legacy AG01_BANNER_ORDER resolves per region across the 3 AG-donor depth-4 regions
  assert.equal(normalizeDefinitionAreaClueId('ASH_PILGRIM_ROAD_AREA_01', 'AG01_BANNER_ORDER'), 'AP01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('EMBER_HAMLET_AREA_01', 'AG01_BANNER_ORDER'), 'EH01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('REVERSE_STYX_AREA_01', 'AG01_BANNER_ORDER'), 'RS01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('ASH_PILGRIM_ROAD_AREA_02', 'AG02_RATION_LEDGER'), 'AP02_RATION_LEDGER');
  assert.equal(normalizeDefinitionAreaClueId('NAMELESS_GRAVE_HILL_AREA_01', 'DA01_BANNER_ORDER'), 'NG01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('NAMELESS_GRAVE_HILL_AREA_02', 'DA02_RATION_LEDGER'), 'NG02_RATION_LEDGER');

  // Already normalized depth-4 IDs stay unchanged
  assert.equal(normalizeDefinitionAreaClueId('ASH_PILGRIM_ROAD_AREA_01', 'AP01_BANNER_ORDER'), 'AP01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('EMBER_HAMLET_AREA_01', 'EH01_BANNER_ORDER'), 'EH01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('REVERSE_STYX_AREA_01', 'RS01_BANNER_ORDER'), 'RS01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('NAMELESS_GRAVE_HILL_AREA_01', 'NG01_BANNER_ORDER'), 'NG01_BANNER_ORDER');

  // Depth 3 donor areas keep their own AG/DA clue IDs untouched
  assert.equal(normalizeDefinitionAreaClueId('ARTISAN_GRAVEYARD_AREA_01', 'AG01_BANNER_ORDER'), 'AG01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('DEMON_ALTAR_AREA_01', 'DA01_BANNER_ORDER'), 'DA01_BANNER_ORDER');

  // Wrong area, wrong region prefix, unrelated clue ID, or unknown area stays unchanged
  assert.equal(normalizeDefinitionAreaClueId('ASH_PILGRIM_ROAD_AREA_01', 'AG02_RATION_LEDGER'), 'AG02_RATION_LEDGER');
  assert.equal(normalizeDefinitionAreaClueId('ASH_PILGRIM_ROAD_AREA_01', 'DA01_BANNER_ORDER'), 'DA01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('NAMELESS_GRAVE_HILL_AREA_01', 'AG01_BANNER_ORDER'), 'AG01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('ASH_PILGRIM_ROAD_AREA_01', 'UNRELATED_CLUE_ID'), 'UNRELATED_CLUE_ID');
  assert.equal(normalizeDefinitionAreaClueId('UNKNOWN_AREA_ID', 'AG01_BANNER_ORDER'), 'AG01_BANNER_ORDER');
});

test('published depth-4 rulesDigest (NB-SUPPLY-CONTACT-1.93.0) remains bit-identical after clue ID normalization', () => {
  const version = 'NB-SUPPLY-CONTACT-1.93.0';
  assert.equal(
    NecromanceExecutionRules.binding(version).rulesDigest,
    '536cdcb0482887ad1eaf83886f735cb89966299f4a7721fc26f3e95dbe3b37a4',
    version,
  );
  // Runtime snapshot itself keeps the normalized region-specific clue IDs without mutation.
  const snap = getRegisteredDefinitionRegionsSnapshot(
    enabledDefinitionAreaIdsForVersion(version),
    enabledDefinitionQuestIdsForVersion(version),
  );
  const ashArea01 = snap.NR_ASH_PILGRIM_ROAD.areas.find(a => a.areaId === 'ASH_PILGRIM_ROAD_AREA_01');
  assert.ok(ashArea01);
  assert.equal(ashArea01.tiles.some(t => t.grantsClue === 'AP01_BANNER_ORDER'), true);
  assert.equal(ashArea01.tiles.some(t => t.grantsClue === 'AG01_BANNER_ORDER'), false);
});

test('depth 7 all 28 areas grant only clues defined in their own clueLabels', () => {
  const depth7Regions = [
    ['NR_BONE_SEEDBED', 'BS'],
    ['NR_PACK_PLAIN', 'PP'],
    ['NR_DEVOURING_SWAMP', 'DS'],
    ['NR_COCOON_NEST', 'CN'],
  ] as const;

  let areaCount = 0;
  let grantsCount = 0;
  for (const [regionId, prefix] of depth7Regions) {
    const entry = getRegisteredRegion(regionId);
    if (!entry) assert.fail(`Missing region ${regionId}`);
    assert.equal(entry.region.depth, 7, regionId);
    assert.equal(entry.implementedAreaIds.length, 7, regionId);

    let regionGrants = 0;
    for (const areaId of entry.implementedAreaIds) {
      areaCount++;
      const area: AreaDefinition = entry.areasById[areaId];
      const labels: Readonly<Record<string, string>> = area.clueLabels ?? {};
      for (const tile of area.tiles) {
        const clueId: string | undefined = tile.grantsClue;
        if (!clueId) continue;
        regionGrants++;
        grantsCount++;
        assert.equal(
          clueId.startsWith(prefix),
          true,
          `${areaId}/${tile.id}: expected ${prefix}* clueId, got ${clueId}`,
        );
        assert.equal(
          Object.hasOwn(labels, clueId),
          true,
          `${areaId}/${tile.id}: grantsClue ${clueId} missing from clueLabels`,
        );
        assert.equal(labels[clueId].length > 0, true, `${areaId}: empty label for ${clueId}`);
      }
    }
    assert.equal(regionGrants, 15, `${regionId} expected 15 grantsClue`);
  }
  assert.equal(areaCount, 28);
  assert.equal(grantsCount, 60);
  assert.equal(
    getRegisteredRegionArea('BONE_SEEDBED_AREA_02')?.area.clueLabels?.BS02_RATION_LEDGER,
    '苗床の跡',
  );
  assert.equal(
    getRegisteredRegionArea('DEVOURING_SWAMP_AREA_02')?.area.clueLabels?.DS02_RATION_LEDGER,
    '沼の跡',
  );
});

test('normalizeDefinitionAreaClueId maps legacy depth-7 clue IDs without affecting depth 6 or unrelated IDs', () => {
  // Depth 7 legacy prefix -> current prefix (area-scoped)
  assert.equal(normalizeDefinitionAreaClueId('BONE_SEEDBED_AREA_01', 'DG01_BANNER_ORDER'), 'BS01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('BONE_SEEDBED_AREA_02', 'DG02_RATION_LEDGER'), 'BS02_RATION_LEDGER');
  assert.equal(normalizeDefinitionAreaClueId('PACK_PLAIN_AREA_01', 'LC01_BANNER_ORDER'), 'PP01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('DEVOURING_SWAMP_AREA_02', 'RA02_RATION_LEDGER'), 'DS02_RATION_LEDGER');
  assert.equal(normalizeDefinitionAreaClueId('COCOON_NEST_AREA_01', 'RG01_BANNER_ORDER'), 'CN01_BANNER_ORDER');

  // Already normalized depth-7 ID stays unchanged
  assert.equal(normalizeDefinitionAreaClueId('BONE_SEEDBED_AREA_01', 'BS01_BANNER_ORDER'), 'BS01_BANNER_ORDER');

  // Depth 6 areas keep their own DG/LC/RA/RG clue IDs untouched
  assert.equal(normalizeDefinitionAreaClueId('DIRECT_DOMAIN_GATE_AREA_01', 'DG01_BANNER_ORDER'), 'DG01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('LEDGER_CORRIDOR_AREA_01', 'LC01_BANNER_ORDER'), 'LC01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('RATION_STOREHOUSE_AREA_01', 'RA01_BANNER_ORDER'), 'RA01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('ROSTER_GRAVEYARD_AREA_01', 'RG01_BANNER_ORDER'), 'RG01_BANNER_ORDER');

  // Wrong area, wrong region prefix, unrelated clue ID, or unknown area stays unchanged
  assert.equal(normalizeDefinitionAreaClueId('BONE_SEEDBED_AREA_01', 'DG02_RATION_LEDGER'), 'DG02_RATION_LEDGER');
  assert.equal(normalizeDefinitionAreaClueId('BONE_SEEDBED_AREA_01', 'LC01_BANNER_ORDER'), 'LC01_BANNER_ORDER');
  assert.equal(normalizeDefinitionAreaClueId('BONE_SEEDBED_AREA_01', 'UNRELATED_CLUE_ID'), 'UNRELATED_CLUE_ID');
  assert.equal(normalizeDefinitionAreaClueId('UNKNOWN_AREA_ID', 'DG01_BANNER_ORDER'), 'DG01_BANNER_ORDER');
});

test('depth 8 all 28 areas grant only clues defined in their own clueLabels', () => {
  const depth8Regions = [
    ['NR_LEVY_SQUARE', 'LS'],
    ['NR_DEAD_WORKSHOP', 'DW'],
    ['NR_WORN_MINE', 'WM'],
    ['NR_DISCARD_VALLEY', 'DV'],
  ] as const;

  let areaCount = 0;
  let grantsCount = 0;
  for (const [regionId, prefix] of depth8Regions) {
    const entry = getRegisteredRegion(regionId);
    if (!entry) assert.fail(`Missing region ${regionId}`);
    assert.equal(entry.region.depth, 8, regionId);
    assert.equal(entry.implementedAreaIds.length, 7, regionId);

    let regionGrants = 0;
    for (const areaId of entry.implementedAreaIds) {
      areaCount++;
      const area: AreaDefinition = entry.areasById[areaId];
      const labels: Readonly<Record<string, string>> = area.clueLabels ?? {};
      for (const tile of area.tiles) {
        const clueId: string | undefined = tile.grantsClue;
        if (!clueId) continue;
        regionGrants++;
        grantsCount++;
        assert.equal(
          clueId.startsWith(prefix),
          true,
          `${areaId}/${tile.id}: expected ${prefix}* clueId, got ${clueId}`,
        );
        assert.equal(
          Object.hasOwn(labels, clueId),
          true,
          `${areaId}/${tile.id}: grantsClue ${clueId} missing from clueLabels`,
        );
        assert.equal(labels[clueId].length > 0, true, `${areaId}: empty label for ${clueId}`);
      }
    }
    assert.equal(regionGrants, 15, `${regionId} expected 15 grantsClue`);
  }
  assert.equal(areaCount, 28);
  assert.equal(grantsCount, 60);
});

test('depth 9 all 28 areas grant only clues defined in their own clueLabels', () => {
  const depth9Regions = [
    ['NR_RETREAT_ROAD', 'RR'],
    ['NR_HERO_STATUE_PLAZA', 'HS'],
    ['NR_REWRITE_LIBRARY', 'RW'],
    ['NR_EMPTY_COFFIN_CHAPEL', 'EC'],
  ] as const;

  let areaCount = 0;
  let grantsCount = 0;
  for (const [regionId, prefix] of depth9Regions) {
    const entry = getRegisteredRegion(regionId);
    if (!entry) assert.fail(`Missing region ${regionId}`);
    assert.equal(entry.region.depth, 9, regionId);
    assert.equal(entry.implementedAreaIds.length, 7, regionId);

    let regionGrants = 0;
    for (const areaId of entry.implementedAreaIds) {
      areaCount++;
      const area: AreaDefinition = entry.areasById[areaId];
      const labels: Readonly<Record<string, string>> = area.clueLabels ?? {};
      for (const tile of area.tiles) {
        const clueId: string | undefined = tile.grantsClue;
        if (!clueId) continue;
        regionGrants++;
        grantsCount++;
        assert.equal(
          clueId.startsWith(prefix),
          true,
          `${areaId}/${tile.id}: expected ${prefix}* clueId, got ${clueId}`,
        );
        assert.equal(
          Object.hasOwn(labels, clueId),
          true,
          `${areaId}/${tile.id}: grantsClue ${clueId} missing from clueLabels`,
        );
        assert.equal(labels[clueId].length > 0, true, `${areaId}: empty label for ${clueId}`);
      }
    }
    assert.equal(regionGrants, 15, `${regionId} expected 15 grantsClue`);
  }
  assert.equal(areaCount, 28);
  assert.equal(grantsCount, 60);
});

test('depth 10 all 28 areas grant only clues defined in their own clueLabels', () => {
  const depth10Regions = [
    ['NR_DEMON_GENERAL_OUTPOST', 'DO'],
    ['NR_SUPPLY_ROUTE', 'SR'],
    ['NR_BINDING_VAULT', 'BV'],
    ['NR_DOUBLE_BLOCKADE', 'DB'],
  ] as const;

  let areaCount = 0;
  let grantsCount = 0;
  for (const [regionId, prefix] of depth10Regions) {
    const entry = getRegisteredRegion(regionId);
    if (!entry) assert.fail(`Missing region ${regionId}`);
    assert.equal(entry.region.depth, 10, regionId);
    assert.equal(entry.implementedAreaIds.length, 7, regionId);

    let regionGrants = 0;
    for (const areaId of entry.implementedAreaIds) {
      areaCount++;
      const area: AreaDefinition = entry.areasById[areaId];
      const labels: Readonly<Record<string, string>> = area.clueLabels ?? {};
      for (const tile of area.tiles) {
        const clueId: string | undefined = tile.grantsClue;
        if (!clueId) continue;
        regionGrants++;
        grantsCount++;
        assert.equal(
          clueId.startsWith(prefix),
          true,
          `${areaId}/${tile.id}: expected ${prefix}* clueId, got ${clueId}`,
        );
        assert.equal(
          Object.hasOwn(labels, clueId),
          true,
          `${areaId}/${tile.id}: grantsClue ${clueId} missing from clueLabels`,
        );
        assert.equal(labels[clueId].length > 0, true, `${areaId}: empty label for ${clueId}`);
      }
    }
    assert.equal(regionGrants, 15, `${regionId} expected 15 grantsClue`);
  }
  assert.equal(areaCount, 28);
  assert.equal(grantsCount, 60);
});
