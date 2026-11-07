import { NECROMANCE_REGIONAL_GENERATOR, NECROMANCE_REGIONAL_VERSION, NecromanceRegionalRules as Rules } from '@necromance/cardinal-engine';
import type { NecromanceRegionalProfile } from '@necromance/cardinal-engine';
import { emitNecromanceEvent as emit, stableId } from './NecromanceRuntime.js';
import type { Command, NecromanceSave, Operation } from './NecromanceState.js';
import { fail, member } from './NecromanceValidation.js';

type Site = 'CAMP' | 'APPROACH' | 'SURVEY' | 'HABITAT' | 'EXIT';
export interface RegionalExpedition {
  depth: number;
  profile: NecromanceRegionalProfile;
  packageDigest: string;
  site: Site;
  provisionPaid: boolean;
  surveyed: boolean;
  reachedExit: boolean;
  encounterId: string | null;
  encounterOutcome: 'VICTORY' | 'DEFEAT' | null;
}

const generated = (s: NecromanceSave, depth: number) =>
  Rules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed: s.identity.seed, depth });

function adjacent(s: RegionalExpedition, pack: ReturnType<typeof generated>): readonly Site[] {
  switch (s.site) {
    case 'CAMP': return pack.geometry.camp;
    case 'APPROACH': {
      const work = pack.work.habitat;
      const accessible = (!work.requiresSurvey || s.surveyed) && (!work.supplyCost || s.provisionPaid);
      return pack.geometry.approach.filter(site => site !== 'HABITAT' || accessible);
    }
    case 'SURVEY': return s.surveyed ? pack.geometry.survey : [];
    case 'HABITAT': return s.encounterOutcome === 'VICTORY' ? pack.geometry.habitat : [];
    case 'EXIT': return [];
  }
}

export function resolveRegionalOperation(s: NecromanceSave, c: Command,
  begin: (s: NecromanceSave, c: Command, op: Extract<Operation, { kind: 'TACTICAL_ENCOUNTER' }>) => void,
  depart: (s: NecromanceSave) => void) {
  const op = c.operation;
  if (!op.kind.startsWith('REGIONAL_')) {
    if (s.regional && ['DEPART', 'ENCOUNTER', 'TACTICAL_ENCOUNTER', 'RETURN'].includes(op.kind)) fail('REGIONAL_ROUTE_REQUIRED');
    return false;
  }
  if (s.rules.rulesetVersion !== NECROMANCE_REGIONAL_VERSION || s.receipts.initial.purpose !== 'AUDIT') fail('REGIONAL_AUDIT_REQUIRED');
  if (s.combat && s.combat.phase !== 'SETTLED') fail('COMBAT_ACTIVE');
  if (s.ownership.opportunities.some(item => item.choice === null)) fail('ACQUISITION_CHOICE_REQUIRED');
  if (op.kind === 'REGIONAL_CONFIGURE') {
    if (s.regional || s.expedition.location !== 'SAFE') fail('REGIONAL_CONFIGURATION_UNAVAILABLE');
    const fixture = Rules.profile(op.depth, op.profile);
    const pack = generated(s, op.depth);
    s.regional = { depth: op.depth, profile: op.profile, packageDigest: pack.digest, site: 'CAMP',
      provisionPaid: false, surveyed: false, reachedExit: false, encounterId: null, encounterOutcome: null };
    s.expedition.depth = fixture.depth;
    s.expedition.registeredSafeDepths.push(fixture.depth);
    s.progression.highestSafeDepth = fixture.depth;
    s.progression.hero = { level: fixture.level, xp: 0 };
    s.progression.necromancy = { level: fixture.level, xp: 0 };
    for (const individual of Object.values(s.actors.undeadById)) individual.growth = { level: fixture.level, xp: 0 };
    s.inventory.weapon = { id: stableId('regional_audit_weapon', s.worldId, fixture.weaponDepth), depth: fixture.weaponDepth };
    s.inventory.wallet.col = fixture.purse;
    emit(s, c, 'REGIONAL_AUDIT_CONFIGURED', { ...fixture, packageDigest: pack.digest });
    return true;
  }
  const region = s.regional;
  if (!region) fail('REGIONAL_CONFIGURATION_REQUIRED');
  const pack = generated(s, region.depth), habitat = pack.work.habitat;
  switch (op.kind) {
    case 'REGIONAL_PROVISION':
      if (region.site !== 'CAMP' || region.provisionPaid || !habitat.supplyCost || region.encounterId) fail('REGIONAL_PROVISION_UNAVAILABLE');
      if (s.inventory.wallet.col < habitat.supplyCost) fail('REGIONAL_INSUFFICIENT_COL');
      s.inventory.wallet.col -= habitat.supplyCost;
      region.provisionPaid = true;
      emit(s, c, 'REGIONAL_PROVISION_PAID', { col: habitat.supplyCost, packageDigest: pack.digest });
      return true;
    case 'REGIONAL_MOVE': {
      member(op.destination, ['APPROACH', 'SURVEY', 'HABITAT', 'EXIT']);
      if (!adjacent(region, pack).includes(op.destination)) fail('REGIONAL_ROUTE_UNAVAILABLE');
      const from = region.site;
      if (from === 'CAMP') depart(s);
      region.site = op.destination;
      if (op.destination === 'EXIT') region.reachedExit = true;
      emit(s, c, 'REGIONAL_ROUTE_REACHED', { from, to: op.destination, depth: region.depth });
      return true;
    }
    case 'REGIONAL_WORK':
      if (region.site === 'SURVEY' && !region.surveyed) {
        region.surveyed = true;
        emit(s, c, 'REGIONAL_SURVEYED', { packageDigest: pack.digest });
      } else if (region.site === 'HABITAT' && !region.encounterId) {
        begin(s, c, { kind: 'TACTICAL_ENCOUNTER', speciesId: habitat.encounter.speciesId, rank: habitat.encounter.rank,
          objective: habitat.objective, hazard: habitat.hazard, enemyInitiative: habitat.hazard !== 'NONE' });
        region.encounterId = s.combat!.encounterId;
      } else fail('REGIONAL_WORK_UNAVAILABLE');
      return true;
    case 'REGIONAL_RETURN':
      if (region.site === 'CAMP') fail('REGIONAL_ROUTE_UNAVAILABLE');
      region.site = 'CAMP'; s.expedition.location = 'SAFE'; s.expedition.id = null;
      emit(s, c, 'REGIONAL_RETURNED', { depth: region.depth, reachedExit: region.reachedExit });
      return true;
    default: return fail('UNKNOWN_OPERATION');
  }
}

export function regionalBodyEligible(s: NecromanceSave) {
  return !s.regional || generated(s, s.regional.depth).work.habitat.body !== null;
}
export function observeRegionalOperation(s: NecromanceSave, c: Command) {
  const region = s.regional, battle = s.combat;
  if (!region || region.encounterOutcome || !battle || battle.phase !== 'SETTLED' || battle.encounterId !== region.encounterId) return;
  if (battle.outcome !== 'VICTORY' && battle.outcome !== 'DEFEAT') fail('REGIONAL_ENCOUNTER_OUTCOME');
  region.encounterOutcome = battle.outcome;
  if (battle.outcome === 'DEFEAT') region.site = 'CAMP';
  emit(s, c, 'REGIONAL_WORK_SETTLED', { encounterId: battle.encounterId, outcome: battle.outcome, packageDigest: region.packageDigest });
}

export function projectNecromanceRegionalExpedition(s: NecromanceSave) {
  const region = s.regional;
  if (!region) fail('REGIONAL_CONFIGURATION_REQUIRED');
  const pack = generated(s, region.depth);
  const idle = (!s.combat || s.combat.phase === 'SETTLED') && !s.ownership.opportunities.some(item => item.choice === null);
  return { scope: pack.scope, package: pack, expedition: structuredClone(region), moves: idle ? adjacent(region, pack) : [], stateChanged: false };
}
