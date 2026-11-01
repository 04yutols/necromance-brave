import {getFloorContext} from '../ecosystem/BiomeCatalog.js';
import {SPOTS,type SpotType} from '../dungeon/CardinalDungeonDAGGenerator.js';
export const BATTLE_ENVIRONMENT_THEMES=['ASHLAR_HALL','CAVERN','OVERGROWN_RUINS'] as const;
export type BattleEnvironmentTheme=typeof BATTLE_ENVIRONMENT_THEMES[number];
export type BattleEnvironmentNames=Pick<ReturnType<typeof getFloorContext>,'floor'|'theme'|'spots'>;
export interface BattleEnvironmentSite {version:'battle-site-1';floor:number;spotId:SpotType;spotName:string;tier:number;floorTheme:string;element:'FIRE'|'ICE'|'BOLT'|'DARK';theme:BattleEnvironmentTheme}
const tierThemes:readonly BattleEnvironmentTheme[]=['ASHLAR_HALL','CAVERN','OVERGROWN_RUINS','CAVERN','CAVERN','ASHLAR_HALL','CAVERN','CAVERN','ASHLAR_HALL','ASHLAR_HALL'];
/** Authored Tier 1 spot identities take priority over the broad tier biome. No combat data changes. */
const authored:Partial<Record<number,Partial<Record<SpotType,BattleEnvironmentTheme>>>>={
 1:{SPOT_04_SUB_DUNGEON:'CAVERN'},
 2:{SPOT_02_FIELD:'CAVERN',SPOT_04_SUB_DUNGEON:'CAVERN',SPOT_06_LABYRINTH:'CAVERN'},
 3:{SPOT_02_FIELD:'OVERGROWN_RUINS',SPOT_04_SUB_DUNGEON:'OVERGROWN_RUINS',SPOT_05_SHRINE:'OVERGROWN_RUINS',SPOT_06_LABYRINTH:'OVERGROWN_RUINS'},
 4:{SPOT_02_FIELD:'CAVERN',SPOT_04_SUB_DUNGEON:'CAVERN'},
 6:{SPOT_02_FIELD:'OVERGROWN_RUINS',SPOT_04_SUB_DUNGEON:'CAVERN'},
 8:{SPOT_02_FIELD:'OVERGROWN_RUINS'},
 9:{SPOT_02_FIELD:'CAVERN',SPOT_04_SUB_DUNGEON:'CAVERN'},
};
export function battleEnvironmentSite(floor:number,spotId:SpotType='SPOT_02_FIELD',names?:BattleEnvironmentNames):BattleEnvironmentSite {
 if(!SPOTS.includes(spotId))throw new RangeError('Unknown environment spot');
 const c=getFloorContext(floor),key=({SPOT_01_TOWN:'town',SPOT_02_FIELD:'field',SPOT_03_OUTPOST:'outpost',SPOT_04_SUB_DUNGEON:'subDungeon',SPOT_05_SHRINE:'shrine',SPOT_06_LABYRINTH:'labyrinth'} as const)[spotId];
 if(names&&(names.floor!==floor||typeof names.theme!=='string'||!names.theme.trim()||!names.spots||Object.values(c.spots).length!==Object.values(names.spots).length||Object.keys(c.spots).some(k=>typeof names.spots[k as keyof typeof c.spots]!=='string'||!names.spots[k as keyof typeof c.spots].trim())))throw new RangeError('Invalid environment location names');
 const theme=spotId==='SPOT_05_SHRINE'?'ASHLAR_HALL':tierThemes[c.tier-1];
 return{version:'battle-site-1',floor,spotId,spotName:(names?.spots??c.spots)[key],tier:c.tier,floorTheme:names?.theme??c.theme,element:c.element,theme:authored[floor]?.[spotId]??theme};
}
