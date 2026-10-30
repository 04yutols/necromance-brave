import type {CombatActor} from '@necromance/core-runtime';
import type {VisualIdentity,VisualEquipment} from '@necromance/cardinal-engine';
import {ProceduralWeaponAndPaperDollRenderer as Art} from './ProceduralWeaponAndPaperDollRenderer.js';
import {battleActorAsset} from './BattleVisualPolicy.js';
import {loadCombatMaterials} from './CombatMaterials.js';
import {uiEscape as esc} from '../UIPrimitives.js';

interface PortraitInput {actor:CombatActor;floor:number;sub:VisualEquipment;subFloor:number;identity:VisualIdentity}
export function preparationPortrait(input:PortraitInput){
 const {actor,floor,sub,subFloor,identity}=input,asset=battleActorAsset({role:actor.role,weapon:actor.weaponType,subEquipment:sub});
 return `<figure class="preparation-portrait" data-portrait-kind="${asset?'loading':'fallback'}">${Art.paperDoll(actor.weaponType,floor,actor.role,sub,subFloor,identity)}${asset?`<canvas data-cardinal-character data-portrait-input="${esc(JSON.stringify({seed:identity.seed,subjectId:actor.id,itemId:identity.mainItemId,subItemId:identity.subItemId,floor,subFloor,rarity:identity.mainRarity,subRarity:identity.subRarity,...asset}))}" width="128" height="144" aria-hidden="true"></canvas>`:''}</figure>`;
}
const portraits=new Map<string,Promise<ImageData>>();
async function portraitPixels(key:string){
 if(!portraits.has(key)){
  const pending=(async()=>{const input=JSON.parse(key),{director}=await loadCombatMaterials(),recipe=director.recipe({...input,enemy:'WOLF',enemyId:'preparation-reference'},director.skills(input.actor,input.weapon)[0]),pixels=director.renderFrame(recipe,0,{effects:false}).actor;
   let left=256,top=224,right=0,bottom=0;for(let y=0;y<224;y++)for(let x=0;x<256;x++)if(pixels[(y*256+x)*4+3]){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}if(left>right)throw new Error('Empty character portrait');
   const width=right-left+17,height=bottom-top+17,data=new Uint8ClampedArray(width*height*4);for(let y=top;y<=bottom;y++)data.set(pixels.subarray((y*256+left)*4,(y*256+right+1)*4),((y-top+8)*width+8)*4);return new ImageData(data,width,height);
  })();portraits.set(key,pending);if(portraits.size>64)portraits.delete(portraits.keys().next().value!);pending.catch(()=>{if(portraits.get(key)===pending)portraits.delete(key);});
 }return portraits.get(key)!;
}
export async function mountPreparationPortraits(root:ParentNode){
 await Promise.all(Array.from(root.querySelectorAll<HTMLCanvasElement>('[data-cardinal-character]')).map(async canvas=>{const figure=canvas.closest<HTMLElement>('.preparation-portrait')!;try{const pixels=await portraitPixels(canvas.dataset.portraitInput!);if(!canvas.isConnected)return;canvas.width=pixels.width;canvas.height=pixels.height;canvas.getContext('2d')!.putImageData(pixels,0,0);figure.dataset.portraitKind='pixel';}catch{if(figure.isConnected)figure.dataset.portraitKind='fallback';}}));
}
