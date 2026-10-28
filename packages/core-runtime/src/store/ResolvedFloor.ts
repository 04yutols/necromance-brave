import {AuthoredFloorResolver} from '@necromance/cardinal-engine';
import type {GameSave} from './GameSaveStore.js';
export function savedFloorDefinition(save:Pick<GameSave,'profile'>,floor=save.profile.currentActiveFloor){return save.profile.floorDefinitions?.find(d=>d.floor===floor);}
export function savedFloorEcosystem(save:Pick<GameSave,'profile'>,floor=save.profile.currentActiveFloor){return AuthoredFloorResolver.ecosystem(floor,save.profile.masterSeed,savedFloorDefinition(save,floor));}
