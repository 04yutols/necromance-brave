import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { preflight, buildGraph, writeGraph, verifyGenerated, assertNoOrphanOutputs } from './lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const args = process.argv.slice(2);
  if (args.some(a => !['--preflight', '--write', '--check', '--engine'].includes(a)) || ['--preflight', '--write', '--check'].filter(a => args.includes(a)).length !== 1) throw new Error('Use exactly one of --preflight, --write, --check, optionally --engine');
  const registry = await preflight(root);
  let detail = { inventoryCount: registry.inventories.length };
  if (!args.includes('--preflight')) {
    const graph = await buildGraph(root, registry);
    const target = args.includes('--engine') ? 'engine' : 'all';
    for (const name of ['sync-masters.mjs', 'sync-necromance-foundation.mjs', 'sync-necromance-authoring.mjs', ...(registry.schemaVersion === '1.1.0' ? ['sync-necromance-story.mjs'] : []), ...(target === 'all' ? ['sync-necromance-mcp.mjs'] : [])]) {
      const result = spawnSync(process.execPath, [resolve(root, 'scripts', name), '--check'], { cwd: root, encoding: 'utf8' });
      if (result.status !== 0) throw new Error(result.stderr || result.stdout || 'Existing component check failed');
    }
    if (args.includes('--write')) await writeGraph(root, graph, registry);
    detail = { ...await verifyGenerated(root, graph, registry, target), sourceFiles: Object.keys(graph.files).length };
    if (target === 'all') detail.compiledOutputs = await assertNoOrphanOutputs(root);
  }
  console.log(JSON.stringify({ passed: true, scope: 'SOURCE_PROVENANCE_AND_OWNED_COPIES_ONLY', ...detail }));
} catch (error) {
  console.error(JSON.stringify(error.diagnostic ?? { code: 'PROVENANCE_CHECK_FAILED', severity: 'ERROR', path: '$', ruleId: 'GOV-04', relatedIds: [], message: error.message, repairHint: 'Build prerequisites and restore authoritative source/copies before retrying.' })); process.exitCode = 1;
}
