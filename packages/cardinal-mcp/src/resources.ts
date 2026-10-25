import { config, skills, TEXT_VARIABLES, FORBIDDEN_TERMS, getFloorContext, NODE_TYPES, COMBAT_RULES } from '@necromance/cardinal-engine';
export const RESOURCE_URIS = ['cardinal://constants/scaling-formulas', 'cardinal://catalog/skeletons-and-rules', 'cardinal://governance/narrative-rules', 'cardinal://skills/weapon-tree-master'];
export function readCardinalResource(uri: string): unknown {
  const floor = /^cardinal:\/\/floor\/(\d+)\/context-snapshot$/.exec(uri);
  if (floor) return getFloorContext(Number(floor[1]));
  switch (uri) {
    case RESOURCE_URIS[0]: return { enemyHp: config.monsterAndSoulGenerator.baseEnemyHpFormula, enemyAtk: config.monsterAndSoulGenerator.baseEnemyAtkFormula, bossHp: 'floor(2400 * 1.085^(F-1) + 350*F)', weaponBaseAtk: 'floor(80 * 1.075^(F-1) + 10*F)', proficiencyCap: 'min(1000, round(200+8.08*(F-1), 1))', baseCol: 'floor(120 * 1.095^(F-1) + 20*F)' };
    case RESOURCE_URIS[1]: return { skeletons: config.monsterAndSoulGenerator.speciesSkeletons, mutations: config.monsterAndSoulGenerator.eliteMutationPrefixes, nodes: NODE_TYPES, rules: COMBAT_RULES };
    case RESOURCE_URIS[2]: return { variables: TEXT_VARIABLES, forbiddenTerms: FORBIDDEN_TERMS, zeroEmoji: true, lorePhases: [0.03, 0.15, 0.4, 1] };
    case RESOURCE_URIS[3]: return skills;
    default: throw new Error(`Unknown resource URI: ${uri}`);
  }
}
