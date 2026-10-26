import { CardinalEquipmentRules, EquipmentEffects } from '@necromance/cardinal-engine';
import type { CombatActor } from './types.js';
export class EquipmentEffectResolver {
 public static effects(actor:CombatActor):EquipmentEffects {return CardinalEquipmentRules.combine(actor.soulEffects??{},actor.equipmentEffects??{});}
}
