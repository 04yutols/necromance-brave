import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CardinalMcpToolkit, readCardinalResource } from '../index.js';

test('toolkit and five resource contracts', () => {
  assert.equal(CardinalMcpToolkit.computeFloorScaling(1, 100).length, 100);
  assert.throws(() => CardinalMcpToolkit.computeFloorScaling(10, 1));
  assert.equal((readCardinalResource('cardinal://floor/100/context-snapshot') as { tier: number }).tier, 10);
  assert.throws(() => readCardinalResource('cardinal://floor/101/context-snapshot'));
  assert.equal(CardinalMcpToolkit.validateNarrativeAndScript(1, '{bogus}').valid, false);
});
test('soul coefficient resources and baked packages reject stale or mismatched souls', async () => {
  const { CardinalMonsterAndSoulGenerator, CardinalSoulRules, TIER1_STORIES } = await import('@necromance/cardinal-engine');
  const resource = readCardinalResource('cardinal://catalog/skeletons-and-rules') as { soulRules: { version: string; effects: object } };
  assert.equal(resource.soulRules.version, CardinalSoulRules.version); assert.equal(Object.keys(resource.soulRules.effects).length, 14);
  const baked = CardinalMcpToolkit.bakeFloorPackage(1, TIER1_STORIES[0], 42);
  assert.equal(baked.soulRulesetVersion, '1.0.0');
  for (const mutate of [(s: any) => { delete s.rulesetVersion; }, (s: any) => { s.burst.damageMult++; }, (s: any) => { s.grade = 'COMMON_SOUL'; }, (s: any) => { s.skeleton = 'SKEL_UNKNOWN'; }]) {
    const ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42); mutate(ecosystem.souls[7]);
    assert.throws(() => CardinalMcpToolkit.bakeFloorPackage(1, TIER1_STORIES[0], 42, undefined, { ecosystem }), /soul/);
  }
});
test('progression resources and baking reject stale XP, DEF and AGI definitions', async () => {
  const { CardinalMonsterAndSoulGenerator, CardinalProgressionRules, TIER1_STORIES } = await import('@necromance/cardinal-engine');
  const resource = readCardinalResource('cardinal://catalog/skeletons-and-rules') as { progressionRules: { version: string } };
  assert.equal(resource.progressionRules.version, CardinalProgressionRules.version);
  assert.equal(CardinalMcpToolkit.bakeFloorPackage(1, TIER1_STORIES[0], 42).progressionRulesetVersion, '1.0.0');
  for (const field of ['xpReward', 'def', 'agi'] as const) {
    const ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42); ecosystem.monsters[0][field]!++;
    assert.throws(() => CardinalMcpToolkit.bakeFloorPackage(1, TIER1_STORIES[0], 42, undefined, { ecosystem }), /XP|DEF\/AGI/);
  }
});
test('trap resources and baked chest context include the canonical mimic and current rules', async () => {
  const { CardinalTrapRules, TIER1_STORIES } = await import('@necromance/cardinal-engine');
  const context = readCardinalResource('cardinal://floor/100/context-snapshot') as { trap: { dc: number } };
  assert.equal(context.trap.dc, 2010);
  const baked = CardinalMcpToolkit.bakeFloorPackage(1, TIER1_STORIES[0], 42);
  assert.equal(baked.trapRulesetVersion, '1.0.0'); assert.equal(baked.schemaVersion, '2.11.0'); assert.equal(baked.economyRulesetVersion, '1.0.0'); assert.equal(baked.facilities.meals.MID.cost.meat, 2);
  assert.deepEqual(baked.trap.mimic, CardinalTrapRules.generateMimic(1, 42));
  assert.equal(baked.trap.context.effect, 'POISON');
});
test('MCP stdio initialize, tools, resource and errors are valid JSON-RPC without log noise', () => {
  const requests = [ { method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'integration-test', version: '1' } } }, { method: 'tools/list' }, { method: 'resources/read', params: { uri: 'cardinal://floor/1/context-snapshot' } }, { method: 'tools/call', params: { name: 'cardinal_compute_floor_scaling', arguments: { floorStart: 1, floorEnd: 100 } } }, { method: 'tools/call', params: { name: 'unknown' } } ];
  const child = spawnSync(process.execPath, [new URL('../index.js', import.meta.url).pathname], { input: requests.map((r, i) => JSON.stringify({ jsonrpc: '2.0', id: i, ...r })).join('\n') + '\n', encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  const replies = child.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(replies.length, 5); assert.equal(replies[0].result.serverInfo.name, 'cardinal-mcp');
  assert.equal(JSON.parse(replies[3].result.content[0].text).length, 100); assert.ok(replies[4].error || replies[4].result.isError);
});

test('SDK SSE transport accepts initialize and serves all six tools', async () => {
  const { startSseServer } = await import('../server.js');
  const { callCardinalTool } = await import('../index.js');
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { SSEClientTransport } = await import('@modelcontextprotocol/sdk/client/sse.js');
  const http = await startSseServer(callCardinalTool, 0);
  const port = (http.address() as { port: number }).port;
  const client = new Client({ name: 'cardinal-test', version: '1' });
  try {
    await client.connect(new SSEClientTransport(new URL(`http://127.0.0.1:${port}/sse`)));
    const listed = await client.listTools(); assert.equal(listed.tools.length, 6);
    const scaling = await client.callTool({ name: 'cardinal_compute_floor_scaling', arguments: { floorStart: 1, floorEnd: 100 } });
    assert.equal(JSON.parse((scaling.content as { text: string }[])[0].text).length, 100);
    const invalid = await client.callTool({ name: 'cardinal_compute_floor_scaling', arguments: { floorStart: 0, floorEnd: 1 } }); assert.equal(invalid.isError, true);
  } finally { await client.close(); http.closeAllConnections(); await new Promise<void>((resolve, reject) => http.close(error => error ? reject(error) : resolve())); }
});
test('narrative validators reject malformed bundles and baking never accepts invalid HP or narrative', async () => {
  const { TIER1_STORIES, CardinalMonsterAndSoulGenerator } = await import('@necromance/cardinal-engine');
  const good = TIER1_STORIES[0];
  assert.equal(CardinalMcpToolkit.validateNarrativeAndScript(1, good).valid, true);
  const bad = structuredClone(good); bad.anchors.ANC_01_ARRIVAL = '{unlisted_variable}';
  assert.throws(() => CardinalMcpToolkit.bakeFloorPackage(1, bad));
  const ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42); ecosystem.monsters[7].hp++;
  assert.throws(() => CardinalMcpToolkit.bakeFloorPackage(1, good, 42, undefined, { ecosystem }));
  const badAtk = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42); badAtk.monsters[7].atk++;
  assert.throws(() => CardinalMcpToolkit.bakeFloorPackage(1, good, 42, undefined, { ecosystem: badAtk }), /ATK/);
  const baked = CardinalMcpToolkit.bakeFloorPackage(1, good, 42);
  assert.equal(baked.scalingRulesetVersion, '2.2.0'); assert.match(baked.masterDataDigest, /^[a-f0-9]{64}$/);
  const stale = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42); stale.context.scaling.totalMapRewardCol++;
  assert.throws(() => CardinalMcpToolkit.bakeFloorPackage(1, good, 42, undefined, { ecosystem: stale }), /scaling is stale/);
});
test('special encounter audits are exposed through the existing tool without applying floor-boss target bands',async()=>{
 const {callCardinalTool}=await import('../index.js');for(const rule of['RULE_A_SEAL_CORE','RULE_B_PART_BREAK','RULE_C_VIP_RESCUE','RULE_D_TREASURE_HUNT','RULE_E_MIRROR_DUEL']){const result=await callCardinalTool('cardinal_audit_combat_simulation',{floor:10,encounterRule:rule,trials:20,masterSeed:42})as{passed:boolean;mode:string;errors:number};assert.equal(result.mode,'SPECIAL_ENCOUNTER');assert.equal(result.errors,0);assert.equal(result.passed,true);}await assert.rejects(callCardinalTool('cardinal_audit_combat_simulation',{floor:10,encounterRule:'UNKNOWN'}));
});
