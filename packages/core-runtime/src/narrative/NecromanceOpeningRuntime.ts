import { NecromanceOpeningRules as R, NECROMANCE_OPENING_VERSION, NECROMANCE_NARRATIVE_VERSION, isNecromanceWorldVersion,
  hasNecromanceCycleRewards, necromanceCycleRules } from '@necromance/cardinal-engine';
import type { OpeningSiteId } from '@necromance/cardinal-engine';
import type { NecromanceSave, Command, Operation, Opportunity } from '../necromance/NecromanceState.js';
import { stableId, emitNecromanceEvent as emit } from '../necromance/NecromanceRuntime.js';
import { fail } from '../necromance/NecromanceValidation.js';

export const hasOpeningRuntime = (s: NecromanceSave) => [NECROMANCE_OPENING_VERSION, NECROMANCE_NARRATIVE_VERSION].includes(s.rules.rulesetVersion) || isNecromanceWorldVersion(s.rules.rulesetVersion);
export function initializeOpening(s: NecromanceSave) {
  s.schemaVersion = '1.1.0';
  s.expedition.siteId = 'B0'; s.expedition.visitedSiteIds = ['B0']; s.expedition.registeredSafeSiteIds = ['B0'];
  s.story = { version: NECROMANCE_OPENING_VERSION, results: {}, facts: {}, firstOpportunityId: null, activeEncounterId: null, encounters: {} };
  s.knowledge = { factsByViewer: { [s.identity.protagonistId]: { NB_FACT_BOUND_FRIEND: {
    sourceResultId: stableId('initial_identity', s.worldId), observationId: stableId('initial_knowledge', s.worldId), observedByCommandId: null, observedAtRevision: 0 } } } };
  s.presentation = { acknowledgedResultIds: [] };
}
const known = (s: NecromanceSave, id: string) => Object.hasOwn(s.knowledge!.factsByViewer[s.identity.protagonistId], id);
function requireFacts(s: NecromanceSave, ids: readonly string[]) { if (ids.some(id => !known(s, id))) fail('STORY_PREREQUISITE_REQUIRED'); }
function idle(s: NecromanceSave) {
  if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE');
  if (s.ownership.opportunities.some(o => o.choice === null)) fail('ACQUISITION_CHOICE_REQUIRED');
}
function commit(s: NecromanceSave, c: Command, eventId: string, evidence: string[] = []) {
  if (s.story!.results[eventId]) fail('STORY_ALREADY_RESOLVED');
  const definition = R.event(eventId); requireFacts(s, definition.requires);
  const ownerId = s.identity.protagonistId, resultId = stableId('story_result', s.worldId, eventId);
  const causalResultIds = [...new Set([...definition.requires.map(id => s.knowledge!.factsByViewer[ownerId][id].sourceResultId), ...evidence])];
  s.story!.results[eventId] = { resultId, definitionId: eventId, instanceId: stableId('story_instance', s.worldId, eventId), scope: 'PERSONAL_STORY',
    ownerId, occurrence: 1, participants: [ownerId], causeCommandId: c.commandId, causalResultIds };
  emit(s, c, 'STORY_RESULT_COMMITTED', { resultId, definitionId: eventId, ownerId, causalResultIds });
  for (const factId of definition.grants) {
    s.story!.facts[factId] = { ownerId, resultId };
    const observationId = stableId('observation', resultId, ownerId, factId);
    s.knowledge!.factsByViewer[ownerId][factId] = { sourceResultId: resultId, observationId, observedByCommandId: c.commandId, observedAtRevision: s.revision + 1 };
    emit(s, c, 'KNOWLEDGE_RECORDED', { ownerId, factId, resultId, observationId });
  }
}
function commitIfAbsent(s: NecromanceSave, c: Command, eventId: string, evidence: string[] = []) { if (!s.story!.results[eventId]) commit(s, c, eventId, evidence); }
function enter(s: NecromanceSave, c: Command, destinationId: OpeningSiteId) {
  const destination = R.site(destinationId), from = s.expedition.siteId!;
  if (!destination.safe && s.expedition.location === 'SAFE') {
    if (s.inventory.resourcesByOwner[s.identity.protagonistId].hp <= 0) fail('RECOVERY_REQUIRED');
    if (s.ownership.deployedIds.some(id => s.actors.undeadById[id].dispersedExpeditionId !== null)) fail('RECONSTRUCTION_REQUIRED');
    s.expedition.id = stableId('expedition', s.worldId, ++s.expedition.serial); s.combat = null;
  }
  s.expedition.siteId = destinationId; s.expedition.location = destination.safe ? 'SAFE' : 'FIELD';
  if (destination.safe) s.expedition.id = null;
  if (!s.expedition.visitedSiteIds!.includes(destinationId)) s.expedition.visitedSiteIds!.push(destinationId);
  const moveResultId = stableId('route_result', s.worldId, c.commandId);
  emit(s, c, 'ROUTE_REACHED', { resultId: moveResultId, ownerId: s.identity.protagonistId, from, destinationId, depth: destination.depth });
  if (destinationId === 'D1_ENTRY') commitIfAbsent(s, c, 'NBO_EDGE', [moveResultId]);
  if (destinationId === 'D1_SAFE') {
    if (!s.expedition.registeredSafeSiteIds!.includes(destinationId)) s.expedition.registeredSafeSiteIds!.push(destinationId);
    s.progression.highestSafeDepth = Math.max(s.progression.highestSafeDepth, 1);
    if (!s.expedition.registeredSafeDepths.includes(1)) s.expedition.registeredSafeDepths.push(1);
    commitIfAbsent(s, c, 'NBO_PREPARE', [moveResultId]);
  }
  if (destinationId === 'B0' && known(s, 'NBO_PASSAGE_CONFIRMED')) commitIfAbsent(s, c, 'NBO_RETURN', [moveResultId]);
}
type BeginEncounter = (s: NecromanceSave, c: Command, op: Extract<Operation, { kind: 'ENCOUNTER' | 'TACTICAL_ENCOUNTER' }>) => void;
export function resolveOpeningOperation(s: NecromanceSave, c: Command, beginEncounter: BeginEncounter): boolean {
  const op = c.operation;
  if (['DEPART', 'ENCOUNTER', 'TACTICAL_ENCOUNTER'].includes(op.kind)) fail('OPENING_ROUTE_OPERATION_REQUIRED');
  switch (op.kind) {
    case 'OPENING_BEGIN': {
      idle(s); if (s.expedition.siteId !== 'B0') fail('WRONG_STORY_LOCATION'); commit(s, c, 'NBO_BEGIN'); return true;
    }
    case 'OPENING_MOVE': {
      idle(s); const destination = R.site(op.destinationId);
      const edge = R.snapshot().edges.find(e => e.a === s.expedition.siteId && e.b === destination.id || e.b === s.expedition.siteId && e.a === destination.id);
      if (!edge) fail('ROUTE_NOT_CONNECTED'); requireFacts(s, [edge.requiresFact]);
      enter(s, c, destination.id); return true;
    }
    case 'RETURN': {
      idle(s); if (s.expedition.siteId === 'B0') fail('NOT_ON_EXPEDITION');
      const reachable = new Set<string>([s.expedition.siteId!]); let changed = true;
      while (changed) { changed = false; for (const edge of R.snapshot().edges) {
        if (!known(s, edge.requiresFact) || !s.expedition.visitedSiteIds!.includes(edge.a) || !s.expedition.visitedSiteIds!.includes(edge.b)) continue;
        if (reachable.has(edge.a) && !reachable.has(edge.b)) { reachable.add(edge.b); changed = true; }
        if (reachable.has(edge.b) && !reachable.has(edge.a)) { reachable.add(edge.a); changed = true; }
      } }
      if (!reachable.has('B0')) fail('RETURN_ROUTE_UNKNOWN'); enter(s, c, 'B0'); return true;
    }
    case 'OPENING_INVESTIGATE': {
      idle(s); const investigation = R.investigation(op.investigationId);
      if (investigation.siteId !== s.expedition.siteId) fail('WRONG_STORY_LOCATION');
      const evidence = investigation.eventId === 'NBO_REMNANT' ? [s.story!.results.NBO_GUARDIAN?.resultId].filter((id): id is string => Boolean(id)) : [];
      commit(s, c, investigation.eventId, evidence); return true;
    }
    case 'OPENING_ENCOUNTER': {
      idle(s); const definition = R.encounter(op.definitionId);
      if (definition.siteId !== s.expedition.siteId) fail('WRONG_STORY_LOCATION'); requireFacts(s, definition.requires);
      if (definition.once && definition.eventId && s.story!.results[definition.eventId]) fail('STORY_ENCOUNTER_COMPLETE');
      beginEncounter(s, c, { kind: 'TACTICAL_ENCOUNTER', speciesId: definition.speciesId, rank: definition.rank, objective: definition.objective, hazard: definition.hazard, enemyInitiative: false });
      const encounterId = s.combat!.encounterId;
      s.story!.activeEncounterId = encounterId;
      s.story!.encounters[encounterId] = { definitionId: definition.id, instanceId: encounterId, scope: definition.once ? 'PERSONAL_STORY' : 'REPEATABLE_EXPLORATION', ownerId: s.identity.protagonistId,
        occurrence: Object.values(s.story!.encounters).filter(e => e.definitionId === definition.id).length + 1,
        siteId: definition.siteId, outcome: null, resultId: null, opportunityId: null };
      return true;
    }
    case 'OPENING_ACKNOWLEDGE': {
      if (!Object.values(s.story!.results).some(r => r.resultId === op.resultId && r.ownerId === s.identity.protagonistId)) fail('UNKNOWN_VISIBLE_RESULT');
      if (!s.presentation!.acknowledgedResultIds.includes(op.resultId)) s.presentation!.acknowledgedResultIds.push(op.resultId);
      return true;
    }
    default: return false;
  }
}
export function openingBodyEligible(s: NecromanceSave) {
  const encounter = s.story!.encounters[s.combat!.encounterId]; if (!encounter) return fail('UNQUALIFIED_OPENING_ENCOUNTER');
  return R.encounter(encounter.definitionId).origin === 'ECOLOGICAL_MONSTER';
}
export function observeOpeningOperation(s: NecromanceSave, c: Command) {
  const story = s.story!;
  if (c.operation.kind === 'ACQUIRE' && c.operation.opportunityId === story.firstOpportunityId) {
    const result = s.events.outbox.find(e => e.causeCommandId === c.commandId && e.kind === 'ACQUISITION_RESOLVED')!;
    commitIfAbsent(s, c, 'NBO_DECIDE', [result.eventId]);
  }
  const b = s.combat;
  if (!story.activeEncounterId || !b || b.phase !== 'SETTLED') return;
  const encounter = story.encounters[story.activeEncounterId], definition = R.encounter(encounter.definitionId);
  if (b.encounterId !== story.activeEncounterId || !b.outcome) fail('OPENING_ENCOUNTER_MISMATCH');
  encounter.outcome = b.outcome; encounter.resultId = stableId(b.outcome === 'VICTORY' ? 'victory' : 'encounter_outcome', b.encounterId);
  encounter.opportunityId = s.ownership.opportunities.find(o => o.encounterId === b.encounterId)?.opportunityId ?? null;
  story.activeEncounterId = null;
  if (b.outcome === 'VICTORY') {
    if (definition.eventId) commitIfAbsent(s, c, definition.eventId, [encounter.resultId]);
    if (definition.id === 'NBO_ENCOUNTER_FIRST') story.firstOpportunityId = encounter.opportunityId;
  } else if (b.outcome === 'DEFEAT') {
    s.expedition.siteId = s.expedition.registeredSafeSiteIds!.includes('D1_SAFE') ? 'D1_SAFE' : 'B0';
    emit(s, c, 'ROUTE_RETREATED', { ownerId: s.identity.protagonistId, destinationId: s.expedition.siteId, causeResultId: encounter.resultId });
  }
}
/** Runtime facts only. The formal text package and scene projection belong to NB3-03. */
export function getNecromanceOpeningProgress(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) return fail('OPENING_RUNTIME_REQUIRED');
  const location = R.site(s.expedition.siteId!), stopped = s.combat !== null && s.combat.phase !== 'SETTLED', pending = s.ownership.opportunities.filter(o => o.choice === null);
  const available = !stopped && pending.length === 0;
  const moves = available ? R.snapshot().edges.filter(e => (e.a === location.id || e.b === location.id) && known(s, e.requiresFact)).map(e => R.site(e.a === location.id ? e.b : e.a)) : [];
  const investigations = available ? R.snapshot().investigations.filter(i => i.siteId === location.id && !s.story!.results[i.eventId] && R.event(i.eventId).requires.every(f => known(s, f))).map(i => ({ id: i.id, label: i.label })) : [];
  const encounters = available ? R.snapshot().encounters.filter(e => e.siteId === location.id && e.requires.every(f => known(s, f)) && (!e.once || !e.eventId || !s.story!.results[e.eventId])).map(e => ({ id: e.id, rank: e.rank })) : [];
  const full = s.ownership.ownedIds.length >= 12;
  const bindingChance = !full && hasNecromanceCycleRewards(s.rules.rulesetVersion) ? necromanceCycleRules.bindingChanceBps : null;
  const choices: NonNullable<Opportunity['choice']>[] = full ? ['MATERIAL', 'PASS'] : ['ACQUIRE', 'MATERIAL', 'PASS'];
  return { scope: 'OPENING_RUNTIME_FACTS_NOT_NARRATIVE_PROJECTION', rulesetVersion: s.rules.rulesetVersion, location,
    complete: known(s, 'NBO_FIRST_LOOP_RETURNED'), narrativePackageAvailable: s.rules.rulesetVersion === NECROMANCE_NARRATIVE_VERSION || isNecromanceWorldVersion(s.rules.rulesetVersion), stateChanged: false,
    canBegin: available && location.id === 'B0' && !known(s, 'NBO_PURPOSE'),
    moves, investigations, encounters, pendingAcquisitions: pending.map(o => ({ opportunityId: o.opportunityId, choices: [...choices],
      ...(bindingChance === null ? {} : { bindingChanceBps: bindingChance }) })),
    knownResults: Object.values(s.story!.results).map(r => ({ eventId: r.definitionId, resultId: r.resultId, acknowledged: s.presentation!.acknowledgedResultIds.includes(r.resultId) })) };
}
