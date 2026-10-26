import { CombatRule, CardinalFloorScaler } from '@necromance/cardinal-engine';
import { CombatActor, RuntimeEnemy } from './types.js';
export interface RuleTarget { id: string; name: string; hp: number; maxHp: number; kind: 'CORE' | 'PART' }
export interface SpecialRuleState { rule: CombatRule; targets: RuleTarget[]; vip?: { hp: number; maxHp: number }; escapeRemaining: number; escaped: boolean; destroyedParts: string[] }
export class SpecialCombatRuleManager {
  public readonly state: SpecialRuleState;
  constructor(rule: CombatRule, floor: number, snapshot?: SpecialRuleState) {
    const hp = CardinalFloorScaler.getEnemyBaseHp(floor);
    this.state = snapshot ?? { rule, targets: rule === 'RULE_A_SEAL_CORE' ? [{ id: 'SEAL_CORE', name: '空間封印核', hp, maxHp: hp, kind: 'CORE' }] : rule === 'RULE_B_PART_BREAK' ? ['RIGHT_ARM', 'MIASMA_SAC'].map((id, i) => ({ id, name: i ? '瘴気袋' : '剛殻の右腕', hp, maxHp: hp, kind: 'PART' as const })) : [], vip: rule === 'RULE_C_VIP_RESCUE' ? { hp: Math.floor(hp * 0.6), maxHp: hp } : undefined, escapeRemaining: 25, escaped: false, destroyedParts: [] };
  }
  public damageTarget(id: string, amount: number, enemy: RuntimeEnemy): boolean {
    const target = this.state.targets.find(t => t.id === id && t.hp > 0);
    if (!target) return false;
    target.hp = Math.max(0, target.hp - amount);
    if (!target.hp && target.kind === 'PART') {
      this.state.destroyedParts.push(target.id);
      enemy.definition.behaviorNodes = enemy.definition.behaviorNodes.filter(n => target.id === 'RIGHT_ARM' ? !n.isTelegraphedSkill : !n.ailment);
      enemy.charging = undefined;
    }
    return true;
  }
  public elapse(counts: number, enemy: RuntimeEnemy): void {
    if (this.state.rule === 'RULE_D_TREASURE_HUNT' && enemy.breakRemaining <= 0) { this.state.escapeRemaining -= counts; if (this.state.escapeRemaining <= 0) this.state.escaped = true; }
  }
  public delayEscape(counts: number): void { this.state.escapeRemaining += counts; }
  public outcome(enemy: RuntimeEnemy): 'WON' | 'LOST' | undefined {
    if (this.state.vip && this.state.vip.hp <= 0) return 'LOST';
    if (enemy.hp <= 0 && this.state.rule !== 'RULE_A_SEAL_CORE') return 'WON';
    if (this.state.escaped) return 'LOST';
    if (this.state.rule === 'RULE_A_SEAL_CORE') return this.state.targets[0].hp <= 0 ? 'WON' : undefined;
    return enemy.hp <= 0 ? 'WON' : undefined;
  }
  public protectVip(party: CombatActor[], enemy: RuntimeEnemy, roll: number): boolean {
    if (!this.state.vip) return false;
    const tank = party.find(a => a.role === 'TANK' && a.hp > 0 && a.provokeRemaining > 0);
    return !tank && roll < 0.5;
  }
}
