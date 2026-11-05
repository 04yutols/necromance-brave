import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
test('formal story export regenerates exactly, refuses reuse and detects altered exported prose', async () => {
  const base = await mkdtemp(resolve(tmpdir(), 'nb-story-export-')), output = resolve(base, 'bake');
  const run = (...args) => spawnSync(process.execPath, ['scripts/bake-necromance-story.mjs', ...args], { encoding: 'utf8' });
  try {
    const first = run('--output', output); assert.equal(first.status, 0); const report = JSON.parse(first.stdout); assert.equal(report.scenes, 22);
    assert.equal(run('--check', output).status, 0); assert.notEqual(run('--output', output).status, 0);
    const path = resolve(output, 'package.json'), pkg = JSON.parse(await readFile(path, 'utf8')); pkg.definition[0].title = '改変'; await writeFile(path, JSON.stringify(pkg));
    assert.notEqual(run('--check', output).status, 0);
    const forbidden = run('--output', 'docs/specs/necromance_unwanted_story_export'); assert.notEqual(forbidden.status, 0);
  } finally { await rm(base, { recursive: true, force: true }); }
});
