import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_CAMPAIGN_CITY_VERSION, NECROMANCE_CAMPAIGN_COMMANDER_VERSION, NECROMANCE_CAMPAIGN_VERSION, NECROMANCE_CAMPAIGN_ROUTE_VERSION, NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_EQUIPMENT_AWAKENING_VERSION, NECROMANCE_WORLD_FACTIONS_VERSION, NECROMANCE_FACTIONS_AWAKENING_VERSION, campaignAwakeningRules, campaignCommanderRules, canUpgradeNecromanceCampaign, NecromanceCampaignPackage, sha256, canonicalJson } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, decodeNecromanceSave, encodeNecromanceSave, createNecromanceGame, MemoryNecromanceAdapter, NecromanceSaveStore, projectNecromanceCampaign, projectNecromanceStory } from '../index.js';
import type { Command, NecromanceSave, NewNecromanceGame, Operation } from '../index.js';

const witness = '../../../../docs/design/necromance-reframe/evidence/nb5-03-2026-11-07/run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-main/checkpoint.json';
function send(s: NecromanceSave, kind: Operation) {
  const actionSeq = (s.receipts.byProducer.CAMPAIGN_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(s, { producerId: 'CAMPAIGN_TEST', actionSeq, expectedRevision: s.revision,
    commandId: 'CAMPAIGN_TEST_' + actionSeq, operation: kind }).save;
}

test('campaign bake retains the fixed canon, budgets and EX disclosure gates', () => {
  const p = NecromanceCampaignPackage.registered();
  assert.equal(p.scenes.length, 16);
  assert.equal(p.budget.length, 13);
  assert.equal(p.budget.reduce((sum, row) => sum + row.minHours, 0), 300);
  assert.equal(p.budget.reduce((sum, row) => sum + row.maxHours, 0), 400);
  assert.equal(p.scenes.at(-1)?.depth, 100);
  const wrong = NecromanceCampaignPackage.source();
  wrong.scenes[0].text += ' 魔王の真意。';
  assert.throws(() => NecromanceCampaignPackage.compile(wrong));
  const changed = NecromanceCampaignPackage.source();
  changed.scenes[0].text += ' 荷音が遠ざかった。';
  assert.throws(() => NecromanceCampaignPackage.bake(NecromanceCampaignPackage.compile(changed)), /CAMPAIGN_ARTIFACT/);
  const wrongOrder = NecromanceCampaignPackage.source();
  [wrongOrder.scenes[1], wrongOrder.scenes[2]] = [wrongOrder.scenes[2], wrongOrder.scenes[1]];
  assert.throws(() => NecromanceCampaignPackage.compile(wrongOrder), /CAMPAIGN_CAUSAL_GATE/);
  const extended = NecromanceCampaignPackage.registered(NECROMANCE_CAMPAIGN_COMMANDER_VERSION);
  const duel = extended.scenes.find(scene => scene.beatId === campaignCommanderRules.beatId)!;
  assert.equal(duel.depth, 28);
  assert.equal(duel.irreversible, 'NONE');
  assert.deepEqual(extended.scenes.filter(scene => scene !== duel), p.scenes);
  const wrongDuel = NecromanceCampaignPackage.source(NECROMANCE_CAMPAIGN_COMMANDER_VERSION);
  wrongDuel.scenes.find(scene => scene.beatId === duel.beatId)!.depth = 29;
  assert.throws(() => NecromanceCampaignPackage.compile(wrongDuel), /CAMPAIGN_CAUSAL_GATE/);
  const awakened = NecromanceCampaignPackage.registered(NECROMANCE_CAMPAIGN_AWAKENING_VERSION);
  const awakening = awakened.scenes.find(scene => scene.beatId === campaignAwakeningRules.beatId)!;
  assert.equal(awakening.depth, 78);
  assert.deepEqual(awakening.requiresFacts, ['NB_FACT_HERO_RESOLVE']);
  assert.deepEqual(awakened.scenes.filter(scene => scene !== awakening), extended.scenes);
  const wrongAwakening = NecromanceCampaignPackage.source(NECROMANCE_CAMPAIGN_AWAKENING_VERSION);
  wrongAwakening.scenes.find(scene => scene.beatId === campaignAwakeningRules.beatId)!.depth++;
  assert.throws(() => NecromanceCampaignPackage.compile(wrongAwakening), /CAMPAIGN_CAUSAL_GATE/);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_CAMPAIGN_AWAKENING_VERSION), false);
  assert.equal(canUpgradeNecromanceCampaign(NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_EQUIPMENT_VERSION), false);
});

test('the published campaign replay can upgrade past the gate and explicitly awaken once', () => {
  const path = '../../../../docs/design/necromance-reframe/evidence/nb6-02-2026-11-08/pacing/run/opening-ui-tests/browser-artifacts/tests/necromance-opening-normal--f78be-sor-and-return-in-IndexedDB/campaign-command-trace.json';
  const trace: { initial: NewNecromanceGame; commands: Command[]; finalDigest: string } = JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  let oldSave = createNecromanceGame(trace.initial);
  let passedGate: NecromanceSave | undefined;
  for (const command of trace.commands) {
    oldSave = applyNecromanceCommand(oldSave, command).save;
    if (oldSave.campaign?.depth === 82 && !passedGate) passedGate = oldSave;
  }
  assert.equal(sha256(canonicalJson(oldSave)), trace.finalDigest);
  assert.equal(oldSave.progression.formLearning, null);
  assert.ok(passedGate);
  assert.deepEqual(decodeNecromanceSave(passedGate), passedGate);
  const upgraded = send(passedGate, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_AWAKENING_VERSION });
  assert.deepEqual(upgraded.campaign, passedGate.campaign);
  assert.deepEqual(upgraded.ownership, passedGate.ownership);
  assert.equal(upgraded.progression.formLearning, null);
  assert.equal(projectNecromanceCampaign(upgraded).canAwakenForm, true);
  const learned = send(upgraded, { kind: 'CAMPAIGN_CONTACT' });
  assert.equal(learned.campaign!.depth, 82);
  assert.equal(learned.progression.formLearning?.scope, 'STORY_COOPERATION');
  const scene = projectNecromanceStory(learned, 'HISTORY').entries.at(-1)!;
  assert.equal(scene.sceneId, campaignAwakeningRules.beatId);
  assert.equal(scene.sourceResultId, learned.progression.formLearning?.sourceResultId);
  assert.throws(() => send(learned, { kind: 'CAMPAIGN_CONTACT' }), /CAMPAIGN_CONTACT_UNAVAILABLE/);
  const command = learned.receipts.commands.at(-1)!;
  assert.deepEqual(applyNecromanceCommand(learned, command).save, learned);
  assert.deepEqual(decodeNecromanceSave(learned), learned);
  const afterEnablingEquipment = send(learned, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_AWAKENING_VERSION });
  assert.equal(afterEnablingEquipment.inventory.equipment?.items.length, 5);
  assert.deepEqual(afterEnablingEquipment.progression.formLearning, learned.progression.formLearning);
  assert.deepEqual(decodeNecromanceSave(afterEnablingEquipment), afterEnablingEquipment);
  for (const [oldVersion, newVersion] of [
    [NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_EQUIPMENT_AWAKENING_VERSION],
    [NECROMANCE_WORLD_FACTIONS_VERSION, NECROMANCE_FACTIONS_AWAKENING_VERSION],
  ]) {
    const old = send(passedGate, { kind: 'UPGRADE_EXECUTION', rulesetVersion: oldVersion });
    const next = send(old, { kind: 'UPGRADE_EXECUTION', rulesetVersion: newVersion });
    assert.deepEqual(next.inventory, old.inventory);
    assert.deepEqual(next.world, old.world);
    assert.deepEqual(next.campaign, old.campaign);
    assert.equal(next.progression.formLearning, null);
    const awakened = send(next, { kind: 'CAMPAIGN_CONTACT' });
    assert.deepEqual(awakened.progression.formLearning, learned.progression.formLearning);
    assert.deepEqual(decodeNecromanceSave(awakened), awakened);
  }
});

test('normal save moves one depth at a time and sees the city scene only after personal contact', () => {
  const original = decodeNecromanceSave(readFileSync(new URL(witness, import.meta.url), 'utf8'));
  assert.throws(() => send(original, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_VERSION }), /SAFE_POINT_REQUIRED/);
  let s = send(original, { kind: 'RETURN' });
  const before = s;
  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_VERSION });
  assert.equal(s.schemaVersion, '1.6.0');
  assert.deepEqual(s.world, before.world);
  assert.deepEqual(s.story, before.story);
  assert.deepEqual(s.inventory, before.inventory);
  s = send(s, { kind: 'CAMPAIGN_ENTER' });
  assert.throws(() => send(s, { kind: 'CAMPAIGN_CONTACT' }), /CAMPAIGN_CONTACT_UNAVAILABLE/);
  s = send(s, { kind: 'CAMPAIGN_DESCEND' });
  assert.throws(() => send(s, { kind: 'CAMPAIGN_DESCEND' }), /CAMPAIGN_PASSAGE_UNCONFIRMED/);
  for (let depth = 2; depth <= 8; depth++) {
    assert.equal(s.campaign?.depth, depth);
    s = send(s, { kind: 'CAMPAIGN_SURVEY' });
    s = send(s, { kind: 'CAMPAIGN_DESCEND' });
  }
  assert.equal(s.campaign?.depth, 9);
  assert.equal(s.expedition.location, 'SAFE');
  assert.equal(projectNecromanceStory(s, 'HISTORY').entries.some(e => e.sceneId === 'NB_BEAT_GUILD_CONTACT'), false);
  s = send(s, { kind: 'CAMPAIGN_CONTACT' });
  assert.throws(() => send(s, { kind: 'CAMPAIGN_CONTACT' }), /CAMPAIGN_CONTACT_UNAVAILABLE/);
  assert.throws(() => send(s, { kind: 'CAMPAIGN_DESCEND' }), /CAMPAIGN_PASSAGE_UNCONFIRMED/);
  const history = projectNecromanceStory(s, 'HISTORY');
  const scene = history.entries.find(e => e.sceneId === 'NB_BEAT_GUILD_CONTACT')!;
  assert.equal(scene.sourceResultId, s.campaign!.contactResultId);
  assert.ok(scene.pages[0].text.includes('若い騎士'));
  assert.ok(!history.entries.some(e => e.sceneId === 'NB_BEAT_WATCHER_REVEALED'));
  const reading = send(s, { kind: 'STORY_OPEN', entryId: scene.entryId, pageIndex: null });
  assert.equal(reading.world!.tick, s.world!.tick);
  assert.deepEqual(reading.knowledge, s.knowledge);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(reading)), reading);
});

const historicalPaths = '../../../../docs/design/necromance-reframe/evidence/nb6-02-2026-11-07/entry/run/campaign-entry-audit/campaign-artifacts/campaign-paths.json';

test('published city entry replays exactly and a mid-route upgrade keeps position, time and archived data', async () => {
  const { records } = JSON.parse(readFileSync(new URL(historicalPaths, import.meta.url), 'utf8')) as {
    records: { initial: NewNecromanceGame; openingCommands: Command[]; campaignCommands: Command[]; finalDigest: string }[];
  };
  const old = records[0];
  let replay = createNecromanceGame(old.initial), midRoute: NecromanceSave | undefined;
  for (const command of [...old.openingCommands, ...old.campaignCommands]) {
    replay = applyNecromanceCommand(replay, command).save;
    if (!midRoute && replay.campaign?.depth === 3) midRoute = replay;
  }
  assert.equal(sha256(canonicalJson(replay)), old.finalDigest);
  assert.ok(midRoute);
  const raw = encodeNecromanceSave(midRoute), adapter = new MemoryNecromanceAdapter(), store = new NecromanceSaveStore(adapter);
  await store.import(raw);
  await store.dispatch({ producerId: 'CAMPAIGN_MIGRATION', actionSeq: 1, commandId: 'CAMPAIGN_MIGRATION', expectedRevision: midRoute.revision,
    operation: { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_ROUTE_VERSION } });
  const upgraded = store.snapshot();
  assert.deepEqual(upgraded.campaign, midRoute.campaign);
  assert.deepEqual(upgraded.world, midRoute.world);
  assert.deepEqual(upgraded.story, midRoute.story);
  assert.equal((await adapter.read()).archives.at(-1)?.raw, raw);
  assert.equal(projectNecromanceCampaign(upgraded).nextDepth, 5);
  assert.throws(() => send(upgraded, { kind: 'CAMPAIGN_SURVEY' }), /CAMPAIGN_SURVEY_UNAVAILABLE/);
  const next = send(upgraded, { kind: 'CAMPAIGN_DESCEND' });
  assert.equal(next.campaign?.depth, 5);
  assert.equal(next.world!.tick - upgraded.world!.tick, 6);
  assert.deepEqual(next.events.outbox.filter(event => event.seq >= upgraded.events.nextSeq).map(event => event.payload.depth), [4, 5]);
  assert.throws(() => send(next, { kind: 'CAMPAIGN_DESCEND' }), /CAMPAIGN_PASSAGE_UNCONFIRMED/);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(next)), next);
});

test('city continuation requires firsthand contact at both ends and preserves the unlocked route after return', () => {
  const original = decodeNecromanceSave(readFileSync(new URL(witness, import.meta.url), 'utf8'));
  let s = send(original, { kind: 'RETURN' });
  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_CITY_VERSION });
  s = send(s, { kind: 'CAMPAIGN_ENTER' });
  s = send(s, { kind: 'CAMPAIGN_DESCEND' });
  for (const depth of [2, 5, 8]) {
    assert.equal(s.campaign?.depth, depth);
    s = send(s, { kind: 'CAMPAIGN_SURVEY' });
    s = send(s, { kind: 'CAMPAIGN_DESCEND' });
  }
  assert.equal(s.campaign?.depth, 9);
  assert.equal(projectNecromanceCampaign(s).canDescend, false);
  assert.throws(() => send(s, { kind: 'CAMPAIGN_DESCEND' }), /CAMPAIGN_PASSAGE_UNCONFIRMED/);
  s = send(s, { kind: 'CAMPAIGN_CONTACT' });
  s = send(s, { kind: 'CAMPAIGN_DESCEND' });
  assert.equal(s.campaign?.depth, 12);
  assert.equal(projectNecromanceCampaign(s).rescueEncounter, true);
  assert.throws(() => send(s, { kind: 'CAMPAIGN_CONTACT' }), /CAMPAIGN_CONTACT_UNAVAILABLE/);
  for (const depth of [12, 16]) {
    assert.equal(s.campaign?.depth, depth);
    s = send(s, { kind: 'CAMPAIGN_SURVEY' });
    s = send(s, { kind: 'CAMPAIGN_DESCEND' });
  }
  assert.equal(s.campaign?.depth, 20);
  const ridge = NecromanceCampaignPackage.registered().scenes.find(scene => scene.beatId === 'NB_BEAT_VILLAGE_ABANDONED')!;
  const facts = (save: NecromanceSave) => save.knowledge!.factsByViewer[save.identity.protagonistId];
  assert.ok(ridge.grantsFacts.every(id => !facts(s)[id]));
  s = send(s, { kind: 'CAMPAIGN_CONTACT' });
  assert.ok(ridge.grantsFacts.every(id => facts(s)[id].sourceResultId === s.campaign?.ridgeResultId));
  assert.throws(() => send(s, { kind: 'CAMPAIGN_CONTACT' }), /CAMPAIGN_CONTACT_UNAVAILABLE/);
  const ridgeResultId = s.campaign?.ridgeResultId;
  s = send(s, { kind: 'CAMPAIGN_RETURN' });
  assert.equal(s.campaign?.active, false);
  s = send(s, { kind: 'CAMPAIGN_ENTER' });
  assert.equal(s.campaign?.depth, 20);
  assert.equal(s.campaign?.ridgeResultId, ridgeResultId);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(s)), s);
});
