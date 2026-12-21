#!/usr/bin/env node
/**
 * Batch & staged boss measurement orchestrator for Necromance Brave.
 *
 * Subcommands:
 *   plan       Normalize batch_json (or legacy condition_json) and emit bounded Stage 1 matrix.
 *   run-shard  Run one (target, seedShard) across its candidates with shared checkpoints & exact-key reuse.
 *   gate       Merge Stage 1 trial shards, apply anomaly screening or Wilson-95% gate, emit bounded Stage 2 matrix.
 *   merge      Merge Stage 1 (+ Stage 2 if any) into unified batch-summary.json with timing breakdown & follow-up plan.
 *   run        Execute the full local batch (Stage 1 -> Gate -> Stage 2 -> Merge) in one command.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import {
  aggregateTimingBreakdown,
  buildConditionForCandidate,
  buildFollowUpPlan,
  evaluateAnomalyScreen,
  evaluateConfirmationVerdict,
  evaluateTrialGate,
  findCandidateShardDirs,
  findShardTimingFiles,
  formatBatchMarkdownTable,
  formatTimingBreakdownMarkdown,
  mergeConditionShards,
  normalizeBatchSpec,
  planStageExecution,
  resolveEffectiveWorkersForBudget,
} from './lib/measure-boss-batch.mjs';

const REPEATABLE_FLAGS = new Set(['reuse-dir']);

function parseFlags(argv) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      let value;
      if (next === undefined || next.startsWith('--')) {
        value = true;
      } else {
        value = next;
        i++;
      }
      if (REPEATABLE_FLAGS.has(key)) {
        if (!Array.isArray(flags[key])) flags[key] = [];
        if (typeof value === 'string') flags[key].push(value);
      } else {
        flags[key] = value;
      }
    } else {
      positionals.push(arg);
    }
  }
  return { flags, positionals };
}

function writeJson(filePath, data) {
  mkdirSync(resolve(filePath, '..'), { recursive: true });
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n');
}

function writeGithubOutput(githubOutputPath, pairs) {
  if (!githubOutputPath) return;
  const lines = [];
  for (const [k, v] of Object.entries(pairs)) {
    const str = typeof v === 'string' ? v : JSON.stringify(v);
    if (str.includes('\n')) {
      const delim = `EOF_${k}_${Date.now()}`;
      lines.push(`${k}<<${delim}\n${str}\n${delim}`);
    } else {
      lines.push(`${k}=${str}`);
    }
  }
  appendFileSync(githubOutputPath, lines.join('\n') + '\n');
}

function loadUpdatePlan(flags) {
  const planPath = flags['update-plan'] ?? process.env.UPDATE_PLAN_PATH ?? '';
  if (!planPath) return null;
  return JSON.parse(readFileSync(resolve(planPath), 'utf8'));
}

function loadRawSpec(flags, updatePlan) {
  if (flags.file) {
    return JSON.parse(readFileSync(resolve(flags.file), 'utf8'));
  }
  const batchRaw = (flags['batch-json'] ?? process.env.BATCH_JSON ?? '').trim();
  const condRaw = (flags['condition-json'] ?? process.env.CONDITION_JSON ?? '').trim();
  if (batchRaw) return JSON.parse(batchRaw);
  if (condRaw) return JSON.parse(condRaw);
  if (updatePlan) return updatePlan;
  throw new Error('Provide --file <path>, --update-plan <path>, --batch-json / BATCH_JSON, or --condition-json / CONDITION_JSON.');
}

function parseOptionalIntFlag(raw) {
  if (raw === undefined || raw === null || raw === '' || raw === true) return undefined;
  return Number(raw);
}

function parseLimitsFlags(flags) {
  const limits = {};
  const maxStageJobs = parseOptionalIntFlag(flags['max-jobs'] ?? process.env.MAX_STAGE_JOBS);
  const maxParallelJobs = parseOptionalIntFlag(flags['max-parallel'] ?? process.env.MAX_PARALLEL_JOBS);
  const maxTotalWorkers = parseOptionalIntFlag(flags['max-total-workers'] ?? process.env.MAX_TOTAL_WORKERS);
  const maxWorkersPerJob = parseOptionalIntFlag(flags['max-workers-per-job'] ?? process.env.MAX_WORKERS_PER_JOB);
  if (maxStageJobs !== undefined) limits.maxStageJobs = maxStageJobs;
  if (maxParallelJobs !== undefined) limits.maxParallelJobs = maxParallelJobs;
  if (maxTotalWorkers !== undefined) limits.maxTotalWorkers = maxTotalWorkers;
  if (maxWorkersPerJob !== undefined) limits.maxWorkersPerJob = maxWorkersPerJob;
  return limits;
}

function collectReuseDirsFlag(flags) {
  const dirs = [];
  if (Array.isArray(flags['reuse-dir'])) dirs.push(...flags['reuse-dir']);
  else if (typeof flags['reuse-dir'] === 'string') dirs.push(flags['reuse-dir']);
  if (process.env.REUSE_DIRS) dirs.push(process.env.REUSE_DIRS);
  return dirs;
}

async function cmdPlan(flags) {
  const updatePlan = loadUpdatePlan(flags);
  const raw = loadRawSpec(flags, updatePlan);
  const stageMode = flags['stage-mode'] && flags['stage-mode'] !== 'auto' ? flags['stage-mode'] : undefined;
  const trialCount = flags['trial-count'] ? Number(flags['trial-count']) : undefined;
  const confirmCount = flags['confirm-count'] ? Number(flags['confirm-count']) : undefined;
  const workers = flags.workers ?? undefined;
  const shards = flags.shards ? Number(flags.shards) : 1;
  const targetIds = flags['target-ids'] ?? process.env.TARGET_IDS ?? undefined;
  const limits = parseLimitsFlags(flags);
  const reuseDirs = collectReuseDirsFlag(flags);

  const spec = normalizeBatchSpec(raw, {
    stageMode,
    trialCount,
    confirmCount,
    workers,
    updatePlan,
    targetIds,
    limits,
    reuseDirs,
  });
  const { matrix, concurrency } = planStageExecution(spec, 'trial', {
    shardsPerTarget: shards,
    workers: workers ?? spec.defaults.workers,
  });

  const plan = { spec, trialMatrix: matrix, concurrency };
  if (flags['out-plan']) {
    writeJson(resolve(flags['out-plan']), plan);
  }

  writeGithubOutput(flags['github-output'] ?? process.env.GITHUB_OUTPUT, {
    matrix,
    plan_json: spec,
    stage_mode: spec.stage.mode,
    legacy_single: spec.legacySingle ? 'true' : 'false',
    job_count: String(matrix.include.length),
    max_parallel: String(concurrency.maxParallel),
    concurrency_json: concurrency,
    stage1_queued_at_ms: String(Date.now()),
    ...(spec.planVersions ? { plan_versions: spec.planVersions } : {}),
  });

  const capNote = concurrency.shardsCapped
    ? ` (shards capped ${concurrency.requestedShardsPerTarget} -> ${concurrency.effectiveShardsPerTarget} by maxStageJobs=${concurrency.limits.maxStageJobs})`
    : '';
  console.log(
    `Planned ${matrix.include.length} stage-1 job(s) across ${spec.targets.length} target(s) ` +
    `[mode=${spec.stage.mode}, maxParallel=${concurrency.maxParallel}, workers=${concurrency.workersPerJob}, ` +
    `maxConcurrentWorkers=${concurrency.maxConcurrentWorkers}/${concurrency.limits.maxTotalWorkers}]${capNote}.`,
  );
  return plan;
}

function readPlan(flags) {
  const plan = JSON.parse(flags.plan ? readFileSync(resolve(flags.plan), 'utf8') : process.env.PLAN_JSON);
  return plan.spec ?? plan;
}

async function cmdRunShard(flags) {
  const shardWallStart = performance.now();
  const spec = readPlan(flags);

  const targetId = flags['target-id'];
  const seedStart = Number(flags['seed-start']);
  const seedCount = Number(flags['seed-count']);
  const candidateIds = flags['candidate-ids']
    ? String(flags['candidate-ids']).split(',').map(s => s.trim()).filter(Boolean)
    : null;
  const outDir = resolve(flags['output-dir'] ?? 'shard-out');
  const checkpointDir = resolve(flags['checkpoint-dir'] ?? join(outDir, '_checkpoints'));
  const noCheckpoint = Boolean(flags['no-checkpoint']);
  const requestedWorkers = flags.workers ?? spec.defaults.workers ?? 2;
  const effectiveWorkers = resolveEffectiveWorkersForBudget(requestedWorkers, spec.limits);
  const reuseDirs = collectReuseDirsFlag(flags);
  const ciWaitMs = parseOptionalIntFlag(flags['ci-wait-ms'] ?? process.env.MEASURE_CI_WAIT_MS);
  const buildMs = parseOptionalIntFlag(flags['build-ms'] ?? process.env.MEASURE_BUILD_MS);
  const stageLabel = flags.stage ?? (spec.stage.mode === 'staged' ? 'trial' : spec.stage.mode);
  const jobId = flags['job-id'] ?? `${targetId}__${seedStart}_${seedCount}`;

  const target = spec.targets.find(t => t.id === targetId);
  if (!target) throw new Error(`Target "${targetId}" not found in plan.`);

  const selectedCandidates = candidateIds
    ? candidateIds.map(id => {
        const found = target.candidates.find(c => c.id === id);
        if (!found) throw new Error(`Candidate "${id}" not found in target "${targetId}".`);
        return found;
      })
    : target.candidates;

  const { normalizeCondition, runCandidateGroup } = await import('./measure-necromance-boss.mjs');

  const timingInput = (ciWaitMs !== undefined || buildMs !== undefined)
    ? { ciWaitMs: ciWaitMs ?? null, buildMs: buildMs ?? null }
    : null;

  const conditions = selectedCandidates.map(candidate => {
    const candOut = join(outDir, target.id, candidate.id);
    const rawCondition = buildConditionForCandidate(spec, target, candidate, {
      seedStart,
      seedCount,
      workers: effectiveWorkers,
      outputDir: candOut,
      checkpointDir,
      noCheckpoint,
      reuseDirs,
      timing: timingInput,
    });
    return normalizeCondition(rawCondition, {
      workers: effectiveWorkers,
      outputDir: candOut,
      checkpointDir,
      noCheckpoint,
      reuseDirs,
      ciWaitMs,
      buildMs,
    });
  });
  const results = await runCandidateGroup(conditions);

  let arrivalPrepMs = 0;
  let combatMs = 0;
  let aggregationMs = 0;
  let reuseLookupMs = 0;
  let reusedSeeds = 0;
  let simulatedSeeds = 0;

  results.forEach(({ summary }, index) => {
    const candidate = selectedCandidates[index];
    const t = summary.execution?.timing;
    const r = summary.execution?.resultReuse;
    arrivalPrepMs += t?.arrivalPrepMs ?? 0;
    combatMs += t?.combatMs ?? 0;
    aggregationMs += t?.aggregationMs ?? 0;
    reuseLookupMs = Math.max(reuseLookupMs, t?.reuseLookupMs ?? 0);
    reusedSeeds += r?.reusedSeeds ?? 0;
    simulatedSeeds += r?.simulatedSeeds ?? summary.seeds.count;
    const reuseNote = r?.reusedSeeds ? ` | reused ${r.reusedSeeds}/${summary.seeds.count}` : '';
    console.log(
      `[${target.id}/${candidate.id}] seeds ${seedStart}..${seedStart + seedCount - 1} (${seedCount}) done | ` +
      summary.cells.map(c => `${c.policy}:${c.winRatePct}`).join(', ') + reuseNote,
    );
  });

  const shardTiming = {
    schemaVersion: spec.schemaVersion,
    stage: stageLabel,
    jobId,
    targetId: target.id,
    encounterId: target.encounterId,
    seedStart,
    seedCount,
    candidateIds: selectedCandidates.map(c => c.id),
    workers: effectiveWorkers,
    reusedSeeds,
    simulatedSeeds,
    timing: {
      ciWaitMs: ciWaitMs ?? null,
      buildMs: buildMs ?? null,
      arrivalPrepMs: Math.round(arrivalPrepMs),
      combatMs: Math.round(combatMs),
      aggregationMs: Math.round(aggregationMs),
      reuseLookupMs: Math.round(reuseLookupMs),
      wallElapsedMs: Math.round(performance.now() - shardWallStart),
    },
  };
  writeJson(join(outDir, 'shard-timing.json'), shardTiming);

  return results;
}

function mergeTrial(spec, target, dirs) {
  const { mode, trialCount, singleCount, seedStart } = spec.stage;
  return mergeConditionShards(dirs, {
    encounterId: target.encounterId,
    start: seedStart,
    count: mode === 'single' ? singleCount : trialCount,
    ...(spec.planVersions ? { planVersions: spec.planVersions } : {}),
  });
}

async function cmdGate(flags) {
  const gateStarted = performance.now();
  const spec = readPlan(flags);

  const trialDir = resolve(flags['trial-dir'] ?? 'trial-shards');
  const confirmShards = flags['confirm-shards'] ? Number(flags['confirm-shards']) : 4;
  const workers = flags.workers ?? spec.defaults.workers;

  const trialEntries = [];
  const survivingByTarget = Object.create(null);

  for (const target of spec.targets) {
    survivingByTarget[target.id] = [];
    for (const candidate of target.candidates) {
      const shardDirs = findCandidateShardDirs([trialDir], target.id, candidate.id);
      const { summary } = mergeTrial(spec, target, shardDirs);
      const gate = spec.stage.mode === 'staged'
        ? evaluateTrialGate(summary, target.passBand)
        : null;
      const screening = spec.stage.mode === 'anomaly'
        ? evaluateAnomalyScreen(summary, target.passBand)
        : null;
      const verdict = spec.stage.mode === 'single'
        ? evaluateConfirmationVerdict(summary, target.passBand)
        : null;
      if (gate?.advance) {
        survivingByTarget[target.id].push(candidate.id);
      }
      const stageLabel = spec.stage.mode === 'staged'
        ? (gate.advance ? 'trial-advance' : 'trial-pruned')
        : spec.stage.mode;
      trialEntries.push({
        targetId: target.id,
        encounterId: target.encounterId,
        candidateId: candidate.id,
        overrides: candidate.overrides,
        passBand: target.passBand,
        stage: stageLabel,
        gate,
        ...(screening ? { screening } : {}),
        ...(verdict ? { verdict } : {}),
        summary,
      });
    }
  }

  const { matrix: confirmMatrix, concurrency: confirmConcurrency } = planStageExecution(spec, 'confirm', {
    shardsPerTarget: confirmShards,
    survivingByTarget,
    workers,
  });
  const hasConfirm = confirmMatrix.include.length > 0;
  const followUp = buildFollowUpPlan(spec, trialEntries);
  const gateAggregationMs = Math.round(performance.now() - gateStarted);

  const report = {
    schemaVersion: spec.schemaVersion,
    stage: spec.stage,
    survivingByTarget,
    confirmJobCount: confirmMatrix.include.length,
    confirmConcurrency,
    followUp,
    timing: {
      aggregationMs: gateAggregationMs,
    },
    entries: trialEntries,
  };

  if (flags['out-report']) {
    writeJson(resolve(flags['out-report']), report);
  }

  const heading = spec.stage.mode === 'anomaly'
    ? '## Stage 1 Anomaly Detection Summary (Screening Only - Not for Pass/Fail)'
    : '## Stage 1 (Trial) & Gate Summary';
  const md = `${heading}\n\n${formatBatchMarkdownTable(trialEntries)}`;
  console.log(md);

  const summaryPath = flags['github-summary'] ?? process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    appendFileSync(summaryPath, md + '\n');
  }

  writeGithubOutput(flags['github-output'] ?? process.env.GITHUB_OUTPUT, {
    confirm_matrix: confirmMatrix,
    has_confirm: hasConfirm ? 'true' : 'false',
    confirm_job_count: String(confirmMatrix.include.length),
    confirm_max_parallel: String(confirmConcurrency.maxParallel),
    confirm_concurrency_json: confirmConcurrency,
    stage2_queued_at_ms: String(Date.now()),
  });

  return { report, confirmMatrix, confirmConcurrency, hasConfirm };
}

function collectShardTimings(trialDir, confirmDir, entries) {
  const files = findShardTimingFiles([trialDir, confirmDir].filter(Boolean));
  if (files.length > 0) {
    return files.map(f => JSON.parse(readFileSync(f, 'utf8')));
  }
  // Fallback for synthetic/legacy test dirs without shard-timing.json
  return entries
    .filter(e => e.summary?.execution?.timing)
    .map(e => ({
      stage: e.stage,
      jobId: `${e.targetId}/${e.candidateId}`,
      targetId: e.targetId,
      seedCount: e.summary.seeds.count,
      reusedSeeds: e.summary.execution?.resultReuse?.reusedSeeds ?? 0,
      simulatedSeeds: e.summary.execution?.resultReuse?.simulatedSeeds ?? e.summary.seeds.count,
      timing: e.summary.execution.timing,
    }));
}

async function cmdMerge(flags) {
  const mergeStarted = performance.now();
  const spec = readPlan(flags);

  const trialDir = flags['trial-dir'] ? resolve(flags['trial-dir']) : null;
  const confirmDir = flags['confirm-dir'] ? resolve(flags['confirm-dir']) : null;
  const outDir = resolve(flags['output-dir'] ?? 'merged-out');
  mkdirSync(outDir, { recursive: true });

  let gateAggregationMs = 0;
  if (flags['trial-report'] && existsSync(resolve(flags['trial-report']))) {
    const trialReport = JSON.parse(readFileSync(resolve(flags['trial-report']), 'utf8'));
    gateAggregationMs = trialReport.timing?.aggregationMs ?? 0;
  }

  const entries = [];
  for (const target of spec.targets) {
    for (const candidate of target.candidates) {
      const trialShards = trialDir ? findCandidateShardDirs([trialDir], target.id, candidate.id) : [];
      const confirmShards = confirmDir ? findCandidateShardDirs([confirmDir], target.id, candidate.id) : [];

      const trial = mergeTrial(spec, target, trialShards);
      const gate = spec.stage.mode === 'staged' ? evaluateTrialGate(trial.summary, target.passBand) : null;
      const screening = spec.stage.mode === 'anomaly' ? evaluateAnomalyScreen(trial.summary, target.passBand) : null;
      if (!gate?.advance && confirmShards.length) throw new Error('Unexpected confirm shards.');
      const { summary, rows } = gate?.advance
        ? mergeConditionShards([...trialShards, ...confirmShards], {
            encounterId: target.encounterId,
            start: spec.stage.seedStart,
            count: spec.stage.confirmCount,
            ...(spec.planVersions ? { planVersions: spec.planVersions } : {}),
          })
        : trial;
      const stageLabel = spec.stage.mode === 'anomaly'
        ? 'anomaly'
        : !gate
          ? 'single'
          : gate.advance
            ? 'confirmed'
            : 'trial-pruned';
      const verdict = evaluateConfirmationVerdict(summary, target.passBand);

      const entryOut = join(outDir, 'entries', target.id, candidate.id);
      mkdirSync(entryOut, { recursive: true });
      writeJson(join(entryOut, 'summary.json'), summary);
      writeFileSync(join(entryOut, 'seeds.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');

      entries.push({
        targetId: target.id,
        encounterId: target.encounterId,
        candidateId: candidate.id,
        overrides: candidate.overrides,
        passBand: target.passBand,
        stage: stageLabel,
        gate,
        ...(screening ? { screening } : {}),
        verdict,
        passFailEligible: verdict.passFailEligible,
        summary,
      });
    }
  }

  const followUp = buildFollowUpPlan(spec, entries);
  const shardTimings = collectShardTimings(trialDir, confirmDir, entries);
  const mergeAggregationMs = Math.round(performance.now() - mergeStarted);
  const timingBreakdown = aggregateTimingBreakdown({
    shardTimings,
    gateAggregationMs,
    mergeAggregationMs,
  });

  const batchSummary = {
    schemaVersion: spec.schemaVersion,
    legacySingle: spec.legacySingle,
    ...(spec.planVersions ? { planVersions: spec.planVersions } : {}),
    ...(spec.limits ? { limits: spec.limits } : {}),
    stage: spec.stage,
    timingBreakdown,
    followUp,
    entries,
  };
  writeJson(join(outDir, 'batch-summary.json'), batchSummary);

  // Preserve legacy merged-summary.json when single-condition input was used
  if (spec.legacySingle && entries.length === 1) {
    writeJson(join(outDir, 'merged-summary.json'), entries[0].summary);
  }

  const sections = [
    `## Boss Measurement Summary\n\n${formatBatchMarkdownTable(entries)}`,
    `### Fixed-Cost Timing Breakdown\n\n${formatTimingBreakdownMarkdown(timingBreakdown)}`,
  ];
  if (spec.stage.mode === 'anomaly') {
    sections.push(
      `### Anomaly Screening Follow-Up (Not for Pass/Fail)\n\n` +
      `- Outliers (${followUp.outliers.length}): ${followUp.outlierTargetIds.length ? followUp.outlierTargetIds.join(', ') : 'none'}\n` +
      `- Confirm-ready candidates (${followUp.confirmCandidates.length}): proceed to ${followUp.confirmMinSeeds}-seed confirmation with exact-key reuse.\n`,
    );
  }
  const md = sections.join('\n');
  console.log(md);

  const summaryPath = flags['github-summary'] ?? process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    appendFileSync(summaryPath, md + '\n');
  }

  return batchSummary;
}

async function cmdRun(flags) {
  const started = performance.now();
  const outDir = resolve(flags['output-dir'] ?? 'dist/necromance-verification/measure-batch');
  const checkpointDir = resolve(flags['checkpoint-dir'] ?? join(outDir, '_checkpoints'));
  const trialDir = join(outDir, 'trial');
  const confirmDir = join(outDir, 'confirm');
  if (existsSync(trialDir) || existsSync(confirmDir)) throw new Error('Use a fresh batch output directory.');
  const planPath = join(outDir, 'plan.json');
  const trialReportPath = join(outDir, 'trial-report.json');
  mkdirSync(outDir, { recursive: true });

  const plan = await cmdPlan({ ...flags, 'out-plan': planPath, shards: flags.shards ?? '1' });

  async function runJobs(matrix, dir) {
    for (const job of matrix.include) {
      await cmdRunShard({
        plan: planPath,
        stage: job.stage,
        'job-id': job.jobId,
        'target-id': job.targetId,
        'seed-start': job.seedStart,
        'seed-count': job.seedCount,
        'candidate-ids': job.candidateIds.join(','),
        'output-dir': join(dir, job.jobId),
        'checkpoint-dir': checkpointDir,
        'no-checkpoint': flags['no-checkpoint'],
        'reuse-dir': flags['reuse-dir'],
        'ci-wait-ms': flags['ci-wait-ms'],
        'build-ms': flags['build-ms'],
        workers: flags.workers,
      });
    }
  }
  await runJobs(plan.trialMatrix, trialDir);

  const gateResult = await cmdGate({
    plan: planPath,
    'trial-dir': trialDir,
    'confirm-shards': flags['confirm-shards'] ?? '1',
    'out-report': trialReportPath,
    workers: flags.workers,
  });

  await runJobs(gateResult.confirmMatrix, confirmDir);

  const merged = await cmdMerge({
    plan: planPath,
    'trial-dir': trialDir,
    'confirm-dir': gateResult.hasConfirm ? confirmDir : undefined,
    'trial-report': trialReportPath,
    'output-dir': outDir,
  });
  const totalElapsedMs = Math.round(performance.now() - started);
  console.log(`Batch completed in ${totalElapsedMs}ms -> ${join(outDir, 'batch-summary.json')}`);
  return { merged, totalElapsedMs };
}

export async function main(argv = process.argv.slice(2)) {
  const [subcmd, ...rest] = argv;
  if (!subcmd || subcmd === '--help' || subcmd === '-h') {
    console.log('Usage: node scripts/measure-necromance-boss-batch.mjs <plan|run-shard|gate|merge|run> [options]');
    process.exit(0);
  }
  const { flags } = parseFlags(rest);
  if (subcmd === 'plan') await cmdPlan(flags);
  else if (subcmd === 'run-shard') await cmdRunShard(flags);
  else if (subcmd === 'gate') await cmdGate(flags);
  else if (subcmd === 'merge') await cmdMerge(flags);
  else if (subcmd === 'run') await cmdRun(flags);
  else throw new Error(`Unknown subcommand: ${subcmd}`);
}

const isEntry = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  main().catch(err => {
    console.error(err?.stack ?? String(err));
    process.exit(1);
  });
}
