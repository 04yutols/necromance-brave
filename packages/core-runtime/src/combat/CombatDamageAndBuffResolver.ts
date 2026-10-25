export class CombatDamageAndBuffResolver {
  public static resolveFourBucketStat(
    baseStat: number,
    flatBonus: number,
    gearPctSum: number,
    activeBuffPctSum: number,
    activeDebuffPctSum: number,
    uniqueMultipliers: readonly number[],
    situationalMultiplier: number = 1.0
  ): number {
    const bucketA = 1.0 + gearPctSum;
    const bucketB = Math.min(1.80, Math.max(0.50, 1.0 + activeBuffPctSum - activeDebuffPctSum));
    const bucketC = uniqueMultipliers.reduce((acc, val) => acc * (1.0 + val), 1.0);
    return Math.floor((baseStat + flatBonus) * bucketA * bucketB * bucketC * situationalMultiplier);
  }
}
