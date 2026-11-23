import { open, readFile, readdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';
import { measureCampaignPacing } from './lib/necromance-campaign-pacing.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const ui = resolve(root, 'packages/ui-client');
const playwright = createRequire(resolve(ui, 'package.json')).resolve('@playwright/test/cli');
const suites = {
  soak:{files:['necromance-soak.spec.ts'],tests:1,scope:'ACTUAL_ELAPSED_AUTOMATED_NORMAL_GAMEPLAY_NOT_PHYSICAL_ENDURANCE',timeout:2100000},
  recovery:{files:['necromance-release-recovery.spec.ts'],tests:7,scope:'NORMAL_OFFLINE_FAILURE_CONFLICT_WITH_SEPARATE_CANONICAL_LARGE_OLD_AND_FORM_CASES',timeout:600000},
  metrics:{files:['necromance-device-metrics.spec.ts'],tests:1,scope:'NORMAL_CHROME_MEASURED_LATENCY_AND_SIMULATED_INTERRUPTION_NOT_DEVICE_ENDURANCE',timeout:300000},
  accessibility:{files:['necromance-device-accessibility.spec.ts'],tests:4,scope:'CHROME_SIMULATED_INSETS_LARGE_TEXT_KEYBOARD_AND_RESIZE_NOT_PHYSICAL_DEVICE',timeout:420000},
  'cycle-presentation': {files:['necromance-cycle-presentation.spec.ts'],tests:6,scope:'VISIBLE_CYCLE_SCENERY_EXISTING_CHARACTERS_AND_STATIC_FALLBACK_NOT_HUMAN_REVIEW',timeout:420000},
  preparation: { files: ['necromance-preparation.spec.ts'], tests: 4, scope: 'VISIBLE_FULL_PREPARATION_CYCLE_AND_CONNECTED_REDEPLOY_WITH_SEPARATE_CAPACITY_REPLAY_NOT_HUMAN_REVIEW', timeout: 420000 },
  results: { files: ['necromance-results.spec.ts'], tests: 7, scope: 'VISIBLE_BINDING_AND_BASE_RECOVERY_WITH_SEPARATE_EQUIPMENT_REPLAY', timeout: 420000 },
  'battle-cycle': { files: ['necromance-battle-cycle.spec.ts'], tests: 10, scope: 'VISIBLE_BATTLE_DECISION_RECOVERY_AND_ISOLATED_AUDIT_NOT_FULL_CYCLE', timeout: 420000 },
  exploration: { files: ['necromance-exploration.spec.ts'], tests: 4, scope: 'VISIBLE_OPENING_EXPLORATION_AND_CHOICES_NOT_FULL_CYCLE' },
  'cycle-input': { files: ['necromance-cycle-input.spec.ts'], tests: 6, scope: 'VISIBLE_CYCLE_INPUT_RETURN_AND_RECOVERY_NOT_FULL_JOURNEY' },
  legacy: { files: ['game.spec.ts', 'battle-language.spec.ts', 'world.spec.ts', '--grep-invert', 'authenticated HTTP sync'], tests: 49, scope: 'LEGACY_UI_COMPATIBILITY' },
  opening: { files: ['necromance-opening.spec.ts'], tests: 3, scope: 'NORMAL_OPENING_UI_AND_CHROME_INDEXEDDB', timeout: 410000 },
  'story-form': { files: ['necromance-story-form.spec.ts'], tests: 1, scope: 'NORMAL_CAMPAIGN_REPLAY_PREFIX_AND_VISIBLE_FORM_ACTIONS', timeout: 110000 },
  tactics: { files: ['necromance-tactics.spec.ts'], tests: 3, scope: 'REGISTERED_TACTICAL_UI_AND_ISOLATED_FORM' },
  presentation: { files: ['necromance-presentation.spec.ts'], tests: 4, scope: 'COMMITTED_COMBAT_PRESENTATION_AND_MEDIA_CONTROLS' },
  late: { files: ['necromance-late-combat.spec.ts'], tests: 2, scope: 'LATE_COMBAT_DURABLE_TEMPO_AND_MONARCH_LAYOUT' },
  natural: { files: ['necromance-natural-play.spec.ts'], tests: 2, scope: 'NORMAL_BROWSER_JOURNEY_NOT_HUMAN_REVIEW' },
  world: { files: ['necromance-world.spec.ts'], tests: 2, scope: 'OPENING_WORLD_INDEXEDDB_PAUSE_AND_SUPPLY_CONTACT' },
  baselines: { files: ['necromance-display.spec.ts'], tests: 24, scope: 'REGISTERED_RUNTIME_DISPLAY_BASELINES' },
};
const openingScreens = ['home', 'roster', 'preparation', 'quests', 'exploration'];
const cases = ['normal', 'insufficient', 'waiting', 'downed', 'resumed'];
const sizes = ['320x568', '390x645', '390x844', '430x932'];

try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  const [flag, suite, outputFlag, output] = args;
  if (flag !== '--suite' || !Object.hasOwn(suites, suite) || !(step ? args.length === 2 : args.length === 4 && outputFlag === '--output' && output)) {
    throw new Error('Use --suite ' + Object.keys(suites).join('|') + ' --output FRESH_DIRECTORY');
  }
  const settings = suites[suite];
  if(suite==='soak'&&!process.env.NECROMANCE_TEST_BASE_URL)throw new Error('Soak requires an explicit frozen local/private preview origin');
  const directory = await claimOutput(root, step ? resolve(step, 'browser-artifacts') : output);
  const reportFile = resolve(directory, 'playwright.json');
  const log = await open(resolve(directory, 'console.txt'), 'wx');
  let child;
  try {
    child = spawnSync(process.execPath, [playwright, 'test', ...settings.files,
      '--output', resolve(directory, 'tests'), '--reporter=json'], {
      cwd: ui, stdio: ['ignore', log.fd, log.fd], timeout: settings.timeout ?? (['legacy', 'natural'].includes(suite) ? 420000 : 240000), killSignal: 'SIGINT',
      env: { ...process.env, CI: '1', PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile },
    });
  } finally { await log.close(); }
  if (child.error) throw child.error;
  const report = JSON.parse(await readFile(reportFile, 'utf8'));
  const specs = suite => [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(specs)];
  const tests = report.suites.flatMap(specs).flatMap(spec => spec.tests);
  const passed = child.status === 0 && report.errors.length === 0 && tests.length === settings.tests &&
    report.stats.expected === settings.tests && report.stats.unexpected === 0 && report.stats.skipped === 0 && report.stats.flaky === 0 &&
    tests.every(test => test.status === 'expected' && test.results.length === 1 && test.results[0].status === 'passed');
  const files = (await readdir(directory, { recursive: true })).sort();
  const artifacts = [];
  for (const path of files.filter(file => /(?:\.png|\.webm|\.json|\.txt|error-context\.md)$/.test(file))) {
    const raw = await readFile(resolve(directory, path));
    artifacts.push({ path, sha256: sha(raw), bytes: raw.length });
  }
  if (suite === 'story-form') {
    const proofFile = artifacts.find(artifact => artifact.path.endsWith('/proof.json'));
    const proof = proofFile ? JSON.parse(await readFile(resolve(directory, proofFile.path), 'utf8')) : null;
    const complete = passed && proof?.scope === settings.scope && proof?.data?.learning?.scope === 'STORY_COOPERATION' &&
      proof.data.reloadedIdentically && proof.data.recovery?.kind === 'RECOVERING' &&
      ['form-learned-320.png', 'form-active-320.png'].every(name => artifacts.some(artifact => artifact.path.endsWith('/' + name)));
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: Boolean(complete), statistics: report.stats,
      proof: proofFile, artifacts, notExecuted: ['Fresh interactive run through all preceding chapters', 'Physical devices'] }));
    if (!complete) process.exitCode = 1;
    process.exit();
  }
  if (suite === 'soak' || suite === 'recovery' || suite === 'metrics' || suite === 'accessibility' || suite === 'cycle-presentation' || suite === 'cycle-input' || suite === 'exploration' || suite === 'battle-cycle' || suite === 'results' || suite === 'preparation') {
    const proofs = artifacts.filter(a => a.path.endsWith('/proof.json') ||
      suite === 'battle-cycle' && a.path.endsWith('/guarded-contact.json'));
    const screens = artifacts.filter(a => suite === 'cycle-input' ? a.path.endsWith('/screen.png') : a.path.endsWith('.png'));
    const resultProofs = suite === 'results' ? await Promise.all(proofs.map(async proof =>
      JSON.parse(await readFile(resolve(directory, proof.path), 'utf8')))) : [];
    const complete = passed && proofs.length === settings.tests &&
      (suite === 'cycle-input' ? screens.length === settings.tests : screens.length >= settings.tests) &&
      (suite !== 'results' || (resultProofs.some(proof => proof.data.attempt?.success === false) &&
        resultProofs.filter(proof => proof.data.journey?.status === 'RETURNED' && proof.data.journey.baseRecovery?.length).length === 2));
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length,
      statistics: report.stats, proofs, screens, artifacts }));
    if (!complete) process.exitCode = 1;
    process.exit();
  }
  if (suite === 'opening') {
    const layouts = files.filter(file => file.endsWith('-layout.json'));
    const frames = (await Promise.all(layouts.map(async file => {
      const screen = file.split('/').at(-1).replace('-layout.json', '');
      const geometry = JSON.parse(await readFile(resolve(directory, file), 'utf8'));
      return geometry.map(frame => ({ ...frame, screen }));
    }))).flat();
    const checkpoint = artifacts.find(artifact => artifact.path.endsWith('/redeployed-checkpoint.json'));
    const completeFrames = frames.length === 20 && openingScreens.every(screen => sizes.every(size => {
      const name = `${screen}-${size}`;
      return frames.filter(frame => frame.screen === screen && `${frame.viewportWidth}x${frame.viewportHeight}` === size &&
        frame.noHorizontalOverflow && frame.navTargets === 5 && frame.documentHeight === frame.viewportHeight && frame.minimumControlWidth >= 44 && frame.minimumControlHeight >= 44 && frame.scrollable && frame.scrollBottomReachable && frame.controlsReachable === frame.visibleControls && frame.controlsReachable > 0).length === 1 &&
        artifacts.filter(artifact => artifact.path.endsWith(`/${name}.png`) && artifact.bytes > 0).length === 1;
    }));
    const campaignCheckpoint = artifacts.find(artifact => artifact.path.endsWith('/campaign-browser.json'));
    const campaign = campaignCheckpoint ? JSON.parse(await readFile(resolve(directory, campaignCheckpoint.path), 'utf8')) : null;
    const campaignTrace = artifacts.find(artifact => artifact.path.endsWith('/campaign-command-trace.json'));
    let campaignPacing = null;
    if (passed && campaignTrace) {
      const pacing = await measureCampaignPacing(JSON.parse(await readFile(resolve(directory, campaignTrace.path), 'utf8')));
      const raw = JSON.stringify(pacing, null, 2) + '\n';
      await writeFile(resolve(directory, 'campaign-pacing.json'), raw, { flag: 'wx' });
      campaignPacing = { path: 'campaign-pacing.json', sha256: sha(raw), bytes: Buffer.byteLength(raw),
        commands: pacing.totals.commands, chapters: pacing.chapters.length };
      artifacts.push(campaignPacing);
    }
    const complete = passed && completeFrames && Boolean(checkpoint) && campaign?.depth === 9 &&
      campaignPacing?.chapters === 13 &&
      campaign.rulesetVersion === 'NB-CAMPAIGN-ENTRY-1.13.0' && campaign.travelStops?.join(',') === '1,2,5,8' &&
      campaign.reloadedScene && campaign.contactResultId && campaign.huntVictories.join(',') === '2' && !campaign.pageErrors.length &&
      campaign.ridgeDepth === 20 && campaign.ridgeResultId && campaign.ridgeReloaded && campaign.cityTravelStops?.join(',') === '1,2,5,8,12,16' &&
      campaign.fortDepth === 33 && campaign.campDepth === 25 && campaign.traditionResultId && campaign.traditionReloaded &&
      campaign.commanderDepth === 28 && campaign.commanderDuelResultId && campaign.commanderBattleReloaded && campaign.commanderStoryReloaded &&
      campaign.commanderBodyOpportunities === 0 && campaign.commanderForestLink === campaign.commanderDuelResultId &&
      campaign.templeDepth === 42 && campaign.templeCampDepth === 34 && campaign.knightResultId &&
      campaign.knightBattleReloaded && campaign.knightStoryReloaded && campaign.knightBodyOpportunities === 0 &&
      campaign.basinDepth === 50 && campaign.basinCampDepth === 43 && campaign.tradeRecordId && campaign.deputyResultId &&
      campaign.deputyPerformer === 'GUILD_LEADER' && campaign.basinStoryReloaded &&
      campaign.gatewayDepth === 60 && campaign.gatewayCampDepth === 51 && campaign.banditResultId &&
      campaign.surveillanceResultId && campaign.gatewayStoryReloaded &&
      campaign.forestDepth === 72 && campaign.forestTraceResultId && campaign.forestReleaseResultId &&
      campaign.forestBattleReloaded && campaign.forestStoryReloaded && campaign.predecessorBodyOpportunities === 0 &&
      campaign.castleGateDepth === 82 && campaign.heroResolveResultId && campaign.castleGateCleared &&
      campaign.castleBattleReloaded && campaign.castleStoryReloaded &&
      campaign.throneApproachDepth === 99 && campaign.throneApproachResultId && campaign.researchTraceResultId &&
      campaign.throneDefenseCleared && campaign.throneCampIsSafe && campaign.throneStoryReloaded &&
      campaign.finaleDepth === 100 && campaign.monarchResultId && campaign.peaceResultId && campaign.resistanceResultId &&
      campaign.watcherResultId && campaign.monarchBattleReloaded && campaign.exStoryReloaded && campaign.monarchBodyOpportunities === 0;
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length, statistics: report.stats,
      frames, checkpoint, campaign, campaignCheckpoint, campaignTrace, campaignPacing, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Human natural-play review', 'Physical device and non-Chrome browsers'] }));
    if (!complete) process.exitCode = 1;
  } else if (suite === 'tactics') {
    const byName = name => artifacts.find(artifact => artifact.path.endsWith('/' + name));
    const geometry = byName('tactical-frames.json'), form = byName('audit-form-resume.json');
    const frames = geometry ? JSON.parse(await readFile(resolve(directory, geometry.path), 'utf8')) : [];
    const resume = form ? JSON.parse(await readFile(resolve(directory, form.path), 'utf8')) : null;
    const completeFrames = frames.length === 16 && ['actions', 'directive', 'status', 'form'].every(panel => sizes.every(size =>
      frames.filter(frame => frame.panel === panel && `${frame.width}x${frame.height}` === size && frame.noHorizontalOverflow &&
        frame.minWidth >= 44 && frame.minHeight >= 44 && frame.scrollable && frame.scrollBottomReachable && frame.controlsReachable === frame.visibleControls && frame.controlsReachable > 0).length === 1 &&
      byName(`${panel}-${size}.png`)?.bytes > 0));
    const complete = passed && completeFrames && resume?.rulesetVersion === 'NB-FORM-1.0.0' &&
      resume.identicalCodecResume === true && resume.recoveryObserved === true && resume.databases.length === 0 && resume.pageErrors.length === 0;
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length, statistics: report.stats,
      frames, form, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Story acquisition of form', 'Human natural-play review', 'Physical devices'] }));
    if (!complete) process.exitCode = 1;
  } else if (suite === 'presentation') {
    const byName = name => artifacts.find(artifact => artifact.path.endsWith('/' + name));
    const geometry = byName('presentation-frames.json'), receipt = byName('committed-cue.json');
    const visual = geometry ? JSON.parse(await readFile(resolve(directory, geometry.path), 'utf8')) : { frames: [], pageErrors: [] };
    const cue = receipt ? JSON.parse(await readFile(resolve(directory, receipt.path), 'utf8')) : null;
    const swordReceipt = byName('hero-sword-receipt.json');
    const sword = swordReceipt ? JSON.parse(await readFile(resolve(directory, swordReceipt.path), 'utf8')) : null;
    const completeFrames = visual.frames.length === 8 && ['rescue', 'demon'].every(scenario => sizes.every(size =>
      visual.frames.filter(frame => frame.scenario === scenario && `${frame.width}x${frame.height}` === size &&
        frame.artHeights.length === (scenario === 'rescue' ? 6 : 5) && frame.artHeights.every(height => height >= 44) &&
        frame.contentWidth === frame.stageWidth && frame.scrollable && frame.scrollBottomReachable && frame.controlsReachable === frame.visibleControls && frame.controlsReachable > 0).length === 1 &&
      byName(`${scenario}-${size}.png`)?.bytes > 0));
    const complete = passed && completeFrames && visual.pageErrors.length === 0 && cue?.version === 'nb-opening-presentation-1.0.0' &&
      cue.optInAudioCalls === 1 && cue.optInVibrationCalls === 1 && cue.reducedMotionCalls === 0 && cue.replayedCalls === 0 && cue.motionCalls > 0 &&
      sword?.damage > 0 && sword.firstHitEventId !== sword.settledHitEventId && sword.continuedAfterReload && !sword.errors.length &&
      byName('hero-sword-idle-320x568.png')?.bytes > 0 && byName('hero-sword-impact.png')?.bytes > 0;
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length, statistics: report.stats,
      frames: visual.frames, receipt, swordReceipt, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Physical audio and vibration', 'Human play and presentation review', 'Normal story access to form and rescue'] }));
    if (!complete) process.exitCode = 1;
  } else if (suite === 'late') {
    const timings = await Promise.all([96, 100].map(async depth => {
      const artifact = artifacts.find(item => item.path.endsWith('/depth-' + depth + '-timing.json'));
      return artifact ? JSON.parse(await readFile(resolve(directory, artifact.path), 'utf8')) : null;
    }));
    const complete = passed && timings.every((entry, index) => entry?.mode === 'UPDATED' && entry.depth === [96, 100][index] &&
      entry.matchingSave && entry.battleResumed && entry.automatic === [83, 107][index] && entry.commitThroughIndexedDbMs.samples === entry.commands &&
      entry.clickToControlMs.samples === [13, 21][index] && entry.errors.length === 0) &&
      artifacts.some(item => item.path.endsWith('/monarch-320x568.png') && item.bytes > 0);
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length,
      timings: timings.map(entry => { if (!entry) return null; const { timing, ...summary } = entry; return summary; }), artifacts }));
    if (!complete) process.exitCode = 1;
  } else if (suite === 'natural') {
    const { decodeNecromanceSave, createNecromanceGame, applyNecromanceCommand, encodeNecromanceSave, projectNecromanceResults } =
      await import('../packages/core-runtime/dist/index.js');
    const summaries = [];
    for (const artifact of artifacts.filter(file => file.path.endsWith('/journey.json'))) {
      const from = dirname(artifact.path);
      const read = name => readFile(resolve(directory, from, name));
      const summary = JSON.parse(await read('journey.json'));
      const inputLog = JSON.parse(await read('input-log.json'));
      const { initial, commands } = JSON.parse(await read('commands.json'));
      const raw = (await read('checkpoint.json')).toString().trimEnd(), save = decodeNecromanceSave(raw);
      const reloadStates = new Map();
      let replay = createNecromanceGame(initial);
      let returned;
      for (const command of commands) {
        replay = applyNecromanceCommand(replay, command).save;
        if (summary.reloads.some(checkpoint => checkpoint.revision === replay.revision)) reloadStates.set(replay.revision, replay);
        if (summary.returnResults?.revision === replay.revision) returned = replay;
      }
      const reloadLabels = ['戦闘途中', '物語の途中', '再出撃後'];
      const reloadsMatch = summary.reloads.length === 3 && summary.reloads.every((checkpoint, i) => {
        const state = reloadStates.get(checkpoint.revision);
        return checkpoint.label === reloadLabels[i] && state && sha(encodeNecromanceSave(state)) === checkpoint.digest &&
          (i === 0 ? state.combat && state.combat.phase !== 'SETTLED' && state.combat.actionCount > 0 :
            i === 1 ? state.presentation?.narrative?.cursor : state.expedition.siteId === 'D1_ENTRY' && state.revision === save.revision);
      });
      const video = await read('journey.webm');
      const sections = inputLog.map(input => input.section);
      const automaticAdvances = commands.filter(command => command.operation.kind === 'ADVANCE').length;
      const heroActions = commands.filter(command => command.operation.kind.startsWith('ACT')).length;
      const returnJourney = returned && projectNecromanceResults(returned).journeys.at(-1);
      const returnMatches = returnJourney?.status === 'RETURNED' && returnJourney.openingComplete &&
        returned.expedition.siteId === 'B0' && sha(encodeNecromanceSave(returned)) === summary.returnResults.digest &&
        returnJourney.id === summary.returnResults.id && returnJourney.colGained === summary.returnResults.colGained &&
        returnJourney.baseRecovery?.length > 0 &&
        JSON.stringify(returnJourney.baseRecovery) === JSON.stringify(summary.returnResults.baseRecovery) &&
        !commands.slice(returned.receipts.commands.length).some(command => command.operation.kind === 'RECOVER');
      const normal = summary.scope === 'SCRIPTED_VISIBLE_INPUTS_NORMAL_START_NOT_HUMAN_REVIEW' &&
        ['NB-NARRATIVE-1.0.0', 'NB-WORLD-1.0.0', 'NB-SUPPLY-CONTACT-1.0.0', 'NB-SUPPLY-CONTACT-1.1.0'].includes(summary.rulesetVersion) && summary.rulesetVersion === initial.rulesetVersion && initial.purpose === undefined && summary.seed === initial.seed &&
        summary.worldId === initial.worldId && save.progression.formLearning === null &&
        commands.every(command => command.producerId === 'OPENING_UI' && !command.operation.kind.startsWith('AUDIT_')) &&
        raw === encodeNecromanceSave(replay) && sha(raw) === summary.checkpointDigest &&
        save.story?.results.NBO_RETURN && save.expedition.siteId === 'D1_ENTRY' && save.expedition.id &&
        summary.returned === true && summary.redeployedSite === 'D1_ENTRY' && summary.errors.length === 0 &&
        returnMatches && reloadsMatch && inputLog.filter(input => input.kind === 'reload').map(input => input.control).join('/') === reloadLabels.join('/') &&
        summary.commandCount === commands.length && summary.browserInputs === inputLog.filter(input => input.kind === 'click' || input.kind === 'select').length &&
        automaticAdvances > 0 && summary.automaticAdvances === automaticAdvances && summary.combatInputs === heroActions &&
        !inputLog.some(input => input.kind === 'click' && input.control === '次の行動へ') &&
        inputLog.every((input, i) => input.index === i + 1 && input.elapsedMs >= (inputLog[i - 1]?.elapsedMs ?? 0)) &&
        sections.includes('guardian') && sections.includes('redeploy') && video.length > 10000 && video.readUInt32BE() === 0x1a45dfa3;
      const expectedInitialBattles = summary.route === 'detour' ? 3 : 2;
      const recoveries=summary.guardianRecoveries;
      const expectedBattles=expectedInitialBattles+recoveries*3;
      if (!normal || summary.battles.length !== expectedBattles || !Number.isInteger(recoveries)||recoveries<0||recoveries>2||summary.preparationRevisits!==recoveries*2||
        summary.battles.filter(battle=>battle.outcome==='DEFEAT').length!==recoveries||summary.battles.at(-1)?.outcome!=='VICTORY'||
        !summary.battles.every(battle => battle.outcome === 'VICTORY'||battle.id==='NBO_ENCOUNTER_GUARDIAN'&&battle.outcome==='DEFEAT') ||
        save.ownership.ownedIds.length !== expectedInitialBattles - 1 || save.ownership.deployedIds.length !== save.ownership.ownedIds.length ||
        Object.keys(save.story.encounters).length !== expectedBattles) throw new Error('Incomplete natural browser evidence: ' + summary.route);
      summaries.push({ ...summary, artifactDirectory: from, independentlyReplayed: true });
    }
    const complete = passed && summaries.length === 2 && summaries.some(item => item.route === 'main' && item.viewport.width === 390 && item.viewport.height === 844) &&
      summaries.some(item => item.route === 'detour' && item.viewport.width === 320 && item.viewport.height === 568) &&
      new Set(summaries.map(item => item.worldId)).size === 2;
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length, statistics: report.stats,
      journeys: summaries, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['First-time human play and interviews', 'Physical devices', 'Story acquisition of form'] }));
    if (!complete) process.exitCode = 1;
  } else if (suite === 'world') {
    const checkpoint = artifacts.find(artifact => artifact.path.endsWith('/world-browser.json'));
    const result = checkpoint ? JSON.parse(await readFile(resolve(directory, checkpoint.path), 'utf8')) : null;
    const contactCheckpoint = artifacts.find(artifact => artifact.path.endsWith('/supply-contact-browser.json'));
    const contact = contactCheckpoint ? JSON.parse(await readFile(resolve(directory, contactCheckpoint.path), 'utf8')) : null;
    const complete = passed && result?.rulesetVersion === 'NB-SUPPLY-CONTACT-1.1.0' && result.tick === 6 &&
      result.preservedAfterReload && result.hiddenRejected && result.readingRejected && result.manualPausePersisted && result.errors.length === 0 &&
      contact?.rulesetVersion === result.rulesetVersion && contact.fieldObservation?.recovered && contact.returnObservation?.resultId &&
      contact.avoidedClaimAfterContact && !contact.duplicateNoticeAfterReload && contact.maxNoticesPerScreen === 1 &&
      contact.paid > 0 && contact.hpRecovered > 0 && contact.medicineUsed === 1 && contact.errors.length === 0;
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: Boolean(complete), tests: tests.length, result, contact,
      checkpoint, contactCheckpoint, artifacts, output: step ? 'browser-artifacts' : directory }));
    if (!complete) process.exitCode = 1;
  } else {
    const frames = [], checkpoints = [];
    for (const path of files.filter(file => file.endsWith('/metrics.json'))) {
      const frame = JSON.parse(await readFile(resolve(directory, path), 'utf8'));
      frames.push(frame);
      if (frame.width !== 320) continue;
      const checkpoint = `${dirname(path)}/checkpoint.json`;
      const encoded = await readFile(resolve(directory, checkpoint), 'utf8');
      const save = JSON.parse(encoded);
      if (sha(encoded.trimEnd()) !== frame.digest || save.receipts.initial.purpose || save.receipts.commands.some(command => command.operation.kind.startsWith('AUDIT_'))) {
        throw new Error(`Display checkpoint differs from the observed frame: ${frame.name}`);
      }
      checkpoints.push({ kind: frame.kind, path: checkpoint, digest: frame.digest });
    }
    const completeFrames = suite === 'legacy' || frames.length === 20 && cases.every(kind => sizes.every(size => {
      const name = `${kind}-${size}`;
      return frames.filter(frame => frame.name === name && frame.rulesetVersion === 'NB-NARRATIVE-1.0.0' && frame.pageErrors.length === 0).length === 1 &&
        artifacts.filter(artifact => artifact.path.endsWith(`/${name}.png`) && artifact.bytes > 0).length === 1;
    }));
    const complete = passed && completeFrames && (suite === 'legacy' || checkpoints.length === 5);
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete,
      tests: tests.length, statistics: report.stats, frames, checkpoints, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Physical device and human review', 'Normal new-mode UI journey and IndexedDB save'] }));
    if (!complete) process.exitCode = 1;
  }
} catch (error) {
  console.error(JSON.stringify({ passed: false, code: 'DISPLAY_AUDIT_FAILED', message: error.message }));
  process.exitCode = 1;
}
