import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalVisualGenerator as Visuals, SeededPRNG, getFloorContext } from '../index.js';

test('visual identity is stable across gear changes and independent from gameplay streams', () => {
  const gameplay = new SeededPRNG(519), before = gameplay.getState();
  const identity = { seed: 519, subjectId: 'PLAYER', mainItemId: 'item_a' };
  const actor = Visuals.character('PLAYER', identity);
  assert.deepEqual(actor, Visuals.character('PLAYER', { ...identity, mainItemId: 'item_b', subItemId: 'shield' }));
  assert.deepEqual(actor, Visuals.character('PLAYER', JSON.parse(JSON.stringify(identity))));
  const appearances = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(Visuals.character('PLAYER', { seed: 519, subjectId: `ally_${i}` }))));
  assert.ok(appearances.size > 10);
  assert.equal(gameplay.getState(), before);
});

test('all tiers and equipment produce bounded recipes with the actual equipment floor palette', () => {
  const types = ['SWORD_1H', 'RAPIER', 'DAGGER', 'KATANA', 'AXE_2H', 'SCYTHE', 'MACE_2H', 'SHIELD'] as const;
  for (let floor = 1; floor <= 100; floor++) for (const type of types) {
    const a = Visuals.weapon(type, floor, 388291, `loot/${type}/${floor}`, 'FLOOR_UNIQUE');
    assert.deepEqual(a, Visuals.weapon(type, floor, 388291, `loot/${type}/${floor}`, 'FLOOR_UNIQUE'));
    assert.equal(a.aura, getFloorContext(floor).palette[1]);
    assert.ok(a.blade >= 0 && a.blade <= 2);
    assert.equal(a.runes, 5);
  }
  assert.equal(Visuals.weapon('SWORD_1H', 1).runes, 0);
  const a = Visuals.weapon('SCYTHE', 1, 44, 'same_item', 'COMMON');
  const b = Visuals.weapon('SCYTHE', 1, 44, 'same_item', 'FLOOR_UNIQUE');
  assert.deepEqual({ ...a, runes: b.runes }, b);
});

test('visual inputs reject malformed seeds, floors, and identities', () => {
  for (const seed of [-1, 1.5, NaN, Infinity, 0x100000000]) assert.throws(() => Visuals.character('PLAYER', { seed }));
  for (const floor of [0, 101, 1.5, NaN]) assert.throws(() => Visuals.weapon('SWORD_1H', floor));
  assert.throws(() => Visuals.character('PLAYER', { subjectId: '' }));
  assert.throws(() => Visuals.weapon('EMPTY' as never, 1));
  assert.throws(() => Visuals.weapon('SHIELD', 1, 1, 'shield', 'invalid' as never));
});
