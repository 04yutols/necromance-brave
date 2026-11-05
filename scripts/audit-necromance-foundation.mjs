import assert from 'node:assert/strict';
import { NecromanceFoundation as F, NecromanceRules as R, CardinalFloorScaler as S, CardinalMonsterAndSoulGenerator as G, MASTER_PROVENANCE, canonicalJson, sha256 } from '../packages/cardinal-engine/dist/index.js';
const seeds = [42, 1729];
let calculationCases = 0;
const packages = [];
for (const seed of seeds) for (let depth = 1; depth <= 100; depth++) {
  const input = { foundationVersion: R.version, seed, protagonistId: 'PROTAGONIST', depth, highestSafeDepth: depth,
    growth: { hero: { level: R.levelCap(depth), xp: 0 }, necromancy: { level: R.levelCap(depth), xp: 0 } }, core: 'DOMINION',
    undead: ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP'].map((speciesId, i) => ({ individualId: 'U' + i, origin: { kind: 'ECOLOGICAL_MONSTER', speciesId, encounterId: 'ENCOUNTER_' + i, bodyId: 'BODY_' + i, opportunityId: 'OPPORTUNITY_' + i, victoryResultId: 'RESULT_' + i }, growth: { level: R.levelCap(depth), xp: 0 }, policy: 'ASSAULT' })), deployedIds: ['U0', 'U1', 'U2'] };
  const pack = F.generate(input);
  assert.deepEqual(pack.scaling.snapshot, S.computeFloorSnapshot(depth));
  assert.deepEqual(pack, F.generate(structuredClone(input)));
  assert.equal(F.validate(JSON.parse(JSON.stringify(pack))).valid, true);
  const reward = F.rewardPreview(input, 250);
  assert.deepEqual(reward.hero, reward.necromancy);
  for (const individual of Object.values(reward.individuals)) assert.deepEqual(individual, reward.hero);
  for (const u of pack.individuals) for (const key of Object.keys(u.stats.base)) {
    const limit = R.snapshot().tuning.linkCapBps[key];
    assert.ok(u.stats.linkBps[key] <= limit);
    assert.equal(u.stats.effective[key], Math.floor(u.stats.base[key] * (10000 + u.stats.linkBps[key]) / 10000));
  }
  packages.push(pack.digest); calculationCases++;
}
const oldEcosystems = seeds.map(seed => ({ seed, digest: sha256(canonicalJson(Array.from({ length: 100 }, (_, i) => G.generateFloorEcosystem(i + 1, seed)))) }));
const crossover = S.verifyCrossoverInequalities(100);
assert.equal(crossover.passed, true);
console.log(JSON.stringify({ scope: 'FOUNDATION_CALCULATIONS_NOT_COMBAT_OR_REACHABILITY', passed: true, foundationVersion: R.version,
  calculationCases, seeds, depths: [1, 100], packageSetDigest: sha256(canonicalJson(packages)), ruleValidation: R.validate(),
  legacy: { masterDataDigest: MASTER_PROVENANCE.masterDataDigest, ecosystems: oldEcosystems, crossover },
  notExecuted: ['Combat and form transitions', 'Headless 1000 trial battle audit', 'Acquisition/save/event transactions', 'World clock and CPU expeditions', 'Narrative bake, natural progression and devices'] }, null, 2));
