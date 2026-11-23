import { readFile, writeFile, mkdir, lstat, realpath, open } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute, parse } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { spawn } from 'node:child_process';
import { sha, stable } from './necromance-provenance.mjs';

const node = (...args) => ({ executable: 'node', args });
const build = name => ({ executable: 'npm', args: ['run', 'build', '-w', '@necromance/' + name] });
const audit = script => ({ ...node('scripts/' + script + '.mjs'), format: 'json' });
const tests = (...paths) => ({ ...node('--test', ...paths), format: 'tap' });
export const STEPS = {
  plan: { ...node('docs/design/necromance-reframe/validate-agent-plan.mjs'), format: 'json' },
  'cycle-plan': { ...node('docs/design/necromance-reframe/validate-game-cycle-plan.mjs'), format: 'json',
    inputs: ['CURRENT_WORK.md', 'docs/design/necromance-reframe/game-cycle-recovery-roadmap.md',
      'docs/design/necromance-reframe/game-cycle-recovery-tasks.json', 'docs/design/necromance-reframe/validate-game-cycle-plan.mjs'] },
  'results-tests': {...tests('packages/core-runtime/dist/__tests__/necromance-results.test.js'),
    inputs:['packages/core-runtime/src/__tests__/necromance-results.test.ts']},
  'equipment-engine-tests': tests('packages/cardinal-engine/dist/__tests__/necromance-equipment.test.js'),
  'equipment-runtime-tests': tests('packages/core-runtime/dist/__tests__/necromance-equipment-runtime.test.js'),
  'build-engine': build('cardinal-engine'),
  'build-runtime': build('core-runtime'),
  'build-mcp': build('cardinal-mcp'),
  provenance: { ...node('scripts/sync-necromance-provenance.mjs', '--check'), format: 'json' },
  generation: audit('audit-necromance-foundation'),
  'generation-tests': tests('packages/cardinal-engine/dist/__tests__/necromance-foundation.test.js'),
  contract: audit('audit-necromance-mcp'),
  ledger: audit('audit-necromance-legacy-ledger'),
  'save-contract': audit('audit-necromance-save-contract'),
  'contract-tests': tests(...['mcp', 'world-foundation', 'necromance-foundation', 'necromance-api', 'necromance-authoring'].map(s => 'packages/cardinal-mcp/dist/__tests__/' + s + '.test.js')),
  bake: audit('audit-necromance-authoring'),
  'bake-tests': tests('packages/cardinal-engine/dist/__tests__/necromance-authoring.test.js'),
  'bake-export': audit('check-necromance-bake-export'),
  audit: audit('audit-necromance-provenance'),
  'audit-tests': tests('scripts/__tests__/necromance-provenance.test.mjs'),
  'execution-contract-tests': tests('packages/cardinal-mcp/dist/__tests__/necromance-execution.test.js'),
  'combat-1000': { ...audit('audit-necromance-combat'), evidence: 'combat1000' },
  'opening-progress': { ...audit('audit-necromance-opening'), evidence: 'openingProgress' },
  'opening-tests': tests('packages/core-runtime/dist/__tests__/necromance-opening.test.js'),
  'story-engine-tests': tests('packages/cardinal-engine/dist/__tests__/necromance-story.test.js'),
  'story-runtime-tests': tests('packages/core-runtime/dist/__tests__/necromance-story.test.js'),
  'story-export-tests': tests('scripts/__tests__/necromance-story.test.mjs'),
  'story-reachability': { ...audit('audit-necromance-story'), evidence: 'storyReachability' },
  'build-ui-display': { executable: 'npm', args: ['run', 'build:display', '-w', '@necromance/ui-client'] },
  'legacy-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'legacy'), format: 'json', timeoutMs: 450000,
    inputs: ['game', 'battle-language', 'world'].map(name => `packages/ui-client/tests/${name}.spec.ts`) },
  'opening-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'opening'), format: 'json', timeoutMs: 430000,
    inputs: ['packages/ui-client/tests/necromance-opening.spec.ts','packages/ui-client/tests/visible-layout.ts'] },
  'story-form-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'story-form'), format: 'json', timeoutMs: 135000,
    inputs: ['packages/ui-client/tests/necromance-story-form.spec.ts', 'packages/ui-client/tests/cycle-test-driver.ts'] },
  'cycle-input-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'cycle-input'), format: 'json',
    inputs: ['packages/ui-client/tests/necromance-cycle-input.spec.ts'] },
  'exploration-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'exploration'), format: 'json', timeoutMs: 430000,
    inputs: ['packages/ui-client/tests/necromance-exploration.spec.ts'] },
  'battle-cycle-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'battle-cycle'), format: 'json', timeoutMs: 450000,
    inputs: ['packages/ui-client/tests/necromance-battle-cycle.spec.ts'] },
  'results-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'results'), format: 'json', timeoutMs: 450000,
    inputs: ['packages/ui-client/tests/necromance-results.spec.ts'] },
  'device-accessibility-ui-tests': {...node('scripts/audit-necromance-display.mjs','--suite','accessibility'),format:'json',timeoutMs:450000,inputs:['packages/ui-client/tests/necromance-device-accessibility.spec.ts','packages/ui-client/tests/cycle-test-driver.ts']},
  'device-metrics-ui-tests': {...node('scripts/audit-necromance-display.mjs','--suite','metrics'),format:'json',timeoutMs:330000,inputs:['packages/ui-client/tests/necromance-device-metrics.spec.ts','packages/ui-client/tests/cycle-test-driver.ts']},
  'release-recovery-ui-tests': {...node('scripts/audit-necromance-display.mjs','--suite','recovery'),format:'json',timeoutMs:630000,inputs:['packages/ui-client/tests/necromance-release-recovery.spec.ts','packages/ui-client/tests/cycle-test-driver.ts']},
  'review-portal-transport': {...node('scripts/audit-necromance-review-portal.mjs'),format:'json',timeoutMs:90000,inputs:['scripts/serve-necromance-review.mjs','packages/ui-client/review-portal.html','packages/ui-client/review-portal.js']},
  'cycle-presentation-ui-tests': { ...node('scripts/audit-necromance-display.mjs','--suite','cycle-presentation'),format:'json',timeoutMs:450000,inputs:['packages/ui-client/tests/necromance-cycle-presentation.spec.ts','packages/ui-client/tests/visible-layout.ts'] },
  'preparation-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'preparation'), format: 'json', timeoutMs: 450000,
    inputs: ['packages/ui-client/tests/necromance-preparation.spec.ts'] },
  'tactical-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'tactics'), format: 'json',
    inputs: ['packages/ui-client/tests/necromance-tactics.spec.ts','packages/ui-client/tests/visible-layout.ts'] },
  'presentation-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'presentation'), format: 'json',
    inputs: ['packages/ui-client/tests/necromance-presentation.spec.ts'] },
  'late-combat-ui-tests': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'late'), format: 'json',
    inputs: ['packages/ui-client/tests/necromance-late-combat.spec.ts',
      'docs/design/necromance-reframe/evidence/nb6-02-2026-11-08/pacing/verification.json',
      'docs/design/necromance-reframe/evidence/nb6-02-2026-11-08/pacing/run/opening-ui-tests/browser-artifacts/tests/necromance-opening-normal--f78be-sor-and-return-in-IndexedDB/campaign-command-trace.json'] },
  'natural-play-browser': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'natural'), format: 'json', timeoutMs: 450000,
    inputs: ['packages/ui-client/tests/necromance-natural-play.spec.ts'] },
  'campaign-entry-tests': tests('packages/core-runtime/dist/__tests__/necromance-campaign.test.js'),
  'campaign-entry-audit': { ...audit('audit-necromance-campaign'), timeoutMs: 360000 },
  'regional-tests': tests('packages/core-runtime/dist/__tests__/necromance-regional.test.js'),
  'regional-audit': { ...audit('audit-necromance-regional'), evidence: 'regionalAudit' },
  'opening-world-tests': tests('packages/core-runtime/dist/__tests__/necromance-world.test.js'),
  'opening-world-audit': { ...audit('audit-necromance-world'), inputs: [
    'docs/design/necromance-reframe/evidence/nb4-05-2026-11-06/verification.json',
    ...['main', 'detour'].map(route => 'docs/design/necromance-reframe/evidence/nb4-05-2026-11-06/run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-' + route + '/checkpoint.json'),
  ] },
  'opening-world-ui': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'world'), format: 'json',
    inputs: ['packages/ui-client/tests/necromance-world.spec.ts'] },
  'supply-tests': tests('packages/core-runtime/dist/__tests__/necromance-supply.test.js'),
  'supply-audit': audit('audit-necromance-supply'),
  'display-baselines': { ...node('scripts/audit-necromance-display.mjs', '--suite', 'baselines'), format: 'json',
    inputs: ['packages/ui-client/tests/necromance-display.spec.ts'] },
  'form-tests': tests('packages/core-runtime/dist/__tests__/necromance-form.test.js'),
  'command-tests': tests('packages/core-runtime/dist/__tests__/necromance-combat.test.js'),
  'lifecycle-tests': tests('packages/core-runtime/dist/__tests__/necromance-lifecycle.test.js'),
  'gate-tests': tests('scripts/__tests__/necromance-verification.test.mjs'),
};
const common = ['plan', 'build-engine', 'build-runtime', 'build-mcp', 'provenance'];
const groups = {
  generation: ['generation', 'generation-tests'],
  contract: ['ledger', 'save-contract', 'contract', 'contract-tests'],
  bake: ['bake', 'bake-tests', 'bake-export'],
  audit: ['audit', 'audit-tests'],
};
export const PROFILES = Object.fromEntries(Object.entries(groups).map(([name, steps]) => [name, [...common, ...steps]]));
PROFILES.nb1 = [...common, ...Object.values(groups).flat(), 'gate-tests'];
PROFILES.lifecycle = [...common, 'lifecycle-tests', 'gate-tests'];
PROFILES.command = [...common, 'lifecycle-tests', 'command-tests', 'gate-tests'];
PROFILES.form = [...common, 'lifecycle-tests', 'command-tests', 'form-tests', 'gate-tests'];
PROFILES.nb2 = [...common, 'lifecycle-tests', 'command-tests', 'form-tests', 'execution-contract-tests', 'combat-1000', 'gate-tests'];
PROFILES.opening = [...common, 'lifecycle-tests', 'command-tests', 'form-tests', 'opening-tests', 'execution-contract-tests', 'opening-progress', 'audit', 'combat-1000', 'gate-tests'];
PROFILES.story = [...common, 'lifecycle-tests', 'command-tests', 'form-tests', 'opening-tests', 'story-engine-tests', 'story-runtime-tests', 'story-export-tests', 'execution-contract-tests', 'opening-progress', 'story-reachability', 'audit', 'audit-tests', 'combat-1000', 'gate-tests'];
PROFILES.display = [...common, 'build-ui-display', 'legacy-ui-tests', 'display-baselines', 'gate-tests'];
PROFILES['opening-ui'] = [...common, 'build-ui-display', 'display-baselines', 'opening-ui-tests', 'gate-tests'];
PROFILES['cycle-input-ui'] = [...common, 'cycle-plan', 'build-ui-display', 'cycle-input-ui-tests', 'lifecycle-tests', 'gate-tests'];
PROFILES['cycle-exploration-ui'] = [...common, 'cycle-plan', 'build-ui-display', 'exploration-ui-tests', 'cycle-input-ui-tests', 'lifecycle-tests', 'gate-tests'];
PROFILES['cycle-battle-ui'] = [...common, 'cycle-plan', 'build-ui-display', 'battle-cycle-ui-tests', 'exploration-ui-tests', 'cycle-input-ui-tests', 'lifecycle-tests', 'command-tests', 'form-tests', 'gate-tests'];
PROFILES['cycle-results-ui'] = [...common, 'cycle-plan', 'results-tests', 'build-ui-display', 'results-ui-tests', 'battle-cycle-ui-tests', 'exploration-ui-tests', 'cycle-input-ui-tests', 'lifecycle-tests', 'command-tests', 'form-tests', 'gate-tests'];
PROFILES['cycle-preparation-ui'] = [...common, 'cycle-plan', 'equipment-engine-tests', 'equipment-runtime-tests', 'results-tests', 'build-ui-display', 'preparation-ui-tests', 'results-ui-tests', 'battle-cycle-ui-tests', 'exploration-ui-tests', 'cycle-input-ui-tests', 'lifecycle-tests', 'command-tests', 'form-tests', 'gate-tests'];
PROFILES['cycle-journey-ui'] = [...PROFILES['cycle-preparation-ui'].slice(0,-1), 'display-baselines', 'opening-ui-tests', 'tactical-ui-tests', 'natural-play-browser', 'gate-tests'];
PROFILES['cycle-presentation-ui'] = [...PROFILES['cycle-journey-ui'].slice(0,-1),'cycle-presentation-ui-tests','presentation-ui-tests','late-combat-ui-tests','gate-tests'];
PROFILES['cycle-device-ui'] = [...PROFILES['cycle-presentation-ui'].slice(0,-1),'device-accessibility-ui-tests','device-metrics-ui-tests','release-recovery-ui-tests','opening-world-ui','review-portal-transport','gate-tests'];
PROFILES['tactical-ui'] = [...common, 'build-ui-display', 'opening-ui-tests', 'tactical-ui-tests',
  'command-tests', 'form-tests', 'execution-contract-tests', 'combat-1000', 'gate-tests'];
PROFILES['presentation-ui'] = [...common, 'build-ui-display', 'opening-ui-tests', 'tactical-ui-tests', 'presentation-ui-tests', 'late-combat-ui-tests', 'lifecycle-tests', 'gate-tests'];
PROFILES['natural-play-browser'] = [...common, 'build-ui-display', 'natural-play-browser', 'tactical-ui-tests', 'gate-tests'];
PROFILES.supply = [...common, 'supply-tests', 'supply-audit', 'gate-tests'];
PROFILES['opening-world'] = [...common, 'supply-tests', 'supply-audit', 'opening-world-tests', 'story-runtime-tests',
  'opening-world-audit', 'execution-contract-tests', 'build-ui-display', 'opening-ui-tests', 'opening-world-ui', 'gate-tests'];
PROFILES['supply-contact'] = [...PROFILES['opening-world'].slice(0, -1), 'natural-play-browser', 'gate-tests'];
PROFILES.regional = [...common, 'regional-tests', 'regional-audit', 'execution-contract-tests', 'opening-world-tests', 'build-ui-display', 'opening-ui-tests', 'gate-tests'];
PROFILES['campaign-entry'] = [...common, 'campaign-entry-tests', 'campaign-entry-audit', 'story-runtime-tests', 'execution-contract-tests', 'build-ui-display', 'opening-ui-tests', 'gate-tests'];
PROFILES['story-form'] = [...common, 'campaign-entry-tests', 'form-tests', 'execution-contract-tests', 'build-ui-display', 'story-form-ui-tests', 'gate-tests'];
PROFILES['journey-rewards'] = [...common, 'opening-tests', 'opening-world-tests', 'results-tests', 'campaign-entry-tests', 'execution-contract-tests', 'build-ui-display', 'results-ui-tests', 'gate-tests'];
PROFILES.game = [];
export const NOT_EXECUTED = [
  { id: 'journey-reward-cycle', tasks: ['NB2-01', 'NB3-02'], status: 'NOT_EXECUTED', reason: 'Requires recorded binding success and failure, automatic base recovery, browser reload and continuation in the journey-rewards profile.' },
  { id: 'acquisition-save-runtime', tasks: ['NB2-01'], status: 'NOT_EXECUTED', reason: 'Implemented lifecycle requires its explicit runtime tests in this run.' },
  { id: 'combat-runtime', tasks: ['NB2-02'], status: 'NOT_EXECUTED', reason: 'Command combat is only verified by its explicit runtime profile.' },
  { id: 'story-form-learning', tasks: ['NB2-03', 'NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the normal campaign replay, canon checks, SP costs, IndexedDB resume and dismissal in the story-form profile.' },
  { id: 'form-runtime', tasks: ['NB2-03'], status: 'NOT_EXECUTED', reason: 'Implemented transformation requires its explicit runtime tests in this run.' },
  { id: 'combat-1000', tasks: ['NB2-04'], status: 'NOT_EXECUTED', reason: 'Implemented 1000-trial audit requires its complete runtime evidence in this run; legacy trials cannot satisfy it.' },
  { id: 'opening-runtime', tasks: ['NB3-02'], status: 'NOT_EXECUTED', reason: 'Implemented opening routes/results/knowledge require their runtime tests and full normal-command paths in this run.' },
  { id: 'playable-narrative', tasks: ['NB3-03'], status: 'NOT_EXECUTED', reason: 'Registered opening narrative requires its engine/runtime/export tests and full normal-command reachability evidence in this run.' },
  { id: 'campaign-city-entry', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires campaign package and normal city-entry replay through depth 9 in this run.' },
  { id: 'campaign-city-and-ridge', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires city rescue and bypass replays, ridge observation and browser reload in this run.' },
  { id: 'campaign-fort', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the fort blockade routes, tradition observation and browser reload in this run.' },
  { id: 'campaign-temple', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the knight encounter, safe-point retry, weapon evidence and browser resume in this run.' },
  { id: 'campaign-basin', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires generated basin rescue, trade evidence, the guild leader result and browser resume in this run.' },
  { id: 'campaign-gateway', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the bandit reunion, generated checkpoint patrol, surveillance observation and browser resume in this run.' },
  { id: 'campaign-forest', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the forest trace, commander intervention, predecessor release and browser resume in this run.' },
  { id: 'campaign-castle-gate', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the companion resolve, generated castle defense, recovery and browser resume in this run.' },
  { id: 'campaign-throne-approach', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the research trace, castle defenses and safe preparation at depth 99.' },
  { id: 'campaign-finale', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the monarch encounter, ordered CH12 and EX observations at depth 100 and browser resume.' },
  { id: 'campaign-commander-duel', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires the nonlethal fortress duel, retry, legacy passage and the forest callback in Chrome.' },
  { id: 'campaign-pacing-trace', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Requires a replayed normal browser trace through all thirteen chapter sections.' },
  { id: 'full-chapter-narrative', tasks: ['NB6-02'], status: 'NOT_EXECUTED', reason: 'Human full-campaign playtime and pacing remain unevaluated.' },
  { id: 'display-baseline', tasks: ['NB4-01'], status: 'NOT_EXECUTED', reason: 'Display baselines require the matching Chrome captures and legacy UI regression in this run.' },
  { id: 'opening-ui', tasks: ['NB4-02'], status: 'NOT_EXECUTED', reason: 'Requires the normal opening journey, Chrome IndexedDB and five screens in four viewports.' },
  { id: 'tactical-ui', tasks: ['NB4-03'], status: 'NOT_EXECUTED', reason: 'Requires the normal UI commands, portrait matrix and isolated form study.' },
  { id: 'presentation-ui', tasks: ['NB4-04'], status: 'NOT_EXECUTED', reason: 'Requires Chrome with committed visual and media cues and isolated form/rescue layouts.' },
  { id: 'late-combat-ui', tasks: ['NB6-03'], status: 'NOT_EXECUTED', reason: 'Requires the same recorded battles through browser save, resume and visible commands.' },
  { id: 'natural-play-browser', tasks: ['NB4-05'], status: 'NOT_EXECUTED', reason: 'Requires recorded normal browser journeys with input, replay and reload evidence.' },
  { id: 'supply-runtime', tasks: ['NB5-01'], status: 'NOT_EXECUTED', reason: 'Requires real crew actions, conservation, outcomes and replay in this run.' },
  { id: 'opening-world-runtime', tasks: ['NB5-02'], status: 'NOT_EXECUTED', reason: 'Requires the shared opening clock, actual claim arbitration, and durable pause/resume in this run.' },
  { id: 'opening-supply-contact', tasks: ['NB5-03'], status: 'NOT_EXECUTED', reason: 'Requires normal UI contact, contextual notice, trade, treatment and durable observation evidence.' },
  { id: 'regional-expedition-audit', tasks: ['NB6-01'], status: 'NOT_EXECUTED', reason: 'Requires generated geography, regional reachability, and representative CTB and economy evidence.' },
  { id: 'world-runtime', tasks: ['NB6-04'], status: 'NOT_IMPLEMENTED', reason: 'Multiple factions and later chapter world expansion are outside the opening supply case.' },
  { id: 'ui-natural-device-release', tasks: ['NB4-05', 'NB7-01', 'NB7-02', 'NB7-03'], status: 'NOT_EXECUTED', reason: 'Human natural-play review, devices and publication require separate evidence.' },
];
export function diagnostic(code, path, message, relatedIds = []) {
  return { code, severity: 'ERROR', path, ruleId: 'AUTH-02', relatedIds, message,
    repairHint: 'Inspect the recorded step logs, build matching prerequisites and rerun into a fresh directory. Later runtime/device gates require their own implementation and evidence.' };
}
export function parseOptions(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!['--profile', '--output', '--list'].includes(key) || Object.hasOwn(options, key)) throw new Error('Use --list or --profile generation|contract|bake|audit|nb1|game --output DIRECTORY');
    options[key] = key === '--list' ? true : args[++i];
    if (!options[key] || options[key] !== true && options[key].startsWith('--')) throw new Error('Missing option value');
  }
  if (options['--list']) { if (Object.keys(options).length !== 1) throw new Error('--list cannot be combined with other options'); return { list: true }; }
  if (!Object.hasOwn(PROFILES, options['--profile']) || typeof options['--output'] !== 'string') throw new Error('Explicit known profile and fresh output directory are required');
  return { profile: options['--profile'], output: options['--output'] };
}
const within = (path, base) => { const p = relative(base, path); return p !== '' && p !== '..' && !p.startsWith('../') && !isAbsolute(p); };
export async function claimOutput(root, output) {
  root = await realpath(root);
  const target = resolve(root, output);
  const allowed = [resolve(root, 'dist/necromance-verification'), await realpath(tmpdir()), await realpath('/tmp')];
  // Resolve existing ancestors before creating anything. System /tmp aliases are allowed;
  // task-selected symlinks below an allowed root are never followed.
  let ancestor = target;
  while (true) {
    try { await lstat(ancestor); break; } catch (e) { if (e.code !== 'ENOENT') throw e; ancestor = dirname(ancestor); }
  }
  const canonical = resolve(await realpath(ancestor), relative(ancestor, target));
  if (!allowed.some(base => within(canonical, base))) throw new Error('Output must be below dist/necromance-verification or a temporary directory');
  // The repository can itself live below a temporary root: protect all existing
  // repository data even then, allowing only the designated generated subtree.
  if ((canonical === root || within(canonical, root)) && !within(canonical, allowed[0])) throw new Error('Repository output is restricted to dist/necromance-verification');
  const base = allowed.filter(b => within(canonical, b)).sort((a, b) => b.length - a.length)[0];
  let prefix = base;
  for (const segment of relative(base, canonical).split('/')) {
    prefix = resolve(prefix, segment);
    try { if ((await lstat(prefix)).isSymbolicLink()) throw new Error('Output must not traverse symlinks'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  // Check the lexical path as well: realpath alone would erase an internal symlink.
  let lexical = parse(target).root;
  for (const segment of target.slice(lexical.length).split('/')) {
    lexical = resolve(lexical, segment);
    try {
      if ((await lstat(lexical)).isSymbolicLink() && !['/tmp', '/var'].includes(lexical)) throw new Error('Output must not traverse task-selected symlinks');
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  await mkdir(dirname(canonical), { recursive: true });
  await mkdir(canonical); // EEXIST deliberately refuses prior runs, including empty ones.
  return canonical;
}
export async function executeStep(root, step, directory) {
  const out = await open(resolve(directory, 'stdout.txt'), 'wx');
  const err = await open(resolve(directory, 'stderr.txt'), 'wx');
  const start = Date.now();
  try {
    return await new Promise(resolveResult => {
      const child = spawn(step.executable === 'node' ? process.execPath : 'npm', step.args, {
        cwd: root, stdio: ['ignore', out.fd, err.fd], shell: false,
        env: { ...process.env, NECROMANCE_VERIFICATION_STEP_OUTPUT: directory, NO_COLOR: '1', FORCE_COLOR: '0' },
      });
      let timedOut = false, launchError = null;
      const duration = step.timeoutMs ?? 300_000;
      const timeout = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, duration);
      const hardTimeout = setTimeout(() => child.kill('SIGKILL'), duration + 5_000);
      child.on('error', e => { launchError = e.message; });
      child.on('close', (exitCode, signal) => {
        clearTimeout(timeout); clearTimeout(hardTimeout);
        resolveResult({ exitCode, signal, timedOut, launchError, elapsedMs: Date.now() - start });
      });
    });
  } finally { await out.close(); await err.close(); }
}
export function inspectResult(step, execution, stdout, stderr, id) {
  const path = '$.steps.' + id;
  if (execution.launchError || execution.timedOut || execution.signal || execution.exitCode !== 0) {
    let detail = null;
    for (const bytes of [stderr, stdout]) { try { const value = JSON.parse(bytes); if (value.code || value.diagnostics) detail = value; } catch {} }
    return [diagnostic(execution.timedOut ? 'VERIFICATION_STEP_TIMEOUT' : 'VERIFICATION_STEP_FAILED', path,
      execution.launchError ?? `Step failed with exit ${execution.exitCode}, signal ${execution.signal ?? 'none'}`, [id]), ...(detail ? [{ ...diagnostic('CHILD_DIAGNOSTIC', path, 'Child reported structured failure', [id]), detail }] : [])];
  }
  if (step.format === 'json') {
    try {
      const result = JSON.parse(stdout);
      if (step.evidence === 'combat1000' && !validCombatEvidence(result)) return [diagnostic('INCOMPLETE_COMBAT_EVIDENCE', path, 'Require the complete new-rules 1000-trial audit and explicit acceptance checks', [id])];
      if (step.evidence === 'openingProgress' && !validOpeningEvidence(result)) return [diagnostic('INCOMPLETE_OPENING_EVIDENCE', path, 'Require all declared normal-command opening paths and complete recorded evidence', [id])];
      if (step.evidence === 'storyReachability' && !validStoryEvidence(result)) return [diagnostic('INCOMPLETE_STORY_EVIDENCE', path, 'Require all 48 normal paths in three modes, 22 scenes, repeat/reload checks and the bound story artifact', [id])];
      if (result.passed !== true) return [diagnostic('VERIFICATION_NEGATIVE_RESULT', path, 'Child JSON did not report passed:true', [id])];
    } catch { return [diagnostic('VERIFICATION_INVALID_RESULT', path, 'Child did not emit exactly one JSON report', [id])]; }
  }
  if (step.format === 'tap') {
    const count = key => Number(new RegExp('^# ' + key + ' (\\d+)$', 'm').exec(stdout)?.[1] ?? NaN);
    if (!(count('tests') > 0) || count('pass') !== count('tests') || ['fail', 'cancelled', 'skipped', 'todo'].some(k => count(k) !== 0)) return [diagnostic('VERIFICATION_INCOMPLETE_TESTS', path, 'Selected tests must all execute and pass; empty/skipped runs do not qualify', [id])];
  }
  return [];
}
export function validCombatEvidence(r) {
  const minima = { INTRO_SOLO: .95, NORMAL_ONE: .70, NORMAL_TWO: .90, NORMAL_THREE: .95, ELITE: .60, RESCUE: .60, STATUS: .60, CHAIN: .60, FORM_HELD: .60, FORM_USED: .60 };
  return r?.passed === true && r?.contract?.version === 'NB2-COMBAT-AUDIT-1.0.0' && r?.scope === 'NECROMANCE_RUNTIME_COMBAT_AUDIT' && r.mode === 'FULL' && r.trials === 1000 && r.completedTrials === 1000 && r.errors === 0
    && r.deterministicRepetitions === 2 && r.comparisonTrials === 250 && r.checks?.length >= 15 && r.checks.every(c => c.passed === true)
    && r.summaries?.length === 10 && r.summaries.every(s => s.trials === 100 && s.minWinRate === minima[s.caseId] && s.winRate >= s.minWinRate && s.winRate === s.wins / 100) && new Set(r.summaries.map(s => s.caseId)).size === 10
    && r.recordSummaries?.length === 1000 && new Set(r.recordSummaries.map(r => r.caseId + ':' + r.seed)).size === 1000 && Object.keys(minima).every(id => r.recordSummaries.filter(r => r.caseId === id).length === 100)
    && r.artifacts?.trials?.path === 'combat-artifacts/trials.json.gz' && /^[a-f0-9]{64}$/.test(r.artifacts.trials.sha256);
}
export async function verifyCombatArtifact(logs, result) {
  const bytes = await readFile(resolve(logs, 'combat-artifacts/trials.json.gz'));
  if (sha(bytes) !== result.artifacts.trials.sha256) throw new Error('Combat artifact digest mismatch');
  const raw = gunzipSync(bytes);
  if (sha(raw) !== result.artifacts.trials.rawSha256) throw new Error('Combat artifact raw digest mismatch');
  const artifact = JSON.parse(raw);
  if (artifact.records?.length !== 1000 || artifact.comparisons?.length !== 250 || artifact.errors !== 0 || !artifact.passed) throw new Error('Incomplete combat artifact');
}
export function validOpeningEvidence(r) {
  const ids = ['SOLO_PASS', 'SOLO_MATERIAL', 'RESERVE_FIRST', 'ONE', 'TWO', 'THREE'], seeds = [0, 1, 2, 42, 101, 255, 65535, 4294967295];
  const checks = ['complete-declared-paths', 'no-audit-or-progression-injection', 'all-guardians-unqualified', 'distinct-observation-and-contact', 'two-checkpoints-per-path'];
  return r?.passed === true && r.scope === 'NORMAL_COMMAND_OPENING_PROGRESS_NOT_HUMAN_PLAY_REVIEW' && r.mode === 'FULL'
    && r.contract?.version === 'NB3-OPENING-PROGRESS-AUDIT-1.0.0' && r.contract.fullTrials === 48 && r.binding?.rulesetVersion === 'NB-OPENING-1.0.0'
    && r.trials === 48 && r.completedTrials === 48 && r.errors === 0 && r.deterministicRepetitions === 2
    && r.contract.repetitions === 2 && r.contract.perBattleCommandLimit === 300 && r.contract.pathCommandLimit === 500
    && stable(r.contract.seeds) === stable(seeds) && r.summaries?.length === 6 && r.summaries.every(s => ids.includes(s.caseId) && s.trials === 8 && s.completed === 8) && new Set(r.summaries.map(s => s.caseId)).size === 6
    && r.checks?.length === 5 && checks.every(id => r.checks.some(c => c.id === id && c.passed === true))
    && r.recordSummaries?.length === 48 && ids.every(id => seeds.every(seed => r.recordSummaries.filter(v => v.caseId === id && v.seed === seed && v.complete === true && /^[a-f0-9]{64}$/.test(v.terminalDigest)).length === 1))
    && r.artifacts?.paths?.path === 'opening-artifacts/paths.json.gz' && /^[a-f0-9]{64}$/.test(r.artifacts.paths.sha256);
}
export async function verifyOpeningArtifact(logs, result) {
  const bytes = await readFile(resolve(logs, 'opening-artifacts/paths.json.gz'));
  if (sha(bytes) !== result.artifacts.paths.sha256) throw new Error('Opening artifact digest mismatch');
  const raw = gunzipSync(bytes); if (sha(raw) !== result.artifacts.paths.rawSha256) throw new Error('Opening artifact raw digest mismatch');
  const artifact = JSON.parse(raw);
  for (const key of ['scope', 'mode', 'contract', 'binding', 'sourceSha256', 'trials', 'completedTrials', 'errors', 'deterministicRepetitions', 'summaries', 'checks', 'passed']) {
    if (stable(artifact[key]) !== stable(result[key])) throw new Error('Opening summary/artifact mismatch');
  }
  if (artifact.records?.length !== 48 || artifact.errors !== 0 || !artifact.passed || artifact.records.some(r => r.input?.purpose || r.input?.rulesetVersion !== 'NB-OPENING-1.0.0' || !r.complete || !Array.isArray(r.commands) || !r.commands.length || r.commands.length > 500 || r.commands.some(c => c.operation.kind.startsWith('AUDIT_')))
    || sha(stable(artifact.records)) !== result.traceDigest) throw new Error('Incomplete or inconsistent normal opening artifact');
}
export function validStoryEvidence(r) {
  const ids = ['SOLO_PASS', 'SOLO_MATERIAL', 'RESERVE_FIRST', 'ONE', 'TWO', 'THREE'], seeds = [0, 1, 2, 42, 101, 255, 65535, 4294967295], modes = ['NORMAL', 'FAST', 'SKIP'];
  const checks = ['complete-matrix', 'all-opening-scenes-reachable', 'display-modes-preserve-gameplay', 'normal-command-only', 'cursor-checkpoint-and-retry'];
  return r?.passed === true && r.scope === 'REGISTERED_OPENING_NARRATIVE_REACHABILITY_NOT_FULL_CHAPTER_GAME' && r.mode === 'FULL'
    && r.contract?.version === 'NB3-STORY-AUDIT-1.0.0' && r.contract.fullPaths === 48 && r.contract.expectedScenes === 22 && r.contract.repetitions === 2 && stable(r.contract.modes) === stable(modes)
    && r.binding?.rulesetVersion === 'NB-NARRATIVE-1.0.0' && /^[a-f0-9]{64}$/.test(r.packageDigest) && r.trials === 144 && r.completedTrials === 144 && r.errors === 0 && r.deterministicRepetitions === 2
    && r.sceneIds?.length === 22 && new Set(r.sceneIds).size === 22 && r.checks?.length === 5 && checks.every(id => r.checks.some(c => c.id === id && c.passed === true))
    && r.recordSummaries?.length === 144 && ids.every(id => seeds.every(seed => modes.every(mode => r.recordSummaries.filter(v => v.caseId === id && v.seed === seed && v.mode === mode && v.complete === true && /^[a-f0-9]{64}$/.test(v.terminalDigest) && /^[a-f0-9]{64}$/.test(v.gameplayDigest)).length === 1)))
    && r.artifacts?.paths?.path === 'story-artifacts/paths.json.gz' && /^[a-f0-9]{64}$/.test(r.artifacts.paths.sha256);
}
export async function verifyStoryArtifact(logs, result) {
  const bytes = await readFile(resolve(logs, 'story-artifacts/paths.json.gz'));
  if (sha(bytes) !== result.artifacts.paths.sha256) throw new Error('Story artifact digest mismatch');
  const raw = gunzipSync(bytes); if (sha(raw) !== result.artifacts.paths.rawSha256) throw new Error('Story artifact raw digest mismatch');
  const artifact = JSON.parse(raw), pkg = JSON.parse(await readFile(resolve(logs, 'story-artifacts/package.json'), 'utf8'));
  for (const key of ['scope', 'mode', 'contract', 'binding', 'packageDigest', 'sourceSha256', 'trials', 'completedTrials', 'errors', 'deterministicRepetitions', 'sceneIds', 'checks', 'passed']) if (stable(artifact[key]) !== stable(result[key])) throw new Error('Story summary/artifact mismatch');
  const { digest, ...body } = pkg;
  if (digest !== result.packageDigest || sha(stable(body)) !== digest || pkg.kind !== 'NECROMANCE_STORY_PACKAGE' || stable(pkg.definition.map(s => s.id).sort()) !== stable(result.sceneIds)) throw new Error('Story package binding mismatch');
  if (artifact.records?.length !== 144 || sha(stable(artifact.records)) !== result.traceDigest || artifact.records.some(r => r.input?.purpose || r.input?.rulesetVersion !== 'NB-NARRATIVE-1.0.0' || !r.complete || !r.commands?.length || r.commands.some(c => c.operation.kind.startsWith('AUDIT_')))) throw new Error('Incomplete or inconsistent story artifact');
  const summaries = artifact.records.map(r => ({ caseId: r.caseId, seed: r.input.seed, mode: r.mode, complete: r.complete, terminalDigest: r.terminalDigest, gameplayDigest: r.gameplayDigest }));
  if (stable(summaries) !== stable(result.recordSummaries)) throw new Error('Story record summary mismatch');
}
async function verifyRegionalArtifact(logs, result) {
  if (result.scope !== 'LOCAL_EXPEDITION_AUDIT_NOT_CAMPAIGN' || result.generated !== 392 || result.trials !== 336 ||
    result.resumedCases !== 84 || result.errors !== 0 || result.regions?.length !== 11 || Object.values(result.checks ?? {}).length !== 8 ||
    !Object.values(result.checks).every(value => value === true) || result.artifact?.path !== 'regional-audit.json.gz') {
    throw new Error('Incomplete regional audit summary');
  }
  const bytes = await readFile(resolve(logs, 'regional-artifacts', result.artifact.path));
  const raw = gunzipSync(bytes), artifact = JSON.parse(raw);
  if (bytes.length !== result.artifact.bytes || sha(bytes) !== result.artifact.sha256 || sha(raw) !== result.artifact.rawSha256 ||
    artifact.packages?.length !== result.generated || artifact.records?.length !== result.trials ||
    new Set(artifact.packages.map(r => r.seed + '/' + r.depth)).size !== result.generated ||
    new Set(artifact.records.map(r => r.seed + '/' + r.depth + '/' + r.profile + '/' + r.strategy)).size !== result.trials ||
    stable(artifact.binding) !== stable(result.binding) || artifact.records.some(r => !r.commands?.length)) {
    throw new Error('Regional artifact mismatch');
  }
}
export async function inputSnapshot(root) {
  const registryPath = 'docs/specs/necromance_provenance_registry.json';
  const registry = JSON.parse(await readFile(resolve(root, registryPath), 'utf8'));
  // Include test sources and plan as well as the production source graph. Generated
  // parents are mutable build products and are checked by the provenance step.
  const testPaths = Object.values(STEPS).flatMap(s => s.args).filter(p => p.endsWith('.test.mjs') || p.endsWith('.test.js'))
    .map(p => p.replace('/dist/', '/src/').replace(/\.test\.js$/, '.test.ts'));
  const paths = [...new Set([registryPath, 'docs/design/necromance-reframe/agent-tasks.json', 'docs/design/quality-improvement-roadmap.md',
    'docs/design/necromance-reframe/validate-agent-plan.mjs', 'scripts/check-necromance-bake-export.mjs', ...testPaths, ...Object.values(STEPS).flatMap(step => step.inputs ?? []),
    ...registry.documents, ...registry.buildInputs, ...registry.inventories.flatMap(i => i.files),
    ...registry.components.flatMap(c => c.sourceFiles), ...registry.copyGroups.flatMap(g => Object.values(g.copies))])].filter(p => !p.includes('/generated/')).sort();
  const files = Object.fromEntries(await Promise.all(paths.map(async path => [path, sha(await readFile(resolve(root, path)))])));
  return { files, digest: sha(stable(files)) };
}
export function completion(profile, steps) {
  const expected = PROFILES[profile];
  const passed = profile !== 'game' && expected.length === steps.length && expected.every((id, i) => steps[i].id === id && steps[i].status === 'PASSED');
  return { passed, gates: {
    campaignEntry: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_ENTRY_THROUGH_DEPTH_9' },
    campaignCityAndRidge: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH03_RIDGE_DEPTH_20' },
    campaignFort: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH04_FORT_DEPTH_33' },
    campaignTemple: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH05_TEMPLE_DEPTH_42' },
    campaignBasin: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH06_BASIN_DEPTH_50' },
    campaignGateway: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH07_GATEWAY_DEPTH_60' },
    campaignForest: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH08_FOREST_DEPTH_72' },
    campaignCastleGate: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH09_CASTLE_GATE_DEPTH_82' },
    campaignThroneApproach: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH11_THRONE_APPROACH_DEPTH_99' },
    campaignFinale: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_CAMPAIGN_THROUGH_CH12_AND_EX_REVELATION_DEPTH_100' },
    campaignCommanderDuel: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_FORTRESS_DUEL_WITH_FOREST_CALLBACK' },
    campaignPacingTrace: { status: profile === 'campaign-entry' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_BROWSER_COMMAND_TRACE_NOT_HUMAN_PLAY_TIME' },
    regional: { status: profile === 'regional' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'LOCAL_EXPEDITION_AUDIT_NOT_CAMPAIGN' },
    supplyContact: { status: profile === 'supply-contact' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'ONE_OPENING_FACTION_CONTACT_NOTICES_AND_TRADE' },
    openingWorld: { status: ['opening-world', 'supply-contact'].includes(profile) ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'SHARED_OPENING_WORLD_NOT_FULL_WORLD' },
    supply: { status: profile === 'supply' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'INDEPENDENT_B0_SUPPLY_RUNTIME' },
    naturalPlayBrowser: { status: profile === 'natural-play-browser' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_BROWSER_JOURNEY_NOT_HUMAN_REVIEW' },
    lateCombatUi: { status: profile === 'presentation-ui' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'LATE_COMBAT_DURABLE_TEMPO_AND_MONARCH_LAYOUT' },
    presentationUi: { status: profile === 'presentation-ui' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'COMMITTED_COMBAT_PRESENTATION_AND_MEDIA_CONTROLS' },
    tacticalUi: { status: profile === 'tactical-ui' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'REGISTERED_TACTICAL_UI_AND_ISOLATED_FORM' },
    openingUi: { status: profile === 'opening-ui' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'NORMAL_OPENING_UI_AND_CHROME_INDEXEDDB' },
    display: { status: profile === 'display' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'CHROME_DISPLAY_BASELINES_AND_LEGACY_UI_COMPATIBILITY' },
    story: { status: profile === 'story' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'REGISTERED_OPENING_NARRATIVE_ONLY_NOT_FULL_CHAPTER_GAME' },
    opening: { status: profile === 'opening' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'HEADLESS_OPENING_ROUTES_RESULTS_KNOWLEDGE_NOT_FORMAL_NARRATIVE_BAKE' },
    nb2: { status: profile === 'nb2' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'HEADLESS_LIFECYCLE_COMMAND_FORM_AND_CONTROLLED_COMBAT_ONLY' },
    nb1: { status: profile === 'nb1' ? passed ? 'PASSED' : 'FAILED' : 'NOT_EVALUATED', scope: 'FOUNDATION_CONTRACT_STATIC_AUTHORING_AND_PROVENANCE_ONLY' },
    game: { status: 'NOT_READY', reason: 'Later runtime, reachability, natural-play and device evidence is unavailable. Task DONE labels and legacy tests cannot satisfy this gate.' },
  } };
}
export async function runVerification({ root, profile, output, executor = executeStep, snapshot = inputSnapshot }) {
  const directory = await claimOutput(root, output);
  const report = { schemaVersion: '1.0.0', scope: 'NECROMANCE_DEVELOPMENT_VERIFICATION_NOT_GAME_COMPLETION',
    profile, rulesetVersion: JSON.parse(await readFile(resolve(root, 'docs/design/necromance-reframe/agent-tasks.json'), 'utf8')).rulesetVersion, startedAt: new Date().toISOString(), nodeVersion: process.version,
    selectedSteps: PROFILES[profile], steps: [], diagnostics: [], notExecuted: structuredClone(NOT_EXECUTED) };
  let exitCode = profile === 'game' ? 3 : 1;
  try {
    report.inputs = await snapshot(root);
    if (profile === 'game') report.diagnostics.push(diagnostic('CAPABILITY_UNAVAILABLE', '$.gates.game', 'New-rules game completion cannot be evaluated by NB1 commands', NOT_EXECUTED.flatMap(c => c.tasks)));
    for (const id of PROFILES[profile]) {
      if (report.diagnostics.length) { report.steps.push({ id, status: 'NOT_EXECUTED', reason: 'A prerequisite step failed; no success is inferred.' }); continue; }
      const step = STEPS[id], logs = resolve(directory, id);
      await mkdir(logs);
      const execution = await executor(root, step, logs);
      const stdout = await readFile(resolve(logs, 'stdout.txt'), 'utf8'), stderr = await readFile(resolve(logs, 'stderr.txt'), 'utf8');
      const diagnostics = inspectResult(step, execution, stdout, stderr, id);
      if (!diagnostics.length && step.evidence === 'combat1000') {
        try { await verifyCombatArtifact(logs, JSON.parse(stdout)); } catch (e) { diagnostics.push(diagnostic('INVALID_COMBAT_ARTIFACT', '$.steps.' + id, e.message)); }
      }
      if (!diagnostics.length && step.evidence === 'openingProgress') {
        try { await verifyOpeningArtifact(logs, JSON.parse(stdout)); } catch (e) { diagnostics.push(diagnostic('INVALID_OPENING_ARTIFACT', '$.steps.' + id, e.message)); }
      }
      if (!diagnostics.length && step.evidence === 'storyReachability') {
        try { await verifyStoryArtifact(logs, JSON.parse(stdout)); } catch (e) { diagnostics.push(diagnostic('INVALID_STORY_ARTIFACT', '$.steps.' + id, e.message)); }
      }
      if (!diagnostics.length && step.evidence === 'regionalAudit') {
        try { await verifyRegionalArtifact(logs, JSON.parse(stdout)); } catch (e) { diagnostics.push(diagnostic('INVALID_REGIONAL_ARTIFACT', '$.steps.' + id, e.message)); }
      }
      report.steps.push({ id, status: diagnostics.length ? 'FAILED' : 'PASSED', command: [step.executable, ...step.args], ...execution,
        logs: Object.fromEntries([['stdout', stdout], ['stderr', stderr]].map(([name, bytes]) => [name, { path: id + '/' + name + '.txt', sha256: sha(bytes) }])) });
      report.diagnostics.push(...diagnostics);
    }
    if (['lifecycle', 'command', 'form', 'nb2', 'opening', 'story'].includes(profile) && report.steps.some(s => s.id === 'lifecycle-tests' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'acquisition-save-runtime');
    if (['command', 'form', 'nb2', 'opening', 'story', 'tactical-ui'].includes(profile) && report.steps.some(s => s.id === 'command-tests' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'combat-runtime');
    if (['form', 'nb2', 'opening', 'story', 'tactical-ui'].includes(profile) && report.steps.some(s => s.id === 'form-tests' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'form-runtime');
    if (['nb2', 'opening', 'story', 'tactical-ui'].includes(profile) && report.steps.some(s => s.id === 'combat-1000' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'combat-1000');
    if (['opening', 'story'].includes(profile) && ['opening-tests', 'opening-progress'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'opening-runtime');
    if (profile === 'story' && ['story-engine-tests', 'story-runtime-tests', 'story-export-tests', 'execution-contract-tests', 'story-reachability'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'playable-narrative');
    if (['opening-ui', 'tactical-ui', 'presentation-ui'].includes(profile) && report.steps.some(s => s.id === 'opening-ui-tests' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'opening-ui');
    if (profile === 'journey-rewards' && ['opening-tests', 'results-ui-tests'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'journey-reward-cycle');
    if (profile === 'story-form' && ['campaign-entry-tests', 'form-tests', 'story-form-ui-tests'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'story-form-learning');
    if (profile === 'tactical-ui' && ['opening-ui-tests', 'tactical-ui-tests'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'tactical-ui');
    if (profile === 'presentation-ui' && report.steps.some(s => s.id === 'presentation-ui-tests' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'presentation-ui');
    if (profile === 'presentation-ui' && report.steps.some(s => s.id === 'late-combat-ui-tests' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'late-combat-ui');
    if (['natural-play-browser', 'supply-contact'].includes(profile) && report.steps.some(s => s.id === 'natural-play-browser' && s.status === 'PASSED')) report.notExecuted = report.notExecuted.filter(c => c.id !== 'natural-play-browser');
    if (['supply', 'opening-world', 'supply-contact'].includes(profile) && ['supply-tests', 'supply-audit'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'supply-runtime');
    if (['opening-world', 'supply-contact'].includes(profile) && ['opening-world-tests', 'opening-world-audit', 'opening-world-ui'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'opening-world-runtime');
    if (profile === 'supply-contact' && ['opening-world-tests', 'opening-world-ui', 'natural-play-browser', 'execution-contract-tests'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'opening-supply-contact');
    if (profile === 'regional' && ['regional-tests', 'regional-audit', 'execution-contract-tests'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'regional-expedition-audit');
    if (profile === 'campaign-entry' && ['campaign-entry-tests', 'campaign-entry-audit', 'execution-contract-tests', 'opening-ui-tests'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => !['campaign-city-entry', 'campaign-city-and-ridge', 'campaign-fort', 'campaign-temple', 'campaign-basin', 'campaign-gateway', 'campaign-forest', 'campaign-castle-gate', 'campaign-throne-approach', 'campaign-finale', 'campaign-commander-duel', 'campaign-pacing-trace'].includes(c.id));
    if (profile === 'display' && ['legacy-ui-tests', 'display-baselines'].every(id => report.steps.some(s => s.id === id && s.status === 'PASSED'))) report.notExecuted = report.notExecuted.filter(c => c.id !== 'display-baseline');
    const after = await snapshot(root);
    if (report.inputs.digest !== after.digest) report.diagnostics.push(diagnostic('VERIFICATION_INPUT_DRIFT', '$.inputs', 'Source, plan or test inputs changed during the run'));
    Object.assign(report, completion(profile, report.steps));
    if (report.diagnostics.length) { report.passed = false; if (profile === 'nb1') report.gates.nb1.status = 'FAILED'; if (profile === 'nb2') report.gates.nb2.status = 'FAILED'; if (profile === 'opening') report.gates.opening.status = 'FAILED'; if (profile === 'story') report.gates.story.status = 'FAILED'; if (profile === 'display') report.gates.display.status = 'FAILED'; if (profile === 'opening-ui') report.gates.openingUi.status = 'FAILED'; if (profile === 'tactical-ui') report.gates.tacticalUi.status = 'FAILED'; if (profile === 'presentation-ui') { report.gates.presentationUi.status = 'FAILED'; report.gates.lateCombatUi.status = 'FAILED'; } if (profile === 'natural-play-browser') report.gates.naturalPlayBrowser.status = 'FAILED'; if (profile === 'supply') report.gates.supply.status = 'FAILED'; if (['opening-world', 'supply-contact'].includes(profile)) report.gates.openingWorld.status = 'FAILED'; if (profile === 'supply-contact') report.gates.supplyContact.status = 'FAILED'; if (profile === 'regional') report.gates.regional.status = 'FAILED'; if (profile === 'campaign-entry') { report.gates.campaignEntry.status = 'FAILED'; report.gates.campaignCityAndRidge.status = 'FAILED'; report.gates.campaignFort.status = 'FAILED'; report.gates.campaignTemple.status = 'FAILED'; report.gates.campaignBasin.status = 'FAILED'; report.gates.campaignGateway.status = 'FAILED'; report.gates.campaignForest.status = 'FAILED'; report.gates.campaignCastleGate.status = 'FAILED'; report.gates.campaignThroneApproach.status = 'FAILED'; report.gates.campaignFinale.status = 'FAILED'; report.gates.campaignCommanderDuel.status = 'FAILED'; report.gates.campaignPacingTrace.status = 'FAILED'; } }
    if (report.passed) exitCode = 0;
  } catch (e) {
    exitCode = 1;
    report.diagnostics.push(diagnostic('VERIFICATION_RUN_FAILED', '$', e.message));
    for (const id of PROFILES[profile]) if (!report.steps.some(s => s.id === id)) report.steps.push({ id, status: 'NOT_EXECUTED', reason: 'Run interrupted before a verifiable result.' });
    Object.assign(report, completion(profile, []));
  }
  report.finishedAt = new Date().toISOString(); report.exitCode = exitCode;
  await writeFile(resolve(directory, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  return { report, directory, exitCode };
}
