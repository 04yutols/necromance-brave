import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { startSseServer } from '../server.js';
import { NecromanceAuthoring as A, NECROMANCE_AUTHORING_MANIFEST as M, NecromanceContractError } from '@necromance/cardinal-engine';
import { decodeLocalSave } from '@necromance/core-runtime/dist/store/LocalSaveCodec.js';
import { decodeWorldSave } from '@necromance/core-runtime/dist/world/WorldSaveCodec.js';
import { callCardinalTool as call, readCardinalResource } from '../index.js';
import { TOOL_DEFINITIONS } from '../toolDefinitions.js';
const inputPath = new URL('../../../../docs/specs/examples/necromance_authoring_ch01.json', import.meta.url).pathname;
const input = () => JSON.parse(readFileSync(inputPath, 'utf8'));
const entry = new URL('../index.js', import.meta.url).pathname;
const base = { authoringVersion: '1.0.0' };
const view = () => ({ viewerId: 'P', knownFacts: [], completedEvents: [], observedResultIds: [], deployedIds: [], dispersedIds: [] });

test('public authoring schemas, dispatch, canonical engine output and resources agree', async () => {
  for (const t of M.tools) assert.deepEqual(TOOL_DEFINITIONS.find(d => d.name === t.name), t);
  const compiled = await call('cardinal_compile_necromance_authoring', { ...base, intent: input() });
  assert.deepEqual(compiled, A.compile(input()));
  const baked = await call('cardinal_bake_necromance_authoring', { ...base, compiled }); assert.deepEqual(baked, A.bake(compiled));
  assert.deepEqual(await call('cardinal_validate_necromance_authoring', { ...base, artifact: baked }), A.validate(baked));
  assert.deepEqual(await call('cardinal_project_necromance_narrative', { ...base, package: baked, view: view() }), A.project(baked, view()));
  for (const r of M.resources) { const value: any = readCardinalResource(r.uri); assert.equal(value.authoringVersion, '1.0.0'); assert.equal(value.gameRuntimeAvailable, false); }
  assert.throws(() => readCardinalResource('cardinal://necromance-authoring/v99/contract'), /UNSUPPORTED_AUTHORING_VERSION/);
  await assert.rejects(call('cardinal_compile_necromance_authoring', { ...base, authoringVersion: '99', intent: input() }), /UNSUPPORTED_AUTHORING_VERSION/);
  await assert.rejects(call('cardinal_compile_necromance_authoring', { ...base, intent: input(), extra: true }), /INVALID_AUTHORING_ARGUMENTS/);
  await assert.rejects(call('cardinal_bake_floor_package', { floor: 1, authoringVersion: '1.0.0' }), /AUTHORING_CONTRACT_ONLY/);
});

test('CLI and actual SDK stdio share compilation, baking, projection, diagnostics and output-schema validation', async () => {
  const cli = spawnSync(process.execPath, [entry, '--call', 'cardinal_compile_necromance_authoring', JSON.stringify({ ...base, intent: input() })], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr); assert.deepEqual(JSON.parse(cli.stdout), A.compile(input()));
  const client = new Client({ name: 'authoring-pipeline-test', version: '1' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], stderr: 'pipe' }));
    const listed = (await client.listTools()).tools; assert.equal(listed.length, 19);
    const compiled = await client.callTool({ name: 'cardinal_compile_necromance_authoring', arguments: { ...base, intent: input() } });
    assert.deepEqual(compiled.structuredContent, A.compile(input()));
    const baked = await client.callTool({ name: 'cardinal_bake_necromance_authoring', arguments: { ...base, compiled: compiled.structuredContent } });
    assert.deepEqual(baked.structuredContent, A.bake(A.compile(input())));
    const validated = await client.callTool({ name: 'cardinal_validate_necromance_authoring', arguments: { ...base, artifact: baked.structuredContent } });
    assert.equal((validated.structuredContent as any).valid, true);
    const projected = await client.callTool({ name: 'cardinal_project_necromance_narrative', arguments: { ...base, package: baked.structuredContent, view: view() } });
    assert.deepEqual(projected.structuredContent, A.project(baked.structuredContent, view()));
    for (const r of M.resources) { const result = await client.readResource({ uri: r.uri }); assert.ok('text' in result.contents[0]); assert.deepEqual(JSON.parse(result.contents[0].text), readCardinalResource(r.uri)); }
    const corrupt: any = structuredClone(baked.structuredContent); corrupt.definition.foundation.protagonist.stats.atk++;
    const bad = await client.callTool({ name: 'cardinal_validate_necromance_authoring', arguments: { ...base, artifact: corrupt } }); assert.equal(bad.isError, true);
    assert.equal(JSON.parse((bad.content as { text: string }[])[0].text).code, 'AUTHORING_ARTIFACT_DRIFT');
  } finally { await client.close(); }
});

test('isolated exporter is deterministic, checks without rewriting, refuses stale output and never writes invalid input', () => {
  const directory = mkdtempSync(join(tmpdir(), 'necromance-authoring-')), output = join(directory, 'pack.json');
  const script = new URL('../../../../scripts/bake-necromance-authoring.mjs', import.meta.url).pathname;
  const run = (source = inputPath, target = output, extra: string[] = []) => spawnSync(process.execPath, [script, '--input', source, '--output', target, ...extra], { encoding: 'utf8' });
  try {
    const exported = run(); assert.equal(exported.status, 0, exported.stderr); const bytes = readFileSync(output, 'utf8'); assert.deepEqual(JSON.parse(bytes), A.bake(A.compile(input())));
    assert.equal(JSON.parse(run().stdout).wrote, false); assert.equal(run(inputPath, output, ['--check']).status, 0);
    const badPath = join(directory, 'bad-input.json'), bad = input(); bad.narrative[0].usesFacts = ['NB_FACT_WATCHER_IDENTITY']; writeFileSync(badPath, JSON.stringify(bad));
    const refusedOutput = join(directory, 'refused.json'); assert.notEqual(run(badPath, refusedOutput).status, 0); assert.equal(existsSync(refusedOutput), false);
    const changedPath = join(directory, 'changed.json'), changed = input(); changed.narrative[0].text += ' 道を調べる。'; writeFileSync(changedPath, JSON.stringify(changed));
    assert.notEqual(run(changedPath).status, 0); assert.equal(readFileSync(output, 'utf8'), bytes);
    assert.notEqual(run(changedPath, output, ['--check']).status, 0);
    const publicPath = new URL('../../../../packages/ui-client/public/authoring-refused.json', import.meta.url).pathname;
    assert.notEqual(run(inputPath, publicPath).status, 0); assert.equal(existsSync(publicPath), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('baked and compiled authoring definitions are refused by both existing save readers without input mutation', () => {
  for (const artifact of [A.compile(input()), A.bake(A.compile(input()))]) for (const decode of [decodeLocalSave, decodeWorldSave]) {
    const before = structuredClone(artifact); assert.throws(() => decode(artifact)); assert.deepEqual(artifact, before);
  }
  const bad: any = input(); bad.foundation.undead[0].origin = { kind: 'HERO_SOUL', sourceId: 'SOUL' };
  assert.throws(() => A.compile(bad), NecromanceContractError);
});

test('SDK SSE uses the same authoring output schemas and ability presentation resource', async () => {
  const http = await startSseServer(call, 0), port = (http.address() as { port: number }).port;
  const client = new Client({ name: 'authoring-sse-test', version: '1' });
  try {
    await client.connect(new SSEClientTransport(new URL(`http://127.0.0.1:${port}/sse`))); await client.listTools();
    const compiled = await client.callTool({ name: 'cardinal_compile_necromance_authoring', arguments: { ...base, intent: input() } });
    assert.deepEqual(compiled.structuredContent, A.compile(input()));
    const baked = await client.callTool({ name: 'cardinal_bake_necromance_authoring', arguments: { ...base, compiled: compiled.structuredContent } });
    assert.deepEqual(baked.structuredContent, A.bake(A.compile(input())));
    const resource = await client.readResource({ uri: 'cardinal://necromance-authoring/v1/ability-presentation' });
    assert.ok('text' in resource.contents[0]); assert.equal(JSON.parse(resource.contents[0].text).data.entries.length, 18);
  } finally { await client.close(); http.closeAllConnections(); await new Promise<void>((resolve, reject) => http.close(error => error ? reject(error) : resolve())); }
});
