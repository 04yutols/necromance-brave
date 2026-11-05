import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { NecromanceAuthoring, NECROMANCE_AUTHORING_MANIFEST as M, authoringJson, necromanceFail, NecromanceContractError } from '@necromance/cardinal-engine';

const provider = new AjvJsonSchemaValidator();
const validators = new Map(M.tools.map(t => [t.name, { input: provider.getValidator<Record<string, unknown>>(t.inputSchema as unknown as JsonSchemaType), output: provider.getValidator(t.outputSchema as unknown as JsonSchemaType) }]));
export const AUTHORING_RESOURCE_URIS = M.resources.map(r => r.uri);
export const isAuthoringTool = (name: string) => validators.has(name);
export function validateAuthoringArguments(name: string, value: unknown): Record<string, unknown> {
  authoringJson(value);
  if (value && typeof value === 'object' && 'authoringVersion' in value && value.authoringVersion !== M.authoringVersion) necromanceFail('UNSUPPORTED_AUTHORING_VERSION', '$.authoringVersion', 'AUTH-02', 'Unsupported authoring pipeline version');
  const result = validators.get(name)!.input(value);
  if (!result.valid) necromanceFail('INVALID_AUTHORING_ARGUMENTS', '$', 'AUTH-02', result.errorMessage); return result.data;
}
export function callAuthoringTool(name: string, args: Record<string, unknown>) {
  let output: ReturnType<typeof NecromanceAuthoring.compile> | ReturnType<typeof NecromanceAuthoring.bake> | ReturnType<typeof NecromanceAuthoring.validate> | ReturnType<typeof NecromanceAuthoring.project>;
  switch (name) {
    case 'cardinal_compile_necromance_authoring': output = NecromanceAuthoring.compile(args.intent); break;
    case 'cardinal_validate_necromance_authoring': {
      output = NecromanceAuthoring.validate(args.artifact);
      if (!output.valid) throw new NecromanceContractError(output.diagnostics[0]); break;
    }
    case 'cardinal_bake_necromance_authoring': output = NecromanceAuthoring.bake(args.compiled); break;
    case 'cardinal_project_necromance_narrative': output = NecromanceAuthoring.project(args.package, args.view); break;
    default: necromanceFail('UNKNOWN_TOOL', '$.name', 'AUTH-02', 'Unknown authoring operation');
  }
  const result = validators.get(name)!.output(output);
  if (!result.valid) necromanceFail('OUTPUT_CONTRACT_DRIFT', '$', 'AUTH-02', result.errorMessage); return output;
}
export function readAuthoringResource(uri: string) {
  const entry = M.resources.find(r => r.uri === uri);
  if (!entry) necromanceFail(uri.startsWith('cardinal://necromance-authoring/v1/') ? 'UNKNOWN_RESOURCE' : 'UNSUPPORTED_AUTHORING_VERSION', '$.uri', 'AUTH-02', 'Unknown authoring resource or version');
  const resources = NecromanceAuthoring.resources();
  const key = { MANIFEST: 'manifest', CATALOG: 'catalog', ABILITIES: 'abilities', BINDINGS: 'bindings' }[entry.type] as 'manifest' | 'catalog' | 'abilities' | 'bindings';
  return { kind: 'NECROMANCE_AUTHORING_RESOURCE', authoringVersion: M.authoringVersion, stage: 'IMPLEMENTED_AUTHORING_ONLY', rulesetVersion: null, gameRuntimeAvailable: false, data: resources[key], provenance: resources.provenance };
}
