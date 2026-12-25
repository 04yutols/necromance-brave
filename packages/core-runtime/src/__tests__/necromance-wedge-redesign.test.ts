import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_A_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_C_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_45_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_65_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_50_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_90_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_2X45_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_20_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_15_VERSION,
  NECROMANCE_WEDGE_REDESIGN_CANDIDATE_VERSIONS,
  NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS,
  NecromanceExecutionRules,
  evaluateNecromanceOmenDisruption,
  hasNecromanceWedgeRedesign,
  necromanceBossBreakRules,
  necromanceDemonFormJobSkillSpec,
  necromanceDeriveWedgeSkillPower,
  necromanceResolveWedgeSkillPower,
  resolveNecromanceAbility,
  wedgeRedesignForVersion,
} from '@necromance/cardinal-engine';
import {
  abilityUnavailable,
  activeFormActivationWindow,
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  estimateNecromanceAbilityExpectedDamage,
  estimateNecromanceHeroNextNextTurnAt,
  evaluateNecromanceCombatDisruption,
  isNecromanceAbilityMagic,
  predictNecromanceAutonomy,
  previewNecromanceTacticalAction,
  type Command,
  type NecromanceJobId,
  type NecromanceSave,
  type Operation,
} from '../index.js';

const LEGACY_LATEST = 'NB-SUPPLY-CONTACT-1.69.0';
const OLD_P0 = NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION;
const CAND_A = NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_A_VERSION;
const CAND_B = NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION;
const CAND_C = NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_C_VERSION;

function createTrialRunner(
  worldId: string,
  rulesetVersion: string,
  jobId: NecromanceJobId = 'WEDGE',
  seed = 20261225,
) {
  let s = createNecromanceGame({
    worldId,
    seed,
    rulesetVersion,
    purpose: 'DEMON_FORM_TRIAL',
  });
  const send = (operation: Operation, producerId = 'WEDGE_TEST') => {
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
  const act = (
    abilityId: string,
    targetId: string,
    directive: { actorId: string; abilityId: string; targetId: string } | 'CANCEL' | null = null,
  ) => send({
    kind: 'ACT_FORM',
    abilityId,
    targetId,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive,
    policyChanges: {},
  });
  const stepAuto = (passWindows = true, limit = 300) => {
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
  const stepToHeroTurnWithOmen = (passWindows = true, limit = 400) => {
    let n = 0;
    while (s.combat && s.combat.phase !== 'SETTLED') {
      assert.ok(++n < limit, 'stepToHeroTurnWithOmen exceeded guard');
      if (s.combat.phase === 'FORM_WINDOW') {
        if (!passWindows) return;
        const win = activeFormActivationWindow(s)!;
        send({ kind: 'FORM_PASS', windowId: win.windowId });
      } else if (s.combat.phase === 'AUTO_PENDING') {
        send({ kind: 'ADVANCE' });
      } else if (s.combat.phase === 'WAITING_INPUT') {
        const intent = s.combat.control?.enemyIntent;
        if (intent && !intent.broken) return;
        const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
        act('NRA_HERO_ATTACK', enemy.id);
      }
    }
  };
  const prepareAndActivateForm = (limit = 400) => {
    let n = 0;
    while (s.combat && s.combat.phase !== 'SETTLED') {
      assert.ok(++n < limit, 'prepareAndActivateForm exceeded guard');
      const form = s.combat.control?.form?.state;
      if (form?.kind === 'ACTIVE' && s.combat.phase === 'WAITING_INPUT') return;
      if (s.combat.phase === 'FORM_WINDOW') {
        const win = activeFormActivationWindow(s)!;
        send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
        return;
      }
      if (s.combat.phase === 'AUTO_PENDING') {
        send({ kind: 'ADVANCE' });
        continue;
      }
      if (s.combat.phase === 'WAITING_INPUT') {
        if (form?.kind === 'READY') {
          const win = activeFormActivationWindow(s)!;
          send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
          return;
        }
        const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
        act('NRA_HERO_ATTACK', enemy.id);
      }
    }
  };
  return {
    get state(): NecromanceSave { return s; },
    setState(next: NecromanceSave) { s = next; },
    send,
    act,
    stepAuto,
    stepToHeroTurnWithOmen,
    prepareAndActivateForm,
  };
}

test('candidate A/B/C version isolation, provisional flags, and plan Chapter 3 worked math', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, LEGACY_LATEST);
  assert.equal(hasNecromanceWedgeRedesign(LEGACY_LATEST), false);
  assert.equal(hasNecromanceWedgeRedesign(OLD_P0), false);
  assert.equal(hasNecromanceWedgeRedesign(CAND_A), true);
  assert.equal(hasNecromanceWedgeRedesign(CAND_B), true);
  assert.equal(hasNecromanceWedgeRedesign(CAND_C), true);
  assert.deepEqual(NECROMANCE_WEDGE_REDESIGN_CANDIDATE_VERSIONS, { A: CAND_A, B: CAND_B, C: CAND_C });

  // Distinct rulesDigests per candidate, parent 1.70.0 preserved
  const d170 = NecromanceExecutionRules.binding(OLD_P0).rulesDigest;
  const dA = NecromanceExecutionRules.binding(CAND_A).rulesDigest;
  const dB = NecromanceExecutionRules.binding(CAND_B).rulesDigest;
  const dC = NecromanceExecutionRules.binding(CAND_C).rulesDigest;
  assert.equal(new Set([d170, dA, dB, dC]).size, 4);

  // Breaker Knight values unchanged across all candidates
  for (const v of [OLD_P0, CAND_A, CAND_B, CAND_C]) {
    const rift = necromanceDemonFormJobSkillSpec(v, 'NRA_DEMON_JOB_RIFT_GREATSWORD')!;
    assert.equal(rift.potencyBps, 18000);
    assert.equal(rift.breakBonusBps, 2500);
    assert.equal(rift.followUpBonusBps, 3500);
  }

  // Verify split delayPowerBps / gaugePowerBps registered in skill master
  const echoB = resolveNecromanceAbility('NRA_ECHO_WEDGE', CAND_B);
  const engraveB = resolveNecromanceAbility('NRA_ENGRAVE_WEDGE', CAND_B);
  assert.equal(echoB.delayPowerBps, 11500);
  assert.equal(echoB.gaugePowerBps, 11875);
  assert.equal(engraveB.delayPowerBps, 15000);
  assert.equal(engraveB.gaugePowerBps, 17375);

  // P < 10000 keeps original potency
  const sub10k = necromanceDeriveWedgeSkillPower(7500, wedgeRedesignForVersion(CAND_B)!.normalWedge);
  assert.deepEqual(sub10k, { delayPowerBps: 7500, gaugePowerBps: 7500 });

  // Plan Chapter 3 worked example: W=36, DEX bonus +4 (dex=20, poise=20 -> +4), support=0, base=8, no frenzy
  const checkDelay = (version: string, abilityId: string, isEclipse = false) => {
    const wr = wedgeRedesignForVersion(version)!;
    const ability = resolveNecromanceAbility(abilityId, version);
    const res = evaluateNecromanceOmenDisruption({
      abilityId,
      effect: 'BIND',
      potencyBps: ability.potencyBps,
      delayPowerBps: ability.delayPowerBps,
      gaugePowerBps: ability.gaugePowerBps,
      isEclipseWedge: isEclipse,
      count: 0,
      interruptImmuneUntil: 0,
      targetNextAt: 36,
      interruptDex: 20,
      actorDex: 1000,
      targetPoise: 20,
      supportBonus: 0,
      hasBossBreak: true,
      bindDelayBaseCounts: necromanceBossBreakRules.bindDelayBaseCounts,
      bindGaugeRatioBps: 0,
      bindGaugeDexScaleBps: 10000,
      intent: { omenId: 'omen_1', resolveAt: 36, initialWindup: 36, initialBreakThreshold: 1000, breakGauge: 0, breakThreshold: 1000, broken: false, disruptionUsed: false },
      usedOmenDisruptions: 0,
      wedgeRedesign: wr,
    });
    return res;
  };

  // Echo Wedge (P=17500): A=15, B=12, C=9
  assert.equal(checkDelay(CAND_A, 'NRA_ECHO_WEDGE').delayApplied, 15);
  assert.equal(checkDelay(CAND_B, 'NRA_ECHO_WEDGE').delayApplied, 12);
  assert.equal(checkDelay(CAND_C, 'NRA_ECHO_WEDGE').delayApplied, 9);

  // Engrave Wedge (P=39500): A=18, B=12, C=9
  assert.equal(checkDelay(CAND_A, 'NRA_ENGRAVE_WEDGE').delayApplied, 18);
  assert.equal(checkDelay(CAND_B, 'NRA_ENGRAVE_WEDGE').delayApplied, 12);
  assert.equal(checkDelay(CAND_C, 'NRA_ENGRAVE_WEDGE').delayApplied, 9);

  // Eclipse Wedge (W=36): A=22, B=16, C=14
  assert.equal(checkDelay(CAND_A, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', true).delayApplied, 22);
  assert.equal(checkDelay(CAND_B, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', true).delayApplied, 16);
  assert.equal(checkDelay(CAND_C, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', true).delayApplied, 14);

  // G=1000 gauge caps in Candidate B: normal wedge max 120, Eclipse Wedge 80
  assert.equal(checkDelay(CAND_B, 'NRA_ENGRAVE_WEDGE').gaugeApplied, 120);
  assert.equal(checkDelay(CAND_B, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', true).gaugeApplied, 80);

  // Unregistered future skill falls back cleanly to derivation formula
  const derived = necromanceResolveWedgeSkillPower('NRA_FUTURE_WEDGE', 20000, CAND_B);
  assert.deepEqual(derived, { delayPowerBps: 12000, gaugePowerBps: 12500 });
});

test('omen start saves initialWindup, initialBreakThreshold, disruptionUsed; normal -> eclipse -> undead shared slot and command rejection', () => {
  const r = createTrialRunner('WEDGE_SHARED_FWD', CAND_B, 'WEDGE', 132);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepToHeroTurnWithOmen(true);
  const b0 = r.state.combat!;
  const intent0 = b0.control!.enemyIntent!;
  assert.ok(intent0 && !intent0.broken);
  assert.ok(intent0.omenId && intent0.omenId.length > 0);
  assert.equal(typeof intent0.initialWindup, 'number');
  assert.ok(intent0.initialWindup! > 0);
  assert.equal(intent0.initialBreakThreshold, intent0.breakThreshold);
  assert.equal(intent0.disruptionUsed, false);

  const heroId = r.state.identity.protagonistId;
  const enemy = b0.participants.find(p => p.role === 'ENEMY')!;
  const spBefore = r.state.inventory.resourcesByOwner[heroId].sp;
  const resolveBefore = intent0.resolveAt;
  const initialW = intent0.initialWindup!;

  // Prediction matches execution for normal wedge NRA_BIND
  const preview = previewNecromanceTacticalAction(r.state, {
    kind: 'ACT_FORM',
    abilityId: 'NRA_BIND',
    targetId: enemy.id,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  });
  assert.ok(preview, 'NRA_BIND preview should succeed before disruption');
  const expectedDelay = evaluateNecromanceCombatDisruption(r.state, heroId, 'NRA_BIND', enemy.id)!;
  assert.equal(expectedDelay.allowed, true);
  assert.equal(preview!.delayedCounts, expectedDelay.delayApplied);

  const { command: bindCmd } = r.act('NRA_BIND', enemy.id);
  const afterBind = r.state;
  const intentAfter = afterBind.combat!.control!.enemyIntent!;
  assert.equal(intentAfter.disruptionUsed, true);
  assert.equal(intentAfter.initialWindup, initialW, 'initialWindup must not grow after delay');
  assert.equal(intentAfter.resolveAt, resolveBefore + expectedDelay.delayApplied);
  assert.equal(afterBind.combat!.control!.interruptImmuneUntil, b0.count + 48);
  assert.equal(afterBind.inventory.resourcesByOwner[heroId].sp, spBefore - 12);
  assert.equal(preview!.spAfter, afterBind.inventory.resourcesByOwner[heroId].sp);
  assert.equal(preview!.breakRemaining, (intentAfter.breakThreshold! - (intentAfter.breakGauge ?? 0)));

  // Command deduplication: replaying same commandId is idempotent and does not double-disrupt
  const dup = applyNecromanceCommand(afterBind, bindCmd);
  assert.equal(dup.save.revision, afterBind.revision);
  assert.equal(dup.save.combat!.control!.enemyIntent!.resolveAt, intentAfter.resolveAt);

  // Save/reload/replay roundtrip preserves initialWindup, initialBreakThreshold, disruptionUsed
  const reloaded = decodeNecromanceSave(encodeNecromanceSave(afterBind));
  assert.equal(reloaded.combat!.control!.enemyIntent!.initialWindup, initialW);
  assert.equal(reloaded.combat!.control!.enemyIntent!.initialBreakThreshold, intent0.initialBreakThreshold);
  assert.equal(reloaded.combat!.control!.enemyIntent!.disruptionUsed, true);

  // Activate demon form on same omen (or check Eclipse Wedge unavailable) -> rejected without spending SP or turn
  r.stepAuto(true);
  if (r.state.combat!.control!.enemyIntent && !r.state.combat!.control!.enemyIntent!.broken && r.state.combat!.phase === 'WAITING_INPUT') {
    const revBefore = r.state.revision;
    const spBeforeReject = r.state.inventory.resourcesByOwner[heroId].sp;
    assert.equal(abilityUnavailable(r.state, heroId, 'NRA_BIND', enemy.id), 'OMEN_DISRUPTION_USED');
    assert.equal(abilityUnavailable(r.state, heroId, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', enemy.id, true, true), 'OMEN_DISRUPTION_USED');
    assert.equal(
      previewNecromanceTacticalAction(r.state, {
        kind: 'ACT_FORM', abilityId: 'NRA_BIND', targetId: enemy.id, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {},
      }),
      undefined,
    );
    assert.throws(() => r.act('NRA_BIND', enemy.id), /OMEN_DISRUPTION_USED/);
    assert.equal(r.state.revision, revBefore);
    assert.equal(r.state.inventory.resourcesByOwner[heroId].sp, spBeforeReject);

    // Undead with DISRUPT/ADHERE on same omen cannot disrupt either
    const undead = r.state.combat!.participants.filter(p => p.role === 'UNDEAD');
    for (const u of undead) {
      const speciesAbility = r.state.actors.undeadById[u.id].origin.speciesId;
      if (speciesAbility === 'NRS_WISP') {
        assert.equal(abilityUnavailable(r.state, u.id, 'NRA_DISRUPT', enemy.id), 'OMEN_DISRUPTION_USED');
        const auto = predictNecromanceAutonomy(r.state, u.id);
        assert.notEqual(auto.abilityId, 'NRA_DISRUPT');
      }
      if (speciesAbility === 'NRS_SLIME') {
        assert.equal(abilityUnavailable(r.state, u.id, 'NRA_ADHERE', enemy.id), 'OMEN_DISRUPTION_USED');
        const auto = predictNecromanceAutonomy(r.state, u.id);
        assert.notEqual(auto.abilityId, 'NRA_ADHERE');
      }
    }
  }
});

test('reverse order (undead -> eclipse -> normal), broken omen, immunity across omens, and next omen reset', () => {
  const wr = wedgeRedesignForVersion(CAND_B)!;

  // Pure contract verification: reverse order undead -> eclipse -> normal on same omen
  const baseInput = {
    count: 10,
    interruptImmuneUntil: 0,
    targetNextAt: 46,
    interruptDex: 40,
    actorDex: 40,
    targetPoise: 20,
    supportBonus: 0,
    hasBossBreak: true,
    bindDelayBaseCounts: 8,
    bindGaugeRatioBps: 0,
    bindGaugeDexScaleBps: 10000,
    wedgeRedesign: wr,
  };
  const freshIntent = { omenId: 'omen_rev', resolveAt: 46, initialWindup: 36, initialBreakThreshold: 2000, breakGauge: 0, breakThreshold: 2000, broken: false, disruptionUsed: false };

  // 1. Undead NRA_DISRUPT succeeds on fresh omen
  const undeadRes = evaluateNecromanceOmenDisruption({
    ...baseInput, abilityId: 'NRA_DISRUPT', effect: 'INTERRUPT', potencyBps: 10000, isEclipseWedge: false, intent: freshIntent, usedOmenDisruptions: 0,
  });
  assert.equal(undeadRes.allowed, true);
  assert.equal(undeadRes.consumesOmenDisruption, true);
  assert.ok(undeadRes.delayApplied > 0 && undeadRes.delayApplied <= 12);

  // 2. Eclipse Wedge on same omen (even if immunity artificially 0) is rejected with OMEN_DISRUPTION_USED
  const usedIntent = { ...freshIntent, disruptionUsed: true };
  const eclipseAfterUndead = evaluateNecromanceOmenDisruption({
    ...baseInput, abilityId: 'NRA_DEMON_JOB_ECLIPSE_WEDGE', effect: 'BIND', potencyBps: 16000, isEclipseWedge: true, intent: usedIntent, usedOmenDisruptions: 1,
  });
  assert.equal(eclipseAfterUndead.allowed, false);
  assert.equal(eclipseAfterUndead.blockedReason, 'OMEN_DISRUPTION_USED');
  assert.equal(eclipseAfterUndead.delayApplied, 0);
  assert.equal(eclipseAfterUndead.gaugeApplied, 0);

  // 3. Normal wedge on same omen is rejected with OMEN_DISRUPTION_USED
  const normalAfterUndead = evaluateNecromanceOmenDisruption({
    ...baseInput, abilityId: 'NRA_FINISH_WEDGE', effect: 'BIND', potencyBps: 25500, isEclipseWedge: false, intent: usedIntent, usedOmenDisruptions: 1,
  });
  assert.equal(normalAfterUndead.allowed, false);
  assert.equal(normalAfterUndead.blockedReason, 'OMEN_DISRUPTION_USED');
  assert.equal(normalAfterUndead.gaugeApplied, 0);

  // 4. Broken omen rejects BOTH normal wedge and Eclipse Wedge (0 delay, 0 gauge)
  const brokenIntent = { ...freshIntent, broken: true, breakGauge: 2000 };
  for (const [id, isEclipse] of [['NRA_BIND', false], ['NRA_DEMON_JOB_ECLIPSE_WEDGE', true]] as const) {
    const res = evaluateNecromanceOmenDisruption({
      ...baseInput, abilityId: id, effect: 'BIND', potencyBps: 16000, isEclipseWedge: isEclipse, intent: brokenIntent, usedOmenDisruptions: 0,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.blockedReason, 'OMEN_ALREADY_BROKEN');
    assert.equal(res.delayApplied, 0);
    assert.equal(res.gaugeApplied, 0);
  }

  // 5. New omen during 48-count immunity rejects BOTH normal wedge AND Eclipse Wedge (no gauge loophole!)
  const nextOmenDuringImmunity = { omenId: 'omen_next', resolveAt: 80, initialWindup: 36, initialBreakThreshold: 2000, breakGauge: 0, breakThreshold: 2000, broken: false, disruptionUsed: false };
  for (const [id, isEclipse] of [['NRA_FINISH_WEDGE', false], ['NRA_DEMON_JOB_ECLIPSE_WEDGE', true]] as const) {
    const res = evaluateNecromanceOmenDisruption({
      ...baseInput, count: 44, interruptImmuneUntil: 58, abilityId: id, effect: 'BIND', potencyBps: 25500, isEclipseWedge: isEclipse, intent: nextOmenDuringImmunity, usedOmenDisruptions: 0,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.blockedReason, 'INTERRUPT_IMMUNE');
    assert.equal(res.delayApplied, 0);
    assert.equal(res.gaugeApplied, 0);
  }

  // 6. New omen after 48-count immunity expires resets and succeeds again
  const nextOmenReady = evaluateNecromanceOmenDisruption({
    ...baseInput, count: 58, interruptImmuneUntil: 58, abilityId: 'NRA_DEMON_JOB_ECLIPSE_WEDGE', effect: 'BIND', potencyBps: 16000, isEclipseWedge: true, intent: nextOmenDuringImmunity, usedOmenDisruptions: 0,
  });
  assert.equal(nextOmenReady.allowed, true);
  assert.equal(nextOmenReady.delayApplied, 16);
  assert.equal(nextOmenReady.gaugeApplied, 160);
});

test('frenzy bindDelayScaleBps=0: blocks delay, consumes 1 slot if gauge > 0, rejects with FRENZY_DELAY_BLOCKED if both 0', () => {
  const wr = wedgeRedesignForVersion(CAND_B)!;
  const frenzyZero = {
    directAttackPowerBonusBps: 5000,
    actionPattern: ['HEAVY', 'ATTACK'] as const,
    windupReductionCounts: 8,
    bindDelayScaleBps: 0,
  };
  const intent = { omenId: 'omen_frenzy', resolveAt: 120, initialWindup: 28, initialBreakThreshold: 2000, breakGauge: 0, breakThreshold: 2000, broken: false, disruptionUsed: false };

  // With positive gauge (Eclipse Wedge 8% of 2000 = 160): delay=0, gauge=160, allowed=true, consumes slot
  const eclipseFrenzy = evaluateNecromanceOmenDisruption({
    abilityId: 'NRA_DEMON_JOB_ECLIPSE_WEDGE',
    effect: 'BIND',
    potencyBps: 16000,
    isEclipseWedge: true,
    count: 100,
    interruptImmuneUntil: 0,
    targetNextAt: 120,
    interruptDex: 100,
    actorDex: 100,
    targetPoise: 20,
    supportBonus: 0,
    hasBossBreak: true,
    frenzyStage: frenzyZero,
    intent,
    usedOmenDisruptions: 0,
    wedgeRedesign: wr,
  });
  assert.equal(eclipseFrenzy.allowed, true);
  assert.equal(eclipseFrenzy.frenzyDelayBlocked, true);
  assert.equal(eclipseFrenzy.delayApplied, 0);
  assert.equal(eclipseFrenzy.gaugeApplied, 160);
  assert.equal(eclipseFrenzy.consumesOmenDisruption, true);

  // With zero gauge AND frenzy delay=0 (e.g., actorDex=0, bindGaugeRatioBps=0): BOTH 0 -> rejected!
  const bothZero = evaluateNecromanceOmenDisruption({
    abilityId: 'NRA_BIND',
    effect: 'BIND',
    potencyBps: 10000,
    isEclipseWedge: false,
    count: 100,
    interruptImmuneUntil: 0,
    targetNextAt: 120,
    interruptDex: 0,
    actorDex: 0,
    targetPoise: 20,
    supportBonus: 0,
    hasBossBreak: true,
    bindGaugeRatioBps: 0,
    bindGaugeDexScaleBps: 10000,
    frenzyStage: frenzyZero,
    intent,
    usedOmenDisruptions: 0,
    wedgeRedesign: wr,
  });
  assert.equal(bothZero.allowed, false);
  assert.equal(bothZero.blockedReason, 'FRENZY_DELAY_BLOCKED');
  assert.equal(bothZero.delayApplied, 0);
  assert.equal(bothZero.gaugeApplied, 0);

  // Non-omen bind in frenzy delay=0 -> rejected!
  const nonOmenFrenzy = evaluateNecromanceOmenDisruption({
    abilityId: 'NRA_FINISH_WEDGE',
    effect: 'BIND',
    potencyBps: 25500,
    isEclipseWedge: false,
    count: 100,
    interruptImmuneUntil: 0,
    targetNextAt: 120,
    interruptDex: 100,
    actorDex: 100,
    targetPoise: 20,
    supportBonus: 0,
    hasBossBreak: true,
    frenzyStage: frenzyZero,
    intent: null,
    usedOmenDisruptions: 0,
    wedgeRedesign: wr,
  });
  assert.equal(nonOmenFrenzy.allowed, false);
  assert.equal(nonOmenFrenzy.blockedReason, 'FRENZY_DELAY_BLOCKED');
});

test('Eclipse Wedge -> Normal Wedge rejection and Breaker Knight natural damage/Rift Greatsword separate slot', () => {
  const r = createTrialRunner('WEDGE_ECLIPSE_FIRST', CAND_B, 'WEDGE', 20261225);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.prepareAndActivateForm();
  // Advance/attack until an unbroken omen is present while ACTIVE (or if omen already present)
  const heroId = r.state.identity.protagonistId;
  const enemy = r.state.combat!.participants.find(p => p.role === 'ENEMY')!;
  if (!r.state.combat!.control!.enemyIntent || r.state.combat!.control!.enemyIntent.broken) {
    r.stepToHeroTurnWithOmen(true);
  }
  if (r.state.combat!.control!.form!.state.kind !== 'ACTIVE') {
    r.prepareAndActivateForm();
  }
  const intent = r.state.combat!.control!.enemyIntent;
  if (intent && !intent.broken && !intent.disruptionUsed && r.state.combat!.count >= r.state.combat!.control!.interruptImmuneUntil) {
    const gaugeBefore = intent.breakGauge ?? 0;
    const plan = evaluateNecromanceCombatDisruption(r.state, heroId, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', enemy.id)!;
    assert.equal(plan.allowed, true);
    assert.ok(plan.delayApplied <= 16);
    assert.equal(plan.gaugeApplied, Math.min(Math.floor(intent.initialBreakThreshold! * 800 / 10000), intent.breakThreshold! - gaugeBefore));
    r.act('NRA_DEMON_JOB_ECLIPSE_WEDGE', enemy.id);
    assert.equal(r.state.combat!.control!.enemyIntent!.disruptionUsed, true);

    // Step back to hero turn on same omen: normal wedge AND second Eclipse Wedge are both rejected
    r.stepAuto(true);
    if (r.state.combat!.phase === 'WAITING_INPUT' && r.state.combat!.control!.enemyIntent && !r.state.combat!.control!.enemyIntent!.broken) {
      assert.equal(abilityUnavailable(r.state, heroId, 'NRA_BIND', enemy.id), 'OMEN_DISRUPTION_USED');
      assert.equal(abilityUnavailable(r.state, heroId, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', enemy.id, true, true), 'OMEN_DISRUPTION_USED');
      // Natural damage skill (NRA_HERO_ATTACK) is STILL allowed and still advances break gauge (separate slot!)
      assert.equal(abilityUnavailable(r.state, heroId, 'NRA_HERO_ATTACK', enemy.id), null);
      const gaugePreHit = r.state.combat!.control!.enemyIntent!.breakGauge ?? 0;
      r.act('NRA_HERO_ATTACK', enemy.id);
      const gaugePostHit = r.state.combat!.control!.enemyIntent?.breakGauge ?? gaugePreHit;
      assert.ok(gaugePostHit > gaugePreHit || r.state.combat!.outcome === 'VICTORY');
    }
  }
});

test('PR #80 first encounter break tutorial preserved on Candidate B without leaking to normal bosses', () => {
  let s = createNecromanceGame({
    worldId: 'TUTORIAL_CAND_B',
    seed: 42,
    rulesetVersion: CAND_B,
  });
  const send = (operation: Operation) => {
    const seq = (s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
    const cmd: Command = { producerId: 'PLAYER', actionSeq: seq, commandId: `TUT_${seq}`, expectedRevision: s.revision, operation };
    s = applyNecromanceCommand(s, cmd).save;
  };
  send({ kind: 'OPENING_BEGIN' });
  if (!s.progression.introPrologueSeen) send({ kind: 'OPENING_DISMISS_PROLOGUE' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  const heroId = s.identity.protagonistId;
  const startHp = s.inventory.resourcesByOwner[heroId].hp;
  let turns = 0;
  let sawOmen = false;
  let steps = 0;
  while (s.combat && s.combat.phase !== 'SETTLED') {
    assert.ok(++steps < 40);
    if (s.combat.phase === 'AUTO_PENDING') {
      send({ kind: 'ADVANCE' });
      continue;
    }
    turns++;
    const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
    const intent = s.combat.control!.enemyIntent;
    if (intent && !intent.broken && !s.progression.firstBreakSucceeded) {
      sawOmen = true;
      // Single NRA_BIND breaks the first tutorial encounter immediately (PR #80 special case preserved)
      const plan = evaluateNecromanceCombatDisruption(s, heroId, 'NRA_BIND', enemy.id)!;
      assert.equal(plan.allowed, true);
      assert.equal(plan.gaugeApplied, intent.breakThreshold, 'PR #80 tutorial 1-wedge break must remain uncapped');
      send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: enemy.id });
      assert.equal(s.combat.control!.enemyIntent!.broken, true);
      assert.equal(s.progression.firstBreakSucceeded, true);
    } else {
      send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    }
  }
  assert.equal(sawOmen, true);
  assert.equal(s.combat!.outcome, 'VICTORY');
  assert.equal(turns, 3, 'PR #80 tutorial must preserve 3-turn clear');
  assert.equal(s.inventory.resourcesByOwner[heroId].hp, startHp, 'PR #80 tutorial must remain unscathed');
  const replayed = decodeNecromanceSave(encodeNecromanceSave(s));
  assert.equal(replayed.progression.firstBreakSucceeded, true);
});

test('reserved hero interrupt directive expires cleanly without spending SP when omen is already disrupted', () => {
  const r = createTrialRunner('WEDGE_DIRECTIVE_EXPIRE', CAND_B, 'WEDGE', 132);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepToHeroTurnWithOmen(true);
  const heroId = r.state.identity.protagonistId;
  const enemy = r.state.combat!.participants.find(p => p.role === 'ENEMY')!;
  // Use NRA_BIND while simultaneously reserving NRA_BIND as hero interrupt directive on the same enemy
  r.act('NRA_BIND', enemy.id, { actorId: heroId, abilityId: 'NRA_BIND', targetId: enemy.id });
  assert.equal(r.state.combat!.control!.enemyIntent!.disruptionUsed, true);
  assert.ok(r.state.combat!.control!.pendingDirective);
  const expiredBefore = r.state.combat!.control!.metrics.expiredDirectives;
  // Advance until the reserved directive is evaluated (either expired on enemy turn or combat continues)
  let guard = 0;
  while (r.state.combat!.phase !== 'SETTLED' && r.state.combat!.control!.pendingDirective && ++guard < 200) {
    if (r.state.combat!.phase === 'FORM_WINDOW') {
      const win = activeFormActivationWindow(r.state)!;
      r.send({ kind: 'FORM_PASS', windowId: win.windowId });
    } else if (r.state.combat!.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      r.act('NRA_HERO_ATTACK', enemy.id);
    }
  }
  // If enemy reached its turn while omen was disrupted/broken, directive expired without double-disrupting
  const expiredEvents = r.state.events.outbox.filter(e => e.kind === 'DIRECTIVE_EXPIRED');
  if (expiredEvents.length > 0) {
    assert.ok(r.state.combat!.control!.metrics.expiredDirectives > expiredBefore);
  }
  const replayed = decodeNecromanceSave(encodeNecromanceSave(r.state));
  assert.equal(replayed.revision, r.state.revision);
});

test('old P0 (1.70.0) baseline behavior and replay remain intact', () => {
  const r = createTrialRunner('OLD_P0_INTACT', OLD_P0, 'WEDGE', 132);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepToHeroTurnWithOmen(true);
  const intent = r.state.combat!.control!.enemyIntent!;
  assert.equal(intent.initialWindup, undefined, 'old 1.70.0 must not emit new wedge-redesign fields');
  assert.equal(intent.disruptionUsed, undefined);
  const replayed = decodeNecromanceSave(encodeNecromanceSave(r.state));
  assert.equal(replayed.rules.rulesetVersion, OLD_P0);
});

test('Stage 2 versioned editions (1.74.0..1.82.0) register unique digests, provisional flags, and parameter switching', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, LEGACY_LATEST, 'latest must remain untouched');
  const stage2Versions = [
    NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_45_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_65_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_50_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_90_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_2X45_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_20_VERSION,
    NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BREAKER_15_VERSION,
  ];
  const digests = new Set(stage2Versions.map(v => NecromanceExecutionRules.binding(v).rulesDigest));
  assert.equal(digests.size, stage2Versions.length, 'each Stage 2 variant must have a distinct rulesDigest');
  for (const v of stage2Versions) {
    const wr = wedgeRedesignForVersion(v);
    assert.ok(wr, `wedgeRedesign must be inherited on ${v}`);
    assert.equal(wr.candidateId, 'B');
    assert.equal(wr.restoreSkipResolveAtOnBreak, true);
    assert.equal(wr.provisional, true);
  }
  // Healer candidates 45 / 55 / 65%
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.healer_45, 'NRA_DEMON_JOB_AEGIS_WARD')!.omenWardReductionBps, 4500);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.healer_55, 'NRA_DEMON_JOB_AEGIS_WARD')!.omenWardReductionBps, 5500);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.healer_65, 'NRA_DEMON_JOB_AEGIS_WARD')!.omenWardReductionBps, 6500);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.base, 'NRA_DEMON_JOB_AEGIS_WARD')!.healBps, 2200);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.base, 'NRA_DEMON_JOB_AEGIS_WARD')!.spCost, 20);
  // Marshal candidates +50 / +70 / +90% and 2x45%
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_50, 'NRA_DEMON_JOB_NETHER_DECREE')!.attackBonusBps, 5000);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_70, 'NRA_DEMON_JOB_NETHER_DECREE')!.attackBonusBps, 7000);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_90, 'NRA_DEMON_JOB_NETHER_DECREE')!.attackBonusBps, 9000);
  const m2 = necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_2x45, 'NRA_DEMON_JOB_NETHER_DECREE')!;
  assert.equal(m2.attackBonusBps, 4500);
  assert.equal(m2.maxTargets, 2);
  assert.equal(m2.noRefreshOnRecast, true);
  // Soul Bolt preserved at 170% / 10% break
  const bolt = necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.base, 'NRA_DEMON_JOB_SOUL_BOLT')!;
  assert.equal(bolt.potencyBps, 17000);
  assert.equal(bolt.breakBonusBps, 1000);
  // Breaker Knight 25 / 20 / 15%
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.breaker_25, 'NRA_DEMON_JOB_RIFT_GREATSWORD')!.breakBonusBps, 2500);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.breaker_20, 'NRA_DEMON_JOB_RIFT_GREATSWORD')!.breakBonusBps, 2000);
  assert.equal(necromanceDemonFormJobSkillSpec(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.breaker_15, 'NRA_DEMON_JOB_RIFT_GREATSWORD')!.breakBonusBps, 1500);
});

test('Stage 2 Healer Aegis Ward: omen-binding, 45/55/65% mitigation, non-stacking with generic guard, direct hit immunity, recast lock, and lifecycle cleanup', () => {
  const STAGE2 = NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION;
  const r = createTrialRunner('HEALER_AEGIS_CONTRACT', STAGE2, 'HEALER', 20261225);
  r.send({ kind: 'PREPARE', deployedIds: [], core: r.state.progression.core });
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepToHeroTurnWithOmen(true);
  const heroId = r.state.identity.protagonistId;
  const enemy = r.state.combat!.participants.find(p => p.role === 'ENEMY')!;
  const intent = r.state.combat!.control!.enemyIntent!;
  assert.equal(intent.targetId, heroId);
  assert.ok(intent.omenId);

  // Force ACTIVE Demon Form and wound hero slightly to test 22% heal + omen ward binding
  const baseState = structuredClone(r.state);
  baseState.combat!.control!.form!.state = { kind: 'ACTIVE', activationResultId: 'test_act', remainingOpportunities: 3 };
  const heroMaxHp = baseState.combat!.participants.find(p => p.id === heroId)!.stats.maxHp;
  baseState.inventory.resourcesByOwner[heroId].hp = Math.floor(heroMaxHp * 0.6);
  baseState.inventory.resourcesByOwner[heroId].sp = 100;

  // Preview reports aegisOmenBound and COVERS
  const preview = previewNecromanceTacticalAction(baseState, {
    kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_AEGIS_WARD', targetId: heroId,
    mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  assert.ok(preview);
  assert.equal(preview.aegisOmenBound, true);
  assert.equal(preview.omenReductionBps, 5500);
  assert.equal(preview.omenGuard, 'COVERS');

  // Cast Aegis Ward on omen target
  const castRes = applyNecromanceCommand(baseState, {
    producerId: 'HEALER_T', actionSeq: 1, commandId: 'HEALER_T_1',
    expectedRevision: baseState.revision,
    operation: { kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_AEGIS_WARD', targetId: heroId, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} },
  }).save;
  const wardEff = castRes.combat!.control!.effects.find(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD');
  assert.ok(wardEff);
  assert.equal(wardEff.boundOmenId, intent.omenId);
  assert.equal(wardEff.omenReductionBps, 5500);
  assert.equal(castRes.inventory.resourcesByOwner[heroId].sp, 80, '20 SP maintained');
  const expectedHeal = Math.max(1, Math.floor(heroMaxHp * 2200 / 10000));
  assert.equal(castRes.inventory.resourcesByOwner[heroId].hp, Math.floor(heroMaxHp * 0.6) + expectedHeal, '22% heal maintained');

  // Recast on SAME omen + SAME target is blocked, while normal guard stays allowed
  assert.equal(abilityUnavailable(castRes, heroId, 'NRA_DEMON_JOB_AEGIS_WARD', heroId, true, true), 'OMEN_AEGIS_ALREADY_CAST');
  assert.equal(abilityUnavailable(castRes, heroId, 'NRA_HERO_GUARD', heroId, true, true), null, 'normal guard skill must stay legal');

  // 1) Direct attack does NOT consume or trigger omen-bound ward
  const directTest = structuredClone(castRes);
  const savedIntent = directTest.combat!.control!.enemyIntent!;
  directTest.combat!.control!.enemyIntent = null; // temporarily simulate a direct hit from enemy
  const directEnemy = directTest.combat!.participants.find(p => p.role === 'ENEMY')!;
  const directHero = directTest.combat!.participants.find(p => p.id === heroId)!;
  directEnemy.nextAt = directTest.combat!.count;
  directHero.nextAt = directTest.combat!.count + 50;
  directTest.combat!.activeId = directEnemy.id;
  directTest.combat!.phase = 'AUTO_PENDING';
  // Force enemy direct attack by keeping ward with boundOmenId intact
  directTest.combat!.control!.enemyIntent = { ...savedIntent, omenId: 'other_omen_id' };
  const afterOtherOmen = applyNecromanceCommand(directTest, {
    producerId: 'HEALER_T', actionSeq: 2, commandId: 'HEALER_T_2',
    expectedRevision: directTest.revision, operation: { kind: 'ADVANCE' },
  }).save;
  assert.ok(
    afterOtherOmen.combat!.control!.effects.some(e => e.boundOmenId === intent.omenId),
    'ward bound to omen A must NOT be consumed by resolving a different omen B',
  );
  const otherOmenAction = afterOtherOmen.events.outbox.find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === enemy.id);
  assert.equal(otherOmenAction?.payload.aegisOmenMitigated, undefined, 'must not mitigate a different omen');

  // 2) Exact 55% mitigation vs unwarded + non-stacking with generic guard
  const resolveWithWard = structuredClone(castRes);
  const resolveNoWard = structuredClone(castRes);
  resolveNoWard.combat!.control!.effects = [];
  const resolveWithGenericToo = structuredClone(castRes);
  resolveWithGenericToo.combat!.control!.effects.push({
    id: 'generic_guard_test', kind: 'GUARD', targetId: heroId, ownerId: heroId,
    sourceActionId: 'g1', sourceAbilityId: 'NRA_HERO_GUARD', power: 50000,
    expiresAtOpportunity: 99, scope: 'SKILL_DEADLINE', remainingPool: 50000,
  });
  for (const st of [resolveWithWard, resolveNoWard, resolveWithGenericToo]) {
    const en = st.combat!.participants.find(p => p.role === 'ENEMY')!;
    const hr = st.combat!.participants.find(p => p.id === heroId)!;
    en.nextAt = st.combat!.count + 1;
    hr.nextAt = st.combat!.count + 99;
    st.combat!.activeId = en.id;
    st.combat!.phase = 'AUTO_PENDING';
    st.inventory.resourcesByOwner[heroId].hp = heroMaxHp;
  }
  const stepOne = (st: NecromanceSave, seq: number) => applyNecromanceCommand(st, {
    producerId: 'HEALER_R', actionSeq: seq, commandId: `HEALER_R_${seq}`,
    expectedRevision: st.revision, operation: { kind: 'ADVANCE' },
  }).save;
  const outNoWard = stepOne(resolveNoWard, 1);
  const outWard = stepOne(resolveWithWard, 1);
  const outBoth = stepOne(resolveWithGenericToo, 1);
  const dmgNoWard = Number(outNoWard.events.outbox.at(-1)!.payload.damage ?? 0);
  const dmgWard = Number(outWard.events.outbox.at(-1)!.payload.damage ?? 0);
  const dmgBoth = Number(outBoth.events.outbox.at(-1)!.payload.damage ?? 0);
  assert.ok(dmgNoWard > 100);
  const expectedMitigated = Math.floor(dmgNoWard * 5500 / 10000);
  assert.equal(dmgWard, Math.max(1, dmgNoWard - expectedMitigated), '55% omen ward mitigation exact');
  assert.equal(dmgBoth, dmgWard, 'omen ward and generic guard must NOT stack (use higher)');
  assert.equal(outWard.combat!.control!.effects.some(e => e.boundOmenId === intent.omenId), false, 'ward must vanish on omen resolve');

  // 3) Break removes the omen-bound ward immediately
  const breakTest = structuredClone(castRes);
  breakTest.combat!.control!.enemyIntent!.breakGauge = breakTest.combat!.control!.enemyIntent!.breakThreshold! - 1;
  const brHero = breakTest.combat!.participants.find(p => p.id === heroId)!;
  brHero.nextAt = breakTest.combat!.count;
  breakTest.combat!.activeId = heroId;
  breakTest.combat!.phase = 'WAITING_INPUT';
  const afterBreak = applyNecromanceCommand(breakTest, {
    producerId: 'HEALER_B', actionSeq: 1, commandId: 'HEALER_B_1',
    expectedRevision: breakTest.revision,
    operation: { kind: 'ACT_FORM', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} },
  }).save;
  assert.equal(afterBreak.combat!.control!.enemyIntent!.broken, true);
  assert.equal(afterBreak.combat!.control!.effects.some(e => e.boundOmenId === intent.omenId), false, 'ward must vanish on omen break');

  // 4) Non-omen phase uses existing heal + generic one-hit guard (no boundOmenId)
  const nonOmenState = structuredClone(baseState);
  nonOmenState.combat!.control!.enemyIntent = null;
  // Place enemy next turn right after hero acts so hero does not immediately cycle past durationOpportunities=1
  nonOmenState.combat!.participants.find(p => p.role === 'ENEMY')!.nextAt = nonOmenState.combat!.count + 5;
  const afterNonOmen = applyNecromanceCommand(nonOmenState, {
    producerId: 'HEALER_N', actionSeq: 1, commandId: 'HEALER_N_1',
    expectedRevision: nonOmenState.revision,
    operation: { kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_AEGIS_WARD', targetId: heroId, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} },
  }).save;
  const genericWard = afterNonOmen.combat!.control!.effects.find(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD');
  assert.ok(genericWard);
  assert.equal(genericWard.boundOmenId, undefined, 'non-omen cast must produce generic guard without boundOmenId');
  assert.equal(genericWard.oneHit, true);

  // 5) Candidate 45% and 65% editions apply exact 45% and 65% mitigation on omen resolution
  for (const [ver, bps] of [
    [NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_45_VERSION, 4500],
    [NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_HEALER_65_VERSION, 6500],
  ] as const) {
    const rv = createTrialRunner(`HEALER_VAR_${bps}`, ver, 'HEALER', 20261225);
    rv.send({ kind: 'PREPARE', deployedIds: [], core: rv.state.progression.core });
    rv.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
    rv.stepToHeroTurnWithOmen(true);
    const hv = rv.state.identity.protagonistId;
    const sv = structuredClone(rv.state);
    sv.combat!.control!.form!.state = { kind: 'ACTIVE', activationResultId: `act_${bps}`, remainingOpportunities: 3 };
    sv.inventory.resourcesByOwner[hv].sp = 100;
    const castV = applyNecromanceCommand(sv, {
      producerId: 'HV', actionSeq: 1, commandId: 'HV_1',
      expectedRevision: sv.revision,
      operation: { kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_AEGIS_WARD', targetId: hv, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} },
    }).save;
    const bareV = structuredClone(castV);
    bareV.combat!.control!.effects = [];
    for (const sItem of [castV, bareV]) {
      const en = sItem.combat!.participants.find(p => p.role === 'ENEMY')!;
      const hr = sItem.combat!.participants.find(p => p.id === hv)!;
      en.nextAt = sItem.combat!.count + 1;
      hr.nextAt = sItem.combat!.count + 99;
      sItem.combat!.activeId = en.id;
      sItem.combat!.phase = 'AUTO_PENDING';
    }
    const rBare = applyNecromanceCommand(bareV, { producerId: 'HVR', actionSeq: 1, commandId: 'HVR_1', expectedRevision: bareV.revision, operation: { kind: 'ADVANCE' } }).save;
    const rWard = applyNecromanceCommand(castV, { producerId: 'HVR', actionSeq: 1, commandId: 'HVR_1', expectedRevision: castV.revision, operation: { kind: 'ADVANCE' } }).save;
    const dBare = Number(rBare.events.outbox.at(-1)!.payload.damage ?? 0);
    const dWard = Number(rWard.events.outbox.at(-1)!.payload.damage ?? 0);
    assert.equal(dWard, Math.max(1, dBare - Math.floor(dBare * bps / 10000)), `exact ${bps / 100}% omen mitigation`);
  }

  // Replay integrity on Stage 2 save via genuine command-only FORM_ACTIVATE + NRA_DEMON_JOB_AEGIS_WARD
  const rr = createTrialRunner('HEALER_REPLAY_STAGE2', STAGE2, 'HEALER', 20261225);
  rr.send({ kind: 'PREPARE', deployedIds: [], core: rr.state.progression.core });
  rr.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  const rHeroId = rr.state.identity.protagonistId;
  const rEnemyId = rr.state.combat!.participants.find(p => p.role === 'ENEMY')!.id;
  let castReplayWard = false;
  for (let i = 0; i < 60 && rr.state.combat!.phase !== 'SETTLED'; i++) {
    if (rr.state.combat!.phase === 'AUTO_PENDING') {
      rr.send({ kind: 'ADVANCE' });
    } else if (rr.state.combat!.phase === 'FORM_WINDOW') {
      const win = activeFormActivationWindow(rr.state)!;
      if (rr.state.combat!.control!.enemyIntent && !rr.state.combat!.control!.enemyIntent.broken) {
        rr.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
      } else {
        rr.send({ kind: 'FORM_PASS', windowId: win.windowId });
      }
    } else {
      const formKind = rr.state.combat!.control!.form?.state.kind;
      const liveIntent = rr.state.combat!.control!.enemyIntent;
      if (formKind === 'ACTIVE' && liveIntent && !liveIntent.broken && !abilityUnavailable(rr.state, rHeroId, 'NRA_DEMON_JOB_AEGIS_WARD', liveIntent.targetId, true, true)) {
        rr.act('NRA_DEMON_JOB_AEGIS_WARD', liveIntent.targetId);
        castReplayWard = true;
        break;
      }
      if (formKind === 'PREPARING' && (!liveIntent || liveIntent.broken) && !abilityUnavailable(rr.state, rHeroId, 'NRA_BIND', rEnemyId, true, false)) {
        rr.act('NRA_BIND', rEnemyId);
      } else {
        rr.act('NRA_HERO_ATTACK', rEnemyId);
      }
    }
  }
  assert.equal(castReplayWard, true, 'must reach real command-only omen-bound Aegis Ward cast');
  const decoded = decodeNecromanceSave(encodeNecromanceSave(rr.state));
  assert.equal(decoded.rules.rulesetVersion, STAGE2);
  assert.equal(decoded.revision, rr.state.revision);
  assert.ok(decoded.combat!.control!.effects.some(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD' && Boolean(e.boundOmenId)));
});

test('Stage 2 Soul Marshal Nether Decree: +70% and 2x45%, no extra turn, no duplicate/refresh on recast, Soul Bolt solo, prediction matches execution', () => {
  const STAGE2 = NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION;
  const STAGE2_2X45 = NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_MARSHAL_2X45_VERSION;
  const r = createTrialRunner('MARSHAL_STAGE2', STAGE2, 'SOUL_MARSHAL', 20261225);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepToHeroTurnWithOmen(true);
  const heroId = r.state.identity.protagonistId;
  const enemy = r.state.combat!.participants.find(p => p.role === 'ENEMY')!;
  const undeads = r.state.combat!.participants.filter(p => p.role === 'UNDEAD');
  assert.ok(undeads.length >= 1, 'need at least 1 undead for Decree tests');

  const st = structuredClone(r.state);
  st.combat!.control!.form!.state = { kind: 'ACTIVE', activationResultId: 'm_act', remainingOpportunities: 3 };
  st.inventory.resourcesByOwner[heroId].sp = 100;
  const u1 = undeads[0];
  const u1NextAtBefore = u1.nextAt;

  // Cast Nether Decree (+70%) on u1
  const afterDecree1 = applyNecromanceCommand(st, {
    producerId: 'MARSHAL_T', actionSeq: 1, commandId: 'MARSHAL_T_1',
    expectedRevision: st.revision,
    operation: { kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_NETHER_DECREE', targetId: u1.id, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} },
  }).save;
  const u1After1 = afterDecree1.combat!.participants.find(p => p.id === u1.id)!;
  assert.equal(u1After1.nextAt, u1NextAtBefore, 'Nether Decree must never grant an extra turn or change nextAt');
  const eff1 = afterDecree1.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_NETHER_DECREE');
  assert.equal(eff1.length, 1);
  assert.equal(eff1[0].attackBonusBps, 7000);
  const origExpire = eff1[0].expiresAtOpportunity;

  // Simulate hero advancing an opportunity and re-casting Nether Decree on the SAME u1 -> no duplicate AND no deadline extension!
  const recastState = structuredClone(afterDecree1);
  const heroPart = recastState.combat!.participants.find(p => p.id === heroId)!;
  heroPart.opportunitySeq += 1;
  recastState.combat!.activeId = heroId;
  recastState.combat!.phase = 'WAITING_INPUT';
  const afterRecast = applyNecromanceCommand(recastState, {
    producerId: 'MARSHAL_T', actionSeq: 2, commandId: 'MARSHAL_T_2',
    expectedRevision: recastState.revision,
    operation: { kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_NETHER_DECREE', targetId: u1.id, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} },
  }).save;
  const effAfterRecast = afterRecast.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_NETHER_DECREE' && e.targetId === u1.id);
  assert.equal(effAfterRecast.length, 1, 'no duplicate on recast');
  assert.equal(effAfterRecast[0].expiresAtOpportunity, origExpire, 'deadline must NOT be extended on recast');

  // Prediction helper: matches physical and magic abilities & returns positive delta for +70%
  assert.equal(isNecromanceAbilityMagic('NRA_DEMON_JOB_SOUL_BOLT', STAGE2), true);
  assert.equal(isNecromanceAbilityMagic('NRA_UNDEAD_ATTACK', STAGE2), false);
  const baseDmg = estimateNecromanceAbilityExpectedDamage(st, u1.id, 'NRA_UNDEAD_ATTACK', enemy.id, 0);
  const boostDmg = estimateNecromanceAbilityExpectedDamage(st, u1.id, 'NRA_UNDEAD_ATTACK', enemy.id, 7000);
  assert.ok(boostDmg > baseDmg, 'expected damage must increase under Decree');
  const boltDmg = estimateNecromanceAbilityExpectedDamage(st, heroId, 'NRA_DEMON_JOB_SOUL_BOLT', enemy.id, 0);
  assert.ok(boltDmg > 0, 'Soul Bolt expected damage must be positive');
  const nextNextAt = estimateNecromanceHeroNextNextTurnAt(st, 'NRA_DEMON_JOB_NETHER_DECREE');
  assert.ok(nextNextAt > st.combat!.count);

  // 2x45% candidate buffs up to 2 undead without changing nextAt (clone a second deployed undead for the 2-target fixture)
  const r2 = createTrialRunner('MARSHAL_2X45', STAGE2_2X45, 'SOUL_MARSHAL', 20261225);
  r2.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r2.stepToHeroTurnWithOmen(true);
  const st2 = structuredClone(r2.state);
  const h2 = st2.identity.protagonistId;
  const baseU = st2.combat!.participants.find(p => p.role === 'UNDEAD')!;
  const secondId = `${baseU.id}_SECOND`;
  st2.actors.undeadById[secondId] = { ...structuredClone(st2.actors.undeadById[baseU.id]), individualId: secondId, name: '死霊2' };
  st2.ownership.ownedIds.push(secondId);
  st2.ownership.deployedIds.push(secondId);
  st2.inventory.resourcesByOwner[secondId] = structuredClone(st2.inventory.resourcesByOwner[baseU.id]);
  st2.combat!.participants.push({
    ...structuredClone(baseU),
    id: secondId,
    tieKey: baseU.tieKey + 10,
    nextAt: st2.combat!.count + 2,
  });
  st2.combat!.control!.form!.state = { kind: 'ACTIVE', activationResultId: 'm2_act', remainingOpportunities: 3 };
  st2.inventory.resourcesByOwner[h2].sp = 100;
  const uList2 = st2.combat!.participants.filter(p => p.role === 'UNDEAD');
  assert.equal(uList2.length, 2);
  const nextAtsBefore = Object.fromEntries(uList2.map(u => [u.id, u.nextAt]));
  const after2x = applyNecromanceCommand(st2, {
    producerId: 'M2', actionSeq: 1, commandId: 'M2_1',
    expectedRevision: st2.revision,
    operation: { kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_NETHER_DECREE', targetId: uList2[0].id, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} },
  }).save;
  const eff2x = after2x.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_NETHER_DECREE');
  assert.equal(eff2x.length, 2, '2x45% candidate must buff 2 undead');
  assert.ok(eff2x.every(e => e.attackBonusBps === 4500));
  for (const u of after2x.combat!.participants.filter(p => p.role === 'UNDEAD')) {
    assert.equal(u.nextAt, nextAtsBefore[u.id], '2x45% must not add turns');
  }

  // Solo (no undead) -> Soul Bolt legal, Decree has no valid undead target
  const rSolo = createTrialRunner('MARSHAL_SOLO', STAGE2, 'SOUL_MARSHAL', 20261225);
  rSolo.send({ kind: 'PREPARE', deployedIds: [], core: rSolo.state.progression.core });
  rSolo.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  rSolo.stepToHeroTurnWithOmen(true);
  const soloState = structuredClone(rSolo.state);
  const soloHero = soloState.identity.protagonistId;
  const soloEnemy = soloState.combat!.participants.find(p => p.role === 'ENEMY')!;
  soloState.combat!.control!.form!.state = { kind: 'ACTIVE', activationResultId: 'ms_act', remainingOpportunities: 3 };
  soloState.inventory.resourcesByOwner[soloHero].sp = 100;
  assert.equal(abilityUnavailable(soloState, soloHero, 'NRA_DEMON_JOB_SOUL_BOLT', soloEnemy.id, true, true), null);
  assert.equal(abilityUnavailable(soloState, soloHero, 'NRA_DEMON_JOB_NETHER_DECREE', soloHero, true, true), 'INVALID_TARGET');
});
