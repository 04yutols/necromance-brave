import registeredArt from './art/registeredRegionArt.json' with { type: 'json' };
import type { AdoptedBattleEnvAsset } from './art/adoptedBattleEnvData.js';

type PinState = 'currentPin' | 'unlockedPin' | 'lockedPin' | 'clearedPin';
type Point = Readonly<{ x: number; y: number }>;
type RegionArt = Readonly<{
  pin: Point;
  skills?: Record<string, string>;
  depthBoss?: { boss: AdoptedBattleEnvAsset; background: AdoptedBattleEnvAsset; fog: string };
  route?: Point & {
    readonly fromRegionId: string;
    readonly width: number;
    readonly height: number;
    readonly flipX: boolean;
    readonly url: string;
  };
  territory: Point & { readonly width: number; readonly url: string };
  pinIcons: Partial<Record<PinState, string>>;
  emblem: string;
  areas: Record<string, {
    scenery: string;
    boss: AdoptedBattleEnvAsset;
    background: AdoptedBattleEnvAsset;
  }>;
}>;

const regions: Readonly<Record<string, RegionArt>> = registeredArt;
const areas = new Map(Object.values(regions).flatMap(region => Object.entries(region.areas)));
const bossArt = new Map([...areas.values()].map(area => [area.boss.key, area.boss]));

const depthBackgrounds = new Map<string, AdoptedBattleEnvAsset>();
const skillIcons = new Map<string, string>();
for (const region of Object.values(regions)) {
  if (region.depthBoss) {
    const { boss, background } = region.depthBoss;
    bossArt.set(boss.key, boss);
    depthBackgrounds.set(boss.key, background);
  }
  for (const [id, url] of Object.entries(region.skills ?? {})) skillIcons.set(id, url);
}
export const registeredSkillIcon = (id: string) => skillIcons.get(id);
export const depthBackground = (id: string) => depthBackgrounds.get(id);

export function registeredRegionArt(regionId: string): RegionArt | undefined {
  return Object.hasOwn(regions, regionId) ? regions[regionId] : undefined;
}

export function registeredAreaBackground(areaId: string) {
  return areas.get(areaId)?.background;
}

export function registeredBossArt(encounterId: string) {
  return bossArt.get(encounterId);
}

import {
  adoptedAreaSceneryData,
  adoptedBasinArt,
  adoptedMapLayerData,
  adoptedRegionEmblemData,
} from './art/adoptedMapArtData.js';

type MapLayer = keyof typeof adoptedMapLayerData;

export function mapLayerArt(layer: MapLayer): string {
  return adoptedMapLayerData[layer];
}

export function areaSceneryArt(areaId: string): string | undefined {
  const scenery: Readonly<Partial<Record<string, string>>> = adoptedAreaSceneryData;
  return areas.get(areaId)?.scenery ?? scenery[areaId];
}

export function regionEmblemArt(regionId: string): string | undefined {
  const emblems: Readonly<Partial<Record<string, string>>> = adoptedRegionEmblemData;
  return registeredRegionArt(regionId)?.emblem ?? emblems[regionId] ??
    depthMaps.flatMap(map => map.slots).find(slot => slot.id === regionId)?.preview?.emblem;
}

type MapSlot = {
  id: string;
  pin: Point;
  preview?: { label: string; description: string; action: string; emblem: string };
};
type MapOverlay = Point & { url: string; width: number; height?: number; angle?: number };
type DepthMap = {
  depth: number;
  gate?: { regionId: string; areaId: string; notice: string; arrival: string };
  base: string;
  unexplored: string;
  fog: string;
  legacy?: { roadId: string; route: string; capital: string; road: string };
  entrance?: Point & { url: string; label: string; width: number };
  slots: readonly MapSlot[];
  paths?: readonly (MapOverlay & { to: string; faint?: boolean })[];
  territories?: readonly (MapOverlay & { id: string })[];
};

// Slot IDs join the map to runtime regions. Register NR_BOTTOMLESS_WELL_TOWN
// at depth 2 with playable areas to replace its preview with normal progress.
const town = 'NR_BOTTOMLESS_WELL_TOWN';
const basin = adoptedBasinArt;
export const depthMaps: readonly DepthMap[] = [
  {
    depth: 1, base: mapLayerArt('base'), unexplored: mapLayerArt('unexplored'), fog: mapLayerArt('fog'),
    legacy: { roadId: 'NR_RUSTED_TRIUMPHAL_ROAD', route: mapLayerArt('route'),
      capital: mapLayerArt('capitalTerritory'), road: mapLayerArt('roadTerritory') },
    slots: [
      { id: 'NR_FALLEN_CAPITAL', pin: { x: .34, y: .14 } },
      { id: 'NR_RUSTED_TRIUMPHAL_ROAD', pin: { x: .66, y: .49 } },
    ],
  },
  {
    depth: 2, base: basin.base, unexplored: basin.unexplored, fog: basin.fog,
    gate: { regionId: 'NR_STOPPED_FUNERAL_PROCESSION', areaId: 'STOPPED_FUNERAL_PROCESSION_AREA_07',
      notice: '底への道が開いた。地図から深度2へ降りられる。', arrival: '降下路を降りると、井戸を囲む町の灯りが見えた。' },
    entrance: { url: basin.entrance, label: '降下路（深度1から）', x: .56, y: .01, width: .18 },
    slots: [
      { id: town, pin: { x: .22, y: .40 }, preview: { label: '底なしの井戸町', emblem: basin.emblem,
        description: '降下路の周りにできた、底へ物を落とす者たちの集落。', action: '町へはまだ入れない' } },
      { id: 'd2-2', pin: { x: .72, y: .46 } },
      { id: 'd2-3', pin: { x: .28, y: .70 } },
      { id: 'd2-4', pin: { x: .72, y: .86 } },
    ],
    territories: [{ id: town, url: basin.territory, x: .26, y: .36, width: .49 }],
    paths: [
      { to: town, url: basin.route, x: .471, y: .28, width: .17, height: .33, angle: 50 },
      { to: 'd2-2', url: basin.route, x: .51, y: .41, width: .13, height: .49, angle: -78, faint: true },
      { to: 'd2-3', url: basin.route, x: .5, y: .57, width: .13, height: .54, angle: 66, faint: true },
      { to: 'd2-4', url: basin.route, x: .5, y: .77, width: .13, height: .53, angle: -70, faint: true },
    ],
  },
];
