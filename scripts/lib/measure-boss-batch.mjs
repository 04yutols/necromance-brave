import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { assertBindingsMatchPlanVersions, validatePlanVersions } from './edition-update-plan.mjs';

export const BATCH_SCHEMA_VERSION = '1.0.0';
export const DEFAULT_TRIAL_COUNT = 24;
export const DEFAULT_CONFIRM_COUNT = 96;
export const MIN_CONFIRM_SEEDS = DEFAULT_CONFIRM_COUNT;
export const DEFAULT_SEED_START = 132;
export const DEFAULT_GATE_POLICY = 'skill';
export const DEFAULT_GATE_GEAR = 'budget-max';
export const SUPPORTED_STAGE_MODES = Object.freeze(['staged', 'single', 'anomaly']);

// Concurrency & job-count caps so boss parallelism x worker count cannot grow unbounded.
export const DEFAULT_MAX_STAGE_JOBS = 32;
export const DEFAULT_MAX_PARALLEL_JOBS = 16;
export const DEFAULT_MAX_TOTAL_WORKERS = 32;
export const DEFAULT_MAX_WORKERS_PER_JOB = 8;

export const PASS_BAND_PRESETS = Object.freeze({
  depth10Normal: Object.freeze({
    preset: 'depth10Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度10通常・地域 技能型 30-40%',
  }),
  depth10Boss: Object.freeze({
    preset: 'depth10Boss', min: 0.10, max: 0.15, policy: 'skill', gear: 'budget-max', label: '深度10の深度ボス 技能型 10-15%',
  }),
  depth9Normal: Object.freeze({
    preset: 'depth9Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度9通常・地域 技能型 30-40%',
  }),
  depth9Boss: Object.freeze({
    preset: 'depth9Boss', min: 0.10, max: 0.25, policy: 'skill', gear: 'budget-max', label: '深度9の深度ボス 技能型 10-25%',
  }),
  depth8Normal: Object.freeze({
    preset: 'depth8Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度8通常・地域 技能型 30-40%',
  }),
  depth8Boss: Object.freeze({
    preset: 'depth8Boss', min: 0.10, max: 0.25, policy: 'skill', gear: 'budget-max', label: '深度8の深度ボス 技能型 10-25%',
  }),
  depth7Normal: Object.freeze({
    preset: 'depth7Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度7通常・地域 技能型 30-40%',
  }),
  depth7Boss: Object.freeze({
    preset: 'depth7Boss', min: 0.10, max: 0.25, policy: 'skill', gear: 'budget-max', label: '深度7の深度ボス 技能型 10-25%',
  }),
  depth6Normal: Object.freeze({
    preset: 'depth6Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度6通常・地域 技能型 30-40%',
  }),
  depth6Boss: Object.freeze({
    preset: 'depth6Boss', min: 0.10, max: 0.25, policy: 'skill', gear: 'budget-max', label: '深度6の深度ボス 技能型 10-25%',
  }),
  depth5Normal: Object.freeze({
    preset: 'depth5Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度5通常・地域 技能型 30-40%',
  }),
  depth5Boss: Object.freeze({
    preset: 'depth5Boss', min: 0.08, max: 0.15, policy: 'skill', gear: 'budget-max', label: '深度5の深度ボス 技能型 8-15%',
  }),
  depth4Entry: Object.freeze({
    preset: 'depth4Entry', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度4入口 技能型 30-40%',
  }),
  depth4Normal: Object.freeze({
    preset: 'depth4Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度4通常 技能型 30-40%',
  }),
  depth4Boss: Object.freeze({
    preset: 'depth4Boss', min: 0.10, max: 0.25, policy: 'skill', gear: 'budget-max', label: '深度4の深度ボス 技能型 10-25%',
  }),
  depth3Entry: Object.freeze({
    preset: 'depth3Entry', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度3入口 技能型 30-40%',
  }),
  depth3Normal: Object.freeze({
    preset: 'depth3Normal', min: 0.30, max: 0.40, policy: 'skill', gear: 'budget-max', label: '深度3通常 技能型 30-40%',
  }),
  depth3Boss: Object.freeze({
    preset: 'depth3Boss', min: 0.10, max: 0.25, policy: 'skill', gear: 'budget-max', label: '深度3の深度ボス 技能型 10-25%',
  }),
  normal: Object.freeze({
    preset: 'normal',
    min: 0.65,
    max: 0.75,
    policy: 'skill',
    gear: 'budget-max',
    label: '通常ボス技能型 65-75%',
  }),
  entry: Object.freeze({
    preset: 'entry',
    min: 0.40,
    max: 0.75,
    policy: 'skill',
    gear: 'budget-max',
    label: '入口ボス技能型 40-75%',
  }),
  depth: Object.freeze({
    preset: 'depth',
    min: 0.25,
    max: 0.35,
    policy: 'skill',
    gear: 'budget-max',
    label: '深度ボス技能型 30%前後 (25-35%)',
  }),
});

export function distributionStats(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const n = ordered.length;
  return {
    n,
    median: n ? (ordered[Math.floor((n - 1) / 2)] + ordered[Math.floor(n / 2)]) / 2 : null,
    p90: n ? ordered[Math.ceil(n * 0.9) - 1] : null,
  };
}

export function wilson95Interval(wins, n) {
  if (!n) return null;
  const p = wins / n;
  const z = 1.96;
  const denominator = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denominator;
  const radius = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / denominator;
  return {
    method: 'Wilson',
    confidence: 0.95,
    lower: Math.max(0, center - radius),
    upper: Math.min(1, center + radius),
  };
}

function sanitizeId(raw, fallback) {
  const s = String(raw ?? fallback ?? '').trim();
  if (!s) throw new Error('Identifier must be a non-empty string.');
  const clean = s.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  if (!clean || clean.startsWith('.')) throw new Error(`Identifier "${s}" produced an empty sanitized ID.`);
  return clean;
}

function parsePositiveSafeInt(value, fieldName) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${fieldName} must be a positive safe integer (got ${JSON.stringify(value)}).`);
  }
  return value;
}

function parseSafeInt(value, fieldName) {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${fieldName} must be a safe integer (got ${JSON.stringify(value)}).`);
  }
  return value;
}

function parseOptionalNonNegNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

export function resolveConcurrencyLimits(rawLimits = {}, overrides = {}) {
  const merged = {
    maxStageJobs: overrides.maxStageJobs ?? rawLimits?.maxStageJobs ?? DEFAULT_MAX_STAGE_JOBS,
    maxParallelJobs: overrides.maxParallelJobs ?? rawLimits?.maxParallelJobs ?? DEFAULT_MAX_PARALLEL_JOBS,
    maxTotalWorkers: overrides.maxTotalWorkers ?? rawLimits?.maxTotalWorkers ?? DEFAULT_MAX_TOTAL_WORKERS,
    maxWorkersPerJob: overrides.maxWorkersPerJob ?? rawLimits?.maxWorkersPerJob ?? DEFAULT_MAX_WORKERS_PER_JOB,
  };
  const maxStageJobs = parsePositiveSafeInt(merged.maxStageJobs, 'limits.maxStageJobs');
  const maxParallelJobs = parsePositiveSafeInt(merged.maxParallelJobs, 'limits.maxParallelJobs');
  const maxTotalWorkers = parsePositiveSafeInt(merged.maxTotalWorkers, 'limits.maxTotalWorkers');
  const maxWorkersPerJob = parsePositiveSafeInt(merged.maxWorkersPerJob, 'limits.maxWorkersPerJob');
  if (maxWorkersPerJob > maxTotalWorkers) {
    throw new Error(
      `limits.maxWorkersPerJob (${maxWorkersPerJob}) must be <= limits.maxTotalWorkers (${maxTotalWorkers}).`,
    );
  }
  return {
    maxStageJobs,
    maxParallelJobs,
    maxTotalWorkers,
    maxWorkersPerJob,
  };
}

export function resolveEffectiveWorkersForBudget(workers, limits) {
  const resolvedLimits = resolveConcurrencyLimits(limits);
  if (workers === undefined || workers === null) {
    return Math.min(2, resolvedLimits.maxWorkersPerJob, resolvedLimits.maxTotalWorkers);
  }
  if (typeof workers === 'string' && workers.trim().toLowerCase() === 'auto') {
    const detected = Math.max(1, availableParallelism());
    return Math.min(detected, resolvedLimits.maxWorkersPerJob, resolvedLimits.maxTotalWorkers);
  }
  const numeric = typeof workers === 'string' && workers.trim() !== '' ? Number(workers) : workers;
  const parsed = parsePositiveSafeInt(numeric, 'workers');
  if (parsed > resolvedLimits.maxWorkersPerJob) {
    throw new Error(
      `workers (${parsed}) exceeds limits.maxWorkersPerJob (${resolvedLimits.maxWorkersPerJob}).`,
    );
  }
  if (parsed > resolvedLimits.maxTotalWorkers) {
    throw new Error(
      `workers (${parsed}) exceeds limits.maxTotalWorkers (${resolvedLimits.maxTotalWorkers}).`,
    );
  }
  return parsed;
}

export function resolveStageConcurrency({
  stageName = 'trial',
  activeTargetCount,
  requestedShardsPerTarget = 1,
  workers = 2,
  limits = {},
} = {}) {
  if (!Number.isSafeInteger(activeTargetCount) || activeTargetCount < 0) {
    throw new Error(`activeTargetCount must be a non-negative safe integer (got ${JSON.stringify(activeTargetCount)}).`);
  }
  parsePositiveSafeInt(requestedShardsPerTarget, 'shardsPerTarget');
  const resolvedLimits = resolveConcurrencyLimits(limits);
  const workersPerJob = resolveEffectiveWorkersForBudget(workers, resolvedLimits);

  if (activeTargetCount === 0) {
    return {
      activeTargets: 0,
      requestedShardsPerTarget,
      effectiveShardsPerTarget: 0,
      shardsCapped: false,
      jobCount: 0,
      workersPerJob,
      maxParallel: 1,
      maxConcurrentWorkers: 0,
      limits: resolvedLimits,
    };
  }

  if (activeTargetCount > resolvedLimits.maxStageJobs) {
    throw new Error(
      `Stage "${stageName}" has ${activeTargetCount} active target(s), exceeding limits.maxStageJobs (${resolvedLimits.maxStageJobs}). ` +
      'Filter targets (e.g. --target-ids) or raise limits.maxStageJobs.',
    );
  }

  const maxShardsForTargets = Math.max(1, Math.floor(resolvedLimits.maxStageJobs / activeTargetCount));
  const effectiveShardsPerTarget = Math.min(requestedShardsPerTarget, maxShardsForTargets);
  const shardsCapped = effectiveShardsPerTarget < requestedShardsPerTarget;
  const jobCount = activeTargetCount * effectiveShardsPerTarget;
  const workerBoundedParallel = Math.floor(resolvedLimits.maxTotalWorkers / workersPerJob);
  const maxParallel = Math.max(1, Math.min(jobCount, resolvedLimits.maxParallelJobs, workerBoundedParallel));
  const maxConcurrentWorkers = maxParallel * workersPerJob;

  return {
    activeTargets: activeTargetCount,
    requestedShardsPerTarget,
    effectiveShardsPerTarget,
    shardsCapped,
    jobCount,
    workersPerJob,
    maxParallel,
    maxConcurrentWorkers,
    limits: resolvedLimits,
  };
}

function resolvePassBand(rawTarget, defaultPolicy, defaultGear) {
  if (rawTarget.passBand && typeof rawTarget.passBand === 'object') {
    const { min, max, policy, gear, label } = rawTarget.passBand;
    if (typeof min !== 'number' || typeof max !== 'number' || Number.isNaN(min) || Number.isNaN(max) || min < 0 || max > 1 || min > max) {
      throw new Error(`passBand must have 0 <= min <= max <= 1 (got ${JSON.stringify(rawTarget.passBand)}).`);
    }
    return {
      preset: 'custom',
      min,
      max,
      policy: policy ?? defaultPolicy,
      gear: gear ?? defaultGear,
      label: label ?? `${Math.round(min * 100)}-${Math.round(max * 100)}%`,
    };
  }
  const presetName = rawTarget.bandPreset ?? 'normal';
  const preset = PASS_BAND_PRESETS[presetName];
  if (!Object.hasOwn(PASS_BAND_PRESETS, presetName)) {
    throw new Error(`Unsupported bandPreset "${presetName}". Supported: ${Object.keys(PASS_BAND_PRESETS).join(', ')}`);
  }
  return {
    ...preset,
    policy: rawTarget.gatePolicy ?? defaultPolicy ?? preset.policy,
    gear: rawTarget.gateGear ?? defaultGear ?? preset.gear,
  };
}

function extractSeedStartAndCount(rawSeeds, fallbackStart = DEFAULT_SEED_START) {
  if (!rawSeeds) return { start: fallbackStart, count: null };
  if (Array.isArray(rawSeeds)) {
    throw new Error('Batch/workflow measurement requires seeds as { start, count }.');
  }
  const start = rawSeeds.start !== undefined ? parseSafeInt(rawSeeds.start, 'seeds.start') : fallbackStart;
  const count = rawSeeds.count !== undefined ? parsePositiveSafeInt(rawSeeds.count, 'seeds.count') : null;
  return { start, count };
}

function resolvePlanVersionsInput(rawInput, options) {
  const fromUpdatePlan = options.updatePlan?.targetVersions
    ? validatePlanVersions(options.updatePlan.targetVersions, 'updatePlan.targetVersions')
    : null;
  const fromRaw = rawInput.planVersions ?? rawInput.defaults?.planVersions ?? rawInput.expectedVersions ?? rawInput.defaults?.expectedVersions ?? null;
  const parsedRaw = fromRaw ? validatePlanVersions(fromRaw, 'planVersions') : null;
  if (fromUpdatePlan && parsedRaw) {
    for (const key of ['supply', 'campaign', 'equipment', 'balance']) {
      if (fromUpdatePlan[key] !== parsedRaw[key]) {
        throw new Error(`Conflicting planVersions.${key}: updatePlan has ${fromUpdatePlan[key]}, input has ${parsedRaw[key]}.`);
      }
    }
  }
  return fromUpdatePlan ?? parsedRaw;
}

function rejectImplicitLatestRuleset(ruleset, label) {
  if (typeof ruleset === 'string' && ruleset.trim().toLowerCase() === 'latest') {
    throw new Error(`${label} must pin an explicit version ID (not "latest"); supply planVersions or an update plan.`);
  }
}

function normalizeReuseDirsInput(rawDirs, optionDirs) {
  const combined = [];
  for (const source of [rawDirs, optionDirs]) {
    if (!source) continue;
    const list = Array.isArray(source) ? source : [source];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      for (const piece of item.split(',')) {
        const trimmed = piece.trim();
        if (trimmed) combined.push(trimmed);
      }
    }
  }
  return [...new Set(combined)];
}

function normalizeTargetIdsFilter(rawFilter) {
  if (!rawFilter) return null;
  const list = Array.isArray(rawFilter)
    ? rawFilter
    : String(rawFilter).split(',');
  const cleaned = [...new Set(list.map(s => String(s).trim()).filter(Boolean))];
  return cleaned.length ? cleaned : null;
}

function applyTargetFilter(targets, targetIdsFilter) {
  if (!targetIdsFilter) return targets;
  const byId = new Map(targets.map(t => [t.id, t]));
  const unknown = targetIdsFilter.filter(id => !byId.has(id));
  if (unknown.length) {
    throw new Error(
      `Unknown targetId(s) in targetIds filter: ${unknown.join(', ')}. Available: ${targets.map(t => t.id).join(', ')}.`,
    );
  }
  const wanted = new Set(targetIdsFilter);
  return targets.filter(t => wanted.has(t.id));
}

export function normalizeBatchSpec(rawInput, options = {}) {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    throw new Error('Measurement input must be a JSON object.');
  }

  const updatePlan = options.updatePlan ?? (rawInput.targetVersions && rawInput.publishTargets ? rawInput : null);
  const planVersions = resolvePlanVersionsInput(rawInput, { ...options, updatePlan });
  const limits = resolveConcurrencyLimits(rawInput.limits, options.limits);
  const targetIdsFilter = normalizeTargetIdsFilter(options.targetIds ?? rawInput.targetIds);

  // Legacy single condition_json compatibility
  if (!Array.isArray(rawInput.targets) && typeof rawInput.encounterId === 'string') {
    rejectImplicitLatestRuleset(rawInput.ruleset, 'ruleset');
    const { start, count } = extractSeedStartAndCount(rawInput.seeds);
    if (rawInput.seeds?.start === undefined || count === null) {
      throw new Error('condition_json requires seeds as { start, count }.');
    }
    const mode = options.stageMode ?? 'single';
    if (!SUPPORTED_STAGE_MODES.includes(mode)) {
      throw new Error(`Unsupported stageMode "${mode}". Supported: ${SUPPORTED_STAGE_MODES.join(', ')}`);
    }
    const trialCount = mode === 'single'
      ? parsePositiveSafeInt(count ?? DEFAULT_CONFIRM_COUNT, 'seeds.count')
      : parsePositiveSafeInt(options.trialCount ?? DEFAULT_TRIAL_COUNT, 'trialCount');
    const confirmCount = mode === 'staged'
      ? parsePositiveSafeInt(options.confirmCount ?? count ?? DEFAULT_CONFIRM_COUNT, 'confirmCount')
      : mode === 'anomaly'
        ? parsePositiveSafeInt(options.confirmCount ?? DEFAULT_CONFIRM_COUNT, 'confirmCount')
        : trialCount;
    if (confirmCount < trialCount) {
      throw new Error(`confirmCount (${confirmCount}) must be >= trialCount (${trialCount}).`);
    }

    const baseCondition = { ...rawInput };
    delete baseCondition.overrides;
    delete baseCondition.seeds;
    delete baseCondition.outputDir;
    delete baseCondition.planVersions;
    delete baseCondition.limits;
    delete baseCondition.targetIds;
    if (planVersions) {
      if (baseCondition.ruleset !== undefined && baseCondition.ruleset !== planVersions.supply) {
        throw new Error(`Condition ruleset (${baseCondition.ruleset}) conflicts with planVersions.supply (${planVersions.supply}).`);
      }
      baseCondition.ruleset = planVersions.supply;
      baseCondition.expectedVersions = planVersions;
    }

    const targetId = sanitizeId(rawInput.encounterId, 'target-1');
    const gatePolicy = options.gatePolicy ?? (Array.isArray(rawInput.policies) && rawInput.policies.includes('skill') ? 'skill' : (rawInput.policies?.[0] ?? DEFAULT_GATE_POLICY));
    const gateGear = options.gateGear ?? (Array.isArray(rawInput.route?.gears) ? rawInput.route.gears[0] : DEFAULT_GATE_GEAR);
    const workers = options.workers ?? rawInput.workers ?? 2;
    resolveEffectiveWorkersForBudget(workers, limits);
    const reuseDirs = normalizeReuseDirsInput(rawInput.reuseDirs, options.reuseDirs);

    const targets = applyTargetFilter([
      {
        id: targetId,
        encounterId: rawInput.encounterId,
        conditionBase: baseCondition,
        passBand: resolvePassBand({ bandPreset: options.bandPreset ?? 'normal' }, gatePolicy, gateGear),
        candidates: [
          {
            id: 'default',
            overrides: rawInput.overrides ?? null,
          },
        ],
      },
    ], targetIdsFilter);

    return {
      schemaVersion: BATCH_SCHEMA_VERSION,
      legacySingle: true,
      ...(planVersions ? { planVersions } : {}),
      limits,
      defaults: {
        workers,
        ...(reuseDirs.length ? { reuseDirs } : {}),
      },
      stage: {
        mode,
        seedStart: start,
        trialCount,
        confirmCount,
        singleCount: count ?? confirmCount,
        gatePolicy,
        gateGear,
        gateMethod: 'wilson95-overlap',
      },
      targets,
    };
  }

  const rawTargets = Array.isArray(rawInput.targets)
    ? rawInput.targets
    : (Array.isArray(updatePlan?.publishTargets?.measurementTargets)
        ? updatePlan.publishTargets.measurementTargets.map(t => ({
            id: t.id,
            encounterId: t.encounterId,
            bandPreset: t.bandPreset ?? 'normal',
          }))
        : null);
  if (!Array.isArray(rawTargets) || rawTargets.length === 0) {
    throw new Error('Batch spec must include a non-empty "targets" array (or a single condition with "encounterId").');
  }

  const defaults = (rawInput.defaults && typeof rawInput.defaults === 'object') ? { ...rawInput.defaults } : {};
  const reuseDirs = normalizeReuseDirsInput(rawInput.reuseDirs ?? defaults.reuseDirs, options.reuseDirs);
  delete defaults.planVersions;
  delete defaults.expectedVersions;
  delete defaults.reuseDirs;
  rejectImplicitLatestRuleset(defaults.ruleset, 'defaults.ruleset');
  if (planVersions) {
    if (defaults.ruleset !== undefined && defaults.ruleset !== planVersions.supply) {
      throw new Error(`defaults.ruleset (${defaults.ruleset}) conflicts with planVersions.supply (${planVersions.supply}).`);
    }
    defaults.ruleset = planVersions.supply;
  }
  const rawStage = (rawInput.stage && typeof rawInput.stage === 'object') ? rawInput.stage : {};
  const mode = options.stageMode ?? rawStage.mode ?? 'staged';
  if (!SUPPORTED_STAGE_MODES.includes(mode)) {
    throw new Error(`stage.mode must be one of ${SUPPORTED_STAGE_MODES.join(', ')} (got ${JSON.stringify(mode)}).`);
  }

  const defaultSeeds = extractSeedStartAndCount(defaults.seeds, DEFAULT_SEED_START);
  const seedStart = parseSafeInt(rawStage.seedStart ?? defaultSeeds.start, 'stage.seedStart');
  const trialCount = parsePositiveSafeInt(
    options.trialCount ?? rawStage.trialCount ?? (mode === 'single' ? (defaultSeeds.count ?? DEFAULT_TRIAL_COUNT) : DEFAULT_TRIAL_COUNT),
    'stage.trialCount',
  );
  const confirmCount = mode === 'staged' || mode === 'anomaly'
    ? parsePositiveSafeInt(options.confirmCount ?? rawStage.confirmCount ?? DEFAULT_CONFIRM_COUNT, 'stage.confirmCount')
    : trialCount;
  if (confirmCount < trialCount) {
    throw new Error(`stage.confirmCount (${confirmCount}) must be >= stage.trialCount (${trialCount}).`);
  }

  const gatePolicy = options.gatePolicy ?? rawStage.gatePolicy ?? DEFAULT_GATE_POLICY;
  const gateGear = options.gateGear ?? rawStage.gateGear ?? DEFAULT_GATE_GEAR;
  const defaultWorkers = options.workers ?? defaults.workers ?? 2;
  resolveEffectiveWorkersForBudget(defaultWorkers, limits);

  if (defaults.overrides !== undefined) throw new Error('Put overrides on the target or its candidates.');
  const seenTargetIds = new Set();
  const allTargets = rawTargets.map((rawTarget, idx) => {
    if (!rawTarget || typeof rawTarget !== 'object') {
      throw new Error(`targets[${idx}] must be an object.`);
    }
    if (typeof rawTarget.encounterId !== 'string' || !rawTarget.encounterId.trim()) {
      throw new Error(`targets[${idx}].encounterId is required.`);
    }
    const id = sanitizeId(rawTarget.id ?? rawTarget.encounterId, `target-${idx + 1}`);
    if (seenTargetIds.has(id)) {
      throw new Error(`Duplicate target id "${id}". Provide unique target.id values.`);
    }
    seenTargetIds.add(id);

    const mergedRoute = rawTarget.route
      ? { ...(defaults.route ?? {}), ...rawTarget.route }
      : (defaults.route ? { ...defaults.route } : { mode: 'standard' });

    if (rawTarget.seeds !== undefined) throw new Error('Use stage.seedStart and stage.trialCount for all targets.');
    if (rawTarget.candidates !== undefined && (!Array.isArray(rawTarget.candidates) || !rawTarget.candidates.length)) {
      throw new Error('candidates must be a non-empty array.');
    }
    rejectImplicitLatestRuleset(rawTarget.ruleset, `targets[${idx}].ruleset`);
    if (planVersions && rawTarget.ruleset !== undefined && rawTarget.ruleset !== planVersions.supply) {
      throw new Error(`targets[${idx}].ruleset (${rawTarget.ruleset}) conflicts with planVersions.supply (${planVersions.supply}).`);
    }
    const conditionBase = {
      policies: ['skill', 'reactive'],
      ...defaults,
      ...rawTarget,
      ...(planVersions ? { ruleset: planVersions.supply, expectedVersions: planVersions } : {}),
      route: mergedRoute,
    };
    delete conditionBase.id;
    delete conditionBase.candidates;
    delete conditionBase.bandPreset;
    delete conditionBase.passBand;
    delete conditionBase.gatePolicy;
    delete conditionBase.gateGear;
    delete conditionBase.seeds;
    delete conditionBase.outputDir;
    delete conditionBase.overrides;

    if (rawTarget.candidates && rawTarget.overrides) throw new Error('Put overrides on each candidate.');
    const rawCandidates = Array.isArray(rawTarget.candidates) && rawTarget.candidates.length > 0
      ? rawTarget.candidates
      : [{ id: 'canonical', overrides: rawTarget.overrides ?? null }];

    const seenCandidateIds = new Set();
    const candidates = rawCandidates.map((rawCand, cIdx) => {
      if (!rawCand || typeof rawCand !== 'object') {
        throw new Error(`targets[${idx}].candidates[${cIdx}] must be an object.`);
      }
      if (Object.keys(rawCand).some(key => !['id', 'overrides'].includes(key))) {
        throw new Error('Each candidate accepts only id and overrides.');
      }
      const cId = sanitizeId(rawCand.id, `cand-${cIdx + 1}`);
      if (seenCandidateIds.has(cId)) {
        throw new Error(`Duplicate candidate id "${cId}" in target "${id}".`);
      }
      seenCandidateIds.add(cId);
      return {
        id: cId,
        overrides: rawCand.overrides ?? null,
      };
    });

    return {
      id,
      encounterId: rawTarget.encounterId,
      conditionBase,
      passBand: resolvePassBand(rawTarget, gatePolicy, gateGear),
      candidates,
    };
  });

  const targets = applyTargetFilter(allTargets, targetIdsFilter);

  return {
    schemaVersion: BATCH_SCHEMA_VERSION,
    legacySingle: false,
    ...(planVersions ? { planVersions } : {}),
    limits,
    ...(targetIdsFilter ? { targetIdsFilter } : {}),
    defaults: {
      workers: defaultWorkers,
      ...(reuseDirs.length ? { reuseDirs } : {}),
    },
    stage: {
      mode,
      seedStart,
      trialCount,
      confirmCount,
      singleCount: trialCount,
      gatePolicy,
      gateGear,
      gateMethod: 'wilson95-overlap',
    },
    targets,
  };
}

export function splitSeedRange(start, count, shards) {
  parseSafeInt(start, 'start');
  parsePositiveSafeInt(count, 'count');
  parsePositiveSafeInt(shards, 'shards');
  parseSafeInt(start + (count - 1), 'last seed');
  const effectiveShards = Math.min(shards, count);
  const base = Math.floor(count / effectiveShards);
  const rest = count % effectiveShards;
  const ranges = [];
  for (let shard = 0; shard < effectiveShards; shard++) {
    const size = base + (shard < rest ? 1 : 0);
    const offset = shard * base + Math.min(shard, rest);
    ranges.push({
      shard,
      shards: effectiveShards,
      start: start + offset,
      count: size,
    });
  }
  return ranges;
}

export function planStageExecution(spec, stageName, {
  shardsPerTarget = 1,
  survivingByTarget = null,
  workers,
  limits,
} = {}) {
  parsePositiveSafeInt(shardsPerTarget, 'shardsPerTarget');
  const effectiveLimits = resolveConcurrencyLimits(spec.limits, limits);
  const effectiveWorkersInput = workers ?? spec.defaults?.workers ?? 2;
  const include = [];

  if (stageName === 'trial') {
    const activeTargets = spec.targets;
    const concurrency = resolveStageConcurrency({
      stageName: spec.stage.mode === 'staged' ? 'trial' : spec.stage.mode,
      activeTargetCount: activeTargets.length,
      requestedShardsPerTarget: shardsPerTarget,
      workers: effectiveWorkersInput,
      limits: effectiveLimits,
    });
    const count = spec.stage.mode === 'single' ? spec.stage.singleCount : spec.stage.trialCount;
    const ranges = splitSeedRange(spec.stage.seedStart, count, concurrency.effectiveShardsPerTarget);
    const stageLabel = spec.stage.mode === 'staged' ? 'trial' : spec.stage.mode;

    for (let targetIndex = 0; targetIndex < activeTargets.length; targetIndex++) {
      const target = activeTargets[targetIndex];
      const candidateIds = target.candidates.map(c => c.id);
      for (const r of ranges) {
        include.push({
          jobId: `${target.id}__s${r.shard}`,
          stage: stageLabel,
          targetId: target.id,
          targetIndex,
          encounterId: target.encounterId,
          shard: r.shard,
          shards: r.shards,
          seedStart: r.start,
          seedCount: r.count,
          candidateIds,
        });
      }
    }
    const actualConcurrency = {
      ...concurrency,
      jobCount: include.length,
      maxParallel: include.length
        ? Math.max(1, Math.min(include.length, concurrency.maxParallel))
        : 1,
      maxConcurrentWorkers: include.length
        ? Math.max(1, Math.min(include.length, concurrency.maxParallel)) * concurrency.workersPerJob
        : 0,
    };
    return { matrix: { include }, concurrency: actualConcurrency };
  }

  if (stageName === 'confirm') {
    if (spec.stage.mode !== 'staged') {
      const concurrency = resolveStageConcurrency({
        stageName: 'confirm',
        activeTargetCount: 0,
        requestedShardsPerTarget: shardsPerTarget,
        workers: effectiveWorkersInput,
        limits: effectiveLimits,
      });
      return { matrix: { include: [] }, concurrency };
    }
    const remainingCount = spec.stage.confirmCount - spec.stage.trialCount;
    const activeTargets = remainingCount > 0
      ? spec.targets.filter(t => (survivingByTarget?.[t.id] ?? []).length > 0)
      : [];
    const concurrency = resolveStageConcurrency({
      stageName: 'confirm',
      activeTargetCount: activeTargets.length,
      requestedShardsPerTarget: shardsPerTarget,
      workers: effectiveWorkersInput,
      limits: effectiveLimits,
    });
    if (activeTargets.length === 0) {
      return { matrix: { include: [] }, concurrency };
    }
    const confirmStart = spec.stage.seedStart + spec.stage.trialCount;
    const ranges = splitSeedRange(confirmStart, remainingCount, concurrency.effectiveShardsPerTarget);

    for (let targetIndex = 0; targetIndex < spec.targets.length; targetIndex++) {
      const target = spec.targets[targetIndex];
      const surviving = survivingByTarget?.[target.id] ?? [];
      if (!surviving.length) continue;
      for (const r of ranges) {
        include.push({
          jobId: `${target.id}__s${r.shard}`,
          stage: 'confirm',
          targetId: target.id,
          targetIndex,
          encounterId: target.encounterId,
          shard: r.shard,
          shards: r.shards,
          seedStart: r.start,
          seedCount: r.count,
          candidateIds: surviving,
        });
      }
    }
    const actualConcurrency = {
      ...concurrency,
      jobCount: include.length,
      maxParallel: include.length
        ? Math.max(1, Math.min(include.length, concurrency.maxParallel))
        : 1,
      maxConcurrentWorkers: include.length
        ? Math.max(1, Math.min(include.length, concurrency.maxParallel)) * concurrency.workersPerJob
        : 0,
    };
    return { matrix: { include }, concurrency: actualConcurrency };
  }

  throw new Error(`Unknown stageName "${stageName}". Expected "trial" or "confirm".`);
}

export function planStageMatrix(spec, stageName, options = {}) {
  return planStageExecution(spec, stageName, options).matrix;
}

export function buildConditionForCandidate(spec, target, candidate, {
  seedStart,
  seedCount,
  workers,
  outputDir,
  checkpointDir,
  noCheckpoint = false,
  reuseDirs = [],
  timing = null,
}) {
  const effectiveReuseDirs = normalizeReuseDirsInput(spec.defaults?.reuseDirs, reuseDirs);
  const condition = {
    ...target.conditionBase,
    encounterId: target.encounterId,
    seeds: { start: seedStart, count: seedCount },
    workers: workers ?? target.conditionBase.workers ?? spec.defaults.workers ?? 2,
    outputDir,
  };
  if (candidate.overrides) {
    condition.overrides = candidate.overrides;
  }
  if (checkpointDir) {
    condition.checkpointDir = checkpointDir;
  }
  if (noCheckpoint) {
    condition.useCheckpoints = false;
  }
  if (effectiveReuseDirs.length) {
    condition.reuseDirs = effectiveReuseDirs;
  }
  if (timing) {
    condition.timing = timing;
  }
  return condition;
}

export function evaluateTrialGate(summary, passBand) {
  const cell = summary.cells.find(c => c.gear === passBand.gear && c.policy === passBand.policy);
  if (!cell) {
    throw new Error(`Gate cell (${passBand.gear} / ${passBand.policy}) not found in trial summary.`);
  }
  if (cell.errors) throw new Error('Cannot screen a trial containing simulation errors.');
  if (!cell.reached || !cell.wilson95) {
    return {
      advance: false,
      reason: 'no_reached_seeds',
      policy: passBand.policy,
      gear: passBand.gear,
      wins: cell.wins,
      reached: cell.reached,
      winRate: cell.winRate,
      winRatePct: cell.winRatePct,
      wilson95: cell.wilson95,
      passBand,
    };
  }
  const overlaps = cell.wilson95.upper >= passBand.min && cell.wilson95.lower <= passBand.max;
  const reason = overlaps
    ? 'within_wilson95_band'
    : (cell.wilson95.upper < passBand.min ? 'below_band_pruned' : 'above_band_pruned');
  return {
    advance: overlaps,
    reason,
    policy: passBand.policy,
    gear: passBand.gear,
    wins: cell.wins,
    reached: cell.reached,
    winRate: cell.winRate,
    winRatePct: cell.winRatePct,
    wilson95: cell.wilson95,
    passBand,
  };
}

/**
 * Evaluates a 24-seed (or screening-count) run strictly for anomaly detection.
 * Never produces a pass/fail verdict (passFailEligible is always false).
 */
export function evaluateAnomalyScreen(summary, passBand) {
  const gate = evaluateTrialGate(summary, passBand);
  const classification = gate.reason === 'within_wilson95_band'
    ? 'confirm_candidate'
    : gate.reason === 'below_band_pruned'
      ? 'outlier_low'
      : gate.reason === 'above_band_pruned'
        ? 'outlier_high'
        : 'no_reached_seeds';
  const isOutlier = classification !== 'confirm_candidate';
  return {
    screeningOnly: true,
    passFailEligible: false,
    verdict: 'SCREENING_ONLY',
    isOutlier,
    classification,
    recommendedAction: isOutlier ? 'tune_and_remeasure' : 'proceed_to_confirm_96',
    policy: gate.policy,
    gear: gate.gear,
    wins: gate.wins,
    reached: gate.reached,
    winRate: gate.winRate,
    winRatePct: gate.winRatePct,
    wilson95: gate.wilson95,
    passBand: gate.passBand,
  };
}

/**
 * Evaluates pass/fail eligibility and pass-band verdict for a completed measurement.
 * Measurements with fewer than minConfirmSeeds (default 96) are never eligible for pass/fail.
 */
export function evaluateConfirmationVerdict(summary, passBand, { minConfirmSeeds = MIN_CONFIRM_SEEDS } = {}) {
  const cell = summary.cells.find(c => c.gear === passBand.gear && c.policy === passBand.policy);
  if (!cell) {
    return {
      passFailEligible: false,
      minConfirmSeeds,
      measuredSeeds: summary.seeds?.count ?? 0,
      verdict: 'MISSING_EVAL_CELL',
      inPassBand: null,
      policy: passBand.policy,
      gear: passBand.gear,
      passBand,
    };
  }
  const measuredSeeds = summary.seeds?.count ?? cell.requested ?? 0;
  if (cell.errors > 0) {
    return {
      passFailEligible: false,
      minConfirmSeeds,
      measuredSeeds,
      verdict: 'SIMULATION_ERROR',
      inPassBand: false,
      policy: passBand.policy,
      gear: passBand.gear,
      wins: cell.wins,
      reached: cell.reached,
      winRate: cell.winRate,
      winRatePct: cell.winRatePct,
      wilson95: cell.wilson95,
      passBand,
    };
  }
  if (measuredSeeds < minConfirmSeeds) {
    return {
      passFailEligible: false,
      minConfirmSeeds,
      measuredSeeds,
      verdict: 'SCREENING_ONLY_NOT_PASS_FAIL',
      inPassBand: null,
      policy: passBand.policy,
      gear: passBand.gear,
      wins: cell.wins,
      reached: cell.reached,
      winRate: cell.winRate,
      winRatePct: cell.winRatePct,
      wilson95: cell.wilson95,
      passBand,
    };
  }
  if (!cell.reached || cell.winRate === null) {
    return {
      passFailEligible: true,
      minConfirmSeeds,
      measuredSeeds,
      verdict: 'NO_REACHED_SEEDS',
      inPassBand: false,
      policy: passBand.policy,
      gear: passBand.gear,
      wins: cell.wins,
      reached: cell.reached,
      winRate: cell.winRate,
      winRatePct: cell.winRatePct,
      wilson95: cell.wilson95,
      passBand,
    };
  }
  const inPassBand = cell.winRate >= passBand.min && cell.winRate <= passBand.max;
  const verdict = inPassBand
    ? 'PASS'
    : (cell.winRate < passBand.min ? 'BELOW_BAND' : 'ABOVE_BAND');
  return {
    passFailEligible: true,
    minConfirmSeeds,
    measuredSeeds,
    verdict,
    inPassBand,
    policy: passBand.policy,
    gear: passBand.gear,
    wins: cell.wins,
    reached: cell.reached,
    winRate: cell.winRate,
    winRatePct: cell.winRatePct,
    wilson95: cell.wilson95,
    passBand,
  };
}

function serializeTargetForFollowUp(target, candidateIdsFilter = null) {
  const base = { ...target.conditionBase };
  delete base.expectedVersions;
  const candidates = candidateIdsFilter
    ? target.candidates.filter(c => candidateIdsFilter.has(c.id))
    : target.candidates;
  const out = {
    id: target.id,
    encounterId: target.encounterId,
    ...base,
    candidates: candidates.map(c => (c.overrides ? { id: c.id, overrides: c.overrides } : { id: c.id })),
  };
  if (target.passBand?.preset && target.passBand.preset !== 'custom') {
    out.bandPreset = target.passBand.preset;
  } else if (target.passBand) {
    out.passBand = {
      min: target.passBand.min,
      max: target.passBand.max,
      policy: target.passBand.policy,
      gear: target.passBand.gear,
      label: target.passBand.label,
    };
  }
  return out;
}

/**
 * Produces actionable follow-up batches and outlier lists for the
 * 24-seed anomaly detection -> outlier-only re-measurement -> 96-seed confirmation workflow.
 */
export function buildFollowUpPlan(spec, entries, { minConfirmSeeds = MIN_CONFIRM_SEEDS } = {}) {
  const outliers = [];
  const confirmCandidates = [];
  const outlierCandidateIdsByTarget = new Map();

  for (const entry of entries) {
    const screen = entry.screening ?? (
      entry.stage === 'anomaly' || entry.stage === 'trial-pruned' || entry.summary.seeds.count < minConfirmSeeds
        ? evaluateAnomalyScreen(entry.summary, entry.passBand)
        : null
    );
    const verdict = entry.verdict ?? evaluateConfirmationVerdict(entry.summary, entry.passBand, { minConfirmSeeds });

    const isOutlier = screen
      ? screen.isOutlier
      : (verdict.passFailEligible && !verdict.inPassBand);

    if (isOutlier) {
      outliers.push({
        targetId: entry.targetId,
        encounterId: entry.encounterId,
        candidateId: entry.candidateId,
        classification: screen ? screen.classification : verdict.verdict,
        winRatePct: screen ? screen.winRatePct : verdict.winRatePct,
        wilson95: screen ? screen.wilson95 : verdict.wilson95,
        passBand: entry.passBand,
      });
      if (!outlierCandidateIdsByTarget.has(entry.targetId)) {
        outlierCandidateIdsByTarget.set(entry.targetId, new Set());
      }
      outlierCandidateIdsByTarget.get(entry.targetId).add(entry.candidateId);
    } else if (!verdict.passFailEligible) {
      confirmCandidates.push({
        targetId: entry.targetId,
        encounterId: entry.encounterId,
        candidateId: entry.candidateId,
        winRatePct: screen ? screen.winRatePct : verdict.winRatePct,
        wilson95: screen ? screen.wilson95 : verdict.wilson95,
        passBand: entry.passBand,
      });
    }
  }

  const outlierTargetIds = [...outlierCandidateIdsByTarget.keys()];
  const sharedEnvelope = {
    ...(spec.planVersions ? { planVersions: spec.planVersions } : {}),
    ...(spec.limits ? { limits: spec.limits } : {}),
    defaults: {
      workers: spec.defaults?.workers ?? 2,
    },
  };

  const outlierRemeasureBatch = outlierTargetIds.length > 0
    ? {
        ...sharedEnvelope,
        stage: {
          mode: 'anomaly',
          seedStart: spec.stage.seedStart,
          trialCount: Math.min(spec.stage.trialCount, DEFAULT_TRIAL_COUNT),
          confirmCount: Math.max(spec.stage.confirmCount, minConfirmSeeds),
          gatePolicy: spec.stage.gatePolicy,
          gateGear: spec.stage.gateGear,
        },
        targets: spec.targets
          .filter(t => outlierCandidateIdsByTarget.has(t.id))
          .map(t => serializeTargetForFollowUp(t, outlierCandidateIdsByTarget.get(t.id))),
      }
    : null;

  const confirmSeedCount = Math.max(spec.stage.confirmCount ?? minConfirmSeeds, minConfirmSeeds);
  const confirmBatch = {
    ...sharedEnvelope,
    stage: {
      mode: 'single',
      seedStart: spec.stage.seedStart,
      trialCount: confirmSeedCount,
      confirmCount: confirmSeedCount,
      gatePolicy: spec.stage.gatePolicy,
      gateGear: spec.stage.gateGear,
    },
    targets: spec.targets.map(t => serializeTargetForFollowUp(t)),
  };

  return {
    confirmMinSeeds: minConfirmSeeds,
    outliers,
    confirmCandidates,
    outlierTargetIds,
    outlierRemeasureBatch,
    confirmBatch,
  };
}

function sumOptionalMs(values) {
  const valid = values.filter(v => typeof v === 'number' && Number.isFinite(v));
  if (!valid.length) return null;
  return Math.round(valid.reduce((acc, v) => acc + v, 0));
}

function maxOptionalMs(values) {
  const valid = values.filter(v => typeof v === 'number' && Number.isFinite(v));
  if (!valid.length) return null;
  return Math.round(Math.max(...valid));
}

function summarizeShardTimingsGroup(items) {
  return {
    jobs: items.length,
    ciWaitMs: sumOptionalMs(items.map(i => i.timing?.ciWaitMs)),
    buildMs: sumOptionalMs(items.map(i => i.timing?.buildMs)),
    arrivalPrepMs: Math.round(items.reduce((acc, i) => acc + (i.timing?.arrivalPrepMs ?? 0), 0)),
    combatMs: Math.round(items.reduce((acc, i) => acc + (i.timing?.combatMs ?? 0), 0)),
    aggregationMs: Math.round(items.reduce((acc, i) => acc + (i.timing?.aggregationMs ?? 0), 0)),
    reuseLookupMs: Math.round(items.reduce((acc, i) => acc + (i.timing?.reuseLookupMs ?? 0), 0)),
    wallElapsedMs: Math.round(items.reduce((acc, i) => acc + (i.timing?.wallElapsedMs ?? 0), 0)),
    maxJobCiWaitMs: maxOptionalMs(items.map(i => i.timing?.ciWaitMs)),
    maxJobBuildMs: maxOptionalMs(items.map(i => i.timing?.buildMs)),
    maxJobWallElapsedMs: maxOptionalMs(items.map(i => i.timing?.wallElapsedMs)),
    reusedSeeds: items.reduce((acc, i) => acc + (i.reusedSeeds ?? 0), 0),
    simulatedSeeds: items.reduce((acc, i) => acc + (i.simulatedSeeds ?? 0), 0),
  };
}

/**
 * Aggregates per-job timing records plus gate and merge aggregation durations
 * into a unified fixed-cost timing breakdown (CI wait, build, arrival prep, combat, aggregation).
 */
export function aggregateTimingBreakdown({
  shardTimings = [],
  gateAggregationMs = 0,
  mergeAggregationMs = 0,
} = {}) {
  const normalizedJobs = shardTimings.map(item => ({
    stage: item.stage ?? 'trial',
    jobId: item.jobId ?? `${item.targetId ?? 'job'}`,
    targetId: item.targetId ?? null,
    seedCount: item.seedCount ?? null,
    workers: item.workers ?? null,
    reusedSeeds: item.reusedSeeds ?? 0,
    simulatedSeeds: item.simulatedSeeds ?? 0,
    timing: {
      ciWaitMs: parseOptionalNonNegNumber(item.timing?.ciWaitMs),
      buildMs: parseOptionalNonNegNumber(item.timing?.buildMs),
      arrivalPrepMs: parseOptionalNonNegNumber(item.timing?.arrivalPrepMs) ?? 0,
      combatMs: parseOptionalNonNegNumber(item.timing?.combatMs) ?? 0,
      aggregationMs: parseOptionalNonNegNumber(item.timing?.aggregationMs) ?? 0,
      reuseLookupMs: parseOptionalNonNegNumber(item.timing?.reuseLookupMs) ?? 0,
      wallElapsedMs: parseOptionalNonNegNumber(item.timing?.wallElapsedMs) ?? 0,
    },
  }));

  const STAGE_ORDER = ['trial', 'anomaly', 'single', 'confirm'];
  const stageNames = [...new Set(normalizedJobs.map(j => j.stage))].sort((a, b) => {
    const ia = STAGE_ORDER.indexOf(a);
    const ib = STAGE_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
  const byStage = {};
  for (const stage of stageNames) {
    byStage[stage] = summarizeShardTimingsGroup(normalizedJobs.filter(j => j.stage === stage));
  }
  const gateMs = parseOptionalNonNegNumber(gateAggregationMs) ?? 0;
  const mergeMs = parseOptionalNonNegNumber(mergeAggregationMs) ?? 0;
  byStage.gate = { aggregationMs: gateMs };
  byStage.merge = { aggregationMs: mergeMs };

  const allShards = summarizeShardTimingsGroup(normalizedJobs);
  const totals = {
    jobs: allShards.jobs,
    ciWaitMs: allShards.ciWaitMs,
    buildMs: allShards.buildMs,
    arrivalPrepMs: allShards.arrivalPrepMs,
    combatMs: allShards.combatMs,
    aggregationMs: allShards.aggregationMs + gateMs + mergeMs,
    reuseLookupMs: allShards.reuseLookupMs,
    shardWallElapsedMs: allShards.wallElapsedMs,
    reusedSeeds: allShards.reusedSeeds,
    simulatedSeeds: allShards.simulatedSeeds,
  };

  return {
    unit: 'ms',
    note: 'ciWaitMs and buildMs are per-job fixed costs summed across shard jobs; arrivalPrepMs and combatMs are worker-time sums; aggregationMs includes shard summarize + gate + merge.',
    totals,
    byStage,
    jobs: normalizedJobs,
  };
}

function formatDurationCell(ms) {
  if (ms === null || ms === undefined) return '-';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatTimingBreakdownMarkdown(breakdown) {
  if (!breakdown || !breakdown.totals) return '';
  const lines = [
    '| Stage | Jobs | CI Wait | Build | Arrival Prep | Combat | Aggregation | Reused / Simulated |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const [stage, info] of Object.entries(breakdown.byStage ?? {})) {
    if (stage === 'gate' || stage === 'merge') {
      lines.push(`| ${stage} | 1 | - | - | - | - | ${formatDurationCell(info.aggregationMs)} | - |`);
    } else {
      lines.push(
        `| ${stage} | ${info.jobs} | ${formatDurationCell(info.ciWaitMs)} | ${formatDurationCell(info.buildMs)} | ` +
        `${formatDurationCell(info.arrivalPrepMs)} | ${formatDurationCell(info.combatMs)} | ` +
        `${formatDurationCell(info.aggregationMs)} | ${info.reusedSeeds} / ${info.simulatedSeeds} |`,
      );
    }
  }
  const t = breakdown.totals;
  lines.push(
    `| **total** | ${t.jobs} | ${formatDurationCell(t.ciWaitMs)} | ${formatDurationCell(t.buildMs)} | ` +
    `${formatDurationCell(t.arrivalPrepMs)} | ${formatDurationCell(t.combatMs)} | ` +
    `${formatDurationCell(t.aggregationMs)} | ${t.reusedSeeds} / ${t.simulatedSeeds} |`,
  );
  return lines.join('\n') + '\n';
}

export function findShardTimingFiles(rootDirs) {
  const files = [];
  for (const rootDir of rootDirs) {
    if (!rootDir || !existsSync(rootDir)) continue;
    const direct = join(rootDir, 'shard-timing.json');
    if (existsSync(direct)) files.push(direct);
    for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const nested = join(rootDir, entry.name, 'shard-timing.json');
      if (existsSync(nested)) files.push(nested);
    }
  }
  return [...new Set(files)].sort();
}

export function mergeConditionShards(shardDirs, expected) {
  const mergeStart = performance.now();
  const validDirs = shardDirs.filter(d => existsSync(join(d, 'summary.json')) && existsSync(join(d, 'seeds.jsonl'))).sort();
  if (!validDirs.length || validDirs.length !== shardDirs.length) {
    throw new Error('No shard outputs found to merge.');
  }

  const summaries = validDirs.map(d => JSON.parse(readFileSync(join(d, 'summary.json'), 'utf8')));
  const rows = validDirs.flatMap(d =>
    readFileSync(join(d, 'seeds.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line)),
  );
  rows.sort((a, b) => a.seed - b.seed);

  const first = summaries[0];
  // enemy is a sample from the first reached seed, absent on unreached shards.
  const tuningKey = ({ enemy, ...tuning }) => JSON.stringify(tuning);
  for (const s of summaries.slice(1)) {
    if (
      JSON.stringify(s.target) !== JSON.stringify(first.target) ||
      JSON.stringify(s.version) !== JSON.stringify(first.version) ||
      s.arrivalConstructionVersion !== first.arrivalConstructionVersion ||
      JSON.stringify(s.route) !== JSON.stringify(first.route) ||
      JSON.stringify(s.policies) !== JSON.stringify(first.policies) ||
      tuningKey(s.tuning) !== tuningKey(first.tuning)
    ) {
      throw new Error('Shard mismatch: target/version/tuning differ between shards.');
    }
  }

  const seeds = rows.map(r => r.seed);
  if (new Set(seeds).size !== seeds.length) {
    throw new Error('Duplicate seeds detected across shards.');
  }

  if (expected?.planVersions) {
    for (const s of summaries) {
      assertBindingsMatchPlanVersions(s.version, expected.planVersions, 'plan.planVersions');
    }
  }

  if (expected && (rows.length !== expected.count ||
      rows.some((row, i) => row.seed !== expected.start + i || row.encounterId !== expected.encounterId))) {
    throw new Error('Incomplete or unexpected seed range or encounter.');
  }

  const gears = first.route.gears;
  const policies = first.policies;
  const cells = [];

  for (const gear of gears) {
    const gearRows = rows.map(r => r.byGear[gear]);
    const reachedRows = gearRows.filter(r => r.reached);
    const n = reachedRows.length;
    for (const policy of policies) {
      const trials = reachedRows.map(r => r.byPolicy[policy]);
      const countOutcome = outcome => trials.filter(t => t.outcome === outcome).length;
      const wins = countOutcome('VICTORY');
      const ctb = distributionStats(trials.map(t => t.ctb));
      const dmg = distributionStats(trials.map(t => (t.heroMaxHp ? t.heroDamage / t.heroMaxHp : 0)));
      cells.push({
        gear,
        policy,
        requested: rows.length,
        reached: n,
        unreached: rows.length - n,
        wins,
        defeats: countOutcome('DEFEAT'),
        retreats: countOutcome('RETREAT'),
        aborts: countOutcome('ABORT'),
        errors: countOutcome('ERROR'),
        winRate: n ? Number((wins / n).toFixed(4)) : null,
        winRatePct: n ? `${(100 * wins / n).toFixed(1)}%` : 'N/A',
        wilson95: wilson95Interval(wins, n),
        ctbMedian: ctb.median,
        ctbP90: ctb.p90,
        heroDamageRatioMedian: dmg.median !== null ? Number(dmg.median.toFixed(4)) : null,
      });
    }
  }

  const shardTimings = summaries.map(s => s.execution?.timing).filter(Boolean);
  const shardReuse = summaries.map(s => s.execution?.resultReuse).filter(Boolean);
  const mergeAggregationMs = Math.round(performance.now() - mergeStart);
  const executionTiming = {
    ciWaitMs: sumOptionalMs(shardTimings.map(t => t.ciWaitMs)),
    buildMs: sumOptionalMs(shardTimings.map(t => t.buildMs)),
    arrivalPrepMs: Math.round(shardTimings.reduce((acc, t) => acc + (t.arrivalPrepMs ?? 0), 0)),
    combatMs: Math.round(shardTimings.reduce((acc, t) => acc + (t.combatMs ?? 0), 0)),
    aggregationMs: Math.round(shardTimings.reduce((acc, t) => acc + (t.aggregationMs ?? 0), 0)) + mergeAggregationMs,
    reuseLookupMs: Math.round(shardTimings.reduce((acc, t) => acc + (t.reuseLookupMs ?? 0), 0)),
    wallElapsedMs: Math.round(shardTimings.reduce((acc, t) => acc + (t.wallElapsedMs ?? 0), 0)),
    shardCount: validDirs.length,
    workerTimeBasis: 'sum-across-workers',
  };
  const executionReuse = shardReuse.length
    ? {
        enabled: shardReuse.some(r => r.enabled),
        keyHash: shardReuse.find(r => r.keyHash)?.keyHash ?? null,
        hits: shardReuse.reduce((acc, r) => acc + (r.hits ?? 0), 0),
        misses: shardReuse.reduce((acc, r) => acc + (r.misses ?? 0), 0),
        reusedSeeds: shardReuse.reduce((acc, r) => acc + (r.reusedSeeds ?? 0), 0),
        simulatedSeeds: shardReuse.reduce((acc, r) => acc + (r.simulatedSeeds ?? 0), 0),
      }
    : undefined;

  const summary = {
    schemaVersion: first.schemaVersion,
    arrivalConstructionVersion: first.arrivalConstructionVersion,
    tool: `${first.tool} (merged from ${validDirs.length} shards)`,
    version: first.version,
    target: first.target,
    route: first.route,
    tuning: { ...first.tuning, enemy: gears.map(g => rows.find(r => r.byGear[g].reached)?.byGear[g].enemy).find(Boolean) ?? null },
    seeds: {
      count: rows.length,
      start: seeds[0],
      end: seeds[seeds.length - 1],
      contiguous: seeds.every((s, i) => i === 0 || s === seeds[i - 1] + 1),
    },
    policies,
    execution: {
      timing: executionTiming,
      ...(executionReuse ? { resultReuse: executionReuse } : {}),
    },
    cells,
  };

  return { summary, rows };
}

export function findCandidateShardDirs(rootDirs, targetId, candidateId) {
  const dirs = [];
  for (const rootDir of rootDirs) {
    if (!rootDir || !existsSync(rootDir)) continue;
    const direct = join(rootDir, targetId, candidateId);
    if (existsSync(join(direct, 'summary.json'))) {
      dirs.push(direct);
    }
    for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const nested = join(rootDir, entry.name, targetId, candidateId);
      if (existsSync(join(nested, 'summary.json'))) {
        dirs.push(nested);
      }
    }
  }
  return [...new Set(dirs)].sort();
}

export function formatBatchMarkdownTable(entries) {
  const lines = [
    '| Target | Candidate | Stage | Seeds | skill (Wilson95) | reactive | Status |',
    '| --- | --- | --- | ---: | --- | --- | --- |',
  ];
  for (const e of entries) {
    const gear = e.gate?.gear ?? e.screening?.gear ?? e.verdict?.gear ?? e.summary.route.gears[0];
    const skill = e.summary.cells.find(c => c.gear === gear && c.policy === 'skill');
    const reactive = e.summary.cells.find(c => c.gear === gear && c.policy === 'reactive');
    const skillStr = skill
      ? `${skill.winRatePct} (${skill.wins}/${skill.reached})${skill.wilson95 ? ` [${(skill.wilson95.lower * 100).toFixed(1)}-${(skill.wilson95.upper * 100).toFixed(1)}%]` : ''}`
      : '-';
    const reactiveStr = reactive
      ? `${reactive.winRatePct} (${reactive.wins}/${reactive.reached})`
      : '-';
    let statusStr = '-';
    if (e.screening) {
      statusStr = `${e.screening.isOutlier ? 'OUTLIER' : 'CONFIRM_CANDIDATE'} (${e.screening.classification}; screening-only)`;
    } else if (e.gate) {
      const verdictSuffix = e.verdict?.passFailEligible ? ` / ${e.verdict.verdict}` : '';
      statusStr = `${e.gate.advance ? 'ADVANCE' : 'PRUNED'} (${e.gate.reason})${verdictSuffix}`;
    } else if (e.verdict) {
      statusStr = e.verdict.passFailEligible
        ? `${e.verdict.verdict} (confirm ${e.verdict.measuredSeeds} seeds)`
        : `${e.verdict.verdict} (${e.verdict.measuredSeeds}/${e.verdict.minConfirmSeeds} seeds)`;
    }
    lines.push(`| ${e.targetId} | ${e.candidateId} | ${e.stage} | ${e.summary.seeds.count} | ${skillStr} | ${reactiveStr} | ${statusStr} |`);
  }
  return lines.join('\n') + '\n';
}
