import { NECROMANCE_AREA_BOARD_VALIDATION_PROFILES, NECROMANCE_REGIONAL_GENERATOR, NecromanceRegionalRules, validateNecromanceAreaBoard, getAreaBoardContractSnapshot } from '@necromance/cardinal-engine';
import type { AreaBoardValidationProfile } from '@necromance/cardinal-engine';
import { projectNecromanceCampaign, projectNecromanceRegionalExpedition } from '@necromance/core-runtime';
import { NecromanceExecutionRules, NECROMANCE_EXECUTION_REGISTRY, NECROMANCE_EXECUTION_VERSION, NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_OPENING_VERSION, NecromanceOpeningRules, NecromanceContractError, sha256, canonicalJson } from '@necromance/cardinal-engine';
import { decodeNecromanceSave, predictNecromanceAutonomy, validateNecromanceJson, getNecromanceOpeningProgress, projectNecromanceWorld } from '@necromance/core-runtime';
import { auditNecromanceCombat, summarizeNecromanceCombatAudit, NECROMANCE_AUDIT_CONTRACT } from '../simulator/NecromanceCombatAuditor.js';
import { auditNecromanceOpening, summarizeNecromanceOpeningAudit } from '../simulator/NecromanceOpeningAuditor.js';
import { NecromanceStoryPackage, necromanceStoryContract, NECROMANCE_NARRATIVE_VERSION } from '@necromance/cardinal-engine';
import { projectNecromanceStory } from '@necromance/core-runtime';
import { auditNecromanceStory, summarizeNecromanceStoryAudit } from '../simulator/NecromanceStoryAuditor.js';
const api = { type: 'string', const: '1.0.0' };
const schema = (properties: Record<string, unknown>, optional: Record<string, unknown> = {}) => ({ type: 'object' as const, properties: { apiVersion: api, ...properties, ...optional }, required: ['apiVersion', ...Object.keys(properties)], additionalProperties: false });
export const EXECUTION_TOOLS = [
  { name: 'cardinal_compile_necromance_story', description: 'Compile the registered opening structure and sixteen-variable policy; edited prose remains an unregistered preview.', inputSchema: schema({ intent: { type: 'object' } }), outputSchema: { type: 'object' as const, required: ['kind', 'definition', 'digest'], additionalProperties: true } },
  { name: 'cardinal_validate_necromance_story', description: 'Regenerate a story artifact from its input and reject changed derived fields or unregistered packages.', inputSchema: schema({ artifact: { type: 'object' } }), outputSchema: { type: 'object' as const, required: ['valid', 'digest', 'diagnostics'], additionalProperties: true } },
  { name: 'cardinal_bake_necromance_package', description: 'Seal only an exact regenerated and reviewed registered opening story; no save writes.', inputSchema: schema({ compiled: { type: 'object' } }), outputSchema: { type: 'object' as const, required: ['kind', 'definition', 'digest'], additionalProperties: true } },
  { name: 'cardinal_project_necromance_story', description: 'Replay a checkpoint and return only personally observed current/history text. Never accepts external knowledge or viewer state.', inputSchema: schema({ checkpoint: { type: 'object' }, view: { type: 'string', enum: ['CURRENT', 'HISTORY'] } }), outputSchema: { type: 'object' as const, required: ['scope', 'entries', 'unreadCount', 'stateChanged'], additionalProperties: true } },
  { name: 'cardinal_audit_necromance_story', description: 'Audit 48 normal opening paths in three display modes, including saved cursors, retries and all 22 scenes. Later chapters remain static definitions.', inputSchema: schema({ rulesetVersion: { type: 'string', const: NECROMANCE_NARRATIVE_VERSION }, mode: { type: 'string', enum: ['FULL', 'SMOKE'] } }), outputSchema: { type: 'object' as const, required: ['scope', 'trials', 'completedTrials', 'errors', 'checks', 'passed'], additionalProperties: true } },
  { name: 'cardinal_get_necromance_execution_capabilities', description: 'Published headless runtime versions and remaining unsupported game capabilities.', inputSchema: schema({}), outputSchema: { type: 'object' as const, required: ['apiVersion', 'rulesetVersion', 'capabilities'], additionalProperties: true } },
  { name: 'cardinal_replay_necromance_checkpoint', description: 'Replay and verify an isolated new-rules checkpoint without writing a save.', inputSchema: schema({ checkpoint: { type: 'object' } }), outputSchema: { type: 'object' as const, required: ['valid', 'purpose', 'binding', 'digest'], additionalProperties: false, properties: { valid: { type: 'boolean' }, purpose: { type: 'string' }, binding: { type: 'object' }, digest: { type: 'string' } } } },
  { name: 'cardinal_predict_necromance_autonomy', description: 'Use the same pure public-state choice as the new runtime; no RNG or save changes.', inputSchema: schema({ checkpoint: { type: 'object' }, actorId: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,96}$' } }), outputSchema: { type: 'object' as const, required: ['abilityId', 'targetId', 'reason', 'fallbackReason'], additionalProperties: true } },
  { name: 'cardinal_audit_necromance_combat', description: 'Run the canonical headless runtime. FULL is exactly 1000 trials plus separate comparisons; SMOKE cannot satisfy completion.', inputSchema: schema({ rulesetVersion: { type: 'string', const: NECROMANCE_EXECUTION_VERSION }, seed: { type: 'integer', minimum: 0, maximum: 4294967295 }, mode: { type: 'string', enum: ['FULL', 'SMOKE'] } }), outputSchema: { type: 'object' as const, required: ['scope', 'trials', 'completedTrials', 'errors', 'checks', 'passed'], additionalProperties: true } },
  { name: 'cardinal_generate_necromance_region', description: 'Generate and bind a regional expedition for depths 2 through 99. Does not grant campaign access.', inputSchema: schema({ generatorVersion: { type: 'string', const: NECROMANCE_REGIONAL_GENERATOR }, depth: { type: 'integer', minimum: 2, maximum: 99 }, seed: { type: 'integer', minimum: 0, maximum: 4294967295 } }), outputSchema: { type: 'object' as const, required: ['kind', 'scope', 'digest'], additionalProperties: true } },
  { name: 'cardinal_get_necromance_campaign_progress', description: 'Replay a normal campaign entry save and return current local passage options. Does not expose later scenes.', inputSchema: schema({ checkpoint: { type: 'object' } }), outputSchema: { type: 'object' as const, required: ['scope', 'depth', 'stateChanged'], additionalProperties: true } },
  { name: 'cardinal_get_necromance_regional_progress', description: 'Replay a regional audit checkpoint and return the local route and package. Does not write a save.', inputSchema: schema({ checkpoint: { type: 'object' } }), outputSchema: { type: 'object' as const, required: ['scope', 'package', 'expedition', 'moves', 'stateChanged'], additionalProperties: true } },
  { name: 'cardinal_get_necromance_opening_progress', description: 'Replay a normal opening checkpoint and return only current legal actions and known result facts. No narrative package or writes.', inputSchema: schema({ checkpoint: { type: 'object' } }), outputSchema: { type: 'object' as const, required: ['scope', 'rulesetVersion', 'location', 'complete', 'stateChanged'], additionalProperties: true } },
  { name: 'cardinal_audit_necromance_opening', description: 'Execute normal starting commands, acquisition choices and 0-3 formations through the opening. FULL is 48 deterministic paths; no audit growth or story bake.', inputSchema: schema({ rulesetVersion: { type: 'string', const: NECROMANCE_OPENING_VERSION }, mode: { type: 'string', enum: ['FULL', 'SMOKE'] } }), outputSchema: { type: 'object' as const, required: ['scope', 'trials', 'completedTrials', 'errors', 'checks', 'passed'], additionalProperties: true } },
  { name: 'cardinal_validate_necromance_area_board', description: 'Validate a versioned area tile board definition for graph integrity, route metrics, branching, mandatory battles and standard area baselines.', inputSchema: schema({ board: { type: 'object' }, profile: { type: 'string', enum: NECROMANCE_AREA_BOARD_VALIDATION_PROFILES } }, { rulesetVersion: { type: 'string' } }), outputSchema: { type: 'object' as const, required: ['valid', 'profile', 'contractVersion', 'standardsVersion', 'areaId', 'boardVersion', 'counts', 'routes', 'distinctBranchCount', 'maxExplorationTilesInSingleSortie', 'mandatoryBattlesBeforeBoss', 'diagnostics'], additionalProperties: true } },
];
export const EXECUTION_RESOURCE_URIS = ['cardinal://necromance-execution/v1/capabilities', 'cardinal://necromance-execution/v1/audit-contract', 'cardinal://necromance-execution/v1/opening-contract', 'cardinal://necromance-execution/v1/story-contract', 'cardinal://necromance-execution/v1/story-package', 'cardinal://necromance-execution/v1/area-board-contract'];
export function executionFailure(code: string, message: string): never { throw new NecromanceContractError({ code, severity: 'ERROR', path: '$', ruleId: 'AUTH-02', relatedIds: [], message, repairHint: 'Use the explicit execution endpoint, matching API/runtime versions and an unmodified new-rules checkpoint.' }); }
export function executionCapabilities() {
  return { apiVersion: '1.0.0', scope: 'HEADLESS_SUBSET_NOT_GAME_COMPLETION', rulesetVersion: NECROMANCE_EXECUTION_VERSION,
    latestRulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION,
    published: Object.entries(NECROMANCE_EXECUTION_REGISTRY).map(([version, capabilities]) => ({ binding: NecromanceExecutionRules.binding(version), capabilities: [...capabilities] })),
    capabilities: { acquisitionGrowthFormation: true, headlessCommandCombat: true, transformation: true, transformationStoryAcquisition: false, combatAudit1000: true,
      openingRouteResultsKnowledge: true, openingNarrativePackage: true, openingNarrativeReachability: true, openingWorldRuntime: true, openingSupplyContact: true, openingOldTownGuardhouseArea: true, openingBellTowerRuinsArea: true, openingCollapsedBarracksArea: true, openingInnerOssuaryArea: true, openingExecutionHallArea: true, enemyOnlyCatalogV1: true, regionCompletionRecord: true, equipmentOverhaulStage1: true, equipmentOverhaulStage2: true, monsterVarietyPhase1: true, regionalGeneration: true, regionalExpeditionAudit: true, campaignCityEntry: true, campaignCityAndRidge: true, campaignFort: true, campaignTemple: true, campaignBasin: true, campaignGateway: true, campaignForest: true, campaignCastleGate: true, campaignThroneApproach: true, campaignFinale: true, campaignCommanderDuel: true, fullChapterReachability: false,
      saveCodec: true, atomicStorageAdapter: true, indexedDbBrowserVerified: false, authoringPackIsSave: false, worldRuntime: false, storyReachability: false, ui: false, cloud: false, gameGate: 'NOT_READY' } };
}
export function readExecutionResource(uri: string) {
  if (uri === EXECUTION_RESOURCE_URIS[0]) return executionCapabilities();
  if (uri === EXECUTION_RESOURCE_URIS[1]) return structuredClone(NECROMANCE_AUDIT_CONTRACT);
  if (uri === EXECUTION_RESOURCE_URIS[2]) return NecromanceOpeningRules.snapshot();
  if (uri === EXECUTION_RESOURCE_URIS[3]) return necromanceStoryContract();
  if (uri === EXECUTION_RESOURCE_URIS[4]) return NecromanceStoryPackage.registered();
  if (uri === EXECUTION_RESOURCE_URIS[5]) return getAreaBoardContractSnapshot();
  return executionFailure('UNKNOWN_EXECUTION_RESOURCE', 'Unknown versioned execution resource');
}
export function callExecutionTool(name: string, raw: unknown): Record<string, unknown> {
  validateNecromanceJson(raw);
  const declaration = EXECUTION_TOOLS.find(t => t.name === name); if (!declaration) executionFailure('UNKNOWN_EXECUTION_TOOL', 'Unknown execution operation');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) executionFailure('INVALID_ARGUMENTS', 'Expected a strict object');
  const args = raw as Record<string, unknown>;
  const allowedKeys = Object.keys(declaration.inputSchema.properties);
  const argKeys = Object.keys(args);
  if (declaration.inputSchema.required.some(key => !Object.hasOwn(args, key)) || argKeys.some(key => !allowedKeys.includes(key))) executionFailure('INVALID_ARGUMENTS', 'Unknown or missing input fields');
  if (args.apiVersion !== '1.0.0') executionFailure('UNSUPPORTED_API_VERSION', 'Execution API version is not supported');
  if (name === 'cardinal_get_necromance_execution_capabilities') return executionCapabilities();
  if (name === 'cardinal_compile_necromance_story') return NecromanceStoryPackage.compile(args.intent);
  if (name === 'cardinal_validate_necromance_story') return NecromanceStoryPackage.validate(args.artifact);
  if (name === 'cardinal_bake_necromance_package') return NecromanceStoryPackage.bake(args.compiled);
  if (name === 'cardinal_audit_necromance_story') {
    if (args.rulesetVersion !== NECROMANCE_NARRATIVE_VERSION) executionFailure('UNSUPPORTED_EXECUTION_RULESET', 'Story audit requires its explicit published version');
    if (!['FULL', 'SMOKE'].includes(args.mode as string)) executionFailure('INVALID_ARGUMENTS', 'Invalid story audit mode');
    return summarizeNecromanceStoryAudit(auditNecromanceStory(args.mode as 'FULL' | 'SMOKE'));
  }
  if (name === 'cardinal_audit_necromance_opening') {
    if (args.rulesetVersion !== NECROMANCE_OPENING_VERSION) executionFailure('UNSUPPORTED_EXECUTION_RULESET', 'Opening audit requires the published opening ruleset');
    if (!['FULL', 'SMOKE'].includes(args.mode as string)) executionFailure('INVALID_ARGUMENTS', 'Invalid opening audit mode');
    return summarizeNecromanceOpeningAudit(auditNecromanceOpening(args.mode as 'FULL' | 'SMOKE'));
  }
  if (name === 'cardinal_audit_necromance_combat') {
    if (args.rulesetVersion !== NECROMANCE_EXECUTION_VERSION) executionFailure('UNSUPPORTED_EXECUTION_RULESET', 'Audit requires the published audit ruleset');
    if (!Number.isSafeInteger(args.seed) || (args.seed as number) < 0 || (args.seed as number) > 0xffffffff || !['FULL', 'SMOKE'].includes(args.mode as string)) executionFailure('INVALID_ARGUMENTS', 'Invalid seed or audit mode');
    return summarizeNecromanceCombatAudit(auditNecromanceCombat(args.seed as number, args.mode as 'FULL' | 'SMOKE'));
  }
  if (name === 'cardinal_generate_necromance_region') return NecromanceRegionalRules.generate({ generatorVersion: args.generatorVersion, depth: args.depth, seed: args.seed });
  if (name === 'cardinal_validate_necromance_area_board') {
    if (!NECROMANCE_AREA_BOARD_VALIDATION_PROFILES.includes(args.profile as AreaBoardValidationProfile)) executionFailure('INVALID_ARGUMENTS', 'Invalid area board validation profile');
    let rulesetVersion: string | undefined;
    if (Object.hasOwn(args, 'rulesetVersion')) {
      if (typeof args.rulesetVersion !== 'string') executionFailure('INVALID_ARGUMENTS', 'Invalid area board validation rulesetVersion');
      if (!Object.hasOwn(NECROMANCE_EXECUTION_REGISTRY, args.rulesetVersion)) executionFailure('UNSUPPORTED_EXECUTION_RULESET', 'Unknown execution ruleset version');
      rulesetVersion = args.rulesetVersion;
    }
    return validateNecromanceAreaBoard(args.board, args.profile as AreaBoardValidationProfile, rulesetVersion) as unknown as Record<string, unknown>;
  }
  const state = decodeNecromanceSave(args.checkpoint);
  if (name === 'cardinal_get_necromance_campaign_progress') return projectNecromanceCampaign(state);
  if (name === 'cardinal_get_necromance_regional_progress') return projectNecromanceRegionalExpedition(state);
  if (name === 'cardinal_project_necromance_story') {
    if (!['CURRENT', 'HISTORY'].includes(args.view as string)) executionFailure('INVALID_ARGUMENTS', 'Invalid story projection view');
    return projectNecromanceStory(state, args.view as 'CURRENT' | 'HISTORY');
  }
  if (name === 'cardinal_get_necromance_opening_progress' && state.campaign?.active) executionFailure('CAMPAIGN_ROUTE_REQUIRED', 'Use the campaign progress tool for the current route');
  if (name === 'cardinal_get_necromance_opening_progress') return { ...getNecromanceOpeningProgress(state), ...(state.world ? { world: projectNecromanceWorld(state) } : {}) };
  if (name === 'cardinal_replay_necromance_checkpoint') return { valid: true, purpose: state.receipts.initial.purpose === 'AUDIT' ? 'AUDIT_NOT_NORMAL_PROGRESS' : 'NORMAL_HEADLESS_SUBSET', binding: state.rules, digest: sha256(canonicalJson(state)) };
  if (typeof args.actorId !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(args.actorId)) executionFailure('INVALID_ACTOR_ID', 'Expected a stable actor ID');
  return predictNecromanceAutonomy(state, args.actorId);
}
