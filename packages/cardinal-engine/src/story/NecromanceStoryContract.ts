import { TEXT_VARIABLES } from '../text/NarrativeGovernance.js';
export const NECROMANCE_NARRATIVE_VERSION = 'NB-NARRATIVE-1.0.0';
export const NECROMANCE_STORY_VERSION = '1.0.0';
const storySites: Record<string, string> = {
  NBO_BEGIN: 'B0', NBO_EDGE: 'D1_ENTRY', NBO_FIRST: 'D1_ENTRY', NBO_DECIDE: 'D1_ENTRY', NBO_PREPARE: 'D1_SAFE',
  NBO_SURVEY: 'D1_STREET', NBO_SHELL: 'D1_SIDE_SHELL', NBO_WISP: 'D1_SIDE_WISP', NBO_GUARDIAN: 'D1_GATE',
  NBO_REMNANT: 'D1_GATE', NBO_BANDIT: 'D1_GATE', NBO_PASSAGE: 'D1_GATE', NBO_RETURN: 'B0',
};
export function necromanceStoryContract() {
  return { storyVersion: NECROMANCE_STORY_VERSION, runtimeVersions: ['NB-OPENING-1.0.0', NECROMANCE_NARRATIVE_VERSION],
    scope: 'REGISTERED_OPENING_STORY_DEFINITION_NOT_SAVE', maxBytes: 524288, maxNodes: 50000, maxDepth: 40, maxScenes: 128, maxPagesPerScene: 32,
    eventSites: structuredClone(storySites),
    variables: TEXT_VARIABLES.map(name => ({ name, handling: ['player_name', 'floor', 'tier_theme'].includes(name) ? 'BOUND_FROM_OBSERVED_RUNTIME_CONTEXT' : 'UNSUPPORTED_IN_OPENING_1_0' })),
    availableBindings: { player_name: 'PROTAGONIST_NAME', floor: 'SITE_DEPTH', tier_theme: 'SITE_LABEL' },
    absentActors: 'NEVER_FILL_WITH_LIVING_ALLIES_OR_COMPANION_SOUL',
    gameplayFromPresentation: false, beforeGuardian: 'ACTUAL_PUBLIC_HEAVY_PREPARATION',
    modes: ['NORMAL', 'FAST'], bakePolicy: 'CANONICAL_REGISTERED_SOURCE_ONLY',
    semanticReview: 'REGISTERED_SOURCE_REVIEW_PLUS_STATIC_CHECKS_NOT_ARBITRARY_PROSE_PROOF' } as const;
}
