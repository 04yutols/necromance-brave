import { COMBAT_RULES, manifest } from '@necromance/cardinal-engine';
// Advertise both the original authoring-manifest input and the structured runtime input.
export const TOOL_DEFINITIONS = manifest.mcpServerManifest.tools.map(tool => {
  if (tool.name === 'cardinal_validate_narrative_and_script') return { ...tool, inputSchema: { type: 'object' as const, required: ['floor', 'narrativeBundle'], properties: { floor: { type: 'integer', minimum: 1, maximum: 100 }, narrativeBundle: { type: 'object' } } } };
  if (tool.name === 'cardinal_audit_combat_simulation') return { ...tool, inputSchema: { type: 'object' as const, required: ['floor'], properties: { floor: { type: 'integer', minimum: 1, maximum: 100 }, encounterRule:{type:'string',enum:[...COMBAT_RULES]}, bossData: { type: 'object' }, bossDefinition: { type: 'object' }, iterations: { type: 'integer', minimum: 1, maximum: 100000, default: 1000 }, trials: { type: 'integer', minimum: 1, maximum: 100000 }, masterSeed: { type: 'integer' } } } };
  if (tool.name === 'cardinal_bake_floor_package') return { ...tool, inputSchema: { type: 'object' as const, required: ['floor'], anyOf: [{ required: ['narrativeBundle'] }, { required: ['compiledManifest', 'validatedNarrative'] }], properties: { floor: { type: 'integer', minimum: 1, maximum: 100 }, narrativeBundle: { type: 'object' }, compiledManifest: { type: 'object' }, validatedNarrative: { type: 'object' }, intent: { type: 'object' }, masterSeed: { type: 'integer' } } } };
  return tool;
});
