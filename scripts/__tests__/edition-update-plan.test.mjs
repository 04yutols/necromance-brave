import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  buildUnifiedUpdatePlan,
  formatEditionsManifest,
  parseEditionsManifest,
  verifyStagedUpdatePlan,
} from '../lib/edition-update-plan.mjs';
import { mergeConditionShards, normalizeBatchSpec } from '../lib/measure-boss-batch.mjs';
import { main as batchMain } from '../measure-necromance-boss-batch.mjs';
import { normalizeCondition } from '../measure-necromance-boss.mjs';

const REGION_CLI = resolve('scripts/create-necromance-region.mjs');
const DEPTH_CLI = resolve('scripts/create-necromance-depth.mjs');
const EDITIONS_REL = 'packages/cardinal-engine/src/execution/regions/editions.json';

function makeEngineScratch(t, cutoffSupplyVersion) {
  const scratch = mkdtempSync(join(tmpdir(), 'nb-plan-accept-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  mkdirSync(join(scratch, 'packages/cardinal-engine'), { recursive: true });
  cpSync(
    resolve('packages/cardinal-engine/src'),
    join(scratch, 'packages/cardinal-engine/src'),
    {
      recursive: true,
      // A parallel test may hold the region CLI lock in the real tree while
      // this scratch copy is made; the lock is runtime state, not source.
      filter: source => basename(source) !== '.region-cli-lock',
    },
  );
  cpSync(resolve('tsconfig.base.json'), join(scratch, 'tsconfig.base.json'));
  cpSync(
    resolve('packages/cardinal-engine/tsconfig.json'),
    join(scratch, 'packages/cardinal-engine/tsconfig.json'),
  );

  const editionsAbs = join(scratch, EDITIONS_REL);
  if (cutoffSupplyVersion) {
    const manifest = parseEditionsManifest(readFileSync(editionsAbs, 'utf8'));
    const cutoffIndex = manifest.editions.findIndex(e => e.versions.supply === cutoffSupplyVersion);
    assert.notEqual(cutoffIndex, -1, `cutoff version ${cutoffSupplyVersion} not found`);
    const trimmed = manifest.editions.slice(0, cutoffIndex + 1);
    writeFileSync(editionsAbs, formatEditionsManifest(cutoffSupplyVersion, trimmed));
  }

  return {
    root: scratch,
    editionsAbs,
    readEditions: () => readFileSync(editionsAbs, 'utf8'),
    runRegion: args => spawnSync(process.execPath, [REGION_CLI, ...args], {
      encoding: 'utf8',
      env: { ...process.env, NB_REGION_CLI_ROOT: scratch },
    }),
    runDepth: args => spawnSync(process.execPath, [DEPTH_CLI, ...args], {
      encoding: 'utf8',
      env: { ...process.env, NB_DEPTH_CLI_ROOT: scratch },
    }),
  };
}

test('(a) region CLI creates one unified update plan (areas + quests + equipment + balance + latest) and is idempotent on re-run', t => {
  // Roll back scratch editions to right before NR_BOTTOM_COURT (1.48.0)
  const env = makeEngineScratch(t, 'NB-SUPPLY-CONTACT-1.48.0');
  const planPath = join(env.root, 'region-plan.json');

  const first = env.runRegion(['version', '--id', 'bottom-court', '--plan-out', planPath, '--write']);
  assert.equal(first.status, 0, first.stderr || first.stdout);
  assert.match(first.stdout, /WRITE/);
  assert.match(first.stdout, /latest: NB-SUPPLY-CONTACT-1\.48\.0 -> NB-SUPPLY-CONTACT-1\.49\.0/);

  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  assert.equal(plan.schemaVersion, '1.0.0');
  assert.equal(plan.kind, 'region-version');
  assert.equal(plan.noop, false);
  assert.equal(plan.counts.editionsAdded, 1);
  assert.equal(plan.counts.areasAdded, 7);
  assert.equal(plan.counts.questsAdded, 6);
  assert.equal(plan.counts.measurementTargets, 11); // 7 area bosses + 1 depth boss + 3 elite quests
  assert.deepEqual(plan.latest, {
    before: 'NB-SUPPLY-CONTACT-1.48.0',
    after: 'NB-SUPPLY-CONTACT-1.49.0',
  });
  assert.deepEqual(plan.targetVersions, {
    supply: 'NB-SUPPLY-CONTACT-1.49.0',
    campaign: 'NB-CAMPAIGN-ENTRY-1.53.0',
    equipment: 'NB-EQUIPMENT-1.42.0',
    balance: 'NB-OPENING-BALANCE-1.32.0',
  });
  assert.ok(plan.publishTargets.equipmentSets.some(e => e.depth === 2 && e.equipmentSet === 'NRE_DEPTH_2'));

  const afterFirst = env.readEditions();
  const parsedFirst = parseEditionsManifest(afterFirst);
  assert.equal(parsedFirst.latest, 'NB-SUPPLY-CONTACT-1.49.0');
  const appended = parsedFirst.editions.at(-1);
  assert.equal(appended.regionId, 'NR_BOTTOM_COURT');
  assert.equal(appended.areaIds.length, 7);
  assert.equal(appended.questIds.length, 6);

  // Re-run the exact same registration -> idempotent (zero diff, noop: true)
  const secondPlanPath = join(env.root, 'region-plan-2.json');
  const second = env.runRegion(['version', '--id', 'bottom-court', '--plan-out', secondPlanPath, '--write']);
  assert.equal(second.status, 0, second.stderr || second.stdout);
  assert.match(second.stdout, /no changes/);
  assert.equal(env.readEditions(), afterFirst);

  const secondPlan = JSON.parse(readFileSync(secondPlanPath, 'utf8'));
  assert.equal(secondPlan.noop, true);
  assert.equal(secondPlan.counts.editionsAdded, 0);
  assert.equal(secondPlan.latest.before, 'NB-SUPPLY-CONTACT-1.49.0');
  assert.equal(secondPlan.latest.after, 'NB-SUPPLY-CONTACT-1.49.0');
});

test('(a) depth CLI bulk registration publishes depthGrowth + all regions areas/quests + latest atomically and is idempotent on re-run', t => {
  // Roll back scratch editions to end of Depth 1 (1.41.0, before Depth 2 growth and 4 regions)
  const env = makeEngineScratch(t, 'NB-SUPPLY-CONTACT-1.41.0');
  const planPath = join(env.root, 'depth2-plan.json');

  const first = env.runDepth(['version', '--depth', '2', '--plan-out', planPath, '--write']);
  assert.equal(first.status, 0, first.stderr || first.stdout);
  assert.match(first.stdout, /WRITE/);

  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  assert.equal(plan.kind, 'depth-version');
  assert.equal(plan.noop, false);
  assert.equal(plan.counts.editionsAdded, 5); // depthGrowth + 4 regions (areas + quests each)
  assert.equal(plan.counts.areasAdded, 28);
  assert.equal(plan.counts.questsAdded, 24);
  assert.equal(plan.latest.before, 'NB-SUPPLY-CONTACT-1.41.0');
  assert.equal(plan.latest.after, 'NB-SUPPLY-CONTACT-1.46.0');
  assert.equal(plan.targetVersions.supply, 'NB-SUPPLY-CONTACT-1.46.0');
  assert.equal(plan.targetVersions.equipment, 'NB-EQUIPMENT-1.39.0');
  assert.equal(plan.targetVersions.balance, 'NB-OPENING-BALANCE-1.29.0');
  assert.equal(plan.publishTargets.depthGrowth.equipmentSet, 'NRE_DEPTH_2');

  const afterFirst = env.readEditions();
  const parsedFirst = parseEditionsManifest(afterFirst);
  assert.equal(parsedFirst.latest, 'NB-SUPPLY-CONTACT-1.46.0');
  const addedEditions = parsedFirst.editions.slice(-5);
  assert.equal(addedEditions[0].depthGrowth.depth, 2);
  for (const regEd of addedEditions.slice(1)) {
    assert.equal(regEd.areaIds.length, 7);
    assert.equal(regEd.questIds.length, 6);
  }

  // Re-run the exact same depth registration -> idempotent (zero diff)
  const second = env.runDepth(['version', '--depth', '2', '--write']);
  assert.equal(second.status, 0, second.stderr || second.stdout);
  assert.match(second.stdout, /no changes/);
  assert.equal(env.readEditions(), afterFirst);
});

test('(b) quest omission or mismatch stops before writing and leaves editions.json and latest untouched', t => {
  // 1. Region CLI: unregistered quest file on disk (quest omission)
  const regionEnv = makeEngineScratch(t, 'NB-SUPPLY-CONTACT-1.48.0');
  const regionBefore = regionEnv.readEditions();
  const orphanQuestPath = join(
    regionEnv.root,
    'packages/cardinal-engine/src/execution/regions/bottom-court/quests/q99-bc01-omitted.json',
  );
  writeFileSync(orphanQuestPath, JSON.stringify({
    id: 'NBQ_BC99_OMITTED',
    areaId: 'BOTTOM_COURT_AREA_01',
    kind: 'SIDEPATH',
  }, null, 2) + '\n');

  const regionFailed = regionEnv.runRegion(['version', '--id', 'bottom-court', '--write']);
  assert.notEqual(regionFailed.status, 0);
  assert.match(regionFailed.stderr, /Unregistered quest file/);
  assert.equal(regionEnv.readEditions(), regionBefore);

  // 2. Region CLI: explicitly requesting a nonexistent quest ID
  rmSync(orphanQuestPath);
  const badQuest = regionEnv.runRegion(['version', '--id', 'bottom-court', '--quest-ids', 'NBQ_DOES_NOT_EXIST', '--write']);
  assert.notEqual(badQuest.status, 0);
  assert.equal(regionEnv.readEditions(), regionBefore);

  // 3. Depth CLI bulk registration: quest omission in the 4th region leaves ALL 4 regions and growth unwritten
  const depthEnv = makeEngineScratch(t, 'NB-SUPPLY-CONTACT-1.41.0');
  const depthBefore = depthEnv.readEditions();
  const fourthRegionOrphan = join(
    depthEnv.root,
    'packages/cardinal-engine/src/execution/regions/bottom-court/quests/q99-bc01-omitted.json',
  );
  writeFileSync(fourthRegionOrphan, JSON.stringify({
    id: 'NBQ_BC99_OMITTED',
    areaId: 'BOTTOM_COURT_AREA_01',
    kind: 'SIDEPATH',
  }, null, 2) + '\n');

  const depthFailed = depthEnv.runDepth(['version', '--depth', '2', '--write']);
  assert.notEqual(depthFailed.status, 0);
  assert.match(depthFailed.stderr, /Unregistered quest file/);
  assert.equal(depthEnv.readEditions(), depthBefore);
  assert.equal(parseEditionsManifest(depthEnv.readEditions()).latest, 'NB-SUPPLY-CONTACT-1.41.0');
});

test('(b) verifyStagedUpdatePlan rejects latest mismatch and legacy digest drift before commit', async () => {
  const engine = await import('../../packages/cardinal-engine/dist/index.js');
  const dummyPlan = {
    kind: 'region-version',
    baseVersions: {
      supply: engine.NECROMANCE_LATEST_EXECUTION_VERSION,
      campaign: 'NB-CAMPAIGN-ENTRY-1.58.0',
      equipment: 'NB-EQUIPMENT-1.47.0',
      balance: 'NB-OPENING-BALANCE-1.37.0',
    },
    targetVersions: {
      supply: engine.NECROMANCE_LATEST_EXECUTION_VERSION,
      campaign: 'NB-CAMPAIGN-ENTRY-1.58.0',
      equipment: 'NB-EQUIPMENT-1.47.0',
      balance: 'NB-OPENING-BALANCE-1.37.0',
    },
    latest: {
      before: engine.NECROMANCE_LATEST_EXECUTION_VERSION,
      after: 'NB-SUPPLY-CONTACT-1.125.0',
    },
    editions: [],
    publishTargets: { equipmentSets: [], measurementTargets: [] },
    counts: { areasAdded: 0, questsAdded: 0 },
  };

  // Mismatched latest pointer in candidate
  assert.throws(
    () => verifyStagedUpdatePlan({ baseline: engine, candidate: engine, plan: dummyPlan }),
    /NECROMANCE_LATEST_EXECUTION_VERSION/,
  );

  // Legacy rulesDigest drift in candidate
  const tamperedCandidate = {
    ...engine,
    NecromanceExecutionRules: {
      binding: version => ({
        ...engine.NecromanceExecutionRules.binding(version),
        rulesDigest: version === 'NB-SUPPLY-CONTACT-1.27.0'
          ? '0'.repeat(64)
          : engine.NecromanceExecutionRules.binding(version).rulesDigest,
      }),
    },
  };
  assert.throws(
    () => verifyStagedUpdatePlan({
      baseline: engine,
      candidate: tamperedCandidate,
      plan: { ...dummyPlan, latest: { before: engine.NECROMANCE_LATEST_EXECUTION_VERSION, after: engine.NECROMANCE_LATEST_EXECUTION_VERSION } },
    }),
    /existing rulesDigest changed for NB-SUPPLY-CONTACT-1\.27\.0/,
  );
});

test('(c) old save version IDs remain resolvable with unchanged visibility alongside latest pointer', async () => {
  const engine = await import('../../packages/cardinal-engine/dist/index.js');
  const { createNecromanceGame } = await import('../../packages/core-runtime/dist/index.js');

  const manifest = parseEditionsManifest(readFileSync(resolve(EDITIONS_REL), 'utf8'));
  assert.equal(manifest.latest, engine.NECROMANCE_LATEST_EXECUTION_VERSION);
  assert.equal(engine.NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.128.0');

  const legacyVersions = [
    'NB-ACQUISITION-1.0.0',
    'NB-OPENING-1.0.0',
    'NB-NARRATIVE-1.0.0',
    'NB-SUPPLY-CONTACT-1.0.0',
    'NB-SUPPLY-CONTACT-1.27.0',
    'NB-SUPPLY-CONTACT-1.38.0',
    'NB-SUPPLY-CONTACT-1.41.0',
    'NB-SUPPLY-CONTACT-1.48.0',
    'NB-SUPPLY-CONTACT-1.50.0',
    'NB-SUPPLY-CONTACT-1.54.0',
    'NB-SUPPLY-CONTACT-1.61.0',
    'NB-SUPPLY-CONTACT-1.69.0',
    'NB-CAMPAIGN-ENTRY-1.45.0',
    'NB-EQUIPMENT-1.34.0',
  ];

  for (const version of legacyVersions) {
    assert.ok(
      Object.hasOwn(engine.NECROMANCE_EXECUTION_REGISTRY, version),
      `legacy version missing from registry: ${version}`,
    );
    const binding = engine.NecromanceExecutionRules.binding(version);
    assert.equal(binding.rulesetVersion, version);
    assert.match(binding.rulesDigest, /^[a-f0-9]{64}$/);
  }

  // Depth 1 edition (1.41.0) must not leak Depth 2 areas or quests
  assert.equal(engine.isDefinitionAreaEnabledForVersion('BOTTOMLESS_WELL_TOWN_AREA_01', 'NB-SUPPLY-CONTACT-1.41.0'), false);
  assert.equal(engine.isDefinitionQuestEnabledForVersion('NBQ_BC01_SIDEPATH_1', 'NB-SUPPLY-CONTACT-1.49.0'), false);
  assert.equal(engine.isDefinitionQuestEnabledForVersion('NBQ_BC01_SIDEPATH_1', 'NB-SUPPLY-CONTACT-1.50.0'), true);

  // Old playable saves can still be instantiated and resolved cleanly
  for (const playableVersion of ['NB-SUPPLY-CONTACT-1.27.0', 'NB-SUPPLY-CONTACT-1.41.0', 'NB-SUPPLY-CONTACT-1.50.0', 'NB-SUPPLY-CONTACT-1.54.0', 'NB-SUPPLY-CONTACT-1.61.0']) {
    const save = createNecromanceGame({
      worldId: 'LEGACY_SAVE_CHECK',
      seed: 1,
      rulesetVersion: playableVersion,
    });
    assert.equal(save.rules.rulesetVersion, playableVersion);
    assert.equal(save.rules.rulesDigest, engine.NecromanceExecutionRules.binding(playableVersion).rulesDigest);
  }
});

test('measurement and batch planning pin plan version IDs and never re-resolve latest', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'nb-plan-measure-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));

  // Pin an older non-latest edition (1.50.0 with a newer latest edition)
  const pinnedVersions = {
    supply: 'NB-SUPPLY-CONTACT-1.50.0',
    campaign: 'NB-CAMPAIGN-ENTRY-1.54.0',
    equipment: 'NB-EQUIPMENT-1.43.0',
    balance: 'NB-OPENING-BALANCE-1.33.0',
  };
  const updatePlanPath = join(temp, 'update-plan.json');
  const updatePlan = {
    schemaVersion: '1.0.0',
    kind: 'region-version',
    targetVersions: pinnedVersions,
    publishTargets: {
      measurementTargets: [
        {
          id: 'bc-depth-2',
          regionId: 'NR_BOTTOM_COURT',
          areaId: 'BOTTOM_COURT_AREA_07',
          encounterId: 'ENC_BC_DEPTH_2_JUDGE',
          kind: 'depth-boss',
          bandPreset: 'depth',
        },
      ],
    },
  };
  writeFileSync(updatePlanPath, JSON.stringify(updatePlan, null, 2) + '\n');

  // 1. depth CLI measure --plan uses plan's 1.50.0, NOT latest
  const measureRes = spawnSync(
    process.execPath,
    [DEPTH_CLI, 'measure', '--depth', '2', '--plan', updatePlanPath, '--json'],
    { encoding: 'utf8' },
  );
  assert.equal(measureRes.status, 0, measureRes.stderr || measureRes.stdout);
  const depthBatch = JSON.parse(measureRes.stdout);
  assert.equal(depthBatch.defaults.ruleset, 'NB-SUPPLY-CONTACT-1.50.0');
  assert.deepEqual(depthBatch.defaults.planVersions, pinnedVersions);

  // 2. batch CLI plan --update-plan pins planVersions and ruleset across all targets
  const batchPlanOut = join(temp, 'batch-plan.json');
  await batchMain(['plan', '--update-plan', updatePlanPath, '--out-plan', batchPlanOut]);
  const batchPlan = JSON.parse(readFileSync(batchPlanOut, 'utf8'));
  assert.deepEqual(batchPlan.spec.planVersions, pinnedVersions);
  assert.equal(batchPlan.spec.targets.length, 1);
  assert.equal(batchPlan.spec.targets[0].conditionBase.ruleset, 'NB-SUPPLY-CONTACT-1.50.0');
  assert.deepEqual(batchPlan.spec.targets[0].conditionBase.expectedVersions, pinnedVersions);

  // 3. normalizeBatchSpec rejects implicit "latest" ruleset or conflicting ruleset
  assert.throws(
    () => normalizeBatchSpec({ defaults: { ruleset: 'latest' }, targets: [{ encounterId: 'ENC_BC_DEPTH_2_JUDGE' }] }),
    /not "latest"/,
  );
  assert.throws(
    () => normalizeBatchSpec({
      defaults: { ruleset: 'NB-SUPPLY-CONTACT-1.54.0', planVersions: pinnedVersions },
      targets: [{ encounterId: 'ENC_BC_DEPTH_2_JUDGE' }],
    }),
    /conflicts with planVersions\.supply/,
  );

  // 4. normalizeCondition pins to expectedVersions, rejects "latest", rejects mismatched versions, and enforces quest/area gates
  const normalized = normalizeCondition({
    encounterId: 'ENC_BC_DEPTH_2_JUDGE',
    expectedVersions: pinnedVersions,
    route: { mode: 'standard' },
    seeds: { start: 132, count: 1 },
    policies: ['skill'],
    outputDir: join(temp, 'out'),
  });
  assert.equal(normalized.ruleset, 'NB-SUPPLY-CONTACT-1.50.0');
  assert.deepEqual(normalized.expectedVersions, pinnedVersions);

  assert.throws(() => normalizeCondition({
    ruleset: 'latest',
    encounterId: 'ENC_BC_DEPTH_2_JUDGE',
    route: { mode: 'standard' },
    seeds: { start: 132, count: 1 },
    outputDir: join(temp, 'out'),
  }), /not "latest"/);

  assert.throws(() => normalizeCondition({
    ruleset: 'NB-SUPPLY-CONTACT-1.50.0',
    expectedVersions: { ...pinnedVersions, balance: 'NB-OPENING-BALANCE-1.37.0' },
    encounterId: 'ENC_BC_DEPTH_2_JUDGE',
    route: { mode: 'standard' },
    seeds: { start: 132, count: 1 },
    outputDir: join(temp, 'out'),
  }), /Version mismatch against expectedVersions/);

  // Quest not enabled in 1.49.0 is blocked before measurement starts
  assert.throws(() => normalizeCondition({
    ruleset: 'NB-SUPPLY-CONTACT-1.49.0',
    encounterId: 'ENC_BC02_QUEST_ELITE',
    route: { mode: 'standard' },
    seeds: { start: 132, count: 1 },
    outputDir: join(temp, 'out'),
  }), /not enabled under ruleset NB-SUPPLY-CONTACT-1\.49\.0/);

  // 5. mergeConditionShards rejects shards whose summary.version drifts from planVersions
  const shardDir = join(temp, 'shard');
  mkdirSync(shardDir, { recursive: true });
  writeFileSync(join(shardDir, 'summary.json'), JSON.stringify({
    schemaVersion: '1.0.0',
    arrivalConstructionVersion: '1.12.0',
    tool: 'scripts/measure-necromance-boss.mjs',
    version: {
      rulesetVersion: 'NB-SUPPLY-CONTACT-1.54.0',
      campaignVersion: 'NB-CAMPAIGN-ENTRY-1.58.0',
      equipmentVersion: 'NB-EQUIPMENT-1.47.0',
      balanceVersion: 'NB-OPENING-BALANCE-1.37.0',
    },
    target: { encounterId: 'ENC_BC_DEPTH_2_JUDGE' },
    route: { gears: ['budget-max'] },
    policies: ['skill'],
    tuning: {},
  }));
  writeFileSync(join(shardDir, 'seeds.jsonl'), JSON.stringify({
    seed: 132,
    encounterId: 'ENC_BC_DEPTH_2_JUDGE',
    byGear: { 'budget-max': { reached: true, byPolicy: { skill: { outcome: 'VICTORY', ctb: 100, heroDamage: 10, heroMaxHp: 100 } } } },
  }) + '\n');
  assert.throws(
    () => mergeConditionShards([shardDir], {
      encounterId: 'ENC_BC_DEPTH_2_JUDGE',
      start: 132,
      count: 1,
      planVersions: pinnedVersions,
    }),
    /Version mismatch against plan\.planVersions/,
  );
});

test('staged editions after latest stay unpromoted on noop depth/region writes and undo-version', async t => {
  const env = makeEngineScratch(t, null);
  const { editions } = parseEditionsManifest(env.readEditions());
  writeFileSync(env.editionsAbs, formatEditionsManifest('NB-SUPPLY-CONTACT-1.55.0', editions));
  const before = env.readEditions();
  const manifest = parseEditionsManifest(before);
  assert.equal(manifest.latest, 'NB-SUPPLY-CONTACT-1.55.0');
  assert.notEqual(manifest.editions.at(-1).versions.supply, manifest.latest);

  // 1. Depth CLI version --depth 2 --write must be a no-op and must not promote latest to the staged tail
  const depthPlanPath = join(env.root, 'depth2-staged-noop.json');
  const depthRes = env.runDepth(['version', '--depth', '2', '--plan-out', depthPlanPath, '--write']);
  assert.equal(depthRes.status, 0, depthRes.stderr || depthRes.stdout);
  assert.match(depthRes.stdout, /no changes/);
  assert.equal(env.readEditions(), before);

  const depthPlan = JSON.parse(readFileSync(depthPlanPath, 'utf8'));
  assert.equal(depthPlan.noop, true);
  assert.equal(depthPlan.counts.editionsAdded, 0);
  assert.deepEqual(depthPlan.latest, {
    before: 'NB-SUPPLY-CONTACT-1.55.0',
    after: 'NB-SUPPLY-CONTACT-1.55.0',
  });
  assert.equal(depthPlan.targetVersions.supply, 'NB-SUPPLY-CONTACT-1.55.0');

  // 2. Region CLI version --id bottom-court --write must also stay a no-op with latest preserved
  const regionPlanPath = join(env.root, 'region-staged-noop.json');
  const regionRes = env.runRegion(['version', '--id', 'bottom-court', '--plan-out', regionPlanPath, '--write']);
  assert.equal(regionRes.status, 0, regionRes.stderr || regionRes.stdout);
  assert.match(regionRes.stdout, /no changes/);
  assert.equal(env.readEditions(), before);

  const regionPlan = JSON.parse(readFileSync(regionPlanPath, 'utf8'));
  assert.equal(regionPlan.noop, true);
  assert.equal(regionPlan.counts.editionsAdded, 0);
  assert.deepEqual(regionPlan.latest, {
    before: 'NB-SUPPLY-CONTACT-1.55.0',
    after: 'NB-SUPPLY-CONTACT-1.55.0',
  });
  assert.equal(regionPlan.targetVersions.supply, 'NB-SUPPLY-CONTACT-1.55.0');

  // 3. undo-version keeps latest when latest remains in remaining editions (does not promote staged edition)
  const engine = await import('../../packages/cardinal-engine/dist/index.js');
  const stagedTail = manifest.editions.at(-1);
  const undoStaged = buildUnifiedUpdatePlan({
    kind: 'undo-version',
    root: env.root,
    engine,
    manifest: {
      ...manifest,
      latest: 'NB-SUPPLY-CONTACT-1.54.0',
    },
    undoRegionId: stagedTail.regionId,
  });
  assert.deepEqual(undoStaged.latest, {
    before: 'NB-SUPPLY-CONTACT-1.54.0',
    after: 'NB-SUPPLY-CONTACT-1.54.0',
  });

  // Undoing the edition that latest points to still rolls latest back to the new tail
  const undoLatest = buildUnifiedUpdatePlan({
    kind: 'undo-version',
    root: env.root,
    engine,
    manifest: {
      ...manifest,
      latest: stagedTail.versions.supply,
    },
    undoRegionId: stagedTail.regionId,
  });
  assert.deepEqual(undoLatest.latest, {
    before: stagedTail.versions.supply,
    after: manifest.editions.at(-2).versions.supply,
  });
});
