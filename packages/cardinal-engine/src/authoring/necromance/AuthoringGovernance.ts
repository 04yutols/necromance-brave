import { necromanceFail } from '../../necromance/NecromanceRules.js';
import { TEXT_VARIABLES } from '../../text/NarrativeGovernance.js';
import { authoringCatalog as C, authoringPresentation, authoringBindings as B, authoringFact, authoringText, validateAuthoringCatalog } from './AuthoringCatalog.js';
import type { NecromanceAuthoringIntent } from './AuthoringTypes.js';

export function validateAuthoringIntent(intent: NecromanceAuthoringIntent) {
  validateAuthoringCatalog();
  const chapter = C.chapters.find(c => c.id === intent.location.chapterId);
  const hub = intent.location.regionId === C.hub.regionId;
  if (!chapter || (hub ? intent.location.depth !== null || chapter.id === 'EX' : intent.location.depth === null || chapter.regionId !== intent.location.regionId || intent.location.depth < chapter.minDepth || intent.location.depth > chapter.maxDepth)) necromanceFail('INVALID_CHAPTER_LOCATION', '$.location', 'WORLD-02', 'Chapter, region and depth do not match the adopted band or outside-depth hub');
  if (intent.seed !== intent.foundation.seed || !hub && intent.location.depth !== intent.foundation.depth) necromanceFail('AUTHORING_CONTEXT_MISMATCH', '$.foundation', 'AUTH-01', 'Foundation seed and comparison depth must match the semantic context');
  const allIds = [intent.id, intent.foundation.protagonistId, ...intent.foundation.undead.map(u => u.individualId), ...intent.events.map(e => e.id), ...intent.terms.map(t => t.id), ...intent.narrative.map(n => n.id), ...intent.factions.flatMap(f => [f.id, ...f.members.map(m => m.id)])];
  if (new Set(allIds).size !== allIds.length) necromanceFail('DUPLICATE_ID', '$', 'AUTH-01', 'Actor and content reference IDs must be unambiguous');
  if (!intent.abilityIds.length) necromanceFail('UNKNOWN_ABILITY', '$.abilityIds', 'SKILL-03', 'Declare at least one canonical ability');
  for (const id of intent.abilityIds) {
    if (!authoringPresentation.entries.some(entry => entry.abilityId === id)) {
      necromanceFail('UNKNOWN_ABILITY', '$.abilityIds', 'SKILL-03', 'Unknown foundation authoring ability');
    }
  }
  const factAvailable = (id: string) => {
    const fact = authoringFact(id), origin = C.chapters.find(c => c.id === fact.chapterId)!;
    if (origin.order > chapter.order) necromanceFail('PREMATURE_STORY_FACT', '$.facts', 'EVENT-03', 'Knowledge from a later chapter cannot be used here');
    return fact;
  };
  const producers = new Map<string, string>();
  for (const e of intent.events) {
    const isPersonal = e.scope === 'PERSONAL_STORY';
    const ownerValid = isPersonal || e.scope === 'REPEATABLE_EXPLORATION' ? e.owner.kind === 'PROTAGONIST' && e.owner.id === intent.foundation.protagonistId : e.scope === 'SHARED_OPTIONAL' ? e.owner.kind === 'WORLD' && e.owner.id === 'WORLD' : e.owner.kind === 'FACTION' && intent.factions.some(f => f.id === e.owner.id);
    if (!ownerValid) necromanceFail('INVALID_EVENT_OWNER', '$.events.' + e.id, 'EVENT-02', 'Event owner does not match its scope');
    const beat = e.beatId === null ? null : C.beats.find(b => b.id === e.beatId);
    if (e.beatId !== null && (hub || !beat || beat.chapterId !== chapter.id || !isPersonal)) necromanceFail('INVALID_STORY_BEAT', '$.events.' + e.id, 'EVENT-02', 'Protected beats belong to this protagonist and their authored chapter location');
    if (beat && (e.irreversible !== beat.irreversible || beat.requiresFacts.some(f => !e.requiresFacts.includes(f)) || [...e.grantsFacts].sort().join(',') !== [...beat.grantsFacts].sort().join(','))) necromanceFail('STORY_CAUSALITY', '$.events.' + e.id, 'HERO-04', 'A protected beat must retain its prerequisites, fixed result and irreversible fate');
    if (!beat && e.irreversible !== 'NONE') necromanceFail('STORY_CAUSALITY', '$.events.' + e.id, 'HERO-04', 'Only a canonical protagonist beat can change a protected fate');
    for (const id of e.grantsFacts) {
      const f = factAvailable(id);
      if (f.publicAtStart || f.producerBeatId !== null && f.producerBeatId !== e.beatId || producers.has(id) || e.requiresFacts.includes(id)) necromanceFail('INVALID_FACT_PRODUCER', '$.events.' + e.id, 'EVENT-02', 'Facts require one appropriate producer and cannot produce themselves');
      producers.set(id, e.id);
    }
    for (const id of e.requiresFacts) factAvailable(id);
  }
  if (new Set(intent.events.filter(e => e.beatId).map(e => e.beatId)).size !== intent.events.filter(e => e.beatId).length) necromanceFail('DUPLICATE_ID', '$.events', 'EVENT-02', 'A personal beat cannot be duplicated across event IDs');
  const ancestors = new Map<string, Set<string>>();
  const resolve = (id: string, active = new Set<string>()): Set<string> => {
    if (active.has(id)) necromanceFail('EVENT_CYCLE', '$.events', 'EVENT-02', 'Event dependency cycle');
    if (ancestors.has(id)) return ancestors.get(id)!;
    const event = intent.events.find(e => e.id === id);
    if (!event) necromanceFail('UNKNOWN_EVENT', '$.events', 'EVENT-02', 'Unknown prerequisite event');
    active.add(id); const set = new Set<string>();
    for (const dependency of event.requiresEventIds) { set.add(dependency); for (const a of resolve(dependency, active)) set.add(a); }
    active.delete(id); ancestors.set(id, set); return set;
  };
  for (const e of intent.events) resolve(e.id);
  for (const e of intent.events.filter(e => e.beatId !== null)) {
    if ([...ancestors.get(e.id)!].some(id => ['SHARED_OPTIONAL', 'FACTION_JOB'].includes(intent.events.find(other => other.id === id)!.scope)) || e.requiresFacts.some(id => { const f = authoringFact(id); return f.producerBeatId === null && !f.publicAtStart; })) necromanceFail('PERSONAL_STORY_OPTIONAL_GATE', '$.events.' + e.id, 'WORLD-03', 'A protected personal beat cannot require an optional shared claim or faction job');
  }
  for (const id of intent.externalFacts) {
    const f = factAvailable(id);
    if (producers.has(id)) necromanceFail('INVALID_FACT_PRODUCER', '$.externalFacts', 'EVENT-02', 'An external precondition cannot also be a local result');
    if (f.requires.some(p => !intent.externalFacts.includes(p))) necromanceFail('STORY_CAUSALITY', '$.externalFacts', 'EVENT-03', 'External story preconditions must retain their prerequisite knowledge');
  }
  for (const e of intent.events) for (const id of e.requiresFacts) {
    const f = factAvailable(id), producer = producers.get(id);
    if (!f.publicAtStart && !(producer ? ancestors.get(e.id)!.has(producer) : intent.externalFacts.includes(id))) necromanceFail('STORY_CAUSALITY', '$.events.' + e.id, 'EVENT-02', 'Required fact needs an earlier local event or an explicit external precondition');
  }
  for (const term of intent.terms) {
    term.requiresFacts.forEach(factAvailable); authoringText(term.label, term.requiresFacts, '$.terms.' + term.id);
    if (/[{}]/.test(term.label)) necromanceFail('INVALID_BINDINGS', '$.terms.' + term.id, 'GOV-03', 'Term labels cannot recursively contain variables');
    for (const f of term.requiresFacts) if (!authoringFact(f).publicAtStart && !producers.has(f) && !intent.externalFacts.includes(f)) necromanceFail('STORY_CAUSALITY', '$.terms.' + term.id, 'EVENT-03', 'Term knowledge needs a declared fact source');
  }
  for (const n of intent.narrative) {
    const path = '$.narrative.' + n.id, event = intent.events.find(e => e.id === n.eventId);
    if (!event) necromanceFail('UNKNOWN_EVENT', path, 'EVENT-02', 'Narrative requires a known event');
    const available = new Set([...event.requiresFacts, ...n.requiresFacts, ...(n.phase === 'AFTER' ? event.grantsFacts : [])]);
    for (const f of [...n.requiresFacts, ...n.usesFacts]) {
      factAvailable(f);
      const producer = producers.get(f);
      if (!authoringFact(f).publicAtStart && !(producer ? ancestors.get(event.id)!.has(producer) || producer === event.id && n.phase === 'AFTER' : intent.externalFacts.includes(f))) necromanceFail('STORY_CAUSALITY', path, 'EVENT-03', 'Narrative cannot know a future or unproven event result');
    }
    if (n.usesFacts.some(f => !available.has(f) && !authoringFact(f).publicAtStart)) necromanceFail('MISSING_KNOWLEDGE_GATE', path, 'EVENT-03', 'Used facts require an explicit knowledge gate');
    authoringText(n.text, n.usesFacts, path + '.text');
    const variables = [...n.text.matchAll(/\{([^{}]+)\}/g)].map(m => m[1]);
    if (/[{}]/.test(n.text.replace(/\{[^{}]+\}/g, ''))) necromanceFail('INVALID_BINDINGS', path, 'GOV-03', 'Malformed text variable');
    for (const variable of variables) {
      if (variable === 'floor' && hub) necromanceFail('UNAVAILABLE_BINDING', path, 'WORLD-01', 'B0 is outside depth and cannot supply a floor value');
      if (!(TEXT_VARIABLES as readonly string[]).includes(variable) || B.unavailableVariables.includes(variable)) necromanceFail('UNAVAILABLE_BINDING', path, 'GOV-03', 'Unknown variable or missing canonical equipment binding');
      if (Object.hasOwn(B.automatic, variable)) { if (Object.hasOwn(n.bindings, variable)) necromanceFail('INVALID_BINDINGS', path, 'GOV-03', 'Canonical automatic bindings cannot be replaced'); continue; }
      const b = n.bindings[variable];
      if (!b) necromanceFail('INVALID_BINDINGS', path, 'GOV-03', 'An explicit binding is required');
      if (B.undeadNameVariables.includes(variable)) {
        if (b.kind !== 'UNDEAD' || !intent.foundation.undead.some(u => u.individualId === b.id)) necromanceFail('INVALID_BINDINGS', path, 'HERO-02', 'Legacy name slot requires an explicit owned undead, never a living ally or companion soul');
      } else {
        const term = intent.terms.find(t => t.id === b.id);
        if (b.kind !== 'TERM' || !term || term.kind !== B.termVariables[variable as keyof typeof B.termVariables] || term.requiresFacts.some(f => !available.has(f) && !authoringFact(f).publicAtStart)) necromanceFail('INVALID_BINDINGS', path, 'EVENT-03', 'Term type or knowledge gate does not match its variable');
      }
    }
    if (Object.keys(n.bindings).some(v => !variables.includes(v))) necromanceFail('INVALID_BINDINGS', path, 'GOV-03', 'Unused bindings are not accepted');
    const speaker = n.speaker;
    if (speaker.kind === 'NARRATOR' || speaker.kind === 'COMPANION_SOUL') {
      if (speaker.id !== null) necromanceFail('INVALID_SPEAKER', path, 'HERO-02', 'Narrator and companion soul do not have separate actor IDs');
    } else if (speaker.kind === 'PROTAGONIST' ? speaker.id !== intent.foundation.protagonistId : speaker.kind === 'UNDEAD' ? !intent.foundation.undead.some(u => u.individualId === speaker.id) : !intent.factions.some(f => f.members.some(m => m.id === speaker.id))) necromanceFail('INVALID_SPEAKER', path, 'HERO-02', 'Speaker must reference a valid definition');
    if (speaker.kind === 'FACTION_MEMBER' && !available.has('NB_FACT_SUPPLY_CONTACT')) necromanceFail('MISSING_KNOWLEDGE_GATE', path, 'EVENT-03', 'Faction speech requires observed contact');
  }
  return chapter;
}
