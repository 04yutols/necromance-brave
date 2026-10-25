import { MonsterDef } from '@necromance/cardinal-engine';
export class BossBattleCompiler {
  public static compile(definition: MonsterDef, milestoneFlags: number): MonsterDef {
    const boss = structuredClone(definition);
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
