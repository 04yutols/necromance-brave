import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { CardinalWorldRules, CardinalAdventurerGenerator, CardinalPartyQuestGenerator, QuestExperienceAnalyzer, MASTER_PROVENANCE } from '../packages/cardinal-engine/dist/index.js';
import { createGameSave, GameRuntime, PartyQuestManager, createCloudCheckpoint, restoreCloudCheckpoint } from '../packages/core-runtime/dist/index.js';
import { callCardinalTool } from '../packages/cardinal-mcp/dist/index.js';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';

requireMasterIntegrity();
CardinalWorldRules.validate();
let rosterCases = 0, questDefinitions = 0;
for (const seed of [0, 42, 2026]) {
  const prefix = CardinalAdventurerGenerator.generate(seed, 4).parties;
  for (const count of CardinalWorldRules.rules.world.benchmarkCpuParties) {
    const roster = CardinalAdventurerGenerator.generate(seed, count);
    assert.deepEqual(roster.parties.slice(0, prefix.length), prefix);
    assert.equal(roster.parties.length, count + 1);
    rosterCases++;
  }
}
for (let floor = 1; floor <= 100; floor++) {
  const normal = CardinalPartyQuestGenerator.generate(floor, 42);
  questDefinitions += normal.length;
  for (const mode of ['STANDARD', 'STORY']) {
    const quests = CardinalPartyQuestGenerator.generate(floor, 42, mode);
    quests.forEach(q => CardinalPartyQuestGenerator.assertDefinition(q));
    assert.ok(quests.every(q => q.objectives.every(o => o.condition.kind !== 'BOSS')));
  }
}
assert.equal(questDefinitions, 1296);
for (const floor of [1, 5, 25, 100]) {
  assert.deepEqual(await callCardinalTool('cardinal_generate_party_quests', { floor, masterSeed: 42 }), CardinalPartyQuestGenerator.generate(floor, 42));
}
const model = QuestExperienceAnalyzer.analyze({ floor: 1, seed: 42 });
assert.ok(model.quests.every(q => q.prediction.status === 'UNTRAINED'));
assert.ok(model.experienceCoverage.every(g => g.status === 'INCOMPLETE'));

// This is a settlement fixture, not a reachable-growth or autonomous-world audit.
const a = createGameSave(42120, undefined, { partyQuests: 'STANDARD' });
const b = createGameSave(42120, undefined, { partyQuests: 'STANDARD' });
b.profile.partyQuests = PartyQuestManager.initialize('P0001');
const ga = new GameRuntime(a), gb = new GameRuntime(b);
const id = ga.quests.definitions()[0].id;
const ia = new PartyQuestManager(a).accept(id, 0), ib = new PartyQuestManager(b).accept(id, 0);
assert.notEqual(ia.id, ib.id);
for (const objective of ga.quests.definitions()[0].objectives) {
  if (objective.kind === 'COUNTER') ga.state.counters[objective.key] = objective.required;
  if (objective.kind === 'EXPLORE') ga.state.spotExplorePct[objective.spot] = objective.required;
}
const beforeB = structuredClone(b);
ga.claimQuest(id);
assert.deepEqual(b, beforeB);
assert.equal(gb.quests.views()[0].ready, false);
assert.deepEqual(restoreCloudCheckpoint(createCloudCheckpoint(a)).profile.partyQuests, a.profile.partyQuests);
const oldFloor = JSON.parse(await readFile('docs/verification/fixtures/pre-world-authored-floor.json', 'utf8'));
const legacy = createGameSave(42121, undefined, { campaign: true, floorDefinitions: [oldFloor.definition] });
const restoredLegacy = restoreCloudCheckpoint(createCloudCheckpoint(legacy));
new GameRuntime(restoredLegacy);
assert.deepEqual(restoredLegacy.profile.floorDefinitions, [oldFloor.definition]);
assert.equal(restoredLegacy.profile.partyQuests, undefined);

const combat = await callCardinalTool('cardinal_audit_combat_simulation', { floor: 1, masterSeed: 42, trials: 1000 });
assert.equal(combat.errors, 0);
assert.equal(combat.balancePassed, true);
const sources = {};
for (const path of ['packages/cardinal-engine/src/floors/FloorDefinition.ts', 'packages/cardinal-engine/src/floors/AuthoredFloorResolver.ts', 'scripts/sync-masters.mjs', 'packages/core-runtime/src/dungeon/PartyQuestManager.ts', 'packages/cardinal-mcp/src/tools.ts', 'packages/cardinal-mcp/src/validation.ts', 'packages/ui-client/src/main.ts']) sources[path] = createHash('sha256').update(await readFile(path)).digest('hex');
const report = {
  date: '2026-10-28', scope: 'CARDINAL_FOUNDATION_AND_PARTY_QUEST_ACCEPTANCE', passed: true,
  masterDataDigest: MASTER_PROVENANCE.masterDataDigest, worldRulesDigest: CardinalWorldRules.digest, sources,
  rosterGeneration: { cases: rosterCases, cpuParties: [4, 16, 32, 64], prefixStable: true, liveSimulation: false },
  partyQuestDefinitions: { floors: 100, standardCount: questDefinitions, modes: ['STANDARD', 'STORY'], consumesSharedBoss: false },
  integration: { engineMcpParityFloors: [1, 5, 25, 100], independentAcceptanceAndRewardFixture: true, cloudRoundTrip: true, preWorldAuthoredSavePreserved: true, fixtureType: 'UNIT_SETTLEMENT_NOT_REACHABLE_GROWTH' },
  model: { humanPrediction: 'UNTRAINED', missingEvidencePreserved: true, measuredHumanPlayers: 0 },
  combat,
  remaining: ['WorldSaveV3 and world scheduler', 'Autonomous party expedition driver', 'Shared boss contention and global progression', 'Live population performance measurements', 'Narrative world-state variants and trace evidence metadata', 'Complete STORY combat assistance'],
};
await mkdir('docs/verification', { recursive: true });
await writeFile('docs/verification/world-cardinal-foundation.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: true, rosterCases, questDefinitions, combatTrialsPerSealState: 1000, output: 'docs/verification/world-cardinal-foundation.json' }));
