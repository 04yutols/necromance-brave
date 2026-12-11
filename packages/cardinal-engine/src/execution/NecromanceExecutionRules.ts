import { necromanceSkillRefreshRules, necromanceUndeadTacticsRules } from './NecromanceCombatRules.js';
import { NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION } from '../story/NecromanceCampaignPackage.js';
import { hasNecromanceRustedTriumphalRoadStage1, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, hasNecromanceBattleRedesignStage2, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, hasNecromanceBattleRedesignStage1, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, hasNecromanceEquipmentStage2, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, hasNecromanceEquipmentStage1, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, hasNecromanceRegionG, NECROMANCE_OPENING_REGION_G_VERSION, hasNecromanceRegionEf, NECROMANCE_OPENING_REGION_EF_VERSION, hasNecromanceGuardianGate, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, hasNecromanceOpeningBalance, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, hasNecromanceOpeningGrowth } from '../world/NecromanceWorldRules.js';
import { openingBalanceRustedTriumphalRoadStage1Definition, openingBalanceBattleRedesignStage2Definition, openingBalanceBattleRedesignStage1Definition, openingBalanceEquipmentStage2Definition, openingBalanceEquipmentStage1Definition, openingBalanceRegionGDefinition, openingGrowthRegionGDefinition, openingBalanceRegionEfDefinition, openingBalanceGuardianGateDefinition, openingBalanceDefinition, openingGrowthDefinition, openingGrowthRegionEfDefinition } from './NecromanceOpeningGrowthRules.js';
import { getRegisteredDefinitionRegionsSnapshot } from './regions/index.js';
import { NecromanceEnemyCatalog, NECROMANCE_REGION_COMPLETION_VERSION, availableEnemyOnlyIdsForVersion, resolveNecromanceEnemyTarget } from './NecromanceEnemyCatalog.js';
import type { NecromanceEnemyTargetRef } from './NecromanceEnemyCatalog.js';
import { NECROMANCE_CAMPAIGN_VERSION, NECROMANCE_CAMPAIGN_CITY_VERSION, NECROMANCE_CAMPAIGN_FORT_VERSION, NECROMANCE_CAMPAIGN_TEMPLE_VERSION, NECROMANCE_CAMPAIGN_BASIN_VERSION, NECROMANCE_CAMPAIGN_GATEWAY_VERSION, NECROMANCE_CAMPAIGN_FOREST_VERSION, NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION, NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION, NECROMANCE_CAMPAIGN_FINALE_VERSION, NECROMANCE_CAMPAIGN_COMMANDER_VERSION, NECROMANCE_CAMPAIGN_AWAKENING_VERSION, NECROMANCE_EQUIPMENT_AWAKENING_VERSION, NECROMANCE_FACTIONS_AWAKENING_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION, NECROMANCE_EQUIPMENT_CYCLE_VERSION, NECROMANCE_FACTIONS_CYCLE_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_FACTIONS_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION, campaignAwakeningRules, hasNecromanceStoryAwakening, NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_WORLD_FACTIONS_VERSION, hasNecromanceCommanderStage, hasNecromanceEquipmentSystem, hasNecromanceWorldFactions, campaignCommanderRules, campaignFinaleRules, campaignThroneApproachRules, campaignCastleGateRules, campaignForestRules, campaignBasinRules, campaignGatewayRules, necromanceCampaignTravel, supportsNecromanceCampaignStage, campaignCityRules, campaignFortRules, campaignTempleRules, NECROMANCE_CAMPAIGN_ROUTE_VERSION, isNecromanceCampaignVersion, campaignEntryRules, campaignRouteRules, NecromanceCampaignPackage } from '../story/NecromanceCampaignPackage.js';
import { NecromanceEquipmentRules, necromanceGuardMembraneRefreshRules } from './NecromanceEquipmentRules.js';
import { NECROMANCE_REGIONAL_VERSION, NecromanceRegionalRules } from './NecromanceRegionalRules.js';
import { CardinalFloorScaler as Scaler } from '../scaling/CardinalFloorScaler.js';
import { CardinalProgressionRules as Progression } from '../scaling/CardinalProgressionRules.js';
import { NecromanceRules as Foundation, necromanceFail } from '../necromance/NecromanceRules.js';
import { necromanceAuditProfiles, necromanceAuditedCombatTuning } from './NecromanceAuditRules.js';
import { necromanceFormTuning } from './NecromanceFormRules.js';
import { necromanceBattleRedesignStage1Rules, necromanceCombatTuning } from './NecromanceCombatRules.js';
import { NECROMANCE_OPENING_VERSION, NecromanceOpeningRules } from './NecromanceOpeningRules.js';
import { necromanceOpeningBoardRules, necromanceOpeningFlowRules, necromanceOpeningRequestRules, necromanceCanalRescueCombatRules, necromanceBarracksHuntRules, necromanceDistrictDiscoveryRules, necromanceOldSluiceAreaRulesV2, necromanceOldTownGuardhouseAreaRules, necromanceBellTowerRuinsAreaRules, necromanceCollapsedBarracksAreaRules, necromanceInnerOssuaryAreaRules, necromanceExecutionHallAreaRules, legacyOldSluiceAreaRules, legacyOldSluiceAreaRulesV2, legacyOldTownGuardhouseAreaRules, legacyBellTowerRuinsAreaRules } from './NecromanceOpeningBoardRules.js';
import { NECROMANCE_STANDARD_AREA_BOARD_STANDARDS } from './NecromanceAreaBoardRules.js';
import { NECROMANCE_NARRATIVE_VERSION } from '../story/NecromanceStoryContract.js';
import { NecromanceStoryPackage } from '../story/NecromanceStoryPackage.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import foundationProvenance from '../generated/necromance/provenance.json' with { type: 'json' };

import { NECROMANCE_WORLD_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION, NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_FLOW_VERSION, NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, hasNecromanceMonsterVarietyVersion, hasNecromanceBellTowerVersion, hasNecromanceGuardhouseVersion, isNecromanceOpeningBoardVersion, isNecromanceOpeningFlowVersion, isNecromanceSupplyContactVersion, hasNecromanceCycleRewards, isNecromanceWorldVersion, necromanceSupplyContactRules, NecromanceWorldRules } from '../world/NecromanceWorldRules.js';
import { NecromanceSupplyRules } from '../world/NecromanceSupplyRules.js';

export const NECROMANCE_EXECUTION_VERSION = 'NB-AUDIT-1.0.0';
export const NECROMANCE_LATEST_EXECUTION_VERSION = NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION;
// The existing default remains the version of the published NB2 combat audit.
const publishedExecutionRegistry = { 'NB-ACQUISITION-1.0.0': ['LIFECYCLE', 'BASIC_ENCOUNTER'], 'NB-CTB-1.0.0': ['LIFECYCLE', 'TACTICAL_CTB'], 'NB-FORM-1.0.0': ['LIFECYCLE', 'TACTICAL_CTB', 'FORM_RUNTIME_AUDIT_LEARNING_ONLY'], 'NB-AUDIT-1.0.0': ['LIFECYCLE', 'TACTICAL_CTB', 'FORM_RUNTIME_AUDIT_LEARNING_ONLY', 'CONTROLLED_AUDIT_PROFILES'], 'NB-OPENING-1.0.0': ['LIFECYCLE', 'TACTICAL_CTB', 'UNLEARNED_FORM_RUNTIME', 'OPENING_ROUTE_RESULTS_KNOWLEDGE'], 'NB-NARRATIVE-1.0.0': ['LIFECYCLE', 'TACTICAL_CTB', 'UNLEARNED_FORM_RUNTIME', 'OPENING_ROUTE_RESULTS_KNOWLEDGE', 'REGISTERED_STORY_PACKAGE_AND_PRESENTATION'], [NECROMANCE_WORLD_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'UNLEARNED_FORM_RUNTIME', 'OPENING_ROUTE_RESULTS_KNOWLEDGE', 'REGISTERED_STORY_PACKAGE_AND_PRESENTATION', 'SHARED_OPENING_WORLD'], [NECROMANCE_SUPPLY_CONTACT_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'UNLEARNED_FORM_RUNTIME', 'OPENING_ROUTE_RESULTS_KNOWLEDGE', 'REGISTERED_STORY_PACKAGE_AND_PRESENTATION', 'SHARED_OPENING_WORLD', 'OPENING_SUPPLY_CONTACT'], [NECROMANCE_REGIONAL_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'REGIONAL_EXPEDITION_AUDIT_ONLY'], [NECROMANCE_CAMPAIGN_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY'], [NECROMANCE_CAMPAIGN_ROUTE_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS'], [NECROMANCE_CAMPAIGN_CITY_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE'], [NECROMANCE_CAMPAIGN_FORT_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT'], [NECROMANCE_CAMPAIGN_TEMPLE_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE'], [NECROMANCE_CAMPAIGN_BASIN_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN'], [NECROMANCE_CAMPAIGN_GATEWAY_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY'], [NECROMANCE_CAMPAIGN_FOREST_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY', 'CAMPAIGN_FOREST'], [NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY', 'CAMPAIGN_FOREST', 'CAMPAIGN_CASTLE_GATE'], [NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY', 'CAMPAIGN_FOREST', 'CAMPAIGN_CASTLE_GATE', 'CAMPAIGN_THRONE_APPROACH'], [NECROMANCE_CAMPAIGN_FINALE_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY', 'CAMPAIGN_FOREST', 'CAMPAIGN_CASTLE_GATE', 'CAMPAIGN_THRONE_APPROACH', 'CAMPAIGN_FINALE'], [NECROMANCE_CAMPAIGN_COMMANDER_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY', 'CAMPAIGN_FOREST', 'CAMPAIGN_CASTLE_GATE', 'CAMPAIGN_THRONE_APPROACH', 'CAMPAIGN_FINALE', 'CAMPAIGN_COMMANDER_DUEL'], [NECROMANCE_EQUIPMENT_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY', 'CAMPAIGN_FOREST', 'CAMPAIGN_CASTLE_GATE', 'CAMPAIGN_THRONE_APPROACH', 'CAMPAIGN_FINALE', 'CAMPAIGN_COMMANDER_DUEL', 'EQUIPMENT_5SLOT_18STATS'], [NECROMANCE_WORLD_FACTIONS_VERSION]: ['LIFECYCLE', 'TACTICAL_CTB', 'SHARED_OPENING_WORLD', 'CAMPAIGN_CH02_ENTRY', 'CAMPAIGN_TRAVEL_STOPS', 'CAMPAIGN_CITY_AND_RIDGE', 'CAMPAIGN_FORT', 'CAMPAIGN_TEMPLE', 'CAMPAIGN_BASIN', 'CAMPAIGN_GATEWAY', 'CAMPAIGN_FOREST', 'CAMPAIGN_CASTLE_GATE', 'CAMPAIGN_THRONE_APPROACH', 'CAMPAIGN_FINALE', 'CAMPAIGN_COMMANDER_DUEL', 'EQUIPMENT_5SLOT_18STATS', 'MULTI_FACTION_WORLD_AND_LARGE_SAVE'] } as const;
const awakeningExecutionRegistry = {
  ...publishedExecutionRegistry,
  [NECROMANCE_CAMPAIGN_AWAKENING_VERSION]: [...publishedExecutionRegistry[NECROMANCE_CAMPAIGN_COMMANDER_VERSION], 'STORY_FORM_LEARNING'],
  [NECROMANCE_EQUIPMENT_AWAKENING_VERSION]: [...publishedExecutionRegistry[NECROMANCE_EQUIPMENT_VERSION], 'STORY_FORM_LEARNING'],
  [NECROMANCE_FACTIONS_AWAKENING_VERSION]: [...publishedExecutionRegistry[NECROMANCE_WORLD_FACTIONS_VERSION], 'STORY_FORM_LEARNING'],
} as const;
const cycleCapabilities = ['PROBABILISTIC_BODY_BINDING', 'AUTOMATIC_BASE_RECOVERY'] as const;
const guardhouseCapabilities = ['OPENING_OLD_SLUICE_AREA', 'OPENING_AREA_BOARD_V2', 'OPENING_OLD_TOWN_GUARDHOUSE_AREA'] as const;
const bellTowerCapabilities = [...guardhouseCapabilities, 'OPENING_BELL_TOWER_RUINS_AREA'] as const;
const monsterVarietyCapabilities = [...bellTowerCapabilities, 'MONSTER_VARIETY_PHASE1'] as const;
const openingRequestCapabilities = [...publishedExecutionRegistry[NECROMANCE_SUPPLY_CONTACT_VERSION], ...cycleCapabilities,
  'OPENING_DISTRICT_BOARD', 'OPENING_DISTRICT_FLOW', 'OPENING_DISTRICT_REQUESTS'] as const;
const openingRescueCapabilities = [...openingRequestCapabilities, 'OPENING_CANAL_RESCUE_TUNING'] as const;
const openingHuntCapabilities = [...openingRescueCapabilities, 'OPENING_BARRACKS_HUNT'] as const;
const openingDiscoveryCapabilities = [...openingHuntCapabilities, 'OPENING_DISTRICT_DISCOVERY'] as const;
export const NECROMANCE_EXECUTION_REGISTRY = {
  ...awakeningExecutionRegistry,
  [NECROMANCE_OPENING_CYCLE_VERSION]: [...publishedExecutionRegistry[NECROMANCE_SUPPLY_CONTACT_VERSION], ...cycleCapabilities],
  [NECROMANCE_OPENING_BOARD_VERSION]: [...publishedExecutionRegistry[NECROMANCE_SUPPLY_CONTACT_VERSION], ...cycleCapabilities, 'OPENING_DISTRICT_BOARD'],
  [NECROMANCE_OPENING_FLOW_VERSION]: [...publishedExecutionRegistry[NECROMANCE_SUPPLY_CONTACT_VERSION], ...cycleCapabilities, 'OPENING_DISTRICT_BOARD', 'OPENING_DISTRICT_FLOW'],
  [NECROMANCE_OPENING_REQUEST_VERSION]: openingRequestCapabilities,
  [NECROMANCE_OPENING_RESCUE_VERSION]: openingRescueCapabilities,
  [NECROMANCE_OPENING_HUNT_VERSION]: openingHuntCapabilities,
  [NECROMANCE_OPENING_DISCOVERY_VERSION]: openingDiscoveryCapabilities,
  [NECROMANCE_OPENING_SLUICE_VERSION]: [...openingDiscoveryCapabilities, 'OPENING_OLD_SLUICE_AREA'],
  [NECROMANCE_OPENING_AREA_BOARD_VERSION]: [...openingDiscoveryCapabilities, 'OPENING_OLD_SLUICE_AREA', 'OPENING_AREA_BOARD_V2'],
  [NECROMANCE_OPENING_GUARDHOUSE_VERSION]: [...openingDiscoveryCapabilities, ...guardhouseCapabilities],
  [NECROMANCE_OPENING_BELL_TOWER_VERSION]: [...openingDiscoveryCapabilities, ...bellTowerCapabilities],
  [NECROMANCE_OPENING_MONSTER_VARIETY_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities],
  [NECROMANCE_OPENING_GROWTH_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities],
  [NECROMANCE_OPENING_BALANCED_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE'],
  [NECROMANCE_OPENING_GUARDIAN_GATE_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE'],
  [NECROMANCE_OPENING_REGION_EF_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA'],
  [NECROMANCE_OPENING_REGION_G_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD'],
  [NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1'],
  [NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2'],
  [NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1'],
  [NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1', 'UNDEAD_TACTICS_LIST', 'SKILL_REFRESH', 'GUARD_MEMBRANE_REFRESH'],
  [NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION]: [...openingDiscoveryCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1', 'UNDEAD_TACTICS_LIST', 'SKILL_REFRESH', 'GUARD_MEMBRANE_REFRESH', 'RUSTED_TRIUMPHAL_ROAD_REGION', 'UNDEAD_DEPLOYMENT_SLOT_2'],
  [NECROMANCE_CAMPAIGN_CYCLE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities],
  [NECROMANCE_EQUIPMENT_CYCLE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities],
  [NECROMANCE_FACTIONS_CYCLE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_FACTIONS_AWAKENING_VERSION], ...cycleCapabilities],
  [NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...guardhouseCapabilities],
  [NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...guardhouseCapabilities],
  [NECROMANCE_FACTIONS_GUARDHOUSE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_FACTIONS_AWAKENING_VERSION], ...cycleCapabilities, ...guardhouseCapabilities],
  [NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...bellTowerCapabilities],
  [NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...bellTowerCapabilities],
  [NECROMANCE_FACTIONS_BELL_TOWER_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_FACTIONS_AWAKENING_VERSION], ...cycleCapabilities, ...bellTowerCapabilities],
  [NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities],
  [NECROMANCE_CAMPAIGN_GROWTH_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities],
  [NECROMANCE_CAMPAIGN_BALANCED_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE'],
  [NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE'],
  [NECROMANCE_CAMPAIGN_REGION_EF_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA'],
  [NECROMANCE_CAMPAIGN_REGION_G_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD'],
  [NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1'],
  [NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2'],
  [NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1'],
  [NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1', 'UNDEAD_TACTICS_LIST', 'SKILL_REFRESH', 'GUARD_MEMBRANE_REFRESH'],
  [NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_CAMPAIGN_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1', 'UNDEAD_TACTICS_LIST', 'SKILL_REFRESH', 'GUARD_MEMBRANE_REFRESH', 'RUSTED_TRIUMPHAL_ROAD_REGION', 'UNDEAD_DEPLOYMENT_SLOT_2'],
  [NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities],
  [NECROMANCE_EQUIPMENT_GROWTH_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities],
  [NECROMANCE_EQUIPMENT_BALANCED_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE'],
  [NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE'],
  [NECROMANCE_EQUIPMENT_REGION_EF_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA'],
  [NECROMANCE_EQUIPMENT_REGION_G_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD'],
  [NECROMANCE_EQUIPMENT_STAGE1_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1'],
  [NECROMANCE_EQUIPMENT_STAGE2_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2'],
  [NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1'],
  [NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1', 'UNDEAD_TACTICS_LIST', 'SKILL_REFRESH', 'GUARD_MEMBRANE_REFRESH'],
  [NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_EQUIPMENT_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities, 'OPENING_BALANCE', 'OPENING_COLLAPSED_BARRACKS_AREA', 'OPENING_INNER_OSSUARY_AREA', 'OPENING_EXECUTION_HALL_AREA', 'ENEMY_ONLY_CATALOG_V1', 'ENEMY_GUARD_ACTION', 'REGION_COMPLETION_RECORD', 'EQUIPMENT_OVERHAUL_STAGE1', 'EQUIPMENT_OVERHAUL_STAGE2', 'BATTLE_REDESIGN_STAGE1', 'UNDEAD_TACTICS_LIST', 'SKILL_REFRESH', 'GUARD_MEMBRANE_REFRESH', 'RUSTED_TRIUMPHAL_ROAD_REGION', 'UNDEAD_DEPLOYMENT_SLOT_2'],
  [NECROMANCE_FACTIONS_MONSTER_VARIETY_VERSION]: [...awakeningExecutionRegistry[NECROMANCE_FACTIONS_AWAKENING_VERSION], ...cycleCapabilities, ...monsterVarietyCapabilities],
} as const;

export const necromanceCycleRules = {
  bindingChanceBps: 8000,
  rollDomain: 'BODY_BINDING_1',
  recovery: 'BASE_ON_ARRIVAL',
} as const;
export const executionTuning = {
  waitNumerator: 20, minimumWait: 1, enemyWait: 24, defenseDivisor: 2,
  damageMinBps: 9500, damageMaxBps: 10500, basicSpRecovery: 6,
  materialPerBody: 1, catchUpLevelsPerDepth: 2, safeRecovery: 'EXPLICIT_ONLY',
} as const;
const LEGACY_FOUNDATION_V1_DIGEST = 'dd14071a868dfd363c64720367d571924bb4f9b229853fb2a7b84d8d232ec1dc';
const LEGACY_FOUNDATION_V1_SPECIES_IDS = new Set(['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP']);
const MONSTER_VARIETY_PHASE1_ABILITY_IDS = new Set(['NRA_ADHERE', 'NRA_BONE_STRIKE', 'NRA_AEGIS']);
const hasMonsterVarietyPhase1 = (version: string) =>
  hasNecromanceMonsterVarietyVersion(version);
const foundationSnapshotForVersion = (version: string) => {
  const full = Foundation.snapshot();
  if (hasMonsterVarietyPhase1(version)) return full;
  return {
    ...full,
    species: full.species.filter(s => LEGACY_FOUNDATION_V1_SPECIES_IDS.has(s.id)),
    abilities: full.abilities.filter(a => !MONSTER_VARIETY_PHASE1_ABILITY_IDS.has(a.id)),
  };
};

export class NecromanceExecutionRules {
  static binding(version = NECROMANCE_EXECUTION_VERSION): {
    family: string; rulesetVersion: string; foundationVersion: string; foundationDigest: string;
    scalingVersion: string; abilityVersion: string; eventVersion: string; rulesDigest: string;
  } {
    if (!Object.hasOwn(NECROMANCE_EXECUTION_REGISTRY, version)) necromanceFail('UNSUPPORTED_EXECUTION_RULESET', 'rulesetVersion', 'AUTH-02', 'Unknown execution version');
    return { family: 'NECROMANCE', rulesetVersion: version, foundationVersion: Foundation.version,
      foundationDigest: hasMonsterVarietyPhase1(version) ? foundationProvenance.digest : LEGACY_FOUNDATION_V1_DIGEST, scalingVersion: Scaler.version,
      abilityVersion: 'NRA-FOUNDATION-1.0.0', eventVersion: hasNecromanceWorldFactions(version) ? version.replace('FACTIONS-', 'FACTIONS-EVENT-') : hasNecromanceEquipmentSystem(version) ? version.replace('EQUIPMENT-', 'EQUIPMENT-EVENT-') : isNecromanceCampaignVersion(version) ? version.replace('ENTRY-', 'ENTRY-EVENT-') : version === NECROMANCE_REGIONAL_VERSION ? 'NB-REGIONAL-AUDIT-EVENT-1.0.0' : isNecromanceSupplyContactVersion(version) ? version.replace('CONTACT-', 'CONTACT-EVENT-') : version === NECROMANCE_WORLD_VERSION ? 'NB-WORLD-EVENT-1.0.0' : version === NECROMANCE_NARRATIVE_VERSION ? 'NB-NARRATIVE-EVENT-1.0.0' : version === NECROMANCE_OPENING_VERSION ? 'NB-OPENING-EVENT-1.0.0' : 'NB-HEADLESS-EVENT-1.0.0',
      rulesDigest: sha256(canonicalJson({ version, executionTuning, foundation: foundationSnapshotForVersion(version),
        ...(hasNecromanceOpeningBalance(version) ? { openingBalance: hasNecromanceRustedTriumphalRoadStage1(version) ? openingBalanceRustedTriumphalRoadStage1Definition : hasNecromanceBattleRedesignStage2(version) ? openingBalanceBattleRedesignStage2Definition : hasNecromanceBattleRedesignStage1(version) ? openingBalanceBattleRedesignStage1Definition : hasNecromanceEquipmentStage2(version) ? openingBalanceEquipmentStage2Definition : hasNecromanceEquipmentStage1(version) ? openingBalanceEquipmentStage1Definition : hasNecromanceRegionG(version) ? openingBalanceRegionGDefinition : hasNecromanceRegionEf(version) ? openingBalanceRegionEfDefinition : hasNecromanceGuardianGate(version) ? openingBalanceGuardianGateDefinition : openingBalanceDefinition } : {}),
        ...(hasNecromanceOpeningGrowth(version) ? { openingGrowth: hasNecromanceRegionG(version) ? openingGrowthRegionGDefinition : hasNecromanceRegionEf(version) ? openingGrowthRegionEfDefinition : openingGrowthDefinition } : {}),
        ...(hasNecromanceRustedTriumphalRoadStage1(version) ? { regions: getRegisteredDefinitionRegionsSnapshot() } : {}),
        ...(version === 'NB-ACQUISITION-1.0.0' ? {} : { combatTuning: necromanceCombatTuning }),
        ...(hasNecromanceBattleRedesignStage2(version) ? { undeadTactics: necromanceUndeadTacticsRules, skillRefresh: necromanceSkillRefreshRules, guardMembraneRefresh: necromanceGuardMembraneRefreshRules } : {}),
        ...(hasNecromanceBattleRedesignStage1(version) ? { battleRedesignStage1: necromanceBattleRedesignStage1Rules } : {}),
        ...(['NB-FORM-1.0.0', 'NB-AUDIT-1.0.0', NECROMANCE_OPENING_VERSION, NECROMANCE_NARRATIVE_VERSION].includes(version) || isNecromanceWorldVersion(version) ? { formTuning: necromanceFormTuning } : {}),
        ...(version === 'NB-AUDIT-1.0.0' ? { auditProfiles: necromanceAuditProfiles, auditedCombat: necromanceAuditedCombatTuning } : {}),
        ...([NECROMANCE_OPENING_VERSION, NECROMANCE_NARRATIVE_VERSION].includes(version) || isNecromanceWorldVersion(version) ? { opening: NecromanceOpeningRules.snapshot(), auditedCombat: necromanceAuditedCombatTuning } : {}),
        ...(isNecromanceOpeningBoardVersion(version) ? { openingBoard: necromanceOpeningBoardRules } : {}),
        ...(isNecromanceOpeningFlowVersion(version) ? { openingFlow: necromanceOpeningFlowRules } : {}),
        ...([NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION].includes(version) ? { openingRequests: necromanceOpeningRequestRules } : {}),
        ...([NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION].includes(version) ? { canalRescueCombat: necromanceCanalRescueCombatRules } : {}),
        ...([NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION].includes(version) ? { barracksHunt: necromanceBarracksHuntRules } : {}),
        ...([NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION].includes(version) ? { districtDiscovery: necromanceDistrictDiscoveryRules } : {}),
        ...(version === NECROMANCE_OPENING_SLUICE_VERSION ? { oldSluiceArea: legacyOldSluiceAreaRules } : {}),
        ...(version === NECROMANCE_OPENING_AREA_BOARD_VERSION ? { oldSluiceArea: legacyOldSluiceAreaRulesV2, areaBoardStandards: NECROMANCE_STANDARD_AREA_BOARD_STANDARDS } : {}),
        ...(hasNecromanceGuardhouseVersion(version) ? {
          oldSluiceArea: hasMonsterVarietyPhase1(version) ? necromanceOldSluiceAreaRulesV2 : legacyOldSluiceAreaRulesV2,
          oldTownGuardhouseArea: hasMonsterVarietyPhase1(version) ? necromanceOldTownGuardhouseAreaRules : legacyOldTownGuardhouseAreaRules,
          areaBoardStandards: NECROMANCE_STANDARD_AREA_BOARD_STANDARDS,
        } : {}),
        ...(hasNecromanceBellTowerVersion(version) ? {
          bellTowerRuinsArea: hasMonsterVarietyPhase1(version) ? necromanceBellTowerRuinsAreaRules : legacyBellTowerRuinsAreaRules,
        } : {}),
        ...(hasNecromanceRegionEf(version) ? {
          collapsedBarracksArea: necromanceCollapsedBarracksAreaRules,
          innerOssuaryArea: necromanceInnerOssuaryAreaRules,
        } : {}),
        ...(hasNecromanceRegionG(version) ? {
          executionHallArea: necromanceExecutionHallAreaRules,
          enemyCatalog: NecromanceEnemyCatalog.snapshot(),
          regionCompletionVersion: NECROMANCE_REGION_COMPLETION_VERSION,
        } : {}),
        ...(version === NECROMANCE_NARRATIVE_VERSION || isNecromanceWorldVersion(version) ? { storyPackageDigest: NecromanceStoryPackage.registered().digest } : {}),
        ...(isNecromanceWorldVersion(version) ? { world: NecromanceWorldRules.snapshot(), supply: NecromanceSupplyRules.binding() } : {}),
        ...(version === NECROMANCE_REGIONAL_VERSION ? { regional: NecromanceRegionalRules.snapshot(), auditedCombat: necromanceAuditedCombatTuning } : {}),
        ...(isNecromanceSupplyContactVersion(version) || isNecromanceCampaignVersion(version) ? { supplyContact: necromanceSupplyContactRules } : {}),
        ...(isNecromanceCampaignVersion(version) ? { campaign: campaignEntryRules, campaignDigest: NecromanceCampaignPackage.registered(version).digest, regional: NecromanceRegionalRules.snapshot() } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_ROUTE_VERSION) ? { campaignRoute: campaignRouteRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_CITY_VERSION) ? { campaignCity: campaignCityRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_FORT_VERSION) ? { campaignFort: campaignFortRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_TEMPLE_VERSION) ? { campaignTemple: campaignTempleRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_BASIN_VERSION) ? { campaignBasin: campaignBasinRules, campaignTravel: necromanceCampaignTravel(version) } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_GATEWAY_VERSION) ? { campaignGateway: campaignGatewayRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_FOREST_VERSION) ? { campaignForest: campaignForestRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION) ? { campaignCastleGate: campaignCastleGateRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION) ? { campaignThroneApproach: campaignThroneApproachRules } : {}),
        ...(supportsNecromanceCampaignStage(version, NECROMANCE_CAMPAIGN_FINALE_VERSION) ? { campaignFinale: campaignFinaleRules } : {}),
        ...(hasNecromanceCommanderStage(version) ? { campaignCommander: campaignCommanderRules } : {}),
        ...(hasNecromanceCycleRewards(version) ? { cycle: necromanceCycleRules } : {}),
        ...(hasNecromanceStoryAwakening(version) ? { campaignAwakening: campaignAwakeningRules } : {}),
        ...(hasNecromanceEquipmentSystem(version) ? { equipment: NecromanceEquipmentRules.snapshotForVersion(version) } : {}),
        ...(hasNecromanceWorldFactions(version) ? { worldFactions: NecromanceWorldRules.factionsSnapshot() } : {}),
      })) };
  }
  static bodyBinding(seed: number, encounterSerial: number) {
    const { bindingChanceBps: chanceBps, rollDomain } = necromanceCycleRules;
    const seedDigest = sha256(canonicalJson([rollDomain, seed, encounterSerial]));
    const rollBps = new SeededPRNG(Number.parseInt(seedDigest.slice(0, 8), 16)).nextInt(0, 9999);
    return { chanceBps, rollBps, success: rollBps < chanceBps };
  }
  static availableSpeciesIds(version: string): string[] {
    if (!Object.hasOwn(NECROMANCE_EXECUTION_REGISTRY, version)) {
      necromanceFail('UNSUPPORTED_EXECUTION_RULESET', 'rulesetVersion', 'AUTH-02', 'Unknown execution version');
    }
    return foundationSnapshotForVersion(version).species.map(s => s.id);
  }
  static availableAbilityIds(version: string): string[] {
    if (!Object.hasOwn(NECROMANCE_EXECUTION_REGISTRY, version)) {
      necromanceFail('UNSUPPORTED_EXECUTION_RULESET', 'rulesetVersion', 'AUTH-02', 'Unknown execution version');
    }
    const ids = foundationSnapshotForVersion(version).abilities.map(a => a.id);
    return hasNecromanceBattleRedesignStage1(version) ? ids.filter(id => id !== 'NRA_HERO_DEFEND') : ids;
  }
  static assertSpeciesForVersion(version: string, speciesId: string): void {
    if (!this.availableSpeciesIds(version).includes(speciesId)) {
      necromanceFail('UNKNOWN_SPECIES', 'speciesId', 'HERO-04', 'Species is not available in this execution version');
    }
  }
  static assertAbilityForVersion(version: string, abilityId: string): void {
    if (!this.availableAbilityIds(version).includes(abilityId)) {
      necromanceFail('UNKNOWN_ABILITY', 'abilityId', 'SKILL-03', 'Ability is not available in this execution version');
    }
  }
  static availableEnemyOnlyIds(version: string): string[] {
    if (!Object.hasOwn(NECROMANCE_EXECUTION_REGISTRY, version)) {
      necromanceFail('UNSUPPORTED_EXECUTION_RULESET', 'rulesetVersion', 'AUTH-02', 'Unknown execution version');
    }
    return availableEnemyOnlyIdsForVersion(version);
  }
  static assertEnemyOnlyForVersion(version: string, enemyId: string): void {
    if (!this.availableEnemyOnlyIds(version).includes(enemyId)) {
      necromanceFail('UNKNOWN_ENEMY_DEFINITION', 'enemyId', 'HERO-04', 'Enemy-only definition is not available in this execution version');
    }
  }
  static resolveEnemyTarget(target: NecromanceEnemyTargetRef | string, rulesetVersion?: string) {
    if (rulesetVersion !== undefined && !Object.hasOwn(NECROMANCE_EXECUTION_REGISTRY, rulesetVersion)) {
      necromanceFail('UNSUPPORTED_EXECUTION_RULESET', 'rulesetVersion', 'AUTH-02', 'Unknown execution version');
    }
    return resolveNecromanceEnemyTarget(target, rulesetVersion);
  }
  static encounter(depth: number, target: string | NecromanceEnemyTargetRef, rank: 'NORMAL' | 'ELITE' = 'NORMAL', tuning?: { hpBps: number; attackBps: number; finalHpBps?: number; finalAttackBps?: number; finalDefBps?: number }, rulesetVersion?: string) {
    Scaler.assertFloor(depth);
    if (!['NORMAL', 'ELITE'].includes(rank)) throw new Error('UNKNOWN_RANK');
    const resolved = this.resolveEnemyTarget(target, rulesetVersion);
    const s = resolved.skeletonDefinition;
    const maxHp = Math.floor(Scaler.getEnemyBaseHp(depth) * s.hpMod * (rank === 'ELITE' ? 2.4 : 1));
    const atk = Scaler.getEnemyAtk(depth, rank, s.atkMod);
    const baseDef = Scaler.getEnemyDef(depth, rank, s.defMod);
    const tunedHp = tuning ? Math.floor(maxHp * tuning.hpBps / 10000) : maxHp;
    const tunedAtk = tuning ? Math.floor(atk * tuning.attackBps / 10000) : atk;
    return {
      speciesId: resolved.id,
      ...(resolved.kind === 'ENEMY_ONLY' ? { enemyTarget: { kind: 'ENEMY_ONLY' as const, enemyId: resolved.enemyId } as NecromanceEnemyTargetRef } : {}),
      rank, maxHp: tuning?.finalHpBps === undefined ? tunedHp : Math.round(tunedHp * tuning.finalHpBps / 10000), maxSp: 100,
      atk: tuning?.finalAttackBps === undefined ? tunedAtk : Math.round(tunedAtk * tuning.finalAttackBps / 10000),
      def: tuning?.finalDefBps === undefined ? baseDef : Math.round(baseDef * tuning.finalDefBps / 10000),
      agi: Scaler.getEnemyAgi(depth, s.agiMod), dex: Scaler.getEnemyBaseStat(depth),
      xp: Progression.enemyXp(depth, rank), col: Scaler.getBaseCol(depth),
      weakPhysical: s.weakPhys, resistPhysical: s.resistPhys,
    };
  }
  static wait(base: number, agi: number) { return Math.max(executionTuning.minimumWait, Math.ceil(base * executionTuning.waitNumerator / Math.max(1, agi))); }
  static damage(power: number, defense: number, roll: number) { return Math.max(1, Math.floor(power * roll / 10000) - Math.floor(defense / executionTuning.defenseDivisor)); }
  static catchUpLevel(depth: number) { return Math.min(Foundation.levelCap(depth), Math.max(1, depth * executionTuning.catchUpLevelsPerDepth)); }
}
