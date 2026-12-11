import { NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION } from '@necromance/cardinal-engine';
import { NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, necromanceExecutionHallBoardDefinition, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, necromanceCollapsedBarracksBoardDefinition, necromanceInnerOssuaryBoardDefinition } from '@necromance/cardinal-engine';
import { NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION } from '@necromance/cardinal-engine';
import { NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_CAMPAIGN_COMMANDER_VERSION, NECROMANCE_EQUIPMENT_AWAKENING_VERSION,
  NECROMANCE_FACTIONS_AWAKENING_VERSION, NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_FLOW_VERSION, NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION,
  NECROMANCE_EQUIPMENT_CYCLE_VERSION, NECROMANCE_FACTIONS_CYCLE_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_FACTIONS_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION, NECROMANCE_REGIONAL_GENERATOR, NECROMANCE_REGIONAL_VERSION,
  necromanceBellTowerRuinsBoardDefinition, necromanceOldSluiceBoardDefinitionV1, necromanceOldSluiceBoardDefinitionV2, necromanceOldTownGuardhouseBoardDefinition } from '@necromance/cardinal-engine';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { NecromanceRules as F, NECROMANCE_EXECUTION_VERSION, NECROMANCE_OPENING_VERSION, canonicalJson, sha256 } from '@necromance/cardinal-engine';
import type { Operation } from '@necromance/core-runtime';
import { createNecromanceGame, applyNecromanceCommand, decodeNecromanceSave } from '@necromance/core-runtime';
import { callExecutionTool, EXECUTION_TOOLS, EXECUTION_RESOURCE_URIS, executionCapabilities, readExecutionResource, startExecutionSse } from '../execution/index.js';
import { auditNecromanceCombat, replayNecromanceAuditRecord, summarizeNecromanceCombatAudit } from '../simulator/NecromanceCombatAuditor.js';
import { NecromanceStoryPackage, NECROMANCE_NARRATIVE_VERSION, NECROMANCE_WORLD_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION } from '@necromance/cardinal-engine';
const entry = new URL('../execution/index.js', import.meta.url).pathname;
const checkpoint = JSON.parse(readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb2-02-2026-11-05/save-v2.json', import.meta.url), 'utf8'));
const auditArgs = { apiVersion: '1.0.0', rulesetVersion: NECROMANCE_EXECUTION_VERSION, seed: 42, mode: 'SMOKE' };
test('execution area board API accepts the midboss profile and standard E/F area boards', () => {
  const report = callExecutionTool('cardinal_validate_necromance_area_board', {
    apiVersion: '1.0.0', profile: 'MIDBOSS_AREA', board: necromanceBellTowerRuinsBoardDefinition,
  });
  assert.equal(report.valid, true);
  assert.equal(callExecutionTool('cardinal_validate_necromance_area_board', {
    apiVersion: '1.0.0', profile: 'STANDARD_AREA', board: necromanceCollapsedBarracksBoardDefinition,
  }).valid, true);
  assert.equal(callExecutionTool('cardinal_validate_necromance_area_board', {
    apiVersion: '1.0.0', profile: 'STANDARD_AREA', board: necromanceInnerOssuaryBoardDefinition,
  }).valid, true);
  assert.equal(callExecutionTool('cardinal_validate_necromance_area_board', {
    apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition,
  }).valid, true);
  assert.equal(callExecutionTool('cardinal_validate_necromance_area_board', {
    apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: NECROMANCE_OPENING_REGION_G_VERSION,
  }).valid, true);
  assert.equal(callExecutionTool('cardinal_validate_necromance_area_board', {
    apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: NECROMANCE_EQUIPMENT_REGION_G_VERSION,
  }).valid, true);
  const olderGReport = callExecutionTool('cardinal_validate_necromance_area_board', {
    apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: NECROMANCE_OPENING_REGION_EF_VERSION,
  });
  assert.equal(olderGReport.valid, false);
  assert.ok((olderGReport.diagnostics as Array<{ code: string }>).some(d => d.code === 'INVALID_ENCOUNTER_REF'));
  assert.throws(
    () => callExecutionTool('cardinal_validate_necromance_area_board', {
      apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: 'NB-UNKNOWN-9.9.9',
    }),
    /UNSUPPORTED_EXECUTION_RULESET/,
  );
  assert.throws(
    () => callExecutionTool('cardinal_validate_necromance_area_board', {
      apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: 117,
    }),
    /INVALID_ARGUMENTS/,
  );
});

test('explicit execution declarations and resources preserve older checkpoints and reject producer/shape/version drift', () => {
  assert.equal(EXECUTION_TOOLS.length, 15); const capabilities = executionCapabilities(); assert.equal(capabilities.capabilities.gameGate, 'NOT_READY');
  assert.equal(capabilities.capabilities.openingOldTownGuardhouseArea, true);
  assert.equal(capabilities.capabilities.openingBellTowerRuinsArea, true);
  assert.equal(capabilities.capabilities.openingCollapsedBarracksArea, true);
  assert.equal(capabilities.capabilities.openingInnerOssuaryArea, true);
  assert.equal(capabilities.capabilities.openingExecutionHallArea, true);
  assert.equal(capabilities.capabilities.enemyOnlyCatalogV1, true);
  assert.equal(capabilities.capabilities.regionCompletionRecord, true);
  assert.equal(capabilities.capabilities.equipmentOverhaulStage1, true);
  assert.equal(capabilities.capabilities.equipmentOverhaulStage2, true);
  assert.equal(capabilities.capabilities.monsterVarietyPhase1, true);
  assert.equal(capabilities.published.length, 83);
  assert.deepEqual(capabilities.published
    .filter(edition => edition.capabilities.some(capability => capability === 'RUSTED_TRIUMPHAL_ROAD_REGION'))
    .map(edition => edition.binding.rulesetVersion), [
      NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    ]);
  assert.deepEqual(capabilities.published
    .filter(edition => edition.capabilities.some(capability => capability === 'UNDEAD_DEPLOYMENT_SLOT_2'))
    .map(edition => edition.binding.rulesetVersion), [
      NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    ]);
  assert.deepEqual(capabilities.published
    .filter(edition => edition.capabilities.some(capability => capability === 'UNDEAD_TACTICS_LIST'))
    .map(edition => edition.binding.rulesetVersion), [
      NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    ]);
  assert.deepEqual(capabilities.published
    .filter(edition => edition.capabilities.some(capability => capability === 'SKILL_REFRESH'))
    .map(edition => edition.binding.rulesetVersion), [
      NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    ]);
  assert.deepEqual(capabilities.published
    .filter(edition => edition.capabilities.some(capability => capability === 'GUARD_MEMBRANE_REFRESH'))
    .map(edition => edition.binding.rulesetVersion), [
      NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
      NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
      NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    ]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'OPENING_DISTRICT_BOARD'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_FLOW_VERSION, NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'OPENING_OLD_TOWN_GUARDHOUSE_AREA'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_FACTIONS_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'OPENING_BELL_TOWER_RUINS_AREA'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'OPENING_COLLAPSED_BARRACKS_AREA'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'OPENING_INNER_OSSUARY_AREA'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'OPENING_EXECUTION_HALL_AREA'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'EQUIPMENT_OVERHAUL_STAGE1'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'EQUIPMENT_OVERHAUL_STAGE2'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'BATTLE_REDESIGN_STAGE1'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'MONSTER_VARIETY_PHASE1'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION]);
  assert.deepEqual(capabilities.published.filter(edition => edition.capabilities.some(capability => capability === 'STORY_FORM_LEARNING'))
    .map(edition => edition.binding.rulesetVersion), [NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_EQUIPMENT_AWAKENING_VERSION, NECROMANCE_FACTIONS_AWAKENING_VERSION,
      NECROMANCE_CAMPAIGN_CYCLE_VERSION, NECROMANCE_EQUIPMENT_CYCLE_VERSION, NECROMANCE_FACTIONS_CYCLE_VERSION,
      NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_FACTIONS_GUARDHOUSE_VERSION,
      NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION,
      NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION]);
  capabilities.published[0].capabilities.length = 0; assert.ok(executionCapabilities().published[0].capabilities.length > 0); for (const uri of EXECUTION_RESOURCE_URIS) assert.ok(readExecutionResource(uri));
  const result = callExecutionTool('cardinal_replay_necromance_checkpoint', { apiVersion: '1.0.0', checkpoint }); assert.equal(result.valid, true);
  for (const value of [{ ...auditArgs, apiVersion: '99' }, { ...auditArgs, trials: 1000 }, { ...auditArgs, rulesetVersion: '1.7.0' }, { ...auditArgs, seed: '42' }, { ...auditArgs, mode: 'LEGACY' }]) assert.throws(() => callExecutionTool('cardinal_audit_necromance_combat', value));
  const drift = structuredClone(checkpoint); drift.inventory.wallet.col++; assert.throws(() => callExecutionTool('cardinal_replay_necromance_checkpoint', { apiVersion: '1.0.0', checkpoint: drift }), /SAVE_REPLAY_MISMATCH/);
  assert.throws(() => callExecutionTool('cardinal_get_necromance_execution_capabilities', { apiVersion: '1.0.0', bad: undefined }));
});
test('10-trial smoke is deterministic, replayable from recorded natural setup, and cannot claim 1000-trial completion', () => {
  const report = auditNecromanceCombat(42, 'SMOKE'); assert.equal(report.errors, 0); assert.equal(report.trials, 10); assert.equal(report.passed, true);
  (report.contract.cases[0] as any).minWinRate = 0; assert.equal((readExecutionResource(EXECUTION_RESOURCE_URIS[1]) as any).cases[0].minWinRate, .95); (report.contract.cases[0] as any).minWinRate = .95;
  assert.equal(report.deterministicRepetitions, 2); assert.equal(report.records.length, 10);
  for (const record of report.records) {
    const final = replayNecromanceAuditRecord(report, record); assert.equal(sha256(canonicalJson(final)), record.terminalDigest);
    for (const link of record.linkBreakdown) {
      const base = report.bases[record.baseId]; let state = createNecromanceGame(base.input);
      for (const c of [...base.commands, ...record.setupCommands]) state = applyNecromanceCommand(state, c).save;
      const u = state.actors.undeadById[link.id]; assert.deepEqual(F.undeadStats(u.origin.speciesId, u.growth.level, state.progression.necromancy.level), { base: link.base, linkBps: link.linkBps, effective: link.effective });
    }
  }
  const bad = structuredClone(report.records[1]); bad.commands[0].operation.speciesId = 'NRS_SHELL'; assert.throws(() => replayNecromanceAuditRecord(report, bad));
  const summary = summarizeNecromanceCombatAudit(report); assert.equal(summary.recordSummaries.length, 10); assert.equal('records' in summary, false); assert.match(summary.traceDigest, /^[a-f0-9]{64}$/);
});
test('audit growth fixtures are explicit, do not create individuals and cannot be issued by normal progress', () => {
  const s = createNecromanceGame({ worldId: 'NO_AUDIT', seed: 42, rulesetVersion: NECROMANCE_EXECUTION_VERSION });
  const c = { producerId: 'PLAYER', actionSeq: 1, commandId: 'A', expectedRevision: 0, operation: { kind: 'AUDIT_BATTLE_PROFILE' as const, profileId: 'STANDARD' } };
  assert.throws(() => applyNecromanceCommand(s, c), /AUDIT_SCOPE_REQUIRED/);
  const audit = createNecromanceGame({ ...s.receipts.initial, purpose: 'AUDIT' }); const result = applyNecromanceCommand(audit, c).save;
  assert.deepEqual(result.ownership.ownedIds, []); assert.equal(result.progression.auditProfile!.scope, 'AUDIT_NOT_NORMAL_PROGRESS'); assert.deepEqual(decodeNecromanceSave(result), result);
});
test('CLI output/structured failures match the execution library with no stdout noise', () => {
  const cli = (...args: string[]) => spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  assert.deepEqual(JSON.parse(cli('--list-tools').stdout), EXECUTION_TOOLS);
  const capabilities = cli('--call', 'cardinal_get_necromance_execution_capabilities', '{"apiVersion":"1.0.0"}'); assert.equal(capabilities.status, 0); assert.deepEqual(JSON.parse(capabilities.stdout), executionCapabilities());
  const regionArgs = { apiVersion: '1.0.0', generatorVersion: NECROMANCE_REGIONAL_GENERATOR, depth: 25, seed: 42 };
  const region = cli('--call', 'cardinal_generate_necromance_region', JSON.stringify(regionArgs));
  assert.equal(region.status, 0);
  assert.deepEqual(JSON.parse(region.stdout), callExecutionTool('cardinal_generate_necromance_region', regionArgs));
  const bad = cli('--call', 'cardinal_audit_necromance_combat', JSON.stringify({ ...auditArgs, rulesetVersion: 'unknown' })); assert.notEqual(bad.status, 0); assert.equal(bad.stdout, ''); assert.equal(JSON.parse(bad.stderr).code, 'UNSUPPORTED_EXECUTION_RULESET');
  const invalid = cli('--call', 'cardinal_get_necromance_execution_capabilities', '{'); assert.equal(JSON.parse(invalid.stderr).code, 'INVALID_JSON_INPUT');
});
async function exercise(client: Client) {
  assert.deepEqual((await client.listTools()).tools, EXECUTION_TOOLS);
  assert.deepEqual((await client.listResources()).resources.map(r => r.uri), EXECUTION_RESOURCE_URIS);
  const capabilities = await client.callTool({ name: 'cardinal_get_necromance_execution_capabilities', arguments: { apiVersion: '1.0.0' } }); assert.deepEqual(capabilities.structuredContent, executionCapabilities());
  const predicted = await client.callTool({ name: 'cardinal_predict_necromance_autonomy', arguments: { apiVersion: '1.0.0', checkpoint, actorId: checkpoint.ownership.deployedIds[0] } });
  assert.equal(predicted.isError, undefined); assert.deepEqual(predicted.structuredContent, callExecutionTool('cardinal_predict_necromance_autonomy', { apiVersion: '1.0.0', checkpoint, actorId: checkpoint.ownership.deployedIds[0] }));
  const audit = await client.callTool({ name: 'cardinal_audit_necromance_combat', arguments: auditArgs }); assert.equal(audit.isError, undefined); assert.equal((audit.structuredContent as Record<string, unknown>).trials, 10); assert.equal((audit.structuredContent as Record<string, unknown>).passed, true);
  const refused = await client.callTool({ name: 'cardinal_replay_necromance_checkpoint', arguments: { apiVersion: '1.0.0', checkpoint: { kind: 'AUTHORING_ONLY_NOT_SAVE' } } }); assert.equal(refused.isError, true);
  const opening = createNecromanceGame({ worldId: 'API_OPENING', seed: 42, rulesetVersion: NECROMANCE_OPENING_VERSION });
  const progressArgs = { apiVersion: '1.0.0', checkpoint: opening };
  const progress = await client.callTool({ name: 'cardinal_get_necromance_opening_progress', arguments: progressArgs });
  assert.equal(progress.isError, undefined); assert.deepEqual(progress.structuredContent, callExecutionTool('cardinal_get_necromance_opening_progress', progressArgs));
  assert.equal(capabilities.structuredContent?.latestRulesetVersion, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);
  const executionHallBoard = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition } });
  assert.equal(executionHallBoard.isError, undefined);
  assert.equal((executionHallBoard.structuredContent as Record<string, unknown>).valid, true);
  const executionHallBoardV117 = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: NECROMANCE_OPENING_REGION_G_VERSION } });
  assert.equal(executionHallBoardV117.isError, undefined);
  assert.equal((executionHallBoardV117.structuredContent as Record<string, unknown>).valid, true);
  const executionHallBoardV116 = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: NECROMANCE_OPENING_REGION_EF_VERSION } });
  assert.equal(executionHallBoardV116.isError, undefined);
  assert.equal((executionHallBoardV116.structuredContent as Record<string, unknown>).valid, false);
  assert.ok(((executionHallBoardV116.structuredContent as Record<string, unknown>).diagnostics as Array<{ code: string }>).some(d => d.code === 'INVALID_ENCOUNTER_REF'));
  const executionHallBoardBadVersion = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'REGION_BOSS_AREA', board: necromanceExecutionHallBoardDefinition, rulesetVersion: 'NB-UNKNOWN-9.9.9' } });
  assert.equal(executionHallBoardBadVersion.isError, true);
  const v2Board = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'STANDARD_AREA', board: necromanceOldSluiceBoardDefinitionV2 } });
  assert.equal(v2Board.isError, undefined);
  assert.equal((v2Board.structuredContent as Record<string, unknown>).valid, true);
  const guardhouseBoard = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'STANDARD_AREA', board: necromanceOldTownGuardhouseBoardDefinition } });
  assert.equal(guardhouseBoard.isError, undefined);
  assert.equal((guardhouseBoard.structuredContent as Record<string, unknown>).valid, true);
  const bellTowerBoard = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'STANDARD_AREA', board: necromanceBellTowerRuinsBoardDefinition } });
  assert.equal(bellTowerBoard.isError, undefined);
  assert.equal((bellTowerBoard.structuredContent as Record<string, unknown>).valid, true);
  const v1Board = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'STANDARD_AREA', board: necromanceOldSluiceBoardDefinitionV1 } });
  assert.equal(v1Board.isError, undefined);
  assert.equal((v1Board.structuredContent as Record<string, unknown>).valid, false);
  const nullTileBoard = await client.callTool({ name: 'cardinal_validate_necromance_area_board', arguments: { apiVersion: '1.0.0', profile: 'STANDARD_AREA', board: { areaId: 'NULL_TILE', boardVersion: '1', tiles: [null] } } });
  assert.equal(nullTileBoard.isError, undefined);
  assert.equal((nullTileBoard.structuredContent as Record<string, unknown>).valid, false);
  const world = createNecromanceGame({ worldId: 'API_WORLD', seed: 42, rulesetVersion: NECROMANCE_WORLD_VERSION });
  const worldArgs = { apiVersion: '1.0.0', checkpoint: world };
  const worldProgress = await client.callTool({ name: 'cardinal_get_necromance_opening_progress', arguments: worldArgs });
  assert.equal(worldProgress.isError, undefined);
  assert.deepEqual(worldProgress.structuredContent, callExecutionTool('cardinal_get_necromance_opening_progress', worldArgs));
  const worldView = worldProgress.structuredContent?.world as Record<string, unknown>;
  assert.equal(worldView.tick, 0);
  assert.equal(worldView.report, null);
  assert.equal(worldView.stateChanged, false);
  const latest = createNecromanceGame({ worldId: 'API_CONTACT', seed: 42, rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION });
  const contactArgs = { apiVersion: '1.0.0', checkpoint: latest };
  const contact = await client.callTool({ name: 'cardinal_get_necromance_opening_progress', arguments: contactArgs });
  assert.equal(contact.isError, undefined);
  assert.deepEqual(contact.structuredContent, callExecutionTool('cardinal_get_necromance_opening_progress', contactArgs));
  assert.deepEqual((contact.structuredContent?.world as Record<string, unknown>).contact,
    { canTalk: false, fieldReport: null, report: null, medicine: 0, shop: null, treatment: 0 });
  const regionArgs = { apiVersion: '1.0.0', generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed: 42, depth: 61 };
  const region = await client.callTool({ name: 'cardinal_generate_necromance_region', arguments: regionArgs });
  assert.equal(region.isError, undefined);
  assert.deepEqual(region.structuredContent, callExecutionTool('cardinal_generate_necromance_region', regionArgs));
  const noEx = await client.callTool({ name: 'cardinal_generate_necromance_region', arguments: { ...regionArgs, depth: 100 } });
  assert.equal(noEx.isError, true);
  const regionalBase = createNecromanceGame({ worldId: 'API_REGIONAL', seed: 42, rulesetVersion: NECROMANCE_REGIONAL_VERSION, purpose: 'AUDIT' });
  const regional = applyNecromanceCommand(regionalBase, { producerId: 'API', actionSeq: 1, expectedRevision: 0, commandId: 'CONFIGURE',
    operation: { kind: 'REGIONAL_CONFIGURE', depth: 61, profile: 'STANDARD' } }).save;
  const regionalArgs = { apiVersion: '1.0.0', checkpoint: regional };
  const regionalProgress = await client.callTool({ name: 'cardinal_get_necromance_regional_progress', arguments: regionalArgs });
  assert.equal(regionalProgress.isError, undefined);
  assert.deepEqual(regionalProgress.structuredContent, callExecutionTool('cardinal_get_necromance_regional_progress', regionalArgs));
  const campaign = createNecromanceGame({ worldId: 'API_CAMPAIGN', seed: 42, rulesetVersion: NECROMANCE_CAMPAIGN_COMMANDER_VERSION });
  const campaignArgs = { apiVersion: '1.0.0', checkpoint: campaign };
  const campaignProgress = await client.callTool({ name: 'cardinal_get_necromance_campaign_progress', arguments: campaignArgs });
  assert.equal(campaignProgress.isError, undefined);
  assert.deepEqual(campaignProgress.structuredContent, callExecutionTool('cardinal_get_necromance_campaign_progress', campaignArgs));
  assert.equal(campaignProgress.structuredContent?.canEnter, false);
  assert.equal(campaignProgress.structuredContent?.scope, 'CAMPAIGN_THROUGH_CH12_AND_EX_REVELATION');
  assert.equal(campaignProgress.structuredContent?.exObserved, false);
  assert.equal(campaignProgress.structuredContent?.commanderObserved, false);
  assert.ok(!JSON.stringify(campaignProgress.structuredContent).includes('WATCHER'));
  const wrong = await client.callTool({ name: 'cardinal_get_necromance_opening_progress', arguments: { apiVersion: '1.0.0', checkpoint } }); assert.equal(wrong.isError, true);
  const openingAudit = await client.callTool({ name: 'cardinal_audit_necromance_opening', arguments: { apiVersion: '1.0.0', rulesetVersion: NECROMANCE_OPENING_VERSION, mode: 'SMOKE' } });
  assert.equal(openingAudit.isError, undefined); assert.equal((openingAudit.structuredContent as any).trials, 6); assert.equal((openingAudit.structuredContent as any).passed, true);
  const compiled = await client.callTool({ name: 'cardinal_compile_necromance_story', arguments: { apiVersion: '1.0.0', intent: NecromanceStoryPackage.source() } });
  assert.equal(compiled.isError, undefined);
  const baked = await client.callTool({ name: 'cardinal_bake_necromance_package', arguments: { apiVersion: '1.0.0', compiled: compiled.structuredContent } }); assert.deepEqual(baked.structuredContent, NecromanceStoryPackage.registered());
  const validated = await client.callTool({ name: 'cardinal_validate_necromance_story', arguments: { apiVersion: '1.0.0', artifact: baked.structuredContent } }); assert.equal((validated.structuredContent as any).valid, true);
  const narrative = createNecromanceGame({ worldId: 'API_STORY', seed: 42, rulesetVersion: NECROMANCE_NARRATIVE_VERSION });
  const story = await client.callTool({ name: 'cardinal_project_necromance_story', arguments: { apiVersion: '1.0.0', checkpoint: narrative, view: 'CURRENT' } }); assert.equal((story.structuredContent as any).entries.length, 1);
  const storyAudit = await client.callTool({ name: 'cardinal_audit_necromance_story', arguments: { apiVersion: '1.0.0', rulesetVersion: NECROMANCE_NARRATIVE_VERSION, mode: 'SMOKE' } }); assert.equal(storyAudit.isError, undefined); assert.equal((storyAudit.structuredContent as any).trials, 18); assert.equal((storyAudit.structuredContent as any).passed, true);
  const leak = await client.callTool({ name: 'cardinal_project_necromance_story', arguments: { apiVersion: '1.0.0', checkpoint: narrative, view: 'HISTORY', knownFacts: ['NB_FACT_REMNANT'] } }); assert.equal(leak.isError, true);
  for (const uri of EXECUTION_RESOURCE_URIS) { const r = await client.readResource({ uri }); assert.ok('text' in r.contents[0]); assert.deepEqual(JSON.parse(r.contents[0].text), readExecutionResource(uri)); }
}
test('SDK stdio validates all declared tools, outputs, resources and failures against the published execution contract', async () => {
  const client = new Client({ name: 'execution-stdio', version: '1' });
  try { await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], stderr: 'pipe' })); await exercise(client); } finally { await client.close(); }
});
test('localhost SSE executes the same runtime audit and prediction contracts', async () => {
  const server = await startExecutionSse(0), client = new Client({ name: 'execution-sse', version: '1' });
  try { await client.connect(new SSEClientTransport(new URL('http://127.0.0.1:' + (server.address() as { port: number }).port + '/sse'))); await exercise(client); }
  finally { await client.close(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
test('v4 isolated ineffective-binding and passive-rescue stun boundaries cannot manufacture a contribution or poison damage', () => {
  let s = createNecromanceGame({ worldId: 'V4_BOUNDARY', seed: 42, rulesetVersion: NECROMANCE_EXECUTION_VERSION, purpose: 'AUDIT' }), seq = 0;
  const send = (operation: Operation) => { s = applyNecromanceCommand(s, { producerId: 'BOUNDARY', actionSeq: ++seq, commandId: 'B_' + seq, expectedRevision: s.revision, operation }).save; };
  send({ kind: 'AUDIT_FORM_LEARNING', scenarioId: 'COOPERATION_LEARNED' }); send({ kind: 'DEPART' }); send({ kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE', objective: 'RESCUE', hazard: 'STUN', enemyInitiative: false });
  const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!, rescue = s.combat!.participants.find(p => p.role === 'RESCUE')!;
  enemy.nextAt = 100; const hp = s.inventory.resourcesByOwner[rescue.id].hp;
  s.combat!.control!.statuses.push({ id: 'PASSIVE_STUN', kind: 'STUN', targetId: rescue.id, ownerId: enemy.id, remainingOpportunities: 1, power: 999 });
  send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: enemy.id });
  const form = s.combat!.control!.form!.state; assert.equal(form.kind, 'PREPARING'); if (form.kind === 'PREPARING') assert.equal(form.necromancyActionId, null);
  assert.equal(s.combat!.control!.metrics.interrupts, 0);
  while (s.combat!.activeId !== enemy.id) send({ kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: s.identity.protagonistId });
  assert.equal(s.inventory.resourcesByOwner[rescue.id].hp, hp); assert.equal(s.combat!.control!.skipActorId, null);
});
test('malformed initial checkpoint and invalid SSE port return structured diagnostics', async () => {
  const bad = structuredClone(checkpoint); bad.receipts.initial = null;
  assert.throws(() => callExecutionTool('cardinal_replay_necromance_checkpoint', { apiVersion: '1.0.0', checkpoint: bad }), (e: any) => e.diagnostic?.code === 'INVALID_SHAPE');
  await assert.rejects(startExecutionSse(-1), (e: any) => e.diagnostic?.code === 'INVALID_PORT');
});
test('opening CLI/read API and strict failures preserve normal checkpoints and do not accept old rules or authoring data', () => {
  const opening = createNecromanceGame({ worldId: 'CLI_OPENING', seed: 42, rulesetVersion: NECROMANCE_OPENING_VERSION });
  const args = { apiVersion: '1.0.0', checkpoint: opening }, before = canonicalJson(opening);
  const cli = spawnSync(process.execPath, [entry, '--call', 'cardinal_get_necromance_opening_progress', JSON.stringify(args)], { encoding: 'utf8' });
  assert.equal(cli.status, 0); assert.deepEqual(JSON.parse(cli.stdout), callExecutionTool('cardinal_get_necromance_opening_progress', args)); assert.equal(canonicalJson(opening), before);
  for (const value of [{ apiVersion: '1.0.0', rulesetVersion: 'NB-AUDIT-1.0.0', mode: 'SMOKE' }, { apiVersion: '1.0.0', rulesetVersion: NECROMANCE_OPENING_VERSION, mode: 'LEGACY' }, { apiVersion: '1.0.0', rulesetVersion: NECROMANCE_OPENING_VERSION, mode: 'SMOKE', seed: 42 }]) assert.throws(() => callExecutionTool('cardinal_audit_necromance_opening', value));
});
test('the preserved NB2 audit artifact replays its published v4 state byte-for-byte', () => {
  const raw = gunzipSync(readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb2-04-2026-11-05/run/combat-1000/combat-artifacts/trials.json.gz', import.meta.url)));
  const report = JSON.parse(raw.toString()), record = report.records.find((r: any) => r.caseId === 'INTRO_SOLO');
  assert.equal(report.binding.rulesetVersion, 'NB-AUDIT-1.0.0'); const state = replayNecromanceAuditRecord(report, record);
  assert.equal(sha256(canonicalJson(state)), record.terminalDigest); assert.equal(state.story, undefined); assert.equal(state.schemaVersion, '1.0.0');
});
test('story CLI matches canonical bake and projection; reserved compatibility endpoint and forged inputs stay isolated', () => {
  const cli = (name: string, args: unknown) => spawnSync(process.execPath, [entry, '--call', name, JSON.stringify(args)], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const compiled = cli('cardinal_compile_necromance_story', { apiVersion: '1.0.0', intent: NecromanceStoryPackage.source() }); assert.equal(compiled.status, 0);
  const baked = cli('cardinal_bake_necromance_package', { apiVersion: '1.0.0', compiled: JSON.parse(compiled.stdout) }); assert.equal(baked.status, 0); assert.deepEqual(JSON.parse(baked.stdout), NecromanceStoryPackage.registered());
  const state = createNecromanceGame({ worldId: 'CLI_STORY', seed: 42, rulesetVersion: NECROMANCE_NARRATIVE_VERSION });
  const args = { apiVersion: '1.0.0', checkpoint: state, view: 'HISTORY' }; const projected = cli('cardinal_project_necromance_story', args); assert.equal(projected.status, 0); assert.deepEqual(JSON.parse(projected.stdout), callExecutionTool('cardinal_project_necromance_story', args));
  for (const args of [{ apiVersion: '1.0.0', checkpoint: state, view: 'FUTURE' }, { apiVersion: '1.0.0', checkpoint: state, view: 'CURRENT', viewerId: 'CPU' }]) assert.notEqual(cli('cardinal_project_necromance_story', args).status, 0);
  assert.notEqual(cli('cardinal_bake_necromance_package', { apiVersion: '1.0.0', compiled: { kind: 'AUTHORING_ONLY_NOT_SAVE' } }).status, 0);
});
