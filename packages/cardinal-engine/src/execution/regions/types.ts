import type { AreaBoardTileDefinition } from '../NecromanceAreaBoardRules.js';
import type { NecromanceEnemyTargetRef } from '../NecromanceEnemyCatalog.js';
import type { BossGuardTuning } from '../NecromanceOpeningBoardRules.js';
import type { BossFrenzyOverride } from './editions.js';
import type { OpeningSiteId } from '../NecromanceOpeningRules.js';

export type RegionAreaKind = 'STANDARD' | 'MIDBOSS' | 'REGION_BOSS';

export interface RegionUnlockCondition {
  readonly requiresRegionClear: string;
}

export interface RegionLevelBand {
  readonly entryLevel: number;
  readonly levelCap: number;
}

export interface RegionDeploymentUnlock {
  readonly slots: number;
  readonly afterAreaClear: string;
}

export interface RegionAreaSkeleton {
  readonly areaId: string;
  readonly label: string;
  readonly kind: RegionAreaKind;
  readonly order: number;
  readonly requiresAreaClear: string | null;
  readonly entryLevel: number;
  readonly targetLevel: number;
  readonly xpBudget: number;
  readonly equipmentMaxPlusBonus: number;
}

export interface RegionMapPoint {
  readonly x: number;
  readonly y: number;
}

export interface RegionMapConnection {
  readonly from: string;
  readonly to: string;
}

export interface RegionMapDefinition {
  readonly regionPin: RegionMapPoint;
  readonly areaPins: Readonly<Record<string, RegionMapPoint>>;
  readonly connections: readonly RegionMapConnection[];
}

export interface RegionArtDefinition {
  readonly terrain?: string;
  readonly background?: string;
  readonly [key: string]: string | undefined;
}

export interface RegionDefinition {
  readonly regionId: string;
  readonly label: string;
  readonly depth: number;
  readonly definitionVersion: string;
  readonly unlock: RegionUnlockCondition;
  readonly clearAreaId: string;
  readonly clearText?: string;
  readonly levelBand: RegionLevelBand;
  readonly deploymentUnlocks: readonly RegionDeploymentUnlock[];
  readonly areas: readonly RegionAreaSkeleton[];
  readonly map: RegionMapDefinition;
  readonly art?: RegionArtDefinition;
}

export type DirectAttackEffectKind = 'slash' | 'claw' | 'blunt' | 'cleave';

export interface AreaEncounterCombatRef {
  readonly hpBps?: number;
  readonly attackBps?: number;
  readonly firstAttackWindup?: boolean;
  readonly windupCounts?: number;
  readonly actionPattern?: readonly ('HEAVY' | 'ATTACK')[];
  readonly directAttackPowerBps?: number;
  readonly directAttackLabel?: string;
  readonly directAttackEffect?: DirectAttackEffectKind;
  readonly frenzy?: BossFrenzyOverride;
  readonly intentLabel?: string;
  readonly enemyGuard?: BossGuardTuning;
}

export interface AreaEncounterDefinition {
  readonly id: string;
  readonly label: string;
  readonly level: number;
  readonly siteId: OpeningSiteId;
  readonly speciesId?: string;
  readonly enemyTarget?: NecromanceEnemyTargetRef;
  readonly rank: 'NORMAL' | 'ELITE';
  readonly origin: 'ECOLOGICAL_MONSTER' | 'UNKNOWN';
  readonly eventId: string | null;
  readonly once: boolean;
  readonly requires: readonly string[];
  readonly objective: 'DEFEAT' | 'RESCUE';
  readonly hazard: 'NONE' | 'POISON' | 'STUN';
  readonly combat: AreaEncounterCombatRef;
}

export interface AreaBossPattern {
  readonly firstAttackWindup?: boolean;
  readonly windupCounts?: number;
  readonly actionPattern?: readonly ('HEAVY' | 'ATTACK')[];
  readonly directAttackPowerBps?: number;
  readonly directAttackLabel?: string;
  readonly directAttackEffect?: DirectAttackEffectKind;
  readonly frenzy?: BossFrenzyOverride;
  readonly intentLabel?: string;
  readonly hasGuard?: boolean;
}

export interface AreaBossDefinition {
  readonly encounterId: string;
  readonly name: string;
  readonly speciesId?: string;
  readonly enemyTarget?: NecromanceEnemyTargetRef;
  readonly pattern?: AreaBossPattern;
}

export interface AreaSupplyEntry {
  readonly tileId: string;
  readonly item: 'REMNANT' | 'MEDICINE';
  readonly quantity: number;
}

export interface AreaTextsDefinition {
  readonly description: string;
  readonly status?: {
    readonly unvisited?: string;
    readonly cleared?: string;
  };
  readonly bossCleared: string;
  readonly tileEvents: Readonly<Record<string, string>>;
}

export interface AreaGrowthReward {
  readonly kind: 'ROUTE' | 'BOSS' | 'REQUEST';
  readonly first: number;
  readonly repeat: number;
  readonly requestId?: string;
}

export interface AreaGrowthDefinition {
  readonly routeId: string;
  readonly targetRuns?: number;
  readonly rewards: Readonly<Record<string, AreaGrowthReward>>;
  readonly runs: readonly (readonly string[])[];
}

export interface AreaDefinition {
  readonly areaId: string;
  readonly boardVersion: string;
  readonly label: string;
  readonly depth?: number;
  readonly entrySiteId: OpeningSiteId;
  readonly entryTileId: string;
  readonly exitTileId: string;
  readonly bossTileId: string;
  readonly requiresFact?: string;
  readonly requiredClues?: number;
  readonly clueLabels?: Readonly<Record<string, string>>;
  readonly keyLabels?: Readonly<Record<string, string>>;
  readonly tiles: readonly AreaBoardTileDefinition[];
  readonly encounters: readonly AreaEncounterDefinition[];
  readonly depthBoss?: { readonly encounterId: string; readonly tileId: string; readonly bindingChanceBps: number };
  readonly boss: AreaBossDefinition;
  readonly supplies?: readonly AreaSupplyEntry[];
  readonly texts: AreaTextsDefinition;
  readonly growth: AreaGrowthDefinition;
}

export interface QuestRequiresDefinition {
  readonly previousRequest?: string;
  readonly afterAreaClear?: string;
  readonly minSortie?: number;
}

export interface QuestTileDefinition {
  readonly label: string;
  readonly siteId: OpeningSiteId;
  readonly row: number;
  readonly x: number;
  readonly next: readonly string[];
}

export interface QuestSupplyDefinition {
  readonly item: 'REMNANT' | 'MEDICINE';
  readonly quantity: number;
}

export interface QuestBattleRewardDefinition {
  readonly first: number;
  readonly repeat: number;
}

export interface QuestDefinition {
  readonly id: string;
  readonly kind: 'SIDEPATH' | 'ELITE_HUNT';
  readonly title: string;
  readonly areaId: string;
  readonly areaBoardVersion: string;
  readonly recommendedLevel: number;
  readonly requires: QuestRequiresDefinition;
  readonly entryFrom: string;
  readonly tileId: string;
  readonly tile: QuestTileDefinition;
  readonly treasureTileId?: string;
  readonly treasureTile?: QuestTileDefinition;
  readonly supply?: QuestSupplyDefinition;
  readonly sidePathEvent?: { readonly kind: 'QUIET'; readonly label: string };
  readonly treasureEvent?: { readonly kind: 'SUPPLIES'; readonly label: string };
  readonly encounter?: AreaEncounterDefinition;
  readonly battleReward?: QuestBattleRewardDefinition;
  readonly rewardXp: number;
  readonly brief: string;
  readonly objectiveText: string;
  readonly completionText: string;
}

export interface RegisteredRegionEntry {
  readonly region: RegionDefinition;
  readonly areasById: Readonly<Record<string, AreaDefinition>>;
  readonly implementedAreaIds: readonly string[];
  readonly quests: readonly QuestDefinition[];
}
