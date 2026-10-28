import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CardinalAdventurerGenerator, CardinalPartyQuestGenerator, CardinalWorldRules, CardinalMonsterAndSoulGenerator, QuestExperienceAnalyzer, AuthoredFloorResolver, TIER1_STORIES,canonicalJson,sha256 } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, createCloudCheckpoint, restoreCloudCheckpoint,createWorldSave,WorldRuntime } from '@necromance/core-runtime';
import { callCardinalTool, CardinalMcpToolkit, readCardinalResource } from '../index.js';

test('world generation and experience tools use canonical engine functions and reject excess arguments', async () => {
  assert.deepEqual(await callCardinalTool('cardinal_generate_world_roster', { masterSeed: 42, cpuParties: 64 }), CardinalAdventurerGenerator.generate(42, 64));
  assert.deepEqual(await callCardinalTool('cardinal_generate_party_quests', { floor: 5, masterSeed: 42, mode: 'STORY' }), CardinalPartyQuestGenerator.generate(5, 42, 'STORY'));
  const report = await callCardinalTool('cardinal_audit_quest_experience', { floor: 1, masterSeed: 42 });
  assert.deepEqual(report, QuestExperienceAnalyzer.analyze({ floor: 1, seed: 42, mode: 'STANDARD' }));
  assert.deepEqual(readCardinalResource('cardinal://world/rules'), CardinalWorldRules.snapshot());
  await assert.rejects(callCardinalTool('cardinal_generate_world_roster', { masterSeed: 42, cpuParties: 65 }));
  await assert.rejects(callCardinalTool('cardinal_audit_quest_experience', { floor: 1, masterSeed: 42, unrecognized: true }));
});

test('authored Cardinal quests are identical in MCP, game acceptance and restored contracts', async () => {
  const monsters = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42).monsters;
  const pack = CardinalMcpToolkit.bakeFloorPackage(1, TIER1_STORIES[0], 42, {
    floor: 1, masterSeed: 42, storyThemeTitle: '接続の確認',
    spotNames: ['検証の街', '検証の外縁', '検証の前線', '検証の封印機構', '検証の祠', '検証の迷宮'],
    selectedSkeletons: { fieldMobs: [monsters[0].skeleton, monsters[1].skeleton], subDungeonMob: monsters[2].skeleton, labyrinthMob: monsters[3].skeleton, eliteA: 'SKEL_WOLF', eliteB: monsters[5].skeleton, subBoss: monsters[6].skeleton, floorBoss: monsters[7].skeleton },
    subDungeonCombatRule: 'RULE_C_VIP_RESCUE', bossPhase2Concept: '守護者は次の構えへ移る',
  });
  const definition = AuthoredFloorResolver.fromPackage(pack);
  const save = createGameSave(42109, undefined, { partyQuests: 'STANDARD', floorDefinitions: [definition] });
  const generated = await callCardinalTool('cardinal_generate_party_quests', { floor: 1, masterSeed: save.profile.masterSeed, floorDefinition: definition }) as ReturnType<typeof CardinalPartyQuestGenerator.generate>;
  const game = new GameRuntime(save), accepted = game.acceptQuest(generated[0].id);
  assert.match(accepted.definition.briefing, /検証の外縁/);
  assert.deepEqual(accepted.definition, generated[0]);
  const restored = restoreCloudCheckpoint(createCloudCheckpoint(save));
  assert.deepEqual(restored.profile.partyQuests!.instances[generated[0].id].definition, generated[0]);
  const fresh = new GameRuntime(restored); fresh.state.spotExplorePct[1] = 80; fresh.state.counters.QUEST_NORMAL_WINS = 100;
  fresh.claimQuest(generated[0].id);
  assert.equal(restored.profile.partyQuests!.instances[generated[0].id].status, 'CLAIMED');
});

test('actual stdio protocol exposes canonical generators and the live world simulator', async () => {
  const requests = [
    { method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'world-foundation', version: '1' } } },
    { method: 'tools/list' },
    { method: 'tools/call', params: { name: 'cardinal_generate_world_roster', arguments: { masterSeed: 42, cpuParties: 4 } } },
    { method: 'tools/call', params: { name: 'cardinal_generate_party_quests', arguments: { floor: 1, masterSeed: 42 } } },
    { method: 'tools/call', params: { name: 'cardinal_audit_quest_experience', arguments: { floor: 1, masterSeed: 42 } } },
    { method: 'tools/call', params: { name: 'cardinal_audit_world_simulation', arguments: { accountId: 42, cpuParties: 1, ticks: 12 } } },
  ];
  const child = spawnSync(process.execPath, [new URL('../index.js', import.meta.url).pathname], { input: requests.map((request, id) => JSON.stringify({ jsonrpc: '2.0', id, ...request })).join('\n') + '\n', encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  const responses = child.stdout.trim().split('\n').map(line => JSON.parse(line));
  const tools = responses.find(r => r.id === 1).result.tools;
  assert.ok(tools.some((t: { name: string }) => t.name === 'cardinal_audit_quest_experience'));
  assert.ok(tools.some((t: { name: string }) => t.name === 'cardinal_audit_world_simulation'));
  assert.deepEqual(JSON.parse(responses.find(r => r.id === 2).result.content[0].text), CardinalAdventurerGenerator.generate(42, 4));
  assert.deepEqual(JSON.parse(responses.find(r => r.id === 3).result.content[0].text), CardinalPartyQuestGenerator.generate(1, 42));
  assert.deepEqual(JSON.parse(responses.find(r => r.id === 4).result.content[0].text), QuestExperienceAnalyzer.analyze({ floor: 1, seed: 42, mode: 'STANDARD' }));
  const runtime=new WorldRuntime(createWorldSave(42,{cpuParties:1,worldId:'AUDIT_42'}));await runtime.advanceTicks(12);
  const audited=JSON.parse(responses.find(r=>r.id===5).result.content[0].text);
  assert.equal(audited.passed,true);assert.equal(audited.liveSimulation,true);assert.equal(audited.stateDigest,sha256(canonicalJson(runtime.snapshot())));
  await assert.rejects(callCardinalTool('cardinal_audit_world_simulation',{accountId:42,ticks:1001}));
  await assert.rejects(callCardinalTool('cardinal_audit_world_simulation',{accountId:42,grantXp:100}));
});
