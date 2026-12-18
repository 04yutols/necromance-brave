#!/usr/bin/env node
/**
 * Batch & staged boss measurement orchestrator for Necromance Brave.
 *
 * Subcommands:
 *   plan       Normalize batch_json (or legacy condition_json) and emit Stage 1 matrix.
 *   run-shard  Run one (target, seedShard) across its candidates with shared checkpoints.
 *   gate       Merge Stage 1 trial shards, apply Wilson-95% pass-band gate, emit Stage 2 matrix.
 *   merge      Merge Stage 1 (+ Stage 2 if any) into unified batch-summary.json (+ legacy merged-summary.json).
 *   run        Execute the full local batch (Stage 1 -> Gate -> Stage 2 -> Merge) in one command.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import {
  buildConditionForCandidate,
  evaluateTrialGate,
  findCandidateShardDirs,
  formatBatchMarkdownTable,
  mergeConditionShards,
  normalizeBatchSpec,
  planStageMatrix,
} from './lib/measure-boss-batch.mjs';

function parseFlags(argv) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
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

function loadRawSpec(flags) {
  if (flags.file) {
    return JSON.parse(readFileSync(resolve(flags.file), 'utf8'));
  }
  const batchRaw = (flags['batch-json'] ?? process.env.BATCH_JSON ?? '').trim();
  const condRaw = (flags['condition-json'] ?? process.env.CONDITION_JSON ?? '').trim();
  if (batchRaw) return JSON.parse(batchRaw);
  if (condRaw) return JSON.parse(condRaw);
  throw new Error('Provide --file <path>, --batch-json / BATCH_JSON, or --condition-json / CONDITION_JSON.');
}

async function cmdPlan(flags) {
  const raw = loadRawSpec(flags);
  const stageMode = flags['stage-mode'] && flags['stage-mode'] !== 'auto' ? flags['stage-mode'] : undefined;
  const trialCount = flags['trial-count'] ? Number(flags['trial-count']) : undefined;
  const confirmCount = flags['confirm-count'] ? Number(flags['confirm-count']) : undefined;
  const workers = flags.workers ?? undefined;
  const shards = flags.shards ? Number(flags.shards) : 1;

  const spec = normalizeBatchSpec(raw, { stageMode, trialCount, confirmCount, workers });
  const matrix = planStageMatrix(spec, 'trial', { shardsPerTarget: shards });

  const plan = { spec, trialMatrix: matrix };
  if (flags['out-plan']) {
    writeJson(resolve(flags['out-plan']), plan);
  }

  writeGithubOutput(flags['github-output'] ?? process.env.GITHUB_OUTPUT, {
    matrix,
    plan_json: spec,
    stage_mode: spec.stage.mode,
    legacy_single: spec.legacySingle ? 'true' : 'false',
    job_count: String(matrix.include.length),
  });

  console.log(`Planned ${matrix.include.length} stage-1 job(s) across ${spec.targets.length} target(s) [mode=${spec.stage.mode}].`);
  return plan;
}

function readPlan(flags) {
  const plan = JSON.parse(flags.plan ? readFileSync(resolve(flags.plan), 'utf8') : process.env.PLAN_JSON);
  return plan.spec ?? plan;
}

async function cmdRunShard(flags) {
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
  const workers = flags.workers ?? spec.defaults.workers ?? 'auto';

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

  const conditions = selectedCandidates.map(candidate => {
    const candOut = join(outDir, target.id, candidate.id);
    const rawCondition = buildConditionForCandidate(spec, target, candidate, {
      seedStart,
      seedCount,
      workers,
      outputDir: candOut,
      checkpointDir,
      noCheckpoint,
    });
    return normalizeCondition(rawCondition, {
      workers,
      outputDir: candOut,
      checkpointDir,
      noCheckpoint,
    });
  });
  const results = await runCandidateGroup(conditions);
  results.forEach(({ summary }, index) => {
    const candidate = selectedCandidates[index];
    console.log(
      `[${target.id}/${candidate.id}] seeds ${seedStart}..${seedStart + seedCount - 1} (${seedCount}) done | ` +
      summary.cells.map(c => `${c.policy}:${c.winRatePct}`).join(', '),
    );
  });
  return results;
}

function mergeTrial(spec, target, dirs) {
  const { mode, trialCount, singleCount, seedStart } = spec.stage;
  return mergeConditionShards(dirs, {
    encounterId: target.encounterId, start: seedStart, count: mode === 'single' ? singleCount : trialCount,
  });
}

async function cmdGate(flags) {
  const spec = readPlan(flags);

  const trialDir = resolve(flags['trial-dir'] ?? 'trial-shards');
  const confirmShards = flags['confirm-shards'] ? Number(flags['confirm-shards']) : 4;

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
      if (gate?.advance) {
        survivingByTarget[target.id].push(candidate.id);
      }
      trialEntries.push({
        targetId: target.id,
        encounterId: target.encounterId,
        candidateId: candidate.id,
        overrides: candidate.overrides,
        stage: spec.stage.mode === 'staged' ? (gate.advance ? 'trial-advance' : 'trial-pruned') : 'single',
        gate,
        summary,
      });
    }
  }

  const confirmMatrix = planStageMatrix(spec, 'confirm', {
    shardsPerTarget: confirmShards,
    survivingByTarget,
  });
  const hasConfirm = confirmMatrix.include.length > 0;

  const report = {
    schemaVersion: spec.schemaVersion,
    stage: spec.stage,
    survivingByTarget,
    confirmJobCount: confirmMatrix.include.length,
    entries: trialEntries,
  };

  if (flags['out-report']) {
    writeJson(resolve(flags['out-report']), report);
  }

  const md = `## Stage 1 (Trial) & Gate Summary\n\n${formatBatchMarkdownTable(trialEntries)}`;
  console.log(md);

  const summaryPath = flags['github-summary'] ?? process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    appendFileSync(summaryPath, md + '\n');
  }

  writeGithubOutput(flags['github-output'] ?? process.env.GITHUB_OUTPUT, {
    confirm_matrix: confirmMatrix,
    has_confirm: hasConfirm ? 'true' : 'false',
    confirm_job_count: String(confirmMatrix.include.length),
  });

  return { report, confirmMatrix, hasConfirm };
}

async function cmdMerge(flags) {
  const spec = readPlan(flags);

  const trialDir = flags['trial-dir'] ? resolve(flags['trial-dir']) : null;
  const confirmDir = flags['confirm-dir'] ? resolve(flags['confirm-dir']) : null;
  const outDir = resolve(flags['output-dir'] ?? 'merged-out');
  mkdirSync(outDir, { recursive: true });

  const entries = [];
  for (const target of spec.targets) {
    for (const candidate of target.candidates) {
      const trialShards = trialDir ? findCandidateShardDirs([trialDir], target.id, candidate.id) : [];
      const confirmShards = confirmDir ? findCandidateShardDirs([confirmDir], target.id, candidate.id) : [];

      const trial = mergeTrial(spec, target, trialShards);
      const gate = spec.stage.mode === 'staged' ? evaluateTrialGate(trial.summary, target.passBand) : null;
      if (!gate?.advance && confirmShards.length) throw new Error('Unexpected confirm shards.');
      const { summary, rows } = gate?.advance
        ? mergeConditionShards([...trialShards, ...confirmShards], {
            encounterId: target.encounterId, start: spec.stage.seedStart, count: spec.stage.confirmCount,
          })
        : trial;
      const stageLabel = !gate ? 'single' : gate.advance ? 'confirmed' : 'trial-pruned';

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
        summary,
      });
    }
  }

  const batchSummary = {
    schemaVersion: spec.schemaVersion,
    legacySingle: spec.legacySingle,
    stage: spec.stage,
    entries,
  };
  writeJson(join(outDir, 'batch-summary.json'), batchSummary);

  // Preserve legacy merged-summary.json when single-condition input was used
  if (spec.legacySingle && entries.length === 1) {
    writeJson(join(outDir, 'merged-summary.json'), entries[0].summary);
  }

  const md = `## Boss Measurement Summary\n\n${formatBatchMarkdownTable(entries)}`;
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
        'target-id': job.targetId,
        'seed-start': job.seedStart,
        'seed-count': job.seedCount,
        'candidate-ids': job.candidateIds.join(','),
        'output-dir': join(dir, job.jobId),
        'checkpoint-dir': checkpointDir,
        'no-checkpoint': flags['no-checkpoint'],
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
  });

  await runJobs(gateResult.confirmMatrix, confirmDir);

  const merged = await cmdMerge({
    plan: planPath,
    'trial-dir': trialDir,
    'confirm-dir': gateResult.hasConfirm ? confirmDir : undefined,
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
