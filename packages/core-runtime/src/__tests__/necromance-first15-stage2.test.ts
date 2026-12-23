import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  hasNecromanceCollapsedRoadGatePassThrough,
  hasNecromanceOpeningIntroPrologue,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  getNecromanceOpeningBoard,
  getNecromanceOpeningRequests,
  isCollapsedRoadGateWolfPassThrough,
  type NecromanceSave,
  type Operation,
} from '../index.js';

function createRunner(rulesetVersion: string, worldId: string, seed = 42) {
  let s = createNecromanceGame({ worldId, seed, rulesetVersion });
  let seq = 0;
  const send = (operation: Operation) => {
    const nextSeq = seq + 1;
    const res = applyNecromanceCommand(s, {
      producerId: 'FIRST15_S2',
      actionSeq: nextSeq,
      commandId: `${worldId}_${nextSeq}`,
      expectedRevision: s.revision,
      operation,
    });
    seq = nextSeq;
    s = res.save;
    return res;
  };
  const winCombat = (bodyChoice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'PASS') => {
    assert.ok(s.combat !== null && s.combat.phase !== 'SETTLED', 'expected active combat');
    let guard = 0;
    while (guard < 250) {
      const combat = s.combat;
      if (!combat || combat.phase === 'SETTLED') break;
      guard++;
      if (combat.phase === 'AUTO_PENDING') {
        send({ kind: 'ADVANCE' });
      } else {
        const enemy = combat.participants.find(p => p.role === 'ENEMY')!;
        const heroId = s.identity.protagonistId;
        const heroSp = s.inventory.resourcesByOwner[heroId].sp;
        const loadout = s.progression.training?.loadout;
        const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
        const useBreak = equipped.includes('NRA_HERO_BREAK') && heroSp >= 15;
        send({ kind: 'ACT', abilityId: useBreak ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK', targetId: enemy.id });
      }
    }
    assert.equal(s.combat?.outcome, 'VICTORY', 'expected combat victory');
    while (s.ownership.opportunities.some(o => o.choice === null)) {
      const opp = s.ownership.opportunities.find(o => o.choice === null)!;
      send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: bodyChoice });
    }
  };
  return {
    get s() { return s; },
    set s(v: NecromanceSave) { s = v; },
    send,
    winCombat,
  };
}

test('Item 5: intro prologue dismissal records optional save flag cleanly and preserves legacy save compatibility', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.76.0');
  assert.equal(hasNecromanceOpeningIntroPrologue(NECROMANCE_LATEST_EXECUTION_VERSION), true);
  assert.equal(hasNecromanceOpeningIntroPrologue('NB-SUPPLY-CONTACT-1.68.0'), false);

  const r = createRunner(NECROMANCE_LATEST_EXECUTION_VERSION, 'FIRST15_PROLOGUE_NEW', 42);
  assert.equal(r.s.progression.introPrologueSeen, undefined);
  const eventsBefore = r.s.events.outbox.length;
  const tickBefore = r.s.world?.tick ?? 0;

  r.send({ kind: 'OPENING_DISMISS_PROLOGUE' });
  assert.equal(r.s.progression.introPrologueSeen, true);
  assert.equal(r.s.events.outbox.length, eventsBefore, 'dismissing prologue emits no gameplay domain events');
  assert.equal(r.s.world?.tick ?? 0, tickBefore, 'dismissing prologue advances 0 world ticks');

  const roundTripped = decodeNecromanceSave(encodeNecromanceSave(r.s));
  assert.deepEqual(roundTripped, r.s);
  assert.equal(roundTripped.progression.introPrologueSeen, true);

  // Legacy 1.68.0 save rejects OPENING_DISMISS_PROLOGUE and replays identically.
  const legacy = createRunner('NB-SUPPLY-CONTACT-1.68.0', 'FIRST15_PROLOGUE_LEGACY', 42);
  assert.throws(() => legacy.send({ kind: 'OPENING_DISMISS_PROLOGUE' }), /CAPABILITY_UNAVAILABLE/);
  assert.equal(legacy.s.progression.introPrologueSeen, undefined);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(legacy.s)), legacy.s);

  // Legacy-started save upgraded at base through 1.69.0 to latest retains initial version 1.68.0 (unknown history -> safe side).
  for (let minor = 69; minor <= 76; minor++) {
    legacy.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: `NB-SUPPLY-CONTACT-1.${minor}.0` });
  }
  assert.equal(legacy.s.rules.rulesetVersion, NECROMANCE_LATEST_EXECUTION_VERSION);
  assert.equal(legacy.s.receipts.initial.rulesetVersion, 'NB-SUPPLY-CONTACT-1.68.0');
  assert.equal(hasNecromanceOpeningIntroPrologue(legacy.s.receipts.initial.rulesetVersion), false);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(legacy.s)), legacy.s);
});

test('Item 6: gate wolf passes through without battle during clue gathering, grants no rewards, and restores revisit battle after clearing Collapsed Road', () => {
  assert.equal(hasNecromanceCollapsedRoadGatePassThrough(NECROMANCE_LATEST_EXECUTION_VERSION), true);
  assert.equal(hasNecromanceCollapsedRoadGatePassThrough('NB-SUPPLY-CONTACT-1.68.0'), false);

  // 1. Legacy 1.68.0 keeps revisit wolf battle before Guardian defeat (no replay drift).
  const legacy = createRunner('NB-SUPPLY-CONTACT-1.68.0', 'FIRST15_WOLF_LEGACY', 42);
  legacy.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  legacy.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  legacy.winCombat('ACQUIRE');
  legacy.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  legacy.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
  legacy.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
  legacy.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  legacy.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  assert.equal(isCollapsedRoadGateWolfPassThrough(legacy.s), false);
  legacy.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(legacy.s.combat?.phase, 'WAITING_INPUT');
  assert.equal(legacy.s.story!.encounters[legacy.s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_WOLF_REVISIT');
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(legacy.s)), legacy.s);

  // 2. Latest: first wolf encounter still triggers normally.
  const r = createRunner(NECROMANCE_LATEST_EXECUTION_VERSION, 'FIRST15_WOLF_LATEST', 42);
  r.send({ kind: 'OPENING_DISMISS_PROLOGUE' });
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  assert.equal(isCollapsedRoadGateWolfPassThrough(r.s), false);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(r.s.combat?.phase, 'WAITING_INPUT');
  assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_FIRST');
  r.winCombat('ACQUIRE');

  // Equip first undead at refuge, collect clue 1 at wagon, return to base.
  const firstUndeadId = r.s.ownership.ownedIds[0];
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'PREPARE_FIRST_UNDEAD', individualId: firstUndeadId });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Checkpoint preserves introPrologueSeen too.
  r.send({ kind: 'CHECKPOINT' });
  assert.equal(r.s.progression.introPrologueSeen, true);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);

  // 3. Sortie 2 (clue gathering, Guardian NOT defeated): wolf passes through with ZERO battle and ZERO rewards.
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  assert.equal(isCollapsedRoadGateWolfPassThrough(r.s), true);
  const previewBeforeStep = getNecromanceOpeningBoard(r.s, undefined, 'wolf')!;
  assert.equal(previewBeforeStep.tiles.find(t => t.id === 'wolf')?.kind, 'QUIET');
  assert.equal(previewBeforeStep.stepPreview?.kind, 'QUIET');
  assert.equal(previewBeforeStep.stepPreview?.enemyName, undefined);
  assert.equal(previewBeforeStep.stepPreview?.requiredBattle, false);

  const snapshotBefore = {
    hero: structuredClone(r.s.progression.hero),
    necromancy: structuredClone(r.s.progression.necromancy),
    undead: structuredClone(r.s.actors.undeadById[firstUndeadId].growth),
    wallet: structuredClone(r.s.inventory.wallet),
    equipCount: r.s.inventory.equipment?.items.length ?? 0,
    opportunitiesCount: r.s.ownership.opportunities.length,
    encountersCount: Object.keys(r.s.story!.encounters).length,
    rewardsCount: Object.keys(r.s.progression.rewards).length,
    completedQuests: getNecromanceOpeningRequests(r.s).filter(q => q.status === 'COMPLETED').map(q => q.id),
  };

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(r.s.combat === null, true, 'pass-through must not start combat');
  assert.equal(getNecromanceOpeningBoard(r.s)!.current, 'wolf');
  assert.equal(getNecromanceOpeningBoard(r.s)!.observation, '崩れた門を魔狼と戦わず通過した。');

  // Verify zero side effects on XP, Col, drops, necromancy opportunities, encounters, and quests.
  assert.deepEqual(r.s.progression.hero, snapshotBefore.hero);
  assert.deepEqual(r.s.progression.necromancy, snapshotBefore.necromancy);
  assert.deepEqual(r.s.actors.undeadById[firstUndeadId].growth, snapshotBefore.undead);
  assert.deepEqual(r.s.inventory.wallet, snapshotBefore.wallet);
  assert.equal(r.s.inventory.equipment?.items.length ?? 0, snapshotBefore.equipCount);
  assert.equal(r.s.ownership.opportunities.length, snapshotBefore.opportunitiesCount);
  assert.equal(Object.keys(r.s.story!.encounters).length, snapshotBefore.encountersCount);
  assert.equal(Object.keys(r.s.progression.rewards).length, snapshotBefore.rewardsCount);
  assert.deepEqual(
    getNecromanceOpeningRequests(r.s).filter(q => q.status === 'COMPLETED').map(q => q.id),
    snapshotBefore.completedQuests,
  );

  // Other tiles in Collapsed Road (barracks) STILL trigger normal battle.
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  assert.equal(r.s.combat?.phase, 'WAITING_INPUT', 'barracks combat must remain unaffected');
  r.winCombat('PASS');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Sortie 3: canal clue (still passes through wolf without battle) + return.
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(r.s.combat === null, true);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Extra barracks sorties to level up before fighting Guardian cleanly.
  for (let i = 0; i < 2; i++) {
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    assert.equal(r.s.combat === null, true);
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
    r.winCombat('PASS');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }

  // Sortie 6: pass through wolf, defeat Guardian at deepest, return to base.
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(r.s.combat === null, true);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_GUARDIAN');
  r.winCombat('PASS');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // 4. After Guardian defeat (エリア突破後): wolf battle is restored normally!
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  assert.equal(isCollapsedRoadGateWolfPassThrough(r.s), false);
  const postClearPreview = getNecromanceOpeningBoard(r.s, undefined, 'wolf')!;
  assert.equal(postClearPreview.tiles.find(t => t.id === 'wolf')?.kind, 'BATTLE');
  assert.equal(postClearPreview.stepPreview?.kind, 'BATTLE');
  assert.equal(postClearPreview.stepPreview?.requiredBattle, true);
  assert.ok(postClearPreview.stepPreview?.enemyName);

  const heroXpBeforeRevisit = r.s.progression.hero.xp + r.s.progression.hero.level * 10000;
  const colBeforeRevisit = r.s.inventory.wallet.col;
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(r.s.combat?.phase, 'WAITING_INPUT', 'post-clear revisit must start wolf battle');
  assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_WOLF_REVISIT');
  r.winCombat('MATERIAL');
  assert.ok(r.s.progression.hero.xp + r.s.progression.hero.level * 10000 > heroXpBeforeRevisit);
  assert.ok(r.s.inventory.wallet.col > colBeforeRevisit);

  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});
