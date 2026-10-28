import { CardinalWorldRules as Rules, CPU_POLICIES, type CpuPolicyId } from './CardinalWorldRules.js';

export interface CpuCandidate {
  key: string;
  quest: number; growth: number; discovery: number; cooperation: number; risk: number; time: number; cost: number;
}
export class CardinalCpuPlanner {
  public static select(policyId: CpuPolicyId, candidates: readonly CpuCandidate[], currentKey?: string) {
    if (!CPU_POLICIES.includes(policyId)) throw new Error('Invalid CPU policy');
    if (candidates.length > Rules.rules.world.maxPartyCandidates || new Set(candidates.map(c => c.key)).size !== candidates.length) throw new Error('Invalid CPU candidates');
    const policy = Rules.rules.policies[policyId];
    const ranked = candidates.map(candidate => {
      if (!candidate.key || candidate.key.length > 512) throw new Error('Invalid CPU candidate key');
      let utility = 0;
      for (const key of Object.keys(policy.weights) as (keyof typeof policy.weights)[]) {
        const value = candidate[key];
        if (!Number.isFinite(value) || value < 0 || value > 10000) throw new Error('Invalid CPU feature');
        utility += policy.weights[key] * value * (['risk', 'time', 'cost'].includes(key) ? -1 : 1);
      }
      return { key: candidate.key, utility: utility / 100 };
    }).sort((a, b) => b.utility - a.utility || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const best = ranked[0], current = ranked.find(c => c.key === currentKey);
    if (!best || best.utility < policy.utilityFloor) return { selectedKey: null, ranked };
    return { selectedKey: current && best.utility - current.utility <= policy.switchMargin ? current.key : best.key, ranked };
  }
}
