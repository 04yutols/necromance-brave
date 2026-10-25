import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
export const SPOTS = ['SPOT_01_TOWN', 'SPOT_02_FIELD', 'SPOT_03_OUTPOST', 'SPOT_04_SUB_DUNGEON', 'SPOT_05_SHRINE', 'SPOT_06_LABYRINTH'] as const;
export type SpotType = typeof SPOTS[number];
export const SPOT_DEPTHS = [0, 8, 5, 10, 5, 15] as const;
export const NODE_TYPES = ['NODE_01_NORMAL', 'NODE_02_ELITE', 'NODE_03_TRAP_CHEST', 'NODE_04_ANTI_CRYSTAL', 'NODE_05_SAFE_CAMP', 'NODE_06_VIP_RESCUE', 'NODE_07_RED_AMBUSH', 'NODE_08_MONOLITH'] as const;
export type NodeType = typeof NODE_TYPES[number];
export const NODE_PROGRESS = [8, 14, 10, 18, 5, 12, 15, 10] as const;
export interface DungeonNode { id: string; depth: number; lane: number; type: NodeType; progress: number; nextIds: string[]; terminal: boolean }
export class CardinalDungeonDAGGenerator {
  public static generate(floor: number, spot: SpotType, masterSeed: number): DungeonNode[][] {
    CardinalFloorScaler.assertFloor(floor);
    const spotIdx = SPOTS.indexOf(spot);
    if (spotIdx < 0) throw new Error('Unknown spot');
    const maxDepth = SPOT_DEPTHS[spotIdx];
    return Array.from({ length: maxDepth }, (_, d) => Array.from({ length: 3 }, (_, lane) => {
      const rng = new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed, floor, spotIdx * 1000 + d * 3 + lane));
      const weights = [35, 18, 14, d >= Math.floor(maxDepth / 2) ? 8 : 0, 10, 6, d >= Math.floor(maxDepth / 3) ? 4 : 0, 5];
      let roll = rng.nextFloat() * weights.reduce((a, b) => a + b, 0);
      let i = weights.findIndex(w => (roll -= w) < 0);
      if (i < 0) i = 0;
      return { id: `${spot}_${d + 1}_${lane}`, depth: d + 1, lane, type: NODE_TYPES[i], progress: NODE_PROGRESS[i], terminal: d + 1 === maxDepth,
        nextIds: d + 1 === maxDepth ? [] : [0, 1, 2].map(l => `${spot}_${d + 2}_${l}`) };
    }));
  }
  public static scoutChance(floor: number, dex: number, hasIntel: boolean): number {
    CardinalFloorScaler.assertFloor(floor);
    return Math.max(0, Math.min(1, 0.45 + (dex - (8 + (floor - 1) * 7)) * 0.012 + (hasIntel ? 0.35 : 0)));
  }
}
