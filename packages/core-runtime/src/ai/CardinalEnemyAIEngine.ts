import { BehaviorNode, SeededPRNG } from '@necromance/cardinal-engine';
import { CombatActor, RuntimeEnemy } from '../combat/types.js';
import { PartyFormationManager } from '../combat/PartyFormationManager.js';
export class CardinalEnemyAIEngine {
  public static selectTarget(enemy: RuntimeEnemy, node: BehaviorNode, formation: PartyFormationManager, rng: SeededPRNG, provokeMultiplier = 1): CombatActor {
    const living = formation.party.filter(a => a.hp > 0);
    const tank = living.find(a => a.role === 'TANK' && a.provokeRemaining > 0);
    if (tank && rng.nextFloat() < (tank.ailments.AIL_06_CURSE ? 0.45 : 0.9) * provokeMultiplier) return tank;
    const delayed = living.filter(a => formation.isFront(a) && a.activePostDelay >= 20).sort((a, b) => b.activePostDelay - a.activePostDelay)[0];
    if (node.targetRule === 'SNIPE_DELAY' && delayed) return delayed;
    const weights = living.map(a => Math.max(1, a.hate) * (formation.isFront(a) ? 1.5 : 0.5) * (formation.stance === 'HATE_DIVERT' && a.role === 'TANK' ? 1.5 : formation.stance === 'FOCUS_ASSAULT' && a.role === 'PLAYER' ? 1.25 : 1) * (enemy.definition.ai === 'AI_01_ASSASSIN' && a.hp / a.maxHp < 0.25 ? 1.3 : 1));
    let roll = rng.nextFloat() * weights.reduce((a, b) => a + b, 0);
    const index = weights.findIndex(w => (roll -= w) < 0);
    return living[Math.max(0, index)];
  }
  public static chooseBehavior(enemy: RuntimeEnemy, formation: PartyFormationManager, rng: SeededPRNG): BehaviorNode {
    const nodes = enemy.definition.behaviorNodes.filter(n => (enemy.cooldowns[n.id] ?? 0) <= 0 && (n.phase === 1 || enemy.phase2));
    if (!nodes.length) throw new Error('Enemy has no available behavior');
    const weights = nodes.map(n => {
      let w = n.weight * (n.phase === 2 ? 1.5 : 1);
      if (enemy.definition.ai === 'AI_01_ASSASSIN' && n.targetRule === 'SNIPE_DELAY' && formation.party.some(a => formation.isFront(a) && a.activePostDelay > 0)) w *= 2.5;
      if (enemy.definition.ai === 'AI_02_CRUSHER' && n.isTelegraphedSkill && enemy.turns % 3 === 2) w *= 4;
      if (enemy.definition.ai === 'AI_03_HEXER' && n.ailment && formation.party.some(a => formation.isFront(a) && !Object.keys(a.ailments).length)) w *= 3;
      return w;
    });
    let roll = rng.nextFloat() * weights.reduce((a, b) => a + b, 0);
    return nodes[Math.max(0, weights.findIndex(w => (roll -= w) < 0))];
  }
}
