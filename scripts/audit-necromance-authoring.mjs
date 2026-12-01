import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NecromanceAuthoring as A, NecromanceFoundation as F, NECROMANCE_AUTHORING_MANIFEST as M, authoringCatalog as C, authoringPresentation as P, canonicalJson, sha256 } from '../packages/cardinal-engine/dist/index.js';
import { callCardinalTool, readCardinalResource } from '../packages/cardinal-mcp/dist/index.js';
import { TOOL_DEFINITIONS } from '../packages/cardinal-mcp/dist/toolDefinitions.js';
import { decodeLocalSave } from '../packages/core-runtime/dist/store/LocalSaveCodec.js';
import { decodeWorldSave } from '../packages/core-runtime/dist/world/WorldSaveCodec.js';
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root)), json = p => JSON.parse(read(p));
const sourcePath = 'docs/specs/examples/necromance_authoring_ch01.json', fixture = () => json(sourcePath);
const checks = [], check = (id, run) => { try { checks.push({ id, passed: true, detail: run() }); } catch (e) { checks.push({ id, passed: false, detail: e.message }); } };
check('public-input-output-contract-and-dispatch', () => {
  assert.equal(M.tools.length, 4);
  for (const t of M.tools) assert.deepEqual(TOOL_DEFINITIONS.find(x => x.name === t.name), t);
  assert.equal(M.capabilities.gameSaveImport, false); assert.equal(M.capabilities.fullChapterStoryPack, false); return M.tools.map(t => t.name);
});
check('catalog-bands-match-adopted-source-table', () => {
  const text = read('docs/design/necromance-reframe/abyss-chapter-design.md').toString();
  const rows = [...text.matchAll(/^\| 第(\d+)章 \| (\d+)〜(\d+) \|/gm)].map(m => ({ id: 'CH' + m[1].padStart(2, '0'), minDepth: Number(m[2]), maxDepth: Number(m[3]) }));
  assert.equal(rows.length, 12);
  assert.deepEqual(C.chapters.filter(c => c.id !== 'EX').map(({ id, minDepth, maxDepth }) => ({ id, minDepth, maxDepth })), rows);
  assert.match(text, /^\| EX章 \| 100〜100 \|/m);
  assert.equal(C.chapters.find(c => c.id === 'EX').encounterScaling, 'UNASSIGNED_EX'); return rows;
});
const compiled = A.compile(fixture()), pack = A.bake(compiled), before = canonicalJson(pack);
check('pinned-provenance-and-original-source-preservation', () => {
  const p = pack.provenance;
  for (const [path, digest] of Object.entries(p.files)) assert.equal(sha256(read(path)), digest, path);
  assert.equal(sha256(JSON.stringify(p.files)), p.digest);
  const world = json('docs/design/necromance-reframe/sources/manifest.json');
  for (const source of world.files) assert.equal(sha256(read('docs/design/necromance-reframe/sources/' + source.savedAs)), source.sha256);
  return { files: Object.keys(p.files).length, digest: p.digest, originals: world.files.length };
});
check('separate-authoring-resources-have-current-source-content', () => {
  const resources = A.resources();
  for (const [index, key] of ['manifest', 'catalog', 'abilities', 'bindings'].entries()) {
    const r = readCardinalResource(M.resources[index].uri); assert.deepEqual(r.data, resources[key]); assert.equal(r.gameRuntimeAvailable, false); assert.equal(r.stage, 'IMPLEMENTED_AUTHORING_ONLY');
  }
  assert.equal(P.entries.length, 21); assert.equal(P.grantsLearning, false); return M.resources;
});
const cases = [];
for (const chapter of C.chapters) for (const depth of [...new Set([chapter.minDepth, chapter.maxDepth])]) for (const seed of [42, 1729]) for (const deployed of [0, 1, 2, 3]) {
  const input = fixture(); input.seed = seed; input.foundation.seed = seed;
  input.location = { chapterId: chapter.id, regionId: chapter.regionId, depth }; input.foundation.depth = depth;
  input.foundation.deployedIds = ['U0', 'U1', 'U2'].slice(0, deployed);
  input.events = [input.events[0]]; input.narrative = [input.narrative[0]];
  const c = A.compile(input), p = A.bake(c), report = A.validate(p);
  assert.equal(report.valid, true); assert.deepEqual(A.bake(A.compile(input)), p);
  assert.equal(p.definition.location.encounterComparison === null, chapter.id === 'EX');
  assert.equal(p.definition.foundation.actors.length, deployed + 1);
  cases.push({ chapterId: chapter.id, depth, seed, deployed, digest: p.digest });
}
check('chapter-boundaries-seeds-and-zero-through-three-undead', () => { assert.equal(cases.length, 192); return cases; });
check('outside-depth-b0-is-not-floor-zero-or-an-ex-encounter', () => {
  const input = fixture(); input.location = { chapterId: 'CH01', regionId: 'NR_B0', depth: null };
  input.events = [input.events[0]]; input.narrative = [{ ...input.narrative[0], text: '{player_name}は{tier_theme}で帰還路を確かめる。', bindings: {} }];
  const hub = A.bake(A.compile(input)); assert.equal(hub.definition.location.depth, null); assert.equal(hub.definition.location.encounterComparison, null);
  assert.equal(hub.definition.location.encounterScaling, 'UNASSIGNED_B0'); return hub.definition.location;
});
const fromMcp = await callCardinalTool('cardinal_bake_necromance_authoring', { authoringVersion: '1.0.0', compiled });
check('mcp-and-engine-return-the-same-baked-package', () => { assert.deepEqual(fromMcp, pack); assert.equal(A.validate(pack).valid, true); return { compiledDigest: compiled.digest, packageDigest: pack.digest }; });
check('hidden-results-and-absent-actor-projection', () => {
  const view = { viewerId: 'P', knownFacts: [], completedEvents: [], observedResultIds: [], deployedIds: [], dispersedIds: [] };
  const empty = A.project(pack, view);
  assert.deepEqual(empty.entries.map(e => e.id), ['TEXT_ROUTE']);
  assert.deepEqual(A.project(pack, { ...view, completedEvents: [{ eventId: 'EV_SUPPLY', owner: { kind: 'FACTION', id: 'SUPPLY_TEAM' }, resultId: 'SUPPLY_RESULT' }] }), empty);
  assert.deepEqual(Object.keys(empty).sort(), ['absencePolicy', 'authoringVersion', 'entries', 'kind', 'scope', 'stateChanged']);
  assert.equal(canonicalJson(pack), before); return empty;
});
check('rehash-cannot-bypass-regeneration', () => {
  const altered = structuredClone(pack); altered.definition.foundation.protagonist.stats.atk++;
  const { digest: _old, ...payload } = altered; altered.digest = sha256(canonicalJson(payload));
  const result = A.validate(altered); assert.equal(result.valid, false); assert.equal(result.diagnostics[0].code, 'AUTHORING_ARTIFACT_DRIFT'); return result.diagnostics;
});
check('existing-save-readers-refuse-both-authoring-kinds', () => {
  const observations = [];
  for (const artifact of [compiled, pack]) for (const [reader, decode] of [['decodeLocalSave', decodeLocalSave], ['decodeWorldSave', decodeWorldSave]]) {
    const before = canonicalJson(artifact); let rejected = false; try { decode(artifact); } catch { rejected = true; }
    assert.ok(rejected); assert.equal(canonicalJson(artifact), before); observations.push({ reader, kind: artifact.kind, rejected });
  }
  return observations;
});
check('previous-foundation-evidence-still-replays-exactly', () => {
  const previous = json('docs/design/necromance-reframe/evidence/nb1-02-2026-11-05/example-foundation.json');
  assert.deepEqual(F.generate(previous.input), previous); return previous.digest;
});
const output = { scope: 'AUTHORING_COMPILE_STATIC_VALIDATION_BAKE_AND_PROJECTION_NOT_GAME_RUNTIME', passed: checks.every(c => c.passed), checks,
  inputSha256: Object.fromEntries([sourcePath, 'docs/specs/necromance_authoring_manifest.json', 'docs/specs/necromance_authoring_catalog.json', 'docs/specs/necromance_authoring_bindings.json', 'docs/specs/necromance_ability_presentation.json', 'scripts/audit-necromance-authoring.mjs'].map(p => [p, sha256(read(p))])),
  notExecuted: ['Playable chapter story packs and free-prose semantic certainty', 'Acquisition/combat/form/save/world runtime and 1000 trials', 'UI, natural progression, devices and publication'] };
console.log(JSON.stringify(output, null, 2)); if (!output.passed) process.exitCode = 1;
