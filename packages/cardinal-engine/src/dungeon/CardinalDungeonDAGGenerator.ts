import { config } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
export const SPOTS = ['SPOT_01_TOWN', 'SPOT_02_FIELD', 'SPOT_03_OUTPOST', 'SPOT_04_SUB_DUNGEON', 'SPOT_05_SHRINE', 'SPOT_06_LABYRINTH'] as const;
export type SpotType = typeof SPOTS[number];
export const SPOT_DEPTHS = [0, 8, 5, 10, 5, 15] as const;
export const NODE_TYPES = ['NODE_01_NORMAL', 'NODE_02_ELITE', 'NODE_03_TRAP_CHEST', 'NODE_04_ANTI_CRYSTAL', 'NODE_05_SAFE_CAMP', 'NODE_06_VIP_RESCUE', 'NODE_07_RED_AMBUSH', 'NODE_08_MONOLITH'] as const;
export type NodeType = typeof NODE_TYPES[number];
export const NODE_PROGRESS = [8, 14, 10, 18, 5, 12, 15, 10] as const;
export interface DungeonNode { id: string; depth: number; lane: number; type: NodeType; progress: number; nextIds: string[]; terminal: boolean }
export class CardinalDungeonDAGGenerator {
  private static readonly plans=new Map<string,DungeonNode[][][]>();
  public static validate(){const r=config.questAndTrialGenerator,seen=new Set<string>();for(const c of r.monolithFallbacks){const spot=SPOTS.indexOf(c.spot as SpotType),id=`${c.spot}/${c.depth}/${c.lane}`;if(spot<1||!Number.isInteger(c.depth)||c.depth<1||c.depth>=SPOT_DEPTHS[spot]||!Number.isInteger(c.lane)||c.lane<0||c.lane>2||seen.has(id))throw new Error('Invalid monolith fallback');seen.add(id);}if(seen.size<(r.standardMilestones[6].requiredMonoliths??2))throw new Error('Insufficient guaranteed monolith locations');}
  public static generate(floor:number,spot:SpotType,masterSeed:number,campaign=false):DungeonNode[][]{
    CardinalFloorScaler.assertFloor(floor);if(!SPOTS.includes(spot))throw new Error('Unknown spot');this.validate();
    const r=config.questAndTrialGenerator,key=`${floor}/${masterSeed}/${campaign?1:0}/${JSON.stringify(r.monolithFallbacks)}/${r.standardMilestones[6].requiredMonoliths}`;let graphs=this.plans.get(key);
    if(!graphs){graphs=SPOTS.map(s=>this.legacyGenerate(floor,s,masterSeed));let count=graphs.flat(2).filter(n=>n.type==='NODE_08_MONOLITH').length;
      for(const c of r.monolithFallbacks){if(count>=(r.standardMilestones[6].requiredMonoliths??2))break;const node=graphs[SPOTS.indexOf(c.spot as SpotType)][c.depth-1][c.lane];if(node.type!=='NODE_08_MONOLITH'){node.type='NODE_08_MONOLITH';node.progress=NODE_PROGRESS[7];count++;}}
      if(campaign){
        const ensure=(spot:SpotType,type:NodeType)=>{const nodes=graphs![SPOTS.indexOf(spot)].flat().filter(n=>!n.terminal);if(nodes.some(n=>n.type===type))return;const target=nodes.find(n=>n.type==='NODE_01_NORMAL')??nodes.find(n=>!['NODE_08_MONOLITH','NODE_02_ELITE','NODE_05_SAFE_CAMP','NODE_06_VIP_RESCUE'].includes(n.type));if(!target)throw new Error('No room for campaign encounter guarantee');target.type=type;target.progress=NODE_PROGRESS[NODE_TYPES.indexOf(type)];};
        ensure('SPOT_02_FIELD','NODE_02_ELITE');ensure('SPOT_06_LABYRINTH','NODE_02_ELITE');
        if(!graphs.flat(2).some(n=>!n.terminal&&n.type==='NODE_05_SAFE_CAMP'))ensure('SPOT_02_FIELD','NODE_05_SAFE_CAMP');
        if(!graphs.flat(2).some(n=>!n.terminal&&n.type==='NODE_06_VIP_RESCUE'))ensure('SPOT_02_FIELD','NODE_06_VIP_RESCUE');
      }
      if(this.plans.size>=128)this.plans.delete(this.plans.keys().next().value!);this.plans.set(key,graphs);
    }return structuredClone(graphs[SPOTS.indexOf(spot)]);
  }
  public static matches(node:DungeonNode,floor:number,spot:SpotType,masterSeed:number,campaign=false){const equal=(rows:DungeonNode[][])=>{const c=rows[node.depth-1]?.find(n=>n.id===node.id);return!!c&&c.depth===node.depth&&c.lane===node.lane&&c.type===node.type&&c.progress===node.progress&&c.terminal===node.terminal&&c.nextIds.join(',')===node.nextIds.join(',');};return equal(this.generate(floor,spot,masterSeed,campaign))||equal(this.legacyGenerate(floor,spot,masterSeed));}
  public static legacyGenerate(floor: number, spot: SpotType, masterSeed: number): DungeonNode[][] {
    CardinalFloorScaler.assertFloor(floor);
    const spotIdx = SPOTS.indexOf(spot);
    if (spotIdx < 0) throw new Error('Unknown spot');
    const maxDepth = SPOT_DEPTHS[spotIdx];
    return Array.from({ length: maxDepth }, (_, d) => Array.from({ length: 3 }, (_, lane) => {
      const rng = new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed, floor, spotIdx * 1000 + d * 3 + lane));
      const weights = [35, 18, 14, d >= Math.floor(maxDepth / 2) ? 8 : 0, 10, 6, d >= Math.floor(maxDepth / 3) ? 4 : 0, 5];
      let roll = rng.nextFloat() * weights.reduce((a, b) => a + b, 0);
      let i = weights.findIndex(w => (roll -= w) < 0);
      if (i < 0) i = 0;
      return { id: `${spot}_${d + 1}_${lane}`, depth: d + 1, lane, type: NODE_TYPES[i], progress: NODE_PROGRESS[i], terminal: d + 1 === maxDepth,
        nextIds: d + 1 === maxDepth ? [] : [0, 1, 2].map(l => `${spot}_${d + 2}_${l}`) };
    }));
  }
  public static scoutChance(floor: number, dex: number, hasIntel: boolean): number {
    CardinalFloorScaler.assertFloor(floor);
    return Math.max(0, Math.min(1, 0.45 + (dex - (8 + (floor - 1) * 7)) * 0.012 + (hasIntel ? 0.35 : 0)));
  }
}
