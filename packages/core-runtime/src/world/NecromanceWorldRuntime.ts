import { openingBalanceCandidateFor } from '../necromance/NecromanceOpeningBalanceCandidate.js';
import { campaignActionTicks } from '../narrative/NecromanceCampaignRuntime.js';
import { isNecromanceCampaignVersion, hasNecromanceWorldFactions, necromanceFactionRules, NECROMANCE_REGIONAL_GENERATOR, NecromanceRegionalRules } from '@necromance/cardinal-engine';
import { NECROMANCE_SUPPLY_VERSION, isNecromanceSupplyContactVersion, isNecromanceWorldVersion, necromanceSupplyContactRules,
  NecromanceOpeningRules, NecromanceSupplyRules,
  NecromanceWorldRules as Rules } from '@necromance/cardinal-engine';
import { advanceNecromanceSupply, createNecromanceSupply, projectNecromanceSupplyAtB0 } from './NecromanceSupplyRuntime.js';
import type { NecromanceSupplyState } from './NecromanceSupplyRuntime.js';
import type { Command, NecromanceSave, Operation } from '../necromance/NecromanceState.js';
import { actorStats, emitNecromanceEvent as emit, stableId } from '../necromance/NecromanceRuntime.js';
import { fail, integer } from '../necromance/NecromanceValidation.js';

const T = Rules.snapshot();
const maxSupplyTick = NecromanceSupplyRules.snapshot().maxHorizon;

export interface SurveyReportEntry {
  resultId: string;
  depth: number;
  regionId: string;
  hazard: string;
  tick: number;
  remnants: number;
}

export interface ChallengerTrialEvent {
  resultId: string;
  kind: 'MERIT_RECOGNIZED' | 'TRIAL_REPELLED' | 'TRIAL_CERTIFIED';
  depth: number;
  tick: number;
  nonLethal: true;
}

export interface NecromanceFactionsState {
  survey: {
    factionId: string;
    stage: 'PREPARE' | 'TRAVEL' | 'SURVEY' | 'RETURN' | 'REST' | 'DONE';
    cursor: number;
    depth: number;
    due: number | null;
    reports: SurveyReportEntry[];
    claimedReportIds: string[];
  };
  challenger: {
    factionId: string;
    name: string;
    qualification: 'UNQUALIFIED' | 'ELIGIBLE' | 'CERTIFIED';
    stage: 'PREPARE' | 'MERIT_25' | 'MERIT_34' | 'TRIAL' | 'COOLDOWN' | 'CERTIFIED';
    depth: number;
    due: number | null;
    attempts: number;
    certificationResultId: string | null;
    events: ChallengerTrialEvent[];
  };
  playerTrial: {
    qualification: 'UNQUALIFIED' | 'ELIGIBLE' | 'CERTIFIED';
    certificationResultId: string | null;
    observedResultIds: string[];
  };
}

export interface NecromanceWorldState {
  tick: number;
  ctbCarry: number;
  manualPause: boolean;
  supply: NecromanceSupplyState;
  observation: { resultId: string; observedAtTick: number; ownerId: string } | null;
  optional: { status: 'WON' | 'LOST' | 'ALREADY_CLAIMED' | 'EXPIRED'; resultId: string; quantity: number } | null;
  contact?: {
    fieldReport: { resultId: string; observedAtTick: number; passage: 'PASSABLE' | 'BLOCKED'; recovered: boolean } | null;
    purchased: number;
    collected?: number;
    used: number;
  };
  factions?: NecromanceFactionsState;
}
export const hasNecromanceWorld = (s: NecromanceSave) => isNecromanceWorldVersion(s.rules.rulesetVersion);
export function initializeNecromanceSupplyContact(s: NecromanceSave) {
  s.schemaVersion = '1.4.0';
  s.world!.contact = { fieldReport: null, purchased: 0, used: 0 };
}
export function initializeNecromanceWorldFactions(s: NecromanceSave) {
  if (hasNecromanceWorldFactions(s.rules.rulesetVersion) && s.world && !s.world.factions) {
    const challengerGen = Rules.generateChallenger(s.identity.seed, s.worldId);
    const eligible = s.progression.highestSafeDepth >= necromanceFactionRules.challenger.minQualificationDepth ||
      Boolean(s.campaign?.active && s.campaign.connectedThrough >= necromanceFactionRules.challenger.minQualificationDepth);
    s.world.factions = {
      survey: {
        factionId: necromanceFactionRules.survey.jobId,
        stage: 'PREPARE',
        cursor: 0,
        depth: 1,
        due: necromanceFactionRules.survey.durations.prepare,
        reports: [],
        claimedReportIds: [],
      },
      challenger: {
        factionId: necromanceFactionRules.challenger.jobId,
        name: challengerGen.name,
        qualification: 'UNQUALIFIED',
        stage: 'PREPARE',
        depth: 1,
        due: necromanceFactionRules.challenger.durations.prepare,
        attempts: 0,
        certificationResultId: null,
        events: [],
      },
      playerTrial: {
        qualification: eligible ? 'ELIGIBLE' : 'UNQUALIFIED',
        certificationResultId: null,
        observedResultIds: [],
      },
    };
  }
}
export function initializeNecromanceWorld(s: NecromanceSave) {
  s.schemaVersion = '1.3.0';
  s.world = { tick: 0, ctbCarry: 0, manualPause: false, observation: null, optional: null,
    supply: createNecromanceSupply({ worldId: s.worldId, seed: s.identity.seed, rulesVersion: NECROMANCE_SUPPLY_VERSION }) };
  if (isNecromanceSupplyContactVersion(s.rules.rulesetVersion) || isNecromanceCampaignVersion(s.rules.rulesetVersion)) initializeNecromanceSupplyContact(s);
  if (hasNecromanceWorldFactions(s.rules.rulesetVersion)) initializeNecromanceWorldFactions(s);
}

export function canClaimOpeningSalvage(s: NecromanceSave) {
  return Boolean(s.world && !s.world.optional && s.expedition.siteId === 'D1_ENTRY' && s.story?.results.NBO_FIRST && s.story.results.NBO_DECIDE &&
    !s.world.contact?.fieldReport?.recovered && freeToInteract(s));
}

function b0Report(s: NecromanceSave) {
  return s.expedition.siteId === 'B0' && !s.campaign?.active && s.world ? projectNecromanceSupplyAtB0(s.world.supply).report : null;
}
function freeToInteract(s: NecromanceSave) {
  return (!s.combat || s.combat.phase === 'SETTLED') && !s.ownership.opportunities.some(item => item.choice === null);
}
function localSupplyReport(s: NecromanceSave) {
  const world = s.world;
  if (!world?.contact || s.expedition.siteId !== 'D1_ENTRY' || world.supply.site !== 'D1_ENTRY' || !freeToInteract(s)) return null;
  const passage = world.supply.optional.route;
  if (passage === 'UNSURVEYED') return null;
  const cargo = world.supply.events.find(event => event.kind === 'CARGO_RECOVERED');
  const source = cargo ?? world.supply.events.find(event => event.kind === 'PASSAGE_SURVEYED');
  if (!source || source.resultId === world.contact.fieldReport?.resultId) return null;
  return { resultId: source.resultId, observedAtTick: world.tick, passage, recovered: Boolean(cargo) };
}
function medicineCounter(s: NecromanceSave) {
  const world = s.world!;
  const price = NecromanceSupplyRules.provisionPrice();
  return { price, stock: world.supply.market.medicines - world.contact!.purchased,
    available: Boolean(b0Report(s) && world.observation && freeToInteract(s)) };
}
export function fieldTreatmentAmount(s: NecromanceSave, candidate = openingBalanceCandidateFor(s)) {
  const hero = s.identity.protagonistId;
  const hp = s.inventory.resourcesByOwner[hero].hp, maxHp = actorStats(s, hero, candidate).maxHp;
  return s.expedition.location === 'FIELD' && freeToInteract(s) && hp > 0 ?
    Math.min(maxHp - hp, Math.floor(maxHp / NecromanceSupplyRules.snapshot().medicineHealDivisor)) : 0;
}
function availableMedicine(s: NecromanceSave) {
  const contact = s.world?.contact;
  if (!contact) return 0;
  const collected = contact.collected ?? s.events.outbox.reduce((quantity, event) => event.kind === 'OPENING_BOARD_SUPPLY_FOUND' && event.payload.item === 'MEDICINE'
    ? quantity + Number(event.payload.quantity) : quantity, 0);
  return contact.purchased + collected - contact.used;
}
export function resolveNecromanceWorldOperation(s: NecromanceSave, c: Command) {
  const op = c.operation;
  if (!op.kind.startsWith('WORLD_')) return false;
  if (!s.world) fail('WORLD_RUNTIME_REQUIRED');
  switch (op.kind) {
    case 'WORLD_SET_PAUSE':
      if (typeof op.paused !== 'boolean') fail('INVALID_BOOLEAN');
      s.world.manualPause = op.paused;
      return true;
    case 'WORLD_WAIT':
      integer(op.ticks, 1, T.maxWaitTicks);
      if (s.expedition.location !== 'SAFE' || s.combat && s.combat.phase !== 'SETTLED') fail('SAFE_POINT_REQUIRED');
      return true;
    case 'WORLD_CLAIM_SALVAGE':
      if (!canClaimOpeningSalvage(s)) fail('OPTIONAL_CLAIM_UNAVAILABLE');
      return true;
    case 'WORLD_OBSERVE_SUPPLY': {
      const report = b0Report(s);
      if (s.world.contact && !freeToInteract(s)) fail('SUPPLY_CONTACT_UNAVAILABLE');
      if (!report || s.world.observation?.resultId === report.resultId) fail('NO_NEW_SUPPLY_REPORT');
      const ownerId = s.identity.protagonistId;
      s.world.observation = { resultId: report.resultId, observedAtTick: s.world.tick, ownerId };
      emit(s, c, 'WORLD_SUPPLY_OBSERVED', { resultId: report.resultId, observedAtTick: s.world.tick, ownerId });
      return true;
    }
    case 'WORLD_CONTACT_SUPPLY': {
      const report = localSupplyReport(s);
      if (!report) fail('SUPPLY_CONTACT_UNAVAILABLE');
      s.world.contact!.fieldReport = report;
      emit(s, c, 'WORLD_SUPPLY_CONTACT', { ...report, ownerId: s.identity.protagonistId });
      return true;
    }
    case 'WORLD_BUY_MEDICINE': {
      if (!s.world.contact) fail('SUPPLY_CONTACT_UNAVAILABLE');
      const { available, stock, price } = medicineCounter(s);
      if (!available) fail('SUPPLY_TRADE_UNAVAILABLE');
      if (stock <= 0) fail('SUPPLY_MEDICINE_SOLD_OUT');
      if (s.inventory.wallet.col < price) fail('SUPPLY_INSUFFICIENT_COL');
      s.inventory.wallet.col -= price;
      s.world.contact.purchased++;
      emit(s, c, 'WORLD_MEDICINE_BOUGHT', { ownerId: s.identity.protagonistId, price, quantity: 1, tick: s.world.tick });
      return true;
    }
    case 'WORLD_USE_MEDICINE': {
      const contact = s.world.contact;
      if (!contact || availableMedicine(s) <= 0) fail('SUPPLY_MEDICINE_REQUIRED');
      const restored = fieldTreatmentAmount(s);
      if (!restored) fail('SUPPLY_TREATMENT_UNAVAILABLE');
      s.inventory.resourcesByOwner[s.identity.protagonistId].hp += restored;
      contact.used++;
      emit(s, c, 'WORLD_MEDICINE_USED', { ownerId: s.identity.protagonistId, restored, tick: s.world.tick });
      return true;
    }
    case 'WORLD_OBSERVE_FACTIONS': {
      if (!s.world.factions || s.expedition.location !== 'SAFE' || !freeToInteract(s)) fail('FACTION_REPORTS_UNAVAILABLE');
      const factions = s.world.factions;
      const unobservedReports = factions.survey.reports.filter(r => !factions.playerTrial.observedResultIds.includes(r.resultId));
      const unobservedEvents = factions.challenger.events.filter(e => !factions.playerTrial.observedResultIds.includes(e.resultId));
      if (unobservedReports.length === 0 && unobservedEvents.length === 0) fail('NO_NEW_FACTION_REPORTS');
      const newResultIds: string[] = [];
      for (const r of unobservedReports) {
        factions.playerTrial.observedResultIds.push(r.resultId);
        newResultIds.push(r.resultId);
      }
      for (const e of unobservedEvents) {
        factions.playerTrial.observedResultIds.push(e.resultId);
        newResultIds.push(e.resultId);
      }
      let remnantsGained = 0;
      for (const r of unobservedReports) {
        if (!factions.survey.claimedReportIds.includes(r.resultId)) {
          factions.survey.claimedReportIds.push(r.resultId);
          s.inventory.wallet.researchRemnants += r.remnants;
          remnantsGained += r.remnants;
        }
      }
      emit(s, c, 'WORLD_FACTIONS_OBSERVED', { ownerId: s.identity.protagonistId, tick: s.world.tick, newResultIds, remnantsGained });
      return true;
    }
    case 'WORLD_UNDERTAKE_TRIAL': {
      if (!s.world.factions || s.expedition.location !== 'SAFE' || !freeToInteract(s)) fail('TRIAL_UNAVAILABLE');
      const factions = s.world.factions;
      if (factions.playerTrial.qualification === 'CERTIFIED') fail('TRIAL_ALREADY_CERTIFIED');
      const eligible = s.progression.highestSafeDepth >= necromanceFactionRules.challenger.minQualificationDepth ||
        Boolean(s.campaign?.active && s.campaign.connectedThrough >= necromanceFactionRules.challenger.minQualificationDepth);
      if (!eligible) fail('TRIAL_QUALIFICATION_REQUIRED');
      const certificationResultId = stableId('player_trial_certified', s.worldId, s.identity.protagonistId);
      factions.playerTrial.qualification = 'CERTIFIED';
      factions.playerTrial.certificationResultId = certificationResultId;
      const colGained = necromanceFactionRules.challenger.certificationCol;
      const remnantsGained = necromanceFactionRules.challenger.certificationRemnants;
      s.inventory.wallet.col += colGained;
      s.inventory.wallet.researchRemnants += remnantsGained;
      s.progression.rewards[certificationResultId] = { preAcquisitionOwnedIds: [...s.ownership.ownedIds], grants: [] };
      emit(s, c, 'WORLD_TRIAL_CERTIFIED', { ownerId: s.identity.protagonistId, certificationResultId, nonLethal: true, colGained, remnantsGained });
      return true;
    }
    default: return fail('UNKNOWN_OPERATION');
  }
}

function returnDistance(s: NecromanceSave) {
  const visited = new Set(s.expedition.visitedSiteIds), queue = [{ site: s.expedition.siteId!, distance: 0 }];
  const seen = new Set([s.expedition.siteId!]);
  const edges = NecromanceOpeningRules.snapshot().edges;
  for (const { site, distance } of queue) {
    if (site === 'B0') return distance;
    for (const edge of edges) {
      const next = edge.a === site ? edge.b : edge.b === site ? edge.a : null;
      if (next && visited.has(next) && !seen.has(next) && s.story!.facts[edge.requiresFact]) {
        seen.add(next); queue.push({ site: next, distance: distance + 1 });
      }
    }
  }
  return fail('RETURN_ROUTE_UNKNOWN');
}
function actionTicks(before: NecromanceSave, op: Operation) {
  if (op.kind.startsWith('CAMPAIGN_')) return campaignActionTicks(before, op);
  switch (op.kind) {
    case 'OPENING_MOVE': case 'OPENING_ENTER_AREA': return T.movementTicks;
    case 'RETURN': return returnDistance(before) * T.movementTicks;
    case 'OPENING_INVESTIGATE': return T.investigationTicks;
    case 'ACQUIRE': return T.handlingTicks;
    case 'TRAIN': case 'PREPARE_FIRST_UNDEAD': case 'RECOVER': case 'RECONSTRUCT': case 'CATCH_UP': return T.preparationTicks;
    case 'WORLD_WAIT': return op.ticks;
    case 'WORLD_CLAIM_SALVAGE': return T.optionalTravelTicks;
    case 'WORLD_BUY_MEDICINE': return necromanceSupplyContactRules.purchaseTicks;
    case 'WORLD_USE_MEDICINE': return necromanceSupplyContactRules.treatmentTicks;
    case 'WORLD_UNDERTAKE_TRIAL': return necromanceFactionRules.challenger.playerTrialTicks;
    default: return 0;
  }
}

export function settleNecromanceWorld(before: NecromanceSave, s: NecromanceSave, c: Command) {
  if (!before.world || !s.world) return;
  const world = s.world, op = c.operation;
  const newCombat = s.combat;
  const priorCtb = before.combat?.encounterId === newCombat?.encounterId ? before.combat?.count ?? 0 : 0;
  const nextCtb = newCombat?.count ?? 0;
  const converted = NecromanceSupplyRules.ctbElapsed(priorCtb, nextCtb, world.ctbCarry);
  const recoveredAtBase = s.events.outbox.slice(before.events.outbox.length).some(event => event.kind === 'BASE_RECOVERED' &&
    Array.isArray(event.payload.restored) && event.payload.restored.length > 0);
  const elapsed = actionTicks(before, op) + converted.ticks + (recoveredAtBase ? T.preparationTicks : 0);
  const battleAction = ['OPENING_ENCOUNTER', 'OPENING_ENTER_AREA', 'OPENING_BOARD_STEP', 'CAMPAIGN_HUNT', 'CAMPAIGN_CONFRONT', 'ACT', 'ACT_TACTICAL', 'ACT_FORM', 'FORM_ACTIVATE', 'FORM_PASS', 'ADVANCE', 'RETREAT'].includes(op.kind);
  if (elapsed || battleAction) {
    if (world.manualPause) fail('WORLD_MANUALLY_PAUSED');
    if (before.presentation?.narrative?.cursor) fail('WORLD_READING_PAUSED');
  }
  world.ctbCarry = converted.carry;
  integer(world.tick + elapsed);
  world.tick += elapsed;
  const claim = op.kind === 'WORLD_CLAIM_SALVAGE';
  if (claim && world.tick >= T.optionalExpiresAt) {
    const resultId = stableId('world_optional_expired', s.worldId, c.commandId);
    world.optional = { status: 'EXPIRED', resultId, quantity: 0 };
    emit(s, c, 'WORLD_OPTIONAL_RESULT', { ...world.optional, ownerId: s.identity.protagonistId, tick: world.tick });
  }
  const activeClaim = claim && !world.optional;
  const due = world.supply.due;
  if (activeClaim || due !== null && due <= world.tick) {
    const result = advanceNecromanceSupply(world.supply, { commandId: c.commandId,
      expectedRevision: world.supply.revision, throughTick: Math.min(world.tick, maxSupplyTick),
      ...(activeClaim ? { rivalId: s.identity.protagonistId } : {}) });
    world.supply = result.state;
    if (activeClaim) {
      const entry = world.supply.events.find(event => event.kind === 'OPTIONAL_CLAIM_RESOLVED' && result.resultIds.includes(event.resultId));
      if (!entry) fail('WORLD_CLAIM_RESULT_MISSING');
      const status = entry.payload.status;
      if (status !== 'WON' && status !== 'LOST' && status !== 'ALREADY_CLAIMED' && status !== 'EXPIRED') fail('WORLD_CLAIM_RESULT_INVALID');
      world.optional = { status, resultId: entry.resultId, quantity: Number(entry.payload.quantity) };
      emit(s, c, 'WORLD_OPTIONAL_RESULT', { ...world.optional, ownerId: s.identity.protagonistId, tick: world.tick });
    }
  }

  if (world.factions) {
    const factions = world.factions;
    const survey = factions.survey;
    const challenger = factions.challenger;
    const surveyRules = necromanceFactionRules.survey;
    const challengerRules = necromanceFactionRules.challenger;

    while (survey.due !== null && survey.due <= world.tick) {
      switch (survey.stage) {
        case 'PREPARE': {
          survey.stage = 'TRAVEL';
          survey.depth = surveyRules.surveyDepths[survey.cursor];
          survey.due += surveyRules.durations.travel;
          break;
        }
        case 'TRAVEL': {
          survey.stage = 'SURVEY';
          survey.due += surveyRules.durations.survey;
          break;
        }
        case 'SURVEY': {
          const pkg = NecromanceRegionalRules.generate({
            generatorVersion: NECROMANCE_REGIONAL_GENERATOR,
            seed: s.identity.seed,
            depth: survey.depth,
          });
          const regionId = (pkg as any).region?.id ?? pkg.geography.regionId;
          const hazard = (pkg as any).environment?.hazard ?? pkg.work.habitat.hazard;
          survey.reports.push({
            resultId: stableId('survey_report', s.worldId, survey.depth),
            depth: survey.depth,
            regionId,
            hazard,
            tick: survey.due,
            remnants: surveyRules.remnantsPerSurvey,
          });
          survey.stage = 'RETURN';
          survey.depth = 1;
          survey.due += surveyRules.durations.return;
          break;
        }
        case 'RETURN': {
          if (survey.cursor + 1 < surveyRules.surveyDepths.length) {
            survey.stage = 'REST';
            survey.cursor++;
            survey.due += surveyRules.durations.rest;
          } else {
            survey.stage = 'DONE';
            survey.due = null;
          }
          break;
        }
        case 'REST': {
          survey.stage = 'PREPARE';
          survey.due += surveyRules.durations.prepare;
          break;
        }
        default:
          survey.due = null;
          break;
      }
    }

    while (challenger.due !== null && challenger.due <= world.tick) {
      switch (challenger.stage) {
        case 'PREPARE': {
          challenger.stage = 'MERIT_25';
          challenger.depth = 25;
          challenger.due += challengerRules.durations.merit;
          break;
        }
        case 'MERIT_25': {
          const event: ChallengerTrialEvent = {
            resultId: stableId('challenger_merit', s.worldId, 25),
            kind: 'MERIT_RECOGNIZED',
            depth: 25,
            tick: challenger.due,
            nonLethal: true,
          };
          challenger.events.push(event);
          challenger.stage = 'MERIT_34';
          challenger.depth = 34;
          challenger.due += challengerRules.durations.merit;
          break;
        }
        case 'MERIT_34': {
          const event: ChallengerTrialEvent = {
            resultId: stableId('challenger_merit', s.worldId, 34),
            kind: 'MERIT_RECOGNIZED',
            depth: 34,
            tick: challenger.due,
            nonLethal: true,
          };
          challenger.events.push(event);
          challenger.qualification = 'ELIGIBLE';
          challenger.stage = 'TRIAL';
          challenger.depth = 51;
          challenger.attempts++;
          challenger.due += challengerRules.durations.trialTravel + challengerRules.durations.trialBattle;
          break;
        }
        case 'TRIAL': {
          const challengerGen = Rules.generateChallenger(s.identity.seed, s.worldId);
          if (challenger.attempts === 1 && !challengerGen.firstAttemptWins) {
            const event: ChallengerTrialEvent = {
              resultId: stableId('challenger_trial_repelled', s.worldId, challenger.attempts),
              kind: 'TRIAL_REPELLED',
              depth: 51,
              tick: challenger.due,
              nonLethal: true,
            };
            challenger.events.push(event);
            challenger.stage = 'COOLDOWN';
            challenger.due += challengerRules.durations.cooldown;
          } else {
            const event: ChallengerTrialEvent = {
              resultId: stableId('challenger_trial_certified', s.worldId, challenger.attempts),
              kind: 'TRIAL_CERTIFIED',
              depth: 51,
              tick: challenger.due,
              nonLethal: true,
            };
            challenger.events.push(event);
            challenger.qualification = 'CERTIFIED';
            challenger.certificationResultId = event.resultId;
            challenger.stage = 'CERTIFIED';
            challenger.due = null;
          }
          break;
        }
        case 'COOLDOWN': {
          challenger.stage = 'TRIAL';
          challenger.depth = 51;
          challenger.attempts++;
          challenger.due += challengerRules.durations.trialTravel + challengerRules.durations.trialBattle;
          break;
        }
        default:
          challenger.due = null;
          break;
      }
    }

    if (factions.playerTrial.qualification === 'UNQUALIFIED' &&
        (s.progression.highestSafeDepth >= challengerRules.minQualificationDepth ||
         Boolean(s.campaign?.active && s.campaign.connectedThrough >= challengerRules.minQualificationDepth))) {
      factions.playerTrial.qualification = 'ELIGIBLE';
    }
  }
}

export function projectNecromanceWorld(s: NecromanceSave, candidate = openingBalanceCandidateFor(s)) {
  const world = s.world;
  if (!world) fail('WORLD_RUNTIME_REQUIRED');
  const atB0 = s.expedition.siteId === 'B0' && !s.campaign?.active;
  const current = atB0 ? projectNecromanceSupplyAtB0(world.supply) : null;
  const logged = world.observation && projectNecromanceSupplyAtB0(world.supply).report;
  const medicines = availableMedicine(s);
  return {
    scope: 'OPENING_WORLD_PLAYER_VIEW', tick: world.tick, ctbCarry: world.ctbCarry,
    pauseReasons: [...(world.manualPause ? ['MANUAL'] : []), ...(s.presentation?.narrative?.cursor ? ['READING'] : []),
      ...(s.combat?.phase === 'WAITING_INPUT' || s.combat?.phase === 'FORM_WINDOW' ? ['INPUT_WAIT'] : [])],
    b0Stock: current?.stock ?? null, reportAvailable: !!current?.report && current.report.resultId !== world.observation?.resultId,
    report: current?.report && current.report.resultId === world.observation?.resultId ? { ...current.report, ...world.observation } : null,
    optional: structuredClone(world.optional), stateChanged: false,
    ...(world.contact ? { contact: {
      canTalk: Boolean(localSupplyReport(s)),
      fieldReport: structuredClone(world.contact.fieldReport),
      report: logged && logged.resultId === world.observation?.resultId ? { ...logged, ...world.observation } : null,
      medicine: medicines,
      shop: atB0 && world.observation && b0Report(s) ? medicineCounter(s) : null,
      treatment: medicines > 0 ? fieldTreatmentAmount(s, candidate) : 0,
    } } : {}),
    ...(world.factions ? {
      factions: {
        observedReports: world.factions.survey.reports.filter(r => world.factions!.playerTrial.observedResultIds.includes(r.resultId)),
        observedChallengerEvents: world.factions.challenger.events.filter(e => world.factions!.playerTrial.observedResultIds.includes(e.resultId)),
        unobservedCount:
          world.factions.survey.reports.filter(r => !world.factions!.playerTrial.observedResultIds.includes(r.resultId)).length +
          world.factions.challenger.events.filter(e => !world.factions!.playerTrial.observedResultIds.includes(e.resultId)).length,
        challengerQualification: world.factions.challenger.qualification,
        playerTrial: structuredClone(world.factions.playerTrial),
        ...Rules.computeUnverifiedDepths([
          ...(s.expedition.registeredSafeDepths.filter(d => d >= 1)),
          ...(s.campaign?.surveyed ?? []),
          ...world.factions.survey.reports
            .filter(r => world.factions!.playerTrial.observedResultIds.includes(r.resultId))
            .map(r => r.depth),
        ]),
      },
    } : {}),
  };
}
