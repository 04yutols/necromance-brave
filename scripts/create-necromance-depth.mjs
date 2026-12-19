#!/usr/bin/env node
import {
  closeSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { filesUnder, loadRegistry, REGISTRY_PATH, sha, stable } from './lib/necromance-provenance.mjs';

// NB_DEPTH_CLI_ROOT lets tests run scaffold/register/undo against a scratch
// copy instead of mutating the real tree (which races the provenance tests
// that run in parallel and scan the same source inventory).
const root = process.env.NB_DEPTH_CLI_ROOT
  ? resolve(process.env.NB_DEPTH_CLI_ROOT)
  : fileURLToPath(new URL('../', import.meta.url));
const engineSource = 'packages/cardinal-engine/src';
const depthsRoot = engineSource + '/execution/depths';
const indexPath = depthsRoot + '/index.ts';
const LEGACY_OPENING_REGION_ID = 'NR_FALLEN_CAPITAL';
const DEFAULT_SLOTS = [
  { x: 0.34, y: 0.22 },
  { x: 0.72, y: 0.46 },
  { x: 0.28, y: 0.68 },
  { x: 0.72, y: 0.86 },
];

const usage = `Usage: node scripts/create-necromance-depth.mjs <command> [options]
  scaffold --depth <N> [--label <label>] [--slots <count>]
           [--requires-depth-boss <DEPTH_M>] [--requires-region <regionId>] [--requires-area <areaId>] [--write]
  register --depth <N> [--write]
  check    --depth <N> [--json]
  undo     --depth <N> [--write]
Writes require --write (dry-run by default).
Undo first removes registration (.register-state), then removes unedited scaffold files (.scaffold-state).
Build cardinal-engine before starting. Rebuild cardinal-engine after registration or undo.`;

const json = value => JSON.stringify(value, null, 2) + '\n';

function stat(relPath) {
  try {
    const info = lstatSync(join(root, relPath));
    if (info.isSymbolicLink()) throw new Error(`Symbolic link at ${relPath}`);
    return info;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function read(relPath) {
  const info = stat(relPath);
  if (!info) return null;
  if (!info.isFile()) throw new Error(`Expected a regular file at ${relPath}`);
  return readFileSync(join(root, relPath), 'utf8');
}

function readJson(relPath) {
  const content = read(relPath);
  if (content === null) throw new Error(`Missing ${relPath}`);
  return JSON.parse(content);
}

function positive(value, option) {
  const number = Number(value);
  if (!/^\d+$/.test(value ?? '') || !Number.isSafeInteger(number) || number < 1) {
    throw new Error(`${option} requires a positive safe integer`);
  }
  return number;
}

function registryFiles(registry) {
  return registry.inventories.find(item => item.root === engineSource).files;
}

function executionDigests(engine, versions = Object.keys(engine.NECROMANCE_EXECUTION_REGISTRY)) {
  return Object.fromEntries(versions.map(version => [version, engine.NecromanceExecutionRules.binding(version).rulesDigest]));
}

function assertDigests(engine, expected) {
  for (const [version, digest] of Object.entries(expected)) {
    if (!Object.hasOwn(engine.NECROMANCE_EXECUTION_REGISTRY, version) ||
        engine.NecromanceExecutionRules.binding(version).rulesDigest !== digest) {
      throw new Error(`Existing rulesDigest changed: ${version}`);
    }
  }
  console.log(`[PASS] rulesDigest unchanged for ${Object.keys(expected).length} execution versions`);
}

function defaultPins(slotCount) {
  if (slotCount === 4) return DEFAULT_SLOTS;
  return Array.from({ length: slotCount }, (_, i) => ({
    x: i % 2 === 0 ? 0.34 : 0.72,
    y: Number(((i + 1) / (slotCount + 1)).toFixed(2)),
  }));
}

function resolvePreviousDepthBoss(depth, values, engine) {
  const prevDepthId = values['requires-depth-boss'] ?? `DEPTH_${depth - 1}`;
  const prevRegistered = engine.getRegisteredDepth(prevDepthId);
  const regionId = values['requires-region'] ?? prevRegistered?.depthBoss?.regionId ?? null;
  const areaId = values['requires-area'] ?? prevRegistered?.depthBoss?.areaId ?? null;
  if (regionId && areaId) {
    return { kind: 'DEPTH_BOSS_VICTORY', depthId: prevDepthId, regionId, areaId };
  }
  // Fallback: inspect registered regions at depth - 1 for an area with depthBoss
  for (const entry of engine.getRegisteredRegions()) {
    if (entry.region.depth !== depth - 1) continue;
    for (const area of Object.values(entry.areasById)) {
      if (area.depthBoss) {
        return {
          kind: 'DEPTH_BOSS_VICTORY',
          depthId: prevDepthId,
          regionId: regionId ?? entry.region.regionId,
          areaId: areaId ?? area.areaId,
        };
      }
    }
  }
  throw new Error(
    `Cannot resolve previous depth boss for ${prevDepthId}. Provide --requires-region <regionId> and --requires-area <areaId>.`,
  );
}

function scaffold(dir, depth, values, engine) {
  if (stat(dir)) throw new Error(`Already exists: ${dir}`);
  const slotCount = values.slots !== undefined ? positive(values.slots, '--slots') : 4;
  if (slotCount > 12) throw new Error('--slots must be at most 12');
  const label = (values.label ?? `深度${depth}`).trim();
  const depthId = `DEPTH_${depth}`;
  const unlock = depth === 1
    ? { kind: 'INITIAL' }
    : resolvePreviousDepthBoss(depth, values, engine);

  const pins = defaultPins(slotCount);
  const slots = pins.map((pin, index) => ({
    slotIndex: index + 1,
    regionId: null,
    pin,
    unlock: index === 0 ? unlock : null,
    routeFrom: index === 0 && depth > 1 ? { kind: 'ENTRANCE' } : null,
  }));

  const definition = {
    depthId,
    depth,
    label,
    definitionVersion: `NB-DEPTH-${depth}-1.0.0`,
    map: {
      base: null,
      fog: null,
      unexplored: null,
      entry: depth === 1
        ? null
        : {
            label: `降下路（深度${depth - 1}から）`,
            pin: { x: 0.5, y: 0.02 },
            exitArt: null,
            width: 0.18,
          },
      slots,
    },
    unlock,
    depthBoss: {
      regionId: null,
      areaId: null,
      encounterId: null,
      targetWinRate: 0.3,
      rematchable: true,
      necromancyRate: 0.1,
      notice: null,
      arrival: null,
    },
    growth: {
      levelCap: null,
      equipmentSet: null,
      skills: [],
    },
  };

  const shape = engine.validateDepthDefinitionShape(definition);
  if (!shape.valid) throw new Error(shape.errors.join('\n'));
  const depthPath = dir + '/depth.json';
  const depthText = json(definition);
  return [
    [depthPath, depthText],
    [dir + '/.scaffold-state', json({ [depthPath]: sha(depthText) })],
  ];
}

function validateCrossReferences(def, engine) {
  const errors = [];
  const checkUnlock = (unlock, label) => {
    if (!unlock || unlock.kind === 'INITIAL') return;
    if (unlock.kind === 'REGION_CLEAR') {
      if (unlock.regionId !== LEGACY_OPENING_REGION_ID && !engine.getRegisteredRegion(unlock.regionId)) {
        errors.push(`${label}: unknown regionId ${unlock.regionId}`);
      }
      return;
    }
    if (unlock.kind === 'DEPTH_BOSS_VICTORY') {
      const reg = engine.getRegisteredRegion(unlock.regionId);
      if (!reg) {
        errors.push(`${label}: unknown depthBoss regionId ${unlock.regionId}`);
      } else {
        const area = reg.areasById[unlock.areaId];
        if (!area) errors.push(`${label}: unknown depthBoss areaId ${unlock.areaId}`);
        else if (!area.depthBoss) errors.push(`${label}: area ${unlock.areaId} has no depthBoss definition`);
      }
    }
  };

  checkUnlock(def.unlock, 'unlock');

  for (const slot of def.map.slots) {
    if (slot.regionId !== null) {
      if (slot.regionId !== LEGACY_OPENING_REGION_ID) {
        const reg = engine.getRegisteredRegion(slot.regionId);
        if (!reg) {
          errors.push(`map.slots[${slot.slotIndex - 1}]: unknown regionId ${slot.regionId}`);
        } else if (reg.region.depth !== def.depth) {
          errors.push(`map.slots[${slot.slotIndex - 1}]: region ${slot.regionId} has depth ${reg.region.depth}, expected ${def.depth}`);
        }
      }
    }
    if (slot.unlock) checkUnlock(slot.unlock, `map.slots[${slot.slotIndex - 1}].unlock`);
    if (slot.routeFrom?.kind === 'REGION') {
      const src = slot.routeFrom.regionId;
      if (src !== LEGACY_OPENING_REGION_ID && !engine.getRegisteredRegion(src)) {
        errors.push(`map.slots[${slot.slotIndex - 1}].routeFrom: unknown regionId ${src}`);
      }
    }
  }

  if (def.depthBoss && (def.depthBoss.regionId || def.depthBoss.areaId || def.depthBoss.encounterId)) {
    if (!def.depthBoss.regionId || !def.depthBoss.areaId || !def.depthBoss.encounterId) {
      errors.push('depthBoss: regionId, areaId, and encounterId must all be set together or all null');
    } else {
      const reg = engine.getRegisteredRegion(def.depthBoss.regionId);
      if (!reg) {
        errors.push(`depthBoss: unknown regionId ${def.depthBoss.regionId}`);
      } else {
        const area = reg.areasById[def.depthBoss.areaId];
        if (!area) {
          errors.push(`depthBoss: unknown areaId ${def.depthBoss.areaId}`);
        } else if (!area.depthBoss) {
          errors.push(`depthBoss: area ${def.depthBoss.areaId} has no depthBoss`);
        } else {
          if (area.depthBoss.encounterId !== def.depthBoss.encounterId) {
            errors.push(`depthBoss.encounterId (${def.depthBoss.encounterId}) differs from area.depthBoss (${area.depthBoss.encounterId})`);
          }
          if (def.depthBoss.necromancyRate !== null) {
            const actualRate = area.depthBoss.bindingChanceBps / 10000;
            if (Math.abs(actualRate - def.depthBoss.necromancyRate) > 1e-6) {
              errors.push(`depthBoss.necromancyRate (${def.depthBoss.necromancyRate}) differs from area bindingChanceBps (${actualRate})`);
            }
          }
        }
      }
    }
  }

  return errors;
}

async function register(dir, depth, engine) {
  const statePath = dir + '/.register-state';
  if (read(statePath) !== null) throw new Error('Already registered by this CLI');
  const depthPath = dir + '/depth.json';
  const def = readJson(depthPath);
  if (def.depth !== depth || def.depthId !== `DEPTH_${depth}`) {
    throw new Error(`depth.json depth/depthId mismatch for --depth ${depth}`);
  }
  const shape = engine.validateDepthDefinitionShape(def);
  if (!shape.valid) throw new Error(`Invalid depth.json:\n${shape.errors.join('\n')}`);
  const crossErrors = validateCrossReferences(def, engine);
  if (crossErrors.length > 0) throw new Error(`Cross-reference validation failed:\n${crossErrors.join('\n')}`);

  const registry = await loadRegistry(root);
  const inventory = registryFiles(registry);
  if (inventory.includes(depthPath)) throw new Error('Depth already exists in the source inventory');

  const ident = `depthCli_depth_${depth}`;
  const imports = `import ${ident} from './depth-${depth}/depth.json' with { type: 'json' };\n`;
  const row = `  [${ident}.depthId]: validateRegisteredDepth(${ident}),\n`;
  const anchor = '  // depthCli:entries\n';
  const index = read(indexPath);
  if (!index.includes(anchor) || index.includes(imports) || index.includes(row)) {
    throw new Error('Unexpected depths/index.ts layout');
  }

  const nextIdx = inventory.findIndex(existing => existing > depthPath);
  inventory.splice(nextIdx === -1 ? inventory.length : nextIdx, 0, depthPath);

  return [
    [indexPath, imports + index.replace(anchor, row + anchor)],
    [REGISTRY_PATH, json(registry)],
    [statePath, json({ imports, row, sourcePaths: [depthPath], depthId: def.depthId, rulesDigests: executionDigests(engine) })],
  ];
}

function runCheck(args) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Check failed: ${args.join(' ')}`);
}

async function check(dir, depth, engine, asJson) {
  const depthPath = dir + '/depth.json';
  const def = readJson(depthPath);
  const checks = [];
  const pushCheck = (id, status, details = []) => {
    checks.push({ id, status, details });
    if (!asJson) {
      console.log(`[${status}] ${id}`);
      for (const detail of details) console.log('  ' + detail);
    }
  };

  const shape = engine.validateDepthDefinitionShape(def);
  pushCheck('depthShape', shape.valid ? 'PASS' : 'FAIL', shape.errors);

  const cross = validateCrossReferences(def, engine);
  pushCheck('crossReferences', cross.length === 0 ? 'PASS' : 'FAIL', cross);

  const unexploredSlots = def.map.slots.filter(slot => slot.regionId === null);
  pushCheck('unnamedUnexploredSlots', 'PASS', [
    `total slots: ${def.map.slots.length}, named: ${def.map.slots.length - unexploredSlots.length}, unexplored(null): ${unexploredSlots.length}`,
  ]);

  const registered = engine.getRegisteredDepth(depth);
  if (!registered) {
    pushCheck('builtRegistry', 'FAIL', ['Depth is missing from built NECROMANCE_DEPTH_REGISTRY. Register and rebuild cardinal-engine.']);
  } else if (stable(def) !== stable(registered)) {
    pushCheck('builtRegistry', 'FAIL', ['Built depth differs from source depth.json. Rebuild cardinal-engine.']);
  } else {
    pushCheck('builtRegistry', 'PASS', [`registered ${registered.depthId} (${registered.definitionVersion})`]);
  }

  const registry = await loadRegistry(root);
  const inInventory = registryFiles(registry).includes(depthPath);
  pushCheck('provenanceInventory', inInventory ? 'PASS' : 'FAIL', inInventory ? [depthPath] : [`Missing ${depthPath} in ${REGISTRY_PATH}`]);

  // Compare with registered regions at this depth
  const depthRegions = engine.getRegisteredRegions().filter(entry => entry.region.depth === depth);
  const slotRegionIds = new Set(def.map.slots.map(s => s.regionId).filter(Boolean));
  const missingInSlots = depthRegions.filter(entry => !slotRegionIds.has(entry.region.regionId)).map(e => e.region.regionId);
  const unlockMismatches = [];
  for (const entry of depthRegions) {
    const slot = def.map.slots.find(s => s.regionId === entry.region.regionId);
    if (slot?.unlock?.kind === 'REGION_CLEAR' && slot.unlock.regionId !== entry.region.unlock.requiresRegionClear) {
      unlockMismatches.push(`${entry.region.regionId}: slot=${slot.unlock.regionId} vs region=${entry.region.unlock.requiresRegionClear}`);
    }
  }
  const parityDetails = [
    `registered regions at depth ${depth}: ${depthRegions.map(e => e.region.regionId).join(', ') || '(none)'}`,
    ...missingInSlots.map(id => `missing from depth.json slots: ${id}`),
    ...unlockMismatches,
  ];
  pushCheck('regionParity', missingInSlots.length === 0 && unlockMismatches.length === 0 ? 'PASS' : 'FAIL', parityDetails);

  // rulesDigest invariance check
  const statePath = dir + '/.register-state';
  if (read(statePath) !== null) {
    const state = readJson(statePath);
    if (state.depthId !== def.depthId) {
      pushCheck('rulesDigestInvariance', 'FAIL', ['depthId changed since registration']);
    } else if (state.rulesDigests) {
      try {
        const changed = [];
        for (const [version, digest] of Object.entries(state.rulesDigests)) {
          if (!Object.hasOwn(engine.NECROMANCE_EXECUTION_REGISTRY, version) ||
              engine.NecromanceExecutionRules.binding(version).rulesDigest !== digest) {
            changed.push(version);
          }
        }
        pushCheck('rulesDigestInvariance', changed.length === 0 ? 'PASS' : 'FAIL',
          changed.length === 0
            ? [`unchanged across ${Object.keys(state.rulesDigests).length} execution versions`]
            : changed.map(v => `changed: ${v}`));
      } catch (err) {
        pushCheck('rulesDigestInvariance', 'FAIL', [err.message]);
      }
    }
  } else {
    const allVersions = Object.keys(engine.NECROMANCE_EXECUTION_REGISTRY);
    pushCheck('rulesDigestInvariance', 'PASS', [`${allVersions.length} execution versions verified (no .register-state baseline)`]);
  }

  const valid = checks.every(c => c.status === 'PASS');
  if (asJson) {
    console.log(json({ depthId: def.depthId, depth, valid, checks }));
  }
  if (!valid) throw new Error('Depth check failed');

  if (!asJson) {
    runCheck(['scripts/sync-necromance-provenance.mjs', '--check', '--engine']);
  }
}

async function undo(dir, depth) {
  const statePath = dir + '/.register-state';
  const state = read(statePath);
  if (state !== null) {
    const { imports, row, sourcePaths } = JSON.parse(state);
    const ident = `depthCli_depth_${depth}`;
    if (!Array.isArray(sourcePaths) || sourcePaths.some(path => !path.startsWith(dir + '/') || !path.endsWith('.json')) ||
        typeof imports !== 'string' || !imports.startsWith(`import ${ident} from `) ||
        typeof row !== 'string' || !row.startsWith(`  [${ident}.depthId]: `) || row.trimEnd().includes('\n')) {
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
    return [
      [indexPath, index.replace(imports, '').replace(row, '')],
      [REGISTRY_PATH, json(registry)],
      [statePath, null],
    ];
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
  const options = { depth: { type: 'string' }, 'dry-run': { type: 'boolean' } };
  if (command !== 'check') options.write = { type: 'boolean' };
  if (command === 'check') options.json = { type: 'boolean' };
  if (command === 'scaffold') {
    for (const name of ['label', 'slots', 'requires-depth-boss', 'requires-region', 'requires-area']) {
      options[name] = { type: 'string' };
    }
  }
  const { values } = parseArgs({ args, options });
  if (values.write && values['dry-run']) throw new Error('Use either --write or --dry-run');
  const depth = positive(values.depth, '--depth');
  const dir = `${depthsRoot}/depth-${depth}`;

  const lock = join(root, depthsRoot, '.depth-cli-lock');
  if (values.write) mkdirSync(lock);
  try {
    const engine = command === 'undo' ? null : await import('../packages/cardinal-engine/dist/index.js');
    if (command === 'check') return await check(dir, depth, engine, Boolean(values.json));
    const changes = command === 'scaffold' ? scaffold(dir, depth, values, engine)
      : command === 'register' ? await register(dir, depth, engine)
      : await undo(dir, depth);
    const removeScaffold = changes.some(([path, next]) => path.endsWith('/.scaffold-state') && next === null);
    if (removeScaffold) {
      const names = readdirSync(join(root, dir));
      if (names.some(name => !['depth.json', '.scaffold-state'].includes(name))) {
        throw new Error('Scaffold directory contains additional entries');
      }
    }
    console.log(values.write ? 'WRITE' : 'DRY RUN');
    for (const [path, next] of changes) {
      console.log(`  ${next === null ? 'remove' : read(path) === null ? 'create' : 'update'} ${path}`);
    }
    if (values.write) {
      apply(changes);
      if (removeScaffold) {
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
