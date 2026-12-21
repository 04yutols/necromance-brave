import { regionBossBpsFields, regionEditionForVersion } from './regions/editions.js';
import type { BossFrenzyConfig, BossFrenzyOverride, BossFrenzyStage } from './regions/editions.js';
import { CardinalProgressionRules as Progression } from '../scaling/CardinalProgressionRules.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { NecromanceRules } from '../necromance/NecromanceRules.js';
import { openingBoardTiles, openingBoardRequests, openingEncounterDefinition } from './NecromanceOpeningBoardRules.js';
import type { BossGuardTuning } from './NecromanceOpeningBoardRules.js';
import { enabledDefinitionAreaIdsForVersion, enabledDefinitionQuestIdsForVersion, getRegisteredRegions } from './regions/index.js';
import type { AreaDefinition, RegionDefinition } from './regions/types.js';

type GrowthDefaults = {
  targetRuns: number;
  enemyCurve: { kind: 'EXISTING_ENCOUNTER'; scalerVersion: string };
};
type Reward = { kind: 'ROUTE' | 'BOSS' | 'REQUEST'; first: number; repeat: number; requestId?: string };
const route = (first: number, repeat = first): Reward => ({ kind: 'ROUTE', first, repeat });
const boss = (first: number, repeat: number): Reward => ({ kind: 'BOSS', first, repeat });
const request = (requestId: string, xp: number): Reward => ({ kind: 'REQUEST', first: xp, repeat: 0, requestId });

const areas = {
  COLLAPSED_ROAD: {
    routeId: 'P0_COLLAPSED_ROAD', entryLevel: 1, targetLevel: 5, budget: 1000,
    rewards: {
      NBO_ENCOUNTER_FIRST: route(100, 0),
      NBO_ENCOUNTER_SHELL: route(40),
      NBO_ENCOUNTER_WOLF_REVISIT: route(140),
      NBO_ENCOUNTER_WISP: route(40),
      NBO_ENCOUNTER_GUARDIAN: boss(180, 140),
      NBO_ENCOUNTER_CANAL_RESCUE: request('NBQ_CANAL_RESCUE_1', 40),
      NBO_ENCOUNTER_BARRACKS_HUNT: request('NBQ_BARRACKS_HUNT_1', 40),
    },
    runs: [
      ['NBO_ENCOUNTER_FIRST', 'NBO_ENCOUNTER_SHELL'],
      ['NBO_ENCOUNTER_WOLF_REVISIT'],
      ['NBO_ENCOUNTER_WOLF_REVISIT', 'NBO_ENCOUNTER_CANAL_RESCUE'],
      ['NBO_ENCOUNTER_WOLF_REVISIT', 'NBO_ENCOUNTER_SHELL', 'NBO_ENCOUNTER_BARRACKS_HUNT'],
      ['NBO_ENCOUNTER_WOLF_REVISIT', 'NBO_ENCOUNTER_GUARDIAN'],
    ],
  },
  OLD_SLUICE: {
    routeId: 'P0_OLD_SLUICE', entryLevel: 5, targetLevel: 6, budget: 500,
    rewards: {
      NBO_ENCOUNTER_SLUICE_WISP: route(55),
      NBO_ENCOUNTER_SLUICE_SHELL: route(90),
      NBO_ENCOUNTER_SLUICE_SLIME: route(55, 90),
      NBO_ENCOUNTER_SLUICE_BOSS: boss(85, 55),
    },
    runs: Array.from({ length: 5 }, (_, index) => index === 4
      ? ['NBO_ENCOUNTER_SLUICE_SLIME', 'NBO_ENCOUNTER_SLUICE_BOSS'] : ['NBO_ENCOUNTER_SLUICE_SLIME']),
  },
  OLD_TOWN_GUARDHOUSE: {
    routeId: 'P0_OLD_TOWN_GUARDHOUSE', entryLevel: 6, targetLevel: 7, budget: 600,
    rewards: {
      NBO_ENCOUNTER_GUARDHOUSE_WOLF: route(70),
      NBO_ENCOUNTER_GUARDHOUSE_WISP: route(40),
      NBO_ENCOUNTER_GUARDHOUSE_BOSS: boss(90, 70),
    },
    runs: [
      ['NBO_ENCOUNTER_GUARDHOUSE_WOLF'],
      ...Array.from({ length: 3 }, () => ['NBO_ENCOUNTER_GUARDHOUSE_WOLF', 'NBO_ENCOUNTER_GUARDHOUSE_WISP']),
      ['NBO_ENCOUNTER_GUARDHOUSE_WOLF', 'NBO_ENCOUNTER_GUARDHOUSE_WISP', 'NBO_ENCOUNTER_GUARDHOUSE_BOSS'],
    ],
  },
  BELL_TOWER_RUINS: {
    routeId: 'P0_BELL_TOWER_RUINS', entryLevel: 7, targetLevel: null, budget: null,
    rewards: { ENC_BELL_SHELL: route(70), ENC_BELL_WISP: route(40), NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: boss(90, 70) },
    runs: [
      ['ENC_BELL_SHELL'], ['ENC_BELL_SHELL'], ['ENC_BELL_SHELL'], ['ENC_BELL_SHELL'],
      ['ENC_BELL_SHELL', 'ENC_BELL_WISP', 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS'],
    ],
  },
} satisfies Record<string, Partial<GrowthDefaults> & {
  routeId: string; entryLevel: number; targetLevel: number | null; budget: number | null;
  rewards: Record<string, Reward>; runs: string[][];
}>;

const depth: Record<1, GrowthDefaults> = {
  1: { targetRuns: 5, enemyCurve: { kind: 'EXISTING_ENCOUNTER', scalerVersion: CardinalFloorScaler.version } },
};
const regions: Record<'OPENING', Partial<GrowthDefaults>> = { OPENING: {} };

export const openingGrowthDefinition = {
  requiredXp: { version: Progression.version, xpPerLevel: Progression.rules.xpPerLevel, maxLevel: Progression.rules.maxLevel },
  depth, regions,
  areas,
} as const;

const regionEfAreas = {
  ...areas,
  COLLAPSED_BARRACKS: {
    routeId: 'P0_COLLAPSED_BARRACKS', entryLevel: 7, targetLevel: 8, budget: 700,
    rewards: {
      ENC_BARRACKS_WOLF: route(75),
      ENC_BARRACKS_REAR_SKELETON: route(55),
      ENC_BARRACKS_DIRECT_SKELETON: route(55),
      ENC_BARRACKS_BOSS: boss(105, 80),
    },
    runs: [
      ['ENC_BARRACKS_WOLF'],
      ['ENC_BARRACKS_WOLF', 'ENC_BARRACKS_REAR_SKELETON'],
      ['ENC_BARRACKS_WOLF', 'ENC_BARRACKS_DIRECT_SKELETON'],
      ['ENC_BARRACKS_WOLF', 'ENC_BARRACKS_REAR_SKELETON'],
      ['ENC_BARRACKS_WOLF', 'ENC_BARRACKS_REAR_SKELETON', 'ENC_BARRACKS_BOSS'],
    ],
  },
  INNER_OSSUARY: {
    routeId: 'P0_INNER_OSSUARY', entryLevel: 8, targetLevel: 9, budget: 800,
    rewards: {
      ENC_OSSUARY_WISP: route(70),
      ENC_OSSUARY_REAR_SHELL: route(65),
      ENC_OSSUARY_DIRECT_SHELL: route(65),
      ENC_OSSUARY_WARD_WISP: route(70),
      ENC_OSSUARY_BOSS: boss(120, 90),
    },
    runs: [
      ['ENC_OSSUARY_WISP'],
      ['ENC_OSSUARY_WISP', 'ENC_OSSUARY_REAR_SHELL'],
      ['ENC_OSSUARY_WISP', 'ENC_OSSUARY_DIRECT_SHELL', 'ENC_OSSUARY_WARD_WISP'],
      ['ENC_OSSUARY_WISP', 'ENC_OSSUARY_REAR_SHELL'],
      ['ENC_OSSUARY_WISP', 'ENC_OSSUARY_REAR_SHELL', 'ENC_OSSUARY_BOSS'],
    ],
  },
} satisfies Record<string, Partial<GrowthDefaults> & {
  routeId: string; entryLevel: number; targetLevel: number | null; budget: number | null;
  rewards: Record<string, Reward>; runs: string[][];
}>;

export const openingGrowthRegionEfDefinition = {
  requiredXp: { version: Progression.version, xpPerLevel: Progression.rules.xpPerLevel, maxLevel: Progression.rules.maxLevel },
  depth, regions,
  areas: regionEfAreas,
} as const;

// Area G (EXECUTION_HALL) is a boss-only area with no road battles, grinding runs, or XP budget.
// Cumulative XP after F is 4,080; depth 1 cap is Lv10 (4,500 XP), leaving 420 XP headroom.
const regionGBossOnlyRewards: Readonly<Record<string, Reward>> = {
  ENC_EXECUTION_HALL_BOSS: boss(200, 120),
};

export const openingGrowthRegionGDefinition = {
  requiredXp: { version: Progression.version, xpPerLevel: Progression.rules.xpPerLevel, maxLevel: Progression.rules.maxLevel },
  depth, regions,
  areas: regionEfAreas,
  bossOnlyRewards: regionGBossOnlyRewards,
} as const;

export const openingBalanceDefinition = {
  version: 'NB-OPENING-BALANCE-1.0.0',
  deployment: { depth: 1, maxUndead: 1 },
  equipment: {
    wornBaseBps: 1250,
    shopBaseBps: 10000,
    plusStepBps: 300,
    rareEpicBps: 10500,
    unlockAfter: {
      WEAPON: 'NBO_ENCOUNTER_GUARDIAN',
      BODY: 'NBO_ENCOUNTER_GUARDIAN',
      HEAD: 'NBO_ENCOUNTER_SLUICE_BOSS',
      ARM: 'NBO_ENCOUNTER_SLUICE_BOSS',
      ACCESSORY: 'NBO_ENCOUNTER_GUARDHOUSE_BOSS',
    },
  },
  encounters: {
    NBO_ENCOUNTER_FIRST: { hpBps: 6000, attackBps: 6000 },
    NBO_ENCOUNTER_SHELL: { hpBps: 7000, attackBps: 7000 },
    NBO_ENCOUNTER_WOLF_REVISIT: { hpBps: 7000, attackBps: 7000 },
    NBO_ENCOUNTER_CANAL_RESCUE: { hpBps: 7000, attackBps: 7000 },
    NBO_ENCOUNTER_GUARDIAN: { hpBps: 10000, attackBps: 10000 },
  } as Readonly<Record<string, { readonly hpBps: number; readonly attackBps: number }>>,
  bossHpBps: {
    NBO_ENCOUNTER_SLUICE_BOSS: 27250,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 65000,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 54500,
  } as Readonly<Record<string, number>>,
} as const;

export const openingBalanceGuardianGateDefinition = {
  ...openingBalanceDefinition,
  version: 'NB-OPENING-BALANCE-1.1.0',
  guardianGate: {
    requiredClues: Object.values(openingBoardTiles).filter(tile => tile.clue).length,
    requiredXp: areas.COLLAPSED_ROAD.budget - areas.COLLAPSED_ROAD.rewards.NBO_ENCOUNTER_GUARDIAN.first,
  },
} as const;

export const openingBalanceRegionEfDefinition = {
  ...openingBalanceGuardianGateDefinition,
  version: 'NB-OPENING-BALANCE-1.2.0',
  bossHpBps: {
    ...openingBalanceGuardianGateDefinition.bossHpBps,
    ENC_BARRACKS_BOSS: 43000,
    ENC_OSSUARY_BOSS: 40000,
  } as Readonly<Record<string, number>>,
  bossAttackBps: {
    ENC_BARRACKS_BOSS: 14500,
    ENC_OSSUARY_BOSS: 15500,
  } as Readonly<Record<string, number>>,
  bossDefBps: {
    ENC_BARRACKS_BOSS: 55000,
    ENC_OSSUARY_BOSS: 85000,
  } as Readonly<Record<string, number>>,
} as const;

export const openingBalanceRegionGDefinition = {
  ...openingBalanceRegionEfDefinition,
  version: 'NB-OPENING-BALANCE-1.3.0',
  bossHpBps: {
    ...openingBalanceRegionEfDefinition.bossHpBps,
    ENC_EXECUTION_HALL_BOSS: 34500,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceRegionEfDefinition.bossAttackBps,
    ENC_EXECUTION_HALL_BOSS: 13600,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceRegionEfDefinition.bossDefBps,
    ENC_EXECUTION_HALL_BOSS: 60000,
  } as Record<string, number>,
  bossGuard: {
    ENC_EXECUTION_HALL_BOSS: {
      reductionBps: 5000,
      durationCounts: 90,
      intervalActions: 3,
      guardWait: 24,
    },
  } as Record<string, BossGuardTuning>,
} as const;

export const openingBalanceEquipmentStage1Definition = {
  ...openingBalanceRegionGDefinition,
  version: 'NB-OPENING-BALANCE-1.4.0',
  bossHpBps: {
    ...openingBalanceRegionGDefinition.bossHpBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 28500,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 66500,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 56000,
    ENC_BARRACKS_BOSS: 45500,
    ENC_OSSUARY_BOSS: 42000,
    ENC_EXECUTION_HALL_BOSS: 35250,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceRegionGDefinition.bossAttackBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 10200,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 10250,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 10250,
    ENC_BARRACKS_BOSS: 14750,
    ENC_OSSUARY_BOSS: 16000,
    ENC_EXECUTION_HALL_BOSS: 13800,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceRegionGDefinition.bossDefBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 10400,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 10500,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 10500,
    ENC_BARRACKS_BOSS: 56500,
    ENC_OSSUARY_BOSS: 87000,
    ENC_EXECUTION_HALL_BOSS: 61000,
  } as Record<string, number>,
  bossGuard: Object.fromEntries(
    Object.entries(openingBalanceRegionGDefinition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
  ) as Record<string, BossGuardTuning>,
  equipment: {
    ...openingBalanceRegionGDefinition.equipment,
    stage1: {
      archetypeGrowthType: {
        BASTION: 'BALANCED',
        AEGIS: 'BALANCED',
        WARDEN: 'BALANCED',
        EXECUTIONER: 'LATE',
        ASSASSIN: 'EARLY',
        GALE: 'EARLY',
        HEXBINDER: 'LATE',
      } as const,
      growthTypes: {
        EARLY: { baseMultBps: 11000, stepBps: 600, maxPlus: 1 },
        BALANCED: { baseMultBps: 10000, stepBps: 400, maxPlus: 5 },
        LATE: { baseMultBps: 9600, stepBps: 500, maxPlus: 10 },
      } as const,
      rarityBaseMultBps: {
        COMMON: 10000,
        MAGIC: 10800,
        RARE: 11500,
        EPIC: 12200,
        FLOOR_UNIQUE: 37000,
      } as const,
      rarityMaxPlusBonus: {
        COMMON: 0,
        MAGIC: 1,
        RARE: 2,
        EPIC: 3,
        FLOOR_UNIQUE: 5,
      } as const,
      unique: {
        baseMultBps: 37000,
        growthType: 'LATE' as const,
        stepBps: 500,
      },
      drop: {
        uniqueRatePer100M: 5000,
        standardRollScale: 10000,
        epicRateBps: 30,
        rareRateBps: 100,
        magicRateBps: 500,
      },
      passiveEffects: {
        TECTONIC_CRUSH: { dexBonusBps: 1000 },
        SOUL_AEGIS: { guardBpsBonus: 500 },
        ABYSS_WARD: { ailmentResBpsBonus: 500, heavyResBpsBonus: 500 },
        COUNTER_BREAKER: { spRegenBonusBps: 1500 },
        GALE_CHAIN: { agiBonusBps: 1000 },
      },
      areaMaxPlusBonus: {
        BASE: 0,
        COLLAPSED_ROAD: 0,
        OLD_SLUICE: 0,
        OLD_TOWN_GUARDHOUSE: 0,
        BELL_TOWER_RUINS: 0,
        COLLAPSED_BARRACKS: 0,
        INNER_OSSUARY: 0,
        EXECUTION_HALL: 0,
      } as Record<string, number>,
    },
  },
} as const;

export const openingBalanceEquipmentStage2Definition = {
  ...openingBalanceEquipmentStage1Definition,
  version: 'NB-OPENING-BALANCE-1.5.0',
  bossHpBps: {
    ...openingBalanceEquipmentStage1Definition.bossHpBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 30500,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceEquipmentStage1Definition.bossAttackBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 10600,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceEquipmentStage1Definition.bossDefBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 10800,
  } as Record<string, number>,
  bossGuard: Object.fromEntries(
    Object.entries(openingBalanceEquipmentStage1Definition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
  ) as Record<string, BossGuardTuning>,
  equipment: {
    ...openingBalanceEquipmentStage1Definition.equipment,
    shopPriceMultBps: 10000,
  },
} as const;

export const openingBalanceBattleRedesignStage1Definition = {
  ...openingBalanceEquipmentStage2Definition,
  version: 'NB-OPENING-BALANCE-1.6.0',
  bossHpBps: {
    ...openingBalanceEquipmentStage2Definition.bossHpBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 40000,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 70000,
    ENC_BARRACKS_BOSS: 50000,
    ENC_OSSUARY_BOSS: 50000,
    ENC_EXECUTION_HALL_BOSS: 37000,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceEquipmentStage2Definition.bossAttackBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 13500,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 12000,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 10500,
    ENC_BARRACKS_BOSS: 21000,
    ENC_OSSUARY_BOSS: 21500,
    ENC_EXECUTION_HALL_BOSS: 15000,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceEquipmentStage2Definition.bossDefBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 12000,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 10750,
    ENC_EXECUTION_HALL_BOSS: 62000,
  } as Record<string, number>,
  eliteCombat: {
    NBO_ENCOUNTER_SLUICE_ELITE: { hpBps: 44500, attackBps: 21250, finalDefBps: 10000 },
    NBO_ENCOUNTER_ROAD_ELITE: { hpBps: 49000, attackBps: 19500, finalDefBps: 10000 },
  } as Record<string, { hpBps: number; attackBps: number; finalDefBps: number }>,
  bossGuard: Object.fromEntries(
    Object.entries(openingBalanceEquipmentStage2Definition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
  ) as Record<string, BossGuardTuning>,
} as const;

export const openingBalanceBattleRedesignStage2Definition = {
  ...openingBalanceBattleRedesignStage1Definition,
  version: 'NB-OPENING-BALANCE-1.7.0',
  bossHpBps: {
    ...openingBalanceBattleRedesignStage1Definition.bossHpBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 41200,
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: 72800,
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: 56560,
    ENC_OSSUARY_BOSS: 51500,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceBattleRedesignStage1Definition.bossAttackBps,
    NBO_ENCOUNTER_SLUICE_BOSS: 13635,
    ENC_OSSUARY_BOSS: 21715,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceBattleRedesignStage1Definition.bossDefBps,
  } as Record<string, number>,
  eliteCombat: {
    NBO_ENCOUNTER_SLUICE_ELITE: { hpBps: 45835, attackBps: 21675, finalDefBps: 10000 },
    NBO_ENCOUNTER_ROAD_ELITE: { hpBps: 49980, attackBps: 19695, finalDefBps: 10000 },
  } as Record<string, { hpBps: number; attackBps: number; finalDefBps: number }>,
  bossGuard: Object.fromEntries(
    Object.entries(openingBalanceBattleRedesignStage1Definition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
  ) as Record<string, BossGuardTuning>,
} as const;

export const openingBalanceRustedTriumphalRoadStage1Definition = {
  ...openingBalanceBattleRedesignStage2Definition,
  version: 'NB-OPENING-BALANCE-1.8.0',
  levelCap: 15,
  deployment: {
    ...openingBalanceBattleRedesignStage2Definition.deployment,
    unlocks: [
      { slots: 2, afterAreaClear: 'RTR_MILITARY_ROAD_ENTRANCE' },
    ] as readonly { readonly slots: number; readonly afterAreaClear: string }[],
  },
  bossHpBps: {
    ...openingBalanceBattleRedesignStage2Definition.bossHpBps,
    // Provisional unmeasured tuning for Area 01 boss (Lv.8 hero + 1 undead, C-D reference)
    ENC_RTR01_BOSS: 52000,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceBattleRedesignStage2Definition.bossAttackBps,
    ENC_RTR01_BOSS: 12800,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceBattleRedesignStage2Definition.bossDefBps,
    ENC_RTR01_BOSS: 10500,
  } as Record<string, number>,
  eliteCombat: {
    ...openingBalanceBattleRedesignStage2Definition.eliteCombat,
  } as Record<string, { hpBps: number; attackBps: number; finalDefBps: number }>,
  bossGuard: Object.fromEntries(
    Object.entries(openingBalanceBattleRedesignStage2Definition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
  ) as Record<string, BossGuardTuning>,
} as const;

// Area 01 boss tuning from the 2026-12-11 measurement (skill policy 56.6%,
// pass band 40-75%). New balance version so stage 1 saves keep the
// provisional values.
export const openingBalanceRustedTriumphalRoadArea01TuningDefinition = {
  ...openingBalanceRustedTriumphalRoadStage1Definition,
  version: 'NB-OPENING-BALANCE-1.9.0',
  bossHpBps: {
    ...openingBalanceRustedTriumphalRoadStage1Definition.bossHpBps,
    ENC_RTR01_BOSS: 121000,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceRustedTriumphalRoadStage1Definition.bossAttackBps,
    ENC_RTR01_BOSS: 21000,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceRustedTriumphalRoadStage1Definition.bossDefBps,
    ENC_RTR01_BOSS: 49000,
  } as Record<string, number>,
  eliteCombat: {
    ...openingBalanceRustedTriumphalRoadStage1Definition.eliteCombat,
  } as Record<string, { hpBps: number; attackBps: number; finalDefBps: number }>,
  bossGuard: Object.fromEntries(
    Object.entries(openingBalanceRustedTriumphalRoadStage1Definition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
  ) as Record<string, BossGuardTuning>,
} as const;

// Boss multipliers for Rusted Triumphal Road Areas 02-07 from the 2026-12-12
// standard-state measurement (skill policy 65.2-73.0%, pass bands 65-75%
// and 55-75% for the midboss). Existing bosses (Fallen Capital A-G and
// Area 01 measured values) remain unchanged.
export const openingBalanceRustedTriumphalRoadFullRegionDefinition = {
  ...openingBalanceRustedTriumphalRoadArea01TuningDefinition,
  version: 'NB-OPENING-BALANCE-1.10.0',
  bossHpBps: {
    ...openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossHpBps,
    ENC_RTR02_BOSS: 227500,
    ENC_RTR03_BOSS: 224000,
    ENC_RTR04_BOSS: 255000,
    ENC_RTR05_BOSS: 278500,
    ENC_RTR06_BOSS: 265200,
    ENC_RTR07_BOSS: 243700,
  } as Record<string, number>,
  bossAttackBps: {
    ...openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossAttackBps,
    ENC_RTR02_BOSS: 30250,
    ENC_RTR03_BOSS: 30550,
    ENC_RTR04_BOSS: 33500,
    ENC_RTR05_BOSS: 35550,
    ENC_RTR06_BOSS: 34750,
    ENC_RTR07_BOSS: 32700,
  } as Record<string, number>,
  bossDefBps: {
    ...openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossDefBps,
    ENC_RTR02_BOSS: 73500,
    ENC_RTR03_BOSS: 80000,
    ENC_RTR04_BOSS: 89000,
    ENC_RTR05_BOSS: 80100,
    ENC_RTR06_BOSS: 96900,
    ENC_RTR07_BOSS: 80500,
  } as Record<string, number>,
  eliteCombat: {
    ...openingBalanceRustedTriumphalRoadArea01TuningDefinition.eliteCombat,
  } as Record<string, { hpBps: number; attackBps: number; finalDefBps: number }>,
  bossGuard: {
    ...Object.fromEntries(
      Object.entries(openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossGuard).map(([id, guard]) => [id, { ...guard }]),
    ),
    ENC_RTR07_BOSS: {
      reductionBps: 5000,
      durationCounts: 90,
      intervalActions: 3,
      guardWait: 24,
    },
    ENC_RTR04_BOSS: {
      reductionBps: 4000,
      durationCounts: 90,
      intervalActions: 3,
      guardWait: 24,
    },
  } as Record<string, BossGuardTuning>,
} as const;

export const openingBalanceRtrQuestsDefinition = {
  ...openingBalanceRustedTriumphalRoadFullRegionDefinition,
  version: 'NB-OPENING-BALANCE-1.11.0',
} as const;

export const openingBalanceRtrQuestsFullDefinition = {
  ...openingBalanceRtrQuestsDefinition,
  version: 'NB-OPENING-BALANCE-1.12.0',
} as const;

export const openingBalanceBossBreakDefinition = {
  ...openingBalanceRtrQuestsFullDefinition,
  version: 'NB-OPENING-BALANCE-1.13.0',
  bossBreak: {
    thresholdMaxHpBps: 518,
    bindGaugeRatioBps: 0,
    bindGaugeDexScaleBps: 10000,
    bindDelayBaseCounts: 8,
    guardAbsorbCapBps: 3000,
    guardAbsorbCapHeavyBps: 2000,
    guardPowerScale: 6,
  },
};

export const openingClueGate = {
  requiredClues: openingBalanceGuardianGateDefinition.guardianGate.requiredClues,
  recommendedLevel: Progression.grantXp(
    areas.COLLAPSED_ROAD.entryLevel, 0,
    openingBalanceGuardianGateDefinition.guardianGate.requiredXp, areas.COLLAPSED_ROAD.targetLevel,
  ).level,
} as const;

export type MutableBossFrenzyStage = {
  directAttackPowerBonusBps: number;
  actionPattern: ('HEAVY' | 'ATTACK')[];
  windupReductionCounts: number;
  enemyWaitScaleBps?: number;
  tickDamageBps?: number;
  breakThresholdScaleBps?: number;
  bindDelayScaleBps?: number;
};

export type MutableBossFrenzyConfig = {
  triggerHeroTurns: number;
  stageIntervalHeroTurns: number;
  minWindupCounts: number;
  stages: MutableBossFrenzyStage[];
};

export type MutableBossBreakFBalance = {
  defaultActionPattern: ('HEAVY' | 'ATTACK')[];
  defaultDirectAttackPowerBps: number;
  decisionIndexedPattern: boolean;
  frenzy?: MutableBossFrenzyConfig;
  bossActionPattern: Record<string, ('HEAVY' | 'ATTACK')[]>;
  bossDirectAttackPowerBps: Record<string, number>;
  bossFrenzy: Record<string, Partial<MutableBossFrenzyConfig>>;
};

type RegionEditionBalance = Omit<typeof openingBalanceBossBreakDefinition, 'version' | 'guardianGate'> & {
  version: string;
  guardianGate: typeof openingBalanceGuardianGateDefinition.guardianGate | typeof openingClueGate;
  breakWeakPoint?: { damageBonusBps: number };
  bossBreakF?: MutableBossBreakFBalance;
};
const regionEditionBalances = new Map<string, RegionEditionBalance>();

export function openingBalanceForRegionEdition(version: string): RegionEditionBalance | undefined {
  const entry = regionEditionForVersion(version);
  if (!entry) return undefined;
  const { balanceVersion, bossBalance } = entry.edition;
  const existing = regionEditionBalances.get(balanceVersion);
  if (existing) return existing;
  const parent = openingBalanceForRegionEdition(entry.parent) ?? openingBalanceBossBreakDefinition;
  const parentWeakPoint = 'breakWeakPoint' in parent ? parent.breakWeakPoint : undefined;
  const breakWeakPoint = entry.edition.breakWeakPoint ?? parentWeakPoint;
  const parentBreakF = 'bossBreakF' in parent ? parent.bossBreakF : undefined;
  const editionBreakF = entry.edition.bossBreakF;
  const cloneFrenzyStage = (st: BossFrenzyStage): MutableBossFrenzyStage => ({
    directAttackPowerBonusBps: st.directAttackPowerBonusBps,
    actionPattern: [...st.actionPattern],
    windupReductionCounts: st.windupReductionCounts,
    ...(st.enemyWaitScaleBps !== undefined ? { enemyWaitScaleBps: st.enemyWaitScaleBps } : {}),
    ...(st.tickDamageBps !== undefined ? { tickDamageBps: st.tickDamageBps } : {}),
    ...(st.breakThresholdScaleBps !== undefined ? { breakThresholdScaleBps: st.breakThresholdScaleBps } : {}),
    ...(st.bindDelayScaleBps !== undefined ? { bindDelayScaleBps: st.bindDelayScaleBps } : {}),
  });
  const cloneFrenzy = (f: BossFrenzyConfig): MutableBossFrenzyConfig => ({
    triggerHeroTurns: f.triggerHeroTurns,
    stageIntervalHeroTurns: f.stageIntervalHeroTurns,
    minWindupCounts: f.minWindupCounts,
    stages: f.stages.map(cloneFrenzyStage),
  });
  const cloneFrenzyOverride = (f: BossFrenzyOverride): Partial<MutableBossFrenzyConfig> => ({
    ...(f.triggerHeroTurns !== undefined ? { triggerHeroTurns: f.triggerHeroTurns } : {}),
    ...(f.stageIntervalHeroTurns !== undefined ? { stageIntervalHeroTurns: f.stageIntervalHeroTurns } : {}),
    ...(f.minWindupCounts !== undefined ? { minWindupCounts: f.minWindupCounts } : {}),
    ...(f.stages !== undefined ? {
      stages: f.stages.map(cloneFrenzyStage),
    } : {}),
  });
  const sourceFrenzy = editionBreakF?.frenzy ?? parentBreakF?.frenzy;
  const bossBreakF: MutableBossBreakFBalance | undefined = editionBreakF || parentBreakF
    ? {
        defaultActionPattern: [...(editionBreakF?.defaultActionPattern ?? parentBreakF!.defaultActionPattern)],
        defaultDirectAttackPowerBps: editionBreakF?.defaultDirectAttackPowerBps ?? parentBreakF!.defaultDirectAttackPowerBps,
        decisionIndexedPattern: editionBreakF?.decisionIndexedPattern ?? parentBreakF!.decisionIndexedPattern,
        ...(sourceFrenzy ? { frenzy: cloneFrenzy(sourceFrenzy) } : {}),
        bossActionPattern: {
          ...Object.fromEntries(Object.entries(parentBreakF?.bossActionPattern ?? {}).map(([k, v]) => [k, [...v]])),
          ...Object.fromEntries(Object.entries(editionBreakF?.bossActionPattern ?? {}).map(([k, v]) => [k, [...v]])),
        },
        bossDirectAttackPowerBps: {
          ...(parentBreakF?.bossDirectAttackPowerBps ?? {}),
          ...(editionBreakF?.bossDirectAttackPowerBps ?? {}),
        },
        bossFrenzy: {
          ...Object.fromEntries(Object.entries(parentBreakF?.bossFrenzy ?? {}).map(([k, v]) => [k, cloneFrenzyOverride(v)])),
          ...Object.fromEntries(Object.entries(editionBreakF?.bossFrenzy ?? {}).map(([k, v]) => [k, cloneFrenzyOverride(v)])),
        },
      }
    : undefined;
  const balance: RegionEditionBalance = {
    ...parent,
    ...(breakWeakPoint ? { breakWeakPoint: { ...breakWeakPoint } } : {}),
    ...(bossBreakF ? { bossBreakF } : {}),
    version: balanceVersion,
    guardianGate: entry.edition.openingClueGate ? openingClueGate : parent.guardianGate,
    bossHpBps: { ...parent.bossHpBps },
    bossAttackBps: { ...parent.bossAttackBps },
    bossDefBps: { ...parent.bossDefBps },
  };
  for (const [encounterId, bps] of Object.entries(bossBalance ?? {})) {
    if (!bps) continue;
    for (const field of regionBossBpsFields) {
      const value = bps[field];
      if (value !== undefined) balance[field][encounterId] = value;
    }
  }
  regionEditionBalances.set(balanceVersion, balance);
  return balance;
}

type Area = keyof typeof areas;
type GrowthArea = keyof typeof regionEfAreas;
export function resolveOpeningGrowth(area: GrowthArea) {
  return { ...openingGrowthRegionEfDefinition.depth[1], ...openingGrowthRegionEfDefinition.regions.OPENING, ...regionEfAreas[area] };
}

const stage4EliteBattleRewards: Readonly<Record<string, Reward>> = {
  NBO_ENCOUNTER_GUARDHOUSE_ELITE: route(160, 110),
  NBO_ENCOUNTER_SLUICE_ELITE: route(85, 55),
  NBO_ENCOUNTER_ROAD_ELITE: route(140, 100),
};

export function resolveOpeningGrowthReward(encounterId: string, previouslyWon: boolean, rulesetVersion?: string) {
  for (const area of Object.keys(regionEfAreas) as GrowthArea[]) {
    const rewards: Record<string, Reward> = resolveOpeningGrowth(area).rewards;
    if (!Object.hasOwn(rewards, encounterId)) continue;
    const reward = rewards[encounterId];
    return previouslyWon ? reward.repeat : reward.first;
  }
  if (Object.hasOwn(regionGBossOnlyRewards, encounterId)) {
    const reward = regionGBossOnlyRewards[encounterId];
    return previouslyWon ? reward.repeat : reward.first;
  }
  if (Object.hasOwn(stage4EliteBattleRewards, encounterId)) {
    const reward = stage4EliteBattleRewards[encounterId];
    return previouslyWon ? reward.repeat : reward.first;
  }
  const allowedAreas = rulesetVersion !== undefined ? enabledDefinitionAreaIdsForVersion(rulesetVersion) : undefined;
  const allowedQuests = rulesetVersion !== undefined ? enabledDefinitionQuestIdsForVersion(rulesetVersion) : undefined;
  for (const entry of getRegisteredRegions()) {
    for (const areaId of entry.implementedAreaIds) {
      if (allowedAreas && !allowedAreas.has(areaId)) continue;
      const rewards = entry.areasById[areaId].growth.rewards;
      if (Object.hasOwn(rewards, encounterId)) {
        const reward = rewards[encounterId];
        return previouslyWon ? reward.repeat : reward.first;
      }
    }
    for (const quest of entry.quests) {
      if (allowedAreas && !allowedAreas.has(quest.areaId)) continue;
      if (allowedQuests && !allowedQuests.has(quest.id)) continue;
      if (quest.encounter?.id === encounterId && quest.battleReward) {
        return previouslyWon ? quest.battleReward.repeat : quest.battleReward.first;
      }
    }
  }
  throw new RangeError('Unknown opening growth encounter: ' + encounterId);
}

export interface DefinitionRegionGrowthRow {
  readonly areaId: string;
  readonly routeId: string;
  readonly implemented: boolean;
  readonly entryLevel: number;
  readonly targetLevel: number;
  readonly budget: number;
  readonly runs: readonly number[];
  readonly entrance: number;
  readonly beforeLast: number;
  readonly last: number;
}

export function verifyDefinitionRegionGrowthBudgets(
  region: RegionDefinition,
  areasById: Readonly<Record<string, AreaDefinition>>,
): readonly DefinitionRegionGrowthRow[] {
  const capXp = Progression.cumulativeXp(region.levelBand.levelCap);
  const entryBaseXp = Progression.cumulativeXp(region.levelBand.entryLevel);
  const sortedSkeletons = [...region.areas].sort((a, b) => a.order - b.order);
  const totalBudget = sortedSkeletons.reduce((sum, item) => sum + item.xpBudget, 0);
  if (entryBaseXp + totalBudget > capXp) {
    throw new Error(`Region ${region.regionId} total xpBudget (${totalBudget}) exceeds levelCap ${region.levelBand.levelCap} XP (${capXp - entryBaseXp}).`);
  }
  const seenRouteIds = new Set<string>();
  const seenEncounterIds = new Set<string>();
  return sortedSkeletons.map(skeleton => {
    const entrance = Progression.cumulativeXp(skeleton.entryLevel);
    const target = Progression.cumulativeXp(skeleton.targetLevel);
    const next = Progression.cumulativeXp(skeleton.targetLevel + 1);
    if (skeleton.entryLevel < region.levelBand.entryLevel || skeleton.targetLevel > region.levelBand.levelCap || skeleton.targetLevel < skeleton.entryLevel) {
      throw new Error(`Invalid level band for region area: ${skeleton.areaId}`);
    }
    if (entrance + skeleton.xpBudget < target || entrance + skeleton.xpBudget > capXp) {
      throw new Error(`Invalid skeleton xpBudget for region area: ${skeleton.areaId}`);
    }
    const area = areasById[skeleton.areaId];
    if (!area) {
      return {
        areaId: skeleton.areaId,
        routeId: '',
        implemented: false,
        entryLevel: skeleton.entryLevel,
        targetLevel: skeleton.targetLevel,
        budget: skeleton.xpBudget,
        runs: [],
        entrance,
        beforeLast: entrance,
        last: entrance + skeleton.xpBudget,
      };
    }
    const growth = area.growth;
    const targetRuns = growth.targetRuns ?? 5;
    if (seenRouteIds.has(growth.routeId) || growth.runs.length !== targetRuns) {
      throw new Error(`Invalid definition growth route: ${skeleton.areaId}`);
    }
    seenRouteIds.add(growth.routeId);
    const areaEncounterIds = new Set(area.encounters.map(e => e.id));
    for (const [encId, reward] of Object.entries(growth.rewards)) {
      if (!areaEncounterIds.has(encId)) {
        throw new Error(`Growth reward references unknown encounter ${encId} in area ${skeleton.areaId}`);
      }
      if (!Number.isSafeInteger(reward.first) || reward.first < 0 || !Number.isSafeInteger(reward.repeat) || reward.repeat < 0) {
        throw new Error(`Invalid definition growth reward: ${encId}`);
      }
      if (seenEncounterIds.has(encId)) {
        throw new Error(`Duplicate definition growth encounter: ${encId}`);
      }
      seenEncounterIds.add(encId);
    }
    const won = new Set<string>();
    const runTotals = growth.runs.map((run, index) =>
      run.reduce((sum, encId) => {
        const reward = growth.rewards[encId];
        if (!reward || (reward.kind === 'BOSS' && (index !== targetRuns - 1 || encId !== run.at(-1)))) {
          throw new Error(`Invalid definition growth encounter sequence: ${encId}`);
        }
        const xp = won.has(encId) ? reward.repeat : reward.first;
        won.add(encId);
        return sum + xp;
      }, 0),
    );
    const total = runTotals.reduce((sum, xp) => sum + xp, 0);
    const beforeLast = entrance + total - runTotals.at(-1)!;
    const last = entrance + total;
    if (total !== skeleton.xpBudget || !((beforeLast < target || (entrance === target && total === 0)) && target <= last && last < next && last <= capXp)) {
      throw new Error(`Invalid definition growth budget: ${skeleton.areaId} (total=${total}, budget=${skeleton.xpBudget}, beforeLast=${beforeLast}, last=${last}, target=${target}, next=${next})`);
    }
    return {
      areaId: skeleton.areaId,
      routeId: growth.routeId,
      implemented: true,
      entryLevel: skeleton.entryLevel,
      targetLevel: skeleton.targetLevel,
      budget: skeleton.xpBudget,
      runs: runTotals,
      entrance,
      beforeLast,
      last,
    };
  });
}

export interface OpeningGrowthCandidateQuest {
  readonly areaId: GrowthArea | 'EXECUTION_HALL';
  readonly requestId: string;
  readonly completionXp?: number;
  readonly minSortie?: number;
  readonly encounterId?: string;
  readonly battleReward?: Reward;
  readonly allowExistingEncounter?: boolean;
}

export interface VerifyOpeningGrowthBudgetsOptions {
  readonly candidateQuests?: readonly OpeningGrowthCandidateQuest[];
  readonly extraEncounterIds?: ReadonlySet<string> | readonly string[];
  readonly extraRequests?: readonly { readonly id: string; readonly encounter?: { readonly id: string } }[];
}

function insertBeforeTrailingBoss(run: string[], encounterId: string, rewards: Readonly<Record<string, Reward>>) {
  const lastId = run.at(-1);
  if (lastId && rewards[lastId]?.kind === 'BOSS') {
    run.splice(run.length - 1, 0, encounterId);
  } else {
    run.push(encounterId);
  }
}

export function verifyOpeningGrowthBudgets(
  definition: typeof openingGrowthDefinition | typeof openingGrowthRegionEfDefinition | typeof openingGrowthRegionGDefinition = openingGrowthDefinition,
  options?: VerifyOpeningGrowthBudgetsOptions,
) {
  const encounterAreas = new Set<string>();
  const routeIds = new Set<string>();
  const requests = new Set<string>();
  const extraEncounterIds = new Set<string>(options?.extraEncounterIds ?? []);
  const allRequests: readonly { readonly id: string; readonly encounter?: { readonly id: string } }[] = [
    ...openingBoardRequests,
    ...(options?.extraRequests ?? []),
  ];
  const candidateQuests = options?.candidateQuests ?? [];
  const depth1CapXp = Progression.cumulativeXp(NecromanceRules.levelCap(1));

  let baselineCumulativeAfterF = 0;

  const rows = (Object.keys(definition.areas) as GrowthArea[]).map(area => {
    const areaDef = (definition.areas as Readonly<Record<GrowthArea, typeof regionEfAreas[GrowthArea]>>)[area] ?? regionEfAreas[area];
    const config = { ...definition.depth[1], ...definition.regions.OPENING, ...areaDef };
    if (routeIds.has(config.routeId) || config.runs.length !== config.targetRuns) throw new Error('Invalid opening growth route: ' + area);
    routeIds.add(config.routeId);
    const rewards: Record<string, Reward> = { ...config.rewards };
    for (const [id, reward] of Object.entries(rewards)) {
      if (!extraEncounterIds.has(id)) openingEncounterDefinition(id);
      const request = allRequests.find(req => req.encounter?.id === id);
      if (request?.id !== reward.requestId || (reward.kind === 'REQUEST') !== Boolean(request) ||
          [reward.first, reward.repeat].some(xp => !Number.isSafeInteger(xp) || xp < 0) ||
          (reward.kind === 'REQUEST' && reward.repeat !== 0)) {
        throw new Error('Invalid opening growth reward: ' + id);
      }
      if (encounterAreas.has(id) || reward.requestId && requests.has(reward.requestId)) throw new Error('Duplicate opening growth reward: ' + id);
      encounterAreas.add(id);
      if (reward.requestId) requests.add(reward.requestId);
    }

    // Track baseline area total before optional candidate quest additions
    const baselineWon = new Set<string>();
    const baselineTotal = config.runs.reduce((areaSum, run) => areaSum + run.reduce((sum, id) => {
      const reward = rewards[id];
      const xp = reward ? (baselineWon.has(id) ? reward.repeat : reward.first) : 0;
      baselineWon.add(id);
      return sum + xp;
    }, 0), 0);
    baselineCumulativeAfterF += baselineTotal;

    const runs: string[][] = config.runs.map(run => [...run]);
    const completionXpByRun: number[] = Array.from({ length: config.targetRuns }, () => 0);
    const areaCandidates = candidateQuests.filter(cq => cq.areaId === area);

    for (const cq of areaCandidates) {
      const completionXp = cq.completionXp ?? 0;
      if (!Number.isSafeInteger(completionXp) || completionXp < 0 || completionXp > depth1CapXp) {
        throw new Error('Invalid opening growth completion XP: ' + cq.requestId);
      }
      const firstSortieIdx = Math.min(config.targetRuns - 1, Math.max(0, cq.minSortie ?? 0));
      completionXpByRun[firstSortieIdx] += completionXp;

      if (cq.encounterId !== undefined || cq.battleReward !== undefined) {
        if (!cq.encounterId || !cq.battleReward) {
          throw new Error('Candidate quest battle reward requires both encounterId and battleReward: ' + cq.requestId);
        }
        const id = cq.encounterId;
        const reward = cq.battleReward;
        if (!extraEncounterIds.has(id)) openingEncounterDefinition(id);
        if ((reward.kind !== 'ROUTE' && reward.kind !== 'REQUEST') ||
            !Number.isSafeInteger(reward.first) || reward.first < 0 ||
            !Number.isSafeInteger(reward.repeat) || reward.repeat < 0 ||
            reward.repeat > reward.first ||
            reward.first + completionXp > depth1CapXp ||
            reward.repeat > depth1CapXp ||
            (reward.kind === 'REQUEST' && (reward.repeat !== 0 || reward.requestId !== cq.requestId)) ||
            (reward.kind === 'ROUTE' && reward.requestId !== undefined)) {
          throw new Error('Invalid opening growth reward: ' + id);
        }
        const registeredOutside = Object.hasOwn(regionGBossOnlyRewards, id) ||
          (!cq.allowExistingEncounter && Object.hasOwn(stage4EliteBattleRewards, id));
        if (encounterAreas.has(id) || registeredOutside || (reward.requestId && requests.has(reward.requestId))) {
          throw new Error('Duplicate opening growth reward: ' + id);
        }
        rewards[id] = reward;
        encounterAreas.add(id);
        if (reward.requestId) requests.add(reward.requestId);

        insertBeforeTrailingBoss(runs[firstSortieIdx], id, rewards);
        if (reward.kind === 'ROUTE' && reward.repeat > 0) {
          const repeatSortieIdx = Math.min(config.targetRuns - 1, firstSortieIdx + 1);
          insertBeforeTrailingBoss(runs[repeatSortieIdx], id, rewards);
        }
      }
    }

    const won = new Set<string>();
    const runTotals = runs.map((run, index) => {
      const battleSum = run.reduce((sum, id) => {
        const reward = rewards[id];
        if (!reward || (reward.kind === 'REQUEST' && won.has(id)) ||
            (reward.kind === 'BOSS' && (index !== config.targetRuns - 1 || id !== run.at(-1)))) {
          throw new Error('Invalid opening growth encounter sequence: ' + id);
        }
        const xp = won.has(id) ? reward.repeat : reward.first;
        won.add(id);
        return sum + xp;
      }, 0);
      return battleSum + completionXpByRun[index];
    });
    const entrance = Progression.cumulativeXp(config.entryLevel);
    const total = runTotals.reduce((sum, xp) => sum + xp, 0);
    const beforeLast = entrance + total - runTotals.at(-1)!;
    const last = entrance + total;
    const next = Progression.cumulativeXp((config.targetLevel ?? config.entryLevel) + 1);
    if (config.targetLevel !== null) {
      const target = Progression.cumulativeXp(config.targetLevel);
      if (areaCandidates.length === 0) {
        if (total !== config.budget || !(beforeLast < target && target <= last && last < next)) {
          throw new Error('Invalid opening growth budget: ' + area);
        }
      } else if (!(target <= last && last < next)) {
        throw new Error('Invalid opening growth budget: ' + area);
      }
    } else if (last >= next) {
      throw new Error('Bell tower growth exceeds entry level');
    }
    return { area, routeId: config.routeId, runs: runTotals, entrance, beforeLast, last };
  });

  if ('bossOnlyRewards' in definition && definition.bossOnlyRewards) {
    let bossRewardFirstTotal = 0;
    for (const [id, reward] of Object.entries(definition.bossOnlyRewards)) {
      if (!extraEncounterIds.has(id)) openingEncounterDefinition(id);
      if (encounterAreas.has(id) || reward.kind !== 'BOSS' ||
          !Number.isSafeInteger(reward.first) || reward.first < 0 ||
          !Number.isSafeInteger(reward.repeat) || reward.repeat < 0 ||
          baselineCumulativeAfterF + reward.first > depth1CapXp) {
        throw new Error('Invalid boss-only opening reward: ' + id);
      }
      encounterAreas.add(id);
      bossRewardFirstTotal += reward.first;
    }

    const execCandidates = candidateQuests.filter(cq => cq.areaId === 'EXECUTION_HALL');
    let execCandidateXp = 0;
    for (const cq of execCandidates) {
      const completionXp = cq.completionXp ?? 0;
      if (!Number.isSafeInteger(completionXp) || completionXp < 0 || completionXp > depth1CapXp) {
        throw new Error('Invalid opening growth completion XP: ' + cq.requestId);
      }
      execCandidateXp += completionXp;
      if (cq.encounterId !== undefined || cq.battleReward !== undefined) {
        if (!cq.encounterId || !cq.battleReward) {
          throw new Error('Candidate quest battle reward requires both encounterId and battleReward: ' + cq.requestId);
        }
        const id = cq.encounterId;
        const reward = cq.battleReward;
        if (!extraEncounterIds.has(id)) openingEncounterDefinition(id);
        if ((reward.kind !== 'ROUTE' && reward.kind !== 'REQUEST') ||
            !Number.isSafeInteger(reward.first) || reward.first < 0 ||
            !Number.isSafeInteger(reward.repeat) || reward.repeat < 0 ||
            reward.repeat > reward.first ||
            (reward.kind === 'REQUEST' && (reward.repeat !== 0 || reward.requestId !== cq.requestId)) ||
            (reward.kind === 'ROUTE' && reward.requestId !== undefined)) {
          throw new Error('Invalid opening growth reward: ' + id);
        }
        if (encounterAreas.has(id) || (!cq.allowExistingEncounter && Object.hasOwn(stage4EliteBattleRewards, id)) ||
            (reward.requestId && requests.has(reward.requestId))) {
          throw new Error('Duplicate opening growth reward: ' + id);
        }
        encounterAreas.add(id);
        if (reward.requestId) requests.add(reward.requestId);
        execCandidateXp += reward.first + reward.repeat;
      }
    }
    if (execCandidates.length > 0 && baselineCumulativeAfterF + bossRewardFirstTotal + execCandidateXp > depth1CapXp) {
      throw new Error('Invalid opening growth budget: EXECUTION_HALL');
    }
  }
  return rows;
}

export function grantNecromanceGrowthWithMinCap(
  growth: { level: number; xp: number },
  reward: number,
  highestSafeDepth: number,
  minLevelCap?: number,
) {
  if (minLevelCap === undefined) {
    return NecromanceRules.grantGrowth(growth, reward, highestSafeDepth);
  }
  NecromanceRules.assertGrowth(growth);
  if (!Number.isSafeInteger(reward) || reward < 0) {
    throw new RangeError('Invalid growth reward');
  }
  const cap = Math.max(NecromanceRules.levelCap(highestSafeDepth), minLevelCap);
  let { level, xp } = growth;
  if (!Number.isSafeInteger(xp + reward)) {
    throw new RangeError('Growth xp overflow');
  }
  xp += reward;
  while (level < cap && xp >= Progression.requiredXp(level)) {
    xp -= Progression.requiredXp(level);
    level++;
  }
  const discardedXp = level >= cap ? xp : 0;
  if (level >= cap) xp = 0;
  return { growth: { level, xp }, discardedXp, cap };
}

export const OPENING_GROWTH_COMPARISON_VERSION = 'NB-OPENING-GROWTH-COMPARISON-1.0.0';
export type OpeningGrowthComparison = Readonly<{
  version: typeof OPENING_GROWTH_COMPARISON_VERSION;
  heroHp?: boolean;
  heroHpIncrementBps?: 5000 | 2500;
  bossHpScaleBps?: number;
  heroPatk?: boolean;
  undeadPatk?: boolean;
  linkAtk?: boolean;
  curve?: 'anchored' | 'floor';
  bellBonus?: boolean;
}>;

const comparisonDepth = {
  incrementBps: 7500, linkAtkBps: 7500,
  steps: [[11200, 10800], [11200, 10800], [11000, 11000]],
  bonusBps: 10000,
};
const comparisonRegion: Partial<typeof comparisonDepth> = {};
const comparisonAreas = {
  COLLAPSED_ROAD: { slots: ['NBO_ENCOUNTER_WOLF_REVISIT', 'NBO_ENCOUNTER_SHELL', 'NBO_ENCOUNTER_GUARDIAN'] },
  OLD_SLUICE: { slots: ['NBO_ENCOUNTER_SLUICE_SHELL', 'NBO_ENCOUNTER_SLUICE_SLIME', 'NBO_ENCOUNTER_SLUICE_BOSS'] },
  OLD_TOWN_GUARDHOUSE: { slots: ['NBO_ENCOUNTER_GUARDHOUSE_WOLF', 'NBO_ENCOUNTER_GUARDHOUSE_WISP', 'NBO_ENCOUNTER_GUARDHOUSE_BOSS'] },
  BELL_TOWER_RUINS: { slots: ['ENC_BELL_SHELL', 'ENC_BELL_WISP', 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS'], bonusBps: 10300 },
} satisfies Record<Area, Partial<typeof comparisonDepth> & { slots: string[] }>;

export function resolveOpeningGrowthComparison(area: Area) {
  return { ...comparisonDepth, ...comparisonRegion, ...comparisonAreas[area] };
}

export function openingGrowthIncrement(base: number, current: number, incrementBps = comparisonDepth.incrementBps) {
  return base + Math.floor((current - base) * incrementBps / 10000);
}

export function openingGrowthAttackLink(linkBps: number) {
  return Math.floor(linkBps * comparisonDepth.linkAtkBps / 10000);
}

export function openingGrowthEnemyTarget(id: string, candidate: OpeningGrowthComparison,
  current: (encounterId: string) => { maxHp: number; atk: number }) {
  const configs = (Object.keys(comparisonAreas) as Area[]).map(resolveOpeningGrowthComparison);
  const index = configs.findIndex(config => config.slots.includes(id));
  if (index < 0) return undefined;
  const slot = configs[index].slots.indexOf(id);
  if (!candidate.curve) {
    if (slot !== 2 || candidate.bossHpScaleBps === undefined) return undefined;
    const baseline = current(id);
    return { ...baseline, maxHp: Math.round(baseline.maxHp * candidate.bossHpScaleBps / 10000) };
  }
  let target = current(configs[0].slots[slot]);
  for (const config of configs.slice(1, index + 1)) {
    const [hpStep, attackStep] = config.steps[slot];
    const minimum = candidate.curve === 'floor' ? current(config.slots[slot]) : { maxHp: 0, atk: 0 };
    target = {
      maxHp: Math.max(minimum.maxHp, target.maxHp * hpStep / 10000),
      atk: Math.max(minimum.atk, target.atk * attackStep / 10000),
    };
  }
  const bonus = candidate.bellBonus && slot === 2 ? configs[index].bonusBps : 10000;
  return { maxHp: Math.floor(Math.round(target.maxHp) * bonus / 10000), atk: Math.floor(Math.round(target.atk) * bonus / 10000) };
}
