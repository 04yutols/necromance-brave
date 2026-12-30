import { undeadCapacity } from '@necromance/cardinal-engine';
import { regionEditionForVersion, hasNecromanceOpeningIntroPrologue, hasNecromanceCollapsedRoadGatePassThrough } from '@necromance/cardinal-engine';
import { hasNecromanceBossBreakF, necromanceOpeningPreparationRules, openingBalanceForRegionEdition, enabledDefinitionAreaIdsForVersion, getEditionLevelCap } from '@necromance/cardinal-engine';
import { NecromanceRules as Foundation, NecromanceExecutionRules, openingGrowthEnemyTarget, CardinalProgressionRules, enemyTargetFromEncounterRef, NECROMANCE_REGION_COMPLETION_VERSION } from '@necromance/cardinal-engine';
import { getRegisteredDepth, hasNecromanceBossBreak, openingBalanceBossBreakDefinition, necromanceBossBreakRules, isRegisteredDefinitionBossEncounterId, hasNecromanceRtrQuestsFull, hasNecromanceRtrQuests, openingBalanceRtrQuestsFullDefinition, openingBalanceRtrQuestsDefinition, enabledDefinitionQuestIdsForVersion, getRegisteredRegionQuests, getRegisteredQuestByTile, getRegisteredQuestByEncounter, hasNecromanceRustedTriumphalRoadAreas0204, openingBalanceRustedTriumphalRoadFullRegionDefinition, isDefinitionAreaEnabledForVersion, hasNecromanceRustedTriumphalRoadArea01Tuning, openingBalanceRustedTriumphalRoadArea01TuningDefinition, hasNecromanceRustedTriumphalRoadStage1, openingBalanceRustedTriumphalRoadStage1Definition, grantNecromanceGrowthWithMinCap, hasNecromanceBattleRedesignStage2, hasNecromanceBattleRedesignStage1, openingBalanceBattleRedesignStage2Definition, openingBalanceBattleRedesignStage1Definition, hasNecromanceEquipmentStage2, openingBalanceEquipmentStage2Definition, hasNecromanceEquipmentStage1, openingBalanceEquipmentStage1Definition, hasNecromanceRegionG, openingBalanceRegionGDefinition, hasNecromanceRegionEf, openingBalanceRegionEfDefinition, hasNecromanceGuardianGate, isNecromanceBalancedOpeningVersion, openingBalanceGuardianGateDefinition, NECROMANCE_OPENING_BALANCED_VERSION, hasNecromanceOpeningBalance, openingBalanceDefinition, NECROMANCE_OPENING_GROWTH_VERSION, hasNecromanceOpeningGrowth, resolveOpeningGrowthReward, getRegisteredRegion, getRegisteredRegions, getRegisteredRegionArea, normalizeDefinitionAreaClueId, isRegisteredDefinitionAreaId, isRegisteredDefinitionEncounterId, getRegisteredDefinitionEncounter, resolveNecromanceEncounterDefinition } from '@necromance/cardinal-engine';
import type { AreaDefinition, QuestDefinition } from '@necromance/cardinal-engine';
import { openingBalanceCandidateFor, type OpeningBalanceCandidate } from '../necromance/NecromanceOpeningBalanceCandidate.js';
import { NecromanceOpeningRules as R, NECROMANCE_OPENING_VERSION, NECROMANCE_NARRATIVE_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, hasNecromanceMonsterVarietyVersion, hasNecromanceBellTowerVersion, hasNecromanceGuardhouseVersion, isNecromanceWorldVersion,
  hasNecromanceCycleRewards, necromanceCycleRules, isNecromanceOpeningBoardVersion, isNecromanceOpeningFlowVersion,
  necromanceOpeningBoardRules, necromanceOpeningFlowRules as Flow, necromanceOpeningRequestRules as Rescue, necromanceBarracksHuntRules as Hunt,
  necromanceCanalRescueCombatRules, necromanceDistrictDiscoveryRules as Discovery, necromanceOldSluiceAreaRules as Sluice, necromanceOldSluiceAreaRulesV2 as SluiceV2, necromanceOldSluiceAreaRulesV3 as SluiceV3,
  necromanceOldTownGuardhouseAreaRules as Guardhouse,
  legacyOldSluiceAreaRules as LegacySluice,
  legacyOldSluiceAreaRulesV2 as LegacySluiceV2,
  legacyOldTownGuardhouseAreaRules as LegacyGuardhouse,
  legacyBellTowerRuinsAreaRules as LegacyBellTower,
  necromanceBellTowerRuinsAreaRules as BellTower,
  necromanceCollapsedBarracksAreaRules as CollapsedBarracks,
  necromanceInnerOssuaryAreaRules as InnerOssuary,
  necromanceExecutionHallAreaRules as ExecutionHall,
  necromanceBellTowerMidbossRules as BellTowerMidboss, isBellTowerMidbossEncounterId,
  NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION, isCollapsedRoadBoardVersion,
  NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION, isOldSluiceBoardVersion, oldSluiceAreaRulesFor, isOldSluiceEncounterId,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION, isOldTownGuardhouseBoardVersion, oldTownGuardhouseAreaRulesFor, isOldTownGuardhouseEncounterId,
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION, isBellTowerRuinsBoardVersion, bellTowerRuinsAreaRulesFor, isBellTowerRuinsEncounterId,
  NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION, isCollapsedBarracksBoardVersion, collapsedBarracksAreaRulesFor, isCollapsedBarracksEncounterId,
  NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION, isInnerOssuaryBoardVersion, innerOssuaryAreaRulesFor, isInnerOssuaryEncounterId,
  NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION, isExecutionHallBoardVersion, executionHallAreaRulesFor, isExecutionHallEncounterId,
  openingBoardRequests, openingBoardTiles, openingEncounterDefinition, openingEncounterDefinitionForLegacy } from '@necromance/cardinal-engine';
import type { BellTowerRuinsBoardVersion, BellTowerRuinsTileId, CollapsedBarracksBoardVersion, CollapsedBarracksTileId, CollapsedRoadBoardVersion, ExecutionHallBoardVersion, ExecutionHallTileId, InnerOssuaryBoardVersion, InnerOssuaryTileId, NecromanceEnemyTargetRef, OldSluiceAnyTileId, OldSluiceBoardVersion, OldSluiceV3TileId, OldTownGuardhouseBoardVersion, OldTownGuardhouseTileId, OpeningAreaId, OpeningBoardRequest, OpeningBoardTileId, OpeningDistrictEvent, OpeningEncounterTuning, OpeningSiteId } from '@necromance/cardinal-engine';
import type { NecromanceSave, Command, Operation, Opportunity, RegionClearRecord, GrowthReceipt } from '../necromance/NecromanceState.js';
import { firstBindingGuaranteed, stableId, emitNecromanceEvent as emit } from '../necromance/NecromanceRuntime.js';
import { fail } from '../necromance/NecromanceValidation.js';
import { captureNecromanceStory } from './NecromanceStoryRuntime.js';
import { fieldTreatmentAmount } from '../world/NecromanceWorldRuntime.js';

export const hasOpeningRuntime = (s: NecromanceSave) => [NECROMANCE_OPENING_VERSION, NECROMANCE_NARRATIVE_VERSION].includes(s.rules.rulesetVersion) || isNecromanceWorldVersion(s.rules.rulesetVersion);
export function initializeOpening(s: NecromanceSave) {
  s.schemaVersion = '1.1.0';
  s.expedition.siteId = 'B0'; s.expedition.visitedSiteIds = ['B0']; s.expedition.registeredSafeSiteIds = ['B0'];
  s.story = { version: NECROMANCE_OPENING_VERSION, results: {}, facts: {}, firstOpportunityId: null, activeEncounterId: null, encounters: {} };
  s.knowledge = { factsByViewer: { [s.identity.protagonistId]: { NB_FACT_BOUND_FRIEND: {
    sourceResultId: stableId('initial_identity', s.worldId), observationId: stableId('initial_knowledge', s.worldId), observedByCommandId: null, observedAtRevision: 0 } } } };
  s.presentation = { acknowledgedResultIds: [] };
}
const known = (s: NecromanceSave, id: string) => Object.hasOwn(s.knowledge!.factsByViewer[s.identity.protagonistId], id);
function requireFacts(s: NecromanceSave, ids: readonly string[]) { if (ids.some(id => !known(s, id))) fail('STORY_PREREQUISITE_REQUIRED'); }
function idle(s: NecromanceSave) {
  if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE');
  if (s.ownership.opportunities.some(o => o.choice === null)) fail('ACQUISITION_CHOICE_REQUIRED');
}
function commit(s: NecromanceSave, c: Command, eventId: string, evidence: string[] = []) {
  if (s.story!.results[eventId]) fail('STORY_ALREADY_RESOLVED');
  const definition = R.event(eventId);
  const requires = eventId === 'NBO_PASSAGE' && hasNecromanceOpeningFlow(s) ? [Flow.passagePrerequisite] : definition.requires;
  requireFacts(s, requires);
  const ownerId = s.identity.protagonistId, resultId = stableId('story_result', s.worldId, eventId);
  const causalResultIds = [...new Set([...requires.map(id => s.knowledge!.factsByViewer[ownerId][id].sourceResultId), ...evidence])];
  s.story!.results[eventId] = { resultId, definitionId: eventId, instanceId: stableId('story_instance', s.worldId, eventId), scope: 'PERSONAL_STORY',
    ownerId, occurrence: 1, participants: [ownerId], causeCommandId: c.commandId, causalResultIds };
  emit(s, c, 'STORY_RESULT_COMMITTED', { resultId, definitionId: eventId, ownerId, causalResultIds });
  for (const factId of definition.grants) {
    s.story!.facts[factId] = { ownerId, resultId };
    const observationId = stableId('observation', resultId, ownerId, factId);
    s.knowledge!.factsByViewer[ownerId][factId] = { sourceResultId: resultId, observationId, observedByCommandId: c.commandId, observedAtRevision: s.revision + 1 };
    emit(s, c, 'KNOWLEDGE_RECORDED', { ownerId, factId, resultId, observationId });
  }
}
function commitIfAbsent(s: NecromanceSave, c: Command, eventId: string, evidence: string[] = []) { if (!s.story!.results[eventId]) commit(s, c, eventId, evidence); }
function recordGuardianAftermath(s: NecromanceSave, c: Command) {
  const victory = s.story!.results.NBO_GUARDIAN.resultId;
  for (const eventId of Flow.aftermath) commitIfAbsent(s, c, eventId, [victory]);
}
export function reconcileOpeningFlow(s: NecromanceSave, c: Command) {
  if (!s.story!.results.NBO_GUARDIAN) return;
  if (s.expedition.siteId === 'D1_GATE') recordGuardianAftermath(s, c);
  commitIfAbsent(s, c, 'NBO_PASSAGE');
  if (s.expedition.siteId === 'B0') commitIfAbsent(s, c, 'NBO_RETURN');
}
function enter(s: NecromanceSave, c: Command, destinationId: OpeningSiteId) {
  const destination = R.site(destinationId), from = s.expedition.siteId!;
  if (!destination.safe && s.expedition.location === 'SAFE') {
    if (s.inventory.resourcesByOwner[s.identity.protagonistId].hp <= 0) fail('RECOVERY_REQUIRED');
    if (s.ownership.deployedIds.some(id => s.actors.undeadById[id].dispersedExpeditionId !== null)) fail('RECONSTRUCTION_REQUIRED');
    s.expedition.id = stableId('expedition', s.worldId, ++s.expedition.serial); s.combat = null;
  }
  if (destinationId === 'B0' && s.expedition.depth === 2) s.expedition.depth = 1;
  s.expedition.siteId = destinationId; s.expedition.location = destination.safe ? 'SAFE' : 'FIELD';
  if (destination.safe) s.expedition.id = null;
  if (!s.expedition.visitedSiteIds!.includes(destinationId)) s.expedition.visitedSiteIds!.push(destinationId);
  const moveResultId = c.operation.kind === 'OPENING_BOARD_STEP' ? stableId('route_result', s.worldId, c.commandId, destinationId) :
    stableId('route_result', s.worldId, c.commandId);
  emit(s, c, 'ROUTE_REACHED', { resultId: moveResultId, ownerId: s.identity.protagonistId, from, destinationId, depth: destination.depth });
  const routeEventId = s.events.outbox.at(-1)!.eventId;
  if (destinationId === 'D1_ENTRY') commitIfAbsent(s, c, 'NBO_EDGE', [moveResultId]);
  if (destinationId === 'D1_SAFE') {
    if (!s.expedition.registeredSafeSiteIds!.includes(destinationId)) s.expedition.registeredSafeSiteIds!.push(destinationId);
    s.progression.highestSafeDepth = Math.max(s.progression.highestSafeDepth, 1);
    if (!s.expedition.registeredSafeDepths.includes(1)) s.expedition.registeredSafeDepths.push(1);
    commitIfAbsent(s, c, 'NBO_PREPARE', [moveResultId]);
  }
  if (destinationId === 'B0' && known(s, 'NBO_PASSAGE_CONFIRMED')) commitIfAbsent(s, c, 'NBO_RETURN', [moveResultId]);
  if (destinationId === 'B0' && hasNecromanceRegionG(s.rules.rulesetVersion) && !s.progression.regionClears?.[ExecutionHall.regionId]) {
    const history = openingBoardHistory(s);
    if (history.executionHall.cleared) {
      const record: RegionClearRecord = {
        version: NECROMANCE_REGION_COMPLETION_VERSION,
        regionId: ExecutionHall.regionId,
        regionLabel: ExecutionHall.regionLabel,
        areaId: ExecutionHall.id,
        boardVersion: history.executionHall.boardVersion,
        bossEncounterId: ExecutionHall.encounters.ENC_EXECUTION_HALL_BOSS.id,
        bossResultId: history.executionHall.clearedResultId ?? '',
        returnEventId: routeEventId,
        rulesetVersion: s.rules.rulesetVersion,
        clearedAtRevision: s.revision + 1,
      };
      (s.progression.regionClears ??= {})[ExecutionHall.regionId] = record;
      emit(s, c, 'REGION_CLEARED', { ...record, ownerId: s.identity.protagonistId });
    }
  }
  if (destinationId === 'B0' && hasNecromanceRustedTriumphalRoadStage1(s.rules.rulesetVersion)) {
    const history = openingBoardHistory(s);
    for (const entry of getRegisteredRegions()) {
      const region = entry.region;
      if (s.progression.regionClears?.[region.regionId]) continue;
      if (!isDefinitionAreaEnabledForVersion(region.clearAreaId, s.rules.rulesetVersion)) continue;
      const clearArea = entry.areasById[region.clearAreaId];
      const clearHistory = history.definitionAreas[region.clearAreaId];
      if (!clearArea || !clearHistory?.cleared) continue;
      const record: RegionClearRecord = {
        version: NECROMANCE_REGION_COMPLETION_VERSION,
        regionId: region.regionId,
        regionLabel: region.label,
        areaId: clearArea.areaId,
        boardVersion: clearHistory.boardVersion,
        bossEncounterId: clearArea.boss.encounterId,
        bossResultId: clearHistory.clearedResultId ?? '',
        returnEventId: routeEventId,
        rulesetVersion: s.rules.rulesetVersion,
        clearedAtRevision: s.revision + 1,
      };
      (s.progression.regionClears ??= {})[region.regionId] = record;
      emit(s, c, 'REGION_CLEARED', { ...record, ownerId: s.identity.protagonistId });
    }
  }
}
type BeginEncounter = (s: NecromanceSave, c: Command, op: Extract<Operation, { kind: 'ENCOUNTER' | 'TACTICAL_ENCOUNTER' }>,
  tuning?: OpeningEncounterTuning, rewardXp?: number, enemyTarget?: NecromanceEnemyTargetRef) => void;
const isLegacyPreMonsterVarietySave = (s: NecromanceSave) =>
  !hasNecromanceMonsterVarietyVersion(s.rules.rulesetVersion);
const openingEncounterForSave = (s: NecromanceSave, definitionId: string) =>
  isLegacyPreMonsterVarietySave(s) ? openingEncounterDefinitionForLegacy(definitionId) : resolveNecromanceEncounterDefinition(definitionId, s.rules.rulesetVersion);

function startOpeningEncounter(s: NecromanceSave, c: Command, beginEncounter: BeginEncounter, definitionId: string, allowGuardianRepeat = false) {
  const definition = openingEncounterForSave(s, definitionId);
  const enemyTarget = enemyTargetFromEncounterRef(definition);
  const bellTrial = isBellTowerMidbossEncounterId(definitionId);
  if (!bellTrial && definition.siteId !== s.expedition.siteId) fail('WRONG_STORY_LOCATION');
  requireFacts(s, definition.requires);
  if (bellTrial && s.expedition.location === 'SAFE') enter(s, c, definition.siteId);
  const repeat = definition.once && !!definition.eventId && !!s.story!.results[definition.eventId];
  if (repeat && !allowGuardianRepeat) fail('STORY_ENCOUNTER_COMPLETE');
  const enemyInitiative = 'enemyInitiative' in definition && Boolean(definition.enemyInitiative);
  const rewardXp = hasNecromanceOpeningGrowth(s.rules.rulesetVersion)
    ? resolveOpeningGrowthReward(definitionId, Object.values(s.story!.encounters).some(
      encounter => encounter.definitionId === definitionId && encounter.outcome === 'VICTORY',
    ), s.rules.rulesetVersion)
    : undefined;
  beginEncounter(s, c, { kind: 'TACTICAL_ENCOUNTER', speciesId: enemyTarget.kind === 'SPECIES' ? enemyTarget.speciesId : enemyTarget.enemyId, rank: definition.rank,
    objective: definition.objective, hazard: definition.hazard, enemyInitiative }, openingEncounterCombatRules(s, definitionId), rewardXp, enemyTarget);
  const encounterId = s.combat!.encounterId;
  s.story!.activeEncounterId = encounterId;
  s.story!.encounters[encounterId] = { definitionId: definition.id, instanceId: encounterId,
    scope: definition.once && !repeat ? 'PERSONAL_STORY' : 'REPEATABLE_EXPLORATION', ownerId: s.identity.protagonistId,
    occurrence: Object.values(s.story!.encounters).filter(e => e.definitionId === definition.id).length + 1,
    siteId: definition.siteId, outcome: null, resultId: null, opportunityId: null };
}
const startedWith = (s: NecromanceSave, matches: (version: string) => boolean) =>
  matches(s.rules.rulesetVersion) || matches(s.receipts.initial.rulesetVersion) ||
  Boolean(s.openingUpgradeVersions?.some(matches)) ||
  s.receipts.commands.some(({ operation }) => operation.kind === 'UPGRADE_EXECUTION' && matches(operation.rulesetVersion));
const hasBarracksHunt = (s: NecromanceSave) => startedWith(s, version =>
  version === NECROMANCE_OPENING_HUNT_VERSION || version === NECROMANCE_OPENING_DISCOVERY_VERSION || version === NECROMANCE_OPENING_SLUICE_VERSION || version === NECROMANCE_OPENING_AREA_BOARD_VERSION || version === NECROMANCE_OPENING_GUARDHOUSE_VERSION || version === NECROMANCE_OPENING_BELL_TOWER_VERSION || (version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || version === NECROMANCE_OPENING_GROWTH_VERSION || isNecromanceBalancedOpeningVersion(version)));
const hasDistrictDiscovery = (s: NecromanceSave) => startedWith(s, version =>
  version === NECROMANCE_OPENING_DISCOVERY_VERSION || version === NECROMANCE_OPENING_SLUICE_VERSION || version === NECROMANCE_OPENING_AREA_BOARD_VERSION || version === NECROMANCE_OPENING_GUARDHOUSE_VERSION || version === NECROMANCE_OPENING_BELL_TOWER_VERSION || (version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || version === NECROMANCE_OPENING_GROWTH_VERSION || isNecromanceBalancedOpeningVersion(version)));
const hasOldSluiceArea = (s: NecromanceSave) => hasOpeningRuntime(s) && Boolean(s.world?.contact) &&
  (startedWith(s, version => version === NECROMANCE_OPENING_SLUICE_VERSION || version === NECROMANCE_OPENING_AREA_BOARD_VERSION || version === NECROMANCE_OPENING_GUARDHOUSE_VERSION || version === NECROMANCE_OPENING_BELL_TOWER_VERSION || (version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || version === NECROMANCE_OPENING_GROWTH_VERSION || isNecromanceBalancedOpeningVersion(version))) || known(s, Sluice.requiresFact));
const hasOldTownGuardhouseArea = (s: NecromanceSave) => hasOpeningRuntime(s) && Boolean(s.world?.contact) && startedWith(s, hasNecromanceGuardhouseVersion);
const hasBellTowerRuinsArea = (s: NecromanceSave) => hasOpeningRuntime(s) && Boolean(s.world?.contact) && startedWith(s, hasNecromanceBellTowerVersion);
const hasCollapsedBarracksArea = (s: NecromanceSave) => hasOpeningRuntime(s) && Boolean(s.world?.contact) && startedWith(s, hasNecromanceRegionEf);
const hasInnerOssuaryArea = (s: NecromanceSave) => hasOpeningRuntime(s) && Boolean(s.world?.contact) && startedWith(s, hasNecromanceRegionEf);
const hasExecutionHallArea = (s: NecromanceSave) => hasOpeningRuntime(s) && Boolean(s.world?.contact) && startedWith(s, hasNecromanceRegionG);
const defaultOldSluiceBoardVersion = (s: NecromanceSave): OldSluiceBoardVersion =>
  startedWith(s, version => version === NECROMANCE_OPENING_AREA_BOARD_VERSION || version === NECROMANCE_OPENING_GUARDHOUSE_VERSION || version === NECROMANCE_OPENING_BELL_TOWER_VERSION || (version === NECROMANCE_OPENING_MONSTER_VARIETY_VERSION || version === NECROMANCE_OPENING_GROWTH_VERSION || isNecromanceBalancedOpeningVersion(version))) ? NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION : NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION;
const defaultOldTownGuardhouseBoardVersion = (_s: NecromanceSave): OldTownGuardhouseBoardVersion =>
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION;
const defaultBellTowerRuinsBoardVersion = (_s: NecromanceSave): BellTowerRuinsBoardVersion =>
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION;
const defaultCollapsedBarracksBoardVersion = (_s: NecromanceSave): CollapsedBarracksBoardVersion =>
  NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION;
const defaultInnerOssuaryBoardVersion = (_s: NecromanceSave): InnerOssuaryBoardVersion =>
  NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION;
const defaultExecutionHallBoardVersion = (_s: NecromanceSave): ExecutionHallBoardVersion =>
  NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION;
export const openingRescueCombatRules = (s: NecromanceSave, definitionId: string | undefined) =>
  definitionId === Rescue.encounter.id && (startedWith(s, version => version === NECROMANCE_OPENING_RESCUE_VERSION) || hasBarracksHunt(s))
    ? necromanceCanalRescueCombatRules : undefined;
const baselineOpeningEncounterCombatRules = (s: NecromanceSave, definitionId: string | undefined): OpeningEncounterTuning | undefined => {
  const huntRequest = definitionId ? requestByEncounter.get(definitionId) : undefined;
  if (huntRequest && 'combat' in huntRequest) {
    return huntRequest.id === Hunt.id ? (hasBarracksHunt(s) ? Hunt.combat : undefined) : huntRequest.combat;
  }
  if (definitionId && isOldSluiceEncounterId(definitionId)) {
    if (isLegacyPreMonsterVarietySave(s) && Object.hasOwn(LegacySluiceV2.encounters, definitionId)) {
      return LegacySluiceV2.encounters[definitionId as keyof typeof LegacySluiceV2.encounters].combat;
    }
    return SluiceV3.encounters[definitionId as keyof typeof SluiceV3.encounters].combat;
  }
  if (definitionId && isOldTownGuardhouseEncounterId(definitionId)) {
    if (isLegacyPreMonsterVarietySave(s) && Object.hasOwn(LegacyGuardhouse.encounters, definitionId)) {
      return LegacyGuardhouse.encounters[definitionId as keyof typeof LegacyGuardhouse.encounters].combat;
    }
    if (Object.hasOwn(Guardhouse.encounters, definitionId)) {
      return Guardhouse.encounters[definitionId as keyof typeof Guardhouse.encounters].combat;
    }
  }
  if (definitionId && isBellTowerRuinsEncounterId(definitionId)) {
    if (isLegacyPreMonsterVarietySave(s) && Object.hasOwn(LegacyBellTower.encounters, definitionId)) {
      return LegacyBellTower.encounters[definitionId as keyof typeof LegacyBellTower.encounters].combat;
    }
    if (Object.hasOwn(BellTower.encounters, definitionId)) {
      return BellTower.encounters[definitionId as keyof typeof BellTower.encounters].combat;
    }
  }
  if (definitionId && isCollapsedBarracksEncounterId(definitionId)) {
    if (Object.hasOwn(CollapsedBarracks.encounters, definitionId)) {
      return CollapsedBarracks.encounters[definitionId as keyof typeof CollapsedBarracks.encounters].combat;
    }
  }
  if (definitionId && isInnerOssuaryEncounterId(definitionId)) {
    if (Object.hasOwn(InnerOssuary.encounters, definitionId)) {
      return InnerOssuary.encounters[definitionId as keyof typeof InnerOssuary.encounters].combat;
    }
  }
  if (definitionId && isExecutionHallEncounterId(definitionId)) {
    if (Object.hasOwn(ExecutionHall.encounters, definitionId)) {
      return ExecutionHall.encounters[definitionId as keyof typeof ExecutionHall.encounters].combat;
    }
  }
  if (definitionId && isBellTowerMidbossEncounterId(definitionId)) {
    return BellTowerMidboss.encounter.combat;
  }
  if (definitionId && isRegisteredDefinitionEncounterId(definitionId, s.rules.rulesetVersion)) {
    const { area, encounter } = getRegisteredDefinitionEncounter(definitionId, s.rules.rulesetVersion)!;
    if (!isDefinitionAreaEnabledForVersion(area.areaId, s.rules.rulesetVersion)) return undefined;
    const { hpBps = 10000, attackBps = 10000, ...pattern } = encounter.combat;
    if (hasNecromanceBossBreakF(s.rules.rulesetVersion) && area.boss.encounterId === definitionId && area.boss.pattern) {
      const bp = area.boss.pattern;
      return {
        hpBps,
        attackBps,
        ...(bp.actionPattern !== undefined ? { actionPattern: bp.actionPattern } : {}),
        ...(bp.directAttackPowerBps !== undefined ? { directAttackPowerBps: bp.directAttackPowerBps } : {}),
        ...(bp.directAttackLabel !== undefined ? { directAttackLabel: bp.directAttackLabel } : {}),
        ...(bp.directAttackEffect !== undefined ? { directAttackEffect: bp.directAttackEffect } : {}),
        ...(bp.frenzy !== undefined ? { frenzy: bp.frenzy } : {}),
        ...(bp.windupCounts !== undefined ? { windupCounts: bp.windupCounts } : {}),
        ...pattern,
      };
    }
    return { hpBps, attackBps, ...pattern };
  }
  return openingRescueCombatRules(s, definitionId);
};
export function openingEncounterCombatRules(s: NecromanceSave, definitionId: string | undefined): OpeningEncounterTuning | undefined {
  const baseline = baselineOpeningEncounterCombatRules(s, definitionId);
  const diff = openingBalanceCandidateFor(s)?.diff;
  const adopted = definitionId && hasNecromanceOpeningBalance(s.rules.rulesetVersion);
  const isBossBreak = hasNecromanceBossBreak(s.rules.rulesetVersion);
  const isRtrQuestsFull = hasNecromanceRtrQuestsFull(s.rules.rulesetVersion);
  const isRtrQuests = hasNecromanceRtrQuests(s.rules.rulesetVersion);
  const isRtrAreas0204 = hasNecromanceRustedTriumphalRoadAreas0204(s.rules.rulesetVersion);
  const isRtrArea01Tuning = hasNecromanceRustedTriumphalRoadArea01Tuning(s.rules.rulesetVersion);
  const isRtrStage1 = hasNecromanceRustedTriumphalRoadStage1(s.rules.rulesetVersion);
  const isBattleRedesignStage2 = hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion);
  const isBattleRedesignStage1 = hasNecromanceBattleRedesignStage1(s.rules.rulesetVersion);
  const withBossBreak = (result: OpeningEncounterTuning | undefined): OpeningEncounterTuning | undefined => {
    if (!isBossBreak || !definitionId) return result;
    const isBoss = necromanceBossBreakRules.openingBossEncounterIds.includes(definitionId) ||
      isRegisteredDefinitionBossEncounterId(definitionId);
    if (!isBoss) return result;
    return {
      hpBps: 10000,
      attackBps: 10000,
      ...result,
      bossBreak: result?.bossBreak ?? openingBalanceBossBreakDefinition.bossBreak,
    };
  };
  const eliteCombat = isBattleRedesignStage1 && definitionId
    ? (isBossBreak ? openingBalanceBossBreakDefinition : isRtrQuestsFull ? openingBalanceRtrQuestsFullDefinition : isRtrQuests ? openingBalanceRtrQuestsDefinition : isRtrAreas0204 ? openingBalanceRustedTriumphalRoadFullRegionDefinition : isRtrArea01Tuning ? openingBalanceRustedTriumphalRoadArea01TuningDefinition : isRtrStage1 ? openingBalanceRustedTriumphalRoadStage1Definition : isBattleRedesignStage2 ? openingBalanceBattleRedesignStage2Definition : openingBalanceBattleRedesignStage1Definition).eliteCombat[definitionId]
    : undefined;
  if (eliteCombat) return withBossBreak({ ...baseline, ...eliteCombat });
  const isEquipmentStage2 = hasNecromanceEquipmentStage2(s.rules.rulesetVersion);
  const isEquipmentStage1 = hasNecromanceEquipmentStage1(s.rules.rulesetVersion);
  const isRegionG = hasNecromanceRegionG(s.rules.rulesetVersion);
  const isRegionEf = hasNecromanceRegionEf(s.rules.rulesetVersion);
  const balanceDef = isBossBreak ? (openingBalanceForRegionEdition(s.rules.rulesetVersion) ?? openingBalanceBossBreakDefinition) : isRtrQuestsFull ? openingBalanceRtrQuestsFullDefinition : isRtrQuests ? openingBalanceRtrQuestsDefinition : isRtrAreas0204 ? openingBalanceRustedTriumphalRoadFullRegionDefinition : isRtrArea01Tuning ? openingBalanceRustedTriumphalRoadArea01TuningDefinition : isRtrStage1 ? openingBalanceRustedTriumphalRoadStage1Definition : isBattleRedesignStage2 ? openingBalanceBattleRedesignStage2Definition : isBattleRedesignStage1 ? openingBalanceBattleRedesignStage1Definition : isEquipmentStage2 ? openingBalanceEquipmentStage2Definition : isEquipmentStage1 ? openingBalanceEquipmentStage1Definition : isRegionG ? openingBalanceRegionGDefinition : isRegionEf ? openingBalanceRegionEfDefinition : openingBalanceDefinition;
  const finalHpBps = adopted ? balanceDef.bossHpBps[definitionId] : undefined;
  const finalAttackBps = adopted && 'bossAttackBps' in balanceDef ? balanceDef.bossAttackBps[definitionId] : undefined;
  const finalDefBps = adopted && 'bossDefBps' in balanceDef ? balanceDef.bossDefBps[definitionId] : undefined;
  // Quest definitions apply HP and attack before the final multipliers.
  if (definitionId && baseline && (finalHpBps !== undefined || finalAttackBps !== undefined || finalDefBps !== undefined)
      && getRegisteredQuestByEncounter(definitionId, s.rules.rulesetVersion)) {
    return {
      ...baseline,
      hpBps: finalHpBps ?? baseline.hpBps,
      attackBps: finalAttackBps ?? baseline.attackBps,
      ...(finalDefBps !== undefined ? { finalDefBps } : {}),
    };
  }
  const enemyGuard = adopted && isRegionG && 'bossGuard' in balanceDef ? balanceDef.bossGuard[definitionId] : undefined;
  if (finalHpBps !== undefined || finalAttackBps !== undefined || finalDefBps !== undefined || enemyGuard !== undefined) return withBossBreak({
    hpBps: 10000, attackBps: 10000, ...baseline,
    ...(finalHpBps !== undefined ? { finalHpBps } : {}),
    ...(finalAttackBps !== undefined ? { finalAttackBps } : {}),
    ...(finalDefBps !== undefined ? { finalDefBps } : {}),
    ...(enemyGuard !== undefined ? { enemyGuard } : {}),
  });
  // A retreat or defeat can leave the story encounter available for another attempt.
  if (definitionId === 'NBO_ENCOUNTER_FIRST' && !Object.values(s.story?.encounters ?? {}).some(
    encounter => encounter.definitionId === definitionId && encounter.outcome !== null,
  )) {
    for (let entry = regionEditionForVersion(s.rules.rulesetVersion); entry; entry = regionEditionForVersion(entry.parent)) {
      const tuning = entry.edition.firstEncounter;
      if (!tuning) continue;
      const { hpBps, attackBps, ...gauge } = tuning;
      return { ...baseline, hpBps, attackBps, bossBreak: { ...openingBalanceBossBreakDefinition.bossBreak, ...gauge, firstEncounterSpecial: true } };
    }
  }
  const scale = definitionId && (adopted ? openingBalanceDefinition.encounters[definitionId] : diff?.encounterScales?.[definitionId]);
  if (scale) return withBossBreak({
    ...baseline,
    hpBps: Math.round((baseline?.hpBps ?? 10000) * scale.hpBps / 10000),
    attackBps: Math.round((baseline?.attackBps ?? 10000) * scale.attackBps / 10000),
  });
  if (definitionId && diff?.growth && (diff.growth.curve || diff.growth.bossHpScaleBps)) {
    const scaled = (id: string, tuned: boolean) => {
      const definition = openingEncounterDefinition(id);
      return NecromanceExecutionRules.encounter(1, enemyTargetFromEncounterRef(definition), definition.rank,
        tuned ? baselineOpeningEncounterCombatRules(s, id) : undefined, s.rules.rulesetVersion);
    };
    const target = openingGrowthEnemyTarget(definitionId, diff.growth, id => scaled(id, true));
    if (target) {
      const base = scaled(definitionId, false);
      return { ...baseline, hpBps: Math.ceil(target.maxHp * 10000 / base.maxHp),
        attackBps: diff.growth.curve ? Math.ceil(target.atk * 10000 / base.atk) : baseline?.attackBps ?? 10000 };
    }
  }
  const patch = definitionId === 'NBO_ENCOUNTER_SLUICE_BOSS' ? diff?.B :
    definitionId === 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS' ? diff?.D : undefined;
  return withBossBreak(baseline && patch ? { ...baseline, ...patch } : baseline);
}
export const hasNecromanceOpeningBoard = (s: NecromanceSave) => startedWith(s, isNecromanceOpeningBoardVersion);
const hasOpeningBoard = hasNecromanceOpeningBoard;
export const hasNecromanceOpeningFlow = (s: NecromanceSave) => startedWith(s, isNecromanceOpeningFlowVersion);
const tiles = Object.entries(openingBoardTiles) as [OpeningBoardTileId, typeof openingBoardTiles[OpeningBoardTileId]][];
const totalClues = tiles.filter(([, tile]) => tile.clue).length;
const roadRow3Branches: readonly OpeningBoardTileId[] = ['barracks', 'canal', 'wagon', 'road_side_path'];
const requestBranches: readonly OpeningBoardTileId[] = ['bridge', Hunt.tileId, 'chapel', Rescue.tileId, 'cistern', 'road_side_treasure', 'road_elite_lair'];
const roadRequests = openingBoardRequests.filter(request => request.areaId === 'COLLAPSED_ROAD');
const sluiceRequests = openingBoardRequests.filter(request => request.areaId === 'OLD_SLUICE');
const legacyStage4RequestIds = new Set<string>([
  'NBQ_ROAD_SIDEPATH_1',
  'NBQ_SLUICE_ELITE_HUNT_1',
  'NBQ_ROAD_ELITE_HUNT_1',
  'NBQ_SLUICE_SIDEPATH_1',
]);
const legacyOpeningRequestIds = new Set<string>([
  Rescue.id,
  Hunt.id,
  ...legacyStage4RequestIds,
]);
const isAddedOpeningRequest = (request: OpeningBoardRequest) => !legacyOpeningRequestIds.has(request.id);
const requestByTile = new Map<string, OpeningBoardRequest>();
const requestTileLabelById = new Map<string, string>();
for (const request of openingBoardRequests) {
  requestByTile.set(request.tileId, request);
  requestTileLabelById.set(request.tileId, request.tile.label);
  if ('treasureTileId' in request) {
    requestByTile.set(request.treasureTileId, request);
    requestTileLabelById.set(request.treasureTileId, request.treasureTile.label);
  }
}
const requestByEncounter = new Map<string, OpeningBoardRequest>(
  openingBoardRequests.flatMap(request => 'encounter' in request ? [[request.encounter.id, request] as const] : []),
);
export type OpeningRequestTileKind = 'SIDEPATH' | 'TREASURE' | 'ELITE';
function requestTileKindFor(tileId: string, rulesetVersion?: string): OpeningRequestTileKind | undefined {
  const req = requestByTile.get(tileId) ?? getRegisteredQuestByTile(tileId, rulesetVersion);
  if (!req || !('kind' in req)) return undefined;
  if (req.kind === 'SIDEPATH') return tileId === req.treasureTileId ? 'TREASURE' : 'SIDEPATH';
  if (req.kind === 'ELITE_HUNT') return 'ELITE';
  return undefined;
}
function grantOpeningRequestXp(s: NecromanceSave, c: Command, requestId: string, xp: number) {
  if (xp <= 0) return;
  const rewardId = stableId('request_reward', s.worldId, requestId);
  if (s.progression.rewards[rewardId]) return;
  const prevNecroLevel = s.progression.necromancy.level;
  const grants: GrowthReceipt[] = [], owned = [...s.ownership.ownedIds];
  const minLevelCap = hasNecromanceRustedTriumphalRoadStage1(s.rules.rulesetVersion)
    ? Math.max(getEditionLevelCap(s.rules.rulesetVersion) ?? 0, openingBalanceRustedTriumphalRoadStage1Definition.levelCap)
    : undefined;
  const grant = (recipientId: string, track: string, growth: { level: number; xp: number }) => {
    const before = { ...growth }, result = grantNecromanceGrowthWithMinCap(growth, xp, s.progression.highestSafeDepth, minLevelCap);
    Object.assign(growth, result.growth);
    grants.push({ recipientId, track, before, after: { ...growth }, cap: result.cap, discardedXp: result.discardedXp });
  };
  grant(s.identity.protagonistId, 'HERO', s.progression.hero);
  grant(s.identity.protagonistId, 'NECROMANCY', s.progression.necromancy);
  for (const id of owned) grant(id, 'INDIVIDUAL', s.actors.undeadById[id].growth);
  s.progression.rewards[rewardId] = { preAcquisitionOwnedIds: owned, grants };
  emit(s, c, 'GROWTH_GRANTED', { rewardId, preAcquisitionOwnedIds: owned, grants });
  const gainedLevels = s.progression.necromancy.level - prevNecroLevel;
  if (gainedLevels > 0 && s.progression.linkAllocation) {
    s.progression.linkAllocation.hpPoints += gainedLevels;
    s.progression.linkAllocation.atkPoints += gainedLevels;
    s.progression.linkAllocation.defPoints += gainedLevels;
  }
}
const parseBoardMajor = (boardVersion: string): number => {
  const match = /^NB-AREA-BOARD-(?:[A-Z0-9]+-)?(\d+)\.0\.0$/.exec(boardVersion);
  return match ? Number.parseInt(match[1], 10) : 1;
};

interface DefinitionAreaHistory {
  sortie: number;
  boardVersion: string;
  path: string[];
  visited: Set<string>;
  arrival: NecromanceSave['events']['outbox'][number] | undefined;
  cleared: boolean;
  returnedAfterClear: boolean;
  clearedResultId: string | undefined;
  clues: Set<string>;
  keys: Set<string>;
  lastClueEvent: NecromanceSave['events']['outbox'][number] | undefined;
  lastKeyEvent: NecromanceSave['events']['outbox'][number] | undefined;
}

function emptyBoardProgress() {
  let activeArea = null as string | null;
  let sortie = 0, path: OpeningBoardTileId[] = [];
  const definitionAreas: Record<string, DefinitionAreaHistory> = {};

  let boardVersion = NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION as CollapsedRoadBoardVersion;
  let seenStage4Board = false;
  const seenBoardMajor: Record<OpeningAreaId, number> = {
    COLLAPSED_ROAD: 0,
    OLD_SLUICE: 0,
    OLD_TOWN_GUARDHOUSE: 0,
    BELL_TOWER_RUINS: 0,
    COLLAPSED_BARRACKS: 0,
    INNER_OSSUARY: 0,
    EXECUTION_HALL: 0,
  };
  const seenBoardVersion: Partial<Record<OpeningAreaId, string>> = {};

  let returned = false, visitedBarracks = false, returnedFromBarracks = false;
  let arrival: NecromanceSave['events']['outbox'][number] | undefined;
  const clues = new Set<OpeningBoardTileId>();
  const visited = new Set<OpeningBoardTileId>();
  const seen = new Set<string>();
  const accepted = new Set<string>(), completed = new Set<string>();
  let sluiceSortie = 0, sluicePath: OldSluiceAnyTileId[] = [], sluiceCleared = false, sluiceReturnedAfterClear = false;
  let sluiceBoardVersion = NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION as OldSluiceBoardVersion;
  let sluiceArrival: NecromanceSave['events']['outbox'][number] | undefined;
  const sluiceVisited = new Set<OldSluiceAnyTileId>();
  let guardhouseSortie = 0, guardhousePath: string[] = [], guardhouseCleared = false, guardhouseReturnedAfterClear = false;
  let guardhouseBoardVersion = NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION as OldTownGuardhouseBoardVersion;
  let guardhouseArrival: NecromanceSave['events']['outbox'][number] | undefined;
  const guardhouseVisited = new Set<string>();
  let bellTowerSortie = 0, bellTowerPath: string[] = [], bellTowerCleared = false, bellTowerReturnedAfterClear = false;
  let bellTowerBoardVersion = NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION as BellTowerRuinsBoardVersion;
  let bellTowerArrival: NecromanceSave['events']['outbox'][number] | undefined;
  let bellTowerLastClueEvent: NecromanceSave['events']['outbox'][number] | undefined;
  let bellTowerLastKeyEvent: NecromanceSave['events']['outbox'][number] | undefined;
  const bellTowerVisited = new Set<string>();
  const bellTowerClues = new Set<string>();
  const bellTowerKeys = new Set<string>();
  let barracksSortie = 0, barracksPath: string[] = [], barracksCleared = false, barracksReturnedAfterClear = false;
  let barracksBoardVersion = NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION as CollapsedBarracksBoardVersion;
  let barracksArrival: NecromanceSave['events']['outbox'][number] | undefined;
  let barracksLastClueEvent: NecromanceSave['events']['outbox'][number] | undefined;
  const barracksVisited = new Set<string>();
  const barracksClues = new Set<string>();
  let ossuarySortie = 0, ossuaryPath: string[] = [], ossuaryCleared = false, ossuaryReturnedAfterClear = false;
  let ossuaryBoardVersion = NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION as InnerOssuaryBoardVersion;
  let ossuaryArrival: NecromanceSave['events']['outbox'][number] | undefined;
  let ossuaryLastClueEvent: NecromanceSave['events']['outbox'][number] | undefined;
  const ossuaryVisited = new Set<string>();
  const ossuaryClues = new Set<string>();
  let executionHallSortie = 0, executionHallPath: string[] = [], executionHallCleared = false, executionHallReturnedAfterClear = false;
  let executionHallBoardVersion = NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION as ExecutionHallBoardVersion;
  let executionHallArrival: NecromanceSave['events']['outbox'][number] | undefined;
  let executionHallLastKeyEvent: NecromanceSave['events']['outbox'][number] | undefined;
  let executionHallClearedResultId: string | undefined;
  const executionHallVisited = new Set<string>();
  const executionHallKeys = new Set<string>();
  return {
    activeArea, sortie, path, definitionAreas, boardVersion,
    seenStage4Board, seenBoardMajor, seenBoardVersion, returned, visitedBarracks,
    returnedFromBarracks, arrival, clues, visited, seen,
    accepted, completed, sluiceSortie, sluicePath, sluiceCleared,
    sluiceReturnedAfterClear, sluiceBoardVersion, sluiceArrival, sluiceVisited, guardhouseSortie,
    guardhousePath, guardhouseCleared, guardhouseReturnedAfterClear, guardhouseBoardVersion, guardhouseArrival,
    guardhouseVisited, bellTowerSortie, bellTowerPath, bellTowerCleared, bellTowerReturnedAfterClear,
    bellTowerBoardVersion, bellTowerArrival, bellTowerLastClueEvent, bellTowerLastKeyEvent, bellTowerVisited,
    bellTowerClues, bellTowerKeys, barracksSortie, barracksPath, barracksCleared,
    barracksReturnedAfterClear, barracksBoardVersion, barracksArrival, barracksLastClueEvent, barracksVisited,
    barracksClues, ossuarySortie, ossuaryPath, ossuaryCleared, ossuaryReturnedAfterClear,
    ossuaryBoardVersion, ossuaryArrival, ossuaryLastClueEvent, ossuaryVisited, ossuaryClues,
    executionHallSortie, executionHallPath, executionHallCleared, executionHallReturnedAfterClear, executionHallBoardVersion,
    executionHallArrival, executionHallLastKeyEvent, executionHallClearedResultId, executionHallVisited, executionHallKeys,
  };
}

type BoardProgress = ReturnType<typeof emptyBoardProgress>;
type BoardEvents = NecromanceSave['events']['outbox'];

// Keep the reducer identical for legacy reconstruction and incremental updates.
function reduceBoard(events: BoardEvents, previous = emptyBoardProgress()): BoardProgress {
  let {
    activeArea, sortie, path, definitionAreas, boardVersion,
    seenStage4Board, seenBoardMajor, seenBoardVersion, returned, visitedBarracks,
    returnedFromBarracks, arrival, clues, visited, seen,
    accepted, completed, sluiceSortie, sluicePath, sluiceCleared,
    sluiceReturnedAfterClear, sluiceBoardVersion, sluiceArrival, sluiceVisited, guardhouseSortie,
    guardhousePath, guardhouseCleared, guardhouseReturnedAfterClear, guardhouseBoardVersion, guardhouseArrival,
    guardhouseVisited, bellTowerSortie, bellTowerPath, bellTowerCleared, bellTowerReturnedAfterClear,
    bellTowerBoardVersion, bellTowerArrival, bellTowerLastClueEvent, bellTowerLastKeyEvent, bellTowerVisited,
    bellTowerClues, bellTowerKeys, barracksSortie, barracksPath, barracksCleared,
    barracksReturnedAfterClear, barracksBoardVersion, barracksArrival, barracksLastClueEvent, barracksVisited,
    barracksClues, ossuarySortie, ossuaryPath, ossuaryCleared, ossuaryReturnedAfterClear,
    ossuaryBoardVersion, ossuaryArrival, ossuaryLastClueEvent, ossuaryVisited, ossuaryClues,
    executionHallSortie, executionHallPath, executionHallCleared, executionHallReturnedAfterClear, executionHallBoardVersion,
    executionHallArrival, executionHallLastKeyEvent, executionHallClearedResultId, executionHallVisited, executionHallKeys,
  } = previous;
  const ensureDefinitionArea = (areaId: string, defaultBoardVersion: string): DefinitionAreaHistory => {
    let existing = definitionAreas[areaId];
    if (!existing) {
      existing = {
        sortie: 0,
        boardVersion: defaultBoardVersion,
        path: [],
        visited: new Set<string>(),
        arrival: undefined,
        cleared: false,
        returnedAfterClear: false,
        clearedResultId: undefined,
        clues: new Set<string>(),
        keys: new Set<string>(),
        lastClueEvent: undefined,
        lastKeyEvent: undefined,
      };
      definitionAreas[areaId] = existing;
    }
    return existing;
  };
  const recordSeenBoard = (areaId: OpeningAreaId, version: string) => {
    const major = parseBoardMajor(version);
    if (major > seenBoardMajor[areaId]) {
      seenBoardMajor[areaId] = major;
      seenBoardVersion[areaId] = version;
    }
  };
  for (const event of events) {
    if (event.kind === 'OPENING_BOARD_ENTERED') {
      const rawAreaId = typeof event.payload.areaId === 'string' ? event.payload.areaId : 'COLLAPSED_ROAD';
      activeArea = rawAreaId;
      if (isRegisteredDefinitionAreaId(rawAreaId)) {
        const defEntry = getRegisteredRegionArea(rawAreaId)!;
        const areaDef = defEntry.area;
        const entry = ensureDefinitionArea(rawAreaId, areaDef.boardVersion);
        const id = String(event.payload.tileId);
        if (id === areaDef.entryTileId) {
          entry.sortie++;
          entry.path = [];
          entry.keys.clear();
          entry.boardVersion = typeof event.payload.boardVersion === 'string'
            ? event.payload.boardVersion
            : areaDef.boardVersion;
        }
        entry.path.push(id);
        entry.visited.add(id);
        entry.arrival = event;
        if (typeof event.payload.clueId === 'string') {
          entry.clues.add(normalizeDefinitionAreaClueId(rawAreaId, event.payload.clueId));
          if (event.payload.discoveredClue) entry.lastClueEvent = event;
        }
        continue;
      }
      const areaId = rawAreaId as OpeningAreaId;
      if (areaId === 'OLD_SLUICE') {
        const id = event.payload.tileId as OldSluiceAnyTileId;
        if (id === Sluice.entryTileId) {
          sluiceSortie++;
          sluicePath = [];
          sluiceBoardVersion = isOldSluiceBoardVersion(event.payload.boardVersion)
            ? event.payload.boardVersion
            : NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION;
          recordSeenBoard('OLD_SLUICE', sluiceBoardVersion);
          if (sluiceBoardVersion === NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION) seenStage4Board = true;
        }
        sluicePath.push(id);
        sluiceVisited.add(id);
        sluiceArrival = event;
      } else if (areaId === 'OLD_TOWN_GUARDHOUSE') {
        const id = String(event.payload.tileId);
        if (id === Guardhouse.entryTileId) {
          guardhouseSortie++;
          guardhousePath = [];
          guardhouseBoardVersion = isOldTownGuardhouseBoardVersion(event.payload.boardVersion)
            ? event.payload.boardVersion
            : NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION;
          recordSeenBoard('OLD_TOWN_GUARDHOUSE', guardhouseBoardVersion);
        }
        guardhousePath.push(id);
        guardhouseVisited.add(id);
        guardhouseArrival = event;
      } else if (areaId === 'BELL_TOWER_RUINS') {
        const id = String(event.payload.tileId);
        if (id === BellTower.entryTileId) {
          bellTowerSortie++;
          bellTowerPath = [];
          bellTowerKeys.clear();
          bellTowerBoardVersion = isBellTowerRuinsBoardVersion(event.payload.boardVersion)
            ? event.payload.boardVersion
            : NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION;
          recordSeenBoard('BELL_TOWER_RUINS', bellTowerBoardVersion);
        }
        bellTowerPath.push(id);
        bellTowerVisited.add(id);
        bellTowerArrival = event;
        if (typeof event.payload.clueId === 'string') {
          bellTowerClues.add(event.payload.clueId);
          if (event.payload.discoveredClue) bellTowerLastClueEvent = event;
        }
      } else if (areaId === 'COLLAPSED_BARRACKS') {
        const id = String(event.payload.tileId);
        if (id === CollapsedBarracks.entryTileId) {
          barracksSortie++;
          barracksPath = [];
          barracksBoardVersion = isCollapsedBarracksBoardVersion(event.payload.boardVersion)
            ? event.payload.boardVersion
            : NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION;
          recordSeenBoard('COLLAPSED_BARRACKS', barracksBoardVersion);
        }
        barracksPath.push(id);
        barracksVisited.add(id);
        barracksArrival = event;
        if (typeof event.payload.clueId === 'string') {
          barracksClues.add(event.payload.clueId);
          if (event.payload.discoveredClue) barracksLastClueEvent = event;
        }
      } else if (areaId === 'INNER_OSSUARY') {
        const id = String(event.payload.tileId);
        if (id === InnerOssuary.entryTileId) {
          ossuarySortie++;
          ossuaryPath = [];
          ossuaryBoardVersion = isInnerOssuaryBoardVersion(event.payload.boardVersion)
            ? event.payload.boardVersion
            : NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION;
          recordSeenBoard('INNER_OSSUARY', ossuaryBoardVersion);
        }
        ossuaryPath.push(id);
        ossuaryVisited.add(id);
        ossuaryArrival = event;
        if (typeof event.payload.clueId === 'string') {
          ossuaryClues.add(event.payload.clueId);
          if (event.payload.discoveredClue) ossuaryLastClueEvent = event;
        }
      } else if (areaId === 'EXECUTION_HALL') {
        const id = String(event.payload.tileId);
        if (id === ExecutionHall.entryTileId) {
          executionHallSortie++;
          executionHallPath = [];
          executionHallKeys.clear();
          executionHallBoardVersion = isExecutionHallBoardVersion(event.payload.boardVersion)
            ? event.payload.boardVersion
            : NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION;
          recordSeenBoard('EXECUTION_HALL', executionHallBoardVersion);
        }
        executionHallPath.push(id);
        executionHallVisited.add(id);
        executionHallArrival = event;
      } else {
        const id = event.payload.tileId as OpeningBoardTileId;
        if (id === 'entry') {
          sortie++;
          path = [];
          boardVersion = isCollapsedRoadBoardVersion(event.payload.boardVersion)
            ? event.payload.boardVersion
            : NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION;
          recordSeenBoard('COLLAPSED_ROAD', boardVersion);
          if (boardVersion === NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION) seenStage4Board = true;
        }
        path.push(id);
        visited.add(id);
        arrival = event;
        if (id === Hunt.entryFrom) visitedBarracks = true;
        if (openingBoardTiles[id].clue) clues.add(id);
        seen.add(id + ':' + event.payload.observation);
      }
    } else if (event.kind === 'OPENING_BOARD_CLUE_FOUND' && event.payload.areaId === 'BELL_TOWER_RUINS') {
      if (typeof event.payload.clueId === 'string') {
        bellTowerClues.add(event.payload.clueId);
        bellTowerLastClueEvent = event;
      }
    } else if (event.kind === 'OPENING_BOARD_CLUE_FOUND' && event.payload.areaId === 'COLLAPSED_BARRACKS') {
      if (typeof event.payload.clueId === 'string') {
        barracksClues.add(event.payload.clueId);
        barracksLastClueEvent = event;
      }
    } else if (event.kind === 'OPENING_BOARD_CLUE_FOUND' && event.payload.areaId === 'INNER_OSSUARY') {
      if (typeof event.payload.clueId === 'string') {
        ossuaryClues.add(event.payload.clueId);
        ossuaryLastClueEvent = event;
      }
    } else if (event.kind === 'OPENING_BOARD_KEY_FOUND' && event.payload.areaId === 'BELL_TOWER_RUINS') {
      if (typeof event.payload.keyId === 'string') {
        bellTowerKeys.add(event.payload.keyId);
        bellTowerLastKeyEvent = event;
      }
    } else if (event.kind === 'OPENING_BOARD_KEY_FOUND' && event.payload.areaId === 'EXECUTION_HALL') {
      if (typeof event.payload.keyId === 'string') {
        executionHallKeys.add(event.payload.keyId);
        executionHallLastKeyEvent = event;
      }
    } else if (event.kind === 'OPENING_AREA_CLEARED' && event.payload.areaId === 'OLD_SLUICE') {
      sluiceCleared = true;
    } else if (event.kind === 'OPENING_AREA_CLEARED' && event.payload.areaId === 'OLD_TOWN_GUARDHOUSE') {
      guardhouseCleared = true;
    } else if (event.kind === 'OPENING_AREA_CLEARED' && event.payload.areaId === 'BELL_TOWER_RUINS') {
      bellTowerCleared = true;
    } else if (event.kind === 'OPENING_AREA_CLEARED' && event.payload.areaId === 'COLLAPSED_BARRACKS') {
      barracksCleared = true;
    } else if (event.kind === 'OPENING_AREA_CLEARED' && event.payload.areaId === 'INNER_OSSUARY') {
      ossuaryCleared = true;
    } else if (event.kind === 'OPENING_AREA_CLEARED' && event.payload.areaId === 'EXECUTION_HALL') {
      executionHallCleared = true;
      if (!executionHallClearedResultId && typeof event.payload.causeResultId === 'string') {
        executionHallClearedResultId = event.payload.causeResultId;
      }
    } else if (event.kind === 'OPENING_BOARD_CLUE_FOUND' && typeof event.payload.areaId === 'string' && isRegisteredDefinitionAreaId(event.payload.areaId)) {
      const areaDef = getRegisteredRegionArea(event.payload.areaId)!.area;
      const entry = ensureDefinitionArea(areaDef.areaId, areaDef.boardVersion);
      if (typeof event.payload.clueId === 'string') {
        entry.clues.add(normalizeDefinitionAreaClueId(areaDef.areaId, event.payload.clueId));
        entry.lastClueEvent = event;
      }
    } else if (event.kind === 'OPENING_BOARD_KEY_FOUND' && typeof event.payload.areaId === 'string' && isRegisteredDefinitionAreaId(event.payload.areaId)) {
      const areaDef = getRegisteredRegionArea(event.payload.areaId)!.area;
      const entry = ensureDefinitionArea(areaDef.areaId, areaDef.boardVersion);
      if (typeof event.payload.keyId === 'string') {
        entry.keys.add(event.payload.keyId);
        entry.lastKeyEvent = event;
      }
    } else if (event.kind === 'OPENING_AREA_CLEARED' && typeof event.payload.areaId === 'string' && isRegisteredDefinitionAreaId(event.payload.areaId)) {
      const areaDef = getRegisteredRegionArea(event.payload.areaId)!.area;
      const entry = ensureDefinitionArea(areaDef.areaId, areaDef.boardVersion);
      entry.cleared = true;
      if (!entry.clearedResultId && typeof event.payload.causeResultId === 'string') {
        entry.clearedResultId = event.payload.causeResultId;
      }
    } else if (event.kind === 'ROUTE_REACHED' && event.payload.destinationId === 'B0') {
      if (sortie > 0) returned = true;
      if (visitedBarracks) returnedFromBarracks = true;
      if (sluiceCleared) sluiceReturnedAfterClear = true;
      if (guardhouseCleared) guardhouseReturnedAfterClear = true;
      if (bellTowerCleared) bellTowerReturnedAfterClear = true;
      if (barracksCleared) barracksReturnedAfterClear = true;
      if (ossuaryCleared) ossuaryReturnedAfterClear = true;
      if (executionHallCleared) executionHallReturnedAfterClear = true;
      for (const entry of Object.values(definitionAreas)) {
        if (entry.cleared) entry.returnedAfterClear = true;
        entry.path = [];
        entry.keys.clear();
      }
      path = [];
      sluicePath = [];
      guardhousePath = [];
      bellTowerPath = [];
      barracksPath = [];
      ossuaryPath = [];
      executionHallPath = [];
      bellTowerKeys.clear();
      executionHallKeys.clear();
      activeArea = null;
    } else if (event.kind === 'ROUTE_RETREATED') {
      for (const entry of Object.values(definitionAreas)) {
        entry.path = [];
        entry.keys.clear();
      }
      path = [];
      sluicePath = [];
      guardhousePath = [];
      bellTowerPath = [];
      barracksPath = [];
      ossuaryPath = [];
      executionHallPath = [];
      bellTowerKeys.clear();
      executionHallKeys.clear();
      activeArea = null;
    } else if (event.kind === 'OPENING_REQUEST_ACCEPTED') {
      const requestId = String(event.payload.requestId);
      accepted.add(requestId);
      if (legacyStage4RequestIds.has(requestId)) seenStage4Board = true;
      const req = requestByIdMap.get(requestId);
      if (req) recordSeenBoard(req.areaId, req.boardVersion);
    } else if (event.kind === 'OPENING_REQUEST_COMPLETED') {
      const requestId = String(event.payload.requestId);
      completed.add(requestId);
      if (legacyStage4RequestIds.has(requestId)) seenStage4Board = true;
      const req = requestByIdMap.get(requestId);
      if (req) recordSeenBoard(req.areaId, req.boardVersion);
    }
  }
  return {
    activeArea, sortie, path, definitionAreas, boardVersion,
    seenStage4Board, seenBoardMajor, seenBoardVersion, returned, visitedBarracks,
    returnedFromBarracks, arrival, clues, visited, seen,
    accepted, completed, sluiceSortie, sluicePath, sluiceCleared,
    sluiceReturnedAfterClear, sluiceBoardVersion, sluiceArrival, sluiceVisited, guardhouseSortie,
    guardhousePath, guardhouseCleared, guardhouseReturnedAfterClear, guardhouseBoardVersion, guardhouseArrival,
    guardhouseVisited, bellTowerSortie, bellTowerPath, bellTowerCleared, bellTowerReturnedAfterClear,
    bellTowerBoardVersion, bellTowerArrival, bellTowerLastClueEvent, bellTowerLastKeyEvent, bellTowerVisited,
    bellTowerClues, bellTowerKeys, barracksSortie, barracksPath, barracksCleared,
    barracksReturnedAfterClear, barracksBoardVersion, barracksArrival, barracksLastClueEvent, barracksVisited,
    barracksClues, ossuarySortie, ossuaryPath, ossuaryCleared, ossuaryReturnedAfterClear,
    ossuaryBoardVersion, ossuaryArrival, ossuaryLastClueEvent, ossuaryVisited, ossuaryClues,
    executionHallSortie, executionHallPath, executionHallCleared, executionHallReturnedAfterClear, executionHallBoardVersion,
    executionHallArrival, executionHallLastKeyEvent, executionHallClearedResultId, executionHallVisited, executionHallKeys,
  };
}

function packBoard(progress: BoardProgress): Record<string, unknown> {
  return JSON.parse(JSON.stringify(progress, (_, value) => value instanceof Set ? { setValues: [...value] } : value));
}
function unpackBoard(board: Record<string, unknown>): BoardProgress {
  const unpacked = JSON.parse(
    JSON.stringify(board),
    (_, value) => Array.isArray(value?.setValues) ? new Set(value.setValues) : value,
  ) as BoardProgress;
  for (const [areaId, entry] of Object.entries(unpacked.definitionAreas ?? {})) {
    if (entry?.clues instanceof Set) {
      entry.clues = new Set([...entry.clues].map(id => normalizeDefinitionAreaClueId(areaId, id)));
    }
  }
  return unpacked;
}

export function rebuildOpeningProgress(events: BoardEvents) {
  const clearedAreas = new Set<string>();
  let collected = 0;
  for (const {kind, payload} of events) {
    if (kind === 'OPENING_AREA_CLEARED' && typeof payload.areaId === 'string') clearedAreas.add(payload.areaId);
    if (kind === 'OPENING_BOARD_SUPPLY_FOUND' && payload.item === 'MEDICINE') collected += Number(payload.quantity);
  }
  return { board: packBoard(reduceBoard(events)), clearedAreas: [...clearedAreas], collected };
}

export function advanceOpeningProgress(s: NecromanceSave, event: BoardEvents[number]) {
  const progress = s.openingProgress;
  if (!progress) return;
  const { kind, payload } = event;
  if (!kind.startsWith('OPENING_') && !kind.startsWith('ROUTE_')) return;
  progress.board = packBoard(reduceBoard([event], unpackBoard(progress.board)));
  if (kind === 'OPENING_AREA_CLEARED' && typeof payload.areaId === 'string' && !progress.clearedAreas.includes(payload.areaId)) {
    progress.clearedAreas.push(payload.areaId);
  }
  const contact = s.world?.contact;
  if (contact && kind === 'OPENING_BOARD_SUPPLY_FOUND' && payload.item === 'MEDICINE') {
    contact.collected = (contact.collected ?? 0) + Number(payload.quantity);
  }
}

function openingBoardHistory(s: NecromanceSave) {
  const {
    activeArea, sortie, path, definitionAreas, boardVersion,
    seenStage4Board, seenBoardMajor, seenBoardVersion, returned, visitedBarracks,
    returnedFromBarracks, arrival, clues, visited, seen,
    accepted, completed, sluiceSortie, sluicePath, sluiceCleared,
    sluiceReturnedAfterClear, sluiceBoardVersion, sluiceArrival, sluiceVisited, guardhouseSortie,
    guardhousePath, guardhouseCleared, guardhouseReturnedAfterClear, guardhouseBoardVersion, guardhouseArrival,
    guardhouseVisited, bellTowerSortie, bellTowerPath, bellTowerCleared, bellTowerReturnedAfterClear,
    bellTowerBoardVersion, bellTowerArrival, bellTowerLastClueEvent, bellTowerLastKeyEvent, bellTowerVisited,
    bellTowerClues, bellTowerKeys, barracksSortie, barracksPath, barracksCleared,
    barracksReturnedAfterClear, barracksBoardVersion, barracksArrival, barracksLastClueEvent, barracksVisited,
    barracksClues, ossuarySortie, ossuaryPath, ossuaryCleared, ossuaryReturnedAfterClear,
    ossuaryBoardVersion, ossuaryArrival, ossuaryLastClueEvent, ossuaryVisited, ossuaryClues,
    executionHallSortie, executionHallPath, executionHallCleared, executionHallReturnedAfterClear, executionHallBoardVersion,
    executionHallArrival, executionHallLastKeyEvent, executionHallClearedResultId, executionHallVisited, executionHallKeys,
  } = s.openingProgress ? unpackBoard(s.openingProgress.board) : reduceBoard(s.events.outbox);
  return {
    activeArea, sortie, boardVersion, seenStage4Board, seenBoardMajor, seenBoardVersion, path, clues, seen, visited, arrival, returned, returnedFromBarracks, accepted, completed,
    sluice: { sortie: sluiceSortie, boardVersion: sluiceBoardVersion, path: sluicePath, visited: sluiceVisited, arrival: sluiceArrival, cleared: sluiceCleared, returnedAfterClear: sluiceReturnedAfterClear, clues: new Set<string>(), keys: new Set<string>(), lastClueEvent: undefined, lastKeyEvent: undefined },
    guardhouse: { sortie: guardhouseSortie, boardVersion: guardhouseBoardVersion, path: guardhousePath, visited: guardhouseVisited, arrival: guardhouseArrival, cleared: guardhouseCleared, returnedAfterClear: guardhouseReturnedAfterClear, clues: new Set<string>(), keys: new Set<string>(), lastClueEvent: undefined, lastKeyEvent: undefined },
    bellTower: { sortie: bellTowerSortie, boardVersion: bellTowerBoardVersion, path: bellTowerPath, visited: bellTowerVisited, arrival: bellTowerArrival, cleared: bellTowerCleared, returnedAfterClear: bellTowerReturnedAfterClear, clues: bellTowerClues, keys: bellTowerKeys, lastClueEvent: bellTowerLastClueEvent, lastKeyEvent: bellTowerLastKeyEvent },
    collapsedBarracks: { sortie: barracksSortie, boardVersion: barracksBoardVersion, path: barracksPath, visited: barracksVisited, arrival: barracksArrival, cleared: barracksCleared, returnedAfterClear: barracksReturnedAfterClear, clues: barracksClues, keys: new Set<string>(), lastClueEvent: barracksLastClueEvent, lastKeyEvent: undefined },
    innerOssuary: { sortie: ossuarySortie, boardVersion: ossuaryBoardVersion, path: ossuaryPath, visited: ossuaryVisited, arrival: ossuaryArrival, cleared: ossuaryCleared, returnedAfterClear: ossuaryReturnedAfterClear, clues: ossuaryClues, keys: new Set<string>(), lastClueEvent: ossuaryLastClueEvent, lastKeyEvent: undefined },
    executionHall: { sortie: executionHallSortie, boardVersion: executionHallBoardVersion, path: executionHallPath, visited: executionHallVisited, arrival: executionHallArrival, cleared: executionHallCleared, returnedAfterClear: executionHallReturnedAfterClear, clearedResultId: executionHallClearedResultId, clues: new Set<string>(), keys: executionHallKeys, lastClueEvent: undefined, lastKeyEvent: executionHallLastKeyEvent },
    definitionAreas,
  };
}
type OpeningBoardHistory = ReturnType<typeof openingBoardHistory>;
export type OpeningRequestStatus = 'LOCKED' | 'AVAILABLE' | 'ACCEPTED' | 'COMPLETED';
export type OpeningRequestKind = 'RESCUE' | 'HUNT' | 'SIDEPATH' | 'ELITE_HUNT';
export interface OpeningRequestReward {
  readonly xp: number | null;
  readonly xpSource: 'COMPLETION' | 'BATTLE_VICTORY';
  readonly supply?: {
    readonly item: 'MEDICINE' | 'REMNANT';
    readonly quantity: number;
  };
}
export interface OpeningRequestEnemy {
  readonly label: string;
  readonly speciesId: string;
  readonly speciesName: string;
  readonly rank: 'NORMAL' | 'ELITE';
  readonly level: number;
}
export interface OpeningRequestChainLink {
  readonly id: string;
  readonly title: string;
  readonly status: OpeningRequestStatus | 'HIDDEN';
  readonly unlockConditionText?: string;
}
export interface OpeningRequestChain {
  readonly previous?: OpeningRequestChainLink;
  readonly next?: OpeningRequestChainLink;
  readonly isChainEnd: boolean;
}
export interface OpeningRequestView {
  readonly id: string;
  readonly kind: OpeningRequestKind;
  readonly title: string;
  readonly brief: string;
  readonly objectiveText: string;
  readonly completionText: string;
  readonly areaId: OpeningAreaId | (string & {});
  readonly areaLabel: string;
  readonly tileLabel: string;
  readonly approachLabel: string;
  readonly status: OpeningRequestStatus;
  readonly recommendedLevel: number;
  readonly reward: OpeningRequestReward;
  readonly enemy?: OpeningRequestEnemy;
  readonly unlockConditionText?: string;
  readonly destinationAvailable: boolean;
  readonly destinationUnlockText?: string;
  readonly chain?: OpeningRequestChain;
}

const requestByIdMap = new Map<string, OpeningBoardRequest>(
  openingBoardRequests.map(request => [request.id, request] as const),
);
const nextRequestByPreviousId = new Map<string, OpeningBoardRequest>();
for (const request of openingBoardRequests) {
  if ('requires' in request && 'previousRequest' in request.requires && request.requires.previousRequest) {
    const prevId = request.requires.previousRequest;
    if (nextRequestByPreviousId.has(prevId)) {
      throw new Error(`Duplicate successor for opening request ${prevId}: ${request.id}`);
    }
    nextRequestByPreviousId.set(prevId, request);
  }
}

interface OpeningRequestAreaDescriptor {
  readonly areaId: OpeningAreaId;
  readonly label: string;
  readonly tiles: Readonly<Record<string, { readonly label: string }>>;
  readonly isAreaEnabled: (s: NecromanceSave) => boolean;
  readonly sortie: (history: OpeningBoardHistory) => number;
  readonly boardVersion: (history: OpeningBoardHistory) => string;
  readonly path: (history: OpeningBoardHistory) => readonly string[];
  readonly destinationAccess: (s: NecromanceSave) => { readonly available: boolean; readonly unlockConditionText?: string };
}

const areaRequiresFactUnlockText: Readonly<Record<string, string>> = {
  NBO_FIRST_LOOP_RETURNED: '崩落街道を突破して帰還すると行ける',
};

function standardAreaDestinationAccess(
  s: NecromanceSave,
  areaLabel: string,
  requiresFact: string,
  prereqAreaLabel: string | undefined,
  getStatus: (save: NecromanceSave) => { readonly available: boolean },
): { readonly available: boolean; readonly unlockConditionText?: string } {
  if (getStatus(s).available) return { available: true };
  const unlockConditionText = !known(s, requiresFact)
    ? (areaRequiresFactUnlockText[requiresFact] ?? `${areaLabel}への道が開くと行ける`)
    : prereqAreaLabel
      ? `${prereqAreaLabel}を突破して帰還すると行ける`
      : `${areaLabel}へはまだ出発できない`;
  return { available: false, unlockConditionText };
}

const openingRequestAreas: Readonly<Record<OpeningAreaId, OpeningRequestAreaDescriptor>> = {
  COLLAPSED_ROAD: {
    areaId: 'COLLAPSED_ROAD',
    label: '崩落街道',
    tiles: openingBoardTiles,
    isAreaEnabled: () => true,
    sortie: history => history.sortie,
    boardVersion: history => history.boardVersion,
    path: history => history.path,
    destinationAccess: () => ({ available: true }),
  },
  OLD_SLUICE: {
    areaId: 'OLD_SLUICE',
    label: SluiceV3.label,
    tiles: SluiceV3.tiles,
    isAreaEnabled: hasOldSluiceArea,
    sortie: history => history.sluice.sortie,
    boardVersion: history => history.sluice.boardVersion,
    path: history => history.sluice.path,
    destinationAccess: s => standardAreaDestinationAccess(s, SluiceV3.label, Sluice.requiresFact, undefined, getNecromanceOldSluiceStatus),
  },
  OLD_TOWN_GUARDHOUSE: {
    areaId: 'OLD_TOWN_GUARDHOUSE',
    label: Guardhouse.label,
    tiles: Guardhouse.tiles,
    isAreaEnabled: hasOldTownGuardhouseArea,
    sortie: history => history.guardhouse.sortie,
    boardVersion: history => history.guardhouse.boardVersion,
    path: history => history.guardhouse.path,
    destinationAccess: s => standardAreaDestinationAccess(s, Guardhouse.label, Guardhouse.requiresFact, SluiceV3.label, getNecromanceOldTownGuardhouseStatus),
  },
  BELL_TOWER_RUINS: {
    areaId: 'BELL_TOWER_RUINS',
    label: BellTower.label,
    tiles: BellTower.tiles,
    isAreaEnabled: hasBellTowerRuinsArea,
    sortie: history => history.bellTower.sortie,
    boardVersion: history => history.bellTower.boardVersion,
    path: history => history.bellTower.path,
    destinationAccess: s => standardAreaDestinationAccess(s, BellTower.label, BellTower.requiresFact, Guardhouse.label, getNecromanceBellTowerRuinsStatus),
  },
  COLLAPSED_BARRACKS: {
    areaId: 'COLLAPSED_BARRACKS',
    label: CollapsedBarracks.label,
    tiles: CollapsedBarracks.tiles,
    isAreaEnabled: hasCollapsedBarracksArea,
    sortie: history => history.collapsedBarracks.sortie,
    boardVersion: history => history.collapsedBarracks.boardVersion,
    path: history => history.collapsedBarracks.path,
    destinationAccess: s => standardAreaDestinationAccess(s, CollapsedBarracks.label, CollapsedBarracks.requiresFact, BellTower.label, getNecromanceCollapsedBarracksStatus),
  },
  INNER_OSSUARY: {
    areaId: 'INNER_OSSUARY',
    label: InnerOssuary.label,
    tiles: InnerOssuary.tiles,
    isAreaEnabled: hasInnerOssuaryArea,
    sortie: history => history.innerOssuary.sortie,
    boardVersion: history => history.innerOssuary.boardVersion,
    path: history => history.innerOssuary.path,
    destinationAccess: s => standardAreaDestinationAccess(s, InnerOssuary.label, InnerOssuary.requiresFact, CollapsedBarracks.label, getNecromanceInnerOssuaryStatus),
  },
  EXECUTION_HALL: {
    areaId: 'EXECUTION_HALL',
    label: ExecutionHall.label,
    tiles: ExecutionHall.tiles,
    isAreaEnabled: hasExecutionHallArea,
    sortie: history => history.executionHall.sortie,
    boardVersion: history => history.executionHall.boardVersion,
    path: history => history.executionHall.path,
    destinationAccess: s => standardAreaDestinationAccess(s, ExecutionHall.label, ExecutionHall.requiresFact, InnerOssuary.label, getNecromanceExecutionHallStatus),
  },
};

function areaLabelForRequest(areaId: OpeningAreaId): string {
  return openingRequestAreas[areaId].label;
}

function areaSortieForRequest(history: OpeningBoardHistory, areaId: OpeningAreaId): number {
  return openingRequestAreas[areaId].sortie(history);
}

export function inspectOpeningRequestArea(s: NecromanceSave, areaId: OpeningAreaId) {
  const history = openingBoardHistory(s);
  const area = openingRequestAreas[areaId];
  return {
    areaId,
    label: area.label,
    enabled: area.isAreaEnabled(s),
    sortie: area.sortie(history),
    boardVersion: area.boardVersion(history),
    seenBoardMajor: history.seenBoardMajor[areaId],
    destinationAccess: area.destinationAccess(s),
  };
}

function evaluateOpeningRequestState(
  s: NecromanceSave,
  history: OpeningBoardHistory,
  request: OpeningBoardRequest,
): { status: OpeningRequestStatus; unlockConditionText?: string } | undefined {
  if (history.completed.has(request.id)) return { status: 'COMPLETED' };
  if (history.accepted.has(request.id)) return { status: 'ACCEPTED' };
  if (request.id === Rescue.id) {
    if (history.returned || Boolean(s.story?.results.NBO_RETURN)) return { status: 'AVAILABLE' };
    return { status: 'LOCKED', unlockConditionText: '拠点へ初めて帰ると受けられる' };
  }
  if (request.id === Hunt.id) {
    if (!hasBarracksHunt(s)) return undefined;
    if (history.returnedFromBarracks) return { status: 'AVAILABLE' };
    return { status: 'LOCKED', unlockConditionText: '兵舎跡から帰ると受けられる' };
  }
  if (!openingRequestAreas[request.areaId].isAreaEnabled(s)) return undefined;
  const reqs = 'requires' in request ? request.requires : undefined;
  const prevId = reqs && 'previousRequest' in reqs ? reqs.previousRequest : undefined;
  if (prevId && !history.completed.has(prevId)) return undefined;
  const isLegacyStage4 = legacyStage4RequestIds.has(request.id);
  if (!isLegacyStage4) {
    const reqMajor = parseBoardMajor(request.boardVersion);
    if (history.seenBoardMajor[request.areaId] < reqMajor) return undefined;
  }
  const minSortie = reqs && 'minSortie' in reqs ? reqs.minSortie : undefined;
  if (minSortie !== undefined) {
    const remaining = minSortie - areaSortieForRequest(history, request.areaId);
    if (remaining > 0) {
      return {
        status: 'LOCKED',
        unlockConditionText: `${areaLabelForRequest(request.areaId)}をあと${remaining}周すると受けられる`,
      };
    }
  }
  if (isLegacyStage4 && !history.seenStage4Board) {
    return {
      status: 'LOCKED',
      unlockConditionText: '拠点から崩落街道へ出直すと受けられる',
    };
  }
  return { status: 'AVAILABLE' };
}

function requestDestinationAccess(
  s: NecromanceSave,
  areaId: OpeningAreaId,
): { readonly available: boolean; readonly unlockConditionText?: string } {
  return openingRequestAreas[areaId].destinationAccess(s);
}

function requestKindFor(request: OpeningBoardRequest): OpeningRequestKind {
  if ('kind' in request) return request.kind;
  return request.id === Hunt.id ? 'HUNT' : 'RESCUE';
}

function requestRewardFor(s: NecromanceSave, request: OpeningBoardRequest): OpeningRequestReward {
  const supply = 'supply' in request ? { item: request.supply.item, quantity: request.supply.quantity } : undefined;
  if ('rewardXp' in request) {
    return { xp: request.rewardXp, xpSource: 'COMPLETION', ...(supply ? { supply } : {}) };
  }
  const xp = 'encounter' in request && hasNecromanceOpeningGrowth(s.rules.rulesetVersion)
    ? resolveOpeningGrowthReward(request.encounter.id, false)
    : null;
  return { xp, xpSource: 'BATTLE_VICTORY', ...(supply ? { supply } : {}) };
}

function requestEnemyFor(s: NecromanceSave, request: OpeningBoardRequest): OpeningRequestEnemy | undefined {
  if (!('encounter' in request)) return undefined;
  const enc = openingEncounterForSave(s, request.encounter.id);
  const speciesId = 'speciesId' in enc && typeof enc.speciesId === 'string' ? enc.speciesId : request.encounter.speciesId;
  const speciesName = Foundation.species(speciesId).skeletonDefinition.nameJa;
  const label = 'label' in enc && typeof enc.label === 'string' ? enc.label : speciesName;
  const level = 'level' in enc && typeof enc.level === 'number' ? enc.level : 1;
  return {
    label,
    speciesId,
    speciesName,
    rank: enc.rank,
    level,
  };
}

function requestChainFor(
  s: NecromanceSave,
  history: OpeningBoardHistory,
  request: OpeningBoardRequest,
): OpeningRequestChain | undefined {
  const reqs = 'requires' in request ? request.requires : undefined;
  const prevId = reqs && 'previousRequest' in reqs ? reqs.previousRequest : undefined;
  const prevDef = prevId ? requestByIdMap.get(prevId) : undefined;
  const rawNextDef = nextRequestByPreviousId.get(request.id);
  const nextDef = rawNextDef &&
    openingRequestAreas[rawNextDef.areaId].isAreaEnabled(s) &&
    (legacyStage4RequestIds.has(rawNextDef.id) || history.seenBoardMajor[rawNextDef.areaId] >= parseBoardMajor(rawNextDef.boardVersion))
    ? rawNextDef
    : undefined;
  if (!prevDef && !nextDef) return undefined;

  let previous: OpeningRequestChainLink | undefined;
  if (prevDef) {
    const prevEval = evaluateOpeningRequestState(s, history, prevDef);
    previous = {
      id: prevDef.id,
      title: prevDef.title,
      status: prevEval?.status ?? 'HIDDEN',
    };
  }

  let next: OpeningRequestChainLink | undefined;
  if (nextDef) {
    const nextEval = evaluateOpeningRequestState(s, history, nextDef);
    let unlockConditionText = nextEval?.unlockConditionText;
    if (!nextEval) {
      const nextReqs = 'requires' in nextDef ? nextDef.requires : undefined;
      const nextMinSortie = nextReqs && 'minSortie' in nextReqs ? nextReqs.minSortie : undefined;
      const remaining = nextMinSortie !== undefined ? nextMinSortie - areaSortieForRequest(history, nextDef.areaId) : 0;
      unlockConditionText = remaining > 0
        ? `${request.title}を終え、${areaLabelForRequest(nextDef.areaId)}をあと${remaining}周すると受けられる`
        : `${request.title}を終えると受けられる`;
    }
    next = {
      id: nextDef.id,
      title: nextDef.title,
      status: nextEval?.status ?? 'HIDDEN',
      ...(unlockConditionText ? { unlockConditionText } : {}),
    };
  }

  return {
    ...(previous ? { previous } : {}),
    ...(next ? { next } : {}),
    isChainEnd: Boolean(prevDef && !nextDef),
  };
}

// minSortie is the sortie number from which the quest can be played
// (design: "2周目以上" means playable on the second sortie). The sortie
// counter increments when the entry tile is stepped on, so at base the
// relevant number is the upcoming sortie, not the completed count.
function definitionQuestSortieForAcceptance(
  s: NecromanceSave,
  history: OpeningBoardHistory,
  areaId: string,
): number {
  const completedSorties = history.definitionAreas[areaId]?.sortie ?? 0;
  const atBase = s.expedition.siteId === 'B0' && !s.campaign?.active;
  return completedSorties + (atBase ? 1 : 0);
}

function evaluateDefinitionQuestState(
  s: NecromanceSave,
  history: OpeningBoardHistory,
  quest: QuestDefinition,
): { status: OpeningRequestStatus; unlockConditionText?: string } | undefined {
  if (history.completed.has(quest.id)) return { status: 'COMPLETED' };
  if (history.accepted.has(quest.id)) return { status: 'ACCEPTED' };
  if (!isDefinitionAreaEnabledForVersion(quest.areaId, s.rules.rulesetVersion)) return undefined;
  const areaEntry = getRegisteredRegionArea(quest.areaId);
  if (!areaEntry || !isDefinitionRegionUnlocked(s, areaEntry.region.regionId)) return undefined;
  const { previousRequest, afterAreaClear, minSortie } = quest.requires;
  if (previousRequest && !history.completed.has(previousRequest)) return undefined;
  if (afterAreaClear && !history.definitionAreas[afterAreaClear]?.returnedAfterClear) {
    const clearAreaLabel = getRegisteredRegionArea(afterAreaClear)?.area.label ?? afterAreaClear;
    return {
      status: 'LOCKED',
      unlockConditionText: `${clearAreaLabel}を突破して拠点へ帰ると受けられる`,
    };
  }
  if (minSortie !== undefined) {
    const remaining = minSortie - definitionQuestSortieForAcceptance(s, history, quest.areaId);
    if (remaining > 0) {
      return {
        status: 'LOCKED',
        unlockConditionText: `${areaEntry.area.label}をあと${remaining}周すると受けられる`,
      };
    }
  }
  return { status: 'AVAILABLE' };
}

function definitionQuestChainFor(
  s: NecromanceSave,
  history: OpeningBoardHistory,
  quest: QuestDefinition,
  regionQuests: readonly QuestDefinition[],
): OpeningRequestChain | undefined {
  const prevDef = quest.requires.previousRequest
    ? regionQuests.find(q => q.id === quest.requires.previousRequest)
    : undefined;
  const rawNextDef = regionQuests.find(q => q.requires.previousRequest === quest.id);
  const nextDef = rawNextDef && isDefinitionAreaEnabledForVersion(rawNextDef.areaId, s.rules.rulesetVersion)
    ? rawNextDef
    : undefined;
  if (!prevDef && !nextDef) return undefined;

  let previous: OpeningRequestChainLink | undefined;
  if (prevDef) {
    const prevEval = evaluateDefinitionQuestState(s, history, prevDef);
    previous = {
      id: prevDef.id,
      title: prevDef.title,
      status: prevEval?.status ?? 'HIDDEN',
    };
  }

  let next: OpeningRequestChainLink | undefined;
  if (nextDef) {
    const nextEval = evaluateDefinitionQuestState(s, history, nextDef);
    let unlockConditionText = nextEval?.unlockConditionText;
    if (!nextEval) {
      const nextAreaEntry = getRegisteredRegionArea(nextDef.areaId);
      const nextAreaLabel = nextAreaEntry?.area.label ?? nextDef.areaId;
      const remaining = nextDef.requires.minSortie !== undefined
        ? nextDef.requires.minSortie - definitionQuestSortieForAcceptance(s, history, nextDef.areaId)
        : 0;
      unlockConditionText = remaining > 0
        ? `${quest.title}を終え、${nextAreaLabel}をあと${remaining}周すると受けられる`
        : `${quest.title}を終えると受けられる`;
    }
    next = {
      id: nextDef.id,
      title: nextDef.title,
      status: nextEval?.status ?? 'HIDDEN',
      ...(unlockConditionText ? { unlockConditionText } : {}),
    };
  }

  return {
    ...(previous ? { previous } : {}),
    ...(next ? { next } : {}),
    isChainEnd: Boolean(prevDef && !nextDef),
  };
}

export function getNecromanceOpeningRequests(s: NecromanceSave): readonly OpeningRequestView[] {
  if (!hasNecromanceOpeningFlow(s)) return [];
  const history = openingBoardHistory(s);
  const out: OpeningRequestView[] = [];
  for (const request of openingBoardRequests) {
    const evaluated = evaluateOpeningRequestState(s, history, request);
    if (!evaluated) continue;
    const { id, title, brief, objectiveText, completionText, areaId, recommendedLevel } = request;
    const areaLabel = areaLabelForRequest(areaId);
    const approachLabel = openingRequestAreas[areaId].tiles[request.entryFrom]?.label
      ?? requestTileLabelById.get(request.entryFrom)
      ?? request.entryFrom;
    const enemy = requestEnemyFor(s, request);
    const destinationAccess = requestDestinationAccess(s, areaId);
    const chain = requestChainFor(s, history, request);
    out.push({
      id,
      kind: requestKindFor(request),
      title,
      brief,
      objectiveText,
      completionText,
      areaId,
      areaLabel,
      tileLabel: request.tile.label,
      approachLabel,
      status: evaluated.status,
      recommendedLevel,
      reward: requestRewardFor(s, request),
      ...(enemy ? { enemy } : {}),
      ...(evaluated.unlockConditionText ? { unlockConditionText: evaluated.unlockConditionText } : {}),
      destinationAvailable: destinationAccess.available,
      ...(destinationAccess.unlockConditionText ? { destinationUnlockText: destinationAccess.unlockConditionText } : {}),
      ...(chain ? { chain } : {}),
    });
  }
  const allowedDefinitionQuestIds = enabledDefinitionQuestIdsForVersion(s.rules.rulesetVersion);
  if (allowedDefinitionQuestIds.size > 0) {
    for (const regionEntry of getRegisteredRegions()) {
      const versionRegionQuests = regionEntry.quests.filter(q => allowedDefinitionQuestIds.has(q.id));
      for (const quest of versionRegionQuests) {
        const evaluated = evaluateDefinitionQuestState(s, history, quest);
        if (!evaluated) continue;
        const areaEntry = getRegisteredRegionArea(quest.areaId);
        if (!areaEntry) continue;
        const { region, skeleton, area } = areaEntry;
        const approachLabel = area.tiles.find(t => t.id === quest.entryFrom)?.label ?? quest.entryFrom;
        const areaStatus = getDefinitionRegionAreaStatus(s, region.regionId, area.areaId);
        const prevAreaLabel = skeleton.requiresAreaClear
          ? (getRegisteredRegionArea(skeleton.requiresAreaClear)?.area.label ?? skeleton.requiresAreaClear)
          : undefined;
        const destinationUnlockText = areaStatus.available
          ? undefined
          : prevAreaLabel
            ? `${prevAreaLabel}を突破すると行ける`
            : `${area.label}への道が開くと行ける`;
        const enemy: OpeningRequestEnemy | undefined = quest.encounter ? (() => {
          const speciesId = quest.encounter.speciesId ?? 'NRS_SHELL';
          const speciesName = Foundation.species(speciesId).skeletonDefinition.nameJa;
          return {
            label: quest.encounter.label,
            speciesId,
            speciesName,
            rank: quest.encounter.rank,
            level: quest.encounter.level,
          };
        })() : undefined;
        const chain = definitionQuestChainFor(s, history, quest, versionRegionQuests);
        out.push({
          id: quest.id,
          kind: quest.kind,
          title: quest.title,
          brief: quest.brief,
          objectiveText: quest.objectiveText,
          completionText: quest.completionText,
          areaId: quest.areaId,
          areaLabel: area.label,
          tileLabel: quest.tile.label,
          approachLabel,
          status: evaluated.status,
          recommendedLevel: quest.recommendedLevel,
          reward: {
            xp: quest.rewardXp,
            xpSource: 'COMPLETION',
            ...(quest.supply ? { supply: { item: quest.supply.item, quantity: quest.supply.quantity } } : {}),
          },
          ...(enemy ? { enemy } : {}),
          ...(evaluated.unlockConditionText ? { unlockConditionText: evaluated.unlockConditionText } : {}),
          destinationAvailable: areaStatus.available,
          ...(destinationUnlockText ? { destinationUnlockText } : {}),
          ...(chain ? { chain } : {}),
        });
      }
    }
  }
  return out;
}
export function getNecromanceOpeningRequest(s: NecromanceSave) {
  const rescue = getNecromanceOpeningRequests(s).find(request => request.id === Rescue.id);
  if (!rescue || rescue.status === 'LOCKED') return undefined;
  const { title, tileLabel, approachLabel, status } = rescue;
  return { id: Rescue.id, title, tileLabel, approachLabel, status } as const;
}
function guardianGate(s: NecromanceSave, history: OpeningBoardHistory, candidate?: OpeningBalanceCandidate) {
  const editionGate = openingBalanceForRegionEdition(s.rules.rulesetVersion)?.guardianGate;
  if (editionGate && 'recommendedLevel' in editionGate) {
    return {
      requiredClues: editionGate.requiredClues,
      unlocked: history.clues.size >= editionGate.requiredClues || history.visited.has('deepest'),
      recommendedLevel: editionGate.recommendedLevel,
    };
  }
  const comparison = candidate?.diff.guardianGate && s.receipts.initial.rulesetVersion === NECROMANCE_OPENING_BALANCED_VERSION;
  const adopted = hasNecromanceGuardianGate(s.rules.rulesetVersion);
  const definition = adopted || comparison ? openingBalanceGuardianGateDefinition.guardianGate : undefined;
  const requiredClues = definition?.requiredClues ?? necromanceOpeningBoardRules.requiredClues;
  const { level, xp } = s.progression.hero;
  const cumulativeXp = CardinalProgressionRules.cumulativeXp(level) + xp;
  const unlocked = history.clues.size >= requiredClues && (!definition || cumulativeXp >= definition.requiredXp);
  const growthGate = adopted && definition ? { cumulativeXp, requiredXp: definition.requiredXp } : undefined;
  return { requiredClues, unlocked, growthGate };
}
const showRequestTile = (history: OpeningBoardHistory, request: OpeningBoardRequest) => {
  const area = openingRequestAreas[request.areaId];
  const reqMajor = parseBoardMajor(request.boardVersion);
  const curMajor = parseBoardMajor(area.boardVersion(history));
  if (curMajor < reqMajor) return false;
  return history.accepted.has(request.id) &&
    (!history.completed.has(request.id) || area.path(history).includes(request.tileId));
};
function boardNext(history: OpeningBoardHistory, id: OpeningBoardTileId, victoryExit: boolean, unlocked: boolean): OpeningBoardTileId[] {
  if (id === 'deepest' && victoryExit) return [Flow.victoryExit];
  const next = openingBoardTiles[id].next.filter(tileId => tileId !== 'deepest' || unlocked);
  for (const request of roadRequests) if (id === request.entryFrom && showRequestTile(history, request)) next.push(request.tileId as OpeningBoardTileId);
  return next;
}
const canLeaveDeepest = (s: NecromanceSave) => hasNecromanceOpeningFlow(s) && known(s, 'NBO_PASSAGE_CONFIRMED');
const discoveryEvents: Partial<Record<OpeningBoardTileId, OpeningDistrictEvent>> = Discovery.events;
const discoverySupplies: Partial<Record<OpeningBoardTileId, typeof Discovery.supplies[keyof typeof Discovery.supplies]>> = Discovery.supplies;
function roadRequestEvent(id: OpeningBoardTileId): OpeningDistrictEvent | undefined {
  const req = requestByTile.get(id);
  if (!req || req.areaId !== 'COLLAPSED_ROAD') return undefined;
  if ('treasureTileId' in req) {
    return id === req.treasureTileId ? req.treasureEvent : req.sidePathEvent;
  }
  return undefined;
}
function roadRequestSupply(id: OpeningBoardTileId) {
  const req = requestByTile.get(id);
  if (req && req.areaId === 'COLLAPSED_ROAD' && 'treasureTileId' in req && id === req.treasureTileId) {
    return req.supply;
  }
  return undefined;
}
const boardEvent = (history: OpeningBoardHistory, id: OpeningBoardTileId, persistent: boolean) =>
  roadRequestEvent(id) ?? (persistent ? discoveryEvents[id] : openingBoardTiles[id].events?.[(history.sortie + 1) % 2]);
const boardObservation = (id: OpeningBoardTileId, event: ReturnType<typeof boardEvent>) =>
  event ? (event.kind === 'BATTLE' ? event.encounterId : event.label) : id;
type OpeningBoardEventKind = NonNullable<ReturnType<typeof boardEvent>>['kind'] | 'ENTRY' | 'REFUGE' | 'EXIT' | 'RESCUE';
const boardKind = (id: OpeningBoardTileId, event: ReturnType<typeof boardEvent>): OpeningBoardEventKind => {
  if (event?.kind) return event.kind;
  if (id === Rescue.tileId) return 'RESCUE';
  if (id === Hunt.tileId || id === 'road_elite_lair' || id === 'deepest' || id === 'wolf') return 'BATTLE';
  if (id === 'refuge') return 'REFUGE';
  if (id === 'exit') return 'EXIT';
  return 'ENTRY';
};
type StandardAreaTileUnlock =
  | { readonly kind: 'KEY'; readonly keyId: string }
  | { readonly kind: 'CLUES'; readonly count: number };
type StandardAreaTile = {
  label: string;
  siteId: OpeningSiteId;
  row: number;
  x: number;
  next: readonly string[];
  grantsClue?: string;
  requiredBattle?: boolean;
  grantsKey?: string;
  unlockCondition?: StandardAreaTileUnlock;
};
type StandardAreaTileMap = Readonly<Record<string, StandardAreaTile>>;
type StandardAreaEventMap = Partial<Record<string, OpeningDistrictEvent>>;
type StandardAreaSupplyMap = Partial<Record<string, { readonly item: 'REMNANT' | 'MEDICINE'; readonly quantity: number }>>;
type StandardAreaRules = {
  id: string;
  label: string;
  entrySiteId: OpeningSiteId;
  entryTileId: string;
  exitTileId: string;
  bossTileId: string;
  depthDoor?: string;
  requiredClues?: number;
  clueLabels?: Readonly<Record<string, string>>;
  keyLabels?: Readonly<Record<string, string>>;
  tiles: StandardAreaTileMap;
  events: StandardAreaEventMap;
  supplies: StandardAreaSupplyMap;
};
function sluiceRules(boardVersion: OldSluiceBoardVersion, legacyPreVariety = false): StandardAreaRules {
  const rules = legacyPreVariety
    ? (boardVersion === NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION ? LegacySluice : LegacySluiceV2)
    : oldSluiceAreaRulesFor(boardVersion);
  const legacyV3 = legacyPreVariety && boardVersion === NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION;
  const baseEvents = (legacyV3
    ? {
        ...rules.events,
        sluice_elite_nest: SluiceV3.events.sluice_elite_nest,
        sluice_side_path: SluiceV3.events.sluice_side_path,
        sluice_side_treasure: SluiceV3.events.sluice_side_treasure,
      }
    : rules.events) as StandardAreaEventMap;
  const baseSupplies = (legacyV3
    ? {
        ...rules.supplies,
        sluice_side_treasure: SluiceV3.supplies.sluice_side_treasure,
      }
    : rules.supplies) as StandardAreaSupplyMap;
  const merged = legacyPreVariety
    ? { events: baseEvents, supplies: baseSupplies }
    : mergeRequestAreaEventsAndSupplies(rules.id, boardVersion, baseEvents, baseSupplies);
  return {
    id: rules.id,
    label: rules.label,
    entrySiteId: rules.entrySiteId,
    entryTileId: rules.entryTileId,
    exitTileId: rules.exitTileId,
    bossTileId: rules.bossTileId,
    tiles: rules.tiles as StandardAreaTileMap,
    events: merged.events,
    supplies: merged.supplies,
  };
}
function mergeRequestAreaEventsAndSupplies(
  areaId: StandardAreaRules['id'],
  boardVersion: string,
  baseEvents: StandardAreaEventMap,
  baseSupplies: StandardAreaSupplyMap,
): { events: StandardAreaEventMap; supplies: StandardAreaSupplyMap } {
  const curMajor = parseBoardMajor(boardVersion);
  const matching = openingBoardRequests.filter(req => req.areaId === areaId && curMajor >= parseBoardMajor(req.boardVersion));
  if (matching.length === 0) return { events: baseEvents, supplies: baseSupplies };
  const events: Record<string, OpeningDistrictEvent | undefined> = { ...baseEvents };
  const supplies: Record<string, { readonly item: 'REMNANT' | 'MEDICINE'; readonly quantity: number } | undefined> = { ...baseSupplies };
  for (const req of matching) {
    if ('treasureTileId' in req) {
      events[req.tileId] = req.sidePathEvent;
      events[req.treasureTileId] = req.treasureEvent;
      supplies[req.treasureTileId] = req.supply;
    } else if ('encounter' in req) {
      events[req.tileId] = { kind: 'BATTLE', encounterId: req.encounter.id } as OpeningDistrictEvent;
    }
  }
  return { events: events as StandardAreaEventMap, supplies: supplies as StandardAreaSupplyMap };
}
function guardhouseRules(boardVersion: OldTownGuardhouseBoardVersion, legacyPreVariety = false): StandardAreaRules {
  const rules = legacyPreVariety ? LegacyGuardhouse : oldTownGuardhouseAreaRulesFor(boardVersion);
  const merged = mergeRequestAreaEventsAndSupplies(
    rules.id,
    boardVersion,
    rules.events as StandardAreaEventMap,
    rules.supplies as StandardAreaSupplyMap,
  );
  return {
    id: rules.id,
    label: rules.label,
    entrySiteId: rules.entrySiteId,
    entryTileId: rules.entryTileId,
    exitTileId: rules.exitTileId,
    bossTileId: rules.bossTileId,
    tiles: rules.tiles as StandardAreaTileMap,
    events: merged.events,
    supplies: merged.supplies,
  };
}
function bellTowerRules(boardVersion: BellTowerRuinsBoardVersion, legacyPreVariety = false): StandardAreaRules {
  const rules = legacyPreVariety ? LegacyBellTower : bellTowerRuinsAreaRulesFor(boardVersion);
  const merged = mergeRequestAreaEventsAndSupplies(
    rules.id,
    boardVersion,
    rules.events as StandardAreaEventMap,
    rules.supplies as StandardAreaSupplyMap,
  );
  return {
    id: rules.id,
    label: rules.label,
    entrySiteId: rules.entrySiteId,
    entryTileId: rules.entryTileId,
    exitTileId: rules.exitTileId,
    bossTileId: rules.bossTileId,
    requiredClues: rules.requiredClues,
    clueLabels: rules.clueLabels,
    keyLabels: rules.keyLabels,
    tiles: rules.tiles as StandardAreaTileMap,
    events: merged.events,
    supplies: merged.supplies,
  };
}
function collapsedBarracksRules(boardVersion: CollapsedBarracksBoardVersion): StandardAreaRules {
  const rules = collapsedBarracksAreaRulesFor(boardVersion);
  const merged = mergeRequestAreaEventsAndSupplies(
    rules.id,
    boardVersion,
    rules.events as StandardAreaEventMap,
    rules.supplies as StandardAreaSupplyMap,
  );
  return {
    id: rules.id,
    label: rules.label,
    entrySiteId: rules.entrySiteId,
    entryTileId: rules.entryTileId,
    exitTileId: rules.exitTileId,
    bossTileId: rules.bossTileId,
    requiredClues: rules.requiredClues,
    clueLabels: rules.clueLabels,
    tiles: rules.tiles as StandardAreaTileMap,
    events: merged.events,
    supplies: merged.supplies,
  };
}
function innerOssuaryRules(boardVersion: InnerOssuaryBoardVersion): StandardAreaRules {
  const rules = innerOssuaryAreaRulesFor(boardVersion);
  const merged = mergeRequestAreaEventsAndSupplies(
    rules.id,
    boardVersion,
    rules.events as StandardAreaEventMap,
    rules.supplies as StandardAreaSupplyMap,
  );
  return {
    id: rules.id,
    label: rules.label,
    entrySiteId: rules.entrySiteId,
    entryTileId: rules.entryTileId,
    exitTileId: rules.exitTileId,
    bossTileId: rules.bossTileId,
    requiredClues: rules.requiredClues,
    clueLabels: rules.clueLabels,
    tiles: rules.tiles as StandardAreaTileMap,
    events: merged.events,
    supplies: merged.supplies,
  };
}
function executionHallRules(boardVersion: ExecutionHallBoardVersion): StandardAreaRules {
  const rules = executionHallAreaRulesFor(boardVersion);
  const merged = mergeRequestAreaEventsAndSupplies(
    rules.id,
    boardVersion,
    rules.events as StandardAreaEventMap,
    rules.supplies as StandardAreaSupplyMap,
  );
  return {
    id: rules.id,
    label: rules.label,
    entrySiteId: rules.entrySiteId,
    entryTileId: rules.entryTileId,
    exitTileId: rules.exitTileId,
    bossTileId: rules.bossTileId,
    requiredClues: rules.requiredClues,
    keyLabels: rules.keyLabels,
    tiles: rules.tiles as StandardAreaTileMap,
    events: merged.events,
    supplies: merged.supplies,
  };
}
function isStandardTileUnlocked(
  tile: StandardAreaTile | undefined,
  heldKeys: ReadonlySet<string>,
  heldClues: ReadonlySet<string>,
): boolean {
  const cond = tile?.unlockCondition;
  if (!cond) return true;
  if (cond.kind === 'KEY') return heldKeys.has(cond.keyId);
  if (cond.kind === 'CLUES') return heldClues.size >= cond.count;
  return true;
}
function activeStandardAreaRequests(
  rulesId: StandardAreaRules['id'],
  boardVersion: string,
  history?: OpeningBoardHistory,
  rulesetVersion?: string,
): readonly (OpeningBoardRequest | QuestDefinition)[] {
  if (!history) return [];
  const curMajor = parseBoardMajor(boardVersion);
  if (isRegisteredDefinitionAreaId(rulesId)) {
    if (!rulesetVersion) return [];
    const areaPath = history.definitionAreas[rulesId]?.path ?? [];
    return getRegisteredRegionQuests(undefined, rulesetVersion).filter(quest =>
      quest.areaId === rulesId &&
      curMajor >= parseBoardMajor(quest.areaBoardVersion) &&
      history.accepted.has(quest.id) &&
      (!history.completed.has(quest.id) || areaPath.includes(quest.tileId)),
    );
  }
  return openingBoardRequests.filter(request =>
    request.areaId === rulesId &&
    curMajor >= parseBoardMajor(request.boardVersion) &&
    showRequestTile(history, request),
  );
}
function effectiveStandardAreaTiles(
  rules: StandardAreaRules,
  activeRequests: readonly (OpeningBoardRequest | QuestDefinition)[],
  rulesetVersion?: string,
): StandardAreaTileMap {
  const activeRequestIds = new Set(activeRequests.map(req => req.id));
  const merged: Record<string, StandardAreaTile> = {};
  for (const [id, tile] of Object.entries(rules.tiles)) {
    const reqForTile = requestByTile.get(id) ?? getRegisteredQuestByTile(id, rulesetVersion);
    if (reqForTile && !activeRequestIds.has(reqForTile.id)) continue;
    const filteredNext = tile.next.filter(nextId => {
      const nextReq = requestByTile.get(nextId) ?? getRegisteredQuestByTile(nextId, rulesetVersion);
      return !nextReq || activeRequestIds.has(nextReq.id);
    });
    const addedNext = activeRequests
      .filter(req => req.entryFrom === id && !filteredNext.includes(req.tileId))
      .map(req => req.tileId);
    merged[id] = (addedNext.length || filteredNext.length !== tile.next.length)
      ? { ...tile, next: [...filteredNext, ...addedNext] }
      : tile;
  }
  for (const req of activeRequests) {
    if (!Object.hasOwn(merged, req.tileId)) {
      merged[req.tileId] = req.tile as StandardAreaTile;
    }
    if ('treasureTileId' in req && req.treasureTileId && req.treasureTile && !Object.hasOwn(merged, req.treasureTileId)) {
      merged[req.treasureTileId] = req.treasureTile as StandardAreaTile;
    }
  }
  return merged;
}
function standardAreaBoardNext(
  rules: StandardAreaRules,
  id: string,
  bossDefeated: boolean,
  heldKeys: ReadonlySet<string>,
  heldClues: ReadonlySet<string>,
  tileMap: StandardAreaTileMap = rules.tiles,
): string[] {
  if (id === rules.bossTileId && bossDefeated) return [rules.exitTileId, ...(rules.depthDoor ? [rules.depthDoor] : [])];
  return (tileMap[id]?.next ?? []).filter(nextId => isStandardTileUnlocked(tileMap[nextId], heldKeys, heldClues));
}
const standardAreaKind = (rules: StandardAreaRules, id: string, event: OpeningDistrictEvent | undefined): OpeningBoardEventKind =>
  event?.kind ?? (id === rules.entryTileId ? 'ENTRY' : id === rules.exitTileId ? 'EXIT' : 'BATTLE');

export function getNecromanceOldSluiceStatus(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) {
    return { available: false, visited: false, cleared: false, active: false, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION as OldSluiceBoardVersion, exploredCount: 0, totalCount: Object.keys(SluiceV2.tiles).length };
  }
  const history = openingBoardHistory(s);
  const active = history.activeArea === 'OLD_SLUICE' && history.sluice.path.length > 0;
  const boardVersion = active ? history.sluice.boardVersion : (history.sluice.sortie > 0 ? history.sluice.boardVersion : defaultOldSluiceBoardVersion(s));
  const rules = sluiceRules(boardVersion, isLegacyPreMonsterVarietySave(s));
  const tileIds = Object.keys(rules.tiles).filter(id => !requestByTile.has(id));
  const exploredCount = tileIds.filter(id => history.sluice.visited.has(id as OldSluiceAnyTileId)).length;
  return {
    available: hasOldSluiceArea(s) && known(s, Sluice.requiresFact),
    visited: history.sluice.sortie > 0,
    cleared: history.sluice.cleared,
    active,
    boardVersion,
    exploredCount,
    totalCount: tileIds.length,
  };
}

export function getNecromanceOldTownGuardhouseStatus(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) {
    return { available: false, visited: false, cleared: false, active: false, boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION as OldTownGuardhouseBoardVersion, exploredCount: 0, totalCount: Object.keys(Guardhouse.tiles).length };
  }
  const history = openingBoardHistory(s);
  const active = history.activeArea === 'OLD_TOWN_GUARDHOUSE' && history.guardhouse.path.length > 0;
  const boardVersion = active ? history.guardhouse.boardVersion : (history.guardhouse.sortie > 0 ? history.guardhouse.boardVersion : defaultOldTownGuardhouseBoardVersion(s));
  const rules = guardhouseRules(boardVersion, isLegacyPreMonsterVarietySave(s));
  const tileIds = Object.keys(rules.tiles).filter(id => !requestByTile.has(id));
  const exploredCount = tileIds.filter(id => history.guardhouse.visited.has(id as OldTownGuardhouseTileId)).length;
  return {
    available: hasOldTownGuardhouseArea(s) && known(s, Guardhouse.requiresFact) && history.sluice.returnedAfterClear,
    visited: history.guardhouse.sortie > 0,
    cleared: history.guardhouse.cleared,
    active,
    boardVersion,
    exploredCount,
    totalCount: tileIds.length,
  };
}

export function getNecromanceBellTowerRuinsStatus(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) {
    return {
      available: false, visited: false, cleared: false, returnedAfterClear: false, active: false,
      boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION as BellTowerRuinsBoardVersion,
      exploredCount: 0, totalCount: Object.keys(BellTower.tiles).length,
      cluesCount: 0, requiredClues: BellTower.requiredClues,
    };
  }
  const history = openingBoardHistory(s);
  const active = history.activeArea === 'BELL_TOWER_RUINS' && history.bellTower.path.length > 0;
  const boardVersion = active ? history.bellTower.boardVersion : (history.bellTower.sortie > 0 ? history.bellTower.boardVersion : defaultBellTowerRuinsBoardVersion(s));
  const rules = bellTowerRules(boardVersion, isLegacyPreMonsterVarietySave(s));
  const tileIds = Object.keys(rules.tiles).filter(id => !requestByTile.has(id));
  const exploredCount = tileIds.filter(id => history.bellTower.visited.has(id as BellTowerRuinsTileId)).length;
  return {
    available: hasBellTowerRuinsArea(s) && known(s, BellTower.requiresFact) && history.guardhouse.returnedAfterClear,
    visited: history.bellTower.sortie > 0,
    cleared: history.bellTower.cleared,
    returnedAfterClear: history.bellTower.returnedAfterClear,
    active,
    boardVersion,
    exploredCount,
    totalCount: tileIds.length,
    cluesCount: history.bellTower.clues.size,
    requiredClues: rules.requiredClues ?? 0,
  };
}

export function getNecromanceCollapsedBarracksStatus(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) {
    return {
      available: false, visited: false, cleared: false, returnedAfterClear: false, active: false,
      boardVersion: NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION as CollapsedBarracksBoardVersion,
      exploredCount: 0, totalCount: Object.keys(CollapsedBarracks.tiles).length,
      cluesCount: 0, requiredClues: CollapsedBarracks.requiredClues,
    };
  }
  const history = openingBoardHistory(s);
  const active = history.activeArea === 'COLLAPSED_BARRACKS' && history.collapsedBarracks.path.length > 0;
  const boardVersion = active ? history.collapsedBarracks.boardVersion : (history.collapsedBarracks.sortie > 0 ? history.collapsedBarracks.boardVersion : defaultCollapsedBarracksBoardVersion(s));
  const rules = collapsedBarracksRules(boardVersion);
  const tileIds = Object.keys(rules.tiles).filter(id => !requestByTile.has(id));
  const exploredCount = tileIds.filter(id => history.collapsedBarracks.visited.has(id as CollapsedBarracksTileId)).length;
  return {
    available: hasCollapsedBarracksArea(s) && known(s, CollapsedBarracks.requiresFact) && history.bellTower.returnedAfterClear,
    visited: history.collapsedBarracks.sortie > 0,
    cleared: history.collapsedBarracks.cleared,
    returnedAfterClear: history.collapsedBarracks.returnedAfterClear,
    active,
    boardVersion,
    exploredCount,
    totalCount: tileIds.length,
    cluesCount: history.collapsedBarracks.clues.size,
    requiredClues: rules.requiredClues ?? 0,
  };
}

export function getNecromanceInnerOssuaryStatus(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) {
    return {
      available: false, visited: false, cleared: false, returnedAfterClear: false, active: false,
      boardVersion: NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION as InnerOssuaryBoardVersion,
      exploredCount: 0, totalCount: Object.keys(InnerOssuary.tiles).length,
      cluesCount: 0, requiredClues: InnerOssuary.requiredClues,
    };
  }
  const history = openingBoardHistory(s);
  const active = history.activeArea === 'INNER_OSSUARY' && history.innerOssuary.path.length > 0;
  const boardVersion = active ? history.innerOssuary.boardVersion : (history.innerOssuary.sortie > 0 ? history.innerOssuary.boardVersion : defaultInnerOssuaryBoardVersion(s));
  const rules = innerOssuaryRules(boardVersion);
  const tileIds = Object.keys(rules.tiles).filter(id => !requestByTile.has(id));
  const exploredCount = tileIds.filter(id => history.innerOssuary.visited.has(id as InnerOssuaryTileId)).length;
  return {
    available: hasInnerOssuaryArea(s) && known(s, InnerOssuary.requiresFact) && history.collapsedBarracks.returnedAfterClear,
    visited: history.innerOssuary.sortie > 0,
    cleared: history.innerOssuary.cleared,
    returnedAfterClear: history.innerOssuary.returnedAfterClear,
    active,
    boardVersion,
    exploredCount,
    totalCount: tileIds.length,
    cluesCount: history.innerOssuary.clues.size,
    requiredClues: rules.requiredClues ?? 0,
  };
}

export function getNecromanceExecutionHallStatus(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) {
    return {
      available: false, visited: false, cleared: false, returnedAfterClear: false, regionCleared: false, active: false,
      boardVersion: NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION as ExecutionHallBoardVersion,
      exploredCount: 0, totalCount: Object.keys(ExecutionHall.tiles).length,
    };
  }
  const history = openingBoardHistory(s);
  const active = history.activeArea === 'EXECUTION_HALL' && history.executionHall.path.length > 0;
  const boardVersion = active ? history.executionHall.boardVersion : (history.executionHall.sortie > 0 ? history.executionHall.boardVersion : defaultExecutionHallBoardVersion(s));
  const rules = executionHallRules(boardVersion);
  const tileIds = Object.keys(rules.tiles).filter(id => !requestByTile.has(id));
  const exploredCount = tileIds.filter(id => history.executionHall.visited.has(id as ExecutionHallTileId)).length;
  return {
    available: hasExecutionHallArea(s) && known(s, ExecutionHall.requiresFact) && history.innerOssuary.returnedAfterClear,
    visited: history.executionHall.sortie > 0,
    cleared: history.executionHall.cleared,
    returnedAfterClear: history.executionHall.returnedAfterClear,
    regionCleared: Boolean(s.progression.regionClears?.[ExecutionHall.regionId]),
    active,
    boardVersion,
    exploredCount,
    totalCount: tileIds.length,
  };
}

function definitionAreaToStandardRules(
  area: AreaDefinition,
  rulesetVersion?: string,
  boardVersion: string = area.boardVersion,
  cleared = false,
): StandardAreaRules {
  const tilesMap: Record<string, StandardAreaTile> = {};
  const eventsMap: Record<string, OpeningDistrictEvent> = {};
  const suppliesMap: Record<string, { readonly item: 'REMNANT' | 'MEDICINE'; readonly quantity: number }> = {};
  for (const tile of area.tiles) {
    const unlockCondition = tile.unlockCondition && (tile.unlockCondition.kind === 'KEY' || tile.unlockCondition.kind === 'CLUES')
      ? tile.unlockCondition
      : undefined;
    tilesMap[tile.id] = {
      label: tile.label,
      siteId: tile.siteId as OpeningSiteId,
      row: tile.row,
      x: tile.x,
      next: tile.next,
      ...(tile.grantsClue ? { grantsClue: tile.grantsClue } : {}),
      ...(tile.requiredBattle ? { requiredBattle: tile.requiredBattle } : {}),
      ...(tile.grantsKey ? { grantsKey: tile.grantsKey } : {}),
      ...(unlockCondition ? { unlockCondition } : {}),
    };
    if (tile.event) {
      if (tile.event.kind === 'BATTLE') {
        eventsMap[tile.id] = { kind: 'BATTLE', encounterId: tile.event.encounterId } as OpeningDistrictEvent;
      } else {
        const text = area.texts.tileEvents[tile.id] ?? tile.event.label;
        eventsMap[tile.id] = { kind: tile.event.kind, label: text } as OpeningDistrictEvent;
        if (tile.event.kind === 'SUPPLIES' && tile.event.rewardRef) {
          suppliesMap[tile.id] = { item: tile.event.rewardRef.item, quantity: tile.event.rewardRef.quantity };
        }
      }
    }
  }
  // The door is available after the first victory and on subsequent sorties.
  const door = area.depthBoss;
  if (door && cleared) {
    const encounter = area.encounters.find(item => item.id === door.encounterId)!;
    const entry = tilesMap[area.entryTileId];
    const boss = tilesMap[area.bossTileId];
    tilesMap[door.tileId] = { label: encounter.label, siteId: entry.siteId, row: boss.row, x: 90, next: [area.exitTileId] };
    eventsMap[door.tileId] = { kind: 'BATTLE', encounterId: door.encounterId } as OpeningDistrictEvent;
    entry.next = [...entry.next, door.tileId];
    boss.next = [...boss.next, door.tileId];
  }
  for (const supply of area.supplies ?? []) {
    suppliesMap[supply.tileId] = { item: supply.item, quantity: supply.quantity };
  }
  if (rulesetVersion) {
    const curMajor = parseBoardMajor(boardVersion);
    for (const quest of getRegisteredRegionQuests(undefined, rulesetVersion)) {
      if (quest.areaId !== area.areaId || curMajor < parseBoardMajor(quest.areaBoardVersion)) continue;
      if (quest.kind === 'SIDEPATH' && quest.treasureTileId) {
        if (quest.sidePathEvent) eventsMap[quest.tileId] = quest.sidePathEvent as OpeningDistrictEvent;
        if (quest.treasureEvent) eventsMap[quest.treasureTileId] = quest.treasureEvent as OpeningDistrictEvent;
        if (quest.supply) suppliesMap[quest.treasureTileId] = quest.supply;
      } else if (quest.kind === 'ELITE_HUNT' && quest.encounter) {
        eventsMap[quest.tileId] = { kind: 'BATTLE', encounterId: quest.encounter.id } as OpeningDistrictEvent;
      }
    }
  }
  return {
    id: area.areaId,
    label: area.label,
    entrySiteId: area.entrySiteId,
    entryTileId: area.entryTileId,
    exitTileId: area.exitTileId,
    bossTileId: area.bossTileId,
    depthDoor: cleared ? door?.tileId : undefined,
    ...(area.requiredClues !== undefined ? { requiredClues: area.requiredClues } : {}),
    ...(area.clueLabels ? { clueLabels: area.clueLabels } : {}),
    ...(area.keyLabels ? { keyLabels: area.keyLabels } : {}),
    tiles: tilesMap,
    events: eventsMap,
    supplies: suppliesMap,
  };
}

const hasDefinitionRegionCapability = (s: NecromanceSave, regionId: string): boolean => {
  if (!hasOpeningRuntime(s) || !s.world?.contact) return false;
  if (regionId === 'NR_RUSTED_TRIUMPHAL_ROAD') {
    return startedWith(s, hasNecromanceRustedTriumphalRoadStage1);
  }
  const enabled = enabledDefinitionAreaIdsForVersion(s.rules.rulesetVersion);
  return getRegisteredRegion(regionId)?.implementedAreaIds.some(id => enabled.has(id)) ?? false;
};

export function isDefinitionRegionUnlocked(s: NecromanceSave, regionId: string): boolean {
  const entry = getRegisteredRegion(regionId);
  if (!entry) return false;
  if (!hasDefinitionRegionCapability(s, regionId)) return false;
  const gate = getRegisteredDepth(entry.region.depth)?.unlock;
  if (gate?.kind === 'DEPTH_BOSS_VICTORY') {
    const door = getRegisteredRegionArea(gate.areaId)?.area.depthBoss;
    if (!door || !Object.values(s.story?.encounters ?? {}).some(e =>
      e.definitionId === door.encounterId && e.outcome === 'VICTORY')) return false;
  }
  return Boolean(s.progression.regionClears?.[entry.region.unlock.requiresRegionClear]);
}

export function getDefinitionRegionAreaStatus(s: NecromanceSave, regionId: string, areaId: string) {
  const entry = getRegisteredRegion(regionId);
  const skeleton = entry?.region.areas.find(a => a.areaId === areaId);
  const enabledForVersion = isDefinitionAreaEnabledForVersion(areaId, s.rules.rulesetVersion);
  const areaDef = enabledForVersion ? entry?.areasById[areaId] : undefined;
  const implemented = Boolean(areaDef);
  const totalCount = areaDef ? areaDef.tiles.length : 0;
  const requiredClues = areaDef?.requiredClues ?? 0;
  if (!entry || !skeleton || !areaDef || !hasOpeningRuntime(s)) {
    return {
      available: false,
      implemented,
      visited: false,
      cleared: false,
      returnedAfterClear: false,
      regionCleared: false,
      active: false,
      boardVersion: areaDef?.boardVersion ?? '',
      exploredCount: 0,
      totalCount,
      cluesCount: 0,
      requiredClues,
    };
  }
  const history = openingBoardHistory(s);
  const areaHistory = history.definitionAreas[areaId];
  const active = history.activeArea === areaId && (areaHistory?.path.length ?? 0) > 0;
  const boardVersion = active
    ? areaHistory!.boardVersion
    : (areaHistory && areaHistory.sortie > 0 ? areaHistory.boardVersion : areaDef.boardVersion);
  const tileIds = areaDef.tiles.map(t => t.id);
  const exploredCount = areaHistory ? tileIds.filter(id => areaHistory.visited.has(id)).length : 0;
  const regionUnlocked = isDefinitionRegionUnlocked(s, regionId);
  const factOk = !areaDef.requiresFact || known(s, areaDef.requiresFact);
  const prevClearedAndReturned = skeleton.requiresAreaClear === null
    ? true
    : Boolean(history.definitionAreas[skeleton.requiresAreaClear]?.returnedAfterClear);
  return {
    available: regionUnlocked && factOk && prevClearedAndReturned,
    implemented: true,
    visited: (areaHistory?.sortie ?? 0) > 0,
    cleared: Boolean(areaHistory?.cleared),
    returnedAfterClear: Boolean(areaHistory?.returnedAfterClear),
    regionCleared: Boolean(s.progression.regionClears?.[regionId]),
    active,
    boardVersion,
    exploredCount,
    totalCount: tileIds.length,
    cluesCount: areaHistory?.clues.size ?? 0,
    requiredClues,
  };
}

export function hasReturnedAfterClearingDefinitionArea(s: NecromanceSave, areaId: string): boolean {
  if (!hasOpeningRuntime(s)) return false;
  return Boolean(openingBoardHistory(s).definitionAreas[areaId]?.returnedAfterClear);
}

export function getActiveDefinitionRegionArea(s: NecromanceSave): { readonly regionId: string; readonly areaId: string; readonly label: string } | undefined {
  if (!hasOpeningRuntime(s)) return undefined;
  const history = openingBoardHistory(s);
  if (!history.activeArea || !isRegisteredDefinitionAreaId(history.activeArea)) return undefined;
  const areaHistory = history.definitionAreas[history.activeArea];
  if (!areaHistory || areaHistory.path.length === 0) return undefined;
  const found = getRegisteredRegionArea(history.activeArea)!;
  return { regionId: found.region.regionId, areaId: found.area.areaId, label: found.area.label };
}

export function getNecromanceRegionClear(s: NecromanceSave, regionId: string = ExecutionHall.regionId): RegionClearRecord | undefined {
  const record = s.progression.regionClears?.[regionId];
  return record ? structuredClone(record) : undefined;
}

export function getNecromanceRegionClears(s: NecromanceSave): Readonly<Record<string, RegionClearRecord>> {
  return structuredClone(s.progression.regionClears ?? {});
}

function enterStandardAreaTile(
  s: NecromanceSave,
  c: Command,
  beginEncounter: BeginEncounter,
  tileId: string,
  rules: StandardAreaRules,
  boardVersion: string,
  path: readonly string[],
  heldKeys: ReadonlySet<string>,
  heldClues: ReadonlySet<string>,
  available: boolean,
  omitBoardVersionInPayload: boolean,
  history?: OpeningBoardHistory,
) {
  const activeRequests = activeStandardAreaRequests(rules.id, boardVersion, history, s.rules.rulesetVersion);
  const allTiles = effectiveStandardAreaTiles(rules, activeRequests, s.rules.rulesetVersion);
  if (!available || !Object.hasOwn(allTiles, tileId)) fail('OPENING_BOARD_TILE_UNAVAILABLE');
  idle(s);
  const current = path.at(-1), id = tileId;
  const bossDefeated = current === rules.bossTileId && s.combat?.outcome === 'VICTORY';
  if (!current || !standardAreaBoardNext(rules, current, bossDefeated, heldKeys, heldClues, allTiles).includes(id) || s.combat?.outcome === 'RETREAT') fail('ROUTE_NOT_CONNECTED');
  const tile = allTiles[id], event = rules.events[id], observation = event ? (event.kind === 'BATTLE' ? event.encounterId : event.label) : id;
  const nonBattleClueId = event?.kind !== 'BATTLE' ? tile.grantsClue : undefined;
  const discoveredClue = Boolean(nonBattleClueId && !heldClues.has(nonBattleClueId));
  emit(s, c, 'OPENING_BOARD_ENTERED', {
    areaId: rules.id,
    ...(!omitBoardVersionInPayload ? { boardVersion } : {}),
    tileId: id,
    observation,
    discoveredClue,
    ...(nonBattleClueId ? { clueId: nonBattleClueId } : {}),
  });
  const enteredEventId = s.events.outbox.at(-1)!.eventId;
  if (s.expedition.siteId !== tile.siteId) enter(s, c, tile.siteId);
  if (event?.kind === 'BATTLE') {
    startOpeningEncounter(s, c, beginEncounter, event.encounterId);
  } else {
    if (tile.grantsKey && !heldKeys.has(tile.grantsKey)) {
      emit(s, c, 'OPENING_BOARD_KEY_FOUND', { areaId: rules.id, tileId: id, keyId: tile.grantsKey, ownerId: s.identity.protagonistId });
    }
    if (event?.kind === 'SUPPLIES') {
      const reward = rules.supplies[id];
      if (reward) {
        if (reward.item === 'REMNANT') s.inventory.wallet.researchRemnants += reward.quantity;
        emit(s, c, 'OPENING_BOARD_SUPPLY_FOUND', { tileId: id, quantity: reward.quantity, ownerId: s.identity.protagonistId, item: reward.item });
      }
      const req = requestByTile.get(id) ?? getRegisteredQuestByTile(id, s.rules.rulesetVersion);
      if (req && 'treasureTileId' in req && id === req.treasureTileId && history && !history.completed.has(req.id)) {
        grantOpeningRequestXp(s, c, req.id, req.rewardXp);
        emit(s, c, 'OPENING_REQUEST_COMPLETED', {
          requestId: req.id,
          causeResultId: enteredEventId,
          ownerId: s.identity.protagonistId,
        });
      }
    } else if (event?.kind === 'RECOVERY') {
      const restored = fieldTreatmentAmount(s);
      const ownerId = s.identity.protagonistId;
      s.inventory.resourcesByOwner[ownerId].hp += restored;
      emit(s, c, 'OPENING_BOARD_TREATED', { tileId: id, restored, ownerId });
    }
  }
}

export function isCollapsedRoadGateWolfPassThrough(s: NecromanceSave): boolean {
  return hasNecromanceCollapsedRoadGatePassThrough(s.rules.rulesetVersion) &&
    known(s, 'NBO_BODY_DECIDED') &&
    !known(s, 'NBO_GUARDIAN_DEFEATED');
}

function enterBoardTile(s: NecromanceSave, c: Command, beginEncounter: BeginEncounter, tileId: string) {
  const history = openingBoardHistory(s);
  if (history.activeArea === 'OLD_SLUICE') {
    const boardVersion = history.sluice.boardVersion;
    enterStandardAreaTile(
      s, c, beginEncounter, tileId,
      sluiceRules(boardVersion, isLegacyPreMonsterVarietySave(s)), boardVersion, history.sluice.path,
      history.sluice.keys, history.sluice.clues,
      hasOldSluiceArea(s), boardVersion === NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION,
      history,
    );
    return;
  }
  if (history.activeArea === 'OLD_TOWN_GUARDHOUSE') {
    const boardVersion = history.guardhouse.boardVersion;
    enterStandardAreaTile(
      s, c, beginEncounter, tileId,
      guardhouseRules(boardVersion, isLegacyPreMonsterVarietySave(s)), boardVersion, history.guardhouse.path,
      history.guardhouse.keys, history.guardhouse.clues,
      hasOldTownGuardhouseArea(s), false,
      history,
    );
    return;
  }
  if (history.activeArea === 'BELL_TOWER_RUINS') {
    const boardVersion = history.bellTower.boardVersion;
    enterStandardAreaTile(
      s, c, beginEncounter, tileId,
      bellTowerRules(boardVersion, isLegacyPreMonsterVarietySave(s)), boardVersion, history.bellTower.path,
      history.bellTower.keys, history.bellTower.clues,
      hasBellTowerRuinsArea(s), false,
      history,
    );
    return;
  }
  if (history.activeArea === 'COLLAPSED_BARRACKS') {
    const boardVersion = history.collapsedBarracks.boardVersion;
    enterStandardAreaTile(
      s, c, beginEncounter, tileId,
      collapsedBarracksRules(boardVersion), boardVersion, history.collapsedBarracks.path,
      history.collapsedBarracks.keys, history.collapsedBarracks.clues,
      hasCollapsedBarracksArea(s), false,
      history,
    );
    return;
  }
  if (history.activeArea === 'INNER_OSSUARY') {
    const boardVersion = history.innerOssuary.boardVersion;
    enterStandardAreaTile(
      s, c, beginEncounter, tileId,
      innerOssuaryRules(boardVersion), boardVersion, history.innerOssuary.path,
      history.innerOssuary.keys, history.innerOssuary.clues,
      hasInnerOssuaryArea(s), false,
      history,
    );
    return;
  }
  if (history.activeArea === 'EXECUTION_HALL') {
    const boardVersion = history.executionHall.boardVersion;
    enterStandardAreaTile(
      s, c, beginEncounter, tileId,
      executionHallRules(boardVersion), boardVersion, history.executionHall.path,
      history.executionHall.keys, history.executionHall.clues,
      hasExecutionHallArea(s), false,
      history,
    );
    return;
  }
  if (history.activeArea && isRegisteredDefinitionAreaId(history.activeArea)) {
    const found = getRegisteredRegionArea(history.activeArea)!;
    const areaHistory = history.definitionAreas[history.activeArea];
    const boardVersion = areaHistory?.boardVersion ?? found.area.boardVersion;
    enterStandardAreaTile(
      s, c, beginEncounter, tileId,
      definitionAreaToStandardRules(found.area, s.rules.rulesetVersion, boardVersion, areaHistory?.cleared), boardVersion, areaHistory?.path ?? [],
      areaHistory?.keys ?? new Set<string>(), areaHistory?.clues ?? new Set<string>(),
      hasDefinitionRegionCapability(s, found.region.regionId), false,
      history,
    );
    return;
  }
  if (!hasOpeningBoard(s) || !Object.hasOwn(openingBoardTiles, tileId)) fail('OPENING_BOARD_TILE_UNAVAILABLE');
  idle(s);
  const current = history.path.at(-1), id = tileId as OpeningBoardTileId;
  const { unlocked } = guardianGate(s, history, openingBalanceCandidateFor(s));
  if (!current || !boardNext(history, current, canLeaveDeepest(s), unlocked).includes(id) || s.combat?.outcome === 'RETREAT') fail('ROUTE_NOT_CONNECTED');
  const persistent = hasDistrictDiscovery(s);
  const tile = openingBoardTiles[id], event = boardEvent(history, id, persistent), observation = boardObservation(id, event);
  const request = requestByTile.get(id);
  const firstSeen = !history.seen.has(id + ':' + observation);
  if (current === 'wolf') requireFacts(s, ['NBO_BODY_DECIDED']);
  if (current === 'refuge') {
    requireFacts(s, ['NBO_SAFE_REGISTERED']);
    enter(s, c, 'D1_STREET');
    commitIfAbsent(s, c, 'NBO_SURVEY', [stableId('route_result', s.worldId, c.commandId, 'D1_STREET')]);
  }
  const passThroughWolf = id === 'wolf' && isCollapsedRoadGateWolfPassThrough(s);
  emit(s, c, 'OPENING_BOARD_ENTERED', {
    ...(history.boardVersion !== NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION ? { boardVersion: history.boardVersion } : {}),
    tileId: id,
    observation,
    discoveredClue: Boolean(tile.clue && !history.clues.has(id)),
    ...(passThroughWolf ? { passedThrough: true } : {}),
  });
  const enteredEventId = s.events.outbox.at(-1)!.eventId;
  if (s.expedition.siteId !== tile.siteId) enter(s, c, tile.siteId);
  if (id === 'wolf') {
    if (!passThroughWolf) {
      startOpeningEncounter(s, c, beginEncounter, known(s, 'NBO_BODY_DECIDED') ? 'NBO_ENCOUNTER_WOLF_REVISIT' : 'NBO_ENCOUNTER_FIRST');
    }
  } else if (id === 'deepest') {
    if (!known(s, 'NBO_GUARDIAN_DEFEATED') || known(s, 'NBO_PASSAGE_CONFIRMED'))
      startOpeningEncounter(s, c, beginEncounter, 'NBO_ENCOUNTER_GUARDIAN', true);
  } else if (request && 'encounter' in request) {
    startOpeningEncounter(s, c, beginEncounter, request.encounter.id);
  } else if (request && 'treasureTileId' in request) {
    if (id === request.treasureTileId) {
      const reward: { readonly item: 'REMNANT' | 'MEDICINE'; readonly quantity: number } = request.supply;
      if (reward.item === 'REMNANT') s.inventory.wallet.researchRemnants += reward.quantity;
      emit(s, c, 'OPENING_BOARD_SUPPLY_FOUND', { tileId: id, quantity: reward.quantity, ownerId: s.identity.protagonistId, item: reward.item });
      if (!history.completed.has(request.id)) {
        grantOpeningRequestXp(s, c, request.id, request.rewardXp);
        emit(s, c, 'OPENING_REQUEST_COMPLETED', {
          requestId: request.id,
          causeResultId: enteredEventId,
          ownerId: s.identity.protagonistId,
        });
      }
    }
  } else if (event?.kind === 'BATTLE') {
    startOpeningEncounter(s, c, beginEncounter, event.encounterId);
  } else if (event?.kind === 'SUPPLIES') {
    const reward = persistent ? discoverySupplies[id] : firstSeen ? { item: 'REMNANT', quantity: necromanceOpeningBoardRules.firstSupplyRemnants } : undefined;
    if (reward) {
      if (reward.item === 'REMNANT') s.inventory.wallet.researchRemnants += reward.quantity;
      emit(s, c, 'OPENING_BOARD_SUPPLY_FOUND', { tileId: id, quantity: reward.quantity, ownerId: s.identity.protagonistId,
        ...(persistent ? { item: reward.item } : {}) });
    }
  } else if (event?.kind === 'RECOVERY') {
    const restored = fieldTreatmentAmount(s);
    const ownerId = s.identity.protagonistId;
    s.inventory.resourcesByOwner[ownerId].hp += restored;
    emit(s, c, 'OPENING_BOARD_TREATED', { tileId: id, restored, ownerId });
  }
}

function boardStepPreview(
  s: NecromanceSave,
  kind: OpeningBoardEventKind,
  event: OpeningDistrictEvent | undefined,
  encounterId: string | undefined,
  uncollectedClue: boolean,
  supply: StandardAreaSupplyMap[string],
  requiredBattle = false,
) {
  const encounter = encounterId ? openingEncounterForSave(s, encounterId) : undefined;
  const enemy = encounter && NecromanceExecutionRules.resolveEnemyTarget(enemyTargetFromEncounterRef(encounter), s.rules.rulesetVersion);
  return {
    kind,
    hint: event && event.kind !== 'BATTLE' ? event.label : undefined,
    enemyName: enemy ? enemy.label : undefined,
    elite: encounter?.rank === 'ELITE',
    requiredBattle,
    uncollectedClue,
    supply,
  };
}

function selectedStepPreview(
  s: NecromanceSave, selected: string | undefined, next: readonly string[],
  resolve: (id: string) => ReturnType<typeof boardStepPreview>,
) {
  return selected && !s.world?.manualPause && next.includes(selected) ? resolve(selected) : undefined;
}

function projectStandardAreaBoard(
  s: NecromanceSave,
  rules: StandardAreaRules,
  boardVersion: string,
  areaHistory: {
    sortie: number;
    path: readonly string[];
    visited: ReadonlySet<string>;
    arrival: NecromanceSave['events']['outbox'][number] | undefined;
    cleared: boolean;
    clues: ReadonlySet<string>;
    keys: ReadonlySet<string>;
    lastClueEvent: NecromanceSave['events']['outbox'][number] | undefined;
    lastKeyEvent: NecromanceSave['events']['outbox'][number] | undefined;
  },
  previewTileId?: string,
  history?: OpeningBoardHistory,
) {
  const activeRequests = activeStandardAreaRequests(rules.id, boardVersion, history, s.rules.rulesetVersion);
  const allTiles = effectiveStandardAreaTiles(rules, activeRequests, s.rules.rulesetVersion);
  const hasRow4Request = rules.id === 'OLD_SLUICE' && activeRequests.some(req => req.tile.row === 4);
  const current = areaHistory.path.at(-1);
  const blocked = s.combat && (s.combat.phase !== 'SETTLED' || s.combat.outcome === 'RETREAT') ||
    s.ownership.opportunities.some(o => o.choice === null);
  const bossDefeated = current === rules.bossTileId && s.combat?.outcome === 'VICTORY';
  const heldKeys = areaHistory.keys;
  const heldClues = areaHistory.clues;
  const next = current && !blocked ? standardAreaBoardNext(rules, current, bossDefeated, heldKeys, heldClues, allTiles) : [];
  const remaining = new Set<string>(current ? [current] : []);
  for (const id of remaining) for (const neighbor of standardAreaBoardNext(rules, id, bossDefeated, heldKeys, heldClues, allTiles)) remaining.add(neighbor);
  const discovered = current ? rules.events[current] : undefined;
  const currentRequest = current ? (requestByTile.get(current) ?? getRegisteredQuestByTile(current, s.rules.rulesetVersion)) : undefined;
  const arrival = areaHistory.arrival;
  const supply = discovered?.kind === 'SUPPLIES' ? s.events.outbox.find(e => e.causeCommandId === arrival?.causeCommandId && e.kind === 'OPENING_BOARD_SUPPLY_FOUND') : undefined;
  const treatment = discovered?.kind === 'RECOVERY' ? s.events.outbox.find(e => e.causeCommandId === arrival?.causeCommandId && e.kind === 'OPENING_BOARD_TREATED') : undefined;
  const requiredClues = rules.requiredClues ?? 0;
  const unlocked = requiredClues === 0 || heldClues.size >= requiredClues;
  const clues = [...heldClues].map(id => rules.clueLabels?.[id] ?? id);
  const keys = [...heldKeys];
  const recentClueId = current && arrival && areaHistory.lastClueEvent && areaHistory.lastClueEvent.seq >= arrival.seq && areaHistory.lastClueEvent.payload.tileId === current
    ? normalizeDefinitionAreaClueId(rules.id, String(areaHistory.lastClueEvent.payload.clueId))
    : undefined;
  const clue = recentClueId ? (rules.clueLabels?.[recentClueId] ?? recentClueId) : undefined;
  const recentKeyId = current && arrival && areaHistory.lastKeyEvent && areaHistory.lastKeyEvent.seq >= arrival.seq && areaHistory.lastKeyEvent.payload.tileId === current
    ? String(areaHistory.lastKeyEvent.payload.keyId)
    : undefined;
  const keyFound = recentKeyId ? (rules.keyLabels?.[recentKeyId] ?? recentKeyId) : undefined;
  return {
    areaId: rules.id as string, areaLabel: rules.label, boardVersion,
    sortie: areaHistory.sortie, current: current as string | undefined, path: [...areaHistory.path], next: next as string[],
    unlocked, requiredClues, unitedFlow: true, cleared: areaHistory.cleared,
    allClues: requiredClues > 0 && heldClues.size >= requiredClues, clues, keys,
    clue, keyFound,
    ...(previewTileId ? { stepPreview: selectedStepPreview(s, previewTileId, next, id => {
      const tile = allTiles[id], event = rules.events[id];
      return boardStepPreview(s, standardAreaKind(rules, id, event), event,
        event?.kind === 'BATTLE' ? event.encounterId : undefined,
        Boolean(tile.grantsClue && !heldClues.has(tile.grantsClue)), rules.supplies[id], tile.requiredBattle);
    }) } : {}),
    observation: currentRequest && history?.completed.has(currentRequest.id) ? currentRequest.completionText :
      discovered && discovered.kind !== 'BATTLE' ? discovered.label : undefined,
    supplies: Boolean(supply),
    ...(supply ? { pickup: { item: supply.payload.item === 'MEDICINE' ? 'MEDICINE' : 'REMNANT', quantity: Number(supply.payload.quantity) } as const } : {}),
    ...(treatment ? { restoredHp: Number(treatment.payload.restored) } : {}),
    tiles: Object.entries(allTiles).map(([id, tile]) => {
      const event = rules.events[id];
      const explored = areaHistory.visited.has(id);
      const isRequest = requestByTile.has(id) || Boolean(getRegisteredQuestByTile(id, s.rules.rulesetVersion));
      const requestKind = requestTileKindFor(id, s.rules.rulesetVersion);
      const pickupItem = (explored || requestKind === 'TREASURE') ? rules.supplies[id]?.item : undefined;
      const locked = !isStandardTileUnlocked(tile, heldKeys, heldClues);
      const tileNext = id === rules.bossTileId && bossDefeated ? standardAreaBoardNext(rules, id, true, heldKeys, heldClues, allTiles) : [...tile.next];
      const adjustedX = hasRow4Request && id === 'sluice_valve_room' ? 18 : hasRow4Request && id === 'sluice_cabinet' ? 82 : tile.x;
      return {
        id, label: tile.label, row: tile.row, x: adjustedX, compact: false,
        request: isRequest, ...(requestKind ? { requestKind } : {}),
        explored, locked, ...(pickupItem ? { pickupItem } : {}),
        next: tileNext, clueKnown: Boolean(tile.grantsClue && heldClues.has(tile.grantsClue)),
        status: id === current ? 'current' as const : next.includes(id) ? 'open' as const : areaHistory.path.includes(id) ? 'visited' as const : remaining.has(id) ? 'future' as const : 'bypassed' as const,
        kind: explored || id === rules.entryTileId || Boolean(requestKind) ? standardAreaKind(rules, id, event) : 'UNKNOWN' as const,
      };
    }),
  };
}

export function getNecromanceOpeningBoard(s: NecromanceSave, candidate?: OpeningBalanceCandidate, previewTileId?: string) {
  if (s.campaign?.active) return undefined;
  const history = openingBoardHistory(s);
  if (history.activeArea === 'OLD_SLUICE') {
    const boardVersion = history.sluice.boardVersion;
    return projectStandardAreaBoard(s, sluiceRules(boardVersion, isLegacyPreMonsterVarietySave(s)), boardVersion, history.sluice, previewTileId, history);
  }
  if (history.activeArea === 'OLD_TOWN_GUARDHOUSE') {
    const boardVersion = history.guardhouse.boardVersion;
    return projectStandardAreaBoard(s, guardhouseRules(boardVersion, isLegacyPreMonsterVarietySave(s)), boardVersion, history.guardhouse, previewTileId, history);
  }
  if (history.activeArea === 'BELL_TOWER_RUINS') {
    const boardVersion = history.bellTower.boardVersion;
    return projectStandardAreaBoard(s, bellTowerRules(boardVersion, isLegacyPreMonsterVarietySave(s)), boardVersion, history.bellTower, previewTileId, history);
  }
  if (history.activeArea === 'COLLAPSED_BARRACKS') {
    const boardVersion = history.collapsedBarracks.boardVersion;
    return projectStandardAreaBoard(s, collapsedBarracksRules(boardVersion), boardVersion, history.collapsedBarracks, previewTileId, history);
  }
  if (history.activeArea === 'INNER_OSSUARY') {
    const boardVersion = history.innerOssuary.boardVersion;
    return projectStandardAreaBoard(s, innerOssuaryRules(boardVersion), boardVersion, history.innerOssuary, previewTileId, history);
  }
  if (history.activeArea === 'EXECUTION_HALL') {
    const boardVersion = history.executionHall.boardVersion;
    return projectStandardAreaBoard(s, executionHallRules(boardVersion), boardVersion, history.executionHall, previewTileId, history);
  }
  if (history.activeArea && isRegisteredDefinitionAreaId(history.activeArea)) {
    const found = getRegisteredRegionArea(history.activeArea)!;
    const areaHistory = history.definitionAreas[history.activeArea];
    const boardVersion = areaHistory?.boardVersion ?? found.area.boardVersion;
    return projectStandardAreaBoard(
      s,
      definitionAreaToStandardRules(found.area, s.rules.rulesetVersion, boardVersion, areaHistory?.cleared),
      boardVersion,
      areaHistory ?? {
        sortie: 0, path: [], visited: new Set<string>(), arrival: undefined, cleared: false,
        clues: new Set<string>(), keys: new Set<string>(), lastClueEvent: undefined, lastKeyEvent: undefined,
      },
      previewTileId,
      history,
    );
  }
  if (!hasOpeningBoard(s)) return undefined;
  const current = history.path.at(-1);
  const { unlocked, requiredClues, growthGate, recommendedLevel } = guardianGate(s, history, candidate);
  const unitedFlow = hasNecromanceOpeningFlow(s), victoryExit = canLeaveDeepest(s);
  const blocked = s.campaign?.active || s.combat && (s.combat.phase !== 'SETTLED' || s.combat.outcome === 'RETREAT') ||
    s.ownership.opportunities.some(o => o.choice === null);
  const next = current && !blocked ? boardNext(history, current, victoryExit, unlocked) : [];
  const remaining = new Set(current ? [current] : []);
  for (const id of remaining) for (const neighbor of boardNext(history, id, victoryExit, unlocked)) remaining.add(neighbor);
  const persistent = hasDistrictDiscovery(s);
  const discovered = current ? boardEvent(history, current, persistent) : undefined;
  const arrival = history.arrival;
  const clue = current && arrival?.payload.discoveredClue ? openingBoardTiles[current].clue : undefined;
  const supply = discovered?.kind === 'SUPPLIES' ? s.events.outbox.find(e => e.causeCommandId === arrival?.causeCommandId && e.kind === 'OPENING_BOARD_SUPPLY_FOUND') : undefined;
  const treatment = discovered?.kind === 'RECOVERY' ? s.events.outbox.find(e => e.causeCommandId === arrival?.causeCommandId && e.kind === 'OPENING_BOARD_TREATED') : undefined;
  const visibleTiles = tiles.filter(([id]) => {
    const request = requestByTile.get(id);
    return (id !== 'deepest' || unlocked) && (!request || showRequestTile(history, request));
  });
  const visibleIds = new Set(visibleTiles.map(([id]) => id));
  const row3 = roadRow3Branches.filter(id => visibleIds.has(id));
  const branches = requestBranches.filter(id => visibleIds.has(id));
  const request = current ? requestByTile.get(current) : undefined;
  const gateWolfPassThrough = isCollapsedRoadGateWolfPassThrough(s);
  return { areaId: 'COLLAPSED_ROAD' as string, areaLabel: '崩落街道', boardVersion: history.boardVersion as string,
    sortie: history.sortie, current: current as string | undefined, path: history.path as string[], next: next as string[], unlocked, requiredClues, unitedFlow, cleared: unitedFlow && known(s, 'NBO_GUARDIAN_DEFEATED'),
    ...(growthGate ? { growthGate } : {}),
    ...(recommendedLevel === undefined ? {} : {
      recommendedLevel,
      missingClueBranches: tiles.filter(([id, tile]) => tile.clue && !history.clues.has(id)).map(([, tile]) => tile.label),
    }),
    allClues: history.clues.size === totalClues, clues: [...history.clues].map(id => openingBoardTiles[id].clue!),
    keys: [] as string[], clue, keyFound: undefined as string | undefined,
    ...(previewTileId ? { stepPreview: selectedStepPreview(s, previewTileId, next, selected => {
      const id = selected as OpeningBoardTileId;
      const event = boardEvent(history, id, persistent);
      const request = requestByTile.get(id);
      const passThroughWolf = id === 'wolf' && gateWolfPassThrough;
      const encounterId = id === 'wolf' ? (passThroughWolf ? undefined : known(s, 'NBO_BODY_DECIDED') ? 'NBO_ENCOUNTER_WOLF_REVISIT' : 'NBO_ENCOUNTER_FIRST')
        : id === 'deepest' ? 'NBO_ENCOUNTER_GUARDIAN' : (request && 'encounter' in request ? request.encounter.id : undefined) ?? (event?.kind === 'BATTLE' ? event.encounterId : undefined);
      const seen = history.seen.has(id + ':' + boardObservation(id, event));
      const supply = roadRequestSupply(id) ?? (persistent ? discoverySupplies[id] :
        event?.kind === 'SUPPLIES' && !seen ? { item: 'REMNANT' as const, quantity: necromanceOpeningBoardRules.firstSupplyRemnants } : undefined);
      const previewEvent: OpeningDistrictEvent | undefined = passThroughWolf
        ? { kind: 'QUIET', label: '魔狼は退いている。戦闘なしで通過できる。' }
        : event;
      return boardStepPreview(s, passThroughWolf ? 'QUIET' : boardKind(id, event), previewEvent, encounterId,
        Boolean(openingBoardTiles[id].clue && !history.clues.has(id)), supply, id === 'wolf' && !passThroughWolf);
    }) } : {}),
    observation: request && history.completed.has(request.id) ? request.completionText :
      current === 'wolf' && arrival?.payload.passedThrough === true ? '崩れた門を魔狼と戦わず通過した。' :
      discovered && discovered.kind !== 'BATTLE' ? discovered.label : undefined,
    supplies: Boolean(supply),
    ...(supply ? { pickup: { item: supply.payload.item === 'MEDICINE' ? 'MEDICINE' : 'REMNANT', quantity: Number(supply.payload.quantity) } as const } : {}),
    ...(treatment ? { restoredHp: Number(treatment.payload.restored) } : {}),
    tiles: visibleTiles.map(([id, tile]) => {
      const event = boardEvent(history, id, persistent);
      const explored = history.visited.has(id);
      const seen = persistent ? explored : history.seen.has(id + ':' + boardObservation(id, event));
      const requestKind = requestTileKindFor(id);
      const reqSupply = roadRequestSupply(id);
      const pickupItem = reqSupply && (seen || requestKind === 'TREASURE') ? reqSupply.item : (persistent && seen ? discoverySupplies[id]?.item : undefined);
      const row3Index = row3.indexOf(id);
      const row3Position = row3.length > 3 && row3Index >= 0 ? (row3Index + .5) * 100 / row3.length : undefined;
      const branch = branches.indexOf(id);
      const branchPosition = branches.length > 3 && branch >= 0 ? (branch + .5) * 100 / branches.length : undefined;
      const position = row3Position ?? branchPosition;
      const branchPurpose = recommendedLevel !== undefined && tile.clue
        ? id === Rescue.entryFrom && visibleIds.has(Rescue.tileId) && !history.completed.has(Rescue.id) ? 'RESCUE' as const : event?.kind
        : undefined;
      return { id, label: tile.label, row: tile.row, x: position ?? tile.x, compact: position !== undefined,
        request: requestByTile.has(id), ...(requestKind ? { requestKind } : {}),
        ...(branchPurpose ? { branchPurpose } : {}),
        explored, locked: false, ...(pickupItem ? { pickupItem } : {}),
        next: boardNext(history, id, victoryExit, unlocked), clueKnown: history.clues.has(id),
        status: id === current ? 'current' : next.includes(id) ? 'open' : history.path.includes(id) ? 'visited' : remaining.has(id) ? 'future' : 'bypassed',
        kind: seen || id === 'entry' || !persistent && id === 'exit' || Boolean(requestKind)
          ? (id === 'wolf' && gateWolfPassThrough ? 'QUIET' as const : boardKind(id, event))
          : 'UNKNOWN' as const };
    }) };
}

function requiredBoardVersionForActiveAddedRequests(
  history: OpeningBoardHistory,
  areaId: OpeningAreaId,
): string | undefined {
  let highestVersion: string | undefined;
  let highestMajor = 0;
  for (const request of openingBoardRequests) {
    if (request.areaId !== areaId || !isAddedOpeningRequest(request)) continue;
    if (!history.accepted.has(request.id) || history.completed.has(request.id)) continue;
    const major = parseBoardMajor(request.boardVersion);
    if (major > highestMajor) {
      highestMajor = major;
      highestVersion = request.boardVersion;
    }
  }
  return highestVersion;
}

function resolveAreaEntryBoardVersion<V extends string>(
  requested: string | undefined,
  fallback: V,
  requiredAdded: string | undefined,
  isValid: (value: unknown) => value is V,
): V {
  const requiredMajor = requiredAdded ? parseBoardMajor(requiredAdded) : 0;
  if (requested !== undefined) {
    if (!isValid(requested)) fail('UNSUPPORTED_AREA_BOARD_VERSION');
    if (requiredMajor > 0 && parseBoardMajor(requested) < requiredMajor) {
      fail('OPENING_REQUEST_BOARD_VERSION_REQUIRED');
    }
    return requested;
  }
  if (requiredAdded && isValid(requiredAdded) && requiredMajor > parseBoardMajor(fallback)) {
    return requiredAdded;
  }
  return fallback;
}

export function resolveOpeningOperation(s: NecromanceSave, c: Command, beginEncounter: BeginEncounter): boolean {
  const op = c.operation;
  if (['DEPART', 'ENCOUNTER', 'TACTICAL_ENCOUNTER'].includes(op.kind)) fail('OPENING_ROUTE_OPERATION_REQUIRED');
  switch (op.kind) {
    case 'OPENING_BEGIN': {
      idle(s); if (s.expedition.siteId !== 'B0') fail('WRONG_STORY_LOCATION'); commit(s, c, 'NBO_BEGIN'); return true;
    }
    case 'OPENING_DISMISS_PROLOGUE': {
      if (!hasNecromanceOpeningIntroPrologue(s.rules.rulesetVersion)) fail('CAPABILITY_UNAVAILABLE');
      s.progression.introPrologueSeen = true;
      return true;
    }
    case 'OPENING_MOVE': {
      idle(s); const destination = R.site(op.destinationId);
      if (hasOpeningBoard(s) && (s.expedition.siteId !== 'B0' || destination.id !== 'D1_ENTRY')) fail('OPENING_BOARD_REQUIRED');
      const requiredAdded = hasOpeningBoard(s)
        ? requiredBoardVersionForActiveAddedRequests(openingBoardHistory(s), 'COLLAPSED_ROAD')
        : undefined;
      const boardVersion = resolveAreaEntryBoardVersion(
        op.boardVersion,
        NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION,
        requiredAdded,
        isCollapsedRoadBoardVersion,
      );
      const edge = R.snapshot().edges.find(e => e.a === s.expedition.siteId && e.b === destination.id || e.b === s.expedition.siteId && e.a === destination.id);
      if (!edge) fail('ROUTE_NOT_CONNECTED');
      if (hasNecromanceOpeningFlow(s) && destination.id === 'D1_ENTRY' && !s.story!.results[Flow.entryPurpose]) {
        commit(s, c, Flow.entryPurpose);
        captureNecromanceStory(s, c.commandId, s.revision + 1);
      }
      requireFacts(s, [edge.requiresFact]);
      enter(s, c, destination.id);
      if (hasOpeningBoard(s)) emit(s, c, 'OPENING_BOARD_ENTERED', {
        ...(boardVersion !== NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION ? { boardVersion } : {}),
        tileId: 'entry', observation: 'entry', discoveredClue: false,
      });
      return true;
    }
    case 'OPENING_ENTER_AREA': {
      idle(s);
      if (s.expedition.siteId !== 'B0' || s.campaign?.active) fail('OPENING_AREA_UNAVAILABLE');
      if (op.areaId === Sluice.id) {
        if (!hasOldSluiceArea(s)) fail('OPENING_AREA_UNAVAILABLE');
        const history = openingBoardHistory(s);
        const boardVersion = resolveAreaEntryBoardVersion(
          op.boardVersion,
          defaultOldSluiceBoardVersion(s),
          requiredBoardVersionForActiveAddedRequests(history, Sluice.id),
          isOldSluiceBoardVersion,
        );
        requireFacts(s, [Sluice.requiresFact]);
        const rules = sluiceRules(boardVersion, isLegacyPreMonsterVarietySave(s));
        enter(s, c, rules.entrySiteId);
        emit(s, c, 'OPENING_BOARD_ENTERED', {
          areaId: rules.id,
          ...(boardVersion !== NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION ? { boardVersion } : {}),
          tileId: rules.entryTileId,
          observation: rules.entryTileId,
          discoveredClue: false,
        });
        return true;
      }
      if (op.areaId === Guardhouse.id) {
        const history = openingBoardHistory(s);
        if (!hasOldTownGuardhouseArea(s) || !history.sluice.returnedAfterClear) fail('OPENING_AREA_UNAVAILABLE');
        const boardVersion = resolveAreaEntryBoardVersion(
          op.boardVersion,
          defaultOldTownGuardhouseBoardVersion(s),
          requiredBoardVersionForActiveAddedRequests(history, Guardhouse.id),
          isOldTownGuardhouseBoardVersion,
        );
        requireFacts(s, [Guardhouse.requiresFact]);
        const rules = guardhouseRules(boardVersion, isLegacyPreMonsterVarietySave(s));
        enter(s, c, rules.entrySiteId);
        emit(s, c, 'OPENING_BOARD_ENTERED', {
          areaId: rules.id,
          boardVersion,
          tileId: rules.entryTileId,
          observation: rules.entryTileId,
          discoveredClue: false,
        });
        return true;
      }
      if (op.areaId === BellTower.id) {
        const history = openingBoardHistory(s);
        if (!hasBellTowerRuinsArea(s) || !history.guardhouse.returnedAfterClear) fail('OPENING_AREA_UNAVAILABLE');
        const boardVersion = resolveAreaEntryBoardVersion(
          op.boardVersion,
          defaultBellTowerRuinsBoardVersion(s),
          requiredBoardVersionForActiveAddedRequests(history, BellTower.id),
          isBellTowerRuinsBoardVersion,
        );
        requireFacts(s, [BellTower.requiresFact]);
        const rules = bellTowerRules(boardVersion, isLegacyPreMonsterVarietySave(s));
        enter(s, c, rules.entrySiteId);
        emit(s, c, 'OPENING_BOARD_ENTERED', {
          areaId: rules.id,
          boardVersion,
          tileId: rules.entryTileId,
          observation: rules.entryTileId,
          discoveredClue: false,
        });
        return true;
      }
      if (op.areaId === CollapsedBarracks.id) {
        const history = openingBoardHistory(s);
        if (!hasCollapsedBarracksArea(s) || !history.bellTower.returnedAfterClear) fail('OPENING_AREA_UNAVAILABLE');
        const boardVersion = resolveAreaEntryBoardVersion(
          op.boardVersion,
          defaultCollapsedBarracksBoardVersion(s),
          requiredBoardVersionForActiveAddedRequests(history, CollapsedBarracks.id),
          isCollapsedBarracksBoardVersion,
        );
        requireFacts(s, [CollapsedBarracks.requiresFact]);
        const rules = collapsedBarracksRules(boardVersion);
        enter(s, c, rules.entrySiteId);
        emit(s, c, 'OPENING_BOARD_ENTERED', {
          areaId: rules.id,
          boardVersion,
          tileId: rules.entryTileId,
          observation: rules.entryTileId,
          discoveredClue: false,
        });
        return true;
      }
      if (op.areaId === InnerOssuary.id) {
        const history = openingBoardHistory(s);
        if (!hasInnerOssuaryArea(s) || !history.collapsedBarracks.returnedAfterClear) fail('OPENING_AREA_UNAVAILABLE');
        const boardVersion = resolveAreaEntryBoardVersion(
          op.boardVersion,
          defaultInnerOssuaryBoardVersion(s),
          requiredBoardVersionForActiveAddedRequests(history, InnerOssuary.id),
          isInnerOssuaryBoardVersion,
        );
        requireFacts(s, [InnerOssuary.requiresFact]);
        const rules = innerOssuaryRules(boardVersion);
        enter(s, c, rules.entrySiteId);
        emit(s, c, 'OPENING_BOARD_ENTERED', {
          areaId: rules.id,
          boardVersion,
          tileId: rules.entryTileId,
          observation: rules.entryTileId,
          discoveredClue: false,
        });
        return true;
      }
      if (op.areaId === ExecutionHall.id) {
        const history = openingBoardHistory(s);
        if (!hasExecutionHallArea(s) || !history.innerOssuary.returnedAfterClear) fail('OPENING_AREA_UNAVAILABLE');
        const boardVersion = resolveAreaEntryBoardVersion(
          op.boardVersion,
          defaultExecutionHallBoardVersion(s),
          requiredBoardVersionForActiveAddedRequests(history, ExecutionHall.id),
          isExecutionHallBoardVersion,
        );
        requireFacts(s, [ExecutionHall.requiresFact]);
        const rules = executionHallRules(boardVersion);
        enter(s, c, rules.entrySiteId);
        emit(s, c, 'OPENING_BOARD_ENTERED', {
          areaId: rules.id,
          boardVersion,
          tileId: rules.entryTileId,
          observation: rules.entryTileId,
          discoveredClue: false,
        });
        return true;
      }
      const defArea = getRegisteredRegionArea(op.areaId);
      if (defArea) {
        const status = getDefinitionRegionAreaStatus(s, defArea.region.regionId, defArea.area.areaId);
        if (!status.available) fail('OPENING_AREA_UNAVAILABLE');
        const boardVersion = resolveAreaEntryBoardVersion(
          op.boardVersion,
          defArea.area.boardVersion,
          undefined,
          (value): value is string => value === defArea.area.boardVersion,
        );
        if (defArea.area.requiresFact) requireFacts(s, [defArea.area.requiresFact]);
        const rules = definitionAreaToStandardRules(defArea.area, s.rules.rulesetVersion, boardVersion);
        s.expedition.depth = defArea.region.depth;
        enter(s, c, rules.entrySiteId);
        emit(s, c, 'OPENING_BOARD_ENTERED', {
          areaId: rules.id,
          boardVersion,
          tileId: rules.entryTileId,
          observation: rules.entryTileId,
          discoveredClue: false,
        });
        return true;
      }
      fail('OPENING_AREA_UNAVAILABLE');
    }
    case 'OPENING_BOARD_STEP': enterBoardTile(s, c, beginEncounter, op.tileId); return true;
    case 'OPENING_ACCEPT_REQUEST': {
      idle(s);
      if (s.expedition.siteId !== 'B0' || s.campaign?.active) fail('OPENING_REQUEST_REQUIRES_BASE');
      if (s.world?.manualPause) fail('WORLD_MANUALLY_PAUSED');
      if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
      const request = getNecromanceOpeningRequests(s).find(candidate => candidate.id === op.requestId);
      if (request?.status !== 'AVAILABLE') fail('OPENING_REQUEST_UNAVAILABLE');
      emit(s, c, 'OPENING_REQUEST_ACCEPTED', { requestId: request.id, ownerId: s.identity.protagonistId });
      return true;
    }
    case 'RETURN': {
      idle(s); if (s.expedition.siteId === 'B0') fail('NOT_ON_EXPEDITION');
      const reachable = new Set<string>([s.expedition.siteId!]); let changed = true;
      while (changed) { changed = false; for (const edge of R.snapshot().edges) {
        if (!known(s, edge.requiresFact) || !s.expedition.visitedSiteIds!.includes(edge.a) || !s.expedition.visitedSiteIds!.includes(edge.b)) continue;
        if (reachable.has(edge.a) && !reachable.has(edge.b)) { reachable.add(edge.b); changed = true; }
        if (reachable.has(edge.b) && !reachable.has(edge.a)) { reachable.add(edge.a); changed = true; }
      } }
      if (!reachable.has('B0')) fail('RETURN_ROUTE_UNKNOWN'); enter(s, c, 'B0'); return true;
    }
    case 'OPENING_INVESTIGATE': {
      idle(s); const investigation = R.investigation(op.investigationId);
      if (investigation.siteId !== s.expedition.siteId) fail('WRONG_STORY_LOCATION');
      const evidence = investigation.eventId === 'NBO_REMNANT' ? [s.story!.results.NBO_GUARDIAN?.resultId].filter((id): id is string => Boolean(id)) : [];
      commit(s, c, investigation.eventId, evidence); return true;
    }
    case 'OPENING_ENCOUNTER': {
      idle(s);
      if (isBellTowerMidbossEncounterId(op.definitionId)) {
        if (s.receipts.initial.purpose !== 'TRIAL') fail('TRIAL_SCOPE_REQUIRED');
        if (!openingBoardHistory(s).guardhouse.cleared) fail('TRIAL_PREREQUISITE_REQUIRED');
        startOpeningEncounter(s, c, beginEncounter, op.definitionId);
        return true;
      }
      if (hasOpeningBoard(s)) fail('OPENING_BOARD_REQUIRED');
      if (requestByEncounter.has(op.definitionId)) fail('OPENING_REQUEST_UNAVAILABLE');
      if (isOldSluiceEncounterId(op.definitionId) || isOldTownGuardhouseEncounterId(op.definitionId) || isBellTowerRuinsEncounterId(op.definitionId) || isCollapsedBarracksEncounterId(op.definitionId) || isInnerOssuaryEncounterId(op.definitionId) || isExecutionHallEncounterId(op.definitionId) || isRegisteredDefinitionEncounterId(op.definitionId)) fail('OPENING_AREA_UNAVAILABLE');
      startOpeningEncounter(s, c, beginEncounter, op.definitionId);
      return true;
    }
    case 'OPENING_ACKNOWLEDGE': {
      if (!Object.values(s.story!.results).some(r => r.resultId === op.resultId && r.ownerId === s.identity.protagonistId)) fail('UNKNOWN_VISIBLE_RESULT');
      if (!s.presentation!.acknowledgedResultIds.includes(op.resultId)) s.presentation!.acknowledgedResultIds.push(op.resultId);
      return true;
    }
    default: return false;
  }
}
export function depthBossBindingChance(s: NecromanceSave, encounterId: string) {
  const id = s.story?.encounters[encounterId]?.definitionId;
  if (!id) return undefined;
  const door = getRegisteredDefinitionEncounter(id, s.rules.rulesetVersion)?.area.depthBoss;
  return door?.encounterId === id ? door.bindingChanceBps : undefined;
}

export function openingBodyEligible(s: NecromanceSave) {
  const encounter = s.story!.encounters[s.combat!.encounterId]; if (!encounter) return fail('UNQUALIFIED_OPENING_ENCOUNTER');
  const definition = isLegacyPreMonsterVarietySave(s)
    ? openingEncounterDefinitionForLegacy(encounter.definitionId)
    : resolveNecromanceEncounterDefinition(encounter.definitionId, s.rules.rulesetVersion);
  return s.combat?.control?.objective !== 'RESCUE' && definition.origin === 'ECOLOGICAL_MONSTER' && enemyTargetFromEncounterRef(definition).kind === 'SPECIES';
}
export function observeOpeningOperation(s: NecromanceSave, c: Command) {
  const story = s.story!;
  if (c.operation.kind === 'ACQUIRE' && c.operation.opportunityId === story.firstOpportunityId) {
    const result = s.events.outbox.find(e => e.causeCommandId === c.commandId && e.kind === 'ACQUISITION_RESOLVED')!;
    commitIfAbsent(s, c, 'NBO_DECIDE', [result.eventId]);
  }
  const b = s.combat;
  if (!story.activeEncounterId || !b || b.phase !== 'SETTLED') return;
  const encounter = story.encounters[story.activeEncounterId];
  const definition = isLegacyPreMonsterVarietySave(s)
    ? openingEncounterDefinitionForLegacy(encounter.definitionId)
    : resolveNecromanceEncounterDefinition(encounter.definitionId, s.rules.rulesetVersion);
  if (b.encounterId !== story.activeEncounterId || !b.outcome) fail('OPENING_ENCOUNTER_MISMATCH');
  encounter.outcome = b.outcome; encounter.resultId = stableId(b.outcome === 'VICTORY' ? 'victory' : 'encounter_outcome', b.encounterId);
  encounter.opportunityId = s.ownership.opportunities.find(o => o.encounterId === b.encounterId)?.opportunityId ?? null;
  story.activeEncounterId = null;
  if (b.outcome === 'VICTORY') {
    if (definition.eventId) commitIfAbsent(s, c, definition.eventId, [encounter.resultId]);
    if (definition.id === 'NBO_ENCOUNTER_GUARDIAN' && hasNecromanceOpeningFlow(s)) recordGuardianAftermath(s, c);
    if (definition.id === 'NBO_ENCOUNTER_FIRST') story.firstOpportunityId = encounter.opportunityId;
    if (definition.id === 'NBO_ENCOUNTER_SLUICE_BOSS') {
      emit(s, c, 'OPENING_AREA_CLEARED', { areaId: Sluice.id, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId });
    }
    if (definition.id === 'NBO_ENCOUNTER_GUARDHOUSE_BOSS') {
      emit(s, c, 'OPENING_AREA_CLEARED', { areaId: Guardhouse.id, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId });
    }
    const boardHistory = openingBoardHistory(s);
    if (boardHistory.activeArea === BellTower.id) {
      const currentTileId = boardHistory.bellTower.path.at(-1);
      const currentTile = currentTileId && Object.hasOwn(BellTower.tiles, currentTileId)
        ? BellTower.tiles[currentTileId as BellTowerRuinsTileId]
        : undefined;
      if (currentTile && 'grantsKey' in currentTile && currentTile.grantsKey && !boardHistory.bellTower.keys.has(currentTile.grantsKey)) {
        emit(s, c, 'OPENING_BOARD_KEY_FOUND', {
          areaId: BellTower.id,
          tileId: currentTileId,
          keyId: currentTile.grantsKey,
          causeResultId: encounter.resultId,
          ownerId: s.identity.protagonistId,
        });
      }
      if (currentTile && 'grantsClue' in currentTile && currentTile.grantsClue && !boardHistory.bellTower.clues.has(currentTile.grantsClue)) {
        emit(s, c, 'OPENING_BOARD_CLUE_FOUND', {
          areaId: BellTower.id,
          tileId: currentTileId,
          clueId: currentTile.grantsClue,
          causeResultId: encounter.resultId,
          ownerId: s.identity.protagonistId,
        });
      }
      if (definition.id === BellTowerMidboss.encounter.id) {
        emit(s, c, 'OPENING_AREA_CLEARED', { areaId: BellTower.id, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId });
      }
    }
    if (definition.id === CollapsedBarracks.encounters.ENC_BARRACKS_BOSS.id) {
      emit(s, c, 'OPENING_AREA_CLEARED', { areaId: CollapsedBarracks.id, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId });
    }
    if (definition.id === InnerOssuary.encounters.ENC_OSSUARY_BOSS.id) {
      emit(s, c, 'OPENING_AREA_CLEARED', { areaId: InnerOssuary.id, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId });
    }
    if (definition.id === ExecutionHall.encounters.ENC_EXECUTION_HALL_BOSS.id) {
      emit(s, c, 'OPENING_AREA_CLEARED', { areaId: ExecutionHall.id, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId });
    }
    if (boardHistory.activeArea && isRegisteredDefinitionAreaId(boardHistory.activeArea)) {
      const activeAreaDef = getRegisteredRegionArea(boardHistory.activeArea)!.area;
      const areaHistory = boardHistory.definitionAreas[boardHistory.activeArea];
      const currentTileId = areaHistory?.path.at(-1);
      const currentTile = currentTileId ? activeAreaDef.tiles.find(t => t.id === currentTileId) : undefined;
      if (currentTile?.grantsKey && areaHistory && !areaHistory.keys.has(currentTile.grantsKey)) {
        emit(s, c, 'OPENING_BOARD_KEY_FOUND', {
          areaId: activeAreaDef.areaId,
          tileId: currentTileId,
          keyId: currentTile.grantsKey,
          causeResultId: encounter.resultId,
          ownerId: s.identity.protagonistId,
        });
      }
      if (currentTile?.grantsClue && areaHistory && !areaHistory.clues.has(currentTile.grantsClue)) {
        emit(s, c, 'OPENING_BOARD_CLUE_FOUND', {
          areaId: activeAreaDef.areaId,
          tileId: currentTileId,
          clueId: currentTile.grantsClue,
          causeResultId: encounter.resultId,
          ownerId: s.identity.protagonistId,
        });
      }
      if (definition.id === activeAreaDef.boss.encounterId) {
        emit(s, c, 'OPENING_AREA_CLEARED', { areaId: activeAreaDef.areaId, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId });
      }
    }
    const request = requestByEncounter.get(definition.id) ?? getRegisteredQuestByEncounter(definition.id, s.rules.rulesetVersion)?.quest;
    if (request) {
      if ('rewardXp' in request && !boardHistory.completed.has(request.id)) {
        grantOpeningRequestXp(s, c, request.id, request.rewardXp);
      }
      emit(s, c, 'OPENING_REQUEST_COMPLETED', {
        requestId: request.id, causeResultId: encounter.resultId, ownerId: s.identity.protagonistId,
      });
    }
  } else if (b.outcome === 'DEFEAT') {
    const inStandardArea = isOldSluiceEncounterId(definition.id) || isOldTownGuardhouseEncounterId(definition.id) || isBellTowerRuinsEncounterId(definition.id) || isCollapsedBarracksEncounterId(definition.id) || isInnerOssuaryEncounterId(definition.id) || isExecutionHallEncounterId(definition.id) || isBellTowerMidbossEncounterId(definition.id) || isRegisteredDefinitionEncounterId(definition.id, s.rules.rulesetVersion);
    s.expedition.siteId = !inStandardArea && s.expedition.registeredSafeSiteIds!.includes('D1_SAFE') ? 'D1_SAFE' : 'B0';
    emit(s, c, 'ROUTE_RETREATED', { ownerId: s.identity.protagonistId, destinationId: s.expedition.siteId, causeResultId: encounter.resultId });
  }
}
/** Runtime facts only. The formal text package and scene projection belong to NB3-03. */
export function getNecromanceOpeningProgress(s: NecromanceSave) {
  if (!hasOpeningRuntime(s)) return fail('OPENING_RUNTIME_REQUIRED');
  const location = R.site(s.expedition.siteId!), stopped = s.combat !== null && s.combat.phase !== 'SETTLED', pending = s.ownership.opportunities.filter(o => o.choice === null);
  const available = !stopped && pending.length === 0;
  const unitedFlow = hasNecromanceOpeningFlow(s);
  const moves = available && (!hasOpeningBoard(s) || location.id === 'B0') ? R.snapshot().edges.filter(e => (e.a === location.id || e.b === location.id) &&
    (known(s, e.requiresFact) || unitedFlow && location.id === 'B0' && e.b === 'D1_ENTRY')).map(e => R.site(e.a === location.id ? e.b : e.a)) : [];
  const investigations = available ? R.snapshot().investigations.filter(i => i.siteId === location.id && !s.story!.results[i.eventId] && R.event(i.eventId).requires.every(f => known(s, f))).map(i => ({ id: i.id, label: i.label })) : [];
  const encounters = available && !hasOpeningBoard(s) ? R.snapshot().encounters.filter(e => e.siteId === location.id && e.requires.every(f => known(s, f)) && (!e.once || !e.eventId || !s.story!.results[e.eventId])).map(e => ({ id: e.id, rank: e.rank })) : [];
  const full = s.ownership.ownedIds.length >= undeadCapacity(s.rules.rulesetVersion);
  const bindingChance = !full && hasNecromanceCycleRewards(s.rules.rulesetVersion)
    ? firstBindingGuaranteed(s) ? necromanceOpeningPreparationRules.firstBindingChanceBps : necromanceCycleRules.bindingChanceBps
    : null;
  const choices: NonNullable<Opportunity['choice']>[] = full ? ['MATERIAL', 'PASS'] : ['ACQUIRE', 'MATERIAL', 'PASS'];
  return { scope: 'OPENING_RUNTIME_FACTS_NOT_NARRATIVE_PROJECTION', rulesetVersion: s.rules.rulesetVersion, location,
    complete: known(s, 'NBO_FIRST_LOOP_RETURNED'), narrativePackageAvailable: s.rules.rulesetVersion === NECROMANCE_NARRATIVE_VERSION || isNecromanceWorldVersion(s.rules.rulesetVersion), stateChanged: false,
    canBegin: available && location.id === 'B0' && !known(s, 'NBO_PURPOSE') && !unitedFlow,
    moves, investigations, encounters, pendingAcquisitions: pending.map(o => ({ opportunityId: o.opportunityId, choices: [...choices],
      ...(bindingChance === null ? {} : { bindingChanceBps: depthBossBindingChance(s, o.encounterId) ?? bindingChance }) })),
    knownResults: Object.values(s.story!.results).map(r => ({ eventId: r.definitionId, resultId: r.resultId, acknowledged: s.presentation!.acknowledgedResultIds.includes(r.resultId) })) };
}
