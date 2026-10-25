import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CardinalProgressionRules as R, CardinalFloorScaler as S, CardinalMonsterAndSoulGenerator as G, config } from '../index.js';
test('XP curve, grade rewards, overflow, caps and returns to lower floors follow one integer model', () => {
  assert.doesNotThrow(() => R.validate()); assert.equal(R.requiredXp(1), 100); assert.equal(R.requiredXp(999), 99900); assert.equal(R.requiredXp(1000), 0);
  assert.equal(R.cumulativeXp(750), 28087500); assert.equal(R.cumulativeXp(1000), 49950000);
  assert.deepEqual(R.grantXp(1, 0, 250, 8), { level: 2, xp: 150, levelsGained: 1, discardedXp: 0 });
  assert.deepEqual(R.grantXp(8, 790, 10000, 8), { level: 8, xp: 799, levelsGained: 0, discardedXp: 9991 });
  assert.equal(R.grantXp(80, 0, 1000, 8).level, 80);
  assert.deepEqual(R.grantXp(999, 0, 200000, 1000), { level: 1000, xp: 0, levelsGained: 1, discardedXp: 100100 });
  for (let floor = 1; floor <= 100; floor++) {
    assert.equal(R.levelCap(floor, false), floor * 10 - 2); assert.equal(R.levelCap(floor, true), floor * 10);
    const xp = G.generateFloorEcosystem(floor, 42).monsters.map(m => m.xpReward);
    assert.deepEqual(xp, [1, 1, 1, 1, 2, 2, 4, 8].map(mult => floor * 250 * mult));
    assert.equal(R.cumulativeXp(Math.min(1000, floor * 10)) - R.cumulativeXp(floor * 10 - 1), R.requiredXp(floor * 10 - 1));
  }
  for (const args of [[0, 0, 1, 8], [1, -1, 1, 8], [1, 100, 1, 8], [1, 0, 1.5, 8], [1, 0, Number.MAX_SAFE_INTEGER + 1, 8], [1001, 0, 0, 1000]]) assert.throws(() => R.grantXp(...args as [number, number, number, number]));
});
test('formal DEF and AGI rules preserve all skeleton and mutation pipelines and authored boss exceptions', () => {
  for (let floor = 1; floor <= 100; floor++) for (const skeleton of config.monsterAndSoulGenerator.speciesSkeletons) {
    const base = 8 + 7 * (floor - 1);
    assert.equal(S.getEnemyAgi(floor, skeleton.agiMod), Math.floor(base * skeleton.agiMod));
    assert.equal(S.getEnemyDef(floor, 'NORMAL', skeleton.defMod), Math.floor(base * 1.8 * skeleton.defMod));
    assert.equal(S.getEnemyDef(floor, 'ELITE', skeleton.defMod, 0.2), Math.floor(base * 1.8 * skeleton.defMod * 1.2));
    assert.equal(S.getEnemyAgi(floor, skeleton.agiMod, 0.25), Math.floor(base * skeleton.agiMod * 1.25));
  }
  assert.equal(S.getEnemyDef(1, 'FLOOR_BOSS', 1, 0, 65), 65);
  assert.throws(() => S.getEnemyDef(11, 'FLOOR_BOSS', 1, 0, 65)); assert.throws(() => S.getEnemyAgi(1, NaN));
});
test('audit party stats are reachable from exact role growth and player allocations without off-by-one points', () => {
  assert.deepEqual(R.expectedStats('PLAYER', 1), { STR: 8, VIT: 8, AGI: 8, DEX: 8 });
  assert.deepEqual(R.expectedStats('PLAYER', 750), { STR: 1506, VIT: 1506, AGI: 1506, DEX: 757 });
  for (const role of ['PLAYER', 'DPS', 'TANK', 'HEAL'] as const) assert.equal(Object.values(R.expectedStats(role, 1000)).reduce((a, b) => a + b, 0), 32 + 999 * 7);
});
test('progression reference tables reject XP and baseline stat drift', async () => {
  const { renderProgressionTables, assertProgressionTables } = await import(new URL('../../../../scripts/lib/master-tables.mjs', import.meta.url).href);
  const spec = await readFile(new URL('../../../../docs/specs/spec03_progression_and_enemy_stats_spec.md', import.meta.url), 'utf8');
  assert.doesNotThrow(() => assertProgressionTables(spec, R, S));
  for (const lines of Object.values(renderProgressionTables(R, S)) as string[][]) assert.throws(() => assertProgressionTables(spec.replace(lines[2], '| stale |'), R, S));
});
