#!/usr/bin/env node
import {
  closeSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { filesUnder, loadRegistry, REGISTRY_PATH, sha, stable } from './lib/necromance-provenance.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const engineSource = 'packages/cardinal-engine/src';
const regions = engineSource + '/execution/regions';
const indexPath = regions + '/index.ts';
const usage = `Usage: node scripts/create-necromance-region.mjs <command> [options]
  scaffold --id <kebab-id> --name <name> --areas <count> --level-band <entry-cap>
           [--depth <depth>] [--requires-region-clear <region-id>] [--write]
  register --id <kebab-id> [--write]
  check    --id <kebab-id>
  undo     --id <kebab-id> [--write]
Writes require --write. Undo first removes registration, then removes unedited scaffold files.
Scaffold area drafts are in areas/*.draft. Finish board and growth data before renaming to *.json.
Build cardinal-engine before starting. Rebuild cardinal-engine and core-runtime after registration or undo.`;

const json = value => JSON.stringify(value, null, 2) + '\n';

function stat(path) {
  try {
    const info = lstatSync(join(root, path));
    if (info.isSymbolicLink()) throw new Error(`Symbolic link at ${path}`);
    return info;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function read(path) {
  const info = stat(path);
  if (!info) return null;
  if (!info.isFile()) throw new Error(`Expected a regular file at ${path}`);
  return readFileSync(join(root, path), 'utf8');
}

function readJson(path) {
  const content = read(path);
  if (content === null) throw new Error(`Missing ${path}`);
  return JSON.parse(content);
}

function positive(value, option) {
  const number = Number(value);
  if (!/^\d+$/.test(value ?? '') || !Number.isSafeInteger(number) || number < 1) {
    throw new Error(`${option} requires a positive safe integer`);
  }
  return number;
}

function scaffold(dir, id, values, engine) {
  if (stat(dir)) throw new Error(`Already exists: ${dir}`);
  const label = values.name?.trim();
  if (!label) throw new Error('--name is required');
  const count = positive(values.areas, '--areas');
  if (count > 999) throw new Error('--areas must be at most 999');
  const band = /^(\d+)-(\d+)$/.exec(values['level-band'] ?? '');
  const entryLevel = positive(band?.[1], '--level-band');
  const levelCap = positive(band?.[2], '--level-band');
  const depth = positive(values.depth ?? '1', '--depth');
  const prefix = id.replaceAll('-', '_').toUpperCase();
  const width = Math.max(2, String(count).length);
  const areas = [];
  const drafts = [];
  for (let order = 1; order <= count; order++) {
    const number = String(order).padStart(width, '0');
    const areaId = `${prefix}_AREA_${number}`;
    const areaLabel = `${label} 第${order}区画`;
    areas.push({
      areaId, label: areaLabel, kind: order === count ? 'REGION_BOSS' : 'STANDARD', order,
      requiresAreaClear: areas.at(-1)?.areaId ?? null,
      entryLevel, targetLevel: entryLevel, xpBudget: 0, equipmentMaxPlusBonus: 0,
    });
    const tilePrefix = areaId.toLowerCase();
    drafts.push([`${dir}/areas/${number}.draft`, json({
      areaId, label: areaLabel, depth, boardVersion: `NB-AREA-BOARD-${areaId}-1.0.0`,
      entrySiteId: `D${depth}_ENTRY`, entryTileId: tilePrefix + '_entry',
      exitTileId: tilePrefix + '_exit', bossTileId: tilePrefix + '_boss',
      tiles: [], encounters: [],
      boss: { encounterId: `ENC_${areaId}_BOSS`, name: '' },
      texts: { description: '', bossCleared: '', tileEvents: {} },
      growth: { routeId: `P${depth}_${areaId}`, rewards: {}, runs: [] },
    })]);
  }
  const region = {
    regionId: `NR_${prefix}`, label, depth, definitionVersion: `NB-REGION-${prefix}-1.0.0`,
    unlock: { requiresRegionClear: values['requires-region-clear'] ?? 'NR_RUSTED_TRIUMPHAL_ROAD' },
    clearAreaId: areas.at(-1).areaId, levelBand: { entryLevel, levelCap }, deploymentUnlocks: [],
    areas,
    map: {
      regionPin: { x: 0.5, y: 0.5 },
      areaPins: Object.fromEntries(areas.map(a => [a.areaId, { x: 0.5, y: a.order / (count + 1) }])),
      connections: areas.slice(1).map(a => ({ from: a.requiresAreaClear, to: a.areaId })),
    },
    art: {},
  };
  const shape = engine.validateRegionDefinitionShape(region);
  if (!shape.valid) throw new Error(shape.errors.join('\n'));
  const files = [[dir + '/region.json', json(region)], ...drafts];
  return [...files, [dir + '/.scaffold-state', json(Object.fromEntries(files.map(([path, text]) => [path, sha(text)])))]];
}

function registryFiles(registry) {
  return registry.inventories.find(item => item.root === engineSource).files;
}

function rulesDigest(engine) {
  return sha(stable(Object.fromEntries(Object.keys(engine.NECROMANCE_EXECUTION_REGISTRY).map(version =>
    [version, engine.NecromanceExecutionRules.binding(version).rulesDigest]))));
}

function regionReport(dir) {
  return import('./validate-necromance-region.mjs').then(({ validateRegionDirectory }) => {
    const report = validateRegionDirectory(join(root, dir));
    for (const check of report.checks) {
      console.log(`[${check.status}] ${check.label}`);
      for (const detail of check.details) console.log('  ' + detail);
    }
    if (!report.valid) throw new Error('Region validation failed');
    return report;
  });
}

async function register(dir, id, engine) {
  const statePath = dir + '/.register-state';
  if (read(statePath) !== null) throw new Error('Already registered by this CLI');
  const regionPath = dir + '/region.json';
  const region = readJson(regionPath);
  const sourcePaths = await filesUnder(root, dir, [], ['.json']);
  const areaPaths = sourcePaths.filter(path => /^areas\/[a-zA-Z0-9_-]+\.json$/.test(path.slice(dir.length + 1)));
  if (sourcePaths.length !== areaPaths.length + 1) throw new Error('Expected region.json and areas/<name>.json files');
  const registry = await loadRegistry(root);
  const inventory = registryFiles(registry);
  if (inventory.some(path => path.startsWith(dir + '/'))) throw new Error('Region already exists in the source inventory');
  const prereq = new Set(['NR_FALLEN_CAPITAL']);
  const occupied = { area: new Set(), encounter: new Set(), tile: new Set() };
  for (const path of inventory.filter(path => path.startsWith(regions + '/'))) {
    if (path.endsWith('/region.json')) {
      const other = readJson(path);
      prereq.add(other.regionId);
      for (const a of other.areas) occupied.area.add(a.areaId);
    }
    if (path.includes('/areas/')) {
      const other = readJson(path);
      for (const e of other.encounters) occupied.encounter.add(e.id);
      for (const t of other.tiles) occupied.tile.add(t.id);
    }
    if (path.includes('/quests/')) {
      const other = readJson(path);
      occupied.tile.add(other.tileId);
      occupied.tile.add(other.treasureTileId);
      occupied.encounter.add(other.encounter?.id);
    }
  }
  await regionReport(dir);
  const entry = engine.buildRegisteredRegionEntry(region, areaPaths.map(readJson));
  if (prereq.has(region.regionId)) throw new Error(`Duplicate region ID: ${region.regionId}`);
  if (!prereq.has(region.unlock.requiresRegionClear)) throw new Error('Unknown prerequisite region');
  const claim = (kind, value) => {
    if (occupied[kind].has(value)) throw new Error(`Duplicate ${kind} ID: ${value}`);
    occupied[kind].add(value);
  };
  for (const area of region.areas) {
    claim('area', area.areaId);
    for (const enc of entry.areasById[area.areaId]?.encounters ?? []) {
      try {
        engine.openingEncounterDefinition(enc.id);
        throw new Error(`Reserved encounter ID: ${enc.id}`);
      } catch (error) {
        if (error.diagnostic?.code !== 'UNKNOWN_OPENING_ENCOUNTER') throw error;
      }
      claim('encounter', enc.id);
    }
    for (const tile of entry.areasById[area.areaId]?.tiles ?? []) claim('tile', tile.id);
  }
  for (const version of Object.keys(engine.NECROMANCE_EXECUTION_REGISTRY)) {
    const allowed = engine.enabledDefinitionAreaIdsForVersion(version);
    if (region.areas.some(area => allowed.has(area.areaId))) throw new Error(`Area already enabled in ${version}`);
  }

  const prefix = 'regionCli_' + id.replaceAll('-', '_');
  const imports = [regionPath, ...areaPaths].map((path, n) =>
    `import ${prefix}_${n} from './${path.slice(regions.length + 1)}' with { type: 'json' };\n`).join('');
  const row = `  [${prefix}_0.regionId]: buildRegisteredRegionEntry(${prefix}_0, [${areaPaths.map((_, n) => `${prefix}_${n + 1}`).join(', ')}], []),\n`;
  const anchor = '  [rustedTriumphalRoadEntry.region.regionId]: rustedTriumphalRoadEntry,\n';
  const index = read(indexPath);
  if (!index.includes(anchor) || index.includes(imports) || index.includes(row)) {
    throw new Error('Unexpected region index layout');
  }
  for (const path of sourcePaths) {
    const next = inventory.findIndex(existing => existing > path);
    inventory.splice(next === -1 ? inventory.length : next, 0, path);
  }
  return [
    [indexPath, imports + index.replace(anchor, anchor + row)],
    [REGISTRY_PATH, json(registry)],
    [statePath, json({ imports, row, sourcePaths, regionId: region.regionId, rulesDigest: rulesDigest(engine) })],
  ];
}

function runCheck(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Check failed: ${args.join(' ')}`);
}

async function check(dir, engine) {
  const report = await regionReport(dir);
  const registered = engine.getRegisteredRegion(report.regionId);
  if (!registered) throw new Error('Region is missing from the built registry. Register it and rebuild cardinal-engine.');
  const paths = await filesUnder(root, dir, [], ['.json']);
  const registry = await loadRegistry(root);
  if (paths.some(path => !registryFiles(registry).includes(path))) throw new Error('Region source is missing from the inventory');
  const areas = paths.filter(path => path.startsWith(dir + '/areas/')).map(readJson);
  if (stable(readJson(dir + '/region.json')) !== stable(registered.region) ||
      stable(Object.fromEntries(areas.map(a => [a.areaId, a]))) !== stable(registered.areasById)) {
    throw new Error('Built region differs from source. Rebuild cardinal-engine.');
  }
  const statePath = dir + '/.register-state';
  if (read(statePath) !== null) {
    const state = readJson(statePath);
    if (state.regionId !== report.regionId) throw new Error('Region ID changed since registration');
    if (state.rulesDigest !== rulesDigest(engine)) throw new Error('Existing execution rulesDigest changed since registration');
    console.log(`[PASS] rulesDigest unchanged for ${Object.keys(engine.NECROMANCE_EXECUTION_REGISTRY).length} execution versions`);
  }
  runCheck(['scripts/sync-necromance-provenance.mjs', '--check', '--engine']);
  runCheck(['--test', 'packages/cardinal-engine/dist/__tests__/necromance-regions.test.js']);
  runCheck(['--test',
    '--test-name-pattern=new save flow, version upgrade chain|saves migrate to RTR_QUESTS_FULL',
    'packages/core-runtime/dist/__tests__/necromance-rusted-triumphal-road.test.js',
  ]);
}

async function undo(dir, id) {
  const statePath = dir + '/.register-state';
  const state = read(statePath);
  if (state !== null) {
    const { imports, row, sourcePaths } = JSON.parse(state);
    const prefix = 'regionCli_' + id.replaceAll('-', '_');
    if (!Array.isArray(sourcePaths) || sourcePaths.some(path => !path.startsWith(dir + '/') || !path.endsWith('.json')) ||
        typeof imports !== 'string' || imports.trimEnd().split('\n').some(line => !line.startsWith('import ' + prefix + '_')) ||
        typeof row !== 'string' || !row.startsWith(`  [${prefix}_0.regionId]: `) || row.trimEnd().includes('\n')) {
      throw new Error('Invalid registration undo record');
    }
    const index = read(indexPath);
    const registry = await loadRegistry(root);
    const inventory = registryFiles(registry);
    if (!index.includes(imports) || !index.includes(row) || sourcePaths.some(path => !inventory.includes(path)) ||
        inventory.some(path => path.startsWith(dir + '/') && !sourcePaths.includes(path))) {
      throw new Error('Registration changed since creation. Preserve the changes and undo manually.');
    }
    inventory.splice(0, inventory.length, ...inventory.filter(path => !sourcePaths.includes(path)));
    return [[indexPath, index.replace(imports, '').replace(row, '')], [REGISTRY_PATH, json(registry)], [statePath, null]];
  }

  const scaffoldPath = dir + '/.scaffold-state';
  const hashes = readJson(scaffoldPath);
  const paths = await filesUnder(root, dir);
  if (paths.length !== Object.keys(hashes).length + 1 || paths.some(path =>
    path !== scaffoldPath && (!Object.hasOwn(hashes, path) || sha(read(path)) !== hashes[path]))) {
    throw new Error('Scaffold files were edited or added. Preserve the files and undo manually.');
  }
  return [...paths.filter(path => path !== scaffoldPath).map(path => [path, null]), [scaffoldPath, null]];
}

function apply(changes) {
  const originals = changes.map(([path]) => [path, read(path)]);
  const createdDirs = [];
  const applied = [];
  try {
    for (const [path, next] of changes) {
      const parent = dirname(join(root, path));
      if (next !== null) {
        const firstCreated = mkdirSync(parent, { recursive: true });
        if (firstCreated) for (let part = parent; ; part = dirname(part)) {
          createdDirs.push(part);
          if (part === firstCreated) break;
        }
      }
      const original = originals.find(([key]) => key === path)[1];
      if (next === null) {
        unlinkSync(join(root, path));
        applied.push(path);
      } else {
        const fd = openSync(join(root, path), original === null ? 'wx' : 'w');
        applied.push(path);
        try {
          writeFileSync(fd, next);
        } finally {
          closeSync(fd);
        }
      }
    }
  } catch (error) {
    for (const path of applied.reverse()) {
      const original = originals.find(([key]) => key === path)[1];
      if (original !== null) writeFileSync(join(root, path), original);
      else if (stat(path)) unlinkSync(join(root, path));
    }
    for (const dir of createdDirs) rmdirSync(dir);
    throw error;
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === '--help' || command === undefined) {
    console.log(usage);
    return;
  }
  if (!['scaffold', 'register', 'check', 'undo'].includes(command)) throw new Error(usage);
  const options = { id: { type: 'string' }, 'dry-run': { type: 'boolean' } };
  if (command !== 'check') options.write = { type: 'boolean' };
  if (command === 'scaffold') for (const name of ['name', 'areas', 'level-band', 'depth', 'requires-region-clear']) {
    options[name] = { type: 'string' };
  }
  const { values } = parseArgs({ args, options });
  if (values.write && values['dry-run']) throw new Error('Use either --write or --dry-run');
  const id = values.id;
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id ?? '') || id.length > 64) {
    throw new Error('--id requires a lowercase kebab-case ID of at most 64 characters');
  }
  const dir = regions + '/' + id;
  const segments = (dir + '/areas').split('/');
  for (const [index] of segments.entries()) {
    const path = segments.slice(0, index + 1).join('/');
    const info = stat(path);
    if (info && !info.isDirectory()) throw new Error(`Expected directory at ${path}`);
  }
  const lock = join(root, regions, '.region-cli-lock');
  if (values.write) mkdirSync(lock);
  try {
    const engine = command === 'undo' ? null : await import('../packages/cardinal-engine/dist/index.js');
    if (command === 'check') return await check(dir, engine);
    const changes = command === 'scaffold' ? scaffold(dir, id, values, engine)
      : command === 'register' ? await register(dir, id, engine) : await undo(dir, id);
    const removeScaffold = changes.some(([path, next]) => path.endsWith('/.scaffold-state') && next === null);
    if (removeScaffold) {
      const names = readdirSync(join(root, dir));
      if (names.some(name => !['region.json', '.scaffold-state', 'areas'].includes(name)) ||
          readdirSync(join(root, dir, 'areas')).length !== changes.length - 2) {
        throw new Error('Scaffold directory contains additional entries');
      }
    }
    console.log(values.write ? 'WRITE' : 'DRY RUN');
    for (const [path, next] of changes) console.log(`  ${next === null ? 'remove' : read(path) === null ? 'create' : 'update'} ${path}`);
    if (values.write) {
      apply(changes);
      if (removeScaffold) {
        rmdirSync(join(root, dir, 'areas'));
        rmdirSync(join(root, dir));
      }
    }
  } finally {
    if (values.write) rmdirSync(lock);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
