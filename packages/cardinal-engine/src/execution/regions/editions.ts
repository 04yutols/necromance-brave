import definitions from './editions.json' with { type: 'json' };

export const regionBossBpsFields = ['bossHpBps', 'bossAttackBps', 'bossDefBps'] as const;

export interface DepthGrowthEdition {
  readonly depth: number;
  readonly levelCap: number;
  readonly equipmentSet: string;
  readonly skills: readonly { readonly level: number; readonly abilityId: string }[];
}

type Edition = {
  readonly depthGrowth?: DepthGrowthEdition;
  readonly regionId: string;
  readonly areaIds: readonly string[];
  readonly funeralProcession?: boolean;
  readonly checkpoint?: boolean;
  readonly openingPreparation?: boolean;
  readonly openingClueGate?: boolean;
  readonly openingShell?: { readonly encounterIds: readonly string[]; readonly closedReductionBps: number };
  readonly heroSkillsLv17To20?: boolean;
  readonly questIds?: readonly string[];
  readonly bossBalance?: Readonly<Partial<Record<string, Partial<Record<(typeof regionBossBpsFields)[number], number>>>>>;
  readonly balanceVersion: string;
  readonly versions: Readonly<Record<'supply' | 'campaign' | 'equipment', string>>;
  readonly parents: Readonly<Record<'supply' | 'campaign' | 'equipment', string>>;
};

export const regionEditions: readonly Edition[] = definitions.editions;
const byVersion = new Map<string, { edition: Edition; parent: string; base: string }>();
for (const edition of regionEditions) {
  for (const family of ['supply', 'campaign', 'equipment'] as const) {
    const version = edition.versions[family];
    const parent = edition.parents[family];
    if (byVersion.has(version) || version === parent) {
      throw new Error(`Duplicate or self-referencing region edition: ${version}`);
    }
    byVersion.set(version, { edition, parent, base: byVersion.get(parent)?.base ?? parent });
  }
}

export function hasNecromanceOpeningPreparation(version: string): boolean {
  const entry = byVersion.get(version);
  return entry !== undefined && (entry.edition.openingPreparation === true || hasNecromanceOpeningPreparation(entry.parent));
}

export function regionEditionForVersion(version: string) {
  return byVersion.get(version);
}

export function regionEditionBaseVersion(version: string) {
  return byVersion.get(version)?.base ?? version;
}

/** Ordered snapshots inherited by all three execution families. */
export function depthGrowthForVersion(version: string): DepthGrowthEdition[] {
  const result: DepthGrowthEdition[] = [];
  for (let entry = byVersion.get(version); entry; entry = byVersion.get(entry.parent)) {
    if (entry.edition.depthGrowth) result.unshift(entry.edition.depthGrowth);
  }
  return result;
}
