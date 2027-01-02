import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_CAMPAIGN_DEMON_FORM_ALL_JOBS_VERSION,
  NECROMANCE_EQUIPMENT_DEMON_FORM_ALL_JOBS_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION,
  NecromanceExecutionRules,
  evaluateNecromanceOmenDisruption,
  hasNecromanceDemonFormAllJobs,
  latestRegionEditionVersion,
  necromanceDemonFormJobAbilityIdsForJob,
  necromanceDemonFormJobSkillSpec,
  necromanceDemonFormJobSkillsForVersion,
  necromanceSkillBasisLabel,
  resolveNecromanceAbility,
  wedgeRedesignForVersion,
} from '@necromance/cardinal-engine';
import {
  COMMON_DEMON_FORM_ABILITIES,
  abilityUnavailable,
  activeFormActivationWindow,
  applyNecromanceCommand,
  createNecromanceGame,
  currentActiveDemonFormAbilities,
  decodeNecromanceSave,
  encodeNecromanceSave,
  estimateNecromanceAbilityExpectedDamage,
  isNecromanceAbilityMagic,
  isNecromanceOathLinkActive,
  necromanceJobIds,
  necromanceJobs,
  previewNecromanceTacticalAction,
  type Command,
  type NecromanceJobId,
  type NecromanceSave,
  type Operation,
} from '../index.js';

const LEGACY_LATEST = 'NB-SUPPLY-CONTACT-1.69.0';
const P0_VERSION = NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION;
const STAGE2_BASE = NECROMANCE_OPENING_WEDGE_REDESIGN_STAGE2_BASE_VERSION;
const ALL_JOBS_VERSION = NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION;

const LEGACY_13_JOBS: readonly NecromanceJobId[] = necromanceJobIds.filter(id => necromanceJobs[id].tier <= 3);

const NINE_NEW_JOBS: readonly NecromanceJobId[] = [
  'WARRIOR', 'MAGE', 'WARDEN',
  'RIFT_KNIGHT', 'GHOST_GENERAL', 'TIME_WARDEN', 'SANCTUARY', 'SOUL_MASTER', 'OATH_HERO',
];

function createAllJobsRunner(
  worldId: string,
  jobId: NecromanceJobId,
  options: { seed?: number; undeadCount?: 0 | 1 | 2; rulesetVersion?: string } = {},
) {
  let s = createNecromanceGame({
    worldId,
    seed: options.seed ?? 20261226,
    rulesetVersion: options.rulesetVersion ?? ALL_JOBS_VERSION,
    purpose: 'DEMON_FORM_TRIAL',
  });
  const send = (operation: Operation, producerId = 'ALL_JOBS_TEST') => {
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
  const desiredUndead = options.undeadCount ?? 1;
  const targetDeployed = s.ownership.ownedIds.slice(0, desiredUndead);
  if (targetDeployed.length !== s.ownership.deployedIds.length) {
    send({ kind: 'PREPARE', deployedIds: targetDeployed, core: s.progression.core });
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

function reachActiveDemonForm(
  worldId: string,
  jobId: NecromanceJobId,
  options: { seed?: number; undeadCount?: 0 | 1 | 2; wantEnemyOmen?: boolean; wantHeroTurn?: boolean } = {},
) {
  const r = createAllJobsRunner(worldId, jobId, options);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepAuto(true);
  const hero = r.heroId();
  const enemy = r.enemyId();
  for (let turn = 0; turn < 14; turn++) {
    const formState = r.form().state;
    const intent = r.s.combat!.control!.enemyIntent;
    const hasOmen = Boolean(intent && !intent.broken);
    if (formState.kind === 'READY' && (!options.wantEnemyOmen || hasOmen)) {
      const win = activeFormActivationWindow(r.s);
      if (win && (!options.wantHeroTurn || !win.isInterrupt)) {
        r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
        break;
      }
    }
    if (r.phase() === 'FORM_WINDOW') {
      const win = activeFormActivationWindow(r.s)!;
      if (!options.wantEnemyOmen || hasOmen) {
        r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
        break;
      }
      r.send({ kind: 'FORM_PASS', windowId: win.windowId });
      r.stepAuto(false);
      continue;
    }
    if (formState.kind === 'PREPARING' && formState.heroActionId && !formState.necromancyActionId) {
      if (!abilityUnavailable(r.s, hero, 'NRA_BIND', enemy, true, false)) {
        r.act('NRA_BIND', enemy);
      } else {
        r.act('NRA_HERO_ATTACK', enemy);
      }
    } else {
      r.act('NRA_HERO_ATTACK', enemy);
    }
    r.stepAuto(false);
  }
  assert.equal(r.form().state.kind, 'ACTIVE', `Failed to reach ACTIVE form for ${jobId}`);
  assert.equal(r.phase(), 'WAITING_INPUT');
  return r;
}

test('PR C all-13-jobs edition (1.83.0) registers unique digests, provisional metadata, and preserves legacy editions', () => {
  assert.equal(latestRegionEditionVersion, 'NB-SUPPLY-CONTACT-1.155.0');
  assert.equal(ALL_JOBS_VERSION, 'NB-SUPPLY-CONTACT-1.83.0');
  assert.equal(NECROMANCE_CAMPAIGN_DEMON_FORM_ALL_JOBS_VERSION, 'NB-CAMPAIGN-ENTRY-1.87.0');
  assert.equal(NECROMANCE_EQUIPMENT_DEMON_FORM_ALL_JOBS_VERSION, 'NB-EQUIPMENT-1.76.0');
  assert.equal(hasNecromanceDemonFormAllJobs(ALL_JOBS_VERSION), true);
  assert.equal(hasNecromanceDemonFormAllJobs(STAGE2_BASE), false);
  assert.equal(hasNecromanceDemonFormAllJobs(P0_VERSION), false);
  assert.equal(hasNecromanceDemonFormAllJobs(LEGACY_LATEST), false);
  assert.ok(NECROMANCE_EXECUTION_REGISTRY[ALL_JOBS_VERSION].includes('DEMON_FORM_ALL_JOBS_TRIAL'));
  assert.ok(NECROMANCE_EXECUTION_REGISTRY[ALL_JOBS_VERSION].includes('DEMON_FORM_INTERRUPT_TRIAL'));
  assert.ok(NECROMANCE_EXECUTION_REGISTRY[ALL_JOBS_VERSION].includes('WEDGE_BREAK_REDESIGN_V1'));
  assert.equal(NECROMANCE_EXECUTION_REGISTRY[STAGE2_BASE].includes('DEMON_FORM_ALL_JOBS_TRIAL'), false);

  const dLegacy = NecromanceExecutionRules.binding(LEGACY_LATEST).rulesDigest;
  const dStage2 = NecromanceExecutionRules.binding(STAGE2_BASE).rulesDigest;
  const dAll = NecromanceExecutionRules.binding(ALL_JOBS_VERSION).rulesDigest;
  assert.notEqual(dAll, dStage2);
  assert.notEqual(dAll, dLegacy);

  const catalog = necromanceDemonFormJobSkillsForVersion(ALL_JOBS_VERSION);
  assert.equal(catalog.provisionalTag, 'PR_C_ALL_13_JOBS_PROVISIONAL_V1');
  assert.equal(catalog.sharedOmenDelayCap, 1);
  assert.equal(catalog.skills.length, 15);
  assert.equal(LEGACY_13_JOBS.length, 13);
  for (const jobId of LEGACY_13_JOBS) {
    const ids = necromanceDemonFormJobAbilityIdsForJob(ALL_JOBS_VERSION, jobId);
    assert.ok(ids.length >= 1 && ids.length <= 2, `${jobId} must have 1-2 skills`);
  }
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const skill of catalog.skills) {
    assert.equal(skill.provisional, true, `${skill.abilityId} must be marked provisional`);
    assert.equal(emojiRegex.test(skill.name + skill.description + skill.shortDescription), false, `No emojis in ${skill.abilityId}`);
  }
  // Existing 4-job edition still has only the 5 Tier-2 skills.
  assert.equal(necromanceDemonFormJobSkillsForVersion(STAGE2_BASE).skills.length, 5);
  assert.equal(necromanceDemonFormJobSkillsForVersion(LEGACY_LATEST).skills.length, 0);
});

test('all 13 jobs expose exact ACTIVE ability set and strictly reject wrong-job and non-active casts', () => {
  const catalog = necromanceDemonFormJobSkillsForVersion(ALL_JOBS_VERSION);
  for (const jobId of LEGACY_13_JOBS) {
    const r = reachActiveDemonForm(`ALL13_SET_${jobId}`, jobId, { undeadCount: 1 });
    const ownIds = necromanceDemonFormJobAbilityIdsForJob(ALL_JOBS_VERSION, jobId);
    const activeIds = currentActiveDemonFormAbilities(r.s);
    assert.deepEqual(activeIds, [...ownIds, ...COMMON_DEMON_FORM_ABILITIES], `Active abilities mismatch for ${jobId}`);

    const hero = r.heroId();
    const enemy = r.enemyId();
    const undead = r.undeadIds()[0];
    for (const skill of catalog.skills) {
      if (skill.jobId === jobId) continue;
      const target = skill.target === 'ENEMY' ? enemy : skill.target === 'DEPLOYED_UNDEAD' ? undead : hero;
      assert.equal(
        abilityUnavailable(r.s, hero, skill.abilityId, target, true, false),
        'WRONG_JOB',
        `${jobId} must reject ${skill.abilityId}`,
      );
    }

    // Dismiss form -> own skills must require ACTIVE form again.
    r.act('NRA_HERO_ATTACK', enemy, 'DISMISS');
    assert.equal(r.form().state.kind, 'RECOVERING');
    for (const abilityId of ownIds) {
      const spec = necromanceDemonFormJobSkillSpec(ALL_JOBS_VERSION, abilityId)!;
      const target = spec.target === 'ENEMY' ? enemy : spec.target === 'DEPLOYED_UNDEAD' ? undead : hero;
      assert.equal(
        abilityUnavailable(r.s, hero, abilityId, target, true, false),
        'FORM_REQUIRED',
        `${jobId} must reject ${abilityId} after dismiss`,
      );
    }
  }
});

test('Tier 1 jobs (WARRIOR / MAGE / WARDEN): modest roles, zero break bonus, physical/magic basis, and Warden 40% omen ward with zero heal', () => {
  // 1. WARRIOR: Demon Blade (physical, SP 18, wait 16, breakBonusBps = 0)
  const wSpec = necromanceDemonFormJobSkillSpec(ALL_JOBS_VERSION, 'NRA_DEMON_JOB_DEMON_BLADE')!;
  assert.equal(wSpec.breakBonusBps ?? 0, 0);
  assert.equal(isNecromanceAbilityMagic('NRA_DEMON_JOB_DEMON_BLADE', ALL_JOBS_VERSION), false);
  assert.equal(necromanceSkillBasisLabel(resolveNecromanceAbility('NRA_DEMON_JOB_DEMON_BLADE', ALL_JOBS_VERSION), true, ALL_JOBS_VERSION), '物理攻撃をもとに');
  const rw = reachActiveDemonForm('PRC_WARRIOR', 'WARRIOR', { undeadCount: 0, wantEnemyOmen: true });
  const wEnemy = rw.enemyId();
  const wGaugeBefore = rw.s.combat!.control!.enemyIntent!.breakGauge ?? 0;
  rw.act('NRA_DEMON_JOB_DEMON_BLADE', wEnemy);
  const wEvt = rw.lastResolved();
  const wDmg = Number(wEvt.payload.damage);
  assert.ok(wDmg > 0);
  // Gauge advanced strictly by actual damage (no extra breakBonusBps).
  const wIntentAfter = rw.s.combat!.control!.enemyIntent;
  if (wIntentAfter && !wIntentAfter.broken) {
    assert.equal((wIntentAfter.breakGauge ?? 0) - wGaugeBefore, wDmg);
  }

  // 2. MAGE: Nether Flame (magic, SP 18, wait 17, breakBonusBps = 0)
  const mSpec = necromanceDemonFormJobSkillSpec(ALL_JOBS_VERSION, 'NRA_DEMON_JOB_NETHER_FLAME')!;
  assert.equal(mSpec.breakBonusBps ?? 0, 0);
  assert.equal(isNecromanceAbilityMagic('NRA_DEMON_JOB_NETHER_FLAME', ALL_JOBS_VERSION), true);
  assert.equal(necromanceSkillBasisLabel(resolveNecromanceAbility('NRA_DEMON_JOB_NETHER_FLAME', ALL_JOBS_VERSION), true, ALL_JOBS_VERSION), '術攻撃をもとに');
  const rm = reachActiveDemonForm('PRC_MAGE', 'MAGE', { undeadCount: 0 });
  rm.act('NRA_DEMON_JOB_NETHER_FLAME', rm.enemyId());
  assert.ok(Number(rm.lastResolved().payload.damage) > 0);

  // 3. WARDEN: Demon Shield (physical guard, 0 heal, 40% omen ward, recast-locked per omen+target)
  const dSpec = necromanceDemonFormJobSkillSpec(ALL_JOBS_VERSION, 'NRA_DEMON_JOB_DEMON_SHIELD')!;
  assert.equal(dSpec.healBps ?? 0, 0);
  assert.equal(dSpec.omenWardReductionBps, 4000);
  assert.equal(necromanceSkillBasisLabel(resolveNecromanceAbility('NRA_DEMON_JOB_DEMON_SHIELD', ALL_JOBS_VERSION), true, ALL_JOBS_VERSION), '物理防御をもとに味方を護る');
  const rd = reachActiveDemonForm('PRC_WARDEN', 'WARDEN', { undeadCount: 0, wantEnemyOmen: true });
  const dHero = rd.heroId();
  const dOmen = rd.s.combat!.control!.enemyIntent!;
  assert.equal(dOmen.targetId, dHero);
  rd.s.inventory.resourcesByOwner[dHero].hp = Math.floor(rd.participant(dHero).stats.maxHp * 0.6);
  const hpBefore = rd.s.inventory.resourcesByOwner[dHero].hp;
  rd.act('NRA_DEMON_JOB_DEMON_SHIELD', dHero);
  const dEvt = rd.lastResolved();
  assert.equal(dEvt.payload.healed, undefined, 'Warden Demon Shield must NOT heal');
  assert.equal(dEvt.payload.aegisOmenBound, true);
  assert.equal(dEvt.payload.omenReductionBps, 4000);
  assert.equal(rd.s.inventory.resourcesByOwner[dHero].hp, hpBefore);
  // Recast lock on same omen + target
  assert.equal(abilityUnavailable(rd.s, dHero, 'NRA_DEMON_JOB_DEMON_SHIELD', dHero, true, true), 'OMEN_AEGIS_ALREADY_CAST');
});

test('RIFT_KNIGHT (断界斬): zero break bonus before break, +65% bonus strictly on broken/weak-point target, prediction matches execution', () => {
  const spec = necromanceDemonFormJobSkillSpec(ALL_JOBS_VERSION, 'NRA_DEMON_JOB_RIFT_CLEAVE')!;
  assert.equal(spec.breakBonusBps ?? 0, 0);
  assert.equal(spec.brokenTargetBonusBps, 6500);

  const r = reachActiveDemonForm('PRC_RIFT_KNIGHT', 'RIFT_KNIGHT', { undeadCount: 0, wantEnemyOmen: true });
  const hero = r.heroId();
  const enemy = r.enemyId();

  // Unbroken state: no broken bonus.
  const estUnbroken = estimateNecromanceAbilityExpectedDamage(r.s, hero, 'NRA_DEMON_JOB_RIFT_CLEAVE', enemy, 0);
  const unbrokenCopy = structuredClone(r.s);
  const unbrokenPreview = previewNecromanceTacticalAction(unbrokenCopy, {
    kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_RIFT_CLEAVE', targetId: enemy, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  assert.equal(unbrokenPreview?.brokenBonusTriggeredBps, undefined);

  // Mark enemy omen broken -> +65% triggers in both estimation and execution!
  r.s.combat!.control!.enemyIntent!.broken = true;
  const estBroken = estimateNecromanceAbilityExpectedDamage(r.s, hero, 'NRA_DEMON_JOB_RIFT_CLEAVE', enemy, 0);
  assert.ok(estBroken > estUnbroken * 1.4, `Expected broken est (${estBroken}) >> unbroken est (${estUnbroken})`);
  const brokenPreview = previewNecromanceTacticalAction(r.s, {
    kind: 'ACT_FORM', abilityId: 'NRA_DEMON_JOB_RIFT_CLEAVE', targetId: enemy, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  assert.equal(brokenPreview?.brokenBonusTriggeredBps, 6500);

  r.act('NRA_DEMON_JOB_RIFT_CLEAVE', enemy);
  const evt = r.lastResolved();
  assert.equal(evt.payload.brokenBonusTriggeredBps, 6500);
  assert.ok(Number(evt.payload.damage) >= Math.floor(estBroken * 0.85));
});

test('GHOST_GENERAL (幽冥陣): magic strike + +30% next-attack boost to all deployed undead (no extra turn, no refresh) and works solo', () => {
  // With 2 undead: deals magic damage AND buffs both undead without changing their nextAt.
  const r2 = reachActiveDemonForm('PRC_GHOST_GEN_2U', 'GHOST_GENERAL', { undeadCount: 2 });
  const enemy = r2.enemyId();
  const uIds = r2.undeadIds();
  assert.equal(uIds.length, 2);
  const nextAtBefore = Object.fromEntries(uIds.map(id => [id, r2.participant(id).nextAt]));
  r2.act('NRA_DEMON_JOB_PHANTOM_FORMATION', enemy);
  const evt = r2.lastResolved();
  assert.ok(Number(evt.payload.damage) > 0);
  assert.deepEqual([...(evt.payload.decreeTargetIds as string[])].sort(), [...uIds].sort());
  const boosts = r2.s.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_PHANTOM_FORMATION' && e.consumeOnAttack);
  assert.equal(boosts.length, 2);
  for (const b of boosts) assert.equal(b.attackBonusBps, 3000);
  for (const id of uIds) assert.equal(r2.participant(id).nextAt, nextAtBefore[id], 'Must not grant immediate extra turn');

  // Solo (0 undead): still legal and deals magic damage cleanly.
  const r0 = reachActiveDemonForm('PRC_GHOST_GEN_0U', 'GHOST_GENERAL', { undeadCount: 0 });
  assert.equal(r0.undeadIds().length, 0);
  r0.act('NRA_DEMON_JOB_PHANTOM_FORMATION', r0.enemyId());
  assert.ok(Number(r0.lastResolved().payload.damage) > 0);
});

test('TIME_WARDEN (時縛鎖): fast wait 14, 35% W / 12c delay + 12% G shave, shares 1-disruption-per-omen cap and frenzy delay block', () => {
  const spec = necromanceDemonFormJobSkillSpec(ALL_JOBS_VERSION, 'NRA_DEMON_JOB_CHRONO_CHAINS')!;
  assert.equal(spec.nextWait, 14);
  assert.equal(spec.delayCounts, 12);
  assert.equal(spec.delayWindupRatioBps, 3500);
  assert.equal(spec.breakBonusBps, 1200);

  // 1. OMEN_REQUIRED when no omen active
  const rNoOmen = reachActiveDemonForm('PRC_TW_NO_OMEN', 'TIME_WARDEN', { undeadCount: 0 });
  rNoOmen.s.combat!.control!.enemyIntent = null;
  assert.equal(
    abilityUnavailable(rNoOmen.s, rNoOmen.heroId(), 'NRA_DEMON_JOB_CHRONO_CHAINS', rNoOmen.enemyId(), true, true),
    'OMEN_REQUIRED',
  );

  // 2. Active omen: applies bounded delay (<=12, <=35% W) + 12% G shave, then blocks NRA_BIND on same omen!
  // Use undeadCount: 1 so the undead fills NECROMANCY preparation without consuming the omen disruption slot.
  const r = reachActiveDemonForm('PRC_TW_OMEN', 'TIME_WARDEN', { undeadCount: 1, wantEnemyOmen: true });
  const hero = r.heroId();
  const enemy = r.enemyId();
  const intentBefore = structuredClone(r.s.combat!.control!.enemyIntent!);
  const initialW = intentBefore.initialWindup!;
  const initialG = intentBefore.initialBreakThreshold!;
  r.act('NRA_DEMON_JOB_CHRONO_CHAINS', enemy);
  const evt = r.lastResolved();
  const delayApplied = Number(evt.payload.delayApplied);
  const gaugeApplied = Number(evt.payload.gaugeApplied);
  assert.equal(delayApplied, Math.min(12, Math.floor(initialW * 3500 / 10000)));
  assert.equal(gaugeApplied, Math.min(Math.floor(initialG * 1200 / 10000), initialG - (intentBefore.breakGauge ?? 0)));
  assert.equal(evt.payload.disruptionConsumed, true);
  assert.equal(r.s.combat!.control!.enemyIntent!.disruptionUsed, true);
  // Shared cap blocks NRA_BIND and repeat CHRONO_CHAINS even if immunity is cleared
  r.s.combat!.control!.interruptImmuneUntil = 0;
  assert.equal(abilityUnavailable(r.s, hero, 'NRA_BIND', enemy, true, true), 'OMEN_DISRUPTION_USED');
  assert.equal(abilityUnavailable(r.s, hero, 'NRA_DEMON_JOB_CHRONO_CHAINS', enemy, true, true), 'OMEN_DISRUPTION_USED');

  // 3. Reverse order: NRA_BIND first -> blocks CHRONO_CHAINS on same omen!
  const rRev = reachActiveDemonForm('PRC_TW_REV', 'TIME_WARDEN', { undeadCount: 1, wantEnemyOmen: true });
  rRev.act('NRA_BIND', rRev.enemyId());
  rRev.s.combat!.control!.interruptImmuneUntil = 0;
  assert.equal(abilityUnavailable(rRev.s, rRev.heroId(), 'NRA_DEMON_JOB_CHRONO_CHAINS', rRev.enemyId(), true, true), 'OMEN_DISRUPTION_USED');

  // 4. Frenzy bindDelayScaleBps = 0 via authoritative Rules API: delay is 0, allowed gauge shave consumes 1 cap;
  //    if gauge is also 0 -> rejected with FRENZY_DELAY_BLOCKED (no SP/turn spent).
  const wr = wedgeRedesignForVersion(ALL_JOBS_VERSION)!;
  const frenzyStage = { directAttackPowerBonusBps: 5000, actionPattern: ['HEAVY', 'ATTACK'] as const, windupReductionCounts: 8, bindDelayScaleBps: 0 };
  const frenzyWithGauge = evaluateNecromanceOmenDisruption({
    abilityId: 'NRA_DEMON_JOB_CHRONO_CHAINS',
    effect: 'BIND',
    potencyBps: spec.potencyBps,
    isEclipseWedge: false,
    jobBindOverride: { maxDelayWindupRatioBps: spec.delayWindupRatioBps!, maxDelayCounts: spec.delayCounts!, gaugeRatioBps: spec.breakBonusBps! },
    count: 100,
    interruptImmuneUntil: 0,
    targetNextAt: 136,
    interruptDex: 30,
    actorDex: 30,
    targetPoise: 20,
    supportBonus: 0,
    hasBossBreak: true,
    frenzyStage,
    intent: { omenId: 'omen_frenzy_1', resolveAt: 136, initialWindup: 36, initialBreakThreshold: 1000, breakGauge: 0, breakThreshold: 1000, broken: false, disruptionUsed: false },
    usedOmenDisruptions: 0,
    wedgeRedesign: wr,
  });
  assert.equal(frenzyWithGauge.allowed, true);
  assert.equal(frenzyWithGauge.delayApplied, 0);
  assert.equal(frenzyWithGauge.frenzyDelayBlocked, true);
  assert.equal(frenzyWithGauge.gaugeApplied, 120);
  assert.equal(frenzyWithGauge.consumesOmenDisruption, true);

  const frenzyZeroGauge = evaluateNecromanceOmenDisruption({
    abilityId: 'NRA_DEMON_JOB_CHRONO_CHAINS',
    effect: 'BIND',
    potencyBps: spec.potencyBps,
    isEclipseWedge: false,
    jobBindOverride: { maxDelayWindupRatioBps: spec.delayWindupRatioBps!, maxDelayCounts: spec.delayCounts!, gaugeRatioBps: 0 },
    count: 100,
    interruptImmuneUntil: 0,
    targetNextAt: 136,
    interruptDex: 30,
    actorDex: 30,
    targetPoise: 20,
    supportBonus: 0,
    hasBossBreak: true,
    frenzyStage,
    intent: { omenId: 'omen_frenzy_2', resolveAt: 136, initialWindup: 36, initialBreakThreshold: 1000, breakGauge: 0, breakThreshold: 1000, broken: false, disruptionUsed: false },
    usedOmenDisruptions: 0,
    wedgeRedesign: wr,
  });
  assert.equal(frenzyZeroGauge.allowed, false);
  assert.equal(frenzyZeroGauge.blockedReason, 'FRENZY_DELAY_BLOCKED');
});

test('SANCTUARY (冥聖域): party-wide 14% heal + 38% omen ward on omen target, recast-locked per omen, works solo', () => {
  const r = reachActiveDemonForm('PRC_SANCTUARY', 'SANCTUARY', { undeadCount: 2, wantEnemyOmen: true });
  const hero = r.heroId();
  const uIds = r.undeadIds();
  const allies = [hero, ...uIds];
  for (const id of allies) {
    r.s.inventory.resourcesByOwner[id].hp = Math.floor(r.participant(id).stats.maxHp * 0.5);
  }
  const hpBefore = Object.fromEntries(allies.map(id => [id, r.s.inventory.resourcesByOwner[id].hp]));
  const omenTargetId = r.s.combat!.control!.enemyIntent!.targetId;
  const omenId = r.s.combat!.control!.enemyIntent!.omenId!;

  r.act('NRA_DEMON_JOB_NETHER_SANCTUARY', hero);
  const evt = r.lastResolved();
  assert.ok(Number(evt.payload.healed) > 0);
  assert.equal(evt.payload.aegisOmenBound, true);
  assert.equal(evt.payload.omenReductionBps, 3800);
  for (const id of allies) {
    assert.ok(r.s.inventory.resourcesByOwner[id].hp > hpBefore[id], `All alive allies must be healed (${id})`);
  }
  const omenWard = r.s.combat!.control!.effects.find(e => e.boundOmenId === omenId && e.targetId === omenTargetId);
  assert.ok(omenWard, 'Omen target must receive 38% omen-bound ward');
  assert.equal(omenWard!.omenReductionBps, 3800);
  // Recast locked for the same omen
  assert.equal(abilityUnavailable(r.s, hero, 'NRA_DEMON_JOB_NETHER_SANCTUARY', hero, true, true), 'OMEN_AEGIS_ALREADY_CAST');

  // Solo (0 undead) also works cleanly
  const rSolo = reachActiveDemonForm('PRC_SANCTUARY_SOLO', 'SANCTUARY', { undeadCount: 0, wantEnemyOmen: true });
  rSolo.act('NRA_DEMON_JOB_NETHER_SANCTUARY', rSolo.heroId());
  assert.equal(rSolo.lastResolved().payload.aegisOmenBound, true);
});

test('SOUL_MASTER (死霊軍令 + 統率の冥槍): buffs up to 3 undead +45% (no extra turn, no refresh) and never softlocks when solo', () => {
  // With 2 undead: boosts both undead +45%, no extra turn, no refresh on recast
  const r2 = reachActiveDemonForm('PRC_SM_2U', 'SOUL_MASTER', { undeadCount: 2 });
  const hero = r2.heroId();
  const uIds = r2.undeadIds();
  assert.equal(uIds.length, 2);
  r2.act('NRA_DEMON_JOB_UNDEAD_COMMAND', uIds[0]);
  const boosts = r2.s.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_UNDEAD_COMMAND' && e.consumeOnAttack);
  assert.equal(boosts.length, 2);
  for (const b of boosts) assert.equal(b.attackBonusBps, 4500);
  const expBefore = Object.fromEntries(boosts.map(b => [b.targetId, b.expiresAtOpportunity]));
  // Recast on already-buffed undead must NOT duplicate or extend expiration
  if (r2.phase() === 'WAITING_INPUT' && r2.form().state.kind === 'ACTIVE') {
    r2.act('NRA_DEMON_JOB_UNDEAD_COMMAND', uIds[0]);
    const boostsAfter = r2.s.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_UNDEAD_COMMAND' && e.consumeOnAttack);
    assert.equal(boostsAfter.length, 2);
    for (const b of boostsAfter) assert.equal(b.expiresAtOpportunity, expBefore[b.targetId]);
  }

  // Solo (0 undead): UNDEAD_COMMAND is rejected, COMMAND_LANCE works cleanly
  const r0 = reachActiveDemonForm('PRC_SM_0U', 'SOUL_MASTER', { undeadCount: 0 });
  assert.equal(abilityUnavailable(r0.s, r0.heroId(), 'NRA_DEMON_JOB_UNDEAD_COMMAND', r0.heroId(), true, true), 'INVALID_TARGET');
  assert.equal(abilityUnavailable(r0.s, r0.heroId(), 'NRA_DEMON_JOB_COMMAND_LANCE', r0.enemyId(), true, true), null);
  r0.act('NRA_DEMON_JOB_COMMAND_LANCE', r0.enemyId());
  assert.ok(Number(r0.lastResolved().payload.damage) > 0);
});

test('OATH_HERO (冥誓双撃): triggers +20% link damage & +35% undead boost when linked, degrades cleanly to solo strike with 0 undead', () => {
  // With 1 undead + active omen: oath link active -> +20% damage + 10% break + 1 undead boosted +35%
  const r1 = reachActiveDemonForm('PRC_OATH_1U', 'OATH_HERO', { undeadCount: 1, wantEnemyOmen: true });
  assert.equal(isNecromanceOathLinkActive(r1.s), true);
  const uId = r1.undeadIds()[0];
  r1.act('NRA_DEMON_JOB_OATH_TWIN_STRIKE', r1.enemyId());
  const evt1 = r1.lastResolved();
  assert.equal(evt1.payload.oathLinkTriggered, true);
  assert.ok(Number(evt1.payload.damage) > 0);
  assert.deepEqual(evt1.payload.decreeTargetIds, [uId]);
  const uBoost = r1.s.combat!.control!.effects.find(e => e.sourceAbilityId === 'NRA_DEMON_JOB_OATH_TWIN_STRIKE' && e.targetId === uId);
  assert.equal(uBoost?.attackBonusBps, 3500);

  // Solo (0 undead): oath link false -> still executes cleanly as 155% + 10% break strike without undead boost
  const r0 = reachActiveDemonForm('PRC_OATH_0U', 'OATH_HERO', { undeadCount: 0, wantEnemyOmen: true });
  assert.equal(isNecromanceOathLinkActive(r0.s), false);
  r0.act('NRA_DEMON_JOB_OATH_TWIN_STRIKE', r0.enemyId());
  const evt0 = r0.lastResolved();
  assert.equal(evt0.payload.oathLinkTriggered, undefined);
  assert.equal(evt0.payload.decreeTargetIds, undefined);
  assert.ok(Number(evt0.payload.damage) > 0);
});

test('full save encode/decode and command-log replay match byte-for-byte across all 9 new jobs', () => {
  for (const jobId of NINE_NEW_JOBS) {
    const r = reachActiveDemonForm(`PRC_REPLAY_${jobId}`, jobId, { undeadCount: 2, wantEnemyOmen: true });
    const ownId = necromanceDemonFormJobAbilityIdsForJob(ALL_JOBS_VERSION, jobId)[0];
    const spec = necromanceDemonFormJobSkillSpec(ALL_JOBS_VERSION, ownId)!;
    const target = spec.target === 'ENEMY' ? r.enemyId()
      : spec.target === 'DEPLOYED_UNDEAD' ? r.undeadIds()[0]
      : spec.target === 'ALLY' ? (r.s.combat!.control!.enemyIntent?.targetId ?? r.heroId())
      : r.heroId();
    r.act(ownId, target);
    r.stepAuto(true);

    // Encode/decode roundtrip
    const encoded = encodeNecromanceSave(r.s);
    const decoded = decodeNecromanceSave(encoded);
    assert.deepEqual(decoded, r.s, `Save roundtrip mismatch for ${jobId}`);

    // Full command-log replay from initial
    let replayed = createNecromanceGame(r.s.receipts.initial);
    for (const cmd of r.s.receipts.commands) {
      replayed = applyNecromanceCommand(replayed, cmd).save;
    }
    assert.deepEqual(replayed, r.s, `Command-log replay mismatch for ${jobId}`);
  }
});
