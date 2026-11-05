import { readFileSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Read-only, task-specific document and preservation checks; no game execution.
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const evidence = 'docs/design/necromance-reframe/evidence/nb1-01-2026-11-05/';
const authority = 'docs/specs/necromance_rules_authority_spec.md';
const inventoryPath = 'docs/specs/necromance_legacy_contract_inventory.md';
const planPath = 'docs/design/necromance-reframe/agent-tasks.json';
const read = path => readFileSync(resolve(root, path));
const json = path => JSON.parse(read(path));
const hash = data => createHash('sha256').update(data).digest('hex');
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 100 * 1024 * 1024 });
const baseline = json(evidence + 'preserved-inputs.json');
const checks = [];
const check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plan = json(planPath);
const oldPlan = JSON.parse(git(['show', baseline.baseHead + ':' + planPath]));
const task = plan.tasks.find(t => t.id === 'NB1-01');
const sourceManifestPath = 'docs/design/necromance-reframe/sources/manifest.json';
const sources = json(sourceManifestPath);
check('four-source-sha256', sources.files.length === 4 && sources.files.every(f => hash(read('docs/design/necromance-reframe/sources/' + f.savedAs)) === f.sha256), sources.files.map(f => f.savedAs));
const damaged = Object.entries(baseline.sha256).filter(([p, sha]) => !existsSync(resolve(root, p)) || hash(read(p)) !== sha).map(([p]) => p);
check('baseline-files-preserved', damaged.length === 0, { fileCount: Object.keys(baseline.sha256).length, changed: damaged });
const edits = baseline.declaredDocumentEdits;
check('only-document-edits-exempted', edits.every(p => p === 'AGENTS.md' || p.endsWith('.md') && (p.startsWith('.agents/skills/') || p.startsWith('docs/specs/') || p.startsWith('docs/design/')) || p === planPath), edits);
const files = git(['ls-tree', '-r', '--name-only', baseline.baseHead]).toString().trim().split('\n');
check('baseline-coverage', files.every(p => p in baseline.sha256 || edits.includes(p)) && files.length === Object.keys(baseline.sha256).length + edits.length, files.length);
check('plan-graph-and-decisions-preserved', same(plan.decisions, oldPlan.decisions) && plan.tasks.length === oldPlan.tasks.length && plan.tasks.every(t => {
  const old = oldPlan.tasks.find(o => o.id === t.id);
  return old && same(t.dependsOn, old.dependsOn) && same(t.acceptanceCriteria, old.acceptanceCriteria) && (t.id === task.id || same({ ...t, readFirst: old.readFirst }, old));
}), 'Task IDs, dependencies, acceptance criteria and NB0 decisions unchanged');
check('design-only-version-and-state', plan.rulesetVersion === null && task.workKind === 'DESIGN' && ['IN_PROGRESS', 'VERIFYING', 'DONE'].includes(task.status), { rulesetVersion: plan.rulesetVersion, taskStatus: task.status });
const inventory = json(evidence + 'legacy-inventory.json');
const expectedInventory = files.filter(p => p.startsWith('docs/specs/') || p.startsWith('.agents/skills/')).sort();
check('complete-legacy-inventory', same(inventory.files.map(f => f.path).sort(), expectedInventory) && inventory.files.every(f => hash(git(['show', baseline.baseHead + ':' + f.path])) === f.baselineSha256), inventory.files.length);
const noticeFailures = [];
for (const p of edits.filter(p => p.startsWith('docs/specs/') || p.includes('/references/'))) {
  const current = read(p).toString();
  const stripped = current.replace(/\n> (?:NB1-01適用区分:|適用区分:)[^\n]*\n/, '');
  if (stripped !== git(['show', baseline.baseHead + ':' + p]).toString()) noticeFailures.push(p);
}
check('legacy-bodies-preserved-under-notices', noticeFailures.length === 0, noticeFailures);
const changed = [...new Set([...git(['diff', '--name-only', baseline.baseHead]).toString().trim().split('\n'), ...git(['ls-files', '--others', '--exclude-standard']).toString().trim().split('\n')].filter(Boolean))].sort();
const outOfScope = changed.filter(p => !task.changeScope.some(scope => scope.endsWith('/') ? p.startsWith(scope) : p === scope));
check('task-change-scope', outOfScope.length === 0, outOfScope);
const invalidLinks = [];
for (const p of changed.filter(p => p.endsWith('.md'))) {
  const text = read(p).toString();
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].split('#')[0];
    if (!target || /^[a-z]+:/i.test(target)) continue;
    const absolute = resolve(dirname(resolve(root, p)), decodeURIComponent(target));
    if (relative(root, absolute).startsWith('..') || !existsSync(absolute)) invalidLinks.push({ path: p, target });
  }
}
check('local-markdown-links', invalidLinks.length === 0, invalidLinks);
// Reuse the exact vocabulary registry and emoji policy without building old masters.
const governance = read('packages/cardinal-engine/src/text/NarrativeGovernance.ts').toString();
const termsSource = governance.match(/export const FORBIDDEN_TERMS = (\[[\s\S]*?\]) as const;/)[1];
const terms = Function('return (' + termsSource + ')')();
const violations = [];
for (const p of changed.filter(p => /\.(md|json|mjs)$/.test(p))) {
  // Existing vocabulary in preserved legacy bodies is historical input.
  const text = files.includes(p)
    ? git(['diff', '--unified=0', baseline.baseHead, '--', p]).toString().split('\n')
      .filter(line => line.startsWith('+') && !line.startsWith('+++')).map(line => line.slice(1)).join('\n')
    : read(p).toString();
  const normalized = text.normalize('NFKC').toLowerCase();
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3|\ufe0f/u.test(text)) violations.push({ path: p, kind: 'EMOJI' });
  if (terms.some(term => normalized.includes(term))) violations.push({ path: p, kind: 'FORBIDDEN_TERM' });
}
check('changed-document-governance', violations.length === 0, violations);
const skillText = read('.agents/skills/cardinal-story-weaver/SKILL.md').toString();
const variableSource = governance.match(/export const TEXT_VARIABLES = (\[[^\n]*\]) as const;/)[1];
const variables = Function('return (' + variableSource + ')')();
const listed = [...skillText.match(/^`player_name`.*$/m)[0].matchAll(/`([a-z][a-z_]+)`/g)].map(m => m[1]);
check('story-skill-variable-registry', same(listed, variables) && variables.length === 16, variables);
const ruleIds = [...read(authority).toString().matchAll(/\*\*([A-Z]+-\d{2})\*\*:/g)].map(m => m[1]);
check('authority-identifiers-unique', ruleIds.length > 0 && new Set(ruleIds).size === ruleIds.length, ruleIds);
const skillResults = [];
for (const name of ['cardinal-floor-architect', 'cardinal-combat-balancer', 'cardinal-story-weaver']) {
  const python = '/Users/yuto/miniforge3/bin/python3';
  const result = spawnSync(python, ['/Users/yuto/.codex/skills/.system/skill-creator/scripts/quick_validate.py', resolve(root, '.agents/skills/' + name)], { encoding: 'utf8' });
  skillResults.push({ name, passed: result.status === 0, output: (result.stdout ?? '') + (result.stderr ?? '') });
}
check('skill-frontmatter-validation', skillResults.every(r => r.passed), skillResults);
const diff = spawnSync('git', ['diff', '--check'], { cwd: root, encoding: 'utf8' });
check('git-diff-check', diff.status === 0, (diff.stdout ?? '') + (diff.stderr ?? ''));
const inputs = [...new Set([...changed.filter(p => !p.startsWith(evidence)), ...inventory.files.map(f => f.path), ...['check-authority.mjs', 'preserved-inputs.json', 'legacy-inventory.json', 'review.md'].map(f => evidence + f), sourceManifestPath, 'docs/design/necromance-reframe/validate-agent-plan.mjs'])].sort();
const result = {
  scope: 'DOCUMENT_AUTHORITY_GOVERNANCE_AND_PRESERVATION_ONLY',
  baseHead: baseline.baseHead,
  currentHead: git(['rev-parse', 'HEAD']).toString().trim(),
  node: process.version,
  documentContractVersion: 'NB-RULES-DESIGN-1.0.0',
  rulesetVersion: plan.rulesetVersion,
  passed: checks.every(c => c.passed), checks,
  inputSha256: Object.fromEntries(inputs.map(p => [p, hash(read(p))])),
  outputExcludedFromInputHashes: 'All JSON check outputs in this evidence directory',
  notExecuted: ['New Rules/MCP/build/save implementation', 'Headless 1000 trials', 'New narrative validation and bake', 'CPU expedition and natural progression', 'UI/device/human evaluation']
};
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
