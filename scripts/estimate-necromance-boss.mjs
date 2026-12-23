#!/usr/bin/env node
/**
 * Pre-measurement boss stat estimation CLI for Necromance Brave.
 *
 * Solves boss stats in order:
 *   1. DEF: limits weapon-archetype damage spread relative to DEF=0 baseline.
 *   2. ATK: back-solves from target normal/heavy damage ratios on standard hero.
 *   3. HP:  party effective damage per action * role target actions.
 *
 * Usage:
 *   node scripts/estimate-necromance-boss.mjs <spec-or-plan.json> [--json] [--output <path>]
 *   node scripts/estimate-necromance-boss.mjs --calibrate [--holdout-region <REGION_ID>] [--json] [--output <path>]
 *   node scripts/estimate-necromance-boss.mjs --depth3-sample [--equipment-base-bps <N>] [--emit-plan] [--json] [--output <path>]
 *   node scripts/estimate-necromance-boss.mjs --depth5-revision [--output <path>]
 *   node scripts/estimate-necromance-boss.mjs --depth5-measured[=495|=496|=497] [--output <path>]
 *   node scripts/estimate-necromance-boss.mjs --help
 */

import {
  estimateMeasuredRevision, measuredVersion,
  estimateConfirmedRevision, confirmedVersion,
  estimateFinalConfirmedRevision, finalConfirmedVersion,
} from './lib/depth5-measured-calibration.mjs';
import { estimateDepth5Revision, sourceVersion } from './lib/depth5-boss-calibration.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  DEFAULT_HOLDOUT_REGION_IDS,
  buildDepth3TemplatePlan,
  calibrateBossEstimatorFromDepth2,
  estimateBossStats,
  estimateDepthPlan,
  formatCalibrationReport,
  formatEstimationTable,
} from './lib/boss-stat-estimator.mjs';

const USAGE_TEXT = `Usage:
  node scripts/estimate-necromance-boss.mjs <spec-or-plan.json> [--json] [--output <path>]
  node scripts/estimate-necromance-boss.mjs --calibrate [--holdout-region <REGION_ID>] [--json] [--output <path>]
  node scripts/estimate-necromance-boss.mjs --depth3-sample [--equipment-base-bps <N>] [--emit-plan] [--json] [--output <path>]
  node scripts/estimate-necromance-boss.mjs --depth5-revision [--output <path>]
  node scripts/estimate-necromance-boss.mjs --depth5-measured[=495|=496|=497] [--output <path>]
  node scripts/estimate-necromance-boss.mjs --help

Options:
  --calibrate                 Calibrate role coefficients from Depth 2 baked bosses and report holdout errors
  --holdout-region <ID>       Holdout region ID for --calibrate (repeatable; default: ${DEFAULT_HOLDOUT_REGION_IDS.join(',')})
  --depth3-sample             Run estimation on an unregistered Depth 3 template (Lv.57->78, 4 regions x 7 areas + depth boss)
  --equipment-base-bps <N>    Depth 3 equipment base scale in bps for --depth3-sample (default: 15625)
  --emit-plan                 With --depth3-sample, output the input template JSON instead of estimates
  --json                      Output machine-readable JSON
  --output <path>             Write output to file in addition to stdout
  --help, -h                  Show this help text
`;

export function parseCliArgs(argv) {
  const args = {
    inputPath: null,
    calibrate: false,
    depth3Sample: false,
    depth5Revision: false,
    depth5Measured: false,
    emitPlan: false,
    equipmentBaseBps: 15625,
    holdoutRegions: [],
    json: false,
    outputPath: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--calibrate') {
      args.calibrate = true;
    } else if (token === '--depth3-sample') {
      args.depth3Sample = true;
    } else if (token === '--depth5-revision') {
      args.depth5Revision = true;
    } else if (['--depth5-measured', '--depth5-measured=495', '--depth5-measured=496', '--depth5-measured=497'].includes(token)) {
      if (args.depth5Measured) throw new Error('Specify only one measurement run.');
      args.depth5Measured = token.endsWith('=497') ? 497 : token.endsWith('=496') ? 496 : 495;
    } else if (token === '--emit-plan') {
      args.emitPlan = true;
    } else if (token === '--json') {
      args.json = true;
    } else if (token === '--output') {
      const value = argv[++i];
      if (!value) throw new Error('--output requires a file path.');
      args.outputPath = value;
    } else if (token === '--holdout-region') {
      const value = argv[++i];
      if (!value) throw new Error('--holdout-region requires a region ID.');
      args.holdoutRegions.push(value);
    } else if (token === '--equipment-base-bps') {
      const value = Number(argv[++i]);
      if (!Number.isSafeInteger(value) || value < 100) {
        throw new Error('--equipment-base-bps must be a positive integer >= 100.');
      }
      args.equipmentBaseBps = value;
    } else if (token.startsWith('-')) {
      throw new Error(`Unknown option: ${token}`);
    } else if (!args.inputPath) {
      args.inputPath = token;
    } else {
      throw new Error(`Unexpected extra positional argument: ${token}`);
    }
  }
  return args;
}

function writeIfRequested(outputPath, content) {
  if (!outputPath) return;
  const fullPath = resolve(outputPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content + '\n', 'utf8');
}

export function runCli(argv = process.argv.slice(2)) {
  const args = parseCliArgs(argv);
  if (args.help || (!args.calibrate && !args.depth3Sample && !args.depth5Revision && !args.depth5Measured && !args.inputPath)) {
    return { exitCode: 0, text: USAGE_TEXT };
  }

  const modeCount = [args.calibrate, args.depth3Sample, args.depth5Revision, args.depth5Measured, Boolean(args.inputPath)].filter(Boolean).length;
  if (modeCount > 1) {
    throw new Error('Specify only one of <spec-or-plan.json>, --calibrate, --depth3-sample, --depth5-revision, or --depth5-measured.');
  }

  let text;
  if (args.depth5Measured === 497) {
    text = JSON.stringify({ sourceVersion: finalConfirmedVersion, bossBalance: estimateFinalConfirmedRevision() }, null, 2);
  } else if (args.depth5Measured === 496) {
    text = JSON.stringify({ sourceVersion: confirmedVersion, bossBalance: estimateConfirmedRevision() }, null, 2);
  } else if (args.depth5Measured === 495) {
    text = JSON.stringify({ sourceVersion: measuredVersion, bossBalance: estimateMeasuredRevision() }, null, 2);
  } else if (args.depth5Revision) {
    text = JSON.stringify({ sourceVersion, bossBalance: estimateDepth5Revision() }, null, 2);
  } else if (args.calibrate) {
    const report = calibrateBossEstimatorFromDepth2({
      ...(args.holdoutRegions.length ? { holdoutRegionIds: args.holdoutRegions } : {}),
    });
    text = args.json ? JSON.stringify(report, null, 2) : formatCalibrationReport(report);
  } else if (args.depth3Sample) {
    const plan = buildDepth3TemplatePlan({ equipmentBaseScaleBps: args.equipmentBaseBps });
    if (args.emitPlan) {
      text = JSON.stringify(plan, null, 2);
    } else {
      const estimated = estimateDepthPlan(plan);
      text = args.json
        ? JSON.stringify(estimated, null, 2)
        : `${estimated.label} (${estimated.bossCount} bosses)\n\n${formatEstimationTable(estimated.results)}`;
    }
  } else {
    const raw = JSON.parse(readFileSync(resolve(args.inputPath), 'utf8'));
    if (raw && typeof raw === 'object' && Array.isArray(raw.regions)) {
      const estimated = estimateDepthPlan(raw);
      text = args.json
        ? JSON.stringify(estimated, null, 2)
        : `${estimated.label} (${estimated.bossCount} bosses)\n\n${formatEstimationTable(estimated.results)}`;
    } else {
      const estimated = estimateBossStats(raw);
      text = args.json
        ? JSON.stringify(estimated, null, 2)
        : formatEstimationTable([estimated]);
    }
  }

  writeIfRequested(args.outputPath, text);
  return { exitCode: 0, text };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = runCli(process.argv.slice(2));
    process.stdout.write(result.text + '\n');
    process.exit(result.exitCode);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
