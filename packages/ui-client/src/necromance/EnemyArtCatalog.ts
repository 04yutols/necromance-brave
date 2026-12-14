import type { NecromanceSave, Participant } from '@necromance/core-runtime';
import {
  adoptedEnemyArtData,
  type AdoptedCapitalBossArtKey,
  type AdoptedEnemyArtAsset,
  type AdoptedEnemyArtKey,
  type AdoptedNormalEnemyArtKey,
} from './art/adoptedEnemyArtData.js';

export type { AdoptedCapitalBossArtKey, AdoptedEnemyArtAsset, AdoptedEnemyArtKey, AdoptedNormalEnemyArtKey };

export const CAPITAL_BOSS_ART_BY_ENCOUNTER_ID: Readonly<Record<string, AdoptedCapitalBossArtKey>> = {
  NBO_ENCOUNTER_GUARDIAN: '01E',
  NBO_ENCOUNTER_SLUICE_BOSS: '02A',
  NBO_ENCOUNTER_GUARDHOUSE_BOSS: '03B',
  NBO_ENCOUNTER_BELL_TOWER_MIDBOSS: '04A',
  ENC_BARRACKS_BOSS: '05A',
  ENC_OSSUARY_BOSS: '06E',
  ENC_EXECUTION_HALL_BOSS: '07C',
};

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

export function adoptedArtFacePosition(key: AdoptedEnemyArtKey): string {
  return FACE_POSITION_BY_KEY[key];
}

export function resolveAdoptedArtForSpecies(speciesId?: string | null): AdoptedEnemyArtAsset | undefined {
  if (!speciesId) return undefined;
  const key = NORMAL_ENEMY_ART_BY_SPECIES_ID[speciesId];
  return key ? adoptedEnemyArtData[key] : undefined;
}

export function resolveAdoptedArtForEncounter(
  definitionId?: string | null,
  speciesId?: string | null,
  enemyId?: string | null,
): AdoptedEnemyArtAsset | undefined {
  if (definitionId) {
    const bossKey = CAPITAL_BOSS_ART_BY_ENCOUNTER_ID[definitionId];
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
  if (actor.role === 'UNDEAD') {
    return resolveAdoptedArtForSpecies(save.actors.undeadById[actor.id]?.origin.speciesId);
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
