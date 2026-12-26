import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyStats18 } from '@necromance/cardinal-engine';
import {
  abilityUnavailable, actorStats18, applyJobStats, applyNecromanceCommand, canChangeNecromanceJob,
  createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave, formActionUnavailable, grantJobVictory,
  projectNecromanceResults, initialJobProgression, jobInheritedBps, jobStars, MemoryNecromanceAdapter, NecromanceSaveStore, type JobTrialEncounterId, type NecromanceSave, type Operation,
} from '../index.js';

// These trials activate the form on the hero turn, before interrupt windows were introduced.
function start(trial = true) {
  return createNecromanceGame({ worldId: 'JOB_TRIAL_TEST', seed: 20261220,
    rulesetVersion: trial ? 'NB-SUPPLY-CONTACT-1.69.0' : 'NB-SUPPLY-CONTACT-1.55.0',
    ...(trial ? { purpose: 'JOB_PROGRESSION_TRIAL' as const } : {}),
  });
}
function command(save: NecromanceSave, operation: Operation) {
  const n = save.revision + 1;
  return { producerId: 'PROGRESSION', actionSeq: n, commandId: 'PROGRESSION_' + n, expectedRevision: n - 1, operation };
}
const step = (save: NecromanceSave, operation: Operation) => applyNecromanceCommand(save, command(save, operation)).save;
const back = (save: NecromanceSave) => step(save, { kind: 'JOB_TRIAL_RETURN' });
function fight(save: NecromanceSave, encounter: JobTrialEncounterId, defend = false) {
  let current = step(save, { kind: 'JOB_TRIAL_BATTLE', encounter });
  const hero = save.identity.protagonistId;
  const targetId = current.combat!.participants.find(p => p.role === 'ENEMY')!.id;
  for (let i = 0; i < 220 && current.combat!.phase !== 'SETTLED'; i++) {
    if (current.combat!.phase === 'AUTO_PENDING') {
      current = step(current, { kind: 'ADVANCE' });
      continue;
    }
    const { enemyIntent, form } = current.combat!.control!;
    const telegraph = Boolean(enemyIntent && !enemyIntent.broken);
    const activate = !defend && telegraph && form?.state.kind === 'READY' && !formActionUnavailable(current, 'ACTIVATE', 'NRA_DEMON_STRIKE');
    const strike = form?.state.kind === 'ACTIVE' && !abilityUnavailable(current, hero, 'NRA_DEMON_STRIKE', targetId);
    const bind = telegraph && !abilityUnavailable(current, hero, 'NRA_BIND', targetId);
    const guard = defend && !abilityUnavailable(current, hero, 'NRA_HERO_GUARD', hero);
    current = step(current, {
      kind: 'ACT_FORM',
      abilityId: guard ? 'NRA_HERO_GUARD' : defend ? 'NRA_HERO_ATTACK' : activate || strike ? 'NRA_DEMON_STRIKE' : bind ? 'NRA_BIND' : 'NRA_HERO_ATTACK',
      targetId: guard ? hero : targetId, mode: activate ? 'ACTIVATE' : 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {},
    });
  }
  assert.equal(current.combat!.outcome, defend ? 'DEFEAT' : 'VICTORY');
  return current;
}
test('real fight and replay: first tier learns after return, gate opens only on return, 3+3+6 gives fixed inheritance', () => {
  const startSave = start();
  const hero = startSave.identity.protagonistId;
  const knight = { kind: 'JOB_CHANGE', jobId: 'BREAKER_KNIGHT' } as const;
  assert.throws(() => step(startSave, knight), /JOB_LOCKED/);
  const defeated = fight(startSave, 'GATE', true);
  assert.throws(() => step(defeated, { kind: 'JOB_TRIAL_BATTLE', encounter: 'GATE' }), /JOB_TRIAL_RETURN_REQUIRED/);
  assert.equal(back(defeated).progression.jobs!.gate, 1);
  const wonGate = fight(startSave, 'GATE');
  assert.deepEqual(wonGate.progression.jobs, startSave.progression.jobs);
  assert.throws(() => step(wonGate, knight), /SAFE_POINT_REQUIRED/);
  const unlocked = back(wonGate);
  assert.equal(unlocked.progression.jobs!.gate, 2);
  assert.equal(unlocked.progression.jobs!.current, 'WARRIOR');
  const victory = fight(unlocked, 'A');
  const event = victory.events.outbox.find(e => e.kind === 'JOB_MASTERY_EARNED')!;
  const battle = projectNecromanceResults(victory).lastBattle!;
  assert.deepEqual({...battle.mastery, encounterId: battle.encounterId}, event.payload);
  assert.equal(battle.mastery?.first, true);
  const warriorWon = back(victory);
  assert.equal(warriorWon.progression.jobs!.points.WARRIOR, 3);
  const promoted = step(unlocked, knight);
  assert.ok(actorStats18(promoted, hero).patk > actorStats18(warriorWon, hero).patk);
  let save = promoted;
  for (const [id, expected] of [['A', 3], ['B', 6], ['C', 12]] as const) {
    const won = fight(save, id);
    const last = won.receipts.commands.at(-1)!;
    assert.equal(applyNecromanceCommand(won, last).save, won);
    assert.equal(won.progression.jobs!.points.BREAKER_KNIGHT, expected);
    assert.throws(() => step(won, { kind: 'JOB_CHANGE', jobId: 'WARRIOR' }), /SAFE_POINT_REQUIRED/);
    save = back(won);
  }
  assert.equal(jobStars(save.progression.jobs!, 'BREAKER_KNIGHT'), 2);
  const reverted = step(save, { kind: 'JOB_CHANGE', jobId: 'WARRIOR' });
  assert.ok(actorStats18(reverted, hero).pdef > actorStats18(warriorWon, hero).pdef);
  assert.equal(actorStats18(reverted, hero).patk, actorStats18(warriorWon, hero).patk);
  assert.equal(reverted.progression.hero.level, startSave.progression.hero.level);
  assert.deepEqual(reverted.inventory.wallet, startSave.inventory.wallet);
  const restored = decodeNecromanceSave(encodeNecromanceSave(reverted));
  assert.deepEqual(restored, reverted);
  const other = step(restored, { kind: 'JOB_CHANGE', jobId: 'SOUL_MARSHAL' });
  assert.equal(back(fight(other, 'A')).progression.jobs!.points.SOUL_MARSHAL, 1);
});

test('fixed passives, capped mastery, prior frontier, repeat memory per job, and tier prerequisites', () => {
  const jobs = initialJobProgression();
  assert.equal(grantJobVictory(jobs, { group: 'X', band: 3, kind: 'NORMAL' }, 3), undefined);
  jobs.gate = 2;
  jobs.current = 'BREAKER_KNIGHT';
  assert.equal(grantJobVictory(jobs, { group: 'X', band: 1, kind: 'NORMAL' }, 3), undefined);
  assert.equal(grantJobVictory(jobs, { group: 'Y', band: 4, kind: 'NORMAL' }, 3), undefined);
  assert.equal(grantJobVictory(jobs, { group: 'X', band: 2, kind: 'NORMAL' }, 3)?.points, 3);
  jobs.firstGroups.push('A', 'B', 'C');
  assert.deepEqual(['A', 'B', 'A', 'C', 'A'].map(group => grantJobVictory(jobs, { group, band: 3, kind: 'NORMAL' }, 3)?.points ?? 0), [1, 1, 0, 1, 1]);
  jobs.current = 'SOUL_MARSHAL';
  assert.equal(grantJobVictory(jobs, { group: 'A', band: 3, kind: 'NORMAL' }, 3)?.points, 1);
  jobs.current = 'BREAKER_KNIGHT';
  jobs.points.BREAKER_KNIGHT = 127;
  assert.equal(grantJobVictory(jobs, { group: 'LAST', band: 3, kind: 'BOSS' }, 3)?.points, 1);
  assert.equal(grantJobVictory(jobs, { group: 'CAPPED', band: 3, kind: 'BOSS' }, 3), undefined);
  assert.ok(jobs.firstGroups.includes('CAPPED'));
  assert.equal(canChangeNecromanceJob(jobs, 'RIFT_KNIGHT'), false);
  jobs.gate = 3;
  assert.equal(canChangeNecromanceJob(jobs, 'RIFT_KNIGHT'), true);
  assert.equal(canChangeNecromanceJob(jobs, 'OATH_HERO'), false);
  jobs.points.SOUL_MARSHAL = 44;
  assert.equal(canChangeNecromanceJob(jobs, 'OATH_HERO'), true);
  jobs.points = { BREAKER_KNIGHT: 68, SOUL_MARSHAL: 68, OATH_HERO: 80, RIFT_KNIGHT: 80, GHOST_GENERAL: 80 };
  assert.deepEqual(jobInheritedBps(jobs), { maxHp: 600, maxSp: 200, patk: 400, matk: 200, pdef: 400, mdef: 400 });
  const base = { ...emptyStats18(), maxHp: 999, maxSp: 12, patk: 99 };
  const equipped = { ...base, patk: 999, spRegen: 6 };
  jobs.current = "WARDEN";
  assert.equal(applyJobStats(equipped, base, jobs).patk, 1002);
  assert.equal(applyJobStats(equipped, base, jobs).maxSp, 13);
  assert.equal(applyJobStats(equipped, base, jobs).spRegen, 6);
});
test('legacy supply 1.55.0 neither unlocks the trial nor changes its legacy saves', () => {
  const original = start(false);
  assert.equal(original.progression.jobs, undefined);
  assert.throws(() => step(original, { kind: 'JOB_TRIAL_BATTLE', encounter: 'GATE' }), /CAPABILITY_UNAVAILABLE/);
  assert.throws(() => step(original, { kind: 'JOB_CHANGE', jobId: 'WARRIOR' }), /CAPABILITY_UNAVAILABLE/);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(original)), original);
});

test('normal save store rejects creating or importing isolated job trials', async () => {
  const store = new NecromanceSaveStore(new MemoryNecromanceAdapter());
  await assert.rejects(store.start(start().receipts.initial), /TRIAL_NOT_NORMAL_SAVE/);
  await assert.rejects(store.import(encodeNecromanceSave(start())), /TRIAL_NOT_NORMAL_SAVE/);
  assert.equal(store.hasStoredSave(), false);
});

test('normal edition needs the depth boss as well as a return, learns once and allows base changes', () => {
  let save = step(createNecromanceGame({ rulesetVersion: 'NB-SUPPLY-CONTACT-1.56.0', worldId: 'JOB_NORMAL', seed: 42 }), { kind: 'OPENING_BEGIN' });
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(save)), save);
  assert.throws(() => step(save, { kind: 'JOB_CHANGE', jobId: 'MAGE' }), /JOB_LOCKED/);
  // Stand in for the completed depth, before the next base command.
  Object.assign(save.openingProgress!.board.definitionAreas as object, {
    BOTTOM_COURT_AREA_07: { cleared: true, returnedAfterClear: true },
  });
  save = step(save, { kind: 'WORLD_SET_PAUSE', paused: true });
  assert.equal(save.progression.jobs!.gate, 1);
  save.story!.encounters.judge = { definitionId: 'ENC_BC_DEPTH_2_JUDGE', instanceId: 'judge',
    scope: 'REPEATABLE_EXPLORATION', ownerId: save.identity.protagonistId, occurrence: 1,
    siteId: 'D1_ENTRY', outcome: 'VICTORY', resultId: 'victory', opportunityId: null };
  delete save.progression.jobs;
  save = step(save, { kind: 'WORLD_SET_PAUSE', paused: false });
  assert.equal(save.progression.formLearning?.scope, 'JOB_TIER_UNLOCKED');
  assert.equal(save.progression.jobs?.gate, 2);
  save = step(save, { kind: 'JOB_CHANGE', jobId: 'MAGE' });
  assert.equal(save.progression.jobs!.current, 'MAGE');
  assert.equal(save.events.outbox.filter(e => e.kind === 'JOB_TIER_UNLOCKED').length, 1);
  assert.throws(() => step(save, { kind: 'JOB_CHANGE', jobId: 'RIFT_KNIGHT' }), /JOB_LOCKED/);
});

test('upgrade from supply 1.55.0 to 1.56.0 initializes jobs without changing the old save', () => {
  const original = step(start(false), { kind: 'OPENING_BEGIN' });
  const bytes = encodeNecromanceSave(original);
  const upgraded = step(original, { kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-SUPPLY-CONTACT-1.56.0' });
  assert.deepEqual(encodeNecromanceSave(original), bytes);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(upgraded)).progression.jobs, initialJobProgression());
});

test('stars six and seven raise only the current primary bonus', () => {
  const jobs = initialJobProgression();
  jobs.gate = 2;
  jobs.current = 'BREAKER_KNIGHT';
  const stats = { ...emptyStats18(), patk: 100, pdef: 100 };
  for (const [points, attack] of [[68, 114], [96, 115], [128, 116]]) {
    jobs.points.BREAKER_KNIGHT = points;
    assert.equal(applyJobStats(stats, stats, jobs).patk, attack);
    assert.equal(applyJobStats(stats, stats, jobs).pdef, 108);
    assert.deepEqual(jobInheritedBps(jobs), { pdef: 200, patk: 200 });
  }
});
