import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { NECROMANCE_CAMPAIGN_VERSION, NECROMANCE_CAMPAIGN_ROUTE_VERSION, NECROMANCE_CAMPAIGN_CITY_VERSION, NECROMANCE_CAMPAIGN_FORT_VERSION, campaignEntryRules, campaignCityRules, campaignFortRules, NECROMANCE_SUPPLY_CONTACT_VERSION, NecromanceCampaignPackage, canonicalJson, sha256 } from '../packages/cardinal-engine/dist/index.js';
import { createNecromanceGame, applyNecromanceCommand, encodeNecromanceSave, decodeNecromanceSave, projectNecromanceCampaign, projectNecromanceStory } from '../packages/core-runtime/dist/index.js';
import { chooseOpeningAuditInput, NECROMANCE_OPENING_AUDIT_CONTRACT, runNecromanceOpeningPath } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import { claimOutput } from './lib/necromance-verification.mjs';

const project = new URL('../', import.meta.url);
try {
  const root = fileURLToPath(project), args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(step && args.length === 0 || args.length === 2 && args[0] === '--output')) throw new Error('Use a fresh --output directory.');
  const directory = await claimOutput(root, step ? resolve(step, 'campaign-artifacts') : args[1]);
  const pack = NecromanceCampaignPackage.bake(NecromanceCampaignPackage.compile(NecromanceCampaignPackage.source()));
  assert.deepEqual(pack, NecromanceCampaignPackage.registered());
  await writeFile(resolve(directory, 'campaign-package.json'), JSON.stringify(pack, null, 2) + '\n', { flag: 'wx' });

  const records = [], cityRecords = [], fortRecords = [], seeds = [0, 2, 42, 101];
  for (const rulesetVersion of [NECROMANCE_CAMPAIGN_VERSION, NECROMANCE_CAMPAIGN_ROUTE_VERSION]) for (const seed of seeds) for (const optionalHunt of [false, true]) {
    const recipe = NECROMANCE_OPENING_AUDIT_CONTRACT.cases.find(c => c.id === 'ONE');
    const opening = runNecromanceOpeningPath(seed, recipe);
    let state = createNecromanceGame({ ...opening.input, rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION });
    for (const command of opening.commands) state = applyNecromanceCommand(state, command).save;
    const initial = state, commands = [];
    const send = operation => {
      const seq = commands.length + 1;
      const command = { producerId: 'CAMPAIGN_AUDIT', commandId: 'CAMPAIGN_AUDIT_' + seq, actionSeq: seq, expectedRevision: state.revision, operation };
      const result = applyNecromanceCommand(state, command);
      assert.equal(applyNecromanceCommand(result.save, command).save, result.save);
      state = result.save;
      commands.push(command);
    };
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion });
    if (optionalHunt) send({ kind: 'RECOVER' });
    const clockBefore = state.world.tick;
    send({ kind: 'CAMPAIGN_ENTER' });
    let battles = 0, movementTicks = 0, surveyOnlyRun = 0, maximumConsecutiveSurveyOnlyDepths = 0;
    const travelStops = rulesetVersion === NECROMANCE_CAMPAIGN_ROUTE_VERSION;
    const entrySeq = state.events.nextSeq;
    while (state.campaign.depth < 9) {
      const { depth } = state.campaign;
      const hunted = depth === 2 && optionalHunt;
      const surveyed = depth > 1 && (!travelStops || !hunted);
      if (surveyed) send({ kind: 'CAMPAIGN_SURVEY' });
      if (hunted) {
        send({ kind: 'CAMPAIGN_HUNT' });
        for (let i = 0; state.combat.phase !== 'SETTLED'; i++) {
          assert.ok(i < 100, 'A regional battle must settle within 100 actions');
          send(chooseOpeningAuditInput(state));
        }
        assert.equal(state.combat.outcome, 'VICTORY');
        const body = state.ownership.opportunities.at(-1);
        send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'ACQUIRE' });
        battles++;
      }
      surveyOnlyRun = surveyed && !hunted ? surveyOnlyRun + 1 : 0;
      maximumConsecutiveSurveyOnlyDepths = Math.max(maximumConsecutiveSurveyOnlyDepths, surveyOnlyRun);
      const beforeMove = state.world.tick;
      send({ kind: 'CAMPAIGN_DESCEND' });
      movementTicks += state.world.tick - beforeMove;
      if (state.campaign.depth === 5) state = decodeNecromanceSave(encodeNecromanceSave(state));
    }
    assert.equal(state.campaign.depth, 9);
    const depthsTraversed = state.events.outbox.filter(event => event.seq >= entrySeq && event.kind === 'CAMPAIGN_REACHED').map(event => event.payload.depth);
    assert.deepEqual(depthsTraversed, [2, 3, 4, 5, 6, 7, 8, 9]);
    assert.equal(movementTicks, (9 - 1) * campaignEntryRules.moveTicks);
    assert.ok(!projectNecromanceStory(state, 'HISTORY').entries.some(e => e.sceneId === 'NB_BEAT_GUILD_CONTACT'));
    send({ kind: 'CAMPAIGN_CONTACT' });
    const scene = projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === 'NB_BEAT_GUILD_CONTACT');
    assert.equal(scene.sourceResultId, state.campaign.contactResultId);
    const reachedTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: scene.entryId, pageIndex: null });
    const saved = encodeNecromanceSave(state);
    state = decodeNecromanceSave(saved);
    assert.equal(encodeNecromanceSave(state), saved);
    assert.equal(state.world.tick, reachedTick);
    assert.ok(!projectNecromanceStory(state, 'HISTORY').entries.some(e => e.sceneId === 'NB_BEAT_WATCHER_REVEALED'));
    const stats = { seed, rulesetVersion, optionalHunt, movementTicks, depthsTraversed, reachedDepth: state.campaign.depth, ticks: reachedTick - clockBefore, battles,
      surveys: commands.filter(c => c.operation.kind === 'CAMPAIGN_SURVEY').length,
      additionalRoundTrips: commands.filter(c => c.operation.kind === 'CAMPAIGN_RETURN').length,
      maximumConsecutiveSurveyOnlyDepths, commands: commands.length };
    const finalDigest = sha256(canonicalJson(state));
    records.push({ ...stats, initial: initial.receipts.initial, openingCommands: initial.receipts.commands, campaignCommands: [...commands], finalDigest });
    if (!travelStops) continue;

    const start = commands.length;
    const beforeCity = state;
    const firstCityEvent = state.events.nextSeq;
    const blocked = kind => assert.throws(() => applyNecromanceCommand(state, {
      producerId: 'CAMPAIGN_AUDIT', commandId: 'CAMPAIGN_AUDIT_' + (commands.length + 1),
      actionSeq: commands.length + 1, expectedRevision: state.revision, operation: { kind }
    }), /CAMPAIGN_PASSAGE_UNCONFIRMED/);
    send({ kind: 'STORY_CLOSE' });
    blocked('CAMPAIGN_DESCEND');
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_CITY_VERSION });
    assert.deepEqual(state.campaign, beforeCity.campaign);
    assert.deepEqual(state.knowledge, beforeCity.knowledge);
    assert.deepEqual(state.world, beforeCity.world);
    const cityChoice = optionalHunt ? 'RESCUE' : 'BYPASS';
    const prepare = () => {
      for (const individualId of state.ownership.ownedIds) {
        if (state.actors.undeadById[individualId].dispersedExpeditionId !== null) send({ kind: 'RECONSTRUCT', individualId });
        send({ kind: 'CATCH_UP', individualId });
      }
      send({ kind: 'PREPARE', deployedIds: state.ownership.ownedIds.slice(0, 3), core: 'DOMINION' });
      send({ kind: 'RECOVER' });
    };
    if (optionalHunt) prepare();
    let extensionMovementTicks = 0;
    const descend = depth => {
      const beforeMove = state.world.tick;
      send({ kind: 'CAMPAIGN_DESCEND' });
      assert.equal(state.campaign.depth, depth);
      extensionMovementTicks += state.world.tick - beforeMove;
    };
    const ridgeVisible = () => projectNecromanceStory(state, 'HISTORY').entries.some(e => e.sceneId === campaignCityRules.ridgeBeatId);
    let rescueOutcome = null, rescueActions = 0;
    descend(12);
    blocked('CAMPAIGN_DESCEND');
    if (optionalHunt) {
      const opportunities = state.ownership.opportunities.length;
      send({ kind: 'CAMPAIGN_HUNT' });
      assert.equal(state.combat.control.objective, 'RESCUE');
      state = decodeNecromanceSave(encodeNecromanceSave(state));
      while (state.combat.phase !== 'SETTLED') {
        assert.ok(rescueActions++ < 100);
        send(chooseOpeningAuditInput(state));
      }
      rescueOutcome = state.combat.outcome;
      assert.equal(state.ownership.opportunities.length, opportunities);
      if (rescueOutcome !== 'VICTORY') {
        assert.equal(state.campaign.depth, 9);
        assert.equal(state.campaign.connectedThrough, 12);
        assert.equal(state.expedition.location, 'SAFE');
        prepare();
        descend(12);
        send({ kind: 'CAMPAIGN_SURVEY' });
      }
    } else send({ kind: 'CAMPAIGN_SURVEY' });
    descend(16);
    blocked('CAMPAIGN_DESCEND');
    send({ kind: 'CAMPAIGN_SURVEY' });
    assert.equal(ridgeVisible(), false);
    descend(20);
    assert.equal(ridgeVisible(), false);
    send({ kind: 'CAMPAIGN_CONTACT' });
    const ridge = projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === campaignCityRules.ridgeBeatId);
    assert.equal(ridge.sourceResultId, state.campaign.ridgeResultId);
    assert.equal(state.campaign.contactResultId, beforeCity.campaign.contactResultId);
    const cityTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: ridge.entryId, pageIndex: null });
    const ridgeSave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(ridgeSave);
    assert.equal(encodeNecromanceSave(state), ridgeSave);
    assert.equal(state.world.tick, cityTick);
    const retracedCity = rescueOutcome !== null && rescueOutcome !== 'VICTORY';
    const cityDepths = state.events.outbox.filter(e => e.seq >= firstCityEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    assert.deepEqual(cityDepths, [...(retracedCity ? [10, 11, 12] : []), 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    assert.equal(extensionMovementTicks, (retracedCity ? 14 : 11) * campaignEntryRules.moveTicks);
    const ridgeDigest = sha256(canonicalJson(state));
    cityRecords.push({ seed, cityChoice, rescueOutcome, rescueActions, retracedCity, cityDepths, cityMovementTicks: extensionMovementTicks,
      ridgeResultId: ridge.sourceResultId, surveys: commands.slice(start).filter(c => c.operation.kind === 'CAMPAIGN_SURVEY').length,
      ticks: cityTick - beforeCity.world.tick, commands: commands.slice(start), sourceDigest: finalDigest, finalDigest: ridgeDigest });

    const fortStart = commands.length, firstFortEvent = state.events.nextSeq, beforeFort = state;
    send({ kind: 'STORY_CLOSE' });
    blocked('CAMPAIGN_DESCEND');
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_FORT_VERSION });
    assert.deepEqual(state.campaign, beforeFort.campaign);
    assert.deepEqual(state.knowledge, beforeFort.knowledge);
    assert.deepEqual(state.world, beforeFort.world);
    extensionMovementTicks = 0;
    descend(24);
    blocked('CAMPAIGN_DESCEND');
    send({ kind: 'CAMPAIGN_SURVEY' });
    descend(25);
    assert.equal(state.expedition.location, 'SAFE');
    assert.equal(state.progression.highestSafeDepth, 25);
    if (optionalHunt) prepare();
    descend(27);
    blocked('CAMPAIGN_DESCEND');
    let blockadeOutcome = null, blockadeActions = 0, spent = 0;
    const choices = projectNecromanceCampaign(state);
    const fight = optionalHunt && choices.canHunt;
    const insufficientFunds = optionalHunt && !choices.canHunt;
    if (fight) {
      const col = state.inventory.wallet.col;
      const expectedCost = choices.blockadeCost;
      send({ kind: 'CAMPAIGN_HUNT' });
      spent = col - state.inventory.wallet.col;
      assert.equal(spent, expectedCost);
      assert.ok(spent > 0);
      assert.equal(state.combat.control.objective, 'DEFEAT');
      state = decodeNecromanceSave(encodeNecromanceSave(state));
      while (state.combat.phase !== 'SETTLED') {
        assert.ok(blockadeActions++ < 150);
        send(seed === 2 && state.combat.phase === 'WAITING_INPUT' ? { kind: 'RETREAT' } : chooseOpeningAuditInput(state));
      }
      blockadeOutcome = state.combat.outcome;
      if (blockadeOutcome === 'VICTORY') {
        const body = state.ownership.opportunities.at(-1);
        assert.equal(body.encounterId, state.combat.encounterId);
        send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'PASS' });
      } else {
        assert.equal(state.campaign.depth, 25);
        assert.equal(state.expedition.location, 'SAFE');
        assert.equal(state.campaign.connectedThrough, 27);
        prepare();
        descend(27);
        send({ kind: 'CAMPAIGN_SURVEY' });
      }
    } else {
      if (insufficientFunds) {
        assert.ok(choices.blockadeCost > state.inventory.wallet.col);
        assert.throws(() => applyNecromanceCommand(state, {
          producerId: 'CAMPAIGN_AUDIT', commandId: 'CAMPAIGN_AUDIT_' + (commands.length + 1),
          actionSeq: commands.length + 1, expectedRevision: state.revision, operation: { kind: 'CAMPAIGN_HUNT' }
        }), /REGIONAL_INSUFFICIENT_COL/);
      }
      send({ kind: 'CAMPAIGN_SURVEY' });
    }
    descend(29);
    blocked('CAMPAIGN_DESCEND');
    const traditionBeat = campaignFortRules.traditionBeatId;
    assert.ok(!projectNecromanceStory(state, 'HISTORY').entries.some(e => e.sceneId === traditionBeat));
    send({ kind: 'CAMPAIGN_CONTACT' });
    const tradition = projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === traditionBeat);
    assert.equal(tradition.sourceResultId, state.campaign.traditionResultId);
    assert.equal(state.knowledge.factsByViewer[state.identity.protagonistId].NB_FACT_SOUL_TRADITION.sourceResultId, tradition.sourceResultId);
    const traditionTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: tradition.entryId, pageIndex: null });
    const fortSave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(fortSave);
    assert.equal(encodeNecromanceSave(state), fortSave);
    assert.equal(state.world.tick, traditionTick);
    send({ kind: 'STORY_CLOSE' });
    descend(33);
    blocked('CAMPAIGN_DESCEND');
    const fortDepths = state.events.outbox.filter(e => e.seq >= firstFortEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    const retraced = blockadeOutcome !== null && blockadeOutcome !== 'VICTORY';
    assert.deepEqual(fortDepths, [21, 22, 23, 24, 25, 26, 27, ...(retraced ? [26, 27] : []), 28, 29, 30, 31, 32, 33]);
    assert.equal(extensionMovementTicks, (retraced ? 15 : 13) * campaignEntryRules.moveTicks);
    fortRecords.push({ seed, fortChoice: fight ? 'PATROL' : 'WATERWAY', blockadeOutcome, blockadeActions, spent, insufficientFunds, retraced, fortDepths,
      movementTicks: extensionMovementTicks, traditionResultId: tradition.sourceResultId, ticks: state.world.tick - beforeFort.world.tick,
      commands: commands.slice(fortStart), sourceDigest: ridgeDigest, finalDigest: sha256(canonicalJson(state)) });
  }
  for (const current of records.filter(record => record.rulesetVersion === NECROMANCE_CAMPAIGN_ROUTE_VERSION)) {
    const old = records.find(record => record.rulesetVersion === NECROMANCE_CAMPAIGN_VERSION && record.seed === current.seed && record.optionalHunt === current.optionalHunt);
    assert.equal(current.commands, old.commands - (current.optionalHunt ? 9 : 8));
    assert.equal(current.battles, old.battles);
    assert.equal(current.surveys, current.optionalHunt ? 2 : 3);
  }
  const digest = sha256(canonicalJson(records));
  await writeFile(resolve(directory, 'campaign-paths.json'), JSON.stringify({ digest, records }, null, 2) + '\n', { flag: 'wx' });
  assert.ok(cityRecords.some(path => path.rescueOutcome === 'VICTORY'), 'At least one canonical rescue must succeed');
  const cityTraceDigest = sha256(canonicalJson(cityRecords));
  await writeFile(resolve(directory, 'campaign-city-paths.json'), JSON.stringify({ digest: cityTraceDigest, records: cityRecords }, null, 2) + '\n', { flag: 'wx' });
  assert.ok(fortRecords.some(path => path.blockadeOutcome === 'VICTORY'), 'At least one canonical patrol fight must succeed');
  assert.ok(fortRecords.some(path => path.blockadeOutcome === 'RETREAT' && path.retraced));
  assert.ok(fortRecords.some(path => path.insufficientFunds && path.fortChoice === 'WATERWAY'));
  const fortTraceDigest = sha256(canonicalJson(fortRecords));
  await writeFile(resolve(directory, 'campaign-fort-paths.json'), JSON.stringify({ digest: fortTraceDigest, records: fortRecords }, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ passed: true, scope: 'CAMPAIGN_THROUGH_CH04_FORT_AND_STATIC_LATER_NARRATIVE', packDigest: pack.digest,
    scenesBaked: pack.scenes.length, chaptersBudgeted: pack.budget.length, paths: records.length, traceDigest: digest,
    pathsSummary: records.map(({ initial, openingCommands, campaignCommands, finalDigest, ...summary }) => summary),
    cityPaths: cityRecords.length, cityTraceDigest,
    cityPathsSummary: cityRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    fortPaths: fortRecords.length, fortTraceDigest,
    fortPathsSummary: fortRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    notExecuted: ['Depth 34 onward and EX runtime reachability', 'Long campaign pacing and hours', 'Physical devices and first-time player review'] }));
} catch (error) {
  console.error(JSON.stringify({ passed: false, message: String(error), stack: error.stack }));
  process.exitCode = 1;
}
