import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertNoOrphanOutputs, REGISTRY_PATH } from './lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function tree(path) {
  const entries = await readdir(path, { withFileTypes: true }), result = {};
  for (const entry of entries.sort((a,b)=>a.name.localeCompare(b.name,'en'))) {
    const full = `${path}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(result, await tree(full));
    else result[full] = hash(await readFile(full));
  }
  return result;
}
async function build() {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Build failed');
  await assertNoOrphanOutputs(root);
  const artifacts = {};
  for (const name of ['cardinal-engine','core-runtime','sync-server','cardinal-mcp','ui-client']) Object.assign(artifacts, await tree(`packages/${name}/dist`));
  return artifacts;
}
if (!process.env.npm_execpath) throw new Error('Run npm run check:reproducible');
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--output' || !args[1])) throw new Error('Use --output FILE to preserve an earlier report');
const output = resolve(root, args[1] ?? '.local/build-artifacts.json');
const sourceFingerprint = async () => {
  const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'packages/', 'scripts/', 'docs/specs/', '.agents/skills/', 'AGENTS.md', 'package.json', 'package-lock.json', 'tsconfig.base.json'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (listed.status !== 0) throw new Error('Cannot enumerate build inputs');
  const paths = [...new Set(listed.stdout.split('\0').filter(p => p && !p.startsWith('docs/design/necromance-reframe/evidence/') && (p.startsWith('packages/') || p.startsWith('scripts/') || p.startsWith('docs/specs/') || p.startsWith('.agents/skills/') || ['AGENTS.md', 'package.json', 'package-lock.json', 'tsconfig.base.json'].includes(p))))].sort();
  return hash(JSON.stringify(await Promise.all(paths.map(async p => [p, hash(await readFile(resolve(root, p)))]))));
};
const inputDigest = await sourceFingerprint();
const first = await build(), second = await build();
if (JSON.stringify(first) !== JSON.stringify(second)) throw new Error('Consecutive build artifacts differ');
if (await sourceFingerprint() !== inputDigest) throw new Error('Build inputs changed during reproduction');
const result = { node: process.version, npm: process.env.npm_config_user_agent, inputDigest, provenanceRegistrySha256: hash(await readFile(resolve(root, REGISTRY_PATH))), lockSha256: hash(await readFile('package-lock.json')), artifactCount: Object.keys(first).length, artifacts: second, passed: true, scope: 'Two consecutive builds with stable inputs and no orphan backend code in the same environment; cross-OS byte identity is not asserted' };
await mkdir(resolve(output, '..'), { recursive: true });
await writeFile(output, JSON.stringify(result,null,2)+'\n', args.length ? { flag: 'wx' } : {});
console.log(JSON.stringify({passed:true,artifactCount:result.artifactCount,lockSha256:result.lockSha256,inputDigest,output}));
