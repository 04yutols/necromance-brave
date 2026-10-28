import { createFloorDefinition } from './FloorDefinition.js';
import { canonicalJson } from './CanonicalDigest.js';
import {CardinalCampaignBossRules} from '../ecosystem/CardinalCampaignBossRules.js';
import {CardinalFloorQuestGenerator} from '../quests/CardinalFloorQuestGenerator.js';
import {CardinalReachableCombatRules} from '../ecosystem/CardinalReachableCombatRules.js';
import {config,tier1,skills,MASTER_PROVENANCE} from '../data/masters.js';
import {CardinalEncounterRules} from '../dungeon/CardinalEncounterRules.js';
import {CardinalSwordSkillRules} from '../skills/CardinalSwordSkillRules.js';
import {CardinalFloorScaler} from '../scaling/CardinalFloorScaler.js';
import {CardinalUniqueGenerator} from '../weapons/CardinalUniqueGenerator.js';
import {CardinalMonsterAndSoulGenerator,SkeletonSelection,CombatRule,COMBAT_RULES,FloorEcosystemBundle} from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import {CardinalQuestAndTrialGenerator} from '../quests/CardinalQuestAndTrialGenerator.js';
import {CardinalTownEconomyGenerator} from '../economy/CardinalTownEconomyGenerator.js';
import {CardinalDungeonDAGGenerator} from '../dungeon/CardinalDungeonDAGGenerator.js';
import {getFloorContext} from '../ecosystem/BiomeCatalog.js';
import {validateNarrative,FloorNarrativeBundle,forbiddenMatches,containsEmoji} from '../text/NarrativeGovernance.js';
import {CardinalSoulRules} from '../ecosystem/CardinalSoulRules.js';
import {CardinalProgressionRules} from '../scaling/CardinalProgressionRules.js';
import {CardinalTrapRules} from '../dungeon/CardinalTrapRules.js';
import {CardinalEconomyRules} from '../economy/CardinalEconomyRules.js';
import {CardinalBossRules} from '../ecosystem/CardinalBossRules.js';
import {CardinalAuthorityRules} from '../skills/CardinalAuthorityRules.js';
import {CardinalTelemetryRules} from '../skills/CardinalTelemetryRules.js';
export interface SemanticFloorIntent { floor: number; masterSeed?: number; storyThemeTitle: string; spotNames: string[]; selectedSkeletons: SkeletonSelection; subDungeonCombatRule: CombatRule; bossPhase2Concept: string }
export class CardinalFloorPackage {
  public static computeFloorScaling(floorStart: number, floorEnd: number) {
    CardinalFloorScaler.assertFloor(floorStart); CardinalFloorScaler.assertFloor(floorEnd);
    if (floorStart > floorEnd) throw new RangeError('floorStart must not exceed floorEnd');
    return Array.from({ length: floorEnd - floorStart + 1 }, (_, i) => CardinalFloorScaler.computeFloorSnapshot(floorStart + i));
  }
  public static generateUniqueWeapon(floor: number, customMythicNameOverride?: string, customLoreOverride?: string) {
    for (const s of [customMythicNameOverride, customLoreOverride]) if (s && (containsEmoji(s) || forbiddenMatches(s).length)) throw new Error('Invalid custom text');
    const weapon = CardinalUniqueGenerator.getFloorUniqueManifest(floor, customMythicNameOverride);
    const context = getFloorContext(floor);
    const geometry = { scale: 1.2, edge: weapon.weaponType === 'KATANA' || weapon.weaponType === 'SCYTHE' ? 'CURVED' : 'STRAIGHT', vein: floor % 2 ? 'LINE' : 'RUNE', paletteTier: context.tier };
    return { ...weapon, lore: customLoreOverride, bladeGeometry: geometry, palette: context.palette,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M30 44L28 12L32 3L36 12L34 44Z" fill="${context.palette[0]}" stroke="${context.palette[1]}"/><path d="M23 45H41M32 46V59" stroke="${context.palette[1]}" stroke-width="3"/></svg>` };
  }
  public static semanticEcosystem(intent: SemanticFloorIntent) {
    if (intent.spotNames.length !== 6 || !intent.spotNames.every(s => s.trim())) throw new Error('Six nonempty spot names required');
    if (!COMBAT_RULES.includes(intent.subDungeonCombatRule)) throw new Error('Unknown combat rule');
    if (!validateNarrative(intent.floor, intent).valid) throw new Error('Intent failed governance validation');
    const ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(intent.floor, intent.masterSeed ?? 0, intent.selectedSkeletons);
    const keys = ['town', 'field', 'outpost', 'subDungeon', 'shrine', 'labyrinth'] as const;
    for (let i = 0; i < keys.length; i++) ecosystem.context.spots[keys[i]] = intent.spotNames[i];
    ecosystem.monsters[7].phase2Concept = intent.bossPhase2Concept;
    return ecosystem;
  }
  public static compileSemanticIntent(intent: SemanticFloorIntent) {
    const ecosystem=this.semanticEcosystem(intent);
    return { intent, ecosystem, milestones: CardinalQuestAndTrialGenerator.generateFloorMilestones(intent.floor, ecosystem), economy: CardinalTownEconomyGenerator.generateTownMarketAndRecipes(intent.floor, 0, intent.masterSeed ?? 0, ecosystem), dungeon: CardinalDungeonDAGGenerator.generate(intent.floor, 'SPOT_06_LABYRINTH', intent.masterSeed ?? 0) };
  }
  public static validateNarrativeAndScript(floor: number, narrativeBundle: unknown) { return validateNarrative(floor, normalizeNarrative(floor, narrativeBundle), typeof narrativeBundle !== 'string'); }
  public static bakeFloorPackage(floor: number, narrativeBundle: FloorNarrativeBundle, masterSeed = 0, intent?: SemanticFloorIntent, compiledManifest?: { ecosystem: FloorEcosystemBundle; intent?: SemanticFloorIntent }) {
    intent=intent??compiledManifest?.intent;
    masterSeed=intent?.masterSeed??masterSeed;
    if(!Number.isSafeInteger(masterSeed)||masterSeed<0||masterSeed>0xffffffff)throw new Error('Invalid author seed');
    narrativeBundle = normalizeNarrative(floor, narrativeBundle) as FloorNarrativeBundle;
    const validation = this.validateNarrativeAndScript(floor, narrativeBundle);
    if (!validation.valid) throw new Error(`Narrative validation failed: ${JSON.stringify(validation)}`);
    if (intent && intent.floor !== floor) throw new Error('Intent floor mismatch');
    const ecosystem = compiledManifest ? structuredClone(compiledManifest.ecosystem) : intent ? this.compileSemanticIntent(intent).ecosystem : CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, masterSeed);
    if (!ecosystem || ecosystem.floor !== floor || ecosystem.monsters?.length !== 8 || ecosystem.souls?.length !== 8 || ecosystem.context?.floor !== floor) throw new Error('Invalid compiled ecosystem');
    for (const [field, value] of Object.entries(CardinalFloorScaler.computeFloorSnapshot(floor))) if (ecosystem.context.scaling[field as keyof typeof ecosystem.context.scaling] !== value) throw new Error(`Compiled scaling is stale: ${field}`);
    if (!validateNarrative(floor, ecosystem).valid) throw new Error('Compiled ecosystem failed governance');
    if (ecosystem.monsters[6].hp !== CardinalFloorScaler.getSubBossHp(floor) || ecosystem.monsters[7].hp !== CardinalFloorScaler.getBossHp(floor)) throw new Error('Compiled boss HP differs from CardinalFloorScaler');
    const boss = ecosystem.monsters[7], skeleton = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === boss.skeleton);
    if (!skeleton || boss.atk !== CardinalFloorScaler.getEnemyAtk(floor, 'FLOOR_BOSS', skeleton.atkMod, 0, tier1.floors.find(f => f.floor === floor)?.floorBoss.attackScale)) throw new Error('Compiled boss ATK differs from CardinalFloorScaler');
    for (const monster of ecosystem.monsters) {
      if (monster.progressionRulesetVersion !== CardinalProgressionRules.version || monster.xpReward !== CardinalProgressionRules.enemyXp(floor, monster.rank)) throw new Error('Compiled enemy XP data is stale');
      const species = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === monster.skeleton);
      const mutation = config.monsterAndSoulGenerator.eliteMutationPrefixes.find(m => m.prefixId === monster.mutationId) as { defBonus?: number; agiBonus?: number } | undefined;
      if (!species || monster.rank === 'ELITE' && !mutation || monster.rank !== 'ELITE' && monster.mutationId !== undefined || monster.def !== CardinalFloorScaler.getEnemyDef(floor, monster.rank, species.defMod, mutation?.defBonus ?? 0, monster.rank === 'FLOOR_BOSS' ? tier1.floors.find(f => f.floor === floor)?.floorBoss.def : undefined) || monster.agi !== CardinalFloorScaler.getEnemyAgi(floor, species.agiMod, mutation?.agiBonus ?? 0)) throw new Error('Compiled enemy DEF/AGI data is stale');
    }
    for (let i = 0; i < 8; i++) {
      const monster = ecosystem.monsters[i], soul = ecosystem.souls[i];
      const species = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === monster.skeleton);
      const grade = monster.rank === 'FLOOR_BOSS' ? 'BOSS_UNIQUE_SOUL' : monster.rank === 'NORMAL' ? 'COMMON_SOUL' : 'ELITE_SOUL';
      if (!soul || !species || soul.monsterId !== monster.id || soul.floor !== floor || soul.skeleton !== monster.skeleton || soul.grade !== grade || soul.passive !== species.soulPassive || soul.rank !== 1 || soul.element !== monster.element || soul.rulesetVersion !== CardinalSoulRules.version || JSON.stringify(soul) !== JSON.stringify(monster.soul) || JSON.stringify(CardinalSoulRules.resolve(soul).burst) !== JSON.stringify(soul.burst)) throw new Error('Compiled soul data is stale or mismatched');
    }
    const canonicalEcosystem=intent?this.compileSemanticIntent(intent).ecosystem:CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor,masterSeed);
    if(canonicalJson(ecosystem)!==canonicalJson(canonicalEcosystem))throw new Error('Compiled ecosystem requires its original semantic intent');
    const floorDefinition=createFloorDefinition(floor,masterSeed,narrativeBundle,intent);
    const campaignQuests=CardinalFloorQuestGenerator.generate(floor,masterSeed,ecosystem);const questValidation=validateNarrative(floor,campaignQuests.map(q=>q.title+'\n'+q.briefing+'\n'+q.completion).join('\n'));if(!questValidation.valid)throw new Error('Campaign quest narrative validation failed');
    return { schemaVersion: '2.16.0', floorDefinition, ...(intent?{intent:structuredClone(intent)}:{}), campaignBossRules:{version:CardinalCampaignBossRules.version,kind:CardinalFloorQuestGenerator.floorKind(floor),reductionBps:CardinalCampaignBossRules.reductionRange(floor),standardUnsealed:CardinalCampaignBossRules.profile(floor,false,'STANDARD'),standardSealed:CardinalCampaignBossRules.profile(floor,true,'STANDARD'),milestoneUnsealed:CardinalCampaignBossRules.profile(floor,false,'MILESTONE'),milestoneSealed:CardinalCampaignBossRules.profile(floor,true,'MILESTONE')}, campaignQuestRules:CardinalFloorQuestGenerator.rules,campaignQuests, reachableCombatRules:{version:CardinalReachableCombatRules.version,minimumTelegraphCounts:CardinalReachableCombatRules.rules.minimumTelegraphCounts,openingBreakResistanceCounts:CardinalReachableCombatRules.rules.openingBreakResistanceCounts,normalWeightBps:CardinalReachableCombatRules.rules.normalWeightBps,frontPressureDamageBps:CardinalReachableCombatRules.rules.frontPressureDamageBps,unsealed:CardinalReachableCombatRules.profile(floor,false),sealed:CardinalReachableCombatRules.profile(floor,true)},encounterRulesetVersion:CardinalEncounterRules.version, encounters:{rules:CardinalEncounterRules.rules,rabbit:CardinalEncounterRules.rareEnemy(floor,masterSeed,'RARE_RABBIT'),goldenBug:CardinalEncounterRules.rareEnemy(floor,masterSeed,'GOLDEN_BUG')}, milestoneRulesetVersion:CardinalQuestAndTrialGenerator.version, milestoneRules:CardinalQuestAndTrialGenerator.rules, swordSkillRulesetVersion: CardinalSwordSkillRules.version, swordSkills: CardinalSwordSkillRules.all(), skillMasteryRules: skills.skillMasterySystem, equipmentRules: config.equipmentRules, telemetryRulesetVersion: CardinalTelemetryRules.version, telemetryRules: CardinalTelemetryRules.rules, authorityRulesetVersion: CardinalAuthorityRules.version, authorityRules: CardinalAuthorityRules.rules, bossRulesetVersion: CardinalBossRules.version, economyRulesetVersion: CardinalEconomyRules.version, facilities: { intel: CardinalEconomyRules.rules.intel.map(i => CardinalEconomyRules.intel(floor, i.id)), meals: CardinalEconomyRules.rules.meals, ingredientDrops: CardinalEconomyRules.rules.ingredientDrops, recovery: CardinalEconomyRules.rules.recovery, soulGrowth: { fusionColMultipliers: CardinalEconomyRules.rules.fusionColMultipliers, bossDust: CardinalEconomyRules.rules.bossDust, bossCol: CardinalEconomyRules.col(floor, CardinalEconomyRules.rules.bossColMultiplier) }, rareRabbitNodeChance: CardinalEconomyRules.rules.rareRabbitNodeChance }, trapRulesetVersion: CardinalTrapRules.version, trap: { context: CardinalTrapRules.snapshot(floor), mimic: CardinalTrapRules.generateMimic(floor, masterSeed) }, progressionRulesetVersion: CardinalProgressionRules.version, scalingRulesetVersion: CardinalFloorScaler.version, soulRulesetVersion: CardinalSoulRules.version, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, floor, masterSeed, ecosystem, milestones: CardinalQuestAndTrialGenerator.generateFloorMilestones(floor, ecosystem), economy: CardinalTownEconomyGenerator.generateTownMarketAndRecipes(floor, 0, masterSeed, ecosystem), uniqueWeapon: this.generateUniqueWeapon(floor), narrative: narrativeBundle };
  }
}

export function normalizeNarrative(floor: number, payload: unknown): unknown {
  if (!payload || typeof payload !== 'object' || !('anc01Arrival' in payload)) return payload;
  const legacy = payload as Record<string, any>;
  return { floor, anchors: { ANC_01_ARRIVAL: legacy.anc01Arrival, ANC_02_OUTPOST_CRISIS: legacy.anc02OutpostCrisis, ANC_03_GIMMICK_SEAL: legacy.anc03GimmickSeal, ANC_04_BOSS_ENCOUNTER: legacy.anc04BossEncounter, ANC_05_AFTERMATH_LORE: legacy.anc05AftermathLore }, bossEncounter: legacy.bossEncounter ?? { sealed: legacy.anc04BossEncounter, unsealed: legacy.anc04BossEncounter, phase2: legacy.bossPhase2Concept ?? legacy.anc04BossEncounter }, rumors: legacy.infoBrokerRumors, gazette: legacy.gazetteArticles?.[0], monoliths: legacy.monoliths ?? ['古い碑文が刻まれている。'], allyDialogue: legacy.allyTownDialogues };
}
