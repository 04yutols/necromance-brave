import { CardinalFloorScaler, CardinalUniqueGenerator, EnemyRank, SeededPRNG, WeaponItem } from '@necromance/cardinal-engine';
import { FloorProgress } from '../store/GameSaveStore.js';
export class DropRateManager {
  public static onMilestoneCleared(state: FloorProgress, index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index > 9) throw new RangeError('Invalid milestone');
    if (state.milestoneFlags & (1 << index)) return false;
    state.milestoneFlags |= 1 << index;
    const count = (state.milestoneFlags & 0x1ff).toString(2).replace(/0/g, '').length;
    state.cachedBaseUniqueRate = state.milestoneFlags & 1 ? count * 1000 + (state.milestoneFlags === 0x3ff ? 1000 : 0) : 0;
    state.isPityActive = state.milestoneFlags === 0x3ff; return true;
  }
}
export function uniqueWeaponItem(floor: number, instance: string): WeaponItem {
  const w = CardinalUniqueGenerator.getFloorUniqueManifest(floor);
  return { id: `${w.uniqueItemId}_${instance}`, name: w.displayName, floor, weaponType: w.weaponType, rarity: 'FLOOR_UNIQUE', baseAtk: w.baseAtk, plusLevel: 0, maxPlusLevel: 10, atk: w.baseAtk, weightWT: w.weightWT, price: CardinalFloorScaler.getBaseCol(floor) * 12, affixes: [w.passiveArchetype], sockets: [null, null, null] };
}
export class CardinalLootResolver {
  public static resolveEnemyDrop(state: FloorProgress, rank: EnemyRank, rng: SeededPRNG, lootMultiplier = 1): boolean[] {
    if (rank === 'FLOOR_BOSS') return [false, false, false, false];
    const mult = rank === 'NORMAL' ? 1 : rank === 'ELITE' ? 2.5 : 5;
    let pity = false;
    if (state.isPityActive) { state.uniquePityPoints = Math.min(20000, state.uniquePityPoints + (rank === 'NORMAL' ? 1 : rank === 'ELITE' ? 5 : 20)); pity = state.uniquePityPoints === 20000 && rank === 'SUB_BOSS'; }
    const results = Array.from({ length: 4 }, (_, i) => i === 0 && pity || state.cachedBaseUniqueRate > 0 && rng.nextInt(0, 99999999) < Math.min(100000000, state.cachedBaseUniqueRate * mult * lootMultiplier));
    if (results[0]) state.uniquePityPoints = 0; return results;
  }
}
type TableEntry = [number, number, number];
export type DropSource = 'NORMAL' | 'ELITE' | 'SUB_BOSS' | 'FLOOR_BOSS' | 'SAFE_GATHER' | 'TREASURE' | 'ANTI_CRYSTAL';
const tables: Record<DropSource, { ore: TableEntry[]; col: [number, number] }> = {
  NORMAL: { ore: [[0.4, 1, 2], [0.06, 1, 1], [0.005, 1, 1]], col: [0.15, 0.25] }, ELITE: { ore: [[0.85, 2, 3], [0.35, 1, 2], [0.08, 1, 1]], col: [0.6, 0.9] },
  SUB_BOSS: { ore: [[1, 3, 5], [0.75, 2, 3], [0.25, 1, 2]], col: [2, 2.5] }, FLOOR_BOSS: { ore: [[0, 0, 0], [1, 10, 10], [1, 5, 5]], col: [10, 10] },
  SAFE_GATHER: { ore: [[1, 2, 4], [0.25, 1, 1], [0, 0, 0]], col: [0, 0] }, TREASURE: { ore: [[1, 3, 5], [0.6, 1, 3], [0.15, 1, 2]], col: [1, 1.5] }, ANTI_CRYSTAL: { ore: [[1, 4, 6], [1, 2, 4], [0.45, 1, 3]], col: [2.5, 3.5] }
};
export class CardinalOreDropResolver {
  public static rollMaterialDrops(floor: number, source: DropSource, rng: SeededPRNG, lootMultiplier = 1) {
    const t = tables[source]; if (!t) throw new Error('Unknown drop source');
    const amounts = t.ore.map(([chance, lo, hi], i) => rng.nextFloat() < Math.min(1, chance * (i === 2 ? lootMultiplier : 1)) ? rng.nextInt(lo, hi) : 0);
    return { lowOre: amounts[0], midOre: amounts[1], highOre: amounts[2], col: Math.floor(CardinalFloorScaler.getBaseCol(floor) * (t.col[0] + rng.nextFloat() * (t.col[1] - t.col[0]))) };
  }
}
