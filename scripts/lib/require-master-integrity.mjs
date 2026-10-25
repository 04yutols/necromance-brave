import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function requireMasterIntegrity() {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../check-masters.mjs', import.meta.url))], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || 'Master integrity check failed');
}
