import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_STAT_KEYS_18,
  NecromanceEquipmentRules,
  getRegisteredDepth,
} from '../../packages/cardinal-engine/dist/index.js';
import {
  BOSS_ROLES,
  buildDepth3TemplatePlan,
  buildEquipmentLoadoutForEstimator,
  calibrateBossEstimatorFromDepth2,
  estimateBossStats,
  estimateDepthPlan,
  resolveTargetWinRateBand,
  standardBossJobState,
} from '../lib/boss-stat-estimator.mjs';
import { runCli } from '../estimate-necromance-boss.mjs';

function baseSpec(overrides = {}) {
  return {
    id: 'TEST_BOSS',
    depth: 3,
    role: 'normal',
    areaOrder: 2,
    party: {
      recommendedLevel: 60,
      undeadSpecies: ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR'],
      equipment: {
        depth: 3,
        rarity: 'COMMON',
        archetype: 'BASTION',
        equipmentClass: 'SHOP',
        maxPlusBonus: 6,
        baseScaleBps: 15625,
      },
      arrival: {
        heroHpRatio: 1,
        heroSpRatio: 1,
      },
      ...overrides.party,
    },
    boss: {
      speciesId: 'NRS_ARMOR',
      rank: 'ELITE',
      hasPressure: false,
      ...overrides.boss,
    },
    ...overrides,
    // Keep nested merges intact if caller passed partial party/boss
    ...(overrides.party
      ? {
          party: {
            recommendedLevel: 60,
            undeadSpecies: ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR'],
            equipment: {
              depth: 3,
              rarity: 'COMMON',
              archetype: 'BASTION',
              equipmentClass: 'SHOP',
              maxPlusBonus: 6,
              baseScaleBps: 15625,
              ...(overrides.party.equipment ?? {}),
            },
            arrival: {
              heroHpRatio: 1,
              heroSpRatio: 1,
              ...(overrides.party.arrival ?? {}),
            },
            ...overrides.party,
            ...(overrides.party.equipment
              ? {
                  equipment: {
                    depth: 3,
                    rarity: 'COMMON',
                    archetype: 'BASTION',
                    equipmentClass: 'SHOP',
                    maxPlusBonus: 6,
                    baseScaleBps: 15625,
                    ...overrides.party.equipment,
                  },
                }
              : {}),
            ...(overrides.party.arrival
              ? {
                  arrival: {
                    heroHpRatio: 1,
                    heroSpRatio: 1,
                    ...overrides.party.arrival,
                  },
                }
              : {}),
          },
        }
      : {}),
  };
}

test('unregistered plus scaling matches canonical NecromanceEquipmentRules.buildItem exactly on Depth 2', () => {
  const version = NECROMANCE_LATEST_EXECUTION_VERSION;
  const areaId = 'BOTTOM_COURT_AREA_07';
  const maxPlusBonus = NecromanceEquipmentRules.areaMaxPlusBonus(areaId);

  for (const archetype of NECROMANCE_EQUIPMENT_ARCHETYPES) {
    const plusLevel = NecromanceEquipmentRules.maxPlusFor({ archetype, rarity: 'COMMON' }, version, areaId);
    const canonicalItems = NECROMANCE_EQUIPMENT_SLOTS.map(slot =>
      NecromanceEquipmentRules.buildItem({
        id: `canon_${slot}`,
        slot,
        archetype,
        rarity: 'COMMON',
        depth: 2,
        plusLevel,
        equipmentClass: 'SHOP',
        rulesetVersion: version,
        areaId,
      }),
    );
    const scaled = buildEquipmentLoadoutForEstimator({
      depth: 2,
      archetype,
      rarity: 'COMMON',
      equipmentClass: 'SHOP',
      maxPlusBonus,
      rulesetVersion: version,
    });
    assert.equal(scaled.plusLevel, plusLevel);
    for (let i = 0; i < NECROMANCE_EQUIPMENT_SLOTS.length; i++) {
      for (const key of NECROMANCE_STAT_KEYS_18) {
        assert.equal(
          scaled.items[i].stats[key],
          canonicalItems[i].stats[key],
          `Mismatch on ${archetype} ${NECROMANCE_EQUIPMENT_SLOTS[i]}.${key}`,
        );
      }
    }
  }
});

test('target win-rate bands follow entry (40-75%), normal (65-75%), and depth (25-35%) rules', () => {
  const entry = resolveTargetWinRateBand('normal', 1);
  assert.equal(entry.min, 0.40);
  assert.equal(entry.max, 0.75);

  const area02 = resolveTargetWinRateBand('normal', 2);
  assert.equal(area02.min, 0.65);
  assert.equal(area02.max, 0.75);

  const mid = resolveTargetWinRateBand('mid', 4);
  assert.equal(mid.min, 0.65);
  assert.equal(mid.max, 0.75);

  const region = resolveTargetWinRateBand('region', 7);
  assert.equal(region.min, 0.65);
  assert.equal(region.max, 0.75);

  const depth = resolveTargetWinRateBand('depth', 7);
  assert.equal(depth.min, 0.25);
  assert.equal(depth.max, 0.35);
});

test('monotonicity: stronger equipment enhancement, rarity, and base scale increase ATK and HP while capping weapon spread', () => {
  // Plus bonus monotonicity
  const byBonus = [0, 3, 6, 10].map(maxPlusBonus =>
    estimateBossStats(baseSpec({ party: { equipment: { maxPlusBonus } } })),
  );
  for (let i = 1; i < byBonus.length; i++) {
    assert.ok(byBonus[i].estimated.atk > byBonus[i - 1].estimated.atk, 'ATK should increase with plus bonus');
    assert.ok(byBonus[i].estimated.maxHp > byBonus[i - 1].estimated.maxHp, 'HP should increase with plus bonus');
    assert.ok(byBonus[i].diagnostics.defense.achievedRatio <= 2.02, 'Weapon spread should remain capped');
  }

  // Rarity monotonicity
  const byRarity = ['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE'].map(rarity =>
    estimateBossStats(baseSpec({ party: { equipment: { rarity } } })),
  );
  for (let i = 1; i < byRarity.length; i++) {
    assert.ok(byRarity[i].estimated.atk > byRarity[i - 1].estimated.atk, 'ATK should increase with rarity');
    assert.ok(byRarity[i].estimated.maxHp > byRarity[i - 1].estimated.maxHp, 'HP should increase with rarity');
    assert.ok(byRarity[i].diagnostics.defense.achievedRatio <= 2.02, 'Weapon spread should remain capped');
  }

  // Base scale monotonicity
  const byScale = [10000, 12500, 15625, 18000].map(baseScaleBps =>
    estimateBossStats(baseSpec({ party: { equipment: { baseScaleBps } } })),
  );
  for (let i = 1; i < byScale.length; i++) {
    assert.ok(byScale[i].estimated.atk > byScale[i - 1].estimated.atk, 'ATK should increase with equipment baseScaleBps');
    assert.ok(byScale[i].estimated.maxHp > byScale[i - 1].estimated.maxHp, 'HP should increase with equipment baseScaleBps');
    assert.ok(byScale[i].diagnostics.defense.achievedRatio <= 2.02, 'Weapon spread should remain capped');
  }
});

test('monotonicity: higher recommended level, more undead, higher arrival HP/SP, and pressure behave coherently', () => {
  const byLevel = [35, 50, 60, 70, 78].map(recommendedLevel =>
    estimateBossStats(baseSpec({ party: { recommendedLevel } })),
  );
  for (let i = 1; i < byLevel.length; i++) {
    assert.ok(byLevel[i].estimated.def > byLevel[i - 1].estimated.def, 'DEF should increase with level');
    assert.ok(byLevel[i].estimated.atk > byLevel[i - 1].estimated.atk, 'ATK should increase with level');
    assert.ok(byLevel[i].estimated.maxHp > byLevel[i - 1].estimated.maxHp, 'HP should increase with level');
  }

  const byUndeadCount = [
    [],
    ['NRS_WOLF'],
    ['NRS_WOLF', 'NRS_SKELETON'],
    ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR'],
  ].map(undeadSpecies => estimateBossStats(baseSpec({ party: { undeadSpecies } })));
  for (let i = 1; i < byUndeadCount.length; i++) {
    assert.equal(byUndeadCount[i].estimated.def, byUndeadCount[i - 1].estimated.def, 'DEF depends on hero weapon spread');
    assert.equal(byUndeadCount[i].estimated.atk, byUndeadCount[i - 1].estimated.atk, 'ATK depends on hero durability');
    assert.ok(byUndeadCount[i].estimated.maxHp > byUndeadCount[i - 1].estimated.maxHp, 'HP increases with undead count');
  }

  const byArrivalHp = [0.6, 0.8, 1.0].map(heroHpRatio =>
    estimateBossStats(baseSpec({ party: { arrival: { heroHpRatio } } })),
  );
  for (let i = 1; i < byArrivalHp.length; i++) {
    assert.ok(byArrivalHp[i].estimated.atk > byArrivalHp[i - 1].estimated.atk, 'ATK increases with arrival hero HP');
  }

  const byArrivalSp = [0.0, 0.5, 1.0].map(heroSpRatio =>
    estimateBossStats(baseSpec({ party: { arrival: { heroSpRatio } } })),
  );
  for (let i = 1; i < byArrivalSp.length; i++) {
    assert.ok(byArrivalSp[i].estimated.maxHp > byArrivalSp[i - 1].estimated.maxHp, 'HP increases with arrival hero SP');
  }

  const noPressure = estimateBossStats(baseSpec({ boss: { hasPressure: false } }));
  const withPressure = estimateBossStats(baseSpec({ boss: { hasPressure: true } }));
  assert.ok(withPressure.estimated.atk < noPressure.estimated.atk, 'Pressure reduces raw boss ATK for same heavy target');
  assert.ok(
    Math.abs(
      withPressure.diagnostics.attack.predictedHeavyDamageWithPressureRatio -
      noPressure.diagnostics.attack.predictedHeavyDamageWithPressureRatio,
    ) < 0.01,
    'Pressure-adjusted heavy damage fraction should match non-pressure target',
  );
});

test('formula invariants: DEF caps weapon spread, ATK matches target damage ratio, HP = dmg/act * targetActions', () => {
  const est = estimateBossStats(baseSpec({
    tuningOverrides: {
      maxWeaponSpreadRatio: 1.85,
      heavyDamageFrac: 0.80,
      normalDamageFrac: 0.55,
      attackMatchMode: 'heavy',
      targetActions: 85,
    },
  }));
  assert.ok(est.diagnostics.defense.achievedRatio <= 1.85 + 0.02);
  assert.ok(est.diagnostics.defense.spread.minSkillDamage > 1);
  assert.ok(Math.abs(est.diagnostics.attack.predictedHeavyDamageWithPressureRatio - 0.80) < 0.01);
  assert.equal(
    est.estimated.maxHp,
    Math.round(est.diagnostics.offense.effectiveDamagePerAction * 85),
  );
  assert.ok(est.suggestedBps.bossHpBps > 0);
  assert.ok(est.suggestedBps.bossAttackBps > 0);
  assert.ok(est.suggestedBps.bossDefBps > 0);

  const normalMode = estimateBossStats(baseSpec({
    tuningOverrides: { normalDamageFrac: 0.50, attackMatchMode: 'normal' },
  }));
  assert.ok(Math.abs(normalMode.diagnostics.attack.predictedNormalDamageRatio - 0.50) < 0.01);
});

test('Depth 2 calibration keeps holdout bosses separate and stays within acceptable error bounds', () => {
  const report = calibrateBossEstimatorFromDepth2();
  assert.equal(report.totalDepth2Bosses, 29);
  assert.equal(report.trainCount, 22);
  assert.equal(report.holdoutCount, 7);
  assert.deepEqual(report.holdoutRegionIds, ['NR_BOTTOM_COURT']);

  for (const role of BOSS_ROLES) {
    const c = report.coefficients[role];
    assert.ok(c.sampleCount >= 1, `Role ${role} must have >= 1 training sample`);
    assert.ok(c.weaponSpreadRatio > 1.2 && c.weaponSpreadRatio < 2.0);
    assert.ok(c.heavyDamageFrac > 0.3 && c.heavyDamageFrac < 2.0);
    assert.ok(c.targetActions > 60 && c.targetActions < 120);
  }

  // Verify HP formula precision given actual DEF on unseen R4 bosses
  assert.ok(report.holdoutSummary.hpAtActualDefMaePct < 5.0, `Expected HP@actDEF MAE < 5%, got ${report.holdoutSummary.hpAtActualDefMaePct}`);
  assert.ok(report.holdoutSummary.maxAbsPct.hpAtActualDef < 5.0);

  // End-to-end holdout errors (without overfitting normal area-order or wolf species)
  assert.ok(report.holdoutSummary.hpMaePct < 15.0, `Expected HP MAE < 15%, got ${report.holdoutSummary.hpMaePct}`);
  assert.ok(report.holdoutSummary.defMaePct < 26.0, `Expected DEF MAE < 26%, got ${report.holdoutSummary.defMaePct}`);
  assert.ok(report.holdoutSummary.atkMaePct < 25.0, `Expected ATK MAE < 25%, got ${report.holdoutSummary.atkMaePct}`);

  // Mid and region holdout bosses
  assert.ok(report.holdoutByRole.mid.defMaePct < 25.0);
  assert.ok(report.holdoutByRole.mid.atkMaePct < 15.0);
  assert.ok(report.holdoutByRole.mid.hpMaePct < 10.0);
  assert.ok(report.holdoutByRole.region.defMaePct < 20.0);
  assert.ok(report.holdoutByRole.region.atkMaePct < 20.0);
  assert.ok(report.holdoutByRole.region.hpMaePct < 15.0);
});

test('Depth 3 template plan (Lv.57->78, 4 regions x 7 areas + depth boss) estimates cleanly alongside the staged Depth 3', () => {
  assert.equal(getRegisteredDepth(3).growth.levelCap, 78);

  const plan = buildDepth3TemplatePlan();
  assert.equal(plan.depth, 3);
  assert.equal(plan.regions.length, 4);
  for (const region of plan.regions) {
    assert.equal(region.areas.length, 7);
  }

  const estimated = estimateDepthPlan(plan);
  assert.equal(estimated.bossCount, 29);
  assert.equal(estimated.regionCount, 4);

  // Verify entry bands, normal bands, depth band, spread caps, and bps outputs
  const entries = estimated.results.filter(r => r.role === 'normal' && r.areaOrder === 1);
  assert.equal(entries.length, 4);
  for (const r of entries) {
    assert.equal(r.targetWinRateBand.min, 0.30);
    assert.equal(r.targetWinRateBand.max, 0.40);
  }

  const depthBoss = estimated.results.find(r => r.role === 'depth');
  assert.ok(depthBoss);
  assert.equal(depthBoss.partySummary.recommendedLevel, 78);
  assert.equal(depthBoss.targetWinRateBand.min, 0.10);
  assert.equal(depthBoss.targetWinRateBand.max, 0.25);

  for (const r of estimated.results) {
    assert.ok(r.estimated.def > 0);
    assert.ok(r.estimated.atk > 0);
    assert.ok(r.estimated.maxHp > 0);
    assert.ok(r.diagnostics.defense.achievedRatio <= 2.02);
    assert.ok(r.suggestedBps.bossHpBps > 0);
    assert.ok(r.suggestedBps.bossAttackBps > 0);
    assert.ok(r.suggestedBps.bossDefBps > 0);
  }

  // Same-role progression across R1 -> R4 should be strictly increasing
  const mids = estimated.results.filter(r => r.role === 'mid');
  assert.equal(mids.length, 4);
  for (let i = 1; i < mids.length; i++) {
    assert.ok(mids[i].estimated.def > mids[i - 1].estimated.def);
    assert.ok(mids[i].estimated.atk > mids[i - 1].estimated.atk);
    assert.ok(mids[i].estimated.maxHp > mids[i - 1].estimated.maxHp);
  }
});

test('invalid inputs throw descriptive errors and stop', () => {
  assert.throws(() => estimateBossStats(null), /JSON object/);
  assert.throws(() => estimateBossStats(baseSpec({ depth: 0 })), /spec\.depth/);
  assert.throws(() => estimateBossStats(baseSpec({ depth: 101 })), /spec\.depth/);
  assert.throws(() => estimateBossStats(baseSpec({ depth: 2.5 })), /spec\.depth/);
  assert.throws(() => estimateBossStats(baseSpec({ role: 'unknown' })), /Invalid spec\.role/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { recommendedLevel: 0 } })), /recommendedLevel/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { recommendedLevel: '60' } })), /recommendedLevel/);
  assert.throws(
    () => estimateBossStats(baseSpec({ party: { undeadSpecies: ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR', 'NRS_SHELL'] } })),
    /0 to 3/,
  );
  assert.throws(() => estimateBossStats(baseSpec({ party: { undeadSpecies: ['NRS_FAKE'] } })), /UNKNOWN_SPECIES|eligible|species/i);
  assert.throws(() => estimateBossStats(baseSpec({ party: { equipment: { rarity: 'MYTHIC' } } })), /rarity/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { equipment: { archetype: 'NINJA' } } })), /archetype/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { equipment: { compareArchetypes: ['BASTION'] } } })), /at least 2/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { equipment: { compareArchetypes: ['BASTION', 'BASTION'] } } })), /duplicate/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { arrival: { heroHpRatio: 0 } } })), /heroHpRatio/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { arrival: { heroHpRatio: 1.5 } } })), /heroHpRatio/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { arrival: { heroSpRatio: -0.1 } } })), /heroSpRatio/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { skill: { heroSkillId: 'NRA_HERO_GUARD' } } })), /DAMAGE/);
  assert.throws(() => estimateBossStats(baseSpec({ party: { linkAllocation: { hpPoints: 9999, atkPoints: 0, defPoints: 0 } } })), /exceed|integer/i);
  assert.throws(() => estimateBossStats(baseSpec({ boss: { rank: 'GOD' } })), /rank/);
  assert.throws(() => estimateDepthPlan({ depth: 3, regions: [] }), /non-empty/);
  assert.throws(
    () =>
      estimateDepthPlan({
        depth: 3,
        regions: [
          {
            regionId: 'R1',
            areas: [
              { id: 'DUP', areaOrder: 1, recommendedLevel: 58 },
              { id: 'DUP', areaOrder: 2, recommendedLevel: 59 },
            ],
          },
        ],
      }),
    /Duplicate boss id/,
  );
});

test('CLI supports --calibrate, --depth3-sample, JSON spec/plan files, --output, and rejects conflicting modes', () => {
  const cal = runCli(['--calibrate', '--json']);
  assert.equal(cal.exitCode, 0);
  const calJson = JSON.parse(cal.text);
  assert.equal(calJson.totalDepth2Bosses, 29);

  const samplePlanRes = runCli(['--depth3-sample', '--emit-plan']);
  assert.equal(samplePlanRes.exitCode, 0);
  const samplePlan = JSON.parse(samplePlanRes.text);
  assert.equal(samplePlan.depth, 3);

  const tmp = mkdtempSync(join(tmpdir(), 'nb-boss-est-'));
  try {
    const planPath = join(tmp, 'depth3-plan.json');
    const outPath = join(tmp, 'depth3-out.json');
    writeFileSync(planPath, JSON.stringify(samplePlan, null, 2), 'utf8');
    const fileRes = runCli([planPath, '--json', '--output', outPath]);
    assert.equal(fileRes.exitCode, 0);
    const parsedOut = JSON.parse(readFileSync(outPath, 'utf8'));
    assert.equal(parsedOut.bossCount, 29);

    const singlePath = join(tmp, 'single.json');
    writeFileSync(singlePath, JSON.stringify(baseSpec(), null, 2), 'utf8');
    const singleRes = runCli([singlePath, '--json']);
    assert.equal(singleRes.exitCode, 0);
    assert.equal(JSON.parse(singleRes.text).id, 'TEST_BOSS');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  assert.throws(() => runCli(['--calibrate', '--depth3-sample']), /Specify only one/);
  assert.throws(() => runCli(['--unknown-flag']), /Unknown option/);
});

test('Depth 5 uses legal starting mastery and separate skill win bands', () => {
  const knight = standardBossJobState('RIFT_KNIGHT', 1);
  assert.equal(knight.gate, 3);
  assert.deepEqual(knight.points, { BREAKER_KNIGHT: 68, RIFT_KNIGHT: 0 });
  assert.deepEqual(standardBossJobState('OATH_HERO', 5).points,
    { BREAKER_KNIGHT: 44, SOUL_MARSHAL: 44, OATH_HERO: 80 });
  for (const role of ['normal', 'mid', 'region', 'depth']) {
    const { min, max } = resolveTargetWinRateBand(role, 7, 5);
    assert.deepEqual([min, max], role === 'depth' ? [0.08, 0.15] : [0.30, 0.40]);
  }
});

test('Depth 5 #494 correction reproduces the edition and preserves other encounters', async () => {
  const { openingBalanceForRegionEdition, necromanceBossBreakThreshold } = await import('@necromance/cardinal-engine');
  const { extractStandardBossDataset } = await import('../lib/boss-stat-estimator.mjs');
  const { estimateDepth5Revision, sourceVersion } = await import('../lib/depth5-boss-calibration.mjs');
  const before = openingBalanceForRegionEdition(sourceVersion);
  const after = openingBalanceForRegionEdition('NB-SUPPLY-CONTACT-1.89.0');
  const rows = extractStandardBossDataset(5, sourceVersion);
  assert.equal(rows.length, 29);
  const changes = estimateDepth5Revision();
  assert.deepEqual(JSON.parse(runCli(['--depth5-revision']).text), { sourceVersion, bossBalance: changes });
  assert.equal(Object.keys(changes).length, 27);
  assert.equal(changes.ENC_OBLIVION_RIDGE_AREA_07_BOSS, undefined);
  assert.equal(changes.ENC_WB_DEPTH_5_GATEKEEPER, undefined);
  for (const field of ['bossHpBps', 'bossAttackBps', 'bossDefBps']) {
    const expected = { ...before[field] };
    for (const [id, values] of Object.entries(changes)) {
      assert.ok(rows.some(row => row.encounterId === id));
      if (values[field] !== undefined) expected[id] = values[field];
    }
    assert.deepEqual(after[field], expected);
  }
  assert.deepEqual(after.bossBreakF, before.bossBreakF);
  const gate = rows.at(-1);
  assert.equal(gate.party.heroStats.matk, 1879);
  assert.equal(gate.party.equipment.plusLevel, 23);
  assert.equal(rows[0].recommendedLevel, 101);
  assert.equal(rows[6].recommendedLevel, 105);
  const estimate = estimateBossStats({
    rulesetVersion: sourceVersion, depth: 5, id: gate.encounterId, role: 'depth',
    party: { recommendedLevel: 120, equipment: { depth: 5, maxPlusBonus: 18 } },
    boss: { speciesId: gate.speciesId },
  });
  assert.equal(estimate.diagnostics.breakThreshold, necromanceBossBreakThreshold(estimate.estimated.maxHp, 673));
});

test('Depth 5 #495 reproduces only the 24 out-of-band HP changes and keeps the full parent balance', async () => {
  const { openingBalanceForRegionEdition } = await import('@necromance/cardinal-engine');
  const { sourceVersion, bossBalance } = JSON.parse(runCli(['--depth5-measured']).text);
  assert.equal(sourceVersion, 'NB-SUPPLY-CONTACT-1.89.0');
  const before = openingBalanceForRegionEdition(sourceVersion);
  const after = openingBalanceForRegionEdition('NB-SUPPLY-CONTACT-1.90.0');
  const { result, referenceCtb } = JSON.parse(readFileSync(new URL('../lib/depth5-measure-495.json', import.meta.url)));
  assert.equal(referenceCtb, 117);
  assert.equal(Object.keys(result).length, 29);
  assert.equal(Object.keys(bossBalance).length, 24);
  const hp = { ...before.bossHpBps };
  for (const [id, { n, wins }] of Object.entries(result)) {
    const rate = wins / n;
    if (id === 'ENC_WB_DEPTH_5_GATEKEEPER' || (rate >= 0.3 && rate <= 0.4)) {
      assert.equal(bossBalance[id], undefined);
    } else {
      hp[id] = bossBalance[id].bossHpBps;
      assert.equal(Math.sign(hp[id] - before.bossHpBps[id]), Math.sign(rate - 0.35), id);
    }
  }
  assert.deepEqual(after, { ...before, version: 'NB-OPENING-BALANCE-1.57.0', bossHpBps: hp });
  assert.throws(() => runCli(['--depth5-measured', '--depth5-revision']), /Specify only one/);
});

test('Depth 5 #496 changes only the twelve out-of-band HP multipliers', async () => {
  const { openingBalanceForRegionEdition } = await import('@necromance/cardinal-engine');
  const { sourceVersion, bossBalance } = JSON.parse(runCli(['--depth5-measured=496']).text);
  assert.equal(sourceVersion, 'NB-SUPPLY-CONTACT-1.90.0');
  const before = openingBalanceForRegionEdition(sourceVersion);
  const after = openingBalanceForRegionEdition('NB-SUPPLY-CONTACT-1.91.0');
  const samples = JSON.parse(readFileSync(new URL('../lib/depth5-measure-496.json', import.meta.url)));
  assert.equal(Object.keys(samples).length, 29);
  assert.equal(Object.keys(bossBalance).length, 12);
  const hp = { ...before.bossHpBps };
  for (const [id, { wins }] of Object.entries(samples)) {
    if (id === 'ENC_WB_DEPTH_5_GATEKEEPER' || (wins >= 29 && wins <= 38)) {
      assert.equal(bossBalance[id], undefined);
    } else {
      hp[id] = bossBalance[id].bossHpBps;
      assert.equal(Math.sign(hp[id] - before.bossHpBps[id]), Math.sign(wins - 34), id);
    }
  }
  assert.equal(samples.ENC_WAILING_BASIN_AREA_04_BOSS.projectedP65, 994294);
  assert.deepEqual(after, { ...before, version: 'NB-OPENING-BALANCE-1.58.0', bossHpBps: hp });
  assert.throws(() => runCli(['--depth5-measured=495', '--depth5-measured=496']), /only one/);
});

test('Depth 5 #497 changes only the three out-of-band HP multipliers', async () => {
  const { openingBalanceForRegionEdition } = await import('@necromance/cardinal-engine');
  const { sourceVersion, bossBalance } = JSON.parse(runCli(['--depth5-measured=497']).text);
  assert.equal(sourceVersion, 'NB-SUPPLY-CONTACT-1.91.0');
  const before = openingBalanceForRegionEdition(sourceVersion);
  const after = openingBalanceForRegionEdition('NB-SUPPLY-CONTACT-1.92.0');
  const samples = JSON.parse(readFileSync(new URL('../lib/depth5-measure-497.json', import.meta.url)));
  assert.equal(Object.keys(samples).length, 29);
  assert.equal(Object.keys(bossBalance).length, 3);
  const hp = { ...before.bossHpBps };
  for (const [id, { wins }] of Object.entries(samples)) {
    if (id === 'ENC_WB_DEPTH_5_GATEKEEPER' || (wins >= 29 && wins <= 38)) {
      assert.equal(bossBalance[id], undefined);
    } else {
      hp[id] = bossBalance[id].bossHpBps;
      assert.equal(Math.sign(hp[id] - before.bossHpBps[id]), Math.sign(wins - 34), id);
    }
  }
  assert.equal(samples.ENC_GHOST_CITY_AREA_03_BOSS.damageP65, 597141);
  assert.equal(samples.ENC_WAILING_BASIN_AREA_04_BOSS.nearMisses1Pct, 17);
  assert.equal(samples.ENC_WAILING_BASIN_AREA_07_BOSS.damageP65, 995916);
  assert.deepEqual(after, { ...before, version: 'NB-OPENING-BALANCE-1.59.0', bossHpBps: hp });
  assert.throws(() => runCli(['--depth5-measured=496', '--depth5-measured=497']), /only one/);
});
