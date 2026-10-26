import { CardinalSoulRules, CardinalUniqueGenerator, SoulItem, WeaponItem, WEAPON_ROTATION_TABLE, CardinalEconomyRules as Economy, CardinalEquipmentRules as Gear } from '@necromance/cardinal-engine';
import { CombatActor, deriveStats } from './types.js';

/** Rebuild Bucket A from the unmodified character stats, never from the previous equipment result. */
export class SoulEquipmentResolver {
  public static apply(actor: CombatActor, weapon: WeaponItem, inventory: readonly SoulItem[]): void {
    const sockets = weapon.sockets.map(id => {
      if (id === null) return undefined;
      const matches = inventory.filter(s => s.id === id);
      if (matches.length !== 1) throw new Error('Socket references a missing or ambiguous soul');
      return matches[0];
    });
    const soulEffects = CardinalSoulRules.combine(sockets.filter((s): s is SoulItem => !!s));
    const equipmentEffects = Gear.resolve(weapon), effects = Gear.combine(soulEffects,equipmentEffects);
    const meal = actor.mealGrade ? Economy.meal(actor.mealGrade) : undefined;
    const base = actor.baseStats ?? { ...actor.stats };
    const stats = { ...base };
    for (const key of ['STR', 'VIT', 'AGI', 'DEX'] as const) stats[key] = Math.floor((base[key] + (effects[key] ?? 0)) * (1 + ((effects.allStatsBps ?? 0) + (meal?.allStatsBps ?? 0)) / 10000));
    const derived = deriveStats(actor.level, stats);
    const maxHp = Math.floor(derived.maxHp * (1 + ((effects.maxHpBps ?? 0) + (meal?.maxHpBps ?? 0)) / 10000));
    actor.baseStats = { ...base }; actor.stats = stats; actor.soulEffects = soulEffects; actor.equipmentEffects = equipmentEffects; actor.equipmentRulesetVersion = Gear.version; actor.soulRulesetVersion = CardinalSoulRules.version;
    actor.atk = Math.floor((derived.charAtk + Math.floor(weapon.atk * (1 + (effects.weaponAtkBps ?? 0) / 10000))) * (1 + (meal?.atkBps ?? 0) / 10000));
    actor.def = Math.floor(derived.charDef * (1 + ((effects.defBps ?? 0) + (meal?.defBps ?? 0)) / 10000));
    actor.maxHp = maxHp; actor.hp = Math.min(actor.hp, maxHp);
    actor.maxSp = 100 + (effects.maxSp ?? 0); actor.sp = Math.min(actor.sp, actor.maxSp);
    actor.weaponType = weapon.weaponType;
    actor.physicalAttr = WEAPON_ROTATION_TABLE.find(meta => meta.code === weapon.weaponType)!.physicalAttr;
    actor.totalWT = weapon.weightWT + (actor.role === 'TANK' ? 8 : actor.role === 'PLAYER' ? 4.5 : 2);
    const unique = weapon.rarity === 'FLOOR_UNIQUE' ? CardinalUniqueGenerator.getFloorUniqueManifest(weapon.floor) : undefined;
    actor.signature = unique?.passiveArchetype;
    const primary = sockets[0];
    actor.element = primary?.element ?? unique?.elementAttribute ?? 'NONE';
    actor.soulBurst = primary ? CardinalSoulRules.resolve(primary).burst : undefined;
  }
}
