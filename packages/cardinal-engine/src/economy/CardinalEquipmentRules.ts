import { config } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import type { WeaponItem } from './CardinalTownEconomyGenerator.js';
import type { SoulEffects } from '../ecosystem/CardinalSoulRules.js';
export type EquipmentEffects = SoulEffects & { damageBps?: number; lowHpDamageBps?: number };
export class CardinalEquipmentRules {
 public static readonly rules=config.equipmentRules;
 public static readonly version=this.rules.version;
 public static imprint(id:string,floor:number):EquipmentEffects {
  const r=this.rules.imprints[id as keyof typeof this.rules.imprints];if(!Object.hasOwn(this.rules.imprints,id))throw new Error('Unknown imprint');
  const tier=CardinalFloorScaler.getTier(floor),result:Record<string,number>={};
  for(const [key,[lo,hi]]of Object.entries(r))result[key]=Math.floor((lo*9+(hi-lo)*(tier-1))/9);return result;
 }
 public static resolve(weapon:WeaponItem):EquipmentEffects {
  CardinalFloorScaler.assertFloor(weapon.floor);const result:Record<string,number>={};
  for(const id of new Set(weapon.affixes)){
   if(this.rules.signatureIds.includes(id))continue;
   if(!Object.hasOwn(this.rules.affixes,id))throw new Error(`Unknown equipment affix: ${id}`);
   for(const [key,value]of Object.entries(this.rules.affixes[id as keyof typeof this.rules.affixes]))result[key]=(result[key]??0)+value;
  }
  if(weapon.imprintAffix)for(const[key,value]of Object.entries(this.imprint(weapon.imprintAffix,weapon.imprintFloor??weapon.floor)))result[key]=(result[key]??0)+value;
  return result;
 }
 public static combine(soul:SoulEffects,gear:EquipmentEffects):EquipmentEffects {const result:Record<string,number>={...soul};for(const[key,value]of Object.entries(gear))result[key]=(result[key]??0)+value;return result;}
 public static validate(){if(this.version!=='1.0.0')throw new Error('Unknown equipment rules');for(const row of Object.values(this.rules.affixes))for(const n of Object.values(row))if(!Number.isSafeInteger(n)||n<0)throw new Error('Invalid affix');for(const id of Object.keys(this.rules.imprints))for(const f of[1,100])this.imprint(id,f);}
}
