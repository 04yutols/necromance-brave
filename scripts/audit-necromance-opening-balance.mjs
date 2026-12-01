import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { BUILT_GRAPH_DIRECTORY, buildGraph, sha } from './lib/necromance-provenance.mjs';

const [option, path, ...extra] = process.argv.slice(2);
const markerPath = 'dist/opening-balance-build.json';
const git = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
const sourceCommit = git.status === 0 && /^[a-f0-9]{40}$/.test(git.stdout.trim()) ? git.stdout.trim() : null;
const builtGraph = JSON.parse(readFileSync(join(BUILT_GRAPH_DIRECTORY, 'provenance.json'), 'utf8'));
const graph = await buildGraph(process.cwd());
if (graph.digest !== builtGraph.digest) throw new Error('Opening balance source provenance differs from dist. Run npm run build.');

function compiledFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : compiledFiles(file);
    return /\.(js|json)$/.test(file) ? [file] : [];
  });
}

const distFiles = ['cardinal-engine', 'core-runtime', 'cardinal-mcp']
  .flatMap(name => compiledFiles(join('packages', name, 'dist'))).sort();
const distSha256 = sha(JSON.stringify(distFiles.map(file => [file, sha(readFileSync(file))])));
const build = { sourceCommit, provenanceDigest: graph.digest, distSha256, distFileCount: distFiles.length };
if (option === '--record-build' && !path && !extra.length) {
  mkdirSync(dirname(markerPath), { recursive: true });
  writeFileSync(markerPath, JSON.stringify(build, null, 2) + '\n');
  process.exit(0);
}
if (option !== '--full' && ((option && (option !== '--output' || !path)) || extra.length)) throw new Error('Expected --output DIRECTORY or --full DIRECTORY');
const marker = JSON.parse(readFileSync(markerPath, 'utf8'));
if (!sourceCommit || marker.sourceCommit !== sourceCommit || marker.provenanceDigest !== build.provenanceDigest ||
    marker.distSha256 !== build.distSha256 || marker.distFileCount !== build.distFileCount) {
  throw new Error('Opening balance dist build marker disagrees with HEAD, sources, or dist files. Run npm run build.');
}
if (option === '--full') {
  if (!path) throw new Error('Expected --full DIRECTORY');
  mkdirSync(dirname(resolve(path)), { recursive: true });
  const { runOpeningMatrix } = await import('./audit-necromance-opening-matrix.mjs');
  await runOpeningMatrix(path, extra, build);
} else {
  const { auditOpeningBalance } = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js');
  const directory = resolve(path ?? 'dist/necromance-verification/opening-balance-mvp-' + new Date().toISOString().replaceAll(':', '-'));
  mkdirSync(dirname(directory), { recursive: true });
  mkdirSync(directory);
  const { summary, trials, replayRecords } = auditOpeningBalance();
  const outputStarted = performance.now();
  const writeRecords = (name, records) => writeFileSync(resolve(directory, name), records.map(record => JSON.stringify(record)).join('\n') + '\n');
  writeRecords('trials.jsonl', trials);
  writeRecords('replays.jsonl', replayRecords);
  const sourcePaths = ['Auditor', 'Policies', 'Routes'].map(part => 'packages/cardinal-mcp/src/simulator/NecromanceOpeningBalance' + part + '.ts');
  sourcePaths.push('scripts/audit-necromance-opening-balance.mjs');
  const sourceSha256 = Object.fromEntries(sourcePaths.map(file => [file, sha(readFileSync(file))]));
  writeFileSync(resolve(directory, 'summary.json'), JSON.stringify({
    ...summary, sourceCommit, sourceSha256, build, diagnostics: { ...summary.diagnostics, outputMs: performance.now() - outputStarted },
  }, null, 2) + '\n');
  console.log(directory);
  if (summary.checks.find(check => check.id === 'integrity')?.status !== 'PASS') process.exitCode = 1;
}
