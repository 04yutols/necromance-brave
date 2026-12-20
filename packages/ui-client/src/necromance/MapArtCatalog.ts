import { getRegisteredDepth, getRegisteredDepths } from '@necromance/cardinal-engine';
import type { DepthDefinition, DepthSlotRouteOrigin, DepthUnlockCondition } from '@necromance/cardinal-engine';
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
// Reuse existing images without duplicating their data URLs in the asset catalog.
const temporaryRegions = ['NAME_MARKET_INN', 'INVERTED_CEMETERY', 'BOTTOM_COURT'];
const funeral = regions.NR_STOPPED_FUNERAL_PROCESSION;
for (const region of temporaryRegions) {
  if (regions['NR_' + region]) continue;
  for (const [source, art] of Object.entries(funeral.areas)) {
    const area = source.replace('STOPPED_FUNERAL_PROCESSION', region);
    areas.set(area, { ...art, boss: { ...art.boss, key: 'ENC_' + area + '_BOSS' }, background: { ...art.background, key: area } });
  }
}
const bossArt = new Map([...areas.values()].map(area => [area.boss.key, area.boss]));

const depthBackgrounds = new Map<string, AdoptedBattleEnvAsset>();
if (funeral.depthBoss && !regions.NR_BOTTOM_COURT) {
  const key = 'ENC_BC_DEPTH_2_JUDGE';
  bossArt.set(key, { ...funeral.depthBoss.boss, key });
  depthBackgrounds.set(key, { ...funeral.depthBoss.background, key });
}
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
  if (!regions[regionId] && temporaryRegions.includes(regionId.slice(3))) return funeral.emblem;
  const emblems: Readonly<Partial<Record<string, string>>> = adoptedRegionEmblemData;
  return registeredRegionArt(regionId)?.emblem ?? emblems[regionId] ??
    depthMaps.flatMap(map => map.slots).find(slot => slot.id === regionId)?.preview?.emblem;
}

type SlotPreview = { label: string; description: string; action: string; emblem: string };
type MapSlot = {
  id: string;
  pin: Point;
  unlock?: DepthUnlockCondition | null;
  routeFrom?: DepthSlotRouteOrigin | null;
  preview?: SlotPreview;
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

type DepthUiOverlay = {
  legacy?: DepthMap['legacy'];
  previews?: Readonly<Record<string, SlotPreview>>;
  territories?: DepthMap['territories'];
  paths?: DepthMap['paths'];
};

function resolveDepthArt(ref: string | null | undefined): string | undefined {
  if (!ref) return undefined;
  const separator = ref.indexOf(':');
  if (separator < 0) return undefined;
  const source = ref.slice(0, separator);
  const key = ref.slice(separator + 1);
  if (source === 'adoptedMapLayerData' && Object.hasOwn(adoptedMapLayerData, key)) {
    return adoptedMapLayerData[key as MapLayer];
  }
  if (source === 'adoptedBasinArt' && Object.hasOwn(adoptedBasinArt, key)) {
    return adoptedBasinArt[key as keyof typeof adoptedBasinArt];
  }
  return undefined;
}

// Slot IDs join the map to runtime regions. Register NR_BOTTOMLESS_WELL_TOWN
// at depth 2 with playable areas to replace its preview with normal progress.
// UI-only layout overlays (legacy fallback, temporary preview copy, CSS angle/faint paths)
// remain here until replaced by registered region art.
const town = 'NR_BOTTOMLESS_WELL_TOWN';
const basin = adoptedBasinArt;
const depthUiOverlays: Readonly<Partial<Record<number, DepthUiOverlay>>> = {
  1: {
    legacy: {
      roadId: 'NR_RUSTED_TRIUMPHAL_ROAD',
      route: mapLayerArt('route'),
      capital: mapLayerArt('capitalTerritory'),
      road: mapLayerArt('roadTerritory'),
    },
  },
  2: {
    previews: {
      [town]: {
        label: '底なしの井戸町',
        emblem: basin.emblem,
        description: '降下路の周りにできた、底へ物を落とす者たちの集落。',
        action: '町へはまだ入れない',
      },
    },
    territories: [{ id: town, url: basin.territory, x: .26, y: .36, width: .49 }],
    paths: [
      { to: town, url: basin.route, x: .471, y: .28, width: .17, height: .33, angle: 50 },
      { to: 'NR_NAME_MARKET_INN', url: basin.route, x: .51, y: .41, width: .13, height: .49, angle: -78, faint: true },
      { to: 'NR_INVERTED_CEMETERY', url: basin.route, x: .5, y: .57, width: .13, height: .54, angle: 66, faint: true },
      { to: 'NR_BOTTOM_COURT', url: basin.route, x: .5, y: .77, width: .13, height: .53, angle: -70, faint: true },
    ],
  },
};

function buildDepthMap(def: DepthDefinition): DepthMap {
  const overlay = depthUiOverlays[def.depth];
  const gate = def.unlock.kind === 'DEPTH_BOSS_VICTORY'
    ? (() => {
        const sourceBoss = getRegisteredDepth(def.unlock.depthId)?.depthBoss;
        return {
          regionId: def.unlock.regionId,
          areaId: def.unlock.areaId,
          notice: sourceBoss?.notice ?? '',
          arrival: sourceBoss?.arrival ?? '',
        };
      })()
    : undefined;
  const entrance = def.map.entry
    ? {
        url: resolveDepthArt(def.map.entry.exitArt) ?? '',
        label: def.map.entry.label,
        x: def.map.entry.pin.x,
        y: def.map.entry.pin.y,
        width: def.map.entry.width ?? 0.18,
      }
    : undefined;
  const slots: MapSlot[] = def.map.slots.map(slot => {
    const id = slot.regionId ?? `d${def.depth}-${slot.slotIndex}`;
    const preview = overlay?.previews?.[id];
    return {
      id,
      pin: slot.pin,
      unlock: slot.unlock ?? null,
      routeFrom: slot.routeFrom ?? null,
      ...(preview ? { preview } : {}),
    };
  });
  return {
    depth: def.depth,
    ...(gate ? { gate } : {}),
    base: resolveDepthArt(def.map.base) ?? '',
    unexplored: resolveDepthArt(def.map.unexplored) ?? '',
    fog: resolveDepthArt(def.map.fog) ?? '',
    ...(overlay?.legacy ? { legacy: overlay.legacy } : {}),
    ...(entrance ? { entrance } : {}),
    slots,
    ...(overlay?.paths ? { paths: overlay.paths } : {}),
    ...(overlay?.territories ? { territories: overlay.territories } : {}),
  };
}

export const depthMaps: readonly DepthMap[] = getRegisteredDepths().map(buildDepthMap);
