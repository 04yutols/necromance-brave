#!/usr/bin/env node
/**
 * Boss win-rate measurement CLI for Necromance Brave (Cardinal Engine / Core Runtime).
 *
 * Usage:
 *   node scripts/measure-necromance-boss.mjs <condition.json> [options]
 *
 * Options:
 *   --workers <N>          Number of worker_threads (default: 2; 1 runs in-process)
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
 * - Operational rule for arrivalConstructionVersion (ARRIVAL_CONSTRUCTION_VERSION):
 *   Whenever arrival-state construction or route-walking logic changes (such as tile
 *   traversal order, medicine timing, equipment upgrade procedure, or prefix resume
 *   steps in runArea / buyBudgetMaxUpgrades / acquireCheckpoint), bump
 *   ARRIVAL_CONSTRUCTION_VERSION so stale arrival checkpoints are invalidated.
 * - This CLI does not modify any game balance numbers, specs, or version identifiers.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gunzipSync, gzipSync } from 'node:zlib';

import {
  CardinalProgressionRules,
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION,
  NecromanceEquipmentRules,
  NecromanceExecutionRules,
  canonicalJson,
  necromanceBarracksHuntRules,
  necromanceOpeningRequestRules,
  openingBalanceEquipmentStage1Definition,
  resolveOpeningGrowth,
  sha256,
} from '../packages/cardinal-engine/dist/index.js';
import {
  actorStats,
  applyNecromanceCommand,
  createNecromanceGame,
  getNecromanceOpeningBoard,
  openingShopCappedRebuildCost,
  resolveNecromanceUpgradeAreaId,
} from '../packages/core-runtime/dist/index.js';
import {
  evaluateOpeningBalanceBattle,
  openingBalanceDistribution,
  openingBalanceWinRateInterval,
} from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { regionGGrowthBossMatrix } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceMatrix.js';
import {
  OpeningBalanceRun,
  prepareCollapsedRoad,
} from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceRoutes.js';

export const MEASURE_CLI_SCHEMA_VERSION = '1.0.0';
// Bump this version whenever arrival-state construction / route-walking logic changes
// (tile traversal order, medicine usage position, upgrade procedure, prefix resume steps, etc.)
// so stale cached arrival checkpoints are never reused.
export const ARRIVAL_CONSTRUCTION_VERSION = '1.2.0';
export const DEFAULT_WORKERS = 2;
export const DEFAULT_CHECKPOINT_DIR = 'dist/necromance-verification/measure-cli/checkpoints';
export const SUPPORTED_POLICIES = ['skill', 'spam', 'reactive'];
export const SUPPORTED_GEARS = ['budget-max', 'zero', 'fixed-normal-max', 'passive-ref'];
export const SUPPORTED_ZERO_GEAR_MODES = ['paired', 'route'];
export const SUPPORTED_PASSIVE_RARITIES = ['RARE', 'EPIC', 'FLOOR_UNIQUE'];

const AREA_ORDER = regionGGrowthBossMatrix.map(spec => spec.area);
const AREA_SPEC_BY_CODE = new Map(regionGGrowthBossMatrix.map(spec => [spec.area, spec]));
const AREA_CODE_BY_ID = new Map(regionGGrowthBossMatrix.map(spec => [spec.areaId, spec.area]));
const BOSS_SPEC_BY_ENCOUNTER = new Map(regionGGrowthBossMatrix.map(spec => [spec.definitionId, spec]));
const AREA_EXIT_TILE = {
  A: 'exit',
  B: 'sluice_exit',
  C: 'guardhouse_exit',
  D: 'c_exit',
  E: 'barracks_exit',
  F: 'ossuary_exit',
  G: 'execution_exit',
};

// Snapshot canonical production BPS and boss-guard values before any temporary worker-local override.
const CANONICAL_BPS = {
  bossHpBps: { ...openingBalanceEquipmentStage1Definition.bossHpBps },
  bossAttackBps: { ...openingBalanceEquipmentStage1Definition.bossAttackBps },
  bossDefBps: { ...openingBalanceEquipmentStage1Definition.bossDefBps },
};
const CANONICAL_GUARD = Object.fromEntries(
  Object.entries(openingBalanceEquipmentStage1Definition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
);

const CANONICAL_BINDINGS = {
  rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION,
  equipmentVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  balanceVersion: openingBalanceEquipmentStage1Definition.version,
  openingRulesDigest: NecromanceExecutionRules.binding(NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION).rulesDigest,
  equipmentRulesDigest: NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_STAGE1_VERSION).rulesDigest,
};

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

function parsePassivePlusLevel(value, spec, areaId, fieldName) {
  const maxPlus = NecromanceEquipmentRules.maxPlusFor(spec, NECROMANCE_EQUIPMENT_STAGE1_VERSION, areaId);
  if (value === undefined || value === null || value === 'max') return maxPlus;
  if (!Number.isSafeInteger(value) || value < 0 || value > maxPlus) {
    throw new Error(`${fieldName} must be "max" or an integer in 0..${maxPlus} (got ${JSON.stringify(value)}).`);
  }
  return value;
}

function normalizePassiveRef(rawPassiveRef, areaId) {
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
      const resolvedPlus = parsePassivePlusLevel(plusLevel, { archetype, rarity }, areaId, `route.passiveRef.items[${i}].plusLevel`);
      const sample = NecromanceEquipmentRules.buildItem({
        id: `PASSIVE_REF_PREVIEW_${slot}`,
        slot,
        archetype,
        rarity,
        depth: 1,
        plusLevel: resolvedPlus,
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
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
    const resolvedPlus = parsePassivePlusLevel(plusLevel, { archetype, rarity }, areaId, 'route.passiveRef.plusLevel');
    for (const slot of chosenSlots) {
      const sample = NecromanceEquipmentRules.buildItem({
        id: `PASSIVE_REF_PREVIEW_${slot}`,
        slot,
        archetype,
        rarity,
        depth: 1,
        plusLevel: resolvedPlus,
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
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

export function normalizeCondition(raw, cliOptions = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Condition file must contain a JSON object.');
  }

  const encounterId = raw.encounterId;
  if (typeof encounterId !== 'string' || !BOSS_SPEC_BY_ENCOUNTER.has(encounterId)) {
    throw new Error(
      `Unknown encounterId "${encounterId}". Supported boss encounters: ${[...BOSS_SPEC_BY_ENCOUNTER.keys()].join(', ')}.`,
    );
  }
  const bossSpec = BOSS_SPEC_BY_ENCOUNTER.get(encounterId);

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

  const targetIndex = AREA_ORDER.indexOf(targetArea);
  const pathAreas = AREA_ORDER.slice(0, targetIndex + 1);

  const rawRounds = rawRoute.rounds ?? {};
  if (typeof rawRounds !== 'object' || Array.isArray(rawRounds)) {
    throw new Error('route.rounds must be an object mapping area code or areaId to positive integer round counts.');
  }
  const customRoundsByCode = {};
  for (const [key, value] of Object.entries(rawRounds)) {
    const code = normalizeAreaCode(key, `route.rounds.${key}`);
    customRoundsByCode[code] = parsePositiveInt(value, `route.rounds.${key}`);
  }
  const steps = pathAreas.map(code => {
    const spec = AREA_SPEC_BY_CODE.get(code);
    const defaultRounds = spec.defaultRounds ?? resolveOpeningGrowth(spec.areaId).targetRuns;
    return {
      area: code,
      areaId: spec.areaId,
      rounds: customRoundsByCode[code] ?? defaultRounds,
    };
  });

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

  const singleUndead = rawRoute.singleUndead ?? true;
  if (typeof singleUndead !== 'boolean') {
    throw new Error('route.singleUndead must be a boolean.');
  }

  const passiveRef = gears.includes('passive-ref')
    ? normalizePassiveRef(rawRoute.passiveRef, bossSpec.areaId)
    : rawRoute.passiveRef !== undefined
      ? normalizePassiveRef(rawRoute.passiveRef, bossSpec.areaId)
      : null;

  const rawOverrides = raw.overrides ?? {};
  if (typeof rawOverrides !== 'object' || Array.isArray(rawOverrides)) {
    throw new Error('overrides must be an object when provided.');
  }
  const allowedOverrideKeys = new Set([
    'bossHpBps', 'bossAttackBps', 'bossDefBps',
    'guardReductionBps', 'guardDurationCounts', 'guardIntervalActions', 'guardWait',
  ]);
  for (const key of Object.keys(rawOverrides)) {
    if (!allowedOverrideKeys.has(key)) {
      throw new Error(`Unknown override key "${key}". Supported: ${[...allowedOverrideKeys].join(', ')}.`);
    }
  }
  const overrides = {
    bossHpBps: parseOptionalBps(rawOverrides.bossHpBps, 'overrides.bossHpBps'),
    bossAttackBps: parseOptionalBps(rawOverrides.bossAttackBps, 'overrides.bossAttackBps'),
    bossDefBps: parseOptionalBps(rawOverrides.bossDefBps, 'overrides.bossDefBps'),
    guardReductionBps: parseOptionalBoundedInt(rawOverrides.guardReductionBps, 'overrides.guardReductionBps', 1, 9999),
    guardDurationCounts: parseOptionalBoundedInt(rawOverrides.guardDurationCounts, 'overrides.guardDurationCounts', 1, 10000),
    guardIntervalActions: parseOptionalBoundedInt(rawOverrides.guardIntervalActions, 'overrides.guardIntervalActions', 2, 100),
    guardWait: parseOptionalBoundedInt(rawOverrides.guardWait, 'overrides.guardWait', 1, 1000),
  };
  const hasGuardOverrides = overrides.guardReductionBps !== null || overrides.guardDurationCounts !== null ||
    overrides.guardIntervalActions !== null || overrides.guardWait !== null;
  if (hasGuardOverrides && !CANONICAL_GUARD[encounterId]) {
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

  const workers = parsePositiveInt(cliOptions.workers ?? raw.workers ?? DEFAULT_WORKERS, 'workers');

  const productionBps = {
    bossHpBps: CANONICAL_BPS.bossHpBps[encounterId] ?? null,
    bossAttackBps: CANONICAL_BPS.bossAttackBps[encounterId] ?? null,
    bossDefBps: CANONICAL_BPS.bossDefBps[encounterId] ?? null,
  };
  const effectiveBps = {
    bossHpBps: overrides.bossHpBps ?? productionBps.bossHpBps,
    bossAttackBps: overrides.bossAttackBps ?? productionBps.bossAttackBps,
    bossDefBps: overrides.bossDefBps ?? productionBps.bossDefBps,
  };
  const productionGuard = CANONICAL_GUARD[encounterId] ? { ...CANONICAL_GUARD[encounterId] } : null;
  const effectiveGuard = productionGuard ? {
    reductionBps: overrides.guardReductionBps ?? productionGuard.reductionBps,
    durationCounts: overrides.guardDurationCounts ?? productionGuard.durationCounts,
    intervalActions: overrides.guardIntervalActions ?? productionGuard.intervalActions,
    guardWait: overrides.guardWait ?? productionGuard.guardWait,
  } : null;

  return {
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
      ...(passiveRef ? { passiveRef } : {}),
    },
    tuning: {
      usesOverrides: overrides.bossHpBps !== null || overrides.bossAttackBps !== null || overrides.bossDefBps !== null || hasGuardOverrides,
      productionBps,
      overrides,
      effectiveBps,
      productionGuard,
      effectiveGuard,
    },
    seeds,
    policies,
    outputDir,
    checkpoints: {
      enabled: checkpointEnabled,
      dir: checkpointDir,
    },
    workers,
  };
}

export function buildCheckpointIdentity({
  area,
  steps,
  routeGear,
  singleUndead,
  bindings = CANONICAL_BINDINGS,
  arrivalConstructionVersion = ARRIVAL_CONSTRUCTION_VERSION,
}) {
  const spec = AREA_SPEC_BY_CODE.get(area);
  if (!spec) throw new Error(`Unknown area code: ${area}`);
  const areaIdx = AREA_ORDER.indexOf(area);
  const prefixSteps = steps.slice(0, areaIdx + 1).map(step => ({
    area: step.area,
    areaId: step.areaId,
    rounds: step.rounds,
  }));
  const identity = {
    schemaVersion: MEASURE_CLI_SCHEMA_VERSION,
    arrivalConstructionVersion,
    rulesetVersion: bindings.rulesetVersion,
    equipmentVersion: bindings.equipmentVersion,
    balanceVersion: bindings.balanceVersion,
    openingRulesDigest: bindings.openingRulesDigest,
    equipmentRulesDigest: bindings.equipmentRulesDigest,
    targetArea: area,
    encounterId: spec.definitionId,
    boardVersion: spec.boardVersion,
    routeGear,
    singleUndead,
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
  while (run.save.inventory.equipment) {
    const equipment = run.save.inventory.equipment;
    const wallet = run.save.inventory.wallet;
    const version = run.save.rules.rulesetVersion;
    const areaId = resolveNecromanceUpgradeAreaId(run.save);
    const equippedItems = Object.values(equipment.equipped).map(id =>
      equipment.items.find(item => item.id === id),
    );
    const next = equippedItems
      .flatMap(item => {
        const cap = NecromanceEquipmentRules.maxPlusFor(item, version, areaId);
        const cost = item.plusLevel < cap
          ? NecromanceEquipmentRules.upgradeCost(item, version, areaId)
          : openingShopCappedRebuildCost(run.save, item, undefined);
        return cost && cost.col <= wallet.col && cost.remnants <= wallet.researchRemnants
          ? [{ item, cost }]
          : [];
      })
      .sort((a, b) =>
        a.cost.remnants - b.cost.remnants ||
        a.cost.col - b.cost.col ||
        a.item.slot.localeCompare(b.item.slot),
      )[0];
    if (!next) break;
    run.send({ kind: 'UPGRADE_ITEM', itemId: next.item.id });
  }
}

function runArea(run, step, { isTarget, routeGear }) {
  const { area, rounds: targetRounds } = step;
  const spec = AREA_SPEC_BY_CODE.get(area);
  let captured = null;

  const roadA = () => {
    run.prepare();
    run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    run.step('wolf');
    run.clear();
    run.step('refuge');
    run.send({ kind: 'RECOVER' });
  };

  const handleBossTile = () => {
    const before = structuredClone(run.save);
    run.step(spec.tile);
    const save = run.save;
    const board = getNecromanceOpeningBoard(save);
    const expectedVersion = area === 'A'
      ? NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION
      : NECROMANCE_EQUIPMENT_STAGE1_VERSION;
    if (
      board?.areaId !== spec.areaId ||
      board.current !== spec.tile ||
      !save.combat ||
      save.story?.encounters[save.combat.encounterId]?.definitionId !== spec.definitionId ||
      save.combat.phase === 'SETTLED' ||
      save.combat.actionCount !== 0 ||
      save.rules.rulesetVersion !== expectedVersion ||
      ((save.inventory.equipment?.items.some(item => item.plusLevel > 0) ?? false) && routeGear === 'zero')
    ) {
      throw new Error(`Invalid boss checkpoint at ${spec.definitionId}`);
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
      run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION });
    }
    if (area !== 'A' && final && routeGear === 'budget-max') {
      buyBudgetMaxUpgrades(run);
    }

    if (area === 'A') {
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
    } else {
      throw new Error(`Unsupported area: ${area}`);
    }
  }
  return captured;
}

function acquireCheckpoint(seed, condition, routeGear, checkpointStats) {
  const { steps, targetArea, singleUndead } = condition.route;
  const { enabled, dir } = condition.checkpoints;
  const targetDesc = buildCheckpointIdentity({ area: targetArea, steps, routeGear, singleUndead });

  if (enabled) {
    const cached = readCheckpoint(dir, targetDesc, seed);
    if (cached) {
      checkpointStats.hits++;
      return { checkpoint: cached, source: 'cache', failure: null };
    }
    checkpointStats.misses++;
  }

  // Try resuming from the deepest existing prefix area checkpoint with matching version & route.
  let startIndex = 0;
  let run = null;
  let source = 'walked';
  if (enabled && steps.length > 1) {
    for (let idx = steps.length - 2; idx >= 0; idx--) {
      const prefixArea = steps[idx].area;
      const prefixDesc = buildCheckpointIdentity({ area: prefixArea, steps, routeGear, singleUndead });
      const prefixCp = readCheckpoint(dir, prefixDesc, seed);
      if (prefixCp) {
        try {
          const entered = applyNecromanceCommand(prefixCp.before, prefixCp.entry).save;
          run = new OpeningBalanceRun(entered, undefined, singleUndead);
          run.clear();
          run.step(AREA_EXIT_TILE[prefixArea]);
          startIndex = idx + 1;
          source = `prefix:${prefixArea}`;
          checkpointStats.resumedFromPrefix++;
          break;
        } catch (error) {
          return {
            checkpoint: null,
            source: `prefix:${prefixArea}`,
            failure: { area: prefixArea, reason: String(error) },
          };
        }
      }
    }
  }

  if (!run) {
    run = new OpeningBalanceRun(
      createNecromanceGame({
        seed,
        worldId: 'OPENING_GROWTH_' + seed,
        rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION,
      }),
      undefined,
      singleUndead,
    );
  }

  let currentArea = steps[startIndex]?.area ?? targetArea;
  try {
    let captured = null;
    for (let i = startIndex; i < steps.length; i++) {
      currentArea = steps[i].area;
      const isTarget = i === steps.length - 1;
      const result = runArea(run, steps[i], { isTarget, routeGear });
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

function applyFixedNormalMaxGear(before, condition) {
  const areaId = condition.target.areaId;
  return applyReplacedLoadout(before, (s, depth) => {
    const plusLevel = NecromanceEquipmentRules.maxPlusFor(
      { archetype: 'BASTION', rarity: 'COMMON' },
      s.rules.rulesetVersion,
      areaId,
    );
    return NECROMANCE_EQUIPMENT_SLOTS.map(slot => NecromanceEquipmentRules.buildItem({
      id: `N_equip_${sha256(canonicalJson([s.worldId, 'FIXED_NORMAL_MAX', slot, depth, plusLevel])).slice(0, 24)}`,
      slot,
      archetype: 'BASTION',
      rarity: 'COMMON',
      depth,
      plusLevel,
      equipmentClass: 'SHOP',
      rulesetVersion: s.rules.rulesetVersion,
      areaId,
    }));
  });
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

function withBossOverrides(encounterId, overrides, fn) {
  const hadHp = Object.hasOwn(openingBalanceEquipmentStage1Definition.bossHpBps, encounterId);
  const prevHp = openingBalanceEquipmentStage1Definition.bossHpBps[encounterId];
  const hadAtk = Object.hasOwn(openingBalanceEquipmentStage1Definition.bossAttackBps, encounterId);
  const prevAtk = openingBalanceEquipmentStage1Definition.bossAttackBps[encounterId];
  const hadDef = Object.hasOwn(openingBalanceEquipmentStage1Definition.bossDefBps, encounterId);
  const prevDef = openingBalanceEquipmentStage1Definition.bossDefBps[encounterId];
  const hadGuard = Object.hasOwn(openingBalanceEquipmentStage1Definition.bossGuard, encounterId);
  const prevGuard = hadGuard ? { ...openingBalanceEquipmentStage1Definition.bossGuard[encounterId] } : undefined;

  try {
    if (overrides.bossHpBps !== null) {
      openingBalanceEquipmentStage1Definition.bossHpBps[encounterId] = overrides.bossHpBps;
    }
    if (overrides.bossAttackBps !== null) {
      openingBalanceEquipmentStage1Definition.bossAttackBps[encounterId] = overrides.bossAttackBps;
    }
    if (overrides.bossDefBps !== null) {
      openingBalanceEquipmentStage1Definition.bossDefBps[encounterId] = overrides.bossDefBps;
    }
    if (hadGuard && (overrides.guardReductionBps !== null || overrides.guardDurationCounts !== null ||
        overrides.guardIntervalActions !== null || overrides.guardWait !== null)) {
      openingBalanceEquipmentStage1Definition.bossGuard[encounterId] = {
        reductionBps: overrides.guardReductionBps ?? prevGuard.reductionBps,
        durationCounts: overrides.guardDurationCounts ?? prevGuard.durationCounts,
        intervalActions: overrides.guardIntervalActions ?? prevGuard.intervalActions,
        guardWait: overrides.guardWait ?? prevGuard.guardWait,
      };
    }
    return fn();
  } finally {
    if (hadHp) openingBalanceEquipmentStage1Definition.bossHpBps[encounterId] = prevHp;
    else delete openingBalanceEquipmentStage1Definition.bossHpBps[encounterId];

    if (hadAtk) openingBalanceEquipmentStage1Definition.bossAttackBps[encounterId] = prevAtk;
    else delete openingBalanceEquipmentStage1Definition.bossAttackBps[encounterId];

    if (hadDef) openingBalanceEquipmentStage1Definition.bossDefBps[encounterId] = prevDef;
    else delete openingBalanceEquipmentStage1Definition.bossDefBps[encounterId];

    if (hadGuard) openingBalanceEquipmentStage1Definition.bossGuard[encounterId] = prevGuard;
    else delete openingBalanceEquipmentStage1Definition.bossGuard[encounterId];
  }
}

function evaluateGearFromCheckpoint(checkpoint, source, condition, gear) {
  const preparedBefore = gear === 'zero' && condition.route.zeroGearMode === 'paired'
    ? applyZeroGear(checkpoint.before)
    : gear === 'fixed-normal-max'
      ? applyFixedNormalMaxGear(checkpoint.before, condition)
      : gear === 'passive-ref'
        ? applyPassiveRefGear(checkpoint.before, condition)
        : checkpoint.before;

  return withBossOverrides(condition.encounterId, condition.tuning.overrides, () => {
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

    const byPolicy = {};
    for (const policy of condition.policies) {
      const { end, outcome, error, metrics } = evaluateOpeningBalanceBattle(bossStart, policy, undefined, false, false);
      const battleEvents = end.events.outbox.filter(e => e.seq >= bossStart.events.nextSeq);
      const enemyGuards = battleEvents.filter(e => e.kind === 'ACTION_RESOLVED' && e.payload.abilityId === 'ENEMY_GUARD').length;
      const enemyGuardExpired = battleEvents.filter(e => e.kind === 'ENEMY_GUARD_EXPIRED').length;
      const totalPrevented = end.combat?.control?.metrics.prevented ?? 0;
      const enemyGuardPrevented = end.combat?.control?.metrics.enemyGuardPrevented ?? 0;
      const allyGuardPrevented = totalPrevented - enemyGuardPrevented;
      byPolicy[policy] = {
        outcome,
        ...(error ? { error } : {}),
        ctb: metrics.ctb,
        heroDamage: metrics.heroDamage,
        heroMaxHp: metrics.heroMaxHp,
        heroDamageDealt: metrics.heroDamageDealt,
        undeadDamageDealt: metrics.undeadDamageDealt,
        sp: metrics.sp,
        breaks: metrics.breaks,
        interrupts: metrics.interrupts,
        telegraphs: metrics.telegraphs,
        telegraphHits: metrics.telegraphHits,
        enemyGuards,
        enemyGuardExpired,
        enemyGuardPrevented,
        allyGuardPrevented,
      };
    }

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
  for (const seed of seeds) {
    const byGear = {};
    let budgetAcquired = null;
    if (needsBudgetRoute) {
      budgetAcquired = acquireCheckpoint(seed, condition, 'budget-max', checkpointStatsByRouteGear['budget-max']);
    }

    for (const gear of gears) {
      const acquired = (gear === 'zero' && zeroGearMode === 'route')
        ? acquireCheckpoint(seed, condition, 'zero', checkpointStatsByRouteGear.zero)
        : budgetAcquired;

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
        byGear[gear] = evaluateGearFromCheckpoint(acquired.checkpoint, acquired.source, condition, gear);
      }
    }

    rows.push({
      seed,
      encounterId: condition.encounterId,
      area: condition.target.area,
      byGear,
    });
  }

  return { rows, checkpointStatsByRouteGear };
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

function summarizeResults(rows, checkpointStatsByRouteGear, condition, elapsedMs) {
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

  const byRouteGear = {};
  for (const [routeGear, stats] of Object.entries(checkpointStatsByRouteGear)) {
    const desc = buildCheckpointIdentity({
      area: condition.target.area,
      steps: condition.route.steps,
      routeGear,
      singleUndead: condition.route.singleUndead,
    });
    byRouteGear[routeGear] = {
      cacheKey: desc.dirName,
      ...stats,
    };
  }

  return {
    schemaVersion: MEASURE_CLI_SCHEMA_VERSION,
    arrivalConstructionVersion: ARRIVAL_CONSTRUCTION_VERSION,
    tool: 'scripts/measure-necromance-boss.mjs',
    version: CANONICAL_BINDINGS,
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
  const started = performance.now();
  const seeds = condition.seeds.list;
  const workerCount = Math.min(condition.workers, seeds.length);

  let parts;
  if (workerCount <= 1) {
    parts = [processChunk(seeds, condition)];
  } else {
    const chunks = Array.from({ length: workerCount }, (_, idx) =>
      seeds.filter((_, i) => i % workerCount === idx),
    );
    parts = await Promise.all(
      chunks.map(chunk => new Promise((resolveWorker, rejectWorker) => {
        const w = new Worker(new URL(import.meta.url), {
          workerData: { chunk, condition },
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

  const rows = parts.flatMap(p => p.rows).sort((a, b) => a.seed - b.seed);
  const mergedCheckpointStats = {};
  for (const part of parts) {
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
  const summary = summarizeResults(rows, mergedCheckpointStats, condition, elapsedMs);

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
      options.workers = Number(next);
    } else if (arg === '--output-dir') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --output-dir.');
      options.outputDir = next;
    } else if (arg === '--checkpoint-dir') {
      const next = argv[++i];
      if (next === undefined) throw new Error('Missing value for --checkpoint-dir.');
      options.checkpointDir = next;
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
  --workers <N>          Number of worker threads (default: ${DEFAULT_WORKERS}; 1 runs in-process)
  --output-dir <DIR>     Override outputDir from condition file
  --checkpoint-dir <DIR> Override checkpoint directory (default: ${DEFAULT_CHECKPOINT_DIR})
  --no-checkpoint        Disable checkpoint read/write
  --help, -h             Print this help message

Supported boss encounterId values:
  ${[...BOSS_SPEC_BY_ENCOUNTER.entries()].map(([id, spec]) => `${id} (area ${spec.area} / ${spec.areaId})`).join('\n  ')}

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
  const { chunk, condition } = workerData;
  const result = processChunk(chunk, condition);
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
