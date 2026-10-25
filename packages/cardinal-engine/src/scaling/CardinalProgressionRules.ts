import { config } from '../data/masters.js';
import { CardinalFloorScaler, EnemyScalingRank } from './CardinalFloorScaler.js';
export type GrowthRole = 'PLAYER' | 'DPS' | 'TANK' | 'HEAL';
export type GrowthStats = Record<'STR' | 'VIT' | 'AGI' | 'DEX', number>;

export class CardinalProgressionRules {
  public static readonly version = config.progressionRules.version;
  public static readonly rules = config.progressionRules;
  public static assertLevel(level: number): void {
    if (!Number.isInteger(level) || level < 1 || level > this.rules.maxLevel) throw new RangeError('Level must be 1..1000');
  }
  public static requiredXp(level: number): number {
    this.assertLevel(level);
    return level === this.rules.maxLevel ? 0 : this.rules.xpPerLevel * level;
  }
  public static cumulativeXp(level: number): number {
    this.assertLevel(level);
    return this.rules.xpPerLevel * level * (level - 1) / 2;
  }
  public static enemyXp(floor: number, rank: EnemyScalingRank): number {
    CardinalFloorScaler.assertFloor(floor);
    if (!Object.hasOwn(this.rules.enemyXpMultipliers, rank)) throw new RangeError('Unknown enemy rank');
    return this.rules.normalXpPerFloor * floor * this.rules.enemyXpMultipliers[rank];
  }
  public static levelCap(floor: number, sealed: boolean): number {
    const scale = CardinalFloorScaler.computeFloorSnapshot(floor);
    return sealed ? scale.levelCapMax : scale.levelCapInitial;
  }
  public static grantXp(level: number, xp: number, reward: number, cap: number) {
    this.assertLevel(level); this.assertLevel(cap);
    for (const value of [xp, reward]) if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('XP must be a nonnegative safe integer');
    if (!Number.isSafeInteger(xp + reward)) throw new RangeError('XP overflow');
    if (xp > Math.max(0, this.requiredXp(level) - 1)) throw new RangeError('Invalid saved XP progress');
    const previousLevel = level;
    let remaining = xp + reward;
    while (level < cap && remaining >= this.requiredXp(level)) { remaining -= this.requiredXp(level); level++; }
    const bank = Math.min(remaining, Math.max(0, this.requiredXp(level) - 1));
    return { level, xp: bank, levelsGained: level - previousLevel, discardedXp: remaining - bank };
  }
  public static gains(role: GrowthRole): GrowthStats {
    if (!Object.hasOwn(this.rules.levelGains, role)) throw new RangeError('Unknown growth role');
    return { ...this.rules.levelGains[role] };
  }
  public static expectedStats(role: GrowthRole, level: number): GrowthStats {
    this.assertLevel(level);
    const gain = this.gains(role), result = { ...this.rules.initialStats };
    for (const key of ['STR', 'VIT', 'AGI', 'DEX'] as const) result[key] += (level - 1) * (gain[key] + (role === 'PLAYER' ? this.rules.auditPlayerAllocation[key] : 0));
    return result;
  }
  public static validate(): void {
    const r = this.rules;
    if (r.version !== '1.0.0' || r.maxLevel !== 1000 || !Number.isSafeInteger(r.xpPerLevel) || r.xpPerLevel < 1 || !Number.isSafeInteger(r.normalXpPerFloor) || r.normalXpPerFloor < 1 || r.playerPointsPerLevel !== 3 || r.planningSecondsPerVictory <= 0 || !Number.isFinite(r.planningSecondsPerVictory)) throw new Error('Invalid progression configuration');
    for (const value of Object.values(r.enemyXpMultipliers)) if (!Number.isSafeInteger(value) || value < 1) throw new Error('Invalid XP multiplier');
    for (const [role, gains] of Object.entries(r.levelGains)) {
      if (!['PLAYER', 'DPS', 'TANK', 'HEAL'].includes(role) || Object.keys(gains).sort().join(',') !== 'AGI,DEX,STR,VIT' || Object.values(gains).some(v => !Number.isInteger(v) || v < 0) || Object.values(gains).reduce((s, v) => s + v, 0) !== (role === 'PLAYER' ? 4 : 7)) throw new Error('Invalid role growth');
    }
    if (Object.keys(r.levelGains).length !== 4 || Object.values(r.initialStats).some(v => !Number.isInteger(v) || v < 1) || Object.values(r.auditPlayerAllocation).some(v => !Number.isInteger(v) || v < 0) || Object.values(r.auditPlayerAllocation).reduce((a, b) => a + b, 0) !== r.playerPointsPerLevel) throw new Error('Invalid initial stats or audit allocation');
    const b = r.enemyBaseline;
    if (!Number.isSafeInteger(b.initialStat) || b.initialStat < 1 || !Number.isSafeInteger(b.statPerFloor) || b.statPerFloor < 0 || !Number.isFinite(b.defPerStat) || b.defPerStat <= 0) throw new Error('Invalid enemy baseline');
    if (!Number.isSafeInteger(this.cumulativeXp(1000)) || !Number.isSafeInteger(this.enemyXp(100, 'FLOOR_BOSS'))) throw new Error('Progression exceeds integer range');
  }
}
