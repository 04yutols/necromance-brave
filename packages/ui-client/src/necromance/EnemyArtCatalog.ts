import { hasNecromanceDemonFormInterrupt } from '@necromance/cardinal-engine';
import { registeredBossArt } from './MapArtCatalog.js';

const warriorNormalUrl = new URL('./art/jobPilot/warrior-normal.webp', import.meta.url).href;
const warriorFormUrl = new URL('./art/jobPilot/warrior-form.webp', import.meta.url).href;
const mageNormalUrl = new URL('./art/jobPilot/mage-normal.webp', import.meta.url).href;
const mageFormUrl = new URL('./art/jobPilot/mage-form.webp', import.meta.url).href;
const wardenNormalUrl = new URL('./art/jobPilot/warden-normal.webp', import.meta.url).href;
const wardenFormUrl = new URL('./art/jobPilot/warden-form.webp', import.meta.url).href;
const breakerKnightNormalUrl = new URL('./art/jobPilot/breaker-knight-normal.webp', import.meta.url).href;
const breakerKnightFormUrl = new URL('./art/jobPilot/breaker-knight-form.webp', import.meta.url).href;
const soulMarshalNormalUrl = new URL('./art/jobPilot/soul-marshal-normal.webp', import.meta.url).href;
const soulMarshalFormUrl = new URL('./art/jobPilot/soul-marshal-form.webp', import.meta.url).href;
const wedgeNormalUrl = new URL('./art/jobPilot/wedge-normal.webp', import.meta.url).href;
const wedgeFormUrl = new URL('./art/jobPilot/wedge-form.webp', import.meta.url).href;
const healerNormalUrl = new URL('./art/jobPilot/healer-normal.webp', import.meta.url).href;
const healerFormUrl = new URL('./art/jobPilot/healer-form.webp', import.meta.url).href;
const riftKnightNormalUrl = new URL('./art/jobPilot/rift-knight-normal.webp', import.meta.url).href;
const riftKnightFormUrl = new URL('./art/jobPilot/rift-knight-form.webp', import.meta.url).href;
const ghostGeneralNormalUrl = new URL('./art/jobPilot/ghost-general-normal.webp', import.meta.url).href;
const ghostGeneralFormUrl = new URL('./art/jobPilot/ghost-general-form.webp', import.meta.url).href;
const timeWardenNormalUrl = new URL('./art/jobPilot/time-warden-normal.webp', import.meta.url).href;
const timeWardenFormUrl = new URL('./art/jobPilot/time-warden-form.webp', import.meta.url).href;
const sanctuaryNormalUrl = new URL('./art/jobPilot/sanctuary-normal.webp', import.meta.url).href;
const sanctuaryFormUrl = new URL('./art/jobPilot/sanctuary-form.webp', import.meta.url).href;
const soulMasterNormalUrl = new URL('./art/jobPilot/soul-master-normal.webp', import.meta.url).href;
const soulMasterFormUrl = new URL('./art/jobPilot/soul-master-form.webp', import.meta.url).href;
const oathHeroNormalUrl = new URL('./art/jobPilot/oath-hero-normal.webp', import.meta.url).href;
const oathHeroFormUrl = new URL('./art/jobPilot/oath-hero-form.webp', import.meta.url).href;
import { DEPTH4_BOSS_SPECIES_FALLBACKS } from './art/depth4PlaceholderCatalog.js';
import type { NecromanceSave, Participant } from '@necromance/core-runtime';
import {
  adoptedEnemyArtData,
  type AdoptedCapitalBossArtKey,
  type AdoptedEnemyArtAsset,
  type AdoptedEnemyArtKey,
  type AdoptedHeroArtKey,
  type AdoptedNormalEnemyArtKey,
  type AdoptedRtrBossArtKey,
} from './art/adoptedEnemyArtData.js';

export type {
  AdoptedCapitalBossArtKey,
  AdoptedEnemyArtAsset,
  AdoptedEnemyArtKey,
  AdoptedHeroArtKey,
  AdoptedNormalEnemyArtKey,
  AdoptedRtrBossArtKey,
};

export const CAPITAL_BOSS_ART_BY_ENCOUNTER_ID: Readonly<Record<string, AdoptedCapitalBossArtKey>> = {
  NBO_ENCOUNTER_GUARDIAN: '01E',
  NBO_ENCOUNTER_SLUICE_BOSS: '02A',
  NBO_ENCOUNTER_GUARDHOUSE_BOSS: '03B',
  NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: '04A',
  ENC_BARRACKS_BOSS: '05A',
  ENC_OSSUARY_BOSS: '06E',
  ENC_EXECUTION_HALL_BOSS: '07C',
};

export const RTR_BOSS_ART_BY_ENCOUNTER_ID: Readonly<Record<string, AdoptedRtrBossArtKey>> = {
  ENC_RTR01_BOSS: 'rtr01-B',
  ENC_RTR02_BOSS: 'rtr02-A',
  ENC_RTR03_BOSS: 'rtr03-B',
  ENC_RTR04_BOSS: 'rtr04-D',
  ENC_RTR05_BOSS: 'rtr05-E',
  ENC_RTR06_BOSS: 'rtr06-A',
  ENC_RTR07_BOSS: 'rtr07-02',
};

export const HERO_ART_KEY: AdoptedHeroArtKey = 'hero-04';

export const NORMAL_ENEMY_ART_BY_SPECIES_ID: Readonly<Record<string, AdoptedNormalEnemyArtKey>> = {
  NRS_SHELL: 'shell',
  NRS_WISP: 'wisp',
  NRS_WOLF: 'wolf',
  NRS_SLIME: 'slime',
  NRS_SKELETON: 'skeleton',
  NRS_ARMOR: 'armor',
};

const FACE_POSITION_BY_KEY: Readonly<Record<AdoptedEnemyArtKey, string>> = {
  '01E': '48% 42%',
  '02A': '50% 48%',
  '03B': '50% 48%',
  '04A': '50% 52%',
  '05A': '50% 34%',
  '06E': '50% 34%',
  '07C': '48% 46%',
  'rtr01-B': '57% 19%',
  'rtr02-A': '45% 74%',
  'rtr03-B': '50% 15%',
  'rtr04-D': '52% 14%',
  'rtr05-E': '50% 30%',
  'rtr06-A': '55% 58%',
  'rtr07-02': '54% 15%',
  'hero-04': '40% 24%',
  shell: '30% 58%',
  wisp: '50% 36%',
  wolf: '28% 46%',
  slime: '42% 58%',
  skeleton: '38% 36%',
  armor: '50% 24%',
};

export function adoptedArtByKey(key: AdoptedEnemyArtKey): AdoptedEnemyArtAsset {
  return adoptedEnemyArtData[key];
}

const JOB_NORMAL_ART: Partial<Record<string, string>> = {
  WARRIOR: warriorNormalUrl,
  MAGE: mageNormalUrl,
  WARDEN: wardenNormalUrl,
  BREAKER_KNIGHT: breakerKnightNormalUrl,
  SOUL_MARSHAL: soulMarshalNormalUrl,
  WEDGE: wedgeNormalUrl,
  HEALER: healerNormalUrl,
  RIFT_KNIGHT: riftKnightNormalUrl,
  GHOST_GENERAL: ghostGeneralNormalUrl,
  TIME_WARDEN: timeWardenNormalUrl,
  SANCTUARY: sanctuaryNormalUrl,
  SOUL_MASTER: soulMasterNormalUrl,
  OATH_HERO: oathHeroNormalUrl,
  RIFT_SAINT: riftKnightNormalUrl,
  NETHER_GRAND_GENERAL: ghostGeneralNormalUrl,
  CHRONO_SEVERER: timeWardenNormalUrl,
  SANCTUARY_GUARDIAN: sanctuaryNormalUrl,
  OATH_CHAMPION: oathHeroNormalUrl,
  SOUL_ARMY_COMMANDER: soulMasterNormalUrl,
};

export function campJobArt(job: string) {
  return JOB_NORMAL_ART[job];
}

const JOB_FORM_ART: Partial<Record<string, string>> = {
  WARRIOR: warriorFormUrl,
  MAGE: mageFormUrl,
  WARDEN: wardenFormUrl,
  BREAKER_KNIGHT: breakerKnightFormUrl,
  SOUL_MARSHAL: soulMarshalFormUrl,
  WEDGE: wedgeFormUrl,
  HEALER: healerFormUrl,
  RIFT_KNIGHT: riftKnightFormUrl,
  GHOST_GENERAL: ghostGeneralFormUrl,
  TIME_WARDEN: timeWardenFormUrl,
  SANCTUARY: sanctuaryFormUrl,
  SOUL_MASTER: soulMasterFormUrl,
  OATH_HERO: oathHeroFormUrl,
  RIFT_SAINT: riftKnightFormUrl,
  NETHER_GRAND_GENERAL: ghostGeneralFormUrl,
  CHRONO_SEVERER: timeWardenFormUrl,
  SANCTUARY_GUARDIAN: sanctuaryFormUrl,
  OATH_CHAMPION: oathHeroFormUrl,
  SOUL_ARMY_COMMANDER: soulMasterFormUrl,
};

export function adoptedArtFacePosition(key: string): string {
  if (key.startsWith('job-')) return '50% 22%';
  return Object.hasOwn(FACE_POSITION_BY_KEY, key) ? FACE_POSITION_BY_KEY[key as AdoptedEnemyArtKey] : '50% 50%';
}

export function resolveAdoptedArtForProtagonist(): AdoptedEnemyArtAsset {
  return adoptedEnemyArtData[HERO_ART_KEY];
}

const depthFiveBossEncounters: Record<string, string> = {
  NRS_GHOST_CITY_LORD: 'ENC_GHOST_CITY_AREA_07_BOSS',
  NRS_ROT_FOREST_LORD: 'ENC_ROT_FOREST_AREA_07_BOSS',
  NRS_OBLIVION_RIDGE_LORD: 'ENC_OBLIVION_RIDGE_AREA_07_BOSS',
  NRS_WAILING_BASIN_LORD: 'ENC_WAILING_BASIN_AREA_07_BOSS',
  NRS_GATEKEEPER: 'ENC_WB_DEPTH_5_GATEKEEPER',
};

const depthSixBossEncounters: Record<string, string> = {
  NRS_DIRECT_DOMAIN_GATE_LORD: 'ENC_DIRECT_DOMAIN_GATE_AREA_07_BOSS',
  NRS_LEDGER_CORRIDOR_LORD: 'ENC_LEDGER_CORRIDOR_AREA_07_BOSS',
  NRS_RATION_STOREHOUSE_LORD: 'ENC_RATION_STOREHOUSE_AREA_07_BOSS',
  NRS_ROSTER_GRAVEYARD_LORD: 'ENC_ROSTER_GRAVEYARD_AREA_07_BOSS',
  NRS_REGISTRAR: 'ENC_RG_DEPTH_6_REGISTRAR',
};

const depthSevenBossEncounters: Record<string, string> = {
  NRS_BONE_SEEDBED_LORD: 'ENC_BONE_SEEDBED_AREA_07_BOSS',
  NRS_PACK_PLAIN_LORD: 'ENC_PACK_PLAIN_AREA_07_BOSS',
  NRS_DEVOURING_SWAMP_LORD: 'ENC_DEVOURING_SWAMP_AREA_07_BOSS',
  NRS_COCOON_NEST_LORD: 'ENC_COCOON_NEST_AREA_07_BOSS',
  NRS_OUTSIDE_MOTHER: 'ENC_CN_DEPTH_7_MOTHER',
};

const depthEightBossEncounters: Record<string, string> = {
  NRS_LEVY_SQUARE_LORD: 'ENC_LEVY_SQUARE_AREA_07_BOSS',
  NRS_DEAD_WORKSHOP_LORD: 'ENC_DEAD_WORKSHOP_AREA_07_BOSS',
  NRS_WORN_MINE_LORD: 'ENC_WORN_MINE_AREA_07_BOSS',
  NRS_DISCARD_VALLEY_LORD: 'ENC_DISCARD_VALLEY_AREA_07_BOSS',
  NRS_REQUISITION_OFFICER: 'ENC_DV_DEPTH_8_REQUISITION_OFFICER',
};

const depthNineBossEncounters: Record<string, string> = {
  NRS_RETREAT_ROAD_LORD: 'ENC_RETREAT_ROAD_AREA_07_BOSS',
  NRS_HERO_STATUE_PLAZA_LORD: 'ENC_HERO_STATUE_PLAZA_AREA_07_BOSS',
  NRS_REWRITE_LIBRARY_LORD: 'ENC_REWRITE_LIBRARY_AREA_07_BOSS',
  NRS_EMPTY_COFFIN_CHAPEL_LORD: 'ENC_EMPTY_COFFIN_CHAPEL_AREA_07_BOSS',
  NRS_SHADOW_KEEPER: 'ENC_EC_DEPTH_9_SHADOW_KEEPER',
};

const depthTenBossEncounters: Record<string, string> = {
  NRS_DEMON_GENERAL_OUTPOST_LORD: 'ENC_DEMON_GENERAL_OUTPOST_AREA_07_BOSS',
  NRS_SUPPLY_ROUTE_LORD: 'ENC_SUPPLY_ROUTE_AREA_07_BOSS',
  NRS_BINDING_VAULT_LORD: 'ENC_BINDING_VAULT_AREA_07_BOSS',
  NRS_DOUBLE_BLOCKADE_LORD: 'ENC_DOUBLE_BLOCKADE_AREA_07_BOSS',
  NRS_BLOCKADE_WARDEN: 'ENC_DB_DEPTH_10_BLOCKADE_WARDEN',
};

export function resolveAdoptedArtForSpecies(speciesId?: string | null): AdoptedEnemyArtAsset | undefined {
  if (!speciesId) return undefined;
  const boss = depthTenBossEncounters[speciesId] ?? depthNineBossEncounters[speciesId] ?? depthEightBossEncounters[speciesId] ?? depthSevenBossEncounters[speciesId] ?? depthSixBossEncounters[speciesId] ?? depthFiveBossEncounters[speciesId];
  if (boss) return registeredBossArt(boss);
  const resolvedSpeciesId = DEPTH4_BOSS_SPECIES_FALLBACKS[speciesId]?.fallbackSpeciesId ?? speciesId;
  const key = NORMAL_ENEMY_ART_BY_SPECIES_ID[resolvedSpeciesId];
  return key ? adoptedEnemyArtData[key] : undefined;
}

export function resolveAdoptedArtForEncounter(
  definitionId?: string | null,
  speciesId?: string | null,
  enemyId?: string | null,
): AdoptedEnemyArtAsset | undefined {
  if (definitionId) {
    const registered = registeredBossArt(definitionId);
    if (registered) return registered;
    const bossKey = CAPITAL_BOSS_ART_BY_ENCOUNTER_ID[definitionId] ?? RTR_BOSS_ART_BY_ENCOUNTER_ID[definitionId];
    if (bossKey) return adoptedEnemyArtData[bossKey];
  }
  if (enemyId === 'NRE_ABYSSAL_EXECUTIONER') {
    return adoptedEnemyArtData['07C'];
  }
  return resolveAdoptedArtForSpecies(speciesId);
}

export function resolveAdoptedArtForBattleActor(
  save: NecromanceSave,
  actor: Participant,
): AdoptedEnemyArtAsset | undefined {
  const battle = save.combat;
  if (!battle) return undefined;
  if (actor.role === 'PROTAGONIST') {
    if (save.rules?.rulesetVersion && hasNecromanceDemonFormInterrupt(save.rules.rulesetVersion)) {
      const jobId = save.progression.jobs?.current ?? 'WARRIOR';
      const demonActive = battle.control?.form?.state.kind === 'ACTIVE';
      if (demonActive) {
        const url = JOB_FORM_ART[jobId] ?? warriorFormUrl;
        return { key: `job-${jobId}-form` as AdoptedEnemyArtKey, url, width: 480, height: 480 };
      }
      const normalUrl = JOB_NORMAL_ART[jobId];
      if (normalUrl) {
        return { key: `job-${jobId}-normal` as AdoptedEnemyArtKey, url: normalUrl, width: 480, height: 480 };
      }
    }
    return resolveAdoptedArtForProtagonist();
  }
  if (actor.role === 'UNDEAD') {
    const origin = save.actors.undeadById[actor.id]?.origin;
    const source = origin && save.story?.encounters[origin.encounterId]?.definitionId;
    return resolveAdoptedArtForEncounter(source, origin?.speciesId);
  }
  if (actor.role !== 'ENEMY') return undefined;
  if (battle.storyActor) return undefined;
  const definitionId = save.story?.encounters[battle.encounterId]?.definitionId;
  const enemyId = battle.definition.enemyTarget?.kind === 'ENEMY_ONLY'
    ? battle.definition.enemyTarget.enemyId
    : undefined;
  const speciesId = battle.definition.enemyTarget?.kind === 'SPECIES'
    ? battle.definition.enemyTarget.speciesId
    : battle.definition.speciesId;
  return resolveAdoptedArtForEncounter(definitionId, speciesId, enemyId);
}
