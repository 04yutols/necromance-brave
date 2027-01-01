#!/usr/bin/env node
import {
  closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyEditionUpdatePlan, nextMinor } from './create-necromance-region.mjs';
import {
  buildUnifiedUpdatePlan, formatJson, parseEditionsManifest,
  resolveEditionVersions, validatePlanVersions,
} from './lib/edition-update-plan.mjs';
import { DEFAULT_TRIAL_COUNT, DEFAULT_CONFIRM_COUNT, DEFAULT_SEED_START, PASS_BAND_PRESETS, normalizeBatchSpec } from './lib/measure-boss-batch.mjs';
import { parseArgs } from 'node:util';
import { filesUnder, loadRegistry, REGISTRY_PATH, sha, stable } from './lib/necromance-provenance.mjs';
import { readRegisteredRegionArt } from './lib/registered-region-art.mjs';

// NB_DEPTH_CLI_ROOT lets tests run scaffold/register/undo against a scratch
// copy instead of mutating the real tree (which races the provenance tests
// that run in parallel and scan the same source inventory).
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const root = process.env.NB_DEPTH_CLI_ROOT
  ? resolve(process.env.NB_DEPTH_CLI_ROOT)
  : repoRoot;
const engineSource = 'packages/cardinal-engine/src';
const depthsRoot = engineSource + '/execution/depths';
const indexPath = depthsRoot + '/index.ts';
const depthArtPath = 'packages/ui-client/src/necromance/art/depthMapArtData.ts';
const DEPTH_MAP_LAYER_KEYS = [
  'base',
  'fog',
  'unexplored',
  'entrance',
  'entry',
  'route',
  'territory',
  'capitalTerritory',
  'roadTerritory',
  'emblem',
  'currentPin',
  'unlockedPin',
  'lockedPin',
  'clearedPin',
];
const DEPTH_ART_MARKER = 'export const depthMapArtData: Readonly<Record<string, DepthMapArtRecord>> = ';
const DEPTH_ART_PREFIX = `// Managed by scripts/create-necromance-depth.mjs (assets / undo-assets).
// Do not append depth CLI assets to adoptedMapArtData.ts.

export interface DepthMapAssetEntry {
  readonly width: number;
  readonly height: number;
  readonly url: string;
}

export const DEPTH_MAP_LAYER_KEYS = [
  'base',
  'fog',
  'unexplored',
  'entrance',
  'entry',
  'route',
  'territory',
  'capitalTerritory',
  'roadTerritory',
  'emblem',
  'currentPin',
  'unlockedPin',
  'lockedPin',
  'clearedPin',
] as const;

export type DepthMapLayerKey = (typeof DEPTH_MAP_LAYER_KEYS)[number];

export type DepthMapArtRecord = Partial<Record<DepthMapLayerKey, DepthMapAssetEntry>>;

`;
const LEGACY_OPENING_REGION_ID = 'NR_FALLEN_CAPITAL';
const DEFAULT_SLOTS = [
  { x: 0.34, y: 0.22 },
  { x: 0.72, y: 0.46 },
  { x: 0.28, y: 0.68 },
  { x: 0.72, y: 0.86 },
];

const usage = `Usage: node scripts/create-necromance-depth.mjs <command> [options]
  scaffold   --depth <N> [--label <label>] [--slots <count>]
             [--requires-depth-boss <DEPTH_M>] [--requires-region <regionId>] [--requires-area <areaId>] [--write]
  register   --depth <N> [--write]
  add-region --depth <N> --slot <1-4> --id <region-id> [--write]
  version    --depth <N> [--growth-only] [--keep-latest] [--plan-out <plan.json>] [--json] [--write]
  measure    --depth <N> [--plan <plan.json>] [--ruleset <version>] [--json]
  check      --depth <N> [--json]
  assets      --depth <N> --from <manifest.json> [--write]
  undo-assets --depth <N> [--write]
  undo        --depth <N> [--write]
Writes require --write (dry-run by default).
Undo first removes registration (.register-state), then removes unedited scaffold files (.scaffold-state).
For add-region, revert depth.json manually (e.g. git checkout -- <depth.json>).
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
          if (slot.planned !== true) {
            errors.push(`map.slots[${slot.slotIndex - 1}]: unknown regionId ${slot.regionId} (set planned: true if region is not registered yet)`);
          }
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
  const crossErrors = [...validateCrossReferences(def, engine), ...inspectGrowth(def, engine).errors];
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

function planAddRegion(dir, depth, slotArg, regionIdArg, engine) {
  const slotNum = positive(slotArg, '--slot');
  if (slotNum > 4) throw new Error('--slot must be between 1 and 4');
  const regionId = (regionIdArg ?? '').trim();
  if (!regionId) throw new Error('--id requires a non-empty region ID');
  if (/\s/.test(regionId)) throw new Error(`--id must not contain whitespace: ${regionIdArg}`);

  const depthPath = dir + '/depth.json';
  const def = readJson(depthPath);
  if (def.depth !== depth || def.depthId !== `DEPTH_${depth}`) {
    throw new Error(`depth.json depth/depthId mismatch for --depth ${depth}`);
  }

  const slotIndex = def.map.slots.findIndex(slot => slot.slotIndex === slotNum);
  if (slotIndex === -1) {
    throw new Error(`Slot ${slotNum} does not exist in ${depthPath}`);
  }
  const currentSlot = def.map.slots[slotIndex];

  const reg = engine.getRegisteredRegion(regionId);
  if (reg && reg.region.depth !== def.depth) {
    throw new Error(`Region ${regionId} is registered at depth ${reg.region.depth}, expected depth ${def.depth}`);
  }
  const shouldPlan = !reg;

  const nextSlot = structuredClone(currentSlot);
  let mode;
  let note = null;

  if (currentSlot.regionId === null) {
    mode = 'insert';
    nextSlot.regionId = regionId;
    if (slotNum === 1) {
      nextSlot.unlock = structuredClone(def.unlock);
      nextSlot.routeFrom = { kind: 'ENTRANCE' };
    } else {
      const prevSlot = def.map.slots.find(slot => slot.slotIndex === slotNum - 1);
      if (!prevSlot || prevSlot.regionId === null) {
        throw new Error(`Cannot assign slot ${slotNum}: previous slot ${slotNum - 1} is unexplored (regionId is null)`);
      }
      nextSlot.unlock = { kind: 'REGION_CLEAR', regionId: prevSlot.regionId };
      nextSlot.routeFrom = { kind: 'REGION', regionId: prevSlot.regionId };
    }
    if (shouldPlan) nextSlot.planned = true;
    else delete nextSlot.planned;
  } else if (currentSlot.planned === true && currentSlot.regionId === regionId) {
    mode = 'planned-update';
    if (shouldPlan) {
      nextSlot.planned = true;
      note = `Slot ${slotNum} already has ${regionId} with planned: true (region not registered yet; no change)`;
    } else {
      delete nextSlot.planned;
    }
  } else if (currentSlot.regionId === regionId) {
    mode = 'noop';
    note = `Slot ${slotNum} already has registered region ${regionId} without planned flag (no change)`;
  } else {
    throw new Error(
      `Slot ${slotNum} already contains ${currentSlot.regionId}${currentSlot.planned ? ' (planned)' : ''}; overwriting is forbidden. Use a different --slot or revert ${depthPath} manually.`,
    );
  }

  const nextDef = structuredClone(def);
  nextDef.map.slots[slotIndex] = nextSlot;
  const shape = engine.validateDepthDefinitionShape(nextDef);
  if (!shape.valid) throw new Error(`Invalid resulting depth.json:\n${shape.errors.join('\n')}`);

  const beforeText = read(depthPath);
  const afterText = json(nextDef);
  const changed = stable(currentSlot) !== stable(nextSlot) && beforeText !== afterText;

  const lines = [
    `Slot ${slotNum} (${def.depthId} / ${depthPath}) [${mode}]:`,
    `  regionId:  ${JSON.stringify(currentSlot.regionId)} -> ${JSON.stringify(nextSlot.regionId)}`,
    `  planned:   ${Boolean(currentSlot.planned)} -> ${Boolean(nextSlot.planned)}`,
    `  unlock:    ${JSON.stringify(currentSlot.unlock)} -> ${JSON.stringify(nextSlot.unlock)}`,
    `  routeFrom: ${JSON.stringify(currentSlot.routeFrom ?? null)} -> ${JSON.stringify(nextSlot.routeFrom ?? null)}`,
  ];
  if (note) lines.push(`  note: ${note}`);

  lines.push('');
  lines.push('Next steps (region CLI is NOT executed automatically):');
  if (shouldPlan) {
    const regionSlug = regionId.replace(/^NR_/, '').toLowerCase().replaceAll('_', '-');
    const unlock = nextSlot.unlock;
    const reqFlag = unlock?.regionId ? ` --requires-region-clear ${unlock.regionId}` : '';
    if (unlock?.kind === 'DEPTH_BOSS_VICTORY') {
      lines.push(`  # unlock: DEPTH_BOSS_VICTORY (${unlock.depthId} / ${unlock.regionId} / ${unlock.areaId})`);
      lines.push(`  # Note: create-necromance-region.mjs currently sets region.unlock.requiresRegionClear only.`);
    } else if (unlock?.kind === 'REGION_CLEAR') {
      lines.push(`  # unlock: REGION_CLEAR (${unlock.regionId})`);
    } else if (unlock?.kind === 'INITIAL') {
      lines.push(`  # unlock: INITIAL`);
    }
    lines.push(`  node scripts/create-necromance-region.mjs scaffold --id ${regionSlug} --name <name> --areas <count> --level-band <entry-cap> --depth ${depth}${reqFlag} --write`);
    lines.push(`  node scripts/create-necromance-region.mjs register --id ${regionSlug} --write`);
    lines.push(`  # After registration & building cardinal-engine, clear planned and check:`);
    lines.push(`  npm run build -w @necromance/cardinal-engine`);
    lines.push(`  node scripts/create-necromance-depth.mjs add-region --depth ${depth} --slot ${slotNum} --id ${regionId} --write`);
    lines.push(`  node scripts/create-necromance-depth.mjs check --depth ${depth}`);
  } else {
    lines.push(`  npm run build -w @necromance/cardinal-engine`);
    lines.push(`  node scripts/create-necromance-depth.mjs check --depth ${depth}`);
  }
  lines.push('');
  lines.push('To revert:');
  lines.push(`  git diff -- ${depthPath}`);
  lines.push(`  git checkout -- ${depthPath}`);

  return {
    changes: changed ? [[depthPath, afterText]] : [],
    summary: lines.join('\n'),
  };
}

function validateUnlockChain(def, engine) {
  const errors = [];
  const slots = def?.map?.slots;
  if (!Array.isArray(slots)) return errors;

  const allSlotRegionIds = new Set(slots.map(s => s?.regionId).filter(id => typeof id === 'string' && id.trim().length > 0));
  const priorRegionIds = new Set();
  let firstUnexploredSlotIndex = null;

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot || typeof slot !== 'object') continue;

    const expectedIndex = i + 1;
    if (slot.slotIndex !== expectedIndex) {
      errors.push(`map.slots[${i}].slotIndex must be ${expectedIndex}, got ${slot.slotIndex}`);
    }

    const hasRegion = typeof slot.regionId === 'string' && slot.regionId.trim().length > 0;
    if (!hasRegion) {
      if (firstUnexploredSlotIndex === null) firstUnexploredSlotIndex = slot.slotIndex ?? expectedIndex;
    } else if (firstUnexploredSlotIndex !== null) {
      errors.push(`slot ${slot.slotIndex} (${slot.regionId}) appears after unexplored slot ${firstUnexploredSlotIndex} (gaps not allowed)`);
    }

    if (slot.slotIndex === 1 && hasRegion) {
      const slotUnlock = slot.unlock ?? null;
      if (slotUnlock === null || stable(slotUnlock) !== stable(def.unlock)) {
        errors.push(`slot 1 unlock conflicts with depth unlock (${def.depthId})`);
      }
    }

    if (slot.unlock?.kind === 'REGION_CLEAR') {
      if (!priorRegionIds.has(slot.unlock.regionId)) {
        errors.push(`slot ${slot.slotIndex} unlock.REGION_CLEAR references ${slot.unlock.regionId}, which is not in any preceding slot`);
      }
      if (hasRegion) {
        const reg = engine.getRegisteredRegion(slot.regionId);
        const regionPrereq = reg?.region?.unlock?.requiresRegionClear;
        if (regionPrereq && regionPrereq !== slot.unlock.regionId) {
          errors.push(`slot ${slot.slotIndex} (${slot.regionId}) unlock.REGION_CLEAR (${slot.unlock.regionId}) conflicts with region definition requiresRegionClear (${regionPrereq})`);
        }
      }
    } else if (slot.unlock?.kind === 'DEPTH_BOSS_VICTORY') {
      if (slot.unlock.depthId === def.depthId) {
        errors.push(`slot ${slot.slotIndex} unlock.DEPTH_BOSS_VICTORY cannot reference same depth (${def.depthId})`);
      }
    }

    if (slot.routeFrom?.kind === 'ENTRANCE') {
      if (!def.map.entry) {
        errors.push(`slot ${slot.slotIndex} routeFrom.ENTRANCE requires map.entry to be defined`);
      }
    } else if (slot.routeFrom?.kind === 'REGION') {
      if (!allSlotRegionIds.has(slot.routeFrom.regionId)) {
        errors.push(`slot ${slot.slotIndex} routeFrom.REGION references ${slot.routeFrom.regionId}, which is not in any slot of ${def.depthId}`);
      } else if (hasRegion && slot.routeFrom.regionId === slot.regionId) {
        errors.push(`slot ${slot.slotIndex} routeFrom.REGION cannot reference itself (${slot.regionId})`);
      }
    }

    if (slot.planned === true && hasRegion) {
      const isRegistered = slot.regionId === LEGACY_OPENING_REGION_ID || Boolean(engine.getRegisteredRegion(slot.regionId));
      if (isRegistered) {
        errors.push(`slot ${slot.slotIndex} (${slot.regionId}) has planned: true, but the region is already registered`);
      }
    }

    if (hasRegion) priorRegionIds.add(slot.regionId);
  }

  return errors;
}

const editionsPath = engineSource + '/execution/regions/editions.json';

function inspectGrowth(def, engine) {
  const { growth, depth } = def;
  const errors = [];
  const pending = [];
  const snapshot = {
    depth, levelCap: growth.levelCap, equipmentSet: growth.equipmentSet,
    skills: growth.skills.map(({ level, abilityId }) => ({ level, abilityId })),
  };
  const previousPath = depthsRoot + '/depth-' + (depth - 1) + '/depth.json';
  const previous = depth > 1 && read(previousPath) !== null
    ? readJson(previousPath) : engine.getRegisteredDepth(depth - 1);
  const priorCap = previous?.growth.levelCap ?? 0;
  if (growth.levelCap !== null && growth.levelCap < priorCap) errors.push('growth.levelCap below previous depth');
  const known = [...engine.NecromanceRules.snapshot(true, true, true).abilities, ...engine.NecromanceRules.depthTwo().abilities, ...engine.NecromanceRules.depthThree().abilities, ...engine.NecromanceRules.depthFour().abilities, ...engine.NecromanceRules.depthFive().abilities, ...engine.NecromanceRules.depthSix().abilities, ...engine.NecromanceRules.depthSeven().abilities, ...engine.NecromanceRules.depthEight().abilities, ...engine.NecromanceRules.depthNine().abilities, ...engine.NecromanceRules.depthTen().abilities];
  const priorSkills = new Set(engine.getRegisteredDepths().filter(d => d.depth < depth)
    .flatMap(d => d.growth.skills.map(s => s.abilityId)));
  for (const skill of growth.skills) {
    if (skill.level <= priorCap || priorSkills.has(skill.abilityId)) errors.push('Already covered by earlier depth: ' + skill.abilityId);
    const ability = known.find(a => a.id === skill.abilityId);
    if (!ability) {
      (skill.planned ? pending : errors).push('Unregistered abilityId ' + skill.abilityId);
    } else if (ability.user !== 'PROTAGONIST' || skill.planned) {
      errors.push('Check ability user or remove stale planned flag: ' + skill.abilityId);
    }
  }
  const set = engine.depthEquipmentSets[growth.equipmentSet];
  if (!set && growth.equipmentSet !== null) {
    (growth.equipmentPlanned ? pending : errors).push('Unregistered equipmentSet ' + growth.equipmentSet);
  } else if (set && (set.depth !== depth || growth.equipmentPlanned)) {
    errors.push('Check equipment depth or remove stale equipmentPlanned: ' + growth.equipmentSet);
  }
  if (!growth.levelCap || !growth.equipmentSet) pending.push('Incomplete levelCap/equipmentSet');
  if (growth.levelCap !== null && !growth.equipmentSet) errors.push('Missing equipmentSet for growth');
  const editions = engine.regionEditions.filter(e => depth === 1 ? e.funeralProcession : e.depthGrowth?.depth === depth);
  const edition = editions[0];
  if (editions.length > 1) errors.push('Duplicate depth growth edition');
  if (edition) {
    if (pending.length) errors.push('Published growth cannot be planned');
    if (depth > 1 && (stable(edition.depthGrowth) !== stable(snapshot) || edition.regionId !== def.map.slots[0].regionId)) {
      errors.push('Published depthGrowth differs from depth.json');
    }
    for (const version of Object.values(edition.versions)) {
      const schedule = engine.necromanceSkillLearnSchedule(version)
        .filter(s => s.level > priorCap).map(({ level, abilityId }) => ({ level, abilityId }));
      if (engine.equipmentSetForDepth(version, depth) !== growth.equipmentSet ||
          engine.getEditionLevelCap(version) !== growth.levelCap || stable(schedule) !== stable(snapshot.skills)) {
        errors.push('Growth does not match ' + version);
      }
    }
  }
  return { errors, pending, snapshot, edition };
}

function checkedDefinition(dir, depth, engine) {
  const def = readJson(dir + '/depth.json');
  if (def.depth !== depth || def.depthId !== 'DEPTH_' + depth) throw new Error('Depth mismatch');
  const shape = engine.validateDepthDefinitionShape(def);
  if (!shape.valid) throw new Error(shape.errors.join('\n'));
  const errors = validateCrossReferences(def, engine);
  if (errors.length) throw new Error(errors.join('\n'));
  return def;
}

function writePlanFile(planOut, plan) {
  if (!planOut) return;
  const abs = resolve(planOut);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, formatJson(plan));
}

function depthRegionSteps(def, engine, growthOnly) {
  if (growthOnly) return [];
  const steps = [];
  for (const slot of def.map.slots) {
    if (!slot.regionId || slot.planned || slot.regionId === LEGACY_OPENING_REGION_ID) continue;
    if (!engine.getRegisteredRegion(slot.regionId)) continue;
    steps.push({
      regionId: slot.regionId,
      activateAreas: true,
      includeQuests: true,
      allowAlreadyEnabledQuests: true,
    });
  }
  return steps;
}

async function version(dir, depth, engine, values) {
  const hasFullEngineSource = existsSync(join(root, engineSource, 'execution/regions/index.ts'));
  const rawManifest = read(editionsPath);
  if (rawManifest === null) throw new Error(`Missing ${editionsPath}`);
  const manifest = parseEditionsManifest(rawManifest);
  const { editions } = manifest;

  // When editions.json differs from the compiled dist engine (for example an immediate
  // re-run before rebuilding cardinal-engine or a scratch copy with reverted editions),
  // compile the current source tree in staging when available so idempotency and bulk
  // updates operate against the true current manifest.
  if (stable(editions) !== stable(engine.regionEditions)) {
    if (!hasFullEngineSource) {
      const def = checkedDefinition(dir, depth, engine);
      const { errors, pending, snapshot, edition } = inspectGrowth(def, engine);
      errors.push(...validateUnlockChain(def, engine));
      if (errors.length) throw new Error(errors.join('\n'));
      const parent = engine.regionEditions.at(-1);
      const appended = {
        regionId: def.map.slots[0].regionId, areaIds: [], balanceVersion: nextMinor(parent.balanceVersion),
        versions: Object.fromEntries(Object.entries(parent.versions).map(([key, v]) => [key, nextMinor(v)])),
        parents: parent.versions, depthGrowth: snapshot,
      };
      if (!edition && !pending.length && stable([...engine.regionEditions, appended]) === stable(editions)) {
        return console.log('登録済み (no changes) — rebuild cardinal-engine');
      }
      throw new Error('Rebuild cardinal-engine after editions.json changes');
    }
    await applyEditionUpdatePlan({
      values,
      buildPlan: ({ baseline, manifest: stagedManifest }) => {
        const def = checkedDefinition(dir, depth, baseline);
        const { errors, pending, snapshot, edition } = inspectGrowth(def, baseline);
        errors.push(...validateUnlockChain(def, baseline));
        if (errors.length) throw new Error(errors.join('\n'));
        const regionId = edition?.regionId ?? def.map.slots[0]?.regionId;
        const firstRegion = regionId ? baseline.getRegisteredRegion(regionId)?.region : null;
        if (!edition) {
          if (!firstRegion || def.map.slots[0].planned) pending.push('Register first region and clear planned');
          if (firstRegion && firstRegion.levelBand.levelCap > snapshot.levelCap) throw new Error('Region exceeds growth.levelCap');
          if (!baseline.getRegisteredDepth(depth - 1) || (depth > 2 && !stagedManifest.editions.some(e => e.depthGrowth?.depth === depth - 1))) {
            pending.push('Register previous depth growth first');
          }
          if (pending.length) {
            if (!values.json) console.log('planned: ' + pending.join(', '));
            if (values.write) throw new Error('Cannot publish planned growth');
            return null;
          }
          if (stable(baseline.getRegisteredDepth(depth)) !== stable(def)) {
            throw new Error('Register depth and rebuild cardinal-engine');
          }
        }
        return buildUnifiedUpdatePlan({
          kind: 'depth-version', keepLatest: Boolean(values['keep-latest']),
          root,
          engine: baseline,
          manifest: stagedManifest,
          depth,
          depthGrowth: depth === 1 || edition ? null : snapshot,
          depthGrowthRegionId: regionId,
          regionSteps: depthRegionSteps(def, baseline, Boolean(values['growth-only'])),
          requireRegionDirs: true,
        });
      },
      verify: (candidate, plan) => {
        const current = candidate.getRegisteredDepth(depth);
        const def = checkedDefinition(dir, depth, candidate);
        if (stable(current) !== stable(def)) throw new Error('Depth definition changed during staging');
        const verified = inspectGrowth(current, candidate);
        if (!verified.edition || verified.errors.length) {
          throw new Error('Invalid depth edition: ' + verified.errors.join(', '));
        }
        if (plan.editions.some(e => e.depthGrowth?.depth === depth) &&
            candidate.equipmentSetForDepth(plan.targetVersions.supply, depth) !== def.growth.equipmentSet) {
          throw new Error('Depth equipmentSet did not resolve in target version');
        }
      },
    });
    return;
  }

  const def = checkedDefinition(dir, depth, engine);
  const { errors, pending, snapshot, edition } = inspectGrowth(def, engine);
  errors.push(...validateUnlockChain(def, engine));
  if (errors.length) throw new Error(errors.join('\n'));

  const regionId = edition?.regionId ?? def.map.slots[0]?.regionId;
  const slug = regionId?.replace(/^NR_/, '').toLowerCase().replaceAll('_', '-');
  const firstRegion = regionId ? engine.getRegisteredRegion(regionId)?.region : null;
  if (!edition) {
    if (!firstRegion || def.map.slots[0].planned) pending.push('Register first region and clear planned');
    if (firstRegion && firstRegion.levelBand.levelCap > snapshot.levelCap) throw new Error('Region exceeds growth.levelCap');
    if (!engine.getRegisteredDepth(depth - 1) || (depth > 2 && !editions.some(e => e.depthGrowth?.depth === depth - 1))) {
      pending.push('Register previous depth growth first');
    }
  }

  const steps = depthRegionSteps(def, engine, Boolean(values['growth-only']));
  const plan = !pending.length
    ? buildUnifiedUpdatePlan({
        kind: 'depth-version', keepLatest: Boolean(values['keep-latest']),
        root,
        engine,
        manifest,
        depth,
        depthGrowth: depth === 1 || edition ? null : snapshot,
        depthGrowthRegionId: regionId,
        regionSteps: steps,
        requireRegionDirs: hasFullEngineSource,
      })
    : null;

  if (plan?.noop) {
    writePlanFile(values['plan-out'], plan);
    if (values.json) {
      console.log(formatJson(plan));
      return;
    }
    const last = editions.at(-1);
    const parents = edition?.parents ?? last.versions;
    const versions = edition?.versions ?? Object.fromEntries(Object.entries(parents).map(([key, v]) => [key, nextMinor(v)]));
    console.log(values.write ? 'WRITE' : 'DRY RUN');
    console.log(json({
      regionId,
      parents,
      versions,
      balanceVersion: edition?.balanceVersion ?? nextMinor(last.balanceVersion),
      depthGrowth: snapshot,
      latest: plan.latest.after,
      targetVersions: plan.targetVersions,
    }));
    console.log('地域・エリアの版は create-necromance-region.mjs version に委譲します。');
    console.log('登録済み (no changes)');
    return;
  }

  if (pending.length) {
    const last = editions.at(-1);
    const parents = edition?.parents ?? last.versions;
    const versions = edition?.versions ?? Object.fromEntries(Object.entries(parents).map(([key, v]) => [key, nextMinor(v)]));
    console.log(values.write ? 'WRITE' : 'DRY RUN');
    console.log(json({ regionId, parents, versions, balanceVersion: edition?.balanceVersion ?? nextMinor(last.balanceVersion), depthGrowth: snapshot }));
    console.log('地域・エリアの版は create-necromance-region.mjs version に委譲します。');
    console.log('未公開の末尾版だけ create-necromance-region.mjs undo-version --id ' + slug + ' --write で戻せます。登録・取消後は cardinal-engine を再ビルドしてください。');
    console.log('planned: ' + pending.join(', '));
    if (values.write) throw new Error('Cannot publish planned growth');
    return;
  }

  if (stable(engine.getRegisteredDepth(depth)) !== stable(def)) {
    throw new Error('Register depth and rebuild cardinal-engine');
  }

  await applyEditionUpdatePlan({
    values,
    buildPlan: ({ baseline, manifest: stagedManifest }) => buildUnifiedUpdatePlan({
      kind: 'depth-version', keepLatest: Boolean(values['keep-latest']),
      root,
      engine: baseline,
      manifest: stagedManifest,
      depth,
      depthGrowth: depth === 1 || edition ? null : snapshot,
      depthGrowthRegionId: regionId,
      regionSteps: depthRegionSteps(def, baseline, Boolean(values['growth-only'])),
      requireRegionDirs: hasFullEngineSource,
    }),
    verify: (candidate, stagedPlan) => {
      const current = candidate.getRegisteredDepth(depth);
      if (stable(current) !== stable(def)) throw new Error('Depth plan changed');
      const verified = inspectGrowth(current, candidate);
      if (!verified.edition || verified.errors.length) {
        throw new Error('Invalid depth edition: ' + verified.errors.join(', '));
      }
      if (stagedPlan.editions.some(e => e.depthGrowth?.depth === depth) &&
          candidate.equipmentSetForDepth(stagedPlan.targetVersions.supply, depth) !== def.growth.equipmentSet) {
        throw new Error('Depth equipmentSet did not resolve in target version');
      }
    },
  });
}

function measure(dir, depth, engine, values) {
  const asJson = Boolean(values.json);
  if (values.plan && values.ruleset) {
    throw new Error('Use either --plan or --ruleset, not both');
  }
  const def = checkedDefinition(dir, depth, engine);
  const boss = def.depthBoss;
  if (!boss?.encounterId) {
    if (asJson) throw new Error('depthBoss 未設定');
    return console.log('深度' + depth + ' の depthBoss は未設定です。地域とエリアに門番を登録してください。');
  }

  let ruleset;
  let planVersions;
  if (values.plan) {
    const planFile = JSON.parse(readFileSync(resolve(values.plan), 'utf8'));
    planVersions = validatePlanVersions(planFile?.targetVersions ?? planFile?.planVersions, 'plan.targetVersions');
    ruleset = planVersions.supply;
    const resolved = resolveEditionVersions(engine, ruleset);
    if (!resolved || stable(resolved) !== stable(planVersions)) {
      throw new Error(
        `Plan targetVersions ${JSON.stringify(planVersions)} do not match compiled engine edition for ${ruleset} (${JSON.stringify(resolved)})`,
      );
    }
  } else if (values.ruleset) {
    ruleset = values.ruleset.trim();
    planVersions = resolveEditionVersions(engine, ruleset);
    if (!planVersions) {
      throw new Error(`Unknown region edition ruleset: ${ruleset}`);
    }
  } else {
    ruleset = engine.NECROMANCE_LATEST_EXECUTION_VERSION;
    planVersions = resolveEditionVersions(engine, ruleset);
  }

  if (engine.getRegisteredRegion(boss.regionId).region.depth !== depth ||
      !engine.isDefinitionAreaEnabledForVersion(boss.areaId, ruleset)) {
    throw new Error(`Invalid or unavailable depthBoss area (${boss.areaId}) under ruleset ${ruleset}`);
  }
  const band = depth === 10 ? PASS_BAND_PRESETS.depth10Boss : depth === 9 ? PASS_BAND_PRESETS.depth9Boss : depth === 8 ? PASS_BAND_PRESETS.depth8Boss : depth === 7 ? PASS_BAND_PRESETS.depth7Boss : depth === 6 ? PASS_BAND_PRESETS.depth6Boss : depth === 5 ? PASS_BAND_PRESETS.depth5Boss : PASS_BAND_PRESETS.depth;
  if (boss.targetWinRate !== (depth === 10 ? 0.12 : depth === 5 ? 0.10 : depth === 6 || depth === 7 || depth === 8 || depth === 9 ? 0.15 : (band.min + band.max) / 2)) throw new Error('targetWinRate does not match depth band');
  const batch = {
    defaults: {
      ruleset,
      ...(planVersions ? { planVersions } : {}),
      route: { mode: 'standard' },
      policies: ['skill', 'reactive'],
    },
    stage: { mode: 'staged', seedStart: DEFAULT_SEED_START, trialCount: DEFAULT_TRIAL_COUNT, confirmCount: DEFAULT_CONFIRM_COUNT },
    targets: [{ id: 'depth-' + depth, encounterId: boss.encounterId, bandPreset: band.preset }],
  };
  normalizeBatchSpec(batch);
  if (!asJson) {
    console.log(`${boss.regionId} / ${boss.areaId} / ${band.label} 試し${batch.stage.trialCount}→確定${batch.stage.confirmCount}\nActions measure-boss batch_json (--json でJSONのみ出力)`);
  }
  console.log(JSON.stringify(batch));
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

  const growth = shape.valid ? inspectGrowth(def, engine) : { errors: shape.errors, pending: [] };
  pushCheck('growth', growth.errors.length ? 'FAIL' : 'PASS', [
    ...growth.errors, ...growth.pending.map(reason => 'planned: ' + reason),
    ...(growth.edition ? [JSON.stringify(growth.edition.versions)] : []),
  ]);

  const cross = validateCrossReferences(def, engine);
  pushCheck('crossReferences', cross.length === 0 ? 'PASS' : 'FAIL', cross);

  const chainErrors = validateUnlockChain(def, engine);
  pushCheck('unlockChain', chainErrors.length === 0 ? 'PASS' : 'FAIL', chainErrors);

  const unexploredSlots = def.map.slots.filter(slot => slot.regionId === null);
  const namedUnexplored = [];
  for (const slot of unexploredSlots) {
    for (const prop of ['label', 'name', 'title', 'preview']) {
      if (slot[prop] !== undefined && slot[prop] !== null) {
        namedUnexplored.push(`slot ${slot.slotIndex} (regionId: null) must not define ${prop}`);
      }
    }
  }
  pushCheck('unnamedUnexploredSlots', namedUnexplored.length === 0 ? 'PASS' : 'FAIL', [
    `total slots: ${def.map.slots.length}, named: ${def.map.slots.length - unexploredSlots.length}, unexplored(null): ${unexploredSlots.length}`,
    ...namedUnexplored,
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

  // Pin coordinate consistency check (depth.json is canonical; UI reads only depth.json).
  // Legacy depth-1 region.json files are hashed into published rulesDigests, so their
  // stale map.regionPin values are frozen and reported as info-only; all other regions
  // and registeredRegionArt/ pin mirrors must strictly match depth.json.
  const FROZEN_LEGACY_REGION_PINS = new Set([
    'NR_RUSTED_TRIUMPHAL_ROAD',
    'NR_UNCOOLING_FOUNDRY',
    'NR_STOPPED_FUNERAL_PROCESSION',
  ]);
  const pinMismatches = [];
  const pinNotes = [];
  const pinEqual = (a, b) => a && b && typeof a.x === 'number' && typeof a.y === 'number'
    && typeof b.x === 'number' && typeof b.y === 'number'
    && Math.abs(a.x - b.x) <= 1e-6 && Math.abs(a.y - b.y) <= 1e-6;
  const registeredArt = readRegisteredRegionArt(root).catalog;
  let checkedPins = 0;
  for (const entry of depthRegions) {
    const slot = def.map.slots.find(s => s.regionId === entry.region.regionId);
    if (!slot) continue;
    const regionPin = entry.region.map?.regionPin;
    if (!pinEqual(slot.pin, regionPin)) {
      if (FROZEN_LEGACY_REGION_PINS.has(entry.region.regionId)) {
        pinNotes.push(`legacy frozen (rulesDigest): ${entry.region.regionId} region.json (${regionPin?.x}, ${regionPin?.y}) ignored; canonical depth.json (${slot.pin.x}, ${slot.pin.y})`);
      } else {
        checkedPins++;
        pinMismatches.push(`${entry.region.regionId}: depth.json (${slot.pin.x}, ${slot.pin.y}) vs region.json (${regionPin?.x}, ${regionPin?.y})`);
      }
    } else {
      checkedPins++;
    }
  }
  for (const slot of def.map.slots) {
    if (!slot.regionId) continue;
    const artEntry = registeredArt?.[slot.regionId];
    if (artEntry && typeof artEntry === 'object' && 'pin' in artEntry) {
      checkedPins++;
      if (!pinEqual(slot.pin, artEntry.pin)) {
        pinMismatches.push(`${slot.regionId}: depth.json (${slot.pin.x}, ${slot.pin.y}) vs registeredRegionArt/ (${artEntry.pin?.x}, ${artEntry.pin?.y})`);
      }
    }
  }
  pushCheck('pinConsistency', pinMismatches.length === 0 ? 'PASS' : 'FAIL',
    pinMismatches.length === 0
      ? [`${checkedPins} enforced mirror pin reference(s) match depth.json`, ...pinNotes]
      : [...pinMismatches, ...pinNotes]);

  // Map layout geometry check (bounds [0, 1] and non-overlap spacing)
  const MIN_PIN_DISTANCE = 0.16;
  const MIN_ENTRY_PIN_DISTANCE = 0.16;
  const isUnit = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const fmt = n => n.toFixed(3);
  const layoutErrors = [];
  let minPinDist = Infinity;
  let minPinPair = null;
  let minEntryDist = Infinity;
  let minEntrySlot = null;
  let checkedTerritories = 0;

  if (def.map.entry) {
    const ep = def.map.entry.pin;
    if (!ep || !isUnit(ep.x) || !isUnit(ep.y)) {
      layoutErrors.push(`entry pin out of bounds [0, 1]: (${ep?.x}, ${ep?.y})`);
    }
    if (def.map.entry.width !== undefined && !isUnit(def.map.entry.width)) {
      layoutErrors.push(`entry width out of bounds [0, 1]: ${def.map.entry.width}`);
    }
  }

  for (let i = 0; i < def.map.slots.length; i++) {
    const slot = def.map.slots[i];
    const label = slot.regionId ?? `slot-${slot.slotIndex}`;
    const p = slot.pin;
    if (!p || !isUnit(p.x) || !isUnit(p.y)) {
      layoutErrors.push(`${label} pin out of bounds [0, 1]: (${p?.x}, ${p?.y})`);
      continue;
    }
    if (def.map.entry?.pin && isUnit(def.map.entry.pin.x) && isUnit(def.map.entry.pin.y)) {
      const d = dist(def.map.entry.pin, p);
      if (d < minEntryDist) {
        minEntryDist = d;
        minEntrySlot = label;
      }
      if (d < MIN_ENTRY_PIN_DISTANCE) {
        layoutErrors.push(`entry and ${label} too close: distance ${fmt(d)} < ${MIN_ENTRY_PIN_DISTANCE}`);
      }
    }
    for (let j = i + 1; j < def.map.slots.length; j++) {
      const other = def.map.slots[j];
      const otherLabel = other.regionId ?? `slot-${other.slotIndex}`;
      const op = other.pin;
      if (!op || !isUnit(op.x) || !isUnit(op.y)) continue;
      const d = dist(p, op);
      if (d < minPinDist) {
        minPinDist = d;
        minPinPair = `${label} <-> ${otherLabel}`;
      }
      if (d < MIN_PIN_DISTANCE) {
        layoutErrors.push(`${label} and ${otherLabel} too close: distance ${fmt(d)} < ${MIN_PIN_DISTANCE}`);
      }
    }
    if (slot.regionId) {
      const artEntry = registeredArt?.[slot.regionId];
      const t = artEntry?.territory;
      if (t && typeof t === 'object') {
        checkedTerritories++;
        if (!isUnit(t.x) || !isUnit(t.y)) {
          layoutErrors.push(`${slot.regionId} territory out of bounds [0, 1]: (${t.x}, ${t.y})`);
        }
        if (t.width !== undefined && (typeof t.width !== 'number' || !Number.isFinite(t.width) || t.width <= 0 || t.width > 1)) {
          layoutErrors.push(`${slot.regionId} territory width out of bounds (0, 1]: ${t.width}`);
        }
      }
    }
  }

  const layoutSummary = [
    `thresholds: minPinDistance=${MIN_PIN_DISTANCE}, minEntryPinDistance=${MIN_ENTRY_PIN_DISTANCE}`,
    minPinPair ? `min pin-to-pin distance: ${fmt(minPinDist)} (${minPinPair})` : 'min pin-to-pin distance: n/a (< 2 valid pins)',
    minEntrySlot ? `min entry-to-pin distance: ${fmt(minEntryDist)} (entry <-> ${minEntrySlot})` : 'min entry-to-pin distance: n/a (no entry)',
    `territories checked in registeredRegionArt/: ${checkedTerritories}`,
  ];
  pushCheck('mapLayout', layoutErrors.length === 0 ? 'PASS' : 'FAIL', [...layoutSummary, ...layoutErrors]);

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

const PYTHON_WEBP_HELPER = `
import base64, hashlib, io, json, sys
from colorsys import rgb_to_hsv
from PIL import Image

png_path = sys.argv[1]
layer_key = sys.argv[2]
target_w = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] else None
target_h = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4] else None
quality = int(sys.argv[5]) if len(sys.argv) > 5 and sys.argv[5] else None

with Image.open(png_path) as raw:
    if raw.format != 'PNG':
        raise ValueError(f'Expected PNG format for {layer_key}, got {raw.format}')
    src = raw.convert('RGBA')

if target_w is not None and target_h is not None and src.size != (target_w, target_h):
    resample = getattr(getattr(Image, 'Resampling', Image), 'LANCZOS')
    src = src.resize((target_w, target_h), resample)

width, height = src.size
pixels = list(src.getdata())
src_alpha = [p[3] for p in pixels]

purple_pixels = 0
strong_purple_pixels = 0
purple_sample = None
strong_purple_sample = None
visible_pixels = 0
for idx, (r, g, b, a) in enumerate(pixels):
    if a <= 16:
        continue
    visible_pixels += 1
    h, s, v = rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    hue_deg = h * 360.0
    if 255.0 <= hue_deg <= 315.0 and s >= 0.35 and v >= 0.15:
        purple_pixels += 1
        if purple_sample is None:
            purple_sample = {'x': idx % width, 'y': idx // width, 'r': r, 'g': g, 'b': b, 'a': a, 'hueDeg': round(hue_deg, 1)}
        if a >= 64:
            strong_purple_pixels += 1
            if strong_purple_sample is None:
                strong_purple_sample = {'x': idx % width, 'y': idx // width, 'r': r, 'g': g, 'b': b, 'a': a, 'hueDeg': round(hue_deg, 1)}

if strong_purple_pixels >= 8 and visible_pixels > 0 and (strong_purple_pixels / visible_pixels) >= 0.0001:
    print(json.dumps({
        'ok': False,
        'error': 'PURPLE_CONTAMINATION',
        'layer': layer_key,
        'purplePixels': purple_pixels,
        'strongPurplePixels': strong_purple_pixels,
        'visiblePixels': visible_pixels,
        'sample': strong_purple_sample,
    }))
    sys.exit(0)

buf = io.BytesIO()
if quality is not None:
    src.save(buf, format='WEBP', quality=quality, method=6)
else:
    src.save(buf, format='WEBP', lossless=True, exact=True)
webp_bytes = buf.getvalue()

with Image.open(io.BytesIO(webp_bytes)) as decoded:
    dec_rgba = decoded.convert('RGBA')
    dec_size = dec_rgba.size
    dec_alpha = [p[3] for p in dec_rgba.getdata()]

if dec_size != (width, height) or dec_alpha != src_alpha:
    mismatch = sum(1 for a1, a2 in zip(src_alpha, dec_alpha) if a1 != a2)
    print(json.dumps({
        'ok': False,
        'error': 'ALPHA_MISMATCH',
        'layer': layer_key,
        'width': width,
        'height': height,
        'decodedSize': list(dec_size),
        'mismatchedPixels': mismatch,
    }))
    sys.exit(0)

print(json.dumps({
    'ok': True,
    'layer': layer_key,
    'width': width,
    'height': height,
    'bytes': len(webp_bytes),
    'sha256': hashlib.sha256(webp_bytes).hexdigest(),
    'purplePixels': purple_pixels,
    'strongPurplePixels': strong_purple_pixels,
    'visiblePixels': visible_pixels,
    'quality': quality,
    'alphaExact': True,
    'url': 'data:image/webp;base64,' + base64.b64encode(webp_bytes).decode('ascii'),
}))
`;

function parseDepthArtModule(content) {
  if (content === null) return {};
  const idx = content.indexOf(DEPTH_ART_MARKER);
  if (idx === -1) throw new Error(`Unexpected ${depthArtPath} layout (missing depthMapArtData export)`);
  const tail = content.slice(idx + DEPTH_ART_MARKER.length).trim();
  if (!tail.endsWith(';')) throw new Error(`Unexpected ${depthArtPath} layout (missing trailing semicolon)`);
  const parsed = JSON.parse(tail.slice(0, -1));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid object literal in ${depthArtPath}`);
  }
  return parsed;
}

function renderDepthArtModule(data) {
  const sorted = Object.fromEntries(
    Object.keys(data).sort().map(depthId => [
      depthId,
      Object.fromEntries(
        Object.keys(data[depthId]).sort().map(layer => [layer, data[depthId][layer]]),
      ),
    ]),
  );
  return `${DEPTH_ART_PREFIX}${DEPTH_ART_MARKER}${JSON.stringify(sorted, null, 2)};\n`;
}

function validateWebpDataUrl(dataUrl, label) {
  const prefix = 'data:image/webp;base64,';
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) {
    throw new Error(`Invalid WebP data URL for ${label}`);
  }
  const bytes = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  if (bytes.length < 16 || bytes.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      bytes.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`Invalid RIFF/WEBP header for ${label}`);
  }
  const chunk = bytes.subarray(12, 16).toString('ascii');
  if (!['VP8X', 'VP8 ', 'VP8L'].includes(chunk)) {
    throw new Error(`Unsupported WebP chunk ${chunk} for ${label}`);
  }
  return bytes;
}

function convertAndValidatePng(pngAbsPath, layerKey, options = {}) {
  const args = [
    '-c',
    PYTHON_WEBP_HELPER,
    pngAbsPath,
    layerKey,
    options.width != null ? String(options.width) : '',
    options.height != null ? String(options.height) : '',
    options.quality != null ? String(options.quality) : '',
  ];
  const result = spawnSync('python3', args, {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  if (result.error) throw new Error(`Failed to run python3/Pillow converter: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`Image conversion failed for ${layerKey}: ${result.stderr.trim() || result.stdout.trim()}`);
  }
  let payload;
  try {
    payload = JSON.parse(result.stdout);
  } catch {
    throw new Error(`Invalid converter output for ${layerKey}: ${result.stdout.slice(0, 200)}`);
  }
  if (!payload.ok) {
    if (payload.error === 'PURPLE_CONTAMINATION') {
      const s = payload.sample;
      const strongCount = payload.strongPurplePixels ?? payload.purplePixels;
      throw new Error(
        `Rejected ${layerKey}: purple contamination detected (${strongCount}/${payload.visiblePixels} visible pixels with alpha>=64; totalPurple=${payload.purplePixels}; sample at (${s.x},${s.y}) rgb(${s.r},${s.g},${s.b}) a=${s.a} hue=${s.hueDeg}). Purple is reserved for boss/abyss/unique colors.`,
      );
    }
    if (payload.error === 'ALPHA_MISMATCH') {
      throw new Error(
        `Rejected ${layerKey}: WebP alpha channel does not match source PNG (${payload.mismatchedPixels} mismatched pixels; decodedSize=${payload.decodedSize.join('x')}).`,
      );
    }
    throw new Error(`Rejected ${layerKey}: ${payload.error || 'unknown conversion error'}`);
  }
  validateWebpDataUrl(payload.url, layerKey);
  if (payload.alphaExact !== true) {
    throw new Error(`Rejected ${layerKey}: alphaExact flag is not true`);
  }
  return payload;
}

function resolveManifestPng(manifestDir, rawRelPath, layerKey) {
  if (typeof rawRelPath !== 'string' || !rawRelPath.trim()) {
    throw new Error(`Manifest layer "${layerKey}" must be a non-empty relative PNG path`);
  }
  if (isAbsolute(rawRelPath) || rawRelPath.includes('\\')) {
    throw new Error(`Manifest layer "${layerKey}" must use a relative POSIX path: ${rawRelPath}`);
  }
  const abs = resolve(manifestDir, rawRelPath);
  const relFromManifest = relative(manifestDir, abs);
  if (relFromManifest.startsWith('..') || isAbsolute(relFromManifest)) {
    throw new Error(`Manifest layer "${layerKey}" escapes manifest directory: ${rawRelPath}`);
  }
  if (extname(abs).toLowerCase() !== '.png') {
    throw new Error(`Manifest layer "${layerKey}" must be a .png file: ${rawRelPath}`);
  }
  const info = lstatSync(abs);
  if (info.isSymbolicLink()) throw new Error(`Symbolic link not allowed for layer "${layerKey}": ${rawRelPath}`);
  if (!info.isFile()) throw new Error(`Expected a regular file for layer "${layerKey}": ${rawRelPath}`);
  return abs;
}

function resolveManifestLayer(manifestDir, rawEntry, layerKey) {
  if (typeof rawEntry === 'string') {
    return { pngAbs: resolveManifestPng(manifestDir, rawEntry, layerKey), width: null, height: null, quality: null };
  }
  if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
    throw new Error(`Manifest layer "${layerKey}" must be a relative PNG path string or an object { path, width?, height?, quality? }`);
  }
  const allowed = new Set(['path', 'width', 'height', 'quality']);
  for (const k of Object.keys(rawEntry)) {
    if (!allowed.has(k)) {
      throw new Error(`Manifest layer "${layerKey}" has unknown property "${k}"`);
    }
  }
  const pngAbs = resolveManifestPng(manifestDir, rawEntry.path, layerKey);
  const hasWidth = rawEntry.width !== undefined && rawEntry.width !== null;
  const hasHeight = rawEntry.height !== undefined && rawEntry.height !== null;
  if (hasWidth !== hasHeight) {
    throw new Error(`Manifest layer "${layerKey}" must specify both width and height together`);
  }
  let width = null;
  let height = null;
  if (hasWidth) {
    if (!Number.isInteger(rawEntry.width) || rawEntry.width <= 0 ||
        !Number.isInteger(rawEntry.height) || rawEntry.height <= 0) {
      throw new Error(`Manifest layer "${layerKey}" width and height must be positive integers`);
    }
    width = rawEntry.width;
    height = rawEntry.height;
  }
  let quality = null;
  if (rawEntry.quality !== undefined && rawEntry.quality !== null) {
    if (!Number.isInteger(rawEntry.quality) || rawEntry.quality < 1 || rawEntry.quality > 100) {
      throw new Error(`Manifest layer "${layerKey}" quality must be an integer between 1 and 100`);
    }
    quality = rawEntry.quality;
  }
  return { pngAbs, width, height, quality };
}

async function planAssets(dir, depth, manifestArg, engine) {
  if (!manifestArg) throw new Error('assets requires --from <manifest.json>');
  const depthPath = dir + '/depth.json';
  const def = readJson(depthPath);
  if (def.depth !== depth || def.depthId !== `DEPTH_${depth}`) {
    throw new Error(`depth.json depth/depthId mismatch for --depth ${depth}`);
  }
  const statePath = dir + '/.assets-state';
  if (read(statePath) !== null) {
    throw new Error(`Assets already registered for ${def.depthId}. Run undo-assets --depth ${depth} --write first.`);
  }

  const manifestAbs = resolve(manifestArg);
  const manifestInfo = lstatSync(manifestAbs);
  if (manifestInfo.isSymbolicLink() || !manifestInfo.isFile()) {
    throw new Error(`Manifest must be a regular file: ${manifestArg}`);
  }
  const manifest = JSON.parse(readFileSync(manifestAbs, 'utf8'));
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Manifest must be a JSON object');
  }
  let layers = manifest;
  if (Object.hasOwn(manifest, 'layers')) {
    if (manifest.depthId !== undefined && manifest.depthId !== def.depthId) {
      throw new Error(`Manifest depthId (${manifest.depthId}) does not match ${def.depthId}`);
    }
    if (!manifest.layers || typeof manifest.layers !== 'object' || Array.isArray(manifest.layers)) {
      throw new Error('Manifest "layers" must be a JSON object mapping layer keys to PNG paths');
    }
    layers = manifest.layers;
  }
  const keys = Object.keys(layers);
  if (keys.length === 0) throw new Error('Manifest must specify at least one layer entry');
  const allowedKeys = new Set(DEPTH_MAP_LAYER_KEYS);
  for (const key of keys) {
    if (!allowedKeys.has(key)) {
      throw new Error(`Unknown depth map layer key "${key}". Allowed keys: ${DEPTH_MAP_LAYER_KEYS.join(', ')}`);
    }
  }

  const manifestDir = dirname(manifestAbs);
  const convertedRecord = {};
  const assetReports = [];
  for (const key of keys.sort()) {
    const entry = resolveManifestLayer(manifestDir, layers[key], key);
    const converted = convertAndValidatePng(entry.pngAbs, key, entry);
    convertedRecord[key] = {
      width: converted.width,
      height: converted.height,
      url: converted.url,
    };
    assetReports.push({
      key,
      width: converted.width,
      height: converted.height,
      bytes: converted.bytes,
      sha256: converted.sha256,
      alphaExact: converted.alphaExact,
      purplePixels: converted.purplePixels,
      strongPurplePixels: converted.strongPurplePixels ?? 0,
      quality: converted.quality ?? null,
    });
  }

  const previousContent = read(depthArtPath);
  const artData = parseDepthArtModule(previousContent);
  if (Object.hasOwn(artData, def.depthId)) {
    throw new Error(`${def.depthId} already exists in ${depthArtPath}. Run undo-assets --depth ${depth} --write first.`);
  }
  const nextArtData = { ...artData, [def.depthId]: convertedRecord };
  const nextContent = renderDepthArtModule(nextArtData);
  const digests = executionDigests(engine);
  assertDigests(engine, digests);

  const totalBytes = assetReports.reduce((sum, r) => sum + r.bytes, 0);
  console.log(`[PASS] alpha parity & purple check passed for ${assetReports.length} layer(s) (total=${totalBytes}B)`);
  for (const r of assetReports) {
    const modeLabel = r.quality != null ? `q=${r.quality}` : 'lossless';
    console.log(`  ${r.key}: ${r.width}x${r.height} webp ${modeLabel} (${r.bytes}B, sha256=${r.sha256.slice(0, 12)}, alphaExact=${r.alphaExact}, purple=${r.purplePixels}, strongPurple=${r.strongPurplePixels})`);
  }
  console.log('[INFO] textContaminationCheck: skipped (no OCR binary installed; manual visual review required)');

  const statePayload = {
    depthId: def.depthId,
    artPath: depthArtPath,
    previousArtSha256: previousContent === null ? null : sha(previousContent),
    nextArtSha256: sha(nextContent),
    addedKeys: Object.keys(convertedRecord).sort(),
    rulesDigests: digests,
    assets: assetReports,
  };

  return [
    [depthArtPath, nextContent],
    [statePath, json(statePayload)],
  ];
}

async function undoAssets(dir, depth, engine) {
  const statePath = dir + '/.assets-state';
  const rawState = read(statePath);
  if (rawState === null) throw new Error(`No ${statePath} found for depth ${depth}`);
  const state = JSON.parse(rawState);
  if (state.artPath !== depthArtPath || state.depthId !== `DEPTH_${depth}`) {
    throw new Error('Invalid .assets-state record');
  }
  const currentContent = read(depthArtPath);
  if (currentContent === null || sha(currentContent) !== state.nextArtSha256) {
    throw new Error(`${depthArtPath} changed since assets were registered. Preserve changes and undo manually.`);
  }
  const artData = parseDepthArtModule(currentContent);
  if (!Object.hasOwn(artData, state.depthId)) {
    throw new Error(`${state.depthId} is missing from ${depthArtPath}`);
  }
  const nextArtData = { ...artData };
  delete nextArtData[state.depthId];
  const restored = renderDepthArtModule(nextArtData);
  if (state.previousArtSha256 !== null && sha(restored) !== state.previousArtSha256) {
    throw new Error('Restored depthMapArtData.ts hash mismatch; aborting undo-assets');
  }
  if (state.rulesDigests) {
    assertDigests(engine, state.rulesDigests);
  }
  return [
    [depthArtPath, restored],
    [statePath, null],
  ];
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
  if (!['scaffold', 'register', 'add-region', 'check', 'version', 'measure', 'assets', 'undo-assets', 'undo'].includes(command)) throw new Error(usage);
  const options = { depth: { type: 'string' }, 'dry-run': { type: 'boolean' } };
  if (!['check', 'measure'].includes(command)) options.write = { type: 'boolean' };
  if (['check', 'measure', 'version'].includes(command)) options.json = { type: 'boolean' };
  if (command === 'version') {
    options['keep-latest'] = { type: 'boolean' };
    options['growth-only'] = { type: 'boolean' };
    options['plan-out'] = { type: 'string' };
  }
  if (command === 'measure') {
    options.plan = { type: 'string' };
    options.ruleset = { type: 'string' };
  }
  if (command === 'scaffold') {
    for (const name of ['label', 'slots', 'requires-depth-boss', 'requires-region', 'requires-area']) {
      options[name] = { type: 'string' };
    }
  }
  if (command === 'add-region') {
    options.slot = { type: 'string' };
    options.id = { type: 'string' };
  }
  if (command === 'assets') {
    options.from = { type: 'string' };
  }
  const { values } = parseArgs({ args, options });
  if (values.write && values['dry-run']) throw new Error('Use either --write or --dry-run');
  const depth = positive(values.depth, '--depth');
  const dir = `${depthsRoot}/depth-${depth}`;

  const lock = join(root, depthsRoot, '.depth-cli-lock');
  if (values.write) mkdirSync(lock);
  try {
    const engine = command === 'undo' ? null : await import('../packages/cardinal-engine/dist/index.js');
    if (command === 'measure') return measure(dir, depth, engine, values);
    if (command === 'version') return await version(dir, depth, engine, values);
    if (command === 'check') return await check(dir, depth, engine, Boolean(values.json));
    let summary = null;
    let changes;
    if (command === 'add-region') {
      const plan = planAddRegion(dir, depth, values.slot, values.id, engine);
      changes = plan.changes;
      summary = plan.summary;
    } else {
      changes = command === 'scaffold' ? scaffold(dir, depth, values, engine)
        : command === 'register' ? await register(dir, depth, engine)
        : command === 'assets' ? await planAssets(dir, depth, values.from, engine)
        : command === 'undo-assets' ? await undoAssets(dir, depth, engine)
        : await undo(dir, depth);
    }
    const removeScaffold = changes.some(([path, next]) => path.endsWith('/.scaffold-state') && next === null);
    if (removeScaffold) {
      const names = readdirSync(join(root, dir));
      if (names.some(name => !['depth.json', '.scaffold-state'].includes(name))) {
        throw new Error('Scaffold directory contains additional entries');
      }
    }
    console.log(values.write ? 'WRITE' : 'DRY RUN');
    if (changes.length === 0) {
      console.log('  (no changes)');
    }
    for (const [path, next] of changes) {
      console.log(`  ${next === null ? 'remove' : read(path) === null ? 'create' : 'update'} ${path}`);
    }
    if (summary) console.log(summary);
    if (values.write && changes.length > 0) {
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
