import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityUnavailable } from '../../packages/core-runtime/dist/index.js';
import { evaluateOpeningBalanceBattle } from '../../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { openingBalancePolicy } from '../../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalancePolicies.js';
import { OpeningBalanceRun } from '../../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceRoutes.js';
import { normalizeCondition, SUPPORTED_POLICIES } from '../measure-necromance-boss.mjs';
import { buildDirectStandardBossStart } from '../lib/compare-boss-policies.mjs';

// Audit frame for the orderUses=0 observation (D9 measure #550, D7 24,960
// battles): the standard loadout equips an order skill and casting it is
// legal and effective, but no pre-existing policy ever selects it. The new
// measurement-only 'order' policy casts it on a fixed cadence so the effect
// can be measured without changing any existing policy's behavior.
const RULESET = 'NB-SUPPLY-CONTACT-1.141.0';
const ENCOUNTER = 'ENC_HERO_STATUE_PLAZA_AREA_01_BOSS';
const JOB = { id: 'RIFT_KNIGHT', stars: 2, demon: true };

function bossStart() {
  return buildDirectStandardBossStart(ENCOUNTER, RULESET, 132, JOB);
}

test('standard loadout equips an order skill and casting it is legal only on deployed undead', () => {
  const { save, standard } = bossStart();
  const orderId = standard.loadout.find(id => id.endsWith('_ORDER'));
  assert.equal(orderId, 'NRA_BASIN_ORDER');
  const heroId = save.identity.protagonistId;
  const undead = save.combat.participants.filter(p => p.role === 'UNDEAD');
  const enemy = save.combat.participants.find(p => p.role === 'ENEMY');
  assert.equal(undead.length, 3);
  assert.equal(abilityUnavailable(save, heroId, orderId, undead[0].id, true, false), null);
  assert.equal(abilityUnavailable(save, heroId, orderId, enemy.id, true, false), 'INVALID_TARGET');
});

test('a forced order cast grants support, advances undead, restores SP, logs and counts', () => {
  const { save } = bossStart();
  const heroId = save.identity.protagonistId;
  const undead = save.combat.participants.filter(p => p.role === 'UNDEAD');
  // Make the advance and SP grant observable instead of capped at battle start.
  for (const u of undead) {
    u.nextAt = 30;
    save.inventory.resourcesByOwner[u.id].sp = 50;
  }
  const heroSpBefore = save.inventory.resourcesByOwner[heroId].sp;
  const heroSeq = save.combat.participants.find(p => p.id === heroId).opportunitySeq;
  const seqBefore = save.events.nextSeq;
  const run = new OpeningBalanceRun(save);
  run.send({ kind: 'ACT', abilityId: 'NRA_BASIN_ORDER', targetId: undead[0].id });
  const after = run.save;

  assert.equal(after.inventory.resourcesByOwner[heroId].sp, heroSpBefore - 20);
  const effects = after.combat.control.effects.filter(e => e.sourceAbilityId === 'NRA_BASIN_ORDER');
  assert.equal(effects.length, 3, 'rally order supports every living undead');
  for (const effect of effects) {
    assert.equal(effect.kind, 'SUPPORT');
    assert.ok(effect.power > 0);
    assert.equal(effect.expiresAtOpportunity, heroSeq + 1);
  }
  for (const u of after.combat.participants.filter(p => p.role === 'UNDEAD')) {
    assert.equal(u.nextAt, 12, 'nextAt advances by potency/1000-14 = 18 counts');
    assert.equal(after.inventory.resourcesByOwner[u.id].sp, 68, 'SP restores by the same 18');
  }
  const events = after.events.outbox.filter(e => e.seq >= seqBefore);
  const resolved = events.filter(e => e.kind === 'ACTION_RESOLVED' && e.payload.abilityId === 'NRA_BASIN_ORDER');
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].payload.spCost, 20);
  assert.equal(resolved[0].payload.effective, true);
  // The exact predicate scripts/measure-necromance-boss.mjs uses for orderUses.
  const orderUses = events.filter(
    e => e.kind === 'ACTION_RESOLVED' && typeof e.payload?.abilityId === 'string' && e.payload.abilityId.endsWith('_ORDER'),
  ).length;
  assert.equal(orderUses, 1);
});

test('order support is consumed by undead actions and expires at the next hero opportunity', () => {
  const { save } = bossStart();
  const heroId = save.identity.protagonistId;
  const undead = save.combat.participants.filter(p => p.role === 'UNDEAD');
  const run = new OpeningBalanceRun(save);
  run.send({ kind: 'ACT', abilityId: 'NRA_BASIN_ORDER', targetId: undead[0].id });
  assert.equal(run.save.combat.control.effects.filter(e => e.sourceAbilityId === 'NRA_BASIN_ORDER').length, 3);
  let undeadDamageWhileSupported = 0;
  for (let i = 0; i < 20 && run.save.combat.phase !== 'WAITING_INPUT'; i++) {
    const supported = run.save.combat.control.effects.some(e => e.sourceAbilityId === 'NRA_BASIN_ORDER');
    const seqBefore = run.save.events.nextSeq;
    run.send({ kind: 'ADVANCE' });
    if (supported) {
      undeadDamageWhileSupported += run.save.events.outbox
        .filter(e => e.seq >= seqBefore && e.kind === 'ACTION_RESOLVED' && undead.some(u => u.id === e.payload.actorId))
        .reduce((sum, e) => sum + (e.payload.damage ?? 0), 0);
    }
  }
  assert.equal(run.save.combat.phase, 'WAITING_INPUT');
  assert.equal(run.save.combat.activeId, heroId);
  assert.ok(undeadDamageWhileSupported > 0, 'undead act (and deal damage) while the support is active');
  assert.equal(
    run.save.combat.control.effects.filter(e => e.sourceAbilityId === 'NRA_BASIN_ORDER').length,
    0,
    'support expires when the hero opportunity it was bound to arrives',
  );
});

test('only the new order policy selects the order skill; existing policies never do', () => {
  assert.ok(SUPPORTED_POLICIES.includes('order'));
  const { save } = bossStart();
  const firstChoice = policy => openingBalancePolicy(policy)(structuredClone(save));
  assert.equal(firstChoice('order').abilityId, 'NRA_BASIN_ORDER');
  assert.equal(firstChoice('skill').abilityId, 'NRA_HERO_BREAK');
  assert.equal(firstChoice('spam').abilityId, 'NRA_HERO_ATTACK');
  for (const policy of ['reactive', 'mixed', 'guard']) {
    assert.ok(!String(firstChoice(policy).abilityId).endsWith('_ORDER'), policy);
  }
  const condition = normalizeCondition({
    ruleset: RULESET,
    encounterId: ENCOUNTER,
    route: { mode: 'standard', gears: ['budget-max'] },
    overrides: { job: JOB },
    seeds: { start: 132, count: 1 },
    policies: ['skill', 'spam', 'order'],
    outputDir: 'dist/tmp-order-policy',
  });
  assert.deepEqual(condition.policies, ['skill', 'spam', 'order']);
  assert.ok(condition.route.standard.loadout.includes('NRA_BASIN_ORDER'));
});

test('full battles: order policy uses orders, skill and spam use none', () => {
  const orderUsesFor = policy => {
    const { save } = bossStart();
    const { end, outcome, error } = evaluateOpeningBalanceBattle(save, policy);
    assert.equal(error, undefined);
    assert.ok(['VICTORY', 'DEFEAT'].includes(outcome), `${policy} outcome ${outcome}`);
    return end.events.outbox.filter(
      e => e.seq >= save.events.nextSeq && e.kind === 'ACTION_RESOLVED' &&
        typeof e.payload?.abilityId === 'string' && e.payload.abilityId.endsWith('_ORDER'),
    ).length;
  };
  assert.ok(orderUsesFor('order') > 0);
  assert.equal(orderUsesFor('skill'), 0);
  assert.equal(orderUsesFor('spam'), 0);
});

test('wolf dose-response compositions normalize as standard undead overrides', () => {
  const compositions = [
    ['NRS_SKELETON', 'NRS_SKELETON', 'NRS_SKELETON'],
    ['NRS_WOLF', 'NRS_SKELETON', 'NRS_SKELETON'],
    ['NRS_WOLF', 'NRS_WOLF', 'NRS_SKELETON'],
    ['NRS_WOLF', 'NRS_WOLF', 'NRS_WOLF'],
    ['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR'],
  ];
  for (const undeadSpecies of compositions) {
    const condition = normalizeCondition({
      ruleset: RULESET,
      encounterId: 'ENC_CN_DEPTH_7_MOTHER',
      route: { mode: 'standard', gears: ['budget-max'] },
      overrides: { job: JOB, undeadSpecies },
      seeds: { start: 132, count: 24 },
      policies: ['skill', 'order'],
      outputDir: 'dist/tmp-wolf-dose',
    });
    assert.deepEqual(condition.route.standard.undeadSpecies, undeadSpecies);
    assert.deepEqual(condition.tuning.overrides.undeadSpecies, undeadSpecies);
  }
});
