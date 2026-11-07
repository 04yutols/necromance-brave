import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { NECROMANCE_CAMPAIGN_VERSION, NECROMANCE_CAMPAIGN_ROUTE_VERSION, campaignEntryRules, NECROMANCE_SUPPLY_CONTACT_VERSION, NecromanceCampaignPackage, canonicalJson, sha256 } from '../packages/cardinal-engine/dist/index.js';
import { createNecromanceGame, applyNecromanceCommand, encodeNecromanceSave, decodeNecromanceSave, projectNecromanceStory } from '../packages/core-runtime/dist/index.js';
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

  const records = [], seeds = [0, 2, 42, 101];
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
    records.push({ ...stats, initial: initial.receipts.initial, openingCommands: initial.receipts.commands, campaignCommands: commands,
      finalDigest: sha256(canonicalJson(state)) });
  }
  for (const current of records.filter(record => record.rulesetVersion === NECROMANCE_CAMPAIGN_ROUTE_VERSION)) {
    const old = records.find(record => record.rulesetVersion === NECROMANCE_CAMPAIGN_VERSION && record.seed === current.seed && record.optionalHunt === current.optionalHunt);
    assert.equal(current.commands, old.commands - (current.optionalHunt ? 9 : 8));
    assert.equal(current.battles, old.battles);
    assert.equal(current.surveys, current.optionalHunt ? 2 : 3);
  }
  const digest = sha256(canonicalJson(records));
  await writeFile(resolve(directory, 'campaign-paths.json'), JSON.stringify({ digest, records }, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ passed: true, scope: 'CAMPAIGN_CITY_ENTRY_AND_STATIC_LATER_NARRATIVE', packDigest: pack.digest,
    scenesBaked: pack.scenes.length, chaptersBudgeted: pack.budget.length, paths: records.length, traceDigest: digest,
    pathsSummary: records.map(({ initial, openingCommands, campaignCommands, finalDigest, ...summary }) => summary),
    notExecuted: ['Depth 10 onward and EX runtime reachability', 'Long campaign pacing and hours', 'Physical devices and first-time player review'] }));
} catch (error) {
  console.error(JSON.stringify({ passed: false, message: String(error), stack: error.stack }));
  process.exitCode = 1;
}
