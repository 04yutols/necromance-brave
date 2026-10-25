import type { RuntimeEnemy } from './types.js';

export const BREAK_DURATION_COUNTS = 20;
export const BREAK_RECOVERY_COUNTS = 20;

/** BREAK recovery blocks both gauge accumulation and forced BREAK for a fixed interval. */
export class BreakRecoveryManager {
  public static advance(enemy: RuntimeEnemy, counts: number): 'RECOVERED' | 'READY' | undefined {
    if (!Number.isInteger(counts) || counts < 0) throw new RangeError('Elapsed counts must be a nonnegative integer');
    const remaining = enemy.breakRemaining;
    if (remaining > 0) {
      enemy.breakRemaining = Math.max(0, remaining - counts);
      if (enemy.breakRemaining > 0) return;
      enemy.breakGauge = 0;
      enemy.breakRecoveryRemaining = Math.max(0, BREAK_RECOVERY_COUNTS - (counts - remaining));
      return enemy.breakRecoveryRemaining > 0 ? 'RECOVERED' : 'READY';
    }
    const recovery = enemy.breakRecoveryRemaining;
    enemy.breakRecoveryRemaining = Math.max(0, recovery - counts);
    if (recovery > 0 && enemy.breakRecoveryRemaining === 0) return 'READY';
  }

  public static accumulate(enemy: RuntimeEnemy, amount: number, force = false): boolean {
    if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Break damage must be nonnegative and finite');
    if (enemy.breakRemaining > 0 || enemy.breakRecoveryRemaining > 0 || enemy.hp <= 0) return false;
    enemy.breakGauge = force ? enemy.maxBreak : Math.min(enemy.maxBreak, enemy.breakGauge + amount);
    if (enemy.breakGauge < enemy.maxBreak) return false;
    enemy.breakRemaining = BREAK_DURATION_COUNTS;
    enemy.waitCount = BREAK_DURATION_COUNTS;
    enemy.charging = undefined;
    return true;
  }
}
