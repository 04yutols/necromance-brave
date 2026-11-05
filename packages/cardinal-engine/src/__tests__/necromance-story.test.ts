import test from 'node:test';
import assert from 'node:assert/strict';
import { NecromanceStoryPackage as P, necromanceStoryContract, validateNecromanceStoryCanon, canonicalJson, sha256 } from '../index.js';
import catalog from '../generated/necromance/story/catalog.json' with { type: 'json' };
test('registered opening compiles, bakes and regenerates its definition, provenance and sixteen variable policies', () => {
  const c = P.compile(P.source()), p = P.bake(c); assert.deepEqual(p, P.registered()); assert.equal(p.definition.length, 22);
  assert.equal(p.canon.chapters, 13); assert.equal(p.validation.semanticReview, 'REGISTERED_SOURCE_REVIEW');
  assert.equal(necromanceStoryContract().variables.length, 16); assert.equal(P.validate(c).valid, true); assert.equal(P.validate(p).valid, true);
  p.definition.length = 0; assert.equal(P.registered().definition.length, 22);
});
test('rehashed edited artifacts, authoring packs and arbitrary previews cannot become a reviewed story release', () => {
  for (const edit of [(p: any) => p.definition[0].title = '改変', (p: any) => p.provenance.digest = '0'.repeat(64), (p: any) => p.validation.semanticReview = 'APPROVED']) {
    const p = P.registered(); edit(p); const { digest, ...body } = p; p.digest = sha256(canonicalJson(body)); assert.equal(P.validate(p).valid, false);
  }
  const source = P.source(); source.scenes[0].title = '編集用の文面'; const preview = P.compile(source);
  assert.equal(preview.validation.canonicalRegisteredSource, false); assert.equal(P.validate(preview).valid, true); assert.throws(() => P.bake(preview), /UNREGISTERED_STORY_INPUT/);
  assert.equal(P.validate({ kind: 'AUTHORING_ONLY_NOT_SAVE' }).valid, false);
});
test('unsupported variables, absent actor substitutions, extra fields and secret headings are rejected', () => {
  for (const mutate of [
    (s: any) => { s.scenes[0].title = '{unknown}'; },
    (s: any) => { s.scenes[0].lines[0].text = '{ally_dps}'; s.scenes[0].bindings.ally_dps = { kind: 'PROTAGONIST_NAME' }; },
    (s: any) => { s.scenes[0].title = '監視者の真相'; },
    (s: any) => { s.scenes[0].lines[0].speaker = 'CPU'; },
    (s: any) => { s.scenes[0].phase = 'AFTER'; },
    (s: any) => { s.scenes[0].title = '{floor}'; s.scenes[0].bindings.floor = { kind: 'SITE_DEPTH' }; },
    (s: any) => { s.scenes[0].usesFacts = ['NB_FACT_REMNANT']; },
    (s: any) => { s.knownFacts = []; },
  ]) { const s = P.source(); mutate(s); assert.throws(() => P.compile(s)); }
});
test('shared vocabulary, malformed placeholders and bounded strict JSON apply before baking', () => {
  for (const title of ['{player_name', String.fromCodePoint(0x1f600), 'x'.repeat(17000)]) { const s = P.source(); s.scenes[0].title = title; assert.throws(() => P.compile(s)); }
  const sparse = P.source(); delete (sparse.scenes as any)[0]; assert.throws(() => P.compile(sparse));
  const cyclic: any = {}; cyclic.self = cyclic; assert.throws(() => P.compile(cyclic));
});
test('fixed tragedies, personal release, ending location and knowledge order cannot be replaced', () => {
  assert.equal(validateNecromanceStoryCanon(catalog).coverage, 'FIXED_CAUSALITY_DEFINITIONS_NOT_FULL_CHAPTER_REACHABILITY');
  for (const mutate of [(c: any) => c.beats.find((b: any) => b.id === 'NB_BEAT_KNIGHT_KILLED').requiredOwner = 'CPU',
    (c: any) => c.beats.find((b: any) => b.id === 'NB_BEAT_PREDECESSOR_RELEASED').meaning = 'ACQUIRE',
    (c: any) => c.beats.find((b: any) => b.id === 'NB_BEAT_DEPUTY_EXECUTED').irreversible = 'NONE',
    (c: any) => c.chapters[12].minDepth = 101,
    (c: any) => c.facts[0].requires = [c.facts[0].id]]) {
    const c = structuredClone(catalog); mutate(c); assert.throws(() => validateNecromanceStoryCanon(c));
  }
});
