import {CardinalFloorPackage, CardinalAdventurerGenerator, CardinalPartyQuestGenerator, QuestExperienceAnalyzer, AuthoredFloorResolver, type AuthoredFloorDefinition, type WorldMode, type QuestExperienceEvidence, type PartyQuestDefinition} from '@necromance/cardinal-engine';
export {normalizeNarrative} from '@necromance/cardinal-engine';
export type {SemanticFloorIntent} from '@necromance/cardinal-engine';
export class CardinalMcpToolkit extends CardinalFloorPackage {
  public static generateWorldRoster(seed: number, cpuParties?: number, mode?: WorldMode) { return CardinalAdventurerGenerator.generate(seed, cpuParties, mode); }
  public static generatePartyQuests(floor: number, seed: number, mode: WorldMode = 'STANDARD', definition?: AuthoredFloorDefinition) {
    AuthoredFloorResolver.validate(definition ? [definition] : undefined);
    return CardinalPartyQuestGenerator.generate(floor, seed, mode, definition ? AuthoredFloorResolver.ecosystem(floor, seed, definition) : undefined);
  }
  public static auditQuestExperience(floor: number, seed: number, mode: WorldMode = 'STANDARD', definition?: AuthoredFloorDefinition, history?: PartyQuestDefinition[], evidence?: Record<string, QuestExperienceEvidence>) {
    AuthoredFloorResolver.validate(definition ? [definition] : undefined);
    return QuestExperienceAnalyzer.analyze({ floor, seed, mode, ...(definition ? { ecosystem: AuthoredFloorResolver.ecosystem(floor, seed, definition) } : {}), ...(history ? { history } : {}), ...(evidence ? { evidence } : {}) });
  }
}
