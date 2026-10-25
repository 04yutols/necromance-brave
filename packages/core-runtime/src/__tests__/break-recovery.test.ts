import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalMonsterAndSoulGenerator, SeededPRNG } from '@necromance/cardinal-engine';
import { BREAK_DURATION_COUNTS, BREAK_RECOVERY_COUNTS, BreakRecoveryManager, CombatSession, CTBTimelineEngine, createActor, createEnemy, createGameSave, GameRuntime } from '../index.js';
function fixture() {
  const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42).monsters[7];
  const party = (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => createActor(role, role, 10, { STR: 20, VIT: 20, AGI: 20, DEX: 20 }, 100));
  return { boss, party, enemy: createEnemy(boss) };
}

test('recovery rejects normal and forced BREAK and does not bank gauge or refresh its timer', () => {
  const { enemy } = fixture();
  assert.equal(BreakRecoveryManager.accumulate(enemy, 0, true), true);
  assert.equal(enemy.breakRemaining, BREAK_DURATION_COUNTS);
  assert.equal(BreakRecoveryManager.advance(enemy, BREAK_DURATION_COUNTS), 'RECOVERED');
  assert.equal(enemy.breakGauge, 0); assert.equal(enemy.breakRecoveryRemaining, BREAK_RECOVERY_COUNTS);
  for (let i = 0; i < 10; i++) {
    assert.equal(BreakRecoveryManager.accumulate(enemy, enemy.maxBreak), false);
    assert.equal(BreakRecoveryManager.accumulate(enemy, 0, true), false);
  }
  assert.equal(enemy.breakGauge, 0); assert.equal(enemy.breakRecoveryRemaining, BREAK_RECOVERY_COUNTS);
  BreakRecoveryManager.advance(enemy, BREAK_RECOVERY_COUNTS - 1);
  assert.equal(BreakRecoveryManager.accumulate(enemy, enemy.maxBreak), false);
  assert.equal(BreakRecoveryManager.advance(enemy, 1), 'READY');
  assert.equal(BreakRecoveryManager.accumulate(enemy, enemy.maxBreak), true);
});

test('elapsed counts cross BREAK and recovery boundaries exactly, including a large CTB jump', () => {
  for (const elapsed of [0, 10, 20, 25, 39, 40, 100]) {
    const { enemy } = fixture(); BreakRecoveryManager.accumulate(enemy, 0, true);
    BreakRecoveryManager.advance(enemy, elapsed);
    assert.equal(enemy.breakRemaining, Math.max(0, 20 - elapsed));
    assert.equal(enemy.breakRecoveryRemaining, elapsed < 20 ? 0 : Math.max(0, 40 - elapsed));
  }
  const { party, enemy } = fixture(); party.forEach(a => a.waitCount = 50);
  BreakRecoveryManager.accumulate(enemy, 0, true);
  const timeline = new CTBTimelineEngine([...party, enemy]);
  assert.equal(timeline.advance(delta => BreakRecoveryManager.advance(enemy, delta)), enemy);
  assert.equal(enemy.breakRecoveryRemaining, 20); assert.equal(timeline.count, 20);
});

test('HP50% transformation interrupts BREAK at 0c and grants recovery resistance once', () => {
  const { boss, party } = fixture();
  const session = new CombatSession(party, boss, 2, new SeededPRNG(8));
  const enemy = session.enemy, originalAtk = enemy.atk;
  session.addBreak(0, true); enemy.hp = Math.floor(enemy.maxHp * 0.5) + 1;
  session.execute(party[0], { kind: 'NORMAL' });
  assert.equal(enemy.phase2, true); assert.equal(enemy.waitCount, 0);
  assert.equal(enemy.breakRemaining, 0); assert.equal(enemy.breakGauge, 0);
  assert.equal(enemy.breakRecoveryRemaining, BREAK_RECOVERY_COUNTS);
  assert.equal(enemy.atk, Math.floor(originalAtk * 1.2));
  session.execute(party[0], { kind: 'NORMAL' });
  assert.equal(enemy.atk, Math.floor(originalAtk * 1.2));
});

test('recovery state survives JSON persistence, and older snapshots default to zero resistance', () => {
  const { party, boss } = fixture();
  const session = new CombatSession(party, boss, 2, new SeededPRNG(42));
  session.addBreak(0, true); BreakRecoveryManager.advance(session.enemy, 25);
  const snapshot = JSON.parse(JSON.stringify(session.snapshot()));
  const restored = CombatSession.restore(snapshot);
  assert.equal(restored.enemy.breakRecoveryRemaining, 15);
  assert.deepEqual(restored.run(), session.run());
  delete snapshot.enemy.breakRecoveryRemaining;
  assert.equal(CombatSession.restore(snapshot).enemy.breakRecoveryRemaining, 0);
});

test('damage over time also interrupts BREAK immediately at the phase threshold', () => {
  const { party, boss } = fixture();
  const session = new CombatSession(party, boss, 2, new SeededPRNG(42));
  session.addBreak(0, true); party.forEach(a => a.waitCount = 10);
  const enemy = session.enemy;
  enemy.hp = Math.floor(enemy.maxHp * 0.5) + 1;
  enemy.ailments.AIL_02_BURN = { stacks: 1, remaining: 30, sourceAtk: 100, tickProgress: 0 };
  session.step({ kind: 'GUARD' });
  assert.equal(session.timeline.count, 10); assert.equal(enemy.phase2, true);
  assert.equal(enemy.waitCount, 0); assert.equal(enemy.breakRemaining, 0);
  assert.equal(enemy.breakRecoveryRemaining, 20); assert.deepEqual(enemy.ailments, {});
});

test('CTB pauses at the five-count counter window without skipping earlier actor turns', () => {
  const { party, boss } = fixture();
  const session = new CombatSession(party, boss, 2, new SeededPRNG(10));
  const enemy = session.enemy;
  enemy.charging = enemy.definition.behaviorNodes.find(n => n.isTelegraphedSkill)!;
  enemy.waitCount = 8; party.forEach(a => a.waitCount = 50);
  party[1].waitCount = 2;
  assert.equal(session.pauseAtCounterWindow(), false);
  assert.equal(session.timeline.count, 0); assert.equal(party[1].waitCount, 2);
  party[1].waitCount = 50;
  assert.equal(session.pauseAtCounterWindow(), true);
  assert.equal(session.timeline.count, 3); assert.equal(enemy.waitCount, 5);
  assert.equal(party[0].waitCount, 47);
});

test('out-of-turn parry prevents damage and restores SP during BREAK recovery', () => {
  const game = new GameRuntime(createGameSave(10));
  const { boss } = fixture();
  const session = new CombatSession(game.party, boss, 2, new SeededPRNG(10));
  game.combat = session;
  const enemy = session.enemy, player = game.party[0];
  game.party.forEach(a => a.waitCount = 50);
  enemy.charging = enemy.definition.behaviorNodes.find(n => n.isTelegraphedSkill)!;
  enemy.waitCount = 6; enemy.breakRecoveryRemaining = 20; player.sp = 50;
  const hp = player.hp;
  assert.equal(session.pauseAtCounterWindow(), true);
  assert.equal(session.nextActor(), enemy);
  game.advance({ kind: 'PARRY' });
  assert.equal(session.parries, 1); assert.equal(player.hp, hp); assert.equal(player.sp, 75);
  assert.equal(enemy.breakGauge, 0); assert.equal(enemy.breakRemaining, 0);
  assert.equal(enemy.breakRecoveryRemaining, 14);
  assert.equal(session.nextActor(), player);
});

test('three-stage switch still deals damage and swaps formation while recovery rejects its forced BREAK', () => {
  const { party, boss } = fixture();
  const session = new CombatSession(party, boss, 2, new SeededPRNG(10));
  session.enemy.breakRecoveryRemaining = 20;
  party[0].activePostDelay = 30; party[0].waitCount = 40;
  assert.equal(session.switch(party[0]), true);
  assert.equal(session.switch(party[1]), true);
  assert.equal(session.switch(party[0]), true);
  assert.equal(session.switchCount, 3); assert.equal(session.formation.switchCooldown, 30);
  assert.ok(session.enemy.hp < session.enemy.maxHp);
  assert.equal(session.breaks, 0); assert.equal(session.enemy.breakGauge, 0);
  assert.equal(session.enemy.breakRemaining, 0); assert.equal(session.enemy.breakRecoveryRemaining, 20);
  assert.equal(new Set(session.formation.slots).size, 4);
});
