import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NecromanceAuthoring as A, NecromanceFoundation as F, NecromanceContractError, NECROMANCE_AUTHORING_MANIFEST as M, authoringCatalog as C, authoringPresentation as P, canonicalJson, sha256 } from '../index.js';
import type { NecromanceAuthoringIntent, NecromanceNarrativeView } from '../index.js';

const fixture = () => JSON.parse(readFileSync(new URL('../../../../docs/specs/examples/necromance_authoring_ch01.json', import.meta.url), 'utf8')) as NecromanceAuthoringIntent;
const view = (): NecromanceNarrativeView => ({ viewerId: 'P', knownFacts: [], completedEvents: [], observedResultIds: [], deployedIds: ['U0', 'U1', 'U2'], dispersedIds: [] });
const fails = (fn: () => unknown, code: string) => assert.throws(fn, (e: unknown) => { assert.ok(e instanceof NecromanceContractError); assert.equal(e.diagnostic.code, code); return true; });
const mutate = (edit: (v: NecromanceAuthoringIntent) => void) => { const value = fixture(); edit(value); return value; };
const reseal = (value: any) => { const { digest: _old, ...payload } = value; value.digest = sha256(canonicalJson(payload)); return value; };

test('semantic compile, validation and bake are pure, canonical and independent of source object order', () => {
  const input = fixture(), before = structuredClone(input), c = A.compile(input), p = A.bake(c);
  assert.deepEqual(input, before); assert.equal(c.kind, 'NECROMANCE_AUTHORING_COMPILED'); assert.equal(p.kind, 'NECROMANCE_AUTHORING_PACKAGE');
  assert.equal(p.rulesetVersion, null); assert.equal(p.gameRuntimeAvailable, false); assert.equal(p.usage, 'AUTHORING_ONLY_NOT_SAVE');
  assert.equal(A.validate(c).valid, true); assert.equal(A.validate(p).valid, true); assert.deepEqual(A.bake(A.compile(input)), p);
  const reordered = fixture(); reordered.events.reverse(); reordered.terms.reverse(); reordered.abilityIds.reverse(); reordered.foundation.undead.reverse(); reordered.factions[0].members.reverse();
  assert.deepEqual(A.bake(A.compile(reordered)), p);
  assert.deepEqual(p.definition.foundation, F.generate(input.foundation));
  assert.equal(p.definition.factions[0].personalStoryAccess, false); assert.equal(p.definition.factions[0].copiesProtagonistIdentity, false);
  const textEdit = fixture(); textEdit.narrative[0].text += ' 道を確かめる。'; const changed = A.bake(A.compile(textEdit));
  assert.notEqual(changed.digest, p.digest); assert.deepEqual(changed.definition.factions[0].members, p.definition.factions[0].members);
  assert.deepEqual(changed.definition.foundation, p.definition.foundation);
  const bindingsOrder = fixture(); bindingsOrder.narrative[0].text += ' {ally_tank}'; bindingsOrder.narrative[0].bindings.ally_tank = { kind: 'UNDEAD', id: 'U1' };
  const firstBytes = JSON.stringify(A.bake(A.compile(bindingsOrder)));
  bindingsOrder.narrative[0].bindings = Object.fromEntries(Object.entries(bindingsOrder.narrative[0].bindings).reverse());
  assert.equal(JSON.stringify(A.bake(A.compile(bindingsOrder))), firstBytes);
});

test('adopted chapter bands cover 1..100 once, EX stays at 100 without an assigned encounter scale', () => {
  const depths = C.chapters.filter(c => c.id !== 'EX').flatMap(c => Array.from({ length: c.maxDepth - c.minDepth + 1 }, (_, i) => c.minDepth + i));
  assert.deepEqual(depths, Array.from({ length: 100 }, (_, i) => i + 1));
  for (const chapter of C.chapters) {
    const input = fixture(); input.location = { chapterId: chapter.id, regionId: chapter.regionId, depth: chapter.minDepth }; input.foundation.depth = chapter.minDepth;
    input.events = [input.events[0]]; input.narrative = [input.narrative[0]];
    const p = A.bake(A.compile(input));
    assert.equal(p.definition.location.encounterComparison === null, chapter.id === 'EX');
  }
  for (const location of [{ chapterId: 'CH02', regionId: 'NR_GHOST_CITY', depth: 1 }, { chapterId: 'EX', regionId: 'NR_THRONE', depth: 101 }, { chapterId: 'CH01', regionId: 'NR_THRONE', depth: 1 }]) {
    const input = fixture(); input.location = location;
    assert.throws(() => A.compile(input), NecromanceContractError);
  }
  fails(() => A.compile(mutate(v => { v.foundation.seed++; })), 'AUTHORING_CONTEXT_MISMATCH');
});

test('personal fates, protected fact producers, external prerequisites and event DAG are enforced', () => {
  fails(() => A.compile(mutate(v => { v.events[1].owner = { kind: 'FACTION', id: 'SUPPLY_TEAM' }; })), 'INVALID_EVENT_OWNER');
  fails(() => A.compile(mutate(v => { v.events[1].scope = 'FACTION_JOB'; v.events[1].owner = { kind: 'FACTION', id: 'SUPPLY_TEAM' }; })), 'INVALID_STORY_BEAT');
  fails(() => A.compile(mutate(v => { v.events[0].grantsFacts = ['NB_FACT_MONARCH_DEAD']; })), 'PREMATURE_STORY_FACT');
  fails(() => A.compile(mutate(v => { v.events[0].grantsFacts = ['NB_FACT_REMNANT']; })), 'INVALID_FACT_PRODUCER');
  fails(() => A.compile(mutate(v => { v.events[1].grantsFacts = []; })), 'STORY_CAUSALITY');
  fails(() => A.compile(mutate(v => { v.events[0].requiresEventIds = ['EV_REMNANT']; })), 'EVENT_CYCLE');
  fails(() => A.compile(mutate(v => { v.events[0].requiresEventIds = ['UNKNOWN']; })), 'UNKNOWN_EVENT');
  fails(() => A.compile(mutate(v => { v.events[0].requiresFacts = ['NB_FACT_REMNANT']; })), 'STORY_CAUSALITY');
  fails(() => A.compile(mutate(v => { v.events[1].requiresEventIds = ['EV_SUPPLY']; })), 'PERSONAL_STORY_OPTIONAL_GATE');
  fails(() => A.compile(mutate(v => { v.events[1].requiresFacts = ['NB_FACT_SUPPLY_CONTACT']; })), 'PERSONAL_STORY_OPTIONAL_GATE');
  const knight = fixture(); knight.location = { chapterId: 'CH05', regionId: 'NR_OLD_TEMPLE', depth: 34 }; knight.foundation.depth = 34;
  knight.events = [{ id: 'EV_KNIGHT', scope: 'PERSONAL_STORY', owner: { kind: 'PROTAGONIST', id: 'P' }, beatId: 'NB_BEAT_KNIGHT_KILLED', requiresEventIds: [], requiresFacts: ['NB_FACT_KNIGHT_MET', 'NB_FACT_VILLAGE_ABANDONED'], grantsFacts: ['NB_FACT_KNIGHT_DEAD', 'NB_FACT_WEAPON_RESEARCH'], irreversible: 'KNIGHT_DEAD' }];
  knight.externalFacts = ['NB_FACT_KNIGHT_MET', 'NB_FACT_VILLAGE_ABANDONED']; knight.narrative = [{ ...knight.narrative[2], eventId: 'EV_KNIGHT', usesFacts: ['NB_FACT_KNIGHT_DEAD'], text: '若い騎士の死を記録する。', requiresFacts: ['NB_FACT_KNIGHT_MET'] }];
  knight.narrative[0].usesFacts.push('NB_FACT_KNIGHT_MET');
  assert.equal(A.validate(A.bake(A.compile(knight))).valid, true);
  knight.events[0].irreversible = 'NONE'; fails(() => A.compile(knight), 'STORY_CAUSALITY');
});

test('B0 is an outside-depth context without floor zero, encounter scaling or relocated protected beats', () => {
  const input = fixture(); input.location = { chapterId: 'CH01', regionId: 'NR_B0', depth: null };
  input.events = [input.events[0]]; input.narrative = [{ ...input.narrative[0], text: '{player_name}は{tier_theme}で帰還路を確かめる。', bindings: {} }];
  const p = A.bake(A.compile(input)); assert.equal(p.definition.location.depth, null); assert.equal(p.definition.location.encounterComparison, null);
  assert.equal(p.definition.location.encounterScaling, 'UNASSIGNED_B0'); assert.equal(p.definition.foundation.scaling.depth, 1);
  assert.equal(A.project(p, view()).entries.length, 1);
  input.narrative[0].text += ' 第{floor}深度。'; fails(() => A.compile(input), 'UNAVAILABLE_BINDING');
  const invalid = fixture(); invalid.location = { chapterId: 'CH01', regionId: 'NR_B0', depth: null }; fails(() => A.compile(invalid), 'INVALID_STORY_BEAT');
  invalid.location.chapterId = 'EX'; fails(() => A.compile(invalid), 'INVALID_CHAPTER_LOCATION');
});

test('narrative knowledge gates, post-result phase and protected wording prevent early revelation', () => {
  fails(() => A.compile(mutate(v => { v.narrative[0].usesFacts = ['NB_FACT_WATCHER_IDENTITY']; })), 'PREMATURE_STORY_FACT');
  fails(() => A.compile(mutate(v => { v.narrative[0].text = '聖女の正体を知った。'; })), 'UNDECLARED_STORY_FACT');
  fails(() => A.compile(mutate(v => { v.narrative[2].phase = 'BEFORE'; })), 'STORY_CAUSALITY');
  fails(() => A.compile(mutate(v => { v.narrative[0].usesFacts = ['NB_FACT_SUPPLY_CONTACT']; })), 'STORY_CAUSALITY');
  fails(() => A.compile(mutate(v => { v.narrative[0].text = String.fromCodePoint(0x1f600); })), 'AUTHORING_GOVERNANCE');
  fails(() => A.compile(mutate(v => { v.terms[0].label = '\u30ad\u30ea\u30c8'; })), 'AUTHORING_GOVERNANCE');
  fails(() => A.compile(mutate(v => { v.narrative[0].text = '勇者の魂を召喚する。'; })), 'AUTHORING_LORE_CONTRADICTION');
});

test('sixteen variables have explicit policies; absent slots never become living allies or the hero soul', () => {
  fails(() => A.compile(mutate(v => { v.narrative[1].bindings.ally_tank.id = 'COMPANION_SOUL'; })), 'INVALID_BINDINGS');
  fails(() => A.compile(mutate(v => { v.narrative[0].text += ' {player_weapon}'; })), 'UNAVAILABLE_BINDING');
  fails(() => A.compile(mutate(v => { v.narrative[0].text += ' {undeclared_variable}'; })), 'UNAVAILABLE_BINDING');
  fails(() => A.compile(mutate(v => { v.narrative[0].text += ' {'; })), 'INVALID_BINDINGS');
  fails(() => A.compile(mutate(v => { v.narrative[0].bindings.player_name = { kind: 'TERM', id: 'TERM_PASSAGE' }; })), 'INVALID_BINDINGS');
  fails(() => A.compile(mutate(v => { v.narrative[0].speaker = { kind: 'COMPANION_SOUL', id: 'U0' }; })), 'INVALID_SPEAKER');
  const pack = A.bake(A.compile(fixture()));
  const before = view(), expected = A.project(pack, before); assert.equal(expected.entries.length, 2);
  for (const deployedIds of [[], ['U0'], ['U0', 'U2']]) {
    const p = A.project(pack, { ...before, deployedIds }); assert.deepEqual(p.entries.map(e => e.id), ['TEXT_ROUTE']);
  }
  const dispersed = { ...before, deployedIds: ['U0', 'U2'], dispersedIds: ['U1'] };
  assert.deepEqual(A.project(pack, dispersed).entries.map(e => e.id), ['TEXT_ROUTE']);
  assert.equal(A.project(pack, { ...before, deployedIds: ['U3', 'U1'] }).entries.length, 2);
});

test('projection ignores unobserved global completions and never grants knowledge, rewards or story state', () => {
  const pack = A.bake(A.compile(fixture())), v = view(), before = structuredClone(v), initial = A.project(pack, v);
  const hidden = { ...v, completedEvents: [{ eventId: 'EV_SUPPLY', owner: { kind: 'FACTION' as const, id: 'SUPPLY_TEAM' }, resultId: 'R_SUPPLY' }] };
  assert.deepEqual(A.project(pack, hidden), initial);
  const routeUnobserved = { ...v, completedEvents: [{ eventId: 'EV_ROUTE', owner: { kind: 'PROTAGONIST' as const, id: 'P' }, resultId: 'R_ROUTE' }] };
  assert.deepEqual(A.project(pack, routeUnobserved), initial);
  const observed = { ...hidden, observedResultIds: ['R_SUPPLY'], knownFacts: ['NB_FACT_SUPPLY_CONTACT'] };
  assert.ok(A.project(pack, observed).entries.some(e => e.id === 'TEXT_SUPPLY'));
  fails(() => A.project(pack, { ...v, knownFacts: ['NB_FACT_REMNANT'] }), 'INVALID_KNOWLEDGE');
  fails(() => A.project(pack, { ...v, completedEvents: [{ eventId: 'EV_REMNANT', owner: { kind: 'FACTION', id: 'SUPPLY_TEAM' }, resultId: 'R' }] }), 'INVALID_RESULT_OWNER');
  assert.deepEqual(v, before); assert.equal(initial.stateChanged, false);
  assert.deepEqual(Object.keys(initial).sort(), ['absencePolicy', 'authoringVersion', 'entries', 'kind', 'scope', 'stateChanged']);
});

test('artifact verification regenerates everything, refusing rehashed edits, stale provenance and fake validation', () => {
  const compiled = A.compile(fixture()), baked = A.bake(compiled);
  for (const edit of [
    (v: any) => { v.definition.foundation.protagonist.stats.atk++; }, (v: any) => { v.definition.abilities[0].presentation.name += '改'; },
    (v: any) => { v.provenance.digest = '0'.repeat(64); }, (v: any) => { v.validation.scope = 'PASSED'; },
    (v: any) => { v.intent.narrative[0].text += ' 改変。'; }, (v: any) => { v.extra = true; },
  ]) { const bad = structuredClone(baked); edit(bad); reseal(bad); const report = A.validate(bad); assert.equal(report.valid, false); assert.equal(report.diagnostics[0].code, 'AUTHORING_ARTIFACT_DRIFT'); }
  fails(() => A.bake(baked), 'INVALID_AUTHORING_STAGE'); fails(() => A.project(compiled, view()), 'INVALID_AUTHORING_STAGE');
  assert.equal(A.validate({ ...baked, authoringVersion: '99' }).valid, false);
  const nonJson: any = {}; nonJson.cycle = nonJson; assert.equal(A.validate(nonJson).diagnostics[0].code, 'NON_JSON_DATA');
  assert.equal(A.validate({ ...baked, extra: undefined }).diagnostics[0].code, 'NON_JSON_DATA');
});

test('adopted twenty-one ability labels preserve canonical IDs and sources without granting learning', () => {
  assert.equal(P.entries.length, 21); assert.equal(P.grantsLearning, false);
  const all = fixture(); all.abilityIds = P.entries.map(p => p.abilityId);
  const pack = A.bake(A.compile(all)); assert.equal(pack.definition.abilities.length, 21);
  assert.deepEqual(pack.definition.foundation.protagonist.learnedAbilityIds, ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND', 'NRA_BIND']);
  assert.equal(pack.definition.foundation.protagonist.form.kind, 'UNLEARNED');
  fails(() => A.compile(mutate(v => { v.abilityIds = ['NBD_RESONANCE_BREAK']; })), 'UNKNOWN_ABILITY');
  assert.equal(M.capabilities.gameSaveImport, false); assert.equal(M.capabilities.fullChapterStoryPack, false);
});
