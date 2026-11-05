import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

// Document integrity and paper arithmetic only; this does not simulate combat.
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const base = 'docs/design/necromance-reframe/';
const evidence = `${base}evidence/nb0-03-2026-11-05/`;
const read = path => readFileSync(resolve(root, path), 'utf8');
const hash = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const checks = [];
const check = (name, passed, detail) => checks.push({ check: name, passed: Boolean(passed), detail });
const plan = JSON.parse(read(`${base}agent-tasks.json`));
const task = plan.tasks.find(t => t.id === 'NB0-03');
const design = read(`${base}combat-command-order-design.md`);
const paper = JSON.parse(read(`${evidence}paper-comparison.json`));

for (const entry of JSON.parse(read(`${base}sources/manifest.json`)).files) {
  const path = `${base}sources/${entry.savedAs}`;
  check(`source-sha256:${entry.savedAs}`, hash(path) === entry.sha256, hash(path));
}
const protectedPaths = [
  `${base}sources/`, `${base}evidence/nb0-01-02-2026-11-04/`,
  `${base}abyss-chapter-design.md`, `${base}undead-operation-design.md`,
  `${base}HANDOFF.md`, `${base}HANDOFF-2026-11-05.md`,
  `${base}agent-plan-validation.json`, `${base}validate-agent-plan.mjs`,
  'docs/design/quality-audit-2026-11-04/',
];
const changedProtected = git('diff', 'HEAD', '--name-only', '--', ...protectedPaths);
check('prior-design-and-evidence-preserved', !changedProtected, changedProtected || 'unchanged against base HEAD');
check('scope-distinction', paper.scope === 'PAPER_DESIGN_COMPARISON_NOT_RUNTIME' &&
  paper.gameRulesetVersion === null && plan.rulesetVersion === null, 'No executable new ruleset is claimed');
check('complete-comparison-matrix', paper.comparisons.length === 12 &&
  new Set(paper.comparisons.map(row => `${row.caseId}/${row.candidate}`)).size === 12 &&
  ['N', 'S', 'R'].every(id => ['M-C', 'M-R', 'A-C', 'A-R'].every(candidate =>
    paper.comparisons.some(row => row.caseId === id && row.candidate === candidate))), '3 cases x 4 candidates');
const markdownRows = [...design.matchAll(/^\| (N|S|R) \| (M-C|M-R|A-C|A-R) \| ([^|]+) \| (\d+) \| (\d+) \| (\d+) \|/gm)];
check('markdown-comparison-row-count', markdownRows.length === 12, markdownRows.length);
for (const row of paper.comparisons) {
  const candidate = paper.candidates.find(item => item.id === row.candidate);
  const scenario = paper.cases.find(item => item.id === row.caseId);
  const manual = candidate.control === 'MANUAL';
  const sequence = row.inputSequence;
  const expectedDirectives = manual ? 0 : scenario.directives.length;
  const choices = sequence.filter(item => item.origin !== 'AUTONOMOUS_POLICY').length;
  const confirms = manual && candidate.order === 'CTB' ? 6 : 2;
  const selectionWindows = [...new Set(sequence.map(item => item.selectionWindow).filter(Boolean))];
  const operations = manual ? choices * 2 + confirms : 2 * 2 + confirms + expectedDirectives * 3;
  const table = markdownRows.find(match => match[1] === row.caseId && match[2] === row.candidate);
  const windowCounts = Object.values(Object.groupBy(scenario.directives, directive => directive.window)).map(items => items.length);
  const valid = sequence.length === 6 && sequence.map(item => item.opportunity).join() === scenario.normalizedAllyOpportunities.join() &&
    row.directives === expectedDirectives && sequence.filter(item => item.origin === 'DIRECTIVE').length === expectedDirectives &&
    windowCounts.every(n => n <= 1) && row.autonomousActions === sequence.filter(item => item.origin === 'AUTONOMOUS_POLICY').length &&
    row.playerActionChoices === choices && row.inputStops === confirms && row.confirmationCount === confirms &&
    selectionWindows.length === confirms && (candidate.order !== 'ROUND' || selectionWindows.join() === 'R1,R2') &&
    row.modeledOperations === operations && row.initialPolicySetupOperations === (manual ? 0 : 6) &&
    table && Number(table[4]) === choices && Number(table[5]) === confirms && Number(table[6]) === operations &&
    ['ruleset', 'seed', 'initialStateDigest', 'result', 'actualUiOperations', 'judgmentTime', 'comprehension', 'invalidations', 'fallbackReasons'].every(key => row[key] === null);
  check(`paper-arithmetic:${row.caseId}/${row.candidate}`, valid, { choices, confirms, operations, measuredOutcome: null });
}
const adopted = plan.decisions.find(item => item.id === 'D-COMBAT');
check('decision-and-task-evidence', adopted.status === 'ADOPTED' &&
  ['VERIFYING', 'DONE'].includes(task.status) && adopted.resolutionEvidence.includes(`${base}combat-command-order-design.md`) &&
  task.evidence.includes(`${evidence}paper-comparison.json`), { status: task.status, decision: adopted.status });
check('remaining-decisions-open', ['D-GROWTH', 'D-SKILLS', 'D-TRANSFORM', 'D-TIME', 'D-CHALLENGE', 'D-EVENTS'].every(id =>
  plan.decisions.find(item => item.id === id).status === 'OPEN'), 'NB0-04/05/06 are unresolved');

const tracked = git('diff', 'HEAD', '--name-only').split('\n').filter(Boolean);
const untracked = git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean);
const changed = [...new Set([...tracked, ...untracked])].sort();
check('change-scope', changed.every(path => path.startsWith(base) || path === 'docs/design/quality-improvement-roadmap.md'), changed);
const terms = read('.agents/skills/cardinal-story-weaver/references/forbidden_terms.md').split('\n')
  .filter(line => line.includes('キャラクター名:') || line.includes('固有スキル名:'))
  .flatMap(line => [...line.matchAll(/`([^`]+)`/g)].map(match => match[1].toLowerCase()));
const invalidLinks = [], violations = [];
for (const path of changed) {
  const content = read(path);
  if (/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F\u20E3]/u.test(content) || terms.some(term => content.toLowerCase().includes(term))) violations.push(path);
  if (!path.endsWith('.md')) continue;
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1];
    if (/^(https?:|#)/.test(target)) continue;
    if (!existsSync(resolve(root, dirname(path), target.split('#')[0]))) invalidLinks.push({ path, target });
  }
}
check('local-markdown-links', !invalidLinks.length, invalidLinks);
check('document-governance', !violations.length, violations);
const diff = spawnSync('git', ['diff', '--check'], { cwd: root, encoding: 'utf8' });
check('git-diff-check', diff.status === 0, diff.stdout + diff.stderr);

// Outputs/snapshots do not hash themselves. All authored inputs are hashed.
const inputs = [...new Set([
  ...changed.filter(path => !path.startsWith(evidence) || ['review.md', 'paper-comparison.json', 'check-design.mjs'].some(name => path === evidence + name)),
  'AGENTS.md', ...protectedPaths.filter(path => !path.endsWith('/')),
  `${base}sources/manifest.json`, ...JSON.parse(read(`${base}sources/manifest.json`)).files.map(entry => `${base}sources/${entry.savedAs}`),
  'packages/core-runtime/src/combat/CombatSession.ts',
  'packages/core-runtime/src/combat/CTBTimelineEngine.ts',
  'packages/cardinal-mcp/src/simulator/MonteCarloCTBSimulator.ts',
  '.agents/skills/cardinal-story-weaver/references/forbidden_terms.md',
])].sort();
const result = {
  scope: 'DESIGN_DOCUMENT_AND_PAPER_ARITHMETIC_ONLY', baseHead: git('rev-parse', 'HEAD'),
  branch: git('branch', '--show-current'), node: process.version, remotes: git('remote', '-v'),
  command: `node ${relative(root, fileURLToPath(import.meta.url))}`,
  gameRulesetVersion: null, observationKind: 'PAPER_DESIGN',
  inputSha256: Object.fromEntries(inputs.map(path => [path, hash(path)])),
  passed: checks.every(item => item.passed), checks,
};
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
process.exitCode = result.passed ? 0 : 1;
