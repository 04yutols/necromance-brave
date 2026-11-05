import { verifyDesignStage } from '../../../../../scripts/lib/necromance-design-evidence.mjs';
const directory = 'docs/design/necromance-reframe/evidence/nb1-04-2026-11-05/';
const result = verifyDesignStage({ taskId: 'NB1-04', directory, auditFiles: [directory + 'contract-audit.json', directory + 'previous-ledger-audit.json'], requiredInputFiles: [directory + 'check-verification.mjs'], expectedTests: { 'runtime-regression.txt': 37 } });
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
