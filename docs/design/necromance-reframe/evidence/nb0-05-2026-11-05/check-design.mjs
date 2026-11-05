import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

// Design topology and paper bookkeeping only. Never executes game combat.
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const base = 'docs/design/necromance-reframe/';
const evidence = `${base}evidence/nb0-05-2026-11-05/`;
const read = path => readFileSync(resolve(root, path), 'utf8');
const hash = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const checks = [];
const check = (name, passed, detail) => checks.push({ check: name, passed: Boolean(passed), detail });
const contract = JSON.parse(read(`${evidence}design-contract.json`));
const examples = JSON.parse(read(`${evidence}paper-state-traces.json`));
const plan = JSON.parse(read(`${base}agent-tasks.json`));
const design = read(contract.authority);
const manifest = JSON.parse(read(`${base}sources/manifest.json`));
for (const item of manifest.files) check(`source:${item.savedAs}`, hash(`${base}sources/${item.savedAs}`) === item.sha256, item.sha256);
const preserved = JSON.parse(read(`${evidence}preserved-inputs.json`));
check('previous-inputs-and-evidence-preserved', Object.entries(preserved).every(([path, expected]) => hash(path) === expected), `${Object.keys(preserved).length} preserved files`);
const gameChanges = git('diff', 'HEAD', '--name-only', '--', 'packages/', 'docs/specs/', 'scripts/', 'AGENTS.md');
check('game-and-authority-unmodified', !gameChanges, gameChanges || 'unchanged against base HEAD');
check('design-only', contract.scope === 'DESIGN_CONTRACT_NOT_EXECUTABLE_RULES' && contract.rulesetVersion === null &&
  contract.measuredRuntimeResults === null && examples.scope === 'PAPER_STATE_BOOKKEEPING_ONLY_NOT_COMBAT_EXECUTION' &&
  examples.runtimeWinRate === null && examples.actualUiOperations === null && plan.rulesetVersion === null, 'No executable new rules or observed gameplay results');
const identity = contract.identity;
check('protagonist-and-three-undead', identity.subject === 'PROTAGONIST_DEMON_HERO_AND_NECROMANCER' && identity.heroWill === 'INDEPENDENT_NOT_COMMANDED' &&
  identity.forms === 1 && identity.activeUndeadCap === 3 && identity.directiveLimit === 1 && identity.pendingDirectiveLimit === 1 &&
  identity.consumeNuclei === false && identity.separateHeroActor === false, identity);
const states = new Set(contract.states);
const reachable = new Set(['UNLEARNED']);
let previousSize;
do {
  previousSize = reachable.size;
  for (const edge of contract.transitions) if (reachable.has(edge.from)) reachable.add(edge.to);
} while (previousSize !== reachable.size);
check('state-references-and-reachability', states.size === 5 && reachable.size === states.size && contract.transitions.every(edge =>
  states.has(edge.from) && states.has(edge.to) && edge.event && edge.guard), [...reachable]);
const edgeKeys = contract.transitions.map(edge => `${edge.from}/${edge.event}/${edge.guard}`);
check('transition-guards-and-battle-end', new Set(edgeKeys).size === edgeKeys.length && [...states].filter(state => state !== 'UNLEARNED').every(state =>
  contract.transitions.filter(edge => edge.from === state && edge.event === 'BATTLE_END' && edge.to === 'PREPARING').length === 1), edgeKeys.length);
check('entry-duration-recovery-contract', contract.activation.mode === 'MODIFIER_OF_ONE_SELECTED_ACTION' &&
  contract.activation.costs === 'POSITIVE_PROTAGONIST_SP_ENTRY_PLUS_SELECTED_ACTION_COST' && contract.activation.atomicWithDirective && !contract.activation.resetsHpSpWait &&
  contract.duration.unit === 'PROTAGONIST_OPPORTUNITY' && contract.duration.initial === 3 && contract.activation.includesFirstOpportunity &&
  contract.duration.decrement.includes('OWNER_SKIP') && contract.recovery.required === 2 && !contract.recovery.skipCounts && !contract.recovery.exitOpportunityCounts &&
  !contract.recovery.completionActionChargesPreparation && contract.recovery.ordinaryActionsAndDirectivesAvailable, { duration: 3, recovery: 2 });
for (const example of examples.durationExamples) {
  let remaining = contract.duration.initial;
  const actual = example.ownerEvents.map(event => {
    if (event === 'ACTIVATE_ACTION' || contract.duration.decrement.includes(event)) remaining--;
    return remaining;
  });
  check(`paper-duration:${example.id}`, example.ownerEvents[0] === 'ACTIVATE_ACTION' &&
    JSON.stringify(actual) === JSON.stringify(example.expectedRemaining) && remaining === 0 && example.terminalState === 'RECOVERING', actual);
}
check('paper-ignored-events', examples.unchangedExamples.length === contract.duration.ignore.length && examples.unchangedExamples.every(example =>
  contract.duration.ignore.includes(example.event) && example.activeRemainingBefore === example.activeRemainingAfter), examples.unchangedExamples.map(example => example.event));
check('paper-recovery-counts', examples.recoveryExamples.every(example => {
  const after = example.event === 'NORMAL_ACTION' ? Math.max(0, example.before - 1) : example.before;
  return after === example.after && example.to === (after === 0 ? 'PREPARING' : 'RECOVERING');
}), examples.recoveryExamples);
for (const example of examples.preparationExamples) {
  const actions = new Set(), tokens = new Set();
  for (const source of example.sources) {
    if (!source.effective || source.epoch !== example.epoch || actions.has(source.action) || !contract.preparation.tokens.includes(source.token)) continue;
    actions.add(source.action); tokens.add(source.token);
  }
  const state = tokens.size === 2 ? 'READY' : 'PREPARING';
  check(`paper-preparation:${example.id}`, state === example.expectedState, { assumedEffectiveInputs: true, state, tokens: [...tokens] });
}
const support = contract.specialActions.find(action => action.id === 'EXAMPLE_LINK_SUPPORT');
check('special-actions-and-bounded-support', contract.specialActions.length === 3 && contract.specialActions.every(action =>
  action.subject === 'PROTAGONIST' && action.resource === 'PROTAGONIST_SP' && design.includes(action.name)) &&
  support.supportRecipientCap === 1 && !support.addsTurn && !support.reappliesMasterGrowth && !support.expires.includes('FORM_END') && support.expires.includes('OWNER_NEXT_OPPORTUNITY') &&
  support.expires.includes('TARGET_OPPORTUNITY'), contract.specialActions.map(action => action.name));
check('last-opportunity-effect-scopes', !contract.effectScopes.recomputeOnExit && examples.lastOpportunityEffectExamples.length === 5 &&
  examples.lastOpportunityEffectExamples.every(example => example.expectedActive === (example.event === 'FORM_END' && example.effectScope !== 'FORM_BOUND')),
  examples.lastOpportunityEffectExamples);
check('temporary-load-and-story-cost-separated', contract.soulCost.temporaryLoad === 'RECOVERING' &&
  contract.soulCost.permanentSource === 'AUTHORED_STORY_EVENT_RECEIPT_ONLY' && !contract.soulCost.runtimeCastCountToPermanentWear &&
  !contract.soulCost.normalExperimentCanKillFriend && !contract.soulCost.replayCanAdvanceStoryWear && !contract.soulCost.earlyTruthDisclosure, contract.soulCost);
const task = plan.tasks.find(item => item.id === 'NB0-05');
const decision = plan.decisions.find(item => item.id === 'D-TRANSFORM');
check('decision-and-task-state', ['VERIFYING', 'DONE'].includes(task.status) && decision.status === 'ADOPTED' && decision.source === contract.authority &&
  decision.resolutionEvidence.includes(`${evidence}design-contract.json`) && task.evidence.includes(`${evidence}paper-state-traces.json`), { task: task.status, decision: decision.status });
check('world-time-and-event-decisions-open', ['D-TIME', 'D-CHALLENGE', 'D-EVENTS'].every(id => plan.decisions.find(item => item.id === id).status === 'OPEN'), 'NB0-06 is unresolved');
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
  ...changed.filter(path => !path.startsWith(evidence) || ['review.md', 'design-contract.json', 'paper-state-traces.json', 'check-design.mjs', 'preserved-inputs.json'].some(name => path === evidence + name)),
  'AGENTS.md', termsPath, `${base}sources/manifest.json`, ...manifest.files.map(item => `${base}sources/${item.savedAs}`),
  `${base}growth-skill-design.md`, `${base}party-growth-balance-design.md`, `${base}hero-identity-clarification.md`, `${base}combat-command-order-design.md`,
  `${base}validate-agent-plan.mjs`, 'packages/core-runtime/src/combat/CombatSession.ts',
  'packages/core-runtime/src/store/GameSaveStore.ts', 'packages/core-runtime/src/store/LocalSaveCodec.ts',
])].sort();
process.stdout.write(JSON.stringify({ scope: 'DESIGN_TOPOLOGY_AND_PAPER_BOOKKEEPING_ONLY', baseHead: git('rev-parse', 'HEAD'), branch: git('branch', '--show-current'), node: process.version,
  designId: contract.designId, inputSha256: Object.fromEntries(inputs.map(path => [path, hash(path)])), passed: checks.every(item => item.passed), checks }, null, 2) + '\n');
process.exitCode = checks.every(item => item.passed) ? 0 : 1;
