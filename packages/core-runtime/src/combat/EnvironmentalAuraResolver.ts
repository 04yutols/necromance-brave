import { RuntimeEnemy } from './types.js';
export interface AuraEffects { slipPct: number; accuracyPenalty: number; pierceAccuracyPenalty: number; evasionPenalty: number; postMultiplier: number; statMultiplier: number; defenseMultiplier: number; healingMultiplier: number; skillRecoilPct: number; critPenalty: number; switchFailure: number; incomingDamageMultiplier: number; burningRetaliation: boolean; blizzard: boolean; thunder: boolean; provokeMultiplier: number; reflect: number; gravity: boolean; calamity: boolean; burnSlip: boolean }
export class EnvironmentalAuraResolver {
  public static effects(enemy: RuntimeEnemy): AuraEffects {
    const result: AuraEffects = { slipPct: 0, accuracyPenalty: 0, pierceAccuracyPenalty: 0, evasionPenalty: 0, postMultiplier: 1, statMultiplier: 1, defenseMultiplier: 1, healingMultiplier: 1, skillRecoilPct: 0, critPenalty: 0, switchFailure: 0, incomingDamageMultiplier: 1, burningRetaliation: false, blizzard: false, thunder: false, provokeMultiplier: 1, reflect: 0, gravity: false, calamity: false, burnSlip: false };
    const aura = enemy.definition.environmentalAura;
    if (!aura) return result;
    if (enemy.definition.floor <= 10) {
      const effect = aura.effect;
      const slip = /10c毎HP-(\d+)%/.exec(effect); if (slip) result.slipPct = Number(slip[1]) / 100;
      const accuracy = /(?:物理)?命中率-(\d+)%/.exec(effect); if (accuracy && !effect.includes('刺突命中率')) result.accuracyPenalty = Number(accuracy[1]) / 100;
      if (effect.includes('刺突命中率-25%')) result.pierceAccuracyPenalty = 0.25;
      if (effect.includes('回避率-15%')) result.evasionPenalty = 0.15;
      if (effect.includes('技後硬直+20%')) result.postMultiplier = 1.2;
      if (effect.includes('最大HP 4%')) result.skillRecoilPct = 0.04;
      if (effect.includes('物理DEF-20%')) result.defenseMultiplier = 0.8;
      if (effect.includes('被HP回復量-30%')) result.healingMultiplier = 0.7;
      if (effect.includes('会心率-20%')) result.critPenalty = 0.2;
      if (effect.includes('全基礎Stat-15%')) result.statMultiplier = 0.85;
      result.burnSlip = effect.includes('火傷スリップ');
      return result;
    }
    const tier = Math.floor((enemy.definition.floor - 1) / 10) + 1;
    if (tier === 2) result.postMultiplier = 1.25;
    if (tier === 3) result.switchFailure = 0.3;
    if (tier === 4) { result.incomingDamageMultiplier = 0.6; result.burningRetaliation = true; }
    if (tier === 5) result.blizzard = true;
    if (tier === 6) result.thunder = true;
    if (tier === 7) { result.healingMultiplier = 0.5; result.provokeMultiplier = 0.5; }
    if (tier === 8) result.reflect = 0.25;
    if (tier === 9) result.gravity = true;
    if (tier === 10) result.calamity = true;
    return result;
  }
}
