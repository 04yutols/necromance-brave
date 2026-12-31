import test from 'node:test';
import assert from 'node:assert/strict';
import { NECROMANCE_LATEST_EXECUTION_VERSION as latest, nextRegionUpgradeVersion, SeededPRNG } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, MemoryNecromanceAdapter,
  NecromanceSaveStore, projectNecromanceResults, type NecromanceSave, type Operation } from '../index.js';
import {
  rebuildOpeningProgress,
  advanceOpeningProgress,
  getNecromanceOpeningBoard,
  getDefinitionRegionAreaStatus,
} from '../narrative/NecromanceOpeningRuntime.js';

const initial = { worldId: 'CHECKPOINT_TEST', seed: 42, rulesetVersion: latest };
const depart = { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' } as const;
const home = { kind: 'RETURN' } as const;
function command(s: NecromanceSave, operation: Operation) {
  const actionSeq = (s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
  return { producerId: 'PLAYER', actionSeq, commandId: 'E' + (s.receipts.base?.epoch ?? 0) + '_P_' + actionSeq,
    expectedRevision: s.revision, operation };
}

test('new game folds each return, preserves high water, verifies state and tail independently', async () => {
  const adapter = new MemoryNecromanceAdapter();
  const store = new NecromanceSaveStore(adapter);
  const start = await store.start(initial);
  const first = command(start, depart);
  await store.dispatch(first);
  const field = store.snapshot();
  assert.throws(() => applyNecromanceCommand(field, command(field, {kind:'CHECKPOINT'})), /CHECKPOINT_UNAVAILABLE/);
  await store.dispatch(command(field, home));
  const folded = store.snapshot();
  assert.equal(folded.revision, field.revision + 2);
  assert.equal(folded.receipts.base?.command.expectedRevision, field.revision + 1);
  assert.equal(folded.receipts.base?.epoch, 1);
  assert.deepEqual(folded.events.outbox, []);
  assert.deepEqual(folded.receipts.commands, []);
  assert.deepEqual(await new NecromanceSaveStore(adapter).load(), folded);
  await assert.rejects(store.dispatch(first), /RESULT_EVICTED/);
  const next = command(folded, depart);
  await store.dispatch(next);
  const mid = store.snapshot();
  await store.dispatch(next);
  assert.deepEqual(store.snapshot(), mid);
  assert.deepEqual(decodeNecromanceSave(store.exportOriginal()), mid);
  for (const side of ['current', 'base', 'digest', 'events', 'receipt']) {
    const bad = structuredClone(mid);
    const base = bad.receipts.base!;
    if (side === 'digest') base.prevDigest = '0'.repeat(64);
    else if (side === 'events') bad.events.outbox[0].seq++;
    else if (side === 'receipt') bad.receipts.byProducer.PLAYER.highWater++;
    else (side === 'base' ? base.state : bad).inventory.resourcesByOwner[mid.identity.protagonistId].hp++;
    assert.throws(() => decodeNecromanceSave(bad), /SAVE_REPLAY_MISMATCH/);
  }
  await store.dispatch(command(mid, home));
  const end = store.snapshot();
  assert.equal(end.receipts.base?.prevDigest, folded.receipts.base?.digest);
  assert.equal(end.receipts.base?.epoch, 2);
  assert.equal(projectNecromanceResults(end).journeys.length, 1);
  assert.deepEqual(decodeNecromanceSave(store.exportOriginal()), end);
});

test('failed migration leaves legacy bytes playable, next return retries and one more return drops archive', async () => {
  const adapter = new MemoryNecromanceAdapter();
  const store = new NecromanceSaveStore(adapter);
  await store.start({ ...initial, rulesetVersion: 'NB-SUPPLY-CONTACT-1.37.0' });
  const run = async () => {
    await store.dispatch(command(store.snapshot(), depart));
    await store.dispatch(command(store.snapshot(), {kind:'OPENING_BOARD_STEP', tileId:'wolf'}));
    while (store.snapshot().combat?.phase === 'AUTO_PENDING') await store.dispatch(command(store.snapshot(), {kind:'ADVANCE'}));
    const enemy = store.snapshot().combat!.participants.find(p => p.role === 'ENEMY')!;
    await store.dispatch(command(store.snapshot(), {kind:'ACT_TACTICAL', abilityId:'NRA_HERO_ATTACK',
      targetId:enemy.id, directive:null, policyChanges:{}}));
    while (store.snapshot().combat?.phase === 'AUTO_PENDING') await store.dispatch(command(store.snapshot(), {kind:'ADVANCE'}));
    if (store.snapshot().combat?.phase === 'WAITING_INPUT') await store.dispatch(command(store.snapshot(), {kind:'RETREAT'}));
    for (const o of store.snapshot().ownership.opportunities.filter(o => o.choice === null)) {
      await store.dispatch(command(store.snapshot(), {kind:'ACQUIRE', opportunityId:o.opportunityId, choice:'PASS'}));
    }
    if (store.snapshot().expedition.siteId !== 'B0') await store.dispatch(command(store.snapshot(), home));
  };
  await run();
  const original = store.exportOriginal();
  // migrateAtBase stops at the first checkpoint-capable edition.
  const upgrade = (s: NecromanceSave) => command(s, {kind:'UPGRADE_EXECUTION',rulesetVersion:'NB-SUPPLY-CONTACT-1.38.0'});
  const cas = adapter.compareAndSwap.bind(adapter);
  adapter.compareAndSwap = async () => { throw new Error('injected'); };
  assert.equal(await store.migrateAtBase(upgrade), true);
  assert.equal(store.exportOriginal(), original);
  assert.equal(store.snapshot().openingProgress, undefined);
  adapter.compareAndSwap = cas;
  await run();
  const retry = store.exportOriginal();
  assert.equal(await store.migrateAtBase(upgrade), true);
  assert.equal(adapter.backend.record.archives.at(-1)?.raw, retry);
  const hash = adapter.backend.record.archives.at(-1)?.sha256;
  await store.dispatch(command(store.snapshot(), depart));
  await store.dispatch(command(store.snapshot(), home));
  assert.equal(adapter.backend.record.archives.at(-1)?.raw, '');
  assert.equal(adapter.backend.record.archives.at(-1)?.sha256, hash);
});

test('incremental board, medicine and clear sets equal a full scan at every randomized prefix', () => {
  const s = createNecromanceGame(initial);
  const random = new SeededPRNG(42);
  const pool: [string, Record<string, unknown>][] = [
    ['OPENING_BOARD_ENTERED', {tileId:'wolf'}], ['OPENING_BOARD_ENTERED', {tileId:'refuge'}],
    ['OPENING_BOARD_SUPPLY_FOUND', {item:'MEDICINE',quantity:2}],
    ['OPENING_AREA_CLEARED', {areaId:'OLD_SLUICE'}], ['ROUTE_REACHED', {destinationId:'B0'}],
    ['OPENING_BOARD_CLUE_FOUND', {areaId:'BELL_TOWER_RUINS',tileId:'clue'}],
    ['OPENING_BOARD_KEY_FOUND', {areaId:'EXECUTION_HALL',tileId:'key'}], ['ROUTE_RETREATED', {}],
  ];
  for (let seq = 1; seq <= 150; seq++) {
    const [kind,payload] = pool[random.nextInt(0, pool.length - 1)];
    const event = {kind,payload,seq,eventId:'EV_'+seq,causeCommandId:'C_'+seq,encounterCount:null};
    s.events.outbox.push(event);
    advanceOpeningProgress(s,event);
    const {collected,...progress} = rebuildOpeningProgress(s.events.outbox);
    assert.deepEqual(s.openingProgress,progress);
    assert.equal(s.world?.contact?.collected,collected);
  }
});

function nextUpgrade(s: NecromanceSave) {
  const rulesetVersion = nextRegionUpgradeVersion(s.rules.rulesetVersion);
  return rulesetVersion ? command(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion }) : undefined;
}

test('v50 resumes a returned party with an acquired undead in one write, including legacy checkpoint migration', async () => {
  for (const minor of [37, 62, 69]) {
    const adapter = new MemoryNecromanceAdapter();
    const store = new NecromanceSaveStore(adapter);
    await store.start({ ...initial, worldId: 'V50_RETURN', rulesetVersion: 'NB-SUPPLY-CONTACT-1.' + minor + '.0' });
    const run = (op: Operation) => store.dispatch(command(store.snapshot(), op));
    await run(depart);
    await run({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    for (let i = 0; i < 60; i++) {
      const battle = store.snapshot().combat!;
      if (battle.phase === 'SETTLED') break;
      await run(battle.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : {
        kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', directive: null, policyChanges: {},
        targetId: battle.participants.find(p => p.role === 'ENEMY')!.id,
      });
    }
    const body = store.snapshot().ownership.opportunities.find(o => o.choice === null)!;
    await run({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'ACQUIRE' });
    await run(home);
    await run({ kind: 'PREPARE', deployedIds: store.snapshot().ownership.ownedIds, core: 'DOMINION' });
    const original = await adapter.read();
    const before = (await store.load())!;
    assert.equal(!!before.openingProgress, minor !== 37);
    assert.equal(before.ownership.deployedIds.length, 1);
    await store.migrateAtBase(nextUpgrade, s => projectNecromanceResults(s));
    const after = (await new NecromanceSaveStore(adapter).load())!;
    assert.equal(after.rules.rulesetVersion, latest);
    assert.equal(after.expedition.siteId, 'B0');
    assert.deepEqual(after.ownership, before.ownership);
    assert.deepEqual(after.inventory, before.inventory);
    if (minor !== 37) assert.deepEqual(after.progression.jobs, before.progression.jobs);
    assert.equal(adapter.backend.record.generation, original.generation + 1);
    assert.equal(adapter.backend.record.backups[0], original.current);
    assert.deepEqual(decodeNecromanceSave(adapter.backend.record.archives.at(-1)!.raw), before);
    assert.equal(await store.migrateAtBase(nextUpgrade, s => projectNecromanceResults(s)), false);
    assert.equal(adapter.backend.record.generation, original.generation + 1);
  }
});

test('late upgrade, projection and storage failures leave every byte intact across reloads', async () => {
  const adapter = new MemoryNecromanceAdapter();
  const store = new NecromanceSaveStore(adapter);
  const before = await store.start({ ...initial, rulesetVersion: 'NB-SUPPLY-CONTACT-1.62.0' });
  const original = await adapter.read();
  for (const failure of ['upgrade', 'projection', 'storage']) {
    const reader = new NecromanceSaveStore(adapter);
    await reader.load();
    let steps = 0;
    if (failure === 'storage') adapter.compareAndSwap = async () => { throw new Error('QuotaExceededError'); };
    await assert.rejects(reader.migrateAtBase(s => {
      const next = nextUpgrade(s);
      if (next && ++steps === 11 && failure === 'upgrade') reader.setWorldHidden(true);
      return next;
    }, () => {
      if (failure === 'projection') throw new Error('projection');
    }), failure === 'upgrade' ? /WORLD_HIDDEN_PAUSED/ : failure === 'projection' ? /projection/ : /QuotaExceededError/);
    assert.equal(steps, failure === 'upgrade' ? 11 : 61);
    assert.deepEqual(reader.snapshot(), before);
    assert.deepEqual(await adapter.read(), original);
    assert.deepEqual(await reader.load(), before);
    assert.deepEqual(reader.worldSessionStops().filter(stop => stop !== 'HIDDEN'), []);
  }
});

test('legacy depth-4 clue IDs in events and folded openingProgress normalize for labels, unlock, and stay area-scoped', () => {
  // 1. Event-log path (unfolded save with legacy AG02_* clue IDs in ASH_PILGRIM_ROAD_AREA_02)
  const fromEvents = createNecromanceGame(initial);
  delete fromEvents.openingProgress;
  fromEvents.events.outbox.push(
    {
      seq: 1,
      eventId: 'EV_1',
      causeCommandId: 'C_1',
      encounterCount: null,
      kind: 'OPENING_BOARD_ENTERED',
      payload: { areaId: 'ASH_PILGRIM_ROAD_AREA_02', tileId: 'ash_pilgrim_road_area_02_entry' },
    },
    {
      seq: 2,
      eventId: 'EV_2',
      causeCommandId: 'C_2',
      encounterCount: null,
      kind: 'OPENING_BOARD_ENTERED',
      payload: {
        areaId: 'ASH_PILGRIM_ROAD_AREA_02',
        tileId: 'ash_pilgrim_road_area_02_stop_05',
        clueId: 'AG02_RATION_LEDGER',
        discoveredClue: true,
      },
    },
    {
      seq: 3,
      eventId: 'EV_3',
      causeCommandId: 'C_3',
      encounterCount: null,
      kind: 'OPENING_BOARD_ENTERED',
      payload: { areaId: 'ASH_PILGRIM_ROAD_AREA_02', tileId: 'ash_pilgrim_road_area_02_stop_12' },
    },
    {
      seq: 4,
      eventId: 'EV_4',
      causeCommandId: 'C_4',
      encounterCount: null,
      kind: 'OPENING_BOARD_CLUE_FOUND',
      payload: {
        areaId: 'ASH_PILGRIM_ROAD_AREA_02',
        tileId: 'ash_pilgrim_road_area_02_stop_12',
        clueId: 'AG02_STOREROOM_SEAL',
      },
    },
  );

  const eventBoard = getNecromanceOpeningBoard(fromEvents);
  assert.ok(eventBoard);
  assert.deepEqual(eventBoard.clues, ['鋳型の跡', '鋳型の壁際']);
  assert.equal(eventBoard.clue, '鋳型の壁際');
  assert.equal(eventBoard.unlocked, true);
  assert.equal(eventBoard.allClues, true);
  assert.equal(eventBoard.tiles.find(t => t.id === 'ash_pilgrim_road_area_02_stop_05')?.clueKnown, true);
  assert.equal(eventBoard.tiles.find(t => t.id === 'ash_pilgrim_road_area_02_stop_12')?.clueKnown, true);
  assert.equal(getDefinitionRegionAreaStatus(fromEvents, 'NR_ASH_PILGRIM_ROAD', 'ASH_PILGRIM_ROAD_AREA_02').cluesCount, 2);
  assert.equal(getDefinitionRegionAreaStatus(fromEvents, 'NR_ARTISAN_GRAVEYARD', 'ARTISAN_GRAVEYARD_AREA_02').cluesCount, 0);
  assert.equal(getDefinitionRegionAreaStatus(fromEvents, 'NR_EMBER_HAMLET', 'EMBER_HAMLET_AREA_02').cluesCount, 0);
  assert.equal(getDefinitionRegionAreaStatus(fromEvents, 'NR_REVERSE_STYX', 'REVERSE_STYX_AREA_02').cluesCount, 0);

  // 2. Folded checkpoint path (openingProgress.board with legacy AG01_* in ASH_PILGRIM_ROAD_AREA_01)
  const foldedAg = createNecromanceGame(initial);
  const agArrivalEvent = {
    seq: 10,
    eventId: 'EV_10',
    causeCommandId: 'C_10',
    encounterCount: null,
    kind: 'OPENING_BOARD_ENTERED',
    payload: {
      areaId: 'ASH_PILGRIM_ROAD_AREA_01',
      tileId: 'ash_pilgrim_road_area_01_stop_05',
      clueId: 'AG01_BANNER_ORDER',
      discoveredClue: true,
    },
  };
  foldedAg.openingProgress!.board.activeArea = 'ASH_PILGRIM_ROAD_AREA_01';
  (foldedAg.openingProgress!.board.definitionAreas as Record<string, unknown>).ASH_PILGRIM_ROAD_AREA_01 = {
    sortie: 1,
    boardVersion: 'NB-AREA-BOARD-ASH_PILGRIM_ROAD_AREA_01-1.0.0',
    path: ['ash_pilgrim_road_area_01_entry', 'ash_pilgrim_road_area_01_stop_05'],
    visited: { setValues: ['ash_pilgrim_road_area_01_entry', 'ash_pilgrim_road_area_01_stop_05'] },
    arrival: agArrivalEvent,
    cleared: false,
    returnedAfterClear: false,
    clearedResultId: undefined,
    clues: { setValues: ['AG01_BANNER_ORDER'] },
    keys: { setValues: [] },
    lastClueEvent: agArrivalEvent,
    lastKeyEvent: undefined,
  };

  const foldedAgBefore = getNecromanceOpeningBoard(foldedAg);
  assert.ok(foldedAgBefore);
  assert.deepEqual(foldedAgBefore.clues, ['鋳型の跡']);
  assert.equal(foldedAgBefore.clue, '鋳型の跡');
  assert.equal(foldedAgBefore.unlocked, false);
  assert.equal(foldedAgBefore.tiles.find(t => t.id === 'ash_pilgrim_road_area_01_stop_05')?.clueKnown, true);
  assert.equal(foldedAgBefore.tiles.find(t => t.id === 'ash_pilgrim_road_area_01_stop_11')?.clueKnown, false);
  assert.equal(getDefinitionRegionAreaStatus(foldedAg, 'NR_ARTISAN_GRAVEYARD', 'ARTISAN_GRAVEYARD_AREA_01').cluesCount, 0);

  // Re-observing the same clue under the new ID does not double-count or falsely unlock.
  advanceOpeningProgress(foldedAg, {
    seq: 11,
    eventId: 'EV_11',
    causeCommandId: 'C_11',
    encounterCount: null,
    kind: 'OPENING_BOARD_CLUE_FOUND',
    payload: {
      areaId: 'ASH_PILGRIM_ROAD_AREA_01',
      tileId: 'ash_pilgrim_road_area_01_stop_05',
      clueId: 'AP01_BANNER_ORDER',
    },
  });
  assert.equal(getDefinitionRegionAreaStatus(foldedAg, 'NR_ASH_PILGRIM_ROAD', 'ASH_PILGRIM_ROAD_AREA_01').cluesCount, 1);
  assert.equal(getNecromanceOpeningBoard(foldedAg)?.unlocked, false);

  // Finding the second clue unlocks the area with both normalized labels.
  advanceOpeningProgress(foldedAg, {
    seq: 12,
    eventId: 'EV_12',
    causeCommandId: 'C_12',
    encounterCount: null,
    kind: 'OPENING_BOARD_ENTERED',
    payload: {
      areaId: 'ASH_PILGRIM_ROAD_AREA_01',
      tileId: 'ash_pilgrim_road_area_01_stop_11',
      clueId: 'AP01_GATE_SIGIL',
      discoveredClue: true,
    },
  });
  const foldedAgAfter = getNecromanceOpeningBoard(foldedAg);
  assert.ok(foldedAgAfter);
  assert.deepEqual(foldedAgAfter.clues, ['鋳型の跡', '鋳型の裏口']);
  assert.equal(foldedAgAfter.clue, '鋳型の裏口');
  assert.equal(foldedAgAfter.unlocked, true);
  assert.equal(getDefinitionRegionAreaStatus(foldedAg, 'NR_ASH_PILGRIM_ROAD', 'ASH_PILGRIM_ROAD_AREA_01').cluesCount, 2);
  assert.equal(getDefinitionRegionAreaStatus(foldedAg, 'NR_ARTISAN_GRAVEYARD', 'ARTISAN_GRAVEYARD_AREA_01').cluesCount, 0);

  // 3. Folded checkpoint path (openingProgress.board with legacy DA01_* in NAMELESS_GRAVE_HILL_AREA_01)
  const foldedDa = createNecromanceGame(initial);
  const daArrivalEvent = {
    seq: 20,
    eventId: 'EV_20',
    causeCommandId: 'C_20',
    encounterCount: null,
    kind: 'OPENING_BOARD_ENTERED',
    payload: {
      areaId: 'NAMELESS_GRAVE_HILL_AREA_01',
      tileId: 'nameless_grave_hill_area_01_stop_05',
      clueId: 'DA01_BANNER_ORDER',
      discoveredClue: true,
    },
  };
  foldedDa.openingProgress!.board.activeArea = 'NAMELESS_GRAVE_HILL_AREA_01';
  (foldedDa.openingProgress!.board.definitionAreas as Record<string, unknown>).NAMELESS_GRAVE_HILL_AREA_01 = {
    sortie: 1,
    boardVersion: 'NB-AREA-BOARD-NAMELESS_GRAVE_HILL_AREA_01-1.0.0',
    path: ['nameless_grave_hill_area_01_entry', 'nameless_grave_hill_area_01_stop_05'],
    visited: { setValues: ['nameless_grave_hill_area_01_entry', 'nameless_grave_hill_area_01_stop_05'] },
    arrival: daArrivalEvent,
    cleared: false,
    returnedAfterClear: false,
    clearedResultId: undefined,
    clues: { setValues: ['DA01_BANNER_ORDER'] },
    keys: { setValues: [] },
    lastClueEvent: daArrivalEvent,
    lastKeyEvent: undefined,
  };

  const foldedDaBefore = getNecromanceOpeningBoard(foldedDa);
  assert.ok(foldedDaBefore);
  assert.deepEqual(foldedDaBefore.clues, ['墓標の跡']);
  assert.equal(foldedDaBefore.clue, '墓標の跡');
  assert.equal(foldedDaBefore.unlocked, false);
  assert.equal(foldedDaBefore.tiles.find(t => t.id === 'nameless_grave_hill_area_01_stop_05')?.clueKnown, true);
  assert.equal(foldedDaBefore.tiles.find(t => t.id === 'nameless_grave_hill_area_01_stop_11')?.clueKnown, false);
  assert.equal(getDefinitionRegionAreaStatus(foldedDa, 'NR_DEMON_ALTAR', 'DEMON_ALTAR_AREA_01').cluesCount, 0);

  // Re-observing the same clue under NG01_BANNER_ORDER does not double-count or falsely unlock.
  advanceOpeningProgress(foldedDa, {
    seq: 21,
    eventId: 'EV_21',
    causeCommandId: 'C_21',
    encounterCount: null,
    kind: 'OPENING_BOARD_CLUE_FOUND',
    payload: {
      areaId: 'NAMELESS_GRAVE_HILL_AREA_01',
      tileId: 'nameless_grave_hill_area_01_stop_05',
      clueId: 'NG01_BANNER_ORDER',
    },
  });
  assert.equal(getDefinitionRegionAreaStatus(foldedDa, 'NR_NAMELESS_GRAVE_HILL', 'NAMELESS_GRAVE_HILL_AREA_01').cluesCount, 1);
  assert.equal(getNecromanceOpeningBoard(foldedDa)?.unlocked, false);

  // Finding NG01_GATE_SIGIL unlocks the area with both normalized labels.
  advanceOpeningProgress(foldedDa, {
    seq: 22,
    eventId: 'EV_22',
    causeCommandId: 'C_22',
    encounterCount: null,
    kind: 'OPENING_BOARD_ENTERED',
    payload: {
      areaId: 'NAMELESS_GRAVE_HILL_AREA_01',
      tileId: 'nameless_grave_hill_area_01_stop_11',
      clueId: 'NG01_GATE_SIGIL',
      discoveredClue: true,
    },
  });
  const foldedDaAfter = getNecromanceOpeningBoard(foldedDa);
  assert.ok(foldedDaAfter);
  assert.deepEqual(foldedDaAfter.clues, ['墓標の跡', '墓標の裏口']);
  assert.equal(foldedDaAfter.clue, '墓標の裏口');
  assert.equal(foldedDaAfter.unlocked, true);
  assert.equal(getDefinitionRegionAreaStatus(foldedDa, 'NR_NAMELESS_GRAVE_HILL', 'NAMELESS_GRAVE_HILL_AREA_01').cluesCount, 2);
  assert.equal(getDefinitionRegionAreaStatus(foldedDa, 'NR_DEMON_ALTAR', 'DEMON_ALTAR_AREA_01').cluesCount, 0);
});

test('legacy depth-7 clue IDs in events and folded openingProgress normalize for labels, unlock, and stay area-scoped', () => {
  // 1. Event-log path (unfolded save with legacy DG02_* clue IDs in BONE_SEEDBED_AREA_02)
  const fromEvents = createNecromanceGame(initial);
  delete fromEvents.openingProgress;
  fromEvents.events.outbox.push(
    {
      seq: 1,
      eventId: 'EV_1',
      causeCommandId: 'C_1',
      encounterCount: null,
      kind: 'OPENING_BOARD_ENTERED',
      payload: { areaId: 'BONE_SEEDBED_AREA_02', tileId: 'bone_seedbed_area_02_entry' },
    },
    {
      seq: 2,
      eventId: 'EV_2',
      causeCommandId: 'C_2',
      encounterCount: null,
      kind: 'OPENING_BOARD_ENTERED',
      payload: {
        areaId: 'BONE_SEEDBED_AREA_02',
        tileId: 'bone_seedbed_area_02_stop_05',
        clueId: 'DG02_RATION_LEDGER',
        discoveredClue: true,
      },
    },
    {
      seq: 3,
      eventId: 'EV_3',
      causeCommandId: 'C_3',
      encounterCount: null,
      kind: 'OPENING_BOARD_ENTERED',
      payload: { areaId: 'BONE_SEEDBED_AREA_02', tileId: 'bone_seedbed_area_02_stop_12' },
    },
    {
      seq: 4,
      eventId: 'EV_4',
      causeCommandId: 'C_4',
      encounterCount: null,
      kind: 'OPENING_BOARD_CLUE_FOUND',
      payload: {
        areaId: 'BONE_SEEDBED_AREA_02',
        tileId: 'bone_seedbed_area_02_stop_12',
        clueId: 'DG02_STOREROOM_SEAL',
      },
    },
  );

  const eventBoard = getNecromanceOpeningBoard(fromEvents);
  assert.ok(eventBoard);
  assert.deepEqual(eventBoard.clues, ['苗床の跡', '苗床の奥']);
  assert.equal(eventBoard.clue, '苗床の奥');
  assert.equal(eventBoard.unlocked, true);
  assert.equal(eventBoard.allClues, true);
  assert.equal(eventBoard.tiles.find(t => t.id === 'bone_seedbed_area_02_stop_05')?.clueKnown, true);
  assert.equal(eventBoard.tiles.find(t => t.id === 'bone_seedbed_area_02_stop_12')?.clueKnown, true);
  assert.equal(getDefinitionRegionAreaStatus(fromEvents, 'NR_BONE_SEEDBED', 'BONE_SEEDBED_AREA_02').cluesCount, 2);
  assert.equal(getDefinitionRegionAreaStatus(fromEvents, 'NR_DIRECT_DOMAIN_GATE', 'DIRECT_DOMAIN_GATE_AREA_02').cluesCount, 0);

  // 2. Folded checkpoint path (openingProgress.board with legacy DG01_* clue ID in BONE_SEEDBED_AREA_01)
  const folded = createNecromanceGame(initial);
  const arrivalEvent = {
    seq: 10,
    eventId: 'EV_10',
    causeCommandId: 'C_10',
    encounterCount: null,
    kind: 'OPENING_BOARD_ENTERED',
    payload: {
      areaId: 'BONE_SEEDBED_AREA_01',
      tileId: 'bone_seedbed_area_01_stop_05',
      clueId: 'DG01_BANNER_ORDER',
      discoveredClue: true,
    },
  };
  folded.openingProgress!.board.activeArea = 'BONE_SEEDBED_AREA_01';
  (folded.openingProgress!.board.definitionAreas as Record<string, unknown>).BONE_SEEDBED_AREA_01 = {
    sortie: 1,
    boardVersion: 'NB-AREA-BOARD-BS01-1.0.0',
    path: ['bone_seedbed_area_01_entry', 'bone_seedbed_area_01_stop_05'],
    visited: { setValues: ['bone_seedbed_area_01_entry', 'bone_seedbed_area_01_stop_05'] },
    arrival: arrivalEvent,
    cleared: false,
    returnedAfterClear: false,
    clearedResultId: undefined,
    clues: { setValues: ['DG01_BANNER_ORDER'] },
    keys: { setValues: [] },
    lastClueEvent: arrivalEvent,
    lastKeyEvent: undefined,
  };

  const foldedBoardBefore = getNecromanceOpeningBoard(folded);
  assert.ok(foldedBoardBefore);
  assert.deepEqual(foldedBoardBefore.clues, ['苗床の跡']);
  assert.equal(foldedBoardBefore.clue, '苗床の跡');
  assert.equal(foldedBoardBefore.unlocked, false);
  assert.equal(foldedBoardBefore.tiles.find(t => t.id === 'bone_seedbed_area_01_stop_05')?.clueKnown, true);
  assert.equal(foldedBoardBefore.tiles.find(t => t.id === 'bone_seedbed_area_01_stop_11')?.clueKnown, false);
  assert.equal(getDefinitionRegionAreaStatus(folded, 'NR_DIRECT_DOMAIN_GATE', 'DIRECT_DOMAIN_GATE_AREA_01').cluesCount, 0);

  // Re-observing the same clue under the new ID does not double-count or falsely unlock.
  advanceOpeningProgress(folded, {
    seq: 11,
    eventId: 'EV_11',
    causeCommandId: 'C_11',
    encounterCount: null,
    kind: 'OPENING_BOARD_CLUE_FOUND',
    payload: {
      areaId: 'BONE_SEEDBED_AREA_01',
      tileId: 'bone_seedbed_area_01_stop_05',
      clueId: 'BS01_BANNER_ORDER',
    },
  });
  assert.equal(getDefinitionRegionAreaStatus(folded, 'NR_BONE_SEEDBED', 'BONE_SEEDBED_AREA_01').cluesCount, 1);
  assert.equal(getNecromanceOpeningBoard(folded)?.unlocked, false);

  // Finding the second clue unlocks the area with both normalized labels.
  advanceOpeningProgress(folded, {
    seq: 12,
    eventId: 'EV_12',
    causeCommandId: 'C_12',
    encounterCount: null,
    kind: 'OPENING_BOARD_ENTERED',
    payload: {
      areaId: 'BONE_SEEDBED_AREA_01',
      tileId: 'bone_seedbed_area_01_stop_11',
      clueId: 'BS01_GATE_SIGIL',
      discoveredClue: true,
    },
  });
  const foldedBoardAfter = getNecromanceOpeningBoard(folded);
  assert.ok(foldedBoardAfter);
  assert.deepEqual(foldedBoardAfter.clues, ['苗床の跡', '苗床の奥']);
  assert.equal(foldedBoardAfter.clue, '苗床の奥');
  assert.equal(foldedBoardAfter.unlocked, true);
  assert.equal(getDefinitionRegionAreaStatus(folded, 'NR_BONE_SEEDBED', 'BONE_SEEDBED_AREA_01').cluesCount, 2);
  assert.equal(getDefinitionRegionAreaStatus(folded, 'NR_DIRECT_DOMAIN_GATE', 'DIRECT_DOMAIN_GATE_AREA_01').cluesCount, 0);
});
