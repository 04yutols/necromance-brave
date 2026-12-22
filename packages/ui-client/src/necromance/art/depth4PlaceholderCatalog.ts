// Central swap-point and fallback registry for Depth 4 assets (all 164 adopted dots assets integrated).
// Registered region/depth/equipment/portrait/VFX art takes precedence; entries below remain as fallback/key metadata.
import type { AdoptedBattleBackgroundKey } from './adoptedBattleEnvData.js';
import type { adoptedSkillIconData } from './adoptedSkillIconData.js';

type AdoptedSkillIconKey = keyof typeof adoptedSkillIconData;

/** 8 Depth 4 skill icon placeholders (override via registeredRegionArt[].skills). */
export const DEPTH4_SKILL_ICON_FALLBACKS: Readonly<Record<string, {
  readonly assetKey: string;
  readonly fallback: AdoptedSkillIconKey;
}>> = {
  NRA_ASH_CLEAR_WEDGE: { assetKey: 'depth4:skill:NRA_ASH_CLEAR_WEDGE', fallback: 'bind' },
  NRA_PILGRIM_ORDER: { assetKey: 'depth4:skill:NRA_PILGRIM_ORDER', fallback: 'order' },
  NRA_SHARED_FIRE_WEDGE: { assetKey: 'depth4:skill:NRA_SHARED_FIRE_WEDGE', fallback: 'bind' },
  NRA_HAMLET_ORDER: { assetKey: 'depth4:skill:NRA_HAMLET_ORDER', fallback: 'order' },
  NRA_CURRENT_CUT_WEDGE: { assetKey: 'depth4:skill:NRA_CURRENT_CUT_WEDGE', fallback: 'bind' },
  NRA_FERRY_ORDER: { assetKey: 'depth4:skill:NRA_FERRY_ORDER', fallback: 'order' },
  NRA_ENGRAVE_WEDGE: { assetKey: 'depth4:skill:NRA_ENGRAVE_WEDGE', fallback: 'bind' },
  NRA_GRAVEKEEPER_ORDER: { assetKey: 'depth4:skill:NRA_GRAVEKEEPER_ORDER', fallback: 'order' },
};

/** 5 Depth 4 dedicated boss species fallbacks (override via registeredRegionArt[].areas / depthBoss). */
export const DEPTH4_BOSS_SPECIES_FALLBACKS: Readonly<Record<string, {
  readonly assetKey: string;
  readonly fallbackSpeciesId: string;
}>> = {
  NRS_ASH_PILGRIM_ROAD_LORD: { assetKey: 'depth4:boss:ENC_ASH_PILGRIM_ROAD_AREA_07_BOSS', fallbackSpeciesId: 'NRS_ARMOR' },
  NRS_EMBER_HAMLET_LORD: { assetKey: 'depth4:boss:ENC_EMBER_HAMLET_AREA_07_BOSS', fallbackSpeciesId: 'NRS_WISP' },
  NRS_REVERSE_STYX_LORD: { assetKey: 'depth4:boss:ENC_REVERSE_STYX_AREA_07_BOSS', fallbackSpeciesId: 'NRS_SKELETON' },
  NRS_NAMELESS_GRAVE_HILL_LORD: { assetKey: 'depth4:boss:ENC_NAMELESS_GRAVE_HILL_AREA_07_BOSS', fallbackSpeciesId: 'NRS_ARMOR' },
  NRS_ASH_PILGRIM: { assetKey: 'depth4:boss:ENC_NG_DEPTH_4_ASH_PILGRIM', fallbackSpeciesId: 'NRS_SHELL' },
};

/** Depth 4 battle background placeholders by area prefix (override via registeredRegionArt[].areas / depthBoss). */
export const DEPTH4_AREA_BG_FALLBACKS: readonly {
  readonly prefix: string;
  readonly assetKeyPrefix: string;
  readonly fallback: AdoptedBattleBackgroundKey;
}[] = [
  { prefix: 'ASH_PILGRIM_ROAD_AREA_', assetKeyPrefix: 'depth4:bg:ash-pilgrim-road', fallback: 'COLLAPSED_ROAD' },
  { prefix: 'EMBER_HAMLET_AREA_', assetKeyPrefix: 'depth4:bg:ember-hamlet', fallback: 'OLD_TOWN_GUARDHOUSE' },
  { prefix: 'REVERSE_STYX_AREA_', assetKeyPrefix: 'depth4:bg:reverse-styx', fallback: 'OLD_SLUICE' },
  { prefix: 'NAMELESS_GRAVE_HILL_AREA_', assetKeyPrefix: 'depth4:bg:nameless-grave-hill', fallback: 'INNER_OSSUARY' },
];

export const DEPTH4_ENCOUNTER_BG_FALLBACKS: readonly {
  readonly prefix: string;
  readonly assetKeyPrefix: string;
  readonly fallback: AdoptedBattleBackgroundKey;
}[] = [
  { prefix: 'ENC_AP', assetKeyPrefix: 'depth4:bg:ash-pilgrim-road', fallback: 'COLLAPSED_ROAD' },
  { prefix: 'ENC_ASH_PILGRIM_ROAD_', assetKeyPrefix: 'depth4:bg:ash-pilgrim-road', fallback: 'COLLAPSED_ROAD' },
  { prefix: 'ENC_EH', assetKeyPrefix: 'depth4:bg:ember-hamlet', fallback: 'OLD_TOWN_GUARDHOUSE' },
  { prefix: 'ENC_EMBER_HAMLET_', assetKeyPrefix: 'depth4:bg:ember-hamlet', fallback: 'OLD_TOWN_GUARDHOUSE' },
  { prefix: 'ENC_RS', assetKeyPrefix: 'depth4:bg:reverse-styx', fallback: 'OLD_SLUICE' },
  { prefix: 'ENC_REVERSE_STYX_', assetKeyPrefix: 'depth4:bg:reverse-styx', fallback: 'OLD_SLUICE' },
  { prefix: 'ENC_NG', assetKeyPrefix: 'depth4:bg:nameless-grave-hill', fallback: 'INNER_OSSUARY' },
  { prefix: 'ENC_NAMELESS_GRAVE_HILL_', assetKeyPrefix: 'depth4:bg:nameless-grave-hill', fallback: 'INNER_OSSUARY' },
];

/** 6 Tier 3 job portrait asset registry (12 adopted WebP portraits: normal + demon form per job). */
export const DEPTH4_TIER3_PORTRAIT_PLACEHOLDERS: Readonly<Record<string, {
  readonly normalAssetKey: string;
  readonly formAssetKey: string;
  readonly fallbackSilhouetteSource: string;
}>> = {
  RIFT_KNIGHT: {
    normalAssetKey: 'tier3:portrait:RIFT_KNIGHT:normal',
    formAssetKey: 'tier3:portrait:RIFT_KNIGHT:form',
    fallbackSilhouetteSource: './art/jobPilot/rift-knight-normal.webp',
  },
  GHOST_GENERAL: {
    normalAssetKey: 'tier3:portrait:GHOST_GENERAL:normal',
    formAssetKey: 'tier3:portrait:GHOST_GENERAL:form',
    fallbackSilhouetteSource: './art/jobPilot/ghost-general-normal.webp',
  },
  TIME_WARDEN: {
    normalAssetKey: 'tier3:portrait:TIME_WARDEN:normal',
    formAssetKey: 'tier3:portrait:TIME_WARDEN:form',
    fallbackSilhouetteSource: './art/jobPilot/time-warden-normal.webp',
  },
  SANCTUARY: {
    normalAssetKey: 'tier3:portrait:SANCTUARY:normal',
    formAssetKey: 'tier3:portrait:SANCTUARY:form',
    fallbackSilhouetteSource: './art/jobPilot/sanctuary-normal.webp',
  },
  OATH_HERO: {
    normalAssetKey: 'tier3:portrait:OATH_HERO:normal',
    formAssetKey: 'tier3:portrait:OATH_HERO:form',
    fallbackSilhouetteSource: './art/jobPilot/oath-hero-normal.webp',
  },
  SOUL_MASTER: {
    normalAssetKey: 'tier3:portrait:SOUL_MASTER:normal',
    formAssetKey: 'tier3:portrait:SOUL_MASTER:form',
    fallbackSilhouetteSource: './art/jobPilot/soul-master-normal.webp',
  },
};

/** 22 map art targets (Depth 3 + Depth 4, 11 targets each) currently reusing adoptedBasinArt. */
export const DEPTH4_MAP_PLACEHOLDER_KEYS = {
  depth3: [
    'map:depth3:base', 'map:depth3:territory:NR_ARTISAN_GRAVEYARD', 'map:depth3:territory:NR_MERCENARY_LODGE',
    'map:depth3:territory:NR_TRIAL_CORRIDOR', 'map:depth3:territory:NR_DEMON_ALTAR',
    'map:depth3:route', 'map:depth3:exit', 'map:depth3:fog', 'map:depth3:unexplored',
    'map:depth3:regionPin', 'map:depth3:depthBossPin',
  ],
  depth4: [
    'map:depth4:base', 'map:depth4:territory:NR_ASH_PILGRIM_ROAD', 'map:depth4:territory:NR_EMBER_HAMLET',
    'map:depth4:territory:NR_REVERSE_STYX', 'map:depth4:territory:NR_NAMELESS_GRAVE_HILL',
    'map:depth4:route', 'map:depth4:exit', 'map:depth4:fog', 'map:depth4:unexplored',
    'map:depth4:regionPin', 'map:depth4:depthBossPin',
  ],
} as const;

/** 3 demon-form VFX targets awaiting dots delivery. */
export const DEPTH4_DEMON_VFX_PLACEHOLDER_KEYS = [
  'vfx:demon-form:cutin-bg',
  'vfx:demon-form:ember-flame',
  'vfx:demon-form:ash-feathers',
] as const;
