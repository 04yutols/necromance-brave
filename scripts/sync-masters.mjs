import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export const MASTER_FILES = ['cardinal_mcp_and_codex_skills_manifest.json', 'cardinal_procedural_generators_config.json', 'tier1_floor1_to_10_master_data.json', 'weapon_sword_skills_master.json'];
const root = new URL('../', import.meta.url);
const destination = new URL('packages/cardinal-engine/src/generated/masters/', root);
const check = process.argv.includes('--check');
const digest = data => createHash('sha256').update(data).digest('hex');
const files = {};
if (!check) await mkdir(destination, { recursive: true });
for (const name of MASTER_FILES) {
  const source = await readFile(new URL(`docs/specs/${name}`, root));
  JSON.parse(source.toString());
  files[name] = digest(source);
  if (check) {
    const copy = await readFile(new URL(name, destination));
    if (!source.equals(copy)) throw new Error(`Generated master is stale: ${name}`);
  } else {
    await writeFile(new URL(name, destination), source);
    await rm(new URL(`packages/cardinal-engine/dist/data/${name}`, root), { force: true });
  }
}
const scalerSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/scaling/CardinalFloorScaler.ts', root)));
const soulRulesSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/ecosystem/CardinalSoulRules.ts', root)));
const progressionSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/scaling/CardinalProgressionRules.ts', root)));
const trapSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/dungeon/CardinalTrapRules.ts', root)));
const economySourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/economy/CardinalEconomyRules.ts', root)));
const bossSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/ecosystem/CardinalBossRules.ts', root)));
const balanceSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/data/combat_balance_profiles.json', root)));
const authoritySourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/skills/CardinalAuthorityRules.ts', root)));
const authoritySynthesisSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/skills/CardinalUniqueSkillSynthesizer.ts', root)));
const telemetrySourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/skills/CardinalTelemetryRules.ts', root)));
const telemetrySynthesisSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/skills/CardinalTelemetrySynthesizer.ts', root)));
const equipmentSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/economy/CardinalEquipmentRules.ts', root)));
const swordSkillSourceSha256 = digest(await readFile(new URL('packages/cardinal-engine/src/skills/CardinalSwordSkillRules.ts', root)));
const skillMasterySourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/skills/CardinalSkillMasteryRules.ts',root)));
const campaignBossSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/ecosystem/CardinalCampaignBossRules.ts',root)));
const campaignQuestSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/quests/CardinalFloorQuestGenerator.ts',root)));
const reachableCombatSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/ecosystem/CardinalReachableCombatRules.ts',root)));
const milestoneSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/quests/CardinalQuestAndTrialGenerator.ts',root)));
const dungeonSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/dungeon/CardinalDungeonDAGGenerator.ts',root)));
const encounterSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/dungeon/CardinalEncounterRules.ts',root)));
const floorPackageSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/floors/CardinalFloorPackage.ts',root)));
const floorDefinitionSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/floors/FloorDefinition.ts',root)));
const canonicalDigestSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/floors/CanonicalDigest.ts',root)));
const authoredResolverSourceSha256=digest(await readFile(new URL('packages/cardinal-engine/src/floors/AuthoredFloorResolver.ts',root)));
const worldSourceFiles = ['naming/SyllableNameGenerator.ts', 'world/CardinalWorldRules.ts', 'world/CardinalAdventurerGenerator.ts', 'world/CardinalCpuPlanner.ts', 'quests/CardinalPartyQuestGenerator.ts', 'experience/QuestExperienceAnalyzer.ts'];
const worldSourceSha256 = digest(JSON.stringify(await Promise.all(worldSourceFiles.map(async name => [name, digest(await readFile(new URL(`packages/cardinal-engine/src/${name}`, root)))]))));
const floorMathSources = { scalerSourceSha256, soulRulesSourceSha256, progressionSourceSha256, trapSourceSha256, economySourceSha256, bossSourceSha256, balanceSourceSha256, authoritySourceSha256, authoritySynthesisSourceSha256, telemetrySourceSha256, telemetrySynthesisSourceSha256, equipmentSourceSha256, swordSkillSourceSha256, skillMasterySourceSha256, campaignBossSourceSha256, campaignQuestSourceSha256, reachableCombatSourceSha256, milestoneSourceSha256, dungeonSourceSha256, encounterSourceSha256 };
// Reconstruct the pre-world identity from the current math, never from a blanket allowlist.
// Any unrelated master or protected calculation change invalidates this compatibility identity.
const preWorldFiles = { ...files };
for (const name of MASTER_FILES.slice(0, 2)) {
  const source = JSON.parse(await readFile(new URL(`docs/specs/${name}`, root), 'utf8'));
  if (name === 'cardinal_procedural_generators_config.json') {
    delete source.worldSimulationRules; delete source.questExperienceRules;
  } else {
    source.mcpServerManifest.tools = source.mcpServerManifest.tools.filter(t => !['cardinal_generate_world_roster', 'cardinal_generate_party_quests', 'cardinal_audit_quest_experience','cardinal_audit_world_simulation'].includes(t.name));
    source.mcpServerManifest.resources = source.mcpServerManifest.resources.filter(r => !['cardinal://world/rules', 'cardinal://experience/rules'].includes(r.uri));
  }
  preWorldFiles[name] = digest(JSON.stringify(source, null, 2) + '\n');
}
const foundationManifest=JSON.parse(await readFile(new URL('docs/specs/cardinal_mcp_and_codex_skills_manifest.json',root),'utf8'));
foundationManifest.mcpServerManifest.tools=foundationManifest.mcpServerManifest.tools.filter(t=>t.name!=='cardinal_audit_world_simulation');
const foundationFiles={...files};
foundationFiles['cardinal_mcp_and_codex_skills_manifest.json']=digest(JSON.stringify(foundationManifest,null,2)+'\n');
const provenance = {
  source: 'docs/specs/', files, worldSourceSha256,
  preWorldMasterDataDigest: digest(JSON.stringify({ files: preWorldFiles, ...floorMathSources })),
  foundationMasterDataDigest:digest(JSON.stringify({files:foundationFiles,worldSourceSha256,...floorMathSources})),
  authoredResolverSourceSha256, floorPackageSourceSha256, floorDefinitionSourceSha256, canonicalDigestSourceSha256, scalerSourceSha256, soulRulesSourceSha256, progressionSourceSha256, trapSourceSha256, economySourceSha256, bossSourceSha256, balanceSourceSha256, authoritySourceSha256, authoritySynthesisSourceSha256, telemetrySourceSha256, telemetrySynthesisSourceSha256, equipmentSourceSha256, swordSkillSourceSha256, skillMasterySourceSha256, campaignBossSourceSha256, campaignQuestSourceSha256, reachableCombatSourceSha256, milestoneSourceSha256, dungeonSourceSha256, encounterSourceSha256,
  masterDataDigest: digest(JSON.stringify({ files, worldSourceSha256, ...floorMathSources }))
};
const content = JSON.stringify(provenance, null, 2) + '\n';
if (check) {
  if (await readFile(new URL('provenance.json', destination), 'utf8') !== content) throw new Error('Generated master provenance is stale');
} else await writeFile(new URL('provenance.json', destination), content);
