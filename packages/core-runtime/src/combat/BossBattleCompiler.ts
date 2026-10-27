import { CardinalCampaignBossRules, CardinalReachableCombatRules, MonsterDef } from '@necromance/cardinal-engine';
export class BossBattleCompiler {
  public static compile(definition: MonsterDef, milestoneFlags: number,reachable=false,campaign=false): MonsterDef {
    const boss = campaign?CardinalCampaignBossRules.apply(definition,!!(milestoneFlags&2)):reachable?CardinalReachableCombatRules.apply(definition,!!(milestoneFlags&2)):structuredClone(definition);
    CardinalCampaignBossRules.assertCompiled(boss);
    if(boss.reachableCombat){if(boss.reachableCombat.rulesetVersion!==CardinalReachableCombatRules.version)throw new Error('Unsupported reachable combat rules');CardinalReachableCombatRules.assertProfile(boss.reachableCombat);if(!Number.isSafeInteger(boss.reachableCombat.openingBreakResistanceCounts)||boss.reachableCombat.openingBreakResistanceCounts<0||boss.reachableCombat.openingBreakResistanceCounts>30||!Number.isSafeInteger(boss.reachableCombat.normalWeightBps)||boss.reachableCombat.normalWeightBps<1)throw new Error('Invalid reachable opening rules');}
    if ((milestoneFlags & 2) !== 0) {
      delete boss.environmentalAura;
      boss.behaviorNodes = boss.behaviorNodes.filter(n => n.sealMilestone !== 'M02_SUB_BOSS');
      const total = boss.behaviorNodes.reduce((s, n) => s + n.weight, 0);
      if (total <= 0) throw new Error('Sealed boss has no valid behavior');
      boss.behaviorNodes.forEach(n => n.weight = n.weight / total * 100);
    }
    return boss;
  }
}
