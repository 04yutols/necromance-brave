import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NecromanceExecutionRules,
  demonFormJobSkillsForVersion,
  necromanceBattleCues,
  necromanceDemonFormJobAbilityIdsForJob,
  necromanceDemonFormJobSkillSpec,
  necromanceDemonFormJobSkillsForVersion,
} from '@necromance/cardinal-engine';
import {
  COMMON_DEMON_FORM_ABILITIES,
  abilityUnavailable,
  activeFormActivationWindow,
  allowedDemonFormAbilitiesForSave,
  applyNecromanceCommand,
  createNecromanceGame,
  currentActiveDemonFormAbilities,
  decodeNecromanceSave,
  encodeNecromanceSave,
  formActionUnavailable,
  previewNecromanceCombatOrder,
  previewNecromanceTacticalAction,
  type Command,
  type NecromanceJobId,
  type NecromanceSave,
  type Operation,
} from '../index.js';

const LEGACY_LATEST = 'NB-SUPPLY-CONTACT-1.69.0';
const TRIAL_VERSION = NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION;

const FOUR_JOBS: readonly NecromanceJobId[] = ['BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER'];

function createTrialRunner(
  worldId: string,
  seed = 20261225,
  jobId: NecromanceJobId = 'BREAKER_KNIGHT',
  deployUndead = true,
) {
  let s = createNecromanceGame({
    worldId,
    seed,
    rulesetVersion: TRIAL_VERSION,
    purpose: 'DEMON_FORM_TRIAL',
  });
  const send = (operation: Operation, producerId = 'JOB_SKILL_TEST') => {
    const seq = (s.receipts.byProducer[producerId]?.highWater ?? 0) + 1;
    const cmd: Command = {
      producerId,
      actionSeq: seq,
      commandId: `${worldId}_${producerId}_${seq}`,
      expectedRevision: s.revision,
      operation,
    };
    const res = applyNecromanceCommand(s, cmd);
    s = res.save;
    return { command: cmd, result: res.result };
  };
  if (jobId !== s.progression.jobs!.current) {
    send({ kind: 'JOB_CHANGE', jobId });
  }
  if (!deployUndead) {
    send({ kind: 'PREPARE', deployedIds: [], core: s.progression.core });
  }
  const act = (
    abilityId: string,
    targetId: string,
    mode: 'NONE' | 'ACTIVATE' | 'DISMISS' = 'NONE',
  ) => send({
    kind: 'ACT_FORM',
    abilityId,
    targetId,
    mode,
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  });
  const stepAuto = (passWindows = false, limit = 200) => {
    let n = 0;
    while (s.combat && (s.combat.phase === 'AUTO_PENDING' || (passWindows && s.combat.phase === 'FORM_WINDOW'))) {
      assert.ok(++n < limit, 'stepAuto exceeded guard');
      if (s.combat.phase === 'FORM_WINDOW') {
        const win = activeFormActivationWindow(s)!;
        send({ kind: 'FORM_PASS', windowId: win.windowId });
      } else {
        send({ kind: 'ADVANCE' });
      }
    }
  };
  return {
    get s() { return s; },
    set s(next: NecromanceSave) { s = next; },
    send,
    act,
    stepAuto,
    heroId: () => s.identity.protagonistId,
    enemyId: () => s.combat!.participants.find(p => p.role === 'ENEMY')!.id,
    undeadIds: () => s.combat!.participants.filter(p => p.role === 'UNDEAD').map(p => p.id),
    participant: (id: string) => s.combat!.participants.find(p => p.id === id)!,
    form: () => s.combat!.control!.form!,
    phase: () => s.combat!.phase,
    lastResolved: () => s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!,
  };
}

/**
 * Enters Boss battle 'C', fills HERO + NECROMANCY preparation marks, and activates Demon Form
 * (either via FORM_WINDOW interrupt or HERO_TURN window), leaving hero at WAITING_INPUT + ACTIVE.
 */
function reachActiveDemonForm(
  worldId: string,
  jobId: NecromanceJobId,
  options: { seed?: number; deployUndead?: boolean; wantEnemyOmen?: boolean } = {},
) {
  const r = createTrialRunner(worldId, options.seed ?? 20261225, jobId, options.deployUndead ?? true);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepAuto(true);
  const hero = r.heroId();
  const enemy = r.enemyId();

  // Fill HERO mark with normal attack, then NECROMANCY mark with NRA_BIND.
  r.act('NRA_HERO_ATTACK', enemy);
  r.stepAuto(true);

  for (let i = 0; i < 6; i++) {
    const formState = r.form().state;
    if (formState.kind !== 'PREPARING') break;
    assert.equal(r.phase(), 'WAITING_INPUT');
    if (!formState.necromancyActionId) {
      r.act('NRA_BIND', enemy);
    } else {
      r.act('NRA_HERO_ATTACK', enemy);
    }
    if (r.phase() === 'AUTO_PENDING') {
      // Stop at FORM_WINDOW if it opens after READY.
      r.stepAuto(false);
    }
  }

  // If we need an active enemy omen and don't have one yet, pass windows / take light turns until enemy prepares omen.
  if (options.wantEnemyOmen) {
    let guard = 0;
    while (
      r.s.combat &&
      r.s.combat.phase !== 'SETTLED' &&
      !(r.s.combat.control!.enemyIntent && !r.s.combat.control!.enemyIntent.broken) &&
      ++guard < 40
    ) {
      if (r.s.combat.phase === 'FORM_WINDOW') {
        const win = activeFormActivationWindow(r.s)!;
        if (win.trigger === 'OMEN_BEFORE_RESOLVE') break;
        r.send({ kind: 'FORM_PASS', windowId: win.windowId });
        r.stepAuto(false);
      } else if (r.s.combat.phase === 'AUTO_PENDING') {
        r.stepAuto(false);
      } else if (r.s.combat.phase === 'WAITING_INPUT') {
        r.act('NRA_HERO_ATTACK', enemy);
        r.stepAuto(false);
      }
    }
  }

  // Activate Demon Form from whichever legal activation window we are at (FORM_WINDOW or HERO_TURN).
  if (r.form().state.kind === 'READY') {
    const win = activeFormActivationWindow(r.s);
    assert.ok(win, 'Expected a legal form activation window');
    r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
  }
  assert.equal(r.form().state.kind, 'ACTIVE');
  assert.equal(r.s.combat!.phase, 'WAITING_INPUT');
  assert.equal(r.s.combat!.activeId, hero);
  return r;
}

test('versioned catalog metadata, provisional tags, and 1.69.0 isolation', () => {
  const trialCatalog = necromanceDemonFormJobSkillsForVersion(TRIAL_VERSION);
  assert.equal(trialCatalog.provisionalTag, 'P0_PROVISIONAL_JOB_SKILL');
  assert.equal(trialCatalog.sharedOmenDelayCap, 1);
  assert.equal(trialCatalog.skills.length, 5);
  assert.ok(trialCatalog.skills.every(skill => skill.provisional === true));

  assert.equal(demonFormJobSkillsForVersion(LEGACY_LATEST), undefined);
  assert.deepEqual(necromanceDemonFormJobSkillsForVersion(LEGACY_LATEST).skills, []);

  const legacyAbilities = NecromanceExecutionRules.availableAbilityIds(LEGACY_LATEST);
  const trialAbilities = NecromanceExecutionRules.availableAbilityIds(TRIAL_VERSION);
  for (const skill of trialCatalog.skills) {
    assert.equal(legacyAbilities.includes(skill.abilityId), false);
    assert.equal(trialAbilities.includes(skill.abilityId), true);
  }
  // Common legacy demon skills are preserved in PR B.
  for (const commonId of COMMON_DEMON_FORM_ABILITIES) {
    assert.equal(trialAbilities.includes(commonId), true);
  }
  // Legacy version rejects DEMON_FORM_TRIAL creation.
  assert.throws(
    () => createNecromanceGame({ worldId: 'LEGACY_REJECT', seed: 1, rulesetVersion: LEGACY_LATEST, purpose: 'DEMON_FORM_TRIAL' }),
    /INVALID_PURPOSE/,
  );
});

test('all 4 jobs match exact ACTIVE ability set and reject non-active, wrong-job, dismissed, and inherited attempts', () => {
  const allJobSkillIds = necromanceDemonFormJobSkillsForVersion(TRIAL_VERSION).skills.map(s => s.abilityId);

  for (const jobId of FOUR_JOBS) {
    const expectedJobIds = [...necromanceDemonFormJobAbilityIdsForJob(TRIAL_VERSION, jobId)];
    assert.ok(expectedJobIds.length >= 1, `Expected job skills for ${jobId}`);

    // 1. Before ACTIVE (PREPARING): direct command rejected with FORM_REQUIRED.
    const rPrep = createTrialRunner(`JOB_PREP_${jobId}`, 101, jobId, true);
    rPrep.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
    rPrep.stepAuto(true);
    assert.equal(rPrep.form().state.kind, 'PREPARING');
    assert.deepEqual(currentActiveDemonFormAbilities(rPrep.s), []);
    for (const id of expectedJobIds) {
      const target = necromanceDemonFormJobSkillSpec(TRIAL_VERSION, id)!.target === 'DEPLOYED_UNDEAD'
        ? rPrep.undeadIds()[0]
        : necromanceDemonFormJobSkillSpec(TRIAL_VERSION, id)!.target === 'ALLY'
          ? rPrep.heroId()
          : rPrep.enemyId();
      assert.equal(abilityUnavailable(rPrep.s, rPrep.heroId(), id, target), 'FORM_REQUIRED');
      assert.throws(() => rPrep.act(id, target), /FORM_REQUIRED/);
    }

    // 2. While ACTIVE: allowed set matches definition; other jobs rejected with WRONG_JOB even with direct command.
    const r = reachActiveDemonForm(`JOB_ACTIVE_${jobId}`, jobId, { seed: 202, deployUndead: true });
    assert.deepEqual(
      currentActiveDemonFormAbilities(r.s),
      [...expectedJobIds, ...COMMON_DEMON_FORM_ABILITIES],
    );
    assert.deepEqual(
      allowedDemonFormAbilitiesForSave(r.s),
      [...expectedJobIds, ...COMMON_DEMON_FORM_ABILITIES],
    );

    // Grant max mastery points on all OTHER jobs to prove demon skills are NEVER inherited.
    for (const otherJob of FOUR_JOBS) {
      if (otherJob !== jobId) r.s.progression.jobs!.points[otherJob] = 128;
    }

    for (const id of allJobSkillIds) {
      const spec = necromanceDemonFormJobSkillSpec(TRIAL_VERSION, id)!;
      const target = spec.target === 'DEPLOYED_UNDEAD'
        ? r.undeadIds()[0]
        : spec.target === 'ALLY'
          ? r.heroId()
          : r.enemyId();
      if (spec.jobId === jobId) {
        assert.equal(abilityUnavailable(r.s, r.heroId(), id, target), null);
        // DISMISS with a demon job skill is rejected.
        assert.equal(formActionUnavailable(r.s, 'DISMISS', id), 'INVALID_DISMISSAL');
      } else {
        assert.equal(abilityUnavailable(r.s, r.heroId(), id, target), 'WRONG_JOB');
        assert.throws(() => r.act(id, target), /WRONG_JOB/);
      }
    }

    // 3. After DISMISS (RECOVERING): own job skill rejected with FORM_REQUIRED.
    r.act('NRA_HERO_ATTACK', r.enemyId(), 'DISMISS');
    r.stepAuto(true);
    if (r.s.combat!.phase === 'WAITING_INPUT') {
      assert.equal(r.form().state.kind, 'RECOVERING');
      assert.deepEqual(currentActiveDemonFormAbilities(r.s), []);
      const firstOwn = expectedJobIds[0];
      const spec = necromanceDemonFormJobSkillSpec(TRIAL_VERSION, firstOwn)!;
      const target = spec.target === 'DEPLOYED_UNDEAD'
        ? r.undeadIds()[0]
        : spec.target === 'ALLY'
          ? r.heroId()
          : r.enemyId();
      assert.equal(abilityUnavailable(r.s, r.heroId(), firstOwn, target), 'FORM_REQUIRED');
      assert.throws(() => r.act(firstOwn, target), /FORM_REQUIRED/);
    }
  }
});

test('BREAKER_KNIGHT: Rift Greatsword chips break heavily and grants one-use follow-up bonus only when hero breaks omen', () => {
  const r = reachActiveDemonForm('BK_RIFT_TEST', 'BREAKER_KNIGHT', { seed: 303, deployUndead: true, wantEnemyOmen: true });
  const hero = r.heroId();
  const enemy = r.enemyId();
  const undead = r.undeadIds()[0];
  const intent = r.s.combat!.control!.enemyIntent!;
  assert.ok(intent && !intent.broken && intent.breakThreshold !== undefined);

  // Case A: Non-break hit does NOT grant follow-up bonus.
  const rNoBreak = structuredClone(r.s);
  rNoBreak.combat!.control!.enemyIntent!.breakGauge = 0;
  rNoBreak.combat!.control!.enemyIntent!.breakThreshold = 9999;
  const noBreakAction: Operation = {
    kind: 'ACT_FORM',
    abilityId: 'NRA_DEMON_JOB_RIFT_GREATSWORD',
    targetId: enemy,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  };
  const noBreakRes = applyNecromanceCommand(rNoBreak, {
    producerId: 'BK_NOBREAK',
    actionSeq: 1,
    commandId: 'BK_NOBREAK_1',
    expectedRevision: rNoBreak.revision,
    operation: noBreakAction,
  }).save;
  assert.equal(noBreakRes.combat!.control!.enemyIntent!.broken, false);
  assert.equal(noBreakRes.combat!.control!.demonJobFollowUp ?? null, null);
  // Break gauge increased by actual damage + 25% of threshold.
  const noBreakResolved = noBreakRes.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
  const expectedBonus = Math.floor(9999 * 2500 / 10000);
  assert.equal(
    noBreakRes.combat!.control!.enemyIntent!.breakGauge,
    Number(noBreakResolved.payload.damage) + expectedBonus,
  );

  // Case B: Hero breaks omen with Rift Greatsword -> grants follow-up bonus once per omenId, forecast matches execution.
  const threshold = intent.breakThreshold!;
  intent.breakGauge = Math.max(0, threshold - 1);
  const forecast = previewNecromanceTacticalAction(r.s, noBreakAction as Extract<Operation, { kind: 'ACT_FORM' }>);
  assert.ok(forecast);
  assert.equal(forecast.interrupted, true);
  assert.equal(forecast.riftFollowUpGranted, true);

  const res = applyNecromanceCommand(r.s, {
    producerId: 'BK_BREAK',
    actionSeq: 1,
    commandId: 'BK_BREAK_1',
    expectedRevision: r.s.revision,
    operation: noBreakAction,
  }).save;
  assert.equal(res.inventory.resourcesByOwner[hero].sp, forecast.spAfter);
  assert.equal(res.combat!.control!.enemyIntent!.broken, true);
  assert.ok(res.combat!.control!.demonJobFollowUp);
  assert.equal(res.combat!.control!.demonJobFollowUp!.bonusBps, 3500);
  const omenId = res.combat!.control!.demonJobFollowUp!.omenId;
  assert.ok(res.combat!.control!.form!.consumedFollowUpOmenIds!.includes(omenId));

  // Verify next ally DAMAGE consumes follow-up bonus, and a second attack does NOT get it again.
  const withFollowUp = structuredClone(res);
  // Make undead act next and attack enemy; compare damage against identical state without demonJobFollowUp.
  withFollowUp.combat!.control!.breakWeakPoint = null;
  const uParticipant = withFollowUp.combat!.participants.find(p => p.id === undead)!;
  const eParticipant = withFollowUp.combat!.participants.find(p => p.id === enemy)!;
  const hParticipant = withFollowUp.combat!.participants.find(p => p.id === hero)!;
  uParticipant.nextAt = withFollowUp.combat!.count + 1;
  eParticipant.nextAt = withFollowUp.combat!.count + 50;
  hParticipant.nextAt = withFollowUp.combat!.count + 40;
  withFollowUp.combat!.activeId = undead;
  withFollowUp.combat!.phase = 'AUTO_PENDING';

  const withoutFollowUp = structuredClone(withFollowUp);
  withoutFollowUp.combat!.control!.demonJobFollowUp = null;

  const boostedAfter = applyNecromanceCommand(withFollowUp, {
    producerId: 'BK_FU_1',
    actionSeq: 1,
    commandId: 'BK_FU_1',
    expectedRevision: withFollowUp.revision,
    operation: { kind: 'ADVANCE' },
  }).save;
  const plainAfter = applyNecromanceCommand(withoutFollowUp, {
    producerId: 'BK_PLAIN_1',
    actionSeq: 1,
    commandId: 'BK_PLAIN_1',
    expectedRevision: withoutFollowUp.revision,
    operation: { kind: 'ADVANCE' },
  }).save;

  const boostedEvt = boostedAfter.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
  const plainEvt = plainAfter.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
  assert.equal(boostedEvt.payload.followUpTriggeredBps, 3500);
  assert.ok(Number(boostedEvt.payload.damage) > Number(plainEvt.payload.damage));
  // Consumed after 1 attack!
  assert.equal(boostedAfter.combat!.control!.demonJobFollowUp, null);

  // Case C: Voluntary DISMISS clears unconsumed follow-up effect (no permanent persistence).
  const toDismiss = structuredClone(res);
  toDismiss.combat!.activeId = hero;
  toDismiss.combat!.phase = 'WAITING_INPUT';
  const dismissed = applyNecromanceCommand(toDismiss, {
    producerId: 'BK_DISMISS',
    actionSeq: 1,
    commandId: 'BK_DISMISS_1',
    expectedRevision: toDismiss.revision,
    operation: {
      kind: 'ACT_FORM',
      abilityId: 'NRA_HERO_ATTACK',
      targetId: enemy,
      mode: 'DISMISS',
      strikeBinding: 'KEEP',
      directive: null,
      policyChanges: {},
    },
  }).save;
  assert.equal(dismissed.combat!.control!.demonJobFollowUp, null);
});

test('SOUL_MARSHAL: Nether Decree enhances next undead attack without extra turn, non-stacking, finite expiry; Soul Bolt works solo', () => {
  const r = reachActiveDemonForm('SM_TEST', 'SOUL_MARSHAL', { seed: 404, deployUndead: true });
  const hero = r.heroId();
  const enemy = r.enemyId();
  const undead = r.undeadIds()[0];
  const undeadBeforeNextAt = r.participant(undead).nextAt;

  // Invalid targets for Nether Decree: hero and enemy rejected.
  assert.equal(abilityUnavailable(r.s, hero, 'NRA_DEMON_JOB_NETHER_DECREE', hero), 'INVALID_TARGET');
  assert.equal(abilityUnavailable(r.s, hero, 'NRA_DEMON_JOB_NETHER_DECREE', enemy), 'INVALID_TARGET');

  // Forecast matches actual execution.
  const decreeOp: Extract<Operation, { kind: 'ACT_FORM' }> = {
    kind: 'ACT_FORM',
    abilityId: 'NRA_DEMON_JOB_NETHER_DECREE',
    targetId: undead,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  };
  const preview = previewNecromanceTacticalAction(r.s, decreeOp);
  assert.ok(preview);

  r.send(decreeOp);
  assert.equal(r.s.inventory.resourcesByOwner[hero].sp, preview.spAfter);
  // Undead nextAt was NOT advanced (no immediate extra turn!).
  assert.equal(r.participant(undead).nextAt, undeadBeforeNextAt);
  const decreeEffects = r.s.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_NETHER_DECREE');
  assert.equal(decreeEffects.length, 1);
  assert.equal(decreeEffects[0].attackBonusBps, 4000);
  assert.equal(decreeEffects[0].consumeOnAttack, true);

  // Compare undead's next attack with vs without Nether Decree.
  const withDecree = structuredClone(r.s);
  withDecree.combat!.participants.find(p => p.id === undead)!.nextAt = withDecree.combat!.count + 1;
  withDecree.combat!.participants.find(p => p.id === enemy)!.nextAt = withDecree.combat!.count + 50;
  withDecree.combat!.participants.find(p => p.id === hero)!.nextAt = withDecree.combat!.count + 40;
  withDecree.combat!.activeId = undead;
  withDecree.combat!.phase = 'AUTO_PENDING';
  const withoutDecree = structuredClone(withDecree);
  withoutDecree.combat!.control!.effects = withoutDecree.combat!.control!.effects.filter(
    e => e.sourceAbilityId !== 'NRA_DEMON_JOB_NETHER_DECREE',
  );

  const boosted = applyNecromanceCommand(withDecree, {
    producerId: 'SM_BOOST',
    actionSeq: 1,
    commandId: 'SM_BOOST_1',
    expectedRevision: withDecree.revision,
    operation: { kind: 'ADVANCE' },
  }).save;
  const plain = applyNecromanceCommand(withoutDecree, {
    producerId: 'SM_PLAIN',
    actionSeq: 1,
    commandId: 'SM_PLAIN_1',
    expectedRevision: withoutDecree.revision,
    operation: { kind: 'ADVANCE' },
  }).save;
  const boostedEvt = boosted.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
  const plainEvt = plain.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
  assert.equal(boostedEvt.payload.decreeTriggeredBps, 4000);
  assert.ok(Number(boostedEvt.payload.damage) > Number(plainEvt.payload.damage));
  // Consumed after undead's attack.
  assert.equal(boosted.combat!.control!.effects.some(e => e.sourceAbilityId === 'NRA_DEMON_JOB_NETHER_DECREE'), false);

  // Non-stacking check: casting Nether Decree a second time keeps exactly 1 effect.
  const stackFixture = structuredClone(r.s);
  stackFixture.combat!.activeId = hero;
  stackFixture.combat!.phase = 'WAITING_INPUT';
  const afterSecond = applyNecromanceCommand(stackFixture, {
    producerId: 'SM_STACK',
    actionSeq: 1,
    commandId: 'SM_STACK_1',
    expectedRevision: stackFixture.revision,
    operation: decreeOp,
  }).save;
  assert.equal(
    afterSecond.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_NETHER_DECREE').length,
    1,
  );

  // Dead undead target is rejected with TARGET_UNAVAILABLE.
  const deadUndeadFixture = structuredClone(r.s);
  deadUndeadFixture.inventory.resourcesByOwner[undead].hp = 0;
  assert.equal(abilityUnavailable(deadUndeadFixture, hero, 'NRA_DEMON_JOB_NETHER_DECREE', undead), 'TARGET_UNAVAILABLE');

  // Solo SOUL_MARSHAL (0 undead): Nether Decree unavailable, Soul Bolt fully usable!
  const rSolo = reachActiveDemonForm('SM_SOLO', 'SOUL_MARSHAL', { seed: 405, deployUndead: false });
  assert.equal(rSolo.undeadIds().length, 0);
  assert.equal(abilityUnavailable(rSolo.s, rSolo.heroId(), 'NRA_DEMON_JOB_NETHER_DECREE', rSolo.heroId()), 'INVALID_TARGET');
  assert.equal(abilityUnavailable(rSolo.s, rSolo.heroId(), 'NRA_DEMON_JOB_SOUL_BOLT', rSolo.enemyId()), null);
  const boltOp: Extract<Operation, { kind: 'ACT_FORM' }> = {
    kind: 'ACT_FORM',
    abilityId: 'NRA_DEMON_JOB_SOUL_BOLT',
    targetId: rSolo.enemyId(),
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  };
  const boltPreview = previewNecromanceTacticalAction(rSolo.s, boltOp);
  assert.ok(boltPreview);
  rSolo.send(boltOp);
  assert.equal(rSolo.s.inventory.resourcesByOwner[rSolo.heroId()].sp, boltPreview.spAfter);
  assert.ok(Number(rSolo.lastResolved().payload.damage) > 0);
  // Full replay round-trip passes.
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rSolo.s)), rSolo.s);
});

test('WEDGE: Eclipse Wedge delays enemy omen once per omenId, shares delay cap with NRA_BIND, and prevents infinite delay loops', () => {
  const r = reachActiveDemonForm('WEDGE_TEST', 'WEDGE', { seed: 505, deployUndead: true, wantEnemyOmen: true });
  const hero = r.heroId();
  const enemy = r.enemyId();
  const intent = r.s.combat!.control!.enemyIntent!;
  assert.ok(intent && !intent.broken && intent.breakThreshold !== undefined);

  // Ensure enemy is not interrupt-immune and won't break on the first wedge so we can test double delay on the SAME omen.
  r.s.combat!.control!.interruptImmuneUntil = 0;
  intent.breakGauge = 0;
  intent.breakThreshold = 500;
  const originalResolveAt = intent.resolveAt;
  const originalEnemyNextAt = r.participant(enemy).nextAt;

  const wedgeOp: Extract<Operation, { kind: 'ACT_FORM' }> = {
    kind: 'ACT_FORM',
    abilityId: 'NRA_DEMON_JOB_ECLIPSE_WEDGE',
    targetId: enemy,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  };
  const preview1 = previewNecromanceTacticalAction(r.s, wedgeOp);
  assert.ok(preview1);
  assert.equal(preview1.delayedCounts, 16);
  assert.equal(preview1.delayCapped, undefined);

  const after1 = applyNecromanceCommand(r.s, {
    producerId: 'WEDGE_1',
    actionSeq: 1,
    commandId: 'WEDGE_1',
    expectedRevision: r.s.revision,
    operation: wedgeOp,
  }).save;
  assert.equal(after1.inventory.resourcesByOwner[hero].sp, preview1.spAfter);
  assert.equal(after1.combat!.control!.enemyIntent!.resolveAt, originalResolveAt + 16);
  assert.equal(after1.combat!.participants.find(p => p.id === enemy)!.nextAt, originalEnemyNextAt + 16);
  const expectedBreakChip = Math.floor(500 * 2000 / 10000);
  assert.equal(after1.combat!.control!.enemyIntent!.breakGauge, expectedBreakChip);
  assert.equal(preview1.breakRemoved, expectedBreakChip);

  // High-speed second cast on the SAME omen (even after interruptImmuneUntil expires!): MUST NOT delay again!
  const fastChain = structuredClone(after1);
  fastChain.combat!.activeId = hero;
  fastChain.combat!.phase = 'WAITING_INPUT';
  fastChain.combat!.control!.interruptImmuneUntil = 0;
  fastChain.combat!.control!.form!.state = { kind: 'ACTIVE', activationResultId: 'test', remainingOpportunities: 2 };
  const preview2 = previewNecromanceTacticalAction(fastChain, wedgeOp);
  assert.ok(preview2);
  assert.equal(preview2.delayCapped, true);
  assert.equal(preview2.delayedCounts, undefined);

  const after2 = applyNecromanceCommand(fastChain, {
    producerId: 'WEDGE_2',
    actionSeq: 1,
    commandId: 'WEDGE_2',
    expectedRevision: fastChain.revision,
    operation: wedgeOp,
  }).save;
  assert.equal(after2.combat!.control!.enemyIntent!.resolveAt, originalResolveAt + 16);
  assert.equal(after2.combat!.participants.find(p => p.id === enemy)!.nextAt, originalEnemyNextAt + 16);
  assert.equal(after2.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!.payload.delayCapped, true);
  // Still chips break gauge.
  assert.equal(after2.combat!.control!.enemyIntent!.breakGauge, expectedBreakChip * 2);

  // Shared cap check: NRA_BIND on the same already-delayed omen also cannot delay again!
  const bindAfterWedge = applyNecromanceCommand(fastChain, {
    producerId: 'WEDGE_BIND',
    actionSeq: 1,
    commandId: 'WEDGE_BIND_1',
    expectedRevision: fastChain.revision,
    operation: {
      kind: 'ACT_FORM',
      abilityId: 'NRA_BIND',
      targetId: enemy,
      mode: 'NONE',
      strikeBinding: 'KEEP',
      directive: null,
      policyChanges: {},
    },
  }).save;
  assert.equal(bindAfterWedge.combat!.control!.enemyIntent!.resolveAt, originalResolveAt + 16);
  assert.equal(bindAfterWedge.combat!.participants.find(p => p.id === enemy)!.nextAt, originalEnemyNextAt + 16);
  assert.equal(bindAfterWedge.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!.payload.delayCapped, true);
});

test('HEALER: Aegis Ward heals target ally, grants non-stacking one-hit ward with finite deadline, and exposes heal cue', () => {
  const r = reachActiveDemonForm('HEALER_TEST', 'HEALER', { seed: 606, deployUndead: true });
  const hero = r.heroId();
  const enemy = r.enemyId();
  const undead = r.undeadIds()[0];

  // Enemy target rejected.
  assert.equal(abilityUnavailable(r.s, hero, 'NRA_DEMON_JOB_AEGIS_WARD', enemy), 'INVALID_TARGET');

  // Wound hero so healing is observable.
  const maxHp = r.participant(hero).stats.maxHp;
  r.s.inventory.resourcesByOwner[hero].hp = Math.max(1, Math.floor(maxHp * 0.5));
  const hpBefore = r.s.inventory.resourcesByOwner[hero].hp;
  const expectedHeal = Math.max(1, Math.floor(maxHp * 2200 / 10000));

  const wardOp: Extract<Operation, { kind: 'ACT_FORM' }> = {
    kind: 'ACT_FORM',
    abilityId: 'NRA_DEMON_JOB_AEGIS_WARD',
    targetId: hero,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  };
  const preview = previewNecromanceTacticalAction(r.s, wardOp);
  assert.ok(preview);
  assert.equal(preview.healed, expectedHeal);

  const beforeEvents = r.s.events.outbox.length;
  const afterWard = applyNecromanceCommand(r.s, {
    producerId: 'HEAL_1',
    actionSeq: 1,
    commandId: 'HEAL_1',
    expectedRevision: r.s.revision,
    operation: wardOp,
  }).save;
  assert.equal(afterWard.inventory.resourcesByOwner[hero].hp, hpBefore + expectedHeal);
  assert.equal(afterWard.inventory.resourcesByOwner[hero].sp, preview.spAfter);
  const wardEffects = afterWard.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD');
  assert.equal(wardEffects.length, 1);
  assert.equal(wardEffects[0].oneHit, true);

  // Cue contains healed amount.
  const cues = necromanceBattleCues(afterWard.events.outbox.slice(beforeEvents), hero);
  assert.ok(cues.some(cue => cue.kind === 'guard' && cue.abilityId === 'NRA_DEMON_JOB_AEGIS_WARD' && cue.healed === expectedHeal));

  // Non-stacking check: casting Aegis Ward again keeps at most 1 ward on the target.
  const stackFixture = structuredClone(afterWard);
  stackFixture.combat!.activeId = hero;
  stackFixture.combat!.phase = 'WAITING_INPUT';
  const afterSecondWard = applyNecromanceCommand(stackFixture, {
    producerId: 'HEAL_STACK',
    actionSeq: 1,
    commandId: 'HEAL_STACK_1',
    expectedRevision: stackFixture.revision,
    operation: wardOp,
  }).save;
  assert.equal(
    afterSecondWard.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD' && e.targetId === hero).length,
    1,
  );

  // One-hit consumption check: enemy hits hero once -> ward absorbs and is IMMEDIATELY removed!
  const hitFixture = structuredClone(afterWard);
  hitFixture.combat!.control!.enemyIntent = { kind: 'HEAVY', targetId: hero, resolveAt: hitFixture.combat!.count + 1 };
  hitFixture.combat!.participants.find(p => p.id === enemy)!.nextAt = hitFixture.combat!.count + 1;
  hitFixture.combat!.participants.find(p => p.id === hero)!.nextAt = hitFixture.combat!.count + 50;
  hitFixture.combat!.participants.find(p => p.id === undead)!.nextAt = hitFixture.combat!.count + 50;
  hitFixture.combat!.activeId = enemy;
  hitFixture.combat!.phase = 'AUTO_PENDING';
  const preventedBefore = hitFixture.combat!.control!.metrics.prevented;
  const afterOneHit = applyNecromanceCommand(hitFixture, {
    producerId: 'HEAL_HIT',
    actionSeq: 1,
    commandId: 'HEAL_HIT_1',
    expectedRevision: hitFixture.revision,
    operation: { kind: 'ADVANCE' },
  }).save;
  assert.ok(afterOneHit.combat!.control!.metrics.prevented > preventedBefore);
  assert.equal(
    afterOneHit.combat!.control!.effects.some(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD'),
    false,
    'One-hit ward must be removed immediately after absorbing 1 hit',
  );

  // Finite deadline check: if enemy does not hit hero before hero's next opportunity, ward expires automatically!
  const expireFixture = structuredClone(afterWard);
  expireFixture.combat!.control!.enemyIntent = null;
  expireFixture.combat!.participants.find(p => p.id === hero)!.nextAt = expireFixture.combat!.count + 1;
  expireFixture.combat!.participants.find(p => p.id === enemy)!.nextAt = expireFixture.combat!.count + 50;
  expireFixture.combat!.participants.find(p => p.id === undead)!.nextAt = expireFixture.combat!.count + 50;
  expireFixture.combat!.activeId = undead;
  expireFixture.combat!.phase = 'AUTO_PENDING';
  // Undead takes a non-enemy action -> selectTacticalNext picks hero -> hero.opportunitySeq increments -> ward expires!
  const afterExpire = applyNecromanceCommand(expireFixture, {
    producerId: 'HEAL_EXPIRE',
    actionSeq: 1,
    commandId: 'HEAL_EXPIRE_1',
    expectedRevision: expireFixture.revision,
    operation: { kind: 'ADVANCE' },
  }).save;
  assert.equal(afterExpire.combat!.activeId, hero);
  assert.equal(
    afterExpire.combat!.control!.effects.some(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD'),
    false,
    'Ward must expire when protagonist reaches expiresAtOpportunity',
  );

  // Also works on deployed undead ally; rejects dead undead ally.
  assert.equal(abilityUnavailable(r.s, hero, 'NRA_DEMON_JOB_AEGIS_WARD', undead), null);
  const deadAlly = structuredClone(r.s);
  deadAlly.inventory.resourcesByOwner[undead].hp = 0;
  assert.equal(abilityUnavailable(deadAlly, hero, 'NRA_DEMON_JOB_AEGIS_WARD', undead), 'TARGET_UNAVAILABLE');
});

test('SP insufficiency, timeline preview consistency, and full replay across all 4 jobs in DEMON_FORM_TRIAL', () => {
  for (const jobId of FOUR_JOBS) {
    const r = reachActiveDemonForm(`REPLAY_${jobId}`, jobId, { seed: 707, deployUndead: true, wantEnemyOmen: jobId === 'WEDGE' || jobId === 'BREAKER_KNIGHT' });
    const hero = r.heroId();
    const skillId = necromanceDemonFormJobAbilityIdsForJob(TRIAL_VERSION, jobId)[0];
    const spec = necromanceDemonFormJobSkillSpec(TRIAL_VERSION, skillId)!;
    const target = spec.target === 'DEPLOYED_UNDEAD'
      ? r.undeadIds()[0]
      : spec.target === 'ALLY'
        ? hero
        : r.enemyId();

    // Insufficient SP check.
    const lowSp = structuredClone(r.s);
    lowSp.inventory.resourcesByOwner[hero].sp = spec.spCost - 1;
    assert.equal(abilityUnavailable(lowSp, hero, skillId, target), 'INSUFFICIENT_OWN_SP');

    // Timeline preview matches actual protagonist nextAt after execution.
    const orderPreview = previewNecromanceCombatOrder(r.s, skillId);
    const previewHeroEntry = orderPreview.find(e => e.id === hero)!;
    assert.equal(previewHeroEntry.previewed, true);

    const actionPreview = previewNecromanceTacticalAction(r.s, {
      kind: 'ACT_FORM',
      abilityId: skillId,
      targetId: target,
      mode: 'NONE',
      strikeBinding: 'KEEP',
      directive: null,
      policyChanges: {},
    });
    assert.ok(actionPreview);

    r.act(skillId, target);
    assert.equal(r.participant(hero).nextAt, previewHeroEntry.nextAt);
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, actionPreview.spAfter);

    // Full save codec round-trip replay passes identically.
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  }
});
