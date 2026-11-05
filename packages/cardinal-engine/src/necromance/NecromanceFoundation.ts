import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { MASTER_PROVENANCE } from '../data/masters.js';
import foundationProvenance from '../generated/necromance/provenance.json' with { type: 'json' };
import foundationManifest from '../generated/necromance/manifest.json' with { type: 'json' };
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { SyllableNameGenerator } from '../naming/SyllableNameGenerator.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { NecromanceRules, necromanceFail, necromanceInteger } from './NecromanceRules.js';
import { NecromanceContractError } from './NecromanceTypes.js';
import type { NecromanceFoundationIntent, NecromanceGrowth, NecromanceUndeadIntent, NecromanceOrigin, NecromanceCore, NecromancePolicy } from './NecromanceTypes.js';

export const NECROMANCE_FOUNDATION_MANIFEST = foundationManifest;
const object = (v: unknown, keys: string[], path: string): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).sort().join(',') !== [...keys].sort().join(',')) necromanceFail('INVALID_OBJECT', path, 'AUTH-02', 'Missing or unknown fields');
  return v as Record<string, unknown>;
};
const id = (v: unknown, path: string): string => {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(v)) necromanceFail('INVALID_ID', path, 'AUTH-01', 'Expected stable ID, 1..96 ASCII letters, digits, underscores or hyphens');
  return v;
};
const integer = (v: unknown, min: number, max: number, path: string): number => { necromanceInteger(v as number, min, max, path); return v as number; };
const choice = <T extends string>(v: unknown, choices: readonly T[], path: string): T => {
  if (!choices.includes(v as T)) necromanceFail('INVALID_ENUM', path, 'AUTH-02', 'Unknown contract value');
  return v as T;
};
const growth = (v: unknown, path: string): NecromanceGrowth => {
  const g = object(v, ['level', 'xp'], path); const result = { level: g.level as number, xp: g.xp as number };
  NecromanceRules.assertGrowth(result, path); return result;
};
export function parseNecromanceFoundationIntent(value: unknown): NecromanceFoundationIntent {
  const v = object(value, ['foundationVersion', 'seed', 'protagonistId', 'depth', 'highestSafeDepth', 'growth', 'core', 'undead', 'deployedIds'], '$');
  if (v.foundationVersion !== NecromanceRules.version) necromanceFail('UNSUPPORTED_VERSION', '$.foundationVersion', 'AUTH-02', 'Unsupported foundation version');
  const g = object(v.growth, ['hero', 'necromancy'], '$.growth');
  if (!Array.isArray(v.undead) || v.undead.length > 12 || !Array.isArray(v.deployedIds) || v.deployedIds.length > 3) necromanceFail('PARTY_LIMIT', '$.undead', 'UNDEAD-01', 'At most twelve owned and three deployed individuals');
  const undead: NecromanceUndeadIntent[] = v.undead.map((entry: unknown, i: number) => {
    const path = `$.undead[${i}]`, u = object(entry, ['individualId', 'origin', 'growth', 'policy'], path);
    if (!u.origin || (u.origin as { kind?: unknown }).kind !== 'ECOLOGICAL_MONSTER') necromanceFail('INELIGIBLE_ORIGIN', path + '.origin', 'HERO-04', 'Only explicitly eligible ecological monsters are allowed');
    const o = object(u.origin, ['kind', 'speciesId', 'encounterId', 'bodyId', 'opportunityId', 'victoryResultId'], path + '.origin');
    const speciesId = id(o.speciesId, path + '.origin.speciesId'); NecromanceRules.species(speciesId);
    return { individualId: id(u.individualId, path + '.individualId'), growth: growth(u.growth, path + '.growth'), policy: choice<NecromancePolicy>(u.policy, ['ASSAULT', 'GUARD', 'DISRUPT'], path + '.policy'),
      origin: { kind: 'ECOLOGICAL_MONSTER', speciesId, encounterId: id(o.encounterId, path + '.origin.encounterId'), bodyId: id(o.bodyId, path + '.origin.bodyId'), opportunityId: id(o.opportunityId, path + '.origin.opportunityId'), victoryResultId: id(o.victoryResultId, path + '.origin.victoryResultId') } };
  });
  const protagonistId = id(v.protagonistId, '$.protagonistId');
  const deployedIds = v.deployedIds.map((v: unknown, i: number) => id(v, `$.deployedIds[${i}]`));
  for (const key of ['individualId', 'bodyId', 'opportunityId'] as const) {
    const ids = undead.map(u => key === 'individualId' ? u.individualId : (u.origin as Extract<NecromanceOrigin, { kind: 'ECOLOGICAL_MONSTER' }>)[key]);
    if (new Set(ids).size !== ids.length || key === 'individualId' && ids.includes(protagonistId)) necromanceFail('DUPLICATE_ID', '$.undead', 'UNDEAD-02', 'Duplicate individual, body or acquisition opportunity');
  }
  if (new Set(deployedIds).size !== deployedIds.length || deployedIds.some(id => !undead.some(u => u.individualId === id))) necromanceFail('INVALID_DEPLOYMENT', '$.deployedIds', 'UNDEAD-01', 'Deployed IDs must be unique owned individuals');
  return { foundationVersion: NecromanceRules.version, seed: integer(v.seed, 0, 0xffffffff, '$.seed'), protagonistId, depth: integer(v.depth, 1, 100, '$.depth'), highestSafeDepth: integer(v.highestSafeDepth, 0, 100, '$.highestSafeDepth'), growth: { hero: growth(g.hero, '$.growth.hero'), necromancy: growth(g.necromancy, '$.growth.necromancy') }, core: choice<NecromanceCore>(v.core, ['DOMINION', 'BINDING', 'WARD'], '$.core'), undead, deployedIds };
}
const named = (seed: number, stableId: string) => {
  const nameSeed = Number.parseInt(sha256(canonicalJson({ purpose: 'NECROMANCE_NAME', seed, stableId })).slice(0, 8), 16);
  return SyllableNameGenerator.generateCharacterName(new SeededPRNG(nameSeed));
};

export class NecromanceFoundation {
  static generate(value: unknown) {
    const input = parseNecromanceFoundationIntent(value);
    // Normalize owned order; deployed order remains a deliberate formation choice.
    input.undead.sort((a, b) => a.individualId < b.individualId ? -1 : a.individualId > b.individualId ? 1 : 0);
    const rules = NecromanceRules.snapshot();
    const sourceSpecies = rules.species.map(s => {
      const { skeletonDefinition } = NecromanceRules.species(s.id);
      return { speciesId: s.id, skeleton: s.skeleton, originKind: 'ECOLOGICAL_MONSTER' as const,
        physicalWeakness: skeletonDefinition.weakPhys, physicalResistance: skeletonDefinition.resistPhys,
        abilityIds: ['NRA_UNDEAD_ATTACK', 'NRA_UNDEAD_GUARD', s.abilityId] };
    });
    const individuals = input.undead.map(u => {
      const origin = u.origin as Extract<NecromanceOrigin, { kind: 'ECOLOGICAL_MONSTER' }>;
      const source = sourceSpecies.find(s => s.speciesId === origin.speciesId)!;
      return { kind: 'UNDEAD' as const, ...u, name: named(input.seed, u.individualId), skeleton: source.skeleton,
        physicalWeakness: source.physicalWeakness, physicalResistance: source.physicalResistance,
        abilityIds: [...source.abilityIds], stats: NecromanceRules.undeadStats(origin.speciesId, u.growth.level, input.growth.necromancy.level) };
    });
    const payload = { kind: 'NECROMANCE_FOUNDATION' as const, schemaVersion: '1.0.0' as const, foundationVersion: NecromanceRules.version,
      capabilities: ['TYPE_VALIDATION', 'STAT_CALCULATION', 'ACTOR_GENERATION'] as const,
      input, provenance: { ...structuredClone(foundationProvenance), legacyMasterDataDigest: MASTER_PROVENANCE.masterDataDigest },
      scaling: { depth: input.depth, floor: input.depth, policy: 'DEPTH_EQUALS_FLOOR_1_TO_100' as const, snapshot: CardinalFloorScaler.computeFloorSnapshot(input.depth) },
      growthCap: NecromanceRules.levelCap(input.highestSafeDepth), rules, sourceSpecies,
      protagonist: { kind: 'PROTAGONIST' as const, id: input.protagonistId, name: named(input.seed, input.protagonistId), identity: 'DARK_DEMON_HERO_NECROMANCER' as const,
        growth: input.growth, stats: NecromanceRules.heroStats(input.growth.hero.level, input.depth), core: input.core,
        weaponReference: { kind: 'SCALER_COMPARISON_BASE' as const, depth: input.depth, atk: CardinalFloorScaler.getWeaponBaseAtk(input.depth) },
        basicAbilityIds: ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND'],
        skillSlotSources: ['HERO', 'HERO', 'NECROMANCY', 'FREE'],
        abilityCatalogIds: rules.abilities.filter(a => a.user === 'PROTAGONIST' && (!a.requiredCore || a.requiredCore === input.core)).map(a => a.id),
        // Catalog visibility is not learning. Only ordinary foundation actions are initially available.
        learnedAbilityIds: ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND', 'NRA_BIND'], form: { kind: 'UNLEARNED' as const },
        companionSoul: { kind: 'PERSONAL_COMPANION_SOUL' as const, independentActor: false, commandable: false } }, individuals,
      actors: [input.protagonistId, ...input.deployedIds],
      unimplemented: ['ACQUISITION_TRANSACTION', 'COMBAT_RUNTIME', 'FORM_TRANSITIONS', 'SAVE_CODEC', 'WORLD_RUNTIME', 'NARRATIVE_BAKE', 'UI'] };
    return { ...payload, digest: sha256(canonicalJson(payload)) };
  }
  static validate(value: unknown) {
    try {
      const seen = new Set<object>();
      const assertJson = (v: unknown, depth = 0): void => {
        if (depth > 40 || v === undefined || typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint' || typeof v === 'number' && !Number.isFinite(v)) throw new Error('Not JSON');
        if (v && typeof v === 'object') {
          if (seen.has(v) || !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) throw new Error('Not JSON');
          seen.add(v);
          for (const entry of Array.isArray(v) ? Array.from(v) : Object.values(v)) assertJson(entry, depth + 1);
          seen.delete(v);
        }
      };
      assertJson(value);
      if (!value || typeof value !== 'object' || Array.isArray(value)) necromanceFail('INVALID_PACKAGE', '$', 'AUTH-02', 'Expected foundation package');
      const expected = this.generate((value as { input?: unknown }).input);
      if (canonicalJson(value) !== canonicalJson(expected)) necromanceFail('FOUNDATION_DRIFT', '$', 'GOV-04', 'Computed data, provenance or digest differs from canonical regeneration');
      return { valid: true as const, foundationVersion: NecromanceRules.version, digest: expected.digest, diagnostics: [] };
    } catch (error) {
      if (error instanceof NecromanceContractError) return { valid: false as const, foundationVersion: NecromanceRules.version, diagnostics: [error.diagnostic] };
      return { valid: false as const, foundationVersion: NecromanceRules.version, diagnostics: [{ code: 'NON_JSON_DATA', severity: 'ERROR' as const, path: '$', ruleId: 'AUTH-01', relatedIds: [], message: 'Foundation must be finite acyclic JSON', repairHint: 'Use serializable foundation input and regenerate.' }] };
    }
  }
  static rewardPreview(value: unknown, reward: number) {
    const input = parseNecromanceFoundationIntent(value);
    return { hero: NecromanceRules.grantGrowth(input.growth.hero, reward, input.highestSafeDepth), necromancy: NecromanceRules.grantGrowth(input.growth.necromancy, reward, input.highestSafeDepth),
      individuals: Object.fromEntries(input.undead.map(u => [u.individualId, NecromanceRules.grantGrowth(u.growth, reward, input.highestSafeDepth)])) };
  }
}
export type NecromanceFoundationPackage = ReturnType<typeof NecromanceFoundation.generate>;
export type NecromanceActorDefinition = NecromanceFoundationPackage['protagonist'] | NecromanceFoundationPackage['individuals'][number];
