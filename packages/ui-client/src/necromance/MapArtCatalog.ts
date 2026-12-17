import registeredArt from './art/registeredRegionArt.json' with { type: 'json' };
import type { AdoptedBattleEnvAsset } from './art/adoptedBattleEnvData.js';

type PinState = 'currentPin' | 'unlockedPin' | 'lockedPin' | 'clearedPin';
type Point = Readonly<{ x: number; y: number }>;
type RegionArt = Readonly<{
  pin: Point;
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
  return registeredRegionArt(regionId)?.emblem ?? emblems[regionId];
}
