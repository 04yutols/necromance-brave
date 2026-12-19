export interface DepthMapPoint {
  readonly x: number;
  readonly y: number;
}

export type DepthUnlockCondition =
  | { readonly kind: 'INITIAL' }
  | { readonly kind: 'REGION_CLEAR'; readonly regionId: string }
  | { readonly kind: 'DEPTH_BOSS_VICTORY'; readonly depthId: string; readonly regionId: string; readonly areaId: string };

export type DepthSlotRouteOrigin =
  | { readonly kind: 'ENTRANCE' }
  | { readonly kind: 'REGION'; readonly regionId: string };

export interface DepthMapEntryDefinition {
  readonly label: string;
  readonly pin: DepthMapPoint;
  readonly exitArt: string | null;
  readonly width?: number;
}

export interface DepthMapSlotDefinition {
  readonly slotIndex: number;
  readonly regionId: string | null;
  readonly pin: DepthMapPoint;
  readonly unlock: DepthUnlockCondition | null;
  readonly routeFrom?: DepthSlotRouteOrigin | null;
  readonly planned?: boolean;
}

export interface DepthMapDefinition {
  readonly base: string | null;
  readonly fog: string | null;
  readonly unexplored: string | null;
  readonly entry: DepthMapEntryDefinition | null;
  readonly slots: readonly DepthMapSlotDefinition[];
}

export interface DepthBossDefinition {
  readonly regionId: string | null;
  readonly areaId: string | null;
  readonly encounterId: string | null;
  readonly targetWinRate: number | null;
  readonly rematchable: boolean;
  readonly necromancyRate: number | null;
  readonly notice?: string | null;
  readonly arrival?: string | null;
}

export interface DepthGrowthSkillUnlock {
  readonly level: number;
  readonly abilityId: string;
  readonly planned?: boolean;
}

export interface DepthGrowthDefinition {
  readonly levelCap: number | null;
  readonly equipmentSet: string | null;
  readonly equipmentPlanned?: boolean;
  readonly skills: readonly DepthGrowthSkillUnlock[];
}

export interface DepthDefinition {
  readonly depthId: string;
  readonly depth: number;
  readonly label: string;
  readonly definitionVersion: string;
  readonly map: DepthMapDefinition;
  readonly unlock: DepthUnlockCondition;
  readonly depthBoss: DepthBossDefinition | null;
  readonly growth: DepthGrowthDefinition;
}

export interface DepthShapeValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}
