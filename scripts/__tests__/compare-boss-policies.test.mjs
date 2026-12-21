import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
  NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
} from '../../packages/cardinal-engine/dist/index.js';
import { openingBalancePolicy } from '../../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalancePolicies.js';
import { normalizeCondition, SUPPORTED_POLICIES } from '../measure-necromance-boss.mjs';
import { normalizeBatchSpec } from '../lib/measure-boss-batch.mjs';
import { buildConditionReuseKey } from '../lib/measure-boss-reuse.mjs';
import {
  DEFAULT_COMPARISON_POLICIES,
  DEPTH2_PASSIVE_OUTPERFORMED_TARGETS,
  buildDirectStandardBossStart,
  buildGitHubActionsBatchSpec,
  compareFromMeasurementDir,
  formatComparisonMarkdown,
  runFastPolicyComparison,
  summarizeNumericSpread,
} from '../lib/compare-boss-policies.mjs';

test('measure-necromance-boss supports mixed/guard policies and version-gated breakWeakPoint override with strict reuse keys', () => {
  assert.ok(SUPPORTED_POLICIES.includes('mixed'));
  assert.ok(SUPPORTED_POLICIES.includes('guard'));

  const baseCond = normalizeCondition({
    ruleset: NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    seeds: { start: 132, count: 4 },
    policies: ['skill', 'mixed', 'reactive', 'guard'],
    outputDir: 'dist/tmp-wp-base',
  });
  assert.deepEqual(baseCond.tuning.effectiveBreakWeakPoint, { damageBonusBps: 5000 });

  const overrideCond = normalizeCondition({
    ruleset: NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    overrides: { breakWeakPointDamageBonusBps: 8000 },
    seeds: { start: 132, count: 4 },
    policies: ['skill', 'mixed', 'reactive', 'guard'],
    outputDir: 'dist/tmp-wp-8000',
  });
  assert.deepEqual(overrideCond.tuning.effectiveBreakWeakPoint, { damageBonusBps: 8000 });
  assert.notEqual(
    buildConditionReuseKey(baseCond).hash,
    buildConditionReuseKey(overrideCond).hash,
    'different breakWeakPoint overrides must produce distinct reuse keys',
  );

  // Published 1.54.0 must reject breakWeakPointDamageBonusBps overrides
  assert.throws(
    () => normalizeCondition({
      ruleset: 'NB-SUPPLY-CONTACT-1.54.0',
      encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
      route: { mode: 'standard', gears: ['budget-max'] },
      overrides: { breakWeakPointDamageBonusBps: 5000 },
      seeds: { start: 132, count: 2 },
      outputDir: 'dist/tmp-wp-legacy',
    }),
    /breakWeakPointDamageBonusBps/,
  );
});

test('mixed and guard policies choose distinct actions outside and during telegraphs', () => {
  const { save } = buildDirectStandardBossStart(
    'ENC_BOTTOM_COURT_AREA_01_BOSS',
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    132,
  );
  const heroId = save.identity.protagonistId;
  // On turn 0 (no telegraph yet, hero unguarded):
  // - skill attacks with NRA_HERO_BREAK
  // - mixed attacks with NRA_HERO_BREAK (only guards during telegraph)
  // - guard casts guard on hero to maintain defensive stance
  const skillOp = openingBalancePolicy('skill')(save);
  const mixedOp = openingBalancePolicy('mixed')(save);
  const guardOp = openingBalancePolicy('guard')(save);
  assert.equal(skillOp.kind, 'ACT');
  assert.equal(skillOp.abilityId, 'NRA_HERO_BREAK');
  assert.equal(mixedOp.kind, 'ACT');
  assert.equal(mixedOp.abilityId, 'NRA_HERO_BREAK');
  assert.equal(guardOp.kind, 'ACT');
  assert.equal(guardOp.abilityId, 'NRA_BURIAL_GUARD');
  assert.equal(guardOp.targetId, heroId);
});

test('buildGitHubActionsBatchSpec emits valid pinned batch_json for the 4 Depth-2 bosses', () => {
  const batch = buildGitHubActionsBatchSpec({
    ruleset: NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    seedStart: 132,
    trialCount: 96,
    confirmCount: 96,
    stageMode: 'single',
    policies: DEFAULT_COMPARISON_POLICIES,
    weakPointCandidates: [5000, 10000],
  });
  assert.equal(batch.targets.length, 4);
  assert.deepEqual(batch.targets.map(t => t.id), ['ic05', 'bc01', 'bc03', 'bc05']);
  assert.equal(batch.defaults.ruleset, NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION);
  assert.equal(batch.defaults.planVersions.supply, NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION);
  assert.equal(batch.defaults.planVersions.equipment, 'NB-EQUIPMENT-1.48.0');
  assert.deepEqual(batch.defaults.policies, ['skill', 'mixed', 'reactive', 'guard']);

  // Must pass the real measure-boss-batch normalizer without errors
  const normalized = normalizeBatchSpec(batch);
  assert.equal(normalized.targets.length, 4);
  assert.equal(normalized.targets[0].candidates.length, 2);
});

test('runFastPolicyComparison runs same-arrival same-seed comparison and formats clean Japanese report', () => {
  const spread = summarizeNumericSpread([10, 12, 14, 16]);
  assert.equal(spread.median, 13);
  assert.equal(spread.iqr, 3);
  assert.equal(spread.min, 10);
  assert.equal(spread.max, 16);

  const report = runFastPolicyComparison({
    targets: [DEPTH2_PASSIVE_OUTPERFORMED_TARGETS[1]], // bc01
    seeds: [132],
    policies: ['skill', 'mixed', 'guard'],
  });
  assert.equal(report.results.length, 1);
  const entry = report.results[0];
  const pub = entry.byVariant['published-1.54.0'];
  const wp = entry.byVariant['weakpoint-1.55.0'];
  assert.equal(pub.hasBreakWeakPoint, false);
  assert.equal(wp.hasBreakWeakPoint, true);
  assert.equal(pub.summaryByPolicy.skill.totalWeakPointTriggers, 0);
  assert.ok(wp.summaryByPolicy.skill.totalWeakPointTriggers > 0);
  assert.ok(wp.summaryByPolicy.skill.totalWeakPointBonusDamage > 0);
  assert.equal(wp.pairedDeltas.skill_vs_guard.pairedSeeds, 1);

  const md = formatComparisonMarkdown(report);
  assert.match(md, /底の裁判所01/);
  assert.match(md, /勝利ターン数/);
  assert.match(md, /予兆阻止回数/);
  assert.match(md, /同一シード対比較/);
});

test('compareFromMeasurementDir aggregates recorded summary.json and seeds.jsonl outputs', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nb-compare-dir-'));
  try {
    const dir = join(tmp, 'entries/bc01/canonical');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'summary.json'), JSON.stringify({
      version: { rulesetVersion: NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION },
      target: { encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS' },
      route: { gears: ['budget-max'] },
      tuning: { effectiveBreakWeakPoint: { damageBonusBps: 5000 } },
      seeds: { start: 132, end: 133, count: 2 },
      policies: ['skill', 'mixed', 'guard'],
    }));
    const rows = [
      {
        seed: 132,
        byGear: {
          'budget-max': {
            reached: true,
            byPolicy: {
              skill: { outcome: 'VICTORY', ctb: 300, heroTurns: 80, interrupts: 5, telegraphs: 5, telegraphHits: 0, weakPointTriggers: 5, weakPointBonusDamage: 1200 },
              mixed: { outcome: 'VICTORY', ctb: 310, heroTurns: 84, interrupts: 4, telegraphs: 5, telegraphHits: 1, weakPointTriggers: 4, weakPointBonusDamage: 900 },
              guard: { outcome: 'DEFEAT', ctb: 280, heroTurns: 75, interrupts: 2, telegraphs: 5, telegraphHits: 3, weakPointTriggers: 1, weakPointBonusDamage: 200 },
            },
          },
        },
      },
      {
        seed: 133,
        byGear: {
          'budget-max': {
            reached: true,
            byPolicy: {
              skill: { outcome: 'VICTORY', ctb: 290, heroTurns: 76, interrupts: 5, telegraphs: 5, telegraphHits: 0, weakPointTriggers: 5, weakPointBonusDamage: 1300 },
              mixed: { outcome: 'DEFEAT', ctb: 260, heroTurns: 70, interrupts: 3, telegraphs: 5, telegraphHits: 2, weakPointTriggers: 3, weakPointBonusDamage: 600 },
              guard: { outcome: 'DEFEAT', ctb: 250, heroTurns: 68, interrupts: 1, telegraphs: 5, telegraphHits: 4, weakPointTriggers: 0, weakPointBonusDamage: 0 },
            },
          },
        },
      },
    ];
    writeFileSync(join(dir, 'seeds.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');

    const report = compareFromMeasurementDir(tmp);
    assert.equal(report.results.length, 1);
    const variant = Object.values(report.results[0].byVariant)[0];
    assert.equal(variant.summaryByPolicy.skill.winRatePct, '100.0%');
    assert.equal(variant.summaryByPolicy.mixed.winRatePct, '50.0%');
    assert.equal(variant.summaryByPolicy.guard.winRatePct, '0.0%');
    assert.equal(variant.summaryByPolicy.skill.victoryHeroTurns.median, 78);
    assert.equal(variant.summaryByPolicy.skill.victoryHeroTurns.iqr, 2);
    assert.equal(variant.pairedDeltas.skill_vs_mixed.winRateDeltaPct, '50.0pt');
    assert.equal(variant.pairedDeltas.skill_vs_guard.winRateDeltaPct, '100.0pt');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('measure-boss and compare-boss-policies support Depth 3 Break-F edition 1.56.0 with configurable overrides and policy completion', () => {
  const baseCond = normalizeCondition({
    ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    seeds: { start: 132, count: 1 },
    policies: ['skill', 'reactive', 'guard'],
    overrides: {
      breakWeakPointDamageBonusBps: 50000,
      bossActionPattern: ['HEAVY', 'ATTACK'],
      bossDirectAttackPowerBps: 7500,
      frenzyTriggerHeroTurns: 45,
    },
    outputDir: '/tmp/nb-test-break-f',
  });
  assert.equal(baseCond.tuning.effectiveBreakWeakPoint.damageBonusBps, 50000);
  assert.deepEqual(baseCond.tuning.effectiveBossBreakF.actionPattern, ['HEAVY', 'ATTACK']);
  assert.equal(baseCond.tuning.effectiveBossBreakF.directAttackPowerBps, 7500);
  assert.equal(baseCond.tuning.effectiveBossBreakF.frenzy.triggerHeroTurns, 45);

  const alteredCond = normalizeCondition({
    ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    seeds: { start: 132, count: 1 },
    policies: ['skill', 'reactive', 'guard'],
    overrides: {
      breakWeakPointDamageBonusBps: 50000,
      bossActionPattern: ['HEAVY', 'ATTACK', 'ATTACK'],
      bossDirectAttackPowerBps: 7500,
      frenzyTriggerHeroTurns: 45,
    },
    outputDir: '/tmp/nb-test-break-f',
  });
  assert.notEqual(
    buildConditionReuseKey(baseCond).hash,
    buildConditionReuseKey(alteredCond).hash,
    'different Break-F overrides must produce distinct reuse keys',
  );

  // 1.55.0 must strictly reject Break-F overrides
  assert.throws(
    () => normalizeCondition({
      ruleset: NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
      encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
      route: { mode: 'standard', gears: ['budget-max'] },
      seeds: { start: 132, count: 1 },
      policies: ['skill'],
      overrides: { frenzyTriggerHeroTurns: 45 },
      outputDir: '/tmp/nb-test-break-f-reject',
    }),
    /Break-F overrides/,
  );

  // Both skill and reactive policies complete cleanly with direct attacks, frenzy, and +500% weak point
  const report = runFastPolicyComparison({
    targets: [DEPTH2_PASSIVE_OUTPERFORMED_TARGETS[1]], // bc01
    variants: [
      {
        id: 'break-f-1.56.0',
        label: '深度3 F案 1.56.0（直撃+狂暴化+弱点+500%）',
        ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
        bossActionPattern: ['HEAVY', 'ATTACK'],
        bossDirectAttackPowerBps: 7500,
        frenzyTriggerHeroTurns: 25,
      },
    ],
    seeds: [132, 133],
    policies: ['skill', 'reactive'],
  });
  const bf = report.results[0].byVariant['break-f-1.56.0'];
  assert.equal(bf.hasBossBreakF, true);
  assert.equal(bf.breakWeakPointDamageBonusBps, 50000);
  for (const policy of ['skill', 'reactive']) {
    const summary = bf.summaryByPolicy[policy];
    assert.equal(summary.reached, 2);
    assert.equal(summary.errors, 0, `${policy} must complete with zero errors under 1.56.0 Break-F`);
    assert.ok(summary.totalDirectAttacks > 0, `${policy} must encounter direct attacks`);
    assert.ok(summary.frenzyActivations > 0, `${policy} must encounter frenzy activation at turn 25`);
    assert.ok(summary.totalWeakPointTriggers > 0, `${policy} must trigger +500% weak point`);
  }
});

test('measure-boss validates new frenzyStages pressure fields, includes them in reuse keys, and compare-boss-policies runs skill/reactive cleanly', () => {
  const stageBase = [
    {
      directAttackPowerBonusBps: 5000,
      actionPattern: ['ATTACK', 'ATTACK', 'HEAVY'],
      windupReductionCounts: 8,
    },
  ];
  const stageEnhanced = [
    {
      directAttackPowerBonusBps: 5000,
      actionPattern: ['ATTACK', 'ATTACK', 'HEAVY'],
      windupReductionCounts: 8,
      enemyWaitScaleBps: 5000,
      tickDamageBps: 800,
      breakThresholdScaleBps: 15000,
      bindDelayScaleBps: 0,
    },
  ];

  const baseCond = normalizeCondition({
    ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    seeds: { start: 132, count: 1 },
    policies: ['skill', 'reactive'],
    overrides: {
      frenzyTriggerHeroTurns: 25,
      frenzyStages: stageBase,
    },
    outputDir: '/tmp/nb-test-frenzy-pressure-base',
  });
  const enhancedCond = normalizeCondition({
    ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    route: { mode: 'standard', gears: ['budget-max'] },
    seeds: { start: 132, count: 1 },
    policies: ['skill', 'reactive'],
    overrides: {
      frenzyTriggerHeroTurns: 25,
      frenzyStages: stageEnhanced,
    },
    outputDir: '/tmp/nb-test-frenzy-pressure-enh',
  });

  // Unset fields must not be materialized onto stage objects
  assert.equal('enemyWaitScaleBps' in baseCond.tuning.effectiveBossBreakF.frenzy.stages[0], false);
  assert.equal('bindDelayScaleBps' in baseCond.tuning.effectiveBossBreakF.frenzy.stages[0], false);
  // Set fields (including 0 for bindDelayScaleBps) must be preserved accurately
  assert.deepEqual(enhancedCond.tuning.effectiveBossBreakF.frenzy.stages[0], stageEnhanced[0]);

  // Reuse key must distinguish every new frenzy stage field
  assert.notEqual(
    buildConditionReuseKey(baseCond).hash,
    buildConditionReuseKey(enhancedCond).hash,
    'new frenzyStages pressure fields must produce distinct reuse keys',
  );
  for (const [field, altVal] of [
    ['enemyWaitScaleBps', 2500],
    ['tickDamageBps', 1200],
    ['breakThresholdScaleBps', 20000],
    ['bindDelayScaleBps', 5000],
  ]) {
    const tweaked = normalizeCondition({
      ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
      encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
      route: { mode: 'standard', gears: ['budget-max'] },
      seeds: { start: 132, count: 1 },
      policies: ['skill', 'reactive'],
      overrides: {
        frenzyTriggerHeroTurns: 25,
        frenzyStages: [{ ...stageEnhanced[0], [field]: altVal }],
      },
      outputDir: `/tmp/nb-test-frenzy-pressure-${field}`,
    });
    assert.notEqual(
      buildConditionReuseKey(enhancedCond).hash,
      buildConditionReuseKey(tweaked).hash,
      `changing ${field} must change reuse key`,
    );
  }

  // Out-of-range values must be rejected
  for (const [field, badVal] of [
    ['enemyWaitScaleBps', 50],
    ['enemyWaitScaleBps', 10001],
    ['tickDamageBps', -1],
    ['tickDamageBps', 5001],
    ['breakThresholdScaleBps', 9999],
    ['breakThresholdScaleBps', 100001],
    ['bindDelayScaleBps', -1],
    ['bindDelayScaleBps', 10001],
  ]) {
    assert.throws(
      () => normalizeCondition({
        ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
        encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
        route: { mode: 'standard', gears: ['budget-max'] },
        seeds: { start: 132, count: 1 },
        policies: ['skill'],
        overrides: {
          frenzyStages: [{ ...stageBase[0], [field]: badVal }],
        },
        outputDir: '/tmp/nb-test-frenzy-pressure-bad',
      }),
      new RegExp(field),
    );
  }

  // compare-boss-policies passes frenzyStages with all 4 fields through cleanly and completes skill & reactive with tick metrics
  const report = runFastPolicyComparison({
    targets: [DEPTH2_PASSIVE_OUTPERFORMED_TARGETS[1]], // bc01
    variants: [
      {
        id: 'break-f-pressure',
        label: '深度3 F案 1.56.0（狂暴化圧4種有効）',
        ruleset: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
        bossActionPattern: ['HEAVY', 'ATTACK'],
        bossDirectAttackPowerBps: 7500,
        frenzyTriggerHeroTurns: 20,
        frenzyStages: stageEnhanced,
      },
    ],
    seeds: [132, 133],
    policies: ['skill', 'reactive'],
  });
  const v = report.results[0].byVariant['break-f-pressure'];
  for (const policy of ['skill', 'reactive']) {
    const summary = v.summaryByPolicy[policy];
    assert.equal(summary.reached, 2);
    assert.equal(summary.errors, 0, `${policy} must complete with zero errors under all 4 frenzy pressure fields`);
    assert.ok(summary.frenzyActivations > 0, `${policy} must activate frenzy at turn 20`);
    assert.ok(summary.totalFrenzyTickDamage > 0, `${policy} must accumulate frenzyTickDamage`);
    assert.ok((summary.meanFrenzyTickDamage ?? 0) > 0, `${policy} must report meanFrenzyTickDamage`);
  }
});

test('both standard policies can activate the learned form without changing the shared start', async () => {
  const { evaluateOpeningBalanceBattle } = await import('../../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js');
  for (const demon of [true, false]) {
    const { save } = buildDirectStandardBossStart('ENC_BOTTOM_COURT_AREA_01_BOSS',
      NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION, 132, { id: 'BREAKER_KNIGHT', stars: 2, demon });
    for (const policy of ['skill', 'reactive']) {
      const { end, error } = evaluateOpeningBalanceBattle(save, policy);
      assert.equal(error, undefined);
      assert.equal(end.events.outbox.some(e => e.kind === 'FORM_CHANGED' && e.payload.after.kind === 'ACTIVE'), demon);
      assert.equal(save.combat.control.form.state.kind, demon ? 'PREPARING' : 'UNLEARNED');
    }
  }
});
