import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { containsEmoji, forbiddenMatches, TEXT_VARIABLES } from '../text/NarrativeGovernance.js';
import { necromanceFail } from '../necromance/NecromanceRules.js';
import { NecromanceContractError } from '../necromance/NecromanceTypes.js';
import { NecromanceOpeningRules } from '../execution/NecromanceOpeningRules.js';
import { necromanceStoryContract, NECROMANCE_STORY_VERSION } from './NecromanceStoryContract.js';
import intentSource from '../generated/necromance/story/intent.json' with { type: 'json' };
import canonSource from '../generated/necromance/story/catalog.json' with { type: 'json' };
import provenance from '../generated/necromance/story/provenance.json' with { type: 'json' };
export interface StoryScene {
  id: string; eventId: string; phase: 'BEFORE' | 'AFTER'; channel: 'SCENE' | 'NOTICE'; condition: string;
  title: string; objective: string; usesFacts: string[]; lines: { speaker: string; text: string }[];
  bindings: Record<string, { kind: string }>;
}
export interface StoryIntent { storyVersion: string; id: string; sourceDesignVersion: string; scenes: StoryScene[] }
const fail = (code: string, path: string, message: string): never => necromanceFail(code, path, 'GOV-03', message);
function exact(value: unknown, keys: string[], path: string): asserts value is Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== [...keys].sort().join(',')) fail('INVALID_STORY_SHAPE', path, 'Unknown or missing story fields');
}
function text(value: unknown, path: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 16000) return fail('INVALID_STORY_TEXT', path, 'Expected bounded nonempty authored text');
  if (containsEmoji(value) || forbiddenMatches(value).length) fail('STORY_VOCABULARY', path, 'Text violates shared vocabulary governance');
  return value;
}
function json(value: unknown) {
  let nodes = 0; const active = new Set<object>();
  function walk(v: unknown, depth: number) {
    if (++nodes > 50000 || depth > 40) fail('STORY_BUDGET', '$', 'Story exceeds the supported JSON budget');
    if (v === null || ['boolean', 'string'].includes(typeof v) || typeof v === 'number' && Number.isSafeInteger(v)) return;
    if (!v || typeof v !== 'object' || active.has(v) || ![Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(v))) return fail('INVALID_STORY_JSON', '$', 'Story must be finite JSON');
    if (Object.getOwnPropertySymbols(v).length || Array.isArray(v) && Object.keys(v).length !== v.length) return fail('INVALID_STORY_JSON', '$', 'Sparse or non-JSON properties are unsupported');
    active.add(v); for (const [key, child] of Object.entries(v)) { if (['__proto__', 'constructor', 'prototype'].includes(key)) fail('INVALID_STORY_JSON', '$', 'Reserved object key'); walk(child, depth + 1); } active.delete(v);
  }
  walk(value, 0); const encoded = canonicalJson(value); if (new TextEncoder().encode(encoded).length > 524288) fail('STORY_BUDGET', '$', 'Story exceeds the supported byte budget'); return encoded;
}
export function validateNecromanceStoryCanon(value: unknown) {
  json(value); const c = value as typeof canonSource;
  if (!Array.isArray(c?.chapters) || !Array.isArray(c?.beats) || !Array.isArray(c?.facts)) return fail('STORY_CANON', '$.canon', 'Missing authored canon');
  const ids = c.chapters.map(x => x.id); if (new Set(ids).size !== 13 || ids.length !== 13 || ids[12] !== 'EX') fail('STORY_CANON', '$.canon', 'Require twelve chapters and EX');
  let next = 1; for (const ch of c.chapters.slice(0, 12)) { if (ch.minDepth !== next || ch.maxDepth < ch.minDepth) fail('STORY_CANON', '$.canon', 'Chapter bands must cover the descent'); next = ch.maxDepth + 1; }
  if (next !== 101 || c.chapters[12].minDepth !== 100 || c.chapters[12].maxDepth !== 100) fail('STORY_CANON', '$.canon', 'EX remains at the final location');
  const fixed = [
    ['NB_BEAT_KNIGHT_KILLED', 'CH05', 'KNIGHT_DEAD', 'PROTAGONIST_KILLS_TRANSFORMED_KNIGHT'],
    ['NB_BEAT_DEPUTY_EXECUTED', 'CH06', 'DEPUTY_EXECUTED', 'GUILD_LEADER_EXECUTES_DEPUTY'],
    ['NB_BEAT_PREDECESSOR_RELEASED', 'CH08', 'PREDECESSOR_RELEASED', 'PERSONAL_SOUL_RELEASE_NOT_ACQUISITION'],
    ['NB_BEAT_MONARCH_DEFEATED', 'CH12', 'MONARCH_DEAD', 'PROTAGONIST_DEFEATS_MONARCH'],
    ['NB_BEAT_WATCHER_REVEALED', 'EX', 'NONE', 'REVELATION_AFTER_CH12_NOT_FLOOR_101'],
  ];
  for (const [id, chapter, irreversible, meaning] of fixed) { const beat = c.beats.find(b => b.id === id); if (!beat || beat.chapterId !== chapter || beat.irreversible !== irreversible || beat.meaning !== meaning || beat.requiredOwner !== 'PROTAGONIST') fail('STORY_CANON', '$.canon', 'Fixed tragedy, release or ending cannot be replaced'); }
  const facts = new Map(c.facts.map(f => [f.id, f])), beats = new Map(c.beats.map(b => [b.id, b]));
  if (facts.size !== c.facts.length || beats.size !== c.beats.length) fail('STORY_CANON', '$.canon', 'Duplicate canon IDs');
  const seen = new Set<string>(), visiting = new Set<string>();
  function visit(id: string) {
    if (visiting.has(id)) fail('STORY_CANON', '$.canon', 'Cyclic story facts'); if (seen.has(id)) return;
    const fact = facts.get(id); if (!fact) return fail('STORY_CANON', '$.canon', 'Unknown prerequisite fact');
    visiting.add(id); fact.requires.forEach(visit); visiting.delete(id); seen.add(id);
    if (fact.producerBeatId && !beats.get(fact.producerBeatId)?.grantsFacts.includes(id)) fail('STORY_CANON', '$.canon', 'Fact lacks its unique beat producer');
  }
  c.facts.forEach(f => visit(f.id));
  for (const b of c.beats) {
    if (b.requiredOwner !== 'PROTAGONIST' || b.grantsFacts.some(f => facts.get(f)?.producerBeatId !== b.id) || b.requiresFacts.some(f => !facts.has(f))) fail('STORY_CANON', '$.canon', 'Personal canon cannot be assigned to CPU or unrelated results');
    const chapter = c.chapters.find(ch => ch.id === b.chapterId)!;
    if (!chapter || b.requiresFacts.some(f => c.chapters.find(ch => ch.id === facts.get(f)!.chapterId)!.order > chapter.order)) fail('STORY_CANON', '$.canon', 'Later knowledge cannot precede its chapter');
  }
  if (canonicalJson(c) !== canonicalJson(canonSource)) fail('STORY_CANON', '$.canon', 'Canon differs from the preserved adopted catalog');
  return { chapters: 13, beats: c.beats.length, facts: c.facts.length, digest: sha256(canonicalJson(c)), coverage: 'FIXED_CAUSALITY_DEFINITIONS_NOT_FULL_CHAPTER_REACHABILITY' };
}
function parse(value: unknown): StoryIntent {
  json(value); exact(value, ['storyVersion', 'id', 'sourceDesignVersion', 'scenes'], '$');
  if (value.storyVersion !== NECROMANCE_STORY_VERSION || value.id !== intentSource.id || value.sourceDesignVersion !== intentSource.sourceDesignVersion) fail('UNSUPPORTED_STORY_VERSION', '$', 'Unknown registered story/version');
  if (!Array.isArray(value.scenes) || value.scenes.length !== intentSource.scenes.length) fail('STORY_SCENE_SET', '$.scenes', 'Require the registered opening scene set');
  const ids = new Set<string>(), eventMap = new Map(NecromanceOpeningRules.snapshot().events.map(e => [e.id as string, e]));
  for (const [i, s] of value.scenes.entries()) {
    const path = '$.scenes[' + i + ']'; exact(s, ['id', 'eventId', 'phase', 'channel', 'condition', 'title', 'objective', 'usesFacts', 'lines', 'bindings'], path);
    const reference = intentSource.scenes.find(r => r.id === s.id); if (!reference || ids.has(s.id)) return fail('STORY_SCENE_SET', path, 'Unknown or duplicate scene'); ids.add(s.id);
    for (const field of ['eventId', 'phase', 'channel', 'condition', 'usesFacts'] as const) if (canonicalJson(s[field]) !== canonicalJson(reference[field])) fail('STORY_SCENE_GATE', path, 'Scene phase, condition and knowledge must match the registered source');
    const event = eventMap.get(s.eventId); if (!event) fail('STORY_SCENE_GATE', path, 'Unknown runtime event');
    if (!Array.isArray(s.lines) || !s.lines.length || s.lines.length > 32) fail('STORY_PAGES', path, 'Invalid authored page count');
    const strings = [text(s.title, path + '.title'), text(s.objective, path + '.objective')];
    for (const [n, line] of s.lines.entries()) {
      exact(line, ['speaker', 'text'], path + '.lines[' + n + ']');
      if (!['NARRATOR', 'PROTAGONIST', 'COMPANION_SOUL', 'BANDIT_LEADER'].includes(line.speaker)) fail('STORY_SPEAKER', path, 'Unknown role; no independent soul or living party slots');
      if (line.speaker === 'BANDIT_LEADER' && !(s.eventId === 'NBO_BANDIT' && s.phase === 'AFTER')) fail('STORY_SPEAKER', path, 'Speaker requires personal first contact');
      strings.push(text(line.text, path + '.lines[' + n + '].text'));
    }
    const used = new Set<string>();
    for (const str of strings) {
      for (const m of str.matchAll(/\{([^{}]+)\}/g)) { if (!(TEXT_VARIABLES as readonly string[]).includes(m[1])) fail('UNKNOWN_STORY_VARIABLE', path, 'Unknown variable'); used.add(m[1]); }
      if (/[{}]/.test(str.replace(/\{[^{}]+\}/g, ''))) fail('UNKNOWN_STORY_VARIABLE', path, 'Malformed variable');
      if (canonSource.facts.filter(f => f.chapterId !== 'CH01').flatMap(f => f.protectedPhrases).some(p => str.includes(p)) || /天界|神王|収穫|養殖|監視者|回収システム|魔王の真意|コピー魂|複製魂|巨塔/.test(str)) fail('STORY_EARLY_REVELATION', path, 'Later truth cannot appear in opening text or headings');
    }
    exact(s.bindings, [...used], path + '.bindings');
    const supported: Record<string, string> = { player_name: 'PROTAGONIST_NAME', floor: 'SITE_DEPTH', tier_theme: 'SITE_LABEL' };
    for (const [variable, binding] of Object.entries(s.bindings)) {
      exact(binding, ['kind'], path + '.bindings.' + variable);
      if (!supported[variable] || binding.kind !== supported[variable]) fail('UNAVAILABLE_STORY_BINDING', path, 'Binding is unsupported; absent slots cannot be replaced');
      const site = NecromanceOpeningRules.site(necromanceStoryContract().eventSites[s.eventId]);
      if (variable === 'floor' && site.depth === null) fail('UNAVAILABLE_STORY_BINDING', path, 'B0 has no floor value');
    }
  }
  return structuredClone(value) as StoryIntent;
}
function compile(value: unknown) {
  const intent = parse(value), contract = necromanceStoryContract(), canon = validateNecromanceStoryCanon(canonSource);
  const canonicalInput = canonicalJson(intent) === canonicalJson(intentSource);
  const definition = intent.scenes.map(s => ({ ...structuredClone(s), siteId: contract.eventSites[s.eventId],
    gate: s.phase === 'AFTER' ? 'OBSERVED_PERSONAL_RESULT' : s.eventId === 'NBO_BEGIN' ? 'BEFORE_OBJECTIVE' : 'VISIBLE_HEAVY_PREPARATION',
    conditionGroup: s.condition.startsWith('OWNED_') ? s.eventId + ':OWNED' : s.condition.startsWith('FIRST_CHOICE_') ? s.eventId + ':BODY_CHOICE' : s.id }));
  const payload = { kind: 'NECROMANCE_STORY_COMPILED' as const, schemaVersion: '1.0.0' as const, storyVersion: NECROMANCE_STORY_VERSION,
    usage: 'GAME_NARRATIVE_DEFINITION_NOT_SAVE' as const, intent, definition, contract, canon, provenance: structuredClone(provenance),
    validation: { canonicalRegisteredSource: canonicalInput, checks: ['STRICT_JSON_AND_VERSION', 'SHARED_VOCABULARY', 'SIXTEEN_VARIABLE_POLICIES', 'PERSONAL_RESULT_AND_KNOWLEDGE_GATES', 'CURRENT_PUBLIC_PREPARATION', 'FIXED_TRAGEDY_RELEASE_ENDING_CAUSALITY'], semanticReview: canonicalInput ? 'REGISTERED_SOURCE_REVIEW' : 'REVIEW_REQUIRED_NOT_REGISTERED' } };
  return { ...payload, digest: sha256(canonicalJson(payload)) };
}
function seal(compiled: ReturnType<typeof compile>) {
  if (!compiled.validation.canonicalRegisteredSource) fail('UNREGISTERED_STORY_INPUT', '$', 'Edited previews require a newly registered and reviewed story release');
  const { digest: compiledDigest, ...body } = compiled;
  const payload = { ...body, kind: 'NECROMANCE_STORY_PACKAGE' as const, validation: { ...body.validation, compiledDigest, canonicalRegeneration: true } };
  return { ...payload, digest: sha256(canonicalJson(payload)) };
}
function canonical(value: unknown) {
  json(value); if (!value || typeof value !== 'object' || Array.isArray(value)) return fail('INVALID_STORY_ARTIFACT', '$', 'Expected a story artifact');
  const v = value as Record<string, unknown>;
  const compiled = compile(v.intent); let expected: ReturnType<typeof compile> | ReturnType<typeof seal>;
  if (v.kind === 'NECROMANCE_STORY_COMPILED') expected = compiled;
  else if (v.kind === 'NECROMANCE_STORY_PACKAGE') expected = seal(compiled);
  else return fail('INVALID_STORY_ARTIFACT', '$', 'Authoring previews and saves are not story artifacts');
  if (canonicalJson(value) !== canonicalJson(expected)) fail('STORY_ARTIFACT_DRIFT', '$', 'Artifact differs from canonical regeneration'); return expected;
}
let registered: ReturnType<typeof seal> | undefined;
export class NecromanceStoryPackage {
  static compile = compile;
  static validate(value: unknown) { try { const artifact = canonical(value); return { valid: true, digest: artifact.digest, diagnostics: [] }; } catch (e) { if (!(e instanceof NecromanceContractError)) throw e; return { valid: false, digest: null, diagnostics: [e.diagnostic] }; } }
  static bake(value: unknown) { const c = canonical(value); if (c.kind !== 'NECROMANCE_STORY_COMPILED') return fail('INVALID_STORY_STAGE', '$', 'Bake requires a compiled artifact'); return seal(c); }
  static registered() { registered ??= seal(compile(intentSource)); return structuredClone(registered); }
  static source() { return structuredClone(intentSource); }
}
export type NecromanceStoryArtifact = ReturnType<typeof NecromanceStoryPackage.registered>;
