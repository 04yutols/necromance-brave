import { config } from '../data/masters.js';
import { CardinalMonsterAndSoulGenerator as G, MonsterDef, BehaviorNode } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { CardinalEconomyRules as Economy } from '../economy/CardinalEconomyRules.js';
import { CardinalFloorScaler as Scale } from '../scaling/CardinalFloorScaler.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import type { DungeonNode, SpotType } from './CardinalDungeonDAGGenerator.js';
export type RareEncounterKind='RARE_RABBIT'|'GOLDEN_BUG';
export class CardinalEncounterRules {
 public static readonly rules=config.encounterRules;
 public static readonly version=this.rules.version;
 public static normalSpeciesSlot(floor:number,spot:SpotType,node:DungeonNode,seed:number,visit:number):number{
  Scale.assertFloor(floor);if(!Number.isSafeInteger(visit)||visit<0)throw new Error('Invalid species visit');
  if(spot==='SPOT_04_SUB_DUNGEON')return 2;if(spot==='SPOT_06_LABYRINTH')return 3;
  const offset=new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,floor,node.depth*3+node.lane)).nextInt(0,1);return(offset+visit)%2;
 }
 public static plan(floor:number,spot:SpotType,node:DungeonNode,masterSeed:number,visit:number):RareEncounterKind|undefined{
  Scale.assertFloor(floor);if(!Number.isSafeInteger(visit)||visit<0)throw new Error('Invalid route visit count');if(node.type!=='NODE_01_NORMAL'||!this.rules.rareSpots.includes(spot))return;
  let hash=2166136261;for(const ch of `${spot}/${node.id}/${visit}`)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
  const draw=new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed,floor,hash)).nextFloat();return draw<Economy.rules.rareRabbitNodeChance?'RARE_RABBIT':draw<Economy.rules.rareRabbitNodeChance+this.rules.goldenBugChance?'GOLDEN_BUG':undefined;
 }
 public static rareEnemy(floor:number,seed:number,kind:RareEncounterKind):MonsterDef{
  let enemy:MonsterDef;
  if(kind==='RARE_RABBIT')enemy=Economy.rareRabbit(floor,seed);
  else if(kind==='GOLDEN_BUG'){const codes=G.generateFloorEcosystem(floor,seed).monsters.map(m=>m.skeleton);codes[0]=this.rules.goldenBugSkeleton;enemy=G.generateFloorEcosystem(floor,seed,{fieldMobs:[codes[0],codes[1]],subDungeonMob:codes[2],labyrinthMob:codes[3],eliteA:codes[4],eliteB:codes[5],subBoss:codes[6],floorBoss:codes[7]}).monsters[0];enemy.id=`ENEMY_F${String(floor).padStart(3,'0')}_GOLDEN_BUG`;enemy.name='黄金結晶虫';enemy.encounterKind=kind;enemy.soul.id=`SOUL_${enemy.id}`;enemy.soul.monsterId=enemy.id;enemy.soul.name='黄金結晶虫の魂';}
  else throw new Error('Unknown rare encounter');
  enemy.def=Math.floor(enemy.def*this.rules.rareDefMultiplier);enemy.agi=Math.floor(enemy.agi*this.rules.rareAgiMultiplier);enemy.evasionBps=this.rules.rareEvadeBps;return enemy;
 }
 public static partNodes(enemy:MonsterDef):BehaviorNode[]{return this.rules.parts.map(p=>({id:`${enemy.id}_PART_${p.id}`,requiredPartId:p.id,name:p.move,weight:p.weight,damageMult:p.damageMult,baseDelay:p.baseDelay,postDelay:p.postDelay,targetRule:p.targetRule as 'HATE'|'FRONT',isTelegraphedSkill:true,telegraphCounts:p.telegraphCounts,cooldown:p.cooldown,phase:1,ailment:p.ailment,ailmentChance:p.ailmentChance}));}
 public static bonusReward(floor:number,kind:'GOLDEN_BUG'|'RED_MIRROR',rng:SeededPRNG,lootMultiplier=1){const r=kind==='GOLDEN_BUG'?this.rules.goldenBugReward:this.rules.redReward,col=Math.floor(Scale.getBaseCol(floor)*(r.colMultiplier[0]+rng.nextFloat()*(r.colMultiplier[1]-r.colMultiplier[0])));return{col,lowOre:rng.nextInt(r.lowOre[0],r.lowOre[1]),midOre:rng.nextInt(r.midOre[0],r.midOre[1]),highOre:Math.floor(rng.nextInt(r.highOre[0],r.highOre[1])*lootMultiplier)};}
 public static validate(){const r=this.rules;if(r.version!=='1.0.0'||r.escapeCounts!==25||r.rareEvadeBps<0||r.rareEvadeBps>10000||r.rareDefMultiplier<1||r.rareAgiMultiplier<1||r.goldenBugChance<0||r.goldenBugChance+Economy.rules.rareRabbitNodeChance>1||r.parts.length!==2||!config.equipmentRules.affixes[r.redAffix as keyof typeof config.equipmentRules.affixes]||!config.equipmentRules.affixes[r.blackChestAffix as keyof typeof config.equipmentRules.affixes])throw new Error('Invalid encounter rules');if(!config.monsterAndSoulGenerator.speciesSkeletons.some(s=>s.code===r.goldenBugSkeleton)||r.rareSpots.some(s=>!['SPOT_02_FIELD','SPOT_06_LABYRINTH'].includes(s))||new Set(r.parts.map(p=>p.id)).size!==2||!Number.isSafeInteger(r.partHighOreReward)||r.partHighOreReward<0||r.vipInitialHpBps<0||r.vipInitialHpBps>10000||!Number.isSafeInteger(r.vipReconDepths)||r.vipReconDepths<1)throw new Error('Invalid special encounter configuration');for(const p of r.parts)if([p.weight,p.damageMult,p.baseDelay,p.postDelay,p.telegraphCounts,p.cooldown].some(n=>!Number.isFinite(n)||n<0))throw new Error('Invalid part behavior');for(const row of [r.goldenBugReward,r.redReward])for(const range of Object.values(row))if(range.length!==2||range.some(n=>!Number.isFinite(n)||n<0)||range[0]>range[1])throw new Error('Invalid encounter reward');for(const n of[r.blackChestAffixChance,r.vipTargetChance])if(!Number.isFinite(n)||n<0||n>1)throw new Error('Invalid encounter probability');}
}
