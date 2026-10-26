import { CardinalFloorScaler, SeededPRNG, WeaponItem, weaponAttack, SoulItem, CardinalTownEconomyGenerator, CardinalSoulRules, CardinalEconomyRules as Economy } from '@necromance/cardinal-engine';
import { Wallet } from '../store/GameSaveStore.js';
import { AssetTransaction as Assets } from './AssetTransaction.js';
export class BlacksmithAndSoulLabEngine {
  public static getUpgradeRequirement(floor: number, currentPlus: number) {
    CardinalFloorScaler.assertFloor(floor);
    if (!Number.isInteger(currentPlus) || currentPlus < 0 || currentPlus > 14) throw new RangeError('Invalid plus level');
    return { oreType: (currentPlus < 5 ? 'lowOre' : currentPlus < 10 ? 'midOre' : 'highOre') as 'lowOre' | 'midOre' | 'highOre', oreCount: currentPlus % 5 + 2, col: Math.floor(CardinalFloorScaler.getBaseCol(floor) * Economy.rules.upgradeColMultipliers[currentPlus]), probability: Economy.rules.upgradeRates[currentPlus] };
  }
  public static upgrade(weapon: WeaponItem, wallet: Wallet, rng: SeededPRNG): boolean {
    if (weapon.plusLevel >= weapon.maxPlusLevel) throw new Error('Weapon at upgrade cap');
    const cost = this.getUpgradeRequirement(weapon.floor, weapon.plusLevel);
    const nextAtk = weaponAttack({ ...weapon, plusLevel: weapon.plusLevel + 1 });
    if (!Assets.afford(wallet, { col: cost.col, [cost.oreType]: cost.oreCount })) throw new Error('Insufficient upgrade resources');
    const draw = rng.nextFloat(); if (!Number.isFinite(draw) || draw < 0 || draw >= 1) throw new RangeError('Invalid forge random value');
    const success = draw < cost.probability;
    Assets.spend(wallet, { col: cost.col, [cost.oreType]: cost.oreCount });
    if (success) { weapon.plusLevel++; weapon.atk = nextAtk; } return success;
  }
  public static refineUpperOre(wallet: Wallet, target: 'midOre' | 'highOre', amount: number): boolean {
    if (!['midOre', 'highOre'].includes(target)) throw new Error('Unknown refine target');
    Assets.assertWallet(wallet);
    if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(amount * Economy.rules.oreRefineRatio) || !Number.isSafeInteger(wallet[target] + amount)) throw new RangeError('Invalid refine amount');
    const source = target === 'midOre' ? 'lowOre' : 'midOre';
    if (wallet[source] < amount * Economy.rules.oreRefineRatio) return false;
    wallet[source] -= amount * Economy.rules.oreRefineRatio; wallet[target] += amount; return true;
  }
  public static convertTier(wallet: Wallet, fromTier: number, toTier: number): void {
    if (!Number.isInteger(fromTier) || !Number.isInteger(toTier) || fromTier < 1 || toTier > 10 || fromTier > toTier) throw new RangeError('Invalid tier transition');
    Assets.assertWallet(wallet);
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
    const index = inventory.indexOf(soul); if (index < 0 || inventory.filter(s => s.id === soul.id).length !== 1) throw new Error('Missing or ambiguous soul');
    CardinalSoulRules.resolve(soul); Assets.assertWallet(wallet);
    const dust = Economy.rules.salvageDust[soul.grade];
    if (!Number.isSafeInteger(wallet.soulDust + dust)) throw new RangeError('Dust overflow');
    inventory.splice(index, 1); wallet.soulDust += dust;
  }
  public static fuse(target: SoulItem, donor: SoulItem, inventory: SoulItem[], wallet: Wallet, weapons: WeaponItem[]): void {
    if (target === donor || target.id === donor.id || !inventory.includes(target) || !inventory.includes(donor) || [target, donor].some(s => inventory.filter(i => i.id === s.id).length !== 1)) throw new Error('Invalid fusion ownership');
    CardinalSoulRules.resolve(target); CardinalSoulRules.resolve(donor);
    if (target.grade === 'BOSS_UNIQUE_SOUL' || donor.grade !== target.grade || target.monsterId !== donor.monsterId || target.floor !== donor.floor || target.rank !== donor.rank) throw new Error('Fusion requires the same monster, grade and rank');
    if (weapons.some(w => w.sockets.includes(donor.id))) throw new Error('Extract the material soul first');
    const cost = Economy.soulUpgrade(target);
    Assets.spend(wallet, cost);
    inventory.splice(inventory.indexOf(donor), 1); target.rank++; target.effectMultiplier = 1 + 0.25 * (target.rank - 1);
  }
  public static limitBreak(soul: SoulItem, wallet: Wallet): void {
    CardinalSoulRules.resolve(soul);
    if (soul.grade !== 'BOSS_UNIQUE_SOUL') throw new Error('Ordinary souls require same-rank fusion');
    const cost = Economy.soulUpgrade(soul);
    Assets.spend(wallet, cost); soul.rank++; soul.effectMultiplier = 1 + 0.25 * (soul.rank - 1);
  }
  public static imprint(weapon: WeaponItem, recipe: ReturnType<typeof CardinalTownEconomyGenerator.generateTownMarketAndRecipes>['recipes'][number], souls: SoulItem[], wallet: Wallet, ownedWeapons: WeaponItem[] = [weapon]): void {
    if (!recipe) throw new Error('Missing imprint recipe');
    const soul = souls.find(s => (s.id === recipe.soulId || s.id.startsWith(recipe.soulId + '_')) && !ownedWeapons.some(w => w.sockets.includes(s.id)));
    if (!soul) throw new Error('Missing unequipped crafting soul');
    CardinalSoulRules.resolve(soul);
    const canonical = CardinalTownEconomyGenerator.imprintRecipe(soul.floor, soul.monsterId, `SOUL_${soul.monsterId}`, soul.craftCategory);
    if (!canonical || JSON.stringify(canonical) !== JSON.stringify(recipe) || soul.grade !== 'ELITE_SOUL') throw new Error('Invalid imprint quote');
    const ore = recipe.oreType === 'HIGH_ORE' ? 'highOre' : 'midOre';
    if (!soul || wallet.col < recipe.col || wallet[ore] < recipe.oreCount) throw new Error('Insufficient imprint resources');
    if (ownedWeapons.some(w => w.sockets.includes(soul.id))) throw new Error('Extract the crafting soul first');
    Assets.spend(wallet, { col: recipe.col, [ore]: recipe.oreCount }); souls.splice(souls.indexOf(soul), 1); weapon.imprintAffix = recipe.imprintAffix; weapon.imprintFloor = soul.floor;
  }
  public static expandSocket(weapon: WeaponItem, wallet: Wallet): void {
    if (!['RARE', 'EPIC'].includes(weapon.rarity) || weapon.sockets.length >= 3) throw new Error('Cannot expand sockets');
    if (weapon.sockets.length < 1) throw new Error('Invalid socket count');
    const cost = Economy.rules.socketExpansion[weapon.sockets.length - 1];
    Assets.spend(wallet, cost); weapon.sockets.push(null);
  }
}
