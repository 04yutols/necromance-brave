import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CardinalWorldRules as Rules, CardinalAdventurerGenerator as Roster, CardinalPartyQuestGenerator as Quests, CardinalFloorQuestGenerator as Legacy, CardinalCpuPlanner as Planner, QuestExperienceAnalyzer as Experience, CardinalFloorPackage, AuthoredFloorResolver, MASTER_PROVENANCE, canonicalJson, sha256, validateNarrative } from '../index.js';

test('world roster prefixes remain stable at 4, 16, 32 and 64 independent parties', () => {
  Rules.validate();
  for (const seed of [0, 42, 2026]) {
    const small = Roster.generate(seed, 4);
    for (const count of [4, 16, 32, 64]) {
      const large = Roster.generate(seed, count);
      assert.deepEqual(large.parties.slice(0, 5), small.parties);
      assert.equal(large.parties.length, count + 1);
      const members = large.parties.flatMap(p => p.members);
      assert.equal(new Set(members.map(m => m.id)).size, members.length);
      assert.equal(new Set(members.map(m => m.name)).size, members.length);
      assert.deepEqual(large, Roster.generate(seed, count));
    }
  }
  for (const count of [0, 65, NaN, 1.5]) assert.throws(() => Roster.generate(42, count));
  assert.throws(() => Roster.generate(-1));
});

test('all hundred floors expose independent quest contracts without consuming the world boss', () => {
  let count = 0;
  for (let floor = 1; floor <= 100; floor++) {
    const normal = Quests.generate(floor, 42), story = Quests.generate(floor, 42, 'STORY'), old = Legacy.generate(floor, 42);
    count += normal.length;
    for (const [i, q] of normal.entries()) {
      Quests.assertDefinition(q);
      assert.deepEqual(q.reward, old[i].reward);
      assert.ok(q.objectives.every(o => (o.condition.kind as string) !== 'BOSS'));
      assert.equal(validateNarrative(floor, q.title + '\n' + q.briefing + '\n' + q.completion).valid, true);
      assert.deepEqual(q.reward, story[i].reward);
      if (q.offerAfterWorldClear) assert.equal(q.requiredForDeparture, false);
    }
    assert.deepEqual(normal, Quests.generate(floor, 42));
    assert.notDeepEqual(normal, story);
  }
  assert.equal(count, 1296);
});

test('CPU planner rejects corrupt observations and preserves a goal within the switching margin', () => {
  const candidate = { quest: 10000, growth: 0, discovery: 0, cooperation: 0, risk: 0, time: 0, cost: 0 };
  const result = Planner.select('CAUTIOUS', [{ ...candidate, key: 'current' }, { ...candidate, key: 'alternative', growth: 1000 }], 'current');
  assert.equal(result.selectedKey, 'current');
  assert.throws(() => Planner.select('CAUTIOUS', [{ ...candidate, key: 'bad', risk: Infinity }]));
  assert.throws(() => Planner.select('CAUTIOUS', [{ ...candidate, key: 'duplicate' }, { ...candidate, key: 'duplicate' }]));
});

test('experience reports keep absent evidence unknown and cannot infer human satisfaction', () => {
  const q = Quests.generate(1, 42)[0];
  const blank = Experience.analyze({ floor: 1, seed: 42 });
  assert.equal(blank.quests[0].validity, 'UNKNOWN');
  assert.ok(blank.quests[0].modeledSatisfaction.every(s => s.status === 'BLOCKED' && s.score === null));
  assert.ok(blank.experienceCoverage.every(g => g.status === 'INCOMPLETE'));
  const required = Quests.generate(1, 42).filter(q => q.requiredForDeparture).flatMap(q => q.objectives).filter(o => o.condition.kind === 'COUNTER' && o.condition.key === 'QUEST_NORMAL_WINS');
  assert.equal(blank.staticCounterRequirements.counterMaximums.QUEST_NORMAL_WINS, Math.max(...required.map(o => o.condition.kind === 'COUNTER' ? o.condition.required : 0)));
  assert.equal(blank.staticCounterRequirements.combinedBattleCount, null);
  const report = Experience.analyze({ floor: 1, seed: 42, history: [q], evidence: { [q.id]: { reachability: { status: 'PASS', evidenceRef: 'trace:reachable' }, pacing: { routineStreak: 3, extraReturns: 0, evidenceRef: 'trace:actions' } } } }).quests[0];
  assert.equal(report.axes.novelty, 0);
  assert.equal(report.axes.pacing, 1);
  assert.equal(report.axes.discovery, null);
  assert.deepEqual(report.prediction, { status: 'UNTRAINED', independentPlayers: 0 });
  assert.ok(report.modeledSatisfaction.every(s => s.status === 'PARTIAL' && s.bounds![0] <= s.bounds![1]));
  const renamed = structuredClone(q); renamed.title = '異なる題名';
  const { definitionDigest: _, ...body } = renamed; renamed.definitionDigest = sha256(canonicalJson(body));
  assert.equal(Experience.analyze({ floor: 1, seed: 42, history: [renamed] }).quests[0].axes.novelty, 0);
  assert.throws(() => Experience.analyze({ floor: 1, seed: 42, evidence: { [q.id]: { discovery: { newFacts: ['unknown'], reachableFacts: [], answeredQuestions: [], resolvableQuestions: [], deliveredResponses: [], expectedResponses: [], evidenceRef: 'trace:invalid' } } } }));
  assert.throws(() => Experience.analyze({ floor: 1, seed: 42, evidence: { UNKNOWN: {} } }));
});

test('six observed axes reproduce the four independently specified preference scores', () => {
  const q = Quests.generate(1, 42)[0], previous = structuredClone(q);
  previous.objectives.push({ id: 'previous-extra', condition: { kind: 'EXPLORE', spot: 2, required: 20 }, basis: 'CURRENT_STATE' });
  const { definitionDigest: _, ...body } = previous;
  previous.definitionDigest = sha256(canonicalJson(body));
  const evidence = {
    reachability: { status: 'PASS' as const, evidenceRef: 'fixture:reachability' },
    combat: { trials: 1000, wins: 500, baselineWins: 500, bestWins: 600, evidenceRef: 'fixture:combat' },
    choices: [{ outcomes: ['a', 'b', 'c', 'd'], evidenceRef: 'fixture:choice-a' }, { outcomes: ['a', 'a'], evidenceRef: 'fixture:choice-b' }],
    discovery: { newFacts: ['f'], reachableFacts: ['f'], answeredQuestions: ['q'], resolvableQuestions: ['q'], deliveredResponses: ['r'], expectedResponses: ['r'], evidenceRef: 'fixture:discovery' },
    growth: { needs: [{ resource: 'col' as const, required: q.reward.col * 5 / 4, owned: 0, priority: 1 }], evidenceRef: 'fixture:growth' },
    pacing: { routineStreak: 11, extraReturns: 0, evidenceRef: 'fixture:pacing' },
  };
  const result = Experience.analyze({ floor: 1, seed: 42, history: [previous], evidence: { [q.id]: evidence } });
  for (const [axis, expected] of Object.entries({ mastery: 0.75, agency: 0.5, discovery: 1, novelty: 0.25, rewardFit: 0.8, pacing: 0.6 })) assert.ok(Math.abs(result.quests[0].axes[axis as keyof typeof result.quests[0]['axes']]! - expected) < 1e-12, axis);
  for (const [index, expected] of [63.5, 64.25, 68.5, 74.25].entries()) {
    const score = result.quests[0].modeledSatisfaction[index];
    assert.equal(score.status, 'SCORED'); assert.ok(Math.abs(score.score! - expected) < 1e-12);
  }
  assert.ok(result.experienceCoverage.every(g => g.status === 'PASS'));
  assert.ok(result.quests[0].diagnostics.some(d => d.code === 'WEAK_EXPERIENCE_AXIS' && d.axis === 'novelty'));
  const blocked = Experience.analyze({ floor: 1, seed: 42, history: [previous], evidence: { [q.id]: { ...evidence, reachability: { status: 'FAIL', evidenceRef: 'fixture:unreachable' } } } });
  assert.ok(blocked.quests[0].modeledSatisfaction.every(s => s.status === 'BLOCKED' && s.score === null));
  assert.ok(blocked.experienceCoverage.every(g => g.status !== 'PASS'));
});

test('pre-world authored packages retain their exact data while unknown masters and altered math are rejected', async () => {
 for(const [file,key]of [['pre-world-authored-floor.json','preWorldMasterDataDigest'],['pre-runtime-authored-floor.json','foundationMasterDataDigest']]as const){
  const fixture = JSON.parse(await readFile(new URL('../../../../docs/verification/fixtures/'+file, import.meta.url), 'utf8'));
  const d = fixture.definition;
  assert.equal(MASTER_PROVENANCE[key], d.masterDataDigest);
  AuthoredFloorResolver.validate([d]);
  const pack = CardinalFloorPackage.bakeFloorPackage(d.floor, d.narrative, d.authoredSeed, d.intent);
  pack.floorDefinition = structuredClone(d); pack.masterDataDigest = d.masterDataDigest;
  assert.equal(sha256(canonicalJson(pack)), fixture.packageCanonicalDigest);
  assert.deepEqual(AuthoredFloorResolver.fromPackage(pack), d);
  pack.ecosystem.monsters[7].hp++;
  assert.throws(() => AuthoredFloorResolver.fromPackage(pack), /canonical definitions/);
  const unknown = { ...d, masterDataDigest: '0'.repeat(64) };
  const { definitionId: _, ...body } = unknown; unknown.definitionId = sha256(canonicalJson(body));
  assert.throws(() => AuthoredFloorResolver.validate([unknown]), /master digest/);
 }
});
