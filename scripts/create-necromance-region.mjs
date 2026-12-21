#!/usr/bin/env node
import {
  closeSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { filesUnder, loadRegistry, preflight, REGISTRY_PATH, sha, stable } from './lib/necromance-provenance.mjs';
import {
  buildUnifiedUpdatePlan, formatEditionsManifest, formatJson, nextMinor,
  parseEditionsManifest, verifyStagedUpdatePlan,
} from './lib/edition-update-plan.mjs';
import {
  REGION_ART_DIR, REGION_ART_INDEX, readRegisteredRegionArt, regionArtFileSource,
  regionArtIndexSource, regionArtPath,
} from './lib/registered-region-art.mjs';

const standalone = resolve(process.argv[1] ?? '.') === fileURLToPath(import.meta.url);
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const root = process.env.NB_REGION_CLI_ROOT
  ? resolve(process.env.NB_REGION_CLI_ROOT)
  : process.env.NB_DEPTH_CLI_ROOT
    ? resolve(process.env.NB_DEPTH_CLI_ROOT)
    : repoRoot;
const engineSource = 'packages/cardinal-engine/src';
const regions = engineSource + '/execution/regions';
const indexPath = regions + '/index.ts';
const editionsPath = regions + '/editions.json';
const usage = `Usage: node scripts/create-necromance-region.mjs <command> [options]
  scaffold --id <kebab-id> --name <name> --areas <count> --level-band <entry-cap>
           [--depth <depth>] [--requires-region-clear <region-id>] [--write]
  register --id <kebab-id> [--write]
  version  --id <kebab-id> [--area-ids <id,id,...>] [--quest-ids <id,id,...>] [--no-quests]
           [--plan-out <plan.json>] [--json] [--write]
  version  --id rusted-triumphal-road --verify-history
  bake-boss --id <kebab-id> --from <summary.json[,summary.json,...]> [--plan-out <plan.json>] [--json] [--write]
  enable-quests --id <kebab-id> [--quest-ids <id,id,...>] [--plan-out <plan.json>] [--json] [--write]
  assets --id <kebab-id> --from <manifest.json> [--write]
  undo-assets --id <kebab-id> [--write]
  undo-version --id <kebab-id> [--write]
  check    --id <kebab-id>
  undo     --id <kebab-id> [--write]
Assets registers a UI-only entry for a built region. Undo-assets removes that entry.
A manifest containing only "route" adds or updates the route for an existing entry.
Optional route: {"file":"route.webp","fromRegionId":"NR_PREVIOUS_REGION","x":0.49,
                 "y":0.57,"width":0.49,"height":0.20,"flipX":true}.
Manifest paths are relative to the manifest. Images must be WebP.
Manifest shape:
  { "pin": {"x":0.75,"y":0.2}, "territory": {"file":"land.webp","x":0.75,"y":0.33,"width":0.3},
    "emblem":"emblem.webp", "areas":{"AREA_ID":{"scenery":"scenery.webp",
    "boss":"boss.webp","background":"battle.webp"}} }
Pin and territory geometry are fractions of the world board. The pin uses a shared
state icon by default. Optional depthBoss accepts boss, background and fog files.
Optional skills maps ability IDs to icon files. The optional "pinIcons" maps currentPin, unlockedPin, lockedPin
and clearedPin to custom WebP files. Include each implemented area in the manifest.
Writes require --write. Undo first removes registration, then removes unedited scaffold files.
Version adds supply, campaign, equipment and balance IDs. It inherits tuning and quests.
Version enables all remaining implemented areas by default. Undo-version removes the
last generated edition of the specified region; use it only before distributing saves.
Bake-boss uses measured HP, attack and defense overrides from the current parent.
Enable-quests adds registered quests in visible areas. Both append an edition.
Rebuild, then measure again with "ruleset" set to the new supply version and without overrides.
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
  const questPaths = sourcePaths.filter(path => /^quests\/[a-zA-Z0-9_-]+\.json$/.test(path.slice(dir.length + 1)));
  if (sourcePaths.length !== areaPaths.length + questPaths.length + 1) throw new Error('Expected region.json, areas/<name>.json and quests/<name>.json files');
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
  const imports = [regionPath, ...areaPaths, ...questPaths].map((path, n) =>
    `import ${prefix}_${n} from './${path.slice(regions.length + 1)}' with { type: 'json' };\n`).join('');
  const row = `  [${prefix}_0.regionId]: buildRegisteredRegionEntry(${prefix}_0, [${areaPaths.map((_, n) => `${prefix}_${n + 1}`).join(', ')}], [${questPaths.map((_, n) => `${prefix}_${n + areaPaths.length + 1}`).join(', ')}]),\n`;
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
    [statePath, json({ imports, row, sourcePaths, regionId: region.regionId, rulesDigests: executionDigests(engine) })],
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
    if (state.rulesDigests) {
      assertDigests(engine, state.rulesDigests);
    } else {
      const legacy = Object.keys(engine.NECROMANCE_EXECUTION_REGISTRY).filter(version => !engine.regionEditionForVersion(version));
      if (state.rulesDigest !== sha(stable(executionDigests(engine, legacy)))) {
        throw new Error('Existing execution rulesDigest changed since registration');
      }
      console.log(`[PASS] rulesDigest unchanged for ${legacy.length} execution versions`);
    }
  }
  runCheck(['scripts/sync-necromance-provenance.mjs', '--check', '--engine']);
  runCheck(['--test', 'packages/cardinal-engine/dist/__tests__/necromance-regions.test.js']);
  runCheck(['--test',
    '--test-name-pattern=new save flow, version upgrade chain|saves migrate to RTR_QUESTS_FULL',
    'packages/core-runtime/dist/__tests__/necromance-rusted-triumphal-road.test.js',
  ]);
}

async function undo(dir, id) {
  const region = readJson(dir + '/region.json');
  if (Object.hasOwn(readRegisteredRegionArt(root).catalog, region.regionId)) {
    throw new Error('Run undo-assets before undoing region registration');
  }
  if (readJson(editionsPath).editions.some(edition => edition.regionId === region.regionId)) {
    throw new Error('Undo the region editions before undoing registration');
  }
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

export { nextMinor } from './lib/edition-update-plan.mjs';

function planAreas(engine, entry, parent, requested = undefined) {
  const previous = engine.enabledDefinitionAreaIdsForVersion(parent);
  if (entry.region.depth > 1) {
    const growth = engine.depthGrowthForVersion(parent).find(g => g.depth === entry.region.depth);
    if (!growth || growth.levelCap < entry.region.levelBand.levelCap) {
      throw new Error('Register matching depth growth with create-necromance-depth.mjs version before area activation');
    }
  }
  const available = entry.region.areas.map(area => area.areaId)
    .filter(id => entry.implementedAreaIds.includes(id) && !previous.has(id));
  const selected = requested ?? available;
  if (!selected.length || new Set(selected).size !== selected.length || selected.some(id => !available.includes(id))) {
    throw new Error('Choose distinct, implemented area IDs that are still hidden in the parent version');
  }
  const added = available.filter(id => selected.includes(id));
  const visible = new Set([...previous, ...added]);
  for (const area of entry.region.areas) {
    if (added.includes(area.areaId) && area.requiresAreaClear && !visible.has(area.requiresAreaClear)) {
      throw new Error(`Area prerequisite is hidden: ${area.requiresAreaClear}`);
    }
  }
  const prerequisite = entry.region.unlock.requiresRegionClear;
  if (prerequisite !== 'NR_FALLEN_CAPITAL' && !visible.has(engine.getRegisteredRegion(prerequisite)?.region.clearAreaId)) {
    throw new Error(`Region prerequisite is hidden: ${prerequisite}`);
  }
  return { added, visible };
}

function verifyRustedTriumphalRoad(engine, entry) {
  for (const family of ['OPENING', 'CAMPAIGN', 'EQUIPMENT']) {
    const versions = ['BATTLE_REDESIGN_STAGE2', 'RUSTED_TRIUMPHAL_ROAD_STAGE1',
      'RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING', 'RUSTED_TRIUMPHAL_ROAD_FULL_REGION']
      .map(stage => engine[`NECROMANCE_${family}_${stage}_VERSION`]);
    for (const [parent, target, selection] of [
      [versions[0], versions[1], [entry.region.areas[0].areaId]],
      [versions[2], versions[3], undefined],
    ]) {
      const { visible } = planAreas(engine, entry, parent, selection);
      const expected = engine.enabledDefinitionAreaIdsForVersion(target);
      const quests = engine.enabledDefinitionQuestIdsForVersion(parent);
      const snapshot = ids => engine.getRegisteredDefinitionRegionsSnapshot(ids, quests);
      if (nextMinor(parent) !== target || stable([...visible].sort()) !== stable([...expected].sort()) ||
          stable(snapshot(visible)) !== stable(engine.getRegisteredDefinitionRegionsSnapshot(expected,
            engine.enabledDefinitionQuestIdsForVersion(target)))) {
        throw new Error(`Rusted Triumphal Road history differs at ${target}`);
      }
      console.log(`[PASS] Rusted Triumphal Road ${parent} -> ${target}: ${visible.size} visible areas`);
    }
  }
  const balance = engine.openingBalanceRustedTriumphalRoadStage1Definition;
  if (entry.region.levelBand.levelCap !== balance.levelCap ||
      stable(entry.region.deploymentUnlocks) !== stable(balance.deployment.unlocks)) {
    throw new Error('Rusted Triumphal Road balance inputs differ from the historical edition');
  }
  console.log(`[PASS] Rusted Triumphal Road balance inputs match ${balance.version}`);
}

function planBossBalance(engine, entry, parents, values) {
  const paths = values.from.split(',').map(path => path.trim()).filter(Boolean);
  if (!paths.length || new Set(paths).size !== paths.length) {
    throw new Error('--from requires distinct measurement summary paths');
  }
  const planned = {};
  for (const path of paths) {
    const [encounterId, bps] = planBossBalanceOne(engine, entry, parents, path);
    if (Object.hasOwn(planned, encounterId)) throw new Error(`Duplicate encounter measurement: ${encounterId}`);
    planned[encounterId] = bps;
  }
  const changes = Object.fromEntries(Object.entries(planned).filter(([, bps]) => Object.keys(bps).length));
  if (!Object.keys(changes).length) throw new Error('Measurements contain no new HP, attack or defense overrides');
  return changes;
}

function planBossBalanceOne(engine, entry, parents, path) {
  const summary = JSON.parse(readFileSync(resolve(path), 'utf8'));
  const { target, tuning, version } = summary;
  const area = entry.areasById[target?.areaId];
  const quest = target && engine.getRegisteredQuestByEncounter(target.encounterId, parents.supply)?.quest;
  const isBoss = (area?.boss.encounterId === target?.encounterId && area?.bossTileId === target?.tile) ||
    (area?.depthBoss && area.depthBoss.encounterId === target?.encounterId && area.depthBoss.tileId === target?.tile);
  const isEliteQuest = quest?.kind === 'ELITE_HUNT' && quest.areaId === area?.areaId && quest.tileId === target.tile;
  if (!/^scripts\/measure-necromance-boss\.mjs( \(merged from \d+ shards\))?$/.test(summary.tool ?? '') ||
      summary.schemaVersion !== '1.0.0' ||
      !area || (!isBoss && !isEliteQuest) || area.boardVersion !== target.boardVersion || !engine.enabledDefinitionAreaIdsForVersion(parents.supply).has(area.areaId)) {
    throw new Error('Expected a measurement summary for a visible boss or enabled elite quest and its current board in this region');
  }
  const current = engine.openingBalanceForRegionEdition(parents.supply) ?? engine.openingBalanceBossBreakDefinition;
  for (const [family, versionKey, digestKey] of [
    ['supply', 'rulesetVersion', 'openingRulesDigest'],
    ['equipment', 'equipmentVersion', 'equipmentRulesDigest'],
    ['campaign', 'campaignVersion', 'campaignRulesDigest'],
  ]) {
    if (version?.[versionKey] !== parents[family] ||
        version[digestKey] !== engine.NecromanceExecutionRules.binding(parents[family]).rulesDigest) {
      throw new Error(`Measurement does not match the current ${family} version and rulesDigest`);
    }
  }
  if (version.balanceVersion !== current.version || !Array.isArray(summary.cells) || !summary.cells.length ||
      summary.cells.some(cell => !(cell.reached > 0) || cell.errors !== 0)) {
    throw new Error('Expected a completed measurement against the current balance version');
  }
  const questCombat = isEliteQuest ? quest.encounter.combat : undefined;
  const defaults = questCombat && {
    bossHpBps: questCombat.hpBps ?? 10000,
    bossAttackBps: questCombat.attackBps ?? 10000,
    bossDefBps: 10000,
  };
  const bps = {};
  for (const [field, value] of Object.entries(tuning?.overrides ?? {})) {
    if (value === null) continue;
    if (!engine.regionBossBpsFields.includes(field) || !Number.isSafeInteger(value) || value < 1 ||
        tuning.effectiveBps?.[field] !== value) {
      throw new Error(`Unsupported or invalid measured override: ${field}`);
    }
  }
  for (const field of engine.regionBossBpsFields) {
    const production = current[field][target.encounterId] ?? defaults?.[field] ?? null;
    const effective = tuning?.overrides?.[field] ?? production;
    if (tuning?.productionBps?.[field] !== production || tuning?.effectiveBps?.[field] !== effective) {
      throw new Error(`Measurement does not match current encounter tuning: ${target.encounterId} ${field}`);
    }
    if (effective !== production) bps[field] = effective;
  }
  return [target.encounterId, bps];
}

function planQuests(engine, entry, parents, requested) {
  const visible = engine.enabledDefinitionAreaIdsForVersion(parents.supply);
  const inherited = engine.enabledDefinitionQuestIdsForVersion(parents.supply);
  const available = entry.quests.filter(q => visible.has(q.areaId) && !inherited.has(q.id));
  const selected = requested?.split(',') ?? available.map(q => q.id);
  if (new Set(selected).size !== selected.length || selected.some(id => !available.some(q => q.id === id))) {
    throw new Error('Choose distinct, registered quest IDs in visible areas that are still disabled');
  }
  for (const quest of available.filter(q => selected.includes(q.id))) {
    const { afterAreaClear, previousRequest } = quest.requires;
    if ((afterAreaClear && engine.isRegisteredDefinitionAreaId(afterAreaClear) && !visible.has(afterAreaClear)) ||
        (previousRequest && engine.getRegisteredQuest(previousRequest) &&
          !inherited.has(previousRequest) && !selected.includes(previousRequest))) {
      throw new Error(`Quest prerequisite is hidden: ${quest.id}`);
    }
  }
  return selected;
}

function object(value, fields, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      (fields && Object.keys(value).some(key => !fields.includes(key)))) {
    throw new Error(`Invalid ${label}`);
  }
  return value;
}

function fraction(value, label) {
  if (typeof value !== 'number' || !(value >= 0 && value <= 1)) {
    throw new Error(`${label} must be a fraction between 0 and 1`);
  }
  return value;
}

function webp(manifestPath, file) {
  if (typeof file !== 'string' || !/\.webp$/i.test(file)) throw new Error('Expected a WebP file path');
  const path = resolve(dirname(manifestPath), file);
  if (!lstatSync(path).isFile()) throw new Error(`Expected a regular image file: ${path}`);
  const data = readFileSync(path);
  const invalid = () => new Error(`Invalid WebP image: ${path}`);
  if (data.length < 20 || data.toString('ascii', 0, 4) !== 'RIFF' ||
      data.readUInt32LE(4) !== data.length - 8 || data.toString('ascii', 8, 12) !== 'WEBP') throw invalid();
  const chunk = data.toString('ascii', 12, 16);
  const size = data.readUInt32LE(16);
  if (size > data.length - 20) throw invalid();
  let width, height;
  if (chunk === 'VP8X' && size === 10) {
    width = data.readUIntLE(24, 3) + 1;
    height = data.readUIntLE(27, 3) + 1;
  } else if (chunk === 'VP8 ' && size >= 10 && data.readUIntLE(23, 3) === 0x2a019d) {
    width = data.readUInt16LE(26) & 0x3fff;
    height = data.readUInt16LE(28) & 0x3fff;
  } else if (chunk === 'VP8L' && size >= 5 && data[20] === 0x2f) {
    const packed = data.readUInt32LE(21);
    width = (packed & 0x3fff) + 1;
    height = ((packed >>> 14) & 0x3fff) + 1;
  }
  if (!width || !height) throw invalid();
  return { width, height, url: 'data:image/webp;base64,' + data.toString('base64') };
}

async function planAssets(entry, command, from) {
  const { order, catalog } = readRegisteredRegionArt(root);
  const regionId = entry.region.regionId;
  const artPath = regionArtPath(regionId);
  const originals = new Map([
    [artPath, read(artPath)],
    [REGION_ART_INDEX, read(REGION_ART_INDEX)],
    [REGISTRY_PATH, read(REGISTRY_PATH)],
  ]);
  // Split layout: one JSON per region plus a generated index. The provenance
  // registry buildInputs follow the same add/remove so checks stay green.
  const finish = async nextOrder => {
    const registry = await loadRegistry(root);
    const buildInputs = registry.buildInputs;
    for (const path of [REGION_ART_INDEX, ...nextOrder.map(regionArtPath)]) {
      if (!buildInputs.includes(path)) {
        const at = buildInputs.findIndex(existing => existing > path);
        buildInputs.splice(at === -1 ? buildInputs.length : at, 0, path);
      }
    }
    if (!nextOrder.includes(regionId)) {
      const at = buildInputs.indexOf(artPath);
      if (at !== -1) buildInputs.splice(at, 1);
    }
    const writes = [];
    if (nextOrder.includes(regionId)) writes.push([artPath, regionArtFileSource(catalog[regionId])]);
    writes.push([REGION_ART_INDEX, regionArtIndexSource(nextOrder)]);
    writes.push([REGISTRY_PATH, json(registry)]);
    return {
      originals,
      writes: writes.filter(([path, content]) => originals.get(path) !== content),
      deletes: nextOrder.includes(regionId) ? [] : [artPath],
    };
  };
  if (command === 'undo-assets') {
    if (!Object.hasOwn(catalog, regionId)) throw new Error(`No asset registration for ${regionId}`);
    delete catalog[regionId];
    return finish(order.filter(id => id !== regionId));
  } else {
    if (!entry.implementedAreaIds.length) throw new Error('Implement at least one area before registering assets');
    const manifestPath = resolve(root, from);
    const manifest = object(JSON.parse(readFileSync(manifestPath, 'utf8')),
      ['pin', 'territory', 'pinIcons', 'emblem', 'areas', 'route', 'depthBoss', 'skills'], 'asset manifest');
    const position = (point, label) => ({
      x: fraction(point.x, label + '.x'), y: fraction(point.y, label + '.y'),
    });
    const image = file => webp(manifestPath, file);
    const routeArt = value => {
      const route = object(value, ['file', 'fromRegionId', 'x', 'y', 'width', 'height', 'flipX'], 'route');
      const width = fraction(route.width, 'route.width');
      const height = fraction(route.height, 'route.height');
      if (!width || !height) throw new Error('route width and height must be greater than zero');
      if (route.fromRegionId !== entry.region.unlock.requiresRegionClear) {
        throw new Error('route.fromRegionId must match the prerequisite region');
      }
      if (route.flipX !== undefined && typeof route.flipX !== 'boolean') throw new Error('Invalid route.flipX');
      return { ...position(route, 'route'), width, height, fromRegionId: route.fromRegionId,
        flipX: route.flipX ?? false, url: image(route.file).url };
    };
    if (Object.hasOwn(catalog, regionId)) {
      if (Object.keys(manifest).length !== 1 || !Object.hasOwn(manifest, 'route')) {
        throw new Error(`Assets already registered for ${regionId}; undo-assets first`);
      }
      catalog[regionId].route = routeArt(manifest.route);
      return finish(order);
    }
    const pin = position(object(manifest.pin, ['x', 'y'], 'pin'), 'pin');
    const territory = object(manifest.territory, ['file', 'x', 'y', 'width'], 'territory');
    const width = fraction(territory.width, 'territory.width');
    if (width === 0) throw new Error('territory.width must be greater than zero');
    const areas = object(manifest.areas, entry.implementedAreaIds, 'area assets');
    const pinIcons = object(manifest.pinIcons ?? {},
      ['currentPin', 'unlockedPin', 'lockedPin', 'clearedPin'], 'pinIcons');
    const extras = {};
    if (manifest.depthBoss) {
      const files = object(manifest.depthBoss, ['boss', 'background', 'fog'], 'depthBoss');
      const door = Object.values(entry.areasById).find(area => area.depthBoss)?.depthBoss;
      if (!door) throw new Error('No depth boss for this region');
      extras.depthBoss = {
        boss: { key: door.encounterId, ...image(files.boss) },
        background: { key: door.encounterId, ...image(files.background) },
        fog: image(files.fog).url,
      };
    }
    if (manifest.skills) {
      extras.skills = Object.fromEntries(Object.entries(manifest.skills).map(([key, file]) => {
        if (!/^NRA_[A-Z0-9_]+$/.test(key)) throw new Error('Invalid skill asset ID');
        return [key, image(file).url];
      }));
    }
    catalog[regionId] = {
      pin,
      ...extras,
      ...(Object.hasOwn(manifest, 'route') ? { route: routeArt(manifest.route) } : {}),
      territory: { ...position(territory, 'territory'), width, url: image(territory.file).url },
      pinIcons: Object.fromEntries(Object.entries(pinIcons).map(([key, file]) => [key, image(file).url])),
      emblem: image(manifest.emblem).url,
      areas: Object.fromEntries(entry.implementedAreaIds.map(areaId => {
        const area = object(areas[areaId], ['scenery', 'boss', 'background'], `assets for ${areaId}`);
        const encounterId = entry.areasById[areaId].boss.encounterId;
        return [areaId, {
          scenery: image(area.scenery).url,
          boss: { key: encounterId, ...image(area.boss) },
          background: { key: areaId, ...image(area.background) },
        }];
      })),
    };
  }
  return finish([...order, regionId]);
}

// Share the two independent builds, visibility checks and atomic manifest
// replacement with the depth CLI.
export async function applyEditionUpdatePlan({
  buildPlan,
  values,
  verify = null,
  skipLock = false,
  logSummary = null,
}) {
  const lock = join(root, regions, '.region-cli-lock');
  const acquireLock = Boolean(values.write) && !skipLock;
  if (acquireLock) {
    mkdirSync(join(root, regions), { recursive: true });
    mkdirSync(lock);
  }
  try {
    return await executeEditionUpdatePlan({ buildPlan, values, verify, logSummary });
  } finally {
    if (acquireLock) rmdirSync(lock);
  }
}

export async function versionDepth(regionSlug, values, depthGrowth, verify) {
  return applyEditionUpdatePlan({
    values,
    verify,
    buildPlan: ({ baseline, manifest }) => buildUnifiedUpdatePlan({
      kind: 'depth-version',
      root,
      engine: baseline,
      manifest,
      depth: depthGrowth?.depth ?? null,
      depthGrowth,
      depthGrowthRegionId: readJson(regions + '/' + regionSlug + '/region.json').regionId,
      regionSteps: [],
    }),
  });
}

function readFromRootOrRepo(relPath) {
  const local = read(relPath);
  if (local !== null) return local;
  if (root !== repoRoot) {
    const abs = join(repoRoot, relPath);
    if (existsSync(abs)) return readFileSync(abs, 'utf8');
  }
  throw new Error(`Missing ${relPath}`);
}

async function runProvenancePreflight() {
  if (root === repoRoot) {
    await preflight(root);
    return;
  }
  if (!existsSync(join(root, REGISTRY_PATH))) return;
  const registry = await loadRegistry(root);
  const allInventoriesPresent = registry.inventories.every(inv => existsSync(join(root, inv.root)));
  if (allInventoriesPresent && existsSync(join(root, registry.canonicalDirectory.root))) {
    await preflight(root, registry);
  }
}

function runTsc(args) {
  const result = spawnSync(process.execPath, [join(repoRoot, 'node_modules/typescript/bin/tsc'), ...args], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`TypeScript compile failed: ${args.join(' ')}`);
}

function writePlanArtifact(planOutPath, plan) {
  if (!planOutPath) return;
  const abs = resolve(planOutPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, formatJson(plan));
}

function printEditionPlanSummary({ values, plan, baseline, candidate, verification }) {
  if (values.json) {
    console.log(formatJson(plan));
    return;
  }
  if (verification) {
    console.log(`[PASS] rulesDigest unchanged for ${verification.preservedCount} execution versions`);
  }
  console.log(values.write ? 'WRITE' : 'DRY RUN');
  if (plan.noop) {
    console.log('  no changes');
    console.log(`  latest: ${plan.latest.after} (unchanged)`);
    console.log(`  targetVersions: ${JSON.stringify(plan.targetVersions)}`);
    return;
  }
  console.log(`  update ${editionsPath}`);
  console.log(`  latest: ${plan.latest.before} -> ${plan.latest.after}`);
  if (plan.kind === 'undo-version') {
    const removed = plan.removedEdition;
    console.log(`  remove ${removed.balanceVersion}`);
    for (const version of Object.values(removed.versions)) {
      console.log(`  remove ${version}`);
    }
    return;
  }
  for (const planned of plan.editions) {
    console.log(`  add ${planned.balanceVersion} (${planned.regionId})`);
    for (const [family, version] of Object.entries(planned.versions)) {
      const digest = candidate.NecromanceExecutionRules.binding(version).rulesDigest;
      console.log(`  add ${version} from ${planned.parents[family]}: ${digest}`);
    }
    if (planned.areaIds.length) console.log(`  areas: ${planned.areaIds.join(', ')}`);
    if (planned.questIds?.length) console.log(`  quests: ${planned.questIds.join(', ')}`);
    for (const [encounterId, bps] of Object.entries(planned.bossBalance ?? {})) {
      const balance = baseline.openingBalanceForRegionEdition(planned.parents.supply) ?? baseline.openingBalanceBossBreakDefinition;
      for (const [field, value] of Object.entries(bps)) {
        console.log(`  ${encounterId} ${field}: ${balance[field][encounterId] ?? '(default)'} -> ${value}`);
      }
    }
  }
  console.log(
    `  counts: editions=${plan.counts.editionsAdded}, areas=${plan.counts.areasAdded}, quests=${plan.counts.questsAdded}, ` +
    `equipmentSets=${plan.counts.equipmentSets}, measurementTargets=${plan.counts.measurementTargets}`,
  );
}

async function executeEditionUpdatePlan({ buildPlan, values, verify = null, logSummary = null }) {
  await runProvenancePreflight();
  const paths = await filesUnder(root, engineSource, [], ['.ts', '.json']);
  const inputs = new Map([
    ...paths.map(path => [path, read(path)]),
    ['tsconfig.base.json', readFromRootOrRepo('tsconfig.base.json')],
    ['packages/cardinal-engine/tsconfig.json', readFromRootOrRepo('packages/cardinal-engine/tsconfig.json')],
  ]);
  const scratch = mkdtempSync(join(repoRoot, 'node_modules', '.region-version-'));
  try {
    for (const [path, contents] of inputs) {
      const destination = join(scratch, path);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, contents);
    }
    writeFileSync(join(scratch, 'package.json'), json({ type: 'module' }));
    const compile = async label => {
      const output = join(scratch, label);
      runTsc(['-p', join(scratch, 'packages/cardinal-engine/tsconfig.json'),
        '--outDir', output, '--declaration', 'false', '--declarationMap', 'false']);
      for (const path of paths.filter(path => path.endsWith('.json'))) {
        const destination = join(output, path.slice(engineSource.length + 1));
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, readFileSync(join(scratch, path)));
      }
      return import(pathToFileURL(join(output, 'index.js')).href);
    };

    const baseline = await compile('before');
    // The normal build is an independent reference for versions already compiled.
    const built = await import('../packages/cardinal-engine/dist/index.js');
    const published = root === repoRoot
      ? Object.keys(built.NECROMANCE_EXECUTION_REGISTRY).filter(version =>
          !built.regionEditionForVersion(version) || Object.hasOwn(baseline.NECROMANCE_EXECUTION_REGISTRY, version))
      : Object.keys(built.NECROMANCE_EXECUTION_REGISTRY).filter(version =>
          !built.regionEditionForVersion(version) ||
          (Object.hasOwn(baseline.NECROMANCE_EXECUTION_REGISTRY, version) &&
           stable(built.regionEditionForVersion(version).edition) === stable(baseline.regionEditionForVersion(version)?.edition)));
    if (!values.json) {
      assertDigests(baseline, executionDigests(built, published));
    } else {
      for (const [version, digest] of Object.entries(executionDigests(built, published))) {
        if (!Object.hasOwn(baseline.NECROMANCE_EXECUTION_REGISTRY, version) ||
            baseline.NecromanceExecutionRules.binding(version).rulesDigest !== digest) {
          throw new Error(`Existing rulesDigest changed: ${version}`);
        }
      }
    }

    const original = inputs.get(editionsPath);
    const manifest = parseEditionsManifest(original);
    const plan = await buildPlan({ baseline, built, manifest, inputs, paths });
    if (!plan) return null;

    if (plan.noop) {
      writePlanArtifact(values['plan-out'], plan);
      if (logSummary) logSummary({ values, plan, baseline, candidate: baseline, verification: null });
      else printEditionPlanSummary({ values, plan, baseline, candidate: baseline, verification: null });
      return { plan, verification: null };
    }

    const candidateEditions = plan.kind === 'undo-version'
      ? manifest.editions.slice(0, -1)
      : [...manifest.editions, ...plan.editions];
    const candidateSource = formatEditionsManifest(plan.latest.after, candidateEditions);

    writeFileSync(join(scratch, editionsPath), candidateSource);
    const candidate = await compile('after');
    const verification = verifyStagedUpdatePlan({
      baseline,
      candidate,
      plan,
      customVerify: verify,
    });

    writePlanArtifact(values['plan-out'], plan);
    if (logSummary) logSummary({ values, plan, baseline, candidate, verification });
    else printEditionPlanSummary({ values, plan, baseline, candidate, verification });

    if (values.write) {
      const currentPaths = await filesUnder(root, engineSource, [], ['.ts', '.json']);
      if (stable(paths) !== stable(currentPaths) ||
          paths.some(path => read(path) !== inputs.get(path))) {
        throw new Error('Sources changed during verification; retry with the current files');
      }
      const staged = join(root, regions, '.region-cli-lock', 'editions.json');
      writeFileSync(staged, candidateSource, { flag: 'wx' });
      try {
        renameSync(staged, join(root, editionsPath));
      } finally {
        rmSync(staged, { force: true });
      }
    }
    return { plan, verification };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function versionRegion(dir, command, values) {
  const assetCommand = command === 'assets' || command === 'undo-assets';
  if (assetCommand) {
    await runProvenancePreflight();
    const paths = await filesUnder(root, engineSource, [], ['.ts', '.json']);
    const inputs = new Map([
      ...paths.map(path => [path, read(path)]),
      ['tsconfig.base.json', readFromRootOrRepo('tsconfig.base.json')],
      ['packages/cardinal-engine/tsconfig.json', readFromRootOrRepo('packages/cardinal-engine/tsconfig.json')],
    ]);
    const scratch = mkdtempSync(join(repoRoot, 'node_modules', '.region-version-'));
    try {
      for (const [path, contents] of inputs) {
        const destination = join(scratch, path);
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, contents);
      }
      writeFileSync(join(scratch, 'package.json'), json({ type: 'module' }));
      const output = join(scratch, 'before');
      runTsc(['-p', join(scratch, 'packages/cardinal-engine/tsconfig.json'),
        '--outDir', output, '--declaration', 'false', '--declarationMap', 'false']);
      for (const path of paths.filter(path => path.endsWith('.json'))) {
        const destination = join(output, path.slice(engineSource.length + 1));
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, readFileSync(join(scratch, path)));
      }
      const baseline = await import(pathToFileURL(join(output, 'index.js')).href);
      const built = await import('../packages/cardinal-engine/dist/index.js');
      const published = Object.keys(built.NECROMANCE_EXECUTION_REGISTRY).filter(version =>
        !built.regionEditionForVersion(version) || Object.hasOwn(baseline.NECROMANCE_EXECUTION_REGISTRY, version));
      if (stable(Object.keys(built.NECROMANCE_EXECUTION_REGISTRY).sort()) !==
          stable(Object.keys(baseline.NECROMANCE_EXECUTION_REGISTRY).sort())) {
        throw new Error('Execution registry differs from the built engine. Rebuild cardinal-engine.');
      }
      assertDigests(baseline, executionDigests(built, published));
      const regionId = readJson(dir + '/region.json').regionId;
      const entry = baseline.getRegisteredRegion(regionId);
      if (!entry || stable(entry.region) !== stable(readJson(dir + '/region.json'))) {
        throw new Error('Register the region before running ' + command);
      }
      // Only the UI catalog is staged. The engine snapshot above is the rules input for both states.
      const plan = await planAssets(entry, command, values.from);
      console.log(values.write ? 'WRITE' : 'DRY RUN');
      console.log(`  ${command === 'assets' ? 'register' : 'remove'} ${regionId} in ${regionArtPath(regionId)}`);
      if (command === 'assets') console.log(`  map and area assets for: ${entry.implementedAreaIds.join(', ')}`);
      if (values.write) {
        if ([...plan.originals].some(([path, contents]) => read(path) !== contents) ||
            stable(paths) !== stable(await filesUnder(root, engineSource, [], ['.ts', '.json'])) ||
            paths.some(path => read(path) !== inputs.get(path))) {
          throw new Error('Sources changed during verification; retry with the current files');
        }
        mkdirSync(join(root, REGION_ART_DIR), { recursive: true });
        plan.writes.forEach(([path, content], n) => {
          const staged = join(root, regions, '.region-cli-lock', `region-art-${n}`);
          writeFileSync(staged, content, { flag: 'wx' });
          try {
            renameSync(staged, join(root, path));
          } finally {
            rmSync(staged, { force: true });
          }
        });
        for (const path of plan.deletes) rmSync(join(root, path), { force: true });
      }
      return;
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  return executeEditionUpdatePlan({
    values,
    buildPlan: ({ baseline, manifest }) => {
      const regionId = readJson(dir + '/region.json').regionId;
      const entry = baseline.getRegisteredRegion(regionId);
      if (!entry || stable(entry.region) !== stable(readJson(dir + '/region.json'))) {
        throw new Error('Register the region before running ' + command);
      }
      if (values['verify-history']) {
        if (regionId !== 'NR_RUSTED_TRIUMPHAL_ROAD' || values.write || values['area-ids']) {
          throw new Error('--verify-history is a read-only check for rusted-triumphal-road');
        }
        verifyRustedTriumphalRoad(baseline, entry);
        return null;
      }
      if (command === 'undo-version') {
        return buildUnifiedUpdatePlan({
          kind: 'undo-version',
          root,
          engine: baseline,
          manifest,
          undoRegionId: regionId,
        });
      }
      if (command === 'bake-boss') {
        const last = manifest.editions.at(-1);
        const parents = last?.versions ?? {
          supply: baseline.NECROMANCE_OPENING_BOSS_BREAK_VERSION,
          campaign: baseline.NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION,
          equipment: baseline.NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
        };
        const bossBalance = planBossBalance(baseline, entry, parents, values);
        return buildUnifiedUpdatePlan({
          kind: 'bake-boss',
          root,
          engine: baseline,
          manifest,
          depth: entry.region.depth,
          regionSteps: [{
            regionId,
            regionDirRel: dir,
            activateAreas: false,
            includeQuests: false,
          }],
          bossBalance,
          bossBalanceRegionId: regionId,
        });
      }
      if (command === 'enable-quests') {
        const requestedQuestIds = values['quest-ids']?.split(',').map(s => s.trim()).filter(Boolean);
        return buildUnifiedUpdatePlan({
          kind: 'enable-quests',
          root,
          engine: baseline,
          manifest,
          depth: entry.region.depth,
          regionSteps: [{
            regionId,
            regionDirRel: dir,
            activateAreas: false,
            includeQuests: true,
            requestedQuestIds,
            allowAlreadyEnabledQuests: true,
          }],
        });
      }
      // command === 'version'
      if (values['no-quests'] && values['quest-ids']) {
        throw new Error('Cannot combine --no-quests and --quest-ids');
      }
      const requestedAreaIds = values['area-ids']?.split(',').map(s => s.trim()).filter(Boolean);
      const requestedQuestIds = values['quest-ids']?.split(',').map(s => s.trim()).filter(Boolean);
      return buildUnifiedUpdatePlan({
        kind: 'region-version',
        root,
        engine: baseline,
        manifest,
        depth: entry.region.depth,
        regionSteps: [{
          regionId,
          regionDirRel: dir,
          activateAreas: true,
          includeQuests: !values['no-quests'],
          requestedAreaIds,
          requestedQuestIds,
          allowAlreadyEnabledQuests: true,
        }],
      });
    },
  });
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === '--help' || command === undefined) {
    console.log(usage);
    return;
  }
  const editionCommands = ['version', 'undo-version', 'bake-boss', 'enable-quests', 'assets', 'undo-assets'];
  if (!['scaffold', 'register', 'check', 'undo', ...editionCommands].includes(command)) throw new Error(usage);
  const options = { id: { type: 'string' }, 'dry-run': { type: 'boolean' } };
  if (command !== 'check') options.write = { type: 'boolean' };
  if (command === 'scaffold') for (const name of ['name', 'areas', 'level-band', 'depth', 'requires-region-clear']) {
    options[name] = { type: 'string' };
  }
  if (command === 'version') {
    options['area-ids'] = { type: 'string' };
    options['quest-ids'] = { type: 'string' };
    options['no-quests'] = { type: 'boolean' };
    options['verify-history'] = { type: 'boolean' };
    options['plan-out'] = { type: 'string' };
    options.json = { type: 'boolean' };
  }
  if (command === 'bake-boss') {
    options.from = { type: 'string' };
    options['plan-out'] = { type: 'string' };
    options.json = { type: 'boolean' };
  }
  if (command === 'assets') options.from = { type: 'string' };
  if (command === 'enable-quests') {
    options['quest-ids'] = { type: 'string' };
    options['plan-out'] = { type: 'string' };
    options.json = { type: 'boolean' };
  }
  const { values } = parseArgs({ args, options });
  if (values.write && values['dry-run']) throw new Error('Use either --write or --dry-run');
  if (command === 'bake-boss' && !values.from) throw new Error('--from <summary.json> is required');
  if (command === 'assets' && !values.from) throw new Error('--from <manifest.json> is required');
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
    if (editionCommands.includes(command)) return await versionRegion(dir, command, values);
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

if (standalone) main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
