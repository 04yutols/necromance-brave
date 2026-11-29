import type { OpeningSiteId } from './NecromanceOpeningRules.js';
import { NecromanceOpeningRules } from './NecromanceOpeningRules.js';

export type OpeningAreaId = 'COLLAPSED_ROAD' | 'OLD_SLUICE';
export type OpeningBoardTileId = 'entry' | 'wolf' | 'refuge' | 'barracks' | 'canal' | 'wagon' |
  'bridge' | 'chapel' | 'cistern' | 'exit' | 'deepest' | 'sluice' | 'armory';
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
export type OldSluiceAnyTileId = OldSluiceTileId | OldSluiceV2TileId;
export const NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION = 'NB-AREA-BOARD-1.0.0' as const;
export const NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION = 'NB-AREA-BOARD-2.0.0' as const;
export type OldSluiceBoardVersion = typeof NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION | typeof NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION;
type EncounterId =
  | 'NBO_ENCOUNTER_SHELL'
  | 'NBO_ENCOUNTER_WISP'
  | 'NBO_ENCOUNTER_SLUICE_SHELL'
  | 'NBO_ENCOUNTER_SLUICE_WISP'
  | 'NBO_ENCOUNTER_SLUICE_BOSS';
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
  } satisfies Record<Exclude<OpeningBoardTileId, 'sluice' | 'armory'>, Tile>,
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

export const openingBoardRequests = [
  { ...necromanceOpeningRequestRules, brief: '崩落街道の水路に取り残された人がいる。',
    objectiveText: '避難者を守り、魔物を退ける。', completionText: '水門に取り残されていた人を救助した。' },
  necromanceBarracksHuntRules,
] as const;
export type OpeningBoardRequest = typeof openingBoardRequests[number];
export type OpeningEncounterTuning = { readonly hpBps: number; readonly attackBps: number; readonly firstAttackWindup?: boolean };

export const openingBoardTiles: Readonly<Record<OpeningBoardTileId, Tile>> = {
  ...necromanceOpeningBoardRules.tiles,
  [necromanceOpeningRequestRules.tileId]: necromanceOpeningRequestRules.tile,
  [necromanceBarracksHuntRules.tileId]: necromanceBarracksHuntRules.tile,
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
      combat: { hpBps: 12500, attackBps: 9400 },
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
    sluice_patrol: { kind: 'BATTLE', encounterId: 'NBO_ENCOUNTER_SLUICE_WISP' },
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
    ...necromanceOldSluiceAreaRules.encounters,
  },
} as const;

export const isOldSluiceBoardVersion = (value: unknown): value is OldSluiceBoardVersion =>
  value === NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION || value === NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION;

export function oldSluiceAreaRulesFor(boardVersion: OldSluiceBoardVersion) {
  return boardVersion === NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION ? necromanceOldSluiceAreaRulesV2 : necromanceOldSluiceAreaRules;
}

export function isOldSluiceEncounterId(id: string): boolean {
  return Object.hasOwn(necromanceOldSluiceAreaRulesV2.encounters, id);
}

export function openingEncounterDefinition(id: string) {
  const request = openingBoardRequests.find(request => request.encounter.id === id);
  if (request) return structuredClone(request.encounter);
  if (Object.hasOwn(necromanceOldSluiceAreaRulesV2.encounters, id)) {
    return structuredClone(necromanceOldSluiceAreaRulesV2.encounters[id as keyof typeof necromanceOldSluiceAreaRulesV2.encounters]);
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
