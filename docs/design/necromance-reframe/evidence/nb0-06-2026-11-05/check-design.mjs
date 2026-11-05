import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

// Checks design documents and assumed paper inputs, never a game simulation.
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const base = 'docs/design/necromance-reframe/';
const evidence = `${base}evidence/nb0-06-2026-11-05/`;
const read = path => readFileSync(resolve(root, path), 'utf8');
const hash = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const checks = [];
const check = (name, passed, detail) => checks.push({ check: name, passed: Boolean(passed), detail });
const contract = JSON.parse(read(`${evidence}design-contract.json`));
const examples = JSON.parse(read(`${evidence}paper-world-cases.json`));
const plan = JSON.parse(read(`${base}agent-tasks.json`));
const design = read(contract.authority);
const manifest = JSON.parse(read(`${base}sources/manifest.json`));
for (const item of manifest.files) check(`source:${item.savedAs}`, hash(`${base}sources/${item.savedAs}`) === item.sha256, item.sha256);
const preserved = JSON.parse(read(`${evidence}preserved-inputs.json`));
check('previous-inputs-and-evidence-preserved', Object.entries(preserved).every(([path, expected]) => hash(path) === expected), `${Object.keys(preserved).length} preserved files`);
const gameChanges = git('diff', 'HEAD', '--name-only', '--', 'packages/', 'docs/specs/', 'scripts/', 'AGENTS.md');
check('game-and-authority-unmodified', !gameChanges, gameChanges || 'unchanged against base HEAD');
check('design-only', contract.scope === 'DESIGN_CONTRACT_NOT_EXECUTABLE_RULES' && contract.rulesetVersion === null && contract.measuredRuntimeResults === null &&
  contract.clock.ratio === null && examples.runtimeWinRate === null && examples.actualUiOperations === null && examples.phaseExample.actualWinner === null && plan.rulesetVersion === null,
  'Paper fixture costs are not adopted game values or measured results');
check('five-time-domains', new Set(contract.timeDomains).size === 5 && contract.timeDomains.includes('WORLD_TICK') && contract.timeDomains.includes('ACTOR_OPPORTUNITY') &&
  contract.timeDomains.includes('PERSONAL_STORY') && contract.timeDomains.includes('PRESENTATION') && contract.timeDomains.includes('ENCOUNTER_CTB'), contract.timeDomains);
const clock = contract.clock;
check('action-clock-and-no-double-advance', clock.source === 'COMMITTED_ACTION_DURATIONS_AND_CTB_ELAPSED' && !clock.idleForegroundAdvances && !clock.offlineCatchup &&
  !clock.presentationAdvances && !clock.sameCtbCountAddsTime && !clock.cpuExtendsRequestedTime && !clock.storyProgressFromTimeOnly &&
  clock.inputBarrierBlocksUnusedActionBudget && clock.carryScope === 'PARTY_TIME_DOMAIN_PERSIST_ACROSS_ENCOUNTERS', clock);
for (const example of examples.clockPartitions) {
  let carry = BigInt(example.initialCarry);
  const actual = example.ctbDeltas.map(delta => {
    const numerator = carry + BigInt(delta) * BigInt(example.p);
    carry = numerator % BigInt(example.q);
    return Number(numerator / BigInt(example.q));
  });
  check(`paper-exact-clock:${example.id}`, example.p > 0 && example.q > 0 && JSON.stringify(actual) === JSON.stringify(example.expectedWorldDeltas) &&
    Number(carry) === example.expectedFinalCarry, { worldDeltas: actual, carry: Number(carry), fixtureOnly: true });
}
check('paper-display-invariance', examples.displayVariants.every(example => example.authorisedWorldDurations.reduce((a, b) => a + b, 0) === example.expectedWorldElapsed) &&
  new Set(examples.displayVariants.map(example => example.expectedWorldElapsed)).size === 1, examples.displayVariants);
const budget = examples.cpuBudget;
check('paper-cpu-budget-not-self-extending', JSON.stringify(budget.cpuDueTicks.filter(tick => tick > budget.startTick && tick <= budget.requestedTick)) === JSON.stringify(budget.expectedSettled) &&
  JSON.stringify(budget.cpuDueTicks.filter(tick => tick > budget.requestedTick)) === JSON.stringify(budget.remainingDueTicks) && budget.expectedWorldTick === budget.requestedTick, budget);
const barrier = examples.inputBarrier;
check('paper-input-barrier', Math.min(barrier.requestedTick, barrier.inputBarrierTick) === barrier.expectedPublishedTick &&
  barrier.requestedTick - barrier.expectedPublishedTick === barrier.expectedDeferredTicks, barrier);
const pause = examples.pauseExample;
check('paper-pause-reason-set', contract.pause.reasonsAreSet && !contract.pause.technicalFaultAutoClears &&
  JSON.stringify(pause.initialReasons.filter(reason => !pause.remove.includes(reason))) === JSON.stringify(pause.expectedRemaining), pause);
const phases = contract.scheduler.phaseOrder;
const ordered = [...examples.phaseExample.events].sort((a, b) => a.causalLayer - b.causalLayer || phases.indexOf(a.phase) - phases.indexOf(b.phase) ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
check('paper-phase-order-and-causal-layer', JSON.stringify(phases) === JSON.stringify(['EXPIRY', 'SETTLEMENT', 'CLAIM', 'DECISION']) &&
  JSON.stringify(ordered.map(event => event.id)) === JSON.stringify(examples.phaseExample.expectedOrder) && contract.scheduler.sameTickAtomicPublish && !contract.scheduler.humanPriority,
  ordered.map(event => event.id));
const tieCandidates = examples.phaseExample.events.filter(event => event.phase === 'CLAIM').map(event => event.id).sort();
check('paper-candidate-canonicalization', JSON.stringify(tieCandidates) === JSON.stringify(examples.phaseExample.expectedTieCandidates) &&
  contract.scheduler.contentionInput.includes('sortedCandidateIds') && contract.scheduler.contention === 'UNIFORM_SEEDED_DOMAIN_SEPARATED_CANDIDATE_SET', { candidates: tieCandidates, actualWinner: null });
check('paper-expiry-boundary', contract.scheduler.expiryRule === 'arrivalTick < expiresAt' && examples.expiryCases.every(example =>
  (example.arrival < example.expiresAt) === example.expectedEligible) && !contract.scheduler.engagedExpiresByReading, examples.expiryCases);
const faction = contract.firstFaction;
check('first-faction-real-results-and-protection', faction.count === 1 && faction.role === 'B0_SUPPLY_RECOVERY_TEAM' && !faction.clonesProtagonistIdentity &&
  !faction.directlyGrantsInventoryOrXp && faction.cycle.includes('REAL_COMBAT_OR_RECOVERY') && faction.cycle.includes('TRANSFER_ACTUAL_CARGO') &&
  faction.protected.includes('MANDATORY_STORY_ACCESS') && faction.protected.includes('FREE_RETREAT_ROUTE'), faction);
check('challenge-victory-not-death', contract.challenge.trialIsNonlethal && !contract.challenge.victoryImpliesDeath &&
  !contract.challenge.npcQualificationCompletesPersonalFinale && !contract.challenge.cpuOnlyForcedDefeat && !contract.challenge.hiddenCpuDepthCap &&
  contract.challenge.trialOpponent === 'DELEGATED_EXAMINER_NOT_MONARCH', contract.challenge);
check('event-and-fact-separation', new Set(contract.events.scopes).size === 4 && new Set(contract.events.facts).size === 5 &&
  contract.events.scopes.every(scope => design.includes(scope)) && !contract.events.personalCompletionByCpu && !contract.events.reportedKillIsPersonalKill &&
  !contract.events.genericKnockoutIsStoryDeath && !contract.events.sharedFirstClearAutoGrantsOthers && !contract.events.replayCreatesReward, contract.events);
check('paper-event-boundaries', examples.eventCases.every(example => {
  if (example.requested === 'COMPLETE') return example.expectedAllowed === (example.scope !== 'PERSONAL_STORY' || example.actor === contract.events.personalOwner);
  if (example.id === 'NONLETHAL_QUALIFICATION') return example.qualificationGranted && !example.monarchDead && !example.personalStoryComplete;
  if (example.id === 'REPORTED_KILL_NOT_PERSONAL_ARRIVAL') return example.knowledgeReceived && !example.personalArrived && !example.personalKill;
  return !example.personalKill && !example.personalStoryComplete;
}), examples.eventCases);
check('paper-notification-knowledge-and-dedup', examples.notificationCases.every(example => example.expectedVisibleCount ===
  Number(example.known && example.disclosureAllowed && example.relevant)) && new Set(examples.duplicateNotificationCauses).size === examples.expectedUniqueNotificationCount &&
  contract.notifications.requiresKnowledgeAndDisclosure && !contract.notifications.hiddenFactsAffectBadgeCount && !contract.notifications.readMarksStoryComplete &&
  !contract.notifications.revealUnknownPartyCurrentEquipment, examples.notificationCases);
check('ui-party-focus-and-regions', JSON.stringify(contract.ui.headerStageConsolePercent) === JSON.stringify([6, 80, 14]) && contract.ui.screens.length === 5 &&
  contract.ui.partyFocus === 'DARK_HERO_PROTAGONIST_AND_THREE_UNDEAD' && !contract.ui.permanentCpuRankings && !contract.ui.detailReadingAdvancesTime, contract.ui);
const task = plan.tasks.find(item => item.id === 'NB0-06');
check('decisions-and-task-state', ['VERIFYING', 'DONE'].includes(task.status) && ['D-TIME', 'D-CHALLENGE', 'D-EVENTS'].every(id => {
  const decision = plan.decisions.find(item => item.id === id);
  return decision.status === 'ADOPTED' && decision.source === contract.authority && decision.resolutionEvidence.includes(`${evidence}design-contract.json`);
}) && task.evidence.includes(`${evidence}paper-world-cases.json`), { task: task.status });
const changed = [...new Set([...git('diff', 'HEAD', '--name-only').split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean))].sort();
check('change-scope', changed.every(path => path.startsWith(base) || path === 'docs/design/quality-improvement-roadmap.md'), changed);
const termsPath = '.agents/skills/cardinal-story-weaver/references/forbidden_terms.md';
const terms = read(termsPath).split('\n').filter(line => line.includes('キャラクター名:') || line.includes('固有スキル名:'))
  .flatMap(line => [...line.matchAll(/`([^`]+)`/g)].map(match => match[1].toLowerCase()));
const violations = [], links = [];
for (const path of changed) {
  const content = read(path);
  if (/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u20E3]/u.test(content) || terms.some(term => content.toLowerCase().includes(term))) violations.push(path);
  if (path.endsWith('.md')) for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1];
    if (!/^(https?:|#)/.test(target) && !existsSync(resolve(root, dirname(path), target.split('#')[0]))) links.push({ path, target });
  }
}
check('local-markdown-links', !links.length, links);
check('document-governance', !violations.length, violations);
const diff = spawnSync('git', ['diff', '--check'], { cwd: root, encoding: 'utf8' });
check('git-diff-check', diff.status === 0, diff.stdout + diff.stderr);
const inputs = [...new Set([
  ...changed.filter(path => !path.startsWith(evidence) || ['review.md', 'design-contract.json', 'paper-world-cases.json', 'check-design.mjs', 'preserved-inputs.json'].some(name => path === evidence + name)),
  'AGENTS.md', termsPath, `${base}sources/manifest.json`, ...manifest.files.map(item => `${base}sources/${item.savedAs}`),
  `${base}validate-agent-plan.mjs`, `${base}abyss-chapter-design.md`, `${base}transformation-soul-cost-design.md`, `${base}party-growth-balance-design.md`,
  'packages/core-runtime/src/world/WorldRuntime.ts', 'packages/core-runtime/src/world/WorldTypes.ts', 'packages/core-runtime/src/world/CpuExpeditionPlanner.ts',
  'packages/cardinal-engine/src/world/CardinalWorldRules.ts', 'docs/specs/world_runtime_implementation_spec.md',
])].sort();
process.stdout.write(JSON.stringify({ scope: 'DESIGN_AND_ASSUMED_PAPER_CASES_ONLY', baseHead: git('rev-parse', 'HEAD'), branch: git('branch', '--show-current'), node: process.version,
  designId: contract.designId, inputSha256: Object.fromEntries(inputs.map(path => [path, hash(path)])), passed: checks.every(item => item.passed), checks }, null, 2) + '\n');
process.exitCode = checks.every(item => item.passed) ? 0 : 1;
