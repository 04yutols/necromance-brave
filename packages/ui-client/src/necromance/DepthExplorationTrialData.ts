import { standardAreaBossOrder } from '@necromance/cardinal-engine';
import type { DepthProgressionPlan, DepthRegionPlan } from '@necromance/cardinal-engine';

const region = (id: string, label: string, areaLabels: readonly string[] = []): DepthRegionPlan => ({
  id, label, areas: standardAreaBossOrder.map((bossRole, index) => ({
    id: `${id}-${index + 1}`, label: areaLabels[index] ?? `エリア ${String.fromCharCode(65 + index)}`, bossRole,
  })),
});

export const depthOne = {
  depth: 1,
  regions: [
    region('CAPITAL', '陥没した王都', ['崩落街道', '旧水門跡']),
    region('D1_B', '地域B'),
    region('D1_C', '地域C'),
    region('D1_D', '地域D'),
  ],
  mainQuest: { id: 'D1_MAIN', label: '下層へ続く道を確かめる' },
  boss: { id: 'D1_BOSS', label: '深度1の番人' },
  nextDepth: 2,
} satisfies DepthProgressionPlan;

export const bossLabels = { AREA: '通常ボス', MID: '中ボス', REGION: '地域ボス' };
export const capitalAreaA = 'CAPITAL-1';
export const capitalAreaB = 'CAPITAL-2';

export type TrialEnemy = {
  label: string; species: string; level: number; rank: 'NORMAL' | 'ELITE'; feature: string;
  tuning?: { hpBps: number; attackBps: number };
};
const shell = { label: '水門の甲殻蟲', species: 'NRS_SHELL', level: 1, rank: 'NORMAL', feature: '硬い殻を持つ。' } as const;
const wisp = { label: '水路の怨霊', species: 'NRS_WISP', level: 2, rank: 'NORMAL', feature: '甲殻蟲より先に動く。',
  tuning: { hpBps: 11_000, attackBps: 10_400 } } as const;
export const gateWarden = { label: '水門の怨霊騎士', species: 'NRS_WISP', level: 2, rank: 'ELITE', feature: '強撃への対応を求めるボス候補。',
  tuning: { hpBps: 12_500, attackBps: 9_400 } } as const;
export const roadWarden = { label: '街道の番獣', species: 'NRS_SHELL', level: 1, rank: 'ELITE', feature: '崩落街道のエリアボス。' } as const;

type TileAction = { kind: 'ENTRY' | 'EXIT' | 'RECOVERY' } | { kind: 'CLUE'; label: string } |
  { kind: 'SUPPLY'; item: '研究残滓' | '携行薬' } | { kind: 'BATTLE' | 'BOSS'; enemy: TrialEnemy };
export type TrialTile = { id: string; label: string; row: number; column: 1 | 2 | 3; next: readonly string[]; action: TileAction };
type TrialRoute = { label: string; hint: string; tiles: readonly TrialTile[]; requiredClues: number };

const entry = (next: string[]): TrialTile => ({ id: 'entry', label: '入口', row: 1, column: 2, next, action: { kind: 'ENTRY' } });
const exit = (row: number): TrialTile => ({ id: 'exit', label: '街道へ帰還', row, column: 1, next: [], action: { kind: 'EXIT' } });
const boss = (row: number): TrialTile => ({ id: 'boss', label: '旧水門の最奥', row, column: 3, next: [], action: { kind: 'BOSS', enemy: gateWarden } });

export const trialRoutes = {
  supplies: {
    label: '手前で回収、奥へ挑戦', hint: '手前の物資を持ち帰る道と、戦闘を越えて薬やボスを狙う道。', requiredClues: 0,
    tiles: [
      entry(['warehouse', 'patrol']),
      { id: 'warehouse', label: '用具置場', row: 2, column: 1, next: ['exit'], action: { kind: 'SUPPLY', item: '研究残滓' } },
      { id: 'patrol', label: '排水路', row: 2, column: 3, next: ['cabinet'], action: { kind: 'BATTLE', enemy: wisp } },
      { id: 'cabinet', label: '水路沿いの棚', row: 3, column: 3, next: ['exit', 'boss'], action: { kind: 'SUPPLY', item: '携行薬' } },
      exit(4), boss(4),
    ],
  },
  routes: {
    label: '二本の道で水門を開く', hint: '回復して戻れる水路と、敵を越えて物資を取る水路を調べる。', requiredClues: 2,
    tiles: [
      entry(['watermark', 'patrol']),
      { id: 'watermark', label: '水位標', row: 2, column: 1, next: ['alcove'], action: { kind: 'CLUE', label: '水位標の刻み' } },
      { id: 'patrol', label: '水路の守り', row: 2, column: 3, next: ['crank'], action: { kind: 'BATTLE', enemy: shell } },
      { id: 'alcove', label: '休息のくぼみ', row: 3, column: 1, next: ['exit', 'boss'], action: { kind: 'RECOVERY' } },
      { id: 'crank', label: '巻き上げ機', row: 3, column: 3, next: ['cabinet'], action: { kind: 'CLUE', label: '巻き上げ機の位置' } },
      { id: 'cabinet', label: '工具棚', row: 4, column: 3, next: ['exit', 'boss'], action: { kind: 'SUPPLY', item: '研究残滓' } },
      exit(5), boss(5),
    ],
  },
} satisfies Record<string, TrialRoute>;

export type TrialRouteId = keyof typeof trialRoutes;
