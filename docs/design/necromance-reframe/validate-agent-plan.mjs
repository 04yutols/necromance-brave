import { readFile, access, readdir } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

// This checks the development plan, never game rules, saves, or generated masters.
const root = fileURLToPath(new URL('../../../', import.meta.url));
const planPath = 'docs/design/necromance-reframe/agent-tasks.json';
const errors = [];
const validPath = async (path, label) => {
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.includes('://')) {
    errors.push(`${label}: repository-relative path required`);
    return;
  }
  const target = resolve(root, path);
  if (relative(root, target).startsWith(`..${sep}`) || target === resolve(root, '..')) {
    errors.push(`${label}: path leaves repository`);
    return;
  }
  try { await access(target); } catch { errors.push(`${label}: missing ${path}`); }
};
const list = (value, label, nonempty = false) => {
  if (!Array.isArray(value) || nonempty && value.length === 0 ||
      Array.isArray(value) && value.some(v => typeof v !== 'string' || !v)) {
    errors.push(`${label}: ${nonempty ? 'nonempty ' : ''}string array required`);
    return [];
  }
  if (new Set(value).size !== value.length) errors.push(`${label}: duplicate values`);
  return value;
};
const graphCheck = (items, dependencies, label) => {
  const visited = new Set(), active = new Set();
  const walk = (key, chain = []) => {
    if (active.has(key)) { errors.push(`${label}: cycle ${[...chain, key].join(' -> ')}`); return; }
    if (visited.has(key)) return;
    active.add(key);
    for (const dep of dependencies(items.get(key))) {
      if (!items.has(dep)) errors.push(`${label}: ${key} references unknown ${dep}`);
      else walk(dep, [...chain, key]);
    }
    active.delete(key);
    visited.add(key);
  };
  for (const key of items.keys()) walk(key);
};

const plan = JSON.parse(await readFile(resolve(root, planPath), 'utf8'));
if (plan.planSchemaVersion !== '1.0.0') errors.push('Unsupported development-plan schema');
if (plan.scope !== 'DEVELOPMENT_PLAN_NOT_GAME_RULESET') errors.push('Wrong plan scope');
if (typeof plan.planRevision !== 'string' || !plan.planRevision) errors.push('Missing plan revision');
const statuses = ['NOT_STARTED', 'IN_PROGRESS', 'VERIFYING', 'DONE'];
const decisionStatuses = ['CONFIRMED', 'PLANNING_BASELINE', 'OPEN', 'ADOPTED'];
if (JSON.stringify(plan.statusVocabulary) !== JSON.stringify(statuses)) errors.push('Status vocabulary differs');
if (JSON.stringify(plan.decisionVocabulary) !== JSON.stringify(decisionStatuses)) errors.push('Decision vocabulary differs');
await validPath(plan.roadmap, 'roadmap');
await validPath(plan.executionDesign, 'executionDesign');
if (!Array.isArray(plan.tasks) || !Array.isArray(plan.decisions) ||
    !plan.commandCatalog || !plan.verificationProfiles) throw new Error('Incomplete plan structure');
const tasks = new Map(), decisions = new Map();
for (const task of plan.tasks) {
  if (!/^NB[0-7]-\d{2}$/.test(task.id)) errors.push(`Invalid task ID ${task.id}`);
  if (tasks.has(task.id)) errors.push(`Duplicate task ID ${task.id}`);
  tasks.set(task.id, task);
}
for (const decision of plan.decisions) {
  if (!/^D-[A-Z]+$/.test(decision.id)) errors.push(`Invalid decision ID ${decision.id}`);
  if (decisions.has(decision.id)) errors.push(`Duplicate decision ID ${decision.id}`);
  decisions.set(decision.id, decision);
  if (!decisionStatuses.includes(decision.status)) errors.push(`${decision.id}: invalid status`);
  if (typeof decision.statement !== 'string' || !decision.statement) errors.push(`${decision.id}: missing statement`);
  await validPath(decision.source, `${decision.id}.source`);
  for (const id of list(decision.resolvedBy, `${decision.id}.resolvedBy`)) {
    if (!tasks.has(id)) errors.push(`${decision.id}: unknown resolver ${id}`);
  }
  for (const path of list(decision.resolutionEvidence, `${decision.id}.resolutionEvidence`)) {
    await validPath(path, `${decision.id}.resolutionEvidence`);
  }
  if (decision.status === 'ADOPTED' && !decision.resolutionEvidence?.length) {
    errors.push(`${decision.id}: adopted decision needs evidence`);
  }
}
const roadmapText = await readFile(resolve(root, plan.roadmap), 'utf8');
const roadmap = new Map();
for (const match of roadmapText.matchAll(/^\| (NB\d-\d{2}) \| ([^|]+) \| ([^|]+) \|$/gm)) {
  if (roadmap.has(match[1])) errors.push(`Duplicate roadmap task ${match[1]}`);
  roadmap.set(match[1], { title: match[2].trim(), acceptance: match[3].trim() });
}
for (const task of tasks.values()) {
  if (task.stage !== task.id.split('-')[0]) errors.push(`${task.id}: stage mismatch`);
  if (!statuses.includes(task.status)) errors.push(`${task.id}: invalid status`);
  if (!['DESIGN', 'IMPLEMENTATION'].includes(task.workKind)) errors.push(`${task.id}: invalid work kind`);
  const row = roadmap.get(task.id);
  if (!row || row.title !== task.title || JSON.stringify(task.acceptanceCriteria) !== JSON.stringify([row.acceptance])) {
    errors.push(`${task.id}: title/acceptance differs from roadmap`);
  }
  for (const key of ['dependsOn', 'decisionInputs', 'decisionsToResolve', 'readFirst', 'entryPoints',
    'changeScope', 'deliverables', 'verificationProfiles', 'acceptanceCriteria', 'evidence']) {
    const nonempty = ['readFirst', 'entryPoints', 'changeScope', 'deliverables', 'verificationProfiles', 'acceptanceCriteria'].includes(key);
    list(task[key], `${task.id}.${key}`, nonempty);
  }
  for (const key of ['readFirst', 'entryPoints', 'evidence']) {
    for (const path of task[key] ?? []) await validPath(path, `${task.id}.${key}`);
  }
  for (const path of task.changeScope ?? []) {
    // New output directories may be planned, but scope must stay inside the repository.
    if (typeof path !== 'string' || !path || path.startsWith('/') || path.includes('://') ||
        relative(root, resolve(root, path)).split(sep).includes('..')) errors.push(`${task.id}: invalid change scope ${path}`);
  }
  for (const id of [...(task.decisionInputs ?? []), ...(task.decisionsToResolve ?? [])]) {
    if (!decisions.has(id)) errors.push(`${task.id}: unknown decision ${id}`);
  }
  for (const id of task.decisionsToResolve ?? []) {
    if (!decisions.get(id)?.resolvedBy.includes(task.id)) errors.push(`${task.id}: resolver mismatch for ${id}`);
  }
  for (const id of task.verificationProfiles ?? []) {
    if (!plan.verificationProfiles[id]) errors.push(`${task.id}: unknown verification profile ${id}`);
  }
  if (task.status !== 'NOT_STARTED') {
    for (const dep of task.dependsOn ?? []) {
      if (tasks.get(dep)?.status !== 'DONE') errors.push(`${task.id}: dependency ${dep} is not done`);
    }
    for (const id of task.decisionInputs ?? []) {
      if (decisions.get(id)?.status === 'OPEN') errors.push(`${task.id}: required decision ${id} remains open`);
    }
  }
  if (task.status === 'DONE') {
    if (!task.evidence?.length) errors.push(`${task.id}: done task needs evidence`);
    for (const id of task.decisionsToResolve ?? []) {
      if (decisions.get(id)?.status === 'OPEN') errors.push(`${task.id}: unresolved decision ${id}`);
    }
  }
}
for (const id of roadmap.keys()) if (!tasks.has(id)) errors.push(`Missing JSON task ${id}`);
graphCheck(tasks, task => Array.isArray(task.dependsOn) ? task.dependsOn : [], 'Task graph');
for (const decision of decisions.values()) for (const id of decision.resolvedBy) {
  if (!tasks.get(id)?.decisionsToResolve.includes(decision.id)) errors.push(`${decision.id}: resolver mapping differs`);
}

const packageScripts = new Map();
packageScripts.set('ROOT', JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8')).scripts ?? {});
for (const directory of await readdir(resolve(root, 'packages'), { withFileTypes: true })) {
  if (!directory.isDirectory()) continue;
  try {
    const pkg = JSON.parse(await readFile(resolve(root, 'packages', directory.name, 'package.json'), 'utf8'));
    packageScripts.set(pkg.name, pkg.scripts ?? {});
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
const commands = new Map(Object.entries(plan.commandCatalog));
for (const [id, command] of commands) {
  if (command.availability !== 'EXISTING') errors.push(`${id}: command must be existing; put future checks in plannedChecks`);
  list(command.prerequisites, `${id}.prerequisites`);
  if (command.kind === 'NODE_SCRIPT') {
    const match = /^node ([\w/.-]+)$/.exec(command.command);
    if (!match) errors.push(`${id}: unsupported node command`);
    else await validPath(match[1], id);
  } else if (command.kind === 'NPM_SCRIPT') {
    const match = /^npm run ([\w:.-]+)(?: -w (@[\w-]+\/[\w-]+))?(?: -- (.+))?$/.exec(command.command);
    if (!match || !packageScripts.get(match[2] ?? 'ROOT')?.[match[1]]) errors.push(`${id}: npm script does not exist`);
    if (match?.[3]) {
      if (match[2] !== '@necromance/ui-client') errors.push(`${id}: unsupported target arguments`);
      else await validPath(`packages/ui-client/${match[3]}`, `${id}.testTarget`);
    }
  } else errors.push(`${id}: unsupported command kind`);
}
graphCheck(commands, command => Array.isArray(command.prerequisites) ? command.prerequisites : [], 'Command graph');
for (const [id, profile] of Object.entries(plan.verificationProfiles)) {
  for (const command of list(profile.commands, `${id}.commands`, true)) {
    if (!commands.has(command)) errors.push(`${id}: unknown command ${command}`);
  }
  list(profile.plannedChecks, `${id}.plannedChecks`, true);
  if (typeof profile.requiresHumanOrDevice !== 'boolean') errors.push(`${id}: requiresHumanOrDevice must be boolean`);
}

const ready = plan.tasks.filter(task => task.status === 'NOT_STARTED' &&
  task.dependsOn.every(id => tasks.get(id)?.status === 'DONE') &&
  task.decisionInputs.every(id => decisions.get(id) && decisions.get(id).status !== 'OPEN')).map(task => task.id);
const result = {
  scope: 'DEVELOPMENT_PLAN_ONLY',
  planRevision: plan.planRevision,
  command: 'node docs/design/necromance-reframe/validate-agent-plan.mjs',
  inputSha256: {
    plan: createHash('sha256').update(await readFile(resolve(root, planPath))).digest('hex'),
    roadmap: createHash('sha256').update(roadmapText).digest('hex'),
    validator: createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex'),
  },
  passed: errors.length === 0,
  taskCount: tasks.size,
  statusCounts: Object.fromEntries(statuses.map(status => [status, plan.tasks.filter(task => task.status === status).length])),
  readyTasks: ready,
  openDecisions: plan.decisions.filter(decision => decision.status === 'OPEN').map(decision => decision.id),
  checks: ['plan-structure', 'task-ids-and-dependencies', 'decision-references', 'roadmap-consistency',
    'existing-reference-and-evidence-paths', 'existing-command-registration', 'command-dependencies'],
  errors,
};
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
if (errors.length) process.exitCode = 1;
