import { depthGrowthForVersion } from './regions/editions.js';
import { config } from '../data/masters.js';
import { NecromanceRules, necromanceFail } from '../necromance/NecromanceRules.js';
import { hasNecromanceMonsterVarietyVersion, hasNecromanceRegionG } from '../world/NecromanceWorldRules.js';

export const NECROMANCE_ENEMY_CATALOG_V1_VERSION = 'NB-ENEMY-CATALOG-1.0.0' as const;
export const NECROMANCE_REGION_COMPLETION_VERSION = 'NB-REGION-COMPLETION-1.0.0' as const;

export type NecromanceEnemyRefKind = 'SPECIES' | 'ENEMY_ONLY';

export type NecromanceEnemyTargetRef =
  | { readonly kind: 'SPECIES'; readonly speciesId: string }
  | { readonly kind: 'ENEMY_ONLY'; readonly enemyId: string };

export interface NecromanceEnemyOnlyDefinition {
  readonly id: string;
  readonly skeleton: string;
  readonly label: string;
  readonly silhouette: 'abyssal-executioner';
  readonly bodyEligible: false;
  readonly recruitable: false;
  readonly catalogVersion: typeof NECROMANCE_ENEMY_CATALOG_V1_VERSION;
}

const enemyOnlyCatalogV1: readonly NecromanceEnemyOnlyDefinition[] = [
  {
    id: 'NRE_ABYSSAL_EXECUTIONER',
    skeleton: 'SKEL_DEMON',
    label: '深淵執行者',
    silhouette: 'abyssal-executioner',
    bodyEligible: false,
    recruitable: false,
    catalogVersion: NECROMANCE_ENEMY_CATALOG_V1_VERSION,
  },
] as const;

export type ResolvedNecromanceEnemyTarget =
  | {
      readonly kind: 'SPECIES';
      readonly id: string;
      readonly speciesId: string;
      readonly enemyId: null;
      readonly skeleton: string;
      readonly skeletonDefinition: ReturnType<typeof NecromanceRules.species>['skeletonDefinition'];
      readonly label: string;
      readonly silhouette: 'wolf' | 'shell' | 'wisp' | 'slime' | 'skeleton' | 'armor' | 'unknown';
      readonly bodyEligible: true;
      readonly recruitable: true;
      readonly catalogVersion: null;
    }
  | {
      readonly kind: 'ENEMY_ONLY';
      readonly id: string;
      readonly speciesId: null;
      readonly enemyId: string;
      readonly skeleton: string;
      readonly skeletonDefinition: ReturnType<typeof NecromanceRules.species>['skeletonDefinition'];
      readonly label: string;
      readonly silhouette: NecromanceEnemyOnlyDefinition['silhouette'];
      readonly bodyEligible: false;
      readonly recruitable: false;
      readonly catalogVersion: typeof NECROMANCE_ENEMY_CATALOG_V1_VERSION;
    };

function speciesSilhouetteForSkeleton(skeleton: string): 'wolf' | 'shell' | 'wisp' | 'slime' | 'skeleton' | 'armor' | 'unknown' {
  switch (skeleton) {
    case 'SKEL_WOLF': return 'wolf';
    case 'SKEL_INSECT': return 'shell';
    case 'SKEL_WRAITH': return 'wisp';
    case 'SKEL_SLIME': return 'slime';
    case 'SKEL_SKELETON': return 'skeleton';
    case 'SKEL_ARMOR': return 'armor';
    default: return 'unknown';
  }
}

export function isNecromanceEnemyTargetRef(value: unknown): value is NecromanceEnemyTargetRef {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.kind === 'SPECIES') {
    return Object.keys(candidate).length === 2 && typeof candidate.speciesId === 'string' && candidate.speciesId.length > 0;
  }
  if (candidate.kind === 'ENEMY_ONLY') {
    return Object.keys(candidate).length === 2 && typeof candidate.enemyId === 'string' && candidate.enemyId.length > 0;
  }
  return false;
}

export function normalizeNecromanceEnemyTargetRef(
  target: NecromanceEnemyTargetRef | string,
): NecromanceEnemyTargetRef {
  if (typeof target === 'string') {
    if (!target) {
      necromanceFail('UNKNOWN_SPECIES', 'speciesId', 'HERO-04', 'Enemy target speciesId must be non-empty');
    }
    return { kind: 'SPECIES', speciesId: target };
  }
  if (!isNecromanceEnemyTargetRef(target)) {
    necromanceFail('INVALID_ENEMY_TARGET', 'enemyTarget', 'HERO-04', 'Invalid enemy target reference');
  }
  return target;
}

export function enemyTargetFromEncounterRef(ref: {
  readonly enemyTarget?: NecromanceEnemyTargetRef;
  readonly speciesId?: string;
}): NecromanceEnemyTargetRef {
  if (ref.enemyTarget !== undefined) {
    if (!isNecromanceEnemyTargetRef(ref.enemyTarget)) {
      necromanceFail('INVALID_ENEMY_TARGET', 'enemyTarget', 'HERO-04', 'Encounter enemyTarget tag is invalid');
    }
    if (ref.enemyTarget.kind === 'SPECIES' && ref.speciesId !== undefined && ref.speciesId !== ref.enemyTarget.speciesId) {
      necromanceFail('INVALID_ENEMY_TARGET', 'enemyTarget', 'HERO-04', 'Encounter speciesId disagrees with SPECIES tag');
    }
    return ref.enemyTarget;
  }
  if (typeof ref.speciesId === 'string' && ref.speciesId.length > 0) {
    return { kind: 'SPECIES', speciesId: ref.speciesId };
  }
  necromanceFail('INVALID_ENEMY_TARGET', 'enemyTarget', 'HERO-04', 'Encounter requires speciesId or enemyTarget');
}

export class NecromanceEnemyCatalog {
  static readonly version = NECROMANCE_ENEMY_CATALOG_V1_VERSION;

  static snapshot() {
    return structuredClone({
      catalogVersion: this.version,
      enemies: enemyOnlyCatalogV1,
    });
  }

  static ids(): string[] {
    return enemyOnlyCatalogV1.map(entry => entry.id);
  }

  static get(enemyId: string) {
    const entry = enemyOnlyCatalogV1.find(candidate => candidate.id === enemyId);
    if (!entry) {
      necromanceFail('UNKNOWN_ENEMY_DEFINITION', 'enemyId', 'HERO-04', 'Unknown enemy-only definition: ' + enemyId);
    }
    const skeletonDefinition = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === entry.skeleton);
    if (!skeletonDefinition) {
      necromanceFail('UNKNOWN_SKELETON', 'skeleton', 'HERO-04', 'Unknown skeleton code for enemy-only definition: ' + entry.skeleton);
    }
    return {
      ...structuredClone(entry),
      skeletonDefinition: structuredClone(skeletonDefinition),
    };
  }

  static resolveTarget(target: NecromanceEnemyTargetRef | string): ResolvedNecromanceEnemyTarget {
    const normalized = normalizeNecromanceEnemyTargetRef(target);
    if (normalized.kind === 'SPECIES') {
      const sp = NecromanceRules.species(normalized.speciesId);
      return {
        kind: 'SPECIES',
        id: sp.id,
        speciesId: sp.id,
        enemyId: null,
        skeleton: sp.skeleton,
        skeletonDefinition: sp.skeletonDefinition,
        label: sp.skeletonDefinition.nameJa,
        silhouette: speciesSilhouetteForSkeleton(sp.skeleton),
        bodyEligible: true,
        recruitable: true,
        catalogVersion: null,
      };
    }
    const enemy = this.get(normalized.enemyId);
    return {
      kind: 'ENEMY_ONLY',
      id: enemy.id,
      speciesId: null,
      enemyId: enemy.id,
      skeleton: enemy.skeleton,
      skeletonDefinition: enemy.skeletonDefinition,
      label: enemy.label,
      silhouette: enemy.silhouette,
      bodyEligible: false,
      recruitable: false,
      catalogVersion: enemy.catalogVersion,
    };
  }
}

const LEGACY_V1_SPECIES_IDS = new Set(['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP']);

export function availableEnemyOnlyIdsForVersion(rulesetVersion: string): string[] {
  return hasNecromanceRegionG(rulesetVersion) ? NecromanceEnemyCatalog.ids() : [];
}

export function resolveNecromanceEnemyTarget(
  target: NecromanceEnemyTargetRef | string,
  rulesetVersion?: string,
): ResolvedNecromanceEnemyTarget {
  const normalized = normalizeNecromanceEnemyTargetRef(target);
  if (normalized.kind === 'SPECIES') {
    if (rulesetVersion !== undefined) {
      const allowed: readonly string[] = hasNecromanceMonsterVarietyVersion(rulesetVersion)
        ? [...NecromanceRules.snapshot().species, ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 2) ? NecromanceRules.depthTwo().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 3) ? NecromanceRules.depthThree().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 4) ? NecromanceRules.depthFour().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 5) ? NecromanceRules.depthFive().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 6) ? NecromanceRules.depthSix().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 7) ? NecromanceRules.depthSeven().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 8) ? NecromanceRules.depthEight().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 9) ? NecromanceRules.depthNine().species : []), ...(depthGrowthForVersion(rulesetVersion).some(g => g.depth === 10) ? NecromanceRules.depthTen().species : [])].map(s => s.id)
        : NecromanceRules.snapshot().species.filter(s => LEGACY_V1_SPECIES_IDS.has(s.id)).map(s => s.id);
      if (!allowed.includes(normalized.speciesId)) {
        necromanceFail('UNKNOWN_SPECIES', 'speciesId', 'HERO-04', 'Species is not available in this execution version');
      }
    }
    return NecromanceEnemyCatalog.resolveTarget(normalized);
  }
  if (rulesetVersion !== undefined && !availableEnemyOnlyIdsForVersion(rulesetVersion).includes(normalized.enemyId)) {
    necromanceFail('UNKNOWN_ENEMY_DEFINITION', 'enemyId', 'HERO-04', 'Enemy-only definition is not available in this execution version');
  }
  return NecromanceEnemyCatalog.resolveTarget(normalized);
}
