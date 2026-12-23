import { getRegisteredDepth, getRegisteredDepths } from '@necromance/cardinal-engine';
import type { DepthDefinition, DepthSlotRouteOrigin, DepthUnlockCondition } from '@necromance/cardinal-engine';
import registeredArt from './art/registeredRegionArt/index.js';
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

// Temporary Depth 5 artwork. Keep encounter and area keys local to Depth 5.
// Registered replacements take precedence as soon as the art arrives.
const regions: Record<string, RegionArt> = { ...registeredArt };
const placeholderRegions = [
  ['GHOST_CITY', 'ASH_PILGRIM_ROAD'],
  ['ROT_FOREST', 'EMBER_HAMLET'],
  ['OBLIVION_RIDGE', 'REVERSE_STYX'],
  ['WAILING_BASIN', 'NAMELESS_GRAVE_HILL'],
] as const;
for (const [target, source] of placeholderRegions) {
  const original = regions['NR_' + source];
  if (!original || regions['NR_' + target]) continue;
  const temporaryAreas = Object.fromEntries(Object.entries(original.areas).map(([id, area]) => [
    id.replace(source, target),
    { ...area, boss: { ...area.boss, key: area.boss.key.replace(source, target) } },
  ]));
  const depthBoss = original.depthBoss;
  regions['NR_' + target] = {
    ...original, areas: temporaryAreas, skills: {}, route: undefined,
    ...(depthBoss ? { depthBoss: { ...depthBoss, boss: { ...depthBoss.boss, key: 'ENC_WB_DEPTH_5_GATEKEEPER' } } } : {}),
  };
}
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
const temporarySkillIcons: Record<string, string> = {
  NRA_SILENCE_WEDGE: 'NRA_ASH_CLEAR_WEDGE',
  NRA_CITY_ORDER: 'NRA_PILGRIM_ORDER',
  NRA_ROT_WEDGE: 'NRA_SHARED_FIRE_WEDGE',
  NRA_FOREST_ORDER: 'NRA_HAMLET_ORDER',
  NRA_OBLIVION_WEDGE: 'NRA_CURRENT_CUT_WEDGE',
  NRA_RIDGE_ORDER: 'NRA_FERRY_ORDER',
  NRA_WAILING_WEDGE: 'NRA_ENGRAVE_WEDGE',
  NRA_BASIN_ORDER: 'NRA_GRAVEKEEPER_ORDER',
};
export const registeredSkillIcon = (id: string) => skillIcons.get(id) ?? skillIcons.get(temporarySkillIcons[id]);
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
import { depth34MapArtData } from './art/depth34MapArtData.js';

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
  5: {
    paths: [
      { to: 'NR_GHOST_CITY', url: depth34MapArtData.DEPTH_4.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_ROT_FOREST', url: depth34MapArtData.DEPTH_4.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_OBLIVION_RIDGE', url: depth34MapArtData.DEPTH_4.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_WAILING_BASIN', url: depth34MapArtData.DEPTH_4.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
  },
  4: {
    paths: [
      { to: 'NR_ASH_PILGRIM_ROAD', url: depth34MapArtData.DEPTH_4.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_EMBER_HAMLET', url: depth34MapArtData.DEPTH_4.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_REVERSE_STYX', url: depth34MapArtData.DEPTH_4.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_NAMELESS_GRAVE_HILL', url: depth34MapArtData.DEPTH_4.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
  },
  3: {
    paths: [
      { to: 'NR_ARTISAN_GRAVEYARD', url: depth34MapArtData.DEPTH_3.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_MERCENARY_LODGE', url: depth34MapArtData.DEPTH_3.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_TRIAL_CORRIDOR', url: depth34MapArtData.DEPTH_3.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_DEMON_ALTAR', url: depth34MapArtData.DEPTH_3.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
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
  const depth34Art = def.depth === 3
    ? depth34MapArtData.DEPTH_3
    : def.depth === 4 || def.depth === 5
      ? depth34MapArtData.DEPTH_4
      : undefined;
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
        url: depth34Art?.entrance.url ?? resolveDepthArt(def.map.entry.exitArt) ?? '',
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
    base: depth34Art?.base.url ?? resolveDepthArt(def.map.base) ?? '',
    unexplored: depth34Art?.unexplored.url ?? resolveDepthArt(def.map.unexplored) ?? '',
    fog: depth34Art?.fog.url ?? resolveDepthArt(def.map.fog) ?? '',
    ...(overlay?.legacy ? { legacy: overlay.legacy } : {}),
    ...(entrance ? { entrance } : {}),
    slots,
    ...(overlay?.paths ? { paths: overlay.paths } : {}),
    ...(overlay?.territories ? { territories: overlay.territories } : {}),
  };
}

export function depthBossPinArt(depth: number): string | undefined {
  if (depth === 3) return depth34MapArtData.DEPTH_3.depthBossPin.url;
  if (depth === 4 || depth === 5) return depth34MapArtData.DEPTH_4.depthBossPin.url;
  return undefined;
}

export const depthMaps: readonly DepthMap[] = getRegisteredDepths().map(buildDepthMap);
