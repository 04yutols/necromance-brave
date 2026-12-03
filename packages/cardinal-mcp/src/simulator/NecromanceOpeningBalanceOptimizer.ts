import type { OpeningGrowthComparison } from '@necromance/cardinal-engine';
import type { auditOpeningGrowthSeed } from './NecromanceOpeningBalanceFullAudit.js';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { canonicalJson, NecromanceExecutionRules, OPENING_GROWTH_COMPARISON_VERSION } from '@necromance/cardinal-engine';
import { OpeningBalanceCandidate, openingBalanceBaseline as baseline, type OpeningBalanceDiff } from '@necromance/core-runtime';
import { auditOpeningBalance, openingBalanceGates, openingBalanceSeeds, openingBalanceWinRateInterval, type OpeningBalanceTrial } from './NecromanceOpeningBalanceAuditor.js';
import { OpeningBalanceRouteCache, reachOpeningBalanceCheckpoints } from './NecromanceOpeningBalanceRoutes.js';

type Target = 'B' | 'D';
type Scope = Target | 'full';
type Pattern = NonNullable<NonNullable<OpeningBalanceDiff['D']>['actionPattern']>;
type Audit = ReturnType<typeof auditOpeningBalance>;
type Gate = Audit['summary']['checks'][number];
type Integrity = Parameters<typeof openingBalanceGates>[1];
type Preparation = Audit['summary']['diagnostics']['preparation'];

export type OpeningBalanceOptimizerConfig = {
  targetBandsPhase: 'B';
  workers: number;
  trainingSeeds: number[];
  holdoutSeeds: number[];
  enemyMultipliersBps: number[];
  dPatterns: Pattern[];
  dWindupCounts: number[];
  breakPotencyBps: number[];
  breakWait: number[];
  breakSpCost: number[];
  commonStepBps: number[];
  dSamplesPerHp: number;
  breakSamples: number;
  combinations: number;
  refinementParents: number;
  finalistsPerTarget: number;
  fineMultiplierBps: number;
  sharedPenalty: number;
};

export function validateOpeningBalanceOptimizerConfig(raw: unknown): OpeningBalanceOptimizerConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Expected an optimizer config object');
  const config = raw as Record<string, unknown>;
  const ranges = {
    workers: [1, 4], dSamplesPerHp: [1, 16], breakSamples: [1, 64], combinations: [1, 12],
    refinementParents: [1, 3], finalistsPerTarget: [1, 5], fineMultiplierBps: [1, 1000],
  } as const;
  const lists = {
    trainingSeeds: [0, 0xffffffff, 8], holdoutSeeds: [0, 0xffffffff, 32],
    enemyMultipliersBps: [10000, 16000, 16], dWindupCounts: [1, 100, 16],
    breakPotencyBps: [15000, 26000, 16], breakWait: [12, 18, 7],
    breakSpCost: [10, 20, 11], commonStepBps: [600, 1500, 16],
  } as const;
  const fields = [...Object.keys(ranges), ...Object.keys(lists), 'dPatterns', 'sharedPenalty', 'targetBandsPhase'];
  if (Object.keys(config).some(key => !fields.includes(key))) throw new Error('Unexpected optimizer config field');
  if (config.targetBandsPhase !== 'B') throw new Error('Invalid targetBandsPhase');
  const integer = (value: unknown, min: number, max: number) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!integer(config[key], min, max)) throw new Error('Invalid optimizer config field: ' + key);
  }
  for (const [key, [min, max, limit]] of Object.entries(lists)) {
    const values = config[key];
    if (!Array.isArray(values) || !values.length || values.length > limit ||
        new Set(values).size !== values.length || ![...values].every(value => integer(value, min, max))) {
      throw new Error('Invalid optimizer config list: ' + key);
    }
  }
  const patterns = config.dPatterns;
  if (!Array.isArray(patterns) || !patterns.length || patterns.length > 16 ||
      ![...patterns].every(pattern => Array.isArray(pattern) && pattern.length && pattern.length <= 32 &&
        [...pattern].every(action => action === 'HEAVY' || action === 'ATTACK')) ||
      new Set(patterns.map(canonicalJson)).size !== patterns.length) throw new Error('Invalid dPatterns');
  if (typeof config.sharedPenalty !== 'number' || !Number.isFinite(config.sharedPenalty) ||
      config.sharedPenalty < 0 || config.sharedPenalty > 10) throw new Error('Invalid sharedPenalty');
  const validated = structuredClone(config) as OpeningBalanceOptimizerConfig;
  if (validated.holdoutSeeds.some(seed => validated.trainingSeeds.includes(seed))) throw new Error('Training and holdout overlap');
  return validated;
}

type Work = { diff: OpeningBalanceDiff; seeds: number[]; scope: Scope; feel: boolean };
type WinRate = Pick<Audit['summary']['summaries'][number], 'cell' | 'policy' | 'wins' | 'reached' | 'winRateInterval'>;
type Fragment = { trials: OpeningBalanceTrial[]; replay: Integrity; preparation: Preparation; winRates: WinRate[] };
const workerCache = new OpeningBalanceRouteCache();

function evaluate(work: Work): Fragment {
  const candidate = new OpeningBalanceCandidate(work.diff);
  const targets = work.scope === 'full' ? undefined : [work.scope, ...(candidate.diff.break || candidate.diff.commonStepBps ? ['A' as const] : [])];
  const { trials, summary } = auditOpeningBalance(work.seeds, candidate, { targets, cache: workerCache, measureFeel: work.feel });
  const integrity = summary.checks.find(gate => gate.id === 'integrity')!.observed as { replay: Integrity };
  const winRates = summary.summaries.map(({ cell, policy, wins, reached, winRateInterval }) =>
    ({ cell, policy, wins, reached, winRateInterval }));
  return { trials, replay: integrity.replay, preparation: summary.diagnostics.preparation, winRates };
}

if (!isMainThread && parentPort) {
  const port = parentPort;
  port.on('message', (work: Work) => {
    try { port.postMessage({ fragment: evaluate(work) }); }
    catch (cause) { port.postMessage({ error: String(cause) }); }
  });
}

function sendWork<T = Fragment>(worker: Worker, work: Work | { seed: number; growth: true; optimizer: true; diff: OpeningBalanceDiff }) {
  return new Promise<T>((resolve, reject) => {
    function onMessage(result: { fragment?: T; error?: string }) {
      worker.off('error', onError);
      worker.off('exit', onExit);
      if (result.fragment) resolve(result.fragment); else reject(new Error(result.error));
    }
    function onError(error: Error) {
      worker.off('message', onMessage);
      worker.off('exit', onExit);
      reject(error);
    }
    function onExit(code: number) { onError(new Error('Optimizer worker exited: ' + code)); }
    worker.once('message', onMessage).once('error', onError).once('exit', onExit);
    worker.postMessage(work);
  });
}

const numeric = (record: Record<string, unknown>, key: string) => typeof record[key] === 'number' ? record[key] as number : null;
const below = (value: number | null, min: number) => value === null ? min : Math.max(0, min - value);
const above = (value: number | null, max: number) => value === null ? 1 - max : Math.max(0, value - max);

function gateEvidence(gate: Gate) {
  const o = (gate.observed ?? {}) as Record<string, unknown>;
  const t = (gate.threshold ?? {}) as Record<string, number>;
  const n = (key: string) => numeric(o, key);
  let shortfalls: Record<string, number> = {}, distance = 0;
  let pairedOutcomes: { bothWon: number; skillOnly: number; spamOnly: number; neitherWon: number } | undefined;
  if (gate.id.startsWith('spam/')) {
    shortfalls = { winRate: above(n('winRate'), t.winRateMax) };
    if (typeof t.damageMin === 'number') shortfalls.damage = below(n('damage'), t.damageMin);
    if (t.nMin) shortfalls.sample = below(n('n'), t.nMin) / t.nMin;
    distance = shortfalls.sample ?? 0;
    distance += shortfalls.damage === undefined ? shortfalls.winRate : Math.min(shortfalls.winRate, shortfalls.damage);
  } else if (gate.id.startsWith('skill/')) {
    const pairs = o.pairs as { skill: string; spam: string }[];
    pairedOutcomes = { bothWon: 0, skillOnly: 0, spamOnly: 0, neitherWon: 0 };
    for (const pair of pairs) {
      const skill = pair.skill === 'VICTORY', spam = pair.spam === 'VICTORY';
      pairedOutcomes[skill ? spam ? 'bothWon' : 'skillOnly' : spam ? 'spamOnly' : 'neitherWon']++;
    }
    shortfalls = {
      winRate: below(n('pairedSkillWinRate'), t.skillWinRateMin),
      belowSpam: below(n('pairedSkillWinRate'), n('pairedSpamWinRate') ?? 0),
      matchingPairs: below(pairs.length, t.pairsMin),
      bothWonPairs: below(n('pairedWins'), t.pairsMin),
      noBreak: o.used === 0 ? 1 : 0,
      ctb: below(n('ctb'), t.ctbReduction),
      damage: below(n('hp'), t.damageReduction),
      maxHp: below(n('maxHp'), t.maxHpReduction),
    };
    distance = shortfalls.winRate + shortfalls.belowSpam + shortfalls.noBreak +
      Math.max(shortfalls.matchingPairs, shortfalls.bothWonPairs) / t.pairsMin +
      Math.min(shortfalls.ctb, shortfalls.damage + shortfalls.maxHp);
  } else if (gate.id.startsWith('gear/') && gate.status !== 'NOT_APPLICABLE') {
    shortfalls = { zeroWinRate: above(n('zeroRate'), t.zeroMax), lift: below(n('delta'), t.deltaMin) };
    distance = shortfalls.zeroWinRate + shortfalls.lift;
  }
  return { ...gate, shortfalls, distance, ...(pairedOutcomes && {
    pairedOutcomes, pairedValueStatus: pairedOutcomes.bothWon < 8 ? 'INSUFFICIENT' : gate.status,
  }) };
}

type Evidence = {
  label: 'PROVISIONAL' | 'HOLDOUT';
  gates: ReturnType<typeof gateEvidence>[];
  trials: OpeningBalanceTrial[];
  preparation: Preparation;
  winRates: WinRate[];
};
type Result = {
  id: string;
  diff: OpeningBalanceDiff;
  changeSize: number;
  inactiveSegments: ReturnType<ReturnType<typeof inspectEncounterSegments>>;
  train: Evidence;
  holdout?: Evidence;
};

function combineFragments(fragments: Fragment[], seeds: number[], label: Evidence['label']): Evidence {
  const order = new Map(seeds.map((seed, i) => [seed, i]));
  const ordered = <T extends { seed: number }>(values: T[]) => values.sort((a, b) => order.get(a.seed)! - order.get(b.seed)!);
  const trials = ordered(fragments.flatMap(fragment => fragment.trials));
  const replay = ordered(fragments.flatMap(fragment => fragment.replay));
  const preparation = ordered(fragments.flatMap(fragment => fragment.preparation));
  // Pool the underlying counts. Wilson endpoints cannot be averaged across workers.
  const totals = new Map<string, WinRate>();
  for (const fragment of fragments) for (const row of fragment.winRates) {
    const key = row.cell + '/' + row.policy;
    const total = totals.get(key);
    if (total) {
      total.wins += row.wins;
      total.reached += row.reached;
      total.winRateInterval = openingBalanceWinRateInterval(total.wins, total.reached);
    } else {
      totals.set(key, { ...row });
    }
  }
  return { label, gates: openingBalanceGates(trials, replay).map(gateEvidence), trials, preparation, winRates: [...totals.values()] };
}

function changeSize(diff: OpeningBalanceDiff, config: OpeningBalanceOptimizerConfig) {
  const span = (values: number[]) => Math.max(1, Math.max(...values) - Math.min(...values));
  let size = 0;
  for (const target of ['B', 'D'] as const) for (const field of ['hpBps', 'attackBps'] as const) {
    if (diff[target]?.[field] !== undefined) {
      const value = baseline[target][field];
      size += Math.abs(diff[target][field] - value) / (value * Math.max(0.01, span(config.enemyMultipliersBps) / 10000));
    }
  }
  if (diff.D?.actionPattern) size += 1;
  if (diff.D?.windupCounts !== undefined) size += Math.abs(diff.D.windupCounts - baseline.D.windupCounts) / span(config.dWindupCounts);
  if (diff.break) {
    for (const [field, values] of [['potencyBps', config.breakPotencyBps], ['wait', config.breakWait], ['spCost', config.breakSpCost]] as const) {
      size += Math.abs((diff.break[field] ?? baseline.break[field]) - baseline.break[field]) / span(values);
    }
    size += config.sharedPenalty;
  }
  if (diff.commonStepBps !== undefined) size += Math.abs(diff.commonStepBps - baseline.commonStepBps) / span(config.commonStepBps) + config.sharedPenalty;
  return size;
}

const applies = (gate: Gate, scope: Scope) => gate.status !== 'NOT_APPLICABLE' && gate.id !== 'integrity' &&
  (scope === 'full' ? gate.id.includes('/B/') || gate.id.includes('/D/') : gate.id.includes('/' + scope + '/'));

export function isProvisionalPairShortage(gate: Gate) {
  if (!gate.id.startsWith('skill/') || gate.status !== 'INSUFFICIENT') return false;
  if (gate.reason === 'Fewer than eight paired victories') return true;
  if (gate.reason !== 'Fewer than eight matching seed and start-digest pairs') return false;
  const { shortfalls } = gateEvidence(gate);
  return shortfalls.noBreak === 0 && shortfalls.winRate === 0 && shortfalls.belowSpam === 0;
}

function guardianRegressions(result: Result, evidence: Evidence, reference: Evidence) {
  if (!result.diff.break && result.diff.commonStepBps === undefined) return [];
  return evidence.gates.filter(gate => gate.id.includes('/A/') && gate.status !== 'NOT_APPLICABLE').filter(gate => {
    const prior = reference.gates.find(item => item.id === gate.id)!;
    const status = { PASS: 0, INSUFFICIENT: 1, FAIL: 2, NOT_APPLICABLE: 3 };
    const effectiveStatus = (item: Gate) =>
      evidence.label === 'PROVISIONAL' && isProvisionalPairShortage(item) ? 'PASS' : item.status;
    const actual = effectiveStatus(gate), previous = effectiveStatus(prior);
    return status[actual] > status[previous] ||
      (actual === previous && actual !== 'PASS' && gate.distance > prior.distance);
  }).map(gate => gate.id);
}

function rank(results: Result[], scope: Scope, reference: Evidence, holdout = false) {
  const scored = results.map(result => {
    const evidence = holdout ? result.holdout! : result.train;
    const applicable = evidence.gates.filter(gate => applies(gate, scope));
    const regressions = guardianRegressions(result, evidence, reference);
    const integrity = evidence.gates.find(gate => gate.id === 'integrity')?.status === 'PASS';
    const deferred = holdout ? [] : applicable.filter(isProvisionalPairShortage);
    const unmet = applicable.filter(gate => gate.status !== 'PASS' && !deferred.includes(gate));
    const shortfall = unmet.reduce((sum, gate) => sum + gate.distance, 0);
    return { ...result, integrity, regressions, unmet: unmet.map(gate => gate.id),
      deferred: deferred.map(gate => gate.id),
      score: [Number(!integrity), regressions.length, unmet.length, shortfall, result.changeSize],
    };
  });
  return scored.sort((a, b) => {
    for (let i = 0; i < a.score.length; i++) if (a.score[i] !== b.score[i]) return a.score[i] - b.score[i];
    return a.id.localeCompare(b.id);
  });
}

// These observations describe the inspected encounters. Keep the submitted diff
// and let each candidate route measure purchases and downstream combat effects.
export function inspectEncounterSegments(seed: number) {
  const { checkpoints } = reachOpeningBalanceCheckpoints(seed);
  return (diff: OpeningBalanceDiff) => {
    const inactive: { target: Target; field: 'hpBps' | 'attackBps'; seed: number; reason: string }[] = [];
    for (const target of ['B', 'D'] as const) {
      const save = checkpoints.get(target + '/standard')?.save ?? checkpoints.get(target + '/zero')?.save;
      const change = diff[target], combat = save?.combat;
      if (!change || !save || !combat) continue;
      const { depth, definition } = combat;
      for (const [field, stat] of [['hpBps', 'maxHp'], ['attackBps', 'atk']] as const) {
        if (change[field] === undefined) continue;
        const stats = NecromanceExecutionRules.encounter(depth, definition.speciesId, definition.rank,
          { ...baseline[target], [field]: change[field] }, save.rules.rulesetVersion);
        if (stats[stat] === definition[stat]) {
          inactive.push({ target, field, seed, reason: 'rounding-identical encounter stat' });
        }
      }
    }
    return inactive;
  };
}

const scaled = (base: number, multiplier: number) => Math.round(base * multiplier / 10000);
function mix(a: OpeningBalanceDiff, b: OpeningBalanceDiff): OpeningBalanceDiff {
  return { ...a, ...b, B: { ...a.B, ...b.B }, D: { ...a.D, ...b.D }, break: { ...a.break, ...b.break } };
}

export function reserveCombinationSlots(rankedD: readonly OpeningBalanceDiff[], limit: number) {
  const encounter = rankedD.find(diff => diff.D);
  const forge = rankedD.find(diff => diff.commonStepBps !== undefined);
  const skill = rankedD.find(diff => diff.break);
  const reserved: OpeningBalanceDiff[] = [];
  if (encounter && forge && skill) reserved.push(mix(mix(encounter, forge), skill));
  for (const diff of [encounter, forge, skill]) if (diff) reserved.push(diff);
  return reserved.slice(0, limit);
}

export async function optimizeOpeningBalance(raw: unknown, emit: (stage: string, data: unknown) => void = () => {}) {
  const config = validateOpeningBalanceOptimizerConfig(raw);
  const workers = Array.from({ length: config.workers }, () => new Worker(new URL(import.meta.url)));
  const evaluated = new Map<string, Result>();
  const inspect = inspectEncounterSegments(config.trainingSeeds[0]);

  const run = async (patches: OpeningBalanceDiff[], scope: Scope, holdout = false, feel = false) => {
    const seeds = holdout ? config.holdoutSeeds : config.trainingSeeds;
    const unique = new Map(patches.map(patch => {
      const candidate = new OpeningBalanceCandidate(patch);
      return [candidate.id, candidate] as const;
    }));
    const results: Result[] = [];
    for (const candidate of unique.values()) {
      const key = scope + '/' + candidate.id;
      let result = evaluated.get(key);
      if (!result || (holdout && !result.holdout) || (feel && !holdout && !result.train.trials.some(trial => trial.feel))) {
        const chunks = workers.map((_, i) => seeds.filter((_, index) => index % workers.length === i));
        const fragments = await Promise.all(chunks.flatMap((chunk, i) => chunk.length
          ? [sendWork(workers[i], { diff: candidate.diff, seeds: chunk, scope, feel })] : []));
        const evidence = combineFragments(fragments, seeds, holdout ? 'HOLDOUT' : 'PROVISIONAL');
        result = holdout
          ? { ...result!, holdout: evidence }
          : { id: candidate.id, diff: candidate.diff, changeSize: changeSize(candidate.diff, config),
            inactiveSegments: inspect(candidate.diff), train: evidence };
        evaluated.set(key, result);
      }
      results.push(result);
    }
    return { results, rejected: [] };
  };
  try {
    const [reference] = (await run([{}], 'full', false, true)).results;
    emit('baseline-train', reference);
    const patterns = config.dPatterns.flatMap(pattern => {
      for (let length = 1; length < pattern.length; length++) {
        if (pattern.length % length === 0 && pattern.every((action, index) => action === pattern[index % length])) return [pattern.slice(0, length)];
      }
      return [pattern];
    });
    const bPrimary: OpeningBalanceDiff[] = config.enemyMultipliersBps.map(multiplier => ({ B: { hpBps: scaled(baseline.B.hpBps, multiplier) } }));
    const dPairs = patterns.flatMap(actionPattern => config.dWindupCounts.map(windupCounts => ({ actionPattern, windupCounts })));
    const dPrimary = config.enemyMultipliersBps.flatMap((multiplier, i) => Array.from(
      { length: Math.min(config.dSamplesPerHp, dPairs.length) },
      (_, offset) => ({ D: { hpBps: scaled(baseline.D.hpBps, multiplier), ...dPairs[(i * config.dSamplesPerHp + offset) % dPairs.length] } }),
    ));
    const triples = config.breakPotencyBps.flatMap(potencyBps => config.breakWait.flatMap(wait =>
      config.breakSpCost.map(spCost => ({ break: { potencyBps, wait, spCost } }))));
    const breakCount = Math.min(config.breakSamples, triples.length);
    const sampleIndex = (index: number) => breakCount === 1 ? 0 : Math.round(index * (triples.length - 1) / (breakCount - 1));
    const shared = [...Array.from({ length: breakCount }, (_, index) => triples[sampleIndex(index)]),
      ...config.commonStepBps.map(commonStepBps => ({ commonStepBps }))];
    const top = {} as Record<Target, Result[]>;
    for (const [target, primary] of [['B', bPrimary], ['D', dPrimary]] as const) {
      const coarse = await run([{}, ...primary, ...shared], target);
      const first = rank(coarse.results, target, reference.train);
      emit('coarse-' + target, { ranked: first, rejected: coarse.rejected });
      const bestEncounter = first.find(result => result.diff[target] && !result.diff.break && result.diff.commonStepBps === undefined);
      const refineAtk = config.enemyMultipliersBps.map(multiplier =>
        mix(bestEncounter?.diff ?? {}, { [target]: { attackBps: scaled(baseline[target].attackBps, multiplier) } }));
      const attack = await run(refineAtk, target);
      top[target] = rank([...new Map([...coarse.results, ...attack.results].map(result => [result.id, result])).values()], target, reference.train);
      emit('attack-' + target, { ranked: top[target], rejected: attack.rejected });
    }
    const eligible = (target: Target) => top[target].filter(result => Object.keys(result.diff).length);
    const b = eligible('B'), d = eligible('D');
    const combined: OpeningBalanceDiff[] = [];
    const add = (diff: OpeningBalanceDiff) => {
      const id = new OpeningBalanceCandidate(diff).id;
      if (!combined.some(patch => new OpeningBalanceCandidate(patch).id === id)) combined.push(diff);
    };
    for (const diff of reserveCombinationSlots(d.map(result => result.diff), config.combinations)) add(diff);
    for (let i = 0; i < 3; i++) {
      if (b[i]) add(b[i].diff);
      if (d[i]) add(d[i].diff);
    }
    for (let diagonal = 0; diagonal < b.length + d.length && combined.length < config.combinations; diagonal++) {
      for (let i = Math.max(0, diagonal - d.length + 1); i <= diagonal && i < b.length && combined.length < config.combinations; i++) {
        const j = diagonal - i;
        add(mix(b[i].diff, d[j].diff));
      }
    }
    const full = await run([{}, ...combined.slice(0, config.combinations)], 'full', false, true);
    const fullRanking = rank(full.results, 'full', reference.train);
    emit('combined', { ranked: fullRanking, rejected: full.rejected });
    const local: OpeningBalanceDiff[] = [];
    const parents = fullRanking.filter(row => Object.keys(row.diff).length).slice(0, config.refinementParents);
    for (const { diff } of parents) for (const target of ['B', 'D'] as const) {
      const field = 'hpBps', current = diff[target]?.[field] ?? baseline[target][field];
      for (const direction of [-1, 1]) {
        const next = current + direction * scaled(baseline[target][field], config.fineMultiplierBps);
        if (next >= baseline[target][field] && next <= scaled(baseline[target][field], 16000)) local.push(mix(diff, { [target]: { [field]: next } }));
      }
    }
    const refined = await run(local, 'full', false, true);
    const allTraining = [...new Map([...full.results, ...refined.results].map(result => [result.id, result])).values()];
    const training = {
      B: rank(allTraining, 'B', reference.train),
      D: rank(allTraining, 'D', reference.train),
      full: rank(allTraining, 'full', reference.train),
    };
    emit('refined', { training, rejected: refined.rejected });
    const finalists = Object.values(training).flatMap(ranking => {
      const selected = ranking.slice(0, config.finalistsPerTarget);
      if (ranking === training.D && !selected.some(row => row.diff.D || row.diff.commonStepBps !== undefined)) {
        const diverse = ranking.find(row => row.diff.D || row.diff.commonStepBps !== undefined);
        if (diverse) selected[selected.length - 1] = diverse;
      }
      return selected.map(result => result.diff);
    });
    const validated = (await run([{}, ...finalists], 'full', true, true)).results;
    const baselineHoldout = validated.find(row => row.id === reference.id)!.holdout!;
    const ranked = {
      B: rank(validated, 'B', baselineHoldout, true),
      D: rank(validated, 'D', baselineHoldout, true),
      full: rank(validated, 'full', baselineHoldout, true),
    };
    emit('holdout', ranked);
    return { config, baseline, mvpTrainingSeeds: canonicalJson(config.trainingSeeds) === canonicalJson(openingBalanceSeeds),
      ranked, anyPass: ranked.full.some(row => row.integrity && !row.regressions.length && !row.unmet.length) };
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
  }
}

type GrowthEvidence = ReturnType<typeof auditOpeningGrowthSeed>;
const growthBands = {
  A: { zero: [.55, .65], 'budget-max': null },
  B: { zero: [.45, .55], 'budget-max': [.65, .75] },
  C: { zero: [.45, .55], 'budget-max': [.65, .75] },
  D: { zero: [.40, .50], 'budget-max': [.60, .70] },
} as const;

export function summarizeOpeningGrowthComparison(evidence: readonly GrowthEvidence[]) {
  const trials = evidence.flatMap(row => row.trials);
  type Trial = typeof trials[number];
  const settled = (rows: Trial[]) => rows.filter(
    (row): row is Extract<Trial, { metrics: unknown }> => 'metrics' in row && row.outcome !== null &&
      ['VICTORY', 'DEFEAT', 'RETREAT'].includes(row.outcome),
  );
  const count = (rows: typeof trials) => {
    const n = rows.length, wins = rows.filter(row => row.outcome === 'VICTORY').length;
    return { n, wins, rate: n ? wins / n : null, interval: openingBalanceWinRateInterval(wins, n) };
  };
  const cells = (Object.keys(growthBands) as (keyof typeof growthBands)[]).flatMap(area =>
    (['zero', 'budget-max'] as const).flatMap(gear => {
      const band = growthBands[area][gear];
      return ['skill', 'spam', 'reactive'].map(policy => {
        const rows = trials.filter(row => row.area === area && row.gear === gear && row.policy === policy);
        const decisions = settled(rows);
        const result = count(decisions);
        const gap = result.rate === null || !band ? null : result.rate - Math.min(band[1], Math.max(band[0], result.rate));
        const strata = [0, 1, 2, 3].map(deployed => {
          const group = decisions.filter(row => row.deployed === deployed);
          const undead = group.reduce((sum, row) => sum + (row.metrics?.undeadDamageDealt ?? 0), 0);
          const hero = group.reduce((sum, row) => sum + (row.metrics?.heroDamageDealt ?? 0), 0);
          return { deployed, ...count(group), undead, hero, share: hero + undead ? undead / (hero + undead) : null };
        });
        const responses = decisions.flatMap(row => row.instrumentation?.responseTurns ?? []);
        return { area, gear, policy, band, gap, ...result, strata,
          reached: rows.filter(row => row.outcome !== 'UNREACHED').length,
          legalResponseTurns: responses.filter(turn => turn.legalOperations.length).length,
          chosenResponses: responses.filter(turn => turn.responded).length,
          replayErrors: decisions.filter(row => !row.startReplay || !row.endReplay).length };
      });
    }));
  const applicable = cells.filter(cell => cell.band !== null);
  const skill = applicable.filter(cell => cell.policy === 'skill');
  const spamAboveSkill = skill.filter(cell =>
    (applicable.find(other => other.area === cell.area && other.gear === cell.gear && other.policy === 'spam')?.rate ?? 0)
      > (cell.rate ?? 0)).map(({ area, gear }) => ({ area, gear }));
  const failures = evidence.flatMap(row => row.routes.flatMap(route => route.failure ? [{ seed: row.seed, gear: route.gear, ...route.failure }] : []));
  const score = [applicable.reduce((sum, cell) => sum + evidence.length - cell.n + cell.replayErrors, 0),
    failures.length, spamAboveSkill.length, skill.reduce((sum, cell) => sum + Math.abs(cell.gap ?? 1), 0)] as const;
  const pass = score.every(value => value === 0);
  return { cells, spamAboveSkill, failures, score, pass };
}

export async function optimizeOpeningGrowthComparison(trainingSeeds: readonly number[], holdoutSeeds: readonly number[],
  workers: number, emit: (stage: string, evidence: unknown) => void) {
  if (trainingSeeds.length !== 8 || holdoutSeeds.length !== 32 ||
      new Set([...trainingSeeds, ...holdoutSeeds]).size !== 40 ||
      !Number.isInteger(workers) || workers < 1 || workers > 4) throw new Error('Invalid growth search cohorts or workers');
  type Axes = Omit<OpeningGrowthComparison, 'version'>;
  const allCompression = { heroHp: true, heroPatk: true, undeadPatk: true, linkAtk: true } as const;
  const candidates = {
    p0: {}, hp: { heroHp: true }, patk: { heroPatk: true }, hero: { heroHp: true, heroPatk: true },
    individual: { undeadPatk: true }, link: { linkAtk: true }, compression: allCompression,
    anchored: { curve: 'anchored' }, floor: { curve: 'floor' },
    'anchored-bell': { curve: 'anchored', bellBonus: true }, 'floor-bell': { curve: 'floor', bellBonus: true },
    'compression-anchored': { ...allCompression, curve: 'anchored' },
    'compression-floor': { ...allCompression, curve: 'floor' },
    'compression-floor-bell': { ...allCompression, curve: 'floor', bellBonus: true },
  } as const satisfies Record<string, Axes>;
  type Name = keyof typeof candidates;
  const pool = Array.from({ length: workers }, () => new Worker(new URL('./NecromanceOpeningBalanceFullAudit.js', import.meta.url)));
  const run = async (cohort: string, seeds: readonly number[], names: readonly Name[]) => {
    const results = [];
    for (const name of names) {
      const candidate = new OpeningBalanceCandidate({ growth: { version: OPENING_GROWTH_COMPARISON_VERSION, ...candidates[name] } });
      const evidence = await Promise.all(seeds.map((seed, index) => ({ seed, index })).reduce(
        (queues, job) => { queues[job.index % workers].push(job.seed); return queues; },
        pool.map(() => [] as number[]),
      ).map(async (queue, index) => {
        const rows = [];
        for (const seed of queue) rows.push(await sendWork<GrowthEvidence>(pool[index],
          { seed, growth: true, optimizer: true, diff: candidate.diff }));
        return rows;
      })).then(groups => groups.flat().sort((a, b) => seeds.indexOf(a.seed) - seeds.indexOf(b.seed)));
      const result = { name, id: candidate.id, diff: candidate.diff, ...summarizeOpeningGrowthComparison(evidence) };
      emit(cohort + '/' + name, { ...result, evidence });
      results.push(result);
    }
    return results.sort((a, b) => {
      for (const [i, score] of a.score.entries()) if (score !== b.score[i]) return score - b.score[i];
      return a.name.localeCompare(b.name);
    });
  };
  try {
    const training = await run('training', trainingSeeds, Object.keys(candidates) as Name[]);
    emit('training', training);
    const reserved = [training.find(row => !row.pass)?.name, 'anchored-bell', 'compression-floor-bell', 'p0'] as const;
    const finalists = [...new Set([...training.slice(0, 3).map(row => row.name), ...reserved.flatMap(name => name ? [name] : [])])];
    const holdout = await run('holdout', holdoutSeeds, finalists);
    return { trainingSeeds, holdoutSeeds, finalists, training, holdout };
  } finally {
    await Promise.all(pool.map(worker => worker.terminate()));
  }
}
