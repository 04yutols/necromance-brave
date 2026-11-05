import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const check = process.argv.includes('--check');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
// Explicit allowlist: original four masters and foundation provenance stay independent.
const copies = {
  'manifest.json': 'docs/specs/necromance_mcp_manifest.json',
  'ledger.json': 'docs/specs/necromance_legacy_skill_ledger.json',
  'save-event.json': 'docs/specs/necromance_save_event_contract.json',
  'narrative-policy.json': 'docs/specs/necromance_narrative_policy.json',
};
const sources = [...Object.values(copies), 'scripts/sync-necromance-mcp.mjs',
  'packages/cardinal-mcp/src/necromance.ts', 'packages/cardinal-mcp/src/resources.ts',
  'packages/cardinal-mcp/src/toolDefinitions.ts', 'packages/cardinal-mcp/src/validation.ts',
  'packages/cardinal-mcp/src/index.ts', 'packages/cardinal-mcp/src/server.ts'];
const files = Object.fromEntries(await Promise.all(sources.sort().map(async p => [p, hash(await readFile(new URL(p, root)))])));
const provenance = { apiVersion: '1.0.0', scope: 'MCP_CONTRACT_SOURCES_ONLY', files, digest: hash(JSON.stringify(files)) };
const outputs = Object.fromEntries(await Promise.all(Object.entries(copies).map(async ([name, path]) => [name, await readFile(new URL(path, root), 'utf8')])));
outputs['provenance.json'] = JSON.stringify(provenance, null, 2) + '\n';
const directory = new URL('packages/cardinal-mcp/src/generated/necromance/', root);
if (!check) await mkdir(directory, { recursive: true });
for (const [name, content] of Object.entries(outputs)) {
  const target = new URL(name, directory);
  if (!check) await writeFile(target, content);
  else {
    if (await readFile(target, 'utf8') !== content) throw new Error(`Stale MCP source copy: ${name}`);
    const built = await readFile(new URL('packages/cardinal-mcp/dist/generated/necromance/' + name, root), 'utf8');
    if (JSON.stringify(JSON.parse(built)) !== JSON.stringify(JSON.parse(content))) throw new Error(`Stale MCP built copy: ${name}`);
  }
}
console.log(JSON.stringify({ scope: provenance.scope, passed: true, check, files: sources.length, digest: provenance.digest }));
