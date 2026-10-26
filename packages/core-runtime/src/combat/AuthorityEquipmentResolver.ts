import { CardinalAuthorityRules as Rules, OffHandItem, SynthesizedTier2Authority, WeaponItem, SoulItem } from '@necromance/cardinal-engine';
import type { CombatActor } from './types.js';
import { SoulEquipmentResolver } from './SoulEquipmentResolver.js';
export class AuthorityEquipmentResolver {
 public static apply(a:CombatActor,main:WeaponItem,souls:readonly SoulItem[],sub?:OffHandItem,authority?:SynthesizedTier2Authority,counts:Readonly<Record<string,number>>={}){
  if(sub&&!authority)throw new Error('Off-hand equipment requires an authority');
  if(authority){if(authority.rulesetVersion!==Rules.version)throw new Error('Unsupported authority equipment rules');const topology=Rules.topology(main.weaponType,sub?.weaponType??'EMPTY');if(topology!==authority.topology||authority.mainWeapon&&authority.mainWeapon!==main.weaponType||authority.subEquipment&&authority.subEquipment!==(sub?.weaponType??'EMPTY')||sub?.id===main.id)throw new Error('Equipment does not match the bound authority');}
  const draft=structuredClone(a),bound=authority?structuredClone(authority):undefined;
  if(bound)bound.passive=Rules.passiveBonus(bound.passive.trigger,counts[bound.passive.trigger]??0);
  SoulEquipmentResolver.apply(draft,main,souls,sub,bound);Object.assign(a,draft);
 }
}
