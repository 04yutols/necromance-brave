import { CardinalFloorScaler, CardinalMonsterAndSoulGenerator, SeededPRNG, MonsterDef, MASTER_PROVENANCE, CardinalSoulRules } from '@necromance/cardinal-engine';
import { CombatSession, createActor, CombatActor } from '@necromance/core-runtime';
export class MonteCarloCTBSimulator {
  public static expectedParty(floor: number): CombatActor[] {
    const scale = CardinalFloorScaler.computeFloorSnapshot(floor);
    const level = scale.levelCapMax;
    const gains = { PLAYER: { STR: 2, VIT: 2, AGI: 2, DEX: 1 }, DPS: { STR: 3, VIT: 1, AGI: 2, DEX: 1 }, TANK: { STR: 2, VIT: 4, AGI: 0, DEX: 1 }, HEAL: { STR: 0, VIT: 2, AGI: 3, DEX: 2 } };
    return (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => {
      const g = gains[role];
      const stats = { STR: 8 + (level - 1) * g.STR, VIT: 8 + (level - 1) * g.VIT, AGI: 8 + (level - 1) * g.AGI, DEX: 8 + (level - 1) * g.DEX };
      const actor = createActor(role, role, level, stats, CardinalFloorScaler.getWeaponAtk(floor, 'RARE', 10));
      actor.proficiency = scale.proficiencyCap;
      return actor;
    });
  }
  public static audit(floor: number, trials = 1000, masterSeed = 42, definition?: MonsterDef) {
    CardinalFloorScaler.assertFloor(floor);
    if (!Number.isInteger(trials) || trials < 1 || trials > 100000) throw new RangeError('Trials must be between 1 and 100000');
    const boss = definition ?? CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, masterSeed).monsters[7];
    if (boss.floor !== floor) throw new Error('Boss floor mismatch');
    for (const key of ['hp', 'atk', 'maxBreak'] as const) if (!Number.isFinite(boss[key]) || boss[key] <= 0) throw new Error(`Invalid boss ${key}`);
    if (!Number.isFinite(boss.def) || boss.def < 0 || !Array.isArray(boss.behaviorNodes) || !boss.behaviorNodes.length) throw new Error('Invalid boss definition');
    const ailments = new Set(['AIL_01_POISON', 'AIL_02_BURN', 'AIL_03_BLEED', 'AIL_04_PARALYSIS', 'AIL_05_FREEZE', 'AIL_06_CURSE']);
    const validChance = (chance: number) => Number.isFinite(chance) && chance >= 0 && chance <= 1;
    for (const node of boss.behaviorNodes) {
      if (node.ailment !== undefined && !ailments.has(node.ailment) || node.ailmentChance !== undefined && !validChance(node.ailmentChance)
        || !Number.isFinite(node.weight) || node.weight < 0 || !Number.isFinite(node.damageMult) || node.damageMult <= 0
        || !Number.isFinite(node.baseDelay) || node.baseDelay < 1 || !Number.isFinite(node.postDelay) || node.postDelay < 0
        || node.isTelegraphedSkill && (!Number.isInteger(node.telegraphCounts) || node.telegraphCounts < 1)
        || node.additionalAilments !== undefined && (!Array.isArray(node.additionalAilments) || node.additionalAilments.some(effect => !effect || !ailments.has(effect.id) || !validChance(effect.chance)))) throw new Error('Invalid behavior node');
    }
    let errors = 0, oneShotRiskDetected = false;
    const cases = [0, 2].map(flags => {
      let wins = 0, actions = 0, breaks = 0, countedBreaks = 0, counts = 0;
      const failures: string[] = [];
      for (let i = 0; i < trials; i++) {
        try {
          const party = this.expectedParty(floor);
          const session = new CombatSession(party, boss, flags, new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed, floor, i)));
          const result = session.run();
          wins += Number(result.won); actions += result.actions; counts += result.counts;
          if (result.firstBreakTurn) { breaks += result.firstBreakTurn; countedBreaks++; }
          if (session.oneShotRiskDetected) oneShotRiskDetected = true;
        } catch (error) { errors++; if (failures.length < 3) failures.push(String(error)); }
      }
      return { trials, wins, winRate: wins / trials, averageActions: actions / trials, averageCounts: counts / trials, averageTurnsToBreak: countedBreaks ? breaks / countedBreaks : 0, errors: failures };
    });
    const winRateGimmickUnsealed = cases[0].winRate, winRateGimmickSealed = cases[1].winRate;
    return { scalingRulesetVersion: CardinalFloorScaler.version, soulRulesetVersion: CardinalSoulRules.version, equipmentProfile: 'BASELINE_NO_SOULS', masterDataDigest: MASTER_PROVENANCE.masterDataDigest, floor, trials, seed: masterSeed, winRateGimmickUnsealed, winRateGimmickSealed, averageTurnsToBreak: cases[1].averageTurnsToBreak, oneShotRiskDetected, errors,
      balancePassed: errors === 0 && !oneShotRiskDetected && winRateGimmickUnsealed >= 0.15 && winRateGimmickUnsealed <= 0.3 && winRateGimmickSealed >= 0.75 && winRateGimmickSealed <= 0.9,
      unsealed: cases[0], sealed: cases[1] };
  }
}
