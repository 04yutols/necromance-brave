// Managed by scripts/create-necromance-depth.mjs (assets / undo-assets).
// Do not append depth CLI assets to adoptedMapArtData.ts.

export interface DepthMapAssetEntry {
  readonly width: number;
  readonly height: number;
  readonly url: string;
}

export const DEPTH_MAP_LAYER_KEYS = [
  'base',
  'fog',
  'unexplored',
  'entrance',
  'entry',
  'route',
  'territory',
  'capitalTerritory',
  'roadTerritory',
  'emblem',
  'currentPin',
  'unlockedPin',
  'lockedPin',
  'clearedPin',
] as const;

export type DepthMapLayerKey = (typeof DEPTH_MAP_LAYER_KEYS)[number];

export type DepthMapArtRecord = Partial<Record<DepthMapLayerKey, DepthMapAssetEntry>>;

export const depthMapArtData: Readonly<Record<string, DepthMapArtRecord>> = {};
