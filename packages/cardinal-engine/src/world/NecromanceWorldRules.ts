import { NECROMANCE_CAMPAIGN_VERSION } from '../story/NecromanceCampaignPackage.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';

export const NECROMANCE_WORLD_VERSION = 'NB-WORLD-1.0.0';
export const NECROMANCE_SUPPLY_CONTACT_VERSION = 'NB-SUPPLY-CONTACT-1.0.0';
export const isNecromanceWorldVersion = (version: string) =>
  version === NECROMANCE_WORLD_VERSION || version === NECROMANCE_SUPPLY_CONTACT_VERSION || version === NECROMANCE_CAMPAIGN_VERSION;

export const necromanceSupplyContactRules = { purchaseTicks: 1, treatmentTicks: 2 } as const;

const contract = {
  movementTicks: 3, investigationTicks: 2, handlingTicks: 1, preparationTicks: 2,
  optionalTravelTicks: 2, optionalExpiresAt: 96, maxWaitTicks: 24,
  phases: ['EXPIRY', 'SETTLEMENT', 'CLAIM', 'DECISION'],
} as const;

export class NecromanceWorldRules {
  static snapshot() { return structuredClone(contract); }

  static chooseClaim(seed: number, instanceId: string, tick: number, candidates: readonly string[]) {
    const ordered = [...new Set(candidates)].sort();
    if (!ordered.length) throw new Error('EMPTY_WORLD_CLAIM');
    const domain = canonicalJson([NECROMANCE_WORLD_VERSION, seed, instanceId, tick, 0, 1, ordered]);
    return { candidates: ordered, winnerId: new SeededPRNG(Number.parseInt(sha256(domain).slice(0, 8), 16)).pick(ordered) };
  }
}
