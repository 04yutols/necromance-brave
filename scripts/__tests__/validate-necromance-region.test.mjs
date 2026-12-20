import test from 'node:test';
import assert from 'node:assert/strict';
import { closeSync, existsSync, mkdtempSync, openSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { validateRegionDirectory } from '../validate-necromance-region.mjs';

const RTR_DIR = resolve('packages/cardinal-engine/src/execution/regions/rusted-triumphal-road');
const CLI_PATH = resolve('scripts/validate-necromance-region.mjs');

test('validate-necromance-region passes all 7 checks on rusted-triumphal-road and reports all seven areas implemented', () => {
  const result = validateRegionDirectory(RTR_DIR);
  assert.equal(result.valid, true, JSON.stringify(result.checks, null, 2));
  assert.equal(result.regionId, 'NR_RUSTED_TRIUMPHAL_ROAD');
  assert.equal(result.checks.length, 7);
  for (const check of result.checks) {
    assert.equal(check.status, 'PASS', `${check.id}: ${check.details.join('; ')}`);
  }
  assert.deepEqual(result.implementedAreas.map(a => a.areaId), [
    'RTR_MILITARY_ROAD_ENTRANCE',
    'RTR_SUPPLY_DEPOT_RUINS',
    'RTR_RUSTED_TRAINING_GROUND',
    'RTR_SIEGE_ENGINE_HILL',
    'RTR_BANNER_AVENUE',
    'RTR_TRIUMPHAL_GATE_FORECOURT',
    'RTR_TRIUMPHAL_GATE',
  ]);
  assert.deepEqual(result.unimplementedAreas, []);

  const temp = mkdtempSync(join(tmpdir(), 'nb-region-cli-'));
  try {
    const output = join(temp, 'region.json');
    const fd = openSync(output, 'wx');
    try {
      const cli = spawnSync(process.execPath, [CLI_PATH, RTR_DIR, '--json'], {
        stdio: ['ignore', fd, 'inherit'],
      });
      assert.equal(cli.status, 0, cli.error?.message);
    } finally {
      closeSync(fd);
    }
    const parsed = JSON.parse(readFileSync(output, 'utf8'));
    assert.equal(parsed.valid, true);
    assert.equal(parsed.implementedAreas.length, 7);
    assert.equal(parsed.unimplementedAreas.length, 0);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('validate-necromance-region detects forbidden text, missing art references, and broken unlock chains', () => {
  const temp = mkdtempSync(join(tmpdir(), 'nb-region-test-'));
  try {
    const region = JSON.parse(readFileSync(join(RTR_DIR, 'region.json'), 'utf8'));
    region.label = 'テスト地域\u{1F525}'; // emoji violation
    region.art = { terrain: 'nonexistent/missing-art.png' }; // missing asset violation
    region.areas[1].requiresAreaClear = 'UNKNOWN_AREA_ID'; // broken unlock chain
    writeFileSync(join(temp, 'region.json'), JSON.stringify(region, null, 2));
    mkdirSync(join(temp, 'areas'), { recursive: true });

    const result = validateRegionDirectory(temp);
    assert.equal(result.valid, false);
    const byId = Object.fromEntries(result.checks.map(c => [c.id, c]));
    assert.equal(byId.textGovernance.status, 'FAIL');
    assert.equal(byId.artAssets.status, 'FAIL');
    assert.equal(byId.unlockChain.status, 'FAIL');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('region version CLI reproduces both Rusted Triumphal Road visibility releases', () => {
  const manifest = resolve('packages/cardinal-engine/src/execution/regions/editions.json');
  const before = readFileSync(manifest, 'utf8');
  const cli = spawnSync(process.execPath, [
    'scripts/create-necromance-region.mjs', 'version', '--id', 'rusted-triumphal-road', '--verify-history',
  ], { stdio: 'inherit' });
  assert.equal(cli.status, 0, cli.error?.message);
  assert.equal(readFileSync(manifest, 'utf8'), before);
});

test('asset registration previews, writes and undoes a route alongside existing art types', () => {
  const temp = mkdtempSync(join(tmpdir(), 'nb-region-art-'));
  const catalog = resolve('packages/ui-client/src/necromance/art/registeredRegionArt/index.ts');
  const regionArt = resolve('packages/ui-client/src/necromance/art/registeredRegionArt/NR_RUSTED_TRIUMPHAL_ROAD.json');
  const registry = resolve('docs/specs/necromance_provenance_registry.json');
  const before = readFileSync(catalog, 'utf8');
  const registryBefore = readFileSync(registry, 'utf8');
  try {
    const adoptedArt = readFileSync('packages/ui-client/src/necromance/art/adoptedMapArtData.ts', 'utf8');
    const placeholder = adoptedArt.match(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/)[1];
    writeFileSync(join(temp, 'placeholder.webp'), Buffer.from(placeholder, 'base64'));
    const region = JSON.parse(readFileSync(join(RTR_DIR, 'region.json'), 'utf8'));
    const manifest = {
      pin: { x: 0.66, y: 0.49 },
      territory: { file: 'placeholder.webp', x: 0.66, y: 0.66, width: 0.57 },
      route: { file: 'placeholder.webp', fromRegionId: region.unlock.requiresRegionClear,
        x: 0.5, y: 0.4, width: 0.3, height: 0.2, flipX: true },
      emblem: 'placeholder.webp',
      pinIcons: { lockedPin: 'placeholder.webp' },
      areas: Object.fromEntries(region.areas.map(({ areaId }) => [
        areaId, { scenery: 'placeholder.webp', boss: 'placeholder.webp', background: 'placeholder.webp' },
      ])),
    };
    const path = join(temp, 'assets.json');
    writeFileSync(path, JSON.stringify(manifest));
    const outputPath = join(temp, 'stdout.txt');
    const fd = openSync(outputPath, 'wx');
    try {
      const cli = spawnSync(process.execPath, [
        'scripts/create-necromance-region.mjs', 'assets', '--id', 'rusted-triumphal-road', '--from', path,
      ], { stdio: ['ignore', fd, 'inherit'] });
      assert.equal(cli.status, 0, cli.error?.message ?? cli.signal);
    } finally {
      closeSync(fd);
    }
    const output = readFileSync(outputPath, 'utf8');
    assert.match(output, /rulesDigest unchanged for \d+ execution versions/);
    assert.match(output, /DRY RUN/);
    assert.match(output, /RTR_TRIUMPHAL_GATE/);
    assert.equal(readFileSync(catalog, 'utf8'), before);
    const run = (command, extra = []) => {
      const cli = spawnSync(process.execPath, [
        'scripts/create-necromance-region.mjs', command, '--id', 'rusted-triumphal-road', ...extra, '--write',
      ], { encoding: 'utf8' });
      assert.equal(cli.status, 0, cli.stderr || cli.stdout);
    };
    run('assets', ['--from', path]);
    try {
      const registered = JSON.parse(readFileSync(regionArt, 'utf8'));
      const url = 'data:image/webp;base64,' + placeholder;
      assert.deepEqual(registered.route, {
        x: 0.5, y: 0.4, width: 0.3, height: 0.2,
        fromRegionId: region.unlock.requiresRegionClear, flipX: true, url,
      });
      assert.equal(registered.territory.url, url);
      assert.equal(registered.pinIcons.lockedPin, url);
      assert.equal(registered.emblem, url);
      assert.equal(registered.areas.RTR_TRIUMPHAL_GATE.scenery, url);
      assert.equal(registered.areas.RTR_TRIUMPHAL_GATE.boss.url, url);
      assert.equal(registered.areas.RTR_TRIUMPHAL_GATE.background.url, url);
      const routeOnly = join(temp, 'route.json');
      writeFileSync(routeOnly, JSON.stringify({ route: { ...manifest.route, x: 0.48 } }));
      run('assets', ['--from', routeOnly]);
      assert.deepEqual(JSON.parse(readFileSync(regionArt, 'utf8')),
        { ...registered, route: { ...registered.route, x: 0.48 } });
    } finally {
      run('undo-assets');
    }
    assert.equal(readFileSync(catalog, 'utf8'), before);
    assert.equal(readFileSync(registry, 'utf8'), registryBefore);
    assert.equal(existsSync(regionArt), false);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('bake-boss previews partial boss and enabled elite quest changes alongside a current measurement', async () => {
  const {
    getRegisteredRegion, NecromanceExecutionRules, openingBalanceForRegionEdition,
  } = await import('@necromance/cardinal-engine');
  const manifest = resolve('packages/cardinal-engine/src/execution/regions/editions.json');
  const before = readFileSync(manifest, 'utf8');
  const { versions } = JSON.parse(before).editions.at(-1);
  const supply = versions.supply;
  const digest = version => NecromanceExecutionRules.binding(version).rulesDigest;
  const balance = openingBalanceForRegionEdition(supply);
  const region = getRegisteredRegion('NR_UNCOOLING_FOUNDRY');
  const [first, second] = Object.values(region.areasById);
  const quest = region.quests.find(q => q.id === 'NBQ_UF02_ELITE_HUNT_1');
  const questArea = region.areasById[quest.areaId];
  const temp = mkdtempSync(join(tmpdir(), 'nb-region-bake-'));
  try {
    const cases = [
      [first, first.boss.encounterId, first.bossTileId, {}, 'bossAttackBps'],
      [second, second.boss.encounterId, second.bossTileId, {}],
      [questArea, quest.encounter.id, quest.tileId, {
        bossHpBps: quest.encounter.combat.hpBps, bossAttackBps: quest.encounter.combat.attackBps, bossDefBps: 10000,
      }, 'bossHpBps'],
    ];
    const paths = cases.map(([area, encounterId, tile, defaults, field], index) => {
      const productionBps = Object.fromEntries(['bossHpBps', 'bossAttackBps', 'bossDefBps'].map(
        key => [key, balance[key][encounterId] ?? defaults[key] ?? null],
      ));
      const overrides = field ? { [field]: productionBps[field] + 1 } : {};
      const path = join(temp, index + '.json');
      writeFileSync(path, JSON.stringify({
        tool: 'scripts/measure-necromance-boss.mjs',
        schemaVersion: '1.0.0',
        target: { encounterId, areaId: area.areaId, boardVersion: area.boardVersion, tile },
        version: {
          rulesetVersion: supply, openingRulesDigest: digest(supply), balanceVersion: balance.version,
          equipmentVersion: versions.equipment, equipmentRulesDigest: digest(versions.equipment),
          campaignVersion: versions.campaign, campaignRulesDigest: digest(versions.campaign),
        },
        cells: [{ reached: 1, errors: 0 }],
        tuning: { productionBps, overrides, effectiveBps: { ...productionBps, ...overrides } },
      }));
      return path;
    });
    const outputPath = join(temp, 'stdout.txt');
    const fd = openSync(outputPath, 'wx');
    try {
      const cli = spawnSync(process.execPath, [
        'scripts/create-necromance-region.mjs', 'bake-boss', '--id', 'uncooling-foundry', '--from', paths.join(','),
      ], { stdio: ['ignore', fd, 'inherit'] });
      assert.equal(cli.status, 0, cli.error?.message ?? cli.signal);
    } finally {
      closeSync(fd);
    }
    const output = readFileSync(outputPath, 'utf8');
    assert.match(output, /DRY RUN/);
    assert.match(output, new RegExp(first.boss.encounterId + ' bossAttackBps:'));
    assert.match(output, new RegExp(quest.encounter.id + ' bossHpBps:'));
    assert.doesNotMatch(output, new RegExp(second.boss.encounterId));
    assert.match(output, /rulesDigest unchanged for \d+ execution versions/);
    assert.equal(readFileSync(manifest, 'utf8'), before);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
