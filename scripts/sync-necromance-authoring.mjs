import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), check = process.argv.includes('--check');
const hash = v => createHash('sha256').update(v).digest('hex');
const copies = { 'catalog.json': 'docs/specs/necromance_authoring_catalog.json', 'abilities.json': 'docs/specs/necromance_ability_presentation.json',
  'bindings.json': 'docs/specs/necromance_authoring_bindings.json', 'manifest.json': 'docs/specs/necromance_authoring_manifest.json' };
const directory = 'packages/cardinal-engine/src/authoring/necromance/';
const references = ['abyss-chapter-design.md', 'party-growth-balance-design.md', 'growth-skill-design.md', 'transformation-soul-cost-design.md', 'world-time-events-design.md', 'sources/manifest.json', 'sources/00-character-overview.md', 'sources/33-world-and-overall-plot.md', 'sources/35-part-one-lore.md', 'sources/36-part-one-plot.md'].map(p => 'docs/design/necromance-reframe/' + p);
const sourceManifest = JSON.parse(await readFile(new URL('docs/design/necromance-reframe/sources/manifest.json', root), 'utf8'));
for (const f of sourceManifest.files) if (hash(await readFile(new URL('docs/design/necromance-reframe/sources/' + f.savedAs, root))) !== f.sha256) throw new Error('Original world source changed: ' + f.savedAs);
const sources = [...Object.values(copies), ...references, ...(await readdir(new URL(directory, root))).filter(p => p.endsWith('.ts')).map(p => directory + p),
  'docs/specs/necromance_legacy_skill_ledger.json', 'docs/specs/necromance_save_event_contract.json', 'docs/specs/necromance_mcp_manifest.json',
  'scripts/bake-necromance-authoring.mjs',
  ...['authoring.ts', 'index.ts', 'validation.ts', 'toolDefinitions.ts', 'resources.ts', 'server.ts'].map(p => 'packages/cardinal-mcp/src/' + p),
  'packages/cardinal-engine/src/generated/necromance/provenance.json', 'packages/cardinal-engine/src/generated/masters/provenance.json', 'scripts/sync-necromance-authoring.mjs'];
const files = Object.fromEntries(await Promise.all(sources.sort().map(async p => [p, hash(await readFile(new URL(p, root)))])));
const provenance = { authoringVersion: '1.0.0', scope: 'AUTHORING_SOURCES_AND_PINNED_FOUNDATION_NOT_GAME_RULESET', files, digest: hash(JSON.stringify(files)) };
const outputs = Object.fromEntries(await Promise.all(Object.entries(copies).map(async ([name, p]) => [name, await readFile(new URL(p, root), 'utf8')])));
outputs['provenance.json'] = JSON.stringify(provenance, null, 2) + '\n';
const output = new URL('packages/cardinal-engine/src/generated/necromance/authoring/', root);
if (!check) await mkdir(output, { recursive: true });
for (const [name, content] of Object.entries(outputs)) {
  if (!check) await writeFile(new URL(name, output), content);
  else {
    if (await readFile(new URL(name, output), 'utf8') !== content) throw new Error('Stale authoring source copy: ' + name);
    if (JSON.stringify(JSON.parse(await readFile(new URL('packages/cardinal-engine/dist/generated/necromance/authoring/' + name, root), 'utf8'))) !== JSON.stringify(JSON.parse(content))) throw new Error('Stale authoring build: ' + name);
  }
}
console.log(JSON.stringify({ passed: true, scope: provenance.scope, check, files: sources.length, digest: provenance.digest }));
