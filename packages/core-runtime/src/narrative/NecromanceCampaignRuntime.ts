import { NECROMANCE_CAMPAIGN_CITY_VERSION, campaignCityRules as City, NECROMANCE_CAMPAIGN_ROUTE_VERSION, campaignRouteRules, campaignEntryRules as Rules, NecromanceCampaignPackage,
  NECROMANCE_REGIONAL_GENERATOR, NecromanceRegionalRules } from '@necromance/cardinal-engine';
import { emitNecromanceEvent as emit, stableId } from '../necromance/NecromanceRuntime.js';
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
}
const hasCity = (s: NecromanceSave) => s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_CITY_VERSION;
const usesTravelStops = (s: NecromanceSave) => hasCity(s) || s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_ROUTE_VERSION;
const reachableDepth = (s: NecromanceSave) => hasCity(s) ? City.reachableDepth : Rules.reachableDepth;
const surveyStops = (s: NecromanceSave) => hasCity(s) ? [...campaignRouteRules.stops, ...City.stops] : campaignRouteRules.stops;
const stopAt = (s: NecromanceSave) => surveyStops(s).find(stop => stop.depth === s.campaign!.depth);
const isRescueDepth = (s: NecromanceSave) => hasCity(s) && s.campaign!.depth === City.rescueDepth;
const canLeaveDepth = (s: NecromanceSave) => s.campaign!.depth < reachableDepth(s) && !needsSurvey(s) &&
  (s.campaign!.depth !== Rules.reachableDepth || Boolean(s.campaign!.contactResultId));
const needsSurvey = (s: NecromanceSave) => {
  const state = s.campaign!;
  return state.depth < reachableDepth(s) && !state.surveyed.includes(state.depth) &&
    (!usesTravelStops(s) || Boolean(stopAt(s)));
};
function nextDepth(s: NecromanceSave) {
  const depth = s.campaign!.depth;
  if (!usesTravelStops(s)) return depth + 1;
  if (depth >= reachableDepth(s)) return depth;
  if (depth >= campaignRouteRules.stops.at(-1)!.depth && depth < Rules.reachableDepth) return Rules.reachableDepth;
  return surveyStops(s).find(stop => stop.depth > depth)?.depth ?? reachableDepth(s);
}
function canHuntHere(s: NecromanceSave) {
  const state = s.campaign!;
  return (Rules.huntDepths.includes(state.depth) || isRescueDepth(s)) && !state.huntVictories.includes(state.depth) &&
    (usesTravelStops(s) || state.surveyed.includes(state.depth));
}

export function initializeNecromanceCampaign(s: NecromanceSave) {
  s.schemaVersion = '1.6.0';
  s.campaign = { active: false, depth: 1, connectedThrough: 1, surveyed: [1], huntVictories: [], encounterId: null, contactResultId: null };
}

function regional(s: NecromanceSave) {
  return NecromanceRegionalRules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed: s.identity.seed, depth: s.campaign!.depth });
}
function idle(s: NecromanceSave) {
  if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE');
  if (s.ownership.opportunities.some(o => o.choice === null)) fail('ACQUISITION_CHOICE_REQUIRED');
  if (s.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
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
  if (depth === Rules.reachableDepth) {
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
      op.kind === 'UPGRADE_EXECUTION' && ![NECROMANCE_CAMPAIGN_ROUTE_VERSION, NECROMANCE_CAMPAIGN_CITY_VERSION].includes(op.rulesetVersion))) {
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
      emit(s, c, 'CAMPAIGN_SURVEYED', { depth: state.depth, ownerId: s.identity.protagonistId });
      return true;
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
      if (job.supplyCost || (isRescueDepth(s) ? job.objective !== 'RESCUE' : !job.body || job.objective !== 'DEFEAT')) fail('CAMPAIGN_HUNT_UNAVAILABLE');
      begin(s, c, { kind: 'TACTICAL_ENCOUNTER', speciesId: job.encounter.speciesId, rank: job.encounter.rank,
        objective: job.objective, hazard: job.hazard, enemyInitiative: false });
      state.encounterId = s.combat!.encounterId;
      return true;
    }
    case 'CAMPAIGN_CONTACT': {
      const ridge = hasCity(s) && state.depth === City.reachableDepth;
      const atGuild = state.depth === Rules.reachableDepth && !state.contactResultId;
      if (!state.active || !(atGuild || ridge && !state.ridgeResultId)) fail('CAMPAIGN_CONTACT_UNAVAILABLE');
      const beatId = ridge ? City.ridgeBeatId : 'NB_BEAT_GUILD_CONTACT';
      const scene = NecromanceCampaignPackage.registered().scenes.find(scene => scene.beatId === beatId)!;
      const hero = s.identity.protagonistId;
      const facts = s.knowledge!.factsByViewer[hero];
      if (scene.requiresFacts.some(id => !facts[id])) fail('CAMPAIGN_PASSAGE_UNCONFIRMED');
      const resultId = stableId('campaign_result', s.worldId, scene.beatId);
      if (ridge) state.ridgeResultId = resultId;
      else state.contactResultId = resultId;
      for (const factId of scene.grantsFacts) {
        facts[factId] = { sourceResultId: resultId, observationId: stableId('campaign_fact', resultId, factId),
          observedByCommandId: c.commandId, observedAtRevision: s.revision + 1 };
      }
      const groupKey = resultId + ':' + scene.beatId;
      s.presentation!.narrative!.entries.push({ entryId: stableId('story_entry', s.worldId, groupKey), sceneId: scene.beatId,
        groupKey, sourceResultId: resultId, observedAtRevision: s.revision + 1, siteId: 'CAMPAIGN_D' + state.depth, bindings: {} });
      emit(s, c, 'CAMPAIGN_CONTACT_RECORDED', { resultId, beatId: scene.beatId, ownerId: hero, depth: state.depth });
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
  state.encounterId = null;
  if (s.combat!.outcome === 'VICTORY') {
    state.huntVictories.push(state.depth);
    if (usesTravelStops(s) && campaignRouteRules.huntSecuresPassage && needsSurvey(s)) {
      state.surveyed.push(state.depth);
      emit(s, c, 'CAMPAIGN_PASSAGE_SECURED', { depth: state.depth, encounterId: s.combat!.encounterId });
    }
  } else if (isRescueDepth(s)) regionLocation(s, Rules.reachableDepth);
  else returnToBase(s);
  emit(s, c, 'CAMPAIGN_HUNT_SETTLED', { encounterId: s.combat!.encounterId, outcome: s.combat!.outcome });
}

export function projectNecromanceCampaign(s: NecromanceSave) {
  const state = s.campaign;
  if (!state) fail('CAMPAIGN_VERSION_REQUIRED');
  const atCity = state.depth === Rules.reachableDepth;
  const atRidge = hasCity(s) && state.depth === City.reachableDepth;
  const inMountain = hasCity(s) && state.depth >= City.mountainStartsAt;
  const inCity = state.depth >= Rules.reachableDepth && !inMountain;
  const ready = (!s.combat || s.combat.phase === 'SETTLED') && !s.ownership.opportunities.some(o => o.choice === null) &&
    !s.presentation?.narrative?.cursor && !s.world?.manualPause;
  const departureBlock = hasCity(s) && s.expedition.location === 'SAFE' ? travelBlock(s) : null;
  return { scope: hasCity(s) ? 'CAMPAIGN_THROUGH_CH03_RIDGE' : 'CAMPAIGN_ENTRY_THROUGH_CH02_FIRST_CONTACT', active: state.active, depth: state.depth,
    chapterId: inMountain ? 'CH03' : inCity ? 'CH02' : 'CH01',
    label: atCity ? '幽霊都市の地下拠点' : inMountain ? '忘却の山稜' : inCity ? '幽霊都市の連絡路' : '陥没した王都の連絡路',
    canEnter: ready && !state.active && s.expedition.siteId === 'B0' && Boolean(s.story?.results.NBO_RETURN),
    canSurvey: ready && state.active && needsSurvey(s),
    canDescend: ready && state.active && canLeaveDepth(s) && !departureBlock,
    canHunt: ready && state.active && canHuntHere(s),
    canContact: ready && state.active && (atCity && !state.contactResultId || atRidge && !state.ridgeResultId),
    contactObserved: Boolean(state.contactResultId), stateChanged: false,
    ...(usesTravelStops(s) ? { nextDepth: state.depth < reachableDepth(s) ? nextDepth(s) : null, surveyLabel: stopAt(s)?.surveyLabel ?? null } : {}),
    ...(hasCity(s) ? { rescueEncounter: isRescueDepth(s), ridgeObserved: Boolean(state.ridgeResultId), departureBlock } : {}) };
}

export function campaignActionTicks(before: NecromanceSave, op: Operation) {
  switch (op.kind) {
    case 'CAMPAIGN_ENTER': return (Rules.openingRouteEdges + before.campaign!.connectedThrough - Rules.firstDepth) * Rules.moveTicks;
    case 'CAMPAIGN_RETURN': return (Rules.openingRouteEdges + before.campaign!.depth - Rules.firstDepth) * Rules.moveTicks;
    case 'CAMPAIGN_DESCEND': return (nextDepth(before) - before.campaign!.depth) * Rules.moveTicks;
    case 'CAMPAIGN_SURVEY': case 'CAMPAIGN_CONTACT': return Rules.surveyTicks;
    default: return 0;
  }
}
