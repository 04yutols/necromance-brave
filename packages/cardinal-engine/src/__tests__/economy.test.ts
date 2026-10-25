import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalEconomyRules as E, CardinalFloorScaler as S, config, SeededPRNG } from '../index.js';
import { readFile } from 'node:fs/promises';
test('all one hundred floor facility quotes use canonical BaseCol and exact integer rounding', () => {
  E.validate();
  for (let floor = 1; floor <= 100; floor++) {
    const b = S.getBaseCol(floor);
    for (let rank = 1; rank < 5; rank++) {
      assert.deepEqual(E.soulUpgrade({ floor, rank, grade: 'COMMON_SOUL' }), { col: Math.floor(b * E.rules.fusionColMultipliers[rank - 1]) });
      assert.deepEqual(E.soulUpgrade({ floor, rank, grade: 'BOSS_UNIQUE_SOUL' }), { col: b, soulDust: [80,180,400,800][rank - 1] });
    }
    assert.equal(E.recovery(floor, 3), Math.floor(b * 1.25)); assert.equal(E.intel(floor, 'RECON').col, b * 3);
  }
  for (const action of [() => E.recovery(1, 0), () => E.recovery(101, 1), () => E.intel(1, 'fake'), () => E.meal('fake' as any), () => E.col(1, -1), () => E.soulUpgrade({ floor: 1, rank: 5, grade: 'ELITE_SOUL' })]) assert.throws(action);
});
test('ingredient probability boundaries and seed replay include guaranteed rabbit meat and independent materials', () => {
  const rng = new SeededPRNG(42); rng.nextFloat = () => .25; rng.nextInt = (min: number) => min;
  assert.deepEqual(E.rollIngredients('NORMAL', rng), { meat: 0, herb: 0, rabbit: 0 });
  rng.nextFloat = () => 0; assert.deepEqual(E.rollIngredients('NORMAL', rng), { meat: 1, herb: 1, rabbit: 0 });
  assert.deepEqual(E.rollIngredients('RARE_RABBIT', rng), { meat: 0, herb: 0, rabbit: 1 });
  const a = new SeededPRNG(2026), b = new SeededPRNG(2026);
  assert.deepEqual(Array.from({ length: 1000 }, () => E.rollIngredients('ELITE', a)), Array.from({ length: 1000 }, () => E.rollIngredients('ELITE', b)));
  const state = a.getState(), next = a.nextFloat(); a.restoreState(state); assert.equal(a.nextFloat(), next); assert.throws(() => a.restoreState(-1));
});
test('economic reference gate rejects stale values and duplicate blocks', async () => {
  const { assertEconomyTables, renderEconomyTables } = await import(new URL('../../../../scripts/lib/economy-tables.mjs', import.meta.url).href);
  const spec = await readFile(new URL('../../../../docs/specs/spec05_facilities_and_growth_economy_spec.md', import.meta.url), 'utf8');
  assert.doesNotThrow(() => assertEconomyTables(spec, E, S, config));
  assert.throws(() => assertEconomyTables(spec.replace(renderEconomyTables(E, S, config).souls[2], '| stale |'), E, S, config), /souls/);
  assert.throws(() => assertEconomyTables(spec + '\n<!-- BEGIN CARDINAL ECONOMY meals -->', E, S, config), /meals/);
});
test('invalid economic configuration fails the master gate before negative prices or oversized probabilities can enter runtime', () => {
  for (const [object, key, value] of [[E.rules, 'rareRabbitNodeChance', 2], [E.rules.potions, 'hp', -1], [E.rules.meals.MID.cost, 'meat', .5], [E.rules.recovery, 'baseColMultiplier', NaN]] as [any, string, number][]) {
    const before = object[key]; try { object[key] = value; assert.throws(() => E.validate()); } finally { object[key] = before; }
  }
  E.validate();
});
