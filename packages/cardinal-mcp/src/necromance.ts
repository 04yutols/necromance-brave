import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { NecromanceFoundation, NecromanceRules, NecromanceContractError, necromanceFail, MASTER_PROVENANCE } from '@necromance/cardinal-engine';
import type { NecromanceFoundationPackage } from '@necromance/cardinal-engine';
import manifest from './generated/necromance/manifest.json' with { type: 'json' };
import ledger from './generated/necromance/ledger.json' with { type: 'json' };
import saveEvent from './generated/necromance/save-event.json' with { type: 'json' };
import narrativePolicy from './generated/necromance/narrative-policy.json' with { type: 'json' };
import provenance from './generated/necromance/provenance.json' with { type: 'json' };

export const NECROMANCE_API_MANIFEST = manifest;
export const NECROMANCE_RESOURCE_URIS = manifest.resources.map(r => r.uri);
const schemaValidator = new AjvJsonSchemaValidator();
const validators = new Map(manifest.tools.map(t => [t.name, {
  input: schemaValidator.getValidator<Record<string, unknown>>(t.inputSchema as unknown as JsonSchemaType),
  output: schemaValidator.getValidator<Record<string, unknown>>(t.outputSchema as unknown as JsonSchemaType),
}]));
const base = () => ({ apiVersion: manifest.apiVersion, rulesetVersion: null, gameRuntimeAvailable: false as const });

export function assertNecromanceJson(value: unknown): void {
  const active = new Set<object>();
  let nodes = 0;
  const visit = (v: unknown, depth: number): void => {
    if (++nodes > 20000 || depth > 40) necromanceFail('REQUEST_BUDGET', '$', 'AUTH-02', 'JSON depth or node budget exceeded');
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
    if (typeof v === 'number' && Number.isFinite(v)) return;
    if (!v || typeof v !== 'object' || active.has(v) || Object.getOwnPropertySymbols(v).length ||
        !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) {
      necromanceFail('NON_JSON_DATA', '$', 'AUTH-01', 'Expected finite acyclic JSON without coercion');
    }
    active.add(v);
    for (const child of Array.isArray(v) ? Array.from(v) : Object.values(v)) visit(child, depth + 1);
    active.delete(v);
  };
  visit(value, 0);
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > manifest.requestBudgetBytes) {
    necromanceFail('REQUEST_BUDGET', '$', 'AUTH-02', 'Necromance request exceeds 64 KiB');
  }
}

export function isNecromanceApiTool(name: string): boolean { return validators.has(name); }
export function hasNecromanceEnvelope(value: unknown, seen = new Set<object>(), depth = 0): boolean {
  if (!value || typeof value !== 'object' || seen.has(value) || depth > 40) return false;
  seen.add(value);
  if (['apiVersion', 'foundationVersion', 'foundation', 'deployedIds', ...(depth === 0 ? ['rulesetVersion'] : [])].some(k => Object.hasOwn(value, k))) return true;
  if ('kind' in value && typeof value.kind === 'string' && (value.kind.startsWith('NECROMANCE') || value.kind === 'PROTAGONIST' || value.kind === 'UNDEAD')) return true;
  return Object.values(value).some(v => hasNecromanceEnvelope(v, seen, depth + 1));
}
export function rejectUnavailableNecromanceTool(name: string): void {
  if (Object.hasOwn(manifest.unsupportedOperations, name)) {
    const task = manifest.unsupportedOperations[name as keyof typeof manifest.unsupportedOperations];
    throw new NecromanceContractError({ code: 'CAPABILITY_UNAVAILABLE', severity: 'ERROR', path: '$.name', ruleId: 'AUTH-02', relatedIds: [task],
      message: 'This necromance operation is not implemented. Legacy execution is not a substitute.', repairHint: `Implement and verify ${task} before enabling this operation.` });
  }
  if (name.includes('necromance')) necromanceFail('UNKNOWN_TOOL', '$.name', 'AUTH-02', 'Unknown necromance operation');
}
export function validateNecromanceApiArguments(name: string, args: unknown): Record<string, unknown> {
  assertNecromanceJson(args);
  if (args && typeof args === 'object' && 'apiVersion' in args && args.apiVersion !== manifest.apiVersion) {
    necromanceFail('UNSUPPORTED_API_VERSION', '$.apiVersion', 'AUTH-02', 'Unsupported necromance API version');
  }
  const result = validators.get(name)!.input(args);
  if (!result.valid) necromanceFail('INVALID_ARGUMENTS', '$', 'AUTH-02', result.errorMessage);
  return result.data;
}
function canonicalFoundation(value: unknown): NecromanceFoundationPackage {
  const report = NecromanceFoundation.validate(value);
  if (!report.valid) throw new NecromanceContractError(report.diagnostics[0]);
  return NecromanceFoundation.generate((value as NecromanceFoundationPackage).input);
}
export function getNecromanceContract() {
  return { ...base(), scope: 'AUTHORING_CONTRACT_NOT_GAME_RUNTIME' as const, foundationVersion: NecromanceRules.version,
    capabilities: structuredClone(manifest.capabilities), resources: [...NECROMANCE_RESOURCE_URIS],
    legacyToolNames: [...manifest.legacy.toolNames], provenance: { ...structuredClone(provenance), legacyMasterDataDigest: MASTER_PROVENANCE.masterDataDigest } };
}
export function validateNecromanceCombatInput(foundation: unknown) {
  const pack = canonicalFoundation(foundation);
  return { ...base(), scope: 'COMBAT_DEFINITION_ONLY' as const, valid: true as const, foundationDigest: pack.digest,
    party: { protagonistId: pack.protagonist.id, undeadIds: [...pack.input.deployedIds], actorIds: [...pack.actors] },
    simulation: { available: false as const, reason: 'COMBAT_RUNTIME_NOT_IMPLEMENTED' as const }, diagnostics: [] };
}
export function previewNecromanceAbility(foundation: unknown, userId: string, abilityId: string) {
  const pack = canonicalFoundation(foundation), ability = NecromanceRules.ability(abilityId);
  const individual = pack.individuals.find(u => u.individualId === userId);
  const protagonist = userId === pack.protagonist.id;
  if (!protagonist && !individual) necromanceFail('UNKNOWN_INDIVIDUAL', '$.userId', 'HERO-02', 'User must be the protagonist or an owned undead, never the companion soul');
  if (protagonist && ability.user !== 'PROTAGONIST' || individual && ability.user !== 'UNDEAD') {
    necromanceFail('ABILITY_USER_MISMATCH', '$.abilityId', 'SKILL-03', 'Ability belongs to a different user kind');
  }
  if (protagonist && ability.requiredCore && ability.requiredCore !== pack.input.core) {
    necromanceFail('INELIGIBLE_CORE', '$.abilityId', 'SKILL-03', 'Ability requires another prepared core');
  }
  if (individual && individual.origin.kind !== 'ECOLOGICAL_MONSTER') necromanceFail('INELIGIBLE_ORIGIN', '$.userId', 'HERO-04', 'Only an eligible monster can own this ability');
  const calculation = NecromanceRules.calculateAbility(abilityId, pack.input.growth, pack.input.depth,
    individual && individual.origin.kind === 'ECOLOGICAL_MONSTER' ? { speciesId: individual.origin.speciesId, level: individual.growth.level } : undefined);
  return { ...base(), scope: 'ABILITY_CALCULATION_ONLY' as const, foundationDigest: pack.digest, userId, abilityId,
    learningState: protagonist ? pack.protagonist.learnedAbilityIds.includes(abilityId) ? 'INITIAL_LEARNED' as const : 'NOT_LEARNED' as const : 'SPECIES_DEFINITION' as const,
    deploymentState: protagonist ? 'PROTAGONIST' as const : pack.input.deployedIds.includes(userId) ? 'DEPLOYED' as const : 'STANDBY' as const,
    requiredForm: ability.requiredForm, formState: pack.protagonist.form.kind, executionAuthorized: false as const, calculation };
}
export type NecromanceApiResult = ReturnType<typeof getNecromanceContract> | ReturnType<typeof validateNecromanceCombatInput> | ReturnType<typeof previewNecromanceAbility>;
export function callNecromanceApiTool(name: string, args: Record<string, unknown>): NecromanceApiResult {
  let output: NecromanceApiResult;
  switch (name) {
    case 'cardinal_get_necromance_contract': output = getNecromanceContract(); break;
    case 'cardinal_validate_necromance_combat_input': output = validateNecromanceCombatInput(args.foundation); break;
    case 'cardinal_preview_necromance_ability': output = previewNecromanceAbility(args.foundation, args.userId as string, args.abilityId as string); break;
    default: necromanceFail('UNKNOWN_TOOL', '$.name', 'AUTH-02', 'Unknown necromance operation');
  }
  const checked = validators.get(name)!.output(output);
  if (!checked.valid) necromanceFail('OUTPUT_CONTRACT_DRIFT', '$', 'AUTH-02', checked.errorMessage);
  return output;
}
export function readNecromanceResource(uri: string) {
  const resource = manifest.resources.find(r => r.uri === uri);
  if (!resource) {
    const version = /^cardinal:\/\/necromance\/([^/]+)\//.exec(uri)?.[1];
    necromanceFail(version && version !== 'v1' ? 'UNSUPPORTED_API_VERSION' : 'UNKNOWN_RESOURCE', '$.uri', 'AUTH-02', 'Unknown necromance resource or version');
  }
  let data: unknown;
  switch (resource.type) {
    case 'CAPABILITIES': data = getNecromanceContract(); break;
    case 'FOUNDATION_RULES': data = NecromanceRules.snapshot(); break;
    case 'LEGACY_SKILL_ADOPTION': data = structuredClone(ledger); break;
    case 'SAVE_EVENT_CONTRACT': data = structuredClone(saveEvent); break;
    case 'NARRATIVE_POLICY': data = structuredClone(narrativePolicy); break;
    default: necromanceFail('UNKNOWN_RESOURCE', '$.uri', 'AUTH-02', 'Resource has no implementation');
  }
  return { ...base(), mode: 'NECROMANCE' as const, resourceType: resource.type, stage: resource.stage, data, provenance: structuredClone(provenance) };
}
