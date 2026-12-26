import assert from 'node:assert/strict';
import test from 'node:test';
import { NECROMANCE_LATEST_EXECUTION_VERSION } from '@necromance/cardinal-engine';
import {
  abilityUnavailable, actorStats18, applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave,
  encodeNecromanceSave, formActionUnavailable, type NecromanceSave, type Operation,
} from '../index.js';

// These trials activate the form on the hero turn, before interrupt windows were introduced.
function start(pilot = true) {
  return createNecromanceGame({
    worldId: 'JOB_PILOT_TEST', seed: 20261220, rulesetVersion: pilot ? 'NB-SUPPLY-CONTACT-1.69.0' : NECROMANCE_LATEST_EXECUTION_VERSION,
    ...(pilot ? { purpose: 'JOB_PILOT' as const } : {}),
  });
}
function step(save: NecromanceSave, operation: Operation) {
  const i = save.revision + 1;
  return applyNecromanceCommand(save, { producerId: 'PILOT', actionSeq: i, commandId: `PILOT_${i}`, expectedRevision: i - 1, operation }).save;
}

function duel(save: NecromanceSave) {
  let current = step(save, { kind: 'JOB_PILOT_DUEL' });
  const definition = current.combat!.definition;
  const heroId = save.identity.protagonistId;
  const targetId = current.combat!.participants.find(p => p.role === 'ENEMY')!.id;
  for (let i = 0; i < 140 && current.combat!.phase !== 'SETTLED'; i++) {
    if (current.combat!.phase === 'AUTO_PENDING') {
      current = step(current, { kind: 'ADVANCE' });
      continue;
    }
    const { enemyIntent, form } = current.combat!.control!;
    const telegraph = Boolean(enemyIntent && !enemyIntent.broken);
    const activate = telegraph && form?.state.kind === 'READY' && !formActionUnavailable(current, 'ACTIVATE', 'NRA_DEMON_STRIKE');
    const strike = form?.state.kind === 'ACTIVE' && !abilityUnavailable(current, heroId, 'NRA_DEMON_STRIKE', targetId);
    const bind = telegraph && !abilityUnavailable(current, heroId, 'NRA_BIND', targetId);
    current = step(current, {
      kind: 'ACT_FORM', abilityId: activate || strike ? 'NRA_DEMON_STRIKE' : bind ? 'NRA_BIND' : 'NRA_HERO_ATTACK',
      targetId, mode: activate ? 'ACTIVATE' : 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {},
    });
  }
  assert.equal(current.combat!.outcome, 'VICTORY');
  return { current, definition };
}

test('pilot unlock, fixed inheritance, superior job, and actual combat/replay', () => {
  let save = start();
  const hero = save.identity.protagonistId;
  const startStats = actorStats18(save, hero);
  assert.throws(() => step(save, { kind: 'JOB_PILOT_CHANGE', jobId: 'BREAKER_KNIGHT' }), /JOB_PILOT_LOCKED/);
  const inBattle = step(save, { kind: 'JOB_PILOT_DUEL' });
  assert.throws(() => step(inBattle, { kind: 'JOB_PILOT_CHANGE', jobId: 'WARRIOR' }), /SAFE_POINT_REQUIRED/);
  for (let i = 1; i <= 3; i++) {
    save = duel(save).current;
    assert.equal(save.progression.jobPilot!.victories.WARRIOR, i);
    assert.equal(actorStats18(save, hero).patk, startStats.patk + 8);
    assert.equal(actorStats18(save, hero).maxHp, startStats.maxHp + (i === 3 ? 90 : 0));
  }
  const warrior = duel(save);
  assert.equal(warrior.current.progression.jobPilot!.victories.WARRIOR, 3);
  assert.equal(warrior.current.events.outbox.some(e => e.kind === 'JOB_PILOT_RESONANCE'), false);
  assert.ok(warrior.current.events.outbox.some(e => e.kind === 'FORM_CHANGED' && (e.payload.after as { kind: string }).kind === 'ACTIVE'));
  const promoted = step(save, { kind: 'JOB_PILOT_CHANGE', jobId: 'BREAKER_KNIGHT' });
  assert.deepEqual(promoted.inventory.resourcesByOwner[hero], save.inventory.resourcesByOwner[hero]);
  assert.equal(actorStats18(promoted, hero).maxHp, actorStats18(save, hero).maxHp);
  assert.ok(actorStats18(promoted, hero).patk > actorStats18(save, hero).patk);
  assert.ok(actorStats18(promoted, hero).pdef > actorStats18(save, hero).pdef);
  const knight = duel(promoted);
  assert.deepEqual(warrior.definition, knight.definition);
  assert.ok(knight.current.events.outbox.some(e => e.kind === 'JOB_PILOT_RESONANCE' && Number(e.payload.bonus) > 0 && e.payload.decisive === true));
  assert.equal(knight.current.progression.hero.level, save.progression.hero.level);
  assert.equal(knight.current.progression.necromancy.level, save.progression.hero.level);
  assert.deepEqual(knight.current.inventory.wallet, save.inventory.wallet);
  assert.equal(knight.current.ownership.opportunities.length, 0);
  const back = step(knight.current, { kind: 'JOB_PILOT_CHANGE', jobId: 'WARRIOR' });
  assert.deepEqual(actorStats18(back, hero), actorStats18(save, hero));
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(back)), back);
});

test('normal save has no pilot progression and rejects pilot entry', () => {
  const save = start(false);
  assert.equal(Object.hasOwn(save.progression, 'jobPilot'), false);
  assert.throws(() => step(save, { kind: 'JOB_PILOT_DUEL' }), /CAPABILITY_UNAVAILABLE/);
  assert.throws(() => step(save, { kind: 'JOB_PILOT_CHANGE', jobId: 'WARRIOR' }), /CAPABILITY_UNAVAILABLE/);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(save)), save);
});
