import { awaken, stageAwakening, settleAwakening } from './NecromanceUndead.js';
import { undeadGrowthRules } from '@necromance/cardinal-engine';
import { undeadCapacity } from '@necromance/cardinal-engine';
import type { JobTrialEncounterId } from './NecromanceJobProgression.js';
import { applyJobStats, canChangeNecromanceJob, grantJobVictory, initialJobProgression, jobTrialEncounters, necromanceJobEdition, necromanceJobIds } from './NecromanceJobProgression.js';
import { NECROMANCE_EXECUTION_REGISTRY, hasNecromanceDemonFormAllJobs, hasNecromanceDemonFormInterrupt, hasNecromanceFourthJobs, hasNecromanceOpeningPreparation, necromanceOpeningPreparationRules as openingPreparation, enabledDefinitionAreaIdsForVersion, getEditionLevelCap, getRegisteredRegions, regionEditionForVersion } from '@necromance/cardinal-engine';
import { NECROMANCE_OPENING_BOSS_BREAK_VERSION, NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION, hasNecromanceBossBreak, NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, hasNecromanceRtrQuestsFull, NECROMANCE_OPENING_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, hasNecromanceRtrQuests,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  hasNecromanceRustedTriumphalRoadAreas0204, hasNecromanceRustedTriumphalRoadArea01Tuning, hasNecromanceRustedTriumphalRoadStage1, openingBalanceRustedTriumphalRoadStage1Definition, grantNecromanceGrowthWithMinCap,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  hasNecromanceBattleRedesignStage2, necromanceTacticOption, necromanceTacticPreset, necromanceUndeadTacticsRules } from '@necromance/cardinal-engine';
import { NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, hasNecromanceBattleRedesignStage1, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, hasNecromanceEquipmentStage2, openingBalanceEquipmentStage2Definition, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, hasNecromanceEquipmentStage1, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, hasNecromanceRegionG, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, hasNecromanceRegionEf, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION, hasNecromanceGuardianGate, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_CAMPAIGN_BALANCED_VERSION, hasNecromanceOpeningBalance, openingBalanceDefinition, NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_CAMPAIGN_GROWTH_VERSION, hasNecromanceOpeningGrowth } from '@necromance/cardinal-engine';
import { withOpeningBalanceCommand, openingBalanceCandidateFor, openingShopStarter, openingShopLadderBaseScale, openingShopCappedRebuildCost as comparisonRebuildCost, openingBalanceAbilityRules, type OpeningBalanceCandidate } from './NecromanceOpeningBalanceCandidate.js';
import { campaignBodyEligible, initializeNecromanceCampaign, isCampaignHunt, observeCampaignOperation, preservePassedCommanderRoute, resolveCampaignOperation } from '../narrative/NecromanceCampaignRuntime.js';
import { observeRegionalOperation, regionalBodyEligible, resolveRegionalOperation } from './NecromanceRegionalRuntime.js';
import { hasNecromanceWorld, initializeNecromanceWorld, initializeNecromanceSupplyContact, initializeNecromanceWorldFactions, resolveNecromanceWorldOperation, settleNecromanceWorld } from '../world/NecromanceWorldRuntime.js';
import { initialJobPilot, jobPilotStats, jobPilotIds, canChangePilotJob, JOB_PILOT_UNLOCK } from './NecromanceJobPilot.js';
import { hasFormRuntime, beginFormBattle, learnFormForAudit, resetFormBattle } from './NecromanceForm.js';
import { hasNarrativeRuntime, initializeNecromanceStory, captureNecromanceStory, resolveNecromanceStoryOperation, upgradeNecromanceStory } from '../narrative/NecromanceStoryRuntime.js';
import { checkpointResults } from './NecromanceResults.js';
import { hasOpeningRuntime, advanceOpeningProgress, rebuildOpeningProgress, initializeOpening, resolveOpeningOperation, observeOpeningOperation, openingBodyEligible, depthBossBindingChance, reconcileOpeningFlow, getNecromanceOpeningBoard, getDefinitionRegionAreaStatus, hasReturnedAfterClearingDefinitionArea, openingEncounterCombatRules } from '../narrative/NecromanceOpeningRuntime.js';
import { hasTacticalCombat, initialTraining, migrateLoadoutToStage2, trainNecromance, prepareTactics, beginTacticalEncounter, resolveTacticalInput, resolveFormActivate, resolveFormPass, advanceTactical, selectTacticalNext } from './NecromanceCombat.js';
import { NecromanceRules as Foundation, NecromanceExecutionRules as Rules, executionTuning as T,
  NECROMANCE_EQUIPMENT_SLOTS, NECROMANCE_EQUIPMENT_ARCHETYPES, NecromanceEquipmentRules, necromanceEquipmentTuning, necromanceEquipmentInventoryLimit, isNecromanceEquipmentAutoDismantleProtected, hasNecromanceEquipmentSystem, emptyStats18,
  NECROMANCE_WORLD_FACTIONS_VERSION, hasNecromanceWorldFactions,
  campaignCycleVersionFor, canUpgradeNecromanceCampaign, isNecromanceCampaignVersion, hasNecromanceStoryAwakening, hasNecromanceCommanderStage, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
  hasNecromanceCycleRewards, hasNecromanceGuardhouseVersion, NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, isNecromanceOpeningFlowVersion, NECROMANCE_REGIONAL_VERSION, NECROMANCE_WORLD_VERSION,
  NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_NARRATIVE_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION, isNecromanceSupplyContactVersion, isNecromanceWorldVersion,
  necromanceAuditProfiles, SeededPRNG, SyllableNameGenerator, canonicalJson, sha256 } from '@necromance/cardinal-engine';
import type { NecromanceEnemyTargetRef, NecromanceEquipmentItem, NecromanceEquipmentSlot, NecromanceEquipmentArchetype, NecromanceStats18, OpeningEncounterTuning } from '@necromance/cardinal-engine';
import type { NecromanceSave, NewNecromanceGame, Command, CommandResult, Operation, Participant, GrowthReceipt } from './NecromanceState.js';
import { fail, exact, integer, identifier, member, strictJson, digest } from './NecromanceValidation.js';
export const stableId = (domain: string, ...parts: (string | number)[]) => 'N_' + domain + '_' + sha256(canonicalJson(parts)).slice(0, 32);
export const hasEquipmentSystem = (s: NecromanceSave) => hasNecromanceEquipmentSystem(s.rules.rulesetVersion);
export const hasEquipmentStats = (s: NecromanceSave, candidate = openingBalanceCandidateFor(s)) =>
  hasEquipmentSystem(s) || hasNecromanceOpeningBalance(s.rules.rulesetVersion) || candidate?.diff.shopEquipmentComparison === true;
const standardDeploymentLimit = Foundation.snapshot().tuning.party.deployed;
export function necromanceEffectiveLevelCap(s: NecromanceSave): number {
  const depthCap = Foundation.levelCap(s.progression.highestSafeDepth);
  if (hasNecromanceRustedTriumphalRoadStage1(s.rules.rulesetVersion)) {
    return Math.max(depthCap, getEditionLevelCap(s.rules.rulesetVersion) ?? Math.max(getEditionLevelCap(s.rules.rulesetVersion) ?? 0, openingBalanceRustedTriumphalRoadStage1Definition.levelCap));
  }
  return depthCap;
}
export function necromanceDeploymentLimit(s: NecromanceSave) {
  const version = s.rules.rulesetVersion;
  if (s.receipts.initial.purpose === 'DEMON_FORM_TRIAL') {
    if (hasNecromanceFourthJobs(version)) return 3;
    if (hasNecromanceDemonFormAllJobs(version)) return 2;
  }
  let limit: number = hasNecromanceOpeningBalance(version)
    ? openingBalanceDefinition.deployment.maxUndead : standardDeploymentLimit;
  if (hasNecromanceRustedTriumphalRoadStage1(version)) {
    limit = openingBalanceRustedTriumphalRoadStage1Definition.deployment.maxUndead;
  }
  const enabledAreas = enabledDefinitionAreaIdsForVersion(version);
  for (const { region } of getRegisteredRegions()) {
    for (const unlock of region.deploymentUnlocks) {
      if (unlock.slots > limit && enabledAreas.has(unlock.afterAreaClear) &&
          hasReturnedAfterClearingDefinitionArea(s, unlock.afterAreaClear)) {
        limit = unlock.slots;
      }
    }
  }
  return limit;
}
export function isNecromanceShopSlotUnlocked(s: NecromanceSave, slot: NecromanceEquipmentSlot): boolean {
  const requiredEncounterId = openingBalanceEquipmentStage2Definition.equipment.unlockAfter[slot];
  return Object.values(s.story?.encounters ?? {}).some(
    encounter => encounter.definitionId === requiredEncounterId && encounter.outcome === 'VICTORY',
  );
}
export function resolveNecromanceShopDepth(s: NecromanceSave): number {
  return Math.max(1, s.progression.highestSafeDepth, s.campaign?.connectedThrough ?? 0);
}
export function necromanceShopPreview(s: NecromanceSave, slot: NecromanceEquipmentSlot, archetype: NecromanceEquipmentArchetype) {
  const depth = resolveNecromanceShopDepth(s);
  const price = NecromanceEquipmentRules.shopPrice(depth);
  const requiredEncounterId = openingBalanceEquipmentStage2Definition.equipment.unlockAfter[slot];
  const unlocked = isNecromanceShopSlotUnlocked(s, slot);
  const item = NecromanceEquipmentRules.buildItem({
    id: `N_equip_shop_preview_${slot}_${archetype}_${depth}`,
    slot,
    archetype,
    rarity: 'COMMON',
    depth,
    plusLevel: 0,
    equipmentClass: 'SHOP',
    rulesetVersion: s.rules.rulesetVersion,
  });
  return { depth, price, unlocked, requiredEncounterId, item };
}
function shopRebuildUnlocked(s: NecromanceSave, item: NecromanceEquipmentItem) {
  if (hasNecromanceEquipmentStage2(s.rules.rulesetVersion)) return false;
  return item.equipmentClass === 'WORN' && isNecromanceShopSlotUnlocked(s, item.slot);
}
export function resolveNecromanceUpgradeAreaId(s: NecromanceSave): string {
  if (s.expedition.siteId === 'B0' && !s.campaign?.active) {
    let areaId = 'BASE';
    let bonus = NecromanceEquipmentRules.areaMaxPlusBonus(areaId);
    for (const { region } of getRegisteredRegions()) {
      for (const area of region.areas) {
        if (area.equipmentMaxPlusBonus > bonus && getDefinitionRegionAreaStatus(s, region.regionId, area.areaId).available) {
          areaId = area.areaId;
          bonus = area.equipmentMaxPlusBonus;
        }
      }
    }
    return areaId;
  }
  if (hasOpeningRuntime(s)) {
    const board = getNecromanceOpeningBoard(s);
    if (board?.current !== undefined) return board.areaId;
  }
  return 'BASE';
}
export function openingShopCappedRebuildCost(s: NecromanceSave, item: NecromanceEquipmentItem, candidate = openingBalanceCandidateFor(s)) {
  if (!hasNecromanceOpeningBalance(s.rules.rulesetVersion)) return comparisonRebuildCost(s, item, candidate);
  const stage1 = hasNecromanceEquipmentStage1(s.rules.rulesetVersion);
  const areaId = stage1 ? resolveNecromanceUpgradeAreaId(s) : undefined;
  const cap = NecromanceEquipmentRules.maxPlusFor(item, s.rules.rulesetVersion, areaId);
  if (item.plusLevel === cap && shopRebuildUnlocked(s, item)) {
    return NecromanceEquipmentRules.upgradeCost({ ...item, plusLevel: cap - 1 }, s.rules.rulesetVersion, areaId);
  }
}
export function necromanceEquipmentUpgrade(s: NecromanceSave, item: NecromanceEquipmentItem) {
  const stage1 = hasNecromanceEquipmentStage1(s.rules.rulesetVersion);
  const areaId = stage1 ? resolveNecromanceUpgradeAreaId(s) : undefined;
  const cost = openingShopCappedRebuildCost(s, item) ?? NecromanceEquipmentRules.upgradeCost(item, s.rules.rulesetVersion, areaId);
  const equipmentClass = hasNecromanceOpeningBalance(s.rules.rulesetVersion) && shopRebuildUnlocked(s, item) ? 'SHOP' : item.equipmentClass;
  const diff = openingBalanceCandidateFor(s)?.diff;
  const baseScaleBps = openingShopLadderBaseScale(s, item);
  const upgraded = NecromanceEquipmentRules.buildItem({
    id: item.id, slot: item.slot, archetype: item.archetype, rarity: item.rarity, depth: item.depth,
    plusLevel: cost.nextPlusLevel, baseScaleBps, worn: baseScaleBps === 1250, equipmentClass,
    ...(stage1 ? { rulesetVersion: s.rules.rulesetVersion, areaId } : {}),
  }, diff?.commonStepBps, openingShopStarter(s, item));
  return { cost, upgraded };
}
export function initializeNecromanceEquipment(s: NecromanceSave, candidate = openingBalanceCandidateFor(s)) {
  if (!hasEquipmentStats(s, candidate)) return;
  const oldHeroMaxHp = s.inventory.resourcesByOwner[s.identity.protagonistId]?.hp ?? 0;
  const oldUndeadHp = Object.fromEntries(s.ownership.ownedIds.map(id => [id, s.inventory.resourcesByOwner[id]?.hp ?? 0]));
  const depth = Math.max(1, s.inventory.weapon.depth);
  if (!s.inventory.equipment) {
    const starter = NecromanceEquipmentRules.starterSet(s.worldId, depth, candidate?.diff.shopEquipmentComparison,
      hasNecromanceOpeningBalance(s.rules.rulesetVersion) ? 'WORN' : undefined,
      hasNecromanceEquipmentStage1(s.rules.rulesetVersion) ? s.rules.rulesetVersion : undefined);
    const unlockedDepth = Math.max(1, s.progression.highestSafeDepth, depth);
    const milestones = Math.max(1, Math.floor(unlockedDepth / 10) + 1);
    s.inventory.equipment = {
      items: starter.items,
      equipped: starter.equipped,
      lottery: {
        unlockedDepth,
        cachedBaseUniqueRate: Math.min(necromanceEquipmentTuning.maxBaseUniqueRate, milestones * necromanceEquipmentTuning.baseUniqueRatePerMilestone),
        uniquePityPoints: 0,
      },
    };
    s.inventory.weapon = { id: starter.equipped.WEAPON, depth };
  }
  if (!s.progression.linkAllocation) {
    s.progression.linkAllocation = NecromanceEquipmentRules.defaultLinkAllocation(s.progression.necromancy.level);
  }
  const heroStats = actorStats(s, s.identity.protagonistId, candidate);
  if (oldHeroMaxHp > 0) {
    s.inventory.resourcesByOwner[s.identity.protagonistId] = { hp: heroStats.maxHp, sp: heroStats.maxSp };
  }
  for (const id of s.ownership.ownedIds) {
    if ((oldUndeadHp[id] ?? 0) > 0 && s.actors.undeadById[id].dispersedExpeditionId === null) {
      const uStats = actorStats(s, id);
      s.inventory.resourcesByOwner[id] = { hp: uStats.maxHp, sp: uStats.maxSp };
    }
  }
}
export function createNecromanceGame(input: NewNecromanceGame, candidate?: OpeningBalanceCandidate): NecromanceSave {
  strictJson(input); if (!input || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_SHAPE');
  exact(input, ['worldId', 'seed', 'rulesetVersion', ...(Object.hasOwn(input, 'purpose') ? ['purpose'] : [])]);
  const validAuditPurpose = input.purpose === 'AUDIT' && ['NB-FORM-1.0.0', 'NB-AUDIT-1.0.0', NECROMANCE_REGIONAL_VERSION].includes(input.rulesetVersion);
  const validTrialPurpose = input.purpose === 'TRIAL' && hasNecromanceGuardhouseVersion(input.rulesetVersion);
  // Replay reconstructs trial saves with the ruleset that originally admitted them.
  const jobTrialBase = input.rulesetVersion === NECROMANCE_LATEST_EXECUTION_VERSION || input.rulesetVersion === 'NB-SUPPLY-CONTACT-1.69.0';
  const jobPilot = input.purpose === 'JOB_PILOT' && jobTrialBase;
  const jobTrial = input.purpose === 'JOB_PROGRESSION_TRIAL' && (jobTrialBase || hasNecromanceDemonFormInterrupt(input.rulesetVersion));
  const demonFormTrial = input.purpose === 'DEMON_FORM_TRIAL' && hasNecromanceDemonFormInterrupt(input.rulesetVersion);
  if (Object.hasOwn(input, 'purpose') && !jobTrial && !demonFormTrial && !validAuditPurpose && !validTrialPurpose && !jobPilot) fail('INVALID_PURPOSE'); identifier(input.worldId); integer(input.seed, 0, 0xffffffff);
  if (candidate && (candidate.diff.guardianGate
    ? input.rulesetVersion !== NECROMANCE_OPENING_BALANCED_VERSION
    : hasNecromanceOpeningBalance(input.rulesetVersion))) throw new Error('Opening balance candidate baseline version mismatch');
  if (input.rulesetVersion === NECROMANCE_REGIONAL_VERSION && input.purpose !== 'AUDIT') fail('REGIONAL_AUDIT_REQUIRED');
  const rules = Rules.binding(input.rulesetVersion), protagonistId = stableId('hero', input.worldId);
  const stats = Foundation.heroStats(1, 1);
  const save: NecromanceSave = { kind: 'NECROMANCE', schemaVersion: '1.0.0', rules, worldId: input.worldId, revision: 0,
    identity: { protagonistId, cohabitingSoulId: stableId('soul', input.worldId), name: SyllableNameGenerator.generateCharacterName(new SeededPRNG(input.seed)), seed: input.seed, prngStates: { combat: input.seed } },
    actors: { undeadById: {}, releasedIds: [] }, ownership: { ownedIds: [], deployedIds: [], opportunities: [] },
    inventory: { resourcesByOwner: { [protagonistId]: { hp: stats.maxHp, sp: stats.maxSp } }, wallet: { col: 0, researchRemnants: 0 }, weapon: { id: stableId('weapon', input.worldId), depth: 1 } },
    progression: { ...(['NB-FORM-1.0.0', 'NB-AUDIT-1.0.0', 'NB-OPENING-1.0.0', NECROMANCE_NARRATIVE_VERSION].includes(input.rulesetVersion) || isNecromanceWorldVersion(input.rulesetVersion) ? { formLearning: null } : {}), ...(input.rulesetVersion === 'NB-ACQUISITION-1.0.0' ? {} : { training: initialTraining(input.rulesetVersion) }), hero: { level: 1, xp: 0 }, necromancy: { level: 1, xp: 0 }, core: 'DOMINION', highestSafeDepth: 0, rewards: {} },
    expedition: { id: null, serial: 0, location: 'SAFE', depth: 1, registeredSafeDepths: [0], encounterSerial: 0 }, combat: null,
    events: { nextSeq: 1, outbox: [] }, receipts: { initial: structuredClone(input), commands: [], byProducer: {} } };
  if (input.rulesetVersion === NECROMANCE_REGIONAL_VERSION) { save.schemaVersion = '1.5.0'; save.regional = null; }
  if (hasOpeningRuntime(save)) initializeOpening(save);
  if (hasNarrativeRuntime(save)) initializeNecromanceStory(save);
  if (hasNecromanceWorld(save)) initializeNecromanceWorld(save);
  if (isNecromanceCampaignVersion(input.rulesetVersion)) initializeNecromanceCampaign(save);
  if (jobTrial || demonFormTrial || (!input.purpose && necromanceJobEdition(input.rulesetVersion))) save.progression.jobs = initialJobProgression();
  if (jobPilot || jobTrial || demonFormTrial) {
    if (jobPilot) save.progression.jobPilot = initialJobPilot();
    // Fixed comparison level. The legacy input to formulas shares the same value.
    save.progression.hero = { level: 8, xp: 0 };
    save.progression.necromancy = { ...save.progression.hero };
    if (jobTrial || demonFormTrial) save.progression.training!.loadout = { skills: ['NRA_BIND', 'NRA_HERO_GUARD'] };
    save.progression.formLearning = { sourceResultId: stableId('job_pilot_form', save.worldId), scope: 'AUDIT_NOT_STORY_PROGRESS' };
    if (demonFormTrial) {
      const fourthJobsTrial = hasNecromanceFourthJobs(input.rulesetVersion);
      const allJobsTrial = hasNecromanceDemonFormAllJobs(input.rulesetVersion);
      save.progression.jobs = fourthJobsTrial
        ? {
            current: 'BREAKER_KNIGHT',
            gate: 4,
            points: {
              BREAKER_KNIGHT: 68, SOUL_MARSHAL: 68, WEDGE: 68, HEALER: 68,
              RIFT_KNIGHT: 80, GHOST_GENERAL: 80, TIME_WARDEN: 80, SANCTUARY: 80, OATH_HERO: 80, SOUL_MASTER: 80,
            },
            firstGroups: [],
            recentReplay: {},
          }
        : allJobsTrial
        ? {
            current: 'BREAKER_KNIGHT',
            gate: 3,
            points: { BREAKER_KNIGHT: 68, SOUL_MARSHAL: 68, WEDGE: 68, HEALER: 68 },
            firstGroups: [],
            recentReplay: {},
          }
        : { current: 'BREAKER_KNIGHT', gate: 2, points: {}, firstGroups: [], recentReplay: {} };
      const trialUndeadId = stableId('individual', save.worldId, 'DEMON_FORM_TRIAL_ALLY');
      const trialCoreId = stableId('core', save.worldId, 'DEMON_FORM_TRIAL_ALLY');
      save.actors.undeadById[trialUndeadId] = {
        individualId: trialUndeadId,
        coreId: trialCoreId,
        name: SyllableNameGenerator.generateCharacterName(new SeededPRNG(parseInt(sha256(trialUndeadId).slice(0, 8), 16))),
        origin: {
          kind: 'ECOLOGICAL_MONSTER',
          speciesId: 'NRS_WOLF',
          encounterId: stableId('trial_encounter', save.worldId),
          bodyId: stableId('trial_body', save.worldId),
          opportunityId: stableId('trial_opportunity', save.worldId),
          victoryResultId: stableId('trial_victory', save.worldId),
        },
        growth: { level: 8, xp: 0 },
        policy: 'ASSAULT',
        favorite: false,
        dispersedExpeditionId: null,
      };
      save.ownership.ownedIds.push(trialUndeadId);
      save.ownership.deployedIds.push(trialUndeadId);
      const uStats = Foundation.undeadStats('NRS_WOLF', 8, 8).effective;
      save.inventory.resourcesByOwner[trialUndeadId] = { hp: uStats.maxHp, sp: uStats.maxSp };
      if (allJobsTrial) {
        const trialUndeadId2 = stableId('individual', save.worldId, 'DEMON_FORM_TRIAL_ALLY_2');
        const trialCoreId2 = stableId('core', save.worldId, 'DEMON_FORM_TRIAL_ALLY_2');
        save.actors.undeadById[trialUndeadId2] = {
          individualId: trialUndeadId2,
          coreId: trialCoreId2,
          name: SyllableNameGenerator.generateCharacterName(new SeededPRNG(parseInt(sha256(trialUndeadId2).slice(0, 8), 16))),
          origin: {
            kind: 'ECOLOGICAL_MONSTER',
            speciesId: 'NRS_SKELETON',
            encounterId: stableId('trial_encounter_2', save.worldId),
            bodyId: stableId('trial_body_2', save.worldId),
            opportunityId: stableId('trial_opportunity_2', save.worldId),
            victoryResultId: stableId('trial_victory_2', save.worldId),
          },
          growth: { level: 8, xp: 0 },
          policy: 'ASSAULT',
          favorite: false,
          dispersedExpeditionId: null,
        };
        save.ownership.ownedIds.push(trialUndeadId2);
        const uStats2 = Foundation.undeadStats('NRS_SKELETON', 8, 8).effective;
        save.inventory.resourcesByOwner[trialUndeadId2] = { hp: uStats2.maxHp, sp: uStats2.maxSp };
      }
      if (fourthJobsTrial) {
        const trialUndeadId3 = stableId('individual', save.worldId, 'DEMON_FORM_TRIAL_ALLY_3');
        const trialCoreId3 = stableId('core', save.worldId, 'DEMON_FORM_TRIAL_ALLY_3');
        save.actors.undeadById[trialUndeadId3] = {
          individualId: trialUndeadId3,
          coreId: trialCoreId3,
          name: SyllableNameGenerator.generateCharacterName(new SeededPRNG(parseInt(sha256(trialUndeadId3).slice(0, 8), 16))),
          origin: {
            kind: 'ECOLOGICAL_MONSTER',
            speciesId: 'NRS_ARMOR',
            encounterId: stableId('trial_encounter_3', save.worldId),
            bodyId: stableId('trial_body_3', save.worldId),
            opportunityId: stableId('trial_opportunity_3', save.worldId),
            victoryResultId: stableId('trial_victory_3', save.worldId),
          },
          growth: { level: 8, xp: 0 },
          policy: 'ASSAULT',
          favorite: false,
          dispersedExpeditionId: null,
        };
        save.ownership.ownedIds.push(trialUndeadId3);
        const uStats3 = Foundation.undeadStats('NRS_ARMOR', 8, 8).effective;
        save.inventory.resourcesByOwner[trialUndeadId3] = { hp: uStats3.maxHp, sp: uStats3.maxSp };
      }
    }
  }
  if (hasEquipmentStats(save, candidate)) initializeNecromanceEquipment(save, candidate);
  initializeCheckpointSchema(save);
  return save;
}
export function actorStats18(s: NecromanceSave, id: string, candidate = openingBalanceCandidateFor(s)): NecromanceStats18 {
  if (!hasEquipmentStats(s, candidate) || !s.inventory.equipment) fail('EQUIPMENT_SYSTEM_REQUIRED');
  const comparison = candidate?.diff.growth;
  const eq = s.inventory.equipment;
  const equippedItems = NECROMANCE_EQUIPMENT_SLOTS.map(slot => eq.items.find(i => i.id === eq.equipped[slot])!);
  const hero18 = NecromanceEquipmentRules.heroStats18(
    { hero: s.progression.hero, necromancy: s.progression.necromancy },
    equippedItems,
    s.progression.linkAllocation,
    comparison,
    s.rules.rulesetVersion,
  );
  if (id === s.identity.protagonistId) {
    if (s.progression.jobPilot) return jobPilotStats(hero18, s.progression.jobPilot);
    if (s.progression.jobs) {
      const base = NecromanceEquipmentRules.heroStats18(
        { hero: s.progression.hero, necromancy: s.progression.necromancy },
        [], s.progression.linkAllocation, comparison, s.rules.rulesetVersion,
      );
      return applyJobStats(hero18, base, s.progression.jobs);
    }
    return hero18;
  }
  const u = s.actors.undeadById[id];
  if (u) return NecromanceEquipmentRules.undeadStats18(u.origin.speciesId, u.growth.level, s.progression.necromancy.level, hero18, comparison).stats18;
  const p = s.combat?.participants.find(p => p.id === id);
  if (p?.stats18) return p.stats18;
  return fail('UNKNOWN_ACTOR');
}
export function actorStats(s: NecromanceSave, id: string, candidate = openingBalanceCandidateFor(s)) {
  if (hasEquipmentStats(s, candidate) && s.inventory.equipment && (id === s.identity.protagonistId || s.actors.undeadById[id])) {
    const s18 = actorStats18(s, id, candidate);
    return { maxHp: s18.maxHp, maxSp: s18.maxSp, atk: Math.max(s18.patk, s18.matk), def: s18.pdef, agi: s18.agi, dex: s18.dex };
  }
  const rules = openingBalanceAbilityRules('', candidate);
  if (id === s.identity.protagonistId) return rules.heroStats(s.progression.hero.level, s.inventory.weapon.depth);
  const u = s.actors.undeadById[id];
  if (u) return rules.undeadStats(u.origin.speciesId, u.growth.level, s.progression.necromancy.level).effective;
  const p = s.combat?.participants.find(p => p.id === id); if (p) return p.stats;
  return fail('UNKNOWN_ACTOR');
}
const canFight = (s: NecromanceSave, p: Participant) => s.inventory.resourcesByOwner[p.id].hp > 0;
function validateCommand(c: Command) {
  strictJson(c); exact(c, ['producerId', 'actionSeq', 'commandId', 'expectedRevision', 'operation']);
  identifier(c.producerId); identifier(c.commandId); integer(c.actionSeq, 1); integer(c.expectedRevision);
  const shapes: Record<Operation['kind'], string[]> = {
    JOB_PILOT_CHANGE: ['jobId'], JOB_PILOT_DUEL: [], JOB_CHANGE: ['jobId'], JOB_TRIAL_BATTLE: ['encounter'], JOB_TRIAL_RETURN: [],
    EQUIP_ITEM: ['itemId'], UPGRADE_ITEM: ['itemId'], DISMANTLE_ITEM: ['itemId'], BUY_ITEM: ['slot', 'archetype'], ALLOCATE_LINK_POINTS: ['hpPoints', 'atkPoints', 'defPoints'],
    CAMPAIGN_ENTER: [], CAMPAIGN_RETURN: [], CAMPAIGN_SURVEY: [], CAMPAIGN_DESCEND: [], CAMPAIGN_HUNT: [], CAMPAIGN_CONTACT: [], CAMPAIGN_CONFRONT: [], CAMPAIGN_REFIT: [],
    REGIONAL_CONFIGURE: ['depth', 'profile'], REGIONAL_PROVISION: [], REGIONAL_MOVE: ['destination'], REGIONAL_WORK: [], REGIONAL_RETURN: [],
    WORLD_WAIT: ['ticks'], WORLD_SET_PAUSE: ['paused'], WORLD_CLAIM_SALVAGE: [], WORLD_OBSERVE_SUPPLY: [],
    WORLD_CONTACT_SUPPLY: [], WORLD_BUY_MEDICINE: [], WORLD_USE_MEDICINE: [],
    WORLD_OBSERVE_FACTIONS: [], WORLD_UNDERTAKE_TRIAL: [],
    STORY_OPEN: ['entryId', 'pageIndex'], STORY_NEXT: [], STORY_CLOSE: [], STORY_SKIP: ['entryId'], STORY_SET_MODE: ['mode'],
    OPENING_BEGIN: [], OPENING_DISMISS_PROLOGUE: [], OPENING_MOVE: ['destinationId'], OPENING_ENTER_AREA: ['areaId'], OPENING_BOARD_STEP: ['tileId'], OPENING_ACCEPT_REQUEST: ['requestId'], OPENING_ENCOUNTER: ['definitionId'], OPENING_INVESTIGATE: ['investigationId'], OPENING_ACKNOWLEDGE: ['resultId'],
    PREPARE_FIRST_UNDEAD: ['individualId'], SET_OPENING_TACTIC_PRESET: ['individualId', 'preset'],
    SET_UNDEAD_TACTICS: ['individualId', 'rows'], SET_TACTIC_BIAS: ['bias'],
    CHECKPOINT: [], PREPARE: ['deployedIds', 'core'], UPGRADE_EXECUTION: ['rulesetVersion'], DEPART: [], ENCOUNTER: ['speciesId', 'rank'], ACT: ['abilityId', 'targetId'], ADVANCE: [],
    ACQUIRE: ['opportunityId', 'choice'], RETURN: [], RECONSTRUCT: ['individualId'], RECOVER: [], CATCH_UP: ['individualId'], AWAKEN: ['individualId', 'payment'],
    AUDIT_BATTLE_PROFILE: ['profileId'], ACT_FORM: ['abilityId', 'targetId', 'mode', 'strikeBinding', 'directive', 'policyChanges'], FORM_ACTIVATE: ['windowId'], FORM_PASS: ['windowId'], AUDIT_FORM_LEARNING: ['scenarioId'], RETREAT: [],
    TACTICAL_ENCOUNTER: ['speciesId', 'rank', 'objective', 'hazard', 'enemyInitiative'], ACT_TACTICAL: ['abilityId', 'targetId', 'directive', 'policyChanges'], TRAIN: ['lessonId'], PREPARE_TACTICS: ['loadout', 'policies'],
    FAVORITE: ['individualId', 'value'], RELEASE: ['individualId', 'confirmedId'],
  };
  if (!c.operation || !Object.hasOwn(shapes, c.operation.kind)) fail('UNKNOWN_OPERATION');
  const expectedKeys =
    c.operation.kind === 'OPENING_ENTER_AREA' && Object.hasOwn(c.operation, 'boardVersion')
      ? ['kind', 'areaId', 'boardVersion']
      : c.operation.kind === 'OPENING_MOVE' && Object.hasOwn(c.operation, 'boardVersion')
        ? ['kind', 'destinationId', 'boardVersion']
        : ['kind', ...shapes[c.operation.kind]];
  exact(c.operation, expectedKeys);
  if (
    (c.operation.kind === 'OPENING_ENTER_AREA' || c.operation.kind === 'OPENING_MOVE') &&
    c.operation.boardVersion !== undefined &&
    typeof c.operation.boardVersion !== 'string'
  ) {
    fail('INVALID_SHAPE');
  }
  for (const [k, v] of Object.entries(c.operation)) if (k.endsWith('Id')) identifier(v);
}
// Only the tip owns the index. Reusing an older branch rebuilds it from that
// branch's append-only log. No index becomes part of the serialized state.
const commandIds = new WeakMap<Command[], Set<string>>();

// BASE_RECOVERED.after can still point at an owner's live HP/SP. Preserve
// those aliases across structuredClone until recovery replaces the resource.
type Outbox = NecromanceSave['events']['outbox'];
const recoveryIndices = new WeakMap<Outbox, number[]>();

function copyForCommand(state: NecromanceSave, producerId: string): NecromanceSave {
  // Keep the before-state intact for recovery, world settlement and result diffs.
  // Published history entries are immutable. Only this producer receives a write.
  const { events, receipts, ...body } = state;
  const byProducer = { ...receipts.byProducer };
  const prior = byProducer[producerId];
  if (prior) byProducer[producerId] = { ...prior, entries: { ...prior.entries } };
  const outbox = events.outbox.slice();
  const indices = recoveryIndices.get(events.outbox) ??
    outbox.flatMap((event, i) => event.kind === 'BASE_RECOVERED' ? [i] : []);
  const live = indices.filter(i => {
    const restored = outbox[i].payload.restored as { ownerId: string; after: unknown }[];
    return restored.some(r => r.after === state.inventory.resourcesByOwner[r.ownerId]);
  });
  const copy = structuredClone({ body, recoveries: live.map(i => outbox[i]) });
  live.forEach((i, j) => { outbox[i] = copy.recoveries[j]; });
  recoveryIndices.set(outbox, live);
  return {
    ...copy.body,
    events: { ...events, outbox },
    receipts: { ...receipts, initial: structuredClone(receipts.initial), commands: receipts.commands.slice(), byProducer },
  };
}

export function applyNecromanceCommand(state: NecromanceSave, command: Command, candidate?: OpeningBalanceCandidate): { save: NecromanceSave; result: CommandResult } {
  validateCommand(command);
  const prior = state.receipts.byProducer[command.producerId];
  const inputDigest = digest(command), existing = prior?.entries[String(command.actionSeq)];
  if (existing) {
    if (existing.digest !== inputDigest || existing.commandId !== command.commandId) fail('ID_CONFLICT');
    return { save: state, result: structuredClone(existing.result) };
  }
  if (command.actionSeq <= (prior?.highWater ?? 0)) fail('RESULT_EVICTED');
  if (command.actionSeq !== (prior?.highWater ?? 0) + 1) fail('SEQUENCE_GAP');
  const history = state.receipts.commands;
  const ids = commandIds.get(history) ?? new Set(history.map(c => c.commandId));
  if (ids.has(command.commandId)) fail('ID_CONFLICT');
  if (command.expectedRevision !== state.revision) fail('REVISION_CONFLICT');
  const s = copyForCommand(state, command.producerId), firstEvent = state.events.outbox.length;
  if (command.operation.kind === 'CHECKPOINT') {
    if (candidate || !canCheckpoint(state)) fail('CHECKPOINT_UNAVAILABLE');
    const result = { commandId: command.commandId, revision: ++s.revision, eventIds: [] };
    foldCheckpoint(state, s, command);
    return { save: s, result };
  }
  if (candidate) withOpeningBalanceCommand(s, candidate, () => resolveOperation(s, command));
  else resolveOperation(s, command);
  if (hasOpeningRuntime(s)) observeOpeningOperation(s, command);
  if (s.campaign) observeCampaignOperation(s, command);
  if (s.regional) observeRegionalOperation(s, command);
  if (hasNecromanceCycleRewards(s.rules.rulesetVersion) && atBase(s) && !atBase(state)) {
    const restored = recoverParty(s);
    if (restored.length || s.openingProgress) emitNecromanceEvent(s, command, 'BASE_RECOVERED', { restored });
  }
  if (isNecromanceOpeningFlowVersion(s.rules.rulesetVersion) && atBase(s) && s.story?.results.NBO_RETURN) {
    connectCampaign(s, regionEditionForVersion(s.rules.rulesetVersion)?.edition.versions.campaign ?? (s.rules.rulesetVersion === NECROMANCE_OPENING_BOSS_BREAK_VERSION
      ? NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION
      ? NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_RTR_QUESTS_VERSION
      ? NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION
      ? NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION
      ? NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION
      ? NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION
      ? NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION
      ? NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION
      ? NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION
      ? NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_REGION_G_VERSION
      ? NECROMANCE_CAMPAIGN_REGION_G_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_REGION_EF_VERSION
      ? NECROMANCE_CAMPAIGN_REGION_EF_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_GUARDIAN_GATE_VERSION
      ? NECROMANCE_CAMPAIGN_GUARDIAN_GATE_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_BALANCED_VERSION
      ? NECROMANCE_CAMPAIGN_BALANCED_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_GROWTH_VERSION
      ? NECROMANCE_CAMPAIGN_GROWTH_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION
      ? NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION
      : s.rules.rulesetVersion === NECROMANCE_OPENING_BELL_TOWER_VERSION
        ? NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION
        : s.rules.rulesetVersion === NECROMANCE_OPENING_GUARDHOUSE_VERSION
          ? NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION
          : campaignCycleVersionFor(s.rules.rulesetVersion)));
  }
  initializeCheckpointSchema(s);
  const jobEdition = !s.receipts.initial.purpose && necromanceJobEdition(s.rules.rulesetVersion);
  if (jobEdition && atBase(s) && s.expedition.location === 'SAFE') {
    const jobs = s.progression.jobs ??= initialJobProgression();
    const cleared = (depth: number) => jobEdition.doors.some(door => door.depth === depth &&
      hasReturnedAfterClearingDefinitionArea(s, door.areaId) &&
      Object.values(s.story?.encounters ?? {}).some(e => e.definitionId === door.encounterId && e.outcome === 'VICTORY'));
    if (jobs.gate < 2 && cleared(jobEdition.tier2AfterDepth)) {
      openJobGate(s, command, 2);
      s.progression.formLearning = { sourceResultId: stableId('job_gate_form', s.worldId), scope: 'JOB_TIER_UNLOCKED' };
    }
    if (jobs.gate === 2 && cleared(jobEdition.tier3AfterDepth)) openJobGate(s, command, 3);
    if (jobEdition.tier4AfterDepth !== undefined && jobs.gate === 3 && cleared(jobEdition.tier4AfterDepth)) {
      openJobGate(s, command, 4);
    }
  }
  settleAwakening(s,command,atBase(s) && !atBase(state));
  if (hasNarrativeRuntime(s)) captureNecromanceStory(s, command.commandId, s.revision + 1);
  if (hasNecromanceWorld(s)) settleNecromanceWorld(state, s, command);
  s.revision++;
  const result = { commandId: command.commandId, revision: s.revision, eventIds: s.events.outbox.slice(firstEvent).map(e => e.eventId) };
  if (s.openingUpgradeVersions && command.operation.kind === 'UPGRADE_EXECUTION' &&
      !s.openingUpgradeVersions.includes(command.operation.rulesetVersion)) {
    s.openingUpgradeVersions.push(command.operation.rulesetVersion);
  }
  s.receipts.commands.push(structuredClone(command));
  const producer = s.receipts.byProducer[command.producerId] ??= { highWater: 0, entries: {} };
  producer.highWater = command.actionSeq; producer.entries[String(command.actionSeq)] = { digest: inputDigest, commandId: command.commandId, result };
  commandIds.delete(history);
  ids.add(command.commandId);
  commandIds.set(s.receipts.commands, ids);
  return { save: s, result: structuredClone(result) };
}
export function emitNecromanceEvent(s: NecromanceSave, c: Command, kind: string, payload: Record<string, unknown>) {
  if (kind === 'BASE_RECOVERED') recoveryIndices.get(s.events.outbox)?.push(s.events.outbox.length);
  const seq = s.events.nextSeq++;
  s.events.outbox.push({ eventId: stableId('event', s.worldId, seq), seq, causeCommandId: c.commandId, kind, payload, encounterCount: s.combat?.count ?? null });
  advanceOpeningProgress(s, s.events.outbox.at(-1)!);
}
function safe(s: NecromanceSave) { if (s.expedition.location !== 'SAFE' || s.combat && s.combat.phase !== 'SETTLED') fail('SAFE_POINT_REQUIRED'); }
const atBase = (s: NecromanceSave) => s.expedition.siteId === 'B0' && !s.campaign?.active;
export const atOpeningRefuge = (s: NecromanceSave) => hasNecromanceOpeningPreparation(s.rules.rulesetVersion) &&
  s.expedition.siteId === openingPreparation.refugeSiteId && s.expedition.location === 'SAFE' && !s.campaign?.active;

export function firstBindingGuaranteed(s: NecromanceSave) {
  return hasNecromanceOpeningPreparation(s.rules.rulesetVersion) && s.ownership.ownedIds.length === 0 &&
    s.actors.releasedIds.length === 0 && !s.ownership.opportunities.some(o => o.choice === 'ACQUIRE');
}

export function openingRefugeRecruit(s: NecromanceSave) {
  if (!atOpeningRefuge(s) || s.ownership.deployedIds.length) return undefined;
  const id = s.ownership.ownedIds[0];
  return id && s.actors.undeadById[id].dispersedExpeditionId === null ? id : undefined;
}

function recoverParty(s: NecromanceSave) {
  const restored = [];
  for (const ownerId of [s.identity.protagonistId, ...s.ownership.ownedIds.filter(id => s.actors.undeadById[id].dispersedExpeditionId === null)]) {
    const { maxHp, maxSp } = actorStats(s, ownerId);
    const before = s.inventory.resourcesByOwner[ownerId], after = { hp: maxHp, sp: maxSp };
    if (before.hp !== after.hp || before.sp !== after.sp) restored.push(s.openingProgress ? { ownerId, before: { ...before }, after: { ...after } } : { ownerId, before, after });
    s.inventory.resourcesByOwner[ownerId] = after;
  }
  return restored;
}
function noPending(s: NecromanceSave) { if (s.ownership.opportunities.some(o => o.choice === null)) fail('ACQUISITION_CHOICE_REQUIRED'); }
function depart(s: NecromanceSave) {
  safe(s); noPending(s);
  if (s.inventory.resourcesByOwner[s.identity.protagonistId].hp <= 0) fail('RECOVERY_REQUIRED');
  if (s.ownership.deployedIds.some(id => s.actors.undeadById[id].dispersedExpeditionId !== null)) fail('RECONSTRUCTION_REQUIRED');
  s.expedition.serial++;
  s.expedition.id = stableId('expedition', s.worldId, s.expedition.serial);
  s.expedition.location = 'FIELD';
  s.combat = null;
}
function connectCampaign(s: NecromanceSave, version: string) {
  s.rules = Rules.binding(version);
  initializeNecromanceCampaign(s);
  if (hasEquipmentSystem(s)) initializeNecromanceEquipment(s);
  if (hasNecromanceWorldFactions(version)) initializeNecromanceWorldFactions(s);
}
export function clearedUndeadGate(s: NecromanceSave) {
  const rules = undeadGrowthRules(s.rules.rulesetVersion);
  if (!rules || s.receipts.initial.purpose) return false;
  const door = necromanceJobEdition(s.rules.rulesetVersion)?.doors.find(d => d.encounterId === rules.unlock);
  return Boolean(door && hasReturnedAfterClearingDefinitionArea(s, door.areaId) &&
    Object.values(s.story?.encounters ?? {}).some(e => e.definitionId === door.encounterId && e.outcome === 'VICTORY'));
}

export function undeadCatchUpLevel(s: NecromanceSave) {
  const current = Rules.catchUpLevel(s.progression.highestSafeDepth);
  const rules = undeadGrowthRules(s.rules.rulesetVersion);
  return rules && clearedUndeadGate(s)
    ? Math.max(1, current, Math.min(s.progression.hero.level - rules.gap, necromanceEffectiveLevelCap(s)))
    : current;
}

function openJobGate(s: NecromanceSave, c: Command, tier: 2 | 3 | 4) {
  const jobs = s.progression.jobs!;
  if (tier <= jobs.gate) return;
  jobs.gate = tier;
  emitNecromanceEvent(s, c, 'JOB_TIER_UNLOCKED', { tier });
}
function projectJobVictory(s: NecromanceSave, c: Command) {
  const jobs = s.progression.jobs, battle = s.combat!;
  if (!jobs || battle.outcome !== 'VICTORY') return;
  let encounter, band;
  if (battle.jobTrialEncounter && s.receipts.initial.purpose === 'JOB_PROGRESSION_TRIAL') {
    if (battle.jobTrialEncounter === 'GATE') return;
    encounter = jobTrialEncounters[battle.jobTrialEncounter];
    band = 1;
  } else {
    const edition = necromanceJobEdition(s.rules.rulesetVersion);
    const definition = s.story?.encounters[battle.encounterId]?.definitionId;
    if (!edition || !definition || !Object.hasOwn(edition.encounters, definition)) return;
    encounter = edition.encounters[definition];
    band = edition.tier2AfterDepth + 1;
    for (const door of edition.doors) {
      if (door.depth >= band && hasReturnedAfterClearingDefinitionArea(s, door.areaId) &&
          Object.values(s.story?.encounters ?? {}).some(e => e.definitionId === door.encounterId && e.outcome === 'VICTORY')) {
        band = door.depth + 1;
      }
    }
  }
  const reward = grantJobVictory(jobs, encounter, band);
  if (reward) emitNecromanceEvent(s, c, 'JOB_MASTERY_EARNED', { ...reward, encounterId: battle.encounterId });
}
function resolveOperation(s: NecromanceSave, c: Command) {
  const op = c.operation, hero = s.identity.protagonistId;
  const jobTrial = s.receipts.initial.purpose === 'JOB_PROGRESSION_TRIAL';
  const demonFormTrial = s.receipts.initial.purpose === 'DEMON_FORM_TRIAL';
  if (op.kind === 'AWAKEN') {
    safe(s); noPending(s); identifier(op.individualId);
    return awaken(s,c,op.individualId,op.payment);
  }
  if (op.kind === 'JOB_CHANGE') {
    const jobs = s.progression.jobs;
    if (!jobs || (!jobTrial && !demonFormTrial && !necromanceJobEdition(s.rules.rulesetVersion))) fail('CAPABILITY_UNAVAILABLE');
    safe(s);
    if (!atBase(s) || ((jobTrial || demonFormTrial) && s.combat)) fail('JOB_CHANGE_REQUIRES_BASE');
    noPending(s);
    member(op.jobId, necromanceJobIds);
    if (!canChangeNecromanceJob(jobs, op.jobId)) fail('JOB_LOCKED');
    const before = jobs.current;
    jobs.current = op.jobId;
    const stats = actorStats(s, hero);
    const resource = s.inventory.resourcesByOwner[hero];
    resource.hp = Math.min(resource.hp, stats.maxHp);
    resource.sp = Math.min(resource.sp, stats.maxSp);
    emitNecromanceEvent(s, c, 'JOB_CHANGED', { before, after: jobs.current });
    return;
  }
  if (jobTrial || demonFormTrial) {
    switch (op.kind) {
      case 'JOB_TRIAL_BATTLE': {
        safe(s);
        if (s.combat) fail('JOB_TRIAL_RETURN_REQUIRED');
        member(op.encounter, ['GATE', 'A', 'B', 'C']);
        if ((op.encounter === 'GATE') !== (s.progression.jobs!.gate === 1)) fail('JOB_TRIAL_ROUTE_LOCKED');
        if (demonFormTrial) {
          for (const id of s.ownership.ownedIds) s.actors.undeadById[id].dispersedExpeditionId = null;
        }
        recoverParty(s);
        s.identity.prngStates.combat = s.identity.seed;
        const boss = jobTrialEncounters[op.encounter].kind === 'BOSS';
        const tuning = openingEncounterCombatRules(s, 'NBO_ENCOUNTER_GUARDIAN');
        depart(s);
        beginNecromanceEncounter(s, c, {
          kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: boss ? 'ELITE' : 'NORMAL',
          objective: 'DEFEAT', hazard: 'NONE', enemyInitiative: false,
        }, boss ? tuning : { ...tuning, hpBps: 4500, attackBps: 7000, finalHpBps: 5000, finalAttackBps: 7500 },
        undefined, undefined, op.encounter);
        return;
      }
      case 'JOB_TRIAL_RETURN': {
        if (s.combat?.phase !== 'SETTLED') fail('JOB_TRIAL_RETURN_UNAVAILABLE');
        const milestoneCleared = jobTrial && s.combat.jobTrialEncounter === 'GATE' && s.combat.outcome === 'VICTORY';
        s.expedition.location = 'SAFE';
        s.expedition.id = null;
        s.combat = null;
        if (demonFormTrial) {
          for (const id of s.ownership.ownedIds) s.actors.undeadById[id].dispersedExpeditionId = null;
        }
        recoverParty(s);
        if (milestoneCleared) openJobGate(s, c, 2);
        return;
      }
      case 'ACT_FORM': case 'FORM_ACTIVATE': case 'FORM_PASS': case 'ADVANCE': break;
      case 'PREPARE': case 'RETREAT': case 'SET_TACTIC_BIAS': case 'WORLD_SET_PAUSE':
        if (!demonFormTrial) fail('JOB_TRIAL_ONLY');
        break;
      default: fail('JOB_TRIAL_ONLY');
    }
  } else if (op.kind === 'JOB_TRIAL_BATTLE' || op.kind === 'JOB_TRIAL_RETURN') fail('CAPABILITY_UNAVAILABLE');
  if (s.receipts.initial.purpose === 'JOB_PILOT') {
    const pilot = s.progression.jobPilot!;
    switch (op.kind) {
      case 'JOB_PILOT_CHANGE': {
        safe(s);
        member(op.jobId, jobPilotIds);
        if (!canChangePilotJob(pilot, op.jobId)) fail('JOB_PILOT_LOCKED');
        const before = pilot.current;
        pilot.current = op.jobId;
        const stats = actorStats(s, hero);
        const resource = s.inventory.resourcesByOwner[hero];
        resource.hp = Math.min(resource.hp, stats.maxHp);
        resource.sp = Math.min(resource.sp, stats.maxSp);
        emitNecromanceEvent(s, c, 'JOB_PILOT_CHANGED', { before, after: pilot.current });
        return;
      }
      case 'JOB_PILOT_DUEL': {
        safe(s);
        // Reset only the dedicated fixture, so matches use the same combat rolls and starting HP/SP.
        recoverParty(s);
        s.identity.prngStates.combat = s.identity.seed;
        const guardian = 'NBO_ENCOUNTER_GUARDIAN';
        const tuning = openingEncounterCombatRules(s, guardian);
        depart(s);
        beginNecromanceEncounter(s, c, {
          kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE',
          objective: 'DEFEAT', hazard: 'NONE', enemyInitiative: false,
        }, tuning, 0);
        return;
      }
      case 'ACT_FORM': case 'ADVANCE': break;
      default: fail('JOB_PILOT_ONLY');
    }
  } else if (op.kind === 'JOB_PILOT_CHANGE' || op.kind === 'JOB_PILOT_DUEL') fail('CAPABILITY_UNAVAILABLE');
  if (resolveCampaignOperation(s, c, beginNecromanceEncounter)) return;
  if (resolveRegionalOperation(s, c, beginNecromanceEncounter, depart)) return;
  if (resolveNecromanceWorldOperation(s, c) || resolveNecromanceStoryOperation(s, c)) return;
  if (hasOpeningRuntime(s) && resolveOpeningOperation(s, c, beginNecromanceEncounter)) return;
  if (op.kind.startsWith('OPENING_')) fail('CAPABILITY_UNAVAILABLE');
  switch (op.kind) {
    case 'PREPARE': {
      safe(s); noPending(s);
      if (!Array.isArray(op.deployedIds) || op.deployedIds.length > necromanceDeploymentLimit(s) || new Set(op.deployedIds).size !== op.deployedIds.length) fail('INVALID_FORMATION');
      for (const id of op.deployedIds) { identifier(id); if (!s.ownership.ownedIds.includes(id)) fail('NOT_OWNED'); if (s.actors.undeadById[id].dispersedExpeditionId !== null) fail('RECONSTRUCTION_REQUIRED'); }
      member(op.core, ['DOMINION', 'BINDING', 'WARD']); s.ownership.deployedIds = [...op.deployedIds]; s.progression.core = op.core;
      emitNecromanceEvent(s, c, 'PARTY_PREPARED', { deployedIds: [...op.deployedIds], core: op.core }); break;
    }
    case 'DEPART': depart(s); break;
    case 'UPGRADE_EXECUTION': {
      const from = s.rules.rulesetVersion;
      const targetEdition = regionEditionForVersion(op.rulesetVersion);
      if (targetEdition || regionEditionForVersion(from)) {
        if (!targetEdition || (targetEdition.parent !== from && !canUpgradeNecromanceCampaign(from, op.rulesetVersion))) {
          fail('UNSUPPORTED_UPGRADE');
        }
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        if (hasEquipmentSystem(s) && !s.inventory.equipment) initializeNecromanceEquipment(s);
        break;
      }
      if (hasNecromanceBossBreak(from) !== hasNecromanceBossBreak(op.rulesetVersion)) {
        const entering = op.rulesetVersion === NECROMANCE_OPENING_BOSS_BREAK_VERSION && from === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION ||
          hasNecromanceBossBreak(op.rulesetVersion) && canUpgradeNecromanceCampaign(from, op.rulesetVersion);
        if (!entering) fail('UNSUPPORTED_UPGRADE');
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        break;
      }
      if (hasNecromanceRtrQuestsFull(from) !== hasNecromanceRtrQuestsFull(op.rulesetVersion)) {
        const entering = op.rulesetVersion === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION && from === NECROMANCE_OPENING_RTR_QUESTS_VERSION ||
          hasNecromanceRtrQuestsFull(op.rulesetVersion) && canUpgradeNecromanceCampaign(from, op.rulesetVersion);
        if (!entering) fail('UNSUPPORTED_UPGRADE');
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        break;
      }
      if (hasNecromanceRtrQuests(from) !== hasNecromanceRtrQuests(op.rulesetVersion)) {
        const entering = op.rulesetVersion === NECROMANCE_OPENING_RTR_QUESTS_VERSION && from === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION ||
          hasNecromanceRtrQuests(op.rulesetVersion) && canUpgradeNecromanceCampaign(from, op.rulesetVersion);
        if (!entering) fail('UNSUPPORTED_UPGRADE');
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        break;
      }
      if (hasNecromanceRustedTriumphalRoadAreas0204(from) !== hasNecromanceRustedTriumphalRoadAreas0204(op.rulesetVersion)) {
        const entering = op.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION && from === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION ||
          hasNecromanceRustedTriumphalRoadAreas0204(op.rulesetVersion) && canUpgradeNecromanceCampaign(from, op.rulesetVersion);
        if (!entering) fail('UNSUPPORTED_UPGRADE');
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        break;
      }
      if (hasNecromanceRustedTriumphalRoadArea01Tuning(from) !== hasNecromanceRustedTriumphalRoadArea01Tuning(op.rulesetVersion)) {
        const entering = op.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION && from === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION ||
          hasNecromanceRustedTriumphalRoadArea01Tuning(op.rulesetVersion) && canUpgradeNecromanceCampaign(from, op.rulesetVersion);
        if (!entering) fail('UNSUPPORTED_UPGRADE');
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        break;
      }
      if (hasNecromanceRustedTriumphalRoadStage1(from) !== hasNecromanceRustedTriumphalRoadStage1(op.rulesetVersion)) {
        const entering = op.rulesetVersion === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION && from === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION ||
          hasNecromanceRustedTriumphalRoadStage1(op.rulesetVersion) && canUpgradeNecromanceCampaign(from, op.rulesetVersion);
        if (!entering) fail('UNSUPPORTED_UPGRADE');
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        break;
      }
      if (hasNecromanceBattleRedesignStage2(from) !== hasNecromanceBattleRedesignStage2(op.rulesetVersion)) {
        const entering = op.rulesetVersion === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION && from === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION ||
          hasNecromanceBattleRedesignStage2(op.rulesetVersion) && canUpgradeNecromanceCampaign(from, op.rulesetVersion);
        if (!entering) fail('UNSUPPORTED_UPGRADE');
        safe(s); noPending(s);
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        for (const unit of Object.values(s.actors.undeadById)) {
          unit.tactics = necromanceTacticPreset(Foundation.species(unit.origin.speciesId).abilityId);
        }
        if (!s.progression.training) {
          s.progression.training = initialTraining(op.rulesetVersion);
        } else {
          s.progression.training.loadout = migrateLoadoutToStage2(s.progression.training.loadout, s.progression.hero.level, op.rulesetVersion);
        }
        break;
      }
      if (hasNecromanceBattleRedesignStage1(from) !== hasNecromanceBattleRedesignStage1(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      if (hasNecromanceEquipmentStage2(from) !== hasNecromanceEquipmentStage2(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      if (hasNecromanceEquipmentStage1(from) !== hasNecromanceEquipmentStage1(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      if (hasNecromanceRegionG(from) !== hasNecromanceRegionG(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      if (hasNecromanceRegionEf(from) !== hasNecromanceRegionEf(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      if (hasNecromanceGuardianGate(from) !== hasNecromanceGuardianGate(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      if (hasNecromanceOpeningBalance(from) !== hasNecromanceOpeningBalance(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      if (hasNecromanceOpeningGrowth(from) !== hasNecromanceOpeningGrowth(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
      const monsterVarietyUpgrade = op.rulesetVersion === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION &&
        [NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION].includes(from);
      const bellTowerUpgrade = op.rulesetVersion === NECROMANCE_OPENING_BELL_TOWER_VERSION &&
        [NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION].includes(from);
      const guardhouseUpgrade = op.rulesetVersion === NECROMANCE_OPENING_GUARDHOUSE_VERSION &&
        [NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION].includes(from);
      const areaBoardUpgrade = op.rulesetVersion === NECROMANCE_OPENING_AREA_BOARD_VERSION &&
        [NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION].includes(from);
      const sluiceUpgrade = op.rulesetVersion === NECROMANCE_OPENING_SLUICE_VERSION &&
        [NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION].includes(from);
      const discoveryUpgrade = op.rulesetVersion === NECROMANCE_OPENING_DISCOVERY_VERSION &&
        [NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION].includes(from);
      if (monsterVarietyUpgrade || bellTowerUpgrade || guardhouseUpgrade || areaBoardUpgrade || sluiceUpgrade || discoveryUpgrade || from === NECROMANCE_OPENING_RESCUE_VERSION && op.rulesetVersion === NECROMANCE_OPENING_HUNT_VERSION) {
        if (!atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE');
        noPending(s);
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        break;
      }
      if (isNecromanceOpeningFlowVersion(op.rulesetVersion) &&
        (from === NECROMANCE_OPENING_BOARD_VERSION || from === NECROMANCE_OPENING_CYCLE_VERSION)) {
        if (from === NECROMANCE_OPENING_CYCLE_VERSION && !atBase(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
        s.rules = Rules.binding(op.rulesetVersion);
        reconcileOpeningFlow(s, c);
        break;
      }
      if (canUpgradeNecromanceCampaign(from, op.rulesetVersion)) {
        if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE');
        noPending(s);
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        if (!hasNecromanceStoryAwakening(op.rulesetVersion) || !hasNecromanceCommanderStage(from)) preservePassedCommanderRoute(s);
        if (hasEquipmentSystem(s) && (!hasNecromanceStoryAwakening(op.rulesetVersion) || !s.inventory.equipment)) initializeNecromanceEquipment(s);
        if (hasNecromanceWorldFactions(op.rulesetVersion)) initializeNecromanceWorldFactions(s);
        break;
      }
      safe(s); noPending(s);
      if (isNecromanceCampaignVersion(op.rulesetVersion)) {
        if (!isNecromanceSupplyContactVersion(from) || s.expedition.siteId !== 'B0' || !s.story?.results.NBO_RETURN) fail('CAMPAIGN_OPENING_RETURN_REQUIRED');
        if (hasNecromanceCycleRewards(from) && !hasNecromanceCycleRewards(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        connectCampaign(s, op.rulesetVersion);
        break;
      }
      if (isNecromanceWorldVersion(op.rulesetVersion)) {
        if (isNecromanceOpeningFlowVersion(op.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
        const cycleUpgrade = from === NECROMANCE_SUPPLY_CONTACT_VERSION && op.rulesetVersion === NECROMANCE_OPENING_CYCLE_VERSION;
        const boardUpgrade = from === NECROMANCE_OPENING_CYCLE_VERSION && op.rulesetVersion === NECROMANCE_OPENING_BOARD_VERSION;
        if (op.rulesetVersion === NECROMANCE_OPENING_BOARD_VERSION ? !boardUpgrade :
          !(cycleUpgrade || from === NECROMANCE_NARRATIVE_VERSION || from === NECROMANCE_WORLD_VERSION && isNecromanceSupplyContactVersion(op.rulesetVersion))) fail('UNSUPPORTED_UPGRADE');
        if (s.expedition.siteId !== 'B0') fail('WORLD_UPGRADE_REQUIRES_B0');
        if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
        s.rules = Rules.binding(op.rulesetVersion);
        if (!cycleUpgrade && !boardUpgrade) {
          if (s.world) initializeNecromanceSupplyContact(s);
          else initializeNecromanceWorld(s);
        }
        break;
      }
      if (!(from === 'NB-ACQUISITION-1.0.0' && op.rulesetVersion === 'NB-CTB-1.0.0' || from === 'NB-CTB-1.0.0' && op.rulesetVersion === 'NB-FORM-1.0.0' || from === 'NB-FORM-1.0.0' && op.rulesetVersion === 'NB-AUDIT-1.0.0' || from === 'NB-OPENING-1.0.0' && op.rulesetVersion === 'NB-NARRATIVE-1.0.0')) fail('UNSUPPORTED_UPGRADE');
      if (op.rulesetVersion === 'NB-NARRATIVE-1.0.0') upgradeNecromanceStory(s);
      s.rules = Rules.binding(op.rulesetVersion); if (!s.progression.training) s.progression.training = initialTraining(op.rulesetVersion);
      if (op.rulesetVersion === 'NB-FORM-1.0.0') s.progression.formLearning = null; break;
    }
    case 'EQUIP_ITEM': {
      safe(s); noPending(s);
      if (!hasEquipmentSystem(s) || !s.inventory.equipment) fail('CAPABILITY_UNAVAILABLE');
      const eq = s.inventory.equipment, item = eq.items.find(i => i.id === op.itemId);
      if (!item) fail('EQUIPMENT_NOT_FOUND');
      const prevHeroStats = actorStats(s, hero), heroRes = s.inventory.resourcesByOwner[hero];
      const wasFullHp = heroRes.hp >= prevHeroStats.maxHp;
      eq.equipped[item.slot] = item.id;
      if (item.slot === 'WEAPON') s.inventory.weapon = { id: item.id, depth: item.depth };
      const nextHeroStats = actorStats(s, hero);
      heroRes.hp = wasFullHp ? nextHeroStats.maxHp : Math.min(heroRes.hp, nextHeroStats.maxHp);
      heroRes.sp = Math.min(heroRes.sp, nextHeroStats.maxSp);
      for (const id of s.ownership.ownedIds) {
        if (s.actors.undeadById[id].dispersedExpeditionId === null) {
          const uStats = actorStats(s, id), uRes = s.inventory.resourcesByOwner[id];
          uRes.hp = Math.min(uRes.hp, uStats.maxHp);
          uRes.sp = Math.min(uRes.sp, uStats.maxSp);
        }
      }
      emitNecromanceEvent(s, c, 'EQUIPMENT_EQUIPPED', { ownerId: hero, slot: item.slot, itemId: item.id, depth: item.depth, archetype: item.archetype, rarity: item.rarity, plusLevel: item.plusLevel });
      break;
    }
    case 'UPGRADE_ITEM': {
      safe(s); noPending(s);
      if (!hasEquipmentSystem(s) || !s.inventory.equipment) fail('CAPABILITY_UNAVAILABLE');
      const eq = s.inventory.equipment, idx = eq.items.findIndex(i => i.id === op.itemId);
      if (idx < 0) fail('EQUIPMENT_NOT_FOUND');
      const item = eq.items[idx];
      const { cost, upgraded } = necromanceEquipmentUpgrade(s, item);
      if (s.inventory.wallet.col < cost.col) fail('INSUFFICIENT_COL');
      if (s.inventory.wallet.researchRemnants < cost.remnants) fail('INSUFFICIENT_REMNANTS');
      const prevHeroStats = actorStats(s, hero), heroRes = s.inventory.resourcesByOwner[hero];
      const wasFullHp = heroRes.hp >= prevHeroStats.maxHp;
      s.inventory.wallet.col -= cost.col;
      s.inventory.wallet.researchRemnants -= cost.remnants;
      eq.items[idx] = upgraded;
      if (wasFullHp) heroRes.hp = actorStats(s, hero).maxHp;
      emitNecromanceEvent(s, c, 'EQUIPMENT_UPGRADED', { ownerId: hero, itemId: upgraded.id, slot: upgraded.slot, plusLevel: upgraded.plusLevel, colSpent: cost.col, remnantsSpent: cost.remnants });
      break;
    }
    case 'DISMANTLE_ITEM': {
      safe(s); noPending(s);
      if (!hasEquipmentSystem(s) || !s.inventory.equipment) fail('CAPABILITY_UNAVAILABLE');
      const eq = s.inventory.equipment, item = eq.items.find(i => i.id === op.itemId);
      if (!item) fail('EQUIPMENT_NOT_FOUND');
      if (eq.equipped[item.slot] === item.id) fail('EQUIPMENT_EQUIPPED_PROTECTED');
      const gain = NecromanceEquipmentRules.dismantleValue(item);
      eq.items = eq.items.filter(i => i.id !== item.id);
      s.inventory.wallet.col += gain.col;
      s.inventory.wallet.researchRemnants += gain.remnants;
      emitNecromanceEvent(s, c, 'EQUIPMENT_DISMANTLED', { ownerId: hero, itemId: item.id, slot: item.slot, colGained: gain.col, remnantsGained: gain.remnants });
      break;
    }
    case 'BUY_ITEM': {
      safe(s); noPending(s);
      if (!hasNecromanceEquipmentStage2(s.rules.rulesetVersion) || !hasEquipmentSystem(s) || !s.inventory.equipment) fail('CAPABILITY_UNAVAILABLE');
      if (!atBase(s)) fail('SHOP_REQUIRES_BASE');
      if (!NECROMANCE_EQUIPMENT_SLOTS.includes(op.slot)) fail('INVALID_EQUIPMENT_SLOT');
      if (!NECROMANCE_EQUIPMENT_ARCHETYPES.includes(op.archetype)) fail('INVALID_EQUIPMENT_ARCHETYPE');
      if (!isNecromanceShopSlotUnlocked(s, op.slot)) fail('SHOP_SLOT_LOCKED');
      const eq = s.inventory.equipment;
      if (eq.items.length >= necromanceEquipmentInventoryLimit(s.rules.rulesetVersion)) fail('EQUIPMENT_INVENTORY_FULL');
      const depth = resolveNecromanceShopDepth(s);
      const price = NecromanceEquipmentRules.shopPrice(depth);
      if (s.inventory.wallet.col < price) fail('INSUFFICIENT_COL');
      const id = `N_equip_${sha256(canonicalJson([s.worldId, 'SHOP', c.commandId, op.slot, op.archetype, depth])).slice(0, 24)}`;
      const item = NecromanceEquipmentRules.buildItem({
        id,
        slot: op.slot,
        archetype: op.archetype,
        rarity: 'COMMON',
        depth,
        plusLevel: 0,
        equipmentClass: 'SHOP',
        rulesetVersion: s.rules.rulesetVersion,
      });
      s.inventory.wallet.col -= price;
      eq.items.push(item);
      emitNecromanceEvent(s, c, 'EQUIPMENT_BOUGHT', { ownerId: hero, item, slot: item.slot, archetype: item.archetype, depth: item.depth, colSpent: price });
      break;
    }
    case 'ALLOCATE_LINK_POINTS': {
      safe(s); noPending(s);
      if (!hasEquipmentSystem(s) || !s.inventory.equipment) fail('CAPABILITY_UNAVAILABLE');
      const validated = NecromanceEquipmentRules.validateLinkAllocation({ hpPoints: op.hpPoints, atkPoints: op.atkPoints, defPoints: op.defPoints }, s.progression.necromancy.level);
      const prevMaxByUndead = Object.fromEntries(s.ownership.ownedIds.map(id => [id, actorStats(s, id).maxHp]));
      s.progression.linkAllocation = validated;
      for (const id of s.ownership.ownedIds) {
        if (s.actors.undeadById[id].dispersedExpeditionId === null) {
          const uStats = actorStats(s, id), uRes = s.inventory.resourcesByOwner[id];
          uRes.hp = uRes.hp >= prevMaxByUndead[id] ? uStats.maxHp : Math.min(uRes.hp, uStats.maxHp);
        }
      }
      emitNecromanceEvent(s, c, 'LINK_POINTS_ALLOCATED', { ownerId: hero, ...validated, availablePoints: NecromanceEquipmentRules.availableLinkPoints(s.progression.necromancy.level) });
      break;
    }
    case 'AUDIT_BATTLE_PROFILE': {
      safe(s); noPending(s);
      if (s.rules.rulesetVersion !== 'NB-AUDIT-1.0.0' || s.receipts.initial.purpose !== 'AUDIT') fail('AUDIT_SCOPE_REQUIRED');
      if (!Object.hasOwn(necromanceAuditProfiles, op.profileId)) fail('UNKNOWN_AUDIT_PROFILE');
      const p = necromanceAuditProfiles[op.profileId as keyof typeof necromanceAuditProfiles];
      s.progression.hero = { level: p.hero, xp: 0 }; s.progression.necromancy = { level: p.necromancy, xp: 0 };
      for (const u of Object.values(s.actors.undeadById)) u.growth = { level: p.individual, xp: 0 };
      s.progression.highestSafeDepth = p.highestSafeDepth; s.expedition.depth = p.depth;
      s.inventory.weapon = { id: stableId('audit_weapon', s.worldId, op.profileId), depth: p.weaponDepth };
      s.identity.prngStates.combat = s.identity.seed; s.progression.auditProfile = { id: op.profileId, scope: 'AUDIT_NOT_NORMAL_PROGRESS' };
      emitNecromanceEvent(s, c, 'AUDIT_PROFILE_APPLIED', { profileId: op.profileId, scope: 'AUDIT_NOT_NORMAL_PROGRESS' }); break;
    }
    case 'AUDIT_FORM_LEARNING': { safe(s); learnFormForAudit(s, c, op.scenarioId); break; }
    case 'RETREAT': {
      if (!hasFormRuntime(s) || !s.combat?.control || s.combat.phase !== 'WAITING_INPUT') fail('RETREAT_UNAVAILABLE');
      s.combat.outcome = 'RETREAT'; s.combat.phase = 'SETTLED'; s.combat.activeId = null; s.combat.control.pendingDirective = null;
      const actor = s.combat.participants.find(p => p.role === 'PROTAGONIST')!; actor.nextAt = s.combat.count + Rules.wait(Foundation.ability('NRA_HERO_DEFEND').nextWait, actor.stats.agi); s.combat.actionCount++;
      resetFormBattle(s); s.combat.control.effects = []; s.combat.control.statuses = [];
      if (s.combat.control.enemyGuard) s.combat.control.enemyGuard.active = null;
      emitNecromanceEvent(s, c, 'COMBAT_SETTLED', { encounterId: s.combat.encounterId, outcome: 'RETREAT' }); break;
    }
    case 'ACT_FORM': { if (!hasFormRuntime(s) || !s.combat?.control?.form) fail('CAPABILITY_UNAVAILABLE'); resolveTacticalInput(s, c, op.abilityId, op.targetId, op.directive, op.policyChanges, op.mode, op.strikeBinding); break; }
    case 'FORM_ACTIVATE': { resolveFormActivate(s, c, op.windowId); break; }
    case 'FORM_PASS': { resolveFormPass(s, c, op.windowId); break; }
    case 'TRAIN': { safe(s); if (!hasTacticalCombat(s) || hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) fail('CAPABILITY_UNAVAILABLE'); trainNecromance(s, c, op.lessonId); break; }
    case 'PREPARE_FIRST_UNDEAD': {
      safe(s); noPending(s);
      if (openingRefugeRecruit(s) !== op.individualId || !op.individualId) fail('INVALID_FORMATION');
      recoverParty(s);
      s.ownership.deployedIds = [op.individualId];
      emitNecromanceEvent(s, c, 'PARTY_PREPARED', { deployedIds: [...s.ownership.deployedIds], core: s.progression.core });
      break;
    }
    case 'SET_OPENING_TACTIC_PRESET': {
      if (!hasNecromanceOpeningPreparation(s.rules.rulesetVersion)) fail('CAPABILITY_UNAVAILABLE');
      safe(s); noPending(s);
      if (!atBase(s) && !atOpeningRefuge(s)) fail('SAFE_POINT_REQUIRED');
      identifier(op.individualId);
      member(op.preset, openingPreparation.presets);
      if (!s.ownership.ownedIds.includes(op.individualId)) fail('NOT_OWNED');
      s.actors.undeadById[op.individualId].openingTacticPreset = op.preset;
      break;
    }
    case 'SET_UNDEAD_TACTICS': {
      if (!hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) fail('CAPABILITY_UNAVAILABLE');
      safe(s); noPending(s);
      if (!atBase(s) && !atOpeningRefuge(s)) fail('WORLD_UPGRADE_REQUIRES_B0');
      identifier(op.individualId);
      if (!s.ownership.ownedIds.includes(op.individualId)) fail('NOT_OWNED');
      const unit = s.actors.undeadById[op.individualId];
      const signature = Foundation.species(unit.origin.speciesId).abilityId;
      if (!Array.isArray(op.rows) || op.rows.length > necromanceUndeadTacticsRules.maxRows) fail('INVALID_TACTIC_ROWS');
      for (const row of op.rows) {
        exact(row, ['abilityId', 'condition']);
        const option = necromanceTacticOption(row.abilityId);
        if (!option || !['NRA_UNDEAD_GUARD', signature].includes(row.abilityId) ||
          !(option.conditions as readonly string[]).includes(row.condition)) fail('INVALID_TACTIC_ROW');
      }
      unit.tactics = structuredClone(op.rows);
      if (unit.openingTacticPreset) unit.openingTacticPreset = 'CUSTOM';
      break;
    }
    case 'SET_TACTIC_BIAS': {
      if (!hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) fail('CAPABILITY_UNAVAILABLE');
      const battle = s.combat;
      if (!battle?.control || battle.phase !== 'WAITING_INPUT' || battle.activeId !== hero ||
        battle.control.skipActorId === hero) fail('NOT_HERO_TURN');
      member(op.bias, Object.keys(necromanceUndeadTacticsRules.biases));
      battle.control.tacticBias = op.bias;
      break;
    }
    case 'PREPARE_TACTICS': { safe(s); if (!hasTacticalCombat(s)) fail('CAPABILITY_UNAVAILABLE'); prepareTactics(s, op.loadout, op.policies); break; }
    case 'TACTICAL_ENCOUNTER':
    case 'ENCOUNTER': {
      beginNecromanceEncounter(s, c, op); break;
    }
    case 'ACT_TACTICAL': { if (!s.combat?.control) fail('CAPABILITY_UNAVAILABLE'); resolveTacticalInput(s, c, op.abilityId, op.targetId, op.directive, op.policyChanges); break; }
    case 'ACT': {
      if (s.combat?.control) { resolveTacticalInput(s, c, op.abilityId, op.targetId, null, {}); break; }
      const b = s.combat; if (!b || b.phase !== 'WAITING_INPUT' || b.activeId !== hero) fail('NOT_HERO_TURN');
      member(op.abilityId, hasNecromanceBattleRedesignStage1(s.rules.rulesetVersion) ? ['NRA_HERO_ATTACK'] : ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND']);
      basicAction(s, c, b.participants.find(p => p.id === hero)!, op.abilityId, op.targetId); break;
    }
    case 'ADVANCE': {
      if (s.combat?.control) { advanceTactical(s, c); break; }
      const b = s.combat; if (!b || b.phase !== 'AUTO_PENDING' || !b.activeId) fail('NOT_AUTOMATIC_TURN');
      const actor = b.participants.find(p => p.id === b.activeId)!;
      const target = actor.role === 'ENEMY' ? hero : b.participants.find(p => p.role === 'ENEMY')!.id;
      basicAction(s, c, actor, actor.role === 'ENEMY' ? 'ENEMY_ATTACK' : 'NRA_UNDEAD_ATTACK', target); break;
    }
    case 'ACQUIRE': {
      const o = s.ownership.opportunities.find(o => o.opportunityId === op.opportunityId); if (!o || o.choice !== null) fail('OPPORTUNITY_CONSUMED');
      member(op.choice, ['ACQUIRE', 'MATERIAL', 'PASS']);
      if (op.choice === 'ACQUIRE') {
        if (s.ownership.ownedIds.length >= undeadCapacity(s.rules.rulesetVersion)) fail('OWNERSHIP_FULL');
        if (hasNecromanceCycleRewards(s.rules.rulesetVersion)) {
          o.bindingAttempt = Rules.bodyBinding(s.identity.seed, s.expedition.encounterSerial, firstBindingGuaranteed(s), depthBossBindingChance(s, o.encounterId));
        }
      }
      if (op.choice === 'ACQUIRE' && o.bindingAttempt?.success !== false) {
        const id = stableId('individual', s.worldId, o.opportunityId), coreId = stableId('core', s.worldId, o.opportunityId);
        const growth = { level: 1, xp: 0 };
        s.actors.undeadById[id] = { individualId: id, coreId, name: SyllableNameGenerator.generateCharacterName(new SeededPRNG(parseInt(sha256(id).slice(0, 8), 16))),
          origin: { kind: 'ECOLOGICAL_MONSTER', speciesId: o.speciesId, encounterId: o.encounterId, bodyId: o.bodyId, opportunityId: o.opportunityId, victoryResultId: o.victoryResultId },
          growth, policy: 'ASSAULT', favorite: false, dispersedExpeditionId: null };
        if (hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) {
          s.actors.undeadById[id].tactics = necromanceTacticPreset(Foundation.species(o.speciesId).abilityId);
        }
        if (o.bindingAttempt?.chanceBps === openingPreparation.firstBindingChanceBps &&
          hasNecromanceOpeningPreparation(s.rules.rulesetVersion)) {
          s.actors.undeadById[id].openingTacticPreset = 'AGGRESSIVE';
        }
        s.ownership.ownedIds.push(id); o.individualId = id;
        const stats = actorStats(s, id); s.inventory.resourcesByOwner[id] = { hp: stats.maxHp, sp: stats.maxSp };
      } else if (op.choice === 'MATERIAL') s.inventory.wallet.researchRemnants += T.materialPerBody;
      o.choice = op.choice; emitNecromanceEvent(s, c, 'ACQUISITION_RESOLVED', { ...o }); break;
    }
    case 'RETURN': {
      if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE'); noPending(s);
      if (s.expedition.location !== 'FIELD') fail('NOT_ON_EXPEDITION');
      s.expedition.location = 'SAFE'; s.expedition.id = null;
      if (s.combat?.outcome === 'VICTORY') {
        s.progression.highestSafeDepth = Math.max(s.progression.highestSafeDepth, s.expedition.depth);
        if (!s.expedition.registeredSafeDepths.includes(s.expedition.depth)) s.expedition.registeredSafeDepths.push(s.expedition.depth);
      }
      break;
    }
    case 'RECONSTRUCT': {
      safe(s); const u = s.actors.undeadById[op.individualId]; if (!u || u.dispersedExpeditionId === null) fail('NOT_DISPERSED');
      u.dispersedExpeditionId = null; const stats = actorStats(s, u.individualId); s.inventory.resourcesByOwner[u.individualId] = { hp: stats.maxHp, sp: stats.maxSp }; break;
    }
    case 'RECOVER': {
      safe(s); recoverParty(s); break;
    }
    case 'CATCH_UP': {
      safe(s); const u = s.actors.undeadById[op.individualId]; if (!u) fail('NOT_OWNED');
      const target = undeadCatchUpLevel(s);
      if (undeadGrowthRules(s.rules.rulesetVersion)) {
        noPending(s);
        if (!atBase(s) || u.dispersedExpeditionId !== null || u.growth.level >= target) fail('CATCH_UP_UNAVAILABLE');
      }
      if (u.growth.level < target) u.growth = { level: target, xp: 0 };
      break;
    }
    case 'FAVORITE': {
      safe(s); const u = s.actors.undeadById[op.individualId]; if (!u) fail('NOT_OWNED'); if (typeof op.value !== 'boolean') fail('INVALID_BOOLEAN'); u.favorite = op.value; break;
    }
    case 'RELEASE': {
      safe(s); const u = s.actors.undeadById[op.individualId]; if (!u) fail('NOT_OWNED');
      if (op.confirmedId !== op.individualId || u.favorite || s.ownership.deployedIds.includes(u.individualId) || s.ownership.ownedIds.length <= 1) fail('RELEASE_PROTECTED');
      s.actors.releasedIds.push(u.individualId); s.ownership.ownedIds = s.ownership.ownedIds.filter(id => id !== u.individualId);
      delete s.actors.undeadById[u.individualId]; delete s.inventory.resourcesByOwner[u.individualId]; break;
    }
  }
}
function beginNecromanceEncounter(s: NecromanceSave, c: Command, op: Extract<Operation, { kind: 'ENCOUNTER' | 'TACTICAL_ENCOUNTER' }>, tuning?: OpeningEncounterTuning, rewardXp?: number, enemyTarget?: NecromanceEnemyTargetRef, jobTrialEncounter?: JobTrialEncounterId) {
  const hero = s.identity.protagonistId;
  if (s.expedition.location !== 'FIELD' || s.combat && s.combat.phase !== 'SETTLED') fail('ENCOUNTER_UNAVAILABLE'); noPending(s);
  const definition = Rules.encounter(s.expedition.depth, enemyTarget ?? op.speciesId, op.rank, tuning, s.rules.rulesetVersion);
  if (rewardXp !== undefined) definition.xp = rewardXp;
  const encounterId = stableId('encounter', s.worldId, ++s.expedition.encounterSerial), enemyId = stableId('enemy', encounterId);
  const ids = [hero, ...s.ownership.deployedIds.filter(id => s.actors.undeadById[id].dispersedExpeditionId === null)];
  const equipActive = hasEquipmentStats(s);
  const participants: Participant[] = ids.map((id, tieKey) => ({
    id, role: id === hero ? 'PROTAGONIST' : 'UNDEAD', tieKey, nextAt: 0, opportunitySeq: 0, stats: actorStats(s, id),
    ...(equipActive ? { stats18: actorStats18(s, id) } : {}), guardUntilSeq: 0, guardPower: 0,
  }));
  const enemyStats18: NecromanceStats18 = {
    ...emptyStats18(),
    maxHp: definition.maxHp, maxSp: definition.maxSp, spRegen: 6,
    patk: definition.atk, matk: definition.atk, critRateBps: 0, critMultBps: 15000,
    pdef: definition.def, mdef: definition.def, guardBps: 10000,
    agi: definition.agi, dex: definition.dex, poise: 20 + s.expedition.depth * 2,
  };
  participants.push({
    id: enemyId, role: 'ENEMY', tieKey: participants.length, nextAt: 0, opportunitySeq: 0,
    stats: { maxHp: definition.maxHp, maxSp: definition.maxSp, atk: definition.atk, def: definition.def, agi: definition.agi, dex: definition.dex },
    ...(equipActive ? { stats18: enemyStats18 } : {}), guardUntilSeq: 0, guardPower: 0,
  });
  s.inventory.resourcesByOwner[enemyId] = { hp: definition.maxHp, sp: definition.maxSp };
  s.combat = { encounterId, definition, ...(jobTrialEncounter ? { jobTrialEncounter } : {}), depth: s.expedition.depth, count: 0, participants, phase: 'AUTO_PENDING', activeId: null, outcome: null, actionCount: 0 };
  if (hasTacticalCombat(s)) { beginTacticalEncounter(s, op.kind === 'TACTICAL_ENCOUNTER' ? op : undefined, tuning?.enemyGuard); if (hasFormRuntime(s)) beginFormBattle(s); selectTacticalNext(s, c); }
  else { if (op.kind === 'TACTICAL_ENCOUNTER') fail('CAPABILITY_UNAVAILABLE'); selectNext(s); }
}
function selectNext(s: NecromanceSave) {
  const b = s.combat!;
  const next = b.participants.filter(p => canFight(s, p)).sort((a, z) => a.nextAt - z.nextAt || a.tieKey - z.tieKey)[0];
  b.count = next.nextAt; b.activeId = next.id; b.phase = next.role === 'PROTAGONIST' ? 'WAITING_INPUT' : 'AUTO_PENDING';
}
function basicAction(s: NecromanceSave, c: Command, actor: Participant, abilityId: string, targetId: string) {
  const b = s.combat!, target = b.participants.find(p => p.id === targetId);
  const guarding = abilityId.endsWith('DEFEND');
  if (!target || !canFight(s, target) || guarding && target.id !== actor.id || !guarding && (target.role === 'ENEMY') === (actor.role === 'ENEMY')) fail('INVALID_TARGET');
  actor.opportunitySeq++;
  if (actor.opportunitySeq >= actor.guardUntilSeq) actor.guardPower = 0;
  if (guarding) { actor.guardPower = Foundation.calculateAbility(abilityId, s.progression, s.inventory.weapon.depth).rawPower; actor.guardUntilSeq = actor.opportunitySeq + 1; }
  const resource = s.inventory.resourcesByOwner[actor.id];
  let damage = 0;
  if (!guarding) {
    const rng = new SeededPRNG(s.identity.prngStates.combat), roll = rng.nextInt(T.damageMinBps, T.damageMaxBps);
    s.identity.prngStates.combat = rng.getState(); damage = Math.max(1, Rules.damage(actor.stats.atk, target.stats.def, roll) - target.guardPower);
    const tr = s.inventory.resourcesByOwner[target.id]; tr.hp = Math.max(0, tr.hp - damage);
    if (tr.hp === 0 && target.role === 'UNDEAD') s.actors.undeadById[target.id].dispersedExpeditionId = s.expedition.id;
  }
  resource.sp = Math.min(actor.stats.maxSp, resource.sp + T.basicSpRecovery);
  actor.nextAt = b.count + Rules.wait(actor.role === 'ENEMY' ? T.enemyWait : Foundation.ability(abilityId).nextWait, actor.stats.agi);
  b.actionCount++;
  emitNecromanceEvent(s, c, 'ACTION_RESOLVED', { actorId: actor.id, targetId, abilityId, damage, opportunitySeq: actor.opportunitySeq });
  const heroAlive = s.inventory.resourcesByOwner[s.identity.protagonistId].hp > 0;
  const enemyAlive = b.participants.some(p => p.role === 'ENEMY' && canFight(s, p));
  if (!heroAlive || !enemyAlive) {
    b.outcome = heroAlive ? 'VICTORY' : 'DEFEAT'; b.phase = 'SETTLED'; b.activeId = null;
    if (b.outcome === 'VICTORY') settleNecromanceVictory(s, c);
    else { s.expedition.location = 'SAFE'; s.expedition.id = null; }
    emitNecromanceEvent(s, c, 'COMBAT_SETTLED', { encounterId: b.encounterId, outcome: b.outcome });
  } else selectNext(s);
}
export function settleNecromanceVictory(s: NecromanceSave, c: Command) {
  const pilot = s.progression.jobPilot;
  if (pilot) {
    const cap = pilot.current === 'WARRIOR' ? JOB_PILOT_UNLOCK : 2;
    const before = pilot.victories[pilot.current];
    const after = pilot.victories[pilot.current] = Math.min(cap, before + 1);
    emitNecromanceEvent(s, c, 'JOB_PILOT_MASTERY', { jobId: pilot.current, before, after });
    s.expedition.location = 'SAFE';
    s.expedition.id = null;
    return;
  }
  if (s.receipts.initial.purpose === 'JOB_PROGRESSION_TRIAL' || s.receipts.initial.purpose === 'DEMON_FORM_TRIAL') {
    if (s.receipts.initial.purpose === 'JOB_PROGRESSION_TRIAL') projectJobVictory(s, c);
    return; // The test route never writes ordinary XP, inventory or story rewards.
  }
  const b = s.combat!, victoryResultId = stableId('victory', b.encounterId), rewardId = stableId('reward', b.encounterId);
  if (s.progression.rewards[rewardId]) fail('DUPLICATE_REWARD');
  const prevNecroLevel = s.progression.necromancy.level;
  const grants: GrowthReceipt[] = [], owned = [...s.ownership.ownedIds];
  const minLevelCap = hasNecromanceRustedTriumphalRoadStage1(s.rules.rulesetVersion)
    ? Math.max(getEditionLevelCap(s.rules.rulesetVersion) ?? 0, openingBalanceRustedTriumphalRoadStage1Definition.levelCap)
    : undefined;
  const grant = (recipientId: string, track: string, growth: { level: number; xp: number }) => {
    const before = { ...growth }, result = grantNecromanceGrowthWithMinCap(growth, b.definition.xp, s.progression.highestSafeDepth, minLevelCap);
    Object.assign(growth, result.growth); grants.push({ recipientId, track, before, after: { ...growth }, cap: result.cap, discardedXp: result.discardedXp });
  };
  grant(s.identity.protagonistId, 'HERO', s.progression.hero); grant(s.identity.protagonistId, 'NECROMANCY', s.progression.necromancy);
  for (const id of owned) grant(id, 'INDIVIDUAL', s.actors.undeadById[id].growth);
  s.progression.rewards[rewardId] = { preAcquisitionOwnedIds: owned, grants }; s.inventory.wallet.col += b.definition.col;
  if ((isCampaignHunt(s) ? campaignBodyEligible(s) : !hasOpeningRuntime(s) || openingBodyEligible(s)) && !b.storyActor && regionalBodyEligible(s) && b.definition.enemyTarget?.kind !== 'ENEMY_ONLY') s.ownership.opportunities.push({ opportunityId: stableId('opportunity', b.encounterId), bodyId: stableId('body', b.encounterId), encounterId: b.encounterId, victoryResultId, speciesId: b.definition.speciesId, choice: null, individualId: null });
  stageAwakening(s,rewardId);
  emitNecromanceEvent(s, c, 'GROWTH_GRANTED', { rewardId, preAcquisitionOwnedIds: owned, grants });
  projectJobVictory(s, c);
  if (hasEquipmentSystem(s) && s.inventory.equipment) {
    const gainedLevels = s.progression.necromancy.level - prevNecroLevel;
    if (gainedLevels > 0 && s.progression.linkAllocation) {
      s.progression.linkAllocation.hpPoints += gainedLevels;
      s.progression.linkAllocation.atkPoints += gainedLevels;
      s.progression.linkAllocation.defPoints += gainedLevels;
    }
    const eq = s.inventory.equipment;
    const isStage1 = hasNecromanceEquipmentStage1(s.rules.rulesetVersion);
    if (!isStage1) {
      eq.lottery.unlockedDepth = Math.max(eq.lottery.unlockedDepth, b.depth);
    }
    const dropSeed = isStage1
      ? parseInt(sha256(canonicalJson(['NB-EQUIPMENT-DROP-STAGE1', s.worldId, b.encounterId])).slice(0, 8), 16)
      : parseInt(sha256(canonicalJson([s.worldId, b.encounterId, eq.lottery.uniquePityPoints])).slice(0, 8), 16);
    const rank = b.storyActor ? 'FLOOR_BOSS' : b.definition.rank;
    const drop = NecromanceEquipmentRules.rollBattleDrop({
      worldId: s.worldId, encounterId: b.encounterId, depth: b.depth, rank, rngState: dropSeed, lottery: eq.lottery,
      ...(isStage1 ? { rulesetVersion: s.rules.rulesetVersion } : {}),
    });
    eq.lottery = drop.nextLottery;
    const protectDrop = (isStage1 && drop.item.rarity === 'FLOOR_UNIQUE')
      || isNecromanceEquipmentAutoDismantleProtected(s.rules.rulesetVersion, drop.item.rarity);
    if ((protectDrop || eq.items.length < necromanceEquipmentInventoryLimit(s.rules.rulesetVersion)) && !eq.items.some(i => i.id === drop.item.id)) {
      eq.items.push(drop.item);
      emitNecromanceEvent(s, c, 'EQUIPMENT_DROPPED', { encounterId: b.encounterId, item: drop.item, autoDismantled: false });
    } else {
      const gain = NecromanceEquipmentRules.dismantleValue(drop.item);
      s.inventory.wallet.col += gain.col;
      s.inventory.wallet.researchRemnants += gain.remnants;
      emitNecromanceEvent(s, c, 'EQUIPMENT_DROPPED', { encounterId: b.encounterId, item: drop.item, autoDismantled: true, colGained: gain.col, remnantsGained: gain.remnants });
    }
  }
}


function hasCheckpointCapability(version: string) {
  return NECROMANCE_EXECUTION_REGISTRY[version]?.includes('CHECKPOINT') === true;
}

function initializeCheckpointSchema(s: NecromanceSave) {
  if (!hasCheckpointCapability(s.rules.rulesetVersion)) return;
  s.schemaVersion = '1.7.0';
  if (s.openingProgress) return;
  const { board, clearedAreas, collected } = rebuildOpeningProgress(s.events.outbox);
  s.openingProgress = { board, clearedAreas };
  // Some early saves gained board capabilities via an intermediate upgrade.
  s.openingUpgradeVersions = [...new Set(s.receipts.commands.flatMap(({ operation }) =>
    operation.kind === 'UPGRADE_EXECUTION' ? [operation.rulesetVersion] : []))];
  if (s.world?.contact) s.world.contact.collected = collected;
  s.receipts.base = null;
}

export function canCheckpoint(s: NecromanceSave) {
  return s.schemaVersion === '1.7.0' && hasCheckpointCapability(s.rules.rulesetVersion) &&
    !s.receipts.initial.purpose && atBase(s) && s.expedition.location === 'SAFE' &&
    (!s.combat || s.combat.phase === 'SETTLED') && !s.presentation?.narrative?.cursor &&
    !s.ownership.opportunities.some(o => o.choice === null) &&
    s.events.outbox.some(e => e.kind === 'BASE_RECOVERED');
}

function foldCheckpoint(before: NecromanceSave, s: NecromanceSave, command: Command) {
  const results = checkpointResults(before);
  results.journeys = results.journeys.slice(-1);
  s.lastResults = JSON.parse(JSON.stringify(results));
  const { events, receipts, ...body } = s;
  const previous = receipts.base;
  const highWater = Object.fromEntries(Object.entries(receipts.byProducer).map(([id, p]) => [id, p.highWater]));
  highWater[command.producerId] = command.actionSeq;
  receipts.byProducer = emptyProducers(highWater);
  const state = JSON.parse(strictJson(body));
  const metadata = {
    epoch: (previous?.epoch ?? 0) + 1, revision: s.revision,
    foldedCommands: (previous?.foldedCommands ?? 0) + receipts.commands.length + 1,
    foldedEvents: events.nextSeq - 1, highWater, command: structuredClone(command),
    stateDigest: digest(state), prevDigest: previous?.digest ?? digest(receipts.initial),
  };
  receipts.base = { ...metadata, state, digest: digest({ ...metadata, initial: receipts.initial }) };
  receipts.commands = [];
  events.outbox = [];
}

function emptyProducers(water: Record<string, number>) {
  return Object.fromEntries(Object.entries(water).map(([id, highWater]) => [id, { highWater, entries: {} }]));
}

export function checkpointOrigin(save: NecromanceSave): NecromanceSave {
  const { initial, base } = save.receipts;
  if (!base) return createNecromanceGame(initial);
  exact(base, ['epoch','revision','foldedCommands','foldedEvents','command','highWater','state','stateDigest','prevDigest','digest']);
  const { state, digest: fingerprint, ...metadata } = base;
  validateCommand(base.command);
  for (const [producer, seq] of Object.entries(base.highWater)) { identifier(producer); integer(seq, 1); }
  integer(base.epoch, 1); integer(base.foldedEvents, 1); integer(base.revision, 1);
  if (initial.purpose || !/^[0-9a-f]{64}$/.test(base.prevDigest) ||
      Object.values(base.highWater).reduce((n, seq) => n + seq, 0) !== base.revision ||
      state.expedition.siteId !== 'B0' || state.expedition.location !== 'SAFE' || state.campaign?.active ||
      state.presentation?.narrative?.cursor || state.combat && state.combat.phase !== 'SETTLED' ||
      state.schemaVersion !== '1.7.0' || !state.openingProgress || !state.lastResults ||
      !hasCheckpointCapability(state.rules.rulesetVersion) ||
      state.worldId !== initial.worldId || state.revision !== base.revision || base.foldedCommands !== base.revision ||
      base.command.operation.kind !== 'CHECKPOINT' || base.command.expectedRevision !== base.revision - 1 ||
      base.highWater[base.command.producerId] !== base.command.actionSeq ||
      (base.epoch === 1 && base.prevDigest !== digest(initial)) ||
      base.stateDigest !== digest(state) || fingerprint !== digest({ ...metadata, initial })) fail('SAVE_REPLAY_MISMATCH');
  return { ...structuredClone(state), events: { nextSeq: base.foldedEvents + 1, outbox: [] },
    receipts: { initial, base, commands: [], byProducer: emptyProducers(base.highWater) } };
}
