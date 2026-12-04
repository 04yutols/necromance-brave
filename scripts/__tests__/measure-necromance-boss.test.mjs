import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  ARRIVAL_CONSTRUCTION_VERSION,
  DEFAULT_WORKERS,
  buildCheckpointIdentity,
  normalizeCondition,
  runMeasurement,
} from '../measure-necromance-boss.mjs';

test('normalizeCondition resolves defaults and validates fields', () => {
  const cond = normalizeCondition({
    encounterId: 'ENC_BARRACKS_BOSS',
    seeds: { start: 132, count: 4 },
    outputDir: 'dist/tmp-test',
  });
  assert.equal(cond.target.area, 'E');
  assert.equal(cond.target.areaId, 'COLLAPSED_BARRACKS');
  assert.equal(cond.route.steps.length, 5);
  assert.deepEqual(cond.route.steps.map(s => [s.area, s.rounds]), [
    ['A', 5], ['B', 5], ['C', 5], ['D', 5], ['E', 5],
  ]);
  assert.deepEqual(cond.route.gears, ['budget-max']);
  assert.equal(cond.route.zeroGearMode, 'paired');
  assert.equal(cond.tuning.usesOverrides, false);
  assert.equal(cond.tuning.effectiveBps.bossHpBps, cond.tuning.productionBps.bossHpBps);
  assert.equal(cond.workers, DEFAULT_WORKERS);
  assert.deepEqual(cond.seeds.list, [132, 133, 134, 135]);
});

test('normalizeCondition rejects invalid encounter, mismatched targetArea, non-A startArea, and bad overrides', () => {
  assert.throws(() => normalizeCondition({
    encounterId: 'UNKNOWN_BOSS',
    seeds: { start: 1, count: 1 },
    outputDir: 'dist/tmp',
  }), /Unknown encounterId/);

  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_BARRACKS_BOSS',
    route: { targetArea: 'F' },
    seeds: { start: 1, count: 1 },
    outputDir: 'dist/tmp',
  }), /does not match encounterId/);

  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_BARRACKS_BOSS',
    route: { startArea: 'E' },
    seeds: { start: 1, count: 1 },
    outputDir: 'dist/tmp',
  }), /startArea/);

  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_BARRACKS_BOSS',
    overrides: { bossHpBps: 0 },
    seeds: { start: 1, count: 1 },
    outputDir: 'dist/tmp',
  }), /positive safe integer/);

  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_BARRACKS_BOSS',
    overrides: { unknownAxis: 10000 },
    seeds: { start: 1, count: 1 },
    outputDir: 'dist/tmp',
  }), /Unknown override key/);
});

test('checkpoint identity key changes when arrivalConstructionVersion, version, digest, route rounds, or gear change', () => {
  const baseSteps = [
    { area: 'A', areaId: 'COLLAPSED_ROAD', rounds: 5 },
    { area: 'B', areaId: 'OLD_SLUICE', rounds: 5 },
    { area: 'C', areaId: 'OLD_TOWN_GUARDHOUSE', rounds: 5 },
    { area: 'D', areaId: 'BELL_TOWER_RUINS', rounds: 5 },
    { area: 'E', areaId: 'COLLAPSED_BARRACKS', rounds: 5 },
  ];
  const base = buildCheckpointIdentity({ area: 'E', steps: baseSteps, routeGear: 'budget-max', singleUndead: true });
  const same = buildCheckpointIdentity({ area: 'E', steps: baseSteps, routeGear: 'budget-max', singleUndead: true });
  assert.equal(base.identity.arrivalConstructionVersion, ARRIVAL_CONSTRUCTION_VERSION);
  assert.equal(base.dirName, same.dirName);

  const diffConstructionVersion = buildCheckpointIdentity({
    area: 'E',
    steps: baseSteps,
    routeGear: 'budget-max',
    singleUndead: true,
    arrivalConstructionVersion: `${ARRIVAL_CONSTRUCTION_VERSION}-next`,
  });
  assert.notEqual(base.dirName, diffConstructionVersion.dirName);

  for (const areaToMutate of ['A', 'B', 'C', 'D', 'E']) {
    const diffRounds = buildCheckpointIdentity({
      area: 'E',
      steps: baseSteps.map(s => (s.area === areaToMutate ? { ...s, rounds: s.rounds + 1 } : s)),
      routeGear: 'budget-max',
      singleUndead: true,
    });
    assert.notEqual(base.dirName, diffRounds.dirName, `changing rounds in area ${areaToMutate} must change E key`);
  }

  const diffGear = buildCheckpointIdentity({ area: 'E', steps: baseSteps, routeGear: 'zero', singleUndead: true });
  assert.notEqual(base.dirName, diffGear.dirName);

  const diffDigest = buildCheckpointIdentity({
    area: 'E',
    steps: baseSteps,
    routeGear: 'budget-max',
    singleUndead: true,
    bindings: {
      rulesetVersion: 'NB-SUPPLY-CONTACT-1.16.0',
      equipmentVersion: 'NB-EQUIPMENT-1.9.0',
      balanceVersion: 'NB-OPENING-BALANCE-1.2.0',
      openingRulesDigest: '0000000000000000',
      equipmentRulesDigest: '1111111111111111',
    },
  });
  assert.notEqual(base.dirName, diffDigest.dirName);
});

test('runMeasurement executes smoke test, reuses checkpoint, and applies candidate overrides', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-'));
  try {
    const cpDir = join(workDir, 'checkpoints');
    const out1 = join(workDir, 'out-prod');
    const out2 = join(workDir, 'out-cand');

    const condProd = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: { gears: ['budget-max', 'zero'], zeroGearMode: 'paired' },
      seeds: { start: 132, count: 2 },
      policies: ['skill'],
      outputDir: out1,
      checkpointDir: cpDir,
      workers: 1,
    });
    const run1 = await runMeasurement(condProd);
    assert.equal(run1.summary.byGear['budget-max'].reached, 2);
    assert.equal(run1.summary.byGear.zero.reached, 2);
    assert.equal(run1.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 0);
    assert.equal(run1.summary.execution.checkpoints.byRouteGear['budget-max'].written, 2);
    assert.ok(existsSync(join(out1, 'summary.json')));
    assert.ok(existsSync(join(out1, 'seeds.jsonl')));
    const lines = readFileSync(join(out1, 'seeds.jsonl'), 'utf8').trim().split('\n');
    assert.equal(lines.length, 2);

    const condCand = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: { gears: ['budget-max'] },
      overrides: { bossHpBps: 90000 },
      seeds: { start: 132, count: 2 },
      policies: ['skill'],
      outputDir: out2,
      checkpointDir: cpDir,
      workers: 2,
    });
    const run2 = await runMeasurement(condCand);
    assert.equal(run2.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 2);
    assert.equal(run2.summary.execution.checkpoints.byRouteGear['budget-max'].misses, 0);
    assert.equal(run2.summary.tuning.usesOverrides, true);
    assert.ok(run2.summary.tuning.enemy.maxHp > run1.summary.tuning.enemy.maxHp);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test('F resumed from E checkpoint matches F walked from scratch, and mutating any A-E round skips old E checkpoint', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-resume-'));
  try {
    const cpDir = join(workDir, 'checkpoints');
    const seeds = [132, 133];

    // 1. Walk F from scratch without checkpoints.
    const condFFromScratch = normalizeCondition({
      encounterId: 'ENC_OSSUARY_BOSS',
      route: { gears: ['budget-max'] },
      seeds,
      policies: ['skill'],
      outputDir: join(workDir, 'out-f-scratch'),
      useCheckpoints: false,
      workers: 2,
    });
    const runFFromScratch = await runMeasurement(condFFromScratch);
    assert.equal(runFFromScratch.summary.byGear['budget-max'].reached, seeds.length);
    for (const row of runFFromScratch.rows) {
      assert.equal(row.byGear['budget-max'].checkpointSource, 'walked');
    }

    // 2. Populate E checkpoint for the same seeds and default A..E rounds.
    const condE = normalizeCondition({
      encounterId: 'ENC_BARRACKS_BOSS',
      route: { gears: ['budget-max'] },
      seeds,
      policies: ['skill'],
      outputDir: join(workDir, 'out-e'),
      checkpointDir: cpDir,
      useCheckpoints: true,
      workers: 2,
    });
    const runE = await runMeasurement(condE);
    assert.equal(runE.summary.execution.checkpoints.byRouteGear['budget-max'].written, seeds.length);

    // 3. Measure F with checkpoints enabled: must resume from E and match from-scratch results exactly.
    const condFResumed = normalizeCondition({
      encounterId: 'ENC_OSSUARY_BOSS',
      route: { gears: ['budget-max'] },
      seeds,
      policies: ['skill'],
      outputDir: join(workDir, 'out-f-resumed'),
      checkpointDir: cpDir,
      useCheckpoints: true,
      workers: 2,
    });
    const runFResumed = await runMeasurement(condFResumed);
    assert.equal(runFResumed.summary.byGear['budget-max'].reached, seeds.length);
    assert.equal(runFResumed.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 0);
    assert.equal(runFResumed.summary.execution.checkpoints.byRouteGear['budget-max'].resumedFromPrefix, seeds.length);
    assert.equal(runFResumed.summary.execution.checkpoints.byRouteGear['budget-max'].written, seeds.length);

    for (let i = 0; i < seeds.length; i++) {
      const scratchRow = runFFromScratch.rows[i];
      const resumedRow = runFResumed.rows[i];
      assert.equal(resumedRow.seed, scratchRow.seed);
      assert.equal(resumedRow.byGear['budget-max'].checkpointSource, 'prefix:E');
      assert.deepEqual(resumedRow.byGear['budget-max'].arrival, scratchRow.byGear['budget-max'].arrival);
      assert.deepEqual(resumedRow.byGear['budget-max'].enemy, scratchRow.byGear['budget-max'].enemy);
      assert.deepEqual(resumedRow.byGear['budget-max'].byPolicy, scratchRow.byGear['budget-max'].byPolicy);
    }
    assert.deepEqual(
      runFResumed.summary.byGear['budget-max'].byPolicy.skill,
      runFFromScratch.summary.byGear['budget-max'].byPolicy.skill,
    );

    // 4. Changing one round count within A..E (here D: 5 -> 6) must NOT reuse the earlier E checkpoint.
    const condFMutatedPrefix = normalizeCondition({
      encounterId: 'ENC_OSSUARY_BOSS',
      route: {
        rounds: { D: 6 },
        gears: ['budget-max'],
      },
      seeds: [132],
      policies: ['skill'],
      outputDir: join(workDir, 'out-f-mutated'),
      checkpointDir: cpDir,
      useCheckpoints: true,
      workers: 1,
    });
    const runFMutated = await runMeasurement(condFMutatedPrefix);
    assert.equal(runFMutated.summary.byGear['budget-max'].reached, 1);
    assert.equal(runFMutated.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 0);
    assert.equal(runFMutated.summary.execution.checkpoints.byRouteGear['budget-max'].resumedFromPrefix, 0);
    assert.equal(runFMutated.rows[0].byGear['budget-max'].checkpointSource, 'walked');
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test('normalizeCondition supports ENC_EXECUTION_HALL_BOSS (G) and validates boss guard overrides', () => {
  const condG = normalizeCondition({
    encounterId: 'ENC_EXECUTION_HALL_BOSS',
    seeds: { start: 132, count: 2 },
    outputDir: 'dist/tmp-g',
  });
  assert.equal(condG.target.area, 'G');
  assert.equal(condG.target.areaId, 'EXECUTION_HALL');
  assert.deepEqual(condG.route.steps.map(s => [s.area, s.rounds]), [
    ['A', 5], ['B', 5], ['C', 5], ['D', 5], ['E', 5], ['F', 5], ['G', 1],
  ]);
  assert.deepEqual(condG.tuning.productionGuard, {
    reductionBps: 5000,
    durationCounts: 90,
    intervalActions: 3,
    guardWait: 24,
  });
  assert.deepEqual(condG.tuning.effectiveGuard, condG.tuning.productionGuard);
  assert.equal(condG.tuning.usesOverrides, false);

  const condGOverride = normalizeCondition({
    encounterId: 'ENC_EXECUTION_HALL_BOSS',
    overrides: {
      guardReductionBps: 2500,
      guardDurationCounts: 45,
      guardIntervalActions: 4,
      guardWait: 18,
    },
    seeds: [132],
    outputDir: 'dist/tmp-g-override',
  });
  assert.equal(condGOverride.tuning.usesOverrides, true);
  assert.deepEqual(condGOverride.tuning.effectiveGuard, {
    reductionBps: 2500,
    durationCounts: 45,
    intervalActions: 4,
    guardWait: 18,
  });

  // Guard overrides on non-guard bosses must be rejected
  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_BARRACKS_BOSS',
    overrides: { guardReductionBps: 3000 },
    seeds: [132],
    outputDir: 'dist/tmp-bad-guard',
  }), /canonical bossGuard definition/);

  // Out-of-range guard overrides must be rejected
  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_EXECUTION_HALL_BOSS',
    overrides: { guardReductionBps: 10000 },
    seeds: [132],
    outputDir: 'dist/tmp-bad-range',
  }), /in 1\.\.9999/);
  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_EXECUTION_HALL_BOSS',
    overrides: { guardIntervalActions: 1 },
    seeds: [132],
    outputDir: 'dist/tmp-bad-interval',
  }), /in 2\.\.100/);
});

test('runMeasurement measures ENC_EXECUTION_HALL_BOSS (G) across all 3 policies and applies guard overrides', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-g-'));
  try {
    const cpDir = join(workDir, 'checkpoints');
    const condProd = normalizeCondition({
      encounterId: 'ENC_EXECUTION_HALL_BOSS',
      route: { gears: ['budget-max'] },
      seeds: [132],
      policies: ['skill', 'spam', 'reactive'],
      outputDir: join(workDir, 'out-g-prod'),
      checkpointDir: cpDir,
      workers: 1,
    });
    const runProd = await runMeasurement(condProd);
    assert.equal(runProd.summary.byGear['budget-max'].reached, 1);
    assert.equal(runProd.summary.tuning.enemy.maxHp, 9270);
    assert.equal(runProd.summary.tuning.enemy.atk, 416);
    assert.equal(runProd.summary.tuning.enemy.def, 102);
    const prodRow = runProd.rows[0].byGear['budget-max'];
    for (const policy of ['skill', 'spam', 'reactive']) {
      const p = prodRow.byPolicy[policy];
      assert.ok(p.outcome === 'VICTORY' || p.outcome === 'DEFEAT', `${policy} must terminate cleanly`);
      assert.equal(p.error, undefined, `${policy} must not error`);
      assert.ok(p.enemyGuards >= 1, `${policy} must observe ENEMY_GUARD`);
      assert.ok(p.enemyGuardPrevented > 0, `${policy} must observe enemy guard damage reduction`);
      assert.ok(Number.isInteger(p.allyGuardPrevented) && p.allyGuardPrevented >= 0, `${policy} must report non-negative allyGuardPrevented`);
      assert.equal('prevented' in p, false, `${policy} must not emit ambiguous combined prevented field`);
    }

    const condOverride = normalizeCondition({
      encounterId: 'ENC_EXECUTION_HALL_BOSS',
      route: { gears: ['budget-max'] },
      overrides: { guardReductionBps: 2000, guardDurationCounts: 30, guardIntervalActions: 4 },
      seeds: [132],
      policies: ['skill', 'spam', 'reactive'],
      outputDir: join(workDir, 'out-g-override'),
      checkpointDir: cpDir,
      workers: 1,
    });
    const runOverride = await runMeasurement(condOverride);
    assert.equal(runOverride.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 1);
    assert.equal(runOverride.summary.tuning.usesOverrides, true);
    assert.equal(runOverride.summary.tuning.effectiveGuard.reductionBps, 2000);
    const overrideRow = runOverride.rows[0].byGear['budget-max'];
    assert.ok(overrideRow.byPolicy.skill.enemyGuardPrevented < prodRow.byPolicy.skill.enemyGuardPrevented);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});
