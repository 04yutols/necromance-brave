import { config } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import type { MonsterDef } from './CardinalMonsterAndSoulGenerator.js';

export interface ReachableCombatProfile {
  openingPartyWaitCounts?: number;
  damageBps: number;
  waitBps: number;
  frontPressureWeight?: number;
  gimmickWeightBps?: number;
  frontPressureDamageBps?: number;
}

/** Authored floor and seal profiles. Never adjusts coefficients to the live party. */
export class CardinalReachableCombatRules {
  public static readonly rules = config.reachableCombatRules;
  public static readonly version = this.rules.version;

  public static profile(floor: number, sealed: boolean): ReachableCombatProfile {
    CardinalFloorScaler.assertFloor(floor);
    const row = this.rules.profiles.find(p => p.floor === floor);
    if (!row) throw new Error('Reachable combat profile missing');
    return { ...(sealed ? row.sealed : row.unsealed) };
  }

  public static assertProfile(p: ReachableCombatProfile): void {
    const integerBetween = (v: number, min: number, max: number) => Number.isSafeInteger(v) && v >= min && v <= max;
    if (p?.openingPartyWaitCounts !== undefined && !integerBetween(p.openingPartyWaitCounts, 0, 4)) throw new Error('Invalid opening wait');
    if (!p || ![p.damageBps, p.waitBps].every(v => integerBetween(v, 1, 1000000))) throw new Error('Invalid reachable combat coefficient');
    if (p.frontPressureWeight !== undefined && !integerBetween(p.frontPressureWeight, 0, 1000)) throw new Error('Invalid front pressure weight');
    if (p.gimmickWeightBps !== undefined && !integerBetween(p.gimmickWeightBps, 100, 1000000)) throw new Error('Invalid gimmick weight');
    if (p.frontPressureDamageBps !== undefined && !integerBetween(p.frontPressureDamageBps, 1, 20000)) throw new Error('Invalid front pressure damage');
  }

  public static apply(definition: MonsterDef, sealed: boolean, override?: ReachableCombatProfile): MonsterDef {
    const result = structuredClone(definition);
    if (result.rank !== 'FLOOR_BOSS') return result;
    // Restored battles retain their frozen, already compiled move definitions.
    if (result.reachableCombat) {
      if (result.reachableCombat.rulesetVersion !== this.version) throw new Error('Unsupported reachable combat profile');
      return result;
    }
    const p = override ?? this.profile(result.floor, sealed);
    this.assertProfile(p);
    result.reachableCombat = {
      rulesetVersion: this.version, ...p, openingPartyWaitCounts: p.openingPartyWaitCounts ?? 0,
      openingBreakResistanceCounts: this.rules.openingBreakResistanceCounts,
      normalWeightBps: this.rules.normalWeightBps,
      frontPressureWeight: p.frontPressureWeight ?? 0,
      gimmickWeightBps: p.gimmickWeightBps ?? 10000,
      frontPressureDamageBps: p.frontPressureDamageBps ?? this.rules.frontPressureDamageBps,
    };
    result.behaviorNodes = result.behaviorNodes.map(n => ({
      ...n,
      weight: n.weight * (n.isTelegraphedSkill ? 1 : this.rules.normalWeightBps / 10000)
        * (n.sealMilestone === 'M02_SUB_BOSS' ? (p.gimmickWeightBps ?? 10000) / 10000 : 1),
      damageMult: n.damageMult * p.damageBps / 10000,
      baseDelay: Math.max(1, Math.round(n.baseDelay * p.waitBps / 10000)),
      postDelay: Math.max(0, Math.round(n.postDelay * p.waitBps / 10000)),
      cooldown: Math.max(0, Math.round(n.cooldown * p.waitBps / 10000)),
      telegraphCounts: n.isTelegraphedSkill ? Math.max(this.rules.minimumTelegraphCounts, n.telegraphCounts) : n.telegraphCounts,
    }));
    if (p.frontPressureWeight) {
      const basis = result.behaviorNodes.find(n => !n.isTelegraphedSkill && n.phase === 1) ?? result.behaviorNodes[0];
      result.behaviorNodes.push({
        id: 'REACHABLE_FRONT_PRESSURE', name: '前衛への牽制薙ぎ',
        damageMult: basis.damageMult * (p.frontPressureDamageBps ?? this.rules.frontPressureDamageBps) / 10000,
        weight: p.frontPressureWeight, baseDelay: basis.baseDelay, postDelay: basis.postDelay,
        targetRule: 'FRONT', isTelegraphedSkill: false, telegraphCounts: 0, cooldown: 0, phase: 1,
      });
    }
    return result;
  }

  public static validate(): void {
    const r = this.rules;
    if (this.version !== '1.0.0' || r.minimumTelegraphCounts !== 6
      || !Number.isInteger(r.frontPressureDamageBps) || r.frontPressureDamageBps < 1 || r.frontPressureDamageBps > 10000
      || !Number.isSafeInteger(r.openingBreakResistanceCounts) || r.openingBreakResistanceCounts < 0 || r.openingBreakResistanceCounts > 30
      || !Number.isSafeInteger(r.normalWeightBps) || r.normalWeightBps < 10000 || r.normalWeightBps > 100000
      || !/^[a-f0-9]{64}$/.test(r.referenceSourceSha256)
      || r.profiles.length !== 100 || new Set(r.profiles.map(p => p.floor)).size !== 100) throw new Error('Invalid reachable combat catalog');
    const weights = r.auditGrowthWeights;
    if (weights.version !== '1.0.0' || weights.referenceWeaponPlus !== 5
      || [weights.scoreWeightsBps, weights.cohortWeightsBps].some(group => Object.values(group).some(v => !Number.isInteger(v) || v < 0) || Object.values(group).reduce((n,v) => n+v, 0) !== 10000)) throw new Error('Invalid growth audit weights');
    for (const row of r.profiles) {
      CardinalFloorScaler.assertFloor(row.floor);
      this.assertProfile(row.unsealed);
      this.assertProfile(row.sealed);
    }
  }
}
