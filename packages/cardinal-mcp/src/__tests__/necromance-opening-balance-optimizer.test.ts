import { auditOpeningGrowthSeed } from '../simulator/NecromanceOpeningBalanceFullAudit.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NecromanceEquipmentRules, OPENING_GROWTH_COMPARISON_VERSION } from '@necromance/cardinal-engine';
import { OpeningBalanceCandidate, openingBalanceBaseline } from '@necromance/core-runtime';
import { auditOpeningBalance, evaluateOpeningBalanceBattle, openingBalanceGates, type OpeningBalanceTrial } from '../simulator/NecromanceOpeningBalanceAuditor.js';
import { OpeningBalanceRouteCache, openingBalanceDigest, reachOpeningBalanceCheckpoints } from '../simulator/NecromanceOpeningBalanceRoutes.js';
import { inspectEncounterSegments, isProvisionalPairShortage, optimizeOpeningBalance, reserveCombinationSlots, summarizeOpeningGrowthComparison, validateOpeningBalanceOptimizerConfig } from '../simulator/NecromanceOpeningBalanceOptimizer.js';

const config = JSON.parse(readFileSync(new URL('../../../../docs/design/necromance-reframe/opening-balance-optimizer.json', import.meta.url), 'utf8'));
const sha = (data: string) => createHash('sha256').update(data).digest('hex');
const jsonl = (records: unknown[]) => records.map(record => JSON.stringify(record)).join('\n') + '\n';

test('zero diff reproduces the d356235 MVP evidence byte-for-byte after dropping Stage 4 instrumentation', () => {
  const candidate = new OpeningBalanceCandidate({
    B: { hpBps: openingBalanceBaseline.B.hpBps },
    D: { actionPattern: [...openingBalanceBaseline.D.actionPattern] },
    break: { wait: openingBalanceBaseline.break.wait },
    commonStepBps: openingBalanceBaseline.commonStepBps,
  });
  assert.deepEqual(candidate.diff, {});
  assert.equal(candidate.id, new OpeningBalanceCandidate({}).id);
  const { summary, trials, replayRecords } = auditOpeningBalance(undefined, candidate);
  assert.equal(trials.length, 120);
  assert.ok(trials.every(trial => trial.instrumentation));
  const originalTrialFields = trials.map(({ instrumentation, ...original }) => original);
  assert.equal(sha(jsonl(originalTrialFields)), 'e3cb85658c1944ad1ddb2cfc2a96e9cb3da0fc68d9b9ac643896b9a93bc80a2c');
  assert.equal(sha(jsonl(replayRecords)), 'f14075a6e5731ab50437730b7be17df6e29fd6d251b981bc31fe2cdbb1edee42');
  assert.equal(sha(JSON.stringify(summary.checks)), '0cf1723ed680b16ac7e01d47da9d51b59b5ae65090935fe4344532a932e454c1');
  assert.equal(sha(JSON.stringify(summary.summaries)), '8031d1f553878a7fe7f4b0c69d15305fedc6c4f758d6514db08e00a23b5d696c');
});

test('interleaved candidates isolate encounters, BREAK and forge effects from baseline and cached checkpoints', () => {
  const seed = 42;
  const pattern = ['HEAVY'] as ('ATTACK' | 'HEAVY')[];
  const first = new OpeningBalanceCandidate({ B: { hpBps: 13000 }, D: { windupCounts: 10, actionPattern: pattern },
    break: { potencyBps: 21000, wait: 14, spCost: 10 }, commonStepBps: 1150 });
  const second = new OpeningBalanceCandidate({ D: { hpBps: 16200, windupCounts: 18 },
    break: { potencyBps: 16000, wait: 17, spCost: 20 }, commonStepBps: 900 });
  pattern.push('ATTACK');
  assert.deepEqual(first.diff.D?.actionPattern, ['HEAVY']);
  assert.ok(Object.isFrozen(first.diff.D?.actionPattern));
  const cache = new OpeningBalanceRouteCache();
  const before = reachOpeningBalanceCheckpoints(seed);
  const firstRoute = reachOpeningBalanceCheckpoints(seed, first, cache);
  const secondRoute = reachOpeningBalanceCheckpoints(seed, second, cache);
  const firstAgain = reachOpeningBalanceCheckpoints(seed, first, cache);
  for (const cell of ['B/standard', 'D/standard']) {
    const a = firstRoute.checkpoints.get(cell)!.save, b = secondRoute.checkpoints.get(cell)!.save;
    assert.notEqual(openingBalanceDigest(a), openingBalanceDigest(b));
    assert.equal(openingBalanceDigest(a), openingBalanceDigest(firstAgain.checkpoints.get(cell)!.save));
    assert.equal(openingBalanceDigest(b), openingBalanceDigest(reachOpeningBalanceCheckpoints(seed, second).checkpoints.get(cell)!.save));
    const outcome = evaluateOpeningBalanceBattle(a, 'skill', first, true);
    assert.notEqual(openingBalanceDigest(outcome.end), openingBalanceDigest(evaluateOpeningBalanceBattle(b, 'skill', second, true).end));
  }
  const after = auditOpeningBalance([seed], undefined, { cache });
  assert.equal(after.summary.checks.find(gate => gate.id === 'integrity')?.status, 'PASS');
  for (const trial of after.trials) assert.equal(trial.startDigest, openingBalanceDigest(before.checkpoints.get(trial.cell)!.save));
});

test('optimizer validates bounded axes and disjoint seeds', () => {
  const actual = validateOpeningBalanceOptimizerConfig(config);
  assert.equal(actual.holdoutSeeds.length, 32);
  assert.notEqual(actual, config);
  for (const patch of [
    { workers: 5 }, { holdoutSeeds: [42] }, { commonStepBps: [599] },
    { dPatterns: [['HEX']] }, { breakWait: [17, 17] }, { unexpected: true },
  ]) assert.throws(() => validateOpeningBalanceOptimizerConfig({ ...config, ...patch }));
  assert.throws(() => new OpeningBalanceCandidate({ B: { hpBps: NaN } }));
  assert.throws(() => new OpeningBalanceCandidate({ D: { windupCounts: 0 } }));
});

test('optimizer ranks a tiny budget deterministically', async () => {
  const tiny = { ...config, workers: 2, trainingSeeds: [42], holdoutSeeds: [100, 101],
    enemyMultipliersBps: [10000], dPatterns: [['HEAVY']], dWindupCounts: [14],
    breakPotencyBps: [15000], breakWait: [12], breakSpCost: [15], commonStepBps: [900],
    dSamplesPerHp: 1, breakSamples: 1, combinations: 1, refinementParents: 1, finalistsPerTarget: 1 };
  let combined: unknown;
  const first = await optimizeOpeningBalance(tiny, (stage, data) => {
    if (stage === 'combined') combined = data;
  });
  const second = await optimizeOpeningBalance(tiny);
  assert.deepEqual(first, second);
  const finalists = first.ranked.full;
  assert.ok(finalists.some(({ diff }) => diff.D && diff.break && diff.commonStepBps));
  assert.ok(finalists.every(row => row.score.length === 5 && row.deferred.length === 0));
  const stage = combined as { ranked: typeof finalists };
  assert.ok(stage.ranked.some(row => row.diff.D && row.diff.break && row.diff.commonStepBps));
  const baseline = finalists.find(row => !Object.keys(row.diff).length)!;
  const { summary } = auditOpeningBalance(tiny.holdoutSeeds);
  const expected = summary.summaries.map(({ cell, policy, wins, reached, winRateInterval }) =>
    ({ cell, policy, wins, reached, winRateInterval }));
  assert.deepEqual(JSON.parse(JSON.stringify(baseline.holdout!.winRates)), expected);
  assert.ok(expected.every(row => row.winRateInterval?.method === 'Wilson' && row.reached === 2));
  assert.ok(first.ranked.full.every(candidate => candidate.holdout?.gates
    .filter(gate => gate.id.startsWith('skill/')).every(gate => gate.pairedValueStatus === 'INSUFFICIENT')));
});

test('provisional ranking defers pair shortage but counts measured win-rate and effect failures', () => {
  const metrics = {
    ctb: 100, heroDamage: 10, partyDamage: 30, heroMaxHp: 100, partyMaxHp: 300,
    sp: 0, medicine: 0, medicineBefore: 0, breaks: 0, interrupts: 0, telegraphs: 0,
    telegraphHits: 0, heroDamageDealt: 0, undeadDamageDealt: 0,
  };
  const gate = (paired: number, spamWins: number, skillWins: number, skillCtb = 80, breaks = 1) => {
    const trials: OpeningBalanceTrial[] = Array.from({ length: paired }, (_, seed) => {
      const common = { seed, cell: 'D/standard' as const, gearReady: true, startDigest: String(seed), endDigest: '' };
      return [
        { ...common, policy: 'spam' as const, outcome: seed < spamWins ? 'VICTORY' : 'DEFEAT', metrics },
        { ...common, policy: 'skill' as const, outcome: seed < skillWins ? 'VICTORY' : 'DEFEAT',
          metrics: { ...metrics, ctb: skillCtb, breaks } },
      ];
    }).flat();
    return openingBalanceGates(trials, []).find(row => row.id === 'skill/D/standard')!;
  };
  const shortage = gate(8, 6, 7);
  assert.equal(shortage.status, 'INSUFFICIENT');
  assert.equal(isProvisionalPairShortage(shortage), true);
  assert.equal(gate(8, 6, 6).status, 'FAIL');
  assert.equal(isProvisionalPairShortage(gate(8, 6, 6)), false);
  assert.equal(gate(8, 8, 8, 110).status, 'FAIL');
  assert.equal(isProvisionalPairShortage(gate(8, 8, 8, 110)), false);
  assert.equal(isProvisionalPairShortage(gate(7, 7, 6)), false);
  assert.equal(isProvisionalPairShortage(gate(7, 6, 7, 80, 0)), false);
  assert.equal(isProvisionalPairShortage(gate(7, 6, 7)), true);
});

test('combination slots are reserved for the highest-ranked diff of each type', () => {
  const skill = { break: { wait: 12 } };
  const forge = { commonStepBps: 900 };
  const encounter = { D: { hpBps: 17600 } };
  const ranked = [skill, { break: { wait: 13 } }, encounter, { D: { hpBps: 19200 } }, forge];
  const [mixed, ...individual] = reserveCombinationSlots(ranked, 4);
  assert.deepEqual(new OpeningBalanceCandidate(mixed).diff, { ...skill, ...forge, ...encounter });
  assert.deepEqual(individual, [encounter, forge, skill]);
  assert.deepEqual(reserveCombinationSlots(ranked, 1), [mixed]);
});

test('a rounding-identical encounter field leaves the skill and encounter action changes available', () => {
  const seed = 42;
  const diff = { D: { hpBps: openingBalanceBaseline.D.hpBps + 1, windupCounts: 10 }, break: { wait: 12 } };
  const candidate = new OpeningBalanceCandidate(diff);
  assert.deepEqual(inspectEncounterSegments(seed)(candidate.diff), [
    { target: 'D', field: 'hpBps', seed, reason: 'rounding-identical encounter stat' },
  ]);
  const { trials } = auditOpeningBalance([seed], candidate, { targets: ['D'] });
  assert.ok(trials.some(trial => trial.cell === 'D/standard' && trial.policy === 'skill' && trial.metrics?.breaks));
  assert.deepEqual(candidate.diff, diff);
});

test('a seed with an unaffordable baseline purchase still evaluates the forge and skill candidate', t => {
  const initialCost = NecromanceEquipmentRules.upgradeCost;
  t.mock.method(NecromanceEquipmentRules, 'upgradeCost', (item: Parameters<typeof initialCost>[0]) => ({
    ...initialCost(item), ...(item.plusLevel === 1 && { col: Number.MAX_SAFE_INTEGER }),
  }));
  const seed = 42;
  const baseline = reachOpeningBalanceCheckpoints(seed);
  assert.equal(baseline.purchases.get('standard')?.at(2)?.reason, 'UNAFFORDABLE');
  const candidate = new OpeningBalanceCandidate({ commonStepBps: 900, break: { wait: 12 } });
  assert.deepEqual(inspectEncounterSegments(seed)(candidate.diff), []);
  const { trials, summary } = auditOpeningBalance([seed], candidate, { targets: ['D'] });
  const purchase = summary.diagnostics.preparation[0].purchases.at(2);
  assert.equal(purchase?.reason, 'UNAFFORDABLE');
  assert.ok(trials.some(trial => trial.cell === 'D/standard' && trial.policy === 'skill' && trial.metrics?.breaks));
});

test('growth search treats guardian budget-max as inapplicable while running both legal routes', () => {
  const candidate = new OpeningBalanceCandidate({ growth: { version: OPENING_GROWTH_COMPARISON_VERSION } });
  const evidence = auditOpeningGrowthSeed(42, candidate);
  const summary = summarizeOpeningGrowthComparison([evidence]);
  assert.equal(evidence.routes.length, 2);
  assert.equal(evidence.routes[1].purchases.filter(purchase => purchase.area === 'A').length, 0);
  assert.equal(evidence.trials.filter(row => row.area === 'A').length, 3);
  const guardian = summary.cells.filter(row => row.area === 'A');
  assert.ok(guardian.filter(row => row.gear === 'zero').every(row => row.n === 1 && row.band?.[0] === .55));
  assert.ok(guardian.filter(row => row.gear === 'budget-max').every(row => row.n === 0 && row.band === null && row.gap === null));
});
