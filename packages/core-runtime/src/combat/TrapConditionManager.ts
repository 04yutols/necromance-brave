import { CardinalTrapRules as Rules, TRAP_EFFECTS, TrapEffect } from '@necromance/cardinal-engine';
import type { CombatActor } from './types.js';
export interface TrapConditions { rulesetVersion: string; effects: TrapEffect[]; remaining: number; poisonTickProgress: number }
export class TrapConditionManager {
  public static has(actor: CombatActor, effect: TrapEffect): boolean { return !!actor.trapConditions && actor.trapConditions.remaining > 0 && actor.trapConditions.effects.includes(effect); }
  public static canReact(actor: CombatActor): boolean { return !this.has(actor, 'FREEZE') || actor.trapConditions!.remaining <= Rules.rules.openingCounts - Rules.rules.freezeWaitCounts; }
  public static clear(actor: CombatActor): void { delete actor.trapConditions; }
  public static apply(party: CombatActor[], effects: TrapEffect[]): void {
    if (!effects.length || effects.some(e => !TRAP_EFFECTS.includes(e)) || new Set(effects).size !== effects.length) throw new Error('Invalid pending trap effects');
    for (const actor of party) {
      actor.trapConditions = { rulesetVersion: Rules.version, effects: [...effects], remaining: Rules.rules.openingCounts, poisonTickProgress: 0 };
      if (actor.hp > 0 && effects.includes('FREEZE')) { actor.waitCount += Rules.rules.freezeWaitCounts; actor.activePostDelay = Math.max(actor.activePostDelay, Rules.rules.freezeWaitCounts); }
    }
  }
  public static elapse(actor: CombatActor, counts: number, damage: (target: CombatActor, amount: number) => void): void {
    const state = actor.trapConditions;
    if (!state) return;
    if (state.rulesetVersion !== Rules.version || !Number.isInteger(state.remaining) || state.remaining <= 0 || state.remaining > Rules.rules.openingCounts || !Number.isInteger(state.poisonTickProgress) || state.poisonTickProgress < 0 || state.poisonTickProgress >= Rules.rules.poisonPeriod || state.effects.some(e => !TRAP_EFFECTS.includes(e))) throw new Error('Invalid saved trap conditions');
    const elapsed = Math.min(counts, state.remaining);
    if (state.effects.includes('POISON')) {
      state.poisonTickProgress += elapsed;
      while (state.poisonTickProgress >= Rules.rules.poisonPeriod) { damage(actor, actor.maxHp * Rules.rules.poisonHpPct); state.poisonTickProgress -= Rules.rules.poisonPeriod; }
    }
    state.remaining -= elapsed;
    if (!state.remaining) this.clear(actor);
  }
}
