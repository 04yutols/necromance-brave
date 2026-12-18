import test from 'node:test';
import assert from 'node:assert/strict';
import { NECROMANCE_LATEST_EXECUTION_VERSION as latest, SeededPRNG } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, MemoryNecromanceAdapter,
  NecromanceSaveStore, projectNecromanceResults, type NecromanceSave, type Operation } from '../index.js';
import { rebuildOpeningProgress, advanceOpeningProgress } from '../narrative/NecromanceOpeningRuntime.js';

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
