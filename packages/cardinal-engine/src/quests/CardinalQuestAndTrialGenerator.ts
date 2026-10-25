import { config } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { FloorEcosystemBundle } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
export interface MilestoneDef { id: string; bit: number; spot: string; name: string; rewardCol: number; uniqueRateAddPphm: number; condition: { kind: string; targetId?: string; required: number }; unlocks: string[] }
export class CardinalQuestAndTrialGenerator {
  public static generateFloorMilestones(floor: number, ecosystem: FloorEcosystemBundle): MilestoneDef[] {
    if (floor !== ecosystem.floor) throw new Error('Ecosystem floor mismatch');
    const conditions = [
      { kind: 'OUTPOST_DEFENSE', required: 5 },
      { kind: 'KILL', targetId: ecosystem.monsters[6].id, required: 1 },
      { kind: ['PARRY_COUNT', 'SWITCH_COUNT', 'WEAK_BREAK_COUNT'][(floor - 1) % 3], required: 3 },
      { kind: 'KILL', targetId: ecosystem.monsters[4].id, required: 3 },
      { kind: 'KILL', targetId: ecosystem.monsters[5].id, required: 3 },
      { kind: 'VIP_SURVIVED', required: 1 }, { kind: 'MONOLITH', required: 2 },
      { kind: 'LABYRINTH_MAP', required: 50 }, { kind: 'LABYRINTH_MAP_AND_DEPTH_15', required: 80 }, { kind: 'FLOOR_MAP', required: 100 }
    ];
    const spots = ecosystem.context.spots;
    const names = [`前線基地「${spots.outpost}」の確保`, `「${spots.subDungeon}」の封印核`, `「${spots.shrine}」の武技試練`, `${ecosystem.monsters[4].name}の討伐`, `${ecosystem.monsters[5].name}の討伐`, '先行調査隊の救援', '古代石碑の解読', '迷宮中間篝火の確保', '階層主の大扉の発見', '階層全域の完全踏破'];
    const unlocks = [['UNIQUE_DROP', 'BARGAIN_1'], ['BOSS_GIMMICK_SEALED', 'LEVEL_CAP_MAX'], [], [], [], [], [], ['MIDPOINT_CAMP', 'BARGAIN_2'], ['BOSS_DOOR'], ['PITY_ELIGIBLE']];
    return config.questAndTrialGenerator.standardMilestones.map((m, i) => ({ id: m.id, bit: i, spot: m.spot, name: `第${floor}層 ${names[i]}`, rewardCol: Math.floor(CardinalFloorScaler.getBaseCol(floor) * m.colRewardMult), uniqueRateAddPphm: m.uniqueRateAddPphm, condition: conditions[i], unlocks: unlocks[i] }));
  }
}
