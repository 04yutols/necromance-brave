import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { NecromanceFoundation as F, NecromanceRules as R, NecromanceContractError, CardinalFloorScaler, TEXT_VARIABLES, skills, manifest as legacyManifest } from '@necromance/cardinal-engine';
import { callCardinalTool, readCardinalResource } from '../index.js';
import { TOOL_DEFINITIONS } from '../toolDefinitions.js';
import { RESOURCE_URIS, LEGACY_RESOURCE_URIS } from '../resources.js';
import { NECROMANCE_API_MANIFEST as M } from '../necromance.js';

const entry = new URL('../index.js', import.meta.url).pathname;
const input = (count = 3, owned = count) => ({ foundationVersion: R.version, seed: 42, protagonistId: 'P', depth: 1, highestSafeDepth: 0,
  growth: { hero: { level: 2, xp: 0 }, necromancy: { level: 3, xp: 0 } }, core: 'DOMINION',
  undead: Array.from({ length: owned }, (_, i) => ({ individualId: 'U' + i, origin: { kind: 'ECOLOGICAL_MONSTER', speciesId: ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP'][i % 3], encounterId: 'E' + i, bodyId: 'B' + i, opportunityId: 'O' + i, victoryResultId: 'V' + i }, growth: { level: 1, xp: 0 }, policy: 'ASSAULT' })), deployedIds: Array.from({ length: count }, (_, i) => 'U' + i) });
const args = (count = 3, owned = count) => ({ apiVersion: '1.0.0', foundation: F.generate(input(count, owned)) });
const reject = (name: string, value: unknown, code: string) => assert.rejects(callCardinalTool(name, value as Record<string, unknown>), (e: unknown) => {
  assert.ok(e instanceof NecromanceContractError);
  assert.equal(e.diagnostic.code, code); assert.ok(e.diagnostic.path); assert.ok(e.diagnostic.ruleId); assert.ok(e.diagnostic.repairHint); return true;
});

test('public manifest, output contracts and legacy tool identities agree', async () => {
  assert.equal(TOOL_DEFINITIONS.length, 19);
  assert.equal(new Set(TOOL_DEFINITIONS.map(t => t.name)).size, 19);
  for (const t of M.tools) assert.deepEqual(TOOL_DEFINITIONS.find(d => d.name === t.name), t);
  assert.deepEqual(M.legacy.toolNames, legacyManifest.mcpServerManifest.tools.map(t => t.name));
  for (const name of M.legacy.toolNames) assert.match(TOOL_DEFINITIONS.find(t => t.name === name)!.description, /^\[LEGACY compatibility\]/);
  const result: any = await callCardinalTool('cardinal_get_necromance_contract', { apiVersion: '1.0.0' });
  assert.equal(result.rulesetVersion, null); assert.equal(result.capabilities.combatSimulation, false);
  assert.equal(result.capabilities.saveReadWrite, false); assert.equal(result.capabilities.formalAbilityNames, false);
  assert.deepEqual(result.resources, M.resources.map(r => r.uri));
  for (const name of Object.keys(M.unsupportedOperations)) {
    assert.ok(!TOOL_DEFINITIONS.some(t => t.name === name));
    await reject(name, { apiVersion: '1.0.0' }, 'CAPABILITY_UNAVAILABLE');
  }
  await reject('cardinal_unknown_necromance_operation', {}, 'UNKNOWN_TOOL');
});

test('combat definitions support zero through three deployed, twelve owned and repeated species without simulation', async () => {
  for (let count = 0; count <= 3; count++) {
    const value = args(count, 12), before = structuredClone(value);
    const result: any = await callCardinalTool('cardinal_validate_necromance_combat_input', value);
    assert.deepEqual(result.party.actorIds, ['P', ...value.foundation.input.deployedIds]);
    assert.equal(result.party.undeadIds.length, count);
    assert.equal(result.gameRuntimeAvailable, false); assert.equal(result.simulation.available, false);
    assert.equal(result.scope, 'COMBAT_DEFINITION_ONLY'); assert.ok(!('trials' in result)); assert.ok(!('winRate' in result));
    assert.deepEqual(value, before);
  }
});

test('ability previews use canonical Rules for six sources and retain learning, core, species and standby boundaries', async () => {
  const value = args(3, 4), before = structuredClone(value);
  for (const abilityId of ['NRA_WEAPON_APPLICATION', 'NRA_HERO_ATTACK', 'NRA_BIND', 'NRA_RESONANCE', 'NRA_DEMON_STRIKE']) {
    const result: any = await callCardinalTool('cardinal_preview_necromance_ability', { ...value, userId: 'P', abilityId });
    assert.deepEqual(result.calculation, R.calculateAbility(abilityId, value.foundation.input.growth, 1));
    assert.equal(result.executionAuthorized, false); assert.equal(result.formState, 'UNLEARNED');
    assert.equal(result.learningState, ['NRA_HERO_ATTACK', 'NRA_BIND'].includes(abilityId) ? 'INITIAL_LEARNED' : 'NOT_LEARNED');
  }
  const undead: any = await callCardinalTool('cardinal_preview_necromance_ability', { ...value, userId: 'U3', abilityId: 'NRA_PURSUIT' });
  assert.deepEqual(undead.calculation, R.calculateAbility('NRA_PURSUIT', value.foundation.input.growth, 1, { speciesId: 'NRS_WOLF', level: 1 }));
  assert.equal(undead.learningState, 'SPECIES_DEFINITION'); assert.equal(undead.deploymentState, 'STANDBY');
  assert.deepEqual(value, before);
  for (const [userId, abilityId, code] of [
    ['COMPANION_SOUL', 'NRA_HERO_ATTACK', 'UNKNOWN_INDIVIDUAL'], ['P', 'NRA_UNKNOWN', 'UNKNOWN_ABILITY'],
    ['P', 'NRA_PURSUIT', 'ABILITY_USER_MISMATCH'], ['U0', 'NRA_HERO_ATTACK', 'ABILITY_USER_MISMATCH'],
    ['U1', 'NRA_PURSUIT', 'INELIGIBLE_ABILITY'], ['P', 'NRA_WARD', 'INELIGIBLE_CORE'],
    ['P', 'NBD_RESONANCE_BREAK', 'UNKNOWN_ABILITY'],
  ]) await reject('cardinal_preview_necromance_ability', { ...value, userId, abilityId }, code);
});

test('version, finite JSON, shape, origin, ownership and canonical package drift fail without coercion', async () => {
  const name = 'cardinal_validate_necromance_combat_input';
  for (const value of [{ ...args(), apiVersion: '99' }, { ...args(), apiVersion: 'NB-RULES-DESIGN-1.3.0' }]) await reject(name, value, 'UNSUPPORTED_API_VERSION');
  for (const value of [{ foundation: args().foundation }, { ...args(), trials: 1 }, { ...args(), partyDefinition: [] }, { ...args(), foundation: null }]) await reject(name, value, 'INVALID_ARGUMENTS');
  const drift = args(); drift.foundation.protagonist.stats.atk++; await reject(name, drift, 'FOUNDATION_DRIFT');
  const version = args(); version.foundation.input.foundationVersion = '99'; await reject(name, version, 'UNSUPPORTED_VERSION');
  const deployment = args(); deployment.foundation.input.deployedIds.push('U0'); await reject(name, deployment, 'PARTY_LIMIT');
  const duplicate = input(); duplicate.undead[1].origin.bodyId = 'B0'; await reject('cardinal_compile_necromance_foundation', duplicate, 'DUPLICATE_ID');
  const origin: any = input(); origin.undead[0].origin = { kind: 'HERO_SOUL', sourceId: 'SOUL' }; await reject('cardinal_compile_necromance_foundation', origin, 'INELIGIBLE_ORIGIN');
  const cycle: any = { apiVersion: '1.0.0' }; cycle.self = cycle;
  for (const v of [cycle, { apiVersion: '1.0.0', extra: NaN }, { apiVersion: '1.0.0', extra: undefined }, { apiVersion: '1.0.0', extra: Infinity }, { apiVersion: '1.0.0', extra: new Date() }]) await reject('cardinal_get_necromance_contract', v, 'NON_JSON_DATA');
  await reject('cardinal_get_necromance_contract', { apiVersion: '1.0.0', extra: 'x'.repeat(65536) }, 'REQUEST_BUDGET');
});

test('new envelopes never enter a legacy four-person, narrative or bake path', async () => {
  for (const name of ['cardinal_audit_combat_simulation', 'cardinal_compile_semantic_intent', 'cardinal_validate_narrative_and_script', 'cardinal_bake_floor_package']) {
    await reject(name, { floor: 1, ...args(0) }, 'LEGACY_CONTRACT_ONLY');
  }
  await reject('cardinal_bake_floor_package', { floor: 1, compiledManifest: args().foundation }, 'LEGACY_CONTRACT_ONLY');
  await reject('cardinal_audit_combat_simulation', { floor: 1, partyDefinition: [args().foundation.protagonist] }, 'LEGACY_CONTRACT_ONLY');
  await assert.rejects(callCardinalTool('cardinal_audit_combat_simulation', { floor: 1, trials: 1, partyDefinition: [] }));
  assert.deepEqual(await callCardinalTool('cardinal_compute_floor_scaling', { floorStart: 1, floorEnd: 1 }), [CardinalFloorScaler.computeFloorSnapshot(1)]);
});

test('versioned resources preserve all legacy contents and expose actual foundation, design adoption and narrative boundaries', () => {
  assert.equal(RESOURCE_URIS.length, 21);
  for (const uri of [...LEGACY_RESOURCE_URIS, 'cardinal://floor/1/context-snapshot', 'cardinal://floor/100/context-snapshot']) {
    assert.deepEqual(readCardinalResource(uri.replace('cardinal://', 'cardinal://legacy/v2/')), readCardinalResource(uri));
  }
  assert.deepEqual(readCardinalResource('cardinal://legacy/v2/skills/weapon-tree-master'), skills);
  const rules: any = readCardinalResource('cardinal://necromance/v1/foundation-rules'); assert.deepEqual(rules.data, R.snapshot());
  rules.data.abilities[0].spCost = 999;
  assert.deepEqual((readCardinalResource('cardinal://necromance/v1/foundation-rules') as any).data, R.snapshot());
  const policy: any = readCardinalResource('cardinal://necromance/v1/narrative-policy');
  assert.deepEqual(policy.data.legacyVariables, [...TEXT_VARIABLES]); assert.equal(policy.data.requiredLegacyAnchors, false);
  assert.equal(policy.data.legacySpireLoreRequired, false); assert.equal(policy.data.bindingRuntimeAvailable, false);
  assert.equal(policy.data.abilityNaming.formalNamesAvailable, false);
  for (const r of M.resources) { const resource: any = readCardinalResource(r.uri); assert.equal(resource.stage, r.stage); assert.equal(resource.rulesetVersion, null); }
  for (const uri of ['cardinal://necromance/v99/foundation-rules', 'cardinal://necromance/v1/no-such-resource']) assert.throws(() => readCardinalResource(uri), NecromanceContractError);
});

test('CLI tools, resources, structured failures and successful results match library execution', async () => {
  const cli = (...argv: string[]) => spawnSync(process.execPath, [entry, ...argv], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(cli('--list-tools').stdout), TOOL_DEFINITIONS);
  assert.deepEqual(JSON.parse(cli('--list-resources').stdout), RESOURCE_URIS);
  for (const uri of M.resources.map(r => r.uri)) {
    const result = cli('--resource', uri); assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout), readCardinalResource(uri));
  }
  const value = { ...args(), userId: 'U0', abilityId: 'NRA_PURSUIT' };
  const result = cli('--call', 'cardinal_preview_necromance_ability', JSON.stringify(value));
  assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout), await callCardinalTool('cardinal_preview_necromance_ability', value));
  const bad = cli('--call', 'cardinal_preview_necromance_ability', JSON.stringify({ ...value, userId: 'SOUL' }));
  assert.notEqual(bad.status, 0); assert.equal(bad.stdout, ''); assert.equal(JSON.parse(bad.stderr).code, 'UNKNOWN_INDIVIDUAL');
  const invalidJson = cli('--call', 'cardinal_get_necromance_contract', '{'); assert.notEqual(invalidJson.status, 0); assert.equal(JSON.parse(invalidJson.stderr).code, 'INVALID_JSON_INPUT');
  const unknown = cli('--resource', 'cardinal://necromance/v99/foundation-rules'); assert.notEqual(unknown.status, 0); assert.equal(JSON.parse(unknown.stderr).code, 'UNSUPPORTED_API_VERSION');
});

test('actual SDK stdio validates advertised output schemas, resources, templates and structured diagnostic failures', async () => {
  const client = new Client({ name: 'necromance-api-test', version: '1' });
  const transport = new StdioClientTransport({ command: process.execPath, args: [entry], stderr: 'pipe' });
  try {
    await client.connect(transport);
    const tools = (await client.listTools()).tools; assert.equal(tools.length, TOOL_DEFINITIONS.length);
    for (const name of M.tools.map(t => t.name)) {
      const value = name === 'cardinal_get_necromance_contract' ? { apiVersion: '1.0.0' } : name === 'cardinal_preview_necromance_ability' ? { ...args(), userId: 'P', abilityId: 'NRA_HERO_ATTACK' } : args(0);
      const result = await client.callTool({ name, arguments: value });
      assert.equal(result.isError, undefined); assert.deepEqual(result.structuredContent, await callCardinalTool(name, value));
      assert.deepEqual(JSON.parse((result.content as { text: string }[])[0].text), result.structuredContent);
    }
    const listed = await client.listResources(); assert.deepEqual(listed.resources.map(r => r.uri), RESOURCE_URIS);
    for (const uri of M.resources.map(r => r.uri)) {
      const result = await client.readResource({ uri });
      assert.ok('text' in result.contents[0]);
      assert.deepEqual(JSON.parse(result.contents[0].text), readCardinalResource(uri));
    }
    assert.equal((await client.listResourceTemplates()).resourceTemplates.length, 2);
    const bad = await client.callTool({ name: 'cardinal_get_necromance_contract', arguments: { apiVersion: '99' } });
    assert.equal(bad.isError, true); assert.equal(JSON.parse((bad.content as { text: string }[])[0].text).code, 'UNSUPPORTED_API_VERSION');
    await assert.rejects(client.readResource({ uri: 'cardinal://necromance/v99/foundation-rules' }), /UNSUPPORTED_API_VERSION/);
  } finally { await client.close(); }
});
