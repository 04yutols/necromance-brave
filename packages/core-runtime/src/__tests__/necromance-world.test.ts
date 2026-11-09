import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NECROMANCE_NARRATIVE_VERSION, NECROMANCE_WORLD_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION,
  NECROMANCE_WORLD_FACTIONS_VERSION, NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_EQUIPMENT_SLOTS,
  necromanceFactionRules, NecromanceSupplyRules, NecromanceWorldRules, canonicalJson } from '@necromance/cardinal-engine';
import { advanceNecromanceSupply, applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave,
  MemoryNecromanceAdapter, NecromanceSaveStore, projectNecromanceStory, projectNecromanceWorld } from '../index.js';
import type { Command, NecromanceSave, Operation, StoredNecromance } from '../index.js';

const start = (seed = 42, rulesetVersion = NECROMANCE_WORLD_VERSION, worldId = 'NB5_WORLD_TEST') =>
  createNecromanceGame({ worldId, seed, rulesetVersion });
function command(s: NecromanceSave, operation: Operation): Command {
  return { producerId: 'WORLD_TEST', actionSeq: (s.receipts.byProducer.WORLD_TEST?.highWater ?? 0) + 1,
    commandId: 'W_' + s.revision, expectedRevision: s.revision, operation };
}
const send = (s: NecromanceSave, operation: Operation) => applyNecromanceCommand(s, command(s, operation)).save;
const wait = (s: NecromanceSave, ticks: number) => send(s, { kind: 'WORLD_WAIT', ticks });

const detourPath = '../../../../docs/design/necromance-reframe/evidence/nb4-05-2026-11-06/run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-detour/checkpoint.json';
const fixture = () => decodeNecromanceSave(readFileSync(new URL(detourPath, import.meta.url), 'utf8'));
function trace(until: (s: NecromanceSave) => boolean = () => false, delay = 0, rulesetVersion = NECROMANCE_WORLD_VERSION) {
  const old = fixture();
  let s = createNecromanceGame({ ...old.receipts.initial, rulesetVersion });
  for (let i = 0; i < delay; i++) s = wait(s, 24);
  for (const c of old.receipts.commands) {
    s = applyNecromanceCommand(s, { ...c, expectedRevision: s.revision }).save;
    if (until(s)) break;
  }
  return s;
}

test('reading, manual pause, and zero-time decisions stop the clock and retain the same durable boundary', () => {
  let s = start();
  assert.equal(s.schemaVersion, '1.3.0');
  const entry = projectNecromanceStory(s, 'HISTORY').entries[0];
  s = send(s, { kind: 'STORY_OPEN', entryId: entry.entryId, pageIndex: null });
  assert.deepEqual(projectNecromanceWorld(s).pauseReasons, ['READING']);
  assert.throws(() => wait(s, 3), /WORLD_READING_PAUSED/);
  assert.equal(s.world!.tick, 0);
  s = send(s, { kind: 'WORLD_SET_PAUSE', paused: true });
  assert.deepEqual(projectNecromanceWorld(s).pauseReasons, ['MANUAL', 'READING']);
  s = send(s, { kind: 'STORY_CLOSE' });
  assert.throws(() => wait(s, 3), /WORLD_MANUALLY_PAUSED/);
  s = decodeNecromanceSave(encodeNecromanceSave(s));
  assert.deepEqual(projectNecromanceWorld(s).pauseReasons, ['MANUAL']);
  s = send(s, { kind: 'WORLD_SET_PAUSE', paused: false });
  const before = canonicalJson(s);
  const envelope = command(s, { kind: 'WORLD_WAIT', ticks: 3 });
  const accepted = applyNecromanceCommand(s, envelope);
  assert.equal(accepted.save.world!.tick, 3);
  assert.equal(canonicalJson(s), before);
  assert.equal(applyNecromanceCommand(accepted.save, envelope).save, accepted.save);
  assert.ok(accepted.save.world!.supply.events.every(event => event.tick <= 3));
});

test('the normal opening completes with only actual CTB and committed work charged to its world', () => {
  const old = fixture();
  let s = createNecromanceGame({ ...old.receipts.initial, rulesetVersion: NECROMANCE_WORLD_VERSION });
  let carry = 0, exactCtb = 0, crossedBattle = false, lastEncounter: string | undefined;
  for (const c of old.receipts.commands) {
    const prior = s;
    s = applyNecromanceCommand(s, c).save;
    const combat = s.combat;
    if (combat) {
      const from = prior.combat?.encounterId === combat.encounterId ? prior.combat.count : 0;
      exactCtb += combat.count - from;
      const calculated = NecromanceSupplyRules.ctbElapsed(from, combat.count, carry);
      carry = calculated.carry;
      if (lastEncounter && lastEncounter !== combat.encounterId) crossedBattle = true;
      lastEncounter = combat.encounterId;
      if (c.operation.kind.startsWith('ACT') || c.operation.kind === 'ADVANCE') assert.equal(s.world!.tick - prior.world!.tick, calculated.ticks);
    }
    assert.equal(s.world!.ctbCarry, carry);
    if (c.operation.kind.startsWith('STORY_') || c.operation.kind === 'PREPARE') assert.equal(s.world!.tick, prior.world!.tick);
    assert.ok(s.world!.supply.events.every(event => event.tick <= s.world!.tick));
  }
  assert.ok(crossedBattle);
  assert.ok(exactCtb > 0);
  assert.deepEqual(s.story, old.story);
  assert.deepEqual(s.knowledge, old.knowledge);
  assert.deepEqual(s.inventory, old.inventory);
  assert.deepEqual(s.ownership, old.ownership);
  assert.deepEqual(s.identity, old.identity);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(s)), s);
});

test('shared pickup uses its own owner, validates arrival and expires without a personal reward', () => {
  const qualified = (s: NecromanceSave) => s.expedition.siteId === 'D1_ENTRY' && !!s.story?.results.NBO_DECIDE &&
    !s.ownership.opportunities.some(item => item.choice === null);
  const early = trace(qualified), late = trace(qualified, 4);
  const before = encodeNecromanceSave(early);
  const claimed = send(early, { kind: 'WORLD_CLAIM_SALVAGE' });
  assert.equal(claimed.world!.tick, early.world!.tick + 2);
  assert.equal(claimed.world!.optional?.status, 'WON');
  assert.ok(claimed.world!.optional!.quantity > 0);
  const event = claimed.world!.supply.events.find(item => item.resultId === claimed.world!.optional?.resultId)!;
  assert.equal(event.scope, 'SHARED_OPTIONAL');
  assert.equal(event.ownerId, early.identity.protagonistId);
  assert.deepEqual(claimed.story, early.story);
  assert.deepEqual(claimed.inventory, early.inventory);
  assert.equal(encodeNecromanceSave(early), before);
  assert.throws(() => send(claimed, { kind: 'WORLD_CLAIM_SALVAGE' }), /OPTIONAL_CLAIM_UNAVAILABLE/);
  assert.equal(send(late, { kind: 'WORLD_CLAIM_SALVAGE' }).world!.optional?.status, 'EXPIRED');
  assert.throws(() => send(start(), { kind: 'WORLD_CLAIM_SALVAGE' }), /OPTIONAL_CLAIM_UNAVAILABLE/);
});

test('same-tick arrival has one canonical winner independent of candidate order, and expiry precedes claims', () => {
  const winners = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    const s = start(seed, NECROMANCE_WORLD_VERSION, 'NB5_SUPPLY');
    const supply = s.world!.supply, rivalId = s.identity.protagonistId;
    const normal = advanceNecromanceSupply(supply, { commandId: 'BASE', expectedRevision: 0, throughTick: 128 }).state;
    const cargo = normal.events.find(event => event.kind === 'CARGO_RECOVERED');
    if (!cargo) continue;
    const sameTick = advanceNecromanceSupply(supply, { commandId: 'TIE', expectedRevision: 0, throughTick: cargo.tick, rivalId }).state;
    const result = sameTick.events.find(event => event.kind === 'OPTIONAL_CLAIM_RESOLVED')!;
    const ordered = NecromanceWorldRules.chooseClaim(seed, supply.optional.id, cargo.tick, [supply.faction.id, rivalId]);
    assert.deepEqual(ordered, NecromanceWorldRules.chooseClaim(seed, supply.optional.id, cargo.tick, [rivalId, supply.faction.id]));
    assert.deepEqual(result.payload.candidates, ordered.candidates);
    assert.equal(result.payload.winnerId, ordered.winnerId);
    assert.equal(sameTick.events.some(event => event.kind === 'CARGO_RECOVERED'), ordered.winnerId === supply.faction.id);
    winners.add(ordered.winnerId === rivalId ? 'PLAYER' : 'SUPPLY');
  }
  assert.deepEqual(winners, new Set(['PLAYER', 'SUPPLY']));
  const s = start(0, NECROMANCE_WORLD_VERSION, 'NB5_SUPPLY');
  const expired = advanceNecromanceSupply(s.world!.supply, { commandId: 'EXPIRE', expectedRevision: 0, throughTick: 96, rivalId: s.identity.protagonistId }).state;
  assert.equal(expired.events.at(-1)?.payload.status, 'EXPIRED');
});

test('faction results publish in B0 after observation and cannot grant a personal result', () => {
  let s = start(2, NECROMANCE_WORLD_VERSION, 'NB5_SUPPLY');
  s = wait(s, 24);
  const view = projectNecromanceWorld(s);
  assert.equal(view.b0Stock, 3);
  assert.equal(view.report, null);
  assert.equal(view.reportAvailable, true);
  const before = s;
  s = send(s, { kind: 'WORLD_OBSERVE_SUPPLY' });
  const seen = projectNecromanceWorld(s);
  assert.equal(seen.report?.outcome, 'VICTORY');
  assert.equal(seen.report?.observedAtTick, 24);
  assert.equal(seen.report?.ownerId, s.identity.protagonistId);
  assert.equal(s.world!.tick, before.world!.tick);
  assert.deepEqual(s.story, before.story);
  assert.deepEqual(s.ownership, before.ownership);
  assert.deepEqual(s.knowledge, before.knowledge);
  assert.throws(() => send(s, { kind: 'WORLD_OBSERVE_SUPPLY' }), /NO_NEW_SUPPLY_REPORT/);
});

test('the store archives explicit upgrades and stops hidden or failed writes without advancing the world', async () => {
  class Interruptible extends MemoryNecromanceAdapter {
    failWrite = false;
    override async compareAndSwap(before: StoredNecromance, after: StoredNecromance) {
      if (this.failWrite) throw new Error('disk failure');
      await super.compareAndSwap(before, after);
    }
  }
  const adapter = new Interruptible(), store = new NecromanceSaveStore(adapter);
  const old = start(42, NECROMANCE_NARRATIVE_VERSION);
  await store.start(old.receipts.initial);
  const original = store.exportOriginal();
  await store.dispatch(command(store.snapshot(), { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_WORLD_VERSION }));
  assert.equal((await adapter.read()).archives[0].raw, original);
  assert.deepEqual(store.snapshot().story, old.story);
  assert.equal(store.snapshot().world!.tick, 0);

  store.setWorldHidden(true);
  await assert.rejects(store.dispatch(command(store.snapshot(), { kind: 'WORLD_WAIT', ticks: 3 })), /WORLD_HIDDEN_PAUSED/);
  assert.deepEqual(store.worldSessionStops(), ['HIDDEN']);
  assert.equal(store.snapshot().world!.tick, 0);
  store.setWorldHidden(false);
  adapter.failWrite = true;
  const attempted = command(store.snapshot(), { kind: 'WORLD_WAIT', ticks: 3 });
  await assert.rejects(store.dispatch(attempted), /disk failure/);
  assert.deepEqual(store.worldSessionStops(), ['SAVE_FAILED']);
  assert.equal(store.snapshot().world!.tick, 0);
  await assert.rejects(store.dispatch(attempted), /STORE_STOPPED/);
  adapter.failWrite = false;
  await store.load();
  assert.deepEqual(store.worldSessionStops(), []);
  await store.dispatch(attempted);
  assert.equal(store.snapshot().world!.tick, 3);
});

test('a natural return yields one report, then a conserved purchase, and the medicine works only in the field', () => {
  const state = trace(s => Boolean(s.story?.results.NBO_RETURN), 0, NECROMANCE_SUPPLY_CONTACT_VERSION);
  const observation = { kind: 'WORLD_OBSERVE_SUPPLY' } as const;
  const purchase = { kind: 'WORLD_BUY_MEDICINE' } as const;
  const use = { kind: 'WORLD_USE_MEDICINE' } as const;
  const before = projectNecromanceWorld(state);
  assert.equal(before.reportAvailable, true);
  assert.equal(before.contact?.shop, null);
  assert.throws(() => send(state, purchase), /SUPPLY_TRADE_UNAVAILABLE/);
  assert.throws(() => send(state, { kind: 'WORLD_CONTACT_SUPPLY' }), /SUPPLY_CONTACT_UNAVAILABLE/);
  let s = send(state, observation);
  assert.equal(s.world!.tick, state.world!.tick);
  assert.equal(projectNecromanceWorld(s).reportAvailable, false);
  assert.throws(() => send(s, observation), /NO_NEW_SUPPLY_REPORT/);
  assert.deepEqual(s.story, state.story);
  assert.deepEqual(s.knowledge, state.knowledge);
  const shop = projectNecromanceWorld(s).contact!.shop!;
  const buy = command(s, purchase), bought = applyNecromanceCommand(s, buy).save;
  assert.equal(bought.world!.tick, s.world!.tick + 1);
  assert.equal(s.inventory.wallet.col - bought.inventory.wallet.col, shop.price);
  assert.equal(projectNecromanceWorld(bought).contact!.shop!.stock, shop.stock - 1);
  assert.equal(projectNecromanceWorld(bought).contact!.medicine, 1);
  assert.equal(applyNecromanceCommand(bought, buy).save, bought);
  assert.deepEqual(bought.world!.supply, s.world!.supply);
  assert.throws(() => send(bought, use), /SUPPLY_TREATMENT_UNAVAILABLE/);
  s = send(decodeNecromanceSave(encodeNecromanceSave(bought)), { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  const field = projectNecromanceWorld(s).contact!;
  assert.equal(field.shop, null);
  assert.equal(field.report?.resultId, bought.world!.observation?.resultId);
  assert.ok(field.treatment > 0);
  const treated = send(s, use), hero = s.identity.protagonistId;
  assert.equal(treated.world!.tick, s.world!.tick + 2);
  assert.equal(treated.inventory.resourcesByOwner[hero].hp - s.inventory.resourcesByOwner[hero].hp, field.treatment);
  assert.equal(treated.inventory.resourcesByOwner[hero].sp, s.inventory.resourcesByOwner[hero].sp);
  assert.equal(projectNecromanceWorld(treated).contact!.medicine, 0);
  assert.throws(() => send(treated, use), /SUPPLY_MEDICINE_REQUIRED/);
  const forged = structuredClone(treated);
  forged.world!.contact!.purchased++;
  assert.throws(() => decodeNecromanceSave(forged), /SAVE_REPLAY_MISMATCH/);
});

test('the contact upgrade archives schema 1.3 without resetting time, notices or supply; buying respects wallet and stock', async () => {
  const adapter = new MemoryNecromanceAdapter(), store = new NecromanceSaveStore(adapter);
  let old = trace(s => Boolean(s.story?.results.NBO_RETURN));
  old = send(old, { kind: 'WORLD_OBSERVE_SUPPLY' });
  const raw = encodeNecromanceSave(old);
  assert.equal(encodeNecromanceSave(decodeNecromanceSave(raw)), raw);
  await store.import(raw);
  await store.dispatch(command(store.snapshot(), { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION }));
  let latest = store.snapshot();
  assert.equal(latest.schemaVersion, '1.4.0');
  const { contact, ...priorWorld } = latest.world!;
  assert.deepEqual(priorWorld, old.world);
  assert.equal(contact?.purchased, 0);
  assert.equal((await adapter.read()).archives.at(-1)?.raw, raw);
  const buy = { kind: 'WORLD_BUY_MEDICINE' } as const;
  const stock = projectNecromanceWorld(latest).contact!.shop!.stock;
  for (let i = 0; i < stock; i++) latest = send(latest, buy);
  assert.throws(() => send(latest, buy), /SUPPLY_MEDICINE_SOLD_OUT/);
  let emptyWallet = wait(start(2, NECROMANCE_SUPPLY_CONTACT_VERSION, 'NB5_SUPPLY'), 24);
  emptyWallet = send(emptyWallet, { kind: 'WORLD_OBSERVE_SUPPLY' });
  assert.throws(() => send(emptyWallet, buy), /SUPPLY_INSUFFICIENT_COL/);
});

const witnessPath = '../../../../docs/design/necromance-reframe/evidence/nb5-03-2026-11-07/run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-main/checkpoint.json';

test('multi-faction world advances survey reports and non-lethal martial challenger with durable claims', () => {
  let s = start(4, NECROMANCE_WORLD_FACTIONS_VERSION, 'NB5_FACTIONS');
  assert.equal(NecromanceWorldRules.generateChallenger(4, 'NB5_FACTIONS').firstAttemptWins, false);

  const initialStory = structuredClone(s.story);
  const initialIdentity = structuredClone(s.identity);

  assert.equal(s.world!.factions!.playerTrial.qualification, 'UNQUALIFIED');
  assert.throws(() => send(s, { kind: 'WORLD_UNDERTAKE_TRIAL' }), /TRIAL_QUALIFICATION_REQUIRED/);

  assert.equal(s.world!.factions!.survey.stage, 'PREPARE');
  assert.equal(s.world!.factions!.survey.depth, 1);
  assert.equal(s.world!.factions!.survey.due, 4);

  s = wait(s, 4);
  assert.equal(s.world!.factions!.survey.stage, 'TRAVEL');
  assert.equal(s.world!.factions!.survey.depth, 9);
  assert.equal(s.world!.factions!.survey.due, 10);

  s = wait(s, 6);
  assert.equal(s.world!.factions!.survey.stage, 'SURVEY');
  assert.equal(s.world!.factions!.survey.depth, 9);
  assert.equal(s.world!.factions!.survey.due, 14);

  s = wait(s, 4);
  assert.equal(s.world!.factions!.survey.stage, 'RETURN');
  assert.equal(s.world!.factions!.survey.depth, 1);
  assert.equal(s.world!.factions!.survey.due, 20);
  assert.equal(s.world!.factions!.survey.reports.length, 1);
  assert.equal(s.world!.factions!.survey.reports[0].depth, 9);
  assert.equal(s.world!.factions!.survey.reports[0].remnants, 2);

  s = wait(s, 6);
  assert.equal(s.world!.factions!.survey.stage, 'REST');
  assert.equal(s.world!.factions!.survey.due, 28);

  s = wait(s, 24);
  s = wait(s, 16);

  const challenger = s.world!.factions!.challenger;
  assert.equal(challenger.stage, 'CERTIFIED');
  assert.equal(challenger.qualification, 'CERTIFIED');
  assert.equal(challenger.events.length, 4);

  assert.equal(challenger.events[0].kind, 'MERIT_RECOGNIZED');
  assert.equal(challenger.events[0].depth, 25);
  assert.equal(challenger.events[0].nonLethal, true);

  assert.equal(challenger.events[1].kind, 'MERIT_RECOGNIZED');
  assert.equal(challenger.events[1].depth, 34);
  assert.equal(challenger.events[1].nonLethal, true);

  assert.equal(challenger.events[2].kind, 'TRIAL_REPELLED');
  assert.equal(challenger.events[2].depth, 51);
  assert.equal(challenger.events[2].nonLethal, true);

  assert.equal(challenger.events[3].kind, 'TRIAL_CERTIFIED');
  assert.equal(challenger.events[3].depth, 51);
  assert.equal(challenger.events[3].nonLethal, true);

  assert.deepEqual(s.story, initialStory);
  assert.deepEqual(s.identity, initialIdentity);

  const initialRemnants = s.inventory.wallet.researchRemnants;
  const projectedBefore = projectNecromanceWorld(s);
  assert.ok(projectedBefore.factions!.unobservedCount > 0);

  s = send(s, { kind: 'WORLD_OBSERVE_FACTIONS' });

  const expectedRemnantsGained = s.world!.factions!.survey.reports.length * 2;
  assert.equal(s.inventory.wallet.researchRemnants - initialRemnants, expectedRemnantsGained);
  assert.equal(projectNecromanceWorld(s).factions!.unobservedCount, 0);

  assert.throws(() => send(s, { kind: 'WORLD_OBSERVE_FACTIONS' }), /NO_NEW_FACTION_REPORTS/);

  s.progression.highestSafeDepth = 25;
  s = wait(s, 1);
  assert.equal(s.world!.factions!.playerTrial.qualification, 'ELIGIBLE');

  const beforeCol = s.inventory.wallet.col;
  const beforeRemnants = s.inventory.wallet.researchRemnants;
  const beforeTick = s.world!.tick;

  s = send(s, { kind: 'WORLD_UNDERTAKE_TRIAL' });

  assert.equal(s.world!.tick - beforeTick, necromanceFactionRules.challenger.playerTrialTicks);
  assert.equal(s.inventory.wallet.col - beforeCol, necromanceFactionRules.challenger.certificationCol);
  assert.equal(s.inventory.wallet.researchRemnants - beforeRemnants, necromanceFactionRules.challenger.certificationRemnants);
  assert.equal(s.world!.factions!.playerTrial.qualification, 'CERTIFIED');

  const certResultId = s.world!.factions!.playerTrial.certificationResultId;
  assert.ok(certResultId);
  assert.ok(s.progression.rewards[certResultId]);

  assert.throws(() => send(s, { kind: 'WORLD_UNDERTAKE_TRIAL' }), /TRIAL_ALREADY_CERTIFIED/);

  assert.deepEqual(s.story, initialStory);
  assert.deepEqual(s.identity, initialIdentity);
});

test('large-scale save migration preserves 12 owned undead, released history, 5 equipment slots and depth map', () => {
  let s = decodeNecromanceSave(readFileSync(new URL(witnessPath, import.meta.url), 'utf8'));

  s = send(s, { kind: 'RETURN' });
  s = send(s, { kind: 'PREPARE', deployedIds: [], core: 'BINDING' });
  s = send(s, { kind: 'RECOVER' });
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });

  while (s.ownership.ownedIds.length < 12) {
    if (s.inventory.resourcesByOwner[s.identity.protagonistId].hp < 250) {
      s = send(s, { kind: 'RETURN' });
      s = send(s, { kind: 'RECOVER' });
      s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    }
    s = send(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_WOLF_REVISIT' });
    let steps = 0;
    while (s.combat && s.combat.phase !== 'SETTLED') {
      if (++steps > 200) throw new Error('BATTLE_DID_NOT_SETTLE');
      const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!.id;
      s = send(s, s.combat.phase === 'WAITING_INPUT' ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy } : { kind: 'ADVANCE' });
    }
    const opp = s.ownership.opportunities.at(-1)!;
    s = send(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'ACQUIRE' });
  }

  s = send(s, { kind: 'RETURN' });
  s = send(s, { kind: 'RECOVER' });

  const toRelease = s.ownership.ownedIds[1];
  s = send(s, { kind: 'RELEASE', individualId: toRelease, confirmedId: toRelease });
  assert.equal(s.ownership.ownedIds.length, 11);
  assert.equal(s.actors.releasedIds.length, 1);

  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = send(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_WOLF_REVISIT' });
  let steps = 0;
  while (s.combat && s.combat.phase !== 'SETTLED') {
    if (++steps > 200) throw new Error('BATTLE_DID_NOT_SETTLE');
    const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!.id;
    s = send(s, s.combat.phase === 'WAITING_INPUT' ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy } : { kind: 'ADVANCE' });
  }
  const opp = s.ownership.opportunities.at(-1)!;
  s = send(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'ACQUIRE' });

  s = send(s, { kind: 'RETURN' });
  s = send(s, { kind: 'RECOVER' });

  assert.equal(s.ownership.ownedIds.length, 12);
  assert.equal(s.actors.releasedIds.length, 1);

  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-CAMPAIGN-ENTRY-1.11.0' });
  assert.equal(s.rules.rulesetVersion, 'NB-CAMPAIGN-ENTRY-1.11.0');

  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_VERSION });
  assert.equal(s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_VERSION);

  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_WORLD_FACTIONS_VERSION });
  assert.equal(s.rules.rulesetVersion, NECROMANCE_WORLD_FACTIONS_VERSION);

  assert.ok(s.inventory.equipment);
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    assert.ok(s.inventory.equipment.equipped[slot]);
    assert.ok(s.inventory.equipment.items.some(i => i.slot === slot));
  }

  const projected = projectNecromanceWorld(s);
  assert.ok(projected.factions);
  assert.equal(projected.factions.verifiedDepths.length + projected.factions.unverifiedDepths.length, 100);

  const raw = encodeNecromanceSave(s);
  const restored = decodeNecromanceSave(raw);
  assert.deepEqual(restored, s);
  assert.equal(restored.ownership.ownedIds.length, 12);
  assert.equal(restored.actors.releasedIds.length, 1);
});
