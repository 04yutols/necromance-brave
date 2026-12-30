import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_BREAK_WEAK_POINT_VERSION,
  NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
  NecromanceExecutionRules,
  breakWeakPointForVersion,
  hasNecromanceBreakWeakPoint,
  necromanceApplyBreakWeakPointDamage,
  necromanceBreakWeakPointRules,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  necromanceBreakWeakPointState,
  previewNecromanceTacticalAction,
} from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';

function createRunner(rulesetVersion: string, worldId: string, seed = 42) {
  let s = createNecromanceGame({ worldId, seed, rulesetVersion });
  let seq = 0;
  const send = (operation: Operation) => {
    seq++;
    const res = applyNecromanceCommand(s, {
      producerId: 'break_wp_test',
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

function advanceUntil(r: ReturnType<typeof createRunner>, predicate: (s: NecromanceSave) => boolean, limit = 100) {
  let guard = 0;
  while (r.s.combat && r.s.combat.phase !== 'SETTLED' && !predicate(r.s) && ++guard < limit) {
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const enemy = r.s.combat.participants.find(p => p.role === 'ENEMY')!;
      r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    }
  }
}

function clearCollapsedRoadAndEnterGuardian(rulesetVersion: string, equipmentVersion: string, worldId: string, seed = 42) {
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
    assert.equal(r.s.combat?.outcome, 'VICTORY');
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
    for (const id of r.s.ownership.ownedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) {
        r.send({ kind: 'RECONSTRUCT', individualId: id });
      }
    }
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
    winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }
  // Sortie 6: clear guardian once to enter campaign, upgrade to equipment version
  for (const id of r.s.ownership.ownedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) {
      r.send({ kind: 'RECONSTRUCT', individualId: id });
    }
  }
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

  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: equipmentVersion });
  r.send({ kind: 'PREPARE', deployedIds: [], core: r.s.progression.core });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND'] }, policies: {} });

  // Re-enter Guardian boss solo so hero controls every ally action deterministically
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  return r;
}

test('break weak-point starts at supply 1.55.0 and remains active in latest', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.115.0');
  assert.equal(hasNecromanceBreakWeakPoint(NECROMANCE_LATEST_EXECUTION_VERSION), true);
  assert.equal(NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION, 'NB-SUPPLY-CONTACT-1.55.0');
  assert.equal(NECROMANCE_CAMPAIGN_BREAK_WEAK_POINT_VERSION, 'NB-CAMPAIGN-ENTRY-1.59.0');
  assert.equal(NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION, 'NB-EQUIPMENT-1.48.0');

  // Published Depth 2 versions must NOT activate break weak-point
  for (const legacy of ['NB-SUPPLY-CONTACT-1.54.0', 'NB-CAMPAIGN-ENTRY-1.58.0', 'NB-EQUIPMENT-1.47.0']) {
    assert.equal(hasNecromanceBreakWeakPoint(legacy), false);
    assert.equal(breakWeakPointForVersion(legacy), undefined);
    assert.equal(NECROMANCE_EXECUTION_REGISTRY[legacy].includes('BOSS_BREAK_WEAK_POINT'), false);
  }

  // Depth 3+ staged edition activates break weak-point across all three families
  for (const next of [
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    NECROMANCE_CAMPAIGN_BREAK_WEAK_POINT_VERSION,
    NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION,
  ]) {
    assert.equal(hasNecromanceBreakWeakPoint(next), true);
    assert.deepEqual(breakWeakPointForVersion(next), {
      damageBonusBps: necromanceBreakWeakPointRules.defaultDamageBonusBps,
    });
    assert.equal(NECROMANCE_EXECUTION_REGISTRY[next].includes('BOSS_BREAK_WEAK_POINT'), true);
  }

  assert.notEqual(
    NecromanceExecutionRules.binding('NB-SUPPLY-CONTACT-1.54.0').rulesDigest,
    NecromanceExecutionRules.binding('NB-SUPPLY-CONTACT-1.55.0').rulesDigest,
  );
  assert.equal(necromanceApplyBreakWeakPointDamage(100, 5000), 150);
  assert.equal(necromanceApplyBreakWeakPointDamage(100, 0), 100);

  // Upgrade chain 1.54.0 -> 1.55.0 round-trips cleanly through save codec
  const r = createRunner('NB-SUPPLY-CONTACT-1.54.0', 'BWP_UPGRADE_CHAIN', 7);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('stopping a boss telegraph opens weak point strictly for the next ally action, then closes', () => {
  const r = clearCollapsedRoadAndEnterGuardian(
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION,
    'BWP_NEXT_ACTION_ONLY',
    42,
  );
  const heroId = r.s.identity.protagonistId;
  const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;

  // Give boss high HP so break threshold is clean and battle does not end early
  enemy.stats.maxHp = 4000;
  if (enemy.stats18) enemy.stats18.maxHp = 4000;
  r.s.inventory.resourcesByOwner[enemy.id].hp = 4000;
  hero.stats.maxHp = 4000;
  if (hero.stats18) hero.stats18.maxHp = 4000;
  r.s.inventory.resourcesByOwner[heroId].hp = 4000;
  r.s.inventory.resourcesByOwner[heroId].sp = hero.stats.maxSp;

  advanceUntil(r, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');
  assert.equal(necromanceBreakWeakPointState(r.s), undefined, 'weak point must not be open before break');

  // Position break gauge 1 point away from threshold so the next hero hit breaks the telegraph
  const intent = r.s.combat!.control!.enemyIntent!;
  const currentEnemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  intent.breakGauge = intent.breakThreshold! - 1;
  intent.resolveAt = r.s.combat!.count + 80;
  currentEnemy.nextAt = intent.resolveAt;

  const seqBeforeBreak = r.s.events.nextSeq;
  const breakAction = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} } as const;
  const breakPreview = previewNecromanceTacticalAction(r.s, breakAction)!;
  assert.equal(breakPreview.interrupted, true);
  assert.equal(breakPreview.weakPointOpen, true);

  r.send(breakAction);
  const brokenEvent = r.s.events.outbox.find(e => e.seq >= seqBeforeBreak && e.kind === 'BOSS_INTENT_BROKEN');
  assert.ok(brokenEvent, 'BOSS_INTENT_BROKEN must fire');
  assert.equal(brokenEvent!.payload.weakPointDamageBonusBps, necromanceBreakWeakPointRules.defaultDamageBonusBps);
  assert.equal(r.s.combat!.control!.metrics.weakPointTriggers, undefined, 'breaking hit itself must not consume weak point');

  const opened = necromanceBreakWeakPointState(r.s);
  assert.ok(opened, 'weak point must open immediately after break');
  assert.equal(opened!.targetId, enemy.id);
  assert.equal(opened!.damageBonusBps, necromanceBreakWeakPointRules.defaultDamageBonusBps);

  // Advance to the very next hero turn (before enemy resolves)
  advanceUntil(r, s => s.combat?.phase === 'WAITING_INPUT');
  assert.ok(necromanceBreakWeakPointState(r.s), 'weak point remains open for next ally turn');

  // Isolate exact weak-point damage boost vs identical state & RNG without weak point
  const withWp = structuredClone(r.s);
  const withoutWp = structuredClone(r.s);
  withoutWp.combat!.control!.breakWeakPoint = null;
  const runHit = (state: NecromanceSave) => applyNecromanceCommand(state, {
    producerId: 'wp_iso',
    actionSeq: 1,
    commandId: 'WP_ISO_HIT',
    expectedRevision: state.revision,
    operation: { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_BREAK', targetId: enemy.id, directive: null, policyChanges: {} },
  }).save;

  const afterWithWp = runHit(withWp);
  const afterWithoutWp = runHit(withoutWp);
  const boostedDamage = afterWithWp.combat!.control!.metrics.heroDamage - withWp.combat!.control!.metrics.heroDamage;
  const normalDamage = afterWithoutWp.combat!.control!.metrics.heroDamage - withoutWp.combat!.control!.metrics.heroDamage;
  assert.equal(
    boostedDamage,
    necromanceApplyBreakWeakPointDamage(normalDamage, necromanceBreakWeakPointRules.defaultDamageBonusBps),
    'next ally action must receive exact weak-point damage multiplier',
  );
  assert.equal(necromanceBreakWeakPointState(afterWithWp), undefined, 'weak point must close immediately after next ally action');
  assert.equal(afterWithWp.combat!.control!.metrics.weakPointTriggers, 1);

  const wpEvent = afterWithWp.events.outbox.find(e => e.causeCommandId === 'WP_ISO_HIT' && e.kind === 'ACTION_RESOLVED');
  assert.equal(wpEvent?.payload.weakPointTriggered, true);
  assert.equal(wpEvent?.payload.weakPointBonusBps, necromanceBreakWeakPointRules.defaultDamageBonusBps);

  // Execute a SECOND ally action right after the first: weak point must NOT apply again
  let secondState = afterWithWp;
  let secondSeq = 0;
  const sendSecond = (operation: Operation) => {
    secondSeq++;
    secondState = applyNecromanceCommand(secondState, {
      producerId: 'wp_second',
      actionSeq: secondSeq,
      commandId: `WP_SECOND_${secondSeq}`,
      expectedRevision: secondState.revision,
      operation,
    }).save;
  };
  let guard2 = 0;
  while (secondState.combat && secondState.combat.phase !== 'WAITING_INPUT' && secondState.combat.phase !== 'SETTLED' && ++guard2 < 40) {
    sendSecond({ kind: 'ADVANCE' });
  }
  const seqBeforeSecond = secondState.events.nextSeq;
  sendSecond({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
  const secondEvent = secondState.events.outbox.find(e => e.seq >= seqBeforeSecond && e.kind === 'ACTION_RESOLVED');
  assert.equal(secondEvent?.payload.weakPointTriggered, undefined, 'second ally action must not receive weak-point boost');
  assert.equal(secondState.combat!.control!.metrics.weakPointTriggers, 1, 'weakPointTriggers must stay 1');
});

test('weak point is consumed if the next ally chooses GUARD instead of attacking, and survives boss SKIP turn', () => {
  const r = clearCollapsedRoadAndEnterGuardian(
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION,
    'BWP_GUARD_AND_SKIP',
    43,
  );
  const heroId = r.s.identity.protagonistId;
  const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  enemy.stats.maxHp = 4000;
  if (enemy.stats18) enemy.stats18.maxHp = 4000;
  r.s.inventory.resourcesByOwner[enemy.id].hp = 4000;
  hero.stats.maxHp = 4000;
  if (hero.stats18) hero.stats18.maxHp = 4000;
  r.s.inventory.resourcesByOwner[heroId].hp = 4000;
  r.s.inventory.resourcesByOwner[heroId].sp = hero.stats.maxSp;

  advanceUntil(r, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');
  const intent = r.s.combat!.control!.enemyIntent!;
  const currentEnemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  intent.breakGauge = intent.breakThreshold! - 1;
  // Make the boss's broken SKIP happen immediately before the hero's next turn (late clutch break)
  intent.resolveAt = r.s.combat!.count + 1;
  currentEnemy.nextAt = intent.resolveAt;

  r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
  assert.ok(necromanceBreakWeakPointState(r.s), 'weak point opened on late break');

  // Boss takes its broken SKIP turn first
  assert.equal(r.s.combat!.phase, 'AUTO_PENDING');
  r.send({ kind: 'ADVANCE' });
  assert.equal(r.s.combat!.control!.enemyIntent, null, 'boss skipped broken telegraph');
  assert.ok(necromanceBreakWeakPointState(r.s), 'weak point must survive boss broken SKIP turn');

  // Now hero chooses GUARD on the next ally action -> weak point is consumed without bonus damage
  advanceUntil(r, s => s.combat?.phase === 'WAITING_INPUT');
  r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_GUARD', targetId: heroId, directive: null, policyChanges: {} });
  assert.equal(necromanceBreakWeakPointState(r.s), undefined, 'GUARD consumes the next-ally weak-point window');
  assert.equal(r.s.combat!.control!.metrics.weakPointTriggers, undefined);
});

test('weak point does NOT open if boss telegraph is not stopped, and legacy 1.54.0 keeps old behavior', () => {
  // Part A: 1.55.0 where telegraph lands without being broken
  const rNew = clearCollapsedRoadAndEnterGuardian(
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION,
    'BWP_UNBROKEN',
    44,
  );
  const heroIdNew = rNew.s.identity.protagonistId;
  const heroNew = rNew.s.combat!.participants.find(p => p.id === heroIdNew)!;
  const enemyNew = rNew.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  enemyNew.stats.maxHp = 50000;
  if (enemyNew.stats18) enemyNew.stats18.maxHp = 50000;
  rNew.s.inventory.resourcesByOwner[enemyNew.id].hp = 50000;
  heroNew.stats.maxHp = 5000;
  if (heroNew.stats18) heroNew.stats18.maxHp = 5000;
  rNew.s.inventory.resourcesByOwner[heroIdNew].hp = 5000;
  rNew.s.inventory.resourcesByOwner[heroIdNew].sp = heroNew.stats.maxSp;

  advanceUntil(rNew, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');
  // Guard until the unbroken HEAVY resolves
  let safety = 0;
  while (rNew.s.combat?.control?.enemyIntent && ++safety < 40) {
    if (rNew.s.combat.phase === 'AUTO_PENDING') {
      rNew.send({ kind: 'ADVANCE' });
    } else {
      rNew.s.inventory.resourcesByOwner[heroIdNew].sp = heroNew.stats.maxSp;
      rNew.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_GUARD', targetId: heroIdNew, directive: null, policyChanges: {} });
    }
  }
  assert.equal(rNew.s.combat!.control!.enemyIntent, null);
  assert.equal(necromanceBreakWeakPointState(rNew.s), undefined, 'unbroken telegraph must NOT open weak point');

  // Part B: Legacy 1.54.0 (equipment 1.47.0) breaking a telegraph does NOT open weak point
  const rOld = clearCollapsedRoadAndEnterGuardian(
    'NB-SUPPLY-CONTACT-1.54.0',
    'NB-EQUIPMENT-1.47.0',
    'BWP_LEGACY_154',
    45,
  );
  const heroIdOld = rOld.s.identity.protagonistId;
  const enemyOld = rOld.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  advanceUntil(rOld, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');
  const seqBeforeLegacyBreak = rOld.s.events.nextSeq;
  let breakSafety = 0;
  while (rOld.s.combat?.phase !== 'SETTLED' && !rOld.s.combat?.control?.enemyIntent?.broken && ++breakSafety < 40) {
    if (rOld.s.combat!.phase === 'AUTO_PENDING') {
      rOld.send({ kind: 'ADVANCE' });
    } else {
      const sp = rOld.s.inventory.resourcesByOwner[heroIdOld].sp;
      rOld.send({ kind: 'ACT_TACTICAL', abilityId: sp >= 15 ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK', targetId: enemyOld.id, directive: null, policyChanges: {} });
    }
  }
  const legacyBreakEvent = rOld.s.events.outbox.find(e => e.seq >= seqBeforeLegacyBreak && e.kind === 'BOSS_INTENT_BROKEN');
  assert.ok(legacyBreakEvent, 'legacy 1.54.0 still breaks boss telegraph');
  assert.equal(legacyBreakEvent!.payload.weakPointDamageBonusBps, undefined, 'legacy 1.54.0 emits no weakPointDamageBonusBps');
  assert.equal('breakWeakPoint' in rOld.s.combat!.control!, false, 'legacy 1.54.0 must not add breakWeakPoint key to CombatControl');
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rOld.s)), rOld.s, 'legacy 1.54.0 save replays identically');
});

test('1.55.0 boss encounter with break weak-point hit passes full deterministic save/replay round-trip', () => {
  const r = clearCollapsedRoadAndEnterGuardian(
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    NECROMANCE_EQUIPMENT_BREAK_WEAK_POINT_VERSION,
    'BWP_FULL_REPLAY',
    99,
  );
  const heroId = r.s.identity.protagonistId;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  let safety = 0;
  while (r.s.combat && r.s.combat.phase !== 'SETTLED' && ++safety < 120) {
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const sp = r.s.inventory.resourcesByOwner[heroId].sp;
      r.send({ kind: 'ACT_TACTICAL', abilityId: sp >= 15 ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
    }
  }
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.ok((r.s.combat!.control!.metrics.weakPointTriggers ?? 0) >= 1, 'real boss victory triggered break weak point');
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s, '1.55.0 full replay must match bit-for-bit');
});
