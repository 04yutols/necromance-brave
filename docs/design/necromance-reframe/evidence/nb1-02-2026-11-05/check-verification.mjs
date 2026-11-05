import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { NecromanceFoundation as F, NecromanceRules as R, canonicalJson } from '../../../../../packages/cardinal-engine/dist/index.js';
import { callCardinalTool } from '../../../../../packages/cardinal-mcp/dist/index.js';
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const dir = 'docs/design/necromance-reframe/evidence/nb1-02-2026-11-05/';
const read = path => readFileSync(resolve(root, path));
const json = path => JSON.parse(read(path));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 }).toString();
const checks = [];
const check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const planPath = 'docs/design/necromance-reframe/agent-tasks.json';
const plan = json(planPath), task = plan.tasks.find(t => t.id === 'NB1-02');
const preserved = json(dir + 'preserved-inputs.json');
const damaged = Object.entries(preserved.sha256).filter(([path, hash]) => !existsSync(resolve(root, path)) || sha(read(path)) !== hash).map(([path]) => path);
check('protected-baseline-files', damaged.length === 0, { count: Object.keys(preserved.sha256).length, damaged });
const oldPlan = JSON.parse(git(['show', preserved.baseHead + ':' + planPath]));
check('plan-decisions-and-dependencies', same(plan.decisions, oldPlan.decisions) && plan.tasks.length === oldPlan.tasks.length && plan.tasks.every(t => {
  const old = oldPlan.tasks.find(o => o.id === t.id); return old && same(t.dependsOn, old.dependsOn) && same(t.acceptanceCriteria, old.acceptanceCriteria) && (t.id === task.id || same(t, old));
}), 'No task graph, acceptance criteria or NB0 decisions changed');
check('foundation-is-not-game-ruleset', R.version === '1.0.0' && plan.rulesetVersion === null && ['VERIFYING', 'DONE'].includes(task.status), { foundationVersion: R.version, rulesetVersion: plan.rulesetVersion, status: task.status });
const baseline = json(dir + 'legacy-baseline.json'), audit = json(dir + 'calculation-audit.json');
check('legacy-generator-and-digest-preserved', same(audit.legacy, { masterDataDigest: baseline.masterDataDigest, ecosystems: baseline.ecosystems, crossover: baseline.crossover }), audit.legacy);
check('foundation-200-calculation-cases', audit.passed && audit.calculationCases === 200 && R.validate().passed, { calculationCases: audit.calculationCases, rules: R.validate() });
const commands = json(dir + 'final-command-results.json');
check('final-build-and-test-commands', commands.results.length === 7 && commands.results.every(r => r.exitCode === 0), commands.results);
const tap = path => {
  const text = read(dir + path).toString();
  const number = label => Number(new RegExp(`^# ${label} (\\d+)$`, 'm').exec(text)?.[1] ?? -1);
  return { tests: number('tests'), pass: number('pass'), fail: number('fail') };
};
const engine = tap('engine-tests-final.log'), mcp = tap('mcp-tests-final.log'), sse = tap('mcp-sse-final.log'), behavior = tap('legacy-behavior-final.log');
check('engine-and-targeted-mcp-results', engine.tests === 194 && engine.pass === 194 && engine.fail === 0 && mcp.tests === 16 && mcp.pass === 16 && mcp.fail === 0 && sse.tests === 1 && sse.pass === 1 && behavior.tests === 2 && behavior.pass === 2, { engine, mcp, sse, behavior });
const example = json(dir + 'example-foundation.json');
const validated = await callCardinalTool('cardinal_validate_necromance_foundation', { package: example });
check('concrete-max-owned-package', example.individuals.length === 12 && example.actors.length === 4 && validated.valid && same(example, F.generate(json(dir + 'example-input.json'))), { digest: example.digest, bytes: Buffer.byteLength(JSON.stringify({ package: example })) });
const changed = [...new Set([...git(['diff', '--name-only', preserved.baseHead]).trim().split('\n'), ...git(['ls-files', '--others', '--exclude-standard']).trim().split('\n')].filter(Boolean))].sort();
check('task-change-scope', changed.every(path => task.changeScope.some(scope => scope.endsWith('/') ? path.startsWith(scope) : path === scope)), changed);
const badLinks = [];
for (const path of changed.filter(p => p.endsWith('.md'))) for (const match of read(path).toString().matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
  const target = match[1].split('#')[0];
  if (!target || /^[a-z]+:/i.test(target)) continue;
  const absolute = resolve(dirname(resolve(root, path)), decodeURIComponent(target));
  if (relative(root, absolute).startsWith('..') || !existsSync(absolute)) badLinks.push({ path, target });
}
check('markdown-links', badLinks.length === 0, badLinks);
const governance = read('packages/cardinal-engine/src/text/NarrativeGovernance.ts').toString();
const terms = Function('return (' + governance.match(/export const FORBIDDEN_TERMS = (\[[\s\S]*?\]) as const;/)[1] + ')')();
const tracked = new Set(git(['ls-tree', '-r', '--name-only', preserved.baseHead]).trim().split('\n'));
const violations = [];
for (const path of changed.filter(p => /\.(md|ts|mjs|json)$/.test(p))) {
  const content = tracked.has(path) ? git(['diff', '--unified=0', preserved.baseHead, '--', path]).split('\n').filter(line => line.startsWith('+') && !line.startsWith('+++')).map(line => line.slice(1)).join('\n') : read(path).toString();
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\ufe0f/u.test(content) || terms.some(t => content.normalize('NFKC').toLowerCase().includes(t))) violations.push(path);
}
check('new-content-governance', violations.length === 0, violations);
const diff = spawnSync('git', ['diff', '--check', preserved.baseHead], { cwd: root, encoding: 'utf8' });
check('diff-whitespace', diff.status === 0, diff.stdout + diff.stderr);
const inputs = [...new Set([...changed.filter(p => !p.startsWith(dir)), ...['check-verification.mjs', 'review.md', 'preserved-inputs.json', 'legacy-baseline.json', 'example-input.json', 'example-foundation.json', 'final-command-results.json', 'engine-tests-final.log', 'mcp-tests-final.log', 'mcp-sse-final.log', 'legacy-behavior-final.log', 'calculation-audit.json'].map(p => dir + p)])].sort();
const result = { scope: 'NB1_02_FOUNDATION_IMPLEMENTATION_AND_LEGACY_REGRESSION_ONLY', baseHead: preserved.baseHead, currentHead: git(['rev-parse', 'HEAD']).trim(), node: process.version,
  foundationVersion: R.version, rulesetVersion: plan.rulesetVersion, passed: checks.every(c => c.passed), checks,
  inputSha256: Object.fromEntries(inputs.map(path => [path, sha(read(path))])),
  outputExcludedFromInputHashes: ['verification.json', 'verifying-verification.json', 'plan-validation.json'],
  notCompleted: ['Interrupted legacy 400000 battle command', ...audit.notExecuted] };
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
