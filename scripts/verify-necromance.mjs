import { fileURLToPath } from 'node:url';
import { parseOptions, runVerification, PROFILES, NOT_EXECUTED, diagnostic } from './lib/necromance-verification.mjs';
const root = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
try {
  const options = parseOptions(process.argv.slice(2));
  if (options.list) console.log(JSON.stringify({ schemaVersion: '1.0.0', scope: 'AVAILABLE_DEVELOPMENT_CHECKS_NOT_EXECUTION_RESULTS', profiles: PROFILES, notExecuted: NOT_EXECUTED }, null, 2));
  else {
    const { report, exitCode } = await runVerification({ root, ...options });
    console.log(JSON.stringify(report, null, 2)); process.exitCode = exitCode;
  }
} catch (error) {
  console.error(JSON.stringify({ passed: false, exitCode: 2, diagnostics: [diagnostic('INVALID_VERIFICATION_REQUEST', '$', error.message)] }));
  process.exitCode = 2;
}
