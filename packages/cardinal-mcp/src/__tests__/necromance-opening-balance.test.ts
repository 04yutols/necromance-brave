import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canonicalJson, executionTuning, NecromanceEquipmentRules, NecromanceRules, necromanceEquipmentTuning,
  NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
  openingBalanceEquipmentStage1Definition,
} from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave, resolveNecromanceHitDamage } from '@necromance/core-runtime';
import { auditOpeningBalance, openingBalanceGates } from '../simulator/NecromanceOpeningBalanceAuditor.js';
import { diagnoseAffordableAtBoss, runOpeningGrowthRoute } from '../simulator/NecromanceOpeningBalanceMatrix.js';
import { openingBalanceDigest, OpeningBalanceRun, reachOpeningBalanceCheckpoints, upgrade, applyBudgetMaxEquipment } from '../simulator/NecromanceOpeningBalanceRoutes.js';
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

test('applyBudgetMaxEquipment buys unlocked SHOP gear on Stage 2 while preserving WORN->SHOP rebuild on Stage 1', () => {
  const mk = (rulesetVersion: string, worldId: string) => {
    const save = createNecromanceGame({ worldId, seed: 132, rulesetVersion });
    save.inventory.wallet.col = 600;
    save.inventory.wallet.researchRemnants = 5;
    save.story!.encounters.TEST_GUARDIAN = {
      definitionId: 'NBO_ENCOUNTER_GUARDIAN',
      instanceId: 'INST_GUARDIAN',
      scope: 'REPEATABLE_EXPLORATION',
      ownerId: save.identity.protagonistId,
      occurrence: 1,
      siteId: 'B0',
      outcome: 'VICTORY',
      resultId: null,
      opportunityId: null,
    };
    return new OpeningBalanceRun(save);
  };

  // Stage 2: buys & equips SHOP WEAPON and BODY, upgrades only non-WORN items, leaves locked HEAD/ARM/ACCESSORY as WORN +0
  const run2 = mk(NECROMANCE_EQUIPMENT_STAGE2_VERSION, 'BM_STAGE2');
  const rec2 = applyBudgetMaxEquipment(run2);
  assert.deepEqual(rec2.filter(r => r.kind === 'BUY').map(r => r.slot), ['WEAPON', 'BODY']);
  const eq2 = run2.save.inventory.equipment!;
  const get2 = (slot: keyof typeof eq2.equipped) => eq2.items.find(i => i.id === eq2.equipped[slot])!;
  assert.equal(get2('WEAPON').equipmentClass, 'SHOP');
  assert.equal(get2('BODY').equipmentClass, 'SHOP');
  assert.ok(get2('WEAPON').plusLevel >= 1 && get2('BODY').plusLevel >= 1);
  assert.equal(get2('HEAD').equipmentClass, 'WORN');
  assert.equal(get2('HEAD').plusLevel, 0);
  assert.equal(get2('ARM').equipmentClass, 'WORN');
  assert.equal(get2('ARM').plusLevel, 0);
  assert.equal(get2('ACCESSORY').equipmentClass, 'WORN');
  assert.equal(get2('ACCESSORY').plusLevel, 0);

  // Stage 1: never issues BUY_ITEM, rebuilds starter WORN WEAPON & BODY to SHOP via UPGRADE_ITEM
  const run1 = mk(NECROMANCE_EQUIPMENT_STAGE1_VERSION, 'BM_STAGE1');
  const rec1 = applyBudgetMaxEquipment(run1);
  assert.equal(rec1.some(r => r.kind === 'BUY'), false);
  assert.equal(run1.save.receipts.commands.some(c => c.operation.kind === 'BUY_ITEM'), false);
  const eq1 = run1.save.inventory.equipment!;
  const get1 = (slot: keyof typeof eq1.equipped) => eq1.items.find(i => i.id === eq1.equipped[slot])!;
  assert.equal(get1('WEAPON').equipmentClass, 'SHOP');
  assert.equal(get1('BODY').equipmentClass, 'SHOP');
});

test('applyBudgetMaxEquipment never auto-dismantles FLOOR_UNIQUE when inventory is full and skips purchase instead', () => {
  const save = createNecromanceGame({ worldId: 'BM_FULL_UNIQUE', seed: 132, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  save.inventory.wallet.col = 5000;
  save.inventory.wallet.researchRemnants = 50;
  save.story!.encounters.TEST_GUARDIAN = {
    definitionId: 'NBO_ENCOUNTER_GUARDIAN',
    instanceId: 'INST_GUARDIAN',
    scope: 'REPEATABLE_EXPLORATION',
    ownerId: save.identity.protagonistId,
    occurrence: 1,
    siteId: 'B0',
    outcome: 'VICTORY',
    resultId: null,
    opportunityId: null,
  };
  const eq = save.inventory.equipment!;
  const uniqueIds: string[] = [];
  let idx = 0;
  while (eq.items.length < necromanceEquipmentTuning.maxInventoryItems) {
    const id = `UNIQUE_HOLD_${idx++}`;
    uniqueIds.push(id);
    eq.items.push(NecromanceEquipmentRules.buildItem({
      id,
      slot: 'WEAPON',
      archetype: 'EXECUTIONER',
      rarity: 'FLOOR_UNIQUE',
      depth: 1,
      plusLevel: 0,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    }));
  }
  assert.equal(eq.items.length, necromanceEquipmentTuning.maxInventoryItems);

  const run = new OpeningBalanceRun(save);
  const records = applyBudgetMaxEquipment(run);
  assert.equal(records.filter(r => r.kind === 'BUY').length, 0);
  assert.equal(run.save.receipts.commands.some(c => c.operation.kind === 'DISMANTLE_ITEM'), false);
  assert.equal(run.save.receipts.commands.some(c => c.operation.kind === 'BUY_ITEM'), false);
  const afterEq = run.save.inventory.equipment!;
  assert.equal(afterEq.items.length, necromanceEquipmentTuning.maxInventoryItems);
  for (const id of uniqueIds) {
    assert.ok(afterEq.items.some(item => item.id === id), `FLOOR_UNIQUE ${id} must be preserved`);
  }
  const equippedWeapon = afterEq.items.find(item => item.id === afterEq.equipped.WEAPON)!;
  assert.equal(equippedWeapon.equipmentClass, 'WORN');
  assert.equal(equippedWeapon.plusLevel, 0);
});

test('diagnoseAffordableAtBoss uses shop-based budget diagnosis on Stage 2 and preserves legacy upgrade diagnosis on Stage 1', () => {
  const mk = (rulesetVersion: string, worldId: string) => {
    const save = createNecromanceGame({ worldId, seed: 132, rulesetVersion });
    save.inventory.wallet.col = 500;
    save.inventory.wallet.researchRemnants = 4;
    save.story!.encounters.TEST_GUARDIAN = {
      definitionId: 'NBO_ENCOUNTER_GUARDIAN',
      instanceId: 'INST_GUARDIAN',
      scope: 'REPEATABLE_EXPLORATION',
      ownerId: save.identity.protagonistId,
      occurrence: 1,
      siteId: 'B0',
      outcome: 'VICTORY',
      resultId: null,
      opportunityId: null,
    };
    return save;
  };

  // Stage 2: diagnoses BUY for unlocked WORN slots (WEAPON, BODY) + UPGRADE only for those bought non-WORN slots; locked WORN slots (HEAD/ARM/ACCESSORY) are excluded.
  const s2 = mk(NECROMANCE_EQUIPMENT_STAGE2_VERSION, 'DIAG_S2');
  const d2 = diagnoseAffordableAtBoss(s2);
  assert.deepEqual(
    d2.affordableAtBoss.filter(p => p.kind === 'BUY').map(p => ({ slot: p.slot, col: p.col })),
    [{ slot: 'WEAPON', col: 140 }, { slot: 'BODY', col: 140 }],
  );
  const stage2UpgradeSlots = new Set(d2.affordableAtBoss.filter(p => p.kind === 'UPGRADE').map(p => p.slot));
  assert.ok(stage2UpgradeSlots.size > 0);
  for (const locked of ['HEAD', 'ARM', 'ACCESSORY'] as const) {
    assert.equal(stage2UpgradeSlots.has(locked), false, `Stage 2 diagnostic must not suggest upgrading locked WORN ${locked}`);
  }
  assert.equal(d2.walletAfter.col, d2.walletBefore.col - d2.affordableAtBoss.reduce((sum, p) => sum + p.col, 0));

  // Stage 2 with insufficient Col for shop (<140): no BUY and no WORN upgrades suggested even if upgrade cost were cheaper.
  const s2Poor = mk(NECROMANCE_EQUIPMENT_STAGE2_VERSION, 'DIAG_S2_POOR');
  s2Poor.inventory.wallet.col = 100;
  s2Poor.inventory.wallet.researchRemnants = 10;
  const d2Poor = diagnoseAffordableAtBoss(s2Poor);
  assert.equal(d2Poor.affordableAtBoss.length, 0);

  // Stage 1 (legacy): no BUY entries; continues diagnosing direct upgrades across WORN slots as before.
  const s1 = mk(NECROMANCE_EQUIPMENT_STAGE1_VERSION, 'DIAG_S1');
  const d1 = diagnoseAffordableAtBoss(s1);
  assert.equal(d1.affordableAtBoss.some(p => p.kind === 'BUY'), false);
  assert.ok(d1.affordableAtBoss.length > 0);
  assert.ok(d1.affordableAtBoss.some(p => p.slot === 'HEAD' || p.slot === 'ARM' || p.slot === 'ACCESSORY'));
});

test('Stage 2 growth route B-F arrival saves containing BUY_ITEM replay identically through decodeNecromanceSave', () => {
  const checkpoints = new Map<string, ReturnType<typeof createNecromanceGame>>();
  const result = runOpeningGrowthRoute(
    132,
    'budget-max',
    (save, area) => {
      checkpoints.set(area, structuredClone(save));
    },
    undefined,
    false,
    undefined,
    false,
    false,
    undefined,
    NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
  );
  assert.equal(result.failure, undefined);
  for (const area of ['B', 'C', 'D', 'E', 'F'] as const) {
    const save = checkpoints.get(area);
    assert.ok(save, `missing arrival checkpoint for area ${area}`);
    assert.ok(
      save.receipts.commands.some(c => c.operation.kind === 'BUY_ITEM'),
      `area ${area} checkpoint must include BUY_ITEM commands`,
    );
    const encoded = encodeNecromanceSave(save);
    const decoded = decodeNecromanceSave(encoded);
    assert.equal(canonicalJson(decoded), canonicalJson(save), `area ${area} save must replay identically`);
  }
});
