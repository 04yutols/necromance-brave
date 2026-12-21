#!/usr/bin/env node
/**
 * Same-arrival, same-seed boss playstyle comparison CLI for Necromance Brave.
 *
 * Compares attacking (skill), telegraph-only guard hybrid (mixed),
 * existing reactive (reactive), and guard-centered (guard) policies on the
 * 4 Depth-2 bosses where passive play previously outperformed skill play:
 *   - ic05: ENC_INVERTED_CEMETERY_AREA_05_BOSS
 *   - bc01: ENC_BOTTOM_COURT_AREA_01_BOSS
 *   - bc03: ENC_BOTTOM_COURT_AREA_03_BOSS
 *   - bc05: ENC_BOTTOM_COURT_AREA_05_BOSS
 *
 * Subcommands:
 *   run         Fast local small-seed comparison (direct standard arrival, same seed)
 *   from-dir    Aggregate & compare completed measure-boss / GitHub Actions batch-summary outputs
 *   emit-batch  Emit ready-to-use batch_json for GitHub Actions (.github/workflows/measure-boss.yml)
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
} from '../packages/cardinal-engine/dist/index.js';
import {
  DEFAULT_COMPARISON_POLICIES,
  DEPTH2_PASSIVE_OUTPERFORMED_TARGETS,
  buildGitHubActionsBatchSpec,
  compareFromMeasurementDir,
  formatComparisonMarkdown,
  runFastPolicyComparison,
} from './lib/compare-boss-policies.mjs';

const USAGE = `Usage:
  node scripts/compare-boss-policies.mjs run [options]
  node scripts/compare-boss-policies.mjs from-dir --dir <DIR> [options]
  node scripts/compare-boss-policies.mjs emit-batch [options]

Options (run):
  --seed-start <N>           First seed (default: 132)
  --seed-count <N>           Number of seeds for local check (default: 12; keep small locally)
  --targets <ids>            Comma-separated target ids: ic05,bc01,bc03,bc05 (default: all 4)
  --policies <list>          Comma-separated policies (default: skill,mixed,reactive,guard)
  --baseline-ruleset <ver>   Baseline ruleset (default: ${NECROMANCE_LATEST_EXECUTION_VERSION})
  --candidate-ruleset <ver>  Candidate ruleset (default: ${NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION})
  --weakpoint-bps <list>     Comma-separated damageBonusBps values to test on candidate ruleset
  --action-pattern <list>    Optional comma-separated HEAVY/ATTACK pattern for Break-F candidate
  --direct-power-bps <N>     Optional directAttackPowerBps for Break-F candidate
  --frenzy-turn <N>          Optional frenzyTriggerHeroTurns for Break-F candidate (0 disables)
  --job <JSON>               Candidate standard state, e.g. '{"id":"BREAKER_KNIGHT","stars":2,"demon":true}'
  --frenzy-stages <JSON>     Optional JSON array of frenzyStages overrides for Break-F candidate
  --output-dir <DIR>         Optional directory to write comparison.json and comparison.md
  --json                     Print JSON instead of Markdown to stdout

Options (from-dir):
  --dir <DIR>                Directory containing measure-boss outputs (summary.json + seeds.jsonl)
  --gear <gear>              Gear key to summarize (default: budget-max)
  --output-dir <DIR>         Optional directory to write comparison.json and comparison.md
  --json                     Print JSON instead of Markdown to stdout

Options (emit-batch):
  --ruleset <ver>            Target ruleset (default: ${NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION})
  --seed-start <N>           First seed (default: 132)
  --trial-count <N>          Trial seed count (default: 96)
  --confirm-count <N>        Confirm seed count (default: 96)
  --stage-mode <mode>        single | staged | anomaly (default: single)
  --policies <list>          Comma-separated policies (default: skill,mixed,reactive,guard)
  --weakpoint-bps <list>     Optional comma-separated damageBonusBps candidate sweep
  --out <FILE>               Optional file path to write batch JSON
`;

function parseArgs(argv) {
  const [subcommand, ...rest] = argv;
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const val = rest[++i];
      if (val === undefined) throw new Error(`Missing value for ${arg}`);
      opts[key] = val;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }
  return { subcommand, opts };
}

function parseIntOpt(value, fallback, label) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${label} must be a non-negative integer.`);
  return n;
}

function selectTargets(raw) {
  if (!raw) return DEPTH2_PASSIVE_OUTPERFORMED_TARGETS;
  const wanted = new Set(raw.split(',').map(s => s.trim()).filter(Boolean));
  const selected = DEPTH2_PASSIVE_OUTPERFORMED_TARGETS.filter(t => wanted.has(t.id) || wanted.has(t.encounterId));
  if (!selected.length) {
    throw new Error(`No matching targets for "${raw}". Available: ${DEPTH2_PASSIVE_OUTPERFORMED_TARGETS.map(t => t.id).join(', ')}`);
  }
  return selected;
}

function writeReport(outDir, report, markdown) {
  const abs = resolve(outDir);
  mkdirSync(abs, { recursive: true });
  writeFileSync(join(abs, 'comparison.json'), JSON.stringify(report, null, 2) + '\n');
  writeFileSync(join(abs, 'comparison.md'), markdown);
}

export function main(argv = process.argv.slice(2)) {
  const { subcommand, opts } = parseArgs(argv);
  if (!subcommand || subcommand === '--help' || subcommand === '-h' || opts.help) {
    console.log(USAGE);
    return;
  }

  if (subcommand === 'run') {
    const seedStart = parseIntOpt(opts['seed-start'], 132, '--seed-start');
    const seedCount = parseIntOpt(opts['seed-count'], 12, '--seed-count');
    if (seedCount < 1) throw new Error('--seed-count must be >= 1');
    const seeds = Array.from({ length: seedCount }, (_, i) => seedStart + i);
    const targets = selectTargets(opts.targets);
    const policies = opts.policies
      ? opts.policies.split(',').map(s => s.trim()).filter(Boolean)
      : [...DEFAULT_COMPARISON_POLICIES];
    const baselineRuleset = opts['baseline-ruleset'] ?? NECROMANCE_LATEST_EXECUTION_VERSION;
    const candidateRuleset = opts['candidate-ruleset'] ?? NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION;
    const variants = [
      { id: `baseline-${baselineRuleset}`, label: `基準 ${baselineRuleset}`, ruleset: baselineRuleset },
    ];
    const breakFExtra = {
      ...(opts.job ? { job: JSON.parse(opts.job) } : {}),
      ...(opts['action-pattern'] ? {
        bossActionPattern: opts['action-pattern'].split(',').map(s => s.trim()).filter(Boolean),
      } : {}),
      ...(opts['direct-power-bps'] !== undefined ? {
        bossDirectAttackPowerBps: parseIntOpt(opts['direct-power-bps'], undefined, '--direct-power-bps'),
      } : {}),
      ...(opts['frenzy-turn'] !== undefined ? {
        frenzyTriggerHeroTurns: parseIntOpt(opts['frenzy-turn'], undefined, '--frenzy-turn'),
      } : {}),
      ...(opts['frenzy-stages'] !== undefined ? {
        frenzyStages: JSON.parse(opts['frenzy-stages']),
      } : {}),
    };
    if (opts['weakpoint-bps']) {
      for (const rawBps of opts['weakpoint-bps'].split(',').map(s => s.trim()).filter(Boolean)) {
        const bps = Number(rawBps);
        if (!Number.isSafeInteger(bps) || bps < 0 || bps > 100000) {
          throw new Error(`Invalid weakpoint bps: ${rawBps}`);
        }
        variants.push({
          id: `cand-${candidateRuleset}-wp${bps}`,
          label: `候補 ${candidateRuleset} (+${Math.round(bps / 100)}%)`,
          ruleset: candidateRuleset,
          breakWeakPointDamageBonusBps: bps,
          ...breakFExtra,
        });
      }
    } else {
      variants.push({
        id: `cand-${candidateRuleset}`,
        label: `候補 ${candidateRuleset} (弱点露出)`,
        ruleset: candidateRuleset,
        ...breakFExtra,
      });
    }
    const report = runFastPolicyComparison({ targets, variants, seeds, policies });
    const markdown = formatComparisonMarkdown(report);
    if (opts['output-dir']) writeReport(opts['output-dir'], report, markdown);
    console.log(opts.json ? JSON.stringify(report, null, 2) : markdown);
    return;
  }

  if (subcommand === 'from-dir') {
    if (!opts.dir) throw new Error('from-dir requires --dir <DIR>.');
    const policies = opts.policies ? opts.policies.split(',').map(s => s.trim()).filter(Boolean) : null;
    const report = compareFromMeasurementDir(opts.dir, { gear: opts.gear ?? 'budget-max', policies });
    const markdown = formatComparisonMarkdown(report);
    if (opts['output-dir']) writeReport(opts['output-dir'], report, markdown);
    console.log(opts.json ? JSON.stringify(report, null, 2) : markdown);
    return;
  }

  if (subcommand === 'emit-batch') {
    const ruleset = opts.ruleset ?? NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION;
    const seedStart = parseIntOpt(opts['seed-start'], 132, '--seed-start');
    const trialCount = parseIntOpt(opts['trial-count'], 96, '--trial-count');
    const confirmCount = parseIntOpt(opts['confirm-count'], 96, '--confirm-count');
    const stageMode = opts['stage-mode'] ?? 'single';
    const targets = selectTargets(opts.targets);
    const policies = opts.policies
      ? opts.policies.split(',').map(s => s.trim()).filter(Boolean)
      : [...DEFAULT_COMPARISON_POLICIES];
    const weakPointCandidates = opts['weakpoint-bps']
      ? opts['weakpoint-bps'].split(',').map(s => Number(s.trim()))
      : null;
    const batch = buildGitHubActionsBatchSpec({
      ruleset,
      seedStart,
      trialCount,
      confirmCount,
      stageMode,
      policies,
      weakPointCandidates,
      targets,
    });
    const text = JSON.stringify(batch, null, 2) + '\n';
    if (opts.out) {
      const outPath = resolve(opts.out);
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, text);
    }
    console.log(text);
    return;
  }

  throw new Error(`Unknown subcommand "${subcommand}". Use run, from-dir, or emit-batch.`);
}

const isEntry = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
