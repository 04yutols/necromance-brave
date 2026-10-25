import { CardinalFloorScaler, SeededPRNG, WeaponItem, weaponAttack, SoulItem, CardinalTownEconomyGenerator, CardinalSoulRules } from '@necromance/cardinal-engine';
import { Wallet } from '../store/GameSaveStore.js';
const rates = [1, 1, 1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.35, 0.3, 0.25, 0.2];
const costs = [1, 1.2, 1.4, 1.7, 2, 2.5, 3.2, 4, 5, 6.5, 8.5, 11, 14.5, 19, 25];
export class BlacksmithAndSoulLabEngine {
  public static getUpgradeRequirement(floor: number, currentPlus: number) {
    CardinalFloorScaler.assertFloor(floor);
    if (!Number.isInteger(currentPlus) || currentPlus < 0 || currentPlus > 14) throw new RangeError('Invalid plus level');
    return { oreType: (currentPlus < 5 ? 'lowOre' : currentPlus < 10 ? 'midOre' : 'highOre') as 'lowOre' | 'midOre' | 'highOre', oreCount: currentPlus % 5 + 2, col: Math.floor(CardinalFloorScaler.getBaseCol(floor) * costs[currentPlus]), probability: rates[currentPlus] };
  }
  public static upgrade(weapon: WeaponItem, wallet: Wallet, rng: SeededPRNG): boolean {
    if (weapon.plusLevel >= weapon.maxPlusLevel) throw new Error('Weapon at upgrade cap');
    const cost = this.getUpgradeRequirement(weapon.floor, weapon.plusLevel);
    if (wallet.col < cost.col || wallet[cost.oreType] < cost.oreCount) throw new Error('Insufficient upgrade resources');
    wallet.col -= cost.col; wallet[cost.oreType] -= cost.oreCount;
    const success = rng.nextFloat() < cost.probability;
    if (success) { weapon.plusLevel++; weapon.atk = weaponAttack(weapon); } return success;
  }
  public static refineUpperOre(wallet: Wallet, target: 'midOre' | 'highOre', amount: number): boolean {
    if (!Number.isInteger(amount) || amount <= 0) throw new RangeError('Invalid refine amount');
    const source = target === 'midOre' ? 'lowOre' : 'midOre';
    if (wallet[source] < amount * 5) return false;
    wallet[source] -= amount * 5; wallet[target] += amount; return true;
  }
  public static convertTier(wallet: Wallet, fromTier: number, toTier: number): void {
    if (!Number.isInteger(fromTier) || !Number.isInteger(toTier) || fromTier < 1 || toTier > 10 || fromTier > toTier) throw new RangeError('Invalid tier transition');
    for (const k of ['lowOre', 'midOre', 'highOre'] as const) wallet[k] = Math.floor(wallet[k] / 2 ** (toTier - fromTier));
  }
  public static socket(weapon: WeaponItem, soul: SoulItem, inventory: SoulItem[], slot: number, ownedWeapons: WeaponItem[] = [weapon]): void {
    if (!Number.isInteger(slot) || slot < 0 || slot >= weapon.sockets.length) throw new Error('Invalid socket');
    if (weapon.sockets[slot]) throw new Error('Extract the occupied socket first');
    if (inventory.find(s => s.id === soul.id) !== soul) throw new Error('Soul is not in inventory');
    CardinalSoulRules.resolve(soul);
    if (ownedWeapons.some(w => w.sockets.includes(soul.id))) throw new Error('Extract soul from its current weapon first');
    if (weapon.sockets.some(id => inventory.find(s => s.id === id)?.monsterId === soul.monsterId)) throw new Error('Duplicate monster soul');
    weapon.sockets[slot] = soul.id;
  }
  public static extract(weapon: WeaponItem, slot: number): string | null {
    if (!Number.isInteger(slot) || slot < 0 || slot >= weapon.sockets.length) throw new RangeError('Invalid socket');
    const id = weapon.sockets[slot]; weapon.sockets[slot] = null; return id;
  }
  public static salvage(soul: SoulItem, inventory: SoulItem[], wallet: Wallet, weapons: WeaponItem[]): void {
    if (soul.grade === 'BOSS_UNIQUE_SOUL') throw new Error('Boss soul is protected');
    if (weapons.some(w => w.sockets.includes(soul.id))) throw new Error('Extract soul before salvage');
    const index = inventory.findIndex(s => s.id === soul.id); if (index < 0) throw new Error('Missing soul');
    inventory.splice(index, 1); wallet.soulDust += soul.grade === 'COMMON_SOUL' ? 10 : 35;
  }
  public static limitBreak(soul: SoulItem, wallet: Wallet): void {
    CardinalSoulRules.resolve(soul);
    if (soul.rank >= 5) throw new Error('Soul at rank cap');
    const dust = [80, 180, 400, 800][soul.rank - 1], col = CardinalFloorScaler.getBaseCol(soul.floor);
    if (wallet.soulDust < dust || wallet.col < col) throw new Error('Insufficient limit break resources');
    wallet.soulDust -= dust; wallet.col -= col; soul.rank++; soul.effectMultiplier = 1 + 0.25 * (soul.rank - 1);
  }
  public static imprint(weapon: WeaponItem, recipe: ReturnType<typeof CardinalTownEconomyGenerator.generateTownMarketAndRecipes>['recipes'][number], souls: SoulItem[], wallet: Wallet, ownedWeapons: WeaponItem[] = [weapon]): void {
    const soul = souls.find(s => s.id === recipe.soulId || s.id.startsWith(recipe.soulId + '_'));
    const ore = recipe.oreType === 'HIGH_ORE' ? 'highOre' : 'midOre';
    if (!soul || wallet.col < recipe.col || wallet[ore] < recipe.oreCount) throw new Error('Insufficient imprint resources');
    if (ownedWeapons.some(w => w.sockets.includes(soul.id))) throw new Error('Extract the crafting soul first');
    wallet.col -= recipe.col; wallet[ore] -= recipe.oreCount; souls.splice(souls.indexOf(soul), 1); weapon.imprintAffix = recipe.imprintAffix;
  }
  public static expandSocket(weapon: WeaponItem, wallet: Wallet): void {
    if (!['RARE', 'EPIC'].includes(weapon.rarity) || weapon.sockets.length >= 3) throw new Error('Cannot expand sockets');
    const first = weapon.sockets.length === 1, dust = first ? 100 : 300, ore = first ? 'midOre' : 'highOre', count = first ? 5 : 3;
    if (wallet.soulDust < dust || wallet[ore] < count) throw new Error('Insufficient socket resources');
    wallet.soulDust -= dust; wallet[ore] -= count; weapon.sockets.push(null);
  }
}
