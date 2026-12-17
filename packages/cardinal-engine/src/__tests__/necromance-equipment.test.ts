import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CardinalFloorScaler as S,
  NECROMANCE_EQUIPMENT_VERSION,
  NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_RULES_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_STAT_KEYS_18,
  NecromanceEquipmentRules as E,
  NecromanceExecutionRules as R,
  openingBalanceEquipmentStage1Definition,
  openingBalanceEquipmentStage2Definition,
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

test('Stage 1 growth types enforce archetype mapping, unified scaling, real-item crossovers, and area cap bonuses', () => {
  assert.equal(E.growthTypeFor('BASTION', 'COMMON'), 'BALANCED');
  assert.equal(E.growthTypeFor('AEGIS', 'RARE'), 'BALANCED');
  assert.equal(E.growthTypeFor('WARDEN', 'EPIC'), 'BALANCED');
  assert.equal(E.growthTypeFor('EXECUTIONER', 'COMMON'), 'LATE');
  assert.equal(E.growthTypeFor('HEXBINDER', 'EPIC'), 'LATE');
  assert.equal(E.growthTypeFor('ASSASSIN', 'COMMON'), 'EARLY');
  assert.equal(E.growthTypeFor('GALE', 'RARE'), 'EARLY');
  // Unique is always LATE regardless of archetype; cap = growthType.maxPlus + rarityMaxPlusBonus + areaMaxPlusBonus
  for (const arch of NECROMANCE_EQUIPMENT_ARCHETYPES) {
    assert.equal(E.growthTypeFor(arch, 'FLOOR_UNIQUE'), 'LATE');
    assert.equal(E.maxPlusFor({ archetype: arch, rarity: 'FLOOR_UNIQUE' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 15);
  }
  assert.equal(E.maxPlusFor({ archetype: 'BASTION', rarity: 'COMMON' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 5);
  assert.equal(E.maxPlusFor({ archetype: 'BASTION', rarity: 'MAGIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 6);
  assert.equal(E.maxPlusFor({ archetype: 'BASTION', rarity: 'RARE' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 7);
  assert.equal(E.maxPlusFor({ archetype: 'BASTION', rarity: 'EPIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 8);
  assert.equal(E.maxPlusFor({ archetype: 'GALE', rarity: 'COMMON' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 1);
  assert.equal(E.maxPlusFor({ archetype: 'GALE', rarity: 'RARE' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 3);
  assert.equal(E.maxPlusFor({ archetype: 'GALE', rarity: 'EPIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 4);
  assert.equal(E.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'COMMON' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 10);
  assert.equal(E.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'MAGIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 11);
  assert.equal(E.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'RARE' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 12);
  assert.equal(E.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'EPIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION), 13);

  // Unified table: SHOP and classless COMMON match; WORN starter sword stays 11 at +0 and 13 at +5; SHOP sword is 108 at +5
  const worn0 = E.buildItem({
    id: 'W0', slot: 'WEAPON', archetype: 'BASTION', rarity: 'COMMON', depth: 1, plusLevel: 0,
    equipmentClass: 'WORN', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const worn5 = E.buildItem({
    id: 'W5', slot: 'WEAPON', archetype: 'BASTION', rarity: 'COMMON', depth: 1, plusLevel: 5,
    equipmentClass: 'WORN', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const shop5 = E.buildItem({
    id: 'S5', slot: 'WEAPON', archetype: 'BASTION', rarity: 'COMMON', depth: 1, plusLevel: 5,
    equipmentClass: 'SHOP', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const drop5 = E.buildItem({
    id: 'D5', slot: 'WEAPON', archetype: 'BASTION', rarity: 'COMMON', depth: 1, plusLevel: 5,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  assert.equal(worn0.stats.patk, 11);
  assert.equal(worn5.stats.patk, 13);
  assert.equal(shop5.stats.patk, 108);
  assert.deepEqual(shop5.stats, drop5.stats);

  // Real-item growth-type crossover using neutral-weight weapon patk (weight=10000: AEGIS=BALANCED, HEXBINDER=LATE;
  // and armor BODY maxHp weight=10000: ASSASSIN=EARLY, WARDEN=BALANCED(10500) -> use HEAD pdef weight=10000: ASSASSIN=EARLY, HEXBINDER=LATE vs BODY maxHp weight=10000: GALE=EARLY, HEXBINDER=LATE, and scaleStage1 on Cardinal base)
  // First verify with actual buildItem on HEAD mdef (weight 10000 for ASSASSIN=EARLY, EXECUTIONER=LATE; and BODY maxHp at depth 10 for neutral-weight comparison: GALE=EARLY, AEGIS=BALANCED(11000)->use WEAPON matk where BASTION(BALANCED), ASSASSIN(EARLY), EXECUTIONER(LATE) all have weight=10000!)
  for (const depth of [1, 10]) {
    const mk = (archetype: 'ASSASSIN' | 'BASTION' | 'EXECUTIONER', plusLevel: number, rarity: 'COMMON' | 'EPIC' = 'COMMON') =>
      E.buildItem({
        id: `CROSS_${depth}_${archetype}_${rarity}_${plusLevel}`,
        slot: 'WEAPON',
        archetype,
        rarity,
        depth,
        plusLevel,
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
      }).stats.matk; // All 3 archetypes have weight 10000 for matk!

    // EARLY +0 > BALANCED +2; BALANCED +5 > EARLY +1 (cap)
    assert.ok(mk('ASSASSIN', 0) > mk('BASTION', 2), `depth ${depth}: EARLY+0 must beat BALANCED+2`);
    assert.ok(mk('BASTION', 5) > mk('ASSASSIN', 1), `depth ${depth}: BALANCED+5 must overtake EARLY+1`);
    // LATE +0 < BALANCED +0; LATE +4 <= BALANCED +4; LATE +6 > BALANCED +5; LATE +10 > BALANCED +5
    assert.ok(mk('EXECUTIONER', 0) < mk('BASTION', 0), `depth ${depth}: LATE+0 must start below BALANCED+0`);
    assert.ok(mk('EXECUTIONER', 4) <= mk('BASTION', 4), `depth ${depth}: LATE+4 must not exceed BALANCED+4`);
    assert.ok(mk('EXECUTIONER', 6) > mk('BASTION', 5), `depth ${depth}: LATE+6 must overtake BALANCED+5`);
    assert.ok(mk('EXECUTIONER', 10) > mk('BASTION', 5), `depth ${depth}: LATE+10 must dominate BALANCED+5`);
    // Same holds for EPIC rarity
    assert.ok(mk('ASSASSIN', 0, 'EPIC') > mk('BASTION', 2, 'EPIC'));
    assert.ok(mk('BASTION', 5, 'EPIC') > mk('ASSASSIN', 1, 'EPIC'));
    assert.ok(mk('EXECUTIONER', 0, 'EPIC') < mk('BASTION', 0, 'EPIC'));
    assert.ok(mk('EXECUTIONER', 6, 'EPIC') > mk('BASTION', 5, 'EPIC'));
  }

  // Growth+rarity caps throw when exceeded; area bonus temporarily expands cap (including unique) without altering base definition
  assert.throws(() => E.buildItem({
    id: 'EARLY_COMMON_OVER', slot: 'WEAPON', archetype: 'GALE', rarity: 'COMMON', depth: 1, plusLevel: 2,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  }), /INVALID_EQUIPMENT_UPGRADE/);
  assert.throws(() => E.buildItem({
    id: 'EARLY_RARE_OVER', slot: 'WEAPON', archetype: 'GALE', rarity: 'RARE', depth: 1, plusLevel: 4,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  }), /INVALID_EQUIPMENT_UPGRADE/);

  const areaBonuses = openingBalanceEquipmentStage1Definition.equipment.stage1.areaMaxPlusBonus;
  const prevBonus = areaBonuses.EXECUTION_HALL;
  try {
    areaBonuses.EXECUTION_HALL = 2;
    assert.equal(E.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'EPIC' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION, 'EXECUTION_HALL'), 15);
    assert.equal(E.maxPlusFor({ archetype: 'EXECUTIONER', rarity: 'FLOOR_UNIQUE' }, NECROMANCE_EQUIPMENT_STAGE1_VERSION, 'EXECUTION_HALL'), 17);
    const overCapped = E.buildItem({
      id: 'LATE_15', slot: 'WEAPON', archetype: 'EXECUTIONER', rarity: 'EPIC', depth: 1, plusLevel: 15,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION, areaId: 'EXECUTION_HALL',
    });
    assert.equal(overCapped.plusLevel, 15);
    // In BASE (bonus +0, cap 10 + 3 = 13), further upgrade stops with EQUIPMENT_MAX_PLUS
    assert.throws(() => E.upgradeCost(overCapped, NECROMANCE_EQUIPMENT_STAGE1_VERSION, 'BASE'), /EQUIPMENT_MAX_PLUS/);
    const overCappedUnique = E.buildItem({
      id: 'UNIQUE_17', slot: 'WEAPON', archetype: 'GALE', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 17,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION, areaId: 'EXECUTION_HALL',
    });
    assert.equal(overCappedUnique.plusLevel, 17);
    assert.throws(() => E.upgradeCost(overCappedUnique, NECROMANCE_EQUIPMENT_STAGE1_VERSION, 'BASE'), /EQUIPMENT_MAX_PLUS/);
  } finally {
    areaBonuses.EXECUTION_HALL = prevBonus;
  }
});

test('Stage 1 rounding order multiplies rarity and growth base multipliers before a single floor', () => {
  // Depth 11 LATE EPIC pre-distribution armor base:
  // HP base = 1333: floor(1333 * 12200 * 9600 / 1e8) = 1561 -> +10: 2341, +13: 2575
  // (Two-step floor would give floor(floor(1333*1.22)*0.96) = 1560 -> +10: 2340, +13: 2574)
  // DEF base = 254: floor(254 * 12200 * 9600 / 1e8) = 297 -> +10: 445, +13: 490
  // (Two-step floor would give floor(floor(254*1.22)*0.96) = 296 -> +10: 444, +13: 488)
  const hpBase = E.armorTotalBaseHp(11);
  const defBase = E.armorTotalBaseDef(11);
  assert.equal(hpBase, 1333);
  assert.equal(defBase, 254);

  const twoStepHp0 = Math.floor(Math.floor(hpBase * 12200 / 10000) * 9600 / 10000);
  const twoStepDef0 = Math.floor(Math.floor(defBase * 12200 / 10000) * 9600 / 10000);
  assert.equal(twoStepHp0, 1560);
  assert.equal(twoStepDef0, 296);

  assert.equal(E.scaleStage1(hpBase, 'EXECUTIONER', 'EPIC', 0), 1561);
  assert.equal(E.scaleStage1(hpBase, 'EXECUTIONER', 'EPIC', 10), 2341);
  assert.equal(E.scaleStage1(hpBase, 'EXECUTIONER', 'EPIC', 13), 2575);
  assert.equal(E.scaleStage1(defBase, 'EXECUTIONER', 'EPIC', 0), 297);
  assert.equal(E.scaleStage1(defBase, 'EXECUTIONER', 'EPIC', 10), 445);
  assert.equal(E.scaleStage1(defBase, 'EXECUTIONER', 'EPIC', 13), 490);
});

test('Stage 1 unique naming, x3.70 scaling (replacing x0.96), and per-slot/per-stat dominance over depth+10 epic', () => {
  const u1 = E.buildItem({
    id: 'U1', slot: 'WEAPON', archetype: 'BASTION', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const u1Max = E.buildItem({
    id: 'U1M', slot: 'WEAPON', archetype: 'BASTION', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 15,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const legacyU1 = E.buildItem({
    id: 'LU1', slot: 'WEAPON', archetype: 'BASTION', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 0,
  });
  assert.match(u1.name, /^第1層ユニーク・/);
  assert.match(legacyU1.name, /^第1層秘宝・/);
  assert.equal(u1.stats.patk, 333);
  assert.equal(u1Max.stats.patk, 582);

  // Cardinal base totals: depth 1 unique +15 (582/2784/518) > depth 11 late epic +13 (528/2575/490)
  assert.equal(E.scaleStage1(S.getWeaponBaseAtk(1), 'EXECUTIONER', 'FLOOR_UNIQUE', 15), 582);
  assert.equal(E.scaleStage1(E.armorTotalBaseHp(1), 'EXECUTIONER', 'FLOOR_UNIQUE', 15), 2784);
  assert.equal(E.scaleStage1(E.armorTotalBaseDef(1), 'EXECUTIONER', 'FLOOR_UNIQUE', 15), 518);
  assert.equal(E.scaleStage1(S.getWeaponBaseAtk(11), 'EXECUTIONER', 'EPIC', 13), 528);
  assert.equal(E.scaleStage1(E.armorTotalBaseHp(11), 'EXECUTIONER', 'EPIC', 13), 2575);
  assert.equal(E.scaleStage1(E.armorTotalBaseDef(11), 'EXECUTIONER', 'EPIC', 13), 490);

  // Boundary slot/stat check: HEXBINDER ARM/ACCESSORY mdef depth 1 unique +15 (84) > depth 11 late epic +13 (82)
  for (const slot of ['ARM', 'ACCESSORY'] as const) {
    const uHex = E.buildItem({
      id: `U_HEX_${slot}`, slot, archetype: 'HEXBINDER', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 15,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    });
    const eHex = E.buildItem({
      id: `E_HEX_${slot}`, slot, archetype: 'HEXBINDER', rarity: 'EPIC', depth: 11, plusLevel: 13,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    });
    assert.equal(uHex.stats.mdef, 84);
    assert.equal(eHex.stats.mdef, 82);
    assert.ok(uHex.stats.mdef > eHex.stats.mdef);
  }

  const dominance = E.verifyArmorCrossoverInequalities(90);
  assert.equal(dominance.passed, true);
  assert.deepEqual(dominance.violations, []);
});

test('Stage 1 drop distribution matches design rates across ranks without pity or depth dependence', () => {
  const trials = 100000;
  const countsNormal: Record<string, number> = { COMMON: 0, MAGIC: 0, RARE: 0, EPIC: 0, FLOOR_UNIQUE: 0 };
  const countsBoss: Record<string, number> = { COMMON: 0, MAGIC: 0, RARE: 0, EPIC: 0, FLOOR_UNIQUE: 0 };
  const initialLottery = { unlockedDepth: 0, cachedBaseUniqueRate: 0, uniquePityPoints: 20000 };

  for (let i = 0; i < trials; i++) {
    const resNormal = E.rollBattleDrop({
      worldId: 'DIST_W',
      encounterId: `N_${i}`,
      depth: 1,
      rank: 'NORMAL',
      rngState: (i + 1) * 2654435761 >>> 0,
      lottery: initialLottery,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    });
    countsNormal[resNormal.item.rarity]++;
    // Lottery state must never be mutated or trigger pity
    assert.deepEqual(resNormal.nextLottery, initialLottery);

    if (i < 20000) {
      const resBoss = E.rollBattleDrop({
        worldId: 'DIST_W',
        encounterId: `B_${i}`,
        depth: 10,
        rank: 'FLOOR_BOSS',
        rngState: (i + 1) * 2654435761 >>> 0,
        lottery: initialLottery,
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
      });
      countsBoss[resBoss.item.rarity]++;
      // Exact same PRNG state must yield identical rarity regardless of rank or depth
      assert.equal(resBoss.item.rarity, resNormal.item.rarity);
    }
  }

  const rate = (k: string) => countsNormal[k] / trials;
  // Expected: COMMON ~93.7%, MAGIC ~5.0%, RARE ~1.0%, EPIC ~0.3%, FLOOR_UNIQUE ~0.005% (expected 5 in 100k)
  assert.ok(Math.abs(rate('COMMON') - 0.937) < 0.005, `COMMON rate ${rate('COMMON')} out of tolerance`);
  assert.ok(Math.abs(rate('MAGIC') - 0.05) < 0.003, `MAGIC rate ${rate('MAGIC')} out of tolerance`);
  assert.ok(Math.abs(rate('RARE') - 0.01) < 0.002, `RARE rate ${rate('RARE')} out of tolerance`);
  assert.ok(Math.abs(rate('EPIC') - 0.003) < 0.001, `EPIC rate ${rate('EPIC')} out of tolerance`);
  assert.ok(countsNormal.FLOOR_UNIQUE >= 1 && countsNormal.FLOOR_UNIQUE <= 20, `FLOOR_UNIQUE count ${countsNormal.FLOOR_UNIQUE} out of tolerance`);
});

test('Stage 1 signature passives attach to RARE+, apply once without stacking, respect caps and undead inheritance', () => {
  // Attachment check across rarities
  for (const rarity of ['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE'] as const) {
    const item = E.buildItem({
      id: `P_${rarity}`, slot: 'WEAPON', archetype: 'GALE', rarity, depth: 1, plusLevel: 0,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    });
    if (rarity === 'COMMON' || rarity === 'MAGIC') {
      assert.equal(item.signaturePassive, null);
    } else {
      assert.equal(item.signaturePassive, 'GALE_CHAIN');
    }
  }

  const growth = { hero: { level: 10, xp: 0 }, necromancy: { level: 10, xp: 0 } };
  const makeSet = (overrides: Partial<Record<typeof NECROMANCE_EQUIPMENT_SLOTS[number], { archetype: typeof NECROMANCE_EQUIPMENT_ARCHETYPES[number]; rarity: 'COMMON' | 'RARE' | 'EPIC' }>>) =>
    NECROMANCE_EQUIPMENT_SLOTS.map(slot => {
      const cfg = overrides[slot] ?? { archetype: 'BASTION' as const, rarity: 'COMMON' as const };
      return E.buildItem({
        id: `S_${slot}_${cfg.archetype}_${cfg.rarity}`,
        slot,
        archetype: cfg.archetype,
        rarity: cfg.rarity,
        depth: 30,
        plusLevel: 0,
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
      });
    });

  // Helper to compare Stage 1 (passives active) vs legacy (passives inactive) on the exact same items
  const cases = [
    { name: 'TECTONIC_CRUSH', arch: 'EXECUTIONER' as const, check: (withP: ReturnType<typeof E.heroStats18>, noP: ReturnType<typeof E.heroStats18>) => assert.equal(withP.dex, noP.dex + Math.floor(noP.dex * 1000 / 10000)) },
    { name: 'SOUL_AEGIS', arch: 'AEGIS' as const, check: (withP: ReturnType<typeof E.heroStats18>, noP: ReturnType<typeof E.heroStats18>) => assert.equal(withP.guardBps, noP.guardBps + 500) },
    { name: 'ABYSS_WARD', arch: 'WARDEN' as const, check: (withP: ReturnType<typeof E.heroStats18>, noP: ReturnType<typeof E.heroStats18>) => {
      assert.equal(withP.ailmentResBps, Math.min(8000, noP.ailmentResBps + 500));
      assert.equal(withP.heavyResBps, Math.min(6000, noP.heavyResBps + 500));
    } },
    { name: 'COUNTER_BREAKER', arch: 'ASSASSIN' as const, check: (withP: ReturnType<typeof E.heroStats18>, noP: ReturnType<typeof E.heroStats18>) => {
      assert.equal(withP.spRegen, noP.spRegen + Math.floor(noP.spRegen * 1500 / 10000));
      assert.ok(withP.spRegen > noP.spRegen);
    } },
    { name: 'GALE_CHAIN', arch: 'GALE' as const, check: (withP: ReturnType<typeof E.heroStats18>, noP: ReturnType<typeof E.heroStats18>) => assert.equal(withP.agi, noP.agi + Math.floor(noP.agi * 1000 / 10000)) },
  ];

  for (const c of cases) {
    // 1 piece vs 2 pieces with identical passive: bonus must be applied ONCE in both cases
    const onePiece = makeSet({ WEAPON: { archetype: c.arch, rarity: 'RARE' } });
    const twoPieces = makeSet({
      WEAPON: { archetype: c.arch, rarity: 'RARE' },
      BODY: { archetype: c.arch, rarity: 'RARE' },
    });
    const oneStage1 = E.heroStats18(growth, onePiece, undefined, undefined, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
    const oneLegacy = E.heroStats18(growth, onePiece);
    c.check(oneStage1, oneLegacy);

    const twoStage1 = E.heroStats18(growth, twoPieces, undefined, undefined, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
    const twoLegacy = E.heroStats18(growth, twoPieces);
    // Exact same single-application formula even with 2 identical passives!
    c.check(twoStage1, twoLegacy);
  }

  // Depth 1 standard loadout (spRegen = 9) gets +1 from COUNTER_BREAKER (+15% = 1500 bps -> floor(9 * 0.15) = 1)
  const depth1CounterSet = NECROMANCE_EQUIPMENT_SLOTS.map(slot => E.buildItem({
    id: `D1_CB_${slot}`,
    slot,
    archetype: slot === 'WEAPON' ? 'ASSASSIN' : 'BASTION',
    rarity: slot === 'WEAPON' ? 'RARE' : 'COMMON',
    depth: 1,
    plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  }));
  const d1Growth = { hero: { level: 1, xp: 0 }, necromancy: { level: 1, xp: 0 } };
  const d1NoPassive = E.heroStats18(d1Growth, depth1CounterSet);
  const d1WithPassive = E.heroStats18(d1Growth, depth1CounterSet, undefined, undefined, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
  assert.equal(d1NoPassive.spRegen, 9);
  assert.equal(d1WithPassive.spRegen, 10);

  // Undead inherits hero post-passive resistances (ABYSS_WARD)
  const wardSet = makeSet({ HEAD: { archetype: 'WARDEN', rarity: 'RARE' } });
  const heroWard = E.heroStats18(growth, wardSet, undefined, undefined, NECROMANCE_EQUIPMENT_STAGE1_VERSION);
  const heroNoWard = E.heroStats18(growth, wardSet);
  const undeadWard = E.undeadStats18('NRS_WOLF', 10, 10, heroWard);
  const undeadNoWard = E.undeadStats18('NRS_WOLF', 10, 10, heroNoWard);
  assert.equal(undeadWard.stats18.ailmentResBps, Math.floor(heroWard.ailmentResBps / 2));
  assert.equal(undeadWard.stats18.heavyResBps, heroWard.heavyResBps);
  assert.ok(undeadWard.stats18.ailmentResBps > undeadNoWard.stats18.ailmentResBps);
  assert.ok(undeadWard.stats18.heavyResBps > undeadNoWard.stats18.heavyResBps);
});

test('Stage 2 shopPrice scales with CardinalFloorScaler.getBaseCol and balance shopPriceMultBps', () => {
  assert.equal(openingBalanceEquipmentStage2Definition.equipment.shopPriceMultBps, 10000);
  assert.equal(E.shopPrice(1), 140);
  for (const depth of [1, 5, 10, 25, 50, 100]) {
    const expected = Math.floor(S.getBaseCol(depth) * openingBalanceEquipmentStage2Definition.equipment.shopPriceMultBps / 10000);
    assert.equal(E.shopPrice(depth), expected, `depth ${depth} shopPrice`);
  }
  assert.equal(E.snapshotForVersion(NECROMANCE_EQUIPMENT_STAGE2_VERSION).version, NECROMANCE_EQUIPMENT_RULES_STAGE2_VERSION);
  assert.equal(E.snapshotForVersion(NECROMANCE_EQUIPMENT_STAGE1_VERSION).version, NECROMANCE_EQUIPMENT_RULES_STAGE1_VERSION);
  assert.equal(E.snapshotForVersion(NECROMANCE_EQUIPMENT_VERSION).version, NECROMANCE_EQUIPMENT_VERSION);
  // Stage 2 buildItem produces identical COMMON SHOP +0 stats as Stage 1 unified calculation.
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    for (const archetype of NECROMANCE_EQUIPMENT_ARCHETYPES) {
      const s2 = E.buildItem({
        id: `S2_${slot}_${archetype}`,
        slot,
        archetype,
        rarity: 'COMMON',
        depth: 1,
        plusLevel: 0,
        equipmentClass: 'SHOP',
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
      });
      const s1 = E.buildItem({
        id: `S2_${slot}_${archetype}`,
        slot,
        archetype,
        rarity: 'COMMON',
        depth: 1,
        plusLevel: 0,
        equipmentClass: 'SHOP',
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
      });
      assert.deepEqual(s2, s1);
      assert.equal(s2.signaturePassive, null);
      assert.equal(s2.equipmentClass, 'SHOP');
    }
  }
});


test('the foundry adds one equipment upgrade from area 05 onward', () => {
  const spec = { archetype: 'BASTION', rarity: 'COMMON' } as const;
  const version = 'NB-EQUIPMENT-1.21.0';
  const baseMax = E.maxPlusFor(spec, version);
  for (let order = 1; order <= 7; order++) {
    const areaId = `UNCOOLING_FOUNDRY_AREA_0${order}`;
    const bonus = order < 5 ? 0 : 1;
    assert.equal(E.areaMaxPlusBonus(areaId), bonus);
    assert.equal(E.maxPlusFor(spec, version, areaId), baseMax + bonus);
  }
  assert.equal(E.maxPlusFor(spec, version, 'RTR_TRIUMPHAL_GATE'), baseMax);
  assert.equal(E.areaMaxPlusBonus('EXECUTION_HALL'),
    openingBalanceEquipmentStage1Definition.equipment.stage1.areaMaxPlusBonus.EXECUTION_HALL);
});
