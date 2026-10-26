import { CardinalAuthorityRules as Rules } from '../skills/CardinalAuthorityRules.js';
import { CardinalFloorScaler as Scale } from '../scaling/CardinalFloorScaler.js';
import { config } from '../data/masters.js';
export interface ShieldItem {id:string;name:string;floor:number;weaponType:'SHIELD';rarity:'COMMON'|'MAGIC'|'RARE';plusLevel:number;def:number;weightWT:number;price:number}
export type OffHandItem=import('./CardinalTownEconomyGenerator.js').WeaponItem|ShieldItem;
export class CardinalShieldGenerator {
 public static market(floor:number):ShieldItem[]{Scale.assertFloor(floor);return(['COMMON','MAGIC']as const).map((rarity,i)=>({id:`SHIELD_F${floor}_${rarity}`,name:i?'精製大盾':'標準大盾',floor,weaponType:'SHIELD',rarity,plusLevel:i*2,def:Rules.shieldDef(floor,rarity,i*2),weightWT:Rules.rules.equipment.shieldWeightWT,price:Math.floor(Scale.getBaseCol(floor)*(i?config.townEconomyGenerator.weaponShop.magicPlus2PriceMult:config.townEconomyGenerator.weaponShop.commonPlus0PriceMult))}));}
}
