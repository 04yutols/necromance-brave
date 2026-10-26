import { CardinalEncounterRules, COMBAT_RULES, CombatRule, CardinalFloorScaler, CardinalMonsterAndSoulGenerator, SeededPRNG, MonsterDef, MASTER_PROVENANCE, CardinalSoulRules, CardinalProgressionRules } from '@necromance/cardinal-engine';
import { CombatSession, createActor, CombatActor } from '@necromance/core-runtime';
export class MonteCarloCTBSimulator {
  public static expectedParty(floor: number): CombatActor[] {
    const scale = CardinalFloorScaler.computeFloorSnapshot(floor);
    const level = scale.levelCapMax;
    return (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => {
      const stats = CardinalProgressionRules.expectedStats(role, level);
      const actor = createActor(role, role, level, stats, CardinalFloorScaler.getWeaponAtk(floor, 'RARE', 10));
      actor.skillPolicy = 'LEGACY';
      actor.proficiency = scale.proficiencyCap;
      return actor;
    });
  }
  private static validateDefinition(floor:number,boss:MonsterDef){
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
  }
  public static auditEncounter(floor:number,rule:CombatRule,trials=1000,masterSeed=42,definition?:MonsterDef){
    CardinalFloorScaler.assertFloor(floor);if(!COMBAT_RULES.includes(rule)||!Number.isInteger(trials)||trials<1||trials>100000)throw new Error('Invalid special audit input');
    const ecosystem=CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor,masterSeed),enemy=definition??(rule==='RULE_D_TREASURE_HUNT'?CardinalEncounterRules.rareEnemy(floor,masterSeed,'GOLDEN_BUG'):ecosystem.monsters[rule==='RULE_B_PART_BREAK'?6:4]);this.validateDefinition(floor,enemy);
    let errors=0,wins=0,actions=0,counts=0,oneShotRiskDetected=false;const failures:string[]=[];
    for(let trial=0;trial<trials;trial++)try{
      const party=this.expectedParty(floor);for(const a of party)delete a.skillPolicy;
      const s=new CombatSession(party,enemy,0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(masterSeed,floor,trial)),undefined,rule);
      if(rule==='RULE_E_MIRROR_DUEL')s.enableMirror({...structuredClone(party[0]),id:'MIRROR_AUDIT',name:'DPS'});
      const result=s.run();wins+=Number(result.won);actions+=result.actions;counts+=result.counts;oneShotRiskDetected ||=s.oneShotRiskDetected;
    }catch(error){errors++;if(failures.length<3)failures.push(String(error));}
    return{mode:'SPECIAL_ENCOUNTER',rulesetVersion:CardinalEncounterRules.version,rule,floor,trials,seed:masterSeed,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,profile:'EXPECTED_PARTY_MODERN_SKILLS',wins,winRate:wins/trials,averageActions:actions/trials,averageCounts:counts/trials,errors,failures,oneShotRiskDetected,acceptance:'TERMINATION_DIAGNOSTICS_WITHOUT_BOSS_WIN_RATE_TARGETS',passed:errors===0};
  }
  public static audit(floor: number, trials = 1000, masterSeed = 42, definition?: MonsterDef) {
    CardinalFloorScaler.assertFloor(floor);
    if (!Number.isInteger(trials) || trials < 1 || trials > 100000) throw new RangeError('Trials must be between 1 and 100000');
    const boss = definition ?? CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, masterSeed).monsters[7];
    this.validateDefinition(floor,boss);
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
    return { progressionRulesetVersion: CardinalProgressionRules.version, scalingRulesetVersion: CardinalFloorScaler.version, soulRulesetVersion: CardinalSoulRules.version, equipmentProfile: 'BASELINE_LEGACY_SKILL_PACKETS_NO_SOULS', masterDataDigest: MASTER_PROVENANCE.masterDataDigest, floor, trials, seed: masterSeed, winRateGimmickUnsealed, winRateGimmickSealed, averageTurnsToBreak: cases[1].averageTurnsToBreak, oneShotRiskDetected, errors,
      balancePassed: errors === 0 && !oneShotRiskDetected && winRateGimmickUnsealed >= 0.15 && winRateGimmickUnsealed <= 0.3 && winRateGimmickSealed >= 0.75 && winRateGimmickSealed <= 0.9,
      unsealed: cases[0], sealed: cases[1] };
  }
}
