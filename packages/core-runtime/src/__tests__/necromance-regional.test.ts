import assert from 'node:assert/strict';
import test from 'node:test';
import { NECROMANCE_REGIONAL_GENERATOR as generatorVersion, NECROMANCE_REGIONAL_VERSION as rulesetVersion,
  NECROMANCE_SUPPLY_CONTACT_VERSION, NecromanceRegionalRules as Rules, NecromanceExecutionRules } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave, MemoryNecromanceAdapter,
  NecromanceSaveStore, projectNecromanceRegionalExpedition } from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';

const input = { worldId: 'REGIONAL_CORE_TEST', seed: 42, rulesetVersion, purpose: 'AUDIT' } as const;
const command = (s: NecromanceSave, operation: Operation) => ({ producerId: 'TEST', commandId: 'R_' + s.revision, actionSeq: s.revision + 1, expectedRevision: s.revision, operation });
const send = (s: NecromanceSave, operation: Operation) => applyNecromanceCommand(s, command(s, operation)).save;
const configure = { kind: 'REGIONAL_CONFIGURE', profile: 'STANDARD', depth: 25 } as const;
const move = (s: NecromanceSave, destination: 'APPROACH' | 'SURVEY' | 'HABITAT' | 'EXIT') => send(s, { kind: 'REGIONAL_MOVE', destination });

test('regional generation validates its source and preserves geography, body eligibility and canonical scaling', () => {
  const pack = Rules.generate({ generatorVersion, seed: 42, depth: 25 });
  assert.equal(pack.geography.chapterId, 'CH04');
  assert.equal(pack.geography.regionId, 'NR_WAR_FORT');
  assert.equal(pack.geography.scalingFloor, 25);
  assert.equal(pack.response.suggestedCore, 'BINDING');
  assert.deepEqual(pack.work.habitat.encounter, NecromanceExecutionRules.encounter(25, pack.work.habitat.encounter.speciesId, pack.work.habitat.encounter.rank));
  assert.equal(Rules.validate(pack).valid, true);
  assert.throws(() => Rules.validate({ ...pack, geography: { ...pack.geography, scalingFloor: 4 } }), /REGIONAL_PACKAGE_DRIFT/);
  assert.throws(() => Rules.generate({ generatorVersion, seed: 42, depth: 100 }), /INVALID_INTEGER/);
  assert.throws(() => Rules.generate({ generatorVersion, seed: 42, depth: 0 }), /INVALID_INTEGER/);
  const rescue = Rules.generate({ generatorVersion, seed: 42, depth: 61 });
  assert.equal(rescue.work.habitat.body, null);
  assert.equal(rescue.work.habitat.objective, 'RESCUE');
  assert.equal(rescue.response.suggestedCore, 'WARD');
});

test('the regional survey reaches the exit without payment or a battle; inaccessible branches stay gated', () => {
  const s = send(createNecromanceGame(input), configure), col = s.inventory.wallet.col;
  assert.throws(() => move(s, 'EXIT'), /REGIONAL_ROUTE_UNAVAILABLE/);
  assert.throws(() => send(s, { kind: 'DEPART' }), /REGIONAL_ROUTE_REQUIRED/);
  assert.throws(() => send(s, configure), /REGIONAL_CONFIGURATION_UNAVAILABLE/);
  const approach = move(s, 'APPROACH');
  assert.deepEqual(projectNecromanceRegionalExpedition(approach).moves, ['SURVEY']);
  assert.throws(() => move(approach, 'HABITAT'), /REGIONAL_ROUTE_UNAVAILABLE/);
  let survey = move(approach, 'SURVEY');
  assert.throws(() => move(survey, 'EXIT'), /REGIONAL_ROUTE_UNAVAILABLE/);
  survey = send(survey, { kind: 'REGIONAL_WORK' });
  const returned = send(move(survey, 'EXIT'), { kind: 'REGIONAL_RETURN' });
  assert.equal(returned.regional?.reachedExit, true);
  assert.equal(returned.expedition.location, 'SAFE');
  assert.equal(returned.inventory.wallet.col, col);
  assert.equal(returned.combat, null);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(returned)), returned);
});

test('purchase is atomic and replayable, and regional checkpoints never enter normal storage', async () => {
  const normal = createNecromanceGame({ worldId: input.worldId, seed: input.seed, rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION });
  assert.throws(() => send(normal, configure), /REGIONAL_AUDIT_REQUIRED/);
  assert.throws(() => createNecromanceGame({ worldId: input.worldId, seed: input.seed, rulesetVersion }), /REGIONAL_AUDIT_REQUIRED/);
  const s = send(createNecromanceGame(input), configure);
  const buy = command(s, { kind: 'REGIONAL_PROVISION' });
  const paid = applyNecromanceCommand(s, buy).save;
  assert.equal(s.inventory.wallet.col - paid.inventory.wallet.col, projectNecromanceRegionalExpedition(s).package.work.habitat.supplyCost);
  assert.equal(applyNecromanceCommand(paid, buy).save, paid);
  assert.throws(() => send(paid, { kind: 'REGIONAL_PROVISION' }), /REGIONAL_PROVISION_UNAVAILABLE/);
  assert.deepEqual(projectNecromanceRegionalExpedition(move(paid, 'APPROACH')).moves, ['SURVEY', 'HABITAT']);
  const raw = encodeNecromanceSave(paid);
  const changed = JSON.parse(raw);
  changed.regional.depth = 99;
  assert.throws(() => decodeNecromanceSave(changed), /SAVE_REPLAY_MISMATCH/);
  await assert.rejects(new NecromanceSaveStore(new MemoryNecromanceAdapter()).import(raw), /AUDIT_NOT_NORMAL_SAVE/);
});
