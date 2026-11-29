import {
  NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION,
  NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION,
  necromanceDistrictDiscoveryRules,
  necromanceOldSluiceAreaRules,
  necromanceOldSluiceAreaRulesV2,
  necromanceOpeningBoardRules,
  openingBoardRequests,
  openingEncounterDefinition,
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
  readonly speciesId: string;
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

export type AreaBoardValidationProfile = 'STANDARD_AREA' | 'LEGACY_COMPAT';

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
  readonly unlockedClues: boolean;
  readonly activeRequestId: string | null;
  readonly keys: ReadonlySet<string>;
}

const VALID_ROLES: ReadonlySet<string> = new Set(['ENTRY', 'EXPLORATION', 'EXIT', 'BOSS', 'REQUEST']);

function hasRegisteredEncounter(definition: AreaBoardDefinition, encounterId: string): boolean {
  if (definition.encounters && Object.hasOwn(definition.encounters, encounterId)) return true;
  try {
    openingEncounterDefinition(encounterId);
    return true;
  } catch {
    return false;
  }
}

function isQuietPassThrough(tile: AreaBoardTileDefinition): boolean {
  if (tile.role !== 'EXPLORATION') return false;
  if (tile.grantsClue || tile.grantsKey) return false;
  return !tile.event || tile.event.kind === 'QUIET';
}

function tileAllowedInState(tile: AreaBoardTileDefinition, state: SortieState): boolean {
  const cond = tile.unlockCondition;
  if (!cond || cond.kind === 'ALWAYS') return true;
  if (cond.kind === 'CLUES') return state.unlockedClues;
  if (cond.kind === 'REQUEST') return state.activeRequestId === cond.requestId;
  if (cond.kind === 'KEY') return state.keys.has(cond.keyId);
  return false;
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
  const tiles = Array.isArray(def.tiles) ? def.tiles : [];

  // 1. Tile ID uniqueness, coordinates, roles, encounter/reward references
  const byId = new Map<string, AreaBoardTileDefinition>();
  const duplicateIds = new Set<string>();
  for (const tile of tiles) {
    if (!tile || typeof tile !== 'object' || typeof tile.id !== 'string' || !tile.id) {
      err('INVALID_TILE', 'Each tile must have a non-empty string id.');
      continue;
    }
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
    if (tile.event?.kind === 'BATTLE') {
      if (!tile.event.encounterId || !hasRegisteredEncounter(def, tile.event.encounterId)) {
        err('INVALID_ENCOUNTER_REF', `Tile ${tile.id} references unknown encounter ${String(tile.event.encounterId)}.`, [tile.id]);
      }
    }
    if (tile.event?.kind === 'SUPPLIES') {
      const ref = tile.event.rewardRef;
      if (ref && (!['REMNANT', 'MEDICINE'].includes(ref.item) || !Number.isInteger(ref.quantity) || ref.quantity < 1)) {
        err('INVALID_REWARD_REF', `Tile ${tile.id} has an invalid supply rewardRef.`, [tile.id]);
      }
    }
  }
  for (const dup of duplicateIds) {
    err('DUPLICATE_TILE_ID', `Duplicate tile id: ${dup}.`, [dup]);
  }

  // 2. Role counts
  const entryTiles = tiles.filter(t => t.role === 'ENTRY');
  const exitTiles = tiles.filter(t => t.role === 'EXIT');
  const bossTiles = tiles.filter(t => t.role === 'BOSS');
  const requestTiles = tiles.filter(t => t.role === 'REQUEST');
  const explorationTiles = tiles.filter(t => t.role === 'EXPLORATION');

  if (entryTiles.length === 0) err('MISSING_ENTRY_TILE', 'Area board must define an ENTRY tile.');
  if (entryTiles.length > 1) err('MULTIPLE_ENTRY_TILES', 'Area board must define exactly one ENTRY tile.', entryTiles.map(t => t.id));
  if (exitTiles.length === 0) err('MISSING_EXIT_TILE', 'Area board must define at least one EXIT tile.');
  if (bossTiles.length === 0) err('MISSING_BOSS_TILE', 'Area board must define at least one BOSS tile.');

  // 3. Neighbor references & self-loops
  for (const tile of tiles) {
    if (!Array.isArray(tile.next)) {
      err('INVALID_NEIGHBORS', `Tile ${tile.id} must have a next array.`, [tile.id]);
      continue;
    }
    for (const neighborId of tile.next) {
      if (neighborId === tile.id) {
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
        if (!byId.has(nxt) || nxt === id) continue;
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
  for (const tile of tiles) {
    if (tile?.id && (color.get(tile.id) ?? 0) === 0) dfsCycle(tile.id, [tile.id]);
  }

  // 5. Key & clue self-lock checks (progressive reachability from ENTRY)
  const entry = entryTiles[0];
  const allRequestIds = new Set<string>();
  const allRequiredKeys = new Set<string>();
  let hasClueGate = false;
  for (const tile of tiles) {
    if (tile.unlockCondition?.kind === 'REQUEST') allRequestIds.add(tile.unlockCondition.requestId);
    if (tile.unlockCondition?.kind === 'KEY') allRequiredKeys.add(tile.unlockCondition.keyId);
    if (tile.unlockCondition?.kind === 'CLUES') hasClueGate = true;
  }

  const obtainableKeys = new Set<string>();
  const obtainableClues = new Set<string>();
  const reachableAcrossAllValidStates = new Set<string>();

  if (entry && !cycleFound) {
    // Fixpoint reachability: expand obtainable keys/clues only from tiles reachable WITHOUT those keys/clues yet.
    const requiredClues = def.requiredClues ?? 0;
    let changed = true;
    while (changed) {
      changed = false;
      const queue = [entry.id];
      const visited = new Set<string>([entry.id]);
      while (queue.length > 0) {
        const curId = queue.shift()!;
        const cur = byId.get(curId);
        if (!cur) continue;
        reachableAcrossAllValidStates.add(curId);
        if (cur.grantsKey && !obtainableKeys.has(cur.grantsKey)) {
          obtainableKeys.add(cur.grantsKey);
          changed = true;
        }
        if (cur.grantsClue && !obtainableClues.has(cur.grantsClue)) {
          obtainableClues.add(cur.grantsClue);
          changed = true;
        }
        for (const nxtId of cur.next ?? []) {
          if (visited.has(nxtId)) continue;
          const nxt = byId.get(nxtId);
          if (!nxt) continue;
          const cond = nxt.unlockCondition;
          const allowed =
            !cond ||
            cond.kind === 'ALWAYS' ||
            cond.kind === 'REQUEST' ||
            (cond.kind === 'KEY' && obtainableKeys.has(cond.keyId)) ||
            (cond.kind === 'CLUES' && obtainableClues.size >= cond.count);
          if (allowed) {
            visited.add(nxtId);
            queue.push(nxtId);
          }
        }
      }
    }

    for (const keyId of allRequiredKeys) {
      if (!obtainableKeys.has(keyId)) {
        const lockedTiles = tiles.filter(t => t.unlockCondition?.kind === 'KEY' && t.unlockCondition.keyId === keyId).map(t => t.id);
        err('KEY_SELF_LOCK', `Key "${keyId}" cannot be obtained before passing tiles locked by "${keyId}".`, lockedTiles);
      }
    }
    if (hasClueGate && requiredClues > 0 && obtainableClues.size < requiredClues) {
      err('CLUE_SELF_LOCK', `Only ${obtainableClues.size} clues are reachable before clue-gated tiles, but ${requiredClues} are required.`);
    }

    // Isolated tiles (unreachable under any valid state)
    const isolated = tiles.filter(t => !reachableAcrossAllValidStates.has(t.id)).map(t => t.id);
    if (isolated.length > 0) {
      err('ISOLATED_TILE', `Isolated or unreachable tiles: ${isolated.join(', ')}.`, isolated);
    }
  }

  // 6. Build compatible single-sortie states (never merging mutually exclusive request states!)
  const sortieStates: SortieState[] = [];
  if (entry && !cycleFound) {
    const baseState: SortieState = { label: 'BASE', unlockedClues: !hasClueGate, activeRequestId: null, keys: obtainableKeys };
    sortieStates.push(baseState);
    if (hasClueGate) {
      const requiredClues = def.requiredClues ?? 0;
      if (obtainableClues.size >= requiredClues) {
        sortieStates.push({ label: 'CLUES_UNLOCKED', unlockedClues: true, activeRequestId: null, keys: obtainableKeys });
      }
    }
    for (const requestId of allRequestIds) {
      sortieStates.push({
        label: `REQUEST:${requestId}`,
        unlockedClues: !hasClueGate || obtainableClues.size >= (def.requiredClues ?? 0),
        activeRequestId: requestId,
        keys: obtainableKeys,
      });
    }
  }

  // 7. Dead-end / exit reachability check per reachable tile
  const bossReturnsToExit = def.bossDefeatReturnsToExit !== false;
  if (entry && !cycleFound) {
    const canReachExit = new Map<string, boolean>();
    const checkExit = (id: string, visiting: Set<string>): boolean => {
      if (canReachExit.has(id)) return canReachExit.get(id)!;
      if (visiting.has(id)) return false;
      const tile = byId.get(id);
      if (!tile) return false;
      if (tile.role === 'EXIT') { canReachExit.set(id, true); return true; }
      if (tile.role === 'BOSS') { canReachExit.set(id, bossReturnsToExit); return bossReturnsToExit; }
      visiting.add(id);
      let ok = false;
      for (const nxtId of tile.next ?? []) {
        if (byId.has(nxtId) && reachableAcrossAllValidStates.has(nxtId) && checkExit(nxtId, visiting)) {
          ok = true;
          break;
        }
      }
      visiting.delete(id);
      canReachExit.set(id, ok);
      return ok;
    };

    const deadEnds: string[] = [];
    for (const tile of tiles) {
      if (!reachableAcrossAllValidStates.has(tile.id)) continue;
      if (tile.role === 'EXIT' || tile.role === 'BOSS') continue;
      if (!checkExit(tile.id, new Set())) {
        deadEnds.push(tile.id);
      }
    }
    if (deadEnds.length > 0) {
      err('DEAD_END_UNREACHABLE_EXIT', `Tiles cannot reach any EXIT (or BOSS): ${deadEnds.join(', ')}.`, deadEnds);
    }
  }

  // 8. Enumerate single-sortie routes per compatible state
  const earlyMaterialRoutes: AreaBoardRouteSummary[] = [];
  const medicineRoutes: AreaBoardRouteSummary[] = [];
  const bossRoutes: AreaBoardRouteSummary[] = [];
  let entryCanReachExit = false;
  let entryCanReachBoss = false;
  let maxExplorationTilesInSingleSortie = 0;

  const seenRouteKeys = new Set<string>();
  const enumerateStateRoutes = (state: SortieState) => {
    if (!entry) return;
    const walk = (tileId: string, path: string[], expCount: number, battles: number, rem: number, med: number, rec: boolean, talk: boolean, record: boolean) => {
      const tile = byId.get(tileId);
      if (!tile) return;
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

      if (tile.role === 'EXIT' || tile.role === 'BOSS') {
        if (tile.role === 'EXIT') entryCanReachExit = true;
        if (tile.role === 'BOSS') entryCanReachBoss = true;
        const routeKey = `${tile.role}:${path.join('>')}`;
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
            endsAt: tile.role,
          };
          if (tile.role === 'BOSS') {
            bossRoutes.push(summary);
          } else {
            if (nextRem > 0) earlyMaterialRoutes.push(summary);
            if (nextMed > 0) medicineRoutes.push(summary);
          }
        }
        return;
      }

      for (const nxtId of tile.next ?? []) {
        const nxt = byId.get(nxtId);
        if (!nxt || !tileAllowedInState(nxt, state) || path.includes(nxtId)) continue;
        walk(nxtId, [...path, nxtId], nextExp, nextBattles, nextRem, nextMed, nextRec, nextTalk, nextRecord);
      }
    };
    walk(entry.id, [entry.id], 0, 0, 0, 0, false, false, false);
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
    // Use the richest non-request unlocked state for base branch evaluation
    const evalState = sortieStates.find(s => s.label === 'CLUES_UNLOCKED') ?? sortieStates[0];
    const subtreeOutcomes = new Map<string, Set<string>>();
    const collectOutcomes = (id: string): Set<string> => {
      if (subtreeOutcomes.has(id)) return subtreeOutcomes.get(id)!;
      const tile = byId.get(id);
      const set = new Set<string>();
      if (!tile || !tileAllowedInState(tile, evalState)) return set;
      set.add(outcomeSignature(tile));
      if (tile.role !== 'EXIT' && tile.role !== 'BOSS') {
        for (const nxtId of tile.next ?? []) {
          for (const sig of collectOutcomes(nxtId)) set.add(sig);
        }
      }
      subtreeOutcomes.set(id, set);
      return set;
    };

    for (const tile of tiles) {
      if (!reachableAcrossAllValidStates.has(tile.id) || !tileAllowedInState(tile, evalState)) continue;
      const activeNext = (tile.next ?? []).filter((id: string) => {
        const nxt = byId.get(id);
        return nxt && tileAllowedInState(nxt, evalState);
      });
      if (activeNext.length < 2) continue;
      const branchSigs = new Set<string>();
      for (const nxtId of activeNext) {
        const sig = [...collectOutcomes(nxtId)].sort().join('|');
        branchSigs.add(sig);
      }
      if (branchSigs.size >= 2) {
        distinctBranchCount++;
      }
    }
  }

  // 10. Consecutive quiet pass-throughs
  const consecutiveQuietPassThroughs: [string, string][] = [];
  for (const tile of tiles) {
    if (!isQuietPassThrough(tile)) continue;
    for (const nxtId of tile.next ?? []) {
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
  const requiredBattleTileIds = new Set(tiles.filter(t => t.requiredBattle).map(t => t.id));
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

  return {
    valid: diagnostics.every(d => d.severity !== 'ERROR'),
    profile,
    contractVersion: NECROMANCE_AREA_BOARD_CONTRACT_VERSION,
    standardsVersion: S.version,
    areaId,
    boardVersion,
    counts: {
      totalTiles: tiles.length,
      baseTiles: tiles.length - requestTiles.length,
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

export const necromanceCollapsedRoadBoardDefinition: AreaBoardDefinition = {
  areaId: 'COLLAPSED_ROAD',
  boardVersion: 'NB-AREA-BOARD-1.0.0',
  label: '崩落街道',
  depth: 1,
  entrySiteId: 'D1_ENTRY',
  requiredClues: necromanceOpeningBoardRules.requiredClues,
  bossDefeatReturnsToExit: true,
  tiles: [
    ...Object.entries(necromanceOpeningBoardRules.tiles).map(([id, tile]) => {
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
      const next = [...tile.next] as string[];
      for (const req of openingBoardRequests) {
        if (req.entryFrom === id) next.push(req.tileId);
      }
      return {
        id,
        label: tile.label,
        role,
        siteId: tile.siteId,
        row: tile.row,
        x: tile.x,
        next,
        ...(id === 'deepest' ? { unlockCondition: { kind: 'CLUES' as const, count: necromanceOpeningBoardRules.requiredClues } } : {}),
        ...('clue' in tile && tile.clue ? { grantsClue: tile.clue } : {}),
        ...(id === 'wolf' ? { requiredBattle: true } : {}),
        ...(event ? { event } : {}),
      } satisfies AreaBoardTileDefinition;
    }),
    ...openingBoardRequests.map(req => ({
      id: req.tileId,
      label: req.tile.label,
      role: 'REQUEST' as const,
      siteId: req.tile.siteId,
      row: req.tile.row,
      x: req.tile.x,
      next: [...req.tile.next],
      unlockCondition: { kind: 'REQUEST' as const, requestId: req.id },
      event: { kind: 'BATTLE' as const, encounterId: req.encounter.id },
    } satisfies AreaBoardTileDefinition)),
  ],
};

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

export function getRegisteredAreaBoardDefinitions(): readonly AreaBoardDefinition[] {
  return structuredClone([
    necromanceCollapsedRoadBoardDefinition,
    necromanceOldSluiceBoardDefinitionV1,
    necromanceOldSluiceBoardDefinitionV2,
  ]);
}

export function getAreaBoardContractSnapshot() {
  return structuredClone({
    contractVersion: NECROMANCE_AREA_BOARD_CONTRACT_VERSION,
    standards: NECROMANCE_STANDARD_AREA_BOARD_STANDARDS,
    registeredBoards: [
      necromanceCollapsedRoadBoardDefinition,
      necromanceOldSluiceBoardDefinitionV1,
      necromanceOldSluiceBoardDefinitionV2,
    ],
  });
}
