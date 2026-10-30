import {CardinalCharacterPresentation,CardinalPixelStudio,type StudioCatalog,type SwordRig} from '@necromance/cardinal-engine';
let materials:Promise<{catalog:StudioCatalog;rig:SwordRig;director:CardinalCharacterPresentation;studio:CardinalPixelStudio}>|undefined;
/** Optional character materials are shared by combat and preparation screens. */
export function loadCombatMaterials(){
 return materials??=Promise.all(['pixel-studio/catalog.json','pixel-studio/sword/polish-rig.json'].map(async path=>{const response=await fetch(`${import.meta.env.BASE_URL}${path}`);if(!response.ok)throw new Error('Character materials unavailable');return response.json();})).then(([catalog,rig])=>({catalog,rig,director:new CardinalCharacterPresentation(catalog,rig),studio:new CardinalPixelStudio(catalog)})).catch(error=>{materials=undefined;throw error;});
}
