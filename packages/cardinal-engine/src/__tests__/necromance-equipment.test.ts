import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_EQUIPMENT_VERSION,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_STAT_KEYS_18,
  NecromanceEquipmentRules as E,
  NecromanceExecutionRules as R,
} from '../index.js';

test('five equipment slots, seven archetypes and eighteen stats obey long-lifespan crossover across 95 floors', () => {
  assert.equal(NECROMANCE_EQUIPMENT_SLOTS.length, 5);
  assert.equal(NECROMANCE_EQUIPMENT_ARCHETYPES.length, 7);
  assert.equal(NECROMANCE_STAT_KEYS_18.length, 18);
  const crossover = E.verifyArmorCrossoverInequalities(95);
  assert.equal(crossover.passed, true);
  assert.deepEqual(crossover.violations, []);

  for (const archetype of NECROMANCE_EQUIPMENT_ARCHETYPES) {
    for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
      const common = E.buildItem({ id: `C_${slot}_${archetype}`, slot, archetype, rarity: 'COMMON', depth: 20, plusLevel: 0 });
      const unique = E.buildItem({ id: `U_${slot}_${archetype}`, slot, archetype, rarity: 'FLOOR_UNIQUE', depth: 20, plusLevel: 10 });
      assert.equal(common.signaturePassive, null);
      assert.ok(unique.signaturePassive !== null);
    }
  }
});

test('necromancy three-choice link point allocation scales undead HP, ATK and DEF deterministically', () => {
  assert.equal(E.availableLinkPoints(1), 0);
  assert.equal(E.availableLinkPoints(10), 27);
  assert.throws(() => E.validateLinkAllocation({ hpPoints: 10, atkPoints: 10, defPoints: 10 }, 10), /LINK_POINTS_EXCEEDED/);

  const starter = E.starterSet('WORLD_1', 10);
  const growth = { hero: { level: 10, xp: 0 }, necromancy: { level: 10, xp: 0 } };
  const hpFocused = E.heroStats18(growth, starter.items, { hpPoints: 27, atkPoints: 0, defPoints: 0 });
  const atkFocused = E.heroStats18(growth, starter.items, { hpPoints: 0, atkPoints: 27, defPoints: 0 });
  const uHp = E.undeadStats18('NRS_SHELL', 20, 10, hpFocused);
  const uAtk = E.undeadStats18('NRS_SHELL', 20, 10, atkFocused);
  assert.ok(uHp.stats18.maxHp > uAtk.stats18.maxHp);
  assert.ok(uAtk.stats18.patk > uHp.stats18.patk);
});

test('100M-basis unique lottery and pity counter trigger without guaranteed boss first-drop', () => {
  const locked = E.rollBattleDrop({
    worldId: 'W',
    encounterId: 'E1',
    depth: 10,
    rank: 'FLOOR_BOSS',
    rngState: 42,
    lottery: { unlockedDepth: 0, cachedBaseUniqueRate: 0, uniquePityPoints: 0 },
  });
  assert.notEqual(locked.item.rarity, 'FLOOR_UNIQUE');
  assert.equal(locked.nextLottery.uniquePityPoints, 0);

  const pityReady = E.rollBattleDrop({
    worldId: 'W',
    encounterId: 'E2',
    depth: 10,
    rank: 'ELITE',
    rngState: 42,
    lottery: { unlockedDepth: 10, cachedBaseUniqueRate: 1000, uniquePityPoints: 19995 },
  });
  assert.equal(pityReady.item.rarity, 'FLOOR_UNIQUE');
  assert.equal(pityReady.nextLottery.uniquePityPoints, 0);

  const binding = R.binding(NECROMANCE_EQUIPMENT_VERSION);
  assert.equal(binding.rulesetVersion, NECROMANCE_EQUIPMENT_VERSION);
});

