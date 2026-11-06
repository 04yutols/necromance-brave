import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { NECROMANCE_SUPPLY_VERSION, NecromanceSupplyRules, canonicalJson } from '../packages/cardinal-engine/dist/index.js';
import { advanceNecromanceSupply, createNecromanceSupply, createNecromanceSupplyForOpening, decodeNecromanceSave, decodeNecromanceSupply,
  encodeNecromanceSave, encodeNecromanceSupply, projectNecromanceSupplyAtB0 } from '../packages/core-runtime/dist/index.js';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const worldId = 'NB5_SUPPLY';
const horizons = [1, 4, 6, 9, 13, 17, 22, 29, 40, 55, 128];
const expected = ['VICTORY', 'RETREAT', 'STRANDED', 'PASSAGE_BLOCKED', 'PROVISIONS_UNAVAILABLE'];
const checkpoints = new Map();
const gameplay = ({ revision: _revision, receipts: _receipts, ...state }) => state;
const advance = (state, throughTick) => advanceNecromanceSupply(state, {
  commandId: 'S_' + throughTick, expectedRevision: state.revision, throughTick,
}).state;
const openingPath = 'docs/design/necromance-reframe/evidence/nb3-03-2026-11-05/save-story-return.json';

function checkResources(initial, state) {
  assert.equal(state.faction.wallet + state.market.treasury, initial.faction.wallet + initial.market.treasury);
  assert.equal(state.optional.remaining + state.faction.cargo + state.market.salvage, initial.optional.remaining);
  const usedRations = state.events.reduce((sum, event) => sum + (event.payload.rationsSpent ?? 0), 0);
  const usedMedicine = state.events.filter(event => event.kind === 'MEDICINE_USED').length;
  assert.equal(state.market.rations + state.faction.rations + usedRations, initial.market.rations);
  assert.equal(state.market.medicines + state.faction.medicines + usedMedicine, initial.market.medicines);
  assert.ok(state.faction.crew.every(member => member.hp >= 0 && member.hp <= member.stats.maxHp));
  const returned = state.events.find(event => event.kind === 'ROUTE_REACHED' && event.payload.to === 'B0');
  const delivery = state.events.find(event => event.kind === 'DELIVERED');
  assert.ok(!delivery || returned && returned.tick < delivery.tick && delivery.payload.quantity === state.market.salvage);
  assert.ok(!state.market.salvage || delivery);
  assert.ok(state.events.every((event, index) => event.ownerId === state.faction.id && event.tick <= state.acceptedThrough &&
    (index === 0 ? event.causalResultIds.length === 0 : event.causalResultIds[0] === state.events[index - 1].resultId &&
      event.tick >= state.events[index - 1].tick)));
  assert.equal(new Set(state.events.map(event => event.resultId)).size, state.events.length);
}

try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(step && args.length === 0 || args.length === 2 && args[0] === '--output')) throw new Error('Use a fresh --output directory.');
  const output = await claimOutput(root, step ? resolve(step, 'supply-artifacts') : args[1]);
  const samples = [];
  for (let seed = 0; seed < 256; seed++) {
    const initial = createNecromanceSupply({ worldId, seed, rulesVersion: NECROMANCE_SUPPLY_VERSION });
    const once = advance(initial, horizons.at(-1));
    let resumed = initial;
    for (const horizon of horizons) {
      resumed = advance(resumed, horizon);
      assert.ok(resumed.due === null || resumed.due > horizon);
      checkResources(initial, resumed);
      if (horizon === 13) resumed = decodeNecromanceSupply(encodeNecromanceSupply(resumed));
    }
    assert.equal(canonicalJson(gameplay(once)), canonicalJson(gameplay(resumed)));
    const terminal = resumed.events.at(-1);
    assert.ok(['DONE', 'STRANDED'].includes(resumed.stage) && terminal.kind === 'JOB_ENDED');
    const outcome = terminal.payload.outcome;
    assert.ok(expected.includes(outcome));
    const view = projectNecromanceSupplyAtB0(resumed);
    assert.equal(view.stock, resumed.market.salvage);
    assert.equal(view.report === null, outcome === 'STRANDED');
    if (!checkpoints.has(outcome)) checkpoints.set(outcome, encodeNecromanceSupply(resumed));
    samples.push({ seed, outcome, terminalTick: terminal.tick, actions: resumed.fight?.actions ?? 0, ctb: resumed.fight?.count ?? 0,
      medicineUsed: resumed.events.filter(event => event.kind === 'MEDICINE_USED').length,
      remainingHp: resumed.faction.crew.map(actor => actor.hp), stock: resumed.market.salvage, remainingOptional: resumed.optional.remaining,
      gameplayDigest: sha(canonicalJson(gameplay(resumed))) });
  }
  assert.ok(expected.every(outcome => checkpoints.has(outcome)));
  const opening = decodeNecromanceSave(await readFile(resolve(root, openingPath), 'utf8'));
  const original = encodeNecromanceSave(opening);
  const fromOpening = advance(createNecromanceSupplyForOpening(opening), horizons.at(-1));
  assert.equal(encodeNecromanceSave(opening), original);
  assert.ok(fromOpening.events.every(event => event.ownerId !== opening.identity.protagonistId));
  const files = new Map([['trials.json', JSON.stringify(samples, null, 2) + '\n'], ['bound-opening-checkpoint.json', encodeNecromanceSupply(fromOpening) + '\n'],
    ...[...checkpoints].map(([outcome, data]) => [outcome.toLowerCase() + '.json', data + '\n'])]);
  const artifacts = [];
  for (const [name, data] of files) {
    const path = resolve(output, name);
    await writeFile(path, data, { flag: 'wx' });
    const bytes = await readFile(path);
    assert.equal(sha(bytes), sha(data));
    artifacts.push({ path: name, sha256: sha(bytes), bytes: bytes.length });
  }
  const outcomes = Object.fromEntries(expected.map(outcome => [outcome, samples.filter(sample => sample.outcome === outcome).length]));
  console.log(JSON.stringify({ passed: true, scope: 'INDEPENDENT_B0_SUPPLY_RUNTIME', rules: NecromanceSupplyRules.binding(),
    worldId, horizons, trials: samples.length, errors: 0, outcomes, medicineUses: samples.reduce((sum, sample) => sum + sample.medicineUsed, 0),
    resourceConservation: true, identicalWhenSlicedAndReloaded: true, openingUnchanged: true,
    boundOpening: { source: openingPath, digest: sha(original), worldId: opening.worldId, seed: opening.identity.seed, report: projectNecromanceSupplyAtB0(fromOpening) },
    artifacts, notExecuted: ['Shared world clock and claims', 'Normal save composition', 'Player-facing encounters and trade', 'Human and physical-device review'] }));
} catch (error) {
  console.error(JSON.stringify({ passed: false, code: 'SUPPLY_AUDIT_FAILED', message: error.message }));
  process.exitCode = 1;
}
