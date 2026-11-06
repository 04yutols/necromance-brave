import { NECROMANCE_SUPPLY_VERSION, NecromanceSupplyRules as Rules, NecromanceExecutionRules as Combat,
  SeededPRNG, canonicalJson, executionTuning, NecromanceWorldRules } from '@necromance/cardinal-engine';
import { digest, exact, fail, identifier, integer, strictJson } from '../necromance/NecromanceValidation.js';
import type { NecromanceSave } from '../necromance/NecromanceState.js';
import { stableId } from '../necromance/NecromanceRuntime.js';

const T = Rules.snapshot();
type Stage = 'PREPARE' | 'DEPART' | 'SURVEY' | 'ENTER' | 'ENGAGE' | 'BATTLE' | 'COLLECT' | 'LEAVE' | 'RETURN' | 'TRADE' | 'DONE' | 'STRANDED';
type Site = 'B0' | 'D1_ENTRY' | typeof T.yard;
type Manifest = ReturnType<typeof Rules.generate>;
type Member = Pick<Manifest['crew'][number], 'role' | 'level' | 'name' | 'stats' | 'attackWait' | 'carrying' | 'weaponDepth'> & { id: string; hp: number };
type Combatant = Member | { id: string; hp: number; stats: Manifest['encounter']; attackWait: number };
type Fight = {
  enemy: Extract<Combatant, { stats: Manifest['encounter'] }>; next: Record<string, number>; count: number;
  actions: number; rng: number; outcome: 'VICTORY' | 'RETREAT' | 'INCAPACITATED' | null;
};
type SupplyEventKind = 'PROVISIONS_BOUGHT' | 'ROUTE_REACHED' | 'PASSAGE_SURVEYED' | 'ENCOUNTER_STARTED' |
  'STRIKE' | 'MEDICINE_USED' | 'ENCOUNTER_SETTLED' | 'CARGO_RECOVERED' | 'DELIVERED' | 'JOB_ENDED' | 'OPTIONAL_CLAIM_RESOLVED';

export interface NecromanceSupplyInput { worldId: string; seed: number; rulesVersion: string }
export interface NecromanceSupplyCommand { commandId: string; expectedRevision: number; throughTick: number; rivalId?: string }
interface SupplyEvent {
  resultId: string; definitionId: string; instanceId: string; scope: 'FACTION_JOB' | 'SHARED_OPTIONAL'; ownerId: string;
  occurrence: 1; participants: string[]; causalResultIds: string[]; tick: number; kind: SupplyEventKind;
  payload: Record<string, string | number | string[] | null>;
}
export interface NecromanceSupplyState {
  kind: 'NECROMANCE_SUPPLY'; schemaVersion: '1.0.0'; rules: ReturnType<typeof Rules.binding>; initial: NecromanceSupplyInput;
  revision: number; acceptedThrough: number; due: number | null; stage: Stage; site: Site;
  faction: { id: string; jobId: string; crew: Member[]; wallet: number; rations: number; medicines: number; cargo: number };
  optional: { id: string; remaining: number; route: 'UNSURVEYED' | 'PASSABLE' | 'BLOCKED' };
  market: { treasury: number; rations: number; medicines: number; salvage: number };
  knownSites: Site[]; fight: Fight | null; carry: number; events: SupplyEvent[];
  receipts: { command: NecromanceSupplyCommand; digest: string; resultIds: string[] }[];
}

export function createNecromanceSupply(input: NecromanceSupplyInput): NecromanceSupplyState {
  exact(input, ['worldId', 'seed', 'rulesVersion']);
  identifier(input.worldId); integer(input.seed, 0, 0xffffffff);
  if (input.rulesVersion !== NECROMANCE_SUPPLY_VERSION) fail('UNSUPPORTED_SUPPLY_RULESET');
  const generated = Rules.generate(input.seed, input.worldId), id = stableId('supply_team', input.worldId);
  return { kind: 'NECROMANCE_SUPPLY', schemaVersion: '1.0.0', rules: Rules.binding(), initial: structuredClone(input),
    revision: 0, acceptedThrough: 0, due: T.durations.preparation, stage: 'PREPARE', site: 'B0',
    faction: { id, jobId: stableId('supply_job', id, T.jobId), wallet: generated.wallet, rations: 0, medicines: 0, cargo: 0,
      crew: generated.crew.map(({ levels: _levels, ...member }) => ({ ...member, id: stableId('supply_member', id, member.role), hp: member.stats.maxHp })) },
    optional: { id: stableId('supply_yard', input.worldId, T.objectiveId), remaining: generated.optionalStock, route: 'UNSURVEYED' },
    market: { treasury: generated.treasury, rations: T.vendorRations, medicines: T.vendorMedicines, salvage: 0 },
    knownSites: ['B0', 'D1_ENTRY'], fight: null, carry: 0, events: [], receipts: [] };
}

/** Seed the independent faction from an existing normal opening without touching the player's state. */
export function createNecromanceSupplyForOpening(opening: NecromanceSave) {
  const binding = Rules.binding();
  if (opening.rules.rulesetVersion !== binding.openingVersion || opening.rules.rulesDigest !== binding.openingDigest ||
    opening.receipts.initial.purpose !== undefined) fail('SUPPLY_REQUIRES_NORMAL_OPENING');
  return createNecromanceSupply({ worldId: opening.worldId, seed: opening.identity.seed, rulesVersion: binding.version });
}

function record(state: NecromanceSupplyState, tick: number, kind: SupplyEventKind, payload: SupplyEvent['payload'] = {}, participants?: string[], ownerId = state.faction.id) {
  const faction = state.faction, optional = kind === 'CARGO_RECOVERED' || kind === 'OPTIONAL_CLAIM_RESOLVED';
  const previous = state.events.at(-1);
  state.events.push({ resultId: stableId('supply_result', faction.jobId, state.events.length + 1),
    definitionId: optional ? T.objectiveId : T.jobId, instanceId: optional ? state.optional.id : faction.jobId,
    scope: optional ? 'SHARED_OPTIONAL' : 'FACTION_JOB', ownerId, occurrence: 1,
    participants: participants ?? faction.crew.filter(member => member.hp > 0).map(member => member.id),
    causalResultIds: previous ? [previous.resultId] : [], tick, kind, payload });
}

function schedule(state: NecromanceSupplyState, stage: Stage, tick: number, ticks: number) {
  state.stage = stage;
  state.due = tick + ticks;
}
function move(state: NecromanceSupplyState, to: Site, tick: number, ration = false) {
  if (!state.knownSites.includes(to)) fail('SUPPLY_ROUTE_UNKNOWN');
  if (ration) {
    if (state.faction.rations < 1) fail('SUPPLY_RATION_REQUIRED');
    state.faction.rations--;
  }
  const from = state.site;
  state.site = to;
  record(state, tick, 'ROUTE_REACHED', { from, to, rationsSpent: ration ? 1 : 0 });
}

function turn(state: NecromanceSupplyState) {
  const fight = state.fight!;
  return [...state.faction.crew, fight.enemy].filter(actor => actor.hp > 0)
    .sort((a, b) => fight.next[a.id] - fight.next[b.id] || (a.id < b.id ? -1 : 1))[0];
}
function queueTurn(state: NecromanceSupplyState, tick: number) {
  const fight = state.fight!, next = turn(state);
  schedule(state, 'BATTLE', tick, Rules.ctbElapsed(fight.count, fight.next[next.id], state.carry).ticks);
}

function settle(state: NecromanceSupplyState, tick: number, outcome: NonNullable<Fight['outcome']>) {
  state.fight!.outcome = outcome;
  record(state, tick, 'ENCOUNTER_SETTLED', { outcome, ctb: state.fight!.count, actions: state.fight!.actions });
  if (outcome === 'INCAPACITATED') {
    record(state, tick, 'JOB_ENDED', { outcome: 'STRANDED' });
    state.stage = 'STRANDED'; state.due = null;
  } else if (outcome === 'VICTORY') schedule(state, 'COLLECT', tick, T.durations.collecting);
  else schedule(state, 'LEAVE', tick, T.durations.yard);
}

function fightTurn(state: NecromanceSupplyState, tick: number) {
  const fight = state.fight!, actor = turn(state), next = fight.next[actor.id];
  state.carry = Rules.ctbElapsed(fight.count, next, state.carry).carry;
  fight.count = next;
  if (++fight.actions > T.maxBattleActions) fail('SUPPLY_SIMULATION_FAULT');
  const crew = state.faction.crew.filter(member => member.hp > 0);
  const wounded = crew.filter(member => member.hp * 10000 <= member.stats.maxHp * T.medicineAtHpBps)
    .sort((a, b) => a.hp * b.stats.maxHp - b.hp * a.stats.maxHp)[0];
  const isEnemy = actor.id === fight.enemy.id;
  let wait = actor.attackWait;
  if (!isEnemy && wounded && state.faction.medicines > 0) {
    state.faction.medicines--;
    const hpBefore = wounded.hp;
    wounded.hp = Math.min(wounded.stats.maxHp, wounded.hp + Math.floor(wounded.stats.maxHp / T.medicineHealDivisor));
    record(state, tick, 'MEDICINE_USED', { actorId: actor.id, targetId: wounded.id, restored: wounded.hp - hpBefore, ctb: fight.count }, [actor.id]);
    wait = T.treatmentWait;
  } else if (!isEnemy && crew.every(member => member.hp * 10000 <= member.stats.maxHp * T.retreatAtHpBps)) {
    settle(state, tick, 'RETREAT');
    return;
  } else {
    const rng = new SeededPRNG(fight.rng);
    const target = isEnemy ? rng.pick(crew) : fight.enemy;
    const roll = rng.nextInt(executionTuning.damageMinBps, executionTuning.damageMaxBps);
    const damage = Math.min(target.hp, Combat.damage(actor.stats.atk, target.stats.def, roll));
    target.hp -= damage;
    fight.rng = rng.getState();
    record(state, tick, 'STRIKE', { actorId: actor.id, targetId: target.id, roll, damage, remainingHp: target.hp, ctb: fight.count }, [actor.id, target.id]);
    if (fight.enemy.hp === 0) { settle(state, tick, 'VICTORY'); return; }
    if (crew.every(member => member.hp === 0)) { settle(state, tick, 'INCAPACITATED'); return; }
  }
  fight.next[actor.id] = next + Combat.wait(wait, actor.stats.agi);
  queueTurn(state, tick);
}

function step(state: NecromanceSupplyState, tick: number) {
  const f = state.faction, m = state.market;
  switch (state.stage) {
    case 'PREPARE': {
      const price = Rules.provisionPrice();
      const rations = Math.min(T.reserveRations, m.rations, Math.floor(f.wallet / price));
      if (rations < T.reserveRations) {
        record(state, tick, 'JOB_ENDED', { outcome: 'PROVISIONS_UNAVAILABLE' });
        state.stage = 'DONE'; state.due = null; break;
      }
      const medicines = m.medicines > 0 && f.wallet >= (rations + 1) * price ? 1 : 0;
      const col = (rations + medicines) * price;
      f.wallet -= col; m.treasury += col; f.rations += rations; m.rations -= rations;
      f.medicines += medicines; m.medicines -= medicines;
      record(state, tick, 'PROVISIONS_BOUGHT', { rations, medicines, col });
      schedule(state, 'DEPART', tick, T.durations.route); break;
    }
    case 'DEPART': move(state, 'D1_ENTRY', tick, true); schedule(state, 'SURVEY', tick, T.durations.survey); break;
    case 'SURVEY': {
      const access = Rules.generate(state.initial.seed, state.initial.worldId).yardAccess;
      state.optional.route = access;
      record(state, tick, 'PASSAGE_SURVEYED', { from: 'D1_ENTRY', to: T.yard, status: access });
      if (access === 'PASSABLE') {
        state.knownSites.push(T.yard);
        schedule(state, 'ENTER', tick, T.durations.yard);
      } else schedule(state, 'RETURN', tick, T.durations.route);
      break;
    }
    case 'ENTER': move(state, T.yard, tick); schedule(state, 'ENGAGE', tick, T.durations.preparation); break;
    case 'ENGAGE': {
      const generated = Rules.generate(state.initial.seed, state.initial.worldId), stats = generated.encounter;
      const enemy = { id: stableId('supply_guard', state.optional.id), hp: stats.maxHp, stats, attackWait: executionTuning.enemyWait };
      const next = Object.fromEntries([...f.crew, enemy].map(actor => [actor.id, Combat.wait(actor.attackWait, actor.stats.agi)]));
      state.fight = { enemy, next, count: 0, actions: 0, rng: generated.combatSeed, outcome: null };
      record(state, tick, 'ENCOUNTER_STARTED', { enemyId: enemy.id, speciesId: stats.speciesId, rank: stats.rank });
      queueTurn(state, tick); break;
    }
    case 'BATTLE': fightTurn(state, tick); break;
    case 'COLLECT': {
      const capacity = f.crew.filter(member => member.hp > 0).reduce((sum, member) => sum + member.carrying, 0);
      const quantity = Math.min(capacity, state.optional.remaining);
      state.optional.remaining -= quantity; f.cargo += quantity;
      if (quantity) record(state, tick, 'CARGO_RECOVERED', { quantity, remaining: state.optional.remaining, capacity });
      schedule(state, 'LEAVE', tick, T.durations.yard); break;
    }
    case 'LEAVE': move(state, 'D1_ENTRY', tick); schedule(state, 'RETURN', tick, T.durations.route); break;
    case 'RETURN': move(state, 'B0', tick, true); schedule(state, 'TRADE', tick, T.durations.trade); break;
    case 'TRADE': {
      const unitPrice = Rules.salvagePrice(), quantity = Math.min(f.cargo, Math.floor(m.treasury / unitPrice));
      const col = quantity * unitPrice;
      f.cargo -= quantity; m.salvage += quantity; m.treasury -= col; f.wallet += col;
      if (quantity) record(state, tick, 'DELIVERED', { quantity, col, stock: m.salvage });
      record(state, tick, 'JOB_ENDED', { outcome: state.fight?.outcome ?? 'PASSAGE_BLOCKED', stock: m.salvage, remaining: state.optional.remaining });
      state.stage = 'DONE'; state.due = null; break;
    }
    default: fail('INVALID_SUPPLY_SCHEDULE');
  }
}

function rivalClaim(state: NecromanceSupplyState, rivalId: string, tick: number) {
  const prior = state.events.find(event => event.kind === 'CARGO_RECOVERED' || event.kind === 'OPTIONAL_CLAIM_RESOLVED' && event.payload.winnerId);
  const expiresAt = NecromanceWorldRules.snapshot().optionalExpiresAt;
  const contenders = tick >= expiresAt || prior ? [] : [rivalId];
  if (contenders.length && state.due === tick && state.stage === 'COLLECT') contenders.push(state.faction.id);
  const claim = contenders.length ? NecromanceWorldRules.chooseClaim(state.initial.seed, state.optional.id, tick, contenders) :
    { candidates: [], winnerId: null };
  const quantity = claim.winnerId === rivalId ? state.optional.remaining : 0;
  state.optional.remaining -= quantity;
  record(state, tick, 'OPTIONAL_CLAIM_RESOLVED', { candidates: claim.candidates, winnerId: claim.winnerId, quantity,
    status: tick >= expiresAt ? 'EXPIRED' : prior ? 'ALREADY_CLAIMED' : claim.winnerId === rivalId ? 'WON' : 'LOST',
    expiresAt, causalLayer: 0, attempt: 1, priorResultId: prior?.resultId ?? null }, [rivalId], rivalId);
}

/** A caller supplies the already accepted horizon. The crew never extends it. */
export function advanceNecromanceSupply(state: NecromanceSupplyState, command: NecromanceSupplyCommand) {
  const hasRival = Object.hasOwn(command, 'rivalId');
  exact(command, ['commandId', 'expectedRevision', 'throughTick', ...(hasRival ? ['rivalId'] : [])]);
  if (hasRival) {
    identifier(command.rivalId);
    if (command.rivalId === state.faction.id) fail('INVALID_SUPPLY_RIVAL');
  }
  identifier(command.commandId); integer(command.expectedRevision); integer(command.throughTick, 1, T.maxHorizon);
  const hash = digest(command), existing = state.receipts.find(receipt => receipt.command.commandId === command.commandId);
  if (existing) {
    if (existing.digest !== hash) fail('ID_CONFLICT');
    return { state, resultIds: [...existing.resultIds] };
  }
  if (state.revision !== command.expectedRevision) fail('REVISION_CONFLICT');
  if (command.throughTick <= state.acceptedThrough) fail('SUPPLY_HORIZON_NOT_ADVANCED');
  if (state.revision >= T.maxCommands) fail('SUPPLY_HISTORY_LIMIT');
  const next = structuredClone(state), start = next.events.length;
  const until = command.throughTick;
  if (command.rivalId) {
    // Settlement at the arrival tick precedes the exclusive claim, then the
    // winning crew can collect. A completed previous tick is never reopened.
    while (next.due !== null && (next.due < until || next.due === until && next.stage !== 'COLLECT')) step(next, next.due);
    rivalClaim(next, command.rivalId, until);
  }
  while (next.due !== null && next.due <= until) step(next, next.due);
  next.acceptedThrough = command.throughTick; next.revision++;
  const resultIds = next.events.slice(start).map(event => event.resultId);
  next.receipts.push({ command: structuredClone(command), digest: hash, resultIds });
  return { state: next, resultIds: [...resultIds] };
}

export function decodeNecromanceSupply(raw: unknown): NecromanceSupplyState {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (new TextEncoder().encode(raw).length > 33554432) fail('SAVE_TOO_LARGE');
    try { value = JSON.parse(raw); } catch { fail('CORRUPT_SAVE'); }
  }
  const json = strictJson(value);
  if (!value || typeof value !== 'object' || !('kind' in value) || value.kind !== 'NECROMANCE_SUPPLY') fail('UNSUPPORTED_SUPPLY_SAVE');
  const candidate = value as NecromanceSupplyState;
  if (candidate.schemaVersion !== '1.0.0' || !Array.isArray(candidate.receipts) || candidate.receipts.length > T.maxCommands) fail('UNSUPPORTED_SUPPLY_SAVE');
  let replay = createNecromanceSupply(candidate.initial);
  for (const receipt of candidate.receipts) {
    exact(receipt, ['command', 'digest', 'resultIds']);
    replay = advanceNecromanceSupply(replay, receipt.command as NecromanceSupplyCommand).state;
  }
  if (canonicalJson(replay) !== json) fail('SUPPLY_REPLAY_MISMATCH');
  return replay;
}
export const encodeNecromanceSupply = (state: NecromanceSupplyState) => strictJson(decodeNecromanceSupply(state));

/** B0 sees deposited inventory, cancelled departures, and reports brought back by the crew. */
export function projectNecromanceSupplyAtB0(state: NecromanceSupplyState) {
  const result = state.events.find(event => event.kind === 'JOB_ENDED' && event.payload.outcome !== 'STRANDED');
  return { stock: state.market.salvage, report: result && state.site === 'B0' ? {
    resultId: result.resultId, tick: result.tick, outcome: result.payload.outcome,
    passage: state.optional.route, remainingOptionalCargo: result.payload.remaining ?? null,
  } : null };
}
