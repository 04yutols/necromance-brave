import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalJson, NECROMANCE_NARRATIVE_VERSION as V } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand, projectNecromanceStory as project, decodeNecromanceSave, encodeNecromanceSave, MemoryNecromanceAdapter, NecromanceSaveStore } from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';
const input = { worldId: 'NARRATIVE_TEST', seed: 42, rulesetVersion: V };
const command = (s: NecromanceSave, operation: Operation): Command => { const seq = (s.receipts.byProducer.TEST?.highWater ?? 0) + 1; return { producerId: 'TEST', actionSeq: seq, commandId: 'T_' + seq, expectedRevision: s.revision, operation }; };
const send = (s: NecromanceSave, operation: Operation) => applyNecromanceCommand(s, command(s, operation)).save;
const fixture = () => decodeNecromanceSave(JSON.parse(readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb3-02-2026-11-05/save-opening-guardian.json', import.meta.url), 'utf8')));
function narrativeFixture() {
  const old = fixture(); let s = createNecromanceGame({ ...old.receipts.initial, rulesetVersion: V });
  for (const c of old.receipts.commands) s = applyNecromanceCommand(s, c).save; return s;
}
function gameplay(s: NecromanceSave) { const { presentation, revision, receipts, ...rest } = s; return canonicalJson(rest); }
test('new story version exposes only the personally observed intro, without writes or future identities/counts', () => {
  const s = createNecromanceGame(input), before = encodeNecromanceSave(s), view = project(s, 'HISTORY');
  assert.equal(s.schemaVersion, '1.2.0'); assert.deepEqual(view.entries.map(e => e.sceneId), ['NBO_TEXT_BEGIN']); assert.equal(view.unreadCount, 1);
  assert.doesNotMatch(JSON.stringify(view), /盗賊|首領|飛空艇|REMNANT|BANDIT|WATCHER/); assert.equal(view.cursor, null); assert.equal(encodeNecromanceSave(s), before);
  assert.equal(s.identity.cohabitingSoulId in s.inventory.resourcesByOwner, false); assert.equal(s.progression.formLearning, null);
});
test('cursor, close, resume, fast and skip preserve gameplay and exactly replay with idempotent retries', () => {
  let s = createNecromanceGame(input); const id = project(s).entries[0].entryId, before = gameplay(s);
  s = send(s, { kind: 'STORY_OPEN', entryId: id, pageIndex: 0 }); s = send(s, { kind: 'STORY_NEXT' });
  assert.equal(project(s).cursor!.pageIndex, 1); s = decodeNecromanceSave(encodeNecromanceSave(s));
  s = send(s, { kind: 'STORY_CLOSE' }); s = send(s, { kind: 'STORY_OPEN', entryId: id, pageIndex: null }); assert.equal(project(s).cursor!.pageIndex, 1);
  s = send(s, { kind: 'STORY_SET_MODE', mode: 'FAST' }); const c = command(s, { kind: 'STORY_SKIP', entryId: id });
  const result = applyNecromanceCommand(s, c); s = result.save; assert.deepEqual(result.result.eventIds, []); assert.equal(applyNecromanceCommand(s, c).save, s);
  assert.equal(project(s).unreadCount, 0); assert.equal(project(s).entries.length, 0); assert.equal(project(s, 'HISTORY').entries[0].skipped, true);
  assert.equal(gameplay(s), before); assert.deepEqual(decodeNecromanceSave(s), s);
});
test('forged future entries, invalid pages, unknown mode and injected viewer/knowledge fail without writes', () => {
  const s = createNecromanceGame(input), id = project(s).entries[0].entryId, before = encodeNecromanceSave(s);
  for (const op of [{ kind: 'STORY_OPEN', entryId: 'FUTURE', pageIndex: 0 }, { kind: 'STORY_SKIP', entryId: 'FUTURE' },
    { kind: 'STORY_OPEN', entryId: id, pageIndex: -1 }, { kind: 'STORY_OPEN', entryId: id, pageIndex: 999 }, { kind: 'STORY_OPEN', entryId: id, pageIndex: '0' },
    { kind: 'STORY_SET_MODE', mode: 'UNKNOWN' }, { kind: 'STORY_NEXT' }, { kind: 'STORY_CLOSE', knownFacts: ['NB_FACT_REMNANT'] }]) assert.throws(() => send(s, op as any));
  assert.equal(encodeNecromanceSave(s), before);
});
test('guardian warning is observed only from actual heavy preparation; victory does not reveal observation/contact', () => {
  const s = narrativeFixture(), view = project(s, 'HISTORY');
  assert.ok(view.entries.some(e => e.sceneId === 'NBO_TEXT_GUARDIAN_BEFORE')); assert.ok(view.entries.some(e => e.sceneId === 'NBO_TEXT_GUARDIAN_AFTER'));
  const warning = s.presentation!.narrative!.entries.find(e => e.sceneId === 'NBO_TEXT_GUARDIAN_BEFORE')!;
  const c = s.receipts.commands[warning.observedAtRevision - 1]; const events = s.events.outbox.filter(e => e.causeCommandId === c.commandId);
  assert.ok(events.some(e => e.kind === 'ENEMY_PREPARED' && e.payload.kind === 'HEAVY'));
  assert.doesNotMatch(JSON.stringify(view), /盗賊|首領|飛空艇|NBO_TEXT_REMNANT|NBO_NOTICE_REMNANT|NBO_TEXT_BANDIT/);
  assert.ok(!view.entries.some(e => e.sceneId.includes('ACQUIRED'))); assert.ok(view.entries.some(e => e.sceneId === 'NBO_TEXT_PASS'));
});
test('observation, contact and return reveal separate entries; reads cannot grant story knowledge or rewards', () => {
  let s = narrativeFixture(); const money = s.inventory.wallet.col, rewards = Object.keys(s.progression.rewards).length;
  s = send(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'OBSERVE_REMAINS' }); const n = project(s, 'HISTORY');
  assert.ok(n.entries.some(e => e.sceneId === 'NBO_NOTICE_REMNANT')); assert.doesNotMatch(JSON.stringify(n), /盗賊|首領|飛空艇/);
  s = send(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'LOOK_AROUND' }); assert.match(JSON.stringify(project(s, 'HISTORY')), /盗賊団の首領/);
  s = send(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'CONFIRM_PASSAGE' }); s = send(s, { kind: 'RETURN' });
  assert.equal(s.inventory.wallet.col, money); assert.equal(Object.keys(s.progression.rewards).length, rewards);
  assert.ok(project(s, 'HISTORY').entries.some(e => e.sceneId === 'NBO_TEXT_RETURN_SOLO'));
  const before = gameplay(s); for (const e of project(s, 'HISTORY').entries) s = send(s, { kind: 'STORY_SKIP', entryId: e.entryId }); assert.equal(gameplay(s), before);
});
test('published opening save stays unchanged; explicit safe upgrade reconstructs original observed context', () => {
  let old = fixture(); const original = encodeNecromanceSave(old), projected = project(old, 'HISTORY'); assert.equal(encodeNecromanceSave(old), original);
  assert.throws(() => send(old, { kind: 'STORY_OPEN', entryId: projected.entries[0].entryId, pageIndex: 0 }), /NARRATIVE_RUNTIME_REQUIRED/);
  assert.throws(() => send(old, { kind: 'UPGRADE_EXECUTION', rulesetVersion: V }), /SAFE_POINT_REQUIRED/);
  old = send(old, { kind: 'RETURN' }); const upgraded = send(old, { kind: 'UPGRADE_EXECUTION', rulesetVersion: V });
  assert.equal(upgraded.schemaVersion, '1.2.0'); assert.deepEqual(upgraded.story, old.story); assert.deepEqual(upgraded.events, old.events);
  assert.deepEqual(project(upgraded, 'HISTORY').entries, project(old, 'HISTORY').entries); assert.deepEqual(decodeNecromanceSave(upgraded), upgraded);
});
test('tampered presentation/package/cursor cannot pass full save replay', () => {
  const s = narrativeFixture(); for (const edit of [(v: any) => v.presentation.narrative.packageDigest = '0'.repeat(64),
    (v: any) => v.presentation.narrative.entries[0].sceneId = 'NBO_TEXT_BANDIT', (v: any) => v.presentation.narrative.seenPages.FORGED = [0]]) {
    const v = structuredClone(s); edit(v); assert.throws(() => decodeNecromanceSave(v), /SAVE_REPLAY_MISMATCH/);
  }
});
test('historical ownership branch stays fixed after a later normal acquisition', () => {
  let s = narrativeFixture(); const preparation = project(s, 'HISTORY').entries.filter(e => e.sceneId.startsWith('NBO_TEXT_PREPARE'));
  s = send(s, { kind: 'RETURN' }); s = send(s, { kind: 'RECOVER' }); s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = send(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_WOLF_REVISIT' });
  let limit = 0; while (s.combat!.phase !== 'SETTLED') {
    assert.ok(++limit < 100); const b = s.combat!, enemy = b.participants.find(p => p.role === 'ENEMY')!.id;
    s = send(s, b.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });
  }
  assert.equal(s.combat!.outcome, 'VICTORY'); s = send(s, { kind: 'ACQUIRE', opportunityId: s.ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'ACQUIRE' });
  assert.equal(s.ownership.ownedIds.length, 1); assert.deepEqual(project(s, 'HISTORY').entries.filter(e => e.sceneId.startsWith('NBO_TEXT_PREPARE')), preparation);
  assert.deepEqual(decodeNecromanceSave(s), s);
});
test('atomic storage commits read cursors once and rejects stale competing reader without gameplay effects', async () => {
  const adapter = new MemoryNecromanceAdapter(), a = new NecromanceSaveStore(adapter), b = new NecromanceSaveStore(adapter);
  await a.start(input); await b.load(); const initial = a.snapshot(), id = project(initial).entries[0].entryId, c = command(initial, { kind: 'STORY_OPEN', entryId: id, pageIndex: 1 });
  await a.dispatch(c); await a.dispatch(c); assert.equal(adapter.backend.record.generation, 2);
  await assert.rejects(b.dispatch(command(initial, { kind: 'STORY_SKIP', entryId: id })), /STORAGE_CONFLICT/);
  assert.equal(project((await b.load())!).cursor!.pageIndex, 1); assert.equal(gameplay(a.snapshot()), gameplay(initial));
});
