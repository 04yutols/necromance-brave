#!/usr/bin/env node
/**
 * Boss win-rate measurement CLI for Necromance Brave (Cardinal Engine / Core Runtime).
 *
 * Usage:
 *   node scripts/measure-necromance-boss.mjs <condition.json> [options]
 *
 * Options:
 *   --workers <N|auto>     Number of worker_threads (default: 2; 1 runs in-process)
 *   --output-dir <DIR>     Override outputDir from condition file
 *   --checkpoint-dir <DIR> Override checkpointDir (default: dist/necromance-verification/measure-cli/checkpoints)
 *   --no-checkpoint        Disable reading/writing arrival checkpoints
 *   --help, -h             Show this usage text and an example condition JSON
 *
 * Example condition JSON:
 *   {
 *     "encounterId": "ENC_BARRACKS_BOSS",
 *     "route": {
 *       "startArea": "A",
 *       "targetArea": "E",
 *       "rounds": { "A": 5, "B": 5, "C": 5, "D": 5, "E": 5 },
 *       "gears": ["budget-max", "zero"],
 *       "zeroGearMode": "paired"
 *     },
 *     "overrides": {
 *       "bossHpBps": 77500
 *     },
 *     "seeds": { "start": 132, "count": 96 },
 *     "policies": ["skill", "spam", "reactive"],
 *     "outputDir": "dist/necromance-verification/measure-cli/example-e"
 *   }
 *
 * Notes:
 * - Omit "overrides" (or set fields to null) to measure canonical production values.
 * - Arrival checkpoints are keyed by schemaVersion, arrivalConstructionVersion,
 *   rulesetVersion, equipmentVersion, balanceVersion, compiled opening/equipment
 *   rulesDigest, target area/encounter/boardVersion, route gear, singleUndead, and
 *   exact area/round sequence.
 * - Operational rule for arrivalConstructionVersion:
 *   Whenever arrival-state construction or route-walking logic changes (such as tile
 *   traversal order, medicine timing, equipment upgrade procedure, or prefix resume
 *   steps in runArea / buyBudgetMaxUpgrades / acquireCheckpoint), bump
 *   the version for the affected walks so stale arrival checkpoints are invalidated.
 * - This CLI does not modify any game balance numbers, specs, or version identifiers.
 */

import { standardBossJobState } from './lib/boss-stat-estimator.mjs';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gunzipSync, gzipSync } from 'node:zlib';

import {
  CardinalProgressionRules,
  NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION,
  NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION,
  NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_OPENING_BOSS_BREAK_VERSION,
  NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
  NecromanceEquipmentRules,
  necromanceEquipmentTuning,
  NecromanceExecutionRules,
  NecromanceRules,
  SeededPRNG,
  SyllableNameGenerator,
  canonicalJson,
  depthGrowthForVersion,
  getRegisteredRegions,
  getRegisteredRegion,
  getRegisteredRegionArea,
  regionEditions,
  openingBalanceForRegionEdition,
  isDefinitionQuestEnabledForVersion,
  isDefinitionAreaEnabledForVersion,
  hasNecromanceBattleRedesignStage2,
  hasNecromanceDemonFormAllJobs,
  necromanceEquippableAbilitiesForLevel,
  necromanceSkillSlotLimit,
  necromanceTacticPreset,
  necromanceBarracksHuntRules,
  necromanceOpeningRequestRules,
  necromanceRoadEliteHuntRules,
  necromanceRoadSidepathRules,
  necromanceSluiceEliteHuntRules,
  openingBalanceBattleRedesignStage1Definition,
  openingBalanceBattleRedesignStage2Definition,
  openingBalanceRustedTriumphalRoadArea01TuningDefinition,
  openingBalanceRustedTriumphalRoadFullRegionDefinition,
  openingBalanceRustedTriumphalRoadStage1Definition,
  openingBalanceRtrQuestsFullDefinition,
  openingBalanceBossBreakDefinition,
  openingBalanceEquipmentStage2Definition,
  resolveOpeningGrowth,
  sha256,
} from '../packages/cardinal-engine/dist/index.js';
import {
  actorStats, initialJobProgression, jobThresholds, necromanceJobs, necromanceJobEdition,
  applyNecromanceCommand,
  createNecromanceGame,
  getNecromanceOpeningBoard,
  necromanceDeploymentLimit,
} from '../packages/core-runtime/dist/index.js';
import {
  evaluateOpeningBalanceBattle,
  openingBalanceDistribution,
  openingBalanceWinRateInterval,
} from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { regionGGrowthBossMatrix } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceMatrix.js';
import {
  OpeningBalanceRun,
  applyBudgetMaxEquipment,
  prepareCollapsedRoad,
} from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceRoutes.js';
import {
  assertBindingsMatchPlanVersions,
  validatePlanVersions,
} from './lib/edition-update-plan.mjs';
import {
  buildConditionReuseKey,
  buildSeedReuseKey,
  indexReusableResults,
  lookupReusableSeed,
  matchResultReuseIdentity,
} from './lib/measure-boss-reuse.mjs';

export { buildConditionReuseKey, buildSeedReuseKey, matchResultReuseIdentity };

export const MEASURE_CLI_SCHEMA_VERSION = '1.0.0';
// Bump this version whenever arrival-state construction / route-walking logic changes
// (tile traversal order, medicine usage position, upgrade procedure, prefix resume steps, etc.)
// so stale cached arrival checkpoints are never reused.
export const ARRIVAL_CONSTRUCTION_VERSION = '1.4.0';
export const DEFAULT_WORKERS = 2;
export const DEFAULT_CHECKPOINT_DIR = 'dist/necromance-verification/measure-cli/checkpoints';
export const SUPPORTED_POLICIES = ['skill', 'spam', 'reactive', 'mixed', 'guard', 'order'];
export const SUPPORTED_GEARS = ['budget-max', 'zero', 'fixed-normal-max', 'passive-ref'];
export const SUPPORTED_ZERO_GEAR_MODES = ['paired', 'route'];
export const SUPPORTED_PASSIVE_RARITIES = ['RARE', 'EPIC', 'FLOOR_UNIQUE'];
export const SUPPORTED_ROUTE_MODES = ['route', 'standard'];

// The walk establishes arrival. Each measurement then builds a fixed party
// at the target level + 1, capped by the region.
export const STANDARD_STATE_VERSION = '1.2.0';
const STANDARD_UNDEAD_SPECIES = ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR'];
const LEGACY_STANDARD_WALK_LEVEL = 15;
const STANDARD_ARRIVAL_VERSION = '1.13.0';

// Definition-driven region areas (region definition files) are appended after the
// Fallen Capital areas A-G, in region entry-level order (the registry itself is
// keyed by region id, which is not progression order). The measurement route
// therefore walks A-G first (clearing the capital, which unlocks the definition
// region) and then each implemented definition area up to the target, crossing
// the depth gate boss at the end of the last depth-1 region before entering the
// first depth-2 region. The area code of a
// definition area is its areaId. Boss multipliers stay in the balance definition;
// the definition file only supplies the board, boss tile, and growth route.
const DEFINITION_AREA_SPECS = [...getRegisteredRegions()]
  .sort((a, b) => a.region.levelBand.entryLevel - b.region.levelBand.entryLevel)
  .flatMap(entry =>
    [...entry.implementedAreaIds]
      .sort((a, b) =>
        entry.region.areas.find(s => s.areaId === a).order -
        entry.region.areas.find(s => s.areaId === b).order)
      .map(areaId => {
        const definitionArea = entry.areasById[areaId];
        const skeleton = entry.region.areas.find(s => s.areaId === areaId);
        return {
          kind: 'definition-boss',
          area: areaId,
          areaId,
          regionId: entry.region.regionId,
          order: skeleton.order,
          entryLevel: skeleton.entryLevel,
          targetLevel: skeleton.targetLevel,
          boardVersion: definitionArea.boardVersion,
          tile: definitionArea.bossTileId,
          definitionId: definitionArea.boss.encounterId,
          defaultRounds: definitionArea.growth.targetRuns,
          definitionArea,
        };
      }),
  );
const DEFINITION_QUEST_SPECS = getRegisteredRegions().flatMap(entry =>
  entry.quests
    .filter(quest => quest.kind === 'ELITE_HUNT' && quest.encounter)
    .map(quest => {
      const areaSpec = DEFINITION_AREA_SPECS.find(spec => spec.areaId === quest.areaId);
      return {
        ...areaSpec,
        kind: 'definition-quest',
        tile: quest.tileId,
        definitionId: quest.encounter.id,
        requestId: quest.id,
        entryFrom: quest.entryFrom,
        quest,
        combatRules: quest.encounter.combat,
      };
    }),
);
const ALL_AREA_SPECS = [...regionGGrowthBossMatrix, ...DEFINITION_AREA_SPECS];
const AREA_ORDER = ALL_AREA_SPECS.map(spec => spec.area);
const AREA_SPEC_BY_CODE = new Map(ALL_AREA_SPECS.map(spec => [spec.area, spec]));
const AREA_CODE_BY_ID = new Map(ALL_AREA_SPECS.map(spec => [spec.areaId, spec.area]));
const BOSS_SPEC_BY_ENCOUNTER = new Map(
  ALL_AREA_SPECS.map(spec => [spec.definitionId, { ...spec, kind: spec.kind ?? 'boss' }]),
);
for (const spec of DEFINITION_AREA_SPECS) {
  const door = spec.definitionArea.depthBoss;
  if (door) BOSS_SPEC_BY_ENCOUNTER.set(door.encounterId, {
    ...spec, definitionId: door.encounterId, tile: door.tileId, depthBoss: true,
  });
}
const ELITE_REQUEST_SPECS = [
  {
    kind: 'elite-request',
    area: 'B',
    areaId: 'OLD_SLUICE',
    boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
    tile: necromanceSluiceEliteHuntRules.tileId,
    definitionId: necromanceSluiceEliteHuntRules.encounter.id,
    requestId: necromanceSluiceEliteHuntRules.id,
    combatRules: necromanceSluiceEliteHuntRules.combat,
    defaultLegs: [
      { area: 'A', areaId: 'COLLAPSED_ROAD', rounds: 5, boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION, questGoal: 'Q1_AND_CLEAR_A' },
      { area: 'B', areaId: 'OLD_SLUICE', rounds: 1, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION, questGoal: 'Q2_SLUICE_ELITE' },
    ],
  },
  {
    kind: 'elite-request',
    area: 'A',
    areaId: 'COLLAPSED_ROAD',
    boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
    tile: necromanceRoadEliteHuntRules.tileId,
    definitionId: necromanceRoadEliteHuntRules.encounter.id,
    requestId: necromanceRoadEliteHuntRules.id,
    combatRules: necromanceRoadEliteHuntRules.combat,
    defaultLegs: [
      { area: 'A', areaId: 'COLLAPSED_ROAD', rounds: 5, boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION, questGoal: 'Q1_AND_CLEAR_A' },
      { area: 'B', areaId: 'OLD_SLUICE', rounds: 1, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION, questGoal: 'Q2_SLUICE_ELITE' },
      { area: 'A', areaId: 'COLLAPSED_ROAD', rounds: 1, boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION, questGoal: 'Q3_ROAD_ELITE' },
    ],
  },
];
const ELITE_SPEC_BY_ENCOUNTER = new Map(ELITE_REQUEST_SPECS.map(spec => [spec.definitionId, spec]));
const DEFINITION_QUEST_SPEC_BY_ENCOUNTER = new Map(DEFINITION_QUEST_SPECS.map(spec => [spec.definitionId, spec]));
const ENCOUNTER_SPEC_BY_ID = new Map([...BOSS_SPEC_BY_ENCOUNTER.entries(), ...ELITE_SPEC_BY_ENCOUNTER.entries(), ...DEFINITION_QUEST_SPEC_BY_ENCOUNTER.entries()]);
const AREA_EXIT_TILE = {
  A: 'exit',
  B: 'sluice_exit',
  C: 'guardhouse_exit',
  D: 'c_exit',
  E: 'barracks_exit',
  F: 'ossuary_exit',
  G: 'execution_exit',
  ...Object.fromEntries(DEFINITION_AREA_SPECS.map(spec => [spec.area, spec.definitionArea.exitTileId])),
};

// Both versions use the same elite request definitions in the runtime.
const CANONICAL_ELITE_COMBAT = Object.fromEntries(
  ELITE_REQUEST_SPECS.map(spec => [spec.definitionId, { ...spec.combatRules }]),
);

function measurementRules(rulesetVersion, equipmentVersion, balance, campaignVersion) {
  const bindings = {
    rulesetVersion,
    equipmentVersion,
    balanceVersion: balance.version,
    openingRulesDigest: NecromanceExecutionRules.binding(rulesetVersion).rulesDigest,
    equipmentRulesDigest: NecromanceExecutionRules.binding(equipmentVersion).rulesDigest,
    ...(campaignVersion ? {
      campaignVersion,
      campaignRulesDigest: NecromanceExecutionRules.binding(campaignVersion).rulesDigest,
    } : {}),
  };
  return { bindings, balance, productionBalance: structuredClone(balance) };
}

const MEASUREMENT_RULE_FACTORIES = {
  'equipment-stage2': () => measurementRules(
    NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
    NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    openingBalanceEquipmentStage2Definition,
  ),
  stage1: () => measurementRules(
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION,
    openingBalanceBattleRedesignStage1Definition,
    NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION,
  ),
  stage2: () => measurementRules(
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
    NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
    openingBalanceBattleRedesignStage2Definition,
    NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  ),
  'rtr-stage1': () => measurementRules(
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    openingBalanceRustedTriumphalRoadStage1Definition,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  ),
  'rtr-area01-tuning': () => measurementRules(
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    openingBalanceRustedTriumphalRoadArea01TuningDefinition,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  ),
  'rtr-full-region': () => measurementRules(
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    openingBalanceRustedTriumphalRoadFullRegionDefinition,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  ),
  'rtr-quests-full': () => measurementRules(
    NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION,
    NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
    openingBalanceRtrQuestsFullDefinition,
    NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,
  ),
  'boss-break': () => measurementRules(
    NECROMANCE_OPENING_BOSS_BREAK_VERSION,
    NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
    openingBalanceBossBreakDefinition,
    NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION,
  ),
};
for (const { versions } of regionEditions) {
  MEASUREMENT_RULE_FACTORIES[versions.supply] = () => measurementRules(
    versions.supply, versions.equipment, openingBalanceForRegionEdition(versions.supply), versions.campaign,
  );
}
const MEASUREMENT_RULE_CACHE = new Map();
function getMeasurementRules(ruleset) {
  let cached = MEASUREMENT_RULE_CACHE.get(ruleset);
  if (!cached) {
    const factory = MEASUREMENT_RULE_FACTORIES[ruleset];
    if (!factory) throw new Error(`Unknown ruleset: ${ruleset}`);
    cached = factory();
    MEASUREMENT_RULE_CACHE.set(ruleset, cached);
  }
  return cached;
}

function normalizeAreaCode(value, fieldName) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${fieldName} must be a non-empty area code (${AREA_ORDER.join(', ')}) or areaId.`);
  }
  const trimmed = value.trim();
  if (AREA_SPEC_BY_CODE.has(trimmed)) return trimmed;
  if (AREA_CODE_BY_ID.has(trimmed)) return AREA_CODE_BY_ID.get(trimmed);
  throw new Error(
    `Unknown ${fieldName} "${value}". Supported areas: ${AREA_ORDER.map(c => `${c} (${AREA_SPEC_BY_CODE.get(c).areaId})`).join(', ')}.`,
  );
}

function parsePositiveInt(value, fieldName) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${fieldName} must be a positive safe integer (got ${JSON.stringify(value)}).`);
  }
  return value;
}

export function resolveWorkerCount(value, fallback = DEFAULT_WORKERS) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'string' && value.trim().toLowerCase() === 'auto') {
    return Math.max(1, availableParallelism());
  }
  const numeric = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return parsePositiveInt(numeric, 'workers');
}

function parseOptionalBps(value, fieldName) {
  if (value === undefined || value === null) return null;
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${fieldName} must be a positive safe integer in basis points or null (got ${JSON.stringify(value)}).`);
  }
  return value;
}

function parseOptionalBoundedInt(value, fieldName, min, max) {
  if (value === undefined || value === null) return null;
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${fieldName} must be a safe integer in ${min}..${max} or null (got ${JSON.stringify(value)}).`);
  }
  return value;
}

function parsePassivePlusLevel(value, spec, areaId, equipmentVersion, fieldName) {
  const maxPlus = NecromanceEquipmentRules.maxPlusFor(spec, equipmentVersion, areaId);
  if (value === undefined || value === null || value === 'max') return maxPlus;
  if (!Number.isSafeInteger(value) || value < 0 || value > maxPlus) {
    throw new Error(`${fieldName} must be "max" or an integer in 0..${maxPlus} (got ${JSON.stringify(value)}).`);
  }
  return value;
}

function normalizePassiveRef(rawPassiveRef, areaId, equipmentVersion) {
  if (!rawPassiveRef || typeof rawPassiveRef !== 'object' || Array.isArray(rawPassiveRef)) {
    throw new Error('route.passiveRef must be an object when "passive-ref" is included in route.gears.');
  }
  const normalizedItems = [];
  const usedSlots = new Set();

  if (Array.isArray(rawPassiveRef.items)) {
    if (rawPassiveRef.items.length === 0 || rawPassiveRef.items.length > NECROMANCE_EQUIPMENT_SLOTS.length) {
      throw new Error(`route.passiveRef.items must contain 1..${NECROMANCE_EQUIPMENT_SLOTS.length} entries.`);
    }
    for (let i = 0; i < rawPassiveRef.items.length; i++) {
      const entry = rawPassiveRef.items[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error(`route.passiveRef.items[${i}] must be an object.`);
      }
      const { slot, archetype, rarity = 'RARE', plusLevel } = entry;
      if (!NECROMANCE_EQUIPMENT_SLOTS.includes(slot)) {
        throw new Error(`Invalid slot "${slot}" in route.passiveRef.items[${i}]. Supported: ${NECROMANCE_EQUIPMENT_SLOTS.join(', ')}.`);
      }
      if (usedSlots.has(slot)) {
        throw new Error(`Duplicate slot "${slot}" in route.passiveRef.items.`);
      }
      usedSlots.add(slot);
      if (!NECROMANCE_EQUIPMENT_ARCHETYPES.includes(archetype)) {
        throw new Error(`Invalid archetype "${archetype}" in route.passiveRef.items[${i}]. Supported: ${NECROMANCE_EQUIPMENT_ARCHETYPES.join(', ')}.`);
      }
      if (!SUPPORTED_PASSIVE_RARITIES.includes(rarity)) {
        throw new Error(`Invalid rarity "${rarity}" in route.passiveRef.items[${i}]. Passive reference items require: ${SUPPORTED_PASSIVE_RARITIES.join(', ')}.`);
      }
      const resolvedPlus = parsePassivePlusLevel(plusLevel, { archetype, rarity }, areaId, equipmentVersion, `route.passiveRef.items[${i}].plusLevel`);
      const sample = NecromanceEquipmentRules.buildItem({
        id: `PASSIVE_REF_PREVIEW_${slot}`,
        slot,
        archetype,
        rarity,
        depth: 1,
        plusLevel: resolvedPlus,
        rulesetVersion: equipmentVersion,
        areaId,
      });
      normalizedItems.push({
        slot,
        archetype,
        rarity,
        plusLevel: resolvedPlus,
        signaturePassive: sample.signaturePassive,
      });
    }
  } else {
    const { archetype, rarity = 'RARE', slots, count, plusLevel } = rawPassiveRef;
    if (!NECROMANCE_EQUIPMENT_ARCHETYPES.includes(archetype)) {
      throw new Error(`Invalid route.passiveRef.archetype "${archetype}". Supported: ${NECROMANCE_EQUIPMENT_ARCHETYPES.join(', ')}.`);
    }
    if (!SUPPORTED_PASSIVE_RARITIES.includes(rarity)) {
      throw new Error(`Invalid route.passiveRef.rarity "${rarity}". Passive reference items require: ${SUPPORTED_PASSIVE_RARITIES.join(', ')}.`);
    }
    let candidateSlots;
    if (slots !== undefined) {
      if (!Array.isArray(slots) || slots.length === 0) {
        throw new Error(`route.passiveRef.slots must be a non-empty array of slots (${NECROMANCE_EQUIPMENT_SLOTS.join(', ')}).`);
      }
      for (const s of slots) {
        if (!NECROMANCE_EQUIPMENT_SLOTS.includes(s)) {
          throw new Error(`Invalid slot "${s}" in route.passiveRef.slots.`);
        }
        if (usedSlots.has(s)) {
          throw new Error(`Duplicate slot "${s}" in route.passiveRef.slots.`);
        }
        usedSlots.add(s);
      }
      candidateSlots = [...slots];
    } else {
      candidateSlots = [...NECROMANCE_EQUIPMENT_SLOTS];
    }
    const resolvedCount = count !== undefined ? parsePositiveInt(count, 'route.passiveRef.count') : (slots !== undefined ? candidateSlots.length : 1);
    if (resolvedCount > candidateSlots.length) {
      throw new Error(`route.passiveRef.count (${resolvedCount}) exceeds available slots (${candidateSlots.length}).`);
    }
    const chosenSlots = candidateSlots.slice(0, resolvedCount);
    const resolvedPlus = parsePassivePlusLevel(plusLevel, { archetype, rarity }, areaId, equipmentVersion, 'route.passiveRef.plusLevel');
    for (const slot of chosenSlots) {
      const sample = NecromanceEquipmentRules.buildItem({
        id: `PASSIVE_REF_PREVIEW_${slot}`,
        slot,
        archetype,
        rarity,
        depth: 1,
        plusLevel: resolvedPlus,
        rulesetVersion: equipmentVersion,
        areaId,
      });
      normalizedItems.push({
        slot,
        archetype,
        rarity,
        plusLevel: resolvedPlus,
        signaturePassive: sample.signaturePassive,
      });
    }
  }

  return {
    baseGear: 'fixed-normal-max',
    items: normalizedItems,
  };
}

function parseSeeds(rawSeeds) {
  if (Array.isArray(rawSeeds)) {
    if (rawSeeds.length === 0) throw new Error('seeds array must not be empty.');
    const seeds = rawSeeds.map((v, i) => {
      if (!Number.isSafeInteger(v) || v < 0) {
        throw new Error(`seeds[${i}] must be a non-negative safe integer (got ${JSON.stringify(v)}).`);
      }
      return v;
    });
    if (new Set(seeds).size !== seeds.length) {
      throw new Error('seeds array must contain distinct integers.');
    }
    const sorted = [...seeds].sort((a, b) => a - b);
    const contiguous = sorted.every((s, idx) => idx === 0 || s === sorted[idx - 1] + 1);
    return {
      list: seeds,
      count: seeds.length,
      start: sorted[0],
      end: sorted[sorted.length - 1],
      contiguous,
    };
  }
  if (rawSeeds && typeof rawSeeds === 'object') {
    const start = rawSeeds.start;
    const count = rawSeeds.count;
    if (!Number.isSafeInteger(start) || start < 0) {
      throw new Error(`seeds.start must be a non-negative safe integer (got ${JSON.stringify(start)}).`);
    }
    parsePositiveInt(count, 'seeds.count');
    const list = Array.from({ length: count }, (_, i) => start + i);
    return {
      list,
      count,
      start,
      end: start + count - 1,
      contiguous: true,
    };
  }
  throw new Error('seeds must be an object { "start": <int>, "count": <int> } or a non-empty array of integers.');
}

// Explicit measurement-only assumption, shared by all policies and gear variants.
export function standardJob(value, version) {
  if (value == null) return undefined;
  const allowAllTiers = hasNecromanceDemonFormAllJobs(version);
  const jobDef = typeof value?.id === 'string' ? necromanceJobs[value.id] : undefined;
  const tierAllowed = jobDef && (allowAllTiers || jobDef.tier === 2);
  const maxStars = jobDef ? jobThresholds[jobDef.tier].length : 0;
  if (!necromanceJobEdition(version) || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !['id', 'stars', 'demon'].includes(k)) ||
      !tierAllowed ||
      !Number.isInteger(value.stars) || value.stars < 1 || value.stars > maxStars ||
      typeof value.demon !== 'boolean') {
    throw new Error(allowAllTiers
      ? 'overrides.job requires edition 1.83.0+ and {id: valid job, stars: 1..7, demon: boolean}'
      : 'overrides.job requires edition 1.56.0 and {id: tier-2 job, stars: 1..7, demon: boolean}');
  }
  return { id: value.id, stars: value.stars, demon: value.demon };
}

export function standardUndeadSpecies(value, standard) {
  if (value === undefined || value === null) return undefined;
  if (!standard) {
    throw new Error('overrides.undeadSpecies requires route.mode "standard".');
  }
  if (!Array.isArray(value)) {
    throw new Error('overrides.undeadSpecies must be an array of species IDs.');
  }
  if (value.length !== standard.undeadSpecies.length) {
    throw new Error(
      `overrides.undeadSpecies length (${value.length}) must match standard party slot count (${standard.undeadSpecies.length}).`,
    );
  }
  const normalized = [];
  for (let i = 0; i < value.length; i++) {
    const speciesId = value[i];
    if (typeof speciesId !== 'string' || !SPECIES_ABILITY_BY_ID.has(speciesId)) {
      throw new Error(
        `Invalid species ID ${JSON.stringify(speciesId)} in overrides.undeadSpecies[${i}]. Supported: ${[...SPECIES_ABILITY_BY_ID.keys()].join(', ')}.`,
      );
    }
    normalized.push(speciesId);
  }
  return normalized;
}

export function standardStateFor(bossSpec, rulesetVersion) {
  const { region, skeleton } = getRegisteredRegionArea(bossSpec.areaId);
  const level = Math.min(region.levelBand.levelCap, skeleton.targetLevel + 1);
  let slots = openingBalanceRustedTriumphalRoadStage1Definition.deployment.maxUndead;
  for (let prior = region; prior; prior = getRegisteredRegion(prior.unlock.requiresRegionClear)?.region) {
    for (const unlock of prior.deploymentUnlocks) {
      const clearedArea = prior.areas.find(area => area.areaId === unlock.afterAreaClear);
      if ((prior !== region || clearedArea.order < skeleton.order) &&
          isDefinitionAreaEnabledForVersion(unlock.afterAreaClear, rulesetVersion)) {
        slots = Math.max(slots, unlock.slots);
      }
    }
  }
  const undeadSpecies = STANDARD_UNDEAD_SPECIES.slice(0, slots);
  const equippable = new Set(necromanceEquippableAbilitiesForLevel(level, rulesetVersion));
  const guard = equippable.has('NRA_BURIAL_GUARD') ? 'NRA_BURIAL_GUARD' : equippable.has('NRA_FOUNDRY_AEGIS') ? 'NRA_FOUNDRY_AEGIS' : 'NRA_HERO_GUARD';
  const bind = [...equippable].reverse().find(id => id.endsWith('_WEDGE')) ?? 'NRA_BIND';
  const loadout = ['NRA_HERO_BREAK', guard, bind].filter(id => equippable.has(id));
  for (const id of ['NRA_BASIN_ORDER', 'NRA_RIDGE_ORDER', 'NRA_FOREST_ORDER', 'NRA_CITY_ORDER', 'NRA_GRAVEKEEPER_ORDER', 'NRA_FERRY_ORDER', 'NRA_HAMLET_ORDER', 'NRA_PILGRIM_ORDER', 'NRA_ALL_JOBS_ORDER', 'NRA_SUCCESSOR_ORDER', 'NRA_EMPLOYER_ORDER', 'NRA_ARTISAN_ORDER', 'NRA_ALL_NAMES_ORDER', 'NRA_NAME_ORDER', 'NRA_HAUL_ORDER', 'NRA_FUNERAL_ORDER', 'NRA_COUNTER_ORDER', 'NRA_TRIUMPH_ORDER']) {
    if (equippable.has(id) && loadout.length < necromanceSkillSlotLimit(level)) loadout.push(id);
  }
  const linkPoints = Math.max(0, level - 5);
  return {
    version: STANDARD_STATE_VERSION,
    level,
    undeadSpecies,
    undeadLevel: level,
    linkAllocation: { hpPoints: linkPoints, atkPoints: linkPoints, defPoints: linkPoints },
    loadout,
    gear: 'fixed-normal-max',
  };
}

export function normalizeCondition(raw, cliOptions = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Condition file must contain a JSON object.');
  }

  const rawExpectedVersions = raw.expectedVersions ?? raw.planVersions ?? null;
  const expectedVersions = rawExpectedVersions
    ? validatePlanVersions(rawExpectedVersions, 'expectedVersions')
    : null;
  if (typeof raw.ruleset === 'string' && raw.ruleset.trim().toLowerCase() === 'latest') {
    throw new Error('ruleset must pin an explicit version ID (not "latest"); supply expectedVersions from the update plan.');
  }
  const ruleset = raw.ruleset === undefined
    ? (expectedVersions ? expectedVersions.supply : 'equipment-stage2')
    : raw.ruleset;
  if (typeof ruleset !== 'string' || !Object.hasOwn(MEASUREMENT_RULE_FACTORIES, ruleset)) {
    throw new Error(`ruleset must be one of: ${Object.keys(MEASUREMENT_RULE_FACTORIES).join(', ')}.`);
  }
  const { bindings, productionBalance } = getMeasurementRules(ruleset);
  if (expectedVersions) {
    assertBindingsMatchPlanVersions(bindings, expectedVersions, 'expectedVersions');
  }
  const { bossGuard } = productionBalance;
  const encounterId = raw.encounterId;
  if (typeof encounterId !== 'string' || !ENCOUNTER_SPEC_BY_ID.has(encounterId)) {
    throw new Error(
      `Unknown encounterId "${encounterId}". Supported encounters: ${[...ENCOUNTER_SPEC_BY_ID.keys()].join(', ')}.`,
    );
  }
  const bossSpec = ENCOUNTER_SPEC_BY_ID.get(encounterId);
  const isRegionEdition = regionEditions.some(edition => edition.versions.supply === ruleset);
  if (bossSpec.kind === 'definition-boss' && !isRegionEdition && ruleset !== 'rtr-stage1' && ruleset !== 'rtr-area01-tuning' && ruleset !== 'rtr-full-region' && ruleset !== 'rtr-quests-full' && ruleset !== 'boss-break') {
    throw new Error(
      `encounterId ${encounterId} is a definition-region boss and requires "ruleset": "rtr-stage1", "rtr-area01-tuning", "rtr-full-region", "rtr-quests-full", or "boss-break" ` +
      `(the region only unlocks under those version sets; got "${ruleset}").`,
    );
  }
  if (bossSpec.kind === 'definition-quest' && !isRegionEdition && ruleset !== 'rtr-quests-full' && ruleset !== 'boss-break') {
    throw new Error(
      `encounterId ${encounterId} is a definition-region quest hunt and requires "ruleset": "rtr-quests-full" or "boss-break" (got "${ruleset}").`,
    );
  }
  if (isRegionEdition && bossSpec.kind === 'definition-quest' &&
      !isDefinitionQuestEnabledForVersion(bossSpec.quest.id, bindings.rulesetVersion)) {
    throw new Error(`Quest ${bossSpec.quest.id} is not enabled under ruleset ${ruleset}.`);
  }
  if ((bossSpec.kind === 'definition-boss' || isRegionEdition && bossSpec.kind === 'definition-quest') && !isDefinitionAreaEnabledForVersion(bossSpec.areaId, bindings.rulesetVersion)) {
    throw new Error(
      `encounterId ${encounterId} (${bossSpec.areaId}) is not unlocked under ruleset "${ruleset}" (${bindings.rulesetVersion}); use "ruleset": "rtr-full-region".`,
    );
  }
  if (isRegionEdition && (bossSpec.kind === 'definition-boss' || bossSpec.kind === 'definition-quest')) {
    const regionEntry = getRegisteredRegion(bossSpec.regionId);
    if (!regionEntry) {
      throw new Error(`Region ${bossSpec.regionId} for ${encounterId} is not registered.`);
    }
    if (regionEntry.region.depth > 1) {
      const growth = depthGrowthForVersion(bindings.rulesetVersion).find(g => g.depth === regionEntry.region.depth);
      if (!growth || growth.levelCap < regionEntry.region.levelBand.levelCap) {
        throw new Error(
          `Depth ${regionEntry.region.depth} growth is missing or below region levelCap (${regionEntry.region.levelBand.levelCap}) under ruleset "${ruleset}".`,
        );
      }
    }
    const visitedRegions = new Set();
    let prereq = regionEntry.region.unlock.requiresRegionClear;
    while (prereq && prereq !== 'NR_FALLEN_CAPITAL') {
      if (visitedRegions.has(prereq)) {
        throw new Error(`Circular region prerequisite chain involving ${prereq}.`);
      }
      visitedRegions.add(prereq);
      const prereqEntry = getRegisteredRegion(prereq);
      if (!prereqEntry) {
        throw new Error(`Prerequisite region ${prereq} for ${bossSpec.regionId} is not registered.`);
      }
      if (!isDefinitionAreaEnabledForVersion(prereqEntry.region.clearAreaId, bindings.rulesetVersion)) {
        throw new Error(
          `Prerequisite region ${prereq} (${prereqEntry.region.clearAreaId}) for ${encounterId} is not unlocked under ruleset "${ruleset}".`,
        );
      }
      prereq = prereqEntry.region.unlock.requiresRegionClear;
    }
  }

  const rawRoute = raw.route ?? {};
  if (typeof rawRoute !== 'object' || Array.isArray(rawRoute)) {
    throw new Error('route must be an object when provided.');
  }

  const startArea = rawRoute.startArea !== undefined ? normalizeAreaCode(rawRoute.startArea, 'route.startArea') : 'A';
  if (startArea !== 'A') {
    throw new Error(
      `route.startArea="${rawRoute.startArea}" is not supported directly: runtime area unlocks require starting from A (COLLAPSED_ROAD). ` +
      'To skip re-walking earlier areas, enable checkpoints (default) which automatically reuse cached prefix checkpoints.',
    );
  }

  const targetArea = rawRoute.targetArea !== undefined ? normalizeAreaCode(rawRoute.targetArea, 'route.targetArea') : bossSpec.area;
  if (targetArea !== bossSpec.area) {
    throw new Error(
      `route.targetArea (${targetArea}) does not match encounterId ${encounterId} (which belongs to area ${bossSpec.area} / ${bossSpec.areaId}).`,
    );
  }

  const visibleRouteAreas = isRegionEdition
    ? AREA_ORDER.filter(code => AREA_SPEC_BY_CODE.get(code).kind !== 'definition-boss' ||
      isDefinitionAreaEnabledForVersion(code, bindings.rulesetVersion))
    : AREA_ORDER;
  const rawLegs = rawRoute.legs;
  const rawRounds = rawRoute.rounds;
  if (rawLegs !== undefined && rawRounds !== undefined) {
    throw new Error('route.legs and route.rounds cannot be specified together; use route.legs for multi-leg sequences.');
  }

  let steps;
  if (rawLegs !== undefined) {
    if (!Array.isArray(rawLegs) || rawLegs.length === 0) {
      throw new Error('route.legs must be a non-empty array of { area, rounds } objects.');
    }
    const parsedLegs = rawLegs.map((entry, idx) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error(`route.legs[${idx}] must be an object.`);
      }
      const code = normalizeAreaCode(entry.area, `route.legs[${idx}].area`);
      const areaSpec = AREA_SPEC_BY_CODE.get(code);
      const rounds = parsePositiveInt(entry.rounds, `route.legs[${idx}].rounds`);
      return {
        area: code,
        areaId: areaSpec.areaId,
        rounds,
      };
    });
    if (parsedLegs[0].area !== 'A') {
      throw new Error(`route.legs[0].area must be "A" (got "${parsedLegs[0].area}").`);
    }
    if (parsedLegs.at(-1).area !== targetArea) {
      throw new Error(`route.legs[${parsedLegs.length - 1}].area (${parsedLegs.at(-1).area}) must match targetArea (${targetArea}).`);
    }
    if (bossSpec.kind === 'elite-request') {
      const expectedAreas = bossSpec.defaultLegs.map(leg => leg.area);
      const actualAreas = parsedLegs.map(leg => leg.area);
      if (actualAreas.length !== expectedAreas.length || actualAreas.some((a, i) => a !== expectedAreas[i])) {
        throw new Error(
          `route.legs for ${encounterId} must follow area sequence ${expectedAreas.join(' -> ')} (got ${actualAreas.join(' -> ')}).`,
        );
      }
      if (parsedLegs[0].rounds < 5) {
        throw new Error(
          `route.legs[0].rounds for ${encounterId} must be at least 5 so Area A clears Q1 and Guardian Gate to unlock Area B (got ${parsedLegs[0].rounds}).`,
        );
      }
      steps = parsedLegs.map((leg, i) => ({
        ...leg,
        boardVersion: bossSpec.defaultLegs[i].boardVersion,
        questGoal: bossSpec.defaultLegs[i].questGoal,
      }));
    } else {
      const targetIndex = visibleRouteAreas.indexOf(targetArea);
      const expectedAreas = visibleRouteAreas.slice(0, targetIndex + 1);
      const actualAreas = parsedLegs.map(leg => leg.area);
      if (actualAreas.length !== expectedAreas.length || actualAreas.some((a, i) => a !== expectedAreas[i])) {
        throw new Error(
          `route.legs for ${encounterId} must follow area sequence ${expectedAreas.join(' -> ')} (got ${actualAreas.join(' -> ')}).`,
        );
      }
      steps = parsedLegs;
    }
  } else {
    const roundsObj = rawRounds ?? {};
    if (typeof roundsObj !== 'object' || Array.isArray(roundsObj)) {
      throw new Error('route.rounds must be an object mapping area code or areaId to positive integer round counts.');
    }
    const customRoundsByCode = {};
    for (const [key, value] of Object.entries(roundsObj)) {
      const code = normalizeAreaCode(key, `route.rounds.${key}`);
      customRoundsByCode[code] = parsePositiveInt(value, `route.rounds.${key}`);
    }
    if (bossSpec.kind === 'elite-request') {
      if (customRoundsByCode.A !== undefined && customRoundsByCode.A < 5) {
        throw new Error(
          `route.rounds.A for ${encounterId} must be at least 5 so Area A clears Q1 and Guardian Gate to unlock Area B (got ${customRoundsByCode.A}).`,
        );
      }
      steps = bossSpec.defaultLegs.map((leg, idx) => ({
        ...leg,
        rounds: (idx === 0 && customRoundsByCode.A !== undefined)
          ? customRoundsByCode.A
          : (leg.area === 'B' && customRoundsByCode.B !== undefined)
            ? customRoundsByCode.B
            : leg.rounds,
      }));
    } else {
      const targetIndex = visibleRouteAreas.indexOf(targetArea);
      const pathAreas = visibleRouteAreas.slice(0, targetIndex + 1);
      steps = pathAreas.map(code => {
        const spec = AREA_SPEC_BY_CODE.get(code);
        const defaultRounds = spec.defaultRounds ?? resolveOpeningGrowth(spec.areaId).targetRuns;
        return {
          area: code,
          areaId: spec.areaId,
          rounds: customRoundsByCode[code] ?? defaultRounds,
        };
      });
    }
  }

  let rawGears = rawRoute.gears;
  if (rawGears === undefined && rawRoute.gear !== undefined) {
    rawGears = [rawRoute.gear];
  }
  if (rawGears === undefined) {
    rawGears = ['budget-max'];
  }
  if (!Array.isArray(rawGears) || rawGears.length === 0) {
    throw new Error(`route.gears must be a non-empty array containing values from: ${SUPPORTED_GEARS.join(', ')}.`);
  }
  const gears = [];
  for (const g of rawGears) {
    if (!SUPPORTED_GEARS.includes(g)) {
      throw new Error(`Unknown gear "${g}" in route.gears. Supported: ${SUPPORTED_GEARS.join(', ')}.`);
    }
    if (!gears.includes(g)) gears.push(g);
  }

  const zeroGearMode = rawRoute.zeroGearMode ?? 'paired';
  if (!SUPPORTED_ZERO_GEAR_MODES.includes(zeroGearMode)) {
    throw new Error(`Unknown route.zeroGearMode "${zeroGearMode}". Supported: ${SUPPORTED_ZERO_GEAR_MODES.join(', ')}.`);
  }

  const routeMode = rawRoute.mode ?? 'route';
  if (!SUPPORTED_ROUTE_MODES.includes(routeMode)) {
    throw new Error(`Unknown route.mode "${routeMode}". Supported: ${SUPPORTED_ROUTE_MODES.join(', ')}.`);
  }
  let standard = null;
  if (routeMode === 'standard') {
    if (bossSpec.kind !== 'definition-boss' && bossSpec.kind !== 'definition-quest') {
      throw new Error(
        `route.mode "standard" is only supported for definition-region bosses and quest hunts (got ${encounterId}).`,
      );
    }
    if (zeroGearMode === 'route') {
      throw new Error('route.mode "standard" does not support route.zeroGearMode "route"; use "paired".');
    }
    standard = standardStateFor(bossSpec, bindings.rulesetVersion);
  }

  const singleUndead = routeMode === 'standard' ? false : (rawRoute.singleUndead ?? true);
  if (typeof singleUndead !== 'boolean') {
    throw new Error('route.singleUndead must be a boolean.');
  }

  const passiveRef = gears.includes('passive-ref')
    ? normalizePassiveRef(rawRoute.passiveRef, bossSpec.areaId, bindings.equipmentVersion)
    : rawRoute.passiveRef !== undefined
      ? normalizePassiveRef(rawRoute.passiveRef, bossSpec.areaId, bindings.equipmentVersion)
      : null;

  const rawOverrides = raw.overrides ?? {};
  if (typeof rawOverrides !== 'object' || Array.isArray(rawOverrides)) {
    throw new Error('overrides must be an object when provided.');
  }
  const parseOptionalActionPattern = (val, label) => {
    if (val === undefined || val === null) return null;
    if (!Array.isArray(val) || val.length === 0 || val.some(step => step !== 'HEAVY' && step !== 'ATTACK')) {
      throw new Error(`${label} must be a non-empty array of 'HEAVY' | 'ATTACK'.`);
    }
    return [...val];
  };
  const parseOptionalFrenzyStages = (val, label) => {
    if (val === undefined || val === null) return null;
    if (!Array.isArray(val)) throw new Error(`${label} must be an array.`);
    const allowedStageKeys = new Set([
      'directAttackPowerBonusBps', 'actionPattern', 'windupReductionCounts',
      'enemyWaitScaleBps', 'tickDamageBps', 'breakThresholdScaleBps', 'bindDelayScaleBps',
    ]);
    return val.map((st, idx) => {
      if (!st || typeof st !== 'object' || Array.isArray(st)) {
        throw new Error(`${label}[${idx}] must be an object.`);
      }
      for (const key of Object.keys(st)) {
        if (!allowedStageKeys.has(key)) {
          throw new Error(`Unknown key "${key}" in ${label}[${idx}]. Supported: ${[...allowedStageKeys].join(', ')}.`);
        }
      }
      const directAttackPowerBonusBps = parseOptionalBoundedInt(st.directAttackPowerBonusBps, `${label}[${idx}].directAttackPowerBonusBps`, 0, 100000);
      const windupReductionCounts = parseOptionalBoundedInt(st.windupReductionCounts, `${label}[${idx}].windupReductionCounts`, 0, 100);
      const actionPattern = parseOptionalActionPattern(st.actionPattern, `${label}[${idx}].actionPattern`);
      if (directAttackPowerBonusBps === null || windupReductionCounts === null || actionPattern === null) {
        throw new Error(`${label}[${idx}] requires directAttackPowerBonusBps, windupReductionCounts, and actionPattern.`);
      }
      const enemyWaitScaleBps = parseOptionalBoundedInt(st.enemyWaitScaleBps, `${label}[${idx}].enemyWaitScaleBps`, 100, 10000);
      const tickDamageBps = parseOptionalBoundedInt(st.tickDamageBps, `${label}[${idx}].tickDamageBps`, 0, 5000);
      const breakThresholdScaleBps = parseOptionalBoundedInt(st.breakThresholdScaleBps, `${label}[${idx}].breakThresholdScaleBps`, 10000, 100000);
      const bindDelayScaleBps = parseOptionalBoundedInt(st.bindDelayScaleBps, `${label}[${idx}].bindDelayScaleBps`, 0, 10000);
      return {
        directAttackPowerBonusBps,
        actionPattern,
        windupReductionCounts,
        ...(enemyWaitScaleBps !== null ? { enemyWaitScaleBps } : {}),
        ...(tickDamageBps !== null ? { tickDamageBps } : {}),
        ...(breakThresholdScaleBps !== null ? { breakThresholdScaleBps } : {}),
        ...(bindDelayScaleBps !== null ? { bindDelayScaleBps } : {}),
      };
    });
  };
  const job = standardJob(rawOverrides.job, bindings.rulesetVersion);
  if (job && !standard) throw new Error('overrides.job requires standard mode');
  if (job) standard.job = job;
  const undeadSpecies = standardUndeadSpecies(rawOverrides.undeadSpecies, standard);
  if (undeadSpecies) standard.undeadSpecies = [...undeadSpecies];
  const allowedOverrideKeys = new Set([
    'job',
    'undeadSpecies',
    'bossHpBps', 'bossAttackBps', 'bossDefBps',
    'guardReductionBps', 'guardDurationCounts', 'guardIntervalActions', 'guardWait',
    'breakThresholdMaxHpBps', 'breakBindGaugeRatioBps', 'breakBindGaugeDexScaleBps',
    'breakBindDelayBaseCounts', 'breakGuardAbsorbCapBps', 'breakGuardAbsorbCapHeavyBps', 'breakGuardPowerScale',
    'breakWeakPointDamageBonusBps',
    'bossActionPattern', 'bossDirectAttackPowerBps',
    'frenzyTriggerHeroTurns', 'frenzyStageIntervalHeroTurns', 'frenzyMinWindupCounts', 'frenzyStages',
  ]);
  for (const key of Object.keys(rawOverrides)) {
    if (!allowedOverrideKeys.has(key)) {
      throw new Error(`Unknown override key "${key}". Supported: ${[...allowedOverrideKeys].join(', ')}.`);
    }
  }
  const overrides = {
    ...(job ? { job } : {}),
    ...(undeadSpecies ? { undeadSpecies } : {}),
    bossHpBps: parseOptionalBps(rawOverrides.bossHpBps, 'overrides.bossHpBps'),
    bossAttackBps: parseOptionalBps(rawOverrides.bossAttackBps, 'overrides.bossAttackBps'),
    bossDefBps: parseOptionalBps(rawOverrides.bossDefBps, 'overrides.bossDefBps'),
    guardReductionBps: parseOptionalBoundedInt(rawOverrides.guardReductionBps, 'overrides.guardReductionBps', 1, 9999),
    guardDurationCounts: parseOptionalBoundedInt(rawOverrides.guardDurationCounts, 'overrides.guardDurationCounts', 1, 10000),
    guardIntervalActions: parseOptionalBoundedInt(rawOverrides.guardIntervalActions, 'overrides.guardIntervalActions', 2, 100),
    guardWait: parseOptionalBoundedInt(rawOverrides.guardWait, 'overrides.guardWait', 1, 1000),
    breakThresholdMaxHpBps: parseOptionalBoundedInt(rawOverrides.breakThresholdMaxHpBps, 'overrides.breakThresholdMaxHpBps', 1, 10000),
    breakBindGaugeRatioBps: parseOptionalBoundedInt(rawOverrides.breakBindGaugeRatioBps, 'overrides.breakBindGaugeRatioBps', 0, 10000),
    breakBindGaugeDexScaleBps: parseOptionalBoundedInt(rawOverrides.breakBindGaugeDexScaleBps, 'overrides.breakBindGaugeDexScaleBps', 0, 100000),
    breakBindDelayBaseCounts: parseOptionalBoundedInt(rawOverrides.breakBindDelayBaseCounts, 'overrides.breakBindDelayBaseCounts', 0, 100),
    breakGuardAbsorbCapBps: parseOptionalBoundedInt(rawOverrides.breakGuardAbsorbCapBps, 'overrides.breakGuardAbsorbCapBps', 1, 10000),
    breakGuardAbsorbCapHeavyBps: parseOptionalBoundedInt(rawOverrides.breakGuardAbsorbCapHeavyBps, 'overrides.breakGuardAbsorbCapHeavyBps', 1, 10000),
    breakGuardPowerScale: parseOptionalBoundedInt(rawOverrides.breakGuardPowerScale, 'overrides.breakGuardPowerScale', 1, 100),
    breakWeakPointDamageBonusBps: parseOptionalBoundedInt(rawOverrides.breakWeakPointDamageBonusBps, 'overrides.breakWeakPointDamageBonusBps', 0, 100000),
    bossActionPattern: parseOptionalActionPattern(rawOverrides.bossActionPattern, 'overrides.bossActionPattern'),
    bossDirectAttackPowerBps: parseOptionalBoundedInt(rawOverrides.bossDirectAttackPowerBps, 'overrides.bossDirectAttackPowerBps', 1, 100000),
    frenzyTriggerHeroTurns: parseOptionalBoundedInt(rawOverrides.frenzyTriggerHeroTurns, 'overrides.frenzyTriggerHeroTurns', 0, 300),
    frenzyStageIntervalHeroTurns: parseOptionalBoundedInt(rawOverrides.frenzyStageIntervalHeroTurns, 'overrides.frenzyStageIntervalHeroTurns', 0, 100),
    frenzyMinWindupCounts: parseOptionalBoundedInt(rawOverrides.frenzyMinWindupCounts, 'overrides.frenzyMinWindupCounts', 1, 100),
    frenzyStages: parseOptionalFrenzyStages(rawOverrides.frenzyStages, 'overrides.frenzyStages'),
  };
  const hasBreakOverrides = overrides.breakThresholdMaxHpBps !== null ||
    overrides.breakBindGaugeRatioBps !== null || overrides.breakBindGaugeDexScaleBps !== null ||
    overrides.breakBindDelayBaseCounts !== null || overrides.breakGuardAbsorbCapBps !== null ||
    overrides.breakGuardAbsorbCapHeavyBps !== null || overrides.breakGuardPowerScale !== null;
  if (hasBreakOverrides && ruleset !== 'boss-break') {
    throw new Error(`Break overrides are only supported for ruleset "boss-break" (got "${ruleset}").`);
  }
  const hasWeakPointOverrides = overrides.breakWeakPointDamageBonusBps !== null;
  if (hasWeakPointOverrides && !productionBalance.breakWeakPoint) {
    throw new Error(`breakWeakPointDamageBonusBps override is only supported for rulesets with breakWeakPoint (got "${ruleset}").`);
  }
  const hasBreakFOverrides = overrides.bossActionPattern !== null ||
    overrides.bossDirectAttackPowerBps !== null ||
    overrides.frenzyTriggerHeroTurns !== null ||
    overrides.frenzyStageIntervalHeroTurns !== null ||
    overrides.frenzyMinWindupCounts !== null ||
    overrides.frenzyStages !== null;
  if (hasBreakFOverrides && !productionBalance.bossBreakF) {
    throw new Error(`Break-F overrides are only supported for rulesets with bossBreakF (got "${ruleset}").`);
  }
  const hasGuardOverrides = overrides.guardReductionBps !== null || overrides.guardDurationCounts !== null ||
    overrides.guardIntervalActions !== null || overrides.guardWait !== null;
  if (hasGuardOverrides && !bossGuard[encounterId]) {
    throw new Error(`Guard overrides are only supported for encounters with a canonical bossGuard definition (not "${encounterId}").`);
  }

  const seeds = parseSeeds(raw.seeds);

  const rawPolicies = raw.policies ?? ['skill', 'spam', 'reactive'];
  if (!Array.isArray(rawPolicies) || rawPolicies.length === 0) {
    throw new Error(`policies must be a non-empty array containing values from: ${SUPPORTED_POLICIES.join(', ')}.`);
  }
  const policies = [];
  for (const p of rawPolicies) {
    if (!SUPPORTED_POLICIES.includes(p)) {
      throw new Error(`Unknown policy "${p}". Supported: ${SUPPORTED_POLICIES.join(', ')}.`);
    }
    if (!policies.includes(p)) policies.push(p);
  }

  const outputDir = cliOptions.outputDir ?? raw.outputDir;
  if (typeof outputDir !== 'string' || !outputDir.trim()) {
    throw new Error('outputDir is required (in condition file or via --output-dir).');
  }

  const checkpointEnabled = cliOptions.noCheckpoint ? false : (raw.useCheckpoints ?? true);
  const checkpointDir = cliOptions.checkpointDir ?? raw.checkpointDir ?? DEFAULT_CHECKPOINT_DIR;
  if (checkpointEnabled && (typeof checkpointDir !== 'string' || !checkpointDir.trim())) {
    throw new Error('checkpointDir must be a non-empty string when checkpoints are enabled.');
  }

  const workers = resolveWorkerCount(cliOptions.workers ?? raw.workers ?? DEFAULT_WORKERS);

  const rawReuseDirs = [];
  for (const src of [raw.reuseDirs, cliOptions.reuseDirs]) {
    if (!src) continue;
    const list = Array.isArray(src) ? src : [src];
    for (const entry of list) {
      if (typeof entry !== 'string') continue;
      for (const piece of entry.split(',')) {
        const trimmed = piece.trim();
        if (trimmed) rawReuseDirs.push(trimmed);
      }
    }
  }
  const reuseDirs = [...new Set(rawReuseDirs)];

  const parseTimingMs = (val, envVal) => {
    const candidate = val !== undefined && val !== null && val !== '' ? val : envVal;
    if (candidate === undefined || candidate === null || candidate === '') return null;
    const n = Number(candidate);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`Timing value must be a non-negative finite number (got ${JSON.stringify(candidate)}).`);
    }
    return Math.round(n);
  };
  const ciWaitMs = parseTimingMs(cliOptions.ciWaitMs ?? raw.timing?.ciWaitMs, process.env.MEASURE_CI_WAIT_MS);
  const buildMs = parseTimingMs(cliOptions.buildMs ?? raw.timing?.buildMs, process.env.MEASURE_BUILD_MS);

  const stage1Elite = productionBalance.eliteCombat?.[encounterId];
  const questCombat = bossSpec.kind === 'definition-quest' ? bossSpec.combatRules : undefined;
  const canonicalElite = stage1Elite ?? (questCombat
    ? { hpBps: questCombat.hpBps ?? 10000, attackBps: questCombat.attackBps ?? 10000, finalDefBps: 10000 }
    : CANONICAL_ELITE_COMBAT[encounterId]);
  const productionBps = canonicalElite
    ? {
        bossHpBps: (questCombat ? productionBalance.bossHpBps[encounterId] : undefined) ?? canonicalElite.hpBps,
        bossAttackBps: (questCombat ? productionBalance.bossAttackBps[encounterId] : undefined) ?? canonicalElite.attackBps,
        bossDefBps: stage1Elite?.finalDefBps ?? productionBalance.bossDefBps[encounterId] ?? 10000,
      }
    : {
        bossHpBps: productionBalance.bossHpBps[encounterId] ?? null,
        bossAttackBps: productionBalance.bossAttackBps[encounterId] ?? null,
        bossDefBps: productionBalance.bossDefBps[encounterId] ?? null,
      };
  const effectiveBps = {
    bossHpBps: overrides.bossHpBps ?? productionBps.bossHpBps,
    bossAttackBps: overrides.bossAttackBps ?? productionBps.bossAttackBps,
    bossDefBps: overrides.bossDefBps ?? productionBps.bossDefBps,
  };
  const productionGuard = bossGuard[encounterId] ? { ...bossGuard[encounterId] } : null;
  const effectiveGuard = productionGuard ? {
    reductionBps: overrides.guardReductionBps ?? productionGuard.reductionBps,
    durationCounts: overrides.guardDurationCounts ?? productionGuard.durationCounts,
    intervalActions: overrides.guardIntervalActions ?? productionGuard.intervalActions,
    guardWait: overrides.guardWait ?? productionGuard.guardWait,
  } : null;
  const productionBreak = productionBalance.bossBreak ? { ...productionBalance.bossBreak } : null;
  const effectiveBreak = productionBreak ? {
    thresholdMaxHpBps: overrides.breakThresholdMaxHpBps ?? productionBreak.thresholdMaxHpBps,
    bindGaugeRatioBps: overrides.breakBindGaugeRatioBps ?? productionBreak.bindGaugeRatioBps,
    bindGaugeDexScaleBps: overrides.breakBindGaugeDexScaleBps ?? productionBreak.bindGaugeDexScaleBps,
    bindDelayBaseCounts: overrides.breakBindDelayBaseCounts ?? productionBreak.bindDelayBaseCounts,
    guardAbsorbCapBps: overrides.breakGuardAbsorbCapBps ?? productionBreak.guardAbsorbCapBps,
    guardAbsorbCapHeavyBps: overrides.breakGuardAbsorbCapHeavyBps ?? productionBreak.guardAbsorbCapHeavyBps,
    guardPowerScale: overrides.breakGuardPowerScale ?? productionBreak.guardPowerScale,
  } : null;

  const productionBreakWeakPoint = productionBalance.breakWeakPoint ? { ...productionBalance.breakWeakPoint } : null;
  const effectiveBreakWeakPoint = productionBreakWeakPoint ? {
    damageBonusBps: overrides.breakWeakPointDamageBonusBps ?? productionBreakWeakPoint.damageBonusBps,
  } : null;

  const productionBossBreakF = productionBalance.bossBreakF
    ? {
        actionPattern: [...(productionBalance.bossBreakF.bossActionPattern?.[encounterId] ?? productionBalance.bossBreakF.defaultActionPattern)],
        directAttackPowerBps: productionBalance.bossBreakF.bossDirectAttackPowerBps?.[encounterId] ?? productionBalance.bossBreakF.defaultDirectAttackPowerBps,
        decisionIndexedPattern: productionBalance.bossBreakF.decisionIndexedPattern,
        frenzy: productionBalance.bossBreakF.frenzy
          ? structuredClone({
              ...productionBalance.bossBreakF.frenzy,
              ...(productionBalance.bossBreakF.bossFrenzy?.[encounterId] ?? {}),
            })
          : null,
      }
    : null;
  const effectiveBossBreakF = productionBossBreakF
    ? {
        actionPattern: overrides.bossActionPattern ?? productionBossBreakF.actionPattern,
        directAttackPowerBps: overrides.bossDirectAttackPowerBps ?? productionBossBreakF.directAttackPowerBps,
        decisionIndexedPattern: productionBossBreakF.decisionIndexedPattern,
        frenzy: productionBossBreakF.frenzy
          ? {
              triggerHeroTurns: overrides.frenzyTriggerHeroTurns ?? productionBossBreakF.frenzy.triggerHeroTurns,
              stageIntervalHeroTurns: overrides.frenzyStageIntervalHeroTurns ?? productionBossBreakF.frenzy.stageIntervalHeroTurns,
              minWindupCounts: overrides.frenzyMinWindupCounts ?? productionBossBreakF.frenzy.minWindupCounts,
              stages: overrides.frenzyStages ?? productionBossBreakF.frenzy.stages,
            }
          : null,
      }
    : null;

  const arrivalConstructionVersion = arrivalVersionFor(routeMode, bossSpec);

  return {
    schemaVersion: MEASURE_CLI_SCHEMA_VERSION,
    arrivalConstructionVersion,
    ruleset,
    version: bindings,
    ...(expectedVersions ? { expectedVersions } : {}),
    encounterId,
    target: {
      encounterId,
      area: bossSpec.area,
      areaId: bossSpec.areaId,
      boardVersion: bossSpec.boardVersion,
      tile: bossSpec.tile,
    },
    route: {
      startArea,
      targetArea,
      steps,
      gears,
      zeroGearMode,
      singleUndead,
      ...(routeMode === 'standard' ? { mode: routeMode, standard } : {}),
      ...(passiveRef ? { passiveRef } : {}),
    },
    tuning: {
      usesOverrides: Boolean(job) || Boolean(undeadSpecies) || overrides.bossHpBps !== null || overrides.bossAttackBps !== null || overrides.bossDefBps !== null || hasGuardOverrides || hasBreakOverrides || hasWeakPointOverrides || hasBreakFOverrides,
      productionBps,
      overrides,
      effectiveBps,
      productionGuard,
      effectiveGuard,
      productionBreak,
      effectiveBreak,
      ...(productionBreakWeakPoint ? { productionBreakWeakPoint, effectiveBreakWeakPoint } : {}),
      ...(productionBossBreakF ? { productionBossBreakF, effectiveBossBreakF } : {}),
    },
    seeds,
    policies,
    outputDir,
    checkpoints: {
      enabled: checkpointEnabled,
      dir: checkpointDir,
    },
    reuseDirs,
    timing: {
      ciWaitMs,
      buildMs,
    },
    workers,
  };
}

function arrivalVersionFor(mode, spec) {
  if (spec.depthBoss) return '1.12.0';
  if (mode === 'standard') return STANDARD_ARRIVAL_VERSION;
  return spec.kind === 'definition-quest' ? '1.5.0' : ARRIVAL_CONSTRUCTION_VERSION;
}

export function buildCheckpointIdentity({
  area,
  encounterId,
  stepIndex,
  steps,
  routeGear,
  singleUndead,
  bindings = getMeasurementRules('equipment-stage2').bindings,
  arrivalConstructionVersion,
  arrivalMode = 'route',
  standardState = null,
}) {
  const areaSpec = AREA_SPEC_BY_CODE.get(area);
  if (!areaSpec) throw new Error(`Unknown area code: ${area}`);
  const resolvedEncounterId = encounterId ?? areaSpec.definitionId;
  const spec = ENCOUNTER_SPEC_BY_ID.get(resolvedEncounterId);
  if (!spec) throw new Error(`Unknown encounterId: ${resolvedEncounterId}`);
  const resolvedStepIndex = stepIndex !== undefined
    ? stepIndex
    : spec.kind === 'elite-request'
      ? steps.length - 1
      : AREA_ORDER.indexOf(area);
  const prefixSteps = steps.slice(0, resolvedStepIndex + 1).map(step => ({
    area: step.area,
    areaId: step.areaId,
    rounds: step.rounds,
    ...(step.boardVersion ? { boardVersion: step.boardVersion } : {}),
    ...(step.questGoal ? { questGoal: step.questGoal } : {}),
  }));
  const identity = {
    schemaVersion: MEASURE_CLI_SCHEMA_VERSION,
    arrivalConstructionVersion: arrivalConstructionVersion ??
      arrivalVersionFor(arrivalMode, spec),
    rulesetVersion: bindings.rulesetVersion,
    equipmentVersion: bindings.equipmentVersion,
    balanceVersion: bindings.balanceVersion,
    openingRulesDigest: bindings.openingRulesDigest,
    equipmentRulesDigest: bindings.equipmentRulesDigest,
    ...(bindings.campaignVersion ? {
      campaignVersion: bindings.campaignVersion,
      campaignRulesDigest: bindings.campaignRulesDigest,
    } : {}),
    targetArea: area,
    encounterId: spec.definitionId,
    boardVersion: spec.boardVersion,
    routeGear,
    singleUndead,
    // Standard-state checkpoints carry their mode and fixed state so they can
    // never be confused with conventional route checkpoints. Route-mode
    // boss identities stay independent of the standard checkpoint version.
    ...(arrivalMode === 'standard' ? { arrivalMode, standardState } : {}),
    routeSteps: prefixSteps,
  };
  const hash = sha256(canonicalJson(identity)).slice(0, 16);
  return {
    identity,
    hash,
    dirName: `${area}-${spec.definitionId}-${routeGear}-${hash}`,
  };
}

function writeAtomic(filePath, bufferOrString) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  writeFileSync(tmp, bufferOrString);
  try {
    renameSync(tmp, filePath);
  } catch (error) {
    rmSync(tmp, { force: true });
    throw error;
  }
}

function readCheckpoint(checkpointDir, descriptor, seed) {
  const file = join(checkpointDir, descriptor.dirName, `seed-${seed}.json.gz`);
  if (!existsSync(file)) return null;
  const parsed = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'));
  if (parsed.checkpointKey !== descriptor.hash || parsed.seed !== seed || !parsed.before || !parsed.entry) {
    throw new Error(`Corrupt or mismatched checkpoint file: ${file}`);
  }
  return { before: parsed.before, entry: parsed.entry };
}

function writeCheckpoint(checkpointDir, descriptor, seed, checkpoint) {
  const dir = join(checkpointDir, descriptor.dirName);
  mkdirSync(dir, { recursive: true });
  const manifestPath = join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    writeAtomic(manifestPath, JSON.stringify(descriptor.identity, null, 2) + '\n');
  }
  const file = join(dir, `seed-${seed}.json.gz`);
  const payload = JSON.stringify({
    checkpointKey: descriptor.hash,
    seed,
    before: checkpoint.before,
    entry: checkpoint.entry,
  });
  writeAtomic(file, gzipSync(Buffer.from(payload, 'utf8'), { level: 1 }));
}

function buyBudgetMaxUpgrades(run) {
  applyBudgetMaxEquipment(run, undefined);
}

const SPECIES_ABILITY_BY_ID = new Map(
  NecromanceRules.snapshot().species.map(species => [species.id, species.abilityId]),
);

// Boost the route walk to the target region's cap. Deployment still follows
// runtime unlocks, and the measured party is normalized at the boss tile.
class StandardOpeningBalanceRun extends OpeningBalanceRun {
  constructor(save, walkLevel) {
    super(save);
    this.walkLevel = walkLevel;
  }

  boostParty() {
    const s = this.save;
    s.progression.hero = { level: this.walkLevel, xp: 0 };
    s.progression.necromancy = { level: this.walkLevel, xp: 0 };
    for (const id of s.ownership.ownedIds) {
      s.actors.undeadById[id].growth = { level: this.walkLevel, xp: 0 };
    }
    for (const id of [s.identity.protagonistId, ...s.ownership.ownedIds]) {
      if (s.actors.undeadById[id]?.dispersedExpeditionId) continue;
      const stats = actorStats(s, id);
      s.inventory.resourcesByOwner[id] = { hp: stats.maxHp, sp: stats.maxSp };
    }
  }

  clear(choice = 'MATERIAL') {
    // Build a roster through actual body bindings on extended walks.
    const needsRoster = this.walkLevel > LEGACY_STANDARD_WALK_LEVEL &&
      this.save.ownership.ownedIds.length < STANDARD_UNDEAD_SPECIES.length;
    // Regional standard walks clear prefix battles with the skill policy:
    // the reactive policy drags high-DEF prefix bosses past the operation
    // cap (ABORT) even at the region level cap, so no seed reaches later areas.
    super.clear(needsRoster ? 'ACQUIRE' : choice,
      this.walkLevel > LEGACY_STANDARD_WALK_LEVEL ? 'skill' : 'reactive');
  }

  prepare(withoutUndead = false) {
    for (const id of this.save.ownership.ownedIds) {
      if (this.save.actors.undeadById[id].dispersedExpeditionId !== null) {
        this.send({ kind: 'RECONSTRUCT', individualId: id });
      }
    }
    this.boostParty();
    this.syncStage2Loadout();
    if (this.walkLevel > LEGACY_STANDARD_WALK_LEVEL) {
      // Prefix bosses are production-strength; the walk party needs the same
      // fully enhanced common gear the standard state assumes, otherwise it
      // cannot clear earlier areas and no seed reaches the target.
      this.save.inventory.wallet = { col: 10000000, researchRemnants: 100000 };
      applyBudgetMaxEquipment(this, undefined);
      this.boostParty();
    }
    const limit = necromanceDeploymentLimit(this.save);
    this.send({
      kind: 'PREPARE',
      deployedIds: withoutUndead ? [] : this.save.ownership.ownedIds.slice(0, limit),
      core: 'DOMINION',
    });
    this.send({ kind: 'RECOVER' });
  }
}

// Retain the board and route evidence needed by the real boss entry command.
export function normalizeStandardArrival(before, condition) {
  const standard = condition.route.standard;
  const s = structuredClone(before);
  const heroId = s.identity.protagonistId;
  s.identity.prngStates.combat = s.identity.seed;
  s.progression.hero = { level: standard.level, xp: 0 };
  s.progression.necromancy = { level: standard.level, xp: 0 };
  s.progression.core = 'DOMINION';
  s.progression.linkAllocation = { ...standard.linkAllocation };
  if (s.progression.formLearning !== undefined) s.progression.formLearning = null;
  if (standard.job) {
    const { id, stars, demon } = standard.job;
    const tier = necromanceJobs[id].tier;
    s.progression.jobs = depthGrowthForVersion(s.rules.rulesetVersion).some(g => g.depth === 5)
      ? standardBossJobState(id, stars)
      : { ...initialJobProgression(), gate: Math.max(2, tier), current: id, points: { [id]: jobThresholds[tier][stars - 1] } };
    s.progression.formLearning = demon ? { sourceResultId: 'STANDARD_JOB_FORM', scope: 'AUDIT_NOT_STORY_PROGRESS' } : null;
  }
  s.progression.training = { learned: [], lessonResults: [], loadout: { skills: [...standard.loadout] } };

  const undeadById = {};
  const deployedIds = standard.undeadSpecies.map((speciesId, index) => {
    const key = sha256(canonicalJson([s.worldId, condition.target.areaId, index])).slice(0, 24);
    const individualId = `N_standard_${key}`;
    undeadById[individualId] = {
      individualId,
      coreId: `N_standard_core_${key}`,
      name: SyllableNameGenerator.generateCharacterName(new SeededPRNG(parseInt(key.slice(0, 8), 16))),
      origin: {
        kind: 'ECOLOGICAL_MONSTER', speciesId,
        encounterId: `N_standard_encounter_${key}`, bodyId: `N_standard_body_${key}`,
        opportunityId: `N_standard_opportunity_${key}`, victoryResultId: `N_standard_victory_${key}`,
      },
      growth: { level: standard.undeadLevel, xp: 0 },
      policy: 'ASSAULT', favorite: false, dispersedExpeditionId: null,
      tactics: necromanceTacticPreset(SPECIES_ABILITY_BY_ID.get(speciesId)),
    };
    return individualId;
  });
  s.actors = { undeadById, releasedIds: [] };
  s.ownership = { ownedIds: [...deployedIds], deployedIds, opportunities: [] };
  const partyIds = [heroId, ...deployedIds];
  const depth = getRegisteredRegionArea(condition.target.areaId).region.depth;
  const items = fixedNormalMaxItems(s, depth, condition.target.areaId);
  const equipped = Object.fromEntries(items.map(item => [item.slot, item.id]));
  s.inventory.equipment = {
    items,
    equipped,
    lottery: {
      unlockedDepth: depth,
      cachedBaseUniqueRate: Math.min(necromanceEquipmentTuning.maxBaseUniqueRate,
        (Math.floor(depth / 10) + 1) * necromanceEquipmentTuning.baseUniqueRatePerMilestone),
      uniquePityPoints: 0,
    },
  };
  s.inventory.weapon = { id: equipped.WEAPON, depth };
  s.inventory.resourcesByOwner = {};
  for (const id of partyIds) {
    const stats = actorStats(s, id);
    s.inventory.resourcesByOwner[id] = { hp: stats.maxHp, sp: stats.maxSp };
  }
  return s;
}

function runArea(run, step, { isTarget, routeGear, bindings, targetSpec = null }) {
  const { area, rounds: targetRounds, boardVersion, questGoal } = step;
  const spec = AREA_SPEC_BY_CODE.get(area);
  let captured = null;

  const roadA = () => {
    run.prepare();
    run.send({
      kind: 'OPENING_MOVE',
      destinationId: 'D1_ENTRY',
      ...(boardVersion ? { boardVersion } : {}),
    });
    run.step('wolf');
    run.clear();
    run.step('refuge');
    run.send({ kind: 'RECOVER' });
  };

  const enterStandard = (areaId) => {
    run.send({
      kind: 'OPENING_ENTER_AREA',
      areaId,
      ...(boardVersion ? { boardVersion } : {}),
    });
  };

  const handleBossTile = (targetSpec = spec) => {
    const before = structuredClone(run.save);
    run.step(targetSpec.tile);
    const save = run.save;
    const board = getNecromanceOpeningBoard(save);
    const expectedVersion = (area === 'A' && (!questGoal || questGoal === 'Q1_AND_CLEAR_A'))
      ? bindings.rulesetVersion
      : bindings.equipmentVersion;
    if (
      board?.areaId !== targetSpec.areaId ||
      board.current !== targetSpec.tile ||
      !save.combat ||
      save.story?.encounters[save.combat.encounterId]?.definitionId !== targetSpec.definitionId ||
      save.combat.phase === 'SETTLED' ||
      save.combat.actionCount !== 0 ||
      save.rules.rulesetVersion !== expectedVersion ||
      ((save.inventory.equipment?.items.some(item => item.plusLevel > 0) ?? false) && routeGear === 'zero')
    ) {
      throw new Error(`Invalid boss checkpoint at ${targetSpec.definitionId}`);
    }
    if (isTarget) {
      captured = { before, entry: save.receipts.commands.at(-1) };
      return true;
    }
    run.clear();
    return false;
  };

  for (let round = 1; round <= targetRounds; round++) {
    const final = round === targetRounds;
    if (area === 'B' && round === 1) {
      run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: bindings.equipmentVersion });
    }
    if ((area !== 'A' || questGoal === 'Q3_ROAD_ELITE') && final && routeGear === 'budget-max') {
      buyBudgetMaxUpgrades(run);
    }

    if (questGoal === 'Q1_AND_CLEAR_A') {
      if (round === 1) {
        run.send({
          kind: 'OPENING_MOVE',
          destinationId: 'D1_ENTRY',
          boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
        });
        run.step('wolf');
        run.clear('ACQUIRE');
        run.step('refuge');
        if (hasNecromanceBattleRedesignStage2(run.save.rules.rulesetVersion)) {
          run.syncStage2Loadout();
        } else {
          run.send({ kind: 'TRAIN', lessonId: 'HERO' });
          run.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
        }
        run.prepare();
        run.step('barracks');
        run.clear('ACQUIRE');
        run.step('bridge', 'exit');
      } else if (round === 2) {
        run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceOpeningRequestRules.id });
        roadA();
        run.step(necromanceOpeningRequestRules.entryFrom);
        run.step(necromanceOpeningRequestRules.tileId);
        run.clear();
        run.step('exit');
      } else if (round === 3) {
        run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id });
        roadA();
        run.step(necromanceRoadSidepathRules.tileId, necromanceRoadSidepathRules.treasureTileId, 'exit');
      } else if (round === 4) {
        run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceBarracksHuntRules.id });
        roadA();
        run.step(necromanceBarracksHuntRules.entryFrom);
        run.clear();
        run.step(necromanceBarracksHuntRules.tileId);
        run.clear();
        run.step('exit');
      } else {
        roadA();
        run.step('wagon', 'cistern');
        if (final && handleBossTile()) return captured;
        run.step('exit');
      }
    } else if (questGoal === 'Q2_SLUICE_ELITE') {
      if (final) {
        run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceSluiceEliteHuntRules.id });
      }
      run.prepare();
      enterStandard('OLD_SLUICE');
      run.step('sluice_approach_east', 'sluice_patrol');
      run.clear(round === 1 ? 'ACQUIRE' : 'MATERIAL');
      run.step('sluice_drain_walk');
      if (final) {
        run.medicine();
        if (handleBossTile(ELITE_SPEC_BY_ENCOUNTER.get(necromanceSluiceEliteHuntRules.encounter.id))) return captured;
        run.step('sluice_exit');
      } else {
        run.step('sluice_cabinet', 'sluice_sluicegate', 'sluice_exit');
      }
    } else if (questGoal === 'Q3_ROAD_ELITE') {
      if (final) {
        run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadEliteHuntRules.id });
      }
      roadA();
      run.step('wagon');
      if (final) {
        if (handleBossTile(ELITE_SPEC_BY_ENCOUNTER.get(necromanceRoadEliteHuntRules.encounter.id))) return captured;
        run.step('exit');
      } else {
        run.step('cistern', 'exit');
      }
    } else if (area === 'A') {
      if (round === 1 && !final) {
        prepareCollapsedRoad(run);
        run.clear('ACQUIRE');
        run.step('bridge', 'exit');
      } else if (round === 1 && final) {
        prepareCollapsedRoad(run);
        run.clear('ACQUIRE');
        run.step('bridge', 'exit');
        roadA();
        run.step('wagon', 'cistern');
        if (handleBossTile()) return captured;
        run.step('exit');
      } else {
        const request = (round === 3 && !final)
          ? necromanceOpeningRequestRules
          : (round === 4 && !final)
            ? necromanceBarracksHuntRules
            : undefined;
        if (request) run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: request.id });
        roadA();
        if (request) {
          run.step(request.entryFrom);
          if (request === necromanceBarracksHuntRules) run.clear();
          run.step(request.tileId);
          run.clear();
          run.step('exit');
        } else {
          run.step('wagon', 'cistern');
          if (final && handleBossTile()) return captured;
          run.step('exit');
        }
      }
    } else if (area === 'B') {
      run.prepare();
      run.enter('OLD_SLUICE');
      run.step('sluice_approach_east', 'sluice_patrol');
      run.clear(round === 1 ? 'ACQUIRE' : 'MATERIAL');
      run.step('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
      if (final) {
        run.medicine();
        if (handleBossTile()) return captured;
      }
      run.step('sluice_exit');
    } else if (area === 'C') {
      run.prepare();
      run.enter('OLD_TOWN_GUARDHOUSE');
      run.step('guardhouse_tracks', 'guardhouse_watchpost');
      run.clear();
      run.step('guardhouse_courtyard');
      if (round === 1) {
        run.step('guardhouse_stone_bench', 'guardhouse_aid_box');
      } else {
        run.step('guardhouse_narrow_alley');
        run.clear();
        run.step('guardhouse_locked_store');
      }
      run.step('guardhouse_front');
      if (final) {
        run.medicine();
        if (handleBossTile()) return captured;
      }
      run.step('guardhouse_exit');
    } else if (area === 'D') {
      run.prepare();
      run.enter('BELL_TOWER_RUINS');
      run.step('c_approach', 'c_front_gate');
      run.clear();
      if (final) {
        run.step('c_aidbox', 'c_mid_plaza', 'c_back_entrance', 'c_back_plaque2');
        run.clear();
        run.step('c_back_ossuary', 'c_top_front');
        run.medicine();
        if (handleBossTile()) return captured;
      } else {
        run.step('c_plaque1', 'c_mid_plaza', 'c_front_landing', 'c_plaque3', 'c_front_store', 'c_top_front');
      }
      run.step('c_exit');
    } else if (area === 'E') {
      run.prepare();
      run.enter('COLLAPSED_BARRACKS');
      run.step('barracks_survey', 'barracks_fight');
      run.clear();
      run.step('barracks_trace');
      if (round === 1 && !final) {
        run.step('barracks_med', 'barracks_exit');
      } else if (round === 3 && !final) {
        run.step('barracks_direct');
        run.clear();
        run.step('barracks_banner', 'barracks_gate', 'barracks_exit');
      } else {
        run.step('barracks_med', 'barracks_rest', 'barracks_rear');
        run.clear();
        run.step('barracks_gate');
        if (final) {
          run.medicine();
          if (handleBossTile()) return captured;
        }
        run.step('barracks_exit');
      }
    } else if (area === 'F') {
      run.prepare();
      run.enter('INNER_OSSUARY');
      run.step('ossuary_survey', 'ossuary_fight');
      run.clear();
      run.step('ossuary_trace');
      if (round === 1 && !final) {
        run.step('ossuary_med', 'ossuary_exit');
      } else if (round === 3 && !final) {
        run.step('ossuary_direct');
        run.clear();
        run.step('ossuary_ward');
        run.clear();
        run.step('ossuary_banner', 'ossuary_gate', 'ossuary_exit');
      } else {
        run.step('ossuary_med', 'ossuary_rest', 'ossuary_rear');
        run.clear();
        run.step('ossuary_gate');
        if (final) {
          run.medicine();
          if (handleBossTile()) return captured;
        }
        run.step('ossuary_exit');
      }
    } else if (area === 'G') {
      run.prepare();
      run.enter('EXECUTION_HALL');
      run.step('execution_survey', 'execution_hearing', 'execution_seal', 'execution_stairs', 'execution_threshold');
      if (final) {
        run.medicine();
        if (handleBossTile()) return captured;
      }
      run.step('execution_exit');
    } else if (spec.kind === 'definition-boss') {
      // Generic walk for definition-driven areas: enter the area, fight the
      // encounters of this round's growth route (definition growth.runs, boss
      // excluded), then either capture/clear the boss on the final round or
      // leave through the exit tile. Board paths are derived from the tile
      // graph, so clue/supply/recovery tiles on the way are stepped on
      // naturally, mirroring the hand-written walks of areas B-G.
      const definition = spec.definitionArea;
      const questTarget = isTarget && final && targetSpec?.kind === 'definition-quest' ? targetSpec : null;
      run.prepare();
      if (questTarget && !questTarget.quest.requires.previousRequest) {
        run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: questTarget.requestId });
      } else if (questTarget) {
        // The existing chained-quest measurements omit prerequisite requests
        // from the walk and represent acceptance directly in the checkpoint.
        const seq = run.save.events.nextSeq++;
        run.save.events.outbox.push({
          eventId: `measure-quest-accepted-${seq}`,
          seq,
          causeCommandId: 'measure-quest-accept',
          kind: 'OPENING_REQUEST_ACCEPTED',
          payload: { requestId: questTarget.requestId, ownerId: run.save.identity.protagonistId },
          encounterCount: null,
        });
      }
      run.send({
        kind: 'OPENING_ENTER_AREA',
        areaId: definition.areaId,
        boardVersion: definition.boardVersion,
      });
      const route = questTarget
        ? planDefinitionQuestRound(definition, questTarget.quest, round)
        : planDefinitionGrowthRound(definition, round, final);
      for (const tileId of route) {
        if (questTarget && tileId === questTarget.tile) {
          run.medicine();
          if (handleBossTile(questTarget)) return captured;
        } else if (tileId === definition.bossTileId) {
          run.medicine();
          if (targetSpec?.depthBoss) {
            run.step(tileId);
            run.clear();
            if (handleBossTile(targetSpec)) return captured;
          } else if (handleBossTile()) return captured;
          else if (definition.depthBoss) {
            // Crossing into the next depth requires the separate gate victory.
            run.step(definition.depthBoss.tileId);
            run.clear();
          }
        } else {
          run.step(tileId);
          if (run.save.combat && run.save.combat.phase !== 'SETTLED') run.clear();
        }
      }
    } else {
      throw new Error(`Unsupported area: ${area}`);
    }
  }
  return captured;
}

export function planDefinitionGrowthRound(definition, round, final) {
  const tileById = new Map(definition.tiles.map(tile => [tile.id, tile]));
  const encounterTileById = new Map();
  for (const tile of definition.tiles) {
    if (tile.event?.kind === 'BATTLE' && !encounterTileById.has(tile.event.encounterId)) {
      encounterTileById.set(tile.event.encounterId, tile.id);
    }
  }
  const pathTo = (from, to) => {
    if (from === to) return [];
    const queue = [[from]];
    const seen = new Set([from]);
    while (queue.length) {
      const path = queue.shift();
      for (const next of tileById.get(path.at(-1))?.next ?? []) {
        if (seen.has(next)) continue;
        const extended = [...path, next];
        if (next === to) return extended.slice(1);
        seen.add(next);
        queue.push(extended);
      }
    }
    throw new Error(`No board path from ${from} to ${to} in ${definition.areaId}`);
  };
  const growthRuns = definition.growth.runs;
  const encounterIds = growthRuns[Math.min(round, growthRuns.length) - 1]
    .filter(encounterId => encounterId !== definition.boss.encounterId);
  const targets = encounterIds.map(encounterId => {
    const tileId = encounterTileById.get(encounterId);
    if (!tileId) throw new Error(`Growth route encounter ${encounterId} has no battle tile in ${definition.areaId}`);
    return tileId;
  });
  if (final) targets.push(definition.bossTileId);
  targets.push(definition.exitTileId);
  const route = [];
  let from = definition.entryTileId;
  for (const target of targets) {
    route.push(...pathTo(from, target));
    from = target;
  }
  return route;
}

export function planDefinitionQuestRound(definition, quest, round) {
  const tileById = new Map(definition.tiles.map(tile => [tile.id, tile]));
  const encounterTileById = new Map();
  for (const tile of definition.tiles) {
    if (tile.event?.kind === 'BATTLE' && !encounterTileById.has(tile.event.encounterId)) {
      encounterTileById.set(tile.event.encounterId, tile.id);
    }
  }
  const pathTo = (from, to) => {
    if (from === to) return [];
    const queue = [[from]];
    const seen = new Set([from]);
    while (queue.length) {
      const path = queue.shift();
      for (const next of tileById.get(path.at(-1))?.next ?? []) {
        if (seen.has(next)) continue;
        const extended = [...path, next];
        if (next === to) return extended.slice(1);
        seen.add(next);
        queue.push(extended);
      }
    }
    return null;
  };
  const growthRuns = definition.growth.runs;
  const encounterIds = growthRuns[Math.min(round, growthRuns.length) - 1]
    .filter(encounterId => encounterId !== definition.boss.encounterId);
  const targets = encounterIds.map(encounterId => {
    const tileId = encounterTileById.get(encounterId);
    if (!tileId) throw new Error(`Growth route encounter ${encounterId} has no battle tile in ${definition.areaId}`);
    return tileId;
  });
  // Keep growth encounters only when they fit on the way to the request branch.
  const route = [];
  let from = definition.entryTileId;
  for (const target of targets) {
    const segment = pathTo(from, target);
    if (segment && pathTo(target, quest.entryFrom)) {
      route.push(...segment);
      from = target;
    }
  }
  const approach = pathTo(from, quest.entryFrom);
  if (!approach) {
    throw new Error(`No board path from ${from} to ${quest.entryFrom} in ${definition.areaId}`);
  }
  return [...route, ...approach, quest.tileId];
}

// Standard-mode definition bosses: build the normalized arrival directly on
// the tile before the boss instead of walking every prefix area. The walk
// only established unlock history (the measured party is rebuilt by
// normalizeStandardArrival), and once prefix bosses carry baked production
// values the boosted walk party cannot kill them inside the action cap, so
// every seed died as UNREACHED before the target (measure-boss #474).
// Mirrors buildDirectStandardBossStart in lib/compare-boss-policies.mjs.
function buildDirectStandardCheckpoint(seed, condition, bindings) {
  const spec = ENCOUNTER_SPEC_BY_ID.get(condition.encounterId);
  const { region, area } = getRegisteredRegionArea(condition.target.areaId);
  const initial = createNecromanceGame({
    seed,
    worldId: 'OPENING_GROWTH_' + seed,
    rulesetVersion: bindings.equipmentVersion,
  });
  const normalized = normalizeStandardArrival(initial, condition);
  const preBossTile = area.tiles.find(tile => tile.next.includes(spec.tile))
    ?? (spec.depthBoss ? area.tiles.find(tile => tile.id === area.bossTileId) : undefined);
  if (!preBossTile) {
    throw new Error(`Could not locate predecessor tile for boss ${spec.tile} in ${condition.target.areaId}`);
  }
  const allClues = [...new Set([
    ...Object.keys(area.clueLabels ?? {}),
    ...area.tiles.map(t => t.clue ?? t.clueId ?? t.grantsClue).filter(Boolean),
  ])];
  const allKeys = [...new Set([
    ...Object.keys(area.keyLabels ?? {}),
    ...area.tiles.map(t => t.key ?? t.keyId ?? t.grantsKey).filter(Boolean),
  ])];
  const requiredFacts = [...new Set([
    area.requiresFact,
    ...(area.boss?.requires ?? []),
    ...(area.depthBoss?.requires ?? []),
    'NBO_FIRST_LOOP_RETURNED',
  ].filter(Boolean))];
  const heroId = normalized.identity.protagonistId;
  if (normalized.story) {
    for (const fact of requiredFacts) {
      if (!normalized.story.facts[fact]) {
        normalized.story.facts[fact] = { ownerId: heroId, resultId: `direct_fact_${fact}` };
      }
    }
  }
  if (normalized.knowledge) {
    normalized.knowledge.factsByViewer[heroId] ??= {};
    for (const fact of requiredFacts) {
      if (!normalized.knowledge.factsByViewer[heroId][fact]) {
        normalized.knowledge.factsByViewer[heroId][fact] = {
          sourceResultId: `direct_fact_${fact}`,
          observationId: `direct_obs_${fact}`,
          observedByCommandId: null,
          observedAtRevision: 0,
        };
      }
    }
  }
  normalized.expedition.id = 'exp_standard_direct_1';
  normalized.expedition.location = 'FIELD';
  normalized.expedition.depth = region.depth;
  normalized.expedition.siteId = area.entrySiteId;
  if (!normalized.expedition.visitedSiteIds) normalized.expedition.visitedSiteIds = [];
  if (!normalized.expedition.visitedSiteIds.includes(area.entrySiteId)) {
    normalized.expedition.visitedSiteIds.push(area.entrySiteId);
  }
  if (normalized.openingProgress) {
    const board = normalized.openingProgress.board;
    board.activeArea = condition.target.areaId;
    board.definitionAreas = {
      ...(board.definitionAreas ?? {}),
      [condition.target.areaId]: {
        sortie: 1,
        boardVersion: area.boardVersion,
        path: [preBossTile.id],
        visited: { setValues: [preBossTile.id] },
        arrival: preBossTile.id,
        cleared: Boolean(spec.depthBoss),
        returnedAfterClear: false,
        clearedResultId: undefined,
        clues: { setValues: allClues },
        keys: { setValues: allKeys },
        lastClueEvent: undefined,
        lastKeyEvent: undefined,
      },
    };
  } else {
    // Pre-checkpoint rulesets have no openingProgress; the board history is
    // rebuilt from the event outbox, so synthesize the arrival events the
    // walk would have emitted (entry tile, clues/keys, pre-boss tile).
    const pushBoardEvent = (kind, payload) => {
      const eventSeq = normalized.events.nextSeq++;
      normalized.events.outbox.push({
        eventId: `measure-direct-standard-${eventSeq}`,
        seq: eventSeq,
        causeCommandId: 'measure-direct-standard',
        kind,
        payload: { areaId: condition.target.areaId, ownerId: heroId, ...payload },
        encounterCount: null,
      });
    };
    pushBoardEvent('OPENING_BOARD_ENTERED', {
      boardVersion: area.boardVersion,
      tileId: area.entryTileId,
      observation: area.entryTileId,
      discoveredClue: false,
    });
    for (const clueId of allClues) pushBoardEvent('OPENING_BOARD_CLUE_FOUND', { clueId });
    for (const keyId of allKeys) pushBoardEvent('OPENING_BOARD_KEY_FOUND', { keyId });
    if (preBossTile.id !== area.entryTileId) {
      pushBoardEvent('OPENING_BOARD_ENTERED', {
        boardVersion: area.boardVersion,
        tileId: preBossTile.id,
        observation: preBossTile.id,
        discoveredClue: false,
      });
    }
  }
  const seq = (normalized.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
  const entry = {
    producerId: 'PLAYER',
    actionSeq: seq,
    commandId: `DIRECT_BOSS_STEP_${seed}_${seq}`,
    expectedRevision: normalized.revision,
    operation: { kind: 'OPENING_BOARD_STEP', tileId: spec.tile },
  };
  // Validate the entry actually starts the target encounter before caching.
  const entered = applyNecromanceCommand(structuredClone(normalized), entry).save;
  if (!entered.combat || entered.story?.encounters[entered.combat.encounterId]?.definitionId !== condition.encounterId) {
    throw new Error(`Direct standard entry failed to start ${condition.encounterId}`);
  }
  return { before: normalized, entry };
}

function acquireCheckpoint(seed, condition, routeGear, checkpointStats) {
  const { steps, targetArea, singleUndead } = condition.route;
  const standardMode = condition.route.mode === 'standard';
  const regionCap = standardMode
    ? getRegisteredRegionArea(condition.target.areaId).region.levelBand.levelCap
    : null;
  // Regional walks boost well past the cap: prefix bosses are production
  // strength and the measured party is normalized at the target tile, so the
  // walk only needs a valid unlock history, not a progression simulation.
  const walkLevel = standardMode
    ? (regionCap > LEGACY_STANDARD_WALK_LEVEL ? regionCap + 30 : regionCap)
    : null;
  const { bindings } = getMeasurementRules(condition.ruleset);
  const { enabled, dir } = condition.checkpoints;
  const targetDesc = buildCheckpointIdentity({
    area: targetArea,
    encounterId: condition.encounterId,
    stepIndex: steps.length - 1,
    steps,
    routeGear,
    singleUndead,
    bindings,
    ...(standardMode ? { arrivalMode: 'standard', standardState: condition.route.standard } : {}),
  });

  if (enabled) {
    const cached = readCheckpoint(dir, targetDesc, seed);
    if (cached) {
      checkpointStats.hits++;
      return { checkpoint: cached, source: 'cache', failure: null };
    }
    checkpointStats.misses++;
  }

  // Standard-mode definition bosses arrive directly (see
  // buildDirectStandardCheckpoint); walking prefix areas is neither needed
  // nor survivable once those bosses carry baked production values.
  const targetSpec = ENCOUNTER_SPEC_BY_ID.get(condition.encounterId);
  if (standardMode && targetSpec.kind === 'definition-boss') {
    try {
      const checkpoint = buildDirectStandardCheckpoint(seed, condition, bindings);
      if (enabled) {
        writeCheckpoint(dir, targetDesc, seed, checkpoint);
        checkpointStats.written++;
      }
      return { checkpoint, source: 'direct-standard', failure: null };
    } catch (error) {
      return {
        checkpoint: null,
        source: 'direct-standard',
        failure: { area: targetArea, reason: String(error) },
      };
    }
  }

  // Try resuming from the deepest existing prefix area/quest checkpoint with matching version & route.
  // Standard-state walks only resume from standard-state prefix checkpoints
  // of earlier definition areas (never conventional ones), re-boosting the
  // party before clearing the prefix boss.
  let startIndex = 0;
  let run = null;
  let source = 'walked';
  if (enabled && steps.length > 1) {
    for (let idx = steps.length - 2; idx >= 0; idx--) {
      const prefixStep = steps[idx];
      const prefixArea = prefixStep.area;
      if (prefixStep.questGoal === 'Q1_AND_CLEAR_A') continue;
      const prefixSpec = AREA_SPEC_BY_CODE.get(prefixArea);
      // A prefix walked with a different cap has a different battle/RNG history.
      if (standardMode && (prefixSpec.kind !== 'definition-boss' ||
          getRegisteredRegionArea(prefixSpec.areaId).region.levelBand.levelCap !== walkLevel)) continue;
      const prefixEncounterId = prefixStep.questGoal === 'Q2_SLUICE_ELITE'
        ? necromanceSluiceEliteHuntRules.encounter.id
        : prefixSpec.definitionId;
      const prefixDesc = buildCheckpointIdentity({
        area: prefixArea,
        encounterId: prefixEncounterId,
        stepIndex: idx,
        steps,
        routeGear,
        singleUndead,
        bindings,
        ...(standardMode
          ? { arrivalMode: 'standard', standardState: standardStateFor(prefixSpec, bindings.rulesetVersion) }
          : {}),
      });
      const prefixCp = readCheckpoint(dir, prefixDesc, seed);
      if (prefixCp) {
        const prefixLabel = prefixStep.questGoal === 'Q2_SLUICE_ELITE' ? 'Q2' : prefixArea;
        try {
          if (standardMode) {
            // Boost before entering the prefix boss battle so participant
            // stats are built from the boosted party.
            const boostedBefore = structuredClone(prefixCp.before);
            const boostRun = new StandardOpeningBalanceRun(boostedBefore, walkLevel);
            boostRun.boostParty();
            boostRun.save.inventory.wallet = { col: 10000000, researchRemnants: 100000 };
            const entered = applyNecromanceCommand(boostRun.save, prefixCp.entry).save;
            run = new StandardOpeningBalanceRun(entered, walkLevel);
          } else {
            const entered = applyNecromanceCommand(prefixCp.before, prefixCp.entry).save;
            run = new OpeningBalanceRun(entered, undefined, singleUndead);
          }
          run.clear();
          if (prefixSpec.definitionArea?.depthBoss) {
            run.step(prefixSpec.definitionArea.depthBoss.tileId);
            run.clear();
          }
          run.step(AREA_EXIT_TILE[prefixArea]);
          startIndex = idx + 1;
          source = `prefix:${prefixLabel}`;
          checkpointStats.resumedFromPrefix++;
          break;
        } catch (error) {
          return {
            checkpoint: null,
            source: `prefix:${prefixLabel}`,
            failure: { area: prefixArea, reason: String(error) },
          };
        }
      }
    }
  }

  if (!run) {
    const initialSave = createNecromanceGame({
      seed,
      worldId: 'OPENING_GROWTH_' + seed,
      rulesetVersion: bindings.rulesetVersion,
    });
    if (standardMode) {
      run = new StandardOpeningBalanceRun(initialSave, walkLevel);
      run.boostParty();
      run.save.inventory.wallet = { col: 10000000, researchRemnants: 100000 };
    } else {
      run = new OpeningBalanceRun(initialSave, undefined, singleUndead);
    }
  }

  let currentArea = steps[startIndex]?.area ?? targetArea;
  try {
    let captured = null;
    for (let i = startIndex; i < steps.length; i++) {
      currentArea = steps[i].area;
      const isTarget = i === steps.length - 1;
      const result = runArea(run, steps[i], { isTarget, routeGear, bindings, targetSpec: isTarget ? ENCOUNTER_SPEC_BY_ID.get(condition.encounterId) : null });
      if (isTarget) captured = result;
    }
    if (!captured) {
      throw new Error(`Route completed without capturing boss checkpoint ${condition.encounterId}`);
    }
    if (enabled) {
      writeCheckpoint(dir, targetDesc, seed, captured);
      checkpointStats.written++;
    }
    return { checkpoint: captured, source, failure: null };
  } catch (error) {
    return {
      checkpoint: null,
      source,
      failure: { area: currentArea, reason: String(error) },
    };
  }
}

function applyZeroGear(before) {
  const s = structuredClone(before);
  if (!s.inventory.equipment) return s;
  const starter = NecromanceEquipmentRules.starterSet(s.worldId, 1, false, 'WORN', s.rules.rulesetVersion);
  s.inventory.equipment = {
    ...s.inventory.equipment,
    items: starter.items,
    equipped: starter.equipped,
  };
  s.inventory.weapon = { id: starter.equipped.WEAPON, depth: 1 };
  for (const ownerId of [s.identity.protagonistId, ...s.ownership.ownedIds]) {
    const u = s.actors.undeadById[ownerId];
    if (u && u.dispersedExpeditionId !== null) continue;
    const stats = actorStats(s, ownerId);
    const res = s.inventory.resourcesByOwner[ownerId];
    res.hp = Math.min(res.hp, stats.maxHp);
    res.sp = Math.min(res.sp, stats.maxSp);
  }
  return s;
}

function applyReplacedLoadout(before, buildItems) {
  const s = structuredClone(before);
  if (!s.inventory.equipment) return s;
  const prevByOwner = Object.fromEntries(
    [s.identity.protagonistId, ...s.ownership.ownedIds]
      .filter(ownerId => {
        const u = s.actors.undeadById[ownerId];
        return !u || u.dispersedExpeditionId === null;
      })
      .map(ownerId => [ownerId, actorStats(s, ownerId)]),
  );
  const depth = Math.max(1, s.expedition.depth);
  const items = buildItems(s, depth);
  const equipped = Object.fromEntries(items.map(item => [item.slot, item.id]));
  s.inventory.equipment = {
    ...s.inventory.equipment,
    items,
    equipped,
  };
  s.inventory.weapon = { id: equipped.WEAPON, depth };
  for (const [ownerId, prevStats] of Object.entries(prevByOwner)) {
    const nextStats = actorStats(s, ownerId);
    const res = s.inventory.resourcesByOwner[ownerId];
    const missingHp = Math.max(0, prevStats.maxHp - res.hp);
    res.hp = nextStats.maxHp >= prevStats.maxHp
      ? Math.max(1, Math.min(nextStats.maxHp, nextStats.maxHp - missingHp))
      : Math.min(res.hp, nextStats.maxHp);
    const missingSp = Math.max(0, prevStats.maxSp - res.sp);
    res.sp = nextStats.maxSp >= prevStats.maxSp
      ? Math.max(0, Math.min(nextStats.maxSp, nextStats.maxSp - missingSp))
      : Math.min(res.sp, nextStats.maxSp);
  }
  return s;
}

function fixedNormalMaxItems(s, depth, areaId) {
  const rulesetVersion = s.rules.rulesetVersion;
  const plusLevel = NecromanceEquipmentRules.maxPlusFor(
    { archetype: 'BASTION', rarity: 'COMMON' }, rulesetVersion, areaId,
  );
  return NECROMANCE_EQUIPMENT_SLOTS.map(slot => NecromanceEquipmentRules.buildItem({
    id: `N_equip_${sha256(canonicalJson([s.worldId, 'FIXED_NORMAL_MAX', slot, depth, plusLevel])).slice(0, 24)}`,
    slot,
    archetype: 'BASTION',
    rarity: 'COMMON',
    depth,
    plusLevel,
    equipmentClass: 'SHOP',
    rulesetVersion,
    areaId,
  }));
}

function applyFixedNormalMaxGear(before, condition) {
  return applyReplacedLoadout(before, (s, depth) => fixedNormalMaxItems(s, depth, condition.target.areaId));
}

function applyPassiveRefGear(before, condition) {
  const areaId = condition.target.areaId;
  const overridesBySlot = new Map(condition.route.passiveRef.items.map(item => [item.slot, item]));
  return applyReplacedLoadout(before, (s, depth) => {
    const basePlus = NecromanceEquipmentRules.maxPlusFor(
      { archetype: 'BASTION', rarity: 'COMMON' },
      s.rules.rulesetVersion,
      areaId,
    );
    return NECROMANCE_EQUIPMENT_SLOTS.map(slot => {
      const override = overridesBySlot.get(slot);
      if (override) {
        return NecromanceEquipmentRules.buildItem({
          id: `N_equip_${sha256(canonicalJson([s.worldId, 'PASSIVE_REF', slot, override.archetype, override.rarity, depth, override.plusLevel])).slice(0, 24)}`,
          slot,
          archetype: override.archetype,
          rarity: override.rarity,
          depth,
          plusLevel: override.plusLevel,
          rulesetVersion: s.rules.rulesetVersion,
          areaId,
        });
      }
      return NecromanceEquipmentRules.buildItem({
        id: `N_equip_${sha256(canonicalJson([s.worldId, 'FIXED_NORMAL_MAX', slot, depth, basePlus])).slice(0, 24)}`,
        slot,
        archetype: 'BASTION',
        rarity: 'COMMON',
        depth,
        plusLevel: basePlus,
        equipmentClass: 'SHOP',
        rulesetVersion: s.rules.rulesetVersion,
        areaId,
      });
    });
  });
}

function withBossOverrides(condition, fn) {
  const { encounterId, ruleset, tuning } = condition;
  const { balance } = getMeasurementRules(ruleset);
  const previousBreak = balance.bossBreak ? { ...balance.bossBreak } : null;
  const previousWeakPoint = balance.breakWeakPoint ? { ...balance.breakWeakPoint } : null;
  const previousBreakF = balance.bossBreakF ? structuredClone(balance.bossBreakF) : null;
  if (previousBreak && tuning.effectiveBreak) {
    balance.bossBreak.thresholdMaxHpBps = tuning.effectiveBreak.thresholdMaxHpBps;
    balance.bossBreak.bindGaugeRatioBps = tuning.effectiveBreak.bindGaugeRatioBps;
    balance.bossBreak.bindGaugeDexScaleBps = tuning.effectiveBreak.bindGaugeDexScaleBps;
    balance.bossBreak.bindDelayBaseCounts = tuning.effectiveBreak.bindDelayBaseCounts;
    balance.bossBreak.guardAbsorbCapBps = tuning.effectiveBreak.guardAbsorbCapBps;
    balance.bossBreak.guardAbsorbCapHeavyBps = tuning.effectiveBreak.guardAbsorbCapHeavyBps;
    balance.bossBreak.guardPowerScale = tuning.effectiveBreak.guardPowerScale;
  }
  if (previousWeakPoint && tuning.effectiveBreakWeakPoint) {
    balance.breakWeakPoint.damageBonusBps = tuning.effectiveBreakWeakPoint.damageBonusBps;
  }
  if (previousBreakF && tuning.effectiveBossBreakF) {
    balance.bossBreakF.bossActionPattern[encounterId] = [...tuning.effectiveBossBreakF.actionPattern];
    balance.bossBreakF.bossDirectAttackPowerBps[encounterId] = tuning.effectiveBossBreakF.directAttackPowerBps;
    if (tuning.effectiveBossBreakF.frenzy) {
      balance.bossBreakF.bossFrenzy[encounterId] = structuredClone(tuning.effectiveBossBreakF.frenzy);
    }
  }
  try {
    return withBossStatOverrides(condition, fn);
  } finally {
    if (previousBreak) Object.assign(balance.bossBreak, previousBreak);
    if (previousWeakPoint) Object.assign(balance.breakWeakPoint, previousWeakPoint);
    if (previousBreakF) balance.bossBreakF = previousBreakF;
  }
}

function withBossStatOverrides(condition, fn) {
  const { encounterId, ruleset, tuning } = condition;
  const { overrides, effectiveGuard } = tuning;
  const { balance } = getMeasurementRules(ruleset);
  const stage1Elite = balance.eliteCombat?.[encounterId];
  if (stage1Elite) {
    const { effectiveBps } = tuning;
    balance.eliteCombat[encounterId] = {
      hpBps: effectiveBps.bossHpBps,
      attackBps: effectiveBps.bossAttackBps,
      finalDefBps: effectiveBps.bossDefBps,
    };
    try {
      return fn();
    } finally {
      balance.eliteCombat[encounterId] = stage1Elite;
    }
  }
  const eliteSpec = ELITE_SPEC_BY_ENCOUNTER.get(encounterId);
  const prevEliteHp = eliteSpec ? eliteSpec.combatRules.hpBps : undefined;
  const prevEliteAtk = eliteSpec ? eliteSpec.combatRules.attackBps : undefined;

  const hadHp = Object.hasOwn(balance.bossHpBps, encounterId);
  const prevHp = balance.bossHpBps[encounterId];
  const hadAtk = Object.hasOwn(balance.bossAttackBps, encounterId);
  const prevAtk = balance.bossAttackBps[encounterId];
  const hadDef = Object.hasOwn(balance.bossDefBps, encounterId);
  const prevDef = balance.bossDefBps[encounterId];
  // The runtime still reads the inherited equipment-stage2 guard table in stage1.
  const runtimeGuards = openingBalanceEquipmentStage2Definition.bossGuard;
  const applyGuard = effectiveGuard && (ruleset === 'stage1' || ruleset === 'stage2' ||
    overrides.guardReductionBps !== null || overrides.guardDurationCounts !== null ||
    overrides.guardIntervalActions !== null || overrides.guardWait !== null);
  const previousGuard = runtimeGuards[encounterId];

  try {
    if (eliteSpec) {
      if (overrides.bossHpBps !== null) {
        eliteSpec.combatRules.hpBps = overrides.bossHpBps;
      }
      if (overrides.bossAttackBps !== null) {
        eliteSpec.combatRules.attackBps = overrides.bossAttackBps;
      }
    } else {
      if (overrides.bossHpBps !== null) {
        balance.bossHpBps[encounterId] = overrides.bossHpBps;
      }
      if (overrides.bossAttackBps !== null) {
        balance.bossAttackBps[encounterId] = overrides.bossAttackBps;
      }
    }
    if (overrides.bossDefBps !== null) {
      balance.bossDefBps[encounterId] = overrides.bossDefBps;
    }
    if (applyGuard) runtimeGuards[encounterId] = { ...effectiveGuard };
    return fn();
  } finally {
    if (eliteSpec) {
      eliteSpec.combatRules.hpBps = prevEliteHp;
      eliteSpec.combatRules.attackBps = prevEliteAtk;
    }
    if (hadHp) balance.bossHpBps[encounterId] = prevHp;
    else delete balance.bossHpBps[encounterId];

    if (hadAtk) balance.bossAttackBps[encounterId] = prevAtk;
    else delete balance.bossAttackBps[encounterId];

    if (hadDef) balance.bossDefBps[encounterId] = prevDef;
    else delete balance.bossDefBps[encounterId];

    if (applyGuard) {
      if (previousGuard !== undefined) runtimeGuards[encounterId] = previousGuard;
      else delete runtimeGuards[encounterId];
    }
  }
}

function evaluateGearFromCheckpoint(checkpoint, source, condition, gear, timingAcc = null) {
  const prepStart = performance.now();
  const before = condition.route.mode === 'standard'
    ? normalizeStandardArrival(checkpoint.before, condition)
    : checkpoint.before;
  const preparedBefore = gear === 'zero' && condition.route.zeroGearMode === 'paired'
    ? applyZeroGear(before)
    : gear === 'fixed-normal-max' && condition.route.mode !== 'standard'
      ? applyFixedNormalMaxGear(before, condition)
      : gear === 'passive-ref'
        ? applyPassiveRefGear(before, condition)
        : before;

  return withBossOverrides(condition, () => {
    const bossStart = applyNecromanceCommand(preparedBefore, checkpoint.entry).save;
    const heroId = bossStart.identity.protagonistId;
    const heroParticipant = bossStart.combat.participants.find(p => p.role === 'PROTAGONIST');
    const undeadParticipants = bossStart.combat.participants.filter(p => p.role === 'UNDEAD');
    const heroProg = bossStart.progression.hero;
    const cumulativeXp = CardinalProgressionRules.cumulativeXp(heroProg.level) + heroProg.xp;
    const equipped = bossStart.inventory.equipment
      ? Object.values(bossStart.inventory.equipment.equipped).map(id => {
          const item = bossStart.inventory.equipment.items.find(i => i.id === id);
          return {
            slot: item.slot,
            archetype: item.archetype,
            plusLevel: item.plusLevel,
            equipmentClass: item.equipmentClass,
            rarity: item.rarity,
            signaturePassive: item.signaturePassive,
          };
        })
      : [];
    const activePassives = [...new Set(equipped.map(e => e.signaturePassive).filter(Boolean))].sort();
    const combatStart = performance.now();
    if (timingAcc) timingAcc.arrivalPrepMs += combatStart - prepStart;

    const byPolicy = {};
    for (const policy of condition.policies) {
      const { end, outcome, error, metrics } = evaluateOpeningBalanceBattle(bossStart, policy, undefined, false, false);
      const battleEvents = end.events.outbox.filter(e => e.seq >= bossStart.events.nextSeq);
      const enemyGuards = battleEvents.filter(e => e.kind === 'ACTION_RESOLVED' && e.payload.abilityId === 'ENEMY_GUARD').length;
      const enemyGuardExpired = battleEvents.filter(e => e.kind === 'ENEMY_GUARD_EXPIRED').length;
      const orderUses = battleEvents.filter(
        e => e.kind === 'ACTION_RESOLVED' && typeof e.payload?.abilityId === 'string' && e.payload.abilityId.endsWith('_ORDER'),
      ).length;
      const jobSkillEvents = battleEvents.filter(
        e => e.kind === 'ACTION_RESOLVED' && typeof e.payload?.abilityId === 'string' && e.payload.abilityId.startsWith('NRA_DEMON_JOB_'),
      );
      const jobSkillUses = jobSkillEvents.length;
      const jobSkillDisruptionUses = jobSkillEvents.filter(e => e.payload.disruptionConsumed === true).length;
      const jobSkillDamage = jobSkillEvents.reduce((sum, e) => sum + (typeof e.payload.damage === 'number' ? e.payload.damage : 0), 0);
      const jobSkillSp = jobSkillEvents.reduce((sum, e) => sum + (typeof e.payload.spCost === 'number' ? e.payload.spCost : 0), 0);
      const totalPrevented = end.combat?.control?.metrics.prevented ?? 0;
      const enemyGuardPrevented = end.combat?.control?.metrics.enemyGuardPrevented ?? 0;
      const allyGuardPrevented = totalPrevented - enemyGuardPrevented;
      const heroTurns = end.combat?.control?.metrics.heroOpportunities ?? 0;
      const totalActions = end.combat?.actionCount ?? 0;
      const expiredDirectives = end.combat?.control?.metrics.expiredDirectives ?? 0;
      const heroSpEnd = end.inventory.resourcesByOwner[heroId]?.sp ?? null;
      const weakPointTriggers = end.combat?.control?.metrics.weakPointTriggers ?? 0;
      const weakPointBonusDamage = end.combat?.control?.metrics.weakPointBonusDamage ?? 0;
      const directAttacks = end.combat?.control?.metrics.directAttacks ?? 0;
      const frenzyMaxStage = end.combat?.control?.metrics.frenzyMaxStage ?? 0;
      const frenzyActivatedAtHeroTurn = end.combat?.control?.metrics.frenzyActivatedAtHeroTurn ?? null;
      const frenzyActivated = frenzyMaxStage > 0 || frenzyActivatedAtHeroTurn != null;
      const frenzyTickDamage = end.combat?.control?.metrics.frenzyTickDamage ?? 0;
      // Measurement-only breakdowns (2027-01-02, order/spam/wolf audit frame):
      // action mix per side, damage taken, and pre-recovery resources. The
      // settled save is already base-recovered, so heroSpEnd above reads the
      // restored value; BASE_RECOVERED carries the true end-of-battle values.
      const actionEvents = battleEvents.filter(e => e.kind === 'ACTION_RESOLVED');
      const undeadSpeciesById = new Map(undeadParticipants.map(u => [u.id, bossStart.actors.undeadById[u.id].origin.speciesId]));
      const enemyId = bossStart.combat.participants.find(p => p.role === 'ENEMY')?.id;
      const countByAbility = (accept) => {
        const counts = {};
        for (const e of actionEvents) {
          if (!accept(e.payload.actorId)) continue;
          counts[e.payload.abilityId] = (counts[e.payload.abilityId] ?? 0) + 1;
        }
        return counts;
      };
      const damageWhere = (accept) => actionEvents.reduce(
        (sum, e) => sum + (accept(e.payload) && typeof e.payload.damage === 'number' ? e.payload.damage : 0), 0);
      const undeadDamageBySpecies = {};
      for (const e of actionEvents) {
        const speciesId = undeadSpeciesById.get(e.payload.actorId);
        if (speciesId && typeof e.payload.damage === 'number') {
          undeadDamageBySpecies[speciesId] = (undeadDamageBySpecies[speciesId] ?? 0) + e.payload.damage;
        }
      }
      const orderSp = actionEvents
        .filter(e => typeof e.payload?.abilityId === 'string' && e.payload.abilityId.endsWith('_ORDER'))
        .reduce((sum, e) => sum + (typeof e.payload.spCost === 'number' ? e.payload.spCost : 0), 0);
      const recovered = battleEvents.find(e => e.kind === 'BASE_RECOVERED')?.payload?.restored ?? [];
      const heroBeforeRecovery = recovered.find(r => r.ownerId === heroId)?.before ?? null;
      const undeadHpBeforeRecovery = recovered
        .filter(r => undeadSpeciesById.has(r.ownerId))
        .reduce((sum, r) => sum + (r.before?.hp ?? 0), 0);
      byPolicy[policy] = {
        outcome,
        ...(error ? { error } : {}),
        ctb: metrics.ctb,
        heroTurns,
        totalActions,
        heroDamage: metrics.heroDamage,
        heroMaxHp: metrics.heroMaxHp,
        heroDamageDealt: metrics.heroDamageDealt,
        undeadDamageDealt: metrics.undeadDamageDealt,
        sp: metrics.sp,
        heroSpEnd,
        breaks: metrics.breaks,
        interrupts: metrics.interrupts,
        expiredDirectives,
        orderUses,
        jobSkillUses,
        jobSkillDisruptionUses,
        jobSkillDamage,
        jobSkillSp,
        telegraphs: metrics.telegraphs,
        telegraphHits: metrics.telegraphHits,
        weakPointTriggers,
        weakPointBonusDamage,
        ...(directAttacks > 0 || end.combat?.control?.metrics.directAttacks !== undefined ? { directAttacks } : {}),
        frenzyActivated,
        ...(frenzyMaxStage > 0 ? { frenzyMaxStage, frenzyActivatedAtHeroTurn } : {}),
        ...(frenzyTickDamage > 0 || end.combat?.control?.metrics.frenzyTickDamage !== undefined ? { frenzyTickDamage } : {}),
        enemyGuards,
        enemyGuardExpired,
        enemyGuardPrevented,
        allyGuardPrevented,
        heroActionCounts: countByAbility(actorId => actorId === heroId),
        undeadActionCounts: countByAbility(actorId => undeadSpeciesById.has(actorId)),
        enemyActionCounts: countByAbility(actorId => actorId === enemyId),
        undeadDamageBySpecies,
        enemyDamageDealt: damageWhere(p => p.actorId === enemyId),
        undeadDamageTaken: damageWhere(p => undeadSpeciesById.has(p.targetId)),
        orderSp,
        dispersed: end.combat?.control?.metrics.dispersed ?? 0,
        enemyHpEnd: enemyId ? (end.inventory.resourcesByOwner[enemyId]?.hp ?? null) : null,
        heroHpBeforeRecovery: heroBeforeRecovery?.hp ?? null,
        heroSpBeforeRecovery: heroBeforeRecovery?.sp ?? null,
        undeadHpBeforeRecovery,
      };
    }
    if (timingAcc) timingAcc.combatMs += performance.now() - combatStart;

    return {
      reached: true,
      checkpointSource: source,
      failure: null,
      arrival: {
        level: heroProg.level,
        xpInLevel: heroProg.xp,
        cumulativeXp,
        heroStats: heroParticipant.stats,
        heroHpAtStart: bossStart.inventory.resourcesByOwner[heroId].hp,
        heroSpAtStart: bossStart.inventory.resourcesByOwner[heroId].sp,
        loadout: bossStart.progression.training?.loadout?.skills ?? null,
        undead: undeadParticipants.map(u => ({
          speciesId: bossStart.actors.undeadById[u.id].origin.speciesId,
          level: bossStart.actors.undeadById[u.id].growth.level,
          hp: bossStart.inventory.resourcesByOwner[u.id].hp,
          maxHp: u.stats.maxHp,
          atk: u.stats.atk,
          def: u.stats.def,
        })),
        equipped,
        activePassives,
        wallet: bossStart.inventory.wallet,
      },
      enemy: bossStart.combat.definition,
      byPolicy,
    };
  });
}

function processChunk(seeds, condition) {
  const { gears, zeroGearMode } = condition.route;
  const needsBudgetRoute = gears.includes('budget-max') || gears.includes('fixed-normal-max') || gears.includes('passive-ref') || (gears.includes('zero') && zeroGearMode === 'paired');
  const needsZeroRoute = gears.includes('zero') && zeroGearMode === 'route';

  const checkpointStatsByRouteGear = {};
  if (needsBudgetRoute) {
    checkpointStatsByRouteGear['budget-max'] = { hits: 0, misses: 0, resumedFromPrefix: 0, written: 0 };
  }
  if (needsZeroRoute) {
    checkpointStatsByRouteGear.zero = { hits: 0, misses: 0, resumedFromPrefix: 0, written: 0 };
  }

  const rows = [];
  const timing = { arrivalPrepMs: 0, combatMs: 0 };
  for (const seed of seeds) {
    const byGear = {};
    let budgetAcquired = null;
    if (needsBudgetRoute) {
      const t0 = performance.now();
      budgetAcquired = acquireCheckpoint(seed, condition, 'budget-max', checkpointStatsByRouteGear['budget-max']);
      timing.arrivalPrepMs += performance.now() - t0;
    }

    for (const gear of gears) {
      let acquired = budgetAcquired;
      if (gear === 'zero' && zeroGearMode === 'route') {
        const t0 = performance.now();
        acquired = acquireCheckpoint(seed, condition, 'zero', checkpointStatsByRouteGear.zero);
        timing.arrivalPrepMs += performance.now() - t0;
      }

      if (!acquired.checkpoint) {
        byGear[gear] = {
          reached: false,
          checkpointSource: acquired.source,
          failure: acquired.failure,
          arrival: null,
          enemy: null,
          byPolicy: Object.fromEntries(condition.policies.map(p => [p, { outcome: 'UNREACHED' }])),
        };
      } else {
        byGear[gear] = evaluateGearFromCheckpoint(acquired.checkpoint, acquired.source, condition, gear, timing);
      }
    }

    rows.push({
      seed,
      encounterId: condition.encounterId,
      area: condition.target.area,
      byGear,
    });
  }

  return { rows, checkpointStatsByRouteGear, timing };
}

function summarizeNumeric(values) {
  if (!values.length) return { median: null, min: null, max: null };
  const dist = openingBalanceDistribution(values);
  return {
    median: dist.median,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

function summarizeArrival(reachedRows) {
  if (!reachedRows.length) return null;
  return {
    level: summarizeNumeric(reachedRows.map(r => r.arrival.level)),
    xpInLevel: summarizeNumeric(reachedRows.map(r => r.arrival.xpInLevel)),
    cumulativeXp: summarizeNumeric(reachedRows.map(r => r.arrival.cumulativeXp)),
    heroMaxHp: summarizeNumeric(reachedRows.map(r => r.arrival.heroStats.maxHp)),
    heroHpAtStart: summarizeNumeric(reachedRows.map(r => r.arrival.heroHpAtStart)),
    heroAtk: summarizeNumeric(reachedRows.map(r => r.arrival.heroStats.atk)),
    heroDef: summarizeNumeric(reachedRows.map(r => r.arrival.heroStats.def)),
    undeadDeployed: summarizeNumeric(reachedRows.map(r => r.arrival.undead.length)),
  };
}

function summarizeResults(rows, checkpointStatsByRouteGear, condition, elapsedMs, timingStats = null, reuseStats = null) {
  const byGear = {};
  const cells = [];
  let sampleEnemy = null;

  for (const gear of condition.route.gears) {
    const gearRows = rows.map(r => r.byGear[gear]);
    const reachedRows = gearRows.filter(r => r.reached);
    const unreachedRows = gearRows.filter(r => !r.reached);
    const failures = {};
    for (const row of unreachedRows) {
      const k = row.failure ? `${row.failure.area}: ${row.failure.reason}` : 'UNKNOWN';
      failures[k] = (failures[k] ?? 0) + 1;
    }

    if (!sampleEnemy && reachedRows.length) {
      sampleEnemy = reachedRows[0].enemy;
    }

    const arrival = summarizeArrival(reachedRows);
    const byPolicy = {};

    for (const policy of condition.policies) {
      const trials = reachedRows.map(r => r.byPolicy[policy]);
      const wins = trials.filter(t => t.outcome === 'VICTORY').length;
      const defeats = trials.filter(t => t.outcome === 'DEFEAT').length;
      const retreats = trials.filter(t => t.outcome === 'RETREAT').length;
      const aborts = trials.filter(t => t.outcome === 'ABORT').length;
      const errors = trials.filter(t => t.outcome === 'ERROR').length;
      const n = reachedRows.length;
      const winRate = n ? Number((wins / n).toFixed(4)) : null;
      const winRatePct = n ? `${(100 * wins / n).toFixed(1)}%` : 'N/A';
      const ctbDist = openingBalanceDistribution(trials.map(t => t.ctb));
      const heroDmgRatioDist = openingBalanceDistribution(
        trials.map(t => (t.heroMaxHp ? t.heroDamage / t.heroMaxHp : 0)),
      );

      const cell = {
        gear,
        policy,
        requested: rows.length,
        reached: n,
        unreached: unreachedRows.length,
        wins,
        defeats,
        retreats,
        aborts,
        errors,
        winRate,
        winRatePct,
        wilson95: openingBalanceWinRateInterval(wins, n),
        ctbMedian: ctbDist.median,
        ctbP90: ctbDist.p90,
        heroDamageRatioMedian: heroDmgRatioDist.median !== null
          ? Number(heroDmgRatioDist.median.toFixed(4))
          : null,
        arrival,
      };
      byPolicy[policy] = cell;
      cells.push(cell);
    }

    byGear[gear] = {
      requested: rows.length,
      reached: reachedRows.length,
      unreached: unreachedRows.length,
      failures,
      arrival,
      sampleArrival: reachedRows[0]?.arrival ?? null,
      byPolicy,
    };
  }

  const { bindings } = getMeasurementRules(condition.ruleset);
  const byRouteGear = {};
  for (const [routeGear, stats] of Object.entries(checkpointStatsByRouteGear)) {
    const desc = buildCheckpointIdentity({
      area: condition.target.area,
      encounterId: condition.encounterId,
      stepIndex: condition.route.steps.length - 1,
      steps: condition.route.steps,
      routeGear,
      singleUndead: condition.route.singleUndead,
      bindings,
      ...(condition.route.mode === 'standard'
        ? { arrivalMode: 'standard', standardState: condition.route.standard }
        : {}),
    });
    byRouteGear[routeGear] = {
      cacheKey: desc.dirName,
      ...stats,
    };
  }

  return {
    schemaVersion: MEASURE_CLI_SCHEMA_VERSION,
    arrivalConstructionVersion: arrivalVersionFor(condition.route.mode, ENCOUNTER_SPEC_BY_ID.get(condition.encounterId)),
    tool: 'scripts/measure-necromance-boss.mjs',
    version: bindings,
    target: condition.target,
    route: condition.route,
    tuning: {
      ...condition.tuning,
      enemy: sampleEnemy,
    },
    seeds: {
      count: condition.seeds.count,
      start: condition.seeds.start,
      end: condition.seeds.end,
      contiguous: condition.seeds.contiguous,
    },
    policies: condition.policies,
    execution: {
      workers: Math.min(condition.workers, condition.seeds.count),
      elapsedMs: Math.round(elapsedMs),
      timing: {
        ciWaitMs: condition.timing?.ciWaitMs ?? null,
        buildMs: condition.timing?.buildMs ?? null,
        arrivalPrepMs: Math.round(timingStats?.arrivalPrepMs ?? 0),
        combatMs: Math.round(timingStats?.combatMs ?? 0),
        aggregationMs: Math.round(timingStats?.aggregationMs ?? 0),
        reuseLookupMs: Math.round(timingStats?.reuseLookupMs ?? 0),
        wallElapsedMs: Math.round(elapsedMs),
        workerTimeBasis: 'sum-across-workers',
      },
      resultReuse: {
        enabled: (condition.reuseDirs?.length ?? 0) > 0,
        keyHash: buildConditionReuseKey({
          schemaVersion: MEASURE_CLI_SCHEMA_VERSION,
          arrivalConstructionVersion: arrivalVersionFor(condition.route.mode, ENCOUNTER_SPEC_BY_ID.get(condition.encounterId)),
          version: bindings,
          target: condition.target,
          route: condition.route,
          policies: condition.policies,
          tuning: condition.tuning,
        }).hash,
        hits: reuseStats?.hits ?? 0,
        misses: reuseStats?.misses ?? rows.length,
        reusedSeeds: reuseStats?.hits ?? 0,
        simulatedSeeds: reuseStats?.misses ?? rows.length,
      },
      checkpoints: {
        enabled: condition.checkpoints.enabled,
        dir: condition.checkpoints.dir,
        byRouteGear,
      },
    },
    cells,
    byGear,
  };
}

export async function runMeasurement(condition) {
  const [result] = await runCandidateGroup([condition]);
  return result;
}

// One worker owns each seed across the sweep. Candidate overrides are applied
// synchronously and restored before the next simulation in the same isolate.
function processCandidates(chunk, conditions, offset, missingSeedsByCandidate = null) {
  const parts = [];
  for (let i = 0; i < conditions.length; i++) {
    const index = (i + offset) % conditions.length;
    const allowed = missingSeedsByCandidate ? new Set(missingSeedsByCandidate[index]) : null;
    const candidateChunk = allowed ? chunk.filter(seed => allowed.has(seed)) : chunk;
    parts[index] = processChunk(candidateChunk, conditions[index]);
  }
  return parts;
}

export async function runCandidateGroup(conditions) {
  const [condition] = conditions;
  if (!condition || conditions.some(c => c.encounterId !== condition.encounterId ||
      JSON.stringify(c.seeds.list) !== JSON.stringify(condition.seeds.list))) {
    throw new Error('Candidates must share an encounter and seed list.');
  }
  const started = performance.now();
  const seeds = condition.seeds.list;

  // Strict exact-key result reuse lookup (only identical version, arrival, tactics, seed, bossStats).
  const reuseStart = performance.now();
  const indexCache = new Map();
  const getReuseIndex = dirs => {
    const key = JSON.stringify(dirs);
    if (!indexCache.has(key)) {
      indexCache.set(key, indexReusableResults(dirs));
    }
    return indexCache.get(key);
  };

  const reusedRowsByCandidate = [];
  const missingSeedsByCandidate = [];
  const reuseStatsByCandidate = [];
  for (const cand of conditions) {
    const dirs = cand.reuseDirs ?? [];
    if (!dirs.length) {
      reusedRowsByCandidate.push([]);
      missingSeedsByCandidate.push([...seeds]);
      reuseStatsByCandidate.push({ hits: 0, misses: seeds.length });
      continue;
    }
    const idx = getReuseIndex(dirs);
    const reused = [];
    const missing = [];
    for (const seed of seeds) {
      const lookup = lookupReusableSeed(idx, cand, seed);
      if (lookup.hit) {
        reused.push(lookup.row);
      } else {
        missing.push(seed);
      }
    }
    reusedRowsByCandidate.push(reused);
    missingSeedsByCandidate.push(missing);
    reuseStatsByCandidate.push({ hits: reused.length, misses: missing.length });
  }
  const reuseLookupMs = performance.now() - reuseStart;

  const unionMissingSet = new Set();
  for (const list of missingSeedsByCandidate) {
    for (const seed of list) unionMissingSet.add(seed);
  }
  const unionMissingSeeds = seeds.filter(s => unionMissingSet.has(s));

  let parts;
  if (unionMissingSeeds.length === 0) {
    parts = [conditions.map(c => processChunk([], c))];
  } else {
    const workerCount = Math.min(condition.workers, unionMissingSeeds.length);
    if (workerCount <= 1) {
      parts = [processCandidates(unionMissingSeeds, conditions, 0, missingSeedsByCandidate)];
    } else {
      const chunks = Array.from({ length: workerCount }, (_, idx) =>
        unionMissingSeeds.filter((_, i) => i % workerCount === idx),
      );
      parts = await Promise.all(
        chunks.map((chunk, offset) => new Promise((resolveWorker, rejectWorker) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { chunk, conditions, offset, missingSeedsByCandidate },
          });
          let result;
          w.on('message', msg => { result = msg; });
          w.once('error', rejectWorker);
          w.once('exit', code => {
            if (code === 0) resolveWorker(result);
            else rejectWorker(new Error(`Worker exited with code ${code}`));
          });
        })),
      );
    }
  }

  return conditions.map((candidate, index) =>
    finishMeasurement(
      candidate,
      parts.map(group => group[index]),
      started,
      reusedRowsByCandidate[index],
      reuseStatsByCandidate[index],
      reuseLookupMs,
    ));
}

function finishMeasurement(condition, parts, started, reusedRows = [], reuseStats = null, reuseLookupMs = 0) {
  const aggStart = performance.now();
  const rows = [...reusedRows, ...parts.flatMap(p => p.rows)].sort((a, b) => a.seed - b.seed);
  const mergedCheckpointStats = {};
  let arrivalPrepMs = 0;
  let combatMs = 0;
  for (const part of parts) {
    arrivalPrepMs += part.timing?.arrivalPrepMs ?? 0;
    combatMs += part.timing?.combatMs ?? 0;
    for (const [routeGear, stats] of Object.entries(part.checkpointStatsByRouteGear)) {
      if (!mergedCheckpointStats[routeGear]) {
        mergedCheckpointStats[routeGear] = { hits: 0, misses: 0, resumedFromPrefix: 0, written: 0 };
      }
      mergedCheckpointStats[routeGear].hits += stats.hits;
      mergedCheckpointStats[routeGear].misses += stats.misses;
      mergedCheckpointStats[routeGear].resumedFromPrefix += stats.resumedFromPrefix;
      mergedCheckpointStats[routeGear].written += stats.written;
    }
  }

  const elapsedMs = performance.now() - started;
  const summary = summarizeResults(
    rows,
    mergedCheckpointStats,
    condition,
    elapsedMs,
    { arrivalPrepMs, combatMs, aggregationMs: 0, reuseLookupMs },
    reuseStats,
  );
  summary.execution.timing.aggregationMs = Math.round(performance.now() - aggStart);

  const outDir = resolve(condition.outputDir);
  mkdirSync(outDir, { recursive: true });
  writeAtomic(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  writeAtomic(join(outDir, 'seeds.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');

  return { summary, rows, outDir };
}

function parseCliArgs(argv) {
  const options = {
    help: false,
    conditionPath: null,
    workers: undefined,
    outputDir: undefined,
    checkpointDir: undefined,
    noCheckpoint: false,
    reuseDirs: [],
    ciWaitMs: undefined,
    buildMs: undefined,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--no-checkpoint') {
      options.noCheckpoint = true;
    } else if (arg === '--workers') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --workers.');
      options.workers = next.trim().toLowerCase() === 'auto' ? 'auto' : Number(next);
    } else if (arg === '--output-dir') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --output-dir.');
      options.outputDir = next;
    } else if (arg === '--checkpoint-dir') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --checkpoint-dir.');
      options.checkpointDir = next;
    } else if (arg === '--reuse-dir') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --reuse-dir.');
      options.reuseDirs.push(next);
    } else if (arg === '--ci-wait-ms') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --ci-wait-ms.');
      options.ciWaitMs = Number(next);
    } else if (arg === '--build-ms') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --build-ms.');
      options.buildMs = Number(next);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (options.conditionPath === null) {
      options.conditionPath = arg;
    } else {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
  }
  return options;
}

const USAGE_TEXT = `Usage: node scripts/measure-necromance-boss.mjs <condition.json> [options]

Options:
  --workers <N|auto>     Number of worker threads (default: ${DEFAULT_WORKERS}; "auto" uses available CPU cores; 1 runs in-process)
  --output-dir <DIR>     Override outputDir from condition file
  --checkpoint-dir <DIR> Override checkpoint directory (default: ${DEFAULT_CHECKPOINT_DIR})
  --no-checkpoint        Disable checkpoint read/write
  --reuse-dir <DIR>      Directory of past measurement outputs for exact-key result reuse (repeatable)
  --ci-wait-ms <N>       Optional CI queue wait duration in ms for timing breakdown
  --build-ms <N>         Optional build/setup duration in ms for timing breakdown
  --help, -h             Print this help message

Supported encounterId values:
  ${[...ENCOUNTER_SPEC_BY_ID.entries()].map(([id, spec]) => `${id} (area ${spec.area} / ${spec.areaId}${spec.kind === 'elite-request' ? ` / ${spec.requestId}` : ''})`).join('\n  ')}

Set "ruleset": "stage1" or "stage2" in the condition file to measure Battle Redesign Stage 1 or Stage 2.
Omit ruleset or use "equipment-stage2" for the default rules.
Definition-region bosses (e.g. ENC_RTR01_BOSS..ENC_RTR04_BOSS) require "ruleset": "rtr-stage1",
"rtr-area01-tuning" (measured Area 01 boss values), or "rtr-full-region" (Areas 01-07); the route then
walks areas A-G (clearing the Fallen Capital) and the definition areas in registry order.
With "route": { "mode": "standard" } (definition-region bosses only), the walk uses a boosted
party to establish arrival. Before battle, it builds a fixed party at targetLevel + 1
(capped by the region) with the unlocked number of undead, fully enhanced common gear, a level-appropriate skill
loadout, full HP/SP and a fresh combat RNG initialized from the trial seed.

Example condition.json:
{
  "encounterId": "ENC_BARRACKS_BOSS",
  "route": {
    "startArea": "A",
    "targetArea": "E",
    "rounds": { "A": 5, "B": 5, "C": 5, "D": 5, "E": 5 },
    "gears": ["budget-max", "zero"],
    "zeroGearMode": "paired"
  },
  "overrides": {
    "bossHpBps": 77500
  },
  "seeds": { "start": 132, "count": 96 },
  "policies": ["skill", "spam", "reactive"],
  "outputDir": "dist/necromance-verification/measure-cli/e-hp77500"
}
`;

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  if (cli.help || !cli.conditionPath) {
    console.log(USAGE_TEXT);
    if (!cli.help) process.exitCode = 1;
    return;
  }

  const raw = JSON.parse(readFileSync(resolve(cli.conditionPath), 'utf8'));
  const condition = normalizeCondition(raw, cli);
  const { summary } = await runMeasurement(condition);
  console.log(JSON.stringify(summary, null, 2));
}

if (!isMainThread) {
  const { chunk, conditions, offset, missingSeedsByCandidate } = workerData;
  const result = processCandidates(chunk, conditions, offset, missingSeedsByCandidate);
  parentPort.postMessage(result);
} else {
  const isEntry = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  if (isEntry) {
    try {
      await main();
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
