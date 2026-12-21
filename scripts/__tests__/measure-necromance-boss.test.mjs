import assert from 'node:assert/strict';
import { actorStats18, createNecromanceGame } from '@necromance/core-runtime';
import { getRegisteredRegion, NecromanceEquipmentRules } from '@necromance/cardinal-engine';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import {
  ARRIVAL_CONSTRUCTION_VERSION,
  DEFAULT_WORKERS,
  buildCheckpointIdentity,
  normalizeCondition,
  normalizeStandardArrival,
  planDefinitionGrowthRound,
  planDefinitionQuestRound,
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

test('stage1 measures B with the stage1 save and isolates checkpoints from the default rules', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-stage1-'));
  try {
    const checkpointDir = join(workDir, 'checkpoints');
    const raw = {
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      seeds: [132],
      policies: ['reactive'],
      outputDir: join(workDir, 'legacy'),
      checkpointDir,
    };
    assert.throws(() => normalizeCondition({ ...raw, ruleset: 'unknown' }), /ruleset must be/);
    const legacy = await runMeasurement(normalizeCondition(raw));
    const condition = normalizeCondition({ ...raw, ruleset: 'stage1', outputDir: join(workDir, 'stage1') });
    const stage1 = await runMeasurement(condition);
    const { version } = stage1.summary;
    assert.equal(version.rulesetVersion, 'NB-SUPPLY-CONTACT-1.20.0');
    assert.equal(version.campaignVersion, 'NB-CAMPAIGN-ENTRY-1.24.0');
    assert.equal(version.equipmentVersion, 'NB-EQUIPMENT-1.13.0');
    assert.equal(version.balanceVersion, 'NB-OPENING-BALANCE-1.6.0');
    assert.notEqual(version.openingRulesDigest, legacy.summary.version.openingRulesDigest);
    assert.notEqual(version.equipmentRulesDigest, legacy.summary.version.equipmentRulesDigest);
    assert.equal(stage1.summary.cells[0].reached, 1);
    assert.equal(stage1.summary.cells[0].errors, 0);

    const cache = stage1.summary.execution.checkpoints.byRouteGear['budget-max'];
    assert.notEqual(cache.cacheKey, legacy.summary.execution.checkpoints.byRouteGear['budget-max'].cacheKey);
    assert.equal(cache.hits, 0);
    assert.equal(cache.written, 1);
    const saved = JSON.parse(gunzipSync(readFileSync(join(checkpointDir, cache.cacheKey, 'seed-132.json.gz'))));
    assert.equal(saved.before.rules.rulesetVersion, version.equipmentVersion);
    assert.equal(saved.before.rules.rulesDigest, version.equipmentRulesDigest);

    const cached = await runMeasurement(condition);
    assert.equal(cached.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 1);
    assert.deepEqual(cached.summary.cells, stage1.summary.cells);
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
    assert.equal(runProd.summary.tuning.enemy.maxHp, 9472);
    assert.equal(runProd.summary.tuning.enemy.atk, 422);
    assert.equal(runProd.summary.tuning.enemy.def, 104);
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

test('normalizeCondition supports definition-region boss ENC_RTR01_BOSS under rtr-stage1 only', () => {
  const cond = normalizeCondition({
    ruleset: 'rtr-stage1',
    encounterId: 'ENC_RTR01_BOSS',
    seeds: { start: 132, count: 2 },
    outputDir: 'dist/tmp-rtr01',
  });
  assert.equal(cond.target.area, 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(cond.target.areaId, 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(cond.target.tile, 'rtr01_boss');
  assert.deepEqual(cond.route.steps.map(s => [s.area, s.rounds]), [
    ['A', 5], ['B', 5], ['C', 5], ['D', 5], ['E', 5], ['F', 5], ['G', 1],
    ['RTR_MILITARY_ROAD_ENTRANCE', 5],
  ]);
  assert.deepEqual(cond.tuning.productionBps, {
    bossHpBps: 52000,
    bossAttackBps: 12800,
    bossDefBps: 10500,
  });
  assert.equal(cond.tuning.usesOverrides, false);

  // The definition region only unlocks under the rtr-stage1 version set.
  assert.throws(() => normalizeCondition({
    ruleset: 'stage2',
    encounterId: 'ENC_RTR01_BOSS',
    seeds: [132],
    outputDir: 'dist/tmp-rtr01-stage2',
  }), /requires "ruleset": "rtr-stage1"/);

  // Rounds can be overridden by areaId, like the Fallen Capital areas.
  const condRounds1 = normalizeCondition({
    ruleset: 'rtr-stage1',
    encounterId: 'ENC_RTR01_BOSS',
    route: { rounds: { RTR_MILITARY_ROAD_ENTRANCE: 1 } },
    seeds: [132],
    outputDir: 'dist/tmp-rtr01-r1',
  });
  assert.equal(condRounds1.route.steps.at(-1).rounds, 1);
});

test('normalizeCondition supports areas 02-04 bosses under rtr-full-region and rejects them under legacy rtr rulesets', () => {
  const cond04 = normalizeCondition({
    ruleset: 'rtr-full-region',
    encounterId: 'ENC_RTR04_BOSS',
    seeds: [132],
    outputDir: 'dist/tmp-rtr04',
  });
  assert.equal(cond04.ruleset, 'rtr-full-region');
  assert.equal(cond04.target.areaId, 'RTR_SIEGE_ENGINE_HILL');
  assert.deepEqual(cond04.tuning.productionBps, {
    bossHpBps: 255000,
    bossAttackBps: 33500,
    bossDefBps: 89000,
  });
  assert.deepEqual(cond04.tuning.productionGuard, {
    reductionBps: 4000,
    durationCounts: 90,
    intervalActions: 3,
    guardWait: 24,
  });
  assert.deepEqual(cond04.route.steps.map(s => [s.area, s.rounds]), [
    ['A', 5], ['B', 5], ['C', 5], ['D', 5], ['E', 5], ['F', 5], ['G', 1],
    ['RTR_MILITARY_ROAD_ENTRANCE', 5],
    ['RTR_SUPPLY_DEPOT_RUINS', 5],
    ['RTR_RUSTED_TRAINING_GROUND', 5],
    ['RTR_SIEGE_ENGINE_HILL', 5],
  ]);

  for (const [encounterId, [bossHpBps, bossAttackBps, bossDefBps]] of [
    ['ENC_RTR02_BOSS', [227500, 30250, 73500]],
    ['ENC_RTR03_BOSS', [224000, 30550, 80000]],
  ]) {
    const condition = normalizeCondition({
      ruleset: 'rtr-full-region',
      encounterId,
      seeds: [132],
      outputDir: 'dist/tmp-rtr02-03',
    });
    assert.deepEqual(condition.tuning.productionBps, { bossHpBps, bossAttackBps, bossDefBps });
    assert.equal(condition.tuning.productionGuard, null);
  }

  for (const oldRuleset of ['rtr-stage1', 'rtr-area01-tuning']) {
    assert.throws(() => normalizeCondition({
      ruleset: oldRuleset,
      encounterId: 'ENC_RTR02_BOSS',
      seeds: [132],
      outputDir: 'dist/tmp-rtr02-old',
    }), /is not unlocked under ruleset/);
  }
});

test('runMeasurement reaches ENC_RTR01_BOSS through the Fallen Capital route', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-rtr01-'));
  try {
    const cond = normalizeCondition({
      ruleset: 'rtr-stage1',
      encounterId: 'ENC_RTR01_BOSS',
      route: { gears: ['budget-max'] },
      seeds: [132],
      policies: ['skill', 'reactive'],
      outputDir: join(workDir, 'out-rtr01'),
      checkpointDir: join(workDir, 'checkpoints'),
      workers: 1,
    });
    const run = await runMeasurement(cond);
    assert.equal(run.summary.byGear['budget-max'].reached, 1);
    assert.equal(run.summary.tuning.enemy.maxHp, 7868);
    assert.equal(run.summary.tuning.enemy.atk, 291);
    assert.equal(run.summary.tuning.enemy.def, 21);
    const row = run.rows[0].byGear['budget-max'];
    assert.equal(row.arrival.undead.length, 1);
    for (const policy of ['skill', 'reactive']) {
      const p = row.byPolicy[policy];
      assert.ok(p.outcome === 'VICTORY' || p.outcome === 'DEFEAT', `${policy} must terminate cleanly`);
      assert.equal(p.error, undefined, `${policy} must not error`);
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test('normalizeCondition validates fixed-normal-max and passive-ref gear conditions', () => {
  const condFixed = normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
    route: {
      gears: ['fixed-normal-max', 'passive-ref'],
      passiveRef: {
        archetype: 'WARDEN',
        rarity: 'RARE',
        slots: ['HEAD', 'ACCESSORY'],
        count: 2,
      },
    },
    seeds: [132],
    outputDir: 'dist/tmp-fixed',
  });
  assert.deepEqual(condFixed.route.gears, ['fixed-normal-max', 'passive-ref']);
  assert.equal(condFixed.route.passiveRef.items.length, 2);
  assert.deepEqual(condFixed.route.passiveRef.items.map(i => [i.slot, i.archetype, i.rarity, i.plusLevel, i.signaturePassive]), [
    ['HEAD', 'WARDEN', 'RARE', 7, 'ABYSS_WARD'],
    ['ACCESSORY', 'WARDEN', 'RARE', 7, 'ABYSS_WARD'],
  ]);

  const condExplicit = normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
    route: {
      gears: ['passive-ref'],
      passiveRef: {
        items: [
          { slot: 'WEAPON', archetype: 'GALE', rarity: 'RARE', plusLevel: 3 },
          { slot: 'BODY', archetype: 'AEGIS', rarity: 'EPIC', plusLevel: 'max' },
        ],
      },
    },
    seeds: [132],
    outputDir: 'dist/tmp-explicit',
  });
  assert.deepEqual(condExplicit.route.passiveRef.items.map(i => [i.slot, i.plusLevel, i.signaturePassive]), [
    ['WEAPON', 3, 'GALE_CHAIN'],
    ['BODY', 8, 'SOUL_AEGIS'],
  ]);

  // Reject COMMON rarity in passiveRef
  assert.throws(() => normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
    route: { gears: ['passive-ref'], passiveRef: { archetype: 'GALE', rarity: 'COMMON', count: 1 } },
    seeds: [132],
    outputDir: 'dist/tmp-bad-rarity',
  }), /Passive reference items require/);

  // Reject count exceeding slots
  assert.throws(() => normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
    route: { gears: ['passive-ref'], passiveRef: { archetype: 'GALE', rarity: 'RARE', slots: ['WEAPON'], count: 2 } },
    seeds: [132],
    outputDir: 'dist/tmp-bad-count',
  }), /exceeds available slots/);

  // Reject plusLevel above growth+rarity cap (GALE EARLY +1 + RARE +2 = +3)
  assert.throws(() => normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
    route: { gears: ['passive-ref'], passiveRef: { archetype: 'GALE', rarity: 'RARE', count: 1, plusLevel: 4 } },
    seeds: [132],
    outputDir: 'dist/tmp-bad-plus',
  }), /0\.\.3/);
});

test('runMeasurement evaluates fixed-normal-max and passive-ref from shared budget-max checkpoint', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-stage1-'));
  try {
    const cpDir = join(workDir, 'checkpoints');
    const cond = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: {
        gears: ['budget-max', 'fixed-normal-max', 'passive-ref'],
        passiveRef: {
          archetype: 'GALE',
          rarity: 'RARE',
          slots: ['WEAPON', 'HEAD'],
          count: 2,
          plusLevel: 'max',
        },
      },
      seeds: [132],
      policies: ['skill'],
      outputDir: join(workDir, 'out-stage1'),
      checkpointDir: cpDir,
      workers: 1,
    });
    const run = await runMeasurement(cond);
    assert.equal(run.summary.version.rulesetVersion, 'NB-SUPPLY-CONTACT-1.19.0');
    assert.equal(run.summary.version.equipmentVersion, 'NB-EQUIPMENT-1.12.0');
    assert.equal(run.summary.version.balanceVersion, 'NB-OPENING-BALANCE-1.5.0');
    assert.deepEqual(run.summary.tuning.productionBps, {
      bossHpBps: 30500,
      bossAttackBps: 10600,
      bossDefBps: 10800,
    });
    assert.equal(run.summary.tuning.enemy.maxHp, 3547);
    assert.equal(run.summary.tuning.enemy.atk, 259);
    assert.equal(run.summary.tuning.enemy.def, 13);
    const row = run.rows[0];
    const budget = row.byGear['budget-max'];
    const fixed = row.byGear['fixed-normal-max'];
    const passive = row.byGear['passive-ref'];
    assert.equal(budget.reached, true);
    assert.equal(fixed.reached, true);
    assert.equal(passive.reached, true);
    // At B boss arrival under Stage 2 shop-based budget-max: WEAPON & BODY are bought SHOP items; HEAD/ARM/ACCESSORY remain WORN +0.
    const budgetBySlot = Object.fromEntries(budget.arrival.equipped.map(i => [i.slot, i]));
    assert.equal(budgetBySlot.WEAPON.equipmentClass, 'SHOP');
    assert.equal(budgetBySlot.BODY.equipmentClass, 'SHOP');
    assert.equal(budgetBySlot.HEAD.equipmentClass, 'WORN');
    assert.equal(budgetBySlot.HEAD.plusLevel, 0);
    assert.equal(budgetBySlot.ARM.equipmentClass, 'WORN');
    assert.equal(budgetBySlot.ARM.plusLevel, 0);
    assert.equal(budgetBySlot.ACCESSORY.equipmentClass, 'WORN');
    assert.equal(budgetBySlot.ACCESSORY.plusLevel, 0);
    assert.equal(fixed.arrival.equipped.length, 5);
    for (const item of fixed.arrival.equipped) {
      assert.equal(item.archetype, 'BASTION');
      assert.equal(item.rarity, 'COMMON');
      assert.equal(item.equipmentClass, 'SHOP');
      assert.equal(item.plusLevel, 5);
      assert.equal(item.signaturePassive, null);
    }
    assert.deepEqual(fixed.arrival.activePassives, []);
    assert.deepEqual(passive.arrival.activePassives, ['GALE_CHAIN']);
    assert.ok(passive.arrival.heroStats.agi > fixed.arrival.heroStats.agi);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test('normalizeCondition supports Q2 (NBO_ENCOUNTER_SLUICE_ELITE) and Q3 (NBO_ENCOUNTER_ROAD_ELITE) with multi-leg routes and quest combat defaults', () => {
  const condQ2 = normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_SLUICE_ELITE',
    seeds: { start: 132, count: 2 },
    outputDir: 'dist/tmp-q2',
  });
  assert.equal(condQ2.target.area, 'B');
  assert.equal(condQ2.target.areaId, 'OLD_SLUICE');
  assert.equal(condQ2.target.boardVersion, 'NB-AREA-BOARD-3.0.0');
  assert.equal(condQ2.target.tile, 'sluice_elite_nest');
  assert.deepEqual(condQ2.route.steps.map(s => [s.area, s.rounds, s.questGoal]), [
    ['A', 5, 'Q1_AND_CLEAR_A'],
    ['B', 1, 'Q2_SLUICE_ELITE'],
  ]);
  assert.deepEqual(condQ2.tuning.productionBps, {
    bossHpBps: 35000,
    bossAttackBps: 16800,
    bossDefBps: 10000,
  });
  assert.deepEqual(condQ2.tuning.effectiveBps, condQ2.tuning.productionBps);

  const condQ3 = normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_ROAD_ELITE',
    route: {
      legs: [
        { area: 'A', rounds: 5 },
        { area: 'B', rounds: 2 },
        { area: 'A', rounds: 1 },
      ],
      gears: ['budget-max', 'zero'],
    },
    seeds: [132],
    outputDir: 'dist/tmp-q3',
  });
  assert.equal(condQ3.target.area, 'A');
  assert.equal(condQ3.target.areaId, 'COLLAPSED_ROAD');
  assert.equal(condQ3.target.boardVersion, 'NB-AREA-BOARD-2.0.0');
  assert.equal(condQ3.target.tile, 'road_elite_lair');
  assert.deepEqual(condQ3.route.steps.map(s => [s.area, s.rounds, s.questGoal]), [
    ['A', 5, 'Q1_AND_CLEAR_A'],
    ['B', 2, 'Q2_SLUICE_ELITE'],
    ['A', 1, 'Q3_ROAD_ELITE'],
  ]);
  assert.deepEqual(condQ3.tuning.productionBps, {
    bossHpBps: 40000,
    bossAttackBps: 14000,
    bossDefBps: 10000,
  });

  // Checkpoint keys for Q2/Q3 must be distinct from regular A/B boss keys
  const bossBKey = buildCheckpointIdentity({
    area: 'B',
    steps: [{ area: 'A', areaId: 'COLLAPSED_ROAD', rounds: 5 }, { area: 'B', areaId: 'OLD_SLUICE', rounds: 1 }],
    routeGear: 'budget-max',
    singleUndead: true,
  });
  const q2Key = buildCheckpointIdentity({
    area: 'B',
    encounterId: 'NBO_ENCOUNTER_SLUICE_ELITE',
    stepIndex: 1,
    steps: condQ2.route.steps,
    routeGear: 'budget-max',
    singleUndead: true,
  });
  assert.notEqual(bossBKey.dirName, q2Key.dirName);

  // Reject conflicting route.legs + route.rounds
  assert.throws(() => normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_ROAD_ELITE',
    route: { legs: [{ area: 'A', rounds: 5 }, { area: 'B', rounds: 1 }, { area: 'A', rounds: 1 }], rounds: { A: 5 } },
    seeds: [132],
    outputDir: 'dist/tmp-conflict',
  }), /cannot be specified together/);

  // Reject invalid leg sequence for Q3 (must be A -> B -> A)
  assert.throws(() => normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_ROAD_ELITE',
    route: { legs: [{ area: 'A', rounds: 5 }] },
    seeds: [132],
    outputDir: 'dist/tmp-bad-legs',
  }), /must follow area sequence A -> B -> A/);

  // Reject Area A < 5 rounds on Q2/Q3 (cannot unlock Area B under Guardian Gate)
  assert.throws(() => normalizeCondition({
    encounterId: 'NBO_ENCOUNTER_SLUICE_ELITE',
    route: { rounds: { A: 2, B: 1 } },
    seeds: [132],
    outputDir: 'dist/tmp-short-a',
  }), /at least 5/);
});

test('runMeasurement measures Q2 and Q3 elites across budget-max/zero and 3 policies, applies 3-axis overrides without double-scaling, and resumes Q3 from Q2 checkpoint', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-elite-'));
  try {
    const cpDir = join(workDir, 'checkpoints');
    const seeds = [132, 133];

    // 1. Measure Q2 production values (no overrides)
    const condQ2Prod = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_SLUICE_ELITE',
      route: { gears: ['budget-max', 'zero'], zeroGearMode: 'paired' },
      seeds,
      policies: ['skill', 'spam', 'reactive'],
      outputDir: join(workDir, 'out-q2-prod'),
      checkpointDir: cpDir,
      workers: 1,
    });
    const runQ2Prod = await runMeasurement(condQ2Prod);
    assert.equal(runQ2Prod.summary.arrivalConstructionVersion, ARRIVAL_CONSTRUCTION_VERSION);
    assert.equal(runQ2Prod.summary.byGear['budget-max'].reached, 2);
    assert.equal(runQ2Prod.summary.byGear.zero.reached, 2);
    assert.equal(runQ2Prod.summary.tuning.enemy.speciesId, 'NRS_SLIME');
    assert.equal(runQ2Prod.summary.tuning.enemy.rank, 'ELITE');
    assert.equal(runQ2Prod.summary.execution.checkpoints.byRouteGear['budget-max'].written, 2);

    // 2. Passing the exact productionBps as overrides must yield identical enemy stats (no double-multiplication)
    const condQ2Same = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_SLUICE_ELITE',
      route: { gears: ['budget-max'] },
      overrides: { bossHpBps: 35000, bossAttackBps: 16800, bossDefBps: 10000 },
      seeds: [132],
      policies: ['skill'],
      outputDir: join(workDir, 'out-q2-same'),
      checkpointDir: cpDir,
      workers: 1,
    });
    const runQ2Same = await runMeasurement(condQ2Same);
    assert.equal(runQ2Same.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 1);
    assert.deepEqual(runQ2Same.summary.tuning.enemy, runQ2Prod.summary.tuning.enemy);

    // 3. Overriding HP, ATK, DEF on Q2 must all take effect cleanly
    const condQ2Over = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_SLUICE_ELITE',
      route: { gears: ['budget-max'] },
      overrides: { bossHpBps: 50000, bossAttackBps: 20000, bossDefBps: 20000 },
      seeds: [132],
      policies: ['skill'],
      outputDir: join(workDir, 'out-q2-over'),
      checkpointDir: cpDir,
      workers: 1,
    });
    const runQ2Over = await runMeasurement(condQ2Over);
    assert.ok(runQ2Over.summary.tuning.enemy.maxHp > runQ2Prod.summary.tuning.enemy.maxHp);
    assert.ok(runQ2Over.summary.tuning.enemy.atk > runQ2Prod.summary.tuning.enemy.atk);
    assert.ok(runQ2Over.summary.tuning.enemy.def > runQ2Prod.summary.tuning.enemy.def);

    // 4. Measure Q3 from scratch (no checkpoints)
    const condQ3Scratch = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_ROAD_ELITE',
      route: { gears: ['budget-max', 'zero'], zeroGearMode: 'paired' },
      seeds,
      policies: ['skill', 'spam', 'reactive'],
      outputDir: join(workDir, 'out-q3-scratch'),
      useCheckpoints: false,
      workers: 1,
    });
    const runQ3Scratch = await runMeasurement(condQ3Scratch);
    assert.equal(runQ3Scratch.summary.byGear['budget-max'].reached, 2);
    assert.equal(runQ3Scratch.summary.byGear.zero.reached, 2);
    assert.equal(runQ3Scratch.summary.tuning.enemy.speciesId, 'NRS_WOLF');
    assert.equal(runQ3Scratch.summary.tuning.enemy.rank, 'ELITE');
    // Arrival XP for Q3 must exceed Q2 because Q2 battle XP (85) + Q2 completion XP (80) + A3 wolf XP (140) were gained
    assert.ok(
      runQ3Scratch.rows[0].byGear['budget-max'].arrival.cumulativeXp >
      runQ2Prod.rows[0].byGear['budget-max'].arrival.cumulativeXp,
    );

    // 5. Measure Q3 with checkpoints enabled -> must resume from Q2 checkpoint and match from-scratch exactly
    const condQ3Resumed = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_ROAD_ELITE',
      route: { gears: ['budget-max', 'zero'], zeroGearMode: 'paired' },
      seeds,
      policies: ['skill', 'spam', 'reactive'],
      outputDir: join(workDir, 'out-q3-resumed'),
      checkpointDir: cpDir,
      useCheckpoints: true,
      workers: 1,
    });
    const runQ3Resumed = await runMeasurement(condQ3Resumed);
    assert.equal(runQ3Resumed.summary.execution.checkpoints.byRouteGear['budget-max'].resumedFromPrefix, 2);
    for (let i = 0; i < seeds.length; i++) {
      assert.equal(runQ3Resumed.rows[i].byGear['budget-max'].checkpointSource, 'prefix:Q2');
      assert.deepEqual(runQ3Resumed.rows[i].byGear['budget-max'].arrival, runQ3Scratch.rows[i].byGear['budget-max'].arrival);
      assert.deepEqual(runQ3Resumed.rows[i].byGear['budget-max'].byPolicy, runQ3Scratch.rows[i].byGear['budget-max'].byPolicy);
    }

    // 6. Overriding HP, ATK, DEF on Q3 must all take effect cleanly
    const condQ3Over = normalizeCondition({
      encounterId: 'NBO_ENCOUNTER_ROAD_ELITE',
      route: { gears: ['budget-max'] },
      overrides: { bossHpBps: 50000, bossAttackBps: 20000, bossDefBps: 20000 },
      seeds: [132],
      policies: ['skill'],
      outputDir: join(workDir, 'out-q3-over'),
      checkpointDir: cpDir,
      workers: 1,
    });
    const runQ3Over = await runMeasurement(condQ3Over);
    assert.equal(runQ3Over.summary.execution.checkpoints.byRouteGear['budget-max'].hits, 1);
    assert.ok(runQ3Over.summary.tuning.enemy.maxHp > runQ3Scratch.summary.tuning.enemy.maxHp);
    assert.ok(runQ3Over.summary.tuning.enemy.atk > runQ3Scratch.summary.tuning.enemy.atk);
    assert.ok(runQ3Over.summary.tuning.enemy.def > runQ3Scratch.summary.tuning.enemy.def);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test('normalizeCondition resolves the standard-state mode for definition bosses and rejects misuse', () => {
  const cond01 = normalizeCondition({
    ruleset: 'rtr-area01-tuning',
    encounterId: 'ENC_RTR01_BOSS',
    route: { mode: 'standard', gears: ['budget-max', 'zero'] },
    seeds: [132],
    outputDir: 'dist/tmp-rtr01-standard',
  });
  assert.equal(cond01.route.mode, 'standard');
  assert.equal(cond01.route.singleUndead, false);
  assert.deepEqual(cond01.route.standard, {
    version: '1.2.0',
    level: 10,
    undeadSpecies: ['NRS_WOLF'],
    undeadLevel: 10,
    linkAllocation: { hpPoints: 5, atkPoints: 5, defPoints: 5 },
    loadout: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND'],
    gear: 'fixed-normal-max',
  });

  const cond07 = normalizeCondition({
    ruleset: 'rtr-full-region',
    encounterId: 'ENC_RTR07_BOSS',
    route: { mode: 'standard' },
    seeds: [132],
    outputDir: 'dist/tmp-rtr07-standard',
  });
  assert.equal(cond07.route.standard.level, 15);
  assert.deepEqual(cond07.route.standard.undeadSpecies, ['NRS_WOLF', 'NRS_SKELETON']);
  assert.deepEqual(cond07.route.standard.loadout, [
    'NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND', 'NRA_COUNTER_ORDER',
  ]);

  assert.throws(() => normalizeCondition({
    encounterId: 'ENC_BARRACKS_BOSS',
    route: { mode: 'standard' },
    seeds: [132],
    outputDir: 'dist/tmp-standard-bad',
  }), /only supported for definition-region bosses/);
  assert.throws(() => normalizeCondition({
    ruleset: 'rtr-full-region',
    encounterId: 'ENC_RTR02_BOSS',
    route: { mode: 'standard', gears: ['zero'], zeroGearMode: 'route' },
    seeds: [132],
    outputDir: 'dist/tmp-standard-bad-zero',
  }), /does not support route.zeroGearMode/);
  assert.throws(() => normalizeCondition({
    ruleset: 'rtr-full-region',
    encounterId: 'ENC_RTR02_BOSS',
    route: { mode: 'teleport' },
    seeds: [132],
    outputDir: 'dist/tmp-standard-bad-mode',
  }), /Unknown route.mode/);

  // Standard checkpoints must not collide with conventional route checkpoints.
  const routeKey = buildCheckpointIdentity({
    area: cond01.target.area,
    encounterId: cond01.encounterId,
    stepIndex: cond01.route.steps.length - 1,
    steps: cond01.route.steps,
    routeGear: 'budget-max',
    singleUndead: false,
  });
  const standardKey = buildCheckpointIdentity({
    area: cond01.target.area,
    encounterId: cond01.encounterId,
    stepIndex: cond01.route.steps.length - 1,
    steps: cond01.route.steps,
    routeGear: 'budget-max',
    singleUndead: false,
    arrivalMode: 'standard',
    standardState: cond01.route.standard,
  });
  assert.notEqual(routeKey.dirName, standardKey.dirName);
});

test('runMeasurement standard mode arrives with the fixed standard state', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'nb-measure-cli-rtr01-standard-'));
  try {
    const cond = normalizeCondition({
      ruleset: 'rtr-area01-tuning',
      encounterId: 'ENC_RTR01_BOSS',
      route: { mode: 'standard', gears: ['budget-max', 'zero'] },
      seeds: [132],
      policies: ['skill', 'reactive'],
      outputDir: join(workDir, 'out-rtr01-standard'),
      checkpointDir: join(workDir, 'checkpoints'),
      workers: 1,
    });
    const run = await runMeasurement(cond);
    assert.equal(run.summary.byGear['budget-max'].reached, 1);
    assert.equal(run.summary.byGear.zero.reached, 1);
    const arrival = run.rows[0].byGear['budget-max'].arrival;
    assert.equal(arrival.level, 10);
    assert.equal(arrival.xpInLevel, 0);
    assert.equal(arrival.undead.length, 1);
    assert.equal(arrival.undead[0].speciesId, 'NRS_WOLF');
    assert.equal(arrival.undead[0].level, 10);
    assert.equal(arrival.heroHpAtStart, arrival.heroStats.maxHp);
    assert.equal(arrival.equipped.length, 5);
    for (const item of arrival.equipped) {
      assert.equal(item.archetype, 'BASTION');
      assert.equal(item.rarity, 'COMMON');
      assert.equal(item.plusLevel, 5);
    }
    for (const policy of ['skill', 'reactive']) {
      const p = run.rows[0].byGear['budget-max'].byPolicy[policy];
      assert.ok(p.outcome === 'VICTORY' || p.outcome === 'DEFEAT', `${policy} must terminate cleanly`);
      assert.equal(p.error, undefined, `${policy} must not error`);
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test('definition growth routes traverse the budgeted battles and gather clues before the boss', () => {
  const { areasById } = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD');
  for (const area of Object.values(areasById)) {
    const tiles = new Map(area.tiles.map(tile => [tile.id, tile]));
    const clues = new Set();
    for (const [index, encounters] of area.growth.runs.entries()) {
      const route = planDefinitionGrowthRound(area, index + 1, index + 1 === area.growth.targetRuns);
      const battles = [];
      for (const tileId of route) {
        const tile = tiles.get(tileId);
        if (tile.grantsClue) clues.add(tile.grantsClue);
        if (tile.event?.kind === 'BATTLE') battles.push(tile.event.encounterId);
        if (tileId === area.bossTileId) assert.equal(clues.size, area.requiredClues, area.areaId);
      }
      assert.deepEqual(battles, encounters, `${area.areaId} round ${index + 1}`);
      assert.equal(route.at(-1), area.exitTileId);
    }
  }
});

test('foundry elite routes approach the request branch without backtracking from the boss route', () => {
  const region = getRegisteredRegion('NR_UNCOOLING_FOUNDRY');
  for (const encounterId of ['ENC_UF02_QUEST_ELITE', 'ENC_UF04_QUEST_ELITE', 'ENC_UF06_QUEST_ELITE']) {
    const quest = region.quests.find(entry => entry.encounter?.id === encounterId);
    const area = region.areasById[quest.areaId];
    const tiles = new Map(area.tiles.map(tile => [tile.id, tile]));
    const route = planDefinitionQuestRound(area, quest, area.growth.targetRuns);
    assert.deepEqual(route.slice(-2), [quest.entryFrom, quest.tileId], encounterId);
    assert.ok(!route.includes(area.bossTileId), encounterId);
    let previous = area.entryTileId;
    for (const tileId of route.slice(0, -1)) {
      assert.ok(tiles.get(previous).next.includes(tileId), `${encounterId}: ${previous} -> ${tileId}`);
      previous = tileId;
    }
  }
});

test('standard arrival uses the foundry level band and cumulative deployment unlocks', () => {
  const species = ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR'];
  for (const [index, level] of [17, 18, 19, 20, 21, 22, 22].entries()) {
    const condition = normalizeCondition({
      ruleset: 'NB-SUPPLY-CONTACT-1.31.0',
      encounterId: `ENC_UNCOOLING_FOUNDRY_AREA_0${index + 1}_BOSS`,
      route: { mode: 'standard' },
      seeds: [132],
      outputDir: 'dist/tmp-foundry-standard',
    });
    assert.deepEqual(condition.route.standard, {
      version: '1.2.0',
      level,
      undeadLevel: level,
      undeadSpecies: species.slice(0, index < 4 ? 2 : 3),
      linkAllocation: { hpPoints: level - 5, atkPoints: level - 5, defPoints: level - 5 },
      loadout: [
        'NRA_HERO_BREAK',
        level >= 20 ? 'NRA_FOUNDRY_AEGIS' : 'NRA_HERO_GUARD',
        level >= 17 ? 'NRA_FOUNDRY_WEDGE' : 'NRA_BIND',
        'NRA_COUNTER_ORDER',
      ],
      gear: 'fixed-normal-max',
    });
  }
});

test('standard preparation depends on the area and seed even with different walk histories and batch sizes', () => {
  const ruleset = 'NB-SUPPLY-CONTACT-1.31.0';
  const conditionFor = count => normalizeCondition({
    ruleset, encounterId: 'ENC_UNCOOLING_FOUNDRY_AREA_06_BOSS',
    route: { mode: 'standard' }, seeds: { start: 132, count }, outputDir: 'dist/tmp-foundry-standard',
  });
  const trial = conditionFor(48);
  const confirmed = conditionFor(96);
  assert.deepEqual(trial.route.standard, confirmed.route.standard);
  assert.deepEqual(trial.seeds.list, confirmed.seeds.list.slice(0, 48));
  const clean = createNecromanceGame({ seed: 132, worldId: 'STANDARD_HISTORY', rulesetVersion: ruleset });
  const walked = structuredClone(clean);
  const heroId = clean.identity.protagonistId;
  walked.identity.prngStates.combat = 3555;
  walked.progression.hero = { level: 49, xp: 33 };
  walked.progression.necromancy = { level: 45, xp: 7 };
  walked.progression.core = 'WARD';
  walked.progression.training.lessonResults.push('WALKED_LESSON');
  walked.inventory.resourcesByOwner[heroId] = { hp: 1, sp: 1 };
  walked.inventory.equipment.items.push(NecromanceEquipmentRules.buildItem({
    id: 'WALKED_GEAR', slot: 'WEAPON', archetype: 'BASTION', rarity: 'COMMON', depth: 1,
    plusLevel: 3, rulesetVersion: ruleset,
  }));
  walked.inventory.equipment.equipped.WEAPON = 'WALKED_GEAR';
  // Give the walk a roster, then alter its identity, growth and ordering.
  const walkedParty = normalizeStandardArrival(clean, trial);
  walked.actors = walkedParty.actors;
  walked.ownership = walkedParty.ownership;
  const walkedId = walked.ownership.deployedIds[0];
  walked.actors.undeadById[walkedId].growth = { level: 2, xp: 80 };
  walked.actors.undeadById[walkedId].policy = 'GUARD';
  walked.actors.undeadById[walkedId].dispersedExpeditionId = 'WALKED_EXPEDITION';
  walked.ownership.deployedIds.reverse();

  const a = normalizeStandardArrival(clean, trial);
  const b = normalizeStandardArrival(walked, confirmed);
  assert.deepEqual(a.actors, b.actors);
  assert.deepEqual(a.ownership, b.ownership);
  assert.deepEqual(a.progression, b.progression);
  assert.deepEqual(a.inventory.resourcesByOwner, b.inventory.resourcesByOwner);
  assert.deepEqual(a.inventory.equipment, b.inventory.equipment);
  assert.equal(a.identity.prngStates.combat, b.identity.prngStates.combat);
  for (const id of [heroId, ...a.ownership.deployedIds]) {
    assert.deepEqual(actorStats18(a, id), actorStats18(b, id));
  }
  const baseMax = NecromanceEquipmentRules.maxPlusFor({ archetype: 'BASTION', rarity: 'COMMON' }, ruleset);
  assert.ok(b.inventory.equipment.items.every(item => item.plusLevel === baseMax + 1));
});

test('funeral procession and depth boss use the capped four-member standard party', () => {
  const ids = Array.from({ length: 7 }, (_, i) => `ENC_STOPPED_FUNERAL_PROCESSION_AREA_0${i + 1}_BOSS`);
  for (const [i, encounterId] of [...ids, 'ENC_FP_DEPTH_1_GATEKEEPER'].entries()) {
    const args = { encounterId, seeds: [132], route: { mode: 'standard' }, outputDir: 'dist/tmp-funeral-standard' };
    const condition = normalizeCondition({ ...args, ruleset: 'NB-SUPPLY-CONTACT-1.40.0' });
    const party = condition.route.standard;
    assert.equal(party.level, Math.min(24 + i, 29));
    assert.deepEqual(party.undeadSpecies, ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR']);
    assert.deepEqual(party.loadout, ['NRA_HERO_BREAK', 'NRA_FOUNDRY_AEGIS',
      i < 3 ? 'NRA_FOUNDRY_WEDGE' : 'NRA_EMBER_WEDGE', 'NRA_FUNERAL_ORDER']);
    assert.equal(condition.route.steps.at(-8 - Math.min(i, 6)).area, 'UNCOOLING_FOUNDRY_AREA_01');
    assert.throws(() => normalizeCondition({ ...args, ruleset: 'NB-SUPPLY-CONTACT-1.38.0' }));
  }
});

test('1.56 standard job and demon assumptions apply to the cloned party only', () => {
  const ruleset = 'NB-SUPPLY-CONTACT-1.56.0';
  const job = { id: 'BREAKER_KNIGHT', stars: 6, demon: true };
  const raw = { ruleset, encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS', route: { mode: 'standard' },
    seeds: [132], outputDir: 'dist/tmp-standard-job', overrides: { job } };
  const condition = normalizeCondition(raw);
  const initial = createNecromanceGame({ rulesetVersion: condition.version.equipmentVersion, worldId: 'JOB_TEST', seed: 132 });
  const normalized = normalizeStandardArrival(initial, condition);
  assert.deepEqual(condition.route.standard.job, job);
  assert.equal(normalized.progression.jobs.points.BREAKER_KNIGHT, 96);
  assert.equal(normalized.progression.formLearning.scope, 'AUDIT_NOT_STORY_PROGRESS');
  assert.equal(initial.progression.jobs, undefined);
  for (const bad of [{ id: 'MAGE' }, { stars: 8 }, { demon: 1 }]) {
    assert.throws(() => normalizeCondition({ ...raw, overrides: { job: { ...job, ...bad } } }), /overrides.job/);
  }
});
