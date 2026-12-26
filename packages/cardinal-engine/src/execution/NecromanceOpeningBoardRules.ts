import type { OpeningSiteId } from './NecromanceOpeningRules.js';
import { NecromanceOpeningRules } from './NecromanceOpeningRules.js';

export type OpeningAreaId =
  | 'COLLAPSED_ROAD'
  | 'OLD_SLUICE'
  | 'OLD_TOWN_GUARDHOUSE'
  | 'BELL_TOWER_RUINS'
  | 'COLLAPSED_BARRACKS'
  | 'INNER_OSSUARY'
  | 'EXECUTION_HALL';
export type OpeningBoardTileId = 'entry' | 'wolf' | 'refuge' | 'barracks' | 'canal' | 'wagon' |
  'bridge' | 'chapel' | 'cistern' | 'exit' | 'deepest' | 'sluice' | 'armory' |
  'road_side_path' | 'road_side_treasure' | 'road_elite_lair';
export type OldSluiceTileId = 'sluice_entry' | 'sluice_warehouse' | 'sluice_patrol' | 'sluice_cabinet' | 'sluice_exit' | 'sluice_boss';
export type OldSluiceV2TileId =
  | 'sluice_entry'
  | 'sluice_approach_west'
  | 'sluice_approach_east'
  | 'sluice_warehouse'
  | 'sluice_shell_nest'
  | 'sluice_patrol'
  | 'sluice_ditch'
  | 'sluice_drain_walk'
  | 'sluice_intake'
  | 'sluice_valve_room'
  | 'sluice_cabinet'
  | 'sluice_sluicegate'
  | 'sluice_exit'
  | 'sluice_boss';
export type OldSluiceV3TileId =
  | OldSluiceV2TileId
  | 'sluice_elite_nest'
  | 'sluice_side_path'
  | 'sluice_side_treasure';
export type OldSluiceAnyTileId = OldSluiceTileId | OldSluiceV2TileId | OldSluiceV3TileId;
export type OldTownGuardhouseTileId =
  | 'guardhouse_entry'
  | 'guardhouse_tracks'
  | 'guardhouse_watchpost'
  | 'guardhouse_courtyard'
  | 'guardhouse_loading_bay'
  | 'guardhouse_stone_bench'
  | 'guardhouse_narrow_alley'
  | 'guardhouse_return_slope'
  | 'guardhouse_aid_box'
  | 'guardhouse_locked_store'
  | 'guardhouse_front'
  | 'guardhouse_exit'
  | 'guardhouse_boss';
export type OldTownGuardhouseV2TileId = OldTownGuardhouseTileId | "guardhouse_side_path" | "guardhouse_side_treasure";
export type OldTownGuardhouseV3TileId = OldTownGuardhouseV2TileId | "guardhouse_elite_lair";
export type OldTownGuardhouseAnyTileId = OldTownGuardhouseTileId | OldTownGuardhouseV2TileId | OldTownGuardhouseV3TileId;
export type BellTowerRuinsTileId =
  | 'c_entry'
  | 'c_approach'
  | 'c_front_gate'
  | 'c_plaque1'
  | 'c_aidbox'
  | 'c_shed'
  | 'c_slope'
  | 'c_mid_plaza'
  | 'c_front_landing'
  | 'c_plaque3'
  | 'c_front_store'
  | 'c_back_entrance'
  | 'c_back_plaque2'
  | 'c_back_ossuary'
  | 'c_top_front'
  | 'c_exit'
  | 'c_boss';
export type BellTowerRuinsV2TileId = BellTowerRuinsTileId | "bell_side_path" | "bell_side_treasure";
export type BellTowerRuinsAnyTileId = BellTowerRuinsTileId | BellTowerRuinsV2TileId;
export type CollapsedBarracksTileId =
  | 'barracks_entry'
  | 'barracks_survey'
  | 'barracks_side'
  | 'barracks_material'
  | 'barracks_fight'
  | 'barracks_trace'
  | 'barracks_med'
  | 'barracks_rest'
  | 'barracks_rear'
  | 'barracks_direct'
  | 'barracks_banner'
  | 'barracks_gate'
  | 'barracks_boss'
  | 'barracks_exit';
export type InnerOssuaryTileId =
  | 'ossuary_entry'
  | 'ossuary_survey'
  | 'ossuary_side'
  | 'ossuary_material'
  | 'ossuary_fight'
  | 'ossuary_trace'
  | 'ossuary_med'
  | 'ossuary_rest'
  | 'ossuary_rear'
  | 'ossuary_direct'
  | 'ossuary_ward'
  | 'ossuary_banner'
  | 'ossuary_gate'
  | 'ossuary_boss'
  | 'ossuary_exit';
export type ExecutionHallTileId =
  | 'execution_entry'
  | 'execution_survey'
  | 'execution_hearing'
  | 'execution_seal'
  | 'execution_stairs'
  | 'execution_threshold'
  | 'execution_gallery'
  | 'execution_archive'
  | 'execution_stock'
  | 'execution_rest'
  | 'execution_boss'
  | 'execution_exit';
export const NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export const NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION = 'NB-AREA-BOARD-2.0.0' as const;
export type CollapsedRoadBoardVersion =
  | typeof NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION
  | typeof NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION;
export const NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export const NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION = 'NB-AREA-BOARD-2.0.0' as const;
export const NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION = 'NB-AREA-BOARD-3.0.0' as const;
export type OldSluiceBoardVersion =
  | typeof NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION
  | typeof NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION
  | typeof NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION;
export const NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export const NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION = "NB-AREA-BOARD-2.0.0" as const;
export const NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION = "NB-AREA-BOARD-3.0.0" as const;
export type OldTownGuardhouseBoardVersion =
  | typeof NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION
  | typeof NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION
  | typeof NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION;
export const NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export const NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION = "NB-AREA-BOARD-2.0.0" as const;
export type BellTowerRuinsBoardVersion =
  | typeof NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION
  | typeof NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION;
export const NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export type CollapsedBarracksBoardVersion = typeof NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION;
export const NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export type InnerOssuaryBoardVersion = typeof NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION;
export const NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export type ExecutionHallBoardVersion = typeof NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION;
type EncounterId =
  | 'NBO_ENCOUNTER_SHELL'
  | 'NBO_ENCOUNTER_WISP'
  | 'NBO_ENCOUNTER_ROAD_ELITE'
  | 'NBO_ENCOUNTER_SLUICE_SHELL'
  | 'NBO_ENCOUNTER_SLUICE_SLIME'
  | 'NBO_ENCOUNTER_SLUICE_WISP'
  | 'NBO_ENCOUNTER_SLUICE_ELITE'
  | 'NBO_ENCOUNTER_SLUICE_BOSS'
  | 'NBO_ENCOUNTER_GUARDHOUSE_WOLF'
  | 'NBO_ENCOUNTER_GUARDHOUSE_WISP'
  | 'NBO_ENCOUNTER_GUARDHOUSE_BOSS'
  | 'ENC_BELL_SHELL'
  | 'ENC_BELL_WISP'
  | 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS'
  | 'ENC_BARRACKS_WOLF'
  | 'ENC_BARRACKS_REAR_SKELETON'
  | 'ENC_BARRACKS_DIRECT_SKELETON'
  | 'ENC_BARRACKS_BOSS'
  | 'ENC_OSSUARY_WISP'
  | 'ENC_OSSUARY_REAR_SHELL'
  | 'ENC_OSSUARY_DIRECT_SHELL'
  | 'ENC_OSSUARY_WARD_WISP'
  | 'ENC_OSSUARY_BOSS'
  | 'ENC_EXECUTION_HALL_BOSS'
  | "NBO_ENCOUNTER_GUARDHOUSE_ELITE";
type BoardEvent = { kind: 'BATTLE'; encounterId: EncounterId } |
  { kind: 'TALK' | 'RECORD' | 'SUPPLIES'; label: string };
type DistrictEvent = BoardEvent | { kind: 'RECOVERY' | 'QUIET'; label: string };
type Tile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly OpeningBoardTileId[];
  clue?: string;
  events?: readonly [BoardEvent, BoardEvent];
};

export const necromanceOpeningBoardRules = {
  requiredClues: 2,
  firstSupplyRemnants: 1,
  tiles: {
    entry: { label: '王都の入口', siteId: 'D1_ENTRY', row: 0, x: 50, next: ['wolf'] },
    wolf: { label: '崩れた門', siteId: 'D1_ENTRY', row: 1, x: 50, next: ['refuge'] },
    refuge: { label: '石垣の陰', siteId: 'D1_SAFE', row: 2, x: 50, next: ['barracks', 'canal', 'wagon'] },
    barracks: { label: '兵舎跡', siteId: 'D1_SIDE_SHELL', row: 3, x: 18, next: ['bridge', 'chapel'], clue: '番所の通行札',
      events: [{ kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SHELL' }, { kind: 'SUPPLIES', label: '兵舎の備品箱' }] },
    canal: { label: '水路脇', siteId: 'D1_SIDE_WISP', row: 3, x: 50, next: ['chapel', 'cistern'], clue: '水門の開閉図',
      events: [{ kind: 'TALK', label: '親友が水の流れを指し、奥の門へ続いていると伝えた。' }, { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_WISP' }] },
    wagon: { label: '荷車置場', siteId: 'D1_STREET', row: 3, x: 82, next: ['cistern'], clue: '積荷の搬入路図',
      events: [{ kind: 'SUPPLIES', label: '荷車の補給袋' }, { kind: 'RECORD', label: '荷車が通った道を記録した。' }] },
    bridge: { label: '骨橋', siteId: 'D1_SIDE_SHELL', row: 4, x: 18, next: ['exit', 'deepest'],
      events: [{ kind: 'RECORD', label: '橋の下で旧街道の標を見つけた。' }, { kind: 'RECORD', label: '橋の下で旧街道の標を見つけた。' }] },
    chapel: { label: '礼拝堂跡', siteId: 'D1_STREET', row: 4, x: 50, next: ['exit', 'deepest'],
      events: [{ kind: 'RECORD', label: '崩れた鐘に残っていた刻印を記録した。' }, { kind: 'RECORD', label: '崩れた鐘に残っていた刻印を記録した。' }] },
    cistern: { label: '貯水槽', siteId: 'D1_STREET', row: 4, x: 82, next: ['exit', 'deepest'],
      events: [{ kind: 'SUPPLIES', label: '点検棚の備品箱' }, { kind: 'SUPPLIES', label: '点検棚の備品箱' }] },
    exit: { label: '街道出口', siteId: 'B0', row: 5, x: 31, next: [] },
    deepest: { label: '最奥', siteId: 'D1_GATE', row: 5, x: 69, next: [] },
  } satisfies Record<Exclude<OpeningBoardTileId, 'sluice' | 'armory' | 'road_side_path' | 'road_side_treasure' | 'road_elite_lair'>, Tile>,
} as const;

export const necromanceOpeningRequestRules = {
  id: 'NBQ_CANAL_RESCUE_1',
  title: '水路の救援',
  entryFrom: 'canal',
  tileId: 'sluice',
  tile: { label: '崩れた水門', siteId: 'D1_SIDE_WISP', row: 4, x: 62.5, next: ['exit', 'deepest'] } satisfies Tile,
  branchPositions: { bridge: 12.5, chapel: 37.5, sluice: 62.5, cistern: 87.5 },
  encounter: { id: 'NBO_ENCOUNTER_CANAL_RESCUE', siteId: 'D1_SIDE_WISP', speciesId: 'NRS_WOLF', rank: 'NORMAL',
    origin: 'ECOLOGICAL_MONSTER', eventId: null, once: false, requires: ['NBO_STREET_SURVEYED'], objective: 'RESCUE', hazard: 'NONE' },
} as const;

export const necromanceCanalRescueCombatRules = { hpBps: 12000, attackBps: 11000, firstAttackWindup: true } as const;

export const necromanceBarracksHuntRules = {
  id: 'NBQ_BARRACKS_HUNT_1',
  title: '兵舎跡の討伐',
  entryFrom: 'barracks',
  tileId: 'armory',
  tile: { label: '武器庫跡', siteId: 'D1_SIDE_SHELL', row: 4, x: 30, next: ['exit', 'deepest'] } satisfies Tile,
  encounter: { id: 'NBO_ENCOUNTER_BARRACKS_HUNT', siteId: 'D1_SIDE_SHELL', speciesId: 'NRS_SHELL', rank: 'NORMAL',
    origin: 'ECOLOGICAL_MONSTER', eventId: null, once: false, requires: ['NBO_STREET_SURVEYED'], objective: 'DEFEAT', hazard: 'NONE' },
  combat: { hpBps: 14000, attackBps: 11500, firstAttackWindup: true },
  brief: '兵舎跡の奥に、大きな甲殻の魔物が居座っている。',
  objectiveText: '武器庫跡にいる魔物を倒す。',
  completionText: '武器庫跡に居座っていた魔物を討伐した。',
} as const;

export const necromanceRoadSidepathRules = {
  id: 'NBQ_ROAD_SIDEPATH_1',
  areaId: 'COLLAPSED_ROAD' as const,
  boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
  kind: 'SIDEPATH' as const,
  title: '石垣の横道調査',
  recommendedLevel: 2,
  requires: { minSortie: 2 },
  entryFrom: 'refuge' as const,
  tileId: 'road_side_path' as const,
  tile: { label: '石垣の横道', siteId: 'D1_STREET', row: 3, x: 87.5, next: ['road_side_treasure'] } satisfies Tile,
  treasureTileId: 'road_side_treasure' as const,
  treasureTile: { label: '隠された薬箱', siteId: 'D1_STREET', row: 4, x: 87.5, next: ['exit', 'deepest'] } satisfies Tile,
  supply: { item: 'MEDICINE' as const, quantity: 1 },
  sidePathEvent: { kind: 'QUIET' as const, label: '石垣の陰に崩れた隙間が開いている。奥に薬箱の気配がある。' },
  treasureEvent: { kind: 'SUPPLIES' as const, label: '崩れた壁の奥から携行薬を見つけた。' },
  rewardXp: 30,
  brief: '石垣の陰の崩れた壁の先に、見過ごされていた横道があるらしい。',
  objectiveText: '石垣の陰から横道に入り、奥の薬箱を回収する。',
  completionText: '石垣の横道の奥で携行薬を回収し、調査を終えた。',
} as const;

export const necromanceSluiceEliteHuntRules = {
  id: 'NBQ_SLUICE_ELITE_HUNT_1',
  areaId: 'OLD_SLUICE' as const,
  boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
  kind: 'ELITE_HUNT' as const,
  title: '旧水門跡の強敵討伐',
  recommendedLevel: 5,
  requires: { previousRequest: 'NBQ_ROAD_SIDEPATH_1' },
  entryFrom: 'sluice_drain_walk' as const,
  tileId: 'sluice_elite_nest' as const,
  tile: { label: '腐食の溜まり', siteId: 'D1_SIDE_WISP' as OpeningSiteId, row: 4, x: 50, next: ['sluice_exit'] as readonly OldSluiceV3TileId[] },
  encounter: {
    id: 'NBO_ENCOUNTER_SLUICE_ELITE',
    label: '排水路の巨大粘体',
    level: 2,
    siteId: 'D1_SIDE_WISP' as OpeningSiteId,
    speciesId: 'NRS_SLIME',
    rank: 'ELITE' as const,
    origin: 'ECOLOGICAL_MONSTER' as const,
    eventId: null,
    once: false,
    requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[],
    objective: 'DEFEAT' as const,
    hazard: 'NONE' as const,
  },
  combat: { hpBps: 35000, attackBps: 16800, firstAttackWindup: true },
  rewardXp: 80,
  brief: '旧水門跡の水門管理廊の先に、巨大な腐食粘体が居座っている。',
  objectiveText: '腐食の溜まりにいる強敵を倒す。',
  completionText: '旧水門跡に居座っていた強敵の腐食粘体を討伐した。',
} as const;

export const necromanceRoadEliteHuntRules = {
  id: 'NBQ_ROAD_ELITE_HUNT_1',
  areaId: 'COLLAPSED_ROAD' as const,
  boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION,
  kind: 'ELITE_HUNT' as const,
  title: '崩落街道の強敵討伐',
  recommendedLevel: 5,
  requires: { previousRequest: 'NBQ_SLUICE_ELITE_HUNT_1', minSortie: 3 },
  entryFrom: 'wagon' as const,
  tileId: 'road_elite_lair' as const,
  tile: { label: '崩落の巣穴', siteId: 'D1_STREET', row: 4, x: 87.5, next: ['exit', 'deepest'] } satisfies Tile,
  encounter: {
    id: 'NBO_ENCOUNTER_ROAD_ELITE',
    label: '崩落街道の群長魔狼',
    level: 2,
    siteId: 'D1_STREET' as OpeningSiteId,
    speciesId: 'NRS_WOLF',
    rank: 'ELITE' as const,
    origin: 'ECOLOGICAL_MONSTER' as const,
    eventId: null,
    once: false,
    requires: ['NBO_STREET_SURVEYED'] as readonly string[],
    objective: 'DEFEAT' as const,
    hazard: 'NONE' as const,
  },
  combat: { hpBps: 40000, attackBps: 14000, firstAttackWindup: true },
  rewardXp: 80,
  brief: '荷車置場の奥に、ひときわ強い魔狼が縄張りを張っている。',
  objectiveText: '崩落の巣穴にいる強敵を倒す。',
  completionText: '崩落街道に縄張りを張っていた強敵の魔狼を討伐した。',
} as const;

export const necromanceSluiceSidepathRules = {
  id: 'NBQ_SLUICE_SIDEPATH_1',
  areaId: 'OLD_SLUICE' as const,
  boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
  kind: 'SIDEPATH' as const,
  title: '旧水門跡の横道調査',
  recommendedLevel: 6,
  requires: { previousRequest: 'NBQ_ROAD_ELITE_HUNT_1', minSortie: 4 },
  entryFrom: 'sluice_ditch' as const,
  tileId: 'sluice_side_path' as const,
  tile: { label: '側溝の横道', siteId: 'D1_SIDE_WISP' as OpeningSiteId, row: 4, x: 50, next: ['sluice_side_treasure'] as readonly OldSluiceV3TileId[] },
  treasureTileId: 'sluice_side_treasure' as const,
  treasureTile: { label: '沈んだ保管箱', siteId: 'D1_SIDE_WISP' as OpeningSiteId, row: 5, x: 40, next: ['sluice_exit'] as readonly OldSluiceV3TileId[] },
  supply: { item: 'REMNANT' as const, quantity: 1 },
  sidePathEvent: { kind: 'QUIET' as const, label: '乾いた側溝の壁に崩れた隙間がある。奥に古い保管箱が覗いている。' },
  treasureEvent: { kind: 'SUPPLIES' as const, label: '横道の奥の保管箱から研究残滓を回収した。' },
  rewardXp: 40,
  brief: '乾いた側溝の壁に、奥へ抜ける古い横道が隠されているらしい。',
  objectiveText: '乾いた側溝から横道に入り、奥の残滓を回収する。',
  completionText: '旧水門跡の横道の奥で研究残滓を回収し、調査を終えた。',
} as const;

export const necromanceGuardhouseSidepath1Rules = {
  id: "NBQ_GUARDHOUSE_SIDEPATH_1",
  areaId: "OLD_TOWN_GUARDHOUSE" as const,
  boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION,
  kind: "SIDEPATH" as const,
  title: "旧市街の番所の横道調査",
  recommendedLevel: 6,
  requires: { previousRequest: "NBQ_SLUICE_SIDEPATH_1", minSortie: 2 },
  entryFrom: "guardhouse_courtyard" as const,
  tileId: "guardhouse_side_path" as const,
  tile: { label: "番所の横道", siteId: "D1_SIDE_SHELL" as OpeningSiteId, row: 4, x: 35, next: ["guardhouse_side_treasure"] as readonly OldTownGuardhouseV2TileId[] },
  treasureTileId: "guardhouse_side_treasure" as const,
  treasureTile: { label: "隠された手当箱", siteId: "D1_SIDE_SHELL" as OpeningSiteId, row: 5, x: 35, next: ["guardhouse_aid_box"] as readonly OldTownGuardhouseV2TileId[] },
  supply: { item: "MEDICINE" as const, quantity: 1 },
  sidePathEvent: { kind: "QUIET" as const, label: "中庭の石垣の陰に崩れた隙間が開いている。奥に手当箱の気配がある。" },
  treasureEvent: { kind: "SUPPLIES" as const, label: "横道の奥の手当箱から携行薬を回収した。" },
  rewardXp: 40,
  brief: "旧市街の番所の中庭に、見過ごされていた横道があるらしい。",
  objectiveText: "番所の中庭から横道に入り、奥の手当箱を回収する。",
  completionText: "番所の横道の奥で携行薬を回収し、調査を終えた。",
} as const;

export const necromanceGuardhouseEliteHunt1Rules = {
  id: "NBQ_GUARDHOUSE_ELITE_HUNT_1",
  areaId: "OLD_TOWN_GUARDHOUSE" as const,
  boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION,
  kind: "ELITE_HUNT" as const,
  title: "旧市街の番所の強敵討伐",
  recommendedLevel: 7,
  requires: { previousRequest: "NBQ_GUARDHOUSE_SIDEPATH_1" },
  entryFrom: "guardhouse_stone_bench" as const,
  tileId: "guardhouse_elite_lair" as const,
  tile: { label: "番所の抜け穴", siteId: "D1_SIDE_SHELL" as OpeningSiteId, row: 5, x: 65, next: ["guardhouse_front"] as readonly OldTownGuardhouseV3TileId[] },
  encounter: {
    id: "NBO_ENCOUNTER_GUARDHOUSE_ELITE",
    label: "番所の骸骨剣士長",
    level: 3,
    siteId: "D1_SIDE_SHELL" as OpeningSiteId,
    speciesId: "NRS_SKELETON",
    rank: "ELITE" as const,
    origin: "ECOLOGICAL_MONSTER" as const,
    eventId: null,
    once: false,
    requires: ["NBO_FIRST_LOOP_RETURNED"] as readonly string[],
    objective: "DEFEAT" as const,
    hazard: "NONE" as const,
  },
  combat: { hpBps: 63000, attackBps: 17900, firstAttackWindup: true },
  rewardXp: 80,
  brief: "番所の石の腰掛けの奥に、ひときわ強い骸骨剣士が潜んでいる。",
  objectiveText: "番所の抜け穴にいる強敵を倒す。",
  completionText: "番所に潜んでいた強敵の骸骨剣士を討伐した。",
} as const;

export const necromanceBellTowerSidepath1Rules = {
  id: "NBQ_BELL_TOWER_SIDEPATH_1",
  areaId: "BELL_TOWER_RUINS" as const,
  boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION,
  kind: "SIDEPATH" as const,
  title: "鐘楼跡の横道調査",
  recommendedLevel: 7,
  requires: { previousRequest: "NBQ_GUARDHOUSE_ELITE_HUNT_1", minSortie: 2 },
  entryFrom: "c_front_store" as const,
  tileId: "bell_side_path" as const,
  tile: { label: "物置の裏手", siteId: "D1_SIDE_WISP" as OpeningSiteId, row: 8, x: 18, next: ["bell_side_treasure"] as readonly BellTowerRuinsV2TileId[] },
  treasureTileId: "bell_side_treasure" as const,
  treasureTile: { label: "鐘楼の古箱", siteId: "D1_SIDE_WISP" as OpeningSiteId, row: 9, x: 18, next: ["c_exit", "c_boss"] as readonly BellTowerRuinsV2TileId[] },
  supply: { item: "REMNANT" as const, quantity: 1 },
  sidePathEvent: { kind: "QUIET" as const, label: "表の物置の裏に崩れた隙間が開いている。奥に古い箱の気配がある。" },
  treasureEvent: { kind: "SUPPLIES" as const, label: "横道の奥の古箱から研究残滓を回収した。" },
  rewardXp: 50,
  brief: "鐘楼跡の表の物置の裏に、奥へ抜ける古い横道が隠されているらしい。",
  objectiveText: "表の物置から横道に入り、奥の残滓を回収する。",
  completionText: "鐘楼跡の横道の奥で研究残滓を回収し、調査を終えた。",
} as const;

export const openingBoardRequests = [
  { ...necromanceOpeningRequestRules, areaId: 'COLLAPSED_ROAD' as const, boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION,
    recommendedLevel: 2,
    brief: '崩落街道の水路に取り残された人がいる。',
    objectiveText: '避難者を守り、魔物を退ける。', completionText: '水門に取り残されていた人を救助した。' },
  { ...necromanceBarracksHuntRules, areaId: 'COLLAPSED_ROAD' as const, boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION,
    recommendedLevel: 3 },
  necromanceRoadSidepathRules,
  necromanceSluiceEliteHuntRules,
  necromanceRoadEliteHuntRules,
  necromanceSluiceSidepathRules,
  necromanceGuardhouseSidepath1Rules,
  necromanceGuardhouseEliteHunt1Rules,
  necromanceBellTowerSidepath1Rules,
] as const;
export type OpeningBoardRequest = typeof openingBoardRequests[number];
export type BossGuardTuning = {
  readonly reductionBps: number;
  readonly durationCounts: number;
  readonly intervalActions: number;
  readonly guardWait: number;
};
export type BossBreakTuning = {
  readonly thresholdMaxHpBps: number;
  readonly bindGaugeRatioBps: number;
  readonly bindGaugeDexScaleBps: number;
  readonly bindDelayBaseCounts: number;
  readonly guardAbsorbCapBps: number;
  readonly guardAbsorbCapHeavyBps: number;
  readonly guardPowerScale: number;
  readonly firstEncounterSpecial?: boolean;
};
export type OpeningEncounterTuning = {
  readonly hpBps: number;
  readonly attackBps: number;
  readonly finalHpBps?: number;
  readonly finalAttackBps?: number;
  readonly finalDefBps?: number;
  readonly firstAttackWindup?: boolean;
  readonly windupCounts?: number;
  readonly firstIntentTarget?: 'PROTAGONIST';
  readonly actionPattern?: readonly ('HEAVY' | 'ATTACK')[];
  readonly directAttackPowerBps?: number;
  readonly directAttackLabel?: string;
  readonly directAttackEffect?: 'slash' | 'claw' | 'blunt' | 'cleave';
  readonly frenzy?: import('./regions/editions.js').BossFrenzyOverride;
  readonly intentLabel?: string;
  readonly enemyGuard?: BossGuardTuning;
  readonly bossBreak?: BossBreakTuning;
};

export const openingBoardTiles: Readonly<Record<OpeningBoardTileId, Tile>> = {
  ...necromanceOpeningBoardRules.tiles,
  [necromanceOpeningRequestRules.tileId]: necromanceOpeningRequestRules.tile,
  [necromanceBarracksHuntRules.tileId]: necromanceBarracksHuntRules.tile,
  [necromanceRoadSidepathRules.tileId]: necromanceRoadSidepathRules.tile,
  [necromanceRoadSidepathRules.treasureTileId]: necromanceRoadSidepathRules.treasureTile,
  [necromanceRoadEliteHuntRules.tileId]: necromanceRoadEliteHuntRules.tile,
};

type OldSluiceTile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly OldSluiceTileId[];
};

export const necromanceOldSluiceAreaRules = {
  id: 'OLD_SLUICE',
  label: '旧水門跡',
  entrySiteId: 'D1_SIDE_WISP' as OpeningSiteId,
  entryTileId: 'sluice_entry' as OldSluiceTileId,
  exitTileId: 'sluice_exit' as OldSluiceTileId,
  bossTileId: 'sluice_boss' as OldSluiceTileId,
  requiresFact: 'NBO_FIRST_LOOP_RETURNED',
  tiles: {
    sluice_entry: { label: '入口', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['sluice_warehouse', 'sluice_patrol'] },
    sluice_warehouse: { label: '用具置場', siteId: 'D1_SIDE_WISP', row: 1, x: 25, next: ['sluice_exit'] },
    sluice_patrol: { label: '排水路', siteId: 'D1_SIDE_WISP', row: 1, x: 75, next: ['sluice_cabinet'] },
    sluice_cabinet: { label: '水路沿いの棚', siteId: 'D1_SIDE_WISP', row: 2, x: 75, next: ['sluice_exit', 'sluice_boss'] },
    sluice_exit: { label: '街道へ帰還', siteId: 'B0', row: 3, x: 25, next: [] },
    sluice_boss: { label: '旧水門の最奥', siteId: 'D1_SIDE_WISP', row: 3, x: 75, next: [] },
  } satisfies Record<OldSluiceTileId, OldSluiceTile>,
  events: {
    sluice_warehouse: { kind: 'SUPPLIES', label: '用具置場で強化に使える残滓を見つけた。' },
    sluice_patrol: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' },
    sluice_cabinet: { kind: 'SUPPLIES', label: '水路沿いの棚に携行薬が残っていた。' },
    sluice_boss: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' },
  } satisfies Partial<Record<OldSluiceTileId, DistrictEvent>>,
  supplies: {
    sluice_warehouse: { item: 'REMNANT', quantity: 1 },
    sluice_cabinet: { item: 'MEDICINE', quantity: 1 },
  } as const,
  encounters: {
    NBO_ENCOUNTER_SLUICE_WISP: {
      id: 'NBO_ENCOUNTER_SLUICE_WISP', label: '水路の怨霊', level: 2,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_WISP', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 11000, attackBps: 10400 },
    },
    NBO_ENCOUNTER_SLUICE_BOSS: {
      id: 'NBO_ENCOUNTER_SLUICE_BOSS', label: '水門の怨霊騎士', level: 2,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_WISP', rank: 'ELITE' as const,
      origin: 'UNKNOWN' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 12500, attackBps: 11200 },
    },
  },
} as const;

type OldSluiceV2Tile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly OldSluiceV2TileId[];
  requiredBattle?: boolean;
};

export const necromanceOldSluiceAreaRulesV2 = {
  id: 'OLD_SLUICE' as const,
  boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION,
  label: '旧水門跡',
  entrySiteId: 'D1_SIDE_WISP' as OpeningSiteId,
  entryTileId: 'sluice_entry' as OldSluiceV2TileId,
  exitTileId: 'sluice_exit' as OldSluiceV2TileId,
  bossTileId: 'sluice_boss' as OldSluiceV2TileId,
  requiresFact: 'NBO_FIRST_LOOP_RETURNED',
  tiles: {
    sluice_entry: { label: '入口', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['sluice_approach_west', 'sluice_approach_east'] },
    sluice_approach_west: { label: '資材搬入口', siteId: 'D1_SIDE_WISP', row: 1, x: 26, next: ['sluice_warehouse', 'sluice_shell_nest'] },
    sluice_approach_east: { label: '導水路の入口', siteId: 'D1_SIDE_WISP', row: 1, x: 74, next: ['sluice_shell_nest', 'sluice_patrol'] },
    sluice_warehouse: { label: '用具置場', siteId: 'D1_SIDE_WISP', row: 2, x: 18, next: ['sluice_ditch'] },
    sluice_shell_nest: { label: '堰の溜まり', siteId: 'D1_SIDE_WISP', row: 2, x: 50, next: ['sluice_ditch', 'sluice_drain_walk'], requiredBattle: true },
    sluice_patrol: { label: '排水路', siteId: 'D1_SIDE_WISP', row: 2, x: 82, next: ['sluice_drain_walk', 'sluice_intake'], requiredBattle: true },
    sluice_ditch: { label: '乾いた側溝', siteId: 'D1_SIDE_WISP', row: 3, x: 18, next: ['sluice_valve_room'] },
    sluice_drain_walk: { label: '水門管理廊', siteId: 'D1_SIDE_WISP', row: 3, x: 50, next: ['sluice_valve_room', 'sluice_cabinet'] },
    sluice_intake: { label: '取水塔の跡', siteId: 'D1_SIDE_WISP', row: 3, x: 82, next: ['sluice_cabinet'] },
    sluice_valve_room: { label: '止水弁室', siteId: 'D1_SIDE_WISP', row: 4, x: 25, next: ['sluice_exit'] },
    sluice_cabinet: { label: '水路沿いの棚', siteId: 'D1_SIDE_WISP', row: 4, x: 75, next: ['sluice_exit', 'sluice_sluicegate'] },
    sluice_sluicegate: { label: '大水門の制御室', siteId: 'D1_SIDE_WISP', row: 5, x: 75, next: ['sluice_exit', 'sluice_boss'] },
    sluice_exit: { label: '街道へ帰還', siteId: 'B0', row: 6, x: 25, next: [] },
    sluice_boss: { label: '旧水門の最奥', siteId: 'D1_SIDE_WISP', row: 6, x: 75, next: [] },
  } satisfies Record<OldSluiceV2TileId, OldSluiceV2Tile>,
  events: {
    sluice_approach_west: { kind: 'RECORD', label: '水門の補修資材を運んだ荷車跡が残っている。' },
    sluice_approach_east: { kind: 'TALK', label: '親友が低い水音に耳を澄ませ、奥に強い怨霊の気配があると告げた。' },
    sluice_warehouse: { kind: 'SUPPLIES', label: '用具置場で強化に使える残滓を見つけた。' },
    sluice_shell_nest: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_SHELL' },
    sluice_patrol: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_SLIME' },
    sluice_ditch: { kind: 'TALK', label: '親友が崩れた壁の隙間を見つめ、街道側へ抜けられる道を確認した。' },
    sluice_drain_walk: { kind: 'RECOVERY', label: '乾いた管理室で傷を手当てし、息を整えた。' },
    sluice_intake: { kind: 'SUPPLIES', label: '取水塔の制御盤から強化に使える残滓を回収した。' },
    sluice_valve_room: { kind: 'RECORD', label: '錆びた止水弁に王都の区画番号が刻まれていた。' },
    sluice_cabinet: { kind: 'SUPPLIES', label: '水路沿いの棚に携行薬が残っていた。' },
    sluice_sluicegate: { kind: 'RECORD', label: '大水門の鎖が断ち切られ、最奥の扉へ通じる道が開いている。' },
    sluice_boss: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_BOSS' },
  } satisfies Partial<Record<OldSluiceV2TileId, DistrictEvent>>,
  supplies: {
    sluice_warehouse: { item: 'REMNANT', quantity: 1 },
    sluice_intake: { item: 'REMNANT', quantity: 1 },
    sluice_cabinet: { item: 'MEDICINE', quantity: 1 },
  } as const,
  encounters: {
    NBO_ENCOUNTER_SLUICE_SHELL: {
      id: 'NBO_ENCOUNTER_SLUICE_SHELL', label: '堰の甲殻蟲', level: 1,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_SHELL', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10500, attackBps: 10000 },
    },
    NBO_ENCOUNTER_SLUICE_SLIME: {
      id: 'NBO_ENCOUNTER_SLUICE_SLIME', label: '水路の粘体', level: 2,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_SLIME', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10800, attackBps: 10200 },
    },
    ...necromanceOldSluiceAreaRules.encounters,
  },
} as const;

export const necromanceOldSluiceAreaRulesV3 = {
  ...necromanceOldSluiceAreaRulesV2,
  boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION,
  events: {
    ...necromanceOldSluiceAreaRulesV2.events,
    [necromanceSluiceEliteHuntRules.tileId]: { kind: 'BATTLE' as const, encounterId: necromanceSluiceEliteHuntRules.encounter.id },
    [necromanceSluiceSidepathRules.tileId]: necromanceSluiceSidepathRules.sidePathEvent,
    [necromanceSluiceSidepathRules.treasureTileId]: necromanceSluiceSidepathRules.treasureEvent,
  } satisfies Partial<Record<OldSluiceV3TileId, DistrictEvent>>,
  supplies: {
    ...necromanceOldSluiceAreaRulesV2.supplies,
    [necromanceSluiceSidepathRules.treasureTileId]: necromanceSluiceSidepathRules.supply,
  } as const,
  encounters: {
    ...necromanceOldSluiceAreaRulesV2.encounters,
    [necromanceSluiceEliteHuntRules.encounter.id]: {
      ...necromanceSluiceEliteHuntRules.encounter,
      combat: necromanceSluiceEliteHuntRules.combat,
    },
  },
} as const;

type OldTownGuardhouseTile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly OldTownGuardhouseTileId[];
  requiredBattle?: boolean;
};

export const necromanceOldTownGuardhouseAreaRules = {
  id: 'OLD_TOWN_GUARDHOUSE' as const,
  boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION,
  label: '旧市街の番所（仮）',
  entrySiteId: 'D1_SIDE_SHELL' as OpeningSiteId,
  entryTileId: 'guardhouse_entry' as OldTownGuardhouseTileId,
  exitTileId: 'guardhouse_exit' as OldTownGuardhouseTileId,
  bossTileId: 'guardhouse_boss' as OldTownGuardhouseTileId,
  requiresFact: 'NBO_FIRST_LOOP_RETURNED',
  requiresClearedAreaId: 'OLD_SLUICE' as const,
  tiles: {
    guardhouse_entry: { label: '入口', siteId: 'D1_SIDE_SHELL', row: 0, x: 50, next: ['guardhouse_tracks'] },
    guardhouse_tracks: { label: '足跡', siteId: 'D1_SIDE_SHELL', row: 1, x: 50, next: ['guardhouse_watchpost'] },
    guardhouse_watchpost: { label: '見張り場', siteId: 'D1_SIDE_SHELL', row: 2, x: 50, next: ['guardhouse_courtyard'], requiredBattle: true },
    guardhouse_courtyard: { label: '中庭', siteId: 'D1_SIDE_SHELL', row: 3, x: 50, next: ['guardhouse_loading_bay', 'guardhouse_stone_bench', 'guardhouse_narrow_alley'] },
    guardhouse_loading_bay: { label: '荷捌き場', siteId: 'D1_SIDE_SHELL', row: 4, x: 18, next: ['guardhouse_return_slope'] },
    guardhouse_stone_bench: { label: '石の腰掛け', siteId: 'D1_SIDE_SHELL', row: 4, x: 50, next: ['guardhouse_aid_box'] },
    guardhouse_narrow_alley: { label: '狭い通路', siteId: 'D1_SIDE_SHELL', row: 4, x: 82, next: ['guardhouse_locked_store'] },
    guardhouse_return_slope: { label: '帰り坂', siteId: 'D1_SIDE_SHELL', row: 5, x: 18, next: ['guardhouse_exit'] },
    guardhouse_aid_box: { label: '手当箱', siteId: 'D1_SIDE_SHELL', row: 5, x: 50, next: ['guardhouse_front'] },
    guardhouse_locked_store: { label: '施錠庫', siteId: 'D1_SIDE_SHELL', row: 5, x: 82, next: ['guardhouse_front'] },
    guardhouse_front: { label: '番所の前', siteId: 'D1_SIDE_SHELL', row: 6, x: 66, next: ['guardhouse_exit', 'guardhouse_boss'] },
    guardhouse_exit: { label: '帰還口', siteId: 'B0', row: 7, x: 25, next: [] },
    guardhouse_boss: { label: '番所の最奥', siteId: 'D1_SIDE_SHELL', row: 7, x: 75, next: [] },
  } satisfies Record<OldTownGuardhouseTileId, OldTownGuardhouseTile>,
  events: {
    guardhouse_tracks: { kind: 'RECORD', label: '石畳に新しい獣の足跡と、番所の巡回札が残っている。' },
    guardhouse_watchpost: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_GUARDHOUSE_WOLF' },
    guardhouse_courtyard: { kind: 'TALK', label: '親友が中庭の三つの道を見渡し、傷の具合に合わせて進路を選ぼうと促した。' },
    guardhouse_loading_bay: { kind: 'SUPPLIES', label: '荷捌き場の木箱から強化に使える残滓を見つけた。' },
    guardhouse_stone_bench: { kind: 'RECOVERY', label: '石の腰掛けで息を整え、傷を手当てした。' },
    guardhouse_narrow_alley: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_GUARDHOUSE_WISP' },
    guardhouse_return_slope: { kind: 'RECORD', label: '旧市街の外れへ下る帰り坂の道標を確かめた。' },
    guardhouse_aid_box: { kind: 'SUPPLIES', label: '番所の控え棚にあった手当箱から携行薬を回収した。' },
    guardhouse_locked_store: { kind: 'SUPPLIES', label: '施錠庫の棚から強化に使える残滓をまとめて回収した。' },
    guardhouse_front: { kind: 'RECORD', label: '重い鉄扉の先に甲殻の響きが聞こえる。挑むか、引き返すかを選べる。' },
    guardhouse_boss: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_GUARDHOUSE_BOSS' },
  } satisfies Partial<Record<OldTownGuardhouseTileId, DistrictEvent>>,
  supplies: {
    guardhouse_loading_bay: { item: 'REMNANT', quantity: 1 },
    guardhouse_aid_box: { item: 'MEDICINE', quantity: 1 },
    guardhouse_locked_store: { item: 'REMNANT', quantity: 2 },
  } as const,
  encounters: {
    NBO_ENCOUNTER_GUARDHOUSE_WOLF: {
      id: 'NBO_ENCOUNTER_GUARDHOUSE_WOLF', label: '見張り場の狼獣', level: 2,
      siteId: 'D1_SIDE_SHELL' as OpeningSiteId, speciesId: 'NRS_WOLF', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 12200, attackBps: 11200 },
    },
    NBO_ENCOUNTER_GUARDHOUSE_WISP: {
      id: 'NBO_ENCOUNTER_GUARDHOUSE_WISP', label: '番所通路の骸骨剣士', level: 3,
      siteId: 'D1_SIDE_SHELL' as OpeningSiteId, speciesId: 'NRS_SKELETON', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 11800, attackBps: 11400 },
    },
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: {
      id: 'NBO_ENCOUNTER_GUARDHOUSE_BOSS', label: '番所の重殻蟲', level: 3,
      siteId: 'D1_SIDE_SHELL' as OpeningSiteId, speciesId: 'NRS_SHELL', rank: 'ELITE' as const,
      origin: 'UNKNOWN' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 13400, attackBps: 11500 },
    },
  },
} as const;

export const necromanceOldTownGuardhouseAreaRulesV2 = {
  ...necromanceOldTownGuardhouseAreaRules,
  boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION,
  tiles: {
    ...necromanceOldTownGuardhouseAreaRules.tiles,
    guardhouse_courtyard: {
      ...necromanceOldTownGuardhouseAreaRules.tiles.guardhouse_courtyard,
      next: [...necromanceOldTownGuardhouseAreaRules.tiles.guardhouse_courtyard.next, necromanceGuardhouseSidepath1Rules.tileId] as readonly OldTownGuardhouseV2TileId[],
    },
    [necromanceGuardhouseSidepath1Rules.tileId]: necromanceGuardhouseSidepath1Rules.tile,
    [necromanceGuardhouseSidepath1Rules.treasureTileId]: necromanceGuardhouseSidepath1Rules.treasureTile,
  } satisfies Record<OldTownGuardhouseV2TileId, Omit<OldTownGuardhouseTile, 'next'> & { readonly next: readonly OldTownGuardhouseV2TileId[] }>,
  events: {
    ...necromanceOldTownGuardhouseAreaRules.events,
    [necromanceGuardhouseSidepath1Rules.tileId]: necromanceGuardhouseSidepath1Rules.sidePathEvent,
    [necromanceGuardhouseSidepath1Rules.treasureTileId]: necromanceGuardhouseSidepath1Rules.treasureEvent,
  } satisfies Partial<Record<OldTownGuardhouseV2TileId, DistrictEvent>>,
  supplies: {
    ...necromanceOldTownGuardhouseAreaRules.supplies,
    [necromanceGuardhouseSidepath1Rules.treasureTileId]: necromanceGuardhouseSidepath1Rules.supply,
  } as const,
} as const;

export const necromanceOldTownGuardhouseAreaRulesV3 = {
  ...necromanceOldTownGuardhouseAreaRulesV2,
  boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION,
  tiles: {
    ...necromanceOldTownGuardhouseAreaRulesV2.tiles,
    guardhouse_stone_bench: {
      ...necromanceOldTownGuardhouseAreaRulesV2.tiles.guardhouse_stone_bench,
      next: [...necromanceOldTownGuardhouseAreaRulesV2.tiles.guardhouse_stone_bench.next, necromanceGuardhouseEliteHunt1Rules.tileId] as readonly OldTownGuardhouseV3TileId[],
    },
    [necromanceGuardhouseEliteHunt1Rules.tileId]: necromanceGuardhouseEliteHunt1Rules.tile,
  } satisfies Record<OldTownGuardhouseV3TileId, Omit<OldTownGuardhouseTile, 'next'> & { readonly next: readonly OldTownGuardhouseV3TileId[] }>,
  events: {
    ...necromanceOldTownGuardhouseAreaRulesV2.events,
    [necromanceGuardhouseEliteHunt1Rules.tileId]: { kind: 'BATTLE' as const, encounterId: necromanceGuardhouseEliteHunt1Rules.encounter.id },
  } satisfies Partial<Record<OldTownGuardhouseV3TileId, DistrictEvent>>,
  encounters: {
    ...necromanceOldTownGuardhouseAreaRulesV2.encounters,
    [necromanceGuardhouseEliteHunt1Rules.encounter.id]: {
      ...necromanceGuardhouseEliteHunt1Rules.encounter,
      combat: necromanceGuardhouseEliteHunt1Rules.combat,
    },
  },
} as const;

export const isCollapsedRoadBoardVersion = (value: unknown): value is CollapsedRoadBoardVersion =>
  value === NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION || value === NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION;

export const isOldSluiceBoardVersion = (value: unknown): value is OldSluiceBoardVersion =>
  value === NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION ||
  value === NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION ||
  value === NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION;

export function oldSluiceAreaRulesFor(boardVersion: OldSluiceBoardVersion) {
  if (boardVersion === NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION) return necromanceOldSluiceAreaRulesV3;
  return boardVersion === NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION ? necromanceOldSluiceAreaRulesV2 : necromanceOldSluiceAreaRules;
}

export const isOldTownGuardhouseBoardVersion = (value: unknown): value is OldTownGuardhouseBoardVersion =>
  value === NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION ||
  value === NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION ||
  value === NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION;

export function oldTownGuardhouseAreaRulesFor(boardVersion: OldTownGuardhouseBoardVersion) {
  if (boardVersion === NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V3_VERSION) return necromanceOldTownGuardhouseAreaRulesV3;
  if (boardVersion === NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V2_VERSION) return necromanceOldTownGuardhouseAreaRulesV2;
  return necromanceOldTownGuardhouseAreaRules;
}

export function isOldSluiceEncounterId(id: string): boolean {
  return Object.hasOwn(necromanceOldSluiceAreaRulesV3.encounters, id);
}

export function isOldTownGuardhouseEncounterId(id: string): boolean {
  return Object.hasOwn(necromanceOldTownGuardhouseAreaRulesV3.encounters, id);
}

export const NECROMANCE_BELL_TOWER_MIDBOSS_VERSION = 'NB-TRIAL-BELL-MIDBOSS-1.0.0' as const;

export const necromanceBellTowerMidbossRules = {
  version: NECROMANCE_BELL_TOWER_MIDBOSS_VERSION,
  areaLabel: '鐘楼跡（仮）',
  encounter: {
    id: 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS',
    label: '鐘守の怨霊（仮）',
    level: 4,
    siteId: 'D1_SIDE_WISP' as OpeningSiteId,
    speciesId: 'NRS_WISP',
    rank: 'ELITE' as const,
    origin: 'UNKNOWN' as const,
    eventId: null,
    once: false,
    requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[],
    objective: 'DEFEAT' as const,
    hazard: 'NONE' as const,
    enemyInitiative: true,
    combat: {
      hpBps: 16000,
      attackBps: 11000,
      firstAttackWindup: true,
      windupCounts: 14,
      firstIntentTarget: 'PROTAGONIST' as const,
      actionPattern: ['HEAVY', 'HEAVY', 'ATTACK'] as const,
      intentLabel: '鐘撃',
    } satisfies OpeningEncounterTuning,
  },
} as const;

export function isBellTowerMidbossEncounterId(id: string): boolean {
  return id === necromanceBellTowerMidbossRules.encounter.id;
}

type BellTowerRuinsUnlockCondition =
  | { readonly kind: 'KEY'; readonly keyId: string }
  | { readonly kind: 'CLUES'; readonly count: number };

type BellTowerRuinsTile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly BellTowerRuinsTileId[];
  requiredBattle?: boolean;
  grantsKey?: string;
  grantsClue?: string;
  unlockCondition?: BellTowerRuinsUnlockCondition;
};

export const necromanceBellTowerRuinsAreaRules = {
  id: 'BELL_TOWER_RUINS' as const,
  boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION,
  label: '鐘楼跡（仮）',
  entrySiteId: 'D1_SIDE_WISP' as OpeningSiteId,
  entryTileId: 'c_entry' as BellTowerRuinsTileId,
  exitTileId: 'c_exit' as BellTowerRuinsTileId,
  bossTileId: 'c_boss' as BellTowerRuinsTileId,
  requiresFact: 'NBO_FIRST_LOOP_RETURNED',
  requiresClearedAreaId: 'OLD_TOWN_GUARDHOUSE' as const,
  requiredClues: 3,
  clueLabels: {
    BELL_PLAQUE_1: '鐘の銘板・一',
    BELL_PLAQUE_2: '鐘の銘板・二',
    BELL_PLAQUE_3: '鐘の銘板・三',
  } as const,
  keyLabels: {
    BELL_BACK_KEY: '裏口の鍵',
  } as const,
  tiles: {
    c_entry: { label: '入口', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['c_approach'] },
    c_approach: { label: '参道', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['c_front_gate'] },
    c_front_gate: { label: '表門の甲殻蟲', siteId: 'D1_SIDE_WISP', row: 2, x: 50, next: ['c_plaque1', 'c_aidbox', 'c_shed'], requiredBattle: true, grantsKey: 'BELL_BACK_KEY' },
    c_plaque1: { label: '鐘の銘板・一', siteId: 'D1_SIDE_WISP', row: 3, x: 25, next: ['c_mid_plaza'], grantsClue: 'BELL_PLAQUE_1' },
    c_aidbox: { label: '手当箱', siteId: 'D1_SIDE_WISP', row: 3, x: 55, next: ['c_mid_plaza'] },
    c_shed: { label: '麓の小屋', siteId: 'D1_SIDE_WISP', row: 3, x: 85, next: ['c_slope'] },
    c_slope: { label: '帰り坂', siteId: 'D1_SIDE_WISP', row: 4, x: 90, next: ['c_exit'] },
    c_mid_plaza: { label: '中層の広場', siteId: 'D1_SIDE_WISP', row: 4, x: 50, next: ['c_front_landing', 'c_back_entrance'] },
    c_front_landing: { label: '表の踊り場', siteId: 'D1_SIDE_WISP', row: 5, x: 18, next: ['c_plaque3'] },
    c_plaque3: { label: '鐘の銘板・三', siteId: 'D1_SIDE_WISP', row: 6, x: 18, next: ['c_front_store'], grantsClue: 'BELL_PLAQUE_3' },
    c_front_store: { label: '表の物置', siteId: 'D1_SIDE_WISP', row: 7, x: 18, next: ['c_top_front'] },
    c_back_entrance: { label: '裏口', siteId: 'D1_SIDE_WISP', row: 5, x: 82, next: ['c_back_plaque2'], unlockCondition: { kind: 'KEY', keyId: 'BELL_BACK_KEY' } },
    c_back_plaque2: { label: '銘板を守る怨霊', siteId: 'D1_SIDE_WISP', row: 6, x: 82, next: ['c_back_ossuary'], grantsClue: 'BELL_PLAQUE_2' },
    c_back_ossuary: { label: '裏の納骨堂', siteId: 'D1_SIDE_WISP', row: 8, x: 82, next: ['c_top_front'] },
    c_top_front: { label: '最上階の前', siteId: 'D1_SIDE_WISP', row: 9, x: 50, next: ['c_exit', 'c_boss'] },
    c_exit: { label: '帰還口', siteId: 'B0', row: 10, x: 25, next: [] },
    c_boss: { label: '鐘楼の頂上', siteId: 'D1_SIDE_WISP', row: 10, x: 75, next: [], unlockCondition: { kind: 'CLUES', count: 3 } },
  } satisfies Record<BellTowerRuinsTileId, BellTowerRuinsTile>,
  events: {
    c_approach: { kind: 'TALK', label: '親友が崩れた鐘楼を見上げ、表と裏の道を辿れば頂上の気配に迫れると告げた。' },
    c_front_gate: { kind: 'BATTLE', encounterId: 'ENC_BELL_SHELL' },
    c_plaque1: { kind: 'RECORD', label: '表門脇に掲げられた第一の銘板を読み取った。' },
    c_aidbox: { kind: 'SUPPLIES', label: '参道脇の控え棚にあった手当箱から携行薬を回収した。' },
    c_shed: { kind: 'SUPPLIES', label: '麓の物置小屋から強化に使える残滓を見つけた。' },
    c_slope: { kind: 'RECORD', label: '鐘楼の麓から拠点側へ下る帰り坂の道標を確かめた。' },
    c_mid_plaza: { kind: 'RECORD', label: '中層の広場から表の階段と裏口の扉が見渡せる。' },
    c_front_landing: { kind: 'RECOVERY', label: '風の抜ける表の踊り場で息を整え、傷を手当てした。' },
    c_plaque3: { kind: 'RECORD', label: '表階段の壁に嵌め込まれた第三の銘板を読み取った。' },
    c_front_store: { kind: 'SUPPLIES', label: '表の物置の棚から強化に使える残滓を回収した。' },
    c_back_entrance: { kind: 'QUIET', label: '表門で得た鍵で裏口の錠を外し、暗い裏階段へ足を踏み入れた。' },
    c_back_plaque2: { kind: 'BATTLE', encounterId: 'ENC_BELL_WISP' },
    c_back_ossuary: { kind: 'SUPPLIES', label: '裏の納骨堂の石棚から強化に使える残滓をまとめて回収した。' },
    c_top_front: { kind: 'RECORD', label: '最上階の扉に三つの銘板を刻む窪みがある。頂上から重い鐘の気配が伝わる。' },
    c_boss: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS' },
  } satisfies Partial<Record<BellTowerRuinsTileId, DistrictEvent>>,
  supplies: {
    c_aidbox: { item: 'MEDICINE', quantity: 1 },
    c_shed: { item: 'REMNANT', quantity: 1 },
    c_front_store: { item: 'REMNANT', quantity: 1 },
    c_back_ossuary: { item: 'REMNANT', quantity: 2 },
  } as const,
  encounters: {
    ENC_BELL_SHELL: {
      id: 'ENC_BELL_SHELL', label: '鐘門の甲殻蟲', level: 3,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_SHELL', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 12600, attackBps: 11600 },
    },
    ENC_BELL_WISP: {
      id: 'ENC_BELL_WISP', label: '回廊の重装鎧', level: 3,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_ARMOR', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 13400, attackBps: 12000 },
    },
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: necromanceBellTowerMidbossRules.encounter,
  },
} as const;

export const necromanceBellTowerRuinsAreaRulesV2 = {
  ...necromanceBellTowerRuinsAreaRules,
  boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION,
  tiles: {
    ...necromanceBellTowerRuinsAreaRules.tiles,
    c_front_store: {
      ...necromanceBellTowerRuinsAreaRules.tiles.c_front_store,
      next: [...necromanceBellTowerRuinsAreaRules.tiles.c_front_store.next, necromanceBellTowerSidepath1Rules.tileId] as readonly BellTowerRuinsV2TileId[],
    },
    [necromanceBellTowerSidepath1Rules.tileId]: necromanceBellTowerSidepath1Rules.tile,
    [necromanceBellTowerSidepath1Rules.treasureTileId]: necromanceBellTowerSidepath1Rules.treasureTile,
  } satisfies Record<BellTowerRuinsV2TileId, Omit<BellTowerRuinsTile, 'next'> & { readonly next: readonly BellTowerRuinsV2TileId[] }>,
  events: {
    ...necromanceBellTowerRuinsAreaRules.events,
    [necromanceBellTowerSidepath1Rules.tileId]: necromanceBellTowerSidepath1Rules.sidePathEvent,
    [necromanceBellTowerSidepath1Rules.treasureTileId]: necromanceBellTowerSidepath1Rules.treasureEvent,
  } satisfies Partial<Record<BellTowerRuinsV2TileId, DistrictEvent>>,
  supplies: {
    ...necromanceBellTowerRuinsAreaRules.supplies,
    [necromanceBellTowerSidepath1Rules.treasureTileId]: necromanceBellTowerSidepath1Rules.supply,
  } as const,
} as const;

export const isBellTowerRuinsBoardVersion = (value: unknown): value is BellTowerRuinsBoardVersion =>
  value === NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION ||
  value === NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION;

export function bellTowerRuinsAreaRulesFor(boardVersion: BellTowerRuinsBoardVersion) {
  if (boardVersion === NECROMANCE_BELL_TOWER_RUINS_BOARD_V2_VERSION) return necromanceBellTowerRuinsAreaRulesV2;
  return necromanceBellTowerRuinsAreaRules;
}

export function isBellTowerRuinsEncounterId(id: string): boolean {
  return Object.hasOwn(necromanceBellTowerRuinsAreaRulesV2.encounters, id);
}

type CollapsedBarracksTile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly CollapsedBarracksTileId[];
  requiredBattle?: boolean;
  grantsClue?: string;
  unlockCondition?: BellTowerRuinsUnlockCondition;
};

export const necromanceCollapsedBarracksAreaRules = {
  id: 'COLLAPSED_BARRACKS' as const,
  boardVersion: NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION,
  label: '崩れた兵舎',
  entrySiteId: 'D1_SIDE_SHELL' as OpeningSiteId,
  entryTileId: 'barracks_entry' as CollapsedBarracksTileId,
  exitTileId: 'barracks_exit' as CollapsedBarracksTileId,
  bossTileId: 'barracks_boss' as CollapsedBarracksTileId,
  requiresFact: 'NBO_FIRST_LOOP_RETURNED',
  requiresClearedAreaId: 'BELL_TOWER_RUINS' as const,
  requiredClues: 2,
  clueLabels: {
    BARRACKS_DUTY_ROSTER: '警備当番表',
    BARRACKS_CAPTAIN_POST: '隊長詰所の印',
  } as const,
  tiles: {
    barracks_entry: { label: '入口', siteId: 'D1_SIDE_SHELL', row: 0, x: 50, next: ['barracks_survey'] },
    barracks_survey: { label: '兵舎の配置図', siteId: 'D1_SIDE_SHELL', row: 1, x: 50, next: ['barracks_side', 'barracks_fight'] },
    barracks_side: { label: '崩れた営倉', siteId: 'D1_SIDE_SHELL', row: 2, x: 20, next: ['barracks_material'] },
    barracks_material: { label: '武具棚', siteId: 'D1_SIDE_SHELL', row: 3, x: 20, next: ['barracks_exit'] },
    barracks_fight: { label: '犬舎の魔狼', siteId: 'D1_SIDE_SHELL', row: 2, x: 65, next: ['barracks_trace'], requiredBattle: true },
    barracks_trace: { label: '警備当番表', siteId: 'D1_SIDE_SHELL', row: 3, x: 65, next: ['barracks_med', 'barracks_direct'], grantsClue: 'BARRACKS_DUTY_ROSTER' },
    barracks_med: { label: '衛生兵の箱', siteId: 'D1_SIDE_SHELL', row: 4, x: 30, next: ['barracks_rest', 'barracks_exit'] },
    barracks_rest: { label: '裏手の退避所', siteId: 'D1_SIDE_SHELL', row: 5, x: 30, next: ['barracks_rear'] },
    barracks_rear: { label: '裏口の骸骨兵', siteId: 'D1_SIDE_SHELL', row: 6, x: 30, next: ['barracks_gate'] },
    barracks_direct: { label: '練兵場の骸骨兵', siteId: 'D1_SIDE_SHELL', row: 4, x: 80, next: ['barracks_banner'] },
    barracks_banner: { label: '軍旗の跡', siteId: 'D1_SIDE_SHELL', row: 6, x: 80, next: ['barracks_gate'] },
    barracks_gate: { label: '隊長詰所前', siteId: 'D1_SIDE_SHELL', row: 7, x: 50, next: ['barracks_boss', 'barracks_exit'], grantsClue: 'BARRACKS_CAPTAIN_POST' },
    barracks_boss: { label: '兵舎の骸骨隊長', siteId: 'D1_SIDE_SHELL', row: 8, x: 50, next: ['barracks_exit'], unlockCondition: { kind: 'CLUES', count: 2 } },
    barracks_exit: { label: '帰還口', siteId: 'B0', row: 9, x: 50, next: [] },
  } satisfies Record<CollapsedBarracksTileId, CollapsedBarracksTile>,
  events: {
    barracks_survey: { kind: 'RECORD', label: '兵舎の配置図から営倉の棚と犬舎の位置を確かめた。' },
    barracks_side: { kind: 'QUIET', label: '崩れた営倉は静まり返っている。' },
    barracks_material: { kind: 'SUPPLIES', label: '武具棚から強化に使える残滓を見つけた。' },
    barracks_fight: { kind: 'BATTLE', encounterId: 'ENC_BARRACKS_WOLF' },
    barracks_trace: { kind: 'RECORD', label: '警備当番表から詰所へ続く見回り経路を読み取った。' },
    barracks_med: { kind: 'SUPPLIES', label: '衛生兵の箱から携行薬を回収した。' },
    barracks_rest: { kind: 'RECOVERY', label: '裏手の退避所で息を整え、傷を手当てした。' },
    barracks_rear: { kind: 'BATTLE', encounterId: 'ENC_BARRACKS_REAR_SKELETON' },
    barracks_direct: { kind: 'BATTLE', encounterId: 'ENC_BARRACKS_DIRECT_SKELETON' },
    barracks_banner: { kind: 'RECORD', label: '裂けた軍旗の跡に隊列の配置が刻まれている。' },
    barracks_gate: { kind: 'RECORD', label: '隊長詰所前の扉に部隊の印が残る。奥に強い骸骨の気配がある。' },
    barracks_boss: { kind: 'BATTLE', encounterId: 'ENC_BARRACKS_BOSS' },
  } satisfies Partial<Record<CollapsedBarracksTileId, DistrictEvent>>,
  supplies: {
    barracks_material: { item: 'REMNANT', quantity: 1 },
    barracks_med: { item: 'MEDICINE', quantity: 1 },
  } as const,
  encounters: {
    ENC_BARRACKS_WOLF: {
      id: 'ENC_BARRACKS_WOLF', label: '犬舎の魔狼', level: 4,
      siteId: 'D1_SIDE_SHELL' as OpeningSiteId, speciesId: 'NRS_WOLF', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10000, attackBps: 10000 },
    },
    ENC_BARRACKS_REAR_SKELETON: {
      id: 'ENC_BARRACKS_REAR_SKELETON', label: '裏口の骸骨兵', level: 4,
      siteId: 'D1_SIDE_SHELL' as OpeningSiteId, speciesId: 'NRS_SKELETON', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10000, attackBps: 10000 },
    },
    ENC_BARRACKS_DIRECT_SKELETON: {
      id: 'ENC_BARRACKS_DIRECT_SKELETON', label: '練兵場の骸骨兵', level: 4,
      siteId: 'D1_SIDE_SHELL' as OpeningSiteId, speciesId: 'NRS_SKELETON', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10000, attackBps: 10000 },
    },
    ENC_BARRACKS_BOSS: {
      id: 'ENC_BARRACKS_BOSS', label: '兵舎の骸骨隊長', level: 5,
      siteId: 'D1_SIDE_SHELL' as OpeningSiteId, speciesId: 'NRS_SKELETON', rank: 'ELITE' as const,
      origin: 'UNKNOWN' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 15000, attackBps: 12100 },
    },
  },
} as const;

export const isCollapsedBarracksBoardVersion = (value: unknown): value is CollapsedBarracksBoardVersion =>
  value === NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION;

export function collapsedBarracksAreaRulesFor(_boardVersion: CollapsedBarracksBoardVersion) {
  return necromanceCollapsedBarracksAreaRules;
}

export function isCollapsedBarracksEncounterId(id: string): boolean {
  return Object.hasOwn(necromanceCollapsedBarracksAreaRules.encounters, id);
}

type InnerOssuaryTile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly InnerOssuaryTileId[];
  requiredBattle?: boolean;
  grantsClue?: string;
  unlockCondition?: BellTowerRuinsUnlockCondition;
};

export const necromanceInnerOssuaryAreaRules = {
  id: 'INNER_OSSUARY' as const,
  boardVersion: NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION,
  label: '王都内郭の納骨路',
  entrySiteId: 'D1_SIDE_WISP' as OpeningSiteId,
  entryTileId: 'ossuary_entry' as InnerOssuaryTileId,
  exitTileId: 'ossuary_exit' as InnerOssuaryTileId,
  bossTileId: 'ossuary_boss' as InnerOssuaryTileId,
  requiresFact: 'NBO_FIRST_LOOP_RETURNED',
  requiresClearedAreaId: 'COLLAPSED_BARRACKS' as const,
  requiredClues: 2,
  clueLabels: {
    OSSUARY_INSCRIPTION: '送り路の刻印',
    OSSUARY_GATE_SEAL: '閉じた納骨門の印',
  } as const,
  tiles: {
    ossuary_entry: { label: '入口', siteId: 'D1_SIDE_WISP', row: 0, x: 50, next: ['ossuary_survey'] },
    ossuary_survey: { label: '納骨路の案内板', siteId: 'D1_SIDE_WISP', row: 1, x: 50, next: ['ossuary_side', 'ossuary_fight'] },
    ossuary_side: { label: '石棺の脇道', siteId: 'D1_SIDE_WISP', row: 2, x: 20, next: ['ossuary_material'] },
    ossuary_material: { label: '副葬具棚', siteId: 'D1_SIDE_WISP', row: 3, x: 20, next: ['ossuary_exit'] },
    ossuary_fight: { label: '灯列の怨霊', siteId: 'D1_SIDE_WISP', row: 2, x: 65, next: ['ossuary_trace'], requiredBattle: true },
    ossuary_trace: { label: '送り路の刻印', siteId: 'D1_SIDE_WISP', row: 3, x: 65, next: ['ossuary_med', 'ossuary_direct'], grantsClue: 'OSSUARY_INSCRIPTION' },
    ossuary_med: { label: '備蓄の薬箱', siteId: 'D1_SIDE_WISP', row: 4, x: 30, next: ['ossuary_rest', 'ossuary_exit'] },
    ossuary_rest: { label: '巡礼者の休息所', siteId: 'D1_SIDE_WISP', row: 5, x: 30, next: ['ossuary_rear'] },
    ossuary_rear: { label: '補給路の甲殻蟲', siteId: 'D1_SIDE_WISP', row: 6, x: 30, next: ['ossuary_gate'] },
    ossuary_direct: { label: '正面の甲殻蟲', siteId: 'D1_SIDE_WISP', row: 4, x: 80, next: ['ossuary_ward'] },
    ossuary_ward: { label: '壁龕の怨霊', siteId: 'D1_SIDE_WISP', row: 5, x: 80, next: ['ossuary_banner'] },
    ossuary_banner: { label: '内郭の墓標', siteId: 'D1_SIDE_WISP', row: 6, x: 80, next: ['ossuary_gate'] },
    ossuary_gate: { label: '閉じた納骨門', siteId: 'D1_SIDE_WISP', row: 7, x: 50, next: ['ossuary_boss', 'ossuary_exit'], grantsClue: 'OSSUARY_GATE_SEAL' },
    ossuary_boss: { label: '納骨路の重殻蟲', siteId: 'D1_SIDE_WISP', row: 8, x: 50, next: ['ossuary_exit'], unlockCondition: { kind: 'CLUES', count: 2 } },
    ossuary_exit: { label: '帰還口', siteId: 'B0', row: 9, x: 50, next: [] },
  } satisfies Record<InnerOssuaryTileId, InnerOssuaryTile>,
  events: {
    ossuary_survey: { kind: 'RECORD', label: '納骨路の案内板に石棺の脇道と灯列の位置が刻まれている。' },
    ossuary_side: { kind: 'QUIET', label: '石棺の脇道はひっそりと静まり返っている。' },
    ossuary_material: { kind: 'SUPPLIES', label: '副葬具棚から強化に使える残滓を見つけた。' },
    ossuary_fight: { kind: 'BATTLE', encounterId: 'ENC_OSSUARY_WISP' },
    ossuary_trace: { kind: 'RECORD', label: '送り路の刻印から納骨門へ至る道筋を読み取った。' },
    ossuary_med: { kind: 'SUPPLIES', label: '備蓄の薬箱から携行薬を回収した。' },
    ossuary_rest: { kind: 'RECOVERY', label: '巡礼者の休息所で息を整え、傷を手当てした。' },
    ossuary_rear: { kind: 'BATTLE', encounterId: 'ENC_OSSUARY_REAR_SHELL' },
    ossuary_direct: { kind: 'BATTLE', encounterId: 'ENC_OSSUARY_DIRECT_SHELL' },
    ossuary_ward: { kind: 'BATTLE', encounterId: 'ENC_OSSUARY_WARD_WISP' },
    ossuary_banner: { kind: 'RECORD', label: '内郭の墓標に旧王都の守護記録が残されている。' },
    ossuary_gate: { kind: 'RECORD', label: '閉じた納骨門の印を確かめた。奥から重い甲殻の気配が伝わる。' },
    ossuary_boss: { kind: 'BATTLE', encounterId: 'ENC_OSSUARY_BOSS' },
  } satisfies Partial<Record<InnerOssuaryTileId, DistrictEvent>>,
  supplies: {
    ossuary_material: { item: 'REMNANT', quantity: 1 },
    ossuary_med: { item: 'MEDICINE', quantity: 1 },
  } as const,
  encounters: {
    ENC_OSSUARY_WISP: {
      id: 'ENC_OSSUARY_WISP', label: '灯列の怨霊', level: 5,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_WISP', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10000, attackBps: 10000 },
    },
    ENC_OSSUARY_REAR_SHELL: {
      id: 'ENC_OSSUARY_REAR_SHELL', label: '補給路の甲殻蟲', level: 5,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_SHELL', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10000, attackBps: 10000 },
    },
    ENC_OSSUARY_DIRECT_SHELL: {
      id: 'ENC_OSSUARY_DIRECT_SHELL', label: '正面の甲殻蟲', level: 5,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_SHELL', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10000, attackBps: 10000 },
    },
    ENC_OSSUARY_WARD_WISP: {
      id: 'ENC_OSSUARY_WARD_WISP', label: '壁龕の怨霊', level: 5,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_WISP', rank: 'NORMAL' as const,
      origin: 'ECOLOGICAL_MONSTER' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 10000, attackBps: 10000 },
    },
    ENC_OSSUARY_BOSS: {
      id: 'ENC_OSSUARY_BOSS', label: '納骨路の重殻蟲', level: 6,
      siteId: 'D1_SIDE_WISP' as OpeningSiteId, speciesId: 'NRS_SHELL', rank: 'ELITE' as const,
      origin: 'UNKNOWN' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 15500, attackBps: 12500 },
    },
  },
} as const;

export const isInnerOssuaryBoardVersion = (value: unknown): value is InnerOssuaryBoardVersion =>
  value === NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION;

export function innerOssuaryAreaRulesFor(_boardVersion: InnerOssuaryBoardVersion) {
  return necromanceInnerOssuaryAreaRules;
}

export function isInnerOssuaryEncounterId(id: string): boolean {
  return Object.hasOwn(necromanceInnerOssuaryAreaRules.encounters, id);
}

type ExecutionHallTile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly ExecutionHallTileId[];
  grantsKey?: string;
  unlockCondition?: BellTowerRuinsUnlockCondition;
};

export const necromanceExecutionHallAreaRules = {
  id: 'EXECUTION_HALL' as const,
  boardVersion: NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION,
  label: '執行の間',
  regionId: 'NR_FALLEN_CAPITAL' as const,
  regionLabel: '陥没した王都',
  entrySiteId: 'D1_GATE' as OpeningSiteId,
  entryTileId: 'execution_entry' as ExecutionHallTileId,
  exitTileId: 'execution_exit' as ExecutionHallTileId,
  bossTileId: 'execution_boss' as ExecutionHallTileId,
  requiresFact: 'NBO_FIRST_LOOP_RETURNED',
  requiresClearedAreaId: 'INNER_OSSUARY' as const,
  requiredClues: 0,
  keyLabels: {
    EXECUTION_HALL_SEAL: '執行殿の通行鍵',
  } as const,
  tiles: {
    execution_entry: { label: '入口', siteId: 'D1_GATE', row: 0, x: 50, next: ['execution_survey'] },
    execution_survey: { label: '執行殿を望む門', siteId: 'D1_GATE', row: 1, x: 50, next: ['execution_hearing', 'execution_gallery'] },
    execution_hearing: { label: '開廷の碑', siteId: 'D1_GATE', row: 2, x: 65, next: ['execution_seal'] },
    execution_seal: { label: '封印台', siteId: 'D1_GATE', row: 3, x: 65, next: ['execution_stairs'], grantsKey: 'EXECUTION_HALL_SEAL' },
    execution_stairs: { label: '執行殿への石段', siteId: 'D1_GATE', row: 4, x: 65, next: ['execution_threshold', 'execution_exit'] },
    execution_threshold: { label: '執行の間の前室', siteId: 'D1_GATE', row: 5, x: 65, next: ['execution_boss', 'execution_exit'] },
    execution_gallery: { label: '記録回廊', siteId: 'D1_GATE', row: 2, x: 25, next: ['execution_archive', 'execution_stock'] },
    execution_archive: { label: '旧い裁決の記録', siteId: 'D1_GATE', row: 3, x: 10, next: ['execution_seal'] },
    execution_stock: { label: '門衛の薬箱', siteId: 'D1_GATE', row: 3, x: 35, next: ['execution_rest', 'execution_exit'] },
    execution_rest: { label: '石壁の休息所', siteId: 'D1_GATE', row: 4, x: 35, next: ['execution_seal'] },
    execution_boss: { label: '深淵執行者', siteId: 'D1_GATE', row: 6, x: 65, next: ['execution_exit'], unlockCondition: { kind: 'KEY', keyId: 'EXECUTION_HALL_SEAL' } },
    execution_exit: { label: '帰還口', siteId: 'B0', row: 7, x: 50, next: [] },
  } satisfies Record<ExecutionHallTileId, ExecutionHallTile>,
  events: {
    execution_survey: { kind: 'RECORD', label: '崩れた王都の奥に執行殿の黒い門がそびえている。正面の碑へ向かうか、脇の記録回廊へ逸れるかを選べる。' },
    execution_hearing: { kind: 'RECORD', label: '開廷の碑に、旧王都の裁定と封鎖の手順が刻まれている。' },
    execution_gallery: { kind: 'RECORD', label: '記録回廊の壁に古い石板が並ぶ。奥に裁決の記録と門衛の薬箱が見える。' },
    execution_archive: { kind: 'RECORD', label: '旧い裁決の記録が残っている。王都が陥没する直前、最奥の執行殿に深淵執行者が封じられた経緯が記されていた。' },
    execution_stock: { kind: 'SUPPLIES', label: '門衛の薬箱から携行薬を回収した。' },
    execution_rest: { kind: 'RECOVERY', label: '石壁の休息所で息を整え、傷を手当てした。' },
    execution_seal: { kind: 'RECORD', label: '封印台の錠を解き、執行殿の通行鍵を手に入れた。' },
    execution_stairs: { kind: 'QUIET', label: '執行殿への石段は静まり返っている。このまま上るか、拠点へ引き返すかを選べる。' },
    execution_threshold: { kind: 'RECORD', label: '執行の間の前室に着いた。重い扉の先に深淵執行者の気配がある。挑むか、帰還口から戻るかを選べる。' },
    execution_boss: { kind: 'BATTLE', encounterId: 'ENC_EXECUTION_HALL_BOSS' },
  } satisfies Partial<Record<ExecutionHallTileId, DistrictEvent>>,
  supplies: {
    execution_stock: { item: 'MEDICINE', quantity: 1 },
  } as const,
  encounters: {
    ENC_EXECUTION_HALL_BOSS: {
      id: 'ENC_EXECUTION_HALL_BOSS', label: '深淵執行者', level: 7,
      siteId: 'D1_GATE' as OpeningSiteId,
      enemyTarget: { kind: 'ENEMY_ONLY', enemyId: 'NRE_ABYSSAL_EXECUTIONER' } as const,
      rank: 'ELITE' as const,
      origin: 'UNKNOWN' as const, eventId: null, once: false,
      requires: ['NBO_FIRST_LOOP_RETURNED'] as readonly string[], objective: 'DEFEAT' as const, hazard: 'NONE' as const,
      combat: { hpBps: 16500, attackBps: 12000 },
    },
  },
} as const;

export const isExecutionHallBoardVersion = (value: unknown): value is ExecutionHallBoardVersion =>
  value === NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION;

export function executionHallAreaRulesFor(_boardVersion: ExecutionHallBoardVersion) {
  return necromanceExecutionHallAreaRules;
}

export function isExecutionHallEncounterId(id: string): boolean {
  return Object.hasOwn(necromanceExecutionHallAreaRules.encounters, id);
}

export const legacyOldSluiceAreaRules = {
  ...necromanceOldSluiceAreaRules,
  encounters: {
    NBO_ENCOUNTER_SLUICE_WISP: necromanceOldSluiceAreaRules.encounters.NBO_ENCOUNTER_SLUICE_WISP,
    NBO_ENCOUNTER_SLUICE_BOSS: {
      ...necromanceOldSluiceAreaRules.encounters.NBO_ENCOUNTER_SLUICE_BOSS,
      combat: { hpBps: 12500, attackBps: 9400 },
    },
  },
} as const;

export const legacyOldSluiceAreaRulesV2 = {
  ...necromanceOldSluiceAreaRulesV2,
  events: {
    ...necromanceOldSluiceAreaRulesV2.events,
    sluice_patrol: { kind: 'BATTLE' as const, encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' as const },
  },
  encounters: {
    NBO_ENCOUNTER_SLUICE_SHELL: necromanceOldSluiceAreaRulesV2.encounters.NBO_ENCOUNTER_SLUICE_SHELL,
    ...legacyOldSluiceAreaRules.encounters,
  },
} as const;

export const legacyOldTownGuardhouseAreaRules = {
  ...necromanceOldTownGuardhouseAreaRules,
  encounters: {
    NBO_ENCOUNTER_GUARDHOUSE_WOLF: {
      ...necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_WOLF,
      combat: { hpBps: 13500, attackBps: 11200 },
    },
    NBO_ENCOUNTER_GUARDHOUSE_WISP: {
      ...necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_WISP,
      label: '番所通路の怨霊',
      speciesId: 'NRS_WISP',
      combat: { hpBps: 12800, attackBps: 11200 },
    },
    NBO_ENCOUNTER_GUARDHOUSE_BOSS: {
      ...necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS,
      combat: { hpBps: 11800, attackBps: 11500 },
    },
  },
} as const;

export const legacyBellTowerRuinsAreaRules = {
  ...necromanceBellTowerRuinsAreaRules,
  encounters: {
    ENC_BELL_SHELL: {
      ...necromanceBellTowerRuinsAreaRules.encounters.ENC_BELL_SHELL,
      combat: { hpBps: 12800, attackBps: 11200 },
    },
    ENC_BELL_WISP: {
      ...necromanceBellTowerRuinsAreaRules.encounters.ENC_BELL_WISP,
      label: '回廊の怨霊',
      speciesId: 'NRS_WISP',
      combat: { hpBps: 12800, attackBps: 11200 },
    },
    NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: necromanceBellTowerMidbossRules.encounter,
  },
} as const;

export const legacyGuardhouseOldSluiceAreaRulesV2 = legacyOldSluiceAreaRulesV2;
export const legacyGuardhouseOldTownGuardhouseAreaRules = legacyOldTownGuardhouseAreaRules;

export function openingEncounterDefinitionForLegacy(id: string) {
  if (id === necromanceSluiceEliteHuntRules.encounter.id) {
    return structuredClone({
      ...necromanceSluiceEliteHuntRules.encounter,
      label: '排水路の強敵怨霊',
      speciesId: 'NRS_WISP' as const,
    });
  }
  if (Object.hasOwn(legacyOldSluiceAreaRulesV2.encounters, id)) {
    return structuredClone(legacyOldSluiceAreaRulesV2.encounters[id as keyof typeof legacyOldSluiceAreaRulesV2.encounters]);
  }
  if (Object.hasOwn(legacyOldTownGuardhouseAreaRules.encounters, id)) {
    return structuredClone(legacyOldTownGuardhouseAreaRules.encounters[id as keyof typeof legacyOldTownGuardhouseAreaRules.encounters]);
  }
  if (Object.hasOwn(legacyBellTowerRuinsAreaRules.encounters, id)) {
    return structuredClone(legacyBellTowerRuinsAreaRules.encounters[id as keyof typeof legacyBellTowerRuinsAreaRules.encounters]);
  }
  return openingEncounterDefinition(id);
}

export const openingEncounterDefinitionForLegacyGuardhouse = openingEncounterDefinitionForLegacy;

export function openingEncounterDefinition(id: string) {
  const request = openingBoardRequests.find(request => 'encounter' in request && request.encounter.id === id);
  if (request && 'encounter' in request) return structuredClone(request.encounter);
  if (Object.hasOwn(necromanceOldSluiceAreaRulesV3.encounters, id)) {
    return structuredClone(necromanceOldSluiceAreaRulesV3.encounters[id as keyof typeof necromanceOldSluiceAreaRulesV3.encounters]);
  }
  if (Object.hasOwn(necromanceOldTownGuardhouseAreaRules.encounters, id)) {
    return structuredClone(necromanceOldTownGuardhouseAreaRules.encounters[id as keyof typeof necromanceOldTownGuardhouseAreaRules.encounters]);
  }
  if (Object.hasOwn(necromanceBellTowerRuinsAreaRules.encounters, id)) {
    return structuredClone(necromanceBellTowerRuinsAreaRules.encounters[id as keyof typeof necromanceBellTowerRuinsAreaRules.encounters]);
  }
  if (Object.hasOwn(necromanceCollapsedBarracksAreaRules.encounters, id)) {
    return structuredClone(necromanceCollapsedBarracksAreaRules.encounters[id as keyof typeof necromanceCollapsedBarracksAreaRules.encounters]);
  }
  if (Object.hasOwn(necromanceInnerOssuaryAreaRules.encounters, id)) {
    return structuredClone(necromanceInnerOssuaryAreaRules.encounters[id as keyof typeof necromanceInnerOssuaryAreaRules.encounters]);
  }
  if (Object.hasOwn(necromanceExecutionHallAreaRules.encounters, id)) {
    return structuredClone(necromanceExecutionHallAreaRules.encounters[id as keyof typeof necromanceExecutionHallAreaRules.encounters]);
  }
  if (isBellTowerMidbossEncounterId(id)) {
    return structuredClone(necromanceBellTowerMidbossRules.encounter);
  }
  return NecromanceOpeningRules.encounter(id);
}

export const necromanceOpeningFlowRules = {
  entryPurpose: 'NBO_BEGIN',
  aftermath: ['NBO_REMNANT', 'NBO_BANDIT', 'NBO_PASSAGE'],
  passagePrerequisite: 'NBO_GUARDIAN_DEFEATED',
  victoryExit: 'exit',
} as const;

export const necromanceDistrictDiscoveryRules = {
  events: {
    barracks: necromanceOpeningBoardRules.tiles.barracks.events[0],
    canal: necromanceOpeningBoardRules.tiles.canal.events[0],
    wagon: necromanceOpeningBoardRules.tiles.wagon.events[0],
    bridge: { kind: 'SUPPLIES', label: '橋脚の救急箱' },
    chapel: { kind: 'RECOVERY', label: '礼拝堂跡で傷を手当てした。' },
    cistern: { kind: 'QUIET', label: '静かな貯水槽を通り抜けた。' },
  } satisfies Partial<Record<OpeningBoardTileId, DistrictEvent>>,
  supplies: {
    wagon: { item: 'REMNANT', quantity: 1 },
    bridge: { item: 'MEDICINE', quantity: 1 },
  },
} as const;
export type OpeningDistrictEvent = DistrictEvent;
