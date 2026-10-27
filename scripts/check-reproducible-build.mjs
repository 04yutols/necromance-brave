import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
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
  const artifacts = {};
  for (const name of ['cardinal-engine','core-runtime','sync-server','cardinal-mcp','ui-client']) Object.assign(artifacts, await tree(`packages/${name}/dist`));
  return artifacts;
}
if (!process.env.npm_execpath) throw new Error('Run npm run check:reproducible');
const first = await build(), second = await build();
if (JSON.stringify(first) !== JSON.stringify(second)) throw new Error('Consecutive build artifacts differ');
const result = { node: process.version, npm: process.env.npm_config_user_agent, lockSha256: hash(await readFile('package-lock.json')), artifactCount: Object.keys(first).length, artifacts: second, passed: true, scope: 'Two consecutive builds in the same environment; cross-OS byte identity is not asserted' };
await mkdir('.local', { recursive: true });
await writeFile('.local/build-artifacts.json', JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:true,artifactCount:result.artifactCount,lockSha256:result.lockSha256}));
