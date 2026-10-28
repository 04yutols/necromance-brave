import { config, skills, TEXT_VARIABLES, FORBIDDEN_TERMS, getFloorContext, NODE_TYPES, COMBAT_RULES, CardinalFloorScaler, MASTER_PROVENANCE, CardinalTrapRules, CardinalWorldRules } from '@necromance/cardinal-engine';
export const RESOURCE_URIS = ['cardinal://constants/scaling-formulas', 'cardinal://catalog/skeletons-and-rules', 'cardinal://governance/narrative-rules', 'cardinal://skills/weapon-tree-master', 'cardinal://world/rules', 'cardinal://experience/rules'];
export function readCardinalResource(uri: string): unknown {
  const floor = /^cardinal:\/\/floor\/(\d+)\/context-snapshot$/.exec(uri);
  if (floor) return { ...getFloorContext(Number(floor[1])), trap: CardinalTrapRules.snapshot(Number(floor[1])) };
  switch (uri) {
    case 'cardinal://world/rules': return CardinalWorldRules.snapshot();
    case 'cardinal://experience/rules': return { rulesDigest: CardinalWorldRules.digest, rules: CardinalWorldRules.experience };
    case RESOURCE_URIS[0]: return { ...CardinalFloorScaler.formulas, scalingRulesetVersion: CardinalFloorScaler.version, masterDataDigest: MASTER_PROVENANCE.masterDataDigest };
    case RESOURCE_URIS[1]: return { reachableCombatRules:config.reachableCombatRules,encounterRules:config.encounterRules, milestoneRules:config.questAndTrialGenerator, skeletons: config.monsterAndSoulGenerator.speciesSkeletons, equipmentRules: config.equipmentRules, telemetryRules: config.telemetryRules, authorityRules: config.authorityRules, trapRules: config.trapRules, soulRules: config.soulRules, progressionRules: config.progressionRules, mutations: config.monsterAndSoulGenerator.eliteMutationPrefixes, nodes: NODE_TYPES, rules: COMBAT_RULES };
    case RESOURCE_URIS[2]: return { variables: TEXT_VARIABLES, forbiddenTerms: FORBIDDEN_TERMS, zeroEmoji: true, lorePhases: [0.03, 0.15, 0.4, 1] };
    case RESOURCE_URIS[3]: return skills;
    default: throw new Error(`Unknown resource URI: ${uri}`);
  }
}
