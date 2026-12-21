import { NECROMANCE_CAMPAIGN_CITY_VERSION, NECROMANCE_CAMPAIGN_FORT_VERSION, NECROMANCE_CAMPAIGN_TEMPLE_VERSION, NECROMANCE_CAMPAIGN_BASIN_VERSION,
  NECROMANCE_CAMPAIGN_GATEWAY_VERSION, NECROMANCE_CAMPAIGN_FOREST_VERSION, NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION, NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION, NECROMANCE_CAMPAIGN_FINALE_VERSION, NECROMANCE_CAMPAIGN_COMMANDER_VERSION,
  campaignCityRules as City, campaignFortRules as Fort, campaignTempleRules as Temple, campaignBasinRules as Basin,
  campaignGatewayRules as Gateway, campaignForestRules as Forest, campaignCastleGateRules as CastleGate, campaignThroneApproachRules as Throne,
  campaignFinaleRules as Finale, campaignCommanderRules as Commander, campaignAwakeningRules as Awakening, hasNecromanceStoryAwakening,
  NECROMANCE_CAMPAIGN_ROUTE_VERSION, campaignRouteRules, campaignEntryRules as Rules, NecromanceCampaignPackage,
  necromanceCampaignTravel, supportsNecromanceCampaignStage,
  NECROMANCE_REGIONAL_GENERATOR, NecromanceRegionalRules,
  hasNecromanceEquipmentStage1, hasNecromanceEquipmentSystem, hasNecromanceCommanderStage, NECROMANCE_EQUIPMENT_SLOTS, NecromanceEquipmentRules, necromanceEquipmentTuning, necromanceEquipmentInventoryLimit } from '@necromance/cardinal-engine';
import { emitNecromanceEvent as emit, stableId, actorStats } from '../necromance/NecromanceRuntime.js';
import type { Command, NecromanceSave, Operation } from '../necromance/NecromanceState.js';
import { fail } from '../necromance/NecromanceValidation.js';

export interface CampaignProgress {
  active: boolean;
  depth: number;
  connectedThrough: number;
  surveyed: number[];
  huntVictories: number[];
  encounterId: string | null;
  contactResultId: string | null;
  ridgeResultId?: string;
  traditionResultId?: string;
  commanderLegacyPassage?: true;
  commanderVictoryResultId?: string;
  commanderDuelResultId?: string;
  knightWitnessId?: string;
  knightVictoryResultId?: string;
  knightResultId?: string;
  tradeRecordId?: string;
  deputyResultId?: string;
  banditResultId?: string;
  surveillanceResultId?: string;
  forestTraceResultId?: string;
  predecessorVictoryResultId?: string;
  forestReleaseResultId?: string;
  heroResolveResultId?: string;
  researchTraceResultId?: string;
  throneApproachResultId?: string;
  monarchVictoryResultId?: string;
  monarchResultId?: string;
  peaceResultId?: string;
  resistanceResultId?: string;
  watcherResultId?: string;
}
const hasCommander = (s: NecromanceSave) => hasNecromanceCommanderStage(s.rules.rulesetVersion);
const hasFinale = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_FINALE_VERSION);
const hasThroneApproach = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION);
const hasCastleGate = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION);
const hasForest = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_FOREST_VERSION);
const hasGateway = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_GATEWAY_VERSION);
const hasBasin = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_BASIN_VERSION);
const hasTemple = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_TEMPLE_VERSION);
const hasFort = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_FORT_VERSION);
const hasCity = (s: NecromanceSave) => supportsNecromanceCampaignStage(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CITY_VERSION);
const travel = (s: NecromanceSave) => necromanceCampaignTravel(s.rules.rulesetVersion);
const stopAt = (s: NecromanceSave) => travel(s).stops.find(stop => stop.depth === s.campaign!.depth);
const isBasinRescue = (s: NecromanceSave) => hasBasin(s) && s.campaign!.depth === Basin.rescueDepth;
const isRescueDepth = (s: NecromanceSave) => hasCity(s) && s.campaign!.depth === City.rescueDepth || isBasinRescue(s);
const isCastleDefense = (s: NecromanceSave) => hasCastleGate(s) && s.campaign!.depth === CastleGate.defenseDepth;
const isThroneDefense = (s: NecromanceSave) => hasThroneApproach(s) && s.campaign!.depth === Throne.defenseDepth;
const requiredDefense = (s: NecromanceSave) => isCastleDefense(s) ? CastleGate : isThroneDefense(s) ? Throne : null;
function blockadeReturnDepth(s: NecromanceSave) {
  const depth = s.campaign!.depth;
  if (hasFort(s) && depth === Fort.blockadeDepth) return Fort.campDepth;
  if (hasGateway(s) && depth === Gateway.blockadeDepth) return Gateway.campDepth;
  if (isCastleDefense(s)) return CastleGate.campDepth;
  if (hasThroneApproach(s) && depth === Throne.researchBlockadeDepth) return Throne.researchCampDepth;
  if (isThroneDefense(s)) return Throne.approachStartsAt;
  return null;
}
const isKnightDepth = (s: NecromanceSave) => hasTemple(s) && s.campaign!.depth === Temple.knightDepth;
const isCommanderDepth = (s: NecromanceSave) => hasCommander(s) && s.campaign!.depth === Commander.depth && !s.campaign!.commanderLegacyPassage;
const isPredecessorDepth = (s: NecromanceSave) => hasForest(s) && s.campaign!.depth === Forest.predecessorDepth;
const isFinaleDepth = (s: NecromanceSave) => hasFinale(s) && s.campaign!.depth === Finale.depth;
const canConfrontMonarch = (s: NecromanceSave) => isFinaleDepth(s) && Boolean(s.campaign!.throneApproachResultId) && !s.campaign!.monarchVictoryResultId;
function availableRefitDepth(s: NecromanceSave) {
  const depth = s.campaign!.depth;
  if (!s.campaign!.active || s.expedition.location !== 'SAFE') return null;
  const isCamp = (hasTemple(s) && depth === Temple.campDepth || hasForest(s) && depth === Forest.campDepth ||
    hasCastleGate(s) && depth === CastleGate.campDepth || hasThroneApproach(s) && depth === Throne.approachStartsAt ||
    hasFinale(s) && depth === Finale.campDepth || hasCommander(s) && depth === Fort.campDepth);
  if (!isCamp) return null;
  if (hasNecromanceEquipmentSystem(s.rules.rulesetVersion) && s.inventory.equipment) {
    const eq = s.inventory.equipment;
    const hasUnderleveledSlot = NECROMANCE_EQUIPMENT_SLOTS.some(slot => {
      const item = eq.items.find(i => i.id === eq.equipped[slot]);
      return !item || item.depth < depth;
    });
    return hasUnderleveledSlot ? depth : null;
  }
  if (s.inventory.weapon.depth >= depth) return null;
  return depth;
}
function contactAt(s: NecromanceSave) {
  const { depth } = s.campaign!;
  if (depth === Rules.reachableDepth) return { beatId: 'NB_BEAT_GUILD_CONTACT', resultKey: 'contactResultId' } as const;
  if (hasCity(s) && depth === City.reachableDepth) return { beatId: City.ridgeBeatId, resultKey: 'ridgeResultId' } as const;
  if (isCommanderDepth(s)) return { beatId: Commander.beatId, resultKey: 'commanderDuelResultId' } as const;
  if (hasFort(s) && depth === Fort.traditionDepth) return { beatId: Fort.traditionBeatId, resultKey: 'traditionResultId' } as const;
  if (isKnightDepth(s)) return { beatId: Temple.knightBeatId, resultKey: 'knightResultId' } as const;
  if (hasBasin(s) && depth === Basin.tradeDepth) return { beatId: Basin.tradeBeatId, resultKey: 'deputyResultId' } as const;
  if (hasGateway(s) && depth === Gateway.reunionDepth) return { beatId: Gateway.reunionBeatId, resultKey: 'banditResultId' } as const;
  if (hasGateway(s) && depth === Gateway.surveillanceDepth) return { beatId: Gateway.surveillanceBeatId, resultKey: 'surveillanceResultId' } as const;
  if (hasForest(s) && depth === Forest.traceDepth) return { beatId: Forest.traceBeatId, resultKey: 'forestTraceResultId' } as const;
  if (isPredecessorDepth(s)) return { beatId: Forest.releaseBeatId, resultKey: 'forestReleaseResultId' } as const;
  if (hasCastleGate(s) && depth === CastleGate.resolveDepth) return { beatId: CastleGate.resolveBeatId, resultKey: 'heroResolveResultId' } as const;
  if (hasThroneApproach(s) && depth === Throne.researchDepth) return { beatId: Throne.researchBeatId, resultKey: 'researchTraceResultId' } as const;
  if (hasThroneApproach(s) && depth === Throne.reachableDepth) return { beatId: Throne.approachBeatId, resultKey: 'throneApproachResultId' } as const;
  if (isFinaleDepth(s)) return Finale.scenes.find(scene => !s.campaign![scene.resultKey]) ?? null;
  return null;
}
const canAwakenForm = (s: NecromanceSave) => hasNecromanceStoryAwakening(s.rules.rulesetVersion) &&
  s.campaign!.depth >= Awakening.depth && Boolean(s.campaign!.heroResolveResultId) && s.progression.formLearning === null;

const canLeaveDepth = (s: NecromanceSave) => {
  const contact = contactAt(s);
  return s.campaign!.depth < travel(s).end && !needsSurvey(s) && (!contact || Boolean(s.campaign![contact.resultKey])) &&
    (s.campaign!.depth !== Awakening.depth || !canAwakenForm(s)) &&
    (!requiredDefense(s) || s.campaign!.huntVictories.includes(s.campaign!.depth));
};
const needsSurvey = (s: NecromanceSave) => {
  const state = s.campaign!;
  return state.depth < travel(s).end && !state.surveyed.includes(state.depth) &&
    (!travel(s).groupedTravel || Boolean(stopAt(s)));
};
function nextDepth(s: NecromanceSave) {
  const depth = s.campaign!.depth;
  if (!travel(s).groupedTravel) return depth + 1;
  return travel(s).waypoints.find(stop => stop > depth) ?? depth;
}
function canHuntHere(s: NecromanceSave) {
  const state = s.campaign!;
  if (isCastleDefense(s)) return Boolean(state.heroResolveResultId) && !state.huntVictories.includes(state.depth);
  if (isThroneDefense(s)) return Boolean(state.researchTraceResultId) && !state.huntVictories.includes(state.depth);
  const optionalEncounter = Rules.huntDepths.includes(state.depth) || isRescueDepth(s) || blockadeReturnDepth(s) !== null && needsSurvey(s);
  return optionalEncounter && !state.huntVictories.includes(state.depth) &&
    (!isBasinRescue(s) || needsSurvey(s)) && (travel(s).groupedTravel || state.surveyed.includes(state.depth));
}

export function initializeNecromanceCampaign(s: NecromanceSave) {
  s.schemaVersion = '1.6.0';
  s.campaign = { active: false, depth: 1, connectedThrough: 1, surveyed: [1], huntVictories: [], encounterId: null, contactResultId: null };
}

export function preservePassedCommanderRoute(s: NecromanceSave) {
  if (hasCommander(s) && s.campaign!.connectedThrough > Commander.depth) s.campaign!.commanderLegacyPassage = true;
}

function regional(s: NecromanceSave) {
  return NecromanceRegionalRules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed: s.identity.seed, depth: s.campaign!.depth });
}
function idle(s: NecromanceSave) {
  if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE');
  if (s.ownership.opportunities.some(o => o.choice === null)) fail('ACQUISITION_CHOICE_REQUIRED');
  if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
}
function recordCampaignScene(s: NecromanceSave, resultId: string, beatId: string) {
  const groupKey = resultId + ':' + beatId;
  s.presentation!.narrative!.entries.push({ entryId: stableId('story_entry', s.worldId, groupKey), sceneId: beatId,
    groupKey, sourceResultId: resultId, observedAtRevision: s.revision + 1, siteId: 'CAMPAIGN_D' + s.campaign!.depth, bindings: {} });
}
function travelBlock(s: NecromanceSave) {
  if (s.inventory.resourcesByOwner[s.identity.protagonistId].hp <= 0) return 'RECOVERY_REQUIRED';
  if (s.ownership.deployedIds.some(id => s.actors.undeadById[id].dispersedExpeditionId !== null)) return 'RECONSTRUCTION_REQUIRED';
  return null;
}
function requireTravelReady(s: NecromanceSave) {
  const block = travelBlock(s);
  if (block) fail(block);
}
function returnToBase(s: NecromanceSave) {
  s.campaign!.active = false;
  s.campaign!.depth = Rules.firstDepth;
  s.expedition.location = 'SAFE';
  s.expedition.depth = Rules.firstDepth;
  s.expedition.id = null;
}
function regionLocation(s: NecromanceSave, depth: number) {
  s.campaign!.depth = depth;
  s.expedition.depth = depth;
  if (travel(s).safeDepths.includes(depth)) {
    s.expedition.location = 'SAFE'; s.expedition.id = null;
    if (!s.expedition.registeredSafeDepths.includes(depth)) s.expedition.registeredSafeDepths.push(depth);
    s.progression.highestSafeDepth = Math.max(s.progression.highestSafeDepth, depth);
  } else {
    s.expedition.location = 'FIELD';
    if (!s.expedition.id) s.expedition.id = stableId('expedition', s.worldId, ++s.expedition.serial);
  }
}
export function resolveCampaignOperation(s: NecromanceSave, c: Command,
  begin: (s: NecromanceSave, c: Command, op: Extract<Operation, { kind: 'TACTICAL_ENCOUNTER' }>) => void) {
  const op = c.operation;
  if (!op.kind.startsWith('CAMPAIGN_')) {
    if (s.campaign?.active && (op.kind.startsWith('OPENING_') || ['RETURN', 'WORLD_OBSERVE_SUPPLY', 'WORLD_BUY_MEDICINE'].includes(op.kind) ||
      op.kind === 'UPGRADE_EXECUTION' && !supportsNecromanceCampaignStage(op.rulesetVersion, NECROMANCE_CAMPAIGN_ROUTE_VERSION))) {
      fail('CAMPAIGN_ROUTE_REQUIRED');
    }
    return false;
  }
  const state = s.campaign;
  if (!state) fail('CAMPAIGN_VERSION_REQUIRED');
  idle(s);
  switch (op.kind) {
    case 'CAMPAIGN_ENTER':
      if (state.active || s.expedition.siteId !== 'B0' || !s.story?.results.NBO_RETURN) fail('CAMPAIGN_OPENING_RETURN_REQUIRED');
      requireTravelReady(s);
      s.combat = null; state.active = true; regionLocation(s, state.connectedThrough);
      emit(s, c, 'CAMPAIGN_ENTERED', { depth: state.depth, ownerId: s.identity.protagonistId });
      return true;
    case 'CAMPAIGN_RETURN':
      if (!state.active) fail('CAMPAIGN_ROUTE_REQUIRED');
      returnToBase(s);
      emit(s, c, 'CAMPAIGN_RETURNED', { depth: state.connectedThrough });
      return true;
    case 'CAMPAIGN_SURVEY':
      if (!state.active || !needsSurvey(s)) fail('CAMPAIGN_SURVEY_UNAVAILABLE');
      state.surveyed.push(state.depth);
      if (hasNecromanceEquipmentSystem(s.rules.rulesetVersion) && s.inventory.equipment && !hasNecromanceEquipmentStage1(s.rules.rulesetVersion)) {
        s.inventory.equipment.lottery.unlockedDepth = Math.max(s.inventory.equipment.lottery.unlockedDepth, state.depth);
        s.inventory.equipment.lottery.cachedBaseUniqueRate = Math.min(necromanceEquipmentTuning.maxBaseUniqueRate, s.inventory.equipment.lottery.cachedBaseUniqueRate + necromanceEquipmentTuning.baseUniqueRatePerMilestone);
      }
      if (isBasinRescue(s)) state.tradeRecordId = stableId('campaign_trade_record', s.worldId, state.depth);
      emit(s, c, 'CAMPAIGN_SURVEYED', { depth: state.depth, ownerId: s.identity.protagonistId,
        ...(isBasinRescue(s) ? { tradeRecordId: state.tradeRecordId } : {}) });
      return true;
    case 'CAMPAIGN_REFIT': {
      const depth = availableRefitDepth(s);
      if (depth === null) fail('CAMPAIGN_REFIT_UNAVAILABLE');
      const previousWeaponId = s.inventory.weapon.id;
      if (hasNecromanceEquipmentSystem(s.rules.rulesetVersion) && s.inventory.equipment) {
        const eq = s.inventory.equipment;
        for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
          const currentItem = eq.items.find(i => i.id === eq.equipped[slot]);
          if (!currentItem || currentItem.depth < depth) {
            const archetype = currentItem?.archetype ?? 'BASTION';
            const newItemId = stableId('campaign_equip', s.worldId, slot, depth);
            const newItem = NecromanceEquipmentRules.buildItem({
              id: newItemId,
              slot,
              archetype,
              rarity: 'COMMON',
              depth,
              plusLevel: 0,
              ...(hasNecromanceEquipmentStage1(s.rules.rulesetVersion) ? { rulesetVersion: s.rules.rulesetVersion } : {}),
            });
            const oldIdx = eq.items.findIndex(i => i.id === currentItem?.id);
            if (oldIdx >= 0) {
              eq.items[oldIdx] = newItem;
            } else if (eq.items.length < necromanceEquipmentInventoryLimit(s.rules.rulesetVersion)) {
              eq.items.push(newItem);
            }
            eq.equipped[slot] = newItem.id;
          }
        }
        s.inventory.weapon = { id: eq.equipped.WEAPON, depth };
        const heroStats = actorStats(s, s.identity.protagonistId);
        s.inventory.resourcesByOwner[s.identity.protagonistId] = { hp: heroStats.maxHp, sp: heroStats.maxSp };
        for (const id of s.ownership.ownedIds) {
          if (s.actors.undeadById[id]?.dispersedExpeditionId === null) {
            const uStats = actorStats(s, id);
            s.inventory.resourcesByOwner[id] = { hp: uStats.maxHp, sp: uStats.maxSp };
          }
        }
      } else {
        s.inventory.weapon = { id: stableId('campaign_weapon', s.worldId, depth), depth };
      }
      emit(s, c, 'CAMPAIGN_WEAPON_REFITTED', { ownerId: s.identity.protagonistId, previousWeaponId, weapon: { ...s.inventory.weapon } });
      return true;
    }
    case 'CAMPAIGN_DESCEND':
      if (!state.active || !canLeaveDepth(s)) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
      if (s.expedition.location === 'SAFE') requireTravelReady(s);
      {
        const destination = nextDepth(s);
        for (let depth = state.depth + 1; depth <= destination; depth++) {
          regionLocation(s, depth);
          emit(s, c, 'CAMPAIGN_REACHED', { depth, ownerId: s.identity.protagonistId });
        }
        state.connectedThrough = Math.max(state.connectedThrough, destination);
      }
      return true;
    case 'CAMPAIGN_HUNT': {
      if (!state.active || !canHuntHere(s)) fail('CAMPAIGN_HUNT_UNAVAILABLE');
      const job = regional(s).work.habitat;
      const defense = requiredDefense(s);
      const supplyCost = defense ? 0 : job.supplyCost;
      if ((blockadeReturnDepth(s) === null && supplyCost) || (isRescueDepth(s) ? job.objective !== 'RESCUE' : !job.body || job.objective !== 'DEFEAT')) fail('CAMPAIGN_HUNT_UNAVAILABLE');
      if (s.inventory.wallet.col < supplyCost) fail('REGIONAL_INSUFFICIENT_COL');
      begin(s, c, { kind: 'TACTICAL_ENCOUNTER', speciesId: job.encounter.speciesId, rank: defense?.defenseRank ?? job.encounter.rank,
        objective: job.objective, hazard: job.hazard, enemyInitiative: false });
      if (supplyCost) {
        s.inventory.wallet.col -= supplyCost;
        emit(s, c, 'CAMPAIGN_PROVISIONS_SPENT', { depth: state.depth, col: supplyCost, encounterId: s.combat!.encounterId });
      }
      state.encounterId = s.combat!.encounterId;
      return true;
    }
    case 'CAMPAIGN_CONFRONT': {
      const predecessor = isPredecessorDepth(s);
      const monarch = canConfrontMonarch(s);
      const commander = isCommanderDepth(s) && !state.commanderVictoryResultId;
      const canStart = monarch || commander || (predecessor ? !state.predecessorVictoryResultId : isKnightDepth(s) && !state.knightVictoryResultId);
      if (!state.active || !canStart) fail('CAMPAIGN_CONFRONT_UNAVAILABLE');
      const beatId = monarch ? Finale.scenes[0].beatId : commander ? Commander.beatId : predecessor ? Forest.releaseBeatId : Temple.knightBeatId;
      const scene = NecromanceCampaignPackage.registered(s.rules.rulesetVersion).scenes.find(scene => scene.beatId === beatId)!;
      const facts = s.knowledge!.factsByViewer[s.identity.protagonistId];
      const prerequisite = monarch ? state.throneApproachResultId : commander ? state.ridgeResultId : predecessor ? state.forestTraceResultId : state.traditionResultId;
      if (!prerequisite || scene.requiresFacts.some(id => !facts[id])) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
      const enemy = monarch ? Finale.encounter : commander ? Commander.encounter : predecessor ? Forest.encounter : Temple.encounter;
      begin(s, c, { kind: 'TACTICAL_ENCOUNTER', speciesId: enemy.scalingSpeciesId, rank: enemy.rank,
        objective: 'DEFEAT', hazard: enemy.hazard, enemyInitiative: predecessor || commander && Commander.encounter.enemyInitiative });
      s.combat!.storyActor = { origin: { ...enemy.origin }, label: enemy.label, ...(predecessor ? { commanderIntervened: false } : {}) };
      state.encounterId = s.combat!.encounterId;
      if (isKnightDepth(s) && !state.knightWitnessId) {
        state.knightWitnessId = stableId('campaign_witness', s.worldId, Temple.knightBeatId);
        emit(s, c, 'CAMPAIGN_KNIGHT_WITNESSED', { resultId: state.knightWitnessId, encounterId: state.encounterId, ownerId: s.identity.protagonistId });
      }
      return true;
    }
    case 'CAMPAIGN_CONTACT': {
      if (state.active && canAwakenForm(s)) {
        const hero = s.identity.protagonistId;
        const facts = s.knowledge!.factsByViewer[hero];
        const causalResolveResultId = state.heroResolveResultId!;
        if (Awakening.requiresFacts.some(id => facts[id]?.sourceResultId !== causalResolveResultId)) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
        const sourceResultId = stableId('campaign_result', s.worldId, Awakening.beatId);
        s.progression.formLearning = { sourceResultId, scope: Awakening.learningScope };
        recordCampaignScene(s, sourceResultId, Awakening.beatId);
        emit(s, c, 'STORY_FORM_LEARNED', { sourceResultId, scope: Awakening.learningScope, beatId: Awakening.beatId,
          depth: state.depth, ownerId: hero, companionSoulId: s.identity.cohabitingSoulId, causalResolveResultId });
        return true;
      }
      const contact = contactAt(s);
      if (!state.active || !contact || state[contact.resultKey]) fail('CAMPAIGN_CONTACT_UNAVAILABLE');
      if (isKnightDepth(s) && !state.knightVictoryResultId) fail('CAMPAIGN_KNIGHT_VICTORY_REQUIRED');
      if (isCommanderDepth(s) && !state.commanderVictoryResultId) fail('CAMPAIGN_COMMANDER_VICTORY_REQUIRED');
      if (isPredecessorDepth(s) && !state.predecessorVictoryResultId) fail('CAMPAIGN_PREDECESSOR_VICTORY_REQUIRED');
      if (isFinaleDepth(s) && !state.monarchVictoryResultId) fail('CAMPAIGN_MONARCH_VICTORY_REQUIRED');
      if (contact.resultKey === 'deputyResultId' && (!state.tradeRecordId || !state.knightResultId)) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
      if (contact.resultKey === 'surveillanceResultId' && (!state.banditResultId || !state.surveyed.includes(Gateway.blockadeDepth))) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
      if (contact.resultKey === 'throneApproachResultId' && !state.huntVictories.includes(Throne.defenseDepth)) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
      const { beatId, resultKey } = contact;
      const scene = NecromanceCampaignPackage.registered(s.rules.rulesetVersion).scenes.find(scene => scene.beatId === beatId)!;
      const hero = s.identity.protagonistId;
      const facts = s.knowledge!.factsByViewer[hero];
      if (scene.requiresFacts.some(id => !facts[id])) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
      const resultId = stableId('campaign_result', s.worldId, scene.beatId);
      state[resultKey] = resultId;
      for (const factId of scene.grantsFacts) {
        facts[factId] = { sourceResultId: resultId, observationId: stableId('campaign_fact', resultId, factId),
          observedByCommandId: c.commandId, observedAtRevision: s.revision + 1 };
      }
      if (hasNecromanceEquipmentSystem(s.rules.rulesetVersion) && s.inventory.equipment && !hasNecromanceEquipmentStage1(s.rules.rulesetVersion)) {
        s.inventory.equipment.lottery.unlockedDepth = Math.max(s.inventory.equipment.lottery.unlockedDepth, state.depth);
        s.inventory.equipment.lottery.cachedBaseUniqueRate = Math.min(necromanceEquipmentTuning.maxBaseUniqueRate, s.inventory.equipment.lottery.cachedBaseUniqueRate + necromanceEquipmentTuning.baseUniqueRatePerMilestone);
      }
      recordCampaignScene(s, resultId, scene.beatId);
      emit(s, c, 'CAMPAIGN_CONTACT_RECORDED', { resultId, beatId: scene.beatId, ownerId: hero, depth: state.depth,
        ...(isKnightDepth(s) ? { causalVictoryResultId: state.knightVictoryResultId, origin: Temple.encounter.origin } : {}),
        ...(resultKey === 'commanderDuelResultId' ? { causalVictoryResultId: state.commanderVictoryResultId,
          commanderId: Commander.encounter.origin.sourceId, outcome: 'NONLETHAL' } : {}),
        ...(resultKey === 'traditionResultId' && state.commanderDuelResultId ? { causalDuelResultId: state.commanderDuelResultId } : {}),
        ...(resultKey === 'deputyResultId' ? { performerRole: 'GUILD_LEADER', causalTradeRecordId: state.tradeRecordId } : {}),
        ...(resultKey === 'surveillanceResultId' ? { causalCooperationResultId: state.banditResultId, clearedDepth: Gateway.blockadeDepth } : {}),
        ...(resultKey === 'forestReleaseResultId' ? { causalVictoryResultId: state.predecessorVictoryResultId,
          causalTraceResultId: state.forestTraceResultId, origin: Forest.encounter.origin } : {}),
        ...(resultKey === 'heroResolveResultId' ? { causalReleaseResultId: state.forestReleaseResultId, companionSoulId: s.identity.cohabitingSoulId } : {}),
        ...(resultKey === 'researchTraceResultId' ? { causalWeaponResultId: state.knightResultId } : {}),
        ...(resultKey === 'throneApproachResultId' ? { causalResearchResultId: state.researchTraceResultId,
          causalResolveResultId: state.heroResolveResultId, clearedDepth: Throne.defenseDepth } : {}),
        ...(resultKey === 'monarchResultId' ? { causalVictoryResultId: state.monarchVictoryResultId,
          causalApproachResultId: state.throneApproachResultId, origin: Finale.encounter.origin } : {}),
        ...(resultKey === 'peaceResultId' ? { causalMonarchResultId: state.monarchResultId } : {}),
        ...(resultKey === 'resistanceResultId' ? { causalPeaceResultId: state.peaceResultId, companionSoulId: s.identity.cohabitingSoulId } : {}),
        ...(resultKey === 'watcherResultId' ? { causalResistanceResultId: state.resistanceResultId } : {}) });
      return true;
    }
    default: return fail('UNKNOWN_OPERATION');
  }
}

export const isCampaignHunt = (s: NecromanceSave) => Boolean(s.combat && s.campaign?.encounterId === s.combat.encounterId);
export const campaignBodyEligible = (s: NecromanceSave) => s.combat?.control?.objective !== 'RESCUE';
export function observeCampaignOperation(s: NecromanceSave, c: Command) {
  if (!isCampaignHunt(s) || s.combat!.phase !== 'SETTLED') return;
  const state = s.campaign!;
  const knightBattle = isKnightDepth(s);
  const commanderBattle = isCommanderDepth(s);
  const predecessorBattle = isPredecessorDepth(s);
  const monarchBattle = isFinaleDepth(s);
  const blockadeCamp = blockadeReturnDepth(s);
  state.encounterId = null;
  if (monarchBattle) {
    if (s.combat!.outcome === 'VICTORY') {
      state.monarchVictoryResultId = stableId('victory', s.combat!.encounterId);
      emit(s, c, 'CAMPAIGN_MONARCH_STOPPED', { resultId: state.monarchVictoryResultId, encounterId: s.combat!.encounterId, ownerId: s.identity.protagonistId });
    } else regionLocation(s, Finale.campDepth);
  } else if (commanderBattle) {
    if (s.combat!.outcome === 'VICTORY') {
      state.commanderVictoryResultId = stableId('victory', s.combat!.encounterId);
      emit(s, c, 'CAMPAIGN_COMMANDER_STOPPED', { resultId: state.commanderVictoryResultId, encounterId: s.combat!.encounterId,
        ownerId: s.identity.protagonistId, commanderId: Commander.encounter.origin.sourceId, outcome: 'NONLETHAL' });
    } else regionLocation(s, Fort.campDepth);
  } else if (predecessorBattle) {
    if (s.combat!.outcome === 'VICTORY') {
      state.predecessorVictoryResultId = stableId('victory', s.combat!.encounterId);
      emit(s, c, 'CAMPAIGN_PREDECESSOR_STOPPED', { resultId: state.predecessorVictoryResultId, encounterId: s.combat!.encounterId, ownerId: s.identity.protagonistId });
    } else regionLocation(s, Forest.campDepth);
  } else if (knightBattle) {
    if (s.combat!.outcome === 'VICTORY') {
      state.knightVictoryResultId = stableId('victory', s.combat!.encounterId);
      emit(s, c, 'CAMPAIGN_KNIGHT_STOPPED', { resultId: state.knightVictoryResultId, encounterId: s.combat!.encounterId, ownerId: s.identity.protagonistId });
    } else regionLocation(s, Temple.campDepth);
  } else if (s.combat!.outcome === 'VICTORY') {
    state.huntVictories.push(state.depth);
    if (requiredDefense(s)) {
      emit(s, c, 'CAMPAIGN_PASSAGE_SECURED', { depth: state.depth, encounterId: s.combat!.encounterId });
    } else if (!isBasinRescue(s) && travel(s).groupedTravel && campaignRouteRules.huntSecuresPassage && needsSurvey(s)) {
      state.surveyed.push(state.depth);
      emit(s, c, 'CAMPAIGN_PASSAGE_SECURED', { depth: state.depth, encounterId: s.combat!.encounterId });
    }
  } else if (isBasinRescue(s)) regionLocation(s, Basin.campDepth);
  else if (isRescueDepth(s)) regionLocation(s, Rules.reachableDepth);
  else if (blockadeCamp !== null) regionLocation(s, blockadeCamp);
  else returnToBase(s);
  emit(s, c, knightBattle || predecessorBattle || monarchBattle || commanderBattle ? 'CAMPAIGN_CONFRONT_SETTLED' : 'CAMPAIGN_HUNT_SETTLED', { encounterId: s.combat!.encounterId, outcome: s.combat!.outcome });
}

export function projectNecromanceCampaign(s: NecromanceSave) {
  const state = s.campaign;
  if (!state) fail('CAMPAIGN_VERSION_REQUIRED');
  const atCity = state.depth === Rules.reachableDepth;
  const contact = contactAt(s);
  const inFinale = isFinaleDepth(s);
  const inThroneApproach = hasThroneApproach(s) && state.depth >= Throne.approachStartsAt;
  const inResearch = hasThroneApproach(s) && state.depth >= Throne.firstDepth && !inThroneApproach;
  const inCastleGate = hasCastleGate(s) && state.depth >= CastleGate.firstDepth;
  const inForest = hasForest(s) && state.depth >= Forest.firstDepth;
  const inGateway = hasGateway(s) && state.depth >= Gateway.campDepth;
  const inBasin = hasBasin(s) && state.depth >= Basin.campDepth;
  const inTemple = hasTemple(s) && state.depth >= Temple.campDepth;
  const inFort = hasFort(s) && state.depth >= Fort.campDepth;
  const inMountain = hasCity(s) && state.depth >= City.mountainStartsAt;
  const inCity = state.depth >= Rules.reachableDepth && !inMountain;
  const ready = (!s.combat || s.combat.phase === 'SETTLED') && !s.ownership.opportunities.some(o => o.choice === null) &&
    !s.presentation?.narrative?.cursor && !s.world?.manualPause;
  const awakeningAvailable = ready && state.active && canAwakenForm(s);
  const departureBlock = hasCity(s) && s.expedition.location === 'SAFE' ? travelBlock(s) : null;
  const blockade = !requiredDefense(s) && blockadeReturnDepth(s) !== null && canHuntHere(s) ? regional(s).work.habitat : null;
  const blockadeCost = blockade?.supplyCost ?? null;
  return { scope: hasFinale(s) ? 'CAMPAIGN_THROUGH_CH12_AND_EX_REVELATION' : hasThroneApproach(s) ? 'CAMPAIGN_THROUGH_CH11_THRONE_APPROACH' : hasCastleGate(s) ? 'CAMPAIGN_THROUGH_CH09_CASTLE_GATE' : hasForest(s) ? 'CAMPAIGN_THROUGH_CH08_FOREST' : hasGateway(s) ? 'CAMPAIGN_THROUGH_CH07_GATEWAY' : hasBasin(s) ? 'CAMPAIGN_THROUGH_CH06_BASIN' : hasTemple(s) ? 'CAMPAIGN_THROUGH_CH05_TEMPLE' : hasFort(s) ? 'CAMPAIGN_THROUGH_CH04_FORT' : hasCity(s) ? 'CAMPAIGN_THROUGH_CH03_RIDGE' : 'CAMPAIGN_ENTRY_THROUGH_CH02_FIRST_CONTACT', active: state.active, depth: state.depth,
    chapterId: inFinale ? (state.watcherResultId ? 'EX' : 'CH12') : inThroneApproach ? 'CH11' : inResearch ? 'CH10' : inCastleGate ? 'CH09' : inForest ? 'CH08' : inGateway ? 'CH07' : inBasin ? 'CH06' : inTemple ? 'CH05' : inFort ? 'CH04' : inMountain ? 'CH03' : inCity ? 'CH02' : 'CH01',
    label: inFinale ? '玉座の間' : inThroneApproach ? (state.depth === Throne.reachableDepth ? '玉座前の退避点' : state.depth === Throne.approachStartsAt ? '城内の退避点' : '玉座へ続く通路') :
      inResearch ? (state.depth === Throne.researchCampDepth ? '研究区画の退避点' : '魔王城深部') :
      inCastleGate ? (state.depth === CastleGate.campDepth ? '城外の退避点' : '絶望の城門') :
      inForest ? (state.depth === Forest.campDepth ? '根の退避点' : '腐海の森') :
      inGateway ? (state.depth === Gateway.campDepth ? '関門の中継所' : '直轄深域の関門') :
      inBasin ? (state.depth === Basin.campDepth ? '盆地の中継所' : '慟哭の堆積盆地') :
      inTemple ? (state.depth === Temple.campDepth ? '神殿手前の退避点' : '旧神の神殿') : inFort ? (state.depth === Fort.campDepth ? '境界の野営地' : '魔将の砦') :
      atCity ? '幽霊都市の地下拠点' : inMountain ? '忘却の山稜' : inCity ? '幽霊都市の連絡路' : '陥没した王都の連絡路',
    canEnter: ready && !state.active && s.expedition.siteId === 'B0' && Boolean(s.story?.results.NBO_RETURN),
    canSurvey: ready && state.active && needsSurvey(s),
    canDescend: ready && state.active && canLeaveDepth(s) && !departureBlock,
    canHunt: ready && state.active && canHuntHere(s) && (blockadeCost === null || s.inventory.wallet.col >= blockadeCost),
    ...(hasNecromanceStoryAwakening(s.rules.rulesetVersion) ? { canAwakenForm: awakeningAvailable } : {}),
    canContact: awakeningAvailable || (ready && state.active && Boolean(contact && !state[contact.resultKey]) &&
      (!isKnightDepth(s) || Boolean(state.knightVictoryResultId)) && (!isPredecessorDepth(s) || Boolean(state.predecessorVictoryResultId)) &&
      (!isCommanderDepth(s) || Boolean(state.commanderVictoryResultId)) && (!inFinale || Boolean(state.monarchVictoryResultId))),
    contactObserved: Boolean(state.contactResultId), stateChanged: false,
    ...(travel(s).groupedTravel ? { nextDepth: state.depth < travel(s).end ? nextDepth(s) : null, surveyLabel: stopAt(s)?.surveyLabel ?? null } : {}),
    ...(hasCity(s) ? { rescueEncounter: isRescueDepth(s), ridgeObserved: Boolean(state.ridgeResultId), departureBlock } : {}),
    ...(hasFort(s) ? { traditionObserved: Boolean(state.traditionResultId), blockadeCost } : {}),
    ...(hasTemple(s) ? { canConfront: ready && state.active &&
      (isKnightDepth(s) && !state.knightVictoryResultId || isPredecessorDepth(s) && !state.predecessorVictoryResultId ||
        isCommanderDepth(s) && !state.commanderVictoryResultId || canConfrontMonarch(s)),
      knightWitnessed: Boolean(state.knightWitnessId), knightStopped: Boolean(state.knightVictoryResultId), knightObserved: Boolean(state.knightResultId),
      refitWeaponDepth: ready ? availableRefitDepth(s) : null } : {}),
    ...(hasBasin(s) ? { tradeRecordObserved: Boolean(state.tradeRecordId), tradeOutcomeObserved: Boolean(state.deputyResultId) } : {}),
    ...(hasGateway(s) ? { banditReunited: Boolean(state.banditResultId), surveillanceObserved: Boolean(state.surveillanceResultId),
      gatewayPatrolRank: state.depth === Gateway.blockadeDepth ? blockade?.encounter.rank ?? null : null } : {}),
    ...(hasForest(s) ? { forestTraceObserved: Boolean(state.forestTraceResultId), predecessorStopped: Boolean(state.predecessorVictoryResultId),
      forestReleaseObserved: Boolean(state.forestReleaseResultId) } : {}),
    ...(hasCastleGate(s) ? { heroResolveObserved: Boolean(state.heroResolveResultId), castleDefenseEncounter: isCastleDefense(s),
      castleDefenseCleared: state.huntVictories.includes(CastleGate.defenseDepth) } : {}),
    ...(hasThroneApproach(s) ? { researchTraceObserved: Boolean(state.researchTraceResultId), throneApproachObserved: Boolean(state.throneApproachResultId),
      throneDefenseEncounter: isThroneDefense(s), throneDefenseCleared: state.huntVictories.includes(Throne.defenseDepth),
      researchPatrolRank: state.depth === Throne.researchBlockadeDepth ? blockade?.encounter.rank ?? null : null } : {}),
    ...(hasFinale(s) ? { monarchStopped: Boolean(state.monarchVictoryResultId), monarchObserved: Boolean(state.monarchResultId),
      peaceObserved: Boolean(state.peaceResultId), resistanceObserved: Boolean(state.resistanceResultId),
      exObserved: Boolean(state.watcherResultId) } : {}),
    ...(hasCommander(s) ? { commanderEncounter: isCommanderDepth(s), commanderStopped: Boolean(state.commanderVictoryResultId),
      commanderObserved: Boolean(state.commanderDuelResultId), commanderLegacyPassage: Boolean(state.commanderLegacyPassage) } : {}) };
}

export function campaignActionTicks(before: NecromanceSave, op: Operation) {
  switch (op.kind) {
    case 'CAMPAIGN_ENTER': return (Rules.openingRouteEdges + before.campaign!.connectedThrough - Rules.firstDepth) * Rules.moveTicks;
    case 'CAMPAIGN_RETURN': return (Rules.openingRouteEdges + before.campaign!.depth - Rules.firstDepth) * Rules.moveTicks;
    case 'CAMPAIGN_DESCEND': return (nextDepth(before) - before.campaign!.depth) * Rules.moveTicks;
    case 'CAMPAIGN_SURVEY': case 'CAMPAIGN_CONTACT': case 'CAMPAIGN_REFIT': return Rules.surveyTicks;
    default: return 0;
  }
}
