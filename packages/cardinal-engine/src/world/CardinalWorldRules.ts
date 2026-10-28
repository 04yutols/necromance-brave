import { config, MASTER_PROVENANCE } from '../data/masters.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';

export type WorldMode = 'STANDARD' | 'STORY';
export type ExperienceAxis = 'mastery' | 'agency' | 'discovery' | 'novelty' | 'rewardFit' | 'pacing';
export type ExperiencePreference = 'TACTICS' | 'EXPLORATION' | 'GROWTH' | 'STORY';
export const EXPERIENCE_AXES: readonly ExperienceAxis[] = ['mastery', 'agency', 'discovery', 'novelty', 'rewardFit', 'pacing'];
export const EXPERIENCE_PREFERENCES: readonly ExperiencePreference[] = ['TACTICS', 'EXPLORATION', 'GROWTH', 'STORY'];
export type CpuPolicyId = 'CAUTIOUS' | 'EXPLORER' | 'BUILDER' | 'CHALLENGER';
export const CPU_POLICIES: readonly CpuPolicyId[] = ['CAUTIOUS', 'EXPLORER', 'BUILDER', 'CHALLENGER'];

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(child => freeze(child));
    Object.freeze(value);
  }
  return value;
}

export class CardinalWorldRules {
  public static readonly rules = freeze(structuredClone(config.worldSimulationRules));
  public static readonly experience = freeze(structuredClone(config.questExperienceRules));
  public static readonly version = this.rules.version;
  public static readonly digest = sha256(canonicalJson({ world: this.rules, experience: this.experience }));

  public static assertSeed(seed: number): void {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid world seed');
  }
  public static assertPopulation(count: number): void {
    if (!Number.isSafeInteger(count) || count < 1 || count > this.rules.world.maxCpuParties) throw new RangeError('Invalid CPU party count');
  }
  public static assertMode(mode: string): asserts mode is WorldMode {
    if (mode !== 'STANDARD' && mode !== 'STORY') throw new Error('Unsupported world mode');
  }
  public static seedFor(seed: number, domain: string, ...parts: (string | number)[]): number {
    this.assertSeed(seed);
    return parseInt(sha256(canonicalJson([seed, domain, ...parts])).slice(0, 8), 16);
  }
  public static snapshot() {
    return structuredClone({ ...this.rules, digest: this.digest, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, evaluation: this.experience });
  }
  public static validate(): void {
    const r = this.rules, e = this.experience;
    if (r.version !== '1.0.0' || e.version !== '1.0.0') throw new Error('Unsupported world rules');
    for (const [key, value] of Object.entries(r.world)) {
      if (Array.isArray(value)) {
        if (key !== 'benchmarkCpuParties' || value.join(',') !== '4,16,32,64') throw new Error('Invalid population benchmarks');
      } else if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`Invalid world setting: ${key}`);
    }
    if (r.world.memberCount !== 4 || r.world.cpuParties > r.world.maxCpuParties || r.world.cpuBossRetreatOperations >= r.world.maxCombatOperationsPerEncounter) throw new Error('Invalid world bounds');
    for (const id of CPU_POLICIES) {
      const p = r.policies[id];
      if (Object.values(p.weights).some(v => !Number.isSafeInteger(v) || v < 0) || Object.values(p.weights).reduce((a, b) => a + b, 0) !== 100) throw new Error('Invalid CPU weights');
      if (!Number.isSafeInteger(p.utilityFloor) || !Number.isSafeInteger(p.switchMargin) || p.switchMargin < 0) throw new Error('Invalid CPU decision threshold');
      if (![p.minimumLeaderHpBps, p.minimumPartyHpBps].every(v => Number.isSafeInteger(v) && v > 0 && v <= 10000)) throw new Error('Invalid CPU health threshold');
      if (p.allocationOrder.length !== 3 || p.allocationOrder.some(stat => !['STR', 'VIT', 'AGI', 'DEX'].includes(stat))) throw new Error('Invalid CPU allocation');
    }
    for (const id of EXPERIENCE_PREFERENCES) {
      const weights = e.profileWeightsBps[id];
      if (Object.keys(weights).sort().join(',') !== [...EXPERIENCE_AXES].sort().join(',') || Object.values(weights).some(v => !Number.isSafeInteger(v) || v < 0) || Object.values(weights).reduce((a, b) => a + b, 0) !== 10000) throw new Error('Invalid experience weights');
    }
    const [a, b, c, d] = e.challengeTrapezoidBps;
    if (!(0 <= a && a < b && b <= c && c < d && d <= 10000)) throw new Error('Invalid challenge boundaries');
    for (const key of ['noveltyWindow', 'minimumEvidencePerExperience', 'strategyEffectFullScaleBps', 'pacingRoutineSpan', 'pacingExtraReturnsSpan'] as const) if (!Number.isSafeInteger(e[key]) || e[key] <= 0) throw new Error('Invalid experience setting');
    for (const mode of ['STANDARD', 'STORY'] as const) {
      const p = r.presets[mode];
      if (p.questCounterRequirementBps <= 0 || p.questCounterRequirementBps > 10000 || !p.pauseOnNarrative || !p.pauseOnSettings) throw new Error('Invalid world preset');
    }
  }
}
