import {CardinalCharacterPresentation,CardinalPixelStudio,CardinalEnemyPresentation,CardinalBossPresentation,extendBossCatalog,extendEnemyCatalog,type StudioCatalog,type SwordRig} from '@necromance/cardinal-engine';
let materials:Promise<{catalog:StudioCatalog;rig:SwordRig;director:CardinalCharacterPresentation;studio:CardinalPixelStudio;enemies:CardinalEnemyPresentation;bosses:CardinalBossPresentation}>|undefined;
let baseMaterials:Promise<[StudioCatalog,SwordRig]>|undefined;
function fetchBaseMaterials():Promise<[StudioCatalog,SwordRig]>{
 return baseMaterials??=Promise.all(['pixel-studio/catalog.json','pixel-studio/sword/polish-rig.json'].map(async path=>{const response=await fetch(`${import.meta.env.BASE_URL}${path}`);if(!response.ok)throw new Error('Character materials unavailable');return response.json();})).then(([source,rig]):[StudioCatalog,SwordRig]=>[source as StudioCatalog,rig as SwordRig]).catch(error=>{baseMaterials=undefined;throw error;});
}
/** Optional character materials are shared by combat and preparation screens. */
export function loadCombatMaterials(){
 return materials??=fetchBaseMaterials().then(([source,rig])=>{const catalog=extendBossCatalog(extendEnemyCatalog(source));return{catalog,rig,director:new CardinalCharacterPresentation(catalog,rig),studio:new CardinalPixelStudio(catalog),enemies:new CardinalEnemyPresentation(),bosses:new CardinalBossPresentation()};}).catch(error=>{materials=undefined;throw error;});
}
/** Lightweight subset for Necromance hero sword playback without retaining heavy presentation caches. */
export function loadHeroSwordMaterials(){
 return fetchBaseMaterials().then(([catalog,rig])=>({catalog,createDirector:()=>new CardinalCharacterPresentation(catalog,rig)}));
}
