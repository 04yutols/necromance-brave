import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NecromanceFoundation as F, NecromanceRules as R, canonicalJson, sha256, MASTER_PROVENANCE, manifest as legacy } from '../packages/cardinal-engine/dist/index.js';
import { callCardinalTool as call, readCardinalResource as resource } from '../packages/cardinal-mcp/dist/index.js';
import { TOOL_DEFINITIONS } from '../packages/cardinal-mcp/dist/toolDefinitions.js';
import { RESOURCE_URIS, LEGACY_RESOURCE_URIS } from '../packages/cardinal-mcp/dist/resources.js';
const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root));
const json = p => JSON.parse(read(p));
const manifest = json('docs/specs/necromance_mcp_manifest.json');
const checks = [], check = (id, run) => {
  try { const detail = run(); checks.push({ id, passed: true, detail }); }
  catch (error) { checks.push({ id, passed: false, detail: error.message }); }
};
check('manifest-and-registered-tools', () => {
  for (const tool of manifest.tools) assert.deepEqual(TOOL_DEFINITIONS.find(t => t.name === tool.name), tool);
  assert.equal(TOOL_DEFINITIONS.length, 19); assert.equal(new Set(TOOL_DEFINITIONS.map(t => t.name)).size, 19);
  assert.deepEqual(manifest.legacy.toolNames, legacy.mcpServerManifest.tools.map(t => t.name)); return { newApi: 3, foundation: 2, authoring: 4, legacy: 10 };
});
check('old-four-person-contract-kept-in-compatibility', () => {
  const old = TOOL_DEFINITIONS.find(t => t.name === 'cardinal_audit_combat_simulation');
  assert.equal(old.inputSchema.properties.partyDefinition.minItems, 4); assert.equal(old.inputSchema.properties.partyDefinition.maxItems, 4);
  for (const name of manifest.legacy.toolNames) assert.match(TOOL_DEFINITIONS.find(t => t.name === name).description, /^\[LEGACY compatibility\]/); return manifest.legacy.contractId;
});
const contract = await call('cardinal_get_necromance_contract', { apiVersion: manifest.apiVersion });
check('capability-truth-and-source-digests', () => {
  assert.equal(contract.rulesetVersion, null); assert.equal(contract.gameRuntimeAvailable, false);
  assert.deepEqual(contract.capabilities, manifest.capabilities); assert.equal(contract.capabilities.formalAbilityNames, false);
  const files = contract.provenance.files;
  for (const [path, digest] of Object.entries(files)) assert.equal(sha256(read(path)), digest, path);
  assert.equal(sha256(JSON.stringify(files)), contract.provenance.digest);
  assert.equal(contract.provenance.legacyMasterDataDigest, MASTER_PROVENANCE.masterDataDigest); return { files: Object.keys(files).length, digest: contract.provenance.digest };
});
check('resource-identity-and-design-stage', () => {
  assert.equal(RESOURCE_URIS.length, 21);
  for (const entry of manifest.resources) { const r = resource(entry.uri); assert.equal(r.stage, entry.stage); assert.equal(r.resourceType, entry.type); assert.equal(r.rulesetVersion, null); }
  assert.deepEqual(resource('cardinal://necromance/v1/foundation-rules').data, R.snapshot());
  for (const [suffix, path] of [['skill-adoption-ledger', 'necromance_legacy_skill_ledger.json'], ['save-event-contract', 'necromance_save_event_contract.json'], ['narrative-policy', 'necromance_narrative_policy.json']]) assert.deepEqual(resource('cardinal://necromance/v1/' + suffix).data, json('docs/specs/' + path));
  return manifest.resources;
});
check('old-resource-alias-content', () => {
  const digests = {};
  for (const uri of [...LEGACY_RESOURCE_URIS, 'cardinal://floor/1/context-snapshot', 'cardinal://floor/100/context-snapshot']) {
    assert.deepEqual(resource(uri), resource(uri.replace('cardinal://', 'cardinal://legacy/v2/'))); digests[uri] = sha256(canonicalJson(resource(uri)));
  }
  return digests;
});
check('previous-foundation-evidence-replays-without-new-digest', () => {
  const original = json('docs/design/necromance-reframe/evidence/nb1-02-2026-11-05/example-foundation.json');
  assert.equal(F.validate(original).valid, true); assert.deepEqual(F.generate(original.input), original); return original.digest;
});
const cases = [];
for (const seed of [42, 1729]) for (const depth of [1, 50, 100]) for (let count = 0; count <= 3; count++) {
  const input = { foundationVersion: R.version, seed, protagonistId: 'P', depth, highestSafeDepth: depth,
    growth: { hero: { level: R.levelCap(depth), xp: 0 }, necromancy: { level: Math.max(1, R.levelCap(depth) - 1), xp: 0 } }, core: 'DOMINION',
    undead: Array.from({ length: 12 }, (_, i) => ({ individualId: 'U' + i, origin: { kind: 'ECOLOGICAL_MONSTER', speciesId: ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP'][i % 3], encounterId: 'E' + i, bodyId: 'B' + i, opportunityId: 'O' + i, victoryResultId: 'V' + i }, growth: { level: 1, xp: 0 }, policy: 'ASSAULT' })), deployedIds: Array.from({ length: count }, (_, i) => 'U' + i) };
  const args = { apiVersion: '1.0.0', foundation: F.generate(input) }, before = canonicalJson(args);
  const report = await call('cardinal_validate_necromance_combat_input', args);
  assert.equal(report.party.actorIds.length, count + 1); assert.equal(report.simulation.available, false);
  const preview = await call('cardinal_preview_necromance_ability', { ...args, userId: 'U0', abilityId: 'NRA_PURSUIT' });
  assert.deepEqual(preview.calculation, R.calculateAbility('NRA_PURSUIT', input.growth, depth, { speciesId: 'NRS_WOLF', level: 1 }));
  assert.equal(preview.executionAuthorized, false); assert.equal(canonicalJson(args), before);
  cases.push({ seed, depth, deployed: count, foundationDigest: args.foundation.digest, reportDigest: sha256(canonicalJson(report)), previewDigest: sha256(canonicalJson(preview)) });
}
check('canonical-party-and-ability-calculation-cases', () => { assert.equal(cases.length, 24); return cases; });
const negative = [];
for (const [name, args, code] of [
  ['cardinal_get_necromance_contract', { apiVersion: '99' }, 'UNSUPPORTED_API_VERSION'],
  ['cardinal_get_necromance_contract', { apiVersion: '1.0.0', unknown: true }, 'INVALID_ARGUMENTS'],
  ['cardinal_audit_necromance_combat', {}, 'CAPABILITY_UNAVAILABLE'],
  ['cardinal_bake_floor_package', { floor: 1, compiledManifest: { kind: 'NECROMANCE_FOUNDATION' } }, 'LEGACY_CONTRACT_ONLY'],
]) { try { await call(name, args); negative.push({ name, expected: code, actual: 'ACCEPTED' }); } catch (error) { negative.push({ name, expected: code, actual: error.diagnostic?.code }); } }
check('rejection-and-no-legacy-fallback', () => { assert.ok(negative.every(n => n.actual === n.expected)); return negative; });
const output = { scope: 'MCP_CLI_RESOURCE_CONTRACT_NOT_GAME_RUNTIME', passed: checks.every(c => c.passed), checks,
  inputSha256: Object.fromEntries(['docs/specs/necromance_mcp_manifest.json', 'docs/specs/necromance_narrative_policy.json', 'scripts/audit-necromance-mcp.mjs'].map(p => [p, sha256(read(p))])),
  notExecuted: ['New combat/form/acquisition runtime and 1000 trials', 'New save codec and transactions', 'New world runtime', 'New narrative binding/validation/bake', 'Formal ability names, UI, natural progression and devices'] };
console.log(JSON.stringify(output, null, 2)); if (!output.passed) process.exitCode = 1;
