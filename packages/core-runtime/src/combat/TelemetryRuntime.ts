import { CardinalTelemetrySynthesizer, TelemetryUnique } from '@necromance/cardinal-engine';
import { GameSave } from '../store/GameSaveStore.js';
import { CombatActor } from './types.js';
import { BuffStackingResolver } from './BuffStackingResolver.js';
import { StatusAilmentManager } from './StatusAilmentManager.js';
export class TelemetryRuntime {
  public static record(save: GameSave, trigger: string, amount = 1): TelemetryUnique[] {
    save.profile.combatTelemetry[trigger] = (save.profile.combatTelemetry[trigger] ?? 0) + amount;
    const known = save.profile.synthesizedTier1Skills;
    const added = CardinalTelemetrySynthesizer.evaluate(save.profile.combatTelemetry, save.inventory.player.baseStats ?? save.inventory.player.stats, known.map(s => s.skillUid));
    known.push(...added); return added;
  }
  public static trigger(save: GameSave, hook: string, actor: CombatActor): void {
    for (const skill of save.profile.synthesizedTier1Skills.filter(s => s.triggerHook === hook)) {
      if (skill.opcodeType === 'OP_TURN_HEAL' && actor.hp > 0) actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(actor.maxHp * skill.effectValue * StatusAilmentManager.healingMultiplier(actor)));
      else if (skill.opcodeType === 'OP_BUFF_ATK_PCT') BuffStackingResolver.apply(actor, { groupId: skill.skillUid, skillUid: skill.skillUid, bucket: 'C', stat: 'ATK', potency: skill.effectValue, remaining: 30, stackable: false });
      else if (skill.opcodeType === 'OP_REDUCE_WAIT') actor.waitCount = Math.max(0, Math.floor(actor.waitCount * (1 - skill.effectValue)));
    }
  }
}
