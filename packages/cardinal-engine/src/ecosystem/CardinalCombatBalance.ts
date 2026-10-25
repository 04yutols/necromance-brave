import data from '../data/combat_balance_profiles.json' with { type: 'json' };
import type { BehaviorNode } from './CardinalMonsterAndSoulGenerator.js';

export interface BossBehaviorProfile {
  floor: number;
  multiplier: number;
  gimmickMultiplier: number;
  gimmickWeight: number;
  gimmickCooldown: number;
  ailment: string;
  ailmentChance: number;
  additionalAilments?: { id: string; chance: number }[];
  mainFactors?: number[];
  mainWeights?: number[];
  clearInnateAilments?: boolean;
  gimmickTelegraphed?: boolean;
}
export const COMBAT_BALANCE_PROFILES: { schemaVersion: string; scope: string; profiles: BossBehaviorProfile[] } = data;

/** Applies audited skill parameters only; floor HP, ATK and equipment scaling stay in CardinalFloorScaler. */
export function applyBossBehaviorProfile(floor: number, nodes: BehaviorNode[]): void {
  const profile = COMBAT_BALANCE_PROFILES.profiles.find(p => p.floor === floor);
  if (!profile) return;
  const factors = profile.mainFactors ?? [1, 1.2, 1.5];
  for (const [index, node] of nodes.entries()) {
    node.damageMult = profile.multiplier * (node.sealMilestone ? profile.gimmickMultiplier : factors[index]);
    node.targetRule = 'ALL'; node.baseDelay = 4; node.postDelay = 0;
    if (profile.clearInnateAilments) { delete node.ailment; delete node.ailmentChance; delete node.additionalAilments; }
    if (node.sealMilestone) {
      node.weight = profile.gimmickWeight; node.cooldown = profile.gimmickCooldown;
      node.ailment = profile.ailment; node.ailmentChance = profile.ailmentChance;
      node.additionalAilments = structuredClone(profile.additionalAilments ?? []);
      if (profile.gimmickTelegraphed === false) { node.isTelegraphedSkill = false; node.telegraphCounts = 0; }
    } else if (profile.mainWeights) {
      node.weight = profile.mainWeights[index];
    }
  }
}
