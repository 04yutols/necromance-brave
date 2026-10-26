import { config } from '../data/masters.js';
import { CardinalFloorScaler as Scale } from '../scaling/CardinalFloorScaler.js';
import type { PrimaryStatKey, SoulElementKey } from './CardinalSkillMutationEngine.js';
import type { WeaponCategory } from '../weapons/CardinalUniqueGenerator.js';
import type { SoulItem } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
export type AuthorityTopology = keyof typeof config.authorityRules.baseHits;
export class CardinalAuthorityRules {
 public static readonly rules = config.authorityRules;
 public static readonly version = this.rules.version;
 public static stats(stats: Record<PrimaryStatKey,number>) { for(const k of this.rules.statPriority as PrimaryStatKey[])if(!Number.isSafeInteger(stats[k])||stats[k]<0)throw new RangeError('Invalid authority base stats');return [...this.rules.statPriority as PrimaryStatKey[]].sort((a,b)=>stats[b]-stats[a]); }
 public static topology(main: WeaponCategory, sub: WeaponCategory|'SHIELD'|'EMPTY'): AuthorityTopology {
  const weapons=[...this.rules.oneHand,...this.rules.heavy];if(!weapons.includes(main)||![...weapons,'SHIELD','EMPTY'].includes(sub))throw new Error('Unknown authority equipment');
  if(sub==='EMPTY')return 'TOPOLOGY_IAI';if(this.rules.heavy.includes(main))return 'TOPOLOGY_TITAN';if(sub==='SHIELD')return 'TOPOLOGY_AEGIS';if(this.rules.oneHand.includes(sub))return 'TOPOLOGY_DUAL';throw new Error('Incompatible authority equipment');
 }
 public static passive(telemetry: Readonly<Record<string,number>>) {
  for(const value of Object.values(telemetry))if(!Number.isSafeInteger(value)||value<0)throw new RangeError('Invalid authority telemetry');
  const selected=this.rules.passives.reduce((best,p)=>(telemetry[p.trigger]??0)>(telemetry[best.trigger]??0)?p:best);
  return this.passiveBonus(selected.trigger,telemetry[selected.trigger]??0);
 }
 public static passiveBonus(trigger: string, count: number) {
  const row=this.rules.passives.find(p=>p.trigger===trigger);if(!row||!Number.isSafeInteger(count)||count<0)throw new RangeError('Invalid authority passive');
  return {...row,bonusBps:row.baseBps+Math.min(row.growthCapBps,Math.floor(count/this.rules.passiveStepCount)*this.rules.passiveStepBps)};
 }
 public static element(souls: readonly SoulItem[]): SoulElementKey {
  const counts=new Map(this.rules.elementPriority.map(e=>[e,0]));
  for(const soul of souls)if(soul.rank===5){if(!counts.has(soul.element))throw new Error('Unknown authority soul element');counts.set(soul.element,counts.get(soul.element)!+1);}
  if(!souls.some(s=>s.rank===5))return 'NONE';return this.rules.elementPriority.reduce((a,b)=>counts.get(b)!>counts.get(a)!?b:a) as SoulElementKey;
 }
 public static ultimate(topology: AuthorityTopology, stats: Record<PrimaryStatKey,number>) {
  this.stats(stats);const r=this.rules;if(!Object.hasOwn(r.baseHits,topology))throw new Error('Unknown authority topology');
  const hitCount=Math.min(r.maxHits,Math.max(r.minHits,r.baseHits[topology]+Math.floor(stats.AGI/r.agiDivisor)+Math.floor(stats.DEX/r.dexDivisor)));
  const totalDamageUnits=r.baseDamageUnits+Math.min(r.maxGrowthDamageUnits,Math.min(stats.STR,r.maxGrowthDamageUnits)+Math.min(stats.AGI,r.maxGrowthDamageUnits)+Math.min(stats.DEX,r.maxGrowthDamageUnits));
  const weightTotal=(hitCount-1)*r.normalHitWeight+r.finishHitWeight, denominator=r.totalDamageDenominator*weightTotal;
  const hitFractions=Array.from({length:hitCount},(_,i)=>({numerator:totalDamageUnits*(i===hitCount-1?r.finishHitWeight:r.normalHitWeight),denominator}));
  return {spCost:75 as const,hitCount,totalDamageMult:totalDamageUnits/r.totalDamageDenominator,totalDamageUnits,totalDamageDenominator:r.totalDamageDenominator,hitFractions};
 }
 public static shieldDef(floor: number,rarity: 'COMMON'|'MAGIC'|'RARE'|'EPIC'|'FLOOR_UNIQUE'='RARE',plus=0) { return Math.floor(Scale.getWeaponAtk(floor,rarity,plus)*this.rules.equipment.shieldWeaponDefBps/10000); }
 public static validate() {
  const r=this.rules;if(r.execution.version!=='1.0.0'||Object.entries(r.execution).some(([k,v])=>k!=='version'&&(!Number.isSafeInteger(v)||Number(v)<1)))throw new Error('Invalid authority execution rules');if(r.version!=='1.0.0'||r.statPriority.join(',')!=='STR,AGI,DEX,VIT'||r.passives.length!==10||new Set(r.passives.map(p=>p.trigger)).size!==10||r.elementPriority.join(',')!=='FIRE,ICE,BOLT,DARK,NONE')throw new Error('Invalid authority catalog');
  for(const v of [r.minHits,r.maxHits,r.agiDivisor,r.dexDivisor,r.totalDamageDenominator,r.baseDamageUnits,r.maxGrowthDamageUnits,r.normalHitWeight,r.finishHitWeight,r.passiveStepCount,r.passiveStepBps,...Object.values(r.baseHits)])if(!Number.isSafeInteger(v)||v<1)throw new Error('Invalid authority coefficient');
  if(r.minHits>r.maxHits||r.maxHits>24||r.passives.some(p=>![p.baseBps,p.growthCapBps].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=10000))||!Object.values(r.equipment).every(v=>Number.isFinite(v)&&v>=0))throw new Error('Invalid authority limits');
 }
}
