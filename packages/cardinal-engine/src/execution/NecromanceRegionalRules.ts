import { authoringCatalog } from '../authoring/necromance/AuthoringCatalog.js';
import { authoringJson, authoringObject } from '../authoring/necromance/AuthoringInput.js';
import { MASTER_PROVENANCE } from '../data/masters.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { NecromanceRules as Foundation, necromanceFail, necromanceInteger } from '../necromance/NecromanceRules.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { CardinalFloorScaler as Scaler } from '../scaling/CardinalFloorScaler.js';
import { NecromanceExecutionRules as Execution } from './NecromanceExecutionRules.js';

export const NECROMANCE_REGIONAL_VERSION = 'NB-REGIONAL-AUDIT-1.0.0';
export const NECROMANCE_REGIONAL_GENERATOR = 'NB-REGIONAL-GENERATOR-1.0.0';

type Habitat = {
  terrain: string;
  control: 'RUINS' | 'SETTLED' | 'GARRISON';
  hazard: 'NONE' | 'POISON' | 'STUN';
  supply: 'OPEN' | 'SCARCE' | 'CHECKPOINT';
  primary: string;
  secondary: string;
};
const habitats: Record<string, Habitat> = {
  NR_FALLEN_CAPITAL: { terrain: 'RUBBLE', control: 'RUINS', hazard: 'NONE', supply: 'OPEN', primary: 'NRS_WOLF', secondary: 'NRS_SHELL' },
  NR_GHOST_CITY: { terrain: 'REFUGES', control: 'SETTLED', hazard: 'NONE', supply: 'OPEN', primary: 'NRS_WISP', secondary: 'NRS_WOLF' },
  NR_FORGOTTEN_RIDGE: { terrain: 'RIDGES', control: 'RUINS', hazard: 'STUN', supply: 'SCARCE', primary: 'NRS_WOLF', secondary: 'NRS_WISP' },
  NR_WAR_FORT: { terrain: 'RAMPARTS', control: 'GARRISON', hazard: 'STUN', supply: 'CHECKPOINT', primary: 'NRS_SHELL', secondary: 'NRS_WOLF' },
  NR_OLD_TEMPLE: { terrain: 'CRYPTS', control: 'RUINS', hazard: 'STUN', supply: 'SCARCE', primary: 'NRS_WISP', secondary: 'NRS_SHELL' },
  NR_WAILING_BASIN: { terrain: 'SILT', control: 'SETTLED', hazard: 'POISON', supply: 'OPEN', primary: 'NRS_SHELL', secondary: 'NRS_WOLF' },
  NR_DEEP_GATEWAY: { terrain: 'PASSES', control: 'GARRISON', hazard: 'NONE', supply: 'CHECKPOINT', primary: 'NRS_WOLF', secondary: 'NRS_SHELL' },
  NR_CORRUPT_FOREST: { terrain: 'ROOTS', control: 'SETTLED', hazard: 'POISON', supply: 'SCARCE', primary: 'NRS_WISP', secondary: 'NRS_WOLF' },
  NR_CASTLE_GATE: { terrain: 'BASTIONS', control: 'GARRISON', hazard: 'STUN', supply: 'CHECKPOINT', primary: 'NRS_SHELL', secondary: 'NRS_WOLF' },
  NR_CASTLE_LABS: { terrain: 'VAULTS', control: 'GARRISON', hazard: 'POISON', supply: 'SCARCE', primary: 'NRS_WISP', secondary: 'NRS_SHELL' },
  NR_THRONE_APPROACH: { terrain: 'APPROACH', control: 'GARRISON', hazard: 'STUN', supply: 'CHECKPOINT', primary: 'NRS_SHELL', secondary: 'NRS_WISP' },
};
const geometry = {
  camp: ['APPROACH'],
  approach: ['SURVEY', 'HABITAT'],
  survey: ['APPROACH', 'EXIT'],
  habitat: ['EXIT'],
} as const;
const terrainRequiringSurvey = ['RUBBLE', 'RIDGES', 'SILT', 'ROOTS'];
const provisionDivisor = { OPEN: 0, SCARCE: 5, CHECKPOINT: 4 } as const;
export const necromanceRegionalProfiles = ['STANDARD', 'LOW_GROWTH', 'OLD_WEAPON', 'UNDERPREPARED'] as const;
export type NecromanceRegionalProfile = typeof necromanceRegionalProfiles[number];

export class NecromanceRegionalRules {
  static snapshot() {
    return structuredClone({ version: NECROMANCE_REGIONAL_GENERATOR, habitats, geometry, terrainRequiringSurvey, provisionDivisor,
      profiles: necromanceRegionalProfiles, encounterSpeciesWeight: [2, 1], range: [2, 99], lowGrowthDivisor: 2, olderWeaponDepths: 3, underpreparedDivisor: 4,
      chapters: authoringCatalog.chapters.map(({ id, minDepth, maxDepth, regionId, encounterScaling }) => ({ id, minDepth, maxDepth, regionId, encounterScaling })) });
  }

  static profile(depth: number, profile: NecromanceRegionalProfile) {
    necromanceInteger(depth, 2, 99, '$.depth');
    if (!necromanceRegionalProfiles.includes(profile)) necromanceFail('INVALID_REGIONAL_PROFILE', '$.profile', 'AUTH-02', 'Unknown regional audit profile');
    const cap = Foundation.levelCap(depth);
    const divisor = profile === 'UNDERPREPARED' ? 4 : profile === 'LOW_GROWTH' ? 2 : 1;
    const level = Math.max(1, Math.floor(cap / divisor));
    return { depth, level, weaponDepth: profile === 'UNDERPREPARED' ? 1 : profile === 'OLD_WEAPON' ? Math.max(1, depth - 3) : depth, purse: Scaler.getBaseCol(depth) };
  }

  static generate(value: unknown) {
    if (value && typeof value === 'object' && (Object.getOwnPropertySymbols(value).length ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)))) {
      necromanceFail('NON_JSON_DATA', '$', 'AUTH-01', 'Expected a plain regional input');
    }
    const input = authoringObject(value, ['generatorVersion', 'seed', 'depth'], '$');
    if (input.generatorVersion !== NECROMANCE_REGIONAL_GENERATOR) necromanceFail('INVALID_REGIONAL_GENERATOR', '$.generatorVersion', 'AUTH-02', 'Unknown regional generator');
    const seed = input.seed as number, depth = input.depth as number;
    necromanceInteger(seed, 0, 0xffffffff, '$.seed');
    necromanceInteger(depth, 2, 99, '$.depth');
    const chapter = authoringCatalog.chapters.find(c => c.minDepth <= depth && depth <= c.maxDepth)!;
    const habitat = habitats[chapter.regionId];
    const provenance = { masterDigest: MASTER_PROVENANCE.masterDataDigest, foundationVersion: Foundation.version, scalerVersion: Scaler.version,
      rulesDigest: Execution.binding(NECROMANCE_REGIONAL_VERSION).rulesDigest };
    const rng = new SeededPRNG(Number.parseInt(sha256(canonicalJson([NECROMANCE_REGIONAL_GENERATOR, seed, depth, chapter.regionId])).slice(0, 8), 16));
    const speciesId = rng.pick([habitat.primary, habitat.primary, habitat.secondary]);
    const species = Foundation.species(speciesId);
    const objective = habitat.control === 'SETTLED' ? 'RESCUE' : 'DEFEAT';
    const rank = habitat.control === 'GARRISON' && rng.nextInt(0, 2) === 0 ? 'ELITE' : 'NORMAL';
    const encounter = Execution.encounter(depth, speciesId, rank);
    const divisor = provisionDivisor[habitat.supply];
    const supplyCost = divisor ? Math.floor(Scaler.getBaseCol(depth) / divisor) : 0;
    const bodyEligible = objective === 'DEFEAT';
    const suggestedCore = habitat.hazard === 'STUN' ? 'BINDING' : habitat.hazard === 'POISON' || objective === 'RESCUE' ? 'WARD' : 'DOMINION';
    const suggestedSpeciesId = suggestedCore === 'BINDING' ? 'NRS_WISP' : suggestedCore === 'WARD' ? 'NRS_SHELL' : 'NRS_WOLF';
    const payload = { kind: 'NECROMANCE_REGIONAL_PACKAGE' as const, scope: 'LOCAL_EXPEDITION_AUDIT_NOT_CAMPAIGN' as const,
      generatorVersion: NECROMANCE_REGIONAL_GENERATOR, input: { generatorVersion: NECROMANCE_REGIONAL_GENERATOR, depth, seed }, provenance,
      geography: { chapterId: chapter.id, regionId: chapter.regionId, depth, scalingFloor: depth, terrain: habitat.terrain, control: habitat.control },
      geometry: structuredClone(geometry), work: { survey: { kind: 'SURVEY' as const, col: 0 }, habitat: {
        requiresSurvey: terrainRequiringSurvey.includes(habitat.terrain),
        kind: objective === 'RESCUE' ? 'RESCUE' as const : 'HUNT' as const, supply: habitat.supply, supplyCost, objective, hazard: habitat.hazard,
        encounter, body: bodyEligible ? { origin: 'ECOLOGICAL_MONSTER' as const, speciesId, abilityId: species.abilityId } : null,
      } }, response: { suggestedCore, suggestedSpeciesId, availableBodies: [habitat.primary, habitat.secondary] } } as const;
    return { ...payload, digest: sha256(canonicalJson(payload)) };
  }

  static validate(value: unknown) {
    authoringJson(value);
    if (!value || typeof value !== 'object' || !('input' in value)) necromanceFail('INVALID_REGIONAL_PACKAGE', '$', 'AUTH-02', 'Expected regional package');
    const expected = this.generate(value.input);
    if (canonicalJson(value) !== canonicalJson(expected)) necromanceFail('REGIONAL_PACKAGE_DRIFT', '$', 'GOV-04', 'Regenerate the exact regional package');
    return { valid: true, digest: expected.digest };
  }
}
