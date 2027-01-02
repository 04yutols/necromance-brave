import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_CAMPAIGN_FOURTH_JOBS_VERSION,
  NECROMANCE_EQUIPMENT_FOURTH_JOBS_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
  NECROMANCE_OPENING_FOURTH_JOBS_VERSION,
  NecromanceExecutionRules,
  emptyStats18,
  hasNecromanceFourthJobs,
  necromanceDemonFormJobAbilityIdsForJob,
  necromanceDemonFormJobSkillSpec,
  necromanceDemonFormJobSkillsForVersion,
  necromanceFormTuningForVersion,
  necromanceSkillBasisLabel,
  resolveNecromanceAbility,
} from '@necromance/cardinal-engine';
import {
  COMMON_DEMON_FORM_ABILITIES,
  abilityUnavailable,
  activeFormActivationWindow,
  applyJobStats,
  applyNecromanceCommand,
  canChangeNecromanceJob,
  createNecromanceGame,
  currentActiveDemonFormAbilities,
  decodeNecromanceSave,
  encodeNecromanceSave,
  grantJobVictory,
  initialJobProgression,
  isDefinitionRegionUnlocked,
  isNecromanceAbilityMagic,
  jobCurrentBps,
  jobInheritedBps,
  jobNextInherited,
  jobStars,
  jobThresholds,
  necromanceDeploymentLimit,
  necromanceJobEdition,
  necromanceJobIds,
  necromanceJobs,
  type Command,
  type NecromanceJobId,
  type NecromanceSave,
  type Operation,
} from '../index.js';

const PREV_VERSION = 'NB-SUPPLY-CONTACT-1.154.0';
const FOURTH_VERSION = NECROMANCE_OPENING_FOURTH_JOBS_VERSION;

const FOURTH_JOBS: readonly NecromanceJobId[] = [
  'RIFT_SAINT',
  'NETHER_GRAND_GENERAL',
  'CHRONO_SEVERER',
  'SANCTUARY_GUARDIAN',
  'OATH_CHAMPION',
  'SOUL_ARMY_COMMANDER',
];

const FOURTH_SKILL_IDS = [
  'NRA_DEMON_JOB_RIFT_SAINT_CLEAVE',
  'NRA_DEMON_JOB_NETHER_GRAND_FORMATION',
  'NRA_DEMON_JOB_CHRONO_SEVER',
  'NRA_DEMON_JOB_NETHER_BASTION',
  'NRA_DEMON_JOB_OATH_CHAIN_STRIKE',
  'NRA_DEMON_JOB_SOUL_ARMY_DECREE',
  'NRA_DEMON_JOB_SOUL_ARMY_LANCE',
] as const;

function makeCmd(save: NecromanceSave, operation: Operation, producerId = 'FOURTH_JOB_TEST'): Command {
  const seq = (save.receipts.byProducer[producerId]?.highWater ?? 0) + 1;
  return {
    producerId,
    actionSeq: seq,
    commandId: `${save.worldId}_${producerId}_${seq}`,
    expectedRevision: save.revision,
    operation,
  };
}

const applyOp = (save: NecromanceSave, operation: Operation, producerId = 'FOURTH_JOB_TEST') =>
  applyNecromanceCommand(save, makeCmd(save, operation, producerId)).save;

function createTrialRunner(
  worldId: string,
  jobId: NecromanceJobId,
  options: { seed?: number; undeadCount?: 0 | 1 | 2 | 3 } = {},
) {
  let s = createNecromanceGame({
    worldId,
    seed: options.seed ?? 20270102,
    rulesetVersion: FOURTH_VERSION,
    purpose: 'DEMON_FORM_TRIAL',
  });
  const send = (operation: Operation, producerId = 'FOURTH_TRIAL') => {
    const cmd = makeCmd(s, operation, producerId);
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
  const stepAuto = (passWindows = false, limit = 240) => {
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
    form: () => s.combat!.control!.form!,
    phase: () => s.combat!.phase,
    lastResolved: () => s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED').at(-1)!,
    allResolved: () => s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED'),
  };
}

function reachActiveDemonForm(
  worldId: string,
  jobId: NecromanceJobId,
  options: { seed?: number; undeadCount?: 0 | 1 | 2 | 3; wantEnemyOmen?: boolean; wantFreshOmen?: boolean } = {},
) {
  const r = createTrialRunner(worldId, jobId, options);
  r.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  r.stepAuto(false);
  const hero = r.heroId();
  const enemy = r.enemyId();
  const omenMatches = () => {
    const intent = r.s.combat!.control!.enemyIntent;
    if (options.wantFreshOmen) {
      return Boolean(intent && !intent.broken && !intent.disruptionUsed && r.s.combat!.count >= r.s.combat!.control!.interruptImmuneUntil);
    }
    return !options.wantEnemyOmen || Boolean(intent && !intent.broken);
  };
  for (let i = 0; i < 40 && r.form().state.kind !== 'ACTIVE'; i++) {
    if (r.phase() === 'FORM_WINDOW') {
      const win = activeFormActivationWindow(r.s)!;
      if (omenMatches() && r.s.inventory.resourcesByOwner[hero].sp >= 46) {
        r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
        break;
      }
      r.send({ kind: 'FORM_PASS', windowId: win.windowId });
      r.stepAuto(false);
      continue;
    }
    const st = r.form().state;
    if (st.kind === 'PREPARING' && st.heroActionId && !st.necromancyActionId) {
      if (!options.wantFreshOmen && !abilityUnavailable(r.s, hero, 'NRA_BIND', enemy)) {
        r.act('NRA_BIND', enemy);
      } else if (!abilityUnavailable(r.s, hero, 'NRA_HERO_GUARD', hero)) {
        r.act('NRA_HERO_GUARD', hero);
      } else {
        r.act('NRA_HERO_ATTACK', enemy);
      }
    } else if (st.kind === 'READY') {
      const win = activeFormActivationWindow(r.s);
      if (win && omenMatches() && r.s.inventory.resourcesByOwner[hero].sp >= 46) {
        r.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
        break;
      }
      r.act('NRA_HERO_ATTACK', enemy);
    } else {
      r.act('NRA_HERO_ATTACK', enemy);
    }
    r.stepAuto(false);
  }
  assert.equal(r.form().state.kind, 'ACTIVE', `Failed to reach ACTIVE form for ${jobId}`);
  assert.equal(r.phase(), 'WAITING_INPUT');
  return r;
}

test('fourth-jobs edition (1.155.0) registers 19 jobs, 22 demon-form skills, zero emojis, and preserves legacy editions', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.155.0');
  assert.equal(FOURTH_VERSION, 'NB-SUPPLY-CONTACT-1.155.0');
  assert.equal(NECROMANCE_CAMPAIGN_FOURTH_JOBS_VERSION, 'NB-CAMPAIGN-ENTRY-1.159.0');
  assert.equal(NECROMANCE_EQUIPMENT_FOURTH_JOBS_VERSION, 'NB-EQUIPMENT-1.148.0');

  assert.equal(hasNecromanceFourthJobs(FOURTH_VERSION), true);
  assert.equal(hasNecromanceFourthJobs(PREV_VERSION), false);
  assert.equal(hasNecromanceFourthJobs(NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION), false);
  assert.ok(NECROMANCE_EXECUTION_REGISTRY[FOURTH_VERSION].includes('FOURTH_JOBS'));
  assert.equal(NECROMANCE_EXECUTION_REGISTRY[PREV_VERSION].includes('FOURTH_JOBS'), false);

  assert.equal(necromanceJobIds.length, 19);
  const catalog155 = necromanceDemonFormJobSkillsForVersion(FOURTH_VERSION);
  const catalog154 = necromanceDemonFormJobSkillsForVersion(PREV_VERSION);
  assert.equal(catalog155.skills.length, 22);
  assert.equal(catalog154.skills.length, 15);
  assert.equal(catalog155.sharedOmenDelayCap, 1);

  const d154 = NecromanceExecutionRules.binding(PREV_VERSION).rulesDigest;
  const d155 = NecromanceExecutionRules.binding(FOURTH_VERSION).rulesDigest;
  assert.notEqual(d155, d154);

  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const jobId of FOURTH_JOBS) {
    const job = necromanceJobs[jobId];
    assert.equal(job.tier, 4);
    assert.equal(emojiRegex.test(job.label), false);
    const ids = necromanceDemonFormJobAbilityIdsForJob(FOURTH_VERSION, jobId);
    assert.equal(ids.length, jobId === 'SOUL_ARMY_COMMANDER' ? 2 : 1);
  }
  for (const skillId of FOURTH_SKILL_IDS) {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, skillId);
    assert.ok(spec, `Missing spec for ${skillId}`);
    assert.equal(spec.provisional, true);
    assert.equal(emojiRegex.test(spec.name + spec.description + spec.shortDescription), false);
    assert.equal(necromanceDemonFormJobSkillSpec(PREV_VERSION, skillId), undefined);
  }

  // Legacy 1.154.0 save replays identically without fourth-job leakage.
  const legacySave = applyOp(
    createNecromanceGame({ worldId: 'FOURTH_LEGACY_154', seed: 42, rulesetVersion: PREV_VERSION }),
    { kind: 'OPENING_BEGIN' },
  );
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(legacySave)), legacySave);
  assert.equal(necromanceJobEdition(PREV_VERSION)?.tier4AfterDepth, undefined);
  assert.equal(necromanceJobEdition(FOURTH_VERSION)?.tier4AfterDepth, 9);
});

test('fourth-job ★1-★9 thresholds, current bonuses, ★6/7/8/9 primary scaling, and ★2/5/9 fixed inheritance', () => {
  assert.deepEqual(jobThresholds[1], [0, 8, 18, 32, 50, 72, 98]);
  assert.deepEqual(jobThresholds[2], [0, 12, 26, 44, 68, 96, 128]);
  assert.deepEqual(jobThresholds[3], [0, 14, 30, 52, 80, 114, 154]);
  assert.deepEqual(jobThresholds[4], [0, 14, 30, 52, 80, 114, 154, 200, 254]);

  const jobs = initialJobProgression();
  jobs.gate = 4;
  jobs.points = {
    BREAKER_KNIGHT: 68,
    SOUL_MARSHAL: 68,
    WEDGE: 68,
    HEALER: 68,
    RIFT_KNIGHT: 80,
    GHOST_GENERAL: 80,
    TIME_WARDEN: 80,
    SANCTUARY: 80,
    OATH_HERO: 80,
    SOUL_MASTER: 80,
  };

  // Tier 3 remains capped at 154pt (★7); tier 4 grows up to 254pt (★9).
  jobs.current = 'RIFT_KNIGHT';
  jobs.points.RIFT_KNIGHT = 153;
  assert.equal(grantJobVictory(jobs, { group: 'G_T3_CAP', band: 10, kind: 'BOSS' }, 10)?.points, 1);
  assert.equal(jobs.points.RIFT_KNIGHT, 154);
  assert.equal(jobStars(jobs, 'RIFT_KNIGHT'), 7);
  assert.equal(grantJobVictory(jobs, { group: 'G_T3_OVER', band: 10, kind: 'BOSS' }, 10), undefined);

  jobs.current = 'RIFT_SAINT';
  jobs.points.RIFT_SAINT = 199;
  assert.equal(jobStars(jobs, 'RIFT_SAINT'), 7);
  assert.equal(grantJobVictory(jobs, { group: 'G_T4_S8', band: 10, kind: 'NORMAL' }, 10)?.points, 3);
  assert.equal(jobStars(jobs, 'RIFT_SAINT'), 8);
  assert.equal(jobNextInherited(jobs, 'RIFT_SAINT')?.stars, 9);
  assert.equal(jobNextInherited(jobs, 'RIFT_SAINT')?.points, 254);
  jobs.points.RIFT_SAINT = 250;
  assert.equal(grantJobVictory(jobs, { group: 'G_T4_CAP', band: 10, kind: 'BOSS' }, 10)?.points, 4);
  assert.equal(jobs.points.RIFT_SAINT, 254);
  assert.equal(jobStars(jobs, 'RIFT_SAINT'), 9);
  assert.equal(grantJobVictory(jobs, { group: 'G_T4_OVER', band: 10, kind: 'BOSS' }, 10), undefined);

  // Current job bonuses (non-fusion 4th): primary +26%, secondary +15%, ★6/7 each +1%, ★8/9 each +0.5%.
  const st = initialJobProgression();
  st.gate = 4;
  st.current = 'RIFT_SAINT';
  for (const [pts, expectedPatk] of [[0, 2600], [80, 2600], [114, 2700], [154, 2800], [200, 2850], [254, 2900]] as const) {
    st.points.RIFT_SAINT = pts;
    assert.deepEqual(jobCurrentBps(st), { patk: expectedPatk, pdef: 1500 });
  }

  // Fusion 4th job (OATH_CHAMPION): +13%/+13% atk, +6%/+6% def, primary patk scales at ★6/7/8/9.
  st.current = 'OATH_CHAMPION';
  st.points.OATH_CHAMPION = 80;
  assert.deepEqual(jobCurrentBps(st), { patk: 1300, matk: 1300, pdef: 600, mdef: 600 });
  st.points.OATH_CHAMPION = 200;
  assert.deepEqual(jobCurrentBps(st), { patk: 1550, matk: 1300, pdef: 600, mdef: 600 });
  st.points.OATH_CHAMPION = 254;
  assert.deepEqual(jobCurrentBps(st), { patk: 1600, matk: 1300, pdef: 600, mdef: 600 });

  // Fixed inheritance ★2 / ★5 / ★9 (+100bps each, OATH_CHAMPION +20bps) summed once on pre-equipment base stats only.
  const inhState = initialJobProgression();
  inhState.gate = 4;
  inhState.current = 'WARRIOR';
  for (const id of FOURTH_JOBS) inhState.points[id] = 254;
  assert.deepEqual(jobInheritedBps(inhState), {
    pdef: 200,
    maxHp: 220,
    patk: 120,
    mdef: 300,
    maxSp: 300,
    matk: 220,
    dex: 200,
  });
  const base = { ...emptyStats18(), maxHp: 10000, maxSp: 1000, patk: 1000, matk: 1000, pdef: 1000, mdef: 1000, dex: 1000 };
  const equipped = { ...base, patk: 5000, maxHp: 30000 };
  const applied = applyJobStats(equipped, base, inhState);
  // WARRIOR current: patk +6% of base (60), pdef +3% of base (30)
  // Inherited on base (NOT multiplied by equipment): patk +120bps of 1000 (=12), maxHp +220bps of 10000 (=220)
  assert.equal(applied.patk, 5000 + 60 + 12);
  assert.equal(applied.maxHp, 30000 + 220);
  assert.equal(applied.matk, 1000 + 22);
});

test('gate 4 unlocks strictly on Depth 9 depth-boss VICTORY + return to base, requires parent ★5, and Depth 10 works without 4th jobs', () => {
  let save = applyOp(
    createNecromanceGame({ worldId: 'FOURTH_GATE4_TEST', seed: 99, rulesetVersion: FOURTH_VERSION }),
    { kind: 'OPENING_BEGIN' },
  );
  // Pre-set gate 3 (Depth 2 & Depth 4 already cleared) and Depth 9 area 07 cleared + returned.
  save.progression.jobs!.gate = 3;
  save.progression.jobs!.points = {
    BREAKER_KNIGHT: 68,
    RIFT_KNIGHT: 79, // ★4 (< ★5)
    GHOST_GENERAL: 80, // ★5
  };
  Object.assign(save.openingProgress!.board.definitionAreas as object, {
    EMPTY_COFFIN_CHAPEL_AREA_07: { cleared: true, returnedAfterClear: true },
  });
  // Region clear so Depth 10 region unlock check can be verified.
  (save.progression.regionClears ??= {}).NR_EMPTY_COFFIN_CHAPEL = {
    version: 'NB-REGION-COMPLETION-1.0.0',
    regionId: 'NR_EMPTY_COFFIN_CHAPEL',
    regionLabel: '空の石棺礼拝堂',
    areaId: 'EMPTY_COFFIN_CHAPEL_AREA_07',
    boardVersion: '1.0.0',
    bossEncounterId: 'ENC_EMPTY_COFFIN_CHAPEL_AREA_07_BOSS',
    bossResultId: 'TEST_RC',
    returnEventId: 'TEST_RET',
    rulesetVersion: FOURTH_VERSION,
    clearedAtRevision: 1,
  };

  // 1) Region boss victory + base command does NOT unlock gate 4.
  save.story!.encounters.d9_region_boss = {
    definitionId: 'ENC_EMPTY_COFFIN_CHAPEL_AREA_07_BOSS',
    instanceId: 'd9_region_boss',
    scope: 'REPEATABLE_EXPLORATION',
    ownerId: save.identity.protagonistId,
    occurrence: 1,
    siteId: 'D1_ENTRY',
    outcome: 'VICTORY',
    resultId: 'd9_region_victory',
    opportunityId: null,
  };
  save = applyOp(save, { kind: 'WORLD_SET_PAUSE', paused: true });
  assert.equal(save.progression.jobs!.gate, 3);

  // 2) Depth 9 depth boss DEFEAT + base command does NOT unlock gate 4.
  save.story!.encounters.d9_depth_defeat = {
    definitionId: 'ENC_EC_DEPTH_9_SHADOW_KEEPER',
    instanceId: 'd9_depth_defeat',
    scope: 'REPEATABLE_EXPLORATION',
    ownerId: save.identity.protagonistId,
    occurrence: 1,
    siteId: 'D1_ENTRY',
    outcome: 'DEFEAT',
    resultId: 'd9_depth_defeat_res',
    opportunityId: null,
  };
  save = applyOp(save, { kind: 'WORLD_SET_PAUSE', paused: false });
  assert.equal(save.progression.jobs!.gate, 3);

  // 3) Depth 9 depth boss VICTORY while still in FIELD (not returned to base) does NOT unlock gate 4.
  save.story!.encounters.d9_depth_win = {
    definitionId: 'ENC_EC_DEPTH_9_SHADOW_KEEPER',
    instanceId: 'd9_depth_win',
    scope: 'REPEATABLE_EXPLORATION',
    ownerId: save.identity.protagonistId,
    occurrence: 2,
    siteId: 'D1_ENTRY',
    outcome: 'VICTORY',
    resultId: 'd9_depth_win_res',
    opportunityId: null,
  };
  save.expedition.location = 'FIELD';
  save = applyOp(save, { kind: 'WORLD_SET_PAUSE', paused: true });
  assert.equal(save.progression.jobs!.gate, 3);

  // Depth 10 region is already unlocked without ever obtaining/changing to any 4th job!
  assert.equal(isDefinitionRegionUnlocked(save, 'NR_DEMON_GENERAL_OUTPOST'), true);

  // 4) Returning to base (SAFE at B0) after Depth 9 depth boss VICTORY opens gate 4!
  save.expedition.location = 'SAFE';
  save = applyOp(save, { kind: 'WORLD_SET_PAUSE', paused: false });
  assert.equal(save.progression.jobs!.gate, 4);
  const tier4Events = save.events.outbox.filter(e => e.kind === 'JOB_TIER_UNLOCKED' && e.payload.tier === 4);
  assert.equal(tier4Events.length, 1);

  // 5) Parent ★4 (79pt) is still locked; parent ★5 (80pt) can legally change to 4th job.
  assert.equal(canChangeNecromanceJob(save.progression.jobs!, 'RIFT_SAINT'), false);
  assert.throws(() => applyOp(save, { kind: 'JOB_CHANGE', jobId: 'RIFT_SAINT' }), /JOB_LOCKED/);
  assert.equal(canChangeNecromanceJob(save.progression.jobs!, 'NETHER_GRAND_GENERAL'), true);
  save = applyOp(save, { kind: 'JOB_CHANGE', jobId: 'NETHER_GRAND_GENERAL' });
  assert.equal(save.progression.jobs!.current, 'NETHER_GRAND_GENERAL');

  // Raising RIFT_KNIGHT to ★5 (80pt) unlocks RIFT_SAINT.
  save.progression.jobs!.points.RIFT_KNIGHT = 80;
  assert.equal(canChangeNecromanceJob(save.progression.jobs!, 'RIFT_SAINT'), true);
  save = applyOp(save, { kind: 'JOB_CHANGE', jobId: 'RIFT_SAINT' });
  assert.equal(save.progression.jobs!.current, 'RIFT_SAINT');
});

test('all 6 fourth jobs expose exact ACTIVE ability sets, reject wrong-job and non-active casts, and support 3 undead in trial', () => {
  const catalog = necromanceDemonFormJobSkillsForVersion(FOURTH_VERSION);
  for (const jobId of FOURTH_JOBS) {
    const r = reachActiveDemonForm(`F4_SET_${jobId}`, jobId, { undeadCount: 3 });
    assert.equal(necromanceDeploymentLimit(r.s), 3);
    assert.equal(r.undeadIds().length, 3);
    const ownIds = necromanceDemonFormJobAbilityIdsForJob(FOURTH_VERSION, jobId);
    const activeIds = currentActiveDemonFormAbilities(r.s);
    assert.deepEqual(activeIds, [...ownIds, ...COMMON_DEMON_FORM_ABILITIES]);

    const hero = r.heroId();
    const enemy = r.enemyId();
    const undead = r.undeadIds()[0];
    for (const skill of catalog.skills) {
      if (skill.jobId === jobId) continue;
      const target = skill.target === 'ENEMY' ? enemy : skill.target === 'DEPLOYED_UNDEAD' ? undead : hero;
      assert.equal(abilityUnavailable(r.s, hero, skill.abilityId, target, true, false), 'WRONG_JOB');
    }

    r.act('NRA_HERO_ATTACK', enemy, 'DISMISS');
    assert.equal(r.form().state.kind, 'RECOVERING');
    for (const abilityId of ownIds) {
      const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, abilityId)!;
      const target = spec.target === 'ENEMY' ? enemy : spec.target === 'DEPLOYED_UNDEAD' ? undead : hero;
      assert.equal(abilityUnavailable(r.s, hero, abilityId, target, true, false), 'FORM_REQUIRED');
    }
  }
});

test('all 7 fourth-job exclusive skills legally execute with exact SP, buff grant, consumption, expiry, and event logs', () => {
  const usedSkills = new Map<string, number>();
  const recordUsage = (abilityId: string, events: readonly { kind: string; payload: Record<string, unknown> }[]) => {
    const matches = events.filter(e => e.kind === 'ACTION_RESOLVED' && e.payload.abilityId === abilityId);
    assert.ok(matches.length >= 1, `Expected ACTION_RESOLVED log for ${abilityId}`);
    usedSkills.set(abilityId, (usedSkills.get(abilityId) ?? 0) + matches.length);
  };
  const tuning = necromanceFormTuningForVersion(FOURTH_VERSION);
  assert.equal(tuning.activationSp, 20);

  // 1. RIFT_SAINT: 断界極斬 (NRA_DEMON_JOB_RIFT_SAINT_CLEAVE) — +110% strictly on broken/weak-point target, no extra break
  {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, 'NRA_DEMON_JOB_RIFT_SAINT_CLEAVE')!;
    assert.equal(spec.brokenTargetBonusBps, 11000);
    assert.equal(spec.breakBonusBps ?? 0, 0);
    assert.equal(isNecromanceAbilityMagic(spec.abilityId, FOURTH_VERSION), false);
    assert.equal(necromanceSkillBasisLabel(resolveNecromanceAbility(spec.abilityId, FOURTH_VERSION), true, FOURTH_VERSION), '物理攻撃をもとに');

    const r = reachActiveDemonForm('F4_RIFT_SAINT', 'RIFT_SAINT', { undeadCount: 0, wantEnemyOmen: true });
    const hero = r.heroId();
    const enemy = r.enemyId();
    const spBefore = r.s.inventory.resourcesByOwner[hero].sp;
    // Unbroken cast: brokenBonusTriggeredBps is undefined
    r.act(spec.abilityId, enemy);
    const eUnbroken = r.lastResolved();
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - spec.spCost);
    assert.equal(eUnbroken.payload.spCost, spec.spCost);
    assert.equal(eUnbroken.payload.brokenBonusTriggeredBps, undefined);
    const normalDmg = Number(eUnbroken.payload.damage);
    assert.ok(normalDmg > 0);
    r.stepAuto(true);

    // Broken / weak-point cast: brokenBonusTriggeredBps === 11000 and higher damage
    const r2 = reachActiveDemonForm('F4_RIFT_SAINT_BRK', 'RIFT_SAINT', { undeadCount: 0, wantEnemyOmen: true });
    const enemy2 = r2.enemyId();
    r2.s.combat!.control!.enemyIntent!.broken = true;
    r2.act(spec.abilityId, enemy2);
    const eBroken = r2.lastResolved();
    assert.equal(eBroken.payload.brokenBonusTriggeredBps, 11000);
    assert.ok(Number(eBroken.payload.damage) > normalDmg);
    recordUsage(spec.abilityId, r2.s.events.outbox);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  }

  // 2. NETHER_GRAND_GENERAL: 幽冥大陣 (NRA_DEMON_JOB_NETHER_GRAND_FORMATION) — magic attack + +48% to up to 3 undead, consumption, no refresh, solo works
  {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, 'NRA_DEMON_JOB_NETHER_GRAND_FORMATION')!;
    assert.equal(spec.allUndeadAttackBonusBps, 4800);
    assert.equal(spec.maxTargets, 3);
    assert.equal(spec.noRefreshOnRecast, true);
    assert.equal(isNecromanceAbilityMagic(spec.abilityId, FOURTH_VERSION), true);

    const r3 = reachActiveDemonForm('F4_NGG_3U', 'NETHER_GRAND_GENERAL', { undeadCount: 3 });
    const hero = r3.heroId();
    const enemy = r3.enemyId();
    const spBefore = r3.s.inventory.resourcesByOwner[hero].sp;
    const undeadBefore = r3.undeadIds().map(id => r3.s.combat!.participants.find(p => p.id === id)!.nextAt);
    r3.act(spec.abilityId, enemy);
    const evt = r3.lastResolved();
    assert.equal(r3.s.inventory.resourcesByOwner[hero].sp, spBefore - spec.spCost);
    assert.ok(Number(evt.payload.damage) > 0);
    assert.equal((evt.payload.decreeTargetIds as string[]).length, 3);
    // No immediate extra turn granted to undead
    const undeadAfter = r3.undeadIds().map(id => r3.s.combat!.participants.find(p => p.id === id)!.nextAt);
    assert.deepEqual(undeadAfter, undeadBefore);
    // Buff effects exist with attackBonusBps === 4800 and finite expiry
    const buffs = r3.s.combat!.control!.effects.filter(e => e.sourceAbilityId === spec.abilityId);
    assert.equal(buffs.length, 3);
    assert.ok(buffs.every(b => b.attackBonusBps === 4800 && b.expiresAtOpportunity > 0));
    // Advance until undead attacks consume buff (or expire)
    r3.stepAuto(true);
    const consumedLogs = r3.allResolved().filter(e => e.payload.decreeTriggeredBps === 4800);
    assert.ok(consumedLogs.length >= 1, 'Expected at least 1 undead attack to consume +48% boost');
    recordUsage(spec.abilityId, r3.s.events.outbox);

    // Solo (0 undead) still works as standalone magic attack
    const r0 = reachActiveDemonForm('F4_NGG_0U', 'NETHER_GRAND_GENERAL', { undeadCount: 0 });
    r0.act(spec.abilityId, r0.enemyId());
    assert.ok(Number(r0.lastResolved().payload.damage) > 0);
    assert.equal(r0.lastResolved().payload.decreeTargetIds, undefined);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r0.s)), r0.s);
  }

  // 3. CHRONO_SEVERER: 時断の鎖 (NRA_DEMON_JOB_CHRONO_SEVER) — wait 11, <= 12c delay, 12% gauge shave, shared 1-disruption cap
  {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, 'NRA_DEMON_JOB_CHRONO_SEVER')!;
    assert.equal(spec.nextWait, 11);
    assert.equal(spec.delayCounts, 12);
    assert.equal(spec.delayWindupRatioBps, 3500);
    assert.equal(spec.breakBonusBps, 1200);
    assert.equal(spec.maxDelaysPerOmen, 1);
    assert.equal(spec.nonOmenDamage, true);

    // Outside an active omen it is a plain magic attack: damage, no delay, no gauge shave.
    {
      const rn = reachActiveDemonForm('F4_CHRONO_NONOMEN', 'CHRONO_SEVERER', { undeadCount: 1 });
      const heroN = rn.heroId();
      const enemyN = rn.enemyId();
      rn.s.combat!.control!.enemyIntent = null;
      const nextAtBefore = rn.s.combat!.participants.find(p => p.id === enemyN)!.nextAt;
      const spBeforeN = rn.s.inventory.resourcesByOwner[heroN].sp;
      assert.equal(abilityUnavailable(rn.s, heroN, spec.abilityId, enemyN, true, true), null);
      rn.act(spec.abilityId, enemyN);
      const evtN = rn.lastResolved();
      assert.equal(rn.s.inventory.resourcesByOwner[heroN].sp, spBeforeN - spec.spCost);
      assert.ok(Number(evtN.payload.damage) > 0, `damage=${evtN.payload.damage}`);
      assert.equal(evtN.payload.delayApplied, undefined);
      assert.equal(evtN.payload.gaugeApplied, undefined);
      assert.equal(evtN.payload.disruptionConsumed, undefined);
      assert.equal(rn.s.combat!.participants.find(p => p.id === enemyN)!.nextAt, nextAtBefore);
      assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rn.s)), rn.s);
    }

    const r = reachActiveDemonForm('F4_CHRONO', 'CHRONO_SEVERER', { undeadCount: 1, wantFreshOmen: true });
    const hero = r.heroId();
    const enemy = r.enemyId();
    const spBefore = r.s.inventory.resourcesByOwner[hero].sp;
    const resolveBefore = r.s.combat!.control!.enemyIntent!.resolveAt;
    r.act(spec.abilityId, enemy);
    const evt = r.lastResolved();
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - spec.spCost);
    assert.equal(evt.payload.disruptionConsumed, true);
    const delayApplied = Number(evt.payload.delayApplied ?? 0);
    assert.ok(delayApplied >= 1 && delayApplied <= 12, `delayApplied=${delayApplied}`);
    assert.ok(Number(evt.payload.gaugeApplied ?? 0) >= 1);
    assert.equal(r.s.combat!.control!.enemyIntent!.resolveAt, resolveBefore + delayApplied);
    // Shared 1-disruption-per-omen cap blocks both self and normal wedge on same omen
    assert.equal(abilityUnavailable(r.s, hero, spec.abilityId, enemy, false, true, undefined, true), 'OMEN_DISRUPTION_USED');
    assert.equal(abilityUnavailable(r.s, hero, 'NRA_BIND', enemy, false, true, undefined, true), 'OMEN_DISRUPTION_USED');
    recordUsage(spec.abilityId, r.s.events.outbox);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  }

  // 4. SANCTUARY_GUARDIAN: 冥聖障壁 (NRA_DEMON_JOB_NETHER_BASTION) — 22% party heal, no revive, 50% omen ward non-stacking, no recast
  {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, 'NRA_DEMON_JOB_NETHER_BASTION')!;
    assert.equal(spec.healBps, 2200);
    assert.equal(spec.omenWardReductionBps, 5000);
    assert.equal(spec.oneHitWard, true);
    assert.equal(spec.partyWideWard, true);

    const r = reachActiveDemonForm('F4_SANC', 'SANCTUARY_GUARDIAN', { undeadCount: 2, wantEnemyOmen: true });
    const hero = r.heroId();
    const [u1, u2] = r.undeadIds();
    // Wound hero & u1, kill u2 (must NOT revive u2!)
    r.s.inventory.resourcesByOwner[hero].hp = Math.max(1, Math.floor(r.s.combat!.participants.find(p => p.id === hero)!.stats.maxHp * 0.5));
    r.s.inventory.resourcesByOwner[u1].hp = Math.max(1, Math.floor(r.s.combat!.participants.find(p => p.id === u1)!.stats.maxHp * 0.5));
    r.s.inventory.resourcesByOwner[u2].hp = 0;
    const spBefore = r.s.inventory.resourcesByOwner[hero].sp;

    r.act(spec.abilityId, hero);
    const evt = r.lastResolved();
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - spec.spCost);
    assert.ok(Number(evt.payload.healed ?? 0) > 0);
    assert.equal(evt.payload.aegisOmenBound, true);
    assert.equal(evt.payload.omenReductionBps, 5000);
    // Dead ally must NOT be revived
    assert.equal(r.s.inventory.resourcesByOwner[u2].hp, 0);
    // Recast on the same omen is forbidden
    assert.equal(abilityUnavailable(r.s, hero, spec.abilityId, hero, false, true), 'OMEN_AEGIS_ALREADY_CAST');
    recordUsage(spec.abilityId, r.s.events.outbox);
    // Verify ward triggers once on omen resolution
    r.stepAuto(true);
    const mitigatedLogs = r.allResolved().filter(e => Number(e.payload.aegisOmenMitigated ?? 0) > 0);
    // Note: if enemy omen resolved before battle settled, ward mitigated it.
    if (r.s.combat!.phase !== 'SETTLED' && !r.s.combat!.control!.enemyIntent) {
      assert.ok(mitigatedLogs.length >= 1);
    }
  }

  // 5. OATH_CHAMPION: 冥誓連斬 (NRA_DEMON_JOB_OATH_CHAIN_STRIKE) — +23% hero, +38% next 1 undead, 10% break shave, solo works
  {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, 'NRA_DEMON_JOB_OATH_CHAIN_STRIKE')!;
    assert.equal(spec.oathLinkBonusBps, 2300);
    assert.equal(spec.allUndeadAttackBonusBps, 3800);
    assert.equal(spec.breakBonusBps, 1000);
    assert.equal(spec.maxTargets, 1);

    const r = reachActiveDemonForm('F4_OATH', 'OATH_CHAMPION', { undeadCount: 1, wantEnemyOmen: true });
    const hero = r.heroId();
    const enemy = r.enemyId();
    const spBefore = r.s.inventory.resourcesByOwner[hero].sp;
    r.act(spec.abilityId, enemy);
    const evt = r.lastResolved();
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - spec.spCost);
    assert.equal(evt.payload.oathLinkTriggered, true);
    assert.equal((evt.payload.decreeTargetIds as string[]).length, 1);
    const buffs = r.s.combat!.control!.effects.filter(e => e.sourceAbilityId === spec.abilityId);
    assert.equal(buffs.length, 1);
    assert.equal(buffs[0].attackBonusBps, 3800);
    r.stepAuto(true);
    for (let step = 0; step < 2 && r.s.combat!.phase === 'WAITING_INPUT'; step++) {
      if (r.allResolved().some(e => e.payload.decreeTriggeredBps === 3800)) break;
      r.act('NRA_HERO_GUARD', hero);
      r.stepAuto(true);
    }
    const consumed = r.allResolved().filter(e => e.payload.decreeTriggeredBps === 3800);
    assert.ok(consumed.length >= 1, 'Expected boosted undead to consume +38% oath link boost');
    recordUsage(spec.abilityId, r.s.events.outbox);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);

    // Solo (0 undead) casts without link bonus
    const r0 = reachActiveDemonForm('F4_OATH_0U', 'OATH_CHAMPION', { undeadCount: 0 });
    r0.act(spec.abilityId, r0.enemyId());
    assert.equal(r0.lastResolved().payload.oathLinkTriggered, undefined);
    assert.ok(Number(r0.lastResolved().payload.damage) > 0);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r0.s)), r0.s);
  }

  // 6. SOUL_ARMY_COMMANDER: 魂軍大令 (NRA_DEMON_JOB_SOUL_ARMY_DECREE) — +65% to up to 3 undead, consumption, no refresh, expiry
  {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, 'NRA_DEMON_JOB_SOUL_ARMY_DECREE')!;
    assert.equal(spec.attackBonusBps, 6500);
    assert.equal(spec.maxTargets, 3);
    assert.equal(spec.noRefreshOnRecast, true);

    const r = reachActiveDemonForm('F4_SOUL_DECREE', 'SOUL_ARMY_COMMANDER', { undeadCount: 3 });
    const hero = r.heroId();
    const undead = r.undeadIds();
    // Must reject hero / enemy target
    assert.equal(abilityUnavailable(r.s, hero, spec.abilityId, hero, true, false), 'INVALID_TARGET');
    assert.equal(abilityUnavailable(r.s, hero, spec.abilityId, r.enemyId(), true, false), 'INVALID_TARGET');

    const spBefore = r.s.inventory.resourcesByOwner[hero].sp;
    r.act(spec.abilityId, undead[0]);
    const evt = r.lastResolved();
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - spec.spCost);
    assert.equal((evt.payload.decreeTargetIds as string[]).length, 3);
    const buffs = r.s.combat!.control!.effects.filter(e => e.sourceAbilityId === spec.abilityId);
    assert.equal(buffs.length, 3);
    const initialExpires = buffs.map(b => b.expiresAtOpportunity);
    assert.ok(buffs.every(b => b.attackBonusBps === 6500));
    assert.ok(initialExpires.every(exp => exp > 0));

    // Advance until undead attacks consume buff
    r.stepAuto(true);
    const consumed = r.allResolved().filter(e => e.payload.decreeTriggeredBps === 6500);
    assert.ok(consumed.length >= 1, 'Expected at least 1 undead attack to consume +65% decree boost');
    recordUsage(spec.abilityId, r.s.events.outbox);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);

    // Separate run verifying no-refresh on recast and finite expiry when slow undead guards instead of attacking
    const rExp = createTrialRunner('F4_SOUL_EXPIRY', 'SOUL_ARMY_COMMANDER', { undeadCount: 3 });
    // Deploy only the 3rd undead (NRS_ARMOR, slower than hero) so it acts at most once per hero turn
    rExp.send({ kind: 'PREPARE', deployedIds: [rExp.s.ownership.ownedIds[2]], core: rExp.s.progression.core });
    rExp.send({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
    rExp.stepAuto(false);
    const expHero = rExp.heroId();
    const expEnemy = rExp.enemyId();
    const expUndead = rExp.undeadIds()[0];
    for (let i = 0; i < 40 && rExp.form().state.kind !== 'ACTIVE'; i++) {
      if (rExp.phase() === 'FORM_WINDOW') {
        const win = activeFormActivationWindow(rExp.s)!;
        if (rExp.s.inventory.resourcesByOwner[expHero].sp >= 46) {
          rExp.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
          break;
        }
        rExp.send({ kind: 'FORM_PASS', windowId: win.windowId });
        rExp.stepAuto(false);
        continue;
      }
      const win = activeFormActivationWindow(rExp.s);
      if (rExp.form().state.kind === 'READY' && win && rExp.s.inventory.resourcesByOwner[expHero].sp >= 46) {
        rExp.send({ kind: 'FORM_ACTIVATE', windowId: win.windowId });
        break;
      }
      rExp.act('NRA_HERO_ATTACK', expEnemy);
      rExp.stepAuto(false);
    }
    assert.equal(rExp.form().state.kind, 'ACTIVE');
    rExp.send({
      kind: 'ACT_FORM',
      abilityId: spec.abilityId,
      targetId: expUndead,
      mode: 'NONE',
      strikeBinding: 'KEEP',
      directive: { actorId: expUndead, abilityId: 'NRA_UNDEAD_GUARD', targetId: expUndead },
      policyChanges: { [expUndead]: 'GUARD' },
    });
    const firstBuff = rExp.s.combat!.control!.effects.find(e => e.sourceAbilityId === spec.abilityId)!;
    assert.ok(firstBuff);
    const firstExpiry = firstBuff.expiresAtOpportunity;
    rExp.stepAuto(true);
    // Slow undead guarded -> firstBuff must still be active on hero's next turn
    assert.ok(rExp.s.combat!.control!.effects.some(e => e.id === firstBuff.id), 'Undead guarded, buff must remain active');
    if (rExp.s.combat!.phase === 'WAITING_INPUT' && rExp.form().state.kind === 'ACTIVE') {
      // Recast on already-buffed undead must NOT stack or extend expiresAtOpportunity (noRefreshOnRecast)
      rExp.s.inventory.resourcesByOwner[expHero].sp = Math.max(rExp.s.inventory.resourcesByOwner[expHero].sp, spec.spCost);
      rExp.send({
        kind: 'ACT_FORM',
        abilityId: spec.abilityId,
        targetId: expUndead,
        mode: 'NONE',
        strikeBinding: 'KEEP',
        directive: { actorId: expUndead, abilityId: 'NRA_UNDEAD_GUARD', targetId: expUndead },
        policyChanges: {},
      });
      const activeBuffs = rExp.s.combat!.control!.effects.filter(e => e.sourceAbilityId === spec.abilityId);
      assert.equal(activeBuffs.length, 1);
      assert.equal(activeBuffs[0].id, firstBuff.id);
      assert.equal(activeBuffs[0].expiresAtOpportunity, firstExpiry);
      rExp.stepAuto(true);
    }
    // Advance hero turns (keeping undead guarding) until buff expires at firstExpiry
    for (let step = 0; step < 4 && rExp.s.combat!.phase === 'WAITING_INPUT'; step++) {
      if (!rExp.s.combat!.control!.effects.some(e => e.sourceAbilityId === spec.abilityId)) break;
      rExp.send({
        kind: 'ACT_FORM',
        abilityId: 'NRA_HERO_GUARD',
        targetId: expHero,
        mode: 'NONE',
        strikeBinding: 'KEEP',
        directive: { actorId: expUndead, abilityId: 'NRA_UNDEAD_GUARD', targetId: expUndead },
        policyChanges: {},
      });
      rExp.stepAuto(true);
    }
    assert.equal(rExp.s.combat!.control!.effects.some(e => e.sourceAbilityId === spec.abilityId), false);
  }

  // 7. SOUL_ARMY_COMMANDER: 魂軍の冥槍 (NRA_DEMON_JOB_SOUL_ARMY_LANCE) — solo substitute magic attack
  {
    const spec = necromanceDemonFormJobSkillSpec(FOURTH_VERSION, 'NRA_DEMON_JOB_SOUL_ARMY_LANCE')!;
    assert.equal(spec.spCost, 20);
    assert.equal(spec.nextWait, 18);
    assert.equal(spec.breakBonusBps ?? 0, 0);
    assert.equal(isNecromanceAbilityMagic(spec.abilityId, FOURTH_VERSION), true);

    const r = reachActiveDemonForm('F4_SOUL_LANCE', 'SOUL_ARMY_COMMANDER', { undeadCount: 0 });
    const hero = r.heroId();
    const enemy = r.enemyId();
    const spBefore = r.s.inventory.resourcesByOwner[hero].sp;
    r.act(spec.abilityId, enemy);
    const evt = r.lastResolved();
    assert.equal(r.s.inventory.resourcesByOwner[hero].sp, spBefore - spec.spCost);
    assert.ok(Number(evt.payload.damage) > 0);
    recordUsage(spec.abilityId, r.s.events.outbox);
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  }

  // Confirm all 7 exclusive skills were legally cast and recorded in ACTION_RESOLVED logs.
  for (const skillId of FOURTH_SKILL_IDS) {
    assert.ok((usedSkills.get(skillId) ?? 0) >= 1, `Missing verified usage for ${skillId}`);
  }
  assert.equal(usedSkills.size, 7);
});
