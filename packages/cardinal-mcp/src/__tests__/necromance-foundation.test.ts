import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { NecromanceFoundation, NECROMANCE_FOUNDATION_MANIFEST } from '@necromance/cardinal-engine';
import { callCardinalTool } from '../index.js';
import { TOOL_DEFINITIONS } from '../toolDefinitions.js';
const input = { foundationVersion: '1.0.0', seed: 42, protagonistId: 'PROTAGONIST', depth: 1, highestSafeDepth: 0,
  growth: { hero: { level: 1, xp: 0 }, necromancy: { level: 1, xp: 0 } }, core: 'DOMINION', undead: [], deployedIds: [] };

test('new MCP tools share canonical generation/validation and preserve separate legacy schemas', async () => {
  const pack = NecromanceFoundation.generate(input);
  assert.deepEqual(await callCardinalTool('cardinal_compile_necromance_foundation', input), pack);
  assert.deepEqual(await callCardinalTool('cardinal_validate_necromance_foundation', { package: pack }), NecromanceFoundation.validate(pack));
  for (const tool of NECROMANCE_FOUNDATION_MANIFEST.tools) assert.deepEqual(TOOL_DEFINITIONS.find(t => t.name === tool.name), tool);
  for (const bad of [{ ...input, rulesetVersion: '2.0.0' }, { ...input, depth: 101 }, { ...input, foundationVersion: '99' }]) await assert.rejects(callCardinalTool('cardinal_compile_necromance_foundation', bad));
  pack.protagonist.stats.atk++;
  await assert.rejects(callCardinalTool('cardinal_validate_necromance_foundation', { package: pack }), /FOUNDATION_DRIFT/);
  await assert.rejects(callCardinalTool('cardinal_validate_necromance_foundation', { package: null, extra: true }));
});

test('CLI and actual stdio protocol compile/validate, with explicit failures and no game side effects', () => {
  const entry = new URL('../index.js', import.meta.url).pathname;
  const cli = spawnSync(process.execPath, [entry, '--call', 'cardinal_compile_necromance_foundation', JSON.stringify(input)], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout), NecromanceFoundation.generate(input));
  const requests = [
    { method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'necromance-foundation', version: '1' } } },
    { method: 'tools/list' },
    { method: 'tools/call', params: { name: 'cardinal_compile_necromance_foundation', arguments: input } },
    { method: 'tools/call', params: { name: 'cardinal_validate_necromance_foundation', arguments: { package: NecromanceFoundation.generate(input) } } },
    { method: 'tools/call', params: { name: 'cardinal_compile_necromance_foundation', arguments: { ...input, foundationVersion: '99' } } },
  ];
  const child = spawnSync(process.execPath, [entry], { input: requests.map((r, id) => JSON.stringify({ jsonrpc: '2.0', id, ...r })).join('\n') + '\n', encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  const replies = child.stdout.trim().split('\n').map(s => JSON.parse(s));
  assert.ok(replies.find(r => r.id === 1).result.tools.some((t: any) => t.name === 'cardinal_validate_necromance_foundation'));
  assert.deepEqual(JSON.parse(replies.find(r => r.id === 2).result.content[0].text), NecromanceFoundation.generate(input));
  assert.equal(JSON.parse(replies.find(r => r.id === 3).result.content[0].text).valid, true);
  assert.equal(replies.find(r => r.id === 4).result.isError, true);
  const bad = spawnSync(process.execPath, [entry, '--call', 'cardinal_compile_necromance_foundation', JSON.stringify({ ...input, depth: 0 })], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /INVALID_INTEGER/);
});
