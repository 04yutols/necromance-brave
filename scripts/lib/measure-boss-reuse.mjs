import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { canonicalJson, sha256 } from '../../packages/cardinal-engine/dist/index.js';

export const RESULT_REUSE_SCHEMA_VERSION = '1.0.0';
export const REUSE_KEY_DIMENSIONS = Object.freeze([
  'version',
  'arrival',
  'tactics',
  'seed',
  'bossStats',
]);

function requireNonEmptyString(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Result reuse key requires non-empty string ${label}.`);
  }
  return value;
}

function extractVersionPart(src) {
  const version = src?.version;
  if (!version || typeof version !== 'object') {
    throw new Error('Result reuse key requires resolved version bindings.');
  }
  return {
    reuseSchemaVersion: RESULT_REUSE_SCHEMA_VERSION,
    schemaVersion: requireNonEmptyString(src.schemaVersion ?? '1.0.0', 'schemaVersion'),
    arrivalConstructionVersion: requireNonEmptyString(src.arrivalConstructionVersion, 'arrivalConstructionVersion'),
    rulesetVersion: requireNonEmptyString(version.rulesetVersion, 'version.rulesetVersion'),
    equipmentVersion: requireNonEmptyString(version.equipmentVersion, 'version.equipmentVersion'),
    balanceVersion: requireNonEmptyString(version.balanceVersion, 'version.balanceVersion'),
    campaignVersion: version.campaignVersion ?? null,
    openingRulesDigest: requireNonEmptyString(version.openingRulesDigest, 'version.openingRulesDigest'),
    equipmentRulesDigest: requireNonEmptyString(version.equipmentRulesDigest, 'version.equipmentRulesDigest'),
    campaignRulesDigest: version.campaignRulesDigest ?? null,
    boardVersion: requireNonEmptyString(src.target?.boardVersion, 'target.boardVersion'),
  };
}

function extractArrivalPart(src) {
  const target = src?.target;
  const route = src?.route;
  if (!target || typeof target !== 'object' || !route || typeof route !== 'object') {
    throw new Error('Result reuse key requires target and route.');
  }
  if (!Array.isArray(route.steps) || route.steps.length === 0) {
    throw new Error('Result reuse key requires non-empty route.steps.');
  }
  if (!Array.isArray(route.gears) || route.gears.length === 0) {
    throw new Error('Result reuse key requires non-empty route.gears.');
  }
  return {
    encounterId: requireNonEmptyString(target.encounterId, 'target.encounterId'),
    area: requireNonEmptyString(target.area, 'target.area'),
    areaId: requireNonEmptyString(target.areaId, 'target.areaId'),
    tile: requireNonEmptyString(target.tile, 'target.tile'),
    mode: route.mode ?? 'route',
    startArea: requireNonEmptyString(route.startArea, 'route.startArea'),
    targetArea: requireNonEmptyString(route.targetArea, 'route.targetArea'),
    steps: route.steps.map(step => ({
      area: step.area,
      areaId: step.areaId,
      rounds: step.rounds,
      ...(step.boardVersion ? { boardVersion: step.boardVersion } : {}),
      ...(step.questGoal ? { questGoal: step.questGoal } : {}),
    })),
    gears: [...route.gears],
    zeroGearMode: route.zeroGearMode ?? 'paired',
    singleUndead: Boolean(route.singleUndead),
    standard: route.standard ?? null,
    passiveRef: route.passiveRef ?? null,
  };
}

function extractTacticsPart(src) {
  if (!Array.isArray(src?.policies) || src.policies.length === 0) {
    throw new Error('Result reuse key requires non-empty policies.');
  }
  return {
    policies: [...src.policies],
  };
}

function extractBossStatsPart(src) {
  const tuning = src?.tuning;
  if (!tuning || typeof tuning !== 'object' || !tuning.effectiveBps || typeof tuning.effectiveBps !== 'object') {
    throw new Error('Result reuse key requires tuning.effectiveBps.');
  }
  return {
    effectiveBps: {
      bossHpBps: tuning.effectiveBps.bossHpBps ?? null,
      bossAttackBps: tuning.effectiveBps.bossAttackBps ?? null,
      bossDefBps: tuning.effectiveBps.bossDefBps ?? null,
    },
    effectiveGuard: tuning.effectiveGuard ?? null,
    effectiveBreak: tuning.effectiveBreak ?? null,
    ...(tuning.effectiveBreakWeakPoint !== undefined ? { effectiveBreakWeakPoint: tuning.effectiveBreakWeakPoint } : {}),
    ...(tuning.effectiveBossBreakF !== undefined ? { effectiveBossBreakF: tuning.effectiveBossBreakF } : {}),
  };
}

/**
 * Builds the canonical condition-level identity (version, arrival, tactics, bossStats).
 * Accepts either a normalized measurement condition or a recorded summary.json object.
 */
export function buildConditionReuseKey(src) {
  const identity = {
    version: extractVersionPart(src),
    arrival: extractArrivalPart(src),
    tactics: extractTacticsPart(src),
    bossStats: extractBossStatsPart(src),
  };
  const hash = sha256(canonicalJson(identity));
  return { identity, hash };
}

/**
 * Builds the canonical per-seed reuse key covering all 5 required dimensions:
 * version, arrival conditions, tactics, seed, and boss stats.
 */
export function buildSeedReuseKey(src, seed) {
  if (!Number.isSafeInteger(seed) || seed < 0) {
    throw new Error(`Result reuse key requires non-negative safe integer seed (got ${JSON.stringify(seed)}).`);
  }
  const conditionKey = buildConditionReuseKey(src);
  const identity = {
    ...conditionKey.identity,
    seed,
  };
  const hash = sha256(canonicalJson(identity));
  return {
    identity,
    conditionHash: conditionKey.hash,
    hash,
  };
}

/**
 * Strictly compares two per-seed reuse identities across all 5 dimensions.
 * Returns match=true ONLY when every single dimension is canonically identical.
 */
export function matchResultReuseIdentity(expected, actual) {
  if (!expected || !actual || typeof expected !== 'object' || typeof actual !== 'object') {
    return { match: false, mismatches: ['invalid_identity'] };
  }
  const mismatches = [];
  for (const dim of REUSE_KEY_DIMENSIONS) {
    if (!Object.hasOwn(expected, dim) || !Object.hasOwn(actual, dim)) {
      mismatches.push(dim);
      continue;
    }
    if (canonicalJson(expected[dim]) !== canonicalJson(actual[dim])) {
      mismatches.push(dim);
    }
  }
  return {
    match: mismatches.length === 0,
    mismatches,
  };
}

function collectMeasurementDirs(rootDir, maxDepth = 5) {
  const found = [];
  const walk = (dir, depth) => {
    if (!existsSync(dir)) return;
    if (existsSync(join(dir, 'summary.json')) && existsSync(join(dir, 'seeds.jsonl'))) {
      found.push(dir);
    }
    if (depth >= maxDepth) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('_')) continue;
      walk(join(dir, entry.name), depth + 1);
    }
  };
  walk(resolve(rootDir), 0);
  return found;
}

function isReusableSeedRow(row, summary) {
  if (!row || typeof row !== 'object') return false;
  if (!Number.isSafeInteger(row.seed) || row.seed < 0) return false;
  if (row.encounterId !== summary.target?.encounterId) return false;
  if (!row.byGear || typeof row.byGear !== 'object') return false;
  for (const gear of summary.route.gears) {
    const gearData = row.byGear[gear];
    if (!gearData || typeof gearData !== 'object') return false;
    if (!gearData.byPolicy || typeof gearData.byPolicy !== 'object') return false;
    for (const policy of summary.policies) {
      const trial = gearData.byPolicy[policy];
      if (!trial || typeof trial !== 'object') return false;
      // Never reuse errored trials.
      if (trial.outcome === 'ERROR') return false;
    }
  }
  return true;
}

/**
 * Indexes previously recorded measurement outputs (summary.json + seeds.jsonl)
 * from one or more directories for strict exact-key result reuse.
 */
export function indexReusableResults(reuseDirs = []) {
  const normalizedDirs = [...new Set(
    (Array.isArray(reuseDirs) ? reuseDirs : [reuseDirs])
      .filter(d => typeof d === 'string' && d.trim())
      .map(d => resolve(d.trim())),
  )].sort();

  const byHash = new Map();
  const measurementDirs = [...new Set(normalizedDirs.flatMap(d => collectMeasurementDirs(d)))].sort();
  let scannedDirs = 0;
  let indexedRows = 0;
  let skippedDirs = 0;
  let skippedRows = 0;

  for (const dir of measurementDirs) {
    scannedDirs++;
    let summary;
    try {
      summary = JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8'));
      // Verify the summary has all required fields for condition key construction.
      buildConditionReuseKey(summary);
    } catch {
      skippedDirs++;
      continue;
    }

    let lines;
    try {
      lines = readFileSync(join(dir, 'seeds.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean);
    } catch {
      skippedDirs++;
      continue;
    }

    for (const line of lines) {
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        skippedRows++;
        continue;
      }
      if (!isReusableSeedRow(row, summary)) {
        skippedRows++;
        continue;
      }
      const key = buildSeedReuseKey(summary, row.seed);
      if (!byHash.has(key.hash)) {
        byHash.set(key.hash, {
          hash: key.hash,
          conditionHash: key.conditionHash,
          identity: key.identity,
          row,
          sourceDir: dir,
        });
        indexedRows++;
      }
    }
  }

  return {
    dirs: normalizedDirs,
    scannedDirs,
    indexedRows,
    skippedDirs,
    skippedRows,
    byHash,
  };
}

/**
 * Looks up a single seed in the reuse index and enforces strict full-identity matching.
 * Returns { hit: true, row, keyHash, sourceDir, mismatches: [] } ONLY when all 5
 * dimensions (version, arrival, tactics, seed, bossStats) match identically.
 */
export function lookupReusableSeed(index, condition, seed) {
  if (!index || !(index.byHash instanceof Map) || index.byHash.size === 0) {
    return { hit: false, row: null, keyHash: null, sourceDir: null, mismatches: ['empty_index'] };
  }
  const expected = buildSeedReuseKey(condition, seed);
  const candidate = index.byHash.get(expected.hash);
  if (!candidate) {
    return { hit: false, row: null, keyHash: expected.hash, sourceDir: null, mismatches: ['not_found'] };
  }
  const check = matchResultReuseIdentity(expected.identity, candidate.identity);
  if (!check.match) {
    return { hit: false, row: null, keyHash: expected.hash, sourceDir: null, mismatches: check.mismatches };
  }
  return {
    hit: true,
    row: structuredClone(candidate.row),
    keyHash: expected.hash,
    sourceDir: candidate.sourceDir,
    mismatches: [],
  };
}
