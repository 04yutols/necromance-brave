import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { NECROMANCE_WORLD_VERSION, NecromanceExecutionRules, NecromanceWorldRules } from '../packages/cardinal-engine/dist/index.js';
import { advanceNecromanceSupply, applyNecromanceCommand, canClaimOpeningSalvage, createNecromanceGame, decodeNecromanceSave,
  encodeNecromanceSave, getNecromanceOpeningProgress, projectNecromanceWorld } from '../packages/core-runtime/dist/index.js';
import { NECROMANCE_OPENING_AUDIT_CONTRACT, runNecromanceOpeningPath } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const naturalRoot = 'docs/design/necromance-reframe/evidence/nb4-05-2026-11-06';
const binding = NecromanceExecutionRules.binding(NECROMANCE_WORLD_VERSION);
function apply(state, operation) {
  const envelope = { producerId: 'WORLD_AUDIT', commandId: 'WORLD_AUDIT_' + state.revision,
    actionSeq: (state.receipts.byProducer.WORLD_AUDIT?.highWater ?? 0) + 1, expectedRevision: state.revision, operation };
  const result = applyNecromanceCommand(state, envelope);
  assert.equal(applyNecromanceCommand(result.save, envelope).save, result.save);
  return result.save;
}
function witness(seed, delay, expected) {
  const setup = NECROMANCE_OPENING_AUDIT_CONTRACT.cases.find(item => item.id === 'ONE');
  const source = runNecromanceOpeningPath(seed, setup);
  const initial = createNecromanceGame({ ...source.input, rulesetVersion: NECROMANCE_WORLD_VERSION });
  const baseline = advanceNecromanceSupply(initial.world.supply, { commandId: 'BASELINE', expectedRevision: 0, throughTick: 128 }).state;
  const delivery = baseline.events.find(event => event.kind === 'CARGO_RECOVERED');
  let state = apply(initial, { kind: 'WORLD_WAIT', ticks: delay });
  for (const command of source.commands) {
    state = applyNecromanceCommand(state, { ...command, expectedRevision: state.revision }).save;
    if (canClaimOpeningSalvage(state)) break;
  }
  assert.ok(canClaimOpeningSalvage(state));
  const before = encodeNecromanceSave(state);
  const next = apply(decodeNecromanceSave(before), { kind: 'WORLD_CLAIM_SALVAGE' });
  assert.equal(next.world.tick, delivery.tick);
  assert.equal(next.world.optional.status, expected);
  const result = next.world.supply.events.find(event => event.resultId === next.world.optional.resultId);
  const contenders = [initial.identity.protagonistId, initial.world.supply.faction.id];
  const expectedChoice = NecromanceWorldRules.chooseClaim(seed, result.instanceId, delivery.tick, contenders.reverse());
  assert.deepEqual(result.payload.candidates, expectedChoice.candidates);
  assert.equal(result.payload.winnerId, expectedChoice.winnerId);
  assert.equal(next.world.supply.events.some(event => event.kind === 'CARGO_RECOVERED'), expected === 'LOST');
  assert.deepEqual(next.story, state.story);
  assert.deepEqual(next.ownership, state.ownership);
  assert.deepEqual(next.knowledge, state.knowledge);
  assert.deepEqual(next.inventory, state.inventory);
  return { next, result, seed, delay };
}

try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(step && args.length === 0 || args.length === 2 && args[0] === '--output')) throw new Error('Use a fresh --output directory.');
  const directory = await claimOutput(root, step ? resolve(step, 'world-artifacts') : args[1]);
  const source = JSON.parse(await readFile(resolve(root, naturalRoot, 'verification.json'), 'utf8'));
  const artifacts = [], journeys = [], claims = [];
  async function persist(name, save) {
    const raw = encodeNecromanceSave(save);
    assert.equal(encodeNecromanceSave(decodeNecromanceSave(raw)), raw);
    const path = resolve(directory, name);
    await writeFile(path, raw + '\n', { flag: 'wx' });
    const bytes = await readFile(path);
    artifacts.push({ path: name, sha256: sha(bytes), bytes: bytes.length });
  }
  for (const record of source.journeys) {
    const old = decodeNecromanceSave(await readFile(resolve(root, naturalRoot, record.checkpoint), 'utf8'));
    const original = encodeNecromanceSave(old);
    let state = createNecromanceGame({ ...old.receipts.initial, rulesetVersion: NECROMANCE_WORLD_VERSION });
    let midBattle = false;
    for (const command of old.receipts.commands) {
      state = applyNecromanceCommand(state, command).save;
      if (!midBattle && state.combat?.phase !== 'SETTLED' && state.combat?.actionCount) {
        const raw = encodeNecromanceSave(state);
        state = decodeNecromanceSave(raw);
        assert.equal(encodeNecromanceSave(state), raw);
        midBattle = true;
      }
      assert.ok(state.world.supply.events.every(event => event.tick <= state.world.tick));
    }
    assert.ok(midBattle && getNecromanceOpeningProgress(state).complete);
    for (const key of ['story', 'knowledge', 'inventory', 'ownership', 'progression', 'identity', 'events']) assert.deepEqual(state[key], old[key]);
    assert.equal(encodeNecromanceSave(old), original);
    await persist(record.route + '-returned.json', state);
    journeys.push({ route: record.route, seed: state.identity.seed, worldId: state.worldId, revision: state.revision, tick: state.world.tick,
      carry: state.world.ctbCarry, midBattleResume: midBattle, exactPlayerProgress: true, public: projectNecromanceWorld(state) });
  }
  for (const [seed, delay, expected] of [[5, 1, 'LOST'], [7, 3, 'WON']]) {
    const { next, result } = witness(seed, delay, expected);
    await persist('tie-' + expected.toLowerCase() + '.json', next);
    claims.push({ seed, delay, tick: next.world.tick, status: next.world.optional.status, quantity: next.world.optional.quantity,
      candidates: result.payload.candidates, winnerId: result.payload.winnerId, instanceId: result.instanceId });
  }
  console.log(JSON.stringify({ passed: true, scope: 'SHARED_OPENING_WORLD_NOT_FULL_WORLD', binding, journeys, claims, artifacts,
    notExecuted: ['Later chapters and multiple factions', 'Player-facing encounter and trade evaluation', 'Physical-device and first-time human review'] }));
} catch (error) {
  console.error(JSON.stringify({ passed: false, code: 'OPENING_WORLD_AUDIT_FAILED', message: error.message }));
  process.exitCode = 1;
}
