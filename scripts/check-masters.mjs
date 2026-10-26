import { assertTelemetryTable } from './lib/telemetry-tables.mjs';
import { assertAuthorityTables } from './lib/authority-tables.mjs';
import { assertBossTable } from './lib/boss-tables.mjs';
import { assertEconomyTables } from './lib/economy-tables.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFile, access } from 'node:fs/promises';
import { validateCardinalMasters, MASTER_PROVENANCE, tier1, config, CardinalTelemetryRules, CardinalTrapRules, CardinalEconomyRules, CardinalAuthorityRules, CardinalProgressionRules, CardinalFloorScaler, CardinalUniqueGenerator } from '../packages/cardinal-engine/dist/index.js';
import { assertMasterTables, assertProgressionTables, assertTrapTables } from './lib/master-tables.mjs';
import { assertSoulTables } from './lib/soul-tables.mjs';

const sync = spawnSync(process.execPath, [fileURLToPath(new URL('./sync-masters.mjs', import.meta.url)), '--check'], { encoding: 'utf8' });
if (sync.status !== 0) throw new Error(sync.stderr || 'Generated masters are missing or stale');
const provenance = JSON.parse(await readFile(new URL('../packages/cardinal-engine/src/generated/masters/provenance.json', import.meta.url), 'utf8'));
if (JSON.stringify(MASTER_PROVENANCE) !== JSON.stringify(provenance)) throw new Error('Compiled masters are stale; rebuild cardinal-engine');
for (const directory of ['data', 'src/data', 'dist/data']) for (const name of Object.keys(MASTER_PROVENANCE.files)) {
  const legacy = new URL(`../packages/cardinal-engine/${directory}/${name}`, import.meta.url);
  const exists = await access(legacy).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
  if (exists) throw new Error(`Legacy master copy must be removed: ${directory}/${name}`);
}
const spec = await readFile(new URL('../docs/specs/tier1_floor1_to_10_master_data_spec.md', import.meta.url), 'utf8');
assertMasterTables(spec, tier1, CardinalFloorScaler, CardinalUniqueGenerator);
assertSoulTables(await readFile(new URL('../docs/specs/spec02_soul_effects_spec.md', import.meta.url), 'utf8'), config, tier1);
assertProgressionTables(await readFile(new URL('../docs/specs/spec03_progression_and_enemy_stats_spec.md', import.meta.url), 'utf8'), CardinalProgressionRules, CardinalFloorScaler);
assertTrapTables(await readFile(new URL('../docs/specs/spec04_traps_and_chests_spec.md', import.meta.url), 'utf8'), CardinalTrapRules);
assertEconomyTables(await readFile(new URL('../docs/specs/spec05_facilities_and_growth_economy_spec.md', import.meta.url), 'utf8'), CardinalEconomyRules, CardinalFloorScaler, config);
assertBossTable(await readFile(new URL('../docs/specs/spec06_boss_effects_and_resolution_spec.md', import.meta.url), 'utf8'), tier1);
assertAuthorityTables(await readFile(new URL('../docs/specs/spec07_authority_coefficients_spec.md', import.meta.url), 'utf8'), CardinalAuthorityRules);
assertTelemetryTable(await readFile(new URL('../docs/specs/spec08_telemetry_and_trial_boundaries_spec.md', import.meta.url), 'utf8'), CardinalTelemetryRules);
const result = validateCardinalMasters();
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
