import { adoptedHexTileData } from '../art/adoptedHexTileData.js';
import type { DistrictBoard } from './OpeningDistrictAutoWalk.js';

type HexBoard = Pick<DistrictBoard, 'areaId'> & {
  tiles: readonly Pick<DistrictBoard['tiles'][number], 'id' | 'row' | 'x' | 'next'>[];
};

type ArtKey = keyof typeof adoptedHexTileData;
type Variant = 'A' | 'B' | 'C' | 'D' | 'E';
type Palette = readonly [wall: Variant, cliff: Variant, water: Variant, thicket: Variant, road: Variant];

export const DISTRICT_HEX_WIDTH = 368;
const columns = 7;
const pitchX = 50;
const pitchY = 60;
const terrainKinds = ['01', '02', '03', '04'] as const;

// Visual palettes for the seven areas of each region, in progression order.
const palettes: Readonly<Record<string, Palette>> = {
  COLLAPSED_ROAD:                      ['A', 'A', 'A', 'B', 'A'],
  OLD_SLUICE:                          ['D', 'B', 'B', 'A', 'C'],
  OLD_TOWN_GUARDHOUSE:                  ['D', 'D', 'A', 'C', 'E'],
  BELL_TOWER_RUINS:                     ['B', 'E', 'C', 'B', 'E'],
  COLLAPSED_BARRACKS:                   ['C', 'C', 'C', 'A', 'A'],
  INNER_OSSUARY:                        ['E', 'D', 'E', 'B', 'E'],
  EXECUTION_HALL:                       ['C', 'E', 'B', 'E', 'A'],
  RTR_MILITARY_ROAD_ENTRANCE:           ['A', 'C', 'D', 'D', 'D'],
  RTR_SUPPLY_DEPOT_RUINS:               ['D', 'A', 'E', 'C', 'B'],
  RTR_RUSTED_TRAINING_GROUND:           ['B', 'B', 'D', 'E', 'B'],
  RTR_SIEGE_ENGINE_HILL:                ['E', 'E', 'A', 'D', 'D'],
  RTR_BANNER_AVENUE:                    ['A', 'D', 'D', 'A', 'B'],
  RTR_TRIUMPHAL_GATE_FORECOURT:         ['D', 'B', 'E', 'C', 'B'],
  RTR_TRIUMPHAL_GATE:                   ['C', 'C', 'C', 'E', 'D'],
};

interface HexPoint { x: number; y: number }
interface HexTile extends HexPoint { radius: number }

const distance = (a: HexPoint, b: HexPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const tileNormals = [[0, 1], [0, -1], [1.75, 1], [1.75, -1], [-1.75, 1], [-1.75, -1]];
const routeCorners = [[.5, 0], [.25, .4375], [-.25, .4375], [-.5, 0], [-.25, -.4375], [.25, -.4375]];

// Clip the segment against the six half-planes of the tile. A boundary tangent
// is clear, so the detour can run between the corners of two adjacent hexes.
function crossesTile(start: HexPoint, end: HexPoint, tile: HexTile): boolean {
  let enter = 0;
  let leave = 1;
  for (const [nx, ny] of tileNormals) {
    const limit = tile.radius * (nx ? 1.75 : .875) - .001;
    const a = (start.x - tile.x) * nx + (start.y - tile.y) * ny;
    const delta = (end.x - start.x) * nx + (end.y - start.y) * ny;
    if (delta > 0) leave = Math.min(leave, (limit - a) / delta);
    else if (delta < 0) enter = Math.max(enter, (limit - a) / delta);
    else if (a >= limit) return false;
    if (enter >= leave) return false;
  }
  return enter < leave;
}

function signedArea(a: HexPoint, b: HexPoint, c: HexPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function routeAroundTiles(
  from: HexTile, to: HexTile, blockers: readonly HexTile[], drawn: readonly (readonly [HexPoint, HexPoint])[],
): readonly HexPoint[] {
  const clear = (a: HexPoint, b: HexPoint) => blockers.every(tile => !crossesTile(a, b, tile));
  const costOf = (a: HexPoint, b: HexPoint) => {
    const crossings = drawn.filter(([c, d]) =>
      signedArea(a, b, c) * signedArea(a, b, d) < -.001 && signedArea(c, d, a) * signedArea(c, d, b) < -.001).length;
    return distance(a, b) + crossings * 100;
  };
  if (clear(from, to) && costOf(from, to) === distance(from, to)) return [from, to];

  const corners = blockers.flatMap(tile => routeCorners.map(([x, y]) => ({
    x: tile.x + x * tile.radius * 2,
    y: tile.y + y * tile.radius * 2,
  }))).filter(point => point.x >= 0 && point.x <= DISTRICT_HEX_WIDTH);
  const waypoints = [from, to, ...corners];
  const cost = waypoints.map(() => Infinity);
  const previous = waypoints.map(() => -1);
  const pending = new Set(waypoints.keys());
  cost[0] = 0;
  while (pending.size) {
    let index = -1;
    for (const candidate of pending) {
      if (cost[candidate] < (index < 0 ? Infinity : cost[index])) index = candidate;
    }
    if (index < 0) break;
    if (index === 1) {
      const route = [to] as HexPoint[];
      for (let parent = previous[1]; parent >= 0; parent = previous[parent]) route.push(waypoints[parent]);
      return route.reverse();
    }
    pending.delete(index);
    for (const next of pending) {
      const a = waypoints[index], b = waypoints[next];
      const candidate = cost[index] + costOf(a, b);
      if (candidate >= cost[next] || !clear(a, b)) continue;
      cost[next] = candidate;
      previous[next] = index;
    }
  }
  return [from, to];
}

function districtHexEdges(board: HexBoard, points: ReadonlyMap<string, HexPoint>, bossId?: string) {
  const tiles = new Map([...points].map(([id, p]) => [id, { ...p, radius: id === bossId ? 38 : 33 }]));
  const obstacles = [...tiles.values()];
  const drawn: (readonly [HexPoint, HexPoint])[] = [];
  return new Map([...board.tiles].sort((a, b) => a.row - b.row).map(tile => {
    const from = tiles.get(tile.id)!;
    return [tile.id, new Map(tile.next.flatMap(id => {
      const to = tiles.get(id);
      if (!to) return [];
      const route = routeAroundTiles(from, to, obstacles.filter(p => p !== from && p !== to), drawn);
      drawn.push(...route.slice(1).map((end, index) => [route[index], end] as const));
      return [[id, route] as const];
    }))] as const;
  }));
}

const point = (column: number, row: number): HexPoint => ({
  x: 34 + column * pitchX,
  y: 34 + row * pitchY + (column % 2) * pitchY / 2,
});

export function districtHexImage(key: ArtKey, className: string, angle = 0): string {
  return `<img class="${className}" alt="" draggable="false" src="data:image/webp;base64,${adoptedHexTileData[key]}"${angle ? ` style="--hex-turn:${angle}deg"` : ''}>`;
}

function buildDistrictHexLayout(board: HexBoard, bossId?: string) {
  const palette = palettes[board.areaId] ?? palettes.COLLAPSED_ROAD;
  const rows = new Map<number, HexBoard['tiles'][number][]>();
  for (const tile of board.tiles) {
    if (tile.id === bossId) continue;
    const row = rows.get(tile.row) ?? [];
    row.push(tile);
    rows.set(tile.row, row);
  }
  const points = new Map<string, HexPoint>();
  const terrain: { point: HexPoint; key: ArtKey }[] = [];
  let rowIndex = 0;
  function placeTerrain(occupied: ReadonlySet<number>) {
    const free = Array.from({ length: columns }, (_, col) => col).filter(col => !occupied.has(col));
    const flank = free.filter(col => occupied.has(col - 1) || occupied.has(col + 1));
    for (const [index, col] of (flank.length ? flank : free).entries()) {
      const kind = (rowIndex + index) % terrainKinds.length;
      terrain.push({ point: point(col, rowIndex), key: `terrain-${terrainKinds[kind]}-${palette[kind] as Variant}` });
    }
  }
  if (bossId) {
    points.set(bossId, point(2, rowIndex));
    placeTerrain(new Set([2]));
    rowIndex++;
  }
  for (const [, row] of [...rows].sort(([a], [b]) => b - a)) {
    const sorted = row.sort((a, b) => a.x - b.x);
    for (let start = 0; start < sorted.length; start += columns) {
      const band = sorted.slice(start, start + columns);
      const occupied = new Set<number>();
      let nextColumn = 0;
      for (const [index, tile] of band.entries()) {
        const ideal = Math.round(tile.x / 100 * (columns - 1));
        const column = Math.max(nextColumn, Math.min(columns - band.length + index, ideal));
        points.set(tile.id, point(column, rowIndex));
        occupied.add(column);
        nextColumn = column + 1;
      }
      placeTerrain(occupied);
      rowIndex++;
    }
  }
  return { points, terrain, height: rowIndex * pitchY + 42, road: palette[4], edges: districtHexEdges(board, points, bossId) };
}

let lastLayout: { key: string; value: ReturnType<typeof buildDistrictHexLayout> } | undefined;

export function districtHexLayout(board: HexBoard, bossId?: string) {
  const key = JSON.stringify([board.areaId, bossId, board.tiles.map(({ id, row, x, next }) => [id, row, x, next])]);
  if (lastLayout?.key === key) return lastLayout.value;
  const value = buildDistrictHexLayout(board, bossId);
  lastLayout = { key, value };
  return value;
}

// Ports are numbered clockwise from the top. The actual graph edges are drawn
// separately so distant links and port combinations outside the art set stay legible.
const roadPorts = [
  { key: 'connections-01', ports: [0, 1] },
  { key: 'connections-02', ports: [0, 1, 3] },
  { key: 'connections-03', ports: [1, 2, 4, 5] },
  { key: 'basic-01', ports: [0, 3] },
] as const;

export function districtHexRoad(
  center: HexPoint, neighbors: readonly HexPoint[], variant: Variant,
): string {
  const directions = new Set(neighbors.map(({ x, y }) =>
    (Math.round(Math.atan2(x - center.x, center.y - y) / (Math.PI / 3)) + 6) % 6));
  let best = { key: 'basic-01' as ArtKey, angle: 0, error: Infinity };
  for (const { key, ports } of roadPorts) {
    for (let turn = 0; turn < 6; turn++) {
      const rotated = ports.map(port => (port + turn) % 6);
      const matched = rotated.filter(port => directions.has(port)).length;
      const error = (directions.size - matched) * 2 + rotated.length - matched;
      if (error < best.error) {
        best = { key: key === 'basic-01' ? key : `${key}-${variant}`, angle: turn * 60, error };
      }
    }
  }
  return districtHexImage(best.key, 'nc-hex-art nc-hex-road', best.angle);
}
