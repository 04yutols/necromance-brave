/** Explicit audit fixtures, never normal acquisition, reachability or save progression. */
export const necromanceAuditProfiles = {
  STANDARD: { depth: 3, highestSafeDepth: 3, hero: 3, necromancy: 3, individual: 3, weaponDepth: 1 },
  HERO_PLUS: { depth: 3, highestSafeDepth: 3, hero: 5, necromancy: 3, individual: 3, weaponDepth: 1 },
  NECROMANCY_PLUS: { depth: 3, highestSafeDepth: 3, hero: 3, necromancy: 8, individual: 3, weaponDepth: 1 },
  INDIVIDUAL_PLUS: { depth: 3, highestSafeDepth: 3, hero: 3, necromancy: 3, individual: 5, weaponDepth: 1 },
  WEAPON_COMPARISON: { depth: 3, highestSafeDepth: 3, hero: 3, necromancy: 3, individual: 3, weaponDepth: 3 },
} as const;
export type NecromanceAuditProfile = keyof typeof necromanceAuditProfiles;

// NB2-04: finite protection must cover a telegraphed elite hit at matched cultivation.
export const necromanceAuditedCombatTuning = { guardPowerScale: 30, rescueUsesHeroCultivation: true } as const;
