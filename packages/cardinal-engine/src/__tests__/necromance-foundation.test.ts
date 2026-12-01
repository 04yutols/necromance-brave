import test from 'node:test';
import assert from 'node:assert/strict';
import { NecromanceFoundation as F, NecromanceRules as R, parseNecromanceFoundationIntent, CardinalFloorScaler as S, CardinalMonsterAndSoulGenerator as OldGenerator, canonicalJson, sha256, SyllableNameGenerator, config, chooseNecromanceAutonomy, necromanceSilhouette } from '../index.js';
import type { NecromanceFoundationIntent, NecromanceUndeadIntent } from '../index.js';

function individual(id: string, speciesId = 'NRS_WOLF'): NecromanceUndeadIntent {
  return { individualId: id, origin: { kind: 'ECOLOGICAL_MONSTER', speciesId, encounterId: 'ENCOUNTER_' + id, bodyId: 'BODY_' + id, opportunityId: 'OPPORTUNITY_' + id, victoryResultId: 'RESULT_' + id }, growth: { level: 1, xp: 0 }, policy: 'ASSAULT' };
}
function intent(count = 3): NecromanceFoundationIntent {
  return { foundationVersion: '1.0.0', seed: 42, protagonistId: 'PROTAGONIST', depth: 1, highestSafeDepth: 0,
    growth: { hero: { level: 1, xp: 0 }, necromancy: { level: 1, xp: 0 } }, core: 'DOMINION',
    undead: Array.from({ length: count }, (_, i) => individual('U' + i, ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP'][i % 3])), deployedIds: Array.from({ length: Math.min(3, count) }, (_, i) => 'U' + i) };
}

test('new actors preserve ecological source actions and resistances without creating an actor for the companion soul', () => {
  const input = intent(12), saved = structuredClone(input), pack = F.generate(input);
  assert.deepEqual(input, saved);
  assert.deepEqual(pack.actors, ['PROTAGONIST', 'U0', 'U1', 'U2']);
  assert.equal(pack.individuals.length, 12);
  assert.deepEqual(pack.protagonist.companionSoul, { kind: 'PERSONAL_COMPANION_SOUL', independentActor: false, commandable: false });
  assert.equal(pack.protagonist.form.kind, 'UNLEARNED');
  assert.deepEqual(pack.protagonist.learnedAbilityIds, ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND', 'NRA_BIND']);
  assert.equal(pack.protagonist.skillSlotSources.join(','), 'HERO,HERO,NECROMANCY,FREE');
  for (const u of pack.individuals) {
    const source = pack.sourceSpecies.find(s => s.speciesId === (u.origin as { speciesId: string }).speciesId)!;
    const oldSkeleton = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === u.skeleton)!;
    assert.deepEqual(u.abilityIds, source.abilityIds);
    assert.equal(u.physicalResistance, oldSkeleton.resistPhys);
    assert.equal(u.physicalWeakness, oldSkeleton.weakPhys);
    assert.ok(SyllableNameGenerator.isNameAllowed(u.name));
  }
  for (const count of [0, 1, 2, 3]) assert.equal(F.generate(intent(count)).actors.length, count + 1);
  const sameSpecies = intent(); sameSpecies.undead.forEach(u => { (u.origin as { speciesId: string }).speciesId = 'NRS_WOLF'; });
  assert.equal(F.generate(sameSpecies).individuals.length, 3);
});

test('generation, naming domains and canonical output are deterministic and independent of input object/owned order', () => {
  const input = intent(3), first = F.generate(input);
  input.undead.reverse(); assert.deepEqual(F.generate(input), first);
  assert.equal(F.validate(JSON.parse(JSON.stringify(first))).valid, true);
  const grew = intent(); grew.growth.necromancy.level = 500; grew.undead[0].growth.level = 300;
  const changed = F.generate(grew);
  assert.equal(changed.individuals[0].name, first.individuals[0].name);
  assert.equal(changed.protagonist.name, first.protagonist.name);
  const otherSeed = intent(); otherSeed.seed = 1729;
  assert.notEqual(F.generate(otherSeed).digest, first.digest);
  (first.rules.tuning.heroGains as { STR: number }).STR = 999;
  assert.notEqual(F.generate(intent()).rules.tuning.heroGains.STR, 999);
});

test('link contribution applies once, is bounded per stat, and never copies individual levels or grants speed', () => {
  const base = R.undeadStats('NRS_WOLF', 1, 1), linked = R.undeadStats('NRS_WOLF', 1, 1000);
  assert.deepEqual(base.base, linked.base);
  assert.equal(base.base.maxHp, 321);
  assert.equal(R.undeadStats('NRS_WOLF', 25, 1).base.atk, 230);
  assert.equal(linked.linkBps.atk, 2997);
  assert.equal(linked.effective.atk, Math.floor(base.base.atk * 12997 / 10000));
  assert.equal(linked.effective.agi, base.effective.agi);
  assert.equal(linked.effective.maxSp, 100);
  assert.ok(R.undeadStats('NRS_WOLF', 1000, 1).base.atk > base.base.atk);
  const before = F.generate(intent()); const afterInput = intent(); afterInput.growth.hero.level = 900;
  assert.deepEqual(F.generate(afterInput).individuals, before.individuals);
  for (const speciesId of ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP']) for (const own of [1, 10, 500, 1000]) for (const owner of [1, 10, 500, 1000]) {
    const s = R.undeadStats(speciesId, own, owner);
    for (const key of Object.keys(s.base) as (keyof typeof s.base)[]) {
      assert.ok(Number.isSafeInteger(s.effective[key]) && s.effective[key] >= s.base[key]);
      assert.ok(s.linkBps[key] <= R.snapshot().tuning.linkCapBps[key]);
    }
  }
});

test('one reward preview gives full simultaneous growth to both tracks and all pre-acquisition individuals', () => {
  const input = intent(12), before = structuredClone(input), result = F.rewardPreview(input, 250);
  assert.deepEqual(input, before);
  assert.deepEqual(result.hero.growth, { level: 2, xp: 150 });
  assert.deepEqual(result.hero, result.necromancy);
  for (const value of Object.values(result.individuals)) assert.deepEqual(value, result.hero);
  assert.deepEqual(F.rewardPreview(intent(0), 250).hero, result.hero);
  assert.deepEqual(R.grantGrowth({ level: 10, xp: 0 }, 123, 0), { growth: { level: 10, xp: 0 }, discardedXp: 123, cap: 10 });
  assert.deepEqual(R.grantGrowth({ level: 80, xp: 0 }, 123, 0), { growth: { level: 80, xp: 0 }, discardedXp: 123, cap: 10 });
  assert.deepEqual(R.grantGrowth({ level: 999, xp: 0 }, 200000, 100).growth, { level: 1000, xp: 0 });
  assert.throws(() => R.grantGrowth({ level: 1, xp: 99 }, Number.MAX_SAFE_INTEGER, 100));
  assert.throws(() => R.grantGrowth({ level: 1, xp: 100 }, 1, 100));
});

test('depth scaling delegates all one hundred depths to Scaler and preserves legacy generation', () => {
  assert.equal(R.validate().passed, true);
  for (let depth = 1; depth <= 100; depth++) {
    const i = intent(0); i.depth = depth; i.highestSafeDepth = depth;
    const pack = F.generate(i);
    assert.deepEqual(pack.scaling.snapshot, S.computeFloorSnapshot(depth));
    assert.equal(pack.growthCap, S.computeFloorSnapshot(depth).levelCapMax);
    const legacy = OldGenerator.generateFloorEcosystem(depth, 42);
    assert.equal(legacy.monsters.length, 8);
    assert.equal(legacy.monsters[7].hp, pack.scaling.snapshot.floorBossHp);
  }
  assert.equal(S.verifyCrossoverInequalities(100).passed, true);
  for (const depth of [0, 101, 1.5]) assert.throws(() => F.generate({ ...intent(), depth }));
});

test('prohibited origins, mixed old inputs, duplicate bodies/individuals and unknown fields are rejected', () => {
  for (const kind of ['PERSON', 'TRANSFORMED_PERSON', 'PERSONALITY_BOUND', 'COPIED_SOUL', 'HERO_SOUL', 'MONARCH_REMNANT', 'UNKNOWN']) {
    const i = intent(1); i.undead[0].origin = { kind, sourceId: 'SOURCE' } as NecromanceUndeadIntent['origin'];
    assert.throws(() => F.generate(i), /INELIGIBLE_ORIGIN/);
  }
  for (const change of [
    (i: any) => { i.undead[0].origin.speciesId = 'SKEL_WOLF'; },
    (i: any) => { i.undead[0].origin.personId = 'HIDDEN_PERSON'; },
    (i: any) => { i.undead[0].individualId = i.protagonistId; },
    (i: any) => { i.undead[1].origin.bodyId = i.undead[0].origin.bodyId; },
    (i: any) => { i.undead[1].origin.opportunityId = i.undead[0].origin.opportunityId; },
    (i: any) => { i.deployedIds.push('U0'); },
    (i: any) => { i.deployedIds = ['UNOWNED']; },
    (i: any) => { i.foundationVersion = 'old'; },
    (i: any) => { i.seed = -1; },
    (i: any) => { i.undead[0].growth.level = NaN; },
    (i: any) => { i.growth.hero.xp = -1; },
    (i: any) => { i.core = 'DPS'; },
    (i: any) => { i.protagonistId = 'BAD/ID'; },
    (i: any) => { i.partyDefinition = []; },
  ]) { const i = intent(); change(i); assert.throws(() => parseNecromanceFoundationIntent(i)); }
  assert.throws(() => F.generate(intent(13)));
});

test('regeneration rejects tampered stats, abilities, origin lineage, provenance and recomputed attacker digests', () => {
  const baseline = F.generate(intent());
  for (const mutate of [
    (p: any) => { p.individuals[0].stats.effective.atk++; },
    (p: any) => { p.individuals[0].abilityIds.push('NRA_DEMON_STRIKE'); },
    (p: any) => { p.protagonist.form = { kind: 'ACTIVE', remainingOpportunities: 3 }; },
    (p: any) => { p.provenance.digest = 'a'.repeat(64); },
    (p: any) => { p.schemaVersion = '0'; },
    (p: any) => { p.unrecognized = true; },
  ]) {
    const p = structuredClone(baseline); mutate(p);
    const { digest: _, ...payload } = p; p.digest = sha256(canonicalJson(payload));
    assert.equal(F.validate(p).valid, false);
  }
  assert.equal(F.validate({ kind: 'LEGACY' }).valid, false);
});

test('typed form states reject reused contributions, wrong phase fields and invalid opportunity counts', () => {
  for (const state of [
    { kind: 'UNLEARNED' },
    { kind: 'PREPARING', periodId: 'PERIOD', heroActionId: null, necromancyActionId: 'N1' },
    { kind: 'READY', periodId: 'PERIOD', heroActionId: 'H1', necromancyActionId: 'N1' },
    { kind: 'ACTIVE', activationResultId: 'ACTIVATION', remainingOpportunities: 3 },
    { kind: 'RECOVERING', remainingNormalActions: 2 },
  ]) assert.deepEqual(R.validateFormState(state as any), state);
  for (const state of [
    { kind: 'UNLEARNED', remainingOpportunities: 3 },
    { kind: 'READY', periodId: 'PERIOD', heroActionId: 'A1', necromancyActionId: 'A1' },
    { kind: 'PREPARING', periodId: 'PERIOD', heroActionId: 'H1', necromancyActionId: 'N1' },
    { kind: 'ACTIVE', activationResultId: 'A1', remainingOpportunities: 0 },
    { kind: 'RECOVERING', remainingNormalActions: 3 },
  ]) assert.throws(() => R.validateFormState(state as any));
  const all = R.snapshot().abilities;
  assert.equal(new Set(all.map(a => a.source)).size, 6);
  assert.ok(all.every(a => a.nextWait > 0 && a.spCost >= 0));
  assert.equal(R.ability('NRA_DEMON_STRIKE').requiredForm, 'ACTIVE');
  assert.deepEqual(R.ability('NRA_DEMON_GUARD').duration, { unit: 'ACTOR_OPPORTUNITY', owner: 'USER', opportunities: 1, expiresAt: 'FUTURE_OPPORTUNITY_START' });
  assert.equal(R.ability('NRA_DOMINION').requiredCore, 'DOMINION');
});

test('ability calculations use the correct growth and resource owner; species cannot borrow other actions', () => {
  const g = { hero: { level: 1, xp: 0 }, necromancy: { level: 100, xp: 0 } };
  const spell = R.calculateAbility('NRA_BIND', g, 1);
  assert.equal(spell.sourceLevel, 100);
  assert.equal(spell.resourceOwner, 'PROTAGONIST');
  assert.ok(spell.rawPower > R.calculateAbility('NRA_BIND', { ...g, necromancy: { level: 1, xp: 0 } }, 1).rawPower);
  assert.equal(R.calculateAbility('NRA_HERO_ATTACK', g, 1).sourceLevel, 1);
  assert.equal(R.calculateAbility('NRA_RESONANCE', g, 1).sourceLevel, 1);
  assert.equal(R.calculateAbility('NRA_PURSUIT', g, 1, { speciesId: 'NRS_WOLF', level: 5 }).resourceOwner, 'UNDEAD');
  assert.throws(() => R.calculateAbility('NRA_CARAPACE', g, 1, { speciesId: 'NRS_WOLF', level: 5 }));
  assert.throws(() => R.calculateAbility('NRA_PURSUIT', g, 1));
  for (const value of [undefined, null, { input: NaN }, { input: undefined }]) assert.equal(F.validate(value).valid, false);
  const cyclic: any = {}; cyclic.input = cyclic;
  assert.equal(F.validate(cyclic).valid, false);
  const extra = F.generate(intent()) as any; extra.unrecognized = undefined;
  assert.equal(F.validate(extra).valid, false);
});

test('returned provenance is detached from the internal source registry', () => {
  const p = F.generate(intent()); const expected = F.generate(intent());
  p.provenance.files['packages/cardinal-engine/src/necromance/NecromanceTypes.ts'] = 'tampered';
  assert.deepEqual(F.generate(intent()), expected);
  assert.equal(F.validate(p).valid, false);
});

test('monster variety phase 1 registers slime, skeleton and armor with total growth 7, valid stats, abilities and autonomy', () => {
  assert.deepEqual(R.validate(), { passed: true, species: 6, abilities: 21 });
  const snap = R.snapshot();
  for (const s of snap.species) {
    assert.equal(s.gains.STR + s.gains.VIT + s.gains.AGI + s.gains.DEX, 7, s.id);
  }
  assert.deepEqual(R.species('NRS_SLIME').gains, { STR: 1, VIT: 4, AGI: 1, DEX: 1 });
  assert.deepEqual(R.species('NRS_SKELETON').gains, { STR: 3, VIT: 2, AGI: 1, DEX: 1 });
  assert.deepEqual(R.species('NRS_ARMOR').gains, { STR: 2, VIT: 4, AGI: 0, DEX: 1 });

  assert.deepEqual(
    { effect: R.ability('NRA_ADHERE').effect, spCost: R.ability('NRA_ADHERE').spCost, nextWait: R.ability('NRA_ADHERE').nextWait, potencyBps: R.ability('NRA_ADHERE').potencyBps, target: R.ability('NRA_ADHERE').target, source: R.ability('NRA_ADHERE').source },
    { effect: 'BIND', spCost: 14, nextWait: 18, potencyBps: 10000, target: 'ENEMY', source: 'UNDEAD' },
  );
  assert.deepEqual(
    { effect: R.ability('NRA_BONE_STRIKE').effect, spCost: R.ability('NRA_BONE_STRIKE').spCost, nextWait: R.ability('NRA_BONE_STRIKE').nextWait, potencyBps: R.ability('NRA_BONE_STRIKE').potencyBps, target: R.ability('NRA_BONE_STRIKE').target, source: R.ability('NRA_BONE_STRIKE').source },
    { effect: 'DAMAGE', spCost: 14, nextWait: 18, potencyBps: 14000, target: 'ENEMY', source: 'UNDEAD' },
  );
  assert.deepEqual(
    { effect: R.ability('NRA_AEGIS').effect, spCost: R.ability('NRA_AEGIS').spCost, nextWait: R.ability('NRA_AEGIS').nextWait, potencyBps: R.ability('NRA_AEGIS').potencyBps, target: R.ability('NRA_AEGIS').target, source: R.ability('NRA_AEGIS').source },
    { effect: 'GUARD', spCost: 16, nextWait: 20, potencyBps: 8000, target: 'ALLY', source: 'UNDEAD' },
  );

  const g = { hero: { level: 3, xp: 0 }, necromancy: { level: 3, xp: 0 } };
  for (const [speciesId, abilityId, basisStat, silhouette] of [
    ['NRS_SLIME', 'NRA_ADHERE', 'dex', 'slime'],
    ['NRS_SKELETON', 'NRA_BONE_STRIKE', 'atk', 'skeleton'],
    ['NRS_ARMOR', 'NRA_AEGIS', 'def', 'armor'],
  ] as const) {
    assert.equal(necromanceSilhouette('ENEMY', speciesId), silhouette);
    assert.equal(necromanceSilhouette('UNDEAD', speciesId), silhouette);
    const calc = R.calculateAbility(abilityId, g, 1, { speciesId, level: 5 });
    assert.equal(calc.resourceOwner, 'UNDEAD');
    assert.equal(calc.basisStat, basisStat);
    assert.ok(calc.rawPower > 0);
    for (const own of [1, 10, 500, 1000]) {
      const s = R.undeadStats(speciesId, own, 10);
      assert.ok(s.effective.agi >= 1 && s.effective.maxHp > 0 && s.effective.atk > 0 && s.effective.def > 0);
    }
  }
  assert.throws(() => R.calculateAbility('NRA_AEGIS', g, 1, { speciesId: 'NRS_SLIME', level: 5 }), /INELIGIBLE_ABILITY/);

  const varietyIntent: NecromanceFoundationIntent = {
    ...intent(0),
    undead: [individual('U_SLIME', 'NRS_SLIME'), individual('U_SKEL', 'NRS_SKELETON'), individual('U_ARMOR', 'NRS_ARMOR')],
    deployedIds: ['U_SLIME', 'U_SKEL', 'U_ARMOR'],
  };
  const pack = F.generate(varietyIntent);
  assert.equal(F.validate(pack).valid, true);
  assert.deepEqual(pack.actors, ['PROTAGONIST', 'U_SLIME', 'U_SKEL', 'U_ARMOR']);
  assert.equal(pack.sourceSpecies.length, 6);

  assert.equal(chooseNecromanceAutonomy({ actorId: 'U_SLIME', speciesAbility: 'NRA_ADHERE', policy: 'DISRUPT', sp: 14, abilityCost: 14, enemyId: 'E', intentTargetId: 'P', interruptible: true, targetAlreadyGuarded: false }).abilityId, 'NRA_ADHERE');
  assert.equal(chooseNecromanceAutonomy({ actorId: 'U_SKEL', speciesAbility: 'NRA_BONE_STRIKE', policy: 'ASSAULT', sp: 14, abilityCost: 14, enemyId: 'E', intentTargetId: null, interruptible: false, targetAlreadyGuarded: false }).abilityId, 'NRA_BONE_STRIKE');
  assert.equal(chooseNecromanceAutonomy({ actorId: 'U_ARMOR', speciesAbility: 'NRA_AEGIS', policy: 'GUARD', sp: 16, abilityCost: 16, enemyId: 'E', intentTargetId: 'P', interruptible: false, targetAlreadyGuarded: false }).abilityId, 'NRA_AEGIS');
});
