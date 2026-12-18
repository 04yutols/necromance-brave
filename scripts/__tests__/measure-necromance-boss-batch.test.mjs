import assert from 'node:assert/strict';
import { main } from '../measure-necromance-boss-batch.mjs';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  DEFAULT_CONFIRM_COUNT,
  DEFAULT_TRIAL_COUNT,
  PASS_BAND_PRESETS,
  evaluateTrialGate,
  mergeConditionShards,
  normalizeBatchSpec,
  planStageMatrix,
  splitSeedRange,
  wilson95Interval,
} from '../lib/measure-boss-batch.mjs';
import {
  normalizeCondition,
  resolveWorkerCount,
  runMeasurement,
} from '../measure-necromance-boss.mjs';

test('resolveWorkerCount supports auto and positive integers', () => {
  assert.equal(resolveWorkerCount('auto'), Math.max(1, availableParallelism()));
  assert.equal(resolveWorkerCount('AUTO'), Math.max(1, availableParallelism()));
  assert.equal(resolveWorkerCount(1), 1);
  assert.equal(resolveWorkerCount('4'), 4);
  assert.throws(() => resolveWorkerCount(0));
  assert.throws(() => resolveWorkerCount(-2));
  assert.throws(() => resolveWorkerCount('invalid'));
});

test('normalizeBatchSpec preserves legacy single condition_json compatibility', () => {
  const legacy = {
    ruleset: 'NB-SUPPLY-CONTACT-1.41.0',
    encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS',
    route: { mode: 'standard' },
    overrides: { bossHpBps: 497000 },
    seeds: { start: 132, count: 48 },
    policies: ['skill', 'reactive'],
  };
  const spec = normalizeBatchSpec(legacy);
  assert.equal(spec.legacySingle, true);
  assert.equal(spec.stage.mode, 'single');
  assert.equal(spec.stage.seedStart, 132);
  assert.equal(spec.stage.singleCount, 48);
  assert.equal(spec.targets.length, 1);
  assert.equal(spec.targets[0].encounterId, legacy.encounterId);
  assert.deepEqual(spec.targets[0].candidates, [{ id: 'default', overrides: { bossHpBps: 497000 } }]);
});

test('normalizeBatchSpec resolves multi-target batch with presets and staged defaults', () => {
  const spec = normalizeBatchSpec({
    defaults: {
      ruleset: 'NB-SUPPLY-CONTACT-1.41.0',
      route: { mode: 'standard' },
      policies: ['skill', 'reactive'],
      seeds: { start: 132 },
    },
    targets: [
      {
        id: 'fp-01',
        encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS',
        bandPreset: 'entry',
        candidates: [
          { id: 'c1', overrides: { bossHpBps: 450000 } },
          { id: 'c2', overrides: { bossHpBps: 500000 } },
        ],
      },
      {
        id: 'fp-02',
        encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_02_BOSS',
        bandPreset: 'normal',
      },
      {
        id: 'fp-depth',
        encounterId: 'ENC_FP_DEPTH_1_GATEKEEPER',
        bandPreset: 'depth',
      },
    ],
  });
  assert.equal(spec.legacySingle, false);
  assert.equal(spec.stage.mode, 'staged');
  assert.equal(spec.stage.trialCount, DEFAULT_TRIAL_COUNT);
  assert.equal(spec.stage.confirmCount, DEFAULT_CONFIRM_COUNT);
  assert.equal(spec.targets[0].passBand.min, PASS_BAND_PRESETS.entry.min);
  assert.equal(spec.targets[1].passBand.min, PASS_BAND_PRESETS.normal.min);
  assert.equal(spec.targets[2].passBand.max, PASS_BAND_PRESETS.depth.max);
  assert.deepEqual(spec.targets[1].candidates, [{ id: 'canonical', overrides: null }]);
});

test('splitSeedRange and planStageMatrix partition seeds contiguously and schedule only remaining confirm seeds', () => {
  const ranges = splitSeedRange(132, 24, 4);
  assert.equal(ranges.length, 4);
  assert.deepEqual(ranges.map(r => [r.start, r.count]), [
    [132, 6],
    [138, 6],
    [144, 6],
    [150, 6],
  ]);

  const spec = normalizeBatchSpec({
    defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0', seeds: { start: 132 } },
    stage: { mode: 'staged', trialCount: 24, confirmCount: 96 },
    targets: [
      {
        id: 'boss-a',
        encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS',
        bandPreset: 'entry',
        candidates: [{ id: 'low', overrides: { bossHpBps: 400000 } }, { id: 'mid', overrides: { bossHpBps: 500000 } }],
      },
      {
        id: 'boss-b',
        encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_02_BOSS',
        bandPreset: 'normal',
        candidates: [{ id: 'only', overrides: { bossHpBps: 900000 } }],
      },
    ],
  });

  const trial = planStageMatrix(spec, 'trial', { shardsPerTarget: 2 });
  assert.equal(trial.include.length, 4);
  assert.equal(trial.include[0].seedStart, 132);
  assert.equal(trial.include[0].seedCount, 12);
  assert.equal(trial.include[1].seedStart, 144);
  assert.equal(trial.include[1].seedCount, 12);

  // Only boss-a/mid survives; boss-b is pruned completely
  const confirm = planStageMatrix(spec, 'confirm', {
    shardsPerTarget: 3,
    survivingByTarget: { 'boss-a': ['mid'], 'boss-b': [] },
  });
  assert.equal(confirm.include.length, 3);
  assert.ok(confirm.include.every(j => j.targetId === 'boss-a'));
  assert.deepEqual(confirm.include.map(j => j.candidateIds), [['mid'], ['mid'], ['mid']]);
  assert.deepEqual(confirm.include.map(j => [j.seedStart, j.seedCount]), [
    [156, 24],
    [180, 24],
    [204, 24],
  ]);
});

test('evaluateTrialGate prunes clear misses and advances candidates overlapping pass band (Wilson 95%)', () => {
  const makeSummary = (wins, n) => ({
    cells: [{
      gear: 'budget-max',
      policy: 'skill',
      wins,
      reached: n,
      winRate: Number((wins / n).toFixed(4)),
      winRatePct: `${(100 * wins / n).toFixed(1)}%`,
      wilson95: wilson95Interval(wins, n),
    }],
  });

  // Normal boss 65-75%
  assert.equal(evaluateTrialGate(makeSummary(10, 24), PASS_BAND_PRESETS.normal).advance, false);
  assert.equal(evaluateTrialGate(makeSummary(10, 24), PASS_BAND_PRESETS.normal).reason, 'below_band_pruned');
  assert.equal(evaluateTrialGate(makeSummary(16, 24), PASS_BAND_PRESETS.normal).advance, true);
  assert.equal(evaluateTrialGate(makeSummary(23, 24), PASS_BAND_PRESETS.normal).advance, false);
  assert.equal(evaluateTrialGate(makeSummary(23, 24), PASS_BAND_PRESETS.normal).reason, 'above_band_pruned');

  // Entry boss 40-75%
  assert.equal(evaluateTrialGate(makeSummary(4, 24), PASS_BAND_PRESETS.entry).advance, false);
  assert.equal(evaluateTrialGate(makeSummary(12, 24), PASS_BAND_PRESETS.entry).advance, true);

  // Depth boss 25-35% (30% around)
  assert.equal(evaluateTrialGate(makeSummary(1, 24), PASS_BAND_PRESETS.depth).advance, false);
  assert.equal(evaluateTrialGate(makeSummary(7, 24), PASS_BAND_PRESETS.depth).advance, true);
  assert.equal(evaluateTrialGate(makeSummary(13, 24), PASS_BAND_PRESETS.depth).advance, false);
});

test('sharded & staged batch execution matches single-worker unsharded measurement bit-for-bit', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-batch-consistency-'));
  try {
    const baseCondition = {
      ruleset: 'stage2',
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: { gears: ['budget-max'] },
      seeds: { start: 132, count: 6 },
      policies: ['skill', 'reactive'],
    };

    // 1) Baseline: single runMeasurement with 1 worker, 6 seeds
    const baselineOut = join(tmp, 'baseline');
    const baselineNorm = normalizeCondition(baseCondition, {
      workers: 1,
      outputDir: baselineOut,
      noCheckpoint: true,
    });
    const baseline = await runMeasurement(baselineNorm);

    // 2) Staged + sharded batch CLI: trial=2 (2 shards) -> gate (wide passBand to force confirm) -> confirm=6 (2 shards of remaining 4 seeds) -> merge
    const batchSpec = {
      defaults: {
        ruleset: 'stage2',
        route: { gears: ['budget-max'] },
        policies: ['skill', 'reactive'],
        seeds: { start: 132 },
      },
      stage: { mode: 'staged', trialCount: 2, confirmCount: 6 },
      targets: [
        {
          id: 'canal-boss',
          encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
          passBand: { min: 0, max: 1, policy: 'skill', gear: 'budget-max' },
          candidates: [{ id: 'canonical', overrides: null }],
        },
      ],
    };
    const specFile = join(tmp, 'batch.json');
    const batchOut = join(tmp, 'batch-out');
    writeFileSync(specFile, JSON.stringify(batchSpec, null, 2));

    await main([
      'run',
      '--file', specFile,
      '--shards', '2',
      '--confirm-shards', '2',
      '--workers', '2',
      '--output-dir', batchOut,
    ]);

    const batchSummary = JSON.parse(readFileSync(join(batchOut, 'batch-summary.json'), 'utf8'));
    assert.equal(batchSummary.entries.length, 1);
    const entry = batchSummary.entries[0];
    assert.equal(entry.stage, 'confirmed');
    assert.equal(entry.summary.seeds.count, 6);
    assert.equal(entry.summary.seeds.contiguous, true);

    // Compare every cell's exact metrics
    for (const baseCell of baseline.summary.cells) {
      const batchCell = entry.summary.cells.find(c => c.gear === baseCell.gear && c.policy === baseCell.policy);
      assert.ok(batchCell, `missing cell ${baseCell.gear}/${baseCell.policy}`);
      assert.equal(batchCell.wins, baseCell.wins);
      assert.equal(batchCell.defeats, baseCell.defeats);
      assert.equal(batchCell.retreats, baseCell.retreats);
      assert.equal(batchCell.aborts, baseCell.aborts);
      assert.equal(batchCell.errors, baseCell.errors);
      assert.equal(batchCell.winRate, baseCell.winRate);
      assert.equal(batchCell.winRatePct, baseCell.winRatePct);
      assert.deepEqual(batchCell.wilson95, baseCell.wilson95);
      assert.equal(batchCell.ctbMedian, baseCell.ctbMedian);
      assert.equal(batchCell.ctbP90, baseCell.ctbP90);
      assert.equal(batchCell.heroDamageRatioMedian, baseCell.heroDamageRatioMedian);
    }

    // Compare every per-seed row outcome & metrics
    const batchRows = readFileSync(join(batchOut, 'entries/canal-boss/canonical/seeds.jsonl'), 'utf8')
      .trim().split('\n').map(l => JSON.parse(l));
    assert.equal(batchRows.length, baseline.rows.length);
    for (let i = 0; i < baseline.rows.length; i++) {
      assert.equal(batchRows[i].seed, baseline.rows[i].seed);
      assert.deepEqual(batchRows[i].byGear['budget-max'].byPolicy, baseline.rows[i].byGear['budget-max'].byPolicy);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('rejects unsafe paths, ambiguous overrides and unsafe seed ranges', () => {
  const target = { encounterId: 'ENC_BARRACKS_BOSS' };
  for (const id of ['.', '..', '.hidden']) {
    assert.throws(() => normalizeBatchSpec({ targets: [{ ...target, id }] }));
    assert.throws(() => normalizeBatchSpec({ targets: [{ ...target, candidates: [{ id }] }] }));
  }
  assert.throws(() => normalizeBatchSpec({ targets: [{ ...target, candidates: [{ bossHpBps: 123 }] }] }), /overrides/);
  assert.throws(() => normalizeBatchSpec({ targets: [{ ...target, candidates: [] }] }), /non-empty/);
  assert.throws(() => splitSeedRange(Number.MAX_SAFE_INTEGER, 2, 1), /last seed/);
});

test('merge rejects missing, repeated and wrong-encounter seeds', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-batch-invalid-'));
  try {
    writeFileSync(join(tmp, 'summary.json'), JSON.stringify({ tuning: {} }));
    const row = JSON.stringify({ seed: 132, encounterId: 'boss' }) + '\n';
    writeFileSync(join(tmp, 'seeds.jsonl'), row);
    assert.throws(() => mergeConditionShards([tmp], { start: 132, count: 2, encounterId: 'boss' }), /Incomplete/);
    assert.throws(() => mergeConditionShards([tmp], { start: 132, count: 1, encounterId: 'other' }), /encounter/);
    assert.throws(() => mergeConditionShards([tmp, tmp]), /Duplicate seeds/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
