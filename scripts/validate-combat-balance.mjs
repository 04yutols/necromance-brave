import { mkdir, writeFile } from 'node:fs/promises';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { CardinalMonsterAndSoulGenerator, COMBAT_BALANCE_PROFILES, CardinalFloorScaler, MASTER_PROVENANCE, CardinalTrapRules, CardinalSoulRules, CardinalProgressionRules } from '../packages/cardinal-engine/dist/index.js';
import { callCardinalTool } from '../packages/cardinal-mcp/dist/index.js';

const results = [];
requireMasterIntegrity();
const floorEnd = process.argv.includes('--all-floors') ? 100 : 10;
for (let floor = 1; floor <= floorEnd; floor++) {
  const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, 42).monsters[7];
  for (const seed of [42, 2026]) {
    const result = await callCardinalTool('cardinal_audit_combat_simulation', { floor, trials: 1000, masterSeed: seed, bossDefinition: boss });
    results.push(result);
    console.log(`Floor ${floor} seed ${seed}: unsealed=${result.winRateGimmickUnsealed.toFixed(3)} sealed=${result.winRateGimmickSealed.toFixed(3)} ${result.balancePassed ? 'PASS' : 'FAIL'}`);
  }
}
const report = { trapRulesetVersion: CardinalTrapRules.version, progressionRulesetVersion: CardinalProgressionRules.version, scalingRulesetVersion: CardinalFloorScaler.version, soulRulesetVersion: CardinalSoulRules.version, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, generatedAt: new Date().toISOString(), scope: floorEnd === 100 ? 'ALL_FLOORS' : 'TIER_1', definitionSeed: 42, battleSeeds: [42, 2026], trialsPerScenario: 1000, totalBattles: floorEnd * 4000, profiles: COMBAT_BALANCE_PROFILES, balancePassed: results.every(r => r.balancePassed), errors: results.reduce((sum, r) => sum + r.errors, 0), results };
await mkdir('docs/verification', { recursive: true });
await writeFile(`docs/verification/combat-balance-${floorEnd === 100 ? 'all' : 'tier1'}.json`, JSON.stringify(report, null, 2) + '\n');
if (floorEnd === 100) {
  const tier1Results = results.filter(r => r.floor <= 10);
  const tier1 = { ...report, scope: 'TIER_1', totalBattles: 40000, balancePassed: tier1Results.every(r => r.balancePassed), errors: tier1Results.reduce((sum, r) => sum + r.errors, 0), results: tier1Results };
  await writeFile('docs/verification/combat-balance-tier1.json', JSON.stringify(tier1, null, 2) + '\n');
}
if (!report.balancePassed) process.exitCode = 1;
