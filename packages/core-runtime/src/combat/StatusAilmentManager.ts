import { BuffStackingResolver } from './BuffStackingResolver.js';
import { EquipmentEffectResolver as Equipment } from './EquipmentEffectResolver.js';
import { SeededPRNG, config, CardinalTrapRules } from '@necromance/cardinal-engine';
import { AilmentType, CombatActor } from './types.js';
import { TrapConditionManager as Traps } from './TrapConditionManager.js';
const durations: Record<AilmentType, number> = { AIL_01_POISON: 3, AIL_02_BURN: 30, AIL_03_BLEED: 35, AIL_04_PARALYSIS: 25, AIL_05_FREEZE: 20, AIL_06_CURSE: 35 };
export class StatusAilmentManager {
  constructor(private readonly rng: SeededPRNG) {}
  public tryInflictAilment(attacker: CombatActor, target: CombatActor, type: AilmentType, baseChance: number, guaranteed = false, duration?: number): boolean {
    if (target.hp <= 0 || attacker.hp <= 0) return false;
    if ((type==='AIL_04_PARALYSIS'||type==='AIL_05_FREEZE') && (target.superArmorRemaining??0)>0) return false;
    const resist = target.resistance[type]?.bonus ?? 0;
    const chance = Math.max(0.05, Math.min(config.soulRules.caps.ailmentChanceBps / 10000, baseChance * (1 + attacker.stats.DEX * 0.002) + (Equipment.effects(attacker).ailmentChanceBps ?? 0) / 10000 - resist - (Equipment.effects(target).ailmentResistBps ?? 0) / 10000 - BuffStackingResolver.bonus(target,'RES')));
    if (!guaranteed && this.rng.nextFloat() >= chance) return false;
    const max = type === 'AIL_03_BLEED' ? 5 : type === 'AIL_01_POISON' || type === 'AIL_02_BURN' ? 3 : 1;
    const stacks = Math.min(max, (target.ailments[type]?.stacks ?? 0) + 1);
    const remaining = Math.max(1, Math.floor((duration ?? durations[type]) * (1 - Math.min(0.4, target.stats.VIT * 0.0005))));
    target.ailments[type] = { stacks, remaining, sourceAtk: attacker.atk, tickProgress: 0 };
    if (target.role === 'ENEMY' && (target as unknown as { definition: { rank: string; playerLike?:boolean } }).definition.rank !== 'NORMAL'&&!(target as unknown as {definition:{playerLike?:boolean}}).definition.playerLike) target.resistance[type] = { bonus: Math.min(0.75, resist + 0.25), remaining: 60 };
    if (type === 'AIL_05_FREEZE') { target.waitCount += 10; target.activePostDelay = Math.max(target.activePostDelay, 10); }
    if (type === 'AIL_03_BLEED' && stacks === 5) { this.damage(target, Math.floor(attacker.atk * 2.5)); delete target.ailments[type]; }
    return true;
  }
  public damage(target: CombatActor, amount: number): void { if(target.damageImmune)return;let value = Math.max(0,Math.floor(amount * (target.enhancedCurse && target.ailments.AIL_06_CURSE ? 1.15 : 1))); const absorbed=Math.min(target.shieldHp??0,value);target.shieldHp=(target.shieldHp??0)-absorbed;value-=absorbed;const actual = Math.min(target.hp,value); target.hp -= actual; target.damageTaken += actual; }
  public elapse(target: CombatActor, counts: number, includeTraps = true): void {
    if(includeTraps && target.shieldRemaining!==undefined){target.shieldRemaining=Math.max(0,target.shieldRemaining-counts);if(!target.shieldRemaining)target.shieldHp=0;}
    for (const [key, ailment] of Object.entries(target.ailments)) {
      if (!ailment || key === 'AIL_01_POISON') continue;
      const elapsed = Math.min(ailment.remaining, counts);
      if (key === 'AIL_02_BURN') {
        ailment.tickProgress += elapsed;
        while (ailment.tickProgress >= 10) { this.damage(target, Math.floor(ailment.sourceAtk * 0.35 * ailment.stacks)); ailment.tickProgress -= 10; }
      }
      ailment.remaining -= counts;
      if (ailment.remaining <= 0) delete target.ailments[key as AilmentType];
    }
    if (includeTraps) Traps.elapse(target, counts, (actor, damage) => this.damage(actor, damage));
    for (const [key, resist] of Object.entries(target.resistance)) if (resist) { resist.remaining -= counts; if (resist.remaining <= 0) delete target.resistance[key as AilmentType]; }
  }
  public onTurnStart(target: CombatActor): void {
    const poison = target.ailments.AIL_01_POISON;
    if (poison) { this.damage(target, Math.floor(target.maxHp * (target.role === 'ENEMY' && (target as unknown as { definition: { rank: string; playerLike?:boolean } }).definition.rank !== 'NORMAL'&&!(target as unknown as {definition:{playerLike?:boolean}}).definition.playerLike ? 0.015 : 0.04) * poison.stacks)); if (--poison.remaining <= 0) delete target.ailments.AIL_01_POISON; }
  }
  public onAttack(target: CombatActor): void { const bleed = target.ailments.AIL_03_BLEED; if (bleed) this.damage(target, Math.floor(target.maxHp * 0.025 * bleed.stacks)); }
  public shatter(target: CombatActor, physical: string, element: string): { damageMultiplier: number; extraBreak: number } {
    if (target.ailments.AIL_05_FREEZE && (physical === 'STRIKE' || element === 'FIRE')) { delete target.ailments.AIL_05_FREEZE; return { damageMultiplier: 1.5, extraBreak: 40 }; }
    return { damageMultiplier: 1, extraBreak: 0 };
  }
  public static healingMultiplier(target: CombatActor): number { return Math.min(target.ailments.AIL_01_POISON ? 0.85 : 1, Traps.has(target, 'POISON') ? CardinalTrapRules.rules.poisonHealingMultiplier : 1) * (target.ailments.AIL_06_CURSE ? 0.5 : 1); }
}
