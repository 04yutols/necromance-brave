import { CardinalBossRules } from '@necromance/cardinal-engine';
import { RuntimeEnemy } from './types.js';
export interface AuraEffects { slipPct: number; accuracyPenalty: number; pierceAccuracyPenalty: number; evasionPenalty: number; postMultiplier: number; statMultiplier: number; defenseMultiplier: number; healingMultiplier: number; skillRecoilPct: number; critPenalty: number; switchFailure: number; incomingDamageMultiplier: number; burningRetaliation: boolean; blizzard: boolean; thunder: boolean; provokeMultiplier: number; reflect: number; gravity: boolean; calamity: boolean; burnSlip: boolean; bleedChanceBonus: number }
export class EnvironmentalAuraResolver {
  public static effects(enemy: RuntimeEnemy): AuraEffects {
    const result: AuraEffects = { slipPct: 0, accuracyPenalty: 0, pierceAccuracyPenalty: 0, evasionPenalty: 0, postMultiplier: 1, statMultiplier: 1, defenseMultiplier: 1, healingMultiplier: 1, skillRecoilPct: 0, critPenalty: 0, switchFailure: 0, incomingDamageMultiplier: 1, burningRetaliation: false, blizzard: false, thunder: false, provokeMultiplier: 1, reflect: 0, gravity: false, calamity: false, burnSlip: false, bleedChanceBonus: 0 };
    const aura = enemy.definition.environmentalAura;
    if (!aura) return result;
    return Object.assign(result, aura.opcodes ?? CardinalBossRules.aura(enemy.definition.floor));
  }
}
