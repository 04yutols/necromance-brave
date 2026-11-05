import { COMBAT_RULES, parseNecromanceFoundationIntent, necromanceFail } from '@necromance/cardinal-engine';
import { z } from 'zod';
import { isAuthoringTool, validateAuthoringArguments } from './authoring.js';
import { assertNecromanceJson, isNecromanceApiTool, validateNecromanceApiArguments, rejectUnavailableNecromanceTool, hasNecromanceEnvelope } from './necromance.js';
const floor = z.number().int().min(1).max(100), seed = z.number().int().min(0).max(0xffffffff).optional();
const skeletons = z.object({ fieldMobs: z.array(z.string()).length(2), subDungeonMob: z.string(), labyrinthMob: z.string(), eliteA: z.string(), eliteB: z.string(), subBoss: z.string(), floorBoss: z.string() });
const intent = z.object({ floor, masterSeed: seed, storyThemeTitle: z.string().min(1), spotNames: z.array(z.string().min(1)).length(6), selectedSkeletons: skeletons, subDungeonCombatRule: z.enum(['RULE_A_SEAL_CORE', 'RULE_B_PART_BREAK', 'RULE_C_VIP_RESCUE', 'RULE_D_TREASURE_HUNT', 'RULE_E_MIRROR_DUEL']), bossPhase2Concept: z.string().min(1) });
const schemas: Record<string, z.ZodType> = {
  cardinal_audit_world_simulation:z.object({accountId:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),cpuParties:z.number().int().min(1).max(64).optional(),ticks:z.number().int().min(1).max(1000).optional()}).strict(),
  cardinal_generate_world_roster: z.object({ masterSeed: z.number().int().min(0).max(0xffffffff), cpuParties: z.number().int().min(1).max(64).optional(), mode: z.enum(['STANDARD','STORY']).optional() }).strict(),
  cardinal_generate_party_quests: z.object({ floor, masterSeed: z.number().int().min(0).max(0xffffffff), mode: z.enum(['STANDARD','STORY']).optional(), floorDefinition: z.unknown().optional() }).strict(),
  cardinal_audit_quest_experience: z.object({ floor, masterSeed: z.number().int().min(0).max(0xffffffff), mode: z.enum(['STANDARD','STORY']).optional(), floorDefinition: z.unknown().optional(), history: z.array(z.unknown()).max(1000).optional(), evidence: z.record(z.string().max(256),z.unknown()).refine(v=>Object.keys(v).length<=20,'Too many quest observations').optional() }).strict(),
  cardinal_compute_floor_scaling: z.object({ floorStart: floor, floorEnd: floor }),
  cardinal_compile_semantic_intent: intent,
  cardinal_generate_unique_weapon: z.object({ floor, customMythicNameOverride: z.string().min(1).optional(), customLoreOverride: z.string().optional() }),
  cardinal_validate_narrative_and_script: z.object({ floor, narrativeBundle: z.unknown().optional(), textPayload: z.string().optional() }).refine(v => v.narrativeBundle !== undefined || v.textPayload !== undefined, 'Narrative payload required'),
  cardinal_audit_combat_simulation: z.object({ floor, encounterRule:z.enum(COMBAT_RULES).optional(), trials: z.number().int().min(1).max(100000).optional(), iterations: z.number().int().min(1).max(100000).optional(), masterSeed: seed, bossDefinition: z.unknown().optional(), bossData: z.unknown().optional(), partyDefinition:z.array(z.unknown()).length(4).optional(),unsealedPartyDefinition:z.array(z.unknown()).length(4).optional(),campaignDifficulty:z.enum(['STANDARD','MILESTONE']).optional(),counterPolicy:z.enum(['AUTO','COUNTERS']).optional() }).refine(v=>!v.encounterRule||!v.partyDefinition,'Party snapshots cannot be combined with special encounter mode').refine(v=>!v.unsealedPartyDefinition||!!v.partyDefinition,'A sealed snapshot is required with a pre-seal snapshot').refine(v=>!v.counterPolicy||!!v.partyDefinition,'Counter policy requires party snapshots').refine(v=>!v.campaignDifficulty||!!v.partyDefinition,'Campaign difficulty requires party snapshots'),
  cardinal_bake_floor_package: z.object({ floor, masterSeed: seed, narrativeBundle: z.record(z.string(), z.unknown()).optional(), validatedNarrative: z.record(z.string(), z.unknown()).optional(), compiledManifest: z.record(z.string(), z.unknown()).optional(), intent: intent.optional() })
};
export function validateToolArguments(name: string, args: unknown): Record<string, unknown> {
  if (isAuthoringTool(name)) return validateAuthoringArguments(name, args);
  if (isNecromanceApiTool(name)) return validateNecromanceApiArguments(name, args);
  if (name === 'cardinal_compile_necromance_foundation' || name === 'cardinal_validate_necromance_foundation') {
    assertNecromanceJson(args);
    if (name === 'cardinal_compile_necromance_foundation') return parseNecromanceFoundationIntent(args) as unknown as Record<string, unknown>;
    if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).join(',') !== 'package') necromanceFail('INVALID_OBJECT', '$', 'AUTH-02', 'Expected exactly one package field');
    return args as Record<string, unknown>;
  }
  rejectUnavailableNecromanceTool(name);
  if (!schemas[name]) throw new Error(`Unknown tool: ${name}`);
  if (args && typeof args === 'object' && Object.hasOwn(args, 'authoringVersion')) necromanceFail('AUTHORING_CONTRACT_ONLY', '$.authoringVersion', 'AUTH-02', 'Use the versioned authoring tool; legacy execution cannot compile this input');
  // Legacy schemas may strip unknown fields. Refuse new-mode envelopes first.
  if (hasNecromanceEnvelope(args)) {
    necromanceFail('LEGACY_CONTRACT_ONLY', '$', 'AUTH-02', 'Use the versioned necromance API; this tool only executes the legacy contract');
  }
  const parsed = schemas[name].parse(args) as Record<string, unknown>;
  if (['cardinal_generate_world_roster', 'cardinal_generate_party_quests', 'cardinal_audit_quest_experience'].includes(name) && Buffer.byteLength(JSON.stringify(parsed), 'utf8') > 1024 * 1024) throw new Error('World authoring input exceeds the request budget');
  return parsed;
}
