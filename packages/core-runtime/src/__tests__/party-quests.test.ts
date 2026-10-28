import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { createGameSave, GameRuntime, PartyQuestManager as Manager, createCloudCheckpoint, restoreCloudCheckpoint } from '../index.js';
import {decodeLocalSave} from '../store/LocalSaveCodec.js';
import { canonicalJson, sha256 } from '@necromance/cardinal-engine';

test('party quest acceptance and rewards remain independent after another party reports', () => {
  const a = createGameSave(42101, undefined, { partyQuests: 'STANDARD' }), b = createGameSave(42101, undefined, { partyQuests: 'STANDARD' });
  b.profile.partyQuests = Manager.initialize('P0001');
  const ga = new GameRuntime(a), gb = new GameRuntime(b), id = ga.quests.definitions()[0].id;
  assert.throws(() => ga.claimQuest(id));
  const ia = new Manager(a).accept(id, 0), ib = new Manager(b).accept(id, 0);
  assert.notEqual(ia.id, ib.id);
  ga.state.spotExplorePct[1] = 80; ga.state.counters.QUEST_NORMAL_WINS = 100;
  const beforeB = structuredClone(b); ga.claimQuest(id);
  assert.deepEqual(b, beforeB);
  assert.equal(gb.quests.views()[0].ready, false);
  gb.state.spotExplorePct[1] = 80; gb.state.counters.QUEST_NORMAL_WINS = 100;
  gb.claimQuest(id);
  assert.deepEqual(a.inventory.playerWallet, b.inventory.playerWallet);
  const once = structuredClone(a); assert.throws(() => ga.claimQuest(id)); assert.deepEqual(a, once);
});

test('frozen quest definitions and acceptance survive local and cloud restore and reject forged rewards', () => {
  const save = createGameSave(42102, undefined, { partyQuests: 'STORY' });
  const manager = new Manager(save), id = manager.definitions()[0].id;
  manager.accept(id, 12);
  const restored = restoreCloudCheckpoint(createCloudCheckpoint(save));
  assert.deepEqual(restored.profile.partyQuests, save.profile.partyQuests);
  assert.deepEqual(decodeLocalSave(JSON.parse(JSON.stringify(save))).save.profile.partyQuests, save.profile.partyQuests);
  const forged = structuredClone(save), def = forged.profile.partyQuests!.instances[id].definition;
  def.reward.col++;
  const { definitionDigest: _, ...body } = def; def.definitionDigest = sha256(canonicalJson(body));
  assert.throws(() => createCloudCheckpoint(forged));
  assert.throws(() => decodeLocalSave(forged));
});

test('acceptance enforces prerequisites, assets and party slots without charging another wallet', () => {
  const save = createGameSave(42103, undefined, { partyQuests: 'STANDARD' }), g = new GameRuntime(save);
  const first = g.quests.definitions().find(q => q.chain === 'SUPPLY' && q.step === 1)!, second = g.quests.definitions().find(q => q.chain === 'SUPPLY' && q.step === 2)!;
  assert.throws(() => g.acceptQuest(second.id));
  g.acceptQuest(first.id); g.state.spotExplorePct[1] = 80; g.state.counters.QUEST_NORMAL_WINS = 100; g.claimQuest(first.id); g.acceptQuest(second.id);
  save.inventory.playerWallet.col = 0; save.inventory.allies[0].wallet.col = 100000;
  const before = structuredClone(save); assert.throws(() => g.claimQuest(second.id)); assert.deepEqual(save, before);
  save.run.activeSpotId = 'SPOT_02_FIELD'; assert.throws(() => g.acceptQuest(g.quests.definitions().find(q => q.chain === 'ECOLOGY')!.id));
});

test('world completion only unlocks a party offer and never grants its completion or reward', () => {
  const save = createGameSave(42104, undefined, { partyQuests: 'STANDARD' }), manager = new Manager(save, () => true);
  const q = manager.definitions().find(q => q.chain === 'COMPANION' && q.step === 3)!;
  assert.ok(q.objectives.every(o => o.kind !== 'BOSS'));
  assert.equal(save.floors[0].bossRoomState, 0);
  assert.equal(manager.views().find(v => v.id === q.id)!.claimed, false);
  assert.equal(save.inventory.playerWallet.col, 0);
});

test('active contracts are bounded across floors and a rejected seventh acceptance changes nothing', () => {
  const save = createGameSave(42105, undefined, { partyQuests: 'STANDARD' });
  const manager = new Manager(save);
  for (const q of manager.views().filter(v => v.unlocked)) manager.accept(q.id, 0);
  save.profile.currentActiveFloor = 2; save.profile.highestFloorReached = 2;
  const offered = manager.views().filter(v => v.unlocked);
  manager.accept(offered[0].id, 0); manager.accept(offered[1].id, 0);
  assert.equal(Object.keys(save.profile.partyQuests!.instances).length, 6);
  const before = structuredClone(save);
  assert.throws(() => manager.accept(offered[2].id, 0), /limit/);
  assert.deepEqual(save, before);
});

test('existing pre-world authored saves keep definitions and legacy quest behavior through local and cloud restore', async () => {
  const fixture = JSON.parse(await readFile(new URL('../../../../docs/verification/fixtures/pre-world-authored-floor.json', import.meta.url), 'utf8'));
  const save = createGameSave(42106, undefined, { campaign: true, floorDefinitions: [fixture.definition] });
  const before = structuredClone(save); new GameRuntime(save);
  assert.deepEqual(save, before);
  assert.deepEqual(decodeLocalSave(JSON.parse(JSON.stringify(save))).save, save);
  const restored = restoreCloudCheckpoint(createCloudCheckpoint(save));
  assert.deepEqual(restored.profile.floorDefinitions, save.profile.floorDefinitions);
  assert.equal(restored.profile.partyQuests, undefined);
  assert.throws(() => new GameRuntime(restored).acceptQuest('Q_F001_SUPPLY_1'), /not enabled/);
});
