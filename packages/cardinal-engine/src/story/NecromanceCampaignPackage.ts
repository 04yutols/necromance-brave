import { regionEditionBaseVersion, regionEditionForVersion } from '../execution/regions/editions.js';
import intent from '../generated/necromance/story/campaign-intent.json' with { type: 'json' };
import commanderIntent from '../generated/necromance/story/campaign-commander-intent.json' with { type: 'json' };
import awakeningIntent from '../generated/necromance/story/campaign-awakening-intent.json' with { type: 'json' };
import { authoringCatalog, authoringText } from '../authoring/necromance/AuthoringCatalog.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { necromanceFail } from '../necromance/NecromanceRules.js';
import { validateNecromanceStoryCanon, NecromanceStoryPackage } from './NecromanceStoryPackage.js';

export const NECROMANCE_CAMPAIGN_VERSION = 'NB-CAMPAIGN-ENTRY-1.0.0';
export const campaignEntryRules = { firstDepth: 1, reachableDepth: 9, openingRouteEdges: 4, huntDepths: [2, 5, 8] as readonly number[], surveyTicks: 2, moveTicks: 3 } as const;
export const NECROMANCE_CAMPAIGN_ROUTE_VERSION = 'NB-CAMPAIGN-ENTRY-1.1.0';
export const NECROMANCE_CAMPAIGN_CITY_VERSION = 'NB-CAMPAIGN-ENTRY-1.2.0';
export const NECROMANCE_CAMPAIGN_FORT_VERSION = 'NB-CAMPAIGN-ENTRY-1.3.0';
export const NECROMANCE_CAMPAIGN_TEMPLE_VERSION = 'NB-CAMPAIGN-ENTRY-1.4.0';
export const NECROMANCE_CAMPAIGN_BASIN_VERSION = 'NB-CAMPAIGN-ENTRY-1.5.0';
export const NECROMANCE_CAMPAIGN_GATEWAY_VERSION = 'NB-CAMPAIGN-ENTRY-1.6.0';
export const NECROMANCE_CAMPAIGN_FOREST_VERSION = 'NB-CAMPAIGN-ENTRY-1.7.0';
export const NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION = 'NB-CAMPAIGN-ENTRY-1.8.0';
export const NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION = 'NB-CAMPAIGN-ENTRY-1.9.0';
export const NECROMANCE_CAMPAIGN_FINALE_VERSION = 'NB-CAMPAIGN-ENTRY-1.10.0';
export const NECROMANCE_CAMPAIGN_COMMANDER_VERSION = 'NB-CAMPAIGN-ENTRY-1.11.0';
export const NECROMANCE_CAMPAIGN_AWAKENING_VERSION = 'NB-CAMPAIGN-ENTRY-1.12.0';
export const NECROMANCE_EQUIPMENT_VERSION = 'NB-EQUIPMENT-1.0.0';
export const NECROMANCE_WORLD_FACTIONS_VERSION = 'NB-WORLD-FACTIONS-1.0.0';
export const NECROMANCE_EQUIPMENT_AWAKENING_VERSION = 'NB-EQUIPMENT-1.1.0';
export const NECROMANCE_FACTIONS_AWAKENING_VERSION = 'NB-WORLD-FACTIONS-1.1.0';
export const NECROMANCE_CAMPAIGN_CYCLE_VERSION = 'NB-CAMPAIGN-ENTRY-1.13.0';
export const NECROMANCE_EQUIPMENT_CYCLE_VERSION = 'NB-EQUIPMENT-1.2.0';
export const NECROMANCE_FACTIONS_CYCLE_VERSION = 'NB-WORLD-FACTIONS-1.2.0';
export const NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION = 'NB-CAMPAIGN-ENTRY-1.14.0';
export const NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION = 'NB-EQUIPMENT-1.3.0';
export const NECROMANCE_FACTIONS_GUARDHOUSE_VERSION = 'NB-WORLD-FACTIONS-1.3.0';
export const NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION = 'NB-CAMPAIGN-ENTRY-1.15.0';
export const NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION = 'NB-EQUIPMENT-1.4.0';
export const NECROMANCE_FACTIONS_BELL_TOWER_VERSION = 'NB-WORLD-FACTIONS-1.4.0';
export const NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION = 'NB-CAMPAIGN-ENTRY-1.16.0';
export const NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION = 'NB-EQUIPMENT-1.5.0';
export const NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION = 'NB-WORLD-FACTIONS-1.5.0';
export const NECROMANCE_CAMPAIGN_GROWTH_VERSION = 'NB-CAMPAIGN-ENTRY-1.17.0';
export const NECROMANCE_CAMPAIGN_BALANCED_VERSION = 'NB-CAMPAIGN-ENTRY-1.18.0';
export const NECROMANCE_EQUIPMENT_GROWTH_VERSION = 'NB-EQUIPMENT-1.6.0';
export const NECROMANCE_EQUIPMENT_BALANCED_VERSION = 'NB-EQUIPMENT-1.7.0';
export const NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION = 'NB-CAMPAIGN-ENTRY-1.19.0';
export const NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION = 'NB-EQUIPMENT-1.8.0';
export const NECROMANCE_CAMPAIGN_REGION_EF_VERSION = 'NB-CAMPAIGN-ENTRY-1.20.0';
export const NECROMANCE_EQUIPMENT_REGION_EF_VERSION = 'NB-EQUIPMENT-1.9.0';
export const NECROMANCE_CAMPAIGN_REGION_G_VERSION = 'NB-CAMPAIGN-ENTRY-1.21.0';
export const NECROMANCE_EQUIPMENT_REGION_G_VERSION = 'NB-EQUIPMENT-1.10.0';
export const NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION = 'NB-CAMPAIGN-ENTRY-1.22.0';
export const NECROMANCE_EQUIPMENT_STAGE1_VERSION = 'NB-EQUIPMENT-1.11.0';
export const NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION = 'NB-CAMPAIGN-ENTRY-1.23.0';
export const NECROMANCE_EQUIPMENT_STAGE2_VERSION = 'NB-EQUIPMENT-1.12.0';
export const NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION = 'NB-CAMPAIGN-ENTRY-1.24.0';
export const NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION = 'NB-EQUIPMENT-1.13.0';
export const NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION = 'NB-CAMPAIGN-ENTRY-1.25.0';
export const NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION = 'NB-EQUIPMENT-1.14.0';
export const NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION = 'NB-CAMPAIGN-ENTRY-1.26.0';
export const NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION = 'NB-EQUIPMENT-1.15.0';
export const NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION = 'NB-CAMPAIGN-ENTRY-1.27.0';
export const NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION = 'NB-EQUIPMENT-1.16.0';
export const NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION = 'NB-CAMPAIGN-ENTRY-1.28.0';
export const NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION = 'NB-EQUIPMENT-1.17.0';
export const NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION = 'NB-CAMPAIGN-ENTRY-1.29.0';
export const NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION = 'NB-EQUIPMENT-1.18.0';
export const NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION = 'NB-CAMPAIGN-ENTRY-1.30.0';
export const NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION = 'NB-EQUIPMENT-1.19.0';
export const NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION = 'NB-CAMPAIGN-ENTRY-1.31.0';
export const NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION = 'NB-EQUIPMENT-1.20.0';
export const hasNecromanceBossBreakCampaign = (version: string) =>
  regionEditionBaseVersion(version) === NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION || regionEditionBaseVersion(version) === NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION;
export const hasNecromanceRtrQuestsFullCampaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION || version === NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION || hasNecromanceBossBreakCampaign(version);
export const hasNecromanceRtrQuestsCampaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION || version === NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION || hasNecromanceRtrQuestsFullCampaign(version);
export const hasNecromanceRustedTriumphalRoadAreas0204Campaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || hasNecromanceRtrQuestsCampaign(version);
export const hasNecromanceRustedTriumphalRoadArea01TuningCampaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || hasNecromanceRustedTriumphalRoadAreas0204Campaign(version);
export const hasNecromanceRustedTriumphalRoadStage1Campaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || hasNecromanceRustedTriumphalRoadArea01TuningCampaign(version);
export const hasNecromanceBattleRedesignStage2Campaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION || version === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION || hasNecromanceRustedTriumphalRoadStage1Campaign(version);
export const hasNecromanceBattleRedesignStage1Campaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION || version === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION || hasNecromanceBattleRedesignStage2Campaign(version);
export const hasNecromanceEquipmentStage2Campaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION || version === NECROMANCE_EQUIPMENT_STAGE2_VERSION || hasNecromanceBattleRedesignStage1Campaign(version);
export const hasNecromanceEquipmentStage1Campaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION || version === NECROMANCE_EQUIPMENT_STAGE1_VERSION || hasNecromanceEquipmentStage2Campaign(version);
export const hasNecromanceRegionGCampaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_REGION_G_VERSION || version === NECROMANCE_EQUIPMENT_REGION_G_VERSION || hasNecromanceEquipmentStage1Campaign(version);
export const hasNecromanceRegionEfCampaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_REGION_EF_VERSION || version === NECROMANCE_EQUIPMENT_REGION_EF_VERSION || hasNecromanceRegionGCampaign(version);
export const hasNecromanceGuardianGateCampaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION || version === NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION || hasNecromanceRegionEfCampaign(version);
export const hasNecromanceBalancedCampaign = (version: string) =>
  version === NECROMANCE_CAMPAIGN_BALANCED_VERSION || version === NECROMANCE_EQUIPMENT_BALANCED_VERSION || hasNecromanceGuardianGateCampaign(version);
export const hasNecromanceCampaignGrowth = (version: string) =>
  version === NECROMANCE_CAMPAIGN_GROWTH_VERSION || version === NECROMANCE_EQUIPMENT_GROWTH_VERSION || hasNecromanceBalancedCampaign(version);
const awakeningBaseVersions: ReadonlyMap<string, string> = new Map([
  [NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_CAMPAIGN_COMMANDER_VERSION],
  [NECROMANCE_EQUIPMENT_AWAKENING_VERSION, NECROMANCE_EQUIPMENT_VERSION],
  [NECROMANCE_FACTIONS_AWAKENING_VERSION, NECROMANCE_WORLD_FACTIONS_VERSION],
]);
const cycleBaseVersions: ReadonlyMap<string, string> = new Map([
  [NECROMANCE_CAMPAIGN_CYCLE_VERSION, NECROMANCE_CAMPAIGN_AWAKENING_VERSION],
  [NECROMANCE_EQUIPMENT_CYCLE_VERSION, NECROMANCE_EQUIPMENT_AWAKENING_VERSION],
  [NECROMANCE_FACTIONS_CYCLE_VERSION, NECROMANCE_FACTIONS_AWAKENING_VERSION],
]);
const guardhouseBaseVersions: ReadonlyMap<string, string> = new Map([
  [NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION],
  [NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_EQUIPMENT_CYCLE_VERSION],
  [NECROMANCE_FACTIONS_GUARDHOUSE_VERSION, NECROMANCE_FACTIONS_CYCLE_VERSION],
]);
const bellTowerBaseVersions: ReadonlyMap<string, string> = new Map([
  [NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION],
  [NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION],
  [NECROMANCE_FACTIONS_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_GUARDHOUSE_VERSION],
]);
const monsterVarietyBaseVersions: ReadonlyMap<string, string> = new Map([
  [NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION],
  [NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION],
  [NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION],
  [NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION],
  [NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION],
  [NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION],
  [NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION],
  [NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION],
  [NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION],
  [NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION],
  [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION],
  [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION],
  [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION],
  [NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION],
  [NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION],
  [NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION],
  [NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION],
  [NECROMANCE_EQUIPMENT_GROWTH_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION],
  [NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION],
  [NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION],
  [NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION],
  [NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION],
  [NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION],
  [NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION],
  [NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION],
  [NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION],
  [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION],
  [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION],
  [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION],
  [NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION],
  [NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION],
  [NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION],
  [NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION],
]);
export const hasNecromanceMonsterVarietyCampaign = (version: string) => monsterVarietyBaseVersions.has(regionEditionBaseVersion(version));
export const hasNecromanceBellTowerCampaign = (version: string) => bellTowerBaseVersions.has(version) || hasNecromanceMonsterVarietyCampaign(version);
export const hasNecromanceGuardhouseCampaign = (version: string) => guardhouseBaseVersions.has(version) || hasNecromanceBellTowerCampaign(version);
export const hasNecromanceCampaignCycle = (version: string) => cycleBaseVersions.has(version) || hasNecromanceGuardhouseCampaign(version);
export const hasNecromanceStoryAwakening = (version: string) => awakeningBaseVersions.has(version) || hasNecromanceCampaignCycle(version);
export const hasNecromanceCommanderStage = (version: string) =>
  version === NECROMANCE_CAMPAIGN_COMMANDER_VERSION || version === NECROMANCE_EQUIPMENT_VERSION ||
  version === NECROMANCE_WORLD_FACTIONS_VERSION || hasNecromanceStoryAwakening(version);
export const hasNecromanceWorldFactions = (version: string) =>
  version === NECROMANCE_WORLD_FACTIONS_VERSION || version === NECROMANCE_FACTIONS_AWAKENING_VERSION ||
  version === NECROMANCE_FACTIONS_CYCLE_VERSION || version === NECROMANCE_FACTIONS_GUARDHOUSE_VERSION ||
  version === NECROMANCE_FACTIONS_BELL_TOWER_VERSION || version === NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION;
export const hasNecromanceEquipmentSystem = (version: string) =>
  regionEditionBaseVersion(version) === NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION || version === NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION || version === NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION || version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || version === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION || version === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION || version === NECROMANCE_EQUIPMENT_STAGE2_VERSION || version === NECROMANCE_EQUIPMENT_STAGE1_VERSION || version === NECROMANCE_EQUIPMENT_REGION_G_VERSION || version === NECROMANCE_EQUIPMENT_REGION_EF_VERSION || version === NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION || version === NECROMANCE_EQUIPMENT_BALANCED_VERSION || version === NECROMANCE_EQUIPMENT_GROWTH_VERSION || version === NECROMANCE_EQUIPMENT_VERSION || version === NECROMANCE_EQUIPMENT_AWAKENING_VERSION ||
  version === NECROMANCE_EQUIPMENT_CYCLE_VERSION || version === NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION ||
  version === NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION || version === NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION || hasNecromanceWorldFactions(version);

export function campaignAwakeningVersionFor(version: string) {
  if (hasNecromanceWorldFactions(version)) return NECROMANCE_FACTIONS_AWAKENING_VERSION;
  if (hasNecromanceEquipmentSystem(version)) return NECROMANCE_EQUIPMENT_AWAKENING_VERSION;
  return NECROMANCE_CAMPAIGN_AWAKENING_VERSION;
}
export function campaignCycleVersionFor(version: string) {
  if (hasNecromanceBattleRedesignStage2Campaign(version)) return version;
  if (hasNecromanceMonsterVarietyCampaign(version)) return campaignMonsterVarietyVersionFor(version);
  if (hasNecromanceBellTowerCampaign(version)) return campaignBellTowerVersionFor(version);
  if (hasNecromanceGuardhouseCampaign(version)) return campaignGuardhouseVersionFor(version);
  if (hasNecromanceWorldFactions(version)) return NECROMANCE_FACTIONS_CYCLE_VERSION;
  if (hasNecromanceEquipmentSystem(version)) return NECROMANCE_EQUIPMENT_CYCLE_VERSION;
  return NECROMANCE_CAMPAIGN_CYCLE_VERSION;
}
export function campaignGuardhouseVersionFor(version: string) {
  if (hasNecromanceMonsterVarietyCampaign(version)) return campaignMonsterVarietyVersionFor(version);
  if (hasNecromanceBellTowerCampaign(version)) return campaignBellTowerVersionFor(version);
  if (hasNecromanceWorldFactions(version)) return NECROMANCE_FACTIONS_GUARDHOUSE_VERSION;
  if (hasNecromanceEquipmentSystem(version)) return NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION;
  return NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION;
}
export function campaignBellTowerVersionFor(version: string) {
  if (hasNecromanceMonsterVarietyCampaign(version)) return campaignMonsterVarietyVersionFor(version);
  if (hasNecromanceWorldFactions(version)) return NECROMANCE_FACTIONS_BELL_TOWER_VERSION;
  if (hasNecromanceEquipmentSystem(version)) return NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION;
  return NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION;
}
export function campaignMonsterVarietyVersionFor(version: string) {
  if (hasNecromanceWorldFactions(version)) return NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION;
  if (hasNecromanceEquipmentSystem(version)) return NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION;
  return NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION;
}
export const campaignRouteRules = {
  stops: [
    { depth: 2, surveyLabel: '崩れた回廊の足場を確かめる' },
    { depth: 5, surveyLabel: '分岐の道標を読み取る' },
    { depth: 8, surveyLabel: '地下拠点へ続く階段を確かめる' },
  ],
  huntSecuresPassage: true,
} as const;

export const campaignCityRules = {
  reachableDepth: 20,
  rescueDepth: 12,
  mountainStartsAt: 17,
  ridgeBeatId: 'NB_BEAT_VILLAGE_ABANDONED',
  stops: [
    { depth: 12, surveyLabel: '避難区画を迂回する道を調べる' },
    { depth: 16, surveyLabel: '山稜へ続く連絡路を確かめる' },
  ],
} as const;

export const campaignFortRules = {
  reachableDepth: 33,
  campDepth: 25,
  blockadeDepth: 27,
  traditionDepth: 29,
  traditionBeatId: 'NB_BEAT_TRADITION',
  stops: [
    { depth: 24, surveyLabel: '足跡をたどって稜線の下降路を調べる' },
    { depth: 27, surveyLabel: '水路を通って封鎖を抜ける' },
  ],
} as const;

export const campaignCommanderRules = {
  depth: 28,
  beatId: 'NB_BEAT_COMMANDER_DUEL',
  requiresFacts: ['NB_FACT_VILLAGE_ABANDONED'],
  resolution: { interrupts: 1, heroDamage: 1 },
  encounter: { scalingSpeciesId: 'NRS_WOLF', rank: 'ELITE', hazard: 'STUN', enemyInitiative: true,
    origin: { kind: 'PERSON', sourceId: 'NB_ACTOR_LEGION_COMMANDER' }, label: '軍団長' },
} as const;

export const campaignTempleRules = {
  reachableDepth: 42,
  campDepth: 34,
  knightDepth: 38,
  knightBeatId: 'NB_BEAT_KNIGHT_KILLED',
  encounter: { scalingSpeciesId: 'NRS_SHELL', rank: 'NORMAL', hazard: 'STUN',
    origin: { kind: 'TRANSFORMED_PERSON', sourceId: 'NB_BEAT_KNIGHT_KILLED' }, label: '変貌した騎士' },
  stops: [{ depth: 36, surveyLabel: '崩れた祭廊から神殿の奥への道を調べる' }],
} as const;

export const campaignBasinRules = {
  reachableDepth: 50,
  campDepth: 43,
  rescueDepth: 45,
  tradeDepth: 47,
  tradeBeatId: 'NB_BEAT_DEPUTY_EXECUTED',
  stops: [{ depth: 45, surveyLabel: '脇道から荷の記録を確かめる' }],
} as const;

export const campaignGatewayRules = {
  reachableDepth: 60,
  campDepth: 51,
  reunionDepth: 53,
  blockadeDepth: 55,
  surveillanceDepth: 58,
  reunionBeatId: 'NB_BEAT_BANDIT_REUNION',
  surveillanceBeatId: 'NB_BEAT_SURVEILLANCE',
  stops: [{ depth: 55, surveyLabel: '盗賊団が開けた荷揚げ口を調べる' }],
} as const;

export const campaignForestRules = {
  reachableDepth: 72,
  firstDepth: 61,
  traceDepth: 62,
  campDepth: 66,
  predecessorDepth: 69,
  traceBeatId: 'NB_BEAT_PREDECESSOR_TRACE',
  releaseBeatId: 'NB_BEAT_PREDECESSOR_RELEASED',
  encounter: { scalingSpeciesId: 'NRS_WISP', rank: 'NORMAL', hazard: 'POISON',
    origin: { kind: 'PERSONALITY_BOUND', sourceId: 'NB_BEAT_PREDECESSOR_RELEASED' }, label: '魂を縛られた先代団長' },
  stops: [{ depth: 65, surveyLabel: '濁りを避けて根の間の道を調べる' }],
} as const;

export const campaignCastleGateRules = {
  firstDepth: 73,
  reachableDepth: 82,
  campDepth: 76,
  resolveDepth: 78,
  defenseDepth: 80,
  resolveBeatId: 'NB_BEAT_HERO_RESOLVE',
  defenseRank: 'NORMAL',
  stops: [{ depth: 75, surveyLabel: '城壁沿いの斜面から外門への道を調べる' }],
} as const;

export const campaignThroneApproachRules = {
  firstDepth: 83,
  reachableDepth: 99,
  researchCampDepth: 84,
  researchBlockadeDepth: 86,
  researchDepth: 88,
  researchBeatId: 'NB_BEAT_RESEARCH_TRACE',
  approachStartsAt: 93,
  defenseDepth: 96,
  defenseRank: 'NORMAL',
  approachBeatId: 'NB_BEAT_THRONE_APPROACH',
  stops: [{ depth: 86, surveyLabel: '毒霧を避けて保守通路を調べる' }],
} as const;

export const campaignFinaleRules = {
  depth: 100,
  campDepth: campaignThroneApproachRules.reachableDepth,
  encounter: { scalingSpeciesId: 'NRS_WISP', rank: 'ELITE', hazard: 'STUN',
    origin: { kind: 'PERSON', sourceId: 'NB_BEAT_MONARCH_DEFEATED' }, label: '魔王' },
  scenes: [
    { beatId: 'NB_BEAT_MONARCH_DEFEATED', resultKey: 'monarchResultId' },
    { beatId: 'NB_BEAT_FALSE_PEACE', resultKey: 'peaceResultId' },
    { beatId: 'NB_BEAT_RECOVERY_RESISTED', resultKey: 'resistanceResultId' },
    { beatId: 'NB_BEAT_WATCHER_REVEALED', resultKey: 'watcherResultId' },
  ],
} as const;

export const campaignAwakeningRules = { depth: campaignCastleGateRules.resolveDepth, beatId: 'NB_BEAT_FORM_AWAKENED',
  requiresFacts: ['NB_FACT_HERO_RESOLVE'], learningScope: 'STORY_COOPERATION' } as const;

const travelStages = [
  { version: NECROMANCE_CAMPAIGN_VERSION, end: campaignEntryRules.reachableDepth, stops: [], waypoints: [], safeDepths: [campaignEntryRules.reachableDepth] },
  { version: NECROMANCE_CAMPAIGN_ROUTE_VERSION, end: campaignEntryRules.reachableDepth, stops: campaignRouteRules.stops, waypoints: [], safeDepths: [] },
  { version: NECROMANCE_CAMPAIGN_CITY_VERSION, end: campaignCityRules.reachableDepth, stops: campaignCityRules.stops, waypoints: [], safeDepths: [] },
  { version: NECROMANCE_CAMPAIGN_FORT_VERSION, end: campaignFortRules.reachableDepth, stops: campaignFortRules.stops,
    waypoints: [campaignFortRules.campDepth, campaignFortRules.traditionDepth], safeDepths: [campaignFortRules.campDepth] },
  { version: NECROMANCE_CAMPAIGN_TEMPLE_VERSION, end: campaignTempleRules.reachableDepth, stops: campaignTempleRules.stops,
    waypoints: [campaignTempleRules.campDepth, campaignTempleRules.knightDepth], safeDepths: [campaignTempleRules.campDepth] },
  { version: NECROMANCE_CAMPAIGN_BASIN_VERSION, end: campaignBasinRules.reachableDepth, stops: campaignBasinRules.stops,
    waypoints: [campaignBasinRules.campDepth, campaignBasinRules.tradeDepth], safeDepths: [campaignBasinRules.campDepth] },
  { version: NECROMANCE_CAMPAIGN_GATEWAY_VERSION, end: campaignGatewayRules.reachableDepth, stops: campaignGatewayRules.stops,
    waypoints: [campaignGatewayRules.campDepth, campaignGatewayRules.reunionDepth, campaignGatewayRules.surveillanceDepth],
    safeDepths: [campaignGatewayRules.campDepth] },
  { version: NECROMANCE_CAMPAIGN_FOREST_VERSION, end: campaignForestRules.reachableDepth, stops: campaignForestRules.stops,
    waypoints: [campaignForestRules.traceDepth, campaignForestRules.campDepth, campaignForestRules.predecessorDepth],
    safeDepths: [campaignForestRules.campDepth] },
  { version: NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION, end: campaignCastleGateRules.reachableDepth, stops: campaignCastleGateRules.stops,
    waypoints: [campaignCastleGateRules.campDepth, campaignCastleGateRules.resolveDepth, campaignCastleGateRules.defenseDepth],
    safeDepths: [campaignCastleGateRules.campDepth] },
  { version: NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION, end: campaignThroneApproachRules.reachableDepth, stops: campaignThroneApproachRules.stops,
    waypoints: [campaignThroneApproachRules.researchCampDepth, campaignThroneApproachRules.researchDepth,
      campaignThroneApproachRules.approachStartsAt, campaignThroneApproachRules.defenseDepth],
    safeDepths: [campaignThroneApproachRules.researchCampDepth, campaignThroneApproachRules.approachStartsAt, campaignThroneApproachRules.reachableDepth] },
  { version: NECROMANCE_CAMPAIGN_FINALE_VERSION, end: campaignFinaleRules.depth, stops: [], waypoints: [], safeDepths: [] },
  { version: NECROMANCE_CAMPAIGN_COMMANDER_VERSION, end: campaignFinaleRules.depth, stops: [], waypoints: [campaignCommanderRules.depth], safeDepths: [] },
  { version: NECROMANCE_EQUIPMENT_VERSION, end: campaignFinaleRules.depth, stops: [], waypoints: [], safeDepths: [] },
  { version: NECROMANCE_WORLD_FACTIONS_VERSION, end: campaignFinaleRules.depth, stops: [], waypoints: [], safeDepths: [] },
];
const travelByVersion = new Map(travelStages.map((stage, level) => {
  const unlocked = travelStages.slice(0, level + 1);
  return [stage.version, Object.freeze({
    level, end: stage.end, groupedTravel: level > 0,
    stops: Object.freeze(unlocked.flatMap(entry => [...entry.stops]).map(stop => Object.freeze({ ...stop }))),
    waypoints: Object.freeze([...new Set(unlocked.flatMap(entry => [entry.end, ...entry.waypoints, ...entry.stops.map(stop => stop.depth)]))].sort((a, b) => a - b)),
    safeDepths: Object.freeze(unlocked.flatMap<number>(entry => entry.safeDepths)),
  })] as const;
}));
for (const [version, base] of awakeningBaseVersions) travelByVersion.set(version, travelByVersion.get(base)!);
for (const [version, base] of cycleBaseVersions) travelByVersion.set(version, travelByVersion.get(base)!);
for (const [version, base] of guardhouseBaseVersions) travelByVersion.set(version, travelByVersion.get(base)!);
for (const [version, base] of bellTowerBaseVersions) travelByVersion.set(version, travelByVersion.get(base)!);
for (const [version, base] of monsterVarietyBaseVersions) travelByVersion.set(version, travelByVersion.get(base)!);
export const isNecromanceCampaignVersion = (version: string) => travelByVersion.has(regionEditionBaseVersion(version));
export function supportsNecromanceCampaignStage(version: string, stage: string) {
  if (hasNecromanceMonsterVarietyCampaign(stage) && !hasNecromanceMonsterVarietyCampaign(version)) return false;
  if (hasNecromanceBellTowerCampaign(stage) && !hasNecromanceBellTowerCampaign(version)) return false;
  if (hasNecromanceGuardhouseCampaign(stage) && !hasNecromanceGuardhouseCampaign(version)) return false;
  if (hasNecromanceCampaignCycle(stage) && !hasNecromanceCampaignCycle(version)) return false;
  if (hasNecromanceStoryAwakening(stage) && !hasNecromanceStoryAwakening(version)) return false;
  const current = travelByVersion.get(regionEditionBaseVersion(version)), required = travelByVersion.get(stage);
  return Boolean(current && required && current.level >= required.level);
}
export function canUpgradeNecromanceCampaign(from: string, to: string) {
  const target = regionEditionForVersion(to);
  if (target) {
    const { versions } = target.edition;
    return to !== versions.supply && (from === target.parent ||
      (to === versions.equipment && from === versions.campaign));
  }
  if (hasNecromanceBossBreakCampaign(to)) {
    return (from === NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION && to === NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION) ||
      ((from === NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION || from === NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION) && to === NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION);
  }
  if (hasNecromanceBossBreakCampaign(from)) {
    return false;
  }
  if (hasNecromanceRtrQuestsFullCampaign(to)) {
    return (from === NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION && to === NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION) ||
      ((from === NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION || from === NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION) && to === NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION);
  }
  if (hasNecromanceRtrQuestsFullCampaign(from)) {
    return false;
  }
  if (hasNecromanceRtrQuestsCampaign(to)) {
    return (from === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION && to === NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION) ||
      ((from === NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION || from === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION) && to === NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION);
  }
  if (hasNecromanceRtrQuestsCampaign(from)) {
    return false;
  }
  if (hasNecromanceRustedTriumphalRoadAreas0204Campaign(to)) {
    return (from === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION && to === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION) ||
      ((from === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || from === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION) && to === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  }
  if (hasNecromanceRustedTriumphalRoadAreas0204Campaign(from)) {
    return false;
  }
  if (hasNecromanceRustedTriumphalRoadArea01TuningCampaign(to)) {
    return (from === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION && to === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION) ||
      ((from === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || from === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION) && to === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);
  }
  if (hasNecromanceRustedTriumphalRoadArea01TuningCampaign(from)) {
    return false;
  }
  if (hasNecromanceRustedTriumphalRoadStage1Campaign(to)) {
    return (from === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION && to === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION) ||
      ((from === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || from === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION) && to === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION);
  }
  if (hasNecromanceRustedTriumphalRoadStage1Campaign(from)) {
    return false;
  }
  if (hasNecromanceBattleRedesignStage2Campaign(to)) {
    return (from === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION && to === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION) ||
      ((from === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION || from === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION) && to === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION);
  }
  if (hasNecromanceBattleRedesignStage1Campaign(from) || hasNecromanceBattleRedesignStage1Campaign(to)) {
    return from === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION && to === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION;
  }
  if (hasNecromanceEquipmentStage2Campaign(from) || hasNecromanceEquipmentStage2Campaign(to)) {
    return from === NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION && to === NECROMANCE_EQUIPMENT_STAGE2_VERSION;
  }
  if (hasNecromanceEquipmentStage1Campaign(from) || hasNecromanceEquipmentStage1Campaign(to)) {
    return from === NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION && to === NECROMANCE_EQUIPMENT_STAGE1_VERSION;
  }
  if (hasNecromanceRegionGCampaign(from) || hasNecromanceRegionGCampaign(to)) {
    return from === NECROMANCE_CAMPAIGN_REGION_G_VERSION && to === NECROMANCE_EQUIPMENT_REGION_G_VERSION;
  }
  if (hasNecromanceRegionEfCampaign(from) || hasNecromanceRegionEfCampaign(to)) {
    return from === NECROMANCE_CAMPAIGN_REGION_EF_VERSION && to === NECROMANCE_EQUIPMENT_REGION_EF_VERSION;
  }
  if (hasNecromanceGuardianGateCampaign(from) || hasNecromanceGuardianGateCampaign(to)) {
    return from === NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION && to === NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION;
  }
  if (hasNecromanceBalancedCampaign(from) || hasNecromanceBalancedCampaign(to)) {
    return from === NECROMANCE_CAMPAIGN_BALANCED_VERSION && to === NECROMANCE_EQUIPMENT_BALANCED_VERSION;
  }
  if (hasNecromanceCampaignGrowth(from) || hasNecromanceCampaignGrowth(to)) {
    return from === NECROMANCE_CAMPAIGN_GROWTH_VERSION && to === NECROMANCE_EQUIPMENT_GROWTH_VERSION;
  }
  return from !== to && supportsNecromanceCampaignStage(to, from);
}
export function necromanceCampaignTravel(version: string) {
  return travelByVersion.get(regionEditionBaseVersion(version)) ?? reject('CAMPAIGN_VERSION_REQUIRED', 'Expected a published campaign version');
}

function reject(code: string, message: string): never { return necromanceFail(code, '$.campaign', 'GOV-03', message); }

export class NecromanceCampaignPackage {
  static source(rulesetVersion?: string) {
    const source = structuredClone(intent);
    if (rulesetVersion && hasNecromanceCommanderStage(rulesetVersion)) {
      source.version = commanderIntent.version;
      const index = source.scenes.findIndex(scene => scene.beatId === campaignFortRules.traditionBeatId);
      source.scenes.splice(index, 0, structuredClone(commanderIntent.scene));
    }
    if (rulesetVersion && hasNecromanceStoryAwakening(rulesetVersion)) {
      source.version = awakeningIntent.version;
      const index = source.scenes.findIndex(scene => scene.beatId === campaignCastleGateRules.resolveBeatId);
      source.scenes.splice(index + 1, 0, structuredClone(awakeningIntent.scene));
    }
    return source;
  }

  static compile(raw: unknown) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).sort().join(',') !== 'chapterBudgetWeights,scenes,version') {
      return reject('CAMPAIGN_SHAPE', 'Expected the versioned campaign intent');
    }
    const input = raw as typeof intent;
    const hasAwakening = input.version === awakeningIntent.version;
    const hasCommander = input.version === commanderIntent.version || hasAwakening;
    if ((!hasCommander && input.version !== intent.version) || !Array.isArray(input.scenes) || input.scenes.length !== (hasAwakening ? 18 : hasCommander ? 17 : 16) ||
      !Array.isArray(input.chapterBudgetWeights) || input.chapterBudgetWeights.length !== 13 ||
      input.chapterBudgetWeights.some(n => !Number.isSafeInteger(n) || n < 1) || input.chapterBudgetWeights.reduce((sum, n) => sum + n, 0) !== 100) {
      return reject('CAMPAIGN_SHAPE', 'Require the registered scene count and a complete chapter budget');
    }
    const canon = validateNecromanceStoryCanon(authoringCatalog);
    const beats = authoringCatalog.beats.filter(b => b.chapterId !== 'CH01');
    if (hasCommander) {
      const index = beats.findIndex(beat => beat.id === campaignFortRules.traditionBeatId);
      beats.splice(index, 0, { id: campaignCommanderRules.beatId, chapterId: 'CH04', requiredOwner: 'PROTAGONIST',
        requiresFacts: [...campaignCommanderRules.requiresFacts], grantsFacts: [], irreversible: 'NONE', meaning: 'NONLETHAL_COMMANDER_DUEL' });
    }
    if (hasAwakening) {
      const index = beats.findIndex(beat => beat.id === campaignCastleGateRules.resolveBeatId);
      beats.splice(index + 1, 0, { id: campaignAwakeningRules.beatId, chapterId: 'CH09', requiredOwner: 'PROTAGONIST',
        requiresFacts: [...campaignAwakeningRules.requiresFacts], grantsFacts: [], irreversible: 'NONE', meaning: 'STORY_COOPERATION_FORM_LEARNING' });
    }
    const known = new Set(authoringCatalog.facts.filter(f => f.chapterId === 'CH01').map(f => f.id));
    const scenes = input.scenes.map((scene, index) => {
      const beat = beats[index];
      const chapter = authoringCatalog.chapters.find(ch => ch.id === beat.chapterId)!;
      if (!scene || typeof scene !== 'object' || Object.keys(scene).sort().join(',') !== 'beatId,depth,text,title' ||
        scene.beatId !== beat.id || !Number.isSafeInteger(scene.depth) || scene.depth < chapter.minDepth || scene.depth > chapter.maxDepth ||
        (beat.id === campaignCommanderRules.beatId && scene.depth !== campaignCommanderRules.depth) ||
        (beat.id === campaignAwakeningRules.beatId && scene.depth !== campaignAwakeningRules.depth) ||
        (index > 0 && scene.depth < input.scenes[index - 1].depth) || beat.requiresFacts.some(id => !known.has(id))) {
        return reject('CAMPAIGN_CAUSAL_GATE', 'Beat, chapter, depth and knowledge order must agree');
      }
      for (const id of beat.grantsFacts) {
        const fact = authoringCatalog.facts.find(f => f.id === id)!;
        if (fact.requires.some(f => !known.has(f))) return reject('CAMPAIGN_CAUSAL_GATE', 'Missing fact prerequisite');
      }
      const visible = [...known, ...beat.grantsFacts];
      for (const part of [scene.title, scene.text]) {
        if (typeof part !== 'string' || !part.trim() || part.length > 2000 || /[{}]/u.test(part)) {
          return reject('CAMPAIGN_TEXT', 'The campaign uses bounded text and no unbound story variables');
        }
        authoringText(part, visible, '$.campaign.scenes.' + scene.beatId);
        if (chapter.id !== 'EX' && /天界|監視者|魔王の真意/u.test(part)) return reject('CAMPAIGN_EARLY_REVELATION', 'EX revelation is protected');
      }
      beat.grantsFacts.forEach(id => known.add(id));
      return { beatId: scene.beatId, depth: scene.depth, chapterId: chapter.id, regionId: chapter.regionId, regionLabel: chapter.regionLabel,
        requiredOwner: beat.requiredOwner, requiresFacts: [...beat.requiresFacts], grantsFacts: [...beat.grantsFacts],
        irreversible: beat.irreversible, title: scene.title, text: scene.text };
    });
    const budget = authoringCatalog.chapters.map((chapter, index) => {
      const weight = input.chapterBudgetWeights[index];
      return { chapterId: chapter.id, minDepth: chapter.minDepth, maxDepth: chapter.maxDepth, minHours: 3 * weight, maxHours: 4 * weight };
    });
    const body = { kind: 'NECROMANCE_CAMPAIGN_COMPILED', usage: 'NARRATIVE_DEFINITION_NOT_SAVE', version: input.version,
      source: structuredClone(input), sourceDigest: sha256(canonicalJson(input)), openingDigest: NecromanceStoryPackage.registered().digest,
      canonDigest: canon.digest, scenes, budget, semanticScope: 'REGISTERED_TEXT_AND_STATIC_CAUSALITY' };
    return { ...body, digest: sha256(canonicalJson(body)) };
  }

  static bake(value: unknown) {
    if (!value || typeof value !== 'object' || !('source' in value)) return reject('CAMPAIGN_ARTIFACT', 'Expected a compiled campaign');
    const compiled = this.compile(value.source);
    const registeredSource = this.source(compiled.version === awakeningIntent.version ? NECROMANCE_CAMPAIGN_AWAKENING_VERSION :
      compiled.version === commanderIntent.version ? NECROMANCE_CAMPAIGN_COMMANDER_VERSION : undefined);
    if (canonicalJson(value) !== canonicalJson(compiled) || canonicalJson(compiled.source) !== canonicalJson(registeredSource)) {
      return reject('CAMPAIGN_ARTIFACT', 'Only the exact reviewed campaign can be baked');
    }
    const body = { ...compiled, kind: 'NECROMANCE_CAMPAIGN_PACKAGE', compiledDigest: compiled.digest };
    return { ...body, digest: sha256(canonicalJson(body)) };
  }

  static registered(rulesetVersion?: string) {
    const version = rulesetVersion && hasNecromanceStoryAwakening(rulesetVersion) ? awakeningIntent.version :
      rulesetVersion && hasNecromanceCommanderStage(rulesetVersion) ? commanderIntent.version : intent.version;
    if (!registered.has(version)) registered.set(version, this.bake(this.compile(this.source(rulesetVersion))));
    return structuredClone(registered.get(version)!);
  }
}
const registered = new Map<string, ReturnType<typeof NecromanceCampaignPackage.bake>>();
