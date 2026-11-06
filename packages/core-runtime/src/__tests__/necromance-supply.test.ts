import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NECROMANCE_SUPPLY_VERSION as version, NecromanceSupplyRules as Rules, NecromanceExecutionRules as Combat,
  CardinalFloorScaler, canonicalJson } from '@necromance/cardinal-engine';
import { advanceNecromanceSupply, createNecromanceSupply, createNecromanceSupplyForOpening, decodeNecromanceSave,
  decodeNecromanceSupply, encodeNecromanceSave, encodeNecromanceSupply, projectNecromanceSupplyAtB0 } from '../index.js';
import type { NecromanceSupplyState } from '../index.js';

const start = (seed: number) => createNecromanceSupply({ worldId: 'NB5_SUPPLY', seed, rulesVersion: version });
const advance = (s: NecromanceSupplyState, throughTick: number) => advanceNecromanceSupply(s, {
  commandId: 'SUPPLY_' + throughTick, expectedRevision: s.revision, throughTick,
}).state;
const end = (s: NecromanceSupplyState) => s.events.find(event => event.kind === 'JOB_ENDED')!;
const conservation = (s: NecromanceSupplyState, initial: NecromanceSupplyState) => {
  assert.equal(s.market.treasury + s.faction.wallet, initial.market.treasury + initial.faction.wallet);
  assert.equal(s.optional.remaining + s.faction.cargo + s.market.salvage, initial.optional.remaining);
  const rationsSpent = s.events.reduce((sum, event) => sum + (Number(event.payload.rationsSpent) || 0), 0);
  const medicineSpent = s.events.filter(event => event.kind === 'MEDICINE_USED').length;
  assert.equal(s.market.rations + s.faction.rations + rationsSpent, initial.market.rations);
  assert.equal(s.market.medicines + s.faction.medicines + medicineSpent, initial.market.medicines);
};

test('the crew spends, surveys, fights, recovers finite cargo, and deposits only after its real return', () => {
  const initial = start(2);
  const purchase = advance(initial, 1);
  assert.equal(purchase.faction.rations, 2);
  assert.equal(purchase.faction.wallet, initial.faction.wallet - Rules.provisionPrice() * (2 + purchase.faction.medicines));
  assert.equal(purchase.site, 'B0');
  assert.equal(projectNecromanceSupplyAtB0(purchase).report, null);
  const survey = advance(purchase, 6);
  assert.equal(survey.site, 'D1_ENTRY');
  assert.equal(survey.optional.route, 'PASSABLE');
  assert.equal(survey.market.salvage, 0);
  assert.ok(survey.knownSites.includes('D1_SALVAGE_YARD'));
  const outbound = advance(survey, 17);
  assert.equal(outbound.site, 'D1_SALVAGE_YARD');
  const finished = advance(outbound, 128);
  assert.equal(end(finished).payload.outcome, 'VICTORY');
  assert.equal(finished.site, 'B0');
  const cargo = finished.events.find(event => event.kind === 'CARGO_RECOVERED')!;
  const returned = finished.events.find(event => event.kind === 'ROUTE_REACHED' && event.payload.to === 'B0')!;
  const delivered = finished.events.find(event => event.kind === 'DELIVERED')!;
  assert.ok(cargo.tick < returned.tick && returned.tick < delivered.tick);
  assert.equal(cargo.scope, 'SHARED_OPTIONAL');
  assert.equal(delivered.scope, 'FACTION_JOB');
  assert.equal(cargo.ownerId, finished.faction.id);
  assert.equal(delivered.payload.quantity, cargo.payload.quantity);
  assert.equal(delivered.payload.col, Number(cargo.payload.quantity) * Rules.salvagePrice());
  assert.equal(projectNecromanceSupplyAtB0(finished).stock, 3);
  assert.equal(projectNecromanceSupplyAtB0(finished).report?.remainingOptionalCargo, finished.optional.remaining);
  conservation(finished, initial);
});

test('canonical combat applies actual damage, equipment, treatment, and injury-based retreat', () => {
  const initial = start(148), finished = advance(initial, 128);
  const fight = finished.fight!;
  assert.deepEqual(fight.enemy.stats, Combat.encounter(1, fight.enemy.stats.speciesId, fight.enemy.stats.rank));
  assert.equal(finished.faction.crew.find(actor => actor.role === 'CARRIER')!.weaponDepth, null);
  assert.equal(finished.faction.crew.find(actor => actor.role === 'ESCORT')!.weaponDepth, 1);
  const actors = new Map([...initial.faction.crew, { ...fight.enemy, hp: fight.enemy.stats.maxHp }].map(actor => [actor.id, actor]));
  const hp = new Map([...actors].map(([id, actor]) => [id, actor.hp]));
  for (const event of finished.events) {
    if (event.kind === 'STRIKE') {
      const actor = actors.get(String(event.payload.actorId))!, target = actors.get(String(event.payload.targetId))!;
      const damage = Math.min(hp.get(target.id)!, Combat.damage(actor.stats.atk, target.stats.def, Number(event.payload.roll)));
      assert.equal(event.payload.damage, damage);
      assert.equal(event.payload.remainingHp, hp.get(target.id)! - damage);
      hp.set(target.id, Number(event.payload.remainingHp));
    } else if (event.kind === 'MEDICINE_USED') {
      const id = String(event.payload.targetId);
      hp.set(id, hp.get(id)! + Number(event.payload.restored));
    }
  }
  assert.equal(end(finished).payload.outcome, 'RETREAT');
  assert.ok(finished.events.some(event => event.kind === 'MEDICINE_USED'));
  assert.deepEqual(finished.faction.crew.map(member => member.hp), finished.faction.crew.map(member => hp.get(member.id)));
  assert.equal(finished.market.salvage, 0);
  assert.equal(finished.optional.remaining, initial.optional.remaining);
  assert.equal(projectNecromanceSupplyAtB0(finished).report?.outcome, 'RETREAT');
  assert.equal(Rules.provisionPrice(), Math.floor(CardinalFloorScaler.getBaseCol(1) / Rules.snapshot().priceDivisor));
  conservation(finished, initial);
});

test('insufficient funds, blocked terrain and incapacitation do not create delivery or a false return', () => {
  for (const [seed, outcome] of [[0, 'PROVISIONS_UNAVAILABLE'], [6, 'PASSAGE_BLOCKED'], [24, 'STRANDED']] as const) {
    const initial = start(seed), finished = advance(initial, 128);
    assert.equal(end(finished).payload.outcome, outcome);
    assert.equal(finished.market.salvage, 0);
    assert.equal(finished.optional.remaining, initial.optional.remaining);
    assert.ok(!finished.events.some(event => event.kind === 'DELIVERED' || event.kind === 'CARGO_RECOVERED'));
    assert.equal(finished.events.some(event => event.kind === 'ROUTE_REACHED' && event.payload.to === 'B0'), outcome === 'PASSAGE_BLOCKED');
    assert.equal(projectNecromanceSupplyAtB0(finished).report === null, outcome === 'STRANDED');
    conservation(finished, initial);
  }
});

test('replayed slices preserve CTB remainder, events and resources without moving past the authorized tick', () => {
  let sliced = start(2);
  const whole = advance(sliced, 128);
  for (const throughTick of [4, 9, 13, 17, 22, 128]) {
    sliced = decodeNecromanceSupply(encodeNecromanceSupply(advance(sliced, throughTick)));
    assert.ok(sliced.events.every(event => event.tick <= throughTick));
    assert.ok(sliced.due === null || sliced.due > throughTick);
  }
  const gameplay = ({ revision: _revision, receipts: _receipts, ...state }: NecromanceSupplyState) => state;
  assert.deepEqual(gameplay(sliced), gameplay(whole));
  const left = Rules.ctbElapsed(0, 17, 0), right = Rules.ctbElapsed(17, 31, left.carry);
  const once = Rules.ctbElapsed(0, 31, 0);
  assert.deepEqual({ ticks: left.ticks + right.ticks, carry: right.carry }, once);
  assert.throws(() => Rules.ctbElapsed(5, 4, 0), /INVALID_INTEGER/);
});

test('the sidecar binds to a real normal opening without writing its story, identity, inventory or save', () => {
  const raw = readFileSync(new URL('../../../../docs/design/necromance-reframe/evidence/nb3-03-2026-11-05/save-story-return.json', import.meta.url), 'utf8');
  const opening = decodeNecromanceSave(raw), before = encodeNecromanceSave(opening);
  const faction = createNecromanceSupplyForOpening(opening);
  const finished = advance(faction, 128);
  assert.equal(finished.initial.worldId, opening.worldId);
  assert.equal(finished.initial.seed, opening.identity.seed);
  assert.ok(finished.events.every(event => event.ownerId === faction.faction.id && event.ownerId !== opening.identity.protagonistId));
  assert.ok(finished.faction.crew.every(actor => actor.id !== opening.identity.cohabitingSoulId));
  assert.equal(encodeNecromanceSave(opening), before);
  assert.throws(() => decodeNecromanceSave(encodeNecromanceSupply(finished)), /INVALID_SHAPE|UNSUPPORTED_SAVE/);
});

test('retries return their own receipts, conflicts are atomic, and the codec rejects forged state', () => {
  const initial = start(2), command = { commandId: 'R1', expectedRevision: 0, throughTick: 12 };
  const first = advanceNecromanceSupply(initial, command), before = canonicalJson(first.state);
  const retry = advanceNecromanceSupply(first.state, command);
  assert.equal(retry.state, first.state);
  assert.deepEqual(retry.resultIds, first.resultIds);
  assert.throws(() => advanceNecromanceSupply(first.state, { ...command, throughTick: 13 }), /ID_CONFLICT/);
  assert.throws(() => advanceNecromanceSupply(first.state, { ...command, commandId: 'R2' }), /REVISION_CONFLICT/);
  assert.throws(() => advanceNecromanceSupply(first.state, { commandId: 'R2', expectedRevision: 1, throughTick: 12 }), /SUPPLY_HORIZON_NOT_ADVANCED/);
  assert.equal(canonicalJson(first.state), before);
  const forged = structuredClone(first.state); forged.market.salvage++;
  assert.throws(() => decodeNecromanceSupply(forged), /SUPPLY_REPLAY_MISMATCH/);
  assert.throws(() => createNecromanceSupply({ ...initial.initial, rulesVersion: 'NB-NARRATIVE-1.0.0' }), /UNSUPPORTED_SUPPLY_RULESET/);
});
