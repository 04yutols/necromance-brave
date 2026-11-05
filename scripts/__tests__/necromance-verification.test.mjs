import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseOptions, PROFILES, STEPS, completion, claimOutput, executeStep, inspectResult, runVerification, inputSnapshot } from '../lib/necromance-verification.mjs';
import { sha } from '../lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
const ok = { exitCode: 0, signal: null, timedOut: false, launchError: null, elapsedMs: 1 };
const tap = 'TAP version 13\n# tests 3\n# pass 3\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
const isolated = async run => {
  const base = await mkdtemp(join(tmpdir(), 'nb-verification-test-'));
  try { return await run(base); } finally { await rm(base, { recursive: true, force: true }); }
};
const successful = async (_root, step, logs) => {
  await writeFile(join(logs, 'stdout.txt'), step.format === 'tap' ? tap : JSON.stringify({ passed: true }));
  await writeFile(join(logs, 'stderr.txt'), ''); return ok;
};
const snapshot = async () => ({ files: { fixture: 'a'.repeat(64) }, digest: 'b'.repeat(64) });

test('options require explicit known profile and output, reject duplicates and shell text', () => {
  assert.deepEqual(parseOptions(['--profile', 'bake', '--output', 'dist/necromance-verification/one']), { profile: 'bake', output: 'dist/necromance-verification/one' });
  assert.deepEqual(parseOptions(['--list']), { list: true });
  for (const args of [[], ['--profile', 'legacy'], ['--profile', 'nb1'], ['--output'], ['--list', '--profile', 'nb1'], ['--profile', 'audit;exit 0', '--output', 'x'], ['--list', '--list'], ['--profile', 'audit', '--output', '--list']]) assert.throws(() => parseOptions(args));
});
test('profile closure builds in order and excludes old full battle suites', () => {
  for (const [profile, steps] of Object.entries(PROFILES)) {
    if (profile === 'game') { assert.deepEqual(steps, []); continue; }
    assert.deepEqual(steps.slice(0, 5), ['plan', 'build-engine', 'build-runtime', 'build-mcp', 'provenance']);
    assert.equal(new Set(steps).size, steps.length);
    assert.ok(steps.every(id => STEPS[id]));
    assert.ok(steps.every(id => !STEPS[id].args.some(a => /balance\.test|audit-campaign|audit-combat/.test(a))));
  }
  for (const group of ['generation', 'contract', 'bake', 'audit']) assert.ok(PROFILES[group].every(id => PROFILES.nb1.includes(id)));
});
test('new output directories refuse reuse, protected repo paths and symlinks', async () => isolated(async base => {
  const target = join(base, 'one'); await claimOutput(root, target);
  await writeFile(join(target, 'sentinel'), 'old');
  await assert.rejects(claimOutput(root, target), /EEXIST/);
  assert.equal(await readFile(join(target, 'sentinel'), 'utf8'), 'old');
  await assert.rejects(claimOutput(root, resolve(root, 'docs/design/necromance-reframe/evidence/new-run')), /Output|Repository/);
  const real = join(base, 'real'); await mkdir(real); await symlink(real, join(base, 'alias'));
  await assert.rejects(claimOutput(root, join(base, 'alias/run')), /symlink/);
}));
test('even a repository in tmp cannot write into its evidence namespace', async () => isolated(async base => {
  await assert.rejects(claimOutput(base, 'docs/evidence/run'), /Repository/);
  const output = await claimOutput(base, 'dist/necromance-verification/run');
  assert.ok(output.endsWith('/dist/necromance-verification/run'));
}));
test('JSON result must affirm success even with zero exit', () => {
  assert.deepEqual(inspectResult({ format: 'json' }, ok, '{"passed":true}', '', 'a'), []);
  for (const bytes of ['{"passed":false}', '{}', 'log\n{"passed":true}', 'null']) assert.equal(inspectResult({ format: 'json' }, ok, bytes, '', 'a').length, 1);
});
test('nonzero, signal, timeout and launch failures retain child diagnostics', () => {
  for (const execution of [{ ...ok, exitCode: 7 }, { ...ok, signal: 'SIGTERM' }, { ...ok, timedOut: true }, { ...ok, launchError: 'ENOENT' }]) {
    const d = inspectResult({}, execution, '', '{"code":"SOURCE_DRIFT","path":"$.input"}', 'provenance');
    assert.equal(d.length, 2); assert.equal(d[1].detail.code, 'SOURCE_DRIFT');
    for (const key of ['code', 'severity', 'path', 'ruleId', 'relatedIds', 'message', 'repairHint']) assert.ok(Object.hasOwn(d[0], key));
  }
});
test('empty, partial, skipped or cancelled test suites cannot satisfy a step', () => {
  assert.deepEqual(inspectResult({ format: 'tap' }, ok, tap, '', 'tests'), []);
  for (const text of ['', tap.replace('# tests 3', '# tests 0'), tap.replace('# skipped 0', '# skipped 1'), tap.replace('# pass 3', '# pass 2'), tap.replace('# cancelled 0', '# cancelled 1')]) assert.equal(inspectResult({ format: 'tap' }, ok, text, '', 'tests')[0].code, 'VERIFICATION_INCOMPLETE_TESTS');
});
test('a successful subset or legacy result never satisfies the NB1 or game gate', () => {
  const steps = PROFILES.nb1.map(id => ({ id, status: 'PASSED' }));
  assert.equal(completion('nb1', steps).gates.nb1.status, 'PASSED');
  assert.equal(completion('nb1', steps).gates.game.status, 'NOT_READY');
  assert.equal(completion('nb1', steps.slice(1)).passed, false);
  assert.equal(completion('nb1', steps.map(s => ({ ...s, id: 'legacy' }))).passed, false);
  assert.equal(completion('generation', PROFILES.generation.map(id => ({ id, status: 'PASSED' }))).gates.nb1.status, 'NOT_EVALUATED');
});
test('runner persists ordered results, log hashes and scope on success', async () => isolated(async base => {
  const r = await runVerification({ root, profile: 'nb1', output: join(base, 'run'), executor: successful, snapshot });
  assert.equal(r.exitCode, 0); assert.equal(r.report.gates.nb1.status, 'PASSED'); assert.equal(r.report.gates.game.status, 'NOT_READY');
  assert.ok(r.report.notExecuted.some(c => c.id === 'combat-1000' && c.status === 'NOT_EXECUTED'));
  assert.deepEqual(JSON.parse(await readFile(join(r.directory, 'report.json'), 'utf8')), r.report);
  for (const step of r.report.steps) for (const log of Object.values(step.logs)) assert.equal(sha(await readFile(join(r.directory, log.path))), log.sha256);
}));
test('runner stops after failure and marks every dependent selection unexecuted', async () => isolated(async base => {
  let invoked = 0;
  const r = await runVerification({ root, profile: 'nb1', output: join(base, 'run'), snapshot, executor: async (root, step, logs) => {
    invoked++; await successful(root, step, logs); return { ...ok, exitCode: 23 };
  } });
  assert.equal(invoked, 1); assert.equal(r.exitCode, 1); assert.equal(r.report.steps[0].exitCode, 23);
  assert.ok(r.report.steps.slice(1).every(s => s.status === 'NOT_EXECUTED')); assert.equal(r.report.gates.nb1.status, 'FAILED');
}));
test('input drift and runtime exceptions persist failed reports rather than success', async () => isolated(async base => {
  let calls = 0;
  const drift = await runVerification({ root, profile: 'generation', output: join(base, 'drift'), executor: successful, snapshot: async () => ({ digest: String(calls++) }) });
  assert.equal(drift.exitCode, 1); assert.equal(drift.report.passed, false); assert.equal(drift.report.diagnostics[0].code, 'VERIFICATION_INPUT_DRIFT');
  const crash = await runVerification({ root, profile: 'nb1', output: join(base, 'crash'), snapshot, executor: async () => { throw new Error('cannot launch'); } });
  assert.equal(crash.exitCode, 1); assert.equal(crash.report.gates.nb1.status, 'FAILED'); assert.ok(crash.report.steps.every(s => s.status === 'NOT_EXECUTED'));
}));
test('unavailable game profile never invokes builds and exits distinctly', async () => isolated(async base => {
  const r = await runVerification({ root, profile: 'game', output: join(base, 'run'), snapshot, executor: async () => { assert.fail('No legacy fallback'); } });
  assert.equal(r.exitCode, 3); assert.equal(r.report.passed, false); assert.equal(r.report.diagnostics[0].code, 'CAPABILITY_UNAVAILABLE');
}));
test('real child process captures logs and nonzero exit without shell evaluation', async () => isolated(async base => {
  const dir = join(base, 'child'); await mkdir(dir);
  const result = await executeStep(root, { executable: 'node', args: ['-e', 'process.stdout.write("out");process.stderr.write("err");process.exitCode=9'] }, dir);
  assert.equal(result.exitCode, 9); assert.equal(await readFile(join(dir, 'stdout.txt'), 'utf8'), 'out'); assert.equal(await readFile(join(dir, 'stderr.txt'), 'utf8'), 'err');
}));
test('real CLI list/request failures are machine-readable and do not run work', () => {
  const cli = (...args) => spawnSync(process.execPath, ['scripts/verify-necromance.mjs', ...args], { cwd: root, encoding: 'utf8' });
  const list = cli('--list'); assert.equal(list.status, 0); assert.ok(JSON.parse(list.stdout).profiles.nb1);
  const bad = cli('--profile', 'legacy'); assert.equal(bad.status, 2); assert.equal(bad.stdout, ''); assert.equal(JSON.parse(bad.stderr).diagnostics[0].code, 'INVALID_VERIFICATION_REQUEST');
});
test('run inputs include gate code, selected tests, docs, plan and lock', async () => {
  const s = await inputSnapshot(root);
  for (const path of ['scripts/verify-necromance.mjs', 'scripts/lib/necromance-verification.mjs', 'scripts/__tests__/necromance-verification.test.mjs', 'packages/cardinal-mcp/src/__tests__/necromance-api.test.ts', 'package-lock.json', 'docs/design/necromance-reframe/agent-tasks.json']) assert.equal(s.files[path], sha(await readFile(resolve(root, path))));
});

test('NB2 completion requires its runtime tests, execution contracts, full audit and remains distinct from game completion', () => {
  const steps = PROFILES.nb2.map(id => ({ id, status: 'PASSED' }));
  assert.equal(completion('nb2', steps).gates.nb2.status, 'PASSED'); assert.equal(completion('nb2', steps).gates.game.status, 'NOT_READY');
  assert.equal(completion('nb2', steps.filter(s => s.id !== 'combat-1000')).passed, false);
  assert.ok(PROFILES.nb2.includes('execution-contract-tests')); assert.ok(PROFILES.nb2.includes('form-tests'));
});
test('combat evidence rejects a successful smoke run, missing trials, weakened criteria, duplicated records or incomplete comparisons', async () => {
  const { validCombatEvidence } = await import('../lib/necromance-verification.mjs');
  const minima = { INTRO_SOLO: .95, NORMAL_ONE: .70, NORMAL_TWO: .90, NORMAL_THREE: .95, ELITE: .60, RESCUE: .60, STATUS: .60, CHAIN: .60, FORM_HELD: .60, FORM_USED: .60 };
  const value = { scope: 'NECROMANCE_RUNTIME_COMBAT_AUDIT', contract: { version: 'NB2-COMBAT-AUDIT-1.0.0' }, passed: true, mode: 'FULL', trials: 1000, completedTrials: 1000, errors: 0, deterministicRepetitions: 2, comparisonTrials: 250,
    checks: Array.from({ length: 15 }, (_, i) => ({ id: 'C' + i, passed: true })), summaries: Object.entries(minima).map(([caseId, minWinRate]) => ({ caseId, trials: 100, wins: 100, winRate: 1, minWinRate })),
    recordSummaries: Object.keys(minima).flatMap(caseId => Array.from({ length: 100 }, (_, seed) => ({ caseId, seed }))), artifacts: { trials: { path: 'combat-artifacts/trials.json.gz', sha256: 'a'.repeat(64) } } };
  assert.equal(validCombatEvidence(value), true);
  for (const patch of [{ mode: 'SMOKE', trials: 10 }, { completedTrials: 999 }, { comparisonTrials: 0 }, { checks: [] }, { recordSummaries: Array.from({ length: 1000 }, () => value.recordSummaries[0]) }, { summaries: value.summaries.map(s => ({ ...s, minWinRate: 0 })) }]) assert.equal(validCombatEvidence({ ...value, ...patch }), false);
  assert.equal(inspectResult({ format: 'json', evidence: 'combat1000' }, ok, '{"passed":true}', '', 'combat-1000')[0].code, 'INCOMPLETE_COMBAT_EVIDENCE');
});
