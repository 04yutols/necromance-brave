import { depthGrowthForVersion, regionEditionForVersion } from '../execution/regions/editions.js';
import { NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, necromanceSkillRefreshRules, necromanceGuardMembraneRefreshRules, necromanceLearnedAbilitiesForLevel, necromanceEquippableAbilitiesForLevel, necromanceNextSkillUnlocks, necromanceNewlyLearnedSkills, necromanceSkillSlotLimit, necromanceNextSkillSlotUnlock, necromancePotencyTierLabel, necromanceSpeedLabel, necromanceSkillBasisLabel, necromanceUndeadTacticsRules } from '../index.js';
import {
  NECROMANCE_OPENING_BOSS_BREAK_VERSION, NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, openingBalanceBattleRedesignStage1Definition, necromanceBattleRedesignStage1Rules, necromanceCombatTuning, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_RULES_STAGE2_VERSION, openingBalanceEquipmentStage2Definition, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION, openingBalanceEquipmentStage1Definition, NecromanceEquipmentRules, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_ENEMY_CATALOG_V1_VERSION, NECROMANCE_REGION_COMPLETION_VERSION, NecromanceEnemyCatalog, resolveNecromanceEnemyTarget, openingGrowthRegionGDefinition, openingBalanceRegionGDefinition, necromanceOldSluiceAreaRulesV2, necromanceOldTownGuardhouseAreaRules, necromanceBellTowerRuinsAreaRules, necromanceCollapsedBarracksAreaRules, necromanceInnerOssuaryAreaRules, necromanceExecutionHallAreaRules, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, openingGrowthRegionEfDefinition, openingBalanceRegionEfDefinition } from '../index.js';
import { canUpgradeNecromanceCampaign, resolveOpeningGrowthReward, verifyOpeningGrowthBudgets, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION } from '../index.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { NecromanceFoundation as F, NecromanceRules as R, NecromanceExecutionRules, NECROMANCE_EXECUTION_REGISTRY, NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION, parseNecromanceFoundationIntent, CardinalFloorScaler as S, CardinalMonsterAndSoulGenerator as OldGenerator, canonicalJson, sha256, SyllableNameGenerator, config, chooseNecromanceAutonomy, necromanceSilhouette } from '../index.js';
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

test('all pre-monster-variety execution versions preserve exact 8f92743 foundationDigest and rulesDigest while new editions advance cleanly', () => {
  const legacyFoundationDigest = 'dd14071a868dfd363c64720367d571924bb4f9b229853fb2a7b84d8d232ec1dc';
  const baselineRulesDigests: Record<string, string> = {
    'NB-ACQUISITION-1.0.0': '264006ba4396af50c716e83122b6cf60b4d6c28b22383192679d475f6f49541f',
    'NB-CTB-1.0.0': '9786aeb3c2f65ae739737e9aa7326763e939cc11dd23cdb4bdac2b2b4acd7810',
    'NB-FORM-1.0.0': '6a45dff010c961ae24c92302440e5689ac1c7658b4245413381313e6bcb71b82',
    'NB-AUDIT-1.0.0': 'd957f918d706aeaecf42c109f1d44f994e2b059c08ea44d958e7af850ae109f9',
    'NB-OPENING-1.0.0': '4776a2076757c0b86628345c01707956d27385ee7272797549361244a8c2aaee',
    'NB-NARRATIVE-1.0.0': 'd4871cb23ddcc2d17ae3f46ad809256babe7fed9ce00e3056aa18a657fc74e9b',
    'NB-WORLD-1.0.0': '29ffcfb61411c03092323d65184eb381157b6e00f9bb3f4901dff9097a6f5604',
    'NB-SUPPLY-CONTACT-1.0.0': 'a6aee5e68698a2403c6aa1a28302b517e3897880c4f6dce1b0717a0e91db16e9',
    'NB-REGIONAL-AUDIT-1.0.0': '111a164eddfc921c0cd7b8014ebcf90db52541803f4eb507f91c8614520d8431',
    'NB-CAMPAIGN-ENTRY-1.0.0': '0cd4cf393d4a8040a20f032b4bf880f17f416c0418e7c5fe873cf521d0a25999',
    'NB-CAMPAIGN-ENTRY-1.1.0': '501220f8a64086abdd5823d95e6f845ab6f5f3fd92eca246096a92268c48e24d',
    'NB-CAMPAIGN-ENTRY-1.2.0': 'f966f2075508926770ec13cad9ad5e8030a5d20767df0093b1c5e4a1b8757163',
    'NB-CAMPAIGN-ENTRY-1.3.0': '1c0402544f3eb6de5ab50fb7ce506157d8157009ba4a2d06435c4a00b0301ed4',
    'NB-CAMPAIGN-ENTRY-1.4.0': 'd4be8e4ddf2990075eaae5bfc3790d25334e4fd0944b29e10851475b11cc9db0',
    'NB-CAMPAIGN-ENTRY-1.5.0': '04b60e9cea9af3e64077f6748ee4329343b587e5d048a9ae26ae04f7a9a3a539',
    'NB-CAMPAIGN-ENTRY-1.6.0': 'eb57425e71c5b890cb2480342b94916afb540f8670b34aaabb25bb93c0308973',
    'NB-CAMPAIGN-ENTRY-1.7.0': 'cef182691aee1c220e5eb56626cb366f5945302be5e04d7f18122da2fcb8baae',
    'NB-CAMPAIGN-ENTRY-1.8.0': 'aaedb0ebb92ab84f7993627f5a8ff1dedf4f28381e53b9db6f704dbd6f696d20',
    'NB-CAMPAIGN-ENTRY-1.9.0': '57ae3fa4fe57ad1a05ffc771c93b81a74fb66e4d8c60fa0fb15033aadea44b3d',
    'NB-CAMPAIGN-ENTRY-1.10.0': 'b9119cbef6aa14ee184b2e4205bfb349ee8ad9bfa7f3fc9b08196497eee6a09f',
    'NB-CAMPAIGN-ENTRY-1.11.0': '310a6154b21950e8f1a59939067cf397685db06289c84e728f6307200fbed926',
    'NB-EQUIPMENT-1.0.0': '1dc4e7da2b0f5e66de2f48a934cd337ed087a5f4d4d5b828cd04137611603c82',
    'NB-WORLD-FACTIONS-1.0.0': '66ff995a993f92841587177eb1017548e24319e9403fc00e701e96caa4eb94c9',
    'NB-CAMPAIGN-ENTRY-1.12.0': '4cacdd2e1f0beac65e4c9a4d0e6699f76414884e0d64c8d42a5a66950677ad66',
    'NB-EQUIPMENT-1.1.0': '1eedb744c4869f3f8f57971dfc260072934c1f82fdf053d2909290626bf7c735',
    'NB-WORLD-FACTIONS-1.1.0': 'bf97ea5247cf4cfa1a411cf312eb46e7835870f8138790cdc518d65a73c03630',
    'NB-SUPPLY-CONTACT-1.1.0': '605ca2b6d4a72d424ca8918931195dd085958f165a2bf3f278c6da3e4c9188d9',
    'NB-SUPPLY-CONTACT-1.2.0': '2cdb4079f6e7c3b779ebd4c61337c5e5e623dc51027742890e376192c31ac2b7',
    'NB-SUPPLY-CONTACT-1.3.0': '353c4e1bdf7c9a14ec296d831a29ac909296fdd1c40ab82659860169807451f9',
    'NB-SUPPLY-CONTACT-1.4.0': 'c9f145edf37a5a54d59aa5033631eedd3293e9e5b6ea2de2d703f633237fd71a',
    'NB-SUPPLY-CONTACT-1.5.0': '9722268fc3a4c816c4405888e0766c036eab98ae38976acee33d09e815ac44cf',
    'NB-SUPPLY-CONTACT-1.6.0': '58cc743ca4e7ee5a49f32db497fa3ca6c762e004bcb1fa9a7ade0454b927e724',
    'NB-SUPPLY-CONTACT-1.7.0': '6fa9e752596c64e14161fab4bffc7afeaefb29e3fa9a80b9c1287d7f7b939586',
    'NB-SUPPLY-CONTACT-1.8.0': 'c99b85fbcd17a5515737dc6dd4cd45cdddef0a3518cd04db00dd7f9eb89639fe',
    'NB-SUPPLY-CONTACT-1.9.0': 'f34fe780e38b3a1dfaa31840b9b1855a36d402058987ec54aa19d63f66bdeb83',
    'NB-SUPPLY-CONTACT-1.10.0': 'c771082f2cda40a24899ccfafda3e281bff39af400678980a49ed22ea9595f73',
    'NB-SUPPLY-CONTACT-1.11.0': '007a7b4b58e994e3a635ca29686808ca88193ad6be6fe4c8d858511ac46b9aa4',
    'NB-CAMPAIGN-ENTRY-1.13.0': '37e9d3e41d75a22728a6c934c57a4b4fef9de97aa1ffa73e07759b963da4d046',
    'NB-EQUIPMENT-1.2.0': '156b4b1a2b023821033a85099cdb9ac29384423afc49fc8811c9755ab2737bcb',
    'NB-WORLD-FACTIONS-1.2.0': '822b5b6c213af83a2460c190078d8f13d34481ec9def1734d94adfb89f06b3da',
    'NB-CAMPAIGN-ENTRY-1.14.0': '017d664b28f16cda642fa3e07b29defa3f6f869d55f1a062c3125cae1fadeb67',
    'NB-EQUIPMENT-1.3.0': '7ab49edb5686084075272ec96d56cf70b557ced38d0bbff5a8892146d4719c67',
    'NB-WORLD-FACTIONS-1.3.0': 'a8e1c65ca5737818598aaf0c6d2cd07dee5648a4406e63cc6314a0259f291981',
    'NB-CAMPAIGN-ENTRY-1.15.0': '9b6d914095a83e7229c4008c9e0cf6a02426780f571292268ab5f09b44b92d3e',
    'NB-EQUIPMENT-1.4.0': '465586bb8f4c302a68e4a49c64428027d2ada1f8a79945dfa5675d085c87f798',
    'NB-WORLD-FACTIONS-1.4.0': '6e6f3822598b5ba98be53425eae1095f7909c50892de3fe70bc2993f885b8e12',
  };
  for (const [version, expectedRulesDigest] of Object.entries(baselineRulesDigests)) {
    const binding = NecromanceExecutionRules.binding(version);
    assert.equal(binding.foundationDigest, legacyFoundationDigest, `${version} foundationDigest`);
    assert.equal(binding.rulesDigest, expectedRulesDigest, `${version} rulesDigest`);
  }
  const newVersions = [
    NECROMANCE_OPENING_BOSS_BREAK_VERSION, NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
    NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
    NECROMANCE_OPENING_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
    NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION,
    NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION,
    NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION,
    NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION,
    NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION,
    NECROMANCE_OPENING_MONSTER_VARIETY_VERSION,
    NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
    NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION,
    NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION,
    NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION,
  ];
  const newRegionRulesDigests: Readonly<Record<string, string>> = {
    [NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION]: '7d2906ff9a8128c679365c7cc95f6a88dd20d0b3f9b596ece0be790487759906',
    [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION]: 'b780a9a3c415a101883117858a248f7a9ef94c1f3bb422015a503808cc518ec4',
    [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION]: 'ac477b9e9ed61506e91a0f85254a4ff6316b58751583a7a6a7d794a389b5f2ab',
  };
  for (const [version, expectedRulesDigest] of Object.entries(newRegionRulesDigests)) {
    assert.equal(NecromanceExecutionRules.binding(version).rulesDigest, expectedRulesDigest, version);
  }
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.154.0');
  assert.equal(Object.keys(NECROMANCE_EXECUTION_REGISTRY).filter(version => !regionEditionForVersion(version)).length,
    Object.keys(baselineRulesDigests).length + newVersions.length);
  for (const version of newVersions) {
    const binding = NecromanceExecutionRules.binding(version);
    assert.notEqual(binding.foundationDigest, legacyFoundationDigest, `${version} should use updated foundationDigest`);
    assert.match(binding.rulesDigest, /^[a-f0-9]{64}$/);
  }
});

test('version-gated species and ability validation aligns with foundationSnapshotForVersion across all execution versions', () => {
  const legacySpecies = ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP'];
  const newSpecies = ['NRS_SLIME', 'NRS_SKELETON', 'NRS_ARMOR'];
  const newAbilities = ['NRA_ADHERE', 'NRA_BONE_STRIKE', 'NRA_AEGIS'];
  const newVersions = new Set<string>([
    NECROMANCE_OPENING_GROWTH_VERSION,
    NECROMANCE_CAMPAIGN_GROWTH_VERSION,
    NECROMANCE_EQUIPMENT_GROWTH_VERSION,
    NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION,
    NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION,
    NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION,
    NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION,
    NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION,
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    NECROMANCE_OPENING_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
    NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
    NECROMANCE_OPENING_BOSS_BREAK_VERSION, NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
    NECROMANCE_OPENING_MONSTER_VARIETY_VERSION,
    NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
    NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION,
    NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION,
  ]);
  const depthTwoSpecies = ['NRS_WELL_LORD', 'NRS_INN_MASTER', 'NRS_GRAVEDIGGER', 'NRS_COURT_JUDGE', 'NRS_BOTTOM_JUDGE'];
  const depthTwoAbilities = ['NRA_ECHO_WEDGE', 'NRA_HAUL_ORDER', 'NRA_NAME_WEDGE', 'NRA_NAME_ORDER',
    'NRA_GRAVE_WEDGE', 'NRA_BURIAL_GUARD', 'NRA_VERDICT_WEDGE', 'NRA_ALL_NAMES_ORDER'];
  const depthThreeSpecies = ['NRS_ARTISAN_GRAVEYARD_LORD', 'NRS_MERCENARY_LODGE_LORD',
    'NRS_TRIAL_CORRIDOR_LORD', 'NRS_DEMON_ALTAR_LORD', 'NRS_SUCCESSOR'];
  const depthThreeAbilities = ['NRA_FINISH_WEDGE', 'NRA_ARTISAN_ORDER', 'NRA_CONTRACT_WEDGE', 'NRA_EMPLOYER_ORDER',
    'NRA_GRADE_WEDGE', 'NRA_SUCCESSOR_ORDER', 'NRA_DEBT_WEDGE', 'NRA_ALL_JOBS_ORDER'];
  const depthFourSpecies = ['NRS_ASH_PILGRIM_ROAD_LORD', 'NRS_EMBER_HAMLET_LORD',
    'NRS_REVERSE_STYX_LORD', 'NRS_NAMELESS_GRAVE_HILL_LORD', 'NRS_ASH_PILGRIM'];
  const depthFourAbilities = ['NRA_ASH_CLEAR_WEDGE', 'NRA_PILGRIM_ORDER', 'NRA_SHARED_FIRE_WEDGE', 'NRA_HAMLET_ORDER',
    'NRA_CURRENT_CUT_WEDGE', 'NRA_FERRY_ORDER', 'NRA_ENGRAVE_WEDGE', 'NRA_GRAVEKEEPER_ORDER'];
  const depthFiveSpecies = ['NRS_GHOST_CITY_LORD', 'NRS_ROT_FOREST_LORD',
    'NRS_OBLIVION_RIDGE_LORD', 'NRS_WAILING_BASIN_LORD', 'NRS_GATEKEEPER'];
  const depthFiveAbilities = ['NRA_SILENCE_WEDGE', 'NRA_CITY_ORDER', 'NRA_ROT_WEDGE', 'NRA_FOREST_ORDER',
    'NRA_OBLIVION_WEDGE', 'NRA_RIDGE_ORDER', 'NRA_WAILING_WEDGE', 'NRA_BASIN_ORDER'];
  const depthSixSpecies = ['NRS_DIRECT_DOMAIN_GATE_LORD', 'NRS_LEDGER_CORRIDOR_LORD',
    'NRS_RATION_STOREHOUSE_LORD', 'NRS_ROSTER_GRAVEYARD_LORD', 'NRS_REGISTRAR'];
  const depthSixAbilities = ['NRA_INSPECTION_WEDGE', 'NRA_GATE_ORDER', 'NRA_LEDGER_WEDGE', 'NRA_CORRIDOR_ORDER',
    'NRA_RATION_WEDGE', 'NRA_STOREHOUSE_ORDER', 'NRA_ROSTER_WEDGE', 'NRA_GRAVEYARD_ORDER'];
  const depthSevenSpecies = ['NRS_BONE_SEEDBED_LORD', 'NRS_PACK_PLAIN_LORD',
    'NRS_DEVOURING_SWAMP_LORD', 'NRS_COCOON_NEST_LORD', 'NRS_OUTSIDE_MOTHER'];
  const depthSevenAbilities = ['NRA_SPROUT_WEDGE', 'NRA_SEEDBED_ORDER', 'NRA_PACK_SCATTER_WEDGE', 'NRA_PACK_ORDER',
    'NRA_JAW_WEDGE', 'NRA_SWAMP_ORDER', 'NRA_COCOON_WEDGE', 'NRA_NEST_ORDER'];
  const depthEightSpecies = ['NRS_LEVY_SQUARE_LORD', 'NRS_DEAD_WORKSHOP_LORD',
    'NRS_WORN_MINE_LORD', 'NRS_DISCARD_VALLEY_LORD', 'NRS_REQUISITION_OFFICER'];
  const depthEightAbilities = ['NRA_LEVY_ROPE_WEDGE', 'NRA_LEVY_ORDER', 'NRA_HAMMER_BEAT_WEDGE', 'NRA_GEAR_ORDER',
    'NRA_PROP_WEDGE', 'NRA_MINE_CART_ORDER', 'NRA_SHIFT_END_WEDGE', 'NRA_VALLEY_ORDER'];
  const depthNineSpecies = ['NRS_RETREAT_ROAD_LORD', 'NRS_HERO_STATUE_PLAZA_LORD',
    'NRS_REWRITE_LIBRARY_LORD', 'NRS_EMPTY_COFFIN_CHAPEL_LORD', 'NRS_SHADOW_KEEPER'];
  const depthNineAbilities = ['NRA_SIGNPOST_WEDGE', 'NRA_RETREAT_ROAD_ORDER', 'NRA_STATUE_PEDESTAL_WEDGE', 'NRA_PLAZA_ORDER',
    'NRA_REWRITE_WEDGE', 'NRA_PAGE_ORDER', 'NRA_COFFIN_SEAL_WEDGE', 'NRA_MOURNING_ORDER'];
  const depthTenSpecies = ['NRS_DEMON_GENERAL_OUTPOST_LORD', 'NRS_SUPPLY_ROUTE_LORD',
    'NRS_BINDING_VAULT_LORD', 'NRS_DOUBLE_BLOCKADE_LORD', 'NRS_BLOCKADE_WARDEN'];
  const depthTenAbilities = ['NRA_SHIELD_WALL_WEDGE', 'NRA_OUTPOST_ORDER', 'NRA_PULLEY_WEDGE', 'NRA_SUPPLY_ORDER',
    'NRA_BINDING_KNOT_WEDGE', 'NRA_VAULT_ORDER', 'NRA_BLOCKADE_STAKE_WEDGE', 'NRA_BLOCKADE_ORDER'];
  for (const version of Object.keys(NECROMANCE_EXECUTION_REGISTRY)) {
    const depthTwo = depthGrowthForVersion(version).some(growth => growth.depth === 2);
    const depthThree = depthGrowthForVersion(version).some(growth => growth.depth === 3);
    const depthFour = depthGrowthForVersion(version).some(growth => growth.depth === 4);
    const depthFive = depthGrowthForVersion(version).some(growth => growth.depth === 5);
    const depthSix = depthGrowthForVersion(version).some(growth => growth.depth === 6);
    const depthSeven = depthGrowthForVersion(version).some(growth => growth.depth === 7);
    const depthEight = depthGrowthForVersion(version).some(growth => growth.depth === 8);
    const depthNine = depthGrowthForVersion(version).some(growth => growth.depth === 9);
    const depthTen = depthGrowthForVersion(version).some(growth => growth.depth === 10);
    if (newVersions.has(regionEditionForVersion(version)?.base ?? version)) {
      assert.deepEqual(NecromanceExecutionRules.availableSpeciesIds(version),
        [...legacySpecies, ...newSpecies, ...(depthTwo ? depthTwoSpecies : []), ...(depthThree ? depthThreeSpecies : []), ...(depthFour ? depthFourSpecies : []), ...(depthFive ? depthFiveSpecies : []), ...(depthSix ? depthSixSpecies : []), ...(depthSeven ? depthSevenSpecies : []), ...(depthEight ? depthEightSpecies : []), ...(depthNine ? depthNineSpecies : []), ...(depthTen ? depthTenSpecies : [])], version);
      for (const speciesId of [...legacySpecies, ...newSpecies, ...(depthTwo ? depthTwoSpecies : []), ...(depthThree ? depthThreeSpecies : []), ...(depthFour ? depthFourSpecies : []), ...(depthFive ? depthFiveSpecies : []), ...(depthSix ? depthSixSpecies : []), ...(depthSeven ? depthSevenSpecies : []), ...(depthEight ? depthEightSpecies : []), ...(depthNine ? depthNineSpecies : []), ...(depthTen ? depthTenSpecies : [])]) {
        const enc = NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version);
        assert.equal(enc.speciesId, speciesId, `${version}:${speciesId}`);
      }
      for (const abilityId of [...newAbilities, ...(depthTwo ? depthTwoAbilities : []), ...(depthThree ? depthThreeAbilities : []), ...(depthFour ? depthFourAbilities : []), ...(depthFive ? depthFiveAbilities : []), ...(depthSix ? depthSixAbilities : []), ...(depthSeven ? depthSevenAbilities : []), ...(depthEight ? depthEightAbilities : []), ...(depthNine ? depthNineAbilities : []), ...(depthTen ? depthTenAbilities : [])]) {
        assert.doesNotThrow(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), `${version}:${abilityId}`);
      }
      if (!depthFour) {
        for (const speciesId of depthFourSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthFourAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthFive) {
        for (const speciesId of depthFiveSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthFiveAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthSix) {
        for (const speciesId of depthSixSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthSixAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthSeven) {
        for (const speciesId of depthSevenSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthSevenAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthEight) {
        for (const speciesId of depthEightSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthEightAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthNine) {
        for (const speciesId of depthNineSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthNineAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthTen) {
        for (const speciesId of depthTenSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthTenAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthThree) {
        for (const speciesId of depthThreeSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthThreeAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
      if (!depthTwo) {
        for (const speciesId of depthTwoSpecies) {
          assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
        }
        for (const abilityId of depthTwoAbilities) {
          assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
        }
      }
    } else {
      assert.deepEqual(NecromanceExecutionRules.availableSpeciesIds(version), legacySpecies, version);
      for (const speciesId of legacySpecies) {
        const enc = NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version);
        assert.equal(enc.speciesId, speciesId, `${version}:${speciesId}`);
      }
      for (const speciesId of newSpecies) {
        assert.throws(() => NecromanceExecutionRules.encounter(1, speciesId, 'NORMAL', undefined, version), /UNKNOWN_SPECIES/, `${version}:${speciesId}`);
      }
      for (const abilityId of newAbilities) {
        assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(version, abilityId), /UNKNOWN_ABILITY/, `${version}:${abilityId}`);
      }
    }
  }
});

test('P0 binds a separate edition and reconciles the published growth budgets', () => {
  const versions = [NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION];
  assert.equal(new Set(versions.map(version => NecromanceExecutionRules.binding(version).rulesDigest)).size, 3);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], versions[2]), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, versions[2]), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[2], NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION), false);
  assert.equal(resolveOpeningGrowthReward('NBO_ENCOUNTER_GUARDIAN', false), 180);
  assert.equal(resolveOpeningGrowthReward('NBO_ENCOUNTER_GUARDIAN', true), 140);
  assert.equal(resolveOpeningGrowthReward('NBO_ENCOUNTER_CANAL_RESCUE', false), 40);
  assert.equal(resolveOpeningGrowthReward('NBO_ENCOUNTER_CANAL_RESCUE', true), 0);
  assert.throws(() => resolveOpeningGrowthReward('UNKNOWN', false), /Unknown opening growth encounter/);
  assert.deepEqual(verifyOpeningGrowthBudgets().map(({ beforeLast, last }) => [beforeLast, last]),
    [[680, 1000], [1325, 1500], [1900, 2100], [2380, 2580]]);
});

test('Region EF binds separate shipping editions, reconciles A-F growth budgets, and keeps guardian gate digests immutable', () => {
  const versions = [NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION];
  assert.equal(new Set(versions.map(version => NecromanceExecutionRules.binding(version).rulesDigest)).size, 3);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], versions[2]), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, versions[2]), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[2], NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION), false);
  assert.equal(NecromanceExecutionRules.binding(NECROMANCE_OPENING_GUARDIAN_GATE_VERSION).rulesDigest, 'ecc5e74cbbda1aca259254e5d7a8a027045f484b0acbd31854917b291e32511f');
  assert.equal(NecromanceExecutionRules.binding(NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION).rulesDigest, 'b0896743870678b3c0d9848856414bd9044e63f61d506e797786b14c29945db8');
  assert.equal(NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION).rulesDigest, '24de6ce9663d7799bdf68703d091f8614d92670d9653783a7b21638dbca17953');
  assert.equal(openingBalanceRegionEfDefinition.version, 'NB-OPENING-BALANCE-1.2.0');
  assert.deepEqual(verifyOpeningGrowthBudgets(openingGrowthRegionEfDefinition).map(({ beforeLast, last }) => [beforeLast, last]),
    [[680, 1000], [1325, 1500], [1900, 2100], [2380, 2580], [2565, 2800], [3345, 3600]]);
});

test('Region G binds separate shipping editions, resolves enemy-only SKEL_DEMON boss via shared catalog, and isolates older lineages', () => {
  const versions = [NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION];
  assert.equal(new Set(versions.map(version => NecromanceExecutionRules.binding(version).rulesDigest)).size, 3);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], versions[2]), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_REGION_EF_VERSION, versions[2]), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], NECROMANCE_EQUIPMENT_REGION_EF_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[2], NECROMANCE_EQUIPMENT_REGION_EF_VERSION), false);
  assert.equal(NecromanceEnemyCatalog.version, NECROMANCE_ENEMY_CATALOG_V1_VERSION);
  assert.equal(NECROMANCE_REGION_COMPLETION_VERSION, 'NB-REGION-COMPLETION-1.0.0');
  assert.equal(openingBalanceRegionGDefinition.version, 'NB-OPENING-BALANCE-1.3.0');
  assert.equal(openingBalanceRegionGDefinition.bossHpBps.ENC_EXECUTION_HALL_BOSS, 34500);
  assert.equal(openingBalanceRegionGDefinition.bossAttackBps.ENC_EXECUTION_HALL_BOSS, 13600);
  assert.equal(openingBalanceRegionGDefinition.bossDefBps.ENC_EXECUTION_HALL_BOSS, 60000);
  assert.deepEqual(openingBalanceRegionGDefinition.bossGuard.ENC_EXECUTION_HALL_BOSS, {
    reductionBps: 5000,
    durationCounts: 90,
    intervalActions: 3,
    guardWait: 24,
  });

  // Enemy-only definition is rejected by species catalog and older versions, but resolved by 1.17.0+ shared resolver.
  assert.throws(() => R.species('NRE_ABYSSAL_EXECUTIONER'), /UNKNOWN_SPECIES/);
  assert.throws(
    () => resolveNecromanceEnemyTarget({ kind: 'ENEMY_ONLY', enemyId: 'NRE_ABYSSAL_EXECUTIONER' }, NECROMANCE_OPENING_REGION_EF_VERSION),
    /UNKNOWN_ENEMY_DEFINITION/,
  );
  const resolved = resolveNecromanceEnemyTarget(
    necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS.enemyTarget,
    NECROMANCE_OPENING_REGION_G_VERSION,
  );
  assert.equal(resolved.kind, 'ENEMY_ONLY');
  assert.equal(resolved.skeleton, 'SKEL_DEMON');
  assert.equal(resolved.recruitable, false);

  // Base encounter stats for SKEL_DEMON (16500 bps HP, 12000 bps ATK): HP 2687 / ATK 306 / DEF 17 / AGI 8.
  const baseEnc = NecromanceExecutionRules.encounter(
    1,
    necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS.enemyTarget,
    'ELITE',
    necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS.combat,
    NECROMANCE_OPENING_REGION_G_VERSION,
  );
  assert.equal(baseEnc.maxHp, 2687);
  assert.equal(baseEnc.atk, 306);
  assert.equal(baseEnc.def, 17);
  assert.equal(baseEnc.agi, 8);
  assert.deepEqual(baseEnc.enemyTarget, { kind: 'ENEMY_ONLY', enemyId: 'NRE_ABYSSAL_EXECUTIONER' });

  // Production G4 balanced stats (bossHpBps 34500, bossAttackBps 13600, bossDefBps 60000): HP 9270 / ATK 416 / DEF 102 / AGI 8.
  const enc = NecromanceExecutionRules.encounter(
    1,
    necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS.enemyTarget,
    'ELITE',
    {
      ...necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS.combat,
      finalHpBps: openingBalanceRegionGDefinition.bossHpBps.ENC_EXECUTION_HALL_BOSS,
      finalAttackBps: openingBalanceRegionGDefinition.bossAttackBps.ENC_EXECUTION_HALL_BOSS,
      finalDefBps: openingBalanceRegionGDefinition.bossDefBps.ENC_EXECUTION_HALL_BOSS,
    },
    NECROMANCE_OPENING_REGION_G_VERSION,
  );
  assert.equal(enc.maxHp, 9270);
  assert.equal(enc.atk, 416);
  assert.equal(enc.def, 102);
  assert.equal(enc.agi, 8);
  assert.deepEqual(enc.enemyTarget, { kind: 'ENEMY_ONLY', enemyId: 'NRE_ABYSSAL_EXECUTIONER' });

  // G has no growth interval; A-F growth budgets stay unchanged and G boss first-kill XP fits under depth 1 cap (4500).
  assert.deepEqual(verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition).map(({ beforeLast, last }) => [beforeLast, last]),
    [[680, 1000], [1325, 1500], [1900, 2100], [2380, 2580], [2565, 2800], [3345, 3600]]);
  assert.equal(resolveOpeningGrowthReward('ENC_EXECUTION_HALL_BOSS', false), 200);
  assert.equal(resolveOpeningGrowthReward('ENC_EXECUTION_HALL_BOSS', true), 120);
  assert.ok(4080 + resolveOpeningGrowthReward('ENC_EXECUTION_HALL_BOSS', false) <= 4500);
});

test('Equipment Stage 1 binds separate shipping editions, balance 1.4.0, and isolates Region G digests', () => {
  const versions = [
    NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION,
    NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  ];
  assert.equal(versions[0], 'NB-SUPPLY-CONTACT-1.18.0');
  assert.equal(versions[1], 'NB-CAMPAIGN-ENTRY-1.22.0');
  assert.equal(versions[2], 'NB-EQUIPMENT-1.11.0');
  assert.equal(openingBalanceEquipmentStage1Definition.version, 'NB-OPENING-BALANCE-1.4.0');
  assert.equal(NecromanceEquipmentRules.stage1Version, NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION);
  assert.equal(new Set(versions.map(v => NecromanceExecutionRules.binding(v).rulesDigest)).size, 3);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], versions[2]), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_REGION_G_VERSION, versions[2]), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], NECROMANCE_EQUIPMENT_REGION_G_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[2], NECROMANCE_EQUIPMENT_REGION_G_VERSION), false);
  assert.equal(NecromanceEquipmentRules.snapshotForVersion(NECROMANCE_EQUIPMENT_REGION_G_VERSION).version, 'NB-EQUIPMENT-1.0.0');
  assert.equal(NecromanceEquipmentRules.snapshotForVersion(NECROMANCE_EQUIPMENT_STAGE1_VERSION).version, NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION);
  assert.deepEqual(openingBalanceEquipmentStage1Definition.bossHpBps, {
    NBO_ENCOUNTER_SLUICE_BOSS: 28500,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 66500,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 56000,
    ENC_BARRACKS_BOSS: 45500,
    ENC_OSSUARY_BOSS: 42000,
    ENC_EXECUTION_HALL_BOSS: 35250,
  });
  assert.deepEqual(openingBalanceEquipmentStage1Definition.bossAttackBps, {
    NBO_ENCOUNTER_SLUICE_BOSS: 10200,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 10250,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 10250,
    ENC_BARRACKS_BOSS: 14750,
    ENC_OSSUARY_BOSS: 16000,
    ENC_EXECUTION_HALL_BOSS: 13800,
  });
  assert.deepEqual(openingBalanceEquipmentStage1Definition.bossDefBps, {
    NBO_ENCOUNTER_SLUICE_BOSS: 10400,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 10500,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 10500,
    ENC_BARRACKS_BOSS: 56500,
    ENC_OSSUARY_BOSS: 87000,
    ENC_EXECUTION_HALL_BOSS: 61000,
  });
  assert.deepEqual(openingBalanceEquipmentStage1Definition.bossGuard, openingBalanceRegionGDefinition.bossGuard);

  // Region G (1.3.0) remains isolated without B/C/D attack or defense overrides.
  assert.equal(openingBalanceRegionGDefinition.bossAttackBps.NBO_ENCOUNTER_SLUICE_BOSS, undefined);
  assert.equal(openingBalanceRegionGDefinition.bossAttackBps.NBO_ENCOUNTER_GUARDHOUSE_BOSS, undefined);
  assert.equal(openingBalanceRegionGDefinition.bossAttackBps.NBO_ENCOUNTER_BELL_TOWER_MIDBOSS, undefined);
  assert.equal(openingBalanceRegionGDefinition.bossDefBps.NBO_ENCOUNTER_SLUICE_BOSS, undefined);
  assert.equal(openingBalanceRegionGDefinition.bossDefBps.NBO_ENCOUNTER_GUARDHOUSE_BOSS, undefined);
  assert.equal(openingBalanceRegionGDefinition.bossDefBps.NBO_ENCOUNTER_BELL_TOWER_MIDBOSS, undefined);

  // Stage 1 (1.4.0) derived boss stats for B..G match tuned production values.
  const stage1BossExpectations = [
    { enc: necromanceOldSluiceAreaRulesV2.encounters.NBO_ENCOUNTER_SLUICE_BOSS, maxHp: 3315, atk: 249, def: 12 },
    { enc: necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS, maxHp: 9842, atk: 214, def: 19 },
    { enc: necromanceBellTowerRuinsAreaRules.encounters.NBO_ENCOUNTER_BELL_TOWER_MIDBOSS, maxHp: 8338, atk: 245, def: 13 },
    { enc: necromanceCollapsedBarracksAreaRules.encounters.ENC_BARRACKS_BOSS, maxHp: 7144, atk: 388, def: 79 },
    { enc: necromanceInnerOssuaryAreaRules.encounters.ENC_OSSUARY_BOSS, maxHp: 7190, atk: 363, def: 157 },
    { enc: necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS, maxHp: 9472, atk: 422, def: 104 },
  ];
  for (const { enc, maxHp, atk, def } of stage1BossExpectations) {
    const target = 'enemyTarget' in enc ? enc.enemyTarget : enc.speciesId;
    const derived = NecromanceExecutionRules.encounter(
      1,
      target,
      enc.rank,
      {
        ...enc.combat,
        finalHpBps: openingBalanceEquipmentStage1Definition.bossHpBps[enc.id],
        finalAttackBps: openingBalanceEquipmentStage1Definition.bossAttackBps[enc.id],
        finalDefBps: openingBalanceEquipmentStage1Definition.bossDefBps[enc.id],
      },
      NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    );
    assert.equal(derived.maxHp, maxHp, `${enc.id} maxHp`);
    assert.equal(derived.atk, atk, `${enc.id} atk`);
    assert.equal(derived.def, def, `${enc.id} def`);
  }
});

test('Equipment Stage 2 binds 1.19.0/1.23.0/1.12.0, balance 1.5.0, tunes B boss while keeping C-G and Stage 1 frozen', () => {
  const versions = [
    NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
    NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION,
    NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  ];
  assert.equal(versions[0], 'NB-SUPPLY-CONTACT-1.19.0');
  assert.equal(versions[1], 'NB-CAMPAIGN-ENTRY-1.23.0');
  assert.equal(versions[2], 'NB-EQUIPMENT-1.12.0');
  assert.equal(openingBalanceEquipmentStage2Definition.version, 'NB-OPENING-BALANCE-1.5.0');
  assert.equal(openingBalanceEquipmentStage2Definition.equipment.shopPriceMultBps, 10000);
  assert.equal(NecromanceEquipmentRules.stage2Version, NECROMANCE_EQUIPMENT_RULES_STAGE2_VERSION);
  assert.equal(new Set(versions.map(v => NecromanceExecutionRules.binding(v).rulesDigest)).size, 3);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], versions[2]), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, versions[2]), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], NECROMANCE_EQUIPMENT_STAGE1_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[2], NECROMANCE_EQUIPMENT_STAGE1_VERSION), false);
  assert.equal(NecromanceEquipmentRules.snapshotForVersion(NECROMANCE_EQUIPMENT_STAGE1_VERSION).version, NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION);
  assert.equal(NecromanceEquipmentRules.snapshotForVersion(NECROMANCE_EQUIPMENT_STAGE2_VERSION).version, NECROMANCE_EQUIPMENT_RULES_STAGE2_VERSION);
  assert.equal(NecromanceEquipmentRules.stage2Snapshot().shop.requiresBase, true);

  // Stage 2 (1.5.0) tunes only B boss (NBO_ENCOUNTER_SLUICE_BOSS); C..G and G guard remain identical to 1.4.0.
  assert.deepEqual(openingBalanceEquipmentStage2Definition.bossHpBps, {
    NBO_ENCOUNTER_SLUICE_BOSS: 30500,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 66500,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 56000,
    ENC_BARRACKS_BOSS: 45500,
    ENC_OSSUARY_BOSS: 42000,
    ENC_EXECUTION_HALL_BOSS: 35250,
  });
  assert.deepEqual(openingBalanceEquipmentStage2Definition.bossAttackBps, {
    NBO_ENCOUNTER_SLUICE_BOSS: 10600,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 10250,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 10250,
    ENC_BARRACKS_BOSS: 14750,
    ENC_OSSUARY_BOSS: 16000,
    ENC_EXECUTION_HALL_BOSS: 13800,
  });
  assert.deepEqual(openingBalanceEquipmentStage2Definition.bossDefBps, {
    NBO_ENCOUNTER_SLUICE_BOSS: 10800,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 10500,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 10500,
    ENC_BARRACKS_BOSS: 56500,
    ENC_OSSUARY_BOSS: 87000,
    ENC_EXECUTION_HALL_BOSS: 61000,
  });
  assert.deepEqual(openingBalanceEquipmentStage2Definition.bossGuard, openingBalanceEquipmentStage1Definition.bossGuard);

  // Stage 2 (1.5.0) derived boss stats: B is tuned (HP 3547 / ATK 259 / DEF 13), C..G unchanged from 1.4.0.
  const stage2BossExpectations = [
    { enc: necromanceOldSluiceAreaRulesV2.encounters.NBO_ENCOUNTER_SLUICE_BOSS, maxHp: 3547, atk: 259, def: 13 },
    { enc: necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS, maxHp: 9842, atk: 214, def: 19 },
    { enc: necromanceBellTowerRuinsAreaRules.encounters.NBO_ENCOUNTER_BELL_TOWER_MIDBOSS, maxHp: 8338, atk: 245, def: 13 },
    { enc: necromanceCollapsedBarracksAreaRules.encounters.ENC_BARRACKS_BOSS, maxHp: 7144, atk: 388, def: 79 },
    { enc: necromanceInnerOssuaryAreaRules.encounters.ENC_OSSUARY_BOSS, maxHp: 7190, atk: 363, def: 157 },
    { enc: necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS, maxHp: 9472, atk: 422, def: 104 },
  ];
  for (const { enc, maxHp, atk, def } of stage2BossExpectations) {
    const target = 'enemyTarget' in enc ? enc.enemyTarget : enc.speciesId;
    const derived = NecromanceExecutionRules.encounter(
      1,
      target,
      enc.rank,
      {
        ...enc.combat,
        finalHpBps: openingBalanceEquipmentStage2Definition.bossHpBps[enc.id],
        finalAttackBps: openingBalanceEquipmentStage2Definition.bossAttackBps[enc.id],
        finalDefBps: openingBalanceEquipmentStage2Definition.bossDefBps[enc.id],
      },
      NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    );
    assert.equal(derived.maxHp, maxHp, `stage2 ${enc.id} maxHp`);
    assert.equal(derived.atk, atk, `stage2 ${enc.id} atk`);
    assert.equal(derived.def, def, `stage2 ${enc.id} def`);
  }

  // Stage 1 (1.18.0 / 1.22.0 / 1.11.0 / 1.4.0) digests remain strictly immutable.
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION).rulesDigest,
    '8096c0a642ad96329515a49a84a25d6d6a04fcdca67b6fe6b7a705ab355821d4',
  );
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION).rulesDigest,
    '250ea60dbdbd4bd52f06194be8e196eed9a4b0341a12df6a4e418a441010c16d',
  );
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_STAGE1_VERSION).rulesDigest,
    '78e0f8fff22e61ec55844f8ab8e1e0826a8d0839724d235504d0d3fc00cc41cf',
  );
  assert.equal(
    sha256(canonicalJson(openingBalanceEquipmentStage1Definition)),
    '28ecd0aea9e472e673fc1f1ddbbf17200eb8ac895aa8a02a627f5e386ffe0526',
  );
});

test('Battle Redesign Stage 1 binds 1.20.0/1.24.0/1.13.0, balance 1.6.0, isolates guard cap, and keeps Stage 2 frozen', () => {
  const versions = [
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION,
    NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION,
  ];
  assert.equal(versions[0], 'NB-SUPPLY-CONTACT-1.20.0');
  assert.equal(versions[1], 'NB-CAMPAIGN-ENTRY-1.24.0');
  assert.equal(versions[2], 'NB-EQUIPMENT-1.13.0');
  assert.equal(openingBalanceBattleRedesignStage1Definition.version, 'NB-OPENING-BALANCE-1.6.0');
  assert.equal(necromanceBattleRedesignStage1Rules.guardAbsorbCapBps, 7000);
  assert.equal(necromanceBattleRedesignStage1Rules.guardAbsorbCapHeavyBps, 5000);
  assert.equal(necromanceBattleRedesignStage1Rules.intentCrushCap, 2);
  assert.equal(necromanceBattleRedesignStage1Rules.intentWeakenHitThreshold, 3);
  assert.equal(necromanceBattleRedesignStage1Rules.intentBindDelayCounts, 12);
  assert.equal('guardAbsorbCapBps' in necromanceCombatTuning, false);
  assert.equal('guardAbsorbCapHeavyBps' in necromanceCombatTuning, false);
  assert.equal(new Set(versions.map(v => NecromanceExecutionRules.binding(v).rulesDigest)).size, 3);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], versions[2]), true);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, versions[2]), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[1], NECROMANCE_EQUIPMENT_STAGE2_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(versions[2], NECROMANCE_EQUIPMENT_STAGE2_VERSION), false);
  for (const v of versions) {
    assert.notEqual(
      NecromanceExecutionRules.binding(v).rulesDigest,
      NecromanceExecutionRules.binding(
        v === versions[0]
          ? NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION
          : v === versions[1]
          ? NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION
          : NECROMANCE_EQUIPMENT_STAGE2_VERSION,
      ).rulesDigest,
    );
  }
});

test('verifyOpeningGrowthBudgets validates candidate quest sortie rewards and rejects budget/cap/repeat violations', () => {
  // Valid Area C ELITE_HUNT candidate (first=150, repeat=110, completionXp=100 -> 2100 + 360 = 2460 < 2800)
  const validRows = verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition, {
    extraEncounterIds: ['NBO_ENCOUNTER_CANDIDATE_C_TEST'],
    candidateQuests: [{
      areaId: 'OLD_TOWN_GUARDHOUSE',
      requestId: 'NBQ_CANDIDATE_C_TEST',
      minSortie: 3,
      completionXp: 100,
      encounterId: 'NBO_ENCOUNTER_CANDIDATE_C_TEST',
      battleReward: { kind: 'ROUTE', first: 150, repeat: 110 },
    }],
  });
  const areaC = validRows.find(r => r.area === 'OLD_TOWN_GUARDHOUSE')!;
  assert.equal(areaC.last, 2460);
  assert.ok(areaC.runs[3] > 110 && areaC.runs[4] > 200);

  // Excessive repeat XP must be rejected by engine verification
  assert.throws(() => verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition, {
    extraEncounterIds: ['NBO_ENCOUNTER_CANDIDATE_C_OVER'],
    candidateQuests: [{
      areaId: 'OLD_TOWN_GUARDHOUSE',
      requestId: 'NBQ_CANDIDATE_C_OVER',
      minSortie: 3,
      completionXp: 100,
      encounterId: 'NBO_ENCOUNTER_CANDIDATE_C_OVER',
      battleReward: { kind: 'ROUTE', first: 150, repeat: 999999 },
    }],
  }), /Invalid opening growth reward/);

  // Excessive SIDEPATH completion XP reaching next level (2800) must be rejected
  assert.throws(() => verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition, {
    candidateQuests: [{
      areaId: 'OLD_TOWN_GUARDHOUSE',
      requestId: 'NBQ_CANDIDATE_C_SIDE_OVER',
      minSortie: 2,
      completionXp: 700,
    }],
  }), /Invalid opening growth budget: OLD_TOWN_GUARDHOUSE/);

  // REQUEST kind with repeat !== 0 must be rejected
  assert.throws(() => verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition, {
    extraEncounterIds: ['NBO_ENCOUNTER_CANDIDATE_REQ_BAD'],
    candidateQuests: [{
      areaId: 'OLD_TOWN_GUARDHOUSE',
      requestId: 'NBQ_CANDIDATE_REQ_BAD',
      encounterId: 'NBO_ENCOUNTER_CANDIDATE_REQ_BAD',
      battleReward: { kind: 'REQUEST', first: 100, repeat: 50, requestId: 'NBQ_CANDIDATE_REQ_BAD' },
    }],
  }), /Invalid opening growth reward/);

  // Bell Tower candidate exceeding entry level cap (2800) must be rejected
  assert.throws(() => verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition, {
    candidateQuests: [{
      areaId: 'BELL_TOWER_RUINS',
      requestId: 'NBQ_CANDIDATE_D_OVER',
      minSortie: 2,
      completionXp: 250,
    }],
  }), /Bell tower growth exceeds entry level/);

  // EXECUTION_HALL candidate exceeding depth 1 cap (4500) must be rejected
  assert.throws(() => verifyOpeningGrowthBudgets(openingGrowthRegionGDefinition, {
    candidateQuests: [{
      areaId: 'EXECUTION_HALL',
      requestId: 'NBQ_CANDIDATE_G_OVER',
      completionXp: 300,
    }],
  }), /Invalid opening growth budget: EXECUTION_HALL/);
});

test('battle redesign stage 2 skill refresh rules define level schedule, slot limits, and presentation tiers', () => {
  assert.deepEqual(necromanceSkillRefreshRules.alwaysAvailable, ['NRA_HERO_ATTACK']);
  assert.deepEqual(necromanceSkillRefreshRules.initialEquipped, ['NRA_BIND']);
  assert.deepEqual(necromanceLearnedAbilitiesForLevel(1), ['NRA_HERO_ATTACK', 'NRA_BIND']);
  assert.deepEqual(necromanceEquippableAbilitiesForLevel(2), ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_DOMINION']);
  assert.deepEqual(necromanceEquippableAbilitiesForLevel(3), ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_DOMINION', 'NRA_HERO_GUARD', 'NRA_WARD']);
  assert.deepEqual(necromanceEquippableAbilitiesForLevel(4), ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_DOMINION', 'NRA_HERO_GUARD', 'NRA_WARD', 'NRA_WEAPON_APPLICATION']);
  assert.deepEqual(necromanceEquippableAbilitiesForLevel(5), ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_DOMINION', 'NRA_HERO_GUARD', 'NRA_WARD', 'NRA_WEAPON_APPLICATION', 'NRA_BINDING']);
  assert.deepEqual(necromanceEquippableAbilitiesForLevel(6), necromanceEquippableAbilitiesForLevel(5));
  assert.deepEqual(necromanceEquippableAbilitiesForLevel(7), ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_DOMINION', 'NRA_HERO_GUARD', 'NRA_WARD', 'NRA_WEAPON_APPLICATION', 'NRA_BINDING', 'NRA_RESONANCE']);

  assert.deepEqual(necromanceNextSkillUnlocks(1), { level: 2, abilityIds: ['NRA_HERO_BREAK', 'NRA_DOMINION'] });
  assert.deepEqual(necromanceNextSkillUnlocks(5), { level: 7, abilityIds: ['NRA_RESONANCE'] });
  assert.equal(necromanceNextSkillUnlocks(7), null);
  assert.deepEqual(necromanceNewlyLearnedSkills(1, 3), ['NRA_HERO_BREAK', 'NRA_DOMINION', 'NRA_HERO_GUARD', 'NRA_WARD']);

  assert.equal(necromanceSkillSlotLimit(1), 2);
  assert.equal(necromanceSkillSlotLimit(2), 2);
  assert.equal(necromanceSkillSlotLimit(3), 3);
  assert.equal(necromanceSkillSlotLimit(5), 3);
  assert.equal(necromanceSkillSlotLimit(6), 4);
  assert.deepEqual(necromanceNextSkillSlotUnlock(1), { minLevel: 3, slots: 3 });
  assert.deepEqual(necromanceNextSkillSlotUnlock(3), { minLevel: 6, slots: 4 });
  assert.equal(necromanceNextSkillSlotUnlock(6), null);

  assert.equal(necromancePotencyTierLabel('DAMAGE', 10000), '威力 小');
  assert.equal(necromancePotencyTierLabel('DAMAGE', 12000), '威力 中');
  assert.equal(necromancePotencyTierLabel('DAMAGE', 15000), '威力 大');
  assert.equal(necromancePotencyTierLabel('DAMAGE', 17500), '威力 大');
  assert.equal(necromancePotencyTierLabel('BIND', 10000), '拘束 小');
  assert.equal(necromancePotencyTierLabel('BIND', 12500), '拘束 中');
  assert.equal(necromancePotencyTierLabel('SUPPORT', 12000), '支援 中');
  assert.equal(necromancePotencyTierLabel('GUARD', 5000), '護り 中');
  assert.equal(necromancePotencyTierLabel('GUARD', 6500), '護り 大');

  assert.equal(necromanceSpeedLabel(12), '速い');
  assert.equal(necromanceSpeedLabel(14), '速い');
  assert.equal(necromanceSpeedLabel(16), 'ふつう');
  assert.equal(necromanceSpeedLabel(18), '遅い');
  assert.equal(necromanceSpeedLabel(20), '遅い');

  assert.equal(necromanceSkillBasisLabel(R.ability('NRA_RESONANCE'), false), '攻撃をもとに');
  assert.equal(necromanceSkillBasisLabel(R.ability('NRA_RESONANCE'), true), '術攻撃をもとに');
  assert.equal(necromanceSkillBasisLabel(R.ability('NRA_WARD'), false), '防御をもとに味方を護る');
  assert.equal(necromanceSkillBasisLabel(R.ability('NRA_WARD'), true), '術防御をもとに味方を護る');
  assert.equal(necromanceSkillBasisLabel(R.ability('NRA_HERO_GUARD'), true), '物理防御をもとに味方を護る');
  assert.equal(necromanceUndeadTacticsRules.options.NRA_UNDEAD_GUARD.description, '防護・小。物理防御をもとに、自分を護る。');
  assert.equal(necromanceUndeadTacticsRules.options.NRA_CARAPACE.description, '防護・中。物理防御をもとに、味方一人を護る。');
  assert.equal(necromanceUndeadTacticsRules.options.NRA_AEGIS.description, '防護・大。物理防御をもとに、味方一人を護る。');
});

test('battle redesign stage 2 guard membrane refresh rules convert ARM guardBps, preserve legacy versions, and register capability', () => {
  assert.equal(necromanceGuardMembraneRefreshRules.armGuardToPdefDivisor, 200);
  assert.equal(necromanceGuardMembraneRefreshRules.armGuardToMdefDivisor, 400);
  assert.equal(
    necromanceGuardMembraneRefreshRules.soulAegisMembraneBonusBps,
    openingBalanceEquipmentStage1Definition.equipment.stage1.passiveEffects.SOUL_AEGIS.guardBpsBonus,
  );
  assert.equal(necromanceGuardMembraneRefreshRules.soulAegisMembraneBonusBps, 500);
  assert.equal(necromanceGuardMembraneRefreshRules.referenceStatMode, 'DEFENSE_ONLY');

  const stage2Versions = [
    NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
    NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
    NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  ] as const;
  for (const version of stage2Versions) {
    assert.ok(NECROMANCE_EXECUTION_REGISTRY[version].includes('GUARD_MEMBRANE_REFRESH'), `${version} must include GUARD_MEMBRANE_REFRESH`);
  }
  assert.equal(
    (NECROMANCE_EXECUTION_REGISTRY[NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION] as readonly string[]).includes('GUARD_MEMBRANE_REFRESH'),
    false,
  );
  assert.notEqual(
    NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION).rulesDigest,
    NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION).rulesDigest,
  );

  const growth = { hero: { level: 5, xp: 0 }, necromancy: { level: 5, xp: 0 } };
  const starter = NecromanceEquipmentRules.starterSet('MEMBRANE_FOUNDATION', 1, false, 'WORN', NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION);
  const armItem = starter.items.find(i => i.slot === 'ARM')!;
  const rawArmGuardBps = armItem.stats.guardBps;
  assert.ok(rawArmGuardBps > 0);

  // Stage 1 (legacy): ARM guardBps adds into guardBps, not into pdef/mdef
  const legacyEff = NecromanceEquipmentRules.effectiveItemStats(armItem, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION);
  assert.deepEqual(legacyEff, armItem.stats);
  const legacyHero = NecromanceEquipmentRules.heroStats18(growth, starter.items, undefined, undefined, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION);
  assert.equal(legacyHero.guardBps, 10000 + rawArmGuardBps);

  // Stage 2: ARM guardBps is converted to pdef (floor / 200) and mdef (floor / 400), and excluded from guardBps
  const stage2Eff = NecromanceEquipmentRules.effectiveItemStats(armItem, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION);
  assert.equal(stage2Eff.guardBps, 0);
  assert.equal(stage2Eff.pdef, armItem.stats.pdef + Math.floor(rawArmGuardBps / 200));
  assert.equal(stage2Eff.mdef, armItem.stats.mdef + Math.floor(rawArmGuardBps / 400));
  // Original item stats are never mutated
  assert.equal(armItem.stats.guardBps, rawArmGuardBps);

  const stage2Hero = NecromanceEquipmentRules.heroStats18(growth, starter.items, undefined, undefined, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION);
  assert.equal(stage2Hero.guardBps, 10000);
  assert.equal(stage2Hero.pdef, legacyHero.pdef + Math.floor(rawArmGuardBps / 200));
  assert.equal(stage2Hero.mdef, legacyHero.mdef + Math.floor(rawArmGuardBps / 400));

  // SOUL_AEGIS adds +500 membrane bonus on Stage 2 while keeping ARM guardBps out of guardBps
  const aegisArm = NecromanceEquipmentRules.buildItem({
    id: 'N_test_aegis_arm',
    slot: 'ARM',
    archetype: 'AEGIS',
    rarity: 'RARE',
    depth: 1,
    plusLevel: 7,
    rulesetVersion: NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  });
  assert.equal(aegisArm.signaturePassive, 'SOUL_AEGIS');
  const aegisItems = starter.items.map(i => (i.slot === 'ARM' ? aegisArm : i));
  const stage2AegisHero = NecromanceEquipmentRules.heroStats18(growth, aegisItems, undefined, undefined, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION);
  const legacyAegisHero = NecromanceEquipmentRules.heroStats18(growth, aegisItems, undefined, undefined, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION);
  assert.equal(stage2AegisHero.guardBps, 10500);
  assert.equal(legacyAegisHero.guardBps, 10000 + aegisArm.stats.guardBps + 500);
  assert.equal(stage2AegisHero.pdef, legacyAegisHero.pdef + Math.floor(aegisArm.stats.guardBps / 200));
  assert.equal(stage2AegisHero.mdef, legacyAegisHero.mdef + Math.floor(aegisArm.stats.guardBps / 400));
});


test('late hero skills extend the learned, equippable, unlock and result lists only in the full region versions', () => {
  const counter = 'NRA_COUNTER_ORDER', triumph = 'NRA_TRIUMPH_ORDER';
  const legacy = NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION;
  assert.equal(necromanceNextSkillUnlocks(7, legacy), null);
  assert.deepEqual(necromanceNewlyLearnedSkills(7, 15, legacy), []);
  assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(legacy, counter));
  assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(legacy, triumph));
  for (const version of [
    NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
    NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  ]) {
    assert.deepEqual(necromanceNextSkillUnlocks(9, version), { level: 10, abilityIds: [counter] });
    assert.deepEqual(necromanceNextSkillUnlocks(12, version), { level: 13, abilityIds: [triumph] });
    assert.equal(necromanceNextSkillUnlocks(13, version), null);
    assert.ok(!necromanceLearnedAbilitiesForLevel(9, version).includes(counter));
    assert.ok(necromanceEquippableAbilitiesForLevel(10, version).includes(counter));
    assert.ok(!necromanceEquippableAbilitiesForLevel(12, version).includes(triumph));
    assert.ok(necromanceEquippableAbilitiesForLevel(13, version).includes(triumph));
    assert.deepEqual(necromanceNewlyLearnedSkills(9, 13, version), [counter, triumph]);
    assert.equal(necromanceSkillSlotLimit(13), 4);
  }
  for (const [id, tier] of [[counter, '妨害 小'], [triumph, '支援 大']] as const) {
    const a = R.ability(id);
    assert.equal(necromancePotencyTierLabel(a.effect, a.potencyBps), tier);
    assert.equal(necromanceSkillBasisLabel(a, true), '器用さをもとに');
  }
});

test('foundry skills are gated to their edition and level in all three lineages', () => {
  const wedge = 'NRA_FOUNDRY_WEDGE', aegis = 'NRA_FOUNDRY_AEGIS';
  for (const [parent, version, digest] of [
    ['NB-SUPPLY-CONTACT-1.30.0', 'NB-SUPPLY-CONTACT-1.31.0', '20c4ad331d4dfd0c6e7ae7dc2e4312241ce7bea4292972a91b3826e2a25e7018'],
    ['NB-CAMPAIGN-ENTRY-1.34.0', 'NB-CAMPAIGN-ENTRY-1.35.0', '0325881068dbf1e4e46e8707b71f0d05e2aec294413cd4c113544cdd9ecaef67'],
    ['NB-EQUIPMENT-1.23.0', 'NB-EQUIPMENT-1.24.0', '511f2dffb50bc40e6718bf955dd83f048f96ea41c65ff7a66b9bb3e288d67c4e'],
  ] as const) {
    assert.equal(NecromanceExecutionRules.binding(parent).rulesDigest, digest);
    assert.notEqual(NecromanceExecutionRules.binding(version).rulesDigest, digest);
    for (const abilityId of [wedge, aegis]) {
      assert.throws(() => NecromanceExecutionRules.assertAbilityForVersion(parent, abilityId), /UNKNOWN_ABILITY/);
      assert.ok(!necromanceLearnedAbilitiesForLevel(22, parent).includes(abilityId));
      NecromanceExecutionRules.assertAbilityForVersion(version, abilityId);
    }
    assert.ok(!necromanceEquippableAbilitiesForLevel(16, version).includes(wedge));
    assert.ok(necromanceEquippableAbilitiesForLevel(17, version).includes(wedge));
    assert.ok(!necromanceEquippableAbilitiesForLevel(19, version).includes(aegis));
    assert.ok(necromanceEquippableAbilitiesForLevel(20, version).includes(aegis));
    assert.deepEqual(necromanceNewlyLearnedSkills(16, 20, version), [wedge, aegis]);
  }
});
