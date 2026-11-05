import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { loadRegistry, buildGraph, verifyGenerated, sha, stable, assertNoOrphanOutputs } from './lib/necromance-provenance.mjs';
import { NecromanceFoundation as F, NecromanceRules as R, NecromanceAuthoring as A, CardinalFloorPackage, AuthoredFloorResolver, TIER1_STORIES, MASTER_PROVENANCE, canonicalJson, sha256 } from '../packages/cardinal-engine/dist/index.js';
import { createGameSave } from '../packages/core-runtime/dist/store/GameSaveStore.js';
import { createWorldSave } from '../packages/core-runtime/dist/world/CreateWorld.js';
import { decodeLocalSave } from '../packages/core-runtime/dist/store/LocalSaveCodec.js';
import { decodeWorldSave } from '../packages/core-runtime/dist/world/WorldSaveCodec.js';
const root = fileURLToPath(new URL('../', import.meta.url)), read = p => readFileSync(resolve(root, p)), json = p => JSON.parse(read(p));
const registry = await loadRegistry(root), graph = await buildGraph(root), checks = [];
const check = (id, fn) => { try { checks.push({ id, passed: true, detail: fn() }); } catch (error) { checks.push({ id, passed: false, detail: error.message }); } };
const copies = await verifyGenerated(root, graph, registry), outputs = await assertNoOrphanOutputs(root);
check('all-source-documents-and-owned-copies', () => { assert.ok(Object.keys(graph.files).length > 200); return { ...copies, sourceFiles: Object.keys(graph.files).length, compiledOutputs: outputs, graphDigest: graph.digest }; });
check('independent-native-and-engine-canonical-hashing', () => {
  const value = { z: ['a', { b: 7, a: true }], a: 'source' };
  assert.equal(sha(stable(value)), sha256(canonicalJson(value))); return 'Native SHA-256 and engine SHA-256 agree on canonical JSON';
});
check('pinned-old-foundation-and-authoring-artifacts-replay', () => registry.compatibilityFixtures.map(f => {
  const bytes = read(f.path), artifact = JSON.parse(bytes); assert.equal(sha(bytes), f.sha256);
  const report = f.kind === 'FOUNDATION_1_0' ? F.validate(artifact) : A.validate(artifact);
  assert.equal(report.valid, true, f.path);
  const regenerated = f.kind === 'FOUNDATION_1_0' ? F.generate(artifact.input) : f.kind === 'AUTHORING_COMPILED_1_0' ? A.compile(artifact.intent) : A.bake(A.compile(artifact.intent));
  assert.deepEqual(regenerated, artifact); return { kind: f.kind, path: f.path, sourceSha256: f.sha256, digest: artifact.digest, replayed: true };
}));
check('legacy-ten-public-floor-packages-and-identities', () => {
  const digests = [];
  for (let floor = 1; floor <= 10; floor++) {
    const path = `packages/ui-client/public/floors/floor_${String(floor).padStart(3, '0')}_manifest.json`, bytes = read(path);
    const pack = CardinalFloorPackage.bakeFloorPackage(floor, TIER1_STORIES[floor - 1], 42);
    assert.equal(JSON.stringify(pack, null, 2) + '\n', bytes.toString()); assert.deepEqual(AuthoredFloorResolver.fromPackage(pack), pack.floorDefinition);
    const fake = structuredClone(pack); fake.masterDataDigest = '0'.repeat(64); assert.throws(() => AuthoredFloorResolver.fromPackage(fake));
    const changed = structuredClone(pack); changed.ecosystem.monsters[7].hp++; assert.throws(() => AuthoredFloorResolver.fromPackage(changed));
    digests.push({ floor, sha256: sha(bytes), schemaVersion: pack.schemaVersion });
  }
  return { masterDataDigest: MASTER_PROVENANCE.masterDataDigest, derivedPreWorldIdentity: MASTER_PROVENANCE.preWorldMasterDataDigest, derivedFoundationIdentity: MASTER_PROVENANCE.foundationMasterDataDigest, publicPackages: digests };
});
check('legacy-save-v1-v2-and-world-v3-retain-resources-and-originals', () => {
  const v2 = JSON.parse(JSON.stringify(createGameSave(87001))); v2.inventory.player.hp = 7; v2.inventory.player.sp = 3; v2.inventory.playerWallet.col = 333;
  const before = stable(v2), readV2 = decodeLocalSave(v2); assert.equal(readV2.migrated, false); assert.equal(stable(v2), before);
  assert.equal(readV2.save.inventory.player.hp, 7); assert.equal(readV2.save.inventory.player.sp, 3); assert.equal(readV2.save.inventory.playerWallet.col, 333);
  assert.deepEqual(decodeLocalSave(JSON.parse(JSON.stringify(readV2.save))).save, readV2.save);
  const v1 = structuredClone(v2); v1.version = 1; delete v1.inventory.oreTier;
  const oldBytes = stable(v1), readV1 = decodeLocalSave(v1); assert.equal(readV1.migrated, true); assert.equal(readV1.save.version, 2); assert.equal(stable(v1), oldBytes); assert.equal(readV1.save.inventory.player.hp, 7); assert.equal(readV1.save.inventory.playerWallet.col, 333);
  const v3 = JSON.parse(JSON.stringify(createWorldSave(87002, { cpuParties: 1, worldId: 'NB1_07_LEGACY_REPLAY' }))), worldBefore = stable(v3), readV3 = decodeWorldSave(v3);
  assert.equal(readV3.migrated, false); assert.equal(stable(v3), worldBefore); assert.deepEqual(decodeWorldSave(JSON.parse(JSON.stringify(readV3.save))).save, readV3.save);
  for (const [save, decode] of [[v2, decodeLocalSave], [v3, decodeWorldSave]]) { const future = structuredClone(save); future.version = 999; assert.throws(() => decode(future)); }
  return { fixtureSource: 'Synthetic fixtures from unchanged legacy factory/codec sources, not user saves', localV1: { sourceDigest: sha(oldBytes), migrated: true, version: 2 }, localV2: { sourceDigest: sha(before), migrated: false }, worldV3: { sourceDigest: sha(worldBefore), migrated: false }, resourcesPreserved: true };
});
const fixture = () => json('docs/specs/examples/necromance_authoring_ch01.json').foundation;
const cases = [];
for (const seed of [0, 42, 1729, 0xffffffff]) for (let depth = 1; depth <= 100; depth++) for (const deployed of [0, 1, 2, 3]) {
  const input = fixture(); input.seed = seed; input.depth = depth; input.highestSafeDepth = depth; input.deployedIds = ['U0', 'U1', 'U2'].slice(0, deployed);
  const first = F.generate(input), reversed = structuredClone(input); reversed.undead.reverse(); const second = F.generate(reversed);
  assert.deepEqual(first, second); assert.equal(F.validate(first).valid, true); assert.equal(first.actors.length, deployed + 1);
  for (const u of first.individuals) { const source = first.sourceSpecies.find(s => s.speciesId === u.origin.speciesId); assert.deepEqual(u.abilityIds, source.abilityIds); assert.notEqual(u.individualId, first.protagonist.id); }
  cases.push(first.digest);
}
check('four-seeds-all-100-depths-zero-through-three-and-order-stability', () => { assert.equal(cases.length, 1600); return { definitions: cases.length, seeds: [0, 42, 1729, 0xffffffff], depths: [1, 100], deployed: [0, 1, 2, 3], aggregateDigest: sha(stable(cases)) }; });
check('malformed-identities-abilities-versions-and-rehashed-bakes-refused', () => {
  const observations = [];
  for (const [id, edit] of [['DUPLICATE_BODY', v => { v.undead[1].origin.bodyId = v.undead[0].origin.bodyId; }], ['UNKNOWN_SPECIES', v => { v.undead[0].origin.speciesId = 'UNKNOWN'; }], ['COMPANION_SOUL', v => { v.undead[0].origin = { kind: 'HERO_SOUL', sourceId: 'SOUL' }; }], ['UNKNOWN_VERSION', v => { v.foundationVersion = '99'; }]]) {
    const input = fixture(); edit(input); let code; try { F.generate(input); } catch (error) { code = error.diagnostic?.code; } assert.ok(code, id); observations.push({ id, code });
  }
  assert.throws(() => R.ability('NBD_RESONANCE_BREAK'));
  const pack = A.bake(A.compile(json('docs/specs/examples/necromance_authoring_ch01.json')));
  for (const [id, edit] of [['CHANGED_VALUE', p => { p.definition.foundation.protagonist.stats.atk++; }], ['OLD_DIGEST', p => { p.provenance.digest = '0'.repeat(64); }], ['FAKE_VALIDATION', p => { p.validation.canonicalRegeneration = false; }]]) {
    const altered = structuredClone(pack); edit(altered); const { digest: _old, ...payload } = altered; altered.digest = sha256(canonicalJson(payload)); const report = A.validate(altered); assert.equal(report.valid, false); observations.push({ id, code: report.diagnostics[0].code });
  }
  for (const decode of [decodeLocalSave, decodeWorldSave]) assert.throws(() => decode(pack));
  return observations;
});
const result = { scope: 'PROVENANCE_DETERMINISM_AND_BOUNDED_LEGACY_REPLAY_NOT_NEW_GAME_RUNTIME', passed: checks.every(c => c.passed), checks,
  inputSha256: Object.fromEntries(['docs/specs/necromance_provenance_registry.json', 'scripts/audit-necromance-provenance.mjs', 'scripts/lib/necromance-provenance.mjs', ...registry.compatibilityFixtures.map(f => f.path)].map(p => [p, sha(read(p))])),
  notExecuted: ['New game combat/form/save/world runtime', 'Headless new-mode 1000 battles', 'Cross-OS or device byte identity', 'Unregistered historical save/package variants', 'Natural progression, full chapter stories and publication'] };
console.log(JSON.stringify(result, null, 2)); if (!result.passed) process.exitCode = 1;
