import type { AssetCost } from '@necromance/cardinal-engine';
import type { Wallet } from '../store/GameSaveStore.js';
/** Validate the complete debit before changing any resource. Callers prepare output first. */
export class AssetTransaction {
  public static assertWallet(wallet: Wallet): void {
    for (const key of ['col', 'lowOre', 'midOre', 'highOre', 'soulDust'] as const) if (!Number.isSafeInteger(wallet[key]) || wallet[key] < 0) throw new RangeError('Invalid wallet');
  }
  public static afford(wallet: Wallet, cost: AssetCost): boolean {
    this.assertWallet(wallet);
    for (const [key, value] of Object.entries(cost) as [keyof Wallet, number][]) {
      if (!['col', 'lowOre', 'midOre', 'highOre', 'soulDust'].includes(key) || !Number.isSafeInteger(value) || value < 0) throw new RangeError('Invalid resource cost');
      if (wallet[key] < value) return false;
    }
    return true;
  }
  public static spend(wallet: Wallet, cost: AssetCost): void {
    if (!this.afford(wallet, cost)) throw new Error('Insufficient facility resources');
    for (const [key, value] of Object.entries(cost) as [keyof Wallet, number][]) wallet[key] -= value;
  }
}
