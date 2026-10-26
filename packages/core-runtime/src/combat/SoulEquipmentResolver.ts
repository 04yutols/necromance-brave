import { CardinalAuthorityRules as AuthorityRules, OffHandItem, SynthesizedTier2Authority, CardinalSoulRules, CardinalUniqueGenerator, SoulItem, WeaponItem, WEAPON_ROTATION_TABLE, CardinalEconomyRules as Economy, CardinalEquipmentRules as Gear } from '@necromance/cardinal-engine';
import { CombatActor, deriveStats } from './types.js';

/** Rebuild Bucket A from the unmodified character stats, never from the previous equipment result. */
export class SoulEquipmentResolver {
  public static apply(actor: CombatActor, weapon: WeaponItem, inventory: readonly SoulItem[], sub?:OffHandItem, authority?:SynthesizedTier2Authority): void {
    const subWeapon=sub?.weaponType==='SHIELD'?undefined:sub;
    if(weapon.sockets.length>3||(subWeapon?.sockets.length??0)>3)throw new Error('A weapon supports at most three sockets');
    const sockets = [...weapon.sockets,...(subWeapon?.sockets??[])].map(id => {
      if (id === null) return undefined;
      const matches = inventory.filter(s => s.id === id);
      if (matches.length !== 1) throw new Error('Socket references a missing or ambiguous soul');
      return matches[0];
    });
    const soulEffects = CardinalSoulRules.combine(sockets.filter((s): s is SoulItem => !!s),subWeapon?6:3);
    const equipmentEffects = Gear.combine(Gear.resolve(weapon),subWeapon?Gear.resolve(subWeapon):{}), effects = Gear.combine(soulEffects,equipmentEffects);
    const meal = actor.mealGrade ? Economy.meal(actor.mealGrade) : undefined;
    const base = actor.baseStats ?? { ...actor.stats };
    const stats = { ...base };
    for (const key of ['STR', 'VIT', 'AGI', 'DEX'] as const) stats[key] = Math.floor((base[key] + (effects[key] ?? 0)) * (1 + ((effects.allStatsBps ?? 0) + (meal?.allStatsBps ?? 0)) / 10000));
    const derived = deriveStats(actor.level, stats);
    const maxHp = Math.floor(derived.maxHp * (1 + ((effects.maxHpBps ?? 0) + (meal?.maxHpBps ?? 0)) / 10000));
    actor.baseStats = { ...base }; actor.stats = stats; actor.soulEffects = soulEffects; actor.equipmentEffects = equipmentEffects; actor.equipmentRulesetVersion = Gear.version; actor.soulRulesetVersion = CardinalSoulRules.version;
    actor.atk = Math.floor((derived.charAtk + Math.floor((weapon.atk+(subWeapon?Math.floor(subWeapon.atk*(authority?.topology==='TOPOLOGY_TITAN'?AuthorityRules.rules.equipment.titanSubAtkBps:AuthorityRules.rules.equipment.dualSubAtkBps)/10000):0)) * (1 + (effects.weaponAtkBps ?? 0) / 10000))+(sub?.weaponType==='SHIELD'?Math.floor(sub.def*(authority?.topology==='TOPOLOGY_AEGIS'?AuthorityRules.rules.equipment.aegisShieldAtkBps:0)/10000):0)) * (1 + (meal?.atkBps ?? 0) / 10000));
    actor.def = Math.floor((derived.charDef+(sub?.weaponType==='SHIELD'?sub.def:0)) * (1 + ((effects.defBps ?? 0) + (meal?.defBps ?? 0)) / 10000));
    actor.maxHp = maxHp; actor.hp = Math.min(actor.hp, maxHp);
    actor.maxSp = 100 + (effects.maxSp ?? 0); actor.sp = Math.min(actor.sp, actor.maxSp);
    actor.weaponType = weapon.weaponType;
    actor.physicalAttr = WEAPON_ROTATION_TABLE.find(meta => meta.code === weapon.weaponType)!.physicalAttr;
    actor.totalWT = weapon.weightWT + (sub?.weightWT??0) + (actor.role === 'TANK' ? 8 : actor.role === 'PLAYER' ? 4.5 : 2);
    const unique = weapon.rarity === 'FLOOR_UNIQUE' ? CardinalUniqueGenerator.getFloorUniqueManifest(weapon.floor) : undefined;
    actor.signature = unique?.passiveArchetype;
    actor.signatures=[...new Set([unique?.passiveArchetype,subWeapon?.rarity==='FLOOR_UNIQUE'?CardinalUniqueGenerator.getFloorUniqueManifest(subWeapon.floor).passiveArchetype:undefined].filter((s):s is NonNullable<typeof s>=>!!s))];actor.authority=authority?structuredClone(authority):undefined;
    const primary = sockets[0];
    actor.element = primary?.element ?? unique?.elementAttribute ?? 'NONE';
    actor.soulBurst = primary ? CardinalSoulRules.resolve(primary).burst : undefined;
  }
}
