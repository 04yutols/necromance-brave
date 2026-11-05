import { existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, json, hash } from '../../../../../scripts/lib/necromance-design-evidence.mjs';
import { FORBIDDEN_TERMS } from '../../../../../packages/cardinal-engine/dist/text/NarrativeGovernance.js';
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const directory = 'docs/design/necromance-reframe/evidence/nb1-08-2026-11-05/';
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 }).toString();
const baseline = json(directory + 'preserved-inputs.json'), path = 'docs/design/necromance-reframe/agent-tasks.json';
const plan = json(path), old = JSON.parse(git(['show', baseline.baseHead + ':' + path])), task = plan.tasks.find(t => t.id === 'NB1-08');
const checks = [], check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
const damaged = Object.entries(baseline.files).filter(([p, h]) => !existsSync(resolve(root, p)) || hash(read(p)) !== h).map(([p]) => p);
check('protected-originals-code-public-packs-and-past-evidence', !damaged.length, { files: Object.keys(baseline.files).length, damaged });
check('unchanged-decisions-dependencies-criteria-and-other-tasks', JSON.stringify(plan.decisions) === JSON.stringify(old.decisions) && plan.tasks.length === old.tasks.length && plan.tasks.every(t => {
  const before = old.tasks.find(o => o.id === t.id);
  return before && JSON.stringify(t.dependsOn) === JSON.stringify(before.dependsOn) && JSON.stringify(t.acceptanceCriteria) === JSON.stringify(before.acceptanceCriteria) && (t.id === 'NB1-08' || JSON.stringify(t) === JSON.stringify(before));
}), 'Only NB1-08 advances; no replanning');
check('implementation-state-without-game-ruleset', ['VERIFYING', 'DONE'].includes(task.status) && task.workKind === 'IMPLEMENTATION' && plan.rulesetVersion === null, { status: task.status, rulesetVersion: plan.rulesetVersion });
const run = json(directory + 'run/report.json');
check('17-real-step-results-nb1-gate-only', run.exitCode === 0 && run.passed && run.steps.length === 17 && run.steps.every(s => s.status === 'PASSED' && s.exitCode === 0) && run.gates.nb1.status === 'PASSED' && run.gates.game.status === 'NOT_READY', { steps: run.steps.length, gates: run.gates });
const badLogs = [];
for (const step of run.steps) for (const log of Object.values(step.logs)) if (hash(read(directory + 'run/' + log.path)) !== log.sha256) badLogs.push(log.path);
check('every-step-log-preserved-byte-for-byte', !badLogs.length, badLogs);
const stale = Object.entries(run.inputs.files).filter(([p, h]) => p !== path && hash(read(p)) !== h).map(([p]) => p);
const executedPlan = json(directory + 'run/plan/stdout.txt');
check('current-inputs-match-run-except-completion-plan', !stale.length && executedPlan.passed && executedPlan.inputSha256.plan === run.inputs.files[path], { stale, planStatusAtRun: 'VERIFYING' });
for (const [id, count] of [['generation-tests', 10], ['contract-tests', 29], ['bake-tests', 9], ['audit-tests', 13], ['gate-tests', 15]]) {
  const text = read(directory + 'run/' + id + '/stdout.txt').toString();
  const n = key => Number(new RegExp('^# ' + key + ' (\\d+)$', 'm').exec(text)?.[1] ?? -1);
  check('executed-tests:' + id, n('tests') === count && n('pass') === count && ['fail', 'cancelled', 'skipped', 'todo'].every(k => n(k) === 0), { tests: n('tests'), pass: n('pass') });
}
const provenance = json(directory + 'run/provenance/stdout.txt');
check('current-provenance-graph-and-owned-copies', provenance.passed && provenance.sourceFiles === 239 && provenance.expectedCopies === 120 && provenance.compiledOutputs === 948, provenance);
const negative = json(directory + 'negative-commands.json');
check('real-cli-refusals-with-distinct-exits', negative.passed && JSON.stringify(negative.commands.map(c => c.exitCode)) === JSON.stringify([3, 2, 2, 2, 0]) && negative.commands.every(c => c.exitCode === c.expectedExitCode), negative.commands.map(c => ({ exitCode: c.exitCode, expected: c.expectedExitCode })));
const game = json(directory + 'game-unavailable-stdout.json');
check('game-cannot-fall-back-to-legacy-or-task-status', game.passed === false && game.exitCode === 3 && game.steps.length === 0 && game.gates.game.status === 'NOT_READY' && game.diagnostics[0].code === 'CAPABILITY_UNAVAILABLE' && game.notExecuted.some(c => c.id === 'combat-1000' && c.status === 'NOT_IMPLEMENTED'), game.gates);
const changed = [...new Set([...git(['diff', '--name-only', baseline.baseHead]).trim().split('\n'), ...git(['ls-files', '--others', '--exclude-standard']).trim().split('\n')].filter(Boolean))].sort();
const outside = changed.filter(p => !task.changeScope.some(s => s.endsWith('/') ? p.startsWith(s) : p === s));
check('declared-change-scope', !outside.length, outside);
const links = [];
for (const p of changed.filter(p => p.endsWith('.md'))) for (const m of read(p).toString().matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
  const target = m[1].split('#')[0];
  if (target && !/^[a-z]+:/i.test(target) && !existsSync(resolve(dirname(resolve(root, p)), decodeURIComponent(target)))) links.push({ p, target });
}
check('local-markdown-links', !links.length, links);
const tracked = new Set(git(['ls-tree', '-r', '--name-only', baseline.baseHead]).trim().split('\n')), violations = [], whitespace = [];
for (const p of changed.filter(p => /\.(md|json|mjs|txt)$/.test(p))) {
  const content = tracked.has(p) ? git(['diff', '--unified=0', baseline.baseHead, '--', p]).split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1)).join('\n') : read(p).toString();
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\ufe0f/u.test(content) || FORBIDDEN_TERMS.some(t => content.normalize('NFKC').toLowerCase().includes(t))) violations.push(p);
  if (/[ \t]+$/m.test(content) || !p.includes('/run/') && read(p).toString().endsWith('\n\n')) whitespace.push(p);
}
check('new-source-doc-and-log-governance', !violations.length, violations);
const diff = spawnSync('git', ['-c', 'core.whitespace=-blank-at-eof', 'diff', '--check', baseline.baseHead], { cwd: root, encoding: 'utf8' });
check('whitespace-except-recorded-raw-log-eof', !whitespace.length && diff.status === 0, { whitespace, diff: diff.stdout + diff.stderr });
const excluded = new Set(['verification.json', 'verifying-verification.json', 'plan-validation.json', 'verifying-plan-validation.json'].map(f => directory + f));
const result = { scope: 'NB1_08_DEVELOPMENT_GATE_ONLY_NOT_GAME_RUNTIME', taskId: task.id, baseHead: baseline.baseHead, currentHead: git(['rev-parse', 'HEAD']).trim(), passed: checks.every(c => c.passed), checks,
  rulesetVersion: plan.rulesetVersion, inputSha256: Object.fromEntries(changed.filter(p => !excluded.has(p)).map(p => [p, hash(read(p))])), notExecuted: run.notExecuted };
console.log(JSON.stringify(result, null, 2)); if (!result.passed) process.exitCode = 1;
