export type NecromanceCore = 'DOMINION' | 'BINDING' | 'WARD';
export type NecromancePolicy = 'ASSAULT' | 'GUARD' | 'DISRUPT';
export type NecromanceSkillSource = 'WEAPON' | 'UNDEAD' | 'NECROMANCY' | 'HERO' | 'RESONANCE' | 'DEMON_FORM';
export interface NecromanceGrowth { level: number; xp: number }
export interface NecromanceStats { maxHp: number; maxSp: number; atk: number; def: number; agi: number; dex: number }
export type NecromanceDuration =
  | { unit: 'CTB_COUNT'; counts: number }
  | { unit: 'ACTOR_OPPORTUNITY'; owner: 'USER'; opportunities: number; expiresAt: 'FUTURE_OPPORTUNITY_START' }
  | { unit: 'ACTION_RESOLUTION' };
export interface NecromanceAbility {
  id: string; source: NecromanceSkillSource; user: 'PROTAGONIST' | 'UNDEAD';
  target: 'ENEMY' | 'SELF' | 'ALLY' | 'DEPLOYED_UNDEAD';
  effect: 'DAMAGE' | 'GUARD' | 'INTERRUPT' | 'BIND' | 'SUPPORT';
  spCost: number; nextWait: number; potencyBps: number; delayPowerBps?: number; gaugePowerBps?: number; duration: NecromanceDuration;
  requiredCore: NecromanceCore | null; requiredForm: 'NORMAL' | 'ACTIVE' | 'ANY';
  preparationSource: 'HERO' | 'NECROMANCY' | null;
}
export type NecromanceOrigin =
  | { kind: 'ECOLOGICAL_MONSTER'; speciesId: string; encounterId: string; bodyId: string; opportunityId: string; victoryResultId: string }
  | { kind: 'PERSON' | 'TRANSFORMED_PERSON' | 'PERSONALITY_BOUND' | 'COPIED_SOUL' | 'HERO_SOUL' | 'MONARCH_REMNANT' | 'UNKNOWN'; sourceId: string };
export interface NecromanceUndeadIntent {
  individualId: string; origin: NecromanceOrigin; growth: NecromanceGrowth; policy: NecromancePolicy;
}
export interface NecromanceFoundationIntent {
  foundationVersion: string; seed: number; protagonistId: string; depth: number; highestSafeDepth: number;
  growth: { hero: NecromanceGrowth; necromancy: NecromanceGrowth }; core: NecromanceCore;
  undead: NecromanceUndeadIntent[]; deployedIds: string[];
}
export type NecromanceFormState =
  | { kind: 'UNLEARNED' }
  | { kind: 'PREPARING'; periodId: string; heroActionId: string | null; necromancyActionId: string | null }
  | { kind: 'READY'; periodId: string; heroActionId: string; necromancyActionId: string }
  | { kind: 'ACTIVE'; activationResultId: string; remainingOpportunities: number }
  | { kind: 'RECOVERING'; remainingNormalActions: number };
export interface NecromanceDiagnostic {
  code: string; severity: 'ERROR'; path: string; ruleId: string; relatedIds: string[]; message: string; repairHint: string;
}
export class NecromanceContractError extends Error {
  constructor(public readonly diagnostic: NecromanceDiagnostic) { super(JSON.stringify(diagnostic)); this.name = 'NecromanceContractError'; }
}
