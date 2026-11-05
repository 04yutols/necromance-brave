import { existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, json, hash } from '../../../../../scripts/lib/necromance-design-evidence.mjs';
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const directory = 'docs/design/necromance-reframe/evidence/nb1-07-2026-11-05/';
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 }).toString();
const baseline = json(directory + 'preserved-inputs.json'), planPath = 'docs/design/necromance-reframe/agent-tasks.json', plan = json(planPath);
const task = plan.tasks.find(t => t.id === 'NB1-07'), old = JSON.parse(git(['show', baseline.baseHead + ':' + planPath]));
const checks = [], check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
const damaged = Object.entries(baseline.sha256).filter(([p, h]) => !existsSync(resolve(root, p)) || hash(read(p)) !== h).map(([p]) => p);
check('protected-inputs-preserved', !damaged.length, { files: Object.keys(baseline.sha256).length, damaged });
check('plan-graph-decisions-and-other-statuses', JSON.stringify(plan.decisions) === JSON.stringify(old.decisions) && plan.tasks.length === old.tasks.length && plan.tasks.every(t => {
  const before = old.tasks.find(o => o.id === t.id); return before && JSON.stringify(t.dependsOn) === JSON.stringify(before.dependsOn) && JSON.stringify(t.acceptanceCriteria) === JSON.stringify(before.acceptanceCriteria) && (t.id === 'NB1-07' || t.status === before.status);
}), 'Only NB1-07 advances; dependencies and decisions preserved');
check('implementation-status-and-no-game-version', task.workKind === 'IMPLEMENTATION' && ['VERIFYING', 'DONE'].includes(task.status) && plan.rulesetVersion === null, { status: task.status, rulesetVersion: plan.rulesetVersion });
const audit = json(directory + 'provenance-audit.json'), sync = json(directory + 'provenance-check.json');
check('provenance-and-compatibility-audit', audit.passed, audit.checks.filter(c => !c.passed));
check('current-source-and-owned-copies', sync.passed && sync.sourceFiles === 229 && sync.expectedCopies === 118, sync);
for (const [filename, expected] of [['provenance-tests.txt', 13], ['engine-selected-tests.txt', 19], ['runtime-selected-tests.txt', 24], ['mcp-contract-tests.txt', 29]]) {
  const text = read(directory + filename).toString(), n = key => Number(new RegExp('^# ' + key + ' (\\d+)$', 'm').exec(text)?.[1] ?? -1);
  check('tests:' + filename, n('tests') === expected && n('pass') === expected && n('fail') === 0 && n('skipped') === 0, { tests: n('tests'), passed: n('pass'), failed: n('fail') });
}
const repro = json(directory + 'reproducible-artifacts.json'), stale = [];
for (const [p, h] of Object.entries(repro.artifacts)) if (!p.startsWith('packages/') || p.includes('..') || !p.includes('/dist/') || !existsSync(resolve(root, p)) || hash(read(p)) !== h) stale.push(p);
check('two-builds-and-current-1060-artifacts', repro.passed && repro.artifactCount === 1060 && Object.keys(repro.artifacts).length === 1060 && !stale.length && repro.lockSha256 === hash(read('package-lock.json')), { count: repro.artifactCount, stale, inputDigest: repro.inputDigest });
const commands = json(directory + 'commands.json');
check('selected-commands-passed', commands.results.length >= 7 && commands.results.every(r => r.exitCode === 0 && existsSync(resolve(root, r.output))), commands.results);
const changed = [...new Set([...git(['diff', '--name-only', baseline.baseHead]).trim().split('\n'), ...git(['ls-files', '--others', '--exclude-standard']).trim().split('\n')].filter(Boolean))].sort();
const outside = changed.filter(p => !task.changeScope.some(s => s.endsWith('/') ? p.startsWith(s) : p === s));
check('declared-change-scope', !outside.length, outside);
const links = [];
for (const p of changed.filter(p => p.endsWith('.md'))) for (const m of read(p).toString().matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
  const target = m[1].split('#')[0]; if (target && !/^[a-z]+:/i.test(target) && !existsSync(resolve(dirname(resolve(root, p)), decodeURIComponent(target)))) links.push({ p, target });
}
check('local-markdown-links', !links.length, links);
const registry = read('packages/cardinal-engine/src/text/NarrativeGovernance.ts').toString();
const terms = Function('return (' + registry.match(/export const FORBIDDEN_TERMS = (\[[\s\S]*?\]) as const;/)[1] + ')')();
const tracked = new Set(git(['ls-tree', '-r', '--name-only', baseline.baseHead]).trim().split('\n')), violations = [];
for (const p of changed.filter(p => /\.(md|json|mjs|ts|txt)$/.test(p))) {
  const content = tracked.has(p) ? git(['diff', '--unified=0', baseline.baseHead, '--', p]).split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1)).join('\n') : read(p).toString();
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\ufe0f/u.test(content) || terms.some(t => content.normalize('NFKC').toLowerCase().includes(t))) violations.push(p);
}
check('new-source-docs-and-logs-governance', !violations.length, violations);
const whitespace = spawnSync('git', ['diff', '--check', baseline.baseHead], { cwd: root, encoding: 'utf8' });
check('diff-whitespace', whitespace.status === 0, whitespace.stdout + whitespace.stderr);
const excluded = new Set(['verification.json', 'verifying-verification.json', 'plan-validation.json', 'verifying-plan-validation.json'].map(f => directory + f));
const result = { scope: 'NB1_07_PROVENANCE_REPRODUCIBILITY_AND_BOUNDED_LEGACY_REPLAY', taskId: task.id, baseHead: baseline.baseHead, currentHead: git(['rev-parse', 'HEAD']).trim(), node: process.version,
  passed: checks.every(c => c.passed), checks, inputSha256: Object.fromEntries(changed.filter(p => !excluded.has(p)).map(p => [p, hash(read(p))])), rulesetVersion: plan.rulesetVersion,
  notExecuted: ['New game runtime, 1000 new-mode battles, full playable chapter packs', 'Cross-OS/device identity, unknown historical variants, natural play and publication'] };
console.log(JSON.stringify(result, null, 2)); if (!result.passed) process.exitCode = 1;
