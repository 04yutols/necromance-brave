import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseOptions, PROFILES, STEPS, completion, claimOutput, executeStep, inspectResult, runVerification, inputSnapshot, validStoryEvidence, verifyStoryArtifact } from '../lib/necromance-verification.mjs';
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

test('opening gate requires real runtime tests and normal-command paths, while formal narrative and game remain separate', () => {
  const steps = PROFILES.opening.map(id => ({ id, status: 'PASSED' }));
  const result = completion('opening', steps);
  assert.equal(result.gates.opening.status, 'PASSED'); assert.equal(result.gates.game.status, 'NOT_READY');
  for (const id of ['opening-tests', 'opening-progress', 'execution-contract-tests']) assert.equal(completion('opening', steps.filter(s => s.id !== id)).passed, false);
  assert.equal(completion('nb2', PROFILES.nb2.map(id => ({ id, status: 'PASSED' }))).gates.opening.status, 'NOT_EVALUATED');
});
test('opening evidence refuses smoke, incomplete/duplicate paths, wrong versions, missing checkpoints and weakened limits', async () => {
  const { validOpeningEvidence } = await import('../lib/necromance-verification.mjs');
  const ids = ['SOLO_PASS', 'SOLO_MATERIAL', 'RESERVE_FIRST', 'ONE', 'TWO', 'THREE'], seeds = [0, 1, 2, 42, 101, 255, 65535, 4294967295];
  const value = { passed: true, scope: 'NORMAL_COMMAND_OPENING_PROGRESS_NOT_HUMAN_PLAY_REVIEW', mode: 'FULL', contract: { version: 'NB3-OPENING-PROGRESS-AUDIT-1.0.0', fullTrials: 48, repetitions: 2, perBattleCommandLimit: 300, pathCommandLimit: 500, seeds }, binding: { rulesetVersion: 'NB-OPENING-1.0.0' }, trials: 48, completedTrials: 48, errors: 0, deterministicRepetitions: 2,
    summaries: ids.map(caseId => ({ caseId, trials: 8, completed: 8 })),
    checks: ['complete-declared-paths', 'no-audit-or-progression-injection', 'all-guardians-unqualified', 'distinct-observation-and-contact', 'two-checkpoints-per-path'].map(id => ({ id, passed: true })),
    recordSummaries: ids.flatMap(caseId => seeds.map(seed => ({ caseId, seed, complete: true, terminalDigest: 'a'.repeat(64) }))), artifacts: { paths: { path: 'opening-artifacts/paths.json.gz', sha256: 'b'.repeat(64) } } };
  assert.equal(validOpeningEvidence(value), true);
  for (const patch of [{ mode: 'SMOKE', trials: 6 }, { completedTrials: 47 }, { binding: { rulesetVersion: 'NB-AUDIT-1.0.0' } }, { checks: [] }, { recordSummaries: Array.from({ length: 48 }, () => value.recordSummaries[0]) }, { contract: { ...value.contract, perBattleCommandLimit: 10000 } }]) assert.equal(validOpeningEvidence({ ...value, ...patch }), false);
  assert.equal(inspectResult({ format: 'json', evidence: 'openingProgress' }, ok, '{"passed":true}', '', 'opening-progress')[0].code, 'INCOMPLETE_OPENING_EVIDENCE');
});
test('opening artifact refuses corrupted bytes, summary drift and rehashed audit injection', async () => isolated(async base => {
  const { gzipSync } = await import('node:zlib'), { stable } = await import('../lib/necromance-provenance.mjs');
  const { verifyOpeningArtifact } = await import('../lib/necromance-verification.mjs');
  await mkdir(join(base, 'opening-artifacts'));
  const records = Array.from({ length: 48 }, () => ({ input: { rulesetVersion: 'NB-OPENING-1.0.0' }, complete: true, commands: [{ operation: { kind: 'OPENING_BEGIN' } }] }));
  const artifact = { passed: true, errors: 0, records };
  async function write(value) { const raw = JSON.stringify(value), bytes = gzipSync(raw); await writeFile(join(base, 'opening-artifacts/paths.json.gz'), bytes); return { ...value, traceDigest: sha(stable(value.records)), artifacts: { paths: { sha256: sha(bytes), rawSha256: sha(raw) } } }; }
  let summary = await write(artifact); await verifyOpeningArtifact(base, summary);
  await assert.rejects(verifyOpeningArtifact(base, { ...summary, passed: false }), /summary\/artifact/);
  await writeFile(join(base, 'opening-artifacts/paths.json.gz'), 'corrupt'); await assert.rejects(verifyOpeningArtifact(base, summary), /digest mismatch/);
  const changed = structuredClone(artifact); changed.records[0].commands.push({ operation: { kind: 'AUDIT_BATTLE_PROFILE' } }); summary = await write(changed);
  await assert.rejects(verifyOpeningArtifact(base, summary), /Incomplete or inconsistent/);
}));
test('story completion requires its formal engine/runtime/export/reachability and remains separate from the game gate', () => {
  const steps = PROFILES.story.map(id => ({ id, status: 'PASSED' }));
  assert.equal(completion('story', steps).gates.story.status, 'PASSED'); assert.equal(completion('story', steps).gates.game.status, 'NOT_READY');
  for (const id of ['story-engine-tests', 'story-runtime-tests', 'story-export-tests', 'story-reachability', 'execution-contract-tests']) assert.equal(completion('story', steps.filter(s => s.id !== id)).passed, false);
});
test('story evidence refuses smoke, missing display modes/scenes, duplicate paths and changed package binding', () => {
  const ids = ['SOLO_PASS', 'SOLO_MATERIAL', 'RESERVE_FIRST', 'ONE', 'TWO', 'THREE'], seeds = [0, 1, 2, 42, 101, 255, 65535, 4294967295], modes = ['NORMAL', 'FAST', 'SKIP'];
  const r = { passed: true, scope: 'REGISTERED_OPENING_NARRATIVE_REACHABILITY_NOT_FULL_CHAPTER_GAME', mode: 'FULL', contract: { version: 'NB3-STORY-AUDIT-1.0.0', fullPaths: 48, expectedScenes: 22, repetitions: 2, modes }, binding: { rulesetVersion: 'NB-NARRATIVE-1.0.0' }, packageDigest: 'a'.repeat(64),
    trials: 144, completedTrials: 144, errors: 0, deterministicRepetitions: 2, sceneIds: Array.from({ length: 22 }, (_, i) => 'S' + i),
    checks: ['complete-matrix', 'all-opening-scenes-reachable', 'display-modes-preserve-gameplay', 'normal-command-only', 'cursor-checkpoint-and-retry'].map(id => ({ id, passed: true })),
    recordSummaries: ids.flatMap(caseId => seeds.flatMap(seed => modes.map(mode => ({ caseId, seed, mode, complete: true, terminalDigest: 'b'.repeat(64), gameplayDigest: 'c'.repeat(64) })))), artifacts: { paths: { path: 'story-artifacts/paths.json.gz', sha256: 'd'.repeat(64) } } };
  assert.equal(validStoryEvidence(r), true);
  for (const patch of [{ mode: 'SMOKE' }, { completedTrials: 143 }, { sceneIds: r.sceneIds.slice(1) }, { recordSummaries: Array.from({ length: 144 }, () => r.recordSummaries[0]) }, { packageDigest: null }, { checks: [] }]) assert.equal(validStoryEvidence({ ...r, ...patch }), false);
  assert.equal(inspectResult({ format: 'json', evidence: 'storyReachability' }, ok, '{"passed":true}', '', 'story-reachability')[0].code, 'INCOMPLETE_STORY_EVIDENCE');
});
test('story artifact refuses corruption, rehashed audit commands, package and summary drift', async () => isolated(async base => {
  const { gzipSync } = await import('node:zlib'), { stable } = await import('../lib/necromance-provenance.mjs');
  await mkdir(join(base, 'story-artifacts'));
  const body = { kind: 'NECROMANCE_STORY_PACKAGE', definition: [{ id: 'SCENE' }] }, pkg = { ...body, digest: sha(stable(body)) };
  await writeFile(join(base, 'story-artifacts/package.json'), JSON.stringify(pkg));
  const record = { input: { rulesetVersion: 'NB-NARRATIVE-1.0.0', seed: 42 }, complete: true, mode: 'NORMAL', caseId: 'ONE', terminalDigest: 'a', gameplayDigest: 'b', commands: [{ operation: { kind: 'STORY_NEXT' } }] };
  const artifact = { passed: true, errors: 0, packageDigest: pkg.digest, sceneIds: ['SCENE'], records: Array.from({ length: 144 }, () => record) };
  async function write(value) { const raw = JSON.stringify(value), bytes = gzipSync(raw); await writeFile(join(base, 'story-artifacts/paths.json.gz'), bytes); return { ...value, recordSummaries: value.records.map(r => ({ caseId: r.caseId, seed: r.input.seed, mode: r.mode, complete: r.complete, terminalDigest: r.terminalDigest, gameplayDigest: r.gameplayDigest })), traceDigest: sha(stable(value.records)), artifacts: { paths: { sha256: sha(bytes), rawSha256: sha(raw) } } }; }
  let summary = await write(artifact); await verifyStoryArtifact(base, summary);
  await assert.rejects(verifyStoryArtifact(base, { ...summary, packageDigest: 'x' }), /summary\/artifact/);
  await writeFile(join(base, 'story-artifacts/paths.json.gz'), 'corrupt'); await assert.rejects(verifyStoryArtifact(base, summary), /digest mismatch/);
  const injected = structuredClone(artifact); injected.records[0].commands.push({ operation: { kind: 'AUDIT_BATTLE_PROFILE' } }); summary = await write(injected); await assert.rejects(verifyStoryArtifact(base, summary), /Incomplete or inconsistent/);
  summary = await write(artifact); pkg.definition[0].id = 'CHANGED'; await writeFile(join(base, 'story-artifacts/package.json'), JSON.stringify(pkg)); await assert.rejects(verifyStoryArtifact(base, summary), /package binding/);
}));
