import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CardinalSoulRules as R, CardinalMonsterAndSoulGenerator as G, config, tier1, validateCardinalMasters, SoulItem } from '../index.js';

function soul(code: string, floor: number, rank: number, grade: SoulItem['grade'] = 'ELITE_SOUL'): SoulItem {
  const s = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === code)!;
  return { id: `TEST_${code}`, monsterId: `ENEMY_F${floor}_${code}`, name: '検証用ソウル', floor, rank, grade, element: 'FIRE', passive: s.soulPassive, skeleton: code, effectMultiplier: 999, craftCategory: s.craftCategory, burst: { spCost: 40, damageMult: 0, element: 'FIRE' } };
}
test('soul coefficients cover all 14 skeletons, 100 floors and five ranks with deterministic integer rounding', () => {
  assert.deepEqual(R.validate(), { passed: true, errors: [], skeletons: 14, fixedBosses: 10 });
  assert.equal(R.bonus(1, 1, { stat: 'AGI', base: 3, growth: 0.2 }), 3);
  assert.equal(R.bonus(100, 5, { stat: 'AGI', base: 3, growth: 0.2 }), 46);
  assert.equal(R.bonus(5, 5, { stat: 'maxSp', base: 3, growth: 0.05 }), 6);
  assert.equal(R.bonus(100, 5, { stat: 'postDelayReductionBps', base: 300, growth: 2 }), 1000);
  for (const skeleton of config.monsterAndSoulGenerator.speciesSkeletons) for (let f = 1; f <= 100; f++) {
    let previous: Record<string, number> = {};
    for (let rank = 1; rank <= 5; rank++) {
      const item = soul(skeleton.code, f, rank), result = R.resolve(item);
      assert.equal(Object.keys(result.effects).length, 2);
      for (const [key, value] of Object.entries(result.effects)) { assert.ok(Number.isSafeInteger(value) && value >= (previous[key] ?? 0)); }
      previous = result.effects;
      assert.deepEqual(result, R.resolve(structuredClone(item)));
      assert.equal(Object.keys(R.resolve({ ...item, grade: 'COMMON_SOUL' }).effects).length, 1);
      const boss = R.resolve({ ...item, grade: 'BOSS_UNIQUE_SOUL' });
      assert.equal(boss.effects.weaponAtkBps, 800 * R.rankMultiplier(rank));
    }
  }
});
test('fixed boss soul passives override random skeletons and match the authored rank 1 and rank 5 amounts', () => {
  const expected = [{ weaponAtkBps: 1500, parryBreakFlat: 20 }, { breakDamageBps: 2000, maxHpBps: 1200 }, { ailmentChanceBps: 1500, afflictedDamageBps: 1500 }, { defBps: 2000, castReductionBps: 1500 }, { critRateBps: 1000, postDelayReductionBps: 1200 }, { AGI: 15, switchDamageBps: 1800 }, { STR: 18, fireOrStrikeDamageBps: 1600 }, { lifeStealBps: 400, maxSp: 15 }, { allStatsBps: 800, shatterDamageBps: 2500 }, { weaponAtkBps: 2000, tripleSwitchDamageBps: 2500 }];
  for (let floor = 1; floor <= 10; floor++) for (const seed of [42, 2026]) {
    const item = G.generateFloorEcosystem(floor, seed).souls[7];
    assert.equal(item.name, tier1.floors[floor - 1].floorBoss.bossUniqueSoul.name);
    assert.deepEqual(R.resolve(item).effects, expected[floor - 1]);
    assert.deepEqual(R.resolve({ ...item, rank: 5 }).effects, Object.fromEntries(Object.entries(expected[floor - 1]).map(([k, v]) => [k, v! * 2])));
    assert.equal(R.resolve({ ...item, rank: 5 }).burst.damageMult, item.burst.damageMult);
    assert.equal(item.burst.spCost, 40);
  }
});
test('souls reject malformed inputs, enforce monster identity and aggregate same effects across different monsters', () => {
  const a = soul('SKEL_WOLF', 100, 5), b = { ...a, id: 'B', monsterId: 'OTHER_F100' };
  assert.equal(R.combine([a, b]).AGI, 92);
  assert.throws(() => R.combine([a, { ...a, id: 'COPY' }]), /Duplicate/);
  assert.throws(() => R.combine([a, b, { ...b, id: 'C', monsterId: 'C' }, { ...b, id: 'D', monsterId: 'D' }]), /three/);
  for (const rank of [0, 6, 1.5, NaN]) assert.throws(() => R.resolve({ ...a, rank }));
  assert.throws(() => R.resolve({ ...a, rulesetVersion: '99' }));
  assert.throws(() => R.resolve({ ...a, skeleton: 'UNKNOWN' }));
  assert.throws(() => R.bonus(1, 1, { stat: 'AGI', base: -1, growth: 0 }));
  assert.throws(() => R.bonus(1, 1, { stat: 'AGI', base: 1, growth: 0.001 }));
  const legacy = { ...a }; delete legacy.skeleton; delete legacy.rulesetVersion;
  assert.deepEqual(R.resolve(legacy), R.resolve(a));
  const bad = structuredClone(tier1); (bad.floors[0].floorBoss.bossUniqueSoul.effects[0] as any).stat = 'UNKNOWN';
  assert.equal(validateCardinalMasters(bad).passed, false);
});
test('generated soul coefficient, boss and cap tables reject numeric drift and ambiguous markers', async () => {
  const { assertSoulTables, renderSoulTables } = await import(new URL('../../../../scripts/lib/soul-tables.mjs', import.meta.url).href);
  const source = await readFile(new URL('../../../../docs/specs/spec02_soul_effects_spec.md', import.meta.url), 'utf8');
  assert.doesNotThrow(() => assertSoulTables(source, config, tier1));
  for (const [name, lines] of Object.entries(renderSoulTables(config, tier1)) as [string, string[]][]) {
    assert.throws(() => assertSoulTables(source.replace(lines[2], '| stale numeric row |'), config, tier1), new RegExp(name));
    assert.throws(() => assertSoulTables(source + `\n<!-- BEGIN CARDINAL SOUL ${name} -->`, config, tier1), new RegExp(name));
  }
});
