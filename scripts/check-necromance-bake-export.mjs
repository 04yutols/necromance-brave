import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { sha } from './lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'nb-bake-export-'));
try {
  const input = 'docs/specs/examples/necromance_authoring_ch01.json', output = join(temporary, 'package.json');
  const invoke = (...args) => spawnSync(process.execPath, ['scripts/bake-necromance-authoring.mjs', '--input', input, '--output', output, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 });
  const create = invoke(); assert.equal(create.status, 0, create.stderr); assert.equal(JSON.parse(create.stdout).wrote, true);
  const original = await readFile(output), repeat = invoke(); assert.equal(repeat.status, 0, repeat.stderr); assert.equal(JSON.parse(repeat.stdout).wrote, false);
  assert.deepEqual(await readFile(output), original);
  const check = invoke('--check'); assert.equal(check.status, 0, check.stderr);
  const modified = JSON.parse(original); modified.definition.foundation.protagonist.stats.atk++;
  await writeFile(output, JSON.stringify(modified));
  const rejection = invoke('--check'); assert.equal(rejection.status, 1); assert.equal(JSON.parse(rejection.stderr).code, 'AUTHORING_EXPORT_FAILED');
  const overwrite = invoke(); assert.equal(overwrite.status, 1); assert.equal(JSON.parse(overwrite.stderr).code, 'AUTHORING_EXPORT_FAILED');
  assert.equal((JSON.parse(await readFile(output))).definition.foundation.protagonist.stats.atk, modified.definition.foundation.protagonist.stats.atk);
  console.log(JSON.stringify({ passed: true, scope: 'ISOLATED_AUTHORING_FILE_EXPORT_NOT_GAME_SAVE', input, inputSha256: sha(await readFile(new URL('../' + input, import.meta.url))),
    artifactSha256: sha(original), checks: ['create', 'same-input-byte-replay', 'check', 'modified-check-rejected', 'different-existing-output-preserved'] }));
} catch (error) {
  console.error(JSON.stringify({ code: 'BAKE_EXPORT_CHECK_FAILED', severity: 'ERROR', path: '$', ruleId: 'GOV-04', relatedIds: [], message: error.message, repairHint: 'Inspect the isolated bake CLI and its authoritative inputs.' }));
  process.exitCode = 1;
} finally { await rm(temporary, { recursive: true, force: true }); }
