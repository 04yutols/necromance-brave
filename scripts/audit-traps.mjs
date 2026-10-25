import { writeFile } from 'node:fs/promises';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { CardinalTrapRules as R, CardinalProgressionRules as XP, CardinalFloorScaler as S, MASTER_PROVENANCE, SeededPRNG } from '../packages/cardinal-engine/dist/index.js';
import { CombatSession, TrapConditionManager } from '../packages/core-runtime/dist/index.js';
import { MonteCarloCTBSimulator, callCardinalTool } from '../packages/cardinal-mcp/dist/index.js';
requireMasterIntegrity();
const rows = [], errors = [];
let restoredReplays = 0;
for (let floor = 1; floor <= 100; floor++) {
  try {
    const stats = XP.expectedStats('PLAYER', floor * 10), outcomes = { SUCCESS: 0, ENVIRONMENT: 0, MIMIC: 0 };
    for (let trial = 0; trial < 1000; trial++) outcomes[R.resolve(floor, stats.DEX, stats.AGI, 'DISARM', new SeededPRNG(SeededPRNG.computeDeterministicSeed(42, floor, trial)))]++;
    const mimic = R.generateMimic(floor, 42);
    const audit = await callCardinalTool('cardinal_audit_combat_simulation', { floor, trials: 10, masterSeed: 42, bossDefinition: mimic });
    if (audit.errors) throw new Error('Mimic simulation errors');
    if (audit.winRateGimmickUnsealed !== audit.winRateGimmickSealed) throw new Error('An unsealed aura affected the mimic');
    const party = MonteCarloCTBSimulator.expectedParty(floor);
    party.forEach(a => a.potions.cleanse = 0);
    const session = new CombatSession(party, mimic, 0, new SeededPRNG(2026 + floor));
    TrapConditionManager.apply(party, [R.effect(floor)]);
    for (let i = 0; i < 3 && !session.finished; i++) session.step();
    const restored = CombatSession.restore(structuredClone(session.snapshot()));
    const originalResult = session.run(), restoredResult = restored.run();
    if (JSON.stringify(originalResult) !== JSON.stringify(restoredResult) || JSON.stringify(session.party) !== JSON.stringify(restored.party)) throw new Error('Trap combat restore diverged');
    restoredReplays++;
    rows.push({ floor, dc: R.dc(floor), effect: R.effect(floor), choiceTrials: 1000, outcomes, mimicBattles: 20, mimicWinRate: audit.winRateGimmickUnsealed, oneShotRiskDetected: audit.oneShotRiskDetected, restored: true });
  } catch (error) { errors.push({ floor, error: String(error) }); }
}
const report = { schemaVersion: '1.0.0', trapRulesetVersion: R.version, scalingRulesetVersion: S.version, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, acceptance: 'ELITE_TERMINATION_AND_REPLAY', bossWinBandsApplicable: false, mimicEquipmentProfile: 'BASELINE_NO_SOULS', replayEquipmentProfile: 'BASELINE_WITH_TIER_TRAP_NO_CLEANSE', definitionSeed: 42, choiceTrials: 100000, mimicBattles: 2000, uniqueSeededTrials: 1000, restoredReplays, errors, passed: errors.length === 0 && rows.length === 100 && restoredReplays === 100, rows };
await writeFile('docs/verification/spec04-trap-audit.json', JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({ choiceTrials: report.choiceTrials, mimicBattles: report.mimicBattles, restoredReplays, errors: errors.length, passed: report.passed }));
if (!report.passed) process.exitCode = 1;
