import { config } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { FloorEcosystemBundle } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
export interface MilestoneDef { id: string; bit: number; spot: string; name: string; rewardCol: number; rewards:{col:number;lowOre:number;midOre:number;highOre:number;soulDust:number;cleanse:number}; uniqueRateAddPphm: number; condition: { kind: string; targetId?: string; required: number; depthRequired?:number }; unlocks: string[] }
export class CardinalQuestAndTrialGenerator {
  public static readonly rules=config.questAndTrialGenerator;
  public static readonly version=this.rules.executionVersion;
  public static trialRequirement(floor:number){CardinalFloorScaler.assertFloor(floor);const kind=this.rules.standardMilestones[2].trialCycle![(floor-1)%3] as keyof typeof this.rules.trialRequirements,r=this.rules.trialRequirements[kind];return{kind,required:Math.min(r.cap,r.base+Math.floor(floor/r.floorDivisor))};}
  public static validate(){if(this.version!=='1.0.0'||this.rules.standardMilestones.length!==10)throw new Error('Invalid milestone rules');if(new Set(this.rules.standardMilestones.map(m=>m.id)).size!==10||this.rules.standardMilestones[2].trialCycle?.join(',')!=='PARRY_COUNT,SWITCH_COUNT,WEAK_BREAK_COUNT')throw new Error('Invalid milestone identities');for(const m of this.rules.standardMilestones)if(!Number.isFinite(m.colRewardMult)||m.colRewardMult<0||!Number.isSafeInteger(m.uniqueRateAddPphm)||m.uniqueRateAddPphm<0)throw new Error('Invalid milestone payout');for(const r of Object.values(this.rules.trialRequirements))if(![r.base,r.floorDivisor,r.cap].every(n=>Number.isSafeInteger(n)&&n>0))throw new Error('Invalid trial requirement');for(const m of this.rules.standardMilestones)for(const n of Object.values(m.itemRewards))if(!Number.isSafeInteger(n)||n<0)throw new Error('Invalid milestone reward');}
  public static generateFloorMilestones(floor: number, ecosystem: FloorEcosystemBundle): MilestoneDef[] {
    if (floor !== ecosystem.floor) throw new Error('Ecosystem floor mismatch');
    const conditions = [
      { kind: 'OUTPOST_DEFENSE', required: this.rules.standardMilestones[0].requiredDepth! },
      { kind: 'KILL', targetId: ecosystem.monsters[6].id, required: 1,depthRequired:this.rules.standardMilestones[1].requiredDepth },
      this.trialRequirement(floor),
      { kind: 'KILL', targetId: ecosystem.monsters[4].id, required: this.rules.standardMilestones[3].requiredKills! },
      { kind: 'KILL', targetId: ecosystem.monsters[5].id, required: this.rules.standardMilestones[4].requiredKills! },
      { kind: 'VIP_SURVIVED', required: 1 }, { kind: 'MONOLITH', required: this.rules.standardMilestones[6].requiredMonoliths! },
      { kind: 'LABYRINTH_MAP', required: 50,depthRequired:this.rules.standardMilestones[7].requiredDepth }, { kind: 'LABYRINTH_MAP_AND_DEPTH_15', required: 80,depthRequired:this.rules.standardMilestones[8].requiredDepth }, { kind: 'FLOOR_MAP', required: 100 }
    ];
    const spots = ecosystem.context.spots;
    const names = [`前線基地「${spots.outpost}」の確保`, `「${spots.subDungeon}」の封印核`, `「${spots.shrine}」の武技試練`, `${ecosystem.monsters[4].name}の討伐`, `${ecosystem.monsters[5].name}の討伐`, '先行調査隊の救援', '古代石碑の解読', '迷宮中間篝火の確保', '階層主の大扉の発見', '階層全域の完全踏破'];
    const unlocks = [['UNIQUE_DROP', 'BARGAIN_1'], ['BOSS_GIMMICK_SEALED', 'LEVEL_CAP_MAX'], [], [], [], [], [], ['MIDPOINT_CAMP', 'BARGAIN_2'], ['BOSS_DOOR'], ['PITY_ELIGIBLE']];
    return this.rules.standardMilestones.map((m, i) => ({ id: m.id, bit: i, spot: m.spot, name: `第${floor}層 ${names[i]}`, rewardCol: Math.floor(CardinalFloorScaler.getBaseCol(floor) * m.colRewardMult), rewards:{col:Math.floor(CardinalFloorScaler.getBaseCol(floor)*m.colRewardMult),...m.itemRewards}, uniqueRateAddPphm: m.uniqueRateAddPphm, condition: conditions[i], unlocks: unlocks[i] }));
  }
}
