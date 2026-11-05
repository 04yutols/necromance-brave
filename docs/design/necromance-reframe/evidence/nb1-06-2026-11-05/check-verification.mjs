import { existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read, json, hash } from '../../../../../scripts/lib/necromance-design-evidence.mjs';
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const directory = 'docs/design/necromance-reframe/evidence/nb1-06-2026-11-05/';
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 }).toString();
const baseline = json(directory + 'preserved-inputs.json');
const planPath = 'docs/design/necromance-reframe/agent-tasks.json', plan = json(planPath);
const task = plan.tasks.find(t => t.id === 'NB1-06');
const old = JSON.parse(git(['show', baseline.baseHead + ':' + planPath]));
const checks = [], check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
const damaged = Object.entries(baseline.sha256).filter(([p, h]) => !existsSync(resolve(root, p)) || hash(read(p)) !== h).map(([p]) => p);
check('protected-inputs-preserved', !damaged.length, { files: Object.keys(baseline.sha256).length, damaged });
check('plan-graph-decisions-and-other-statuses-preserved', JSON.stringify(plan.decisions) === JSON.stringify(old.decisions) && plan.tasks.length === old.tasks.length && plan.tasks.every(t => {
  const before = old.tasks.find(o => o.id === t.id);
  return before && JSON.stringify(t.dependsOn) === JSON.stringify(before.dependsOn) && JSON.stringify(t.acceptanceCriteria) === JSON.stringify(before.acceptanceCriteria) && (t.id === 'NB1-06' || t.status === before.status);
}), 'Only NB1-06 status advances; task graph and adopted decisions unchanged');
check('implementation-status-with-no-game-version', task.workKind === 'IMPLEMENTATION' && ['VERIFYING', 'DONE'].includes(task.status) && plan.rulesetVersion === null, { status: task.status, rulesetVersion: plan.rulesetVersion });
for (const file of ['authoring-audit.json', 'base-api-audit.json', 'previous-ledger-audit.json', 'previous-save-contract-audit.json']) {
  const result = json(directory + file); check('audit:' + file, result.passed, result.checks.filter(c => !c.passed));
}
const b0 = json(directory + 'b0-mcp-parity.json');
check('b0-mcp-parity', b0.passed && b0.location.depth === null && b0.location.encounterComparison === null, b0.location);
const commands = json(directory + 'commands.json');
check('final-selected-commands-passed', commands.results.length >= 7 && commands.results.every(r => r.exitCode === 0 && existsSync(resolve(root, r.output))), commands.results);
const tests = read(directory + 'mcp-contract-tests.txt').toString();
const count = key => Number(new RegExp('^# ' + key + ' (\\d+)$', 'm').exec(tests)?.[1] ?? -1);
check('contract-tests-29-with-no-failure-or-skip', count('tests') === 29 && count('pass') === 29 && count('fail') === 0 && count('skipped') === 0, { tests: count('tests'), passed: count('pass'), failed: count('fail'), skipped: count('skipped') });
const engineTests = read(directory + 'engine-tests.txt').toString();
const engineCount = key => Number(new RegExp('^# ' + key + ' (\\d+)$', 'm').exec(engineTests)?.[1] ?? -1);
check('engine-tests-203', engineCount('tests') === 203 && engineCount('pass') === 203 && engineCount('fail') === 0, { tests: engineCount('tests'), passed: engineCount('pass'), failed: engineCount('fail') });
const legacyManifestPath = 'docs/specs/necromance_mcp_manifest.json';
const previousManifestBytes = Buffer.from(git(['show', baseline.baseHead + ':' + legacyManifestPath]));
const previousManifest = JSON.parse(previousManifestBytes), currentManifest = json(legacyManifestPath);
check('base-api-schema-and-capabilities-preserved', hash(previousManifestBytes) === baseline.additionalExplicitEdits[legacyManifestPath].baseSha256 && ['tools', 'capabilities', 'resources', 'foundationTools', 'apiVersion'].every(k => JSON.stringify(previousManifest[k]) === JSON.stringify(currentManifest[k])) && currentManifest.unsupportedOperations.cardinal_bake_necromance_package === 'NB3-03', 'Only authoring discovery and the remaining game-package task changed in the base manifest');
const changed = [...new Set([...git(['diff', '--name-only', baseline.baseHead]).trim().split('\n'), ...git(['ls-files', '--others', '--exclude-standard']).trim().split('\n')].filter(Boolean))].sort();
const outside = changed.filter(p => !task.changeScope.some(s => s.endsWith('/') ? p.startsWith(s) : p === s));
check('declared-change-scope', !outside.length, outside);
const links = [];
for (const p of changed.filter(p => p.endsWith('.md'))) for (const match of read(p).toString().matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
  const target = match[1].split('#')[0];
  if (target && !/^[a-z]+:/i.test(target) && !existsSync(resolve(dirname(resolve(root, p)), decodeURIComponent(target)))) links.push({ path: p, target });
}
check('local-markdown-links', !links.length, links);
const governance = read('packages/cardinal-engine/src/text/NarrativeGovernance.ts').toString();
const terms = Function('return (' + governance.match(/export const FORBIDDEN_TERMS = (\[[\s\S]*?\]) as const;/)[1] + ')')();
const tracked = new Set(git(['ls-tree', '-r', '--name-only', baseline.baseHead]).trim().split('\n'));
const violations = [];
for (const p of changed.filter(p => /\.(md|json|mjs|ts|txt)$/.test(p))) {
  const content = tracked.has(p) ? git(['diff', '--unified=0', baseline.baseHead, '--', p]).split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1)).join('\n') : read(p).toString();
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\ufe0f/u.test(content) || terms.some(t => content.normalize('NFKC').toLowerCase().includes(t))) violations.push(p);
}
check('new-source-docs-data-and-logs-governance', !violations.length, violations);
const whitespace = spawnSync('git', ['diff', '--check', baseline.baseHead], { cwd: root, encoding: 'utf8' });
check('diff-whitespace', whitespace.status === 0, whitespace.stdout + whitespace.stderr);
const evidenceOutputs = new Set(['verification.json', 'verifying-verification.json', 'plan-validation.json', 'verifying-plan-validation.json'].map(f => directory + f));
const inputs = changed.filter(p => !evidenceOutputs.has(p));
const output = { scope: 'NB1_06_AUTHORING_AND_LEGACY_PRESERVATION_ONLY', taskId: task.id, baseHead: baseline.baseHead,
  currentHead: git(['rev-parse', 'HEAD']).trim(), node: process.version, rulesetVersion: plan.rulesetVersion,
  passed: checks.every(c => c.passed), checks, inputSha256: Object.fromEntries(inputs.map(p => [p, hash(read(p))])),
  notExecuted: ['New combat/form/acquisition/save/world runtime', 'Playable full-chapter story packs and old 84-skill presentation', 'UI/natural progression/devices/publication'] };
console.log(JSON.stringify(output, null, 2)); if (!output.passed) process.exitCode = 1;
