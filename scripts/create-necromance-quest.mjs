#!/usr/bin/env node
/**
 * Quest authoring CLI for Necromance Brave (Cardinal Engine / Core Runtime).
 *
 * Usage:
 *   node scripts/create-necromance-quest.mjs <quest.json> [--json]
 *   node scripts/create-necromance-quest.mjs --audit [<quest.json|quest-id>] [--json]
 *   node scripts/create-necromance-quest.mjs --measure <quest-id|quest.json> [--json] [--workers <N>] [--seeds <N>] [--no-auto-tune] [--candidates <hp:atk,...>] [--output-dir <DIR>]
 *   node scripts/create-necromance-quest.mjs --integrate <quest-id|quest.json> [--json] [--dry-run] [--skip-audit]
 *   node scripts/create-necromance-quest.mjs --revert <quest-id> [--json]
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(dirname(__filename), '..');
const AUTHORING_BASE_DIR = 'dist/necromance-verification/quest-authoring';
const MEASURE_BASE_DIR = 'dist/necromance-verification/measure-cli';
const MVP_BASELINE_DIR = 'dist/necromance-verification/opening-balance-mvp-review-verified';

const BOARD_RULES_PATH = 'packages/cardinal-engine/src/execution/NecromanceOpeningBoardRules.ts';
const AREA_BOARD_RULES_PATH = 'packages/cardinal-engine/src/execution/NecromanceAreaBoardRules.ts';
const GROWTH_RULES_PATH = 'packages/cardinal-engine/src/execution/NecromanceOpeningGrowthRules.ts';
const REGIONS_DIR_REL = 'packages/cardinal-engine/src/execution/regions';
const REGIONS_INDEX_PATH = `${REGIONS_DIR_REL}/index.ts`;
const PROVENANCE_REGISTRY_PATH = 'docs/specs/necromance_provenance_registry.json';
const CHOICES_PATH = 'packages/ui-client/src/necromance/OpeningChoices.ts';
const PROVENANCE_SRC_GOVERNANCE_DIR = 'packages/cardinal-engine/src/generated/necromance/governance';
const PROVENANCE_DIST_GOVERNANCE_DIR = 'packages/cardinal-engine/dist/generated/necromance/governance';
const INTEGRATION_LOCK_REL = `${AUTHORING_BASE_DIR}/.integration.lock`;

const USAGE = [
  'Usage:',
  '  node scripts/create-necromance-quest.mjs <quest.json> [--json] [--output-dir <DIR>] [--allow-existing]',
  '  node scripts/create-necromance-quest.mjs --audit [<quest.json|quest-id>] [--json]',
  '  node scripts/create-necromance-quest.mjs --measure <quest-id|quest.json> [--json] [--workers <N>] [--seeds <N>] [--no-auto-tune] [--candidates <hp:atk,...>] [--output-dir <DIR>]',
  '  node scripts/create-necromance-quest.mjs --integrate <quest-id|quest.json> [--json] [--dry-run] [--skip-audit] [--resume] [--quest-file <NAME>]',
  '  node scripts/create-necromance-quest.mjs --revert <quest-id> [--json] [--force]',
].join('\n');

const REQUEST_ID_PATTERN = /^NBQ_[A-Z0-9_]+$/;
const BOARD_VERSION_PATTERN = /^NB-AREA-BOARD-([1-9][0-9]*)\.0\.0$/;
const TILE_ID_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
const ENCOUNTER_ID_PATTERN = /^[A-Z][A-Z0-9_]{2,79}$/;
const SUPPORTED_QUEST_KINDS = ['SIDEPATH', 'ELITE_HUNT'];
const LEGACY_QUEST_KINDS = ['RESCUE', 'HUNT'];
const SUPPORTED_SUPPLY_ITEMS = ['MEDICINE', 'REMNANT'];
const SUPPORTED_SIDEPATH_EVENTS = ['QUIET', 'TALK', 'RECORD'];
const SUPPORTED_ENCOUNTER_HAZARDS = ['NONE', 'POISON', 'STUN'];
const LEGACY_STAGE4_REQUEST_IDS = new Set([
  'NBQ_ROAD_SIDEPATH_1',
  'NBQ_SLUICE_ELITE_HUNT_1',
  'NBQ_ROAD_ELITE_HUNT_1',
  'NBQ_SLUICE_SIDEPATH_1',
]);
const HARDCODED_STAT_KEYS = new Set(['hp', 'maxHp', 'atk', 'attack', 'def', 'defense', 'agi', 'dex', 'rawHp', 'rawAtk']);
const OVERWRITE_REWARD_KEYS = new Set(['overrideBattleReward', 'replaceBattleReward', 'rewardMode', 'extraSupplies', 'supplies']);

const ALLOWED_ROOT_KEYS_COMMON = new Set([
  'id', 'areaId', 'boardVersion', 'areaBoardVersion', 'kind', 'title', 'recommendedLevel', 'requires',
  'entryFrom', 'tileId', 'tile', 'rewardXp', 'brief', 'objectiveText', 'completionText', 'legacyCompatReason',
]);
const ALLOWED_ROOT_KEYS_BY_KIND = {
  SIDEPATH: new Set([...ALLOWED_ROOT_KEYS_COMMON, 'treasureTileId', 'treasureTile', 'supply', 'sidePathEvent', 'treasureEvent']),
  ELITE_HUNT: new Set([...ALLOWED_ROOT_KEYS_COMMON, 'encounter', 'combat', 'battleReward', 'supply']),
};
const ALLOWED_TILE_KEYS = new Set(['id', 'label', 'siteId', 'row', 'x', 'next']);
const ALLOWED_SUPPLY_KEYS = new Set(['item', 'quantity']);
const ALLOWED_EVENT_KEYS = new Set(['kind', 'label']);
const ALLOWED_ENCOUNTER_KEYS = new Set([
  'id', 'label', 'level', 'siteId', 'speciesId', 'rank', 'origin', 'eventId', 'once', 'requires', 'objective', 'hazard', 'combat',
]);
const ALLOWED_COMBAT_KEYS = new Set(['hpBps', 'attackBps', 'firstAttackWindup']);
const ALLOWED_BATTLE_REWARD_KEYS = new Set(['first', 'repeat', 'kind', 'requestId']);
const ALLOWED_BATTLE_REWARD_KINDS = new Set(['ROUTE', 'REQUEST']);

export const AREA_METADATA = {
  COLLAPSED_ROAD: {
    code: 'A',
    order: 0,
    areaId: 'COLLAPSED_ROAD',
    label: '崩落街道',
    constPrefix: 'NECROMANCE_COLLAPSED_ROAD_BOARD',
    rulesPrefix: 'necromanceOpeningBoardRules',
    typePrefix: 'CollapsedRoad',
    tileTypePrefix: 'OpeningBoard',
    tileObjType: 'Tile',
    entryTileId: 'entry',
    exitTileId: 'exit',
    bossTileId: 'deepest',
    defaultProfile: 'LEGACY_COMPAT',
    legacyExceptionReason: 'Collapsed Road extends the legacy V1 board without replacing existing terrain or routes.',
    targetRuns: 5,
    requiresClearedAreaId: null,
    historyField: null,
  },
  OLD_SLUICE: {
    code: 'B',
    order: 1,
    areaId: 'OLD_SLUICE',
    label: '旧水門跡',
    constPrefix: 'NECROMANCE_OLD_SLUICE_BOARD',
    rulesPrefix: 'necromanceOldSluiceAreaRules',
    typePrefix: 'OldSluice',
    tileTypePrefix: 'OldSluice',
    tileObjType: 'OldSluiceV2Tile',
    entryTileId: 'sluice_entry',
    exitTileId: 'sluice_exit',
    bossTileId: 'sluice_boss',
    defaultProfile: 'STANDARD_AREA',
    legacyExceptionReason: null,
    targetRuns: 5,
    requiresClearedAreaId: 'COLLAPSED_ROAD',
    historyField: 'sluice',
  },
  OLD_TOWN_GUARDHOUSE: {
    code: 'C',
    order: 2,
    areaId: 'OLD_TOWN_GUARDHOUSE',
    label: '旧市街の番所（仮）',
    constPrefix: 'NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD',
    rulesPrefix: 'necromanceOldTownGuardhouseAreaRules',
    typePrefix: 'OldTownGuardhouse',
    tileTypePrefix: 'OldTownGuardhouse',
    tileObjType: 'OldTownGuardhouseTile',
    entryTileId: 'guardhouse_entry',
    exitTileId: 'guardhouse_exit',
    bossTileId: 'guardhouse_boss',
    defaultProfile: 'STANDARD_AREA',
    legacyExceptionReason: null,
    targetRuns: 5,
    requiresClearedAreaId: 'OLD_SLUICE',
    historyField: 'guardhouse',
  },
  BELL_TOWER_RUINS: {
    code: 'D',
    order: 3,
    areaId: 'BELL_TOWER_RUINS',
    label: '鐘楼跡（仮）',
    constPrefix: 'NECROMANCE_BELL_TOWER_RUINS_BOARD',
    rulesPrefix: 'necromanceBellTowerRuinsAreaRules',
    typePrefix: 'BellTowerRuins',
    tileTypePrefix: 'BellTowerRuins',
    tileObjType: 'BellTowerRuinsTile',
    entryTileId: 'c_entry',
    exitTileId: 'c_exit',
    bossTileId: 'c_boss',
    defaultProfile: 'MIDBOSS_AREA',
    legacyExceptionReason: null,
    targetRuns: 5,
    requiresClearedAreaId: 'OLD_TOWN_GUARDHOUSE',
    historyField: 'bellTower',
  },
  COLLAPSED_BARRACKS: {
    code: 'E',
    order: 4,
    areaId: 'COLLAPSED_BARRACKS',
    label: '崩れた兵舎',
    constPrefix: 'NECROMANCE_COLLAPSED_BARRACKS_BOARD',
    rulesPrefix: 'necromanceCollapsedBarracksAreaRules',
    typePrefix: 'CollapsedBarracks',
    tileTypePrefix: 'CollapsedBarracks',
    tileObjType: 'CollapsedBarracksTile',
    entryTileId: 'barracks_entry',
    exitTileId: 'barracks_exit',
    bossTileId: 'barracks_boss',
    defaultProfile: 'STANDARD_AREA',
    legacyExceptionReason: null,
    targetRuns: 5,
    requiresClearedAreaId: 'BELL_TOWER_RUINS',
    historyField: 'collapsedBarracks',
  },
  INNER_OSSUARY: {
    code: 'F',
    order: 5,
    areaId: 'INNER_OSSUARY',
    label: '王都内郭の納骨路',
    constPrefix: 'NECROMANCE_INNER_OSSUARY_BOARD',
    rulesPrefix: 'necromanceInnerOssuaryAreaRules',
    typePrefix: 'InnerOssuary',
    tileTypePrefix: 'InnerOssuary',
    tileObjType: 'InnerOssuaryTile',
    entryTileId: 'ossuary_entry',
    exitTileId: 'ossuary_exit',
    bossTileId: 'ossuary_boss',
    defaultProfile: 'STANDARD_AREA',
    legacyExceptionReason: null,
    targetRuns: 5,
    requiresClearedAreaId: 'COLLAPSED_BARRACKS',
    historyField: 'innerOssuary',
  },
  EXECUTION_HALL: {
    code: 'G',
    order: 6,
    areaId: 'EXECUTION_HALL',
    label: '執行の間',
    constPrefix: 'NECROMANCE_EXECUTION_HALL_BOARD',
    rulesPrefix: 'necromanceExecutionHallAreaRules',
    typePrefix: 'ExecutionHall',
    tileTypePrefix: 'ExecutionHall',
    tileObjType: 'ExecutionHallTile',
    entryTileId: 'execution_entry',
    exitTileId: 'execution_exit',
    bossTileId: 'execution_boss',
    defaultProfile: 'REGION_BOSS_AREA',
    legacyExceptionReason: null,
    targetRuns: 1,
    requiresClearedAreaId: 'INNER_OSSUARY',
    historyField: 'executionHall',
  },
};

const AREA_BY_ORDER = Object.values(AREA_METADATA).sort((a, b) => a.order - b.order);

let cachedEngine = null;
let cachedRuntime = null;
let cachedMcp = null;

export async function loadEngine() {
  if (!cachedEngine) {
    cachedEngine = await import('../packages/cardinal-engine/dist/index.js');
  }
  return cachedEngine;
}

async function loadRuntime() {
  if (!cachedRuntime) {
    cachedRuntime = await import('../packages/core-runtime/dist/index.js');
  }
  return cachedRuntime;
}

async function loadMcp() {
  if (!cachedMcp) {
    const auditor = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js');
    const routes = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceRoutes.js');
    const matrix = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceMatrix.js');
    const policies = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalancePolicies.js');
    cachedMcp = { ...auditor, ...routes, ...matrix, ...policies };
  }
  return cachedMcp;
}

function writeAtomic(filePath, contents) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  writeFileSync(tmp, contents);
  try {
    renameSync(tmp, filePath);
  } catch (error) {
    rmSync(tmp, { force: true });
    throw error;
  }
}

function readOptional(filePath) {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function formatJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function parseMajorVersion(boardVersion) {
  if (typeof boardVersion !== 'string') return null;
  const match = BOARD_VERSION_PATTERN.exec(boardVersion);
  return match ? Number.parseInt(match[1], 10) : null;
}

function toCamelCaseIdentifier(questId) {
  const stem = questId.replace(/^NBQ_/, '').toLowerCase();
  const parts = stem.split('_').filter(Boolean);
  const pascal = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('');
  return `necromance${pascal}Rules`;
}

function tsString(value) {
  return JSON.stringify(String(value)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function sha256Text(text) {
  return sha256Buffer(Buffer.from(text, 'utf8'));
}

export function formatDiagnostics(diagnostics, passed) {
  const lines = diagnostics.map(d => {
    const suffix = d.target ? ` [${d.target}]` : '';
    return `${d.code}: ${d.message}${suffix}`;
  });
  lines.push(`${diagnostics.length} diagnostics, ${passed ? 1 : 0} passed.`);
  return lines.join('\n');
}

function getLatestBoardForArea(areaBoards, areaId) {
  const matches = areaBoards.filter(b => b.areaId === areaId);
  if (matches.length === 0) return null;
  return matches.reduce((best, cur) => {
    const bestMajor = parseMajorVersion(best.boardVersion) ?? 0;
    const curMajor = parseMajorVersion(cur.boardVersion) ?? 0;
    return curMajor > bestMajor ? cur : best;
  }, matches[0]);
}

function resolveRegionDirName(regionId) {
  const regionsRoot = resolve(REPO_ROOT, REGIONS_DIR_REL);
  if (!existsSync(regionsRoot)) return null;
  for (const entry of readdirSync(regionsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const regionJsonPath = join(regionsRoot, entry.name, 'region.json');
    if (!existsSync(regionJsonPath)) continue;
    try {
      const parsed = JSON.parse(readFileSync(regionJsonPath, 'utf8'));
      if (parsed?.regionId === regionId) return entry.name;
    } catch {
      // Ignore invalid subdirectories
    }
  }
  return null;
}

export function getAreaMetadata(areaId, engine = null) {
  if (typeof areaId !== 'string' || !areaId) return undefined;
  if (Object.hasOwn(AREA_METADATA, areaId)) {
    return { ...AREA_METADATA[areaId], isDefinitionArea: false };
  }
  if (!engine || typeof engine.getRegisteredRegionArea !== 'function') return undefined;
  const resolved = engine.getRegisteredRegionArea(areaId);
  if (!resolved) return undefined;
  const { region, area, skeleton } = resolved;
  const entryTileId = area.tiles.find(t => t.role === 'ENTRY')?.id ?? null;
  const exitTileId = area.tiles.find(t => t.role === 'EXIT')?.id ?? null;
  const bossTileId = area.tiles.find(t => t.role === 'BOSS')?.id ?? null;
  const defaultProfile = typeof engine.areaBoardValidationProfileForKind === 'function'
    ? engine.areaBoardValidationProfileForKind(skeleton.kind)
    : skeleton.kind === 'MIDBOSS'
      ? 'MIDBOSS_AREA'
      : skeleton.kind === 'REGION_BOSS'
        ? 'REGION_BOSS_AREA'
        : 'STANDARD_AREA';
  const targetRuns = area.growth?.targetRuns ?? (skeleton.kind === 'REGION_BOSS' ? 1 : 5);
  const order = region.areas.findIndex(a => a.areaId === areaId);
  return {
    code: areaId,
    order: order >= 0 ? order : 0,
    areaId,
    label: area.label,
    isDefinitionArea: true,
    regionId: region.regionId,
    regionDir: resolveRegionDirName(region.regionId),
    areaKind: skeleton.kind,
    boardVersion: area.boardVersion,
    entryTileId,
    exitTileId,
    bossTileId,
    defaultProfile,
    legacyExceptionReason: null,
    targetRuns,
    requiresClearedAreaId: skeleton.unlockAfter ?? null,
    area,
    region,
    skeleton,
  };
}

export function isDefinitionAreaId(areaId, engine = null) {
  return Boolean(getAreaMetadata(areaId, engine)?.isDefinitionArea);
}

function getAllSupportedAreaIds(engine = null) {
  const ids = [...Object.keys(AREA_METADATA)];
  if (engine && typeof engine.getRegisteredRegions === 'function') {
    for (const entry of engine.getRegisteredRegions()) {
      for (const areaId of entry.implementedAreaIds) {
        if (!ids.includes(areaId)) ids.push(areaId);
      }
    }
  }
  return ids;
}

function getAllRegisteredDefinitionQuests(engine = null) {
  if (!engine || typeof engine.getRegisteredRegions !== 'function') return [];
  const quests = [];
  for (const entry of engine.getRegisteredRegions()) {
    for (const q of entry.quests ?? []) quests.push(q);
  }
  return quests;
}

export function serializeDefinitionQuestJson(quest) {
  const requires = {};
  if (quest.requires?.afterAreaClear !== undefined) requires.afterAreaClear = quest.requires.afterAreaClear;
  if (quest.requires?.previousRequest !== undefined) requires.previousRequest = quest.requires.previousRequest;
  if (quest.requires?.minSortie !== undefined) requires.minSortie = quest.requires.minSortie;

  const cleanTile = t => ({
    label: t.label,
    siteId: t.siteId,
    row: t.row,
    x: t.x,
    next: [...t.next],
  });

  const out = {
    id: quest.id,
    kind: quest.kind,
    title: quest.title,
    areaId: quest.areaId,
    areaBoardVersion: quest.areaBoardVersion,
    recommendedLevel: quest.recommendedLevel,
    requires,
    entryFrom: quest.entryFrom,
    tileId: quest.tileId,
    tile: cleanTile(quest.tile),
  };

  if (quest.kind === 'SIDEPATH') {
    out.treasureTileId = quest.treasureTileId;
    out.treasureTile = cleanTile(quest.treasureTile);
    out.supply = { item: quest.supply.item, quantity: quest.supply.quantity };
    out.sidePathEvent = { kind: quest.sidePathEvent.kind, label: quest.sidePathEvent.label };
    out.treasureEvent = { kind: quest.treasureEvent.kind, label: quest.treasureEvent.label };
  } else if (quest.kind === 'ELITE_HUNT') {
    const enc = quest.encounter;
    const combat = enc.combat ?? quest.combat ?? { hpBps: 10000, attackBps: 10000, firstAttackWindup: true };
    out.encounter = {
      id: enc.id,
      label: enc.label,
      level: enc.level,
      siteId: enc.siteId,
      speciesId: enc.speciesId,
      rank: enc.rank,
      origin: enc.origin ?? 'ECOLOGICAL_MONSTER',
      eventId: enc.eventId ?? null,
      once: enc.once === true,
      requires: [...enc.requires],
      objective: enc.objective,
      hazard: enc.hazard ?? 'NONE',
      combat: {
        hpBps: combat.hpBps,
        attackBps: combat.attackBps,
        firstAttackWindup: combat.firstAttackWindup !== false,
      },
    };
    if (quest.battleReward) {
      out.battleReward = {
        first: quest.battleReward.first,
        repeat: quest.battleReward.repeat,
      };
    }
    if (quest.supply) {
      out.supply = { item: quest.supply.item, quantity: quest.supply.quantity };
    }
  }

  out.rewardXp = quest.rewardXp ?? 0;
  out.brief = quest.brief;
  out.objectiveText = quest.objectiveText;
  out.completionText = quest.completionText;
  return out;
}

function deriveQuestJsonFileName(quest, regionDir) {
  const questsDir = resolve(REPO_ROOT, REGIONS_DIR_REL, regionDir, 'quests');
  let maxNum = 7;
  if (existsSync(questsDir)) {
    for (const name of readdirSync(questsDir)) {
      const m = /^q(\d+)-.*\.json$/i.exec(name);
      if (m) maxNum = Math.max(maxNum, Number.parseInt(m[1], 10));
    }
  }
  const nextNum = String(maxNum + 1).padStart(2, '0');
  const slug = quest.id
    .replace(/^NBQ_/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `q${nextNum}-${slug}.json`;
}

function deriveQuestImportVarName(fileName, regionDir) {
  const stem = fileName.replace(/\.json$/i, '');
  const qMatch = /^q(\d+)-/i.exec(stem);
  const regionPrefix = regionDir === 'rusted-triumphal-road'
    ? 'rtr'
    : regionDir.split('-').map(p => p[0] ?? '').join('').toLowerCase() || 'reg';
  if (qMatch) {
    return `${regionPrefix}Q${qMatch[1]}Json`;
  }
  const camel = stem
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join('');
  return `${regionPrefix}${camel}Json`;
}

function getAllTileIdsAcrossBoards(areaBoards, engine = null) {
  const byArea = new Map();
  const globalSet = new Set();
  for (const board of areaBoards) {
    let areaSet = byArea.get(board.areaId);
    if (!areaSet) {
      areaSet = new Set();
      byArea.set(board.areaId, areaSet);
    }
    for (const tile of board.tiles) {
      areaSet.add(tile.id);
      globalSet.add(tile.id);
    }
  }
  if (engine && typeof engine.getRegisteredRegions === 'function') {
    for (const entry of engine.getRegisteredRegions()) {
      for (const area of Object.values(entry.areasById)) {
        let areaSet = byArea.get(area.areaId);
        if (!areaSet) {
          areaSet = new Set();
          byArea.set(area.areaId, areaSet);
        }
        for (const tile of area.tiles) {
          areaSet.add(tile.id);
          globalSet.add(tile.id);
        }
      }
      for (const q of entry.quests ?? []) {
        let areaSet = byArea.get(q.areaId);
        if (!areaSet) {
          areaSet = new Set();
          byArea.set(q.areaId, areaSet);
        }
        if (q.tileId) {
          areaSet.add(q.tileId);
          globalSet.add(q.tileId);
        }
        if (q.treasureTileId) {
          areaSet.add(q.treasureTileId);
          globalSet.add(q.treasureTileId);
        }
      }
    }
  }
  return { byArea, globalSet };
}

function getAreaEcologicalSpecies(areaBoards, areaId, engine) {
  const speciesSet = new Set();
  const resolved = engine && typeof engine.getRegisteredRegionArea === 'function'
    ? engine.getRegisteredRegionArea(areaId)
    : null;
  if (resolved) {
    for (const enc of resolved.area.encounters ?? []) {
      if (enc?.speciesId) speciesSet.add(enc.speciesId);
      if (enc?.enemyTarget?.kind === 'SPECIES') speciesSet.add(enc.enemyTarget.speciesId);
    }
    return speciesSet;
  }
  const latest = getLatestBoardForArea(areaBoards, areaId);
  if (latest?.encounters) {
    for (const enc of Object.values(latest.encounters)) {
      if (enc?.speciesId) speciesSet.add(enc.speciesId);
      if (enc?.enemyTarget?.kind === 'SPECIES') speciesSet.add(enc.enemyTarget.speciesId);
    }
  }
  if (areaId === 'COLLAPSED_ROAD') {
    for (const enc of engine.NecromanceOpeningRules.snapshot().encounters) {
      if (enc.speciesId) speciesSet.add(enc.speciesId);
    }
  }
  return speciesSet;
}

function getAllExistingEncounterIds(areaBoards, existingRequests, engine) {
  const ids = new Set();
  for (const enc of engine.NecromanceOpeningRules.snapshot().encounters) {
    ids.add(enc.id);
  }
  for (const req of existingRequests) {
    if ('encounter' in req && req.encounter?.id) ids.add(req.encounter.id);
  }
  for (const board of areaBoards) {
    if (board.encounters) {
      for (const id of Object.keys(board.encounters)) ids.add(id);
    }
  }
  if (engine.necromanceBellTowerMidbossRules?.encounter?.id) {
    ids.add(engine.necromanceBellTowerMidbossRules.encounter.id);
  }
  if (typeof engine.getRegisteredRegions === 'function') {
    for (const entry of engine.getRegisteredRegions()) {
      for (const area of Object.values(entry.areasById)) {
        for (const enc of area.encounters ?? []) {
          if (enc?.id) ids.add(enc.id);
        }
      }
      for (const q of entry.quests ?? []) {
        if (q.encounter?.id) ids.add(q.encounter.id);
      }
    }
  }
  return ids;
}

function getAreaLevelRange(areaId, engine) {
  const resolved = engine && typeof engine.getRegisteredRegionArea === 'function'
    ? engine.getRegisteredRegionArea(areaId)
    : null;
  if (resolved) {
    const depth = resolved.area.depth ?? resolved.region.depth ?? 1;
    const cap = engine.NecromanceRules.levelCap(depth);
    return {
      entryLevel: resolved.skeleton?.entryLevel ?? resolved.region.levelBand?.entryLevel ?? 1,
      targetLevel: resolved.skeleton?.targetLevel ?? resolved.region.levelBand?.levelCap ?? cap,
      budget: resolved.skeleton?.xpBudget ?? null,
      targetRuns: resolved.area.growth?.targetRuns ?? 1,
    };
  }
  const cap = engine.NecromanceRules.levelCap(1);
  if (areaId === 'EXECUTION_HALL') {
    return { entryLevel: 9, targetLevel: cap, budget: null, targetRuns: 1 };
  }
  try {
    const config = engine.resolveOpeningGrowth(areaId);
    return {
      entryLevel: config.entryLevel,
      targetLevel: config.targetLevel ?? cap,
      budget: config.budget,
      targetRuns: config.targetRuns,
    };
  } catch {
    return { entryLevel: 1, targetLevel: cap, budget: null, targetRuns: 5 };
  }
}

export function normalizeQuestShape(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const tileId = raw.tileId ?? raw.tile?.id;
  const treasureTileId = raw.treasureTileId ?? raw.treasureTile?.id;
  return {
    ...raw,
    ...(tileId !== undefined ? { tileId } : {}),
    ...(treasureTileId !== undefined ? { treasureTileId } : {}),
  };
}

export function proposeInitialCombat(quest, engine) {
  const speciesId = quest?.encounter?.speciesId;
  if (typeof speciesId !== 'string' || !speciesId) {
    throw new Error('encounter.speciesId is required to propose initial combat tuning.');
  }
  const latestVersion = engine.NECROMANCE_LATEST_EXECUTION_VERSION;
  const areaMeta = getAreaMetadata(quest.areaId, engine);
  const depth = areaMeta?.isDefinitionArea ? (areaMeta.area.depth ?? areaMeta.region.depth ?? 1) : 1;
  const normalStats = engine.NecromanceExecutionRules.encounter(depth, speciesId, 'NORMAL', undefined, latestVersion);
  const eliteBaseStats = engine.NecromanceExecutionRules.encounter(depth, speciesId, 'ELITE', { hpBps: 10000, attackBps: 10000 }, latestVersion);
  return {
    hpBps: 10000,
    attackBps: 10000,
    firstAttackWindup: true,
    normalBaseStats: {
      maxHp: normalStats.maxHp,
      atk: normalStats.atk,
      def: normalStats.def,
      agi: normalStats.agi,
    },
    eliteBaseStats: {
      maxHp: eliteBaseStats.maxHp,
      atk: eliteBaseStats.atk,
      def: eliteBaseStats.def,
      agi: eliteBaseStats.agi,
    },
    rationale: 'Species base multiplied by ELITE multipliers (HP x2.4, ATK x1.35 via CardinalFloorScaler) with quest bps starting at 10000 (1.0x).',
  };
}

export function buildCandidateAreaBoard(quest, engine, options = {}) {
  const areaMeta = getAreaMetadata(quest.areaId, engine);
  if (areaMeta?.isDefinitionArea) {
    const baseBoard = engine.toAreaBoardDefinition(areaMeta.region, areaMeta.area);
    const questDef = serializeDefinitionQuestJson(quest);
    const board = engine.overlayQuestTilesOnAreaBoard(areaMeta.region, areaMeta.area, [questDef]);
    return {
      board,
      baseBoard,
      latestBoardVersion: baseBoard.boardVersion,
      nextBoardVersion: baseBoard.boardVersion,
      isNewBoardVersion: false,
      isDefinitionArea: true,
    };
  }
  const areaBoards = options.areaBoards ?? engine.getRegisteredAreaBoardDefinitions();
  const exactBoard = options.allowExistingId && quest.boardVersion
    ? areaBoards.find(b => b.areaId === quest.areaId && b.boardVersion === quest.boardVersion)
    : null;
  const baseBoard = exactBoard ?? getLatestBoardForArea(areaBoards, quest.areaId);
  if (!baseBoard) {
    throw new Error(`No registered area board found for areaId: ${quest.areaId}`);
  }
  const latestMajor = parseMajorVersion(baseBoard.boardVersion) ?? 1;
  const nextBoardVersion = `NB-AREA-BOARD-${latestMajor + 1}.0.0`;

  const board = structuredClone(baseBoard);
  board.boardVersion = quest.boardVersion || nextBoardVersion;

  if (options.allowExistingId && board.tiles.some(t => t.id === quest.tileId)) {
    return {
      board,
      baseBoard,
      latestBoardVersion: baseBoard.boardVersion,
      nextBoardVersion,
      isNewBoardVersion: board.boardVersion !== baseBoard.boardVersion,
    };
  }

  const entryTile = board.tiles.find(t => t.id === quest.entryFrom);
  if (entryTile && quest.tileId && !entryTile.next.includes(quest.tileId)) {
    entryTile.next = [...entryTile.next, quest.tileId];
  }

  if (quest.kind === 'SIDEPATH') {
    board.tiles.push({
      id: quest.tileId,
      label: quest.tile.label,
      role: 'REQUEST',
      siteId: quest.tile.siteId,
      row: quest.tile.row,
      x: quest.tile.x,
      next: [...quest.tile.next],
      unlockCondition: { kind: 'REQUEST', requestId: quest.id },
      event: { kind: quest.sidePathEvent.kind, label: quest.sidePathEvent.label },
    });
    board.tiles.push({
      id: quest.treasureTileId,
      label: quest.treasureTile.label,
      role: 'REQUEST',
      siteId: quest.treasureTile.siteId,
      row: quest.treasureTile.row,
      x: quest.treasureTile.x,
      next: [...quest.treasureTile.next],
      unlockCondition: { kind: 'REQUEST', requestId: quest.id },
      event: {
        kind: quest.treasureEvent.kind,
        label: quest.treasureEvent.label,
        rewardRef: { item: quest.supply.item, quantity: quest.supply.quantity },
      },
    });
  } else if (quest.kind === 'ELITE_HUNT') {
    const combat = quest.combat ?? { hpBps: 10000, attackBps: 10000, firstAttackWindup: true };
    board.tiles.push({
      id: quest.tileId,
      label: quest.tile.label,
      role: 'REQUEST',
      siteId: quest.tile.siteId,
      row: quest.tile.row,
      x: quest.tile.x,
      next: [...quest.tile.next],
      unlockCondition: { kind: 'REQUEST', requestId: quest.id },
      event: { kind: 'BATTLE', encounterId: quest.encounter.id },
    });
    board.encounters = {
      ...(board.encounters ?? {}),
      [quest.encounter.id]: {
        id: quest.encounter.id,
        label: quest.encounter.label,
        level: quest.encounter.level,
        speciesId: quest.encounter.speciesId,
        rank: quest.encounter.rank,
        combat: {
          hpBps: combat.hpBps,
          attackBps: combat.attackBps,
          firstAttackWindup: combat.firstAttackWindup !== false,
        },
      },
    };
  }

  return {
    board,
    baseBoard,
    latestBoardVersion: baseBoard.boardVersion,
    nextBoardVersion,
    isNewBoardVersion: board.boardVersion !== baseBoard.boardVersion,
  };
}

export async function validateQuestInput(rawInput, options = {}) {
  const engine = options.engine ?? await loadEngine();
  const diagnostics = [];
  const addDiag = (code, message, target, severity = 'ERROR') => {
    diagnostics.push({ code, severity, message, ...(target ? { target } : {}) });
  };

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    addDiag('INVALID_JSON_SHAPE', 'Quest definition must be a JSON object.', '$');
    return { valid: false, diagnostics, normalized: null };
  }

  const quest = normalizeQuestShape(rawInput);
  const existingRequests = options.existingRequests ?? engine.openingBoardRequests;
  const registeredDefQuests = getAllRegisteredDefinitionQuests(engine);
  const allExistingRequests = options.existingRequests
    ? existingRequests
    : [...existingRequests, ...registeredDefQuests];
  const areaBoards = options.areaBoards ?? engine.getRegisteredAreaBoardDefinitions();
  const allowMissingCombat = Boolean(options.allowMissingCombat);
  const allowExistingId = Boolean(options.allowExistingId);
  const allowSameBoardVersion = Boolean(options.allowSameBoardVersion);
  const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;
  const validSites = new Set(engine.NecromanceOpeningRules.snapshot().sites.map(s => s.id));

  const checkAllowedKeys = (obj, allowedSet, pathPrefix, skipSet = null) => {
    for (const key of Object.keys(obj)) {
      if (skipSet && skipSet.has(key)) continue;
      if (!allowedSet.has(key)) {
        addDiag('UNKNOWN_FIELD', `Unknown field "${key}" is not allowed at ${pathPrefix}.`, pathPrefix === '$' ? key : `${pathPrefix}.${key}`);
      }
    }
  };

  // === 3.1 Shape checks ===
  if (!nonEmpty(quest.id)) {
    addDiag('MISSING_REQUIRED_FIELD', 'Missing required field: id.', 'id');
  } else {
    if (!REQUEST_ID_PATTERN.test(quest.id)) {
      addDiag('INVALID_REQUEST_ID', `Request id "${quest.id}" must start with NBQ_ and use only uppercase ASCII letters, digits, and underscores.`, 'id');
    }
    if (!allowExistingId && allExistingRequests.some(req => req.id === quest.id)) {
      addDiag('DUPLICATE_REQUEST_ID', `Request id ${quest.id} already exists.`, 'id');
    }
  }

  if (!nonEmpty(quest.kind)) {
    addDiag('MISSING_REQUIRED_FIELD', 'Missing required field: kind.', 'kind');
  } else if (LEGACY_QUEST_KINDS.includes(quest.kind)) {
    addDiag('UNSUPPORTED_REQUEST_KIND', `Legacy kind "${quest.kind}" is read-only and cannot be authored. Use SIDEPATH or ELITE_HUNT.`, 'kind');
  } else if (!SUPPORTED_QUEST_KINDS.includes(quest.kind)) {
    addDiag('UNSUPPORTED_REQUEST_KIND', `Unknown kind "${quest.kind}". Supported: ${SUPPORTED_QUEST_KINDS.join(', ')}.`, 'kind');
  } else {
    checkAllowedKeys(rawInput, ALLOWED_ROOT_KEYS_BY_KIND[quest.kind], '$', OVERWRITE_REWARD_KEYS);
  }

  for (const field of ['title', 'brief', 'objectiveText', 'completionText']) {
    if (quest[field] === undefined || quest[field] === null) {
      addDiag('MISSING_REQUIRED_FIELD', `Missing required field: ${field}.`, field);
    } else if (!nonEmpty(quest[field])) {
      addDiag('EMPTY_TEXT_FIELD', `Text field ${field} must not be empty.`, field);
    }
  }

  const areaMeta = typeof quest.areaId === 'string' ? getAreaMetadata(quest.areaId, engine) : undefined;
  const isDefArea = Boolean(areaMeta?.isDefinitionArea);
  if (!nonEmpty(quest.areaId)) {
    addDiag('MISSING_REQUIRED_FIELD', 'Missing required field: areaId.', 'areaId');
  } else if (!areaMeta) {
    addDiag('INVALID_AREA_ID', `Unknown areaId "${quest.areaId}". Supported: ${getAllSupportedAreaIds(engine).join(', ')}.`, 'areaId');
  }

  if (isDefArea) {
    if (quest.boardVersion !== undefined) {
      addDiag('UNKNOWN_FIELD', 'Definition-area quests use areaBoardVersion instead of boardVersion.', 'boardVersion');
    }
    if (!nonEmpty(quest.areaBoardVersion)) {
      addDiag('MISSING_REQUIRED_FIELD', 'Missing required field: areaBoardVersion.', 'areaBoardVersion');
    } else if (quest.areaBoardVersion !== areaMeta.boardVersion) {
      addDiag(
        'BOARD_VERSION_MISMATCH',
        `areaBoardVersion "${quest.areaBoardVersion}" must match ${quest.areaId} base boardVersion "${areaMeta.boardVersion}".`,
        'areaBoardVersion',
      );
    }
  } else {
    if (quest.areaBoardVersion !== undefined) {
      addDiag('UNKNOWN_FIELD', 'Legacy King\'s Capital quests use boardVersion instead of areaBoardVersion.', 'areaBoardVersion');
    }
    if (!nonEmpty(quest.boardVersion)) {
      addDiag('MISSING_REQUIRED_FIELD', 'Missing required field: boardVersion.', 'boardVersion');
    } else if (parseMajorVersion(quest.boardVersion) === null) {
      addDiag('INVALID_BOARD_VERSION', `boardVersion "${quest.boardVersion}" must match NB-AREA-BOARD-<N>.0.0.`, 'boardVersion');
    }
  }

  if (!nonEmpty(quest.entryFrom)) {
    addDiag('MISSING_REQUIRED_FIELD', 'Missing required field: entryFrom.', 'entryFrom');
  }

  if (rawInput.legacyCompatReason !== undefined && !nonEmpty(rawInput.legacyCompatReason)) {
    addDiag('EMPTY_TEXT_FIELD', 'legacyCompatReason must be a non-empty string when provided.', 'legacyCompatReason');
  }
  if (rawInput.tileId !== undefined && rawInput.tile && typeof rawInput.tile === 'object' && !Array.isArray(rawInput.tile) &&
      rawInput.tile.id !== undefined && rawInput.tileId !== rawInput.tile.id) {
    addDiag('TILE_ID_MISMATCH', `tileId ("${rawInput.tileId}") does not match tile.id ("${rawInput.tile.id}").`, 'tile.id');
  }
  if (rawInput.treasureTileId !== undefined && rawInput.treasureTile && typeof rawInput.treasureTile === 'object' && !Array.isArray(rawInput.treasureTile) &&
      rawInput.treasureTile.id !== undefined && rawInput.treasureTileId !== rawInput.treasureTile.id) {
    addDiag('TILE_ID_MISMATCH', `treasureTileId ("${rawInput.treasureTileId}") does not match treasureTile.id ("${rawInput.treasureTile.id}").`, 'treasureTile.id');
  }

  // Tile shape validation helper
  const checkTileShape = (tile, tileId, fieldPrefix) => {
    if (!nonEmpty(tileId)) {
      addDiag('MISSING_REQUIRED_FIELD', `Missing required tile id for ${fieldPrefix}.`, `${fieldPrefix}Id`);
    } else if (!TILE_ID_PATTERN.test(tileId)) {
      addDiag('INVALID_TILE_ID', `Tile id "${tileId}" must be lowercase snake_case ASCII.`, `${fieldPrefix}Id`);
    }
    if (!tile || typeof tile !== 'object' || Array.isArray(tile)) {
      addDiag('MISSING_REQUIRED_FIELD', `Missing required object: ${fieldPrefix}.`, fieldPrefix);
      return;
    }
    checkAllowedKeys(tile, ALLOWED_TILE_KEYS, fieldPrefix);
    if (!nonEmpty(tile.label)) {
      addDiag('EMPTY_TEXT_FIELD', `${fieldPrefix}.label must be a non-empty string.`, `${fieldPrefix}.label`);
    }
    if (!nonEmpty(tile.siteId)) {
      addDiag('MISSING_REQUIRED_FIELD', `${fieldPrefix}.siteId is required.`, `${fieldPrefix}.siteId`);
    } else if (!validSites.has(tile.siteId)) {
      addDiag('INVALID_SITE_ID', `${fieldPrefix}.siteId "${tile.siteId}" is not a registered opening site.`, `${fieldPrefix}.siteId`);
    }
    if (!Number.isSafeInteger(tile.row) || tile.row < 0) {
      addDiag('INVALID_NUMBER_RANGE', `${fieldPrefix}.row must be a non-negative integer.`, `${fieldPrefix}.row`);
    }
    if (typeof tile.x !== 'number' || !Number.isFinite(tile.x) || tile.x < 0 || tile.x > 100) {
      addDiag('INVALID_NUMBER_RANGE', `${fieldPrefix}.x must be a finite number in 0..100.`, `${fieldPrefix}.x`);
    }
    if (!Array.isArray(tile.next) || tile.next.length === 0) {
      addDiag('EMPTY_TILE_NEXT', `${fieldPrefix}.next must be a non-empty array of target tile IDs.`, `${fieldPrefix}.next`);
    } else if (tile.next.some(id => !nonEmpty(id))) {
      addDiag('INVALID_TILE_NEXT', `${fieldPrefix}.next must contain only non-empty tile ID strings.`, `${fieldPrefix}.next`);
    }
  };

  checkTileShape(quest.tile, quest.tileId, 'tile');

  // Recommended level (§2.4)
  if (quest.recommendedLevel === undefined || quest.recommendedLevel === null) {
    addDiag('MISSING_REQUIRED_FIELD', 'Missing required field: recommendedLevel.', 'recommendedLevel');
  } else if (!Number.isSafeInteger(quest.recommendedLevel) || quest.recommendedLevel < 1) {
    addDiag('INVALID_NUMBER_RANGE', 'recommendedLevel must be a positive integer.', 'recommendedLevel');
  } else if (areaMeta) {
    const { entryLevel, targetLevel } = getAreaLevelRange(quest.areaId, engine);
    if (quest.recommendedLevel < entryLevel || quest.recommendedLevel > targetLevel) {
      addDiag(
        'RECOMMENDED_LEVEL_OUT_OF_RANGE',
        `recommendedLevel ${quest.recommendedLevel} is outside ${quest.areaId} range Lv${entryLevel}..Lv${targetLevel}.`,
        'recommendedLevel',
      );
    }
  }

  // Requires (§2.2, §3.1, §3.5)
  if (!quest.requires || typeof quest.requires !== 'object' || Array.isArray(quest.requires)) {
    addDiag('MISSING_REQUIRED_FIELD', 'Missing required object: requires.', 'requires');
  } else {
    const allowedReqKeys = isDefArea
      ? new Set(['afterAreaClear', 'minSortie', 'previousRequest'])
      : new Set(['minSortie', 'previousRequest']);
    for (const key of Object.keys(quest.requires)) {
      if (!allowedReqKeys.has(key)) {
        addDiag(
          'UNSUPPORTED_REQUIREMENT_KIND',
          `Unsupported requires key "${key}". Only ${[...allowedReqKeys].join(', ')} are supported.`,
          `requires.${key}`,
        );
      }
    }
    const hasAfterAreaClear = isDefArea && quest.requires.afterAreaClear !== undefined;
    const hasMinSortie = quest.requires.minSortie !== undefined;
    const hasPrev = quest.requires.previousRequest !== undefined;
    if (!hasMinSortie && !hasPrev && !hasAfterAreaClear) {
      addDiag(
        'INVALID_REQUIRES',
        isDefArea
          ? 'requires must specify at least one of afterAreaClear, minSortie, or previousRequest.'
          : 'requires must specify at least one of minSortie or previousRequest.',
        'requires',
      );
    }
    if (hasAfterAreaClear) {
      if (!nonEmpty(quest.requires.afterAreaClear)) {
        addDiag('INVALID_REQUIRES', 'requires.afterAreaClear must be a non-empty area ID.', 'requires.afterAreaClear');
      } else if (!getAreaMetadata(quest.requires.afterAreaClear, engine)) {
        addDiag('INVALID_REQUIRES', `requires.afterAreaClear "${quest.requires.afterAreaClear}" is not a registered area ID.`, 'requires.afterAreaClear');
      }
    }
    if (hasMinSortie) {
      if (!Number.isSafeInteger(quest.requires.minSortie) || quest.requires.minSortie < 1 || quest.requires.minSortie > 5) {
        addDiag('INVALID_NUMBER_RANGE', 'requires.minSortie must be an integer in 1..5.', 'requires.minSortie');
      } else if (areaMeta && quest.requires.minSortie > areaMeta.targetRuns && areaMeta.targetRuns >= 1) {
        addDiag(
          'SORTIE_EXCEEDS_AREA_DESIGN',
          `requires.minSortie (${quest.requires.minSortie}) exceeds ${quest.areaId} target runs (${areaMeta.targetRuns}).`,
          'requires.minSortie',
        );
      }
    }
    if (hasPrev) {
      if (!nonEmpty(quest.requires.previousRequest)) {
        addDiag('INVALID_REQUIRES', 'requires.previousRequest must be a non-empty request ID.', 'requires.previousRequest');
      }
    }
  }

  // rewardXp (§2.2, §2.5, §3.1)
  if (quest.rewardXp !== undefined && quest.rewardXp !== null) {
    if (!Number.isSafeInteger(quest.rewardXp) || quest.rewardXp < 0) {
      addDiag('INVALID_NUMBER_RANGE', 'rewardXp must be a non-negative integer.', 'rewardXp');
    }
  }

  // Supply check (required for SIDEPATH, optional for ELITE_HUNT)
  const validateSupply = (supply, required) => {
    if (supply === undefined || supply === null) {
      if (required) addDiag('MISSING_REQUIRED_FIELD', 'SIDEPATH quests require supply ({ item, quantity }).', 'supply');
      return;
    }
    if (typeof supply !== 'object' || Array.isArray(supply)) {
      addDiag('INVALID_SUPPLY', 'supply must be an object { item, quantity }.', 'supply');
      return;
    }
    checkAllowedKeys(supply, ALLOWED_SUPPLY_KEYS, 'supply');
    if (!SUPPORTED_SUPPLY_ITEMS.includes(supply.item)) {
      addDiag('INVALID_SUPPLY', `supply.item "${supply.item}" must be one of: ${SUPPORTED_SUPPLY_ITEMS.join(', ')}.`, 'supply.item');
    }
    if (!Number.isSafeInteger(supply.quantity) || supply.quantity < 1) {
      addDiag('INVALID_NUMBER_RANGE', 'supply.quantity must be an integer >= 1.', 'supply.quantity');
    }
  };

  // Kind-specific checks
  if (quest.kind === 'SIDEPATH') {
    validateSupply(quest.supply, true);
    checkTileShape(quest.treasureTile, quest.treasureTileId, 'treasureTile');
    if (quest.tileId && quest.treasureTileId && quest.tileId === quest.treasureTileId) {
      addDiag('DUPLICATE_COMPLETION_REWARD', 'tileId and treasureTileId must be distinct to prevent duplicate supply pickup.', 'treasureTileId');
    }
    if (!quest.sidePathEvent || typeof quest.sidePathEvent !== 'object' || Array.isArray(quest.sidePathEvent)) {
      addDiag('MISSING_REQUIRED_FIELD', 'SIDEPATH quests require sidePathEvent.', 'sidePathEvent');
    } else {
      checkAllowedKeys(quest.sidePathEvent, ALLOWED_EVENT_KEYS, 'sidePathEvent');
      if (!SUPPORTED_SIDEPATH_EVENTS.includes(quest.sidePathEvent.kind)) {
        addDiag('INVALID_EVENT_KIND', `sidePathEvent.kind must be one of ${SUPPORTED_SIDEPATH_EVENTS.join(', ')} (got "${quest.sidePathEvent.kind}").`, 'sidePathEvent.kind');
      }
      if (!nonEmpty(quest.sidePathEvent.label)) {
        addDiag('EMPTY_TEXT_FIELD', 'sidePathEvent.label must not be empty.', 'sidePathEvent.label');
      }
    }
    if (!quest.treasureEvent || typeof quest.treasureEvent !== 'object' || Array.isArray(quest.treasureEvent)) {
      addDiag('MISSING_REQUIRED_FIELD', 'SIDEPATH quests require treasureEvent.', 'treasureEvent');
    } else {
      checkAllowedKeys(quest.treasureEvent, ALLOWED_EVENT_KEYS, 'treasureEvent');
      if (quest.treasureEvent.kind !== 'SUPPLIES') {
        addDiag('INVALID_EVENT_KIND', `treasureEvent.kind must be "SUPPLIES" (got "${quest.treasureEvent.kind}").`, 'treasureEvent.kind');
      }
      if (!nonEmpty(quest.treasureEvent.label)) {
        addDiag('EMPTY_TEXT_FIELD', 'treasureEvent.label must not be empty.', 'treasureEvent.label');
      }
    }
    if (quest.sidePathEvent?.kind === 'SUPPLIES') {
      addDiag('DUPLICATE_COMPLETION_REWARD', 'sidePathEvent must not also grant SUPPLIES; only treasureTile holds the single-use supply.', 'sidePathEvent');
    }
  } else if (quest.kind === 'ELITE_HUNT') {
    validateSupply(quest.supply, false);
    if (!quest.encounter || typeof quest.encounter !== 'object' || Array.isArray(quest.encounter)) {
      addDiag('MISSING_REQUIRED_FIELD', 'ELITE_HUNT quests require encounter definition.', 'encounter');
    } else {
      const enc = quest.encounter;
      if (!nonEmpty(enc.id)) {
        addDiag('MISSING_REQUIRED_FIELD', 'encounter.id is required.', 'encounter.id');
      } else {
        if (!ENCOUNTER_ID_PATTERN.test(enc.id)) {
          addDiag('INVALID_ENCOUNTER_ID', `encounter.id "${enc.id}" must be uppercase ASCII letters, digits, and underscores.`, 'encounter.id');
        }
        const existingEncIds = getAllExistingEncounterIds(areaBoards, existingRequests, engine);
        if (!allowExistingId && existingEncIds.has(enc.id)) {
          addDiag('DUPLICATE_ENCOUNTER_ID', `Encounter id ${enc.id} already exists.`, 'encounter.id');
        }
      }
      if (!nonEmpty(enc.label)) {
        addDiag('EMPTY_TEXT_FIELD', 'encounter.label must not be empty.', 'encounter.label');
      }
      if (!Number.isSafeInteger(enc.level) || enc.level < 1) {
        addDiag('INVALID_NUMBER_RANGE', 'encounter.level must be a positive integer.', 'encounter.level');
      }
      if (!nonEmpty(enc.siteId) || !validSites.has(enc.siteId)) {
        addDiag('INVALID_ENCOUNTER_SITE', `encounter.siteId "${enc.siteId}" must be a registered opening site.`, 'encounter.siteId');
      } else if (quest.tile?.siteId && enc.siteId !== quest.tile.siteId) {
        addDiag('INVALID_ENCOUNTER_SITE', `encounter.siteId (${enc.siteId}) must match tile.siteId (${quest.tile.siteId}).`, 'encounter.siteId');
      }
      if (!nonEmpty(enc.speciesId)) {
        addDiag('MISSING_REQUIRED_FIELD', 'encounter.speciesId is required.', 'encounter.speciesId');
      } else {
        let speciesValid = false;
        try {
          engine.NecromanceRules.species(enc.speciesId);
          speciesValid = true;
        } catch {
          addDiag('UNKNOWN_SPECIES_ID', `Unknown speciesId "${enc.speciesId}".`, 'encounter.speciesId');
        }
        if (speciesValid && areaMeta) {
          const areaSpecies = getAreaEcologicalSpecies(areaBoards, quest.areaId, engine);
          if (areaSpecies.size > 0 && !areaSpecies.has(enc.speciesId)) {
            addDiag(
              'SPECIES_NOT_IN_AREA',
              `speciesId "${enc.speciesId}" does not belong to ${quest.areaId} ecological species (${[...areaSpecies].join(', ')}).`,
              'encounter.speciesId',
            );
          }
        }
      }
      if (enc.rank !== 'NORMAL' && enc.rank !== 'ELITE') {
        addDiag('INVALID_ENEMY_RANK', `encounter.rank "${enc.rank}" must be NORMAL or ELITE.`, 'encounter.rank');
      } else if (enc.rank !== 'ELITE') {
        addDiag('INVALID_ENEMY_RANK', 'ELITE_HUNT quests require encounter.rank to be "ELITE".', 'encounter.rank');
      }
      if (!Array.isArray(enc.requires) || enc.requires.length === 0 || enc.requires.some(r => !nonEmpty(r))) {
        addDiag('MISSING_REQUIRED_FIELD', 'encounter.requires must be a non-empty array of fact IDs.', 'encounter.requires');
      }
      if (enc.objective !== 'DEFEAT') {
        addDiag('INVALID_ENCOUNTER_OBJECTIVE', `ELITE_HUNT encounter.objective must be "DEFEAT" (got "${enc.objective}").`, 'encounter.objective');
      }
      if (enc.once !== undefined && typeof enc.once !== 'boolean') {
        addDiag('INVALID_FIELD_TYPE', `encounter.once must be a boolean (got ${typeof enc.once}).`, 'encounter.once');
      }
      if (enc.hazard !== undefined && !SUPPORTED_ENCOUNTER_HAZARDS.includes(enc.hazard)) {
        addDiag('INVALID_ENCOUNTER_HAZARD', `encounter.hazard "${enc.hazard}" must be one of: ${SUPPORTED_ENCOUNTER_HAZARDS.join(', ')}.`, 'encounter.hazard');
      }
      if (enc.origin !== undefined && !nonEmpty(enc.origin)) {
        addDiag('EMPTY_TEXT_FIELD', 'encounter.origin must be a non-empty string when provided.', 'encounter.origin');
      }
      if (enc.eventId !== undefined && enc.eventId !== null && !nonEmpty(enc.eventId)) {
        addDiag('EMPTY_TEXT_FIELD', 'encounter.eventId must be null or a non-empty string.', 'encounter.eventId');
      }
      for (const key of Object.keys(enc)) {
        if (HARDCODED_STAT_KEYS.has(key)) {
          addDiag('HARDCODED_ENEMY_STATS', `Hardcoded stat "${key}" is forbidden in encounter; enemy stats must derive from CardinalFloorScaler and bps.`, `encounter.${key}`);
        } else if (!ALLOWED_ENCOUNTER_KEYS.has(key)) {
          addDiag('UNKNOWN_FIELD', `Unknown field "${key}" is not allowed in encounter.`, `encounter.${key}`);
        }
      }
    }

    const effectiveCombatObj = isDefArea
      ? (quest.encounter?.combat ?? quest.combat)
      : quest.combat;
    const combatPathPrefix = isDefArea && quest.encounter?.combat !== undefined ? 'encounter.combat' : 'combat';
    if (effectiveCombatObj === undefined || effectiveCombatObj === null) {
      if (!allowMissingCombat) {
        addDiag('MISSING_REQUIRED_FIELD', `ELITE_HUNT quests require ${combatPathPrefix} ({ hpBps, attackBps, firstAttackWindup }).`, combatPathPrefix);
      }
    } else if (typeof effectiveCombatObj !== 'object' || Array.isArray(effectiveCombatObj)) {
      addDiag('INVALID_COMBAT_BPS', `${combatPathPrefix} must be an object.`, combatPathPrefix);
    } else {
      for (const key of Object.keys(effectiveCombatObj)) {
        if (HARDCODED_STAT_KEYS.has(key)) {
          addDiag('HARDCODED_ENEMY_STATS', `Hardcoded stat "${key}" is forbidden in ${combatPathPrefix}; use hpBps and attackBps multipliers.`, `${combatPathPrefix}.${key}`);
        } else if (!ALLOWED_COMBAT_KEYS.has(key)) {
          addDiag('UNKNOWN_FIELD', `Unknown field "${key}" is not allowed in ${combatPathPrefix}. Allowed: ${[...ALLOWED_COMBAT_KEYS].join(', ')}.`, `${combatPathPrefix}.${key}`);
        }
      }
      if (!Number.isSafeInteger(effectiveCombatObj.hpBps) || effectiveCombatObj.hpBps <= 0) {
        addDiag('INVALID_NUMBER_RANGE', `${combatPathPrefix}.hpBps must be a positive integer.`, `${combatPathPrefix}.hpBps`);
      }
      if (!Number.isSafeInteger(effectiveCombatObj.attackBps) || effectiveCombatObj.attackBps <= 0) {
        addDiag('INVALID_NUMBER_RANGE', `${combatPathPrefix}.attackBps must be a positive integer.`, `${combatPathPrefix}.attackBps`);
      }
      if (effectiveCombatObj.firstAttackWindup !== undefined && typeof effectiveCombatObj.firstAttackWindup !== 'boolean') {
        addDiag('INVALID_COMBAT_BPS', `${combatPathPrefix}.firstAttackWindup must be a boolean.`, `${combatPathPrefix}.firstAttackWindup`);
      }
    }
  }

  // === 3.2 Vocabulary checks (engine containsEmoji / forbiddenMatches) ===
  const checkVocabulary = (value, path = '$') => {
    if (typeof value === 'string') {
      if (engine.containsEmoji(value)) {
        addDiag('EMOJI_DETECTED', `Unicode emoji is prohibited at ${path}.`, path);
      }
      const forbidden = engine.forbiddenMatches(value);
      if (forbidden.length > 0) {
        addDiag('FORBIDDEN_TERM_DETECTED', `Forbidden term(s) [${forbidden.join(', ')}] found at ${path}.`, path);
      }
    } else if (Array.isArray(value)) {
      value.forEach((child, index) => checkVocabulary(child, `${path}[${index}]`));
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        checkVocabulary(k, path);
        checkVocabulary(v, `${path}.${k}`);
      }
    }
  };
  checkVocabulary(quest);

  // === 3.5 Chain, duplicate elite, rewards & growth budgets ===
  const requestMap = new Map(allExistingRequests.map(req => [req.id, req]));
  if (quest.requires && typeof quest.requires === 'object' && nonEmpty(quest.requires.previousRequest)) {
    const prevId = quest.requires.previousRequest;
    if (prevId === quest.id) {
      addDiag('REQUEST_CHAIN_CYCLE', `Quest ${quest.id} cannot reference itself as previousRequest.`, 'requires.previousRequest');
    } else if (!requestMap.has(prevId)) {
      addDiag('UNKNOWN_PREVIOUS_REQUEST', `previousRequest "${prevId}" does not exist in registered requests.`, 'requires.previousRequest');
    } else {
      // Enforce linear chain: reject adding a second successor to a request that already has one (§8.3)
      const existingSuccessor = allExistingRequests.find(
        req => req.id !== quest.id && 'requires' in req && req.requires?.previousRequest === prevId,
      );
      if (existingSuccessor) {
        addDiag(
          'BRANCHING_REQUEST_CHAIN',
          `previousRequest "${prevId}" already has successor "${existingSuccessor.id}"; only linear quest chains are allowed.`,
          'requires.previousRequest',
        );
      }
      // Walk backwards to detect cycles even with custom existingRequests fixtures
      const seen = new Set([quest.id]);
      let cur = prevId;
      while (cur) {
        if (seen.has(cur)) {
          addDiag('REQUEST_CHAIN_CYCLE', `Cycle detected in previousRequest chain involving ${cur}.`, 'requires.previousRequest');
          break;
        }
        seen.add(cur);
        const node = requestMap.get(cur);
        cur = node && 'requires' in node && node.requires?.previousRequest ? node.requires.previousRequest : null;
      }
    }
  }

  if (quest.kind === 'ELITE_HUNT' && areaMeta) {
    const sameAreaElite = allExistingRequests.find(
      req => req.areaId === quest.areaId && 'kind' in req && req.kind === 'ELITE_HUNT' && (!allowExistingId || req.id !== quest.id),
    );
    if (sameAreaElite) {
      addDiag(
        'DUPLICATE_AREA_ELITE_HUNT',
        `Area ${quest.areaId} already has an ELITE_HUNT quest (${sameAreaElite.id}); at most one ELITE_HUNT per area is allowed.`,
        'areaId',
      );
    }
  }

  // Prevent overwriting battle victory reward with completion reward (§2.5, §3.5)
  if (quest.overrideBattleReward === true || quest.replaceBattleReward === true || quest.rewardMode === 'REPLACE_BATTLE') {
    addDiag(
      'DUPLICATE_COMPLETION_REWARD',
      'Completion reward must stack on top of battle victory reward; overwriting battle victory reward is prohibited.',
      'rewardXp',
    );
  }
  if (quest.extraSupplies !== undefined || (Array.isArray(quest.supplies) && quest.supplies.length > 1)) {
    addDiag(
      'DUPLICATE_COMPLETION_REWARD',
      'A quest may register at most one single-use supply entry on its treasure tile.',
      'supply',
    );
  }

  // Growth budget verification (§3.5) — build candidate quest sortie additions and verify directly via engine.verifyOpeningGrowthBudgets
  let resolvedBattleReward = null;
  let battleRewardShapeOk = true;
  if (quest.battleReward !== undefined && quest.battleReward !== null) {
    if (quest.kind !== 'ELITE_HUNT') {
      battleRewardShapeOk = false;
      addDiag('GROWTH_BUDGET_VIOLATION', 'battleReward is only valid for ELITE_HUNT quests.', 'battleReward');
    } else if (typeof quest.battleReward !== 'object' || Array.isArray(quest.battleReward)) {
      battleRewardShapeOk = false;
      addDiag('GROWTH_BUDGET_VIOLATION', 'battleReward must be an object { first, repeat }.', 'battleReward');
    } else {
      checkAllowedKeys(quest.battleReward, ALLOWED_BATTLE_REWARD_KEYS, 'battleReward');
      const { first, repeat, kind = 'ROUTE', requestId } = quest.battleReward;
      if (!ALLOWED_BATTLE_REWARD_KINDS.has(kind)) {
        battleRewardShapeOk = false;
        addDiag('GROWTH_BUDGET_VIOLATION', `battleReward.kind "${kind}" must be ROUTE or REQUEST.`, 'battleReward.kind');
      }
      if (!Number.isSafeInteger(first) || first < 0 || !Number.isSafeInteger(repeat) || repeat < 0) {
        battleRewardShapeOk = false;
        addDiag('GROWTH_BUDGET_VIOLATION', 'battleReward.first and battleReward.repeat must be non-negative integers.', 'battleReward');
      } else if (repeat > first) {
        battleRewardShapeOk = false;
        addDiag('GROWTH_BUDGET_VIOLATION', `battleReward.repeat (${repeat}) must not exceed battleReward.first (${first}).`, 'battleReward.repeat');
      }
      if (kind === 'REQUEST') {
        if (repeat !== 0) {
          battleRewardShapeOk = false;
          addDiag('GROWTH_BUDGET_VIOLATION', 'REQUEST-kind growth reward must have repeat === 0.', 'battleReward.repeat');
        }
        if (requestId !== undefined && requestId !== quest.id) {
          battleRewardShapeOk = false;
          addDiag('GROWTH_BUDGET_VIOLATION', `battleReward.requestId (${requestId}) must match quest id (${quest.id}).`, 'battleReward.requestId');
        }
      } else if (kind === 'ROUTE' && requestId !== undefined) {
        battleRewardShapeOk = false;
        addDiag('GROWTH_BUDGET_VIOLATION', 'ROUTE-kind growth reward must not specify requestId.', 'battleReward.requestId');
      }
      resolvedBattleReward = {
        kind,
        first: Number.isSafeInteger(first) ? first : 0,
        repeat: Number.isSafeInteger(repeat) ? repeat : 0,
        ...(kind === 'REQUEST' ? { requestId: requestId ?? quest.id } : {}),
      };
    }
  } else if (quest.kind === 'ELITE_HUNT' && areaMeta) {
    if (isDefArea) {
      battleRewardShapeOk = false;
      addDiag('MISSING_REQUIRED_FIELD', 'Definition-area ELITE_HUNT quests require battleReward ({ first, repeat }).', 'battleReward');
    } else if (allowExistingId && quest.encounter?.id) {
      try {
        resolvedBattleReward = {
          kind: 'ROUTE',
          first: engine.resolveOpeningGrowthReward(quest.encounter.id, false),
          repeat: engine.resolveOpeningGrowthReward(quest.encounter.id, true),
        };
      } catch {
        const defRew = defaultBattleRewardForArea(quest.areaId);
        resolvedBattleReward = { kind: 'ROUTE', first: defRew.first, repeat: defRew.repeat };
      }
    } else {
      const defRew = defaultBattleRewardForArea(quest.areaId);
      resolvedBattleReward = { kind: 'ROUTE', first: defRew.first, repeat: defRew.repeat };
    }
  }

  if (isDefArea && areaMeta) {
    try {
      const regEntry = engine.NECROMANCE_REGION_REGISTRY?.[areaMeta.regionId];
      if (regEntry && typeof engine.verifyDefinitionRegionGrowthBudgets === 'function') {
        engine.verifyDefinitionRegionGrowthBudgets(regEntry.region, regEntry.areasById);
      }
    } catch (error) {
      addDiag('GROWTH_BUDGET_VIOLATION', `Definition region growth budgets failed verification: ${error.message}`, 'battleReward');
    }
  } else {
    try {
      engine.verifyOpeningGrowthBudgets(engine.openingGrowthDefinition);
    } catch (error) {
      addDiag('GROWTH_BUDGET_VIOLATION', `Existing opening growth budgets failed verification: ${error.message}`, 'battleReward');
    }

    if (areaMeta && SUPPORTED_QUEST_KINDS.includes(quest.kind) && battleRewardShapeOk) {
      const completionXp = Number.isSafeInteger(quest.rewardXp) && quest.rewardXp >= 0 ? quest.rewardXp : 0;
      const candidateQuests = [];
      const extraEncounterIds = new Set();
      const extraRequests = [];

      // Include existing quests in the same area so cumulative per-area sortie rewards are verified together
      const sameAreaExisting = existingRequests.filter(
        req => req.areaId === quest.areaId && 'kind' in req && (!allowExistingId || req.id !== quest.id),
      );
      for (const req of sameAreaExisting) {
        const existingEntry = {
          areaId: req.areaId,
          requestId: req.id,
          completionXp: 'rewardXp' in req && Number.isSafeInteger(req.rewardXp) ? req.rewardXp : 0,
          minSortie: 'requires' in req && Number.isSafeInteger(req.requires?.minSortie) ? req.requires.minSortie : 0,
          allowExistingEncounter: true,
        };
        if (req.kind === 'ELITE_HUNT' && 'encounter' in req && req.encounter?.id) {
          try {
            existingEntry.encounterId = req.encounter.id;
            existingEntry.battleReward = {
              kind: 'ROUTE',
              first: engine.resolveOpeningGrowthReward(req.encounter.id, false),
              repeat: engine.resolveOpeningGrowthReward(req.encounter.id, true),
            };
            extraEncounterIds.add(req.encounter.id);
          } catch {
            // Existing request fixture without registered growth reward
          }
        }
        candidateQuests.push(existingEntry);
      }

      const candidateEntry = {
        areaId: quest.areaId,
        requestId: quest.id,
        completionXp,
        minSortie: Number.isSafeInteger(quest.requires?.minSortie) ? quest.requires.minSortie : 0,
        allowExistingEncounter: allowExistingId,
      };
      if (quest.kind === 'ELITE_HUNT' && resolvedBattleReward && quest.encounter && nonEmpty(quest.encounter.id)) {
        candidateEntry.encounterId = quest.encounter.id;
        candidateEntry.battleReward = resolvedBattleReward;
        extraEncounterIds.add(quest.encounter.id);
        extraRequests.push({ id: quest.id, encounter: { id: quest.encounter.id } });
      }
      candidateQuests.push(candidateEntry);

      try {
        engine.verifyOpeningGrowthBudgets(engine.openingGrowthRegionGDefinition, {
          candidateQuests,
          extraEncounterIds,
          extraRequests,
        });
      } catch (error) {
        addDiag(
          'GROWTH_BUDGET_VIOLATION',
          `Engine verifyOpeningGrowthBudgets rejected candidate rewards: ${error.message}`,
          resolvedBattleReward ? 'battleReward' : 'rewardXp',
        );
      }
    }
  }

  // === 3.6 Old save compatibility & 3.3 Board validation ===
  let boardReport = null;
  let boardProfile = null;
  let boardExceptionReason = null;
  let candidateBoardInfo = null;

  if (areaMeta) {
    const latestBoard = isDefArea
      ? engine.toAreaBoardDefinition(areaMeta.region, areaMeta.area)
      : getLatestBoardForArea(areaBoards, quest.areaId);
    const { byArea, globalSet } = getAllTileIdsAcrossBoards(areaBoards, engine);
    const areaTiles = byArea.get(quest.areaId) ?? new Set();

    // Check tile ID reuse across ALL historical board versions and definition areas/quests (§3.6)
    const newTileIds = [quest.tileId, ...(quest.kind === 'SIDEPATH' ? [quest.treasureTileId] : [])].filter(nonEmpty);
    if (!allowExistingId) {
      for (const tid of newTileIds) {
        if (areaTiles.has(tid) || globalSet.has(tid)) {
          addDiag('TILE_ID_REUSED', `Tile id "${tid}" is already used by an existing board or quest; reusing tile IDs breaks old-save compatibility.`, tid);
        }
      }
    } else if (isDefArea) {
      // Even when auditing an existing definition quest, verify it never collides with base area tiles or other quests
      const baseAreaTileIds = new Set(areaMeta.area.tiles.map(t => t.id));
      const otherQuestTileIds = new Set();
      for (const other of registeredDefQuests) {
        if (other.id === quest.id) continue;
        if (other.tileId) otherQuestTileIds.add(other.tileId);
        if (other.treasureTileId) otherQuestTileIds.add(other.treasureTileId);
      }
      for (const tid of newTileIds) {
        if (baseAreaTileIds.has(tid) || otherQuestTileIds.has(tid)) {
          addDiag('TILE_ID_REUSED', `Tile id "${tid}" collides with base area tiles or another registered quest.`, tid);
        }
      }
    }

    // Check boardVersion increment (legacy only; definition areas pin areaBoardVersion === area.boardVersion)
    if (!isDefArea && latestBoard && nonEmpty(quest.boardVersion)) {
      const latestMajor = parseMajorVersion(latestBoard.boardVersion);
      const reqMajor = parseMajorVersion(quest.boardVersion);
      if (latestMajor !== null && reqMajor !== null) {
        const expectedNext = `NB-AREA-BOARD-${latestMajor + 1}.0.0`;
        const matchesRegisteredBoard = areaBoards.some(b => b.areaId === quest.areaId && b.boardVersion === quest.boardVersion);
        if (!allowSameBoardVersion && reqMajor !== latestMajor + 1) {
          addDiag(
            'BOARD_VERSION_NOT_INCREMENTED',
            `Adding new tiles to ${quest.areaId} (latest ${latestBoard.boardVersion}) requires boardVersion "${expectedNext}", got "${quest.boardVersion}".`,
            'boardVersion',
          );
        } else if (allowSameBoardVersion && !allowExistingId && reqMajor < latestMajor) {
          addDiag(
            'OLD_BOARD_MUTATED',
            `Cannot target historical board version ${quest.boardVersion} (latest is ${latestBoard.boardVersion}).`,
            'boardVersion',
          );
        } else if (allowSameBoardVersion && allowExistingId && !matchesRegisteredBoard && reqMajor < latestMajor) {
          addDiag(
            'OLD_BOARD_MUTATED',
            `Registered quest targets unknown historical board version ${quest.boardVersion} (latest is ${latestBoard.boardVersion}).`,
            'boardVersion',
          );
        }
      }
    }

    // Check entryFrom exists in target base board and is not a terminal or conditional REQUEST tile
    const targetBaseBoard = isDefArea
      ? latestBoard
      : ((allowExistingId && quest.boardVersion
        ? areaBoards.find(b => b.areaId === quest.areaId && b.boardVersion === quest.boardVersion)
        : null) ?? latestBoard);
    if (targetBaseBoard && nonEmpty(quest.entryFrom)) {
      const entryTile = targetBaseBoard.tiles.find(t => t.id === quest.entryFrom);
      if (!entryTile) {
        addDiag('INVALID_ENTRY_FROM', `entryFrom "${quest.entryFrom}" does not exist on ${quest.areaId} (${targetBaseBoard.boardVersion}).`, 'entryFrom');
      } else if (entryTile.role === 'EXIT' || entryTile.role === 'BOSS') {
        addDiag('INVALID_ENTRY_FROM', `entryFrom "${quest.entryFrom}" cannot branch from a terminal ${entryTile.role} tile.`, 'entryFrom');
      } else if (entryTile.role === 'REQUEST') {
        addDiag('INVALID_ENTRY_FROM', `entryFrom "${quest.entryFrom}" cannot branch from conditional REQUEST tile "${entryTile.id}" (request tiles disappear when inactive or completed).`, 'entryFrom');
      } else if (quest.tile && Number.isSafeInteger(quest.tile.row) && quest.tile.row < entryTile.row) {
        addDiag('BACKWARD_TILE_EDGE', `Request tile ${quest.tileId} row (${quest.tile.row}) moves backward from entryFrom ${entryTile.id} row (${entryTile.row}).`, quest.tileId);
      }
    }

    // Validate board with validateNecromanceAreaBoard only if all required tile/event/encounter shapes are structurally valid (§3.1/§3.3/§3.7)
    const isValidTileObj = t =>
      Boolean(t && typeof t === 'object' && !Array.isArray(t) &&
        nonEmpty(t.label) && nonEmpty(t.siteId) &&
        Number.isSafeInteger(t.row) && t.row >= 0 &&
        typeof t.x === 'number' && Number.isFinite(t.x) && t.x >= 0 && t.x <= 100 &&
        Array.isArray(t.next) && t.next.length > 0 && t.next.every(nonEmpty));
    const isValidEventObj = ev => Boolean(ev && typeof ev === 'object' && !Array.isArray(ev) && nonEmpty(ev.kind) && nonEmpty(ev.label));
    const isValidSupplyObj = sp => Boolean(sp && typeof sp === 'object' && !Array.isArray(sp) && SUPPORTED_SUPPLY_ITEMS.includes(sp.item) && Number.isSafeInteger(sp.quantity) && sp.quantity >= 1);
    const effectiveCombatForBoard = isDefArea ? (quest.encounter?.combat ?? quest.combat) : quest.combat;
    const isValidCombatObj = c => c === undefined || c === null
      ? allowMissingCombat
      : Boolean(typeof c === 'object' && !Array.isArray(c) && Number.isSafeInteger(c.hpBps) && c.hpBps > 0 && Number.isSafeInteger(c.attackBps) && c.attackBps > 0);
    const canBuildBoard = Boolean(
      latestBoard &&
      !diagnostics.some(d => d.code === 'TILE_ID_REUSED') &&
      SUPPORTED_QUEST_KINDS.includes(quest.kind) &&
      nonEmpty(quest.tileId) &&
      isValidTileObj(quest.tile) &&
      (quest.kind !== 'SIDEPATH' || (
        nonEmpty(quest.treasureTileId) &&
        isValidTileObj(quest.treasureTile) &&
        isValidEventObj(quest.sidePathEvent) &&
        isValidEventObj(quest.treasureEvent) &&
        isValidSupplyObj(quest.supply)
      )) &&
      (quest.kind !== 'ELITE_HUNT' || (
        quest.encounter && typeof quest.encounter === 'object' && !Array.isArray(quest.encounter) &&
        nonEmpty(quest.encounter.id) && nonEmpty(quest.encounter.speciesId) &&
        isValidCombatObj(effectiveCombatForBoard)
      )),
    );

    if (canBuildBoard) {
      if (isDefArea && typeof engine.validateQuestDefinitionShape === 'function') {
        const serializedForEngine = serializeDefinitionQuestJson(quest);
        const areasById = engine.NECROMANCE_REGION_REGISTRY?.[areaMeta.regionId]?.areasById
          ?? { [areaMeta.area.areaId]: areaMeta.area };
        const shapeCheck = engine.validateQuestDefinitionShape(serializedForEngine, areasById);
        if (!shapeCheck.valid) {
          for (const err of shapeCheck.errors) {
            addDiag('QUEST_DEFINITION_INVALID', err, quest.id);
          }
        }
      }
      candidateBoardInfo = buildCandidateAreaBoard(quest, engine, { areaBoards, allowExistingId });
      const latestExecVersion = engine.NECROMANCE_LATEST_EXECUTION_VERSION;

      // Verify candidate encounter is present on candidate board (or engine openingEncounterDefinition when auditing existing)
      if (quest.kind === 'ELITE_HUNT') {
        let encounterPresent = Boolean(candidateBoardInfo.board.encounters && Object.hasOwn(candidateBoardInfo.board.encounters, quest.encounter.id));
        if (!encounterPresent && allowExistingId) {
          try {
            engine.openingEncounterDefinition(quest.encounter.id);
            encounterPresent = true;
          } catch {
            encounterPresent = false;
          }
        }
        if (!encounterPresent) {
          addDiag('GROWTH_BUDGET_VIOLATION', `Candidate encounter ${quest.encounter.id} is missing from candidate board encounters.`, 'encounter.id');
        }
      }

      // Forward-row check on new tile outgoing edges (§3.3)
      const tileById = new Map(candidateBoardInfo.board.tiles.map(t => [t.id, t]));
      const checkForwardEdges = (fromTile) => {
        if (!fromTile || !Array.isArray(fromTile.next)) return;
        for (const nxtId of fromTile.next) {
          const nxt = tileById.get(nxtId);
          if (nxt && Number.isSafeInteger(fromTile.row) && Number.isSafeInteger(nxt.row) && nxt.row < fromTile.row) {
            addDiag('BACKWARD_TILE_EDGE', `Tile ${fromTile.id} (row ${fromTile.row}) connects backward to ${nxtId} (row ${nxt.row}).`, fromTile.id);
          }
        }
      };
      checkForwardEdges(tileById.get(quest.tileId));
      if (quest.kind === 'SIDEPATH') checkForwardEdges(tileById.get(quest.treasureTileId));

      // Select profile per area design (§3.3): MIDBOSS_AREA for Bell Tower, REGION_BOSS_AREA for Execution Hall, STANDARD_AREA otherwise
      const primaryProfile = areaMeta.defaultProfile === 'MIDBOSS_AREA'
        ? 'MIDBOSS_AREA'
        : areaMeta.defaultProfile === 'REGION_BOSS_AREA'
          ? 'REGION_BOSS_AREA'
          : 'STANDARD_AREA';
      const primaryReport = engine.validateNecromanceAreaBoard(candidateBoardInfo.board, primaryProfile, latestExecVersion);
      if (primaryReport.valid) {
        boardReport = primaryReport;
        boardProfile = primaryProfile;
      } else if (primaryProfile !== 'STANDARD_AREA') {
        boardReport = primaryReport;
        boardProfile = primaryProfile;
        for (const d of primaryReport.diagnostics) {
          addDiag(d.code, d.message, d.tileIds?.join(', '));
        }
      } else {
        // Only allow LEGACY_COMPAT exception if:
        //  (1) An explicit design-record reason exists (quest.legacyCompatReason or approved areaMeta.legacyExceptionReason; NEVER synthesized on the fly), AND
        //  (2) Full multiset diagnostic signatures (code + severity + message + tileIds + count) show zero newly introduced, count-increased, or worsened violations.
        const explicitExceptionReason = nonEmpty(quest.legacyCompatReason)
          ? quest.legacyCompatReason.trim()
          : areaMeta.legacyExceptionReason;
        const baseReport = engine.validateNecromanceAreaBoard(candidateBoardInfo.baseBoard, 'STANDARD_AREA', latestExecVersion);
        const addedTileSet = new Set([quest.tileId, ...(quest.kind === 'SIDEPATH' ? [quest.treasureTileId] : [])].filter(nonEmpty));
        const fullDiagSignature = d => `${d.code}::${d.severity}::${d.message}::${(d.tileIds ?? []).slice().sort().join(',')}`;
        const baseSigCounts = new Map();
        for (const d of baseReport.diagnostics) {
          const sig = fullDiagSignature(d);
          baseSigCounts.set(sig, (baseSigCounts.get(sig) ?? 0) + 1);
        }
        const seenCandCounts = new Map();
        const newlyIntroduced = [];
        for (const d of primaryReport.diagnostics) {
          const sig = fullDiagSignature(d);
          const countSoFar = (seenCandCounts.get(sig) ?? 0) + 1;
          seenCandCounts.set(sig, countSoFar);
          const touchesNewTile = (d.tileIds ?? []).some(id => addedTileSet.has(id));
          if (touchesNewTile || countSoFar > (baseSigCounts.get(sig) ?? 0)) {
            newlyIntroduced.push(d);
          }
        }
        const metricWorsened =
          primaryReport.maxExplorationTilesInSingleSortie < baseReport.maxExplorationTilesInSingleSortie ||
          (primaryReport.routes?.shortestBossExplorationTiles ?? 0) < (baseReport.routes?.shortestBossExplorationTiles ?? 0);

        if (!explicitExceptionReason || newlyIntroduced.length > 0 || metricWorsened) {
          boardReport = primaryReport;
          boardProfile = 'STANDARD_AREA';
          const toReport = newlyIntroduced.length > 0 ? newlyIntroduced : primaryReport.diagnostics;
          for (const d of toReport) {
            addDiag(d.code, d.message, d.tileIds?.join(', '));
          }
        } else {
          const legacyReport = engine.validateNecromanceAreaBoard(candidateBoardInfo.board, 'LEGACY_COMPAT', latestExecVersion);
          if (legacyReport.valid) {
            boardReport = legacyReport;
            boardProfile = 'LEGACY_COMPAT';
            boardExceptionReason = explicitExceptionReason;
          } else {
            boardReport = legacyReport;
            boardProfile = 'LEGACY_COMPAT';
            for (const d of legacyReport.diagnostics) {
              addDiag(d.code, d.message, d.tileIds?.join(', '));
            }
          }
        }
      }
    }
  }

  // Enemy preview via CardinalFloorScaler (never hardcoded)
  let enemyPreview = null;
  let initialCombatProposal = null;
  if (quest.kind === 'ELITE_HUNT' && quest.encounter?.speciesId) {
    try {
      initialCombatProposal = proposeInitialCombat(quest, engine);
      const effectiveCombat = (isDefArea ? (quest.encounter?.combat ?? quest.combat) : quest.combat) ?? { hpBps: 10000, attackBps: 10000, firstAttackWindup: true };
      const depth = isDefArea ? (areaMeta.area.depth ?? areaMeta.region.depth ?? 1) : 1;
      if (Number.isSafeInteger(effectiveCombat.hpBps) && effectiveCombat.hpBps > 0 &&
          Number.isSafeInteger(effectiveCombat.attackBps) && effectiveCombat.attackBps > 0) {
        enemyPreview = engine.NecromanceExecutionRules.encounter(
          depth,
          quest.encounter.speciesId,
          quest.encounter.rank === 'NORMAL' ? 'NORMAL' : 'ELITE',
          { hpBps: effectiveCombat.hpBps, attackBps: effectiveCombat.attackBps },
          engine.NECROMANCE_LATEST_EXECUTION_VERSION,
        );
      }
    } catch {
      // Diagnostic already emitted above if species is invalid
    }
  }

  const compatibilityChecklist = buildCompatibilityChecklist(quest, candidateBoardInfo, boardProfile, boardExceptionReason, isDefArea);
  const valid = diagnostics.every(d => d.severity !== 'ERROR');

  return {
    valid,
    diagnostics,
    normalized: quest,
    isDefinitionArea: isDefArea,
    areaMeta: areaMeta ?? null,
    boardReport,
    boardProfile,
    boardExceptionReason,
    candidateBoardInfo,
    enemyPreview,
    initialCombatProposal,
    compatibilityChecklist,
  };
}

function buildCompatibilityChecklist(quest, candidateBoardInfo, boardProfile, boardExceptionReason, isDefArea = false) {
  if (isDefArea) {
    const items = [
      `Base area definition ${quest.areaId ?? 'UNKNOWN'} (${quest.areaBoardVersion ?? 'TBD'}) remains immutable; quest tiles are overlaid as a separate quests/*.json file.`,
      `New tile IDs (${[quest.tileId, quest.treasureTileId].filter(Boolean).join(', ') || 'none'}) do not collide with base area tiles or any other registered quest.`,
      'Version-pinned quest ID sets (enabledDefinitionQuestIdsForVersion) ensure existing published rulesDigests remain unchanged when registering new quests.',
      'Quest tiles appear only while the request is ACCEPTED and disappear once COMPLETED (never permanent shortcuts).',
      'Execution version decision: Enabling a newly registered quest in production requires adding its ID to a new version set rather than mutating historical version sets.',
    ];
    if (candidateBoardInfo) {
      items.push(`Base board immutable: ${candidateBoardInfo.baseBoard.areaId} ${candidateBoardInfo.latestBoardVersion} (overlaid tiles: ${candidateBoardInfo.board.tiles.length}).`);
    }
    return items;
  }
  const items = [
    `Old board definitions and digests for ${quest.areaId ?? 'UNKNOWN'} remain untouched; new board is added as a separate constant (${quest.boardVersion ?? 'TBD'}).`,
    `New tile IDs (${[quest.tileId, quest.treasureTileId].filter(Boolean).join(', ') || 'none'}) do not collide with any historical board version.`,
    'Old execution-version saves that do not support the target area or board version evaluate this request as undefined (hidden / non-existent) via evaluateOpeningRequestState.',
    'seenStage4Board: New Stage-4 board entry sets seenStage4Board=true; Q1 locked-row visibility remains exempt from seenStage4Board per Plan F.',
    'Quest tiles appear only while the request is ACCEPTED and disappear once COMPLETED (never permanent shortcuts).',
    'Execution version decision (§6.2): Text/display-only edits do not bump execution versions; new behavior (unlock conditions, enemy strength, rewards) requires checking version rules before production merge.',
  ];
  if (boardProfile === 'LEGACY_COMPAT' && boardExceptionReason) {
    items.push(`Board profile exception: LEGACY_COMPAT (${boardExceptionReason})`);
  }
  if (candidateBoardInfo) {
    items.push(`Base board preserved: ${candidateBoardInfo.baseBoard.areaId} ${candidateBoardInfo.latestBoardVersion} -> candidate ${candidateBoardInfo.board.boardVersion}.`);
  }
  return items;
}

export function buildQuestChain(quest, existingRequests) {
  const map = new Map(existingRequests.map(req => [req.id, req]));
  map.set(quest.id, quest);
  const chain = [];
  const seen = new Set();
  let cur = quest;
  while (cur) {
    if (seen.has(cur.id)) {
      throw new Error(`Cycle in quest chain at ${cur.id}`);
    }
    seen.add(cur.id);
    chain.unshift(cur);
    const prevId = cur.requires?.previousRequest;
    cur = prevId ? map.get(prevId) : null;
  }
  return chain;
}

export function buildRouteLegsFromChain(quest, existingRequests, engine) {
  const chain = buildQuestChain(quest, existingRequests);
  const sortiesByArea = new Map();
  const clearedAreas = new Set();
  const legs = [];

  const pushOrExtendLeg = (areaId, rounds, questGoal) => {
    const meta = AREA_METADATA[areaId];
    const last = legs.at(-1);
    if (last && last.areaId === areaId && !last.questGoal && !questGoal) {
      last.rounds += rounds;
    } else if (last && last.areaId === areaId && last.questGoal && questGoal && last.questGoal.startsWith('CLEAR_')) {
      last.rounds += rounds;
      last.questGoal = questGoal;
    } else {
      legs.push({ area: meta.code, areaId, rounds, ...(questGoal ? { questGoal } : {}) });
    }
    sortiesByArea.set(areaId, (sortiesByArea.get(areaId) ?? 0) + rounds);
  };

  const ensureAreaUnlocked = (targetAreaId) => {
    const targetMeta = AREA_METADATA[targetAreaId];
    for (const prereq of AREA_BY_ORDER) {
      if (prereq.order >= targetMeta.order) break;
      if (clearedAreas.has(prereq.areaId)) continue;
      const done = sortiesByArea.get(prereq.areaId) ?? 0;
      const needed = Math.max(1, prereq.targetRuns - done);
      if (prereq.areaId === 'COLLAPSED_ROAD') {
        const aRounds = Math.max(5 - done, needed);
        pushOrExtendLeg(prereq.areaId, aRounds, 'Q1_AND_CLEAR_A');
      } else {
        const last = legs.at(-1);
        if (last && last.areaId === prereq.areaId) {
          // Extend current visit in prereq area; ensure at least 2 rounds if last leg has only 1 round and also completes a quest
          const minExtraForBoss = last.questStep && last.rounds < 2 ? 1 : 0;
          const extra = Math.max(minExtraForBoss, prereq.targetRuns - done);
          last.rounds += extra;
          last.clearBoss = true;
          sortiesByArea.set(prereq.areaId, done + extra);
        } else {
          pushOrExtendLeg(prereq.areaId, needed, `CLEAR_${prereq.code}`);
          legs.at(-1).clearBoss = true;
        }
      }
      clearedAreas.add(prereq.areaId);
    }
  };

  // Walk every step in chain; if chain starts with Q1 in A, A's first 5-round leg handles Q1 + Guardian clear
  for (let i = 0; i < chain.length; i++) {
    const step = chain[i];
    const isTarget = i === chain.length - 1;
    ensureAreaUnlocked(step.areaId);

    // Special case: Q1 in A when A hasn't been cleared yet and a later step needs B+
    const hasLaterNonA = chain.slice(i + 1).some(nextStep => AREA_METADATA[nextStep.areaId].order > 0);
    if (step.id === 'NBQ_ROAD_SIDEPATH_1' && !clearedAreas.has('COLLAPSED_ROAD') && hasLaterNonA) {
      pushOrExtendLeg('COLLAPSED_ROAD', 5, 'Q1_AND_CLEAR_A');
      clearedAreas.add('COLLAPSED_ROAD');
      continue;
    }

    const done = sortiesByArea.get(step.areaId) ?? 0;
    const minSortie = step.requires?.minSortie;
    const isLegacyStage4 = LEGACY_STAGE4_REQUEST_IDS.has(step.id);
    // Accepting a non-legacy request requires seenBoardMajor[areaId] >= reqMajor, so at least 1 prior visit sortie is needed before base acceptance.
    const minPriorSorties = Math.max(minSortie ?? 0, (!isLegacyStage4 && done === 0) ? 1 : 0);
    const roundsNeeded = done < minPriorSorties
      ? (minPriorSorties - done) + 1
      : 1;
    const goalTag = isTarget
      ? `TARGET_${step.id}`
      : step.id === 'NBQ_SLUICE_ELITE_HUNT_1'
        ? 'Q2_SLUICE_ELITE'
        : step.id === 'NBQ_ROAD_ELITE_HUNT_1'
          ? 'Q3_ROAD_ELITE'
          : step.id === 'NBQ_SLUICE_SIDEPATH_1'
            ? 'Q4_SLUICE_SIDEPATH'
            : `QUEST_${step.id}`;
    pushOrExtendLeg(step.areaId, roundsNeeded, goalTag);
    legs.at(-1).questId = step.id;
    legs.at(-1).questStep = step;
  }

  return { chain, legs };
}

export function buildMeasureConditions(quest, engine, options = {}) {
  if (quest.kind !== 'ELITE_HUNT') {
    throw new Error('Measurement conditions can only be generated for ELITE_HUNT quests.');
  }
  const seedCount = options.seedCount ?? 96;
  if (!Number.isSafeInteger(seedCount) || seedCount < 1) {
    throw new Error(`Invalid seedCount: ${seedCount}. Must be a positive integer.`);
  }
  const fixedStart = 132;
  const newStart = Math.max(228, fixedStart + seedCount);
  if (fixedStart + seedCount > newStart) {
    throw new Error(`Fixed seed range [${fixedStart}, ${fixedStart + seedCount - 1}] overlaps new seed range [${newStart}, ${newStart + seedCount - 1}].`);
  }

  const areaMeta = getAreaMetadata(quest.areaId, engine);
  if (areaMeta?.isDefinitionArea) {
    const combat = quest.encounter?.combat ?? quest.combat ?? { hpBps: 10000, attackBps: 10000, firstAttackWindup: true };
    const outputBase = options.outputDir ?? `${MEASURE_BASE_DIR}/${quest.id}`;
    const edition = engine.regionEditions.findLast(({ versions }) =>
      engine.isDefinitionQuestEnabledForVersion(quest.id, versions.supply),
    ) ?? engine.regionEditions.findLast(({ versions }) =>
      engine.enabledDefinitionAreaIdsForVersion(versions.supply).has(quest.areaId),
    );
    const ruleset = areaMeta.regionDir === 'rusted-triumphal-road'
      ? 'rtr-quests-full'
      : edition?.versions.supply;
    if (!ruleset) throw new Error(`No execution edition exposes area ${quest.areaId}.`);
    const makeStandardCondition = (seeds, suffix) => ({
      encounterId: quest.encounter.id,
      ruleset,
      route: {
        mode: 'standard',
        targetArea: quest.areaId,
        gears: ['budget-max', 'zero'],
        zeroGearMode: 'paired',
        singleUndead: false,
      },
      overrides: {
        bossHpBps: combat.hpBps,
        bossAttackBps: combat.attackBps,
      },
      seeds,
      policies: ['skill', 'spam', 'reactive'],
      outputDir: `${outputBase}-${suffix}`,
    });
    const defQuests = getAllRegisteredDefinitionQuests(engine);
    const chain = buildQuestChain(quest, [...(options.existingRequests ?? engine.openingBoardRequests), ...defQuests]);
    return {
      mode: 'standard',
      questChain: chain.map(q => ({ id: q.id, areaId: q.areaId, kind: q.kind ?? 'LEGACY' })),
      detailedLegs: [],
      legs: [],
      fixedCondition: makeStandardCondition({ start: fixedStart, count: seedCount }, 'fixed'),
      newSeedsCondition: makeStandardCondition({ start: newStart, count: seedCount }, 'new'),
    };
  }

  const existingRequests = options.existingRequests ?? engine.openingBoardRequests;
  const { chain, legs } = buildRouteLegsFromChain(quest, existingRequests, engine);
  const meta = AREA_METADATA[quest.areaId];
  const combat = quest.combat ?? { hpBps: 10000, attackBps: 10000, firstAttackWindup: true };
  const outputBase = options.outputDir ?? `${MEASURE_BASE_DIR}/${quest.id}`;

  const cleanLegs = legs.map(({ area, rounds }) => ({ area, rounds }));
  const makeCondition = (seeds, suffix) => ({
    encounterId: quest.encounter.id,
    route: {
      startArea: 'A',
      targetArea: meta.code,
      legs: cleanLegs,
      gears: ['budget-max', 'zero'],
      zeroGearMode: 'paired',
      singleUndead: true,
    },
    overrides: {
      bossHpBps: combat.hpBps,
      bossAttackBps: combat.attackBps,
    },
    seeds,
    policies: ['skill', 'spam', 'reactive'],
    outputDir: `${outputBase}-${suffix}`,
  });

  return {
    questChain: chain.map(q => ({ id: q.id, areaId: q.areaId, kind: q.kind ?? 'LEGACY' })),
    detailedLegs: legs,
    legs: cleanLegs,
    fixedCondition: makeCondition({ start: fixedStart, count: seedCount }, 'fixed'),
    newSeedsCondition: makeCondition({ start: newStart, count: seedCount }, 'new'),
  };
}

function generateRequestRuleTs(quest) {
  const varName = toCamelCaseIdentifier(quest.id);
  const meta = AREA_METADATA[quest.areaId];
  const major = parseMajorVersion(quest.boardVersion);
  const boardConst = `${meta.constPrefix}_V${major}_VERSION`;
  const tileIdType = `${meta.tileTypePrefix}V${major}TileId`;

  const reqEntries = [];
  if (quest.requires.previousRequest) reqEntries.push(`previousRequest: ${tsString(quest.requires.previousRequest)}`);
  if (quest.requires.minSortie !== undefined) reqEntries.push(`minSortie: ${quest.requires.minSortie}`);
  const reqStr = `{ ${reqEntries.join(', ')} }`;

  const nextType = quest.areaId === 'COLLAPSED_ROAD'
    ? ''
    : ` as readonly ${tileIdType}[]`;
  const tileNext = `[${quest.tile.next.map(tsString).join(', ')}]${nextType}`;

  const lines = [
    `export const ${varName} = {`,
    `  id: ${tsString(quest.id)},`,
    `  areaId: ${tsString(quest.areaId)} as const,`,
    `  boardVersion: ${boardConst},`,
    `  kind: ${tsString(quest.kind)} as const,`,
    `  title: ${tsString(quest.title)},`,
    `  recommendedLevel: ${quest.recommendedLevel},`,
    `  requires: ${reqStr},`,
    `  entryFrom: ${tsString(quest.entryFrom)} as const,`,
    `  tileId: ${tsString(quest.tileId)} as const,`,
    `  tile: { label: ${tsString(quest.tile.label)}, siteId: ${tsString(quest.tile.siteId)} as OpeningSiteId, row: ${quest.tile.row}, x: ${quest.tile.x}, next: ${tileNext} },`,
  ];

  if (quest.kind === 'SIDEPATH') {
    const treasureNext = `[${quest.treasureTile.next.map(tsString).join(', ')}]${nextType}`;
    lines.push(
      `  treasureTileId: ${tsString(quest.treasureTileId)} as const,`,
      `  treasureTile: { label: ${tsString(quest.treasureTile.label)}, siteId: ${tsString(quest.treasureTile.siteId)} as OpeningSiteId, row: ${quest.treasureTile.row}, x: ${quest.treasureTile.x}, next: ${treasureNext} },`,
      `  supply: { item: ${tsString(quest.supply.item)} as const, quantity: ${quest.supply.quantity} },`,
      `  sidePathEvent: { kind: ${tsString(quest.sidePathEvent.kind)} as const, label: ${tsString(quest.sidePathEvent.label)} },`,
      `  treasureEvent: { kind: ${tsString(quest.treasureEvent.kind)} as const, label: ${tsString(quest.treasureEvent.label)} },`,
    );
  } else {
    const enc = quest.encounter;
    const combat = quest.combat ?? { hpBps: 10000, attackBps: 10000, firstAttackWindup: true };
    lines.push(
      '  encounter: {',
      `    id: ${tsString(enc.id)},`,
      `    label: ${tsString(enc.label)},`,
      `    level: ${enc.level},`,
      `    siteId: ${tsString(enc.siteId)} as OpeningSiteId,`,
      `    speciesId: ${tsString(enc.speciesId)},`,
      `    rank: ${tsString(enc.rank)} as const,`,
      `    origin: ${tsString(enc.origin ?? 'ECOLOGICAL_MONSTER')} as const,`,
      `    eventId: ${enc.eventId ? tsString(enc.eventId) : 'null'},`,
      `    once: ${enc.once === true},`,
      `    requires: [${enc.requires.map(tsString).join(', ')}] as readonly string[],`,
      `    objective: ${tsString(enc.objective)} as const,`,
      `    hazard: ${tsString(enc.hazard ?? 'NONE')} as const,`,
      '  },',
      `  combat: { hpBps: ${combat.hpBps}, attackBps: ${combat.attackBps}, firstAttackWindup: ${combat.firstAttackWindup !== false} },`,
    );
    if (quest.supply) {
      lines.push(`  supply: { item: ${tsString(quest.supply.item)} as const, quantity: ${quest.supply.quantity} },`);
    }
  }

  if (quest.rewardXp !== undefined && quest.rewardXp !== null) {
    lines.push(`  rewardXp: ${quest.rewardXp},`);
  }
  lines.push(
    `  brief: ${tsString(quest.brief)},`,
    `  objectiveText: ${tsString(quest.objectiveText)},`,
    `  completionText: ${tsString(quest.completionText)},`,
    '} as const;',
  );
  return lines.join('\n') + '\n';
}

function generateBoardDiffTs(quest, validation, engine = null) {
  const varName = toCamelCaseIdentifier(quest.id);
  const meta = AREA_METADATA[quest.areaId];
  const major = parseMajorVersion(quest.boardVersion);
  const prevMajor = major - 1;
  const boardConst = `${meta.constPrefix}_V${major}_VERSION`;
  const prevRulesName = prevMajor <= 1 ? meta.rulesPrefix : `${meta.rulesPrefix}V${prevMajor}`;
  const newRulesName = `${meta.rulesPrefix}V${major}`;
  const prevTileType = prevMajor <= 1 ? `${meta.tileTypePrefix}TileId` : `${meta.tileTypePrefix}V${prevMajor}TileId`;
  const newTileType = `${meta.tileTypePrefix}V${major}TileId`;
  const newBoardDefName = `necromance${meta.typePrefix}BoardDefinitionV${major}`;
  const addedTiles = quest.kind === 'SIDEPATH'
    ? [quest.tileId, quest.treasureTileId]
    : [quest.tileId];

  if (quest.areaId === 'COLLAPSED_ROAD') {
    const newRoadTilesLines = [
      `  [${varName}.tileId]: ${varName}.tile,`,
      ...(quest.kind === 'SIDEPATH' ? [`  [${varName}.treasureTileId]: ${varName}.treasureTile,`] : []),
    ];
    return [
      `export const ${boardConst} = ${tsString(quest.boardVersion)} as const;`,
      `export type OpeningBoardV${major}TileAddition = ${addedTiles.map(tsString).join(' | ')};`,
      '',
      '// Applied to openingBoardTiles in NecromanceOpeningBoardRules.ts:',
      ...newRoadTilesLines,
      '',
      '// Applied to NecromanceAreaBoardRules.ts:',
      `export const ${newBoardDefName}: AreaBoardDefinition = buildCollapsedRoadBoardDefinition(${boardConst});`,
      '',
    ].join('\n');
  }

  // Reproduce the exact contract board (including any inherited request tiles/edges absent from prevRules.tiles, e.g. Old Sluice V3 -> V4)
  const prevRulesObj = engine && Object.hasOwn(engine, prevRulesName) ? engine[prevRulesName] : null;
  const prevRawTiles = prevRulesObj?.tiles ?? null;
  const candidateTiles = validation?.candidateBoardInfo?.board?.tiles ?? [];
  const existingRequests = engine?.openingBoardRequests ?? [];
  const inheritedTileLines = [];
  const updatedEdgeLines = [];

  if (prevRawTiles && candidateTiles.length > 0) {
    const addedSet = new Set(addedTiles);
    for (const tile of candidateTiles) {
      if (addedSet.has(tile.id)) continue;
      if (!Object.hasOwn(prevRawTiles, tile.id)) {
        // Inherited contract tile absent from prevRules.tiles (e.g. Q2/Q4 on Old Sluice V3)
        const ownerReq = existingRequests.find(r => r.tileId === tile.id || ('treasureTileId' in r && r.treasureTileId === tile.id));
        const nextExpr = `[${tile.next.map(tsString).join(', ')}] as readonly ${newTileType}[]`;
        if (ownerReq) {
          const exportedMatch = engine
            ? Object.entries(engine).find(([name, val]) => name.endsWith('Rules') && val && typeof val === 'object' && val.id === ownerReq.id)?.[0]
            : null;
          const reqVar = exportedMatch ?? toCamelCaseIdentifier(ownerReq.id);
          const prop = ownerReq.tileId === tile.id ? 'tile' : 'treasureTile';
          const rawNext = ownerReq[prop]?.next ?? [];
          const sameNext = rawNext.length === tile.next.length && rawNext.every((n, i) => n === tile.next[i]);
          if (sameNext) {
            inheritedTileLines.push(`    ${tile.id}: ${reqVar}.${prop},`);
          } else {
            inheritedTileLines.push(`    ${tile.id}: { ...${reqVar}.${prop}, next: ${nextExpr} },`);
          }
        } else {
          inheritedTileLines.push(
            `    ${tile.id}: { label: ${tsString(tile.label)}, siteId: ${tsString(tile.siteId)} as OpeningSiteId, row: ${tile.row}, x: ${tile.x}, next: ${nextExpr} },`,
          );
        }
      } else {
        const prevNext = prevRawTiles[tile.id].next ?? [];
        const extraNext = tile.next.filter(n => !prevNext.includes(n));
        if (extraNext.length > 0) {
          const extraExpr = extraNext.map(n => (n === quest.tileId ? `${varName}.tileId` : tsString(n))).join(', ');
          updatedEdgeLines.push(
            `    ${tile.id}: {`,
            `      ...${prevRulesName}.tiles.${tile.id},`,
            `      next: [...${prevRulesName}.tiles.${tile.id}.next, ${extraExpr}] as readonly ${newTileType}[],`,
            '    },',
          );
        }
      }
    }
  } else {
    updatedEdgeLines.push(
      `    ${quest.entryFrom}: {`,
      `      ...${prevRulesName}.tiles.${quest.entryFrom},`,
      `      next: [...${prevRulesName}.tiles.${quest.entryFrom}.next, ${varName}.tileId] as readonly ${newTileType}[],`,
      '    },',
    );
  }

  const tilesLines = [
    '  tiles: {',
    `    ...${prevRulesName}.tiles,`,
    ...updatedEdgeLines,
    ...inheritedTileLines,
    `    [${varName}.tileId]: ${varName}.tile,`,
    ...(quest.kind === 'SIDEPATH' ? [`    [${varName}.treasureTileId]: ${varName}.treasureTile,`] : []),
    `  } satisfies Record<${newTileType}, Omit<${meta.tileObjType}, 'next'> & { readonly next: readonly ${newTileType}[] }>,`,
  ];
  const eventsLines = quest.kind === 'SIDEPATH'
    ? [
        `    [${varName}.tileId]: ${varName}.sidePathEvent,`,
        `    [${varName}.treasureTileId]: ${varName}.treasureEvent,`,
      ]
    : [
        `    [${varName}.tileId]: { kind: 'BATTLE' as const, encounterId: ${varName}.encounter.id },`,
      ];
  const suppliesBlock = quest.kind === 'SIDEPATH'
    ? [
        '  supplies: {',
        `    ...${prevRulesName}.supplies,`,
        `    [${varName}.treasureTileId]: ${varName}.supply,`,
        '  } as const,',
      ]
    : [];
  const encountersBlock = quest.kind === 'ELITE_HUNT'
    ? [
        '  encounters: {',
        `    ...${prevRulesName}.encounters,`,
        `    [${varName}.encounter.id]: {`,
        `      ...${varName}.encounter,`,
        `      combat: ${varName}.combat,`,
        '    },',
        '  },',
      ]
    : [];

  return [
    `export type ${newTileType} = ${prevTileType} | ${addedTiles.map(tsString).join(' | ')};`,
    `export const ${boardConst} = ${tsString(quest.boardVersion)} as const;`,
    '',
    `export const ${newRulesName} = {`,
    `  ...${prevRulesName},`,
    `  boardVersion: ${boardConst},`,
    ...tilesLines,
    '  events: {',
    `    ...${prevRulesName}.events,`,
    ...eventsLines,
    `  } satisfies Partial<Record<${newTileType}, DistrictEvent>>,`,
    ...suppliesBlock,
    ...encountersBlock,
    '} as const;',
    '',
  ].join('\n');
}

function defaultBattleRewardForArea(areaId) {
  switch (areaId) {
    case 'COLLAPSED_ROAD': return { first: 140, repeat: 100 };
    case 'OLD_SLUICE': return { first: 85, repeat: 55 };
    case 'OLD_TOWN_GUARDHOUSE': return { first: 150, repeat: 110 };
    case 'BELL_TOWER_RUINS': return { first: 160, repeat: 120 };
    case 'COLLAPSED_BARRACKS': return { first: 170, repeat: 130 };
    case 'INNER_OSSUARY': return { first: 180, repeat: 140 };
    default: return { first: 120, repeat: 80 };
  }
}

function formatGrowthRewardEntry(quest) {
  const raw = quest.battleReward ?? defaultBattleRewardForArea(quest.areaId);
  if (raw.kind === 'REQUEST') {
    const reqId = raw.requestId ?? quest.id;
    return `  ${quest.encounter.id}: request(${tsString(reqId)}, ${raw.first}),`;
  }
  return `  ${quest.encounter.id}: route(${raw.first}, ${raw.repeat}),`;
}

function generateGrowthRewardTs(quest) {
  if (quest.kind !== 'ELITE_HUNT') return null;
  return [
    '// Add to stage4EliteBattleRewards in packages/cardinal-engine/src/execution/NecromanceOpeningGrowthRules.ts',
    formatGrowthRewardEntry(quest),
    '',
  ].join('\n');
}

export async function generateArtifacts(quest, validation, options = {}) {
  const engine = options.engine ?? await loadEngine();
  const outDir = resolve(REPO_ROOT, options.outputDir ?? join(AUTHORING_BASE_DIR, quest.id));
  mkdirSync(outDir, { recursive: true });

  const isDefArea = isDefinitionAreaId(quest.areaId, engine);
  const checklistMd = [
    `# Compatibility Checklist: ${quest.id}`,
    '',
    ...validation.compatibilityChecklist.map(item => `- [x] ${item}`),
    '',
  ].join('\n');

  const files = {
    questJson: join(outDir, 'quest.json'),
    boardDefinitionJson: join(outDir, 'board-definition.json'),
    compatibilityChecklistMd: join(outDir, 'compatibility-checklist.md'),
    manifestJson: join(outDir, 'manifest.json'),
  };

  if (isDefArea) {
    writeAtomic(files.questJson, formatJson(serializeDefinitionQuestJson(quest)));
  } else {
    const requestRuleTs = generateRequestRuleTs(quest);
    const boardDiffTs = generateBoardDiffTs(quest, validation, engine);
    const growthRewardTs = generateGrowthRewardTs(quest);
    files.requestRuleTs = join(outDir, 'request-rule.ts');
    files.boardDiffTs = join(outDir, 'board-diff.ts');
    writeAtomic(files.questJson, formatJson(quest));
    writeAtomic(files.requestRuleTs, requestRuleTs);
    writeAtomic(files.boardDiffTs, boardDiffTs);
    if (growthRewardTs) {
      files.growthRewardTs = join(outDir, 'growth-reward.ts');
      writeAtomic(files.growthRewardTs, growthRewardTs);
    }
  }

  writeAtomic(files.boardDefinitionJson, formatJson({
    profile: validation.boardProfile,
    exceptionReason: validation.boardExceptionReason,
    board: validation.candidateBoardInfo.board,
    report: validation.boardReport,
  }));
  writeAtomic(files.compatibilityChecklistMd, checklistMd);

  let measureConditions = null;
  if (quest.kind === 'ELITE_HUNT') {
    measureConditions = buildMeasureConditions(quest, engine);
    files.measureConditionFixed = join(outDir, 'measure-condition.json');
    files.measureConditionNewSeeds = join(outDir, 'measure-condition-new-seeds.json');
    writeAtomic(files.measureConditionFixed, formatJson(measureConditions.fixedCondition));
    writeAtomic(files.measureConditionNewSeeds, formatJson(measureConditions.newSeedsCondition));
  }

  const manifest = {
    schemaVersion: '1.0.0',
    questId: quest.id,
    kind: quest.kind,
    areaId: quest.areaId,
    ...(isDefArea ? { areaBoardVersion: quest.areaBoardVersion, isDefinitionArea: true } : { boardVersion: quest.boardVersion }),
    sourcePath: options.sourcePath ? resolve(options.sourcePath) : null,
    boardProfile: validation.boardProfile,
    boardExceptionReason: validation.boardExceptionReason,
    enemyPreview: validation.enemyPreview,
    initialCombatProposal: validation.initialCombatProposal,
    files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, relative(REPO_ROOT, v)])),
    ...(measureConditions ? { questChain: measureConditions.questChain, legs: measureConditions.legs } : {}),
  };
  writeAtomic(files.manifestJson, formatJson(manifest));

  return { outDir, files, manifest };
}

function resolveQuestInputSource(idOrPath, engine = null) {
  const isRegisteredInEngine = (questId) => Boolean(
    engine && (
      engine.openingBoardRequests.some(r => r.id === questId) ||
      (typeof engine.getRegisteredQuest === 'function' && engine.getRegisteredQuest(questId))
    ),
  );
  if (existsSync(resolve(idOrPath))) {
    const abs = resolve(idOrPath);
    const raw = JSON.parse(readFileSync(abs, 'utf8'));
    const normalized = normalizeQuestShape(raw);
    const authoringDir = resolve(REPO_ROOT, AUTHORING_BASE_DIR, normalized?.id ?? '');
    const manifestPath = join(authoringDir, 'manifest.json');
    const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
    const isRegistered = isRegisteredInEngine(normalized?.id);
    return { quest: normalized, sourcePath: abs, authoringDir, manifest, isRegistered };
  }
  const authoringDir = resolve(REPO_ROOT, AUTHORING_BASE_DIR, idOrPath);
  const questPath = join(authoringDir, 'quest.json');
  const manifestPath = join(authoringDir, 'manifest.json');
  if (existsSync(questPath)) {
    const quest = normalizeQuestShape(JSON.parse(readFileSync(questPath, 'utf8')));
    const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
    const isRegistered = isRegisteredInEngine(quest?.id);
    return {
      quest,
      sourcePath: manifest?.sourcePath && existsSync(manifest.sourcePath) ? manifest.sourcePath : questPath,
      authoringDir,
      manifest,
      isRegistered,
    };
  }
  if (engine) {
    const registered = engine.openingBoardRequests.find(req => req.id === idOrPath);
    if (registered) {
      return {
        quest: normalizeQuestShape(structuredClone(registered)),
        sourcePath: null,
        authoringDir,
        manifest: null,
        isRegistered: true,
      };
    }
    if (typeof engine.getRegisteredQuest === 'function') {
      const defReg = engine.getRegisteredQuest(idOrPath);
      if (defReg?.quest) {
        return {
          quest: normalizeQuestShape(structuredClone(defReg.quest)),
          sourcePath: null,
          authoringDir,
          manifest: null,
          isRegistered: true,
        };
      }
    }
  }
  throw new Error(`Quest "${idOrPath}" not found as a file path, in ${relative(REPO_ROOT, authoringDir)}, or in engine registered quests.`);
}

// === Section 5: Measurement & Tuning ===

function findTilePath(tilesMap, startId, targetId, excludedIds = null) {
  const queue = [[startId]];
  const visited = new Set([startId]);
  while (queue.length > 0) {
    const path = queue.shift();
    const cur = path.at(-1);
    if (cur === targetId) return path;
    const tile = tilesMap[cur];
    if (!tile || !Array.isArray(tile.next)) continue;
    for (const nxt of tile.next) {
      if (excludedIds && excludedIds.has(nxt) && nxt !== targetId) continue;
      if (!visited.has(nxt) && tilesMap[nxt]) {
        visited.add(nxt);
        queue.push([...path, nxt]);
      }
    }
  }
  return null;
}

function getLatestRegisteredBoardInfo(areaId, engine) {
  const latestBoard = getLatestBoardForArea(engine.getRegisteredAreaBoardDefinitions(), areaId);
  if (!latestBoard) throw new Error(`No registered area board for ${areaId}`);
  const tilesMap = Object.fromEntries(latestBoard.tiles.map(t => [t.id, t]));
  const requestTileIds = new Set(latestBoard.tiles.filter(t => t.role === 'REQUEST').map(t => t.id));
  return {
    board: latestBoard,
    boardVersion: latestBoard.boardVersion,
    tilesMap,
    requestTileIds,
    entryTileId: AREA_METADATA[areaId].entryTileId,
    exitTileId: AREA_METADATA[areaId].exitTileId,
    bossTileId: AREA_METADATA[areaId].bossTileId,
  };
}

function walkPathInArea(run, tilesMap, startId, targetId, excludedIds = null) {
  if (startId === targetId) return true;
  const path = findTilePath(tilesMap, startId, targetId, excludedIds);
  if (!path) return false;
  for (const tileId of path.slice(1)) {
    run.step(tileId);
    if (run.save.combat && run.save.combat.phase !== 'SETTLED') {
      run.clear('MATERIAL');
    }
  }
  return true;
}

function walkToTileInArea(run, areaId, targetTileId, engine, allowedRequestTiles = null) {
  const info = getLatestRegisteredBoardInfo(areaId, engine);
  const excluded = new Set([...info.requestTileIds].filter(id => !(allowedRequestTiles && allowedRequestTiles.has(id))));
  const ok = walkPathInArea(run, info.tilesMap, info.entryTileId, targetTileId, excluded);
  if (!ok) throw new Error(`No path from ${info.entryTileId} to ${targetTileId} in ${areaId} (${info.boardVersion})`);
  return info;
}

function enterLatestAreaBoard(run, areaId, engine) {
  const info = getLatestRegisteredBoardInfo(areaId, engine);
  if (areaId === 'COLLAPSED_ROAD') {
    run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: info.boardVersion });
  } else {
    run.send({ kind: 'OPENING_ENTER_AREA', areaId, boardVersion: info.boardVersion });
  }
  return info;
}

function runGenericQuestSortie(run, step, engine, runtime, runNormalAreaSortie, shouldClearBoss) {
  const reqMajor = parseMajorVersion(step.boardVersion) ?? 1;
  if (!LEGACY_STAGE4_REQUEST_IDS.has(step.id)) {
    const areaState = runtime.inspectOpeningRequestArea(run.save, step.areaId);
    if (areaState.seenBoardMajor < reqMajor) {
      runNormalAreaSortie(step.areaId, Math.max(1, areaState.sortie + 1), false);
    }
  }
  run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: step.id });
  run.prepare();
  const allowedReqTiles = new Set([step.tileId, ...(step.treasureTileId ? [step.treasureTileId] : [])]);
  const info = enterLatestAreaBoard(run, step.areaId, engine);
  const excluded = new Set([...info.requestTileIds].filter(id => !allowedReqTiles.has(id)));
  if (step.areaId === 'COLLAPSED_ROAD') {
    if (!walkPathInArea(run, info.tilesMap, 'entry', 'refuge', excluded)) {
      throw new Error('Cannot reach refuge on COLLAPSED_ROAD');
    }
    run.send({ kind: 'RECOVER' });
    if (step.entryFrom !== 'refuge') {
      if (!walkPathInArea(run, info.tilesMap, 'refuge', step.entryFrom, excluded)) {
        throw new Error(`Cannot reach ${step.entryFrom} from refuge in COLLAPSED_ROAD`);
      }
    }
  } else {
    if (!walkPathInArea(run, info.tilesMap, info.entryTileId, step.entryFrom, excluded)) {
      throw new Error(`Cannot reach ${step.entryFrom} in ${step.areaId} (${info.boardVersion})`);
    }
  }
  if (step.kind === 'SIDEPATH') {
    run.step(step.tileId, step.treasureTileId);
    let current = step.treasureTileId;
    if (shouldClearBoss && walkPathInArea(run, info.tilesMap, current, info.bossTileId, excluded)) {
      current = info.bossTileId;
    }
    if (!walkPathInArea(run, info.tilesMap, current, info.exitTileId, excluded)) {
      throw new Error(`Cannot exit from ${current} in ${step.areaId}`);
    }
  } else {
    run.medicine();
    run.step(step.tileId);
    if (run.save.combat && run.save.combat.phase !== 'SETTLED') run.clear('MATERIAL');
    let current = step.tileId;
    if (shouldClearBoss && walkPathInArea(run, info.tilesMap, current, info.bossTileId, excluded)) {
      current = info.bossTileId;
    }
    if (!walkPathInArea(run, info.tilesMap, current, info.exitTileId, excluded)) {
      throw new Error(`Cannot exit from ${current} in ${step.areaId}`);
    }
  }
}

function buildArrivalForQuest(seed, quest, detailedLegs, engine, runtime, mcp, chain = [], arrivalOptions = {}) {
  const run = new mcp.OpeningBalanceRun(
    runtime.createNecromanceGame({
      seed,
      worldId: 'OPENING_GROWTH_' + seed,
      rulesetVersion: engine.NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
    }),
    undefined,
    true,
  );

  const roadA = () => {
    run.prepare();
    const roadInfo = getLatestRegisteredBoardInfo('COLLAPSED_ROAD', engine);
    run.send({
      kind: 'OPENING_MOVE',
      destinationId: 'D1_ENTRY',
      boardVersion: roadInfo.boardVersion,
    });
    run.step('wolf');
    run.clear();
    run.step('refuge');
    run.send({ kind: 'RECOVER' });
  };

  let upgradedToEquipStage2 = false;
  const ensureEquipStage2 = () => {
    if (!upgradedToEquipStage2) {
      run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: engine.NECROMANCE_EQUIPMENT_STAGE2_VERSION });
      upgradedToEquipStage2 = true;
    }
  };

  const verifyPrerequisitesAtArrival = () => {
    const reqViews = runtime.getNecromanceOpeningRequests(run.save);
    const reqById = new Map(reqViews.map(r => [r.id, r]));
    const prereqs = chain.slice(0, -1);
    for (const prereq of prereqs) {
      const view = reqById.get(prereq.id);
      if (!view || view.status !== 'COMPLETED') {
        throw new Error(`Arrival prerequisite quest ${prereq.id} is not COMPLETED (got ${view?.status ?? 'MISSING'}).`);
      }
    }
    const minSortie = quest.requires?.minSortie;
    if (minSortie !== undefined) {
      const areaInfo = runtime.inspectOpeningRequestArea(run.save, quest.areaId);
      if (areaInfo.sortie < minSortie) {
        throw new Error(`Arrival area ${quest.areaId} sortie (${areaInfo.sortie}) is below required minSortie (${minSortie}).`);
      }
    }
  };

  const runNormalAreaSortie = (areaId, round, clearBossThisRound) => {
    const latestVer = getLatestRegisteredBoardInfo(areaId, engine).boardVersion;
    if (areaId === 'COLLAPSED_ROAD') {
      if (run.save.ownership.ownedIds.length === 0) {
        run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: latestVer });
        run.step('wolf');
        run.clear('ACQUIRE');
        run.step('refuge');
        run.send({ kind: 'TRAIN', lessonId: 'HERO' });
        run.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
        run.prepare();
        run.step('barracks');
        run.clear('ACQUIRE');
        run.step('bridge', 'exit');
      } else {
        roadA();
        if (clearBossThisRound) {
          run.step('wagon', 'cistern', 'deepest');
          run.clear();
          run.step('exit');
        } else {
          run.step('wagon', 'cistern', 'exit');
        }
      }
    } else if (areaId === 'OLD_SLUICE') {
      run.prepare();
      run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: latestVer });
      run.step('sluice_approach_east', 'sluice_patrol');
      run.clear('MATERIAL');
      run.step('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
      if (clearBossThisRound) {
        run.medicine();
        run.step('sluice_boss');
        run.clear();
      }
      run.step('sluice_exit');
    } else if (areaId === 'OLD_TOWN_GUARDHOUSE') {
      run.prepare();
      run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'OLD_TOWN_GUARDHOUSE', boardVersion: latestVer });
      run.step('guardhouse_tracks', 'guardhouse_watchpost');
      run.clear();
      run.step('guardhouse_courtyard');
      if (round === 1) {
        run.step('guardhouse_stone_bench', 'guardhouse_aid_box');
      } else {
        run.step('guardhouse_narrow_alley');
        run.clear();
        run.step('guardhouse_locked_store');
      }
      run.step('guardhouse_front');
      if (clearBossThisRound) {
        run.medicine();
        run.step('guardhouse_boss');
        run.clear();
      }
      run.step('guardhouse_exit');
    } else if (areaId === 'BELL_TOWER_RUINS') {
      run.prepare();
      run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'BELL_TOWER_RUINS', boardVersion: latestVer });
      run.step('c_approach', 'c_front_gate');
      run.clear();
      if (clearBossThisRound) {
        run.step('c_aidbox', 'c_mid_plaza', 'c_back_entrance', 'c_back_plaque2');
        run.clear();
        run.step('c_back_ossuary', 'c_top_front');
        run.medicine();
        run.step('c_boss');
        run.clear();
      } else {
        run.step('c_plaque1', 'c_mid_plaza', 'c_front_landing', 'c_plaque3', 'c_front_store', 'c_top_front');
      }
      run.step('c_exit');
    } else if (areaId === 'COLLAPSED_BARRACKS') {
      run.prepare();
      run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'COLLAPSED_BARRACKS', boardVersion: latestVer });
      run.step('barracks_survey', 'barracks_fight');
      run.clear();
      run.step('barracks_trace');
      if (round === 1 && !clearBossThisRound) {
        run.step('barracks_med', 'barracks_exit');
      } else {
        run.step('barracks_med', 'barracks_rest', 'barracks_rear');
        run.clear();
        run.step('barracks_gate');
        if (clearBossThisRound) {
          run.medicine();
          run.step('barracks_boss');
          run.clear();
        }
        run.step('barracks_exit');
      }
    } else if (areaId === 'INNER_OSSUARY') {
      run.prepare();
      run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'INNER_OSSUARY', boardVersion: latestVer });
      run.step('ossuary_survey', 'ossuary_fight');
      run.clear();
      run.step('ossuary_trace');
      if (round === 1 && !clearBossThisRound) {
        run.step('ossuary_med', 'ossuary_exit');
      } else {
        run.step('ossuary_med', 'ossuary_rest', 'ossuary_rear');
        run.clear();
        run.step('ossuary_gate');
        if (clearBossThisRound) {
          run.medicine();
          run.step('ossuary_boss');
          run.clear();
        }
        run.step('ossuary_exit');
      }
    } else if (areaId === 'EXECUTION_HALL') {
      run.prepare();
      run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'EXECUTION_HALL', boardVersion: latestVer });
      run.step('execution_survey');
      if (clearBossThisRound) {
        run.step('execution_hearing', 'execution_seal', 'execution_stairs', 'execution_threshold');
        run.medicine();
        run.step('execution_boss');
        run.clear();
        run.step('execution_exit');
      } else {
        run.step('execution_gallery', 'execution_stock', 'execution_exit');
      }
    } else {
      throw new Error(`Unsupported normal sortie area ${areaId} in quest measurement.`);
    }
  };

  for (let legIdx = 0; legIdx < detailedLegs.length; legIdx++) {
    const leg = detailedLegs[legIdx];
    const isFinalLeg = legIdx === detailedLegs.length - 1;

    for (let round = 1; round <= leg.rounds; round++) {
      const isFinalRoundOfLeg = round === leg.rounds;
      const isTargetNow = !arrivalOptions.finishAllLegs && isFinalLeg && isFinalRoundOfLeg;

      if (leg.area !== 'A') ensureEquipStage2();

      // Apply budget-max upgrades before boss clears, elite quest fights, and target fight
      if ((isTargetNow || (isFinalRoundOfLeg && leg.clearBoss) || (leg.questGoal && leg.questGoal.includes('ELITE') && isFinalRoundOfLeg) || (leg.questStep?.kind === 'ELITE_HUNT' && isFinalRoundOfLeg)) &&
          upgradedToEquipStage2) {
        mcp.applyBudgetMaxEquipment(run, undefined);
      }

      if (leg.questGoal === 'Q1_AND_CLEAR_A') {
        if (round === 1) {
          const roadInfo = getLatestRegisteredBoardInfo('COLLAPSED_ROAD', engine);
          run.send({
            kind: 'OPENING_MOVE',
            destinationId: 'D1_ENTRY',
            boardVersion: roadInfo.boardVersion,
          });
          run.step('wolf');
          run.clear('ACQUIRE');
          run.step('refuge');
          run.send({ kind: 'TRAIN', lessonId: 'HERO' });
          run.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
          run.prepare();
          run.step('barracks');
          run.clear('ACQUIRE');
          run.step('bridge', 'exit');
        } else if (round === 2) {
          run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: engine.necromanceOpeningRequestRules.id });
          roadA();
          run.step(engine.necromanceOpeningRequestRules.entryFrom, engine.necromanceOpeningRequestRules.tileId);
          run.clear();
          run.step('exit');
        } else if (round === 3) {
          run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: engine.necromanceRoadSidepathRules.id });
          roadA();
          run.step(engine.necromanceRoadSidepathRules.tileId, engine.necromanceRoadSidepathRules.treasureTileId, 'exit');
        } else if (round === 4) {
          run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: engine.necromanceBarracksHuntRules.id });
          roadA();
          run.step(engine.necromanceBarracksHuntRules.entryFrom);
          run.clear();
          run.step(engine.necromanceBarracksHuntRules.tileId);
          run.clear();
          run.step('exit');
        } else {
          roadA();
          run.step('wagon', 'cistern', 'deepest');
          run.clear();
          run.step('exit');
        }
      } else if (leg.questGoal === 'Q2_SLUICE_ELITE') {
        if (isFinalRoundOfLeg) {
          run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: engine.necromanceSluiceEliteHuntRules.id });
        }
        run.prepare();
        const sluiceVer = getLatestRegisteredBoardInfo('OLD_SLUICE', engine).boardVersion;
        run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: sluiceVer });
        run.step('sluice_approach_east', 'sluice_patrol');
        run.clear(round === 1 ? 'ACQUIRE' : 'MATERIAL');
        run.step('sluice_drain_walk');
        if (isFinalRoundOfLeg) {
          run.medicine();
          if (isTargetNow) {
            verifyPrerequisitesAtArrival();
            return structuredClone(run.save);
          }
          run.step(engine.necromanceSluiceEliteHuntRules.tileId);
          run.clear();
          run.step('sluice_exit');
        } else {
          run.step('sluice_cabinet', 'sluice_sluicegate', 'sluice_exit');
        }
      } else if (leg.questGoal === 'Q3_ROAD_ELITE') {
        if (isFinalRoundOfLeg) {
          run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: engine.necromanceRoadEliteHuntRules.id });
        }
        roadA();
        run.step('wagon');
        if (isFinalRoundOfLeg) {
          if (isTargetNow) {
            verifyPrerequisitesAtArrival();
            return structuredClone(run.save);
          }
          run.step(engine.necromanceRoadEliteHuntRules.tileId);
          run.clear();
          run.step('exit');
        } else {
          run.step('cistern', 'exit');
        }
      } else if (leg.questGoal === 'Q4_SLUICE_SIDEPATH') {
        // Sluice sortie increments on entry: reach sortie 4 first (clearing boss on round 3 if clearBoss), then accept & finish Q4 on the final round.
        const acceptQ4ThisRound = isFinalRoundOfLeg;
        const clearBossThisRound = Boolean(leg.clearBoss) && round === leg.rounds - 1;
        if (clearBossThisRound && upgradedToEquipStage2) {
          mcp.applyBudgetMaxEquipment(run, undefined);
        }
        if (acceptQ4ThisRound) {
          run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: engine.necromanceSluiceSidepathRules.id });
        }
        run.prepare();
        const sluiceVer = getLatestRegisteredBoardInfo('OLD_SLUICE', engine).boardVersion;
        run.send({ kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: sluiceVer });
        if (acceptQ4ThisRound) {
          run.step('sluice_approach_west', 'sluice_warehouse', 'sluice_ditch',
            engine.necromanceSluiceSidepathRules.tileId, engine.necromanceSluiceSidepathRules.treasureTileId, 'sluice_exit');
        } else {
          run.step('sluice_approach_east', 'sluice_patrol');
          run.clear('MATERIAL');
          run.step('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
          if (clearBossThisRound) {
            run.medicine();
            run.step('sluice_boss');
            run.clear();
          }
          run.step('sluice_exit');
        }
      } else if (isTargetNow) {
        // Verify all prerequisites (including intermediate QUEST_<ID> steps) are COMPLETED before entering target battle
        verifyPrerequisitesAtArrival();
        // Final sortie reaching target quest entryFrom
        run.prepare();
        if (leg.area === 'A') {
          roadA();
          const roadInfo = getLatestRegisteredBoardInfo('COLLAPSED_ROAD', engine);
          if (quest.entryFrom !== 'refuge') {
            if (!walkPathInArea(run, roadInfo.tilesMap, 'refuge', quest.entryFrom, roadInfo.requestTileIds)) {
              throw new Error(`Cannot reach ${quest.entryFrom} from refuge in COLLAPSED_ROAD`);
            }
          }
          run.medicine();
          return structuredClone(run.save);
        }
        enterLatestAreaBoard(run, leg.areaId, engine);
        walkToTileInArea(run, leg.areaId, quest.entryFrom, engine);
        run.medicine();
        return structuredClone(run.save);
      } else if (leg.questGoal && leg.questGoal.startsWith('QUEST_') && leg.questStep) {
        // Generic intermediate quest leg (e.g., Q5 in Area C before Q6):
        // Run normal sorties until final round (clearing boss on round === leg.rounds - 1 if clearBoss), then accept & complete the quest on final round.
        const clearBossOnPrevRound = Boolean(leg.clearBoss) && leg.rounds > 1 && round === leg.rounds - 1;
        const clearBossWithQuest = Boolean(leg.clearBoss) && leg.rounds === 1 && isFinalRoundOfLeg;
        if (clearBossOnPrevRound && upgradedToEquipStage2) {
          mcp.applyBudgetMaxEquipment(run, undefined);
        }
        if (isFinalRoundOfLeg) {
          runGenericQuestSortie(run, leg.questStep, engine, runtime, runNormalAreaSortie, clearBossWithQuest);
        } else {
          runNormalAreaSortie(leg.areaId, round, clearBossOnPrevRound);
        }
      } else {
        runNormalAreaSortie(leg.areaId, round, Boolean(leg.clearBoss && isFinalRoundOfLeg));
      }
    }
  }

  verifyPrerequisitesAtArrival();
  return structuredClone(run.save);
}

function applyZeroGearToSave(before, engine, runtime) {
  const s = structuredClone(before);
  if (!s.inventory.equipment) return s;
  const starter = engine.NecromanceEquipmentRules.starterSet(s.worldId, 1, false, 'WORN', s.rules.rulesetVersion);
  s.inventory.equipment = {
    ...s.inventory.equipment,
    items: starter.items,
    equipped: starter.equipped,
  };
  s.inventory.weapon = { id: starter.equipped.WEAPON, depth: 1 };
  for (const ownerId of [s.identity.protagonistId, ...s.ownership.ownedIds]) {
    const u = s.actors.undeadById[ownerId];
    if (u && u.dispersedExpeditionId !== null) continue;
    const stats = runtime.actorStats(s, ownerId);
    const res = s.inventory.resourcesByOwner[ownerId];
    res.hp = Math.min(res.hp, stats.maxHp);
    res.sp = Math.min(res.sp, stats.maxSp);
  }
  return s;
}

async function startInMemoryEliteBattle(arrivalSave, quest, tuning, engine, runtime) {
  const combatMod = await import('../packages/core-runtime/dist/necromance/NecromanceCombat.js');

  const s = structuredClone(arrivalSave);
  const hero = s.identity.protagonistId;
  const depth = Math.max(1, s.expedition.depth);
  const definition = engine.NecromanceExecutionRules.encounter(
    depth,
    quest.encounter.speciesId,
    quest.encounter.rank,
    { hpBps: tuning.hpBps, attackBps: tuning.attackBps },
    s.rules.rulesetVersion,
  );
  const reward = quest.battleReward ?? defaultBattleRewardForArea(quest.areaId);
  definition.xp = reward.first;

  const encounterId = `N_encounter_${engine.sha256(engine.canonicalJson(['encounter', s.worldId, ++s.expedition.encounterSerial])).slice(0, 24)}`;
  const enemyId = `N_enemy_${engine.sha256(engine.canonicalJson(['enemy', encounterId])).slice(0, 24)}`;
  const ids = [hero, ...s.ownership.deployedIds.filter(id => s.actors.undeadById[id].dispersedExpeditionId === null)];
  const equipActive = Boolean(s.inventory.equipment);

  const participants = ids.map((id, tieKey) => ({
    id,
    role: id === hero ? 'PROTAGONIST' : 'UNDEAD',
    tieKey,
    nextAt: 0,
    opportunitySeq: 0,
    stats: runtime.actorStats(s, id),
    ...(equipActive ? { stats18: runtime.actorStats18(s, id) } : {}),
    guardUntilSeq: 0,
    guardPower: 0,
  }));

  const empty18 = engine.emptyStats18();
  const enemyStats18 = {
    ...empty18,
    maxHp: definition.maxHp,
    maxSp: definition.maxSp,
    spRegen: 6,
    patk: definition.atk,
    matk: definition.atk,
    critRateBps: 0,
    critMultBps: 15000,
    pdef: definition.def,
    mdef: definition.def,
    guardBps: 10000,
    agi: definition.agi,
    dex: definition.dex,
    poise: 20 + depth * 2,
  };
  participants.push({
    id: enemyId,
    role: 'ENEMY',
    tieKey: participants.length,
    nextAt: 0,
    opportunitySeq: 0,
    stats: { maxHp: definition.maxHp, maxSp: definition.maxSp, atk: definition.atk, def: definition.def, agi: definition.agi, dex: definition.dex },
    ...(equipActive ? { stats18: enemyStats18 } : {}),
    guardUntilSeq: 0,
    guardPower: 0,
  });

  s.inventory.resourcesByOwner[enemyId] = { hp: definition.maxHp, sp: definition.maxSp };
  s.combat = {
    encounterId,
    definition,
    depth,
    count: 0,
    participants,
    phase: 'AUTO_PENDING',
    activeId: null,
    outcome: null,
    actionCount: 0,
  };
  // Leave story.activeEncounterId null so observeOpeningOperation does not look up un-integrated definitionId on settlement.
  // Use standard elite windup tuning reference only when firstAttackWindup is true.
  if (s.story) {
    s.story.activeEncounterId = null;
    if (tuning.firstAttackWindup !== false) {
      s.story.encounters[encounterId] = {
        definitionId: engine.necromanceRoadEliteHuntRules.encounter.id,
        instanceId: encounterId,
        scope: 'REPEATABLE_EXPLORATION',
        ownerId: hero,
        occurrence: 1,
        siteId: quest.encounter.siteId,
        outcome: null,
        resultId: null,
        opportunityId: null,
      };
    }
  }

  const fakeCmd = {
    producerId: 'PLAYER',
    commandId: `QUEST_MEASURE_START_${s.revision + 1}`,
    actionSeq: (s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1,
    expectedRevision: s.revision,
    operation: {
      kind: 'TACTICAL_ENCOUNTER',
      speciesId: quest.encounter.speciesId,
      rank: quest.encounter.rank,
      objective: quest.encounter.objective,
      hazard: quest.encounter.hazard ?? 'NONE',
      enemyInitiative: false,
    },
  };
  combatMod.beginTacticalEncounter(s, fakeCmd.operation);
  combatMod.selectTacticalNext(s, fakeCmd);
  return s;
}

function summarizeNumeric(values, mcp) {
  if (!values.length) return { median: null, min: null, max: null };
  const dist = mcp.openingBalanceDistribution(values);
  return { median: dist.median, min: Math.min(...values), max: Math.max(...values) };
}

async function runQuestMeasurementBatch({ quest, detailedLegs, chain = [], condition, tuning, checkpointDir, engine, runtime, mcp }) {
  const started = performance.now();
  const seeds = Array.from({ length: condition.seeds.count }, (_, i) => condition.seeds.start + i);
  const bindings = {
    rulesetVersion: engine.NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
    equipmentVersion: engine.NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    balanceVersion: engine.openingBalanceEquipmentStage2Definition.version,
    openingRulesDigest: engine.NecromanceExecutionRules.binding(engine.NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION).rulesDigest,
    equipmentRulesDigest: engine.NecromanceExecutionRules.binding(engine.NECROMANCE_EQUIPMENT_STAGE2_VERSION).rulesDigest,
  };
  const cpKeyObj = {
    tool: 'create-necromance-quest',
    questId: quest.id,
    areaId: quest.areaId,
    entryFrom: quest.entryFrom,
    chainIds: chain.map(q => q.id),
    legs: detailedLegs.map(({ area, areaId, rounds, questGoal, questId, clearBoss }) => ({ area, areaId, rounds, questGoal, questId, clearBoss: Boolean(clearBoss) })),
    bindings,
  };
  const cpHash = engine.sha256(engine.canonicalJson(cpKeyObj)).slice(0, 16);
  const cpFolder = resolve(REPO_ROOT, checkpointDir, `QUEST-${quest.id}-${cpHash}`);
  mkdirSync(cpFolder, { recursive: true });

  const cpStats = { hits: 0, misses: 0, written: 0 };
  const rows = [];
  let sampleEnemy = null;

  for (const seed of seeds) {
    const cpFile = join(cpFolder, `seed-${seed}.json.gz`);
    let arrival = null;
    let failure = null;
    let source = 'walked';
    if (existsSync(cpFile)) {
      arrival = JSON.parse(gunzipSync(readFileSync(cpFile)).toString('utf8'));
      cpStats.hits++;
      source = 'cache';
    } else {
      cpStats.misses++;
      try {
        arrival = buildArrivalForQuest(seed, quest, detailedLegs, engine, runtime, mcp, chain);
        writeAtomic(cpFile, gzipSync(Buffer.from(JSON.stringify(arrival), 'utf8'), { level: 1 }));
        cpStats.written++;
      } catch (error) {
        failure = { area: AREA_METADATA[quest.areaId].code, reason: String(error) };
      }
    }

    const byGear = {};
    for (const gear of condition.route.gears) {
      if (!arrival) {
        byGear[gear] = {
          reached: false,
          checkpointSource: source,
          failure,
          arrival: null,
          enemy: null,
          byPolicy: Object.fromEntries(condition.policies.map(p => [p, { outcome: 'UNREACHED' }])),
        };
        continue;
      }
      const prepared = gear === 'zero' ? applyZeroGearToSave(arrival, engine, runtime) : arrival;
      const battleStart = await startInMemoryEliteBattle(prepared, quest, tuning, engine, runtime);
      const heroId = battleStart.identity.protagonistId;
      const heroParticipant = battleStart.combat.participants.find(p => p.role === 'PROTAGONIST');
      const undeadParticipants = battleStart.combat.participants.filter(p => p.role === 'UNDEAD');
      const heroProg = battleStart.progression.hero;
      const cumulativeXp = engine.CardinalProgressionRules.cumulativeXp(heroProg.level) + heroProg.xp;
      const byPolicy = {};
      for (const policy of condition.policies) {
        const { outcome, error, metrics } = mcp.evaluateOpeningBalanceBattle(battleStart, policy, undefined, false, false);
        byPolicy[policy] = {
          outcome,
          ...(error ? { error } : {}),
          ctb: metrics.ctb,
          heroDamage: metrics.heroDamage,
          heroMaxHp: metrics.heroMaxHp,
          heroDamageDealt: metrics.heroDamageDealt,
          undeadDamageDealt: metrics.undeadDamageDealt,
          sp: metrics.sp,
          breaks: metrics.breaks,
          interrupts: metrics.interrupts,
          telegraphs: metrics.telegraphs,
          telegraphHits: metrics.telegraphHits,
        };
      }
      if (!sampleEnemy) sampleEnemy = battleStart.combat.definition;
      byGear[gear] = {
        reached: true,
        checkpointSource: source,
        failure: null,
        arrival: {
          level: heroProg.level,
          xpInLevel: heroProg.xp,
          cumulativeXp,
          heroStats: heroParticipant.stats,
          heroHpAtStart: battleStart.inventory.resourcesByOwner[heroId].hp,
          heroSpAtStart: battleStart.inventory.resourcesByOwner[heroId].sp,
          undeadCount: undeadParticipants.length,
        },
        enemy: battleStart.combat.definition,
        byPolicy,
      };
    }
    rows.push({ seed, encounterId: quest.encounter.id, area: AREA_METADATA[quest.areaId].code, byGear });
  }

  const byGearSummary = {};
  const cells = [];
  for (const gear of condition.route.gears) {
    const gearRows = rows.map(r => r.byGear[gear]);
    const reachedRows = gearRows.filter(r => r.reached);
    const unreachedRows = gearRows.filter(r => !r.reached);
    const arrivalSummary = reachedRows.length
      ? {
          level: summarizeNumeric(reachedRows.map(r => r.arrival.level), mcp),
          cumulativeXp: summarizeNumeric(reachedRows.map(r => r.arrival.cumulativeXp), mcp),
          heroMaxHp: summarizeNumeric(reachedRows.map(r => r.arrival.heroStats.maxHp), mcp),
          heroHpAtStart: summarizeNumeric(reachedRows.map(r => r.arrival.heroHpAtStart), mcp),
          heroAtk: summarizeNumeric(reachedRows.map(r => r.arrival.heroStats.atk), mcp),
          heroDef: summarizeNumeric(reachedRows.map(r => r.arrival.heroStats.def), mcp),
          undeadDeployed: summarizeNumeric(reachedRows.map(r => r.arrival.undeadCount), mcp),
        }
      : null;

    const byPolicySummary = {};
    for (const policy of condition.policies) {
      const trials = reachedRows.map(r => r.byPolicy[policy]);
      const wins = trials.filter(t => t.outcome === 'VICTORY').length;
      const defeats = trials.filter(t => t.outcome === 'DEFEAT').length;
      const retreats = trials.filter(t => t.outcome === 'RETREAT').length;
      const aborts = trials.filter(t => t.outcome === 'ABORT').length;
      const errors = trials.filter(t => t.outcome === 'ERROR').length;
      const n = reachedRows.length;
      const winRate = n ? Number((wins / n).toFixed(4)) : null;
      const winRatePct = n ? `${(100 * wins / n).toFixed(1)}%` : 'N/A';
      const ctbDist = mcp.openingBalanceDistribution(trials.map(t => t.ctb));
      const cell = {
        gear,
        policy,
        requested: rows.length,
        reached: n,
        unreached: unreachedRows.length,
        wins,
        defeats,
        retreats,
        aborts,
        errors,
        winRate,
        winRatePct,
        wilson95: mcp.openingBalanceWinRateInterval(wins, n),
        ctbMedian: ctbDist.median,
        ctbP90: ctbDist.p90,
      };
      byPolicySummary[policy] = cell;
      cells.push(cell);
    }
    byGearSummary[gear] = {
      requested: rows.length,
      reached: reachedRows.length,
      unreached: unreachedRows.length,
      arrival: arrivalSummary,
      byPolicy: byPolicySummary,
    };
  }

  const outDir = resolve(REPO_ROOT, condition.outputDir);
  mkdirSync(outDir, { recursive: true });
  const summary = {
    schemaVersion: '1.0.0',
    tool: 'scripts/create-necromance-quest.mjs',
    questId: quest.id,
    encounterId: quest.encounter.id,
    version: bindings,
    route: condition.route,
    tuning: {
      hpBps: tuning.hpBps,
      attackBps: tuning.attackBps,
      firstAttackWindup: tuning.firstAttackWindup !== false,
      enemy: sampleEnemy,
    },
    seeds: condition.seeds,
    policies: condition.policies,
    execution: {
      elapsedMs: Math.round(performance.now() - started),
      checkpoints: { dir: relative(REPO_ROOT, cpFolder), ...cpStats },
    },
    cells,
    byGear: byGearSummary,
  };

  writeAtomic(join(outDir, 'condition.json'), formatJson(condition));
  writeAtomic(join(outDir, 'summary.json'), formatJson(summary));
  writeAtomic(join(outDir, 'seeds.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');

  return { summary, outDir };
}

export function evaluateBandResult(fixedSummary, newSummary) {
  const isCompleteCount = (requested, reached, unreached) =>
    Number.isSafeInteger(requested) &&
    requested > 0 &&
    Number.isSafeInteger(reached) &&
    reached === requested &&
    (unreached === undefined || unreached === 0);

  const inspectSet = (summary, label) => {
    if (!summary) return null;
    const gear = summary.byGear?.['budget-max'];
    const skillCell = gear?.byPolicy?.skill;
    const spamCell = gear?.byPolicy?.spam;
    const reactiveCell = gear?.byPolicy?.reactive;
    const zeroGear = summary.byGear?.zero;
    const zeroSkillCell = zeroGear?.byPolicy?.skill;

    const reasons = [];

    // Reach completeness: missing requested/reached counts MUST be treated as unreached (never pass by default).
    // Check budget-max gear + its required cells, AND any other gears/cells present in byGear (including zero).
    const requested = skillCell?.requested ?? gear?.requested ?? null;
    const reached = skillCell?.reached ?? gear?.reached ?? null;
    const unreached = skillCell?.unreached ?? gear?.unreached ?? (requested !== null && reached !== null ? requested - reached : null);

    let reachComplete = isCompleteCount(requested, reached, unreached);
    if (!reachComplete) {
      reasons.push(`${label}: incomplete or missing arrival reach for budget-max (${reached ?? 'MISSING'}/${requested ?? 'MISSING'}, unreached=${unreached ?? 'MISSING'}).`);
    }

    // Check every gear and policy cell present for reach completeness and battle ERROR / ABORT counts
    let totalErrors = 0;
    let totalAborts = 0;
    let unaccountedOutcomes = 0;
    const gearEntries = Object.entries(summary.byGear ?? {});
    for (const [gearName, gearObj] of gearEntries) {
      if (!gearObj || typeof gearObj !== 'object') continue;
      if (gearName === 'budget-max' || gearObj.requested !== undefined || gearObj.reached !== undefined || gearObj.unreached !== undefined) {
        const gReq = gearObj.requested ?? null;
        const gReach = gearObj.reached ?? null;
        const gUnreach = gearObj.unreached ?? (gReq !== null && gReach !== null ? gReq - gReach : null);
        if (!isCompleteCount(gReq, gReach, gUnreach)) {
          reachComplete = false;
          reasons.push(`${label}: gear "${gearName}" incomplete or missing arrival reach (${gReach ?? 'MISSING'}/${gReq ?? 'MISSING'}, unreached=${gUnreach ?? 'MISSING'}).`);
        }
      }
      for (const [policyName, cell] of Object.entries(gearObj.byPolicy ?? {})) {
        if (!cell || typeof cell !== 'object') continue;
        const cReq = cell.requested ?? gearObj.requested ?? null;
        const cReach = cell.reached ?? gearObj.reached ?? null;
        const cUnreach = cell.unreached ?? gearObj.unreached ?? (cReq !== null && cReach !== null ? cReq - cReach : null);
        if (gearName === 'budget-max' || cell.requested !== undefined || cell.reached !== undefined || cell.unreached !== undefined) {
          if (!isCompleteCount(cReq, cReach, cUnreach)) {
            reachComplete = false;
            reasons.push(`${label}: cell ${gearName}/${policyName} incomplete or missing arrival reach (${cReach ?? 'MISSING'}/${cReq ?? 'MISSING'}, unreached=${cUnreach ?? 'MISSING'}).`);
          }
        }
        const cellErrors = Number.isSafeInteger(cell.errors) ? cell.errors : 0;
        const cellAborts = Number.isSafeInteger(cell.aborts) ? cell.aborts : 0;
        totalErrors += cellErrors;
        totalAborts += cellAborts;
        if (cellErrors > 0 || cellAborts > 0) {
          reasons.push(`${label}: cell ${gearName}/${policyName} had battle errors=${cellErrors}, aborts=${cellAborts} (must be 0).`);
        } else if (
          Number.isSafeInteger(cReach) &&
          Number.isSafeInteger(cell.wins) &&
          Number.isSafeInteger(cell.defeats)
        ) {
          const retreats = Number.isSafeInteger(cell.retreats) ? cell.retreats : 0;
          const accounted = cell.wins + cell.defeats + retreats;
          if (accounted < cReach) {
            const missing = cReach - accounted;
            unaccountedOutcomes += missing;
            reasons.push(`${label}: cell ${gearName}/${policyName} has ${missing} non-victory/non-defeat/non-retreat outcome(s) out of ${cReach} reached.`);
          }
        }
      }
    }
    const noBattleErrors = totalErrors === 0 && totalAborts === 0 && unaccountedOutcomes === 0;

    const skill = skillCell?.winRate ?? null;
    const spam = spamCell?.winRate ?? null;
    const reactive = reactiveCell?.winRate ?? null;
    const zeroSkill = zeroSkillCell?.winRate ?? null;

    const inBand = skill !== null && skill >= 0.40 && skill <= 0.55;
    const spamOk = skill !== null && spam !== null ? spam <= skill : false;
    if (!inBand) {
      reasons.push(`${label}: skill win rate (${skill === null ? 'N/A' : `${(skill * 100).toFixed(1)}%`}) outside 40.0%-55.0%.`);
    }
    if (skill !== null && spam !== null && spam > skill) {
      reasons.push(`${label}: spam (${(spam * 100).toFixed(1)}%) exceeded skill (${(skill * 100).toFixed(1)}%).`);
    } else if (spam === null) {
      reasons.push(`${label}: spam policy win rate missing.`);
    }
    return {
      requested,
      reached,
      unreached,
      reachComplete,
      totalErrors,
      totalAborts,
      noBattleErrors,
      inBand,
      spamOk,
      spamExceedsSkill: skill !== null && spam !== null && spam > skill,
      passed: Boolean(reachComplete && noBattleErrors && inBand && spamOk),
      reasons,
      rates: { skill, spam, reactive, zeroSkill },
    };
  };

  const fixed = inspectSet(fixedSummary, 'Fixed seeds');
  const fresh = inspectSet(newSummary, 'New seeds');
  const reasons = [...(fixed?.reasons ?? []), ...(fresh?.reasons ?? [])];
  if (!fresh) {
    reasons.push('New seeds: measurement not completed.');
  }
  const warnings = reasons.filter(r => r.includes('spam'));
  const spamExceedsSkill = Boolean(fixed?.spamExceedsSkill || fresh?.spamExceedsSkill);

  return {
    passed: Boolean(fixed?.passed && fresh?.passed),
    fixedPassed: Boolean(fixed?.passed),
    newPassed: fresh ? Boolean(fresh.passed) : null,
    fixedInBand: Boolean(fixed?.inBand),
    newInBand: fresh ? Boolean(fresh.inBand) : null,
    fixedReachComplete: Boolean(fixed?.reachComplete),
    newReachComplete: fresh ? Boolean(fresh.reachComplete) : null,
    fixedNoBattleErrors: Boolean(fixed?.noBattleErrors),
    newNoBattleErrors: fresh ? Boolean(fresh.noBattleErrors) : null,
    spamExceedsSkill,
    reasons,
    warnings,
    rates: {
      fixed: fixed?.rates ?? { skill: null, spam: null, reactive: null, zeroSkill: null },
      ...(fresh ? { new: fresh.rates } : {}),
    },
  };
}

const MIN_TUNING_BPS = 1000;
const MAX_TUNING_BPS = 500000;

export function nextCandidateFromHistory(history, triedKeys) {
  // Move both hpBps and attackBps together; never touch defBps (§5.4).
  // Consider BOTH fixed and new seed sets when deciding tuning direction.
  const roundTo = (v, step) => Math.min(MAX_TUNING_BPS, Math.max(MIN_TUNING_BPS, Math.round(v / step) * step));
  const combinedRate = (evaluation) => {
    const f = evaluation?.rates?.fixed?.skill;
    const n = evaluation?.rates?.new?.skill;
    if (typeof f !== 'number') return null;
    if (typeof n !== 'number') return f;
    const fIn = f >= 0.40 && f <= 0.55;
    const nIn = n >= 0.40 && n <= 0.55;
    if (fIn && !nIn) return n;
    if (nIn && !fIn) return f;
    return (f + n) / 2;
  };

  const scored = history
    .map(h => ({ cand: h.candidate, rate: combinedRate(h.evaluation), eval: h.evaluation }))
    .filter(s => typeof s.rate === 'number');

  if (scored.length === 0) {
    return { exhausted: true, reason: 'No valid skill win rate available in measurement history to guide tuning.' };
  }

  const tooEasy = scored.filter(s => s.rate > 0.55).sort((a, b) => a.rate - b.rate || b.cand.hpBps - a.cand.hpBps);
  const tooHard = scored.filter(s => s.rate < 0.40).sort((a, b) => b.rate - a.rate || a.cand.hpBps - b.cand.hpBps);

  const last = history.at(-1);
  const current = last.candidate;
  const winRate = combinedRate(last.evaluation);
  let hpBps;
  let attackBps;

  if (last.evaluation?.fixedInBand && last.evaluation?.newInBand && last.evaluation?.spamExceedsSkill) {
    // Both sets in band, but spam > skill: shift balance slightly toward higher attack / tighter telegraph pressure
    hpBps = roundTo(current.hpBps - 500, 500);
    attackBps = roundTo(current.attackBps + 300, 100);
  } else if (tooEasy.length > 0 && tooHard.length > 0) {
    const lo = tooEasy[0].cand;
    const hi = tooHard[0].cand;
    hpBps = roundTo((lo.hpBps + hi.hpBps) / 2, 500);
    attackBps = roundTo((lo.attackBps + hi.attackBps) / 2, 100);
  } else {
    const target = 0.475;
    const diff = winRate - target;
    let hpScale = 1;
    let atkScale = 1;
    if (diff > 0.35) {
      hpScale = 1.45; atkScale = 1.15;
    } else if (diff > 0.20) {
      hpScale = 1.25; atkScale = 1.08;
    } else if (diff > 0.08) {
      hpScale = 1.12; atkScale = 1.04;
    } else if (diff > 0) {
      hpScale = 1.05; atkScale = 1.02;
    } else if (diff < -0.35) {
      hpScale = 0.70; atkScale = 0.88;
    } else if (diff < -0.20) {
      hpScale = 0.82; atkScale = 0.92;
    } else if (diff < -0.08) {
      hpScale = 0.90; atkScale = 0.96;
    } else {
      hpScale = 0.96; atkScale = 0.98;
    }
    hpBps = roundTo(current.hpBps * hpScale, 500);
    attackBps = roundTo(current.attackBps * atkScale, 100);
  }

  const dir = winRate > 0.475 ? 1 : -1;
  const maxStepSearch = 64;
  let stepsTried = 0;
  while (triedKeys.has(`${hpBps}:${attackBps}`)) {
    const nextHp = Math.min(MAX_TUNING_BPS, Math.max(MIN_TUNING_BPS, hpBps + dir * 500));
    const nextAtk = Math.min(MAX_TUNING_BPS, Math.max(MIN_TUNING_BPS, attackBps + dir * 100));
    if (nextHp === hpBps && nextAtk === attackBps) {
      return {
        exhausted: true,
        reason: `Tuning candidates exhausted at boundary ${hpBps}:${attackBps} (direction=${dir > 0 ? 'harder' : 'easier'}).`,
      };
    }
    hpBps = nextHp;
    attackBps = nextAtk;
    stepsTried++;
    if (stepsTried >= maxStepSearch) {
      return {
        exhausted: true,
        reason: `Tuning candidates exhausted after ${maxStepSearch} consecutive already-tried steps near ${hpBps}:${attackBps}.`,
      };
    }
  }
  return { hpBps, attackBps, firstAttackWindup: current.firstAttackWindup !== false };
}

export async function measureQuest(idOrPath, options = {}) {
  const engine = options.engine ?? await loadEngine();
  const runtime = await loadRuntime();
  const mcp = await loadMcp();
  const { quest, sourcePath, authoringDir, isRegistered } = resolveQuestInputSource(idOrPath, engine);

  if (quest.kind === 'SIDEPATH') {
    return {
      skipped: true,
      reason: 'SIDEPATH quests have no battle and are exempt from boss measurement (§5.6).',
      questId: quest.id,
    };
  }

  const allowExisting = Boolean(options.allowExistingId || isRegistered);
  const validation = await validateQuestInput(quest, {
    engine,
    allowMissingCombat: true,
    allowExistingId: allowExisting,
    allowSameBoardVersion: allowExisting,
  });
  if (!validation.valid) {
    return { valid: false, diagnostics: validation.diagnostics, questId: quest.id };
  }

  const initialProposal = !quest.combat ? validation.initialCombatProposal : null;
  const startCombat = quest.combat
    ? { hpBps: quest.combat.hpBps, attackBps: quest.combat.attackBps, firstAttackWindup: quest.combat.firstAttackWindup !== false }
    : { hpBps: initialProposal.hpBps, attackBps: initialProposal.attackBps, firstAttackWindup: true };

  // Check if encounter is already natively registered in measure-necromance-boss.mjs (Q2/Q3)
  const nativeElites = new Set([
    engine.necromanceSluiceEliteHuntRules.encounter.id,
    engine.necromanceRoadEliteHuntRules.encounter.id,
  ]);
  const useNativeCli = nativeElites.has(quest.encounter.id) && !options.forceInMemory;

  const seedCount = options.seedCount ?? 96;
  const outputRoot = options.outputDir ?? `${MEASURE_BASE_DIR}/${quest.id}`;
  const checkpointDir = `${MEASURE_BASE_DIR}/checkpoints`;
  const conditions = buildMeasureConditions(quest, engine, { seedCount, outputDir: outputRoot });
  const chain = buildQuestChain(quest, engine.openingBoardRequests);

  const runPair = async (cand, label, includeNewSeeds) => {
    const tag = `${label}-hp${cand.hpBps}-atk${cand.attackBps}`;
    const fixedCond = {
      ...conditions.fixedCondition,
      overrides: { bossHpBps: cand.hpBps, bossAttackBps: cand.attackBps },
      outputDir: `${outputRoot}-${tag}-fixed`,
    };
    const newCond = {
      ...conditions.newSeedsCondition,
      overrides: { bossHpBps: cand.hpBps, bossAttackBps: cand.attackBps },
      outputDir: `${outputRoot}-${tag}-new`,
    };

    const execBatch = async (cond) => {
      if (useNativeCli) {
        const tmpCondPath = resolve(REPO_ROOT, cond.outputDir, 'condition.json');
        writeAtomic(tmpCondPath, formatJson(cond));
        const res = spawnSync(process.execPath, [
          resolve(REPO_ROOT, 'scripts/measure-necromance-boss.mjs'),
          tmpCondPath,
          '--workers', String(options.workers ?? 1),
        ], { cwd: REPO_ROOT, encoding: 'utf8' });
        if (res.status !== 0) {
          throw new Error(`measure-necromance-boss.mjs failed: ${res.stderr || res.stdout}`);
        }
        return {
          summary: JSON.parse(readFileSync(resolve(REPO_ROOT, cond.outputDir, 'summary.json'), 'utf8')),
          outDir: resolve(REPO_ROOT, cond.outputDir),
        };
      }
      return runQuestMeasurementBatch({
        quest,
        detailedLegs: conditions.detailedLegs,
        chain,
        condition: cond,
        tuning: cand,
        checkpointDir,
        engine,
        runtime,
        mcp,
      });
    };

    const fixed = await execBatch(fixedCond);
    const fixedEval = evaluateBandResult(fixed.summary, null);
    let fresh = null;
    if (includeNewSeeds || fixedEval.fixedPassed) {
      fresh = await execBatch(newCond);
    }
    const evaluation = evaluateBandResult(fixed.summary, fresh?.summary ?? null);
    return { candidate: cand, tag, fixed, fresh, evaluation };
  };

  const candidatesQueue = Array.isArray(options.candidates) && options.candidates.length > 0
    ? options.candidates.map(c => ({ hpBps: c.hpBps, attackBps: c.attackBps, firstAttackWindup: startCombat.firstAttackWindup }))
    : [startCombat];

  const history = [];
  const triedKeys = new Set();
  let adopted = null;
  let terminationReason = null;
  const maxAttempts = options.noAutoTune ? candidatesQueue.length : Math.max(candidatesQueue.length, 8);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const cand = attempt < candidatesQueue.length
      ? candidatesQueue[attempt]
      : nextCandidateFromHistory(history, triedKeys);
    if (cand.exhausted) {
      terminationReason = cand.reason;
      break;
    }
    const key = `${cand.hpBps}:${cand.attackBps}`;
    if (triedKeys.has(key)) {
      terminationReason = `Candidate ${key} was already evaluated.`;
      break;
    }
    triedKeys.add(key);

    const run = await runPair(cand, `try${attempt + 1}`, options.noAutoTune || attempt < candidatesQueue.length);
    history.push({
      attempt: attempt + 1,
      candidate: cand,
      fixedOutDir: relative(REPO_ROOT, run.fixed.outDir),
      newOutDir: run.fresh ? relative(REPO_ROOT, run.fresh.outDir) : null,
      evaluation: run.evaluation,
    });

    if (run.evaluation.passed) {
      adopted = run;
      break;
    }
    if (options.noAutoTune && attempt + 1 >= candidatesQueue.length) {
      terminationReason = 'Completed explicit candidates with --no-auto-tune without a passing candidate.';
      break;
    }
  }
  if (!adopted && !terminationReason) {
    terminationReason = `Reached maxAttempts (${maxAttempts}) without finding a candidate passing both seed sets (40-55%, full reach, spam <= skill).`;
  }

  const reportDir = resolve(REPO_ROOT, `${outputRoot}-tuning-report`);
  mkdirSync(reportDir, { recursive: true });
  const tuningReport = {
    questId: quest.id,
    encounterId: quest.encounter.id,
    delegatedToNativeCli: useNativeCli,
    initialProposal,
    terminationReason,
    adopted: adopted ? {
      hpBps: adopted.candidate.hpBps,
      attackBps: adopted.candidate.attackBps,
      firstAttackWindup: adopted.candidate.firstAttackWindup,
      evaluation: adopted.evaluation,
      fixedSummaryPath: relative(REPO_ROOT, join(adopted.fixed.outDir, 'summary.json')),
      newSummaryPath: adopted.fresh ? relative(REPO_ROOT, join(adopted.fresh.outDir, 'summary.json')) : null,
      enemy: adopted.fixed.summary.tuning?.enemy ?? adopted.fixed.summary.enemy ?? null,
      arrival: adopted.fixed.summary.byGear?.['budget-max']?.arrival ?? null,
    } : null,
    history,
  };
  writeAtomic(join(reportDir, 'tuning-report.json'), formatJson(tuningReport));

  // §5.5 Write back adopted hpBps & attackBps to quest.json and regenerated TS artifacts (only for authored quests with sourcePath)
  let writtenBack = false;
  if (adopted && !options.noWriteBack && sourcePath) {
    const updatedQuest = {
      ...quest,
      combat: {
        hpBps: adopted.candidate.hpBps,
        attackBps: adopted.candidate.attackBps,
        firstAttackWindup: adopted.candidate.firstAttackWindup,
      },
    };
    const reval = await validateQuestInput(updatedQuest, {
      engine,
      allowExistingId: allowExisting,
      allowSameBoardVersion: allowExisting,
    });
    if (!reval.valid) {
      throw new Error(`Post-tuning validation failed: ${formatDiagnostics(reval.diagnostics, false)}`);
    }
    if (existsSync(sourcePath)) {
      writeAtomic(sourcePath, formatJson(updatedQuest));
    }
    await generateArtifacts(updatedQuest, reval, { engine, sourcePath, outputDir: relative(REPO_ROOT, authoringDir) });
    writtenBack = true;
  }

  return {
    valid: true,
    questId: quest.id,
    delegatedToNativeCli: useNativeCli,
    adopted: tuningReport.adopted,
    terminationReason,
    writtenBack,
    reportPath: relative(REPO_ROOT, join(reportDir, 'tuning-report.json')),
    history,
  };
}

// === Section 6: Integration & Rollback ===

function replaceExactOnce(content, anchor, replacement, label) {
  const index = content.indexOf(anchor);
  if (index === -1) {
    throw new Error(`Integration anchor not found (${label}): ${anchor.slice(0, 80)}`);
  }
  if (content.indexOf(anchor, index + 1) !== -1) {
    throw new Error(`Integration anchor matched multiple times (${label}): ${anchor.slice(0, 80)}`);
  }
  return content.slice(0, index) + replacement + content.slice(index + anchor.length);
}

function replaceBlockTail(content, regex, tailToken, replacementForTail, label) {
  const match = regex.exec(content);
  if (!match) {
    throw new Error(`Integration block not found (${label}).`);
  }
  const block = match[0];
  if (!block.endsWith(tailToken)) {
    throw new Error(`Integration block (${label}) did not end with expected tail "${tailToken}".`);
  }
  const updatedBlock = block.slice(0, block.length - tailToken.length) + replacementForTail;
  return content.slice(0, match.index) + updatedBlock + content.slice(match.index + block.length);
}

function findConstObjectEnd(content, constName) {
  const header = `export const ${constName} = {`;
  const start = content.indexOf(header);
  if (start === -1) {
    throw new Error(`Could not locate ${header} in ${BOARD_RULES_PATH}`);
  }
  let idx = start + header.length - 1; // at opening '{'
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  for (; idx < content.length; idx++) {
    const ch = content[idx];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && (inSingle || inDouble || inTemplate)) {
      escaped = true;
      continue;
    }
    if (!inDouble && !inTemplate && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inTemplate && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inTemplate = !inTemplate;
      continue;
    }
    if (inSingle || inDouble || inTemplate) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        const after = content.slice(idx + 1);
        const tailMatch = /^\s*as const;/.exec(after);
        if (!tailMatch) {
          throw new Error(`Expected "as const;" after closing brace of ${constName}.`);
        }
        return idx + 1 + tailMatch[0].length;
      }
    }
  }
  throw new Error(`Unclosed object literal for ${constName}.`);
}

export function patchBoardRulesTs(content, quest, validation, engine = null) {
  let out = content;
  const varName = toCamelCaseIdentifier(quest.id);
  const meta = AREA_METADATA[quest.areaId];
  const major = parseMajorVersion(quest.boardVersion);
  const prevMajor = major - 1;
  const boardConst = `${meta.constPrefix}_V${major}_VERSION`;
  const prevBoardConst = `${meta.constPrefix}_V${prevMajor}_VERSION`;
  const prevRulesName = prevMajor <= 1 ? meta.rulesPrefix : `${meta.rulesPrefix}V${prevMajor}`;
  const newRulesName = `${meta.rulesPrefix}V${major}`;
  const prevTileType = prevMajor <= 1 ? `${meta.tileTypePrefix}TileId` : `${meta.tileTypePrefix}V${prevMajor}TileId`;
  const newTileType = `${meta.tileTypePrefix}V${major}TileId`;
  const addedTiles = quest.kind === 'SIDEPATH' ? [quest.tileId, quest.treasureTileId] : [quest.tileId];
  const addedTileUnion = addedTiles.map(tsString).join(' | ');

  // 1. Tile ID union & Board version constant & Board version union
  if (quest.areaId === 'COLLAPSED_ROAD') {
    out = replaceBlockTail(
      out,
      /export type OpeningBoardTileId =[\s\S]*?;/,
      ';',
      ` | ${addedTileUnion};`,
      'CollapsedRoadTileId',
    );
    const verAnchor = `export const ${prevBoardConst} = 'NB-AREA-BOARD-${prevMajor}.0.0' as const;`;
    const verAnchorDouble = `export const ${prevBoardConst} = "NB-AREA-BOARD-${prevMajor}.0.0" as const;`;
    const activeVerAnchor = out.includes(verAnchor) ? verAnchor : verAnchorDouble;
    out = replaceExactOnce(
      out,
      activeVerAnchor,
      `${activeVerAnchor}\nexport const ${boardConst} = ${tsString(quest.boardVersion)} as const;`,
      'CollapsedRoadBoardVersionConst',
    );
    out = replaceBlockTail(
      out,
      /export type CollapsedRoadBoardVersion =[\s\S]*?;/,
      ';',
      `\n  | typeof ${boardConst};`,
      'CollapsedRoadBoardVersionUnion',
    );
    out = replaceBlockTail(
      out,
      /export const isCollapsedRoadBoardVersion =[\s\S]*?;/,
      ';',
      ` ||\n  value === ${boardConst};`,
      'isCollapsedRoadBoardVersion',
    );
    out = replaceBlockTail(
      out,
      /Exclude<OpeningBoardTileId, [^>]+>/,
      '>',
      ` | ${addedTileUnion}>`,
      'CollapsedRoadExcludeTiles',
    );
    const addedMapLines = [
      `  [${varName}.tileId]: ${varName}.tile,`,
      ...(quest.kind === 'SIDEPATH' ? [`  [${varName}.treasureTileId]: ${varName}.treasureTile,`] : []),
    ].join('\n');
    out = replaceBlockTail(
      out,
      /export const openingBoardTiles: Readonly<Record<OpeningBoardTileId, Tile>> = \{[\s\S]*?\n\};/,
      '\n};',
      `\n${addedMapLines}\n};`,
      'openingBoardTiles',
    );
  } else {
    // Non-A standard area: add V<major>TileId, AnyTileId, board version const, board version union
    const tileTypeRegex = new RegExp(`export type ${prevTileType} =[\\s\\S]*?;`);
    const tileMatch = tileTypeRegex.exec(out);
    if (!tileMatch) throw new Error(`Could not locate type ${prevTileType} in ${BOARD_RULES_PATH}`);
    const anyTileType = `${meta.tileTypePrefix}AnyTileId`;
    const hasAnyType = out.includes(`export type ${anyTileType} =`);
    const insertTileTypes = [
      tileMatch[0],
      `export type ${newTileType} = ${prevTileType} | ${addedTileUnion};`,
      ...(hasAnyType ? [] : [`export type ${anyTileType} = ${prevTileType} | ${newTileType};`]),
    ].join('\n');
    out = out.slice(0, tileMatch.index) + insertTileTypes + out.slice(tileMatch.index + tileMatch[0].length);
    if (hasAnyType) {
      out = replaceBlockTail(
        out,
        new RegExp(`export type ${anyTileType} =[^;]+;`),
        ';',
        ` | ${newTileType};`,
        anyTileType,
      );
    }

    const verAnchorSingle = `export const ${prevBoardConst} = 'NB-AREA-BOARD-${prevMajor}.0.0' as const;`;
    const verAnchorDouble = `export const ${prevBoardConst} = "NB-AREA-BOARD-${prevMajor}.0.0" as const;`;
    const activeVerAnchor = out.includes(verAnchorSingle) ? verAnchorSingle : verAnchorDouble;
    out = replaceExactOnce(
      out,
      activeVerAnchor,
      `${activeVerAnchor}\nexport const ${boardConst} = ${tsString(quest.boardVersion)} as const;`,
      `${meta.typePrefix}BoardVersionConst`,
    );

    const singleUnionRegex = new RegExp(`export type ${meta.typePrefix}BoardVersion =\\s*typeof ${prevBoardConst};`);
    if (singleUnionRegex.test(out)) {
      out = out.replace(
        singleUnionRegex,
        `export type ${meta.typePrefix}BoardVersion =\n  | typeof ${prevBoardConst}\n  | typeof ${boardConst};`,
      );
    } else {
      out = replaceBlockTail(
        out,
        new RegExp(`export type ${meta.typePrefix}BoardVersion =[\\s\\S]*?;`),
        ';',
        `\n  | typeof ${boardConst};`,
        `${meta.typePrefix}BoardVersionUnion`,
      );
    }

    // Add V<major> area rules after prevRulesName (reproducing the exact contract board tiles + edges + events + supplies + encounters)
    const boardDiff = generateBoardDiffTs(quest, validation, engine);
    const rulesObjOnly = boardDiff.slice(boardDiff.indexOf(`export const ${newRulesName} = {`));
    const prevRulesEnd = findConstObjectEnd(out, prevRulesName);
    out = out.slice(0, prevRulesEnd) + '\n\n' + rulesObjOnly.trimEnd() + out.slice(prevRulesEnd);

    // Update is<Type>BoardVersion, <camel>AreaRulesFor, is<Type>EncounterId (all repeatable across V2->V3->V4)
    const lowerPrefix = meta.typePrefix.charAt(0).toLowerCase() + meta.typePrefix.slice(1);
    out = replaceBlockTail(
      out,
      new RegExp(`export const is${meta.typePrefix}BoardVersion =[\\s\\S]*?;`),
      ';',
      ` ||\n  value === ${boardConst};`,
      `is${meta.typePrefix}BoardVersion`,
    );

    const rulesForRegex = new RegExp(`export function ${lowerPrefix}AreaRulesFor\\((_?boardVersion): ${meta.typePrefix}BoardVersion\\) \\{\\n([\\s\\S]*?)\\n\\}`);
    const rulesForMatch = rulesForRegex.exec(out);
    if (!rulesForMatch) throw new Error(`Could not locate ${lowerPrefix}AreaRulesFor in ${BOARD_RULES_PATH}`);
    const rulesForReplacement = `export function ${lowerPrefix}AreaRulesFor(boardVersion: ${meta.typePrefix}BoardVersion) {\n  if (boardVersion === ${boardConst}) return ${newRulesName};\n${rulesForMatch[2]}\n}`;
    out = out.slice(0, rulesForMatch.index) + rulesForReplacement + out.slice(rulesForMatch.index + rulesForMatch[0].length);

    const isEncAnchor = `export function is${meta.typePrefix}EncounterId(id: string): boolean {\n  return Object.hasOwn(${prevRulesName}.encounters, id);\n}`;
    if (out.includes(isEncAnchor)) {
      out = replaceExactOnce(
        out,
        isEncAnchor,
        `export function is${meta.typePrefix}EncounterId(id: string): boolean {\n  return Object.hasOwn(${newRulesName}.encounters, id);\n}`,
        `is${meta.typePrefix}EncounterId`,
      );
    }
  }

  // 2. EncounterId union (repeatable across multiple ELITE_HUNT quests in any area)
  if (quest.kind === 'ELITE_HUNT') {
    out = replaceBlockTail(
      out,
      /type EncounterId =[\s\S]*?;/,
      ';',
      `\n  | ${tsString(quest.encounter.id)};`,
      'EncounterIdUnion',
    );
  }

  // 3. Request rule const (inserted before openingBoardRequests, which precedes all area board definitions) & openingBoardRequests array entry (repeatable)
  const reqRuleCode = generateRequestRuleTs(quest).trimEnd();
  const requestsAnchor = `export const openingBoardRequests = [`;
  out = replaceExactOnce(
    out,
    requestsAnchor,
    `${reqRuleCode}\n\n${requestsAnchor}`,
    'InsertRequestRuleConst',
  );
  out = replaceBlockTail(
    out,
    /export const openingBoardRequests = \[[\s\S]*?\n\] as const;/,
    '\n] as const;',
    `\n  ${varName},\n] as const;`,
    'AppendOpeningBoardRequests',
  );

  return out;
}

export function patchAreaBoardRulesTs(content, quest) {
  let out = content;
  const meta = AREA_METADATA[quest.areaId];
  const major = parseMajorVersion(quest.boardVersion);
  const boardConst = `${meta.constPrefix}_V${major}_VERSION`;
  const newRulesName = `${meta.rulesPrefix}V${major}`;
  const newBoardDefName = `necromance${meta.typePrefix}BoardDefinitionV${major}`;

  // 1. Add imports from NecromanceOpeningBoardRules.js
  const importAdditions = quest.areaId === 'COLLAPSED_ROAD'
    ? [`  ${boardConst},`]
    : [`  ${boardConst},`, `  ${newRulesName},`];
  out = replaceBlockTail(
    out,
    /import \{[\s\S]*?\n\} from '\.\/NecromanceOpeningBoardRules\.js';/,
    "\n} from './NecromanceOpeningBoardRules.js';",
    `\n${importAdditions.join('\n')}\n} from './NecromanceOpeningBoardRules.js';`,
    'AreaBoardImports',
  );

  // 2. Build AreaBoardDefinition constant using version-scoped contract builder and insert before getRegisteredAreaBoardDefinitions
  const defCode = quest.areaId === 'COLLAPSED_ROAD'
    ? `export const ${newBoardDefName}: AreaBoardDefinition = buildCollapsedRoadBoardDefinition(\n  ${boardConst},\n);`
    : `export const ${newBoardDefName}: AreaBoardDefinition = buildStandardAreaBoardDefinition(\n  ${newRulesName},\n  ${boardConst},\n);`;

  const registryFnAnchor = 'export function getRegisteredAreaBoardDefinitions(): readonly AreaBoardDefinition[] {';
  out = replaceExactOnce(
    out,
    registryFnAnchor,
    `${defCode}\n\n${registryFnAnchor}`,
    'InsertAreaBoardDefinition',
  );

  // 3. Register in getRegisteredAreaBoardDefinitions() and getAreaBoardContractSnapshot()
  out = replaceBlockTail(
    out,
    /export function getRegisteredAreaBoardDefinitions\(\): readonly AreaBoardDefinition\[\] \{[\s\S]*?\n  \]\);/,
    '\n  ]);',
    `\n    ${newBoardDefName},\n  ]);`,
    'RegisterAreaBoardDefinition',
  );
  out = replaceBlockTail(
    out,
    /registeredBoards: \[[\s\S]*?\n    \],/,
    '\n    ],',
    `\n      ${newBoardDefName},\n    ],`,
    'RegisterAreaBoardContractSnapshot',
  );

  return out;
}

export function patchGrowthRulesTs(content, quest) {
  if (quest.kind !== 'ELITE_HUNT') return content;
  const anchor = `const stage4EliteBattleRewards: Readonly<Record<string, Reward>> = {\n`;
  return replaceExactOnce(
    content,
    anchor,
    `${anchor}${formatGrowthRewardEntry(quest)}\n`,
    'stage4EliteBattleRewards',
  );
}

function patchChoicesBoardVersionTs(choicesContent, quest) {
  const meta = AREA_METADATA[quest.areaId];
  const major = parseMajorVersion(quest.boardVersion);
  const prevMajor = major - 1;
  const prevConst = `${meta.constPrefix}_V${prevMajor}_VERSION`;
  const nextConst = `${meta.constPrefix}_V${major}_VERSION`;
  if (!choicesContent.includes(prevConst)) {
    return choicesContent;
  }
  return choicesContent.replaceAll(prevConst, nextConst);
}

function runCommandChecked(command, args, label) {
  const started = performance.now();
  const res = spawnSync(command, args, { cwd: REPO_ROOT, encoding: 'utf8' });
  const elapsedMs = Math.round(performance.now() - started);
  return {
    label,
    command: `${command} ${args.join(' ')}`,
    ok: !res.error && res.status === 0,
    status: res.status,
    elapsedMs,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
    error: res.error ? res.error.message : null,
  };
}

function collectTestFiles(dir, suffix) {
  const abs = resolve(REPO_ROOT, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs)
    .filter(name => name.endsWith(suffix))
    .sort()
    .map(name => join(dir, name));
}

function collectFilesRecursive(relDir) {
  const absDir = resolve(REPO_ROOT, relDir);
  if (!existsSync(absDir)) return [];
  const results = [];
  const walk = (curRel) => {
    const curAbs = resolve(REPO_ROOT, curRel);
    for (const entry of readdirSync(curAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const childRel = `${curRel}/${entry.name}`;
      if (entry.isDirectory()) walk(childRel);
      else if (entry.isFile()) results.push(childRel);
    }
  };
  walk(relDir);
  return results;
}

function hashFileOptional(relPath) {
  const abs = resolve(REPO_ROOT, relPath);
  if (!existsSync(abs)) return null;
  return sha256Buffer(readFileSync(abs));
}

function backupFilesToDir(backupDir, relPaths) {
  mkdirSync(backupDir, { recursive: true });
  const hashes = {};
  for (const rel of relPaths) {
    const abs = resolve(REPO_ROOT, rel);
    const dest = join(backupDir, rel);
    if (!existsSync(abs)) {
      hashes[rel] = null;
    } else {
      const buf = readFileSync(abs);
      hashes[rel] = sha256Buffer(buf);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, buf);
    }
  }
  return hashes;
}

function assertMvpBaselineEvidenceExists() {
  const baseReplayPath = resolve(REPO_ROOT, MVP_BASELINE_DIR, 'replays.jsonl');
  const baseTrialsPath = resolve(REPO_ROOT, MVP_BASELINE_DIR, 'trials.jsonl');
  if (!existsSync(baseReplayPath) || !existsSync(baseTrialsPath)) {
    throw new Error(`MVP baseline evidence is missing under ${MVP_BASELINE_DIR}; cannot start integration without §6.3 baseline comparison files.`);
  }
  const replayBuf = readFileSync(baseReplayPath);
  const trialsText = readFileSync(baseTrialsPath, 'utf8').trim();
  if (replayBuf.length === 0 || trialsText.length === 0) {
    throw new Error(`MVP baseline evidence under ${MVP_BASELINE_DIR} is empty; cannot start integration.`);
  }
}

async function withIntegrationLock(meta, fn) {
  const lockPath = resolve(REPO_ROOT, INTEGRATION_LOCK_REL);
  mkdirSync(dirname(lockPath), { recursive: true });
  let fd;
  try {
    fd = openSync(lockPath, 'wx');
    writeFileSync(fd, formatJson({
      pid: process.pid,
      questId: meta.questId,
      mode: meta.mode,
      createdAt: new Date().toISOString(),
    }));
  } catch (error) {
    if (error.code === 'EEXIST') {
      const existing = readOptional(lockPath);
      throw new Error(
        `Another quest integration/revert operation is currently in progress (${INTEGRATION_LOCK_REL}): ${existing ? existing.trim() : 'locked'}.`,
      );
    }
    throw error;
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* ignore */ }
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(lockPath, { force: true });
  }
}

function verifyBackupFilesIntact(backupDir, hashes) {
  if (!hashes || typeof hashes !== 'object') return [];
  const entries = [];
  for (const [rel, expectedHash] of Object.entries(hashes)) {
    if (expectedHash === null) {
      entries.push({ rel, expectedHash: null, buffer: null });
    } else {
      const src = join(backupDir, rel);
      if (!existsSync(src)) {
        throw new Error(`Backup file missing for ${rel} at ${relative(REPO_ROOT, src)}`);
      }
      const buf = readFileSync(src);
      const actualBackupHash = sha256Buffer(buf);
      if (actualBackupHash !== expectedHash) {
        throw new Error(`Backup corruption detected for ${rel}: expected ${expectedHash}, got ${actualBackupHash}`);
      }
      entries.push({ rel, expectedHash, buffer: buf });
    }
  }
  return entries;
}

function isBackupPreserved(statePath, backupDir, state) {
  if (!existsSync(statePath)) return false;
  if (backupDir) {
    if (!existsSync(backupDir)) return false;
    try {
      verifyBackupFilesIntact(backupDir, state.beforeHashes);
      if (state.governanceBeforeHashes) {
        verifyBackupFilesIntact(backupDir, state.governanceBeforeHashes);
      }
      return true;
    } catch {
      return false;
    }
  }
  return Boolean(state.backups);
}

function restoreFilesAtomically(backupDir, combinedHashes) {
  // Phase 1: Verify ALL backup files are readable and match their recorded SHA-256 hashes BEFORE writing anything.
  const verifiedEntries = verifyBackupFilesIntact(backupDir, combinedHashes);

  // Phase 2: Stage ALL non-null files to sibling temp files BEFORE replacing any destination file.
  const staged = [];
  try {
    for (const entry of verifiedEntries) {
      const abs = resolve(REPO_ROOT, entry.rel);
      if (entry.buffer === null) {
        staged.push({ abs, tmp: null, deleteTarget: true });
      } else {
        mkdirSync(dirname(abs), { recursive: true });
        const tmp = `${abs}.${process.pid}.${Math.random().toString(16).slice(2)}.restore.tmp`;
        writeFileSync(tmp, entry.buffer);
        staged.push({ abs, tmp, deleteTarget: false });
      }
    }
  } catch (error) {
    for (const item of staged) {
      if (item.tmp) rmSync(item.tmp, { force: true });
    }
    throw error;
  }

  // Phase 3: Swap all staged temp files into place (and remove originally absent targets).
  try {
    for (const item of staged) {
      if (item.deleteTarget) {
        rmSync(item.abs, { force: true });
      } else {
        renameSync(item.tmp, item.abs);
      }
    }
  } finally {
    for (const item of staged) {
      if (item.tmp && existsSync(item.tmp)) rmSync(item.tmp, { force: true });
    }
  }
}

function verifyHashesMatch(expectedHashes, label) {
  const mismatches = [];
  for (const [rel, expectedHash] of Object.entries(expectedHashes)) {
    const actualHash = hashFileOptional(rel);
    if (actualHash !== expectedHash) {
      mismatches.push({ path: rel, expected: expectedHash, actual: actualHash });
    }
  }
  if (mismatches.length > 0) {
    const detail = mismatches.map(m => `${m.path} (expected ${m.expected?.slice(0, 12) ?? 'MISSING'}, got ${m.actual?.slice(0, 12) ?? 'MISSING'})`).join('; ');
    throw new Error(`${label} hash mismatch: ${detail}`);
  }
}

function findIntegrationStates() {
  const base = resolve(REPO_ROOT, AUTHORING_BASE_DIR);
  if (!existsSync(base)) return [];
  const states = [];
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const statePath = join(base, entry.name, 'integration-state.json');
    if (existsSync(statePath)) {
      try {
        const state = JSON.parse(readFileSync(statePath, 'utf8'));
        states.push({ questId: entry.name, statePath, state });
      } catch {
        states.push({ questId: entry.name, statePath, state: { status: 'CORRUPT', questId: entry.name } });
      }
    }
  }
  return states;
}

function normalizeBoardForComparison(board) {
  const tiles = [...board.tiles]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(t => ({
      id: t.id,
      label: t.label,
      role: t.role,
      siteId: t.siteId,
      row: t.row,
      x: t.x,
      next: [...t.next].sort(),
      unlockCondition: t.unlockCondition ?? null,
      grantsClue: t.grantsClue ?? null,
      grantsKey: t.grantsKey ?? null,
      requiredBattle: Boolean(t.requiredBattle),
      event: t.event ?? null,
    }));
  const encounters = board.encounters
    ? Object.fromEntries(
        Object.entries(board.encounters)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([id, enc]) => [id, {
            id: enc.id,
            label: enc.label ?? null,
            level: enc.level ?? null,
            speciesId: enc.speciesId ?? null,
            enemyTarget: enc.enemyTarget ?? null,
            rank: enc.rank,
            combat: enc.combat
              ? {
                  hpBps: enc.combat.hpBps,
                  attackBps: enc.combat.attackBps,
                  firstAttackWindup: enc.combat.firstAttackWindup ?? null,
                }
              : null,
          }]),
      )
    : null;
  return {
    areaId: board.areaId,
    boardVersion: board.boardVersion,
    label: board.label,
    depth: board.depth,
    entrySiteId: board.entrySiteId,
    requiresFact: board.requiresFact ?? null,
    requiredClues: board.requiredClues ?? 0,
    bossDefeatReturnsToExit: Boolean(board.bossDefeatReturnsToExit),
    tiles,
    encounters,
  };
}

export async function verifyQuestRuntimePlaythrough(quest, options = {}) {
  const engine = await loadEngine();
  const runtime = await loadRuntime();
  const mcp = await loadMcp();
  const { chain, legs } = buildRouteLegsFromChain(quest, engine.openingBoardRequests, engine);
  const seeds = options.seeds ?? [132, 133, 134, 135, 136, 137];
  let lastError = null;

  for (const seed of seeds) {
    try {
      // Build legs up to right before the target sortie (keep target leg's prior sorties, omit only the final sortie)
      const preLegs = legs.map((leg, idx) =>
        idx === legs.length - 1 ? { ...leg, rounds: Math.max(0, leg.rounds - 1), questGoal: `PRE_${quest.id}`, questStep: null } : leg,
      ).filter(leg => leg.rounds > 0);
      const run = new mcp.OpeningBalanceRun(
        buildArrivalForQuest(
          seed,
          quest,
          preLegs,
          engine,
          runtime,
          mcp,
          chain,
          { finishAllLegs: true },
        ),
        undefined,
        true,
      );
      if (quest.areaId !== 'COLLAPSED_ROAD') {
        if (run.save.rules.rulesetVersion !== engine.NECROMANCE_EQUIPMENT_STAGE2_VERSION) {
          run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: engine.NECROMANCE_EQUIPMENT_STAGE2_VERSION });
        }
        mcp.applyBudgetMaxEquipment(run, undefined);
      }

      // Ensure target area boardVersion has been visited once so the added quest is visible/AVAILABLE at base
      const targetMajor = parseMajorVersion(quest.boardVersion) ?? 1;
      const areaState = runtime.inspectOpeningRequestArea(run.save, quest.areaId);
      if (areaState.seenBoardMajor < targetMajor) {
        run.prepare();
        const info = enterLatestAreaBoard(run, quest.areaId, engine);
        const excluded = new Set(info.requestTileIds);
        if (quest.areaId === 'COLLAPSED_ROAD') {
          walkPathInArea(run, info.tilesMap, 'entry', 'refuge', excluded);
          run.send({ kind: 'RECOVER' });
          walkPathInArea(run, info.tilesMap, 'refuge', 'exit', excluded);
        } else {
          walkPathInArea(run, info.tilesMap, info.entryTileId, info.exitTileId, excluded);
        }
      }

      const beforeReqs = runtime.getNecromanceOpeningRequests(run.save);
      const qView = beforeReqs.find(r => r.id === quest.id);
      if (!qView || qView.status !== 'AVAILABLE') {
        throw new Error(`Runtime verify: ${quest.id} is not AVAILABLE at base (got ${qView?.status ?? 'MISSING'}).`);
      }

      // Accept request
      run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: quest.id });
      const acceptedView = runtime.getNecromanceOpeningRequests(run.save).find(r => r.id === quest.id);
      if (acceptedView?.status !== 'ACCEPTED') {
        throw new Error(`Runtime verify: ${quest.id} failed to transition to ACCEPTED.`);
      }

      // Verify explicit lower boardVersion is rejected while added request is active
      if (targetMajor > 1) {
        let rejectedLower = false;
        try {
          if (quest.areaId === 'COLLAPSED_ROAD') {
            run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: 'NB-AREA-BOARD-1.0.0' });
          } else {
            run.send({ kind: 'OPENING_ENTER_AREA', areaId: quest.areaId, boardVersion: 'NB-AREA-BOARD-1.0.0' });
          }
        } catch (err) {
          if (String(err?.message ?? err).includes('OPENING_REQUEST_BOARD_VERSION_REQUIRED')) {
            rejectedLower = true;
          } else {
            throw err;
          }
        }
        if (!rejectedLower) {
          throw new Error(`Runtime verify: entering V1 while accepted ${quest.id} (${quest.boardVersion}) should have been rejected.`);
        }
      }

      // Enter board with OMITTED boardVersion -> must automatically resolve to quest.boardVersion
      run.prepare();
      if (quest.areaId === 'COLLAPSED_ROAD') {
        run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
      } else {
        run.send({ kind: 'OPENING_ENTER_AREA', areaId: quest.areaId });
      }
      const enteredBoard = runtime.getNecromanceOpeningBoard(run.save);
      if (enteredBoard?.boardVersion !== quest.boardVersion) {
        throw new Error(`Runtime verify: omitted boardVersion resolved to ${enteredBoard?.boardVersion}, expected ${quest.boardVersion}.`);
      }

      // Walk to entryFrom and step onto request tile(s)
      const info = getLatestRegisteredBoardInfo(quest.areaId, engine);
      const allowedReqTiles = new Set([quest.tileId, ...(quest.treasureTileId ? [quest.treasureTileId] : [])]);
      const excluded = new Set([...info.requestTileIds].filter(id => !allowedReqTiles.has(id)));
      if (quest.areaId === 'COLLAPSED_ROAD') {
        walkPathInArea(run, info.tilesMap, 'entry', 'refuge', excluded);
        run.send({ kind: 'RECOVER' });
        if (quest.entryFrom !== 'refuge') {
          if (!walkPathInArea(run, info.tilesMap, 'refuge', quest.entryFrom, excluded)) {
            throw new Error(`Runtime verify: cannot reach ${quest.entryFrom} from refuge.`);
          }
        }
      } else if (!walkPathInArea(run, info.tilesMap, info.entryTileId, quest.entryFrom, excluded)) {
        throw new Error(`Runtime verify: cannot reach ${quest.entryFrom} in ${quest.areaId}.`);
      }

      const boardAtEntry = runtime.getNecromanceOpeningBoard(run.save);
      if (!boardAtEntry?.next?.includes(quest.tileId)) {
        throw new Error(`Runtime verify: tile ${quest.entryFrom}.next missing request tile ${quest.tileId}.`);
      }

      if (quest.kind === 'SIDEPATH') {
        run.step(quest.tileId, quest.treasureTileId);
        if (!walkPathInArea(run, info.tilesMap, quest.treasureTileId, info.exitTileId, excluded)) {
          throw new Error(`Runtime verify: cannot reach exit from ${quest.treasureTileId}.`);
        }
      } else {
        run.medicine();
        run.step(quest.tileId);
        if (!run.save.combat || run.save.combat.phase === 'SETTLED') {
          throw new Error(`Runtime verify: stepping onto ${quest.tileId} did not start combat.`);
        }
        // Replay battle via live commands on run (using reactive policy)
        const decide = mcp.openingBalancePolicy('reactive', undefined);
        let guardActions = 0;
        while (run.save.combat && run.save.combat.phase !== 'SETTLED') {
          if (++guardActions > 400) throw new Error('Runtime verify: combat exceeded 400 turns');
          if (run.save.combat.phase === 'AUTO_PENDING') {
            run.send({ kind: 'ADVANCE' });
          } else {
            run.send(decide(run.save));
          }
        }
        if (run.save.combat?.outcome !== 'VICTORY') {
          lastError = new Error(`Seed ${seed} live combat outcome=${run.save.combat?.outcome}`);
          continue;
        }
        const opp = run.save.ownership.opportunities.find(o => o.choice === null);
        if (opp) run.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
        if (!walkPathInArea(run, info.tilesMap, quest.tileId, info.exitTileId, excluded)) {
          throw new Error(`Runtime verify: cannot reach exit from ${quest.tileId}.`);
        }
      }

      const finalView = runtime.getNecromanceOpeningRequests(run.save).find(r => r.id === quest.id);
      if (finalView?.status !== 'COMPLETED') {
        throw new Error(`Runtime verify: ${quest.id} expected COMPLETED, got ${finalView?.status}.`);
      }
      const replayed = runtime.decodeNecromanceSave(runtime.encodeNecromanceSave(run.save));
      if (replayed.revision !== run.save.revision) {
        throw new Error('Runtime verify: save replay revision mismatch.');
      }
      return {
        seed,
        accepted: true,
        omittedBoardVersionResolved: enteredBoard.boardVersion,
        lowerVersionRejected: targetMajor > 1,
        completed: true,
        replayOk: true,
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error(`Runtime playthrough verification failed for ${quest.id}.`);
}

export function patchRegionsIndexTs(source, { regionDir, questFileName, importVarName }) {
  const importPath = `./${regionDir}/quests/${questFileName}`;
  if (source.includes(importPath) || source.includes(`import ${importVarName} `)) {
    throw new Error(`regions/index.ts already references ${importPath} or ${importVarName}.`);
  }

  const importLine = `import ${importVarName} from '${importPath}' with { type: 'json' };`;
  const lines = source.split('\n');
  let lastRegionImportIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('import ') && lines[i].includes(`'./${regionDir}/`)) {
      lastRegionImportIdx = i;
    }
  }
  if (lastRegionImportIdx < 0) {
    throw new Error(`Could not locate imports for region directory "${regionDir}" in regions/index.ts.`);
  }
  lines.splice(lastRegionImportIdx + 1, 0, importLine);
  let patched = lines.join('\n');

  // Insert importVarName into the 3rd array argument of buildRegisteredRegionEntry for this region
  const regionJsonImportRe = new RegExp(`import\\s+(\\w+)\\s+from\\s+'\\./${regionDir.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}/region\\.json'`);
  const regionVarMatch = regionJsonImportRe.exec(patched);
  if (!regionVarMatch) {
    throw new Error(`Could not locate region.json import variable for "${regionDir}" in regions/index.ts.`);
  }
  const regionVar = regionVarMatch[1];
  const entryCallRe = new RegExp(
    `(buildRegisteredRegionEntry\\(\\s*${regionVar}\\s*,\\s*\\[[\\s\\S]*?\\]\\s*,\\s*\\[)([\\s\\S]*?)(\\]\\s*,?\\s*\\))`,
  );
  const match = entryCallRe.exec(patched);
  if (!match) {
    throw new Error(`Could not locate buildRegisteredRegionEntry(${regionVar}, [...], [...]) in regions/index.ts.`);
  }
  const existingList = match[2].trim();
  const replacementInner = existingList.length === 0
    ? importVarName
    : `${existingList.replace(/,\s*$/, '')}, ${importVarName}`;
  patched = patched.slice(0, match.index) + match[1] + replacementInner + match[3] + patched.slice(match.index + match[0].length);
  return patched;
}

export function patchProvenanceRegistryJson(source, questRelPath) {
  const parsed = JSON.parse(source);
  const findSourcesArray = (node) => {
    if (Array.isArray(node)) {
      if (node.includes(REGIONS_INDEX_PATH)) return node;
      for (const item of node) {
        const found = findSourcesArray(item);
        if (found) return found;
      }
      return null;
    }
    if (node && typeof node === 'object') {
      for (const val of Object.values(node)) {
        const found = findSourcesArray(val);
        if (found) return found;
      }
    }
    return null;
  };
  const targetArr = findSourcesArray(parsed);
  if (!targetArr) {
    throw new Error(`Could not locate authoritative source list containing ${REGIONS_INDEX_PATH} in ${PROVENANCE_REGISTRY_PATH}.`);
  }
  if (!targetArr.includes(questRelPath)) {
    targetArr.push(questRelPath);
    targetArr.sort();
  }
  return formatJson(parsed);
}


// A definition quest is only live in game when its ID is registered in the
// version-pinned quest ID set for the target (latest) execution version and
// therefore appears in that version's regions snapshot. Registering the
// definition alone (--integrate) does not enable it; surface that explicitly
// so integrated:true is never mistaken for "playable".
export function definitionQuestActivation(quest, engine) {
  const targetVersion = engine?.NECROMANCE_LATEST_EXECUTION_VERSION ?? null;
  if (!targetVersion || typeof engine?.isDefinitionQuestEnabledForVersion !== 'function') {
    return { targetVersion, enabledInLatestVersion: false, inLatestSnapshot: false, activation: 'PENDING_VERSION_SET' };
  }
  const enabledInLatestVersion = engine.isDefinitionQuestEnabledForVersion(quest.id, targetVersion);
  let inLatestSnapshot = false;
  if (typeof engine.getRegisteredDefinitionRegionsSnapshot === 'function'
    && typeof engine.enabledDefinitionAreaIdsForVersion === 'function'
    && typeof engine.enabledDefinitionQuestIdsForVersion === 'function') {
    const snapshot = engine.getRegisteredDefinitionRegionsSnapshot(
      engine.enabledDefinitionAreaIdsForVersion(targetVersion),
      engine.enabledDefinitionQuestIdsForVersion(targetVersion),
    );
    inLatestSnapshot = Object.values(snapshot).some(entry =>
      (entry.quests ?? []).some(q => q.id === quest.id));
  }
  return {
    targetVersion,
    enabledInLatestVersion,
    inLatestSnapshot,
    activation: enabledInLatestVersion && inLatestSnapshot ? 'ENABLED' : 'PENDING_VERSION_SET',
  };
}

async function verifyIntegratedModuleMatchesCandidate(quest, validation) {
  if (validation?.isDefinitionArea) {
    const expectedNorm = normalizeBoardForComparison(validation.candidateBoardInfo.board);
    const verifyDefScript = `
      import * as loadedEngine from './packages/cardinal-engine/dist/index.js';
      const payload = JSON.parse(process.argv[1]);
      const { quest, expectedNorm, boardProfile } = payload;

      const reg = loadedEngine.getRegisteredQuest(quest.id);
      if (!reg) throw new Error('Missing from registered region quests: ' + quest.id);

      const eq = (a, b, label) => {
        if (JSON.stringify(a) !== JSON.stringify(b)) {
          throw new Error('Definition quest field mismatch (' + label + '): expected=' + JSON.stringify(a) + ' actual=' + JSON.stringify(b));
        }
      };
      eq(quest.areaId, reg.quest.areaId, 'areaId');
      eq(quest.areaBoardVersion, reg.quest.areaBoardVersion, 'areaBoardVersion');
      eq(quest.kind, reg.quest.kind, 'kind');
      eq(quest.title, reg.quest.title, 'title');
      eq(quest.entryFrom, reg.quest.entryFrom, 'entryFrom');
      eq(quest.tileId, reg.quest.tileId, 'tileId');
      eq(quest.rewardXp ?? 0, reg.quest.rewardXp ?? 0, 'rewardXp');

      const areaResolved = loadedEngine.getRegisteredRegionArea(quest.areaId);
      if (!areaResolved) throw new Error('Missing area in region registry: ' + quest.areaId);
      if (areaResolved.area.tiles.some(t => t.id === quest.tileId)) {
        throw new Error('Base area tiles were mutated with quest tile: ' + quest.tileId);
      }

      const baseBoard = loadedEngine.toAreaBoardDefinition(areaResolved.region, areaResolved.area);
      const overlaidBoard = loadedEngine.overlayQuestTilesOnAreaBoard(areaResolved.region, areaResolved.area, [reg.quest]);
      const report = loadedEngine.validateNecromanceAreaBoard(
        overlaidBoard,
        boardProfile,
        loadedEngine.NECROMANCE_LATEST_EXECUTION_VERSION,
      );
      if (!report.valid) {
        throw new Error('Overlaid definition board failed validation: ' + JSON.stringify(report.diagnostics));
      }

      const norm = (board) => ({
        areaId: board.areaId,
        boardVersion: board.boardVersion,
        label: board.label,
        depth: board.depth,
        entrySiteId: board.entrySiteId,
        requiresFact: board.requiresFact ?? null,
        requiredClues: board.requiredClues ?? 0,
        bossDefeatReturnsToExit: Boolean(board.bossDefeatReturnsToExit),
        tiles: [...board.tiles].sort((a, b) => a.id.localeCompare(b.id)).map(t => ({
          id: t.id, label: t.label, role: t.role, siteId: t.siteId, row: t.row, x: t.x,
          next: [...t.next].sort(), unlockCondition: t.unlockCondition ?? null,
          grantsClue: t.grantsClue ?? null, grantsKey: t.grantsKey ?? null,
          requiredBattle: Boolean(t.requiredBattle), event: t.event ?? null,
        })),
        encounters: board.encounters ? Object.fromEntries(
          Object.entries(board.encounters).sort(([a], [b]) => a.localeCompare(b)).map(([id, enc]) => [id, {
            id: enc.id, label: enc.label ?? null, level: enc.level ?? null,
            speciesId: enc.speciesId ?? null, enemyTarget: enc.enemyTarget ?? null, rank: enc.rank,
            combat: enc.combat ? { hpBps: enc.combat.hpBps, attackBps: enc.combat.attackBps, firstAttackWindup: enc.combat.firstAttackWindup ?? null } : null,
          }]),
        ) : null,
      });
      const actualNorm = norm(overlaidBoard);
      if (JSON.stringify(actualNorm) !== JSON.stringify(expectedNorm)) {
        throw new Error('Overlaid definition board differs from candidate: expected=' + JSON.stringify(expectedNorm) + ' actual=' + JSON.stringify(actualNorm));
      }
      const targetVersion = loadedEngine.NECROMANCE_LATEST_EXECUTION_VERSION;
      const enabledInLatestVersion = typeof loadedEngine.isDefinitionQuestEnabledForVersion === 'function'
        ? loadedEngine.isDefinitionQuestEnabledForVersion(quest.id, targetVersion)
        : false;
      const versionedQuest = typeof loadedEngine.getRegisteredQuest === 'function'
        ? loadedEngine.getRegisteredQuest(quest.id, targetVersion)
        : undefined;
      let inLatestSnapshot = false;
      if (typeof loadedEngine.getRegisteredDefinitionRegionsSnapshot === 'function') {
        const snapshot = loadedEngine.getRegisteredDefinitionRegionsSnapshot(
          loadedEngine.enabledDefinitionAreaIdsForVersion(targetVersion),
          loadedEngine.enabledDefinitionQuestIdsForVersion(targetVersion),
        );
        inLatestSnapshot = Object.values(snapshot).some(entry =>
          (entry.quests ?? []).some(q => q.id === quest.id));
      }
      console.log(JSON.stringify({
        verified: true,
        areaId: quest.areaId,
        boardVersion: quest.areaBoardVersion,
        tileCount: overlaidBoard.tiles.length,
        activation: {
          targetVersion,
          enabledInLatestVersion,
          resolvedForTargetVersion: Boolean(versionedQuest),
          inLatestSnapshot,
          activation: enabledInLatestVersion && inLatestSnapshot ? 'ENABLED' : 'PENDING_VERSION_SET',
        },
      }));
    `;
    const res = spawnSync(process.execPath, [
      '--input-type=module',
      '-e',
      verifyDefScript,
      JSON.stringify({ quest, expectedNorm, boardProfile: validation.boardProfile }),
    ], { cwd: REPO_ROOT, encoding: 'utf8' });
    if (res.error || res.status !== 0) {
      throw new Error(`Integrated definition-quest verification failed: ${(res.stderr || res.stdout || res.error?.message || '').trim()}`);
    }
    return JSON.parse(res.stdout.trim());
  }

  const expectedNorm = normalizeBoardForComparison(validation.candidateBoardInfo.board);
  const meta = AREA_METADATA[quest.areaId];
  const major = parseMajorVersion(quest.boardVersion);
  const rulesConstName = quest.areaId === 'COLLAPSED_ROAD' ? null : `${meta.rulesPrefix}V${major}`;
  const expectedBattleReward = quest.kind === 'ELITE_HUNT'
    ? (quest.battleReward ?? defaultBattleRewardForArea(quest.areaId))
    : null;

  const verifyScript = `
    import * as loadedEngine from './packages/cardinal-engine/dist/index.js';
    import { verifyQuestRuntimePlaythrough } from './scripts/create-necromance-quest.mjs';
    const payload = JSON.parse(process.argv[1]);
    const { quest, expectedNorm, rulesConstName, expectedBattleReward } = payload;

    const req = loadedEngine.openingBoardRequests.find(r => r.id === quest.id);
    if (!req) throw new Error('Missing from openingBoardRequests: ' + quest.id);

    // Verify request metadata, text, and rewards
    const eq = (a, b, label) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        throw new Error('Request field mismatch (' + label + '): expected=' + JSON.stringify(a) + ' actual=' + JSON.stringify(b));
      }
    };
    eq(quest.areaId, req.areaId, 'areaId');
    eq(quest.boardVersion, req.boardVersion, 'boardVersion');
    eq(quest.kind, req.kind, 'kind');
    eq(quest.title, req.title, 'title');
    eq(quest.brief, req.brief, 'brief');
    eq(quest.objectiveText, req.objectiveText, 'objectiveText');
    eq(quest.completionText, req.completionText, 'completionText');
    eq(quest.recommendedLevel, req.recommendedLevel, 'recommendedLevel');
    eq(quest.entryFrom, req.entryFrom, 'entryFrom');
    eq(quest.tileId, req.tileId, 'tileId');
    eq(quest.rewardXp ?? null, req.rewardXp ?? null, 'rewardXp');
    if (quest.kind === 'SIDEPATH') {
      eq(quest.treasureTileId, req.treasureTileId, 'treasureTileId');
      eq(quest.supply, req.supply, 'supply');
      eq(quest.sidePathEvent, req.sidePathEvent, 'sidePathEvent');
      eq(quest.treasureEvent, req.treasureEvent, 'treasureEvent');
    } else if (quest.kind === 'ELITE_HUNT') {
      eq(quest.encounter.id, req.encounter.id, 'encounter.id');
      eq(quest.encounter.label, req.encounter.label, 'encounter.label');
      eq(quest.encounter.level, req.encounter.level, 'encounter.level');
      eq(quest.encounter.speciesId, req.encounter.speciesId, 'encounter.speciesId');
      eq(quest.encounter.rank, req.encounter.rank, 'encounter.rank');
      eq(quest.encounter.once === true, req.encounter.once, 'encounter.once');
      eq(quest.encounter.hazard ?? 'NONE', req.encounter.hazard, 'encounter.hazard');
      eq(quest.combat.hpBps, req.combat.hpBps, 'combat.hpBps');
      eq(quest.combat.attackBps, req.combat.attackBps, 'combat.attackBps');
      eq(quest.combat.firstAttackWindup !== false, req.combat.firstAttackWindup, 'combat.firstAttackWindup');
      if (quest.supply) eq(quest.supply, req.supply, 'supply');
      const actualFirst = loadedEngine.resolveOpeningGrowthReward(quest.encounter.id, false);
      const actualRepeat = loadedEngine.resolveOpeningGrowthReward(quest.encounter.id, true);
      eq(expectedBattleReward.first, actualFirst, 'growthReward.first');
      eq(expectedBattleReward.repeat, actualRepeat, 'growthReward.repeat');
    }

    const registeredBoards = loadedEngine.getRegisteredAreaBoardDefinitions();
    const actualBoard = registeredBoards.find(b => b.areaId === quest.areaId && b.boardVersion === quest.boardVersion);
    if (!actualBoard) throw new Error('Missing from getRegisteredAreaBoardDefinitions(): ' + quest.areaId + ' ' + quest.boardVersion);

    const snapshotBoards = loadedEngine.getAreaBoardContractSnapshot().registeredBoards;
    if (!snapshotBoards.some(b => b.areaId === quest.areaId && b.boardVersion === quest.boardVersion)) {
      throw new Error('Missing from getAreaBoardContractSnapshot(): ' + quest.areaId + ' ' + quest.boardVersion);
    }

    // Ensure historical boards for the same area were NOT contaminated with the new quest tile
    for (const hist of registeredBoards) {
      if (hist.areaId === quest.areaId && hist.boardVersion !== quest.boardVersion) {
        if (hist.tiles.some(t => t.id === quest.tileId)) {
          throw new Error('Historical board ' + hist.areaId + ' ' + hist.boardVersion + ' was contaminated with ' + quest.tileId);
        }
      }
    }

    const norm = (board) => ({
      areaId: board.areaId,
      boardVersion: board.boardVersion,
      label: board.label,
      depth: board.depth,
      entrySiteId: board.entrySiteId,
      requiresFact: board.requiresFact ?? null,
      requiredClues: board.requiredClues ?? 0,
      bossDefeatReturnsToExit: Boolean(board.bossDefeatReturnsToExit),
      tiles: [...board.tiles].sort((a, b) => a.id.localeCompare(b.id)).map(t => ({
        id: t.id, label: t.label, role: t.role, siteId: t.siteId, row: t.row, x: t.x,
        next: [...t.next].sort(), unlockCondition: t.unlockCondition ?? null,
        grantsClue: t.grantsClue ?? null, grantsKey: t.grantsKey ?? null,
        requiredBattle: Boolean(t.requiredBattle), event: t.event ?? null,
      })),
      encounters: board.encounters ? Object.fromEntries(
        Object.entries(board.encounters).sort(([a], [b]) => a.localeCompare(b)).map(([id, enc]) => [id, {
          id: enc.id, label: enc.label ?? null, level: enc.level ?? null,
          speciesId: enc.speciesId ?? null, enemyTarget: enc.enemyTarget ?? null, rank: enc.rank,
          combat: enc.combat ? { hpBps: enc.combat.hpBps, attackBps: enc.combat.attackBps, firstAttackWindup: enc.combat.firstAttackWindup ?? null } : null,
        }]),
      ) : null,
    });
    const actualNorm = norm(actualBoard);
    if (JSON.stringify(actualNorm) !== JSON.stringify(expectedNorm)) {
      throw new Error('Integrated AreaBoardDefinition differs from validated candidate board: expected=' + JSON.stringify(expectedNorm) + ' actual=' + JSON.stringify(actualNorm));
    }

    if (quest.areaId === 'COLLAPSED_ROAD') {
      if (!Object.hasOwn(loadedEngine.openingBoardTiles, quest.tileId)) throw new Error('openingBoardTiles missing ' + quest.tileId);
      if (quest.kind === 'SIDEPATH' && !Object.hasOwn(loadedEngine.openingBoardTiles, quest.treasureTileId)) throw new Error('openingBoardTiles missing ' + quest.treasureTileId);
    } else {
      const rulesObj = loadedEngine[rulesConstName];
      if (!rulesObj) throw new Error('Missing exported rules object ' + rulesConstName);
      if (!rulesObj.tiles || !Object.hasOwn(rulesObj.tiles, quest.tileId)) throw new Error(rulesConstName + '.tiles missing ' + quest.tileId);
      if (quest.kind === 'SIDEPATH' && !Object.hasOwn(rulesObj.tiles, quest.treasureTileId)) throw new Error(rulesConstName + '.tiles missing ' + quest.treasureTileId);
      const entryTile = rulesObj.tiles[quest.entryFrom];
      if (!entryTile || !Array.isArray(entryTile.next) || !entryTile.next.includes(quest.tileId)) {
        throw new Error(rulesConstName + '.tiles.' + quest.entryFrom + '.next missing edge to ' + quest.tileId);
      }
      if (!rulesObj.events || !Object.hasOwn(rulesObj.events, quest.tileId)) throw new Error(rulesConstName + '.events missing ' + quest.tileId);
    }

    // Runtime end-to-end accept -> step -> complete -> save replay verification
    const runtimeCheck = await verifyQuestRuntimePlaythrough(quest);
    console.log(JSON.stringify({ verified: true, areaId: quest.areaId, boardVersion: quest.boardVersion, tileCount: actualBoard.tiles.length, runtimeCheck }));
  `;

  const res = spawnSync(process.execPath, [
    '--input-type=module',
    '-e',
    verifyScript,
    JSON.stringify({ quest, expectedNorm, rulesConstName, expectedBattleReward }),
  ], { cwd: REPO_ROOT, encoding: 'utf8' });

  if (res.error || res.status !== 0) {
    throw new Error(`Integrated module verification failed: ${(res.stderr || res.stdout || res.error?.message || '').trim()}`);
  }
  return JSON.parse(res.stdout.trim());
}

function executeFullRestore(statePath, state, options = {}) {
  const backupDir = state.backupDir ? resolve(REPO_ROOT, state.backupDir) : null;
  const steps = [];
  try {
    // 1. Guard against overwriting subsequent integrations or manual edits
    if (!options.force) {
      if (state.status === 'INTEGRATED' && state.afterHashes) {
        verifyHashesMatch(state.afterHashes, 'Pre-revert drift check (subsequent integration or manual edit detected)');
      } else if (state.status === 'IN_PROGRESS' || state.status === 'REVERT_FAILED') {
        for (const rel of state.targetPaths ?? Object.keys(state.beforeHashes ?? {})) {
          const cur = hashFileOptional(rel);
          const before = state.beforeHashes?.[rel];
          const planned = state.plannedAfterHashes?.[rel];
          if (cur !== before && cur !== planned) {
            throw new Error(`Pre-revert drift check: ${rel} matches neither pre-integration nor planned-integration hash (manual edit detected). Use --force to override.`);
          }
        }
      }
    }

    // 2. Verify ALL backups first, stage ALL temp files, then swap atomically (zero partial restore on missing/corrupt backup)
    if (backupDir && existsSync(backupDir)) {
      const combinedHashes = {
        ...(state.beforeHashes ?? {}),
        ...(state.governanceBeforeHashes ?? {}),
      };
      restoreFilesAtomically(backupDir, combinedHashes);
    } else if (state.backups) {
      const staged = [];
      try {
        for (const [relPath, original] of Object.entries(state.backups)) {
          const abs = resolve(REPO_ROOT, relPath);
          if (original === null) {
            staged.push({ abs, tmp: null, deleteTarget: true });
          } else {
            mkdirSync(dirname(abs), { recursive: true });
            const tmp = `${abs}.${process.pid}.${Math.random().toString(16).slice(2)}.restore.tmp`;
            writeFileSync(tmp, original);
            staged.push({ abs, tmp, deleteTarget: false });
          }
        }
        for (const item of staged) {
          if (item.deleteTarget) rmSync(item.abs, { force: true });
          else renameSync(item.tmp, item.abs);
        }
      } finally {
        for (const item of staged) {
          if (item.tmp && existsSync(item.tmp)) rmSync(item.tmp, { force: true });
        }
      }
    } else {
      throw new Error(`Backup data missing for ${state.questId}.`);
    }

    // 3. Verify restored definition files match beforeHashes byte-for-byte
    if (state.beforeHashes) {
      verifyHashesMatch(state.beforeHashes, 'Post-restore definition check');
    }
    steps.push({ label: 'restore-and-hash-verify', ok: true, elapsedMs: 0 });

    // 4. Re-sync provenance, rebuild all packages, and run provenance --check
    const provWrite = runCommandChecked(process.execPath, ['scripts/sync-necromance-provenance.mjs', '--write'], 'provenance-write');
    steps.push(provWrite);
    if (!provWrite.ok) throw new Error(`Revert failed at provenance-write: ${provWrite.stderr || provWrite.stdout}`);

    const build = runCommandChecked('npm', ['run', 'build'], 'build');
    steps.push(build);
    if (!build.ok) throw new Error(`Revert failed at build: ${build.stderr || build.stdout}`);

    const provCheck = runCommandChecked(process.execPath, ['scripts/sync-necromance-provenance.mjs', '--check'], 'provenance-check');
    steps.push(provCheck);
    if (!provCheck.ok) throw new Error(`Revert failed at provenance-check: ${provCheck.stderr || provCheck.stdout}`);

    // 5. Final hash confirmation before deleting backup state
    if (state.beforeHashes) {
      verifyHashesMatch(state.beforeHashes, 'Final post-build restore check');
    }
    steps.push({ label: 'final-hash-verify', ok: true, elapsedMs: 0 });

    // 6. Delete backupDir FIRST and verify it is gone BEFORE deleting integration-state.json
    if (backupDir) {
      rmSync(backupDir, { recursive: true, force: true });
      if (existsSync(backupDir)) {
        throw new Error(`Failed to remove backup directory ${relative(REPO_ROOT, backupDir)}.`);
      }
    }
    rmSync(statePath, { force: true });

    return {
      ok: true,
      backupPreserved: false,
      restoredFiles: Object.keys(state.beforeHashes ?? state.backups ?? {}),
      steps,
    };
  } catch (error) {
    // Keep backup and integration-state.json intact on any failure, then verify actual preservation
    try {
      const updated = {
        ...state,
        status: 'REVERT_FAILED',
        lastError: error.message,
        updatedAt: new Date().toISOString(),
      };
      writeAtomic(statePath, formatJson(updated));
    } catch {
      // Preserve original state file if write fails
    }
    const preserved = isBackupPreserved(statePath, backupDir, state);
    return {
      ok: false,
      backupPreserved: preserved,
      error: error.message,
      restoredFiles: [],
      steps,
    };
  }
}

export async function revertIntegration(questId, options = {}) {
  return withIntegrationLock({ questId, mode: 'revert' }, async () => {
    const authoringDir = resolve(REPO_ROOT, AUTHORING_BASE_DIR, questId);
    const statePath = join(authoringDir, 'integration-state.json');
    if (!existsSync(statePath)) {
      throw new Error(`No integration backup state found at ${relative(REPO_ROOT, statePath)}.`);
    }
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    const res = executeFullRestore(statePath, state, { force: Boolean(options.force) });
    return {
      reverted: res.ok,
      questId,
      ...(res.ok ? {} : { error: res.error, backupPreserved: res.backupPreserved, statePath: relative(REPO_ROOT, statePath) }),
      restoredFiles: res.restoredFiles,
      steps: res.steps.map(s => ({ label: s.label, ok: s.ok, elapsedMs: s.elapsedMs })),
    };
  });
}

async function runIntegrateQuestInner(idOrPath, options = {}) {
  const engine = options.engine ?? await loadEngine();
  const { quest, authoringDir } = resolveQuestInputSource(idOrPath, engine);
  const statePath = join(authoringDir, 'integration-state.json');
  const currentInputHash = sha256Text(formatJson(quest));

  // Detect any leftover IN_PROGRESS / REVERT_FAILED states across all quests before mutating anything
  const allStates = findIntegrationStates();
  const incompleteOther = allStates.find(s => s.questId !== quest.id && s.state.status !== 'INTEGRATED');
  if (incompleteOther) {
    throw new Error(
      `Incomplete integration state found for ${incompleteOther.questId} (status=${incompleteOther.state.status}) at ${relative(REPO_ROOT, incompleteOther.statePath)}. ` +
      `Run --revert ${incompleteOther.questId} or --integrate ${incompleteOther.questId} --resume first.`,
    );
  }

  const existingSelfState = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : null;
  const isResuming = Boolean(options.resume && existingSelfState && existingSelfState.status !== 'INTEGRATED');
  if (existingSelfState && !isResuming) {
    if (existingSelfState.status === 'INTEGRATED') {
      throw new Error(`Quest ${quest.id} already has an active integration state (${relative(REPO_ROOT, statePath)}). Run --revert ${quest.id} before re-integrating.`);
    }
    throw new Error(
      `Interrupted integration state found for ${quest.id} (status=${existingSelfState.status}) at ${relative(REPO_ROOT, statePath)}. ` +
      `Run --integrate ${quest.id} --resume to continue safely, or --revert ${quest.id} to roll back.`,
    );
  }

  // Verify §6.3 MVP baseline evidence exists BEFORE touching any source files
  if (!options.skipAudit && !options.dryRun) {
    assertMvpBaselineEvidenceExists();
  }

  let validation;
  let targetPaths;
  let nextContents;
  let state;
  const backupDir = join(authoringDir, '.integration-backup');

  const isDefArea = isDefinitionAreaId(quest.areaId, engine);

  if (isResuming) {
    state = existingSelfState;
    targetPaths = state.targetPaths;

    // 1. Pin initial quest input JSON hash: reject resume if quest JSON changed
    if (!state.inputHash) {
      throw new Error(`Cannot resume ${quest.id}: integration-state.json is missing recorded inputHash. Run --revert ${quest.id} instead.`);
    }
    if (currentInputHash !== state.inputHash) {
      throw new Error(
        `Cannot resume ${quest.id}: quest input JSON hash (${currentInputHash.slice(0, 12)}) differs from initial integration input (${state.inputHash.slice(0, 12)}). ` +
        `Run --revert ${quest.id} before integrating a modified quest.`,
      );
    }

    // 2. Verify backup integrity & verify every target file matches either beforeHash or plannedAfterHash
    verifyBackupFilesIntact(backupDir, state.beforeHashes);
    for (const rel of targetPaths) {
      const cur = hashFileOptional(rel);
      if (cur !== state.beforeHashes[rel] && cur !== state.plannedAfterHashes[rel]) {
        throw new Error(`Cannot resume ${quest.id}: ${rel} has unexpected edits. Run --revert ${quest.id} --force or inspect manually.`);
      }
    }

    // 3. Re-validate and regenerate plan from verified pre-integration backups
    const alreadyInDist = isDefArea
      ? Boolean(typeof engine.getRegisteredQuest === 'function' && engine.getRegisteredQuest(quest.id))
      : engine.openingBoardRequests.some(r => r.id === quest.id);
    validation = await validateQuestInput(quest, {
      engine,
      allowExistingId: alreadyInDist,
      allowSameBoardVersion: alreadyInDist,
    });
    if (!validation.valid) {
      throw new Error(`Cannot resume ${quest.id}: quest validation failed (${formatDiagnostics(validation.diagnostics, false)}).`);
    }
    if (isDefArea) {
      const areaMeta = validation.areaMeta;
      const questRelPath = targetPaths.find(p => p.endsWith('.json') && p !== PROVENANCE_REGISTRY_PATH);
      const questFileName = questRelPath.split('/').pop();
      const importVarName = deriveQuestImportVarName(questFileName, areaMeta.regionDir);
      const origRegionsIndex = readFileSync(join(backupDir, REGIONS_INDEX_PATH), 'utf8');
      const origProvenance = readFileSync(join(backupDir, PROVENANCE_REGISTRY_PATH), 'utf8');
      nextContents = {
        [questRelPath]: formatJson(serializeDefinitionQuestJson(quest)),
        [REGIONS_INDEX_PATH]: patchRegionsIndexTs(origRegionsIndex, {
          regionDir: areaMeta.regionDir,
          questFileName,
          importVarName,
        }),
        [PROVENANCE_REGISTRY_PATH]: patchProvenanceRegistryJson(origProvenance, questRelPath),
      };
    } else {
      const origBoardRules = readFileSync(join(backupDir, BOARD_RULES_PATH), 'utf8');
      const origAreaBoardRules = readFileSync(join(backupDir, AREA_BOARD_RULES_PATH), 'utf8');
      nextContents = {
        [BOARD_RULES_PATH]: patchBoardRulesTs(origBoardRules, quest, validation, engine),
        [AREA_BOARD_RULES_PATH]: patchAreaBoardRulesTs(origAreaBoardRules, quest),
      };
      if (targetPaths.includes(GROWTH_RULES_PATH)) {
        nextContents[GROWTH_RULES_PATH] = patchGrowthRulesTs(readFileSync(join(backupDir, GROWTH_RULES_PATH), 'utf8'), quest);
      }
      if (targetPaths.includes(CHOICES_PATH)) {
        nextContents[CHOICES_PATH] = patchChoicesBoardVersionTs(readFileSync(join(backupDir, CHOICES_PATH), 'utf8'), quest);
      }
    }

    // 4. Pin regenerated plan against initial plannedAfterHashes (exact key set and SHA-256 match)
    const regeneratedHashes = Object.fromEntries(
      Object.entries(nextContents).map(([rel, content]) => [rel, sha256Text(content)]),
    );
    const expectedKeys = Object.keys(state.plannedAfterHashes ?? {}).sort();
    const actualKeys = Object.keys(regeneratedHashes).sort();
    if (JSON.stringify(expectedKeys) !== JSON.stringify(actualKeys)) {
      throw new Error(`Cannot resume ${quest.id}: regenerated target file set differs from initial plannedAfterHashes.`);
    }
    for (const rel of expectedKeys) {
      if (regeneratedHashes[rel] !== state.plannedAfterHashes[rel]) {
        throw new Error(
          `Cannot resume ${quest.id}: regenerated plan for ${rel} (${regeneratedHashes[rel].slice(0, 12)}) does not match initial plannedAfterHashes (${state.plannedAfterHashes[rel].slice(0, 12)}).`,
        );
      }
    }

    // --resume --dry-run MUST NOT write any files
    if (options.dryRun) {
      return {
        valid: true,
        dryRun: true,
        resumed: true,
        questId: quest.id,
        targetFiles: targetPaths,
        ...(isDefArea ? { areaBoardVersion: quest.areaBoardVersion } : { boardVersion: quest.boardVersion }),
        inputHash: currentInputHash,
        plannedAfterHashes: regeneratedHashes,
        compatibilityChecklist: validation.compatibilityChecklist,
        ...(isDefArea ? { activation: definitionQuestActivation(quest, engine) } : {}),
      };
    }
  } else {
    validation = await validateQuestInput(quest, { engine });
    if (!validation.valid) {
      return { valid: false, integrated: false, diagnostics: validation.diagnostics, questId: quest.id };
    }

    if (isDefArea) {
      const areaMeta = validation.areaMeta;
      if (!areaMeta?.regionDir) {
        throw new Error(`Could not resolve region directory for ${quest.areaId} (${areaMeta?.regionId ?? 'unknown'}).`);
      }
      const questFileName = options.questFile ?? deriveQuestJsonFileName(quest, areaMeta.regionDir);
      const questRelPath = `${REGIONS_DIR_REL}/${areaMeta.regionDir}/quests/${questFileName}`;
      if (existsSync(resolve(REPO_ROOT, questRelPath))) {
        throw new Error(`Quest file already exists at ${questRelPath}. Pass --quest-file <name> to choose a different filename.`);
      }
      const importVarName = deriveQuestImportVarName(questFileName, areaMeta.regionDir);
      targetPaths = [questRelPath, REGIONS_INDEX_PATH, PROVENANCE_REGISTRY_PATH];
      const origRegionsIndex = readOptional(resolve(REPO_ROOT, REGIONS_INDEX_PATH));
      const origProvenance = readOptional(resolve(REPO_ROOT, PROVENANCE_REGISTRY_PATH));
      if (!origRegionsIndex || !origProvenance) {
        throw new Error(`Missing ${REGIONS_INDEX_PATH} or ${PROVENANCE_REGISTRY_PATH}.`);
      }
      nextContents = {
        [questRelPath]: formatJson(serializeDefinitionQuestJson(quest)),
        [REGIONS_INDEX_PATH]: patchRegionsIndexTs(origRegionsIndex, {
          regionDir: areaMeta.regionDir,
          questFileName,
          importVarName,
        }),
        [PROVENANCE_REGISTRY_PATH]: patchProvenanceRegistryJson(origProvenance, questRelPath),
      };
    } else {
      targetPaths = [BOARD_RULES_PATH, AREA_BOARD_RULES_PATH];
      if (quest.kind === 'ELITE_HUNT') targetPaths.push(GROWTH_RULES_PATH);
      const choicesOriginal = readOptional(resolve(REPO_ROOT, CHOICES_PATH));
      const choicesPatched = choicesOriginal ? patchChoicesBoardVersionTs(choicesOriginal, quest) : null;
      if (choicesOriginal && choicesPatched !== choicesOriginal) {
        targetPaths.push(CHOICES_PATH);
      }

      const origContents = {};
      for (const rel of targetPaths) {
        origContents[rel] = readOptional(resolve(REPO_ROOT, rel));
      }

      nextContents = {};
      nextContents[BOARD_RULES_PATH] = patchBoardRulesTs(origContents[BOARD_RULES_PATH], quest, validation, engine);
      nextContents[AREA_BOARD_RULES_PATH] = patchAreaBoardRulesTs(origContents[AREA_BOARD_RULES_PATH], quest);
      if (quest.kind === 'ELITE_HUNT') {
        nextContents[GROWTH_RULES_PATH] = patchGrowthRulesTs(origContents[GROWTH_RULES_PATH], quest);
      }
      if (targetPaths.includes(CHOICES_PATH)) {
        nextContents[CHOICES_PATH] = choicesPatched;
      }
    }

    if (options.dryRun) {
      return {
        valid: true,
        dryRun: true,
        questId: quest.id,
        targetFiles: targetPaths,
        ...(isDefArea ? { areaBoardVersion: quest.areaBoardVersion } : { boardVersion: quest.boardVersion }),
        compatibilityChecklist: validation.compatibilityChecklist,
        ...(isDefArea ? { activation: definitionQuestActivation(quest, engine) } : {}),
      };
    }

    mkdirSync(authoringDir, { recursive: true });
    rmSync(backupDir, { recursive: true, force: true });
    const beforeHashes = backupFilesToDir(backupDir, targetPaths);
    const governanceFiles = [
      ...collectFilesRecursive(PROVENANCE_SRC_GOVERNANCE_DIR),
      ...collectFilesRecursive(PROVENANCE_DIST_GOVERNANCE_DIR),
    ];
    const governanceBeforeHashes = backupFilesToDir(backupDir, governanceFiles);
    const plannedAfterHashes = Object.fromEntries(
      Object.entries(nextContents).map(([rel, content]) => [rel, sha256Text(content)]),
    );

    state = {
      schemaVersion: '2.1.0',
      questId: quest.id,
      status: 'IN_PROGRESS',
      inputHash: currentInputHash,
      backupDir: relative(REPO_ROOT, backupDir),
      targetPaths,
      beforeHashes,
      plannedAfterHashes,
      governanceBeforeHashes,
      afterHashes: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeAtomic(statePath, formatJson(state));
  }

  const steps = [];
  try {
    for (const [rel, content] of Object.entries(nextContents)) {
      writeAtomic(resolve(REPO_ROOT, rel), content);
    }

    // Sync governance provenance mirror after updating authoritative sources
    const provSync = runCommandChecked(process.execPath, ['scripts/sync-necromance-provenance.mjs', '--write'], 'provenance-sync');
    steps.push(provSync);
    if (!provSync.ok) throw new Error(`Stopped at provenance-sync: ${provSync.stderr || provSync.stdout}`);

    // 1. Build (§6.3)
    const build = runCommandChecked('npm', ['run', 'build'], 'build');
    steps.push(build);
    if (!build.ok) throw new Error(`Stopped at build: ${[build.stdout, build.stderr].filter(Boolean).join('\n').slice(-2000)}`);

    // 1b. Load built module and verify generated board/tiles/edges/events/rewards/runtime match validated candidate (§3.3 / High-1)
    const verifyStart = performance.now();
    const moduleCheck = await verifyIntegratedModuleMatchesCandidate(quest, validation);
    steps.push({
      label: 'module-board-verify',
      ok: true,
      elapsedMs: Math.round(performance.now() - verifyStart),
      tileCount: moduleCheck.tileCount,
      runtimeCheck: moduleCheck.runtimeCheck,
      ...(moduleCheck.activation ? { activation: moduleCheck.activation } : {}),
    });

    // 2. Provenance check (§6.3)
    const provCheck = runCommandChecked(process.execPath, ['scripts/sync-necromance-provenance.mjs', '--check'], 'provenance-check');
    steps.push(provCheck);
    if (!provCheck.ok) throw new Error(`Stopped at provenance-check: ${provCheck.stderr || provCheck.stdout}`);

    if (!options.skipAudit) {
      // 3. Serial tests (§6.3)
      const engineTests = collectTestFiles('packages/cardinal-engine/dist/__tests__', '.test.js');
      const runtimeTests = collectTestFiles('packages/core-runtime/dist/__tests__', '.test.js');
      const mcpTests = collectTestFiles('packages/cardinal-mcp/dist/__tests__', '.test.js');
      const syncTests = collectTestFiles('packages/sync-server/dist/__tests__', '.test.js');
      const scriptTests = collectTestFiles('scripts/__tests__', '.test.mjs');

      const serialBatches = [
        { label: 'test:cardinal-engine', files: engineTests, perFile: false },
        { label: 'test:core-runtime', files: runtimeTests, perFile: false },
        { label: 'test:cardinal-mcp', files: mcpTests, perFile: true },
        { label: 'test:sync-server', files: syncTests, perFile: false },
        { label: 'test:scripts', files: scriptTests, perFile: false },
      ];

      for (const batch of serialBatches) {
        if (batch.files.length === 0) continue;
        if (batch.perFile) {
          for (const file of batch.files) {
            const res = runCommandChecked(process.execPath, ['--test', file], `${batch.label}:${file}`);
            steps.push(res);
            if (!res.ok) throw new Error(`Stopped at ${res.label}: ${res.stderr || res.stdout}`);
          }
        } else {
          const res = runCommandChecked(process.execPath, ['--test', ...batch.files], batch.label);
          steps.push(res);
          if (!res.ok) throw new Error(`Stopped at ${res.label}: ${res.stderr || res.stdout}`);
        }
      }

      // 4. MVP Audit (§6.3) — baseline evidence was already verified before writing; compare strictly
      const mvpOutDir = `dist/necromance-verification/opening-balance-mvp-quest-${quest.id}-${Date.now()}`;
      const mvpRes = runCommandChecked(process.execPath, ['scripts/audit-necromance-opening-balance.mjs', '--output', mvpOutDir], 'mvp-audit');
      steps.push(mvpRes);
      if (!mvpRes.ok) throw new Error(`Stopped at mvp-audit: ${mvpRes.stderr || mvpRes.stdout}`);

      const baseReplayPath = resolve(REPO_ROOT, MVP_BASELINE_DIR, 'replays.jsonl');
      const curReplayPath = resolve(REPO_ROOT, mvpOutDir, 'replays.jsonl');
      const baseTrialsPath = resolve(REPO_ROOT, MVP_BASELINE_DIR, 'trials.jsonl');
      const curTrialsPath = resolve(REPO_ROOT, mvpOutDir, 'trials.jsonl');
      const replayMatch = readFileSync(baseReplayPath).equals(readFileSync(curReplayPath));
      const baseTrials = readFileSync(baseTrialsPath, 'utf8').trim().split('\n').map(JSON.parse);
      const curTrials = readFileSync(curTrialsPath, 'utf8').trim().split('\n').map(JSON.parse);
      const trialsMatch = baseTrials.length === curTrials.length && baseTrials.every((row, idx) =>
        Object.keys(row).every(key => JSON.stringify(row[key]) === JSON.stringify(curTrials[idx]?.[key])),
      );
      steps.push({
        label: 'mvp-baseline-compare',
        ok: replayMatch && trialsMatch,
        replayByteIdentical: replayMatch,
        trialsMatchBaseline: trialsMatch,
        trialCount: curTrials.length,
        mvpOutDir,
      });
      if (!replayMatch || !trialsMatch) {
        throw new Error(`MVP baseline mismatch: replays=${replayMatch}, trials=${trialsMatch}`);
      }
    }

    // Mark state as INTEGRATED with final post-integration hashes so future reverts can detect drift/subsequent integrations
    const afterHashes = Object.fromEntries(targetPaths.map(rel => [rel, hashFileOptional(rel)]));
    state = {
      ...state,
      status: 'INTEGRATED',
      afterHashes,
      updatedAt: new Date().toISOString(),
    };
    writeAtomic(statePath, formatJson(state));

    const activationStep = steps.find(step => step.activation);
    return {
      valid: true,
      integrated: true,
      questId: quest.id,
      ...(activationStep ? { activation: activationStep.activation } : {}),
      modifiedFiles: targetPaths,
      statePath: relative(REPO_ROOT, statePath),
      steps: steps.map(s => ({
        label: s.label,
        ok: s.ok,
        elapsedMs: s.elapsedMs,
        ...(s.runtimeCheck ? { runtimeCheck: s.runtimeCheck } : {}),
        ...(s.replayByteIdentical !== undefined ? { replayByteIdentical: s.replayByteIdentical, trialsMatchBaseline: s.trialsMatchBaseline, mvpOutDir: s.mvpOutDir } : {}),
      })),
    };
  } catch (error) {
    const rollback = executeFullRestore(statePath, state, { force: true });
    return {
      valid: true,
      integrated: false,
      rolledBack: rollback.ok,
      ...(rollback.ok ? {} : { rollbackError: rollback.error, backupPreserved: rollback.backupPreserved, statePath: relative(REPO_ROOT, statePath) }),
      questId: quest.id,
      error: error.message,
      steps: [
        ...steps.map(s => ({ label: s.label, ok: s.ok, elapsedMs: s.elapsedMs })),
        ...rollback.steps.map(s => ({ label: `rollback:${s.label}`, ok: s.ok, elapsedMs: s.elapsedMs })),
      ],
    };
  }
}

export async function integrateQuest(idOrPath, options = {}) {
  if (options.dryRun) {
    return runIntegrateQuestInner(idOrPath, options);
  }
  return withIntegrationLock({ questId: String(idOrPath), mode: options.resume ? 'resume' : 'integrate' }, () =>
    runIntegrateQuestInner(idOrPath, options),
  );
}

function parseCandidatesArg(value) {
  return value.split(',').filter(Boolean).map(pair => {
    const [hpStr, atkStr] = pair.split(':');
    const hpBps = Number.parseInt(hpStr, 10);
    const attackBps = Number.parseInt(atkStr, 10);
    if (!Number.isSafeInteger(hpBps) || hpBps <= 0 || !Number.isSafeInteger(attackBps) || attackBps <= 0) {
      throw new Error(`Invalid candidate pair "${pair}". Expected <hpBps>:<attackBps>.`);
    }
    return { hpBps, attackBps };
  });
}

function parseCliArgs(argv) {
  const args = [...argv];
  const opts = {
    mode: 'create',
    target: null,
    json: false,
    workers: 1,
    seedCount: 96,
    noAutoTune: false,
    candidates: null,
    outputDir: null,
    questFile: null,
    allowExisting: false,
    dryRun: false,
    skipAudit: false,
    resume: false,
    force: false,
  };

  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      opts.mode = 'help';
      i++;
    } else if (arg === '--audit') {
      opts.mode = 'audit';
      i++;
    } else if (arg === '--measure') {
      opts.mode = 'measure';
      i++;
    } else if (arg === '--integrate') {
      opts.mode = 'integrate';
      i++;
    } else if (arg === '--revert') {
      opts.mode = 'revert';
      i++;
    } else if (arg === '--json') {
      opts.json = true;
      i++;
    } else if (arg === '--no-auto-tune') {
      opts.noAutoTune = true;
      i++;
    } else if (arg === '--allow-existing') {
      opts.allowExisting = true;
      i++;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
      i++;
    } else if (arg === '--skip-audit') {
      opts.skipAudit = true;
      i++;
    } else if (arg === '--resume') {
      opts.resume = true;
      i++;
    } else if (arg === '--force') {
      opts.force = true;
      i++;
    } else if (arg === '--workers') {
      opts.workers = Number.parseInt(args[++i], 10);
      i++;
    } else if (arg === '--seeds') {
      opts.seedCount = Number.parseInt(args[++i], 10);
      i++;
    } else if (arg === '--candidates') {
      opts.candidates = parseCandidatesArg(args[++i]);
      i++;
    } else if (arg === '--output-dir') {
      opts.outputDir = args[++i];
      i++;
    } else if (arg === '--quest-file') {
      opts.questFile = args[++i];
      i++;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}\n${USAGE}`);
    } else if (!opts.target) {
      opts.target = arg;
      i++;
    } else {
      throw new Error(`Unexpected extra argument: ${arg}\n${USAGE}`);
    }
  }
  return opts;
}

async function auditExistingStage4(engine) {
  const stage4 = engine.openingBoardRequests.filter(req => 'kind' in req);
  const defQuests = getAllRegisteredDefinitionQuests(engine);
  const reports = [];
  for (const req of [...stage4, ...defQuests]) {
    const res = await validateQuestInput(req, { engine, allowExistingId: true, allowSameBoardVersion: true });
    reports.push({
      questId: req.id,
      valid: res.valid,
      boardProfile: res.boardProfile,
      boardExceptionReason: res.boardExceptionReason,
      diagnostics: res.diagnostics,
    });
  }
  return reports;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.mode === 'help') {
    console.log(USAGE);
    return;
  }

  const engine = await loadEngine();

  if (opts.mode === 'audit') {
    if (!opts.target) {
      const reports = await auditExistingStage4(engine);
      const allValid = reports.every(r => r.valid);
      if (opts.json) {
        console.log(formatJson({ valid: allValid, reports }));
      } else {
        for (const r of reports) {
          console.log(`[${r.questId}] ${r.valid ? 'OK' : 'FAIL'} (${r.boardProfile ?? 'N/A'})`);
          if (!r.valid) console.log(formatDiagnostics(r.diagnostics, false));
        }
        console.log(`${reports.reduce((s, r) => s + r.diagnostics.length, 0)} diagnostics, ${reports.filter(r => r.valid).length} passed.`);
      }
      if (!allValid) process.exitCode = 1;
      return;
    }
    const { quest, isRegistered } = resolveQuestInputSource(opts.target, engine);
    const res = await validateQuestInput(quest, {
      engine,
      allowExistingId: isRegistered,
      allowSameBoardVersion: isRegistered,
    });
    if (opts.json) {
      console.log(formatJson({
        valid: res.valid,
        questId: quest?.id ?? null,
        boardProfile: res.boardProfile,
        boardExceptionReason: res.boardExceptionReason,
        enemyPreview: res.enemyPreview,
        compatibilityChecklist: res.compatibilityChecklist,
        diagnostics: res.diagnostics,
      }));
    } else {
      console.log(formatDiagnostics(res.diagnostics, res.valid));
      if (res.valid) {
        console.log(`Board profile: ${res.boardProfile}${res.boardExceptionReason ? ` (${res.boardExceptionReason})` : ''}`);
      }
    }
    if (!res.valid) process.exitCode = 1;
    return;
  }

  if (opts.mode === 'create') {
    if (!opts.target) throw new Error(`Missing <quest.json>.\n${USAGE}`);
    const abs = resolve(opts.target);
    const raw = JSON.parse(readFileSync(abs, 'utf8'));
    const res = await validateQuestInput(raw, {
      engine,
      allowExistingId: opts.allowExisting,
      allowSameBoardVersion: opts.allowExisting,
    });
    if (!res.valid) {
      if (opts.json) {
        console.log(formatJson({ valid: false, diagnostics: res.diagnostics }));
      } else {
        console.error(formatDiagnostics(res.diagnostics, false));
      }
      process.exitCode = 1;
      return;
    }
    const generated = await generateArtifacts(res.normalized, res, { engine, sourcePath: abs, outputDir: opts.outputDir ?? undefined });
    if (opts.json) {
      console.log(formatJson({
        valid: true,
        questId: res.normalized.id,
        outDir: relative(REPO_ROOT, generated.outDir),
        manifest: generated.manifest,
        diagnostics: res.diagnostics,
      }));
    } else {
      console.log(formatDiagnostics(res.diagnostics, true));
      console.log(`Generated authoring artifacts: ${relative(REPO_ROOT, generated.outDir)}`);
      console.log(`Board profile: ${res.boardProfile}${res.boardExceptionReason ? ` (${res.boardExceptionReason})` : ''}`);
      if (res.enemyPreview) {
        console.log(`Enemy preview: HP=${res.enemyPreview.maxHp} ATK=${res.enemyPreview.atk} DEF=${res.enemyPreview.def} AGI=${res.enemyPreview.agi}`);
      }
    }
    return;
  }

  if (opts.mode === 'measure') {
    if (!opts.target) throw new Error(`Missing <quest-id|quest.json> for --measure.\n${USAGE}`);
    const result = await measureQuest(opts.target, {
      engine,
      workers: opts.workers,
      seedCount: opts.seedCount,
      noAutoTune: opts.noAutoTune,
      candidates: opts.candidates,
      outputDir: opts.outputDir ?? undefined,
    });
    if (opts.json) {
      console.log(formatJson(result));
    } else if (result.skipped) {
      console.log(result.reason);
    } else if (result.valid === false) {
      console.error(formatDiagnostics(result.diagnostics, false));
    } else {
      for (const h of result.history) {
        const f = h.evaluation.rates.fixed;
        const n = h.evaluation.rates.new;
        const fmt = r => r === null || r === undefined ? 'N/A' : `${(r * 100).toFixed(1)}%`;
        console.log(
          `Try ${h.attempt}: hpBps=${h.candidate.hpBps} attackBps=${h.candidate.attackBps} | ` +
          `fixed skill=${fmt(f.skill)} spam=${fmt(f.spam)} reactive=${fmt(f.reactive)} zero=${fmt(f.zeroSkill)}` +
          (n ? ` | new skill=${fmt(n.skill)} spam=${fmt(n.spam)} reactive=${fmt(n.reactive)} zero=${fmt(n.zeroSkill)}` : '') +
          ` => ${h.evaluation.passed ? 'PASS' : 'OUT_OF_BAND'}`,
        );
      }
      if (result.adopted) {
        console.log(`Adopted: hpBps=${result.adopted.hpBps}, attackBps=${result.adopted.attackBps} (writtenBack=${result.writtenBack})`);
      } else {
        console.error(result.terminationReason ?? 'No candidate satisfied 40-55% band (full reach, spam <= skill) on both fixed and new seeds.');
      }
      console.log(`Report: ${result.reportPath}`);
    }
    if (result.valid === false || (!result.skipped && !result.adopted)) process.exitCode = 1;
    return;
  }

  if (opts.mode === 'integrate') {
    if (!opts.target) throw new Error(`Missing <quest-id|quest.json> for --integrate.\n${USAGE}`);
    const result = await integrateQuest(opts.target, {
      engine,
      dryRun: opts.dryRun,
      skipAudit: opts.skipAudit,
      resume: opts.resume,
      questFile: opts.questFile ?? undefined,
    });
    if (opts.json) {
      console.log(formatJson(result));
    } else if (result.valid === false) {
      console.error(formatDiagnostics(result.diagnostics, false));
    } else if (result.dryRun) {
      console.log(`Dry-run OK for ${result.questId}. Target files: ${result.targetFiles.join(', ')}`);
      if (result.activation && result.activation.activation !== 'ENABLED') {
        console.log(`  Note: quest ID is not in the version-pinned set for ${result.activation.targetVersion}; integration alone will not enable it in game (activation=${result.activation.activation}).`);
      }
    } else if (result.integrated) {
      console.log(`Integrated ${result.questId} successfully.`);
      if (result.activation && result.activation.activation !== 'ENABLED') {
        console.log(`  Note: definition registered but NOT enabled in ${result.activation.targetVersion} (activation=${result.activation.activation}). Add the quest ID to a new version set to make it playable.`);
      }
      for (const s of result.steps) {
        console.log(`  [PASS] ${s.label}${s.elapsedMs !== undefined ? ` (${s.elapsedMs}ms)` : ''}`);
      }
    } else {
      console.error(`Integration failed (rolledBack=${result.rolledBack}): ${result.error}`);
      for (const s of result.steps) {
        console.error(`  [${s.ok ? 'PASS' : 'FAIL'}] ${s.label}`);
      }
    }
    if (!result.valid || (!result.dryRun && !result.integrated)) process.exitCode = 1;
    return;
  }

  if (opts.mode === 'revert') {
    if (!opts.target) throw new Error(`Missing <quest-id> for --revert.\n${USAGE}`);
    const result = await revertIntegration(opts.target, { force: opts.force });
    if (opts.json) {
      console.log(formatJson(result));
    } else if (result.reverted) {
      console.log(`Reverted ${result.questId}: restored ${result.restoredFiles.join(', ')}`);
    } else {
      console.error(`Revert failed for ${result.questId} (backup preserved): ${result.error}`);
      for (const s of result.steps) {
        console.error(`  [${s.ok ? 'PASS' : 'FAIL'}] ${s.label}`);
      }
    }
    if (!result.reverted) process.exitCode = 1;
    return;
  }
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  try {
    await main();
  } catch (error) {
    console.error(error?.message ?? String(error));
    process.exitCode = 1;
  }
}
