import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNecromanceGame, applyNecromanceCommand, decodeNecromanceSave, encodeNecromanceSave, predictNecromanceAutonomy } from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';
export class TacticalRun {
  s: NecromanceSave;
  constructor(seed = 42, version = 'NB-CTB-1.0.0') { this.s = createNecromanceGame({ worldId: 'TACTICAL', seed, rulesetVersion: version }); }
  command(operation: Operation): Command { const seq = (this.s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1; return { producerId: 'PLAYER', actionSeq: seq, commandId: 'C_' + seq, expectedRevision: this.s.revision, operation }; }
  send(operation: Operation) { const c = this.command(operation); this.s = applyNecromanceCommand(this.s, c).save; return c; }
  enemy() { return this.s.combat!.participants.find(p => p.role === 'ENEMY')!.id; }
  action(abilityId = 'NRA_HERO_ATTACK', targetId = this.enemy()) { return this.send({ kind: 'ACT', abilityId, targetId }); }
  autoToHero() { let i = 0; while (this.s.combat!.phase === 'AUTO_PENDING') { assert.ok(++i < 300); this.send({ kind: 'ADVANCE' }); } }
  finish(smart = true) {
    let i = 0;
    while (this.s.combat!.phase !== 'SETTLED') {
      assert.ok(++i < 300);
      if (this.s.combat!.phase === 'AUTO_PENDING') this.send({ kind: 'ADVANCE' });
      else this.action(smart && this.s.combat!.control!.enemyIntent && this.s.combat!.count >= this.s.combat!.control!.interruptImmuneUntil && this.s.inventory.resourcesByOwner[this.s.identity.protagonistId].sp >= 12 ? 'NRA_BIND' : 'NRA_HERO_ATTACK');
    }
  }
  obtain(speciesId: string) {
    this.send({ kind: 'RECOVER' }); this.send({ kind: 'DEPART' }); this.send({ kind: 'ENCOUNTER', speciesId, rank: 'NORMAL' }); this.finish();
    assert.equal(this.s.combat!.outcome, 'VICTORY'); this.send({ kind: 'ACQUIRE', opportunityId: this.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'ACQUIRE' }); this.send({ kind: 'RETURN' });
  }
  party() {
    for (const species of ['NRS_SHELL', 'NRS_WISP', 'NRS_WOLF']) this.obtain(species);
    this.send({ kind: 'PREPARE', deployedIds: this.s.ownership.ownedIds, core: 'DOMINION' });
    this.send({ kind: 'TRAIN', lessonId: 'HERO' }); this.send({ kind: 'TRAIN', lessonId: 'CORE' });
    this.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: 'NRA_DOMINION' }, policies: Object.fromEntries(this.s.ownership.ownedIds.map(id => [id, this.s.actors.undeadById[id].origin.speciesId === 'NRS_WISP' ? 'DISRUPT' : 'GUARD'])) });
    this.send({ kind: 'RECOVER' }); this.send({ kind: 'DEPART' });
  }
}
test('published acquisition checkpoint replays byte-for-byte under the extended runtime', () => {
  const raw = readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb2-01-2026-11-05/save-v1.json', import.meta.url), 'utf8');
  assert.equal(encodeNecromanceSave(decodeNecromanceSave(raw)), raw.trim());
});
test('solo hero has a legal counter to the visible heavy attack and a useful basic necromancy action', () => {
  const a = new TacticalRun(), b = new TacticalRun();
  for (const r of [a, b]) { r.send({ kind: 'DEPART' }); r.send({ kind: 'ENCOUNTER', speciesId: 'NRS_WOLF', rank: 'NORMAL' }); }
  a.finish(false); b.finish(true); assert.equal(a.s.combat!.outcome, 'DEFEAT'); assert.equal(b.s.combat!.outcome, 'VICTORY'); assert.ok(b.s.combat!.control!.metrics.interrupts > 0);
});
test('each legal hero action accepts at most one reservation, does not execute it immediately and charges the undead on its own turn', () => {
  const r = new TacticalRun(); r.party(); r.send({ kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' });
  const id = r.s.ownership.ownedIds[2], beforeSp = r.s.inventory.resourcesByOwner[id].sp, beforeSeq = r.s.combat!.participants.find(p => p.id === id)!.opportunitySeq;
  const c = r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: r.enemy(), directive: { actorId: id, abilityId: 'NRA_PURSUIT', targetId: r.enemy() }, policyChanges: {} });
  assert.equal(r.s.inventory.resourcesByOwner[id].sp, beforeSp); assert.equal(r.s.combat!.participants.find(p => p.id === id)!.opportunitySeq, beforeSeq);
  assert.equal(r.s.combat!.control!.pendingDirective!.actorId, id);
  const after = encodeNecromanceSave(r.s); const replay = applyNecromanceCommand(r.s, c); assert.equal(encodeNecromanceSave(replay.save), after);
  r.autoToHero(); assert.equal(r.s.inventory.resourcesByOwner[id].sp, beforeSp - 12); assert.equal(r.s.combat!.control!.pendingDirective, null);
  assert.ok(r.s.events.outbox.some(e => e.kind === 'ACTION_RESOLVED' && e.payload.reason === 'RESERVATION'));
});
test('invalid hero input rejects the policy and reservation atomically; soul/reserve and wrong species cannot be commanded', () => {
  const r = new TacticalRun(); r.party(); r.send({ kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' }); const before = encodeNecromanceSave(r.s), id = r.s.ownership.ownedIds[0];
  const base = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: r.enemy(), directive: { actorId: id, abilityId: 'NRA_CARAPACE', targetId: r.s.identity.protagonistId }, policyChanges: { [id]: 'ASSAULT' } } as const;
  assert.throws(() => r.send({ ...base, abilityId: 'NRA_DEMON_STRIKE' }), /NOT_LEARNED/); assert.equal(encodeNecromanceSave(r.s), before);
  assert.throws(() => r.send({ ...base, directive: { ...base.directive, actorId: r.s.identity.cohabitingSoulId } }), /DIRECTIVE_NOT_DEPLOYED/);
  assert.throws(() => r.send({ ...base, directive: { ...base.directive, abilityId: 'NRA_PURSUIT' } }), /SPECIES_ABILITY_REQUIRED/);
});
test('autonomy prediction is pure and uses the exact public-state selection used by execution', () => {
  const r = new TacticalRun(); r.party(); r.send({ kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE', objective: 'RESCUE', hazard: 'POISON', enemyInitiative: true });
  const before = encodeNecromanceSave(r.s), id = r.s.ownership.ownedIds[0];
  const prediction = predictNecromanceAutonomy(r.s, id); for (let i = 0; i < 20; i++) assert.deepEqual(predictNecromanceAutonomy(r.s, id), prediction);
  assert.equal(encodeNecromanceSave(r.s), before);
  r.send({ kind: 'ADVANCE' });
  assert.ok(r.s.combat!.control!.enemyIntent);
  while (r.s.combat!.activeId !== id && String(r.s.combat!.phase) === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
  if (r.s.combat!.phase === 'WAITING_INPUT') { r.action(); while (r.s.combat!.activeId !== id && String(r.s.combat!.phase) === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' }); }
  const expected = predictNecromanceAutonomy(r.s, id); assert.equal(expected.abilityId, 'NRA_CARAPACE'); r.send({ kind: 'ADVANCE' });
  const event = r.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === id).at(-1)!;
  assert.equal(event.payload.abilityId, expected.abilityId); assert.equal(event.payload.reason, expected.reason);
});
test('resume at every boundary produces the same action order, costs, effects and rewards', () => {
  const direct = new TacticalRun(19); direct.party(); direct.send({ kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE', objective: 'RESCUE', hazard: 'STUN', enemyInitiative: true });
  const resumed = new TacticalRun(); resumed.s = decodeNecromanceSave(encodeNecromanceSave(direct.s));
  let i = 0;
  while (direct.s.combat!.phase !== 'SETTLED') {
    assert.ok(++i < 300);
    const op: Operation = direct.s.combat!.phase === 'WAITING_INPUT' ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: direct.enemy() } : { kind: 'ADVANCE' };
    direct.send(op); resumed.send(op); resumed.s = decodeNecromanceSave(encodeNecromanceSave(resumed.s)); assert.deepEqual(resumed.s, direct.s);
  }
});
test('loadout/lesson prerequisites and source slots are explicit; changing core does not restore SP or HP', () => {
  const r = new TacticalRun(); assert.throws(() => r.send({ kind: 'TRAIN', lessonId: 'HERO' }), /GROWTH_REQUIRED/); r.obtain('NRS_SHELL');
  r.send({ kind: 'TRAIN', lessonId: 'HERO' }); assert.throws(() => r.send({ kind: 'TRAIN', lessonId: 'HERO' }), /LESSON_ALREADY_LEARNED/);
  assert.throws(() => r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK'], necromancy: 'NRA_HERO_GUARD', free: null }, policies: {} }), /INVALID_SLOT_SOURCE/);
  const res = structuredClone(r.s.inventory.resourcesByOwner); r.send({ kind: 'PREPARE', deployedIds: [], core: 'WARD' }); assert.deepEqual(r.s.inventory.resourcesByOwner, res);
});
test('three same-species undead retain finite natural opportunities; interrupt immunity prevents continuous stopping', () => {
  const r = new TacticalRun(17); for (let i = 0; i < 3; i++) r.obtain('NRS_WISP');
  r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds, core: 'BINDING' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: [], necromancy: 'NRA_BIND', free: null }, policies: Object.fromEntries(r.s.ownership.ownedIds.map(id => [id, 'DISRUPT'])) });
  r.send({ kind: 'RECOVER' }); r.send({ kind: 'DEPART' }); r.send({ kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' }); r.finish();
  assert.ok(r.s.combat!.control!.metrics.enemyOpportunities > 0); assert.ok(r.s.combat!.actionCount < 300);
  for (const p of r.s.combat!.participants) assert.ok(p.nextAt >= 0);
});
test('isolated resource/skip boundary fixtures invalidate one reservation and substitute once; they are not progression saves', () => {
  for (const boundary of ['NO_SP', 'SKIP'] as const) {
    const r = new TacticalRun(); r.party(); r.send({ kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' }); const id = r.s.ownership.ownedIds[2];
    if (boundary === 'SKIP') r.s.combat!.control!.statuses.push({ id: 'BOUNDARY_STUN', targetId: id, ownerId: id, kind: 'STUN', remainingOpportunities: 1, power: 0 });
    r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: r.enemy(), directive: { actorId: id, abilityId: 'NRA_PURSUIT', targetId: r.enemy() }, policyChanges: {} });
    if (boundary === 'NO_SP') r.s.inventory.resourcesByOwner[id].sp = 0;
    r.autoToHero(); assert.equal(r.s.combat!.control!.pendingDirective, null); assert.ok(r.s.combat!.control!.metrics.expiredDirectives >= 1);
    const actions = r.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === id);
    assert.equal(actions.length, 1); assert.equal(actions[0].payload.abilityId, boundary === 'SKIP' ? 'SKIP' : 'NRA_UNDEAD_ATTACK');
    if (boundary === 'NO_SP') assert.equal(actions[0].payload.fallbackReason, 'INSUFFICIENT_OWN_SP');
    assert.throws(() => decodeNecromanceSave(r.s), /SAVE_REPLAY_MISMATCH/);
  }
});
test('guard deadlines belong to the caster rather than the guarded ally and are preserved on resume', () => {
  const r = new TacticalRun(); r.party(); r.send({ kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' }); const target = r.s.ownership.ownedIds[0];
  r.action('NRA_HERO_GUARD', target);
  let effect = r.s.combat!.control!.effects.find(e => e.sourceAbilityId === 'NRA_HERO_GUARD')!;
  assert.equal(effect.ownerId, r.s.identity.protagonistId); assert.equal(effect.expiresAtOpportunity, 2);
  const before = encodeNecromanceSave(r.s); r.s = decodeNecromanceSave(before); assert.equal(r.s.combat!.control!.effects[0].id, effect.id);
  // The guarded shell's first opportunity occurs before the caster's next one.
  r.send({ kind: 'ADVANCE' }); assert.ok(r.s.combat!.control!.effects.some(e => e.id === effect.id));
  r.autoToHero(); assert.ok(!r.s.combat!.control!.effects.some(e => e.id === effect.id));
});
test('explicit safe-point upgrade preserves an acquired individual, growth and damaged resources while retaining the old replay prefix', () => {
  const raw = readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb2-01-2026-11-05/save-v1.json', import.meta.url), 'utf8');
  const r = new TacticalRun(); r.s = decodeNecromanceSave(raw); const actors = structuredClone(r.s.actors), resources = structuredClone(r.s.inventory.resourcesByOwner);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-CTB-1.0.0' });
  assert.deepEqual(r.s.actors, actors); assert.deepEqual(r.s.inventory.resourcesByOwner, resources); assert.equal(r.s.rules.rulesetVersion, 'NB-CTB-1.0.0');
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
  assert.throws(() => r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-ACQUISITION-1.0.0' }), /UNSUPPORTED_UPGRADE/);
});
test('legacy execution versions reject phase-1 monster variety species and abilities without mutating saves', () => {
  const newSpecies = ['NRS_SLIME', 'NRS_SKELETON', 'NRS_ARMOR'] as const;
  const legacySpecies = ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP'] as const;
  const newAbilities = ['NRA_ADHERE', 'NRA_BONE_STRIKE', 'NRA_AEGIS'] as const;

  for (const version of ['NB-ACQUISITION-1.0.0', 'NB-CTB-1.0.0', 'NB-FORM-1.0.0', 'NB-AUDIT-1.0.0'] as const) {
    const r = new TacticalRun(42, version);
    r.send({ kind: 'DEPART' });
    const before = encodeNecromanceSave(r.s);
    for (const speciesId of newSpecies) {
      assert.throws(() => r.send({ kind: 'ENCOUNTER', speciesId, rank: 'NORMAL' }), /UNKNOWN_SPECIES/, `${version}:ENCOUNTER:${speciesId}`);
      assert.equal(r.s.combat, null);
      assert.equal(encodeNecromanceSave(r.s), before);
      if (version !== 'NB-ACQUISITION-1.0.0') {
        assert.throws(
          () => r.send({ kind: 'TACTICAL_ENCOUNTER', speciesId, rank: 'NORMAL', objective: 'DEFEAT', hazard: 'NONE', enemyInitiative: false }),
          /UNKNOWN_SPECIES/,
          `${version}:TACTICAL_ENCOUNTER:${speciesId}`,
        );
        assert.equal(r.s.combat, null);
        assert.equal(encodeNecromanceSave(r.s), before);
      }
    }
    // Legacy species remain accepted on the exact same save
    if (version === 'NB-AUDIT-1.0.0') {
      const forged = structuredClone(r.s);
      forged.receipts.commands.push(r.command({ kind: 'ENCOUNTER', speciesId: 'NRS_SLIME', rank: 'NORMAL' }));
      assert.throws(() => decodeNecromanceSave(forged), /UNKNOWN_SPECIES/, 'decodeNecromanceSave rejects forged legacy NRS_SLIME command');
    }
    for (const speciesId of legacySpecies) {
      const check = new TacticalRun(42, version);
      check.send({ kind: 'DEPART' });
      check.send({ kind: 'ENCOUNTER', speciesId, rank: 'NORMAL' });
      assert.equal(check.s.combat!.definition.speciesId, speciesId);
      assert.deepEqual(decodeNecromanceSave(check.s), check.s);
    }
  }

  // Ability entry points on NB-AUDIT-1.0.0 (PREPARE_TACTICS, ACT, ACT_TACTICAL, ACT_FORM hero & directive) reject phase-1 abilities
  const audit = new TacticalRun(42, 'NB-AUDIT-1.0.0');
  audit.obtain('NRS_WOLF');
  const wolfId = audit.s.ownership.ownedIds[0];
  audit.send({ kind: 'PREPARE', deployedIds: [wolfId], core: 'DOMINION' });
  const beforeSafe = encodeNecromanceSave(audit.s);
  for (const abilityId of newAbilities) {
    assert.throws(
      () => audit.send({ kind: 'PREPARE_TACTICS', loadout: { hero: [], necromancy: 'NRA_BIND', free: abilityId }, policies: {} }),
      /UNKNOWN_ABILITY/,
      `PREPARE_TACTICS:${abilityId}`,
    );
    assert.equal(encodeNecromanceSave(audit.s), beforeSafe);
  }
  audit.send({ kind: 'RECOVER' });
  audit.send({ kind: 'DEPART' });
  audit.send({ kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE', objective: 'DEFEAT', hazard: 'NONE', enemyInitiative: false });
  audit.autoToHero();
  const beforeCombat = encodeNecromanceSave(audit.s);
  const enemyId = audit.enemy();
  const heroId = audit.s.identity.protagonistId;
  for (const abilityId of newAbilities) {
    const targetId = abilityId === 'NRA_AEGIS' ? heroId : enemyId;
    assert.throws(() => audit.send({ kind: 'ACT', abilityId, targetId }), /UNKNOWN_ABILITY/, `ACT:${abilityId}`);
    assert.equal(encodeNecromanceSave(audit.s), beforeCombat);
    assert.throws(
      () => audit.send({ kind: 'ACT_TACTICAL', abilityId, targetId, directive: null, policyChanges: {} }),
      /UNKNOWN_ABILITY/,
      `ACT_TACTICAL:hero:${abilityId}`,
    );
    assert.equal(encodeNecromanceSave(audit.s), beforeCombat);
    assert.throws(
      () => audit.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId, directive: { actorId: wolfId, abilityId, targetId }, policyChanges: {} }),
      /UNKNOWN_ABILITY/,
      `ACT_TACTICAL:directive:${abilityId}`,
    );
    assert.equal(encodeNecromanceSave(audit.s), beforeCombat);
    assert.throws(
      () => audit.send({ kind: 'ACT_FORM', abilityId, targetId, mode: 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} }),
      /UNKNOWN_ABILITY/,
      `ACT_FORM:hero:${abilityId}`,
    );
    assert.equal(encodeNecromanceSave(audit.s), beforeCombat);
    assert.throws(
      () => audit.send({ kind: 'ACT_FORM', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId, mode: 'NONE', strikeBinding: 'KEEP', directive: { actorId: wolfId, abilityId, targetId }, policyChanges: {} }),
      /UNKNOWN_ABILITY/,
      `ACT_FORM:directive:${abilityId}`,
    );
    assert.equal(encodeNecromanceSave(audit.s), beforeCombat);
  }
});
