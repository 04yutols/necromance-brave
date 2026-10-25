import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalDungeonDAGGenerator as DAG, CardinalTrapRules as Rules, CardinalMonsterAndSoulGenerator as G, CardinalTelemetrySynthesizer, SeededPRNG } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, TrapConditionManager as Traps, StatusAilmentManager, CombatSession, createActor, CTBTimelineEngine, TelemetryRuntime } from '../index.js';
function chestGame(floor = 1) {
  for (let seed = 0; seed < 100; seed++) {
    const lane = DAG.generate(floor, 'SPOT_02_FIELD', seed)[0].find(n => n.type === 'NODE_03_TRAP_CHEST')?.lane;
    if (lane === undefined) continue;
    const save = createGameSave(401); save.profile.masterSeed = seed; save.profile.currentActiveFloor = floor;
    const game = new GameRuntime(save); game.startSpot('SPOT_02_FIELD'); game.chooseNode(lane); return game;
  }
  throw new Error('No chest fixture');
}
function combat(floor = 1) {
  const party = (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => createActor(role, role, 10, { STR: 20, VIT: 20, AGI: 20, DEX: 20 }, 100));
  const s = new CombatSession(party, G.generateFloorEcosystem(floor, 42).monsters[0], 2, new SeededPRNG(42));
  return { session: s, party, player: party[0] };
}
test('pending chest choice persists without consuming RNG; restore chooses the same outcome and grants loot once', async () => {
  const g = chestGame(); const state = g.random.getState(), before = structuredClone(g.save);
  for (let i = 0; i < 10; i++) { assert.ok(g.chestOffer); assert.deepEqual(g.routeCards(), []); }
  assert.equal(g.random.getState(), state); assert.deepEqual(g.save, before);
  assert.throws(() => g.chooseNode(0)); assert.throws(() => g.startBoss());
  await g.persist(); const other = new GameRuntime(structuredClone(g.save));
  assert.equal(g.resolveChest('OPEN'), other.resolveChest('OPEN'));
  await g.persist(); await other.persist(); assert.deepEqual(g.save, other.save);
  const settled = structuredClone(g.save); assert.throws(() => g.resolveChest('OPEN')); assert.deepEqual(g.save, settled);
});
test('successful and environment chests distribute one item to each owner, preserve KO and carry a unique trap queue', () => {
  const good = chestGame(); good.random.nextFloat = () => 0; assert.equal(good.resolveChest('DISARM'), 'SUCCESS');
  assert.equal(good.save.run.pendingTrapEffects, undefined); assert.equal(good.save.run.unappraisedLoot.length, 1);
  assert.ok(good.save.inventory.allies.every(a => a.pendingLoot.length === 1));
  const g = chestGame(); g.party[1].hp = 0; const hp = g.party[0].hp;
  g.save.run.pendingTrapEffects = { rulesetVersion: Rules.version, effects: ['POISON'] };
  g.random.nextFloat = () => 0.99; assert.equal(g.resolveChest('OPEN'), 'ENVIRONMENT');
  assert.equal(g.party[0].hp, hp - Math.floor(g.party[0].maxHp * 0.15)); assert.equal(g.party[1].hp, 0);
  assert.deepEqual(g.save.run.pendingTrapEffects!.effects, ['POISON']); assert.equal(g.save.run.currentDepth, 2);
  assert.equal(g.save.run.unappraisedLoot.length, 1); assert.ok(g.save.inventory.allies.every(a => a.pendingLoot.length === 1));
  const restored = new GameRuntime(structuredClone(g.save)); assert.deepEqual(restored.save.run.pendingTrapEffects, g.save.run.pendingTrapEffects);
  restored.returnToTown(); assert.equal(restored.save.run.pendingTrapEffects, undefined);
});
test('mimic combat snapshots preserve guaranteed rare loot and doubled chest rewards without bounty or repeated payouts', async () => {
  const plain = chestGame(), mimic = chestGame();
  let first = true; plain.random.nextFloat = () => { if (first) { first = false; return 0.9; } return 0.1; };
  plain.resolveChest('OPEN'); mimic.random.nextFloat = () => 0.1; mimic.resolveChest('OPEN');
  assert.equal(mimic.combat!.enemy.definition.encounterKind, 'TRAP_MIMIC');
  assert.equal(mimic.save.run.unappraisedLoot.length, 0); await mimic.persist();
  const restored = new GameRuntime(structuredClone(mimic.save)); restored.random.nextFloat = () => 0.1;
  restored.combat!.enemy.hp = 0; restored.advance();
  assert.equal(restored.save.run.collectedCol, plain.save.run.collectedCol * 2);
  for (const key of ['lowOre', 'midOre', 'highOre'] as const) assert.equal(restored.save.run.collectedOres[key], plain.save.run.collectedOres[key] * 2);
  assert.equal(restored.save.run.unappraisedLoot.length, 1); assert.equal(restored.save.run.unappraisedLoot[0].rarity, 'RARE');
  for (let i = 0; i < 3; i++) assert.equal(restored.save.inventory.allies[i].wallet.col, plain.save.inventory.allies[i].wallet.col * 2);
  assert.equal(restored.state.counters.elite3, undefined); assert.equal(restored.state.uniquePityPoints, 0);
  const before = structuredClone(restored.save); restored.advance(); assert.deepEqual(restored.save, before);
});
test('pending traps are consumed once, cancelled on return and invalid versions do not partially resolve a chest', async () => {
  const g = chestGame(); g.save.run.pendingTrapEffects = { rulesetVersion: '99', effects: ['POISON'] };
  const before = structuredClone(g.save), random = g.random.getState(); assert.throws(() => g.resolveChest('OPEN')); assert.deepEqual(g.save, before); assert.equal(g.random.getState(), random);
  const bad = chestGame(); bad.save.run.pendingNode!.depth++;
  const invalid = structuredClone(bad.save); assert.throws(() => bad.resolveChest('OPEN')); assert.deepEqual(bad.save, invalid);
  delete g.save.run.pendingTrapEffects; g.returnToTown(); assert.equal(g.save.run.pendingChest, undefined); assert.equal(g.save.run.pendingNode, undefined);
  g.save.run.pendingTrapEffects = { rulesetVersion: Rules.version, effects: ['DARKNESS'] };
  g.state.milestoneFlags |= 256; g.startBoss(); assert.equal(g.save.run.pendingTrapEffects, undefined); assert.ok(g.party.every(a => Traps.has(a, 'DARKNESS')));
  await g.persist(); const restored = new GameRuntime(structuredClone(g.save)); assert.ok(restored.party.every(a => a.trapConditions!.remaining === 30));
  const inconsistent = structuredClone(g.save); inconsistent.run.pendingTrapEffects = { rulesetVersion: Rules.version, effects: ['DARKNESS'] };
  assert.throws(() => new GameRuntime(inconsistent));
  restored.combat!.enemy.hp = 0; restored.advance(); assert.ok(restored.party.every(a => !a.trapConditions));
});
test('poison ticks for exactly 30 elapsed counts, including the last tick, and rear recovery cannot shorten the trap clock', () => {
  const { session, party, player } = combat(); const max = player.maxHp;
  Traps.apply(party, ['POISON']); session.status.elapse(player, 9); assert.equal(player.hp, max);
  session.status.elapse(player, 1); assert.equal(player.hp, max - Math.floor(max * 0.04));
  session.status.elapse(player, 20); assert.equal(player.hp, max - Math.floor(max * 0.04) * 3); assert.equal(player.trapConditions, undefined);
  const r = combat(); Traps.apply(r.party, ['DARKNESS']); r.party.forEach(a => a.waitCount = 50); r.session.enemy.waitCount = 10;
  r.session.step(); assert.ok(r.party.every(a => a.trapConditions!.remaining === 20));
  const mid = combat(10); mid.party.forEach(a => { a.waitCount = 9; a.sp = 0; a.potions.cleanse = 0; }); mid.session.enemy.waitCount = 9;
  Traps.apply(mid.party, ['POISON']); mid.session.step({ kind: 'GUARD' });
  assert.equal(mid.player.trapConditions!.poisonTickProgress, 9);
  const resumed = CombatSession.restore(structuredClone(mid.session.snapshot()));
  assert.deepEqual(mid.session.run(), resumed.run()); assert.deepEqual(mid.session.party, resumed.party);
});
test('darkness reduces even capped accuracy, paralysis is not doubled, and initial freeze blocks counters until ten counts', () => {
  const normal = combat(), dark = combat();
  for (const s of [normal, dark]) { s.player.stats.DEX = 1000; s.session.rng.nextFloat = () => 0.8; }
  Traps.apply(dark.party, ['DARKNESS']); const hp = dark.session.enemy.hp;
  dark.session.execute(dark.player, { kind: 'NORMAL' }); assert.equal(dark.session.enemy.hp, hp);
  normal.session.execute(normal.player, { kind: 'NORMAL' }); assert.ok(normal.session.enemy.hp < hp);
  const p = combat(); Traps.apply(p.party, ['PARALYSIS']); const a = CTBTimelineEngine.actionWait(p.player, 10, 40);
  p.player.ailments.AIL_04_PARALYSIS = { stacks: 1, remaining: 25, sourceAtk: 1, tickProgress: 0 }; assert.deepEqual(CTBTimelineEngine.actionWait(p.player, 10, 40), a);
  p.player.activePostDelay = 20; const random = new SeededPRNG(42); random.nextFloat = () => 0.99;
  assert.equal(p.session.formation.switch(p.player, p.party[1], p.session.enemy, random), undefined);
  const f = combat(); Traps.apply(f.party, ['FREEZE']); f.session.enemy.charging = f.session.enemy.definition.behaviorNodes[1]; f.session.enemy.waitCount = 5;
  assert.equal(f.player.waitCount, 10); assert.equal(f.session.canPlayerParry, false);
  f.session.status.elapse(f.player, 10); assert.equal(f.session.canPlayerParry, true);
  Traps.apply(f.party, ['POISON', 'DARKNESS']); f.session.execute(f.player, { kind: 'CLEANSE' }); assert.equal(f.player.trapConditions, undefined);
  const healSave = createGameSave(403), h = combat(); h.player.hp = 100; Traps.apply(h.party, ['POISON']);
  healSave.profile.synthesizedTier1Skills.push(CardinalTelemetrySynthesizer.synthesizeTier1('CLUTCH_HP10', 'VIT', 1));
  TelemetryRuntime.trigger(healSave, 'ON_ACTOR_TURN_START', h.player); assert.equal(h.player.hp, 108);
  h.player.hp = 0; TelemetryRuntime.trigger(healSave, 'ON_ACTOR_TURN_START', h.player); assert.equal(h.player.hp, 0);
});
