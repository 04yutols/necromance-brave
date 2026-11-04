import type {WeaponCategory} from '../weapons/CardinalUniqueGenerator.js';
import type {VisualEquipment,WeaponVisualRecipe} from './CardinalVisualGenerator.js';
import type {StudioCatalog} from './CardinalPixelStudio.js';
import type {SwordRig,SwordPart} from './CardinalSwordStudy.js';
import {combatSurface,polygon,stroke,pixel} from './CombatPixels.js';
import type {SwordPoint} from './SwordMath.js';

export const CHARACTER_WEAPONS:readonly WeaponCategory[]=['SWORD_1H','RAPIER','DAGGER','KATANA','AXE_2H','SCYTHE','MACE_2H'];
export const CHARACTER_PARTS_VERSION='character-equipment-parts-1';
export const CHARACTER_READABLE_PARTS_VERSION='character-equipment-parts-2';
export type CharacterEquipmentVersion=typeof CHARACTER_PARTS_VERSION|typeof CHARACTER_READABLE_PARTS_VERSION;
const COLORS=[[0,0,0,0],[20,27,33,255],[48,64,73,255],[92,117,129,255],[166,191,197,255],[234,241,221,255],[78,51,40,255],[135,91,55,255],[211,173,97,255],[117,63,53,255],[53,129,139,255],[139,221,213,255]];
/** Indexed, authored silhouettes. Random choices affect accents, never grip coordinates. */
export function characterEquipment(type:Exclude<VisualEquipment,'EMPTY'>,catalog:StudioCatalog,template:SwordRig,visual:WeaponVisualRecipe,version:CharacterEquipmentVersion=CHARACTER_PARTS_VERSION):SwordRig['weapon']{
 if(version!==CHARACTER_PARTS_VERSION&&version!==CHARACTER_READABLE_PARTS_VERSION)throw new RangeError('Unsupported equipment parts');
 const readable=version===CHARACTER_READABLE_PARTS_VERSION;
 if(type==='SWORD_1H')return structuredClone(template.weapon);
 if(type==='AXE_2H'||type==='SCYTHE'){
  const w=structuredClone(catalog.weapons.layers[type]),palette=structuredClone(catalog.weapons.palette);let tip:SwordPoint=[0,0],distance=-1;
  for(let y=0;y<w.height;y++)for(let x=0;x<w.width;x++){const c=palette[w.pixels[y*w.width+x]],d=(x-w.pivot[0])**2+(y-w.pivot[1])**2;if(c[3]&&Math.max(...c.slice(0,3))>145&&Math.max(...c.slice(0,3))-Math.min(...c.slice(0,3))<90&&d>distance){distance=d;tip=[x,y];}}
  return{...w,palette,tip};
 }
 const s=combatSurface(49,112),shape=(points:SwordPoint[],index:number)=>polygon(s,points,COLORS[index]),line=(a:SwordPoint,b:SwordPoint,index:number,radius=0)=>stroke(s,a,b,COLORS[index],radius),dot=(x:number,y:number,index:number)=>pixel(s,x,y,COLORS[index]);
 let pivot:SwordPoint=[24,87],tip:SwordPoint=[24,13];
 if(type==='SHIELD'){
  pivot=[24,29];tip=[24,3];
  shape([[24,3],[43,11],[41,34],[34,45],[24,53],[14,45],[7,34],[5,11]],1);
  shape([[24,6],[40,13],[38,33],[31,43],[24,49],[16,42],[10,33],[8,13]],8);
  shape([[24,10],[36,16],[34,32],[29,40],[24,44],[19,39],[14,31],[12,16]],2);
  shape([[24,12],[24,42],[18,37],[15,29],[14,17]],3);
  line([24,14],[24,39],7);line([16,25],[32,25],7);line([24,21],[24,30],8,1);dot(24,17,11);
 }else if(type==='MACE_2H'){
  pivot=[24,83];tip=[24,14];
  shape([[20,28],[27,28],[27,106],[20,106]],1);shape([[22,30],[25,30],[25,104],[22,104]],6);
  for(let y=76;y<102;y+=4)line([22,y],[25,y-1],7);
  shape([[24,12],[34,19],[34,39],[24,48],[14,39],[14,19]],1);
  shape([[24,15],[30,21],[30,38],[24,43],[18,38],[18,21]],3);
  shape([[14,20],[19,24],[19,37],[14,41],[9,33],[9,27]],2);shape([[34,20],[39,26],[39,34],[34,41],[29,37],[29,24]],2);
  line([24,17],[24,40],5);line([15,22],[15,35],4);line([34,24],[34,36],4);line([19,45],[29,45],8,1);line([21,105],[26,105],8,1);
 }else{
  const dagger=type==='DAGGER',katana=type==='KATANA',start=dagger?44:katana?10:13,end=78;
  tip=katana?[32,start]:[24,start];
  if(katana){
   shape([[32,10],[33,25],[29,52],[27,78],[readable?19:20,78],[readable?22:23,50],[readable?27:28,23]],1);
   shape([[31,13],[31,25],[27,52],[25,77],[readable?21:22,77],[readable?24:25,50],[readable?28:29,24]],3);
   if(readable)shape([[30,20],[30,28],[26,52],[24,76],[22,76],[24,50],[28,25]],4);
   line(tip,[31,25],5);line([31,25],[29,32],5);line([29,32],[26,56],5);line([26,56],[25,76],5);line([29,28],[25,54],4);
  }else{
   const half=dagger?6:readable?4:3;shape([[24,start],[24+half,end-7],[24+half-1,end],[25-half,end],[24-half,end-7]],1);
   shape([[24,start+3],[24+half-1,end-7],[24+half-2,end-1],[24,end-1]],4);shape([[24,start+5],[24,end-1],[25-half,end-1],[25-half,end-7]],3);line(tip,[24,end-2],5);
  }
  shape([[20,80],[28,80],[28,101],[25,105],[21,102]],1);shape([[22,81],[26,81],[26,100],[22,100]],6);
  for(let y=84;y<100;y+=4)line([22,y],[26,y-2],katana?9:7);
  line([katana?17:14,79],[katana?32:34,79],1,2);line([katana?18:15,78],[katana?31:33,78],8);
  if(type==='RAPIER'){line([31,79],[35,85],8);line([35,85],[34,94],7);line([34,94],[27,99],8);}
  line([22,102],[26,102],8,1);dot(24,102,visual.crest===1?11:8);
 }
 // Small identity details survive at one native pixel; no noise across the steel edge.
 if(type!=='SHIELD'){dot(pivot[0],pivot[1]+3,visual.crest===2?11:7);if(visual.runes)line([pivot[0],pivot[1]-12],[pivot[0],pivot[1]-10],10);}
 const palette=structuredClone(COLORS),lookup=new Map(palette.map((c,i)=>[c.join(','),i])),pixels:number[]=[];
 for(let n=0;n<s.pixels.length;n+=4)pixels.push(s.pixels[n+3]?lookup.get(Array.from(s.pixels.subarray(n,n+4)).join(','))!:0);
 return{width:s.width,height:s.height,pivot,tip,palette,pixels};
}
/** A separate healer hood and material ramp, keeping the reviewed right-facing face. */
export function healerParts(rig:SwordRig){
 const p=rig.parts.HEAD,head:SwordPart=structuredClone(p),hood=[[25,40,41,255],[65,89,83,255],[122,148,123,255],[207,215,182,255]],offset=rig.headPalette.length;
 rig.headPalette.push(...hood);
 for(let y=0;y<head.height;y++)for(let x=0;x<head.width;x++){
  const n=y*head.width+x,index=p.pixels[n],c=rig.headPalette[index],dy=(y-28)/27,dx=(x-32)/27,d=dx*dx+dy*dy;
  // A curved rear hood sits behind the existing silhouette, with an open face.
  if(!index&&y>=2&&y<52&&d<=1)head.pixels[n]=offset+(d>.86?0:d>.64?1:d>.45?2:3);
  else if(index&&(y<25||x<30||x>57)&&c[2]>c[0]*1.1&&c[2]>c[1]*1.02){const l=Math.max(...c.slice(0,3));head.pixels[n]=offset+(l<45?0:l<85?1:l<135?2:3);}
 }
 rig.parts.HEAD=head;delete rig.secondary;
 const ivory=[[44,58,54,255],[94,113,98,255],[158,177,150,255],[218,224,193,255]],bodyOffset=rig.palette.length;rig.palette.push(...ivory);
 for(const part of Object.values(rig.parts))if(part.palette==='MAIN')for(const n of part.clothPixels){
  const c=rig.palette[part.pixels[n]];if(!c[3])continue;const l=Math.max(...c.slice(0,3));part.pixels[n]=bodyOffset+(l<35?0:l<65?1:l<100?2:3);
 }
}
