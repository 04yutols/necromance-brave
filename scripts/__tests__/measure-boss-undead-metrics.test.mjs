import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { NecromanceRules } from '../../packages/cardinal-engine/dist/index.js';
import { createNecromanceGame } from '../../packages/core-runtime/dist/index.js';
import {
  buildCheckpointIdentity,
  buildConditionReuseKey,
  buildSeedReuseKey,
  matchResultReuseIdentity,
  normalizeCondition,
  normalizeStandardArrival,
  runMeasurement,
} from '../measure-necromance-boss.mjs';

test('overrides.undeadSpecies replaces standard party species, preserves unset behavior, and rejects invalid inputs', () => {
  const validSpeciesIds = new Set(NecromanceRules.snapshot().species.map(s => s.id));
  assert.ok(validSpeciesIds.has('NRS_WISP'));
  assert.ok(validSpeciesIds.has('NRS_SLIME'));
  assert.ok(validSpeciesIds.has('NRS_SHELL'));

  // 1. Default (unset) and explicit null keep canonical behavior identically
  const baseRaw = {
    ruleset: 'NB-SUPPLY-CONTACT-1.56.0',
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    seeds: [132],
    policies: ['skill'],
    outputDir: 'dist/tmp-undead-default',
  };
  const baseCond = normalizeCondition(baseRaw);
  const nullCond = normalizeCondition({ ...baseRaw, overrides: { undeadSpecies: null } });
  assert.deepEqual(baseCond.route.standard.undeadSpecies, ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR']);
  assert.equal('undeadSpecies' in baseCond.tuning.overrides, false);
  assert.equal(baseCond.tuning.usesOverrides, false);
  assert.deepEqual(nullCond.route.standard, baseCond.route.standard);
  assert.equal('undeadSpecies' in nullCond.tuning.overrides, false);
  assert.equal(nullCond.tuning.usesOverrides, false);

  // 2. Valid 3-slot override (including distinct and duplicate ecological species)
  const customSpecies = ['NRS_WISP', 'NRS_SLIME', 'NRS_SHELL'];
  const customCond = normalizeCondition({
    ...baseRaw,
    overrides: { undeadSpecies: customSpecies },
  });
  assert.deepEqual(customCond.route.standard.undeadSpecies, customSpecies);
  assert.deepEqual(customCond.tuning.overrides.undeadSpecies, customSpecies);
  assert.equal(customCond.tuning.usesOverrides, true);

  // normalizeStandardArrival deploys the overridden species with matching tactics
  const initial = createNecromanceGame({
    seed: 132,
    worldId: 'UNDEAD_OVERRIDE_TEST',
    rulesetVersion: customCond.version.equipmentVersion,
  });
  const normalized = normalizeStandardArrival(initial, customCond);
  assert.deepEqual(
    normalized.ownership.deployedIds.map(id => normalized.actors.undeadById[id].origin.speciesId),
    customSpecies,
  );
  const abilityBySpecies = new Map(NecromanceRules.snapshot().species.map(s => [s.id, s.abilityId]));
  for (const id of normalized.ownership.deployedIds) {
    const u = normalized.actors.undeadById[id];
    const expectedAbility = abilityBySpecies.get(u.origin.speciesId);
    assert.equal(u.tactics[0]?.abilityId, expectedAbility);
  }

  // Duplicate species across slots remain valid and get distinct individualIds
  const dupSpecies = ['NRS_WISP', 'NRS_WISP', 'NRS_WISP'];
  const dupCond = normalizeCondition({
    ...baseRaw,
    overrides: { undeadSpecies: dupSpecies },
  });
  const dupNormalized = normalizeStandardArrival(initial, dupCond);
  assert.equal(new Set(dupNormalized.ownership.deployedIds).size, 3);
  assert.deepEqual(
    dupNormalized.ownership.deployedIds.map(id => dupNormalized.actors.undeadById[id].origin.speciesId),
    dupSpecies,
  );

  // 3. Valid 1-slot override on Area 01 RTR boss
  const rtr1Cond = normalizeCondition({
    ruleset: 'rtr-area01-tuning',
    encounterId: 'ENC_RTR01_BOSS',
    route: { mode: 'standard' },
    overrides: { undeadSpecies: ['NRS_WISP'] },
    seeds: [132],
    outputDir: 'dist/tmp-rtr01-undead',
  });
  assert.deepEqual(rtr1Cond.route.standard.undeadSpecies, ['NRS_WISP']);

  // 4. Error: non-standard route (default route mode or explicit mode: "route")
  assert.throws(
    () => normalizeCondition({
      ruleset: 'rtr-area01-tuning',
      encounterId: 'ENC_RTR01_BOSS',
      route: { gears: ['budget-max'] },
      overrides: { undeadSpecies: ['NRS_WISP'] },
      seeds: [132],
      outputDir: 'dist/tmp-nonstandard-1',
    }),
    /overrides\.undeadSpecies requires route\.mode "standard"/,
  );
  assert.throws(
    () => normalizeCondition({
      ruleset: 'stage2',
      encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS',
      route: { mode: 'route', gears: ['budget-max'] },
      overrides: { undeadSpecies: ['NRS_WOLF'] },
      seeds: [132],
      outputDir: 'dist/tmp-nonstandard-2',
    }),
    /overrides\.undeadSpecies requires route\.mode "standard"/,
  );

  // 5. Error: invalid species IDs (unknown, boss-only species not in snapshot().species, non-string)
  for (const badList of [
    ['NRS_FAKE', 'NRS_SKELETON', 'NRS_ARMOR'],
    ['NRS_WOLF', 'NRS_WELL_LORD', 'NRS_ARMOR'],
    ['NRS_WOLF', '', 'NRS_ARMOR'],
    ['NRS_WOLF', 123, 'NRS_ARMOR'],
  ]) {
    assert.throws(
      () => normalizeCondition({ ...baseRaw, overrides: { undeadSpecies: badList } }),
      /Invalid species ID/,
    );
  }

  // 6. Error: non-array value
  for (const badValue of ['NRS_WOLF', { 0: 'NRS_WOLF' }, 42]) {
    assert.throws(
      () => normalizeCondition({ ...baseRaw, overrides: { undeadSpecies: badValue } }),
      /overrides\.undeadSpecies must be an array/,
    );
  }

  // 7. Error: length mismatch against standard party slot count
  assert.throws(
    () => normalizeCondition({ ...baseRaw, overrides: { undeadSpecies: ['NRS_WISP', 'NRS_SLIME'] } }),
    /overrides\.undeadSpecies length \(2\) must match standard party slot count \(3\)/,
  );
  assert.throws(
    () => normalizeCondition({
      ...baseRaw,
      overrides: { undeadSpecies: ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR', 'NRS_SHELL'] },
    }),
    /overrides\.undeadSpecies length \(4\) must match standard party slot count \(3\)/,
  );
  assert.throws(
    () => normalizeCondition({
      ruleset: 'rtr-area01-tuning',
      encounterId: 'ENC_RTR01_BOSS',
      route: { mode: 'standard' },
      overrides: { undeadSpecies: [] },
      seeds: [132],
      outputDir: 'dist/tmp-rtr01-empty',
    }),
    /overrides\.undeadSpecies length \(0\) must match standard party slot count \(1\)/,
  );
});

test('overrides.undeadSpecies produces distinct result reuse keys and checkpoint identities', () => {
  const mkCond = undeadSpecies => normalizeCondition({
    ruleset: 'NB-SUPPLY-CONTACT-1.56.0',
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    ...(undeadSpecies ? { overrides: { undeadSpecies } } : {}),
    seeds: [132],
    policies: ['skill'],
    outputDir: 'dist/tmp-undead-keys',
  });

  const baseCond = mkCond(null);
  const altCond = mkCond(['NRS_WISP', 'NRS_SLIME', 'NRS_SHELL']);
  const reorderedCond = mkCond(['NRS_ARMOR', 'NRS_SKELETON', 'NRS_WOLF']);

  // Result reuse keys (condition-level and per-seed) must differ across species builds
  const baseCondKey = buildConditionReuseKey(baseCond);
  const altCondKey = buildConditionReuseKey(altCond);
  const reorderedCondKey = buildConditionReuseKey(reorderedCond);
  assert.notEqual(baseCondKey.hash, altCondKey.hash);
  assert.notEqual(baseCondKey.hash, reorderedCondKey.hash);
  assert.notEqual(altCondKey.hash, reorderedCondKey.hash);

  const baseSeedKey = buildSeedReuseKey(baseCond, 132);
  const altSeedKey = buildSeedReuseKey(altCond, 132);
  assert.notEqual(baseSeedKey.hash, altSeedKey.hash);
  const cmp = matchResultReuseIdentity(baseSeedKey.identity, altSeedKey.identity);
  assert.equal(cmp.match, false);
  assert.deepEqual(cmp.mismatches, ['arrival']);

  // Checkpoint identities must also differ across species builds
  const cpFor = cond => buildCheckpointIdentity({
    area: cond.target.area,
    encounterId: cond.encounterId,
    stepIndex: cond.route.steps.length - 1,
    steps: cond.route.steps,
    routeGear: 'budget-max',
    singleUndead: cond.route.singleUndead,
    bindings: cond.version,
    arrivalMode: 'standard',
    standardState: cond.route.standard,
  });
  const baseCp = cpFor(baseCond);
  const altCp = cpFor(altCond);
  const reorderedCp = cpFor(reorderedCond);
  assert.notEqual(baseCp.hash, altCp.hash);
  assert.notEqual(baseCp.dirName, altCp.dirName);
  assert.notEqual(baseCp.hash, reorderedCp.hash);
});

test('runMeasurement reflects overrides.undeadSpecies and emits new byPolicy metrics in seeds.jsonl', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-measure-undead-metrics-'));
  try {
    // 1. Standard-mode direct boss run with overridden undeadSpecies (1 seed, fast)
    const out1 = join(tmp, 'custom-party');
    const customSpecies = ['NRS_WISP', 'NRS_SLIME', 'NRS_SHELL'];
    const run1 = await runMeasurement(normalizeCondition({
      ruleset: 'NB-SUPPLY-CONTACT-1.56.0',
      encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
      route: { mode: 'standard', gears: ['budget-max'] },
      overrides: { undeadSpecies: customSpecies },
      seeds: [132],
      policies: ['skill', 'reactive'],
      workers: 1,
    }, { outputDir: out1, noCheckpoint: true }));

    assert.deepEqual(run1.summary.route.standard.undeadSpecies, customSpecies);
    assert.deepEqual(run1.summary.tuning.overrides.undeadSpecies, customSpecies);
    assert.equal(run1.summary.tuning.usesOverrides, true);

    const lines1 = readFileSync(join(out1, 'seeds.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
    assert.equal(lines1.length, 1);
    const gear1 = lines1[0].byGear['budget-max'];
    assert.equal(gear1.reached, true);
    assert.deepEqual(gear1.arrival.undead.map(u => u.speciesId), customSpecies);

    for (const policy of ['skill', 'reactive']) {
      const trial = gear1.byPolicy[policy];
      assert.ok(trial.outcome === 'VICTORY' || trial.outcome === 'DEFEAT' || trial.outcome === 'ABORT');
      assert.equal(trial.error, undefined);
      assert.ok(Number.isInteger(trial.expiredDirectives) && trial.expiredDirectives >= 0);
      assert.ok(Number.isInteger(trial.orderUses) && trial.orderUses >= 0);
      assert.ok(Number.isInteger(trial.heroSpEnd) && trial.heroSpEnd >= 0);
      assert.equal(typeof trial.frenzyActivated, 'boolean');
      // Existing fields remain intact
      assert.ok(Number.isInteger(trial.ctb) && trial.ctb >= 0);
      assert.ok(Number.isInteger(trial.heroTurns) && trial.heroTurns >= 0);
      assert.ok(Number.isInteger(trial.sp) && trial.sp >= 0);
    }

    // 2. Verify frenzyActivated reflects both false (non-frenzy) and true (forced early frenzy)
    const outNoFrenzy = join(tmp, 'no-frenzy');
    const runNoFrenzy = await runMeasurement(normalizeCondition({
      ruleset: 'NB-SUPPLY-CONTACT-1.56.0',
      encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
      route: { mode: 'standard', gears: ['budget-max'] },
      overrides: { frenzyTriggerHeroTurns: 300 },
      seeds: [132],
      policies: ['skill'],
      workers: 1,
    }, { outputDir: outNoFrenzy, noCheckpoint: true }));
    const noFrenzyTrial = runNoFrenzy.rows[0].byGear['budget-max'].byPolicy.skill;
    assert.equal(noFrenzyTrial.frenzyActivated, false);
    assert.equal('frenzyMaxStage' in noFrenzyTrial, false);

    const outFrenzy = join(tmp, 'with-frenzy');
    const runFrenzy = await runMeasurement(normalizeCondition({
      ruleset: 'NB-SUPPLY-CONTACT-1.56.0',
      encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
      route: { mode: 'standard', gears: ['budget-max'] },
      overrides: { frenzyTriggerHeroTurns: 1 },
      seeds: [132],
      policies: ['skill'],
      workers: 1,
    }, { outputDir: outFrenzy, noCheckpoint: true }));
    const frenzyTrial = runFrenzy.rows[0].byGear['budget-max'].byPolicy.skill;
    assert.equal(frenzyTrial.frenzyActivated, true);
    assert.ok(frenzyTrial.frenzyMaxStage > 0 || frenzyTrial.frenzyActivatedAtHeroTurn != null);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
