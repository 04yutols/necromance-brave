import { mkdir, writeFile } from 'node:fs/promises';
import { CardinalFloorScaler, CardinalUniqueGenerator, tier1, TIER1_STORIES, validateNarrative } from '../packages/cardinal-engine/dist/index.js';
import { callCardinalTool } from '../packages/cardinal-mcp/dist/index.js';
const strict = process.argv.includes('--strict');
const floors = process.argv.includes('--all-floors') ? 100 : 10;
await mkdir('docs/verification', { recursive: true });
const drift = [];
for (const row of tier1.floors) {
  const actual = CardinalFloorScaler.computeFloorSnapshot(row.floor);
  for (const [masterField, computedField] of [['initialLevelCap', 'levelCapInitial'], ['maxLevelCap', 'levelCapMax'], ['proficiencyCap', 'proficiencyCap'], ['baseCol', 'baseCol'], ['mapFullSellRewardCol', 'totalMapRewardCol'], ['enemyBaseAtk', 'enemyBaseAtk'], ['weaponBaseAtk', 'weaponBaseAtk']]) if (row[masterField] !== actual[computedField]) drift.push({ floor: row.floor, field: masterField, originalMaster: row[masterField], scaler: actual[computedField] });
  if (row.floorBoss.hp !== actual.floorBossHp) drift.push({ floor: row.floor, field: 'floorBoss.hp', originalMaster: row.floorBoss.hp, scaler: actual.floorBossHp });
  const unique = CardinalUniqueGenerator.getFloorUniqueManifest(row.floor);
  for (const [masterField, field] of [['baseAtk', 'baseAtk'], ['maxAtk', 'maxPlus10Atk']]) if (row.uniqueWeapon[masterField] !== unique[field]) drift.push({ floor: row.floor, field: 'uniqueWeapon.' + masterField, originalMaster: row.uniqueWeapon[masterField], scaler: unique[field] });
}
const combat = [];
for (let floor = 1; floor <= floors; floor++) {
  const result = await callCardinalTool('cardinal_audit_combat_simulation', { floor, trials: 1000, masterSeed: 42 }); combat.push(result);
  console.log(`Floor ${floor}: unsealed=${result.winRateGimmickUnsealed.toFixed(3)} sealed=${result.winRateGimmickSealed.toFixed(3)} errors=${result.errors} balance=${result.balancePassed ? 'PASS' : 'FAIL'}`);
}
const report = { date: '2026-10-25', trialsPerScenario: 1000, errors: combat.reduce((sum, r) => sum + r.errors, 0), balancePassed: combat.every(r => r.balancePassed), crossover: CardinalFloorScaler.verifyCrossoverInequalities(100), narrative: TIER1_STORIES.map(pack => ({ floor: pack.floor, ...validateNarrative(pack.floor, pack, true) })), masterDataDrift: drift, combat };
await writeFile(floors === 100 ? 'docs/verification/audit.json' : 'docs/verification/audit-tier1.json', JSON.stringify(report, null, 2) + '\n');
if (report.errors || !report.crossover.passed || report.narrative.some(r => !r.valid) || strict && !report.balancePassed) process.exitCode = 1;
