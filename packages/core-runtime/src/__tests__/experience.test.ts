import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalDungeonDAGGenerator as DAG, CardinalProgressionRules as R, CardinalMonsterAndSoulGenerator as G, SeededPRNG } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, ExperienceProgressionManager as XP, WeaponProficiencyManager as Prof, CombatSession } from '../index.js';
test('victory XP is full for all four actors including KO, applies exact gains once and survives reload', () => {
  const save = createGameSave(301), enemy = G.generateFloorEcosystem(1, 42).monsters[0];
  save.run.combatSerial = 1; save.inventory.allies[0].actor.hp = 0;
  assert.equal(XP.settleVictory(save, enemy).awarded, true);
  const actors = [save.inventory.player, ...save.inventory.allies.map(a => a.actor)];
  for (const actor of actors) { assert.equal(actor.level, 2); assert.equal(actor.experience, 150); }
  assert.equal(save.inventory.allies[0].actor.hp, 0); assert.equal(save.profile.unallocatedStatPoints, 3);
  assert.deepEqual(save.inventory.allies[0].actor.baseStats, { STR: 11, VIT: 9, AGI: 10, DEX: 9 });
  const restored = new GameRuntime(structuredClone(save)); const before = structuredClone(restored.save);
  assert.equal(XP.settleVictory(restored.save, enemy).awarded, false); assert.deepEqual(restored.save, before);
});
test('legacy saves retain levels, base stats, wallet and combat values; unknown XP versions fail before settlement', () => {
  const save = createGameSave(302); delete save.inventory.player.experience; delete save.inventory.player.progressionRulesetVersion;
  save.inventory.player.level = 50; save.profile.playerLevel = 50; save.inventory.player.atk = 777;
  const g = new GameRuntime(structuredClone(save)); assert.equal(g.party[0].atk, 777); assert.equal(g.party[0].level, 50);
  g.save.run.combatSerial = 1;
  const enemy = G.generateFloorEcosystem(1, 42).monsters[0];
  XP.settleVictory(g.save, enemy); assert.equal(g.party[0].level, 50); assert.equal(g.party[0].experience, 250); assert.equal(g.party[0].atk, 777);
  g.save.run.combatSerial = 2; g.save.inventory.allies[2].actor.progressionRulesetVersion = '99';
  const before = structuredClone(g.save); assert.throws(() => XP.settleVictory(g.save, enemy)); assert.deepEqual(g.save, before);
});
test('M02 unlock applies before its XP award, and finishing a restored battle grants XP only once', async () => {
  const save = createGameSave(303), g = new GameRuntime(save);
  g.state.milestoneFlags = 1;
  // Restore a terminal sub-boss result to isolate settlement order from route generation.
  g.combat = new CombatSession(g.party, G.generateFloorEcosystem(1, 42).monsters[6], 0, new SeededPRNG(303));
  save.run.combatSerial = 1;save.run.activeSpotId='SPOT_04_SUB_DUNGEON';save.run.currentDepth=10;save.run.pendingNode=DAG.generate(1,'SPOT_04_SUB_DUNGEON',save.profile.masterSeed)[9][0];
  save.inventory.player.level = 8; save.profile.playerLevel = 8; save.inventory.player.experience = 799;
  g.combat!.enemy.hp = 0; await g.persist();
  const restored = new GameRuntime(structuredClone(save)); restored.advance();
  assert.ok(restored.state.milestoneFlags & 2); assert.equal(restored.party[0].level, 10);
  const before = structuredClone(restored.save); restored.advance(); assert.deepEqual(restored.save, before);
});
test('proficiency remains earned at lower floors and all three training thresholds are reachable with real gains', () => {
  assert.equal(Prof.gain(1, 'SWORD_1H', 850, 'NORMAL_ATTACK').proficiency, 850);
  assert.equal(Prof.gain(75, 'SWORD_1H', 797.9, 'SWORD_SKILL_TIER1').proficiency, 797.9);
  for (const [weapon, target] of [['SWORD_1H', 800], ['RAPIER', 600], ['DAGGER', 400]] as const) {
    let value = 0, actions = 0;
    while (value < target) { value = Prof.gain(76, weapon, value, 'SWORD_SKILL_TIER1').proficiency; assert.ok(++actions < 3000); }
    assert.ok(value >= target && value <= 806);
  }
});
