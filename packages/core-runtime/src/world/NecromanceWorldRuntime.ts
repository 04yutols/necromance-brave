import { NECROMANCE_SUPPLY_VERSION, NECROMANCE_WORLD_VERSION, NecromanceOpeningRules, NecromanceSupplyRules,
  NecromanceWorldRules as Rules } from '@necromance/cardinal-engine';
import { advanceNecromanceSupply, createNecromanceSupply, projectNecromanceSupplyAtB0 } from './NecromanceSupplyRuntime.js';
import type { NecromanceSupplyState } from './NecromanceSupplyRuntime.js';
import type { Command, NecromanceSave, Operation } from '../necromance/NecromanceState.js';
import { emitNecromanceEvent as emit, stableId } from '../necromance/NecromanceRuntime.js';
import { fail, integer } from '../necromance/NecromanceValidation.js';

const T = Rules.snapshot();
const maxSupplyTick = NecromanceSupplyRules.snapshot().maxHorizon;
export interface NecromanceWorldState {
  tick: number;
  ctbCarry: number;
  manualPause: boolean;
  supply: NecromanceSupplyState;
  observation: { resultId: string; observedAtTick: number; ownerId: string } | null;
  optional: { status: 'WON' | 'LOST' | 'ALREADY_CLAIMED' | 'EXPIRED'; resultId: string; quantity: number } | null;
}
export const hasNecromanceWorld = (s: NecromanceSave) => s.rules.rulesetVersion === NECROMANCE_WORLD_VERSION;
export function initializeNecromanceWorld(s: NecromanceSave) {
  s.schemaVersion = '1.3.0';
  s.world = { tick: 0, ctbCarry: 0, manualPause: false, observation: null, optional: null,
    supply: createNecromanceSupply({ worldId: s.worldId, seed: s.identity.seed, rulesVersion: NECROMANCE_SUPPLY_VERSION }) };
}

export function canClaimOpeningSalvage(s: NecromanceSave) {
  return Boolean(s.world && !s.world.optional && s.expedition.siteId === 'D1_ENTRY' && s.story?.results.NBO_FIRST && s.story.results.NBO_DECIDE &&
    !s.ownership.opportunities.some(item => item.choice === null) && (!s.combat || s.combat.phase === 'SETTLED'));
}

function b0Report(s: NecromanceSave) {
  return s.expedition.siteId === 'B0' && s.world ? projectNecromanceSupplyAtB0(s.world.supply).report : null;
}
export function resolveNecromanceWorldOperation(s: NecromanceSave, c: Command) {
  const op = c.operation;
  if (!op.kind.startsWith('WORLD_')) return false;
  if (!s.world) fail('WORLD_RUNTIME_REQUIRED');
  switch (op.kind) {
    case 'WORLD_SET_PAUSE':
      if (typeof op.paused !== 'boolean') fail('INVALID_BOOLEAN');
      s.world.manualPause = op.paused;
      return true;
    case 'WORLD_WAIT':
      integer(op.ticks, 1, T.maxWaitTicks);
      if (s.expedition.location !== 'SAFE' || s.combat && s.combat.phase !== 'SETTLED') fail('SAFE_POINT_REQUIRED');
      return true;
    case 'WORLD_CLAIM_SALVAGE':
      if (!canClaimOpeningSalvage(s)) fail('OPTIONAL_CLAIM_UNAVAILABLE');
      return true;
    case 'WORLD_OBSERVE_SUPPLY': {
      const report = b0Report(s);
      if (!report || s.world.observation?.resultId === report.resultId) fail('NO_NEW_SUPPLY_REPORT');
      const ownerId = s.identity.protagonistId;
      s.world.observation = { resultId: report.resultId, observedAtTick: s.world.tick, ownerId };
      emit(s, c, 'WORLD_SUPPLY_OBSERVED', { resultId: report.resultId, observedAtTick: s.world.tick, ownerId });
      return true;
    }
    default: return fail('UNKNOWN_OPERATION');
  }
}

function returnDistance(s: NecromanceSave) {
  const visited = new Set(s.expedition.visitedSiteIds), queue = [{ site: s.expedition.siteId!, distance: 0 }];
  const seen = new Set([s.expedition.siteId!]);
  const edges = NecromanceOpeningRules.snapshot().edges;
  for (const { site, distance } of queue) {
    if (site === 'B0') return distance;
    for (const edge of edges) {
      const next = edge.a === site ? edge.b : edge.b === site ? edge.a : null;
      if (next && visited.has(next) && !seen.has(next) && s.story!.facts[edge.requiresFact]) {
        seen.add(next); queue.push({ site: next, distance: distance + 1 });
      }
    }
  }
  return fail('RETURN_ROUTE_UNKNOWN');
}
function actionTicks(before: NecromanceSave, op: Operation) {
  switch (op.kind) {
    case 'OPENING_MOVE': return T.movementTicks;
    case 'RETURN': return returnDistance(before) * T.movementTicks;
    case 'OPENING_INVESTIGATE': return T.investigationTicks;
    case 'ACQUIRE': return T.handlingTicks;
    case 'TRAIN': case 'RECOVER': case 'RECONSTRUCT': case 'CATCH_UP': return T.preparationTicks;
    case 'WORLD_WAIT': return op.ticks;
    case 'WORLD_CLAIM_SALVAGE': return T.optionalTravelTicks;
    default: return 0;
  }
}

export function settleNecromanceWorld(before: NecromanceSave, s: NecromanceSave, c: Command) {
  if (!before.world || !s.world) return;
  const world = s.world, op = c.operation;
  const newCombat = s.combat;
  const priorCtb = before.combat?.encounterId === newCombat?.encounterId ? before.combat?.count ?? 0 : 0;
  const nextCtb = newCombat?.count ?? 0;
  const converted = NecromanceSupplyRules.ctbElapsed(priorCtb, nextCtb, world.ctbCarry);
  const elapsed = actionTicks(before, op) + converted.ticks;
  const battleAction = ['OPENING_ENCOUNTER', 'ACT', 'ACT_TACTICAL', 'ACT_FORM', 'ADVANCE', 'RETREAT'].includes(op.kind);
  if (elapsed || battleAction) {
    if (world.manualPause) fail('WORLD_MANUALLY_PAUSED');
    if (before.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
  }
  world.ctbCarry = converted.carry;
  integer(world.tick + elapsed);
  world.tick += elapsed;
  const claim = op.kind === 'WORLD_CLAIM_SALVAGE';
  if (claim && world.tick >= T.optionalExpiresAt) {
    const resultId = stableId('world_optional_expired', s.worldId, c.commandId);
    world.optional = { status: 'EXPIRED', resultId, quantity: 0 };
    emit(s, c, 'WORLD_OPTIONAL_RESULT', { ...world.optional, ownerId: s.identity.protagonistId, tick: world.tick });
  }
  const activeClaim = claim && !world.optional;
  const due = world.supply.due;
  if (activeClaim || due !== null && due <= world.tick) {
    const result = advanceNecromanceSupply(world.supply, { commandId: c.commandId,
      expectedRevision: world.supply.revision, throughTick: Math.min(world.tick, maxSupplyTick),
      ...(activeClaim ? { rivalId: s.identity.protagonistId } : {}) });
    world.supply = result.state;
    if (activeClaim) {
      const entry = world.supply.events.find(event => event.kind === 'OPTIONAL_CLAIM_RESOLVED' && result.resultIds.includes(event.resultId));
      if (!entry) fail('WORLD_CLAIM_RESULT_MISSING');
      const status = entry.payload.status;
      if (status !== 'WON' && status !== 'LOST' && status !== 'ALREADY_CLAIMED' && status !== 'EXPIRED') fail('WORLD_CLAIM_RESULT_INVALID');
      world.optional = { status, resultId: entry.resultId, quantity: Number(entry.payload.quantity) };
      emit(s, c, 'WORLD_OPTIONAL_RESULT', { ...world.optional, ownerId: s.identity.protagonistId, tick: world.tick });
    }
  }
}

export function projectNecromanceWorld(s: NecromanceSave) {
  const world = s.world;
  if (!world) fail('WORLD_RUNTIME_REQUIRED');
  const atB0 = s.expedition.siteId === 'B0';
  const current = atB0 ? projectNecromanceSupplyAtB0(world.supply) : null;
  return {
    scope: 'OPENING_WORLD_PLAYER_VIEW', tick: world.tick, ctbCarry: world.ctbCarry,
    pauseReasons: [...(world.manualPause ? ['MANUAL'] : []), ...(s.presentation?.narrative?.cursor ? ['READING'] : []),
      ...(s.combat?.phase === 'WAITING_INPUT' ? ['INPUT_WAIT'] : [])],
    b0Stock: current?.stock ?? null, reportAvailable: !!current?.report && current.report.resultId !== world.observation?.resultId,
    report: current?.report && current.report.resultId === world.observation?.resultId ? { ...current.report, ...world.observation } : null,
    optional: structuredClone(world.optional), stateChanged: false,
  };
}
