import { SeededPRNG } from '../prng/SeededPRNG.js';
import { CardinalFloorScaler, type WeaponRarity } from '../scaling/CardinalFloorScaler.js';
import { getFloorContext } from '../ecosystem/BiomeCatalog.js';
import type { WeaponCategory } from '../weapons/CardinalUniqueGenerator.js';

export type VisualRole = 'PLAYER' | 'DPS' | 'TANK' | 'HEAL' | 'ENEMY';
export type VisualEquipment = WeaponCategory | 'SHIELD' | 'EMPTY';
export interface VisualIdentity {
  seed?: number;
  subjectId?: string;
  mainItemId?: string;
  subItemId?: string;
  mainRarity?: WeaponRarity;
  subRarity?: WeaponRarity;
}
export interface CharacterVisualRecipe {
  version: string;
  role: VisualRole;
  shoulder: number;
  helm: number;
  cape: number;
  cloth: number;
  crest: number;
  broad: number;
  skin: number;
}
export interface WeaponVisualRecipe {
  version: string;
  type: Exclude<VisualEquipment, 'EMPTY'>;
  floor: number;
  aura: string;
  blade: number;
  crest: number;
  notch: number;
  runes: number;
  cloth: number;
}
const types: readonly VisualEquipment[] = ['SWORD_1H', 'RAPIER', 'DAGGER', 'KATANA', 'AXE_2H', 'SCYTHE', 'MACE_2H', 'SHIELD', 'EMPTY'];
const roles: readonly VisualRole[] = ['PLAYER', 'DPS', 'TANK', 'HEAL', 'ENEMY'];
const rarities: readonly WeaponRarity[] = ['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE'];

/** Visual streams are independent of exploration, combat, and naming streams. */
export class CardinalVisualGenerator {
  public static readonly version = 'black-iron-1.0.0';
  public static readonly defaultSeed = 388291;

  public static assertEquipment(type: VisualEquipment, floor: number): void {
    if (!types.includes(type)) throw new RangeError('Invalid visual equipment');
    CardinalFloorScaler.assertFloor(floor);
  }

  private static stream(seed: number, subject: string, floor: number, domain: string): SeededPRNG {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid visual seed');
    if (typeof subject !== 'string' || !subject.length || subject.length > 512) throw new RangeError('Invalid visual identity');
    let hash = 2166136261;
    for (const char of `${this.version}/${domain}/${subject}`) {
      hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619) >>> 0;
    }
    return new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed, floor, hash));
  }

  public static character(role: VisualRole = 'PLAYER', identity: VisualIdentity = {}): CharacterVisualRecipe {
    if (!roles.includes(role)) throw new RangeError('Invalid visual role');
    // Faces and clothing do not reroll when a weapon or the active floor changes.
    const rng = this.stream(identity.seed ?? this.defaultSeed, identity.subjectId ?? role, 1, 'character');
    return {
      version: this.version, role,
      shoulder: role === 'TANK' ? 2 : rng.nextInt(0, 2),
      helm: role === 'HEAL' ? 2 : rng.nextInt(0, 2),
      cape: rng.nextInt(0, 2),
      cloth: role === 'HEAL' ? 1 : role === 'ENEMY' ? 0 : rng.nextInt(0, 2),
      crest: rng.nextInt(0, 2),
      broad: role === 'TANK' ? 8 : rng.nextInt(0, 5),
      skin: rng.nextInt(0, 2)
    };
  }

  public static weapon(type: WeaponVisualRecipe['type'], floor: number, seed = this.defaultSeed, itemId = `${type}/${floor}`, rarity: WeaponRarity = 'COMMON'): WeaponVisualRecipe {
    this.assertEquipment(type, floor);
    if ((type as VisualEquipment) === 'EMPTY' || !rarities.includes(rarity)) throw new RangeError('Invalid visual weapon');
    const rng = this.stream(seed, itemId, floor, `equipment/${type}`);
    return {
      version: this.version, type, floor, aura: getFloorContext(floor).palette[1],
      blade: rng.nextInt(0, 2), crest: rng.nextInt(0, 2), notch: rng.nextInt(0, 2),
      runes: rarity === 'COMMON' ? 0 : rarity === 'MAGIC' ? 1 : rarity === 'RARE' ? 2 : rarity === 'EPIC' ? 3 : 5,
      cloth: rng.nextInt(0, 2)
    };
  }
}
