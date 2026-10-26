import { renderTelemetryTable } from './lib/telemetry-tables.mjs';
import { renderAuthorityTables } from './lib/authority-tables.mjs';
import { renderBossTable } from './lib/boss-tables.mjs';
import { renderEconomyTables } from './lib/economy-tables.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { renderMasterTables, renderProgressionTables, renderTrapTables } from './lib/master-tables.mjs';
import { renderSoulTables } from './lib/soul-tables.mjs';
import { CardinalFloorScaler as Scale, CardinalUniqueGenerator as Unique, CardinalProgressionRules, CardinalTrapRules, CardinalEconomyRules, CardinalAuthorityRules, CardinalTelemetryRules, config } from '../packages/cardinal-engine/dist/index.js';

const root = new URL('../docs/specs/', import.meta.url);
const path = new URL('tier1_floor1_to_10_master_data.json', root);
const data = JSON.parse(await readFile(path, 'utf8'));
const legacy = data.schemaVersion === '1.0.0';
if (!legacy && data.schemaVersion !== '1.1.0') throw new Error(`Unsupported Tier 1 master schema: ${data.schemaVersion}`);
const gcd = (a, b) => b ? gcd(b, a % b) : a;
data.schemaVersion = '1.1.0'; data.scalingRulesetVersion = Scale.version;
for (const row of data.floors) {
  const s = Scale.computeFloorSnapshot(row.floor), u = Unique.getFloorUniqueManifest(row.floor);
  if (!row.floorBoss.attackScale) {
    if (!legacy || !Number.isSafeInteger(row.floorBoss.atk) || row.floorBoss.atk <= 0) throw new Error(`Missing authored boss attack scale: floor ${row.floor}`);
    const divisor = gcd(row.floorBoss.atk, s.enemyBaseAtk);
    row.floorBoss.attackScale = { numerator: row.floorBoss.atk / divisor, denominator: s.enemyBaseAtk / divisor };
  }
  Object.assign(row, { initialLevelCap: s.levelCapInitial, maxLevelCap: s.levelCapMax, proficiencyCap: s.proficiencyCap, baseCol: s.baseCol, mapFullSellRewardCol: s.totalMapRewardCol, enemyBaseAtk: s.enemyBaseAtk, weaponBaseAtk: s.weaponBaseAtk });
  row.subBoss.hp = s.subBossHp; row.floorBoss.hp = s.floorBossHp;
  row.floorBoss.atk = Scale.getEnemyAtk(row.floor, 'FLOOR_BOSS', 1, 0, row.floorBoss.attackScale);
  Object.assign(row.uniqueWeapon, { id: u.uniqueItemId, weaponType: u.weaponType, physicalAttr: u.physicalAttribute, weightWT: u.weightWT, sockets: u.socketCount, maxPlusLevel: u.maxPlusLevel, baseAtk: u.baseAtk, maxAtk: u.maxPlus10Atk });
}
await writeFile(path, JSON.stringify(data, null, 2) + '\n');

// Authored labels and skill descriptions are copied verbatim from the canonical master.
const specPath = new URL('tier1_floor1_to_10_master_data_spec.md', root);
let spec = await readFile(specPath, 'utf8');
for (const [name, lines] of Object.entries(renderMasterTables(data, Scale, Unique))) {
  const block = `<!-- BEGIN CARDINAL ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL ${name} -->`;
  const pattern = new RegExp(`<!-- BEGIN CARDINAL ${name} -->[\\s\\S]*?<!-- END CARDINAL ${name} -->`);
  if (!pattern.test(spec)) throw new Error(`Missing generated table markers: ${name}`);
  spec = spec.replace(pattern, block);
}
await writeFile(specPath, spec);
const soulPath = new URL('spec02_soul_effects_spec.md', root);
let soulSpec = await readFile(soulPath, 'utf8');
for (const [name, lines] of Object.entries(renderSoulTables(config, data))) {
  const pattern = new RegExp(`<!-- BEGIN CARDINAL SOUL ${name} -->[\\s\\S]*?<!-- END CARDINAL SOUL ${name} -->`);
  if (!pattern.test(soulSpec)) throw new Error(`Missing soul table markers: ${name}`);
  soulSpec = soulSpec.replace(pattern, `<!-- BEGIN CARDINAL SOUL ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL SOUL ${name} -->`);
}
await writeFile(soulPath, soulSpec);
console.log(`Updated Tier 1 materialized values and reference tables using scaling ${Scale.version}`);

const progressPath = new URL('spec03_progression_and_enemy_stats_spec.md', root);
let progressSpec = await readFile(progressPath, 'utf8');
for (const [name, lines] of Object.entries(renderProgressionTables(CardinalProgressionRules, Scale))) {
  const pattern = new RegExp(`<!-- BEGIN CARDINAL PROGRESSION ${name} -->[\\s\\S]*?<!-- END CARDINAL PROGRESSION ${name} -->`);
  if (!pattern.test(progressSpec)) throw new Error(`Missing progression table markers: ${name}`);
  progressSpec = progressSpec.replace(pattern, `<!-- BEGIN CARDINAL PROGRESSION ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL PROGRESSION ${name} -->`);
}
await writeFile(progressPath, progressSpec);

const trapPath = new URL('spec04_traps_and_chests_spec.md', root);
let trapSpec = await readFile(trapPath, 'utf8');
for (const [name, lines] of Object.entries(renderTrapTables(CardinalTrapRules))) {
  const pattern=new RegExp(`<!-- BEGIN CARDINAL TRAP ${name} -->[\\s\\S]*?<!-- END CARDINAL TRAP ${name} -->`);
  if(!pattern.test(trapSpec)) throw new Error(`Missing trap table markers: ${name}`);
  trapSpec=trapSpec.replace(pattern,`<!-- BEGIN CARDINAL TRAP ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL TRAP ${name} -->`);
}
await writeFile(trapPath,trapSpec);

const economyPath = new URL('spec05_facilities_and_growth_economy_spec.md', root);
let economySpec = await readFile(economyPath, 'utf8');
for (const [name, lines] of Object.entries(renderEconomyTables(CardinalEconomyRules, Scale, config))) {
  const pattern = new RegExp(`<!-- BEGIN CARDINAL ECONOMY ${name} -->[\\s\\S]*?<!-- END CARDINAL ECONOMY ${name} -->`);
  if (!pattern.test(economySpec)) throw new Error(`Missing economy table markers: ${name}`);
  economySpec = economySpec.replace(pattern, `<!-- BEGIN CARDINAL ECONOMY ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL ECONOMY ${name} -->`);
}
await writeFile(economyPath, economySpec);

const bossPath = new URL('spec06_boss_effects_and_resolution_spec.md', root);
const bossSpec = await readFile(bossPath, 'utf8');
await writeFile(bossPath, bossSpec.replace(/<!-- BEGIN CARDINAL BOSS effects -->[\s\S]*?<!-- END CARDINAL BOSS effects -->/, `<!-- BEGIN CARDINAL BOSS effects -->\n${renderBossTable(data)}\n<!-- END CARDINAL BOSS effects -->`));

const authorityPath = new URL('spec07_authority_coefficients_spec.md', root);
let authoritySpec = await readFile(authorityPath, 'utf8');
for (const [name, table] of Object.entries(renderAuthorityTables(CardinalAuthorityRules))) authoritySpec = authoritySpec.replace(new RegExp(`<!-- BEGIN CARDINAL AUTHORITY ${name} -->[\\s\\S]*?<!-- END CARDINAL AUTHORITY ${name} -->`), `<!-- BEGIN CARDINAL AUTHORITY ${name} -->\n${table}\n<!-- END CARDINAL AUTHORITY ${name} -->`);
await writeFile(authorityPath, authoritySpec);

const telemetryPath = new URL('spec08_telemetry_and_trial_boundaries_spec.md', root);
const telemetrySpec = await readFile(telemetryPath, 'utf8');
await writeFile(telemetryPath, telemetrySpec.replace(/<!-- BEGIN CARDINAL TELEMETRY counters -->[\s\S]*?<!-- END CARDINAL TELEMETRY counters -->/, `<!-- BEGIN CARDINAL TELEMETRY counters -->\n${renderTelemetryTable(CardinalTelemetryRules)}\n<!-- END CARDINAL TELEMETRY counters -->`));
