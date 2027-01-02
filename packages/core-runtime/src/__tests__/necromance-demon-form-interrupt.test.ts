import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  NECROMANCE_CAMPAIGN_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NECROMANCE_EQUIPMENT_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NecromanceExecutionRules,
  NecromanceRules,
  canonicalJson,
  demonFormInterruptForVersion,
  hasNecromanceDemonFormInterrupt,
  nextRegionUpgradeVersion,
  hasNecromanceWedgeRedesign,
  necromanceDemonFormJobSkillsForVersion,
  necromanceBattleCues,
  necromanceFormInterruptPolicyForVersion,
  necromanceFormTuningForVersion,
} from '@necromance/cardinal-engine';
import {
  activeFormActivationWindow,
  applyNecromanceCommand,
  canActivateForm,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  formActionUnavailable,
  formActivateUnavailable,
  formPassUnavailable,
  isFormInterruptSkillPending,
  isProtagonistIncapacitated,
  previewNecromanceCombatOrder,
  previewNecromanceFormActivation,
  previewNecromanceTacticalAction,
  type Command,
  type NecromanceSave,
  type Operation,
} from '../index.js';

const LEGACY_LATEST = 'NB-SUPPLY-CONTACT-1.69.0';
const TRIAL_SUPPLY = NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION;
const TRIAL_CAMPAIGN = NECROMANCE_CAMPAIGN_DEMON_FORM_INTERRUPT_TRIAL_VERSION;
const TRIAL_EQUIPMENT = NECROMANCE_EQUIPMENT_DEMON_FORM_INTERRUPT_TRIAL_VERSION;

function createRunner(
  rulesetVersion: string,
  worldId: string,
  seed = 20261225,
  purpose?: 'AUDIT' | 'TRIAL' | 'JOB_PILOT' | 'JOB_PROGRESSION_TRIAL',
) {
  let s = createNecromanceGame({ worldId, seed, rulesetVersion, ...(purpose ? { purpose } : {}) });
  const command = (operation: Operation, producerId = 'P0_FORM_TEST'): Command => {
    const seq = (s.receipts.byProducer[producerId]?.highWater ?? 0) + 1;
    return {
      producerId,
      actionSeq: seq,
      commandId: `${worldId}_${producerId}_${seq}`,
      expectedRevision: s.revision,
      operation,
    };
  };
  const send = (operation: Operation, producerId = 'P0_FORM_TEST') => {
    const cmd = command(operation, producerId);
    const res = applyNecromanceCommand(s, cmd);
    s = res.save;
    return { command: cmd, result: res.result };
  };
  const act = (
    abilityId: string,
    targetId: string,
    directive: Extract<Operation, { kind: 'ACT_FORM' }>['directive'] = null,
    mode: 'NONE' | 'ACTIVATE' | 'DISMISS' = 'NONE',
  ) => send({
    kind: 'ACT_FORM',
    abilityId,
    targetId,
    mode,
    strikeBinding: 'KEEP',
    directive,
    policyChanges: {},
  });
  const stepAuto = (passWindows = false, limit = 200) => {
    let n = 0;
    while (s.combat && (s.combat.phase === 'AUTO_PENDING' || (passWindows && s.combat.phase === 'FORM_WINDOW'))) {
      assert.ok(++n < limit, 'stepAuto exceeded guard');
      if (s.combat.phase === 'FORM_WINDOW') {
        const win = activeFormActivationWindow(s);
        assert.ok(win && win.isInterrupt);
        send({ kind: 'FORM_PASS', windowId: win.windowId });
      } else {
        send({ kind: 'ADVANCE' });
      }
    }
  };
  return {
    get s() { return s; },
    set s(v: NecromanceSave) { s = v; },
    command,
    send,
    act,
    stepAuto,
    heroId: () => s.identity.protagonistId,
    enemyId: () => s.combat!.participants.find(p => p.role === 'ENEMY')!.id,
    undeadIds: () => s.combat!.participants.filter(p => p.role === 'UNDEAD').map(p => p.id),
    participant: (id: string) => s.combat!.participants.find(p => p.id === id)!,
    form: () => s.combat!.control!.form!,
    phase: () => s.combat!.phase,
  };
}

/**
 * Starts a replayable JOB_PROGRESSION_TRIAL GATE boss battle on the P0 trial edition
 * (Demon Form already learned, bossBreak enabled, real enemy omens, clean replay).
 */
function startTrialBossBattle(worldId: string, seed = 42, rulesetVersion = TRIAL_SUPPLY) {
  const r = createRunner(rulesetVersion, worldId, seed, 'JOB_PROGRESSION_TRIAL');
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'GATE' });
  r.stepAuto();
  assert.equal(r.phase(), 'WAITING_INPUT');
  return r;
}

/**
 * Completes the two preparation marks (NECROMANCY + HERO) and advances until
 * the first FORM_WINDOW opens right before an upcoming automatic turn.
 */
function advanceToReadyFormWindow(r: ReturnType<typeof createRunner>) {
  const enemy = r.enemyId();
  let guard = 0;
  while (r.phase() !== 'SETTLED' && r.phase() !== 'FORM_WINDOW' && ++guard < 60) {
    if (r.phase() === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
      continue;
    }
    const st = r.form().state;
    if (st.kind === 'PREPARING' && st.necromancyActionId === null) {
      r.act('NRA_BIND', enemy);
    } else {
      r.act('NRA_HERO_ATTACK', enemy);
    }
  }
  assert.equal(r.form().state.kind, 'READY');
  assert.equal(r.phase(), 'FORM_WINDOW');
  return activeFormActivationWindow(r.s)!;
}

/**
 * Reaches a real opening battle on 1.70.0 with 1 deployed undead + Demon Form learning,
 * returning at battle start for undead/enemy/hero interrupt scenarios.
 */
function startTrialBattleWithUndead(worldId: string, seed = 42, rulesetVersion = TRIAL_SUPPLY) {
  const r = createRunner(rulesetVersion, worldId, seed);
  r.send({ kind: 'OPENING_DISMISS_PROLOGUE' });
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  let guard = 0;
  while (r.s.combat && r.phase() !== 'SETTLED' && ++guard < 200) {
    if (r.phase() === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else if (r.phase() === 'FORM_WINDOW') {
      r.send({ kind: 'FORM_PASS', windowId: activeFormActivationWindow(r.s)!.windowId });
    } else {
      r.act('NRA_HERO_ATTACK', r.enemyId());
    }
  }
  assert.equal(r.s.combat?.outcome, 'VICTORY');
  const opp = r.s.ownership.opportunities.find(o => o.choice === null)!;
  r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'ACQUIRE' });
  const undeadId = r.s.ownership.ownedIds[0];
  assert.ok(undeadId);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'PREPARE_FIRST_UNDEAD', individualId: undeadId });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  // Enable Demon Form learning & high-HP enemy fixture for isolated multi-actor battle tests.
  r.s.progression.hero = { level: 10, xp: 0 };
  r.s.progression.necromancy = { level: 10, xp: 0 };
  r.s.progression.formLearning = { sourceResultId: 'TRIAL_INTERRUPT_FORM', scope: 'AUDIT_NOT_STORY_PROGRESS' };
  r.s.progression.training = {
    learned: [],
    lessonResults: [],
    loadout: { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND'] },
  };
  r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  for (const tileId of ['wolf', 'refuge', 'barracks']) {
    r.send({ kind: 'OPENING_BOARD_STEP', tileId });
    if (r.s.combat && r.phase() !== 'SETTLED') break;
  }
  assert.ok(r.s.combat && r.phase() !== 'SETTLED', 'expected active sortie-2 battle');
  const enemy = r.participant(r.enemyId());
  enemy.stats.maxHp = 20000;
  if (enemy.stats18) enemy.stats18.maxHp = 20000;
  r.s.inventory.resourcesByOwner[enemy.id].hp = 20000;
  return r;
}

test('feature gate, versioned tuning inheritance, common demon skills preservation, and legacy rulesDigest invariance', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.155.0');
  assert.equal(TRIAL_SUPPLY, 'NB-SUPPLY-CONTACT-1.70.0');
  assert.equal(TRIAL_CAMPAIGN, 'NB-CAMPAIGN-ENTRY-1.74.0');
  assert.equal(TRIAL_EQUIPMENT, 'NB-EQUIPMENT-1.63.0');

  for (const v of [TRIAL_SUPPLY, TRIAL_CAMPAIGN, TRIAL_EQUIPMENT]) {
    assert.equal(hasNecromanceDemonFormInterrupt(v), true, v);
    assert.deepEqual(demonFormInterruptForVersion(v), {
      enabled: true,
      turnOrderMode: 'BORROW_NEXT_HERO_TURN',
      windowTriggers: ['READY_BEFORE_AUTO', 'OMEN_BEFORE_RESOLVE'],
    });
    assert.deepEqual(necromanceFormInterruptPolicyForVersion(v), {
      enabled: true,
      turnOrderMode: 'BORROW_NEXT_HERO_TURN',
      windowTriggers: ['READY_BEFORE_AUTO', 'OMEN_BEFORE_RESOLVE'],
    });
    assert.ok(NECROMANCE_EXECUTION_REGISTRY[v].includes('DEMON_FORM_INTERRUPT_TRIAL'), v);
    // Inherited from current edition (1.62.0+): no hardcoded overrides.
    assert.deepEqual(necromanceFormTuningForVersion(v), necromanceFormTuningForVersion(LEGACY_LATEST));
    assert.deepEqual(necromanceFormTuningForVersion(v), {
      opportunities: 4,
      recoveryNormalActions: 3,
      activationSp: 20,
      strikeBreakBonusBps: 1000,
    });
    // Common Demon Form skills remain registered in both legacy and trial editions during P0.
    const abilities = NecromanceExecutionRules.availableAbilityIds(v);
    assert.ok(abilities.includes('NRA_DEMON_STRIKE'));
    assert.ok(abilities.includes('NRA_DEMON_GUARD'));
    assert.ok(abilities.includes('NRA_DEMON_SUPPORT'));
  }

  for (const legacy of [LEGACY_LATEST, 'NB-SUPPLY-CONTACT-1.62.0', 'NB-SUPPLY-CONTACT-1.61.0', 'NB-FORM-1.0.0']) {
    assert.equal(hasNecromanceDemonFormInterrupt(legacy), false, legacy);
    assert.equal(demonFormInterruptForVersion(legacy), undefined, legacy);
    assert.equal(necromanceFormInterruptPolicyForVersion(legacy).enabled, false, legacy);
    assert.equal(NECROMANCE_EXECUTION_REGISTRY[legacy].includes('DEMON_FORM_INTERRUPT_TRIAL'), false, legacy);
  }

  assert.notEqual(
    NecromanceExecutionRules.binding(TRIAL_SUPPLY).rulesDigest,
    NecromanceExecutionRules.binding(LEGACY_LATEST).rulesDigest,
  );

  // Explicit base upgrade from 1.69.0 -> 1.70.0 replays cleanly.
  const r = createRunner(LEGACY_LATEST, 'DF_P0_UPGRADE', 11);
  r.send({ kind: 'OPENING_DISMISS_PROLOGUE' });
  const beforeBytes = encodeNecromanceSave(r.s);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: TRIAL_SUPPLY });
  assert.equal(r.s.rules.rulesetVersion, TRIAL_SUPPLY);
  assert.equal(hasNecromanceDemonFormInterrupt(r.s.rules.rulesetVersion), true);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  assert.equal(decodeNecromanceSave(beforeBytes).rules.rulesetVersion, LEGACY_LATEST);
});

test('normal saves upgrade along the promoted branch and replay with all demon form features', () => {
  const r = createRunner(LEGACY_LATEST, 'DF_LATEST_UPGRADE', 11);
  r.send({ kind: 'OPENING_DISMISS_PROLOGUE' });
  const original = encodeNecromanceSave(r.s);
  for (const expected of ['1.70.0', '1.74.0', '1.75.0', '1.83.0', '1.84.0', '1.85.0', '1.86.0', '1.87.0', '1.88.0', '1.89.0', '1.90.0', '1.91.0', '1.92.0', '1.93.0', '1.94.0', '1.95.0', '1.96.0', '1.97.0', '1.98.0', '1.99.0', '1.100.0', '1.101.0', '1.102.0', '1.103.0', '1.104.0', '1.105.0', '1.106.0', '1.107.0', '1.108.0', '1.109.0', '1.110.0', '1.111.0', '1.112.0', '1.113.0', '1.114.0', '1.115.0', '1.116.0', '1.117.0', '1.118.0', '1.119.0', '1.120.0', '1.121.0', '1.122.0', '1.123.0', '1.124.0', '1.125.0', '1.126.0', '1.127.0', '1.128.0', '1.129.0', '1.130.0', '1.131.0', '1.132.0', '1.133.0', '1.134.0', '1.135.0', '1.136.0', '1.137.0', '1.138.0', '1.139.0', '1.140.0', '1.141.0', '1.142.0', '1.143.0', '1.144.0', '1.145.0', '1.146.0', '1.147.0', '1.148.0', '1.149.0', '1.150.0', '1.151.0', '1.152.0', '1.153.0', '1.154.0', '1.155.0']) {
    const rulesetVersion = nextRegionUpgradeVersion(r.s.rules.rulesetVersion);
    assert.equal(rulesetVersion, 'NB-SUPPLY-CONTACT-' + expected);
    r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion });
    assert.equal(r.s.rules.rulesetVersion, rulesetVersion);
  }
  assert.equal(nextRegionUpgradeVersion(r.s.rules.rulesetVersion), undefined);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  assert.equal(decodeNecromanceSave(original).rules.rulesetVersion, LEGACY_LATEST);
  const fresh = createRunner(NECROMANCE_LATEST_EXECUTION_VERSION, 'DF_LATEST_NEW', 12);
  for (const { rules } of [fresh.s, r.s]) {
    assert.equal(hasNecromanceDemonFormInterrupt(rules.rulesetVersion), true);
    assert.equal(hasNecromanceWedgeRedesign(rules.rulesetVersion), true);
    assert.equal(new Set(necromanceDemonFormJobSkillsForVersion(rules.rulesetVersion).skills.map(skill => skill.jobId)).size, 19);
  }
});

test('two distinct preparation marks reach READY and separate FORM_ACTIVATE works on hero own turn without adding an extra slot', () => {
  const r = startTrialBossBattle('DF_P0_OWN_TURN', 101);
  const hero = r.heroId();
  const enemy = r.enemyId();
  const tuning = necromanceFormTuningForVersion(TRIAL_SUPPLY);

  assert.equal(r.form().state.kind, 'PREPARING');
  // 1st mark: HERO source (NRA_HERO_ATTACK)
  r.act('NRA_HERO_ATTACK', enemy);
  const prepState = r.form().state;
  assert.equal(prepState.kind, 'PREPARING');
  if (prepState.kind === 'PREPARING') {
    assert.ok(prepState.heroActionId !== null);
    assert.equal(prepState.necromancyActionId, null);
  }
  r.stepAuto();

  // Hero guard without absorbing a hit does not complete READY.
  r.act('NRA_HERO_GUARD', hero);
  assert.equal(r.form().state.kind, 'PREPARING');
  r.stepAuto();

  // 2nd mark: NECROMANCY source (NRA_BIND) -> READY!
  r.act('NRA_BIND', enemy);
  const readyState = r.form().state;
  assert.equal(readyState.kind, 'READY');
  if (readyState.kind === 'READY') {
    assert.notEqual(readyState.heroActionId, readyState.necromancyActionId);
  }

  // Step to Hero's own turn while still READY (passing any interrupt window if one opened).
  r.stepAuto(true);
  assert.equal(r.phase(), 'WAITING_INPUT');
  assert.equal(r.s.combat!.activeId, hero);
  assert.equal(r.form().state.kind, 'READY');

  // Legacy combined ACT_FORM(mode='ACTIVATE') is rejected on 1.70.0 in favor of FORM_ACTIVATE.
  assert.equal(formActionUnavailable(r.s, 'ACTIVATE', 'NRA_DEMON_STRIKE'), 'USE_FORM_ACTIVATE');
  assert.throws(
    () => r.act('NRA_DEMON_STRIKE', enemy, null, 'ACTIVATE'),
    /USE_FORM_ACTIVATE/,
  );

  // Own-turn FORM_ACTIVATE: no extra turn slot, pendingInterrupt stays null, SP deducted once, FORM_CHANGED emitted.
  const ownWin = activeFormActivationWindow(r.s)!;
  assert.equal(ownWin.trigger, 'HERO_TURN');
  assert.equal(ownWin.isInterrupt, false);
  assert.equal(canActivateForm(r.s, ownWin.windowId), true);

  const forecast = previewNecromanceFormActivation(r.s, ownWin.windowId)!;
  assert.ok(forecast);
  assert.equal(forecast.interrupted, false);
  assert.equal(forecast.activationSp, tuning.activationSp);
  assert.equal(forecast.remainingOpportunities, tuning.opportunities);

  const heroBefore = structuredClone(r.participant(hero));
  const spBefore = r.s.inventory.resourcesByOwner[hero].sp;
  const enemyHpBefore = r.s.inventory.resourcesByOwner[enemy].hp;
  const eventsBefore = r.s.events.outbox.length;

  r.send({ kind: 'FORM_ACTIVATE', windowId: ownWin.windowId });
  const newEvents = r.s.events.outbox.slice(eventsBefore);
  const formChanged = newEvents.find(e => e.kind === 'FORM_CHANGED');
  assert.ok(formChanged);
  assert.equal(formChanged.payload.interrupted, false);
  assert.equal(necromanceBattleCues(newEvents, hero).some(c => c.kind === 'form' && c.detail === 'ACTIVE'), true);

  // Transformation alone deals no damage and creates no extra slot.
  assert.equal(r.s.inventory.resourcesByOwner[enemy].hp, enemyHpBefore);
  assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - tuning.activationSp);
  assert.equal(r.s.inventory.resourcesByOwner[hero].sp, forecast.spAfter);
  assert.equal(r.form().state.kind, 'ACTIVE');
  assert.equal(r.form().pendingInterrupt, null);
  assert.equal(r.phase(), 'WAITING_INPUT');
  assert.equal(r.participant(hero).opportunitySeq, heroBefore.opportunitySeq);

  // Choose skill on the same turn -> normal CTB nextAt = count + wait and 1 opportunity consumed.
  const countBeforeSkill = r.s.combat!.count;
  const expectedWait = NecromanceExecutionRules.wait(
    NecromanceRules.ability('NRA_DEMON_STRIKE').nextWait,
    heroBefore.stats.agi,
  );
  r.act('NRA_DEMON_STRIKE', enemy);
  const heroAfter = r.participant(hero);
  assert.equal(heroAfter.nextAt, countBeforeSkill + expectedWait);
  const activeAfter = r.form().state;
  assert.equal(activeAfter.kind, 'ACTIVE');
  if (activeAfter.kind === 'ACTIVE') {
    assert.equal(activeAfter.remainingOpportunities, tuning.opportunities - 1);
  }
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('interrupt before ENEMY turn borrows next hero turn, prevents duplicate hero turn, and matches canonical forecasts', () => {
  const r = startTrialBossBattle('DF_P0_ENEMY_INT', 202);
  const hero = r.heroId();
  const enemy = r.enemyId();
  const tuning = necromanceFormTuningForVersion(TRIAL_SUPPLY);

  const win = advanceToReadyFormWindow(r);
  assert.equal(win.isInterrupt, true);
  assert.equal(win.upcomingActorId, enemy);

  // ADVANCE is rejected while FORM_WINDOW is open.
  assert.throws(() => r.send({ kind: 'ADVANCE' }), /FORM_WINDOW_PENDING/);

  const heroBefore = structuredClone(r.participant(hero));
  const enemyBefore = structuredClone(r.participant(enemy));
  const countAtWindow = r.s.combat!.count;
  const spBefore = r.s.inventory.resourcesByOwner[hero].sp;

  // Forecast matches activation result.
  const activateForecast = previewNecromanceFormActivation(r.s, win.windowId)!;
  assert.ok(activateForecast);
  assert.equal(activateForecast.interrupted, true);
  assert.equal(activateForecast.originalHeroNextAt, heroBefore.nextAt);
  assert.equal(activateForecast.order[0].id, hero);
  assert.equal(activateForecast.order[0].active, true);
  assert.equal(activateForecast.order[0].interrupted, true);
  // Hero appears exactly once (no duplicate slot).
  assert.equal(activateForecast.order.filter(e => e.id === hero).length, 1);

  r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
  assert.equal(r.phase(), 'WAITING_INPUT');
  assert.equal(r.s.combat!.activeId, hero);
  assert.equal(isFormInterruptSkillPending(r.s), true);
  assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - tuning.activationSp);
  assert.equal(r.form().pendingInterrupt?.originalHeroNextAt, heroBefore.nextAt);
  assert.equal(r.form().pendingInterrupt?.interruptedActorId, enemy);
  assert.deepEqual(previewNecromanceCombatOrder(r.s), activateForecast.order);
  // ADVANCE is forbidden until interrupt skill is chosen.
  assert.throws(() => r.send({ kind: 'ADVANCE' }), /NOT_AUTOMATIC_TURN/);

  // Reload right after FORM_ACTIVATE preserves WAITING_INPUT + pendingInterrupt with no double SP or turn.
  const savedPending = encodeNecromanceSave(r.s);
  const reloadedPending = decodeNecromanceSave(savedPending);
  assert.deepEqual(reloadedPending, r.s);
  assert.equal(isFormInterruptSkillPending(reloadedPending), true);
  assert.equal(reloadedPending.inventory.resourcesByOwner[hero].sp, spBefore - tuning.activationSp);
  r.s = reloadedPending;

  // Skill preview matches actual borrowed-turn CTB recomputation.
  const strikeAction: Extract<Operation, { kind: 'ACT_FORM' }> = {
    kind: 'ACT_FORM', mode: 'NONE', abilityId: 'NRA_DEMON_STRIKE',
    targetId: enemy, strikeBinding: 'KEEP', directive: null, policyChanges: {},
  };
  const skillOrderPreview = previewNecromanceCombatOrder(r.s, 'NRA_DEMON_STRIKE');
  const tacticalPreview = previewNecromanceTacticalAction(r.s, strikeAction)!;
  assert.ok(tacticalPreview);

  const expectedWait = NecromanceExecutionRules.wait(
    NecromanceRules.ability('NRA_DEMON_STRIKE').nextWait,
    heroBefore.stats.agi,
  );
  const expectedHeroNextAt = Math.max(countAtWindow, heroBefore.nextAt) + expectedWait;
  assert.equal(skillOrderPreview.find(e => e.id === hero)!.nextAt, expectedHeroNextAt);
  assert.equal(tacticalPreview.order.find(e => e.id === hero)!.nextAt, expectedHeroNextAt);

  r.send(strikeAction);
  assert.equal(isFormInterruptSkillPending(r.s), false);
  assert.equal(r.form().pendingInterrupt, null);
  assert.equal(r.participant(hero).nextAt, expectedHeroNextAt);
  // Enemy goes next at its scheduled time (no rollback of enemy schedule, no duplicate hero turn).
  assert.equal(r.phase(), 'AUTO_PENDING');
  assert.equal(r.s.combat!.activeId, enemy);
  assert.equal(r.s.combat!.count, enemyBefore.nextAt);
  const activeAfter = r.form().state;
  if (activeAfter.kind === 'ACTIVE') {
    assert.equal(activeAfter.remainingOpportunities, tuning.opportunities - 1);
  }
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('interrupt before UNDEAD turn executes Hero -> Undead -> next actor without duplicate hero turn', () => {
  const r = startTrialBattleWithUndead('DF_P0_UNDEAD_INT', 303);
  const hero = r.heroId();
  const enemy = r.enemyId();
  const undead = r.undeadIds()[0];
  assert.ok(undead);

  r.stepAuto();
  assert.equal(r.s.combat!.activeId, hero);
  // 1st mark: NECROMANCY (NRA_BIND)
  r.act('NRA_BIND', enemy);
  r.stepAuto();
  assert.equal(r.s.combat!.activeId, hero);

  // Schedule Undead immediately after Hero's current count and before Hero's post-attack nextAt & Enemy.
  const currentCount = r.s.combat!.count;
  const heroAttackWait = NecromanceExecutionRules.wait(
    NecromanceRules.ability('NRA_HERO_ATTACK').nextWait,
    r.participant(hero).stats.agi,
  );
  assert.ok(heroAttackWait >= 2);
  r.participant(undead).nextAt = currentCount + 1;
  r.participant(enemy).nextAt = currentCount + heroAttackWait + 40;

  // 2nd mark: HERO (bare ACT command in normal mode) -> READY! Next lowest is Undead at currentCount + 1.
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });

  assert.equal(r.form().state.kind, 'READY');
  assert.equal(r.phase(), 'FORM_WINDOW');
  const win = activeFormActivationWindow(r.s)!;
  assert.equal(win.trigger, 'READY_BEFORE_AUTO');
  assert.equal(win.upcomingActorId, undead);

  const originalHeroNextAt = r.participant(hero).nextAt;
  assert.equal(originalHeroNextAt, currentCount + heroAttackWait);
  assert.ok(originalHeroNextAt > currentCount + 1);

  r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
  assert.equal(r.phase(), 'WAITING_INPUT');
  assert.equal(r.s.combat!.activeId, hero);

  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });

  // Hero's nextAt was borrowed from originalHeroNextAt, and Undead is next!
  assert.equal(r.participant(hero).nextAt, Math.max(currentCount, originalHeroNextAt) + heroAttackWait);
  assert.equal(r.phase(), 'AUTO_PENDING');
  assert.equal(r.s.combat!.activeId, undead);
  assert.equal(r.s.combat!.count, currentCount + 1);

  // Undead acts cleanly on ADVANCE.
  r.send({ kind: 'ADVANCE' });
  const lastAction = r.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
  assert.equal(lastAction.payload.actorId, undead);
});

test('OMEN_BEFORE_RESOLVE opens once per omenId, supports break interruption and non-break preservation, and never reopens for same omen/period', () => {
  const r = startTrialBossBattle('DF_P0_OMEN', 404);
  const hero = r.heroId();
  const enemy = r.enemyId();

  // Reach READY and pass the first window.
  const win1 = advanceToReadyFormWindow(r);
  const periodId = win1.periodId;
  r.send({ kind: 'FORM_PASS', windowId: win1.windowId });
  assert.ok(r.form().consumedPeriodIds?.includes(periodId));

  // Verify READY_BEFORE_AUTO does NOT reopen in the same periodId, while a fresh omen opens OMEN_BEFORE_RESOLVE.
  let omenWindow: ReturnType<typeof activeFormActivationWindow> = null;
  let guard = 0;
  while (r.phase() !== 'SETTLED' && !omenWindow && ++guard < 80) {
    if (r.phase() === 'FORM_WINDOW') {
      const w = activeFormActivationWindow(r.s)!;
      assert.notEqual(w.trigger, 'READY_BEFORE_AUTO', 'same periodId must not reopen READY_BEFORE_AUTO');
      assert.equal(w.trigger, 'OMEN_BEFORE_RESOLVE');
      omenWindow = w;
      break;
    } else if (r.phase() === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      r.act('NRA_HERO_ATTACK', enemy);
    }
  }
  assert.ok(omenWindow, 'expected OMEN_BEFORE_RESOLVE window');
  assert.equal(omenWindow.trigger, 'OMEN_BEFORE_RESOLVE');
  assert.ok(omenWindow.omenId);
  assert.equal(omenWindow.upcomingActorId, enemy);
  assert.equal(r.s.combat!.control!.enemyIntent?.omenId, omenWindow.omenId);
  assert.equal(r.s.combat!.control!.enemyIntent?.broken, false);

  // Branch A: Pass this omen -> same omenId must NOT reopen even after reload or if delayed.
  {
    const rb = createRunner(TRIAL_SUPPLY, 'DF_P0_OMEN_PASS', 404, 'JOB_PROGRESSION_TRIAL');
    rb.s = structuredClone(r.s);
    rb.send({ kind: 'FORM_PASS', windowId: omenWindow.windowId });
    assert.ok(rb.form().consumedOmenIds?.includes(omenWindow.omenId!));
    assert.equal(rb.phase(), 'AUTO_PENDING');
    assert.equal(rb.s.combat!.activeId, enemy);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rb.s)), rb.s);
    // Advancing resolves the enemy omen normally.
    rb.send({ kind: 'ADVANCE' });
    const resolved = rb.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
    assert.equal(resolved.payload.actorId, enemy);
    assert.ok(['HEAVY', 'HEX', 'ENEMY_ATTACK'].includes(String(resolved.payload.abilityId)));
  }

  // Branch B: Interrupt on omen WITHOUT breaking it -> omen still resolves (not rolled back).
  {
    const rb = createRunner(TRIAL_SUPPLY, 'DF_P0_OMEN_NOBREAK', 404, 'JOB_PROGRESSION_TRIAL');
    rb.s = structuredClone(r.s);
    rb.s.combat!.control!.enemyIntent!.breakThreshold = 99999;
    rb.s.combat!.control!.enemyIntent!.breakGauge = 0;
    rb.send({ kind: 'FORM_ACTIVATE', windowId: omenWindow.windowId });
    rb.act('NRA_HERO_GUARD', hero);
    assert.equal(rb.s.combat!.control!.enemyIntent?.broken, false);
    assert.equal(rb.phase(), 'AUTO_PENDING');
    assert.equal(rb.s.combat!.activeId, enemy);
    rb.send({ kind: 'ADVANCE' });
    const resolved = rb.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
    assert.equal(resolved.payload.actorId, enemy);
    assert.notEqual(resolved.payload.abilityId, 'SKIP');
  }

  // Branch C: Interrupt on omen AND break it -> omen is broken and enemy skips!
  {
    const rb = createRunner(TRIAL_SUPPLY, 'DF_P0_OMEN_BREAK', 404, 'JOB_PROGRESSION_TRIAL');
    rb.s = structuredClone(r.s);
    const intent = rb.s.combat!.control!.enemyIntent!;
    intent.breakGauge = Math.max(0, (intent.breakThreshold ?? 100) - 1);
    rb.send({ kind: 'FORM_ACTIVATE', windowId: omenWindow.windowId });
    rb.act('NRA_DEMON_STRIKE', enemy);
    assert.equal(rb.s.combat!.control!.enemyIntent?.broken, true);
    assert.equal(rb.phase(), 'AUTO_PENDING');
    assert.equal(rb.s.combat!.activeId, enemy);
    rb.send({ kind: 'ADVANCE' });
    const skipped = rb.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
    assert.equal(skipped.payload.actorId, enemy);
    assert.equal(skipped.payload.abilityId, 'SKIP');
    assert.ok(skipped.payload.brokenFrom);
  }
});

test('same-timestamp tieKey ordering is preserved before and after borrowed-turn interrupt', () => {
  // Case 1: Undead (tieKey 1) and Enemy (tieKey 2) tied at exact same nextAt.
  const r = startTrialBattleWithUndead('DF_P0_TIEKEY', 505);
  const hero = r.heroId();
  const undead = r.undeadIds()[0];
  const enemy = r.enemyId();

  r.stepAuto();
  assert.equal(r.s.combat!.activeId, hero);
  r.act('NRA_BIND', enemy);
  r.stepAuto();
  assert.equal(r.s.combat!.activeId, hero);

  const now = r.s.combat!.count;
  const heroWait = NecromanceExecutionRules.wait(
    NecromanceRules.ability('NRA_HERO_ATTACK').nextWait,
    r.participant(hero).stats.agi,
  );
  assert.ok(heroWait >= 2);
  r.participant(undead).nextAt = now + 1;
  r.participant(enemy).nextAt = now + 1;
  assert.ok(r.participant(undead).tieKey < r.participant(enemy).tieKey);

  // Trigger READY with NRA_HERO_ATTACK -> Hero nextAt = now + heroWait > now + 1, so Undead (tieKey 1) wins tie at now + 1.
  r.act('NRA_HERO_ATTACK', enemy);
  assert.equal(r.phase(), 'FORM_WINDOW');
  const win = activeFormActivationWindow(r.s)!;
  assert.equal(win.upcomingActorId, undead);

  const originalHeroNextAt = r.participant(hero).nextAt;
  const expectedHeroNextAt = Math.max(r.s.combat!.count, originalHeroNextAt) + heroWait;

  r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
  assert.deepEqual(
    previewNecromanceCombatOrder(r.s, 'NRA_HERO_ATTACK').map(e => e.id),
    [undead, enemy, hero],
  );
  r.act('NRA_HERO_ATTACK', enemy);
  assert.equal(r.participant(hero).nextAt, expectedHeroNextAt);
  assert.equal(r.s.combat!.activeId, undead);
  assert.equal(r.s.combat!.count, now + 1);
  r.send({ kind: 'ADVANCE' });
  assert.equal(r.s.combat!.activeId, enemy);
  assert.equal(r.s.combat!.count, now + 1);

  // Case 2: Isolated fixture where Hero has higher tieKey than Enemy at the EXACT same nextAt.
  const r2 = startTrialBossBattle('DF_P0_TIEKEY_HERO', 506);
  const h2 = r2.heroId();
  const e2 = r2.enemyId();
  r2.act('NRA_BIND', e2);
  r2.stepAuto();
  const attackWait = NecromanceExecutionRules.wait(
    NecromanceRules.ability('NRA_HERO_ATTACK').nextWait,
    r2.participant(h2).stats.agi,
  );
  const tieAt = r2.s.combat!.count + attackWait;
  r2.participant(h2).tieKey = 2;
  r2.participant(e2).tieKey = 0;
  r2.participant(e2).nextAt = tieAt;

  r2.act('NRA_HERO_ATTACK', e2);
  assert.equal(r2.form().state.kind, 'READY');
  assert.equal(r2.participant(h2).nextAt, tieAt);
  assert.equal(r2.participant(e2).nextAt, tieAt);
  assert.equal(r2.phase(), 'FORM_WINDOW');
  const win2 = activeFormActivationWindow(r2.s)!;
  assert.equal(win2.upcomingActorId, e2);

  r2.send({ kind: 'FORM_ACTIVATE', windowId: win2.windowId });
  r2.act('NRA_HERO_ATTACK', e2);
  // Hero borrowed tieAt -> moves to tieAt + attackWait; Enemy acts at tieAt with no duplicate Hero turn.
  assert.equal(r2.participant(h2).nextAt, tieAt + attackWait);
  assert.equal(r2.s.combat!.activeId, e2);
  assert.equal(r2.s.combat!.count, tieAt);
});

test('no-activation path passes all windows, spends zero activation SP, and replays identically', () => {
  const r = startTrialBossBattle('DF_P0_NO_ACTIVATE', 606);
  const enemy = r.enemyId();
  let windowsPassed = 0;
  let guard = 0;
  while (r.phase() !== 'SETTLED' && ++guard < 400) {
    if (r.phase() === 'FORM_WINDOW') {
      const win = activeFormActivationWindow(r.s)!;
      assert.equal(formPassUnavailable(r.s, win.windowId), null);
      r.send({ kind: 'FORM_PASS', windowId: win.windowId });
      windowsPassed++;
    } else if (r.phase() === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const sp = r.s.inventory.resourcesByOwner[r.heroId()].sp;
      const formState = r.form().state;
      const abilityId = formState.kind === 'PREPARING' && formState.necromancyActionId === null && sp >= 12
        ? 'NRA_BIND'
        : 'NRA_HERO_ATTACK';
      r.act(abilityId, enemy);
    }
  }
  assert.equal(r.phase(), 'SETTLED');
  assert.ok(windowsPassed >= 1, 'expected at least one FORM_WINDOW to be passed');
  const activations = r.s.events.outbox.filter(
    e => e.kind === 'FORM_CHANGED' && (e.payload.after as { kind: string }).kind === 'ACTIVE',
  );
  assert.equal(activations.length, 0);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('reload during FORM_WINDOW preserves exact windowId and rejects ADVANCE until resolved', () => {
  const r = startTrialBossBattle('DF_P0_RELOAD_WIN', 707);
  const winBefore = advanceToReadyFormWindow(r);
  assert.ok(winBefore && winBefore.isInterrupt);

  const encoded = encodeNecromanceSave(r.s);
  const decoded = decodeNecromanceSave(encoded);
  assert.deepEqual(decoded, r.s);
  assert.equal(decoded.combat!.phase, 'FORM_WINDOW');
  assert.deepEqual(activeFormActivationWindow(decoded), winBefore);

  r.s = decoded;
  assert.throws(() => r.send({ kind: 'ADVANCE' }), /FORM_WINDOW_PENDING/);
  assert.throws(() => r.send({ kind: 'FORM_ACTIVATE', windowId: 'WRONG_WINDOW_ID' }), /INVALID_FORM_WINDOW/);
  assert.throws(() => r.send({ kind: 'FORM_PASS', windowId: 'WRONG_WINDOW_ID' }), /INVALID_FORM_WINDOW/);

  // Activate after reload succeeds cleanly and replays identically.
  r.send({ kind: 'FORM_ACTIVATE', windowId: winBefore.windowId });
  assert.equal(r.phase(), 'WAITING_INPUT');
  assert.equal(r.form().state.kind, 'ACTIVE');
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('rejects insufficient SP, duplicate/stale commands, settled combat, and incapacitated hero atomically', () => {
  const tuning = necromanceFormTuningForVersion(TRIAL_SUPPLY);

  // 1. Insufficient SP prevents FORM_WINDOW before auto turn and fails atomically on own turn & boundary fixture.
  {
    const r = startTrialBossBattle('DF_P0_SP_LOW', 801);
    const hero = r.heroId();
    const enemy = r.enemyId();
    r.act('NRA_BIND', enemy);
    r.stepAuto();
    // Schedule Enemy earlier than Hero's next attack so next actor is Enemy, but keep SP below activationSp.
    r.participant(enemy).nextAt = r.s.combat!.count + 1;
    r.s.inventory.resourcesByOwner[hero].sp = 0; // after NRA_HERO_ATTACK (+6 regen) -> 6 < 20
    r.act('NRA_HERO_ATTACK', enemy);
    assert.equal(r.form().state.kind, 'READY');
    assert.equal(r.phase(), 'AUTO_PENDING');
    assert.equal(activeFormActivationWindow(r.s), null);

    // Advance to hero's own turn while still low SP (< 20).
    r.stepAuto();
    assert.equal(r.phase(), 'WAITING_INPUT');
    r.s.inventory.resourcesByOwner[hero].sp = tuning.activationSp - 1;
    const ownWin = activeFormActivationWindow(r.s)!;
    assert.ok(ownWin);
    assert.equal(formActivateUnavailable(r.s, ownWin.windowId), 'INSUFFICIENT_ACTIVATION_SP');
    assert.equal(canActivateForm(r.s, ownWin.windowId), false);
    assert.equal(previewNecromanceFormActivation(r.s, ownWin.windowId), undefined);
    const beforeSnapshot = canonicalJson(r.s);
    assert.throws(() => r.send({ kind: 'FORM_ACTIVATE', windowId: ownWin.windowId }), /INSUFFICIENT_ACTIVATION_SP/);
    assert.equal(canonicalJson(r.s), beforeSnapshot);

    // Exact activationSp (leaves 0 SP after transform) IS allowed because NRA_HERO_ATTACK costs 0 SP.
    r.s.inventory.resourcesByOwner[hero].sp = tuning.activationSp;
    assert.equal(formActivateUnavailable(r.s, ownWin.windowId), null);
    r.send({ kind: 'FORM_ACTIVATE', windowId: ownWin.windowId });
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, 0);
    assert.equal(r.form().state.kind, 'ACTIVE');
    r.act('NRA_HERO_ATTACK', enemy);
    assert.equal(r.form().state.kind, 'ACTIVE');
  }

  // 2. Duplicate commandId (idempotent retry), conflicting payload, stale revision, and double FORM_ACTIVATE spam.
  {
    const r = startTrialBossBattle('DF_P0_DUP', 802);
    const hero = r.heroId();
    const win = advanceToReadyFormWindow(r);
    const spBefore = r.s.inventory.resourcesByOwner[hero].sp;
    const revBefore = r.s.revision;

    const { command: actCmd } = r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
    const afterBytes = encodeNecromanceSave(r.s);
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - tuning.activationSp);

    // Exact retry with same commandId & actionSeq is idempotent (no second SP deduction or turn).
    const retry = applyNecromanceCommand(r.s, actCmd);
    assert.equal(encodeNecromanceSave(retry.save), afterBytes);
    assert.equal(retry.save.inventory.resourcesByOwner[hero].sp, spBefore - tuning.activationSp);

    // Same actionSeq/commandId with altered payload -> ID_CONFLICT.
    assert.throws(
      () => applyNecromanceCommand(r.s, { ...actCmd, operation: { kind: 'FORM_PASS', windowId: win.windowId } }),
      /ID_CONFLICT/,
    );

    // Stale expectedRevision (double-tap) -> REVISION_CONFLICT.
    assert.throws(
      () => applyNecromanceCommand(r.s, {
        producerId: 'P0_FORM_TEST',
        actionSeq: actCmd.actionSeq + 1,
        commandId: 'STALE_DOUBLE_TAP',
        expectedRevision: revBefore,
        operation: { kind: 'FORM_ACTIVATE', windowId: win.windowId },
      }),
      /REVISION_CONFLICT/,
    );

    // Fresh command repeating FORM_ACTIVATE after already ACTIVE -> FORM_NOT_READY.
    assert.throws(() => r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId }), /FORM_NOT_READY/);
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - tuning.activationSp);
  }

  // 3. Incapacitated hero (STUN status AND skipActorId) cannot open FORM_WINDOW or activate.
  {
    const r = startTrialBossBattle('DF_P0_STUN', 803);
    const hero = r.heroId();
    const enemy = r.enemyId();
    r.act('NRA_BIND', enemy);
    r.stepAuto();
    r.participant(enemy).nextAt = r.s.combat!.count + 1;
    // Inflict STUN on hero before completing READY.
    r.s.combat!.control!.statuses.push({
      id: 'STUN_FIXTURE',
      kind: 'STUN',
      targetId: hero,
      ownerId: hero,
      remainingOpportunities: 1,
      power: 0,
    });
    assert.equal(isProtagonistIncapacitated(r.s), true);
    r.act('NRA_HERO_ATTACK', enemy);
    assert.equal(r.form().state.kind, 'READY');
    // Must NOT open FORM_WINDOW while hero is stunned.
    assert.equal(r.phase(), 'AUTO_PENDING');
    assert.equal(formActivateUnavailable(r.s), 'HERO_INCAPACITATED');
    assert.throws(() => r.send({ kind: 'FORM_ACTIVATE', windowId: 'ANY_WIN' }), /HERO_INCAPACITATED/);

    // Advance until hero's own stunned turn arrives (skipActorId === hero).
    let guard = 0;
    while (r.s.combat!.control!.skipActorId !== hero && ++guard < 30) {
      r.send({ kind: 'ADVANCE' });
    }
    assert.equal(r.s.combat!.control!.skipActorId, hero);
    assert.equal(isProtagonistIncapacitated(r.s), true);
    assert.equal(formActivateUnavailable(r.s), 'HERO_INCAPACITATED');
    assert.throws(() => r.send({ kind: 'FORM_ACTIVATE', windowId: 'ANY_WIN' }), /HERO_INCAPACITATED/);

    // Schedule enemy next before hero's post-skip turn and resolve hero's skip -> FORM_WINDOW now opens cleanly!
    r.participant(enemy).nextAt = r.s.combat!.count + 1;
    r.send({ kind: 'ADVANCE' });
    assert.equal(isProtagonistIncapacitated(r.s), false);
    assert.equal(r.phase(), 'FORM_WINDOW');
    const recoveredWin = activeFormActivationWindow(r.s)!;
    assert.equal(canActivateForm(r.s, recoveredWin.windowId), true);
    r.send({ kind: 'FORM_ACTIVATE', windowId: recoveredWin.windowId });
    assert.equal(r.form().state.kind, 'ACTIVE');
  }

  // 4. Settled combat (RETREAT / VICTORY) cleans up temporary state and rejects FORM_ACTIVATE / FORM_PASS.
  {
    const r = startTrialBattleWithUndead('DF_P0_SETTLE', 804);
    const win = advanceToReadyFormWindow(r);
    r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
    assert.equal(isFormInterruptSkillPending(r.s), true);
    // Retreat during interrupt skill wait cleans up pendingInterrupt and form state.
    r.send({ kind: 'RETREAT' });
    assert.equal(r.phase(), 'SETTLED');
    assert.equal(r.s.combat!.outcome, 'RETREAT');
    assert.equal(r.form().state.kind, 'PREPARING');
    assert.equal(r.form().interruptWindow, null);
    assert.equal(r.form().pendingInterrupt, null);
    assert.equal(formActivateUnavailable(r.s, win.windowId), 'COMBAT_NOT_ACTIVE');
    assert.equal(formPassUnavailable(r.s, win.windowId), 'COMBAT_NOT_ACTIVE');
    assert.throws(() => r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId }), /COMBAT_NOT_ACTIVE/);
    assert.throws(() => r.send({ kind: 'FORM_PASS', windowId: win.windowId }), /COMBAT_NOT_ACTIVE/);

    // Victory path also cleans up pendingInterrupt and FORM_BOUND effects.
    const rWin = startTrialBossBattle('DF_P0_VICTORY', 805);
    const eWin = rWin.enemyId();
    const winV = advanceToReadyFormWindow(rWin);
    rWin.send({ kind: 'FORM_ACTIVATE', windowId: winV.windowId });
    rWin.s.inventory.resourcesByOwner[eWin].hp = 1;
    rWin.act('NRA_DEMON_STRIKE', eWin);
    assert.equal(rWin.phase(), 'SETTLED');
    assert.equal(rWin.s.combat!.outcome, 'VICTORY');
    assert.equal(rWin.form().pendingInterrupt, null);
    assert.equal(rWin.form().interruptWindow, null);
    assert.throws(() => rWin.send({ kind: 'FORM_ACTIVATE', windowId: winV.windowId }), /COMBAT_NOT_ACTIVE/);
  }
});

test('remaining opportunities, voluntary DISMISS, recovery countdown, and next-period interrupt cycle use edition tuning', () => {
  const tuning = necromanceFormTuningForVersion(TRIAL_SUPPLY);
  assert.equal(tuning.opportunities, 4);
  assert.equal(tuning.recoveryNormalActions, 3);

  const r = startTrialBossBattle('DF_P0_CYCLE', 901);
  const hero = r.heroId();
  const enemy = r.enemyId();
  const enemyPart = r.participant(enemy);
  enemyPart.stats.maxHp = 50000;
  if (enemyPart.stats18) enemyPart.stats18.maxHp = 50000;
  r.s.inventory.resourcesByOwner[enemy].hp = 50000;

  const win1 = advanceToReadyFormWindow(r);
  const period1 = win1.periodId;
  r.send({ kind: 'FORM_ACTIVATE', windowId: win1.windowId });
  const st0 = r.form().state;
  assert.equal(st0.kind, 'ACTIVE');
  if (st0.kind === 'ACTIVE') assert.equal(st0.remainingOpportunities, tuning.opportunities);

  // Hand 1 (interrupt skill): 4 -> 3
  r.act('NRA_HERO_ATTACK', enemy);
  const st1 = r.form().state;
  if (st1.kind === 'ACTIVE') assert.equal(st1.remainingOpportunities, tuning.opportunities - 1);

  // Hands 2..4
  for (let remaining = tuning.opportunities - 2; remaining >= 1; remaining--) {
    r.s.inventory.resourcesByOwner[hero].hp = r.participant(hero).stats.maxHp;
    r.stepAuto();
    r.act('NRA_HERO_ATTACK', enemy);
    const st = r.form().state;
    assert.equal(st.kind, 'ACTIVE');
    if (st.kind === 'ACTIVE') assert.equal(st.remainingOpportunities, remaining);
  }
  r.s.inventory.resourcesByOwner[hero].hp = r.participant(hero).stats.maxHp;
  r.stepAuto();
  r.act('NRA_HERO_ATTACK', enemy);
  assert.deepEqual(r.form().state, { kind: 'RECOVERING', remainingNormalActions: tuning.recoveryNormalActions });

  // Recovery countdown: 3 -> 2 -> 1 -> PREPARING (new periodId!)
  for (let rec = tuning.recoveryNormalActions - 1; rec >= 1; rec--) {
    r.s.inventory.resourcesByOwner[hero].hp = r.participant(hero).stats.maxHp;
    r.stepAuto();
    r.act('NRA_HERO_ATTACK', enemy);
    assert.deepEqual(r.form().state, { kind: 'RECOVERING', remainingNormalActions: rec });
  }
  r.s.inventory.resourcesByOwner[hero].hp = r.participant(hero).stats.maxHp;
  r.stepAuto();
  r.act('NRA_HERO_ATTACK', enemy);
  const nextPrep = r.form().state;
  assert.equal(nextPrep.kind, 'PREPARING');
  if (nextPrep.kind === 'PREPARING') {
    assert.notEqual(nextPrep.periodId, period1);
  }

  // New period reaches READY and opens a fresh interrupt window!
  r.s.inventory.resourcesByOwner[hero].hp = r.participant(hero).stats.maxHp;
  r.s.inventory.resourcesByOwner[hero].sp = r.participant(hero).stats.maxSp;
  const win2 = advanceToReadyFormWindow(r);
  assert.notEqual(win2.periodId, period1);
  assert.notEqual(win2.windowId, win1.windowId);

  // Voluntary DISMISS on interrupt turn enters RECOVERING(3) and clears FORM_BOUND effects + pendingInterrupt.
  r.send({ kind: 'FORM_ACTIVATE', windowId: win2.windowId });
  r.s.combat!.control!.effects.push({
    id: 'FORM_BOUND_TEST',
    kind: 'SUPPORT',
    targetId: hero,
    ownerId: hero,
    sourceActionId: 'SRC',
    sourceAbilityId: 'NRA_DEMON_SUPPORT',
    power: 10,
    expiresAtOpportunity: 999,
    scope: 'FORM_BOUND',
  });
  r.act('NRA_HERO_ATTACK', enemy, null, 'DISMISS');
  assert.deepEqual(r.form().state, { kind: 'RECOVERING', remainingNormalActions: tuning.recoveryNormalActions });
  assert.equal(r.form().pendingInterrupt, null);
  assert.equal(r.s.combat!.control!.effects.some(e => e.scope === 'FORM_BOUND'), false);
});

test('priority and conflict resolution with reserved undead directive and reserved hero interrupt directive', () => {
  // Case A: Reserved undead directive preserved across Hero's interrupt before that Undead.
  {
    const r = startTrialBattleWithUndead('DF_P0_DIR_UNDEAD', 1001);
    const hero = r.heroId();
    const undead = r.undeadIds()[0];
    const enemy = r.enemyId();

    r.stepAuto();
    r.act('NRA_BIND', enemy);
    r.stepAuto();
    assert.equal(r.s.combat!.activeId, hero);

    const now = r.s.combat!.count;
    const heroWait = NecromanceExecutionRules.wait(
      NecromanceRules.ability('NRA_HERO_ATTACK').nextWait,
      r.participant(hero).stats.agi,
    );
    assert.ok(heroWait >= 2);
    r.participant(undead).nextAt = now + 1;
    r.participant(enemy).nextAt = now + heroWait + 40;
    const undeadAbility = NecromanceRules.species(r.s.actors.undeadById[undead].origin.speciesId).abilityId;

    // Reserve undead's species ability while triggering READY!
    r.send({
      kind: 'ACT_TACTICAL',
      abilityId: 'NRA_HERO_ATTACK',
      targetId: enemy,
      directive: { actorId: undead, abilityId: undeadAbility, targetId: enemy },
      policyChanges: {},
    });
    assert.equal(r.s.combat!.control!.pendingDirective?.actorId, undead);
    assert.equal(r.phase(), 'FORM_WINDOW');
    const win = activeFormActivationWindow(r.s)!;
    assert.equal(win.upcomingActorId, undead);

    // Branch A1: Hero interrupts with NRA_DEMON_SUPPORT on Undead (keeping directive) -> Undead executes reservation!
    const rKeep = createRunner(TRIAL_SUPPLY, 'DF_P0_DIR_KEEP', 1001);
    rKeep.s = structuredClone(r.s);
    rKeep.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
    rKeep.send({ kind: 'ACT', abilityId: 'NRA_DEMON_SUPPORT', targetId: undead });
    assert.equal(rKeep.s.combat!.control!.pendingDirective?.actorId, undead);
    assert.equal(rKeep.s.combat!.activeId, undead);
    rKeep.send({ kind: 'ADVANCE' });
    const undeadResolved = rKeep.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!;
    assert.equal(undeadResolved.payload.actorId, undead);
    assert.equal(undeadResolved.payload.abilityId, undeadAbility);
    assert.equal(undeadResolved.payload.reason, 'RESERVATION');

    // Branch A2: Hero interrupts and cancels directive -> DIRECTIVE_EXPIRED(CANCELLED) emitted cleanly.
    const rCancel = createRunner(TRIAL_SUPPLY, 'DF_P0_DIR_CANCEL', 1001);
    rCancel.s = structuredClone(r.s);
    rCancel.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
    rCancel.act('NRA_HERO_ATTACK', enemy, 'CANCEL');
    assert.equal(rCancel.s.combat!.control!.pendingDirective, null);
    assert.ok(rCancel.s.events.outbox.some(e => e.kind === 'DIRECTIVE_EXPIRED' && e.payload.reason === 'CANCELLED'));
  }

  // Case B: Reserved hero interrupt directive (Stage 1/2) vs Demon Form FORM_WINDOW before Enemy.
  {
    const r = startTrialBossBattle('DF_P0_DIR_HERO', 1002);
    const hero = r.heroId();
    const enemy = r.enemyId();
    r.act('NRA_BIND', enemy);
    r.stepAuto();
    // Schedule enemy right after hero's next attack so Enemy is immediately next.
    r.participant(enemy).nextAt = r.s.combat!.count + 1;
    // Set SP so after NRA_HERO_ATTACK (+6 regen) -> 43, FORM_ACTIVATE (-20) -> 23, NRA_DEMON_STRIKE (-20) -> 3 (< 12 for reserved NRA_BIND).
    r.s.inventory.resourcesByOwner[hero].sp = 37;
    r.act('NRA_HERO_ATTACK', enemy, { actorId: hero, abilityId: 'NRA_BIND', targetId: enemy });
    assert.equal(r.s.combat!.control!.pendingDirective?.actorId, hero);
    // FORM_WINDOW has priority before Enemy's AUTO_PENDING.
    assert.equal(r.phase(), 'FORM_WINDOW');
    const win = activeFormActivationWindow(r.s)!;
    assert.equal(win.upcomingActorId, enemy);

    // Branch B1: Activate & spend SP -> reserved hero directive expires cleanly with INSUFFICIENT_OWN_SP (no negative SP).
    const rAct = createRunner(TRIAL_SUPPLY, 'DF_P0_DIR_HERO_ACT', 1002, 'JOB_PROGRESSION_TRIAL');
    rAct.s = structuredClone(r.s);
    rAct.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
    rAct.act('NRA_DEMON_STRIKE', enemy);
    assert.equal(rAct.s.inventory.resourcesByOwner[hero].sp, 3);
    assert.equal(rAct.phase(), 'AUTO_PENDING');
    assert.equal(rAct.s.combat!.activeId, enemy);
    rAct.send({ kind: 'ADVANCE' });
    assert.equal(rAct.s.combat!.control!.pendingDirective, null);
    assert.ok(rAct.s.events.outbox.some(e => e.kind === 'DIRECTIVE_EXPIRED' && e.payload.reason === 'INSUFFICIENT_OWN_SP'));
    assert.ok(rAct.s.inventory.resourcesByOwner[hero].sp >= 0);

    // Branch B2: Pass FORM_WINDOW -> reserved hero directive executes on Enemy's ADVANCE as before.
    const rPass = createRunner(TRIAL_SUPPLY, 'DF_P0_DIR_HERO_PASS', 1002, 'JOB_PROGRESSION_TRIAL');
    rPass.s = structuredClone(r.s);
    rPass.send({ kind: 'FORM_PASS', windowId: win.windowId });
    assert.equal(rPass.phase(), 'AUTO_PENDING');
    rPass.send({ kind: 'ADVANCE' });
    assert.ok(rPass.s.events.outbox.some(e => e.kind === 'ACTION_RESOLVED' && e.payload.reason === 'INTERRUPT_RESERVATION'));
  }
});

test('legacy versions reject FORM_ACTIVATE/FORM_PASS, keep legacy state shape untouched, and replay NB2-02 and 1.69.0 saves identically', () => {
  // NB2-02 historical snapshot replays byte-identically.
  const nb2Raw = readFileSync(
    new URL('../../../../docs/design/necromance-reframe/evidence/nb2-02-2026-11-05/save-v2.json', import.meta.url),
    'utf8',
  );
  assert.equal(encodeNecromanceSave(decodeNecromanceSave(nb2Raw)), nb2Raw.trim());

  // 1.69.0 legacy battle never opens FORM_WINDOW, never leaks interrupt fields or omenId, and uses legacy ACT_FORM(ACTIVATE).
  const rLegacy = startTrialBossBattle('DF_P0_LEGACY_169', 1101, LEGACY_LATEST);
  const enemy = rLegacy.enemyId();
  assert.equal('interruptWindow' in rLegacy.form(), false);
  assert.equal('pendingInterrupt' in rLegacy.form(), false);
  assert.equal('consumedPeriodIds' in rLegacy.form(), false);
  assert.equal('consumedOmenIds' in rLegacy.form(), false);
  assert.equal(formActivateUnavailable(rLegacy.s, 'ANY'), 'CAPABILITY_UNAVAILABLE');
  assert.equal(formPassUnavailable(rLegacy.s, 'ANY'), 'CAPABILITY_UNAVAILABLE');
  assert.throws(() => rLegacy.send({ kind: 'FORM_ACTIVATE', windowId: 'ANY' }), /CAPABILITY_UNAVAILABLE/);
  assert.throws(() => rLegacy.send({ kind: 'FORM_PASS', windowId: 'ANY' }), /CAPABILITY_UNAVAILABLE/);

  rLegacy.act('NRA_HERO_ATTACK', enemy);
  rLegacy.stepAuto();
  rLegacy.act('NRA_BIND', enemy);
  assert.equal(rLegacy.form().state.kind, 'READY');
  assert.notEqual(rLegacy.phase(), 'FORM_WINDOW');
  rLegacy.stepAuto();
  if (rLegacy.s.combat!.control!.enemyIntent) {
    assert.equal('omenId' in rLegacy.s.combat!.control!.enemyIntent, false);
  }
  assert.equal(rLegacy.phase(), 'WAITING_INPUT');
  rLegacy.act('NRA_DEMON_STRIKE', enemy, null, 'ACTIVATE');
  assert.equal(rLegacy.form().state.kind, 'ACTIVE');
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rLegacy.s)), rLegacy.s);
});
