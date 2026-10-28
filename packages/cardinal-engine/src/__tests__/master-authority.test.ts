import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access, mkdtemp, cp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CardinalFloorScaler as S, CardinalUniqueGenerator as U, CardinalTownEconomyGenerator as Town, CardinalMonsterAndSoulGenerator as G, WEAPON_ROTATION_TABLE, weaponAttack, tier1, validateCardinalMasters, MASTER_PROVENANCE } from '../index.js';

test('canonical masters match all materialized fields and original source bytes', async () => {
  const result = validateCardinalMasters();
  assert.equal(result.passed, true, JSON.stringify(result.drift)); assert.equal(result.checkedFloors, 10);
  const source = JSON.parse(await readFile(new URL('../../../../docs/specs/tier1_floor1_to_10_master_data.json', import.meta.url), 'utf8'));
  assert.deepEqual(source, tier1);
  for (const name of Object.keys(MASTER_PROVENANCE.files)) for (const base of ['data', 'src/data', 'dist/data']) {
    await assert.rejects(access(new URL(`../../${base}/${name}`, import.meta.url)), /ENOENT/);
  }
});

test('master validation rejects stale sub-boss HP, boss ATK, upgrades, map payouts and missing floors', () => {
  for (const field of ['subBoss.hp', 'floorBoss.hp', 'floorBoss.atk', 'uniqueWeapon.baseAtk', 'uniqueWeapon.maxAtk', 'mapFullSellRewardCol']) {
    const bad = structuredClone(tier1), row = bad.floors[2] as any;
    const parts = field.split('.'), key = parts.pop()!;
    const object = parts.reduce((value, part) => value[part], row); object[key]++;
    const result = validateCardinalMasters(bad);
    assert.equal(result.passed, false); assert.ok(result.drift.some(d => d.floor === 3 && d.field === field));
  }
  const bad = structuredClone(tier1); bad.floors[1].floor = 1;
  assert.equal(validateCardinalMasters(bad).passed, false);
});

test('weapon rounding and map totals follow materialized integer operations', () => {
  assert.equal(S.getWeaponAtk(1, 'RARE', 15), 180);
  assert.equal(S.getWeaponAtk(2, 'FLOOR_UNIQUE', 0, 0.92), 141);
  assert.equal(S.getWeaponAtk(2, 'FLOOR_UNIQUE', 10, 0.92), 225);
  assert.equal(S.computeFloorSnapshot(3).totalMapRewardCol, 1632);
  for (let f = 1; f <= 100; f++) {
    const market = Town.generateTownMarketAndRecipes(f, 0x81, 42);
    for (const item of market.stock) {
      const mod = WEAPON_ROTATION_TABLE.find(w => w.code === item.weaponType)!.typeAtkMod;
      assert.equal(item.baseAtk, S.getWeaponItemBaseAtk(f, item.rarity, mod));
      assert.equal(item.atk, S.getWeaponAtk(f, item.rarity, item.plusLevel, mod));
      assert.equal(weaponAttack({ ...item, plusLevel: item.maxPlusLevel }), S.getWeaponAtk(f, item.rarity, item.maxPlusLevel, mod));
    }
    const unique = U.getFloorUniqueManifest(f), mod = WEAPON_ROTATION_TABLE[(f - 1) % 7].typeAtkMod;
    assert.equal(unique.maxPlus10Atk, S.getWeaponAtk(f, 'FLOOR_UNIQUE', 10, mod));
    for (const meta of WEAPON_ROTATION_TABLE) {
      const currentUnique = S.getWeaponAtk(f, 'FLOOR_UNIQUE', 10, meta.typeAtkMod);
      if (f + 3 <= 100) assert.ok(S.getWeaponAtk(f + 3, 'RARE', 15, meta.typeAtkMod) > Math.max(currentUnique, S.getWeaponAtk(f, 'RARE', 15, meta.typeAtkMod)));
      if (f + 5 <= 100) assert.ok(S.getWeaponAtk(f + 5, 'RARE', 15, meta.typeAtkMod) > currentUnique);
    }
  }
});

test('authored encounter attack ratios preserve all ten historic boss tunings', async () => {
  const history = JSON.parse(await readFile(new URL('../../../../docs/verification/spec01-master-migration.json', import.meta.url), 'utf8'));
  for (const prior of history.preservedBossTuning) {
    const boss = G.generateFloorEcosystem(prior.floor, 42).monsters[7];
    assert.deepEqual({ atk: boss.atk, def: boss.def, maxBreak: boss.maxBreak }, { atk: prior.atk, def: prior.def, maxBreak: prior.maxBreak });
  }
  assert.throws(() => S.getEnemyAtk(1, 'NORMAL', 1, 0, { numerator: 35, denominator: 27 }));
  assert.throws(() => S.getEnemyAtk(1, 'FLOOR_BOSS', 1, 0, { numerator: 1, denominator: 0 }));
  assert.throws(() => S.getEnemyAtk(1, 'FLOOR_BOSS', 1, 0, { numerator: Number.MAX_SAFE_INTEGER, denominator: 1 }));
});

test('crossover audits enforce both bounds and report actual global margins and coverage', t => {
  const full = S.verifyCrossoverInequalities(100);
  assert.equal(full.passed, true);
  assert.deepEqual(full.checkedPairs, { threeFloor: 97, fiveFloor: 95 });
  assert.ok(full.minimumFiveFloorRatio!.ratio > 1 && full.minimumFiveFloorRatio!.ratio < 1.2);
  const original = S.computeFloorSnapshot.bind(S);
  const mock = t.mock.method(S, 'computeFloorSnapshot', (floor: number) => {
    const value = original(floor);
    if (floor === 4) value.lateBloomerMaxPlus15Atk = original(1).floorUniqueMaxPlus10Atk;
    if (floor === 6) value.lateBloomerMaxPlus15Atk = original(1).floorUniqueMaxPlus10Atk;
    return value;
  });
  const audit = S.verifyCrossoverInequalities(1);
  assert.ok(audit.violations.some(v => v.includes('1->4')));
  assert.ok(audit.violations.some(v => v.includes('1->6')));
  mock.mock.restore();
});

test('reference table validation rejects stale numeric tables and duplicate markers', async () => {
  const { assertMasterTables, renderMasterTables } = await import(new URL('../../../../scripts/lib/master-tables.mjs', import.meta.url).href);
  const spec = await readFile(new URL('../../../../docs/specs/tier1_floor1_to_10_master_data_spec.md', import.meta.url), 'utf8');
  assert.doesNotThrow(() => assertMasterTables(spec, tier1, S, U));
  const line = renderMasterTables(tier1, S, U).scaling[2];
  assert.throws(() => assertMasterTables(spec.replace(line, '| stale numeric row |'), tier1, S, U), /scaling/);
  assert.throws(() => assertMasterTables(spec + '\n<!-- BEGIN CARDINAL scaling -->', tier1, S, U), /scaling/);
});

test('standalone integrity gate rejects stale copies, compiled provenance and legacy masters', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'necromance-spec01-'));
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const copy = async (path: string) => { await mkdir(dirname(join(fixture, path)), { recursive: true }); await cp(join(root, path), join(fixture, path), { recursive: true }); };
  try {
    for (const path of ['packages/cardinal-engine/src/world', 'packages/cardinal-engine/src/experience', 'packages/cardinal-engine/src/naming/SyllableNameGenerator.ts', 'packages/cardinal-engine/src/quests/CardinalPartyQuestGenerator.ts', 'packages/cardinal-engine/src/floors','packages/cardinal-engine/dist', 'packages/cardinal-engine/package.json', 'packages/cardinal-engine/src/generated/masters', 'packages/cardinal-engine/src/scaling/CardinalFloorScaler.ts', 'packages/cardinal-engine/src/ecosystem/CardinalSoulRules.ts', 'packages/cardinal-engine/src/scaling/CardinalProgressionRules.ts', 'packages/cardinal-engine/src/dungeon/CardinalTrapRules.ts', 'packages/cardinal-engine/src/economy/CardinalEconomyRules.ts', 'packages/cardinal-engine/src/ecosystem/CardinalBossRules.ts', 'packages/cardinal-engine/src/ecosystem/CardinalReachableCombatRules.ts', 'packages/cardinal-engine/src/data/combat_balance_profiles.json', 'packages/cardinal-engine/src/skills/CardinalAuthorityRules.ts', 'packages/cardinal-engine/src/skills/CardinalUniqueSkillSynthesizer.ts', 'packages/cardinal-engine/src/skills/CardinalTelemetryRules.ts', 'packages/cardinal-engine/src/skills/CardinalTelemetrySynthesizer.ts', 'packages/cardinal-engine/src/economy/CardinalEquipmentRules.ts', 'packages/cardinal-engine/src/skills/CardinalSwordSkillRules.ts', 'packages/cardinal-engine/src/skills/CardinalSkillMasteryRules.ts', 'packages/cardinal-engine/src/ecosystem/CardinalCampaignBossRules.ts', 'packages/cardinal-engine/src/quests/CardinalFloorQuestGenerator.ts', 'packages/cardinal-engine/src/quests/CardinalQuestAndTrialGenerator.ts', 'packages/cardinal-engine/src/dungeon/CardinalDungeonDAGGenerator.ts', 'packages/cardinal-engine/src/dungeon/CardinalEncounterRules.ts', 'scripts/check-masters.mjs', 'scripts/sync-masters.mjs', 'scripts/update-master-tables.mjs', 'scripts/lib/master-tables.mjs', 'scripts/lib/soul-tables.mjs', 'scripts/lib/economy-tables.mjs', 'scripts/lib/boss-tables.mjs', 'scripts/lib/authority-tables.mjs', 'scripts/lib/telemetry-tables.mjs', 'docs/specs/spec08_telemetry_and_trial_boundaries_spec.md', 'docs/specs/spec07_authority_coefficients_spec.md', 'docs/specs/spec06_boss_effects_and_resolution_spec.md', 'docs/specs/spec05_facilities_and_growth_economy_spec.md', 'docs/specs/spec02_soul_effects_spec.md', 'docs/specs/spec03_progression_and_enemy_stats_spec.md', 'docs/specs/spec04_traps_and_chests_spec.md', 'docs/specs/tier1_floor1_to_10_master_data_spec.md', ...Object.keys(MASTER_PROVENANCE.files).map(name => `docs/specs/${name}`)]) await copy(path);
    const check = () => spawnSync(process.execPath, [join(fixture, 'scripts/check-masters.mjs')], { encoding: 'utf8' });
    const initial = check(); assert.equal(initial.status, 0, initial.stderr);
    const path = join(fixture, 'packages/cardinal-engine/src/generated/masters/tier1_floor1_to_10_master_data.json');
    const original = await readFile(path);
    await writeFile(path, original.toString() + '\n');
    assert.match(check().stderr, /Generated master is stale/);
    await writeFile(path, original);
    const compiled = join(fixture, 'packages/cardinal-engine/dist/generated/masters/provenance.json');
    const prior = await readFile(compiled, 'utf8');
    await writeFile(compiled, JSON.stringify({ ...JSON.parse(prior), masterDataDigest: 'stale' }));
    assert.match(check().stderr, /Compiled masters are stale/);
    await writeFile(compiled, prior);
    await mkdir(join(fixture, 'packages/cardinal-engine/data'));
    await writeFile(join(fixture, 'packages/cardinal-engine/data/tier1_floor1_to_10_master_data.json'), original);
    assert.match(check().stderr, /Legacy master copy/);
    await rm(join(fixture, 'packages/cardinal-engine/data/tier1_floor1_to_10_master_data.json'));
    const canonical = join(fixture, 'docs/specs/tier1_floor1_to_10_master_data.json');
    const legacy: any = structuredClone(tier1); legacy.schemaVersion = '1.0.0'; delete legacy.scalingRulesetVersion;
    for (const row of legacy.floors) delete row.floorBoss.attackScale;
    await writeFile(canonical, JSON.stringify(legacy));
    const migrate = () => spawnSync(process.execPath, [join(fixture, 'scripts/update-master-tables.mjs')], { encoding: 'utf8' });
    const migrated = migrate(); assert.equal(migrated.status, 0, migrated.stderr);
    assert.deepEqual(JSON.parse(await readFile(canonical, 'utf8')), tier1);
    const invalid: any = structuredClone(tier1); delete invalid.floors[0].floorBoss.attackScale;
    await writeFile(canonical, JSON.stringify(invalid));
    assert.match(migrate().stderr, /Missing authored boss attack scale/);
  } finally { await rm(fixture, { recursive: true, force: true }); }
});

test('the complete compile, migrate and build gate pipeline accepts schema 1.0 numeric fields with current authored soul definitions', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'necromance master migration '));
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const copy = async (path: string) => { await mkdir(dirname(join(fixture, path)), { recursive: true }); await cp(join(root, path), join(fixture, path), { recursive: true }); };
  try {
    for (const path of ['packages/cardinal-engine/src/floors','packages/cardinal-engine/src', 'packages/cardinal-engine/package.json', 'packages/cardinal-engine/tsconfig.json', 'tsconfig.base.json', 'packages/cardinal-engine/src/ecosystem/CardinalBossRules.ts', 'packages/cardinal-engine/src/ecosystem/CardinalReachableCombatRules.ts', 'packages/cardinal-engine/src/data/combat_balance_profiles.json', 'packages/cardinal-engine/src/skills/CardinalAuthorityRules.ts', 'packages/cardinal-engine/src/skills/CardinalUniqueSkillSynthesizer.ts', 'packages/cardinal-engine/src/skills/CardinalTelemetryRules.ts', 'packages/cardinal-engine/src/skills/CardinalTelemetrySynthesizer.ts', 'packages/cardinal-engine/src/economy/CardinalEquipmentRules.ts', 'packages/cardinal-engine/src/skills/CardinalSwordSkillRules.ts', 'packages/cardinal-engine/src/skills/CardinalSkillMasteryRules.ts', 'packages/cardinal-engine/src/ecosystem/CardinalCampaignBossRules.ts', 'packages/cardinal-engine/src/quests/CardinalFloorQuestGenerator.ts', 'packages/cardinal-engine/src/quests/CardinalQuestAndTrialGenerator.ts', 'packages/cardinal-engine/src/dungeon/CardinalDungeonDAGGenerator.ts', 'packages/cardinal-engine/src/dungeon/CardinalEncounterRules.ts', 'scripts/check-masters.mjs', 'scripts/sync-masters.mjs', 'scripts/update-master-tables.mjs', 'scripts/lib/master-tables.mjs', 'scripts/lib/soul-tables.mjs', 'scripts/lib/economy-tables.mjs', 'scripts/lib/boss-tables.mjs', 'scripts/lib/authority-tables.mjs', 'scripts/lib/telemetry-tables.mjs', 'docs/specs/spec08_telemetry_and_trial_boundaries_spec.md', 'docs/specs/spec07_authority_coefficients_spec.md', 'docs/specs/spec06_boss_effects_and_resolution_spec.md', 'docs/specs/spec05_facilities_and_growth_economy_spec.md', 'docs/specs/spec02_soul_effects_spec.md', 'docs/specs/spec03_progression_and_enemy_stats_spec.md', 'docs/specs/spec04_traps_and_chests_spec.md', 'docs/specs/tier1_floor1_to_10_master_data_spec.md', ...Object.keys(MASTER_PROVENANCE.files).map(name => `docs/specs/${name}`)]) await copy(path);
    await symlink(join(root, 'node_modules'), join(fixture, 'node_modules'), 'dir');
    const legacy: any = structuredClone(tier1); legacy.schemaVersion = '1.0.0'; delete legacy.scalingRulesetVersion;
    for (const row of legacy.floors) delete row.floorBoss.attackScale;
    const history = JSON.parse(await readFile(join(root, 'docs/verification/spec01-master-migration.json'), 'utf8'));
    for (const change of history.corrections) {
      const row = legacy.floors.find((f: any) => f.floor === change.floor), parts = change.field.split('.'), key = parts.pop();
      parts.reduce((value: any, part: string) => value[part], row)[key] = change.before;
    }
    const canonical = join(fixture, 'docs/specs/tier1_floor1_to_10_master_data.json');
    await writeFile(canonical, JSON.stringify(legacy));
    const run = (path: string, args: string[] = []) => {
      const result = spawnSync(process.execPath, [path, ...args], { cwd: fixture, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr + result.stdout);
    };
    const compile = () => {
      run(join(fixture, 'scripts/sync-masters.mjs'));
      run(join(root, 'node_modules/typescript/bin/tsc'), ['-p', join(fixture, 'packages/cardinal-engine/tsconfig.json')]);
    };
    compile(); run(join(fixture, 'scripts/update-master-tables.mjs')); compile(); run(join(fixture, 'scripts/check-masters.mjs'));
    assert.deepEqual(JSON.parse(await readFile(canonical, 'utf8')), tier1);
  } finally { await rm(fixture, { recursive: true, force: true }); }
});
