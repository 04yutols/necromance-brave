export class SeededPRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  public static computeDeterministicSeed(accountId: number, floor: number, slotIndex: number): number {
    return ((Math.imul(accountId, 10007) + Math.imul(floor, 997) + Math.imul(slotIndex, 31)) >>> 0);
  }

  public getState(): number { return this.state; }

  public restoreState(state: number): void {
    if (!Number.isSafeInteger(state) || state < 0 || state > 0xffffffff) throw new RangeError('Invalid random state');
    this.state = state;
  }

  public nextFloat(): number {
    this.state = (this.state + 0x6D2B79F5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public nextInt(minInclusive: number, maxInclusive: number): number {
    if (!Number.isSafeInteger(minInclusive) || !Number.isSafeInteger(maxInclusive) || minInclusive > maxInclusive) throw new RangeError('Invalid random range');
    return Math.floor(this.nextFloat() * (maxInclusive - minInclusive + 1)) + minInclusive;
  }

  public pick<T>(items: readonly T[]): T {
    return items[this.nextInt(0, items.length - 1)];
  }
}
