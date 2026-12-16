import { regionEditionBaseVersion } from '../execution/regions/editions.js';
import { hasNecromanceBossBreakCampaign, hasNecromanceRtrQuestsFullCampaign, hasNecromanceRtrQuestsCampaign, hasNecromanceRustedTriumphalRoadAreas0204Campaign, hasNecromanceRustedTriumphalRoadArea01TuningCampaign, hasNecromanceRustedTriumphalRoadStage1Campaign, hasNecromanceBattleRedesignStage2Campaign, hasNecromanceBattleRedesignStage1Campaign, hasNecromanceEquipmentStage2Campaign, hasNecromanceEquipmentStage1Campaign, hasNecromanceRegionGCampaign, hasNecromanceRegionEfCampaign, hasNecromanceGuardianGateCampaign, hasNecromanceBalancedCampaign, hasNecromanceCampaignGrowth, isNecromanceCampaignVersion, hasNecromanceCampaignCycle, hasNecromanceGuardhouseCampaign, hasNecromanceBellTowerCampaign, hasNecromanceMonsterVarietyCampaign, NECROMANCE_WORLD_FACTIONS_VERSION, hasNecromanceWorldFactions } from '../story/NecromanceCampaignPackage.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { SyllableNameGenerator } from '../naming/SyllableNameGenerator.js';

export { NECROMANCE_WORLD_FACTIONS_VERSION, hasNecromanceWorldFactions } from '../story/NecromanceCampaignPackage.js';

export const NECROMANCE_WORLD_VERSION = 'NB-WORLD-1.0.0';
export const NECROMANCE_SUPPLY_CONTACT_VERSION = 'NB-SUPPLY-CONTACT-1.0.0';
export const NECROMANCE_OPENING_CYCLE_VERSION = 'NB-SUPPLY-CONTACT-1.1.0';
export const NECROMANCE_OPENING_BOARD_VERSION = 'NB-SUPPLY-CONTACT-1.2.0';
export const NECROMANCE_OPENING_FLOW_VERSION = 'NB-SUPPLY-CONTACT-1.3.0';
export const NECROMANCE_OPENING_REQUEST_VERSION = 'NB-SUPPLY-CONTACT-1.4.0';
export const NECROMANCE_OPENING_RESCUE_VERSION = 'NB-SUPPLY-CONTACT-1.5.0';
export const NECROMANCE_OPENING_HUNT_VERSION = 'NB-SUPPLY-CONTACT-1.6.0';
export const NECROMANCE_OPENING_DISCOVERY_VERSION = 'NB-SUPPLY-CONTACT-1.7.0';
export const NECROMANCE_OPENING_SLUICE_VERSION = 'NB-SUPPLY-CONTACT-1.8.0';
export const NECROMANCE_OPENING_AREA_BOARD_VERSION = 'NB-SUPPLY-CONTACT-1.9.0';
export const NECROMANCE_OPENING_GUARDHOUSE_VERSION = 'NB-SUPPLY-CONTACT-1.10.0';
export const NECROMANCE_OPENING_BELL_TOWER_VERSION = 'NB-SUPPLY-CONTACT-1.11.0';
export const NECROMANCE_OPENING_MONSTER_VARIETY_VERSION = 'NB-SUPPLY-CONTACT-1.12.0';
export const NECROMANCE_OPENING_GROWTH_VERSION = 'NB-SUPPLY-CONTACT-1.13.0';
export const NECROMANCE_OPENING_BALANCED_VERSION = 'NB-SUPPLY-CONTACT-1.14.0';
export const NECROMANCE_OPENING_GUARDIAN_GATE_VERSION = 'NB-SUPPLY-CONTACT-1.15.0';
export const NECROMANCE_OPENING_REGION_EF_VERSION = 'NB-SUPPLY-CONTACT-1.16.0';
export const NECROMANCE_OPENING_REGION_G_VERSION = 'NB-SUPPLY-CONTACT-1.17.0';
export const NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION = 'NB-SUPPLY-CONTACT-1.18.0';
export const NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION = 'NB-SUPPLY-CONTACT-1.19.0';
export const NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION = 'NB-SUPPLY-CONTACT-1.20.0';
export const NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION = 'NB-SUPPLY-CONTACT-1.21.0';
export const NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION = 'NB-SUPPLY-CONTACT-1.22.0';
export const NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION = 'NB-SUPPLY-CONTACT-1.23.0';
export const NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION = 'NB-SUPPLY-CONTACT-1.24.0';
export const NECROMANCE_OPENING_RTR_QUESTS_VERSION = 'NB-SUPPLY-CONTACT-1.25.0';
export const NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION = 'NB-SUPPLY-CONTACT-1.26.0';
export const NECROMANCE_OPENING_BOSS_BREAK_VERSION = 'NB-SUPPLY-CONTACT-1.27.0';
export const hasNecromanceBossBreak = (version: string) =>
  regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION || hasNecromanceBossBreakCampaign(version);
export const hasNecromanceRtrQuestsFull = (version: string) =>
  version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || hasNecromanceBossBreak(version) || hasNecromanceRtrQuestsFullCampaign(version);
export const hasNecromanceRtrQuests = (version: string) =>
  version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || hasNecromanceRtrQuestsFull(version) || hasNecromanceRtrQuestsCampaign(version);
export const hasNecromanceRustedTriumphalRoadAreas0204 = (version: string) =>
  version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION || hasNecromanceRustedTriumphalRoadAreas0204Campaign(version);
export const hasNecromanceRustedTriumphalRoadArea01Tuning = (version: string) =>
  version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION || hasNecromanceRustedTriumphalRoadArea01TuningCampaign(version);
export const hasNecromanceRustedTriumphalRoadStage1 = (version: string) =>
  version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION || hasNecromanceRustedTriumphalRoadStage1Campaign(version);
export const hasNecromanceBattleRedesignStage2 = (version: string) =>
  version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION || hasNecromanceBattleRedesignStage2Campaign(version);
export const isNecromanceBalancedOpeningVersion = (version: string) =>
  version === NECROMANCE_OPENING_BALANCED_VERSION || version === NECROMANCE_OPENING_GUARDIAN_GATE_VERSION || version === NECROMANCE_OPENING_REGION_EF_VERSION || version === NECROMANCE_OPENING_REGION_G_VERSION || version === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION || version === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION || version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION || version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION;
export const hasNecromanceBattleRedesignStage1 = (version: string) =>
  version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION || version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION || hasNecromanceBattleRedesignStage1Campaign(version);
export const hasNecromanceEquipmentStage2 = (version: string) =>
  version === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION || version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION || version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION || version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_VERSION || version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION || regionEditionBaseVersion(version) === NECROMANCE_OPENING_BOSS_BREAK_VERSION || hasNecromanceEquipmentStage2Campaign(version);
export const hasNecromanceEquipmentStage1 = (version: string) =>
  version === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION || hasNecromanceEquipmentStage2(version) || hasNecromanceEquipmentStage1Campaign(version);
export const hasNecromanceRegionG = (version: string) =>
  version === NECROMANCE_OPENING_REGION_G_VERSION || version === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION || hasNecromanceEquipmentStage2(version) || hasNecromanceRegionGCampaign(version);
export const hasNecromanceRegionEf = (version: string) =>
  version === NECROMANCE_OPENING_REGION_EF_VERSION || version === NECROMANCE_OPENING_REGION_G_VERSION || version === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION || hasNecromanceEquipmentStage2(version) || hasNecromanceRegionEfCampaign(version);
export const hasNecromanceGuardianGate = (version: string) =>
  version === NECROMANCE_OPENING_GUARDIAN_GATE_VERSION || version === NECROMANCE_OPENING_REGION_EF_VERSION || version === NECROMANCE_OPENING_REGION_G_VERSION || version === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION || hasNecromanceEquipmentStage2(version) || hasNecromanceGuardianGateCampaign(version);
export const hasNecromanceOpeningBalance = (version: string) =>
  isNecromanceBalancedOpeningVersion(version) || hasNecromanceBalancedCampaign(version);
export const hasNecromanceOpeningGrowth = (version: string) =>
  isNecromanceBalancedOpeningVersion(version) || version === NECROMANCE_OPENING_GROWTH_VERSION || hasNecromanceCampaignGrowth(version);
export const hasNecromanceMonsterVarietyVersion = (version: string) =>
  version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || isNecromanceBalancedOpeningVersion(version) || version === NECROMANCE_OPENING_GROWTH_VERSION || hasNecromanceMonsterVarietyCampaign(version);
export const hasNecromanceBellTowerVersion = (version: string) =>
  version === NECROMANCE_OPENING_BELL_TOWER_VERSION || version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || isNecromanceBalancedOpeningVersion(version) || version === NECROMANCE_OPENING_GROWTH_VERSION || hasNecromanceBellTowerCampaign(version);
export const hasNecromanceGuardhouseVersion = (version: string) =>
  version === NECROMANCE_OPENING_GUARDHOUSE_VERSION || version === NECROMANCE_OPENING_BELL_TOWER_VERSION || version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || isNecromanceBalancedOpeningVersion(version) || version === NECROMANCE_OPENING_GROWTH_VERSION || hasNecromanceGuardhouseCampaign(version);
export const isNecromanceOpeningFlowVersion = (version: string) =>
  version === NECROMANCE_OPENING_FLOW_VERSION || version === NECROMANCE_OPENING_REQUEST_VERSION ||
  version === NECROMANCE_OPENING_RESCUE_VERSION || version === NECROMANCE_OPENING_HUNT_VERSION ||
  version === NECROMANCE_OPENING_DISCOVERY_VERSION || version === NECROMANCE_OPENING_SLUICE_VERSION ||
  version === NECROMANCE_OPENING_AREA_BOARD_VERSION || version === NECROMANCE_OPENING_GUARDHOUSE_VERSION ||
  version === NECROMANCE_OPENING_BELL_TOWER_VERSION || version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || version === NECROMANCE_OPENING_GROWTH_VERSION || isNecromanceBalancedOpeningVersion(version);
export const isNecromanceOpeningBoardVersion = (version: string) =>
  version === NECROMANCE_OPENING_BOARD_VERSION || isNecromanceOpeningFlowVersion(version);
export const isNecromanceSupplyContactVersion = (version: string) =>
  version === NECROMANCE_SUPPLY_CONTACT_VERSION || version === NECROMANCE_OPENING_CYCLE_VERSION || isNecromanceOpeningBoardVersion(version);
export const isNecromanceWorldVersion = (version: string) =>
  version === NECROMANCE_WORLD_VERSION || isNecromanceSupplyContactVersion(version) || isNecromanceCampaignVersion(version);
export const hasNecromanceCycleRewards = (version: string) =>
  version === NECROMANCE_OPENING_CYCLE_VERSION || isNecromanceOpeningBoardVersion(version) || hasNecromanceCampaignCycle(version);

export const necromanceSupplyContactRules = { purchaseTicks: 1, treatmentTicks: 2 } as const;

export const necromanceFactionRules = {
  version: 'NB-WORLD-FACTIONS-1.0.0',
  survey: {
    jobId: 'NBJ_REGIONAL_SURVEY',
    factionRole: '深層調査・記録隊',
    surveyDepths: [9, 20, 33, 42, 50, 60, 72] as readonly number[],
    durations: { prepare: 4, travel: 6, survey: 4, return: 6, rest: 8 },
    remnantsPerSurvey: 2,
  },
  challenger: {
    jobId: 'NBJ_MARTIAL_TRIAL',
    factionRole: '武力試験・将位挑戦者',
    meritDepths: [25, 34] as readonly number[],
    trialDepth: 51,
    durations: { prepare: 5, merit: 8, trialTravel: 6, trialBattle: 6, cooldown: 12 },
    playerTrialTicks: 4,
    minQualificationDepth: 25,
    certificationCol: 240,
    certificationRemnants: 4,
  },
} as const;

const contract = {
  movementTicks: 3, investigationTicks: 2, handlingTicks: 1, preparationTicks: 2,
  optionalTravelTicks: 2, optionalExpiresAt: 96, maxWaitTicks: 24,
  phases: ['EXPIRY', 'SETTLEMENT', 'CLAIM', 'DECISION'],
} as const;

export class NecromanceWorldRules {
  static snapshot() { return structuredClone(contract); }
  static factionsSnapshot() { return structuredClone(necromanceFactionRules); }

  static chooseClaim(seed: number, instanceId: string, tick: number, candidates: readonly string[]) {
    const ordered = [...new Set(candidates)].sort();
    if (!ordered.length) throw new Error('EMPTY_WORLD_CLAIM');
    const domain = canonicalJson([NECROMANCE_WORLD_VERSION, seed, instanceId, tick, 0, 1, ordered]);
    return { candidates: ordered, winnerId: new SeededPRNG(Number.parseInt(sha256(domain).slice(0, 8), 16)).pick(ordered) };
  }

  static generateChallenger(seed: number, worldId: string): { name: string; firstAttemptWins: boolean } {
    const domain = canonicalJson(['CHALLENGER', seed, worldId]);
    const prngSeed = Number.parseInt(sha256(domain).slice(0, 8), 16);
    const prng = new SeededPRNG(prngSeed);
    const name = SyllableNameGenerator.generateCharacterName(prng, 'DPS');
    const firstAttemptWins = prng.nextFloat() >= 0.5;
    return { name, firstAttemptWins };
  }

  static computeUnverifiedDepths(verifiedDepths: readonly number[]): { verifiedDepths: number[]; unverifiedDepths: number[] } {
    const set = new Set(verifiedDepths.filter(d => Number.isSafeInteger(d) && d >= 1 && d <= 100));
    const verified = Array.from(set).sort((a, b) => a - b);
    const unverified: number[] = [];
    for (let d = 1; d <= 100; d++) {
      if (!set.has(d)) unverified.push(d);
    }
    return { verifiedDepths: verified, unverifiedDepths: unverified };
  }
}
