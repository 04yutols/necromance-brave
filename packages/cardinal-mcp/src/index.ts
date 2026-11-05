#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startStdioServer, startSseServer } from './server.js';
import { validateToolArguments } from './validation.js';
import { CombatRule, CardinalFloorScaler, manifest, NecromanceFoundation, NecromanceContractError } from '@necromance/cardinal-engine';
import { MonteCarloCTBSimulator } from './simulator/MonteCarloCTBSimulator.js';
import {auditWorldSimulation} from './simulator/WorldSimulationAuditor.js';
export {auditWorldSimulation} from './simulator/WorldSimulationAuditor.js';
export { MonteCarloCTBSimulator } from './simulator/MonteCarloCTBSimulator.js';
import { CardinalMcpToolkit, SemanticFloorIntent } from './tools.js';
import { readCardinalResource, RESOURCE_URIS } from './resources.js';
import { TOOL_DEFINITIONS } from './toolDefinitions.js';
import { callNecromanceApiTool, isNecromanceApiTool } from './necromance.js';
import { callAuthoringTool, isAuthoringTool } from './authoring.js';
export { CardinalMcpToolkit } from './tools.js';
export { readCardinalResource } from './resources.js';

export async function callCardinalTool(name: string, args: Record<string, unknown>) {
  args = validateToolArguments(name, args);
  if (isAuthoringTool(name)) return callAuthoringTool(name, args);
  if (isNecromanceApiTool(name)) return callNecromanceApiTool(name, args);
  const floor = args.floor as number;
  switch (name) {
    case 'cardinal_compile_necromance_foundation': return NecromanceFoundation.generate(args);
    case 'cardinal_validate_necromance_foundation': {
      const report = NecromanceFoundation.validate(args.package);
      if (!report.valid) throw new NecromanceContractError(report.diagnostics[0]);
      return report;
    }
    case 'cardinal_audit_world_simulation': return auditWorldSimulation(args.accountId as number,args.cpuParties as number|undefined,args.ticks as number|undefined);
    case 'cardinal_generate_world_roster': return CardinalMcpToolkit.generateWorldRoster(args.masterSeed as number, args.cpuParties as number | undefined, args.mode as Parameters<typeof CardinalMcpToolkit.generateWorldRoster>[2]);
    case 'cardinal_generate_party_quests': return CardinalMcpToolkit.generatePartyQuests(floor, args.masterSeed as number, args.mode as Parameters<typeof CardinalMcpToolkit.generatePartyQuests>[2], args.floorDefinition as Parameters<typeof CardinalMcpToolkit.generatePartyQuests>[3]);
    case 'cardinal_audit_quest_experience': return CardinalMcpToolkit.auditQuestExperience(floor, args.masterSeed as number, args.mode as Parameters<typeof CardinalMcpToolkit.auditQuestExperience>[2], args.floorDefinition as Parameters<typeof CardinalMcpToolkit.auditQuestExperience>[3], args.history as Parameters<typeof CardinalMcpToolkit.auditQuestExperience>[4], args.evidence as Parameters<typeof CardinalMcpToolkit.auditQuestExperience>[5]);
    case 'cardinal_audit_combat_simulation': if(args.partyDefinition)return MonteCarloCTBSimulator.auditParty(floor,args.partyDefinition as Parameters<typeof MonteCarloCTBSimulator.auditParty>[1],(args.trials??args.iterations??1000)as number,(args.masterSeed??42)as number,(args.bossDefinition??args.bossData)as Parameters<typeof MonteCarloCTBSimulator.audit>[3],args.counterPolicy as 'AUTO'|'COUNTERS'|undefined,args.unsealedPartyDefinition as Parameters<typeof MonteCarloCTBSimulator.auditParty>[6],args.campaignDifficulty as Parameters<typeof MonteCarloCTBSimulator.auditParty>[7]);if(args.encounterRule)return MonteCarloCTBSimulator.auditEncounter(floor,args.encounterRule as CombatRule,(args.trials??args.iterations??1000)as number,(args.masterSeed??42)as number,(args.bossDefinition??args.bossData)as Parameters<typeof MonteCarloCTBSimulator.audit>[3]);return MonteCarloCTBSimulator.audit(floor, (args.trials ?? args.iterations ?? 1000) as number, (args.masterSeed ?? 42) as number, (args.bossDefinition ?? args.bossData) as Parameters<typeof MonteCarloCTBSimulator.audit>[3]);
    case 'cardinal_compute_floor_scaling': return CardinalMcpToolkit.computeFloorScaling(args.floorStart as number, args.floorEnd as number);
    case 'cardinal_compile_semantic_intent': return CardinalMcpToolkit.compileSemanticIntent(args as unknown as SemanticFloorIntent);
    case 'cardinal_generate_unique_weapon': return CardinalMcpToolkit.generateUniqueWeapon(floor, args.customMythicNameOverride as string | undefined, args.customLoreOverride as string | undefined);
    case 'cardinal_validate_narrative_and_script': return CardinalMcpToolkit.validateNarrativeAndScript(floor, args.narrativeBundle ?? args.textPayload);
    case 'cardinal_bake_floor_package': {
      const baked = CardinalMcpToolkit.bakeFloorPackage(floor, (args.narrativeBundle ?? args.validatedNarrative) as Parameters<typeof CardinalMcpToolkit.bakeFloorPackage>[1], args.masterSeed as number | undefined, args.intent as SemanticFloorIntent | undefined, args.compiledManifest as Parameters<typeof CardinalMcpToolkit.bakeFloorPackage>[4]);
      const directory = resolve('dist/floors'); await mkdir(directory, { recursive: true });
      const outputPath = resolve(directory, `floor_${String(floor).padStart(3, '0')}_manifest.json`);
      await writeFile(outputPath, JSON.stringify(baked, null, 2) + '\n'); return { outputPath, manifest: baked };
    }
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

async function main() {
  if (process.argv.includes('--list-tools')) console.log(JSON.stringify(TOOL_DEFINITIONS, null, 2));
  else if (process.argv.includes('--list-resources')) console.log(JSON.stringify(RESOURCE_URIS, null, 2));
  else if (process.argv.includes('--resource')) console.log(JSON.stringify(readCardinalResource(process.argv[process.argv.indexOf('--resource') + 1] ?? ''), null, 2));
  else if (process.argv.includes('--self-test')) { const crossover = CardinalFloorScaler.verifyCrossoverInequalities(100); console.log(JSON.stringify({ crossover, floors: CardinalMcpToolkit.computeFloorScaling(1, 100).length })); if (!crossover.passed) process.exitCode = 1; }
  else if (process.argv.includes('--call')) {
    const idx = process.argv.indexOf('--call');
    let args: Record<string, unknown>;
    try { args = JSON.parse(process.argv[idx + 2] ?? '{}'); }
    catch { throw new NecromanceContractError({ code: 'INVALID_JSON_INPUT', severity: 'ERROR', path: '$', ruleId: 'AUTH-02', relatedIds: [], message: 'CLI arguments must be JSON.', repairHint: 'Pass one valid JSON object after the tool name.' }); }
    console.log(JSON.stringify(await callCardinalTool(process.argv[idx + 1], args), null, 2));
  } else if (process.argv.includes('--sse')) { const http = await startSseServer(callCardinalTool, Number(process.env.PORT ?? 3100)); console.error(`Cardinal SSE listening on 127.0.0.1:${(http.address() as { port: number }).port}`); }
  else await startStdioServer(callCardinalTool);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(error => { console.error(error.message); process.exitCode = 1; });
