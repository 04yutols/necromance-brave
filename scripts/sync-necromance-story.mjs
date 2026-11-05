import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), args = process.argv.slice(2);
if (args.length > 1 || args.some(a => a !== '--check')) throw new Error('Use --check or no arguments');
const check = args.includes('--check'), hash = v => createHash('sha256').update(v).digest('hex');
const registry = JSON.parse(await readFile(new URL('docs/specs/necromance_provenance_registry.json', root), 'utf8'));
const component = registry.components.find(c => c.id === 'narrative'), group = registry.copyGroups.find(c => c.id === 'narrative');
if (!component || !group) throw new Error('Explicit narrative provenance registration required');
for (const f of registry.originals) if (hash(await readFile(new URL(f.path, root))) !== f.sha256) throw new Error('Preserved original changed');
const files = Object.fromEntries(await Promise.all([...component.sourceFiles].sort().map(async path => [path, hash(await readFile(new URL(path, root)))])));
const provenance = { storyVersion: '1.0.0', scope: 'REGISTERED_OPENING_STORY_SOURCES_NOT_SAVE_OR_PROGRESS', files, digest: hash(JSON.stringify(files)) };
const outputs = Object.fromEntries(await Promise.all(Object.entries(group.copies).map(async ([name, path]) => [name, await readFile(new URL(path, root), 'utf8')])));
outputs[group.provenanceFile] = JSON.stringify(provenance, null, 2) + '\n';
if (!check) await mkdir(new URL(group.sourceDirectory + '/', root), { recursive: true });
for (const [name, content] of Object.entries(outputs)) {
  if (!check) await writeFile(new URL(group.sourceDirectory + '/' + name, root), content);
  else {
    if (await readFile(new URL(group.sourceDirectory + '/' + name, root), 'utf8') !== content) throw new Error('Stale narrative source: ' + name);
    if (JSON.stringify(JSON.parse(await readFile(new URL(group.builtDirectory + '/' + name, root), 'utf8'))) !== JSON.stringify(JSON.parse(content))) throw new Error('Stale narrative build: ' + name);
  }
}
console.log(JSON.stringify({ passed: true, scope: provenance.scope, check, digest: provenance.digest, files: Object.keys(files).length }));
