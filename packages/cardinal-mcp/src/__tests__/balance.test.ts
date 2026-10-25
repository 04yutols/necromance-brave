import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalFloorScaler, CardinalMonsterAndSoulGenerator, COMBAT_BALANCE_PROFILES, config, tier1 } from '@necromance/cardinal-engine';
import { BossBattleCompiler } from '@necromance/core-runtime';
import { MonteCarloCTBSimulator } from '../index.js';

test('all 100 behavior profiles preserve stat baselines, telegraphs and seal removal', () => {
  assert.equal(COMBAT_BALANCE_PROFILES.profiles.length, 100);
  assert.equal(new Set(COMBAT_BALANCE_PROFILES.profiles.map(p => p.floor)).size, 100);
  for (let floor = 1; floor <= 100; floor++) {
    const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, 42).monsters[7];
    assert.equal(boss.hp, CardinalFloorScaler.getBossHp(floor));
    const skeleton = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === boss.skeleton)!;
    assert.equal(boss.atk, floor <= 10 ? tier1.floors[floor - 1].floorBoss.atk : Math.floor(CardinalFloorScaler.getEnemyBaseAtk(floor) * skeleton.atkMod));
    assert.ok(boss.behaviorNodes.filter(n => n.isTelegraphedSkill).every(n => n.telegraphCounts >= 6 && n.telegraphCounts <= 8));
    const sealed = BossBattleCompiler.compile(boss, 2);
    assert.equal(sealed.environmentalAura, undefined);
    assert.ok(sealed.behaviorNodes.every(n => !n.sealMilestone && !n.additionalAilments?.length));
    assert.ok(boss.behaviorNodes.some(n => n.sealMilestone === 'M02_SUB_BOSS'));
  }
});

test('all 100 floors meet sealed and unsealed targets in 400000 real CTB battles', () => {
  for (let floor = 1; floor <= 100; floor++) {
    const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, 42).monsters[7];
    for (const seed of [42, 2026]) {
      const result = MonteCarloCTBSimulator.audit(floor, 1000, seed, boss);
      assert.equal(result.errors, 0);
      assert.equal(result.oneShotRiskDetected, false);
      assert.equal(result.balancePassed, true, JSON.stringify(result));
    }
  }
});

test('audit rejects unknown or invalid additional ailments before simulation', () => {
  const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42).monsters[7];
  for (const effect of [{ id: 'UNKNOWN', chance: 0.5 }, { id: 'AIL_05_FREEZE', chance: NaN }, { id: 'AIL_05_FREEZE', chance: 2 }]) {
    boss.behaviorNodes[0].additionalAilments = [effect];
    assert.throws(() => MonteCarloCTBSimulator.audit(1, 1, 42, boss), /Invalid behavior node/);
  }
});
