import { parseNecromanceFoundationIntent } from '../../necromance/NecromanceFoundation.js';
import { necromanceFail, necromanceInteger } from '../../necromance/NecromanceRules.js';
import type { NecromanceAuthoringIntent, NecromanceNarrativeView, AuthoringOwner } from './AuthoringTypes.js';

export const NECROMANCE_AUTHORING_VERSION = '1.0.0';
export function authoringJson(value: unknown): void {
  const active = new Set<object>(); let nodes = 0;
  const visit = (v: unknown, depth: number): void => {
    if (++nodes > 50000 || depth > 40) necromanceFail('AUTHORING_BUDGET', '$', 'AUTH-02', 'Authoring JSON exceeds depth or node limits');
    if (v === null || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v)) return;
    if (!v || typeof v !== 'object' || active.has(v) || Object.getOwnPropertySymbols(v).length || !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) necromanceFail('NON_JSON_DATA', '$', 'AUTH-01', 'Expected finite acyclic JSON');
    active.add(v); for (const x of Array.isArray(v) ? Array.from(v) : Object.values(v)) visit(x, depth + 1); active.delete(v);
  };
  visit(value, 0);
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > 512 * 1024) necromanceFail('AUTHORING_BUDGET', '$', 'AUTH-02', 'Authoring input exceeds 512 KiB');
}
export function authoringObject(value: unknown, keys: string[], path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== [...keys].sort().join(',')) necromanceFail('INVALID_AUTHORING_OBJECT', path, 'AUTH-02', 'Missing or unknown fields');
  return value as Record<string, unknown>;
}
export function authoringId(v: unknown, path: string): string {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(v)) necromanceFail('INVALID_ID', path, 'AUTH-01', 'Expected a stable ASCII ID'); return v;
}
export function authoringChoice<T extends string>(v: unknown, choices: readonly T[], path: string): T {
  if (!choices.includes(v as T)) necromanceFail('INVALID_AUTHORING_ENUM', path, 'AUTH-02', 'Unknown authoring value'); return v as T;
}
function array(v: unknown, max: number, path: string): unknown[] {
  if (!Array.isArray(v) || v.length > max) necromanceFail('AUTHORING_LIMIT', path, 'AUTH-02', 'Invalid authoring array or length'); return v;
}
export function authoringIds(v: unknown, max: number, path: string): string[] {
  const result = array(v, max, path).map((x, i) => authoringId(x, `${path}[${i}]`));
  if (new Set(result).size !== result.length) necromanceFail('DUPLICATE_ID', path, 'AUTH-01', 'Duplicate references'); return result;
}
const number = (v: unknown, min: number, max: number, path: string): number => { necromanceInteger(v as number, min, max, path); return v as number; };
function text(v: unknown, max: number, path: string): string {
  if (typeof v !== 'string' || !v.trim() || v.length > max) necromanceFail('INVALID_AUTHORING_TEXT', path, 'GOV-01', 'Nonempty bounded text required'); return v;
}
function owner(v: unknown, path: string): AuthoringOwner {
  const o = authoringObject(v, ['kind', 'id'], path);
  return { kind: authoringChoice(o.kind, ['PROTAGONIST', 'WORLD', 'FACTION'], path + '.kind'), id: authoringId(o.id, path + '.id') };
}
export function parseNecromanceAuthoringIntent(value: unknown): NecromanceAuthoringIntent {
  authoringJson(value);
  const v = authoringObject(value, ['authoringVersion', 'id', 'seed', 'location', 'foundation', 'abilityIds', 'externalFacts', 'events', 'factions', 'terms', 'narrative'], '$');
  if (v.authoringVersion !== NECROMANCE_AUTHORING_VERSION) necromanceFail('UNSUPPORTED_AUTHORING_VERSION', '$.authoringVersion', 'AUTH-02', 'Unsupported authoring version');
  const location = authoringObject(v.location, ['chapterId', 'regionId', 'depth'], '$.location');
  const events = array(v.events, 64, '$.events').map((x, i) => {
    const p = `$.events[${i}]`, e = authoringObject(x, ['id', 'scope', 'owner', 'beatId', 'requiresEventIds', 'requiresFacts', 'grantsFacts', 'irreversible'], p);
    return { id: authoringId(e.id, p + '.id'), scope: authoringChoice(e.scope, ['PERSONAL_STORY', 'SHARED_OPTIONAL', 'FACTION_JOB', 'REPEATABLE_EXPLORATION'], p + '.scope'), owner: owner(e.owner, p + '.owner'),
      beatId: e.beatId === null ? null : authoringId(e.beatId, p + '.beatId'), requiresEventIds: authoringIds(e.requiresEventIds, 64, p + '.requiresEventIds'), requiresFacts: authoringIds(e.requiresFacts, 64, p + '.requiresFacts'), grantsFacts: authoringIds(e.grantsFacts, 64, p + '.grantsFacts'),
      irreversible: authoringChoice(e.irreversible, ['NONE', 'VILLAGE_ABANDONED', 'KNIGHT_DEAD', 'DEPUTY_EXECUTED', 'PREDECESSOR_RELEASED', 'MONARCH_DEAD'], p + '.irreversible') };
  });
  const factions = array(v.factions, 1, '$.factions').map((x, i) => {
    const p = `$.factions[${i}]`, f = authoringObject(x, ['id', 'templateId', 'home', 'knownDepths', 'members', 'resources'], p), r = authoringObject(f.resources, ['rations', 'medicine', 'cargo'], p + '.resources');
    const members = array(f.members, 6, p + '.members').map((x, j) => { const m = authoringObject(x, ['id', 'role'], `${p}.members[${j}]`); return { id: authoringId(m.id, `${p}.members[${j}].id`), role: authoringChoice(m.role, ['GUARD', 'SCOUT', 'CARRIER'], `${p}.members[${j}].role`) }; });
    if (!members.length) necromanceFail('AUTHORING_LIMIT', p + '.members', 'EVENT-01', 'A supply team needs explicit members');
    const knownDepths = array(f.knownDepths, 100, p + '.knownDepths').map((n, j) => number(n, 1, 100, `${p}.knownDepths[${j}]`));
    if (new Set(knownDepths).size !== knownDepths.length) necromanceFail('DUPLICATE_ID', p + '.knownDepths', 'AUTH-01', 'Duplicate known depths');
    return { id: authoringId(f.id, p + '.id'), templateId: authoringChoice(f.templateId, ['B0_RECOVERY_SUPPLY'], p + '.templateId'), home: authoringChoice(f.home, ['B0'], p + '.home'), knownDepths, members,
      resources: { rations: number(r.rations, 0, 1000000, p + '.resources.rations'), medicine: number(r.medicine, 0, 1000000, p + '.resources.medicine'), cargo: number(r.cargo, 0, 1000000, p + '.resources.cargo') } };
  });
  const terms = array(v.terms, 32, '$.terms').map((x, i) => {
    const p = `$.terms[${i}]`, t = authoringObject(x, ['id', 'kind', 'label', 'requiresFacts'], p);
    return { id: authoringId(t.id, p + '.id'), kind: authoringChoice(t.kind, ['ENCOUNTER', 'OBJECT', 'LOCATION', 'ITEM', 'MATERIAL'], p + '.kind'), label: text(t.label, 160, p + '.label'), requiresFacts: authoringIds(t.requiresFacts, 64, p + '.requiresFacts') };
  });
  const narrative = array(v.narrative, 128, '$.narrative').map((x, i) => {
    const p = `$.narrative[${i}]`, n = authoringObject(x, ['id', 'eventId', 'phase', 'channel', 'speaker', 'requiresFacts', 'usesFacts', 'text', 'bindings'], p), s = authoringObject(n.speaker, ['kind', 'id'], p + '.speaker');
    if (!n.bindings || typeof n.bindings !== 'object' || Array.isArray(n.bindings) || Object.keys(n.bindings).length > 16) necromanceFail('INVALID_BINDINGS', p + '.bindings', 'GOV-03', 'Expected an explicit variable binding map');
    const bindings = Object.fromEntries(Object.entries(n.bindings).map(([key, x]) => { const b = authoringObject(x, ['kind', 'id'], p + '.bindings.' + key); return [key, { kind: authoringChoice(b.kind, ['UNDEAD', 'TERM'], p + '.bindings.' + key), id: authoringId(b.id, p + '.bindings.' + key) }]; }));
    return { id: authoringId(n.id, p + '.id'), eventId: authoringId(n.eventId, p + '.eventId'), phase: authoringChoice(n.phase, ['BEFORE', 'AFTER'], p + '.phase'), channel: authoringChoice(n.channel, ['SCENE', 'RUMOR', 'NOTICE'], p + '.channel'),
      speaker: { kind: authoringChoice(s.kind, ['NARRATOR', 'PROTAGONIST', 'COMPANION_SOUL', 'UNDEAD', 'FACTION_MEMBER'], p + '.speaker.kind'), id: s.id === null ? null : authoringId(s.id, p + '.speaker.id') },
      requiresFacts: authoringIds(n.requiresFacts, 64, p + '.requiresFacts'), usesFacts: authoringIds(n.usesFacts, 64, p + '.usesFacts'), text: text(n.text, 8192, p + '.text'), bindings };
  });
  if (!events.length || !narrative.length) necromanceFail('AUTHORING_LIMIT', '$', 'AUTH-02', 'At least one event and narrative entry required');
  return { authoringVersion: NECROMANCE_AUTHORING_VERSION, id: authoringId(v.id, '$.id'), seed: number(v.seed, 0, 0xffffffff, '$.seed'),
    location: { chapterId: authoringId(location.chapterId, '$.location.chapterId'), regionId: authoringId(location.regionId, '$.location.regionId'), depth: location.depth === null ? null : number(location.depth, 1, 100, '$.location.depth') },
    foundation: parseNecromanceFoundationIntent(v.foundation), abilityIds: authoringIds(v.abilityIds, 18, '$.abilityIds'), externalFacts: authoringIds(v.externalFacts, 64, '$.externalFacts'), events, factions, terms, narrative };
}
export function parseNecromanceNarrativeView(value: unknown): NecromanceNarrativeView {
  authoringJson(value);
  const v = authoringObject(value, ['viewerId', 'knownFacts', 'completedEvents', 'observedResultIds', 'deployedIds', 'dispersedIds'], '$.view');
  const completedEvents = array(v.completedEvents, 64, '$.view.completedEvents').map((x, i) => { const p = `$.view.completedEvents[${i}]`, e = authoringObject(x, ['eventId', 'owner', 'resultId'], p); return { eventId: authoringId(e.eventId, p + '.eventId'), owner: owner(e.owner, p + '.owner'), resultId: authoringId(e.resultId, p + '.resultId') }; });
  return { viewerId: authoringId(v.viewerId, '$.view.viewerId'), knownFacts: authoringIds(v.knownFacts, 64, '$.view.knownFacts'), completedEvents,
    observedResultIds: authoringIds(v.observedResultIds, 64, '$.view.observedResultIds'), deployedIds: authoringIds(v.deployedIds, 3, '$.view.deployedIds'), dispersedIds: authoringIds(v.dispersedIds, 12, '$.view.dispersedIds') };
}
