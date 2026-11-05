import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
export const read = p => readFileSync(resolve(root, p));
export const json = p => JSON.parse(read(p));
export const hash = data => createHash('sha256').update(data).digest('hex');
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 }).toString();
export function verifyDesignStage({ taskId, directory, auditFiles, requiredInputFiles = [], expectedTests }) {
  const baseline = json(directory + 'preserved-inputs.json');
  const planPath = 'docs/design/necromance-reframe/agent-tasks.json';
  const plan = json(planPath), task = plan.tasks.find(t => t.id === taskId);
  const checks = [], check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
  const damaged = Object.entries(baseline.sha256).filter(([p, expected]) => !existsSync(resolve(root, p)) || hash(read(p)) !== expected).map(([p]) => p);
  check('baseline-files-preserved', !damaged.length, { count: Object.keys(baseline.sha256).length, damaged });
  const oldPlan = JSON.parse(git(['show', baseline.baseHead + ':' + planPath]));
  check('plan-graph-decisions-and-other-statuses', JSON.stringify(plan.decisions) === JSON.stringify(oldPlan.decisions) && plan.tasks.length === oldPlan.tasks.length && plan.tasks.every(t => {
    const old = oldPlan.tasks.find(o => o.id === t.id);
    return old && JSON.stringify(t.dependsOn) === JSON.stringify(old.dependsOn) && JSON.stringify(t.acceptanceCriteria) === JSON.stringify(old.acceptanceCriteria) && (t.id === taskId || t.status === old.status);
  }), 'Existing decisions, task IDs, dependencies, criteria and unrelated statuses preserved');
  check('design-status-and-game-version', task.workKind === 'DESIGN' && ['VERIFYING', 'DONE'].includes(task.status) && plan.rulesetVersion === null, { status: task.status, rulesetVersion: plan.rulesetVersion });
  for (const path of auditFiles) { const audit = json(path); check('audit:' + path, audit.passed, audit.checks?.filter(c => !c.passed) ?? []); }
  const commands = json(directory + 'commands.json');
  check('selected-commands-passed', commands.results.length > 0 && commands.results.every(r => r.exitCode === 0), commands.results);
  if (expectedTests) for (const [file, count] of Object.entries(expectedTests)) {
    const text = read(directory + file).toString();
    const value = key => Number(new RegExp('^# ' + key + ' (\\d+)$', 'm').exec(text)?.[1] ?? -1);
    check('tests:' + file, value('tests') === count && value('pass') === count && value('fail') === 0, { tests: value('tests'), passed: value('pass'), failed: value('fail') });
  }
  const changed = [...new Set([...git(['diff', '--name-only', baseline.baseHead]).trim().split('\n'), ...git(['ls-files', '--others', '--exclude-standard']).trim().split('\n')].filter(Boolean))].sort();
  const outOfScope = changed.filter(path => !task.changeScope.some(s => s.endsWith('/') ? path.startsWith(s) : path === s));
  check('change-scope', !outOfScope.length, outOfScope);
  const badLinks = [];
  for (const path of changed.filter(p => p.endsWith('.md'))) for (const m of read(path).toString().matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = m[1].split('#')[0]; if (!target || /^[a-z]+:/i.test(target)) continue;
    const absolute = resolve(dirname(resolve(root, path)), decodeURIComponent(target));
    if (relative(root, absolute).startsWith('..') || !existsSync(absolute)) badLinks.push({ path, target });
  }
  check('local-markdown-links', !badLinks.length, badLinks);
  const source = read('packages/cardinal-engine/src/text/NarrativeGovernance.ts').toString();
  const terms = Function('return (' + source.match(/export const FORBIDDEN_TERMS = (\[[\s\S]*?\]) as const;/)[1] + ')')();
  const tracked = new Set(git(['ls-tree', '-r', '--name-only', baseline.baseHead]).trim().split('\n'));
  const violations = [];
  for (const path of changed.filter(p => /\.(md|json|mjs|ts)$/.test(p))) {
    const content = tracked.has(path) ? git(['diff', '--unified=0', baseline.baseHead, '--', path]).split('\n').filter(s => s.startsWith('+') && !s.startsWith('+++')).map(s => s.slice(1)).join('\n') : read(path).toString();
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\ufe0f/u.test(content) || terms.some(t => content.normalize('NFKC').toLowerCase().includes(t))) violations.push(path);
  }
  check('new-content-governance', !violations.length, violations);
  const diff = spawnSync('git', ['diff', '--check', baseline.baseHead], { cwd: root, encoding: 'utf8' });
  check('diff-whitespace', diff.status === 0, diff.stdout + diff.stderr);
  const inputs = [...new Set([...changed.filter(p => !p.startsWith(directory)), directory + 'preserved-inputs.json', directory + 'commands.json', directory + 'review.md', ...auditFiles, ...requiredInputFiles, ...commands.results.map(r => r.output)])].sort();
  return { scope: 'DESIGN_CONTRACT_AND_LEGACY_PRESERVATION_ONLY', taskId, baseHead: baseline.baseHead, currentHead: git(['rev-parse', 'HEAD']).trim(), node: process.version,
    rulesetVersion: plan.rulesetVersion, passed: checks.every(c => c.passed), checks,
    inputSha256: Object.fromEntries(inputs.map(path => [path, hash(read(path))])), outputExcludedFromInputHashes: ['verification.json', 'verifying-verification.json', 'plan-validation.json'] };
}
