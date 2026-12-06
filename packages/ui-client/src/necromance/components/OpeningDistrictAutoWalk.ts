import { getNecromanceOpeningBoard, getNecromanceOpeningProgress, projectNecromanceWorld } from '@necromance/core-runtime';
import type { NecromanceSave } from '@necromance/core-runtime';

export type DistrictBoard = NonNullable<ReturnType<typeof getNecromanceOpeningBoard>>;
export type DistrictBoardTile = DistrictBoard['tiles'][number];

export interface DistrictAutoWalkPlan {
  readonly destinationId: string;
  readonly route: readonly string[];
  readonly steps: number;
  readonly canAutoWalk: boolean;
  readonly stopBeforeId?: string;
  readonly firstUnvisitedId?: string;
}

export interface DistrictAutoWalkView {
  readonly route: readonly string[];
  readonly walkedCount: number;
  readonly destinationId: string;
  readonly destinationLabel: string;
}

export type AutoWalkStopReason =
  | 'arrived'
  | 'unvisited'
  | 'encounter'
  | 'request'
  | 'dialog'
  | 'recovery'
  | 'event'
  | 'medicine'
  | 'paused'
  | 'left-board'
  | 'interruption'
  | 'user';

export interface AutoWalkStepCheck {
  readonly stop: boolean;
  readonly reason?: AutoWalkStopReason;
}

/**
 * A tile is considered already visited only when it has been explored and its
 * kind is known (never UNKNOWN).
 */
export function isVisitedBoardTile(tile: DistrictBoardTile | undefined): boolean {
  return Boolean(tile && tile.explored && tile.kind !== 'UNKNOWN');
}

/**
 * Shortest-path BFS over unlocked board edges starting from board.current.
 * When visitedOnly is true, traverses strictly through already-visited tiles.
 */
export function previewDistrictRoute(
  board: DistrictBoard,
  destination: string,
  tiles: ReadonlyMap<string, DistrictBoardTile> = new Map(board.tiles.map(tile => [tile.id, tile])),
  visitedOnly = false,
): string[] {
  if (!board.current || board.current === destination) return [];
  const previous = new Map<string, string | undefined>([[board.current, undefined]]);
  const queue = [board.current];
  for (const id of queue) {
    if (id === destination) {
      const path = [id];
      for (let parent = previous.get(id); parent !== undefined; parent = previous.get(parent)) path.push(parent);
      return path.reverse();
    }
    const next = id === board.current ? board.next : tiles.get(id)?.next ?? [];
    for (const neighbor of next) {
      const tile = tiles.get(neighbor);
      if (!tile || tile.locked || previous.has(neighbor)) continue;
      if (visitedOnly && !isVisitedBoardTile(tile)) continue;
      previous.set(neighbor, id);
      queue.push(neighbor);
    }
  }
  return [];
}

/**
 * Plans route preview and auto-walk eligibility for the full map.
 * Decided rule: auto-walk travels ONLY through already-visited tiles.
 * If the route to destination passes through any unvisited tile, canAutoWalk is false
 * and stopBeforeId identifies the tile just before the first unvisited tile.
 */
export function planDistrictAutoWalk(
  board: DistrictBoard,
  destinationId: string,
  byId: ReadonlyMap<string, DistrictBoardTile> = new Map(board.tiles.map(tile => [tile.id, tile])),
): DistrictAutoWalkPlan {
  const destination = byId.get(destinationId);
  if (!board.current || !destination || destinationId === board.current) {
    return { destinationId, route: [], steps: 0, canAutoWalk: false };
  }
  const visitedRoute = previewDistrictRoute(board, destinationId, byId, true);
  if (visitedRoute.length > 1) {
    return {
      destinationId,
      route: visitedRoute,
      steps: visitedRoute.length - 1,
      canAutoWalk: true,
    };
  }
  const anyRoute = previewDistrictRoute(board, destinationId, byId, false);
  if (anyRoute.length <= 1) {
    return { destinationId, route: [], steps: 0, canAutoWalk: false };
  }
  const firstUnvisitedIndex = anyRoute.findIndex((id, index) => index > 0 && !isVisitedBoardTile(byId.get(id)));
  if (firstUnvisitedIndex < 1) {
    return { destinationId, route: anyRoute, steps: anyRoute.length - 1, canAutoWalk: false };
  }
  return {
    destinationId,
    route: anyRoute,
    steps: anyRoute.length - 1,
    canAutoWalk: false,
    stopBeforeId: anyRoute[firstUnvisitedIndex - 1],
    firstUnvisitedId: anyRoute[firstUnvisitedIndex],
  };
}

/**
 * Pre-step guard: guarantees auto-walk never enters an unvisited, locked,
 * disconnected, or request tile.
 */
export function checkAutoWalkPreStep(
  board: DistrictBoard | undefined,
  expectedAreaId: string,
  expectedCurrentId: string,
  nextTileId: string | undefined,
): AutoWalkStepCheck {
  if (!board || board.areaId !== expectedAreaId || board.current !== expectedCurrentId || !nextTileId) {
    return { stop: true, reason: 'left-board' };
  }
  const nextTile = board.tiles.find(tile => tile.id === nextTileId);
  if (!nextTile || nextTile.locked || !board.next.includes(nextTileId)) {
    return { stop: true, reason: 'interruption' };
  }
  if (!isVisitedBoardTile(nextTile)) {
    return { stop: true, reason: 'unvisited' };
  }
  if (nextTile.request) {
    return { stop: true, reason: 'request' };
  }
  return { stop: false };
}

export function districtMedicineCount(save: NecromanceSave): number | undefined {
  return save.world ? projectNecromanceWorld(save).contact?.medicine : undefined;
}

/**
 * Post-step guard: stops auto-walk if anything other than a plain move occurred,
 * if medicine count transitioned from > 0 at walk start to 0 during the walk,
 * or if the next scheduled tile is unvisited.
 */
export function checkAutoWalkPostStep(
  before: NecromanceSave,
  after: NecromanceSave,
  expectedAreaId: string,
  steppedTileId: string,
  nextTileId: string | undefined,
  initialMedicine?: number,
): AutoWalkStepCheck {
  if (after.world?.manualPause) return { stop: true, reason: 'paused' };
  if ((after.combat && after.combat.phase !== 'SETTLED') || after.combat?.encounterId !== before.combat?.encounterId) {
    return { stop: true, reason: 'encounter' };
  }
  if (after.presentation?.narrative?.cursor) return { stop: true, reason: 'dialog' };
  if ((after.presentation?.narrative?.entries.length ?? 0) > (before.presentation?.narrative?.entries.length ?? 0)) {
    return { stop: true, reason: 'dialog' };
  }
  if (after.expedition.siteId === 'B0' || after.campaign?.active) {
    return { stop: true, reason: 'left-board' };
  }
  if (getNecromanceOpeningProgress(after).pendingAcquisitions.length > 0) {
    return { stop: true, reason: 'interruption' };
  }

  const afterBoard = getNecromanceOpeningBoard(after);
  if (!afterBoard || afterBoard.areaId !== expectedAreaId || afterBoard.current !== steppedTileId) {
    return { stop: true, reason: 'left-board' };
  }

  const newEvents = after.events.outbox.slice(before.events.outbox.length);
  for (const event of newEvents) {
    if (event.kind === 'OPENING_BOARD_TREATED') return { stop: true, reason: 'recovery' };
    if (event.kind === 'OPENING_BOARD_SUPPLY_FOUND') return { stop: true, reason: 'event' };
    if (event.kind === 'OPENING_BOARD_KEY_FOUND' || event.kind === 'OPENING_BOARD_CLUE_FOUND') {
      return { stop: true, reason: 'event' };
    }
    if (event.kind === 'OPENING_REQUEST_COMPLETED' || event.kind === 'OPENING_REQUEST_ACCEPTED') {
      return { stop: true, reason: 'request' };
    }
    if (event.kind === 'OPENING_BOARD_ENTERED') {
      if (event.payload.discoveredClue === true) return { stop: true, reason: 'event' };
      continue;
    }
    if (event.kind === 'ROUTE_REACHED') continue;
    return { stop: true, reason: 'interruption' };
  }

  const landedTile = afterBoard.tiles.find(tile => tile.id === steppedTileId);
  if (afterBoard.restoredHp !== undefined || landedTile?.kind === 'RECOVERY') {
    return { stop: true, reason: 'recovery' };
  }
  if (afterBoard.clue || afterBoard.keyFound || afterBoard.pickup) {
    return { stop: true, reason: 'event' };
  }
  if (landedTile?.kind === 'TALK') return { stop: true, reason: 'dialog' };
  if (landedTile?.kind === 'BATTLE' || landedTile?.kind === 'RESCUE') return { stop: true, reason: 'encounter' };
  if (landedTile?.request) return { stop: true, reason: 'request' };

  if (!nextTileId) return { stop: true, reason: 'arrived' };

  const medicine = districtMedicineCount(after);
  if (initialMedicine !== undefined && initialMedicine > 0 && medicine !== undefined && medicine <= 0) {
    return { stop: true, reason: 'medicine' };
  }

  const nextTile = afterBoard.tiles.find(tile => tile.id === nextTileId);
  if (!isVisitedBoardTile(nextTile)) {
    return { stop: true, reason: 'unvisited' };
  }

  return { stop: false };
}

export function autoWalkStopNotice(reason: AutoWalkStopReason): string {
  switch (reason) {
    case 'medicine':
      return '薬が尽きたため自動歩行を止めました。';
    case 'unvisited':
      return '未踏の区画の手前で自動歩行を止めました。';
    case 'request':
      return '依頼の区画の手前で自動歩行を止めました。';
    case 'user':
      return '自動歩行を止めました。';
    default:
      return '';
  }
}
