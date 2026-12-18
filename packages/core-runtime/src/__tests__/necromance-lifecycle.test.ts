import test from 'node:test';
import assert from 'node:assert/strict';
import { createNecromanceGame, applyNecromanceCommand, actorStats, decodeNecromanceSave, encodeNecromanceSave,
  NecromanceSaveStore, MemoryNecromanceAdapter } from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';
import { NecromanceRules as Rules } from '@necromance/cardinal-engine';
export const initial = { worldId: 'LIFECYCLE', seed: 42, rulesetVersion: 'NB-ACQUISITION-1.0.0' };
export class Run {
  s = createNecromanceGame(initial);
  send(operation: Operation) { const c = this.command(operation); this.s = applyNecromanceCommand(this.s, c).save; return c; }
  command(operation: Operation): Command { const seq = (this.s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
    return { producerId: 'PLAYER', actionSeq: seq, commandId: 'CMD_' + seq, expectedRevision: this.s.revision, operation }; }
  battle(speciesId = 'NRS_WOLF', rank: 'NORMAL' | 'ELITE' = 'NORMAL') {
    if (this.s.expedition.location === 'SAFE') { this.send({ kind: 'RECOVER' }); this.send({ kind: 'DEPART' }); }
    this.send({ kind: 'ENCOUNTER', speciesId, rank });
    let steps = 0;
    while (this.s.combat!.phase !== 'SETTLED') {
      if (++steps > 200) throw new Error('BATTLE_DID_NOT_SETTLE');
      this.send(this.s.combat!.phase === 'WAITING_INPUT' ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: this.s.combat!.participants.find(p => p.role === 'ENEMY')!.id } : { kind: 'ADVANCE' });
    }
  }
  acquire(choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'ACQUIRE') { this.send({ kind: 'ACQUIRE', opportunityId: this.s.ownership.opportunities.at(-1)!.opportunityId, choice }); }
  home() { if (this.s.expedition.location !== 'SAFE') this.send({ kind: 'RETURN' }); }
}
test('first solo victory acquires one persistent individual, then formation survives depart/return/reload', () => {
  const r = new Run(); assert.equal(r.s.ownership.ownedIds.length, 0); r.battle(); assert.equal(r.s.combat!.outcome, 'VICTORY');
  const before = r.s.progression.rewards; assert.equal(Object.values(before)[0].preAcquisitionOwnedIds.length, 0);
  r.acquire(); const id = r.s.ownership.ownedIds[0], u = structuredClone(r.s.actors.undeadById[id]); assert.equal(u.growth.xp, 0);
  r.home(); r.send({ kind: 'PREPARE', deployedIds: [id], core: 'BINDING' }); r.send({ kind: 'RECOVER' }); r.send({ kind: 'DEPART' });
  const loaded = decodeNecromanceSave(encodeNecromanceSave(r.s)); assert.deepEqual(loaded, r.s); assert.deepEqual(loaded.actors.undeadById[id], u);
  assert.deepEqual(loaded.ownership.deployedIds, [id]); assert.equal(loaded.identity.cohabitingSoulId in loaded.inventory.resourcesByOwner, false);
});
test('reward uses the pre-acquisition owned set including reserve individuals; each track gets full XP once', () => {
  const r = new Run(); r.battle(); r.acquire(); r.home(); const first = r.s.ownership.ownedIds[0]; r.battle('NRS_SHELL');
  assert.equal(r.s.combat!.outcome, 'VICTORY'); const reward = Object.values(r.s.progression.rewards).at(-1)!;
  assert.deepEqual(reward.preAcquisitionOwnedIds, [first]); assert.equal(reward.grants.length, 3);
  for (const g of reward.grants) assert.deepEqual(g.after, Rules.grantGrowth(g.before, r.s.combat!.definition.xp, r.s.progression.highestSafeDepth).growth);
  const amount = r.s.inventory.wallet.col; r.acquire(); assert.equal(r.s.actors.undeadById[r.s.ownership.ownedIds[1]].growth.xp, 0);
  assert.equal(r.s.inventory.wallet.col, amount);
  assert.deepEqual(decodeNecromanceSave(r.s).progression.rewards, r.s.progression.rewards);
});
test('same input replays its result; changed content or reused acquisition opportunity is refused without mutation', () => {
  const r = new Run(); r.battle(); const c = r.command({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities[0].opportunityId, choice: 'ACQUIRE' });
  const result = applyNecromanceCommand(r.s, c); r.s = result.save;
  assert.deepEqual(applyNecromanceCommand(r.s, c).result, result.result); assert.equal(applyNecromanceCommand(r.s, c).save, r.s);
  assert.throws(() => applyNecromanceCommand(r.s, { ...c, operation: { ...c.operation, choice: 'MATERIAL' } } as Command), /ID_CONFLICT/);
  const before = encodeNecromanceSave(r.s); assert.throws(() => r.acquire('MATERIAL'), /OPPORTUNITY_CONSUMED/); assert.equal(encodeNecromanceSave(r.s), before);
});
test('capacity twelve, ordered three slots, same species with different core IDs, and exclusive material/pass choices', () => {
  const r = new Run();
  for (let i = 0; i < 12; i++) { r.battle(); r.acquire(); r.home(); }
  assert.equal(new Set(r.s.ownership.ownedIds.map(id => r.s.actors.undeadById[id].coreId)).size, 12);
  const ids = r.s.ownership.ownedIds.slice(0, 3); r.send({ kind: 'PREPARE', deployedIds: ids, core: 'DOMINION' });
  for (const deployedIds of [[ids[0], ids[0]], r.s.ownership.ownedIds.slice(0, 4)]) assert.throws(() => r.send({ kind: 'PREPARE', deployedIds, core: 'DOMINION' }), /INVALID_FORMATION/);
  r.battle(); assert.throws(() => r.acquire(), /OWNERSHIP_FULL/); r.acquire('MATERIAL'); assert.equal(r.s.inventory.wallet.researchRemnants, 1); r.home();
  r.battle(); r.acquire('PASS'); assert.equal(r.s.inventory.wallet.researchRemnants, 1);
});
test('release requires confirmation, reserve, favorite protection and another owned individual; IDs never return', () => {
  const r = new Run(); r.battle(); r.acquire(); r.home(); const id = r.s.ownership.ownedIds[0];
  assert.throws(() => r.send({ kind: 'RELEASE', individualId: id, confirmedId: id }), /RELEASE_PROTECTED/);
  r.battle(); r.acquire(); r.home(); r.send({ kind: 'FAVORITE', individualId: id, value: true });
  assert.throws(() => r.send({ kind: 'RELEASE', individualId: id, confirmedId: id }), /RELEASE_PROTECTED/);
  r.send({ kind: 'FAVORITE', individualId: id, value: false }); r.send({ kind: 'RELEASE', individualId: id, confirmedId: id });
  r.battle(); r.acquire(); assert.ok(!r.s.ownership.ownedIds.includes(id)); assert.ok(r.s.actors.releasedIds.includes(id));
});
test('prepare/catch-up/recover cannot occur in the field; return alone grants neither safety progress nor healing', () => {
  const r = new Run(); r.send({ kind: 'DEPART' });
  assert.throws(() => r.send({ kind: 'RECOVER' }), /SAFE_POINT_REQUIRED/); r.home(); assert.equal(r.s.progression.highestSafeDepth, 0);
  r.battle(); r.acquire(); const id = r.s.ownership.ownedIds[0]; r.home();
  const hp = r.s.inventory.resourcesByOwner[r.s.identity.protagonistId].hp; r.send({ kind: 'CATCH_UP', individualId: id });
  assert.equal(r.s.actors.undeadById[id].growth.level, 2); assert.equal(r.s.inventory.resourcesByOwner[r.s.identity.protagonistId].hp, hp);
  assert.deepEqual(actorStats(decodeNecromanceSave(r.s), id), actorStats(r.s, id));
});
test('codec refuses unknown versions/fields, altered resources/history/origin, authoring/legacy data and non-JSON', () => {
  const r = new Run(); r.battle(); r.acquire();
  const mutations: ((s: NecromanceSave) => void)[] = [s => { s.rules.rulesetVersion = '1.7.0'; }, s => { s.inventory.wallet.col++; },
    s => { s.actors.undeadById[s.ownership.ownedIds[0]].growth.level++; }, s => { (s as any).extra = true; }, s => { (s.ownership.opportunities[0] as any).sourceId = 'PERSON'; }];
  for (const mutate of mutations) { const s = structuredClone(r.s); mutate(s); assert.throws(() => decodeNecromanceSave(s)); }
  for (const bad of [{ version: 2 }, { kind: 'AUTHORING_ONLY_NOT_SAVE' }, { x: undefined }, NaN, new Date()]) assert.throws(() => decodeNecromanceSave(bad));
});
test('store commits before observation, preserves three backups/raw archives, and reload matches the accepted revision', async () => {
  const adapter = new MemoryNecromanceAdapter(); let observed = 0;
  const store = new NecromanceSaveStore(adapter, () => { observed++; throw new Error('listener failure'); }); await store.start(initial);
  const r = new Run(); for (const op of [{ kind: 'DEPART' }, { kind: 'RETURN' }, { kind: 'RECOVER' }] as Operation[]) { const c = r.send(op); await store.dispatch(c); }
  assert.equal(observed, 4); assert.equal(adapter.backend.record.backups.length, 3);
  const original = store.exportOriginal();
  assert.equal(original, encodeNecromanceSave(r.s));
  const changed = JSON.parse(original) as NecromanceSave;
  changed.inventory.wallet.col++;
  await assert.rejects(store.import(JSON.stringify(changed)), /SAVE_REPLAY_MISMATCH/);
  assert.equal(store.exportOriginal(), original);
  await store.restoreBackup(0); assert.equal(adapter.backend.record.archives[0].raw, original);
  const loaded = new NecromanceSaveStore(adapter); await loaded.load(); assert.deepEqual(loaded.snapshot(), store.snapshot());
});
test('failed save and concurrent writer preserve last durable state and never publish candidate results', async () => {
  const adapter = new MemoryNecromanceAdapter(), a = new NecromanceSaveStore(adapter), b = new NecromanceSaveStore(adapter); await a.start(initial); await b.load();
  const c = new Run().command({ kind: 'DEPART' }); await a.dispatch(c);
  await assert.rejects(b.dispatch({ ...c, commandId: 'OTHER' }), /STORAGE_CONFLICT/); assert.equal(b.snapshot().revision, 0);
  await assert.rejects(b.dispatch(c), /STORE_STOPPED/); await b.load(); assert.equal(b.snapshot().revision, 1);
  let notifications = 0;
  const failing = new NecromanceSaveStore({ read: () => adapter.read(), compareAndSwap: async () => { throw new Error('QUOTA'); } }, () => notifications++);
  await failing.load(); const s = failing.snapshot(); const next = { ...c, commandId: 'NEXT', actionSeq: 2, expectedRevision: 1, operation: { kind: 'RETURN' } as Operation };
  await assert.rejects(failing.dispatch(next), /QUOTA/); assert.deepEqual(failing.snapshot(), s); assert.equal(notifications, 0);
});

test('history shares old records but isolates branches, live state and new event IDs', () => {
  const r = new Run();
  r.send({ kind: 'PREPARE', deployedIds: [], core: 'BINDING' });
  r.send({ kind: 'DEPART' });
  const before = r.s, original = structuredClone(before);
  const command = r.command({ kind: 'RETURN' });
  const { save, result } = applyNecromanceCommand(before, command);
  assert.deepEqual(before, original);
  assert.notEqual(save.actors, before.actors);
  assert.equal(save.receipts.commands[0], before.receipts.commands[0]);
  assert.ok(before.events.outbox.length);
  assert.equal(save.events.outbox[0], before.events.outbox[0]);
  assert.equal(save.receipts.byProducer.PLAYER.entries[1], before.receipts.byProducer.PLAYER.entries[1]);
  assert.deepEqual(result.eventIds, save.events.outbox.slice(before.events.outbox.length).map(e => e.eventId));
  result.eventIds.push('EXTERNAL');
  assert.deepEqual(applyNecromanceCommand(before, command).save, save);
  const other = { ...command, producerId: 'OTHER', actionSeq: 1, expectedRevision: save.revision };
  assert.throws(() => applyNecromanceCommand(save, other), /ID_CONFLICT/);
  assert.deepEqual(decodeNecromanceSave(save), save);
});

test('normal store starts, persists multiple commands and reloads with three backups', async () => {
  const adapter = new MemoryNecromanceAdapter();
  const store = new NecromanceSaveStore(adapter);
  const r = new Run();
  await store.start(initial);
  for (const kind of ['RECOVER', 'DEPART', 'RETURN', 'RECOVER'] as const) {
    await store.dispatch(r.send({ kind }));
  }
  assert.equal((await adapter.read()).backups.length, 3);
  assert.deepEqual(await new NecromanceSaveStore(adapter).load(), r.s);
});

test('save node budget counts the root and rejects exactly one node over the limit', async () => {
  const { strictJson } = await import('../necromance/NecromanceValidation.js');
  const row = Array(999).fill(null);
  const data = Array(1999).fill(row);
  data.push(Array(998).fill(null));
  assert.doesNotThrow(() => strictJson(data));
  data.push(null);
  assert.throws(() => strictJson(data), /JSON_BUDGET/);
});
