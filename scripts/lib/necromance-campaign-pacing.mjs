import assert from 'node:assert/strict';

const categories = {
  travel: ['OPENING_MOVE', 'RETURN', 'CAMPAIGN_ENTER', 'CAMPAIGN_DESCEND', 'CAMPAIGN_RETURN'],
  observation: ['OPENING_BEGIN', 'OPENING_INVESTIGATE', 'CAMPAIGN_SURVEY', 'CAMPAIGN_CONTACT'],
  preparation: ['ACQUIRE', 'PREPARE', 'TRAIN', 'PREPARE_TACTICS', 'RECOVER', 'RECONSTRUCT', 'CATCH_UP', 'CAMPAIGN_REFIT',
    'WORLD_BUY_MEDICINE', 'WORLD_USE_MEDICINE', 'FAVORITE', 'RELEASE'],
  encounter: ['OPENING_ENCOUNTER', 'CAMPAIGN_HUNT', 'CAMPAIGN_CONFRONT'],
  combatInput: ['ACT', 'ACT_FORM', 'ACT_TACTICAL', 'RETREAT'],
  automaticCombat: ['ADVANCE'],
  reading: ['STORY_OPEN', 'STORY_NEXT', 'STORY_CLOSE', 'STORY_SKIP', 'STORY_SET_MODE', 'OPENING_ACKNOWLEDGE'],
  system: ['UPGRADE_EXECUTION', 'WORLD_SET_PAUSE', 'WORLD_WAIT'],
  optionalWorld: ['WORLD_CLAIM_SALVAGE', 'WORLD_OBSERVE_SUPPLY', 'WORLD_CONTACT_SUPPLY'],
};
const categoryByKind = new Map(Object.entries(categories).flatMap(([group, kinds]) => kinds.map(kind => [kind, group])));
const counters = () => ({ commands: 0, playerCommands: 0, ticks: 0, movementTicks: 0, battleTicks: 0, newFacts: 0, discoveries: 0,
  forwardEdges: 0, repeatedForwardEdges: 0, ...Object.fromEntries(Object.keys(categories).map(group => [group, 0])) });

export async function measureCampaignPacing(trace) {
  const { canonicalJson, sha256, NECROMANCE_CAMPAIGN_COMMANDER_VERSION, NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION, isNecromanceSupplyContactVersion, hasNecromanceStoryAwakening, NecromanceWorldRules, NecromanceCampaignPackage,
    NecromanceOpeningRules, campaignCastleGateRules, campaignThroneApproachRules, campaignEntryRules } =
    await import('../../packages/cardinal-engine/dist/index.js');
  const { applyNecromanceCommand, createNecromanceGame } = await import('../../packages/core-runtime/dist/index.js');
  assert.ok(isNecromanceSupplyContactVersion(trace.initial.rulesetVersion));
  assert.equal(trace.initial.purpose, undefined);
  const budget = NecromanceCampaignPackage.registered(NECROMANCE_CAMPAIGN_COMMANDER_VERSION).budget;
  const chapterAt = depth => budget.find(chapter => depth >= chapter.minDepth && depth <= chapter.maxDepth).chapterId;
  const chapters = new Map(budget.map(chapter => [chapter.chapterId, { ...chapter, ...counters(), encounters: [] }]));
  const totals = counters();
  const encounters = new Map();
  const transitRuns = [];
  let run = null;
  const returns = { requiredOpening: 0, extraOpening: 0, campaign: 0, battleFallbacks: 0 };
  const openingEdges = new Map();
  let state = createNecromanceGame(trace.initial);
  for (const command of trace.commands) {
    assert.equal(command.producerId, 'OPENING_UI');
    const { operation } = command, { kind } = operation;
    const group = categoryByKind.get(kind);
    assert.ok(group, 'Unclassified campaign operation ' + kind);
    const next = applyNecromanceCommand(state, command).save;
    const events = next.events.outbox.slice(state.events.outbox.length);
    const isBattleOperation = ['encounter', 'combatInput', 'automaticCombat'].includes(group);
    const depth = isBattleOperation ? next.combat.depth : next.campaign?.depth ?? 1;
    const chapterId = kind === 'CAMPAIGN_RETURN' ? chapterAt(state.campaign.depth) :
      depth === 100 && next.campaign.watcherResultId ? 'EX' : chapterAt(depth);
    const chapter = chapters.get(chapterId);
    const ticks = next.world.tick - state.world.tick;
    const facts = Object.keys(next.knowledge.factsByViewer[next.identity.protagonistId]).length -
      Object.keys(state.knowledge.factsByViewer[state.identity.protagonistId]).length;
    const discoveries = next.presentation.narrative.entries.length - state.presentation.narrative.entries.length;
    for (const row of [chapter, totals]) {
      row.commands++;
      row[group]++;
      if (group !== 'automaticCombat') row.playerCommands++;
      row.ticks += ticks;
      row.newFacts += facts;
      row.discoveries += discoveries;
      if (group === 'travel') row.movementTicks += ticks - (events.some(event => event.kind === 'BASE_RECOVERED') ? NecromanceWorldRules.snapshot().preparationTicks : 0);
      if (isBattleOperation) row.battleTicks += ticks;
    }

    const crossed = events.filter(event => event.kind === 'CAMPAIGN_REACHED').map(event => event.payload.depth);
    if (kind === 'CAMPAIGN_DESCEND') {
      assert.equal(crossed.length, depth - state.campaign.depth);
      assert.equal(ticks, crossed.length * campaignEntryRules.moveTicks);
      for (const step of crossed) {
        const stepChapter = chapters.get(chapterAt(step));
        if (stepChapter !== chapter) {
          chapter.ticks -= campaignEntryRules.moveTicks;
          chapter.movementTicks -= campaignEntryRules.moveTicks;
          stepChapter.ticks += campaignEntryRules.moveTicks;
          stepChapter.movementTicks += campaignEntryRules.moveTicks;
        }
        for (const row of [stepChapter, totals]) {
          row.forwardEdges++;
          if (step <= state.campaign.connectedThrough) row.repeatedForwardEdges++;
        }
      }
    }
    if (kind === 'OPENING_MOVE') {
      const edge = state.expedition.siteId + '>' + next.expedition.siteId;
      openingEdges.set(edge, (openingEdges.get(edge) ?? 0) + 1);
    }
    if (kind === 'RETURN') returns[state.story.results.NBO_RETURN ? 'extraOpening' : 'requiredOpening']++;
    if (kind === 'CAMPAIGN_RETURN') returns.campaign++;

    const pureDescent = kind === 'CAMPAIGN_DESCEND' && facts === 0 && discoveries === 0 &&
      next.expedition.registeredSafeDepths.length === state.expedition.registeredSafeDepths.length;
    if (pureDescent) {
      if (!run) {
        run = { from: state.campaign.depth, to: depth, commands: 0, edges: 0, ticks: 0 };
        transitRuns.push(run);
      }
      run.to = depth;
      run.commands++;
      run.edges += crossed.length;
      run.ticks += ticks;
    } else if (group !== 'reading') run = null;

    const battle = next.combat;
    if (battle && battle.encounterId !== state.combat?.encounterId) {
      const mandatory = kind === 'OPENING_ENCOUNTER' ? NecromanceOpeningRules.encounter(operation.definitionId).once :
        kind === 'CAMPAIGN_CONFRONT' || [campaignCastleGateRules.defenseDepth, campaignThroneApproachRules.defenseDepth].includes(depth);
      const encounter = { id: battle.encounterId, chapterId, depth, kind, definitionId: operation.definitionId ?? null,
        mandatory, deployed: next.ownership.deployedIds.length, playerActions: 0, automaticActions: 0, ticks: 0, outcome: null };
      encounters.set(encounter.id, encounter);
      chapter.encounters.push(encounter);
    }
    if (isBattleOperation) {
      const encounter = encounters.get(battle.encounterId);
      encounter.ticks += ticks;
      if (group === 'combatInput') encounter.playerActions++;
      if (group === 'automaticCombat') encounter.automaticActions++;
      if (battle.phase === 'SETTLED') {
        encounter.outcome = battle.outcome;
        encounter.ctb = battle.count;
        encounter.metrics = battle.control.metrics;
        if (battle.outcome !== 'VICTORY' && next.expedition.location === 'SAFE') returns.battleFallbacks++;
      }
    }
    state = next;
  }

  assert.ok([NECROMANCE_CAMPAIGN_COMMANDER_VERSION, NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION].includes(state.rules.rulesetVersion));
  if (hasNecromanceStoryAwakening(state.rules.rulesetVersion)) {
    assert.equal(state.progression.formLearning?.scope, 'STORY_COOPERATION');
  }
  assert.equal(state.campaign.depth, 100);
  assert.ok(state.campaign.commanderDuelResultId && state.campaign.watcherResultId && state.presentation.narrative.cursor);
  assert.equal(sha256(canonicalJson(state)), trace.finalDigest);
  const battles = [...encounters.values()];
  assert.ok(battles.length && battles.every(battle => battle.outcome));
  const rows = [...chapters.values()];
  assert.ok(rows.every(row => row.commands > 0));
  for (const key of Object.keys(totals)) assert.equal(rows.reduce((sum, row) => sum + row[key], 0), totals[key], key);
  assert.equal(totals.ticks, state.world.tick);
  assert.equal(totals.commands, trace.commands.length);
  return { passed: true, scope: 'NORMAL_BROWSER_COMMAND_TRACE_NOT_HUMAN_PLAY_TIME', rulesetVersion: state.rules.rulesetVersion,
    seed: state.identity.seed, endDepth: state.campaign.depth, finalDigest: trace.finalDigest, totals, chapters: rows, returns,
    battles: { total: battles.length, mandatory: battles.filter(battle => battle.mandatory).length,
      optional: battles.filter(battle => !battle.mandatory).length },
    repeatedOpeningEdges: [...openingEdges].filter(([, times]) => times > 1).map(([edge, times]) => ({ edge, times })),
    transitRuns, longestTransitCommands: Math.max(0, ...transitRuns.map(segment => segment.commands)),
    longestTransitEdges: Math.max(0, ...transitRuns.map(segment => segment.edges)) };
}
