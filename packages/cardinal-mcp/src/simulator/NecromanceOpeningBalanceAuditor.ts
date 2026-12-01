import { performance } from 'node:perf_hooks';
import { canonicalJson, MASTER_PROVENANCE, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, sha256 } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, encodeNecromanceSave } from '@necromance/core-runtime';
import type { NecromanceSave } from '@necromance/core-runtime';
import { openingBalancePolicies, type OpeningBalancePolicy } from './NecromanceOpeningBalancePolicies.js';
import { OpeningBalanceRun, openingBalanceDigest, openingBalanceTargets, reachOpeningBalanceCheckpoints } from './NecromanceOpeningBalanceRoutes.js';

export const openingBalanceSeeds = [42, 43, 44, 48, 50, 52, 53, 55] as const;
const cells = ['A/current-ui', 'B/zero', 'B/standard', 'D/zero', 'D/standard'] as const;
const standards = ['A/current-ui', 'B/standard', 'D/standard'] as const;
const auditVersion = 'NB-OPENING-BALANCE-MVP-1.1.0';

function countEvents(save: NecromanceSave, kind: string) {
  return save.events.outbox.filter(e => e.kind === kind).length;
}

export function evaluateOpeningBalanceBattle(start: NecromanceSave, policy: OpeningBalancePolicy) {
  const run = new OpeningBalanceRun(start);
  let outcome: string | null;
  let error: string | undefined;
  try {
    outcome = run.fight(policy);
  } catch (cause) {
    outcome = 'ERROR';
    error = String(cause);
  }
  const end = run.save, battle = end.combat!, hero = start.identity.protagonistId;
  const party = start.combat!.participants.filter(p => p.role === 'PROTAGONIST' || p.role === 'UNDEAD');
  const ids = new Set(party.map(p => p.id));
  const events = end.events.outbox.filter(e => e.seq >= start.events.nextSeq);
  const hits = events.filter(e => e.kind === 'ACTION_RESOLVED');
  const damageTo = (accept: (target: string) => boolean) => hits.reduce((total, e) => {
    const { targetId, damage } = e.payload;
    return total + (typeof targetId === 'string' && typeof damage === 'number' && accept(targetId) ? damage : 0);
  }, 0);
  return { end, outcome, error, metrics: {
    ctb: battle.count, heroDamage: damageTo(id => id === hero), partyDamage: damageTo(id => ids.has(id)),
    heroMaxHp: party.find(p => p.id === hero)!.stats.maxHp, partyMaxHp: party.reduce((sum, p) => sum + p.stats.maxHp, 0),
    sp: battle.control!.metrics.spSpent, medicine: countEvents(end, 'WORLD_MEDICINE_USED') - countEvents(start, 'WORLD_MEDICINE_USED'),
    medicineBefore: countEvents(start, 'WORLD_MEDICINE_USED'), breaks: hits.filter(e => e.payload.abilityId === 'NRA_HERO_BREAK').length,
    interrupts: battle.control!.metrics.interrupts,
    telegraphs: events.filter(e => e.kind === 'ENEMY_PREPARED').length,
    telegraphHits: hits.filter(e => e.payload.abilityId === 'HEAVY' || e.payload.abilityId === 'HEX').length,
    heroDamageDealt: battle.control!.metrics.heroDamage, undeadDamageDealt: battle.control!.metrics.undeadDamage,
  } };
}

type Replay = {
  input: NecromanceSave['receipts']['initial'];
  route: NecromanceSave['receipts']['commands'];
  branch: NecromanceSave['receipts']['commands'];
  startDigest: string | null;
  endDigest: string;
};

export function verifyOpeningBalanceReplay(record: Replay) {
  let state = createNecromanceGame(record.input);
  for (const command of record.route) state = applyNecromanceCommand(state, command).save;
  const startOk = record.startDigest === null || openingBalanceDigest(state) === record.startDigest;
  for (const command of record.branch) state = applyNecromanceCommand(state, command).save;
  return { startOk, endOk: openingBalanceDigest(state) === record.endDigest };
}

type Metrics = ReturnType<typeof evaluateOpeningBalanceBattle>['metrics'];
type Trial = {
  seed: number; cell: typeof cells[number]; policy: OpeningBalancePolicy; outcome: string | null;
  error?: string; startDigest?: string; endDigest: string; metrics?: Metrics; undead?: number; gearReady?: boolean; sharedBossStartDigest?: string; bossStartCombatRng?: number;
};

function distribution(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b), n = ordered.length;
  return { n, median: n ? (ordered[Math.floor((n - 1) / 2)] + ordered[Math.floor(n / 2)]) / 2 : null,
    p90: n ? ordered[Math.ceil(n * 0.9) - 1] : null };
}
const quantiles = (trials: Trial[]) => Object.fromEntries(
  (['ctb', 'heroDamage', 'partyDamage', 'sp', 'medicine', 'medicineBefore'] as const).map(key =>
    [key, distribution(trials.flatMap(t => t.metrics ? [t.metrics[key]] : []))]),
);
const wins = (trials: Trial[]) => trials.filter(t => t.outcome === 'VICTORY');
const reached = (trials: Trial[]) => trials.filter(t => t.metrics);
const rate = (trials: Trial[]) => reached(trials).length ? wins(trials).length / reached(trials).length : null;

function winRateInterval(trials: Trial[]) {
  const n = reached(trials).length;
  const p = rate(trials);
  if (p === null) return null;
  const z = 1.96, denominator = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / denominator;
  const radius = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / denominator;
  return { method: 'Wilson', confidence: 0.95, lower: Math.max(0, center - radius), upper: Math.min(1, center + radius) };
}

type IntegrityCheck = {
  seed: number; cell: Trial['cell']; policy: OpeningBalancePolicy;
  startOk: boolean; endOk: boolean; error?: string;
};

export function openingBalanceGates(trials: Trial[], replay: IntegrityCheck[]) {
  const checks: { id: string; status: 'PASS' | 'FAIL' | 'INSUFFICIENT' | 'NOT_APPLICABLE'; observed: unknown; threshold: unknown; reason?: string }[] = [];
  const select = (cell: Trial['cell'], policy: OpeningBalancePolicy) => trials.filter(t => t.cell === cell && t.policy === policy);
  const verdict = (test: boolean) => test ? 'PASS' : 'FAIL';
  const usable = (t: Trial) => ['VICTORY', 'DEFEAT', 'RETREAT'].includes(t.outcome ?? '') && t.gearReady;
  for (const cell of standards) {
    const spam = select(cell, 'spam'), skill = select(cell, 'skill');
    const winRate = rate(spam), skillWinRate = rate(skill);
    const a = cell.startsWith('A'), d = cell.startsWith('D');
    const cap = a ? 0.85 : 0.8, damageFloor = a || d ? null : 0.35;
    const damage = distribution(wins(spam).map(t => t.metrics!.heroDamage / t.metrics!.heroMaxHp)).median;
    checks.push({ id: 'spam/' + cell,
      status: spam.length && spam.every(usable) ? verdict(winRate! <= cap || (damageFloor !== null && damage !== null && damage >= damageFloor)) : 'INSUFFICIENT',
      observed: { winRate, damage, n: reached(spam).length }, threshold: { winRateMax: cap, damageMin: damageFloor } });
    const skillBySeed = new Map(skill.map(t => [t.seed, t]));
    const spamBySeed = new Map(spam.map(t => [t.seed, t]));
    const excluded = { missingSkillSeed: 0, missingSpamSeed: skill.filter(t => !spamBySeed.has(t.seed)).length, missingDigest: 0, differentStartDigest: 0 };
    const pairs = spam.flatMap(s => {
      const k = skillBySeed.get(s.seed);
      if (!k) { excluded.missingSkillSeed++; return []; }
      if (!s.startDigest || !k.startDigest) { excluded.missingDigest++; return []; }
      if (s.startDigest !== k.startDigest) { excluded.differentStartDigest++; return []; }
      const bothWon = s.outcome === 'VICTORY' && k.outcome === 'VICTORY';
      return [{ seed: s.seed, startDigest: s.startDigest, spam: s.outcome, skill: k.outcome, differences: bothWon ? {
        ctb: s.metrics!.ctb - k.metrics!.ctb, partyDamage: s.metrics!.partyDamage - k.metrics!.partyDamage,
        ctbFraction: (s.metrics!.ctb - k.metrics!.ctb) / Math.max(1, s.metrics!.ctb),
        damageFraction: (s.metrics!.partyDamage - k.metrics!.partyDamage) / Math.max(1, s.metrics!.partyDamage),
        maxHpFraction: (s.metrics!.partyDamage - k.metrics!.partyDamage) / s.metrics!.partyMaxHp,
      } : null }];
    });
    const differences = pairs.flatMap(p => p.differences ? [p.differences] : []);
    const median = (key: keyof typeof differences[number]) => distribution(differences.map(diff => diff[key])).median;
    const ctb = median('ctbFraction'), hp = median('damageFraction'), maxHp = median('maxHpFraction');
    const used = pairs.reduce((sum, pair) => sum + (skillBySeed.get(pair.seed)?.metrics?.breaks ?? 0), 0);
    const pairedRate = (key: 'skill' | 'spam') => pairs.length
      ? pairs.filter(pair => pair[key] === 'VICTORY').length / pairs.length : null;
    const pairedSkillWinRate = pairedRate('skill'), pairedSpamWinRate = pairedRate('spam');
    const validPairs = pairs.every(pair => usable(spamBySeed.get(pair.seed)!) && usable(skillBySeed.get(pair.seed)!));
    const winCondition = pairedSkillWinRate !== null && pairedSkillWinRate >= 0.85 && pairedSkillWinRate >= pairedSpamWinRate!;
    checks.push({ id: 'skill/' + cell,
      status: !validPairs || used === 0 || pairs.length < 8 ? 'INSUFFICIENT'
        : !winCondition ? 'FAIL' : differences.length < 8 ? 'INSUFFICIENT'
        : verdict(ctb! >= 0.15 || (hp! >= 0.25 && maxHp! >= 0.05)),
      reason: !validPairs ? 'Incomplete or invalid checkpoint pair'
        : pairs.length < 8 ? 'Fewer than eight matching seed and start-digest pairs'
        : used === 0 ? 'No offensive skill was used'
        : !winCondition ? 'Win-rate requirement was not met'
        : differences.length < 8 ? 'Fewer than eight paired victories'
        : undefined,
      observed: { skillWinRate, spamWinRate: winRate, pairedSkillWinRate, pairedSpamWinRate, used, excluded, pairedWins: differences.length, ctb, hp, maxHp, pairs },
      threshold: { skillWinRateMin: 0.85, atLeastSpam: true, pairsMin: 8, ctbReduction: 0.15, damageReduction: 0.25, maxHpReduction: 0.05 } });
  }
  const three = select('D/standard', 'spam').filter(t => t.undead === 3);
  checks.push({ id: 'spam/D/standard/three-undead', status: three.length < 8 || !three.every(usable) ? 'INSUFFICIENT' : verdict(rate(three)! <= 0.8),
    observed: { winRate: rate(three), n: three.length }, threshold: { winRateMax: 0.8, nMin: 8 }, reason: three.length < 8 ? 'Fewer than eight natural three-undead starts' : undefined });
  for (const area of ['B', 'D'] as const) for (const policy of openingBalancePolicies) {
    const zero = select(`${area}/zero`, policy), standard = select(`${area}/standard`, policy);
    const standardBySeed = new Map(standard.map(t => [t.seed, t]));
    const compared = zero.filter(t => t.sharedBossStartDigest && standardBySeed.get(t.seed)?.sharedBossStartDigest);
    const differentBossStartSeeds = compared.filter(t => t.sharedBossStartDigest !== standardBySeed.get(t.seed)!.sharedBossStartDigest).map(t => t.seed);
    const differentCombatRngSeeds = compared.filter(t => t.bossStartCombatRng !== standardBySeed.get(t.seed)!.bossStartCombatRng).map(t => t.seed);
    const zeroRate = rate(zero), standardRate = rate(standard);
    const delta = zeroRate !== null && standardRate !== null ? standardRate - zeroRate : null;
    checks.push({ id: 'gear/' + area + '/' + policy,
      status: area === 'B' ? 'NOT_APPLICABLE' : zero.length && standard.length && [...zero, ...standard].every(usable)
        ? verdict(zeroRate! <= 0.6 && delta! >= 0.25) : 'INSUFFICIENT',
      reason: 'Route-inclusive: gear is used after the first return and on the road. Boss-start comparison covers combat RNG and participant HP/SP, Raw HP can reflect equipment capacity. Combat RNG differences are also counted separately.',
      observed: { scope: 'ROUTE_INCLUSIVE', comparedBossStarts: compared.length,
        differentBossStarts: differentBossStartSeeds.length, differentBossStartSeeds,
        differentCombatRngStarts: differentCombatRngSeeds.length, differentCombatRngSeeds, zeroRate, standardRate, delta, zeroReached: reached(zero).length, standardReached: reached(standard).length },
      threshold: area === 'D' ? { zeroMax: 0.6, deltaMin: 0.25 } : null });
  }
  const invalid = trials.filter(t => !usable(t)).map(({ seed, cell, policy, outcome, gearReady }) => ({ seed, cell, policy, outcome, gearReady }));
  const reachedTrials = reached(trials).length;
  const verifiedStarts = replay.filter(r => r.startOk).length;
  const verifiedEnds = replay.filter(r => r.endOk).length;
  checks.push({ id: 'integrity', status: verdict(invalid.length === 0 && reachedTrials > 0 &&
      replay.length === reachedTrials && verifiedStarts === reachedTrials && verifiedEnds === reachedTrials),
    reason: 'Start and end save-codec round-trips replay command receipts and verify full-save digests for every reached trial. Policies sharing a checkpoint reuse its verified start.',
    observed: { invalid, requested: trials.length, reachedTrials, verifiedStarts, verifiedEnds, replay },
    threshold: { invalid: 0, replayMismatches: 0, coverage: 'ALL_REACHED_TRIALS' } });
  for (const id of ['gear/A', 'road-encounters', 'boss/C', 'segment-attrition', 'segment/D/gear']) {
    checks.push({ id, status: 'NOT_APPLICABLE', observed: null, threshold: null, reason: 'Outside the declared MVP matrix' });
  }
  return checks;
}

export function auditOpeningBalance(seeds: readonly number[] = openingBalanceSeeds) {
  if (!seeds.length || new Set(seeds).size !== seeds.length) throw new Error('Expected distinct audit seeds');
  const started = performance.now();
  const trials: Trial[] = [];
  const replayRecords = [];
  const replayChecks: IntegrityCheck[] = [];
  // The encoder invokes the decoder, replays the entire receipt history,
  // checks state equality, and emits the replay as canonical JSON.
  const roundTrip = (state: NecromanceSave, digest: string) => sha256(encodeNecromanceSave(state)) === digest;
  const bindings = new Map<string, unknown>();
  const preparation = [];
  const checkpointEvidence = [];
  const timings = { routeMs: 0, battleMs: 0, codecMs: 0 };
  for (const seed of seeds) {
    let timer = performance.now();
    const route = reachOpeningBalanceCheckpoints(seed);
    timings.routeMs += performance.now() - timer;
    const standard = route.purchases.get('standard') ?? [];
    preparation.push({ seed, purchases: standard });
    for (const cell of cells) {
      const checkpoint = route.checkpoints.get(cell);
      if (!checkpoint) {
        const failure = route.failures.get(cell)!;
        const endDigest = openingBalanceDigest(failure.save);
        for (const policy of openingBalancePolicies) trials.push({ seed, cell, policy, outcome: 'UNREACHED', error: failure.reason, endDigest });
        replayRecords.push({ seed, cell, reason: failure.reason, input: failure.save.receipts.initial,
          route: failure.save.receipts.commands, branch: [], startDigest: null, endDigest });
        continue;
      }
      const { save, board } = checkpoint;
      const startDigest = openingBalanceDigest(save);
      bindings.set(cell, { rules: save.rules, schemaVersion: save.schemaVersion, areaId: board!.areaId, boardVersion: board!.boardVersion,
        encounter: save.story!.encounters[save.combat!.encounterId].definitionId });
      const expectedPurchases = cell === 'D/standard' ? 3 : cell === 'B/standard' ? 2 : 0;
      const equipment = save.inventory.equipment;
      const equipped = equipment ? Object.values(equipment.equipped).map(id => equipment.items.find(item => item.id === id)!) : [];
      const gearReady = cell === 'A/current-ui' || (
        standard.slice(0, expectedPurchases).filter(p => p.bought).length === expectedPurchases &&
        equipped.length === 5 && equipped.every(item => item.rarity === 'COMMON' && item.plusLevel === (
          item.slot === 'WEAPON' && expectedPurchases ? expectedPurchases - 1 : item.slot === 'BODY' && expectedPurchases ? 1 : 0
        ))
      );
      checkpointEvidence.push({ seed, cell, startDigest, gearReady, equipped, wallet: save.inventory.wallet,
        progression: save.progression, deployed: save.ownership.deployedIds, undead: save.actors.undeadById,
        resources: save.inventory.resourcesByOwner, board,
        acquisitions: save.ownership.opportunities.map(opportunity => ({
          encounter: save.story!.encounters[opportunity.encounterId].definitionId,
          choice: opportunity.choice, individualId: opportunity.individualId,
        })),
      });
      const undead = save.combat!.participants.filter(p => p.role === 'UNDEAD' && save.inventory.resourcesByOwner[p.id].hp > 0).length;
      const bossStartCombatRng = save.identity.prngStates.combat;
      const sharedBossStartDigest = openingBalanceDigest({
        rng: bossStartCombatRng,
        resources: save.combat!.participants.map(p => [p.id, save.inventory.resourcesByOwner[p.id]]),
      });
      timer = performance.now();
      let startOk = false, startError: string | undefined;
      try { startOk = roundTrip(save, startDigest); }
      catch (cause) { startError = String(cause); }
      timings.codecMs += performance.now() - timer;
      for (const policy of openingBalancePolicies) {
        timer = performance.now();
        const { end, outcome, error, metrics } = evaluateOpeningBalanceBattle(save, policy);
        timings.battleMs += performance.now() - timer;
        const endDigest = openingBalanceDigest(end);
        trials.push({ seed, cell, policy, outcome, error, startDigest, endDigest, metrics, undead, gearReady, sharedBossStartDigest, bossStartCombatRng });
        const representative = seed === seeds[0] && policy === 'skill';
        const lowHp = end.inventory.resourcesByOwner[end.identity.protagonistId].hp <= metrics.heroMaxHp * 0.2;
        if (representative || outcome !== 'VICTORY' || !gearReady || lowHp) {
          replayRecords.push({ seed, cell, policy, input: save.receipts.initial, route: save.receipts.commands,
            branch: end.receipts.commands.slice(save.receipts.commands.length), startDigest, endDigest,
            start: { wallet: save.inventory.wallet, equipment: save.inventory.equipment, progression: save.progression,
              ownership: save.ownership, actors: save.actors, resources: save.inventory.resourcesByOwner, board } });
        }
        timer = performance.now();
        const sameRoute = canonicalJson(end.receipts.initial) === canonicalJson(save.receipts.initial) &&
          canonicalJson(end.receipts.commands.slice(0, save.receipts.commands.length)) === canonicalJson(save.receipts.commands);
        let endOk = false, endError: string | undefined;
        try { endOk = roundTrip(end, endDigest); }
        catch (cause) { endError = String(cause); }
        replayChecks.push({ seed, cell, policy, startOk: startOk && sameRoute, endOk, error: startError ?? endError ?? (sameRoute ? undefined : 'Branch receipt prefix differs from its verified checkpoint') });
        timings.codecMs += performance.now() - timer;
      }
    }
  }
  const summaries = cells.flatMap(cell => openingBalancePolicies.map(policy => {
    const group = trials.filter(t => t.cell === cell && t.policy === policy), victories = wins(group);
    const count = (outcome: string) => group.filter(t => t.outcome === outcome).length;
    return { cell, policy, requested: group.length, reached: reached(group).length, wins: victories.length,
      losses: count('DEFEAT'), retreats: count('RETREAT'), aborts: count('ABORT'), errors: count('ERROR'),
      unreached: count('UNREACHED'), winRate: rate(group), winRateInterval: winRateInterval(group), all: quantiles(group), victories: quantiles(victories) };
  }));
  const checks = openingBalanceGates(trials, replayChecks);
  const completed = trials.filter(t => ['VICTORY', 'DEFEAT', 'RETREAT'].includes(t.outcome ?? '')).length;
  const summary = {
    schemaVersion: '1.0.0', auditVersion,
    contract: { seeds, cells, policies: openingBalancePolicies, targets: openingBalanceTargets, battleCommandLimit: 300,
      preparationPolicy: 'reactive', firstReturnVersion: NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
      damageScope: 'Direct hits from ACTION_RESOLVED; excludes DoT', medicineScope: 'Battle delta and cumulative route usage' },
    bindings: Object.fromEntries(bindings), masterDataDigest: MASTER_PROVENANCE.masterDataDigest,
    requested: cells.length * openingBalancePolicies.length * seeds.length, completed,
    elapsedMs: performance.now() - started, summaries, checks, diagnostics: { timings, preparation, checkpoints: checkpointEvidence },
    passed: checks.every(check => check.status === 'PASS' || check.status === 'NOT_APPLICABLE'),
  };
  return { summary, trials, replayRecords };
}
