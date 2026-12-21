import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  DEFAULT_CONFIRM_COUNT,
  DEFAULT_MAX_PARALLEL_JOBS,
  DEFAULT_MAX_STAGE_JOBS,
  DEFAULT_MAX_TOTAL_WORKERS,
  DEFAULT_MAX_WORKERS_PER_JOB,
  PASS_BAND_PRESETS,
  aggregateTimingBreakdown,
  buildFollowUpPlan,
  evaluateAnomalyScreen,
  evaluateConfirmationVerdict,
  formatTimingBreakdownMarkdown,
  normalizeBatchSpec,
  planStageExecution,
  planStageMatrix,
  resolveStageConcurrency,
  wilson95Interval,
} from '../lib/measure-boss-batch.mjs';
import {
  buildConditionReuseKey,
  buildSeedReuseKey,
  indexReusableResults,
  lookupReusableSeed,
  matchResultReuseIdentity,
} from '../lib/measure-boss-reuse.mjs';
import { main as batchMain } from '../measure-necromance-boss-batch.mjs';
import { normalizeCondition, runMeasurement } from '../measure-necromance-boss.mjs';

function makeSummaryForEval(wins, n, requested = n, errors = 0) {
  return {
    seeds: { count: requested, start: 132, end: 132 + requested - 1, contiguous: true },
    route: { gears: ['budget-max'] },
    cells: [{
      gear: 'budget-max',
      policy: 'skill',
      requested,
      reached: n,
      unreached: requested - n,
      wins,
      defeats: n - wins,
      retreats: 0,
      aborts: 0,
      errors,
      winRate: n ? Number((wins / n).toFixed(4)) : null,
      winRatePct: n ? `${(100 * wins / n).toFixed(1)}%` : 'N/A',
      wilson95: wilson95Interval(wins, n),
    }],
  };
}

test('concurrency caps bound total stage jobs and boss-parallel x workers product', () => {
  // 1. Default limits clamp shards when targets * shards exceeds DEFAULT_MAX_STAGE_JOBS (32)
  const manyTargets = Array.from({ length: 29 }, (_, idx) => ({
    id: `boss-${String(idx + 1).padStart(2, '0')}`,
    encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS',
  }));
  const spec29 = normalizeBatchSpec({
    defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0', workers: 2 },
    stage: { mode: 'anomaly', seedStart: 132, trialCount: 24, confirmCount: 96 },
    targets: manyTargets,
  });

  const planned = planStageExecution(spec29, 'trial', { shardsPerTarget: 4, workers: 2 });
  assert.equal(planned.matrix.include.length, 29);
  assert.ok(planned.matrix.include.length <= DEFAULT_MAX_STAGE_JOBS);
  assert.equal(planned.concurrency.shardsCapped, true);
  assert.equal(planned.concurrency.effectiveShardsPerTarget, 1);
  assert.equal(planned.concurrency.maxParallel, DEFAULT_MAX_PARALLEL_JOBS);
  assert.equal(planned.concurrency.maxConcurrentWorkers, DEFAULT_MAX_PARALLEL_JOBS * 2);
  assert.ok(planned.concurrency.maxConcurrentWorkers <= DEFAULT_MAX_TOTAL_WORKERS);

  // 2. Increasing workers per job lowers maxParallel so maxParallel * workers <= maxTotalWorkers
  const spec8 = normalizeBatchSpec({
    defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0', workers: 2 },
    stage: { mode: 'staged', seedStart: 132, trialCount: 24, confirmCount: 96 },
    targets: manyTargets.slice(0, 8),
  });
  for (const workers of [1, 2, 4, 8]) {
    const res = planStageExecution(spec8, 'trial', { shardsPerTarget: 4, workers });
    assert.ok(res.matrix.include.length <= DEFAULT_MAX_STAGE_JOBS);
    assert.ok(res.concurrency.maxParallel <= DEFAULT_MAX_PARALLEL_JOBS);
    assert.ok(res.concurrency.workersPerJob <= DEFAULT_MAX_WORKERS_PER_JOB);
    assert.ok(
      res.concurrency.maxParallel * res.concurrency.workersPerJob <= DEFAULT_MAX_TOTAL_WORKERS,
      `workers=${workers}: ${res.concurrency.maxParallel} * ${res.concurrency.workersPerJob} must be <= ${DEFAULT_MAX_TOTAL_WORKERS}`,
    );
  }
  assert.equal(planStageExecution(spec8, 'trial', { shardsPerTarget: 2, workers: 4 }).concurrency.maxParallel, 8);
  assert.equal(planStageExecution(spec8, 'trial', { shardsPerTarget: 2, workers: 8 }).concurrency.maxParallel, 4);

  // 3. Exceeding maxStageJobs with active targets alone throws (unbounded job growth forbidden)
  const tooManyTargets = Array.from({ length: DEFAULT_MAX_STAGE_JOBS + 1 }, (_, idx) => ({
    id: `t-${idx + 1}`,
    encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS',
  }));
  const specTooMany = normalizeBatchSpec({
    defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0' },
    targets: tooManyTargets,
  });
  assert.throws(() => planStageMatrix(specTooMany, 'trial', { shardsPerTarget: 1 }), /exceeding limits\.maxStageJobs/);

  // 4. Exceeding maxWorkersPerJob throws
  assert.throws(
    () => resolveStageConcurrency({ activeTargetCount: 2, requestedShardsPerTarget: 1, workers: DEFAULT_MAX_WORKERS_PER_JOB + 1 }),
    /exceeds limits\.maxWorkersPerJob/,
  );
  assert.throws(
    () => normalizeBatchSpec({
      defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0', workers: 16 },
      targets: [{ id: 'a', encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS' }],
    }),
    /exceeds limits\.maxWorkersPerJob/,
  );

  // 5. Confirm stage also enforces caps on surviving targets
  const survivingByTarget = Object.fromEntries(spec8.targets.map(t => [t.id, ['canonical']]));
  const confirmPlan = planStageExecution(spec8, 'confirm', {
    shardsPerTarget: 8,
    survivingByTarget,
    workers: 4,
  });
  assert.equal(confirmPlan.concurrency.shardsCapped, true);
  assert.equal(confirmPlan.concurrency.effectiveShardsPerTarget, 4);
  assert.equal(confirmPlan.matrix.include.length, 32);
  assert.equal(confirmPlan.concurrency.maxParallel, 8);
  assert.equal(confirmPlan.concurrency.maxConcurrentWorkers, 32);
});

test('result reuse key matches ONLY when version, arrival, tactics, seed, and boss stats are all identical', () => {
  const baseCond = normalizeCondition({
    ruleset: 'NB-SUPPLY-CONTACT-1.41.0',
    encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    overrides: { bossHpBps: 500000, bossAttackBps: 15000, bossDefBps: 10000 },
    seeds: { start: 132, count: 4 },
    policies: ['skill', 'reactive'],
    outputDir: 'dist/tmp-reuse-unit',
  });

  const baseKey = buildSeedReuseKey(baseCond, 132);
  const identicalKey = buildSeedReuseKey(structuredClone(baseCond), 132);
  assert.equal(baseKey.hash, identicalKey.hash);
  assert.deepEqual(matchResultReuseIdentity(baseKey.identity, identicalKey.identity), {
    match: true,
    mismatches: [],
  });

  // 1. Version mutations MUST forbid reuse
  const versionMutations = [
    c => { c.version.rulesetVersion = 'NB-SUPPLY-CONTACT-1.42.0'; },
    c => { c.version.equipmentVersion = 'NB-EQUIPMENT-1.99.0'; },
    c => { c.version.balanceVersion = 'NB-OPENING-BALANCE-1.99.0'; },
    c => { c.version.campaignVersion = 'NB-CAMPAIGN-ENTRY-1.99.0'; },
    c => { c.version.openingRulesDigest = 'deadbeef'; },
    c => { c.version.equipmentRulesDigest = 'deadbeef'; },
    c => { c.version.campaignRulesDigest = 'deadbeef'; },
    c => { c.arrivalConstructionVersion = '9.9.9'; },
    c => { c.target.boardVersion = 'NB-AREA-BOARD-99.0.0'; },
  ];
  for (const mutate of versionMutations) {
    const mutated = structuredClone(baseCond);
    mutate(mutated);
    const otherKey = buildSeedReuseKey(mutated, 132);
    assert.notEqual(otherKey.hash, baseKey.hash);
    const cmp = matchResultReuseIdentity(baseKey.identity, otherKey.identity);
    assert.equal(cmp.match, false);
    assert.ok(cmp.mismatches.includes('version'));
  }

  // 2. Arrival condition mutations MUST forbid reuse
  const arrivalMutations = [
    c => { c.target.encounterId = 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_02_BOSS'; },
    c => { c.target.tile = 'other_tile'; },
    c => { c.route.mode = 'route'; },
    c => { c.route.steps[0].rounds += 1; },
    c => { c.route.gears = ['budget-max', 'zero']; },
    c => { c.route.zeroGearMode = 'route'; },
    c => { c.route.singleUndead = !c.route.singleUndead; },
    c => { c.route.standard.level += 1; },
    c => { c.route.standard.loadout = [...c.route.standard.loadout, 'NRA_EXTRA']; },
    c => { c.route.passiveRef = { baseGear: 'fixed-normal-max', items: [] }; },
  ];
  for (const mutate of arrivalMutations) {
    const mutated = structuredClone(baseCond);
    mutate(mutated);
    const otherKey = buildSeedReuseKey(mutated, 132);
    assert.notEqual(otherKey.hash, baseKey.hash);
    const cmp = matchResultReuseIdentity(baseKey.identity, otherKey.identity);
    assert.equal(cmp.match, false);
    assert.ok(cmp.mismatches.includes('arrival'));
  }

  // 3. Tactics mutations MUST forbid reuse
  const tacticsMutations = [
    c => { c.policies = ['skill']; },
    c => { c.policies = ['skill', 'spam']; },
    c => { c.policies = ['reactive', 'skill']; },
  ];
  for (const mutate of tacticsMutations) {
    const mutated = structuredClone(baseCond);
    mutate(mutated);
    const otherKey = buildSeedReuseKey(mutated, 132);
    assert.notEqual(otherKey.hash, baseKey.hash);
    const cmp = matchResultReuseIdentity(baseKey.identity, otherKey.identity);
    assert.equal(cmp.match, false);
    assert.ok(cmp.mismatches.includes('tactics'));
  }

  // 4. Seed mutation MUST forbid reuse
  const diffSeedKey = buildSeedReuseKey(baseCond, 133);
  assert.notEqual(diffSeedKey.hash, baseKey.hash);
  assert.deepEqual(matchResultReuseIdentity(baseKey.identity, diffSeedKey.identity), {
    match: false,
    mismatches: ['seed'],
  });

  // 5. Boss stats mutations MUST forbid reuse
  const bossStatMutations = [
    c => { c.tuning.effectiveBps.bossHpBps = 500001; },
    c => { c.tuning.effectiveBps.bossAttackBps = 15001; },
    c => { c.tuning.effectiveBps.bossDefBps = 10001; },
    c => { c.tuning.effectiveGuard = { reductionBps: 5000, durationCounts: 90, intervalActions: 3, guardWait: 24 }; },
    c => { c.tuning.effectiveBreak = { thresholdMaxHpBps: 2500 }; },
  ];
  for (const mutate of bossStatMutations) {
    const mutated = structuredClone(baseCond);
    mutate(mutated);
    const otherKey = buildSeedReuseKey(mutated, 132);
    assert.notEqual(otherKey.hash, baseKey.hash);
    const cmp = matchResultReuseIdentity(baseKey.identity, otherKey.identity);
    assert.equal(cmp.match, false);
    assert.ok(cmp.mismatches.includes('bossStats'));
  }

  // Condition-level key is independent of seed
  assert.equal(buildConditionReuseKey(baseCond).hash, baseKey.conditionHash);
});

test('indexReusableResults skips ERROR rows and refuses mismatched lookups', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-reuse-error-'));
  try {
    const cond = normalizeCondition({
      ruleset: 'stage2',
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: { gears: ['budget-max'] },
      seeds: { start: 132, count: 2 },
      policies: ['skill'],
      outputDir: tmp,
    });
    const fakeSummary = {
      schemaVersion: cond.schemaVersion,
      arrivalConstructionVersion: cond.arrivalConstructionVersion,
      version: cond.version,
      target: cond.target,
      route: cond.route,
      policies: cond.policies,
      tuning: cond.tuning,
    };
    writeFileSync(join(tmp, 'summary.json'), JSON.stringify(fakeSummary, null, 2));
    writeFileSync(
      join(tmp, 'seeds.jsonl'),
      [
        JSON.stringify({
          seed: 132,
          encounterId: cond.encounterId,
          byGear: { 'budget-max': { reached: true, byPolicy: { skill: { outcome: 'VICTORY', ctb: 100 } } } },
        }),
        JSON.stringify({
          seed: 133,
          encounterId: cond.encounterId,
          byGear: { 'budget-max': { reached: true, byPolicy: { skill: { outcome: 'ERROR', error: 'boom' } } } },
        }),
      ].join('\n') + '\n',
    );

    const idx = indexReusableResults([tmp]);
    assert.equal(idx.indexedRows, 1);
    assert.equal(idx.skippedRows, 1);
    assert.equal(lookupReusableSeed(idx, cond, 132).hit, true);
    assert.equal(lookupReusableSeed(idx, cond, 133).hit, false);

    // Mutated bossHpBps cannot reuse seed 132
    const mutated = normalizeCondition({
      ruleset: 'stage2',
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: { gears: ['budget-max'] },
      overrides: { bossHpBps: 99999 },
      seeds: { start: 132, count: 1 },
      policies: ['skill'],
      outputDir: tmp,
    });
    assert.equal(lookupReusableSeed(idx, mutated, 132).hit, false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('runMeasurement reuses exact-match seeds, forbids non-identical reuse, and records fixed-cost timing breakdown', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-measure-reuse-e2e-'));
  try {
    const cpDir = join(tmp, 'checkpoints');
    const out2 = join(tmp, 'run-2seeds');
    const out2Reused = join(tmp, 'run-2seeds-reused');
    const out2MutatedHp = join(tmp, 'run-2seeds-mutated-hp');
    const out2MutatedPolicy = join(tmp, 'run-2seeds-mutated-policy');
    const out4Fresh = join(tmp, 'run-4seeds-fresh');
    const out4Partial = join(tmp, 'run-4seeds-partial');

    const baseRaw = {
      ruleset: 'stage2',
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: { gears: ['budget-max'] },
      seeds: { start: 132, count: 2 },
      policies: ['skill', 'reactive'],
      checkpointDir: cpDir,
      workers: 1,
    };

    // 1. Fresh 2-seed run with synthetic CI wait & build ms to verify all 5 timing buckets
    const run1 = await runMeasurement(normalizeCondition(baseRaw, {
      outputDir: out2,
      ciWaitMs: 1250,
      buildMs: 4300,
    }));
    const t1 = run1.summary.execution.timing;
    assert.equal(t1.ciWaitMs, 1250);
    assert.equal(t1.buildMs, 4300);
    assert.ok(Number.isInteger(t1.arrivalPrepMs) && t1.arrivalPrepMs >= 0);
    assert.ok(Number.isInteger(t1.combatMs) && t1.combatMs >= 0);
    assert.ok(Number.isInteger(t1.aggregationMs) && t1.aggregationMs >= 0);
    assert.ok(t1.arrivalPrepMs + t1.combatMs > 0);
    assert.equal(run1.summary.execution.resultReuse.reusedSeeds, 0);
    assert.equal(run1.summary.execution.resultReuse.simulatedSeeds, 2);

    // 2. Identical condition with reuseDirs: 2/2 reused, 0 simulated, identical cells & rows
    const runReused = await runMeasurement(normalizeCondition(baseRaw, {
      outputDir: out2Reused,
      reuseDirs: [out2],
      noCheckpoint: true,
    }));
    assert.equal(runReused.summary.execution.resultReuse.enabled, true);
    assert.equal(runReused.summary.execution.resultReuse.reusedSeeds, 2);
    assert.equal(runReused.summary.execution.resultReuse.simulatedSeeds, 0);
    assert.deepEqual(runReused.summary.cells, run1.summary.cells);
    assert.deepEqual(runReused.rows, run1.rows);

    // 3. Changed bossHpBps: reuse MUST be forbidden (0 hits, 2 simulated)
    const runMutatedHp = await runMeasurement(normalizeCondition({
      ...baseRaw,
      overrides: { bossHpBps: 90000 },
    }, {
      outputDir: out2MutatedHp,
      reuseDirs: [out2],
    }));
    assert.equal(runMutatedHp.summary.execution.resultReuse.reusedSeeds, 0);
    assert.equal(runMutatedHp.summary.execution.resultReuse.simulatedSeeds, 2);

    // 4. Changed tactics (policies): reuse MUST be forbidden (0 hits, 2 simulated)
    const runMutatedPolicy = await runMeasurement(normalizeCondition({
      ...baseRaw,
      policies: ['skill'],
    }, {
      outputDir: out2MutatedPolicy,
      reuseDirs: [out2],
    }));
    assert.equal(runMutatedPolicy.summary.execution.resultReuse.reusedSeeds, 0);
    assert.equal(runMutatedPolicy.summary.execution.resultReuse.simulatedSeeds, 2);

    // 5. Partial reuse (2 -> 4 seeds, modeling 24 -> 96 confirmation): reuses 2, simulates 2, matches fresh 4-seed bit-for-bit
    const run4Fresh = await runMeasurement(normalizeCondition({
      ...baseRaw,
      seeds: { start: 132, count: 4 },
      workers: 2,
    }, {
      outputDir: out4Fresh,
    }));
    const run4Partial = await runMeasurement(normalizeCondition({
      ...baseRaw,
      seeds: { start: 132, count: 4 },
      workers: 2,
    }, {
      outputDir: out4Partial,
      reuseDirs: [out2],
    }));
    assert.equal(run4Partial.summary.execution.resultReuse.reusedSeeds, 2);
    assert.equal(run4Partial.summary.execution.resultReuse.simulatedSeeds, 2);
    assert.deepEqual(run4Partial.summary.cells, run4Fresh.summary.cells);
    const stripSource = rows => rows.map(r => ({
      ...r,
      byGear: Object.fromEntries(
        Object.entries(r.byGear).map(([g, d]) => [g, { ...d, checkpointSource: null }]),
      ),
    }));
    assert.deepEqual(stripSource(run4Partial.rows), stripSource(run4Fresh.rows));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('aggregateTimingBreakdown separates CI wait, build, arrival prep, combat, and aggregation', () => {
  const breakdown = aggregateTimingBreakdown({
    shardTimings: [
      {
        stage: 'trial',
        jobId: 'b1__s0',
        targetId: 'b1',
        seedCount: 24,
        workers: 2,
        reusedSeeds: 0,
        simulatedSeeds: 24,
        timing: { ciWaitMs: 5000, buildMs: 30000, arrivalPrepMs: 12000, combatMs: 8000, aggregationMs: 40, wallElapsedMs: 10500 },
      },
      {
        stage: 'confirm',
        jobId: 'b1__s0',
        targetId: 'b1',
        seedCount: 72,
        workers: 2,
        reusedSeeds: 24,
        simulatedSeeds: 48,
        timing: { ciWaitMs: 7000, buildMs: 32000, arrivalPrepMs: 24000, combatMs: 16000, aggregationMs: 60, wallElapsedMs: 21000 },
      },
    ],
    gateAggregationMs: 150,
    mergeAggregationMs: 250,
  });

  assert.equal(breakdown.totals.ciWaitMs, 12000);
  assert.equal(breakdown.totals.buildMs, 62000);
  assert.equal(breakdown.totals.arrivalPrepMs, 36000);
  assert.equal(breakdown.totals.combatMs, 24000);
  assert.equal(breakdown.totals.aggregationMs, 500);
  assert.equal(breakdown.totals.reusedSeeds, 24);
  assert.equal(breakdown.totals.simulatedSeeds, 72);
  assert.equal(breakdown.byStage.trial.maxJobCiWaitMs, 5000);
  assert.equal(breakdown.byStage.confirm.maxJobBuildMs, 32000);

  const md = formatTimingBreakdownMarkdown(breakdown);
  assert.match(md, /CI Wait/);
  assert.match(md, /Build/);
  assert.match(md, /Arrival Prep/);
  assert.match(md, /Combat/);
  assert.match(md, /Aggregation/);
  assert.match(md, /\| \*\*total\*\* \| 2 \| 12\.0s \| 62\.0s \| 36\.0s \| 24\.0s \| 500ms \| 24 \/ 72 \|/);
});

test('24-seed anomaly screening is never pass/fail, identifies outliers, filters targetIds, and emits valid follow-up batches', () => {
  // 24 seeds is screening only -> passFailEligible MUST be false
  const low24 = makeSummaryForEval(8, 24);
  const ok24 = makeSummaryForEval(17, 24);
  const high24 = makeSummaryForEval(24, 24);

  const screenLow = evaluateAnomalyScreen(low24, PASS_BAND_PRESETS.normal);
  assert.equal(screenLow.screeningOnly, true);
  assert.equal(screenLow.passFailEligible, false);
  assert.equal(screenLow.verdict, 'SCREENING_ONLY');
  assert.equal(screenLow.isOutlier, true);
  assert.equal(screenLow.classification, 'outlier_low');
  assert.equal(screenLow.recommendedAction, 'tune_and_remeasure');

  const screenOk = evaluateAnomalyScreen(ok24, PASS_BAND_PRESETS.normal);
  assert.equal(screenOk.screeningOnly, true);
  assert.equal(screenOk.passFailEligible, false);
  assert.equal(screenOk.isOutlier, false);
  assert.equal(screenOk.classification, 'confirm_candidate');
  assert.equal(screenOk.recommendedAction, 'proceed_to_confirm_96');

  const screenHigh = evaluateAnomalyScreen(high24, PASS_BAND_PRESETS.normal);
  assert.equal(screenHigh.isOutlier, true);
  assert.equal(screenHigh.classification, 'outlier_high');

  // Confirmation verdict rejects < 96 seeds as not pass/fail eligible, and evaluates >= 96 seeds
  assert.equal(evaluateConfirmationVerdict(ok24, PASS_BAND_PRESETS.normal).passFailEligible, false);
  assert.equal(evaluateConfirmationVerdict(makeSummaryForEval(34, 48), PASS_BAND_PRESETS.normal).passFailEligible, false);

  const pass96 = evaluateConfirmationVerdict(makeSummaryForEval(68, DEFAULT_CONFIRM_COUNT), PASS_BAND_PRESETS.normal);
  assert.equal(pass96.passFailEligible, true);
  assert.equal(pass96.verdict, 'PASS');
  assert.equal(pass96.inPassBand, true);

  const below96 = evaluateConfirmationVerdict(makeSummaryForEval(55, DEFAULT_CONFIRM_COUNT), PASS_BAND_PRESETS.normal);
  assert.equal(below96.passFailEligible, true);
  assert.equal(below96.verdict, 'BELOW_BAND');

  const above96 = evaluateConfirmationVerdict(makeSummaryForEval(80, DEFAULT_CONFIRM_COUNT), PASS_BAND_PRESETS.normal);
  assert.equal(above96.passFailEligible, true);
  assert.equal(above96.verdict, 'ABOVE_BAND');

  // Anomaly mode never schedules Stage 2 confirm jobs
  const spec = normalizeBatchSpec({
    defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0', route: { mode: 'standard' }, policies: ['skill', 'reactive'] },
    stage: { mode: 'anomaly', seedStart: 132, trialCount: 24, confirmCount: 96 },
    targets: [
      { id: 'b-ok', encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS', bandPreset: 'normal' },
      { id: 'b-outlier', encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_02_BOSS', bandPreset: 'normal' },
    ],
  });
  const confirmPlan = planStageExecution(spec, 'confirm', {
    shardsPerTarget: 2,
    survivingByTarget: { 'b-ok': ['canonical'], 'b-outlier': ['canonical'] },
  });
  assert.equal(confirmPlan.matrix.include.length, 0);

  // Follow-up plan produces valid outlierRemeasureBatch (outliers only) and confirmBatch (96 seeds)
  const followUp = buildFollowUpPlan(spec, [
    {
      targetId: 'b-ok',
      encounterId: spec.targets[0].encounterId,
      candidateId: 'canonical',
      passBand: spec.targets[0].passBand,
      stage: 'anomaly',
      screening: screenOk,
      summary: ok24,
    },
    {
      targetId: 'b-outlier',
      encounterId: spec.targets[1].encounterId,
      candidateId: 'canonical',
      passBand: spec.targets[1].passBand,
      stage: 'anomaly',
      screening: screenLow,
      summary: low24,
    },
  ]);
  assert.deepEqual(followUp.outlierTargetIds, ['b-outlier']);
  assert.equal(followUp.outliers.length, 1);
  assert.equal(followUp.confirmCandidates.length, 1);
  assert.ok(followUp.outlierRemeasureBatch);
  const normOutlier = normalizeBatchSpec(followUp.outlierRemeasureBatch);
  assert.deepEqual(normOutlier.targets.map(t => t.id), ['b-outlier']);
  assert.equal(normOutlier.stage.mode, 'anomaly');
  assert.equal(normOutlier.stage.trialCount, 24);

  const normConfirm = normalizeBatchSpec(followUp.confirmBatch);
  assert.equal(normConfirm.stage.mode, 'single');
  assert.equal(normConfirm.stage.singleCount, 96);
  assert.deepEqual(normConfirm.targets.map(t => t.id), ['b-ok', 'b-outlier']);

  // targetIds filter selects only requested outlier targets and rejects unknown IDs
  const filtered = normalizeBatchSpec({
    defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0' },
    targets: [
      { id: 'b-ok', encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS' },
      { id: 'b-outlier', encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_02_BOSS' },
    ],
  }, { targetIds: 'b-outlier' });
  assert.deepEqual(filtered.targets.map(t => t.id), ['b-outlier']);
  assert.throws(
    () => normalizeBatchSpec({
      defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.41.0' },
      targets: [{ id: 'b-ok', encounterId: 'ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS' }],
    }, { targetIds: 'missing-id' }),
    /Unknown targetId/,
  );
});

test('batch CLI executes anomaly -> outlier-only re-measure -> confirm with reuse and timing breakdown', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-batch-reform-e2e-'));
  try {
    const specFile = join(tmp, 'batch.json');
    const step1Out = join(tmp, 'step1-anomaly');
    const step2Out = join(tmp, 'step2-outlier');
    const step3Out = join(tmp, 'step3-confirm');

    const batchSpec = {
      defaults: {
        ruleset: 'stage2',
        route: { gears: ['budget-max'] },
        policies: ['skill', 'reactive'],
        seeds: { start: 132 },
      },
      stage: { mode: 'anomaly', trialCount: 2, confirmCount: 4 },
      targets: [
        {
          id: 'sluice-inband',
          encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
          passBand: { min: 0, max: 1, policy: 'skill', gear: 'budget-max' },
          candidates: [{ id: 'canonical', overrides: null }],
        },
        {
          id: 'sluice-outlier',
          encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
          // Force an outlier classification on 2 seeds (0-0% band vs actual wins)
          passBand: { min: 0, max: 0, policy: 'skill', gear: 'budget-max' },
          candidates: [{ id: 'canonical', overrides: { bossHpBps: 25000 } }],
        },
      ],
    };
    writeFileSync(specFile, JSON.stringify(batchSpec, null, 2));

    // Step 1: Anomaly scan (2 seeds, never pass/fail, emits timingBreakdown and followUp)
    await batchMain([
      'run',
      '--file', specFile,
      '--workers', '1',
      '--ci-wait-ms', '2000',
      '--build-ms', '15000',
      '--output-dir', step1Out,
    ]);
    const step1 = JSON.parse(readFileSync(join(step1Out, 'batch-summary.json'), 'utf8'));
    assert.equal(step1.entries.length, 2);
    assert.ok(step1.entries.every(e => e.stage === 'anomaly' && e.passFailEligible === false));
    assert.equal(step1.timingBreakdown.totals.jobs, 2);
    assert.equal(step1.timingBreakdown.totals.ciWaitMs, 4000);
    assert.equal(step1.timingBreakdown.totals.buildMs, 30000);
    assert.ok(step1.timingBreakdown.totals.arrivalPrepMs >= 0);
    assert.ok(step1.timingBreakdown.totals.combatMs >= 0);
    assert.ok(step1.timingBreakdown.totals.aggregationMs >= 0);
    assert.deepEqual(step1.followUp.outlierTargetIds, ['sluice-outlier']);

    // Step 2: Outlier-only re-measurement via --target-ids
    await batchMain([
      'run',
      '--file', specFile,
      '--target-ids', step1.followUp.outlierTargetIds.join(','),
      '--workers', '1',
      '--output-dir', step2Out,
    ]);
    const step2 = JSON.parse(readFileSync(join(step2Out, 'batch-summary.json'), 'utf8'));
    assert.deepEqual(step2.entries.map(e => e.targetId), ['sluice-outlier']);

    // Step 3: Confirmation run (4 seeds) reusing Step 1 exact matches (2 reused + 2 simulated per target)
    await batchMain([
      'run',
      '--file', specFile,
      '--stage-mode', 'single',
      '--trial-count', '4',
      '--workers', '1',
      '--reuse-dir', step1Out,
      '--output-dir', step3Out,
    ]);
    const step3 = JSON.parse(readFileSync(join(step3Out, 'batch-summary.json'), 'utf8'));
    assert.equal(step3.entries.length, 2);
    for (const entry of step3.entries) {
      assert.equal(entry.summary.seeds.count, 4);
      assert.equal(entry.summary.execution.resultReuse.reusedSeeds, 2);
      assert.equal(entry.summary.execution.resultReuse.simulatedSeeds, 2);
    }
    assert.equal(step3.timingBreakdown.totals.reusedSeeds, 4);
    assert.equal(step3.timingBreakdown.totals.simulatedSeeds, 4);
    assert.ok(existsSync(join(step3Out, 'entries/sluice-inband/canonical/summary.json')));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('measure-boss workflow declares bounded max-parallel, anomaly mode, reuse_run_id, and fixed-cost timing', () => {
  const yml = readFileSync('.github/workflows/measure-boss.yml', 'utf8');
  // Ensure required workflow features are wired cleanly
  assert.match(yml, /options:\s*\['auto',\s*'staged',\s*'anomaly',\s*'single'\]/);
  assert.match(yml, /target_ids:/);
  assert.match(yml, /reuse_run_id:/);
  assert.match(yml, /max-parallel:\s*\$\{\{\s*fromJSON\(needs\.setup\.outputs\.max_parallel\)\s*\}\}/);
  assert.match(yml, /max-parallel:\s*\$\{\{\s*fromJSON\(needs\.gate\.outputs\.confirm_max_parallel\)\s*\}\}/);
  assert.match(yml, /MEASURE_CI_WAIT_MS:/);
  assert.match(yml, /MEASURE_BUILD_MS:/);
  assert.match(yml, /--trial-report\s+trial-report-dir\/trial-report\.json/);
  // Verify input count stays within GitHub Actions 10-input safe limit
  const inputsSection = yml.split('permissions:')[0].split('inputs:')[1];
  const inputNames = [...inputsSection.matchAll(/^      ([a-z0-9_]+):$/gm)].map(m => m[1]);
  assert.ok(inputNames.length <= 10, `workflow_dispatch inputs (${inputNames.length}) should stay <= 10`);
});

test('standard-mode definition boss arrives directly without walking baked prefix bosses', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-measure-direct-standard-'));
  try {
    const run = await runMeasurement(normalizeCondition({
      ruleset: 'NB-SUPPLY-CONTACT-1.55.0',
      encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
      route: { mode: 'standard', gears: ['budget-max'] },
      overrides: { breakWeakPointDamageBonusBps: 5000 },
      seeds: { start: 132, count: 1 },
      policies: ['skill', 'reactive'],
      workers: 1,
    }, { outputDir: join(tmp, 'out'), noCheckpoint: true }));
    assert.equal(run.rows.length, 1);
    const gear = run.rows[0].byGear['budget-max'];
    assert.equal(gear.reached, true);
    assert.equal(gear.checkpointSource, 'direct-standard');
    assert.equal(gear.failure, null);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
