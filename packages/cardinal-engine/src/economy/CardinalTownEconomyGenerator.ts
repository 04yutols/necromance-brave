import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { WeaponCategory, WEAPON_ROTATION_TABLE } from '../weapons/CardinalUniqueGenerator.js';
import { CardinalMonsterAndSoulGenerator, FloorEcosystemBundle } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { config } from '../data/masters.js';
export interface WeaponItem {
  id: string; name: string; floor: number; weaponType: WeaponCategory; rarity: 'COMMON' | 'MAGIC' | 'RARE' | 'EPIC' | 'FLOOR_UNIQUE';
  baseAtk: number; plusLevel: number; maxPlusLevel: number; atk: number; weightWT: number; price: number; affixes: string[]; sockets: (string | null)[]; imprintAffix?: string;
}
export function weaponAttack(weapon: Pick<WeaponItem, 'baseAtk' | 'rarity' | 'plusLevel'>): number {
  return Math.floor(weapon.baseAtk * (1 + weapon.plusLevel * (weapon.rarity === 'RARE' || weapon.rarity === 'EPIC' ? 0.05 : 0.06)));
}
export class CardinalTownEconomyGenerator {
  public static generateTownMarketAndRecipes(floor: number, milestoneFlags: number, masterSeed: number, suppliedEcosystem?: FloorEcosystemBundle) {
    CardinalFloorScaler.assertFloor(floor);
    if (!Number.isInteger(milestoneFlags) || milestoneFlags < 0 || milestoneFlags > 0x3ff) throw new RangeError('Invalid milestone mask');
    const base = CardinalFloorScaler.getWeaponBaseAtk(floor);
    const col = CardinalFloorScaler.getBaseCol(floor);
    const rng = new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed, floor, 40));
    const stock: WeaponItem[] = WEAPON_ROTATION_TABLE.flatMap(meta => ['COMMON', 'MAGIC'].map((rarity, i) => {
      const w: WeaponItem = { id: `SHOP_F${floor}_${meta.code}_${rarity}`, name: `${meta.nameJp}${i ? '・精製' : '・標準'}`, floor, weaponType: meta.code,
        rarity: rarity as 'COMMON' | 'MAGIC', baseAtk: Math.floor(base * meta.typeAtkMod), plusLevel: i * 2, maxPlusLevel: 5, atk: 0, weightWT: meta.baseWT,
        price: Math.floor(col * (i ? 4.5 : 2.5)), affixes: i ? [rng.pick(['ATK_UP', 'CRIT_UP', 'POST_DELAY_REDUCTION'])] : [], sockets: [null] };
      w.atk = weaponAttack(w); return w;
    }));
    for (const bit of [0, 7]) if ((milestoneFlags & (1 << bit)) !== 0) {
      const meta = rng.pick(WEAPON_ROTATION_TABLE);
      const w: WeaponItem = { id: `BARGAIN_F${floor}_${bit}`, name: `大器晩成の${meta.nameJp}`, floor, weaponType: meta.code, rarity: 'RARE', baseAtk: Math.floor(base * 1.15 * meta.typeAtkMod),
        plusLevel: 0, maxPlusLevel: 15, atk: 0, weightWT: meta.baseWT, price: col * 12, affixes: ['ATK_UP', 'BREAK_UP', ... (rng.nextFloat() < 0.5 ? ['CRIT_UP'] : [])], sockets: [null, null] };
      w.atk = weaponAttack(w); stock.push(w);
    }
    const ecosystem = suppliedEcosystem ?? CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, masterSeed);
    if (ecosystem.floor !== floor) throw new Error("Ecosystem floor mismatch");
    const recipes = ecosystem.monsters.slice(4, 7).map(m => {
      const recipe = config.townEconomyGenerator.soulResonanceCraftRecipes.find(r => r.craftId === m.soul.craftCategory)!;
      const t = (CardinalFloorScaler.getTier(floor) - 1) / 9;
      const ranges: Record<string, [number, number, number, number]> = { GALE_IMPRINT: [0.08, 0.18, 0.04, 0.1], SIEGE_IMPRINT: [0.12, 0.28, 0.1, 0.2], ABYSS_IMPRINT: [0.15, 0.35, 0.03, 0.07], OVERLORD_IMPRINT: [0.1, 0.22, 0.15, 0.3] };
      const r = ranges[recipe.craftId];
      return { id: `${recipe.craftId}_F${floor}_${m.id}`, soulId: m.soul.id, soulCount: 1, oreType: recipe.oreType, oreCount: recipe.oreCount, col: Math.floor(col * recipe.colMult), imprintAffix: recipe.craftId, name: recipe.nameJa,
        effects: [r[0] + (r[1] - r[0]) * t, r[2] + (r[3] - r[2]) * t] };
    });
    return { floor, stock, recipes };
  }
}
