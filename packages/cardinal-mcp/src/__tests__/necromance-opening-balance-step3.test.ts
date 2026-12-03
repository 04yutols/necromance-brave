import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyNecromanceCommand, createNecromanceGame, type NecromanceSave } from '@necromance/core-runtime';
import { OpeningBattleInstrumentation } from '../simulator/NecromanceOpeningBalanceAuditor.js';
import { measureOpeningHp, OpeningBalanceRun } from '../simulator/NecromanceOpeningBalanceRoutes.js';
import {
  necromanceCollapsedRoadBoardDefinition, necromanceOldSluiceAreaRulesV2, necromanceOldTownGuardhouseAreaRules,
  necromanceBellTowerRuinsAreaRules, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NecromanceEquipmentRules,
} from '@necromance/cardinal-engine';
import {
  auditOpeningMatrixSeed, summarizeOpeningMatrix, summarizeOpeningSegment, validateOpeningAuditSeeds,
} from '../simulator/NecromanceOpeningBalanceFullAudit.js';
import {
  expectedOpeningGrowth, openingBattleMatrix, openingCompatibility, reachOpeningBattleMatrix, runOpeningGrowthRoute,
} from '../simulator/NecromanceOpeningBalanceMatrix.js';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(
  '../../../../docs/design/necromance-reframe/' + name + '.json', import.meta.url), 'utf8'));
const route = reachOpeningBattleMatrix(42);

test('matrix declares each designed encounter once and covers current boards and equipment profiles', () => {
  const board = necromanceCollapsedRoadBoardDefinition;
  const expected = board.tiles.flatMap(tile => tile.event?.kind === 'BATTLE'
    ? [{ tile: tile.id, definitionId: tile.event.encounterId,
        encounterClass: tile.role === 'REQUEST' ? 'request' : tile.role === 'BOSS' ? 'boss' : 'road' }]
    : []);
  // The current Runtime switches the wolf event after the first body decision.
  expected.push({ tile: 'wolf', definitionId: 'NBO_ENCOUNTER_WOLF_REVISIT', encounterClass: 'road' });
  const declared = openingBattleMatrix.filter(spec => spec.areaId === board.areaId)
    .map(({ tile, definitionId, encounterClass }) => ({ tile, definitionId, encounterClass }));
  const byId = (a: { definitionId: string }, b: { definitionId: string }) => a.definitionId.localeCompare(b.definitionId);
  assert.deepEqual(declared.sort(byId), expected.sort(byId));
  assert.equal(board.tiles.find(tile => tile.id === 'canal')?.event?.kind, 'TALK');
  assert.deepEqual(openingCompatibility.map(spec => spec.definitionId), ['NBO_ENCOUNTER_SLUICE_WISP', 'NBO_ENCOUNTER_WISP']);
  for (const rules of [necromanceOldSluiceAreaRulesV2, necromanceOldTownGuardhouseAreaRules, necromanceBellTowerRuinsAreaRules]) {
    const declared = openingBattleMatrix.filter(spec => spec.areaId === rules.id).map(spec => spec.definitionId);
    assert.deepEqual(declared.sort(), Object.values(rules.events).flatMap(event => event.kind === 'BATTLE' ? [event.encounterId] : []).sort());
  }
  assert.equal(openingBattleMatrix.reduce((sum, spec) => sum + spec.gear.length, 0), 33);
  assert.deepEqual([...route.failures.keys()], []);
  for (const spec of openingBattleMatrix) for (const gear of spec.gear) {
    const key = spec.definitionId + '/' + gear;
    assert.ok(route.checkpoints.has(key), key);
  }
});

test('segment denominator includes all started losses and execution errors, and cumulative uses every requested seed', () => {
  const results = [
    { started: true, outcome: 'VICTORY', attrition: 0.2, medicine: 1, restored: 50 },
    { started: true, outcome: 'DEFEAT', attrition: 9, medicine: 0, restored: 0 },
    { started: true, outcome: 'ERROR', attrition: 0.1, medicine: 0, restored: 0 },
    { started: false, outcome: 'ERROR', attrition: 0, medicine: 0, restored: 0 },
  ];
  const summary = summarizeOpeningSegment(results, 5);
  assert.equal(summary.rate, 1 / 3);
  assert.equal(summary.cumulative, 1 / 5);
  assert.equal(summary.unreached, 2);
  assert.deepEqual(summary.attrition, { n: 1, median: 0.2, p90: 0.2 });
});

test('entry XP follows battle awards and only grows individuals already owned at victory', () => {
  for (const [cell, observed] of route.entries) {
    const expected = expectedOpeningGrowth[cell.split('/')[0] as keyof typeof expectedOpeningGrowth];
    assert.deepEqual(observed.allocationIssues, [], cell);
    assert.deepEqual(observed.hero, { level: expected.level, xp: expected.xp });
    assert.deepEqual(observed.necromancy, observed.hero);
  }
  const b = route.entries.get('B/zero')!, c = route.entries.get('C/zero')!, d = route.entries.get('D/zero')!;
  assert.deepEqual(b.awards.map(a => a.xp), [250, 250, 250, 500]);
  assert.deepEqual(c.awards.slice(b.awards.length).map(a => a.xp), [250, 500]);
  assert.deepEqual(d.awards.slice(c.awards.length).map(a => a.xp), [250, 500]);
  assert.deepEqual(b.individuals.map(u => u.growth.level), [5, 4]);
});

test('seed extension is fixed, has no cohort overlap, and keeps the optimizer cohorts', () => {
  const config = fixture('opening-balance-audit-seeds');
  const optimizer = fixture('opening-balance-optimizer');
  const { trainingSeeds, holdoutSeeds, additionalSeeds } = validateOpeningAuditSeeds(config);
  assert.deepEqual(trainingSeeds, optimizer.trainingSeeds);
  assert.deepEqual(holdoutSeeds, optimizer.holdoutSeeds);
  assert.deepEqual(additionalSeeds, Array.from({ length: 96 }, (_, index) => 132 + index));
  assert.throws(() => validateOpeningAuditSeeds({ ...config, additionalSeeds: [...additionalSeeds.slice(0, -1), holdoutSeeds[0]] }),
    /disjoint/);
});

test('actual entry XP with an unacquired wolf reports a full-acquisition difference and zero allocation issues', () => {
  const { entries } = reachOpeningBattleMatrix(101);
  const fragment = {
    seed: 101, trials: [], replays: [], segments: [], elapsedMs: 0,
    timings: { routeMs: 0, battleMs: 0, codecMs: 0, segmentMs: 0 },
    entries: [...entries].map(([cell, growth]) => ({ seed: 101, cell, ...growth })),
  };
  const { xp } = summarizeOpeningMatrix([fragment], 1);
  for (const area of ['B', 'C', 'D']) for (const gear of ['zero', 'standard']) {
    const entry = xp.find(x => x.cell === area + '/' + gear)!;
    assert.equal(entry.n, 1);
    assert.deepEqual(entry.allocationIssues, []);
    assert.deepEqual(entry.differencesFromFullAcquisition.map(d => d.missing), [['NRS_WOLF']]);
    assert.deepEqual(entry.differencesFromFullAcquisition.flatMap(d => d.individualDifferences), []);
  }
});

test('one upstream loss holds incomplete gates and preserves the conditional skill diagnosis', () => {
  const complete = auditOpeningMatrixSeed(42);
  const { trials, segments, entries } = complete;
  const telemetry = trials.flatMap(trial => trial.instrumentation ? [trial.instrumentation] : []);
  assert.ok(telemetry.length > 0);
  for (const trial of trials) {
    if (!trial.metrics) continue;
    assert.equal(trial.instrumentation?.telegraphs.length, trial.metrics.telegraphs);
    assert.equal(trial.instrumentation?.telegraphs.filter(intent => intent.reason === 'landed').length, trial.metrics.telegraphHits);
    for (const intent of trial.instrumentation!.telegraphs) {
      assert.ok(['landed', 'interrupted', 'targetDied', 'preparerDied', 'combatEnded', 'other'].includes(intent.reason!));
      if (intent.reason === 'other') assert.ok(intent.detail);
    }
    assert.equal(trial.instrumentation!.otherCount, 0);
  }
  const damageTrial = trials.find(trial => trial.instrumentation?.heroHp.some(row => row.changes.some(c => c.source === 'telegraph')))!;
  assert.ok(damageTrial);
  const replay = complete.replays.find(record => record.cell === damageTrial.cell && record.policy === damageTrial.policy)!;
  let checkpoint = createNecromanceGame(replay.input);
  for (const command of replay.route) checkpoint = applyNecromanceCommand(checkpoint, command).save;
  assertReplayHp(checkpoint, replay.branch, damageTrial.instrumentation!.heroHp);
  for (const segment of segments) {
    assert.equal(segment.instrumentation.medicineUses, segment.medicine);
    for (const record of segment.instrumentation.heroHp) {
      assert.deepEqual(record.issues, []);
      assert.equal(record.changes.reduce((sum, c) => sum + c.delta, 0), record.hpAfter - record.hpBefore);
    }
  }
  const cells = openingBattleMatrix.filter(row => row.area === 'C' || row.area === 'D');
  const missing = new Set(cells.map(row => row.definitionId + '/current-ui'));
  const fragments = Array.from({ length: 32 }, (_, index) => {
    const seed = 100 + index;
    return { ...complete, seed,
      entries: entries.map(entry => ({ ...entry, seed })),
      segments: segments.map(segment => ({ ...segment, seed })),
      trials: trials.map(trial => {
        if (index === 31 && missing.has(trial.cell)) {
          return { seed, cell: trial.cell, policy: trial.policy, outcome: 'UNREACHED', missing: 'upstreamLoss', error: 'Upstream defeat fixture' };
        }
        // Equal performance on reached samples gives a deterministic failed effect-size diagnosis.
        if (missing.has(trial.cell) && trial.policy === 'skill') {
          const spam = trials.find(other => other.cell === trial.cell && other.policy === 'spam');
          assert.ok(spam?.metrics);
          return { ...spam, seed, policy: trial.policy, metrics: { ...spam.metrics, breaks: 1 } };
        }
        return { ...trial, seed };
      }),
    };
  });
  const summary = summarizeOpeningMatrix(fragments, 32);
  assert.equal(summary.unreached, 18);
  const check = (id: string) => summary.checks.find(gate => gate.id === id)!;
  assert.equal(check('integrity').status, 'PASS');
  assert.deepEqual(check('integrity').observed, { upstreamLosses: 18, unreachable: 0,
    executionErrors: 0, replayFailures: 0, segmentErrors: 0, segmentXpIssues: 0, entryXpIssues: 0, trials: 3168 });
  for (const id of ['NBO_ENCOUNTER_GUARDHOUSE_BOSS', 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS']) {
    const gate = check('skill/' + id + '/current-ui');
    assert.equal(gate.status, 'INSUFFICIENT');
    const observed = gate.observed as { n: number; missing: number; conditionalStatus: string };
    assert.equal(observed.n, 31);
    assert.equal(observed.missing, 1);
    assert.equal(observed.conditionalStatus, 'FAIL');
  }
  const road = check('road/NBO_ENCOUNTER_GUARDHOUSE_WOLF/current-ui');
  assert.equal(road.status, 'INSUFFICIENT');
  assert.equal((road.observed as { reached: number }).reached, 31);
});

test('seed 42 first battle records BIND and basic defense as distinct legal and selected responses', () => {
  const { save } = route.checkpoints.get('NBO_ENCOUNTER_FIRST/current-ui')!;
  const react = new OpeningBalanceRun(save);
  const bind = new OpeningBattleInstrumentation();
  const bindOutcome = react.fight('reactive', (before, after, operation) => bind.observe(before, after, operation));
  const defend = new OpeningBalanceRun(save);
  const defense = new OpeningBattleInstrumentation();
  let usedDefense = false;
  const defenseOutcome = defend.fight('spam', (before, after, operation) => defense.observe(before, after, operation), state => {
    if (state.combat!.control!.enemyIntent && !usedDefense) {
      usedDefense = true;
      return { kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: state.identity.protagonistId };
    }
    const targetId = state.combat!.participants.find(actor => actor.role === 'ENEMY')!.id;
    return { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId };
  });
  for (const [run, instrumentation, outcome, abilityId, reason] of [
    [react, bind, bindOutcome, 'NRA_BIND', 'interrupted'],
    [defend, defense, defenseOutcome, 'NRA_HERO_DEFEND', 'landed'],
  ] as const) {
    assert.equal(outcome, 'VICTORY');
    const { responseTurns, telegraphs } = instrumentation.finish(run.save, outcome);
    const turn = responseTurns.find(row => row.selected.kind === 'ACT' && row.selected.abilityId === abilityId)!;
    assert.ok(turn?.responded);
    assert.ok(turn.legalOperations.some(option => option.abilityId === 'NRA_BIND' && option.targetId === turn.preparerId));
    assert.ok(turn.legalOperations.some(option => option.abilityId === 'NRA_HERO_DEFEND' && option.targetId === turn.targetId));
    const terminal = telegraphs.find(t => t.id === turn.telegraphId)!;
    assert.equal(terminal.reason, reason);
    assert.equal(turn.addressed, reason === 'interrupted');
    if (turn.addressed) assert.equal(terminal.terminalEvent?.seq, turn.selectedActionEventSeq);
  }
});


function assertReplayHp(save: NecromanceSave, commands: NecromanceSave['receipts']['commands'],
  measured: OpeningBattleInstrumentation['heroHp']) {
  const hero = save.identity.protagonistId;
  for (const command of commands) {
    const hpBefore = save.inventory.resourcesByOwner[hero].hp;
    save = applyNecromanceCommand(save, command).save;
    const hpAfter = save.inventory.resourcesByOwner[hero].hp;
    const observed = measured.find(row => row.commandId === command.commandId);
    assert.deepEqual(observed?.issues ?? [], []);
    assert.equal(observed?.changes.reduce((sum, c) => sum + c.delta, 0) ?? 0, hpAfter - hpBefore);
  }
}

test('seed 42 poison replay reconciles both sources when a HEX and a status tick share a command', () => {
  const run = new OpeningBalanceRun(createNecromanceGame({ seed: 42, worldId: 'STEP4_POISON', rulesetVersion: 'NB-AUDIT-1.0.0' }));
  run.send({ kind: 'DEPART' });
  run.send({ kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE', objective: 'DEFEAT', hazard: 'POISON', enemyInitiative: true });
  const checkpoint = run.save;
  const instrumentation = new OpeningBattleInstrumentation();
  run.fight('spam', (before, after, operation) => instrumentation.observe(before, after, operation));
  const commands = run.save.receipts.commands.slice(checkpoint.receipts.commands.length);
  assert.deepEqual(instrumentation.heroHp.filter(row => row.changes.some(c => c.source === 'telegraph') &&
    row.changes.some(c => c.source === 'status')).map(row => row.changes), [
    [{ source: 'telegraph', delta: -181, eventSeq: 3, ctb: 36, detail: 'HEX' },
      { source: 'status', delta: -17, eventSeq: 4, ctb: 60, detail: 'POISON' }],
    [{ source: 'telegraph', delta: -177, eventSeq: 11, ctb: 132, detail: 'HEX' },
      { source: 'status', delta: -17, eventSeq: 12, ctb: 150, detail: 'POISON' }],
  ]);
  assertReplayHp(checkpoint, commands, instrumentation.heroHp);
});

test('seed 42 guardian records early defense as a selection and shell records lethal attack as prevention', () => {
  const audit = (encounter: string, policy: 'reactive' | 'spam') => {
    const run = new OpeningBalanceRun(route.checkpoints.get(encounter + '/current-ui')!.save);
    const instrumentation = new OpeningBattleInstrumentation();
    const outcome = run.fight(policy, (before, after, operation) => instrumentation.observe(before, after, operation));
    return instrumentation.finish(run.save, outcome);
  };
  const guardian = audit('NBO_ENCOUNTER_GUARDIAN', 'reactive');
  const defense = guardian.responseTurns.find(turn => turn.telegraphId === 84 && turn.ctb === 49)!;
  assert.deepEqual(defense.selected, { kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: defense.targetId });
  assert.equal(defense.legalOperations.find(op => op.abilityId === 'NRA_HERO_DEFEND')?.canAddressIntent, false);
  assert.equal(defense.responded, true);
  assert.equal(defense.addressed, false);
  const landed = guardian.telegraphs.find(t => t.id === 84)!;
  assert.equal(landed.reason, 'landed');
  assert.equal(landed.endCtb, 74);
  assert.equal(landed.terminalEvent?.kind, 'ACTION_RESOLVED');

  const shell = audit('NBO_ENCOUNTER_SHELL', 'spam');
  const attack = shell.responseTurns.find(turn => turn.telegraphId === 41 && turn.ctb === 72)!;
  assert.deepEqual(attack.selected, { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: attack.preparerId });
  assert.equal(attack.responded, false);
  assert.equal(attack.addressed, true);
  const killed = shell.telegraphs.find(t => t.id === 41)!;
  assert.equal(killed.reason, 'preparerDied');
  assert.equal(killed.terminalEvent?.seq, attack.selectedActionEventSeq);
  assert.equal(killed.terminalEvent?.payload.damage, 91);
});

test('seed 42 first battle attributes the final command damage and automatic recovery independently', () => {
  const run = new OpeningBalanceRun(route.checkpoints.get('NBO_ENCOUNTER_FIRST/current-ui')!.save);
  const instrumentation = new OpeningBattleInstrumentation();
  assert.equal(run.fight('spam', (before, after, operation) => instrumentation.observe(before, after, operation)), 'DEFEAT');
  const finalHp = instrumentation.heroHp.at(-1)!;
  assert.equal(finalHp.commandId, run.save.receipts.commands.at(-1)?.commandId);
  assert.equal(finalHp.operation, 'ADVANCE');
  assert.deepEqual(finalHp.changes.map(({ source, eventSeq, delta }) => ({ source, eventSeq, delta })), [
    { source: 'telegraph', eventSeq: 13, delta: -276 },
    { source: 'baseRecovery', eventSeq: 16, delta: 429 },
  ]);
  assert.deepEqual(finalHp.issues, []);
});

test('HP residual attribution records manual recovery and body upgrade separately', () => {
  const run = new OpeningBalanceRun(createNecromanceGame({
    seed: 42, worldId: 'STEP4_HP', rulesetVersion: NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION,
  }));
  const beforeRecovery = run.save;
  const hero = beforeRecovery.identity.protagonistId;
  beforeRecovery.inventory.resourcesByOwner[hero].hp = 1;
  const recover = { kind: 'RECOVER' } as const;
  run.send(recover);
  const recovery = measureOpeningHp(beforeRecovery, run.save, recover);
  assert.deepEqual(recovery.changes, [{ source: 'recover', delta: 984 }]);
  assert.deepEqual(recovery.issues, []);
  assert.equal(recovery.hpAfter, 985);

  const beforeUpgrade = run.save;
  const equipment = beforeUpgrade.inventory.equipment!;
  const item = equipment.items.find(row => row.id === equipment.equipped.BODY)!;
  const cost = NecromanceEquipmentRules.upgradeCost(item);
  beforeUpgrade.inventory.wallet.col = cost.col;
  beforeUpgrade.inventory.wallet.researchRemnants = cost.remnants;
  const upgrade = { kind: 'UPGRADE_ITEM', itemId: item.id } as const;
  run.send(upgrade);
  const adjustment = measureOpeningHp(beforeUpgrade, run.save, upgrade);
  assert.deepEqual(adjustment.changes, [{ source: 'equipmentAdjustment', delta: 18 }]);
  assert.deepEqual(adjustment.issues, []);
  assert.equal(adjustment.hpAfter, 1003);
});

test('a protagonist turn skipped under active intent is recorded outside response opportunities', () => {
  const run = new OpeningBalanceRun(route.checkpoints.get('NBO_ENCOUNTER_FIRST/current-ui')!.save);
  const instrumentation = new OpeningBattleInstrumentation();
  let skipped = false;
  const outcome = run.fight('reactive', (before, after, operation) => {
    instrumentation.observe(before, after, operation);
    const battle = after.combat!;
    if (!skipped && battle.phase === 'WAITING_INPUT' && battle.control!.enemyIntent) {
      // Model the state produced when STUN prevents input at the next protagonist opportunity.
      run.save = structuredClone(after);
      run.save.combat!.phase = 'AUTO_PENDING';
      run.save.combat!.control!.skipActorId = after.identity.protagonistId;
      skipped = true;
    }
  });
  assert.ok(skipped);
  const result = instrumentation.finish(run.save, outcome);
  assert.equal(result.blockedTurns, 1);
  assert.equal(result.responseOpportunities, result.responseTurns.length - 1);
  const blocked = result.responseTurns.find(turn => !turn.inputAvailable)!;
  assert.deepEqual(blocked.selected, { kind: 'ADVANCE' });
  assert.deepEqual(blocked.legalOperations, []);
  assert.equal(blocked.responded, false);
  assert.equal(blocked.addressed, false);
});

test('P0 takes five legal rounds per district and reconciles the canonical XP receipts', () => {
  const checkpoints: { area: string; level: number; xp: number; fightXp: number }[] = [];
  const result = runOpeningGrowthRoute(42, 'zero', (save, area) => checkpoints.push({
    area, ...save.progression.hero, fightXp: save.combat!.definition.xp,
  }));
  assert.equal(result.failure, undefined);
  assert.deepEqual(result.entries, [
    { area: 'A', level: 1, xp: 0 }, { area: 'B', level: 5, xp: 0 },
    { area: 'C', level: 6, xp: 0 }, { area: 'D', level: 7, xp: 0 },
  ]);
  assert.deepEqual(checkpoints, [
    { area: 'A', level: 4, xp: 220, fightXp: 180 }, { area: 'B', level: 5, xp: 415, fightXp: 85 },
    { area: 'C', level: 6, xp: 510, fightXp: 90 }, { area: 'D', level: 7, xp: 390, fightXp: 90 },
  ]);
  assert.equal(result.rounds.length, 20);
  assert.equal(result.rounds.flatMap(round => round.events).filter(event => event.kind === 'OPENING_REQUEST_COMPLETED').length, 2);
});
