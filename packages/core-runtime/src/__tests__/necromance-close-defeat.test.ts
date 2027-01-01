import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION as latest,
  canonicalJson,
} from '@necromance/cardinal-engine';
import {
  CLOSE_DEFEAT_HP_RATIO_MAX,
  NecromanceResultsProjector,
  NecromanceSaveStore,
  MemoryNecromanceAdapter,
  applyNecromanceCommand,
  battleEnemyRemainingHpRatio,
  createNecromanceGame,
  decodeNecromanceSave,
  formatRemainingHpPercent,
  isCloseDefeat,
  projectNecromanceResults,
  type NecromanceBattleResult,
  type NecromanceSave,
  type Operation,
} from '../index.js';

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.CLOSE_DEFEAT_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'CLOSE_DEFEAT_TEST',
    actionSeq: seq,
    commandId: `CLOSE_DEFEAT_TEST_${seq}`,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function makeBattleResult(overrides: Partial<NecromanceBattleResult> = {}): NecromanceBattleResult {
  return {
    id: 'EVT_TEST_1',
    encounterId: 'ENC_TEST_1',
    outcome: 'DEFEAT',
    col: 0,
    xp: 0,
    grants: [],
    spSpent: 0,
    actions: 4,
    count: 100,
    body: null,
    drops: [],
    ...overrides,
  };
}

test('formatRemainingHpPercent formats 1 decimal, never turns positive HP into 0.0%, and rejects invalid values', () => {
  assert.equal(formatRemainingHpPercent(15, 100), '15.0%');
  assert.equal(formatRemainingHpPercent(118, 1000), '11.8%');
  assert.equal(formatRemainingHpPercent(476, 1000), '47.6%');
  assert.equal(formatRemainingHpPercent(1, 1000), '0.1%');
  assert.equal(formatRemainingHpPercent(1, 1001), '0.1%未満');
  assert.equal(formatRemainingHpPercent(1, 20000), '0.1%未満');
  assert.equal(formatRemainingHpPercent(0, 100), '0.0%');
  assert.equal(formatRemainingHpPercent(100, 100), '100.0%');

  assert.equal(formatRemainingHpPercent(10, 0), null);
  assert.equal(formatRemainingHpPercent(10, -50), null);
  assert.equal(formatRemainingHpPercent(-1, 100), null);
  assert.equal(formatRemainingHpPercent(101, 100), null);
  assert.equal(formatRemainingHpPercent(Number.NaN, 100), null);
  assert.equal(formatRemainingHpPercent(10, Number.POSITIVE_INFINITY), null);

  assert.equal(battleEnemyRemainingHpRatio({ hp: 15, maxHp: 100 }), 0.15);
  assert.equal(battleEnemyRemainingHpRatio({ hp: 1, maxHp: 0 }), null);
});

test('isCloseDefeat enforces single boss, DEFEAT, 0 < ratio <= 15%, no rescue loss, and valid summary', () => {
  assert.equal(CLOSE_DEFEAT_HP_RATIO_MAX, 0.15);

  // True cases: single boss, DEFEAT, 0 < ratio <= 0.15, not rescue lost
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: 15, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
        rescueLost: false,
        lastDamageKind: 'OMEN',
      },
    })),
    true,
  );
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: 1, maxHp: 2000 }],
        enemyCount: 1,
        isBoss: true,
        rescueLost: false,
      },
    })),
    true,
  );

  // False: above 15%
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: 16, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
        rescueLost: false,
      },
    })),
    false,
  );

  // False: simultaneous end 0%
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: 0, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
        rescueLost: false,
      },
    })),
    false,
  );

  // False: non-boss
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '魔狼', hp: 10, maxHp: 100 }],
        enemyCount: 1,
        isBoss: false,
        rescueLost: false,
      },
    })),
    false,
  );

  // False: multiple enemies
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣A', hp: 5, maxHp: 100 }, { name: '番獣B', hp: 5, maxHp: 100 }],
        enemyCount: 2,
        isBoss: true,
        rescueLost: false,
      },
    })),
    false,
  );

  // False: RETREAT or VICTORY
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'RETREAT',
      summary: {
        enemies: [{ name: '番獣', hp: 5, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
        rescueLost: false,
      },
    })),
    false,
  );
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'VICTORY',
      summary: {
        enemies: [{ name: '番獣', hp: 5, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
        rescueLost: false,
      },
    })),
    false,
  );

  // False: rescue target lost
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: 5, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
        rescueLost: true,
        lastDamageKind: 'RESCUE_LOST',
      },
    })),
    false,
  );
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: 5, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
        lastDamageKind: 'RESCUE_LOST',
      },
    })),
    false,
  );

  // False: missing summary (legacy save) or invalid numbers
  assert.equal(isCloseDefeat(makeBattleResult({ outcome: 'DEFEAT' })), false);
  assert.equal(isCloseDefeat(null), false);
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: 5, maxHp: 0 }],
        enemyCount: 1,
        isBoss: true,
      },
    })),
    false,
  );
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [{ name: '番獣', hp: Number.NaN, maxHp: 100 }],
        enemyCount: 1,
        isBoss: true,
      },
    })),
    false,
  );
  assert.equal(
    isCloseDefeat(makeBattleResult({
      outcome: 'DEFEAT',
      summary: {
        enemies: [],
        enemyCount: 1,
        isBoss: true,
      },
    })),
    false,
  );
});

test('real canonical boss defeat populates summary accurately without altering replay or checkpoint compatibility', async () => {
  let s = createNecromanceGame({ worldId: 'SUMMARY_DEFEAT_TEST', seed: 77, rulesetVersion: latest });
  const reader = new NecromanceResultsProjector();
  reader.read(s);

  const step = (op: Operation) => {
    const before = s;
    s = applyOp(s, op);
    reader.observe(before, s);
  };
  const currentPhase = () => s.combat?.phase;
  const fightBattle = (tryLose: boolean) => {
    let guard = 0;
    while (s.combat && currentPhase() !== 'SETTLED' && guard < 160) {
      guard++;
      if (currentPhase() === 'AUTO_PENDING') {
        step({ kind: 'ADVANCE' });
      } else if (currentPhase() === 'WAITING_INPUT') {
        const heroId = s.identity.protagonistId;
        const enemyId = s.combat.participants.find(p => p.role === 'ENEMY')!.id;
        if (tryLose && s.inventory.resourcesByOwner[heroId].sp >= 10) {
          try {
            step({ kind: 'ACT_TACTICAL', abilityId: 'NRA_BIND', targetId: enemyId, directive: null, policyChanges: {} });
            continue;
          } catch {
            // Fall back to basic attack when bind is temporarily blocked (e.g. INTERRUPT_IMMUNE).
          }
        }
        step({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId, directive: null, policyChanges: {} });
      } else {
        break;
      }
    }
  };
  const passPending = () => {
    for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
      step({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'PASS' });
    }
  };
  const stepTile = (tileId: string, tryLose = false) => {
    step({ kind: 'OPENING_BOARD_STEP', tileId });
    if (s.combat && currentPhase() !== 'SETTLED') {
      fightBattle(tryLose);
      passPending();
    }
  };

  step({ kind: 'OPENING_DISMISS_PROLOGUE' });
  for (const [mid, nextTile] of [['canal', 'chapel'], ['barracks', 'chapel']] as const) {
    step({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    stepTile('wolf');
    step({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    step({ kind: 'RECOVER' });
    stepTile(mid);
    stepTile(nextTile);
    step({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }
  // Third sortie unlocks deepest (NBO_ENCOUNTER_GUARDIAN); challenge boss solo without refuge recovery
  step({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTile('wolf');
  step({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  stepTile('wagon');
  stepTile('cistern');
  step({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  assert.equal(s.story!.encounters[s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_GUARDIAN');
  fightBattle(true);

  assert.equal(s.combat?.phase, 'SETTLED');
  assert.equal(s.combat?.outcome, 'DEFEAT');
  const cold = projectNecromanceResults(s);
  const incremental = reader.read(s);
  assert.deepEqual(incremental, cold);
  assert.deepEqual(projectNecromanceResults(decodeNecromanceSave(canonicalJson(s))), cold);

  const battle = cold.lastBattle!;
  assert.equal(battle.outcome, 'DEFEAT');
  assert.ok(battle.summary, 'summary must be populated on COMBAT_SETTLED');
  const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!;
  const enemyId = enemy.id;
  assert.equal(battle.summary.enemyCount, 1);
  assert.equal(battle.summary.enemies?.length, 1);
  assert.equal(battle.summary.enemies![0].hp, s.inventory.resourcesByOwner[enemyId].hp);
  assert.equal(battle.summary.enemies![0].maxHp, enemy.stats.maxHp);
  assert.ok(battle.summary.enemies![0].name && battle.summary.enemies![0].name.length > 0);
  assert.equal(battle.summary.isBoss, true);
  assert.equal(battle.summary.heroActions, s.combat!.control!.metrics.heroOpportunities);

  // Independently verify omenCount and breakCount from outbox for this encounter
  const expectedOmens = new Set(
    s.events.outbox
      .filter(e => e.kind === 'ENEMY_PREPARED' && e.payload.actorId === enemyId)
      .map(e => (typeof e.payload.omenId === 'string' && e.payload.omenId ? e.payload.omenId : e.eventId)),
  ).size;
  const expectedBreaks = s.events.outbox.filter(
    e => e.kind === 'BOSS_INTENT_BROKEN' && e.payload.actorId === enemyId,
  ).length;
  assert.equal(battle.summary.omenCount, expectedOmens);
  assert.equal(battle.summary.breakCount, expectedBreaks);
  assert.equal(battle.summary.rescueLost, false);
  assert.ok(
    battle.summary.lastDamageKind === 'OMEN' || battle.summary.lastDamageKind === 'DIRECT',
    `expected OMEN or DIRECT, got ${battle.summary.lastDamageKind}`,
  );
  // Check consistency of isCloseDefeat with observed HP ratio
  const expectedClose = battle.summary.enemies![0].hp > 0 &&
    battle.summary.enemies![0].hp / battle.summary.enemies![0].maxHp <= CLOSE_DEFEAT_HP_RATIO_MAX;
  assert.equal(isCloseDefeat(battle), expectedClose);
});

test('real rescue defeat marks rescueLost=true and lastDamageKind=RESCUE_LOST and never triggers close defeat', () => {
  let s = createNecromanceGame({ worldId: 'RESCUE_LOST_TEST', seed: 19, rulesetVersion: 'NB-AUDIT-1.0.0', purpose: 'AUDIT' });
  s = applyOp(s, { kind: 'DEPART' });
  s = applyOp(s, {
    kind: 'TACTICAL_ENCOUNTER',
    speciesId: 'NRS_WOLF',
    rank: 'ELITE',
    objective: 'RESCUE',
    hazard: 'NONE',
    enemyInitiative: true,
  });
  // Do not guard rescue target; enemy focuses rescue target first until rescue HP hits 0 while hero is alive.
  let steps = 0;
  while (s.combat && s.combat.phase !== 'SETTLED' && steps < 120) {
    steps++;
    if (s.combat.phase === 'AUTO_PENDING') {
      s = applyOp(s, { kind: 'ADVANCE' });
    } else if (s.combat.phase === 'WAITING_INPUT') {
      s = applyOp(s, {
        kind: 'ACT_TACTICAL',
        abilityId: 'NRA_HERO_DEFEND',
        targetId: s.identity.protagonistId,
        directive: null,
        policyChanges: {},
      });
    }
  }
  assert.equal(s.combat?.outcome, 'DEFEAT');
  const rescue = s.combat!.participants.find(p => p.role === 'RESCUE')!;
  assert.equal(s.inventory.resourcesByOwner[rescue.id].hp, 0);
  assert.ok(s.inventory.resourcesByOwner[s.identity.protagonistId].hp > 0);

  const results = projectNecromanceResults(s);
  const battle = results.lastBattle!;
  assert.equal(battle.outcome, 'DEFEAT');
  assert.equal(battle.summary?.rescueLost, true);
  assert.equal(battle.summary?.lastDamageKind, 'RESCUE_LOST');
  assert.equal(isCloseDefeat(battle), false);
});

test('retreat battle does not set lastDamageKind and never triggers close defeat', () => {
  let s = createNecromanceGame({ worldId: 'RETREAT_SUMMARY_TEST', seed: 42, rulesetVersion: latest });
  s = applyOp(s, { kind: 'OPENING_DISMISS_PROLOGUE' });
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  while (s.combat?.phase === 'AUTO_PENDING') {
    s = applyOp(s, { kind: 'ADVANCE' });
  }
  assert.equal(s.combat?.phase, 'WAITING_INPUT');
  s = applyOp(s, { kind: 'RETREAT' });

  const results = projectNecromanceResults(s);
  const battle = results.lastBattle!;
  assert.equal(battle.outcome, 'RETREAT');
  assert.equal(battle.summary?.lastDamageKind, undefined);
  assert.equal(battle.summary?.enemyCount, 1);
  assert.equal(battle.summary?.heroActions, s.combat!.control!.metrics.heroOpportunities);
  assert.equal(isCloseDefeat(battle), false);
});

test('checkpoint folding preserves summary and legacy checkpoint without summary stays missing without guessing', async () => {
  const adapter = new MemoryNecromanceAdapter();
  const store = new NecromanceSaveStore(adapter);
  const start = await store.start({ worldId: 'CKPT_SUMMARY_TEST', seed: 42, rulesetVersion: latest });
  const dispatch = async (operation: Operation) => {
    const cur = store.snapshot();
    const actionSeq = (cur.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
    await store.dispatch({
      producerId: 'PLAYER',
      actionSeq,
      commandId: `E${cur.receipts.base?.epoch ?? 0}_P_${actionSeq}`,
      expectedRevision: cur.revision,
      operation,
    });
  };
  await dispatch({ kind: 'OPENING_DISMISS_PROLOGUE' });
  await dispatch({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  await dispatch({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  while (store.snapshot().combat?.phase === 'AUTO_PENDING') await dispatch({ kind: 'ADVANCE' });
  if (store.snapshot().combat?.phase === 'WAITING_INPUT') await dispatch({ kind: 'RETREAT' });
  if (store.snapshot().expedition.siteId !== 'B0') await dispatch({ kind: 'RETURN' });

  const folded = store.snapshot();
  assert.ok(folded.receipts.base, 'return at base folds checkpoint');
  const decoded = decodeNecromanceSave(store.exportOriginal());
  const projected = projectNecromanceResults(decoded);
  assert.ok(projected.lastBattle?.summary, 'folded checkpoint preserves battle summary');
  assert.equal(projected.lastBattle?.summary?.enemyCount, 1);

  // Verify legacy results with omitted summary remain missing (never guessed/fabricated)
  const legacyResult: NecromanceBattleResult = {
    ...structuredClone(projected.lastBattle!),
    outcome: 'DEFEAT',
  };
  delete legacyResult.summary;
  assert.equal(legacyResult.summary, undefined);
  assert.equal(isCloseDefeat(legacyResult), false);
});
