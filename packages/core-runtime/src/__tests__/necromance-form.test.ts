import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNecromanceGame, applyNecromanceCommand, decodeNecromanceSave, encodeNecromanceSave, NecromanceSaveStore, MemoryNecromanceAdapter } from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';
class FormRun {
  s: NecromanceSave;
  constructor(audit = true, seed = 42) { this.s = createNecromanceGame({ worldId: 'FORM_AUDIT', seed, rulesetVersion: 'NB-FORM-1.0.0', ...(audit ? { purpose: 'AUDIT' as const } : {}) }); }
  command(operation: Operation): Command { const seq = (this.s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1; return { producerId: 'PLAYER', actionSeq: seq, commandId: 'F_' + seq, expectedRevision: this.s.revision, operation }; }
  send(operation: Operation) { const c = this.command(operation); this.s = applyNecromanceCommand(this.s, c).save; return c; }
  enemy() { return this.s.combat!.participants.find(p => p.role === 'ENEMY')!.id; }
  get form() { return this.s.combat!.control!.form!.state; }
  auto() { let n = 0; while (this.s.combat!.phase === 'AUTO_PENDING') { assert.ok(++n < 300); this.send({ kind: 'ADVANCE' }); } }
  action(abilityId = 'NRA_HERO_ATTACK', targetId = this.enemy()) { return this.send({ kind: 'ACT', abilityId, targetId }); }
  formAction(abilityId: string, mode: 'NONE' | 'ACTIVATE' | 'DISMISS' = 'NONE', targetId = this.enemy(), strikeBinding: 'KEEP' | 'RELEASE' = 'KEEP') { return this.send({ kind: 'ACT_FORM', abilityId, targetId, mode, strikeBinding, directive: null, policyChanges: {} }); }
  obtain() {
    this.send({ kind: 'RECOVER' }); this.send({ kind: 'DEPART' }); this.send({ kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'NORMAL' });
    while (this.s.combat!.phase !== 'SETTLED') { this.auto(); if (this.s.combat!.phase === 'WAITING_INPUT') this.action(); }
    assert.equal(this.s.combat!.outcome, 'VICTORY'); this.send({ kind: 'ACQUIRE', opportunityId: this.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'ACQUIRE' }); this.send({ kind: 'RETURN' });
  }
  prepared(count = 3) {
    for (let i = 0; i < count; i++) this.obtain();
    this.send({ kind: 'AUDIT_FORM_LEARNING', scenarioId: 'COOPERATION_LEARNED' });
    this.send({ kind: 'PREPARE', deployedIds: this.s.ownership.ownedIds, core: 'DOMINION' });
    this.send({ kind: 'PREPARE_TACTICS', loadout: { hero: [], necromancy: 'NRA_BIND', free: null }, policies: Object.fromEntries(this.s.ownership.ownedIds.map(id => [id, 'GUARD'])) });
    this.send({ kind: 'RECOVER' }); this.send({ kind: 'DEPART' });
    this.send({ kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE', objective: 'DEFEAT', hazard: 'NONE', enemyInitiative: true });
    this.auto(); this.action(); this.auto();
    if (count === 0) { this.action('NRA_BIND'); this.auto(); }
    assert.equal(this.form.kind, 'READY');
  }
}
test('NB2-02 mid-battle snapshot with reservation still replays identically', () => {
  const raw = readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb2-02-2026-11-05/save-v2.json', import.meta.url), 'utf8');
  assert.equal(encodeNecromanceSave(decodeNecromanceSave(raw)), raw.trim());
});
test('normal progress cannot grant itself audit learning and audit saves cannot enter the normal store', async () => {
  const normal = new FormRun(false); assert.throws(() => normal.send({ kind: 'AUDIT_FORM_LEARNING', scenarioId: 'COOPERATION_LEARNED' }), /AUDIT_SCOPE_REQUIRED/);
  const audit = new FormRun(); const store = new NecromanceSaveStore(new MemoryNecromanceAdapter());
  await assert.rejects(store.start(audit.s.receipts.initial), /AUDIT_NOT_NORMAL_SAVE/);
  assert.equal(audit.s.progression.formLearning, null); assert.equal('soulLifetime' in audit.s.progression, false);
});
test('preparation uses two different effective sources; reserve/ineffective defense cannot fill marks and zero-undead basic necromancy can', () => {
  const r = new FormRun(); r.prepared(0); assert.equal(r.form.kind, 'READY');
  if (r.form.kind === 'READY') assert.notEqual(r.form.heroActionId, r.form.necromancyActionId);
  const b = new FormRun(); b.send({ kind: 'AUDIT_FORM_LEARNING', scenarioId: 'COOPERATION_LEARNED' }); b.send({ kind: 'DEPART' }); b.send({ kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' });
  b.action('NRA_HERO_DEFEND', b.s.identity.protagonistId);
  // Creating a barrier without a hit produces no contribution.
  assert.equal(b.form.kind, 'PREPARING'); if (b.form.kind === 'PREPARING') assert.equal(b.form.heroActionId, null);
});
test('activation charges combined SP once, includes its own opportunity and preserves HP/undead growth', () => {
  const r = new FormRun(); r.prepared(); const hero = r.s.identity.protagonistId, before = r.s.inventory.resourcesByOwner[hero].sp;
  const actors = structuredClone(r.s.actors), hp = r.s.inventory.resourcesByOwner[hero].hp;
  const c = r.formAction('NRA_DEMON_GUARD', 'ACTIVATE', hero);
  assert.equal(r.form.kind, 'ACTIVE'); if (r.form.kind === 'ACTIVE') assert.equal(r.form.remainingOpportunities, 2);
  assert.equal(r.s.inventory.resourcesByOwner[hero].sp, before - 40); assert.equal(r.s.inventory.resourcesByOwner[hero].hp, hp); assert.deepEqual(r.s.actors, actors);
  const saved = encodeNecromanceSave(r.s); assert.equal(encodeNecromanceSave(applyNecromanceCommand(r.s, c).save), saved); assert.equal(encodeNecromanceSave(decodeNecromanceSave(saved)), saved);
  assert.throws(() => applyNecromanceCommand(r.s, { ...c, operation: { ...c.operation, mode: 'NONE' } } as Command), /ID_CONFLICT/);
});
test('insufficient combined SP refuses form, reservation and cost atomically in an isolated boundary fixture', () => {
  const r = new FormRun(); r.prepared(); r.s.inventory.resourcesByOwner[r.s.identity.protagonistId].sp = 30;
  const before = structuredClone(r.s); assert.throws(() => r.formAction('NRA_DEMON_STRIKE', 'ACTIVATE'), /INSUFFICIENT_COMBINED_SP/); assert.deepEqual(r.s, before);
});
test('voluntary dismissal consumes a normal action, then exactly two later normal actions recover without granting preparation marks', () => {
  const r = new FormRun(); r.prepared(); r.formAction('NRA_HERO_DEFEND', 'ACTIVATE', r.s.identity.protagonistId); r.auto();
  r.formAction('NRA_HERO_DEFEND', 'DISMISS', r.s.identity.protagonistId); assert.deepEqual(r.form, { kind: 'RECOVERING', remainingNormalActions: 2 }); r.auto();
  r.action('NRA_HERO_DEFEND', r.s.identity.protagonistId); assert.deepEqual(r.form, { kind: 'RECOVERING', remainingNormalActions: 1 }); r.auto();
  r.action('NRA_HERO_DEFEND', r.s.identity.protagonistId); assert.equal(r.form.kind, 'PREPARING');
  const recovered = decodeNecromanceSave(r.s).combat!.control!.form!.state;
  if (recovered.kind === 'PREPARING') { assert.equal(recovered.heroActionId, null); assert.equal(recovered.necromancyActionId, null); }
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
test('final-opportunity defense remains a resolved skill effect after expiry and is not regenerated by reload', () => {
  const r = new FormRun(); r.prepared(); const hero = r.s.identity.protagonistId;
  r.formAction('NRA_HERO_DEFEND', 'ACTIVATE', hero); r.auto(); r.action('NRA_HERO_DEFEND', hero); r.auto();
  r.formAction('NRA_DEMON_GUARD', 'NONE', hero); assert.equal(r.form.kind, 'RECOVERING');
  const effect = r.s.combat!.control!.effects.find(e => e.sourceAbilityId === 'NRA_DEMON_GUARD');
  assert.ok(effect); assert.equal(effect.scope, 'SKILL_DEADLINE'); assert.ok(effect.remainingPool! > 0);
  assert.deepEqual(decodeNecromanceSave(r.s).combat!.control!.effects, r.s.combat!.control!.effects);
});
test('single-undead support is consumed on its next natural species action, has no extra opportunity and preserves base/link stats', () => {
  const r = new FormRun(); r.prepared(); const target = r.s.ownership.ownedIds[0], stats = structuredClone(r.s.combat!.participants.find(p => p.id === target)!.stats);
  r.formAction('NRA_DEMON_SUPPORT', 'ACTIVATE', target);
  assert.equal(r.s.combat!.control!.effects.filter(e => e.consumable).length, 1);
  r.auto(); assert.equal(r.s.combat!.control!.effects.filter(e => e.consumable).length, 0);
  assert.deepEqual(r.s.combat!.participants.find(p => p.id === target)!.stats, stats);
});
test('active skipped opportunity consumes duration while recovering skipped opportunity cannot recover (isolated skip fixtures)', () => {
  const r = new FormRun(); r.prepared(); r.formAction('NRA_HERO_DEFEND', 'ACTIVATE', r.s.identity.protagonistId);
  r.s.combat!.control!.statuses.push({ id: 'SKIP_FIXTURE', kind: 'STUN', targetId: r.s.identity.protagonistId, ownerId: r.s.identity.protagonistId, remainingOpportunities: 1, power: 0 });
  r.auto(); assert.equal(r.form.kind, 'ACTIVE'); if (r.form.kind === 'ACTIVE') assert.equal(r.form.remainingOpportunities, 1);
  r.formAction('NRA_HERO_DEFEND', 'DISMISS', r.s.identity.protagonistId);
  r.s.combat!.control!.statuses.push({ id: 'SKIP_RECOVERY', kind: 'STUN', targetId: r.s.identity.protagonistId, ownerId: r.s.identity.protagonistId, remainingOpportunities: 1, power: 0 });
  r.auto(); assert.deepEqual(r.form, { kind: 'RECOVERING', remainingNormalActions: 2 });
});
test('retreat ends temporary form state without a reward or soul-story mutation and resumes without reactivation', () => {
  const r = new FormRun(); r.prepared(); r.formAction('NRA_HERO_DEFEND', 'ACTIVATE', r.s.identity.protagonistId); r.auto();
  const learning = structuredClone(r.s.progression.formLearning), rewards = structuredClone(r.s.progression.rewards);
  const c = r.send({ kind: 'RETREAT' }); assert.equal(r.s.combat!.outcome, 'RETREAT'); assert.equal(r.form.kind, 'PREPARING');
  assert.deepEqual(r.s.progression.formLearning, learning); assert.deepEqual(r.s.progression.rewards, rewards);
  const resumed = decodeNecromanceSave(r.s); assert.deepEqual(applyNecromanceCommand(resumed, c).save, resumed);
});
test('demon strike consumes the same protagonist binding once; retry cannot consume again or charge again', () => {
  const r = new FormRun(); r.prepared(0); assert.ok(r.s.combat!.control!.binding);
  const c = r.formAction('NRA_DEMON_STRIKE', 'ACTIVATE', r.enemy(), 'RELEASE'); assert.equal(r.s.combat!.control!.binding, null);
  const before = encodeNecromanceSave(r.s); assert.equal(encodeNecromanceSave(applyNecromanceCommand(r.s, c).save), before);
  r.auto(); const expected = r.s.combat!.phase === 'WAITING_INPUT' ? /BINDING_REQUIRED/ : /NOT_HERO_TURN/;
  assert.throws(() => r.formAction('NRA_DEMON_STRIKE', 'NONE', r.enemy(), 'RELEASE'), expected);
});
test('every active/recovering command boundary replays without advancing duration, RNG or SP', () => {
  const r = new FormRun(); r.prepared(); r.formAction('NRA_HERO_DEFEND', 'ACTIVATE', r.s.identity.protagonistId);
  let sawActive = false, sawRecovery = false, steps = 0;
  while (r.s.combat!.phase !== 'SETTLED') {
    assert.ok(++steps < 200); sawActive ||= r.form.kind === 'ACTIVE'; sawRecovery ||= r.form.kind === 'RECOVERING';
    const before = encodeNecromanceSave(r.s); assert.equal(encodeNecromanceSave(decodeNecromanceSave(before)), before);
    if (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' }); else r.action('NRA_HERO_DEFEND', r.s.identity.protagonistId);
  }
  assert.ok(sawActive && sawRecovery); assert.equal(r.form.kind, 'PREPARING'); assert.equal(r.s.combat!.control!.pendingDirective, null);
});
test('defeat settles form once, retains learning and cannot turn normal combat into irreversible soul costs', () => {
  const r = new FormRun(); r.prepared(0); const learned = structuredClone(r.s.progression.formLearning), rewards = Object.keys(r.s.progression.rewards);
  r.formAction('NRA_HERO_DEFEND', 'ACTIVATE', r.s.identity.protagonistId);
  let i = 0; while (r.s.combat!.phase !== 'SETTLED') { assert.ok(++i < 200); r.auto(); if (r.s.combat!.phase === 'WAITING_INPUT') r.action(); }
  assert.equal(r.s.combat!.outcome, 'DEFEAT'); assert.equal(r.form.kind, 'PREPARING'); assert.deepEqual(r.s.progression.formLearning, learned); assert.deepEqual(Object.keys(r.s.progression.rewards), rewards);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
test('new normal games remain unlearned, and the explicit CTB to form upgrade preserves rather than grants progression', () => {
  const raw = readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb2-02-2026-11-05/save-v2.json', import.meta.url), 'utf8');
  const r = new FormRun(false); r.s = decodeNecromanceSave(raw);
  assert.throws(() => r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-FORM-1.0.0' }), /SAFE_POINT_REQUIRED/);
  while (r.s.combat!.phase !== 'SETTLED') { r.auto(); if (r.s.combat!.phase === 'WAITING_INPUT') r.action(); }
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'PASS' }); r.send({ kind: 'RETURN' });
  const actors = structuredClone(r.s.actors); r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-FORM-1.0.0' });
  assert.deepEqual(r.s.actors, actors); assert.equal(r.s.progression.formLearning, null); assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
