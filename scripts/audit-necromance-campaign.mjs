import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { NECROMANCE_CAMPAIGN_VERSION, NECROMANCE_CAMPAIGN_ROUTE_VERSION, NECROMANCE_CAMPAIGN_CITY_VERSION,
  NECROMANCE_CAMPAIGN_FORT_VERSION, NECROMANCE_CAMPAIGN_TEMPLE_VERSION, NECROMANCE_CAMPAIGN_BASIN_VERSION,
  NECROMANCE_CAMPAIGN_GATEWAY_VERSION, NECROMANCE_CAMPAIGN_FOREST_VERSION, NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION, NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION,
  NECROMANCE_CAMPAIGN_FINALE_VERSION, campaignFinaleRules, NECROMANCE_CAMPAIGN_COMMANDER_VERSION, campaignCommanderRules,
  campaignEntryRules, campaignCityRules, campaignFortRules, campaignTempleRules, campaignBasinRules, campaignGatewayRules, campaignForestRules,
  campaignCastleGateRules, campaignThroneApproachRules, NecromanceExecutionRules, necromanceCombatTuning,
  NECROMANCE_SUPPLY_CONTACT_VERSION, NECROMANCE_REGIONAL_GENERATOR, NecromanceRegionalRules,
  NecromanceCampaignPackage, canonicalJson, sha256 } from '../packages/cardinal-engine/dist/index.js';
import { createNecromanceGame, applyNecromanceCommand, encodeNecromanceSave, decodeNecromanceSave,
  projectNecromanceCampaign, projectNecromanceStory } from '../packages/core-runtime/dist/index.js';
import { chooseOpeningAuditInput, NECROMANCE_OPENING_AUDIT_CONTRACT, runNecromanceOpeningPath } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import { claimOutput } from './lib/necromance-verification.mjs';

function auditCommanderRoute(initial, seed, optionalHunt) {
  let state = initial;
  const commands = [];
  const envelope = operation => {
    const actionSeq = commands.length + 1;
    return { producerId: 'COMMANDER_AUDIT', commandId: 'COMMANDER_AUDIT_' + actionSeq, actionSeq, expectedRevision: state.revision, operation };
  };
  const send = operation => {
    const command = envelope(operation);
    state = applyNecromanceCommand(state, command).save;
    assert.equal(applyNecromanceCommand(state, command).save, state);
    commands.push(command);
  };
  const reject = (kind, error) => assert.throws(() => applyNecromanceCommand(state, envelope({ kind })), error);
  const move = depth => {
    send({ kind: 'CAMPAIGN_DESCEND' });
    assert.equal(state.campaign.depth, depth);
  };
  const prepare = () => {
    for (const individualId of state.ownership.ownedIds) {
      if (state.actors.undeadById[individualId].dispersedExpeditionId !== null) send({ kind: 'RECONSTRUCT', individualId });
      send({ kind: 'CATCH_UP', individualId });
    }
    send({ kind: 'PREPARE', deployedIds: state.ownership.ownedIds.slice(0, 3), core: 'DOMINION' });
    send({ kind: 'RECOVER' });
  };
  const fight = (mode, limit) => {
    let actions = 0;
    const enemy = state.combat.participants.find(p => p.role === 'ENEMY');
    while (state.combat.phase !== 'SETTLED') {
      assert.ok(actions++ < limit);
      const waiting = state.combat.phase === 'WAITING_INPUT';
      send(waiting && mode === 'RETREAT' ? { kind: 'RETREAT' } :
        waiting && mode === 'SOLO_ATTACK' ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id } :
        waiting && mode === 'SOLO_TACTICAL' && state.combat.control.metrics.interrupts > 0 ?
          { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id } :
          chooseOpeningAuditInput(state));
      if (actions === 3 && mode !== 'PATROL') state = decodeNecromanceSave(encodeNecromanceSave(state));
    }
    return { mode, outcome: state.combat.outcome, actions, metrics: state.combat.control.metrics };
  };
  if (state.presentation.narrative.cursor) send({ kind: 'STORY_CLOSE' });
  send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_COMMANDER_VERSION });
  assert.deepEqual(state.campaign, initial.campaign);
  assert.deepEqual(state.knowledge, initial.knowledge);
  move(24);
  send({ kind: 'CAMPAIGN_SURVEY' });
  move(25);
  prepare();
  const firstAttempt = seed === 0 && !optionalHunt ? 'SOLO_ATTACK' : seed === 2 && optionalHunt ? 'RETREAT' : null;
  const solo = seed === 101 && !optionalHunt;
  if (solo || firstAttempt === 'SOLO_ATTACK') send({ kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
  if (firstAttempt !== 'SOLO_ATTACK') send({ kind: 'CAMPAIGN_REFIT' });
  move(27);
  let patrol = null;
  if (optionalHunt && projectNecromanceCampaign(state).canHunt) {
    send({ kind: 'CAMPAIGN_HUNT' });
    patrol = fight('PATROL', 200);
    if (patrol.outcome === 'VICTORY') send({ kind: 'ACQUIRE', opportunityId: state.ownership.opportunities.at(-1).opportunityId, choice: 'PASS' });
    else {
      assert.equal(state.campaign.depth, 25);
      prepare();
      move(27);
    }
  }
  if (patrol?.outcome !== 'VICTORY') send({ kind: 'CAMPAIGN_SURVEY' });
  const rewards = Object.keys(state.progression.rewards).length, opportunities = state.ownership.opportunities.length;
  const { depth, beatId, encounter } = campaignCommanderRules;
  const observed = () => projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === beatId);
  const duel = mode => {
    move(depth);
    reject('CAMPAIGN_DESCEND', /CAMPAIGN_PASSAGE_UNCONFIRMED/);
    reject('CAMPAIGN_CONTACT', /CAMPAIGN_COMMANDER_VICTORY_REQUIRED/);
    assert.equal(observed(), undefined);
    assert.equal(projectNecromanceCampaign(state).canConfront, true);
    const col = state.inventory.wallet.col;
    send({ kind: 'CAMPAIGN_CONFRONT' });
    const firstCombatEvent = state.events.nextSeq;
    assert.deepEqual(state.combat.definition, NecromanceExecutionRules.encounter(depth, encounter.scalingSpeciesId, encounter.rank));
    assert.deepEqual(state.combat.storyActor.origin, encounter.origin);
    assert.equal(state.combat.control.hazard, encounter.hazard);
    assert.equal(state.inventory.wallet.col, col);
    const result = fight(mode, 250);
    const combatEvents = state.events.outbox.filter(e => e.seq >= firstCombatEvent);
    const firstTell = combatEvents.find(e => e.kind === 'ENEMY_PREPARED');
    const firstHeroAction = combatEvents.find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === state.identity.protagonistId);
    assert.ok(firstTell);
    if (firstHeroAction) assert.ok(firstTell.seq < firstHeroAction.seq);
    assert.equal(state.ownership.opportunities.length, opportunities);
    assert.equal(observed(), undefined);
    return result;
  };
  const attempts = [];
  if (firstAttempt) {
    attempts.push(duel(firstAttempt));
    assert.equal(attempts[0].outcome, firstAttempt === 'RETREAT' ? 'RETREAT' : 'DEFEAT');
    assert.equal(state.campaign.depth, 25);
    assert.equal(state.expedition.location, 'SAFE');
    assert.equal(Object.keys(state.progression.rewards).length, rewards);
    prepare();
    if (state.inventory.weapon.depth < 25) send({ kind: 'CAMPAIGN_REFIT' });
    move(27);
  }
  attempts.push(duel(solo ? 'SOLO_TACTICAL' : 'PREPARED'));
  assert.equal(attempts.at(-1).outcome, 'VICTORY', JSON.stringify({ seed, optionalHunt, attempts }));
  if (solo) {
    const enemy = state.combat.participants.find(p => p.role === 'ENEMY');
    assert.ok(state.inventory.resourcesByOwner[enemy.id].hp > 0);
    assert.equal(state.combat.control.metrics.undeadOpportunities, 0);
  }
  assert.equal(Object.keys(state.progression.rewards).length, rewards + 1);
  reject('CAMPAIGN_CONFRONT', /CAMPAIGN_CONFRONT_UNAVAILABLE/);
  reject('CAMPAIGN_DESCEND', /CAMPAIGN_PASSAGE_UNCONFIRMED/);
  send({ kind: 'CAMPAIGN_CONTACT' });
  const entry = observed();
  const resultId = state.campaign.commanderDuelResultId;
  assert.equal(entry.sourceResultId, resultId);
  const contact = state.events.outbox.find(e => e.kind === 'CAMPAIGN_CONTACT_RECORDED' && e.payload.resultId === resultId);
  assert.equal(contact.payload.commanderId, encounter.origin.sourceId);
  assert.equal(contact.payload.outcome, 'NONLETHAL');
  assert.equal(contact.payload.causalVictoryResultId, state.campaign.commanderVictoryResultId);
  reject('CAMPAIGN_CONTACT', /CAMPAIGN_CONTACT_UNAVAILABLE/);
  send({ kind: 'STORY_OPEN', entryId: entry.entryId, pageIndex: null });
  state = decodeNecromanceSave(encodeNecromanceSave(state));
  assert.equal(state.presentation.narrative.cursor.entryId, entry.entryId);
  send({ kind: 'STORY_CLOSE' });
  move(29);
  send({ kind: 'CAMPAIGN_CONTACT' });
  const tradition = state.events.outbox.find(e => e.kind === 'CAMPAIGN_CONTACT_RECORDED' && e.payload.resultId === state.campaign.traditionResultId);
  assert.equal(tradition.payload.causalDuelResultId, resultId);
  move(33);
  return { seed, optionalHunt, patrol, attempts, resultId, traditionResultId: state.campaign.traditionResultId,
    ticks: state.world.tick - initial.world.tick, commands, sourceDigest: sha256(canonicalJson(initial)), finalDigest: sha256(canonicalJson(state)) };
}

const project = new URL('../', import.meta.url);
try {
  const root = fileURLToPath(project), args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(step && args.length === 0 || args.length === 2 && args[0] === '--output')) throw new Error('Use a fresh --output directory.');
  const directory = await claimOutput(root, step ? resolve(step, 'campaign-artifacts') : args[1]);
  const pack = NecromanceCampaignPackage.bake(NecromanceCampaignPackage.compile(NecromanceCampaignPackage.source()));
  assert.deepEqual(pack, NecromanceCampaignPackage.registered());
  await writeFile(resolve(directory, 'campaign-package.json'), JSON.stringify(pack, null, 2) + '\n', { flag: 'wx' });
  const commanderPackage = NecromanceCampaignPackage.registered(NECROMANCE_CAMPAIGN_COMMANDER_VERSION);
  assert.equal(commanderPackage.scenes.length, pack.scenes.length + 1);
  assert.deepEqual(commanderPackage.scenes.filter(scene => scene.beatId !== campaignCommanderRules.beatId), pack.scenes);
  await writeFile(resolve(directory, 'campaign-commander-package.json'), JSON.stringify(commanderPackage, null, 2) + '\n', { flag: 'wx' });

  const records = [], cityRecords = [], fortRecords = [], templeRecords = [], basinRecords = [], gatewayRecords = [], forestRecords = [];
  const castleGateRecords = [], throneApproachRecords = [], finaleRecords = [], commanderRecords = [];
  const seeds = [0, 2, 42, 101];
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
    const commander = auditCommanderRoute(beforeFort, seed, optionalHunt);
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
    const fortDigest = sha256(canonicalJson(state));
    fortRecords.push({ seed, fortChoice: fight ? 'PATROL' : 'WATERWAY', blockadeOutcome, blockadeActions, spent, insufficientFunds, retraced, fortDepths,
      movementTicks: extensionMovementTicks, traditionResultId: tradition.sourceResultId, ticks: state.world.tick - beforeFort.world.tick,
      commands: commands.slice(fortStart), sourceDigest: ridgeDigest, finalDigest: fortDigest });
    const legacyUpgrade = { producerId: 'COMMANDER_LEGACY', commandId: 'COMMANDER_LEGACY_1', actionSeq: 1, expectedRevision: state.revision,
      operation: { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_COMMANDER_VERSION } };
    const migrated = applyNecromanceCommand(state, legacyUpgrade).save;
    assert.deepEqual(migrated.campaign, { ...state.campaign, commanderLegacyPassage: true });
    assert.deepEqual(migrated.presentation, state.presentation);
    assert.deepEqual(migrated.knowledge, state.knowledge);
    assert.equal(projectNecromanceCampaign(migrated).canDescend, true);
    assert.equal(projectNecromanceCampaign(migrated).commanderObserved, false);
    commanderRecords.push({ ...commander, legacyUpgrade: { sourceDigest: fortDigest, command: legacyUpgrade, finalDigest: sha256(canonicalJson(migrated)) } });

    const templeStart = commands.length, firstTempleEvent = state.events.nextSeq, beforeTemple = state;
    const rejects = (operation, reason) => assert.throws(() => applyNecromanceCommand(state, {
      producerId: 'CAMPAIGN_AUDIT', commandId: 'CAMPAIGN_AUDIT_' + (commands.length + 1),
      actionSeq: commands.length + 1, expectedRevision: state.revision, operation
    }), reason);
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_TEMPLE_VERSION });
    assert.deepEqual(state.campaign, beforeTemple.campaign);
    assert.deepEqual(state.knowledge, beforeTemple.knowledge);
    assert.deepEqual(state.world, beforeTemple.world);
    extensionMovementTicks = 0;
    descend(34);
    assert.equal(state.expedition.location, 'SAFE');
    assert.equal(state.progression.highestSafeDepth, 34);
    rejects({ kind: 'CAMPAIGN_CONFRONT' }, /CAMPAIGN_CONFRONT_UNAVAILABLE/);
    const templeBattle = retreat => {
      send({ kind: 'CAMPAIGN_CONFRONT' });
      assert.deepEqual(state.combat.storyActor.origin, campaignTempleRules.encounter.origin);
      const witnessId = state.campaign.knightWitnessId;
      assert.ok(witnessId);
      let actions = 0;
      const formation = state.ownership.deployedIds.length, heroLevel = state.progression.hero.level, weaponDepth = state.inventory.weapon.depth;
      while (state.combat.phase !== 'SETTLED') {
        assert.ok(actions++ < 150);
        send(retreat && state.combat.phase === 'WAITING_INPUT' ? { kind: 'RETREAT' } : chooseOpeningAuditInput(state));
        if (actions === 3) state = decodeNecromanceSave(encodeNecromanceSave(state));
      }
      return { outcome: state.combat.outcome, actions, formation, heroLevel, weaponDepth, metrics: state.combat.control.metrics };
    };
    const attempts = [], opportunitiesBefore = state.ownership.opportunities.length, rewardsBefore = Object.keys(state.progression.rewards).length;
    const failedFirst = seed === 0 && !optionalHunt, retreatFirst = seed === 2 && optionalHunt;
    const refit = () => {
      const previous = state.inventory.weapon;
      send({ kind: 'CAMPAIGN_REFIT' });
      assert.notEqual(state.inventory.weapon.id, previous.id);
      assert.equal(state.inventory.weapon.depth, campaignTempleRules.campDepth);
      rejects({ kind: 'CAMPAIGN_REFIT' }, /CAMPAIGN_REFIT_UNAVAILABLE/);
    };
    if (failedFirst) {
      send({ kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
      send({ kind: 'RECOVER' });
    } else {
      prepare();
      if (seed !== 2 || optionalHunt) refit();
    }
    const enterSanctum = () => {
      descend(36);
      if (!state.campaign.surveyed.includes(36)) {
        blocked('CAMPAIGN_DESCEND');
        send({ kind: 'CAMPAIGN_SURVEY' });
      }
      descend(38);
      blocked('CAMPAIGN_DESCEND');
      rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_KNIGHT_VICTORY_REQUIRED/);
    };
    enterSanctum();
    if (failedFirst || retreatFirst) {
      const attempt = templeBattle(retreatFirst);
      attempts.push(attempt);
      assert.equal(attempt.outcome, failedFirst ? 'DEFEAT' : 'RETREAT');
      assert.equal(state.campaign.depth, 34);
      assert.equal(state.campaign.connectedThrough, 38);
      assert.equal(state.expedition.location, 'SAFE');
      assert.equal(state.campaign.knightVictoryResultId, undefined);
      assert.equal(state.campaign.knightResultId, undefined);
      assert.equal(Object.keys(state.progression.rewards).length, rewardsBefore);
      prepare();
      if (failedFirst) refit();
      enterSanctum();
    }
    const attempt = templeBattle(false);
    attempts.push(attempt);
    assert.equal(attempt.outcome, 'VICTORY', JSON.stringify({ seed, optionalHunt, attempts }));
    assert.equal(state.ownership.opportunities.length, opportunitiesBefore);
    assert.equal(Object.keys(state.progression.rewards).length, rewardsBefore + 1);
    assert.equal(state.events.outbox.filter(e => e.seq >= firstTempleEvent && e.kind === 'CAMPAIGN_KNIGHT_WITNESSED').length, 1);
    const knightVictoryResultId = state.campaign.knightVictoryResultId;
    assert.ok(knightVictoryResultId);
    const facts = () => state.knowledge.factsByViewer[state.identity.protagonistId];
    assert.equal(facts().NB_FACT_WEAPON_RESEARCH, undefined);
    assert.equal(facts().NB_FACT_KNIGHT_DEAD, undefined);
    blocked('CAMPAIGN_DESCEND');
    rejects({ kind: 'CAMPAIGN_CONFRONT' }, /CAMPAIGN_CONFRONT_UNAVAILABLE/);
    const beatId = campaignTempleRules.knightBeatId;
    assert.ok(!projectNecromanceStory(state, 'HISTORY').entries.some(e => e.sceneId === beatId));
    send({ kind: 'CAMPAIGN_CONTACT' });
    const knight = projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === beatId);
    assert.equal(knight.sourceResultId, state.campaign.knightResultId);
    assert.equal(facts().NB_FACT_KNIGHT_DEAD.sourceResultId, knight.sourceResultId);
    assert.equal(facts().NB_FACT_WEAPON_RESEARCH.sourceResultId, knight.sourceResultId);
    rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
    const templeTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: knight.entryId, pageIndex: null });
    const templeSave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(templeSave);
    assert.equal(encodeNecromanceSave(state), templeSave);
    assert.equal(state.world.tick, templeTick);
    send({ kind: 'STORY_CLOSE' });
    descend(42);
    blocked('CAMPAIGN_DESCEND');
    const templeDepths = state.events.outbox.filter(e => e.seq >= firstTempleEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    assert.deepEqual(templeDepths, [34, 35, 36, 37, 38, ...(attempts.length > 1 ? [35, 36, 37, 38] : []), 39, 40, 41, 42]);
    assert.equal(extensionMovementTicks, (attempts.length > 1 ? 13 : 9) * campaignEntryRules.moveTicks);
    const templeDigest = sha256(canonicalJson(state));
    templeRecords.push({ seed, optionalHunt, attempts, templeDepths, movementTicks: extensionMovementTicks, knightVictoryResultId,
      knightResultId: knight.sourceResultId, ticks: state.world.tick - beforeTemple.world.tick,
      commands: commands.slice(templeStart), sourceDigest: fortDigest, finalDigest: templeDigest });

    const basinStart = commands.length, firstBasinEvent = state.events.nextSeq, beforeBasin = state;
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_BASIN_VERSION });
    assert.deepEqual(state.campaign, beforeBasin.campaign);
    assert.deepEqual(state.knowledge, beforeBasin.knowledge);
    assert.deepEqual(state.world, beforeBasin.world);
    extensionMovementTicks = 0;
    descend(43);
    assert.equal(state.expedition.location, 'SAFE');
    assert.equal(state.progression.highestSafeDepth, 43);
    if (optionalHunt) prepare();
    descend(45);
    blocked('CAMPAIGN_DESCEND');
    rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
    const regionalPackage = NecromanceRegionalRules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed, depth: campaignBasinRules.rescueDepth });
    const habitat = regionalPackage.work.habitat;
    assert.equal(regionalPackage.geography.chapterId, 'CH06');
    assert.equal(habitat.objective, 'RESCUE');
    let basinOutcome = null, basinCombat = null;
    if (optionalHunt) {
      const opportunities = state.ownership.opportunities.length;
      send({ kind: 'CAMPAIGN_HUNT' });
      assert.deepEqual(state.combat.definition, habitat.encounter);
      assert.equal(state.combat.control.hazard, habitat.hazard);
      assert.equal(state.combat.control.objective, habitat.objective);
      assert.equal(habitat.body, null);
      for (let action = 0; state.combat.phase !== 'SETTLED'; action++) {
        assert.ok(action < 150);
        send(seed === 2 && state.combat.phase === 'WAITING_INPUT' ? { kind: 'RETREAT' } : chooseOpeningAuditInput(state));
        if (action === 2) state = decodeNecromanceSave(encodeNecromanceSave(state));
      }
      basinOutcome = state.combat.outcome;
      basinCombat = { actions: state.combat.actionCount, metrics: state.combat.control.metrics };
      assert.equal(state.ownership.opportunities.length, opportunities);
      assert.equal(state.campaign.tradeRecordId, undefined);
      if (basinOutcome !== 'VICTORY') {
        assert.equal(state.campaign.depth, 43);
        assert.equal(state.campaign.connectedThrough, 45);
        assert.equal(state.expedition.location, 'SAFE');
        prepare();
        descend(45);
      }
      blocked('CAMPAIGN_DESCEND');
    }
    send({ kind: 'CAMPAIGN_SURVEY' });
    const tradeRecordId = state.campaign.tradeRecordId;
    assert.ok(tradeRecordId);
    rejects({ kind: 'CAMPAIGN_HUNT' }, /CAMPAIGN_HUNT_UNAVAILABLE/);
    descend(47);
    blocked('CAMPAIGN_DESCEND');
    assert.equal(facts().NB_FACT_DEPUTY_EXECUTED, undefined);
    assert.ok(!projectNecromanceStory(state, 'HISTORY').entries.some(e => e.sceneId === campaignBasinRules.tradeBeatId));
    send({ kind: 'CAMPAIGN_CONTACT' });
    const deputy = projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === campaignBasinRules.tradeBeatId);
    assert.equal(deputy.sourceResultId, state.campaign.deputyResultId);
    assert.equal(facts().NB_FACT_DEPUTY_EXECUTED.sourceResultId, deputy.sourceResultId);
    const contact = state.events.outbox.find(e => e.seq >= firstBasinEvent && e.kind === 'CAMPAIGN_CONTACT_RECORDED');
    assert.equal(contact.payload.performerRole, 'GUILD_LEADER');
    assert.equal(contact.payload.ownerId, state.identity.protagonistId);
    assert.equal(contact.payload.causalTradeRecordId, tradeRecordId);
    rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
    const basinTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: deputy.entryId, pageIndex: null });
    const basinSave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(basinSave);
    assert.equal(encodeNecromanceSave(state), basinSave);
    assert.equal(state.world.tick, basinTick);
    send({ kind: 'STORY_CLOSE' });
    descend(50);
    blocked('CAMPAIGN_DESCEND');
    const retracedBasin = basinOutcome !== null && basinOutcome !== 'VICTORY';
    const basinDepths = state.events.outbox.filter(e => e.seq >= firstBasinEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    assert.deepEqual(basinDepths, [43, 44, 45, ...(retracedBasin ? [44, 45] : []), 46, 47, 48, 49, 50]);
    assert.equal(extensionMovementTicks, (retracedBasin ? 10 : 8) * campaignEntryRules.moveTicks);
    const basinDigest = sha256(canonicalJson(state));
    basinRecords.push({ seed, optionalHunt, basinOutcome, basinCombat, retracedBasin, basinDepths, movementTicks: extensionMovementTicks,
      regionDigest: regionalPackage.digest, speciesId: habitat.encounter.speciesId, tradeRecordId, deputyResultId: deputy.sourceResultId,
      ticks: state.world.tick - beforeBasin.world.tick, commands: commands.slice(basinStart), sourceDigest: templeDigest, finalDigest: basinDigest });

    const gatewayStart = commands.length, firstGatewayEvent = state.events.nextSeq, beforeGateway = state;
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_GATEWAY_VERSION });
    assert.deepEqual(state.campaign, beforeGateway.campaign);
    assert.deepEqual(state.knowledge, beforeGateway.knowledge);
    assert.deepEqual(state.world, beforeGateway.world);
    extensionMovementTicks = 0;
    descend(51);
    assert.equal(state.expedition.location, 'SAFE');
    assert.equal(state.progression.highestSafeDepth, 51);
    if (optionalHunt) prepare();
    const checkContact = (depth, beatId, factId) => {
      descend(depth);
      blocked('CAMPAIGN_DESCEND');
      assert.equal(facts()[factId], undefined);
      assert.ok(!projectNecromanceStory(state, 'HISTORY').entries.some(e => e.sceneId === beatId));
      const party = state.ownership.deployedIds, roster = state.ownership.ownedIds;
      send({ kind: 'CAMPAIGN_CONTACT' });
      const entry = projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === beatId);
      assert.equal(facts()[factId].sourceResultId, entry.sourceResultId);
      assert.deepEqual(state.ownership.deployedIds, party);
      assert.deepEqual(state.ownership.ownedIds, roster);
      rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
      return entry;
    };
    const reunion = checkContact(53, campaignGatewayRules.reunionBeatId, 'NB_FACT_BANDIT_REUNITED');
    assert.equal(reunion.sourceResultId, state.campaign.banditResultId);
    descend(55);
    blocked('CAMPAIGN_DESCEND');
    const passage = NecromanceRegionalRules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed, depth: campaignGatewayRules.blockadeDepth });
    const patrol = passage.work.habitat;
    const gatewayChoices = projectNecromanceCampaign(state);
    const readyToFight = gatewayChoices.canHunt;
    assert.equal(passage.geography.chapterId, 'CH07');
    assert.equal(patrol.objective, 'DEFEAT');
    assert.equal(gatewayChoices.gatewayPatrolRank, patrol.encounter.rank);
    let patrolOutcome = null, patrolActions = 0, patrolSpent = 0, patrolMetrics = null;
    if (optionalHunt && readyToFight) {
      const col = state.inventory.wallet.col;
      send({ kind: 'CAMPAIGN_HUNT' });
      assert.deepEqual(state.combat.definition, patrol.encounter);
      assert.equal(state.combat.control.hazard, patrol.hazard);
      patrolSpent = col - state.inventory.wallet.col;
      assert.equal(patrolSpent, patrol.supplyCost);
      for (; state.combat.phase !== 'SETTLED'; patrolActions++) {
        assert.ok(patrolActions < 150);
        send(seed === 2 && state.combat.phase === 'WAITING_INPUT' ? { kind: 'RETREAT' } : chooseOpeningAuditInput(state));
        if (patrolActions === 2) state = decodeNecromanceSave(encodeNecromanceSave(state));
      }
      patrolOutcome = state.combat.outcome;
      patrolMetrics = state.combat.control.metrics;
      if (patrolOutcome === 'VICTORY') {
        const body = state.ownership.opportunities.at(-1);
        assert.equal(body.encounterId, state.combat.encounterId);
        send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'PASS' });
      } else {
        assert.equal(state.campaign.depth, 51);
        assert.equal(state.expedition.location, 'SAFE');
        assert.equal(state.campaign.banditResultId, reunion.sourceResultId);
        prepare();
        descend(53);
        rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
        descend(55);
        send({ kind: 'CAMPAIGN_SURVEY' });
      }
    } else send({ kind: 'CAMPAIGN_SURVEY' });
    const surveillance = checkContact(58, campaignGatewayRules.surveillanceBeatId, 'NB_FACT_SURVEILLANCE');
    const observation = state.events.outbox.find(e => e.seq >= firstGatewayEvent && e.kind === 'CAMPAIGN_CONTACT_RECORDED' && e.payload.resultId === surveillance.sourceResultId);
    assert.equal(observation.payload.causalCooperationResultId, reunion.sourceResultId);
    assert.equal(observation.payload.clearedDepth, 55);
    const gatewayTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: surveillance.entryId, pageIndex: null });
    const gatewaySave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(gatewaySave);
    assert.equal(encodeNecromanceSave(state), gatewaySave);
    assert.equal(state.world.tick, gatewayTick);
    send({ kind: 'STORY_CLOSE' });
    descend(60);
    blocked('CAMPAIGN_DESCEND');
    const retracedGateway = patrolOutcome !== null && patrolOutcome !== 'VICTORY';
    const gatewayDepths = state.events.outbox.filter(e => e.seq >= firstGatewayEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    assert.deepEqual(gatewayDepths, [51, 52, 53, 54, 55, ...(retracedGateway ? [52, 53, 54, 55] : []), 56, 57, 58, 59, 60]);
    assert.equal(extensionMovementTicks, (retracedGateway ? 14 : 10) * campaignEntryRules.moveTicks);
    const gatewayDigest = sha256(canonicalJson(state));
    gatewayRecords.push({ seed, optionalHunt, patrolOutcome, patrolActions, patrolSpent, patrolMetrics, retracedGateway, gatewayDepths, movementTicks: extensionMovementTicks,
      regionDigest: passage.digest, speciesId: patrol.encounter.speciesId, rank: patrol.encounter.rank,
      banditResultId: reunion.sourceResultId, surveillanceResultId: surveillance.sourceResultId, ticks: state.world.tick - beforeGateway.world.tick,
      commands: commands.slice(gatewayStart), sourceDigest: basinDigest, finalDigest: gatewayDigest });

    const forestStart = commands.length, firstForestEvent = state.events.nextSeq, beforeForest = state;
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_FOREST_VERSION });
    assert.deepEqual(state.campaign, beforeForest.campaign);
    assert.deepEqual(state.knowledge, beforeForest.knowledge);
    assert.deepEqual(state.world, beforeForest.world);
    extensionMovementTicks = 0;
    const trace = checkContact(62, campaignForestRules.traceBeatId, 'NB_FACT_PREDECESSOR_TRACE');
    descend(65);
    blocked('CAMPAIGN_DESCEND');
    send({ kind: 'CAMPAIGN_SURVEY' });
    descend(66);
    assert.equal(state.expedition.location, 'SAFE');
    assert.equal(state.progression.highestSafeDepth, 66);
    const forestOrigin = campaignForestRules.encounter.origin;
    const weakFirst = seed === 0 && !optionalHunt, retreatForest = seed === 2 && optionalHunt;
    const forestRefit = () => {
      send({ kind: 'CAMPAIGN_REFIT' });
      assert.equal(state.inventory.weapon.depth, 66);
      rejects({ kind: 'CAMPAIGN_REFIT' }, /CAMPAIGN_REFIT_UNAVAILABLE/);
    };
    if (weakFirst) {
      send({ kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
      send({ kind: 'RECOVER' });
    } else {
      prepare();
      forestRefit();
    }
    const outcomes = [], opportunities = state.ownership.opportunities.length, rewards = Object.keys(state.progression.rewards).length;
    const confront = retreat => {
      descend(69);
      blocked('CAMPAIGN_DESCEND');
      rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_PREDECESSOR_VICTORY_REQUIRED/);
      send({ kind: 'CAMPAIGN_CONFRONT' });
      const encounterId = state.combat.encounterId;
      const { scalingSpeciesId, rank, hazard } = campaignForestRules.encounter;
      assert.deepEqual(state.combat.definition, NecromanceExecutionRules.encounter(69, scalingSpeciesId, rank));
      assert.deepEqual(state.combat.storyActor.origin, forestOrigin);
      assert.equal(state.combat.control.hazard, hazard);
      assert.equal(state.combat.participants.length, state.ownership.deployedIds.length + 2);
      send({ kind: 'ADVANCE' });
      const interventions = () => state.events.outbox.filter(e => e.kind === 'CAMPAIGN_COMMANDER_INTERVENED' && e.payload.encounterId === encounterId);
      assert.equal(interventions().length, 1);
      assert.equal(interventions()[0].payload.resolveAt, necromanceCombatTuning.windupCounts + necromanceCombatTuning.bindDelay);
      state = decodeNecromanceSave(encodeNecromanceSave(state));
      assert.equal(state.combat.storyActor.commanderIntervened, true);
      let actions = 1;
      while (state.combat.phase !== 'SETTLED') {
        assert.ok(actions++ < 200);
        send(retreat && state.combat.phase === 'WAITING_INPUT' ? { kind: 'RETREAT' } : chooseOpeningAuditInput(state));
      }
      assert.equal(interventions().length, 1);
      assert.equal(state.ownership.opportunities.length, opportunities);
      return { outcome: state.combat.outcome, actions, metrics: state.combat.control.metrics };
    };
    if (weakFirst || retreatForest) {
      outcomes.push(confront(retreatForest));
      assert.equal(outcomes[0].outcome, weakFirst ? 'DEFEAT' : 'RETREAT');
      assert.equal(state.campaign.depth, 66);
      assert.equal(state.expedition.location, 'SAFE');
      assert.equal(state.campaign.forestTraceResultId, trace.sourceResultId);
      assert.equal(state.campaign.predecessorVictoryResultId, undefined);
      assert.equal(Object.keys(state.progression.rewards).length, rewards);
      prepare();
      if (weakFirst) forestRefit();
    }
    outcomes.push(confront(false));
    assert.equal(outcomes.at(-1).outcome, 'VICTORY', JSON.stringify({ seed, optionalHunt, outcomes }));
    assert.equal(Object.keys(state.progression.rewards).length, rewards + 1);
    assert.equal(facts().NB_FACT_PREDECESSOR_RELEASED, undefined);
    blocked('CAMPAIGN_DESCEND');
    rejects({ kind: 'CAMPAIGN_CONFRONT' }, /CAMPAIGN_CONFRONT_UNAVAILABLE/);
    const victoryId = state.campaign.predecessorVictoryResultId;
    send({ kind: 'CAMPAIGN_CONTACT' });
    const release = projectNecromanceStory(state, 'HISTORY').entries.find(e => e.sceneId === campaignForestRules.releaseBeatId);
    assert.equal(release.sourceResultId, state.campaign.forestReleaseResultId);
    assert.equal(facts().NB_FACT_PREDECESSOR_RELEASED.sourceResultId, release.sourceResultId);
    const releaseEvent = state.events.outbox.find(e => e.kind === 'CAMPAIGN_CONTACT_RECORDED' && e.payload.resultId === release.sourceResultId);
    assert.equal(releaseEvent.payload.causalVictoryResultId, victoryId);
    assert.equal(releaseEvent.payload.causalTraceResultId, trace.sourceResultId);
    rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
    const forestTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: release.entryId, pageIndex: null });
    const forestSave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(forestSave);
    assert.equal(encodeNecromanceSave(state), forestSave);
    assert.equal(state.world.tick, forestTick);
    send({ kind: 'STORY_CLOSE' });
    descend(72);
    blocked('CAMPAIGN_DESCEND');
    const forestDepths = state.events.outbox.filter(e => e.seq >= firstForestEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    assert.deepEqual(forestDepths, [61, 62, 63, 64, 65, 66, 67, 68, 69, ...(outcomes.length > 1 ? [67, 68, 69] : []), 70, 71, 72]);
    assert.equal(extensionMovementTicks, (outcomes.length > 1 ? 15 : 12) * campaignEntryRules.moveTicks);
    const forestDigest = sha256(canonicalJson(state));
    forestRecords.push({ seed, optionalHunt, outcomes, forestDepths, movementTicks: extensionMovementTicks,
      forestTraceResultId: trace.sourceResultId, victoryId, forestReleaseResultId: release.sourceResultId,
      ticks: state.world.tick - beforeForest.world.tick, commands: commands.slice(forestStart), sourceDigest: gatewayDigest, finalDigest: forestDigest });

    const castleStart = commands.length, firstCastleEvent = state.events.nextSeq, beforeCastle = state;
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION });
    assert.deepEqual(state.campaign, beforeCastle.campaign);
    assert.deepEqual(state.knowledge, beforeCastle.knowledge);
    assert.deepEqual(state.world, beforeCastle.world);
    extensionMovementTicks = 0;
    descend(75);
    blocked('CAMPAIGN_DESCEND');
    send({ kind: 'CAMPAIGN_SURVEY' });
    descend(76);
    assert.equal(state.expedition.location, 'SAFE');
    const unprepared = seed === 0 && !optionalHunt;
    const retreatFirstGate = seed === 2 && optionalHunt;
    const prepareGate = () => {
      prepare();
      if (state.inventory.weapon.depth < 76) send({ kind: 'CAMPAIGN_REFIT' });
      assert.equal(state.inventory.weapon.depth, 76);
    };
    if (unprepared) {
      send({ kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
      send({ kind: 'RECOVER' });
    } else prepareGate();
    const resolveScene = checkContact(78, campaignCastleGateRules.resolveBeatId, 'NB_FACT_HERO_RESOLVE');
    const resolveEvent = state.events.outbox.find(e => e.seq >= firstCastleEvent && e.kind === 'CAMPAIGN_CONTACT_RECORDED');
    assert.equal(resolveEvent.payload.causalReleaseResultId, release.sourceResultId);
    assert.equal(resolveEvent.payload.companionSoulId, state.identity.cohabitingSoulId);
    const resolveSave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(resolveSave);
    assert.equal(encodeNecromanceSave(state), resolveSave);
    const gatePackage = NecromanceRegionalRules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed, depth: campaignCastleGateRules.defenseDepth });
    const gateHabitat = gatePackage.work.habitat;
    assert.equal(gatePackage.geography.chapterId, 'CH09');
    assert.equal(gateHabitat.objective, 'DEFEAT');
    const gateAttempts = [];
    const gateRewards = Object.keys(state.progression.rewards).length;
    const defendGate = (retreat, basicOnly) => {
      descend(80);
      blocked('CAMPAIGN_DESCEND');
      rejects({ kind: 'CAMPAIGN_SURVEY' }, /CAMPAIGN_SURVEY_UNAVAILABLE/);
      const col = state.inventory.wallet.col;
      send({ kind: 'CAMPAIGN_HUNT' });
      assert.equal(state.inventory.wallet.col, col);
      assert.deepEqual(state.combat.definition, NecromanceExecutionRules.encounter(80, gateHabitat.encounter.speciesId, campaignCastleGateRules.defenseRank));
      assert.equal(state.combat.control.hazard, gateHabitat.hazard);
      assert.ok(!state.combat.participants.some(p => p.id === state.identity.cohabitingSoulId));
      const enemy = state.combat.participants.find(p => p.role === 'ENEMY').id;
      let actions = 0;
      while (state.combat.phase !== 'SETTLED') {
        assert.ok(actions++ < 250);
        const waiting = state.combat.phase === 'WAITING_INPUT';
        send(retreat && waiting ? { kind: 'RETREAT' } : basicOnly && waiting ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy } : chooseOpeningAuditInput(state));
        if (actions === 3) state = decodeNecromanceSave(encodeNecromanceSave(state));
      }
      return { outcome: state.combat.outcome, actions, metrics: state.combat.control.metrics };
    };
    if (unprepared || retreatFirstGate) {
      gateAttempts.push(defendGate(retreatFirstGate, unprepared));
      assert.equal(gateAttempts[0].outcome, unprepared ? 'DEFEAT' : 'RETREAT');
      assert.equal(state.campaign.depth, 76);
      assert.equal(state.expedition.location, 'SAFE');
      assert.equal(state.campaign.heroResolveResultId, resolveScene.sourceResultId);
      assert.equal(Object.keys(state.progression.rewards).length, gateRewards);
      prepareGate();
      descend(78);
      rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
    }
    gateAttempts.push(defendGate(false, false));
    assert.equal(gateAttempts.at(-1).outcome, 'VICTORY', JSON.stringify({ seed, optionalHunt, gateAttempts }));
    assert.equal(Object.keys(state.progression.rewards).length, gateRewards + 1);
    assert.ok(state.campaign.huntVictories.includes(80));
    assert.equal(state.events.outbox.filter(e => e.seq >= firstCastleEvent && e.kind === 'CAMPAIGN_PASSAGE_SECURED').length, 1);
    const body = state.ownership.opportunities.at(-1);
    assert.equal(body.encounterId, state.combat.encounterId);
    send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'PASS' });
    rejects({ kind: 'CAMPAIGN_HUNT' }, /CAMPAIGN_HUNT_UNAVAILABLE/);
    descend(82);
    blocked('CAMPAIGN_DESCEND');
    const castleDepths = state.events.outbox.filter(e => e.seq >= firstCastleEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    assert.deepEqual(castleDepths, [73, 74, 75, 76, 77, 78, 79, 80, ...(gateAttempts.length > 1 ? [77, 78, 79, 80] : []), 81, 82]);
    assert.equal(extensionMovementTicks, (gateAttempts.length > 1 ? 14 : 10) * campaignEntryRules.moveTicks);
    const castleGateDigest = sha256(canonicalJson(state));
    castleGateRecords.push({ seed, optionalHunt, gateAttempts, castleDepths, movementTicks: extensionMovementTicks,
      regionDigest: gatePackage.digest, speciesId: gateHabitat.encounter.speciesId, heroResolveResultId: resolveScene.sourceResultId,
      ticks: state.world.tick - beforeCastle.world.tick, commands: commands.slice(castleStart), sourceDigest: forestDigest, finalDigest: castleGateDigest });

    const throneStart = commands.length, beforeThrone = state, firstThroneEvent = state.events.nextSeq;
    send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION });
    assert.deepEqual(state.campaign, beforeThrone.campaign);
    assert.deepEqual(state.knowledge, beforeThrone.knowledge);
    assert.deepEqual(state.world, beforeThrone.world);
    extensionMovementTicks = 0;
    descend(84);
    assert.equal(state.expedition.location, 'SAFE');
    if (optionalHunt) prepare();
    descend(86);
    blocked('CAMPAIGN_DESCEND');
    const generate = depth => NecromanceRegionalRules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed, depth });
    const researchPackage = generate(86), defensePackage = generate(96);
    assert.equal(researchPackage.geography.chapterId, 'CH10');
    assert.equal(defensePackage.geography.chapterId, 'CH11');
    assert.equal(researchPackage.work.habitat.hazard, 'POISON');
    const fightThroneRoute = (regionalPackage, isRequired, retreat) => {
      const habitat = regionalPackage.work.habitat;
      const col = state.inventory.wallet.col;
      send({ kind: 'CAMPAIGN_HUNT' });
      const cost = col - state.inventory.wallet.col;
      assert.equal(cost, isRequired ? 0 : habitat.supplyCost);
      assert.deepEqual(state.combat.definition, isRequired ?
        NecromanceExecutionRules.encounter(96, habitat.encounter.speciesId, campaignThroneApproachRules.defenseRank) : habitat.encounter);
      assert.equal(state.combat.control.hazard, habitat.hazard);
      let actions = 0;
      while (state.combat.phase !== 'SETTLED') {
        assert.ok(actions++ < 300);
        send(retreat && state.combat.phase === 'WAITING_INPUT' ? { kind: 'RETREAT' } : chooseOpeningAuditInput(state));
        if (actions === 3) state = decodeNecromanceSave(encodeNecromanceSave(state));
      }
      const outcome = state.combat.outcome;
      if (outcome === 'VICTORY') {
        const body = state.ownership.opportunities.at(-1);
        assert.equal(body.encounterId, state.combat.encounterId);
        rejects({ kind: 'CAMPAIGN_DESCEND' }, /ACQUISITION_CHOICE_REQUIRED/);
        send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'PASS' });
      }
      return { outcome, cost, actions, metrics: state.combat.control.metrics };
    };
    let researchFight = null;
    if (optionalHunt && projectNecromanceCampaign(state).canHunt) {
      researchFight = fightThroneRoute(researchPackage, false, seed === 2);
      if (researchFight.outcome !== 'VICTORY') {
        assert.equal(state.campaign.depth, 84);
        assert.equal(state.expedition.location, 'SAFE');
        prepare();
        descend(86);
      }
    }
    if (researchFight?.outcome !== 'VICTORY') send({ kind: 'CAMPAIGN_SURVEY' });
    assert.equal(facts().NB_FACT_RESEARCH_TRACE, undefined);
    const researchScene = checkContact(88, campaignThroneApproachRules.researchBeatId, 'NB_FACT_RESEARCH_TRACE');
    const researchEvent = state.events.outbox.find(e => e.seq >= firstThroneEvent && e.kind === 'CAMPAIGN_CONTACT_RECORDED');
    assert.equal(researchEvent.payload.causalWeaponResultId, beforeThrone.campaign.knightResultId);
    descend(93);
    assert.equal(state.expedition.location, 'SAFE');
    const prepareDefense = () => {
      prepare();
      if (state.inventory.weapon.depth < 93) send({ kind: 'CAMPAIGN_REFIT' });
      assert.equal(state.inventory.weapon.depth, 93);
    };
    prepareDefense();
    const defenseAttempts = [];
    descend(96);
    blocked('CAMPAIGN_DESCEND');
    rejects({ kind: 'CAMPAIGN_SURVEY' }, /CAMPAIGN_SURVEY_UNAVAILABLE/);
    if (seed === 2 && optionalHunt) {
      defenseAttempts.push(fightThroneRoute(defensePackage, true, true));
      assert.equal(defenseAttempts[0].outcome, 'RETREAT');
      assert.equal(state.campaign.depth, 93);
      assert.equal(state.expedition.location, 'SAFE');
      assert.equal(state.campaign.researchTraceResultId, researchScene.sourceResultId);
      prepareDefense();
      descend(96);
    }
    defenseAttempts.push(fightThroneRoute(defensePackage, true, false));
    assert.equal(defenseAttempts.at(-1).outcome, 'VICTORY', JSON.stringify({ seed, optionalHunt, defenseAttempts }));
    rejects({ kind: 'CAMPAIGN_HUNT' }, /CAMPAIGN_HUNT_UNAVAILABLE/);
    const approachScene = checkContact(99, campaignThroneApproachRules.approachBeatId, 'NB_FACT_THRONE_APPROACHED');
    assert.equal(state.expedition.location, 'SAFE');
    assert.equal(state.progression.highestSafeDepth, 99);
    const approachEvent = state.events.outbox.find(e => e.kind === 'CAMPAIGN_CONTACT_RECORDED' && e.payload.resultId === approachScene.sourceResultId);
    assert.equal(approachEvent.payload.causalResearchResultId, researchScene.sourceResultId);
    assert.equal(approachEvent.payload.causalResolveResultId, beforeThrone.campaign.heroResolveResultId);
    assert.equal(approachEvent.payload.clearedDepth, 96);
    assert.equal(facts().NB_FACT_MONARCH_DEAD, undefined);
    const approachTick = state.world.tick;
    send({ kind: 'STORY_OPEN', entryId: approachScene.entryId, pageIndex: null });
    const approachSave = encodeNecromanceSave(state);
    state = decodeNecromanceSave(approachSave);
    assert.equal(encodeNecromanceSave(state), approachSave);
    assert.equal(state.world.tick, approachTick);
    send({ kind: 'STORY_CLOSE' });
    blocked('CAMPAIGN_DESCEND');
    const retracedResearch = researchFight !== null && researchFight.outcome !== 'VICTORY';
    const throneDepths = state.events.outbox.filter(e => e.seq >= firstThroneEvent && e.kind === 'CAMPAIGN_REACHED').map(e => e.payload.depth);
    assert.deepEqual(throneDepths, [83, 84, 85, 86, ...(retracedResearch ? [85, 86] : []), 87, 88, 89, 90, 91, 92, 93, 94, 95, 96,
      ...(defenseAttempts.length > 1 ? [94, 95, 96] : []), 97, 98, 99]);
    assert.equal(extensionMovementTicks, (17 + (retracedResearch ? 2 : 0) + (defenseAttempts.length > 1 ? 3 : 0)) * campaignEntryRules.moveTicks);
    const approachDigest = sha256(canonicalJson(state));
    throneApproachRecords.push({ seed, optionalHunt, researchFight, defenseAttempts, throneDepths, movementTicks: extensionMovementTicks,
      researchRegionDigest: researchPackage.digest, defenseRegionDigest: defensePackage.digest, researchTraceResultId: researchScene.sourceResultId,
      throneApproachResultId: approachScene.sourceResultId, ticks: state.world.tick - beforeThrone.world.tick,
      commands: commands.slice(throneStart), sourceDigest: castleGateDigest, finalDigest: approachDigest });

    {
      const finaleStart = commands.length, beforeFinale = state, firstFinaleEvent = state.events.nextSeq;
      const { depth, encounter, scenes } = campaignFinaleRules;
      const observedBeats = () => projectNecromanceStory(state, 'HISTORY').entries.filter(e => scenes.some(scene => scene.beatId === e.sceneId));
      const finaleRewards = Object.keys(state.progression.rewards).length;
      const opportunities = state.ownership.opportunities.length;
      const companion = state.identity.cohabitingSoulId;
      send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_FINALE_VERSION });
      assert.deepEqual(state.campaign, beforeFinale.campaign);
      assert.deepEqual(state.knowledge, beforeFinale.knowledge);
      assert.deepEqual(state.world, beforeFinale.world);
      assert.equal(projectNecromanceCampaign(state).nextDepth, depth);
      rejects({ kind: 'CAMPAIGN_CONFRONT' }, /CAMPAIGN_CONFRONT_UNAVAILABLE/);
      prepare();
      const finaleAttempts = [];
      extensionMovementTicks = 0;
      const fightMonarch = mode => {
        descend(depth);
        assert.equal(projectNecromanceCampaign(state).chapterId, 'CH12');
        assert.equal(state.expedition.location, 'FIELD');
        assert.deepEqual(observedBeats(), []);
        blocked('CAMPAIGN_DESCEND');
        rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_MONARCH_VICTORY_REQUIRED/);
        rejects({ kind: 'CAMPAIGN_HUNT' }, /CAMPAIGN_HUNT_UNAVAILABLE/);
        const beforeCol = state.inventory.wallet.col;
        const initialResources = { ...state.inventory.resourcesByOwner[state.identity.protagonistId] };
        send({ kind: 'CAMPAIGN_CONFRONT' });
        const encounterId = state.combat.encounterId;
        const enemy = state.combat.participants.find(p => p.role === 'ENEMY');
        assert.equal(state.inventory.wallet.col, beforeCol);
        assert.deepEqual(state.combat.definition, NecromanceExecutionRules.encounter(depth, encounter.scalingSpeciesId, encounter.rank));
        assert.deepEqual(state.combat.storyActor, { label: encounter.label, origin: encounter.origin });
        assert.equal(state.combat.control.hazard, encounter.hazard);
        assert.deepEqual(state.combat.participants.filter(p => p.role !== 'ENEMY').map(p => p.id), [state.identity.protagonistId, ...state.ownership.deployedIds]);
        assert.notEqual(enemy.id, companion);
        let actions = 0;
        while (state.combat.phase !== 'SETTLED') {
          assert.ok(actions++ < 600);
          const waiting = state.combat.phase === 'WAITING_INPUT';
          send(waiting && mode === 'RETREAT' ? { kind: 'RETREAT' } :
            waiting && mode === 'SOLO_ATTACK' ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id } : chooseOpeningAuditInput(state));
          if (actions === 3) state = decodeNecromanceSave(encodeNecromanceSave(state));
        }
        assert.equal(state.ownership.opportunities.length, opportunities);
        assert.deepEqual(observedBeats(), []);
        return { mode, encounterId, outcome: state.combat.outcome, actions, initialResources,
          remainingResources: state.inventory.resourcesByOwner[state.identity.protagonistId],
          metrics: state.combat.control.metrics };
      };
      const failedAttempt = seed === 2 && optionalHunt ? 'RETREAT' : seed === 0 && !optionalHunt ? 'SOLO_ATTACK' : null;
      if (failedAttempt) {
        if (failedAttempt === 'SOLO_ATTACK') send({ kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
        finaleAttempts.push(fightMonarch(failedAttempt));
        assert.equal(finaleAttempts[0].outcome, failedAttempt === 'RETREAT' ? 'RETREAT' : 'DEFEAT');
        assert.equal(state.campaign.depth, campaignFinaleRules.campDepth);
        assert.equal(state.expedition.location, 'SAFE');
        assert.equal(state.campaign.throneApproachResultId, approachScene.sourceResultId);
        assert.equal(state.campaign.monarchVictoryResultId, undefined);
        assert.equal(Object.keys(state.progression.rewards).length, finaleRewards);
        prepare();
      }
      send({ kind: 'CAMPAIGN_REFIT' });
      const solo = seed === 101 && !optionalHunt;
      if (solo) send({ kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
      finaleAttempts.push(fightMonarch(solo ? 'SOLO_TACTICAL' : 'PREPARED'));
      assert.equal(finaleAttempts.at(-1).outcome, 'VICTORY', JSON.stringify({ seed, optionalHunt, finaleAttempts }));
      assert.equal(Object.keys(state.progression.rewards).length, finaleRewards + 1);
      assert.equal(facts().NB_FACT_MONARCH_DEAD, undefined);
      rejects({ kind: 'CAMPAIGN_CONFRONT' }, /CAMPAIGN_CONFRONT_UNAVAILABLE/);
      const resultIds = [];
      for (const [index, scene] of scenes.entries()) {
        assert.equal(projectNecromanceCampaign(state).canContact, true);
        const previousCount = projectNecromanceStory(state, 'HISTORY').unreadCount;
        assert.equal(facts().NB_FACT_WATCHER_IDENTITY, undefined);
        assert.equal(facts().NB_FACT_MONARCH_REBELLION, undefined);
        send({ kind: 'CAMPAIGN_CONTACT' });
        const entry = observedBeats().at(-1);
        assert.deepEqual(observedBeats().map(entry => entry.sceneId), scenes.slice(0, index + 1).map(scene => scene.beatId));
        assert.equal(entry.sourceResultId, state.campaign[scene.resultKey]);
        assert.equal(projectNecromanceStory(state, 'HISTORY').unreadCount, previousCount + 1);
        resultIds.push(entry.sourceResultId);
        const tick = state.world.tick;
        send({ kind: 'STORY_OPEN', entryId: entry.entryId, pageIndex: null });
        rejects({ kind: 'CAMPAIGN_CONTACT' }, /WORLD_READING_PAUSED/);
        const snapshot = encodeNecromanceSave(state);
        state = decodeNecromanceSave(snapshot);
        assert.equal(state.world.tick, tick);
        assert.equal(state.presentation.narrative.cursor.entryId, entry.entryId);
        assert.equal(encodeNecromanceSave(state), snapshot);
        send({ kind: 'STORY_CLOSE' });
      }
      const finalEvents = state.events.outbox.filter(e => e.seq >= firstFinaleEvent);
      const [death, peace, resistance, revelation] = finalEvents.filter(e => e.kind === 'CAMPAIGN_CONTACT_RECORDED').map(e => e.payload);
      assert.equal(finalEvents.filter(e => e.kind === 'CAMPAIGN_MONARCH_STOPPED').length, 1);
      assert.equal(death.causalVictoryResultId, state.campaign.monarchVictoryResultId);
      assert.equal(death.causalApproachResultId, approachScene.sourceResultId);
      assert.equal(peace.causalMonarchResultId, death.resultId);
      assert.equal(resistance.causalPeaceResultId, peace.resultId);
      assert.equal(resistance.companionSoulId, companion);
      assert.equal(revelation.causalResistanceResultId, resistance.resultId);
      assert.equal(facts().NB_FACT_WATCHER_IDENTITY.sourceResultId, revelation.resultId);
      assert.equal(facts().NB_FACT_MONARCH_REBELLION.sourceResultId, revelation.resultId);
      assert.equal(state.campaign.depth, depth);
      assert.equal(projectNecromanceCampaign(state).chapterId, 'EX');
      blocked('CAMPAIGN_DESCEND');
      rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
      if (seed === 42 && optionalHunt) {
        send({ kind: 'CAMPAIGN_RETURN' });
        prepare();
        send({ kind: 'CAMPAIGN_ENTER' });
        assert.equal(state.campaign.depth, depth);
        assert.deepEqual(observedBeats().map(entry => entry.sourceResultId), resultIds);
        rejects({ kind: 'CAMPAIGN_CONTACT' }, /CAMPAIGN_CONTACT_UNAVAILABLE/);
        rejects({ kind: 'CAMPAIGN_CONFRONT' }, /CAMPAIGN_CONFRONT_UNAVAILABLE/);
        assert.equal(Object.keys(state.progression.rewards).length, finaleRewards + 1);
      }
      finaleRecords.push({ seed, optionalHunt, finaleAttempts, resultIds, movementTicks: extensionMovementTicks,
        ticks: state.world.tick - beforeFinale.world.tick, commands: commands.slice(finaleStart), sourceDigest: approachDigest, finalDigest: sha256(canonicalJson(state)) });
    }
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
  const templeTraceDigest = sha256(canonicalJson(templeRecords));
  await writeFile(resolve(directory, 'campaign-temple-paths.json'), JSON.stringify({ digest: templeTraceDigest, records: templeRecords }, null, 2) + '\n', { flag: 'wx' });
  assert.ok(basinRecords.some(path => path.basinOutcome === 'VICTORY'), 'At least one generated basin rescue must succeed');
  assert.ok(basinRecords.some(path => path.basinOutcome === 'RETREAT' && path.retracedBasin));
  const basinTraceDigest = sha256(canonicalJson(basinRecords));
  await writeFile(resolve(directory, 'campaign-basin-paths.json'), JSON.stringify({ digest: basinTraceDigest, records: basinRecords }, null, 2) + '\n', { flag: 'wx' });
  assert.ok(gatewayRecords.some(path => path.patrolOutcome === 'VICTORY'), JSON.stringify(gatewayRecords.map(path => [path.seed, path.patrolOutcome, path.patrolActions])));
  assert.ok(gatewayRecords.some(path => path.patrolOutcome === 'RETREAT' && path.retracedGateway));
  const gatewayTraceDigest = sha256(canonicalJson(gatewayRecords));
  await writeFile(resolve(directory, 'campaign-gateway-paths.json'), JSON.stringify({ digest: gatewayTraceDigest, records: gatewayRecords }, null, 2) + '\n', { flag: 'wx' });
  const forestTraceDigest = sha256(canonicalJson(forestRecords));
  await writeFile(resolve(directory, 'campaign-forest-paths.json'), JSON.stringify({ digest: forestTraceDigest, records: forestRecords }, null, 2) + '\n', { flag: 'wx' });
  const castleGateTraceDigest = sha256(canonicalJson(castleGateRecords));
  await writeFile(resolve(directory, 'campaign-castle-gate-paths.json'), JSON.stringify({ digest: castleGateTraceDigest, records: castleGateRecords }, null, 2) + '\n', { flag: 'wx' });
  const throneApproachTraceDigest = sha256(canonicalJson(throneApproachRecords));
  await writeFile(resolve(directory, 'campaign-throne-approach-paths.json'), JSON.stringify({ digest: throneApproachTraceDigest, records: throneApproachRecords }, null, 2) + '\n', { flag: 'wx' });
  const finaleTraceDigest = sha256(canonicalJson(finaleRecords));
  await writeFile(resolve(directory, 'campaign-finale-paths.json'), JSON.stringify({ digest: finaleTraceDigest, records: finaleRecords }, null, 2) + '\n', { flag: 'wx' });
  const commanderTraceDigest = sha256(canonicalJson(commanderRecords));
  await writeFile(resolve(directory, 'campaign-commander-paths.json'), JSON.stringify({ digest: commanderTraceDigest, records: commanderRecords }, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ passed: true, scope: 'CAMPAIGN_THROUGH_CH12_AND_EX_REVELATION', packDigest: pack.digest,
    scenesBaked: pack.scenes.length, chaptersBudgeted: pack.budget.length, paths: records.length, traceDigest: digest,
    pathsSummary: records.map(({ initial, openingCommands, campaignCommands, finalDigest, ...summary }) => summary),
    cityPaths: cityRecords.length, cityTraceDigest,
    cityPathsSummary: cityRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    fortPaths: fortRecords.length, fortTraceDigest,
    fortPathsSummary: fortRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    templePaths: templeRecords.length, templeTraceDigest,
    templePathsSummary: templeRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    basinPaths: basinRecords.length, basinTraceDigest,
    basinPathsSummary: basinRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    gatewayPaths: gatewayRecords.length, gatewayTraceDigest,
    gatewayPathsSummary: gatewayRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    forestPaths: forestRecords.length, forestTraceDigest,
    forestPathsSummary: forestRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    castleGatePaths: castleGateRecords.length, castleGateTraceDigest,
    castleGatePathsSummary: castleGateRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    throneApproachPaths: throneApproachRecords.length, throneApproachTraceDigest,
    throneApproachPathsSummary: throneApproachRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    finalePaths: finaleRecords.length, finaleTraceDigest,
    finalePathsSummary: finaleRecords.map(({ commands, sourceDigest, finalDigest, ...summary }) => ({ ...summary, commands: commands.length })),
    commanderPaths: commanderRecords.length, commanderTraceDigest, commanderPackageDigest: commanderPackage.digest,
    commanderPathsSummary: commanderRecords.map(({ commands, sourceDigest, finalDigest, legacyUpgrade, ...summary }) => ({ ...summary, commands: commands.length })),
    notExecuted: ['Long campaign pacing and hours', 'Physical devices and first-time player review'] }));
} catch (error) {
  console.error(JSON.stringify({ passed: false, message: String(error), stack: error.stack }));
  process.exitCode = 1;
}
