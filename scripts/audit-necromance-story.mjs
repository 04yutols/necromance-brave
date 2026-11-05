import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { auditNecromanceStory, summarizeNecromanceStoryAudit } from '../packages/cardinal-mcp/dist/simulator/NecromanceStoryAuditor.js';
import { NecromanceStoryPackage } from '../packages/cardinal-engine/dist/index.js';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(args.length === 0 && step || args.length === 2 && args[0] === '--output')) throw new Error('Explicit fresh --output directory required');
  const directory = await claimOutput(root, step ? resolve(step, 'story-artifacts') : args[1]);
  const report = auditNecromanceStory('FULL'), raw = JSON.stringify(report), compressed = gzipSync(raw), path = resolve(directory, 'paths.json.gz');
  await writeFile(path, compressed, { flag: 'wx' }); await writeFile(resolve(directory, 'package.json'), JSON.stringify(NecromanceStoryPackage.registered(), null, 2) + '\n', { flag: 'wx' });
  if (sha(await readFile(path)) !== sha(compressed)) throw new Error('Story artifact write mismatch');
  console.log(JSON.stringify({ ...summarizeNecromanceStoryAudit(report), artifacts: { paths: { path: step ? 'story-artifacts/paths.json.gz' : 'paths.json.gz', sha256: sha(compressed), rawSha256: sha(raw), bytes: compressed.length } } }));
  if (!report.passed) process.exitCode = 1;
} catch (e) {
  console.error(JSON.stringify({ code: 'NECROMANCE_STORY_AUDIT_FAILED', message: e.message, relatedIds: ['NB3-03'] })); process.exitCode = 1;
}
