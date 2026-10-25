export interface FloorScalingSnapshot {
  floor: number;
  tier: number;
  levelCapInitial: number;
  levelCapMax: number;
  proficiencyCap: number;
  baseCol: number;
  baseMapReward: number;
  totalMapRewardCol: number;
  enemyBaseHp: number;
  enemyBaseAtk: number;
  subBossHp: number;
  floorBossHp: number;
  weaponBaseAtk: number;
  commonMaxPlus5Atk: number;
  lateBloomerMaxPlus15Atk: number;
  floorUniqueMaxPlus10Atk: number;
}

export class CardinalFloorScaler {
  public static assertFloor(floor: number): void {
    if (!Number.isInteger(floor) || floor < 1 || floor > 100) throw new RangeError('Floor must be an integer from 1 to 100');
  }
  public static getTier(floor: number): number {
    this.assertFloor(floor);
    return Math.floor((floor - 1) / 10) + 1;
  }

  public static getBossHp(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(2400 * Math.pow(1.085, floor - 1) + floor * 350);
  }

  public static getSubBossHp(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(this.getBossHp(floor) * 0.45);
  }

  public static getEnemyBaseHp(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(420 * Math.pow(1.082, floor - 1) + floor * 65);
  }

  public static getEnemyBaseAtk(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(120 * Math.pow(1.072, floor - 1) + floor * 15);
  }

  public static getProficiencyCap(floor: number): number {
    this.assertFloor(floor);
    return Math.min(1000.0, Number((200.0 + 8.08 * (floor - 1)).toFixed(1)));
  }

  public static getBaseCol(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(120 * Math.pow(1.095, floor - 1) + floor * 20);
  }

  public static getBaseMapReward(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(250 * Math.pow(1.09, floor - 1));
  }

  public static getWeaponBaseAtk(floor: number): number {
    this.assertFloor(floor);
    return Math.floor(80 * Math.pow(1.075, floor - 1) + floor * 10);
  }

  public static computeFloorSnapshot(floor: number): FloorScalingSnapshot {
    this.assertFloor(floor);
    const wBase = this.getWeaponBaseAtk(floor);
    const baseMap = this.getBaseMapReward(floor);
    const lateBloomerBase = Math.floor(wBase * 1.15);
    const uniqueBase = Math.floor(wBase * 1.45);
    return {
      floor,
      tier: this.getTier(floor),
      levelCapInitial: floor * 10 - 2,
      levelCapMax: floor * 10,
      proficiencyCap: this.getProficiencyCap(floor),
      baseCol: this.getBaseCol(floor),
      baseMapReward: baseMap,
      totalMapRewardCol: Math.floor(baseMap * 5.5),
      enemyBaseHp: this.getEnemyBaseHp(floor),
      enemyBaseAtk: this.getEnemyBaseAtk(floor),
      subBossHp: this.getSubBossHp(floor),
      floorBossHp: this.getBossHp(floor),
      weaponBaseAtk: wBase,
      commonMaxPlus5Atk: Math.floor(wBase * 1.30),
      lateBloomerMaxPlus15Atk: Math.floor(lateBloomerBase * 1.75),
      floorUniqueMaxPlus10Atk: Math.floor(uniqueBase * 1.60)
    };
  }

  public static verifyCrossoverInequalities(maxFloor: number = 95): { passed: boolean; violations: string[] } {
    const violations: string[] = [];
    this.assertFloor(maxFloor);
    for (let f = 1; f <= maxFloor; f++) {
      const cur = this.computeFloorSnapshot(f);
      const plus3 = f + 3 <= 100 ? this.computeFloorSnapshot(f + 3) : undefined;
      const plus5 = f + 5 <= 100 ? this.computeFloorSnapshot(f + 5) : undefined;

      if (plus3 && plus3.lateBloomerMaxPlus15Atk <= cur.lateBloomerMaxPlus15Atk) {
        violations.push(`Floor ${f}->${f + 3}: Late-bloomer +15 crossover failed`);
      }
      if (plus5 && plus5.lateBloomerMaxPlus15Atk <= cur.floorUniqueMaxPlus10Atk) {
        violations.push(`Floor ${f}->${f + 5}: Unique +10 -> Late-bloomer +15 crossover failed`);
      }
    }
    return { passed: violations.length === 0, violations };
  }
}
