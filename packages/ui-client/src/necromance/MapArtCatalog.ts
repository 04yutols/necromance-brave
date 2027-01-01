import { depth10MapArtData } from './art/depth10MapArtData.js';
import { depth9MapArtData } from './art/depth9MapArtData.js';
import { depth8MapArtData } from './art/depth8MapArtData.js';
import { depth7MapArtData } from './art/depth7MapArtData.js';
import { depth6MapArtData } from './art/depth6MapArtData.js';
import { depth5MapArtData } from './art/depth5MapArtData.js';
import { getRegisteredDepth, getRegisteredDepths } from '@necromance/cardinal-engine';
import type { DepthDefinition, DepthSlotRouteOrigin, DepthUnlockCondition } from '@necromance/cardinal-engine';
import registeredArt from './art/registeredRegionArt/index.js';
import {
  adoptedBattleBackgroundData,
  type AdoptedBattleBackgroundKey,
  type AdoptedBattleEnvAsset,
} from './art/adoptedBattleEnvData.js';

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

const regions: Record<string, RegionArt> = registeredArt;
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

export function registeredAreaBackground(areaId: string): AdoptedBattleEnvAsset | undefined {
  const background = areas.get(areaId)?.background;
  if (background) return background;
  return Object.hasOwn(adoptedBattleBackgroundData, areaId)
    ? adoptedBattleBackgroundData[areaId as AdoptedBattleBackgroundKey]
    : undefined;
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
  10: {
    paths: [
      { to: 'NR_DEMON_GENERAL_OUTPOST', url: depth10MapArtData.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_SUPPLY_ROUTE', url: depth10MapArtData.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_BINDING_VAULT', url: depth10MapArtData.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_DOUBLE_BLOCKADE', url: depth10MapArtData.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
  },
  9: {
    paths: [
      { to: 'NR_RETREAT_ROAD', url: depth9MapArtData.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_HERO_STATUE_PLAZA', url: depth9MapArtData.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_REWRITE_LIBRARY', url: depth9MapArtData.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_EMPTY_COFFIN_CHAPEL', url: depth9MapArtData.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
  },
  8: {
    paths: [
      { to: 'NR_LEVY_SQUARE', url: depth8MapArtData.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_DEAD_WORKSHOP', url: depth8MapArtData.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_WORN_MINE', url: depth8MapArtData.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_DISCARD_VALLEY', url: depth8MapArtData.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
  },
  7: {
    paths: [
      { to: 'NR_BONE_SEEDBED', url: depth7MapArtData.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_PACK_PLAIN', url: depth7MapArtData.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_DEVOURING_SWAMP', url: depth7MapArtData.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_COCOON_NEST', url: depth7MapArtData.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
  },
  6: {
    paths: [
      { to: 'NR_DIRECT_DOMAIN_GATE', url: depth6MapArtData.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_LEDGER_CORRIDOR', url: depth6MapArtData.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_RATION_STOREHOUSE', url: depth6MapArtData.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_ROSTER_GRAVEYARD', url: depth6MapArtData.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
    ],
  },
  5: {
    paths: [
      { to: 'NR_GHOST_CITY', url: depth5MapArtData.route.url, x: .42, y: .12, width: .14, height: .25, angle: 36 },
      { to: 'NR_ROT_FOREST', url: depth5MapArtData.route.url, x: .53, y: .34, width: .13, height: .45, angle: -58, faint: true },
      { to: 'NR_OBLIVION_RIDGE', url: depth5MapArtData.route.url, x: .5, y: .57, width: .13, height: .49, angle: 64, faint: true },
      { to: 'NR_WAILING_BASIN', url: depth5MapArtData.route.url, x: .5, y: .77, width: .13, height: .48, angle: -68, faint: true },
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

export function buildDepthMap(def: DepthDefinition): DepthMap {
  const overlay = depthUiOverlays[def.depth];
  const depthArt = def.depth === 3
    ? depth34MapArtData.DEPTH_3
    : def.depth === 4
      ? depth34MapArtData.DEPTH_4
      : def.depth === 5 ? depth5MapArtData : def.depth === 6 ? depth6MapArtData : def.depth === 7 ? depth7MapArtData : def.depth === 8 ? depth8MapArtData : def.depth === 9 ? depth9MapArtData : def.depth === 10 ? depth10MapArtData : undefined;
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
        url: depthArt?.entrance.url ?? resolveDepthArt(def.map.entry.exitArt) ?? '',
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
    base: depthArt?.base.url ?? resolveDepthArt(def.map.base) ?? '',
    unexplored: depthArt?.unexplored.url ?? resolveDepthArt(def.map.unexplored) ?? '',
    fog: depthArt?.fog.url ?? resolveDepthArt(def.map.fog) ?? '',
    ...(overlay?.legacy ? { legacy: overlay.legacy } : {}),
    ...(entrance ? { entrance } : {}),
    slots,
    ...(overlay?.paths ? { paths: overlay.paths } : {}),
    ...(overlay?.territories ? { territories: overlay.territories } : {}),
  };
}

export function depthBossPinArt(depth: number): string | undefined {
  if (depth === 3) return depth34MapArtData.DEPTH_3.depthBossPin.url;
  if (depth === 10) return depth10MapArtData.depthBossPin.url;
  if (depth === 9) return depth9MapArtData.depthBossPin.url;
  if (depth === 8) return depth8MapArtData.depthBossPin.url;
  if (depth === 7) return depth7MapArtData.depthBossPin.url;
  if (depth === 6) return depth6MapArtData.depthBossPin.url;
  if (depth === 5) return depth5MapArtData.depthBossPin.url;
  if (depth === 4) return depth34MapArtData.DEPTH_4.depthBossPin.url;
  return undefined;
}

export const depthMaps: readonly DepthMap[] = getRegisteredDepths().map(buildDepthMap);

/** Warm only the destination selected by the player. No startup fetch or save dependency. */
export function installMapArtLoading(root: HTMLElement): void {
  const staged = (url?: string): url is string => !!url && /(?:^|\/)assets\/nb-map-[a-f0-9]{32}\.webp$/.test(url);
  const pending = new Map<string, HTMLImageElement>();
  function warm(url?: string) {
    if (!staged(url) || pending.has(url) || pending.size >= 4) return;
    const image = new Image();
    image.fetchPriority = 'low';
    image.onload = image.onerror = () => pending.delete(url);
    pending.set(url, image);
    image.src = url;
  }
  root.addEventListener('click', event => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!navigator.onLine || connection?.saveData || connection?.effectiveType?.includes('2g')) return;
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    if (!button || button.disabled) return;
    const { mapDepth, mapRegion, mapSummaryOpen, mapAreaSelect } = button.dataset;
    if (mapDepth) {
      const map = depthMaps.find(item => item.depth === Number(mapDepth));
      warm(map?.base);
      warm(map?.entrance?.url);
    }
    const id = mapRegion || mapSummaryOpen;
    if (id) {
      warm(regionEmblemArt(id));
      warm(Object.values(regions[id]?.areas ?? {})[0]?.scenery);
    }
    if (mapAreaSelect) {
      const area = areas.get(mapAreaSelect);
      warm(area?.background.url);
      warm(area?.boss.url);
    }
  }, true);

  // The replay guard is the canonical hash URL: a retry never matches staged().
  // Ignore stale nodes after navigation. Reconnect also recovers an offline retry.
  const failed = 'data-map-art-failed';
  function retry(node: Element) {
    const url = node.getAttribute(failed);
    if (!url || !root.contains(node) || !navigator.onLine) return;
    node.removeAttribute(failed);
    const attr = node instanceof SVGImageElement ? 'href' : 'src';
    if (node.getAttribute(attr) !== url) return;
    const query = url.endsWith('?retry=1') ? '?retry=2' : '?retry=1';
    node.setAttribute(attr, url.split('?')[0] + query);
  }
  root.addEventListener('error', event => {
    const node = event.target;
    if (!(node instanceof HTMLImageElement || node instanceof SVGImageElement)) return;
    const url = node.getAttribute(node instanceof SVGImageElement ? 'href' : 'src');
    if (!url || !staged(url.split('?')[0])) return;
    node.setAttribute(failed, url);
    if (staged(url)) window.setTimeout(() => retry(node), 500);
  }, true);
  window.addEventListener('online', () => root.querySelectorAll(`[${failed}]`).forEach(retry));
}
