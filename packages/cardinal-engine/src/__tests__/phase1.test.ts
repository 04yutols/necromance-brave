import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalFloorScaler as Scale, CardinalMonsterAndSoulGenerator as Ecosystem, CardinalQuestAndTrialGenerator as Quest, CardinalTownEconomyGenerator as Town, CardinalDungeonDAGGenerator as DAG, SPOTS, SeededPRNG, SyllableNameGenerator as Names, FORBIDDEN_TERMS, TEXT_VARIABLES, validateNarrative, containsEmoji, bindText } from '../index.js';

test('all 100 floors: formulas, 3/5-floor crossovers and complete deterministic manifests', () => {
  assert.equal(Scale.verifyCrossoverInequalities(100).passed, true);
  assert.equal(Scale.getBossHp(1), 2750);
  assert.equal(Scale.getWeaponBaseAtk(1), 90);
  for (let floor = 1; floor <= 100; floor++) {
    const data = Ecosystem.generateFloorEcosystem(floor, 1203);
    assert.deepEqual(data, Ecosystem.generateFloorEcosystem(floor, 1203));
    assert.equal(data.monsters.length, 8); assert.equal(data.souls.length, 8);
    assert.equal(data.monsters[6].hp, Scale.getSubBossHp(floor));
    assert.equal(data.monsters[7].hp, Scale.getBossHp(floor));
    assert.equal(data.monsters[7].environmentalAura?.sealMilestone, 'M02_SUB_BOSS');
    const quests = Quest.generateFloorMilestones(floor, data);
    assert.equal(quests.length, 10); assert.equal(quests[1].condition.targetId, data.monsters[6].id);
    const town = Town.generateTownMarketAndRecipes(floor, 0x81, 1203);
    assert.equal(town.stock.length, 16); assert.equal(new Set(town.stock.slice(0, 14).map(w => w.weaponType)).size, 7);
    assert.equal(town.recipes.length, 3);
    for (const spot of SPOTS.slice(1)) {
      const dag = DAG.generate(floor, spot, 1203);
      for (const row of dag) for (const node of row) {
        assert.equal(row.length, 3);
        for (const edge of node.nextIds) assert.ok(dag[node.depth].some(n => n.id === edge));
        if (node.type === 'NODE_04_ANTI_CRYSTAL') assert.ok(node.depth > Math.floor(dag.length / 2));
      }
    }
  }
  for (const f of [0, 101, 1.5, NaN]) assert.throws(() => Scale.computeFloorSnapshot(f));
});
test('seeded character names are safe and unique within each party; full blacklist is enforced', () => {
  for (let seed = 0; seed < 10000; seed++) {
    const rng = new SeededPRNG(seed), party: string[] = [];
    for (const role of ['PLAYER', 'DPS', 'TANK', 'HEAL'] as const) {
      const name = Names.generateCharacterName(rng, role, party);
      assert.ok(Names.isNameAllowed(name)); assert.ok(!party.includes(name)); party.push(name);
    }
  }
  for (const forbidden of FORBIDDEN_TERMS) {
    assert.equal(Names.isNameAllowed(forbidden), false);
    assert.equal(validateNarrative(1, `prefix ${forbidden.toUpperCase()} suffix`).valid, false);
  }
});
test('governance rejects unknown, malformed and unresolved variables and all emoji forms', () => {
  assert.equal(validateNarrative(1, '{missing}').valid, false);
  assert.equal(validateNarrative(1, '{player_name').valid, false);
  assert.equal(validateNarrative(1, '{player_name}').valid, true);
  for (const s of ['\u{1F600}', '\u{1F1EF}\u{1F1F5}', '1\uFE0F\u20E3']) assert.equal(containsEmoji(s), true);
  const vars = Object.fromEntries(TEXT_VARIABLES.map(k => [k, k])) as Record<typeof TEXT_VARIABLES[number], string>;
  assert.equal(bindText(TEXT_VARIABLES.map(k => `{${k}}`).join(' '), vars), TEXT_VARIABLES.join(' '));
  assert.throws(() => bindText('{unknown}', vars));
});

test('the complete 2688-candidate grammar is auditable and generated names fit 4–6 characters', () => {
  const candidates = Names.enumerateSyllableCandidates(); assert.equal(candidates.length, 2688);
  let gamers = 0;
  for (let seed = 0; seed < 10000; seed++) {
    const name = Names.generateCharacterName(new SeededPRNG(seed));
    assert.ok(name.length >= 4 && name.length <= 6);
    if (/^[A-Za-z]+$/.test(name)) gamers++;
  }
  assert.ok(gamers > 2300 && gamers < 2700, `gamer blend ${gamers}/10000`);
});

test('1680 mutations preserve the base skill and expose effect opcodes; Tier 1 story packs pass governance', async () => {
  const { skills, CardinalSkillMutationEngine, TIER1_STORIES, CardinalTelemetrySynthesizer, TELEMETRY_TRIGGERS } = await import('../index.js');
  const variants = [];
  for (const weapon of skills.weaponArchetypes) for (const skill of weapon.skills) for (const stat of ['STR', 'AGI', 'DEX', 'VIT'] as const) for (const element of ['NONE', 'FIRE', 'ICE', 'BOLT', 'DARK'] as const) {
    const base = { skillId: skill.skillId, name: skill.nameJa, tier: skill.tier as 1 | 2 | 3, spCost: skill.spCost, baseDelay: skill.baseDelay, postDelay: skill.postDelay, damageMult: skill.totalMultiplier, hitCount: skill.hits, baseBreak: skill.breakDamage };
    const before = structuredClone(base);
    const stats = { STR: 0, AGI: 0, DEX: 0, VIT: 0, [stat]: 1000 };
    const result = CardinalSkillMutationEngine.mutateSkill(base, stats, 600, element);
    assert.deepEqual(base, before); assert.ok(result.damageMult > 0); assert.equal(result.elementRatio, element === 'NONE' ? 0 : 0.5);
    if (stat === 'DEX') { assert.equal(result.baseBreak, base.baseBreak); assert.equal(result.weakBreakMultiplier, 1.2); }
    variants.push(result);
  }
  assert.equal(variants.length, 1680); assert.equal(TIER1_STORIES.length, 10);
  for (const pack of TIER1_STORIES) assert.equal(validateNarrative(pack.floor, pack, true).valid, true);
  const uniques = TELEMETRY_TRIGGERS.flatMap(t => (['STR', 'AGI', 'DEX', 'VIT'] as const).flatMap(s => ([1, 2, 3] as const).map(r => CardinalTelemetrySynthesizer.synthesizeTier1(t, s, r))));
  assert.equal(new Set(uniques.map(s => s.skillUid)).size, 120);
});
