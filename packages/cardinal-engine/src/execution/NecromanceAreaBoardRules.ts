import { enemyTargetFromEncounterRef, resolveNecromanceEnemyTarget } from './NecromanceEnemyCatalog.js';
import type { NecromanceEnemyTargetRef } from './NecromanceEnemyCatalog.js';
import {
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION,
  NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION,
  NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION,
  NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
  NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION,
  NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION,
  necromanceBellTowerRuinsAreaRules,
  necromanceCollapsedBarracksAreaRules,
  necromanceDistrictDiscoveryRules,
  necromanceExecutionHallAreaRules,
  necromanceInnerOssuaryAreaRules,
  necromanceOldSluiceAreaRules,
  necromanceOldSluiceAreaRulesV2,
  necromanceOldSluiceAreaRulesV3,
  necromanceOldTownGuardhouseAreaRules,
  necromanceOpeningBoardRules,
  openingBoardRequests,
  openingEncounterDefinition,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION,
  necromanceOldTownGuardhouseAreaRulesV2,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION,
  necromanceOldTownGuardhouseAreaRulesV3,
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION,
  necromanceBellTowerRuinsAreaRulesV2,
} from './NecromanceOpeningBoardRules.js';
import type { OpeningDistrictEvent } from './NecromanceOpeningBoardRules.js';

export const NECROMANCE_AREA_BOARD_CONTRACT_VERSION = 'NB-AREA-BOARD-CONTRACT-1.0.0' as const;

export const NECROMANCE_STANDARD_AREA_BOARD_STANDARDS = {
  version: NECROMANCE_AREA_BOARD_CONTRACT_VERSION,
  minExplorationTiles: 10,
  maxExplorationTiles: 14,
  minDistinctBranches: 2,
  minMaxSortieExplorationTiles: 5,
  minBossPathExplorationTiles: 5,
  maxBossPathExplorationTiles: 8,
  minEarlyCollectionExplorationTiles: 3,
  maxEarlyCollectionExplorationTiles: 5,
  maxConsecutiveQuietPassThrough: 1,
  requireMandatoryBattleBeforeBoss: true,
  requireBossBattle: true,
  minMaterialRoutes: 1,
  minMedicineRoutes: 1,
  requireRevisitForFullExploration: true,
} as const;

export type AreaBoardTileRole = 'ENTRY' | 'EXPLORATION' | 'EXIT' | 'BOSS' | 'REQUEST';

export type AreaBoardUnlockCondition =
  | { readonly kind: 'ALWAYS' }
  | { readonly kind: 'CLUES'; readonly count: number }
  | { readonly kind: 'REQUEST'; readonly requestId: string }
  | { readonly kind: 'KEY'; readonly keyId: string };

export type AreaBoardSupplyRewardRef = {
  readonly item: 'REMNANT' | 'MEDICINE';
  readonly quantity: number;
};

export type AreaBoardTileEvent =
  | { readonly kind: 'BATTLE'; readonly encounterId: string }
  | { readonly kind: 'SUPPLIES'; readonly label: string; readonly rewardRef?: AreaBoardSupplyRewardRef }
  | { readonly kind: 'RECOVERY'; readonly label: string }
  | { readonly kind: 'TALK'; readonly label: string }
  | { readonly kind: 'RECORD'; readonly label: string }
  | { readonly kind: 'QUIET'; readonly label: string };

export interface AreaBoardTileDefinition {
  readonly id: string;
  readonly label: string;
  readonly role: AreaBoardTileRole;
  readonly siteId: string;
  readonly row: number;
  readonly x: number;
  readonly next: readonly string[];
  readonly unlockCondition?: AreaBoardUnlockCondition;
  readonly grantsClue?: string;
  readonly grantsKey?: string;
  readonly requiredBattle?: boolean;
  readonly event?: AreaBoardTileEvent;
}

export interface AreaBoardEncounterRef {
  readonly id: string;
  readonly label?: string;
  readonly level?: number;
  readonly speciesId?: string;
  readonly enemyTarget?: NecromanceEnemyTargetRef;
  readonly rank: 'NORMAL' | 'ELITE';
  readonly combat?: { readonly hpBps: number; readonly attackBps: number; readonly firstAttackWindup?: boolean };
}

export interface AreaBoardDefinition {
  readonly areaId: string;
  readonly boardVersion: string;
  readonly label: string;
  readonly depth: number;
  readonly entrySiteId: string;
  readonly requiresFact?: string;
  readonly requiredClues?: number;
  readonly bossDefeatReturnsToExit?: boolean;
  readonly tiles: readonly AreaBoardTileDefinition[];
  readonly encounters?: Readonly<Record<string, AreaBoardEncounterRef>>;
}

// Provisional authoring ranges from the tile definition proposal, sections 4.2–4.4.
export const NECROMANCE_BOSS_AREA_BOARD_STANDARDS = {
  MIDBOSS_AREA: { minTotalTiles: 15, maxTotalTiles: 20, minExplorationTiles: 10, maxExplorationTiles: 14 },
  REGION_BOSS_AREA: { minTotalTiles: 12, maxTotalTiles: 16, minExplorationTiles: 8, maxExplorationTiles: 12 },
  DEPTH_BOSS_AREA: { minTotalTiles: 10, maxTotalTiles: 14, minExplorationTiles: 6, maxExplorationTiles: 10 },
} as const;

export type AreaBoardValidationProfile = 'STANDARD_AREA' | 'LEGACY_COMPAT' | keyof typeof NECROMANCE_BOSS_AREA_BOARD_STANDARDS;
export const NECROMANCE_AREA_BOARD_VALIDATION_PROFILES: readonly AreaBoardValidationProfile[] = [
  'STANDARD_AREA', 'LEGACY_COMPAT', 'MIDBOSS_AREA', 'REGION_BOSS_AREA', 'DEPTH_BOSS_AREA',
];

export interface AreaBoardValidationDiagnostic {
  readonly code: string;
  readonly severity: 'ERROR' | 'WARNING';
  readonly message: string;
  readonly tileIds?: readonly string[];
}

export interface AreaBoardRouteSummary {
  readonly stateLabel: string;
  readonly tileIds: readonly string[];
  readonly explorationTileCount: number;
  readonly battleCount: number;
  readonly supplies: { readonly REMNANT: number; readonly MEDICINE: number };
  readonly hasRecovery: boolean;
  readonly hasTalk: boolean;
  readonly hasRecord: boolean;
  readonly endsAt: 'EXIT' | 'BOSS';
}

export interface AreaBoardValidationReport {
  readonly valid: boolean;
  readonly profile: AreaBoardValidationProfile;
  readonly contractVersion: string;
  readonly standardsVersion: string;
  readonly areaId: string;
  readonly boardVersion: string;
  readonly counts: {
    readonly totalTiles: number;
    readonly baseTiles: number;
    readonly explorationTiles: number;
    readonly entryTiles: number;
    readonly exitTiles: number;
    readonly bossTiles: number;
    readonly requestTiles: number;
  };
  readonly routes: {
    readonly earlyMaterialRoutes: readonly AreaBoardRouteSummary[];
    readonly medicineRoutes: readonly AreaBoardRouteSummary[];
    readonly bossRoutes: readonly AreaBoardRouteSummary[];
    readonly shortestMaterialExplorationTiles: number | null;
    readonly longestMaterialExplorationTiles: number | null;
    readonly shortestMedicineExplorationTiles: number | null;
    readonly longestMedicineExplorationTiles: number | null;
    readonly shortestBossExplorationTiles: number | null;
    readonly longestBossExplorationTiles: number | null;
  };
  readonly distinctBranchCount: number;
  readonly maxExplorationTilesInSingleSortie: number;
  readonly consecutiveQuietPassThroughs: readonly (readonly [string, string])[];
  readonly mandatoryBattlesBeforeBoss: {
    readonly minBattlesOnAnyBossPath: number | null;
    readonly bypassable: boolean;
  };
  readonly diagnostics: readonly AreaBoardValidationDiagnostic[];
}

interface SortieState {
  readonly label: string;
  readonly initialClues: ReadonlySet<string>;
  readonly activeRequestId: string | null;
}

const VALID_ROLES: ReadonlySet<string> = new Set(['ENTRY', 'EXPLORATION', 'EXIT', 'BOSS', 'REQUEST']);

function isValidEncounterRef(ref: unknown, expectedId: string, rulesetVersion?: string): boolean {
  if (!ref || typeof ref !== 'object' || Array.isArray(ref)) return false;
  const candidate = ref as Record<string, unknown>;
  if (candidate.id !== expectedId) return false;
  try {
    const target = enemyTargetFromEncounterRef({
      enemyTarget: candidate.enemyTarget as NecromanceEnemyTargetRef | undefined,
      speciesId: typeof candidate.speciesId === 'string' ? candidate.speciesId : undefined,
    });
    resolveNecromanceEnemyTarget(target, rulesetVersion);
  } catch {
    return false;
  }
  if (candidate.rank !== 'NORMAL' && candidate.rank !== 'ELITE') return false;
  if (candidate.combat !== undefined) {
    if (!candidate.combat || typeof candidate.combat !== 'object' || Array.isArray(candidate.combat)) return false;
    const combat = candidate.combat as Record<string, unknown>;
    if (typeof combat.hpBps !== 'number' || !Number.isFinite(combat.hpBps) || combat.hpBps <= 0) return false;
    if (typeof combat.attackBps !== 'number' || !Number.isFinite(combat.attackBps) || combat.attackBps <= 0) return false;
  }
  return true;
}

function hasRegisteredEncounter(definition: AreaBoardDefinition, encounterId: string, rulesetVersion?: string): boolean {
  if (definition.encounters && typeof definition.encounters === 'object' && !Array.isArray(definition.encounters) && Object.hasOwn(definition.encounters, encounterId)) {
    return isValidEncounterRef((definition.encounters as Record<string, unknown>)[encounterId], encounterId, rulesetVersion);
  }
  try {
    const resolved = openingEncounterDefinition(encounterId);
    return isValidEncounterRef(resolved, encounterId, rulesetVersion);
  } catch {
    return false;
  }
}

function isQuietPassThrough(tile: AreaBoardTileDefinition): boolean {
  if (tile.role !== 'EXPLORATION') return false;
  if (tile.grantsClue || tile.grantsKey) return false;
  return !tile.event || tile.event.kind === 'QUIET';
}

function tileAllowedInState(
  tile: AreaBoardTileDefinition,
  state: SortieState,
  heldKeys: ReadonlySet<string>,
  heldClues: ReadonlySet<string>,
): boolean {
  const cond = tile.unlockCondition;
  if (!cond || cond.kind === 'ALWAYS') return true;
  if (cond.kind === 'CLUES') return heldClues.size >= cond.count;
  if (cond.kind === 'REQUEST') return state.activeRequestId === cond.requestId;
  if (cond.kind === 'KEY') return heldKeys.has(cond.keyId);
  return false;
}

function setSignature(items: ReadonlySet<string>): string {
  return items.size === 0 ? '' : [...items].sort().join(',');
}

function nodeSignature(tileId: string, keys: ReadonlySet<string>, clues: ReadonlySet<string>): string {
  return `${tileId}|k:${setSignature(keys)}|c:${setSignature(clues)}`;
}

function addTileKey(heldKeys: ReadonlySet<string>, tile: AreaBoardTileDefinition): ReadonlySet<string> {
  if (!tile.grantsKey || heldKeys.has(tile.grantsKey)) return heldKeys;
  const next = new Set(heldKeys);
  next.add(tile.grantsKey);
  return next;
}

function addTileClue(heldClues: ReadonlySet<string>, tile: AreaBoardTileDefinition): ReadonlySet<string> {
  if (!tile.grantsClue || heldClues.has(tile.grantsClue)) return heldClues;
  const next = new Set(heldClues);
  next.add(tile.grantsClue);
  return next;
}

function outcomeSignature(tile: AreaBoardTileDefinition): string {
  if (tile.role === 'EXIT') return 'EXIT';
  if (tile.role === 'BOSS') return 'BOSS:' + (tile.event?.kind === 'BATTLE' ? tile.event.encounterId : tile.id);
  if (tile.role === 'REQUEST') return 'REQUEST:' + tile.id;
  if (!tile.event) return tile.grantsClue ? 'CLUE:' + tile.grantsClue : tile.grantsKey ? 'KEY:' + tile.grantsKey : 'QUIET';
  if (tile.event.kind === 'BATTLE') return 'BATTLE:' + tile.event.encounterId;
  if (tile.event.kind === 'SUPPLIES') return 'SUPPLIES:' + (tile.event.rewardRef ? `${tile.event.rewardRef.item}x${tile.event.rewardRef.quantity}` : tile.id);
  return tile.event.kind;
}

export function validateNecromanceAreaBoard(
  raw: unknown,
  profile: AreaBoardValidationProfile = 'STANDARD_AREA',
  rulesetVersion?: string,
): AreaBoardValidationReport {
  const diagnostics: AreaBoardValidationDiagnostic[] = [];
  const err = (code: string, message: string, tileIds?: readonly string[]) => {
    diagnostics.push({ code, severity: 'ERROR', message, ...(tileIds ? { tileIds } : {}) });
  };

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      profile,
      contractVersion: NECROMANCE_AREA_BOARD_CONTRACT_VERSION,
      standardsVersion: NECROMANCE_STANDARD_AREA_BOARD_STANDARDS.version,
      areaId: '',
      boardVersion: '',
      counts: { totalTiles: 0, baseTiles: 0, explorationTiles: 0, entryTiles: 0, exitTiles: 0, bossTiles: 0, requestTiles: 0 },
      routes: {
        earlyMaterialRoutes: [], medicineRoutes: [], bossRoutes: [],
        shortestMaterialExplorationTiles: null, longestMaterialExplorationTiles: null,
        shortestMedicineExplorationTiles: null, longestMedicineExplorationTiles: null,
        shortestBossExplorationTiles: null, longestBossExplorationTiles: null,
      },
      distinctBranchCount: 0,
      maxExplorationTilesInSingleSortie: 0,
      consecutiveQuietPassThroughs: [],
      mandatoryBattlesBeforeBoss: { minBattlesOnAnyBossPath: null, bypassable: true },
      diagnostics: [{ code: 'INVALID_BOARD_SHAPE', severity: 'ERROR', message: 'Area board definition must be an object.' }],
    };
  }

  const def = raw as AreaBoardDefinition;
  const areaId = typeof def.areaId === 'string' ? def.areaId : '';
  const boardVersion = typeof def.boardVersion === 'string' ? def.boardVersion : '';
  if (!areaId) err('MISSING_AREA_ID', 'Area board definition requires a non-empty areaId.');
  if (!boardVersion) err('MISSING_BOARD_VERSION', 'Area board definition requires a non-empty boardVersion.');
  if (!Array.isArray(def.tiles) || def.tiles.length === 0) {
    err('EMPTY_TILES', 'Area board definition requires a non-empty tiles array.');
  }
  const rawTiles = Array.isArray(def.tiles) ? def.tiles : [];

  // 1. Tile shape, ID uniqueness, coordinates, roles, encounter/reward references
  const byId = new Map<string, AreaBoardTileDefinition>();
  const validTiles: AreaBoardTileDefinition[] = [];
  const duplicateIds = new Set<string>();
  for (let index = 0; index < rawTiles.length; index++) {
    const candidate = rawTiles[index] as unknown;
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      err('INVALID_TILE', `Tile at index ${index} must be a non-null object.`);
      continue;
    }
    const tile = candidate as AreaBoardTileDefinition;
    if (typeof tile.id !== 'string' || !tile.id) {
      err('INVALID_TILE', `Tile at index ${index} must have a non-empty string id.`);
      continue;
    }
    validTiles.push(tile);
    if (byId.has(tile.id)) {
      duplicateIds.add(tile.id);
    } else {
      byId.set(tile.id, tile);
    }
    if (!VALID_ROLES.has(tile.role)) {
      err('INVALID_TILE_ROLE', `Tile ${tile.id} has unknown role ${String(tile.role)}.`, [tile.id]);
    }
    if (typeof tile.row !== 'number' || !Number.isInteger(tile.row) || tile.row < 0) {
      err('INVALID_COORDINATES', `Tile ${tile.id} must have a non-negative integer row.`, [tile.id]);
    }
    if (typeof tile.x !== 'number' || !Number.isFinite(tile.x) || tile.x < 0 || tile.x > 100) {
      err('INVALID_COORDINATES', `Tile ${tile.id} must have x within 0..100.`, [tile.id]);
    }
    if (tile.event !== undefined && (!tile.event || typeof tile.event !== 'object' || Array.isArray(tile.event))) {
      err('INVALID_TILE_EVENT', `Tile ${tile.id} has a malformed event object.`, [tile.id]);
    } else if (tile.event?.kind === 'BATTLE') {
      if (typeof tile.event.encounterId !== 'string' || !tile.event.encounterId || !hasRegisteredEncounter(def, tile.event.encounterId, rulesetVersion)) {
        err('INVALID_ENCOUNTER_REF', `Tile ${tile.id} references unknown encounter ${String(tile.event.encounterId)}.`, [tile.id]);
      }
    } else if (tile.event?.kind === 'SUPPLIES') {
      const ref = tile.event.rewardRef;
      if (!ref || typeof ref !== 'object' || !['REMNANT', 'MEDICINE'].includes(ref.item) || !Number.isInteger(ref.quantity) || ref.quantity < 1) {
        err('INVALID_REWARD_REF', `Tile ${tile.id} has a missing or invalid supply rewardRef.`, [tile.id]);
      }
    }
    if (tile.role === 'BOSS' && tile.event?.kind !== 'BATTLE') {
      err('BOSS_MISSING_BATTLE', `BOSS tile ${tile.id} must define a BATTLE event.`, [tile.id]);
    }
    if (tile.unlockCondition !== undefined && (!tile.unlockCondition || typeof tile.unlockCondition !== 'object' || Array.isArray(tile.unlockCondition))) {
      err('INVALID_UNLOCK_CONDITION', `Tile ${tile.id} has a malformed unlockCondition.`, [tile.id]);
    }
  }
  for (const dup of duplicateIds) {
    err('DUPLICATE_TILE_ID', `Duplicate tile id: ${dup}.`, [dup]);
  }

  // 2. Role counts
  const entryTiles = validTiles.filter(t => t.role === 'ENTRY');
  const exitTiles = validTiles.filter(t => t.role === 'EXIT');
  const bossTiles = validTiles.filter(t => t.role === 'BOSS');
  const requestTiles = validTiles.filter(t => t.role === 'REQUEST');
  const explorationTiles = validTiles.filter(t => t.role === 'EXPLORATION');

  if (entryTiles.length === 0) err('MISSING_ENTRY_TILE', 'Area board must define an ENTRY tile.');
  if (entryTiles.length > 1) err('MULTIPLE_ENTRY_TILES', 'Area board must define exactly one ENTRY tile.', entryTiles.map(t => t.id));
  if (exitTiles.length === 0) err('MISSING_EXIT_TILE', 'Area board must define at least one EXIT tile.');
  if (bossTiles.length === 0) err('MISSING_BOSS_TILE', 'Area board must define at least one BOSS tile.');

  // 3. Neighbor references & self-loops
  for (const tile of validTiles) {
    if (!Array.isArray(tile.next)) {
      err('INVALID_NEIGHBORS', `Tile ${tile.id} must have a next array.`, [tile.id]);
      continue;
    }
    for (const neighborId of tile.next) {
      if (typeof neighborId !== 'string' || !neighborId) {
        err('UNDEFINED_NEIGHBOR', `Tile ${tile.id} contains a non-string neighbor reference.`, [tile.id]);
      } else if (neighborId === tile.id) {
        err('SELF_LOOP', `Tile ${tile.id} connects to itself.`, [tile.id]);
      } else if (!byId.has(neighborId)) {
        err('UNDEFINED_NEIGHBOR', `Tile ${tile.id} references undefined neighbor ${neighborId}.`, [tile.id]);
      }
    }
  }

  // 4. Cycle detection (DFS 3-color)
  const color = new Map<string, 0 | 1 | 2>();
  let cycleFound = false;
  const dfsCycle = (id: string, stack: string[]) => {
    color.set(id, 1);
    const tile = byId.get(id);
    if (tile && Array.isArray(tile.next)) {
      for (const nxt of tile.next) {
        if (typeof nxt !== 'string' || !byId.has(nxt) || nxt === id) continue;
        const c = color.get(nxt) ?? 0;
        if (c === 1) {
          cycleFound = true;
          err('CYCLE_DETECTED', `Cycle detected involving ${id} -> ${nxt}.`, [...stack.slice(stack.indexOf(nxt)), id, nxt]);
        } else if (c === 0) {
          dfsCycle(nxt, [...stack, nxt]);
        }
      }
    }
    color.set(id, 2);
  };
  for (const tile of validTiles) {
    if ((color.get(tile.id) ?? 0) === 0) dfsCycle(tile.id, [tile.id]);
  }

  // 5. Exact per-sortie reachability (respecting per-path heldKeys and single activeRequestId)
  const entry = entryTiles[0];
  const allRequestIds = new Set<string>();
  const allRequiredKeys = new Set<string>();
  let hasClueGate = false;
  for (const tile of validTiles) {
    if (tile.unlockCondition?.kind === 'REQUEST' && typeof tile.unlockCondition.requestId === 'string') {
      allRequestIds.add(tile.unlockCondition.requestId);
    }
    if (tile.unlockCondition?.kind === 'KEY' && typeof tile.unlockCondition.keyId === 'string') {
      allRequiredKeys.add(tile.unlockCondition.keyId);
    }
    if (tile.unlockCondition?.kind === 'CLUES') hasClueGate = true;
  }

  const bossReturnsToExit = def.bossDefeatReturnsToExit !== false;
  const bossCanAutoReturn = (state: SortieState, keys: ReadonlySet<string>, clues: ReadonlySet<string>) =>
    bossReturnsToExit && exitTiles.some(e => tileAllowedInState(e, state, keys, clues));
  const exploreReachableInState = (state: SortieState) => {
    const visitedNodes = new Map<string, { readonly tileId: string; readonly keys: ReadonlySet<string>; readonly clues: ReadonlySet<string> }>();
    if (!entry) return visitedNodes;
    const startKeys = addTileKey(new Set<string>(), entry);
    const startClues = addTileClue(state.initialClues, entry);
    const startKey = nodeSignature(entry.id, startKeys, startClues);
    visitedNodes.set(startKey, { tileId: entry.id, keys: startKeys, clues: startClues });
    const queue = [{ tileId: entry.id, keys: startKeys, clues: startClues }];
    while (queue.length > 0) {
      const { tileId, keys, clues } = queue.shift()!;
      const cur = byId.get(tileId);
      if (!cur || !Array.isArray(cur.next)) continue;
      if (cur.role === 'EXIT' || (cur.role === 'BOSS' && bossReturnsToExit)) continue;
      for (const nxtId of cur.next) {
        if (typeof nxtId !== 'string') continue;
        const nxt = byId.get(nxtId);
        if (!nxt || !tileAllowedInState(nxt, state, keys, clues)) continue;
        const nextKeys = addTileKey(keys, nxt);
        const nextClues = addTileClue(clues, nxt);
        const nodeKey = nodeSignature(nxtId, nextKeys, nextClues);
        if (!visitedNodes.has(nodeKey)) {
          visitedNodes.set(nodeKey, { tileId: nxtId, keys: nextKeys, clues: nextClues });
          queue.push({ tileId: nxtId, keys: nextKeys, clues: nextClues });
        }
      }
    }
    return visitedNodes;
  };

  const obtainableClues = new Set<string>();
  const obtainableKeys = new Set<string>();
  const reachableAcrossAllValidStates = new Set<string>();
  const carryableClueSets = new Map<string, ReadonlySet<string>>();

  if (entry && !cycleFound) {
    // Compute exact intermediate clue sets a player can actually carry back to base across sorties.
    const candidateRequestStates: (string | null)[] = [null, ...allRequestIds];
    const emptyClues = new Set<string>();
    carryableClueSets.set(setSignature(emptyClues), emptyClues);
    const clueQueue: ReadonlySet<string>[] = [emptyClues];
    const maxClueStates = 64;
    let clueStateSpaceTruncated = false;
    while (clueQueue.length > 0) {
      const baseClues = clueQueue.shift()!;
      for (const reqId of candidateRequestStates) {
        const probeState: SortieState = {
          label: reqId ? `REQUEST:${reqId}` : 'BASE',
          initialClues: baseClues,
          activeRequestId: reqId,
        };
        const nodes = exploreReachableInState(probeState);
        for (const { tileId, keys, clues } of nodes.values()) {
          reachableAcrossAllValidStates.add(tileId);
          for (const k of keys) obtainableKeys.add(k);
          for (const c of clues) obtainableClues.add(c);
          const tile = byId.get(tileId);
          const canReturnToBaseHere = Boolean(
            tile && (tile.role === 'EXIT' || (tile.role === 'BOSS' && bossCanAutoReturn(probeState, keys, clues))),
          );
          if (canReturnToBaseHere && hasClueGate) {
            const sig = setSignature(clues);
            if (!carryableClueSets.has(sig)) {
              if (carryableClueSets.size < maxClueStates) {
                carryableClueSets.set(sig, clues);
                clueQueue.push(clues);
              } else {
                clueStateSpaceTruncated = true;
              }
            }
          }
        }
      }
    }
    if (clueStateSpaceTruncated) {
      err(
        'CLUE_STATE_SPACE_TRUNCATED',
        `Carryable clue state combinations exceeded the verification limit (${maxClueStates}); verification is incomplete and cannot pass.`,
      );
    }

    for (const keyId of allRequiredKeys) {
      if (!obtainableKeys.has(keyId)) {
        const lockedTiles = validTiles.filter(t => t.unlockCondition?.kind === 'KEY' && t.unlockCondition.keyId === keyId).map(t => t.id);
        err('KEY_SELF_LOCK', `Key "${keyId}" cannot be obtained before passing tiles locked by "${keyId}".`, lockedTiles);
      }
    }
    const requiredClues = def.requiredClues ?? 0;
    if (hasClueGate && requiredClues > 0 && obtainableClues.size < requiredClues) {
      err('CLUE_SELF_LOCK', `Only ${obtainableClues.size} clues are reachable before clue-gated tiles, but ${requiredClues} are required.`);
    }

    // Isolated tiles (unreachable under any valid single-sortie state)
    const isolated = validTiles.filter(t => !reachableAcrossAllValidStates.has(t.id)).map(t => t.id);
    if (isolated.length > 0) {
      err('ISOLATED_TILE', `Isolated or unreachable tiles: ${isolated.join(', ')}.`, isolated);
    }
  }

  // 6. Build compatible single-sortie states from every actually carryable starting clue set (never merging mutually exclusive request states!)
  const sortieStates: SortieState[] = [];
  if (entry && !cycleFound) {
    const clueVariants = [...carryableClueSets.entries()].sort((a, b) => a[1].size - b[1].size || a[0].localeCompare(b[0]));
    for (const [sig, clues] of clueVariants) {
      const clueTag = sig ? `CLUES(${sig})` : 'BASE';
      sortieStates.push({ label: clueTag, initialClues: clues, activeRequestId: null });
      for (const requestId of allRequestIds) {
        sortieStates.push({
          label: sig ? `REQUEST:${requestId}:${clueTag}` : `REQUEST:${requestId}`,
          initialClues: clues,
          activeRequestId: requestId,
        });
      }
    }
  }

  // 7. Exact per-sortie dead-end / exit reachability check (with exact heldKeys, heldClues, and activeRequestId!)
  if (entry && !cycleFound) {
    const deadEndIds = new Set<string>();
    for (const state of sortieStates) {
      const reachableNodes = exploreReachableInState(state);
      const canExitMemo = new Map<string, boolean>();
      const checkExitInState = (
        tileId: string,
        keys: ReadonlySet<string>,
        clues: ReadonlySet<string>,
        visiting: Set<string>,
      ): boolean => {
        const nodeKey = nodeSignature(tileId, keys, clues);
        if (canExitMemo.has(nodeKey)) return canExitMemo.get(nodeKey)!;
        if (visiting.has(nodeKey)) return false;
        const tile = byId.get(tileId);
        if (!tile) return false;
        if (tile.role === 'EXIT') { canExitMemo.set(nodeKey, true); return true; }
        if (tile.role === 'BOSS' && bossCanAutoReturn(state, keys, clues)) { canExitMemo.set(nodeKey, true); return true; }
        visiting.add(nodeKey);
        let ok = false;
        if (Array.isArray(tile.next)) {
          for (const nxtId of tile.next) {
            if (typeof nxtId !== 'string') continue;
            const nxt = byId.get(nxtId);
            if (!nxt || !tileAllowedInState(nxt, state, keys, clues)) continue;
            const nextKeys = addTileKey(keys, nxt);
            const nextClues = addTileClue(clues, nxt);
            if (checkExitInState(nxtId, nextKeys, nextClues, visiting)) {
              ok = true;
              break;
            }
          }
        }
        visiting.delete(nodeKey);
        canExitMemo.set(nodeKey, ok);
        return ok;
      };

      for (const { tileId, keys, clues } of reachableNodes.values()) {
        const tile = byId.get(tileId);
        if (!tile || tile.role === 'EXIT' || (tile.role === 'BOSS' && bossReturnsToExit)) continue;
        if (!checkExitInState(tileId, keys, clues, new Set())) {
          deadEndIds.add(tileId);
        }
      }
    }
    if (deadEndIds.size > 0) {
      const deadEnds = [...deadEndIds];
      err('DEAD_END_UNREACHABLE_EXIT', `Tiles cannot reach any EXIT (or BOSS) with the keys/clues/request state available on that sortie: ${deadEnds.join(', ')}.`, deadEnds);
    }
  }

  // 8. Enumerate single-sortie routes per compatible state (tracking exact per-path heldKeys & heldClues, and post-boss exits)
  const earlyMaterialRoutes: AreaBoardRouteSummary[] = [];
  const medicineRoutes: AreaBoardRouteSummary[] = [];
  const bossRoutes: AreaBoardRouteSummary[] = [];
  let entryCanReachExit = false;
  let entryCanReachBoss = false;
  let maxExplorationTilesInSingleSortie = 0;

  const seenRouteKeys = new Set<string>();
  const enumerateStateRoutes = (state: SortieState) => {
    if (!entry) return;
    const startClues = state.initialClues;
    const walk = (
      tileId: string,
      path: string[],
      heldKeys: ReadonlySet<string>,
      heldClues: ReadonlySet<string>,
      passedBoss: boolean,
      expCount: number,
      battles: number,
      rem: number,
      med: number,
      rec: boolean,
      talk: boolean,
      record: boolean,
    ) => {
      const tile = byId.get(tileId);
      if (!tile) return;
      const currentKeys = addTileKey(heldKeys, tile);
      const currentClues = addTileClue(heldClues, tile);
      const nextExp = expCount + (tile.role === 'EXPLORATION' ? 1 : 0);
      const nextBattles = battles + (tile.role === 'EXPLORATION' && tile.event?.kind === 'BATTLE' ? 1 : 0);
      const reward = tile.event?.kind === 'SUPPLIES' ? tile.event.rewardRef : undefined;
      const nextRem = rem + (reward?.item === 'REMNANT' ? reward.quantity : 0);
      const nextMed = med + (reward?.item === 'MEDICINE' ? reward.quantity : 0);
      const nextRec = rec || tile.event?.kind === 'RECOVERY';
      const nextTalk = talk || tile.event?.kind === 'TALK';
      const nextRecord = record || tile.event?.kind === 'RECORD';

      if (nextExp > maxExplorationTilesInSingleSortie) {
        maxExplorationTilesInSingleSortie = nextExp;
      }

      if (tile.role === 'EXIT') {
        entryCanReachExit = true;
        if (!passedBoss) {
          const routeKey = `EXIT:${path.join('>')}`;
          if (!seenRouteKeys.has(routeKey)) {
            seenRouteKeys.add(routeKey);
            const summary: AreaBoardRouteSummary = {
              stateLabel: state.label,
              tileIds: [...path],
              explorationTileCount: nextExp,
              battleCount: nextBattles,
              supplies: { REMNANT: nextRem, MEDICINE: nextMed },
              hasRecovery: nextRec,
              hasTalk: nextTalk,
              hasRecord: nextRecord,
              endsAt: 'EXIT',
            };
            if (nextRem > 0) earlyMaterialRoutes.push(summary);
            if (nextMed > 0) medicineRoutes.push(summary);
          }
        }
        return;
      }

      if (tile.role === 'BOSS') {
        entryCanReachBoss = true;
        if (bossCanAutoReturn(state, currentKeys, currentClues)) entryCanReachExit = true;
        const routeKey = `BOSS:${path.join('>')}`;
        if (!seenRouteKeys.has(routeKey)) {
          seenRouteKeys.add(routeKey);
          bossRoutes.push({
            stateLabel: state.label,
            tileIds: [...path],
            explorationTileCount: nextExp,
            battleCount: nextBattles,
            supplies: { REMNANT: nextRem, MEDICINE: nextMed },
            hasRecovery: nextRec,
            hasTalk: nextTalk,
            hasRecord: nextRecord,
            endsAt: 'BOSS',
          });
        }
        if (bossReturnsToExit) return;
      }

      if (!Array.isArray(tile.next)) return;
      const nextPassedBoss = passedBoss || tile.role === 'BOSS';
      for (const nxtId of tile.next) {
        if (typeof nxtId !== 'string') continue;
        const nxt = byId.get(nxtId);
        if (!nxt || !tileAllowedInState(nxt, state, currentKeys, currentClues) || path.includes(nxtId)) continue;
        walk(nxtId, [...path, nxtId], currentKeys, currentClues, nextPassedBoss, nextExp, nextBattles, nextRem, nextMed, nextRec, nextTalk, nextRecord);
      }
    };
    walk(entry.id, [entry.id], new Set<string>(), startClues, false, 0, 0, 0, 0, false, false, false);
  };

  if (entry && !cycleFound) {
    for (const state of sortieStates) enumerateStateRoutes(state);
    if (!entryCanReachExit) {
      err('ENTRY_CANNOT_REACH_EXIT', 'No valid route exists from ENTRY to any EXIT tile.');
    }
    if (!entryCanReachBoss) {
      err('ENTRY_CANNOT_REACH_BOSS', 'No valid route exists from ENTRY to any BOSS tile.');
    }
  }

  // 9. Distinct branch analysis (count forks whose outgoing branches lead to distinct outcome signature sets)
  let distinctBranchCount = 0;
  if (entry && !cycleFound && sortieStates.length > 0) {
    const baseStates = sortieStates.filter(s => s.activeRequestId === null);
    const evalState = baseStates.reduce((best, cur) => (cur.initialClues.size > best.initialClues.size ? cur : best), baseStates[0] ?? sortieStates[0]);
    const evalReachable = exploreReachableInState(evalState);
    const subtreeOutcomes = new Map<string, Set<string>>();
    const collectOutcomes = (id: string, keys: ReadonlySet<string>, clues: ReadonlySet<string>): Set<string> => {
      const memoKey = nodeSignature(id, keys, clues);
      if (subtreeOutcomes.has(memoKey)) return subtreeOutcomes.get(memoKey)!;
      const tile = byId.get(id);
      const set = new Set<string>();
      if (!tile || !tileAllowedInState(tile, evalState, keys, clues)) return set;
      const nextKeys = addTileKey(keys, tile);
      const nextClues = addTileClue(clues, tile);
      set.add(outcomeSignature(tile));
      if (tile.role !== 'EXIT' && !(tile.role === 'BOSS' && bossReturnsToExit) && Array.isArray(tile.next)) {
        for (const nxtId of tile.next) {
          if (typeof nxtId !== 'string') continue;
          for (const sig of collectOutcomes(nxtId, nextKeys, nextClues)) set.add(sig);
        }
      }
      subtreeOutcomes.set(memoKey, set);
      return set;
    };

    const countedForkTiles = new Set<string>();
    for (const { tileId, keys, clues } of evalReachable.values()) {
      if (countedForkTiles.has(tileId)) continue;
      const tile = byId.get(tileId);
      if (!tile || !Array.isArray(tile.next)) continue;
      const activeNext = tile.next.filter((id: string) => {
        if (typeof id !== 'string') return false;
        const nxt = byId.get(id);
        return Boolean(nxt && tileAllowedInState(nxt, evalState, keys, clues));
      });
      if (activeNext.length < 2) continue;
      const branchSigs = new Set<string>();
      for (const nxtId of activeNext) {
        const sig = [...collectOutcomes(nxtId, keys, clues)].sort().join('|');
        branchSigs.add(sig);
      }
      if (branchSigs.size >= 2) {
        countedForkTiles.add(tileId);
        distinctBranchCount++;
      }
    }
  }

  // 10. Consecutive quiet pass-throughs
  const consecutiveQuietPassThroughs: [string, string][] = [];
  for (const tile of validTiles) {
    if (!isQuietPassThrough(tile) || !Array.isArray(tile.next)) continue;
    for (const nxtId of tile.next) {
      if (typeof nxtId !== 'string') continue;
      const nxt = byId.get(nxtId);
      if (nxt && isQuietPassThrough(nxt)) {
        consecutiveQuietPassThroughs.push([tile.id, nxt.id]);
      }
    }
  }

  // 11. Mandatory battles before boss
  const minBattlesOnAnyBossPath = bossRoutes.length > 0
    ? Math.min(...bossRoutes.map(r => r.battleCount))
    : null;
  const requiredBattleTileIds = new Set(validTiles.filter(t => t.requiredBattle).map(t => t.id));
  const bossPathSkipsRequiredBattle = bossRoutes.some(route => {
    if (route.battleCount === 0) return true;
    if (requiredBattleTileIds.size > 0) {
      return !route.tileIds.some(id => requiredBattleTileIds.has(id));
    }
    return false;
  });
  const mandatoryBattlesBeforeBoss = {
    minBattlesOnAnyBossPath,
    bypassable: bossRoutes.length === 0 ? true : bossPathSkipsRequiredBattle,
  };

  const routeMin = (list: readonly AreaBoardRouteSummary[]) => list.length ? Math.min(...list.map(r => r.explorationTileCount)) : null;
  const routeMax = (list: readonly AreaBoardRouteSummary[]) => list.length ? Math.max(...list.map(r => r.explorationTileCount)) : null;
  const shortestMaterialExplorationTiles = routeMin(earlyMaterialRoutes);
  const longestMaterialExplorationTiles = routeMax(earlyMaterialRoutes);
  const shortestMedicineExplorationTiles = routeMin(medicineRoutes);
  const longestMedicineExplorationTiles = routeMax(medicineRoutes);
  const shortestBossExplorationTiles = routeMin(bossRoutes);
  const longestBossExplorationTiles = routeMax(bossRoutes);

  // 12. Standard area quality checks (only enforced under STANDARD_AREA profile)
  const S = NECROMANCE_STANDARD_AREA_BOARD_STANDARDS;
  if (profile === 'STANDARD_AREA') {
    if (explorationTiles.length < S.minExplorationTiles) {
      err(
        'EXPLORATION_TILES_TOO_FEW',
        `Exploration tile count is ${explorationTiles.length}, below standard minimum ${S.minExplorationTiles}.`,
      );
    }
    if (explorationTiles.length > S.maxExplorationTiles) {
      err(
        'EXPLORATION_TILES_TOO_MANY',
        `Exploration tile count is ${explorationTiles.length}, above standard maximum ${S.maxExplorationTiles}.`,
      );
    }
    if (distinctBranchCount < S.minDistinctBranches) {
      err(
        'INSUFFICIENT_DISTINCT_BRANCHES',
        `Distinct outcome branch count is ${distinctBranchCount}, below standard minimum ${S.minDistinctBranches}.`,
      );
    }
    if (consecutiveQuietPassThroughs.length > 0) {
      err(
        'CONSECUTIVE_QUIET_PASS_THROUGH',
        `Consecutive quiet pass-through tiles found: ${consecutiveQuietPassThroughs.map(([a, b]) => `${a}->${b}`).join(', ')}.`,
        consecutiveQuietPassThroughs.flat(),
      );
    }
    if (S.requireMandatoryBattleBeforeBoss && mandatoryBattlesBeforeBoss.bypassable) {
      err(
        'REQUIRED_BATTLE_BYPASSABLE',
        'A route to BOSS bypasses mandatory combat before the boss.',
      );
    }
    if (earlyMaterialRoutes.length < S.minMaterialRoutes) {
      err(
        'MISSING_MATERIAL_ROUTE',
        `Area provides ${earlyMaterialRoutes.length} returnable material (REMNANT) routes, below standard minimum ${S.minMaterialRoutes}.`,
      );
    }
    if (medicineRoutes.length < S.minMedicineRoutes) {
      err(
        'MISSING_MEDICINE_ROUTE',
        `Area provides ${medicineRoutes.length} returnable medicine (MEDICINE) routes, below standard minimum ${S.minMedicineRoutes}.`,
      );
    }
    if (shortestBossExplorationTiles !== null && shortestBossExplorationTiles < S.minBossPathExplorationTiles) {
      err(
        'BOSS_PATH_TOO_SHORT',
        `Shortest boss path has ${shortestBossExplorationTiles} exploration tiles, below standard minimum ${S.minBossPathExplorationTiles}.`,
      );
    }
    if (longestBossExplorationTiles !== null && longestBossExplorationTiles > S.maxBossPathExplorationTiles) {
      err(
        'BOSS_PATH_TOO_LONG',
        `Longest boss path has ${longestBossExplorationTiles} exploration tiles, above standard maximum ${S.maxBossPathExplorationTiles}.`,
      );
    }
    if (shortestMaterialExplorationTiles !== null && shortestMaterialExplorationTiles < S.minEarlyCollectionExplorationTiles) {
      err(
        'EARLY_COLLECTION_PATH_TOO_SHORT',
        `Shortest material collection path has ${shortestMaterialExplorationTiles} exploration tiles, below standard minimum ${S.minEarlyCollectionExplorationTiles}.`,
      );
    }
    if (shortestMaterialExplorationTiles !== null && shortestMaterialExplorationTiles > S.maxEarlyCollectionExplorationTiles) {
      err(
        'EARLY_COLLECTION_PATH_TOO_LONG',
        `Shortest material collection path has ${shortestMaterialExplorationTiles} exploration tiles, above standard maximum ${S.maxEarlyCollectionExplorationTiles}.`,
      );
    }
    if (maxExplorationTilesInSingleSortie < S.minMaxSortieExplorationTiles) {
      err(
        'MAX_SORTIE_EXPLORATION_TOO_SHORT',
        `Max exploration tiles in a single sortie is ${maxExplorationTilesInSingleSortie}, below standard minimum ${S.minMaxSortieExplorationTiles}.`,
      );
    }
    if (S.requireRevisitForFullExploration && explorationTiles.length > 0 && maxExplorationTilesInSingleSortie >= explorationTiles.length) {
      err(
        'SINGLE_SORTIE_COVERS_ALL_EXPLORATION',
        `A single sortie can visit all ${explorationTiles.length} exploration tiles; revisit differentiation is missing.`,
      );
    }
  }

  if (profile !== 'STANDARD_AREA' && profile !== 'LEGACY_COMPAT') {
    const limits = NECROMANCE_BOSS_AREA_BOARD_STANDARDS[profile];
    for (const [kind, count, min, max] of [
      ['TOTAL', validTiles.length, limits.minTotalTiles, limits.maxTotalTiles],
      ['EXPLORATION', explorationTiles.length, limits.minExplorationTiles, limits.maxExplorationTiles],
    ] as const) {
      if (count < min) err(`${kind}_TILES_TOO_FEW`, `${profile} requires at least ${min} ${kind.toLowerCase()} tiles; found ${count}.`);
      if (count > max) err(`${kind}_TILES_TOO_MANY`, `${profile} allows at most ${max} ${kind.toLowerCase()} tiles; found ${count}.`);
    }
    for (const boss of bossTiles) {
      const condition = boss.unlockCondition;
      const hasClueGate = condition?.kind === 'CLUES' && Number.isSafeInteger(condition.count) && condition.count > 0;
      const hasKeyGate = condition?.kind === 'KEY' && typeof condition.keyId === 'string' && condition.keyId.trim().length > 0;
      if (!hasClueGate && !hasKeyGate) {
        err('INVALID_BOSS_UNLOCK', 'The boss must use a positive CLUES threshold or an existing KEY gate.', [boss.id]);
      }
    }
  }

  return {
    valid: diagnostics.every(d => d.severity !== 'ERROR'),
    profile,
    contractVersion: NECROMANCE_AREA_BOARD_CONTRACT_VERSION,
    standardsVersion: S.version,
    areaId,
    boardVersion,
    counts: {
      totalTiles: validTiles.length,
      baseTiles: validTiles.length - requestTiles.length,
      explorationTiles: explorationTiles.length,
      entryTiles: entryTiles.length,
      exitTiles: exitTiles.length,
      bossTiles: bossTiles.length,
      requestTiles: requestTiles.length,
    },
    routes: {
      earlyMaterialRoutes,
      medicineRoutes,
      bossRoutes,
      shortestMaterialExplorationTiles,
      longestMaterialExplorationTiles,
      shortestMedicineExplorationTiles,
      longestMedicineExplorationTiles,
      shortestBossExplorationTiles,
      longestBossExplorationTiles,
    },
    distinctBranchCount,
    maxExplorationTilesInSingleSortie,
    consecutiveQuietPassThroughs,
    mandatoryBattlesBeforeBoss,
    diagnostics,
  };
}

function toAreaBoardEvent(
  event: OpeningDistrictEvent | undefined,
  supply?: { readonly item: 'REMNANT' | 'MEDICINE'; readonly quantity: number },
): AreaBoardTileEvent | undefined {
  if (!event) return undefined;
  if (event.kind === 'SUPPLIES') {
    return { kind: 'SUPPLIES', label: event.label, ...(supply ? { rewardRef: supply } : {}) };
  }
  return event;
}

function requestBoardTilesFor(requests: readonly typeof openingBoardRequests[number][]): AreaBoardTileDefinition[] {
  return requests.flatMap((req): AreaBoardTileDefinition[] => {
    if ('treasureTileId' in req) {
      return [
        {
          id: req.tileId,
          label: req.tile.label,
          role: 'REQUEST' as const,
          siteId: req.tile.siteId,
          row: req.tile.row,
          x: req.tile.x,
          next: [...req.tile.next],
          unlockCondition: { kind: 'REQUEST' as const, requestId: req.id },
          event: req.sidePathEvent,
        } satisfies AreaBoardTileDefinition,
        {
          id: req.treasureTileId,
          label: req.treasureTile.label,
          role: 'REQUEST' as const,
          siteId: req.treasureTile.siteId,
          row: req.treasureTile.row,
          x: req.treasureTile.x,
          next: [...req.treasureTile.next],
          unlockCondition: { kind: 'REQUEST' as const, requestId: req.id },
          event: { ...req.treasureEvent, rewardRef: req.supply },
        } satisfies AreaBoardTileDefinition,
      ];
    }
    return [{
      id: req.tileId,
      label: req.tile.label,
      role: 'REQUEST' as const,
      siteId: req.tile.siteId,
      row: req.tile.row,
      x: req.tile.x,
      next: [...req.tile.next],
      unlockCondition: { kind: 'REQUEST' as const, requestId: req.id },
      event: { kind: 'BATTLE' as const, encounterId: req.encounter.id },
    } satisfies AreaBoardTileDefinition];
  });
}

function attachRequestEntryEdges(
  tiles: readonly AreaBoardTileDefinition[],
  requests: readonly typeof openingBoardRequests[number][],
): AreaBoardTileDefinition[] {
  return tiles.map(tile => {
    const extraNext: string[] = [];
    for (const req of requests) {
      if (req.entryFrom === tile.id && !tile.next.includes(req.tileId) && !extraNext.includes(req.tileId)) {
        extraNext.push(req.tileId);
      }
    }
    return extraNext.length > 0 ? { ...tile, next: [...tile.next, ...extraNext] } : tile;
  });
}

function parseAreaBoardMajor(boardVersion: string): number {
  const match = /^NB-AREA-BOARD-(\d+)\.0\.0$/.exec(boardVersion);
  return match ? Number.parseInt(match[1], 10) : 1;
}

type StandardAreaBoardRuleInput = {
  readonly id: string;
  readonly label: string;
  readonly entrySiteId: string;
  readonly entryTileId: string;
  readonly exitTileId: string;
  readonly bossTileId: string;
  readonly requiresFact?: string;
  readonly requiredClues?: number;
  readonly tiles: Readonly<Record<string, {
    readonly label: string;
    readonly siteId: string;
    readonly row: number;
    readonly x: number;
    readonly next: readonly string[];
    readonly unlockCondition?: AreaBoardUnlockCondition;
    readonly grantsClue?: string;
    readonly grantsKey?: string;
    readonly requiredBattle?: boolean;
  }>>;
  readonly events: Partial<Record<string, OpeningDistrictEvent>>;
  readonly supplies: Partial<Record<string, AreaBoardSupplyRewardRef>>;
  readonly encounters: AreaBoardDefinition['encounters'];
};

function buildStandardAreaBoardDefinition(
  rules: StandardAreaBoardRuleInput,
  boardVersion: string,
): AreaBoardDefinition {
  const targetMajor = parseAreaBoardMajor(boardVersion);
  const areaRequests = openingBoardRequests.filter(req =>
    req.areaId === rules.id &&
    parseAreaBoardMajor(req.boardVersion) <= targetMajor,
  );
  const baseTiles: AreaBoardTileDefinition[] = Object.entries(rules.tiles).map(([id, tile]) => {
    const req = areaRequests.find(r => r.tileId === id || ('treasureTileId' in r && r.treasureTileId === id));
    const role: AreaBoardTileRole =
      req ? 'REQUEST' :
      id === rules.entryTileId ? 'ENTRY' :
      id === rules.exitTileId ? 'EXIT' :
      id === rules.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      rules.events[id],
      rules.supplies[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...(req ? { unlockCondition: { kind: 'REQUEST' as const, requestId: req.id } } : (tile.unlockCondition ? { unlockCondition: tile.unlockCondition } : {})),
      ...(tile.grantsClue ? { grantsClue: tile.grantsClue } : {}),
      ...(tile.grantsKey ? { grantsKey: tile.grantsKey } : {}),
      ...(tile.requiredBattle ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  });
  const existingTileIds = new Set(baseTiles.map(t => t.id));
  const missingRequestTiles = requestBoardTilesFor(areaRequests).filter(t => !existingTileIds.has(t.id));
  return {
    areaId: rules.id,
    boardVersion,
    label: rules.label,
    depth: 1,
    entrySiteId: rules.entrySiteId,
    ...(rules.requiresFact !== undefined ? { requiresFact: rules.requiresFact } : {}),
    requiredClues: rules.requiredClues ?? 0,
    bossDefeatReturnsToExit: true,
    tiles: attachRequestEntryEdges([...baseTiles, ...missingRequestTiles], areaRequests),
    encounters: rules.encounters,
  };
}

function buildCollapsedRoadBoardDefinition(boardVersion: string): AreaBoardDefinition {
  const targetMajor = parseAreaBoardMajor(boardVersion);
  const areaRequests = openingBoardRequests.filter(req =>
    req.areaId === 'COLLAPSED_ROAD' &&
    parseAreaBoardMajor(req.boardVersion) <= targetMajor,
  );
  const baseTiles: AreaBoardTileDefinition[] = Object.entries(necromanceOpeningBoardRules.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === 'entry' ? 'ENTRY' : id === 'exit' ? 'EXIT' : id === 'deepest' ? 'BOSS' : 'EXPLORATION';
    const event = id === 'wolf'
      ? { kind: 'BATTLE' as const, encounterId: 'NBO_ENCOUNTER_FIRST' }
      : id === 'deepest'
        ? { kind: 'BATTLE' as const, encounterId: 'NBO_ENCOUNTER_GUARDIAN' }
        : toAreaBoardEvent(
            (necromanceDistrictDiscoveryRules.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
            (necromanceDistrictDiscoveryRules.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
          );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next] as string[],
      ...(id === 'deepest' ? { unlockCondition: { kind: 'CLUES' as const, count: necromanceOpeningBoardRules.requiredClues } } : {}),
      ...('clue' in tile && tile.clue ? { grantsClue: tile.clue } : {}),
      ...(id === 'wolf' ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  });
  return {
    areaId: 'COLLAPSED_ROAD',
    boardVersion,
    label: '崩落街道',
    depth: 1,
    entrySiteId: 'D1_ENTRY',
    requiredClues: necromanceOpeningBoardRules.requiredClues,
    bossDefeatReturnsToExit: true,
    tiles: attachRequestEntryEdges([...baseTiles, ...requestBoardTilesFor(areaRequests)], areaRequests),
  };
}

export const necromanceCollapsedRoadBoardDefinition: AreaBoardDefinition = buildCollapsedRoadBoardDefinition(
  NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION,
);

export const necromanceCollapsedRoadBoardDefinitionV2: AreaBoardDefinition = buildCollapsedRoadBoardDefinition(
  NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
);

export const necromanceOldSluiceBoardDefinitionV1: AreaBoardDefinition = {
  areaId: necromanceOldSluiceAreaRules.id,
  boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION,
  label: necromanceOldSluiceAreaRules.label,
  depth: 1,
  entrySiteId: necromanceOldSluiceAreaRules.entrySiteId,
  requiresFact: necromanceOldSluiceAreaRules.requiresFact,
  requiredClues: 0,
  bossDefeatReturnsToExit: true,
  tiles: Object.entries(necromanceOldSluiceAreaRules.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === necromanceOldSluiceAreaRules.entryTileId ? 'ENTRY' :
      id === necromanceOldSluiceAreaRules.exitTileId ? 'EXIT' :
      id === necromanceOldSluiceAreaRules.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      (necromanceOldSluiceAreaRules.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
      (necromanceOldSluiceAreaRules.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...(id === 'sluice_patrol' ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  }),
  encounters: necromanceOldSluiceAreaRules.encounters,
};

export const necromanceOldSluiceBoardDefinitionV2: AreaBoardDefinition = {
  areaId: necromanceOldSluiceAreaRulesV2.id,
  boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION,
  label: necromanceOldSluiceAreaRulesV2.label,
  depth: 1,
  entrySiteId: necromanceOldSluiceAreaRulesV2.entrySiteId,
  requiresFact: necromanceOldSluiceAreaRulesV2.requiresFact,
  requiredClues: 0,
  bossDefeatReturnsToExit: true,
  tiles: Object.entries(necromanceOldSluiceAreaRulesV2.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === necromanceOldSluiceAreaRulesV2.entryTileId ? 'ENTRY' :
      id === necromanceOldSluiceAreaRulesV2.exitTileId ? 'EXIT' :
      id === necromanceOldSluiceAreaRulesV2.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      (necromanceOldSluiceAreaRulesV2.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
      (necromanceOldSluiceAreaRulesV2.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...('requiredBattle' in tile && tile.requiredBattle ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  }),
  encounters: necromanceOldSluiceAreaRulesV2.encounters,
};

export const necromanceOldSluiceBoardDefinitionV3: AreaBoardDefinition = buildStandardAreaBoardDefinition(
  necromanceOldSluiceAreaRulesV3,
  NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
);

export const necromanceOldTownGuardhouseBoardDefinition: AreaBoardDefinition = {
  areaId: necromanceOldTownGuardhouseAreaRules.id,
  boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION,
  label: necromanceOldTownGuardhouseAreaRules.label,
  depth: 1,
  entrySiteId: necromanceOldTownGuardhouseAreaRules.entrySiteId,
  requiresFact: necromanceOldTownGuardhouseAreaRules.requiresFact,
  requiredClues: 0,
  bossDefeatReturnsToExit: true,
  tiles: Object.entries(necromanceOldTownGuardhouseAreaRules.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === necromanceOldTownGuardhouseAreaRules.entryTileId ? 'ENTRY' :
      id === necromanceOldTownGuardhouseAreaRules.exitTileId ? 'EXIT' :
      id === necromanceOldTownGuardhouseAreaRules.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      (necromanceOldTownGuardhouseAreaRules.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
      (necromanceOldTownGuardhouseAreaRules.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...('requiredBattle' in tile && tile.requiredBattle ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  }),
  encounters: necromanceOldTownGuardhouseAreaRules.encounters,
};

export const necromanceBellTowerRuinsBoardDefinition: AreaBoardDefinition = {
  areaId: necromanceBellTowerRuinsAreaRules.id,
  boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION,
  label: necromanceBellTowerRuinsAreaRules.label,
  depth: 1,
  entrySiteId: necromanceBellTowerRuinsAreaRules.entrySiteId,
  requiresFact: necromanceBellTowerRuinsAreaRules.requiresFact,
  requiredClues: necromanceBellTowerRuinsAreaRules.requiredClues,
  bossDefeatReturnsToExit: true,
  tiles: Object.entries(necromanceBellTowerRuinsAreaRules.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === necromanceBellTowerRuinsAreaRules.entryTileId ? 'ENTRY' :
      id === necromanceBellTowerRuinsAreaRules.exitTileId ? 'EXIT' :
      id === necromanceBellTowerRuinsAreaRules.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      (necromanceBellTowerRuinsAreaRules.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
      (necromanceBellTowerRuinsAreaRules.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...('unlockCondition' in tile && tile.unlockCondition ? { unlockCondition: tile.unlockCondition } : {}),
      ...('grantsClue' in tile && tile.grantsClue ? { grantsClue: tile.grantsClue } : {}),
      ...('grantsKey' in tile && tile.grantsKey ? { grantsKey: tile.grantsKey } : {}),
      ...('requiredBattle' in tile && tile.requiredBattle ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  }),
  encounters: necromanceBellTowerRuinsAreaRules.encounters,
};

export const necromanceCollapsedBarracksBoardDefinition: AreaBoardDefinition = {
  areaId: necromanceCollapsedBarracksAreaRules.id,
  boardVersion: NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION,
  label: necromanceCollapsedBarracksAreaRules.label,
  depth: 1,
  entrySiteId: necromanceCollapsedBarracksAreaRules.entrySiteId,
  requiresFact: necromanceCollapsedBarracksAreaRules.requiresFact,
  requiredClues: necromanceCollapsedBarracksAreaRules.requiredClues,
  bossDefeatReturnsToExit: true,
  tiles: Object.entries(necromanceCollapsedBarracksAreaRules.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === necromanceCollapsedBarracksAreaRules.entryTileId ? 'ENTRY' :
      id === necromanceCollapsedBarracksAreaRules.exitTileId ? 'EXIT' :
      id === necromanceCollapsedBarracksAreaRules.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      (necromanceCollapsedBarracksAreaRules.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
      (necromanceCollapsedBarracksAreaRules.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...('unlockCondition' in tile && tile.unlockCondition ? { unlockCondition: tile.unlockCondition } : {}),
      ...('grantsClue' in tile && tile.grantsClue ? { grantsClue: tile.grantsClue } : {}),
      ...('requiredBattle' in tile && tile.requiredBattle ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  }),
  encounters: necromanceCollapsedBarracksAreaRules.encounters,
};

export const necromanceInnerOssuaryBoardDefinition: AreaBoardDefinition = {
  areaId: necromanceInnerOssuaryAreaRules.id,
  boardVersion: NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION,
  label: necromanceInnerOssuaryAreaRules.label,
  depth: 1,
  entrySiteId: necromanceInnerOssuaryAreaRules.entrySiteId,
  requiresFact: necromanceInnerOssuaryAreaRules.requiresFact,
  requiredClues: necromanceInnerOssuaryAreaRules.requiredClues,
  bossDefeatReturnsToExit: true,
  tiles: Object.entries(necromanceInnerOssuaryAreaRules.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === necromanceInnerOssuaryAreaRules.entryTileId ? 'ENTRY' :
      id === necromanceInnerOssuaryAreaRules.exitTileId ? 'EXIT' :
      id === necromanceInnerOssuaryAreaRules.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      (necromanceInnerOssuaryAreaRules.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
      (necromanceInnerOssuaryAreaRules.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...('unlockCondition' in tile && tile.unlockCondition ? { unlockCondition: tile.unlockCondition } : {}),
      ...('grantsClue' in tile && tile.grantsClue ? { grantsClue: tile.grantsClue } : {}),
      ...('requiredBattle' in tile && tile.requiredBattle ? { requiredBattle: true } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  }),
  encounters: necromanceInnerOssuaryAreaRules.encounters,
};

export const necromanceExecutionHallBoardDefinition: AreaBoardDefinition = {
  areaId: necromanceExecutionHallAreaRules.id,
  boardVersion: NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION,
  label: necromanceExecutionHallAreaRules.label,
  depth: 1,
  entrySiteId: necromanceExecutionHallAreaRules.entrySiteId,
  requiresFact: necromanceExecutionHallAreaRules.requiresFact,
  requiredClues: necromanceExecutionHallAreaRules.requiredClues,
  bossDefeatReturnsToExit: true,
  tiles: Object.entries(necromanceExecutionHallAreaRules.tiles).map(([id, tile]) => {
    const role: AreaBoardTileRole =
      id === necromanceExecutionHallAreaRules.entryTileId ? 'ENTRY' :
      id === necromanceExecutionHallAreaRules.exitTileId ? 'EXIT' :
      id === necromanceExecutionHallAreaRules.bossTileId ? 'BOSS' : 'EXPLORATION';
    const event = toAreaBoardEvent(
      (necromanceExecutionHallAreaRules.events as Partial<Record<string, OpeningDistrictEvent>>)[id],
      (necromanceExecutionHallAreaRules.supplies as Partial<Record<string, AreaBoardSupplyRewardRef>>)[id],
    );
    return {
      id,
      label: tile.label,
      role,
      siteId: tile.siteId,
      row: tile.row,
      x: tile.x,
      next: [...tile.next],
      ...('unlockCondition' in tile && tile.unlockCondition ? { unlockCondition: tile.unlockCondition } : {}),
      ...('grantsKey' in tile && tile.grantsKey ? { grantsKey: tile.grantsKey } : {}),
      ...(event ? { event } : {}),
    } satisfies AreaBoardTileDefinition;
  }),
  encounters: necromanceExecutionHallAreaRules.encounters,
};

export const necromanceOldTownGuardhouseBoardDefinitionV2: AreaBoardDefinition = buildStandardAreaBoardDefinition(
  necromanceOldTownGuardhouseAreaRulesV2,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION,
);

export const necromanceOldTownGuardhouseBoardDefinitionV3: AreaBoardDefinition = buildStandardAreaBoardDefinition(
  necromanceOldTownGuardhouseAreaRulesV3,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION,
);

export const necromanceBellTowerRuinsBoardDefinitionV2: AreaBoardDefinition = buildStandardAreaBoardDefinition(
  necromanceBellTowerRuinsAreaRulesV2,
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION,
);

export function getRegisteredAreaBoardDefinitions(): readonly AreaBoardDefinition[] {
  return structuredClone([
    necromanceCollapsedRoadBoardDefinition,
    necromanceCollapsedRoadBoardDefinitionV2,
    necromanceOldSluiceBoardDefinitionV1,
    necromanceOldSluiceBoardDefinitionV2,
    necromanceOldSluiceBoardDefinitionV3,
    necromanceOldTownGuardhouseBoardDefinition,
    necromanceBellTowerRuinsBoardDefinition,
    necromanceCollapsedBarracksBoardDefinition,
    necromanceInnerOssuaryBoardDefinition,
    necromanceExecutionHallBoardDefinition,
    necromanceOldTownGuardhouseBoardDefinitionV2,
    necromanceOldTownGuardhouseBoardDefinitionV3,
    necromanceBellTowerRuinsBoardDefinitionV2,
  ]);
}

export function getAreaBoardContractSnapshot() {
  return structuredClone({
    contractVersion: NECROMANCE_AREA_BOARD_CONTRACT_VERSION,
    standards: NECROMANCE_STANDARD_AREA_BOARD_STANDARDS,
    bossProfileStandards: NECROMANCE_BOSS_AREA_BOARD_STANDARDS,
    registeredBoards: [
      necromanceCollapsedRoadBoardDefinition,
      necromanceCollapsedRoadBoardDefinitionV2,
      necromanceOldSluiceBoardDefinitionV1,
      necromanceOldSluiceBoardDefinitionV2,
      necromanceOldSluiceBoardDefinitionV3,
      necromanceOldTownGuardhouseBoardDefinition,
      necromanceBellTowerRuinsBoardDefinition,
      necromanceCollapsedBarracksBoardDefinition,
      necromanceInnerOssuaryBoardDefinition,
      necromanceExecutionHallBoardDefinition,
      necromanceOldTownGuardhouseBoardDefinitionV2,
      necromanceOldTownGuardhouseBoardDefinitionV3,
      necromanceBellTowerRuinsBoardDefinitionV2,
    ],
  });
}
