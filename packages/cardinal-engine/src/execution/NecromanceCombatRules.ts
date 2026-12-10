/** Shared, versioned execution coefficients; no UI/MCP calculation copies. */
export const necromanceCombatTuning = {
  guardPowerScale: 10, supportPowerScale: 2, bindDelay: 12, interruptImmunityCounts: 48,
  heavyPowerBps: 20000, windupCounts: 36, poisonPowerBps: 400, poisonOpportunities: 3,
  enemySpRecovery: 6, learnedMinimumLevel: 2,
} as const;
/** Battle Redesign Stage 1 combat rules (isolated from legacy necromanceCombatTuning). */
export const necromanceBattleRedesignStage1Rules = {
  guardAbsorbCapBps: 7000,
  guardAbsorbCapHeavyBps: 5000,
  intentCrushCap: 2,
  intentWeakenHitThreshold: 3,
  intentBindDelayCounts: 12,
} as const;
export interface AutonomyView {
  actorId: string; speciesAbility: string; policy: 'ASSAULT' | 'GUARD' | 'DISRUPT'; sp: number;
  abilityCost: number; enemyId: string; intentTargetId: string | null; interruptible: boolean;
  targetAlreadyGuarded: boolean;
}
export function chooseNecromanceAutonomy(v: AutonomyView) {
  if (v.sp >= v.abilityCost) {
    if (v.policy === 'GUARD' && ['NRA_CARAPACE', 'NRA_AEGIS'].includes(v.speciesAbility) && v.intentTargetId && !v.targetAlreadyGuarded)
      return { abilityId: v.speciesAbility, targetId: v.intentTargetId, reason: 'PROTECT_VISIBLE_INTENT', fallbackReason: null };
    if (v.policy === 'DISRUPT' && ['NRA_DISRUPT', 'NRA_ADHERE'].includes(v.speciesAbility) && v.interruptible)
      return { abilityId: v.speciesAbility, targetId: v.enemyId, reason: 'INTERRUPT_VISIBLE_PREPARATION', fallbackReason: null };
    if (v.policy === 'ASSAULT' && ['NRA_PURSUIT', 'NRA_BONE_STRIKE'].includes(v.speciesAbility))
      return { abilityId: v.speciesAbility, targetId: v.enemyId, reason: 'SPECIES_PURSUIT', fallbackReason: null };
  }
  return { abilityId: 'NRA_UNDEAD_ATTACK', targetId: v.enemyId, reason: 'LEGAL_BASIC_ATTACK',
    fallbackReason: v.sp < v.abilityCost ? 'INSUFFICIENT_OWN_SP' : 'NO_EFFECTIVE_POLICY_ACTION' };
}
