import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_ANTI_PASSIVE_VERSION,
  NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION,
  NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_ANTI_PASSIVE_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION,
  NecromanceExecutionRules,
  hasNecromanceAntiPassive,
  necromanceBattleCues,
  necromanceBossAntiPassiveRules,
  necromanceBossEscalationEffects,
  necromanceBossEscalationNextThreshold,
  necromanceBossEscalationStage,
  necromanceBossEscalationWindup,
  necromanceGuardFatigueCapBps,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  openingEncounterCombatRules,
} from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';

function createRunner(rulesetVersion: string, worldId: string, seed = 42) {
  let s = createNecromanceGame({ worldId, seed, rulesetVersion });
  let seq = 0;
  const send = (operation: Operation) => {
    seq++;
    const res = applyNecromanceCommand(s, {
      producerId: 'anti_passive_test',
      actionSeq: seq,
      commandId: `${worldId}_${seq}`,
      expectedRevision: s.revision,
      operation,
    });
    s = res.save;
    return res;
  };
  return {
    get s() { return s; },
    set s(v: NecromanceSave) { s = v; },
    send,
  };
}

function clearCollapsedRoadAndReturn(rulesetVersion: string, worldId: string, seed = 42) {
  const r = createRunner(rulesetVersion, worldId, seed);
  const winCombat = () => {
    if (!r.s.combat) return;
    let guard = 0;
    while (r.s.combat && r.s.combat.phase !== 'SETTLED' && ++guard < 250) {
      if (r.s.combat.phase === 'AUTO_PENDING') {
        r.send({ kind: 'ADVANCE' });
      } else {
        const enemy = r.s.combat.participants.find(p => p.role === 'ENEMY')!;
        const heroId = r.s.identity.protagonistId;
        const heroSp = r.s.inventory.resourcesByOwner[heroId].sp;
        const loadout = r.s.progression.training?.loadout;
        const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
        const useBreak = equipped.includes('NRA_HERO_BREAK') && heroSp >= 15;
        r.send({ kind: 'ACT', abilityId: useBreak ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK', targetId: enemy.id });
      }
    }
    assert.equal(r.s.combat?.outcome, 'VICTORY', 'expected combat victory');
    while (r.s.ownership.opportunities.some(o => o.choice === null)) {
      const opp = r.s.ownership.opportunities.find(o => o.choice === null)!;
      r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: r.s.ownership.ownedIds.length === 0 ? 'ACQUIRE' : 'MATERIAL' });
    }
  };
  // Sortie 1: wagon clue
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  if (r.s.ownership.ownedIds.length > 0 && r.s.ownership.deployedIds.length === 0) {
    r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  }
  // Sortie 2: barracks clue
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  // Sorties 3-5: canal clue + XP for guardian gate
  for (let i = 0; i < 3; i++) {
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
    winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }
  // Sortie 6: defeat guardian boss and return
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  return r;
}

test('pure formula helpers for Plan A guard fatigue and Plan B boss escalation', () => {
  assert.equal(necromanceGuardFatigueCapBps('HEAVY', 0), 5000);
  assert.equal(necromanceGuardFatigueCapBps('HEAVY', 1), 4000);
  assert.equal(necromanceGuardFatigueCapBps('HEAVY', 2), 3000);
  assert.equal(necromanceGuardFatigueCapBps('HEAVY', 3), 2000);
  assert.equal(necromanceGuardFatigueCapBps('HEAVY', 99), 2000);

  assert.equal(necromanceGuardFatigueCapBps('PHYSICAL', 0), 7000);
  assert.equal(necromanceGuardFatigueCapBps('PHYSICAL', 1), 6000);
  assert.equal(necromanceGuardFatigueCapBps('PHYSICAL', 2), 5000);
  assert.equal(necromanceGuardFatigueCapBps('PHYSICAL', 3), 4000);
  assert.equal(necromanceGuardFatigueCapBps('PHYSICAL', 99), 4000);

  for (let count = 0; count < 5; count++) {
    assert.equal(necromanceBossEscalationStage(count), 0, `telegraphCount=${count}`);
  }
  assert.equal(necromanceBossEscalationStage(5), 1);
  assert.equal(necromanceBossEscalationStage(6), 1);
  assert.equal(necromanceBossEscalationStage(7), 2);
  assert.equal(necromanceBossEscalationStage(8), 2);
  assert.equal(necromanceBossEscalationStage(9), 3);
  assert.equal(necromanceBossEscalationStage(20), 3);

  assert.equal(necromanceBossEscalationNextThreshold(0), 5);
  assert.equal(necromanceBossEscalationNextThreshold(1), 7);
  assert.equal(necromanceBossEscalationNextThreshold(2), 9);
  assert.equal(necromanceBossEscalationNextThreshold(3), null);

  assert.deepEqual(necromanceBossEscalationEffects(0), { stage: 0, attackMultBps: 10000, windupReductionCounts: 0, uncrushable: false });
  assert.deepEqual(necromanceBossEscalationEffects(1), { stage: 1, attackMultBps: 11500, windupReductionCounts: 6, uncrushable: false });
  assert.deepEqual(necromanceBossEscalationEffects(2), { stage: 2, attackMultBps: 13000, windupReductionCounts: 12, uncrushable: false });
  assert.deepEqual(necromanceBossEscalationEffects(3), { stage: 3, attackMultBps: 14500, windupReductionCounts: 18, uncrushable: true });

  assert.equal(necromanceBossEscalationWindup(36, 0), 36);
  assert.equal(necromanceBossEscalationWindup(36, 1), 30);
  assert.equal(necromanceBossEscalationWindup(36, 2), 24);
  assert.equal(necromanceBossEscalationWindup(36, 3), 18);
  assert.equal(necromanceBossEscalationWindup(14, 2), 10);
  assert.equal(necromanceBossEscalationWindup(14, 3), 10);
});

test('old save compatibility: published RTR_QUESTS_FULL digests and rules stay frozen, and base upgrades succeed on all 3 lineages', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_OPENING_ANTI_PASSIVE_VERSION);
  assert.equal(hasNecromanceAntiPassive(NECROMANCE_OPENING_ANTI_PASSIVE_VERSION), true);
  assert.equal(hasNecromanceAntiPassive(NECROMANCE_CAMPAIGN_ANTI_PASSIVE_VERSION), true);
  assert.equal(hasNecromanceAntiPassive(NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION), true);
  assert.equal(hasNecromanceAntiPassive(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION), false);
  assert.equal(hasNecromanceAntiPassive(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION), false);
  assert.equal(hasNecromanceAntiPassive(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION), false);

  // Pinned digests for published RTR_QUESTS_FULL must remain bit-identical.
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION).rulesDigest,
    '1b39760efb9188a9f01b8d6e6dc65cf00cb70e76e6bef75d3e22800f5a2d3be6',
  );
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION).rulesDigest,
    'e53d6d925f5e5f96f6e44a2bb5d62b418b4e8671b100db59807435131c8b2855',
  );
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION).rulesDigest,
    '3c4d281c0760f96dfc4b43f08edd95e2da926ca35e4008f0426a706777ede577',
  );

  for (const version of [
    NECROMANCE_OPENING_ANTI_PASSIVE_VERSION,
    NECROMANCE_CAMPAIGN_ANTI_PASSIVE_VERSION,
    NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION,
  ] as const) {
    const caps = NECROMANCE_EXECUTION_REGISTRY[version] as readonly string[];
    assert.ok(caps.includes('BOSS_ANTI_PASSIVE'), `${version} includes BOSS_ANTI_PASSIVE`);
  }

  // Upgrade at base: OPENING lineage
  const rOpen = createRunner(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'UPG_AP_OPEN');
  rOpen.send({ kind: 'OPENING_BEGIN' });
  rOpen.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_ANTI_PASSIVE_VERSION });
  assert.equal(rOpen.s.rules.rulesetVersion, NECROMANCE_OPENING_ANTI_PASSIVE_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rOpen.s)), rOpen.s);

  // Upgrade at base: CAMPAIGN and EQUIPMENT lineages
  const rCamp = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'UPG_AP_CAMP');
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION);
  rCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_ANTI_PASSIVE_VERSION });
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_ANTI_PASSIVE_VERSION);
  rCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION });
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rCamp.s)), rCamp.s);

  const rEquip = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'UPG_AP_EQUIP');
  rEquip.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION });
  rEquip.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION });
  assert.equal(rEquip.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rEquip.s)), rEquip.s);
});

test('Plan C: actionPattern mixes untelegraphed attacks 1-in-3 for bosses on ANTI_PASSIVE while keeping RTR_QUESTS_FULL untouched', () => {
  const legacySave = createNecromanceGame({ worldId: 'PLANC_OLD', seed: 42, rulesetVersion: NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION });
  const newSave = createNecromanceGame({ worldId: 'PLANC_NEW', seed: 42, rulesetVersion: NECROMANCE_OPENING_ANTI_PASSIVE_VERSION });

  assert.equal(openingEncounterCombatRules(legacySave, 'NBO_ENCOUNTER_SLUICE_BOSS')?.actionPattern, undefined);
  assert.equal(openingEncounterCombatRules(legacySave, 'ENC_RTR01_BOSS')?.actionPattern, undefined);
  assert.deepEqual(openingEncounterCombatRules(newSave, 'NBO_ENCOUNTER_SLUICE_BOSS')?.actionPattern, necromanceBossAntiPassiveRules.defaultBossActionPattern);
  assert.deepEqual(openingEncounterCombatRules(newSave, 'ENC_RTR01_BOSS')?.actionPattern, necromanceBossAntiPassiveRules.defaultBossActionPattern);
  // Bosses with enemyGuard keep their existing guard-attack-heavy cycle untouched.
  assert.ok(openingEncounterCombatRules(newSave, 'ENC_EXECUTION_HALL_BOSS')?.enemyGuard);
  assert.equal(openingEncounterCombatRules(newSave, 'ENC_EXECUTION_HALL_BOSS')?.actionPattern, undefined);

  // Normal encounter on ANTI_PASSIVE must NOT initialize guardFatigue or bossEscalation.
  const rNormal = createRunner(NECROMANCE_OPENING_ANTI_PASSIVE_VERSION, 'PLANC_NORMAL');
  rNormal.send({ kind: 'OPENING_BEGIN' });
  rNormal.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  rNormal.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(rNormal.s.combat!.control!.guardFatigue, undefined);
  assert.equal(rNormal.s.combat!.control!.bossEscalation, undefined);
  assert.equal(rNormal.s.combat!.control!.enemyActionStep, undefined);

  // Legacy RTR_QUESTS_FULL boss battle does NOT activate guardFatigue, bossEscalation, or mixed normal attacks.
  const rLegacyBoss = createRunner(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'PLANC_LEGACY_BOSS');
  rLegacyBoss.send({ kind: 'OPENING_BEGIN' });
  rLegacyBoss.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  rLegacyBoss.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  rLegacyBoss.s.combat!.definition.rank = 'ELITE';
  assert.equal(rLegacyBoss.s.combat!.control!.guardFatigue, undefined);
  assert.equal(rLegacyBoss.s.combat!.control!.bossEscalation, undefined);

  // ANTI_PASSIVE boss battle follows HEAVY -> HEAVY -> ATTACK -> HEAVY -> HEAVY -> ATTACK (exact 1-in-3).
  const rBoss = createRunner(NECROMANCE_OPENING_ANTI_PASSIVE_VERSION, 'PLANC_NEW_BOSS', 101);
  rBoss.send({ kind: 'OPENING_BEGIN' });
  rBoss.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  rBoss.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  rBoss.s.combat!.definition.rank = 'ELITE';
  const heroId = rBoss.s.identity.protagonistId;
  const enemy = rBoss.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  rBoss.s.combat!.control!.guardFatigue = { [heroId]: { stage: 0, lastGuardCount: 0, recoveryHits: 0 } };
  rBoss.s.combat!.control!.bossEscalation = { telegraphCount: 0, stage: 0 };
  rBoss.s.combat!.control!.enemyActionStep = 0;
  rBoss.s.inventory.resourcesByOwner[heroId] = { hp: 50000, sp: 500 };
  rBoss.s.inventory.resourcesByOwner[enemy.id] = { hp: 50000, sp: 500 };
  // Give hero slow speed / high enemy speed so hero never weakens intents with 3 hits during this sequence check
  enemy.stats.agi = 40;
  rBoss.s.combat!.participants.find(p => p.id === heroId)!.stats.agi = 5;

  const enemyDecisions: string[] = [];
  for (let i = 0; i < 60 && enemyDecisions.length < 6; i++) {
    const prevSeq = rBoss.s.events.nextSeq;
    if (rBoss.s.combat!.phase === 'AUTO_PENDING') {
      rBoss.send({ kind: 'ADVANCE' });
    } else {
      rBoss.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    }
    const added = rBoss.s.events.outbox.filter(e => e.seq >= prevSeq);
    for (const ev of added) {
      if (ev.kind === 'ENEMY_PREPARED') enemyDecisions.push('HEAVY');
      if (ev.kind === 'ACTION_RESOLVED' && ev.payload.abilityId === 'ENEMY_ATTACK' && !ev.payload.weakenedFrom) {
        enemyDecisions.push('ATTACK');
      }
    }
  }
  assert.deepEqual(enemyDecisions, ['HEAVY', 'HEAVY', 'ATTACK', 'HEAVY', 'HEAVY', 'ATTACK']);
});

test('Plan A guard fatigue: caps step down 50%->40%->30%->20% (floor), and recover via unguarded attacks or unguarded time', () => {
  const r = createRunner(NECROMANCE_OPENING_ANTI_PASSIVE_VERSION, 'PLANA_FATIGUE', 77);
  r.send({ kind: 'OPENING_BEGIN' });
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  const b = r.s.combat!;
  const ctrl = b.control!;
  b.definition.rank = 'ELITE';
  const heroId = r.s.identity.protagonistId;
  const hero = b.participants.find(p => p.id === heroId)!;
  const enemy = b.participants.find(p => p.role === 'ENEMY')!;
  ctrl.guardFatigue = { [heroId]: { stage: 0, lastGuardCount: 0, recoveryHits: 0 } };
  ctrl.bossEscalation = { telegraphCount: 0, stage: 0 };
  ctrl.enemyActionStep = 0;
  r.s.inventory.resourcesByOwner[heroId] = { hp: 50000, sp: 500 };
  r.s.inventory.resourcesByOwner[enemy.id] = { hp: 50000, sp: 500 };
  enemy.stats.atk = 500;
  enemy.stats.agi = 40;
  hero.stats.agi = 5;

  // Step through 4 telegraphed HEAVY hits with a huge GUARD pool on hero to observe exact cap ratios
  const observedCaps: number[] = [];
  for (let hitIdx = 0; hitIdx < 4; hitIdx++) {
    // Advance until enemy prepares a telegraph
    let safety = 0;
    while (!r.s.combat!.control!.enemyIntent && ++safety < 30) {
      if (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
      else r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    }
    assert.ok(r.s.combat!.control!.enemyIntent, `telegraph ${hitIdx + 1} prepared`);
    // Ensure a huge guard pool covers this hit
    r.s.combat!.control!.effects = [{
      id: `test_guard_${hitIdx}`,
      kind: 'GUARD',
      targetId: heroId,
      ownerId: heroId,
      sourceActionId: `cmd_guard_${hitIdx}`,
      sourceAbilityId: 'NRA_HERO_GUARD',
      power: 99999,
      expiresAtOpportunity: r.s.combat!.participants.find(p => p.id === heroId)!.opportunitySeq + 10,
      scope: 'SKILL_DEADLINE',
    }];
    // Advance until telegraph resolves
    const beforePrevented = r.s.combat!.control!.metrics.prevented;
    const beforeHp = r.s.inventory.resourcesByOwner[heroId].hp;
    let resolveGuard = 0;
    while (r.s.combat!.control!.enemyIntent && ++resolveGuard < 30) {
      if (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
      else r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    }
    const prevented = r.s.combat!.control!.metrics.prevented - beforePrevented;
    const damageTaken = beforeHp - r.s.inventory.resourcesByOwner[heroId].hp;
    const rawTotal = prevented + damageTaken;
    const ratioPct = Math.round(prevented * 100 / rawTotal);
    observedCaps.push(ratioPct);
  }
  assert.deepEqual(observedCaps, [50, 40, 30, 20]);
  assert.equal(r.s.combat!.control!.guardFatigue![heroId].stage, 3, 'stage floors at maxStage 3');

  // Verify GUARD_FATIGUE_CHANGED events were emitted and project to cues
  const fatigueEvents = r.s.events.outbox.filter(e => e.kind === 'GUARD_FATIGUE_CHANGED');
  assert.equal(fatigueEvents.length, 3, 'stages 0->1, 1->2, 2->3');
  assert.equal(necromanceBattleCues(fatigueEvents, heroId).every(c => c.kind === 'status' && c.detail?.startsWith('GUARD_FATIGUE:')), true);

  // Recovery path 1: landing 3 unguarded attacks recovers 1 stage (3 -> 2)
  r.s.combat!.control!.effects = [];
  r.s.combat!.participants.find(p => p.id === heroId)!.stats.agi = 60;
  r.s.combat!.participants.find(p => p.role === 'ENEMY')!.stats.agi = 5;
  r.s.combat!.control!.guardFatigue![heroId].lastGuardCount = r.s.combat!.count;
  r.s.combat!.control!.guardFatigue![heroId].recoveryHits = 0;
  let hitsLanded = 0;
  for (let i = 0; i < 20 && hitsLanded < 3; i++) {
    if (r.s.combat!.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
      hitsLanded++;
    }
  }
  assert.equal(hitsLanded, 3);
  assert.equal(r.s.combat!.control!.guardFatigue![heroId].stage, 2, '3 unguarded attacks recover 1 stage');

  // Recovery path 2: spending >= recoverCountsWithoutGuard (72) CTB counts without guard recovers 1 stage (2 -> 1)
  r.s.combat!.control!.effects = [];
  r.s.combat!.control!.guardFatigue![heroId].recoveryHits = 0;
  r.s.combat!.control!.guardFatigue![heroId].lastGuardCount = r.s.combat!.count;
  const curHero = r.s.combat!.participants.find(p => p.id === heroId)!;
  const curEnemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  curHero.stats.agi = 2;
  curEnemy.stats.agi = 2;
  curEnemy.nextAt = r.s.combat!.count + necromanceBossAntiPassiveRules.guardFatigue.recoverCountsWithoutGuard + 10;
  // Trigger next turn advance cleanly
  if (r.s.combat!.phase === 'WAITING_INPUT') {
    r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
  }
  let waitGuard = 0;
  while (r.s.combat!.control!.guardFatigue![heroId].stage === 2 && ++waitGuard < 20) {
    if (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
    else r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
  }
  assert.equal(r.s.combat!.control!.guardFatigue![heroId].stage, 1, 'unguarded CTB time recovers 1 stage');
});

test('Plan B boss escalation: inactive before 5 telegraphs, scales ATK & shortens windup, uncrushable at stage 3', () => {
  const r = createRunner(NECROMANCE_OPENING_ANTI_PASSIVE_VERSION, 'PLANB_ESCALATION', 55);
  r.send({ kind: 'OPENING_BEGIN' });
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  const b = r.s.combat!;
  const ctrl = b.control!;
  b.definition.rank = 'ELITE';
  const heroId = r.s.identity.protagonistId;
  const hero = b.participants.find(p => p.id === heroId)!;
  const enemy = b.participants.find(p => p.role === 'ENEMY')!;
  ctrl.guardFatigue = { [heroId]: { stage: 0, lastGuardCount: 0, recoveryHits: 0 } };
  ctrl.bossEscalation = { telegraphCount: 0, stage: 0 };
  ctrl.enemyActionStep = 0;
  r.s.inventory.resourcesByOwner[heroId] = { hp: 200000, sp: 500 };
  r.s.inventory.resourcesByOwner[enemy.id] = { hp: 200000, sp: 500 };
  enemy.stats.atk = 400;
  enemy.stats.agi = 50;
  hero.stats.agi = 5;

  const windupsByStage = new Map<number, number>();
  const heavyDamagesByStage = new Map<number, number>();

  for (let i = 0; i < 200 && r.s.combat!.control!.bossEscalation!.stage < 3; i++) {
    const stageBefore = r.s.combat!.control!.bossEscalation!.stage;
    const prevSeq = r.s.events.nextSeq;
    if (r.s.combat!.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    }
    const added = r.s.events.outbox.filter(e => e.seq >= prevSeq);
    for (const ev of added) {
      if (ev.kind === 'ENEMY_PREPARED') {
        const windup = (ev.payload.resolveAt as number) - (ev.encounterCount ?? 0);
        if (!windupsByStage.has(stageBefore)) windupsByStage.set(stageBefore, windup);
      }
      if (ev.kind === 'ACTION_RESOLVED' && ev.payload.abilityId === 'HEAVY') {
        if (!heavyDamagesByStage.has(stageBefore)) heavyDamagesByStage.set(stageBefore, ev.payload.damage as number);
      }
    }
  }

  assert.equal(r.s.combat!.control!.bossEscalation!.stage, 3);
  assert.equal(r.s.combat!.control!.bossEscalation!.telegraphCount, 9);
  assert.equal(windupsByStage.get(0), 36);
  assert.equal(windupsByStage.get(1), 30);
  assert.equal(windupsByStage.get(2), 24);
  assert.ok((heavyDamagesByStage.get(1) ?? 0) > (heavyDamagesByStage.get(0) ?? 0), 'stage 1 damage > stage 0 damage');
  assert.ok((heavyDamagesByStage.get(2) ?? 0) > (heavyDamagesByStage.get(1) ?? 0), 'stage 2 damage > stage 1 damage');

  // Verify stage 3 windup is 18 and telegraph is UNCRUSHABLE even with intentCrushes === 0!
  r.s.combat!.control!.intentCrushes = 0;
  r.s.combat!.control!.interruptImmuneUntil = 0;
  r.s.combat!.participants.find(p => p.id === heroId)!.stats.agi = 40;
  r.s.combat!.participants.find(p => p.role === 'ENEMY')!.stats.agi = 20;
  let stage3Windup: number | null = null;
  for (let i = 0; i < 40 && !r.s.combat!.control!.enemyIntent; i++) {
    const prevSeq = r.s.events.nextSeq;
    if (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
    else r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    for (const ev of r.s.events.outbox.filter(e => e.seq >= prevSeq)) {
      if (ev.kind === 'ENEMY_PREPARED') stage3Windup = (ev.payload.resolveAt as number) - (ev.encounterCount ?? 0);
    }
  }
  assert.equal(stage3Windup, 18, 'stage 3 windup shortened by 18c');
  // Advance to hero turn while intent is active
  for (let i = 0; i < 10 && r.s.combat!.phase !== 'WAITING_INPUT'; i++) {
    r.send({ kind: 'ADVANCE' });
  }
  assert.equal(r.s.combat!.phase, 'WAITING_INPUT');
  assert.ok(r.s.combat!.control!.enemyIntent);
  const beforeResolveAt = r.s.combat!.control!.enemyIntent!.resolveAt;
  r.send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: enemy.id });
  assert.notEqual(r.s.combat!.control!.enemyIntent, null, 'stage 3 escalation prevents crushing intent even when intentCrushes === 0');
  assert.equal(r.s.combat!.control!.intentCrushes, 0, 'intentCrushes stays 0');
  assert.ok(r.s.combat!.control!.enemyIntent!.resolveAt > beforeResolveAt, 'bind still delays intent');

  // Verify crushing a telegraph at stage 0 ALSO increments bossEscalation.telegraphCount
  const rCrush = createRunner(NECROMANCE_OPENING_ANTI_PASSIVE_VERSION, 'PLANB_CRUSH_COUNT', 66);
  rCrush.send({ kind: 'OPENING_BEGIN' });
  rCrush.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  rCrush.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  rCrush.s.combat!.definition.rank = 'ELITE';
  const crushHeroId = rCrush.s.identity.protagonistId;
  const crushEnemy = rCrush.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  rCrush.s.combat!.control!.guardFatigue = { [crushHeroId]: { stage: 0, lastGuardCount: 0, recoveryHits: 0 } };
  rCrush.s.combat!.control!.bossEscalation = { telegraphCount: 0, stage: 0 };
  rCrush.s.combat!.control!.enemyActionStep = 0;
  rCrush.s.inventory.resourcesByOwner[crushHeroId] = { hp: 50000, sp: 500 };
  rCrush.s.inventory.resourcesByOwner[crushEnemy.id] = { hp: 50000, sp: 500 };
  for (let i = 0; i < 30 && !(rCrush.s.combat!.control!.enemyIntent && rCrush.s.combat!.phase === 'WAITING_INPUT'); i++) {
    if (rCrush.s.combat!.phase === 'AUTO_PENDING') rCrush.send({ kind: 'ADVANCE' });
    else rCrush.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: crushEnemy.id });
  }
  assert.ok(rCrush.s.combat!.control!.enemyIntent);
  assert.equal(rCrush.s.combat!.control!.bossEscalation!.telegraphCount, 0);
  rCrush.send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: crushEnemy.id });
  assert.equal(rCrush.s.combat!.control!.enemyIntent, null);
  assert.equal(rCrush.s.combat!.control!.bossEscalation!.telegraphCount, 1, 'crushing a telegraph advances escalation count');

  // Verify BOSS_ESCALATION_CHANGED events project into cues cleanly
  const escEvents = r.s.events.outbox.filter(e => e.kind === 'BOSS_ESCALATION_CHANGED');
  assert.deepEqual(escEvents.map(e => e.payload.stage), [1, 2, 3]);
  assert.deepEqual(
    necromanceBattleCues(escEvents, heroId).map(c => c.detail),
    ['BOSS_ESCALATION:1', 'BOSS_ESCALATION:2', 'BOSS_ESCALATION:3'],
  );
});

test('full deterministic replay (decodeNecromanceSave) succeeds across real boss encounter on ANTI_PASSIVE', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_ANTI_PASSIVE_VERSION, 'REPLAY_AP_BOSS', 42);
  // Confirm Guardian battle executed with anti-passive control initialized
  assert.ok(r.s.story?.results.NBO_GUARDIAN);
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_ANTI_PASSIVE_VERSION);
  const encoded = encodeNecromanceSave(r.s);
  const decoded = decodeNecromanceSave(encoded);
  assert.deepEqual(decoded, r.s);
});
