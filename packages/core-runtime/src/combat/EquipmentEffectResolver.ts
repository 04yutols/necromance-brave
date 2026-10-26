import { CardinalEquipmentRules, EquipmentEffects } from '@necromance/cardinal-engine';
import type { CombatActor } from './types.js';
export class EquipmentEffectResolver {
 public static hasSignature(actor:CombatActor,id:NonNullable<CombatActor['signature']>){return actor.signature===id||!!actor.signatures?.includes(id);}
 public static effects(actor:CombatActor):EquipmentEffects {return CardinalEquipmentRules.combine(actor.soulEffects??{},actor.equipmentEffects??{});}
}
