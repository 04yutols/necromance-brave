import type { OpeningSiteId } from './NecromanceOpeningRules.js';
import { NecromanceOpeningRules } from './NecromanceOpeningRules.js';

export type OpeningBoardTileId = 'entry' | 'wolf' | 'refuge' | 'barracks' | 'canal' | 'wagon' |
  'bridge' | 'chapel' | 'cistern' | 'exit' | 'deepest' | 'sluice' | 'armory';
type EncounterId = 'NBO_ENCOUNTER_SHELL' | 'NBO_ENCOUNTER_WISP';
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
export type OpeningEncounterTuning = typeof necromanceCanalRescueCombatRules | typeof necromanceBarracksHuntRules.combat;

export const openingBoardTiles: Readonly<Record<OpeningBoardTileId, Tile>> = {
  ...necromanceOpeningBoardRules.tiles,
  [necromanceOpeningRequestRules.tileId]: necromanceOpeningRequestRules.tile,
  [necromanceBarracksHuntRules.tileId]: necromanceBarracksHuntRules.tile,
};

export function openingEncounterDefinition(id: string) {
  const request = openingBoardRequests.find(request => request.encounter.id === id);
  return request ? structuredClone(request.encounter) : NecromanceOpeningRules.encounter(id);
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
