import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BATCH_SCHEMA_VERSION = '1.0.0';
export const DEFAULT_TRIAL_COUNT = 24;
export const DEFAULT_CONFIRM_COUNT = 96;
export const DEFAULT_SEED_START = 132;
export const DEFAULT_GATE_POLICY = 'skill';
export const DEFAULT_GATE_GEAR = 'budget-max';

export const PASS_BAND_PRESETS = Object.freeze({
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

export function normalizeBatchSpec(rawInput, options = {}) {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    throw new Error('Measurement input must be a JSON object.');
  }

  // Legacy single condition_json compatibility
  if (!Array.isArray(rawInput.targets) && typeof rawInput.encounterId === 'string') {
    const { start, count } = extractSeedStartAndCount(rawInput.seeds);
    if (rawInput.seeds?.start === undefined || count === null) {
      throw new Error('condition_json requires seeds as { start, count }.');
    }
    const mode = options.stageMode ?? 'single';
    if (mode !== 'single' && mode !== 'staged') {
      throw new Error(`Unsupported stageMode "${mode}". Supported: single, staged`);
    }
    const trialCount = mode === 'staged'
      ? parsePositiveSafeInt(options.trialCount ?? DEFAULT_TRIAL_COUNT, 'trialCount')
      : parsePositiveSafeInt(count ?? DEFAULT_CONFIRM_COUNT, 'seeds.count');
    const confirmCount = mode === 'staged'
      ? parsePositiveSafeInt(options.confirmCount ?? count ?? DEFAULT_CONFIRM_COUNT, 'confirmCount')
      : trialCount;
    if (confirmCount < trialCount) {
      throw new Error(`confirmCount (${confirmCount}) must be >= trialCount (${trialCount}).`);
    }

    const baseCondition = { ...rawInput };
    delete baseCondition.overrides;
    delete baseCondition.seeds;
    delete baseCondition.outputDir;

    const targetId = sanitizeId(rawInput.encounterId, 'target-1');
    const gatePolicy = options.gatePolicy ?? (Array.isArray(rawInput.policies) && rawInput.policies.includes('skill') ? 'skill' : (rawInput.policies?.[0] ?? DEFAULT_GATE_POLICY));
    const gateGear = options.gateGear ?? (Array.isArray(rawInput.route?.gears) ? rawInput.route.gears[0] : DEFAULT_GATE_GEAR);

    return {
      schemaVersion: BATCH_SCHEMA_VERSION,
      legacySingle: true,
      defaults: {
        workers: options.workers ?? rawInput.workers ?? 2,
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
      targets: [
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
      ],
    };
  }

  if (!Array.isArray(rawInput.targets) || rawInput.targets.length === 0) {
    throw new Error('Batch spec must include a non-empty "targets" array (or a single condition with "encounterId").');
  }

  const defaults = (rawInput.defaults && typeof rawInput.defaults === 'object') ? { ...rawInput.defaults } : {};
  const rawStage = (rawInput.stage && typeof rawInput.stage === 'object') ? rawInput.stage : {};
  const mode = options.stageMode ?? rawStage.mode ?? 'staged';
  if (mode !== 'single' && mode !== 'staged') {
    throw new Error(`stage.mode must be "staged" or "single" (got ${JSON.stringify(mode)}).`);
  }

  const defaultSeeds = extractSeedStartAndCount(defaults.seeds, DEFAULT_SEED_START);
  const seedStart = parseSafeInt(rawStage.seedStart ?? defaultSeeds.start, 'stage.seedStart');
  const trialCount = parsePositiveSafeInt(
    options.trialCount ?? rawStage.trialCount ?? (mode === 'single' ? (defaultSeeds.count ?? DEFAULT_TRIAL_COUNT) : DEFAULT_TRIAL_COUNT),
    'stage.trialCount',
  );
  const confirmCount = mode === 'staged'
    ? parsePositiveSafeInt(options.confirmCount ?? rawStage.confirmCount ?? DEFAULT_CONFIRM_COUNT, 'stage.confirmCount')
    : trialCount;
  if (confirmCount < trialCount) {
    throw new Error(`stage.confirmCount (${confirmCount}) must be >= stage.trialCount (${trialCount}).`);
  }

  const gatePolicy = options.gatePolicy ?? rawStage.gatePolicy ?? DEFAULT_GATE_POLICY;
  const gateGear = options.gateGear ?? rawStage.gateGear ?? DEFAULT_GATE_GEAR;
  const defaultWorkers = options.workers ?? defaults.workers ?? 2;

  if (defaults.overrides !== undefined) throw new Error('Put overrides on the target or its candidates.');
  const seenTargetIds = new Set();
  const targets = rawInput.targets.map((rawTarget, idx) => {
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
    const conditionBase = {
      policies: ['skill', 'reactive'],
      ...defaults,
      ...rawTarget,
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

  return {
    schemaVersion: BATCH_SCHEMA_VERSION,
    legacySingle: false,
    defaults: {
      workers: defaultWorkers,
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

export function planStageMatrix(spec, stageName, { shardsPerTarget = 1, survivingByTarget = null } = {}) {
  parsePositiveSafeInt(shardsPerTarget, 'shardsPerTarget');
  const include = [];

  if (stageName === 'trial') {
    const count = spec.stage.mode === 'staged' ? spec.stage.trialCount : spec.stage.singleCount;
    const ranges = splitSeedRange(spec.stage.seedStart, count, shardsPerTarget);
    for (let targetIndex = 0; targetIndex < spec.targets.length; targetIndex++) {
      const target = spec.targets[targetIndex];
      const candidateIds = target.candidates.map(c => c.id);
      for (const r of ranges) {
        include.push({
          jobId: `${target.id}__s${r.shard}`,
          stage: spec.stage.mode === 'staged' ? 'trial' : 'single',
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
    return { include };
  }

  if (stageName === 'confirm') {
    if (spec.stage.mode !== 'staged') return { include: [] };
    const remainingCount = spec.stage.confirmCount - spec.stage.trialCount;
    if (remainingCount <= 0) return { include: [] };
    const confirmStart = spec.stage.seedStart + spec.stage.trialCount;
    const ranges = splitSeedRange(confirmStart, remainingCount, shardsPerTarget);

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
    return { include };
  }

  throw new Error(`Unknown stageName "${stageName}". Expected "trial" or "confirm".`);
}

export function buildConditionForCandidate(spec, target, candidate, { seedStart, seedCount, workers, outputDir, checkpointDir, noCheckpoint = false }) {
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

export function mergeConditionShards(shardDirs, expected) {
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
    '| Target | Candidate | Stage | Seeds | skill (Wilson95) | reactive | Gate |',
    '| --- | --- | --- | ---: | --- | --- | --- |',
  ];
  for (const e of entries) {
    const gear = e.gate?.gear ?? e.summary.route.gears[0];
    const skill = e.summary.cells.find(c => c.gear === gear && c.policy === 'skill');
    const reactive = e.summary.cells.find(c => c.gear === gear && c.policy === 'reactive');
    const skillStr = skill
      ? `${skill.winRatePct} (${skill.wins}/${skill.reached})${skill.wilson95 ? ` [${(skill.wilson95.lower * 100).toFixed(1)}-${(skill.wilson95.upper * 100).toFixed(1)}%]` : ''}`
      : '-';
    const reactiveStr = reactive
      ? `${reactive.winRatePct} (${reactive.wins}/${reactive.reached})`
      : '-';
    const gateStr = e.gate ? `${e.gate.advance ? 'ADVANCE' : 'PRUNED'} (${e.gate.reason})` : '-';
    lines.push(`| ${e.targetId} | ${e.candidateId} | ${e.stage} | ${e.summary.seeds.count} | ${skillStr} | ${reactiveStr} | ${gateStr} |`);
  }
  return lines.join('\n') + '\n';
}
