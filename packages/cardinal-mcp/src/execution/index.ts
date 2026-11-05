#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { callExecutionTool, EXECUTION_TOOLS, EXECUTION_RESOURCE_URIS, readExecutionResource, executionFailure } from './api.js';
import { startExecutionStdio, startExecutionSse } from './server.js';
export * from './api.js';
export * from './server.js';
export * from '../simulator/NecromanceCombatAuditor.js';
async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) return startExecutionStdio();
  if (args.length === 1 && args[0] === '--list-tools') return console.log(JSON.stringify(EXECUTION_TOOLS));
  if (args.length === 1 && args[0] === '--list-resources') return console.log(JSON.stringify(EXECUTION_RESOURCE_URIS));
  if (args.length === 2 && args[0] === '--resource') return console.log(JSON.stringify(readExecutionResource(args[1])));
  if (args.length === 2 && args[0] === '--sse') { const server = await startExecutionSse(Number(args[1])); console.error('Execution SSE listening on ' + (server.address() as { port: number }).port); return; }
  if (args.length === 3 && args[0] === '--call') {
    if (Buffer.byteLength(args[2]) > 33554432) executionFailure('REQUEST_BUDGET', 'Request exceeds checkpoint budget');
    let input: unknown; try { input = JSON.parse(args[2]); } catch { executionFailure('INVALID_JSON_INPUT', 'Expected one JSON object'); }
    const result = callExecutionTool(args[1], input); console.log(JSON.stringify(result)); if (result.passed === false) process.exitCode = 1; return;
  }
  executionFailure('INVALID_EXECUTION_CLI', 'Use explicit execution tools/resources, --sse PORT, or stdio');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e instanceof Error ? e.message : String(e)); process.exitCode = 1; });
