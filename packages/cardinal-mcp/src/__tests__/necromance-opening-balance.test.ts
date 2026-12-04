import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  executionTuning, NecromanceRules, NECROMANCE_EQUIPMENT_STAGE1_VERSION, openingBalanceEquipmentStage1Definition,
} from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, resolveNecromanceHitDamage } from '@necromance/core-runtime';
import { auditOpeningBalance, openingBalanceGates } from '../simulator/NecromanceOpeningBalanceAuditor.js';
import { openingBalanceDigest, OpeningBalanceRun, reachOpeningBalanceCheckpoints, upgrade } from '../simulator/NecromanceOpeningBalanceRoutes.js';
import { openingBalancePolicy } from '../simulator/NecromanceOpeningBalancePolicies.js';

test('opening balance reaches each declared boss and branches legal policies from identical checkpoints', () => {
  const { summary, trials, replayRecords } = auditOpeningBalance([42]);
  assert.equal(summary.requested, 15);
  assert.equal(summary.completed, 15);
  assert.equal(summary.checks.find(check => check.id === 'integrity')?.status, 'PASS');
  for (const cell of summary.contract.cells) {
    const group = trials.filter(t => t.cell === cell);
    assert.equal(group.length, 3);
    assert.ok(group[0].startDigest);
    assert.equal(new Set(group.map(t => t.startDigest)).size, 1);
    for (const trial of group) {
      assert.ok(['VICTORY', 'DEFEAT'].includes(trial.outcome!));
      const metrics = trial.metrics!;
      assert.ok(metrics.ctb > 0 && metrics.partyDamage >= metrics.heroDamage && metrics.heroDamage >= 0);
      assert.ok(metrics.sp >= 0);
      assert.equal(metrics.medicine, 0);
      if (trial.policy === 'spam') assert.equal(metrics.breaks, 0);
    }
  }
  assert.ok(trials.some(t => t.policy === 'skill' && t.metrics!.breaks > 0));
  assert.deepEqual(summary.diagnostics.preparation[0].purchases.map(p => [p.slot, p.planned, p.bought]),
    [['WEAPON', 1, true], ['BODY', 1, true], ['WEAPON', 2, true]]);
  const record = replayRecords.find(r => r.cell === 'A/current-ui' && 'policy' in r && r.policy === 'skill')!;
  let state = createNecromanceGame(record.input);
  for (const command of record.route) state = applyNecromanceCommand(state, command).save;
  assert.equal(openingBalanceDigest(state), record.startDigest);
  for (const command of record.branch) state = applyNecromanceCommand(state, command).save;
  assert.equal(openingBalanceDigest(state), record.endDigest);
});

test('guardian spam fails at eight wins even with high hero damage', () => {
  const metrics = {
    ctb: 100, heroDamage: 80, heroMaxHp: 100, partyDamage: 80, partyMaxHp: 100,
    sp: 0, medicine: 0, medicineBefore: 0, breaks: 0, interrupts: 0,
    telegraphs: 0, telegraphHits: 0, heroDamageDealt: 100, undeadDamageDealt: 0,
  };
  const trials = Array.from({ length: 8 }, (_, seed) => ({
    seed, cell: 'A/current-ui' as const, policy: 'spam' as const,
    outcome: 'VICTORY', metrics, gearReady: true, endDigest: String(seed),
  }));
  const skills = trials.map(trial => ({ ...trial, policy: 'skill' as const,
    startDigest: trial.seed === 0 ? 'mismatch' : String(trial.seed), metrics: { ...metrics, breaks: 1 } })).reverse();
  const checks = openingBalanceGates([...trials.map(trial => ({ ...trial, startDigest: String(trial.seed) })), ...skills], []);
  const gate = checks.find(check => check.id === 'spam/A/current-ui')!;
  assert.equal(gate.status, 'FAIL');
  assert.deepEqual(gate.threshold, { winRateMax: 0.85, damageMin: null });
  const skill = checks.find(check => check.id === 'skill/A/current-ui')!;
  assert.equal(skill.status, 'INSUFFICIENT');
  const observed = skill.observed as { pairedWins: number; excluded: { differentStartDigest: number } };
  assert.equal(observed.pairedWins, 7);
  assert.equal(observed.excluded.differentStartDigest, 1);
});

test('seed 48 standard sluice uses a guaranteed basic kill at CTB 57', () => {
  const checkpoint = reachOpeningBalanceCheckpoints(48).checkpoints.get('B/standard')!;
  const run = new OpeningBalanceRun(checkpoint.save);
  const choose = openingBalancePolicy('skill');
  for (let step = 0; step < 300; step++) {
    const battle = run.save.combat!;
    assert.notEqual(battle.phase, 'SETTLED');
    if (battle.phase === 'AUTO_PENDING') {
      run.send({ kind: 'ADVANCE' });
      continue;
    }
    const command = choose(run.save);
    if (battle.count === 57) {
      const enemy = battle.participants.find(actor => actor.role === 'ENEMY')!;
      assert.equal(run.save.inventory.resourcesByOwner[enemy.id].hp, 137);
      const hero = battle.participants.find(actor => actor.role === 'PROTAGONIST')!;
      const basic = NecromanceRules.calculateAbility('NRA_HERO_ATTACK', run.save.progression, run.save.inventory.weapon.depth);
      const power = Math.floor(hero.stats18!.patk * basic.potencyBps / 10000);
      const { damageMinBps, damageMaxBps } = executionTuning;
      const damage = Array.from({ length: damageMaxBps - damageMinBps + 1 }, (_, index) =>
        resolveNecromanceHitDamage(power, enemy.stats18!.pdef, damageMinBps + index, hero.stats18));
      assert.equal(Math.min(...damage), 138);
      assert.deepEqual(command, { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
      run.send(command);
      assert.equal(run.save.combat!.outcome, 'VICTORY');
      return;
    }
    run.send(command);
  }
  assert.fail('CTB 57 hero input was not reached');
});

test('OpeningBalanceRoutes upgrade forwards current area bonus to upgradeCost for Stage 1', () => {
  const save = createNecromanceGame({ worldId: 'ROUTES_AREA_CAP', seed: 132, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION });
  save.inventory.wallet.col = 100000;
  save.inventory.wallet.researchRemnants = 1000;
  const run = new OpeningBalanceRun(save);
  for (let next = 1; next <= 5; next++) {
    const res = upgrade(run, 'WEAPON', next);
    assert.equal(res.bought, true);
  }
  const bonuses = openingBalanceEquipmentStage1Definition.equipment.stage1.areaMaxPlusBonus;
  const prevBase = bonuses.BASE;
  try {
    bonuses.BASE = 2;
    const sixth = upgrade(run, 'WEAPON', 6);
    assert.equal(sixth.bought, true);
    assert.equal(sixth.cost.nextPlusLevel, 6);
    const weapon = run.save.inventory.equipment!.items.find(i => i.id === run.save.inventory.equipment!.equipped.WEAPON)!;
    assert.equal(weapon.plusLevel, 6);
  } finally {
    bonuses.BASE = prevBase;
  }
});
