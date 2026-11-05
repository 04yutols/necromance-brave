import { verifyDesignStage } from '../../../../../scripts/lib/necromance-design-evidence.mjs';
const directory = 'docs/design/necromance-reframe/evidence/nb1-03-2026-11-05/';
const result = verifyDesignStage({ taskId: 'NB1-03', directory, auditFiles: [directory + 'ledger-audit.json'], requiredInputFiles: [directory + 'check-verification.mjs'], expectedTests: { 'engine-regression.txt': 19 } });
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
