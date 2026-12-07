import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, mkdtemp, rm, copyFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preflight, buildGraph, writeGraph, verifyGenerated, filesUnder, validateRegistry, safePath, sha, stable, assertNoOrphanOutputs, REGISTRY_PATH, GRAPH_DIRECTORY } from '../lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const registry = JSON.parse(await readFile(resolve(root, REGISTRY_PATH), 'utf8'));
const graph = await buildGraph(root);
async function fixture(run) {
  const dir = await mkdtemp(resolve(tmpdir(), 'nb-provenance-'));
  try {
    const paths = [...new Set([...Object.keys(graph.files), ...registry.originals.map(f => f.path), ...registry.compatibilityFixtures.map(f => f.path), ...(await Promise.all(['packages/cardinal-engine/src/generated', 'packages/cardinal-engine/dist/generated', 'packages/cardinal-mcp/src/generated', 'packages/cardinal-mcp/dist/generated'].map(p => filesUnder(root, p)))).flat()])];
    for (const p of paths) { await mkdir(dirname(resolve(dir, p)), { recursive: true }); await copyFile(resolve(root, p), resolve(dir, p)); }
    await run(dir);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
const rejects = (fn, code) => assert.rejects(fn, e => e.diagnostic?.code === code);

test('registry is strict about versions, namespaces, duplicate ownership and paths', () => {
  for (const p of ['../secret', '/tmp/file', 'a/../b', 'a\\b', 'a//b']) assert.throws(() => safePath(p));
  for (const edit of [r => { r.schemaVersion = '99'; }, r => { r.extra = true; }, r => { r.components[0].extra = true; }, r => { r.originals = []; }, r => { r.inventories = []; }, r => { r.canonicalDirectory.prefix = ''; }, r => { r.documents.push('private.json'); }, r => { r.copyGroups[1] = structuredClone(r.copyGroups[0]); }]) {
    const r = structuredClone(registry); edit(r); assert.throws(() => validateRegistry(r));
  }
});
test('current graph recomputes from all registered source bytes, with independently checked hashes', async () => {
  const r = await preflight(root), current = await buildGraph(root, r);
  assert.deepEqual(current, graph);
  const { digest, ...payload } = current; assert.equal(digest, sha(stable(payload)));
  for (const [p, hash] of Object.entries(current.files)) assert.equal(sha(await readFile(resolve(root, p))), hash);
  assert.ok((await verifyGenerated(root, current, r)).expectedCopies > 100);
});
test('unregistered source files are refused instead of silently joining a directory digest', async () => fixture(async dir => {
  await writeFile(resolve(dir, 'packages/cardinal-engine/src/necromance/Unregistered.ts'), 'export const unexpected = true;\n');
  await rejects(() => preflight(dir), 'UNREGISTERED_SOURCE');
}));
test('unregistered canonical documents and changed pinned fixtures are refused', async () => fixture(async dir => {
  const p = resolve(dir, 'docs/specs/necromance_unregistered.json'); await writeFile(p, '{}\n');
  await rejects(() => preflight(dir), 'UNREGISTERED_CANONICAL_DOCUMENT'); await rm(p);
  const s = resolve(dir, 'scripts/create-necromance-unregistered.mjs'); await writeFile(s, 'export {};\n');
  await rejects(() => preflight(dir), 'UNREGISTERED_BUILD_INPUT'); await rm(s);
  await writeFile(resolve(dir, registry.compatibilityFixtures[0].path), '{}\n');
  await rejects(() => preflight(dir), 'PINNED_INPUT_CHANGED');
}));
test('registered source edits invalidate old component provenance despite a newly hashed graph', async () => fixture(async dir => {
  const p = resolve(dir, 'packages/cardinal-engine/src/necromance/NecromanceRules.ts'); await writeFile(p, (await readFile(p)) + '\n// Isolated provenance mutation fixture.\n');
  const changed = await buildGraph(dir); assert.notEqual(changed.components.foundation.digest, graph.components.foundation.digest);
  await writeGraph(dir, changed, registry);
  await rejects(() => verifyGenerated(dir, changed, registry), 'PROVENANCE_SOURCE_DRIFT');
}));
test('governance-only changes update the global graph while preserving immutable calculation identities', async () => fixture(async dir => {
  const p = resolve(dir, 'AGENTS.md'); await writeFile(p, (await readFile(p)) + '\nIsolated governance review fixture.\n');
  const changed = await buildGraph(dir); assert.notEqual(changed.documentDigest, graph.documentDigest);
  assert.equal(changed.components.foundation.digest, graph.components.foundation.digest); assert.equal(changed.components.authoring.digest, graph.components.authoring.digest);
  await writeGraph(dir, changed, registry); assert.ok((await verifyGenerated(dir, changed, registry)).expectedCopies > 100);
}));
test('changed built copies and unowned generated files are refused', async () => fixture(async dir => {
  const p = resolve(dir, 'packages/cardinal-engine/dist/generated/necromance/manifest.json'), bytes = await readFile(p);
  await writeFile(p, '{}\n'); await rejects(() => verifyGenerated(dir, graph, registry), 'GENERATED_COPY_DRIFT'); await writeFile(p, bytes);
  await writeFile(resolve(dir, GRAPH_DIRECTORY, 'unexpected.json'), '{}\n'); await rejects(() => verifyGenerated(dir, graph, registry), 'UNOWNED_GENERATED_FILE');
}));
test('self-rehashed provenance metadata cannot replace source-derived expectations', async () => fixture(async dir => {
  const p = resolve(dir, GRAPH_DIRECTORY, 'provenance.json'), fake = structuredClone(graph);
  fake.documentDigest = '0'.repeat(64); const { digest: _old, ...payload } = fake; fake.digest = sha(stable(payload));
  await writeFile(p, JSON.stringify(fake, null, 2) + '\n'); await rejects(() => verifyGenerated(dir, graph, registry), 'GENERATED_COPY_DRIFT');
}));
test('source and output symlinks cannot bypass provenance ownership', async () => fixture(async dir => {
  const p = resolve(dir, 'packages/cardinal-engine/src/necromance/NecromanceRules.ts'); await rm(p); await symlink(resolve(root, 'packages/cardinal-engine/src/necromance/NecromanceRules.ts'), p);
  await rejects(() => preflight(dir), 'PROVENANCE_SYMLINK');
}));
test('a changed original cannot be laundered through an edited source manifest', async () => fixture(async dir => {
  const source = registry.originals[0], path = resolve(dir, source.path); await writeFile(path, (await readFile(path)) + '\nIsolated original mutation.\n');
  const manifestPath = resolve(dir, 'docs/design/necromance-reframe/sources/manifest.json'), manifest = JSON.parse(await readFile(manifestPath));
  manifest.files.find(f => source.path.endsWith('/' + f.savedAs)).sha256 = sha(await readFile(path)); await writeFile(manifestPath, JSON.stringify(manifest));
  await rejects(() => preflight(dir), 'PINNED_INPUT_CHANGED');
}));
test('generated JSON formatting is compatible while additional values remain invalid', async () => fixture(async dir => {
  const p = resolve(dir, 'packages/cardinal-engine/dist/generated/necromance/manifest.json'), data = JSON.parse(await readFile(p));
  await writeFile(p, JSON.stringify(data)); assert.ok((await verifyGenerated(dir, graph, registry)).expectedCopies > 100);
  data.unregistered = true; await writeFile(p, JSON.stringify(data)); await rejects(() => verifyGenerated(dir, graph, registry), 'GENERATED_COPY_DRIFT');
}));
test('mirror writing refuses output symlinks without replacing the target', async () => fixture(async dir => {
  const outside = resolve(dir, 'outside.txt'); await writeFile(outside, 'untouched');
  const target = resolve(dir, GRAPH_DIRECTORY, 'files/AGENTS.md'); await rm(target); await symlink(outside, target);
  await rejects(() => writeGraph(dir, graph, registry), 'PROVENANCE_SYMLINK'); assert.equal(await readFile(outside, 'utf8'), 'untouched');
}));
test('orphan compiler outputs are detected independently of equal repeated build trees', async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'nb-orphans-'));
  try {
    for (const name of ['cardinal-engine', 'core-runtime', 'cardinal-mcp']) {
      for (const sub of ['src', 'dist']) await mkdir(resolve(dir, 'packages', name, sub), { recursive: true });
      await writeFile(resolve(dir, 'packages', name, 'src/index.ts'), 'export {};\n'); await writeFile(resolve(dir, 'packages', name, 'dist/index.js'), 'export {};\n');
    }
    assert.equal(await assertNoOrphanOutputs(dir), 3);
    await writeFile(resolve(dir, 'packages/cardinal-engine/dist/removed.js'), 'export {};\n');
    await rejects(() => assertNoOrphanOutputs(dir), 'ORPHAN_BUILD_OUTPUT');
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('narrative component is explicit while the older registry shape stays versioned', () => {
  const missing = structuredClone(registry); missing.components = missing.components.filter(c => c.id !== 'narrative'); assert.throws(() => validateRegistry(missing));
  const legacy = structuredClone(registry); legacy.schemaVersion = '1.0.0'; legacy.components = legacy.components.filter(c => c.id !== 'narrative'); legacy.copyGroups = legacy.copyGroups.filter(c => c.id !== 'narrative'); assert.doesNotThrow(() => validateRegistry(legacy));
});
test('narrative source changes cannot retain its old generated provenance or alter frozen authoring identities', async () => fixture(async dir => {
  const p = resolve(dir, 'docs/specs/necromance_story_intent.json'), story = JSON.parse(await readFile(p)); story.scenes[0].title = '改変'; await writeFile(p, JSON.stringify(story));
  const changed = await buildGraph(dir); assert.notEqual(changed.components.narrative.digest, graph.components.narrative.digest);
  assert.equal(changed.components.foundation.digest, graph.components.foundation.digest); assert.equal(changed.components.authoring.digest, graph.components.authoring.digest);
  await writeGraph(dir, changed, registry); await rejects(() => verifyGenerated(dir, changed, registry), 'PROVENANCE_SOURCE_DRIFT');
}));
