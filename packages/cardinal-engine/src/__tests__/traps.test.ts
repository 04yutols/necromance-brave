import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CardinalTrapRules as R, CardinalFloorScaler as S, CardinalProgressionRules as XP, CardinalSoulRules, config, SeededPRNG } from '../index.js';
test('all 100 trap DCs and chance clamps respect the audited stat reference and exact draw boundaries', () => {
  assert.doesNotThrow(() => R.validate());
  for (let floor = 1; floor <= 100; floor++) {
    const stats = XP.expectedStats('PLAYER', floor * 10);
    assert.equal(R.dc(floor), 20 * floor + 10); assert.ok(Math.abs(R.disarmChance(floor, stats.DEX, stats.AGI) - 0.55) < 1e-12);
    assert.equal(R.disarmChance(floor, 0, 0), Math.max(0.05, 0.55 - R.dc(floor) * 0.01));
    assert.equal(R.disarmChance(floor, 1e6, 1e6), 0.95);
    assert.ok(R.disarmChance(floor, 20, 20) >= R.disarmChance(floor, 19, 20));
    assert.equal(R.effect(floor), config.trapRules.tierEffects[S.getTier(floor) - 1]);
  }
  const draws = (values: number[]) => ({ nextFloat: () => { assert.ok(values.length); return values.shift()!; } });
  assert.equal(R.resolve(1, 17, 26, 'DISARM', draws([0.549999])), 'SUCCESS');
  assert.equal(R.resolve(1, 17, 26, 'DISARM', draws([0.55, 0.29999])), 'MIMIC');
  assert.equal(R.resolve(1, 17, 26, 'OPEN', draws([0.3])), 'ENVIRONMENT');
  assert.throws(() => R.resolve(1, 17, 26, 'OPEN', draws([1])));
  assert.throws(() => R.disarmChance(0, 1, 1)); assert.throws(() => R.disarmChance(1, NaN, 1));
  const rng = new SeededPRNG(42), before = rng.getState();
  assert.throws(() => R.resolve(1, 17, 26, 'INVALID' as any, rng)); assert.equal(rng.getState(), before);
});
test('all 100 mimics reuse canonical elite scaling, soul identities and counterable behavior trees', () => {
  const s = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === 'SKEL_ARMOR')!;
  for (let floor = 1; floor <= 100; floor++) {
    const mimic = R.generateMimic(floor, 42);
    assert.deepEqual(mimic, R.generateMimic(floor, 42));
    assert.equal(mimic.atk, S.getEnemyAtk(floor, 'ELITE', s.atkMod, 0.15));
    assert.equal(mimic.def, S.getEnemyDef(floor, 'ELITE', s.defMod)); assert.equal(mimic.agi, S.getEnemyAgi(floor, s.agiMod, 0.1));
    assert.equal(mimic.hp, Math.floor(S.getEnemyBaseHp(floor) * s.hpMod * 2.4));
    assert.ok(mimic.maxBreak > config.monsterAndSoulGenerator.rankMultipliers.ELITE.maxBreak);
    assert.equal(mimic.rank, 'ELITE'); assert.equal(mimic.encounterKind, 'TRAP_MIMIC'); assert.equal(mimic.environmentalAura, undefined);
    assert.equal(mimic.soul.monsterId, mimic.id); assert.equal(mimic.soul.skeleton, s.code); assert.doesNotThrow(() => CardinalSoulRules.resolve(mimic.soul));
    assert.ok(mimic.behaviorNodes.filter(n => n.isTelegraphedSkill).every(n => n.telegraphCounts >= 6 && n.telegraphCounts <= 8));
  }
});
test('generated trap rules, tier effects and mimic tables reject stale numbers and duplicate markers', async () => {
  const { renderTrapTables, assertTrapTables } = await import(new URL('../../../../scripts/lib/master-tables.mjs', import.meta.url).href);
  const spec = await readFile(new URL('../../../../docs/specs/spec04_traps_and_chests_spec.md', import.meta.url), 'utf8');
  assert.doesNotThrow(() => assertTrapTables(spec, R));
  for (const [name, lines] of Object.entries(renderTrapTables(R)) as [string, string[]][]) {
    assert.throws(() => assertTrapTables(spec.replace(lines[2], '| stale |'), R), new RegExp(name));
    assert.throws(() => assertTrapTables(spec + `\n<!-- BEGIN CARDINAL TRAP ${name} -->`, R), new RegExp(name));
  }
});
