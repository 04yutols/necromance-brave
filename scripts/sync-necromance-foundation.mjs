import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const output = new URL('packages/cardinal-engine/src/generated/necromance/', root);
const check = process.argv.includes('--check');
const hash = value => createHash('sha256').update(value).digest('hex');
const sourceDirectory = 'packages/cardinal-engine/src/necromance/';
const sources = (await readdir(new URL(sourceDirectory, root))).filter(p => p.endsWith('.ts')).sort().map(p => sourceDirectory + p);
sources.push(...['scaling/CardinalFloorScaler.ts', 'scaling/CardinalProgressionRules.ts', 'naming/SyllableNameGenerator.ts', 'text/NarrativeGovernance.ts', 'prng/SeededPRNG.ts', 'floors/CanonicalDigest.ts'].map(p => 'packages/cardinal-engine/src/' + p));
sources.push('docs/specs/cardinal_procedural_generators_config.json', 'docs/specs/necromance_foundation_manifest.json');
sources.push('scripts/sync-necromance-foundation.mjs');
const files = Object.fromEntries(await Promise.all(sources.sort().map(async path => [path, hash(await readFile(new URL(path, root)))])));
const provenance = { foundationVersion: '1.0.0', source: 'SOURCE_RULES_AND_EXPLICIT_MANIFEST', files, digest: hash(JSON.stringify(files)) };
const outputs = { 'manifest.json': await readFile(new URL('docs/specs/necromance_foundation_manifest.json', root), 'utf8'), 'provenance.json': JSON.stringify(provenance, null, 2) + '\n' };
if (!check) await mkdir(output, { recursive: true });
for (const [name, content] of Object.entries(outputs)) {
  const path = new URL(name, output);
  if (check) {
    if (await readFile(path, 'utf8') !== content) throw new Error(`Necromance foundation copy or provenance is stale: ${name}`);
    const built = new URL('packages/cardinal-engine/dist/generated/necromance/' + name, root);
    if (JSON.stringify(JSON.parse(await readFile(built, 'utf8'))) !== JSON.stringify(JSON.parse(content))) throw new Error(`Built necromance foundation is stale: ${name}`);
  } else await writeFile(path, content);
}
console.log(JSON.stringify({ scope: 'NECROMANCE_FOUNDATION_PROVENANCE_ONLY', passed: true, check, files: sources.length, digest: provenance.digest }));
