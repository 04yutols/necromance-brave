import { necromanceFail } from '../../necromance/NecromanceRules.js';
import { authoringFact, authoringBindings as B } from './AuthoringCatalog.js';
import { parseNecromanceNarrativeView } from './AuthoringInput.js';
import type { NecromanceAuthoringPackage } from './NecromanceAuthoring.js';

// Caller-supplied preview facts are not proof of runtime acquisition or story settlement.
export function projectAuthoringNarrative(pack: NecromanceAuthoringPackage, value: unknown) {
  const view = parseNecromanceNarrativeView(value), d = pack.definition, intent = pack.intent;
  if (view.viewerId !== d.foundation.protagonist.id) necromanceFail('INVALID_VIEWER', '$.view.viewerId', 'EVENT-03', 'This preview requires the protagonist viewer');
  const owned = new Set(d.foundation.individuals.map(u => u.individualId));
  if ([...view.deployedIds, ...view.dispersedIds].some(id => !owned.has(id)) || view.deployedIds.some(id => view.dispersedIds.includes(id))) necromanceFail('INVALID_DEPLOYMENT', '$.view', 'UNDEAD-04', 'Unknown or dispersed individuals cannot be deployed');
  if (new Set(view.completedEvents.map(e => e.eventId)).size !== view.completedEvents.length || new Set(view.completedEvents.map(e => e.resultId)).size !== view.completedEvents.length) necromanceFail('DUPLICATE_ID', '$.view.completedEvents', 'EVENT-02', 'Event results cannot be duplicated');
  for (const result of view.completedEvents) {
    const event = intent.events.find(e => e.id === result.eventId);
    if (!event || event.owner.kind !== result.owner.kind || event.owner.id !== result.owner.id) necromanceFail('INVALID_RESULT_OWNER', '$.view.completedEvents', 'EVENT-02', 'Result owner must match the event definition; CPU results cannot complete personal events');
  }
  if (view.observedResultIds.some(id => !view.completedEvents.some(e => e.resultId === id))) necromanceFail('UNKNOWN_RESULT', '$.view.observedResultIds', 'EVENT-03', 'Observation must reference an explicit result');
  const known = new Set(view.knownFacts), completed = new Set(view.completedEvents.map(e => e.eventId));
  const observedEvents = new Set(view.completedEvents.filter(e => view.observedResultIds.includes(e.resultId)).map(e => e.eventId));
  for (const factId of known) {
    const fact = authoringFact(factId);
    if (!fact.publicAtStart && !intent.externalFacts.includes(factId) && !view.completedEvents.some(r => view.observedResultIds.includes(r.resultId) && intent.events.find(e => e.id === r.eventId)!.grantsFacts.includes(factId))) necromanceFail('INVALID_KNOWLEDGE', '$.view.knownFacts', 'EVENT-03', 'Fact needs an explicit external precondition or an observed local result');
    if (fact.requires.some(id => !known.has(id))) necromanceFail('INVALID_KNOWLEDGE', '$.view.knownFacts', 'EVENT-03', 'Known story facts retain their prerequisite knowledge');
  }
  for (const result of view.completedEvents) {
    const e = intent.events.find(e => e.id === result.eventId)!;
    if (e.requiresEventIds.some(id => !completed.has(id)) || e.requiresFacts.some(id => !known.has(id))) necromanceFail('STORY_CAUSALITY', '$.view.completedEvents', 'EVENT-02', 'Completed event is missing its causal preconditions');
  }
  const availableUndead = (id: string) => view.deployedIds.includes(id) && !view.dispersedIds.includes(id);
  const entries: { id: string; channel: string; text: string; speakerName: string | null }[] = [];
  for (const n of intent.narrative) {
    const event = intent.events.find(e => e.id === n.eventId)!;
    if ([...event.requiresFacts, ...n.requiresFacts, ...n.usesFacts].some(f => !known.has(f)) || event.requiresEventIds.some(id => !observedEvents.has(id))) continue;
    const result = view.completedEvents.find(r => r.eventId === event.id);
    if (n.phase === 'AFTER' ? !result || !view.observedResultIds.includes(result.resultId) : observedEvents.has(event.id)) continue;
    if (n.speaker.kind === 'FACTION_MEMBER' && !known.has('NB_FACT_SUPPLY_CONTACT')) continue;
    let absent = n.speaker.kind === 'UNDEAD' && !availableUndead(n.speaker.id!);
    const variables: Record<string, string | number> = { player_name: d.foundation.protagonist.name, tier_theme: d.location.regionLabel };
    if (intent.location.depth !== null) variables.floor = intent.location.depth;
    for (const [variable, binding] of Object.entries(n.bindings)) {
      if (binding.kind === 'UNDEAD') {
        if (!availableUndead(binding.id)) { absent = true; break; }
        variables[variable] = d.foundation.individuals.find(u => u.individualId === binding.id)!.name;
      } else {
        const term = intent.terms.find(t => t.id === binding.id)!;
        if (term.requiresFacts.some(f => !known.has(f))) { absent = true; break; }
        variables[variable] = term.label;
      }
    }
    if (absent) continue;
    const speakerName = n.speaker.kind === 'NARRATOR' ? null : n.speaker.kind === 'PROTAGONIST' ? d.foundation.protagonist.name : n.speaker.kind === 'COMPANION_SOUL' ? '同居する親友' : n.speaker.kind === 'UNDEAD' ? d.foundation.individuals.find(u => u.individualId === n.speaker.id)!.name : d.factions.flatMap(f => f.members).find(m => m.id === n.speaker.id)!.name;
    const text = n.text.replace(/\{([^{}]+)\}/g, (_, variable: string) => {
      if (!Object.hasOwn(variables, variable)) necromanceFail('UNAVAILABLE_BINDING', '$.narrative', 'GOV-03', 'No canonical variable binding');
      return String(variables[variable]);
    });
    entries.push({ id: n.id, channel: n.channel, text, speakerName });
  }
  // No hidden IDs, names, counts or developer-only definitions accompany the projection.
  return { kind: 'NECROMANCE_NARRATIVE_PROJECTION' as const, authoringVersion: pack.authoringVersion, scope: 'CALLER_SUPPLIED_PREVIEW_NOT_RUNTIME_KNOWLEDGE' as const,
    stateChanged: false as const, entries, absencePolicy: B.absencePolicy };
}
