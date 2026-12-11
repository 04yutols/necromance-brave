import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NecromanceExecutionRules,
  NecromanceRules,
  areaBoardValidationProfileForKind,
  campaignCycleVersionFor,
  canUpgradeNecromanceCampaign,
  getRegisteredRegion,
  getRegisteredRegionArea,
  grantNecromanceGrowthWithMinCap,
  hasNecromanceBattleRedesignStage2,
  hasNecromanceEquipmentStage2,
  hasNecromanceEquipmentSystem,
  hasNecromanceRustedTriumphalRoadArea01Tuning,
  hasNecromanceRustedTriumphalRoadStage1,
  openingBalanceBattleRedesignStage2Definition,
  openingBalanceRustedTriumphalRoadArea01TuningDefinition,
  openingBalanceRustedTriumphalRoadStage1Definition,
  openingGrowthDefinition,
  openingGrowthRegionEfDefinition,
  openingGrowthRegionGDefinition,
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
  assert.deepEqual(entry.implementedAreaIds, ['RTR_MILITARY_ROAD_ENTRANCE']);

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
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);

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
  assert.equal(rows.slice(1).every(r => !r.implemented), true);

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
