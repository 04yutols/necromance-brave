import { getRegisteredDefinitionEncounter } from '@necromance/cardinal-engine';
import { registeredAreaBackground, depthBackground } from './MapArtCatalog.js';
import { DEPTH4_AREA_BG_FALLBACKS, DEPTH4_ENCOUNTER_BG_FALLBACKS } from './art/depth4PlaceholderCatalog.js';
import {
  getActiveDefinitionRegionArea,
  getNecromanceOpeningBoard,
  hasOpeningRuntime,
  type NecromanceSave,
} from '@necromance/core-runtime';
import {
  adoptedBattleBackgroundData,
  adoptedBattleEffectData,
  type AdoptedBattleBackgroundKey,
  type AdoptedBattleEffectKey,
  type AdoptedBattleEnvAsset,
} from './art/adoptedBattleEnvData.js';

export type {
  AdoptedBattleBackgroundKey,
  AdoptedBattleEffectKey,
  AdoptedBattleEnvAsset,
};

export const BATTLE_BACKGROUND_KEYS: readonly AdoptedBattleBackgroundKey[] = [
  'COLLAPSED_ROAD',
  'OLD_SLUICE',
  'OLD_TOWN_GUARDHOUSE',
  'BELL_TOWER_RUINS',
  'COLLAPSED_BARRACKS',
  'INNER_OSSUARY',
  'EXECUTION_HALL',
  'RTR_MILITARY_ROAD_ENTRANCE',
  'RTR_SUPPLY_DEPOT_RUINS',
  'RTR_RUSTED_TRAINING_GROUND',
  'RTR_SIEGE_ENGINE_HILL',
  'RTR_BANNER_AVENUE',
  'RTR_TRIUMPHAL_GATE_FORECOURT',
  'RTR_TRIUMPHAL_GATE',
];

const BACKGROUND_BY_ENCOUNTER_PREFIX: readonly [string, AdoptedBattleBackgroundKey][] = [
  ['ENC_RTR01_', 'RTR_MILITARY_ROAD_ENTRANCE'],
  ['ENC_RTR02_', 'RTR_SUPPLY_DEPOT_RUINS'],
  ['ENC_RTR03_', 'RTR_RUSTED_TRAINING_GROUND'],
  ['ENC_RTR04_', 'RTR_SIEGE_ENGINE_HILL'],
  ['ENC_RTR05_', 'RTR_BANNER_AVENUE'],
  ['ENC_RTR06_', 'RTR_TRIUMPHAL_GATE_FORECOURT'],
  ['ENC_RTR07_', 'RTR_TRIUMPHAL_GATE'],
  ['ENC_BARRACKS_', 'COLLAPSED_BARRACKS'],
  ['ENC_OSSUARY_', 'INNER_OSSUARY'],
  ['ENC_EXECUTION_HALL_', 'EXECUTION_HALL'],
  ['NBO_ENCOUNTER_BELL_TOWER', 'BELL_TOWER_RUINS'],
  ['NBO_ENCOUNTER_GUARDHOUSE', 'OLD_TOWN_GUARDHOUSE'],
  ['NBO_ENCOUNTER_SLUICE', 'OLD_SLUICE'],
  ['NBO_ENCOUNTER_GUARDIAN', 'COLLAPSED_ROAD'],
  ['NBO_ENCOUNTER_FIRST', 'COLLAPSED_ROAD'],
  ['NBO_ENCOUNTER_WOLF', 'COLLAPSED_ROAD'],
];

const BACKGROUND_BY_AREA_ID: Readonly<Record<string, AdoptedBattleBackgroundKey>> = {
  COLLAPSED_ROAD: 'COLLAPSED_ROAD',
  OLD_SLUICE: 'OLD_SLUICE',
  OLD_TOWN_GUARDHOUSE: 'OLD_TOWN_GUARDHOUSE',
  BELL_TOWER_RUINS: 'BELL_TOWER_RUINS',
  COLLAPSED_BARRACKS: 'COLLAPSED_BARRACKS',
  INNER_OSSUARY: 'INNER_OSSUARY',
  EXECUTION_HALL: 'EXECUTION_HALL',
  RTR_MILITARY_ROAD_ENTRANCE: 'RTR_MILITARY_ROAD_ENTRANCE',
  RTR_SUPPLY_DEPOT_RUINS: 'RTR_SUPPLY_DEPOT_RUINS',
  RTR_RUSTED_TRAINING_GROUND: 'RTR_RUSTED_TRAINING_GROUND',
  RTR_SIEGE_ENGINE_HILL: 'RTR_SIEGE_ENGINE_HILL',
  RTR_BANNER_AVENUE: 'RTR_BANNER_AVENUE',
  RTR_TRIUMPHAL_GATE_FORECOURT: 'RTR_TRIUMPHAL_GATE_FORECOURT',
  RTR_TRIUMPHAL_GATE: 'RTR_TRIUMPHAL_GATE',
};

export function adoptedBattleBackgroundByKey(
  key: AdoptedBattleBackgroundKey,
): AdoptedBattleEnvAsset<AdoptedBattleBackgroundKey> {
  return adoptedBattleBackgroundData[key];
}

export function adoptedBattleEffectByKey(
  key: AdoptedBattleEffectKey,
): AdoptedBattleEnvAsset<AdoptedBattleEffectKey> {
  return adoptedBattleEffectData[key];
}

export function resolveBattleBackgroundByAreaId(
  areaId?: string | null,
): AdoptedBattleEnvAsset | undefined {
  if (!areaId) return undefined;
  const registered = registeredAreaBackground(areaId);
  if (registered) return registered;
  const key = BACKGROUND_BY_AREA_ID[areaId];
  if (key) return adoptedBattleBackgroundData[key];
  const depth4 = DEPTH4_AREA_BG_FALLBACKS.find(entry => areaId.startsWith(entry.prefix));
  return depth4 ? adoptedBattleBackgroundData[depth4.fallback] : undefined;
}

export function resolveBattleBackgroundByEncounterId(
  definitionId?: string | null,
): AdoptedBattleEnvAsset | undefined {
  if (!definitionId) return undefined;
  const depthArt = depthBackground(definitionId);
  if (depthArt) return depthArt;
  const areaId = getRegisteredDefinitionEncounter(definitionId)?.area.areaId;
  const registered = areaId ? registeredAreaBackground(areaId) : undefined;
  if (registered) return registered;
  for (const [prefix, key] of BACKGROUND_BY_ENCOUNTER_PREFIX) {
    if (definitionId.startsWith(prefix)) return adoptedBattleBackgroundData[key];
  }
  const depth4 = DEPTH4_ENCOUNTER_BG_FALLBACKS.find(entry => definitionId.startsWith(entry.prefix));
  return depth4 ? adoptedBattleBackgroundData[depth4.fallback] : undefined;
}

export function resolveBattleBackgroundForSave(
  save: NecromanceSave,
): AdoptedBattleEnvAsset | undefined {
  const id = save.combat && save.story?.encounters[save.combat.encounterId]?.definitionId;
  const depthArt = id && depthBackground(id);
  if (depthArt) return depthArt;
  if (save.rules?.rulesetVersion && hasOpeningRuntime(save)) {
    const board = getNecromanceOpeningBoard(save);
    const byBoard = resolveBattleBackgroundByAreaId(board?.areaId);
    if (byBoard) return byBoard;
    const defArea = getActiveDefinitionRegionArea(save);
    const byDef = resolveBattleBackgroundByAreaId(defArea?.areaId);
    if (byDef) return byDef;
  }
  const battle = save.combat;
  if (battle) {
    const definitionId = save.story?.encounters[battle.encounterId]?.definitionId;
    const byEncounter = resolveBattleBackgroundByEncounterId(definitionId);
    if (byEncounter) return byEncounter;
  }
  const siteId = save.expedition?.siteId;
  if (siteId && siteId !== 'B0') {
    const bySite = resolveBattleBackgroundByAreaId(siteId);
    if (bySite) return bySite;
    if (siteId.startsWith('D1_')) return adoptedBattleBackgroundData.COLLAPSED_ROAD;
  }
  return undefined;
}
