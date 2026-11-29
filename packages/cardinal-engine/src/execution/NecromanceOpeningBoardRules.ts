import type { OpeningSiteId } from './NecromanceOpeningRules.js';
import { NecromanceOpeningRules } from './NecromanceOpeningRules.js';

export type OpeningAreaId = 'COLLAPSED_ROAD' | 'OLD_SLUICE';
export type OpeningBoardTileId = 'entry' | 'wolf' | 'refuge' | 'barracks' | 'canal' | 'wagon' |
  'bridge' | 'chapel' | 'cistern' | 'exit' | 'deepest' | 'sluice' | 'armory';
export type OldSluiceTileId = 'sluice_entry' | 'sluice_warehouse' | 'sluice_patrol' | 'sluice_cabinet' | 'sluice_exit' | 'sluice_boss';
type EncounterId = 'NBO_ENCOUNTER_SHELL' | 'NBO_ENCOUNTER_WISP' | 'NBO_ENCOUNTER_SLUICE_WISP' | 'NBO_ENCOUNTER_SLUICE_BOSS';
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

export function openingEncounterDefinition(id: string) {
  const request = openingBoardRequests.find(request => request.encounter.id === id);
  if (request) return structuredClone(request.encounter);
  if (Object.hasOwn(necromanceOldSluiceAreaRules.encounters, id)) {
    return structuredClone(necromanceOldSluiceAreaRules.encounters[id as keyof typeof necromanceOldSluiceAreaRules.encounters]);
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
