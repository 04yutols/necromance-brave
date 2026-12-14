import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { canonicalJson, hasNecromanceBattleRedesignStage1, hasNecromanceBossBreak, NecromanceExecutionRules, NecromanceRules, MASTER_PROVENANCE, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, sha256 } from '@necromance/cardinal-engine';
import { abilityUnavailable, applyNecromanceCommand, createNecromanceGame, encodeNecromanceSave, equippedHeroAbilities, createOpeningBalanceSaveVerifier, openingBalanceBaseline } from '@necromance/core-runtime';
import type { NecromanceSave, OpeningBalanceCandidate, Operation } from '@necromance/core-runtime';
import { openingBalancePolicies, type OpeningBalancePolicy } from './NecromanceOpeningBalancePolicies.js';
import { OpeningBalanceRun, type OpeningBalanceRouteCache, openingBalanceDigest, openingBalanceTargets, reachOpeningBalanceCheckpoints, measureOpeningHp } from './NecromanceOpeningBalanceRoutes.js';

export const openingBalanceSeeds = [42, 43, 44, 48, 50, 52, 53, 55] as const;
export const openingBalanceCells = ['A/current-ui', 'B/zero', 'B/standard', 'D/zero', 'D/standard'] as const;
const cells = openingBalanceCells;
const standards = ['A/current-ui', 'B/standard', 'D/standard'] as const;
const auditVersion = 'NB-OPENING-BALANCE-MVP-1.1.0';

function countEvents(save: NecromanceSave, kind: string) {
  return save.events.outbox.filter(e => e.kind === kind).length;
}

type TelegraphEnd = 'landed' | 'interrupted' | 'targetDied' | 'preparerDied' | 'combatEnded' | 'other';
type TelegraphEvent = NecromanceSave['events']['outbox'][number];

type Telegraph = {
  id: number; abilityId: string; preparerId: string; targetId: string;
  startCtb: number; dueCtb: number; endCtb?: number; landedCtb?: number; interruptedCtb?: number;
  reason?: TelegraphEnd; detail?: string;
  terminalEvent?: Pick<TelegraphEvent, 'seq' | 'kind' | 'payload'>;
};

function responseOperations(save: NecromanceSave, telegraph: Telegraph, candidate?: OpeningBalanceCandidate) {
  const battle = save.combat!, heroId = save.identity.protagonistId;
  const hero = battle.participants.find(p => p.id === heroId)!;
  const preparer = battle.participants.find(p => p.id === telegraph.preparerId)!;
  const training = save.progression.training!;
  const basicDefense = hasNecromanceBattleRedesignStage1(save.rules.rulesetVersion) ? [] : ['NRA_HERO_DEFEND'];
  return [...new Set([...basicDefense, ...equippedHeroAbilities(training.loadout)])]
    .flatMap(abilityId => {
      if (!abilityId) return [];
      const ability = NecromanceRules.ability(abilityId);
      const bossBreak = hasNecromanceBossBreak(save.rules.rulesetVersion);
      const interrupts = ability.effect === 'BIND' || ability.effect === 'INTERRUPT';
      if (!interrupts && ability.effect !== 'GUARD') return [];
      const targetId = interrupts || (bossBreak && ability.effect === 'GUARD') ? preparer.id : telegraph.targetId;
      if (abilityUnavailable(save, heroId, abilityId, targetId, true, false, candidate)) return [];
      const nextHeroAt = battle.count + NecromanceExecutionRules.wait(ability.nextWait, hero.stats.agi);
      const coversDeadline = nextHeroAt > telegraph.dueCtb ||
        (nextHeroAt === telegraph.dueCtb && preparer.tieKey < hero.tieKey);
      return [{ abilityId, targetId, canAddressIntent: interrupts
        ? battle.count >= battle.control!.interruptImmuneUntil
        : bossBreak ? true : coversDeadline }];
    });
}

export class OpeningBattleInstrumentation {
  readonly telegraphs: Telegraph[] = [];
  readonly heroHp: ReturnType<typeof measureOpeningHp>[] = [];
  readonly responseTurns: {
    telegraphId: number; turn: number; ctb: number; preparerId: string; targetId: string;
    legalOperations: ReturnType<typeof responseOperations>; selected: Operation;
    inputAvailable: boolean; selectedActionEventSeq: number | null;
    responded: boolean; actionEffective: boolean | null;
  }[] = [];
  private pending: Telegraph | undefined;

  constructor(private readonly candidate?: OpeningBalanceCandidate) {}

  private end(reason: TelegraphEnd, ctb: number, event?: TelegraphEvent, detail?: string) {
    const pending = this.pending!;
    pending.reason = reason;
    pending.endCtb = ctb;
    if (reason === 'landed') pending.landedCtb = ctb;
    if (reason === 'interrupted') pending.interruptedCtb = ctb;
    if (event) pending.terminalEvent = { seq: event.seq, kind: event.kind, payload: event.payload };
    if (detail) pending.detail = detail;
    this.pending = undefined;
  }

  observe(before: NecromanceSave, after: NecromanceSave, operation: Operation) {
    const battle = before.combat!, ctrl = battle.control!, heroId = before.identity.protagonistId;
    const events = after.events.outbox.slice(before.events.outbox.length);
    const prior = this.pending;
    if (prior && ctrl.enemyIntent && battle.activeId === heroId) {
      const inputAvailable = battle.phase === 'WAITING_INPUT';
      const legalOperations = inputAvailable ? responseOperations(before, prior, this.candidate) : [];
      const turn = battle.participants.find(p => p.id === heroId)!.opportunitySeq;
      const action = operation.kind === 'ACT' ? events.find(e => e.kind === 'ACTION_RESOLVED' &&
        e.payload.actorId === heroId && e.payload.opportunitySeq === turn &&
        e.payload.abilityId === operation.abilityId && e.payload.targetId === operation.targetId) : undefined;
      this.responseTurns.push({
        telegraphId: prior.id, turn, ctb: battle.count,
        preparerId: prior.preparerId, targetId: prior.targetId, legalOperations, selected: operation, inputAvailable,
        selectedActionEventSeq: action?.seq ?? null,
        responded: operation.kind === 'ACT' && legalOperations.some(opt =>
          opt.abilityId === operation.abilityId && opt.targetId === operation.targetId),
        actionEffective: typeof action?.payload.effective === 'boolean' ? action.payload.effective : null,
      });
    }
    const hp = measureOpeningHp(before, after, operation, events);
    if (hp.changes.length || hp.issues.length) this.heroHp.push(hp);
    let settlement: TelegraphEvent | undefined;
    const hpByTarget = new Map<string, number>();
    const recordDamage = (targetId: string, amount: number, ctb: number, event: TelegraphEvent) => {
      const previous = hpByTarget.get(targetId) ?? before.inventory.resourcesByOwner[targetId]?.hp;
      const remaining = Math.max(0, previous - amount);
      hpByTarget.set(targetId, remaining);
      if (previous > 0 && remaining === 0 && this.pending) {
        if (targetId === this.pending.targetId) this.end('targetDied', ctb, event);
        else if (targetId === this.pending.preparerId) this.end('preparerDied', ctb, event);
      }
    };
    for (const e of events) {
      const p = e.payload;
      const ctb = e.encounterCount ?? after.combat!.count;
      if (e.kind === 'ENEMY_PREPARED') {
        if (this.pending) this.end('other', ctb, e, 'Superseded by ENEMY_PREPARED');
        this.pending = { id: e.seq, abilityId: String(p.kind), preparerId: String(p.actorId),
          targetId: String(p.targetId), startCtb: ctb, dueCtb: Number(p.resolveAt) };
        this.telegraphs.push(this.pending);
      }
      if (e.kind === 'COMBAT_SETTLED') settlement = e;
      if (e.kind === 'BOSS_INTENT_BROKEN' && this.pending) {
        this.end('interrupted', ctb, e);
      }
      const pending = this.pending;
      if (e.kind === 'STATUS_RESOLVED' && pending) {
        const status = before.combat!.control!.statuses.find(s => s.id === p.statusId) ??
          after.combat!.control!.statuses.find(s => s.id === p.statusId);
        if (status && status.kind === 'POISON') recordDamage(status.targetId, status.power, ctb, e);
      }
      if (!pending || e.kind !== 'ACTION_RESOLVED') continue;
      if (p.actorId === pending.preparerId && p.targetId === pending.targetId && (p.abilityId === pending.abilityId || (p.abilityId === 'ENEMY_ATTACK' && p.weakenedFrom === pending.abilityId))) {
        this.end('landed', ctb, e);
      } else if (pending === prior && p.effective && after.combat!.control!.metrics.interrupts > ctrl.metrics.interrupts &&
        typeof p.abilityId === 'string' && !['ENEMY_ATTACK', 'ENEMY_GUARD', 'HEAVY', 'HEX'].includes(p.abilityId)) {
        const effect = NecromanceRules.ability(p.abilityId).effect;
        if (effect === 'BIND' || effect === 'INTERRUPT') this.end('interrupted', ctb, e);
      }
      if (typeof p.targetId === 'string' && typeof p.damage === 'number' && p.damage > 0) recordDamage(p.targetId, p.damage, ctb, e);
    }
    if (!this.pending) return;
    const died = (id: string) => before.inventory.resourcesByOwner[id]?.hp > 0 && after.inventory.resourcesByOwner[id]?.hp === 0;
    const ctb = after.combat!.count;
    if (died(this.pending.targetId)) this.end('targetDied', ctb);
    else if (died(this.pending.preparerId)) this.end('preparerDied', ctb);
    else if (settlement) this.end('combatEnded', settlement.encounterCount ?? ctb, settlement);
    else if (!after.combat!.control!.enemyIntent) this.end('other', ctb, undefined, 'Intent cleared without a matching hit, interrupt, death or settlement');
  }

  finish(save: NecromanceSave, outcome: string | null) {
    if (this.pending) this.end('other', save.combat!.count, undefined, 'Observation ended with active intent: ' + outcome);
    const telegraphsById = new Map(this.telegraphs.map(t => [t.id, t]));
    const responseTurns = this.responseTurns.map(turn => {
      const terminal = telegraphsById.get(turn.telegraphId)!;
      const addressed = turn.inputAvailable && turn.selectedActionEventSeq !== null &&
        terminal.terminalEvent?.seq === turn.selectedActionEventSeq &&
        (terminal.reason === 'interrupted' || terminal.reason === 'preparerDied');
      return { ...turn, addressed };
    });
    const responseOpportunities = responseTurns.filter(turn => turn.inputAvailable).length;
    const responded = responseTurns.filter(turn => turn.responded).length;
    const addressed = new Set(responseTurns.filter(turn => turn.addressed).map(turn => turn.telegraphId)).size;
    return {
      telegraphs: this.telegraphs, otherCount: this.telegraphs.filter(t => t.reason === 'other').length,
      responseTurns, responseOpportunities, blockedTurns: responseTurns.length - responseOpportunities,
      responded, addressed,
      responseRate: responseOpportunities ? responded / responseOpportunities : null,
      addressedRate: this.telegraphs.length ? addressed / this.telegraphs.length : null,
      heroHp: this.heroHp,
    };
  }
}

export function evaluateOpeningBalanceBattle(start: NecromanceSave, policy: OpeningBalancePolicy, candidate?: OpeningBalanceCandidate, measureFeel = false, instrument = false) {
  const instrumentation = instrument ? new OpeningBattleInstrumentation(candidate) : undefined;
  const run = new OpeningBalanceRun(start, candidate);
  const heroId = start.identity.protagonistId;
  const breakCost = candidate?.diff.break?.spCost ?? openingBalanceBaseline.break.spCost;
  let minHeroHp = start.inventory.resourcesByOwner[heroId].hp;
  let responseOpportunities = 0, spExhaustedOpportunities = 0;
  const telegraphs: { start: number; due: number; resolved: number | null; interrupted: number | null; responses: number }[] = [];
  let pending: typeof telegraphs[number] | undefined;
  const observe = (before: NecromanceSave, after: NecromanceSave) => {
    const battle = before.combat!, control = battle.control!;
    const resource = before.inventory.resourcesByOwner[heroId];
    if (battle.phase === 'WAITING_INPUT') {
      if (pending) { pending.responses++; responseOpportunities++; }
      if (resource.sp < breakCost) spExhaustedOpportunities++;
    }
    const events = after.events.outbox.slice(before.events.outbox.length);
    for (const event of events) {
      if (event.kind === 'ENEMY_PREPARED') {
        pending = { start: event.encounterCount!, due: Number(event.payload.resolveAt), resolved: null, interrupted: null, responses: 0 };
        telegraphs.push(pending);
      }
      if (pending && event.kind === 'BOSS_INTENT_BROKEN') {
        pending.interrupted = event.encounterCount ?? battle.count;
        pending = undefined;
      }
      if (pending && event.kind === 'ACTION_RESOLVED' && (event.payload.abilityId === 'HEAVY' || event.payload.abilityId === 'HEX' || (event.payload.abilityId === 'ENEMY_ATTACK' && (event.payload.weakenedFrom === 'HEAVY' || event.payload.weakenedFrom === 'HEX')))) {
        pending.resolved = event.encounterCount!;
        pending = undefined;
      }
    }
    if (pending && control.enemyIntent && !after.combat!.control!.enemyIntent &&
        after.combat!.control!.metrics.interrupts > control.metrics.interrupts) {
      pending.interrupted = battle.count;
      pending = undefined;
    }
    minHeroHp = Math.min(minHeroHp, after.inventory.resourcesByOwner[heroId].hp);
  };
  let outcome: string | null;
  let error: string | undefined;
  try {
    outcome = run.fight(policy, measureFeel || instrumentation ? (before, after, operation) => {
      if (measureFeel) observe(before, after);
      instrumentation?.observe(before, after, operation);
    } : undefined);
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
  const feel = measureFeel ? {
    started: telegraphs.length, resolved: telegraphs.filter(t => t.resolved !== null).length,
    interrupted: telegraphs.filter(t => t.interrupted !== null).length,
    secondTelegraph: telegraphs[1] ?? null, telegraphs, responseOpportunities, minHeroHp, spExhaustedOpportunities,
    remainingSp: end.inventory.resourcesByOwner[hero].sp,
    incomingHeroDamage: openingBalanceDistribution(hits.flatMap(e => e.payload.targetId === hero && typeof e.payload.damage === 'number' ? [e.payload.damage] : [])),
  } : undefined;
  return { end, outcome, error, feel, instrumentation: instrumentation?.finish(end, outcome), metrics: {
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

export function verifyOpeningBalanceReplay(record: Replay, candidate?: OpeningBalanceCandidate) {
  let state = createNecromanceGame(record.input);
  for (const command of record.route) state = applyNecromanceCommand(state, command, candidate).save;
  const startOk = record.startDigest === null || openingBalanceDigest(state) === record.startDigest;
  for (const command of record.branch) state = applyNecromanceCommand(state, command, candidate).save;
  return { startOk, endOk: openingBalanceDigest(state) === record.endDigest };
}

type Metrics = ReturnType<typeof evaluateOpeningBalanceBattle>['metrics'];
export type OpeningBalanceTrial = {
  seed: number; cell: typeof cells[number]; policy: OpeningBalancePolicy; outcome: string | null;
  instrumentation?: ReturnType<OpeningBattleInstrumentation['finish']>;
  feel?: NonNullable<ReturnType<typeof evaluateOpeningBalanceBattle>['feel']>;
  error?: string; startDigest?: string; endDigest: string; metrics?: Metrics; undead?: number; gearReady?: boolean; sharedBossStartDigest?: string; bossStartCombatRng?: number;
};

export function openingBalanceDistribution(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b), n = ordered.length;
  return { n, median: n ? (ordered[Math.floor((n - 1) / 2)] + ordered[Math.floor(n / 2)]) / 2 : null,
    p90: n ? ordered[Math.ceil(n * 0.9) - 1] : null };
}
const quantiles = (trials: OpeningBalanceTrial[]) => Object.fromEntries(
  (['ctb', 'heroDamage', 'partyDamage', 'sp', 'medicine', 'medicineBefore'] as const).map(key =>
    [key, openingBalanceDistribution(trials.flatMap(t => t.metrics ? [t.metrics[key]] : []))]),
);
const wins = (trials: OpeningBalanceTrial[]) => trials.filter(t => t.outcome === 'VICTORY');
const reached = (trials: OpeningBalanceTrial[]) => trials.filter(t => t.metrics);
const rate = (trials: OpeningBalanceTrial[]) => reached(trials).length ? wins(trials).length / reached(trials).length : null;

export function openingBalanceWinRateInterval(victories: number, n: number) {
  if (!n) return null;
  const p = victories / n;
  const z = 1.96, denominator = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / denominator;
  const radius = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / denominator;
  return { method: 'Wilson', confidence: 0.95, lower: Math.max(0, center - radius), upper: Math.min(1, center + radius) };
}

type IntegrityCheck = {
  seed: number; cell: OpeningBalanceTrial['cell']; policy: OpeningBalancePolicy;
  startOk: boolean; endOk: boolean; error?: string;
};

export function openingBalanceGates(trials: OpeningBalanceTrial[], replay: IntegrityCheck[]) {
  const checks: { id: string; status: 'PASS' | 'FAIL' | 'INSUFFICIENT' | 'NOT_APPLICABLE'; observed: unknown; threshold: unknown; reason?: string }[] = [];
  const select = (cell: OpeningBalanceTrial['cell'], policy: OpeningBalancePolicy) => trials.filter(t => t.cell === cell && t.policy === policy);
  const verdict = (test: boolean) => test ? 'PASS' : 'FAIL';
  const usable = (t: OpeningBalanceTrial) => ['VICTORY', 'DEFEAT', 'RETREAT'].includes(t.outcome ?? '') && t.gearReady;
  for (const cell of standards) {
    const spam = select(cell, 'spam'), skill = select(cell, 'skill');
    const winRate = rate(spam), skillWinRate = rate(skill);
    const a = cell.startsWith('A'), d = cell.startsWith('D');
    const cap = a ? 0.85 : 0.8, damageFloor = a || d ? null : 0.35;
    const damage = openingBalanceDistribution(wins(spam).map(t => t.metrics!.heroDamage / t.metrics!.heroMaxHp)).median;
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
    const median = (key: keyof typeof differences[number]) => openingBalanceDistribution(differences.map(diff => diff[key])).median;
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

type AuditOptions = {
  targets?: readonly (keyof typeof openingBalanceTargets)[];
  cache?: OpeningBalanceRouteCache;
  measureFeel?: boolean;
  allReplays?: boolean;
};
export function auditOpeningBalance(seeds: readonly number[] = openingBalanceSeeds, candidate?: OpeningBalanceCandidate, options?: AuditOptions) {
  const selectedCells = options?.targets ? cells.filter(cell => options.targets!.some(target => cell.startsWith(target + '/'))) : cells;
  if (!seeds.length || new Set(seeds).size !== seeds.length) throw new Error('Expected distinct audit seeds');
  const started = performance.now();
  const trials: OpeningBalanceTrial[] = [];
  const replayRecords = [];
  const replayChecks: IntegrityCheck[] = [];
  // The encoder invokes the decoder, replays the entire receipt history,
  // checks state equality, and emits the replay as canonical JSON.

  const bindings = new Map<string, unknown>();
  const preparation = [];
  const checkpointEvidence = [];
  const timings = { routeMs: 0, battleMs: 0, codecMs: 0 };
  for (const seed of seeds) {
    const verifier = candidate && options ? createOpeningBalanceSaveVerifier(candidate) : undefined;
    const roundTrip = (state: NecromanceSave, digest: string, retain: boolean) => verifier
      ? createHash('sha256').update(verifier(state, retain)).digest('hex') === digest
      : sha256(encodeNecromanceSave(state, candidate)) === digest;
    let timer = performance.now();
    const route = reachOpeningBalanceCheckpoints(seed, candidate, options?.cache, options?.targets);
    timings.routeMs += performance.now() - timer;
    const standard = route.purchases.get('standard') ?? [];
    preparation.push({ seed, purchases: standard });
    for (const cell of selectedCells) {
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
      try { startOk = roundTrip(save, startDigest, true); }
      catch (cause) { startError = String(cause); }
      timings.codecMs += performance.now() - timer;
      for (const policy of openingBalancePolicies) {
        timer = performance.now();
        const { end, outcome, error, metrics, feel, instrumentation } = evaluateOpeningBalanceBattle(save, policy, candidate, options?.measureFeel, true);
        timings.battleMs += performance.now() - timer;
        const endDigest = openingBalanceDigest(end);
        trials.push({ seed, cell, policy, outcome, error, startDigest, endDigest, metrics, instrumentation, undead, gearReady, sharedBossStartDigest, bossStartCombatRng, ...(feel && { feel }) });
        const representative = seed === seeds[0] && policy === 'skill';
        const lowHp = end.inventory.resourcesByOwner[end.identity.protagonistId].hp <= metrics.heroMaxHp * 0.2;
        if (options?.allReplays || representative || outcome !== 'VICTORY' || !gearReady || lowHp) {
          replayRecords.push({ seed, cell, policy, input: save.receipts.initial, route: save.receipts.commands,
            branch: end.receipts.commands.slice(save.receipts.commands.length), startDigest, endDigest,
            start: { wallet: save.inventory.wallet, equipment: save.inventory.equipment, progression: save.progression,
              ownership: save.ownership, actors: save.actors, resources: save.inventory.resourcesByOwner, board } });
        }
        timer = performance.now();
        const sameRoute = canonicalJson(end.receipts.initial) === canonicalJson(save.receipts.initial) &&
          canonicalJson(end.receipts.commands.slice(0, save.receipts.commands.length)) === canonicalJson(save.receipts.commands);
        let endOk = false, endError: string | undefined;
        try { endOk = roundTrip(end, endDigest, false); }
        catch (cause) { endError = String(cause); }
        replayChecks.push({ seed, cell, policy, startOk: startOk && sameRoute, endOk, error: startError ?? endError ?? (sameRoute ? undefined : 'Branch receipt prefix differs from its verified checkpoint') });
        timings.codecMs += performance.now() - timer;
      }
    }
  }
  const summaries = selectedCells.flatMap(cell => openingBalancePolicies.map(policy => {
    const group = trials.filter(t => t.cell === cell && t.policy === policy), victories = wins(group);
    const count = (outcome: string) => group.filter(t => t.outcome === outcome).length;
    return { cell, policy, requested: group.length, reached: reached(group).length, wins: victories.length,
      losses: count('DEFEAT'), retreats: count('RETREAT'), aborts: count('ABORT'), errors: count('ERROR'),
      unreached: count('UNREACHED'), winRate: rate(group), winRateInterval: openingBalanceWinRateInterval(victories.length, reached(group).length), all: quantiles(group), victories: quantiles(victories) };
  }));
  const checks = openingBalanceGates(trials, replayChecks);
  const completed = trials.filter(t => ['VICTORY', 'DEFEAT', 'RETREAT'].includes(t.outcome ?? '')).length;
  const summary = {
    schemaVersion: '1.0.0', auditVersion,
    contract: { seeds, cells: selectedCells, policies: openingBalancePolicies, targets: openingBalanceTargets, battleCommandLimit: 300,
      preparationPolicy: 'reactive', firstReturnVersion: NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
      damageScope: 'Direct hits from ACTION_RESOLVED; excludes DoT', medicineScope: 'Battle delta and cumulative route usage' },
    bindings: Object.fromEntries(bindings), masterDataDigest: MASTER_PROVENANCE.masterDataDigest,
    requested: selectedCells.length * openingBalancePolicies.length * seeds.length, completed,
    elapsedMs: performance.now() - started, summaries, checks, diagnostics: { timings, preparation, checkpoints: checkpointEvidence },
    passed: checks.every(check => check.status === 'PASS' || check.status === 'NOT_APPLICABLE'),
  };
  return { summary, trials, replayRecords };
}
