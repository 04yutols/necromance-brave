import type { NecromanceSave } from '@necromance/core-runtime';
import { runOpeningGrowthRoute, openingGrowthBossMatrix, type Area, type GrowthRouteArea } from './NecromanceOpeningBalanceMatrix.js';
import { isMainThread, parentPort } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, sha256 } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand, createOpeningBalanceSaveVerifier, learnedHeroAbilities, OpeningBalanceCandidate } from '@necromance/core-runtime';
import type { OpeningBalanceDiff } from '@necromance/core-runtime';
import {
  evaluateOpeningBalanceBattle, openingBalanceDistribution, openingBalanceSeeds, openingBalanceWinRateInterval,
} from './NecromanceOpeningBalanceAuditor.js';
import {
  expectedOpeningGrowth, openingAreas, openingBattleMatrix, reachOpeningBattleMatrix, runOpeningSegments,
} from './NecromanceOpeningBalanceMatrix.js';
import { openingBalancePolicies } from './NecromanceOpeningBalancePolicies.js';
import { OpeningBalanceRun, openingBalanceDigest } from './NecromanceOpeningBalanceRoutes.js';

const settled = new Set(['VICTORY', 'DEFEAT', 'RETREAT']);
const upstreamLoss = /^Error: Route battle ended with (DEFEAT|RETREAT) at /;
const victory = (trial: { outcome: string | null }) => trial.outcome === 'VICTORY';
const median = (values: number[]) => openingBalanceDistribution(values).median;

export function validateOpeningAuditSeeds(raw: { trainingSeeds: number[]; holdoutSeeds: number[]; additionalSeeds: number[] }) {
  const { trainingSeeds, holdoutSeeds, additionalSeeds } = raw;
  if (![trainingSeeds, holdoutSeeds, additionalSeeds].every(Array.isArray) ||
      JSON.stringify(trainingSeeds) !== JSON.stringify(openingBalanceSeeds) ||
      holdoutSeeds.length !== 32 || additionalSeeds.length !== 96) throw new Error('Expected the fixed training 8, holdout 32, and additional 96 seeds');
  const seeds = [...trainingSeeds, ...holdoutSeeds, ...additionalSeeds];
  if (new Set(seeds).size !== seeds.length || seeds.some(seed => !Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)) {
    throw new Error('Expected disjoint unsigned 32-bit seed lists');
  }
  return { trainingSeeds, holdoutSeeds, additionalSeeds };
}

export function auditOpeningMatrixSeed(seed: number, candidate?: OpeningBalanceCandidate) {
  const started = performance.now();
  const route = reachOpeningBattleMatrix(seed, candidate);
  const timings = { routeMs: performance.now() - started, battleMs: 0, codecMs: 0, segmentMs: 0 };
  const verify = createOpeningBalanceSaveVerifier(candidate);
  const trials = [];
  const replays = [];
  const entries = [...route.entries].map(([cell, growth]) => ({ seed, cell, ...growth }));
  for (const spec of openingBattleMatrix) for (const gear of spec.gear) {
    const cell = spec.definitionId + '/' + gear;
    const checkpoint = route.checkpoints.get(cell);
    if (!checkpoint) {
      const failure = route.failures.get(cell);
      for (const policy of openingBalancePolicies) trials.push({ seed, cell, policy, outcome: 'UNREACHED',
        missing: !failure ? 'unreachable' : upstreamLoss.test(failure.reason) ? 'upstreamLoss' : 'executionError',
        error: failure?.reason ?? 'Route did not produce the declared checkpoint' });
      if (failure) replays.push({ seed, cell, reason: failure.reason, input: failure.save.receipts.initial,
        route: failure.save.receipts.commands, branch: [], startDigest: null, endDigest: openingBalanceDigest(failure.save) });
      continue;
    }
    const { save, purchases } = checkpoint;
    const startDigest = openingBalanceDigest(save);
    const equipment = save.inventory.equipment;
    const expectedPurchases = gear === 'standard' ? spec.area === 'D' ? 3 : 2 : 0;
    const equipped = equipment ? Object.values(equipment.equipped).map(id => equipment.items.find(i => i.id === id)!) : [];
    const gearReady = gear === 'current-ui' ? !equipment : purchases.length === expectedPurchases && purchases.every(p => p.bought) &&
      equipped.length === 5 && equipped.every(item => item.rarity === 'COMMON' && item.plusLevel === (
        item.slot === 'WEAPON' && expectedPurchases ? expectedPurchases - 1 : item.slot === 'BODY' && expectedPurchases ? 1 : 0
      ));
    const undead = save.combat!.participants.filter(p => p.role === 'UNDEAD' && save.inventory.resourcesByOwner[p.id].hp > 0).length;
    const learned = learnedHeroAbilities(save).includes('NRA_HERO_BREAK');
    const binding = { areaId: spec.areaId, boardVersion: spec.boardVersion, rulesetVersion: save.rules.rulesetVersion,
      speciesId: save.combat!.definition.speciesId, rank: save.combat!.definition.rank, depth: save.combat!.depth };
    function codec(state: typeof save, digest: string, retain: boolean) {
      const time = performance.now();
      try { return { ok: sha256(verify(state, retain)) === digest }; }
      catch (error) { return { ok: false, error: String(error) }; }
      finally { timings.codecMs += performance.now() - time; }
    }
    const startReplay = codec(save, startDigest, true);
    for (const policy of openingBalancePolicies) {
      const time = performance.now();
      const { end, outcome, error, metrics, instrumentation } = evaluateOpeningBalanceBattle(save, policy, candidate, false, true);
      timings.battleMs += performance.now() - time;
      const endDigest = openingBalanceDigest(end);
      const endReplay = codec(end, endDigest, false);
      trials.push({ seed, cell, policy, outcome, error, startDigest, endDigest, metrics, instrumentation, undead, gearReady, learned,
        binding, purchases, startReplay, endReplay });
      if (outcome !== 'VICTORY' || !gearReady || end.inventory.resourcesByOwner[end.identity.protagonistId].hp <= metrics.heroMaxHp * 0.2 ||
          openingBalanceSeeds.includes(seed as typeof openingBalanceSeeds[number])) {
        replays.push({ seed, cell, policy, input: save.receipts.initial, route: save.receipts.commands,
          branch: end.receipts.commands.slice(save.receipts.commands.length), startDigest, endDigest });
      }
    }
  }
  const time = performance.now();
  const segments = (['current-ui', 'zero', 'standard'] as const)
    .flatMap(gear => openingBalancePolicies.flatMap(policy => runOpeningSegments(seed, policy, gear, candidate)));
  timings.segmentMs = performance.now() - time;
  return { seed, trials, replays, entries, segments, timings, elapsedMs: performance.now() - started };
}

type Evidence = ReturnType<typeof auditOpeningMatrixSeed>;
type Trial = Evidence['trials'][number];
type Segment = Evidence['segments'][number];
const usable = (trial: Trial) => trial.metrics && settled.has(trial.outcome ?? '') && trial.gearReady;
const rate = (trials: Trial[]) => {
  const reached = trials.filter(t => t.metrics);
  const wins = reached.filter(victory).length;
  return { reached: reached.length, wins, rate: reached.length ? wins / reached.length : null,
    interval: openingBalanceWinRateInterval(wins, reached.length) };
};

export function summarizeOpeningSegment(rows: readonly Pick<Segment, 'started' | 'outcome' | 'attrition' | 'medicine' | 'restored'>[], requested: number) {
  const started = rows.filter(row => row.started);
  const winners = started.filter(victory);
  return { requested, started: started.length, wins: winners.length, unreached: requested - started.length,
    rate: started.length ? winners.length / started.length : null, cumulative: requested ? winners.length / requested : null,
    interval: openingBalanceWinRateInterval(winners.length, started.length),
    outcomes: Object.fromEntries(['VICTORY', 'DEFEAT', 'RETREAT', 'ABORT', 'ERROR'].map(outcome =>
      [outcome, started.filter(row => row.outcome === outcome).length])),
    attrition: openingBalanceDistribution(winners.map(row => row.attrition)),
    medicine: openingBalanceDistribution(started.map(row => row.medicine)),
    restored: openingBalanceDistribution(started.map(row => row.restored)),
  };
}

type Status = 'PASS' | 'FAIL' | 'INSUFFICIENT' | 'NOT_APPLICABLE';
const verdict = (ok: boolean): Status => ok ? 'PASS' : 'FAIL';

export function summarizeOpeningMatrix(fragments: readonly Evidence[], requested: number) {
  const trials = fragments.flatMap(f => f.trials);
  const segments = fragments.flatMap(f => f.segments);
  const checks: { id: string; status: Status; observed: unknown; threshold: unknown; reason?: string }[] = [];
  const groups = new Map<string, Trial[]>();
  for (const trial of trials) {
    const key = trial.cell + '/' + trial.policy;
    const group = groups.get(key) ?? [];
    group.push(trial);
    groups.set(key, group);
  }
  const select = (cell: string, policy: string) => groups.get(cell + '/' + policy) ?? [];
  const complete = (group: Trial[]) => requested > 0 && group.length === requested && group.every(usable);
  const metrics = (group: Trial[]) => Object.fromEntries(
    (['ctb', 'heroDamage', 'partyDamage', 'sp', 'medicine', 'medicineBefore'] as const)
      .map(key => [key, openingBalanceDistribution(group.flatMap(t => t.metrics ? [t.metrics[key]] : []))]),
  );
  const summaries = openingBattleMatrix.flatMap(spec => spec.gear.flatMap(gear => openingBalancePolicies.map(policy => {
    const cell = spec.definitionId + '/' + gear;
    const group = select(cell, policy);
    return { cell, policy, requested, ...rate(group), binding: group.find(t => t.binding)?.binding,
      outcomes: Object.fromEntries(['VICTORY', 'DEFEAT', 'RETREAT', 'ABORT', 'ERROR', 'UNREACHED'].map(outcome =>
        [outcome, group.filter(t => t.outcome === outcome).length])),
      all: metrics(group), victories: metrics(group.filter(victory)),
      fallbackUnlearned: group.filter(t => t.learned === false).length,
      byUndead: [0, 1, 2, 3].map(undead => ({ undead, ...rate(group.filter(t => t.undead === undead)) })),
    };
  })));
  const retest = new Set<string>();
  const near = (id: string, observed: ReturnType<typeof rate>, threshold: number) => {
    if (observed.interval && observed.interval.lower <= threshold && observed.interval.upper >= threshold) retest.add(id);
  };
  for (const spec of openingBattleMatrix) for (const gear of spec.gear) {
    const cell = spec.definitionId + '/' + gear;
    const initial = spec.definitionId === 'NBO_ENCOUNTER_FIRST';
    if (initial || (spec.area !== 'A' && spec.encounterClass === 'road' && gear !== 'standard')) {
      const group = select(cell, initial ? 'spam' : 'skill');
      const min = initial ? 0.9 : 0.85;
      const observed = rate(group);
      const id = 'road/' + cell;
      checks.push({ id, status: complete(group) ? verdict(observed.rate! >= min) : 'INSUFFICIENT',
        observed, threshold: { min } });
      near(id, observed, min);
    }
    if (spec.encounterClass !== 'boss') continue;
    const spam = select(cell, 'spam'), skill = select(cell, 'skill');
    const observed = rate(spam);
    if (spec.area !== 'D' || gear === 'standard') {
      const cap = spec.area === 'A' ? 0.85 : 0.8;
      const damageMin = spec.area === 'A' ? 0.20 : spec.area === 'D' ? null : 0.35;
      const heroDamage = median(spam.filter(victory).map(t => t.metrics!.heroDamage / t.metrics!.heroMaxHp));
      const id = 'boss/' + cell;
      checks.push({ id, status: complete(spam)
        ? verdict(observed.rate! <= cap || (heroDamage !== null && damageMin !== null && heroDamage >= damageMin))
        : 'INSUFFICIENT', observed: { ...observed, heroDamage }, threshold: { cap, damageMin } });
      near(id, observed, cap);
      if (damageMin !== null && heroDamage !== null && Math.abs(heroDamage - damageMin) <= 0.05) retest.add(id);
    }
    if (gear !== 'standard') {
      const skillBySeed = new Map(skill.map(t => [t.seed, t]));
      const pairs = spam.flatMap(s => {
        const k = skillBySeed.get(s.seed);
        if (!k || !usable(s) || !usable(k) || !s.startDigest || s.startDigest !== k.startDigest) return [];
        const both = victory(s) && victory(k);
        return [{ seed: s.seed, spam: s.outcome, skill: k.outcome, breaks: k.metrics!.breaks,
          differences: both ? {
            ctb: (s.metrics!.ctb - k.metrics!.ctb) / Math.max(1, s.metrics!.ctb),
            damage: (s.metrics!.partyDamage - k.metrics!.partyDamage) / Math.max(1, s.metrics!.partyDamage),
            maxHp: (s.metrics!.partyDamage - k.metrics!.partyDamage) / s.metrics!.partyMaxHp,
          } : null }];
      });
      const n = pairs.length;
      const wins = pairs.filter(p => p.skill === 'VICTORY').length;
      const spamWins = pairs.filter(p => p.spam === 'VICTORY').length;
      const both = pairs.flatMap(p => p.differences ? [p.differences] : []);
      const ctb = median(both.map(d => d.ctb)), hp = median(both.map(d => d.damage)), maxHp = median(both.map(d => d.maxHp));
      const used = pairs.reduce((sum, p) => sum + p.breaks, 0);
      const qualified = n >= 8 && used > 0;
      const rateOk = qualified && wins / n >= 0.85 && wins >= spamWins;
      const effectOk = both.length >= 8 && (ctb! >= 0.15 || (hp! >= 0.25 && maxHp! >= 0.05));
      const id = 'skill/' + cell;
      const conditionalStatus = !qualified ? 'INSUFFICIENT' : !rateOk ? 'FAIL' : both.length < 8 ? 'INSUFFICIENT' : verdict(effectOk);
      checks.push({ id, status: n === requested ? conditionalStatus : 'INSUFFICIENT',
        reason: n < requested ? 'Missing valid same-start pairs in the requested cohort' : n < 8 ? 'Fewer than eight valid same-start pairs' : !used ? 'BREAK unused' : !rateOk ? 'Win-rate requirement'
          : both.length < 8 ? 'Fewer than eight paired victories' : undefined,
        observed: { requested, n, missing: requested - n, conditionalStatus, wins, spamWins, pairedWins: both.length, used, ctb, hp, maxHp, pairs },
        threshold: { pairs: 8, winRate: 0.85, atLeastSpam: true, ctb: 0.15, hp: 0.25, maxHp: 0.05 } });
      near(id, rate(skill), 0.85);
      if (n < 8 || both.length < 8 || (ctb !== null && Math.abs(ctb - 0.15) <= 0.05) ||
        (hp !== null && Math.abs(hp - 0.25) <= 0.05) || (maxHp !== null && Math.abs(maxHp - 0.05) <= 0.05)) retest.add(id);
    }
  }
  const d = openingBattleMatrix.find(spec => spec.area === 'D' && spec.encounterClass === 'boss')!.definitionId;
  const three = select(d + '/standard', 'spam').filter(t => t.undead === 3);
  const threeRate = rate(three);
  checks.push({ id: 'boss/D/standard/three-undead', status: complete(select(d + '/standard', 'spam')) && three.length >= 8 ? verdict(threeRate.rate! <= 0.8) : 'INSUFFICIENT',
    observed: threeRate, threshold: { n: 8, max: 0.8 } });
  if (three.length < 8) retest.add('boss/D/standard/three-undead');
  near('boss/D/standard/three-undead', threeRate, 0.8);
  const gearComparison = openingBalancePolicies.map(policy => {
    const zero = select(d + '/zero', policy), standard = select(d + '/standard', policy);
    const base = rate(zero), upgraded = rate(standard);
    const delta = base.rate !== null && upgraded.rate !== null ? upgraded.rate - base.rate : null;
    const id = 'gear/D/' + policy;
    checks.push({ id, status: complete(zero) && complete(standard)
      ? verdict(base.rate! <= 0.6 && delta! >= 0.25) : 'INSUFFICIENT',
      observed: { policy, base, upgraded, delta }, threshold: { maxBase: 0.6, minDelta: 0.25 } });
    near(id, base, 0.6);
    if (delta !== null && Math.abs(delta - 0.25) <= 0.05) retest.add(id);
    const through = (gear: string) => summarizeOpeningSegment(segments.filter(s => s.area === 'D' && s.policy === policy && s.gear === gear), requested);
    const segmentZero = through('zero'), segmentStandard = through('standard');
    return { policy, zero: segmentZero, standard: segmentStandard,
      delta: segmentZero.rate !== null && segmentStandard.rate !== null ? segmentStandard.rate - segmentZero.rate : null };
  });
  const segmentSummaries = (['current-ui', 'zero', 'standard'] as const).flatMap(gear => openingBalancePolicies.map(policy => ({
    gear, policy, areas: openingAreas.map(area => ({ area,
      ...summarizeOpeningSegment(segments.filter(s => s.area === area && s.policy === policy && s.gear === gear), requested),
    })),
  })));
  for (const group of segmentSummaries.filter(s => s.policy === 'skill' && s.gear !== 'standard')) {
    for (const [index, next] of group.areas.entries()) {
      if (!index) continue;
      const previous = group.areas[index - 1];
      const delta = previous.attrition.median === null || next.attrition.median === null ? null : next.attrition.median - previous.attrition.median;
      const drop = previous.rate === null || next.rate === null ? null : previous.rate - next.rate;
      const id = 'attrition/' + group.gear + '/' + previous.area + '-' + next.area;
      checks.push({ id, status: previous.unreached || next.unreached ? 'INSUFFICIENT'
        : drop !== null && drop + 1e-12 >= 0.10 ? 'FAIL'
        : delta === null || drop === null ? 'INSUFFICIENT' : verdict(delta + 1e-12 >= 0.05),
        observed: { previous, next, delta, drop }, threshold: { increaseMin: 0.05, dropMustBeBelow: 0.10 },
        reason: drop !== null && drop + 1e-12 >= 0.10 ? 'Adjacent breakthrough rate drops at least ten points' : undefined });
      if (delta === null || drop === null || Math.abs(delta - 0.05) <= 0.05 || Math.abs(drop - 0.10) <= 0.05) retest.add(id);
    }
  }
  const xp = openingAreas.flatMap(area => (area === 'A' ? ['current-ui'] : ['current-ui', 'zero', 'standard']).map(gear => {
    const cell = area + '/' + gear, expected = expectedOpeningGrowth[area];
    const entries = fragments.flatMap(f => f.entries.filter(e => e.cell === cell));
    const differencesFromFullAcquisition = entries.flatMap(e => {
      const tracks = [e.hero, e.necromancy].some(g => g.level !== expected.level || g.xp !== expected.xp);
      const individualLevels = expected.individuals as Record<string, number>;
      const individualDifferences = e.individuals.filter(u => u.growth.level !== individualLevels[u.origin.speciesId])
        .map(u => ({ speciesId: u.origin.speciesId, observed: u.growth, expectedLevel: individualLevels[u.origin.speciesId] ?? null }));
      const missing = Object.keys(individualLevels).filter(id => !e.individuals.some(u => u.origin.speciesId === id));
      return tracks || individualDifferences.length || missing.length ? [{ seed: e.seed, hero: e.hero,
        necromancy: e.necromancy, individualDifferences, missing }] : [];
    });
    return { cell, n: entries.length, expected, differencesFromFullAcquisition, allocationIssues: entries.flatMap(e =>
      e.allocationIssues.map(issue => ({ seed: e.seed, issue }))) };
  }));
  const upstreamLosses = trials.filter(t => t.missing === 'upstreamLoss').length;
  const unreachable = trials.filter(t => t.missing === 'unreachable').length;
  const executionErrors = trials.filter(t => t.missing === 'executionError' || (t.outcome !== 'UNREACHED' && !usable(t))).length;
  const replayFailures = trials.filter(t => t.metrics && (!t.startReplay?.ok || !t.endReplay?.ok)).length;
  const segmentErrors = segments.filter(t => ['ERROR', 'ABORT'].includes(t.outcome)).length;
  const segmentXpIssues = segments.flatMap(t => t.entry?.allocationIssues ?? []).length;
  const entryXpIssues = xp.reduce((sum, entry) => sum + entry.allocationIssues.length, 0);
  const expectedTrials = summaries.length * requested;
  checks.push({ id: 'integrity', status: verdict(!unreachable && !executionErrors && !replayFailures &&
    !segmentErrors && !segmentXpIssues && !entryXpIssues && trials.length === expectedTrials),
    observed: { upstreamLosses, unreachable, executionErrors, replayFailures, segmentErrors,
      segmentXpIssues, entryXpIssues, trials: trials.length }, threshold: { expectedTrials } });
  return { requested: expectedTrials, completed: trials.filter(t => settled.has(t.outcome ?? '')).length,
    unreached: trials.filter(t => t.outcome === 'UNREACHED').length,
    summaries, checks, segmentSummaries, gearComparison, xp, retest: [...retest],
    passed: checks.every(c => c.status === 'PASS' || c.status === 'NOT_APPLICABLE') };
}

type GrowthRouteEvidence = ReturnType<typeof prepareGrowthRoutes>;
const growthRouteCache = new Map<string, GrowthRouteEvidence>();
const verifiedPrefixes = new WeakSet<NecromanceSave>();

type GrowthAuditEdition = typeof NECROMANCE_OPENING_GROWTH_VERSION | typeof NECROMANCE_OPENING_BALANCED_VERSION;

function prepareGrowthRoutes(seed: number, candidate: OpeningBalanceCandidate | undefined, singleUndead: boolean,
  soloFinalD: boolean, stopAfterA: boolean, measureRoad: boolean, rulesetVersion: GrowthAuditEdition) {
  const verify = createOpeningBalanceSaveVerifier(candidate);
  const zeroOnly = stopAfterA || (soloFinalD && candidate?.diff.encounterScales !== undefined);
  const gears = zeroOnly ? ['zero'] as const : ['zero', 'budget-max'] as const;
  const routes = gears.map(gear => {
    const starts = new Map<GrowthRouteArea, { save: NecromanceSave; before: NecromanceSave }>();
    const roadBattles: (Omit<ReturnType<typeof evaluateOpeningBalanceBattle>, 'end' | 'feel'> & { id: string })[] = [];
    const observeRoadBattle = measureRoad ? (save: NecromanceSave, id: string) => {
      if (id === 'NBO_ENCOUNTER_GUARDIAN') return;
      const { outcome, error, metrics, instrumentation } = evaluateOpeningBalanceBattle(save, 'reactive', candidate, false, true);
      roadBattles.push({ id, outcome, error, metrics, instrumentation });
    } : undefined;
    const onBoss = (save: NecromanceSave, area: GrowthRouteArea, before: NecromanceSave) => {
      starts.set(area, { save, before });
      if (candidate?.diff.encounterScales && singleUndead && !stopAfterA) {
        // Reuse verified prefixes for the route end and the boss branches.
        verify(before, true);
        verifiedPrefixes.add(before);
      }
    };
    const route = runOpeningGrowthRoute(seed, gear, onBoss, candidate,
      singleUndead, singleUndead ? save => sha256(verify(save, true)) === openingBalanceDigest(save) : undefined,
      soloFinalD && gear === 'zero', stopAfterA, observeRoadBattle, rulesetVersion);
    return { gear, starts, route: { ...route, ...(measureRoad && { roadBattles }) } };
  });
  return { verify, routes };
}

function auditOpeningFirstWolf(seed: number, candidate: OpeningBalanceCandidate) {
  const run = new OpeningBalanceRun(createNecromanceGame({
    seed, worldId: 'OPENING_GROWTH_' + seed, rulesetVersion: NECROMANCE_OPENING_GROWTH_VERSION,
  }, candidate), candidate, true);
  run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  run.step('wolf');
  const start = run.save;
  const verify = createOpeningBalanceSaveVerifier(candidate);
  const startDigest = openingBalanceDigest(start);
  const startReplay = sha256(verify(start, true)) === startDigest;
  const trials = openingBalancePolicies.map(policy => {
    const { end, outcome, error, metrics, instrumentation } = evaluateOpeningBalanceBattle(start, policy, candidate, false, true);
    const endDigest = openingBalanceDigest(end);
    return { policy, outcome, error, metrics, instrumentation, startReplay, endDigest,
      endReplay: sha256(verify(end, false)) === endDigest,
      branch: end.receipts.commands.slice(start.receipts.commands.length) };
  });
  return { seed, initial: start.receipts.initial, route: start.receipts.commands, startDigest, trials };
}

if (!isMainThread) {
  parentPort!.on('message', (work: { seed: number; diff?: OpeningBalanceDiff; growth?: true; optimizer?: true; selectedCells?: string[]; singleUndead?: true; soloFinalD?: true; firstWolf?: true; stopAfterA?: true; rulesetVersion?: GrowthAuditEdition }) => {
    try {
      const candidate = work.diff === undefined ? undefined : new OpeningBalanceCandidate(work.diff);
      const result = work.firstWolf ? auditOpeningFirstWolf(work.seed, candidate!) : work.growth ? auditOpeningGrowthSeed(work.seed, candidate, work.selectedCells, work.selectedCells !== undefined, work.singleUndead, work.soloFinalD, work.stopAfterA, work.rulesetVersion) : auditOpeningMatrixSeed(work.seed, candidate);
      parentPort!.postMessage(work.optimizer ? { fragment: result } : result);
    } catch (error) {
      if (!work.optimizer) throw error;
      parentPort!.postMessage({ error: String(error) });
    }
  });
}

export function auditOpeningGrowthSeed(seed: number, candidate?: OpeningBalanceCandidate, selectedCells?: readonly string[], cacheRoutes = false, singleUndead = false, soloFinalD = false, stopAfterA = false,
  rulesetVersion: GrowthAuditEdition = NECROMANCE_OPENING_GROWTH_VERSION) {
  const adopted = rulesetVersion === NECROMANCE_OPENING_BALANCED_VERSION;
  if (adopted && candidate) throw new Error('Opening balance comparisons require the historical growth edition');
  const checkDeployment = adopted || singleUndead;
  const growth = candidate?.diff.growth;
  const scaled = growth?.bossHpScaleBps !== undefined;
  const routeCandidate = scaled ? (() => {
    const { bossHpScaleBps, ...routeGrowth } = growth;
    return new OpeningBalanceCandidate({ ...candidate!.diff, growth: routeGrowth });
  })() : candidate;
  const measureRoad = stopAfterA && selectedCells?.length === 0;
  const cacheKey = rulesetVersion + '/' + seed + '/' + routeCandidate?.id + '/' + checkDeployment + '/' + soloFinalD + '/' + stopAfterA + '/' + measureRoad;
  let prepared = cacheRoutes ? growthRouteCache.get(cacheKey) : undefined;
  if (!prepared) {
    prepared = prepareGrowthRoutes(seed, routeCandidate, checkDeployment, soloFinalD, stopAfterA, measureRoad, rulesetVersion);
    if (cacheRoutes) {
      if (growthRouteCache.size >= 12) growthRouteCache.delete(growthRouteCache.keys().next().value!);
      growthRouteCache.set(cacheKey, prepared);
    }
  }
  const trials = [];
  const paired = new Map<Area, string>();
  for (const { gear, starts, route } of prepared.routes) {
    for (const spec of openingGrowthBossMatrix) {
      if (selectedCells && !selectedCells.includes(spec.area + '/' + gear)) continue;
      if (candidate && spec.area === 'A' && gear === 'budget-max') continue;
      const checkpoint = starts.get(spec.area);
      if (!checkpoint) {
        for (const policy of openingBalancePolicies) trials.push({
          area: spec.area, gear, policy, outcome: 'UNREACHED', reason: route.failure?.reason ?? 'Missing checkpoint',
        });
        continue;
      }
      const entry = checkpoint.save.receipts.commands.at(-1)!;
      const save = scaled ? applyNecromanceCommand(checkpoint.before, entry, candidate).save : checkpoint.save;
      if (scaled && !verifiedPrefixes.has(checkpoint.before)) {
        prepared.verify(checkpoint.before, true);
        verifiedPrefixes.add(checkpoint.before);
      }
      const verify = scaled && candidate ? prepared.verify.branch(candidate, checkpoint.before.receipts.commands.length) : prepared.verify;
      const startDigest = openingBalanceDigest(save);
      const startReplay = sha256(verify(save, true)) === startDigest;
      const equipped = save.inventory.equipment ? Object.values(save.inventory.equipment.equipped)
        .map(id => save.inventory.equipment!.items.find(item => item.id === id)!) : [];
      const controls = openingBalanceDigest({
        weapon: save.inventory.weapon, equipment: equipped.map(item => item.id),
        party: save.combat!.participants.filter(participant => participant.role === 'UNDEAD').map(participant => participant.id),
        growth: save.progression.hero, loadout: save.progression.training?.loadout, link: save.progression.linkAllocation,
      });
      if (gear === 'zero') paired.set(spec.area, controls);
      const matchedControls = gear === 'zero' ? null : paired.has(spec.area) ? paired.get(spec.area) === controls : null;
      const owned = save.ownership.ownedIds.length;
      const deployed = save.combat!.participants.filter(participant => participant.role === 'UNDEAD').length;
      for (const policy of openingBalancePolicies) {
        const { end, outcome, error, metrics, instrumentation } = evaluateOpeningBalanceBattle(save, policy, candidate, false, true);
        const endDigest = openingBalanceDigest(end);
        const endReplay = sha256(verify(end, false)) === endDigest;
        trials.push({
          area: spec.area, gear, policy, outcome, error, metrics, instrumentation, startDigest, endDigest, startReplay, endReplay,
          hero: save.progression.hero, owned, deployed, matchedControls, checkpointRevision: save.revision,
          resources: save.combat!.participants.filter(participant => participant.role !== 'ENEMY').map(participant => ({
            id: participant.id, ...save.inventory.resourcesByOwner[participant.id], maxHp: participant.stats.maxHp, maxSp: participant.stats.maxSp,
          })),
          wallet: save.inventory.wallet,
          ...((candidate || adopted) && { timing: save.combat!.participants.map(({ role, stats, nextAt }) => ({ role, agi: stats.agi, nextAt })),
            enemy: save.combat!.definition }),
          ...((candidate?.diff.shopLadder || adopted) && {
            shopCheckpoint: {
              equipment: equipped,
              hero: save.combat!.participants.find(participant => participant.role === 'PROTAGONIST')!.stats,
            },
          }),
          equipped: equipped.map(({ id, slot, plusLevel }) => ({ id, slot, plusLevel })),
          branch: end.receipts.commands.slice(save.receipts.commands.length),
        });
      }
    }
  }
  return { seed, trials, routes: prepared.routes.map(({ route }) => route) };
}
