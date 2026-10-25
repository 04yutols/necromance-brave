import { mkdir, writeFile } from 'node:fs/promises';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { CardinalFloorScaler, TIER1_STORIES, validateNarrative, validateCardinalMasters, MASTER_PROVENANCE, CardinalTrapRules, CardinalSoulRules, CardinalProgressionRules } from '../packages/cardinal-engine/dist/index.js';
import { callCardinalTool } from '../packages/cardinal-mcp/dist/index.js';
const strict = process.argv.includes('--strict');
const floors = process.argv.includes('--all-floors') ? 100 : 10;
requireMasterIntegrity();
await mkdir('docs/verification', { recursive: true });
const integrity = validateCardinalMasters(), drift = integrity.drift;
const combat = [];
for (let floor = 1; floor <= floors; floor++) {
  const result = await callCardinalTool('cardinal_audit_combat_simulation', { floor, trials: 1000, masterSeed: 42 }); combat.push(result);
  console.log(`Floor ${floor}: unsealed=${result.winRateGimmickUnsealed.toFixed(3)} sealed=${result.winRateGimmickSealed.toFixed(3)} errors=${result.errors} balance=${result.balancePassed ? 'PASS' : 'FAIL'}`);
}
const report = { trapRulesetVersion: CardinalTrapRules.version, progressionRulesetVersion: CardinalProgressionRules.version, date: new Date().toISOString().slice(0, 10), scalingRulesetVersion: CardinalFloorScaler.version, soulRulesetVersion: CardinalSoulRules.version, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, masterDataIntegrity: integrity, trialsPerScenario: 1000, errors: combat.reduce((sum, r) => sum + r.errors, 0), balancePassed: combat.every(r => r.balancePassed), crossover: CardinalFloorScaler.verifyCrossoverInequalities(100), narrative: TIER1_STORIES.map(pack => ({ floor: pack.floor, ...validateNarrative(pack.floor, pack, true) })), masterDataDrift: drift, combat };
await writeFile(floors === 100 ? 'docs/verification/audit.json' : 'docs/verification/audit-tier1.json', JSON.stringify(report, null, 2) + '\n');
if (floors === 100) {
  const tier1Combat = combat.filter(r => r.floor <= 10);
  const tier1Report = { ...report, errors: tier1Combat.reduce((sum, r) => sum + r.errors, 0), balancePassed: tier1Combat.every(r => r.balancePassed), combat: tier1Combat };
  await writeFile('docs/verification/audit-tier1.json', JSON.stringify(tier1Report, null, 2) + '\n');
}
if (!integrity.passed || report.errors || !report.crossover.passed || report.narrative.some(r => !r.valid) || strict && !report.balancePassed) process.exitCode = 1;
