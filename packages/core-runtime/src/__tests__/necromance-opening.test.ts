import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NECROMANCE_OPENING_VERSION, NecromanceRules as F, NecromanceExecutionRules as R, canonicalJson } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand, getNecromanceOpeningProgress, abilityUnavailable, encodeNecromanceSave, decodeNecromanceSave,
  MemoryNecromanceAdapter, NecromanceSaveStore } from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';
const initial = { worldId: 'OPENING_TEST', seed: 42, rulesetVersion: NECROMANCE_OPENING_VERSION };
class Run {
  s = createNecromanceGame(initial);
  command(operation: Operation): Command { const seq = (this.s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1; return { producerId: 'PLAYER', actionSeq: seq, commandId: 'INPUT_' + seq, expectedRevision: this.s.revision, operation }; }
  send(operation: Operation) { const command = this.command(operation); this.s = applyNecromanceCommand(this.s, command).save; return command; }
  move(destinationId: string) { return this.send({ kind: 'OPENING_MOVE', destinationId }); }
  investigate(investigationId: string) { return this.send({ kind: 'OPENING_INVESTIGATE', investigationId }); }
  fight(definitionId: string, attackOnly = false) {
    this.send({ kind: 'OPENING_ENCOUNTER', definitionId }); let actions = 0;
    while (this.s.combat!.phase !== 'SETTLED') {
      if (++actions > 300) throw new Error('TEST_BATTLE_NON_TERMINATION');
      const s = this.s, b = s.combat!, hero = s.identity.protagonistId, enemy = b.participants.find(p => p.role === 'ENEMY')!.id, intent = b.control!.enemyIntent;
      let abilityId = 'NRA_HERO_ATTACK', targetId = enemy;
      if (!attackOnly && intent && b.count >= b.control!.interruptImmuneUntil && !abilityUnavailable(s, hero, 'NRA_BIND', enemy)) abilityId = 'NRA_BIND';
      else if (!attackOnly && intent && !abilityUnavailable(s, hero, 'NRA_HERO_GUARD', intent.targetId)) { abilityId = 'NRA_HERO_GUARD'; targetId = intent.targetId; }
      else if (!attackOnly && !abilityUnavailable(s, hero, 'NRA_HERO_BREAK', enemy) && s.inventory.resourcesByOwner[hero].sp >= 35) abilityId = 'NRA_HERO_BREAK';
      else if (!attackOnly && intent?.targetId === hero && intent.resolveAt <= b.count + R.wait(F.ability('NRA_HERO_ATTACK').nextWait, b.participants[0].stats.agi)) { abilityId = 'NRA_HERO_DEFEND'; targetId = hero; }
      this.send(b.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : { kind: 'ACT', abilityId, targetId });
    }
  }
  begin() { this.send({ kind: 'OPENING_BEGIN' }); this.move('D1_ENTRY'); }
  first(choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'PASS') {
    this.begin(); this.fight('NBO_ENCOUNTER_FIRST'); assert.equal(this.s.combat!.outcome, 'VICTORY');
    return this.send({ kind: 'ACQUIRE', opportunityId: this.s.story!.firstOpportunityId!, choice });
  }
  street(choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'PASS') {
    this.first(choice); this.move('D1_SAFE'); this.send({ kind: 'TRAIN', lessonId: 'HERO' });
    this.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
    this.send({ kind: 'RECOVER' }); this.move('D1_STREET'); this.investigate('SURVEY_STREET');
  }
  guardian() { this.street(); this.move('D1_GATE'); this.fight('NBO_ENCOUNTER_GUARDIAN'); assert.equal(this.s.combat!.outcome, 'VICTORY'); }
}
const rejectsUnchanged = (r: Run, operation: Operation, message: RegExp) => { const before = canonicalJson(r.s); assert.throws(() => r.send(operation), message); assert.equal(canonicalJson(r.s), before); };

test('opening uses a separate schema, one body, no initial undead, and a pure known-state reader', () => {
  const r = new Run(), before = encodeNecromanceSave(r.s), view = getNecromanceOpeningProgress(r.s);
  assert.equal(r.s.schemaVersion, '1.1.0'); assert.equal(view.location.depth, null); assert.equal(view.canBegin, true);
  assert.deepEqual(view.knownResults, []); assert.deepEqual(view.moves, []); assert.deepEqual(view.investigations, []);
  assert.deepEqual(Object.keys(r.s.knowledge!.factsByViewer[r.s.identity.protagonistId]), ['NB_FACT_BOUND_FRIEND']);
  assert.equal(r.s.identity.cohabitingSoulId in r.s.inventory.resourcesByOwner, false); assert.deepEqual(r.s.ownership.ownedIds, []);
  assert.equal(encodeNecromanceSave(r.s), before); assert.equal(view.narrativePackageAvailable, false); assert.equal(r.s.progression.formLearning, null);
  assert.throws(() => createNecromanceGame({ ...initial, purpose: 'AUDIT' }), /INVALID_PURPOSE/);
});
test('route gates and exact operations reject teleportation, unqualified encounters and forged story fields', () => {
  const r = new Run(); rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_GATE' }, /ROUTE_NOT_CONNECTED/);
  rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' }, /STORY_PREREQUISITE_REQUIRED/);
  rejectsUnchanged(r, { kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' }, /OPENING_ROUTE_OPERATION_REQUIRED/);
  rejectsUnchanged(r, { kind: 'DEPART' }, /OPENING_ROUTE_OPERATION_REQUIRED/);
  rejectsUnchanged(r, { kind: 'OPENING_BEGIN', ownerId: 'CPU' } as any, /INVALID_SHAPE/);
  r.begin(); rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' }, /STORY_PREREQUISITE_REQUIRED/);
  rejectsUnchanged(r, { kind: 'OPENING_INVESTIGATE', investigationId: 'OBSERVE_REMAINS' }, /WRONG_STORY_LOCATION/);
});
test('each first-body choice has one result and reaches the preparation point without requiring an individual', () => {
  for (const choice of ['ACQUIRE', 'MATERIAL', 'PASS'] as const) {
    const r = new Run(), c = r.first(choice), hero = r.s.identity.protagonistId, hp = r.s.inventory.resourcesByOwner[hero].hp;
    const before = encodeNecromanceSave(r.s), repeated = applyNecromanceCommand(r.s, c); assert.equal(repeated.save, r.s); assert.equal(encodeNecromanceSave(repeated.save), before);
    assert.equal(r.s.ownership.ownedIds.length, choice === 'ACQUIRE' ? 1 : 0); assert.equal(r.s.inventory.wallet.researchRemnants, choice === 'MATERIAL' ? 1 : 0);
    assert.equal(Object.values(r.s.progression.rewards).length, 1); assert.equal(r.s.progression.hero.level, 2);
    assert.equal(r.s.story!.results.NBO_DECIDE.causeCommandId, c.commandId);
    r.move('D1_SAFE'); assert.equal(r.s.expedition.location, 'SAFE'); assert.equal(r.s.inventory.resourcesByOwner[hero].hp, hp);
    assert.equal(r.s.progression.highestSafeDepth, 1); assert.ok(r.s.story!.results.NBO_PREPARE);
    assert.deepEqual(decodeNecromanceSave(r.s), r.s);
  }
});
test('pending body decisions and active CTB prevent movement, while acknowledgement cannot commit a result', () => {
  const r = new Run(); r.begin(); r.send({ kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' });
  rejectsUnchanged(r, { kind: 'RETURN' }, /COMBAT_ACTIVE/); rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'B0' }, /COMBAT_ACTIVE/);
  rejectsUnchanged(r, { kind: 'OPENING_ACKNOWLEDGE', resultId: 'FAKE_RESULT' }, /UNKNOWN_VISIBLE_RESULT/);
  r.send({ kind: 'RETREAT' }); r.fight('NBO_ENCOUNTER_FIRST');
  rejectsUnchanged(r, { kind: 'RETURN' }, /ACQUISITION_CHOICE_REQUIRED/);
  assert.equal(r.s.story!.results.NBO_DECIDE, undefined);
});
test('the guardian grants normal growth once but no body, material, remnant knowledge or first contact', () => {
  const r = new Run(); r.guardian(); const encounterId = r.s.combat!.encounterId;
  assert.equal(r.s.ownership.opportunities.some(o => o.encounterId === encounterId), false);
  assert.equal(Object.values(r.s.progression.rewards).length, 2); assert.equal(r.s.inventory.wallet.researchRemnants, 0);
  assert.ok(r.s.story!.results.NBO_GUARDIAN); assert.equal(r.s.story!.results.NBO_REMNANT, undefined);
  assert.equal(r.s.story!.results.NBO_BANDIT, undefined); assert.equal('NB_FACT_REMNANT' in r.s.knowledge!.factsByViewer[r.s.identity.protagonistId], false);
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_GUARDIAN' }, /STORY_ENCOUNTER_COMPLETE/);
  rejectsUnchanged(r, { kind: 'ACQUIRE', opportunityId: r.s.story!.encounters[encounterId].opportunityId ?? 'MISSING', choice: 'MATERIAL' }, /OPPORTUNITY_CONSUMED/);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
test('observation, contact, passage and return require distinct personal actions and survive checkpoint replay', () => {
  const r = new Run(); r.guardian(); const before = structuredClone(r.s.inventory), growth = structuredClone(r.s.progression);
  rejectsUnchanged(r, { kind: 'OPENING_INVESTIGATE', investigationId: 'LOOK_AROUND' }, /STORY_PREREQUISITE_REQUIRED/);
  rejectsUnchanged(r, { kind: 'OPENING_INVESTIGATE', investigationId: 'CONFIRM_PASSAGE' }, /STORY_PREREQUISITE_REQUIRED/);
  assert.deepEqual(getNecromanceOpeningProgress(r.s).investigations.map(x => x.id), ['OBSERVE_REMAINS']);
  const observe = r.investigate('OBSERVE_REMAINS'); r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
  assert.equal(r.s.story!.results.NBO_BANDIT, undefined);
  const resultId = r.s.story!.results.NBO_REMNANT.resultId;
  r.send({ kind: 'OPENING_ACKNOWLEDGE', resultId }); r.send({ kind: 'OPENING_ACKNOWLEDGE', resultId });
  assert.deepEqual(r.s.presentation!.acknowledgedResultIds, [resultId]);
  const contact = r.investigate('LOOK_AROUND'); assert.notEqual(contact.commandId, observe.commandId);
  r.investigate('CONFIRM_PASSAGE'); assert.equal(getNecromanceOpeningProgress(r.s).complete, false);
  r.send({ kind: 'RETURN' }); assert.equal(getNecromanceOpeningProgress(r.s).complete, true);
  assert.equal(r.s.expedition.siteId, 'B0'); assert.deepEqual(r.s.inventory, before); assert.deepEqual(r.s.progression, growth);
  assert.equal('chapterComplete' in r.s.story!, false); assert.equal(r.s.expedition.depth, 1);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
test('early return and retry retain knowledge and resources without inventing a completed loop or a safe-depth reward', () => {
  const r = new Run(); r.begin(); const resources = structuredClone(r.s.inventory);
  r.send({ kind: 'RETURN' }); assert.equal(getNecromanceOpeningProgress(r.s).complete, false); assert.equal(r.s.story!.results.NBO_RETURN, undefined);
  assert.equal(r.s.progression.highestSafeDepth, 0); assert.deepEqual(r.s.inventory, resources); assert.ok(r.s.story!.results.NBO_EDGE);
  r.move('D1_ENTRY'); r.fight('NBO_ENCOUNTER_FIRST', true); assert.equal(r.s.combat!.outcome, 'DEFEAT');
  assert.equal(r.s.expedition.siteId, 'B0'); assert.equal(r.s.story!.results.NBO_FIRST, undefined); assert.equal(r.s.story!.firstOpportunityId, null);
  assert.equal(r.s.inventory.resourcesByOwner[r.s.identity.protagonistId].hp, 0);
  rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' }, /RECOVERY_REQUIRED/);
  r.send({ kind: 'RECOVER' }); r.move('D1_ENTRY'); r.fight('NBO_ENCOUNTER_FIRST'); assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(Object.values(r.s.story!.encounters).filter(e => e.outcome === 'DEFEAT').length, 1);
});
test('repeat exploration yields distinct same-species individuals and reserve growth, without repeating the first story result', () => {
  const r = new Run(); r.street('ACQUIRE'); const first = r.s.ownership.ownedIds[0], firstResult = structuredClone(r.s.story!.results.NBO_FIRST);
  r.move('D1_SAFE'); r.send({ kind: 'RECOVER' }); r.move('D1_ENTRY'); r.fight('NBO_ENCOUNTER_WOLF_REVISIT');
  const reward = Object.values(r.s.progression.rewards).at(-1)!; assert.deepEqual(reward.preAcquisitionOwnedIds, [first]); assert.equal(reward.grants.length, 3);
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'ACQUIRE' });
  const ids = r.s.ownership.ownedIds; assert.equal(ids.length, 2); assert.notEqual(ids[0], ids[1]); assert.notEqual(r.s.actors.undeadById[ids[0]].coreId, r.s.actors.undeadById[ids[1]].coreId);
  assert.deepEqual(r.s.story!.results.NBO_FIRST, firstResult); r.move('D1_SAFE');
  r.send({ kind: 'PREPARE', deployedIds: [ids[1]], core: 'WARD' }); assert.deepEqual(decodeNecromanceSave(r.s).ownership.deployedIds, [ids[1]]);
});
test('codec refuses changed ownership, observations, sites, history, fields and schema even after a caller recomputes JSON', () => {
  const r = new Run(); r.guardian(); r.investigate('OBSERVE_REMAINS');
  const mutations = [
    (s: NecromanceSave) => { s.story!.results.NBO_REMNANT.ownerId = 'CPU'; },
    (s: NecromanceSave) => { s.knowledge!.factsByViewer[s.identity.protagonistId].NB_FACT_REMNANT.sourceResultId = 'FAKE'; },
    (s: NecromanceSave) => { s.expedition.siteId = 'B0'; },
    (s: NecromanceSave) => { s.receipts.commands.pop(); },
    (s: NecromanceSave) => { s.presentation!.acknowledgedResultIds.push('HIDDEN'); },
    (s: NecromanceSave) => { (s.story as any).soulLifetime = 0; },
    (s: NecromanceSave) => { s.schemaVersion = '1.0.0'; },
  ];
  for (const mutate of mutations) { const changed = structuredClone(r.s); mutate(changed); assert.throws(() => decodeNecromanceSave(canonicalJson(changed))); }
});
test('new opening version does not implicitly upgrade old executions or accept the unbaked design as a save', () => {
  for (const rulesetVersion of ['NB-ACQUISITION-1.0.0', 'NB-CTB-1.0.0', 'NB-FORM-1.0.0', 'NB-AUDIT-1.0.0']) {
    const s = createNecromanceGame({ ...initial, rulesetVersion }), r = new Run(); r.s = s;
    assert.equal(s.schemaVersion, '1.0.0'); assert.equal(s.story, undefined);
    rejectsUnchanged(r, { kind: 'OPENING_BEGIN' }, /CAPABILITY_UNAVAILABLE/);
    rejectsUnchanged(r, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_VERSION }, /UNSUPPORTED_UPGRADE/);
    assert.deepEqual(decodeNecromanceSave(s), s);
  }
  assert.throws(() => decodeNecromanceSave(JSON.parse(readFileSync(new URL('../../../../docs/specs/necromance_opening_story_design.json', import.meta.url), 'utf8'))));
});
test('opening store publishes knowledge only after durable CAS and retains old originals during restoration', async () => {
  const adapter = new MemoryNecromanceAdapter(); let observed = 0;
  const store = new NecromanceSaveStore(adapter, () => { observed++; }); await store.start(initial);
  const r = new Run(), begin = r.send({ kind: 'OPENING_BEGIN' }); await store.dispatch(begin);
  const loaded = new NecromanceSaveStore(adapter); await loaded.load(); assert.deepEqual(loaded.snapshot(), r.s); assert.equal(observed, 2);
  const raw = store.exportOriginal(); await store.restoreBackup(0); assert.equal(adapter.backend.record.archives.at(-1)!.raw, raw);
  assert.equal(store.snapshot().story!.results.NBO_BEGIN, undefined);
});
test('opening save failures and concurrent owners never publish uncommitted story results', async () => {
  const adapter = new MemoryNecromanceAdapter(), a = new NecromanceSaveStore(adapter), b = new NecromanceSaveStore(adapter); await a.start(initial); await b.load();
  const c = new Run().command({ kind: 'OPENING_BEGIN' }); await a.dispatch(c);
  await assert.rejects(b.dispatch({ ...c, commandId: 'OTHER_INPUT' }), /STORAGE_CONFLICT/); assert.equal(b.snapshot().story!.results.NBO_BEGIN, undefined);
  let observed = 0; const failing = new NecromanceSaveStore({ read: () => adapter.read(), compareAndSwap: async () => { throw new Error('QUOTA'); } }, () => observed++); await failing.load();
  const state = failing.snapshot(), operation: Operation = { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' };
  await assert.rejects(failing.dispatch({ ...c, operation, actionSeq: 2, commandId: 'NEXT_INPUT', expectedRevision: state.revision }), /QUOTA/);
  assert.deepEqual(failing.snapshot(), state); assert.equal(observed, 0); await assert.rejects(failing.dispatch(c), /STORE_STOPPED/);
});
test('reading known progress never exposes a future contact name, count or result or changes gameplay', () => {
  const r = new Run(); r.guardian(); r.investigate('OBSERVE_REMAINS'); const before = encodeNecromanceSave(r.s);
  for (let i = 0; i < 3; i++) {
    const view = getNecromanceOpeningProgress(r.s);
    assert.deepEqual(view.investigations, [{ id: 'LOOK_AROUND', label: '周囲を見渡す' }]);
    assert.doesNotMatch(JSON.stringify(view), /BANDIT|首領|盗賊/);
  }
  assert.equal(encodeNecromanceSave(r.s), before);
  r.investigate('LOOK_AROUND'); assert.ok(getNecromanceOpeningProgress(r.s).knownResults.some(r => r.eventId === 'NBO_BANDIT'));
});
test('naturally dispersed individual cannot reenter the same expedition and reconstructs with the same core at a safe point', () => {
  const r = new Run(); r.street('ACQUIRE'); r.move('D1_SAFE'); const id = r.s.ownership.ownedIds[0], coreId = r.s.actors.undeadById[id].coreId;
  r.send({ kind: 'PREPARE', deployedIds: [id], core: 'DOMINION' }); r.send({ kind: 'RECOVER' });
  r.move('D1_STREET'); r.move('D1_GATE'); r.send({ kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_GUARDIAN' });
  const expeditionId = r.s.expedition.id; let iterations = 0;
  while (!r.s.actors.undeadById[id].dispersedExpeditionId && r.s.combat!.phase !== 'SETTLED') {
    assert.ok(++iterations < 100); r.send(r.s.combat!.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : { kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: r.s.identity.protagonistId });
  }
  assert.equal(r.s.actors.undeadById[id].dispersedExpeditionId, expeditionId);
  rejectsUnchanged(r, { kind: 'RECONSTRUCT', individualId: id }, /SAFE_POINT_REQUIRED/);
  while (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
  r.send({ kind: 'RETREAT' }); r.move('D1_STREET'); r.move('D1_SAFE');
  assert.equal(r.s.inventory.resourcesByOwner[id].hp, 0); r.send({ kind: 'RECONSTRUCT', individualId: id });
  assert.equal(r.s.actors.undeadById[id].coreId, coreId); assert.equal(r.s.actors.undeadById[id].dispersedExpeditionId, null);
  r.move('D1_STREET'); assert.notEqual(r.s.expedition.id, expeditionId);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
