import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { auditNecromanceOpening, summarizeNecromanceOpeningAudit } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import { NecromanceOpeningRules } from '../packages/cardinal-engine/dist/index.js';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(args.length === 0 && step || args.length === 2 && args[0] === '--output')) throw new Error('Explicit fresh --output directory required');
  const directory = await claimOutput(root, step ? resolve(step, 'opening-artifacts') : args[1]);
  const design = JSON.parse(await readFile(resolve(root, 'docs/specs/necromance_opening_story_design.json'), 'utf8')), rules = NecromanceOpeningRules.snapshot();
  if (JSON.stringify(rules.events) !== JSON.stringify(design.events.map(e => ({ id: e.id, requires: e.requiresFacts, grants: e.grantsFacts })))) throw new Error('Opening event graph differs from the authored design');
  for (const encounter of design.encounters) {
    const r = rules.encounters.find(r => r.id === encounter.id);
    if (!r || r.speciesId !== encounter.templateSpecies || r.rank !== encounter.rank || r.origin !== encounter.origin) throw new Error('Authored encounter qualification differs');
  }
  const report = auditNecromanceOpening('FULL');
  const raw = JSON.stringify(report), compressed = gzipSync(raw), path = resolve(directory, 'paths.json.gz');
  await writeFile(path, compressed, { flag: 'wx' });
  if (sha(await readFile(path)) !== sha(compressed)) throw new Error('Opening artifact write mismatch');
  console.log(JSON.stringify({ ...summarizeNecromanceOpeningAudit(report), artifacts: { paths: {
    path: step ? 'opening-artifacts/paths.json.gz' : 'paths.json.gz', sha256: sha(compressed), rawSha256: sha(raw), bytes: compressed.length } } }));
  if (!report.passed) process.exitCode = 1;
} catch (e) {
  console.error(JSON.stringify({ code: 'NECROMANCE_OPENING_AUDIT_FAILED', severity: 'ERROR', path: '$', ruleId: 'EVENT-02', relatedIds: ['NB3-02'], message: e.message,
    repairHint: 'Build matching sources and inspect the normal command path; use a fresh output directory. Do not use audit growth or weaken story qualification.' })); process.exitCode = 1;
}
