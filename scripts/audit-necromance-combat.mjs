import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { auditNecromanceCombat, summarizeNecromanceCombatAudit, replayNecromanceAuditRecord } from '../packages/cardinal-mcp/dist/simulator/NecromanceCombatAuditor.js';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(args.length === 0 && step || args.length === 2 && args[0] === '--output')) throw new Error('Explicit fresh --output directory required');
  const directory = await claimOutput(root, step ? resolve(step, 'combat-artifacts') : args[1]);
  const report = auditNecromanceCombat(42, 'FULL');
  // Verify a recorded trace from every main case before publishing the artifact.
  for (const id of report.contract.cases.map(c => c.id)) {
    const record = report.records.find(r => r.caseId === id);
    if (!record) throw new Error('Missing main case: ' + id);
    replayNecromanceAuditRecord(report, record);
  }
  const raw = JSON.stringify(report), compressed = gzipSync(raw), path = resolve(directory, 'trials.json.gz');
  await writeFile(path, compressed, { flag: 'wx' });
  if (sha(await readFile(path)) !== sha(compressed)) throw new Error('Artifact write mismatch');
  const summary = { ...summarizeNecromanceCombatAudit(report), artifacts: { trials: { path: step ? 'combat-artifacts/trials.json.gz' : 'trials.json.gz', sha256: sha(compressed), rawSha256: sha(raw), bytes: compressed.length } } };
  console.log(JSON.stringify(summary)); if (!report.passed) process.exitCode = 1;
} catch (e) {
  console.error(JSON.stringify({ code: 'NECROMANCE_COMBAT_AUDIT_FAILED', severity: 'ERROR', path: '$', ruleId: 'COMBAT-05', relatedIds: ['NB2-04'], message: e.message, repairHint: 'Build matching canonical sources and inspect the failed case; use a fresh output path.' })); process.exitCode = 1;
}
